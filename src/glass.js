// The two door windows as something that can be touched, breathed on, bled on and broken.
//
// Each pane is a grid of small cells with one amount per substance. Nothing is a sticker: src/contact.js works out which
// triangles of whatever is out there are against the glass this frame and prints exactly those, so a palm leaves that palm,
// a claw leaves the line it was dragged along, and a finger through the fog leaves a clear stroke. Then the pane lives on:
// blood runs, breath fades (and stays away longer where grease is), frost creeps, cracks grow with every blow.
//
// Substances: 'blood', 'ichor' (black, thick), 'grime' (dirt), 'grease' (skin), 'scratch', and through their own calls breath(),
// frost(), crack(), gash(). World coordinates in, x to the player's right, y up; the pane is found from x.
import * as THREE from 'three';
import { canvasTex, makeRng } from './psx.js';

export const GW = 120, GH = 270; // cells per window: 3.3 mm
const N = GW * GH, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// a fixed grain so edges break up into pixels instead of blurring
// large soft patches (breath is never an even disc)
const CLOUD = (() => { const r = makeRng(7), W = 14, H = 30, g = Array.from({ length: W * H }, r), a = new Float32Array(N); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = i / 10, y = j / 10, x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0, q = (p, o) => g[Math.min(H - 1, o) * W + Math.min(W - 1, p)]; a[j * GW + i] = (q(x0, y0) * (1 - u) + q(x0 + 1, y0) * u) * (1 - v) + (q(x0, y0 + 1) * (1 - u) + q(x0 + 1, y0 + 1) * u) * v; } return a; })();
const GRAIN = (() => { const r = makeRng(99), a = new Uint8Array(N); for (let i = 0; i < N; i++) a[i] = Math.floor(r() * 256); return a; })();

