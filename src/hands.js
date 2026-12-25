// Player hands: one skinned low-poly hand per controller (one mesh, one pixel atlas = one draw call), posed from the
// buttons or from what it holds. With Quest hand tracking the same mesh is driven by the tracked joints.
// Exposes fingertip positions for poking buttons and palm / knuckle positions for touching things.
import { GROW } from './room.js';
import * as THREE from 'three';
import { mat, canvasTex, makeRng, PAL, css } from './psx.js';
import { look, handLook } from './look.js';

/** Where the pistol sits in the controller's target-ray space (barrel along the ray). */
export const GUN_OFFSET = new THREE.Vector3(0.0, -0.02, 0.02);

// ---------------------------------------------------------------- measurements (metres)
// "Handshake" frame of a RIGHT hand: palm vertical, fingers along -Z, thumb up (+Y), back of the hand toward +X.
// The left hand is the mirror image in X. Fingers curl by turning about Y toward the palm (-X).
// Origin = middle of the palm; the wrist is at z +0.052, the knuckles around z -0.042.
const FINGERS = [ // knuckle (y, z), the three bones, half width at the root, fan when open
  { y: 0.0310, z: -0.040, L: [0.040, 0.024, 0.021], r: 0.0093, fan: 0.10 }, // index
  { y: 0.0103, z: -0.044, L: [0.044, 0.027, 0.021], r: 0.0096, fan: 0.02 }, // middle
  { y: -0.0103, z: -0.041, L: [0.041, 0.026, 0.021], r: 0.0091, fan: -0.06 }, // ring
  { y: -0.0298, z: -0.034, L: [0.032, 0.019, 0.019], r: 0.0079, fan: -0.16 }, // little
];
const THUMB = { x: -0.005, y: 0.018, z: 0.030, L: [0.044, 0.032, 0.027], r: 0.0108 };
const WRIST_Z = 0.054;
/** Bone order in the skeleton: 0 palm, 1 forearm, 2.. three per finger, then three for the thumb. */
const BONE = { palm: 0, fore: 1, f: (i, j) => 2 + i * 3 + j, t: (j) => 14 + j };
// thumb direction / nail direction the mesh is modelled in
const THUMB_BIND = { d: [-0.30, 0.55, -0.78], b: [0.35, 0.80, 0.42] };

// ---------------------------------------------------------------- pixel skin
const AW = 128, AH = 64;
const REG = { finger: [0, 0, 24, 40], thumb: [24, 0, 24, 40], back: [48, 0, 36, 44], palm: [84, 0, 36, 44], sleeve: [0, 44, 64, 20], cut: [66, 48, 8, 8], skin: [78, 48, 12, 12] };
/** Your skin and your shirt over the painting (look.js): every colour keeps its place between light and dark. */
function repaint(g) {
  const L = handLook(), im = g.getImageData(0, 0, AW, AH), d = im.data, sk = L.gloves || L.skin, [r, gg, b] = [(sk >> 16) & 255, (sk >> 8) & 255, sk & 255], base = PAL.skin, [br, bg, bb] = [(base >> 16) & 255, (base >> 8) & 255, base & 255];
  for (let y = 0; y < 44; y++) for (let x = 0; x < AW; x++) { const i = (y * AW + x) * 4; if (!d[i + 3]) continue; let k = (d[i] / br * 0.4 + d[i + 1] / bg * 0.4 + d[i + 2] / bb * 0.2); if (L.gloves) k = 1 + (k - 1) * 0.55; d[i] = Math.min(255, r * k); d[i + 1] = Math.min(255, gg * k); d[i + 2] = Math.min(255, b * k); }
  for (let y = 46; y < 62; y++) for (let x = 76; x < 92; x++) { const i = (y * AW + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; }
  const [sr, sg, sb] = [(L.shirt >> 16) & 255, (L.shirt >> 8) & 255, L.shirt & 255]; for (let y = 44; y < 64; y++) for (let x = 0; x < 64; x++) { const i = (y * AW + x) * 4, k = (d[i] + d[i + 1] + d[i + 2]) / (0x3c + 0x4a + 0x37) * 0.82; d[i] = Math.min(255, sr * k); d[i + 1] = Math.min(255, sg * k); d[i + 2] = Math.min(255, sb * k); }
  g.putImageData(im, 0, 0);
}
function handTex() {
  return canvasTex(AW, AH, (g) => {
    const rng = makeRng(77);
    const S = css(PAL.skin), L = css(PAL.skinLight), M = '#ab7750', D = '#8f5f3e', DD = PAL.skinShadow && css(PAL.skinShadow), GR = '#9b7350', PK = '#c98a68';
    const p = (c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const grime = (x, y, w, h, n) => { for (let i = 0; i < n; i++) p(rng() < 0.5 ? GR : M, x + Math.floor(rng() * w), y + Math.floor(rng() * h), 1 + (rng() < 0.3 ? 1 : 0), 1); };
    // fingers: back of the finger down the middle, pad on both outer edges, tip at the top
    const digit = (X, dip, pip, nail) => {
      p(S, X, 0, 24, 40);
      p(L, X, 0, 4, 40); p(L, X + 20, 0, 4, 40);               // pads: paler
      p(M, X + 5, 2, 1, 38); p(M, X + 18, 2, 1, 38);           // sides in shadow
      p(PK, X, 0, 5, 5); p(PK, X + 19, 0, 5, 5);               // flushed fingertip
      grime(X + 6, 8, 12, 30, 8);
      for (const [y, w] of [[dip, 5], [pip, 7]]) if (y) {        // wrinkles over the joints
        p(L, X + 12 - (w >> 1), y - 3, w, 2);
        p(D, X + 12 - (w >> 1), y - 1, w); p(M, X + 13 - (w >> 1), y + 1, w - 2); p(D, X + 12 - (w >> 1), y + 2, w - 1);
        p(D, X, y, 5); p(D, X + 19, y, 5); p(M, X, y + 1, 3); // crease on the pad side
      }
      p(D, X, 33, 5); p(D, X + 19, 33, 5);
      const nx = X + 12 - (nail >> 1); // nail: set into the skin, dirt under the edge
      p(D, nx - 1, 1, nail + 2, 6); p('#d8ae8c', nx, 1, nail, 5); p('#e4c6a8', nx, 1, nail, 1); p('#c0906e', nx, 5, nail, 1); p('#e6cdb2', nx + 1, 2, 1, 2); p(GR, nx + nail - 2, 0, 2, 1);
    };
    digit(0, 9, 21, 6); digit(24, 13, 0, 8);
    p(M, 24, 24, 24, 1); // thumb: fold at its knuckle
    { // back of the hand: knuckles at the top, tendons fanning from the wrist, a few veins
      const [X, , w, h] = REG.back; p(S, X, 0, w, h);
      p(M, X, 0, 1, h); p(M, X + w - 1, 0, 1, h); p(M, X, 40, w, 4);
      for (const cx of [5, 13, 22, 31]) { p(L, X + cx - 2, 4, 4, 3); p(D, X + cx - 2, 3, 4, 1); p(M, X + cx - 1, 7, 3, 1); for (let y = 9; y < 32; y += 1) if (y % 5) p('#c99263', X + Math.round(cx + (18 - cx) * (y - 9) / 46), y, 1, 1); }
      for (const cx of [9, 17, 27]) p(M, X + cx, 0, 2, 9);
      p('#a98a62', X + 11, 20, 1, 7); p('#a98a62', X + 12, 26, 1, 6); p('#a98a62', X + 24, 17, 1, 8); p('#a98a62', X + 23, 24, 1, 5);
      p(D, X + 26, 13, 3, 1); p('#93503a', X + 27, 12, 2, 1); // a scab
      grime(X + 1, 8, w - 2, h - 10, 16);
    }
    { // palm: paler, with the three big creases
      const [X, , w, h] = REG.palm; p(L, X, 0, w, h);
      p(PK, X + 2, 1, w - 4, 5); p(PK, X + 26, 20, 8, 16); p(S, X + 12, 14, 12, 12);
      const line = (pts, c) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); for (let k = 0; k <= n; k++) p(c, X + Math.round(a[0] + (b[0] - a[0]) * k / n), Math.round(a[1] + (b[1] - a[1]) * k / n)); } };
      // (u runs from the thumb side = 0 to the little finger = w)
      line([[8, 6], [13, 11], [22, 13], [35, 12]], D);                    // heart line
      line([[1, 13], [10, 15], [20, 19], [30, 25]], D);                   // head line
      line([[1, 15], [8, 18], [13, 26], [14, 36], [12, 42]], D); line([[2, 16], [9, 19], [14, 27]], M); // life line round the thumb
      line([[17, 41], [18, 30], [20, 22]], M);
      p(M, X, 41, w, 1); p(D, X + 5, 43, w - 10, 1);                      // wrist folds
      grime(X + 2, 4, w - 4, h - 8, 14);
    }
    { // sleeve: olive work shirt, ribbed cuff on the left end, folds, a button
      const [X, Y, w, h] = REG.sleeve, O = css(PAL.olive), O2 = '#3c4a37', O3 = '#253022';
      p(O2, X, Y, w, h);
      p(O, X, Y, 12, h); for (let y = Y; y < Y + h; y += 2) p(O2, X + 1, y, 10, 1); p(O3, X + 12, Y, 1, h); p('#485742', X, Y, 1, h);
      for (let i = 0; i < 9; i++) { const x = X + 15 + Math.floor(rng() * 44), y = Y + Math.floor(rng() * 14); p(O3, x, y, 1, 4 + Math.floor(rng() * 4)); p('#485742', x + 1, y, 1, 3); }
      for (let i = 0; i < 10; i++) p(O, X + 14 + Math.floor(rng() * 48), Y + Math.floor(rng() * 19), 3, 1);
      p('#6d6b52', X + 5, Y + 9, 3, 3); p(O3, X + 6, Y + 10, 1, 1); // button
    }
    p('#1c211a', REG.cut[0] - 2, REG.cut[1] - 2, 12, 12);
    p(S, REG.skin[0] - 2, REG.skin[1] - 2, 16, 16); p(M, REG.skin[0] + 3, REG.skin[1] + 5, 4, 1);
    repaint(g);
  });
}
let MAT = null;
look.onChange(() => { if (!MAT) return; const t = handTex(); t.userData.shared = true; MAT.map.dispose(); MAT.map = t; });
function material() { if (!MAT) { const t = handTex(); t.userData.shared = true; MAT = mat({ map: t }); } return MAT; }

