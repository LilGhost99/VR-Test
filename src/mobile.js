// Phone controls (landscape): left thumb walks (a stick that appears where it lands), the right thumb looks round, a tap uses
// whatever is under the finger, and big buttons do the rest. Only the buttons that do something right now are there.
// Plain DOM on top of the canvas; the game never waits for it. A tap never fires the revolver: that has its own button.
import { TYPE, pushButton, pix } from './paper.js';
const CSS = `
#touch { --r: calc(16px + env(safe-area-inset-right)); --b: max(14px, env(safe-area-inset-bottom)); position: fixed; inset: 0; z-index: 5; pointer-events: none; display: none; font: 700 13px/1 ${TYPE}; color: #f0e6c8; }
#touch.on { display: block; }
#touch, #touch * { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: none; }
#touch canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; pointer-events: none; } #touch .b i.w { position: absolute; inset: 0; overflow: hidden; font-size: 1px; opacity: 0; pointer-events: none; }
#touch .b { position: absolute; pointer-events: auto; display: none; opacity: 0.88; filter: drop-shadow(0 3px 0 rgba(0,0,0,0.45)); } #touch .b.show { display: block; }
#touch .b.down { opacity: 1; transform: translateY(3px); filter: brightness(1.4); }
#touch .amber { opacity: 1; filter: brightness(1.15) drop-shadow(0 0 5px rgba(255,170,60,0.95)); }
#touch .pulse { animation: tpulse 0.5s steps(2) infinite; } @keyframes tpulse { 50% { filter: brightness(1.7) drop-shadow(0 0 10px #ff8a3c); } }
#touch .bar { position: absolute; left: 28%; right: 28%; bottom: 9px; height: 4px; background: #0c0a08; } #touch .bar i { display: block; height: 100%; background: #7fd05a; }
/* round the right thumb: CLOSE in the corner, the gun beside it, the rest in an arc above */
#touch #t-close { right: var(--r); bottom: var(--b); width: 104px; height: 104px; opacity: 0.95; }
#touch #t-go { right: var(--r); bottom: var(--b); width: 92px; height: 92px; }
#touch #t-fire { right: calc(var(--r) + 116px); bottom: var(--b); width: 80px; height: 80px; }
#touch #t-light { right: calc(var(--r) + 2px); bottom: calc(var(--b) + 114px); width: 68px; height: 68px; }
#touch #t-load { right: calc(var(--r) + 82px); bottom: calc(var(--b) + 106px); width: 68px; height: 68px; }
#touch #t-push { right: calc(var(--r) + 162px); bottom: calc(var(--b) + 92px); width: 68px; height: 68px; }
#touch #t-take { right: calc(var(--r) + 80px); bottom: calc(var(--b) + 180px); width: 80px; height: 80px; }
#touch #t-grab { right: calc(var(--r) + 168px); bottom: calc(var(--b) + 168px); width: 176px; height: 60px; }
#touch #t-yes, #touch #t-no { bottom: max(16px, env(safe-area-inset-bottom)); width: 104px; height: 48px; margin: 0; opacity: 0.86; animation: task 0.18s ease-out; } #touch #t-yes { left: calc(50% - 112px); } #touch #t-no { left: calc(50% + 8px); } @keyframes task { from { opacity: 0; transform: translateY(8px); } }
#touch #t-hold { left: 50%; top: 60%; width: 132px; height: 132px; margin: -66px; opacity: 0.94; animation: thold 0.16s steps(3); } @keyframes thold { from { transform: scale(1.7); opacity: 0; } } #touch #t-hold::before { content: ''; position: absolute; inset: -22px; border-radius: 50%; }
#touch #t-hold.show:not(.down) canvas { animation: tpulse 0.5s steps(2) infinite; } #touch #t-hold.down { transform: translateY(3px); animation: tshake 0.12s steps(2) infinite; } @keyframes tshake { 0% { margin-left: -67px; } 50% { margin-left: -65px; margin-top: -65px; } }
#touch .lamp { position: absolute; width: 9px; height: 9px; margin: -5px; background: #2a1408; box-shadow: 0 0 0 2px #0c0a08; } #touch .lamp.lit { background: #ffb040; box-shadow: 0 0 0 2px #0c0a08, 0 0 7px 2px rgba(255,150,40,0.7); }
#touch #t-run { left: calc(84px - 35px + env(safe-area-inset-left)); bottom: 152px; width: 70px; height: 70px; } #touch #t-run.on { opacity: 1; filter: brightness(1.2) drop-shadow(0 0 5px rgba(255,170,60,0.95)); }
#touch #t-pause { left: calc(12px + env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); width: 46px; height: 46px; opacity: 0.75; }
#touch #t-dot { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; background: rgba(250,236,200,0.85); box-shadow: 0 0 0 1px rgba(0,0,0,0.6); display: none; } #touch #t-dot.show { display: block; }
#touch #t-mult { position: absolute; left: calc(70px + env(safe-area-inset-left)); top: max(12px, env(safe-area-inset-top)); padding: 2px 9px 8px; background: #140a04; box-shadow: 0 0 0 2px #0a0806, 0 0 0 4px #6a5a34; display: none; line-height: 0; } #touch #t-mult.show { display: block; } #touch #t-mult .px { position: relative; display: inline-block; } #touch #t-mult .px i { position: absolute; font-size: 1px; opacity: 0; }
#touch .stick { position: absolute; width: 112px; height: 112px; margin: -56px; opacity: 0.8; } #touch .stick i { position: absolute; left: 50%; top: 50%; width: 48px; height: 48px; margin: -24px; }
#touch .stick.idle { opacity: 0.42; }
#turn { position: fixed; inset: 0; z-index: 9; background: #0e0c09; color: #e0cf9c; display: none; flex-direction: column; align-items: center; justify-content: center; font: 700 22px/1.3 ${TYPE}; text-align: center; }
#turn i { width: 54px; height: 92px; border: 4px solid #a88a42; margin-bottom: 28px; animation: tturn 2s steps(6) infinite; } @keyframes tturn { 60%, 100% { transform: rotate(-90deg); } }
@media (max-height: 340px) { #touch #t-close { width: 86px; height: 86px; } #touch #t-fire { right: calc(var(--r) + 96px); width: 72px; height: 72px; } #touch #t-light, #touch #t-load, #touch #t-push { width: 60px; height: 60px; } #touch #t-light { bottom: calc(var(--b) + 96px); } #touch #t-load { right: calc(var(--r) + 72px); bottom: calc(var(--b) + 88px); } #touch #t-push { right: calc(var(--r) + 142px); bottom: calc(var(--b) + 80px); } #touch #t-take { right: calc(var(--r) + 70px); bottom: calc(var(--b) + 154px); width: 70px; height: 70px; } #touch #t-grab { right: calc(var(--r) + 150px); bottom: calc(var(--b) + 146px); width: 158px; height: 54px; } }
`;
const R = 46, TAP = 11; // px: throw of the stick; how far a finger may wander and still be a tap

