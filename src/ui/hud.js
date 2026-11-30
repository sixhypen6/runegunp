/* =========================================================
   RUNEGUN · UI — HUD, state machine, rune & boss choices
   The overlay state machine, HUD readouts, toasts, the rune-strip, the pick-a-rune screen and the boss reward choice.
   ========================================================= */
"use strict";

/* =========================================================
   UI — HUD, rune choice, boss choice, held codex, pause,
   vault, menus, state machine
   ========================================================= */
const OVERLAYS = { menu: "menu", vault: "vault", glossary: "glossary", leaderboard: "leaderboardScreen", lobby: "coopLobby", wait: "partnerWait", pause: "pause", held: "runesHeld", rune: "runeChoice", shop: "brokerShop", choice: "bossChoice", continue: "continueScreen", resume: "resumeScreen", dead: "death", ending: "voidChoice", ascend: "ascend", blackjack: "blackjack" };
function setState(s) {
  /* leaving a TEST TOOLS run for the menu hands the real save back */
  if (s === "menu" && Game.devRun) devEndRun();
  Game.state = s;
  /* a hitstop set in the same frame a state change froze the sim would otherwise
     survive the overlay and burn as a dead ~0.2s freeze on resume */
  if (s === "play") Game.hitstop = 0;
  for (const k in OVERLAYS) $(OVERLAYS[k]).classList.toggle("on", k === s);
  const inGame = s === "play" || s === "pause" || s === "held" || s === "rune" || s === "shop" || s === "choice" || s === "wait" || s === "blackjack";
  /* the souls counter moves (or vanishes) with the HUD, so any cached target is stale;
     a payout still in flight would otherwise hang frozen behind the overlay */
  markHudDirty();
  if (!inGame) soulMotes.length = 0;
  $("hud").classList.toggle("on", inGame);
  /* the dash/seal touch buttons sit OUTSIDE #hud (fixed siblings), so they need their
     own gate — without it they bleed through the menu's transparent gradient */
  document.body.classList.toggle("inGame", inGame);
  document.body.classList.toggle("bjOn", s === "blackjack");   // the saloon's table: only the souls counter stays up
}

function updateHp() {
  const p = localPlayer();
  if (!p) return;
  const pct = clamp(p.hp / p.maxHp * 100, 0, 100) + "%";
  $("hpFill").style.width = pct;
  $("hpChip").style.width = pct;   // the pale chip eases after the fill — the bite lingers
  $("hpNum").textContent = Math.ceil(p.hp) + " / " + p.maxHp;
  document.querySelector(".hp-wrap").classList.toggle("low", p.hp > 0 && p.hp / p.maxHp < 0.3);
  /* co-op: one smaller bar per living partner underneath (up to three) */
  const stack = $("partnerStack");
  if (!stack) return;
  const mates = (typeof Net !== "undefined" && Net.active)
    ? players.filter(o => o !== p && !o.gone)
    : [];
  for (const [idx, row] of hudPartnerRows)
    if (!mates.some(o => o.idx === idx)) { row.remove(); hudPartnerRows.delete(idx); }
  for (const mate of mates) {
    const row = partnerRowFor(mate);
    row._name.textContent = (CHARS[mate.char] ? CHARS[mate.char].name : "WARDEN") + (mate.downed ? " · DOWN" : "");
    row._num.textContent = mate.downed ? "✚" : Math.ceil(mate.hp);
    row._fill.style.width = clamp(mate.hp / mate.maxHp * 100, 0, 100) + "%";
    stack.appendChild(row);          // keep rows in seat order
  }
}

