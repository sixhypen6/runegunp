/* =========================================================
   RUNEGUN · Persistent meta (the vault save)
   Meta state (bank, unlocks, equipped char/skin, control prefs) and its localStorage load/save.
   ========================================================= */
"use strict";


/* ---------- persistent meta (vault) ---------- */
const Meta = {
  bank: 0, volume: 0.8,
  textSize: "large",   // small-print scale: "normal" · "large" (default) · "huge" — see ui/overlays.js
  schemaV: 4,         // save-shape version — bump when stored keys change meaning (see the metaLoad migration)
  deaths: 0,          // lifetime accepted deaths — paces the run-end interstitial
  seenTutorial: false, // has the first-launch how-to-play walkthrough played once
  seenCutscene: false, // has the intro fall cutscene played once
  unlocked: { "char:gunsmith": true, "skin:bone": true },
  slain: {},          // bestiary: every enemy type / "boss:<kind>" ever put down
  slainFlawless: {},  // the untouched-run twin: "boss:<kind>" ever felled with the run unscarred.
                      // Bosses only — it exists to back the FLAWLESS Play Games achievements,
                      // which are re-asserted from here at every sign-in (see leaderboard.js).
  runesSeen: {},      // glossary: every rune id ever carved into a gun
  char: "gunsmith", skin: "bone",
  boardName: "",      // generated callsign shown on the online score board (Firebase) — never a Google name
  transferId: "",     // unique identity of this descent's progress lineage; one crossing is allowed
                      // (systems/transfer.js, enforced by the /progress ledger in Firebase)
  gunSkin: null,      // warpaint worn on the GUN (SKINS key) or null = unpainted, rune-tinted barrels
  pet: null,          // equipped pet type (PTYPES key) or null for none
  aimMode: "auto",   // mobile: "auto" = 1 stick (move) + auto-aim + auto-fire (default) · "twin" = 2 sticks (move + aim/fire)
  deskMode: "hold",  // desktop: "hold" = aim cursor, fire on hold · "cursor" = aim cursor, auto-fire · "auto" = auto-aim + auto-fire
  keyBinds: null,    // desktop CONTROLS: null = KEY_DEFAULTS (input.js) · else {action: [primary, alt]} of
                     // KeyboardEvent.code ("KeyW" — the physical key) or "Mouse<button>"; null slot = unbound
  padBinds: null,    // desktop controller: null = PAD_DEFAULTS (input.js) · else {action: Standard Gamepad button index}
  ctrlScheme: "buttons", // mobile action controls: "buttons" (repositionable DASH/SEAL) · "gestures" (tap anywhere)
  btnLayout: null,   // null = stock CSS button layout · else {dash:{x,y}, seal:{x,y}} viewport FRACTIONS 0..1
  btnSize: "medium", // mobile DASH/SEAL size: "small"(54) · "medium"(68, default) · "large"(82)
  gestureSwap: false, // gestures scheme: false = tap→seal / 2×→dash (default) · true = tap→dash / 2×→seal
  haptics: true,      // vibration pulses on key combat beats (mobile only; navigator.vibrate)
  shake: true,        // screen shake: false zeroes it where it's drawn (draw() and the intro cutscene)
  advancedNumbers: false, // show exact character stats and marginal rune contributions
  showRuneDescriptions: true, // hide rune-choice prose for a compact, stable card layout
  showVaultDescriptions: true, // hide vault card prose (wards, pets, buffs) for a compact shop
  runePause: true,    // freeze the run while a rune is picked (off: the fight keeps moving)
  pauseOnBlur: true,  // auto-pause a live run when the window/app loses focus
  showHiddenRunes: false,     // easter-egg runes only appear for hidden wardens unless toggled on
  brokerClassicSprite: true,  // SOULBROKER's body: true = geometric "old warden" chassis · false = painted soul-sack
  ambushPriority: true,       // auto-aim and warden abilities favour the foes a rune chest's ambush sends
  warpPick: "far",            // WARP's ambush anchor: "far" (farthest) · "near" (nearest)
  cheatSecret: false,         // the auth-code secret: secret runes always on, reprieve ×3, exterminate ×2, shredder + every pet unlocked
  glow: "full",       // neon halo budget: "full" (default — the intended look) · "half" · "off".
                      // Trades the glow for GPU raster load; see the glow lever in canvas.js.
  zoneFx: true,       // animated rings on pools (poison/lava/water/ice) and the Lapse's
                      // stasis dial. Off skips those paths but keeps the hazard tint.
  juice: "full",      // kill-streak feedback: "full" · "lite" (no whole-screen effects) · "off".
                      // "lite" keeps every INFORMATIONAL element and drops every whole-screen
                      // one — the same axis serves low-end GPUs and photosensitivity.
  juiceSet: false,    // has the player chosen explicitly? OS reduced-motion only sets the
                      // default while this is false — an explicit choice always outranks it.
  runTimer: true,     // speedrun clock in the HUD — display only; records are kept either way
  speedrun: false,    // SPEEDRUN mode: guarantee WARD then SWIFT in the first two rune choices (independent of the clock)
  autoDash: false,    // AUTO DASH: the warden dashes for you whenever the dash is ready (SPACE switches it off mid-run)
  speedBests: {},     // fastest COMPLETED descent per warden id and mode, seconds (0/absent = never cleared)
  /* per-warden online records — the RECKONING's warden boards read these, so a
     SNIPER row shows a SNIPER run even when the player's overall mode best used
     another warden. Shape: mode → charId → record (same tag fields as bests*). */
  charBests: { normal: {}, hard: {}, classic: {}, chaos: {} },
  autoPick: {},      // per-character: { [charId]: { on: bool, reroll: bool, rerollMax: number, pri: { [runeId]: 0-4 }, reqs: { [runeId]: "req" | ["req1","req2"] } } 0=off,1=low,2=mid,3=high,4=ALWAYS; reqs block auto-pick until obtained this run
  /* THE GAUNTLET — boss-rush brackets. Per-warden seconds for the fastest
     complete bracket (0/absent = never finished). Pure local ledger; the FB
     board has no gauntlet mode yet. */
  gauntletBests: {},
  bests: {            // personal records (local leaderboard — you vs your own past runs)
    score: 0,               // max Game.score
    survivedSec: 0,         // longest single run, floor(Game.time)
    wave: 0,                // max Game.wave
    depth: 0,               // max depth() (raw; display as +1)
    speedSec: 0,            // fastest completed descent (THE UNKNOWN felled), seconds
    voidKills: 0,           // lifetime count of void bosses slain
    fastestVoidClearSec: 0, // min run-time at first void kill; 0 = never
    longestAfterVoidSec: 0, // max survival AFTER the void clear ("how long they last if they continue")
    /* the loadout that PRODUCED score — shown beside the online board's top
       rows. Recorded only when the score improves, so it can never describe a
       different run than the number next to it. `tag` says the loadout was
       actually WITNESSED: a record from before the board showed loadouts has
       the defaults below and must not be labelled with them. */
    char: "gunsmith",       // CHARS key
    runes: "",              // comma-separated rune ids, acquisition order
    challenge: "",          // CHAOS modifier id behind the record ("" = standard / not chaos)
    tag: false,             // true once this record's own run was captured
    /* the loadout behind the fastest CLEAR — its own record, captured in
       systems/speedrun.js when the time improves, so a clear row never borrows
       the warden from the souls record above */
    clearChar: "gunsmith",  // CHARS key
    clearRunes: "",         // comma-separated rune ids, acquisition order
    clearPet: "",           // PTYPES key
    clearChallenge: "",     // CHAOS modifier id behind the clear ("" = standard)
    clearTag: false,        // true once that clear's loadout was captured
  },
  bestsHard: {        // personal records on HARD descents (lifetime void stats stay in bests above)
    score: 0,               // max Game.score on hard runs
    survivedSec: 0,         // longest single hard run
    wave: 0,                // max wave on hard
    depth: 0,               // max depth on hard
    speedSec: 0,            // fastest completed hard descent, seconds
    char: "gunsmith",
    runes: "",
    challenge: "",
    tag: false,
    clearChar: "gunsmith",
    clearRunes: "",
    clearPet: "",
    clearChallenge: "",
    clearTag: false,
  },
  bestsClassic: {     // personal records on CLASSIC descents — the run ends at THE EVENT HORIZON
    score: 0,
    survivedSec: 0,
    wave: 0,
    depth: 0,
    speedSec: 0,
    char: "gunsmith",
    runes: "",
    challenge: "",
    tag: false,
    clearChar: "gunsmith",
    clearRunes: "",
    clearPet: "",
    clearChallenge: "",
    clearTag: false,
  },
  bestsChaos: {       // personal records on CHAOS descents — local only, no Play Games board
    score: 0,
    survivedSec: 0,
    wave: 0,
    depth: 0,
    speedSec: 0,            // fastest completed chaos descent, seconds
    char: "gunsmith",
    runes: "",
    challenge: "",
    tag: false,
    clearChar: "gunsmith",
    clearRunes: "",
    clearPet: "",
    clearChallenge: "",
    clearTag: false,
  },
};
const SAVE_KEY = "runegun.meta.v2";
let storageOk = true;