// ---------------------------------------------------------------- skeleton
const _d = new THREE.Vector3(), _b = new THREE.Vector3(), _y = new THREE.Vector3(), _bm = new THREE.Matrix4();
/** Thumb root: turn its bone so -Z points along d with the nail side toward b (right-hand vectors, mirrored for s = -1). */
function aimBone(bone, s, dx, dy, dz, bx, by, bz) {
  _d.set(-dx * s, -dy, -dz).normalize();
  _b.set(bx * s, by, bz).multiplyScalar(s); _b.addScaledVector(_d, -_b.dot(_d)).normalize();
  _y.crossVectors(_d, _b); _bm.makeBasis(_b, _y, _d); bone.quaternion.setFromRotationMatrix(_bm);
}
function makeBones(s) {
  const bones = []; const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x * s, y, z); if (parent) parent.add(b); bones.push(b); return b; };
  const palm = bone(null, 0, 0, 0);
  const fore = bone(palm, 0, 0, WRIST_Z);
  const f = FINGERS.map((F) => { const a = bone(palm, 0, F.y, F.z), b = bone(a, 0, 0, -F.L[0]), c = bone(b, 0, 0, -F.L[1]); return [a, b, c]; });
  const a = bone(palm, THUMB.x, THUMB.y, THUMB.z), b = bone(a, 0, 0, -THUMB.L[0]), c = bone(b, 0, 0, -THUMB.L[1]);
  aimBone(a, s, ...THUMB_BIND.d, ...THUMB_BIND.b);
  palm.updateMatrixWorld(true);
  return { bones, palm, fore, f, t: [a, b, c] };
}

