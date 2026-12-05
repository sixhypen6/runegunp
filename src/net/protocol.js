/* =========================================================
   RUNEGUN · Protocol — snapshot encode (host) / apply (guest).
   The host ships authoritative state ~15Hz on the unreliable channel;
   the guest deserializes straight back into the same globals draw()
   reads, interpolating transforms between the two newest snapshots.

   Deliberately NOT in snapshots: player bullets (guest predicts its
   own, partner's arrive once via `bNew`), enemy bullets (once via
   `ebNew`, then guest-simulated), particles/floaters/zaps/veils
   (guest-local juice; floaters replayed from the `fx` batch).
   ========================================================= */
"use strict";

/* =========================================================
   WIRE FORMAT NOTES

   The hot arrays (enemies, puddles) ship as FLAT ARRAYS, not keyed
   objects. At ~50 enemies the key names were most of the payload —
   `{"x":1234.567,"y":...}` repeated fifty times — and every entity also
   cost an object allocation on encode and another on parse, 15 times a
   second, on both phones. That garbage is what read as "the whole game
   is low-FPS" on Android.

   Positions are whole pixels: sub-pixel precision is invisible at this
   zoom and `1234.567` is twice the characters of `1235`.

   Fields that never change after an entity is first seen (type, radius,
   colour, maxHp) ride only in the FIRST packet that mentions its id —
   the guest keeps them. `seen` below is the host's ledger of which ids
   have already had their statics delivered.
   ========================================================= */

/* enemy STATIC head, sent once per id: [id, type, r, maxHp, boss] */
/* enemy DYNAMIC row, every snapshot: [id, x, y, vx, vy, hp, flags, spawnT, hitFlash, slowT, burnT, fearT] */
const EF = { ID: 0, X: 1, Y: 2, VX: 3, VY: 4, HP: 5, FLAGS: 6, SPAWNT: 7, HITF: 8, SLOWT: 9, BURNT: 10, FEART: 11 };
/* bit flags packed into one number instead of six booleans */
const EFLAG = { GHOST: 1, BUFFED: 2, WRATH: 4, RIME: 8, SEAR: 16, AMBUSH: 32, NOCLIP: 64, AIRLEAP: 128 };

/* enemy fields every archetype ships (transform + status tints) */
const ENEMY_COMMON = ["id", "type", "x", "y", "vx", "vy", "r", "hp", "maxHp", "hitFlash",
  "spawnT", "ghost", "boss", "buffed", "wrath", "rime", "sear", "slowT", "burnT", "fearT", "ambush"];
/* per-archetype extras draw.js reads for telegraphs and poses */
const ENEMY_EXTRA = {
  chaser: ["wob"],
  gunner: ["cd"],
  dasher: ["phase", "pt"],
  slammer: ["phase", "pt", "cd"],
  spitter: ["cd", "spin"],
  wisp: ["phase", "pt", "shots"],
  summoner: ["cd", "raised"],
  shade: ["noclip", "bob", "inRock"],
  cinder: ["trailT"],
  slag: ["phase", "pt", "rockA", "jag", "lx", "ly", "airLeap", "jumpCd"],
  slagling: ["phase", "pt", "rockA", "jag", "lx", "ly", "airLeap", "jumpCd"],
  angler: ["phase", "pt", "lureBob", "strikeAng"],
  riptide: ["phase", "pt", "rushAng"],
  phylactery: ["orbA", "orbR", "bob"],
  /* floors VI–VIII: the telegraphs draw-deep.js reads (entities/deep.js) */
  mourner: ["watched"],
  lapse: ["bob"],
  lumen: ["phase", "pt", "beam"],
  penitent: ["faceA", "glintT"],
  drifter: ["phase", "pt", "shots", "dashT", "dashA", "strafe"],
  carrion: ["phase", "pt", "orbA", "high"],
  reflection: ["axis", "ax", "ay", "p0x", "p0y"],
  hollow: ["sub", "phase", "pt", "aimA", "tx", "ty", "marks"],
};
/* boss props that must NOT ship (object refs / host-only bookkeeping) */
const BOSS_SKIP = new Set(["airDst", "convergePos"]);

