// Hair, beards, glasses and headwear. Everything a person wears on the head is built into ONE mesh (vertex
// colours + one small shared atlas), so it costs one draw call whatever the style; hair that hangs loose
// (long, wavy, ponytail, braids) is a second mesh on a pivot that swings a little.
// Frame: the head group, skull centre at (0, 0.12, 0), front = +Z, +X = the wearer's left.
import * as THREE from 'three';
import { mat, canvasTex, PAL, makeRng } from '../psx.js';

const CY = 0.12, HH = 0.128;            // skull centre / half height
const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3();

// ---------------------------------------------------------------- atlas (64 x 40)
// top 8 rows: flat white (glasses, plastic) and a knit patch; below: strand tile (left), curl tile (right).
// Tiles read v = 1 at the roots, 0 at the tips.
let atlas = null;
const AW = 64, AH = 40;
function hairAtlas() {
  if (atlas) return atlas;
  atlas = canvasTex(AW, AH, (g) => {
    const rng = makeRng(41), k = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
    g.fillStyle = k(255); g.fillRect(0, 0, 32, 8);
    for (let y = 0; y < 8; y++) for (let x = 32; x < 64; x++) { g.fillStyle = k((x % 4 < 2) !== (y % 4 < 2) ? 238 : 200); g.fillRect(x, y, 1, 1); }
    // strands: columns of three tones with staggered ends, darker roots, a jagged band of shine, thin light hairs
    for (let x = 0; x < 32; x++) { const v = [182, 202, 216, 170, 208][(rng() * 5) | 0]; g.fillStyle = k(v); g.fillRect(x, 8, 1, 32); }
    for (let i = 0; i < 16; i++) { g.fillStyle = k(136 + rng() * 14); g.fillRect((rng() * 32) | 0, 8 + ((rng() * 22) | 0), 1, 6 + ((rng() * 10) | 0)); }
    for (let x = 0; x < 32; x++) {
      const y = 17 + ((rng() * 3) | 0) + (x % 7 < 2 ? 2 : 0);
      if (rng() < 0.8) { g.fillStyle = k(246); g.fillRect(x, y, 1, 2 + ((rng() * 3) | 0)); }
      if (rng() < 0.35) { g.fillStyle = k(240); g.fillRect(x, 28 + ((rng() * 4) | 0), 1, 3 + ((rng() * 4) | 0)); }
      g.fillStyle = k(150); if (rng() < 0.5) g.fillRect(x, 38, 1, 2);
    }
    // curls: little arcs, light on top and dark underneath
    g.fillStyle = k(182); g.fillRect(32, 8, 32, 32);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const px = 32 + x * 4 + (y % 2) * 2, py = 8 + y * 4, r = rng();
      const put = (dx, dy, w, v) => { for (let i = 0; i < w; i++) { g.fillStyle = k(v); g.fillRect(32 + ((px - 32 + dx + i) % 32), py + dy, 1, 1); } };
      put(1, 0, 2, r < 0.4 ? 248 : 222); put(0, 1, 1, 212); put(3, 1, 1, 150); put(0, 2, 2, 146); put(2, 3, 2, 128);
    }
  });
  atlas.userData.shared = true;
  return atlas;
}

// ---------------------------------------------------------------- mesh builder
/** Collects triangles with colours; every face is turned outward from a reference point / direction. */
class Build {
  constructor() { this.p = []; this.u = []; this.c = []; this.marks = []; this.col = new THREE.Color(1, 1, 1); this.tile = 'flat'; }
  color(hex) { this.col.set(hex); return this; }
  /** What follows is a thing that can be taken off (steal.js finds its triangles again); null: the end of it. */
  mark(kind) { const n = this.p.length / 3, l = this.marks[this.marks.length - 1]; if (l && l.b == null) l.b = n; if (kind) this.marks.push({ kind, a: n, b: null }); }
  tri(a, b, c, ua, ub, uc, sa, sb, sc, ref) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _n.crossVectors(_a, _b);
    if (_n.lengthSq() < 1e-14) return;
    _c.set((a[0] + b[0] + c[0]) / 3 - ref[0], (a[1] + b[1] + c[1]) / 3 - ref[1], (a[2] + b[2] + c[2]) / 3 - ref[2]);
    if (_n.dot(_c) < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; [sb, sc] = [sc, sb]; }
    for (const [v, t, s] of [[a, ua, sa], [b, ub, sb], [c, uc, sc]]) {
      this.p.push(v[0], v[1], v[2]);
      const [x0, y0, w, h] = this.tile === 'flat' ? [3, 35, 1, 1] : this.tile === 'knit' ? [32, 32, 32, 8] : this.tile === 'curl' ? [32, 0, 32, 32] : [0, 0, 32, 32];
      this.u.push((x0 + clamp(t[0], 0.002, 0.998) * w) / AW, (y0 + clamp(t[1], 0.002, 0.998) * h) / AH);
      this.c.push(this.col.r * s, this.col.g * s, this.col.b * s);
    }
  }
  quad(a, b, c, d, ua, ub, uc, ud, s, ref) { // a-b on one edge, c-d on the opposite one (a-c and b-d are sides)
    this.tri(a, c, b, ua, uc, ub, s[0], s[2], s[1], ref); this.tri(b, c, d, ub, uc, ud, s[1], s[2], s[3], ref);
  }
  /** Any small geometry (convex around its own centre), flat colour. */
  geo(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shade = 1) {
    const src = g.index ? g.toNonIndexed() : g, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    src.applyMatrix4(m); const P = src.attributes.position, old = this.tile; this.tile = old === 'hair' || old === 'curl' ? old : 'flat';
    for (let i = 0; i < P.count; i += 3) {
      const v = [0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k)]);
      this.tri(v[0], v[1], v[2], [0.2, 0.7], [0.5, 0.4], [0.7, 0.7], shade, shade * 0.92, shade, [x, y, z]);
    }
    this.tile = old; g.dispose(); if (src !== g) src.dispose(); return this;
  }
  get empty() { return !this.p.length; }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); this.mark(null);
    const m = new THREE.Mesh(g, material); m.userData.items = this.marks.filter((q) => q.b > q.a); return m;
  }
}

