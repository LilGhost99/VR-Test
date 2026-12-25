// What makes a storey a place: rooms whose doors really open (and what comes out of them), furniture, pictures, small events.
//  - Paint / Decals: every prop of a storey goes in ONE vertex-coloured mesh, every picture in ONE atlas: two draw calls for all of it.
//  - rooms: a real hole in the wall, a small room with its own painted light, a door on hinges. Nothing is drawn while it is shut.
//  - hallPath(): the way out of a room as a rigid transform, so any visitor (even one that places its own root) just walks "straight".
// Nothing here says who is what: people and monsters use the same doors, at the same rate, with the same light and shadow.
import * as THREE from 'three';
import { mat, flat, finishTex, PAL, makeRng } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { audio } from './audio.js';
import { createSway } from './sway.js';
import { tr } from './platform.js';

export const ROOM = { half: 0.55, top: 2.28, depth: 2.5, wide: 1.25, r: 0.95, back: 1.05, wall: 1.2 }; // opening, inside, the turn into the hall, how far in they wait
const R = ROOM, TURN = R.r * Math.PI / 2, SAFE = R.wall - R.r + R.back; // SAFE: straight bit from the back of the turn into the room
export const PATH = TURN + SAFE; // metres from where they wait to the middle of the hall
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (k) => k * k * (3 - 2 * k);
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), ONE = new THREE.Vector3(1, 1, 1);
const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), CYL = new THREE.CylinderGeometry(1, 1, 1, 7).toNonIndexed(), CONE = new THREE.CylinderGeometry(0.72, 1, 1, 7).toNonIndexed(), BALL = new THREE.IcosahedronGeometry(1, 1);

/** Everything painted into one mesh. light(x, y, z, nx, ny, nz) -> 0..n: baked light (rooms); none: lit by the scene. */
export class Paint {
  constructor(light = null) { this.p = []; this.n = []; this.c = []; this.light = light; this.frame = new THREE.Matrix4(); }
  /** Stand at a wall: u along it, y up, v out into the hall. */
  wall(s, z, x = R.wall) { this.frame.makeBasis(V.set(0, 0, s), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-s, 0, 0)).setPosition(s * x, 0, z); return this; }
  free(x = 0, z = 0) { this.frame.makeTranslation(x, 0, z); return this; }
  add(geo, col, w, h, d, u, y, v, rx = 0, ry = 0, rz = 0) {
    M.compose(V.set(u, y, v), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(w, h, d)).premultiply(this.frame); const nm = new THREE.Matrix3().getNormalMatrix(M), P = geo.attributes.position, N = geo.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); C.setHex(col);
    for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyMatrix4(M); b.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); const k = this.light ? this.light(a, b) : 1, m = k.length ? k : null; this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.c.push(C.r * (m ? m[0] : k), C.g * (m ? m[1] : k), C.b * (m ? m[2] : k)); }
    return this;
  }
  b(col, w, h, d, u, y, v, rx, ry, rz) { return this.add(BOX, col, w, h, d, u, y, v, rx, ry, rz); }
  cyl(col, r, h, u, y, v, rx, ry, rz) { return this.add(CYL, col, r, h, r, u, y, v, rx, ry, rz); }
  pot(col, r, h, u, y, v, rx, ry, rz) { return this.add(CONE, col, r, h, r, u, y, v, rx, ry, rz); }
  ball(col, r, u, y, v, ky = 1) { return this.add(BALL, col, r, r * ky, r, u, y, v); }
  /** Something loose (sway.js): fn paints it, it hangs from (u, y, v). o: { kind, L: how long, w, c, br, wave }. In a plain Paint it is painted like the rest. */
  soft(u, y, v, o, fn) { const q = this.loose; if (!q) { fn(this); return this; } q.frame.copy(this.frame); const i0 = q.p.length; fn(q); const a = new THREE.Vector3(u, y, v).applyMatrix4(this.frame), e = this.frame.elements; q.groups.push({ kind: o.kind || 'hang', o, x: a.x, y: a.y, z: a.z, i0, i1: q.p.length, nx: e[8], uz: e[2] || 1, room: o.free || !e[8] ? null : Math.max(0, v - 0.05 - (o.pad || 0) - (o.wave || 0) * 2 * (o.L || 0.5)) / Math.max(0.05, o.L || 0.5) }); return this; }
  get empty() { return !this.p.length; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}

/** Pictures, numbers, signs, stains: one 192 x 192 atlas a storey, cells of 32. */
class Decals {
  constructor() { this.n = 0; this.p = []; this.uv = []; this.nn = []; this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = 192; this.g = this.cv.getContext('2d'); this.g.imageSmoothingEnabled = false; this.seen = {}; }
  cell(key, draw) { if (this.seen[key] != null) return this.seen[key]; if (this.n >= 36) return 0; const i = this.seen[key] = this.n++, g = this.g; g.save(); g.translate(i % 6 * 32, Math.floor(i / 6) * 32); g.beginPath(); g.rect(0, 0, 32, 32); g.clip(); draw(g); g.restore(); return i; }
  /** w x h metres in frame m (local x right, y up, facing z). */
  put(i, w, h, m) {
    const u0 = (i % 6) / 6, v1 = 1 - Math.floor(i / 6) / 6, q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], nrm = new THREE.Vector3(0, 0, 1).transformDirection(m);
    for (const [x, y] of q) { V.set(x * w / 2, y * h / 2, 0).applyMatrix4(m); this.p.push(V.x, V.y, V.z); this.nn.push(nrm.x, nrm.y, nrm.z); this.uv.push(u0 + (x + 1) / 12, v1 - (1 - y) / 12); }
  }
  wall(i, w, h, s, z, y, off = 0.012, rz = 0) { M.makeBasis(new THREE.Vector3(0, 0, s), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-s, 0, 0)).setPosition(s * (R.wall - off), y, z).multiply(M2.makeRotationZ(rz)); this.put(i, w, h, M); }
  floor(i, w, h, x, z, ry = 0, y = 0.014) { M.makeRotationY(ry).setPosition(x, y, z).multiply(M2.makeRotationX(-Math.PI / 2)); this.put(i, w, h, M); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); return g; }
}

// ------------------------------------------------------------------------------------------------ pictures
const px = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const PIC = {
  plate: (n) => (g) => { px(g, '#2a2a22', 0, 0, 32, 16); px(g, '#a89868', 1, 1, 30, 14); pixelText(g, String(n), 16, 5, '#2a2418', { align: 'center' }); },
  sign: (a, c = '#d8d2b8', b = '#2c4a48') => (g) => { px(g, b, 0, 0, 32, 32); px(g, c, 1, 1, 30, 1); px(g, c, 1, 30, 30, 1); a.forEach((t, i) => pixelText(g, t, 16, 5 + i * 9, c, { align: 'center' })); },
  big: (n) => (g) => { const t = String(n), w = t.length * 12 - 2; pixelText(g, t, 16, 9, 'rgba(38,36,28,0.92)', { align: 'center', scale: 2 }); px(g, 'rgba(38,36,28,0.92)', 16 - w / 2 | 0, 26, w, 1); },
  portrait: (r, bad) => (g) => {
    px(g, '#4a3418', 0, 0, 32, 32); px(g, '#8a6a34', 1, 1, 30, 30); px(g, '#2e2c22', 4, 4, 24, 24); const sk = ['#a8845c', '#8c6c4c', '#b09878'][r.int(0, 2)], hr = ['#2a1c12', '#565046', '#4a2c18'][r.int(0, 2)], cl = ['#3c2826', '#28323a', '#33361e'][r.int(0, 2)];
    px(g, cl, 7, 21, 18, 7); px(g, sk, 14, 18, 4, 4); px(g, sk, 11, 8, 10, 11); px(g, hr, 10, 6, 12, 4); px(g, hr, 10, 8, 2, 7); if (r.chance(0.5)) px(g, hr, 20, 8, 2, 9);
    if (bad === 1) { px(g, '#1a140c', 11, 10, 10, 9); for (let i = 0; i < 7; i++) px(g, '#c0b48c', 10 + i * 2, 9 + (i * 5) % 9, 1, 4); } else if (bad === 2) { px(g, '#0e0c08', 13, 12, 2, 6); px(g, '#0e0c08', 17, 12, 2, 6); px(g, '#0e0c08', 12, 16, 8, 1); } else { px(g, '#1c140c', 13, 12, 2, 1); px(g, '#1c140c', 17, 12, 2, 1); px(g, '#6a3a2c', 14, 16, 4, 1); }
  },
  land: (r) => (g) => { px(g, '#3a2c18', 0, 0, 32, 32); px(g, '#6c5a34', 1, 1, 30, 30); px(g, '#5c6258', 3, 3, 26, 14); px(g, '#343a26', 3, 15, 26, 14); for (let i = 0; i < 6; i++) { const x = r.int(4, 25), h = r.int(4, 9); px(g, '#1e2216', x, 17 - h, 2, h); } px(g, '#8a7e50', 20, 6, 3, 3); px(g, '#14140e', r.int(8, 18), 18, 1, 4); },
  kid: (r) => (g) => { // drawn by a child
    px(g, ['#c8c2a8', '#bfb490', '#b8bca4'][r.int(0, 2)], 1, 1, 30, 30); const c = ['#7a2c24', '#2c4a6a', '#3c5a2c', '#1c1a16', '#8a6a1c'], k = r.int(0, 3), L = (x0, y0, x1, y1, q) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) px(g, q, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1); };
    const man = (x, y, h, q) => { px(g, q, x - 2, y - h, 5, 1); px(g, q, x - 2, y - h + 4, 5, 1); px(g, q, x - 2, y - h, 1, 5); px(g, q, x + 2, y - h, 1, 5); L(x, y - h + 5, x, y - 5, q); L(x, y - 5, x - 3, y, q); L(x, y - 5, x + 3, y, q); L(x, y - h + 7, x - 4, y - h + 10, q); L(x, y - h + 7, x + 4, y - h + 10, q); };
    if (k === 0) { man(8, 28, 14, c[1]); man(16, 28, 11, c[0]); man(25, 28, 25, c[3]); } else if (k === 1) { px(g, c[0], 8, 14, 14, 13); px(g, c[4], 13, 19, 4, 8); L(7, 14, 15, 6, c[3]); L(15, 6, 23, 14, c[3]); px(g, c[3], 18, 16, 2, 2); man(27, 28, 12, c[3]); } else if (k === 2) { px(g, c[3], 9, 5, 14, 23); px(g, '#c8c2a8', 15, 5, 1, 23); px(g, c[0], 13, 11, 2, 2); px(g, c[0], 17, 11, 2, 2); } else { for (let i = 0; i < 90; i++) px(g, c[3], r.int(6, 25), r.int(5, 26), 2, 1); px(g, '#c8c2a8', 12, 12, 2, 2); px(g, '#c8c2a8', 18, 12, 2, 2); }
  },
  paper: (r) => (g) => { px(g, '#b8b298', 4, 1, 24, 30); for (let y = 5; y < 28; y += 3) px(g, '#5a564a', 7, y, r.int(8, 18), 1); if (r.chance(0.5)) px(g, '#6e241a', 7, 4, 12, 2); },
  missing: (r) => (g) => { px(g, '#b4ab88', 3, 0, 26, 32); pixelText(g, tr('LOST', 'BUSCA'), 16, 2, '#6e1c14', { align: 'center' }); px(g, '#4a463a', 8, 10, 16, 14); px(g, '#8a7458', 12, 12, 8, 9); px(g, '#201a14', 12, 11, 8, 3); px(g, '#201a14', 14, 16, 1, 1); px(g, '#201a14', 17, 16, 1, 1); px(g, '#5a564a', 7, 27, r.int(12, 18), 1); px(g, '#5a564a', 7, 29, 10, 1); },
  puddle: (c) => (g) => { for (let y = 0; y < 32; y++) { const q = Math.sin(y * 0.55) * 2 + Math.sin(y * 1.9), w = Math.round(Math.sqrt(Math.max(0, 1 - ((y - 16) / 14) ** 2)) * 13 + q); if (w > 0) px(g, c, 16 - w, y, w * 2, 1); } px(g, 'rgba(200,205,180,0.22)', 9, 11, 9, 1); px(g, 'rgba(200,205,180,0.18)', 13, 13, 8, 1); },
  smear: (c) => (g) => { for (let i = 0; i < 5; i++) px(g, c, 7 + i * 4, (i * 7) % 5, 3, 32 - (i * 7) % 5 - (i * 5) % 6); px(g, c, 6, 0, 20, 5); },
  hands: (c) => (g) => { for (const [x, y] of [[4, 3], [17, 12]]) { px(g, c, x, y + 5, 7, 6); for (let i = 0; i < 4; i++) px(g, c, x + i * 2, y + (i === 0 || i === 3 ? 2 : 0), 1, 6); px(g, c, x + 7, y + 6, 2, 2); px(g, c, x + 2, y + 11, 1, 7); px(g, c, x + 5, y + 11, 1, 4); } },
  stripes: (c) => (g) => { px(g, c, 0, 12, 32, 5); },
  hop: () => (g) => { const c = 'rgba(200,196,176,0.55)', b = (x, y) => { px(g, c, x, y, 8, 1); px(g, c, x, y + 7, 8, 1); px(g, c, x, y, 1, 8); px(g, c, x + 7, y, 1, 8); }; b(12, 24); b(12, 16); b(7, 8); b(16, 8); b(12, 0); },
  mat: (t) => (g) => { px(g, '#4e3e28', 0, 6, 32, 20); px(g, '#6a5636', 2, 8, 28, 16); pixelText(g, t, 16, 13, '#2a2014', { align: 'center' }); },
  board: () => (g) => { px(g, '#4a3420', 0, 2, 32, 26); px(g, '#26382c', 2, 4, 28, 22); pixelText(g, tr('BE', 'NO'), 16, 7, '#9aa48c', { align: 'center' }); pixelText(g, tr('QUIET', 'HABLES'.slice(0, 5)), 16, 16, '#9aa48c', { align: 'center' }); },
  runner: () => (g) => { px(g, '#4a1a18', 0, 0, 32, 32); px(g, '#8a6a30', 2, 0, 1, 32); px(g, '#8a6a30', 29, 0, 1, 32); for (let y = 0; y < 32; y += 16) { px(g, '#7a5a2a', 14, y + 5, 4, 6); px(g, '#7a5a2a', 12, y + 7, 8, 2); px(g, '#4a1a18', 15, y + 7, 2, 2); } },
  confetti: (r) => (g) => { for (let i = 0; i < 26; i++) px(g, ['#8a3a34', '#3a5a72', '#a08a3c', '#5a7a44'][i % 4], r.int(0, 30), r.int(0, 30), 2, 1); },
  banner: (t) => (g) => { px(g, '#b0a47c', 0, 0, 32, 32); pixelText(g, t, 16, 7, '#7a241c', { align: 'center', scale: 2 }); px(g, '#7a241c', 13, 24, 1, 5); px(g, '#7a241c', 20, 23, 1, 8); },
};

