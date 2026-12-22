// The taxi: a 1978 beetle, inside and out, from the same curves. Drawn into a Paint (hall.js) with whatever light that has.
// Local space: nose to -z, 4.1 m long, wheels on y = 0. vocho() is the outside, cockpit() what you see sitting in it.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, rad = Math.PI / 180;
const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), P0 = new THREE.Vector3(), C = new THREE.Color();
/** Any smooth surface: at(u, v, out). us, vs: where it is cut. col(i, j): colour of that piece, null = a hole. mid(out, u, v): what the outside looks away from. inside: seen from within. */
export function surf(k, at, us, vs, col, mid, inside = false) {
  const nm = new THREE.Matrix3().getNormalMatrix(k.frame), E = 1e-3, V = us.map((u) => vs.map((v) => {
    const p = at(u, v, new THREE.Vector3()).clone(), s = Math.max(1e-6, Math.abs(u) * E, E), t = Math.max(1e-6, Math.abs(v) * E, E); at(u + s, v, A); at(u - s, v, B); const a = A.clone().sub(B); at(u, v + t, A); at(u, v - t, B); N.crossVectors(a, A.sub(B));
    mid(P0, u, v); const d = p.clone().sub(P0); if (N.lengthSq() < 1e-16) N.copy(d); if (N.dot(d) < 0) N.negate(); if (inside) N.negate(); const n = N.clone().applyMatrix3(nm).normalize(), w = p.applyMatrix4(k.frame), l = k.light ? k.light(w, n) : 1; return { w, n, l: l.length ? [l[0], l[1], l[2]] : [l, l, l] }; }));
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) { const c = col(i, j); if (c == null) continue; C.setHex(c); for (const q of [V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j], V[i + 1][j + 1], V[i][j + 1]]) { k.p.push(q.w.x, q.w.y, q.w.z); k.n.push(q.n.x, q.n.y, q.n.z); k.c.push(C.r * q.l[0], C.g * q.l[1], C.b * q.l[2]); } }
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), pw = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p);
/** A cushion: a box with soft edges, e: 0.2 nearly a box .. 1 a ball. ribs: a second colour for every other strip. */
export function soft(k, c, w, h, d, x, y, z, { rx = 0, e = 0.35, n = 12, m = 6, ribs = null } = {}) {
  const f = k.frame.clone(); k.frame.multiply(new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z));
  surf(k, (u, v, o) => o.set(pw(Math.cos(v), e) * pw(Math.cos(u), e) * w / 2, pw(Math.sin(v), e) * h / 2, pw(Math.cos(v), e) * pw(Math.sin(u), e) * d / 2), steps(0, Math.PI * 2, n), steps(-Math.PI / 2, Math.PI / 2, m), (i) => (ribs && i % 2 ? ribs : c), (o) => o.set(0, 0, 0)); k.frame.copy(f);
}
/** A pipe through points. */
export function pipe(k, c, r, pts, sides = 5) {
  const L = pts.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), T = L.map((p, i) => L[Math.min(L.length - 1, i + 1)].clone().sub(L[Math.max(0, i - 1)]).normalize()), up = new THREE.Vector3(0.13, 0.98, 0.17), X = T.map((t) => new THREE.Vector3().crossVectors(t, Math.abs(t.dot(up)) > 0.95 ? new THREE.Vector3(1, 0, 0) : up).normalize()), Y = T.map((t, i) => new THREE.Vector3().crossVectors(t, X[i]));
  const at = (u, v, o) => { const i = clamp(Math.floor(u), 0, L.length - 2), q = u - i, a = Math.cos(v) * r, b = Math.sin(v) * r; o.copy(L[i]).lerp(L[i + 1], q); for (const [w, s] of [[X, a], [Y, b]]) { o.addScaledVector(w[i], s * (1 - q)); o.addScaledVector(w[i + 1], s * q); } return o; };
  surf(k, at, L.map((_, i) => i), steps(0, Math.PI * 2, sides), () => c, (o, u) => { const i = clamp(Math.floor(u), 0, L.length - 2); o.copy(L[i]).lerp(L[i + 1], u - i); });
}