/** Piecewise-linear table lookup: [[x, y], ...]. */
function curve(t, x) {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const [x0, y0] = t[i - 1], [x1, y1] = t[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return t[t.length - 1][1];
}

/** Hairline: how far down the hair reaches (uy on the unit skull) for each azimuth in degrees (0 front, 90 ear). */
const line = (front, { corner = front - 0.06, temple = 0.5, burn = 0.02, ear = 0.2, nape = -0.5 } = {}) =>
  [[0, front], [30, corner], [45, corner - 0.04], [60, temple], [68, burn + 0.06], [75, burn], [86, ear], [105, ear - 0.03], [120, -0.2], [140, nape + 0.03], [180, nape]];

/** Head point: azimuth (deg), height uy, distance off the skin. */
function at(S, az, uy, off) {
  const s = Math.sqrt(Math.max(0, 1 - uy * uy)), ux = Math.sin(az * RAD) * s, uz = Math.cos(az * RAD) * s;
  S(ux, uy, uz, _a);
  return [_a.x + ux * off, _a.y + uy * off + CY, _a.z + uz * off];
}

/**
 * A cap of hair (or cloth) following the skull from the crown to the hairline.
 * line: table; vol(az, t) = thickness in metres (t: 0 crown .. 1 hairline); edge: thickness at the hairline;
 * clump: relief of the locks; zig: how ragged the hairline is; twist: degrees the locks sweep round on the way up.
 */
function shell(B, S, rng, o) {
  const cols = o.cols ?? 24, rows = o.rows ?? 5, P = [], shade = [];
  const edge = o.edge ?? 0.003, clump = o.clump ?? 0.004, zig = o.zig ?? 0.05;
  const T = rows === 5 ? [0.0, 0.3, 0.55, 0.78, 0.93, 1] : Array.from({ length: rows + 1 }, (_, i) => i / rows);
  const jit = Array.from({ length: cols }, () => rng() - 0.5), jit2 = Array.from({ length: cols }, () => rng() - 0.5);
  for (let i = 0; i <= T.length; i++) { // last row = the underside, tucked into the skin
    const t = T[Math.min(i, T.length - 1)], under = i === T.length, row = [], sh = [];
    for (let j = 0; j < cols; j++) {
      const az0 = (j / cols) * 360 - 180, m = Math.abs(az0);
      let lim = curve(o.line, m); if (o.lineAdd) lim += o.lineAdd(az0);
      if (m < 62 || m > 125) lim += (j % 2 ? 1 : -1) * zig * 0.5 + jit[j] * zig;
      const ph = Math.acos(clamp(lim, -1, 1)) * t, az = az0 + (o.twist || 0) * (1 - t);
      let v = o.vol(az0, t);
      v += clump * ((j % 2 ? 1 : -0.6) + jit2[j]) * Math.sin(Math.PI * Math.min(1, t * 1.02));
      if (o.bump) v += o.bump * (rng() - 0.5) * 2 * (t < 0.96 ? 1 : 0.3);
      if (t >= 1) v = (typeof edge === 'function' ? edge(az0) : edge) * (1 + jit2[j] * 0.5); else if (t > 0.9 && !o.full) v = Math.min(v, Math.max(edge * 1.8, v * 0.75));
      if (under) v = -0.006;
      const p = at(S, az, Math.cos(ph), v);
      if (o.warp) o.warp(p, az0, t);
      row.push(p);
      let k = (o.light ?? 1) * (0.94 + 0.12 * (j % 2) + 0.14 * jit2[j]) * (0.8 + 0.28 * clamp((p[1] - 0.04) / 0.2, 0, 1));
      if (under) k *= 0.6; if (o.tint) k *= o.tint(p, az0, t);
      sh.push(k);
    }
    P.push(row); shade.push(sh);
  }
  const ref = [0, CY, -0.004];
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < cols; j++) {
    const n = (j + 1) % cols, u0 = (j % 6) / 6, u1 = u0 + 1 / 6, v0 = 1 - T[Math.min(i, T.length - 1)], v1 = 1 - T[Math.min(i + 1, T.length - 1)];
    const under = i === P.length - 2, r = under ? [P[i][j][0] * 0.98, P[i][j][1] + 0.03, P[i][j][2] * 0.98] : ref;
    B.quad(P[i][j], P[i][n], P[i + 1][j], P[i + 1][n], [u0, v0], [u1, v0], [u0, v1], [u1, v1], [shade[i][j], shade[i][n], shade[i + 1][j], shade[i + 1][n]], r);
  }
  return P;
}

/**
 * A lock: a flat ridged ribbon through points [x, y, z] (nrm = outward direction at each point).
 * w = width profile, d = thickness; closed underneath, pointed (or blunt) at the end.
 */
function ribbon(B, pts, nrm, w, d, { shade = 1, u = 0, vTop = 1 } = {}) {
  const n = pts.length, sec = [];
  for (let i = 0; i < n; i++) {
    const p = _a.fromArray(pts[Math.max(0, i - 1)]).clone(), q = _b.fromArray(pts[Math.min(n - 1, i + 1)]).clone();
    const tan = q.sub(p).normalize(), out = new THREE.Vector3().fromArray(nrm[i]).normalize(), side = new THREE.Vector3().crossVectors(tan, out).normalize();
    const c = pts[i], hw = w[i] / 2, th = Array.isArray(d) ? d[i] : d;
    const pt = (s, o) => [c[0] + side.x * hw * s + out.x * o, c[1] + side.y * hw * s + out.y * o, c[2] + side.z * hw * s + out.z * o];
    sec.push([pt(-1, 0), pt(-0.25, th), pt(1, th * 0.25), pt(0, -th * 0.6)]);
  }
  for (let i = 0; i < n - 1; i++) {
    const v0 = vTop * (1 - i / (n - 1)), v1 = vTop * (1 - (i + 1) / (n - 1)), k0 = shade * (1 - 0.12 * (i / n)), k1 = shade * (1 - 0.12 * ((i + 1) / n));
    const ref = pts[i].map((v, k) => (v + pts[i + 1][k]) / 2);
    for (let s = 0; s < 4; s++) {
      const e = (s + 1) % 4, f = [1.02, 0.9, 0.62, 0.62][s], uu = [u, u + 0.12, u + 0.24, u + 0.12];
      B.quad(sec[i][s], sec[i][e], sec[i + 1][s], sec[i + 1][e], [uu[s], v0], [uu[e], v0], [uu[s], v1], [uu[e], v1], [k0 * f, k0 * f, k1 * f, k1 * f], ref);
    }
  }
  for (const [i, k] of [[0, 1], [n - 1, 0.8]]) {
    const r = pts[i === 0 ? 1 : n - 2];
    B.quad(sec[i][0], sec[i][1], sec[i][3], sec[i][2], [u, 0.5], [u + 0.1, 0.5], [u, 0.4], [u + 0.1, 0.4], [k * shade, k * shade, k * shade, k * shade], r);
  }
}
/** A lock lying on the head: points [azimuth, uy, offset]. */
function lock(B, S, dirs, w, d = 0.008, o = {}) {
  const pts = dirs.map((q) => at(S, q[0], q[1], q[2]));
  const nrm = dirs.map(([az, uy]) => { const s = Math.sqrt(1 - uy * uy); return [Math.sin(az * RAD) * s, uy, Math.cos(az * RAD) * s]; });
  const W = Array.isArray(w) ? w : dirs.map((_, i) => w * [0.85, 1, 0.9, 0.55, 0.3][Math.round(i * 4 / (dirs.length - 1))]);
  ribbon(B, pts, nrm, W, d, o);
}

