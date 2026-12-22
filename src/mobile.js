// Phone controls (landscape): left thumb walks (a stick that appears where it lands), the right thumb looks round, a tap uses
// whatever is under the finger, and big buttons do the rest. Only the buttons that do something right now are there.
// Plain DOM on top of the canvas; the game never waits for it. A tap never fires the revolver: that has its own button.
import { icon, FACE } from './icons.js';
const CSS = `
#touch { --a: rgba(18,17,12,0.5); position: fixed; inset: 0; z-index: 5; pointer-events: none; display: none; font: 800 13px/1 ${FACE}; color: #f2ead2; --r: calc(18px + env(safe-area-inset-right)); --b: max(16px, env(safe-area-inset-bottom)); }
#touch.on { display: block; }
#touch, #touch * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: none; }
#touch .b { position: absolute; pointer-events: auto; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 2px; box-sizing: border-box; text-align: center; letter-spacing: 0.5px; border-radius: 50%; background: var(--a); box-shadow: inset 0 0 0 2px rgba(236,222,180,0.42), 0 0 0 1px rgba(0,0,0,0.35); text-shadow: 0 1px 2px #000; }
#touch .b.show { display: flex; } #touch .b svg { width: 27px; height: 27px; display: block; filter: drop-shadow(0 1px 1px rgba(0,0,0,0.8)); }
#touch .b.down { background: rgba(120,112,80,0.75); transform: scale(0.93); }
#touch .red { background: radial-gradient(circle at 42% 34%, rgba(214,66,44,0.92), rgba(132,26,16,0.88) 75%); box-shadow: inset 0 0 0 2.5px rgba(255,190,150,0.6), 0 0 0 4px rgba(20,14,10,0.45); color: #fff1dc; font-size: 16px; } #touch .red svg { width: 38px; height: 38px; }
#touch .red.down { background: #e2492f; }
#touch .amber { box-shadow: inset 0 0 0 2.5px #f0ae48; color: #ffd998; background: rgba(70,46,12,0.62); }
#touch .pulse { animation: tpulse 0.5s steps(2) infinite; } @keyframes tpulse { 50% { box-shadow: inset 0 0 0 5px #ffd28a, 0 0 22px 6px rgba(255,120,50,0.8); } }
#touch .bar { width: 34px; height: 5px; border-radius: 3px; overflow: hidden; background: rgba(0,0,0,0.7); } #touch .bar i { display: block; height: 100%; background: #7fd05a; }
#touch #t-light, #touch #t-load, #touch #t-push { font-size: 11.5px; letter-spacing: 0; }
/* round the right thumb: CLOSE in the corner, the gun beside it, the rest in an arc above */
#touch #t-close { right: var(--r); bottom: var(--b); width: 100px; height: 100px; }
#touch #t-fire { right: calc(var(--r) + 114px); bottom: var(--b); width: 78px; height: 78px; font-size: 15px; } #touch #t-fire svg { width: 34px; height: 34px; }
#touch #t-light { right: calc(var(--r) + 4px); bottom: calc(var(--b) + 112px); width: 64px; height: 64px; }
#touch #t-load { right: calc(var(--r) + 82px); bottom: calc(var(--b) + 102px); width: 64px; height: 64px; }
#touch #t-push { right: calc(var(--r) + 158px); bottom: calc(var(--b) + 90px); width: 64px; height: 64px; }
#touch #t-take { right: calc(var(--r) + 84px); bottom: calc(var(--b) + 172px); width: 74px; height: 64px; border-radius: 20px; }
#touch #t-grab { right: calc(var(--r) + 170px); bottom: calc(var(--b) + 164px); width: 164px; height: 58px; border-radius: 29px; flex-direction: row; gap: 9px; font-size: 15px; line-height: 1.1; }
#touch #t-pause { left: calc(14px + env(safe-area-inset-left)); top: max(12px, env(safe-area-inset-top)); width: 44px; height: 44px; opacity: 0.8; } #touch #t-pause svg { width: 22px; height: 22px; }
#touch #t-dot { position: absolute; left: 50%; top: 50%; width: 5px; height: 5px; margin: -2px; border-radius: 50%; background: rgba(250,236,200,0.85); box-shadow: 0 0 0 1.5px rgba(0,0,0,0.5); display: none; } #touch #t-dot.show { display: block; }
#touch #t-mult { position: absolute; left: calc(70px + env(safe-area-inset-left)); top: max(17px, env(safe-area-inset-top)); padding: 5px 11px; border-radius: 17px; background: rgba(18,12,6,0.66); font-size: 24px; color: #ff9a4a; text-shadow: 0 0 9px rgba(255,120,40,0.8); display: none; } #touch #t-mult.show { display: block; }
#touch .stick { position: absolute; width: 108px; height: 108px; margin: -54px; box-sizing: border-box; border: 2px solid rgba(236,222,180,0.4); background: radial-gradient(circle, rgba(18,17,12,0.12), rgba(18,17,12,0.42)); border-radius: 50%; }
#touch .stick i { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, rgba(240,230,200,0.8), rgba(150,140,110,0.65)); }
#touch .stick.idle { opacity: 0.4; }
#turn { position: fixed; inset: 0; z-index: 9; background: #0e0c09; color: #f4ecd6; display: none; flex-direction: column; align-items: center; justify-content: center; font: 800 25px/1.2 ${FACE}; letter-spacing: 1.5px; text-align: center; }
#turn i { width: 54px; height: 92px; border: 4px solid #d8a748; border-radius: 10px; margin-bottom: 28px; animation: tturn 2s ease-in-out infinite; } @keyframes tturn { 60%, 100% { transform: rotate(-90deg); } }
@media (max-height: 340px) { #touch #t-close { width: 86px; height: 86px; } #touch #t-fire { right: calc(var(--r) + 98px); width: 70px; height: 70px; } #touch #t-light { bottom: calc(var(--b) + 96px); } #touch #t-load { right: calc(var(--r) + 74px); bottom: calc(var(--b) + 88px); } #touch #t-push { right: calc(var(--r) + 146px); bottom: calc(var(--b) + 78px); } #touch #t-light, #touch #t-load, #touch #t-push { width: 58px; height: 58px; } #touch #t-take { bottom: calc(var(--b) + 150px); height: 56px; } #touch #t-grab { right: calc(var(--r) + 160px); bottom: calc(var(--b) + 146px); height: 50px; } }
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
  const key = (id, ic, text, cls = '') => { const e = el('div', id, 'b ' + cls, icon(ic)); e.name = el('span', '', '', text, e); return e; };
  const B = { close: key('t-close', 'close', 'CLOSE', 'red'), fire: key('t-fire', 'aim', 'FIRE'), load: key('t-load', 'drum', 'OPEN'), light: key('t-light', 'torch', 'LIGHT'),
    push: key('t-push', 'hand', 'PUSH'), take: key('t-take', 'take', 'TAKE'), grab: key('t-grab', 'drag', 'HOLD: DRAG<br>THE BODY', 'amber'), pause: key('t-pause', 'pause', '') };
  const bar = el('span', '', 'bar', '<i></i>', B.light).firstChild; B.pause.name.remove();
  const mult = el('div', 't-mult'); let es = null;
  const dot = document.getElementById('t-dot');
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
      if (es !== s.es) { es = s.es; B.fire.name.textContent = T('FIRE', 'TIRAR'); B.push.name.textContent = T('PUSH', 'EMPUJA'); B.light.name.textContent = T('LIGHT', 'LUZ'); turn.lastChild.nodeValue = T('SIDEWAYS', 'DE LADO'); turn.childNodes[1].nodeValue = T('TURN YOUR PHONE', 'PON TU CEL'); }
      if (s.take) { B.take.name.innerHTML = { take: T('TAKE', 'QUITAR'), give: T('GIVE<br>BACK', 'DEVOLVER'), wear: T('WEAR IT', 'PONER-<br>MELA'), hat: T('HAT OFF', 'QUITAR-<br>MELA'), drop: T('THROW', 'AVENTAR') }[s.take]; B.take.classList.toggle('amber', s.take === 'give'); }
      B.close.name.innerHTML = s.jam ? T('HOLD!', '¡NO<br>SUELTES!') : T('CLOSE', 'CERRAR'); B.close.classList.toggle('pulse', !!s.jam); B.load.name.textContent = s.open ? T('SHUT', 'LISTA') : T('LOAD', 'CARGAR'); B.load.classList.toggle('amber', !!s.open);
      B.grab.name.innerHTML = s.held ? T('LOOK AT THE<br>DOORS, LET GO', 'MIRA A LA PUERTA<br>Y SUELTA') : T('HOLD: DRAG<br>THE BODY', 'DEJA APRETADO:<br>ARRASTRAR');
      B.light.classList.toggle('amber', !!s.lit); bar.style.width = Math.round(s.charge * 100) + '%'; bar.style.background = s.charge > 0.5 ? '#7fd05a' : s.charge > 0.25 ? '#f0a02c' : '#ff3a1c';
    },
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (playing) m.awake(); } else drop(); });
  return m;
}
