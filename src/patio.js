// Ground floor, the way out: the courtyard of an old tenement in the Centro of Mexico City, 1978: volcanic stone, washing on the lines, most of the bulbs dead.
// Nothing is after you here. It only looks at you.
// Same interface as buildCorridor(): { group, theme, lightSpecs[3], height, update(dt), dispose() }, plus setTall(on), board, cat, solids, spots, live.
// Almost everything is painted once with the light of all its lanterns and bulbs (hall.js Paint) and kept: a new night only gets a new parent group.
import * as THREE from 'three';
import { canvasTex, makeRng, finishTex } from './psx.js';
import { COR } from './corridor.js';
import { Paint } from './hall.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { createBoard, WIDE, HIGH } from './board.js';
import { audio } from './audio.js';
import { tr } from './platform.js';
import { vocho } from './street.js';
import { stand, STALL } from './shop.js';

const S = COR.start, Z0 = S - 3.2, L = 14, Z1 = Z0 - L, VH = 2.8, AX = 4.25, WX = 5.45, FZ = -11.2; // passage; court; arcade plane; back walls; the fountain
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const PATIO = { gate: Z1 + 1.1, board: [3.15, 1.62, -7.7, -1.35], side: AX }; // where walking on means leaving; x, y, z, turn

// ------------------------------------------------------------------------------------------------ light, painted in
const LAMPS = []; const lamp = (x, y, z, c, k, r = 1) => LAMPS.push({ x, y, z, c: new THREE.Color(c), k, r });
const _o = [0, 0, 0];
function shine(p, n) { // moonlight from above, the first light from the gate, and every lamp near enough
  const up = 0.5 + 0.5 * n.y; let r = 0.045 + 0.032 * up, g = 0.053 + 0.036 * up, b = 0.075 + 0.052 * up;
  const e = Math.max(0, -n.z * -1) * 0.03 * smooth(-2, -18, p.z); r += e * 2.2; g += e * 1.2; b += e;
  for (const l of LAMPS) { const x = l.x - p.x, y = l.y - p.y, z = l.z - p.z, q = x * x + y * y + z * z; if (q > 42) continue; const d = Math.sqrt(q) || 0.01, nl = (x * n.x + y * n.y + z * n.z) / d, k = 0.62 * l.k * Math.max(0.1, nl) / (0.5 + q * 0.55 / l.r); r += l.c.r * k; g += l.c.g * k; b += l.c.b * k; }
  _o[0] = Math.min(1.35, r); _o[1] = Math.min(1.3, g); _o[2] = Math.min(1.3, b); return _o;
}

/** A wall or floor of small squares: corner a, two edges, how many each way, colour of square (i, j). */
const _a = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
function grid(k, a, U, V, nu, nv, col) {
  _n.crossVectors(U, V).normalize(); const n = _n.clone(), at = (i, j) => a.clone().addScaledVector(U, i / nu).addScaledVector(V, j / nv);
  const put = (p, c) => { const s = k.light(p, n), [r, g, b] = s.length ? s : [s, s, s]; k.p.push(p.x, p.y, p.z); k.n.push(n.x, n.y, n.z); k.c.push(c.r * r, c.g * g, c.b * b); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = col(i, j); if (c == null) continue; const C = _c.setHex(c).clone(), q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const m of [0, 1, 2, 0, 2, 3]) put(q[m], C); }
}
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const tone = (rng, hex, amt = 0.07) => { _c.setHex(hex); const k = 1 + (rng() - 0.5) * 2 * amt; return _c.multiplyScalar(k).getHex(); };
/** Painted without light: things that shine. */
const glow = (k, fn) => { const l = k.light; k.light = null; fn(k); k.light = l; };

// ------------------------------------------------------------------------------------------------ textures
const skyTex = () => canvasTex(256, 128, (g, w, h) => {
  const rng = makeRng(12), stops = [[0, 6, 7, 12], [0.3, 11, 11, 16], [0.46, 24, 19, 20], [0.56, 46, 31, 24], [0.62, 72, 46, 28], [0.66, 84, 54, 30], [1, 20, 16, 16]];
  for (let y = 0; y < h; y += 2) { const v = y / h; let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) i++; const a = stops[i], b = stops[i + 1], k = clamp((v - a[0]) / (b[0] - a[0])); g.fillStyle = `rgb(${[1, 2, 3].map((q) => Math.round(a[q] + (b[q] - a[q]) * k)).join()})`; g.fillRect(0, y, w, 2); }
  for (let i = 0; i < 26; i++) { const y = Math.pow(rng(), 1.3) * h * 0.52, k = 1 - y / (h * 0.56); g.fillStyle = `rgba(${rng() < 0.3 ? '255,226,190' : '214,226,255'},${(0.35 + rng() * 0.65) * k})`; g.fillRect(rng.int(0, w - 1), y | 0, 1, 1);  }
  // long thin clouds over the first light
  for (let i = 0; i < 15; i++) { const x = rng.int(0, w), y = h * rng.range(0.44, 0.6), l = rng.int(12, 40); g.fillStyle = `rgba(${y > h * 0.53 ? '104,68,42' : '34,28,30'},0.4)`; g.fillRect(x, y | 0, l, 1); g.fillRect(x + 4, (y | 0) + 1, l * 0.6, 1); }
}, 1, 1, { far: true });
const moonTex = () => canvasTex(32, 32, (g) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const d = Math.hypot(x - 15.5, y - 15.5); if (d < 11) { const c = Math.hypot(x - 19, y - 13) < 10 ? [190, 158, 112] : [150, 118, 80]; const s = [[11, 12, 3], [18, 19, 2.6], [20, 10, 2], [12, 20, 1.8]].some(([a, b, r]) => Math.hypot(x - a, y - b) < r) ? 0.88 : 1; g.fillStyle = `rgb(${c.map((q) => q * s | 0).join()})`; g.fillRect(x, y, 1, 1); } else if (d < 15.5) { g.fillStyle = `rgba(150,110,70,${0.22 * (1 - (d - 11) / 4.5)})`; g.fillRect(x, y, 1, 1); } } });
/** Cut paper: four designs in a row, holes right through. */
const papelTex = () => canvasTex(128, 32, (g) => {
  const cut = (x, y, w, h) => g.clearRect(x, y, w, h);
  for (let d = 0; d < 4; d++) {
    const X = d * 32; g.fillStyle = '#fff'; g.fillRect(X + 1, 0, 30, 27); for (let i = 0; i < 5; i++) { g.fillRect(X + 1 + i * 6, 27, 6, 2); g.fillRect(X + 2 + i * 6, 29, 4, 2); } g.fillStyle = '#d8d8d8'; g.fillRect(X + 1, 0, 30, 2);
    const both = (x, y, w, h) => { cut(X + x, y, w, h); cut(X + 32 - x - w, y, w, h); };
    for (let i = 0; i < 6; i++) cut(X + 4 + i * 4 + (i > 2 ? 1 : 0), 24, 2, 2); both(3, 4, 2, 2); both(3, 8, 2, 2); both(3, 12, 2, 2); both(3, 16, 2, 2); both(3, 20, 2, 2);
    if (d === 0) { both(10, 8, 4, 4); both(11, 13, 1, 2); cut(X + 15, 13, 2, 3); for (let i = 0; i < 4; i++) cut(X + 10 + i * 3 + (i > 1 ? 1 : 0), 18, 2, 3); } // a calavera
    else if (d === 1) { cut(X + 14, 5, 4, 4); cut(X + 14, 15, 4, 4); both(8, 10, 4, 4); both(9, 5, 2, 3); both(9, 17, 2, 3); cut(X + 15, 11, 2, 2); } // a flower
    else if (d === 2) { both(9, 5, 6, 2); both(9, 5, 2, 15); both(9, 18, 6, 2); cut(X + 15, 8, 2, 9); } // two doors
    else { cut(X + 15, 4, 2, 16); cut(X + 8, 11, 16, 2); both(10, 6, 2, 2); both(10, 16, 2, 2); } // a star
  }
}, 1, 1);
const spriteTex = () => canvasTex(16, 16, (g) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const k = clamp(1 - Math.hypot(x - 7.5, y - 7.5) / 8); g.fillStyle = `rgba(255,255,255,${k * k})`; g.fillRect(x, y, 1, 1); } });
/** The hotel you came down from, seen from its foot. */
const towerTex = () => canvasTex(96, 192, (g, w, h) => {
  const rng = makeRng(5); g.fillStyle = '#15161e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 200; i++) { g.fillStyle = rng() < 0.5 ? '#191a23' : '#12131a'; g.fillRect(rng.int(0, w), rng.int(0, h), rng.int(2, 6), rng.int(1, 3)); }
  for (let r = 0; r < 19; r++) { const y = 4 + r * 10; g.fillStyle = '#1f2029'; g.fillRect(0, y + 8, w, 1); g.fillStyle = '#0d0e14'; g.fillRect(0, y + 9, w, 1); for (let c = 0; c < 9; c++) { const x = 4 + c * 10 + (c > 4 ? 2 : 0), q = rng(); g.fillStyle = q < 0.04 ? '#a87a3c' : q < 0.05 ? '#5f7a76' : '#0a0b10'; g.fillRect(x, y, 5, 6); g.fillStyle = '#22242e'; g.fillRect(x - 1, y + 6, 7, 1); if (q < 0.04) { g.fillStyle = '#6a4826'; g.fillRect(x + 2, y, 1, 6); } } }
  g.fillStyle = '#d8402c'; g.fillRect(54, 24, 5, 6); g.fillStyle = '#1a0a08'; g.fillRect(56, 25, 2, 2); g.fillRect(55, 27, 4, 3); // somebody is still at one of them
}, 1, 1, { far: true });
const waterTex = () => canvasTex(32, 32, (g) => { const r = makeRng(9); g.fillStyle = '#16241c'; g.fillRect(0, 0, 32, 32); for (let i = 0; i < 40; i++) { g.fillStyle = ['#1f3326', '#101a14', '#3a4a34'][i % 7 === 0 ? 2 : i % 2]; g.fillRect(r.int(0, 28), r.int(0, 31), r.int(2, 6), 1); } });