// ------------------------------------------------------------------------------------------------ furniture (against a wall: u along, v out)
const F = {
  bag: (k, r) => { k.pot(0x24261f, 0.2, 0.34, 0, 0.17, 0.2); k.pot(0x2c2e26, 0.06, 0.12, 0, 0.38, 0.2); if (r.chance(0.6)) k.pot(0x2a2b25, 0.17, 0.28, 0.33, 0.14, 0.2); },
  plant: (k, r) => { k.pot(0x6a4430, 0.13, 0.28, 0, 0.14, 0.18, Math.PI); k.cyl(0x3a2c1c, 0.02, 0.7, 0, 0.6, 0.18, 0, 0, 0.08); k.soft(0, 0.55, 0.18, { kind: 'up', L: 0.4, w: 9, c: 2.5, br: 0.015, pad: 0.13 }, (k) => { for (let i = 0; i < 6; i++) k.b(0x4a4a28, 0.3, 0.015, 0.06, Math.cos(i * 1.05) * 0.13, 0.72 + i * 0.05, 0.18 + Math.sin(i * 1.05) * 0.09, 0, -i * 1.05, -0.5); }); },
  bike: (k) => { for (const u of [-0.48, 0.48]) { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; k.b(0x23241f, 0.2, 0.03, 0.03, u + Math.cos(a) * 0.3, 0.32 + Math.sin(a) * 0.3, 0.12, 0, 0, a + Math.PI / 2); } for (let i = 0; i < 3; i++) k.b(0x6a6c62, 0.58, 0.008, 0.008, u, 0.32, 0.12, 0, 0, i * 1.05); } const c = 0x6a2c24; k.b(c, 0.56, 0.035, 0.03, 0.12, 0.72, 0.12); k.b(c, 0.6, 0.035, 0.03, 0.14, 0.52, 0.12, 0, 0, 0.75); k.b(c, 0.42, 0.03, 0.03, -0.3, 0.52, 0.12, 0, 0, 1.05); k.b(c, 0.03, 0.42, 0.03, -0.18, 0.58, 0.12, 0, 0, 0.1); k.b(0x2a221a, 0.22, 0.05, 0.1, -0.2, 0.82, 0.12); k.b(c, 0.03, 0.62, 0.03, 0.43, 0.6, 0.12, 0, 0, 0.16); k.b(0x55574e, 0.035, 0.035, 0.24, 0.38, 0.91, 0.14); },
  stroller: (k) => { for (const [u, v] of [[-0.25, 0.1], [0.25, 0.1], [-0.25, 0.42], [0.25, 0.42]]) k.cyl(0x26261f, 0.09, 0.03, u, 0.09, v, Math.PI / 2); k.b(0x4a4c44, 0.5, 0.03, 0.03, 0, 0.3, 0.1, 0, 0, 0.6); k.b(0x4a4c44, 0.5, 0.03, 0.03, 0, 0.3, 0.42, 0, 0, 0.6); k.b(0x35404a, 0.6, 0.2, 0.34, 0, 0.55, 0.26); k.b(0x2b343c, 0.3, 0.26, 0.35, 0.2, 0.76, 0.26, 0, 0, -0.35); k.b(0x8a8470, 0.4, 0.05, 0.26, -0.05, 0.67, 0.26); k.b(0x4a4c44, 0.36, 0.03, 0.03, -0.42, 0.86, 0.1, 0, 0, -0.7); k.b(0x4a4c44, 0.36, 0.03, 0.03, -0.42, 0.86, 0.42, 0, 0, -0.7); },
  chair: (k, r) => { const c = 0x5a4a34, f = r.chance(0.3) ? 1 : 0; if (f) { k.b(c, 0.4, 0.04, 0.42, 0.1, 0.22, 0.25, 0, 0, 1.5); k.b(c, 0.5, 0.4, 0.04, -0.2, 0.05, 0.25, Math.PI / 2); return; } k.b(c, 0.4, 0.04, 0.4, 0, 0.44, 0.24); k.b(c, 0.4, 0.44, 0.04, 0, 0.7, 0.05); for (const u of [-0.17, 0.17]) for (const v of [0.08, 0.41]) k.b(c, 0.035, 0.44, 0.035, u, 0.22, v); },
  boxes: (k, r) => { k.b(0x7a6242, 0.42, 0.34, 0.32, 0, 0.17, 0.18); k.b(0x6c563a, 0.34, 0.26, 0.3, 0.04, 0.47, 0.17, 0, r.range(-0.2, 0.2)); k.b(0x8a7450, 0.06, 0.005, 0.32, 0, 0.343, 0.18); if (r.chance(0.6)) k.b(0x746040, 0.3, 0.24, 0.28, 0.42, 0.12, 0.17, 0, 0.2); },
  clothes: (k, r) => { k.b(0x8a8672, 1.7, 0.012, 0.012, 0, 1.86, 0.16); for (let i = 0; i < 4; i++) { const c = [0x7a7664, 0x54402f, 0x3d4a50, 0x6a3a34, 0x8a8264][r.int(0, 4)], u = -0.62 + i * 0.41, h = r.range(0.45, 0.8), a = r.range(-0.05, 0.05), n = 4; k.soft(u, 1.86, 0.16, { kind: 'cloth', L: h, wave: 0.03, br: 0.03 }, (k) => { for (let j = 0; j < n; j++) k.b(c, 0.32, h / n + 0.004, 0.02, u, 1.85 - h * (j + 0.5) / n, 0.16, a); if (i % 2) k.b(c, 0.5, 0.14, 0.02, u, 1.76, 0.163); }); } },
  fuse: (k) => { k.b(0x54584e, 0.5, 0.7, 0.14, 0, 1.45, 0.07); k.b(0x3a3d36, 0.4, 0.55, 0.02, -0.05, 1.45, 0.15); for (let i = 0; i < 8; i++) k.b(i === 5 ? 0x8a2c1c : 0x77796a, 0.06, 0.1, 0.03, -0.16 + (i % 4) * 0.1, 1.32 + (i >> 2) * 0.24, 0.165); k.b(0x54584e, 0.03, 0.7, 0.4, 0.27, 1.45, 0.3, 0, 0.5); for (const u of [-0.1, 0.05]) k.cyl(0x4a4d45, 0.025, 1, u, 2.3, 0.06); },
  valve: (k) => { k.cyl(0x5e635b, 0.07, 2.8, 0, 1.4, 0.13); k.cyl(0x6e452e, 0.1, 0.1, 0, 1.1, 0.13); k.cyl(0x6e452e, 0.1, 0.1, 0, 2.2, 0.13); k.cyl(0x55584f, 0.025, 0.14, 0, 1.4, 0.25, Math.PI / 2); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.b(0x8a2f22, 0.12, 0.03, 0.03, Math.cos(a) * 0.14, 1.4 + Math.sin(a) * 0.14, 0.31, 0, 0, a + Math.PI / 2); } k.b(0x8a2f22, 0.28, 0.025, 0.025, 0, 1.4, 0.31); k.b(0x8a2f22, 0.025, 0.28, 0.025, 0, 1.4, 0.31); },
  barrel: (k, r) => { const c = r.pick([0x4a5a50, 0x6e452e, 0x5a5230]); for (const u of [0, 0.5].slice(0, r.int(1, 2))) { k.cyl(c, 0.2, 0.72, u, 0.36, 0.23); k.cyl(0x34362f, 0.208, 0.03, u, 0.24, 0.23); k.cyl(0x34362f, 0.208, 0.03, u, 0.5, 0.23); k.cyl(0x2c2e27, 0.18, 0.02, u, 0.725, 0.23); } },
  ladder: (k) => { for (const u of [-0.18, 0.18]) k.b(0x7c6a3a, 0.04, 2.3, 0.05, u, 1.12, 0.2, -0.14); for (let i = 0; i < 7; i++) k.b(0x7c6a3a, 0.36, 0.035, 0.035, 0, 0.25 + i * 0.29, 0.33 - i * 0.041); },
  sconce: (k) => { k.b(0x6a5426, 0.09, 0.2, 0.03, 0, 1.75, 0.015); k.b(0x6a5426, 0.03, 0.03, 0.1, 0, 1.72, 0.07); k.pot(0xd8c48c, 0.075, 0.15, 0, 1.84, 0.12); },
  sidetable: (k) => { k.b(0x4a3020, 0.7, 0.04, 0.3, 0, 0.74, 0.16); for (const u of [-0.31, 0.31]) for (const v of [0.05, 0.28]) k.b(0x3c2618, 0.035, 0.72, 0.035, u, 0.36, v); k.b(0x432a1a, 0.62, 0.1, 0.26, 0, 0.67, 0.16); k.pot(0x7a8078, 0.065, 0.22, 0, 0.87, 0.16, Math.PI); for (let i = 0; i < 5; i++) { k.b(0x3c3a20, 0.012, 0.28, 0.012, Math.sin(i * 1.3) * 0.05, 1.1, 0.16 + Math.cos(i * 1.3) * 0.04, 0.2 * Math.cos(i * 1.3), 0, -0.25 * Math.sin(i * 1.3)); k.ball(0x4a2620, 0.04, Math.sin(i * 1.3) * 0.1, 1.23 - i % 2 * 0.05, 0.16 + Math.cos(i * 1.3) * 0.07); } },
  trolley: (k) => { for (const y of [0.32, 0.82]) k.b(0x7a7456, 0.78, 0.03, 0.36, 0, y, 0.22); for (const u of [-0.36, 0.36]) for (const v of [0.06, 0.38]) { k.b(0x8a7440, 0.025, 0.8, 0.025, u, 0.46, v); k.cyl(0x23241e, 0.045, 0.02, u, 0.045, v, Math.PI / 2); } k.b(0xa8a288, 0.8, 0.26, 0.37, 0, 0.71, 0.22); k.ball(0x9a9c90, 0.13, -0.12, 0.85, 0.22, 0.85); k.ball(0x6a6c60, 0.02, -0.12, 0.98, 0.22); k.cyl(0x3a4a34, 0.035, 0.2, 0.18, 0.94, 0.2); k.cyl(0x3a4a34, 0.013, 0.1, 0.18, 1.08, 0.2); k.b(0x6e1c14, 0.1, 0.005, 0.16, 0.06, 0.843, 0.3); },
  gurney: (k, r) => { k.b(0x6a6e64, 1.7, 0.05, 0.46, 0, 0.62, 0.28); for (const u of [-0.7, 0.7]) { for (const v of [0.08, 0.48]) { k.b(0x5a5e54, 0.03, 0.55, 0.03, u, 0.34, v); k.cyl(0x22231d, 0.06, 0.03, u, 0.06, v, Math.PI / 2); } k.b(0x5a5e54, 0.03, 0.3, 0.46, u * 1.2, 0.78, 0.28); } k.b(0x8f8f7c, 1.6, 0.09, 0.44, 0, 0.69, 0.28); if (r.chance(0.65)) { const c = 0xa6a48e; k.ball(c, 0.12, -0.62, 0.84, 0.28); k.b(c, 0.55, 0.2, 0.42, -0.25, 0.83, 0.28); k.b(c, 0.75, 0.15, 0.36, 0.36, 0.8, 0.28); k.b(c, 0.1, 0.24, 0.24, 0.74, 0.85, 0.28); k.b(c, 1.5, 0.36, 0.01, 0, 0.6, 0.505); if (r.chance(0.5)) { k.b(0x8a7a66, 0.05, 0.4, 0.04, -0.1, 0.52, 0.53); k.b(0x8a7a66, 0.06, 0.1, 0.03, -0.1, 0.29, 0.53); } } },
  drip: (k) => { for (let i = 0; i < 4; i++) k.b(0x6a6e64, 0.26, 0.025, 0.025, Math.cos(i * 1.57) * 0.12, 0.04, 0.2 + Math.sin(i * 1.57) * 0.12, 0, -i * 1.57); k.b(0x7a7e74, 0.022, 1.75, 0.022, 0, 0.9, 0.2); k.b(0x7a7e74, 0.24, 0.02, 0.02, 0, 1.77, 0.2); k.soft(0.1, 1.77, 0.2, { L: 0.5, w: 5, br: 0.006, free: 1 }, (k) => { k.b(0x8c3a2e, 0.1, 0.18, 0.04, 0.1, 1.64, 0.2); k.b(0x5a2018, 0.008, 0.8, 0.008, 0.1, 1.16, 0.2, 0, 0, 0.1); }); },
  rail: (k) => { k.b(0x6c5a3c, 1.5, 0.12, 0.035, 0, 0.92, 0.05); },
  sink: (k) => { k.b(0x9c9c8a, 0.48, 0.16, 0.34, 0, 0.84, 0.17); k.b(0x5a5c50, 0.38, 0.01, 0.22, 0, 0.922, 0.19); k.b(0x9c9c8a, 0.12, 0.76, 0.12, 0, 0.38, 0.08); k.b(0x7a7e74, 0.03, 0.14, 0.03, 0, 0.98, 0.05); k.b(0x7a7e74, 0.03, 0.03, 0.12, 0, 1.05, 0.1); k.b(0x4c5450, 0.4, 0.5, 0.02, 0, 1.5, 0.01); },
  cooler: (k) => { k.b(0x9a9a86, 0.32, 0.95, 0.3, 0, 0.475, 0.17); k.b(0x54564c, 0.2, 0.14, 0.02, 0, 0.74, 0.325); k.cyl(0x5c7a7c, 0.13, 0.34, 0, 1.16, 0.17); k.cyl(0x4c686a, 0.05, 0.08, 0, 0.98, 0.17); },
  copier: (k) => { k.b(0x8c8a78, 0.72, 0.85, 0.4, 0, 0.425, 0.21); k.b(0x5a5b50, 0.6, 0.02, 0.34, 0, 0.862, 0.21); k.b(0x7c7a69, 0.7, 0.05, 0.38, 0, 0.98, 0.1, -0.6); k.b(0x35372f, 0.18, 0.02, 0.1, 0.24, 0.87, 0.36); for (const y of [0.2, 0.42]) k.b(0x6c6b5c, 0.62, 0.17, 0.02, -0.02, y, 0.415); k.b(0xb8b49c, 0.2, 0.01, 0.28, 0.46, 0.55, 0.2, 0, 0, 0.15); },
  files: (k, r) => { for (let i = 0; i < 2; i++) { k.b(0x5c6054, 0.42, 1.24, 0.36, i * 0.44 - 0.22, 0.62, 0.19); for (let j = 0; j < 4; j++) { const o = r.chance(0.18) ? 0.13 : 0; k.b(0x6c7064, 0.37, 0.26, 0.02 + o, i * 0.44 - 0.22, 0.17 + j * 0.3, 0.375 + o / 2); k.b(0x35372f, 0.1, 0.02, 0.02, i * 0.44 - 0.22, 0.22 + j * 0.3, 0.39 + o); } } k.b(0x7a6242, 0.34, 0.24, 0.28, -0.2, 1.36, 0.18, 0, 0.1); },
  clock: (k) => { k.cyl(0x3a3b33, 0.17, 0.05, 0, 2.05, 0.025, Math.PI / 2); k.cyl(0xb8b49c, 0.15, 0.052, 0, 2.05, 0.026, Math.PI / 2); k.b(0x22231d, 0.012, 0.11, 0.01, 0, 2.1, 0.056); k.b(0x22231d, 0.012, 0.08, 0.01, 0.025, 2.02, 0.056, 0, 0, 0.8); k.soft(0, 2.05, 0.06, { kind: 'tick' }, (k) => k.b(0x7a241c, 0.007, 0.13, 0.006, 0, 2.09, 0.06)); },
  lockers: (k, r) => { const c = r.pick([0x4a5c5a, 0x6a4a34, 0x5a6048]), open = r.int(0, 4); for (let i = 0; i < 5; i++) { const u = (i - 2) * 0.34; k.b(i === open ? 0x1a1b15 : c, 0.32, 1.8, i === open ? 0.05 : 0.28, u, 0.95, i === open ? 0.03 : 0.15); if (i === open) { k.b(c, 0.02, 1.8, 0.28, u + 0.16, 0.95, 0.15); k.b(c, 0.02, 1.8, 0.28, u - 0.16, 0.95, 0.15); k.b(c, 0.3, 0.02, 0.28, u, 1.84, 0.15); k.b(0x3a2c30, 0.2, 0.7, 0.1, u, 1.2, 0.12); k.b(c, 0.02, 1.74, 0.3, u + 0.2, 0.95, 0.42, 0, 0.25); } else { for (let j = 0; j < 3; j++) k.b(0x24251f, 0.18, 0.015, 0.01, u, 1.6 + j * 0.05, 0.292); k.b(0x8a8c7e, 0.02, 0.09, 0.02, u + 0.1, 1, 0.3); } } k.b(0x3a3c34, 1.72, 0.06, 0.28, 0, 0.03, 0.15); },
  smallchair: (k, r) => { const c = r.pick([0x7a3a2c, 0x3c5668, 0x8a7434]); k.b(c, 0.28, 0.03, 0.27, 0, 0.28, 0.2); k.b(c, 0.28, 0.22, 0.03, 0, 0.45, 0.06); for (const u of [-0.12, 0.12]) for (const v of [0.08, 0.31]) k.b(0x5a5c52, 0.02, 0.28, 0.02, u, 0.14, v); },
  hooks: (k, r) => { k.b(0x5c4330, 1.3, 0.1, 0.03, 0, 1.25, 0.02); for (let i = 0; i < 5; i++) { k.b(0x7a6a40, 0.02, 0.03, 0.08, -0.5 + i * 0.25, 1.23, 0.06); if (r.chance(0.35)) { const c = r.pick([0x7a3a2c, 0x3c5668, 0x8a7434]); k.soft(-0.5 + i * 0.25, 1.23, 0.08, { kind: 'cloth', L: 0.42, br: 0.008 }, (k) => { k.b(c, 0.2, 0.4, 0.09, -0.5 + i * 0.25, 1.02, 0.08); k.b(c, 0.28, 0.1, 0.07, -0.5 + i * 0.25, 1.15, 0.08); }); } } },
  doll: (k) => { k.b(0x6a3c3a, 0.13, 0.17, 0.1, 0, 0.1, 0.12, -0.15); k.ball(0xb09a80, 0.075, 0, 0.25, 0.1); k.b(0x3a2618, 0.16, 0.07, 0.13, 0, 0.3, 0.08); for (const u of [-0.045, 0.045]) { k.b(0xb09a80, 0.045, 0.045, 0.18, u, 0.03, 0.24); k.b(0x1a1a14, 0.018, 0.022, 0.01, u * 0.7, 0.26, 0.172); } },
  drawers: (k, r) => { k.b(0x5c625c, 2.5, 1.9, 0.12, 0, 1.0, 0.06); const o = r.int(0, 2); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const u = -0.93 + i * 0.62, y = 0.36 + j * 0.6; if (j === 1 && i === o) { k.b(0x14160f, 0.55, 0.5, 0.02, u, y, 0.122); k.b(0x7c827a, 0.5, 0.03, 0.42, u, y - 0.16, 0.3); k.b(0x9c9a86, 0.42, 0.16, 0.36, u, y - 0.06, 0.24); for (const q of [-0.06, 0.06]) { k.b(0x8e8a78, 0.07, 0.17, 0.05, u + q, y + 0.0, 0.46); } k.b(0xb4a888, 0.07, 0.1, 0.005, u + 0.06, y - 0.1, 0.5); k.b(0x7a8078, 0.55, 0.5, 0.03, u + 0.38, y, 0.3, 0, 1.2); } else { k.b(0x7a8078, 0.56, 0.54, 0.03, u, y, 0.135); k.b(0x3c3f38, 0.16, 0.035, 0.03, u, y - 0.12, 0.16); k.b(0xa8a48c, 0.1, 0.06, 0.005, u, y + 0.12, 0.153); } } },
  cables: (k, r) => { for (let i = 0; i < 3; i++) { const h = r.range(0.4, 0.75); k.soft(i * 0.12, 2.75, 0.16 + i * 0.05, { L: h, br: 0.05 }, (k) => { for (let j = 0; j < 3; j++) k.b(0x1e1f19, 0.02, h / 3 + 0.01, 0.02, i * 0.12, 2.75 - h * (j + 0.5) / 3, 0.16 + i * 0.05); }); } },
  gifts: (k) => { for (const [c, w, u, v, ry] of [[0x6a2c2c, 0.32, 0, 0.2, 0.1], [0x33506a, 0.22, 0.3, 0.17, -0.3], [0x7a6a30, 0.18, 0.04, 0.2, 0.5]]) { const y = c === 0x7a6a30 ? 0.36 + w / 2 - 0.04 : w / 2; k.b(c, w, w, w, u, y, v, 0, ry); k.b(0xb8aa7c, w + 0.008, w + 0.008, 0.035, u, y, v, 0, ry); k.b(0xb8aa7c, 0.035, w + 0.008, w + 0.008, u, y, v, 0, ry); } },
  cake: (k) => { k.b(0x9c9478, 0.95, 0.03, 0.4, 0, 0.74, 0.22); k.b(0x8c846a, 0.95, 0.34, 0.01, 0, 0.58, 0.425); for (const u of [-0.42, 0.42]) for (const v of [0.05, 0.38]) k.b(0x5a4a34, 0.035, 0.72, 0.035, u, 0.37, v); k.cyl(0xb09a86, 0.15, 0.13, 0, 0.82, 0.22); k.cyl(0x6a2c24, 0.152, 0.02, 0, 0.88, 0.22); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.b(0xb0a890, 0.012, 0.08, 0.012, Math.cos(a) * 0.1, 0.93, 0.22 + Math.sin(a) * 0.1); k.soft(Math.cos(a) * 0.1, 0.97, 0.22 + Math.sin(a) * 0.1, { kind: 'flame', L: 0.05, w: 11, c: 5, br: 0.15 }, (k) => k.ball(0xf0b860, 0.013, Math.cos(a) * 0.1, 0.985, 0.22 + Math.sin(a) * 0.1, 1.6)); } for (const u of [-0.33, 0.33]) { k.cyl(0xa8a48c, 0.08, 0.01, u, 0.76, 0.24); } },
  // ---- burnt
  beam: (k, r) => { k.b(0x14110d, 0.16, 2.5, 0.14, 0, 1.15, 0.26, 0.16, 0, r.range(-0.28, 0.28)); k.b(0x1c1712, 0.12, 1.1, 0.1, 0.34, 0.5, 0.2, 0.25, 0, 0.7); for (let i = 0; i < 5; i++) k.b(i % 2 ? 0xb8481c : 0x7a2a12, 0.03, 0.02, 0.02, r.range(-0.12, 0.12), 0.3 + i * 0.3, 0.34); },
  ash: (k, r) => { for (let i = 0; i < 7; i++) { const w = r.range(0.12, 0.34); k.b([0x1a1713, 0x2a2620, 0x3a362e][i % 3], w, r.range(0.05, 0.16), w, r.range(-0.4, 0.4), 0.05, r.range(0.1, 0.42), r.range(-0.3, 0.3), r() * 3, r.range(-0.3, 0.3)); } k.b(0xc0501c, 0.05, 0.03, 0.04, 0.05, 0.13, 0.28); },
  springs: (k) => { k.b(0x2e2820, 1.5, 0.04, 0.04, 0, 0.42, 0.06); k.b(0x2e2820, 1.5, 0.04, 0.04, 0, 0.42, 0.44); for (let i = 0; i < 10; i++) { k.cyl(0x3a332a, 0.03, 0.12, -0.67 + i * 0.15, 0.36, 0.16); k.cyl(0x3a332a, 0.03, 0.12, -0.67 + i * 0.15, 0.36, 0.34); } for (const u of [-0.74, 0.74]) for (const v of [0.06, 0.44]) k.b(0x2e2820, 0.04, u < 0 ? 1.0 : 0.6, 0.04, u, u < 0 ? 0.5 : 0.3, v); k.b(0x2e2820, 0.03, 0.04, 0.4, -0.74, 0.9, 0.25); },
  hose: (k) => { k.b(0x5a1c14, 0.6, 0.7, 0.14, 0, 1.3, 0.07); k.b(0x1a1612, 0.5, 0.6, 0.02, 0, 1.3, 0.145); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.b(0x6a5a40, 0.16, 0.05, 0.05, Math.cos(a) * 0.17, 1.3 + Math.sin(a) * 0.17, 0.16, 0, 0, a + Math.PI / 2); } k.b(0x6a5a40, 0.04, 0.8, 0.04, 0.2, 0.75, 0.17); },
  // ---- chapel
  pew: (k) => { const c = 0x4a2e1c; k.b(c, 1.5, 0.05, 0.34, 0, 0.44, 0.24); k.b(0x3e2616, 1.5, 0.5, 0.04, 0, 0.72, 0.06, -0.1); k.b(0x5a3822, 1.54, 0.05, 0.07, 0, 0.98, 0.04); for (const u of [-0.72, 0.72]) { k.b(0x3e2616, 0.06, 0.66, 0.4, u, 0.33, 0.22); k.b(0x5a3822, 0.07, 0.05, 0.4, u, 0.67, 0.22); } },
  candles: (k, r) => { k.b(0x3a2a1c, 0.62, 0.05, 0.24, 0, 0.8, 0.16); k.b(0x3a2a1c, 0.05, 0.8, 0.05, 0, 0.4, 0.16); k.b(0x3a2a1c, 0.34, 0.04, 0.24, 0, 0.03, 0.16); for (let i = 0; i < 9; i++) { const u = -0.26 + (i % 5) * 0.13, v = 0.1 + (i > 4 ? 0.12 : 0), h = r.range(0.07, 0.2); k.cyl(0xb8ac8a, 0.024, h, u, 0.825 + h / 2, v); if (r.chance(0.8)) k.soft(u, 0.83 + h, v, { kind: 'flame', L: 0.06, w: 11, c: 5, br: 0.15 }, (k) => k.ball(0xffca6a, 0.017, u, 0.85 + h, v, 1.8)); } },
  arch: (k, r) => { for (let i = 0; i < 15; i++) { const a = Math.PI * i / 14, u = Math.cos(a) * 0.55, y = 1.35 + Math.sin(a) * 0.75; k.ball(r.pick([0x9a9078, 0x8a8068, 0x6a3a30]), 0.075, u, y, 0.07); k.b(0x3a4028, 0.11, 0.03, 0.08, u + 0.05, y - 0.05, 0.05, 0, r() * 3, r() * 3); } for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { k.ball(r.pick([0x9a9078, 0x7a7058, 0x5a3028]), 0.065, s * 0.55 + r.range(-0.03, 0.03), 0.15 + i * 0.18, 0.07); k.b(0x343a24, 0.1, 0.03, 0.08, s * 0.55, 0.22 + i * 0.18, 0.05, 0, r() * 3, r() * 3); } },
  niche: (k) => { k.b(0x3a281a, 0.56, 0.95, 0.12, 0, 1.6, 0.06); k.b(0x16120e, 0.44, 0.82, 0.02, 0, 1.6, 0.125); k.pot(0x4a5868, 0.12, 0.5, 0, 1.48, 0.17); k.ball(0xa08464, 0.06, 0, 1.8, 0.17); k.pot(0x4a5868, 0.085, 0.14, 0, 1.83, 0.155); for (let i = 0; i < 9; i++) { const a = Math.PI * i / 8; k.b(0xb8923a, 0.02, 0.09, 0.01, Math.cos(a) * 0.14, 1.82 + Math.sin(a) * 0.14, 0.14, 0, 0, a - Math.PI / 2); } k.b(0x3a281a, 0.6, 0.05, 0.24, 0, 1.12, 0.12); for (const u of [-0.2, 0.2]) { k.cyl(0x7a2018, 0.03, 0.1, u, 1.2, 0.16); k.soft(u, 1.25, 0.16, { kind: 'flame', L: 0.05, w: 11, c: 5, br: 0.15 }, (k) => k.ball(0xffb050, 0.014, u, 1.27, 0.16, 1.7)); } },
  // ---- nursery
  crib: (k) => { const c = 0x9a9078; k.b(0x8c8268, 1.05, 0.08, 0.5, 0, 0.4, 0.3); k.b(0xa8a088, 0.95, 0.09, 0.44, 0, 0.47, 0.3); for (const v of [0.05, 0.55]) { k.b(c, 1.1, 0.04, 0.03, 0, 0.92, v); for (let i = 0; i < 9; i++) k.b(c, 0.02, 0.5, 0.02, -0.5 + i * 0.125, 0.66, v); } for (const u of [-0.54, 0.54]) for (const v of [0.05, 0.55]) k.b(c, 0.045, 1.0, 0.045, u, 0.5, v); k.b(0x6a3c3a, 0.4, 0.07, 0.42, 0.22, 0.53, 0.3); },
  horse: (k) => { const c = 0x7a5a3c; k.soft(0, 0.02, 0.26, { kind: 'rock', L: 0.6, w: 4.4, c: 0.28, br: 0.002 }, (k) => { k.b(c, 0.5, 0.2, 0.16, 0, 0.5, 0.26); k.b(c, 0.13, 0.32, 0.12, 0.26, 0.68, 0.26, 0, 0, -0.35); k.b(c, 0.24, 0.12, 0.11, 0.38, 0.83, 0.26, 0, 0, -0.3); for (const u of [-0.18, 0.18]) for (const v of [0.18, 0.34]) k.b(0x6a4c32, 0.05, 0.34, 0.05, u, 0.28, v, 0, 0, u * 0.8); for (const v of [0.16, 0.36]) { k.b(0x6a2c24, 0.4, 0.04, 0.05, 0, 0.05, v); for (const s of [-1, 1]) k.b(0x6a2c24, 0.22, 0.04, 0.05, s * 0.28, 0.1, v, 0, 0, s * 0.45); } k.b(0x6a2c24, 0.2, 0.05, 0.18, -0.02, 0.62, 0.26); for (let i = 0; i < 4; i++) k.b(0x2a1c14, 0.05, 0.11, 0.05, 0.17 + i * 0.05, 0.74 + i * 0.05, 0.26, 0, 0, -0.3); k.b(0x2a1c14, 0.05, 0.3, 0.05, -0.29, 0.44, 0.26, 0, 0, -0.25); for (const v of [0.2, 0.32]) k.ball(0x0c0a08, 0.016, 0.38, 0.86, v); }); },
  blocks: (k, r) => { for (let i = 0; i < 7; i++) k.b(r.pick([0x7a3a2c, 0x3c5668, 0x8a7434, 0x4e6a3c]), 0.11, 0.11, 0.11, i < 4 ? -0.24 + i * 0.15 : -0.16 + (i - 4) * 0.13, i < 4 ? 0.055 : 0.165 + (i === 6 ? 0.11 : 0), i < 4 ? 0.2 : 0.21, 0, r() * 1.5); },
  mobile: (k) => { k.soft(0, 2.67, 0.3, { kind: 'spin', L: 0.7, br: 0.03, free: 1 }, (k) => { k.b(0x6a5a44, 0.012, 0.5, 0.012, 0, 2.42, 0.3); k.b(0x6a5a44, 0.5, 0.012, 0.012, 0, 2.17, 0.3); k.b(0x6a5a44, 0.012, 0.012, 0.5, 0, 2.17, 0.3); [[-0.24, 0.3, 0x9a9078], [0.24, 0.3, 0x6a3c3a], [0, 0.06, 0x3c5668], [0, 0.54, 0x8a7434]].forEach(([u, v, c], i) => { k.b(0x6a5a44, 0.006, 0.2 + i * 0.03, 0.006, u, 2.06, v); k.ball(c, 0.05, u, 1.93 - i * 0.03, v, 0.8); }); }); },
  // ---- cantina
  bar: (k, r) => { k.b(0x4a2a18, 1.7, 0.95, 0.4, 0, 0.475, 0.22); k.b(0x6a4224, 1.78, 0.05, 0.48, 0, 0.97, 0.24); for (let i = 0; i < 4; i++) k.b(0x5a3420, 0.36, 0.7, 0.02, -0.63 + i * 0.42, 0.47, 0.43); k.b(0x9a7a3a, 1.7, 0.03, 0.03, 0, 0.18, 0.5); for (let i = 0; i < 6; i++) { const u = -0.7 + i * 0.27 + r.range(-0.05, 0.05), c = r.pick([0x3a4a28, 0x6a4418, 0x8a8474, 0x4a2018]); k.cyl(c, 0.035, 0.2, u, 1.09, 0.2); k.cyl(c, 0.013, 0.09, u, 1.23, 0.2); } k.b(0x8a8a78, 0.07, 0.09, 0.07, 0.3, 1.04, 0.36); },
  stool: (k, r) => { const f = r.chance(0.3); if (f) { k.cyl(0x6a2c22, 0.16, 0.06, 0.3, 0.16, 0.24, 0, 0, 1.5); k.b(0x5a5c52, 0.55, 0.03, 0.03, 0, 0.15, 0.24); return; } k.cyl(0x6a2c22, 0.16, 0.06, 0, 0.72, 0.24); k.cyl(0x5a5c52, 0.02, 0.7, 0, 0.36, 0.24); k.cyl(0x5a5c52, 0.15, 0.02, 0, 0.01, 0.24); k.cyl(0x5a5c52, 0.12, 0.015, 0, 0.28, 0.24); },
  jukebox: (k) => { k.b(0x5a2c1a, 0.8, 1.15, 0.42, 0, 0.58, 0.22); for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.b(i % 2 ? 0xd8782a : 0xc8a83a, 0.16, 0.1, 0.4, Math.cos(a) * 0.35, 1.15 + Math.sin(a) * 0.28, 0.22, 0, 0, a + Math.PI / 2); } k.b(0x1a1410, 0.56, 0.32, 0.02, 0, 1.16, 0.44); k.b(0xe8b050, 0.5, 0.05, 0.02, 0, 0.94, 0.45); for (let i = 0; i < 7; i++) k.b(i % 2 ? 0x8a8a78 : 0x6a2018, 0.045, 0.04, 0.03, -0.21 + i * 0.07, 0.87, 0.45); k.b(0x3a2014, 0.6, 0.5, 0.02, 0, 0.42, 0.44); for (let i = 0; i < 5; i++) k.b(0xa8863a, 0.02, 0.46, 0.02, -0.22 + i * 0.11, 0.42, 0.455); },
  picado: (k, r) => { k.b(0x8a8470, 1.7, 0.006, 0.006, 0, 2.5, 0.35); for (let i = 0; i < 6; i++) { const c = [0x8a2a3a, 0x3a6a6a, 0xa07a2a, 0x5a3a6a, 0x4a7a3a][(i + (r() * 5 | 0)) % 5], u = -0.7 + i * 0.28; k.soft(u, 2.5, 0.35, { kind: 'cloth', L: 0.32, w: 6.5, wave: 0.05, br: 0.09, free: 1 }, (k) => { k.b(c, 0.22, 0.09, 0.004, u, 2.45, 0.35); for (const q of [-0.085, 0, 0.085]) k.b(c, 0.03, 0.15, 0.004, u + q, 2.34, 0.35); k.b(c, 0.22, 0.03, 0.004, u, 2.27, 0.35); for (const q of [-0.07, 0, 0.07]) k.b(c, 0.03, 0.05, 0.004, u + q, 2.23, 0.35); }); } },
  balloon: (k, r) => { const c = r.pick([0x7a2a26, 0x35566e, 0x8a7630, 0x4e6a3c]), y = r.range(2.2, 2.42); const O = { kind: 'up', L: 1.05, w: 2.3, c: 0.7, br: 0.05 }; k.soft(0, y - 1.05, 0.2, O, (k) => { k.ball(c, 0.14, 0, y, 0.2, 1.2); for (let j = 0; j < 3; j++) k.b(0x8a8470, 0.006, 0.3, 0.006, 0, y - 0.3 - j * 0.3, 0.2); }); if (r.chance(0.5)) { { const d = r.pick([0x7a2a26, 0x35566e, 0x8a7630]); k.soft(0.26, y - 1.1, 0.18, O, (k) => { k.ball(d, 0.13, 0.26, y - 0.14, 0.18, 1.2); for (let j = 0; j < 3; j++) k.b(0x8a8470, 0.006, 0.27, 0.006, 0.26, y - 0.4 - j * 0.27, 0.18); }); } } },
};
const SIZE = { bag: 0.5, plant: 0.3, bike: 0.85, stroller: 0.6, chair: 0.35, boxes: 0.6, clothes: 0.95, fuse: 0.4, valve: 0.25, barrel: 0.7, ladder: 0.3, sconce: 0.12, sidetable: 0.45, trolley: 0.5, gurney: 0.95, drip: 0.25, rail: 0.75, sink: 0.35, cooler: 0.25, copier: 0.55, files: 0.5, clock: 0.2, lockers: 0.9, smallchair: 0.25, hooks: 0.65, doll: 0.2, drawers: 1.28, cables: 0.3, gifts: 0.45, cake: 0.55, balloon: 0.35, beam: 0.5, ash: 0.5, springs: 0.8, hose: 0.35, pew: 0.8, candles: 0.35, arch: 0.65, niche: 0.32, crib: 0.62, horse: 0.5, blocks: 0.4, mobile: 0.3, bar: 0.92, stool: 0.3, jukebox: 0.45, picado: 0.88 };
const WIDEP = ['stroller', 'gurney', 'trolley', 'copier', 'lockers', 'drawers', 'cake', 'files', 'crib', 'bar', 'jukebox', 'horse']; // stick out more than 0.4 m