/** Loose hair down the back: a curved sheet with thickness and ragged locks at the end. */
function curtain(B, rng, { from = 112, len = 0.3, top = 0.16, r = 1.13, wave = 0, taper = 0.9, cols = 12, rows = 6, sideLen = null }) {
  const span = 360 - from * 2, out = [], inn = [], L = [];
  for (let j = 0; j <= cols; j++) {
    const e = Math.abs(j / cols - 0.5) * 2;
    L.push((sideLen == null ? len : len + (sideLen - len) * e * e) + (rng() - 0.5) * 0.02 + (j % 2 ? 0.014 : -0.012));
  }
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, ro = [], ri = [];
    for (let j = 0; j <= cols; j++) {
      const az = (from + span * (j / cols)) * RAD, y = top - (top + L[j]) * t;
      const w = 1 + (taper - 1) * Math.max(0, t - 0.3) / 0.7, ridge = (j % 2 ? 0.006 : -0.003) + (wave ? wave * Math.sin(t * 11 + j * 1.3) : 0);
      const tuck = y > CY ? -0.02 * (y - CY) / 0.05 : 0;
      const rx = (0.104 * r + ridge + tuck) * w, rz = 0.118 * r + ridge + tuck - 0.006 * t, wx = wave ? wave * 0.9 * Math.sin(t * 9 + 1) * (j < cols / 2 ? 1 : -1) : 0;
      const th = i === rows ? 0.004 : 0.02;
      ro.push([Math.sin(az) * rx + wx, y, Math.cos(az) * rz - 0.004]);
      ri.push([Math.sin(az) * (rx - th) + wx, y + (i === rows ? 0.012 : 0), Math.cos(az) * (rz - th) - 0.004]);
    }
    out.push(ro); inn.push(ri);
  }
  const q = (A, i, j, k, ref) => B.quad(A[i][j], A[i][j + 1], A[i + 1][j], A[i + 1][j + 1], [(j % 6) / 6, 1 - i / rows], [(j % 6 + 1) / 6, 1 - i / rows], [(j % 6) / 6, 1 - (i + 1) / rows], [(j % 6 + 1) / 6, 1 - (i + 1) / rows],
    [k * (0.96 + 0.1 * (j % 2)), k * (1.06 - 0.1 * (j % 2)), k * 0.94, k * 0.94], ref);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const m = out[i][j];
    q(out, i, j, 1 - 0.14 * i / rows, [0, m[1], 0]);
    q(inn, i, j, 0.55, [m[0] * 3, m[1], m[2] * 3]);
  }
  for (let i = 0; i < rows; i++) for (const j of [0, cols]) { // close the two side edges
    const o = out[i][j], n = inn[i][j], o2 = out[i + 1][j], n2 = inn[i + 1][j];
    B.quad(o, n, o2, n2, [0.1, 0.8], [0.3, 0.8], [0.1, 0.4], [0.3, 0.4], [0.8, 0.7, 0.8, 0.7], [o[0], o[1], o[2] - 0.1]);
  }
  for (let j = 0; j < cols; j++) B.quad(out[rows][j], out[rows][j + 1], inn[rows][j], inn[rows][j + 1], [0.1, 0.1], [0.3, 0.1], [0.1, 0], [0.3, 0], [0.6, 0.6, 0.6, 0.6], [out[rows][j][0], 1, out[rows][j][2]]);
}

/** Rope of hair (ponytail, braid): ellipse sections along a path; bead = plaited bulges. */
function rope(B, path, radius, { sides = 6, bead = 0, flat = 1, end = 0.25 } = {}) {
  const sec = [], n = path.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), k = bead ? 1 - bead * (i % 2) : 1, r = radius(t) * k * (i === n - 1 ? end : 1), row = [];
    for (let s = 0; s < sides; s++) { const a = (s + (bead ? (i >> 1) % 2 * 0.5 : 0)) / sides * Math.PI * 2; row.push([path[i][0] + Math.cos(a) * r, path[i][1], path[i][2] + Math.sin(a) * r * flat]); }
    sec.push(row);
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) {
    const e = (s + 1) % sides, k = bead ? (i % 2 ? 0.8 : 1.08) : 1.02 - 0.15 * i / n, v0 = 1 - i / (n - 1), v1 = 1 - (i + 1) / (n - 1), u = (s % 4) / 4;
    B.quad(sec[i][s], sec[i][e], sec[i + 1][s], sec[i + 1][e], [u, v0], [u + 0.25, v0], [u, v1], [u + 0.25, v1], [k, k, k, k], path[i].map((v, q) => (v + path[i + 1][q]) / 2));
  }
}

