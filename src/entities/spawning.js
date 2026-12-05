/* =========================================================
   RUNEGUN · Run & floor setup
   Resetting a run, building a floor's contents, and spawning chests / health boxes / rune pickups / floating text.
   ========================================================= */
"use strict";


/* monotonic entity id — every synced entity gets one at its spawn site */
function assignId(e) { e.id = Game.nextId++; return e; }

/* one warden, built from a {char, skin, pet, rerollBuff} config (co-op guests
   send theirs over the wire; solo builds one from the local Meta) */
function makePlayer(cfg, idx) {
  const c = CHARS[cfg.char];
  return { idx, char: cfg.char, skin: cfg.skin || "bone", gunSkin: cfg.gunSkin || null, pet: cfg.pet || null,
    x: MAP.w / 2 + idx * 44, y: MAP.h / 2 + 220, r: 13, hp: c.hp, maxHp: c.hp,
    vx: 0, vy: 0, speed: c.speed, aim: 0, fireT: 0, iframes: 0,
    dashT: 0, dashCd: 0, dashCdBase: c.dashCd, dashDur: c.dashDur || 0.18, dashSpeed: c.dashSpeed || 720, dashAng: 0, puddleTick: 0, autoFire: false,
    sawT: 0, sawRot: 0, sawHitTarget: null,
    veilT: 0, veilCdBase: 0,
    /* WAYWARD PASSENGER: the WARP clock, the open rifts and the rush they leave */
    warpCd: 0, warpSeq: null, warpPortalSet: null, warpPortalCd: 0,
    warpSpeedStacks: 0, warpSpeedT: 0, warpContactT: 0,
    sinnerSlashT: 0, sinnerSlashAng: 0, sinnerSlashDir: 1,
    sinnerSlash2T: 0, sinnerSlash2Ang: 0, sinnerSlash2Dir: -1,
    /* BAMBOO-HATTED KIM: cuts banked toward THE DRAW, Poise, and the mark */
    kimDraw: 0, kimPoise: 0, kimMarkT: 0, kimMarkId: null,
    kimDrink: 0, kimSwingHeal: 0, kimHomelandKey: null, kimHomelandArmed: true, kimRiposte: 0,
    kimSlashT: 0, kimDrawT: 0,
    /* THE INDEX NURSEFATHER (Yi Sang): Grace, Karmic Consequence, the Prescript mark,
       the weapon wheel, and his gloom-bleed */
    yiGrace: 0, yiKarmic: 0, yiMarkT: 0, yiMarkCd: 1.1, yiMarkId: null,
    yiWeapon: 0, yiSlashT: 0, yiSlashAng: 0, yiSlashDir: 1, yiSlashReach: 100, yiPoise: 0,
    yiOffenseS: 0, yiOffenseT: 0, yiUnlockTier: 0, yiDevice: 1, yiProc: 0,
    yiProcReady: false, yiProcMaxed: false, yiDevice4T: 0, yiGraceStruck: false,
    yiTurnHermesGained: false, yiTurnHealed: false,
    yiSkill3Cd: 0, yiFuriosoUsed: false, yiFuriosoQ: null,
    yiComboWeapon: -1, yiComboN: 0, yiComboIdx: 0, yiComboGap: 0,
    yiAnimLife: 0.22, yiHoldT: 0, yiCutPlan: null,
    yiPropelT: 0, yiPropelAng: 0, yiPropelSpd: 0, yiPropelWait: 0, yiPropelDur: 0,
    solemnSide: 0,
    slLiving: 10, slDeparted: 10, slReloadT: 0, slSkill3Cd: 0, slSwingT: 0, slSwingSide: 1, slS3StrikeT: 0, slHasteTurn: false, slCombatStart: false,
    /* THE MIDDLE NURSEFATHER (Outis): Grudge → Vengeance Tattoo, the sealed
       Lævateinn, the mark, the counter and the once-a-floor Grit */
    outisGrudge: 0, outisTattoo: 0, outisSeal: 0, outisRising: 0, outisTattooN: 0,
    outisSlashT: 0, outisSlashAng: 0, outisSlashReach: OUTIS_REACH_BASE, outisSlashDir: 1,
    outisSkill3Cd: 0, outisCounterT: 0, outisCounterAnimT: 0, outisCounterPending: 0,
    outisMarkId: null, outisMarkT: 0, outisGritArmed: false, outisGritT: 0,
    outisUnpackCd: 0, outisSealCd: 0, outisFloorKey: null,
    /* SAIKAI: the House of Spiders' inherited grudge */
    saikaiDmgMul: 1, saikaiDr: 0, saikaiT: 0,
    /* REANIMATOR: the pack's command mode ("ai" hunts, "cursor" follows the mark) */
    thrallMode: "ai", thrallCursor: null,
    curses: {}, brandTick: 0, shield: 0, shieldMax: 0, shieldT: 0,
    /* the build — each warden carves their own path */
    runes: {}, lockedRunes: null, mods: null,
    hardblood: 1, hbTimer: 30, hbStage: 1, weaponMode: "melee", sanchoAttackCount: 0, sanchoVampShotN: 0,
    vampireExcess: 0, vampireMaxBonus: 0,
    rerolls: c.rerolls + (cfg.rerollBuff || 0),
    maxHpMul: 1, bonusRuneSlots: 0,
    /* RUNELESS: the rift's lasting gifts — extra max vitality and stride */
    boonMaxHp: 0, boonMove: 0,
    /* SEEKER: the locator's marks and the dark after it cuts a seal */
    seekerCd: 0, seekerMarkX: null, seekerMarkY: null, seekerAmbush: false, seekerVital: false,
    /* FORTRESS: boost ram contact tick */
    fortressRamT: 0,
    /* downed / revive (co-op): crawling, waiting on a partner's hands */
    downed: false, reviveT: 0,
    /* REPRIEVE: the save's cooldown and the horde-hold it leaves behind */
    reprieveCd: 0, reprieveFreezeT: 0,
    /* RUNELESS: seconds of stride left from a rune box */
    hasteT: 0,
    /* SPEEDRUN: the first rune offer shows WARD, the second shows SWIFT */
    wardOffered: false, swiftOffered: false };
}
function localPlayerCfg() {
  return { char: Meta.char, skin: Meta.skin, gunSkin: Meta.gunSkin, pet: Meta.pet,
    boardName: Meta.boardName || "", rerollBuff: Meta.unlocked["buff:rerolls"] || 0 };
}