export function createGlass({ doorL, doorR, WIN }) {
  const S = WIN.w / GW; // m per cell
  const rnd = Math.random;
  const mk = (door) => {
    const L = {}; for (const k of ['blood', 'ichor', 'grime', 'grease', 'scratch', 'crack', 'fog', 'frost', 'wet']) L[k] = new Uint8Array(N);
    const tex = canvasTex(GW, GH, () => {}), g = tex.image.getContext('2d'), img = g.createImageData(GW, GH);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w - 0.02, WIN.h - 0.02), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    { const u = m.geometry.attributes.uv, a = 0.01 / WIN.w, b = 0.01 / WIN.h; for (let i = 0; i < u.count; i++) u.setXY(i, a + u.getX(i) * (1 - 2 * a), b + u.getY(i) * (1 - 2 * b)); } // (the frame covers the first centimetre)
    m.position.set(door.userData.winX, WIN.cy, 0.002); m.renderOrder = 1; m.visible = false; m.name = 'marks'; door.add(m);
    return { door, L, tex, g, img, m, drops: [], cracks: [], dirty: false, any: false, soft: false, t: 0 };
  };
  const panes = [mk(doorL), mk(doorR)];
  const paneAt = (x) => panes[x < 0 ? 0 : 1];
  const left = (P) => P.door.position.x + P.door.userData.winX - WIN.w / 2; // (the doors may be jammed half open)
  const cx = (P, x) => (x - left(P)) / S, cy = (y) => (WIN.y1 - y) / S;
  const inside = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH;
  const touchP = (P) => { P.dirty = P.any = true; };

  function put(P, kind, i, j, a) { // more of it, never less
    if (!inside(i, j)) return; const k = j * GW + i, L = P.L[kind];
    if (a > L[k]) L[k] = a;
    if (kind === 'blood' || kind === 'ichor') P.L.wet[k] = 255;
    if (kind !== 'scratch' && kind !== 'crack') { P.L.fog[k] >>= 3; P.L.frost[k] >>= 1; } else P.L.fog[k] >>= 1; // whatever touches the glass wipes the breath off
  }
  function line(x0, y0, x1, y1, f) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) f(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, i / n); }

  const glass = {
    panes, WIN, S, paneAt,
    /** Middle of the window that x is on, where it is right now. */
    centre: (x) => { const P = paneAt(x); return P.door.position.x + P.door.userData.winX; },
    /** One triangle against the glass: a, b, c = [x, y, depth] (depth: metres behind the outer face). tol: how close counts. */
    tri(kind, a, b, c, tol, amount = 1) {
      const P = paneAt((a[0] + b[0] + c[0]) / 3), X = [cx(P, a[0]), cx(P, b[0]), cx(P, c[0])], Y = [cy(a[1]), cy(b[1]), cy(c[1])], D = [a[2], b[2], c[2]];
      const x0 = Math.max(0, Math.floor(Math.min(...X))), x1 = Math.min(GW - 1, Math.ceil(Math.max(...X))), y0 = Math.max(0, Math.floor(Math.min(...Y))), y1 = Math.min(GH - 1, Math.ceil(Math.max(...Y)));
      if (x1 < x0 || y1 < y0) return 0;
      const den = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(den) < 1e-6) return 0;
      let n = 0;
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const u = ((Y[1] - Y[2]) * (i + 0.5 - X[2]) + (X[2] - X[1]) * (j + 0.5 - Y[2])) / den, v = ((Y[2] - Y[0]) * (i + 0.5 - X[2]) + (X[0] - X[2]) * (j + 0.5 - Y[2])) / den, w = 1 - u - v;
        if (u < -0.02 || v < -0.02 || w < -0.02) continue;
        const d = u * D[0] + v * D[1] + w * D[2]; if (d > tol) continue;
        const press = 1 - Math.max(0, d) / tol; // hard in the middle of the print, thin towards its rim
        const q = (0.35 + 0.65 * press) * amount * 255; if (press < 0.3 && GRAIN[(j * GW + i)] > press * 850) continue;
        put(P, kind, i, j, q); n++;
      }
      if (n) touchP(P); return n;
    },
    /** A point dragged from one place to another (claw, fingertip): width in cells. */
    stroke(kind, xa, ya, xb, yb, width = 1, amount = 1) {
      const P = paneAt(xb); if (paneAt(xa) !== P) return;
      line(cx(P, xa), cy(ya), cx(P, xb), cy(yb), (x, y) => {
        const i = Math.floor(x), j = Math.floor(y);
        if (kind === 'scratch') { // a bright groove, chipped here and there, with a dull edge
          const r = inside(i, j) ? GRAIN[j * GW + i] : 0; put(P, kind, i, j, (r > 18 ? 255 : 120) * amount); if (width > 1) { put(P, kind, i + 1, j, (r > 60 ? 235 : 110) * amount); if (r > 214) put(P, kind, i + (r & 1 ? 2 : -1), j, 130 * amount); }
        } else for (let a = 0; a < width; a++) for (let b = 0; b < width; b++) put(P, kind, i + a - (width >> 1), j + b - (width >> 1), 255 * amount);
      });
      touchP(P);
    },
    /** A fingertip through the breath: clean glass where it went. The breath round it stays for a good while. */
    wipe(xa, ya, xb, yb, width = 4) {
      const P = paneAt(xb), L = P.L; if (paneAt(xa) !== P) return; P.keep = 16;
      line(cx(P, xa), cy(ya), cx(P, xb), cy(yb), (x, y) => { for (let a = 0; a < width; a++) for (let b = 0; b < width; b++) { const i = Math.floor(x) + a - (width >> 1), j = Math.floor(y) + b - (width >> 1); if (inside(i, j)) { const k = j * GW + i; L.fog[k] = 0; L.grease[k] = 0; } } }); touchP(P);
    },
    /** Let it run: n drops start at the lower edge of what was just left round (x, y). */
    run(kind, x, y, r, n = 2) {
      const P = paneAt(x), A = P.L[kind], c = cx(P, x), d = cy(y), R = r / S;
      for (let q = 0, tries = 0; q < n && tries < 40; tries++) {
        const i = Math.round(c + (rnd() * 2 - 1) * R); let j = -1;
        for (let k = Math.min(GH - 2, Math.round(d + R)); k > d - R && k >= 0; k--) if (inside(i, k) && A[k * GW + i] > 120) { j = k; break; }
        if (j < 0 || P.drops.length > 26 || P.drops.some((o) => Math.abs(o.x - i) < 3 && Math.abs(o.y - j) < 14)) continue;
        P.drops.push({ kind, x: i, y: j, v: 0, hold: rnd() * 1.4, left: (kind === 'ichor' ? 60 : 45) + rnd() * 170, w: rnd() < 0.3 ? 3 : 2, s: (kind === 'ichor' ? 11 : 17) + rnd() * 22 }); q++;
      }
    },
    /** Drops flung against the pane from (x, y). */
    spatter(kind, x, y, r = 0.12, n = 14, dir = null) {
      const P = paneAt(x), c = cx(P, x), d = cy(y);
      for (let q = 0; q < n; q++) {
        const a = dir != null ? dir + (rnd() - 0.5) * 1.3 : rnd() * Math.PI * 2, e = Math.sqrt(rnd()) * r / S, i = c + Math.cos(a) * e, j = d - Math.sin(a) * e, s = rnd() < 0.25 ? 2 : rnd() < 0.5 ? 1 : 0, l = 1 + Math.floor(e / 14 * rnd());
        for (let k = 0; k <= l; k++) for (let u = -s; u <= s; u++) for (let w = -s; w <= s; w++) if (u * u + w * w <= s * s + 0.5) put(P, kind, Math.round(i + Math.cos(a) * k + u), Math.round(j - Math.sin(a) * k + w), 255);
      }
      touchP(P);
    },
    /** Breath on the pane: dy = which way it spreads (-1 down: an ordinary face; +1 up: one that hangs upside down). */
    breath(x, y, r = 0.07, a = 0.5, dy = -1) {
      const P = paneAt(x), c = cx(P, x), d = cy(y + dy * r * 0.35), R = r / S, F = P.L.fog;
      for (let j = Math.floor(d - R * 1.5); j <= d + R * 1.5; j++) for (let i = Math.floor(c - R); i <= c + R; i++) {
        if (!inside(i, j)) continue; const k = j * GW + i, e = Math.hypot((i - c) / R, (j - d) / (R * 1.4)) + (CLOUD[k] - 0.5) * 0.7; if (e > 1) continue;
        const wet = P.L.blood[k] | P.L.ichor[k]; if (wet > 60) continue;
        F[k] = Math.min(235, F[k] + Math.min(1, (1 - e) * 1.5) * a * (190 + GRAIN[k] * 0.12) * (P.L.grease[k] > 80 ? 0.35 : 1));
      }
      P.soft = true; touchP(P);
    },
    /** Ice needles growing outwards from (x, y). */
    frost(x, y, r, a = 1) {
      const P = paneAt(x), c = cx(P, x), d = cy(y), R = r / S, F = P.L.frost;
      for (let q = 0; q < 40 * a; q++) {
        let th = Math.floor(rnd() * 6) * Math.PI / 3 + 0.26 + (rnd() - 0.5) * 0.35, e = rnd() * R, i = c + Math.cos(th) * e, j = d + Math.sin(th) * e; const n = 6 + rnd() * R * 0.7;
        for (let k = 0; k < n; k++) { i += Math.cos(th); j += Math.sin(th); const u = Math.round(i), w = Math.round(j); if (!inside(u, w)) break; const z = w * GW + u; F[z] = Math.max(F[z], 245 - k * 5); if (k < n * 0.6 && u + 1 < GW) F[z + 1] = Math.max(F[z + 1], 120 - k * 3); if (rnd() < 0.12) th += rnd() < 0.5 ? Math.PI / 3 : -Math.PI / 3; }
      }
      P.soft = true; touchP(P);
    },
    /** A blow: a star of cracks at the spot, or an old one close by gets worse. k: 0..1. */
    crack(x, y, k = 0.6) {
      const P = paneAt(x), c = clamp(cx(P, x), 6, GW - 7), d = clamp(cy(y), 8, GH - 9);
      let C = P.cracks.find((q) => Math.hypot(q.x - c, q.y - d) < 26);
      if (!C) { if (P.cracks.length >= 4) return; C = { x: c, y: d, rays: [], n: 0 }; const m = 6 + Math.floor(rnd() * 4), a0 = rnd() * 6; for (let i = 0; i < m; i++) C.rays.push({ a: a0 + (i + (rnd() - 0.5) * 0.7) * Math.PI * 2 / m, x: c, y: d, len: 0, pts: [[c, d]] }); P.cracks.push(C); }
      C.n++;
      const A = (i, j, v) => put(P, 'crack', Math.floor(i), Math.floor(j), v);
      for (const r of C.rays) { // each ray wanders on from where it stopped
        let left2 = (7 + rnd() * 26) * (0.4 + k); if (C.n > 1 && rnd() < 0.35) continue;
        while (left2 > 0) { const s = Math.min(left2, 4 + rnd() * 9), a = r.a + (rnd() - 0.5) * 0.7, nx = r.x + Math.cos(a) * s, ny = r.y + Math.sin(a) * s; line(r.x, r.y, nx, ny, (i, j) => { A(i, j, 255); if (rnd() < 0.18) A(i + 1, j, 120); }); r.x = nx; r.y = ny; r.len += s; r.pts.push([nx, ny]); left2 -= s; if (rnd() < 0.14) { const b = a + (rnd() < 0.5 ? 0.9 : -0.9), q = 4 + rnd() * 8; line(nx, ny, nx + Math.cos(b) * q, ny + Math.sin(b) * q, (i, j) => A(i, j, 190)); } }
      }
      const ring = 5 + C.n * 7; // rings between the rays: the more blows, the wider the web
      for (let i = 0; i < C.rays.length; i++) if (rnd() < 0.7) { const at = (r) => { let l = 0; for (let q = 1; q < r.pts.length; q++) { const e = Math.hypot(r.pts[q][0] - r.pts[q - 1][0], r.pts[q][1] - r.pts[q - 1][1]); if (l + e >= ring) { const u = (ring - l) / e; return [r.pts[q - 1][0] + (r.pts[q][0] - r.pts[q - 1][0]) * u, r.pts[q - 1][1] + (r.pts[q][1] - r.pts[q - 1][1]) * u]; } l += e; } return null; }, p = at(C.rays[i]), o = at(C.rays[(i + 1) % C.rays.length]); if (p && o) line(p[0], p[1], o[0], o[1], (a, b) => A(a, b, 215)); }
      for (let q = 0; q < 10 + 16 * k; q++) A(c + (rnd() - 0.5) * 7, d + (rnd() - 0.5) * 7, 150 + rnd() * 105); // powdered where it was hit
      touchP(P);
    },
    /** A blade: a deep, straight cut from (xa, ya) to (xb, yb), splinters along it. */
    gash(xa, ya, xb, yb) {
      const P = paneAt((xa + xb) / 2); const x0 = cx(P, xa), y0 = cy(ya), x1 = cx(P, xb), y1 = cy(yb), a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2;
      line(x0, y0, x1, y1, (i, j, u) => { const w = Math.sin(u * Math.PI) * 1.8; for (let k = -w; k <= w; k++) put(P, 'crack', Math.floor(i + Math.cos(a) * k), Math.floor(j + Math.sin(a) * k), 255);
        if (rnd() < 0.2) { const s = rnd() < 0.5 ? 1 : -1, l = 3 + rnd() * 9, b = a + (rnd() - 0.5) * 1.1; line(i, j, i + Math.cos(b) * l * s, j + Math.sin(b) * l * s, (p, q) => put(P, 'crack', Math.floor(p), Math.floor(q), 200)); } });
      touchP(P);
    },
    /** How much of the pane under a round spot is covered (0..1): is the face behind it still readable? */
    cover(x, y, r) { const P = paneAt(x), c = cx(P, x), d = cy(y), R = r / S; let n = 0, m = 0; for (let j = Math.floor(d - R); j <= d + R; j += 2) for (let i = Math.floor(c - R); i <= c + R; i += 2) { if (!inside(i, j) || Math.hypot(i - c, j - d) > R) continue; const k = j * GW + i, L = P.L; n++; if (L.blood[k] > 90 || L.ichor[k] > 90 || L.grime[k] > 140 || L.fog[k] > 150 || L.scratch[k] > 90) m++; } return n ? m / n : 0; },
    amount(kind, side = null) { let s = 0; for (const P of panes) if (side == null || (P === panes[0]) === (side < 0)) for (let k = 0; k < N; k++) if (P.L[kind][k] > 60) s++; return s; },
    /** Between floors: old marks dry, thin out and leave room for the next one. Cuts and cracks stay. */
    age() {
      for (const P of panes) { if (!P.any) continue; const { blood, ichor, grime, grease, scratch, crack, fog, frost, wet } = P.L; let any = false;
        for (let k = 0; k < N; k++) {
          fog[k] = 0; frost[k] = 0; wet[k] = Math.min(wet[k], 60); const g = GRAIN[k];
          if (blood[k]) blood[k] = blood[k] * (g < 70 ? 0.25 : 0.72); if (ichor[k]) ichor[k] = ichor[k] * (g < 70 ? 0.25 : 0.72);
          if (grime[k]) grime[k] *= g < 110 ? 0.2 : 0.62; if (grease[k]) grease[k] *= g < 110 ? 0.2 : 0.6; if (scratch[k]) scratch[k] *= 0.82; if (crack[k]) crack[k] *= 0.95;
          any = any || blood[k] > 20 || ichor[k] > 20 || grime[k] > 20 || grease[k] > 20 || scratch[k] > 20 || crack[k] > 20;
        }
        P.drops.length = 0; P.any = any; P.dirty = true; P.m.visible = any; }
    },
    clear() { for (const P of panes) { for (const k in P.L) P.L[k].fill(0); P.drops.length = P.cracks.length = 0; P.any = P.dirty = P.soft = false; P.m.visible = false; } },
    setLight(v) { for (const P of panes) P.m.material.color.setScalar(clamp(0.22 + 0.78 * v, 0.1, 1)); },
    update(dt) {
      for (const P of panes) {
        if (!P.any) continue; P.t += dt;
        for (let q = P.drops.length - 1; q >= 0; q--) { // blood runs: gathers, lets go, stops, goes on
          const o = P.drops[q]; o.hold -= dt; if (o.hold > 0) continue;
          o.v += (o.s - o.v) * Math.min(1, dt * 3); const y0 = o.y; o.y += o.v * dt; o.left -= o.v * dt;
          for (let j = Math.floor(y0); j <= o.y; j++) { if (GRAIN[(j * 131 + o.x) % N] < 14) o.x += GRAIN[(j * 17) % N] < 128 ? -1 : 1; for (let i = 0; i < o.w; i++) put(P, o.kind, o.x + i, j, i === o.w - 1 ? 235 : 255); }
          for (let i = -1; i <= o.w; i++) put(P, o.kind, o.x + i, Math.floor(o.y), 255); // the bead at the end
          P.dirty = true; if (rnd() < dt * 0.7) { o.hold = 0.2 + rnd() * 1.1; o.v = 0; }
          if (o.left <= 0 || o.y > GH) { for (let i = -1; i <= o.w; i++) put(P, o.kind, o.x + i, Math.floor(o.y) + 1, 255); P.drops.splice(q, 1); }
        }
        if (P.t < 0.066) continue; // the rest at 15 Hz
        const T = P.t; P.t = 0; P.keep = Math.max(0, (P.keep || 0) - T);
        if (P.soft) { let s = false; const { fog, frost, grease, wet } = P.L, f = T * (P.keep > 0 ? 5 : 30), fr = T * 9; for (let k = 0; k < N; k++) { if (fog[k]) { fog[k] = Math.max(0, fog[k] - f * (0.45 + GRAIN[k] / 230)); s = true; } if (frost[k]) { frost[k] = Math.max(0, frost[k] - (rnd() < fr ? 1 : 0)); s = true; } } P.soft = s; P.dirty = true; }
        if (P.dirty) { P.dirty = false; paint(P); }
      }
    },
  };
  function paint(P) {
    const { blood, ichor, grime, grease, scratch, crack, fog, frost, wet } = P.L, D = P.img.data;
    for (let k = 0, o = 0; k < N; k++, o += 4) {
      let r = 0, g = 0, b = 0, a = 0; const n = GRAIN[k];
      const over = (R, G, B, A) => { const q = A + a * (1 - A); if (q > 0) { r = (R * A + r * a * (1 - A)) / q; g = (G * A + g * a * (1 - A)) / q; b = (B * A + b * a * (1 - A)) / q; a = q; } };
      if (grease[k] > 18) over(196, 190, 166, Math.round(grease[k] / 64) / 4 * (n > 30 ? 0.26 : 0.18));
      if (fog[k] > 14) over(206, 212, 198, Math.round((fog[k] + (n - 128) * 0.06) / 28) / 9 * 0.62);
      if (frost[k] > 14) over(206, 220, 222, 0.12 + Math.round(frost[k] / 64) / 4 * 0.68);
      if (grime[k] > 18) { const c = CLOUD[k] > 0.5; over(c ? 104 : 86, c ? 90 : 74, c ? 62 : 52, Math.round(grime[k] / 52) / 5 * 0.78); };
      if (blood[k] > 18) { const w = wet[k] > 90 ? 1 : 0; const c = CLOUD[k] > 0.62 ? 1 : 0; over(w ? (c ? 104 : 88) : 62, w ? (c ? 24 : 17) : 22, w ? 18 : 16, 0.2 + Math.round(blood[k] / 52) / 5 * 0.74); }
      if (ichor[k] > 18) over(n > 225 ? 38 : 13, n > 225 ? 40 : 12, n > 225 ? 34 : 11, 0.3 + Math.round(ichor[k] / 52) / 5 * 0.68);
      if (scratch[k] > 18) over(222, 222, 204, scratch[k] / 255 * 0.8);
      if (crack[k] > 18) over(n > 90 ? 224 : 186, n > 90 ? 228 : 192, n > 90 ? 214 : 176, crack[k] / 255 * 0.92);
      D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = a * 255;
    }
    P.g.putImageData(P.img, 0, 0); P.tex.needsUpdate = true; P.m.visible = true;
  }
  return glass;
}