let lastSanchoCue = "";
function updateSanchoCue(p) {
  const el = $("sanchoHud");
  if (!el) return;
  const active = !!p && p.char === "sancho";
  el.classList.toggle("on", active);
  if (!active) { lastSanchoCue = ""; return; }
  const hardblood = clamp(p.hardblood || 0, 0, 30);
  const feast = clamp(Game.bloodfeast || 0, 0, 999);
  const mode = p.weaponMode === "ranged" ? "BLOOD BOW"
    : (p.hbStage >= 3 ? "LANCE" : p.hbStage >= 2 ? "SABER" : "FISTS");
  const switchKey = typeof Input !== "undefined" && Input.touchMode ? "SEAL" : "E";
  /* R refines Bloodfeast; Q (or its controller binding) triggers max-Hardblood Surge. */
  const abilityKey = typeof Input !== "undefined" && Input.touchMode ? "" :
    (typeof bindLabel === "function" ? bindLabel("recall") : "R");
  const surgeKey = typeof Input !== "undefined" && Input.touchMode ? "" :
    (typeof bindLabel === "function" ? bindLabel("surge") : "Q");
  const signature = [hardblood, feast, mode, switchKey, abilityKey, surgeKey].join("|");
  if (signature === lastSanchoCue) return;
  lastSanchoCue = signature;
  $("sanchoHardbloodValue").textContent = hardblood + " / 30";
  $("sanchoHardbloodFill").style.width = (hardblood / 30 * 100) + "%";
  $("sanchoFeastValue").textContent = Math.floor(feast) + " / 50 TO REFINE";
  $("sanchoFeastFill").style.width = (Math.min(feast, 50) / 50 * 100) + "%";
  $("sanchoWeaponMode").textContent = mode;
  $("sanchoSwitchHint").textContent = (abilityKey ? abilityKey + " REFINE · " + surgeKey + " SURGE · " : "") + switchKey + " SWITCH";
}

/* the partner bars are built once per seat and then updated in place — this
   runs on every hurt, so it must not rebuild the DOM */
const hudPartnerRows = new Map();
function partnerRowFor(p) {
  let row = hudPartnerRows.get(p.idx);
  if (row) return row;
  row = document.createElement("div");
  row.className = "partner-row";
  row.innerHTML =
    "<div class='hp-label' style='font-size:calc(9px * var(--text-scale, 1));margin-top:4px'>" +
      "<span class='p-name'></span><span class='p-num'></span></div>" +
    "<div class='hp-bar' style='height:6px'><div class='hp-fill'></div></div>";
  row._name = row.querySelector(".p-name");
  row._num = row.querySelector(".p-num");
  row._fill = row.querySelector(".hp-fill");
  hudPartnerRows.set(p.idx, row);
  return row;
}

/* animate a numeric readout from what it currently shows to `to` */
const numTweens = new Map();
function tweenNum(el, to, dur) {
  const from = parseInt(String(el.textContent).replace(/[^\d-]/g, ""), 10) || 0;
  const prev = numTweens.get(el);
  if (prev) cancelAnimationFrame(prev.raf);
  const t0 = performance.now(), state = { raf: 0 };
  numTweens.set(el, state);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = Math.round(from + (to - from) * k);
    if (k < 1) state.raf = requestAnimationFrame(step); else numTweens.delete(el);
  };
  step(t0);
}
/* `dur` lets a kill stretch the digit roll to cover its soul motes' flight; every
   other caller omits it and keeps the original 300ms */
function updateScore(dur) {
  const el = $("score");
  if (el.textContent !== String(Game.score)) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
  tweenNum(el, Game.score, dur || 300);
}
const rerollLabel = n => n === Infinity ? "∞" : "×" + n;
function updateRerolls() { const p = localPlayer(); if (p) $("rerolls").textContent = "RE-ROLLS " + rerollLabel(p.rerolls); }
function updateSeals() {
  $("sealCount").textContent = Game.inUnknown ? "IT WAITS" : Game.chestsTotal === 0 ? "THE VOID WAITS" : "SEALS " + Game.chestsOpened + " / " + Game.chestsTotal;
  /* vitality caches left on the floor, counted like the seals above. The void
     floor stocks none, so the line simply disappears there. */
  const el = $("vitalCount");
  if (!el) return;
  const total = healthBoxes ? healthBoxes.length : 0;
  const left = total ? healthBoxes.filter(h => h.state === "sealed").length : 0;
  el.style.display = total ? "" : "none";
  el.textContent = "VITALS " + left + " / " + total;
}

let toastT = null;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg; el.style.opacity = 1;
  clearTimeout(toastT);
  toastT = setTimeout(() => el.style.opacity = 0, 2200);
}

/* The REPRIEVE save's clock, under the vitality bar. Written only when the
   text changes — the countdown redraws once a second, not once a frame. */