/* ---------- erasing progress (settings → SYSTEM) ----------
   Everything a run leaves behind: souls, deaths, unlocks, bestiary, glossary,
   speedrun bests and every personal/leaderboard ledger. Nothing a player would
   call a setting. The online board's rows live under the device's board identity
   on Google's servers and cannot be deleted from the client — a wiped device
   simply has no local records left to seed or post them. */
function freshModeBests() {
  return {
    score: 0, survivedSec: 0, wave: 0, depth: 0, speedSec: 0,
    char: "gunsmith", runes: "", challenge: "", tag: false, pet: "",
    clearChar: "gunsmith", clearRunes: "", clearPet: "",
    clearChallenge: "", clearTag: false,
  };
}
function freshAllBests() {
  return Object.assign(freshModeBests(), {
    voidKills: 0, fastestVoidClearSec: 0, longestAfterVoidSec: 0,
  });
}
function wipeProgress() {
  Meta.bank = 0;
  Meta.deaths = 0;
  Meta.seenTutorial = false;
  Meta.seenCutscene = false;
  Meta.unlocked = { "char:gunsmith": true, "skin:bone": true };
  /* the equipped set points at the same souls-bought gear the wipe forgets —
     fall back to the fresh-save loadout, never to a warden the save no longer owns */
  Meta.char = "gunsmith";
  Meta.skin = "bone";
  Meta.gunSkin = null;
  Meta.pet = null;
  Meta.slain = {};
  Meta.slainFlawless = {};
  Meta.runesSeen = {};
  Meta.speedBests = {};
  Meta.gauntletBests = {};
  Meta.charBests = { normal: {}, hard: {}, classic: {}, chaos: {} };
  Meta.bests = freshAllBests();
  Meta.bestsHard = freshModeBests();
  Meta.bestsClassic = freshModeBests();
  Meta.bestsChaos = freshModeBests();
  /* submit stamps are the diagnostics behind the board's pending-state note */
  try {
    for (const k of Object.keys(localStorage))
      if (k.indexOf("rg.lbTs.") === 0) localStorage.removeItem(k);
  } catch (e) {}
  metaSave();
}
function metaSave() {
  /* a TEST TOOLS run writes nothing; its snapshot is restored when it ends (systems/devtools.js) */
  if (typeof Game !== "undefined" && Game.devRun) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(Meta)); }
  catch (e) { storageOk = false; }
}
function metaLoad() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      Meta.bank = d.bank | 0;
      Meta.deaths = d.deaths | 0;
      Meta.seenTutorial = !!d.seenTutorial;
      Meta.seenCutscene = !!d.seenCutscene;
      Meta.volume = typeof d.volume === "number" ? clamp(d.volume, 0, 1) : 0.8;
      /* saves from before TEXT SIZE existed get the new, more readable default */
      if (d.textSize === "normal" || d.textSize === "large" || d.textSize === "huge") Meta.textSize = d.textSize;
      Object.assign(Meta.unlocked, d.unlocked || {});
      Object.assign(Meta.slain, d.slain || {});
      Object.assign(Meta.slainFlawless, d.slainFlawless || {});
      Object.assign(Meta.runesSeen, d.runesSeen || {});
      /* grandfather returning players: anyone who already broke the Chained Warden keeps their
         Vault open (and skips the new unchaining cutscene) — the Keeper counts as already freed. */
      if (Meta.slain["boss:0"] && !Meta.unlocked["npc:keeper"]) Meta.unlocked["npc:keeper"] = true;
      if (Meta.slain["boss:8"] && !Meta.unlocked["char:theUnknown"]) Meta.unlocked["char:theUnknown"] = true;
      if (d.char && CHARS[d.char]) Meta.char = d.char;
      if (d.skin && SKINS[d.skin]) Meta.skin = d.skin;
      if (d.gauntletBests && typeof d.gauntletBests === "object") {
        for (const k in d.gauntletBests) {
          if (CHARS[k] && typeof d.gauntletBests[k] === "number" && d.gauntletBests[k] > 0 && d.gauntletBests[k] <= 86400000)
            Meta.gauntletBests[k] = d.gauntletBests[k];
        }
      }
      if (d.gunSkin && SKINS[d.gunSkin]) Meta.gunSkin = d.gunSkin;
      if (d.pet && PTYPES[d.pet]) Meta.pet = d.pet;
      /* the equipped set must name things the save actually owns — a wipe (or
         a hand-edited save) can leave them pointing at forgotten gear */
      if (!Meta.unlocked["char:" + Meta.char]) Meta.char = "gunsmith";
      if (!Meta.unlocked["skin:" + Meta.skin]) Meta.skin = "bone";
      if (Meta.gunSkin && !Meta.unlocked["skin:" + Meta.gunSkin]) Meta.gunSkin = null;
      if (Meta.pet && !Meta.unlocked["pet:" + Meta.pet]) Meta.pet = null;
      /* the online board callsign — only a well-formed WARDEN-XXXX survives, so a
         hand-edited save can't put a weird string in front of other players */
      if (typeof d.boardName === "string" && /^WARDEN-[A-Z2-9]{4}$/.test(d.boardName)) Meta.boardName = d.boardName;
      /* the descent's transfer identity — 16 unambiguous marks, so a
         hand-edited save cannot invent a lineage that bypasses the ledger */
      if (typeof d.transferId === "string" && /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{16}$/.test(d.transferId)) Meta.transferId = d.transferId;
      if (d.aimMode === "twin" || d.aimMode === "auto") Meta.aimMode = d.aimMode;
      if (d.deskMode === "hold" || d.deskMode === "cursor" || d.deskMode === "auto") Meta.deskMode = d.deskMode;
      /* bindings keep only well-formed slots; an action missing here falls back to its default */
      if (d.keyBinds && typeof d.keyBinds === "object") {
        const kb = {}, slot = v => (typeof v === "string" && v.length < 32) ? v : null;
        for (const a in d.keyBinds) if (Array.isArray(d.keyBinds[a])) kb[a] = [slot(d.keyBinds[a][0]), slot(d.keyBinds[a][1])];
        Meta.keyBinds = kb;
      }
      if (d.padBinds && typeof d.padBinds === "object") {
        const pb = {};
        for (const a in d.padBinds) { const v = d.padBinds[a]; pb[a] = (Number.isInteger(v) && v >= 0 && v < 32) ? v : null; }
        Meta.padBinds = pb;
      }
      if (d.ctrlScheme === "buttons" || d.ctrlScheme === "gestures") Meta.ctrlScheme = d.ctrlScheme;
      if (d.btnSize === "small" || d.btnSize === "medium" || d.btnSize === "large") Meta.btnSize = d.btnSize;
      Meta.gestureSwap = !!d.gestureSwap;
      Meta.haptics = d.haptics !== false;   // default on for saves from before the toggle existed
      Meta.shake = d.shake !== false;       // likewise
      Meta.advancedNumbers = !!d.advancedNumbers;
      Meta.showRuneDescriptions = d.showRuneDescriptions !== false;
      Meta.showVaultDescriptions = d.showVaultDescriptions !== false;
      Meta.runePause = d.runePause !== false;   // freeze-for-a-pick, on unless turned off
      Meta.pauseOnBlur = d.pauseOnBlur !== false;   // auto-pause on lost focus, on unless turned off
      /* saves from before the glow toggle existed simply keep "full" — the look they already had */
      if (d.glow === "full" || d.glow === "half" || d.glow === "off") Meta.glow = d.glow;
      /* likewise: saves from before the streak juice existed default to "full" */
      if (d.juice === "full" || d.juice === "lite" || d.juice === "off") Meta.juice = d.juice;
      Meta.juiceSet = !!d.juiceSet;
      /* area rings were always drawn before this toggle — keep them on for old saves */
      Meta.zoneFx = d.zoneFx !== false;
      /* hidden runes toggle — defaults off for returning saves */
      Meta.showHiddenRunes = d.showHiddenRunes === true;
      /* the SOULBROKER's classic chassis is the default; old saves keep it */
      Meta.brokerClassicSprite = d.brokerClassicSprite !== false;
      /* ambush priority is on by default; WARP's anchor is the farthest one */
      Meta.ambushPriority = d.ambushPriority !== false;
      Meta.warpPick = d.warpPick === "near" ? "near" : "far";
      /* the auth-code secret — defaults off, toggled by the cheat command */
      Meta.cheatSecret = d.cheatSecret === true;
      /* speedrun clock — on for returning saves unless they explicitly hid it */
      Meta.runTimer = d.runTimer !== false;
      /* SPEEDRUN mode is opt-in: saves from before it existed start with it off */
      Meta.speedrun = d.speedrun === true;
      Meta.autoDash = d.autoDash === true;
      if (d.speedBests && typeof d.speedBests === "object")
        for (const k in d.speedBests) {
          const base = String(k).split(":")[0];   // "gunsmith" or "gunsmith:classic"
          if (CHARS[base] && typeof d.speedBests[k] === "number" && d.speedBests[k] > 0)
            Meta.speedBests[k] = d.speedBests[k];
        }
      if (d.btnLayout && typeof d.btnLayout === "object") {
        const L = d.btnLayout, ok = p => p && typeof p.x === "number" && typeof p.y === "number";
        if (ok(L.dash) && ok(L.seal))
          Meta.btnLayout = { dash: { x: clamp(L.dash.x, 0, 1), y: clamp(L.dash.y, 0, 1) },
                             seal: { x: clamp(L.seal.x, 0, 1), y: clamp(L.seal.y, 0, 1) } };
      }
      if (d.bests && typeof d.bests === "object") {
        for (const k in Meta.bests)
          if (typeof d.bests[k] === "number" && d.bests[k] >= 0) Meta.bests[k] = d.bests[k];
      }
      if (d.bestsHard && typeof d.bestsHard === "object") {
        for (const k in Meta.bestsHard)
          if (typeof d.bestsHard[k] === "number" && d.bestsHard[k] >= 0) Meta.bestsHard[k] = d.bestsHard[k];
      }
      if (d.bestsClassic && typeof d.bestsClassic === "object") {
        for (const k in Meta.bestsClassic)
          if (typeof d.bestsClassic[k] === "number" && d.bestsClassic[k] >= 0) Meta.bestsClassic[k] = d.bestsClassic[k];
      }
      if (d.bestsChaos && typeof d.bestsChaos === "object") {
        for (const k in Meta.bestsChaos)
          if (typeof d.bestsChaos[k] === "number" && d.bestsChaos[k] >= 0) Meta.bestsChaos[k] = d.bestsChaos[k];
      }
      /* the loadout tags beside each record are strings, so the numeric loops
         above skip them — restore those explicitly, and only if they're sane */
      const loadTag = (src, dst) => {
        if (!src || typeof src !== "object") return;
        if (typeof src.char === "string" && typeof CHARS !== "undefined" && CHARS[src.char]) dst.char = src.char;
        if (typeof src.runes === "string") dst.runes = src.runes.slice(0, 96);
        if (typeof src.challenge === "string") dst.challenge = src.challenge.slice(0, 24);
        /* `tag` was added after the board first showed loadouts. A save written
           in between holds char/runes but no flag; runes on the record are proof
           the loadout was witnessed, so adopt it rather than discarding it. */
        if (src.tag === true || (typeof src.runes === "string" && src.runes.length > 0)) dst.tag = true;
      };
      loadTag(d.bests, Meta.bests);
      loadTag(d.bestsHard, Meta.bestsHard);
      loadTag(d.bestsClassic, Meta.bestsClassic);
      loadTag(d.bestsChaos, Meta.bestsChaos);
      /* clear-time loadouts are their own fields, restored separately so a
         pre-update save's score tag can never masquerade as the clear tag */
      const loadClearTag = (src, dst) => {
        if (!src || typeof src !== "object") return;
        if (typeof src.clearChar === "string" && typeof CHARS !== "undefined" && CHARS[src.clearChar]) dst.clearChar = src.clearChar;
        if (typeof src.clearRunes === "string") dst.clearRunes = src.clearRunes.slice(0, 96);
        if (typeof src.clearPet === "string") dst.clearPet = src.clearPet.slice(0, 24);
        if (typeof src.clearChallenge === "string") dst.clearChallenge = src.clearChallenge.slice(0, 24);
        if (src.clearTag === true) dst.clearTag = true;
      };
      loadClearTag(d.bests, Meta.bests);
      loadClearTag(d.bestsHard, Meta.bestsHard);
      loadClearTag(d.bestsClassic, Meta.bestsClassic);
      loadClearTag(d.bestsChaos, Meta.bestsChaos);
      /* PER-WARDEN records — restored before the backfill below so an older
         save's overall mode tag can seed the warden it was actually set with. */
      if (d.charBests && typeof d.charBests === "object") {
        for (const mode of ["normal", "hard", "classic", "chaos"]) {
          const src = d.charBests[mode];
          if (!src || typeof src !== "object") continue;
          for (const cid in src) {
            if (!CHARS[cid]) continue;
            const r = src[cid];
            if (!r || typeof r !== "object") continue;
            const dst = charBestRecord(mode, cid);
            if (typeof r.score === "number" && r.score > 0) dst.score = Math.min(r.score, 100000000);
            if (typeof r.speedSec === "number" && r.speedSec > 0) dst.speedSec = r.speedSec;
            if (typeof r.runes === "string") dst.runes = r.runes.slice(0, 96);
            if (typeof r.pet === "string" && PTYPES[r.pet]) dst.pet = r.pet;
            if (typeof r.challenge === "string") dst.challenge = r.challenge.slice(0, 24);
            if (typeof r.clearRunes === "string") dst.clearRunes = r.clearRunes.slice(0, 96);
            if (typeof r.clearPet === "string" && PTYPES[r.clearPet]) dst.clearPet = r.clearPet;
            if (typeof r.clearChallenge === "string") dst.clearChallenge = r.clearChallenge.slice(0, 24);
          }
        }
      }
      backfillCharBests();
      /* AUTO PICK config — per character, rune priorities (0 off, 1 low, 2 mid, 3 high, 4 ALWAYS) */
      if (d.autoPick && typeof d.autoPick === "object") {
        for (const cid in d.autoPick) {
          if (typeof CHARS !== "undefined" && !CHARS[cid]) continue;
          const c = d.autoPick[cid];
          if (!c || typeof c !== "object") continue;
          const pri = {};
          if (c.pri && typeof c.pri === "object") for (const rid in c.pri) {
            const v = c.pri[rid] | 0;
            if (v >= 0 && v <= 4) pri[rid] = v;
          }
          const rerollMax = (c.rerollMax | 0) > 0 ? Math.min(c.rerollMax | 0, 99) : 0;
          const reqs = {};
          if (c.reqs && typeof c.reqs === "object") {
            for (const rid in c.reqs) {
              const v = c.reqs[rid];
              const list = Array.isArray(v) ? v : [v];
              const clean = list.filter(x => typeof x === "string" && x);
              if (clean.length) reqs[rid] = clean.length === 1 ? clean[0] : clean;
            }
          }
          Meta.autoPick[cid] = { on: !!c.on, reroll: !!c.reroll, rerollMax, pri, reqs };
        }
      }
      /* v3 migration: THE DROWNED NAVE was wedged in before the void, pushing the
         Event Horizon from kind/floor-index 3 to 4 — carry the old void records over.
         Old depth = loop*4 + idx decomposes exactly, old idx 3 (the void) is now 4. */
      if ((d.schemaV | 0) < 3) {
        if (Meta.slain["boss:3"]) { delete Meta.slain["boss:3"]; Meta.slain["boss:4"] = true; }
        const remapDepth = v => Math.floor(v / 4) * 5 + (v % 4 === 3 ? 4 : v % 4);
        Meta.bests.depth = remapDepth(Meta.bests.depth);
        Meta.bestsHard.depth = remapDepth(Meta.bestsHard.depth);
      }
      /* v4 migration: floors VI–VIII were added after the Void, so a lap is eight floors.
         Old depth = loop*5 + idx; the first five floors keep their index. */
      if ((d.schemaV | 0) < 4) {
        const remapDepth = v => Math.floor(v / 5) * 8 + v % 5;
        Meta.bests.depth = remapDepth(Meta.bests.depth);
        Meta.bestsHard.depth = remapDepth(Meta.bestsHard.depth);
      }
    }
  } catch (e) { storageOk = false; }
}

