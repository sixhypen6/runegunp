/* =========================================================
   RUNEGUN · Characters & skins
   Vault unlockables: playable characters (stats/loadout) and warpaint skins.
   ========================================================= */
"use strict";


/* SNIPER — the range rider's tuning. Damage climbs with the distance the shot
   has travelled, then stops at the cap. Tune the whole warden from here. */
const SNIPER_RANGE_DMG = 0.15;    // +15% damage per range step
const SNIPER_RANGE_STEP = 100;    // px per step
const SNIPER_RANGE_CAP = 0.9;     // never more than +90% (600 px)
const SNIPER_PIERCE = 2;          // extra bodies a rifle round passes through
/* PUNCTURE answers the rifle at full strength: the same five stacks that stop
   at 60% for everyone else find a gap every single shot, and the round that
   finds it bites harder. */
const SNIPER_CRIT_STEP = 0.20;    // PUNCTURE chance per stack (others: 12%)
const SNIPER_CRIT_CAP = 1;        // five stacks = every shot punctures
const SNIPER_CRIT_MUL = 2.5;      // the gap the rifle finds strikes for ×2.5
/* The scope's reach: SNIPER sees more of the arena, and the camera leans a
   long way toward the aim so the shot can be lined up from outside the pack. */
const SNIPER_ZOOM = 0.82;         // multiplier on the device's base zoom
const SNIPER_CAM_LEAD = 240;      // world px the camera may drift toward the aim
const SNIPER_PET_ORDER_RANGE = 1500;   // how far a sealed box may be and still be sent for
const SNIPER_PET_ORDER_SPEED = 430;    // companion's travel speed on the errand
const SNIPER_PET_ORDER_REACH = 34;     // px from the box that counts as "there"
/* THE SCOPE'S INSTINCT — when the crosshair drifts near a horror, the rifle
   settles onto it by itself. Among the bodies under the crosshair the one with
   the longest line of horrors behind (or in front of) it wins, so a single
   round spends its pierce; a warden in reach always outranks the horde. */
const SNIPER_LOCK_RADIUS = 90;        // world px from the crosshair to a body's edge
const SNIPER_LOCK_BOSS_MUL = 1.6;     // wardens pull from this much farther out
const SNIPER_LOCK_CORRIDOR = 16;      // px of slop around the shot line when counting bodies
const SNIPER_LOCK_TIE_PX = 6;         // cursor distance that counts as a tie (keeps the mark steady)
/* FORTRESS — the war-machine's thrusters. Holding SHIFT drives the hull toward
   its boosted top speed through a soft acceleration curve, so it leans into a
   turn instead of snapping; releasing SHIFT lets it coast down on its own. */
const FORTRESS_BOOST_MUL = 2.4;        // multiplier on base speed while thrusting
const FORTRESS_BOOST_ACCEL = 6;        // how fast velocity chases the thrust (1/s)
const FORTRESS_BOOST_DRAG = 1.6;       // how slowly momentum bleeds off after release
const FORTRESS_BOOST_STOP = 2;         // px/s below which the hull is considered still
const FORTRESS_RAM_DMG = 14;           // contact damage while boosting (per hit tick)
const FORTRESS_RAM_TICK = 0.22;        // seconds between boost ram hits on the same frame pass
const FORTRESS_RAM_KNOCK = 120;        // knockback applied by a boost ram hit


