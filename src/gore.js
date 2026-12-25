// What a bullet does: drops in the air, a splash on whatever is behind, runs down the wall, a stain that soaks through the
// clothes, a pool under the body and the trail it leaves when it is dragged. People: blood; the others: black ichor.
//
// Cost: 1 draw call for every stain in the cabin (one mesh, quads rewritten only when something changes), 1 for the drops
// while they fly, 1-2 per shot body for its wounds. Everything is pooled; the oldest stains go first.
import { GROW } from './room.js';
import * as THREE from 'three';
import { canvasTex, makeRng } from './psx.js';
import { audio } from './audio.js';

const MAX = 150, DROPS = 72, G = 9.8;
const INK = { blood: ['#68130e', '#5a0f0b', '#4b0d09'], ichor: ['#1c1f14', '#15170f', '#23251a'] };
const CELLS = { splash: 0, spray: 1, pool: 2, smear: 3, run: 4, dot: 5, soak: 6 }, CW = 32, COLS = 4, ROWS = 2;

/** White shapes (the colour comes from the vertices), alpha falling off towards the rim: alphaTest decides how far it got. */
function paint(g) {
  const r = makeRng(911), W = CW * COLS, H = CW * ROWS, im = g.createImageData(W, H), D = im.data;
  const set = (c, x, y, a, l = 1) => { x |= 0; y |= 0; if (x < 1 || y < 1 || x >= CW - 1 || y >= CW - 1) return; const k = ((((c / COLS) | 0) * CW + y) * W + (c % COLS) * CW + x) * 4; if (a * 255 <= D[k + 3]) return; D[k] = D[k + 1] = D[k + 2] = 255 * l; D[k + 3] = a * 255; };
  const disc = (c, x, y, q, l = 1, sx = 1) => { for (let j = -q - 1; j <= q + 1; j++) for (let i = -q * sx - 1; i <= q * sx + 1; i++) { const d = Math.hypot(i / sx, j) / q; if (d < 1) set(c, x + i, y + j, 1 - d * 0.45, l * (d > 0.75 ? 0.82 : 1)); } };
  disc(0, 16, 16, 6); for (let i = 0; i < 15; i++) { const a = r() * 6.28, n = 5 + r() * 9; for (let k = 4; k < n; k++) set(0, 16 + Math.cos(a) * k, 16 + Math.sin(a) * k, 0.8); disc(0, 16 + Math.cos(a) * n, 16 + Math.sin(a) * n, 1 + r() * 1.3); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, n = Math.sqrt(r()) * 14; disc(1, 16 + Math.cos(a) * n, 16 + Math.sin(a) * n, 0.7 + r() * 1.5 * (1 - n / 18)); }
  for (let y = 0; y < CW; y++) for (let x = 0; x < CW; x++) { const a = Math.atan2(y - 15.5, x - 15.5), d = Math.hypot(x - 15.5, y - 15.5) / (12.6 + Math.sin(a * 3 + 1) * 1.3 + Math.sin(a * 5) * 0.9 + Math.sin(a * 2 + 2) * 0.8); if (d < 1) set(2, x, y, 1, d > 0.9 ? 0.72 : d < 0.55 && Math.hypot(x - 11, y - 11) < 3.4 ? 1 : 0.88); }
  for (let y = 2; y < 30; y++) { const n = Math.sin(y * 91.7) * 43758.5, o = n - Math.floor(n); for (let x = 2; x < 30; x++) if (o > 0.22 && Math.abs(y - 16) < 8 + o * 6) { const from = r() < 0.3 ? r() * 8 : 2; if (x > from && r() > 0.08) set(3, x, y, 1, 0.8 + o * 0.2); } }
  for (let y = 1; y < 31; y++) for (let x = 12; x < 20; x++) if (Math.abs(x - 15.5) < (y > 25 ? 3.6 : 2 + (y < 5 ? 1 : 0))) set(4, x, y, 1, y > 25 ? 1 : 0.86);
  disc(5, 16, 16, 9);
  for (let y = 1; y < 31; y++) for (let x = 1; x < 31; x++) { const d = Math.hypot(x - 15.5, y - 15.5) / 15.5, e = 1 - d + (r() - 0.5) * 0.16; if (e > 0.02) set(6, x, y, Math.min(1, e), d < 0.13 ? 0.12 : d < 0.5 ? 0.92 : 0.8); }
  g.putImageData(im, 0, 0);
}