/* ---------- local best-records (you vs your own past runs) ----------
   Called at each run-end sink. Updates any improved personal best, saves,
   and returns a map of which keys improved (for the "NEW BEST!" highlight
   and to signal Phase-2 online submission). */
/* the ledger this run's mode writes to (CHAOS and HARD never share a run) */
function runModeKey() {
  return Game.chaosMode ? "chaos" : Game.classicMode ? "classic" : Game.hardMode ? "hard" : "normal";
}
const modeBests = () => {
  const m = runModeKey();
  return m === "chaos" ? Meta.bestsChaos : m === "classic" ? Meta.bestsClassic : m === "hard" ? Meta.bestsHard : Meta.bests;
};
/* Per-warden record bucket: Meta.charBests[mode][charId]. Created on demand so
   a returning save can heal a missing bucket without a migration version. */
function charBestRecord(mode, char) {
  if (!Meta.charBests || typeof Meta.charBests !== "object") Meta.charBests = { normal: {}, hard: {}, classic: {}, chaos: {} };
  const m = (mode === "hard" || mode === "classic" || mode === "chaos") ? mode : "normal";
  if (!Meta.charBests[m] || typeof Meta.charBests[m] !== "object") Meta.charBests[m] = {};
  const bucket = Meta.charBests[m];
  if (!bucket[char] || typeof bucket[char] !== "object") bucket[char] = {};
  return bucket[char];
}
/* Seed the per-warden ledgers from records that predate them: each mode's
   overall tag names the warden that set it, and Meta.speedBests already keeps
   a fastest clear per warden + mode. Never lowers an existing value. */