// ------------------------------------------------------------------------------------------------ the shell: height of the roof line and half width along the car
const KEY = [[-1.9, 0.5, 0.2], [-1.84, 0.62, 0.3], [-1.7, 0.75, 0.39], [-1.45, 0.87, 0.48], [-1.15, 0.95, 0.56], [-0.9, 0.99, 0.62], [-0.72, 1.02, 0.665], [-0.58, 1.2, 0.68], [-0.42, 1.385, 0.695], [-0.2, 1.47, 0.705], [0.1, 1.5, 0.71], [0.42, 1.48, 0.705], [0.75, 1.385, 0.67], [1, 1.25, 0.62], [1.25, 1.07, 0.54], [1.5, 0.86, 0.44], [1.72, 0.64, 0.32], [1.84, 0.48, 0.2]];
function along(z, q) { let i = 0; while (i < KEY.length - 2 && z > KEY[i + 1][0]) i++; const a = KEY[Math.max(0, i - 1)], b = KEY[i], c = KEY[i + 1], d = KEY[Math.min(KEY.length - 1, i + 2)], h = c[0] - b[0], t = clamp((z - b[0]) / h, -0.2, 1.2), m0 = (c[q] - a[q]) / (c[0] - a[0]) * h, m1 = (d[q] - b[q]) / (d[0] - b[0]) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[q] + (t3 - t2) * m1; }
/** A point of the shell. z: along; v: -1 (sill) .. 0 (belt), then degrees 0..180 over the top (180: the other belt), 181 = its sill. d: how far inside the metal. */
function shell(z, v, o, d = 0) {
  const T = along(z, 1) - d, w = Math.max(0.03, along(z, 2) - d), ys = Math.min(0.92, T - 0.2), low = 0.3 + 0.1 * smooth(-1.4, -1.9, z) + 0.06 * smooth(1.3, 1.84, z), p = 2 / (2.05 + 0.6 * smooth(-0.75, -0.35, z) * (1 - smooth(0.8, 1.4, z)));
  if (v < 0) return o.set(w * (1 - 0.05 * -v), ys + (low - ys) * -v, z); if (v > 180) return o.set(-w * (1 - 0.05 * (v - 180)), ys + (low - ys) * (v - 180), z);
  const a = v * rad; return o.set(w * pw(Math.cos(a), p), ys + (T - ys) * Math.pow(Math.max(0, Math.sin(a)), p), z);
}
const ZS = [-1.9, -1.86, -1.78, -1.62, -1.4, -1.15, -0.95, -0.72, -0.69, -0.6, -0.52, -0.44, -0.35, -0.12, 0.12, 0.38, 0.46, 0.7, 0.92, 0.99, 1.1, 1.2, 1.36, 1.54, 1.7, 1.8, 1.84];
const VS = [-1, -0.5, 0, 10, 22, 36, 50, 62, 76, 90, 104, 118, 130, 144, 158, 170, 180, 180.5, 181];
/** What piece (z, v) of the shell is: 'glass', 'roof', 'body'. */
function what(z, v) {
  const s = v > 90 ? 180 - v : v; if (z > -0.7 && z < -0.44) return s > 22 ? 'glass' : 'body'; if (s > 10 && s < 50 && ((z > -0.35 && z < 0.38) || (z > 0.46 && z < 0.92))) return 'glass'; if (z > 0.99 && z < 1.2 && s > 50) return 'glass';
  return s > 10 && z > -0.72 && z < 1.1 ? 'roof' : 'body';
}
const mids = (a, i) => (a[i] + a[i + 1]) / 2;
/** The rubber and chrome round every window. */
function frames(k, c, r, d = 0) {
  const P = (z, v) => shell(z, v, new THREE.Vector3(), d), ring = (L) => pipe(k, c, r, [...L, L[0]], 4), side = (a, b, s) => ring([...steps(a, b, 4).map((z) => P(z, s ? 170 : 10)), ...steps(b, a, 4).map((z) => P(z, s ? 130 : 50))]);
  for (const s of [0, 1]) { side(-0.35, 0.38, s); side(0.46, 0.92, s); } ring([...steps(22, 158, 10).map((v) => P(-0.69, v)), ...steps(158, 22, 10).map((v) => P(-0.44, v))]); ring([...steps(50, 130, 7).map((v) => P(0.99, v)), ...steps(130, 50, 7).map((v) => P(1.2, v))]);
}

