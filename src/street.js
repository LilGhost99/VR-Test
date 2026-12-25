// Pieces of Mexico City at night, 1978, painted into one mesh each (hall.js Paint): streets, facades, a taxi. Used by the arrival (arrival.js) and the courtyard's gate (patio.js).
import * as THREE from 'three';
import { Fronts, FRONT } from './facades.js';

export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const _c = new THREE.Color(), _n = new THREE.Vector3(), BALL = new THREE.IcosahedronGeometry(1, 1);
export const tone = (rng, hex, amt = 0.07) => { _c.setHex(hex); return _c.multiplyScalar(1 + (rng() - 0.5) * 2 * amt).getHex(); };
/** Painted without light: things that shine. */
export const glow = (k, fn) => { const l = k.light; k.light = null; fn(k); k.light = l; };
/** Light of a set of lamps [x, y, z, colour, strength, reach] over an ambient colour, for Paint. */
export function lamps(list, amb = 0x141824, reach = 60) {
  const L = list.map(([x, y, z, c, k, r = 1]) => ({ x, y, z, c: new THREE.Color(c), k, r })), a = new THREE.Color(amb), o = [0, 0, 0];
  return (p, n) => { const up = 0.7 + 0.3 * n.y; let r = a.r * up, g = a.g * up, b = a.b * up; for (const l of L) { const x = l.x - p.x, y = l.y - p.y, z = l.z - p.z, q = x * x + y * y + z * z; if (q > reach * l.r) continue; const d = Math.sqrt(q) || 0.01, k = l.k * Math.max(0.08, (x * n.x + y * n.y + z * n.z) / d) / (0.5 + q * 0.5 / l.r); r += l.c.r * k; g += l.c.g * k; b += l.c.b * k; } o[0] = Math.min(1.4, r); o[1] = Math.min(1.4, g); o[2] = Math.min(1.4, b); return o; };
}
/** A wall or floor of small squares: corner a, two edges, how many each way, colour of square (i, j). */
export function grid(k, a, U, V, nu, nv, col) {
  _n.crossVectors(U, V).normalize(); const n = _n.clone(), at = (i, j) => a.clone().addScaledVector(U, i / nu).addScaledVector(V, j / nv);
  const put = (p, c) => { const s = k.light ? k.light(p, n) : [1, 1, 1]; k.p.push(p.x, p.y, p.z); k.n.push(n.x, n.y, n.z); k.c.push(c.r * s[0], c.g * s[1], c.b * s[2]); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const c = col(i, j); if (c == null) continue; const C = _c.setHex(c).clone(), q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for (const m of [0, 1, 2, 0, 2, 3]) put(q[m], C); }
}
/** Old plaster: patches, damp from the ground, runs from the top. */
export const worn = (rng, hex, h) => { const p = Array.from({ length: 9 }, () => [rng(), rng(), 0.06 + rng() * 0.14]); return (i, j, nu, nv) => { const u = i / nu, v = j / nv; let k = 1 + (rng() - 0.5) * 0.12; if (v < 0.12) k *= 0.62; else if (v < 0.24) k *= 0.8; if (rng() < 0.07) k *= 0.78; for (const [a, b, r] of p) if (Math.hypot(u - a, v - b) < r) k *= 0.86; return _c.setHex(hex).multiplyScalar(k).getHex(); }; };

export { vocho } from './vocho.js';

/** One block of the Centro: s = which side (-1 left, 1 right), faces at x = s * at, from z0 on for len metres. signs collects [text, x, y, z, side, colour, width of the shop, where its middle is].
 *  The fronts go to k.fronts (facades.js), what stands out of them (cornices, balconies, awnings) is painted. near(z): is it close enough for ironwork? */
