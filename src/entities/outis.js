/* =========================================================
   RUNEGUN · THE MIDDLE NURSEFATHER (Outis)
   The House of Spiders keeps a ledger; the Middle collects.
   Blunt melee · Burn + Bleed · Grudge → Vengeance Tattoo ·
   the sealed Lævateinn opening in three stages.
   ========================================================= */
"use strict";

/* ---------------------------------------------------------
   TUNING
   --------------------------------------------------------- */
const OUTIS_GRUDGE_MAX = 30;          // the ledger's ceiling
const OUTIS_GRUDGE_HIT = 2;           // a blow to Outis
const OUTIS_GRUDGE_ALLY = 1;          // a blow to the partner
const OUTIS_GRUDGE_MARK_KILL = 4;     // felling the marked horror
const OUTIS_TATTOO_COST = 5;          // Grudge spent per Vengeance Tattoo
const OUTIS_TATTOO_MAX = 3;

const OUTIS_SEAL_AT = [0.80, 0.50, 0.25];   // vitality fractions that open seals 1/2/3
const OUTIS_SEAL_GAP = 0.55;                // seconds between seal breaks
const OUTIS_RISING_DMG = 0.08;              // +8% bite per open seal
const OUTIS_SEAL2_BLEED = 1;                // the second seal deepens the wound
const OUTIS_LAEV_BONUS = 0.20;              // Lævateinn's own edge
const OUTIS_LAEV_S3_MUL = 1.35;

const OUTIS_BLEED = 2;                      // innate Bleed stacks on every cut
const OUTIS_BURN_T = 2.4;                   // Burn duration once the first seal opens
const OUTIS_BURN_DPS = 5;
const OUTIS_BIND_T = 1.6;                   // "Bind" reads as Slow
const OUTIS_PARALYZE_T = 0.95;
const OUTIS_PARALYZE_IMMUNE = 3.0;

const OUTIS_MARK_TIME = 8;
const OUTIS_MARK_BONUS = 0.25;

const OUTIS_REACH_BASE = 118;
const OUTIS_HALF_ARC = 0.86;
const OUTIS_SLASH_LIFE = 0.26;
const OUTIS_SWEEP_SHARE = 0.5;
const OUTIS_TWIN_GAP = 34;
const OUTIS_TWIN_HALF = 0.2;

const OUTIS_SKILL3_CD = 6;
const OUTIS_SKILL3_BASE = 1.15;
const OUTIS_SKILL3_PER_GRUDGE = 0.05;

const OUTIS_COUNTER_RANGE = 132;
const OUTIS_COUNTER_MUL = 0.55;
const OUTIS_COUNTER_CD = 1.8;
const OUTIS_COUNTER_LIFE = 0.24;

const OUTIS_UNPACK_HP = 0.12;
const OUTIS_UNPACK_CD = 6;

const OUTIS_GRIT_AT = 0.50;
const OUTIS_GRIT_TIME = 6;

const OUTIS_TATTOO_N = 3;                   // every third tattooed cut paralyzes

const OUTIS_COL = {
  coatDark: "#170d0f", coatHi: "#4a2328",
  leather: "#14100f", leatherHi: "#3a2226",
  web: "#c9b8c0", webDark: "#5a4448",
  steel: "#cfc9c0", steelDark: "#3a3330", steelEdge: "#fff4d8",
  ember: "#ff7a3d", flame: "#ffb347", gold: "#ffd23d",
  eye: "#ff4d5e", eyeCore: "#ffe0d0",
  blood: "#7d1018", bloodHi: "#c0282f",
  tattoo: "#ff4d5e", mark: "#ff5a6b",
};

/* ---------------------------------------------------------
   STATE
   --------------------------------------------------------- */
function outisVitals(p) {
  if (!p) return;
  if (p.outisGrudge === undefined) p.outisGrudge = 0;
  if (p.outisTattoo === undefined) p.outisTattoo = 0;
  if (p.outisSeal === undefined) p.outisSeal = 0;
  if (p.outisRising === undefined) p.outisRising = 0;
  if (p.outisSlashT === undefined) p.outisSlashT = 0;
  if (p.outisSlashAng === undefined) p.outisSlashAng = 0;
  if (p.outisSlashReach === undefined) p.outisSlashReach = OUTIS_REACH_BASE;
  if (p.outisSlashDir === undefined) p.outisSlashDir = 1;
  if (p.outisSkill3Cd === undefined) p.outisSkill3Cd = 0;
  if (p.outisCounterT === undefined) p.outisCounterT = 0;
  if (p.outisCounterAnimT === undefined) p.outisCounterAnimT = 0;
  if (p.outisCounterPending === undefined) p.outisCounterPending = 0;
  if (p.outisMarkId === undefined) p.outisMarkId = null;
  if (p.outisMarkT === undefined) p.outisMarkT = 0;
  if (p.outisGritArmed === undefined) p.outisGritArmed = false;
  if (p.outisGritT === undefined) p.outisGritT = 0;
  if (p.outisUnpackCd === undefined) p.outisUnpackCd = 0;
  if (p.outisSealCd === undefined) p.outisSealCd = 0;
  if (p.outisTattooN === undefined) p.outisTattooN = 0;
  if (p.outisFloorKey === undefined) p.outisFloorKey = null;
}

function outisAuthority() {
  return !(typeof Net !== "undefined" && Net.active && Net.role === "guest");
}

function outisSealKey() {
  return (Game.mapIdx == null ? 0 : Game.mapIdx) + ":" + (Game.loop || 0);
}

/* Every floor is a fresh encounter: the ledger closes, the sword re-seals,
   and Ridiculous Grit is armed again. */
function outisResetFloor(p) {
  if (!p) return;
  p.outisGrudge = 0;
  p.outisTattoo = 0;
  p.outisSeal = 0;
  p.outisRising = 1;  // the sealed sword opens the ledger with one stack of fever
  p.outisSlashT = 0;
  p.outisSkill3Cd = 0;
  p.outisCounterT = 0;
  p.outisCounterAnimT = 0;
  p.outisCounterPending = 0;
  p.outisMarkId = null;
  p.outisMarkT = 0;
  p.outisGritArmed = false;
  p.outisGritT = 0;
  p.outisUnpackCd = 0;
  p.outisSealCd = 0;
  p.outisTattooN = 0;
  p.outisFloorKey = outisSealKey();
}