/** far: a parked one, a third of the pieces. The outside. body, roof: paint. lights: headlamps on. open: no glass (you are in it). taxi: the sign on the roof. */
export function vocho(k, x, z, ry = 0, { body = 0xc9a03a, roof = 0xcfc8b0, lights = false, open = false, taxi = true, far = false } = {}) {
  k.frame.makeRotationY(ry).setPosition(x, 0, z); const base = k.light, F = k.frame.clone(), chrome = 0xb8b8b4, dark = 0x15161a, dim = (c, q) => C.setHex(c).multiplyScalar(q).getHex();
  // wet paint: whatever looks up shines
  if (base) k.light = (p, n) => { const l = base(p, n), q = l.length ? l : [l, l, l], g = 1 + 1.1 * Math.pow(Math.max(0, n.y), 7) + 0.5 * Math.pow(Math.max(0, 1 - Math.abs(n.y - 0.35) * 5), 2); return [Math.min(1.5, q[0] * g + 0.01), Math.min(1.5, q[1] * g + 0.012), Math.min(1.5, q[2] * g + 0.018)]; };
  const glow = (c, f) => { const l = k.light; k.light = null; f(c); k.light = l; }, mid = (o, u, v) => o.set(0, 0.62, clamp(u, -1.3, 1.2));
  surf(k, (u, v, o) => shell(u, v, o), ZS, VS, (i, j) => { const a = mids(ZS, i), w = what(a, mids(VS, j)); return w === 'glass' ? (open ? null : mids(VS, j) > 62 && mids(VS, j) < 118 ? 0x262d35 : 0x181d24) : w === 'roof' ? roof : body; }, mid);
  if (open) { k.light = base; k.frame.copy(F); }
  if (!far) frames(k, 0x1a1a1a, 0.014);
  // wings: each swept round its wheel, long towards the running board
  for (const s of [-1, 1]) for (const f of [-1, 1]) { const Z = f * 1.2, R = (a) => 0.455 + 0.2 * smooth(0.35, -0.75, -f * Math.cos(a)) * smooth(0.98, 0.2, Math.sin(a)) * 0.9 + (f < 0 ? 0.05 * smooth(0.4, 1, Math.cos(a - 2.4)) : 0); // a: 0 behind .. PI in front (z-)
    const at = (a, q, o) => { const t = q * Math.PI / 2, x2 = 0.24 + (f < 0 ? 0.53 : 0.55) * Math.pow(Math.sin(Math.min(t, 1.62)), 0.62), r = R(a) - 0.1 * (1 - Math.pow(Math.max(0, Math.cos(t)), 0.62)); return o.set(s * x2, 0.31 + Math.sin(a) * r, Z + Math.cos(a) * r); };
    surf(k, at, steps(-0.12, Math.PI + 0.12, far ? 8 : 12), far ? [0, 0.3, 0.7, 1] : [0, 0.12, 0.3, 0.5, 0.72, 0.88, 1], () => body, (o, a) => o.set(-s * 0.1, 0.31 + Math.sin(a) * 0.2, Z + Math.cos(a) * 0.2));
    // tyre, white wall, hub cap
    k.frame.copy(F).multiply(new THREE.Matrix4().makeTranslation(s * 0.655, 0.31, Z)); const tr = [[-0.085, 0.18], [-0.09, 0.27], [-0.06, 0.31], [0.06, 0.31], [0.09, 0.27], [0.092, 0.215], [0.07, 0.19], [0.085, 0.15], [0.11, 0.09], [0.12, 0]], cw = [0x111111, 0x111111, 0x171717, 0x111111, 0x111111, 0x85827a, 0x4a4a48, chrome, 0xc8c8c4]; for (let j = 0; j < 9; j++) if (!far || j > 1) surf(k, (a, v, o) => { const [x0, r0] = tr[j], [x1, r1] = tr[j + 1]; const r = r0 + (r1 - r0) * v; return o.set(s * (x0 + (x1 - x0) * v), Math.cos(a) * r, Math.sin(a) * r); }, steps(0, Math.PI * 2, far ? 9 : 14), [0, 1], () => cw[j], (o) => o.set(-s * 0.02, 0, 0)); k.frame.copy(F);
    k.b(0x08080a, 0.34, 0.34, 0.66, s * 0.42, 0.42, Z); }
  for (const s of [-1, 1]) { // running boards, trim, doors
    soft(k, 0x26262a, 0.2, 0.06, 1.5, s * 0.72, 0.31, 0, { e: 0.2, n: 8, m: 4 }); if (!far) pipe(k, chrome, 0.009, [[s * 0.82, 0.33, -0.72], [s * 0.82, 0.33, 0.72]], 4); const side = (q, v = -0.02, d = -0.012) => shell(q, s > 0 ? v : 180 - v, new THREE.Vector3(), d); pipe(k, chrome, 0.009, steps(-1.55, 1.2, far ? 5 : 14).map((q) => side(q)), 3);
    if (!far) for (const q of [-0.42, 0.42]) pipe(k, dim(body, 0.32), 0.006, [side(q, -0.95, -0.002), side(q, -0.5, -0.002), side(q, 0, -0.002)], 3); const h = side(0.27, -0.12, -0.03); k.b(chrome, 0.03, 0.028, 0.15, h.x, h.y, h.z); const m = side(-0.38, 4, 0); if (!far && (s < 0 || !open)) { pipe(k, chrome, 0.008, [m.toArray(), [m.x + s * 0.12, m.y + 0.13, m.z]], 4); k.cyl(chrome, 0.062, 0.022, m.x + s * 0.13, m.y + 0.17, m.z, Math.PI / 2 - 0.1); }
    // headlamp: a chrome ring laid back on the wing; the winker over it; lamps behind
    k.frame.copy(F).multiply(new THREE.Matrix4().makeRotationX(-0.28).setPosition(s * 0.575, 0.665, -1.605)); const cup = (r, l, c) => surf(k, (a, v, o) => o.set(Math.cos(a) * r * Math.sin(v), Math.sin(a) * r * Math.sin(v), -Math.cos(v) * l), steps(0, Math.PI * 2, 12), steps(0, Math.PI / 2, 4), (i, j) => (typeof c === 'function' ? c(i, j) : c), (o) => o.set(0, 0, 0.1)); surf(k, (a, v, o) => o.set(Math.cos(a) * (0.118 - v * 0.02 + 0.0), Math.sin(a) * (0.118 - v * 0.02), 0.16 - v * 0.2), steps(0, Math.PI * 2, 12), [0, 0.8, 1], (i, j) => (j ? chrome : body), (o, u, v) => o.set(0, 0, 0.1)); k.frame.multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.025)); if (lights) glow(0, () => cup(0.096, 0.045, (i, j) => (j < 2 ? 0xfff6d8 : 0xf2d088))); else cup(0.096, 0.045, (i, j) => (j < 2 ? 0x8c8f90 : 0x63686c)); k.frame.copy(F);
    soft(k, 0xa0642a, 0.07, 0.05, 0.12, s * 0.585, 0.815, -1.42, { e: 0.7, n: 8, m: 4 }); if (lights) glow(0, () => soft(k, 0xd8301c, 0.1, 0.15, 0.07, s * 0.62, 0.62, 1.635, { rx: 0.35, e: 0.6, n: 8, m: 5 })); else soft(k, 0x6e1c14, 0.1, 0.15, 0.07, s * 0.62, 0.62, 1.635, { rx: 0.35, e: 0.6, n: 8, m: 5 }); k.b(dark, 0.13, 0.05, 0.01, s * 0.34, 0.5, -1.79, -0.2); }
  // bumpers: a blade with its ends turned in, a tube over it, two horns
  for (const f of [-1, 1]) { const Z = f * 1.99, bow = (y, d) => steps(-0.76, 0.76, far ? 5 : 10).map((q) => [q, y, Z - f * (Math.pow(Math.abs(q) / 0.76, 4) * 0.26 + d)]); for (const y of far ? [0.43] : [0.395, 0.43, 0.465]) pipe(k, chrome, far ? 0.05 : 0.026, bow(y, 0), far ? 4 : 5); if (!far) pipe(k, chrome, 0.014, bow(0.565, 0.01), 4); for (const s of [-1, 1]) { soft(k, chrome, 0.06, 0.22, 0.07, s * 0.36, 0.47, Z + f * 0.02, { e: 0.6, n: 8, m: 4 }); k.b(dark, 0.05, 0.05, 0.3, s * 0.3, 0.42, Z - f * 0.16); } }
  // the line of the bonnet, its handle and badge; the engine lid, its slots; plate, pipes
  if (far) { k.light = base; return; }
  const on = (q, v, d = -0.004) => shell(q, v, new THREE.Vector3(), d); pipe(k, dim(body, 0.35), 0.006, [...steps(-0.8, -1.76, 9).map((q) => on(q, 28)), ...steps(40, 140, 5).map((v) => on(-1.82, v)), ...steps(-1.76, -0.8, 9).map((q) => on(q, 152))], 3); pipe(k, chrome, 0.007, steps(-1.7, -0.8, 10).map((q) => on(q, 90)), 4); { const h = on(-1.8, 90, -0.02); soft(k, chrome, 0.11, 0.04, 0.05, 0, h.y, h.z, { e: 0.7, n: 8, m: 4 }); }
  pipe(k, dim(body, 0.35), 0.006, [...steps(1.3, 1.78, 5).map((q) => on(q, 50)), ...steps(1.78, 1.3, 5).map((q) => on(q, 130)), on(1.3, 90), on(1.3, 50)], 3); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const c = on(1.235 + i * 0.022, 90 + s * 26, -0.003), e = on(1.235 + i * 0.022, 90 + s * 4, -0.003); pipe(k, dark, 0.006, [c, e], 3); }
  k.b(0xb9b49c, 0.3, 0.14, 0.012, 0, 0.69, 1.77, 0.35); k.b(0x2a3a30, 0.22, 0.05, 0.014, 0, 0.69, 1.775, 0.35); k.b(0xb9b49c, 0.3, 0.13, 0.012, 0, 0.44, -2.03); k.b(0x2a3a30, 0.22, 0.05, 0.014, 0, 0.44, -2.035); for (const s of [-1, 1]) k.cyl(chrome, 0.024, 0.2, s * 0.2, 0.29, 1.95, Math.PI / 2);
  for (const q of [-0.3, 0.12]) { const a = on(-0.71, 90 - q * 60, -0.012), b = on(-0.52, 90 - (q + 0.34) * 52, -0.012); pipe(k, dark, 0.007, [a, b], 3); } pipe(k, chrome, 0.004, [[-0.66, 0.95, -0.74], [-0.75, 1.75, -0.62]], 3);
  if (taxi) { k.b(dark, 0.4, 0.03, 0.15, 0, 1.515, 0.02); const sg = (c) => soft(k, c, 0.36, 0.14, 0.14, 0, 1.6, 0.02, { e: 0.25, n: 8, m: 4 }); if (lights) glow(0, () => sg(0xffe2a0)); else sg(0x8a836c); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.b(0x201a10, [0.05, 0.035, 0.05, 0.02][i], 0.06, 0.004, (-0.105 + i * 0.07) * -s * -1, 1.6, 0.02 + s * 0.071); }
  k.light = base;
}

