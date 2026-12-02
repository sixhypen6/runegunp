/* =========================================================
   RUNEGUN · THE SOULBROKER — a rune table at the start of every floor
   A warden who deals in other people's answers. He cannot out-shoot anyone:
   his vitality, stride and dash all sit under the Gunsmith's, and he starts
   with a single re-roll. What he has instead is the TABLE — three runes on
   offer each floor, priced in the souls this descent has earned so far.
   Souls spent here are souls that never reach the Vault, so every purchase
   is a trade against the bank and the leaderboard, not free power.
   ========================================================= */
"use strict";

const BROKER_OFFERS = 3;        // runes laid out on the table each floor
const BROKER_BASE = 200;        // price of a fresh rune at depth 0
const BROKER_FLOOR = 90;        // + per floor of depth
const BROKER_STACK = 140;       // + per copy the warden already carries
const BROKER_REROLL = 120;      // first re-roll of a floor's stock
const BROKER_REROLL_STEP = 60;  // each re-roll after that costs more
const BROKER_SLOT_BASE = 900;   // first extra rune slot
const BROKER_SLOT_STEP = 800;   // each further slot costs this much more
const BROKER_SLOT_DEPTH = 60;   // + per floor of depth
const BROKER_SLOT_MAX = 4;      // extra slots past the base four (8 total)
const BROKER_SOUL_MUL = 1.5;    // souls earned per kill (the table's fuel)
const BROKER_HEAL_HP = 25;      // vitality a mend restores
const BROKER_HEAL_BASE = 1000;  // base price of a mend; MIDAS makes it dearer

function brokerIs(p) { return !!p && p.char === "broker"; }

/* The SOULBROKER earns souls faster than anyone else — the table is paid in
   them, so without this he would starve. Read by awardSouls(n, killer). */
function brokerSoulMul(p) { return brokerIs(p) ? BROKER_SOUL_MUL : 1; }

/* What the broker charges THIS warden for THIS rune right now. */
function brokerPrice(p, id) {
  const owned = (p && p.runes && p.runes[id]) || 0;
  return BROKER_BASE + BROKER_FLOOR * depth() + BROKER_STACK * owned;
}
function brokerRerollPrice(B) {
  return BROKER_REROLL + BROKER_REROLL_STEP * ((B && B.rerolls) || 0);
}
function brokerSlotPrice(p) {
  return BROKER_SLOT_BASE + BROKER_SLOT_STEP * ((p && p.bonusRuneSlots) || 0) +
    BROKER_SLOT_DEPTH * depth();
}
function brokerSlotsLeft(p) { return Math.max(0, BROKER_SLOT_MAX - ((p && p.bonusRuneSlots) || 0)); }
/* A mend's price rises with MIDAS: the rune makes every kill richer, so the
   broker's own economy inflates and the table charges him accordingly. */
function brokerHealPrice(p) {
  const midas = (p && p.runes && p.runes.midas) || 0;
  return Math.round(BROKER_HEAL_BASE * (1 + midas / 10));
}