let lastReprieveCue = null;
function updateReprieveCue(p) {
  const el = $("reprieveCue");
  if (!el) return;
  const stacks = p && p.mods ? (p.mods.reprieveStacks || 0) : 0;
  if (!stacks) {
    if (lastReprieveCue !== "") {
      lastReprieveCue = "";
      el.textContent = "";
      el.className = "";
    }
    return;
  }
  const t = Math.ceil(p.reprieveCd || 0);
  const ready = t <= 0;
  const txt = "REPRIEVE" + (stacks > 1 ? " ×" + stacks : "") + " · " + (ready ? "READY" : "IN " + t + "s");
  const cls = "on" + (ready ? " ready" : "");
  if (lastReprieveCue !== txt + cls) {
    lastReprieveCue = txt + cls;
    el.textContent = txt;
    el.className = cls;
  }
}

/* HUD strip: every stack the LOCAL warden carries */
function refreshRuneStrip() {
  const el = $("runeStrip");
  const p = localPlayer();
  el.innerHTML = "";
  if (!p) return;
  if (p.lockedRunes || Game.chaosMode) {
    const d = document.createElement("span");
    d.className = "chip";
    d.style.color = d.style.borderColor = Game.chaosMode ? CHAOS_COLOR : "#ffd23d";
    d.innerHTML = Game.chaosMode ? "<small>CHAOS</small>" : "<small>SEALED</small>";
    el.appendChild(d);
  }
  /* the challenge rides beside CHAOS, in its own colour, so the price is never hidden */
  if (Game.chaosMode && typeof challengeDef === "function") {
    const cd = challengeDef(Game.challenge);
    if (cd) {
      const d = document.createElement("span");
      d.className = "chip";
      d.style.color = d.style.borderColor = cd.color;
      d.innerHTML = "<small>" + cd.name + " ×" + cd.mul + "</small>";
      el.appendChild(d);
    }
  }
  for (const id in p.runes) {
    const n = p.runes[id]; if (!n) continue;
    const R = runeDefFor(p, id);
    if (!R) continue;   // a stale id (e.g. a rune removed since the save) must not break the HUD
    const d = document.createElement("span");
    d.className = "chip";
    d.style.color = R.color;
    if (p.lockedRunes && p.lockedRunes.includes(id)) d.style.borderColor = "#ffd23d";
    d.innerHTML = R.glyph + (n > 1 ? "<small>×" + n + "</small>" : "");
    el.appendChild(d);
  }
}

/* ---------- no-pause rune picks: a choice that rides over live play ----------
   With pausing off, the warden still needs to read three cards while the fight
   goes on. The choice is drawn as an overlay with the sim left in "play", so
   the host keeps simulating (and streaming) for everyone else. */
function showRuneOverlay(idx) {
  Game.runeOverlayBy = idx;
  const el = $("runeChoice");
  if (el) el.classList.add("on");
  document.body.classList.add("inGame");
  renderRuneChoice(idx);
}
function hideRuneOverlay(idx) {
  if (idx !== undefined && Game.runeOverlayBy !== idx) return;
  Game.runeOverlayBy = null;
  const el = $("runeChoice");
  if (el) el.classList.remove("on");
}

/* the rune hand a given warden is holding: the per-player queue when the run
   keeps playing, or the legacy single slot when the world is frozen for the pick */
function runeEntryFor(idx) {
  if (Game.pendingPickups) {
    const e = Game.pendingPickups.find(x => x.by === idx);
    if (e) return e;
  }
  return (Game.pendingPickup && Game.pendingPickupBy === idx) ? { pk: Game.pendingPickup } : null;
}

function autoPickBest(chooser, ids) {
  if (!chooser || !ids || !ids.length || typeof Meta === "undefined" || !Meta.autoPick) return null;
  const cfg = Meta.autoPick[chooser.char];
  if (!cfg || !cfg.on || !cfg.pri) return null;
  let best = null, bestP = 0;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (!autoPickReqsMet(chooser, id)) continue; // rune-order: prereq not obtained — skip
    const p = cfg.pri[id] | 0;
    if (p > bestP) { bestP = p; best = id; }
  }
  return bestP > 0 ? { id: best, p: bestP } : null;
}

/* Rune-order prerequisite: is every required rune of `id` obtained (p.runes[req] > 0) this run? */
function autoPickReqsMet(chooser, id) {
  const cfg = Meta.autoPick && Meta.autoPick[chooser.char];
  if (!cfg || !cfg.reqs) return true;
  const req = cfg.reqs[id];
  if (!req) return true;
  const list = Array.isArray(req) ? req : [req];
  const runes = chooser && chooser.runes;
  for (const r of list) {
    if (!(runes && runes[r] > 0)) return false;
  }
  return true;
}