// ---------------------------------------------------------------- mesh (built once per side)
const GEO = {};
function handGeometry(s) {
  if (GEO[s]) return GEO[s];
  const rig = makeBones(1); // modelled as a right hand, mirrored at the end
  const P = [], U = [], SI = [], SW = [];
  // a vertex: { p: Vector3 (hand space), w: [[bone, weight], ...], uv: [region, u, v] is given per corner }
  const tri = (a, b, c, ua, ub, uc) => {
    const o = s > 0 ? [[a, ua], [b, ub], [c, uc]] : [[a, ua], [c, uc], [b, ub]];
    for (const [v, u] of o) {
      P.push(v.p.x * s, v.p.y, v.p.z); U.push(u[0], u[1]);
      const w = v.w.slice(0, 4); while (w.length < 4) w.push([0, 0]);
      const sum = w.reduce((q, e) => q + e[1], 0); for (const [i, k] of w) { SI.push(i); SW.push(k / sum); }
    }
  };
  const uvAt = (r, u, v) => { const [x, y, w, h] = r; return [(x + 0.3 + Math.max(0, Math.min(1, u)) * (w - 0.6)) / AW, 1 - (y + 0.3 + Math.max(0, Math.min(1, v)) * (h - 0.6)) / AH]; };
  const quad = (a, b, c, d, ua, ub, uc, ud) => { tri(a, b, c, ua, ub, uc); tri(a, c, d, ua, uc, ud); };
  /** rings: [{ v: [...vertices], }]; loop order must run counter-clockwise seen from the +Z end. uv(i, j) */
  const loft = (rings, uv, closed = true) => {
    for (let r = 0; r + 1 < rings.length; r++) {
      const A = rings[r], B = rings[r + 1], n = A.length; // B is further toward -Z
      for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n; quad(A[i], A[j], B[j], B[i], uv(r, i), uv(r, i + 1), uv(r + 1, i + 1), uv(r + 1, i)); }
    }
  };
  const cap = (ring, tip, uvr, uvt, flip = false) => { for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length; if (flip) tri(ring[j], ring[i], tip, uvr(i + 1), uvr(i), uvt); else tri(ring[i], ring[j], tip, uvr(i), uvr(i + 1), uvt); } };

  // ---- digits: an eight-sided tube down the bones, fuller at the joints, flattened pad, blended at each bend
  const N = 8;
  function digit(bones, ids, L, r, region, stations, rootBone) {
    const total = L[0] + L[1] + L[2];
    const at = [0, L[0], L[0] + L[1]];
    const rings = stations.map(({ seg, d, k, w, flat = 0, bend = 0 }) => {
      // seg: which bone, d: distance along it, k: radius factor, w: [this bone, neighbour offset, weight]
      const m = bones[seg].matrixWorld, out = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + Math.PI, c = Math.cos(a), q = Math.sin(a); // i = 0: the pad (-X); u 0.5 = the back
        const x = c * r * k * (c < 0 ? 0.95 - flat : 0.92 - flat * 0.6), y = -q * r * k;
        const p = new THREE.Vector3(x + bend, y, -d).applyMatrix4(m);
        out.push({ p, w: w.map(([o, kk]) => [seg + o < 0 ? rootBone : ids[seg + o], kk]) });
      }
      out.v = 1 - Math.max(0, (at[seg] + d) / total);
      return out;
    });
    const uv = (r_, i) => uvAt(region, i / N, rings[r_].v);
    loft(rings, uv);
    const last = stations[stations.length - 1], tipP = new THREE.Vector3(0.0008, 0, -(last.d + 0.0022)).applyMatrix4(bones[2].matrixWorld);
    cap(rings[rings.length - 1], { p: tipP, w: [[ids[2], 1]] }, (i) => uvAt(region, i / N, 0.03), uvAt(region, 0.5, 0));
  }
  FINGERS.forEach((F, i) => {
    const [a, b, c] = F.L, j = 0.0045;
    digit(rig.f[i], [0, 1, 2].map((q) => BONE.f(i, q)), F.L, F.r, REG.finger, [
      { seg: 0, d: -0.008, k: 0.92, w: [[-1, 1]] },
      { seg: 0, d: 0.000, k: 1.04, w: [[0, 0.5], [-1, 0.5]] },
      { seg: 0, d: 0.011, k: 1.0, w: [[0, 1]] },
      { seg: 0, d: a * 0.62, k: 0.9, w: [[0, 1]] },
      { seg: 0, d: a - j, k: 0.97, w: [[0, 0.85], [1, 0.15]] },
      { seg: 1, d: 0, k: 1.0, w: [[0, 0.5], [-1, 0.5]] },
      { seg: 1, d: j, k: 0.95, w: [[0, 0.85], [-1, 0.15]] },
      { seg: 1, d: b * 0.55, k: 0.85, w: [[0, 1]] },
      { seg: 2, d: 0, k: 0.88, w: [[0, 0.5], [-1, 0.5]] },
      { seg: 2, d: j, k: 0.83, w: [[0, 1]] },
      { seg: 2, d: c * 0.58, k: 0.8, w: [[0, 1]], flat: 0.05 },
      { seg: 2, d: c * 0.86, k: 0.62, w: [[0, 1]], flat: 0.12 },
      { seg: 2, d: c - 0.0022, k: 0.3, w: [[0, 1]], flat: 0.1, bend: 0.0006 },
    ], BONE.palm);
  });
  {
    const [a, b, c] = THUMB.L, j = 0.005;
    digit(rig.t, [0, 1, 2].map(BONE.t), THUMB.L, THUMB.r, REG.thumb, [
      { seg: 0, d: -0.012, k: 0.9, w: [[-1, 1]] },
      { seg: 0, d: 0.002, k: 1.45, w: [[0, 0.5], [-1, 0.5]] }, // the ball of the thumb
      { seg: 0, d: a * 0.4, k: 1.5, w: [[0, 0.85], [-1, 0.15]] },
      { seg: 0, d: a * 0.75, k: 1.2, w: [[0, 1]] },
      { seg: 1, d: 0, k: 1.06, w: [[0, 0.5], [-1, 0.5]] },
      { seg: 1, d: j, k: 1.0, w: [[0, 1]] },
      { seg: 1, d: b * 0.6, k: 0.88, w: [[0, 1]] },
      { seg: 2, d: 0, k: 0.97, w: [[0, 0.5], [-1, 0.5]] },
      { seg: 2, d: j, k: 0.95, w: [[0, 1]] },
      { seg: 2, d: c * 0.55, k: 0.95, w: [[0, 1]], flat: 0.08 },
      { seg: 2, d: c * 0.85, k: 0.72, w: [[0, 1]], flat: 0.16 },
      { seg: 2, d: c - 0.0022, k: 0.34, w: [[0, 1]], flat: 0.1 },
    ], BONE.palm);
  }

  // ---- palm + wrist: a grid whose columns follow the finger bones, so knuckles, tendons and mounds can be shaped
  const COL = [1, 0.73, 0.49, 0.24, 0, -0.24, -0.47, -0.70, -1]; // + = thumb side; odd entries are the finger bones
  const ROWS = [ // z, half width, centre y, half thickness, forearm weight
    { z: 0.094, hw: 0.0255, cy: -0.001, t: 0.0185, f: 1 }, { z: 0.070, hw: 0.0262, cy: -0.001, t: 0.0175, f: 0.9 }, { z: WRIST_Z, hw: 0.0285, cy: -0.001, t: 0.0165, f: 0.45 },
    { z: 0.036, hw: 0.0345, cy: -0.002, t: 0.0155, f: 0.08 }, { z: 0.016, hw: 0.0390, cy: -0.0015, t: 0.0145, f: 0 }, { z: -0.006, hw: 0.0412, cy: 0, t: 0.0138, f: 0 },
    { z: -0.026, hw: 0.0418, cy: 0.0003, t: 0.0128, f: 0 }, { z: -0.040, hw: 0.0415, cy: 0.0005, t: 0.0118, f: 0 }, { z: -0.0505, hw: 0.0402, cy: 0.0005, t: 0.0088, f: 0 },
  ];
  const loops = ROWS.map((R, r) => {
    const loop = [];
    const vert = (ci, back) => {
      const c = COL[ci], arch = [0.004, 0.0, -0.002, -0.0035, -0.003, -0.0025, -0.0005, 0.003, 0.008][ci];
      const front = Math.max(0, Math.min(1, (0.01 - R.z) / 0.05));
      const prof = Math.pow(1 - Math.pow(Math.abs(c), 3), 0.5) * 0.72 + 0.28;
      let x = (back ? 1 : -1) * R.t * prof;
      if (back) { if (r === 7) x += ci % 2 ? 0.0032 : -0.0016; if (r === 6) x += ci % 2 ? 0.0010 : -0.0006; if (r === 8) x += ci % 2 ? 0.0012 : -0.0024; }
      else {
        if (ci >= 6 && ci <= 8 && r >= 3 && r <= 5) x -= [0.0035, 0.004, 0.002][r - 3];   // heel of the hand, little finger side
        if (ci >= 2 && ci <= 5 && r >= 4 && r <= 6) x += 0.0026;                          // hollow
        if (r === 7 && ci > 0 && ci < 8) x -= 0.0016;                                     // pads under the fingers
        if (ci <= 2 && r >= 3 && r <= 4) x -= 0.002;
      }
      const w = [];
      const fi = ci <= 1 ? 0 : ci >= 7 ? 3 : ci % 2 ? (ci - 1) / 2 : -1; // whose knuckle this is; valleys belong to two
      const k = r === 8 ? 0.34 : r === 7 ? 0.12 : 0;
      if (k) { if (fi >= 0) w.push([BONE.f(fi, 0), k]); else w.push([BONE.f(ci / 2 - 1, 0), k / 2], [BONE.f(ci / 2, 0), k / 2]); }
      if (R.f) w.push([BONE.fore, R.f]);
      w.push([BONE.palm, 1 - k - R.f]);
      return { p: new THREE.Vector3(x, R.cy + c * R.hw, R.z + arch * front), w };
    };
    for (let c = 0; c < 9; c++) loop.push(vert(c, true));   // back: thumb side -> little finger side
    for (let c = 8; c >= 0; c--) loop.push(vert(c, false)); // palm: and round again
    return loop;
  });
  const vRow = (r) => Math.max(0, Math.min(1, (ROWS[r].z + 0.052) / 0.112));
  for (let r = 0; r + 1 < loops.length; r++) for (let i = 0; i < 18; i++) {
    const j = (i + 1) % 18, A = loops[r], B = loops[r + 1];
    const back = i < 9, u = (q) => (q === 18 ? 0 : q < 9 ? (1 - COL[q]) / 2 : (1 - COL[17 - q]) / 2);
    const reg = back ? REG.back : REG.palm;
    // the narrow side strips (8: little finger edge, 17: thumb edge) borrow the edge pixels
    const ui = i === 8 ? 1 : i === 17 ? 0 : u(i), uj = i === 8 ? 0.94 : i === 17 ? 0.05 : u(i + 1);
    quad(A[i], A[j], B[j], B[i], uvAt(reg, ui, vRow(r)), uvAt(reg, uj, vRow(r)), uvAt(reg, uj, vRow(r + 1)), uvAt(reg, ui, vRow(r + 1)));
  }
  { // the webs between the fingers close the front
    const F = loops[8];
    for (let c = 0; c < 8; c++) quad(F[c], F[c + 1], F[16 - c], F[17 - c], ...[[c, 0], [c + 1, 0], [c + 1, 0.05], [c, 0.05]].map(([q, v]) => uvAt(REG.palm, (1 - COL[q]) / 2, v)));
  }
  { // skin between the thumb and the index finger: a thin fold that stretches with both
    const E = (z) => new THREE.Vector3(-0.001, 0.036 + Math.min(0, (0.012 - z) * 0.1), z), T = (d) => new THREE.Vector3(0.001, 0, -d).applyMatrix4(rig.t[0].matrixWorld);
    const pr = [E(0.022), E(0.0), E(-0.024)], th = [T(0.012), T(0.028), T(0.046)];
    const mid = pr.map((a, i) => a.clone().add(th[i]).multiplyScalar(0.5).add(new THREE.Vector3(0, i === 2 ? -0.004 : 0, i === 2 ? 0.011 : 0)));
    const grid = [pr, mid, th], W = [[[BONE.palm, 1]], [[BONE.palm, 0.5], [BONE.t(0), 0.5]], [[BONE.t(0), 1]]];
    const v = (c, r, x) => ({ p: grid[c][r].clone().add(new THREE.Vector3(x, 0, 0)), w: W[c] });
    const H = [0.0085, 0.0075, 0.0040], u = (c, r) => uvAt(REG.skin, c / 2, r / 2);
    for (let c = 0; c < 2; c++) {
      for (let r = 0; r < 2; r++) {
        quad(v(c, r, H[r]), v(c, r + 1, H[r + 1]), v(c + 1, r + 1, H[r + 1]), v(c + 1, r, H[r]), u(c, r), u(c, r + 1), u(c + 1, r + 1), u(c + 1, r));
        quad(v(c, r, -H[r]), v(c + 1, r, -H[r]), v(c + 1, r + 1, -H[r + 1]), v(c, r + 1, -H[r + 1]), u(c, r), u(c + 1, r), u(c + 1, r + 1), u(c, r + 1));
      }
      quad(v(c, 2, H[2]), v(c, 2, -H[2]), v(c + 1, 2, -H[2]), v(c + 1, 2, H[2]), u(c, 2), u(c, 1.6), u(c + 1, 1.6), u(c + 1, 2));
    }
  }
  { // work-shirt sleeve on the forearm bone: a dark opening, the cuff, then the arm
    const M = 10, R = [[0.092, 0.021, 0.026], [0.0755, 0.0245, 0.0295], [0.0745, 0.0275, 0.0325], [0.080, 0.0290, 0.0340], [0.104, 0.0300, 0.0355], [0.106, 0.0280, 0.0330], [0.150, 0.0325, 0.0370], [0.205, 0.0365, 0.0405], [0.262, 0.0390, 0.0430]];
    const rings = R.map(([z, rx, ry], q) => { const o = []; for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 2, f = q === 6 || q === 7 ? 1 + 0.04 * Math.sin(i * 2.4 + q) : 1; o.push({ p: new THREE.Vector3(Math.cos(a) * rx * f, Math.sin(a) * ry * f - 0.001, z), w: [[BONE.fore, 1]] }); } return o; });
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < M; i++) {
      const j = (i + 1) % M, dark = r === 0, u = (q) => (dark ? uvAt(REG.cut, 0.5, 0.5) : null);
      const U_ = (ring, k) => u() || uvAt(REG.sleeve, (R[ring][0] - 0.0745) / 0.19, k / M);
      quad(rings[r + 1][j], rings[r + 1][i], rings[r][i], rings[r][j], U_(r + 1, i + 1), U_(r + 1, i), U_(r, i), U_(r, i + 1));
    }
    const L = rings[rings.length - 1], c = { p: new THREE.Vector3(0, -0.001, 0.262), w: [[BONE.fore, 1]] };
    cap(L, c, (i) => uvAt(REG.sleeve, 0.9, (i % M) / M), uvAt(REG.sleeve, 0.97, 0.5));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.computeVertexNormals();
  g.userData.shared = true;
  return (GEO[s] = g);
}

