// Small modelling kit for the props (revolver, rounds, supply box): faceted parts with chamfers, mapped onto regions of
// one pixel atlas, and `Posed`, which keeps moving parts in ONE mesh (one draw call) by rewriting vertices only when
// something moves. Normals aren't stored: every lit material here is flatShading, which gets them from the screen.
// A part is { P: number[], U: number[] }, non-indexed triangles.
import * as THREE from 'three';

/** Region [x, y, w, h] in canvas pixels of a W x H atlas -> function (a, b) -> [u, v]; a, b in 0..1, b = 1 at the top. */
export function regions(W, H, map) {
  const out = {};
  for (const k in map) {
    const [x, y, w, h] = map[k], e = 0.08; // stay a hair inside: no bleeding from the neighbour
    out[k] = (a, b) => [(x + e + a * (w - 2 * e)) / W, 1 - (y + e + (1 - b) * (h - 2 * e)) / H];
  }
  return out;
}
const tri = (o, a, b, c, ua, ub, uc) => { o.P.push(...a, ...b, ...c); o.U.push(...ua, ...ub, ...uc); };
const quad = (o, a, b, c, d, ua, ub, uc, ud) => { tri(o, a, b, c, ua, ub, uc); tri(o, a, c, d, ua, uc, ud); };

/** Rings [[z, r], ...] from the back (+Z) to the front (-Z), n sides, round the axis (cx, cy). r may be a function of the
 *  side index (flutes). A profile that turns back inwards makes a bore. caps: [back, front] region functions or null. */
export function lathe(rings, n, R, { cx = 0, cy = 0, phase = 0, inside = false, caps = [R, R], wrap = 1 } = {}) {
  const o = { P: [], U: [] };
  const at = (k, j) => { const [z, r] = rings[k], q = typeof r === 'function' ? r(j % n) : r, t = phase + (j / n) * Math.PI * 2; return [cx + Math.cos(t) * q, cy + Math.sin(t) * q, z]; };
  const len = [0]; const rad = (k) => (typeof rings[k][1] === 'function' ? rings[k][1](0) : rings[k][1]);
  for (let k = 1; k < rings.length; k++) len[k] = len[k - 1] + Math.hypot(rings[k][0] - rings[k - 1][0], rad(k) - rad(k - 1));
  const L = len[len.length - 1] || 1;
  for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < n; j++) {
    const a = at(k, j), b = at(k, j + 1), c = at(k + 1, j + 1), d = at(k + 1, j);
    const f = ((j * wrap) / n) % 1, f1 = Math.min(1, f + wrap / n), v0 = 1 - len[k] / L, v1 = 1 - len[k + 1] / L;
    const ua = R(f, v0), ub = R(f1, v0), uc = R(f1, v1), ud = R(f, v1);
    if (inside) quad(o, a, b, c, d, ua, ub, uc, ud); else quad(o, a, d, c, b, ua, ud, uc, ub);
  }
  for (const [e, C] of [[0, caps[0]], [rings.length - 1, caps[1]]]) {
    if (!C || rad(e) < 1e-5) continue;
    const m = [cx, cy, rings[e][0]], um = C(0.5, 0.5);
    for (let j = 0; j < n; j++) {
      const p = at(e, j), q = at(e, j + 1), w = (t) => C(0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t));
      const up = w((j / n) * Math.PI * 2), uq = w(((j + 1) / n) * Math.PI * 2);
      if ((e === 0) !== inside) tri(o, m, p, q, um, up, uq); else tri(o, m, q, p, um, uq, up);
    }
  }
  return o;
}

/** Side profile [[z, y], ...] given a thickness w along X, with chamfered edges b. The sides are mapped flat. */
export function extrude(poly, w, R, { x = 0, b = 0, edge = R } = {}) {
  const o = { P: [], U: [] }, n = poly.length, V = poly.map(([z, y]) => new THREE.Vector2(z, y));
  let area = 0; for (let i = 0; i < n; i++) { const p = V[i], q = V[(i + 1) % n]; area += p.x * q.y - q.x * p.y; }
  const s = Math.sign(area) || 1;
  const nrm = (p, q) => new THREE.Vector2(q.y - p.y, p.x - q.x).normalize().multiplyScalar(s); // outward
  const inset = V.map((p, i) => {
    const m = nrm(V[(i + n - 1) % n], p).add(nrm(p, V[(i + 1) % n])); const l = m.length() || 1; m.divideScalar(l);
    return p.clone().addScaledVector(m, -b / Math.max(0.5, l / 2));
  });
  const bb = new THREE.Box2().setFromPoints(V), sz = bb.getSize(new THREE.Vector2());
  const flat = (p) => R((p.x - bb.min.x) / sz.x, (p.y - bb.min.y) / sz.y);
  const T = THREE.ShapeUtils.triangulateShape(inset, []);
  for (const sd of [1, -1]) for (const [i, j, k] of T) {
    const A = [inset[i], inset[j], inset[k]];
    const cw = (A[1].x - A[0].x) * (A[2].y - A[0].y) - (A[2].x - A[0].x) * (A[1].y - A[0].y); // (z, y): +X normal needs cw < 0
    if (cw * sd > 0) A.reverse();
    const v = A.map((p) => [x + sd * w / 2, p.y, p.x]); tri(o, ...v, flat(A[0]), flat(A[1]), flat(A[2]));
  }
  const rows = b > 0 ? [[w / 2, inset], [w / 2 - b, V], [-w / 2 + b, V], [-w / 2, inset]] : [[w / 2, V], [-w / 2, V]];
  for (let i = 0; i < n; i++) for (let r = 0; r + 1 < rows.length; r++) {
    const j = (i + 1) % n, [xa, pa] = rows[r], [xb, pb] = rows[r + 1];
    const a = [x + xa, pa[i].y, pa[i].x], b_ = [x + xa, pa[j].y, pa[j].x], c = [x + xb, pb[j].y, pb[j].x], d = [x + xb, pb[i].y, pb[i].x];
    const u = (p, q) => edge((p.x - bb.min.x) / sz.x, q);
    const f0 = r / (rows.length - 1), f1 = (r + 1) / (rows.length - 1);
    const ua = u(pa[i], f0), ub = u(pa[j], f0), uc = u(pb[j], f1), ud = u(pb[i], f1);
    if (s > 0) quad(o, a, b_, c, d, ua, ub, uc, ud); else quad(o, a, d, c, b_, ua, ud, uc, ub);
  }
  return o;
}

