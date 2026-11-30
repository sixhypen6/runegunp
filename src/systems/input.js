/* =========================================================
   RUNEGUN · Input (keyboard, mouse, touch)
   Unified input state plus the listeners and the on-screen thumbsticks for mobile.
   ========================================================= */
"use strict";


/* ---------- input ---------- */
const Input = {
  keys: {}, mouseX: 0, mouseY: 0, mouseDown: false,
  moveX: 0, moveY: 0,
  aimX: 0, aimY: 0, aiming: false,
  touchMode: false,
  dashTap: false, useTap: false, recallTap: false, surgeTap: false,
  mark1Tap: false, mark2Tap: false,
  /* touch DASH button held — polled like a key (the mobile counterpart of holding SPACE) */
  touchDashHeld: false,
  /* touchscreen thrall mark — world px of the last tap (Reanimator cursor mode) */
  tapWX: undefined, tapWY: undefined,
};

/* ---------- key bindings (desktop) ----------
   Keyboard actions bind to KeyboardEvent.code — the PHYSICAL key, so WASD keeps its
   shape on AZERTY / QWERTZ — or to "Mouse<button>" (0 left · 1 middle · 2 right ·
   3/4 side). Each action has a primary and an alternate slot; null = unbound.
   Controller actions bind to Standard Gamepad button indices (systems/controls.js,
   which also owns the CONTROLS panel that edits both). Meta stores only a player's
   own map — null means these defaults, which are exactly the keys the game always
   had, so nothing changes for anyone who never opens CONTROLS (or for Android).
   PAUSE is not rebindable: Escape / P on the keyboard, MENU (9) on a controller. */
/* R is the refine key — Sancho converts Bloodfeast into Hardblood with it;
   Q is the ultimate key — Yi Sang fires Skill 3 / Furioso-Replica with it,
   and at max hardblood Sancho unleashes the Hardblood Surge. The action ids
   stay "recall" and "surge" so saves and co-op counters work; CONTROLS
   labels them accordingly. */
const KEY_ACTIONS = ["up", "down", "left", "right", "fire", "dash", "use", "recall", "surge", "mark1", "mark2", "runes"];
const KEY_DEFAULTS = {
  up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
  fire: ["Mouse0", null], dash: ["Space", null], use: ["KeyE", null], recall: ["KeyR", null], surge: ["KeyQ", null],
  mark1: ["Digit1", null], mark2: ["Digit2", null], runes: ["Tab", "KeyI"],
};
const PAD_ACTIONS = ["fire", "dash", "use", "recall", "surge", "mark1", "mark2", "runes"];
const PAD_DEFAULTS = { fire: 7, dash: 6, use: 0, recall: 3, surge: 2, mark1: null, mark2: null, runes: 8 };   // RT · LT · A · Y · X · VIEW
function keyBinds(act) { return (Meta.keyBinds && Meta.keyBinds[act]) || KEY_DEFAULTS[act]; }
function padBind(act) {
  const v = Meta.padBinds ? Meta.padBinds[act] : undefined;
  return v === undefined ? PAD_DEFAULTS[act] : v;
}
function keyBound(act, code) { const b = keyBinds(act); return !!code && (b[0] === code || b[1] === code); }
function keyHeld(act) { const b = keyBinds(act); return !!((b[0] && Input.keys[b[0]]) || (b[1] && Input.keys[b[1]])); }
/* the desktop trigger: the FIRE key/button, or a controller's (Pad is systems/controls.js) */
function fireHeld() { return keyHeld("fire") || (typeof Pad !== "undefined" && Pad.fire); }

/* A bound key or mouse button went down: latch its action. Dash / seal taps only
   latch during live play — a key pressed on an overlay must not fire a buffered
   dash the instant the game resumes. R (refine) and Q (surge) ignore auto-repeat
   so one press is one action, not a held key dumping every stack at once. */