/* ---------------------------------------------------------
   GRUDGE · VENGEANCE TATTOO
   --------------------------------------------------------- */
function outisGainGrudge(p, n) {
  if (!p || !(n > 0) || !outisAuthority()) return;
  const before = p.outisGrudge || 0;
  p.outisGrudge = Math.min(OUTIS_GRUDGE_MAX, before + n);
  if (p === localPlayer() && before < OUTIS_GRUDGE_MAX && p.outisGrudge >= OUTIS_GRUDGE_MAX)
    floatText(p.x, p.y - 40, "LEDGER FULL", OUTIS_COL.tattoo, 14);
}

function outisSpendGrudge(p, n) {
  if (!p) return 0;
  const spent = Math.min(p.outisGrudge || 0, Math.max(0, n));
  if (outisAuthority()) p.outisGrudge = Math.max(0, (p.outisGrudge || 0) - spent);
  return spent;
}

/* ---------------------------------------------------------
   VENGEANCE MARK — the horror that last wronged her
   --------------------------------------------------------- */
function outisMarkedFoe(p) {
  if (!p || !(p.outisMarkT > 0) || p.outisMarkId == null) return null;
  for (const e of enemies) if (e.id === p.outisMarkId && !e.dead && e.hp > 0) return e;
  return null;
}
function outisIsMarked(p, e) {
  return !!p && !!e && p.outisMarkId != null && e.id === p.outisMarkId && p.outisMarkT > 0;
}
function outisSetMark(p, e) {
  if (!p || !e || e.id == null) return;
  p.outisMarkId = e.id;
  p.outisMarkT = OUTIS_MARK_TIME;
}
function outisClearMark(p) {
  if (!p) return;
  p.outisMarkId = null;
  p.outisMarkT = 0;
}

/* ---------------------------------------------------------
   THE SEALED SWORD [LÆVATEINN]
   --------------------------------------------------------- */
function outisSealName(n) {
  return n >= 3 ? "LÆVATEINN" : n === 2 ? "SECOND SEAL" : n === 1 ? "FIRST SEAL" : "SEALED";
}

function outisBreakSeal(p, forced) {
  if (!p || (p.outisSeal || 0) >= 3) return false;
  p.outisSeal = (p.outisSeal || 0) + 1;
  p.outisSealCd = OUTIS_SEAL_GAP;
  const n = p.outisSeal;
  /* Rising Fever: the sealed sword gives 1 stack, each removed seal gives 2,
     Lævateinn itself gives none (max 5). Fever must burn off before the next
     seal can open — this is what keeps the sword from unsealing too fast. */
  let feverGain = n === 3 ? 0 : 2;
  p.outisRising = Math.min(5, (p.outisRising || 0) + feverGain);
  if (p === localPlayer()) {
    const label = n >= 3 ? "LÆVATEINN — UNSEALED" : outisSealName(n) + " REMOVED";
    floatText(p.x, p.y - 48, label, n >= 3 ? "#fff0c8" : OUTIS_COL.ember, n >= 3 ? 20 : 16);
    if (typeof toast === "function" && n >= 3)
      toast("LÆVATEINN IS AWAKE — [Q] BECOMES COMPLETE AND TOTAL EXTERMINATION");
    if (typeof screenFlash === "function") screenFlash(0.24, n >= 3 ? "255,220,140" : "255,140,60");
    if (typeof haptic === "function") haptic(n >= 3 ? 90 : 55);
  }
  const col = n >= 3 ? "#ffd23d" : "#ff7a3d";
  if (particles.length < 520) {
    const count = n >= 3 ? 20 : 12;
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU + rnd(-0.2, 0.2);
      const d = rnd(8, 26);
      particles.push({
        x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d,
        vx: Math.cos(a) * rnd(50, 190), vy: Math.sin(a) * rnd(50, 190),
        t: 0, life: rnd(0.22, 0.5), r: rnd(1.6, 3.4),
        color: pick([col, "#ffb347", "#7d1018"]),
      });
    }
  }
  if (typeof shockwaves !== "undefined" && shockwaves.length < 60) {
    shockwaves.push({ x: p.x, y: p.y, r: 8, max: n >= 3 ? 240 : 150, speed: 560,
      dmg: 0, hostile: false, hit: true, hitSet: new Set(), color: col });
  }
  Game.shake = Math.max(Game.shake || 0, n >= 3 ? 10 : 6);
  AudioFX.slam();
  return true;
}

/* The sword drinks the wound: at 80 / 50 / 25% vitality the next seal opens. */
function outisCheckSeals(p) {
  if (!p || p.hp <= 0 || p.downed || p.gone) return;
  if ((p.outisSeal || 0) >= 3 || (p.outisSealCd || 0) > 0) return;
  const frac = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  const threshold = OUTIS_SEAL_AT[p.outisSeal || 0];
  if (frac > threshold) return;
  /* Sealed Sword: below 80% HP forces Time to Unpack regardless of Rising Fever. */
  if ((p.outisSeal || 0) === 0) { outisBreakSeal(p, false); return; }
  /* First and Second seal: the sword only opens once Rising Fever has burned off. */
  if ((p.outisRising || 0) <= 0) outisBreakSeal(p, false);
}

/* [R] TIME TO UNPACK! — force the next seal open with blood. */
function outisTryUnpack(p) {
  if (!p || p.char !== "outis") return false;
  outisVitals(p);
  if ((p.outisSeal || 0) >= 3 || (p.outisUnpackCd || 0) > 0) return false;
  if (p.downed || p.gone || p.hp <= 1) return false;
  /* GUEST: the input is already on the wire; the host owns the wound and the seal. */
  if (!outisAuthority()) return true;
  const cost = Math.min(Math.max(1, Math.round(p.hp * OUTIS_UNPACK_HP)), Math.max(0, p.hp - 1));
  p.hp -= cost;
  p.outisUnpackCd = OUTIS_UNPACK_CD;
  p.regenT = 0;
  outisBreakSeal(p, true);
  if (p === localPlayer()) {
    floatText(p.x, p.y - 34, "TIME TO UNPACK!  −" + cost, "#ffb347", 15);
    if (typeof updateHp === "function") updateHp();
  }
  return true;
}