// ------------------------------------------------------------------------------------------------ plants
const LEAF = [0x3a3c28, 0x4a4430, 0x2c3226, 0x5a4a34], BUGA = [0x6a2a34, 0x54262c, 0x7a3a40, 0x4a2a2a];
const BLOB = new THREE.IcosahedronGeometry(1, 0);
function bush(k, r, x, y, z, w, h, d, n, cols, size = 0.13) { for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()), s = size * r.range(0.7, 1.35); k.add(BLOB, r.pick(cols), s, s * 0.8, s, x + Math.cos(a) * q * w, y + (r() - 0.5) * 2 * h, z + Math.sin(a) * q * d, r() * 3, r() * 3, 0); } }
function pot(k, r, x, z, s = 1, kind = 0) {
  const c = r.pick([0xb5623a, 0x3c5668, 0xc79a3a, 0xa8482f]); k.free(x, z); k.pot(c, 0.17 * s, 0.32 * s, 0, 0.16 * s, 0, Math.PI); k.cyl(tone(r, c), 0.185 * s, 0.05 * s, 0, 0.32 * s, 0); k.cyl(0x9a9078, 0.158 * s, 0.03 * s, 0, 0.2 * s, 0); k.cyl(0x3a2a1c, 0.16 * s, 0.02, 0, 0.345 * s, 0);
  if (kind === 1) for (let i = 0; i < 9; i++) { const a = i * 0.7; k.b(r.pick(LEAF), 0.035 * s, 0.55 * s, 0.012, Math.cos(a) * 0.09 * s, 0.58 * s, Math.sin(a) * 0.09 * s, Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45); } // agave
  else { bush(k, r, 0, 0.5 * s, 0, 0.17 * s, 0.1 * s, 0.17 * s, 11, LEAF, 0.1 * s); bush(k, r, 0, 0.58 * s, 0, 0.17 * s, 0.09 * s, 0.17 * s, 7, kind === 2 ? [0x7a5a30, 0x6a4a2c] : [0x5a2a24, 0x6a3a30], 0.055 * s); }
}
function tree(k, r, x, z, fruit) {
  k.free(x, z); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.b(i % 2 ? 0x3c5668 : 0x9a9078, 0.44, 0.4, 0.07, Math.sin(a) * 0.52, 0.2, Math.cos(a) * 0.52, 0, a); k.b(0xb5623a, 0.48, 0.06, 0.12, Math.sin(a) * 0.52, 0.42, Math.cos(a) * 0.52, 0, a); } k.cyl(0x3a2a1c, 0.5, 0.02, 0, 0.38, 0);
  k.cyl(0x6a4a34, 0.075, 1.5, 0.02, 1.1, 0, 0, 0, 0.04); k.cyl(0x6a4a34, 0.045, 0.8, 0.2, 2.0, 0.05, 0.1, 0, -0.6); k.cyl(0x6a4a34, 0.045, 0.8, -0.2, 2.0, -0.08, -0.2, 0, 0.6);
  bush(k, r, 0, 2.65, 0, 0.85, 0.42, 0.85, 15, LEAF, 0.13); bush(k, r, 0, 2.5, 0, 0.8, 0.4, 0.8, 3, fruit, 0.06); for (let i = 0; i < 16; i++) { const a = i * 2.4, l = 0.6 + r() * 0.8; k.b(0x3a2c24, 0.025, l, 0.025, Math.cos(a) * 0.36, 2.3 + r() * 0.35, Math.sin(a) * 0.36, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); }
}