function backfillCharBests() {
  const ledgers = { normal: Meta.bests, hard: Meta.bestsHard, classic: Meta.bestsClassic, chaos: Meta.bestsChaos };
  for (const mode in ledgers) {
    const b = ledgers[mode];
    if (!b) continue;
    if (b.tag && b.char && typeof CHARS !== "undefined" && CHARS[b.char] && b.score > 0) {
      const c = charBestRecord(mode, b.char);
      if (!(c.score > 0) || b.score >= c.score) {
        c.score = b.score;
        c.runes = b.runes || c.runes || "";
        c.pet = b.pet || c.pet || "";
        c.challenge = b.challenge || c.challenge || "";
      }
    }
    if (b.clearTag && b.clearChar && typeof CHARS !== "undefined" && CHARS[b.clearChar] && b.speedSec > 0) {
      const c = charBestRecord(mode, b.clearChar);
      if (!(c.speedSec > 0) || b.speedSec <= c.speedSec) {
        c.speedSec = b.speedSec;
        c.clearRunes = b.clearRunes || c.clearRunes || "";
        c.clearPet = b.clearPet || c.clearPet || "";
        c.clearChallenge = b.clearChallenge || c.clearChallenge || "";
      }
    }
  }
  if (Meta.speedBests)
    for (const k in Meta.speedBests) {
      const v = Meta.speedBests[k];
      if (!(typeof v === "number" && v > 0)) continue;
      const parts = String(k).split(":"), char = parts[0], mode = parts[1] || "normal";
      if (typeof CHARS === "undefined" || !CHARS[char] || !Meta.charBests[mode]) continue;
      const c = charBestRecord(mode, char);
      if (!(c.speedSec > 0) || v < c.speedSec) c.speedSec = v;
    }
}
/* The runes held at run end, as a short comma string for the online board.
   Ids only (the stack counts would double the length and tell a reader
   nothing); capped so a modded build can't stuff the row. */
