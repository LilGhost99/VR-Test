// Phone controls (landscape): left thumb walks (a stick that appears where it lands), the right thumb looks round, a tap uses
// whatever is under the finger, and big buttons do the rest. Only the buttons that do something right now are there.
// Plain DOM on top of the canvas; the game never waits for it. A tap never fires the revolver: that has its own button.
const CSS = `
#touch { position: fixed; inset: 0; z-index: 5; pointer-events: none; display: none; font: bold 13px "Courier New", monospace; color: #d8d2b8; }
#touch.on { display: block; }
#touch, #touch * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: none; }
#touch .b { position: absolute; pointer-events: auto; display: none; align-items: center; justify-content: center; box-sizing: border-box; text-align: center; line-height: 1.05; letter-spacing: 1px;
  background: rgba(38,42,32,0.62); border: 3px solid rgba(122,127,116,0.75); box-shadow: inset 3px 3px 0 rgba(255,255,255,0.08), inset -3px -3px 0 rgba(0,0,0,0.35); }
#touch .b.show { display: flex; }
#touch .b.down { background: rgba(98,104,82,0.85); transform: translateY(2px); }
#touch .red { background: rgba(110,26,18,0.72); border-color: rgba(196,74,52,0.9); color: #ffe9d0; font-size: 18px; }
#touch .red.down { background: rgba(176,40,26,0.95); }
#touch .amber { border-color: #e8a23a; color: #ffd28a; }
#touch .pulse { animation: tpulse 0.5s steps(2) infinite; }
@keyframes tpulse { 50% { border-color: #ffd28a; background: rgba(190,60,30,0.95); } }
#touch .bar { position: absolute; left: 5px; right: 5px; bottom: 5px; height: 5px; background: rgba(0,0,0,0.6); } #touch .bar i { display: block; height: 100%; background: #7fd05a; }
#touch #t-close { right: calc(16px + env(safe-area-inset-right)); bottom: calc(14px + env(safe-area-inset-bottom)); width: 104px; height: 76px; }
#touch #t-fire { right: calc(136px + env(safe-area-inset-right)); bottom: calc(14px + env(safe-area-inset-bottom)); width: 76px; height: 76px; font-size: 16px; }
#touch #t-light { right: calc(16px + env(safe-area-inset-right)); bottom: calc(102px + env(safe-area-inset-bottom)); width: 72px; height: 54px; }
#touch #t-load { right: calc(100px + env(safe-area-inset-right)); bottom: calc(102px + env(safe-area-inset-bottom)); width: 72px; height: 54px; }
#touch #t-push { right: calc(184px + env(safe-area-inset-right)); bottom: calc(102px + env(safe-area-inset-bottom)); width: 72px; height: 54px; }
#touch #t-take { right: calc(184px + env(safe-area-inset-right)); bottom: calc(168px + env(safe-area-inset-bottom)); width: 88px; height: 54px; }
#touch #t-grab { right: calc(16px + env(safe-area-inset-right)); bottom: calc(168px + env(safe-area-inset-bottom)); width: 156px; height: 58px; font-size: 15px; }
#touch #t-pause { left: calc(12px + env(safe-area-inset-left)); top: 10px; width: 46px; height: 42px; font-size: 16px; opacity: 0.75; }
#touch #t-dot { position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2px; background: rgba(240,226,190,0.75); box-shadow: 0 0 0 1px rgba(0,0,0,0.5); display: none; } #touch #t-dot.show { display: block; }
#touch #t-mult { position: absolute; left: calc(72px + env(safe-area-inset-left)); top: 14px; font-size: 26px; color: #ff8a4a; text-shadow: 2px 2px 0 #000; display: none; } #touch #t-mult.show { display: block; }
#touch .stick { position: absolute; width: 104px; height: 104px; margin: -52px; border: 3px solid rgba(122,127,116,0.55); background: rgba(20,22,15,0.28); border-radius: 50%; }
#touch .stick i { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; margin: -22px; border-radius: 50%; background: rgba(160,164,146,0.6); }
#touch .stick.idle { opacity: 0.45; }
#turn { position: fixed; inset: 0; z-index: 9; background: #0b0c08; color: #d8d2b8; display: none; flex-direction: column; align-items: center; justify-content: center; font: bold 20px "Courier New", monospace; text-align: center; }
#turn i { width: 54px; height: 92px; border: 5px solid #c21b1b; margin-bottom: 26px; animation: tturn 2s steps(6) infinite; } @keyframes tturn { 60%, 100% { transform: rotate(-90deg); } }
@media (max-height: 340px) { #touch #t-close, #touch #t-fire { height: 62px; } #touch #t-light, #touch #t-load, #touch #t-push { bottom: calc(84px + env(safe-area-inset-bottom)); height: 46px; } #touch #t-grab, #touch #t-take { bottom: calc(138px + env(safe-area-inset-bottom)); height: 48px; } }
`;
const R = 46, TAP = 11; // px: throw of the stick; how far a finger may wander and still be a tap