function pressBound(code, e) {
  if (keyBound("dash", code)) {
    if (Game.state === "play") {
      /* SPACE switches AUTO DASH off instead of dashing — the one exception
         to the held-key repeat: a deliberate press always means "back to hands" */
      if (typeof Meta !== "undefined" && Meta.autoDash && !(e && e.repeat)) {
        Meta.autoDash = false;
        try { metaSave(); } catch (_) {}
        if (typeof applyAutoDashUI === "function") applyAutoDashUI();
        if (typeof toast === "function") toast("AUTO DASH — OFF");
      } else Input.dashTap = true;
    }
    if (e) e.preventDefault();
  }
  if (keyBound("use", code) && Game.state === "play") Input.useTap = true;
  if (keyBound("recall", code) && Game.state === "play" && !(e && e.repeat)) Input.recallTap = true;
  if (keyBound("surge", code) && Game.state === "play" && !(e && e.repeat)) Input.surgeTap = true;
  if (keyBound("mark1", code) && Game.state === "play" && !(e && e.repeat)) Input.mark1Tap = true;
  if (keyBound("mark2", code) && Game.state === "play" && !(e && e.repeat)) Input.mark2Tap = true;
  if (keyBound("runes", code)) { if (e) e.preventDefault(); toggleRunesHeld(); }
}

/* Escape / P (and a controller's MENU / B — systems/controls.js): close the topmost
   panel, else step back out of the current state. Settings, CONTROLS and the layout
   editor are classList overlays, not states — close them first or this would silently
   toggle pause→play underneath the panel. Topmost first: the editor (z40) and CONTROLS
   (z25) both stack ON TOP of a still-open settings (z20). */
function uiBack() {
  /* overlays first, TOPMOST first: the editor (z40), chat (z34), transfer (z30),
     CONTROLS (z25), then the z20 panels. Closing settings while a transfer sits
     above it would silently strip the wrong screen. */
  if ($("ctrlEdit").classList.contains("on")) { closeCtrlEdit(true); return; }
  if ($("pvpPanel") && $("pvpPanel").classList.contains("on") && typeof PvpPanel !== "undefined") { PvpPanel.close(); return; }
  if ($("chat") && $("chat").classList.contains("on")) { if (typeof Coop !== "undefined" && Coop.chatClose) Coop.chatClose(); return; }
  if ($("transfer") && $("transfer").classList.contains("on")) { ProgressTransfer.close(); return; }
  if ($("controls").classList.contains("on")) { closeControls(); return; }
  if ($("settings").classList.contains("on")) { closeSettings(); return; }
  if ($("descentChoice").classList.contains("on")) { closeDescentChoice(); return; }
  if ($("modeChoice").classList.contains("on")) { closeModeChoice(); return; }
  if ($("challengeChoice") && $("challengeChoice").classList.contains("on")) { closeChallengeChoice(); return; }
  /* then step the state machine back one screen. These are the same actions the
     Escape key takes in its early-return branches, so the hardware back button
     (systems/native.js) and a controller's B behave identically. */
  if (Game.state === "tutorial") { tutorialSkip(); return; }
  if (Game.state === "cutscene") { endCutscene(); return; }
  if (Game.state === "vaultcut") { endVaultCutscene(); return; }
  if (Game.state === "blackjack") { closeBlackjack(); return; }
  if (Game.state === "glossary") { closeGlossary(); return; }
  if (Game.state === "leaderboard") { closeLeaderboard(); return; }
  /* THE SOULBROKER's table: Escape walks away from it */
  if (Game.broker && typeof brokerLeave === "function") { brokerLeave(); return; }
  if (Game.state === "shop") { if (typeof brokerLeave === "function") brokerLeave(); return; }
  if (Game.state === "play" || Game.state === "pause") togglePause();
  else if (Game.state === "held") toggleRunesHeld();
  else if (Game.state === "vault") closeVault();
  else if (Game.state === "lobby") Lobby.close();
  /* the revive is bought and paid for; Escape here means "I'm ready", not "cancel".
     Deliberately NOT bound to Space — a mashed dash key must not skip the breath. */
  else if (Game.state === "resume") resumeRun();
  else if (Game.state === "continue") declineContinue();
}