function resetRun(cfgs) {
  /* Freeze the run's flavour here: a descent that began as a shared one is still a
     co-op run for records/labels even after the last partner leaves. The lap itself
     is the same eight floors either way (data/floors.js loopLen). */
  Game.coopLap = typeof Net !== "undefined" && Net.active;
  Game.mapIdx = 0; Game.loop = 0; Game.wave = 0;
  Game.score = 0; Game.kills = 0; Game.time = 0;
  Game.bloodfeast = 0;
  /* preload Yi Sang voicelines (fire-and-forget; audio context unlocks on first input) */
  if (typeof AudioFX !== "undefined" && typeof AudioFX.preloadVoiceFiles === "function") {
    AudioFX.preloadVoiceFiles([
      "furioso-clash-start.wav",
      "the-will-of-hermes-furioso-clash-start.wav",
      "furioso-last-coin-sizzle.wav",
      "furioso-after-last-coin.wav",
      "sizzle-furioso-after.wav",
      "sizzling1.wav",
      "sizzling2.wav",
      "prescript-target.wav",
    ]);
  }
  if (typeof RunTimer !== "undefined") RunTimer.start();   // the speedrun clock starts with the descent
  Game.hitstop = 0; Game.flash = 0; Game.slowmo = 0; Game.ceremonyT = 0;
  Game.comboN = 0; Game.comboT = 0; Game.floorFade = 0; Game.voidImproved = null;
  Game.streakTier = -1; Game.hsReadyT = 0; Game.streakFlashT = -1; Game.flashCol = null;
  Game.soulFrac = 0;
  Game.nextId = 1;
  resetJuice();   // the juice scratch is keyed to Game.time, which resets to 0 below
  Game.banked = false; Game.continuesUsed = 0; Game.voidConquered = false; Game.voidKillTime = -1;
  Game.flawless = true; Game.flawlessToast = 0; Game.flawlessAward = 0;
  Game.pvpMode = false; Game.pvpWinner = null;   // a new descent is never still a duel
  /* a gauntlet bracket never leaks into an ordinary descent */
  Game.bossRush = false; Game.gauntletStep = 0; Game.gauntletLocked = null; Game.gauntletStartSpent = 0;
  Game.gauntletWon = false; Game.gauntletTime = 0; Game.gauntletSouls = 0;
  Game.riftOffered = false; Game.riftDone = false; Game.inRift = false; Game.riftCreature = null; Game.riftPicks = null;
  Game.inSaloon = false; Game.saloon = null; Game.saloonVisits = 0;
  Game.drunk = 0; Game.drunkHold = 0; Game.drunkSpan = 0; Game.drunkJolt = 0;
  /* rune choices never carry across descents */
  Game.pendingPickup = null; Game.pendingPickupBy = 0; Game.pendingPickups = [];
  Game.runeOverlayBy = null;
  Game.broker = null;
  if (typeof hideRuneOverlay === "function") hideRuneOverlay();
  if (typeof brokerClose === "function") brokerClose(true);
  Game.starConquered = false; Game.horizonFed = 0;
  Game.unknownDue = false; Game.unknownConquered = false;
  if (!cfgs) cfgs = [localPlayerCfg()];
  if (typeof DEV_P2 !== "undefined" && DEV_P2 && cfgs.length === 1) cfgs.push(Object.assign({}, DEV_P2_CFG));
  players = cfgs.map((cfg, i) => makePlayer(cfg, i));
  player = players[0];   // legacy alias for shell/scene code
  setupFloor(true);
  for (const p of players) {
    const c = CHARS[p.char];
    /* CHAOS challenges bend the starting build: RUNELESS grants nothing, ONE RUNE
       grants only the first rune (which immediately seals the path to it). */
    const runeless = Game.challenge === "runeless";
    const oneRune = Game.challenge === "onerune";
    let started = 0;
    /* RUNELESS strips every rune — except character-defining signatures.
       Sancho keeps her innate bleed/vampire kit; John keeps RUNEGUN.
       ONE RUNE also makes an exception: her two defaults are innate, so she
       starts with both instead of a single carved rune. */
    const sanchoDefaults = p.char === "sancho";
    const sinnerDefaults = p.char === "sinner";
    const runelessSignature = runeless && (sanchoDefaults || sinnerDefaults || p.char === "john");
    if (!runeless || runelessSignature) {
      if (c.startLoadout) for (const id of c.startLoadout) {
        if (runeless && !sanchoDefaults && !sinnerDefaults && id !== "runegun") continue;
        if (oneRune && started >= 1 && !sanchoDefaults) break;
        grantRune(p, id, true); started++;
      }
      for (let i = 0; !runeless && i < (c.startRunes || 0); i++) {
        if (oneRune && started >= 1 && !sanchoDefaults) break;
        grantRune(p, pick(runePool(p)), true); started++;
      }
    }
    /* RANDOMIZED: even the opening kit is a roll — two runes off the whole deck,
       so no two descents start the same way */
    if (Game.challenge === "randomized") {
      for (let i = 0; i < 2; i++) {
        const pool = typeof randomizedRunePool === "function" ? randomizedRunePool(p) : runePool(p);
        if (pool.length) grantRune(p, pick(pool), true);
      }
    }
    recalc(p);
  }
  Game.intermission = 1.2;
  updateScore(); updateRerolls();
}

