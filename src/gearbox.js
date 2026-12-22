// The supply box: an old emergency cabinet on the left wall of the cabin, just inside the doors. Its lid lifts up and
// lies back against the wall. What is inside comes from game.features (ITEMS below), so a new item only needs an entry
// there and a place. Nothing can be lost: an item is either in its place or in the hand it belongs to
// (revolver right, everything else left), and a loose round is in the block, in the hand or in a chamber.
//
//   VR   grip at the lid lifts it, touching it or point + trigger pops it open. Grip (or point + trigger) on an item
//        takes it, and it stays in the hand without holding anything. Grip at its empty place puts it back.
//        A (right) swings the cylinder out / in; a round brought to it goes in; a flick of the wrist or the trigger shuts it.
//        The revolver is the exception: it is in the right hand only while the grip is squeezed. Let go and it drops into
//        the holster at your right hip (or back in the box, at its place); grip at the hip draws it. Grip at your chest (or
//        left stick click) clips / takes the torch, which keeps shining where you look.
//   PC   G = holster, T = torch on the chest; click the lid / an item / its empty place; click the rounds to load them; R swings the cylinder.
//
// The box is fixed to the cabin (elev.group) in axes parallel to the world's: x = out from the wall, y = up, z = along it.
import * as THREE from 'three';
import { mat, canvasTex, PAL, css, makeRng } from './psx.js';
import { regions, lathe, block, merge, toGeometry, Posed } from './lowpoly.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { pixelText } from './cabin/panel.js';
import { createAmmo, TRAY } from './ammo.js';
import { sfx } from './sfx_gear.js';
import { how, tr } from './platform.js';
import { BATTERY } from './flashlight.js';

export const BOX = { x: -1.0, y: 1.02, z: -0.61, D: 0.125, H: 0.36, W: 0.38, lip: 0.035 }; // (z: centre; nothing else hangs there)
const { D, H, W, lip } = BOX, LH = H - lip, LID_OPEN = 2.93;
const GUN_AT = new THREE.Vector3(0.05, 0.262, 0.055), TORCH_AT = new THREE.Vector3(0.062, 0.058, 0.09), NOTE_AT = new THREE.Vector3(0.067, 0.15, 0.0);
const roundAt = (i) => [0.062, 0.034, -0.052 - i * 0.0215];

/** What the night puts in the box. need(features) -> is it there; c, r: where a hand reaches for it;
 *  box: the thing itself, what a pointer hits first; area: around it (a near miss). */
const ITEMS = {
  note: { need: (f) => !f.gun && !f.flashlight, c: [0.05, 0.22, 0], r: 0.14, box: [0.05, 0.15, -0.075, 0.085, 0.34, 0.075], area: [0, 0.148, -0.09, D, 0.345, 0.09] },
  gun: { need: (f) => !!f.gun, c: [0.05, 0.24, 0.01], r: 0.13, box: [0.03, 0.16, -0.13, 0.075, 0.33, 0.115], area: [0, 0.15, -0.175, D + 0.01, 0.345, 0.175] },
  rounds: { need: (f) => !!f.gun, c: [0.062, 0.055, -0.1], r: 0.1, box: [0.048, 0.02, -0.175, 0.078, 0.078, -0.04], area: [0, 0.01, -0.18, D + 0.01, 0.145, -0.035] },
  torch: { need: (f) => !!f.flashlight, c: [0.062, 0.06, 0.075], r: 0.1, box: [0.035, 0.02, -0.03, 0.095, 0.105, 0.17], area: [0, 0.01, -0.035, D + 0.01, 0.145, 0.18] },
};

// ---------------------------------------------------------------- paint
const A = { out: [0, 0, 95, 81], in: [96, 0, 95, 81], back: [0, 84, 91, 86], red: [96, 84, 32, 32], inner: [130, 84, 24, 32], wood: [96, 118, 32, 12], dark: [130, 118, 8, 8], steel: [140, 118, 12, 12], lamp: [96, 132, 8, 8], felt: [106, 132, 16, 8], note: [160, 84, 70, 94] };
const R = regions(256, 180, A);
const E = { red: '#7a2a20', redLt: '#93392c', redDk: '#561b14', cream: '#c4bc9c', creamDk: '#a49c7e', ink: css(PAL.ink), steel: '#767c74', steelLt: '#9aa094', steelDk: '#4a4f49', rust: css(PAL.rust), rustDk: '#553522', olive: '#3d4434', oliveLt: '#4a5240', oliveDk: '#2c3226' };