/* ---------- characters & skins (vault unlockables) ---------- */
const CHARS = {
  gunsmith:  { name: "GUNSMITH",  glyph: "ᚠ", color: "#e8e2d0", cost: 0,
    desc: "The baseline. 100 vitality, steady hands.",
    hp: 100, speed: 250, dashCd: 1.1, startRunes: 0, rerolls: 3 },
  wraith:    { name: "WRAITH",    glyph: "ᚹ", color: "#5ee6ff", cost: 24000,
    desc: "70 vitality, fast dash that barely cools down — and dashes far longer than anyone else. Fires no bullets — instead it VEIL BURSTS: vanishing between worlds and wounding everything in a circle around it. Foes slain inside the circle discharge your full gun shot.",
    hp: 70, speed: 300, dashCd: 0.75, startRunes: 0, rerolls: 3, dashDur: 0.34 },
  juggernaut:{ name: "JUGGERNAUT",glyph: "ᛞ", color: "#ff8a3d", cost: 36000,
    desc: "160 vitality of stubborn meat. Slow. Fires one MASSIVE slug at a time — a glacial rate of fire, but the hardest-hitting base shot of any gunslinger, and it punches clean through the first body it hits.",
    hp: 160, speed: 210, dashCd: 1.4, startRunes: 0, rerolls: 3,
    weaponBase: { dmg: 44, rate: 1.0, size: 16, count: 1, knock: 160, pierce: 1 } },
  demolitionist: { name: "DEMOLITIONIST", glyph: "ᛥ", color: "#ff5e2e", cost: 46000,
    desc: "110 vitality. Works a stub MORTAR: each round a fat shell lobbed a short arc that clips whatever it crosses mid-air, then SLAMS on arrival — a crater ring, and the charge splinters into flying shot. Dashing sows waiting mines along the whole path; one shard always finds the fool who wakes one. Slow to load — the Juggernaut's glacial cadence.",
    hp: 110, speed: 240, dashCd: 1.2, startRunes: 0, rerolls: 3,
    weaponBase: { dmg: 24, rate: 1.0, size: 6, knock: 90 } },
  alchemist: { name: "ALCHEMIST", glyph: "ᛜ", color: "#7dff5e", cost: 56000,
    desc: "90 vitality. Carves a fifth rune slot the others can't, and gets 4 re-rolls to find the path.",
    hp: 90, speed: 250, dashCd: 1.1, startRunes: 0, rerolls: 4, runeSlots: 5 },
  shredder: { name: "SHREDDER", glyph: "ᛃ", color: "#7a62bd", cost: 40000,
    desc: "80 vitality. Wields a whirling void-saw that grinds nearby horrors and launches rune-etched debris when you fire. Dashing makes the saw hit harder.",
    hp: 80, speed: 300, dashCd: 0.95, dashDur: 0.3, dashSpeed: 920, startRunes: 0, rerolls: 2,
    sawReach: 76, weaponBase: { dmg: 6, rate: 8, size: 4, count: 1 } },
  necromancer: { name: "REANIMATOR", glyph: "ᚻ", color: "#8a86a0", cost: 50000,
    desc: "85 vitality. Slain horrors have a 40% chance to rise as ghost thralls. Thralls carry a share of your gun and your on-hit runes, and fight for you; their deaths feed your soul. The pack's cap grows every 2 floors, and the healthiest half follows you through each gate — the rest are spent for healing. Every 24s the pack is recalled to your side — or press recall. Below 35% vitality, a surplus of thralls is tithed for doubled healing.",
    hp: 85, speed: 257.5, dashCd: 1.0, startRunes: 0, rerolls: 4,
    weaponBase: { dmg: 16, rate: 2.6, size: 4 } },
  sniper: { name: "SNIPER", glyph: "ᚿ", color: "#c8e6a0", cost: 60000,
    desc: "90 vitality. A patient marksman: the farther a shot travels, the harder it bites — +15% damage per 100px, up to +90% at 600px. Base rounds hit +60%, fly +50% faster and punch through 2 bodies, but the rifle cycles 35% slower and NEVER fires itself — hold the trigger. The scope sees farther than anyone, and settles onto a horror under the crosshair — preferring the one with the most horrors lined up behind it, and always a warden. PUNCTURE answers the rifle at full strength: five stacks guarantee the gap for ×2.5. With a companion at your side, [E] sends it to break a distant seal. SCATTER never answers the rifle.",
    hp: 90, speed: 235, dashCd: 1.25, startRunes: 0, rerolls: 3,
    rangeDmg: SNIPER_RANGE_DMG, rangeStep: SNIPER_RANGE_STEP, rangeCap: SNIPER_RANGE_CAP,
    weaponBase: { dmg: 16, rate: 2.925, size: 4, speed: 810, spread: 0.02, knock: 70, pierce: SNIPER_PIERCE } },
  theUnknown: { name: "THE UNKNOWN", glyph: "?", color: "#e8e2d0", cost: 999999,
    desc: "225 vitality. Fires a spread of rune bolts; dashing cuts everything in its path. Every death carves one more rune into its gun.",
    hp: 225, speed: 225, dashCd: 0.75, startRunes: 0, rerolls: 30,
    weaponBase: { dmg: 10, rate: 3.5, size: 5, count: 5, spread: 0.22, knock: 40 } },
  sinner: { name: "WAYWARD PASSENGER", glyph: "ᚥ", color: "#9d6bff", cost: 50000,
    hidden: true, melee: true,
    desc: "A dimensional drifter. Purely melee — two tear-blades rip purple seams through the air with every swing. [R] WARP opens four rifts in an X around the nearest foe and shreds through them, cutting everything in the middle; walk into any rift to be thrown out of its twin, gaining speed and contact bite with each crossing. WARP stacks shorten the cooldown and deepen the rush.\nUNLOCK: Accumulate 35 WARP stacks in a single run.",
    hp: 90, speed: 310, dashCd: 1.1, startRunes: 0, rerolls: 5, runeSlots: 6,
    startLoadout: ["warp"],
    weaponBase: { dmg: 24, rate: 3.2, size: 85, speed: 450, knock: 100 } },
  sancho: { name: "SANCHO", glyph: "ᚦ", color: "#cc0000", cost: 0,
    hidden: true, consoleOnly: true, melee: true,
    desc: "The Second Kindred. Hardblood strengthens her fists, saber and lance; at 5 Hardblood she may switch to a blood bow — safe at range, but her steel hits harder. Her dash is a body-check that bites — by the lance stage it is a skewering run. Starts with BLEED and VAMPIRE. Only granted by the authenticated co-op console.",
    hp: 95, speed: 320, dashCd: 0.65, startRunes: 0, rerolls: 3, runeSlots: 5,
    weaponBase: { dmg: 12, rate: 4.5, size: 16, speed: 400, knock: 80 },
    startLoadout: ["bleed", "vampire", "bleed", "vampire"] },
  john: { name: "JOHN RUNEGUN", glyph: "⦿", color: "#aa8844", cost: 100000,
    hidden: true, runeSlots: 5, rerolls: 10, startRunes: 0,
    desc: "The absolute legend. Every stack of RUNEGUN doubles his damage (up to ×4096). Starts with 10 re-rolls and his signature rune.\nUNLOCK: 100,000 souls in the Keeper's vault. Turn on HIDDEN WARDENS in SETTINGS first so he appears on its shelves.",
    hp: 125, speed: 325, dashCd: 0.95, startRunes: 0, rerolls: 10,
    startLoadout: ["runegun"] },
  kim: { name: "BAMBOO-HATTED KIM", glyph: "ᛁ", color: "#a9c6d8", cost: 44000,
    hidden: true, melee: true,
    desc: "A drifting swordsman under a woven hat, his black robe soaked through with old blood. Purely melee — one long, very narrow cut of a pale jikdo, and every cut opens a bleeding wound. A cut heals him for 10% of its damage (up to half his vitals per swing), and a critical cut heals 25% of its bite. His PUNCTURE reads the rifle's way: +20% crit chance per stack, capped only at five full stacks, and a puncture strikes for ×2.5. Every fourth cut is TO CLAIM THEIR BONES, the draw: a full circle of steel that gains +2 Poise, always crits and MARKS the strongest horror it touches; that horror takes +30% from every following cut for 8s. The draw bites +30% harder on crit (+2% per Poise, max +50%), inflicts 3 Bleed and PARALYZES the strongest horror it touches — 1.2s, and that horror cannot be paralyzed again for 3s after recovering — and never loses Poise — BEARING OF A SALSU pays 3 HP per stack a banked draw would spend (never below 1, and only when at least one foe is struck; a riposte's draw is free), while every cut's critical damage scales with Kim's missing vitals (up to +50%). Felling a marked horror banks POISE (up to 5), each stack sharpening every cut by +6%. Any horror he fells feeds DRINK TO THE FALLEN (up to 4 stacks, +5% cut damage each). And once per floor, a blow that should fell him leaves him at 1 vitality — SWORDPLAY OF THE HOMELAND. Dashing banks one cut toward the next draw. YIELD MY FLESH: every blow Kim suffers arms RIPOSTE — the next cut within 4s becomes TO CLAIM THEIR BONES, counter or no counter; while his Poise stands at 3 or more, each stack also turns aside 3% of incoming damage (max 15%), and the draw cannot be knocked from its own arc.",
    hp: 105, speed: 285, dashCd: 1.0, startRunes: 0, rerolls: 3, runeSlots: 5,
    weaponBase: { dmg: 22, rate: 3.3, size: 16, speed: 400, knock: 90 } },
  yi: { name: "THE INDEX NURSEFATHER", glyph: "ᛝ", color: "#d9b65c", cost: 46000,
    hidden: true, melee: true,
    desc: "The Oracle delivers prescripts; Yi Sang executes them. A spider in a black suit, one gold eye, and a vial of black metallic liquid at his throat — it congeals into whatever the Prescript demands (Hermes breathes through it). Pure melee. Each cut pours out whichever of the nine Oracle Weapons Hermes wills: a HATCHET (blunt, +50% knock, slows, and banks 2 Poise on hit), a STILETTO (pierce, lays 3 Sinking Potency and the longest Count), a BASTARD SWORD (slash, +5% damage, +10% Offense Level up to 2, 3s), a RAPIER (pierce, +5% damage, inflict Defence Down — the horror takes +10% from every blade, stacks to 2, 3s), a HAMMER (blunt, +5% damage, stagger — the target can't act for 1.1s), a GREATSWORD (slash, +15% damage, inflict Slash Fragility — that blade class takes +10% per stack, 2 max, 4s), a LANCE (pierce, +15% damage, Pierce Fragility), a WHIP (blunt, +15% damage, Blunt Fragility), or a SCYTHE (slash, +30% damage, guaranteed crit). Every landed cut lays 1 SINKING Potency - the Index's base skills all sank, and the stiletto is the vessel that does it properly. The Oracle writes MARK OF THE PRESCRIPT on Yi's Base Attack Skill: while it stands, each swing is a marked skill that feeds PROCURATION [HERMES] (+1 per swing, capped at eight until Unlock II, then nine). GRACE OF THE PRESCRIPT deals +2% damage with marked skills for every Grace on self (max 16%); at 9 Grace, Base Skills deal +20% instead. The first marked-skill use of each Prescript banks one Grace; executing the Prescript at Hermes 9 heals 8 vitality and gains three Grace. Turn End (Unlock - II): if the Prescript was executed this turn, heal 4 vitality once; let the Prescript lapse unexecuted and the Karmic Consequence takes him instead (max 100, −0.4% damage per stack, −40% at the cap). Every cut banks POISE — the hatchet doubles it, a critical banks an extra (max 5, +6% per stack). Each executed Prescript lifts 20 from the Karmic ledger, so a carried-out mark keeps the debt from burying him. WOUND-CASING MASK closes over him at the start of every Encounter: Offense Level +2, Defense Level -2, and -10% from attacks he is not turned against. Take a staggering blow while it holds - or use Furioso-Replica for the first time that Encounter - and at Turn End he recovers from the Stagger and the casing burns through into SIZZLING WOUND: Offense Level +3, Defense Level -3, -25% from unopposed attacks, 1 Burn and 1 Bleed each Turn Start, +15% with Base Attacks, and a faster pattern wreathed in dark-blue electric thorns. FURIOSO-REPLICA: at Hermes 9, Yi unleashes nine consecutive scythe strikes - strikes 1-8 draw random Oracle vessels, the ninth is the guaranteed scythe finisher, and each coin hits harder than the last (power climbing 6 → 9 → … → 30). Cancel if nothing is near; unspent Hermes is refunded. At Unlock - III, SHIN (心) - FATE reads the spirit: Min & Max Speed +1, +1 more Poise from Base Skills, and +1% damage per 3 SP over the target (Grace ×5; max +15%). INDULGENCE IN PRESCRIPTS: at Turn Start, if the Sizzling Wound is open and Furioso-Replica waits on the Dashboard, Min & Max Speed +5, Furioso's hits inflict +1 Sinking Potency and +3 Sinking Count and grant +1 Poise, and all damage +30% — until Turn End. At Unlock - III the ORACLE'S VERDICT reads the quarry: a horror below a third of its vitality is answered with the heavy vessels only (greatsword, lance, whip, scythe), and any cut that leaves a non-boss horror below a tenth of its vitality ends it outright (SEVERED).",
    hp: 110, speed: 265, dashCd: 1.1, startRunes: 0, rerolls: 3, runeSlots: 5,
    weaponBase: { dmg: 19, rate: 3.1, size: 15, speed: 380, knock: 55 } },
  outis: { name: "THE MIDDLE NURSEFATHER", glyph: "ᛏ", color: "#c8384a", cost: 48000,
    hidden: true, melee: true, houseOfSpiders: true,
    desc: "Outis of the Middle, a Nursefather in the House of Spiders' black. Purely melee — the sealed greatsword LÆVATEINN, and every cut opens a Bleeding wound. The sword drinks her own hurts: at 80%, 50% and 25% vitality a seal breaks (or force one early with [R] TIME TO UNPACK! for 12% of her current vitality, on a 6s cooldown). Each open seal is RISING FEVER — +8% cut damage — and Fever must burn off (spent by Stamp of Vengeance and at turn's end) before the next seal opens; while sealed, below 80% vitality forces it open regardless. From the first seal every wound also BURNS; the second seal deepens the Bleed. A tattooed cut BINDS what it opens, slowing it. Every blow she suffers banks GRUDGE, and felling the horror that last wronged her pays VENGEANCE. [Q] STAMP OF VENGEANCE spends the whole ledger as a full-circle slam — its bite climbs with the Grudge spent, and every 5 Grudge scarred into a VENGEANCE TATTOO (max 3). While any Tattoo stands, her blows are UNBROKEN — guaranteed crits that walk through wards and shields — every third one PARALYZES, and a blow against her arms RULE VIOLATION: a counter-sweep on a short cooldown. RIDICULOUS GRIT: once per floor, a blow that drops her to half vitality is answered with a warding shield. With LÆVATEINN fully awake, [Q] becomes COMPLETE AND TOTAL EXTERMINATION: a wider, harder circle that paralyzes everything it touches. SAIKAI [再会]: should the Middle fall, every House of Spiders warden beside her inherits her grudge for a time — the hook waits on Ryōshū.\nUNLOCK: 48,000 souls in the Keeper's vault. Turn on HIDDEN WARDENS in SETTINGS first so she appears on its shelves.",
    hp: 110, speed: 270, dashCd: 1.05, startRunes: 0, rerolls: 3, runeSlots: 5,
    weaponBase: { dmg: 26, rate: 2.7, size: 15, speed: 360, knock: 130 } },
  solemn: { name: "SOLEMN LAMENT", glyph: "ᛟ", color: "#e8e2d0", cost: 0,
    hidden: true,
    desc: "Ranged. Yi Sang of the Lobotomy E.G.O::Solemn Lament — a black coat, a coffin strapped to his back, and a pair of butterfly-marked gun-swords that fire one at a time, alternating black (Black damage: mental + physical, ×1.12) and white (White damage: mental only). Each shot sprays 3-4 small fast butterflies, spends 1 random ammo (Living or Departed), and inflicts Butterfly (potency/count = spent); the shooter heals (Living/4) HP. When Sinking + Butterfly ≥ 6, shots deal +25%. [Q] Goodbye Now: spend all ammo for a barrage then four coin strikes — base power +1 per 5 ammo spent (max +4), coin power +1 per 6 Sinking+Butterfly on each target (max 2), each coin inflicts Butterfly on hit, then reload + Haste. RAPID and EXTERMINATE shorten reload. Empty ammo auto-reloads granting Haste once per turn. A kill returns 2 to The Living and 2 to The Departed. Wave start: reload + a 20% HP shield once per turn. Butterfly turn-end: Departed→0, gain Sinking = Living, Living→Departed; the feeding also takes 0.4% of the target's max vitality per Living potency (capped at 5% a turn) and deepens the Sinking bite with every potency. Expires when both reach 0.",
    hp: 105, speed: 280, dashCd: 1.0, startRunes: 0, rerolls: 3, runeSlots: 5,
    weaponBase: { dmg: 30, rate: 2.0, size: 4, speed: 540, knock: 45 } },
  broker: { name: "SOULBROKER", glyph: "ᛗ", color: "#e3c168", cost: 52000,
    desc: "A dealer in other people's answers. 78 vitality, a slow draw and one re-roll — the table is his gun. He earns souls at ×1.5 the usual rate, and at the start of every floor he opens THE SOULBROKER'S TABLE: three runes on offer, priced in the souls this descent has earned. Buy as many as the purse allows, pay to carve a permanent extra rune slot, mend 25 vitality, re-roll the stock, or walk away and keep the souls for the Vault. Every soul spent at the table never reaches your bank.\nPrices climb with depth and with copies you already carry.",
    hp: 78, speed: 238, dashCd: 1.25, startRunes: 0, rerolls: 1, runeSlots: 4,
    broker: true },
  fortress: { name: "FORTRESS", glyph: "ᛝ", color: "#bcd0ff", cost: 65000,
    desc: "300 vitality of immovable steel. Slow on foot — hold SHIFT to engage the thrusters, building momentum that carries you after you let go. Bristles with three guns: a main cannon firing paired 12-damage rounds, and two side guns at 9 damage each. With a companion at your side, [E] sends it to break a distant seal.",
    hp: 300, speed: 170, dashCd: 1.4, startRunes: 0, rerolls: 3,
    weaponBase: { dmg: 12, rate: 2.5, size: 6, count: 2, spread: 0.08, knock: 100, pierce: 1 } },
};
const charFor = id => CHARS[id] || CHARS.gunsmith;
const charColorFor = id => CHARS[id] ? CHARS[id].color : "#e8e2d0";
;
const charColor = () => CHARS[Meta.char] ? CHARS[Meta.char].color : "#e8e2d0";
;
/* One purchase per colour: an owned warpaint can be worn on the BODY, the GUN, or
   both at once (Meta.skin / Meta.gunSkin — unlock key "skin:<key>" is shared). */