// ---------------------------------------------------------------- styles
const STYLES = {
  // --- short cuts
  crop(c) { // short and neat, a little longer on top
    shell(c.B, c.S, c.rng, { line: line(0.72), clump: 0.003, vol: (az, t) => 0.006 + 0.009 * Math.max(0, 1 - t * 1.05) + (Math.abs(az) < 50 ? 0.004 * (1 - t) : 0) });
    for (const [a, w] of [[-32, 0.034], [-12, 0.036], [10, 0.036], [30, 0.032]]) lock(c.B, c.S, [[a + 6, 0.94, 0.014], [a + 2, 0.86, 0.016], [a, 0.76, 0.012], [a - 4, 0.66, 0.003]], w, 0.007, { u: c.rng() * 0.7, shade: 1.04 });
  },
  buzz(c) { shell(c.B, c.S, c.rng, { line: line(0.74, { ear: 0.22, nape: -0.42 }), cols: 24, rows: 4, clump: 0.0008, zig: 0.02, edge: 0.0015, light: 0.92, vol: () => 0.004 }); },
  side(c) { // side part, combed over
    const p0 = 0.045 * c.dir;
    const dip = (p) => (p[1] > CY + 0.07 && p[2] > -0.06 ? Math.exp(-(((p[0] - p0) / 0.013) ** 2)) : 0);
    shell(c.B, c.S, c.rng, { line: line(0.74, { corner: 0.7 }), clump: 0.003, twist: 26 * c.dir,
      vol: (az, t) => { const s = az * c.dir; return 0.007 + (s < 25 && s > -110 ? 0.016 : 0.005) * Math.sin(Math.PI * clamp(t * 0.75 + 0.2, 0, 1)); },
      warp: (p) => { const d = dip(p); p[1] -= 0.006 * d; }, tint: (p) => 1 - 0.4 * dip(p) });
    for (const [a, l] of [[14, 0], [-4, 0], [-22, 0.02], [-40, 0.05]]) // the sweep over the forehead
      lock(c.B, c.S, [[(a + 26) * c.dir, 0.93, 0.013], [(a + 14) * c.dir, 0.87, 0.021], [(a + 2) * c.dir, 0.78, 0.018], [(a - 10) * c.dir, 0.68 - l, 0.005]], 0.036, 0.008, { u: c.rng() * 0.7, shade: 1.06 });
  },
  slick(c) { // combed straight back
    shell(c.B, c.S, c.rng, { line: line(0.76, { corner: 0.66 }), clump: 0.004, zig: 0.03, vol: (az, t) => 0.007 + (Math.abs(az) < 60 ? 0.012 * Math.sin(Math.PI * clamp(t, 0, 0.97)) : 0.002) });
  },
  messy(c) { // unbrushed: tufts in every direction, fringe over the forehead
    shell(c.B, c.S, c.rng, { line: line(0.7, { nape: -0.56 }), clump: 0.007, zig: 0.12, twist: 18 * c.dir, vol: (az, t) => 0.011 + 0.01 * Math.sin(Math.PI * clamp(t, 0, 0.95)) });
    const s = c.dir;
    for (const [a, len, w] of [[-44, 0.1, 0.034], [-26, 0.16, 0.036], [-8, 0.2, 0.04], [12, 0.15, 0.036], [32, 0.08, 0.034]])
      lock(c.B, c.S, [[(a + 16) * s, 0.93, 0.016], [(a + 9) * s, 0.85, 0.024], [(a + 2) * s, 0.74, 0.019], [(a - 7) * s, 0.74 - len, 0.005]], w, 0.009, { u: c.rng() * 0.7, shade: 1.05 });
    for (const [a, uy, lift] of [[60, 0.86, 0.034], [140, 0.9, 0.036], [-130, 0.84, 0.034], [-70, 0.8, 0.03], [180, 0.72, 0.03], [100, 0.55, 0.026], [-105, 0.5, 0.026]])
      lock(c.B, c.S, [[a - 20, uy, 0.008], [a - 4, uy - 0.03, 0.02], [a + 14, uy - 0.1, lift]], [0.036, 0.032, 0.008], 0.01, { u: c.rng() * 0.7, shade: 1.08 });
  },
  curly(c) {
    c.B.tile = 'curl';
    shell(c.B, c.S, c.rng, { line: line(0.68, { nape: -0.5 }), clump: 0.005, zig: 0.09, bump: 0.006, edge: 0.007, vol: (az, t) => 0.016 + 0.012 * Math.sin(Math.PI * clamp(t, 0, 0.96)) });
    for (const [a, uy] of [[-34, 0.72], [-12, 0.68], [12, 0.7], [34, 0.74], [58, 0.62], [-58, 0.6], [0, 0.93], [90, 0.8], [-90, 0.8], [180, 0.8]]) {
      const p = at(c.S, a, uy, 0.012 + c.rng() * 0.006); c.B.geo(new THREE.IcosahedronGeometry(0.017 + c.rng() * 0.006, 0), p[0], p[1], p[2], c.rng() * 3, c.rng() * 3, 0, 0.95 + c.rng() * 0.2);
    }
  },
  afro(c) {
    c.B.tile = 'curl';
    shell(c.B, c.S, c.rng, { line: line(0.7, { ear: 0.1, burn: 0, nape: -0.55 }), cols: 24, rows: 6, clump: 0.002, zig: 0.03, bump: 0.004, edge: 0.012, vol: (az, t) => 0.02 + 0.036 * Math.sin(Math.PI * clamp(0.25 + t * 0.7, 0, 1)) });
  },
  balding(c) { // horseshoe of hair, bare crown
    band(c, 0.42, 0.011);
    for (const s of [-1, 1]) lock(c.B, c.S, [[s * 84, 0.42, 0.004], [s * 96, 0.2, 0.017], [s * 108, -0.02, 0.012]], [0.03, 0.045, 0.015], 0.009, { u: 0.3 });
  },
  receding(c) { // deep temples, thin on top
    shell(c.B, c.S, c.rng, { line: [[0, 0.86], [15, 0.84], [30, 0.95], [45, 0.93], [60, 0.7], [68, 0.12], [75, 0.0], [86, 0.2], [105, 0.17], [120, -0.2], [180, -0.48]], clump: 0.0025, zig: 0.03, vol: (az, t) => 0.006 + 0.004 * (1 - t) });
  },
  // --- longer cuts
  bob(c) { // chin length, tucked under, soft fringe
    shell(c.B, c.S, c.rng, { line: line(0.72, { temple: 0.2, burn: -0.3, ear: -0.62, nape: -0.74 }).map(([x, y]) => (x === 68 ? [68, -0.45] : x === 75 ? [74, -0.7] : x > 80 ? [x, -0.76] : [x, y])),
      rows: 6, edge: 0.016, clump: 0.004, zig: 0.05, vol: (az, t) => 0.012 + 0.012 * Math.sin(Math.PI * clamp(t * 0.9, 0, 1)), warp: (p, az, t) => { if (Math.abs(az) > 66 && t > 0.7) { p[0] *= 1.0 + 0.3 * (t - 0.7); p[1] -= 0.022 * (t - 0.7) / 0.3; if (Math.abs(az) > 120) p[2] -= 0.008 * (t - 0.7) / 0.3; } } });
    c.fringe(0.5);
  },
  long(c) { top(c); c.fringe(c.parted ? 0 : 0.52); const L = c.len ?? 0.25; hang(c, { len: L }); },
  wavy(c) { top(c, 0.004); c.fringe(0); const L = c.len ?? 0.22; hang(c, { len: L, wave: 0.009, r: 1.15 }); },
  ponytail(c) {
    pulled(c); if (c.parted) wisps(c); else c.fringe(0.52); const z = -0.128, H = c.H;
    c.B.tile = 'flat'; c.B.color(c.band); c.B.geo(new THREE.CylinderGeometry(0.02, 0.02, 0.018, 6), 0, 0.182, z - 0.006, 1.1, 0, 0); c.B.color(c.hex); c.B.tile = 'hair';
    c.pivot.set(0, 0.18, z);
    rope(H, [[0, 0.192, z + 0.03], [0, 0.192, z - 0.012], [0, 0.17, z - 0.034], [0, 0.12, z - 0.038], [0, 0.05, z - 0.03], [0.004, -0.02, z - 0.02], [0.006, -0.07, z - 0.016]], (t) => 0.02 + 0.018 * Math.sin(Math.PI * clamp(t * 0.8 + 0.12, 0, 1)), { sides: 7, flat: 0.75 });
  },
  bun(c) {
    pulled(c);
    c.B.geo(new THREE.IcosahedronGeometry(0.04, 1).scale(1.1, 0.95, 0.85), 0, 0.262, -0.082, 0.9, 0, 0, 1.02);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; ribbon(c.B, [[Math.cos(a) * 0.012, 0.302, -0.09 + Math.sin(a) * 0.012], [Math.cos(a + 0.5) * 0.034, 0.293, -0.088 + Math.sin(a + 0.5) * 0.032], [Math.cos(a + 1.1) * 0.045, 0.268, -0.084 + Math.sin(a + 1.1) * 0.043]], [[0, 1, 0], [Math.cos(a + 0.5), 0.6, Math.sin(a + 0.5)], [Math.cos(a + 1.1), 0, Math.sin(a + 1.1)]], [0.012, 0.022, 0.018], 0.005, { shade: 1.05, u: i * 0.15 }); }
    c.B.tile = 'flat'; c.B.color(c.band); c.B.geo(new THREE.CylinderGeometry(0.032, 0.036, 0.012, 7), 0, 0.236, -0.07, -0.45, 0, 0); c.B.color(c.hex); c.B.tile = 'hair';
    wisps(c);
  },
  braids(c) { // two plaits from behind the ears, over the front of the shoulders
    pulled(c, true); c.fringe(0.5);
    c.pivot.set(0, 0.1, -0.02);
    for (const s of [-1, 1]) {
      const path = []; for (let i = 0; i <= 12; i++) { const t = i / 12; path.push([s * (0.088 + 0.04 * Math.min(1, t * 4) - 0.006 * t), 0.112 - 0.29 * t, -0.05 + 0.165 * Math.min(1, Math.max(0, t - 0.08) * 1.6) * (1 - 0.1 * t)]); }
      rope(c.H, path, (t) => 0.021 - 0.005 * t, { bead: 0.3, sides: 5 });
      const e = path[12]; c.H.tile = 'flat'; c.H.color(c.band); c.H.geo(new THREE.BoxGeometry(0.036, 0.018, 0.036), path[2][0], path[2][1], path[2][2], 0.3, 0.5, 0); c.H.geo(new THREE.BoxGeometry(0.026, 0.014, 0.026), e[0], e[1] + 0.008, e[2], 0, 0.6, 0);
      c.H.color(c.hex); c.H.tile = 'hair'; ribbon(c.H, [e, [e[0], e[1] - 0.025, e[2] + 0.002], [e[0], e[1] - 0.05, e[2]]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]], [0.02, 0.028, 0.01], 0.01, { u: 0.5 });
    }
  },
  // --- headwear
  helmet(c) {
    const h = c.o.helmetColor ?? 0xb08f2a;
    c.B.mark('under'); band(c, 0.3, 0.007); c.B.mark('hat');
    c.B.tile = 'flat'; c.B.color(h);
    shell(c.B, c.S, c.rng, { line: [[0, 0.52], [180, 0.4]], cols: 16, rows: 5, clump: 0, zig: 0, edge: 0.024, light: 1.02, vol: (az, t) => 0.024 + 0.006 * (1 - t) });
    const brim = (r0, r1, y0, y1) => ringPlate(c.B, 16, (a) => { const f = Math.max(0, Math.cos(a)); return [[Math.sin(a) * r0, y0, Math.cos(a) * r0 * 1.03], [Math.sin(a) * (r1 + 0.002), y1 - 0.006 * f, Math.cos(a) * (r1 + 0.03 * f * f)]]; }, 0.007);
    brim(0.102, 0.142, 0.199, 0.178);
    for (const x of [-0.034, 0, 0.034]) ridge(c, x, 0.031, x ? 0.012 : 0.02, 1.08);
    c.B.color(0x2e2c26); for (const s of [-1, 1]) lock(c.B, c.S, [[s * 70, 0.35, 0.006], [s * 72, 0, 0.004], [s * 62, -0.45, 0.004], [s * 40, -0.8, 0.004], [s * 5, -0.96, 0.006]], [0.011, 0.011, 0.011, 0.011, 0.011], 0.003); // chin strap
  },
  cap(c) {
    const col = c.o.capColor ?? 0x33372c, dark = new THREE.Color(col).multiplyScalar(0.72);
    c.B.mark('under'); band(c, 0.36, 0.009); c.B.mark('hat');
    c.B.tile = 'flat'; c.B.color(col);
    shell(c.B, c.S, c.rng, { line: [[0, 0.62], [60, 0.55], [180, 0.36]], cols: 18, rows: 5, clump: 0, zig: 0, edge: 0.012, vol: (az, t) => 0.013 + (Math.abs(az) < 70 ? 0.01 * Math.sin(Math.PI * t) : 0.004), tint: (p, az) => (Math.round((az + 180) / 20) % 3 ? 1 : 0.86) });
    c.B.color(dark); // curved peak following the forehead
    const N = 8, P = []; for (let i = 0; i <= N; i++) { const a = (-56 + 112 * i / N) * RAD, k = Math.cos(a * 1.55); const q = at(c.S, a / RAD, 0.6, 0.011); P.push([q, [Math.sin(a) * 0.118, q[1] - 0.004 - 0.014 * (1 - k) - 0.012, q[2] + 0.012 + 0.078 * Math.max(0, k)]]); }
    plate(c.B, P, 0.007);
    c.B.geo(new THREE.CylinderGeometry(0.008, 0.01, 0.007, 6), 0, CY + HH + 0.02, 0);
    if (c.o.capBadge !== false) { const q = at(c.S, 0, 0.8, 0.022); c.B.color(c.o.capBadge ?? 0x8a8468); c.B.geo(new THREE.BoxGeometry(0.036, 0.024, 0.006), 0, q[1] + 0.001, q[2] + 0.001, -0.62, 0, 0); }
  },
  beanie(c) {
    const col = c.o.capColor ?? 0x4a3a34;
    c.B.mark('under'); band(c, 0.3, 0.012); if (c.fem) { top(c, 0, 0.45); hang(c, { len: c.len ?? 0.12, r: 1.06 }); } else c.fringe(0.55, 0.64); c.B.mark('hat');
    c.B.tile = 'knit'; c.B.color(col);
    shell(c.B, c.S, c.rng, { line: [[0, 0.62], [90, 0.4], [180, 0.12]], cols: 18, rows: 5, clump: 0.002, zig: 0, edge: 0.013, vol: (az, t) => 0.016 + 0.012 * (1 - t) });
    shell(c.B, c.S, c.rng, { line: [[0, 0.6], [90, 0.38], [180, 0.1]], cols: 18, rows: 5, clump: 0, zig: 0, edge: 0.019, light: 0.86, vol: (az, t) => (t < 0.7 ? 0.004 : 0.021) }); // turned-up cuff
  },
  hood(c) { // the hood of the sweatshirt, up
    const col = c.o.capColor ?? c.o.shirt ?? 0x4a4e4a;
    c.fringe(0.52, 0.72); shell(c.B, c.S, c.rng, { line: line(0.7), vol: () => 0.006, rows: 3, cols: 18 });
    c.B.tile = 'flat'; c.B.color(col);
    const L = [[0, 0.7], [30, 0.62], [48, 0.36], [58, 0], [62, -0.45], [66, -0.9], [180, -0.96]];
    const P = shell(c.B, c.S, c.rng, { line: L, cols: 24, rows: 6, clump: 0.002, zig: 0, edge: 0.026, vol: (az, t) => 0.022 + 0.014 * Math.sin(Math.PI * clamp(t, 0, 1)) + (Math.abs(az) > 140 ? 0.014 * (1 - t) : 0), warp: (p, az, t) => { if (Math.abs(az) > 62 && t > 0.75) { const k = (t - 0.75) / 0.25; p[1] = Math.max(p[1], -0.028) - 0.012 * k; p[0] += Math.sign(p[0]) * 0.02 * k; if (Math.abs(az) > 110) p[2] -= 0.03 * k; } } });
    c.B.color(new THREE.Color(col).multiplyScalar(0.5)); void P;
  },
};
/** Ring / strip plates: rows of [inner, outer] points given a thickness. */
function plate(B, P, th, close = false) {
  const n = P.length, d = (p) => [p[0], p[1] - th, p[2]];
  for (let i = 0; i < n - (close ? 0 : 1); i++) {
    const a = P[i], b = P[(i + 1) % n], up = [a[0][0], -9, a[0][2]], dn = [a[0][0], 9, a[0][2]], one = [1.05, 1.05, 1, 1], z = [0, 0];
    B.quad(a[0], b[0], a[1], b[1], z, z, z, z, one, up);
    B.quad(d(a[0]), d(b[0]), d(a[1]), d(b[1]), z, z, z, z, [0.5, 0.5, 0.6, 0.6], dn);
    B.quad(a[1], b[1], d(a[1]), d(b[1]), z, z, z, z, [0.85, 0.85, 0.75, 0.75], [0, a[1][1], 0]);
  }
}
const ringPlate = (B, n, f, th) => plate(B, Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2)), th, true);
function wisps(c) { // loose locks framing the face when the hair is tied back
  for (const s of [-1, 1]) lock(c.B, c.S, [[s * 22, 0.8, 0.008], [s * 46, 0.66, 0.012], [s * 60, 0.35, 0.012], [s * 65, 0, 0.012], [s * 62, -0.32, 0.009], [s * 57, -0.5, 0.005]], [0.022, 0.028, 0.024, 0.02, 0.015, 0.004], 0.007, { u: 0.2 + 0.3 * (s + 1), shade: 1.08 });
}
function ridge(c, x, off, w, k) { // raised rib running front to back over the helmet
  const pts = [], nrm = [];
  for (const d of [-42, -20, 0, 22, 44]) { const uy = Math.cos(d * RAD), uz = -Math.sin(d * RAD), q = Math.sqrt(1 - (x / 0.11) ** 2), h = off - 0.012 * (Math.abs(d) / 44) ** 2; c.S(x / 0.11, uy * q, uz * q, _a); pts.push([x, _a.y + CY + uy * h, _a.z + uz * h]); nrm.push([0, uy, uz]); }
  ribbon(c.B, pts, nrm, pts.map(() => w), 0.007, { shade: k });
}
/** Hair only round the back and sides, from the hairline up to height `up` (under hats, or a bald crown). */
function band(c, up, v) {
  const L = line(0.72, { nape: -0.5 }), cols = 18, R = 4, P = [];
  for (let i = 0; i <= R + 1; i++) { const row = []; for (let j = 0; j <= cols; j++) {
    const az = 68 + (224 * j) / cols, m = az > 180 ? 360 - az : az, lo = curve(L, m), t = Math.min(1, i / R), uy = up + (lo - up) * t;
    row.push(at(c.S, az, clamp(uy, -0.95, 0.95), i > R ? -0.005 : i === 0 ? 0 : v * (i === R ? 0.4 : 1) + (j % 2 ? 0.002 : -0.001))); } P.push(row); }
  for (let i = 0; i <= R; i++) for (let j = 0; j < cols; j++) { const k = 1.02 - 0.08 * i + 0.06 * (j % 2), v0 = 0.85 - i * 0.18, v1 = v0 - 0.18;
    c.B.quad(P[i][j], P[i][j + 1], P[i + 1][j], P[i + 1][j + 1], [(j % 6) / 6, v0], [(j % 6 + 1) / 6, v0], [(j % 6) / 6, v1], [(j % 6 + 1) / 6, v1], [k, k, k, k], [0, CY, 0]); }
}
const overEar = (az) => Math.max(0, 1 - Math.abs(Math.abs(az) - 92) / 34);
/** Top of long hair: covers the ears, middle or side part. */
function top(c, bump = 0, k = 1) { // k < 1: flattened under a hat
  const p0 = 0.022 * c.dir;
  const dip = (p) => (p[1] > CY + 0.07 && p[2] > -0.05 ? Math.exp(-(((p[0] - p0) / 0.011) ** 2)) : 0);
  shell(c.B, c.S, c.rng, { line: [[0, 0.76], [15, 0.72], [30, 0.62], [45, 0.42], [56, 0.12], [64, -0.12], [72, -0.3], [180, -0.3]], rows: 6, full: true, edge: (az) => 0.013 + 0.012 * overEar(az), clump: 0.004, bump, zig: 0.02,
    vol: (az, t) => k * (0.011 + 0.01 * Math.sin(Math.PI * clamp(t * 0.95, 0, 1))) + 0.012 * overEar(az) * clamp(t * 2 - 1, 0, 1), warp: (p) => { p[1] -= 0.006 * k * dip(p); }, tint: (p) => 1 - 0.4 * dip(p) });
}
/** Loose lengths: a sheet down the back plus a lock over the front of each shoulder. */
function hang(c, { len, wave = 0, r = 1.12 }) {
  c.pivot.set(0, 0.1, -0.03);
  curtain(c.H, c.rng, { from: 96, top: 0.15, len, wave, r, sideLen: Math.min(len, 0.065), taper: 0.94 });
  for (const s of [-1, 1]) for (const [x, z, w, l] of [[0.112, 0.012, 0.05, Math.min(len, 0.07)], [0.1, 0.045, 0.044, len * 0.85]]) {
    const pts = [], nrm = [], W = [], n = 7, over = l > 0.08;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 0.13 - (0.13 + l) * t; pts.push([s * (x + 0.004 * Math.sin(t * 3) - (over ? 0.012 * t : 0)) + (wave ? wave * 0.8 * Math.sin(t * 9 + s) : 0), y, z + (over ? 0.066 * clamp((0.06 - y) / 0.12, 0, 1) : 0) + (wave ? wave * 0.5 * Math.cos(t * 9) : 0)]); nrm.push([s, 0, over ? 0.3 + t : 0.1]); W.push(w * [0.7, 1, 1.05, 1, 0.9, 0.7, 0.25][i]); }
    ribbon(c.H, pts, nrm, W, 0.014, { u: c.rng() * 0.7, shade: 0.98 });
  }
}
/** Hair pulled back tight (ponytail, bun, plaits). */
function pulled(c, part = false) {
  const dip = (p) => (part && p[1] > CY + 0.03 ? Math.exp(-((p[0] / 0.01) ** 2)) : 0);
  shell(c.B, c.S, c.rng, { line: line(0.75, { corner: 0.7, burn: 0.1, nape: -0.46 }), clump: 0.0035, zig: 0.03, vol: (az, t) => 0.007 + 0.007 * Math.sin(Math.PI * clamp(t, 0, 0.98)), warp: (p) => { p[1] -= 0.003 * dip(p); }, tint: (p) => 1 - 0.4 * dip(p) });
}