const PLAYER_FIELDS = ["x", "y", "vx", "vy", "hp", "maxHp", "shield", "shieldMax", "aim", "autoFire",
  "fireT", "dashT", "dashAng", "dashCd", "dashCdBase", "veilT", "veilCdBase", "kickT", "iframes",
  "downed", "gone", "reviveT", "puddleTick", "thrallRecallT", "reprieveCd",
  "hardblood", "hbTimer", "hbStage", "weaponMode", "vampireExcess", "vampireMaxBonus",
  "seekerCd", "seekerMarkX", "seekerMarkY",
  "warpCd", "warpSpeedStacks", "warpSpeedT",
  "sinnerSlashT", "sinnerSlashAng", "sinnerSlashReach", "sinnerSlashDir",
  "sinnerSlash2T", "sinnerSlash2Ang", "sinnerSlash2Dir",
  "kimDraw", "kimDrawT", "kimDrawAng", "kimDrawReach",
  "kimSlashT", "kimSlashAng", "kimSlashReach", "kimSlashDir",
  "kimPoise", "kimMarkId", "kimMarkT",
  "kimDrink", "kimHomelandArmed", "kimRiposte",
  "yiSlashT", "yiSlashAng", "yiSlashReach", "yiSlashDir",
  "yiComboIdx", "yiAnimLife", "yiHoldT",
  "yiGrace", "yiKarmic", "yiPoise", "yiMarkId", "yiMarkT", "yiMarkCd", "yiWeapon",
  "yiOffenseS", "yiOffenseT", "yiUnlockTier", "yiDevice", "yiProc",
  "yiProcReady", "yiProcMaxed", "yiDevice4T", "yiGraceStruck",
  "yiTurnHermesGained", "yiTurnHealed", "yiSkill3Cd", "yiFuriosoUsed",
  "yiWoundState", "yiIndulge", "yiMaskStagger",
  "slLiving", "slDeparted", "slReloadT", "slSkill3Cd", "slSwingT", "slSwingSide", "slS3StrikeT", "slHasteTurn", "slCombatStart",
  "outisGrudge", "outisTattoo", "outisSeal", "outisRising", "outisTattooN",
  "outisSlashT", "outisSlashAng", "outisSlashReach", "outisSlashDir",
  "outisSkill3Cd", "outisCounterT", "outisCounterAnimT", "outisCounterPending",
  "outisMarkId", "outisMarkT", "outisGritArmed", "outisGritT",
  "outisUnpackCd", "outisSealCd", "outisFloorKey",
  "saikaiDmgMul", "saikaiDr", "saikaiT"];

const NUM3 = v => typeof v === "number" ? Math.round(v * 100) / 100 : v;
const QI = v => Math.round(v) || 0;                       // whole pixels
const Q2 = v => Math.round(v * 100) / 100 || 0;           // angles / short timers

function pluck(src, fields, out) {
  out = out || {};
  for (const f of fields) if (src[f] !== undefined) out[f] = NUM3(src[f]);
  return out;
}