// ------------------------------------------------------------------------------------------------ the whole place, once
let K = null;
function make() {
  const r = makeRng(77), root = new THREE.Group(), court = new THREE.Group(), warm = 0xffb45e; root.add(court); LAMPS.length = 0;
  // ---- where the light comes from
  const ARCH = 6, pitch = L / ARCH, half = 0.93, spring = 1.85, lanterns = [], strings = [], seers = [], bulbs = [], dead = [];
  for (const s of [-1, 1]) for (let i = 0; i < ARCH; i++) if ((i + (s > 0 ? 1 : 0)) % 2 === 0) if (i !== 2) lanterns.push([s * (AX + 0.62), 2.3, Z0 - (i + 0.5) * pitch]);
  for (const [x, y, z] of lanterns) lamp(x, y, z, warm, 0.95);
  const span = (a, b, sag, n) => { const P = []; for (let i = 0; i <= n; i++) { const u = i / n; P.push(vec(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u)); } return P; };
  for (const [a, b] of [[[-AX, 4.9, -5.4], [AX, 4.7, -7.3]], [[AX, 4.8, -7.6], [-AX, 4.9, -9.7]], [[-AX, 4.8, -10.2], [AX, 4.9, -12.1]], [[AX, 4.8, -12.6], [-AX, 4.8, -14.6]], [[-AX, 4.8, -15], [AX, 4.6, -17]]]) { const P = span(a, b, 0.75, 14); strings.push(P); P.forEach((p, i) => { const alive = (i * 3 + strings.length * 5) % 11 === 2; if (i && i < 14) (alive ? bulbs : dead).push(p.clone().add(vec(0, -0.07, 0))); if (alive && i && i < 14) lamp(p.x, p.y - 0.1, p.z, 0xffc070, 0.75, 1.3); }); }
  lamp(STALL.x + 0.55, 1.95, STALL.z + 0.35, 0xffa850, 0.8, 0.8); lamp(0, 0.75, FZ, 0x3a5a40, 0.3); lamp(PATIO.board[0] - 0.25, 2.75, PATIO.board[2] + 0.55, 0xffc27a, 0.75, 0.7); lamp(0.4, 2.8, Z1 - 1.5, 0xffa860, 1.5, 1.5); for (const s of [-1, 1]) for (const z of [S - 0.8, S - 2.4]) lamp(s * 1.0, 1.98, z, 0xffc078, 0.27);

  // ---- the passage from the elevator
  const pk = new Paint(shine); pk.free(0, 0); const plaster = 0x7e6e58, dado = (i) => [0x3c5668, 0x9a9078, 0x7a6236, 0x9a9078][i % 4];
  grid(pk, vec(-1.24, 0, S), vec(2.48, 0, 0), vec(0, 0, -3.2), 10, 13, (i, j) => tone(r, (i + j) % 2 ? 0xa8583a : 0xc7a878, 0.06));
  grid(pk, vec(-1.24, VH, Z0), vec(2.48, 0, 0), vec(0, 0, 3.2), 5, 7, () => tone(r, 0x8a6a48)); for (let i = 0; i < 5; i++) pk.b(0x4a3020, 2.48, 0.12, 0.12, 0, VH - 0.06, S - 0.35 - i * 0.64);
  for (const s of [-1, 1]) { const a = s > 0 ? vec(1.24, 0, Z0) : vec(-1.24, 0, S), U = vec(0, 0, s > 0 ? 3.2 : -3.2); // (faces the middle)
    U.multiplyScalar(-1); a.z = s > 0 ? S : Z0; grid(pk, a, U, vec(0, 0.96, 0), 20, 6, (i, j) => (j === 5 ? 0x2a4a78 : tone(r, dado(i + (j % 2) * 2 + j), 0.05))); grid(pk, a.clone().setY(0.96), U, vec(0, VH - 0.96, 0), 12, 7, () => tone(r, plaster, 0.045));
    pk.b(0x2a4a78, 0.05, 0.05, 3.2, s * 1.22, 0.98, S - 1.6);
  }
  for (const x of [-0.895, 0.895]) pk.b(0x8a4a30, 0.69, VH, 0.04, x, VH / 2, S); pk.b(0x8a4a30, 1.1, VH - 2.1, 0.04, 0, 2.1 + (VH - 2.1) / 2, S);
  for (const s of [-1, 1]) for (const z of [S - 0.8, S - 2.4]) { const x = s * 1.12; pk.b(0x3a2c1c, 0.2, 0.03, 0.03, s * 1.16, 1.86, z); pk.pot(0x3a2c1c, 0.09, 0.05, x, 2.04, z); glow(pk, (k) => k.cyl(0xffdc96, 0.055, 0.15, x, 1.95, z)); pk.cyl(0x3a2c1c, 0.065, 0.02, x, 1.865, z); }
  // the storey above, as in every other hall (corridor.js)
  const slab = new Paint(() => 0.28).free(0, 0); slab.b(0x8a8474, COR.w + 1, COR.storey - VH, 0.3, 0, VH + (COR.storey - VH) / 2, S - 0.15);
  // "you made it" over the way out
  const sign = canvasTex(128, 24, (g, w, h) => { g.fillStyle = '#5a2c1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8c878'; g.fillRect(1, 1, w - 2, 1); g.fillRect(1, h - 2, w - 2, 1); pixelText(g, tr('YOU MADE IT OUT', 'SALISTE CON VIDA'), w / 2, 8, '#ffe2a0', { align: 'center' }); });
  const signM = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.32), new THREE.MeshBasicMaterial({ map: sign })); signM.position.set(0, 2.5, Z0 + 0.1); root.add(signM);

  // ---- ground: stone, a tiled path, a ring round the fountain
  const k = new Paint(shine); k.free(0, 0); const nx = 54, nz = 70;
  grid(k, vec(-WX, 0, Z0), vec(WX * 2, 0, 0), vec(0, 0, -L), nx, nz, (i, j) => {
    const x = -WX + (i + 0.5) * WX * 2 / nx, z = Z0 - (j + 0.5) * L / nz, d = Math.hypot(x, z - FZ); if (Math.abs(x) > AX - 0.16) return tone(r, (i + j) % 2 ? 0x9a5638 : 0xb06a48, 0.06);
    if (d < 2.1 && d > 1.3) return tone(r, (Math.floor(d * 5) + Math.floor(Math.atan2(x, z - FZ) * 5.1)) % 2 ? 0x3c5668 : 0x8e8570, 0.05);
    if (Math.abs(x) < 0.72 || (Math.abs(z - FZ) < 0.6)) return tone(r, (i + j) % 2 ? 0xb0643e : 0xc88a58, 0.06);
    return tone(r, [0x6a6a70, 0x7c7a78, 0x5c5e68, 0x86806f][(i * 7 + j * 13 + ((i * j) % 5)) % 4], 0.06); });

  // ---- arcades
  const outline = [[0, 3.1], [L, 3.1], [L, 0]]; for (let i = ARCH - 1; i >= 0; i--) { const c = (i + 0.5) * pitch; outline.push([c + half, 0], [c + half, spring]); for (let q = 1; q < 12; q++) { const a = q / 12 * Math.PI; outline.push([c + Math.cos(a) * half, spring + Math.sin(a) * half]); } outline.push([c - half, spring], [c - half, 0]); } outline.push([0, 0]);
  const arch = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.3, bevelEnabled: false, steps: 1 });
  const COL = { '-1': [0x6e4038, 0x40282a], 1: [0x7a7062, 0x4a4238] };
  for (const s of [-1, 1]) {
    k.frame.makeBasis(vec(0, 0, -1), vec(0, 1, 0), vec(s, 0, 0)).setPosition(s * (AX - 0.15), 0, Z0); k.add(arch, COL[s][0], 1, 1, 1, 0, 0, 0);
    k.free(0, 0); const [c1, c2] = COL[s];
    for (let i = 0; i <= ARCH; i++) { const z = Z0 - i * pitch, w = i === 0 || i === ARCH ? 0.3 : 0.47; k.b(0xb8ac90, 0.4, 0.34, w + 0.08, s * AX, 0.17, z); k.b(0xc8bc9e, 0.4, 0.1, w + 0.1, s * AX, spring, z); }
    for (let i = 0; i < ARCH; i++) for (let q = 0; q <= 8; q++) { const a = q / 8 * Math.PI, z = Z0 - (i + 0.5) * pitch + Math.cos(a) * (half + 0.07); k.b(q % 2 ? 0x8e8574 : 0x3c5668, 0.34, 0.13, 0.34, s * AX, spring + Math.sin(a) * (half + 0.07), z, Math.PI / 2 - a + (q ? 0 : 0)); }
    // inside: wall, dado, doors and windows of the ground floor
    const a = s > 0 ? vec(WX, 0, Z0) : vec(-WX, 0, Z1), U = vec(0, 0, s > 0 ? -L : L); grid(k, a, U, vec(0, 1, 0), 28, 3, (i, j) => tone(r, c2, 0.05)); grid(k, a.clone().setY(1), U, vec(0, 2.1, 0), 28, 6, () => tone(r, s > 0 ? 0x857a64 : 0x7a5a4c, 0.13));
    grid(k, s > 0 ? vec(AX, 3.08, Z0) : vec(-WX, 3.08, Z0), vec(1.2, 0, 0), vec(0, 0, -L).multiplyScalar(1), 3, 14, () => null); for (let i = 0; i < 24; i++) k.b(tone(r, 0x4a3020), 1.3, 0.1, 0.12, s * (AX + 0.6), 3.0, Z0 - 0.3 - i * 0.585); k.b(0x3a2618, 1.3, 0.03, L, s * (AX + 0.6), 3.07, Z0 - L / 2);
    for (let i = 0; i < ARCH; i++) { const z = Z0 - (i + 0.5) * pitch; k.wall(s, z, WX);
      if (i % 2 === (s > 0 ? 1 : 0)) { k.b(0x8e8574, 1.12, 2.24, 0.06, 0, 1.12, 0.02); k.b(s > 0 ? 0x2f7a78 : 0x35608a, 0.94, 2.1, 0.06, 0, 1.05, 0.05); for (const u of [-0.23, 0.23]) for (const y of [0.55, 1.5]) k.b(s > 0 ? 0x25625f : 0x284c70, 0.36, 0.72, 0.03, u, y, 0.08); k.ball(0xd8b04a, 0.03, 0.06, 1.02, 0.11); }
      else { k.b(0x8e8574, 1.1, 1.2, 0.06, 0, 1.55, 0.02); if (i === 3) glow(k, (q) => { q.b(0x9a6a30, 0.92, 1.02, 0.03, 0, 1.55, 0.05); q.b(0x6a4420, 0.34, 0.9, 0.012, -0.26, 1.5, 0.07); }); else k.b(0x14161a, 0.92, 1.02, 0.03, 0, 1.55, 0.05); k.b(0x3a2c1c, 0.04, 1.02, 0.05, 0, 1.55, 0.07); k.b(0x3a2c1c, 0.92, 0.04, 0.05, 0, 1.62, 0.07); for (let q = -3; q <= 3; q++) k.b(0x23201a, 0.015, 1.1, 0.015, q * 0.14, 1.55, 0.13); }
    }
    // upstairs: set back a little, windows, a balcony of iron and flowers, a cornice and roof tiles
    const up = s > 0 ? vec(AX + 0.1, 3.1, Z0) : vec(-AX - 0.1, 3.1, Z1); grid(k, up, U, vec(0, 3, 0), 28, 7, () => tone(r, r() < 0.14 ? 0x3a2c28 : c1, 0.14)); k.free(0, 0); k.b(0x8e8574, 0.5, 0.12, L, s * AX, 3.16, Z0 - L / 2); k.b(0x8e8574, 0.6, 0.16, L, s * (AX + 0.05), 6.1, Z0 - L / 2);
    for (let i = 0; i < 40; i++) k.cyl(tone(r, 0xb05a38, 0.12), 0.1, 0.7, s * (AX + 0.02), 6.3, Z0 - 0.18 - i * 0.352, 0, 0, s * 1.1);
    for (let i = 0; i < ARCH; i++) { const z = Z0 - (i + 0.5) * pitch, on = false; if ((s > 0 ? [1, 4] : [2, 5]).includes(i)) seers.push([s, z]); k.wall(s, z, AX + 0.1); k.b(0x8e8574, 1.02, 1.92, 0.05, 0, 4.22, 0.01); if (on) glow(k, (q) => { q.b(0xf2bc62, 0.8, 1.72, 0.03, 0, 4.18, 0.035); q.b(0xd0883e, 0.24, 1.6, 0.012, i % 2 ? 0.26 : -0.26, 4.15, 0.055); }); else k.b(0x1c2436, 0.8, 1.72, 0.03, 0, 4.18, 0.035);
      k.b(0x4a3020, 0.04, 1.72, 0.04, 0, 4.18, 0.055); for (const e of [-1, 1]) for (let q = 0; q < 6; q++) k.b(q % 2 ? 0x35705a : 0x2c604c, 0.32, 0.26, 0.035, e * 0.68, 3.5 + q * 0.27, 0.05);
      k.b(0xc8bc9e, 1.5, 0.08, 0.46, 0, 3.26, 0.23); k.b(0x1d1c1a, 1.5, 0.035, 0.03, 0, 4.0, 0.44); for (let q = -6; q <= 6; q++) k.b(0x1d1c1a, 0.018, 0.72, 0.018, q * 0.12, 3.65, 0.44); bush(k, r, 0, 3.42, 0.5, 0.62, 0.09, 0.07, 12, LEAF, 0.08); bush(k, r, 0, 3.48, 0.53, 0.62, 0.09, 0.07, 10, i % 2 ? BUGA : [0x5a2a24, 0x4a2a22], 0.05); }
  }
  // ---- the wall you come out of, and the hotel over it
  for (const s of [-1, 1]) grid(k, s > 0 ? vec(WX, 0, Z0) : vec(-1.24, 0, Z0), vec(s > 0 ? -(WX - 1.24) : -(WX - 1.24), 0, 0), vec(0, 5, 0), 8, 13, (i, j) => (j < 2 ? 0x2a4a78 : tone(r, 0x5e5c54, 0.13)));
  grid(k, vec(1.24, VH, Z0), vec(-2.48, 0, 0), vec(0, 5 - VH, 0), 6, 6, () => tone(r, 0x5e5c54, 0.13)); k.free(0, 0); k.b(0x8e8574, 9, 0.14, 0.2, 0, 5.02, Z0 - 0.05); for (const s of [-1, 1]) k.b(0x8e8574, 0.16, VH + 0.1, 0.12, s * 1.3, VH / 2, Z0 - 0.03); k.b(0x8e8574, 2.76, 0.18, 0.14, 0, VH + 0.08, Z0 - 0.04);
  const tower = new THREE.Mesh(new THREE.PlaneGeometry(15, 32), new THREE.MeshBasicMaterial({ map: towerTex(), fog: false })); tower.rotation.y = Math.PI; tower.position.set(0, 5 + 16, Z0 + 0.6); court.add(tower);
  // ---- the far wall and its gate; the street, the first light
  { const O = [[-WX, 5.2], [WX, 5.2], [WX, 0], [1.3, 0], [1.3, 2.1]]; for (let q = 1; q < 14; q++) { const a = q / 14 * Math.PI; O.push([Math.cos(a) * 1.3, 2.1 + Math.sin(a) * 1.3]); } O.push([-1.3, 2.1], [-1.3, 0], [-WX, 0]); const g = new THREE.ExtrudeGeometry(new THREE.Shape(O.map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.4, bevelEnabled: false, steps: 1 }); k.frame.makeTranslation(0, 0, Z1 - 0.4); k.add(g, 0x6a5e50, 1, 1, 1, 0, 0, 0); }
  k.free(0, 0); grid(k, vec(-WX, 0, Z1 + 0.01), vec(WX - 1.45, 0, 0), vec(0, 1, 0), 8, 3, () => tone(r, 0x8a3a2c)); grid(k, vec(1.45, 0, Z1 + 0.01), vec(WX - 1.45, 0, 0), vec(0, 1, 0), 8, 3, () => tone(r, 0x8a3a2c));
  for (let q = 0; q <= 12; q++) { const a = q / 12 * Math.PI; k.b(q % 2 ? 0x8e8574 : 0xb05a38, 0.24, 0.36, 0.5, Math.cos(a) * 1.42, 2.1 + Math.sin(a) * 1.42, Z1 - 0.18, 0, 0, a - Math.PI / 2); } for (const s of [-1, 1]) k.b(0x8e8574, 0.26, 2.1, 0.5, s * 1.42, 1.05, Z1 - 0.18); k.b(0x8e8574, 9, 0.16, 0.6, 0, 5.24, Z1 - 0.2);
  // a little bell gable on top
  for (const s of [-1, 1]) k.b(0x6a5e50, 0.4, 1.3, 0.4, s * 0.6, 5.95, Z1 - 0.2); k.b(0x6a5e50, 1.6, 0.35, 0.4, 0, 6.75, Z1 - 0.2); k.b(0x8e8574, 1.8, 0.1, 0.5, 0, 6.95, Z1 - 0.2); k.b(0x8e8574, 0.09, 0.5, 0.09, 0, 7.22, Z1 - 0.2); k.b(0x8e8574, 0.32, 0.09, 0.09, 0, 7.28, Z1 - 0.2); k.pot(0xb08a3a, 0.26, 0.42, 0, 6.15, Z1 - 0.2); k.ball(0x8a6a2a, 0.07, 0, 5.93, Z1 - 0.2);
  // iron gate, one leaf open
  for (const s of [-1, 1]) { k.frame.makeRotationY(s * (s > 0 ? 1.15 : 0.95)).setPosition(s * 1.27, 0, Z1 - 0.2); for (let i = 0; i < 9; i++) { const h = 2.1 + Math.sin(i / 8 * 1.5) * 1.05; k.b(0x1c1b1e, 0.03, h, 0.03, -s * (0.05 + i * 0.145), h / 2, 0); k.b(0xb08a3a, 0.045, 0.09, 0.045, -s * (0.05 + i * 0.145), h + 0.04, 0, 0, 0.78); } for (const y of [0.15, 1.05, 2.0]) k.b(0x1c1b1e, 1.22, 0.045, 0.04, -s * 0.62, y, 0); for (let i = 0; i < 4; i++) k.b(0x1c1b1e, 0.2, 0.02, 0.02, -s * (0.2 + i * 0.29), 1.5, 0, 0, 0, i % 2 ? 0.8 : -0.8); }
  k.free(0, 0); grid(k, vec(-6, -0.01, Z1), vec(12, 0, 0), vec(0, 0, -5), 24, 10, (i, j) => tone(r, 0x4c4a56, 0.1)); for (let i = 0; i < 7; i++) { const w = 1.5, x = -5 + i * 1.65, h = [3.2, 4, 2.8, 3.5, 3, 4.2, 3.3][i], c = [0x9a4a60, 0x3f78a4, 0xc79a3a, 0x4a8a6a, 0xb5583a, 0x7a5a94, 0x3f8a94][i]; k.b(c, w, h, 0.3, x, h / 2, Z1 - 5); k.b(0x8e8574, w, 0.08, 0.36, x, h, Z1 - 4.98); glow(k, (q) => q.b(i === 5 ? 0x8a6230 : 0x0c0d12, 0.5, 0.7, 0.02, x, 1.5, Z1 - 4.84)); } k.cyl(0x23201a, 0.04, 2.8, 1.1, 1.4, Z1 - 1.6); k.b(0x23201a, 0.6, 0.04, 0.04, 0.82, 2.8, Z1 - 1.6); glow(k, (q) => q.cyl(0xffd080, 0.1, 0.2, 0.55, 2.68, Z1 - 1.6));

  for (const s of [-1, 1]) { for (const z of [-6.5, -12.2]) { k.cyl(0x2c2c2e, 0.55, 1.2, s * (AX + 1.0), 7.3, z); k.pot(0x2c2c2e, 0.55, 0.2, s * (AX + 1.0), 8.0, z, Math.PI); } for (const z of [-8.4, -10.3, -15.8]) { k.b(0x1c1c1c, 0.03, 2, 0.03, s * (AX + 0.5), 7.3, z); for (let i = 0; i < 5; i++) k.b(0x1c1c1c, 0.02, 0.02, 0.9 - i * 0.14, s * (AX + 0.5), 8.25 - i * 0.15, z); } }
  vocho(k, 0.1, Z1 - 3.5, Math.PI, { lights: true });
  // ---- fountain: eight sides of tiles, two bowls
  k.free(0, FZ); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, c = Math.cos(a), s = Math.sin(a), e = 0.52, q = 1.25; grid(k, vec(s * q - c * e, 0.08, FZ + c * q + s * e), vec(c * e * 2, 0, -s * e * 2), vec(0, 0.4, 0), 8, 3, (x, y) => ((x + y) % 2 ? 0x9a9078 : (x * 3 + y) % 4 === 0 ? 0x7a6236 : 0x34505e)); k.b(0xb8ac90, 1.14, 0.1, 0.24, s * 1.2, 0.51, c * 1.2, 0, a); k.b(0xa89c80, 1.12, 0.09, 0.2, s * 1.27, 0.045, c * 1.27, 0, a); k.b(0x2c6a74, 1.0, 0.36, 0.04, s * 1.1, 0.28, c * 1.1, 0, a); }
  k.cyl(0xb8ac90, 0.13, 1.1, 0, 0.6, 0); k.pot(0xb8ac90, 0.24, 0.2, 0, 0.2, 0); k.pot(0xc8bc9e, 0.6, 0.16, 0, 1.1, 0, Math.PI); k.cyl(0x34505e, 0.61, 0.045, 0, 1.19, 0); k.cyl(0xb8ac90, 0.07, 0.6, 0, 1.45, 0); k.pot(0xc8bc9e, 0.32, 0.11, 0, 1.68, 0, Math.PI); k.cyl(0x34505e, 0.325, 0.035, 0, 1.74, 0); k.ball(0xd8b04a, 0.07, 0, 1.84, 0);
  glow(k, (q) => { q.cyl(0x141f18, 0.56, 0.01, 0, 1.2, 0); q.cyl(0x18241c, 0.29, 0.01, 0, 1.752, 0); });
  // ---- trees, pots, creepers
  const fruit = [0x6a4020, 0x3a2818]; for (const [x, z, f] of [[-3.25, -8.1, fruit], [-3.2, -15.4, [0x3a2818, 0x4a3420]], [3.25, -15.1, fruit]]) tree(k, r, x, z, f);
  for (const s of [-1, 1]) for (let i = 1; i < ARCH; i++) { if (s > 0 && i === 1) continue; pot(k, r, s * (AX - 0.42), Z0 - i * pitch, r.range(0.85, 1.15), i % 3); } pot(k, r, 3.9, Z0 - 0.5, 1.2, 1); for (const s of [-1, 1]) pot(k, r, s * 1.95, Z1 + 0.5, 1.3, 2);
  k.free(0, 0); const creeper = (x, y, z, dx, dz, n) => { bush(k, r, x, y, z, dx, 0.32, dz, n, LEAF, 0.15); bush(k, r, x, y + 0.02, z, dx * 1.05, 0.36, dz * 1.15, n * 1.5 | 0, BUGA, 0.095); for (let i = 0; i < n / 5; i++) bush(k, r, x + (r() - 0.5) * 2 * dx, y - 0.65 - r() * 0.45, z + (r() - 0.5) * 2 * dz, 0.12, 0.22, 0.12, 7, i % 3 ? BUGA : LEAF, 0.07); };
  creeper(-AX + 0.12, 3.05, -9.2, 0.16, 1.5, 46); creeper(AX - 0.12, 3.05, -13.3, 0.16, 1.6, 48); creeper(-1.9, 4.0, Z1 + 0.15, 0.9, 0.14, 34); creeper(2.7, 4.7, Z0 - 0.2, 1.0, 0.14, 34);
  // ---- benches, a table with candles and bread, a guitar somebody left
  const bench = (x, z, ry) => { k.frame.makeRotationY(ry).setPosition(x, 0, z); for (let i = 0; i < 3; i++) k.b(i % 2 ? 0x2f7a78 : 0x35878a, 1.5, 0.05, 0.13, 0, 0.46, -0.15 + i * 0.15); for (const y of [0.68, 0.86]) k.b(0x35878a, 1.5, 0.12, 0.04, 0, y, -0.25, -0.12); for (const s of [-0.62, 0.62]) { k.b(0x1d1c1a, 0.05, 0.46, 0.42, s, 0.23, 0); k.b(0x1d1c1a, 0.05, 0.5, 0.04, s, 0.7, -0.27, -0.12); k.b(0x1d1c1a, 0.05, 0.04, 0.4, s, 0.66, -0.02); } };
  bench(-3.65, -10.6, Math.PI / 2); bench(3.65, -11.6, -Math.PI / 2); bench(-3.65, -12.9, Math.PI / 2);
  k.free(3.45, -13.4 + 0.2); k.cyl(0x7a4a2c, 0.36, 0.04, 0, 0.72, 0); k.cyl(0x4a3020, 0.04, 0.7, 0, 0.36, 0); k.cyl(0x4a3020, 0.2, 0.03, 0, 0.02, 0); for (const [u, v, c] of [[0.1, 0.05, 0xe08ab0], [-0.1, 0.12, 0xe8c070], [0.02, -0.12, 0xf0e0c0]]) k.ball(c, 0.065, u, 0.77, v, 0.7); k.cyl(0xe8e0cc, 0.022, 0.1, 0.2, 0.79, -0.16); k.cyl(0xe8e0cc, 0.022, 0.07, -0.22, 0.775, -0.08); glow(k, (q) => { q.ball(0xffd070, 0.016, 0.2, 0.865, -0.16, 1.8); q.ball(0xffd070, 0.016, -0.22, 0.835, -0.08, 1.8); });
  k.frame.makeRotationY(-Math.PI / 2 - 0.2).setPosition(3.76, 0.02, -12.05); k.ball(0xb5702c, 0.19, 0, 0.7, 0, 1); k.ball(0xb5702c, 0.15, 0, 0.93, -0.02, 1); k.cyl(0x1a120c, 0.055, 0.02, 0, 0.8, 0.19, Math.PI / 2); k.b(0x4a2c18, 0.05, 0.6, 0.03, 0, 1.3, 0.03, -0.08); k.b(0x2a1a10, 0.08, 0.14, 0.03, 0, 1.64, 0.0, -0.08);
  // ---- lanterns, strings of bulbs
  k.free(0, 0); for (const [x, y, z] of lanterns) { k.b(0x1d1c1a, 0.015, 0.5, 0.015, x, y + 0.42, z); k.pot(0x1d1c1a, 0.15, 0.08, x, y + 0.17, z); for (let i = 0; i < 4; i++) k.b(0x1d1c1a, 0.02, 0.26, 0.02, x + (i % 2 ? 0.085 : -0.085), y, z + (i > 1 ? 0.085 : -0.085)); k.b(0x1d1c1a, 0.21, 0.03, 0.21, x, y - 0.14, z); glow(k, (q) => q.b(0xffd890, 0.13, 0.22, 0.13, x, y, z)); }
  const wire = (a, b, c = 0x15151c, w = 0.012) => { const d = b.clone().sub(a), l = d.length(); k.frame.makeTranslation(0, 0, 0); k.add(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), c, w, w, l, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0); const m = k.p.length - 36 * 3, q = new THREE.Quaternion().setFromUnitVectors(vec(0, 0, 1), d.normalize()), mid = a.clone().add(b).multiplyScalar(0.5); for (let i = m; i < k.p.length; i += 3) { _a.set(k.p[i], k.p[i + 1], k.p[i + 2]).sub(mid).applyQuaternion(q).add(mid); k.p[i] = _a.x; k.p[i + 1] = _a.y; k.p[i + 2] = _a.z; } };
  for (const P of strings) for (let i = 1; i < P.length; i++) wire(P[i - 1], P[i]); k.free(0, 0); glow(k, (q) => { for (const p of bulbs) q.add(BLOB, 0xffd890, 0.045, 0.055, 0.045, p.x, p.y, p.z); }); for (const p of dead) k.add(BLOB, 0x2a2824, 0.04, 0.05, 0.04, p.x, p.y, p.z);
  stand(k, glow); k.free(0, 0);
  // ---- where the records hang
  const [bx, by, bz, ry] = PATIO.board; k.frame.makeRotationY(ry).setPosition(bx, by, bz); const hw = WIDE / 2, hh = HIGH / 2;
  k.b(0x3a2416, WIDE + 0.1, HIGH + 0.1, 0.06, 0, 0, -0.05); for (const s of [-1, 1]) { k.b(0x7a4a2c, 0.09, HIGH + 0.18, 0.1, s * (hw + 0.045), 0, 0); k.b(0x6a3e24, 0.12, by + hh + 0.35, 0.12, s * (hw + 0.13), (by + hh + 0.35) / 2 - by, -0.05); k.b(0xb8ac90, 0.24, 0.16, 0.24, s * (hw + 0.13), 0.08 - by, -0.05); } for (const s of [-1, 1]) k.b(0x7a4a2c, WIDE + 0.18, 0.09, 0.1, 0, s * (hh + 0.045), 0);
  for (const s of [-1, 1]) { k.b(0x8a4a30, WIDE + 0.7, 0.04, 0.42, 0, hh + 0.42, s * 0.17 - 0.05, s * 0.45); for (let i = 0; i < 13; i++) k.cyl(tone(r, 0xb05a38, 0.12), 0.06, 0.44, (i - 6) * 0.205, hh + 0.45, s * 0.17 - 0.05, Math.PI / 2 + s * 0.45); } k.b(0x1d1c1a, 0.5, 0.03, 0.03, 0, hh + 0.24, 0.26); glow(k, (q) => q.b(0xffe0a0, 0.44, 0.03, 0.05, 0, hh + 0.215, 0.26)); bush(k, r, -hw - 0.1, -by + 0.3, 0.1, 0.22, 0.16, 0.14, 14, LEAF, 0.1); bush(k, r, -hw - 0.1, -by + 0.38, 0.12, 0.22, 0.16, 0.14, 12, BUGA, 0.06); bush(k, r, hw + 0.1, -by + 0.3, 0.1, 0.22, 0.16, 0.14, 14, LEAF, 0.1); bush(k, r, hw + 0.1, -by + 0.38, 0.12, 0.22, 0.16, 0.14, 12, [0x6a5030, 0x5a4028], 0.06);

  const M = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), still = (q, name, to) => { const g = q.geo(); g.deleteAttribute('normal'); const a = g.attributes.color.array; for (let i = 0; i < a.length; i += 3) { const l = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11, q2 = 0.42 + 0.5 * clamp((Math.max(a[i], a[i + 1]) - 0.45) * 2.5); a[i] = l * 1.04 + (a[i] - l * 1.04) * q2; a[i + 1] = l + (a[i + 1] - l) * q2; a[i + 2] = l * 0.93 + (a[i + 2] - l * 0.93) * q2; } // (old photograph: half the colour gone, except in the lamps)
    const m = new THREE.Mesh(g, M); m.name = name; to.add(m); return m; };
  still(pk, 'passage', root); still(slab, 'slab', root); still(k, 'courtyard', court);

  // ---- sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(34, 24, 12), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false })); sky.position.set(0, 0, -10); sky.rotation.y = 0.6; sky.renderOrder = -5; court.add(sky);
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: moonTex(), fog: false, transparent: true, depthWrite: false })); moon.position.set(-7.5, 20, -28); moon.lookAt(0, 1.6, -8); moon.renderOrder = -4; court.add(moon);
  // ---- cut paper: each line sways round its own string
  const papel = []; { const t = papelTex(), m = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.5 }), C = [0x33262a, 0x3c342a, 0x282e30, 0x2c2a30, 0x2a2e28, 0x362a26];
    for (const [z, y, q] of [[-6.4, 4.25, 0]]) { const P = [], U = [], Q = [], n = 10; for (let i = 0; i < n; i++) { if ([2, 3, 7].includes(i)) continue; const u = (i + 0.5) / n, x = -AX + 0.2 + u * (AX * 2 - 0.4), dy = -0.55 * 4 * u * (1 - u), w = 0.27, h = 0.5, d = (i + q) % 4, c = _c.setHex(C[(i + q) % 6]).clone().multiplyScalar(0.92); for (const [a, b] of [[-1, -1], [1, -1], [1, 0], [-1, -1], [1, 0], [-1, 0]]) { P.push(x + a * w, dy + b * h, 0); U.push((d + (a + 1) / 2) / 4, b + 1); Q.push(c.r, c.g, c.b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); const o = new THREE.Mesh(g, m); o.position.set(0, y, z); o.name = 'papel picado'; court.add(o); papel.push(o); } }
  // ---- washing: high from balcony to balcony, and sheets to walk between; behind one of them somebody stands
  const cloth = []; { const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), hang = (x0, x1, y, z, list) => { const p = new Paint((q, n) => { const l = shine(vec(q.x, y + q.y, z), vec(0, 0.3, 1)); return [0.12 + l[0] * 0.75, 0.12 + l[1] * 0.75, 0.13 + l[2] * 0.75]; }); p.free(0, 0); p.b(0x1a1a1c, x1 - x0, 0.012, 0.012, (x0 + x1) / 2, 0, 0);
    for (const [x, w, h, c, sleeves] of list) { grid(p, vec(x - w / 2, -h, 0), vec(w, 0, 0), vec(0, h, 0), 6, 7, (i, j) => tone(r, j < 2 && r() < 0.4 ? 0x4a463c : c, 0.09)); if (sleeves) for (const s of [-1, 1]) p.b(c, 0.13, 0.4, 0.02, x + s * (w / 2 + 0.03), -0.24, 0, 0, 0, s * 0.35); } const o = new THREE.Mesh(p.geo(), m); o.position.set(0, y, z); o.name = 'washing'; court.add(o); cloth.push(o); };
    hang(-AX, AX, 4.35, -9.1, [[-2.3, 1.1, 1.2, 0x8a8678], [-0.9, 0.42, 0.65, 0x5a4a48, 1], [0.15, 0.4, 0.6, 0x7a7668, 1], [1.7, 1.2, 1.3, 0x7c776a]]); hang(-AX, AX, 4.3, -13.6, [[-1.6, 0.4, 0.62, 0x4a5258, 1], [-0.4, 0.3, 0.8, 0x4a4440], [1.0, 1.1, 1.15, 0x86806e], [2.5, 0.42, 0.66, 0x6a3c38, 1]]);
    hang(-4.05, -1.75, 2.3, -14.1, [[-2.9, 1.95, 1.75, 0x99948a]]); hang(2.1, 4.1, 2.3, -8.9 - 0.75, [[3.55, 0.95, 1.5, 0x8c887c]]); }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.62), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, map: canvasTex(28, 64, (g) => { g.clearRect(0, 0, 28, 64); g.fillStyle = '#07080a'; const b = (...a) => g.fillRect(...a); b(10, 3, 8, 11); b(11, 1, 6, 14); b(12, 13, 4, 4); b(5, 16, 18, 4); b(4, 18, 20, 20); b(3, 20, 4, 30); b(21, 20, 4, 32); b(8, 36, 12, 28); }) })); shade.position.set(-2.78, -0.92, 0.03); shade.name = 'somebody'; cloth[2].add(shade);
  // ---- the windows upstairs that are lit, and who is in them
  const watch = seers.map(([s, z], i) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(32, 68, (g) => { g.fillStyle = '#9a6c34'; g.fillRect(0, 0, 32, 68); g.fillStyle = '#0c0806'; const b = (...a) => g.fillRect(4 + a[0], 16 + a[1], a[2], a[3]); b(8 + (i % 2), 4, 8, 11); b(10, 14, 4, 4); b(4, 17, 16, 35); b(3, 20, 18, 32); if (i % 2) { b(1, 8, 3, 16); b(1, 6, 4, 3); } g.fillStyle = '#c8a868'; b(10 + (i % 2), 9, 1, 1); b(13 + (i % 2), 9, 1, 1); }) })); o.position.set(s * (AX + 0.1 - 0.075), 4.18, z); o.rotation.y = -s * Math.PI / 2; court.add(o); return { o, on: true, t: 0, seen: 0 }; });
  // ---- the taxi's lamps, in the smog
  // ---- soft light round every bulb, and fireflies
  const spr = spriteTex(), dots = (n, size, col, name) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ map: spr, size, color: col, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); o.frustumCulled = false; o.name = name; court.add(o); return o; };
  const halos = dots(bulbs.length + lanterns.length, 0.5, 0x6a4420, 'halos'); [...bulbs, ...lanterns.map((l) => vec(...l))].forEach((p, i) => halos.geometry.attributes.position.setXYZ(i, p.x, p.y, p.z));
  const beams = dots(2, 1.5, 0xb09058, 'headlamps'); [-1, 1].forEach((s, i) => beams.geometry.attributes.position.setXYZ(i, 0.1 + s * 0.56, 0.68, Z1 - 1.8)); const FLY = 26, flies = dots(FLY, 0.045, 0x8a8478, 'dust'), fly = Array.from({ length: FLY }, () => [r.range(-3.8, 3.8), r.range(0.5, 2.6), r.range(Z1 + 1, Z0 - 1), r() * 6.28, r.range(0.25, 0.6)]);
  // ---- water
  const wt = waterTex(), pool = new THREE.Mesh(new THREE.CircleGeometry(1.14, 8, Math.PI / 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wt })); wt.repeat.set(2, 2); pool.position.set(0, 0.42, FZ); court.add(pool);
  const DROP = 9, dp = new Float32Array(DROP * 6), da = Array.from({ length: DROP }, (_, i) => [i % 3 === 0 ? 1 : 0, 0.6 + (i % 4) * 1.5, r(), r.range(0.9, 1.12)]), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const drops = new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ color: 0x7a8a78, transparent: true, opacity: 0.6, depthWrite: false })); drops.frustumCulled = false; drops.position.set(0, 0, FZ); court.add(drops);
  // ---- the cat
  const cat = new THREE.Group(), ck = new Paint((p, n) => 0.75 + 0.35 * n.y).free(0, 0), fur = 0x17161a, fur2 = 0x1e1c20; ck.ball(fur, 0.11, 0, 0.1, -0.03, 0.95); ck.ball(fur, 0.095, 0, 0.13, 0.08, 1.1); ck.ball(fur2, 0.06, 0, 0.1, 0.13); ck.ball(fur, 0.075, 0, 0.26, 0.13, 0.9); ck.ball(fur2, 0.033, 0, 0.24, 0.19); for (const s of [-1, 1]) { ck.add(new THREE.ConeGeometry(1, 1, 4).toNonIndexed(), fur, 0.024, 0.05, 0.018, s * 0.042, 0.335, 0.12); ck.b(fur2, 0.035, 0.03, 0.07, s * 0.045, 0.015, 0.16); } for (let i = -1; i < 2; i++) ck.b(0x121114, 0.13, 0.012, 0.02, 0, 0.2 - Math.abs(i) * 0.015, -0.04 + i * 0.055);
  const catM = new THREE.Mesh(ck.geo(), M), tk = new Paint(() => 0.85).free(0, 0); tk.b(fur, 0.03, 0.03, 0.2, 0, 0, -0.1); tk.b(0x121114, 0.03, 0.03, 0.06, 0, 0, -0.22); const tail = new THREE.Mesh(tk.geo(), M); tail.position.set(0, 0.04, -0.1); const ek = new Paint(() => 1).free(0, 0); for (const s of [-1, 1]) ek.b(0xe0f080, 0.022, 0.022, 0.006, s * 0.028, 0.272, 0.197); const eyes = new THREE.Mesh(ek.geo(), M); cat.add(catM, tail, eyes); cat.scale.setScalar(1.15); cat.position.set(-3.62, 0.485, -10.95); cat.rotation.y = Math.PI / 2 - 0.3; court.add(cat);
  // ---- the board
  const board = createBoard({ onPress: () => audio.click && audio.click() }); board.mesh.position.set(bx, by, bz); board.mesh.rotation.y = ry; board.mesh.translateZ(0.005); court.add(board.mesh);
  root.traverse((n) => { if (n.geometry) n.geometry.userData.shared = true; });
  return { M, root, court, papel, cloth, shade, watch, beams, halos, flies, fly, FLY, bulbs, wt, pool, dp, da, DROP, dg, cat, tail, eyes, board };
}