function setupFloor(first) {
  /* the Reanimator's pack: the healthiest half follows through the gate, the
     rest are spent for vitality — snapshot before the old floor is torn down */
  const carriedThralls = !first ? reanimatorFloorCarry() : [];
  /* leaving the saloon or the unknown: cleared before genMap(), which reads floorDef() */
  Game.inSaloon = false; Game.saloon = null;
  Game.inUnknown = false; Game.unk = null;
  unknownHud(false);
  if (!first && typeof RunegunConsole !== "undefined") RunegunConsole.logEvent("FLOOR", "entered floor index " + Game.mapIdx + " (depth " + depth() + ")");
  genMap();
  Game.bloodfeast = 0;
  enemies = []; bullets = []; ebullets = []; puddles = [];
  particles = []; chests = []; pickups = []; shockwaves = []; floaters = []; zaps = []; veils = []; healthBoxes = []; mines = []; shells = [];
  warpPortals = []; warpSlashes = [];
  soulMotes = [];
  portal = null; rift = null;
  pets = [];
  /* the SEEKER's old marks belong to the floor that just ended */
  for (const p of players) { p.seekerMarkX = null; p.seekerMarkY = null; p.seekerCd = 0; }
  /* a rift cannot follow you through a gate — the Passenger's tears close here */
  for (const p of players) {
    p.warpSeq = null; p.warpPortalSet = null; p.warpSpeedStacks = 0; p.warpSpeedT = 0;
    p.warpContactT = 0; p.warpPortalCd = 0;
  }
  for (const p of players) if (p.pet && PTYPES[p.pet]) pets.push(assignId(spawnPet(p.pet, p)));
  Game.ambush = null; Game.boss = null; Game.shake = 0;
  /* a floor change drops the streak silently — no cash-out sting for walking through a door */
  Game.comboN = 0; Game.comboT = 0; Game.streakTier = -1;
  Game.inRift = false; Game.riftCreature = null; Game.riftPicks = null;
  Game.bossRocks.length = 0;
  /* RANDOMIZED: the floor's own furnishing is rolled too — how many boxes wait,
     how much of the ground is dangerous, and which hazard answers. */
  const randFloor = typeof challengeRandomized === "function" && challengeRandomized();
  Game.chestsTotal = Game.mapIdx === 4 ? 0
    : randFloor ? 3 + Math.floor(Math.random() * 4)
    : Math.min(6, 4 + Game.loop);
  Game.chestsOpened = 0;
  if (!first) for (const p of players) {
    p.x = MAP.w / 2 + p.idx * 44; p.y = MAP.h / 2 + 220; p.iframes = 1.5;
    /* a floor change never carries a corpse through the portal */
    if (p.downed) { p.downed = false; p.hp = Math.max(p.hp, Math.round(p.maxHp * 0.3)); p.reviveT = 0; }
  }
  /* the carried pack arrives at its master's side on the new floor */
  reanimatorRestoreFloorCarry(carriedThralls);
  for (let i = 0; i < Game.chestsTotal; i++) spawnChest();
  if (Game.mapIdx !== 4) {
    const boxes = randFloor ? 1 + Math.floor(Math.random() * 3) : 2;
    for (let i = 0; i < boxes; i++) spawnHealthBox();
  }
  const F = floorDef();
  const hazardN = randFloor ? Math.floor(Math.random() * 7) : F.hazards;
  if (hazardN) for (let i = 0; i < hazardN; i++) {
    const p = openSpot(360, 220);
    /* RANDOMIZED picks the hazard itself; the tuned floors keep their own weather.
       Lava is weighted double in the roll so a random floor still bites. */
    const hz = randFloor ? pick(["lava", "lava", "water", "ice"]) : F.hazardType;
    if (hz === "water")
      puddles.push({ x: p.x, y: p.y, r: rnd(60, 90), t: 0, life: Infinity, team: "e", dmg: 0, color: "#2ea8b8", tickMap: {}, water: true });
    else if (hz === "ice")   // the Stilled Hour's black ice: harmless, but it keeps your momentum
      puddles.push({ x: p.x, y: p.y, r: rnd(70, 110), t: 0, life: Infinity, team: "e", dmg: 0, color: "#bfe6ff", tickMap: {}, ice: true });
    else
      puddles.push({ x: p.x, y: p.y, r: rnd(55, 85), t: 0, life: Infinity, team: "e", dmg: 6, color: "#ff5e2e", tickMap: {}, lava: true });
  }
  /* floors VI–VIII: the stopped hour, ice, the star and its flares (entities/deep.js) */
  setupDeepFloor();
  /* the Hellforge keeps its cover only until its master walks: when the Forge
     Tyrant lands, every rock barrier superheats and runs into a standing lava
     pool (igniteHellforge / tickForgeMelt). Until then the rocks stand. */
  if (Game.mapIdx === 4) {
    /* the final floor: no seals to break — the void is already awake */
    SEAL.state = "ready";
    toast("SOMETHING VAST BENDS THE DARK — WAKE IT WHEN YOU DARE");
  }
  $("mapName").textContent = F.name + (Game.loop ? " +" + Game.loop : "");
  updateSeals();
  $("bossBar").classList.remove("on");
  document.body.classList.remove("bossOn");   // letterbox never survives a floor change / new run
  if (!first) {
    toast("YOU DESCEND INTO " + F.name); AudioFX.portal();
    if (typeof RunTimer !== "undefined") RunTimer.split(F.name);   // floor split for the speed clock
  }
  /* THE SOULBROKER lays his table as the gate shuts behind him */
  if (!first && typeof brokerFloorOpen === "function") brokerFloorOpen();
}