// ---------------------------------------------------------------- poses (right hand; angles in radians)
// p: palm centre, r: hand rotation, f: [fan, knuckle, middle joint, end joint] per finger from the index,
// td / tb: thumb direction and nail direction, tf: thumb middle / end joint, w: wrist (up-down, side)
// Holding poses: p is measured from the held object's origin, so the hand follows wherever that object sits.
const POSE = {
  rest: { p: [0.012, -0.064, 0.078], r: [0.35, 0, 0], f: [[0.05, 0.20, 0.30, 0.16], [0.01, 0.38, 0.48, 0.24], [-0.03, 0.46, 0.55, 0.28], [-0.08, 0.50, 0.55, 0.30]], td: [-0.42, 0.42, -0.80], tb: [0.45, 0.80, 0.30], tf: [0.18, 0.22], w: [-0.12, 0] },
  fist: { p: [0.012, -0.060, 0.082], r: [0.30, 0, 0], f: [[-0.02, 1.42, 1.80, 1.02], [0, 1.47, 1.82, 1.05], [0.02, 1.50, 1.82, 1.05], [0.05, 1.52, 1.78, 1.0]], td: [-0.66, 0.16, -0.73], tb: [-0.25, 0.86, 0.42], tf: [0.62, 0.72], w: [-0.1, 0] },
  point: { p: [0.012, -0.062, 0.080], r: [0.33, 0, 0], f: [[0.03, 0.03, 0.06, 0.04], [0, 1.36, 1.74, 0.95], [0.02, 1.44, 1.76, 0.98], [0.05, 1.50, 1.74, 0.95]], td: [-0.66, 0.16, -0.73], tb: [-0.25, 0.86, 0.42], tf: [0.55, 0.60], w: [-0.1, 0] },
  open: { p: [0.012, -0.050, 0.082], r: [0.55, 0.25, 0], f: [[0.12, 0.02, 0.10, 0.06], [0.03, 0.05, 0.10, 0.06], [-0.07, 0.06, 0.12, 0.08], [-0.19, 0.06, 0.14, 0.10]], td: [-0.22, 0.74, -0.62], tb: [0.60, 0.62, 0.40], tf: [0.02, 0.05], w: [-0.35, 0] },
};
// Holding poses, fitted offline so every finger pad touches the thing and nothing goes through it: a handle 0.030 wide x
// 0.045 deep x 0.10 tall raked 0.3 rad with the trigger at (0, -0.002, -0.014); a 0.033 tube; a cartridge.
Object.assign(POSE, {
  pistol: { p: [0.0343, -0.0311, 0.0355], r: [-0.141, 0.194, 0], f: [[0.1543, 0.1024, 1.8537, 0.8067], [-0.1418, 1.2301, 1.4689, 0.4492], [0.0438, 1.2343, 1.2902, 0.6662], [0.014, 1.1248, 0.7561, 1.0307]], td: [-0.6787, 0.5551, -0.4809], tb: [-0.4957, 0.6919, 0.5249], tf: [0.4789, 0.9125], w: [0.36, -0.12] },
  torch: { p: [0.033, -0.0457, 0.0439], r: [0.140, 0.112, 0], f: [[-0.0008, 0.1207, 0.1497, 0.0799], [0.0257, 1.2203, 1.4143, 0.7282], [0.0259, 1.2265, 1.276, 0.812], [0.0295, 1.0805, 0.8761, 0.776]], td: [-0.6934, 0.4525, -0.5608], tb: [-0.4601, 0.6706, 0.5819], tf: [0.3109, 0.9096], w: [0.12, -0.08] },
  bullet: { p: [0.0129, -0.0453, 0.0799], r: [0.15, -0.8, 0], f: [[0.0448, 0.9501, 0.7829, 0.2376], [0, 1, 0.95, 0.45], [0, 1.15, 1.05, 0.5], [0, 1.2, 1.1, 0.55]], td: [-0.6432, 0.2946, -0.7067], tb: [-0.1891, 0.8678, 0.4596], tf: [0.0348, -0.0643], w: [-0.05, 0.62] },
});
POSE.pull = { ...POSE.pistol, f: [[0.1543, 0.16, 1.93, 0.86], ...POSE.pistol.f.slice(1)] }; // trigger squeezed
const LEN = 32; // p3 r3 f16 td3 tb3 tf2 w2
const flat = (q) => new Float32Array([...q.p, ...q.r, ...q.f.flat(), ...q.td, ...q.tb, ...q.tf, ...q.w]);
const V = {}; for (const k in POSE) if (POSE[k]) V[k] = flat(POSE[k]);
const mix = (out, a, b, k, i0 = 0, i1 = LEN) => { for (let i = i0; i < i1; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };
const SPEED = new Float32Array(LEN).fill(17); // top speed per value: rad/s for the joints ...
SPEED.fill(0.7, 0, 3); SPEED.fill(6, 3, 6); SPEED.fill(9, 22, 28); // ... m/s for the hand, slower for the whole wrist and thumb root

/** One hand. root goes under the controller; everything else is driven by numbers. side 'left' | 'right'. */
function buildHand(side) {
  const s = side === 'left' ? -1 : 1;
  const root = new THREE.Group(), hand = new THREE.Group(); root.add(hand);
  const rig = makeBones(s);
  const mesh = new THREE.SkinnedMesh(handGeometry(s), material());
  mesh.frustumCulled = false; mesh.name = 'hand-' + side;
  hand.add(rig.palm, mesh); hand.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(rig.bones), new THREE.Matrix4());
  const indexTip = new THREE.Object3D(); indexTip.position.z = -FINGERS[0].L[2]; rig.f[0][2].add(indexTip);
  const cur = new Float32Array(LEN), goal = new Float32Array(LEN); let fresh = true;

  function apply(v) {
    hand.position.set(v[0] * s, v[1], v[2]); hand.rotation.set(v[3], v[4] * s, v[5] * s);
    for (let i = 0; i < 4; i++) {
      const o = 6 + i * 4, [a, b, c] = rig.f[i], bend = v[o + 1];
      a.rotation.set(v[o] * Math.max(0, Math.cos(bend)), bend * s, 0); // a bent finger cannot fan
      b.rotation.y = v[o + 2] * s; c.rotation.y = v[o + 3] * s;
    }
    aimBone(rig.t[0], s, v[22], v[23], v[24], v[25], v[26], v[27]);
    rig.t[1].rotation.y = v[28] * s; rig.t[2].rotation.y = v[29] * s;
    rig.fore.rotation.set(v[30], v[31] * s, 0);
  }
  const h = {
    side, root, hand, mesh, rig, indexTip, cur,
    /** Move toward a pose (Float32Array): eased, and never faster than a real hand. dt 0 = snap. */
    drive(target, dt) {
      if (fresh || !(dt > 0)) { cur.set(target); fresh = false; }
      else {
        const e = 1 - Math.exp(-dt * 20);
        for (let i = 0; i < LEN; i++) { const d = (target[i] - cur[i]) * e, m = SPEED[i] * dt; cur[i] += d > m ? m : d < -m ? -m : d; }
      }
      apply(cur);
    },
    /**
     * What the buttons and the held thing ask for. o: { trigger, squeeze, thumb, touch (finger on the trigger),
     * hold: null | 'pistol' | 'torch' | 'bullet' | 'open', at: Vector3 (held object's position), point, reach (0..1) }
     */
    want(o) {
      const t = Math.min(1, o.trigger || 0), q = Math.min(1, o.squeeze || 0);
      if (o.hold && V[o.hold]) {
        goal.set(V[o.hold]);
        if (o.hold === 'pistol') mix(goal, V.pistol, V.pull, t);
        else if (o.hold === 'torch') mix(goal, V.torch, V.fist, t * 0.45, 6, 10);
        const a = o.at || GUN_OFFSET; goal[0] += a.x * s; goal[1] += a.y; goal[2] += a.z;
        return goal;
      }
      mix(goal, V.rest, V.fist, q);
      mix(goal, goal, V.fist, Math.max(q * (o.touch || t > 0.02 ? 1 : 0), t * 0.7), 6, 10);  // index: follows the trigger
      if (!o.touch && t <= 0.02) mix(goal, goal, V.point, q, 6, 10);                       // finger off the trigger in a fist: it points
      if (o.thumb) mix(goal, goal, V.fist, 0.55, 22, 30);
      if (o.reach) mix(goal, goal, V.open, o.reach * (1 - q));
      if (o.point) mix(goal, goal, V.point, 1, 6, 10);
      return goal;
    },
    /** Snap to a pose from raw button values (previews / tests). */
    pose(trigger, squeeze, thumbDown, holding = false, point = false) { h.drive(h.want({ trigger, squeeze, thumb: thumbDown, touch: true, hold: holding ? (point ? 'torch' : 'pistol') : null }), 0); },
    snap(name, at) { h.drive(h.want({ hold: name, at }), 0); if (['rest', 'fist', 'point', 'open'].includes(name) && !at) h.drive(V[name], 0); },
    /** Hand tracking: put every bone where the headset sees that joint. */
    track(joints) { return trackBones(h, s, joints); },
    reset() { fresh = true; hand.position.set(0, 0, 0); hand.rotation.set(0, 0, 0); for (const b of rig.bones) b.scale.setScalar(1); restoreBones(); },
  };
  const bindPos = rig.bones.map((b) => b.position.clone());
  function restoreBones() { rig.bones.forEach((b, i) => { b.position.copy(bindPos[i]); b.rotation.set(0, 0, 0); }); }
  return h;
}