/* ---------------------------------------------------------
   THE BITE
   --------------------------------------------------------- */
/* +18% into a horror already burning AND bleeding — the source's
   "Coin Power +1 for every 6 (Burn + Bleed), max 2", read as a bite. */
function outisStatusMul(e) {
  if (!e) return 0;
  const burn = e.burnT > 0;
  const bleed = e.bleedT > 0;
  return (burn ? 0.06 : 0) + (bleed ? 0.06 : 0) + (burn && bleed ? 0.06 : 0);
}

function outisBite(p, e) {
  const m = p.mods || {};
  let bite = meleeBite(m);
  bite *= 1 + (p.outisRising || 0) * OUTIS_RISING_DMG;
  bite *= 1 + (p.outisTattoo || 0) * 0.04;
  if ((p.outisSeal || 0) >= 3) bite *= 1 + OUTIS_LAEV_BONUS;
  if (outisIsMarked(p, e)) bite *= 1 + OUTIS_MARK_BONUS;
  bite *= 1 + outisStatusMul(e);
  return bite;
}

function outisHitEnemy(p, e, x, y, forceCrit, biteMul, unbroken) {
  const m = p.mods || {};
  /* an UNBROKEN blow (a Vengeance Tattoo is scarred into her arm) always finds
     the gap: a guaranteed crit that walks through wards and shields alike */
  const crit = !!forceCrit || !!unbroken || (m.crit > 0 && Math.random() < m.crit);
  const bite = outisBite(p, e) * (biteMul || 1) * (crit ? (m.critMul || 2.2) : 1);
  const src = {
    owner: p, x, y, melee: true, critHit: crit,
    knock: (m.knock || 0) * (forceCrit ? 1.45 : 1),
  };
  if (unbroken) src.unbroken = true;
  damageEnemy(e, bite, src);

  const guest = typeof Net !== "undefined" && Net.role === "guest";
  if (!e.dead && !guest) {
    /* every cut opens a Bleed; the second seal deepens it */
    const stacks = OUTIS_BLEED + (m.bleed || 0) + ((p.outisSeal || 0) >= 2 ? OUTIS_SEAL2_BLEED : 0);
    e.bleedT = Math.max(e.bleedT || 0, bleedTime(stacks));
    e.bleedDps = Math.max(e.bleedDps || 0, bleedDps(stacks));
    e.bleedBy = p;
    /* Smell of Blood and Fire — from the first seal, the wound burns too */
    if ((p.outisSeal || 0) >= 1) {
      e.burnT = Math.max(e.burnT || 0, OUTIS_BURN_T + (m.ember || 0) * 0.5);
      e.burnDps = Math.max(e.burnDps || 0, OUTIS_BURN_DPS + (m.ember || 0) * 2);
      e.burnBy = p;
    }
    /* Bind — a tattooed cut slows what it opens */
    if ((p.outisTattoo || 0) > 0) e.slowT = Math.max(e.slowT || 0, OUTIS_BIND_T);
  }
  if (!e.dead) applyMeleeElements(p, e, m);
  /* LÆVATEINN's bite leaves a fire-wound: every cut bursts into embers at the
     impact point; crits and UNBROKEN blows flash brighter and hotter. */
  if (!guest && particles.length < 500) outisHitFX(p, e, x, y, crit, unbroken);
  return bite;
}

/* fire/ember burst on a cut landing — matches the Middle's burning sword. */
function outisHitFX(p, e, x, y, crit, unbroken) {
  const hot = crit || unbroken;
  const count = hot ? 14 : 8;
  const cx_ = e.x, cy_ = e.y;
  for (let i = 0; i < count; i++) {
    const a = rnd(0, TAU);
    const sp = rnd(hot ? 140 : 70, hot ? 260 : 150);
    const life = rnd(hot ? 0.35 : 0.2, hot ? 0.55 : 0.4);
    const r = rnd(hot ? 2.6 : 1.6, hot ? 4.2 : 2.8);
    particles.push({
      x: cx_, y: cy_,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      t: 0, life, r,
      color: pick(hot ? ["#ffe6b0", "#ffd23d", "#fff4d8"] : ["#ffb347", "#ff7a3d", "#ff5a3d"]),
    });
  }
  if (hot && particles.length < 500) {
    /* a small lingering coal on the wound */
    particles.push({
      x: cx_, y: cy_,
      vx: rnd(-12, 12), vy: rnd(-12, 12),
      t: 0, life: rnd(0.6, 1.0), r: rnd(2, 3.4),
      color: "#ffd23d",
    });
  }
}

/* one arc of the greatsword; returns the strongest horror it left standing */
function outisCutArc(p, x, y, aim, halfArc, reach, opts) {
  opts = opts || {};
  const m = p.mods || {};
  let best = null, bestHp = -1, hits = 0;
  for (const e of enemies) {
    if (e.dead || e.ghost || e.spawnT > 0 || e.team === "p") continue;
    const dx = e.x - x, dy = e.y - y;
    if (dx * dx + dy * dy > (reach + e.r) ** 2) continue;
    let delta = Math.atan2(dy, dx) - aim;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(delta) > halfArc) continue;
    outisHitEnemy(p, e, x, y, opts.forceCrit, opts.biteMul, opts.unbroken);
    hits++;
    if (e.dead || e.hp <= 0) continue;
    const hp = e.maxHp || e.hp || 0;
    if (hp > bestHp) { bestHp = hp; best = e; }
  }
  /* VERSUS: the same arc cuts a rival warden */
  if (Game.pvpMode) for (const foe of players) {
    if (foe === p || foe.hp <= 0 || foe.downed || foe.gone) continue;
    const dx = foe.x - x, dy = foe.y - y;
    if (dx * dx + dy * dy > (reach + foe.r) ** 2) continue;
    let delta = Math.atan2(dy, dx) - aim;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(delta) > halfArc) continue;
    const crit = !!opts.forceCrit || !!opts.unbroken || (m.crit > 0 && Math.random() < m.crit);
    hurtPlayer(foe, outisBite(p, foe) * (opts.biteMul || 1) * (crit ? (m.critMul || 2.2) : 1),
      { x, y, knock: (m.knock || 0) * 0.6, unbroken: !!opts.unbroken });
    hits++;
  }
  const guest = typeof Net !== "undefined" && Net.role === "guest";
  /* PARALYZE — tattooed cuts stop the strongest horror every third swing */
  if (opts.paralyze && best && !guest) {
    if (!(best.paralyzeImmuneT > 0) && !(best.paralyzeT > 0)) {
      best.paralyzeT = opts.paralyze;
      best.paralyzeImmuneT = OUTIS_PARALYZE_IMMUNE;
      if (p === localPlayer()) floatText(best.x, best.y - best.r - 24, "PARALYZED", "#ffe36e", 13);
    }
  }
  if (opts.mark && best) outisSetMark(p, best);
  return { best, hits };
}

