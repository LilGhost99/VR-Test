// Things people wear or carry over their clothes (bags, scarf, lanyard, headphones, tool belt...) and small props.
// Everything worn on the torso is merged into ONE vertex-coloured mesh.
import * as THREE from 'three';
import { mat } from '../psx.js';

/** Merge parts into one mesh. part = [shape, colour, x, y, z, rx, ry, rz]; shape = [w, h, d] box or a geometry (disposed). */
export function propMesh(parts, opts = {}) {
  const P = [], C = [], col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const items = [];
  for (const part of parts) {
    const [shape, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] = part, a = P.length / 3;
    let g = Array.isArray(shape) ? new THREE.BoxGeometry(...shape) : shape;
    if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one));
    const p = g.attributes.position; col.set(color);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(col.r, col.g, col.b); }
    g.dispose(); if (part.item) { const l = items[items.length - 1]; if (l && l.kind === part.item && l.b === a) l.b = P.length / 3; else items.push({ kind: part.item, a, b: P.length / 3 }); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeVertexNormals();
  const me = new THREE.Mesh(g, mat({ vertexColors: true, ...opts })); if (items.length) me.userData.items = items; return me; // (which triangles are which thing: steal.js)
}
const dim = (hex, k) => { const c = new THREE.Color(hex).multiplyScalar(k); return c.getHex(); };

/** Two-sided ribbon through points with outward normals (straps, scarf ends, blood runs). */
export function band(points, width, thick = 0.004) {
  const pos = [], n = points.length, sec = points.map(([p, o], i) => {
    const a = points[Math.max(0, i - 1)][0], b = points[Math.min(n - 1, i + 1)][0];
    const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), out = new THREE.Vector3(...o).normalize(), s = new THREE.Vector3().crossVectors(t, out).normalize();
    const w = (Array.isArray(width) ? width[i] : width) / 2, at = (k, h) => [p[0] + s.x * w * k + out.x * h, p[1] + s.y * w * k + out.y * h, p[2] + s.z * w * k + out.z * h];
    return [at(-1, 0), at(-1, thick), at(1, thick), at(1, 0)];
  });
  const quad = (a, b, c, d) => pos.push(...a, ...c, ...b, ...b, ...c, ...d);
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < 4; s++) { const e = (s + 1) % 4; quad(sec[i][e], sec[i][s], sec[i + 1][e], sec[i + 1][s]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // make sure the outer face looks outward (first face normal vs the given normal)
  const A = new THREE.Vector3(...sec[0][1]), B = new THREE.Vector3(...sec[0][2]).sub(A), D = new THREE.Vector3(...sec[1][1]).sub(A);
  const i0 = 18, p = g.attributes.position, a = new THREE.Vector3().fromBufferAttribute(p, i0 / 3), b = new THREE.Vector3().fromBufferAttribute(p, i0 / 3 + 1).sub(a), c = new THREE.Vector3().fromBufferAttribute(p, i0 / 3 + 2).sub(a);
  void B; void D; if (b.cross(c).dot(new THREE.Vector3(...points[0][1])) < 0) for (let i = 0; i < p.count; i += 3) { const x = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...x); }
  return g;
}

/**
 * Parts for the items in `list` (strings, or { kind, color, ... }), in the torso's frame.
 * on(y, u, off) = a point on the clothes (u: 0.5 front, 0.25 the wearer's left, 0 / 1 back).
 */
