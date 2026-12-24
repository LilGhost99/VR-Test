// In-world menu that works in VR (laser pointer) and on flat screens (mouse).
import { TOUCH, spanish, setLang, challenge } from './platform.js';
import { createPhoneMenu } from './phonemenu.js';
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

const PX = 520;            // canvas pixels per metre (crisp in a headset)
const W = 1.2;             // panel width (m)
const FONT = '"Courier New", Courier, monospace';
const ORDER = 2000;

function canvasPlane(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  const g = c.getContext('2d');
  draw(g, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.renderOrder = ORDER + 1;
  return m;
}
function disposeTree(o) {
  o.traverse((n) => {
    if (n.geometry) n.geometry.dispose();
    if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); }
  });
}

// distressed text: draw a few jittered dark/red passes, then scratch it
function distressedText(g, text, x, y, size, color, rng = Math.random) {
  g.font = `bold ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(200,0,0,0.85)'; g.shadowBlur = size * 0.35;
  g.fillStyle = color; g.fillText(text, x, y);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(120,0,0,0.5)'; g.fillText(text, x + size * 0.04, y + size * 0.05);
  g.fillStyle = color; g.fillText(text, x, y);
  // scratches / erosion
  g.globalCompositeOperation = 'destination-out';
  const tw = g.measureText(text).width;
  for (let i = 0; i < 140; i++) {
    const sx = x - tw / 2 + rng() * tw, sy = y - size / 2 + rng() * size;
    g.fillRect(sx, sy, 1 + rng() * size * 0.12, 1 + rng() * 2.2);
  }
  g.globalCompositeOperation = 'source-over';
  // drips
  g.fillStyle = color;
  for (let i = 0; i < 9; i++) {
    const dx = x - tw / 2 + rng() * tw;
    g.fillRect(dx, y + size * 0.3, 2 + rng() * 3, size * (0.15 + rng() * 0.5));
  }
}

function fitFont(g, text, size, maxW, bold = true) {
  let s = size;
  g.font = `${bold ? 'bold ' : ''}${s}px ${FONT}`;
  while (g.measureText(text).width > maxW && s > 10) { s -= 1; g.font = `${bold ? 'bold ' : ''}${s}px ${FONT}`; }
  return s;
}

function panelBackground(w, h, accent = '#7a0c0c') {
  return canvasPlane(w, h, (g, cw, ch) => {
    const grd = g.createLinearGradient(0, 0, 0, ch);
    grd.addColorStop(0, 'rgba(14,8,8,0.94)'); grd.addColorStop(1, 'rgba(4,2,2,0.96)');
    g.fillStyle = grd; g.fillRect(0, 0, cw, ch);
    // grime noise
    for (let i = 0; i < cw * ch / 90; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '90,0,0'},${Math.random() * 0.05})`;
      g.fillRect(Math.random() * cw, Math.random() * ch, 2, 2);
    }
    // scanlines
    g.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < ch; y += 4) g.fillRect(0, y, cw, 1);
    // inner red glow border
    g.shadowColor = accent; g.shadowBlur = 26;
    g.strokeStyle = accent; g.lineWidth = 5; g.strokeRect(14, 14, cw - 28, ch - 28);
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,60,40,0.25)'; g.lineWidth = 1; g.strokeRect(24, 24, cw - 48, ch - 48);
    // blood smear in a corner
    g.fillStyle = 'rgba(110,0,0,0.35)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(cw - 60 - i * 9, 46 + i * 6, 26 - i * 3, 8, 0.4, 0, 7); g.fill(); }
  });
}

