// The stall in the courtyard: an old woman sells what other operators left behind. Clothes only, nothing here changes the game.
//   the slate   what there is, what it costs, one big key: buy it, or put it on. Works like the board of records (point, click, tap or touch).
//   the dummy   stands beside it in your size, wearing what you are looking at. It never moves while you look at it.
// Built when a run ends in the courtyard (main.js win), thrown away with it. The table itself is painted with the rest (patio.js stand()).
import * as THREE from 'three';
import { canvasTex } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { look, SHOP, ROWS } from './look.js';
import { wallet } from './wallet.js';
import { makePlayer } from './player.js';
import { makeHumanoid, idlePose } from './humanoid.js';
import { audio } from './audio.js';
import { tr } from './platform.js';

export const STALL = { x: -2.45, z: -5.6, ry: 1.3, slate: [-0.3, 1.32, 0.02], her: [0.62, 0, -0.52], dummy: [1.12, 0.16, 0.16] };
export const SW = 208, SH = 150, WIDE = 1.12, HIGH = WIDE * SH / SW; // pixels, metres
const PER = 6, C = { bg: '#231d18', edge: '#3a2f26', text: '#d9cfae', dim: '#8d8068', head: '#f0b84a', on: '#ffe08a', got: '#8fb08a', btn: '#4a3a2a', hot: '#8a5a24', no: '#a0523c' };
const SAY = { hello: [['EVERYTHING HERE WAS SOMEBODY\'S', 'TODO ESTO ERA DE ALGUIEN'], ['YOU CAME DOWN. WELL, WELL', 'BAJASTE. MIRA NADA MAS'], ['THEY LEAVE. THE CLOTHES STAY', 'ELLOS SE VAN. LA ROPA NO']], bought: [['IT LOOKS BETTER ON YOU', 'A TI TE QUEDA MEJOR'], ['HE WILL NOT ASK FOR IT BACK', 'YA NO LO VA A PEDIR'], ['NOW IT IS YOURS. FOR NOW', 'YA ES TUYO. POR AHORA']], poor: [['COME DOWN AGAIN TOMORROW', 'BAJA OTRA VEZ MANANA'], ['I DO NOT GIVE CREDIT', 'NO FIO. NADIE REGRESA A PAGAR']] };