export function block(k, rng, s, at, z0, len, signs, near = () => true) {
  let z = z0, last = -1; const NAMES = ['CINE', 'FARMACIA', 'TACOS', 'CANTINA', 'DISCOS', 'BILLAR', 'CAFÉ', 'SASTRE', 'BAÑOS', 'LICORES', 'RELOJERÍA', 'ZAPATERÍA'], F = k.fronts || (k.fronts = new Fronts(k.light)), G = 3.5, FL = 3.2;
  const TRIM = FRONT.map((f) => parseInt(f.trim.slice(1), 16)), WALL = FRONT.map((f) => parseInt(f.wall.slice(1), 16));
  while (z > z0 - len + 1) {
    let w = 6 + rng() * 2.4; if (z - w < z0 - len + 4.5) w = z - (z0 - len); let row = Math.floor(rng() * FRONT.length); if (row === last) row = (row + 1) % FRONT.length; last = row; const n = 1 + Math.floor(rng() * 4), h = G + n * FL, x = s * at, zc = z - w / 2, m = near(zc), o = (d) => x - s * d; // o: d metres out into the street
    const a = (y) => vec(x, y, s > 0 ? z - w : z), U = vec(0, 0, s > 0 ? w : -w), kind = rng() < 0.45 ? 0 : rng() < 0.6 ? 1 : 2; F.put(a(0), U, vec(0, G, 0), kind, row); for (let i = 0; i < n; i++) F.put(a(G + i * FL), U, vec(0, FL, 0), 3 + Math.floor(rng() * 4), row); F.put(a(h), U, vec(0, 1.5, 0), 7, row); k.free(0, 0);
    // its side walls and roof, for what is taller than its neighbour
    for (const e of [z, z - w]) k.b(WALL[row], 6, h + 1.45, 0.05, x + s * 3.02, (h + 1.45) / 2, e + (e === z ? -0.03 : 0.03)); k.b(0x2c2c2c, 6, 0.1, w, x + s * 3, h + 1.0, zc);
    // what stands out: the string course, the cornice, the corners
    k.b(TRIM[row], 0.2, 0.16, w, o(0.09), G - 0.04, zc); k.b(TRIM[row], 0.42, 0.22, w + 0.1, o(0.2), h + 0.62, zc); k.b(TRIM[row], 0.26, 0.12, w + 0.04, o(0.12), h + 0.45, zc); k.b(TRIM[row], 0.2, 0.1, w, o(0.06), h + 1.48, zc); if (row !== 3) for (const e of [z - 0.14, z - w + 0.14]) k.b(TRIM[row], 0.12, h - G + 0.4, 0.24, o(0.05), G + (h - G) / 2, e);
    if (m && FRONT[row].win === 'balcony') for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const zz = s > 0 ? z - w + w * (22 + q * 42) / 128 : z - w * (22 + q * 42) / 128, y = G + i * FL + 0.32; k.b(TRIM[row], 0.55, 0.09, 1.7, o(0.27), y, zz); k.b(0x16171a, 0.03, 0.035, 1.66, o(0.52), y + 0.92, zz); for (const e of [-0.82, 0.82]) k.b(0x16171a, 0.5, 0.03, 0.03, o(0.27), y + 0.92, zz + e); for (let b = 0; b < 9; b++) k.b(0x16171a, 0.022, 0.9, 0.022, o(0.52), y + 0.46, zz - 0.8 + b * 0.2); if (rng() < 0.3) { k.pot(0x6a3a28, 0.1, 0.16, o(0.36), y + 0.13, zz + 0.45, Math.PI); for (let b = 0; b < 4; b++) k.b(0x3a4a2c, 0.16, 0.2, 0.02, o(0.36), y + 0.3, zz + 0.45, 0, b * 0.8, 0.3); } }
    const shop = s > 0 ? z - w + w * 47 / 128 : z - w * 47 / 128, sw = w * 78 / 128; // the middle of the shop, how wide it is
    if (kind === 1) { const c = [0x7a2a22, 0x2c4a3c, 0x7a5a2a, 0x34465a][Math.floor(rng() * 4)]; for (let i = 0; i < 7; i++) { const q = shop - sw / 2 + sw * (i + 0.5) / 7; k.b(i % 2 ? 0x9a907a : c, 1.05, 0.03, sw / 7, o(0.5), 2.72, q, 0, 0, s * 0.32); k.b(i % 2 ? 0x9a907a : c, 0.03, 0.2, sw / 7, o(0.99), 2.47, q); } glow(k, (e) => { for (let i = 0; i < 4; i++) e.b(0x4a3a22, 0.5 - i * 0.06, 0.004, sw * (0.8 - i * 0.12), o(0.8 + i * 0.45), 0.157, shop); }); } // an awning, and its light on the pavement
    if (kind < 2 && rng() < 0.8) signs.push([NAMES[Math.floor(rng() * NAMES.length)], o(0.12), 3.05, shop, s, [0xff5a5a, 0x5ae0d0, 0xffb04a, 0x8ab4ff, 0xf070c8][Math.floor(rng() * 5)], sw]);
    if (rng() < 0.6) { for (const e of [-0.35, 0.35]) k.b(0x3a3a38, 0.08, 1.0, 0.08, x + s * 1.6, h + 1.5, zc + e); k.cyl(0x55544e, 0.55, 1.2, x + s * 1.6, h + 2.5, zc); k.ball(0x55544e, 0.55, x + s * 1.6, h + 3.05, zc, 0.35); } // a water tank
    if (rng() < 0.7) { const q = z - w * 0.3; k.b(0x2a2a2a, 0.035, 2.2, 0.035, x + s * 0.8, h + 2.4, q); for (let i = 0; i < 4; i++) k.b(0x2a2a2a, 0.02, 0.02, 0.9 - i * 0.16, x + s * 0.8, h + 3.35 - i * 0.16, q); }
    if (m && rng() < 0.6) { k.b(0x2e302e, 0.09, h - 0.2, 0.09, o(0.07), h / 2, z - 0.4); for (let y = 1.2; y < h; y += 2.4) k.b(0x222422, 0.13, 0.06, 0.13, o(0.07), y, z - 0.4); } // a drain pipe
    z -= w;
  }
}