/** Beards that stand off the face. The mouth and everything above it stays clear. */
const BEARDS = {
  full(c, long = 0.012) {
    const cols = 14, R = 4, P = [];
    const topL = [[0, -0.6], [18, -0.58], [30, -0.42], [48, -0.28], [62, -0.1], [74, 0.06]];
    for (let i = 0; i <= R; i++) { const row = []; for (let j = 0; j <= cols; j++) {
      const az = -74 + 148 * j / cols, m = Math.abs(az), t = i / R, hi = curve(topL, m), lo = m > 60 ? -0.45 : -0.97, uy = hi + (lo - hi) * t;
      const v = (i === 0 ? 0.001 : (0.006 + long * Math.sin(Math.PI * clamp(t * 0.8, 0, 1)) * (1 - m / 100)) + (j % 2 ? 0.002 : -0.001)); const q = at(c.S, az, uy, v); if (t > 0.6) q[1] -= long * 0.7 * (1 - m / 74); row.push(q); } P.push(row); }
    for (let i = 0; i < R; i++) for (let j = 0; j < cols; j++) c.B.quad(P[i][j], P[i][j + 1], P[i + 1][j], P[i + 1][j + 1], [(j % 6) / 6, 0.7 - i * 0.15], [(j % 6 + 1) / 6, 0.7 - i * 0.15], [(j % 6) / 6, 0.55 - i * 0.15], [(j % 6 + 1) / 6, 0.55 - i * 0.15], [1.04, 1, 0.9, 0.86], [0, CY - 0.05, 0]);
  },
  moustache(c, w = 1) {
    for (const s of [-1, 1]) lock(c.B, c.S, [[s * 1, -0.31, 0.007], [s * 9, -0.33, 0.012], [s * 18 * w, -0.37, 0.009], [s * 25 * w, -0.46, 0.003]], [0.02, 0.022, 0.017, 0.006], 0.007, { u: 0.2 });
  },
};