// ---------------------------------------------------------------- hand tracking
// WebXR joints: -Z toward the fingertip, +Y out of the back of the hand. Ours: -Z the same, back = +X (right) / -X (left).
const FN = ['index', 'middle', 'ring', 'pinky'], SEG = ['proximal', 'intermediate', 'distal'];
const _T = { par: new THREE.Matrix4(), inv: new THREE.Matrix4(), m: new THREE.Matrix4(), fix: { 1: new THREE.Matrix4().makeRotationZ(Math.PI / 2), '-1': new THREE.Matrix4().makeRotationZ(-Math.PI / 2) }, a: new THREE.Vector3(), b: new THREE.Vector3(), k: new THREE.Vector3() };
const jointOk = (j) => j && j.visible !== false;
function trackBones(h, s, J) {
  const wrist = J.wrist, mid = J['middle-finger-phalanx-proximal'];
  if (!jointOk(wrist) || !jointOk(mid) || !jointOk(J['index-finger-tip'])) return false;
  h.hand.position.set(0, 0, 0); h.hand.rotation.set(0, 0, 0);
  const size = Math.max(0.7, Math.min(1.3, _T.a.setFromMatrixPosition(wrist.matrix).distanceTo(_T.b.setFromMatrixPosition(mid.matrix)) / (WRIST_Z - FINGERS[1].z)));
  const { rig } = h, world = [];
  const set = (bone, parent, joint, offset) => {
    if (!jointOk(joint)) return;
    const w = new THREE.Matrix4().extractRotation(joint.matrix).multiply(_T.fix[s]).scale(_T.k.setScalar(size));
    _T.a.setFromMatrixPosition(joint.matrix); if (offset) _T.a.add(_T.b.copy(offset).applyMatrix4(w)); w.setPosition(_T.a);
    world[bone.id] = w;
    if (parent && world[parent.id]) _T.m.copy(world[parent.id]).invert().multiply(w); else _T.m.copy(w);
    _T.m.decompose(bone.position, bone.quaternion, bone.scale);
  };
  // the palm hangs from the wrist but is lined up on the middle knuckle, so the fingers start where they should
  const pw = J['middle-finger-metacarpal'] || wrist;
  const off = _off.set(0, -FINGERS[1].y, -FINGERS[1].z);
  { const w = new THREE.Matrix4().extractRotation(pw.matrix).multiply(_T.fix[s]).scale(_T.k.setScalar(size));
    _T.a.copy(off).applyMatrix4(w).add(_T.b.setFromMatrixPosition(mid.matrix)); w.setPosition(_T.a); world[rig.palm.id] = w; w.decompose(rig.palm.position, rig.palm.quaternion, rig.palm.scale); }
  set(rig.fore, rig.palm, wrist);
  FN.forEach((n, i) => SEG.forEach((g, j) => set(rig.f[i][j], j ? rig.f[i][j - 1] : rig.palm, J[`${n}-finger-phalanx-${g}`])));
  set(rig.t[0], rig.palm, J['thumb-metacarpal']); set(rig.t[1], rig.t[0], J['thumb-phalanx-proximal']); set(rig.t[2], rig.t[1], J['thumb-phalanx-distal']);
  return true;
}
const _off = new THREE.Vector3();

