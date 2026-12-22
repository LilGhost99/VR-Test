// Pieces of Mexico City at night, 1978, painted into one mesh each (hall.js Paint): streets, facades, a taxi. Used by the arrival (arrival.js) and the courtyard's gate (patio.js).
import * as THREE from 'three';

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

/** One block of the Centro: s = which side (-1 left, 1 right), faces at x = s * at, from z0 on for len metres. signs collects [text, x, y, z, side, colour]. */
export function block(k, rng, s, at, z0, len, signs) {
  let z = z0; const COL = [0x7a6a58, 0x6a4a40, 0x59615c, 0x84745a, 0x5a5464, 0x70503c, 0x6c6a60], NAMES = ['CINE', 'FARMACIA', 'TACOS', 'CANTINA', 'DISCOS', 'BILLAR', 'CAFE', 'SASTRE', 'BANOS', 'LICORES'];
  while (z > z0 - len + 1) {
    let w = 5 + rng() * 4; if (z - w < z0 - len + 4) w = z - (z0 - len); const h = 6 + Math.floor(rng() * 5) * 3, c = COL[Math.floor(rng() * COL.length)], x = s * at, paint = worn(rng, c, h), nu = Math.round(w / 0.8), nv = Math.round(h / 0.9);
    grid(k, vec(x, 0, s > 0 ? z : z - w), vec(0, 0, s > 0 ? -w : w), vec(0, h, 0), nu, nv, (i, j) => paint(i, j, nu, nv)); k.free(0, 0); k.b(tone(rng, 0x8a8274), 0.3, 0.25, w, x - s * 0.08, h, z - w / 2);
    const shut = rng() < 0.7; k.b(shut ? 0x4c504e : 0x1a1814, 0.06, 2.6, w * 0.62, x - s * 0.02, 1.35, z - w / 2); if (shut) for (let i = 0; i < 9; i++) k.b(0x3a3e3c, 0.08, 0.03, w * 0.62, x - s * 0.03, 0.3 + i * 0.28, z - w / 2); else glow(k, (q) => q.b([0xb8863a, 0x7a9a7a, 0xb06040][Math.floor(rng() * 3)], 0.07, 1.9, w * 0.5, x - s * 0.03, 1.3, z - w / 2));
    for (let y = 4.2; y < h - 1; y += 3) for (let q = 0; q < 2; q++) { const zz = z - w * (0.28 + q * 0.44), on = rng() < 0.2; k.b(0x8a8274, 0.08, 1.7, 1.15, x - s * 0.02, y + 0.3, zz); if (on) glow(k, (e) => e.b(rng() < 0.8 ? 0xb98a42 : 0x7a9a90, 0.1, 1.45, 0.92, x - s * 0.03, y + 0.3, zz)); else k.b(0x15181e, 0.1, 1.45, 0.92, x - s * 0.03, y + 0.3, zz); if (rng() < 0.5) { k.b(0x1c1b1a, 0.4, 0.05, 1.3, x - s * 0.2, y - 0.5, zz); k.b(0x1c1b1a, 0.03, 0.5, 1.3, x - s * 0.4, y - 0.25, zz); } }
    if (rng() < 0.75) signs.push([NAMES[Math.floor(rng() * NAMES.length)], x - s * 0.9, 3.4 + rng() * 1.4, z - w * 0.5, s, [0xff4a5a, 0x5ae0d0, 0xffa03a, 0x7aa8ff, 0xf060c0][Math.floor(rng() * 5)]]);
    if (rng() < 0.6) { k.cyl(0x3a3a3a, 0.55, 1.1, x + s * 1.2, h + 0.8, z - w / 2); } if (rng() < 0.7) { k.b(0x2a2a2a, 0.03, 1.8, 0.03, x + s * 0.4, h + 0.9, z - w * 0.3); for (let i = 0; i < 4; i++) k.b(0x2a2a2a, 0.02, 0.02, 0.8 - i * 0.15, x + s * 0.4, h + 1.75 - i * 0.14, z - w * 0.3); }
    z -= w;
  }
}