/** Frames + bridge + arms over the ears. shape: 'square' | 'round'. */
function glasses(c, hex, shape = 'square') {
  const B = c.B; B.tile = 'flat'; B.color(hex);
  const y = CY + 0.0185, z = 0.107, bar = (w, h, d, x, yy, zz, ry = 0, rz = 0) => B.geo(new THREE.BoxGeometry(w, h, d), x, yy, zz, 0, ry, rz);
  for (const s of [-1, 1]) {
    const cx = s * 0.0375, N = shape === 'round' ? 8 : 4, rx = 0.0245, ry = shape === 'round' ? 0.023 : 0.0175;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N + 1 / (2 * N)) * Math.PI * 2, a1 = a0 + Math.PI * 2 / N, k = N === 4 ? 1.414 : 1.05;
      const p = [cx + Math.cos(a0) * rx * k, y + Math.sin(a0) * ry * k], q = [cx + Math.cos(a1) * rx * k, y + Math.sin(a1) * ry * k];
      const zz = z - Math.abs((p[0] + q[0]) / 2) * 0.16;
      bar(Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.004, 0.0046, 0.005, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, zz, 0, Math.atan2(q[1] - p[1], q[0] - p[0]));
    }
    if (c.o.darkLens) bar(rx * 1.9, ry * 1.9, 0.003, cx, y, z - 0.003 - Math.abs(cx) * 0.16, s * 0.16);
    bar(0.004, 0.005, 0.108, s * 0.087, y + 0.004, 0.046, s * -0.32);
  }
  bar(0.02, 0.0046, 0.005, 0, y + 0.004, z + 0.001);
}