window.addEventListener("keydown", e => {
  /* a CONTROLS rebind waiting for its key takes this one whole (systems/controls.js) */
  if (typeof bindCaptureKey === "function" && bindCaptureKey(e)) return;
  Input.keys[e.code] = true;
  if (Game.state === "tutorial") { e.preventDefault(); if (e.code === "Escape") tutorialSkip(); else tutorialAdvance(); return; }
  if (Game.state === "cutscene") { e.preventDefault(); if (e.code === "Escape") endCutscene(); else cutsceneTap(); return; }
  if (Game.state === "vaultcut") { e.preventDefault(); if (e.code === "Escape") endVaultCutscene(); else vaultCutsceneTap(); return; }
  if (Game.state === "blackjack") { if (!$("settings").classList.contains("on")) bjKey(e); return; }
  /* letters typed into a text field (the co-op join code) are text, not actions */
  const typing = e.target && e.target.tagName === "INPUT" && e.target.type !== "range";
  if (!typing) pressBound(e.code, e);
  /* T opens party chat mid-descent — never while another modal (settings, controls,
     transfer…) is up, and never while typing into a field. */
  if (e.code === "KeyT" && !typing && ["play", "pause"].includes(Game.state) &&
      typeof Coop !== "undefined" && typeof Coop.chatToggle === "function" &&
      !$("settings").classList.contains("on") && !$("controls").classList.contains("on") &&
      !$("ctrlEdit").classList.contains("on") && !$("transfer").classList.contains("on") &&
      !$("descentChoice").classList.contains("on") && !$("modeChoice").classList.contains("on")) {
    Coop.chatToggle(); e.preventDefault();
  }
  if (e.code === "Escape" || (e.code === "KeyP" && !typing)) uiBack();
});
window.addEventListener("keyup", e => Input.keys[e.code] = false);
/* focus loss eats keyup events — release everything or keys stick after alt-tab */
window.addEventListener("blur", () => {
  Input.keys = {}; Input.mouseDown = false;
  Input.moveX = Input.moveY = 0; Input.aiming = false; Input.touchDashHeld = false;
});
document.addEventListener("visibilitychange", () => {
  /* Parking/unparking the audio hardware lives here, regardless of state — a menu
     or cutscene left in the background must not keep the context running either.
     The PAUSE decision is owned by Settings → SYSTEM → PAUSE WHEN UNFOCUSED
     (ui/overlays.js), so with it off a backgrounded tab keeps its run live. */
  if (document.hidden) AudioFX.suspend(); else AudioFX.resume();
});
cv.addEventListener("mousemove", e => { Input.mouseX = e.clientX; Input.mouseY = e.clientY; });
cv.addEventListener("mousedown", e => {
  if (Game.state === "tutorial") { tutorialAdvance(); return; }
  if (Game.state === "cutscene") { cutsceneTap(); return; }
  if (Game.state === "vaultcut") { vaultCutsceneTap(); return; }
  /* mouse buttons are bindable like keys: FIRE defaults to "Mouse0" (see KEY_DEFAULTS) */
  Input.keys["Mouse" + e.button] = true;
  pressBound("Mouse" + e.button, null);
  if (e.button === 0) {
    Input.mouseDown = true;
    if (Game.state === "menu" && MENU_BG.hr > 0) {
      const mx = e.clientX, my = e.clientY;
      if (Math.hypot(mx - MENU_BG.hx, my - MENU_BG.hy) <= MENU_BG.hr * 1.3) {
        const cols = ["#9d6bff", "#ffd23d", "#fff", "#c9b8ff", "#ff4d5e"];
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * TAU + rnd(0, 0.22);
          const spd = rnd(280, 500);
          const life = rnd(0.7, 1.3);
          MENU_BG.shots.push({ x: MENU_BG.hx, y: MENU_BG.hy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, col: pick(cols), life, maxLife: life });
        }
        AudioFX.shoot();
      }
    }
  }
  AudioFX.unlock();
});
window.addEventListener("mouseup", e => {
  Input.keys["Mouse" + e.button] = false;
  if (e.button === 0) Input.mouseDown = false;
});
cv.addEventListener("contextmenu", e => e.preventDefault());
/* touchscreen: a tap on the arena is the Reanimator's thrall mark (cursor mode
   sends the pack there). Sticks and HUD buttons sit above the canvas, so their
   touches never land here. */
cv.addEventListener("touchstart", e => {
  if (Game.state !== "play") return;
  const t = e.changedTouches[0];
  if (!t) return;
  Input.tapWX = t.clientX / ZOOM + Game.cam.x;
  Input.tapWY = t.clientY / ZOOM + Game.cam.y;
}, { passive: true });