/* ---------------------------------------------------------
   THE SWING
   --------------------------------------------------------- */
function outisSwing(p, x, y, aim) {
  outisVitals(p);
  const m = p.mods || {};
  const reach = OUTIS_REACH_BASE + Math.max(0, (m.size || 4) - 4) * 1.1;
  const arcs = Math.max(1, m.meleeArcs || 1);
  const twin = Math.max(0, m.meleeTwin || 0);
  const mirror = Math.max(0, m.meleeMirror || 0);
  const totalHalf = OUTIS_HALF_ARC + Math.max(0, m.meleeSpread || 0);
  const wedge = totalHalf / arcs;
  const dir = Math.random() < 0.5 ? -1 : 1;

  p.outisSlashT = OUTIS_SLASH_LIFE;
  p.outisSlashAng = aim;
  p.outisSlashReach = reach;
  p.outisSlashDir = dir;
  p.kickT = Math.max(p.kickT || 0, 0.07);

  const unbroken = (p.outisTattoo || 0) > 0;
  let paralyze = 0;
  if (unbroken) {
    p.outisTattooN = (p.outisTattooN || 0) + 1;
    if (p.outisTattooN >= OUTIS_TATTOO_N) {
      p.outisTattooN = 0;
      paralyze = OUTIS_PARALYZE_T;
    }
  }

  for (let i = 0; i < arcs; i++) {
    const a = arcs === 1 ? aim : aim + (-totalHalf + wedge * (2 * i + 1));
    outisCutArc(p, x, y, a, arcs === 1 ? totalHalf : wedge, reach,
      { biteMul: 1, unbroken, paralyze });
  }

  /* TWIN — parallel lanes of the same heavy cut */
  const perpX = Math.cos(aim + Math.PI / 2), perpY = Math.sin(aim + Math.PI / 2);
  for (let i = 0; i < twin; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const off = OUTIS_TWIN_GAP * (Math.floor(i / 2) + 1) * side;
    outisCutArc(p, x + perpX * off, y + perpY * off, aim, OUTIS_TWIN_HALF, reach,
      { biteMul: 0.9, unbroken });
  }
  /* MIRROR — the backswing comes home behind her */
  for (let i = 0; i < mirror; i++) {
    outisCutArc(p, x, y, aim + Math.PI, OUTIS_HALF_ARC * 0.8, reach * 0.9,
      { biteMul: 0.8, unbroken });
  }

  outisTrail(x, y, aim, reach, arcs > 1 ? 10 : 8);
  if (p === localPlayer()) AudioFX.shoot();
  return true;
}

function outisTrail(x, y, aim, reach, amount) {
  if (particles.length >= 520) return;
  for (let i = 0; i < amount; i++) {
    const a = aim + rnd(-0.85, 0.85);
    const d = rnd(reach * 0.3, reach + 6);
    const hot = Math.random() < 0.25;
    particles.push({
      x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
      vx: Math.cos(a) * rnd(60, 220), vy: Math.sin(a) * rnd(60, 220),
      t: 0, life: rnd(0.12, 0.3), r: rnd(1.2, 3),
      color: hot ? pick(["#ffb347", "#ffd23d"]) : pick(["#ff5a3d", "#7d1018", "#c0282f"]),
    });
  }
}

/* ---------------------------------------------------------
   [Q] STAMP OF VENGEANCE / COMPLETE AND TOTAL EXTERMINATION
   --------------------------------------------------------- */
function outisTrySkill3(p) {
  if (!p || p.char !== "outis") return false;
  outisVitals(p);
  if (p.downed || p.gone || p.hp <= 0 || (p.outisSkill3Cd || 0) > 0) return false;
  const m = p.mods || {};
  const spent = Math.max(0, p.outisGrudge || 0);
  const laev = (p.outisSeal || 0) >= 3;
  const reach = (laev ? 190 : 152) + (m.size || 4) * 2;
  const bite = meleeBite(m) * (OUTIS_SKILL3_BASE + spent * OUTIS_SKILL3_PER_GRUDGE)
    * (laev ? OUTIS_LAEV_S3_MUL : 1);

  /* the slam is always a full circle — the Middle does not ask who is behind her */
  p.outisSlashT = OUTIS_SLASH_LIFE * 1.15;
  p.outisSlashAng = p.aim;
  p.outisSlashReach = reach;
  p.outisSlashDir = 1;
  p.kickT = 0.14;
  if (typeof shockwaves !== "undefined" && shockwaves.length < 60) {
    shockwaves.push({
      x: p.x, y: p.y, r: 10, max: reach + 36, speed: 640, dmg: 0,
      hostile: false, hit: true, hitSet: new Set(),
      color: laev ? "#ffd23d" : "#ff5a3d",
    });
  }
  /* cast explosion: the slam erupts in fire at her feet — Lævateinn's roar. */
  if (particles.length < 460) {
    const explCount = laev ? 26 : 16;
    for (let i = 0; i < explCount; i++) {
      const a = rnd(0, TAU);
      const sp = rnd(laev ? 150 : 110, laev ? 300 : 220);
      particles.push({
        x: p.x, y: p.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        t: 0, life: rnd(laev ? 0.5 : 0.35, laev ? 0.8 : 0.55),
        r: rnd(laev ? 3 : 2, laev ? 5 : 3.4),
        color: pick(laev ? ["#ffe6b0", "#ffd23d", "#ffb347"] : ["#ffb347", "#ff7a3d", "#ff5a3d"]),
      });
    }
    if (particles.length < 460) {
      particles.push({
        x: p.x, y: p.y, vx: 0, vy: 0,
        t: 0, life: laev ? 0.35 : 0.25, r: laev ? 14 : 9,
        color: laev ? "#ffe6b0" : "#ffb347",
      });
    }
  }
  Game.shake = Math.max(Game.shake || 0, laev ? 14 : 10);
  AudioFX.slam();
  if (typeof toast === "function" && laev)
    toast("COMPLETE AND TOTAL EXTERMINATION");

  outisCutArc(p, p.x, p.y, p.aim, Math.PI, reach, {
    forceCrit: true, biteMul: bite / Math.max(1, meleeBite(m)),
    unbroken: true, paralyze: laev ? 1.4 : OUTIS_PARALYZE_T,
  });

  p.outisSkill3Cd = OUTIS_SKILL3_CD;
  if (outisAuthority()) {
    p.outisGrudge = 0;
    const gain = Math.min(OUTIS_TATTOO_MAX - (p.outisTattoo || 0), Math.floor(spent / OUTIS_TATTOO_COST));
    if (gain > 0) {
      p.outisTattoo = Math.min(OUTIS_TATTOO_MAX, (p.outisTattoo || 0) + gain);
      if (p === localPlayer())
        floatText(p.x, p.y - 38, "VENGEANCE TATTOO ×" + p.outisTattoo, OUTIS_COL.tattoo, 15);
    }
    /* Using Stamp of Vengeance spends 1 Rising Fever (once per turn). */
    if (!p.outisRisingQUsed) {
      p.outisRising = Math.max(0, (p.outisRising || 0) - 1);
      p.outisRisingQUsed = true;
    }
  }
  if (p === localPlayer())
    floatText(p.x, p.y - 56, laev ? "COMPLETE AND TOTAL EXTERMINATION" : "STAMP OF VENGEANCE",
      laev ? "#fff0c8" : "#ffb347", laev ? 18 : 16);
  return true;
}