/** Style names other files use -> a concrete style (legacy names get some variety from the seed). */
function resolve(style, r) {
  const pick = (a) => a[(r() * a.length) | 0];
  if (style === 'short') return pick(['crop', 'side', 'crop', 'slick', 'receding']);
  if (style === 'swoop') return pick(['messy', 'side', 'messy']);
  return STYLES[style] || style === 'bald' ? style : 'crop';
}

/**
 * Builds everything worn on the head. S = skull shape function. Adds to `head`:
 * one mesh (hair + beard + glasses + hat) and, for loose hair, a swinging pivot. Returns { mesh, swing }.
 */
export function buildHair(head, S, M, opts, traits) {
  const seed = Math.abs(opts.seed ?? 1) | 0, pr = makeRng(seed * 13 + 5); pr(); pr();
  const style = resolve(opts.hairStyle ?? 'short', pr);
  const B = new Build(), H = new Build(), hex = M.hair ? M.hair.color : new THREE.Color(opts.hair ?? 0x3d2c20);
  const c = { B, H, S, o: opts, hex, rng: makeRng(seed + 77), dir: pr() < 0.5 ? -1 : 1, pivot: new THREE.Vector3(), len: opts.hairLen, fem: traits.female,
    parted: pr() < 0.6, band: opts.hairBand ?? 0x5a3a34,
    /** Fringe locks hugging the forehead down to height `to` (0 = swept aside, off the face). */
    fringe(to, from = 0.92) {
      const d = this.dir, B = this.B;
      if (!to) { for (const s of [-1, 1]) lock(B, S, [[s * 8 + d * 11, 0.93, 0.012], [s * 26 + d * 6, 0.84, 0.02], [s * 44, 0.62, 0.018], [s * 58, 0.25, 0.014], [s * 64, -0.12, 0.012]], [0.03, 0.04, 0.04, 0.032, 0.02], 0.008, { u: 0.15 + 0.2 * (s + 1), shade: 1.05 }); return; }
      for (const a of [-46, -28, -10, 9, 27, 45]) { const j = this.rng() * 0.08; lock(B, S, [[a * 0.6 + d * 14, from, 0.012], [a * 0.8 + d * 8, Math.min(0.84, from - 0.02), 0.019], [a + d * 3, Math.min(0.7, from - 0.05), 0.014], [a * 1.06, to + j + 0.05, 0.007], [a * 1.08 - d * 2, to + j - 0.03, 0.003]], [0.034, 0.042, 0.04, 0.034, 0.014], 0.007, { u: this.rng() * 0.7, shade: 1 + this.rng() * 0.12 }); }
    } };
  B.tile = H.tile = 'hair'; B.color(hex); H.color(hex);
  if (style !== 'bald') STYLES[style](c);
  if (opts.maskShell != null) { B.tile = 'flat'; B.color(opts.maskShell); shell(B, S, c.rng, { line: [[0, 0.72], [36, 0.62], [44, 0.1], [50, -0.5], [70, -0.86], [180, -0.92]], cols: 22, rows: 7, clump: 0, zig: 0, edge: 0.004, vol: () => (opts.hairStyle === 'cap' ? 0.004 : 0.009) }); } // (a wrestler's: laced at the back)
  B.mark(null);
  B.tile = 'hair'; B.color(opts.beardColor != null ? opts.beardColor : hex);
  if (opts.beard3d === 'full' || opts.beard3d === 'long') BEARDS.full(c, opts.beard3d === 'long' ? 0.03 : 0.01);
  if (opts.beard3d) BEARDS.moustache(c, opts.beard3d === 'moustache' ? 1.12 : 1);
  if (opts.glasses) { B.mark('glasses'); glasses(c, opts.glasses === true ? 0x2a2622 : opts.glasses, opts.glassesShape || 'square'); B.mark(null); }
  if (opts.headExtra) opts.headExtra(c);
  let mesh = null, swing = null;
  if (B.empty && H.empty) return { mesh, swing, style };
  const m = mat({ map: hairAtlas(), vertexColors: true });
  if (!B.empty) { mesh = B.mesh(m); head.add(mesh); }
  // without the hat (steal.js, only built when somebody takes it): flattened hair, or a scalp that was never grown
  if (mesh && B.marks.some((q) => q.kind === 'hat')) mesh.userData.bare = (scalp) => {
    const n = new Build(), k = { ...c, B: n, H: new Build(), rng: makeRng(seed + 78), parted: true }; n.tile = 'hair'; n.color(hex);
    if (!scalp) { if (c.fem) { top(k, 0, 0.8); k.fringe(0); } else STYLES[seed % 3 ? 'crop' : 'messy'](k); } else {
      n.tile = 'flat'; n.color(0x5e1c14); const R = 22, at0 = (i, off, dy = 0) => { const a = i / R * 360 - 180; return [a, 0.44 + 0.03 * Math.sin(i * 1.7) + dy, off]; };
      for (let i = 0; i < R; i++) lock(n, S, [at0(i, 0.001), at0(i + 0.5, 0.002), at0(i + 1, 0.001)], [0.006, 0.008, 0.006], 0.002); // cut all the way round, and sewn up again
      n.color(0x1c1712); for (let i = 0; i < R; i++) lock(n, S, [at0(i, 0.003, 0.1), at0(i + 0.12, 0.005), at0(i + 0.2, 0.003, -0.11)], [0.0035, 0.0035, 0.0035], 0.003);
    }
    const o = n.mesh(m); return o.geometry;
  };
  if (!H.empty) {
    swing = new THREE.Group(); swing.position.copy(c.pivot);
    const hm = H.mesh(m); hm.geometry.translate(-c.pivot.x, -c.pivot.y, -c.pivot.z); swing.add(hm); head.add(swing);
  }
  return { mesh, swing, style };
}
export { Build as MeshBuild, PAL };