export function createStall({ parent, pay = 0, onChange = () => {} }) {
  const root = new THREE.Group(); root.name = 'stall'; root.position.set(STALL.x, 0, STALL.z); root.rotation.y = STALL.ry; parent.add(root);
  const tex = canvasTex(SW, SH, () => {}); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; const slate = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, HIGH), new THREE.MeshBasicMaterial({ map: tex, fog: false })); slate.name = 'slate'; slate.position.set(...STALL.slate); slate.rotation.x = -0.1; root.add(slate);
  let page = 0, sel = SHOP.findIndex((q) => !wallet.owns(q.id)), hot = [], over = null, cool = 0, t = 0, words = pay ? [`HERE. YOUR ENVELOPE: $${pay}`, `TEN. TU SOBRE: $${pay}`] : null; if (sel < 0) sel = 0; page = Math.floor(sel / PER); const pick = (a) => a[Math.floor(Math.random() * a.length)]; if (!words) words = pick(SAY.hello);
  const worn = (q) => look.now[q.k] === q.i, state = (q) => (worn(q) ? 'worn' : wallet.owns(q.id) ? 'own' : wallet.cash >= q.price ? 'buy' : 'poor');
  function draw() {
    const g = tex.image.getContext('2d'), R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, T = (s, x, y, c, o) => pixelText(g, String(s), x, y, c, o); hot = [];
    R(C.edge, 0, 0, SW, SH); R(C.bg, 3, 3, SW - 6, SH - 6); for (let i = 0; i < 34; i++) R(i % 2 ? '#28211b' : '#1f1a15', (i * 53) % (SW - 14) + 5, (i * 37) % (SH - 10) + 4, 7, 1);
    T(tr('LEFT BEHIND', 'LO QUE DEJARON'), 9, 9, C.head); T(`$${wallet.cash}`, SW - 9, 9, C.on, { align: 'right' }); R(C.edge, 7, 20, SW - 14, 1);
    SHOP.slice(page * PER, page * PER + PER).forEach((q, r) => { const i = page * PER + r, y = 24 + r * 13, s = state(q); if (i === sel) R('rgba(240,184,74,0.2)', 6, y - 1, SW - 12, 12); else if (over === 'i' + i) R('rgba(217,207,174,0.1)', 6, y - 1, SW - 12, 12); T(tr(q.name[0], q.name[1]), 11, y + 2, i === sel ? C.on : C.text); T(s === 'worn' ? tr('ON', 'PUESTO') : s === 'own' ? tr('YOURS', 'TUYO') : `$${q.price}`, SW - 11, y + 2, s === 'worn' || s === 'own' ? C.got : s === 'poor' ? C.no : C.text, { align: 'right' }); hot.push({ id: 'i' + i, x: 6, y: y - 1, w: SW - 12, h: 12 }); });
    const key = (id, x, y, w, h, s, c = C.text) => { R(over === id ? C.hot : C.btn, x, y, w, h); R('rgba(0,0,0,0.4)', x, y + h - 2, w, 2); T(s, x + w / 2, y + (h - 7) / 2, c, { align: 'center' }); hot.push({ id, x: x - 2, y: y - 2, w: w + 4, h: h + 4 }); };
    const q = SHOP[sel], s = state(q), n = Math.ceil(SHOP.length / PER); if (n > 1) key('page', 9, 105, 38, 18, `${page + 1}/${n} >`); key('go', 53, 105, SW - 62, 18, s === 'worn' ? tr('TAKE IT OFF', 'QUITARMELO') : s === 'own' ? tr('PUT IT ON', 'PONERMELO') : s === 'buy' ? `${tr('BUY', 'COMPRAR')} $${q.price}` : `${tr('YOU NEED', 'TE FALTAN')} $${q.price - wallet.cash}`, s === 'poor' ? C.no : s === 'buy' ? C.on : C.text);
    R(C.edge, 7, 129, SW - 14, 1); T(tr(words[0], words[1]), SW / 2, 135, C.dim, { align: 'center' }); tex.needsUpdate = true;
  }
  // ---- you, as a dummy: rebuilt when what it wears changes
  const box = new THREE.Group(); box.position.set(...STALL.dummy); box.rotation.y = -0.35; root.add(box); let D = null, dress = '', turn = 0.5, was = 0;
  function mannequin() { const q = SHOP[sel], n = { ...look.now, [q.k]: q.i }, key = JSON.stringify(n); if (key === dress) return; dress = key; if (D) { D.object.removeFromParent(); D.dispose(); } D = makePlayer(n); box.add(D.object); }
  // ---- her
  const h = makeHumanoid({ seed: 1910, female: true, height: 0.87, width: 1.04, skin: 0x8a5c3c, hair: 0x8a867c, hairStyle: 'hood', capColor: 0x2c2a3a, top: 'dress-shirt', shirt: 0x5a4a44, tie: false, print: 'none', jacket: 0x2c2a3a, jacketStyle: 'plain', skirt: true, pants: 0x3a2c2c, faceOpts: { age: 1, brow: 'thin', lid: 1, tired: true, lips: 0, curl: 1 } }); h.root.position.set(...STALL.her); root.add(h.root); const v = new THREE.Vector3(), w = new THREE.Vector3(); let nod = 0;
  const zone = (x, y) => hot.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) || null, under = (ray) => { slate.updateWorldMatrix(true, false); const c = ray.intersectObject(slate, false)[0]; return c && c.distance < 5 && c.uv ? zone(c.uv.x * SW, (1 - c.uv.y) * SH) : null; };
  const coins = () => { if (!audio.ready) return; const o = audio.at(slate.getWorldPosition(v), 1.2, 2); [0, 0.07, 0.16].forEach((d, i) => { audio._tone(o, audio.now + d, 0.25, { f: 2400 + i * 520, f2: 2300 + i * 500, a: 0.001, vol: 0.16 }); audio._noise(o, audio.now + d, 0.03, { type: 'highpass', f: 4000, a: 0.001, vol: 0.2 }); }); };
  function press(id) {
    if (audio.click) audio.click(); if (id === 'page') { page = (page + 1) % Math.ceil(SHOP.length / PER); sel = page * PER; } else if (id[0] === 'i') sel = Number(id.slice(1));
    else { const q = SHOP[sel], s = state(q); if (s === 'buy') { wallet.buy(q.id, q.price); look.set({ [q.k]: q.i }); words = pick(SAY.bought); nod = 1; coins(); onChange(q); } else if (s === 'own') look.set({ [q.k]: q.i }); else if (s === 'worn') look.set({ [q.k]: ROWS.find((r) => r.k === q.k).home }); else { words = pick(SAY.poor); if (audio.buzz) audio.buzz(); draw(); return true; } }
    if (id !== 'go') words = SHOP[sel].say; mannequin(); draw(); return true;
  }
  const S = {
    root, slate, draw, press, get hot() { return hot; }, get sel() { return SHOP[sel]; }, get dummy() { return D; }, get turn() { return turn; }, her: h,
    select(ray) { const z = under(ray); return z ? press(z.id) : false; },
    hover(ray) { const z = ray && under(ray), id = z ? z.id : null; if (id !== over) { over = id; draw(); } return !!z; },
    poke(p) { if (cool > 0) return false; slate.worldToLocal(v.copy(p)); if (Math.abs(v.z) > 0.035) return false; const z = zone((v.x / WIDE + 0.5) * SW, (0.5 - v.y / HIGH) * SH); if (!z) return false; cool = 0.3; return press(z.id); },
    at(id) { const q = hot.find((x) => x.id === id); return q && slate.localToWorld(new THREE.Vector3(((q.x + q.w / 2) / SW - 0.5) * WIDE, (0.5 - (q.y + q.h / 2) / SH) * HIGH, 0)); },
    refresh() { draw(); },
    /** who, gaze: your head and where it points (world), or null. */
    update(dt, who, gaze) {
      cool -= dt; t += dt; if (who) { root.getWorldPosition(w); const near = Math.hypot(who.x - w.x, who.z - w.z) < 8; h.root.visible = box.visible = near; if (!near) return; } // (nobody at the stall from the far end: cheaper, and stranger)
      idlePose(h, t * 0.7); h.armL.shoulder.rotation.set(-0.42, 0, 0.22); h.armR.shoulder.rotation.set(-0.42, 0, -0.22); h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -1.3; h.torso.rotation.x = 0.16; nod = Math.max(0, nod - dt); let yaw = 0;
      if (who) { h.root.worldToLocal(v.copy(who)); yaw = Math.max(-1.1, Math.min(1.1, Math.atan2(v.x, v.z))); } was += (yaw - was) * Math.min(1, dt * 1.6); h.head.rotation.set(0.05 + Math.sin(nod * 12) * 0.14 * Math.min(1, nod * 3), was, 0);
      if (!D) return; let seen = false; if (who && gaze) { box.getWorldPosition(w); w.y = 1.5; w.sub(who); seen = w.normalize().dot(gaze) > 0.72; if (!seen) { box.worldToLocal(v.copy(who)); turn = Math.max(-1.1, Math.min(1.1, Math.atan2(v.x, v.z))); } } // (its head: only while you look somewhere else)
      D.pose({ eye: v.set(0, D.EYE, 0), yaw: 0, look: turn, dt: 0 }); D.object.position.set(0, 0, 0);
    },
    dispose() { if (D) { D.object.removeFromParent(); D.dispose(); D = null; } root.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k of ['map', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }); root.removeFromParent(); },
  };
  mannequin(); draw(); return S;
}