function buttonTexture(w, h, label, hover, sub) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  const g = c.getContext('2d'); const cw = c.width, ch = c.height;
  const grd = g.createLinearGradient(0, 0, 0, ch);
  if (hover) { grd.addColorStop(0, '#5a1010'); grd.addColorStop(1, '#2a0404'); }
  else { grd.addColorStop(0, '#2b2a28'); grd.addColorStop(1, '#141312'); }
  g.fillStyle = grd; g.fillRect(0, 0, cw, ch);
  // bevel
  g.fillStyle = hover ? 'rgba(255,140,120,0.35)' : 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, cw, 3); g.fillRect(0, 0, 3, ch);
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, ch - 4, cw, 4); g.fillRect(cw - 4, 0, 4, ch);
  // rivets
  g.fillStyle = hover ? '#c46a5a' : '#6d6a64';
  for (const [x, y] of [[12, 12], [cw - 14, 12], [12, ch - 14], [cw - 14, ch - 14]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
  if (hover) { g.strokeStyle = '#ff4a2a'; g.lineWidth = 3; g.shadowColor = '#ff2200'; g.shadowBlur = 14; g.strokeRect(4, 4, cw - 8, ch - 8); g.shadowBlur = 0; }
  // label
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = Math.round(ch * (sub ? 0.38 : 0.46));
  fitFont(g, label, size, cw * 0.86);
  g.fillStyle = hover ? '#fff1e0' : '#d8d2c4';
  if (hover) { g.shadowColor = '#ff3a1a'; g.shadowBlur = 10; }
  g.fillText(label, cw / 2, sub ? ch * 0.38 : ch / 2 + 1);
  g.shadowBlur = 0;
  if (sub) { fitFont(g, sub, Math.round(ch * 0.26), cw * 0.86, false); g.fillStyle = hover ? '#ffb08a' : '#ff8a1e'; g.fillText(sub, cw / 2, ch * 0.74); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  return tex;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);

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
    const bg = panelBackground(W, h); bg.renderOrder = ORDER; content.add(bg);
    // thin dark backing box so the panel reads as a physical slab
    const slab = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x050303, depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 0.9 }));
    slab.scale.set(W + 0.03, h + 0.03, 0.02); slab.position.z = -0.012; slab.renderOrder = ORDER - 1; content.add(slab);
  }

  function addTitle(text, y, size = 0.15, color = '#c21b1b', flicker = true) {
    if (dom) { dom.title(text, color === '#e8e0c8'); return null; }
    const h = size * 1.6;
    const m = canvasPlane(W - 0.06, h, (g, cw, ch) => {
      const s = fitFont(g, text, Math.round(size * PX), cw * 0.94);
      distressedText(g, text, cw / 2, ch / 2, s, color);
    });
    m.position.set(0, y, 0.002); m.renderOrder = ORDER + 2;
    content.add(m);
    if (flicker) flickers.push(m);
    return m;
  }

  // lines: [{text, size(m), color, bold}]
  function addText(lines, y, h, align = 'center') {
    if (dom) { dom.text(lines.map((l) => ({ text: l.text, color: l.color && l.size >= 0.028 ? l.color : null, cls: l.cls || (l.size >= 0.036 ? 'big' : l.size < 0.026 ? 'dim' : '') + (l.gap ? ' gap' : '') }))); return null; }
    const m = canvasPlane(W - 0.1, h, (g, cw, ch) => {
      let total = 0; for (const l of lines) total += (l.size || 0.04) * PX * 1.3 + (l.gap || 0) * PX;
      let yy = (ch - total) / 2;
      g.textBaseline = 'top';
      for (const l of lines) {
        const s = fitFont(g, l.text, Math.round((l.size || 0.04) * PX), cw * 0.94, l.bold !== false);
        g.textAlign = align; g.fillStyle = l.color || '#d8d2c4';
        if (l.glow) { g.shadowColor = l.glow; g.shadowBlur = 12; }
        g.fillText(l.text, align === 'left' ? cw * 0.04 : cw / 2, yy);
        g.shadowBlur = 0;
        yy += (l.size || 0.04) * PX * 1.3 + (l.gap || 0) * PX;
      }
    });
    m.position.set(0, y, 0.002); m.renderOrder = ORDER + 2;
    content.add(m);
    return m;
  }

  function addButton(label, y, onClick, { w = 0.62, h = 0.105, x = 0, sub = null } = {}) {
    if (dom) { const main = ['START', 'CONTINUE', 'RESUME', 'TRY AGAIN', 'NEXT NIGHT', 'GET YOUR PAY', 'WALK OUT', 'START TEST', 'TAKE THE CHALLENGE', 'DONE'].includes(label); dom.button(label, y, onClick, { sub, w, cls: main ? 'main' : label === 'DEV' || (label === 'BACK' && h < 0.08) ? 'small' : '' }); return null; }
    const texN = buttonTexture(w, h, label, false, sub), texH = buttonTexture(w, h, label, true, sub);
    const plate = new THREE.Mesh(BOX, new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 0.85 }));
    plate.scale.set(w + 0.014, h + 0.014, 0.018); plate.renderOrder = ORDER + 2;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texN, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    face.position.z = 0.0095; face.renderOrder = ORDER + 3;
    const btn = new THREE.Group(); btn.position.set(x, y, 0.012);
    btn.add(plate, face); content.add(btn);
    const b = { group: btn, face, plate, texN, texH, onClick, label };
    face.userData.btn = b; plate.userData.btn = b;
    buttons.push(b);
    return b;
  }

  function setHovered(b) {
    if (hovered === b) return;
    if (hovered) { hovered.face.material.map = hovered.texN; hovered.group.scale.setScalar(1); hovered.group.position.z = 0.012; }
    hovered = b;
    if (b) {
      b.face.material.map = b.texH; b.group.scale.setScalar(1.05); b.group.position.z = 0.03;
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
    addBackground(h);
    addTitle("DON'T LET IT IN", 0.36, 0.13);
    const T = (a, b) => (spanish() ? b : a), prog = loadProgress();
    addText([{ text: T('— 20 floors down. You never know where it stops. —', '20 pisos hacia abajo. No sabes dónde se va a parar.'), size: 0.026, color: '#9a8f86', bold: false }], 0.245, 0.05);
    let y = 0.13;
    if (challenge && !data.seen && !greeted) { // came in through a friend's link
      addText([{ text: T(`Your friend made ${challenge.beat} points on night ${challenge.night}.`, `Tu amigo hizo ${challenge.beat} puntos en la noche ${challenge.night}.`), size: 0.034, color: '#ffb060' }, { text: T('Same night, same people. Beat it.', 'Misma noche, misma gente. A ver si le ganas.'), size: 0.03, color: '#d8d2c4' }], 0.15, 0.11);
      addButton('TAKE THE CHALLENGE', -0.02, act('challenge'), { w: 0.8, h: 0.13 });
      addButton('MAIN MENU', -0.18, () => nav(() => { data.seen = greeted = true; if (!(menu.leave && menu.leave())) render('title'); }), { w: 0.5 });
      return;
    }
    if (prog.unlocked > 1) {
      addButton('CONTINUE', y, act('start', { night: prog.night }), { h: 0.12, sub: `NIGHT ${prog.night}` }); y -= 0.13;
      addButton('NEW GAME', y, act('start', { night: 1 }), { w: 0.5, h: 0.095, x: -0.28 });
      // night select: the last few unlocked nights (night 1 is NEW GAME)
      const first = Math.max(2, Math.min(prog.unlocked, NIGHTS.length) - (dom ? 5 : 2));
      const n = Math.min(prog.unlocked, NIGHTS.length) - first + 1, bw = 0.085, gap = 0.014, x0 = 0.2 + bw / 2;
      const lbl = dom ? null : canvasPlane(0.16, 0.05, (g, cw, ch) => {
        fitFont(g, 'NIGHT', Math.round(0.034 * PX), cw * 0.95); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#b8ada0'; g.fillText('NIGHT', cw / 2, ch / 2);
      });
      if (lbl) { lbl.position.set(0.105, y, 0.002); lbl.renderOrder = ORDER + 2; content.add(lbl); }
      for (let k = 0; k < n; k++) addButton(dom ? `${T('N', 'N')}${first + k}` : String(first + k), dom ? y - 0.001 : y, act('start', { night: first + k }), { w: bw, h: 0.095, x: x0 + k * (bw + gap) });
      y -= 0.12;
      addButton('HOW TO PLAY', y, () => nav(() => render('howto')), { w: 0.5, h: 0.095, x: -0.28 });
      addButton('SETTINGS', y, () => nav(() => { sure = false; render('settings'); }), { w: 0.5, h: 0.095, x: 0.28 }); y -= 0.12;
    } else {
      addButton('START', y, act('start', { night: 1 }), { h: 0.12 }); y -= 0.135;
      addButton('HOW TO PLAY', y, () => nav(() => render('howto'))); y -= 0.125;
      addButton('SETTINGS', y, () => nav(() => { sure = false; render('settings'); })); y -= 0.125;
    }
    if (renderer && renderer.xr && renderer.xr.isPresenting) { addButton('EXIT VR', y, act('exitvr'), data.hub ? { w: 0.5, h: 0.095, x: 0.28 } : {}); if (!data.hub) y -= 0.125; }
    if (data.hub) { addButton('RESUME', y, act('resume'), { w: 0.5, h: 0.095, x: -0.28 }); y -= 0.125; }
    addButton('CHARACTER', -0.37, act('look'), { w: 0.4, h: 0.075, x: DEV ? -0.37 : -0.24 }); addButton('RECORDS', -0.37, toRecords('title'), { w: 0.36, h: 0.075, x: DEV ? 0.03 : 0.2 }); if (DEV) addButton('DEV', -0.37, () => nav(() => render('dev')), { w: 0.26, h: 0.075, x: 0.36 });
    const rec = bestOf(prog.night);
    addText([{ text: `${prog.unlocked > 1 ? T(`Nights survived: ${prog.unlocked - 1}   ·   `, `Noches superadas: ${prog.unlocked - 1}   ·   `) : ''}${rec ? T(`Best on night ${prog.night}: ${rec}`, `Tu récord en la noche ${prog.night}: ${rec}`) : T('Headphones recommended', 'Usa audífonos')}`, size: 0.022, color: '#6f665e', bold: false }], -0.44, 0.05);
  }

  function buildHowTo() {
    const h = 1.0;
    addBackground(h);
    addTitle('HOW TO PLAY', 0.39, 0.085, '#d23a1a');
    if (dom) dom.how();
    else addText([
      { text: 'Someone walks up to the doors. Let HUMANS in.', size: 0.034, color: '#e8e0c8' },
      { text: 'If it is NOT human, press CLOSE.', size: 0.034, color: '#ff8a1e', glow: '#802000', gap: 0.015 },
      { text: 'CLOSE: touch it, or point + pull the trigger', size: 0.029, color: '#b8ada0' },
      { text: 'Left stick: walk     Right stick: turn', size: 0.029, color: '#b8ada0' },
      { text: 'B / Y: pause         (PC: WASD, click, Esc)', size: 0.029, color: '#b8ada0' },
      { text: 'Your hands push and hit people (PC: right click, Q)', size: 0.0255, color: '#b8ada0', gap: 0.01 },
      { text: 'From NIGHT 2: open the RED BOX. KEEP THE GRIP SQUEEZED', size: 0.0255, color: '#b8ada0' },
      { text: 'to hold the revolver; let go and it drops in the holster. A', size: 0.0255, color: '#b8ada0' },
      { text: 'opens it, bring it the rounds, A shuts it. (PC: click, R, G)', size: 0.0255, color: '#b8ada0' },
      { text: 'Grip at your hip draws it. At your chest: the light (PC: T)', size: 0.0255, color: '#b8ada0' },
      { text: 'A shot throws a monster back. It never dies. People do.', size: 0.0255, color: '#d8c39a' },
      { text: 'Someone inside is wrong? Shoot it. When the doors open, point', size: 0.0255, color: '#d8c39a' },
      { text: 'at the body, squeeze a grip, throw it out, let go. (PC: hold E)', size: 0.0255, color: '#d8c39a', gap: 0.01 },
      { text: 'From NIGHT 4: the power fails. The flashlight is in the', size: 0.0255, color: '#b8ada0' },
      { text: 'red box: X (PC: F). One battery for the whole night.', size: 0.0255, color: '#b8ada0', gap: 0.01 },
      { text: 'Passengers get off where they live. They can be wrong. Or lie.', size: 0.0255, color: '#b8ada0' },
      { text: 'Look closely. Some of them are very good at it.', size: 0.0255, color: '#a33', bold: false },
    ], 0.0085, 0.66);
    addButton('BACK', -0.395, () => nav(() => render('title')), { w: 0.4, x: -0.28 }); addButton('WATCH THE ARRIVAL', -0.395, act('arrival'), { w: 0.52, x: 0.24 });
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
    if (!dom) addText(L.length ? top.map((q) => ({ text: line(q), size: 0.036, cls: 'mono', color: mine && q[0].id === mine.id ? '#ffe08a' : q[0].r ? '#7fc6d6' : q[1] === 0 ? '#f3c95a' : '#d8d2c4' })) : [{ text: T('Nobody yet. Survive a night.', 'Aún no hay nadie. Sobrevive una noche.'), size: 0.036 }], 0.03, 0.56);
    const xr = renderer && renderer.xr && renderer.xr.isPresenting;
    if (!xr) addButton('YOUR NAME', -0.3, () => nav(() => { const s = window.prompt(T('Three letters or numbers:', 'Tres letras o números:'), records.name); if (s != null) records.sign(s); render('records'); }), { w: 0.5, h: 0.09, sub: `< ${records.name} >` });
    addButton('BACK', -0.41, () => nav(() => render(from)), { w: 0.4, h: 0.09 });
  }
  const toRecords = (s) => () => nav(() => { from = s; render('records'); });

  let sure = false, greeted = false;
  function buildSettings() {
    const h = 1.0;
    addBackground(h);
    addTitle('SETTINGS', 0.39, 0.085, '#d23a1a');
    const speedName = { 0.8: 'SLOW', 1.2: 'NORMAL', 1.7: 'FAST' };
    let y = 0.235;
    addButton('NIGHT LENGTH', y, () => nav(() => {
      settings.floors = settings.floors === 10 ? 20 : settings.floors === 20 ? 30 : 10; saveSettings(); render('settings');
    }), { w: 0.7, h: 0.105, sub: `< ${LONG[settings.floors]} >` }); y -= 0.12;
    if (dom) addButton('LOOK SPEED', y, () => nav(() => { settings.look = settings.look === 0.7 ? 1 : settings.look === 1 ? 1.5 : 0.7; saveSettings(); render('settings'); }), { sub: `< ${{ 0.7: 'SLOW', 1: 'NORMAL', 1.5: 'FAST' }[settings.look]} >` });
    if (dom) y += 0.12; // (two to a row on a phone)
    else addButton('TURNING', y, () => nav(() => { settings.snapTurn = !settings.snapTurn; saveSettings(); render('settings'); }),
      { w: 0.7, h: 0.105, sub: `< ${settings.snapTurn ? 'SNAP' : 'SMOOTH'} >` }); y -= 0.12;
    addButton('WALK SPEED', y, () => nav(() => {
      settings.moveSpeed = settings.moveSpeed === 0.8 ? 1.2 : settings.moveSpeed === 1.2 ? 1.7 : 0.8; saveSettings(); render('settings');
    }), { w: 0.7, h: 0.105, sub: `< ${speedName[settings.moveSpeed] || 'NORMAL'} >` }); y -= 0.12;
    addButton('VIBRATION', y, () => nav(() => {
      settings.vibration = settings.vibration === 'full' ? 'off' : settings.vibration === 'off' ? 'low' : 'full'; saveSettings(); render('settings');
    }), { w: 0.7, h: 0.105, sub: `< ${settings.vibration.toUpperCase()} >` });
    if (dom) addButton('LANGUAGE', y, () => nav(() => { setLang(spanish() ? 'en' : 'es'); render('settings'); }), { sub: `< ${spanish() ? 'ESPAÑOL' : 'ENGLISH'} >` });
    addButton('YOUR BODY', dom ? 0.05 : -0.245, () => nav(() => { bodyFrom = 'settings'; render('body'); }), { w: 0.7, h: 0.105, sub: dom ? null : 'STANDING, SEATED, HEIGHT' });
    addButton('BACK', -0.38, () => nav(() => render('title')), { w: 0.4, x: -0.28 });
    addButton(sure ? 'YES, ERASE IT ALL' : 'START FROM ZERO', -0.38, () => { if (sure) { sure = false; menu.onAction('reset'); } else nav(() => { sure = true; render('settings'); }); }, { w: 0.56, x: 0.24, sub: sure ? 'NIGHTS, RECORDS, MONEY' : null }); // (asks once)
  }

  // Standing or seated, how tall, and where the front is. The very first thing in VR; then in the settings and in the pause.
  let bodyFrom = 'settings';
  function buildBody() {
    const b = menu.body, first = !!data.first, vr = b && b.vr, tall = b ? `${b.tall.toFixed(2)} M` : '', again = (f) => () => nav(() => { f(); render('body'); });
    addBackground(1.0); addTitle(first ? 'HOW DO YOU PLAY?' : 'YOUR BODY', 0.39, 0.085, '#d23a1a');
    if (dom) { addButton('HEIGHT', 0.1, (d) => nav(() => { b.step(d || 1); render('body'); }), { sub: `< ${tall} >` }); addText([{ text: 'How high you see from.', size: 0.026 }], 0, 0.05); }
    else {
      if (vr) {
        addButton('STANDING', 0.225, again(() => b.set(false)), { w: 0.52, h: 0.13, x: -0.28, sub: b.sit ? ' ' : '* THIS ONE *' }); addButton('SEATED', 0.225, again(() => b.set(true)), { w: 0.52, h: 0.13, x: 0.28, sub: b.sit ? '* THIS ONE *' : ' ' });
        addText((b.sit ? ['You see as if you were standing.', 'Moved? Press SEATED again.'] : ['In a chair? Sit down first,', 'look straight ahead, then press SEATED.']).map((text) => ({ text, size: 0.031, color: '#d8ccb8', bold: false })), 0.108, 0.09);
      } else addText([{ text: 'Standing or seated?', size: 0.031, color: '#d8ccb8', bold: false }, { text: 'You choose it in VR, with the headset on.', size: 0.031, color: '#d8ccb8', bold: false }], 0.22, 0.1);
      const y = vr ? 0.0 : 0.06; addButton('-', y, again(() => b.step(-1)), { w: 0.16, h: 0.11, x: -0.42 }); addButton('+', y, again(() => b.step(1)), { w: 0.16, h: 0.11, x: 0.42 }); addText([{ text: 'HEIGHT IN THE GAME', size: 0.03, color: '#9a8f86' }, { text: tall, size: 0.05, color: '#e8e0c8' }], y, 0.11);
      if (vr) addButton('CENTER ME', -0.135, act('center'), { w: 0.62, h: 0.11, sub: 'WHERE YOU LOOK NOW IS THE FRONT' });
      addText([{ text: 'CLOSE should be at chest height.', size: 0.03, color: '#a89c8a', bold: false }], vr ? -0.24 : -0.08, 0.05);
    }
    if (first) addButton('DONE', -0.37, act('body'), { w: 0.6, h: 0.12 }); else addButton('BACK', -0.38, () => nav(() => render(bodyFrom)), { w: 0.4 });
  }

  function buildPause() {
    const h = 0.78;
    addBackground(h);
    addTitle('PAUSED', 0.27, 0.1, '#c21b1b');
    if (dom) dom.away(); else addText([{ text: `NIGHT ${data.night || 1}`, size: 0.03, color: '#9a8f86' }], 0.168, 0.045);
    let y = 0.08;
    addButton('RESUME', y, act('resume'), dom ? { sub: `NIGHT ${data.night || 1}` } : {}); y -= 0.13;
    addButton('RESTART', y, act('restart')); if (!dom) y -= 0.13;
    addButton('COURTYARD', y, act('title'));
    if (!dom) addButton('YOUR BODY', -0.3, () => nav(() => { bodyFrom = 'pause'; render('body'); }), { w: 0.42, h: 0.075, x: DEV ? -0.2 : 0 });
    if (DEV) addButton('DEV', -0.3, () => nav(() => render('dev')), { w: 0.3, h: 0.075, x: dom ? 0 : 0.22 });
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

  /** Points first, then what they come from. */
  function statsLines(s = {}) {
    const T = (x, y) => (spanish() ? y : x), r = data.score, c = data.beat;
    return [
      ...(r ? [{ text: `${r.points} ${T('POINTS', 'PUNTOS')}${r.grade !== '-' ? `   ${T('GRADE', 'NOTA')} ${r.grade}` : ''}`, size: 0.045, color: '#ffb060' }] : []),
      ...(r && c ? [{ text: r.points > c ? T(`YOU BEAT YOUR FRIEND (${c})`, `LE GANASTE A TU AMIGO (${c})`) : T(`Your friend still wins with ${c}`, `Tu amigo te sigue ganando con ${c}`), size: 0.03, color: r.points > c ? '#9fd39f' : '#e07a5a' }]
        : r && (r.record || r.best) ? [{ text: r.record ? T('NEW RECORD', 'NUEVO RÉCORD') : T(`Best: ${r.best}   Longest streak: x${r.top}`, `Récord: ${r.best}   Racha más alta: x${r.top}`), size: 0.028, color: r.record ? '#9fd39f' : '#c9b78a' }] : []),
      { text: T(`Saved: ${s.saved ?? 0}   Left behind: ${s.leftBehind ?? 0}   Stopped: ${s.blocked ?? 0}`, `Salvados: ${s.saved ?? 0}   Abandonados: ${s.leftBehind ?? 0}   Monstruos: ${s.blocked ?? 0}`), size: 0.028, color: (s.leftBehind ?? 0) ? '#e0a07a' : '#9fd39f' },
      ...(s.lost || s.impostors || s.kicked ? [{ text: T(`Taken: ${s.lost ?? 0}   Impostors caught: ${s.impostors ?? 0}   Humans shot: ${s.kicked ?? 0}`, `Se los llevaron: ${s.lost ?? 0}   Impostores: ${s.impostors ?? 0}   Inocentes: ${s.kicked ?? 0}`), size: 0.026, color: '#c9b78a' }] : []),
    ];
  }
  /** The envelope. */
  const envelope = () => { const p = data.pay; if (!p || (!p.total && !data.score)) return []; const T = (x, y) => (spanish() ? y : x); return p.total ? [{ text: `${T('PAY', 'PAGA')} $${p.total}   ${data.owed ? T('WAITING OUTSIDE', 'TE ESPERA AFUERA') : `${T('YOU HAVE', 'TIENES')} $${data.cash ?? 0}`}`, size: 0.034, color: '#f0d070' }] : []; };
  const share = (y) => { if (dom && data.link && data.score && data.score.points > 0) addButton('CHALLENGE A FRIEND', y, act('share', { link: data.link, points: data.score.points, night: data.night })); };

  function buildGameOver() {
    const h = 1.02;
    addBackground(h);
    addTitle(data.title || 'YOU LET IT IN', 0.37, 0.12, '#d01010');
    if (dom) dom.result(data, false); else addText([
      { text: `${spanish() ? 'Piso' : 'Floor'} ${data.floor ?? '?'}   —   ${data.name || 'It'}`, size: 0.036, color: '#e8e0c8' },
    ], 0.235, 0.07);
    // hint box
    const hint = dom ? null : canvasPlane(W - 0.14, 0.13, (g, cw, ch) => {
      g.fillStyle = 'rgba(80,10,0,0.55)'; g.fillRect(0, 0, cw, ch);
      g.strokeStyle = '#ff8a1e'; g.lineWidth = 3; g.strokeRect(2, 2, cw - 4, ch - 4);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      fitFont(g, data.why || 'WHAT GAVE IT AWAY', Math.round(0.022 * PX), cw * 0.9);
      g.fillStyle = '#c9a080'; g.fillText(data.why || 'WHAT GAVE IT AWAY', cw / 2, ch * 0.27);
      const t = data.hint || 'It was not human.';
      fitFont(g, t, Math.round(0.034 * PX), cw * 0.93);
      g.fillStyle = '#ffb060'; g.shadowColor = '#ff4000'; g.shadowBlur = 10;
      g.fillText(t, cw / 2, ch * 0.66); g.shadowBlur = 0;
    });
    if (hint) { hint.position.set(0, 0.11, 0.002); hint.renderOrder = ORDER + 2; content.add(hint); }
    if (!dom) addText([...statsLines(data.stats), ...envelope()], -0.07, 0.22);
    addButton('TRY AGAIN', dom ? -0.2 : -0.255, act('restart'), { w: 0.5, x: -0.28, sub: `NIGHT ${data.night || 1}` });
    share(-0.25);
    addButton('COURTYARD', -0.255, act('title'), { w: 0.5, x: 0.28 });
    if (dom) return;
    // data.tip: what the flashlight showed (or would have shown)
    addText([data.tip ? { text: data.tip, size: 0.025, color: '#c9a080', bold: false } : { text: data.title ? ' ' : 'It is still in the elevator with you.', size: 0.02, color: '#5a1a1a', bold: false }], -0.42, 0.05);
  }

  function buildWin() {
    const h = 1.0;
    addBackground(h);
    addTitle(`NIGHT ${data.night || 1} COMPLETE`, 0.38, 0.1, '#e8e0c8', true);
    if (!dom) addText([{ text: spanish() ? '6:00 AM. Saliste vivo.' : '6:00 AM.  You made it out.', size: 0.032, color: '#b8ada0' }], 0.285, 0.06);
    const s = data.stats || {};
    let ending;
    if ((s.leftBehind ?? 0) === 0 && !s.lost) ending = { text: 'Nobody was left behind. The night air has never felt so good.', color: '#9fd39f' };
    else if (s.leftBehind >= 3) ending = { text: 'You can still hear them knocking. Was it worth it?', color: '#d01010' };
    else ending = { text: 'You made it. Not everyone did.', color: '#d8b890' };
    if (spanish()) ending.text = { '#9fd39f': 'No dejaste a nadie atrás.', '#d01010': 'Todavía los oyes tocar. ¿Valió la pena?', '#d8b890': 'Tú saliste. No todos pudieron.' }[ending.color];
    if (dom) dom.result(data, true, ending); else addText([...statsLines(s), ...envelope(), { text: ' ', size: 0.012 }, { text: ending.text, size: 0.026, color: ending.color, bold: false }], 0.07, 0.32);
    if (data.finale) { addButton('WALK OUT', -0.165, act('explore'), { w: 0.62, h: 0.12, sub: 'THE SEVEN NIGHTS ARE OVER' }); share(-0.25); if (!data.forced) addButton('NEXT NIGHT', -0.32, act('nextnight'), { w: 0.6 }); return; }
    if (data.owed) { addButton('GET YOUR PAY', -0.165, act('explore'), { w: 0.62, h: 0.12, sub: 'IN THE COURTYARD' }); share(-0.25); return; }
    addButton('NEXT NIGHT', -0.165, act('nextnight'), { w: 0.62, h: 0.12, sub: `NIGHT ${(data.night || 1) + 1}` });
    share(-0.25);
    addButton('WALK OUTSIDE', -0.32, act('explore'), { w: 0.6, x: -0.27 });
    addButton('RECORDS', -0.32, toRecords('win'), { w: 0.5, x: 0.31 });
  }

  function render(s) {
    clear();
    if (s === 'dev' && screen !== 'dev') devFrom = screen;
    screen = s;
    ({ title: buildTitle, howto: buildHowTo, records: buildRecords, look: buildLook, settings: buildSettings, body: buildBody, dev: buildDev, pause: buildPause, gameover: buildGameOver, win: buildWin }[s] || buildTitle)();
  }

  const _v = new THREE.Vector3();
  function pick(raycaster) {
    if (!root.visible || !buttons.length) return null;
    root.updateMatrixWorld(true);
    const meshes = []; for (const b of buttons) meshes.push(b.face);
    const hit = raycaster.intersectObjects(meshes, false)[0];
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
        const halfW = (W + 0.1) / 2, halfH = 0.56;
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
      b.onClick();
      return true;
    },
    update(dt) {
      if (!root.visible) return;
      t += dt; glitchT -= dt;
      // title flicker: mostly steady, occasional stutter
      let k = 0.88 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 23.1) * 0.03;
      if (glitchT < 0 && Math.random() < dt * 0.6) glitchT = 0.12;
      if (glitchT > 0) k = Math.random() < 0.5 ? 0.25 : 1;
      for (const m of flickers) {
        m.material.opacity = k;
        m.position.x = glitchT > 0 ? (Math.random() - 0.5) * 0.012 : 0;
      }
      if (hovered) hovered.plate.material.opacity = 0.7 + Math.sin(t * 8) * 0.15;
    },
  };
  return menu;
}