function heldRuneString(p) {
  if (!p || !p.runes) return "";
  const ids = Object.keys(p.runes).filter(id => p.runes[id] > 0);
  return ids.join(",").slice(0, 96);
}
function recordBests() {
  /* A shared descent keeps no records — and it stays shared for this purpose
     even if the partner left before the final blow (Game.coopLap). */
  if (runIsCoop()) return {};
  /* THE GAUNTLET keeps its own tally — the boards belong to descents */
  if (typeof Game !== "undefined" && Game.bossRush) return {};
  const b = modeBests(), improved = {};
  const survived = Math.floor(Game.time), d = depth();
  const recordPlayer = typeof localPlayer === "function" ? localPlayer() : null;
  const recordChar = recordPlayer && CHARS[recordPlayer.char] ? recordPlayer.char
    : (CHARS[Meta.char] ? Meta.char : "gunsmith");
  const recordRunes = heldRuneString(recordPlayer);
  const bump = (key, val, better) => { if (better) { b[key] = val; improved[key] = true; } };
  bump("score",       Game.score, Game.score > b.score);
  /* The character + runes belong to the run that set the record — capture them
     in the same breath as the score, or a later run's loadout would be shown
     beside an older number. */
  if (improved.score) {
    b.char = recordChar;
    b.runes = recordRunes;
    b.pet = (recordPlayer && recordPlayer.pet) || "";
    b.challenge = Game.challenge || "";
    b.tag = true;
  }
  /* Backfill records saved before loadout tags existed, but only when this run
     reaches/ties the saved score so the tag still describes that score. */
  if (!b.tag && Game.score >= b.score) {
    b.char = recordChar;
    b.runes = recordRunes;
    b.pet = (recordPlayer && recordPlayer.pet) || "";
    b.challenge = Game.challenge || "";
    b.tag = true;
  }
  /* the same record, filed under the warden that set it — the RECKONING's
     warden boards read Meta.charBests, never the mode-wide number above */
  const charRec = charBestRecord(runModeKey(), recordChar);
  if (Game.score > (Number(charRec.score) || 0)) charRec.score = Game.score;
  if (Game.score >= (Number(charRec.score) || 0)) {
    charRec.runes = recordRunes;
    charRec.pet = (recordPlayer && recordPlayer.pet) || "";
    charRec.challenge = Game.challenge || "";
  }
  bump("survivedSec", survived,   survived   > b.survivedSec);
  bump("wave",        Game.wave,  Game.wave  > b.wave);
  bump("depth",       d,          d          > b.depth);
  if (Game.voidKillTime >= 0) {                       // this run reached & beat the void
    const after = Math.max(0, survived - Math.floor(Game.voidKillTime));
    /* lifetime void records live in Meta.bests regardless of mode (bestsHard has no such key) */
    if (after > Meta.bests.longestAfterVoidSec) { Meta.bests.longestAfterVoidSec = after; improved.longestAfterVoidSec = true; }
  }
  /* void records are bumped at kill time (combat.js) — merge their improved
     flags here so a record void clear still lights the NEW BEST star */
  if (Game.voidImproved) Object.assign(improved, Game.voidImproved);
  metaSave();
  return improved;
}

/* Build the "BEST · …" line shown under the run-end stats. */
function bestLineText(improved) {
  const mmss = s => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const b = modeBests();
  let s = (Game.chaosMode ? "CHAOS BEST · " : Game.classicMode ? "CLASSIC BEST · " : Game.hardMode ? "HARD BEST · " : "BEST · ") + b.score + " SOULS · " + mmss(b.survivedSec) + " · WAVE " + ROMAN(b.wave) + " · FLOOR " + (b.depth + 1);
  if (b.speedSec > 0 && typeof fmtRunTime === "function") s += " · CLEAR " + fmtRunTime(b.speedSec);
  if (Meta.bests.voidKills > 0)   // lifetime void tally — shared across modes
    s += "  |  VOID ×" + Meta.bests.voidKills + " · CLEAR " + mmss(Meta.bests.fastestVoidClearSec) + " · AFTER " + mmss(Meta.bests.longestAfterVoidSec);
  if (improved && Object.keys(improved).length) s = "★ NEW BEST! — " + s;
  return s;
}