export function createGore({ parent, scene, elev }) {
  const tex = canvasTex(CW * COLS, CW * ROWS, paint); tex.userData.shared = true;
  const stainM = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const geo = new THREE.BufferGeometry(), P = new Float32Array(MAX * 18), U = new Float32Array(MAX * 12), C = new Float32Array(MAX * 18), NRM = new Float32Array(MAX * 18);
  for (const [n, a, s] of [['position', P, 3], ['uv', U, 2], ['color', C, 3], ['normal', NRM, 3]]) geo.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo, stainM); mesh.name = 'stains'; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.keep = true; mesh.raycast = () => {}; parent.add(mesh);
  const dropM = new THREE.MeshLambertMaterial({ flatShading: true }), drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), dropM, DROPS);
  drops.setColorAt(0, new THREE.Color(1, 1, 1)); drops.name = 'drops'; drops.frustumCulled = false; drops.visible = false; drops.raycast = () => {}; scene.add(drops);

  const stains = [], air = [], wounds = [], later = [];
  let next = 0, live = 0, t = 0;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), col = new THREE.Color(), FWD = new THREE.Vector3(0, 0, 1), ray = new THREE.Raycaster(), rnd = Math.random;

  // ---------------------------------------------------------------- stains
  function write(i) {
    const s = stains[i], o = i * 18, c = s.cell, u0 = (c % COLS) / COLS, v1 = 1 - ((c / COLS) | 0) / ROWS, du = 1 / COLS, dv = 1 / ROWS, k = s.k;
    const ku = s.kind === 'run' ? 1 : k, X = [-1, 1, 1, -1, 1, -1], Y = [-1, -1, 1, -1, 1, 1];
    for (let j = 0; j < 6; j++) {
      const a = X[j] * ku, b = s.kind === 'run' ? (Y[j] > 0 ? 0 : -2 * k) : Y[j] * k; // a run hangs from where it started
      for (let e = 0; e < 3; e++) { P[o + j * 3 + e] = s.p.getComponent(e) + s.u.getComponent(e) * a + s.v.getComponent(e) * b; NRM[o + j * 3 + e] = s.n.getComponent(e); }
      U[i * 12 + j * 2] = u0 + (X[j] > 0 ? 1 : 0) * du; U[i * 12 + j * 2 + 1] = v1 - (Y[j] > 0 ? 0 : 1) * dv;
      C[o + j * 3] = s.c.r; C[o + j * 3 + 1] = s.c.g; C[o + j * 3 + 2] = s.c.b;
    }
    for (const n of ['position', 'uv', 'color', 'normal']) geo.attributes[n].needsUpdate = true;
  }
  /** p: world point on the surface, n: its normal, size: half width, rot; grow: seconds to its full size. */
  function stain(kind, ink, p, n, size, { rot = rnd() * 6.28, long = size, grow = 0.05, from = 0.6, up = null } = {}) {
    let i = next; next = (next + 1) % MAX;
    for (let g = 0; g < MAX && stains[i] && stains[i].busy; g++) { i = next; next = (next + 1) % MAX; } // a pool that still grows is left alone
    const s = stains[i] || (stains[i] = { p: new THREE.Vector3(), n: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color() });
    s.kind = kind; s.cell = CELLS[kind]; s.n.copy(n); s.p.copy(p).addScaledVector(n, 0.0018 + (i % 16) * 0.00022); s.c.set(INK[ink][(rnd() * 3) | 0]);
    if (up) s.v.copy(up); else s.v.set(0, 1, 0); if (Math.abs(s.v.dot(n)) > 0.9) s.v.set(0, 0, -1); s.u.crossVectors(s.v, n).normalize(); s.v.crossVectors(n, s.u).normalize();
    if (kind !== 'run' && !up) { q.setFromAxisAngle(n, rot); s.u.applyQuaternion(q); s.v.applyQuaternion(q); }
    s.u.multiplyScalar(size); s.v.multiplyScalar(long); s.t = 0; s.dur = grow; s.from = from; s.k = from; s.busy = grow > 1;
    live = Math.max(live, i + 1); geo.setDrawRange(0, live * 6); mesh.visible = true; write(i); return s;
  }

  // ---------------------------------------------------------------- drops
  function drop(ink, p, vel, r) { if (air.length >= DROPS) air.shift(); air.push({ ink, p: p.clone(), v: vel.clone(), r, t: 0, c: INK[ink][(rnd() * 2) | 0] }); }
  function burst(ink, p, dir, n, speed, spread, r = 0.006) {
    for (let i = 0; i < n; i++) { v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2 * spread).add(dir).normalize().multiplyScalar(speed * (0.35 + rnd() * 0.9)); v.y += 0.5 * rnd(); drop(ink, p, v, r * (0.5 + rnd())); }
  }
  /** What is there along the ray: a wall / floor to stain, the glass of a shut door, or nothing. */
  function surface(from, dir, max = 2.6) {
    ray.set(from, dir); ray.far = max; const h = ray.intersectObject(elev.group, true).find((x) => { if (x.object === elev.closeHit || !x.face) return false; for (let o = x.object; o; o = o.parent) if (!o.visible) return false; return true; });
    if (!h) return null; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(dir) > 0) n.negate();
    let door = false; for (let o = h.object; o; o = o.parent) if (o === elev.doorL || o === elev.doorR) door = true;
    return { p: h.point, n, d: h.distance, door };
  }
  function splash(ink, from, dir, size) {
    const s = surface(from, dir); if (!s) return;
    later.push({ t: s.d / 9, f: () => {
      if (s.door) { const W = elev.glass.WIN; if (s.p.y > W.y0 && s.p.y < W.y1 && s.p.z < -0.98) { elev.glass.spatter(ink, s.p.x, s.p.y, size * 0.8, Math.round(size * 110)); elev.glass.run(ink, s.p.x, s.p.y, size * 0.7, 3); } return; }
      if (Math.max(Math.abs(s.n.x), Math.abs(s.n.y), Math.abs(s.n.z)) < 0.95) return;
      const wall = Math.abs(s.n.y) < 0.5, L = 0.985; let k = size; // no further than the edges of the wall it is on
      if (Math.abs(s.n.x) < 0.5) k = Math.min(k, L - Math.abs(s.p.x)); if (Math.abs(s.n.z) < 0.5) k = Math.min(k, L - Math.abs(s.p.z)); if (wall) k = Math.min(k, s.p.y, 2.38 - s.p.y);
      if (s.n.z > 0.5) k = Math.min(k, Math.abs(s.p.x) - 0.6);
      if (k < 0.012) return; stain(size > 0.09 ? 'splash' : 'spray', ink, s.p, s.n, k); if (size > 0.09) stain('spray', ink, s.p, s.n, Math.min(k * 1.25, Math.max(k, 0.02)));
      if (wall && k > 0.06) for (let i = 0; i < 3; i++) { const e = s.p.clone(); w.set(s.n.z, 0, -s.n.x); e.addScaledVector(w, (rnd() - 0.5) * k); e.y -= k * 0.1; stain('run', ink, e, s.n, 0.007 + rnd() * 0.006, { long: Math.min(0.07 + rnd() * 0.17, e.y / 2.1), grow: 3 + rnd() * 5, from: 0.05 }); }
    } });
  }

  // ---------------------------------------------------------------- wounds
  /** A soaked patch laid on the clothes round the hole: a small grid that follows the shape of the body. */
  function wound(object, p, dir, ink, size) {
    const Q = 6, pts = [], uv = [], inv = new THREE.Matrix4().copy(object.matrixWorld).invert(), a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(); if (Math.abs(dir.y) > 0.9) a.set(1, 0, 0);
    b.crossVectors(dir, a).normalize(); a.crossVectors(b, dir).normalize(); const at = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= Q; i++) {
      v.copy(p).addScaledVector(b, (i / Q * 2 - 1) * size).addScaledVector(a, (j / Q * 2 - 1) * size).addScaledVector(dir, -0.25); ray.set(v, dir); ray.far = 0.36; const h = ray.intersectObject(object, false)[0];
      at.push(h ? h.point.clone().addScaledVector(dir, -0.0035).applyMatrix4(inv) : null);
    }
    const c = CELLS.soak, u0 = (c % COLS) / COLS, v0 = 1 - (((c / COLS) | 0) + 1) / ROWS;
    for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const k = j * (Q + 1) + i, T = [[k, i, j], [k + 1, i + 1, j], [k + Q + 2, i + 1, j + 1], [k, i, j], [k + Q + 2, i + 1, j + 1], [k + Q + 1, i, j + 1]]; for (const tr of [T.slice(0, 3), T.slice(3)]) if (tr.every(([z]) => at[z])) for (const [z, x, y] of tr) { pts.push(...at[z].toArray()); uv.push(u0 + x / Q / COLS, v0 + y / Q / ROWS); } }
    if (!pts.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pts.length).fill(1), 3)); g.computeVertexNormals();
    const m = stainM.clone(); m.color.set(INK[ink][0]); m.alphaTest = 0.9; const o = new THREE.Mesh(g, m); o.name = 'wound'; o.raycast = () => {}; object.add(o);
    const W = { o, m, t: 0, local: p.clone().applyMatrix4(inv), dir: dir.clone().transformDirection(inv), ink, beats: [0.22, 0.55, 0.95, 1.5] }; wounds.push(W); return W;
  }

  const gore = {
    mesh, drops, get stains() { return stains.filter(Boolean).length; }, get flying() { return air.length; }, wounds,
    /** A bullet through somebody. object: the mesh it hit, body: everything that is them; k: 1 standing, less when they are already down. */
    shot(object, body, p, dir, ink = 'blood', k = 1, big = 1) {
      sfx.hit(p); const back = dir.clone().negate();
      burst(ink, p, back, Math.round(8 * k), 1.5, 0.55, 0.005);
      wound(object, p, dir, ink, 0.1 * big);
      // where it comes out
      const far = p.clone().addScaledVector(dir, 0.55); ray.set(far, back); ray.far = 0.56; const h = ray.intersectObject(body, true).find((x) => x.object.visible && x.object.name !== 'wound');
      const e = h ? h.point.clone() : p.clone(); if (h) wound(h.object, e, back, ink, 0.13 * big);
      burst(ink, e, dir, Math.round(22 * k), 4.6, 0.3, 0.007);
      splash(ink, e, dir, 0.24 * Math.min(1, k)); for (let i = 0; i < Math.round(5 * k); i++) splash(ink, e, v.set(rnd() - 0.5, rnd() - 0.6, rnd() - 0.5).multiplyScalar(0.9).add(dir).normalize().clone(), 0.05 + rnd() * 0.05);
    },
    /** Only drops (something out of reach was hit). */
    spurt(p, dir, ink = 'ichor', n = 14) { sfx.hit(p); burst(ink, p, dir, n, 2.2, 0.6, 0.007); for (let i = 0; i < 3; i++) splash(ink, p, v.set(rnd() - 0.5, -1.6, rnd() - 0.5).normalize().clone(), 0.05 + rnd() * 0.04); },
    /** Every frame for a body on the floor of the cabin: the pool, and the trail when it moves. st: its own record. */
    body(st, c, ink, dt, still) {
      if (c.y > 0.5 || c.z < -0.97) { if (st.pool) st.pool.busy = false; return; }
      if (still) st.still = (st.still || 0) + dt; else st.still = 0;
      const last = st.last || (st.last = c.clone()), d = Math.hypot(c.x - last.x, c.z - last.z);
      if (d > 0.09) {
        if (st.still === 0 && st.wet !== false) { const L = 0.94 + GROW; v.set((c.x + last.x) / 2, 0, (c.z + last.z) / 2); w.set(c.x - last.x, 0, c.z - last.z).normalize(); if (Math.abs(v.x) < L - 0.08 && v.z < L - 0.08) { const s = stain('smear', ink, v.setY(FLOOR), UPV, 0.09, { long: 0.1 }); s.u.copy(w).multiplyScalar(0.1); s.v.set(w.z, 0, -w.x).multiplyScalar(0.075 + rnd() * 0.02); s.from = s.k = 1; write(stains.indexOf(s)); } }
        last.copy(c); if (st.pool) { st.pool.busy = false; st.pool = null; st.again = 0.5; }
      }
      if (!st.pool && st.still > 0.5) { const r = 0.3 * (st.again || 1), L = 0.96 + GROW - r * 0.85; st.pool = stain('pool', ink, v.set(Math.max(-L, Math.min(L, c.x)), FLOOR, Math.max(-L + GROW, Math.min(L, c.z))), UPV, r, { grow: 11, from: 0.12 }); }
    },
    update(dt) {
      t += dt;
      for (let i = later.length - 1; i >= 0; i--) { const l = later[i]; l.t -= dt; if (l.t <= 0) { later.splice(i, 1); l.f(); } }
      for (let i = 0; i < live; i++) { const s = stains[i]; if (!s || s.k >= 1) continue; if (s.kind === 'pool' && !s.busy) continue; s.t += dt; const u = Math.min(1, s.t / s.dur); s.k = s.from + (1 - s.from) * (1 - (1 - u) * (1 - u)); if (u >= 1) { s.k = 1; s.busy = false; } write(i); }
      for (let i = wounds.length - 1; i >= 0; i--) {
        const W = wounds[i]; let top = W.o; while (top.parent) top = top.parent; if (top !== scene) { wounds.splice(i, 1); continue; } // the body is gone
        W.t += dt; W.m.alphaTest = Math.max(0.3, 0.86 - 0.56 * Math.min(1, W.t / 5));
        if (W.beats.length && W.t > W.beats[0]) { W.beats.shift(); W.o.parent.localToWorld(v.copy(W.local)); const p = v.clone(); w.copy(W.dir).transformDirection(W.o.parent.matrixWorld).negate(); w.y -= 0.35; burst(W.ink, p, w.clone().normalize(), 4, 0.8, 0.35, 0.006); }
        if (W.t > 6 && !W.beats.length) wounds.splice(i, 1);
      }
      if (!air.length) { drops.visible = false; return; }
      for (let i = air.length - 1; i >= 0; i--) {
        const d = air[i]; d.t += dt; d.v.y -= G * dt; d.p.addScaledVector(d.v, dt);
        const inX = Math.abs(d.p.x) < 0.985 + GROW, inZ = d.p.z < 0.985 + GROW && d.p.z > -1.04;
        if (d.p.y <= 0.012) { if (inX && inZ && Math.abs(d.p.x) < 0.95 + GROW && d.p.z > -0.95 && d.p.z < 0.95 + GROW && rnd() < 0.7) stain(rnd() < 0.8 ? 'dot' : 'spray', d.ink, v.set(d.p.x, FLOOR, d.p.z), UPV, 0.008 + d.r * (1 + rnd() * 1.6)); air.splice(i, 1); } else if (!inX || !inZ || d.t > 2) air.splice(i, 1);
      }
      const n = air.length; drops.count = n; drops.visible = n > 0;
      for (let i = 0; i < n; i++) { const d = air[i], sp = d.v.length(); q.setFromUnitVectors(FWD, v.copy(d.v).divideScalar(sp || 1)); s3.set(d.r, d.r, d.r * (1 + sp * 0.55)); drops.setMatrixAt(i, m4.compose(d.p, q, s3)); drops.setColorAt(i, col.set(d.c)); }
      drops.instanceMatrix.needsUpdate = true; if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
    },
    clear() { stains.length = air.length = wounds.length = later.length = 0; next = live = 0; geo.setDrawRange(0, 0); mesh.visible = drops.visible = false; },
  };
  return gore;
}
const FLOOR = 0.004, UPV = new THREE.Vector3(0, 1, 0);

const sfx = {
  hit(p) { // a wet slap under the shot
    if (!audio.ready) return; const o = audio.at(p, 0.9), t = audio.now;
    audio._noise(o, t + 0.02, 0.09, { type: 'lowpass', f: 900, f2: 220, a: 0.002, vol: 1 }); audio._noise(o, t + 0.05, 0.14, { type: 'bandpass', f: 1500, f2: 500, q: 1.6, a: 0.01, vol: 0.6 });
    for (let i = 0; i < 5; i++) audio._noise(o, t + 0.16 + i * 0.05 + Math.random() * 0.04, 0.02, { type: 'bandpass', f: 1800 + Math.random() * 1600, q: 5, a: 0.001, vol: 0.35 });
  },
};