function paint(g, f) {
  const rng = makeRng(77), p = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  g.clearRect(0, 0, 256, 180); p(E.red, 0, 0, 256, 180);
  const chips = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const a = x + Math.floor(rng() * (w - 4)), b = y + Math.floor(rng() * (h - 4)); p(E.steel, a, b, 2 + Math.floor(rng() * 3), 1); p(E.rust, a, b + 1, 1 + Math.floor(rng() * 3), 1); } };
  // lid, outside: red enamel, cream label, worn round the handle
  p(E.redLt, 0, 0, 95, 2); p(E.redDk, 0, 78, 95, 3); p(E.redLt, 0, 0, 2, 81); p(E.redDk, 93, 0, 2, 81);
  p(E.redLt, 6, 6, 30, 1); p(E.redDk, 70, 60, 14, 1); chips(4, 4, 88, 74, 9);
  p(E.creamDk, 11, 15, 73, 34); p(E.cream, 11, 15, 73, 32); p(E.red, 13, 17, 69, 1); p(E.red, 13, 44, 69, 1);
  pixelText(g, 'EMERGENCY', 48, 21, E.redDk, { align: 'center' }); pixelText(g, 'SUPPLIES', 48, 32, E.redDk, { align: 'center' });
  p(E.rust, 11, 44, 3, 3); p(E.rustDk, 81, 15, 3, 2);
  g.fillStyle = E.cream; for (let i = 0; i < 5; i++) { g.fillRect(47 - i, 53 + i, 2 + i * 2, 1); } pixelText(g, 'LIFT', 48, 60, E.cream, { font: '3x5', align: 'center' });
  p(E.steel, 30, 70, 35, 3); p(E.steelDk, 34, 73, 26, 1); // enamel gone where hands took hold
  // lid, inside: a card with the instructions. Painted upside down: the lid is read when it lies back against the wall.
  g.save(); g.translate(96 + 95, 81); g.rotate(Math.PI);
  p(E.redDk, 0, 0, 95, 81); p(E.red, 2, 2, 91, 77); p(E.creamDk, 5, 7, 85, 69); p(E.cream, 5, 7, 85, 67);
  const line = (t, y, big = false, c = E.ink) => pixelText(g, t, 47, y, c, { font: big ? '5x7' : '3x5', align: 'center' });
  if (f.gun) {
    line(tr('REVOLVER', 'PISTOLA'), 11, true, E.redDk); line(how('OPEN: A / PC: R', 'TAP THE ROUNDS HERE', 'TOCA LAS BALAS'), 21); line(how('ROUNDS GO IN BEHIND', 'THEN: SHUT GUN', 'LUEGO: CERRAR PISTOLA'), 28); line(how('SHUT IT. THEN PULL', 'ONE SHOT EACH', 'UN TIRO CADA UNA'), 35);
    if (f.flashlight) { p(E.creamDk, 9, 43, 77, 1); line(how('FLASHLIGHT: X', 'FLASHLIGHT', 'LINTERNA'), 47, true, E.redDk); line(tr('WEAK? ITS CLIPS CHARGE IT', 'AQUI SE CARGA'), 57); }
    line(how('GRIP HERE: PUT BACK', 'TAP ITS PLACE:', 'TOCA SU LUGAR'), 63, false, E.rustDk); line(how('GUN: KEEP GRIP HELD', 'PUT IT BACK', 'PARA GUARDARLA'), 69, false, E.rustDk);
  } else { line('NIGHT STAFF', 13, true, E.redDk); line('REVOLVER    ISSUED: 0', 27); line('FLASHLIGHT  ISSUED: 0', 35); line('IF YOU NEED THIS BOX', 50); line('YOU WILL KNOW.', 57); }
  g.restore();
  // back board: olive felt with the outline of everything that belongs there, whether it was issued tonight or not
  const [bx, by] = A.back, X = (z) => bx + (0.182 - z) / 0.004, Y = (y) => by + (0.352 - y) / 0.004;
  p(E.olive, bx, by, 91, 86); for (let y = 0; y < 86; y += 2) for (let x = (y / 2) % 2; x < 91; x += 4) p(E.oliveLt, bx + x, by + y, 1, 1);
  const shape = (pts, dz, dy, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([z, y], i) => g[i ? 'lineTo' : 'moveTo'](Math.round(X(z + dz)), Math.round(Y(y + dy)))); g.fill(); };
  const gunS = [[-0.186, 0.052], [-0.186, 0.066], [0.0, 0.066], [0.02, 0.058], [0.04, 0.012], [0.04, -0.03], [0.057, -0.085], [0.05, -0.105], [0.006, -0.1], [0.004, -0.06], [-0.01, -0.018], [-0.018, -0.03], [-0.042, -0.024], [-0.046, 0.0], [-0.08, 0.0], [-0.085, 0.03], [-0.13, 0.034]];
  shape(gunS, GUN_AT.z, GUN_AT.y, E.oliveDk);
  shape([[-0.125, 0.022], [-0.125, -0.022], [0.012, -0.022], [0.03, -0.034], [0.08, -0.034], [0.08, 0.056], [0.03, 0.056], [0.012, 0.022]], TORCH_AT.z, TORCH_AT.y, E.oliveDk);
  p(E.oliveDk, bx, by, 91, 3); p('rgba(12,14,10,0.35)', bx, by + 52, 91, 5); // shade under the top and the shelf
  p(E.red, ...A.red); chips(...A.red, 5); p(E.redLt, A.red[0], A.red[1], 32, 2); p(E.redDk, A.red[0], A.red[1] + 28, 32, 4);
  p('#5a241b', ...A.inner); p('#6a2c22', A.inner[0], A.inner[1], 24, 4); p('#421711', A.inner[0], A.inner[1] + 24, 24, 8);
  p('#6b4c30', ...A.wood); p('#7d5b3b', A.wood[0], A.wood[1], 32, 2); p('#533a24', A.wood[0], A.wood[1] + 9, 32, 3); p('#5c4129', A.wood[0] + 4, A.wood[1] + 5, 20, 1);
  p('#17150f', ...A.dark); p(E.steel, ...A.steel); p(E.steelLt, A.steel[0], A.steel[1], 12, 3); p(E.steelDk, A.steel[0], A.steel[1] + 9, 12, 3);
  p('#8a5418', ...A.lamp); p('#e3962f', A.lamp[0] + 2, A.lamp[1] + 1, 4, 4); p(E.oliveDk, ...A.felt);
  // night 1's note
  const [nx, ny, nw, nh] = A.note; p('#cdc6a8', nx, ny, nw, nh); p('#aaa284', nx, ny + nh - 2, nw, 2); p('#aaa284', nx + nw - 2, ny, 2, nh); p('#b8b094', nx, ny + 46, nw, 1); p('#bfb798', nx + 35, ny, 1, nh);
  pixelText(g, 'NIGHT SHIFT', nx + nw / 2, ny + 5, '#6e1f18', { align: 'center' });
  ['SOMETHING RIDES', 'WITH YOU SOME', 'NIGHTS. SEE WHO', 'GETS ON. WATCH', 'WHO BLINKS.', '', 'NOTHING IN HERE', 'FOR YOU TONIGHT.', 'LOOK AGAIN', 'TOMORROW.'].forEach((l, i) => pixelText(g, l, nx + 2, ny + 18 + i * 6.4 | 0, '#3a3528', { font: '3x5' }));
  pixelText(g, '-1408', nx + nw - 5, ny + nh - 10, '#8a2c22', { font: '3x5', align: 'right' });
}