// ------------------------------------------------------------------------------------------------ what you hear: drops, a cricket that stops, a music box with a tired spring, the whistle of the sweet potato cart
const TUNE = [0, 7, 8, 7, 3, 2, 0, -1, 0, 3, 7, 12, 11, 8, 7, null, 5, 8, 7, 3, 2, 3, 0, null]; // (harmonic minor)
const _p = new THREE.Vector3();
function listen(q, dt) {
  if (!audio.ready) return; q.water -= dt; q.bug -= dt; q.note -= dt; q.cart -= dt; q.creak -= dt; const N = audio.now;
  if (q.water < 0) { q.water = 0.9 + Math.random() * 1.7; const o = audio.at(_p.set(0, 0.6, FZ), 1.3, 3), f = 700 + Math.random() * 500; audio._tone(o, N, 0.09, { f, f2: f * 1.7, a: 0.003, vol: 0.3 }); audio._tone(o, N + 0.11, 0.2, { f: f * 0.8, f2: f * 1.2, a: 0.004, vol: 0.08 }); }
  if (q.bug < 0) { q.bug = 1.4 + Math.random() * 3; if ((q.quiet -= 1) < 0) { q.quiet = 7; q.bug = 9; } const o = audio.at(_p.set(-3, 0.4, -6), 0.35, 2), f = 3900; for (let i = 0; i < 4; i++) audio._tone(o, N + i * 0.055, 0.035, { f, a: 0.008, vol: 0.12 }); }
  if (q.note < 0) { const n = TUNE[q.n % TUNE.length], w = 1 + Math.sin(q.n * 0.9) * 0.012; q.note = 0.52 + (q.n % 24) * 0.012 + (q.n % 24 === 23 ? 7 : 0); q.n++; if (n != null) { const f = 523 * 2 ** (n / 12) * w, o = audio.at(_p.set(3.2, 4.2, -14.5), 1.3, 3); audio._tone(o, N, 1.3, { f, a: 0.002, vol: 0.13 }); audio._tone(o, N, 0.5, { f: f * 3.01, a: 0.002, vol: 0.035 }); audio._noise(o, N, 0.02, { type: 'bandpass', f: 3200, q: 4, a: 0.001, vol: 0.06 }); } }
  if (q.cart < 0) { q.cart = 38 + Math.random() * 25; const o = audio.at(_p.set(9 * (Math.random() < 0.5 ? -1 : 1), 2, -38), 5, 7); for (const [f, v] of [[1180, 0.2], [1192, 0.16], [2370, 0.05]]) { audio._tone(o, N, 1.1, { f: f * 0.62, f2: f, a: 0.5, vol: v }); audio._tone(o, N + 1, 2.4, { f, f2: f * 0.985, a: 0.05, vol: v }); audio._tone(o, N + 3.3, 1.2, { f: f * 0.985, f2: f * 0.45, a: 0.03, vol: v }); } audio._noise(o, N, 4, { type: 'bandpass', f: 2400, q: 1.5, a: 0.8, vol: 0.12 }); }
  if (q.creak < 0) { q.creak = 11 + Math.random() * 14; const o = audio.at(_p.set(Math.random() < 0.5 ? -AX : AX, 3.4, -6 - Math.random() * 10), 1.4, 3); for (let i = 0; i < 4; i++) { audio._noise(o, N + i * 0.55, 0.12, { type: 'lowpass', f: 190, a: 0.004, vol: 0.7 }); } }
}