export function wearParts(list, on) {
  const out = [];
  const nrm = (y, u) => { const a = on(y, u, 0), b = on(y, u, 0.05); return [b[0] - a[0], b[1] - a[1] + 1e-5, b[2] - a[2]]; };
  const path = (pts, off) => pts.map(([y, u, o = off]) => [on(y, u, o), nrm(y, u)]);
  for (const it of list) {
    const k = typeof it === 'string' ? it : it.kind, c = it.color, n0 = out.length;
    if (k === 'messenger') { // strap from the right shoulder to the left hip, both sides, bag on the hip
      const leather = c ?? 0x4a3426, strap = dim(leather, 0.7);
      out.push([band(path([[0.604, 0.70, 0.004], [0.59, 0.665, 0.005], [0.565, 0.63, 0.006], [0.48, 0.58], [0.38, 0.53], [0.27, 0.46], [0.16, 0.385], [0.06, 0.32]], 0.007), 0.032), strap]);
      out.push([band(path([[0.604, 0.68, 0.004], [0.59, 0.745, 0.006], [0.56, 0.80], [0.48, 0.87], [0.36, 0.95], [0.24, 1.03], [0.12, 1.11], [0.05, 1.17]], 0.008), 0.032), strap]);
      out.push([[0.085, 0.2, 0.27], leather, 0.205, 0.0, 0.03], [[0.092, 0.1, 0.276], dim(leather, 0.82), 0.207, 0.062, 0.03], [[0.012, 0.035, 0.03], 0x9a8a5e, 0.252, 0.015, 0.03]);
    } else if (k === 'backpack') {
      const cl = c ?? 0x3e4636;
      out.push([[0.27, 0.34, 0.12], cl, 0, 0.33, -0.175], [[0.23, 0.05, 0.1], dim(cl, 1.15), 0, 0.515, -0.165, 0.15], [[0.2, 0.15, 0.045], dim(cl, 0.82), 0, 0.25, -0.252], [[0.2, 0.012, 0.05], 0x8a8468, 0, 0.318, -0.252], [[0.06, 0.02, 0.02], dim(cl, 0.6), 0, 0.555, -0.13]);
      for (const s of [-1, 1]) out.push([band(path([[0.55, 0.5 + s * 0.42], [0.6, 0.5 + s * 0.3, 0.012], [0.585, 0.5 + s * 0.17, 0.01], [0.48, 0.5 + s * 0.115], [0.36, 0.5 + s * 0.14], [0.25, 0.5 + s * 0.22], [0.18, 0.5 + s * 0.36]], 0.007), [0.03, 0.04, 0.042, 0.042, 0.036, 0.022, 0.02]), dim(cl, 0.72)]);
    } else if (k === 'scarf') {
      const cl = c ?? 0x6a3c30;
      out.push([new THREE.TorusGeometry(0.092, 0.027, 6, 13).scale(1, 0.94, 1.1), cl, 0, 0.628, 0.002, Math.PI / 2 + 0.14], [new THREE.TorusGeometry(0.08, 0.024, 6, 12).scale(1, 0.94, 1.1), dim(cl, 0.82), 0, 0.664, -0.004, Math.PI / 2 + 0.05, 0.06], [new THREE.IcosahedronGeometry(0.032, 0), dim(cl, 1.1), ...on(0.6, 0.47, 0.022)]);
      out.push([band(path([[0.61, 0.47, 0.03], [0.55, 0.465, 0.014], [0.45, 0.462, 0.01], [0.33, 0.455, 0.01]], 0.01), [0.05, 0.062, 0.068, 0.07], 0.012), dim(cl, 0.95)], [band(path([[0.345, 0.4555, 0.0235], [0.33, 0.455, 0.0235]], 0.02), 0.071, 0.002), dim(cl, 1.4)]);
    } else if (k === 'lanyard') {
      const cl = c ?? 0x34405a;
      for (const s of [-1, 1]) out.push([band(path([[0.63, 0.5 + s * 0.2, 0.006], [0.57, 0.5 + s * 0.09], [0.47, 0.5 + s * 0.045], [0.37, 0.5]], 0.007), 0.011, 0.002), cl]);
      const p = on(0.33, 0.5, 0.012); out.push([[0.056, 0.076, 0.004], 0xc8c2ac, p[0], p[1], p[2], -0.06], [[0.024, 0.028, 0.006], 0x7a5a44, p[0] - 0.01, p[1] + 0.012, p[2], -0.06], [[0.04, 0.006, 0.006], 0x5a5648, p[0], p[1] - 0.018, p[2], -0.06]);
    } else if (k === 'headphones') {
      const cl = c ?? 0x2e2e2a, n = 7;
      for (let i = 0; i < n; i++) { const a = Math.PI * (0.62 + 0.76 * (i + 0.5) / n); out.push([[0.05, 0.014, 0.012], cl, Math.sin(a) * 0.106, 0.636, Math.cos(a) * 0.1 - 0.004, 0, a, 0]); }
      for (const s of [-1, 1]) out.push([new THREE.CylinderGeometry(0.03, 0.033, 0.026, 8), cl, s * 0.082, 0.612, 0.062, Math.PI / 2 - 0.5, 0, s * -0.4], [new THREE.CylinderGeometry(0.019, 0.019, 0.03, 8), 0x7a4a34, s * 0.083, 0.613, 0.064, Math.PI / 2 - 0.5, 0, s * -0.4]);
    } else if (k === 'stethoscope') {
      const cl = c ?? 0x2c2e2c;
      for (const s of [-1, 1]) out.push([band(path([[0.64, 0.5 + s * 0.36, 0.008], [0.632, 0.5 + s * 0.22, 0.008], [0.58, 0.5 + s * 0.11, 0.009], [0.48, 0.5 + s * 0.085], [s > 0 ? 0.3 : 0.36, 0.5 + s * 0.08]], 0.008), 0.013, 0.01), cl]);
      out.push([band(path([[0.64, 0.86, 0.008], [0.645, 1, 0.01], [0.64, 1.14, 0.008]], 0.008), 0.013, 0.01), cl]);
      const p = on(0.29, 0.58, 0.012), e = on(0.35, 0.42, 0.01); out.push([new THREE.CylinderGeometry(0.02, 0.022, 0.012, 8), 0x9a9a8c, p[0], p[1], p[2], Math.PI / 2 - 0.1], [[0.05, 0.008, 0.01], 0x9a9a8c, e[0], e[1], e[2], 0, 0, 0.5]);
    } else if (k === 'badge') {
      const p = on(it.y ?? 0.44, 0.41, 0.006), a = -(0.41 - 0.5) * Math.PI * 1.3; out.push([[0.058, 0.074, 0.006], 0xc8c2ac, ...p, 0, a], [[0.024, 0.026, 0.009], 0x7a5a44, p[0] - 0.012, p[1] + 0.012, p[2], 0, a], [[0.05, 0.01, 0.009], 0x4e6a5e, p[0], p[1] - 0.026, p[2], 0, a], [[0.012, 0.02, 0.01], 0x9a9a8c, p[0], p[1] + 0.044, p[2], 0, a]);
    } else if (k === 'pens') {
      const p = on(0.5, 0.4, 0.004); for (const [dx, cc] of [[0, 0x34405a], [0.016, 0x7a3a30]]) out.push([[0.007, 0.05, 0.007], cc, p[0] + dx, p[1], p[2] - dx * 0.5, -0.1]);
    } else if (k === 'toolbelt') {
      const cl = c ?? 0x5a3e26, n = 14, ring = []; for (let i = 0; i <= n; i++) ring.push([0.045, i / n]);
      out.push([band(path(ring, 0.008), 0.05, 0.008), cl], [[0.05, 0.042, 0.014], 0x9a917a, 0, 0.045, 0.116]);
      for (const [s, h] of [[-1, 0.13], [1, 0.16]]) out.push([[0.05, h, 0.13], dim(cl, 0.86), s * 0.182, -0.03, 0.03], [[0.056, 0.025, 0.136], dim(cl, 1.2), s * 0.182, 0.02 + (h - 0.13) / 2, 0.03]);
      out.push([[0.018, 0.16, 0.022], 0x8a6a3e, -0.19, 0.05, 0.065], [[0.022, 0.03, 0.09], 0x6a6a62, -0.19, 0.135, 0.075], [[0.014, 0.1, 0.014], 0x8a3a30, 0.19, 0.09, 0.05], [[0.014, 0.08, 0.02], 0x6a6a62, 0.19, 0.08, 0.0]);
    } else if (k === 'hipflask') { const p = on(0.05, 0.22, 0.02); out.push([[0.03, 0.1, 0.07], 0x8a8a7c, p[0], p[1] - 0.02, p[2]]); }
    else if (k === 'patch') out.push([band(path(it.pts, it.off ?? 0.004), it.w, 0.003), it.color]);
    if (k !== 'patch') for (let i = n0; i < out.length; i++) out[i].item = k;
  }
  return out;
}