/** Storeys that always have a lamp swinging on a cord. */
const LAMPS = ['utility', 'flood', 'burnt', 'cantina', 'morgue'];
/** Per theme: [prop, how many (0..1 = chance)], pictures, floor. */
const DRESS = {
  apartment: { items: [['clothes', 0.8], ['bike', 0.6], ['stroller', 0.45], ['plant', 0.7], ['bag', 2], ['boxes', 0.7], ['chair', 0.5]], pics: ['missing', 'paper', 'paper'], mats: true, floor: [['puddle', 1]] },
  utility: { items: [['fuse', 1], ['valve', 2], ['barrel', 2], ['ladder', 0.7], ['boxes', 0.7]], pics: ['danger', 'paper'], floor: [['puddle', 2]] },
  hotel: { items: [['sconce', 4], ['sidetable', 1], ['trolley', 0.8], ['plant', 1], ['chair', 0.7]], pics: ['portrait', 'portrait', 'land', 'portrait', 'land'], runner: true },
  hospital: { items: [['gurney', 1], ['drip', 1], ['rail', 3], ['sink', 0.8], ['chair', 2]], pics: ['quiet', 'paper'], line: 'rgba(110,44,34,0.75)', floor: [['smear', 0.6]] },
  office: { items: [['copier', 0.9], ['cooler', 1], ['files', 1], ['clock', 1], ['plant', 1], ['chair', 1]], pics: ['paper', 'land', 'paper'], floor: [['paper', 3]] },
  school: { items: [['lockers', 1.6], ['hooks', 1], ['smallchair', 3], ['doll', 0.8], ['clock', 1]], pics: ['kid', 'kid', 'kid', 'kid', 'board'], floor: [['hop', 1]] },
  morgue: { items: [['drawers', 1], ['gurney', 1], ['sink', 1], ['drip', 0.4], ['files', 0.5]], pics: ['cold', 'paper'], floor: [['smear', 1], ['puddle', 1]] },
  flood: { items: [['cables', 3], ['barrel', 1], ['bag', 1], ['chair', 1], ['valve', 1], ['boxes', 0.6]], pics: ['danger', 'missing'] },
  party: { items: [['cake', 1], ['balloon', 5], ['gifts', 2], ['smallchair', 2], ['doll', 0.6]], pics: ['kid', 'kid'], banner: true, floor: [['confetti', 5]] },
  burnt: { items: [['beam', 2], ['ash', 3], ['springs', 0.8], ['hose', 1], ['cables', 2], ['chair', 0.6]], pics: ['portrait', 'missing', 'portrait'], soot: true, floor: [['scorch', 4]] },
  chapel: { items: [['pew', 2], ['candles', 2], ['niche', 1], ['arch', 1], ['sconce', 2]], pics: ['portrait', 'land'], runner: true, floor: [['confetti', 2]] },
  nursery: { items: [['crib', 1], ['crib', 0.6], ['horse', 1], ['blocks', 2], ['mobile', 1], ['doll', 1.4], ['smallchair', 1]], pics: ['kid', 'kid', 'kid', 'portrait'], floor: [['hop', 1]] },
  cantina: { items: [['bar', 1], ['jukebox', 1], ['stool', 3], ['picado', 3], ['barrel', 0.7], ['boxes', 0.5]], pics: ['land', 'missing', 'portrait'], floor: [['puddle', 2]] },
};
/** The rooms: what stands in there, the colour of its lamp, how it burns. */
const ROOMS = {
  apartment: { wall: 0x7a705a, floor: 0x4a3a2a, lamp: 0xffc070, k: 1, kind: 'bed' }, utility: { wall: 0x54564a, floor: 0x35372f, lamp: 0xff5a30, k: 0.9, kind: 'boiler' },
  hotel: { wall: 0x7a5444, floor: 0x4a2620, lamp: 0xffb060, k: 1, kind: 'bed' }, hospital: { wall: 0x87907e, floor: 0x5a6054, lamp: 0xc8f0d0, k: 1, kind: 'ward' },
  office: { wall: 0x76725e, floor: 0x44463c, lamp: 0x9ad0e8, k: 0.75, kind: 'desk', flick: 1 }, school: { wall: 0x7c8468, floor: 0x54482e, lamp: 0xe8e0a0, k: 0.9, kind: 'class' },
  morgue: { wall: 0x7a8884, floor: 0x4a5452, lamp: 0x9ce0e8, k: 0.9, kind: 'ward' }, flood: { wall: 0x4e5a4a, floor: 0x26322a, lamp: 0x70c090, k: 0.7, kind: 'boiler', flick: 1 }, party: { wall: 0x8a6a5a, floor: 0x5a4030, lamp: 0xff9050, k: 0.9, kind: 'class', flick: 1 },
  burnt: { wall: 0x3a332a, floor: 0x1e1a15, lamp: 0xff6a20, k: 0.95, kind: 'boiler', flick: 1 }, chapel: { wall: 0x7c705c, floor: 0x4a2c20, lamp: 0xffc060, k: 1, kind: 'altar', flick: 1 },
  nursery: { wall: 0x8a7a72, floor: 0x5c4438, lamp: 0xffb890, k: 0.9, kind: 'cots' }, cantina: { wall: 0x6a6a50, floor: 0x3c2a1c, lamp: 0xff9a3a, k: 1, kind: 'store' },
};

