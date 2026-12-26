// Faceted low-poly humanoid (flat-shaded planes + pixel textures): lofted torso and limbs, angular hands,
// rolled sleeves, straight legs, loafers.
// Front of the body is +Z. Root sits on the floor (y = 0). See src/style/CONTRACT.md.
import * as THREE from 'three';
import { makeRng } from './psx.js';
import { buildHead, drawHumanFace } from './style/face.js';
import { makeClothing } from './style/clothes.js';
import { wearParts, propMesh } from './style/wear.js';
export { drawHumanFace };

// ---------------------------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------------------------

/**
 * Loft a tube through elliptical rings stacked along Y.
 * rings: [{ y, rx, rz, cx = 0, cz = 0 }] bottom -> top.
 * WRAP UVs: u = 0.5 at front (+Z), u = 0.25 at +X, u = 0/1 at the back. v = 0 bottom ring, 1 top ring.
 * opts: sides, capTop, capBottom, arc: [u0, u1] (partial wrap, e.g. an open jacket)
 */
function loft(rings, { sides = 8, capTop = false, capBottom = false, arc = null } = {}) {
  const pos = [], uv = [], idx = [];
  const u0 = arc ? arc[0] : 0, u1 = arc ? arc[1] : 1;
  const y0 = rings[0].y, y1 = rings[rings.length - 1].y;
  const cols = sides + 1;
  for (const r of rings) {
    const v = 0.004 + 0.992 * (r.y - y0) / (y1 - y0 || 1); // never exactly 0 / 1: the texture repeats
    for (let j = 0; j <= sides; j++) {
      const u = u0 + (u1 - u0) * (j / sides);
      const th = (u - 0.5) * Math.PI * 2;
      pos.push((r.cx || 0) - Math.sin(th) * r.rx, r.y, (r.cz || 0) + Math.cos(th) * r.rz);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const cap = (ri, up) => {
    const r = rings[ri];
    const ci = pos.length / 3;
    pos.push(r.cx || 0, r.y, r.cz || 0); uv.push(0.5, up ? 0.99 : 0.01);
    const base = ri * cols;
    for (let j = 0; j < sides; j++) {
      if (up) idx.push(ci, base + j + 1, base + j);
      else idx.push(ci, base + j, base + j + 1);
    }
  };
  if (capTop) cap(rings.length - 1, true);
  if (capBottom) cap(0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.userData.cols = cols; g.userData.rows = rings.length;
  return sew(g);
}
/** Normals, the same on both sides of the seam at the back (cloth is shaded softly). */
function sew(g) { g.computeVertexNormals(); const { cols, rows } = g.userData, N = g.attributes.normal; if (cols) for (let i = 0; i < rows; i++) { const a = i * cols, b = a + cols - 1, P = g.attributes.position; if (Math.abs(P.getX(a) - P.getX(b)) + Math.abs(P.getZ(a) - P.getZ(b)) > 1e-4) continue; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } return g; }

/** Merge geometries (each converted to non-indexed) into one. */
function merge(geos) {
  const P = [], N = [], U = [];
  for (let g of geos) {
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    U.push(...(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2)));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return out;
}

/** Remap Y so [center - len/2, center + len/2] -> [-0.5, 0.5]. Mesh then uses scale.y = len, position.y = center
 *  (same convention as the old box parts, which monster packs stretch). */
function unitY(g, center, len) { g.translate(0, -center, 0); sew(g); const N = g.attributes.normal; g.scale(1, 1 / len, 1); void N; return g; }

const GEO = new Map();
function cached(key, fn) { if (!GEO.has(key)) { const g = fn(); g.userData.shared = true; GEO.set(key, g); } return GEO.get(key); }

// ---- body parts (all built in the joint's local space) ----
// Style: clean faceted low-poly. 8-10 sides so flat shading still reads as crisp planes; shoulders that slope into
// the arms, a real waist, tapered limbs, hands with fingers. 'm' / 'f' builds share every joint position.

const TORSO = {
  m: [
    { y: 0.026, rx: 0.146, rz: 0.094, cz: 0.002 },
    { y: 0.04, rx: 0.159, rz: 0.106, cz: 0.002 }, // it falls a little over the belt
    { y: 0.075, rx: 0.154, rz: 0.101, cz: 0.003 },
    { y: 0.15, rx: 0.147, rz: 0.097, cz: 0.003 },
    { y: 0.29, rx: 0.163, rz: 0.102, cz: 0.004 },
    { y: 0.42, rx: 0.184, rz: 0.108, cz: 0.006 },  // chest
    { y: 0.50, rx: 0.199, rz: 0.104, cz: 0.001 },
    { y: 0.545, rx: 0.212, rz: 0.093, cz: -0.004 }, // shoulder line
    { y: 0.573, rx: 0.188, rz: 0.085, cz: -0.007 },
    { y: 0.602, rx: 0.126, rz: 0.077, cz: -0.008 }, // trapezius slope
    { y: 0.628, rx: 0.086, rz: 0.070, cz: -0.006 },
    { y: 0.652, rx: 0.066, rz: 0.062, cz: -0.004 },// base of the neck
  ],
  f: [
    { y: 0.026, rx: 0.142, rz: 0.093 },
    { y: 0.04, rx: 0.153, rz: 0.104 },
    { y: 0.075, rx: 0.142, rz: 0.095 },
    { y: 0.14, rx: 0.128, rz: 0.086, cz: 0.002 },  // waist
    { y: 0.27, rx: 0.142, rz: 0.095, cz: 0.005 },
    { y: 0.38, rx: 0.163, rz: 0.108, cz: 0.013 },  // bust
    { y: 0.47, rx: 0.181, rz: 0.100, cz: 0.004 },
    { y: 0.540, rx: 0.197, rz: 0.086, cz: -0.004 },
    { y: 0.568, rx: 0.172, rz: 0.079, cz: -0.007 },
    { y: 0.600, rx: 0.112, rz: 0.071, cz: -0.008 },
    { y: 0.627, rx: 0.079, rz: 0.065, cz: -0.006 },
    { y: 0.652, rx: 0.060, rz: 0.057, cz: -0.004 },
  ],
};
// hanging over the trousers instead of tucked in: from the waist down it stands off the body, with a hem (its first ring is the inside of it)
const LOW = { m: [{ y: -0.07, rx: 0.158, rz: 0.1, cz: 0 }, { y: -0.0699, rx: 0.182, rz: 0.126, cz: 0.006 }, { y: -0.03, rx: 0.178, rz: 0.121, cz: 0.004 }, { y: 0.04, rx: 0.168, rz: 0.11, cz: 0.002 }, { y: 0.15, rx: 0.16, rz: 0.104, cz: 0.003 }], f: [{ y: -0.07, rx: 0.155, rz: 0.098, cz: 0 }, { y: -0.0699, rx: 0.179, rz: 0.124, cz: 0.006 }, { y: -0.03, rx: 0.173, rz: 0.117, cz: 0.004 }, { y: 0.04, rx: 0.157, rz: 0.103 }, { y: 0.14, rx: 0.139, rz: 0.093, cz: 0.002 }] };
const LOOSE = { m: [...LOW.m, ...TORSO.m.slice(4)], f: [...LOW.f, ...TORSO.f.slice(4)] };
/** Outside of a jacket (and what straps and belts lie on when there is one). */
const COAT = Object.fromEntries(['m', 'f'].map((s) => [s, [...(s === 'm' ? [[-0.14, 0.203, 0.146], [-0.06, 0.197, 0.138], [0.03, 0.184, 0.124], [0.12, 0.175, 0.118], [0.2, 0.172, 0.115]] : [[-0.14, 0.202, 0.146], [-0.06, 0.193, 0.136], [0.03, 0.175, 0.119], [0.12, 0.158, 0.108], [0.18, 0.155, 0.106]]).map(([y, rx, rz]) => ({ y, rx, rz, cz: y < 0 ? 0.006 : 0.003 })), ...TORSO[s].slice(4).map((r) => { const k = r.y > 0.56 ? 0.011 : 0.015; return { ...r, rx: r.rx + k, rz: r.rz + k + 0.002 }; })]]));
const lerpRing = (R, y) => { // body section at height y (for things that lie on it)
  for (let i = 1; i < R.length; i++) if (y <= R[i].y) { const p = R[i - 1], q = R[i], k = (y - p.y) / (q.y - p.y); return { rx: p.rx + (q.rx - p.rx) * k, rz: p.rz + (q.rz - p.rz) * k, cz: (p.cz || 0) + ((q.cz || 0) - (p.cz || 0)) * k }; }
  return R[R.length - 1];
};
/** Send every UV of a piece to a small patch of the texture (u0, v0, du, dv), keeping its own layout. */
function toPatch(g, u, v, du, dv) { const A = g.attributes.uv; for (let i = 0; i < A.count; i++) A.setXY(i, u + A.getX(i) * du, v + A.getY(i) * dv); return g; }
/** Mesh from quads of [x, y, z] points (a b / c d) turned away from ref; uv patch per piece. */
function quads(list, [u, v, du, dv]) {
  const pos = [], uv = [], A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  for (const [a, b, c, d, ref] of list) {
    const T = [[a, 0, 1], [c, 0, 0], [b, 1, 1], [b, 1, 1], [c, 0, 0], [d, 1, 0]];
    for (let t = 0; t < 6; t += 3) {
      let tri = T.slice(t, t + 3);
      A.fromArray(tri[1][0]).sub(N.fromArray(tri[0][0])); B.fromArray(tri[2][0]).sub(N); const m = N.clone(); N.crossVectors(A, B);
      if (N.dot(m.sub(A.fromArray(ref))) < 0) tri = [tri[0], tri[2], tri[1]];
      for (const [p, x, y] of tri) { pos.push(...p); uv.push(u + x * du, v + y * dv); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}

/** Shirt collar: a band round the neck + two pointed wings folded down over the chest (open V). */
function shirtCollar(sex) {
  const k = sex === 'f' ? 0.92 : 1, L = [];
  const P = [[180, 0.654, 0.077], [135, 0.654, 0.079], [92, 0.65, 0.08], [55, 0.643, 0.08], [24, 0.628, 0.084]]; // top fold line (azimuth, y, radius)
  const E = [[180, 0.612, 0.092], [135, 0.612, 0.096], [92, 0.606, 0.1], [46, 0.590, 0.106], [27, 0.548, 0.121]]; // outer edge: the points hang at the front
  const pt = ([a, y, r], s) => [Math.sin(a * Math.PI / 180) * r * s * k, y, Math.cos(a * Math.PI / 180) * r * 0.96 - 0.004];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const a = pt(P[i], s), b = pt(P[i + 1], s), c = pt(E[i], s), d = pt(E[i + 1], s);
      L.push([a, b, c, d, [0, 0.5, 0]]);
      const inn = (p) => [p[0] * 0.86, p[1] - 0.026, p[2] * 0.86]; L.push([a, b, inn(a), inn(b), [a[0] * 3, a[1] + 0.02, a[2] * 3]]); // inside of the band
    }
    const a = pt(P[4], s), d = pt(E[4], s), e = pt(P[3], s); L.push([a, a, d, e, [0, 0.7, 0.4]]);
  }
  return quads(L, [0.56, 0.75, 0.04, 0.07]);
}
/** A sweatshirt hood lying down behind the neck. */
function hoodDown() {
  const N = 12, S = 6, ring = [];
  for (let i = 0; i <= N; i++) {
    const a = (-152 + 304 * i / N + 180) * Math.PI / 180, b = Math.abs(i / N - 0.5) * 2, r = 0.034 * (1 - b * b) + 0.014, row = [];
    const cx = Math.sin(a) * (0.088 + 0.012 * (1 - b)), cz = Math.cos(a) * (0.086 + 0.034 * (1 - b)) - 0.004, cy = 0.628 - 0.05 * b * b - 0.012 * (1 - b);
    for (let s = 0; s < S; s++) { const t = s / S * Math.PI * 2; row.push([cx + Math.sin(a) * Math.cos(t) * r, cy + Math.sin(t) * r * 0.95, cz + Math.cos(a) * Math.cos(t) * r]); }
    row.c = [cx, cy, cz]; ring.push(row);
  }
  const L = [];
  for (let i = 0; i < N; i++) for (let s = 0; s < S; s++) { const e = (s + 1) % S; L.push([ring[i][s], ring[i + 1][s], ring[i][e], ring[i + 1][e], ring[i].c]); }
  return quads(L, [0.02, 0.86, 0.06, 0.1]);
}
const torsoGeo = (sex, extra, out) => cached('torso' + sex + extra + out, () => {
  const t = loft((out ? LOOSE : TORSO)[sex], { sides: 16, capTop: true });
  return extra === 'collar' ? merge([t, shirtCollar(sex)]) : extra === 'hood' ? merge([t, hoodDown()]) : t;
});

const pelvisGeo = (sex) => cached('pelvis' + sex, () => loft(sex === 'f' ? [
  { y: -0.15, rx: 0.085, rz: 0.04, cz: -0.004 }, { y: -0.11, rx: 0.145, rz: 0.078, cz: -0.004 }, { y: -0.05, rx: 0.163, rz: 0.1, cz: -0.004 }, { y: 0.02, rx: 0.150, rz: 0.1 }, { y: 0.046, rx: 0.146, rz: 0.096 },
] : [
  { y: -0.15, rx: 0.085, rz: 0.04, cz: -0.004 }, { y: -0.11, rx: 0.145, rz: 0.078, cz: -0.004 }, { y: -0.05, rx: 0.163, rz: 0.1, cz: -0.004 }, { y: 0.02, rx: 0.153, rz: 0.101 }, { y: 0.046, rx: 0.151, rz: 0.098 },
], { sides: 14, capBottom: true }));

/** Bake a shade into the vertex colours: fn(x, y, z) -> k. */
function tinted(g, fn) {
  if (g.index) g = g.toNonIndexed();
  const P = g.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const k = fn(P.getX(i), P.getY(i), P.getZ(i), i); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const neckGeo = (sex) => cached('neck' + sex, () => {
  const k = sex === 'f' ? 0.86 : 1;
  return unitY(tinted(loft([
    { y: -0.01, rx: 0.066 * k, rz: 0.062 * k }, { y: 0.03, rx: 0.057 * k, rz: 0.056 * k }, { y: 0.08, rx: 0.053 * k, rz: 0.054 * k, cz: 0.002 }, { y: 0.13, rx: 0.052 * k, rz: 0.053 * k, cz: 0.006 },
  ], { sides: 8 }), (x, y, z) => (y > 0.07 ? 0.66 : y > 0.02 ? 0.86 : 0.94)), 0.04, 0.1); // the chin's shadow
});

/** kind: 'sleeve', 'coat' (thicker) or 'short' (a short sleeve standing off the arm, which goes on under it). */
const upperArmGeo = (sex, side, kind) => cached('uarm' + sex + side + kind, () => {
  const k = sex === 'f' ? 0.86 : 1, o = sex === 'f' ? -0.017 * side : -0.006 * side, t = kind === 'coat' ? 0.006 : 0, sh = kind === 'short';
  return unitY(loft([
    ...(sh ? [{ y: -0.31, rx: 0.039 * k, rz: 0.040 * k, cx: o * 0.4 }, { y: -0.23, rx: 0.042 * k, rz: 0.044 * k, cx: o * 0.6 }, { y: -0.166, rx: 0.045 * k, rz: 0.047 * k, cx: o * 0.8 }, { y: -0.1655, rx: 0.058 * k, rz: 0.060 * k, cx: o * 0.8 }]
      : [{ y: -0.31, rx: 0.045 * k + t, rz: 0.046 * k + t, cx: o * 0.4 }, { y: -0.21, rx: 0.048 * k + t, rz: 0.050 * k + t, cx: o * 0.6 }]),
    { y: -0.115, rx: 0.055 * k + t, rz: 0.057 * k + t, cx: o },
    { y: -0.065, rx: 0.056 * k + t, rz: 0.059 * k + t, cx: o - 0.001 * side },         // deltoid
    { y: -0.032, rx: 0.056 * k + t, rz: 0.058 * k + t, cx: o - 0.005 * side },
    { y: -0.008, rx: 0.052 * k + t, rz: 0.053 * k + t, cx: o - 0.014 * side },         // rounds over into the shoulder line: no gap between arm and shoulder
    { y: 0.007, rx: 0.042 * k + t, rz: 0.044 * k + t, cx: o - 0.027 * side },
    { y: 0.015 + t * 0.6, rx: 0.026 * k, rz: 0.030 * k, cx: o - 0.044 * side },
  ], { sides: 12, capTop: true }), -0.15, 0.3);
});

/** kind: 'bare' (tapers to the wrist), 'sleeve' (cloth, gathered at the cuff), 'rolled' (cuffs folded below the elbow). */
const foreArmGeo = (sex, kind) => cached('farm' + sex + kind, () => {
  const k = sex === 'f' ? 0.86 : 1;
  const coat = kind === 'coat', R = kind === 'sleeve' || coat ? [
    ...(coat ? [{ y: -0.286, rx: 0.028, rz: 0.027 }, { y: -0.2859, rx: 0.036, rz: 0.035 }, { y: -0.257, rx: 0.037, rz: 0.036 }, { y: -0.2569, rx: 0.044, rz: 0.043 }, { y: -0.17, rx: 0.043, rz: 0.041 }] : [{ y: -0.281, rx: 0.029, rz: 0.028 }, { y: -0.2809, rx: 0.038, rz: 0.037 }, { y: -0.236, rx: 0.039, rz: 0.038 }, { y: -0.226, rx: 0.045, rz: 0.043 }, { y: -0.17, rx: 0.043, rz: 0.041 }]), { y: -0.06, rx: 0.047, rz: 0.046 }, { y: 0.015, rx: 0.045, rz: 0.046 }, { y: 0.042, rx: 0.028, rz: 0.03 },
  ] : [
    { y: -0.29, rx: 0.027, rz: 0.024 }, { y: -0.23, rx: 0.030, rz: 0.026 }, { y: -0.13, rx: 0.040, rz: 0.037 }, { y: -0.06, rx: 0.043, rz: 0.041 },
    ...(kind === 'rolled' ? [{ y: -0.058, rx: 0.054, rz: 0.053 }, { y: -0.034, rx: 0.056, rz: 0.055 }, { y: -0.031, rx: 0.052, rz: 0.051 }, { y: -0.028, rx: 0.058, rz: 0.057 }, { y: 0.0, rx: 0.057, rz: 0.056 }, { y: 0.02, rx: 0.048, rz: 0.048 }, { y: 0.045, rx: 0.028, rz: 0.03 }]
      : [{ y: 0.015, rx: 0.042, rz: 0.044 }, { y: 0.042, rx: 0.026, rz: 0.028 }]),
  ];
  return unitY(loft(R.map((r) => ({ ...r, rx: r.rx * k + (coat ? 0.005 : 0), rz: r.rz * k + (coat ? 0.005 : 0) })), { sides: 12, capTop: true, capBottom: kind === 'sleeve' || coat }), -0.135, 0.27);
});

/** Tapered block along a line a -> b (hand parts): widths / depths at both ends; `up` = its depth axis. */
function bone(a, b, w0, w1, d0, d1, shade, up = [0, 0, 1]) {
  const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), P = g.attributes.position;
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), U = new THREE.Vector3(...up), X = new THREE.Vector3().crossVectors(D, U).normalize(), Z = new THREE.Vector3().crossVectors(X, D).normalize();
  for (let i = 0; i < P.count; i++) {
    const t = P.getY(i) + 0.5, x = P.getX(i) * (w0 + (w1 - w0) * t), z = P.getZ(i) * (d0 + (d1 - d0) * t);
    P.setXYZ(i, A.x + D.x * t + X.x * x + Z.x * z, A.y + D.y * t + X.y * x + Z.y * z, A.z + D.z * t + X.z * x + Z.z * z);
  }
  g.computeVertexNormals();
  return tinted(g, (x, y, z, i) => shade * (Math.floor(i / 6) === 0 || Math.floor(i / 6) === 1 ? 0.86 : 1)); // sides of the fingers a step darker: they read as separate
}
const mergeC = (geos) => { const out = merge(geos), c = []; for (const g of geos) c.push(...g.attributes.color.array); out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return out; };
const FINGER = [[0.0275, 0.050, 0.0166], [0.0092, 0.057, 0.0170], [-0.0092, 0.053, 0.0164], [-0.0270, 0.041, 0.0146]]; // index..little: x (toward the thumb), length, width
const palmParts = () => [bone([0, 0.03, 0], [0, -0.012, 0.001], 0.05, 0.072, 0.03, 0.034, 0.96), bone([0, -0.011, 0.001], [0, -0.05, 0.001], 0.072, 0.076, 0.034, 0.028, 1)];

/** Relaxed hand: palm (+Z side), four fingers in two bent segments with nails, a two-part thumb.
 *  Built with the palm facing +Z, thumb toward side * X; the arm turns it to face the thigh. */
const handGeo = (side) => cached('hand' + side, () => {
  const G = palmParts();
  FINGER.forEach(([x, len, w], i) => {
    x *= side; const y0 = -0.047 - (i === 1 ? 0.002 : i === 3 ? -0.004 : 0), a = 0.12 + i * 0.05, b = a + 0.42 + i * 0.05, l1 = len * 0.52, l2 = len * 0.52, sp = side * [0.05, 0.01, -0.03, -0.09][i];
    const k = [x + sp * l1, y0 - Math.cos(a) * l1, 0.002 + Math.sin(a) * l1], e = [k[0] + sp * l2 * 0.5, k[1] - Math.cos(b) * l2, k[2] + Math.sin(b) * l2];
    G.push(bone([x, y0, 0.002], k, w, w * 0.94, 0.02, 0.017, i % 2 ? 0.96 : 1.02), bone(k, e, w * 0.93, w * 0.66, 0.0168, 0.011, i % 2 ? 0.94 : 1));
    const n = [k[0] + (e[0] - k[0]) * 0.5, k[1] + (e[1] - k[1]) * 0.5 - 0.0012, k[2] + (e[2] - k[2]) * 0.5 - 0.0068], m = [e[0], e[1] - 0.0005, e[2] - 0.0052];
    G.push(bone(n, m, w * 0.52, w * 0.44, 0.0022, 0.0022, 1.22)); // nail
  });
  const t0 = [side * 0.027, 0.004, 0.008], t1 = [side * 0.051, -0.026, 0.02], t2 = [side * 0.054, -0.054, 0.027];
  G.push(bone(t0, t1, 0.026, 0.021, 0.024, 0.019, 1), bone(t1, t2, 0.0205, 0.013, 0.018, 0.011, 1.03));
  return mergeC(G);
});

/** Closed fist for holding things (same frame as handGeo; palm side = +Z): each finger rolls round the grip
 *  point, the thumb locks across them. */
const FIST_CENTER = new THREE.Vector3(0, -0.045, 0.03); // where a handle passes through (hand frame, unscaled)
const fistGeo = (side) => cached('fist' + side, () => {
  const G = palmParts();
  FINGER.forEach(([x, , w], i) => {
    x *= side; const o = [0, 0.002, 0.001, -0.004][i], k = i % 2 ? 0.96 : 1.02;
    const p = [[x, -0.05, 0.004], [x, -0.069 - o, 0.034], [x, -0.053 - o, 0.058 + o], [x, -0.03, 0.054]];
    G.push(bone(p[0], p[1], w, w, 0.019, 0.019, k, [0, 1, 0.3]), bone(p[1], p[2], w, w * 0.96, 0.019, 0.017, k * 1.02, [0, 1, 0]), bone(p[2], p[3], w * 0.95, w * 0.8, 0.017, 0.013, k * 0.94));
  });
  G.push(bone([side * 0.03, 0.004, 0.008], [side * 0.043, -0.012, 0.042], 0.024, 0.021, 0.023, 0.02, 1), bone([side * 0.043, -0.012, 0.042], [side * 0.01, -0.03, 0.07], 0.02, 0.015, 0.018, 0.013, 1.03));
  return mergeC(G);
});

/** Closes an empty hand (arm: h.armL / h.armR) round an edge, or opens it again. Hands of another make are left alone. */
export function closeHand(arm, side, on) { const H = arm.hand; if (arm.gripping) return; if (on && H.geometry === handGeo(side)) H.geometry = fistGeo(side); else if (!on && H.geometry === fistGeo(side)) H.geometry = handGeo(side); }
export const FIST = FIST_CENTER;

/** A leg is one texture, the thigh on its upper half and the shin on the lower one. */
const halfV = (v0, g) => { const A = g.attributes.uv; for (let i = 0; i < A.count; i++) A.setY(i, v0 + A.getY(i) * 0.5); return g; };
/** Legs. kind: 'slacks' (straight trousers), 'jeans' (wider, breaking over the shoe), 'slim' (tapered), 'bare' (under a skirt). */
const thighGeo = (kind, side) => cached('thigh' + kind + side, () => {
  const w = { jeans: 0.007, bare: -0.012, slim: -0.007 }[kind] || 0;
  return unitY(halfV(0.5, loft([
    { y: -0.46, rx: 0.061 + w, rz: 0.064 + w, cz: 0.002 },
    { y: -0.40, rx: 0.062 + w, rz: 0.066 + w, cz: 0.004 }, // knee
    { y: -0.24, rx: 0.071 + w, rz: 0.076 + w, cz: 0.002 },
    { y: -0.10, rx: 0.080 + w * 0.6, rz: 0.090 + w * 0.6, cz: -0.002, cx: -0.009 * side },
    { y: -0.03, rx: 0.077, rz: 0.09, cz: -0.004, cx: -0.02 * side },
    { y: 0.022, rx: 0.052, rz: 0.072, cz: -0.004, cx: -0.035 * side }, // (well inside the belt)
  ], { sides: 12 })), -0.225, 0.45);
});

const shinGeo = (kind) => cached('shin' + kind, () => {
  const j = kind === 'jeans' ? 0.008 : 0;
  const g = loft(kind === 'bare' ? [
    { y: -0.44, rx: 0.031, rz: 0.034 }, { y: -0.33, rx: 0.034, rz: 0.038, cz: -0.003 }, { y: -0.17, rx: 0.047, rz: 0.054, cz: -0.010 }, { y: -0.08, rx: 0.049, rz: 0.054, cz: -0.006 }, { y: 0.02, rx: 0.05, rz: 0.053 },
  ] : kind === 'slim' ? [
    { y: -0.43, rx: 0.044, rz: 0.049, cz: 0.0 }, { y: -0.40, rx: 0.045, rz: 0.050 }, { y: -0.20, rx: 0.053, rz: 0.060, cz: -0.007 }, { y: 0.02, rx: 0.054, rz: 0.058, cz: 0.002 },
  ] : [ // straight trouser leg, the hem breaking over the shoe
    { y: -0.448, rx: 0.064 + j, rz: 0.073 + j, cz: 0.010 }, { y: -0.415, rx: 0.062 + j, rz: 0.068 + j, cz: 0.004 }, { y: -0.36, rx: 0.059 + j, rz: 0.064 + j, cz: 0.0 }, { y: -0.18, rx: 0.061 + j * 0.8, rz: 0.066 + j * 0.8, cz: -0.004 }, { y: 0.02, rx: 0.064 + j, rz: 0.068 + j, cz: 0.002 },
  ], { sides: 12, capBottom: kind !== 'bare' }); return unitY(kind === 'bare' ? g : halfV(0, g), -0.22, 0.44);
});

/** Shoes. Texture = SHOE atlas in clothes.js: side view on top (u heel -> toe), sole strip, then the view from above.
 *  Local origin = old foot centre; soles rest at y = -0.036. Sections: [z, half width, height of the upper]. */
const SHOES = {
  dress: { up: [[-0.1, 0.024, 0.02], [-0.07, 0.036, 0.036], [-0.02, 0.038, 0.038], [0.03, 0.041, 0.024], [0.08, 0.041, 0.006], [0.125, 0.030, -0.004], [0.155, 0.014, -0.012]], sole: 0.009, heel: 0.012, rim: 0.004 },
  sneaker: { up: [[-0.1, 0.029, 0.026], [-0.07, 0.039, 0.044], [-0.02, 0.040, 0.046], [0.025, 0.043, 0.032], [0.075, 0.046, 0.012], [0.125, 0.039, 0.003], [0.152, 0.022, -0.008]], sole: 0.019, heel: 0, rim: 0.005 },
  boot: { up: [[-0.1, 0.031, 0.03], [-0.07, 0.041, 0.05], [-0.02, 0.043, 0.052], [0.025, 0.045, 0.036], [0.075, 0.048, 0.018], [0.125, 0.043, 0.011], [0.156, 0.026, -0.002]], sole: 0.014, heel: 0.009, rim: 0.006 },
  strap: { up: [[-0.094, 0.024, 0.016], [-0.066, 0.033, 0.024], [-0.02, 0.034, 0.018], [0.03, 0.037, 0.01], [0.08, 0.037, -0.001], [0.12, 0.029, -0.007], [0.146, 0.014, -0.014]], sole: 0.008, heel: 0.01, rim: 0.003 },
};
const shoeGeo = (style) => cached('shoe' + style, () => {
  const S = SHOES[style] || SHOES.dress, y1 = -0.036 + S.sole + S.heel, pos = [], uv = [], z0 = -0.108, zl = 0.27, Zs = S.up.map((s) => s[0]);
  const U = (z) => clamp01((z - z0) / zl), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), C = new THREE.Vector3();
  const tri = (p, q, r, tp, tq, tr) => { // outward from the middle of the shoe
    A.fromArray(p); B.fromArray(q).sub(A); C.fromArray(r).sub(A); N.crossVectors(B, C);
    const c = [(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3 + 0.012, (p[2] + q[2] + r[2]) / 3 * 0.6 - 0.01]; if (N.x * c[0] + N.y * c[1] + N.z * (c[2] - 0.0) < 0) { [q, r] = [r, q]; [tq, tr] = [tr, tq]; }
    pos.push(...p, ...q, ...r); uv.push(...tp, ...tq, ...tr);
  };
  const quad = (a, b, c, d, ta, tb, tc, td) => { tri(a, c, b, ta, tc, tb); tri(b, c, d, tb, tc, td); };
  const side = (z, k) => [U(z), 0.585 + 0.41 * k], topv = (z, k) => [U(z), 0.005 + 0.4 * k], strip = (z, k) => [U(z), 0.42 + 0.155 * k];
  const n = S.up.length;
  for (const s of [-1, 1]) for (let i = 0; i < n - 1; i++) {
    const [za, wa, ha] = S.up[i], [zb, wb, hb] = S.up[i + 1], sa = i === 0 ? za - S.rim - 0.003 : za, sb = i === n - 2 ? zb + S.rim + 0.004 : zb, sh = (h) => y1 + (h - y1) * 0.62;
    // side wall, bevel, top
    quad([s * wa, y1, za], [s * wb, y1, zb], [s * wa * 0.95, sh(ha), za], [s * wb * 0.95, sh(hb), zb], side(za, 0), side(zb, 0), side(za, 0.62), side(zb, 0.62));
    quad([s * wa * 0.95, sh(ha), za], [s * wb * 0.95, sh(hb), zb], [s * wa * 0.56, ha, za], [s * wb * 0.56, hb, zb], side(za, 0.62), side(zb, 0.62), side(za, 1), side(zb, 1));
    quad([s * wa * 0.56, ha, za], [s * wb * 0.56, hb, zb], [0, ha + 0.002, za], [0, hb + 0.002, zb], topv(za, 0.5 + s * 0.42), topv(zb, 0.5 + s * 0.42), topv(za, 0.5), topv(zb, 0.5));
    // sole: a rim round the upper, its edge, and the underside; a separate heel block on dress shoes
    const ra = wa + S.rim, rb = wb + S.rim, y0 = y1 - S.sole;
    quad([s * wa, y1, za], [s * wb, y1, zb], [s * ra, y1 - 0.001, sa], [s * rb, y1 - 0.001, sb], strip(za, 1), strip(zb, 1), strip(za, 0.8), strip(zb, 0.8));
    quad([s * ra, y1 - 0.001, sa], [s * rb, y1 - 0.001, sb], [s * ra, y0, sa], [s * rb, y0, sb], strip(za, 0.8), strip(zb, 0.8), strip(za, 0), strip(zb, 0));
    quad([s * ra, y0, sa], [s * rb, y0, sb], [0, y0, sa], [0, y0, sb], strip(za, 0), strip(zb, 0), strip(za, 0.1), strip(zb, 0.1));
  }
  for (const [i, e] of [[0, -1], [n - 1, 1]]) { // heel and toe caps
    const [z, w, h] = S.up[i], zz = z, zr = z + e * (S.rim + (e < 0 ? 0.003 : 0.004)), u = e < 0 ? 0.01 : 0.99;
    quad([-w, y1, z], [w, y1, z], [-w * 0.56, h, zz], [w * 0.56, h, zz], [u, 0.6], [u, 0.6], [u, 0.99], [u, 0.99]);
    quad([-w, y1, z], [w, y1, z], [-w - S.rim, y1 - 0.001, zr], [w + S.rim, y1 - 0.001, zr], [u, 0.57], [u, 0.57], [u, 0.55], [u, 0.55]);
    quad([-w - S.rim, y1, zr], [w + S.rim, y1, zr], [-w - S.rim, y1 - S.sole, zr], [w + S.rim, y1 - S.sole, zr], [u, 0.55], [u, 0.55], [u, 0.43], [u, 0.43]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  if (!S.heel) return g;
  const heel = new THREE.BoxGeometry(0.072, S.heel, 0.058); heel.translate(0, -0.036 + S.heel / 2, -0.072); toPatch(heel, 0.02, 0.43, 0.1, 0.02);
  return merge([g, heel]);
});
const clamp01 = (v) => Math.max(0.005, Math.min(0.995, v));

/** Pleats: every other edge stands out, more so towards the hem. */
const skirtGeo = () => cached('skirt', () => {
  const g = loft([{ y: -0.44, rx: 0.222, rz: 0.168, cz: 0.01 }, { y: -0.34, rx: 0.212, rz: 0.16, cz: 0.005 }, { y: -0.25, rx: 0.200, rz: 0.150 }, { y: -0.08, rx: 0.172, rz: 0.118 }, { y: 0.0, rx: 0.164, rz: 0.114 }, { y: 0.03, rx: 0.162, rz: 0.113 }, { y: 0.056, rx: 0.159, rz: 0.111 }, { y: 0.0561, rx: 0.14, rz: 0.092 }], { sides: 48 }), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), j = i % 49, k = Math.max(0, Math.min(1, (0.0 - y) / 0.4)), f = 1 + [0.045, 0.02, -0.035, -0.01][j % 4] * k; P.setX(i, P.getX(i) * f); P.setZ(i, P.getZ(i) * f); } return sew(g);
});

/**
 * A jacket in one mesh: a shell round the back whose two edges follow its cut (CUT), then lapels or a collar. Texture: rows 0-40 of 48 are the jacket from
 * y 0.632 down, the last 8 plain cloth for lapels and collar. how far each side is open (in turns from the middle of the front) at each height.
 */
const CUT = {
  blazer: { open: [[-0.13, 0.05], [-0.09, 0.03], [-0.04, 0.016], [0.06, -0.003], [0.2, -0.003], [0.26, 0.016], [0.34, 0.044], [0.42, 0.07], [0.48, 0.086], [0.53, 0.098], [0.575, 0.108], [0.605, 0.125], [0.632, 0.15]], lapel: 0.2 },
  leather: { open: [[-0.02, 0.03], [0.03, 0.03], [0.12, 0.034], [0.24, 0.04], [0.34, 0.048], [0.42, 0.06], [0.48, 0.074], [0.53, 0.09], [0.575, 0.108], [0.605, 0.125], [0.632, 0.15]], lapel: 0.3 },
  denim: { open: [[-0.02, 0.036], [0.03, 0.036], [0.12, 0.04], [0.24, 0.044], [0.34, 0.05], [0.42, 0.06], [0.48, 0.072], [0.53, 0.09], [0.575, 0.108], [0.605, 0.125], [0.632, 0.15]] },
  work: { open: [[-0.09, 0.03], [-0.03, 0.022], [0.06, 0.012], [0.16, 0.008], [0.26, 0.012], [0.36, 0.028], [0.44, 0.05], [0.49, 0.068], [0.53, 0.086], [0.575, 0.108], [0.605, 0.125], [0.632, 0.15]] },
  knit: { open: [[-0.07, 0.02], [-0.03, 0.008], [0.05, -0.003], [0.29, -0.003], [0.36, 0.022], [0.43, 0.045], [0.49, 0.066], [0.53, 0.084], [0.575, 0.108], [0.605, 0.128], [0.632, 0.15]], band: 0.018 },
  hivis: { open: [[-0.04, 0.012], [0.02, 0.004], [0.3, 0.004], [0.38, 0.018], [0.45, 0.036], [0.5, 0.055], [0.54, 0.075], [0.575, 0.1], [0.605, 0.128], [0.632, 0.15]], band: 0.008, bare: true },
  waistcoat: { open: [[-0.035, 0.034], [0.0, 0.014], [0.03, -0.003], [0.29, -0.003], [0.36, 0.028], [0.43, 0.054], [0.49, 0.074], [0.53, 0.09], [0.575, 0.11], [0.605, 0.13], [0.632, 0.155]], band: 0.012, bare: true },
};
const jacketGeo = (sex, kind) => cached('jacket' + sex + kind, () => {
  const K = CUT[kind] || CUT.blazer, base = COAT[sex], tight = kind === 'waistcoat' ? 0.007 : 0, sides = 20, L = [], up = K.open.filter((o) => o[0] >= 0.3).length; void up;
  const at = (y, u, off = 0) => { const r = lerpRing(base, y), th = (u - 0.5) * Math.PI * 2; return [-Math.sin(th) * (r.rx + off - tight), y, (r.cz || 0) + Math.cos(th) * (r.rz + off - tight)]; };
  const rows = [[K.open[0][0], K.open[0][1], -0.014], ...K.open.map(([y, o]) => [y, o, 0])], pos = [], uv = [], idx = [], V = (y) => 1 - Math.min(40, (0.632 - y) * 51.1) / 48;
  rows.forEach(([y, o, off]) => { for (let j = 0; j <= sides; j++) { const u = 0.5 + o + (1 - 2 * o) * j / sides; pos.push(...at(y, u, off)); uv.push(u, V(y)); } });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + 1, c = a + sides + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const O = (y) => { const Y = K.open; let i = 1; while (i < Y.length - 1 && y > Y[i][0]) i++; const k = (y - Y[i - 1][0]) / (Y[i][0] - Y[i - 1][0]); return Y[i - 1][1] + (Y[i][1] - Y[i - 1][1]) * k; };
  for (const s of [-1, 1]) {
    const e = (y, w, off) => at(y, 0.5 + s * (O(y) + w), off), ref = [0, 0.35, -0.2], y0 = K.lapel;
    const R = K.band ? K.open.filter(([y]) => y > (K.bare ? 0.25 : -0.09)).map(([y]) => [y, K.band]) : y0 ? [[y0, 0.002], [y0 + 0.1, 0.028], [0.4, 0.05], [0.475, 0.074], [0.49, 0.05], [0.56, 0.058], [0.605, 0.05]] : [[0.5, 0.004], [0.512, 0.06], [0.56, 0.085], [0.605, 0.07]];
    for (let i = 0; i < R.length - 1; i++) { const [a, wa] = R[i], [b, wb] = R[i + 1], h = K.band ? 0.004 : 0.008; L.push([e(b, -0.004, h), e(b, wb, h - 0.001), e(a, -0.004, h - 0.001), e(a, wa, h - 0.001), ref]); }
  }
  if (!K.bare && kind !== 'knit') { const C = [], N = 14; // collar standing round the back of the neck, folded over
    for (let i = 0; i <= N; i++) { const u = 0.63 + 0.74 * i / N, th = (u - 0.5) * Math.PI * 2, f = Math.max(0, Math.cos(th)), p = (r, y) => [-Math.sin(th) * r * 1.04, y - 0.03 * f, Math.cos(th) * r * 0.98 - 0.006]; C.push([p(0.078, 0.61), p(0.083, 0.662), p(0.108, 0.604)]); }
    for (let i = 0; i < N; i++) { L.push([C[i][1], C[i + 1][1], C[i][2], C[i + 1][2], [0, 0.5, 0]]); L.push([C[i][1], C[i + 1][1], C[i][0], C[i + 1][0], [C[i][1][0] * 3, 0.63, C[i][1][2] * 3]]); } }
  return merge([g, quads(L, [0.03, 0.02, 0.95, 0.1])]);
});

function part(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

/** Mesh using a unitY() geometry: scale.y = len, position.y = center. */
function sized(geo, material, center, len) {
  const m = new THREE.Mesh(geo, material);
  m.scale.y = len; m.position.y = center;
  return m;
}

// ---------------------------------------------------------------------------------------------

/**
 * makeHumanoid(opts) -> h   (opts documented in CONTRACT.md / kit.outfit)
 */
export function makeHumanoid(opts = {}) {
  const M = makeClothing(opts);
  const top = M.shirt;
  const sex = (opts.female ?? ['bob', 'long', 'ponytail', 'wavy', 'bun', 'braids'].includes(opts.hairStyle)) ? 'f' : 'm';
  const baggy = opts.pantsStyle === 'baggy';
  const legKind = M.skirt ? 'bare' : baggy ? 'jeans' : opts.pantsStyle === 'scrubs' ? 'slacks' : sex === 'f' ? 'slim' : (opts.pantsStyle === 'jeans' || opts.denim) ? 'jeans' : 'slacks';

  const root = new THREE.Group();
  root.name = 'humanoid';
  const body = new THREE.Group();
  const hs = opts.height ?? 1, ws = opts.width ?? 1;
  body.scale.set(ws, hs, ws);
  root.add(body);

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(part(pelvisGeo(sex), M.hipsPants || M.pants));

  const torso = new THREE.Group(); hips.add(torso);
  const collared = opts.top === 'dress-shirt' || opts.top === 'polo' || opts.collar === true || (!opts.top && opts.shirt != null && !M.jacket);
  const extra = collared ? 'collar' : opts.top === 'hoodie' && opts.hairStyle !== 'hood' ? 'hood' : '';
  torso.add(part(torsoGeo(sex, extra, M.out), top));
  if (M.jacket) {
    M.jacket.side = THREE.DoubleSide;
    torso.add(part(jacketGeo(sex, M.jacketKind === 'plain' ? 'blazer' : M.jacketKind || 'blazer'), M.jacket));
  }

  // things worn over the clothes: one mesh (opts.wear: see style/wear.js)
  const over = (T, pad) => (y, u, off = 0) => { const r = lerpRing(T, Math.max(0.03, y)), th = (u - 0.5) * Math.PI * 2; return [-Math.sin(th) * (r.rx + pad + off), y, (r.cz || 0) + Math.cos(th) * (r.rz + pad + off)]; };
  const cloth = (M.out ? LOOSE : TORSO)[sex], on = over(M.jacket ? COAT[sex] : cloth, M.jacket ? 0.002 : 0), parts = opts.wear && opts.wear.length ? wearParts(opts.wear, on) : [];
  if (M.tie != null) { // the tie: knot, blade, two stripes in a lighter thread
    const d = M.looseTie ? -0.05 : 0, lt = new THREE.Color(M.tie).multiplyScalar(1.7).getHex(), dk = new THREE.Color(M.tie).multiplyScalar(0.72).getHex(), L = (pts, w, color, off) => ({ kind: 'patch', pts, w, color, off });
    const W = (y) => 0.022 + 0.026 * Math.min(1, (0.575 + d - y) / 0.36); parts.push(...wearParts([L([[0.57 + d, 0.5], [0.47, 0.5], [0.38, 0.5], [0.28, 0.5], [0.19, 0.5], [0.145, 0.5], [0.112, 0.5]], [0.022, W(0.47), W(0.38), W(0.28), 0.048, 0.05, 0.004], M.tie, 0.004), L([[0.603 + d, 0.5], [0.585 + d, 0.5], [0.563 + d, 0.5]], [0.036, 0.034, 0.022], dk, 0.009), ...[0.44, 0.33, 0.22].map((y) => L([[y + 0.011, 0.5], [y, 0.5]], W(y) - 0.003, lt, 0.0078))], over(cloth, 0)));
  }
  if (M.cord != null) for (const s of [-1, 1]) parts.push(...wearParts([{ kind: 'patch', pts: [[0.592, 0.5 + s * 0.055], [0.54, 0.5 + s * 0.046], [0.47, 0.5 + s * 0.042], [s > 0 ? 0.42 : 0.4, 0.5 + s * 0.044]], w: 0.009, color: M.cord, off: 0.004 }], over(cloth, 0)));
  let wear = null; if (parts.length) { wear = propMesh(parts); torso.add(wear); }

  const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
  neck.add(sized(neckGeo(sex), M.skinV, 0.04, 0.1)); // must stay the first child (monsters stretch it)

  const head = new THREE.Group(); head.position.y = 0.09; neck.add(head);
  const headShape = new THREE.Group(); headShape.scale.setScalar(1.1); headShape.position.y = -0.01; head.add(headShape);
  const { skull, face, hair, swing } = buildHead(headShape, M, opts);

  function makeArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(0.235 * side, 0.56, 0); torso.add(shoulder);
    const upper = sized(upperArmGeo(sex, side, M.upperArmKind), M.upperArm || top, -0.15, 0.3); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; shoulder.add(elbow);
    const fore = sized(foreArmGeo(sex, M.foreArmKind), (side > 0 && M.foreArmR) || M.foreArm || top, -0.135, 0.27); elbow.add(fore);
    const hand = part(handGeo(side), M.hands, 0, -0.30, 0);
    hand.scale.setScalar(sex === 'f' ? 1.04 : 1.16);
    hand.rotation.y = -side * 1.35;   // palm toward the thigh, thumb forward
    elbow.add(hand);
    shoulder.rotation.z = 0.07 * side;
    elbow.rotation.x = -0.08;
    return { shoulder, upper, elbow, fore, hand };
  }
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(0.095 * side, -0.02, 0); hips.add(hip);
    const thigh = sized(thighGeo(legKind, side), M.pants, -0.225, 0.45); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const shin = sized(shinGeo(legKind), M.shin || M.pants, -0.22, 0.44); knee.add(shin);
    const foot = part(shoeGeo(M.shoeStyle), M.shoes, 0, -0.455, 0.04); knee.add(foot);
    return { hip, thigh, knee, shin, foot };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  const legL = makeLeg(-1), legR = makeLeg(1);

  let skirt = null;
  if (M.skirt) {
    M.skirt.side = THREE.DoubleSide;
    skirt = part(skirtGeo(), M.skirt); hips.add(skirt);
    legL.thigh.visible = legR.thigh.visible = false;
  }

  return {
    root, body, hips, torso, neck, head, skull, face, hair, swing, armL, armR, legL, legR, mats: M, sex, wear, onTorso: on,
    height: 1.72 * hs, skirt, seed: opts.seed || seedOf(opts),
    /**
     * Put a prop in a hand ('L'|'R'). The hand closes into a fist and the prop hangs from a grip point at
     * the centre of that fist, turned with the hand (so a briefcase handle runs front-to-back through it).
     * Author props with their handle at the origin. opts.align = 'arm' keeps the forearm's frame instead;
     * opts.grip = 'palm' rests a flat object on an open, upturned palm (a phone being looked at).
     */
    holdInHand(side, obj, opts = {}) {
      obj.userData.hold = { side, opts };
      const arm = side === 'L' ? armL : armR, sn = side === 'L' ? -1 : 1;
      if (opts.grip === 'palm') {
        // flat object resting on an open palm turned up (phone, note): no fist, the hand faces the forearm's
        // +Z (up when the forearm is raised). Author the object lying flat in X/Y with its top face toward +Z.
        arm.hand.rotation.y = 0;
        if (!arm.gripPalm) {
          const a = new THREE.Group();
          a.position.copy(arm.hand.position).add(new THREE.Vector3(0, -0.035, 0.02).multiplyScalar(arm.hand.scale.x));
          arm.elbow.add(a); arm.gripPalm = a;
        }
        arm.gripPalm.add(obj);
        return obj;
      }
      if (!arm.gripping) { arm.hand.geometry = fistGeo(sn); arm.gripping = true; }
      const key = opts.align === 'arm' ? 'gripArm' : 'grip';
      if (!arm[key]) {
        const a = new THREE.Group();
        const c = FIST_CENTER.clone().multiplyScalar(arm.hand.scale.x);
        if (key === 'grip') { c.applyAxisAngle(new THREE.Vector3(0, 1, 0), arm.hand.rotation.y); a.rotation.y = arm.hand.rotation.y; }
        a.position.copy(arm.hand.position).add(c);
        arm.elbow.add(a); arm[key] = a;
      }
      arm[key].add(obj);
      return obj;
    },
    /** The hand is empty again: open, hanging the usual way (whatever was in it has to be out of it already). */
    emptyHand(side) {
      const arm = side === 'L' ? armL : armR, sn = side === 'L' ? -1 : 1;
      for (const k of ['grip', 'gripArm', 'gripPalm']) if (arm[k]) { arm[k].removeFromParent(); arm[k] = null; }
      arm.hand.geometry = handGeo(sn); arm.gripping = false; arm.hand.rotation.y = -sn * 1.35;
    },
    /** Things somebody took from this person: { hat: true, ... } (steal.js). */
    lost: {},
  };
}

/** Loose hair hangs: it stays behind when the head nods and swings a little with each step. */
function swayHair(h, x, z) {
  const s = h.swing; if (!s) return;
  const pitch = h.head.rotation.x + h.torso.rotation.x, back = Math.max(-0.25, Math.min(0.5, -pitch * 0.75));
  s.rotation.x += (back + x - s.rotation.x) * 0.18;
  s.rotation.z += (z - h.head.rotation.z * 0.8 - s.rotation.z) * 0.18;
}

// ---------------------------------------------------------------------------------------------- moving
// A step is planted: the foot stays on the floor while the body goes over it (two-bone legs), the heel lands first and leaves last, the weight goes
// from one leg to the other, the shoulders answer the hips and the head stays level. Everybody has a way of their own of doing it (h.way, from the seed).
const seedOf = (o) => { let n = 7; for (const c of JSON.stringify([o.height, o.width, o.skin, o.shirt, o.pants, o.hair, o.hairStyle, o.shoes, o.jacket, o.top]) || '') n = (n * 31 + c.charCodeAt(0)) >>> 0; return n || 1; }; // (nobody passes a seed: what they wear gives one)
const L1 = 0.45, L2 = 0.455, ANKLE = 0.038, TOE = 0.15, STAND = 0.62; // thigh, shin, ankle over the floor, from the ankle to the ball of the foot, share of the cycle on the floor
const clamp1 = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (k) => k * k * (3 - 2 * k), TAU = Math.PI * 2;
const wayOf = (h) => {
  if (h.way) return h.way; const r = makeRng(((h.seed || 1) * 7919 + 13) >>> 0); r(); r(); const q = (a, b) => a + (b - a) * r();
  return (h.way = { sway: q(0.45, 0.9) * (h.sex === 'f' ? 1.2 : 1), arm: q(0.75, 1.15), side: q(-0.05, 0.05), stride: q(0.92, 1.06), lean: q(0, 0.045), bounce: q(0.7, 1.2), toe: q(0.03, 0.11), nod: q(0.4, 1), t: q(0, 50), slow: q(0.8, 1.25), lazy: r() < 0.5 ? -1 : 1 });
};
/** Foot of one leg at u (0..1 of its own cycle; 0: the heel lands). out: z, y (ankle), p (pitch, toes down +). */
function footAt(u, A, lift, out) {
  if (u < STAND) {
    const k = u / STAND; let z = A * (1 - 2 * k), y = 0, p = 0;
    if (k < 0.16) { p = -0.3 * (1 - k / 0.16) * Math.min(1, A * 4); y = -p * 0.08; } else if (k > 0.62) { p = 0.62 * sm((k - 0.62) / 0.38) * Math.min(1, A * 3.6); y = TOE * Math.sin(p); z += TOE * (1 - Math.cos(p)); }
    out.z = z; out.y = y; out.p = p; return out;
  }
  const w = (u - STAND) / (1 - STAND), p1 = 0.62 * Math.min(1, A * 3.6), p2 = -0.3 * Math.min(1, A * 4), e = sm(w);
  out.z = (-A + TOE * (1 - Math.cos(p1))) * (1 - e) + A * e; out.y = TOE * Math.sin(p1) * (1 - e) + -p2 * 0.08 * e + lift * Math.sin(Math.PI * Math.min(1, w * 1.15)) * (w < 0.87 ? 1 : 1); out.p = p1 + (p2 - p1) * sm(Math.min(1, w * 1.25)) + (w < 0.4 ? 0.25 * Math.sin(w / 0.4 * Math.PI) * Math.min(1, A * 3) : 0); if (w * 1.15 > 1) out.y = Math.max(-p2 * 0.08 * e, out.y); return out;
}
/** Bends a leg so that its ankle is at (z, y) under hips that are at height hy, rolled by roll and moved sideways by dx. */
function plantLeg(leg, side, z, y, pitch, hy, roll, dx, toe) {
  const jx = 0.095 * side * Math.cos(roll) + 0.02 * Math.sin(roll) + dx, jy = hy - 0.02 * Math.cos(roll) + 0.095 * side * Math.sin(roll), dy = jy - (y + ANKLE), d = clamp1(Math.hypot(z, dy), 0.32, L1 + L2 - 0.0008);
  const flex = Math.PI - Math.acos(clamp1((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)), off = Math.acos(clamp1((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), a = Math.atan2(z, dy) + off;
  leg.hip.rotation.set(-a, toe * side, -roll + Math.atan2(0.095 * side - jx, dy)); leg.knee.rotation.x = flex; leg.foot.rotation.x = pitch + a - flex;
}
const _fl = {}, _fr = {};
const feet = (h) => h.feet || (h.feet = { k: null, lz: 0, ly: 0, lp: 0, rz: 0, ry: 0, rp: 0 });

/** How far the feet reach (m) at amt. */
const reachOf = (h, amt, o) => Math.min(0.46, (o.stiff ? 0.19 : h.skirt ? 0.28 : 0.36) * wayOf(h).stride * amt * (h.paceK || 1));
/** Radians of the cycle per metre walked, so that a foot on the floor stays where it is. */
export const cadence = (h, amt = 1, o = {}) => (STAND * TAU) / (2 * Math.max(0.03, reachOf(h, amt, o)) * (h.body ? h.body.scale.y : 1));
/** People take shorter steps when they are slow and longer ones when they hurry. */
export const paceFor = (speed) => clamp1(Math.sqrt(Math.max(0, speed) / 1.15), 0.5, 1.15);
/** Standard walk cycle. phase in radians (a foot lands at every multiple of PI), amt 0..1. o: { stiff, limp, armSwing, bob, crouch (m) } */
export function walkCycle(h, phase, amt = 1, o = {}) {
  const W = wayOf(h), F = feet(h), s = Math.sin(phase), c = Math.cos(phase); F.k = F.k == null ? 1 : Math.min(1, F.k + 0.09); const k = F.k, a1 = amt * k; // (the first step grows out of standing)
  amt = Math.min(1.5, amt); const A = reachOf(h, amt, o), lift = (o.stiff ? 0.035 : h.skirt ? 0.03 : 0.075) * Math.min(1.5, amt), u = ((phase / TAU) % 1 + 1) % 1;
  footAt(u, A, lift, _fl); footAt((u + 0.5) % 1, A * (o.limp ? 0.55 : 1), lift * (o.limp ? 0.25 : 1), _fr);
  for (const [q, z, y, p] of [[_fl, 'lz', 'ly', 'lp'], [_fr, 'rz', 'ry', 'rp']]) { F[z] = q.z * k + F[z] * (1 - k); F[y] = q.y * k + F[y] * (1 - k); F[p] = q.p * k + F[p] * (1 - k); }
  let hy = 0.963 - (h.skirt ? 0.026 : 0.05) * a1 + (0.043 + ((o.bob ?? 0.03) - 0.03) * 0.6) * Math.min(1.06, W.bounce) * s * s * a1 - (o.limp ? Math.max(0, -s) * 0.045 * a1 : 0);
  for (const [z, y] of [[F.lz, F.ly], [F.rz, F.ry]]) if (y < 0.09) hy = Math.min(hy, 0.02 + ANKLE + y + Math.sqrt(Math.max(0.2, 0.9 * 0.9 - z * z))); // (never further from the floor than the legs reach)
  hy -= (o.crouch || 0) * amt;
  const roll = -s * 0.042 * W.sway * a1 - (o.limp ? Math.max(0, -s) * 0.05 * a1 : 0), dx = -s * 0.021 * W.sway * a1;
  h.hips.position.x = dx; h.hips.position.y = hy; h.hips.rotation.y = c * 0.085 * a1; h.hips.rotation.z = roll;
  plantLeg(h.legL, -1, F.lz, F.ly, F.lp, hy, roll, dx, -W.toe); plantLeg(h.legR, 1, F.rz, F.ry, F.rp, hy, roll, dx, -W.toe);
  h.torso.rotation.y = -c * (0.17 + 0.05 * W.arm) * a1; h.torso.rotation.z = -roll * 0.85; h.torso.rotation.x = (W.lean + 0.022 * Math.cos(phase * 2 + 0.5)) * a1;
  h.neck.rotation.y = c * 0.09 * a1; h.neck.rotation.z = -roll * 0.25; h.neck.rotation.x = -(W.lean * 0.7 + 0.03 * W.nod * Math.cos(phase * 2 + 1.1)) * a1;
  const arm = (o.armSwing ?? 0.35) * W.arm * amt, cl = Math.cos(phase - 0.28), L = cl * arm * (1 + W.side), R = -cl * arm * (1 - W.side), fl = Math.cos(phase - 0.75);
  h.armL.shoulder.rotation.x = L * k; h.armR.shoulder.rotation.x = R * k;
  h.armL.elbow.rotation.x = (-0.17 - Math.max(0, -fl) * 0.95 * arm) * amt; h.armR.elbow.rotation.x = (-0.17 - Math.max(0, fl) * 0.95 * arm) * amt;
  if (h.skirt) { h.skirt.rotation.x = -c * 0.04 * a1; h.skirt.rotation.y = c * 0.06 * a1; }
  swayHair(h, s * s * 0.07 * amt, c * 0.07 * amt);
}

/** After a pose: lower by d (m), the feet stay where they are. bent: hips pushed back. */
export function squat(h, d, bent = 0) {
  const F = feet(h), W = wayOf(h), P = h.hips.position, r = h.hips.rotation.z; P.y -= d; h.hips.rotation.x = 0; plantLeg(h.legL, -1, F.lz + bent, F.ly, F.lp, P.y, r, P.x, -W.toe * 1.6); plantLeg(h.legR, 1, F.rz + bent, F.ry, F.rp, P.y, r, P.x, -W.toe * 1.6); P.z = -bent;
}
/** Subtle breathing / weight-shift idle: the weight goes to one leg for a while and the other knee gives. */
export function idlePose(h, t, amt = 1) {
  const W = wayOf(h), F = feet(h), was = F.k || 0; F.k = was * 0.9; if (F.k < 0.01) F.k = 0;
  const q = t * 0.42 * W.slow + W.t, w = amt ? Math.tanh(2.6 * Math.sin(q) + 1.1 * Math.sin(q * 0.37 + 1)) * amt : 0, br = Math.sin(t * 1.7 * W.slow) * amt, d = 0.86; // w: -1 on the left leg .. 1 on the right
  const step = 0.03 * amt; F.lz = F.lz * d + (step * Math.max(0, w)) * (1 - d); F.rz = F.rz * d + (step * Math.max(0, -w)) * (1 - d); F.ly *= 0.82; F.ry *= 0.82; F.lp *= 0.82; F.rp *= 0.82;
  const roll = w * 0.05 * W.sway, dx = w * 0.03; let hy = 0.963 - 0.011 * Math.abs(w) - 0.006 * amt + br * 0.003; for (const [z, side] of [[F.lz, -1], [F.rz, 1]]) hy = Math.min(hy, 0.02 + ANKLE + Math.sqrt(0.9045 * 0.9045 - z * z) - 0.095 * side * Math.sin(roll) + 0.002);
  const P = h.hips.position, E = 0.8; P.x = P.x * E + dx * (1 - E); P.y = Math.min(P.y + (hy - P.y) * (was > 0.01 ? 0.16 : 1), 0.02 + ANKLE + Math.min(F.ly, F.ry) + Math.sqrt(0.9045 * 0.9045 - Math.max(F.lz * F.lz, F.rz * F.rz)) + 0.002); h.hips.rotation.y *= 0.85; h.hips.rotation.z = h.hips.rotation.z * E + roll * (1 - E); const rz = h.hips.rotation.z;
  plantLeg(h.legL, -1, F.lz, F.ly, F.lp, P.y, rz, P.x, -W.toe); plantLeg(h.legR, 1, F.rz, F.ry, F.rp, P.y, rz, P.x, -W.toe);
  const tx = br * 0.013 + W.lean * 0.5 * amt; h.torso.rotation.x = was > 0.01 ? h.torso.rotation.x + (tx - h.torso.rotation.x) * 0.2 : tx; h.torso.rotation.y = h.torso.rotation.y * 0.85 + 0.03 * w * 0.15; h.torso.rotation.z = -rz * 1.15 + 0.012 * amt * Math.sin(t * 0.31 + W.t);
  h.neck.rotation.x = h.neck.rotation.x * 0.85 - W.lean * 0.05; h.neck.rotation.y *= 0.85; h.neck.rotation.z = h.neck.rotation.z * 0.85 + rz * 0.05;
  for (const [a, f] of [[h.armL, 1], [h.armR, -1]]) { a.shoulder.rotation.x = a.shoulder.rotation.x * 0.85 + (0.02 + 0.02 * br + 0.02 * f * w) * 0.15 * amt; if (was > 0.01) a.elbow.rotation.x += (-0.13 - a.elbow.rotation.x) * 0.12; a.shoulder.position.y = 0.56 + br * 0.0035; }
  if (h.skirt) { h.skirt.rotation.x *= 0.85; h.skirt.rotation.y *= 0.85; }
  swayHair(h, Math.sin(t * 1.1) * 0.012, Math.sin(t * 0.8) * 0.014);
}