function makeStick(el, onMove, onEnd) {
  const base = el.querySelector(".base"), nub = el.querySelector(".nub");
  let id = null, ox = 0, oy = 0;
  const R = 52;
  el.addEventListener("touchstart", e => {
    document.body.classList.add("touch"); Input.touchMode = true; AudioFX.unlock();
    /* First finger down owns this stick until it lifts. Without this, a second
       touch anywhere in the stick's area re-binds `id` to itself and orphans the
       thumb already steering: its touchmove no longer matches, and when the new
       finger lifts, `end` zeroes movement while the original thumb is still held.
       In the default aim mode stickL is the whole bottom half of the screen, so a
       resting palm or a stray tap would freeze the player mid-fight.
       preventDefault still runs for the ignored touch — the stick has no
       touch-action:none of its own, so the browser must not act on it either. */
    if (id !== null) { e.preventDefault(); return; }
    const t = e.changedTouches[0];
    id = t.identifier; ox = t.clientX; oy = t.clientY;
    base.style.left = (ox - 48 - el.offsetLeft) + "px"; base.style.top = (oy - 48 - el.offsetTop) + "px";
    nub.style.left = (ox - 22 - el.offsetLeft) + "px"; nub.style.top = (oy - 22 - el.offsetTop) + "px";
    base.style.opacity = nub.style.opacity = 1;
    e.preventDefault();
  }, { passive: false });
  el.addEventListener("touchmove", e => {
    for (const t of e.changedTouches) {
      if (t.identifier !== id) continue;
      let dx = t.clientX - ox, dy = t.clientY - oy;
      const m = Math.hypot(dx, dy);
      if (m > R) { dx = dx / m * R; dy = dy / m * R; }
      nub.style.left = (ox + dx - 22 - el.offsetLeft) + "px";
      nub.style.top = (oy + dy - 22 - el.offsetTop) + "px";
      onMove(dx / R, dy / R);
    }
    e.preventDefault();
  }, { passive: false });
  const end = e => {
    for (const t of e.changedTouches) {
      if (t.identifier !== id) continue;
      id = null; base.style.opacity = nub.style.opacity = 0; onEnd();
    }
  };
  el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
}
makeStick($("stickL"),
  (x, y) => { Input.moveX = x; Input.moveY = y; },
  () => { Input.moveX = 0; Input.moveY = 0; });
makeStick($("stickR"),
  (x, y) => { const m = Math.hypot(x, y); Input.aiming = m > 0.25; Input.aimX = x; Input.aimY = y; },
  () => { Input.aiming = false; });
/* ---------- action buttons: dash + seal ----------
   Single-tap fires the action. While the layout editor is open (CtrlEditing) the
   touch is a drag, so the tap is suppressed. */
let CtrlEditing = false;
$("btnDash").addEventListener("touchstart", e => { if (CtrlEditing) return; if (Game.state === "play") Input.dashTap = true; Input.touchDashHeld = true; e.preventDefault(); }, { passive: false });
$("btnDash").addEventListener("touchend", () => { Input.touchDashHeld = false; });
$("btnDash").addEventListener("touchcancel", () => { Input.touchDashHeld = false; });
$("btnUse").addEventListener("touchstart", e => { if (CtrlEditing) return; if (Game.state === "play") Input.useTap = true; e.preventDefault(); });

/* ---------- repositionable controls (BUTTONS scheme) ----------
   Button positions persist as viewport fractions (Meta.btnLayout) so they survive
   resolution / orientation changes. null = stock CSS layout (backward compatible). */