// ---------------------------------------------------------------- hands stay on this side of the walls
// The cabin's inner faces. The real hand can go anywhere; the one you see stops at the surface and slides along it.
const ROOM = { x: 0.985 + GROW, back: 0.985 + GROW, wall: -0.968, door: -1.036, outer: -1.115, post: 0.49, top: 2.08, ceil: 2.385 };
/** Push point p (radius r) out of the walls. gap: half the width the doors leave open; out: that hand is already through the doorway. */
function keepIn(p, r, gap, out, add) {
  let x = 0, y = 0, z = 0;
  if (p.y < r) y = r - p.y; else if (p.y > ROOM.ceil - r) y = ROOM.ceil - r - p.y;
  if (out && p.z < ROOM.wall) {
    if (p.z > ROOM.outer) { const lim = Math.max(0, gap - r); if (Math.abs(p.x) > lim) x = Math.sign(p.x) * lim - p.x; if (p.y > ROOM.top - r) y = ROOM.top - r - p.y; }
  } else {
    if (Math.abs(p.x) > ROOM.x - r) x = Math.sign(p.x) * (ROOM.x - r) - p.x;
    if (p.z > ROOM.back - r) z = ROOM.back - r - p.z;
    const face = (Math.abs(p.x) < ROOM.post && p.y < ROOM.top ? ROOM.door : ROOM.wall) + r;
    if (p.z < face) {
      const over = Math.abs(p.x) - (gap - r);
      if (gap > r * 2 && over <= 0 && p.y < ROOM.top - r) { /* through the open doors */ }
      else if (gap > r * 2 && over < 0.06 && p.y < ROOM.top - r) x = -Math.sign(p.x) * over; // round the edge of a door
      else z = face - p.z;
    }
  }
  add.x += x; add.y += y; add.z += z; p.x += x; p.y += y; p.z += z;
}
const _q = new THREE.Quaternion(), _l = new THREE.Vector3(), _w1 = new THREE.Vector3();