/* ---------------------------------------------------------
   RULE VIOLATION — the counter
   --------------------------------------------------------- */
function outisCounterSweep(p) {
  if (!p || p.char !== "outis") return;
  outisVitals(p);
  const m = p.mods || {};
  const reach = OUTIS_COUNTER_RANGE + (m.size || 4) * 2;
  p.outisCounterAnimT = OUTIS_COUNTER_LIFE;
  p.outisSlashT = OUTIS_SLASH_LIFE;
  p.outisSlashAng = p.aim;
  p.outisSlashReach = reach;
  p.outisSlashDir = 1;
  for (const e of enemies) {
    if (e.dead || e.ghost || e.spawnT > 0 || e.team === "p") continue;
    if (dist2(p.x, p.y, e.x, e.y) > (reach + e.r) ** 2) continue;
    outisHitEnemy(p, e, p.x, p.y, false, OUTIS_COUNTER_MUL, (p.outisTattoo || 0) > 0);
  }
  if (Game.pvpMode) for (const foe of players) {
    if (foe === p || foe.hp <= 0 || foe.downed || foe.gone) continue;
    if (dist2(p.x, p.y, foe.x, foe.y) > (reach + foe.r) ** 2) continue;
    hurtPlayer(foe, outisBite(p, foe) * OUTIS_COUNTER_MUL,
      { x: p.x, y: p.y, knock: 90, unbroken: (p.outisTattoo || 0) > 0 });
  }
  if (typeof shockwaves !== "undefined" && shockwaves.length < 60) {
    shockwaves.push({
      x: p.x, y: p.y, r: 8, max: reach, speed: 700, dmg: 0,
      hostile: false, hit: true, hitSet: new Set(), color: "#ffd23d",
    });
  }
  Game.shake = Math.max(Game.shake || 0, 8);
  AudioFX.slam();
  if (p === localPlayer()) floatText(p.x, p.y - 30, "RULE VIOLATION", "#ffb347", 14);
}

/* ---------------------------------------------------------
   HOOKS
   --------------------------------------------------------- */
function outisOnHurt(p, src, dmg) {
  if (!p || p.char !== "outis") return;
  outisVitals(p);
  outisGainGrudge(p, OUTIS_GRUDGE_HIT);
  /* the horror that last wronged her wears the mark */
  if (src && src.id != null && !src.dead && src.hp > 0) outisSetMark(p, src);
  /* RIDICULOUS GRIT — once per floor, at half vitality, the Middle refuses.
     A warded hit is eaten outright, exactly like a rune's shield. */
  const frac = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  if (!p.outisGritArmed && frac <= OUTIS_GRIT_AT) {
    p.outisGritArmed = true;
    p.outisGritT = OUTIS_GRIT_TIME;
    if (outisAuthority()) p.shield = Math.max(p.shield || 0, 1);
    if (p === localPlayer()) {
      floatText(p.x, p.y - 34, "RIDICULOUS GRIT", "#ffd23d", 15);
      if (typeof updateHp === "function") updateHp();
    }
    AudioFX.chest();
  }
  /* RULE VIOLATION — while tattooed, a blow is answered */
  if ((p.outisTattoo || 0) > 0 && (p.outisCounterT || 0) <= 0) {
    p.outisCounterT = OUTIS_COUNTER_CD;
    p.outisCounterPending = 0.07;
  }
}

function outisAllyHurt(p) {
  if (!p || p.char === "outis" || typeof players === "undefined" || Game.pvpMode) return;
  for (const o of players) {
    if (o !== p && o.char === "outis" && o.hp > 0 && !o.downed)
      outisGainGrudge(o, OUTIS_GRUDGE_ALLY);
  }
}

function outisOnKill(p, e) {
  if (!p || p.char !== "outis") return;
  if (outisIsMarked(p, e)) {
    outisGainGrudge(p, OUTIS_GRUDGE_MARK_KILL);
    outisClearMark(p);
    if (p === localPlayer()) floatText(e.x, e.y - 20, "VENGEANCE PAID", "#ffd23d", 14);
  }
}

/* SAIKAI [再会] — when this warden falls, a House of Spiders ally inherits
   the grudge. Ryōshū is not built yet; the hook is generic so any future
   `houseOfSpiders` warden receives it the day they arrive. */
