// In-world menu that works in VR (laser pointer) and on flat screens (mouse).
import { TOUCH, spanish, setLang, tr, challenge } from './platform.js';
import { createPhoneMenu, word, logo } from './phonemenu.js';
import { PXM, INK, RED, GREEN, slab, brass, paper, enamel, note, tape, holder, round } from './plates.js';
import { bestOf } from './score.js';
import { records } from './records.js';
import { look, ROWS, locked } from './look.js';
import { wallet } from './wallet.js';
import * as THREE from 'three';
import { loadProgress, NIGHTS } from './progress.js';
import { KIND_NAMES } from './events.js';
import { DEV, dev, visitorList, visitorName, LENGTHS } from './dev.js';

/**
 * createMenu({ scene, camera, audio, renderer }) -> menu
 *  menu.settings            { floors: 20, snapTurn: true, moveSpeed: 1.2, vibration: 'full' }  (read by the game)
 *  menu.onAction(action, value)  set by the game. actions: 'start' (value { night }) | 'resume' | 'restart' (same night)
 *                           | 'nextnight' | 'title' | 'explore' | 'exitvr'
 *  menu.show(screen, data)  screen: 'title' | 'pause' | 'gameover' | 'win'   (data.night: the night being played)
 *                           data for gameover: { floor, name, hint, stats }   win: { stats }
 *  The title screen reads the saved nights itself (progress.js): Continue / New game / night select.
 *  menu.hide(), menu.visible
 *  menu.place(cameraWorldPos, forwardDir)  called by the game right after show() to put it in front of the player
 *  menu.hover(raycaster)    highlight under the ray; returns true when the ray is on a button
 *  menu.select(raycaster)   activates the button under the ray (calls onAction); returns true if one was hit
 *  menu.update(dt)
 */

const W = 1.2;             // panel width (m); what hangs on it: plates.js
const ORDER = 2000;

/** Something drawn, hung up in its own size. */
function hang(c, k = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(c.width / PXM * k, c.height / PXM * k), new THREE.MeshBasicMaterial({ map: picture(c), transparent: true, depthTest: false, depthWrite: false, fog: false }));
  m.renderOrder = ORDER + 2; return m;
}
function picture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.NearestFilter; t.anisotropy = 4; return t; }
function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry && n.geometry !== BOX && n.geometry !== DISC) n.geometry.dispose();
    if (n.userData.btn) { n.userData.btn.texN.dispose(); n.userData.btn.texH.dispose(); }
    if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); }
  });
}

const BOX = new THREE.BoxGeometry(1, 1, 1), DISC = new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateX(Math.PI / 2);

