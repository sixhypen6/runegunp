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

function brokerIs(p) { return !!p && p.char === "broker"; }

/* What the broker charges THIS warden for THIS rune right now. */
function brokerPrice(p, id) {
  const owned = (p && p.runes && p.runes[id]) || 0;
  return BROKER_BASE + BROKER_FLOOR * depth() + BROKER_STACK * owned;
}
function brokerRerollPrice(B) {
  return BROKER_REROLL + BROKER_REROLL_STEP * ((B && B.rerolls) || 0);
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
      "</span> SOULS &nbsp;·&nbsp; EVERY SOUL SPENT HERE NEVER REACHES THE VAULT";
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
  const note = $("brokerNote");
  if (note) {
    note.textContent = p.lockedRunes
      ? "YOUR PATH IS SEALED — the table can only sharpen what you already carry."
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

/* the table's own two buttons */
if ($("brokerLeave")) $("brokerLeave").addEventListener("click", () => brokerLeave());
if ($("brokerReroll")) $("brokerReroll").addEventListener("click", () => brokerReroll());