/**
 * look(dx, dy) px, tap(x, y) px, act = { close, fire, load, light, push, take, grab(down), pause }, turned(portrait: bool)
 * Returns { move: {x, y}, hold, playing(bool), update(state) }.
 */
export function createMobile({ canvas, look, tap, act, turned }) {
  const el = (tag, id, cls = '', html = '', parent = root) => { const e = document.createElement(tag); if (id) e.id = id; e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'touch'; document.body.appendChild(root);
  const turn = el('div', 'turn', '', '<i></i>TURN YOUR PHONE<br>SIDEWAYS', document.body); turn.addEventListener('click', () => m.full()); // (Android turns by itself)
  const stick = el('div', '', 'stick idle', '<i></i>'), knob = stick.firstChild; el('div', 't-dot');
  let deadK = 0;
  const B = { close: el('div', 't-close', 'b red', 'CLOSE'), fire: el('div', 't-fire', 'b', 'FIRE'), load: el('div', 't-load', 'b', 'OPEN<br>GUN'), light: el('div', 't-light', 'b', 'LIGHT<span class="bar"><i></i></span>'),
    push: el('div', 't-push', 'b', 'PUSH'), take: el('div', 't-take', 'b', 'TAKE'), grab: el('div', 't-grab', 'b amber', 'HOLD: DRAG<br>THE BODY'), pause: el('div', 't-pause', 'b', 'II') };
  const mult = el('div', 't-mult'); let es = null;
  const dot = document.getElementById('t-dot'), bar = B.light.querySelector('i');
  const m = { move: { x: 0, y: 0 }, hold: false }, fingers = new Map();
  let walking = null, playing = false, menuUp = true, portrait = false;

  const home = () => { stick.style.left = 'calc(' + 84 + 'px + env(safe-area-inset-left))'; stick.style.top = 'calc(100% - 84px)'; stick.classList.add('idle'); knob.style.transform = ''; m.move.x = m.move.y = 0; walking = null; };
  home();
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; stop(e);
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, t: performance.now(), walk: false }; fingers.set(e.pointerId, f);
    if (!menuUp && walking == null && e.clientX < innerWidth * 0.42) { f.walk = true; walking = e.pointerId; }
  });
  function moveOf(e) {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    const was = f.far; f.far = Math.max(f.far, Math.hypot(f.x - f.x0, f.y - f.y0));
    if (f.walk) {
      if (f.far < TAP) return;
      if (was < TAP) { stick.classList.remove('idle'); stick.style.left = f.x0 + 'px'; stick.style.top = f.y0 + 'px'; }
      let x = f.x - f.x0, y = f.y - f.y0; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
      knob.style.transform = `translate(${x}px,${y}px)`; m.move.x = x / R; m.move.y = y / R;
    } else if (!menuUp || m.free) look(dx, dy);
  }
  function endOf(e, cancelled) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
    if (walking === e.pointerId) home();
    if (f.btn) { f.btn.classList.remove('down'); if (f.up) f.up(); return; }
    if (!cancelled && f.far < TAP && performance.now() - f.t < 600) tap(e.clientX, e.clientY);
  }
  addEventListener('pointermove', moveOf); addEventListener('pointerup', (e) => endOf(e, false)); addEventListener('pointercancel', (e) => endOf(e, true));

  /** down at once (no waiting for the finger to lift); a finger that stays down on a button still looks round. */
  function button(b, down, up) {
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; stop(e); e.stopPropagation(); try { b.releasePointerCapture(e.pointerId); } catch (x) { /* never captured */ }
      b.classList.add('down'); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 99, t: 0, btn: b, up }); down(); });
  }
  button(B.close, () => { m.hold = true; act.close(); }, () => { m.hold = false; });
  button(B.fire, act.fire); button(B.load, act.load); button(B.light, act.light); button(B.push, act.push); button(B.take, act.take); button(B.pause, act.pause);
  button(B.grab, () => act.grab(true), () => act.grab(false));
  // no zooming, scrolling, long-press menus or double-tap zoom while playing
  for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (playing && !(e.target && e.target.closest && e.target.closest('#pm'))) stop(e); }, { passive: false });

  function drop() { for (const f of fingers.values()) if (f.btn) { f.btn.classList.remove('down'); if (f.up) f.up(); } fingers.clear(); m.hold = false; home(); }
  function check() { const p = playing && innerHeight > innerWidth; if (p === portrait) return; portrait = p; turn.style.display = p ? 'flex' : 'none'; drop(); turned(p); }
  addEventListener('resize', check); addEventListener('blur', drop);

  let last = '';
  const show = (b, on) => b.classList.toggle('show', !!on);
  let lock = null;
  Object.assign(m, {
    /** From the tap that starts the game: whole screen and sideways where the phone allows it (Android; an iPhone only from its Home Screen). */
    async start() {
      m.open(); m.full();
    },
    /** The buttons are there and the phone has to be sideways. */
    open() { playing = true; root.classList.add('on'); check(); },
    /** Needs a tap. */
    async full() {
      try { const d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) await d.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* not allowed */ }
      try { await screen.orientation.lock('landscape'); } catch (e) { /* iOS: the picture asks for it */ }
      m.awake(); check();
    },
    /** 0: CLOSE works .. 1: dead, no light in it. */
    set dead(k) { if (k === deadK) return; deadK = k; B.close.style.filter = k ? `brightness(${1 - k * 0.75}) saturate(${1 - k * 0.8})` : ''; },
    async awake() { try { if (navigator.wakeLock && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch (e) { /* battery saver */ } },
    get portrait() { return portrait; },
    /** Every frame. s: { menu, gun, open, torch, charge, lit, body, held, person, jam } */
    update(s) {
      if (s.menu !== menuUp) { menuUp = s.menu; drop(); }
      const key = [s.menu, s.gun, s.open, s.torch, Math.round(s.charge * 20), s.lit, s.body, s.held, s.person, s.take, s.jam, s.mult, s.es].join(); if (key === last) return; last = key;
      const on = !s.menu; stick.style.display = on ? '' : 'none';
      show(B.close, on); show(B.pause, on); show(B.fire, on && s.gun); show(B.load, on && s.gun); show(B.light, on && s.torch); show(B.push, on && s.person && !s.body); show(B.grab, on && (s.body || s.held)); show(B.take, on && s.take); show(dot, on && s.gun);
      show(mult, on && s.mult > 1); mult.textContent = 'x' + s.mult; const T = (a, b) => (s.es ? b : a);
      if (es !== s.es) { es = s.es; B.fire.textContent = T('FIRE', 'TIRAR'); B.push.textContent = T('PUSH', 'EMPUJA'); B.light.firstChild.nodeValue = T('LIGHT', 'LUZ'); turn.lastChild.nodeValue = T('SIDEWAYS', 'DE LADO'); turn.childNodes[1].nodeValue = T('TURN YOUR PHONE', 'PON TU CEL'); }
      if (s.take) { B.take.innerHTML = { take: T('TAKE', 'QUITAR'), give: T('GIVE<br>BACK', 'DEVOLVER'), wear: T('WEAR IT', 'PONER-<br>MELA'), hat: T('HAT OFF', 'QUITAR-<br>MELA'), drop: T('THROW', 'AVENTAR') }[s.take]; B.take.classList.toggle('amber', s.take === 'give'); }
      B.close.textContent = s.jam ? T('HOLD TO PUSH!', '¡NO SUELTES!') : T('CLOSE', 'CERRAR'); B.close.classList.toggle('pulse', !!s.jam); B.load.innerHTML = s.open ? T('SHUT<br>GUN', 'CERRAR<br>PISTOLA') : T('OPEN<br>GUN', 'ABRIR<br>PISTOLA'); B.load.classList.toggle('amber', !!s.open);
      B.grab.innerHTML = s.held ? T('LOOK AT THE<br>DOORS, LET GO', 'MIRA A LA PUERTA<br>Y SUELTA') : T('HOLD: DRAG<br>THE BODY', 'DEJA APRETADO:<br>ARRASTRAR');
      B.light.classList.toggle('amber', !!s.lit); bar.style.width = Math.round(s.charge * 100) + '%'; bar.style.background = s.charge > 0.5 ? '#7fd05a' : s.charge > 0.25 ? '#f0a02c' : '#ff3a1c';
    },
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (playing) m.awake(); } else drop(); });
  return m;
}