function outisSaikaiOnDown(p) {
  if (!p || p.char !== "outis" || typeof players === "undefined" || Game.pvpMode) return;
  for (const o of players) {
    if (o === p || o.gone || o.hp <= 0) continue;
    const c = CHARS[o.char];
    if (!c || !c.houseOfSpiders) continue;
    o.saikaiDmgMul = Math.max(o.saikaiDmgMul || 1, 1.25);
    o.saikaiDr = Math.max(o.saikaiDr || 0, 0.20);
    o.saikaiT = 60;
    if (o === localPlayer()) {
      floatText(o.x, o.y - 42, "SAIKAI — THE MIDDLE REMEMBERS", "#ff4d5e", 16);
      if (typeof toast === "function") toast("SAIKAI — OUTIS'S VENGEANCE PASSES TO YOU");
    }
  }
}

function outisTick(p, dt) {
  if (!p) return;
  outisVitals(p);
  if (p.outisFloorKey !== outisSealKey()) outisResetFloor(p);
  p.outisSlashT = Math.max(0, (p.outisSlashT || 0) - dt);
  p.outisSkill3Cd = Math.max(0, (p.outisSkill3Cd || 0) - dt);
  p.outisCounterT = Math.max(0, (p.outisCounterT || 0) - dt);
  p.outisCounterAnimT = Math.max(0, (p.outisCounterAnimT || 0) - dt);
  p.outisUnpackCd = Math.max(0, (p.outisUnpackCd || 0) - dt);
  p.outisSealCd = Math.max(0, (p.outisSealCd || 0) - dt);
  p.outisGritT = Math.max(0, (p.outisGritT || 0) - dt);
  if (p.outisMarkT > 0) {
    p.outisMarkT = Math.max(0, p.outisMarkT - dt);
    if (!outisMarkedFoe(p)) { p.outisMarkId = null; p.outisMarkT = 0; }
  }
  if ((p.outisCounterPending || 0) > 0) {
    p.outisCounterPending = Math.max(0, p.outisCounterPending - dt);
    if (p.outisCounterPending <= 0) outisCounterSweep(p);
  }
  if (outisAuthority()) {
    outisCheckSeals(p);
    /* RISING FEVER decay: once per turn (at turn end / wave intermission),
       and once per turn when Stamp of Vengeance is used. Flags reset per wave. */
    const gw = Game.wave || 0;
    if ((p.outisRisingWave || -1) !== gw) {
      p.outisRisingWave = gw;
      p.outisRisingQUsed = false;
    }
    /* RISING FEVER decay: once per turn at turn end (wave intermission).
       Spend 1 Fever the moment the intermission begins, once per turn. */
    const inIntermission = Game.intermission > 0;
    if (inIntermission && !p.outisRisingInIntermission && (p.outisRising || 0) > 0) {
      p.outisRising = Math.max(0, p.outisRising - 1);
    }
    p.outisRisingInIntermission = inIntermission;
  }
}

/* ---------------------------------------------------------
   HUD — seals, Grudge, Tattoo, the mark's clock
   --------------------------------------------------------- */
let lastOutisCue = "";
function updateOutisCue(p) {
  const el = typeof document !== "undefined" ? $("outisCue") : null;
  if (!el) return;
  const active = !!p && p.char === "outis";
  if (!active) { lastOutisCue = ""; el.className = ""; return; }
  const seal = p.outisSeal || 0;
  const pips = "\u25c6".repeat(seal) + "\u25c7".repeat(3 - seal);
  let txt = "SEAL " + pips + " " + (seal >= 3 ? "LÆVATEINN" : outisSealName(seal));
  txt += " · GRUDGE " + (p.outisGrudge || 0) + "/" + OUTIS_GRUDGE_MAX;
  txt += " · FEVER " + (p.outisRising || 0) + "/5";
  if ((p.outisTattoo || 0) > 0) txt += " · TATTOO " + p.outisTattoo + "/" + OUTIS_TATTOO_MAX;
  if ((p.outisSkill3Cd || 0) > 0) txt += " · [Q] " + p.outisSkill3Cd.toFixed(1) + "s";
  else txt += " · [Q] " + (seal >= 3 ? "EXTERMINATION" : "READY");
  if (seal < 3 && (p.outisUnpackCd || 0) <= 0) txt += " · [R] UNPACK";
  if (p.outisMarkT > 0) txt += " · MARK " + p.outisMarkT.toFixed(1) + "s";
  if (p.outisGritT > 0) txt += " · GRIT";
  if ((p.outisCounterT || 0) > 0) txt += " · COUNTER " + p.outisCounterT.toFixed(1) + "s";
  const cls = "on"
    + (seal >= 3 ? " laevateinn" : seal === 2 ? " seal2" : seal === 1 ? " seal1" : "")
    + ((p.outisSkill3Cd || 0) <= 0 ? " ready" : "");
  if (lastOutisCue !== txt + cls) {
    lastOutisCue = txt + cls;
    el.textContent = txt;
    el.className = cls;
  }
}

/* ---------------------------------------------------------
   RENDER
   --------------------------------------------------------- */
function drawOutisSlashArc(px, py, ang, reach, k, alpha, dir, scale) {
  const span = OUTIS_HALF_ARC * 0.92 * (scale || 1);
  const prog = k < OUTIS_SWEEP_SHARE ? k / OUTIS_SWEEP_SHARE : 1;
  const d = dir < 0 ? -1 : 1;
  const start = d > 0 ? -span : span;
  const end = -start;
  const head = start + (end - start) * prog;
  const trail = 1.35 * (scale || 1) + 0.5;
  const tail = d > 0 ? Math.max(start, head - trail) : Math.min(start, head + trail);
  const linger = k < OUTIS_SWEEP_SHARE ? 1 : 1 - (k - OUTIS_SWEEP_SHARE) / (1 - OUTIS_SWEEP_SHARE);
  const fade = alpha * Math.pow(Math.max(0, linger), 0.8);
  if (fade <= 0.01 || Math.abs(head - tail) < 0.02) return;
  const R = reach * (0.92 + 0.08 * prog);
  const lo = Math.min(head, tail), hi = Math.max(head, tail);
  cx.save();
  cx.translate(px, py);
  cx.rotate(ang);
  cx.lineCap = "round";
  cx.globalAlpha = fade * 0.5;
  cx.strokeStyle = "#ff5a3d";
  cx.shadowColor = "#ff5a3d"; cx.shadowBlur = 18;
  cx.lineWidth = 7;
  cx.beginPath(); cx.arc(0, 0, R, lo, hi); cx.stroke();
  cx.globalAlpha = fade * 0.95;
  cx.strokeStyle = "#ffd23d";
  cx.shadowBlur = 6; cx.lineWidth = 2.2;
  cx.beginPath(); cx.arc(0, 0, R, lo, hi); cx.stroke();
  cx.restore();
}