/**
 * look(dx, dy) px, tap(x, y) px, act = { go, close, fire, load, light, push, take, grab(down), pause }, turned(portrait: bool)
 * Returns { move: {x, y}, hold, playing(bool), update(state) }.
 */
export function createMobile({ canvas, look, tap, act, turned, finger }) {
  const el = (tag, id, cls = '', html = '', parent = root) => { const e = document.createElement(tag); if (id) e.id = id; e.className = cls; e.innerHTML = html; parent.appendChild(e); return e; };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'touch'; document.body.appendChild(root);
  const turn = el('div', 'turn', '', '<i></i>TURN YOUR PHONE<br>SIDEWAYS', document.body); turn.addEventListener('click', () => m.full()); // (Android turns by itself)
  const stick = el('div', '', 'stick idle', '<i></i>'), knob = stick.firstChild; stick.prepend(pushButton(56, { cap: '#1c1b16', ring: '#5e5434' })); knob.append(pushButton(24, { cap: '#8a8468', ring: '#a08c50' })); el('div', 't-dot');
  let deadK = 0;
  /** One button of the lift: picture and word engraved in it. b.name.textContent / innerHTML changes the word. */
  const key = (id, d, pic, text, o = {}) => { const e = el('div', id, 'b ' + (o.cls || '')), w = el('i', '', 'w', '', e); let c = null; const paint = (t) => { const L = t.split('<br>').filter(Boolean); w.textContent = L.join(' '); if (c) c.remove(); c = pushButton(d, { pic, lines: L, ...o }); e.prepend(c); }; e.name = { set textContent(t) { paint(t); }, set innerHTML(t) { paint(t); } }; paint(text); return e; };
  const B = { close: key('t-close', 52, 'close', 'CLOSE', { cap: '#a62a1a', ring: '#c8a040', big: 2, font: '5x7' }), fire: key('t-fire', 40, 'aim', 'FIRE', { cap: '#3a3c34' }), load: key('t-load', 34, 'drum', 'OPEN'), light: key('t-light', 34, 'torch', 'LIGHT'),
    push: key('t-push', 34, 'hand', 'PUSH'), take: key('t-take', 40, 'take', 'TAKE'), grab: key('t-grab', 30, 'drag', 'HOLD: DRAG<br>THE BODY', { cap: '#6a4a18', w: 88, cls: 'amber' }), go: key('t-go', 46, 'walk', 'PLAY', { cap: '#a62a1a', ring: '#c8a040', big: 2, font: '5x7' }), pause: key('t-pause', 23, 'pause', '', { cap: '#2c2c26' }) };
  B.run = key('t-run', 34, 'run', 'RUN', { cap: '#3a3c34' }); // over the stick: one tap and you run, another and you walk
  B.yes = key('t-yes', 24, null, 'YES', { cap: '#2c3a2c', w: 52, font: '5x7' }); B.no = key('t-no', 24, null, 'NO', { cap: '#3a2c26', w: 52, font: '5x7' }); // somebody asked you something (talk.js)
  // the doors are jammed: one button in the middle, with a ring of little lamps that light up as they shut
  B.hold = key('t-hold', 60, 'hand', 'HOLD', { cap: '#a62a1a', ring: '#d8b048', big: 2, font: '5x7' }); const lamps = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2, q = el('b', '', 'lamp', '', B.hold); q.style.left = 50 + Math.cos(a) * 61 + '%'; q.style.top = 50 + Math.sin(a) * 61 + '%'; lamps.push(q); }
  const bar = el('span', '', 'bar', '<i></i>', B.light).firstChild;
  const mult = el('div', 't-mult'), led = pix('x1', { k: 3, color: '#ff9a3c' }); mult.append(led); let es = null;
  const dot = document.getElementById('t-dot');
  const m = { move: { x: 0, y: 0 }, hold: false, push: false, run: false }, fingers = new Map();
  let walking = null, playing = false, menuUp = true, portrait = false;

  const home = () => { stick.style.left = 'calc(' + 84 + 'px + env(safe-area-inset-left))'; stick.style.top = 'calc(100% - 84px)'; stick.classList.add('idle'); knob.style.transform = ''; m.move.x = m.move.y = 0; walking = null; };
  home();
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return; stop(e);
    const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, t: performance.now(), walk: false }; fingers.set(e.pointerId, f);
    if (!menuUp && finger && ![...fingers.values()].some((q) => q.own)) f.own = finger(e.clientX, e.clientY); if (f.own) return; // (a wire: it follows this finger)
    if (!menuUp && walking == null && e.clientX < innerWidth * 0.42) { f.walk = true; walking = e.pointerId; }
  });
  function moveOf(e) {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (f.own) { f.own.move(f.x, f.y); return; } if (f.btn === B.hold) return; // (both thumbs on the doors: the view stays put)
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
    if (f.own) { f.own.up(); return; } if (walking === e.pointerId) home();
    if (f.btn) { f.btn.classList.remove('down'); if (f.up) f.up(); return; }
    if (!cancelled && f.far < TAP && performance.now() - f.t < 600) tap(e.clientX, e.clientY);
  }
  addEventListener('pointermove', moveOf); addEventListener('pointerup', (e) => endOf(e, false)); addEventListener('pointercancel', (e) => endOf(e, true));

  /** down at once (no waiting for the finger to lift); a finger that stays down on a button still looks round. */
  function button(b, down, up) {
    b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button) return; stop(e); e.stopPropagation(); try { b.releasePointerCapture(e.pointerId); } catch (x) { /* never captured */ }
      b.classList.add('down'); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 99, t: 0, btn: b, up }); down(); });
  }
  button(B.hold, () => { m.push = true; }, () => { m.push = false; });
  button(B.close, () => { m.hold = true; act.close(); }, () => { m.hold = false; });
  button(B.run, () => { m.run = !m.run; B.run.classList.toggle('on', m.run); }, () => {});
  button(B.go, () => {}, act.go); button(B.fire, act.fire); button(B.load, act.load); button(B.light, act.light); button(B.push, act.push); button(B.take, act.take); button(B.pause, act.pause); button(B.yes, () => act.answer(true)); button(B.no, () => act.answer(false));
  button(B.grab, () => act.grab(true), () => act.grab(false));
  // no zooming, scrolling, long-press menus or double-tap zoom while playing
  for (const n of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(n, stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (playing && !(e.target && e.target.closest && e.target.closest('#pm'))) stop(e); }, { passive: false });

  function drop() { for (const f of fingers.values()) if (f.own) f.own.up(); else if (f.btn) { f.btn.classList.remove('down'); if (f.up) f.up(); } fingers.clear(); m.hold = m.push = false; home(); }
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
      const key = [s.menu, s.gun, s.open, s.torch, Math.round(s.charge * 20), s.lit, s.body, s.held, s.person, s.take, s.walks, s.jam, Math.round((s.jamK || 0) * 16), s.work, s.ask, s.mult, s.es, s.hub].join(); if (key === last) return; last = key;
      const on = !s.menu && !s.work, all = !s.menu; stick.style.display = on ? '' : 'none'; show(B.hold, on && s.jam); if (!s.jam) m.push = false; lamps.forEach((q, i) => q.classList.toggle('lit', i < Math.round((s.jamK || 0) * 16)));
      show(B.close, on && !s.hub && !s.jam); show(B.go, on && s.hub > 0); show(B.pause, all); show(B.fire, on && s.gun); show(B.load, on && s.gun); show(B.light, on && s.torch); show(B.push, on && s.person && !s.body); show(B.grab, on && (s.body || s.held)); show(B.take, on && s.take); show(dot, on && s.gun); show(B.yes, on && s.ask); show(B.run, on && s.walks && !s.jam); if (!s.walks && !s.menu && m.run) { m.run = false; B.run.classList.remove('on'); } show(B.no, on && s.ask);
      show(mult, on && !s.hub && s.mult > 1); if (s.mult > 1) led.write('x' + s.mult); const T = (a, b) => (s.es ? b : a);
      if (s.hub > 0 && B.go.night !== s.hub + s.es) { B.go.night = s.hub + s.es; B.go.name.innerHTML = T('PLAY', 'JUGAR'); }
      if (es !== s.es) { es = s.es; B.fire.name.textContent = T('FIRE', 'TIRAR'); B.run.name.textContent = T('RUN', 'CORRER'); B.push.name.textContent = T('PUSH', 'EMPUJA'); B.light.name.textContent = T('LIGHT', 'LUZ'); B.yes.name.textContent = T('YES', 'SÍ'); B.hold.name.textContent = T('HOLD', 'AGUANTA'); turn.lastChild.nodeValue = T('SIDEWAYS', 'DE LADO'); turn.childNodes[1].nodeValue = T('TURN YOUR PHONE', 'PON TU CEL'); }
      if (s.take) { B.take.name.innerHTML = { take: T('TAKE', 'QUITAR'), give: T('GIVE<br>BACK', 'DEVOLVER'), wear: T('WEAR IT', 'PONER-<br>MELA'), hat: T('HAT OFF', 'QUITAR-<br>MELA'), drop: T('THROW', 'AVENTAR') }[s.take]; B.take.classList.toggle('amber', s.take === 'give'); }
      B.close.name.innerHTML = T('CLOSE', 'CERRAR'); B.load.name.textContent = s.open ? T('SHUT', 'LISTA') : T('LOAD', 'CARGAR'); B.load.classList.toggle('amber', !!s.open);
      B.grab.name.innerHTML = s.held ? T('LOOK AT THE<br>DOORS, LET GO', 'MIRA A LA PUERTA<br>Y SUELTA') : T('HOLD: DRAG<br>THE BODY', 'DEJA APRETADO:<br>ARRASTRAR');
      B.light.classList.toggle('amber', !!s.lit); bar.style.width = Math.round(s.charge * 100) + '%'; bar.style.background = s.charge > 0.5 ? '#7fd05a' : s.charge > 0.25 ? '#f0a02c' : '#ff3a1c';
    },
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (playing) m.awake(); } else drop(); });
  return m;
}