const Protocol = {
  _fx: [],            // floatText replays queued since the last snapshot (host)
  _snapN: 0,
  _seen: new Set(),   // host: entity ids whose static head has been delivered
  /* guest: last HUD values pushed to the DOM, so an unchanged readout is not
     rewritten (and re-tweened, and re-reflowed) on every arriving packet */
  _uiHp: "", _uiScore: -1, _uiSeal: "",

  /* a floor change wipes the guest's world, so every static must be re-sent —
     and the HUD gate below must forget what it thinks is on screen */
  resetSeen() { this._seen.clear(); this._uiHp = ""; this._uiScore = -1; this._uiSeal = ""; },

  /* Host: floatText calls funnel here (hooked in coop.js).
     Ordinary damage numbers are NOT worth wire bytes — the guest already
     detects its own cosmetic bullet hits and can print them itself. Only
     callouts it could never infer (crits, REAPED, boss lines, streaks)
     are worth shipping, and even those are capped hard. */
  queueFx(f) { if (this._fx.length < 8) this._fx.push(f); },
  /* a plain damage number is a bare numeric string in the default colour */
  fxWorthSending(txt, color) {
    if (color !== "#e8e2d0") return true;                 // anything tinted is a callout
    return !/^\d+$/.test(String(txt));                    // plain numbers: skip
  },

  /* ---------------- HOST: encode ---------------- */
  /* One boss as a keyed object. Shared by `boss` (Game.boss) and `bs` (every
     boss on the field — THE UNKNOWN's challenge rounds wake two echoes beside it). */
  packBoss(e) {
    const o = pluck(e, ENEMY_COMMON);
    for (const k in e) {
      if (o[k] !== undefined || BOSS_SKIP.has(k)) continue;
      const v = e[k];
      const ty = typeof v;
      if (ty === "function" || (ty === "object" && v !== null && !Array.isArray(v))) continue;
      o[k] = Array.isArray(v) ? v : NUM3(v);
    }
    /* sub-arrays drive telegraphs but mutate slowly — every 3rd snapshot */
    if (this._snapN % 3 === 1) {
      for (const k of ["graves", "vents", "meteors", "cracks", "marks", "wells"])
        if (Array.isArray(e[k])) o[k] = e[k];
    }
    if (e.airDst) o.airDst = { x: QI(e.airDst.x), y: QI(e.airDst.y) };
    return o;
  },
  encodeSnapshot() {
    this._snapN++;
    const s = {
      t: "s", n: this._snapN, time: NUM3(Game.time),
      g: {
        state: Game.state, wave: Game.wave, score: Game.score, kills: Game.kills,
        intermission: NUM3(Game.intermission), hitstop: NUM3(Game.hitstop), slowmo: NUM3(Game.slowmo),
        ceremonyT: NUM3(Game.ceremonyT), comboN: Game.comboN, comboT: NUM3(Game.comboT),
        streakTier: Game.streakTier, mapIdx: Game.mapIdx, loop: Game.loop,
        chestsTotal: Game.chestsTotal, chestsOpened: Game.chestsOpened,
        flawless: Game.flawless, bossId: Game.boss ? Game.boss.id : 0,
        pickupBy: Game.pendingPickupBy,
        seal: SEAL.state,
        /* the saloon's shared buzz rides wherever the party carries it */
        drunk: Q2(Game.drunk), dh: Q2(Game.drunkHold), dt: Q2(Game.drunkT), ds: Q2(Game.drunkSpan),
        bloodfeast: Q2(Game.bloodfeast || 0),
        pvp: Game.pvpMode ? 1 : 0, pvpW: Game.pvpWinner == null ? -1 : Game.pvpWinner,
      },
      pl: players.map(p => {
        const o = pluck(p, PLAYER_FIELDS);
        o.curses = p.curses;
        return o;
      }),
      en: [], enew: [], eb: [], bn: [], pu: [], punew: [], mn: [], sh: [],
      pets: pets.map(pt => ({ type: pt.type, o: pt.owner.idx, x: NUM3(pt.x), y: NUM3(pt.y), orbA: NUM3(pt.orbA), block: pt.block })),
      ch: chests.map(c => [c.id, c.state]),
      hb: healthBoxes.map(h => [h.id, h.state]),
      pk: pickups.map(k => [k.id, NUM3(k.x), NUM3(k.y)]),
      po: portal ? { x: portal.x, y: portal.y, t: NUM3(portal.t) } : null,
      /* WAYWARD PASSENGER — the four rifts and the seams cut between them.
         Host-authored, tiny (four rifts, a handful of live seams). */
      wp: warpPortals.map(o => [o.id, QI(o.x), QI(o.y), Q2(o.t), Q2(o.life), o.twin,
        Q2(o.rot || 0), o.owner && o.owner.idx !== undefined ? o.owner.idx : -1]),
      ws: warpSlashes.map(s => [QI(s.x1), QI(s.y1), QI(s.x2), QI(s.y2), Q2(s.t), Q2(s.life)]),
      /* the final rift (only it exists in a shared run: floors I's small rift is solo) */
      rf: rift && rift.final ? { x: QI(rift.x), y: QI(rift.y), r: QI(rift.r), t: Q2(rift.t) } : null,
      /* floors VI–VIII weather + THE UNKNOWN's whole stage (host-authored) */
      d: typeof encodeDeepWeather === "function" ? encodeDeepWeather() : null,
      u: Game.inUnknown && typeof encodeUnknown === "function" ? encodeUnknown() : null,
      fx: this._fx,
    };
    this._fx = [];
    for (const e of enemies) {
      if (e.dead) continue;
      /* first sighting: the fields that never change again */
      if (!this._seen.has(e.id)) {
        this._seen.add(e.id);
        s.enew.push([e.id, e.type, QI(e.r), QI(e.maxHp), e.boss ? 1 : 0, e.color,
          e.team === "p" ? 1 : 0, e.owner && e.owner.idx !== undefined ? e.owner.idx : -1,
          (e.summoned ? 1 : 0) | (e.inherit ? 2 : 0)]);
      }
      let flags = 0;
      if (e.ghost) flags |= EFLAG.GHOST;
      if (e.buffed) flags |= EFLAG.BUFFED;
      if (e.wrath) flags |= EFLAG.WRATH;
      if (e.rime) flags |= EFLAG.RIME;
      if (e.sear) flags |= EFLAG.SEAR;
      if (e.ambush) flags |= EFLAG.AMBUSH;
      if (e.noclip) flags |= EFLAG.NOCLIP;
      if (e.airLeap) flags |= EFLAG.AIRLEAP;
      const row = [e.id, QI(e.x), QI(e.y), QI(e.vx), QI(e.vy), QI(e.hp), flags,
        Q2(e.spawnT), Q2(e.hitFlash), Q2(e.slowT), Q2(e.burnT), Q2(e.fearT)];
      /* per-archetype telegraph state rides as a trailing object at index 12,
         and only when the type actually has some — most rows end at 11 */
      const ex = ENEMY_EXTRA[e.type];
      if (ex) {
        const extra = pluck(e, ex);
        if (Object.keys(extra).length) row.push(extra);
      }
      s.en.push(row);
    }
    /* bosses: `bs` carries every one (THE UNKNOWN's challenge rounds can have two
       echoes beside it); `boss` stays Game.boss for the HUD/drawing paths */
    const bosses = enemies.filter(e => e.boss && !e.dead);
    if (bosses.length) {
      s.bs = bosses.map(e => this.packBoss(e));
      const gb = Game.boss && !Game.boss.dead ? bosses.indexOf(Game.boss) : -1;
      if (gb >= 0) s.boss = s.bs[gb];
    }
    /* NEW enemy bullets since the last snapshot — shipped once, then guest-simulated.
       Packed: [x, y, vx, vy, r, colorIdx-or-string, homing] */
    for (const b of ebullets) {
      if (b._sent) continue;
      b._sent = true;
      s.eb.push([QI(b.x), QI(b.y), QI(b.vx), QI(b.vy), b.r, b.color, Q2(b.homing || 0)]);
    }
    /* NEW host-side player bullets that are NOT the guest's own gun (those it predicts) */
    for (const b of bullets) {
      if (b._sent) continue;
      b._sent = true;
      if (b.owner && b.owner.idx !== 0) continue;   // guest's own fire — it already drew it
      let bf = 0;
      if (b.pet) bf |= 1;
      if (b.shard) bf |= 2;
      /* visual-only flags: the guest has no `owner` object, so its copy of a
         bullet must carry the few look decisions draw() would otherwise read
         from the warden (Sancho's arrow, a saw shard's violet, bleed's red) */
      if (b.bleed) bf |= 4;
      if (b.owner && b.owner.char === "sancho") bf |= 8;
      if (b.owner && b.owner.char === "shredder") bf |= 16;
      s.bn.push([QI(b.x), QI(b.y), QI(b.vx), QI(b.vy), b.r, Q2(b.life),
        b.venom || 0, b.ember || 0, b.frost || 0, bf]);
    }
    /* puddles: a pool's look never changes after it forms, so only its id and
       fading `t` need repeating. Floor-3 lava rivers can be 100+ of these. */
    for (const pu of puddles) {
      if (!pu.id) assignId(pu);
      if (!this._seen.has(pu.id)) {
        this._seen.add(pu.id);
        let pf = 0;
        if (pu.lava) pf |= 1;
        if (pu.water) pf |= 2;
        if (pu.vortex) pf |= 4;
        if (pu.phase) pf |= 8;
        if (pu.slime) pf |= 16;
        if (pu.ice) pf |= 32;      // the Stilled Hour's black ice (positional, guest can keep it)
        if (pu.lapse) pf |= 64;    // a LAPSE's spilled moment: the drag reads deepMoveMul
        s.punew.push([pu.id, QI(pu.x), QI(pu.y), QI(pu.r), pu.color, pf,
          pu.life === Infinity ? -1 : Q2(pu.life)]);
      }
      s.pu.push([pu.id, Q2(pu.t)]);
    }
    for (const mn of mines) {
      s.mn.push({ x: NUM3(mn.x), y: NUM3(mn.y), t: NUM3(mn.t), life: mn.life, armT: NUM3(mn.armT),
        pulse: NUM3(mn.pulse), o: mn.owner ? mn.owner.idx : 0 });
    }
    for (const sl of shells) {
      s.sh.push({ sx: sl.sx, sy: sl.sy, x: NUM3(sl.x), y: NUM3(sl.y), lx: sl.lx, ly: sl.ly,
        t: NUM3(sl.t), T: sl.T, r: sl.r, o: sl.owner ? sl.owner.idx : 0 });
    }
    /* terrain reconciliation rides every 15th snapshot (~1Hz) — rocks change rarely.
       In the saloon the `sal` tag is what tells the guest which rocks are walls,
       bars and the swinging door, so it must survive the round trip. */
    if (this._snapN % 15 === 1) {
      s.rk = MAP.rocks.map(rc => {
        const o = { id: rc.id, x: rc.x, y: rc.y, w: rc.w, h: rc.h, tone: rc.tone, boss: !!rc.boss };
        if (rc.sal) o.sal = rc.sal;
        /* THE GLASS CHOIR: a pane's mirror face + its note (the boss flips these live) */
        if (rc.mirror) { o.mirror = true; o.pitch = rc.pitch || 659; }
        return o;
      });
    }
    /* the saloon's live conversation/greeting/tab — only while the party is in it */
    if (Game.inSaloon && Game.saloon && typeof encodeSaloon === "function") s.sal = encodeSaloon();
    return s;
  },

  /* ---------------- GUEST: apply ---------------- */
  /* Entities are matched by id and their transforms LERPED toward the
     snapshot (the buffer in coop.js decides the render time); everything
     non-positional is copied straight. */
  applySnapshot(s, blend) {
    const g = s.g;
    Game.wave = g.wave; Game.score = g.score; Game.kills = g.kills;
    Game.intermission = g.intermission; Game.hitstop = 0;   // guest never freezes on host hitstop
    Game.slowmo = g.slowmo; Game.ceremonyT = g.ceremonyT;
    Game.comboN = g.comboN; Game.comboT = g.comboT; Game.streakTier = g.streakTier;
    Game.mapIdx = g.mapIdx; Game.loop = g.loop;
    Game.chestsTotal = g.chestsTotal; Game.chestsOpened = g.chestsOpened;
    Game.flawless = g.flawless;
    Game.bloodfeast = g.bloodfeast || 0;
    /* ONLINE VERSUS rides the snapshot so the guest sees the same match state */
    if (g.pvp !== undefined) {
      const wasPvp = Game.pvpMode;
      Game.pvpMode = !!g.pvp;
      if (Game.pvpMode && !wasPvp && typeof PvpPanel !== "undefined") PvpPanel.onMatchStart();
    }
    if (g.pvpW !== undefined) Game.pvpWinner = g.pvpW < 0 ? null : g.pvpW;
    Game.pendingPickupBy = g.pickupBy;
    SEAL.state = g.seal;
    /* the saloon's shared buzz. The host owns the clock; the guest mirrors it and
       rebuilds every warden when the tier itself changes (the buffs ride recalc). */
    if (g.drunk !== undefined) {
      const lvl = Math.floor(g.drunk);
      Game.drunk = g.drunk; Game.drunkHold = g.dh; Game.drunkT = g.dt; Game.drunkSpan = g.ds;
      if (lvl !== (Game._netDrunkLvl ?? -1)) {
        Game._netDrunkLvl = lvl; Game.drunkBuffLvl = lvl;
        for (const p of players) recalc(p);
      }
      if (typeof paintDrunkHud === "function") paintDrunkHud();
    }
    /* floors VI–VIII weather: the stopped hour, the star and the Glass Choir's light */
    if (s.d && typeof applyDeepWeather === "function") applyDeepWeather(s.d);

    /* players: the partner fully; own warden's non-predicted fields only */
    for (let i = 0; i < s.pl.length && i < players.length; i++) {
      const p = players[i], o = s.pl[i];
      const own = i === Net.localIdx;
      if (!own) {
        /* the partner gets the same target-and-chase treatment as enemies —
           snapping them on each snapshot is what made them judder */
        if (p._tx === undefined) { p.x = o.x; p.y = o.y; }
        p._tx = o.x; p._ty = o.y;
        for (const f of PLAYER_FIELDS) if (f !== "x" && f !== "y" && o[f] !== undefined) p[f] = o[f];
      } else {
        /* authoritative health/status; position stays predicted unless it diverges hard */
        const err = Math.hypot(p.x - o.x, p.y - o.y);
        if (err > 48) { p.x = o.x; p.y = o.y; }
        else if (err > 4) { p.x = lerp(p.x, o.x, 0.08); p.y = lerp(p.y, o.y, 0.08); }
        for (const f of ["hp", "maxHp", "shield", "shieldMax", "iframes", "downed", "gone", "reviveT",
          "hardblood", "hbTimer", "hbStage", "weaponMode", "vampireExcess", "vampireMaxBonus",
          "seekerCd", "seekerMarkX", "seekerMarkY",
          "warpCd", "warpSpeedStacks", "warpSpeedT",
          /* the Middle's ledger and sword clock are HUD state on the guest too */
          "outisGrudge", "outisTattoo", "outisSeal", "outisRising", "outisTattooN",
          "outisSkill3Cd", "outisCounterT", "outisCounterAnimT", "outisMarkId", "outisMarkT", "outisGritArmed", "outisGritT",
          "outisUnpackCd", "outisSealCd", "outisFloorKey", "saikaiDmgMul", "saikaiDr", "saikaiT"])
          if (o[f] !== undefined) p[f] = o[f];
      }
      p.curses = o.curses || {};
    }

    /* enemies: static heads first, then one packed row each */
    const byId = new Map();
    for (const e of enemies) byId.set(e.id, e);
    for (const h of s.enew) {
      let e = byId.get(h[0]);
      if (!e) {
        e = { id: h[0], vx: 0, vy: 0, slowMul: 1, slowT: 0, burnT: 0, burnDps: 0, burnTick: 0,
          hitFlash: 0, dead: false, x: 0, y: 0, _tx: 0, _ty: 0, _fresh: true };
        enemies.push(e); byId.set(e.id, e);
      }
      e.type = h[1]; e.r = h[2]; e.maxHp = h[3]; e.boss = !!h[4]; e.color = h[5];
      e.team = h[6] ? "p" : "e";
      e.owner = h[7] >= 0 ? players[h[7]] : null;
      if (h[8] !== undefined) { e.summoned = !!(h[8] & 1); e.inherit = !!(h[8] & 2); }
      if (e.boss) { e.graves = e.graves || []; e.vents = e.vents || []; e.meteors = e.meteors || [];
        e.cracks = e.cracks || []; e.marks = e.marks || []; e.wells = e.wells || []; }
    }
    const seen = new Set();
    for (const row of s.en) {
      const e = byId.get(row[EF.ID]);
      if (!e) continue;                       // row before its head — next snapshot fixes it
      seen.add(row[EF.ID]);
      const tx = row[EF.X], ty = row[EF.Y];
      /* the authoritative position becomes the TARGET; _cosmeticWorld advances
         and chases it every frame so motion is continuous between snapshots */
      if (e._fresh) { e.x = tx; e.y = ty; e._fresh = false; }
      e._tx = tx; e._ty = ty;
      e.vx = row[EF.VX]; e.vy = row[EF.VY];
      e.hp = row[EF.HP];
      const f = row[EF.FLAGS];
      e.ghost = !!(f & EFLAG.GHOST); e.buffed = !!(f & EFLAG.BUFFED); e.wrath = !!(f & EFLAG.WRATH);
      e.rime = !!(f & EFLAG.RIME); e.sear = !!(f & EFLAG.SEAR); e.ambush = !!(f & EFLAG.AMBUSH);
      e.noclip = !!(f & EFLAG.NOCLIP); e.airLeap = !!(f & EFLAG.AIRLEAP);
      e.spawnT = row[EF.SPAWNT]; e.hitFlash = row[EF.HITF];
      e.slowT = row[EF.SLOWT]; e.burnT = row[EF.BURNT]; e.fearT = row[EF.FEART];
      e.slowMul = e.slowT > 0 ? (e.boss ? 0.7 : 0.45) : 1;
      const extra = row[12];                  // per-archetype telegraph state, when present
      if (extra) for (const k in extra) e[k] = extra[k];
    }
    /* bosses ride as keyed objects — one per live boss, so the challenge rounds
       (two echoes + THE UNKNOWN) all keep their telegraph state */
    const bossList = s.bs && s.bs.length ? s.bs : (s.boss ? [s.boss] : []);
    for (const o of bossList) {
      const b = byId.get(o.id);
      if (!b) continue;
      for (const k in o) {
        if (k === "x" || k === "y" || k === "id") continue;
        b[k] = o[k];
      }
      b._tx = o.x; b._ty = o.y;
      if (b._fresh) { b.x = o.x; b.y = o.y; b._fresh = false; }
      seen.add(b.id);
    }
    if (s.boss) {
      const b = byId.get(s.boss.id);
      if (b) Game.boss = b;
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (!seen.has(enemies[i].id)) enemies.splice(i, 1);   // death FX arrive via the kill event
    }
    if (g.bossId === 0) Game.boss = null;
    /* THE UNKNOWN's stage: floor warnings, glyphs, echoes and lingering effects.
       Applied after the entities so its boss/echo ids resolve. */
    if (s.u && Game.unk && typeof applyUnknownState === "function") applyUnknownState(s.u);

    /* one-shot spawns: enemy bullets + partner bullets → guest-local cosmetic sim */
    for (const b of s.eb)
      ebullets.push({ x: b[0], y: b[1], vx: b[2], vy: b[3], r: b[4], dmg: 0, t: 0, color: b[5], homing: b[6] });
    for (const b of s.bn)
      bullets.push({ x: b[0], y: b[1], vx: b[2], vy: b[3], r: b[4], dmg: 0, t: 0, life: b[5],
        pierce: 0, bounce: 0, homing: 0, venom: b[6], ember: b[7], frost: b[8], storm: 0,
        execute: 0, knock: 0, pet: !!(b[9] & 1), shard: !!(b[9] & 2),
        bleed: !!(b[9] & 4), arrow: !!(b[9] & 8), saw: !!(b[9] & 16), cosmetic: true });

    /* puddles: static head once, then just id + age */
    const puById = new Map();
    for (const pu of puddles) if (pu.id) puById.set(pu.id, pu);
    for (const h of s.punew) {
      let pu = puById.get(h[0]);
      if (!pu) { pu = { id: h[0], tickMap: {}, team: "e", dmg: 0, t: 0 }; puddles.push(pu); puById.set(pu.id, pu); }
      pu.x = h[1]; pu.y = h[2]; pu.r = h[3]; pu.color = h[4];
      pu.lava = !!(h[5] & 1); pu.water = !!(h[5] & 2); pu.vortex = !!(h[5] & 4);
      pu.phase = !!(h[5] & 8); pu.slime = !!(h[5] & 16);
      pu.ice = !!(h[5] & 32); pu.lapse = !!(h[5] & 64);
      pu.life = h[6] === -1 ? Infinity : h[6];
    }
    const puSeen = new Set();
    for (const row of s.pu) {
      puSeen.add(row[0]);
      const pu = puById.get(row[0]);
      if (pu) pu.t = row[1];
    }
    for (let i = puddles.length - 1; i >= 0; i--) if (!puSeen.has(puddles[i].id)) puddles.splice(i, 1);

    /* mines/shells: authoritative copies EXCEPT the guest's own (locally predicted) */
    mines = mines.filter(m => m.owner === localPlayer());
    for (const o of s.mn) if (o.o !== Net.localIdx)
      mines.push({ x: o.x, y: o.y, r: 11, t: o.t, life: o.life, armT: o.armT, pulse: o.pulse });
    shells = shells.filter(m => m.owner === localPlayer());
    for (const o of s.sh) if (o.o !== Net.localIdx)
      shells.push({ sx: o.sx, sy: o.sy, x: o.x, y: o.y, lx: o.lx, ly: o.ly, t: o.t, T: o.T, r: o.r, dmg: 0, hitSet: new Set() });

    /* pets snap to their owner-relative orbits */
    for (let i = 0; i < s.pets.length; i++) {
      const o = s.pets[i];
      let pt = pets[i];
      if (!pt || pt.type !== o.type) {
        pets.length = 0;
        for (const q of s.pets) pets.push(Object.assign(spawnPet(q.type, players[q.o] || players[0]), { x: q.x, y: q.y }));
        break;
      }
      pt._tx = o.x; pt._ty = o.y;
      if (pt._fresh === undefined) { pt.x = o.x; pt.y = o.y; pt._fresh = false; }
      pt.orbA = o.orbA; pt.block = o.block;
    }

    /* chests / health boxes / pickups / portal */
    for (const [id, state] of s.ch) { const c = chests.find(c => c.id === id); if (c) c.state = state; }
    for (const [id, state] of s.hb) { const h = healthBoxes.find(h => h.id === id); if (h) h.state = state; }
    const pkSeen = new Set(s.pk.map(k => k[0]));
    for (let i = pickups.length - 1; i >= 0; i--) if (!pkSeen.has(pickups[i].id)) pickups.splice(i, 1);
    for (const [id, x, y] of s.pk) if (!pickups.find(k => k.id === id)) pickups.push({ id, x, y, r: 20, ids: null, t: 0 });
    portal = s.po ? Object.assign(portal || {}, { x: s.po.x, y: s.po.y, r: 46, t: s.po.t }) : null;
    /* the Passenger's rifts: rebuilt wholesale — four objects, no per-field diffing */
    warpPortals = (s.wp || []).map(o => ({
      id: o[0], x: o[1], y: o[2], t: o[3], life: o[4], twin: o[5], rot: o[6],
      owner: o[7] >= 0 ? players[o[7]] : null, nx: 0, ny: 0, seed: 0,
    }));
    warpSlashes = (s.ws || []).map(o => ({
      x1: o[0], y1: o[1], x2: o[2], y2: o[3], t: o[4], life: o[5], owner: null,
    }));
    /* the final rift: the guest sees (and is prompted by) the same tear in the dark */
    if (s.rf) rift = Object.assign(rift || {}, { x: s.rf.x, y: s.rf.y, r: s.rf.r, t: s.rf.t, final: true });

    /* terrain reconciliation */
    if (s.rk) {
      const byId = new Map(MAP.rocks.map(rc => [rc.id, rc]));
      const want = new Set(s.rk.map(rc => rc.id));
      for (let i = MAP.rocks.length - 1; i >= 0; i--) if (!want.has(MAP.rocks[i].id)) MAP.rocks.splice(i, 1);
      for (const rc of s.rk) {
        const have = byId.get(rc.id);
        if (!have) { MAP.rocks.push(rc); continue; }
        /* the Glass Choir raises panes and the boss shatters them: `rk` is the
           whole list, so mirror/pitch are authoritative (a stricken pane that is
           no longer glass must stop reflecting on the guest too) */
        have.mirror = !!rc.mirror;
        have.pitch = rc.pitch;
        if (rc.sal !== undefined) have.sal = rc.sal;
        if (rc.boss !== undefined) have.boss = rc.boss;
        have.tone = rc.tone;
      }
    }
    /* the saloon's live state (greeting, questions, tab, speech, doors) */
    if (s.sal && Game.inSaloon && Game.saloon && typeof applySaloonState === "function")
      applySaloonState(s.sal);

    /* the host's floaters replay verbatim — damage numbers, callouts, all of it */
    for (const f of s.fx) floatText(f.x, f.y, f.txt, f.color, f.size, f.opt);

    /* =========================================================
       HUD, only when it actually moved.

       These three were called unconditionally on every packet. That is a dozen
       times a second, every second of a co-op run, and they are not cheap:
       updateHp() runs a document.querySelector and rewrites four elements,
       updateSeals() filters the health-box array, and updateScore() forces a
       synchronous reflow (`void offsetWidth`) and then RESTARTS a
       requestAnimationFrame tween that writes textContent every frame until it
       lands. The tween never got to finish before the next packet restarted it,
       so the guest carried a permanent extra rAF loop plus a reflow storm —
       felt as general co-op jank rather than anything nameable. Gate them on a
       cheap signature and they fire only on real change.
       ========================================================= */
    const me = localPlayer();
    const mates = players.filter(o => o !== me);
    const hpSig = (me ? me.hp + "/" + me.maxHp + "/" + me.shield : "-") + "|" +
                  mates.map(o => o.hp + "/" + o.maxHp + "/" + (o.downed ? 1 : 0) + "/" + (o.gone ? 1 : 0)).join("|");
    if (hpSig !== this._uiHp) { this._uiHp = hpSig; updateHp(); }
    if (Game.score !== this._uiScore) { this._uiScore = Game.score; updateScore(); }
    const sealSig = Game.chestsOpened + "/" + Game.chestsTotal + "/" +
                    (healthBoxes ? healthBoxes.length : 0) + "/" +
                    (healthBoxes ? healthBoxes.reduce((n, h) => n + (h.state === "sealed" ? 1 : 0), 0) : 0);
    if (sealSig !== this._uiSeal) { this._uiSeal = sealSig; updateSeals(); }
  },
};