/* Auto-pick (per character, configured in Settings). Returns the rune id to
   carve from `ids`, or null. Priority: 3=high,2=mid,1=low,0/off=ignore.
   Ties keep the hand's left-to-right order (stable). */
function autoPickRune(chooser, ids) {
  const r = autoPickBest(chooser, ids);
  return r ? r.id : null;
}

function autoRerollForRune(ch, pk, idx, paused) {
  const cfg = (typeof Meta !== "undefined" && Meta.autoPick) ? Meta.autoPick[ch.char] : null;
  if (!cfg || !cfg.on || !cfg.reroll || !cfg.pri) return false;
  let hasPri = false;
  for (const k in cfg.pri) if ((cfg.pri[k] | 0) > 0) { hasPri = true; break; }
  if (!hasPri || !pk || !pk.ids) return false;
  /* Host/solo can spend rerolls immediately. Guests cannot mutate host state;
     their hands reroll only via host offers, so we don't loop-spend here. */
  if (typeof Net !== "undefined" && Net.role === "guest") return false;
  const maxSpend = (typeof cfg.rerollMax === "number" && cfg.rerollMax > 0)
    ? Math.min(cfg.rerollMax, ch.rerolls) : ch.rerolls;
  let spent = 0, changed = false, lowSeen = null;
  const rollHand = () => {
    const pool = (typeof runeOfferPool === "function") ? runeOfferPool(ch) : runePool(ch);
    const onScreen = new Set(pk.ids);
    const fresh = pool.filter(id => !onScreen.has(id));
    /* Prefer an all-new hand, but never draw the same rune twice into one
       hand: taking three independent picks used to show e.g. SEEKER twice.
       If the fresh pool cannot fill three slots, fall back to the whole pool
       (still drawn without replacement) so duplicates stay impossible. */
    const src = fresh.length >= 3 ? fresh : pool.slice();
    if (!src.length) return false;
    const hand = [];
    while (hand.length < 3 && src.length) {
      hand.push(src.splice(Math.floor(Math.random() * src.length), 1)[0]);
    }
    /* only a warden whose entire pool is smaller than a hand pads a repeat */
    while (hand.length < 3) hand.push(hand[hand.length - 1]);
    pk.ids = hand;
    return true;
  };
  while (spent < maxSpend && ch.rerolls > 0) {
    const best = autoPickBest(ch, pk.ids);
    if (best && best.p >= 2) return true; // MID/HIGH found
    /* A LOW still beats nothing, so remember it — but keep looking. A hand with
       NO prioritized rune is exactly when the roll must happen: otherwise the
       setting silently does nothing and the choice screen just sits there. */
    if (best && !lowSeen) lowSeen = best.id;
    ch.rerolls--; spent++; changed = true;
    if (!rollHand()) break;
  }
  /* final check: prefer MID/HIGH; else pick a LOW that appeared (remembered or current) */
  const finalBest = autoPickBest(ch, pk.ids);
  if (lowSeen && (!finalBest || finalBest.p < 2)) {
    if (finalBest && finalBest.p === 1) { /* keep current LOW */ }
    else if (pk.ids.indexOf(lowSeen) === -1) pk.ids[0] = lowSeen; // restore remembered LOW
  }
  if (changed) {
    if (typeof updateRerolls === "function" && ch === localPlayer()) updateRerolls();
    if (!paused && Game.runeOverlayBy === idx) renderRuneChoice(idx);
    else if (paused && Game.state === "rune") renderRuneChoice(idx);
  }
  return !!autoPickRune(ch, pk.ids);
}