/** The table, the poles, the awning and what hangs there: painted once with the courtyard. k: Paint, its frame is left as it was. */
export function stand(k, base) {
  const f = k.frame.clone(); k.frame.copy(new THREE.Matrix4().makeRotationY(STALL.ry).setPosition(STALL.x, 0, STALL.z)); const wood = 0x4a3424;
  k.b(wood, 1.7, 0.05, 0.6, -0.05, 0.8, 0); k.b(0x5a3a3a, 1.74, 0.42, 0.02, -0.05, 0.62, 0.31); for (let i = 0; i < 9; i++) k.b(i % 2 ? 0x7a6a50 : 0x3a4a50, 0.06, 0.42, 0.024, -0.85 + i * 0.2, 0.62, 0.312); for (const s of [-1, 1]) for (const z of [-0.25, 0.25]) k.b(wood, 0.05, 0.8, 0.05, -0.05 + s * 0.78, 0.4, z);
  for (const [s, z] of [[-1, -0.85], [1, -0.85], [-1, 0.42]]) k.b(wood, 0.05, z < 0 ? 2.5 : 2.2, 0.05, -0.05 + s * 0.92, z < 0 ? 1.25 : 1.1, z); for (let i = 0; i < 8; i++) k.b(i % 2 ? 0x8a7a5c : 0x5a2f2c, 0.25, 0.02, 1.55, -0.92 + i * 0.25, 2.36, -0.22, 0.23); k.b(wood, 1.9, 0.04, 0.04, -0.05, 1.95, -0.83);
  // on the rail: clothes nobody came back for
  for (const [x, c, h] of [[-0.8, 0x6a5a48, 0.8], [-0.5, 0x3c4450, 0.7], [-0.2, 0x6a2f2a, 0.85], [0.78, 0x4a4a3c, 0.75]]) { k.b(0x2a2622, 0.02, 0.08, 0.02, x, 1.92, -0.83); k.b(c, 0.26, h, 0.07, x, 1.86 - h / 2, -0.83); k.b(c, 0.1, 0.45, 0.06, x - 0.16, 1.6, -0.83, 0, 0, -0.12); k.b(c, 0.1, 0.45, 0.06, x + 0.16, 1.6, -0.83, 0, 0, 0.12); }
  // the easel, a tin of coins, candles, folded shirts, shoes in a row
  k.b(0x3a2818, WIDE + 0.07, HIGH + 0.07, 0.03, STALL.slate[0], STALL.slate[1], STALL.slate[2] - 0.022, -0.1); for (const s of [-1, 1]) k.b(wood, 0.04, 0.62, 0.04, STALL.slate[0] + s * 0.42, 1.08, -0.06, -0.12); k.cyl(0x7a7a70, 0.05, 0.08, 0.36, 0.865, 0.16); for (let i = 0; i < 3; i++) k.b([0x8a8068, 0x4a5a5c, 0x6a4038][i], 0.24, 0.045, 0.2, 0.6, 0.85 + i * 0.047, 0.05, 0, i * 0.08); for (const [x, z, h] of [[0.36, -0.14, 0.14], [0.45, -0.18, 0.09]]) { k.cyl(0xc8bc98, 0.022, h, x, 0.825 + h / 2, z); base(k, (q) => q.ball(0xffd070, 0.016, x, 0.85 + h, z, 1.8)); }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.b([0x2a2018, 0x3a2a1c, 0x1c1a1a, 0x4a3828, 0x2a2622][i], 0.07, 0.07, 0.2, -0.72 + i * 0.3 + s * 0.045, 0.035, 0.52, 0, (i * 37 % 5 - 2) * 0.05);
  k.b(0x5a4a34, 0.62, STALL.dummy[1], 0.62, STALL.dummy[0], STALL.dummy[1] / 2, STALL.dummy[2], 0, -0.35); k.b(0x3a2e20, 0.64, 0.03, 0.03, STALL.dummy[0], STALL.dummy[1] - 0.03, STALL.dummy[2] + 0.32, 0, -0.35);
  k.frame.copy(f);
}