// ---------------------------------------------------------------- model
function caseParts() {
  const t = 0.008, z0 = -W / 2, z1 = W / 2, out = [];
  out.push(block(0, 0, z0, D, t, z1, R.red, { py: R.inner, nx: null }));                          // bottom, top, sides
  out.push(block(0, H - t, z0, D, H, z1, R.red, { ny: R.inner, nx: null }));
  out.push(block(0, t, z0, D, H - t, z0 + t, R.red, { pz: R.inner, nx: null, py: null, ny: null }));
  out.push(block(0, t, z1 - t, D, H - t, z1, R.red, { nz: R.inner, nx: null, py: null, ny: null }));
  out.push(block(0, t, z0 + t, 0.006, H - t, z1 - t, R.back, { nx: null, py: null, ny: null, pz: null, nz: null }));
  out.push(block(D - 0.006, t, z0 + t, D, lip, z1 - t, R.red, { nx: R.inner, ny: null, pz: null, nz: null })); // front lip
  out.push(block(0.006, 0.143, z0 + t, 0.1, 0.149, z1 - t, R.inner, { nx: null, pz: null, nz: null, px: R.steel })); // shelf
  // the block the rounds stand in
  const a = roundAt(0)[2] + 0.014, b = roundAt(TRAY - 1)[2] - 0.014;
  out.push(block(0.042, t, b, 0.082, 0.03, a, R.wood, { ny: null }));
  for (let i = 0; i < TRAY; i++) { const [x, , z] = roundAt(i); const d = lathe([[0.0304, 0.0074], [0.0302, 0.0074]], 8, R.dark, { caps: [R.dark, null] }); for (let k = 0; k < d.P.length; k += 3) { const [px, py, pz] = [d.P[k], d.P[k + 1], d.P[k + 2]]; d.P[k] = x + py; d.P[k + 1] = pz; d.P[k + 2] = z + px; } out.push(d); } // (axis up)
  // pegs under the barrel and behind the trigger guard; two clips for the torch
  const G = GUN_AT;
  out.push(block(0.006, G.y + 0.0265, G.z - 0.142, 0.062, G.y + 0.0345, G.z - 0.134, R.steel, { nx: null })); out.push(block(0.056, G.y + 0.0265, G.z - 0.142, 0.062, G.y + 0.046, G.z - 0.134, R.steel));
  out.push(block(0.006, G.y - 0.036, G.z - 0.028, 0.062, G.y - 0.0285, G.z - 0.02, R.steel, { nx: null })); out.push(block(0.056, G.y - 0.036, G.z - 0.028, 0.062, G.y - 0.016, G.z - 0.02, R.steel));
  for (const z of [TORCH_AT.z - 0.09, TORCH_AT.z - 0.015]) { out.push(block(0.03, t, z - 0.005, 0.094, 0.04, z + 0.005, R.felt, { ny: null })); for (const x of [0.036, 0.0835]) out.push(block(x, 0.04, z - 0.005, x + 0.005, 0.062, z + 0.005, R.steel, { ny: null })); }
  // lamp and latch plate on the lip, hinge along the top
  out.push(lathe([[0.012, 0.004], [0.009, 0.008], [0, 0.0085]], 6, R.lamp, { caps: [R.lamp, null] })); const l = out[out.length - 1];
  for (let k = 0; k < l.P.length; k += 3) { const [px, py, pz] = [l.P[k], l.P[k + 1], l.P[k + 2]]; l.P[k] = D + pz; l.P[k + 1] = 0.018 + py; l.P[k + 2] = 0.15 - px; }
  out.push(block(D, 0.008, -0.02, D + 0.004, 0.033, 0.02, R.steel, { nx: null }));
  out.push(lathe([[z1 - 0.03, 0.0055], [z0 + 0.03, 0.0055]], 6, R.steel, { cx: D + 0.002, cy: H + 0.0035 }));
  return merge(...out);
}
function lidPart() { // hangs from the hinge at the origin
  const z = W / 2 - 0.002, y = -LH + 0.002, t = 0.007, rim = 0.012, o = [];
  o.push(block(0, y, -z, t, 0, z, R.red, { px: R.out, nx: R.in }));
  o.push(block(t, -rim, -z, t + 0.004, 0, z, R.red, { nx: null })); o.push(block(t, y, -z, t + 0.004, y + rim, z, R.red, { nx: null }));
  for (const s of [-1, 1]) o.push(block(t, y + rim, s > 0 ? z - rim : -z, t + 0.004, -rim, s > 0 ? z : -z + rim, R.red, { nx: null, py: null, ny: null }));
  const hy = y + 0.035; // pull handle
  o.push(block(t + 0.018, hy, -0.055, t + 0.026, hy + 0.012, 0.055, R.steel)); for (const s of [-1, 1]) o.push(block(t, hy + 0.001, s * 0.048 - 0.006, t + 0.02, hy + 0.011, s * 0.048 + 0.006, R.steel, { nx: null }));
  o.push(block(-0.006, y + 0.002, -0.018, 0, y + 0.02, 0.018, R.steel)); // latch tongue
  return merge(...o);
}
/** Night 1's note: origin at its lower edge, leaning back a little, readable from +Z. */
function buildNote(material) {
  const lean = 0.35, w = 0.07, h = 0.188, c = Math.cos(lean) * h, s = -Math.sin(lean) * h, a = R.note, P = [], U = [];
  const v = (x, k) => { P.push(x, k ? c : 0, k ? s : 0); };
  for (const back of [false, true]) for (const [x, k] of back ? [[-w, 0], [w, 1], [w, 0], [-w, 0], [-w, 1], [w, 1]] : [[-w, 0], [w, 0], [w, 1], [-w, 0], [w, 1], [-w, 1]]) { v(x, k); const u = back ? R.felt(0.5, 0.5) : a((x + w) / (2 * w), k); U.push(u[0], u[1]); }
  const m = new THREE.Mesh(toGeometry({ P, U }), material); m.name = 'note'; m.geometry.userData.shared = true; return m;
}

// ---------------------------------------------------------------- the whole thing
const AMBER = new THREE.Color(0xffa040);
const PC_GUN = [new THREE.Vector3(0.15, -0.165, -0.33), new THREE.Euler(0.05, 0.045, 0)];
const PC_LOAD = [new THREE.Vector3(0.075, -0.085, -0.25), new THREE.Euler(-0.32, 0.12, 0.12)]; // cylinder out: held up so the chambers show