function tryAutoPickRune(pickerIdx) {
  const idx = (typeof pickerIdx === "number") ? pickerIdx : Game.pendingPickupBy;
  const ch = players[idx] || localPlayer();
  const entry = runeEntryFor(idx);
  const pk = entry && entry.pk;
  if (!ch || !pk || !pk.ids) return false;
  if (Game.challenge === "runeless") return false;
  if (typeof Net !== "undefined" && Net.active && ch !== localPlayer()) return false;
  const paused = shouldPauseForRune();
  autoRerollForRune(ch, pk, idx, paused);
  const id = autoPickRune(ch, pk.ids);
  if (!id) return false;
  const R = runeDefFor(ch, id);
  /* Co-op guest: send pick to host (host grants), same as CARVE button */
  if (typeof Net !== "undefined" && Net.role === "guest") {
    Net.sendR({ t: "runePick", id, pickerIdx: idx });
    if (typeof AudioFX !== "undefined") AudioFX.equip();
    if (!paused) {
      Game.pendingPickups = Game.pendingPickups.filter(e => e.by !== idx);
      hideRuneOverlay(idx);
    } else {
      Game.pendingPickup = null;
      $("waitTitle").textContent = "CARVED — THE DESCENT RESUMES";
      setState("wait");
    }
    return true;
  }
  /* Host/solo: grant immediately */
  const pidx = pickups.indexOf(pk);
  if (pidx !== -1) pickups.splice(pidx, 1);
  grantRune(ch, id);
  if (!paused) Game.pendingPickups = Game.pendingPickups.filter(e => e.by !== idx);
  else Game.pendingPickup = null;
  floatText(ch.x, ch.y - 30, (R ? R.name : id) + " · AUTO", R ? R.color : "#ffd23d", 14);
  shockwaves.push({ x: ch.x, y: ch.y, r: 8, max: 120, speed: 520, dmg: 0,
    hostile: false, color: R ? R.color : "#ffd23d", hitSet: new Set() });
  if (typeof Net !== "undefined" && Net.role === "host") Net.sendR({ t: "runeGranted", idx: ch.idx, id, pickerIdx: idx });
  if (!paused) hideRuneOverlay(idx);
  else if (Game.state === "rune") setState("play");
  return true;
}