export function buildPatio(rng, opts = {}) {
  if (!K) K = make(); const k = K, g = new THREE.Group(); g.add(k.root); k.court.visible = true;
  const theme = { fog: 0x15120f, light: 0xffc078, sky: 0x15120f, outdoor: true, haze: 0.034 };
  // three real lights, for whoever walks through and for your hands
  const lightSpecs = [{ x: 0, y: 2.4, z: S - 1.6, color: 0xffc58a, base: 2.6, k: 1 }, { x: -0.6, y: 3.7, z: -7.6, color: 0xffc58a, base: 8, k: 1 }, { x: 0.6, y: 3.7, z: -13, color: 0xffb878, base: 7, k: 1 }];
  let t = 0, blink = 3, purr = 0, gone = 0; const snd = { water: 0, bug: 1, note: 2, n: 0, cart: 6, creak: 9, quiet: 5 }, col = k.halos.geometry.attributes.color, pos = k.flies.geometry.attributes.position, fc = k.flies.geometry.attributes.color;
  const mine = () => { if (k.root.parent !== g) g.add(k.root); }; // (there is only one: warming up the shaders borrows it)
  const P = {
    side: AX, group: g, theme, lightSpecs, height: VH, board: k.board, cat: k.cat, live: false, inWay: [],
    /** Things you can't walk through: [x, z, radius]. */
    stall: null, hub: null, quiet: false, solids: [[STALL.x + 0.1, STALL.z + 0.1, 0.62], [STALL.x - 0.3, STALL.z + 0.65, 0.5], [STALL.x + 0.5, STALL.z - 0.85, 0.42], [0, FZ, 1.62], [-3.25, -8.1, 0.75], [-3.2, -15.4, 0.75], [3.25, -15.1, 0.75], [3.45, -13.2, 0.55], [-3.65, -10.6, 0.7], [3.65, -11.6, 0.7], [-3.65, -12.9, 0.7], ...[-0.95, -0.45, 0, 0.45, 0.95].map((u) => [PATIO.board[0] + Math.cos(PATIO.board[3]) * u, PATIO.board[2] - Math.sin(PATIO.board[3]) * u, 0.36]), ...[1, 2, 3, 4, 5].flatMap((i) => [[-AX, Z0 - i * L / 6, 0.5], [AX, Z0 - i * L / 6, 0.5]])],
    /** Where those who came down with you stop, by side: round the fountain. */
    spots: { '-1': [[-1.6, -8.7], [-2.0, -9.5], [-2.0, -12.0], [-1.35, -9.0]], 1: [[1.35, -9.1], [2.0, -9.9], [2.05, -10.8], [1.0, -8.6]] },
    setTall(on) { mine(); k.court.visible = on; },
    /** Every bulb at once: 1 as painted .. 0. */
    dim(q) { k.M.color.setScalar(q); k.halos.material.opacity = q; k.shade.material.color.setScalar(q); k.dimmed = q; for (const [i, b] of [2.6, 8, 7].entries()) lightSpecs[i].base = b * q; },
    /** who: where your head is (world), only once you are down here. */
    update(dt, who = null, gaze = null) {
      mine(); t += dt; if (!k.court.visible) return;
      for (let i = 0; i < k.papel.length; i++) k.papel[i].rotation.x = Math.sin(t * 1.1 + i * 2) * 0.16 + Math.sin(t * 2.7 + i) * 0.05;
      for (let i = 0; i < col.count; i++) { const q = 0.82 + 0.18 * Math.sin(t * 1.4 + i * 1.7) - (i === 23 && Math.sin(t * 13) * Math.sin(t * 3.1) > 0.4 ? 0.6 : 0); col.setXYZ(i, q, q, q); } col.needsUpdate = true;
      for (let i = 0; i < k.FLY; i++) { const f = k.fly[i], a = t * f[4] + f[3], b = clamp(Math.sin(t * 1.3 + f[3] * 5) * 1.6); pos.setXYZ(i, f[0] + Math.sin(a) * 0.5, f[1] + Math.sin(a * 1.7) * 0.25, f[2] + Math.cos(a * 0.8) * 0.5); fc.setXYZ(i, b, b, b); } pos.needsUpdate = fc.needsUpdate = true;
      k.wt.offset.set(Math.sin(t * 0.4) * 0.05, t * 0.05); for (let i = 0; i < k.DROP; i++) { const [top, a, off, s] = k.da[i], u = (t * (top ? 1.7 : 1.25) + off) % 1, r0 = top ? 0.31 : 0.58, y0 = top ? 1.74 : 1.18, y1 = top ? 1.2 : 0.43, r1 = r0 + (top ? 0.12 : 0.24) * s, R = (q) => r0 + (r1 - r0) * Math.sqrt(q), Y = (q) => y0 - (y0 - y1) * q * q, v = Math.max(0, u - 0.09), j = i * 6; k.dp[j] = Math.cos(a) * R(u); k.dp[j + 1] = Y(u); k.dp[j + 2] = Math.sin(a) * R(u); k.dp[j + 3] = Math.cos(a) * R(v); k.dp[j + 4] = Y(v); k.dp[j + 5] = Math.sin(a) * R(v); } k.dg.attributes.position.needsUpdate = true;
      for (let i = 0; i < k.cloth.length; i++) k.cloth[i].rotation.x = Math.sin(t * 0.8 + i * 1.9) * 0.07 + Math.sin(t * 2.1 + i) * 0.025;
      // whoever stands behind the sheet is not there when you come near; whoever is at a window puts the light out when you look
      const s = k.shade; if (who && Math.hypot(who.x + 2.9, who.z + 14.1) < 3.4) gone = 25; else gone -= dt; s.material.opacity = Math.max(0, Math.min(0.8, s.material.opacity + (gone > 0 ? -dt * 5 : dt * 0.4))); s.visible = !P.quiet && s.material.opacity > 0.01;
      for (const w of k.watch) { w.t -= dt; if (w.on && who && gaze) { _p.copy(w.o.position).sub(who); const d = _p.length(); w.seen = _p.dot(gaze) / d > 0.975 ? w.seen + dt : 0; if (w.seen > 0.55) { w.on = false; w.t = 9 + Math.random() * 10; w.seen = 0; } } else if (!w.on && w.t < 0) w.on = true; w.o.material.color.setHex(w.on ? 0xffffff : 0x202634); }
      { const q = Math.sin(t * 11) * Math.sin(t * 2.3) > 0.72 ? 0.25 : 1; k.beams.material.color.setHex(0xb09058).multiplyScalar(q); }
      blink -= dt; if (blink < 0) blink = 2 + Math.random() * 4; k.tail.rotation.y = Math.sin(t * 1.3) * 0.6; k.tail.rotation.x = 0.2 + Math.sin(t * 0.9) * 0.15;
      const near = who && Math.hypot(who.x - k.cat.position.x, who.z - k.cat.position.z) < 1.25; k.eyes.visible = !near && blink > 0.14; // (it shuts its eyes when you come to it)
      if (near) { purr -= dt; if (purr < 0 && audio.ready) { purr = 0.62; const o = audio.at(_p.copy(k.cat.position), 0.9, 2), n = audio.now; for (let i = 0; i < 12; i++) audio._noise(o, n + i * 0.045, 0.04, { type: 'lowpass', f: 210, a: 0.008, vol: 0.55 }); } }
      if (P.stall) P.stall.update(dt, who, gaze);
      if (P.live) { k.board.update(dt); if (Math.abs(g.position.y) < 0.01) listen(snd, dt); }
    },
    dispose() { if (P.hub) { P.hub.dispose(); P.hub = null; } if (P.stall) { P.stall.dispose(); P.stall = null; } if (k.root.parent === g) g.remove(k.root); g.removeFromParent(); },
  };
  return P;
}