const SKINS = {
  bone:   { name: "BONE",        color: "#e8e2d0", cost: 0,   desc: "Pale as what's under the floor." },
  emberg: { name: "EMBERGLOW",   color: "#ff8a3d", cost: 2000, desc: "Forge-orange warpaint." },
  toxin:  { name: "TOXIN",       color: "#7dff5e", cost: 2000, desc: "Don't lick it." },
  rime:   { name: "RIME",        color: "#5ee6ff", cost: 2000, desc: "Cold-blooded." },
  hex:    { name: "HEX",         color: "#9d6bff", cost: 2000, desc: "Seal-violet, the Warden's own shade." },
  gore:   { name: "GORE",        color: "#ff4d5e", cost: 3200, desc: "It isn't paint." },
  fathom: { name: "FATHOM",      color: "#4d7dff", cost: 3200, desc: "Pressure-blue, dredged from beneath the Nave." },
  witch:  { name: "WITCHLIGHT",  color: "#ff6bd6", cost: 3200, desc: "A colour with no honest business underground." },
  gilded: { name: "GILDED",      color: "#ffd23d", cost: 4000, desc: "Soul-gold. Pure vanity. Worth it." },
  quick:  { name: "QUICKSILVER", color: "#b8c4d6", cost: 4000, desc: "Mirror-steel. The horrors see themselves arrive." },
  voidt:  { name: "VOIDTOUCH",   color: "#c9b8ff", cost: 6000, desc: "The Horizon looked back, and it left this." },
  pure:     { name: "SUPERNOVA", color: "#ffffff", cost: 8000, desc: "The blinding radiance of a star at the instant of its collapse." },
  darkness: { name: "ABYSS",     color: "#05050a", cost: 8000, desc: "True nothingness. Not even your own shadow survives here." },
  jade:     { name: "EMERALD",   color: "#2eff8a", cost: 10000, desc: "A sharp, crystalline green that pulses with trapped, ancient life." },
  crimson:  { name: "SANGUINE",  color: "#880011", cost: 12000, desc: "The deep, dark red of a thousand cycles. It smells of ancient iron." },
  nebula:   { name: "NEBULA",    color: "#5d00ff", cost: 14000, desc: "A saturated, deep cosmic purple that seems to pull at the air around it." },
  sulfur:   { name: "SULFUR",    color: "#ccff00", cost: 16000, desc: "A violent, neon yellow-green that warns of imminent danger." },
  rainbow:   { name: "RAINBOW",    color: "#ffffff", cost: 50000, desc: "A shifting spectrum of colours that dances across the surface." },
};

//rainbow when

const skinFor = id => SKINS[id] || SKINS.bone;
const skinColorById = id => SKINS[id] ? SKINS[id].color : "#e8e2d0";
;
const skinColor = () => SKINS[Meta.skin] ? SKINS[Meta.skin].color : "#e8e2d0";
/* the gun's default is NOT a paint: unpainted barrels take the hue of the ruling rune
   (draw.js), so the vault offers this as a free "no paint" card in the gun section */
const GUN_STOCK = { name: "RUNELIGHT", color: "#8a86a0", cost: 0,
  desc: "No paint — bare metal that drinks the hue of whichever rune rules the gun." };
const gunSkinColor = () => Meta.gunSkin && SKINS[Meta.gunSkin] ? SKINS[Meta.gunSkin].color : null;
/* per-warden variants — co-op partners wear their own paint, not this device's Meta */
const skinColorFor = p => p && SKINS[p.skin] ? SKINS[p.skin].color : "#e8e2d0";
const gunSkinColorFor = p => p && p.gunSkin && SKINS[p.gunSkin] ? SKINS[p.gunSkin].color : null;