/* ---------- rune choice: pick one of three, reroll per-slot ---------- */
function openRuneChoice(pickerIdx) {
  /* pickerIdx is the player index who touched the orb.
     If omitted, falls back to legacy single-slot (pause mode). */
  const idx = (typeof pickerIdx === "number") ? pickerIdx : Game.pendingPickupBy;
  const chooser = players[idx] || localPlayer();
  /* RUNELESS: a rune source never asks — it mends and hastens. update() consumes
     orbs on touch, so this is the belt-and-braces path for any other caller. */
  if (Game.challenge === "runeless") {
    const ch = chooser;
    const pk = runeEntryFor(idx)?.pk;
    if (typeof pickerIdx === "number") {
      Game.pendingPickups = Game.pendingPickups.filter(e => e.by !== idx);
    } else {
      Game.pendingPickup = null;
    }
    if (pk) { const pidx = pickups.indexOf(pk); if (pidx !== -1) pickups.splice(pidx, 1); }
    if (ch) runelessBoon(ch);
    return;
  }
  /* an orb always has a hand to roll from by the time it is opened — co-op orbs
     roll on touch, so this is the last line of defence against an empty offer */
  const pk = runeEntryFor(idx)?.pk;
  if (pk && !pk.ids) pk.ids = genThreeRunes(chooser);
  const paused = shouldPauseForRune();
  /* co-op: the offer travels to a remote chooser. With pausing on, this side
     freezes and shows the wait notice; with it off, play simply continues and
     the chooser's own overlay opens on their screen. */
  if (Net.active && chooser !== localPlayer()) {
    if (Net.role === "host") Coop._sendRuneOffer(idx);
    if (paused) {
      $("waitTitle").textContent = "YOUR PARTNER IS CHOOSING A RUNE";
      setState("wait");
    }
    return;
  }
  if (!paused) { showRuneOverlay(idx); if (tryAutoPickRune(idx)) return; return; }
  setState("rune");
  renderRuneChoice(idx);
  if (tryAutoPickRune(idx)) return;
}
function renderRuneChoice(pickerIdx) {
  const idx = (typeof pickerIdx === "number") ? pickerIdx : Game.pendingPickupBy;
  const p = runeEntryFor(idx)?.pk;
  /* whose hand carves: the warden that touched the orb */
  const ch = players[idx] || localPlayer();
  const container = $("rcCards");
  container.innerHTML = "";
  /* Never leave a blank modal. This runs from a DataChannel callback on the
     guest, so a throw here is swallowed by the browser and strands both
     players staring at an empty choice — the exact playtest freeze. */
  if (!p || !p.ids || p.ids.length < 3 || p.ids.some(id => !runeDefFor(ch, id))) {
    container.innerHTML = "<div class='empty-note'>THE RUNES ARE SLOW TO ANSWER…</div>";
    if (Net.role === "guest") Net.sendR({ t: "reofferReq", pickerIdx: idx });
    else if (p) { p.ids = genThreeRunes(ch); renderRuneChoice(idx); }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const slotIdx = i;
    const id = p.ids[slotIdx];
    const R = runeDefFor(ch, id);
    const own = ch.runes[id] || 0;
    /* RANDOMIZED: the hand is dealt face down — three ?s. The colour, glyph,
       name and numbers would all give the draw away, so the card wears only the
       challenge's own green until the pick reveals it. */
    const blind = !!(p.blind && typeof challengeRandomized === "function" && challengeRandomized());
    const card = document.createElement("div");
    card.className = "rc-rune-card";
    card.style.color = blind ? "#8dffb0" : R.color;
    card.style.animationDelay = (i * 90) + "ms";   // the three cards deal in like a hand
    const numberPreview = (!blind && Meta.advancedNumbers)
      ? "<div class='rc-advanced'>" + advancedRunePreview(ch, id).join("<br>") + "</div>"
      : "";
    const description = (!blind && Meta.showRuneDescriptions !== false) ? "<div class='rc-ds'>" + R.desc + "</div>" : "";
    card.innerHTML = blind
      ? "<div class='rc-glyph'>?</div>" +
        "<div class='rc-nm'>UNCAST RUNE</div>" +
        "<div class='rc-ds'>A blind draw. It answers the moment it is carved.</div>"
      : "<div class='rc-glyph'>" + R.glyph + "</div>" +
        "<div class='rc-nm'>" + R.name + "</div>" +
        "<div class='rc-own'>" + (own ? "you carry \xd7" + own + " — stacks to \xd7" + (own + 1) +
          (own >= STACK_FULL && TAPERED_RUNES.has(id) && !(typeof Game !== "undefined" && Game.classicMode) ? " · tapers past \xd7" + STACK_FULL : "") : "first of its kind") + "</div>" +
        numberPreview + description;
    const takeBtn = document.createElement("button");
    takeBtn.className = "menu-btn";
    takeBtn.textContent = "CARVE IT IN";
    takeBtn.addEventListener("click", () => {
      if (!p) return;
      const paused = shouldPauseForRune();
      /* GUEST chooser: the pick travels to the host, who grants it */
      if (Net.role === "guest") {
        Net.sendR({ t: "runePick", id: p.ids[slotIdx], pickerIdx: idx });
        AudioFX.equip();
        if (!paused) {
          /* overlay over live play: just fold it away */
          Game.pendingPickups = Game.pendingPickups.filter(e => e.by !== idx);
          hideRuneOverlay(idx);
        } else {
          Game.pendingPickup = null;
          $("waitTitle").textContent = "CARVED — THE DESCENT RESUMES";
          setState("wait");
        }
        return;
      }
      /* HOST chooser: grant immediately */
      const pidx = pickups.indexOf(p);
      if (pidx !== -1) pickups.splice(pidx, 1);
      grantRune(ch, p.ids[slotIdx]);
      if (!paused) {
        Game.pendingPickups = Game.pendingPickups.filter(e => e.by !== idx);
      } else {
        Game.pendingPickup = null;
      }
      /* the carve lands: a flourish in the rune's color as play resumes */
      floatText(ch.x, ch.y - 30, R.name, R.color, 16);
      shockwaves.push({ x: ch.x, y: ch.y, r: 8, max: 160, speed: 640, dmg: 0,
        hostile: false, color: R.color, hitSet: new Set() });
      for (let k = 0; k < 12; k++) particles.push({ x: ch.x, y: ch.y,
        vx: rnd(-220, 220), vy: rnd(-220, 220), t: 0, life: rnd(0.3, 0.6), r: rnd(2, 4), color: R.color });
      AudioFX.equip();
      if (Net.role === "host") Net.sendR({ t: "runeGranted", idx: ch.idx, id: p.ids[slotIdx], pickerIdx: idx });
      if (!paused) hideRuneOverlay(idx);
      else setState("play");
    });
    const rerollBtn = document.createElement("button");
    rerollBtn.className = "menu-btn small";
    rerollBtn.textContent = "RE-ROLL " + rerollLabel(ch.rerolls);
    rerollBtn.disabled = ch.rerolls <= 0;
    rerollBtn.addEventListener("click", () => {
      if (ch.rerolls <= 0 || !p) return;
      /* GUEST chooser: the host owns the pool and the reroll count */
      if (Net.role === "guest") { Net.sendR({ t: "reroll", slot: slotIdx, pickerIdx: idx }); AudioFX.reroll(); return; }
      ch.rerolls--;
      updateRerolls();
      const pool = (typeof runeOfferPool === "function") ? runeOfferPool(ch) : runePool(ch);
      const onScreen = new Set(p.ids);
      let avail = pool.filter(id => !onScreen.has(id));
      if (!avail.length) avail = pool.filter(id => id !== p.ids[slotIdx]);
      if (avail.length) p.ids[slotIdx] = pick(avail);
      AudioFX.reroll();
      renderRuneChoice(idx);
    });
    card.appendChild(takeBtn);
    card.appendChild(rerollBtn);
    container.appendChild(card);
  }
  /* seal status note */
  const note = $("rcLockNote");
  const slots = runeSlotCount(ch);
  if (Game.chaosMode) {
    note.style.display = "none";            // CHAOS: no seal to warn about
  } else if (ch.lockedRunes) {
    note.style.display = "block";
    note.innerHTML = "PATH SEALED — every rune here is one of your " + slots + ": " +
      ch.lockedRunes.map(id => runeDefFor(ch, id).glyph).join("  ");
  } else {
    const distinct = heldRuneIds(ch).length;
    const hasNew = p.ids.some(id => !ch.runes[id]);
    if (distinct === slots - 1 && hasNew) {
      note.style.display = "block";
      note.innerHTML = "LAST CHANCE — carving a new rune will SEAL your path to those " + slots + ".";
    } else {
      note.style.display = "none";
    }
  }
}