/** A room, painted with the light of its own lamp. Drawn only while its door is open. */
function buildRoom(name, s, z, rng) {
  const t = ROOMS[name] || ROOMS.apartment, back = R.wall + 0.06 + R.depth, lx = s * (R.wall + 1.5), h = 2.6, L = new THREE.Vector3(lx, 2.25, z), d = new THREE.Vector3(), lc = new THREE.Color(t.lamp).multiplyScalar(1.5 * t.k), k = new Paint((p, n) => { d.subVectors(L, p); const q = d.length(); return 0.1 + 1.5 * Math.max(0.12, n.dot(d) / q) / (0.55 + q * q * 0.5); });
  const N = 5, w = R.wide * 2 / N, dd = R.depth / N, mid = R.wall + 0.06; k.wall(s, z, back); // (from its back wall, looking out)
  for (let i = 0; i < N; i++) { const u = -R.wide + w * (i + 0.5); for (let j = 0; j < N; j++) { const v = dd * (j + 0.5); k.b(t.floor, w, 0.02, dd, u, -0.01, v); k.b(0x5c5a4c, w, 0.02, dd, u, h, v); const y = h / N * (j + 0.5); k.b(t.wall, w, h / N, 0.02, u, y, 0); for (const e of [-1, 1]) k.b(t.wall, 0.02, h / N, dd, e * R.wide, h / N * (i + 0.5), v); } }
  k.b(0xffffff, 0.3, 0.05, 0.3, 0, h - 0.04, back - Math.abs(lx)); const c = (a) => a[Math.floor(rng() * a.length)];
  if (t.kind === 'bed') { k.b(0x3c2a1c, 1, 0.3, 1.9, -0.7, 0.2, 1.05); k.b(0x8c846c, 0.95, 0.16, 1.85, -0.7, 0.43, 1.05); k.b(c([0x5a2a26, 0x34424c]), 0.97, 0.18, 1.1, -0.7, 0.45, 1.4); k.b(0xa09a82, 0.6, 0.12, 0.35, -0.7, 0.56, 0.3); k.b(0x4a3424, 0.8, 1.8, 0.45, 0.8, 0.9, 0.28); k.b(0x17140e, 0.36, 1.7, 0.02, 0.62, 0.9, 0.51); }
  else if (t.kind === 'boiler') { k.cyl(0x5a4a3c, 0.5, 1.7, 0.1, 0.95, 0.65); k.cyl(0x3a332a, 0.53, 0.08, 0.1, 0.5, 0.65); k.cyl(0x3a332a, 0.53, 0.08, 0.1, 1.4, 0.65); k.b(0xffffff, 0.3, 0.16, 0.05, 0.1, 0.7, 1.14); for (const u of [-0.7, -0.9]) k.cyl(0x6a5a48, 0.06, 2.6, u, 1.3, 0.2); }
  else if (t.kind === 'ward') { k.b(0x8c9084, 0.9, 0.08, 1.9, -0.65, 0.55, 1.05); k.b(0xa4a694, 0.86, 0.14, 1.8, -0.65, 0.66, 1.05); k.b(0x5a5e54, 0.9, 0.9, 0.04, -0.65, 0.6, 0.1); k.b(0x7c8a7c, 0.03, 1.9, 1.5, 0.05, 1.15, 0.85); for (let i = 0; i < 5; i++) k.b(0x6c7a6c, 0.06, 1.9, 0.05, 0.06, 1.15, 0.2 + i * 0.3); }
  else if (t.kind === 'desk') { k.b(0x5a4a38, 1.5, 0.05, 0.7, 0, 0.74, 0.5); k.b(0x4a3c2c, 0.05, 0.72, 0.65, -0.7, 0.36, 0.5); k.b(0x4a3c2c, 0.05, 0.72, 0.65, 0.7, 0.36, 0.5); k.b(0x7a7866, 0.44, 0.38, 0.4, 0.05, 0.97, 0.45); k.b(0xffffff, 0.34, 0.27, 0.02, 0.05, 0.99, 0.66); k.b(0x35372f, 0.45, 0.5, 0.06, 0.1, 0.8, 1.2, 0.1, 0.5); }
  else if (t.kind === 'altar') { k.b(0x4a2e1c, 1.5, 0.9, 0.5, 0, 0.45, 0.4); k.b(0xb0a68c, 1.56, 0.04, 0.56, 0, 0.92, 0.4); k.b(0xb0a68c, 1.5, 0.3, 0.01, 0, 0.77, 0.685); k.b(0xa8863a, 0.05, 0.7, 0.05, 0, 1.3, 0.25); k.b(0xa8863a, 0.36, 0.05, 0.05, 0, 1.42, 0.25); for (let i = 0; i < 8; i++) { const u = -0.65 + (i > 3 ? i + 1.4 : i) * 0.14; k.cyl(0xc0b490, 0.025, 0.12 + (i * 5 % 4) * 0.04, u, 1.02, 0.4); k.b(0xffffff, 0.02, 0.04, 0.02, u, 1.13 + (i * 5 % 4) * 0.02, 0.4); } }
  else if (t.kind === 'cots') { for (const s of [-1, 1]) { k.b(0x8c8268, 0.75, 0.3, 1.6, s * 0.72, 0.2, 0.9); k.b(0xa8a088, 0.72, 0.14, 1.55, s * 0.72, 0.42, 0.9); k.b(0x6a3c3a, 0.74, 0.15, 0.95, s * 0.72, 0.44, 1.2); k.b(0xb0a890, 0.5, 0.1, 0.3, s * 0.72, 0.53, 0.3); k.b(0x8c8268, 0.75, 0.8, 0.04, s * 0.72, 0.5, 0.06); } k.b(0x6a5440, 0.36, 0.5, 0.3, 0, 0.25, 0.2); }
  else if (t.kind === 'store') { for (const y of [0.6, 1.1, 1.6]) { k.b(0x4a2a18, 2.2, 0.04, 0.3, 0, y, 0.18); for (let i = 0; i < 11; i++) k.cyl([0x3a4a28, 0x7a4c18, 0x8a8474, 0x4a2018][(i * 7 + y * 10 | 0) % 4], 0.04, 0.24, -0.95 + i * 0.19, y + 0.14, 0.18); } for (const u of [-0.75, 0.8]) k.cyl(0x5a3a20, 0.28, 0.75, u, 0.38, 0.9); }
  else { k.b(0x26382c, 1.8, 0.9, 0.04, 0, 1.45, 0.04); for (const [u, v] of [[-0.8, 0.9], [0.75, 0.9], [-0.8, 1.7], [0.8, 1.75]]) { k.b(0x6a5236, 0.5, 0.04, 0.4, u, 0.55, v); k.b(0x4a4c44, 0.42, 0.5, 0.03, u, 0.28, v); k.b(0x7a3a2c, 0.28, 0.24, 0.03, u, 0.5, v - 0.35); } }
  for (let i = 0; i < k.c.length; i += 3) { k.c[i] = Math.min(1, k.c[i] * lc.r); k.c[i + 1] = Math.min(1, k.c[i + 1] * lc.g); k.c[i + 2] = Math.min(1, k.c[i + 2] * lc.b); }
  const mesh = new THREE.Mesh(k.geo(), flat({ vertexColors: true })); mesh.name = 'room'; mesh.visible = false; mesh.userData.keep = true;
  return { mesh, t, L };
}