export function createMenu({ scene, camera, audio, renderer } = {}) {
  const dom = TOUCH ? createPhoneMenu() : null; let shown = false; // a phone gets an ordinary page instead of the floating panel
  const root = new THREE.Group(); root.visible = false; root.name = 'menu';
  scene.add(root);
  const content = new THREE.Group(); root.add(content);

  const LONG = { 10: 'SHORT', 20: 'NORMAL', 30: 'LONG' }; // settings.floors: kept for old saves, now scales the stops per night
  const settings = { floors: 20, snapTurn: true, moveSpeed: 1.2, vibration: 'full', look: 1, body: { sit: false, seat: 0, lift: 0, done: false } }; // look: phone camera speed; vibration: 'off' | 'low' | 'full'
  try {
    const saved = JSON.parse(localStorage.getItem('dlii-settings') || 'null');
    if (saved && typeof saved === 'object') {
      if ([10, 20, 30].includes(saved.floors)) settings.floors = saved.floors;
      if (typeof saved.snapTurn === 'boolean') settings.snapTurn = saved.snapTurn;
      if ([0.8, 1.2, 1.7].includes(saved.moveSpeed)) settings.moveSpeed = saved.moveSpeed;
      if ([0.7, 1, 1.5].includes(saved.look)) settings.look = saved.look;
      { const b = saved.body, B = settings.body, n = (x, a, c) => typeof x === 'number' && x >= a && x <= c; if (b) { B.sit = b.sit === true && n(b.seat, 0.5, 2); if (n(b.seat, 0.5, 2)) B.seat = b.seat; if (n(b.lift, -0.3, 0.3)) B.lift = b.lift; B.done = b.done === true; } } // how you play (stance.js)
      if (['off', 'low', 'full'].includes(saved.vibration)) settings.vibration = saved.vibration;
    }
  } catch (e) { /* storage unavailable */ }
  function saveSettings() { try { localStorage.setItem('dlii-settings', JSON.stringify(settings)); } catch (e) { /* ignore */ } }

  let buttons = [];       // { mesh, plate, texN, texH, onClick, hovered }
  let flickers = [];      // meshes whose opacity flickers
  let screen = 'title', data = {}, hovered = null, t = 0, glitchT = 0;

  function clear() {
    if (dom) { dom.clear(); return; }
    for (const ch of content.children.slice()) { content.remove(ch); disposeTree(ch); }
    buttons = []; flickers = []; hovered = null;
  }

  function addBackground(h) {
    if (dom) return;
    const bg = hang(slab(W * PXM, h * PXM)); bg.renderOrder = ORDER; content.add(bg);
    // a dark box behind it, so that it reads as a plate and not as a picture
    const back = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x0b0b08, depthTest: false, depthWrite: false, fog: false }));
    back.scale.set(W + 0.012, h + 0.012, 0.02); back.position.z = -0.012; back.renderOrder = ORDER - 1; content.add(back);
  }
  /** Any drawing of plates.js on the panel. */
  const put = (c, x, y, z = 0.002) => { const m = hang(c); m.position.set(x, y, z); content.add(m); return m; };

  function addTitle(text, y, size = 0.15, color = '#c21b1b') {
    if (dom) { dom.title(text, color === '#e8e0c8'); return; }
    put(brass(word(text), screen === 'gameover'), 0, y, 0.004);
  }

  // lines: [{text, size(m), color, bold}]
  function addText(lines, y, h, align = 'center', wide = W - 0.14) {
    if (dom) { dom.text(lines.map((l) => ({ text: l.text, color: l.color && l.size >= 0.028 ? l.color : null, cls: l.cls || (l.size >= 0.036 ? 'big' : l.size < 0.026 ? 'dim' : '') + (l.gap ? ' gap' : '') }))); return; }
    const tone = (c) => { const n = parseInt((c || '#fff').slice(1), 16), r = n >> 16, g = (n >> 8) & 255; return c && c.length === 7 ? (r > g * 1.6 ? RED : g > r * 1.05 ? GREEN : INK) : INK; };
    put(paper(lines.filter((l) => l.text && l.text.trim()).map((l) => ({ t: word(l.text), k: l.size >= 0.045 ? 2 : 1, color: tone(l.color), left: align === 'left' })), wide * PXM), 0, y);
  }

  function addButton(label, y, onClick, { w = 0.62, h = 0.105, x = 0, sub = null, name = null, on = false } = {}) {
    const main = ['START', 'CONTINUE', 'RESUME', 'TRY AGAIN', 'NEXT NIGHT', 'GET YOUR PAY', 'WALK OUT', 'START TEST', 'TAKE THE CHALLENGE', 'DONE'].includes(label);
    if (dom) { dom.button(label, y, onClick, { sub, w, cls: main ? 'main' : label === 'DEV' || (label === 'BACK' && h < 0.08) ? 'small' : '' }); return null; }
    const cw = Math.round(w * PXM), ch = Math.round(h * PXM), m = sub && /^< (.*) >(.*)$/.exec(sub), t = name || word(label), ball = w < 0.18;
    const draw = (lit) => picture(ball ? round(Math.min(cw, ch), t, { lit, on }) : m ? holder(cw, ch, t, word(m[1]), { price: m[2].trim(), lit }) : tape(cw, ch, t, { sub: sub && sub.trim() ? word(sub) : null, kind: main ? 'main' : '', lit, on }));
    const texN = draw(false), texH = draw(true); if (ball) w = h = Math.min(cw, ch) / PXM;
    const plate = new THREE.Mesh(ball ? DISC : BOX, new THREE.MeshBasicMaterial({ color: 0x060604, depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 0.6 }));
    plate.scale.set(w + 0.01, h + 0.01, 0.018); plate.position.y = -0.004; plate.renderOrder = ORDER + 2;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texN, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    face.position.z = 0.0095; face.renderOrder = ORDER + 3;
    const btn = new THREE.Group(); btn.position.set(x, y, 0.012);
    btn.add(plate, face); content.add(btn);
    const b = { group: btn, face, plate, texN, texH, onClick, label, steps: !!m };
    face.userData.btn = b; plate.userData.btn = b;
    buttons.push(b);
    return b;
  }

  function setHovered(b) {
    if (hovered === b) return;
    if (hovered) { hovered.face.material.map = hovered.texN; hovered.group.position.z = 0.012; }
    hovered = b;
    if (b) {
      b.face.material.map = b.texH; b.group.position.z = 0.02;
      if (audio && audio.ready && audio._tone) { try { audio._tone(audio._plain(0.15), audio.now, 0.05, { type: 'square', f: 880, vol: 0.05 }); } catch (e) { /* ignore */ } }
    }
  }

  function nav(fn) { if (audio && audio.click) audio.click(); fn(); }
  const act = (a, v) => () => menu.onAction(a, v);

  // ---------------- screens ----------------
  function buildTitle() {
    const h = 1.0;
    if (dom && !(challenge && !data.seen && !greeted)) {
      const p = loadProgress(), last = NIGHTS.length, es = spanish() ? 1 : 0;
      // past the last night the seventh button is the one you have reached
      const nights = NIGHTS.map((q, i) => { const n = i === last - 1 && p.unlocked > last ? p.unlocked : q.n; return { n, name: q.name[es], open: n <= p.unlocked, best: bestOf(n) }; });
      dom.home({ nights, at: Math.min(p.night, p.unlocked), go: (n) => menu.onAction('start', { night: n }), how: () => nav(() => render('howto')), settings: () => nav(() => { sure = false; render('settings'); }), records: toRecords('title'), look: act('look'), close: data.hub ? act('resume') : null, dev: DEV ? () => nav(() => render('dev')) : null });
      return;
    }
    addBackground(1.06);
    const sign = hang(logo(), 0.72); sign.position.set(0, 0.395, 0.004); content.add(sign); flickers.push(sign);
    const prog = loadProgress(), es = spanish() ? 1 : 0;
    if (challenge && !data.seen && !greeted) { // came in through a friend's link
      addText([{ text: tr(`Your friend made ${challenge.beat} points on night ${challenge.night}.`, `Tu amigo hizo ${challenge.beat} puntos en la noche ${challenge.night}.`), size: 0.034 }, { text: tr('Same night, same people. Beat it.', 'Misma noche, misma gente. A ver si le ganas.'), size: 0.03 }], 0.17, 0.11);
      addButton('TAKE THE CHALLENGE', -0.02, act('challenge'), { w: 0.8, h: 0.13 });
      addButton('MAIN MENU', -0.18, () => nav(() => { data.seen = greeted = true; if (!(menu.leave && menu.leave())) render('title'); }), { w: 0.5 });
      return;
    }
    // the time card, with the buttons of the seven nights stuck through it; past the last one the seventh is the one you have reached
    const last = NIGHTS.length, nights = NIGHTS.map((q, i) => { const n = i === last - 1 && prog.unlocked > last ? prog.unlocked : q.n; return { n, name: q.name[es], open: n <= prog.unlocked }; });
    let q = nights.find((a) => a.n === (data.sel || Math.min(prog.night, prog.unlocked))) || nights[0]; if (!q.open) q = nights[0]; const best = bestOf(q.n);
    put(paper([{ row: ['HOTEL UMBRAL', tr('TIME CARD', 'TARJETA DE TURNO')], color: GREEN }, { rule: true }, { gap: 44 }, { t: `${tr('NIGHT', 'NOCHE')} ${q.n}: ${q.name}` }, ...(best ? [{ t: `${tr('BEST', 'RÉCORD')} ${best}`, color: RED }] : [])], 330), 0, 0.12);
    const ny = best ? 0.148 : 0.128; nights.forEach((a, i) => { const x = (i - 3) * 0.145; if (a.open) addButton(String(a.n), ny, () => nav(() => { data.sel = a.n; render('title'); }), { w: 0.12, h: 0.12, x, on: a === q }); else put(round(36, a.n, { off: true }), x, ny, 0.006); });
    addButton('START', -0.09, () => menu.onAction('start', { night: q.n }), { w: 0.72, h: 0.13, sub: null });
    const two = { w: 0.52, h: 0.095 }; addButton('HOW TO PLAY', -0.225, () => nav(() => render('howto')), { ...two, x: -0.275 }); addButton('SETTINGS', -0.225, () => nav(() => { sure = false; render('settings'); }), { ...two, x: 0.275 });
    addButton('CHARACTER', -0.335, act('look'), { ...two, x: -0.275 }); addButton('RECORDS', -0.335, toRecords('title'), { ...two, x: 0.275 });
    const xr = renderer && renderer.xr && renderer.xr.isPresenting, low = [...(data.hub ? [['CLOSE MENU', act('resume')]] : []), ...(xr ? [['EXIT VR', act('exitvr')]] : []), ...(DEV ? [['DEV', () => nav(() => render('dev'))]] : [])];
    low.forEach(([l, f], i) => addButton(l, -0.44, f, { w: 0.34, h: 0.08, x: (i - (low.length - 1) / 2) * 0.36 }));
  }

  function buildHowTo() {
    const h = 1.0;
    addBackground(h);
    addTitle('HOW TO PLAY', 0.39, 0.085, '#d23a1a');
    if (dom) dom.how();
    else {
      const T = tr, xr = renderer && renderer.xr && renderer.xr.isPresenting; put(enamel('man', GREEN, T('HUMAN:', 'ES HUMANO:'), T('LET THEM IN', 'DÉJALO ENTRAR'), 160), -0.275, 0.235); put(enamel('thing', RED, T('NOT HUMAN:', 'NO ES HUMANO:'), T('PRESS CLOSE', 'APRIETA CERRAR'), 160), 0.275, 0.235);
      const N = xr ? [['walk', T('LEFT STICK', 'PALANCA IZQ.'), T('WALK', 'CAMINAR')], ['eye', T('RIGHT STICK', 'PALANCA DER.'), T('TURN', 'VOLTEAR')], ['tap', T('TRIGGER', 'GATILLO'), T('PRESS THINGS', 'USAR COSAS')], ['hand', T('GRIP', 'AGARRE'), T('HOLD THINGS', 'AGARRAR')], ['drum', 'A', T('OPEN THE GUN', 'ABRIR ARMA')], ['torch', 'X', T('FLASHLIGHT', 'LINTERNA')], ['drag', T('AIM AND GRIP', 'AGARRE LEJOS'), T('DRAG A BODY', 'SACAR CUERPO')], ['pause', 'B / Y', T('PAUSE', 'PAUSA')]]
        : [['walk', 'WASD', T('WALK', 'CAMINAR')], ['eye', 'MOUSE', T('LOOK ROUND', 'VOLTEAR')], ['close', T('SPACE', 'ESPACIO'), T('CLOSE', 'CERRAR')], ['tap', T('CLICK', 'CLIC'), T('USE THINGS', 'USAR COSAS')], ['hand', 'Q', T('PUSH', 'EMPUJAR')], ['drum', 'R', T('OPEN THE GUN', 'ABRIR ARMA')], ['torch', 'F', T('FLASHLIGHT', 'LINTERNA')], ['drag', 'E', T('DRAG A BODY', 'SACAR CUERPO')]];
      N.forEach(([p, a, b], i) => put(note(p, a, b, 80), (i % 4 - 1.5) * 0.278, i < 4 ? 0.055 : -0.125));
    }
    addButton('BACK', -0.395, () => nav(() => render('title')), { w: 0.4, x: -0.335 }); addButton('WATCH THE ARRIVAL', -0.395, act('arrival'), { w: 0.62, x: 0.225 });
  }

  let from = 'title';
  /** In front of the mirror of the changing room (arrival.js shows you there). */
  function buildLook() {
    addBackground(1.0); addTitle(dom ? 'YOUR CHARACTER' : 'YOUR CHARACTER', 0.4, 0.075, '#e8e0c8'); const T = (a) => a[spanish() ? 1 : 0], now = look.now, go = (fn) => (d) => nav(() => { fn(d); render('look'); });
    ROWS.filter((r) => r.n(now) > 1).forEach((r, i) => addButton(r.name[0], 0.282 - Math.floor(i / 2) * 0.1, go((d) => look.step(r.k, d || 1)), { w: 0.53, h: 0.088, x: i % 2 ? 0.285 : -0.285, sub: `< ${r.of ? T(r.of(now[r.k])) : `${now[r.k] + 1} / ${r.n(now)}`} >${locked(r.k, now[r.k]) ? `  $${locked(r.k, now[r.k]).price}` : ''}` }));
    const trying = look.trying, cost = trying.reduce((a, q) => a + q.price, 0);
    if (cost) addButton(wallet.cash >= cost ? `${spanish() ? 'COMPRAR' : 'BUY'} $${cost}` : `${spanish() ? 'FALTAN' : 'YOU NEED'} $${cost - wallet.cash}`, -0.33, go(() => { if (!look.buy() && audio && audio.buzz) audio.buzz(); }), { w: 0.36, h: 0.12, x: -0.37, sub: `${spanish() ? 'TIENES' : 'YOU HAVE'} $${wallet.cash}` }); else addButton('RANDOM', -0.33, go(() => look.random()), { w: 0.36, h: 0.12, x: -0.37, sub: wallet.cash ? `$${wallet.cash}` : null }); addButton('DONE', -0.33, act('ready'), { w: 0.7, h: 0.12, x: 0.2 });
  }
  /** The best nights, wherever you are (the same list hangs in the courtyard, board.js). */
  function buildRecords() {
    const T = (a, b) => (spanish() ? b : a), L = records.list(), mine = records.last, at = mine ? L.findIndex((e) => e.id === mine.id) : -1, top = L.slice(0, 8).map((e, i) => [e, i]); if (at >= 8) top[7] = [L[at], at];
    addBackground(1.0); addTitle('RECORDS', 0.39, 0.085, '#f0b84a');
    if (dom) dom.table(top.map(([e, i]) => ({ i: i + 1, w: e.w, n: e.n, g: e.g, p: e.p, me: mine && e.id === mine.id, friend: e.r })), T('Nobody yet. Survive a night.', 'Aún no hay nadie. Sobrevive una noche.'));
    const line = ([e, i]) => `${String(i + 1).padStart(2)}.  ${e.w}   ${e.r ? T('FRIEND ', 'AMIGO  ') : T('NIGHT', 'NOCHE') + ' ' + String(e.n).padEnd(1)}   ${e.g === '-' ? '  ' : e.g.padEnd(2)}   ${String(e.p).padStart(6)}`;
    if (!dom) addText(L.length ? top.map((q) => ({ text: line(q), size: dom ? 0.036 : 0.03, cls: 'mono', color: mine && q[0].id === mine.id ? '#ffe08a' : q[0].r ? '#7fc6d6' : q[1] === 0 ? '#f3c95a' : '#d8d2c4' })) : [{ text: T('Nobody yet. Survive a night.', 'Aún no hay nadie. Sobrevive una noche.'), size: 0.036 }], 0.05, 0.56);
    const xr = renderer && renderer.xr && renderer.xr.isPresenting;
    if (!xr) addButton('YOUR NAME', -0.3, () => nav(() => { const s = window.prompt(T('Three letters or numbers:', 'Tres letras o números:'), records.name); if (s != null) records.sign(s); render('records'); }), { w: 0.5, h: 0.09, sub: `< ${records.name} >` });
    addButton('BACK', -0.41, () => nav(() => render(from)), { w: 0.4, h: 0.09 });
  }
  const toRecords = (s) => () => nav(() => { from = s; render('records'); });

  /** The other language, at once, wherever you are. */
  const swap = (page) => () => nav(() => { setLang(spanish() ? 'en' : 'es'); render(page); });
  let sure = false, greeted = false;
  function buildSettings() {
    const h = 1.0;
    addBackground(h);
    addTitle('SETTINGS', 0.39, 0.085, '#d23a1a');
    const speedName = { 0.8: 'SLOW', 1.2: 'NORMAL', 1.7: 'FAST' };
    let y = dom ? 0.235 : 0.24; const L = { w: 0.52, h: 0.115, x: dom ? 0 : -0.275 }, D = dom ? 0.12 : 0.155;
    addButton('NIGHT LENGTH', y, () => nav(() => {
      settings.floors = settings.floors === 10 ? 20 : settings.floors === 20 ? 30 : 10; saveSettings(); render('settings');
    }), { ...L, sub: `< ${LONG[settings.floors]} >` }); y -= D;
    if (dom) addButton('LOOK SPEED', y, () => nav(() => { settings.look = settings.look === 0.7 ? 1 : settings.look === 1 ? 1.5 : 0.7; saveSettings(); render('settings'); }), { sub: `< ${{ 0.7: 'SLOW', 1: 'NORMAL', 1.5: 'FAST' }[settings.look]} >` });
    if (dom) y += D; // (two to a row on a phone)
    else addButton('TURNING', y, () => nav(() => { settings.snapTurn = !settings.snapTurn; saveSettings(); render('settings'); }),
      { ...L, sub: `< ${settings.snapTurn ? 'SNAP' : 'SMOOTH'} >` }); y -= D;
    addButton('WALK SPEED', y, () => nav(() => {
      settings.moveSpeed = settings.moveSpeed === 0.8 ? 1.2 : settings.moveSpeed === 1.2 ? 1.7 : 0.8; saveSettings(); render('settings');
    }), { ...L, sub: `< ${speedName[settings.moveSpeed] || 'NORMAL'} >` }); y -= D;
    addButton('VIBRATION', dom ? y : 0.085, () => nav(() => {
      settings.vibration = settings.vibration === 'full' ? 'off' : settings.vibration === 'off' ? 'low' : 'full'; saveSettings(); render('settings');
    }), { ...L, x: dom ? 0 : 0.275, sub: `< ${settings.vibration.toUpperCase()} >` });
    addButton('LANGUAGE', dom ? y : 0.24, swap('settings'), { w: 0.52, h: 0.115, x: dom ? 0 : 0.275, sub: `< ${spanish() ? 'ESPAÑOL' : 'ENGLISH'} >` });
    addButton('YOUR BODY', dom ? 0.05 : -0.07, () => nav(() => { bodyFrom = 'settings'; render('body'); }), { w: 0.52, h: 0.115, x: dom ? 0 : 0.275, sub: dom ? null : 'STANDING OR SEATED' });
    addButton('BACK', -0.38, () => nav(() => render('title')), { w: 0.4, x: -0.335 });
    addButton(sure ? 'YES, ERASE IT ALL' : 'START FROM ZERO', -0.38, () => { if (sure) { sure = false; menu.onAction('reset'); } else nav(() => { sure = true; render('settings'); }); }, { w: 0.62, h: sure && !dom ? 0.13 : 0.105, x: 0.225, sub: sure ? 'NIGHTS, RECORDS, MONEY' : null }); // (asks once)
  }

  // Standing or seated, how tall, and where the front is. The very first thing in VR; then in the settings and in the pause.
  let bodyFrom = 'settings';
  function buildBody() {
    const b = menu.body, first = !!data.first, vr = b && b.vr, tall = b ? `${b.tall.toFixed(2)} M` : '', again = (f) => () => nav(() => { f(); render('body'); });
    addBackground(1.0); addTitle(first ? 'HOW DO YOU PLAY?' : 'YOUR BODY', dom ? 0.39 : 0.41, 0.085, '#d23a1a');
    if (dom) { addButton('HEIGHT', 0.1, (d) => nav(() => { b.step(d || 1); render('body'); }), { sub: `< ${tall} >` }); addText([{ text: 'How high you see from.', size: 0.026 }], 0, 0.05); }
    else {
      if (vr) {
        addButton('STANDING', 0.25, again(() => b.set(false)), { w: 0.52, h: 0.105, x: -0.275, on: !b.sit, sub: b.sit ? ' ' : 'THIS ONE' }); addButton('SEATED', 0.25, again(() => b.set(true)), { w: 0.52, h: 0.105, x: 0.275, on: b.sit, sub: b.sit ? 'THIS ONE' : ' ' });
        addText((b.sit ? ['You see as if you were standing.', 'Moved? Press SEATED again.'] : ['In a chair? Sit down first,', 'look straight ahead, then press SEATED.']).map((text) => ({ text, size: 0.031, color: '#d8ccb8', bold: false })), 0.12, 0.09);
      } else addText([{ text: 'Standing or seated?', size: 0.031, color: '#d8ccb8', bold: false }, { text: 'You choose it in VR, with the headset on.', size: 0.031, color: '#d8ccb8', bold: false }], 0.22, 0.1);
      const y = vr ? -0.045 : 0.03; addButton('-', y, again(() => b.step(-1)), { w: 0.16, h: 0.11, x: -0.42 }); addButton('+', y, again(() => b.step(1)), { w: 0.16, h: 0.11, x: 0.42 }); addText([{ text: 'HEIGHT IN THE GAME', size: 0.03 }, { text: tall, size: 0.05 }], y, 0.11, 'center', 0.6);
      if (vr) addButton('CENTER ME', -0.195, act('center'), { w: 0.62, h: 0.1, sub: 'THIS WAY IS THE FRONT' });
      addText([{ text: 'CLOSE should be at chest height.', size: 0.03, color: '#a89c8a', bold: false }], vr ? -0.297 : -0.12, 0.05);
    }
    if (first) { addButton('DONE', -0.415, act('body'), { w: 0.6, h: 0.12, x: dom ? 0 : -0.24 }); if (!dom) addButton('OTHER LANGUAGE', -0.415, swap('body'), { w: 0.44, h: 0.1, x: 0.32, name: spanish() ? 'ENGLISH' : 'ESPAÑOL' }); } else addButton('BACK', -0.38, () => nav(() => render(bodyFrom)), { w: 0.4 });
  }

  function buildPause() {
    const h = dom ? 0.78 : 0.9;
    addBackground(h);
    addTitle('PAUSED', dom ? 0.27 : 0.345, 0.1, '#c21b1b');
    if (dom) dom.away(); else put(paper([{ t: tr('DO NOT DISTURB', 'NO MOLESTAR'), k: 2 }, { t: tr('THE OPERATOR WILL BE BACK SHORTLY', 'EL ELEVADORISTA REGRESA PRONTO'), color: '#e8c890' }], 280, { tone: '#96281a' }), 0, 0.2);
    let y = dom ? 0.08 : 0.045;
    addButton('RESUME', y, act('resume'), { h: dom ? 0.105 : 0.13, sub: `NIGHT ${data.night || 1}` }); y -= 0.13;
    addButton('RESTART', y, act('restart')); if (!dom) y -= 0.13;
    addButton('COURTYARD', y, act('title'));
    if (!dom) addButton('YOUR BODY', -0.345, () => nav(() => { bodyFrom = 'pause'; render('body'); }), { w: 0.62, h: 0.095, x: DEV ? -0.17 : 0 });
    if (DEV) addButton('DEV', dom ? -0.3 : -0.345, () => nav(() => render('dev')), { w: 0.3, h: 0.075, x: dom ? 0 : 0.33 });
  }

  let devFrom = 'title';
  function buildDev() {
    addBackground(1.0);
    addTitle('DEV MODE', 0.415, 0.07, '#d23a1a');
    const row = (label, sub, x, y, fn, w = 0.5) => addButton(label, y, () => nav(() => { fn(); render('dev'); }), { w, h: 0.088, x, sub: `< ${sub} >` });
    const cycle = (key, list) => () => { dev[key] = list[(list.indexOf(dev[key]) + 1) % list.length]; };
    const vis = visitorList(), move = (d) => () => { dev.visitor = vis[(vis.indexOf(dev.visitor) + d + vis.length) % vis.length]; };
    addButton('<', 0.3, () => nav(() => { move(-1)(); render('dev'); }), { w: 0.13, h: 0.1, x: -0.465 });
    addButton('>', 0.3, () => nav(() => { move(1)(); render('dev'); }), { w: 0.13, h: 0.1, x: 0.465 });
    addButton('VISITOR', 0.3, () => nav(() => { dev.visitor = null; render('dev'); }), { w: 0.76, h: 0.1, sub: visitorName(dev.visitor) });
    row('NIGHT', dev.night, -0.28, 0.2, cycle('night', [1, 2, 3, 4, 5, 6, 7]));
    row('LENGTH', LENGTHS[dev.length], 0.28, 0.2, cycle('length', [20, 5, 2]));
    row('POWER CUTS', { normal: 'NORMAL', all: 'EVERY FLOOR', none: 'NEVER' }[dev.dark], -0.28, 0.1, cycle('dark', ['normal', 'all', 'none']));
    row('IMPOSTOR', { normal: 'NORMAL', first: 'FIRST FLOOR', none: 'NEVER' }[dev.impostor], 0.28, 0.1, cycle('impostor', ['normal', 'first', 'none']));
    row("CAN'T DIE", dev.immortal ? 'ON' : 'OFF', -0.28, 0.0, cycle('immortal', [true, false]));
    row('ENDLESS AMMO', dev.ammo ? 'ON' : 'OFF', 0.28, 0.0, cycle('ammo', [true, false]));
    row('EVENTS', { normal: 'NORMAL', none: 'NEVER' }[dev.events] || dev.events.toUpperCase() + ', ALWAYS', 0.28, -0.1, cycle('events', ['normal', 'button', ...KIND_NAMES, 'none']));
    row('READY GEAR', dev.ready ? 'IN HAND, LOADED' : 'IN THE BOX', -0.28, -0.1, cycle('ready', [true, false]));
    row('PASSENGERS', { normal: 'NORMAL', busy: 'BUSY, ALWAYS', none: 'QUIET' }[dev.crew], -0.28, -0.2, cycle('crew', ['normal', 'busy', 'none']));
    row('FLASHLIGHT', dev.battery ? 'BATTERY RUNS DOWN' : 'NEVER RUNS DOWN', 0.28, -0.2, cycle('battery', [true, false]));
    addButton('START TEST', -0.305, () => menu.onAction('start', { night: dev.night, dev: { ...dev } }), { w: 0.62, h: 0.11 });
    addButton('BACK', -0.41, () => nav(() => render(devFrom)), { w: 0.26, h: 0.07, x: -0.42 }); addButton('ENDINGS', -0.41, act('finale'), { w: 0.32, h: 0.07, x: -0.1 }); addButton(`MONEY +500 ($${wallet.cash})`, -0.41, () => nav(() => { wallet.add(500); render('dev'); }), { w: 0.42, h: 0.07, x: 0.3 });
  }

  /** The form somebody fills in at the end, as on the phone (phonemenu.js result). */
  function report(won, ending) {
    const s = data.stats || {}, r = data.score, c = data.beat, L = [{ row: won ? [tr('SHIFT REPORT', 'REPORTE DE TURNO'), '6:00 AM'] : [tr('END OF CONTRACT', 'AVISO DE BAJA'), `${tr('NIGHT', 'NOCHE')} ${data.night || 1}`], color: GREEN }, { rule: true }], p = data.pay;
    if (!won) L.push({ t: `${tr('FLOOR', 'PISO')} ${data.floor ?? '?'}: ${word(data.name || 'It')}`, left: true, wrap: true }, { gap: 3 }, { box: [word(data.why || 'WHAT GAVE IT AWAY'), word(data.hint || 'It was not human.')] });
    if (r) { L.push({ t: `${r.points} ${tr('POINTS', 'PUNTOS')}`, k: 2, left: true }); const n = c ? (r.points > c ? [tr(`YOU BEAT YOUR FRIEND (${c})`, `LE GANASTE A TU AMIGO (${c})`), RED] : [tr(`YOUR FRIEND STILL WINS WITH ${c}`, `TU AMIGO TE SIGUE GANANDO CON ${c}`)]) : r.record ? [tr('NEW RECORD', 'NUEVO RÉCORD'), RED] : r.best ? [tr(`BEST ${r.best}, STREAK X${r.top}`, `RÉCORD ${r.best}, RACHA X${r.top}`)] : null; if (n) L.push({ t: n[0], color: n[1], left: true }); L.push({ gap: 3 }); }
    const two = (a, x, b, y) => L.push({ row: [`${a} ${x || 0}`, `${b} ${y || 0}`] }), gone = (s.leftBehind || 0) + (s.lost || 0) + (s.kicked || 0); two(tr('SAVED', 'SALVADOS'), s.saved, tr('MONSTERS', 'MONSTRUOS'), s.blocked); two(tr('LOST', 'PERDIDOS'), gone, tr('IMPOSTORS', 'IMPOSTORES'), s.impostors);
    if (p && p.total) L.push({ rule: true }, { row: [`${tr('PAY', 'PAGA')} $${p.total}`, data.owed ? tr('IT WAITS OUTSIDE', 'TE ESPERA AFUERA') : `${tr('YOU HAVE', 'TIENES')} $${data.cash ?? 0}`], color: '#4a2f12' });
    if (ending) L.push({ gap: 2 }, { t: ending, color: '#6a5836' });
    return paper(L, 320, { mark: r && r.grade && r.grade !== '-' ? { t: r.grade, x: -34, y: won ? 0.32 : 0.6 } : !won ? { t: tr('FIRED', 'BAJA'), x: -44, y: 0.72, word: true } : null });
  }
  const share = (y) => { if (dom && data.link && data.score && data.score.points > 0) addButton('CHALLENGE A FRIEND', y, act('share', { link: data.link, points: data.score.points, night: data.night })); };

  function buildGameOver() {
    addBackground(1.1); addTitle(data.title || 'YOU LET IT IN', 0.46, 0.12, '#d01010');
    if (dom) dom.result(data, false); else put(report(false, data.tip), 0, 0.09);
    addButton('TRY AGAIN', dom ? -0.2 : -0.42, act('restart'), { w: 0.52, h: dom ? 0.105 : 0.13, x: -0.275, sub: `NIGHT ${data.night || 1}` });
    share(-0.25);
    addButton('COURTYARD', dom ? -0.255 : -0.42, act('title'), { w: 0.52, h: dom ? 0.105 : 0.13, x: 0.275 });
  }

  function buildWin() {
    addBackground(1.0);
    addTitle(`NIGHT ${data.night || 1} COMPLETE`, dom ? 0.38 : 0.41, 0.1, '#e8e0c8');
    const s = data.stats || {}, left = s.leftBehind ?? 0, text = !left && !s.lost ? tr('Nobody was left behind. The night air has never felt so good.', 'No dejaste a nadie atrás.') : left >= 3 ? tr('You can still hear them knocking. Was it worth it?', 'Todavía los oyes tocar. ¿Valió la pena?') : tr('You made it. Not everyone did.', 'Tú saliste. No todos pudieron.');
    if (dom) dom.result(data, true, { text }); else put(report(true, text), 0, 0.115);
    const y1 = dom ? -0.165 : -0.225, y2 = dom ? -0.32 : -0.38;
    if (data.finale) { addButton('WALK OUT', y1, act('explore'), { w: 0.72, h: 0.14, sub: 'THE SEVEN NIGHTS ARE OVER' }); share(-0.25); if (!data.forced) addButton('NEXT NIGHT', y2, act('nextnight'), { w: 0.6 }); return; }
    if (data.owed) { addButton('GET YOUR PAY', y1, act('explore'), { w: 0.72, h: 0.14, sub: 'IN THE COURTYARD' }); share(-0.25); return; }
    addButton('NEXT NIGHT', y1, act('nextnight'), { w: 0.8, h: 0.14, sub: `NIGHT ${(data.night || 1) + 1}` });
    share(-0.25);
    addButton('WALK OUTSIDE', y2, act('explore'), { w: 0.52, x: -0.275 });
    addButton('RECORDS', y2, toRecords('win'), { w: 0.52, x: 0.275 });
  }

  function render(s) {
    clear();
    if (s === 'dev' && screen !== 'dev') devFrom = screen;
    screen = s;
    ({ title: buildTitle, howto: buildHowTo, records: buildRecords, look: buildLook, settings: buildSettings, body: buildBody, dev: buildDev, pause: buildPause, gameover: buildGameOver, win: buildWin }[s] || buildTitle)();
  }

  let side = 1;
  function pick(raycaster) {
    if (!root.visible || !buttons.length) return null;
    root.updateMatrixWorld(true);
    const meshes = []; for (const b of buttons) meshes.push(b.face);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (hit) side = hit.object.userData.btn.steps && hit.uv && hit.uv.x < 0.33 ? -1 : 1;
    return hit ? hit.object.userData.btn : null;
  }

  const menu = {
    settings, save: saveSettings, render: (s) => render(s), body: null, // body: stance.js
    onAction: () => {},
    get visible() { return shown; }, get greeted() { return greeted; },
    /** Phone: a short answer under the text (link copied). */
    note(t) { if (dom) dom.text([{ text: t, cls: 'dim', color: '#9fd39f' }]); },
    get screen() { return screen; },
    group: root,
    show(s, d = {}) { data = d || {}; shown = true; root.visible = !dom; if (dom) dom.show(true); render(s); },
    hide() { shown = root.visible = false; if (dom) dom.show(false); setHovered(null); },
    place(pos, dir) {
      let dist = 1.1;
      if (camera && !(renderer && renderer.xr && renderer.xr.isPresenting) && camera.isPerspectiveCamera) {
        const halfW = (W + 0.1) / 2, halfH = 0.58;
        const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        dist = Math.max(1.1, halfW / (tv * camera.aspect), halfH / tv);
      }
      root.position.copy(pos).addScaledVector(dir, dist);
      root.position.y = pos.y - 0.08;
      root.lookAt(pos.x, root.position.y, pos.z);
    },
    hover(raycaster) { const b = pick(raycaster); setHovered(b); return !!b; },
    select(raycaster) {
      const b = pick(raycaster);
      if (!b) return false;
      setHovered(b);
      b.onClick(side);
      return true;
    },
    update(dt) {
      if (!root.visible) return;
      t += dt; glitchT -= dt;
      // the sign hums, and now and then it stutters
      if (glitchT < 0 && Math.random() < dt * 0.3) glitchT = 0.12;
      for (const m of flickers) m.material.opacity = glitchT > 0 && Math.random() < 0.5 ? 0.35 : 1;
    },
  };
  return menu;
}