/* ---------- boss choice: mend the flesh or carve a rune ---------- */
function spawnPortal() {
  /* the Other Gunslingers are down: no way down opens — the rift from floor I does,
     and THE UNKNOWN waits past it (entities/unknown.js) */
  if (Game.unknownDue && !Game.inUnknown) {
    rift = { x: SEAL.x, y: SEAL.y, r: 40, t: 0, final: true };
    toast("NO WAY DOWN OPENS — SOMETHING TEARS THE DARK INSTEAD");
    setTimeout(() => { if (rift && rift.final) toast("...IT HAS BEEN WAITING FOR YOU..."); }, 2400);
    AudioFX.bossRoar(); AudioFX.portal();
    Game.shake = Math.max(Game.shake, 10);
    return;
  }
  /* past THE UNKNOWN the abyss itself is the way down — a wider mouth to step into */
  portal = { x: SEAL.x, y: SEAL.y, r: Game.inUnknown ? 96 : 46, t: 0 };
  toast(Game.inUnknown ? "THE ABYSS OPENS — THE CATACOMB WAITS BELOW" : "A WAY DOWN OPENS AT THE GRAND SEAL");
  AudioFX.portal();
  /* the first time the Warden falls, something else tears open beside the way down */
  if (Game.mapIdx === 0 && Game.loop === 0 && !Game.riftDone && !Game.riftOffered) {
    Game.riftOffered = true;
    rift = { x: SEAL.x + 170, y: SEAL.y, r: 28, t: 0 };
    setTimeout(() => { if (rift && !Game.inRift) toast("...SOMETHING ELSE STIRS BESIDE IT..."); }, 1400);
    AudioFX.bossRoar();
  }
}
$("bcHeal").addEventListener("click", () => {
  if (Game.state !== "choice") return;
  /* the toll pays out to EVERY warden — half of each one's own maximum */
  for (const p of players) {
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp / 2));
    floatText(p.x, p.y - 24, "+" + Math.round(p.maxHp / 2), "#ff4d5e");
  }
  updateHp();
  spawnPortal();
  setState("play");
});
$("bcRune").addEventListener("click", () => {
  if (Game.state !== "choice") return;
  /* one orb falls ON each warden — each rolls from its taker's own pool.
     dead-centre on purpose: an offset orb can land outside the map or inside a
     rock (nothing validates the spot here), and the toll would be unclaimable.
     At zero distance update() collects it on the next frame. */
  for (const p of players) spawnPickup(p.x, p.y);
  spawnPortal();
  setState("play");
});