/** Inside: call it with the frame you gave vocho(open). The seat beside the driver is gone, as in every taxi of these. */
export function cockpit(k, x, z, { body = 0xa8842e } = {}) {
  k.frame.makeTranslation(x, 0, z); const F = k.frame.clone(), vin = 0x4a2c22, vin2 = 0x3a221a, roof = 0x8d8468, chrome = 0xb0aea6, dark = 0x17171a, inn = (q, v, d = 0.045) => shell(q, v, new THREE.Vector3(), d), mid = (o, u) => o.set(0, 0.85, clamp(u, -0.6, 0.9));
  const zs = [-0.86, -0.72, -0.69, -0.6, -0.52, -0.44, -0.35, -0.12, 0.12, 0.38, 0.46, 0.7, 0.92, 0.99, 1.1, 1.2, 1.3], vs = [-1, -0.75, -0.42, -0.3, 0, 10, 22, 36, 50, 62, 76, 90, 104, 118, 130, 144, 158, 170, 180, 180.3, 180.42, 180.75, 181];
  surf(k, (u, v, o) => shell(u, v, o, 0.045), zs, vs, (i, j) => { const q = mids(zs, i), v = mids(vs, j), w = what(q, v), s = v > 90 ? 180 - v : v; if (w === 'glass') return null; if (s < -0.75) return 0x1c1a18; if (s < 0) return s > -0.42 && s < -0.3 ? 0x6a4a38 : i % 2 ? vin : vin2; return s < 10 ? body : q < -0.44 ? body : roof; }, mid, true);
  frames(k, 0x19191a, 0.019, 0.035); for (const s of [0, 1]) for (const [a, b] of [[-0.35, 0.38], [0.46, 0.92]]) pipe(k, chrome, 0.006, steps(a, b, 5).map((q) => inn(q, s ? 169 : 11, 0.056)), 3); { const a = inn(-0.13, 10, 0.03), b = inn(-0.16, 50, 0.03); for (const s of [-1, 1]) pipe(k, chrome, 0.008, [[a.x * s, a.y, a.z], [b.x * s, b.y, b.z]], 4); }
  for (const q of [-0.08, 0.3, 0.68]) pipe(k, 0x6f684f, 0.005, steps(52, 128, 10).map((v) => inn(q, v, 0.05)), 3); // (seams of the roof lining)
  // floor, tunnel, the bonnet side of the feet
  k.b(0x1d1b19, 1.24, 0.03, 2.1, 0, 0.27, 0.1); soft(k, 0x232120, 0.26, 0.2, 2.0, 0, 0.32, 0.1, { e: 0.4, n: 8, m: 4 }); for (let i = 0; i < 7; i++) k.b(0x2a2826, 0.4, 0.012, 0.03, 0.35, 0.292, -0.55 + i * 0.12); k.b(0x1c1a18, 1.24, 0.42, 0.03, 0, 0.5, -0.86);
  // the panel: painted metal, rolled at the top, with one big dial, a radio, a lid
  surf(k, (u, v, o) => { const t = v * Math.PI / 2; return o.set(u, 0.7 + 0.27 * Math.min(1, v * 1.15) + (v > 0.87 ? (v - 0.87) * 0.12 : 0), -0.6 - 0.14 * Math.pow(Math.abs(u) / 0.6, 3) - 0.12 * Math.pow(Math.max(0, v - 0.7) / 0.3, 2) * Math.sin(t)); }, steps(-0.6, 0.6, 10), [0, 0.1, 0.4, 0.7, 0.82, 0.92, 1], (i, j) => (j === 0 ? dark : j > 3 ? 0x1c1a1a : body), (o) => o.set(0, 0.7, -0.9)); k.b(0x1b1919, 1.2, 0.02, 0.16, 0, 0.985, -0.79);
  const dial = (r, X, Y, c) => { k.cyl(chrome, r * 1.14, 0.03, X, Y, -0.598, Math.PI / 2); k.cyl(c, r, 0.034, X, Y, -0.597, Math.PI / 2); }; dial(0.075, -0.31, 0.87, 0x0c0d0c); dial(0.03, -0.17, 0.9, 0x141410); k.b(chrome, 0.2, 0.075, 0.012, 0.01, 0.86, -0.592); k.b(0x15161a, 0.18, 0.055, 0.016, 0.01, 0.86, -0.591); for (const s of [-1, 1]) k.cyl(chrome, 0.013, 0.03, 0.01 + s * 0.115, 0.85, -0.585, Math.PI / 2); for (let i = 0; i < 5; i++) k.b(dark, 0.13, 0.006, 0.01, 0.01, 0.79 - i * 0.013, -0.594);
  pipe(k, 0x3a2e14, 0.004, [[0.2, 0.76, -0.59], [0.47, 0.76, -0.65], [0.47, 0.9, -0.65], [0.2, 0.9, -0.59], [0.2, 0.76, -0.59]], 3); k.cyl(chrome, 0.014, 0.02, 0.33, 0.885, -0.6, Math.PI / 2); pipe(k, chrome, 0.011, [[0.3, 0.95, -0.6], [0.3, 0.97, -0.54], [0.46, 0.97, -0.56], [0.46, 0.95, -0.63]], 4);
  // steering wheel: thin rim, two spokes, the horn
  k.frame.copy(F).multiply(new THREE.Matrix4().makeRotationX(-0.42).setPosition(-0.31, 0.93, -0.33)); const R = 0.185; pipe(k, 0xc8bfa2, 0.0125, steps(0, Math.PI * 2, 22).map((a) => [Math.cos(a) * R, Math.sin(a) * R, 0]), 5); for (const s of [-1, 1]) for (const y of [-0.012, 0.012]) pipe(k, chrome, 0.005, [[s * 0.04, y, -0.02], [s * R, y * 2.4, 0]], 3); k.cyl(0xc8bfa2, 0.045, 0.03, 0, 0, -0.02, Math.PI / 2); k.cyl(chrome, 0.026, 0.036, 0, 0, -0.017, Math.PI / 2); pipe(k, dark, 0.02, [[0, 0, -0.03], [0, 0, -0.32]], 6); pipe(k, chrome, 0.005, [[-0.02, 0, -0.07], [-0.17, 0.03, -0.06]], 3); k.frame.copy(F);
  // gear stick, brake, pedals
  pipe(k, chrome, 0.007, [[0, 0.4, -0.3], [0.0, 0.56, -0.34], [0.01, 0.66, -0.27]], 4); soft(k, 0xc8a45a, 0.045, 0.045, 0.045, 0.01, 0.68, -0.26, { e: 1, n: 8, m: 5 }); pipe(k, dark, 0.012, [[0.03, 0.42, 0.02], [0.03, 0.47, -0.2]], 4);
  // his seat: springs gone, ribs of old vinyl; the back seat you sit on
  soft(k, vin, 0.46, 0.17, 0.5, -0.31, 0.5, 0.02, { ribs: vin2, n: 20 }); soft(k, vin, 0.46, 0.6, 0.13, -0.31, 0.79, 0.27, { rx: 0.16, ribs: vin2, n: 20, m: 8 }); pipe(k, chrome, 0.009, [[-0.53, 0.55, 0.26], [-0.54, 0.86, 0.345], [-0.5, 1.09, 0.38], [-0.12, 1.09, 0.38], [-0.08, 0.86, 0.345], [-0.09, 0.55, 0.26]], 4); k.b(0x2a1c16, 0.34, 0.2, 0.012, -0.31, 0.72, 0.335, 0.16);
  soft(k, vin, 1.16, 0.2, 0.52, 0, 0.46, 0.76, { ribs: vin2, n: 28 }); soft(k, vin, 1.14, 0.56, 0.14, 0, 0.8, 1.06, { rx: 0.2, ribs: vin2, n: 28, m: 8 }); soft(k, 0x2a2522, 1.0, 0.04, 0.24, 0, 1.03, 1.2, { e: 0.3 });
  // doors: crank, handle, pocket, strap by the window
  for (const s of [-1, 1]) { const W = 0.645; k.cyl(chrome, 0.022, 0.03, s * W, 0.72, -0.18, 0, 0, Math.PI / 2); pipe(k, chrome, 0.008, [[s * (W - 0.02), 0.72, -0.18], [s * (W - 0.03), 0.655, -0.12]], 4); soft(k, 0x15130f, 0.03, 0.03, 0.03, s * (W - 0.045), 0.65, -0.115, { e: 1, n: 6, m: 4 }); pipe(k, chrome, 0.008, [[s * W, 0.81, 0.0], [s * (W - 0.03), 0.81, 0.1]], 4); pipe(k, 0x1e1410, 0.013, [[s * W, 0.84, -0.3], [s * (W - 0.05), 0.83, -0.22], [s * W, 0.84, -0.06]], 4); soft(k, 0x33201a, 0.03, 0.15, 0.42, s * (W - 0.005), 0.47, -0.12, { e: 0.25, n: 8, m: 4 }); pipe(k, 0x1c1814, 0.012, [inn(0.42, s > 0 ? 40 : 140, 0.06), inn(0.42, s > 0 ? 24 : 156, 0.1), inn(0.42, s > 0 ? 12 : 168, 0.06)], 4); }
  // sun visors, the mirror, a saint on the panel
  for (const s of [-1, 1]) { const a = inn(-0.4, 90 - s * 34, 0.06); soft(k, 0x7c7358, 0.4, 0.14, 0.022, s * 0.29, a.y + 0.004, -0.33, { rx: 1.32, e: 0.25, n: 8, m: 4 }); } pipe(k, chrome, 0.006, [[0, 1.355, -0.42], [0.01, 1.3, -0.4]], 4); soft(k, 0x1a1a1a, 0.27, 0.076, 0.03, 0.01, 1.285, -0.385, { e: 0.5, n: 14, m: 5 });
  k.b(0x7a5c2a, 0.07, 0.1, 0.012, -0.08, 1.035, -0.76, -0.25); k.b(0x3a5a6a, 0.056, 0.086, 0.014, -0.08, 1.035, -0.759, -0.25); k.b(0xb08a5a, 0.022, 0.05, 0.016, -0.08, 1.028, -0.758, -0.25); k.cyl(0xc8b05a, 0.012, 0.016, -0.08, 1.056, -0.757, 1.3);
}