/** A band of thickness t and width w following the polyline [[z, y], ...] (trigger guard, straps). */
export function strap(line, t, w, R, opts = {}) {
  const V = line.map(([z, y]) => new THREE.Vector2(z, y)), up = [], dn = [];
  V.forEach((p, i) => {
    const d = new THREE.Vector2().subVectors(V[Math.min(V.length - 1, i + 1)], V[Math.max(0, i - 1)]).normalize();
    up.push([p.x - d.y * t / 2, p.y + d.x * t / 2]); dn.push([p.x + d.y * t / 2, p.y - d.x * t / 2]);
  });
  return merge(...line.slice(1).map((_, i) => extrude([up[i], up[i + 1], dn[i + 1], dn[i]], w, R, opts)));
}

/** Axis-aligned box from (x0, y0, z0) to (x1, y1, z1). faces: { px, nx, py, ny, pz, nz } region functions (null = left out). */
export function block(x0, y0, z0, x1, y1, z1, R, faces = {}) {
  const o = { P: [], U: [] }, F = (k) => (k in faces ? faces[k] : R);
  const add = (f, a, b, c, d) => { if (f) quad(o, a, b, c, d, f(0, 0), f(1, 0), f(1, 1), f(0, 1)); };
  add(F('px'), [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  add(F('nx'), [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  add(F('py'), [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
  add(F('ny'), [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  add(F('pz'), [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  add(F('nz'), [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
  return o;
}

/** Flat face at depth z with round holes; back: it faces +Z, otherwise -Z. */
export function plateWithHoles(outline, holes, z, back, R, rad) {
  const o = { P: [], U: [] }, c = outline.map(([x, y]) => new THREE.Vector2(x, y)), h = holes.map((l) => l.map(([x, y]) => new THREE.Vector2(x, y)));
  const all = [...c, ...h.flat()], uv = (p) => R(0.5 + p.x / rad / 2, 0.5 + p.y / rad / 2);
  for (const f of THREE.ShapeUtils.triangulateShape(c, h)) {
    const A = f.map((i) => all[i]);
    const ccw = (A[1].x - A[0].x) * (A[2].y - A[0].y) - (A[2].x - A[0].x) * (A[1].y - A[0].y) > 0;
    if (ccw !== back) A.reverse();
    tri(o, ...A.map((p) => [p.x, p.y, z]), ...A.map(uv));
  }
  return o;
}

export function merge(...parts) {
  const o = { P: [], U: [] };
  for (const p of parts) { for (const v of p.P) o.P.push(v); for (const v of p.U) o.U.push(v); }
  return o;
}
const _v = new THREE.Vector3();
export function moved(part, m) {
  const P = part.P.slice();
  for (let i = 0; i < P.length; i += 3) { _v.fromArray(P, i).applyMatrix4(m); P[i] = _v.x; P[i + 1] = _v.y; P[i + 2] = _v.z; }
  return { P, U: part.U };
}
export function toGeometry(part) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(part.P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(part.U, 2));
  g.computeVertexNormals();
  return g;
}

/** Several parts that move against each other in one mesh. set(name, matrix) places a part, set(name, null) hides it
 *  (collapses it to a point), then flush() once uploads whatever changed. radius: bounding sphere for raycasts. */
export class Posed {
  constructor(parts, material, radius = 1) {
    this.parts = {}; const all = merge(...parts.map(([, p]) => p));
    let at = 0;
    for (const [name, p] of parts) { this.parts[name] = { base: new Float32Array(p.P), at, shown: true }; at += p.P.length; }
    this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.Float32BufferAttribute(all.P, 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.pos);
    this.geo.setAttribute('uv', new THREE.Float32BufferAttribute(all.U, 2));
    this.geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(all.P.length).fill(0.577), 3)); // unused (flatShading)
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.dirty = false;
  }
  set(name, m) {
    const p = this.parts[name], A = this.pos.array, B = p.base;
    if (!m) { if (p.shown) { p.shown = false; A.fill(0, p.at, p.at + B.length); this.dirty = true; } return; }
    p.shown = true; this.dirty = true;
    const e = m.elements;
    for (let i = 0, k = p.at; i < B.length; i += 3, k += 3) {
      const x = B[i], y = B[i + 1], z = B[i + 2];
      A[k] = e[0] * x + e[4] * y + e[8] * z + e[12]; A[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; A[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  }
  flush() { if (this.dirty) { this.dirty = false; this.pos.needsUpdate = true; } }
}