function spawnChest() {
  const p = openSpot(420, 260, 80);
  chests.push(assignId({ x: p.x, y: p.y, r: 18, state: "sealed", pulse: rnd(0, TAU) }));
}
function spawnHealthBox() {
  const p = openSpot(380, 260, 80);
  healthBoxes.push(assignId({ x: p.x, y: p.y, r: 16, state: "sealed", pulse: rnd(0, TAU) }));
}
/* the three runes roll from the pool of whichever warden TOUCHES the orb.
   Solo there is only one pool, so it rolls now (the orb displays its glyphs);
   in co-op `ids` stays null — drawn as "?" — until touched (update.js rolls it). */
function spawnPickup(x, y) {
  pickups.push(assignId({ x, y, r: 20, ids: players.length === 1 ? genThreeRunes(players[0]) : null,
    /* RANDOMIZED deals the hand face down: the three cards read as ? until one is carved */
    blind: typeof challengeRandomized === "function" && challengeRandomized(), t: 0 }));
}
/* `opt` is purely additive — every existing 3-to-5-arg call lands on defaults that
   reproduce the original numbers exactly, so damage numbers stay on the fast draw path.
     life    seconds before it dies (default 0.7)
     vy      rise speed in px/s (default 40; 0 is legal, hence the undefined check)
     pop     scale overshoot that settles over 120ms — 0 keeps the fast path
     outline strokeText colour: readability without paying for shadowBlur
     glow    shadowBlur radius; scaled by the canvas.js GLOW budget */
function floatText(x, y, txt, color, size, opt) {
  const f = { x, y, txt, color, size, t: 0, life: 0.7, vy: 40, pop: 0, outline: null, glow: 0 };
  if (opt) {
    if (opt.life) f.life = opt.life;
    if (opt.vy !== undefined) f.vy = opt.vy;
    if (opt.pop) f.pop = opt.pop;
    if (opt.outline) f.outline = opt.outline;
    if (opt.glow) f.glow = opt.glow;
  }
  floaters.push(f);
  return f;
}

/* a bloom of green crosses + rising motes around a body that just mended */
function healFlare(x, y) {
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + rnd(-0.25, 0.25), d = rnd(20, 44);
    floatText(x + Math.cos(a) * d, y + Math.sin(a) * d - 4, "+", "#7dff5e", rnd(16, 24) | 0);
  }
  for (let i = 0; i < 20; i++) {
    const a = rnd(0, TAU), sp = rnd(40, 150);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 55,
      t: 0, life: rnd(0.4, 0.95), r: rnd(2, 4.5), color: pick(["#7dff5e", "#b8ff9e", "#5eff7d"]) });
  }
}