function drawOutisMark(P) {
  const e = outisMarkedFoe(P);
  if (!e) return;
  const t = Game.time;
  cx.save();
  cx.translate(e.x, e.y);
  cx.rotate(t * 1.3);
  cx.globalAlpha = 0.8;
  cx.strokeStyle = OUTIS_COL.mark;
  cx.lineWidth = 1.5;
  const r0 = e.r + 5, r1 = e.r + 11;
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU;
    cx.beginPath();
    cx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    cx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    cx.stroke();
  }
  /* a small web, so the House of Spiders is visible on the mark */
  cx.globalAlpha = 0.45;
  cx.lineWidth = 0.8;
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU + Math.PI / 4;
    cx.beginPath();
    cx.arc(0, 0, r1, a, a + 0.55);
    cx.stroke();
  }
  cx.restore();
  cx.globalAlpha = 1;
}

function drawOutisWarden(P, px, py, aim, col, tint, hpFrac) {
  outisVitals(P);
  const t = Game.time;
  const seal = P.outisSeal || 0;
  const tattoo = P.outisTattoo || 0;
  const grudge = P.outisGrudge || 0;

  drawOutisMark(P);

  /* the Grudge halo: the ledger's heat */
  if (grudge > 0) {
    cx.save();
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
    cx.globalAlpha = 0.08 + 0.18 * (grudge / OUTIS_GRUDGE_MAX);
    cx.strokeStyle = "#b5162a";
    cx.lineWidth = 2;
    cx.beginPath(); cx.arc(px, py, 17 + pulse * 2, 0, TAU); cx.stroke();
    cx.restore();
    cx.globalAlpha = 1;
    cx.shadowBlur = 0;
  }

  /* the counter's ring */
  if (P.outisCounterAnimT > 0) {
    const k = 1 - P.outisCounterAnimT / OUTIS_COUNTER_LIFE;
    cx.save();
    cx.globalAlpha = Math.max(0, 1 - k) * 0.85;
    cx.strokeStyle = "#ffd23d";
    cx.shadowColor = "#ff7a3d"; cx.shadowBlur = 14;
    cx.lineWidth = 3;
    cx.beginPath(); cx.arc(px, py, (OUTIS_COUNTER_RANGE + P.r) * (0.45 + 0.55 * k), 0, TAU); cx.stroke();
    cx.restore();
    cx.globalAlpha = 1;
    cx.shadowBlur = 0;
  }

  /* ---- the hat: a broad black brim pushed back off the face, with a low crown.
     Drawn first so the red coat and the one gold-red eye sit in front of it. ---- */
  cx.save();
  cx.translate(px, py);
  cx.rotate(aim);
  cx.fillStyle = "#120d0f";
  cx.beginPath(); cx.ellipse(-8, 0, 9.6, 8.2, 0, 0, TAU); cx.fill();
  cx.fillStyle = "#241a18";
  cx.beginPath(); cx.ellipse(-8.4, 0, 5.4, 4.8, 0, 0, TAU); cx.fill();
  cx.strokeStyle = "#7d1a22"; cx.lineWidth = 1; cx.globalAlpha = 0.5;
  cx.beginPath(); cx.ellipse(-8, 0, 7.4, 6.4, 0, 0, TAU); cx.stroke();
  cx.globalAlpha = 1;
  cx.restore();

  /* ---- body: a broad, long-coated bruiser ---- */
  cx.save();
  cx.translate(px, py);
  cx.rotate(aim);
  /* the coat */
  cx.fillStyle = col;
  cx.beginPath();
  cx.moveTo(9, -8);
  cx.quadraticCurveTo(-2, -11.5, -12, -5.5);
  cx.quadraticCurveTo(-16, 0, -12, 5.5);
  cx.quadraticCurveTo(-2, 11.5, 9, 8);
  cx.quadraticCurveTo(12.5, 0, 9, -8);
  cx.closePath(); cx.fill();
  cx.strokeStyle = OUTIS_COL.coatDark; cx.lineWidth = 1.1; cx.stroke();
  /* a lighter leading edge so the red reads under the dark mantle */
  cx.fillStyle = OUTIS_COL.coatHi; cx.globalAlpha = 0.55;
  cx.beginPath();
  cx.moveTo(7, -5.5);
  cx.quadraticCurveTo(3, 0, 7, 5.5);
  cx.quadraticCurveTo(11, 3, 11.5, 0);
  cx.quadraticCurveTo(11, -3, 7, -5.5);
  cx.closePath(); cx.fill();
  cx.globalAlpha = 1;
  /* the dark mantle across the shoulders — narrow, so the coat still shows */
  cx.fillStyle = OUTIS_COL.leather;
  cx.beginPath();
  cx.ellipse(-9, 0, 5.4, 7.4, 0, 0, TAU); cx.fill();
  cx.fillStyle = OUTIS_COL.leatherHi;
  cx.beginPath();
  cx.ellipse(-8.5, 0, 3.4, 5.4, 0, 0, TAU); cx.fill();
  /* the red cravat / House of Spiders sash */
  cx.fillStyle = "#b5162a";
  cx.beginPath();
  cx.moveTo(3.5, -2.6); cx.lineTo(8.5, 0); cx.lineTo(3.5, 2.6); cx.closePath(); cx.fill();
  /* a silver web stitched across the mantle */
  cx.strokeStyle = OUTIS_COL.webDark; cx.lineWidth = 0.7; cx.globalAlpha = 0.85;
  cx.beginPath(); cx.moveTo(-12, -3.5); cx.lineTo(-7, 0); cx.lineTo(-12, 3.5); cx.stroke();
  cx.beginPath(); cx.moveTo(-9.5, -5); cx.lineTo(-7, 0); cx.lineTo(-9.5, 5); cx.stroke();
  cx.globalAlpha = 1;
  /* the wounds of the floor */
  drawWounds(cx, hpFrac, 12);

  /* Vengeance Tattoos — three scars brand the mantle's flank */
  for (let i = 0; i < 3; i++) {
    const on = i < tattoo;
    cx.save();
    cx.globalAlpha = on ? 0.95 : 0.22;
    cx.strokeStyle = on ? OUTIS_COL.tattoo : OUTIS_COL.coatDark;
    cx.lineWidth = 1.2; cx.lineCap = "round";
    if (on) { cx.shadowColor = OUTIS_COL.tattoo; cx.shadowBlur = 5; }
    const bx = -1 + i * 2.6;
    cx.beginPath(); cx.moveTo(bx, -3.2); cx.lineTo(bx + 1.5, 3.2); cx.stroke();
    cx.restore();
  }
  cx.lineCap = "butt"; cx.shadowBlur = 0; cx.globalAlpha = 1;
  cx.restore();

  /* ---- LÆVATEINN: the sealed greatsword ---- */
  cx.save();
  cx.translate(px, py);
  cx.rotate(aim);
  cx.translate(3, 0);                 // the greatsword rides ahead of the fist
  const bladeLen = seal >= 3 ? 32 : 27;
  /* grip and guard */
  cx.strokeStyle = "#2a1a18"; cx.lineWidth = 4.2; cx.lineCap = "round";
  cx.beginPath(); cx.moveTo(4, 0); cx.lineTo(10, 0); cx.stroke();
  cx.lineCap = "butt";
  cx.fillStyle = "#8a6b2a";
  cx.fillRect(9, -5.2, 2.6, 10.4);
  /* the blade */
  cx.fillStyle = seal >= 3 ? "#ffe6b0" : OUTIS_COL.steel;
  cx.beginPath();
  cx.moveTo(11.5, -3.4);
  cx.lineTo(11.5 + bladeLen, -2.2);
  cx.lineTo(11.5 + bladeLen + 4.5, 0);
  cx.lineTo(11.5 + bladeLen, 2.2);
  cx.lineTo(11.5, 3.4);
  cx.closePath(); cx.fill();
  /* the edge drinks the gun warpaint / ruling rune */
  cx.strokeStyle = tint; cx.lineWidth = 1.3;
  cx.beginPath();
  cx.moveTo(12, -3.2); cx.lineTo(11.5 + bladeLen, -2);
  cx.moveTo(12, 3.2); cx.lineTo(11.5 + bladeLen, 2);
  cx.stroke();
  /* seal 0: the blade is wrapped in dark bandage */
  if (seal < 3) {
    cx.strokeStyle = "#1c1412"; cx.lineWidth = 3.2;
    const bands = 4;
    for (let i = 0; i < bands; i++) {
      const bx = 13.5 + i * (bladeLen - 4) / bands;
      cx.beginPath(); cx.moveTo(bx, -3.6); cx.lineTo(bx + 2.2, 3.6); cx.stroke();
    }
    cx.strokeStyle = "#7d1018"; cx.lineWidth = 1.1;
    cx.beginPath(); cx.moveTo(13.5, -3.4); cx.lineTo(13.5 + bladeLen - 4, 3.4); cx.stroke();
  }
  /* seal 1+: the bandage parts and the ember shows through */
  if (seal >= 1) {
    cx.strokeStyle = OUTIS_COL.ember; cx.lineWidth = 1.4;
    cx.shadowColor = OUTIS_COL.ember; cx.shadowBlur = 8;
    cx.beginPath();
    cx.moveTo(17, -2.2); cx.lineTo(22, 1.4); cx.lineTo(27, -1.8);
    cx.moveTo(24, 2); cx.lineTo(29, -0.4); cx.lineTo(33, 2.4);
    cx.stroke();
    cx.shadowBlur = 0;
  }
  /* seal 3: the true edge, gold-white */
  if (seal >= 3) {
    cx.shadowColor = "#ffd23d"; cx.shadowBlur = 16;
    cx.strokeStyle = "#fff0c8"; cx.lineWidth = 2;
    cx.beginPath();
    cx.moveTo(12, -3.4); cx.lineTo(11.5 + bladeLen + 4, 0); cx.lineTo(12, 3.4);
    cx.stroke();
    cx.shadowBlur = 0;
    for (let i = 0; i < 3; i++) {
      const fx = 14 + i * 9 + Math.sin(t * 7 + i) * 1.6;
      cx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 9 + i * 2);
      cx.fillStyle = i % 2 ? "#ffd23d" : "#ff7a3d";
      cx.beginPath(); cx.ellipse(fx, Math.sin(t * 6 + i) * 2.2, 2.4, 1.2, 0.3, 0, TAU); cx.fill();
    }
    cx.globalAlpha = 1;
  }
  cx.restore();
  cx.shadowBlur = 0;

  /* the eye, last: one long slit under the hat's shadow — red below the second
     seal, gold-white once the sword's heat reaches it */
  cx.save();
  cx.translate(px, py);
  cx.rotate(aim);
  cx.shadowColor = seal >= 2 ? "#ffd23d" : OUTIS_COL.eye;
  cx.shadowBlur = 8;
  cx.fillStyle = seal >= 2 ? "#fff0c8" : "#ff5a68";
  cx.beginPath(); cx.ellipse(4.4, 0, 3.6, 1.7, 0, 0, TAU); cx.fill();
  cx.fillStyle = "#2a0a0c";
  cx.fillRect(5.2, -1.2, 1.2, 2.4);
  cx.shadowBlur = 0;
  cx.restore();

  /* ---- the swing's crescents ---- */
  if (P.outisSlashT > 0) {
    const k = clamp(1 - P.outisSlashT / OUTIS_SLASH_LIFE, 0, 1);
    const dir = P.outisSlashDir < 0 ? -1 : 1;
    const reach = P.outisSlashReach || OUTIS_REACH_BASE;
    drawOutisSlashArc(px, py, P.outisSlashAng - 0.14, reach, k, 1, dir);
    drawOutisSlashArc(px, py, P.outisSlashAng + 0.14, reach, Math.max(0, k - 0.05), 0.7, dir);
  }
  cx.globalAlpha = 1;
  cx.shadowBlur = 0;
}