/** The light it throws across the hall: on the floor, then up the wall opposite. Grows as the door opens. */
function buildSpill(s, z, colour) {
  const p = [], c = [], col = new THREE.Color(colour), f = [[1.2, 0, 0.5, 0.85], [0.4, 0, 0.72, 0.55], [-1.19, 0, 1.0, 0.32], [-1.19, 1.5, 1.05, 0]]; // x (towards the door), y, half width, how bright
  for (let i = 0; i < 3; i++) { const [x0, y0, w0, k0] = f[i], [x1, y1, w1, k1] = f[i + 1], a = [x0 * s, y0 + 0.016, -w0, k0], b = [x0 * s, y0 + 0.016, w0, k0], d = [x1 * s, y1 + 0.016, -w1, k1], e = [x1 * s, y1 + 0.016, w1, k1]; for (const q of [a, b, d, b, e, d]) { p.push(q[0], q[1], q[2]); c.push(col.r * q[3], col.g * q[3], col.b * q[3]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.position.z = z; m.visible = false; m.name = 'spill'; m.userData.keep = true; return m;
}
let shadowTex = null; // the same long shadow for whoever comes out
function buildShadow() {
  if (!shadowTex) { const c = document.createElement('canvas'); c.width = 16; c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(6, 1, 4, 5); g.fillRect(3, 6, 10, 12); g.fillRect(2, 8, 2, 11); g.fillRect(12, 8, 2, 11); g.fillRect(4, 18, 3, 14); g.fillRect(9, 18, 3, 14); shadowTex = finishTex(new THREE.CanvasTexture(c)); shadowTex.userData.shared = true; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.9).translate(0, 0.95, 0).rotateX(-Math.PI / 2), flat({ map: shadowTex, color: 0x0c0b08, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.name = 'long shadow'; m.userData.keep = true; m.renderOrder = 2; return m;
}

const SND = {
  creak(p, dur, k = 1) { if (!audio.ready) return; const o = audio.at(p, 1.5 * k, dur + 2), t = audio.now; audio._noise(o, t, 0.05, { type: 'bandpass', f: 1900, q: 3, a: 0.001, vol: 0.8 }); let u = t + 0.06; while (u < t + dur) { const g = 0.018 + Math.random() * 0.05, f = 330 + 260 * Math.sin((u - t) / dur * 2.6) + Math.random() * 60; audio._tone(o, u, 0.035, { type: 'sawtooth', f, f2: f * 0.8, a: 0.003, vol: 0.13 }); audio._noise(o, u, 0.03, { type: 'bandpass', f: f * 3.1, q: 8, a: 0.002, vol: 0.4 }); u += g; } },
  latch(p) { if (!audio.ready) return; const o = audio.at(p, 1.6, 2), t = audio.now; for (const [d, f] of [[0, 2100], [0.09, 1300]]) audio._noise(o, t + d, 0.04, { type: 'bandpass', f, q: 4, a: 0.001, vol: 0.9 }); },
  rattle(p) { if (!audio.ready) return; for (let i = 0; i < 9; i++) audio.later(() => { const o = audio.at(p, 1.3, 1); audio._noise(o, audio.now, 0.045, { type: 'bandpass', f: 900 + Math.random() * 900, q: 3, a: 0.001, vol: 0.9 }); }, i * (70 + Math.random() * 30)); },
};

/** Where the rooms go. Decided before the walls are built: they need the holes. Its own dice, so nothing else changes. */
export function planRooms(theme, seed) {
  if (!ROOMS[theme.name]) return []; const r = theme.dice(seed); for (let i = 0; i < 5; i++) r(); const out = [], z = -r.range(4.7, 6), s = theme.windows || r.chance(0.5) ? 1 : -1; out.push({ s, z });
  out.push({ s: theme.windows ? 1 : r.chance(0.6) ? -s : s, z: z - r.range(2.9, 4.2) }); return out;
}

/** Fills a storey. ctx: { g, theme, h, start, end, rng, floor, spots: [[s, z, half]], rooms, doorM, inWay, lightSpecs }. Called before the walls are baked. */
export function dressHall(ctx) {
  const { g, theme: T, h, rng, floor, rooms, spots, inWay, lightSpecs, start, end } = ctx, D = DRESS[T.name], k = new Paint(), dc = new Decals(); k.loose = new Paint(); k.loose.groups = [];
  // ---- rooms and their doors
  const leafG = new THREE.BoxGeometry(0.04, R.top - 0.03, R.half * 2 - 0.04).translate(0, (R.top - 0.03) / 2 + 0.01, -R.half + 0.01);
  const live = rooms.map((o, i) => {
    const q = buildRoom(T.name, o.s, o.z, rng), hinge = new THREE.Group(); hinge.position.set(o.s * (R.wall + 0.03), 0, o.z + R.half - 0.01); hinge.userData.keep = true; hinge.add(new THREE.Mesh(leafG, ctx.doorM)); const spill = buildSpill(o.s, o.z, q.t.lamp); g.add(q.mesh, hinge, spill);
    return { i, s: o.s, z: o.z, zm: o.z + R.r, k: 0, want: 0, speed: 1, hinge, spill, shake: 0, ...q };
  });
  const shadow = buildShadow(); g.add(shadow); let hung = null;
  if (D) {
    // ---- furniture: wherever there is wall left
    const fits = (s, z, half) => z + half < start - 0.7 && z - half > end + 0.4 && !spots.some(([q, at, w]) => q === s && Math.abs(at - z) < half + w);
    const place = (half, side = 0) => { for (let i = 0; i < 24; i++) { const s = side || (T.windows ? 1 : rng.chance(0.5) ? 1 : -1), z = start - 0.8 - half - Math.pow(rng(), 1.9) * (Math.abs(end - start) - 5 - half * 2); if (fits(s, z, half)) { spots.push([s, z, half + 0.08]); return [s, z]; } } return null; };
    if (floor != null) { const s = T.windows ? 1 : -1, z = start - 1.35; if (fits(s, z, 0.5)) { spots.push([s, z, 0.55]); dc.wall(dc.cell('big', PIC.big(floor)), 0.95, 0.95, s, z, 1.55); } }
    for (const [name, n] of D.items) for (let c = n >= 1 ? Math.floor(n + rng() * 0.99) : rng.chance(n) ? 1 : 0; c > 0; c--) { const low = T.windows && ['chair', 'boxes', 'bag', 'plant', 'smallchair', 'doll', 'gifts'].includes(name) && rng.chance(0.5) ? -1 : 0, at = place(SIZE[name], low); if (!at) continue; k.wall(at[0], at[1]); F[name](k, rng); if (WIDEP.includes(name)) inWay.push(at); }
    for (const p of D.pics) { const at = place(0.33); if (!at) break; const bad = rng.chance(0.35) ? rng.int(1, 2) : 0, key = p === 'paper' || p === 'missing' ? p : p + dc.n, i = dc.cell(key, p === 'portrait' ? PIC.portrait(rng, bad) : p === 'danger' ? PIC.sign([tr('HIGH', 'ALTA'), tr('VOLT', 'TENS.')], '#1a1810', '#a08a30') : p === 'quiet' ? PIC.sign([tr('QUIET', 'NO'), tr('PLEASE', 'RUIDO').slice(0, 5)]) : p === 'cold' ? PIC.sign([tr('COLD', 'CUARTO'.slice(0, 5)), tr('ROOM', 'FRIO')], '#c8d0c8', '#33484c') : p === 'board' ? PIC.board() : PIC[p](rng)); const big = p === 'board' ? 1 : p === 'portrait' || p === 'land' ? 0.58 : 0.4; if (big > 0.45) k.wall(at[0], at[1]).b(0x2a2418, big + 0.02, big * (p === 'board' ? 0.85 : 1), 0.02, 0, 1.6, 0.0); dc.wall(i, big, big, at[0], at[1], 1.6, 0.016, rng.chance(0.3) ? rng.range(-0.12, 0.12) : 0); }
    if (T.name === 'party' || T.name === 'school' || T.name === 'morgue' || D.soot || rng.chance(0.3)) { const at = place(0.4); if (at) dc.wall(dc.cell('hands', PIC.hands(D.soot ? 'rgba(12,10,8,0.9)' : 'rgba(84,20,14,0.85)')), 0.6, 0.6, at[0], at[1], T.name === 'school' || T.name === 'party' ? 0.75 : 1.2, 0.014, rng.range(-0.3, 0.3)); }
    // ---- numbers on the doors, the mats in front of them
    let n = floor * 100 + 1; for (const d of ctx.doors) { dc.wall(dc.cell('n' + n, PIC.plate(n)), 0.17, 0.17, d.s, d.z + (d.live ? R.half + 0.17 : 0), d.live ? 1.6 : 1.68, d.live ? 0.012 : 0.03); n++; if (D.mats && rng.chance(0.7)) dc.floor(dc.cell('mat', PIC.mat(tr('HOME', 'HOGAR'))), 0.7, 0.62, d.s * 0.9, d.z, -d.s * Math.PI / 2); }
    if (D.runner) for (let z = start - 0.6; z > end + 1; z -= 1.2) dc.floor(dc.cell('runner', PIC.runner()), 1.15, 1.2, 0, z, 0, 0.008);
    if (D.line) for (let z = start - 0.5; z > end + 0.8; z -= 1) dc.floor(dc.cell('line', PIC.stripes(D.line)), 1, 0.35, -0.62, z, Math.PI / 2);
    for (const [name, c] of D.floor || []) for (let i = c >= 1 ? c : rng.chance(c) ? 1 : 0; i > 0; i--) { const z = name === 'hop' ? start - 3.4 : start - rng.range(1.5, 12), sz = { puddle: 1.1, smear: 1.5, paper: 0.26, hop: 1.9, confetti: 1.5, scorch: 1.9 }[name]; dc.floor(dc.cell('f' + name, name === 'puddle' ? PIC.puddle(T.name === 'morgue' ? 'rgba(58,16,12,0.72)' : 'rgba(26,30,24,0.6)') : name === 'scorch' ? PIC.puddle('rgba(10,8,6,0.75)') : name === 'smear' ? PIC.smear('rgba(66,18,12,0.7)') : PIC[name](rng)), sz, sz, name === 'hop' ? 0 : rng.range(-0.6, 0.6), z, name === 'smear' ? rng.range(-0.2, 0.2) : name === 'hop' ? 0 : rng() * 6, 0.012 + rng() * 0.004); }
    if (D.banner) { const t = tr('HAPPY', 'FELIZ'); for (let i = 0; i < 5; i++) { M.makeRotationZ((i - 2) * 0.07).setPosition((i - 2) * 0.34, 2.36 + Math.abs(i - 2) * 0.035, -3.1); dc.put(dc.cell('b' + t[i], PIC.banner(t[i])), 0.28, 0.34, M); } k.free(0, -3.1).b(0x8a8470, 2.4, 0.008, 0.008, 0, 2.53, -0.004); }
    // ---- loose sheets on the floor, and here and there a bare lamp on a cord under the second light
    const own = makeRng((floor || 1) * 77 + 3); if (['office', 'school', 'apartment', 'hospital', 'burnt'].includes(T.name)) for (let i = 0; i < 5; i++) { const x = (own() * 2 - 1) * 0.8, z = start - 1.6 - own() * 7, a = own() * 3; k.free(0, 0); k.soft(x, 0.018, z, { kind: 'sheet' }, (k) => { for (const q of [-1, 0, 1]) k.b(q ? 0x9a947e : 0xa39d86, 0.21, 0.003, 0.098, x + Math.sin(a) * q * 0.098, 0.018, z + Math.cos(a) * q * 0.098, 0, a, 0); }); }
    if (!floor || LAMPS.includes(T.name) || own() < 0.25) { const L = lightSpecs[1], z = L.z + 1.6; if (floor) { hung = L; L.z = z; k.free(0, 0); k.soft(0, h - 0.02, z, { L: 0.33, br: 0.02, w: 3.6, c: 0.35, lamp: 1, free: 1 }, (k) => { k.b(0x1e1f19, 0.012, 0.28, 0.012, 0, h - 0.15, z); k.pot(0x3a4438, 0.17, 0.1, 0, h - 0.32, z); k.pot(0x5a6452, 0.06, 0.05, 0, h - 0.26, z); }); } }
    if (!k.empty) g.add(new THREE.Mesh(k.geo(), mat({ vertexColors: true })));
    if (dc.p.length) { const t = finishTex(new THREE.CanvasTexture(dc.cv)); t.userData.owned = true; const m = new THREE.Mesh(dc.geo(), mat({ map: t, transparent: true, alphaTest: 0.04, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; g.add(m); }
  }
  const sway = D && floor != null ? createSway({ g, paint: k.loose, lamp: hung, start, end, wall: R.wall, rng: makeRng(floor * 131 + 9) }) : null;
  // ---- standing water
  let water = null;
  if (T.name === 'flood') {
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#22302a'; x.fillRect(0, 0, 32, 32); for (let i = 0; i < 26; i++) px(x, i % 3 ? '#2c3d34' : '#5a7264', rng.int(0, 28), rng.int(0, 31), rng.int(2, 7), 1);
    const t = finishTex(new THREE.CanvasTexture(c), 2, 16, { far: true }); t.userData.owned = true; water = new THREE.Mesh(new THREE.PlaneGeometry(R.wall * 2, start - end).rotateX(-Math.PI / 2), mat({ map: t, transparent: true, opacity: 0.8, depthWrite: false })); water.position.set(0, 0.07, (start + end) / 2); water.userData.keep = true; water.name = 'water'; g.add(water);
  }

  // ------------------------------------------------------------------------------------------------ running it
  const far = lightSpecs[2], farAt = { ...far }, at = (o, y = 1.1) => new THREE.Vector3(o.s * R.wall, y + g.position.y, o.z); let t = 0, act = null, lit = false, dripT = 1;
  const api = {
    rooms: live, sway, get act() { return act; },
    /** Somebody goes by at (x, z), whoever it is; the floor jolts. */
    pass(id, x, z, dt) { if (sway) sway.pass(id, x, z, dt); }, kick(n) { if (sway) sway.kick(n); },
    /** Door of a room: to = 0..1 open, secs for the whole way. */
    swing(o, to, secs = 0.8) { if (o.want === to) return; const was = o.k; o.want = to; o.speed = 1 / Math.max(0.05, secs); if (to > 0 && was < 0.02) { SND.latch(at(o)); if (secs > 0.3) SND.creak(at(o), secs * 0.9); else audio.bang(at(o)); } else if (to < was && secs > 0.3) SND.creak(at(o), secs * 0.8, 0.7); },
    /** Something small of its own happens on this floor. busy: the visitor's room (never touched). */
    stir(name, busy = null) { const o = live.find((q) => q !== busy) || null; act = { name, o, t: 0, n: 0 }; if (name === 'slam' && o) { o.k = o.want = 0.8; } },
    update(dt, power) {
      t += dt; if (sway) sway.update(dt, power); let glow = 1; if (live.length && live[0].t.flick) glow = Math.sin(t * 23) * Math.sin(t * 7.3) > 0.55 ? 0.55 : 1;
      if (act) { // (none of them is a clue: they come with anybody, and with nobody)
        const a = act, o = a.o; a.t += dt;
        if (a.name === 'open' && o) { if (!a.n && a.t > 0.9) { a.n = 1; api.swing(o, 0.85, 2.6); } }
        else if (a.name === 'slam' && o) { if (!a.n && a.t > 1.1) { a.n = 1; o.want = 0; o.speed = 7; } }
        else if (a.name === 'rat' && sway) { if (!a.n && a.t > 0.7) { a.n = 1; sway.run(); } }
        else if (a.name === 'rattle' && o) { if (a.t > 0.8 + a.n * 1.7 && a.n < 3) { a.n++; SND.rattle(at(o, 1)); o.shake = 0.7; } }
        else if (a.name === 'lamps') { const u = a.t - 0.8; if (u > 0) { lightSpecs[2].k = u > 0 ? 0 : 1; if (a.n < 1) { a.n = 1; audio.lightPop && audio.lightPop(); } lightSpecs[1].k = u > 0.7 && u < 5 ? 0.04 : lightSpecs[1].k; if (u > 0.7 && a.n < 2) { a.n = 2; audio.lightPop && audio.lightPop(); } if (u > 5) { lightSpecs[2].k = 1; act = null; } } }
      }
      let open = null;
      for (const o of live) {
        const was = o.k; o.k = o.want > o.k ? Math.min(o.want, o.k + dt * o.speed) : Math.max(o.want, o.k - dt * o.speed); o.shake = Math.max(0, o.shake - dt); if (was !== o.k) o.go = o.k - was; else if (o.go) { if (o.k > 0.02) { o.bob = 1; o.amp = Math.min(0.09, Math.abs(o.go) / Math.max(dt, 1e-3) * 0.05) * Math.sign(o.go); } o.go = 0; } if (o.bob > 0) o.bob = Math.max(0, o.bob - dt * 0.8); // (it goes a little too far, and comes back)
        if (was > 0.01 && o.k <= 0.01) { if (o.speed > 3) audio.bang(at(o)); else SND.latch(at(o)); }
        const e = ease(o.k); o.hinge.rotation.y = -o.s * (e * 1.62 + (o.bob > 0 && o.k > 0.02 && !o.go ? Math.sin((1 - o.bob) * 15) * o.amp * o.bob * o.bob : 0) + (o.shake > 0 && o.k < 0.01 ? Math.abs(Math.sin(o.shake * 60)) * 0.02 : 0)); o.mesh.visible = o.k > 0.004; const l = o.mesh.visible ? glow * (0.05 + 0.95 * power) : 0; o.mesh.material.color.setScalar(l);
        o.spill.visible = o.k > 0.02 && power > 0.02; if (o.spill.visible) { o.spill.scale.z = 0.12 + 0.88 * e; o.spill.position.z = o.z - R.half * (1 - e) * 0.8; o.spill.material.opacity = 0.34 * o.t.k * glow * power * Math.min(1, e * 1.6); }
        if (o.k > 0.02 && (!open || o.k > open.k)) open = o;
      }
      // the third lamp of the hall moves into the room that is open
      if (open) { lit = true; far.x = open.L.x; far.y = open.L.y - 0.3; far.z = open.z; far.color = open.t.lamp; far.base = 2.6 * ease(open.k) * open.t.k * glow; far.k = 1; } else if (lit) { lit = false; Object.assign(far, farAt); }
      if (water) { water.material.map.offset.set(Math.sin(t * 0.23) * 0.06, t * 0.012); water.position.y = 0.07 + Math.sin(t * 0.7) * 0.004; dripT -= dt; if (dripT < 0 && audio.ready) { dripT = 0.7 + Math.random() * 2; const p = new THREE.Vector3(Math.random() * 2 - 1, 0.1 + g.position.y, -2 - Math.random() * 9), f = 700 + Math.random() * 500; if (Math.abs(g.position.y) < 0.1) { const o = audio.at(p, 0.7, 1); audio._tone(o, audio.now, 0.09, { f, f2: f * 1.7, a: 0.004, vol: 0.5 }); } } }
    },
    /** The shadow of whoever stands in the light of that door. at: feet, in the hall. */
    cast(o, x, z, power) {
      const on = o && o.k > 0.2 && power > 0.1, d = on ? Math.hypot(x - o.L.x, z - o.z) : 9, a = on ? clamp((2.6 - d) / 1.1) * clamp((R.wall + 0.25 - Math.abs(x) * (Math.sign(x) === o.s ? 1 : 0)) / 0.3) : 0; shadow.visible = a > 0.02; if (!shadow.visible) return;
      shadow.position.set(x, 0.02, z); shadow.rotation.y = Math.atan2(-(x - o.L.x), -(z - o.z)); shadow.material.opacity = 0.6 * a * ease(o.k);
    },
  };
  return api;
}

/** wrap <- where "z metres down a straight hall" is when they come out of that room. Past the turn it is the hall itself. Returns the feet (x, z). */
const _f = { x: 0, z: 0, u: 0 };
export function hallPath(o, z, x, wrap) {
  const u = Math.min(PATH + 0.5, o.zm - z); let px = 0, pz = z, a = 0;
  if (u > 0) { if (u < TURN) { const p = u / R.r; px = o.s * R.r * (1 - Math.cos(p)); pz = o.zm - R.r * Math.sin(p); a = -o.s * p; } else { px = o.s * (R.r + u - TURN); pz = o.z; a = -o.s * Math.PI / 2; } }
  if (u <= 0) { wrap.position.set(0, 0, 0); wrap.rotation.y = 0; } else { wrap.rotation.y = a; wrap.position.set(px - Math.sin(a) * z, 0, pz - Math.cos(a) * z); }
  _f.x = px + Math.cos(a) * x; _f.z = pz - Math.sin(a) * x; _f.u = u; return _f;
}