/* three distinct runes off the warden's own offer pool */
function brokerRoll(p) {
  const pool = runeOfferPool(p).slice();
  const ids = [];
  while (ids.length < BROKER_OFFERS && pool.length) {
    ids.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return ids;
}

/* A floor begins: lay the table. Solo freezes the descent; in co-op the table
   rides over live play (the host keeps simulating) and purchases are validated
   by the host. RUNELESS has no runes to sell, so the table stays shut. */
function brokerFloorOpen() {
  const p = localPlayer();
  if (!brokerIs(p) || Game.challenge === "runeless") { brokerClose(true); return; }
  Game.broker = { ids: brokerRoll(p), rerolls: 0 };
  brokerRender();
  const el = $("brokerShop");
  if (!el) return;
  if (typeof Net !== "undefined" && Net.active) el.classList.add("on");
  else setState("shop");
}

function brokerClose(silent) {
  Game.broker = null;
  const el = $("brokerShop");
  if (el) el.classList.remove("on");
  if (!silent && Game.state === "shop") setState("play");
}

function brokerLeave() { brokerClose(false); }

/* Paint the purse and the three cards. Rebuilt on every purchase/re-roll; the
   table is only ever three cards, so a rebuild is cheaper than diffing. */
function brokerRender() {
  const p = localPlayer();
  const B = Game.broker;
  const wrap = $("brokerCards");
  if (!wrap) return;
  if (!p || !B) { wrap.innerHTML = ""; return; }
  const purse = $("brokerPurse");
  if (purse) {
    purse.innerHTML = "YOU CARRY <span style='color:var(--gold)'>" + Math.floor(Game.score || 0) +
      "</span> SOULS &nbsp;·&nbsp; SOULS EARNED <span style='color:var(--gold)'>×" +
      BROKER_SOUL_MUL.toFixed(1) + "</span> &nbsp;·&nbsp; EVERY SOUL SPENT HERE NEVER REACHES THE VAULT";
  }
  wrap.innerHTML = "";
  for (let i = 0; i < B.ids.length; i++) {
    const id = B.ids[i];
    if (!id) continue;
    const R = runeDefFor(p, id);
    if (!R) continue;
    const price = brokerPrice(p, id);
    const owned = p.runes[id] || 0;
    const afford = (Game.score || 0) >= price;
    const card = document.createElement("div");
    card.className = "rc-rune-card";
    card.style.color = R.color;
    card.style.animationDelay = (i * 90) + "ms";
    const desc = (typeof Meta === "undefined" || Meta.showRuneDescriptions !== false)
      ? "<div class='rc-ds'>" + R.desc + "</div>" : "<div class='rc-ds'></div>";
    card.innerHTML =
      "<div class='rc-glyph'>" + R.glyph + "</div>" +
      "<div class='rc-nm'>" + R.name + "</div>" +
      "<div class='rc-own'>" + (owned ? "you carry \xd7" + owned + " — stacks to \xd7" + (owned + 1)
        : "first of its kind") + "</div>" +
      desc;
    const buy = document.createElement("button");
    buy.className = "menu-btn";
    buy.textContent = "BUY — " + price + " SOULS";
    buy.disabled = !afford;
    buy.addEventListener("click", () => brokerBuy(i));
    card.appendChild(buy);
    wrap.appendChild(card);
  }
  const rer = $("brokerReroll");
  if (rer) {
    const cost = brokerRerollPrice(B);
    rer.textContent = "RE-ROLL STOCK — " + cost + " SOULS";
    rer.disabled = (Game.score || 0) < cost;
  }
  const slot = $("brokerSlot");
  if (slot) {
    const left = brokerSlotsLeft(p);
    if (left <= 0) {
      slot.textContent = "ALL " + runeSlotCount(p) + " RUNE SLOTS CARVED — MAXIMUM";
      slot.disabled = true;
    } else {
      const cost = brokerSlotPrice(p);
      slot.textContent = "CARVE A NEW RUNE SLOT — " + cost + " SOULS · " +
        runeSlotCount(p) + " → " + (runeSlotCount(p) + 1);
      slot.disabled = (Game.score || 0) < cost;
    }
  }
  const heal = $("brokerHeal");
  if (heal) {
    const full = p.hp >= p.maxHp;
    const cost = brokerHealPrice(p);
    heal.textContent = full
      ? "ALREADY WHOLE — NO MEND NEEDED"
      : "MEND " + BROKER_HEAL_HP + " VITALITY — " + cost + " SOULS";
    heal.disabled = full || (Game.score || 0) < cost;
  }
  const note = $("brokerNote");
  if (note) {
    note.textContent = p.lockedRunes
      ? "YOUR PATH IS SEALED — carve a new slot above to widen it, or re-roll the stock."
      : "the table closes when you walk away; it opens again on the next floor";
  }
}

/* Buy the rune in slot i. Host/solo applies it; a co-op guest asks the host,
   who recomputes the price (the guest's copy is never trusted). */
function brokerBuy(slot) {
  const p = localPlayer();
  const B = Game.broker;
  if (!p || !B || !B.ids || !B.ids[slot]) return;
  const id = B.ids[slot];
  const price = brokerPrice(p, id);
  if ((Game.score || 0) < price) {
    toast("NOT ENOUGH SOULS — THE BROKER DOES NOT EXTEND CREDIT");
    return;
  }
  /* GUEST: the host owns the purse and the grant */
  if (typeof Net !== "undefined" && Net.active && Net.role === "guest") {
    Net.sendR({ t: "brokerBuy", id, price, pickerIdx: Net.localIdx });
    B.ids[slot] = null;
    brokerRender();
    return;
  }
  brokerCharge(p, id, price);
  B.ids[slot] = null;
  brokerRender();
  if (typeof Net !== "undefined" && Net.active && Net.role === "host")
    Net.sendR({ t: "runeGranted", idx: p.idx, id, pickerIdx: p.idx });
}

/* Deduct, carve, and make it land. Shared by the host's own purchases and the
   host-side validation of a guest's. */
function brokerCharge(p, id, price) {
  const R = runeDefFor(p, id);
  if (!R) return;
  Game.score = Math.max(0, (Game.score || 0) - price);
  if (typeof updateScore === "function") updateScore();
  grantRune(p, id);
  floatText(p.x, p.y - 30, R.name + " — " + price + " SOULS", R.color, 16);
  shockwaves.push({ x: p.x, y: p.y, r: 8, max: 150, speed: 620, dmg: 0,
    hostile: false, color: R.color, hitSet: new Set() });
  for (let k = 0; k < 10; k++) particles.push({ x: p.x, y: p.y,
    vx: rnd(-190, 190), vy: rnd(-190, 190), t: 0, life: rnd(0.3, 0.55), r: rnd(2, 4), color: R.color });
  AudioFX.equip();
}

/* Re-roll the stock for a fee. Host/solo pays and rolls; a guest asks the host,
   which sends back the new hand (the guest's own roll would be unpaid). */
function brokerReroll() {
  const p = localPlayer();
  const B = Game.broker;
  if (!p || !B) return;
  const cost = brokerRerollPrice(B);
  if ((Game.score || 0) < cost) {
    toast("NOT ENOUGH SOULS TO RE-ROLL THE STOCK");
    return;
  }
  if (typeof Net !== "undefined" && Net.active && Net.role === "guest") {
    Net.sendR({ t: "brokerReroll", pickerIdx: Net.localIdx });
    return;
  }
  Game.score = Math.max(0, (Game.score || 0) - cost);
  if (typeof updateScore === "function") updateScore();
  B.ids = brokerRoll(p);
  B.rerolls = (B.rerolls || 0) + 1;
  AudioFX.reroll();
  brokerRender();
}

/* Buy one more rune slot. The table is paid in souls, so a slot is the most
   expensive thing on it — and it LOOSENS a sealed path, so a warden who sealed
   early can still widen his deck. A guest asks the host, as with every buy. */
function brokerBuySlot() {
  const p = localPlayer();
  const B = Game.broker;
  if (!p || !B || !brokerIs(p)) return;
  if (brokerSlotsLeft(p) <= 0) return;
  const cost = brokerSlotPrice(p);
  if ((Game.score || 0) < cost) {
    toast("NOT ENOUGH SOULS TO CARVE A NEW SLOT");
    return;
  }
  if (typeof Net !== "undefined" && Net.active && Net.role === "guest") {
    Net.sendR({ t: "brokerSlot", pickerIdx: Net.localIdx });
    return;
  }
  brokerChargeSlot(p, cost);
  if (typeof Net !== "undefined" && Net.active && Net.role === "host")
    Net.sendR({ t: "brokerSlotAck", pickerIdx: p.idx, bonus: p.bonusRuneSlots || 0 });
}

/* Deduct, widen, and make it land. Shared by the host's own purchase and the
   host-side validation of a guest's. */
function brokerChargeSlot(p, cost) {
  Game.score = Math.max(0, (Game.score || 0) - cost);
  if (typeof updateScore === "function") updateScore();
  brokerGrantSlot(p);
  floatText(p.x, p.y - 30, "RUNES · " + runeSlotCount(p) + " SLOTS", "#e3c168", 16);
  shockwaves.push({ x: p.x, y: p.y, r: 8, max: 170, speed: 600, dmg: 0,
    hostile: false, color: "#e3c168", hitSet: new Set() });
  for (let k = 0; k < 14; k++) particles.push({ x: p.x, y: p.y,
    vx: rnd(-220, 220), vy: rnd(-220, 220), t: 0, life: rnd(0.35, 0.65), r: rnd(2, 4), color: "#e3c168" });
  AudioFX.chest();
  brokerRender();
}

/* +1 slot and a loosened seal: grantRiftSlot's pattern, so a full build can
   take one more rune before it re-seals at the wider count. */
function brokerGrantSlot(p) {
  p.bonusRuneSlots = (p.bonusRuneSlots || 0) + 1;
  p.lockedRunes = null;
  recalc(p);
  if (typeof checkRuneLock === "function") checkRuneLock(p);
  if (typeof refreshRuneStrip === "function") refreshRuneStrip();
}

/* Mend 25 vitality for a MIDAS-scaled price. A guest asks the host, which owns
   the warden's real health; the ack carries the healed value back. */
function brokerBuyHeal() {
  const p = localPlayer();
  const B = Game.broker;
  if (!p || !B || !brokerIs(p)) return;
  if (p.hp >= p.maxHp) return;
  const cost = brokerHealPrice(p);
  if ((Game.score || 0) < cost) {
    toast("NOT ENOUGH SOULS TO MEND");
    return;
  }
  if (typeof Net !== "undefined" && Net.active && Net.role === "guest") {
    Net.sendR({ t: "brokerHeal", pickerIdx: Net.localIdx });
    return;
  }
  brokerChargeHeal(p, cost);
  if (typeof Net !== "undefined" && Net.active && Net.role === "host")
    Net.sendR({ t: "brokerHealAck", pickerIdx: p.idx, hp: p.hp });
}

/* Deduct and mend. Shared by the host's own purchase and the host-side
   validation of a guest's. */
function brokerChargeHeal(p, cost) {
  Game.score = Math.max(0, (Game.score || 0) - cost);
  if (typeof updateScore === "function") updateScore();
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + BROKER_HEAL_HP);
  const healed = Math.max(0, Math.round(p.hp - before));
  if (typeof healFlare === "function") healFlare(p.x, p.y);
  if (typeof updateHp === "function") updateHp();
  floatText(p.x, p.y - 30, "+" + healed + " VITALITY", "#7dff5e", 16);
  AudioFX.pickup();
  brokerRender();
}

/* the table's own buttons */
if ($("brokerLeave")) $("brokerLeave").addEventListener("click", () => brokerLeave());
if ($("brokerReroll")) $("brokerReroll").addEventListener("click", () => brokerReroll());
if ($("brokerSlot")) $("brokerSlot").addEventListener("click", () => brokerBuySlot());
if ($("brokerHeal")) $("brokerHeal").addEventListener("click", () => brokerBuyHeal());