let CTRL_BW = 54, CTRL_BH = 54;   // .tbtn size (updated by applyButtonSize)
function placeBtn(el, fx, fy) {
  const px = clamp(fx * window.innerWidth, 0, window.innerWidth - CTRL_BW);
  const py = clamp(fy * window.innerHeight, 0, window.innerHeight - CTRL_BH);
  el.style.position = "fixed";
  el.style.left = px + "px"; el.style.top = py + "px";
  el.style.right = "auto"; el.style.bottom = "auto";
}
function applyControlLayout() {
  const L = Meta.btnLayout, dash = $("btnDash"), use = $("btnUse");
  if (!dash || !use) return;
  document.body.classList.toggle("customCtrl", !!L);
  if (!L) {                                   // stock: clear inline styles, flex layout resumes
    for (const el of [dash, use]) el.style.position = el.style.left = el.style.top = el.style.right = el.style.bottom = "";
    return;
  }
  placeBtn(dash, L.dash.x, L.dash.y);
  placeBtn(use, L.seal.x, L.seal.y);
}
function defaultButtonRects() {                // current on-screen rects → fractions (RESET / first drag)
  const r1 = $("btnDash").getBoundingClientRect(), r2 = $("btnUse").getBoundingClientRect();
  return { dash: { x: r1.left / window.innerWidth, y: r1.top / window.innerHeight },
           seal: { x: r2.left / window.innerWidth, y: r2.top / window.innerHeight } };
}
/* on-screen button size (small/medium/large). Drives the .tbtn CSS var and the
   clamp bounds so a resized button can't be dragged/left off-screen. */
const BTN_SIZES = { small: 54, medium: 68, large: 82 };
function applyButtonSize() {
  const px = BTN_SIZES[Meta.btnSize] || BTN_SIZES.medium;
  CTRL_BW = CTRL_BH = px;
  document.documentElement.style.setProperty("--tbtn", px + "px");
  applyControlLayout();                        // re-clamp any stored custom fractions to the new size
}
/* drag-to-move handlers for the layout editor (touch + mouse), bound once. */
function bindBtnDrag(el, key) {
  let id = null, gdx = 0, gdy = 0;
  const startAt = (cx, cy) => { const r = el.getBoundingClientRect(); gdx = cx - r.left; gdy = cy - r.top; };
  const moveTo = (cx, cy) => {
    const px = clamp(cx - gdx, 0, window.innerWidth - CTRL_BW);
    const py = clamp(cy - gdy, 0, window.innerHeight - CTRL_BH);
    el.style.position = "fixed"; el.style.left = px + "px"; el.style.top = py + "px";
    el.style.right = "auto"; el.style.bottom = "auto";
    if (Meta.btnLayout) Meta.btnLayout[key] = { x: px / window.innerWidth, y: py / window.innerHeight };
  };
  el.addEventListener("touchstart", e => {
    if (!CtrlEditing) return;
    const t = e.changedTouches[0]; id = t.identifier; startAt(t.clientX, t.clientY); e.preventDefault();
  }, { passive: false });
  el.addEventListener("touchmove", e => {
    if (!CtrlEditing) return;
    for (const t of e.changedTouches) { if (t.identifier !== id) continue; moveTo(t.clientX, t.clientY); }
    e.preventDefault();
  }, { passive: false });
  const tend = e => { for (const t of e.changedTouches) if (t.identifier === id) id = null; };
  el.addEventListener("touchend", tend); el.addEventListener("touchcancel", tend);
  el.addEventListener("mousedown", e => {                // desktop testing
    if (!CtrlEditing) return;
    startAt(e.clientX, e.clientY);
    const mm = ev => moveTo(ev.clientX, ev.clientY);
    const mu = () => { window.removeEventListener("mousemove", mm); window.removeEventListener("mouseup", mu); };
    window.addEventListener("mousemove", mm); window.addEventListener("mouseup", mu); e.preventDefault();
  });
}
bindBtnDrag($("btnDash"), "dash");
bindBtnDrag($("btnUse"), "seal");

/* ---------- tap-anywhere gestures (GESTURES scheme) ----------
   A window-level recognizer that runs alongside the sticks. A stationary, short
   touch is a tap; movement > MOVE_TOL is a drag (stick use) and ignored. A single
   tap fires the "tap" action after DOUBLE_MS (so a double-tap can pre-empt it); a
   second tap inside the window fires the "double" action instead. */
const GEST = { DOUBLE_MS: 280, TAP_MAX_MS: 250, MOVE_TOL: 16 };
let GestActive = false;
const gestTouches = {};                        // identifier → {t, x, y, moved}
let gestPendingTimer = null, gestLastTapT = 0;
/* Guarded like every other tap source (Space/KeyE above, btnDash/btnUse below):
   a latch set outside live play is never cleared, because update() returns before
   its clears. The single-tap path reaches here from a 280ms timer, so the state
   can easily have left "play" in between — the tap killed the boss, the player
   died, or an ad fired visibilitychange → togglePause. Without this, the buffered
   action fires on the first frame after play resumes: an unrequested spawnBoss()
   or a burnt dash, from a tap the player made a state ago. */