export function createHands(renderer, parent) {
  const slots = [];
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getController(i); // target-ray space: -Z is where the user points, +Y up
    parent.add(grip);
    const xrHand = renderer.xr.getHand(i);
    parent.add(xrHand);
    const slot = { grip, xrHand, model: null, source: null, tracked: false };
    grip.addEventListener('connected', (e) => {
      slot.source = e.data;
      slot.tracked = !!e.data.hand;
      const side = e.data.handedness === 'left' ? 'left' : 'right';
      if (slot.model && slot.model.side !== side) { slot.model.root.removeFromParent(); slot.model.mesh.skeleton.dispose(); slot.model = null; }
      if (!slot.model) slot.model = buildHand(side);
      slot.model.reset();
      (slot.tracked ? xrHand : grip).add(slot.model.root);
      slot.model.root.visible = !slot.tracked;
    });
    grip.addEventListener('disconnected', () => { slot.source = null; if (slot.model) slot.model.root.visible = false; });
    xrHand.addEventListener('connected', (e) => { slot.tracked = !!e.data.hand; });
    slots.push(slot);
  }

  const tipPos = [new THREE.Vector3(), new THREE.Vector3()], _p = new THREE.Vector3();
  // what each hand's controller carries: { side, obj, pos, tracked, pose } — the pistol (right), the flashlight (left)
  const held = { left: null, right: null }, reach = { left: 0, right: 0 };
  const push = { left: new THREE.Vector3(), right: new THREE.Vector3() }, through = { left: false, right: false }, touching = { left: 0, right: 0 };
  /** After the pose: move the visible hand (and what it holds) back to this side of the walls. */
  function contain(api, side, slot, mine) {
    const add = push[side], root = slot.model.root, rig = slot.model.rig, room = api.walls ? api.room : null, was = add.lengthSq() > 1e-6;
    root.position.set(0, 0, 0); if (mine && mine.obj.parent === slot.grip) mine.obj.position.copy(mine.pos);
    add.set(0, 0, 0); if (!room) { through[side] = false; return; }
    root.updateWorldMatrix(true, true);
    const gap = room.gap || 0, P = _w1.setFromMatrixPosition(rig.palm.matrixWorld);
    if (gap < 0.05) through[side] = false; else if (P.z > -1.0) through[side] = false; else if (P.z < -1.06 && Math.abs(P.x) < gap) through[side] = true;
    const out = through[side];
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < 4; i++) { const f = rig.f[i]; keepIn(_l.setFromMatrixPosition(f[2].matrixWorld).add(add), 0.022, gap, out, add); keepIn(_l.setFromMatrixPosition(f[1].matrixWorld).add(add), 0.024, gap, out, add); keepIn(_l.setFromMatrixPosition(f[0].matrixWorld).add(add), 0.026, gap, out, add); }
      keepIn(_l.setFromMatrixPosition(slot.model.indexTip.matrixWorld).add(add), 0.006, gap, out, add);
      keepIn(_l.setFromMatrixPosition(rig.t[2].matrixWorld).add(add), 0.02, gap, out, add);
      keepIn(_l.setFromMatrixPosition(rig.t[1].matrixWorld).add(add), 0.024, gap, out, add); keepIn(_l.setFromMatrixPosition(rig.fore.matrixWorld).add(add), 0.034, gap, out, add); keepIn(_l.setFromMatrixPosition(rig.palm.matrixWorld).add(add), 0.046, gap, out, add);
      if (mine && mine.obj.parent === slot.grip && mine.obj.userData.solid) { mine.obj.updateWorldMatrix(false, false); for (const [x, y, z, r] of mine.obj.userData.solid) keepIn(_l.set(x, y, z).applyMatrix4(mine.obj.matrixWorld).add(add), r, gap, out, add); }
    }
    if (add.lengthSq() > 1e-8) {
      root.parent.getWorldQuaternion(_q).invert(); _l.copy(add).applyQuaternion(_q); root.position.copy(_l);
      if (mine && mine.obj.parent === slot.grip) { slot.grip.getWorldQuaternion(_q).invert(); mine.obj.position.copy(mine.pos).add(_l.copy(add).applyQuaternion(_q)); }
      root.updateWorldMatrix(false, true);
    }
    const on = add.lengthSq() > 1e-6; if (on && !was && touching[side] <= 0 && api.onWall) api.onWall(side, rig.f[1][1].getWorldPosition(_w1), add); if (on) touching[side] = 0.25;
  }
  const slotOf = (side) => slots.find((q) => q.source && q.source.handedness === side && q.model && q.model.root.visible) || null;
  return {
    slots,
    /**
     * Put obj (e.g. the pistol) in the 'right' / 'left' controller hand; null to take it away.
     * opts.pos: where it sits in the target-ray space; opts.tracked: a bare tracked hand carries it too;
     * opts.pose: 'pistol' | 'torch' | 'bullet' | 'open' (default: pistol in the right hand, torch in the left).
     */
    setHeld(side, obj, opts = {}) {
      const h = held[side];
      if (h && h.obj !== obj) h.obj.removeFromParent();
      held[side] = obj ? { side, obj, pos: opts.pos || GUN_OFFSET, tracked: !!opts.tracked, pose: V[opts.pose] ? opts.pose : side === 'left' ? 'torch' : 'pistol' } : null;
    },
    /** The held object is attached and visible (in this hand) right now. */
    holding(side) { const h = held[side]; return !!(h && h.obj.parent && h.obj.visible && h.slot && !h.slot.tracked); },
    /** World positions of the index fingertips (null entries when that hand is absent). */
    tips: [null, null],
    /** World position of the middle of the palm (a new Vector3, or `out`), null when that hand is absent. */
    palm(side, out = new THREE.Vector3()) { const q = slotOf(side); return q ? q.model.rig.palm.getWorldPosition(out) : null; },
    /** What the hands can't go through: { gap } (half the open width between the doors), or null outside the cabin. */
    room: { gap: 0 }, walls: true, // (walls = false: tests)
    /** (side, world point, push): the visible hand just met a wall. */
    onWall: null,
    /** How far the visible hand is held back from the real one (world). */
    push,
    /** Where the real hand is, walls or not (pushing a door: the arm keeps going). */
    rawPalm(side, out = new THREE.Vector3()) { const p = this.palm(side, out); return p ? p.sub(push[side]) : null; },
    /** World position of the front of the hand: the knuckles of a fist, the middle of an open hand's fingers. */
    knuckles(side, out = new THREE.Vector3()) { const q = slotOf(side); return q ? q.model.rig.f[1][1].getWorldPosition(out) : null; },
    /** Which held object (or null) a hand carries: what sticks out in front of the fist when you hit with it. */
    heldObject(side) { return this.holding(side) ? held[side].obj : null; },
    /** 0..1: an empty hand opens up to push / touch somebody (touch.js). */
    setReach(side, k) { reach[side] = k; },
    /** A hand with a loose thing in its fist (steal.js): the index finger closes round it too. */
    full: { left: false, right: false },
    /** World position of the button the index finger should straighten for (or null). */
    pointAt: null,
    update(dt = 1 / 72) {
      slots.forEach((slot, i) => {
        this.tips[i] = null;
        if (!slot.source || !slot.model) return;
        const side = slot.source.handedness, mine = held[side], model = slot.model; if (!push[side]) return;
        touching[side] -= dt;
        const carry = () => {
          if (mine.obj.parent !== slot.grip) { slot.grip.add(mine.obj); mine.obj.position.copy(mine.pos); mine.obj.rotation.set(0, 0, 0); }
          mine.slot = slot;
        };
        if (slot.tracked) {
          if (mine && mine.tracked) carry();
          else if (mine && mine.slot === slot) { mine.obj.removeFromParent(); mine.slot = null; } // no pistol on bare tracked hands
          if (model.root.parent !== slot.xrHand) slot.xrHand.add(model.root);
          const J = slot.xrHand.joints || {};
          model.root.visible = model.track(J);
          const tip = J['index-finger-tip'];
          if (model.root.visible) { contain(this, side, slot, mine); tip.getWorldPosition(tipPos[i]).add(push[side]); this.tips[i] = tipPos[i]; } else push[side].set(0, 0, 0);
        } else {
          if (model.root.parent !== slot.grip) { slot.grip.add(model.root); model.reset(); }
          model.root.visible = true;
          const gp = slot.source.gamepad, b = gp ? gp.buttons : [];
          const trig = b[0] ? b[0].value : 0, sq = b[1] ? b[1].value : 0;
          const thumb = [3, 4, 5].some((k) => b[k] && b[k].touched);
          if (mine) carry();
          const near = !!this.pointAt && model.rig.palm.getWorldPosition(_p).distanceTo(this.pointAt) < 0.28;
          model.drive(model.want({ trigger: trig, squeeze: sq, thumb, touch: !!(b[0] && b[0].touched) || this.full[side], hold: mine && mine.obj.visible ? mine.pose : null, at: mine && mine.pos, point: near, reach: reach[side] || 0 }), dt);
          contain(this, side, slot, mine);
          model.indexTip.getWorldPosition(tipPos[i]); this.tips[i] = tipPos[i];
        }
      });
    },
    /** For previews / tests outside VR. */
    _build: buildHand, _poses: POSE, _measure: { FINGERS, THUMB },
  };
}