export function createGear({ scene, game, camera, elev, hands, gun, flash, haptics, renderer }) {
  const root = new THREE.Group(); root.name = 'gearbox'; root.position.set(BOX.x, BOX.y, BOX.z); root.userData.keep = true; elev.group.add(root);
  const tex = canvasTex(256, 180, () => {}), glow = canvasTex(256, 180, () => {});
  const boxM = mat({ map: tex, emissive: 0xffffff, emissiveMap: glow });
  let painted = '';
  function repaint(f) {
    const key = [!!f.gun, !!f.flashlight, tr(0, 1)].join(); if (key === painted) return; painted = key;
    paint(tex.image.getContext('2d'), f); tex.needsUpdate = true;
    // the lamp shines, the inside is lit by it (a dim copy of the paint)
    const g = glow.image.getContext('2d'); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, 256, 180);
    for (const [k, q] of [['back', 0.75], ['inner', 0.6], ['in', 0.4], ['wood', 0.5], ['steel', 0.3]]) { g.globalAlpha = q; g.drawImage(tex.image, ...A[k], ...A[k]); }
    g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(...A.lamp); glow.needsUpdate = true;
  }
  const model = new Posed([['case', caseParts()], ['lid', lidPart()]], boxM, 0.6); root.add(model.mesh);
  const places = {}; for (const [k, p] of [['gun', GUN_AT], ['torch', TORCH_AT], ['note', NOTE_AT]]) { const o = places[k] = new THREE.Group(); o.position.copy(p); root.add(o); }
  places.torch.rotation.x = Math.PI / 2; places.note.rotation.y = Math.PI / 2;
  const note = buildNote(boxM);
  const _at = new THREE.Matrix4(), _up = new THREE.Matrix4().makeRotationX(Math.PI / 2); // -Z (the bullet) up
  const ammo = createAmmo({ box: root, floor: elev.group, at: (i) => _at.makeTranslation(...roundAt(i)).multiply(_up) });

  // ---- state ----
  let avail = {}, has = {}, round = false;               // in tonight's box / taken out / a loose round between the fingers
  const lid = { open: false, a: 0, v: 0, pull: null, seen: false };
  let t = 0, nagT = 0, rearm = true, nearT = 0, dipT = 0, openFor = 0, lamp = 0.1, pcK = 0;
  const worn = { gun: false, torch: false };              // taken out, but on the belt / the chest instead of in the hand
  const grips = { left: { down: false, mode: null }, right: { down: false, mode: null } };
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), m4 = new THREE.Matrix4(), ray = new THREE.Ray(), b3 = new THREE.Box3(), hit = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), lastQ = new THREE.Quaternion(); let flicks = 0, haveQ = false;
  const vr = () => renderer.xr.isPresenting;
  const slotOf = (side) => hands.slots.find((s) => s.source && s.source.handedness === side) || null;
  const boxPos = () => root.localToWorld(new THREE.Vector3(D, H / 2, 0));
  /** The revolver is only in the hand while the grip button is squeezed (flat screen: always). */
  const gripped = () => !vr() || grips.right.down;
  const can = () => !game.paused && !['intro', 'gameover', 'jumpscare'].includes(game.state);

  // ---- what you wear: a holster at the right hip and a clip on the chest, carried along under the head ----
  const wear = new THREE.Group(); wear.name = 'wear'; scene.add(wear);
  const hip = new THREE.Group(), chest = new THREE.Group(); wear.add(hip, chest);
  hip.position.set(0.2, -0.5, -0.05); hip.rotation.set(-Math.PI / 2 + 0.12, 0, 0); // barrel down, grip to the back
  chest.position.set(-0.08, -0.2, -0.13);
  const leather = canvasTex(8, 8, (g) => { g.fillStyle = '#4a3524'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#5e4530'; g.fillRect(0, 0, 8, 2); g.fillStyle = '#33241a'; g.fillRect(0, 7, 8, 1); g.fillStyle = '#8a6d4a'; for (let i = 0; i < 8; i += 2) g.fillRect(i, 5, 1, 1); });
  const boxes = (l) => { const geo = mergeGeometries(l.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z))); geo.userData.shared = true; const m = new THREE.Mesh(geo, mat({ map: leather })); m.name = 'leather'; return m; };
  // (in the revolver's own axes: barrel -Z, so the pouch closes round barrel and cylinder and leaves the grip free)
  const holster = boxes([[0.012, 0.075, 0.2, 0.03, 0.028, -0.13], [0.012, 0.075, 0.2, -0.03, 0.028, -0.13], [0.072, 0.012, 0.2, 0, 0.07, -0.13], [0.072, 0.012, 0.2, 0, -0.014, -0.13], [0.072, 0.09, 0.012, 0, 0.028, -0.236], [0.012, 0.05, 0.12, -0.036, 0.03, 0.0]]);
  const clip = boxes([[0.05, 0.13, 0.014, 0, -0.03, 0.05], [0.07, 0.022, 0.02, 0, 0.01, 0.045], [0.03, 0.34, 0.006, 0.0, 0.04, 0.062]]);
  hip.add(holster); chest.add(clip);
  let fly = null; // let go of: the revolver swings from where the hand was into the holster
  let wearYaw = null; const eul = new THREE.Euler(0, 0, 0, 'YXZ'), nearWas = { left: false, right: false };
  /** Under the head whatever it looks at: the body turns after it, slowly, or at once past ~45 degrees. */
  function carryWear(dt) {
    camera.getWorldPosition(v); camera.getWorldQuaternion(qa); eul.setFromQuaternion(qa);
    wear.position.copy(v2.set(0, -0.1, 0.09).applyQuaternion(qa)).add(v); // the neck: looking down doesn't push the belt away
    if (wearYaw == null) wearYaw = eul.y; let d = Math.atan2(Math.sin(eul.y - wearYaw), Math.cos(eul.y - wearYaw));
    if (Math.abs(d) > 0.8) wearYaw += d - Math.sign(d) * 0.8; else if (Math.abs(eul.x) < 0.5) wearYaw += d * Math.min(1, dt * 1.6);
    wear.rotation.set(0, wearYaw, 0); wear.updateMatrixWorld(true);
    holster.visible = vr() && !!has.gun; clip.visible = vr() && !!has.torch;
    if (fly) {
      fly.t += dt / 0.24; const k = Math.min(1, fly.t), e = k * k * (3 - 2 * k);
      if (!worn.gun || k >= 1) { fly = null; if (worn.gun) { gun.root.position.set(0, 0, 0); gun.root.rotation.set(0, 0, 0); sfx.stow(); } }
      else { hip.worldToLocal(gun.root.position.copy(fly.p)).multiplyScalar(1 - e); hip.getWorldQuaternion(qa).invert().multiply(fly.q); gun.root.quaternion.copy(qa).slerp(qb.identity(), e); }
    }
    if (torchWorn()) {
      if (flash.root.parent !== chest) { chest.add(flash.root); flash.root.position.set(0, 0, 0); }
      // it shines where you look, a little lower
      qb.setFromEuler(eul.set(Math.max(-0.9, Math.min(0.6, eul.x)) - 0.04, eul.y, 0)); chest.getWorldQuaternion(qa).invert(); flash.root.quaternion.copy(qa.multiply(qb));
    }
  }
  /** The torch hangs on the chest: worn, or because the left hand is busy / missing. */
  const torchWorn = () => !!has.torch && (worn.torch || (vr() && (round || has.note || !slotOf('left'))));
  /** Crouched over a body: that squeeze is for the body, not for the belt. */
  const bodyNear = (p) => game.bodies.some((b) => b.rd && b.rd.mode === 'sim' && !b.out && b.rd.nearest(p).d < 0.45);
  const atWear = (side, p) => { const o = side === 'right' ? hip : chest; if (!(side === 'right' ? has.gun : has.torch)) return false; return o.getWorldPosition(v).distanceTo(p) < (side === 'right' ? 0.19 : 0.17); };

  function syncRight() {
    if (has.gun && worn.gun) {
      hands.setHeld('right', null); hip.add(gun.root); gun.root.position.set(0, 0, 0); gun.root.rotation.set(0, 0, 0); gun.root.visible = true;
    } else if (has.gun) {
      hands.setHeld('right', gun.root);
      if (!vr()) { camera.add(gun.root); gun.root.position.copy(PC_GUN[0]); gun.root.rotation.copy(PC_GUN[1]); pcK = 0; }
    } else {
      hands.setHeld('right', null);
      if (avail.gun) { places.gun.add(gun.root); gun.root.position.set(0, 0, 0); gun.root.rotation.set(0, 0, 0); gun.root.visible = true; } else gun.root.removeFromParent();
    }
  }
  /** The left hand carries one thing: a loose round, the note, or the torch (which hangs on the chest, still lit, meanwhile). */
  function syncLeft() {
    ammo.inHand.removeFromParent();
    const obj = round ? ammo.inHand : has.note ? note : has.torch && !worn.torch ? flash.root : null;
    hands.setHeld('left', obj, round ? { pose: 'bullet', tracked: true, pos: new THREE.Vector3(0.004, -0.012, -0.045) }
      : has.note ? { pose: 'bullet', tracked: true, pos: new THREE.Vector3(0.01, -0.01, -0.04) } : { pose: 'torch', tracked: true, pos: flash.VR_POS });
    if (has.note) { if (!vr()) { camera.add(note); note.position.set(0, -0.1, -0.3); note.rotation.set(0.3, 0, 0); } }
    else if (avail.note) { places.note.add(note); note.position.set(0, 0, 0); note.rotation.set(0.33, 0, 0); } else note.removeFromParent();
    flash.parked = !has.torch;
    if (avail.torch) {
      if (!has.torch) { flash.set(false, true); places.torch.add(flash.root); flash.root.position.set(0, 0, 0); flash.root.rotation.set(0, 0, 0); flash.root.visible = true; }
      else if (torchWorn()) carryWear(0); else if (!vr()) flash.holdPC();
    }
  }

  let shakeP = null; const shakeV = new THREE.Vector3(), shakeW = new THREE.Vector3();
  const gear = {
    root, ammo, places,
    get lidOpen() { return lid.open; }, get lidAngle() { return lid.a; },
    get rounds() { return ammo.count; }, get live() { return avail.gun ? gun.live : 0; },
    has: (id) => !!has[id], worn: (id) => !!(has[id] && worn[id]), inHand: (id) => !!(has[id] && !worn[id]), wear, hip, chest, available: (id) => !!avail[id], get holdingRound() { return round; },
    /** Every round of the run that hasn't been fired: in the box, in the hand and in the cylinder (tests: nothing gets lost). */
    get total() { return ammo.count + (round ? 1 : 0) + gun.live; },
    /** New run: everything back in its place, lid shut, gun empty. */
    reset(features = game.features, rounds = 0, endless = false) {
      avail = {}; has = {}; round = false; worn.gun = worn.torch = false; wearYaw = fly = null; for (const k in ITEMS) avail[k] = ITEMS[k].need(features);
      gun.reset(); ammo.clear(); ammo.fill(avail.rounds ? rounds : 0, avail.rounds && endless);
      lid.open = lid.seen = false; lid.a = lid.v = 0; lid.pull = null; nagT = 0; rearm = true; nearT = dipT = 0; haveQ = false;
      for (const s in grips) grips[s].mode = null;
      repaint(features); syncRight(); syncLeft(); poseLid();
    },
    /** Something for tonight is still lying in there. */
    waiting() { return (avail.gun && !has.gun) || (avail.torch && !has.torch && flash.charge >= 1) || (avail.note && !lid.seen); },
    /** Ready to go: everything taken, the revolver loaded and shut. */
    done() { return !(avail.gun && !has.gun) && !(avail.torch && !has.torch) && !(avail.gun && (gun.open || round || (gun.live === 0 && ammo.count > 0))); },
    /** In the middle of loading (main.js: the impostor holds back for a moment, once). */
    loading() { return has.gun && (gun.open || round); },
    /** A latch rattles where the box is: look there. */
    setLidHint() { if (!lid.open && gear.waiting()) { sfx.latch(boxPos()); lid.v = 1.6; } },
    /** Asked for something that is still in the box: the lamp blinks. */
    nag() { nagT = 1.4; sfx.no(); },

    setLid(o, silent = false) {
      if (o === lid.open) return; lid.open = o; if (o) lid.seen = true;
      if (!silent) { sfx.latch(boxPos()); sfx.lid(boxPos(), o); }
    },
    take(id, { silent = false } = {}) {
      if (!avail[id] || has[id]) return false;
      if (id === 'gun' && vr()) { const s = slotOf('right'); if (!s || s.tracked || (!silent && !gripped())) { gear.nag(); return false; } } // needs a controller, and its grip squeezed
      has[id] = true; if (id in worn) worn[id] = false; if (id === 'gun') syncRight(); else syncLeft();
      if (!silent) { if (id === 'note') sfx.paper(boxPos()); else sfx.take(boxPos()); haptics.play('pick', id === 'gun' ? 'right' : 'left'); }
      return true;
    },
    stow(id, { silent = false } = {}) {
      if (!has[id]) return false;
      if (id === 'gun' && gun.open) gear.cylinder(false);
      has[id] = false; if (id in worn) worn[id] = false; if (id === 'gun') syncRight(); else syncLeft();
      if (!silent) { if (id === 'note') sfx.paper(boxPos()); else sfx.stow(boxPos()); haptics.play('pick', id === 'gun' ? 'right' : 'left'); }
      return true;
    },
    /** Holster the revolver / clip the torch to the chest, or take them back in the hand (no `on`: toggle). */
    setWorn(id, on = !worn[id], { silent = false } = {}) {
      if (!has[id] || on === worn[id]) return false;
      if (id === 'gun' && on && gun.open) gear.cylinder(false, { silent });
      if (id === 'gun' && !on && vr()) { const s = slotOf('right'); if (!s || s.tracked || (!silent && !gripped())) return false; }
      if (id === 'torch' && !on && round) gear.dropRound({ silent: true });
      if (id === 'torch' && !on && has.note) gear.stow('note', { silent: true });
      worn[id] = on; if (id === 'gun') syncRight(); else syncLeft();
      if (!silent) { if (on) sfx.stow(); else sfx.take(); haptics.play('pick', id === 'gun' ? 'right' : 'left'); }
      return true;
    },
    /** The grip was released: back in the box if the hand is at its place, otherwise it drops into the holster. */
    letGo(palm) {
      if (!has.gun || worn.gun) return false;
      if (palm && gear.near(palm) === 'gun') return gear.stow('gun');
      gun.root.updateWorldMatrix(true, false); fly = { t: 0, p: gun.root.getWorldPosition(new THREE.Vector3()), q: gun.root.getWorldQuaternion(new THREE.Quaternion()) };
      if (gun.open) gear.cylinder(false); gear.setWorn('gun', true, { silent: true }); haptics.play('pick', 'right'); return true;
    },
    /** Swing the cylinder out / in (no argument: toggle). Spent cases drop out when it opens. */
    cylinder(o = !gun.open, { silent = false } = {}) {
      if (!has.gun || o === gun.open) return false;
      if (worn.gun && !gear.setWorn('gun', false, { silent })) return false; // drawn first
      ammo.drop(gun.setOpen(o)); openFor = 0; if (!o) rearm = false;
      if (!silent) { if (o) sfx.cylOpen(); else sfx.cylShut(); haptics.play(o ? 'cylOpen' : 'cylShut', 'right'); }
      return true;
    },
    /** One round out of the block. direct: straight into the cylinder (PC, or no free left hand); otherwise into the left hand. */
    takeRound({ direct = !vr() || !slotOf('left'), silent = false } = {}) {
      if (direct) {
        if (!has.gun) return gear.take('gun', { silent });
        if (worn.gun) gear.setWorn('gun', false, { silent });
        if (ammo.count <= 0) { if (!silent) sfx.no(); return false; }
        if (!gun.open) gear.cylinder(true, { silent });
        if (!gun.canLoad() || !ammo.take()) { if (!silent) sfx.no(); return false; }
        return gear.load({ silent });
      }
      if (round || !ammo.take()) { if (!silent) sfx.no(); return false; }
      if (has.note) gear.stow('note', { silent: true });
      round = true; syncLeft(); if (!silent) { sfx.take(boxPos()); haptics.play('pick', 'left'); } return true;
    },
    dropRound({ silent = false } = {}) { if (!round) return false; round = false; ammo.putBack(); syncLeft(); if (!silent) { sfx.stow(boxPos()); haptics.play('pick', 'left'); } return true; },
    /** The round goes into the next free chamber. */
    load({ silent = false } = {}) {
      if (!gun.insert()) return false;
      const both = round; if (round) { round = false; syncLeft(); }
      if (!silent) { sfx.round(); haptics.play('load', both ? 'both' : 'right'); } return true;
    },
    /** The trigger. null: not in the hand; 'closed': it only shut the cylinder; 'empty'; 'live'. */
    trigger() {
      if (!has.gun || worn.gun) return null;
      if (gun.open) { gear.cylinder(false); return 'closed'; }
      if (gun.swing > 0.5) return 'closed'; // still swinging in
      return gun.fire();
    },
    /** Everything in hand and loaded, through the same steps as by hand (READY GEAR in the DEV page, tests). */
    ready({ torch = true, rounds = 6, silent = true } = {}) {
      gear.setLid(true, silent);
      if (gear.take('gun', { silent }) || has.gun) {
        if (rounds > 0 && ammo.count > 0) { gear.cylinder(true, { silent }); for (let i = 0; i < rounds && ammo.count > 0 && gun.canLoad(); i++) gear.takeRound({ direct: true, silent }); }
        gear.cylinder(false, { silent }); gun.settle();
      }
      if (torch) gear.take('torch', { silent });
      gear.setLid(false, silent); return gun.live;
    },

    // ---- pointing: PC click, VR ray + trigger ----
    /** What the ray points at: { id, d } with id 'lid' | 'gun' | 'rounds' | 'torch' | 'note' | 'box', or null. */
    pick(raycaster) {
      root.updateWorldMatrix(true, false); m4.copy(root.matrixWorld).invert(); ray.copy(raycaster.ray).applyMatrix4(m4);
      const cast = (b) => { b3.min.set(b[0], b[1], b[2]); b3.max.set(b[3], b[4], b[5]); return ray.intersectBox(b3, hit) ? hit.distanceTo(ray.origin) : null; };
      const max = 3;
      if (lid.a < 0.6) { const d = cast([0, 0, -W / 2, D + 0.035, H, W / 2]); return d != null && d < max ? { id: 'lid', d } : null; }
      for (const part of ['box', 'area']) { // seen at a slant the areas overlap: the thing itself wins, then the one whose middle is closest to the ray
        let best = null;
        for (const id in ITEMS) { if (!avail[id]) continue; const d = cast(ITEMS[id][part]); if (d == null || d > max) continue; const k = part === 'box' ? d : ray.distanceToPoint(v.fromArray(ITEMS[id].c)); if (!best || k < best.k) best = { id, d, k }; }
        if (best) return best;
      }
      const d = cast([0, 0, -W / 2, D + 0.01, H, W / 2]); if (d != null && d < max) return { id: 'box', d };
      const l = cast([0.02, H, -W / 2, D + 0.1, H + LH, W / 2]); return l != null && l < max ? { id: 'lid', d: l } : null;
    },
    /** side: 'left' | 'right' (a controller's trigger) or undefined (PC). Returns true when the box took the click. */
    select(raycaster, side) {
      if (!can()) return false;
      if (!side && has.note) { gear.stow('note'); return true; } // done reading
      if (side === 'right' && has.gun && !worn.gun) return false;             // that trigger fires
      const p = gear.pick(raycaster); if (!p) return false;
      if (p.id === 'gun' && vr()) { gear.nag(); return true; } // that one is picked up by hand
      gear.act(p.id, side); return true;
    },
    act(id, side) {
      if (id === 'lid') gear.setLid(!lid.open);
      else if (id === 'rounds') { if (round) gear.dropRound(); else gear.takeRound(); }
      else if (id === 'gun') { if (!has.gun) gear.take('gun'); else if (side !== 'left') gear.stow('gun'); }
      else if (id !== 'box') { if (has[id]) gear.stow(id); else gear.take(id); }
    },

    // ---- VR hands ----
    /** Where a hand at world point p reaches: an item (or its empty place) when open, or the lid. */
    near(p) {
      root.worldToLocal(v.copy(p)); let best = null;
      if (lid.a > 0.9) for (const id in ITEMS) { if (!avail[id]) continue; const c = ITEMS[id].c, k = Math.hypot(v.x - c[0], v.y - c[1], v.z - c[2]) / ITEMS[id].r; if (k < 1 && (!best || k < best.k)) best = { id, k }; }
      if (best) return best.id;
      const a = lid.a, ex = D + Math.sin(a) * LH * 0.75, ey = H - Math.cos(a) * LH * 0.75; // near the free edge of the lid
      return Math.abs(v.z) < W / 2 + 0.06 && Math.hypot(v.x - ex, v.y - ey) < 0.17 ? 'lid' : null;
    },
    /** Every frame for each controller. Returns true while this squeeze belongs to the box (so it doesn't grab a body). */
    grip(side, palm, down) {
      const g = grips[side]; if (!g) return false;
      if (down && !g.down) {
        g.down = true; g.mode = null; if (!can()) return false;
        if (side === 'right' && has.gun && !worn.gun) { g.mode = 'hold'; return true; } // squeezed again after a pause
        let id = gear.near(palm);
        if (side === 'right' && id === 'gun' && has.gun) id = null; // (it is in the holster)
        if (side === 'left' && id === 'gun' && has.gun) id = null;
        if (id === 'lid') { g.mode = 'lid'; g.t = t; root.worldToLocal(v.copy(palm)); lid.pull = { side, a0: lid.a, h0: handAngle(v) }; if (!lid.open) sfx.latch(boxPos()); haptics.play('latch', side); }
        else if (id) { g.mode = 'used'; gear.act(id, side); }
        else if (atWear(side, palm) && !bodyNear(palm) && !(side === 'left' && (round || has.note)) && gear.setWorn(side === 'right' ? 'gun' : 'torch')) g.mode = 'used';
        else if (side === 'left' && (round || has.note) && !bodyNear(palm)) { g.mode = 'used'; if (round) gear.dropRound(); else gear.stow('note'); } // let go of it: it goes back
      } else if (!down && g.down) {
        g.down = false;
        if (g.mode === 'lid') { const was = lid.pull ? lid.pull.a0 : lid.a, moved = Math.abs(lid.a - was) > 0.25; const o = moved ? lid.a > (was > 1.5 ? 2.2 : 0.7) : was < 1.5; lid.pull = null; lid.open = o; if (o) lid.seen = true; sfx.lid(boxPos(), o); }
        g.mode = null;
      }
      if (side === 'right' && !g.down && vr() && can() && has.gun && !worn.gun) gear.letGo(palm); // only the squeezed grip holds it
      if (g.mode === 'lid' && lid.pull) { root.worldToLocal(v.copy(palm)); lid.a = Math.max(0, Math.min(LID_OPEN, lid.pull.a0 + handAngle(v) - lid.pull.h0)); }
      return g.down && !!g.mode;
    },
    /** A fingertip on the shut lid pops it open. */
    poke(tip) {
      if (lid.open || lid.pull || lid.a > 0.05 || !can()) return false; root.worldToLocal(v.copy(tip));
      if (v.x > D - 0.03 && v.x < D + 0.05 && Math.abs(v.z) < W / 2 && v.y > 0.01 && v.y < H) { gear.setLid(true); return true; } return false;
    },
    /** Every frame in VR: rounds going in, the flick that shuts the cylinder. */
    vrUpdate(dt) {
      if (!can()) return;
      const rs = slotOf('right'), trig = rs && rs.source.gamepad && rs.source.gamepad.buttons[0];
      gun.setPull(has.gun && !worn.gun && !gun.open && trig ? Math.min(1, (trig.value || 0) * 1.15) : 0);
      for (const s of ['left', 'right']) { // a tick when a hand finds the place without looking
        const q = hands.palm(s, v2), on = !!q && atWear(s, q) && !(s === 'left' && (round || has.note)); if (on && !nearWas[s]) haptics.play('touch', s); nearWas[s] = on;
      }
      // an empty flashlight, shaken: the hand changes direction fast
      if (gear.inHand('torch') && flash.charge < BATTERY.joltMax) {
        const q = (hands.rawPalm ? hands.rawPalm('left', v2) : hands.palm('left', v2));
        if (q) { camera.getWorldPosition(v); q.sub(v); if (shakeP && dt > 0) { const s = shakeV.copy(q).sub(shakeP).divideScalar(dt); if (s.length() > 0.9 && s.dot(shakeW) < 0) { if (flash.jolt()) { if (!flash.on) flash.set(true); haptics.play('dry', 'left'); } } if (s.length() > 0.9) shakeW.copy(s); } (shakeP || (shakeP = new THREE.Vector3())).copy(q); }
      } else shakeP = null;
      if (!has.gun || worn.gun) { haveQ = false; return; }
      gun.loadPoint(v2);
      if (round) {
        ammo.inHand.getWorldPosition(v); const d = v.distanceTo(v2);
        if (d > 0.2) rearm = true;
        if (gun.open && d < 0.11) { if (gun.canLoad()) gear.load(); }
        else if (!gun.open && rearm && d < 0.1) { nearT += dt; if (nearT > 0.25) { nearT = 0; gear.cylinder(true); } } else nearT = 0; // brought to a shut gun: it opens
      } else { rearm = true; nearT = 0; }
      // the open cylinder dipped into the block picks rounds up by itself (one-handed players)
      dipT -= dt;
      if (gun.open && gun.swing > 0.9 && lid.a > 0.9 && dipT <= 0 && gun.canLoad() && ammo.next(v)) { root.localToWorld(v); if (v.distanceTo(v2) < 0.075) { dipT = 0.4; gear.takeRound({ direct: true }); } }
      // flick of the wrist: a quick roll
      if (rs) {
        rs.grip.getWorldQuaternion(qa); if (haveQ && dt > 0) { qb.copy(lastQ).invert().multiply(qa); const s = Math.sign(qb.w) || 1, w = (2 * qb.z * s) / dt; flicks = Math.abs(w) > 8 ? flicks + 1 : 0; }
        lastQ.copy(qa); haveQ = true; openFor += dt;
        if (gun.open && openFor > 0.4 && flicks >= 2) { flicks = 0; gear.cylinder(false); }
      }
    },

    /** Game time, once per frame. */
    update(dt) {
      t += dt; gun.update(dt); ammo.update(dt);
      if (avail.torch && !has.torch && game.power >= 1 && !game.dark()) flash.feed(dt); // its clips charge it while there is mains
      if (!lid.pull) {
        const goal = lid.open ? LID_OPEN : 0; // spring with a small bounce at the stops
        lid.v += ((goal - lid.a) * 70 - lid.v * 9) * dt; lid.a += lid.v * dt;
        if (lid.a > LID_OPEN) { lid.a = LID_OPEN; lid.v *= -0.25; } if (lid.a < 0) { lid.a = 0; lid.v *= -0.25; }
      }
      poseLid();
      nagT = Math.max(0, nagT - dt);
      const dark = 1 - game.power, want = nagT > 0 ? (Math.sin(t * 22) > 0 ? 1.3 : 0.1)
        : Math.max(lid.a > 0.5 ? 0.3 : 0.12, gear.waiting() && game.state !== 'intro' ? 0.6 + 0.5 * Math.sin(t * 4) : 0, dark * (0.6 + 0.1 * Math.sin(t * 1.7)));
      lamp += (want - lamp) * Math.min(1, dt * (nagT > 0 ? 40 : 10)); boxM.emissive.copy(AMBER).multiplyScalar(lamp);
      gun.material.emissive.setHex(0x3a2c18).multiplyScalar(lid.a > 0.5 && !has.gun ? Math.min(lamp, 0.25 + 0.75 * dark) : 0.25 * dark);
    },
    /** Every rendered frame: the belt and the chest clip follow the body. */
    carry(dt) { carryWear(dt); },
    /** Flat screen, every rendered frame: the gun at the bottom right, brought up to the middle while the cylinder is out. */
    holdPC(dt) {
      if (!has.gun || worn.gun) return;
      if (gun.root.parent !== camera) syncRight();
      pcK += ((gun.open ? 1 : 0) - pcK) * Math.min(1, dt * 9); if (!gun.open && pcK < 0.002) pcK = 0;
      gun.root.position.lerpVectors(PC_GUN[0], PC_LOAD[0], pcK);
      const a = PC_GUN[1], b = PC_LOAD[1]; gun.root.rotation.set(a.x + (b.x - a.x) * pcK, a.y + (b.y - a.y) * pcK, a.z + (b.z - a.z) * pcK);
    },
    /** Hands are empty in menus. */
    show(on) { wear.visible = on; if (has.gun) gun.root.visible = on; if (has.note) note.visible = on; else note.visible = true; ammo.inHand.visible = on; },
    /** Entering VR: whatever hangs on the camera goes to the hands. */
    toVR() { syncRight(); syncLeft(); if (has.gun && !worn.gun) { gun.root.removeFromParent(); gun.root.rotation.set(0, 0, 0); } },
  };
  function handAngle(p) { return Math.atan2(Math.max(0.001, p.x - D), H - p.y); } // of a hand (box-local) round the hinge; 0 = hanging down
  const _lm = new THREE.Matrix4(), _lr = new THREE.Matrix4(); let lidShown = -1;
  function poseLid() { if (lid.a === lidShown) return; lidShown = lid.a; model.set('lid', _lm.makeTranslation(D + 0.0005, H - 0.001, 0).multiply(_lr.makeRotationZ(lid.a))); model.flush(); }
  return gear;
}