function gestFire(act) {
  if (Game.state !== "play") return;
  if (act === "dash") Input.dashTap = true; else if (act === "seal") Input.useTap = true;
}
function gestMap() { return Meta.gestureSwap ? { tap: "dash", dbl: "seal" } : { tap: "seal", dbl: "dash" }; }
function gestEligible(e) {
  return GestActive && Game.state === "play" && Input.touchMode &&
    !(e.target && e.target.closest && e.target.closest("#hud button, .overlay"));
}
window.addEventListener("touchstart", e => {
  if (!gestEligible(e)) return;
  for (const t of e.changedTouches)
    gestTouches[t.identifier] = { t: performance.now(), x: t.clientX, y: t.clientY, moved: false };
}, { passive: true });
window.addEventListener("touchmove", e => {
  for (const t of e.changedTouches) {
    const g = gestTouches[t.identifier];
    if (g && Math.hypot(t.clientX - g.x, t.clientY - g.y) > GEST.MOVE_TOL) g.moved = true;
  }
}, { passive: true });
function gestEnd(e) {
  for (const t of e.changedTouches) {
    const g = gestTouches[t.identifier];
    if (!g) continue;
    delete gestTouches[t.identifier];
    if (g.moved) continue;                                 // drag → not a tap
    if (performance.now() - g.t > GEST.TAP_MAX_MS) continue; // long hold → not a tap
    const map = gestMap(), now = performance.now();
    if (now - gestLastTapT < GEST.DOUBLE_MS) {             // second tap → double action
      if (gestPendingTimer) { clearTimeout(gestPendingTimer); gestPendingTimer = null; }
      gestLastTapT = 0;
      gestFire(map.dbl);
    } else {                                               // first tap → defer the single action
      gestLastTapT = now;
      gestPendingTimer = setTimeout(() => { gestFire(map.tap); gestPendingTimer = null; }, GEST.DOUBLE_MS);
    }
  }
}
window.addEventListener("touchend", gestEnd, { passive: true });
window.addEventListener("touchcancel", e => { for (const t of e.changedTouches) delete gestTouches[t.identifier]; }, { passive: true });

/* ---------- apply the chosen control scheme (called on boot + when toggled) ---------- */
function applyCtrlScheme() {
  const gestures = Meta.ctrlScheme === "gestures";
  document.body.classList.toggle("tapgest", gestures);
  GestActive = gestures;
  if (!gestures) applyControlLayout();
}

window.addEventListener("orientationchange", () => setTimeout(applyControlLayout, 60));
/* ---------- device mode ----------
   PC_MODE decides whether the game is allowed to run with keyboard + mouse.

     • false (default) → ALWAYS mobile / touch mode. On-screen sticks and
                         touch buttons are shown and the game uses touch
                         controls. This is what ships to Google Play / iOS.
     • true            → auto-detect: keyboard + mouse on desktop, touch on
                         phones & tablets (the original behaviour).

   We default to mobile because modern iPads report a *desktop* Safari
   user-agent, so the auto-detect below leaves them stuck in PC mode with no
   on-screen controls. Flip PC_MODE to true to play with a real keyboard +
   mouse again (e.g. for desktop / itch.io builds).

   For a desktop TEST session without changing what ships, add ?pc to the
   address (e.g. http://localhost:3000/?pc): same auto-detect as PC_MODE = true.
   The Android app never has a query string, so it is unaffected. */
const PC_MODE = true; //probably better to leave this true and rely on the auto-detect, but you can force it to false for testing mobile controls on desktop
const PC_TEST = /[?&]pc(?:[=&]|$)/.test(location.search);

if (!(PC_MODE || PC_TEST) || 
    (navigator.maxTouchPoints > 0 && /Mobi|Android|iPad|iPhone/i.test(navigator.userAgent))) {
  document.body.classList.add("touch"); Input.touchMode = true;
}
