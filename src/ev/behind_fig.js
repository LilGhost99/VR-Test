// The one behind you (ev/behind.js): tall, stooped under the ceiling, a rag of wet cloth, arms to its knees and a face with no lids.
// One mesh, one draw call (Posed), moved joint by joint; its two fingers alone are a second small mesh, and what the door
// windows show of it is a painted plane. Front = +Z, root on the floor.
import * as THREE from 'three';
import { canvasTex, makeRng } from '../psx.js';
import { regions, lathe, block, merge, moved, Posed } from '../lowpoly.js';

const M4 = () => new THREE.Matrix4(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function paint(g) {
  const rng = makeRng(4242), p = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // ---- face, 32 x 40 ----
  p('#a9a286', 0, 0, 32, 40); p('#b9b296', 7, 1, 18, 9); p('#8d866b', 0, 0, 4, 40); p('#8d866b', 28, 0, 4, 40); p('#746c54', 0, 0, 2, 40); p('#746c54', 30, 0, 2, 40);
  p('#847b61', 12, 3, 1, 6); p('#847b61', 19, 2, 1, 5); p('#7d7359', 8, 8, 16, 1); // veins, a crease
  for (const [x, w] of [[3, 12], [17, 12]]) { p('#4c3c30', x, 10, w, 13); p('#2a1a15', x + 1, 11, w - 2, 11); p('#5a1d17', x + 1, 20, w - 2, 2); p('#e6dfc2', x + 2, 12, w - 4, 8); p('#f4efd8', x + 3, 12, w - 6, 5); p('#b59c80', x + 2, 19, w - 4, 1); p('#9c4a38', x + 2, 14, 2, 1); p('#9c4a38', x + w - 4, 17, 2, 1); }
  p('#0a0706', 9, 15, 2, 2); p('#0a0706', 21, 15, 2, 2); // pupils: two pinpricks, on you
  p('#6b2018', 6, 23, 1, 9); p('#4e1812', 25, 23, 1, 12); p('#6b2018', 9, 23, 1, 4); p('#57483a', 14, 21, 1, 4); p('#57483a', 17, 21, 1, 4); p('#1d120e', 14, 24, 1, 2); p('#1d120e', 17, 24, 1, 2);
  p('#5a3a2e', 5, 28, 22, 2); p('#3b110d', 4, 30, 24, 10); // the lips are gone
  p('#8d866b', 4, 27, 3, 2); p('#8d866b', 25, 27, 3, 2);
  for (let i = 0; i < 11; i++) p(i % 3 ? '#cfc49c' : '#b6a77c', 5 + i * 2, 29, 1, 4 + (i * 5 % 3));
  // ---- jaw, 32 x 10 at y 40: teeth above, chin below ----
  p('#978f74', 0, 40, 32, 14); p('#3b110d', 4, 40, 24, 5); for (let i = 0; i < 11; i++) p(i % 4 ? '#c6ba92' : '#a8986e', 6 + i * 2, 40 + (i * 7 % 2), 1, 4); p('#857c62', 9, 47, 14, 1); p('#6b2018', 12, 45, 1, 6);
  // ---- skin ----
  p('#9b9478', 32, 0, 16, 24); for (let i = 0; i < 26; i++) p(['#8a8268', '#aaa388', '#7b735a'][i % 3], 32 + Math.floor(rng() * 14), Math.floor(rng() * 22), 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 4));
  // ---- cloth: runs of damp ----
  p('#211f19', 48, 0, 16, 40); for (let x = 48; x < 64; x++) { p(['#1a1813', '#28261e', '#1f1d17', '#2f2c22'][Math.floor(rng() * 4)], x, 0, 1, 40); if (rng() < 0.4) p('#14120e', x, Math.floor(rng() * 20), 1, 14); }
  // ---- dark flesh, nails, hair ----
  p('#1c0906', 32, 24, 8, 8); p('#3f120d', 33, 25, 2, 5); p('#2a0c08', 37, 24, 2, 7); p('#1c1710', 40, 24, 8, 8); p('#0d0c09', 32, 32, 16, 8); p('#1a1812', 34, 32, 1, 8); p('#1a1812', 41, 32, 1, 8);
}
const R = regions(64, 64, { face: [0, 0, 32, 40], jaw: [0, 40, 32, 14], skin: [32, 0, 16, 24], cloth: [48, 0, 16, 40], gum: [32, 24, 8, 8], nail: [40, 24, 8, 8], hair: [32, 32, 16, 8] });

const TURN = M4().makeRotationX(-Math.PI / 2); // lathe axis z -> y
/** A turned shape standing up: rings [[y, r], ...] from the top down, squashed to an ellipse. */
const tube = (rings, n, reg, { sx = 1, sz = 1, phase = 0, caps } = {}) => moved(lathe(rings, n, reg, { phase, ...(caps ? { caps } : {}) }), M4().makeScale(sx, 1, sz).multiply(TURN));
/** Flat painting on the front of a part: every triangle that looks forward gets the picture straight on. */
function mask(part, reg, w, y0, y1) {
  const { P, U } = part;
  for (let i = 0, u = 0; i < P.length; i += 9, u += 6) {
    const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], nz = ax * by - ay * bx;
    if (nz <= 1e-7 || (P[i + 2] + P[i + 5] + P[i + 8]) / 3 < 0.02) continue;
    for (let k = 0; k < 3; k++) { const q = reg(clamp(P[i + k * 3] / w + 0.5, 0, 1), clamp((P[i + k * 3 + 1] - y0) / (y1 - y0), 0, 1)); U[u + k * 2] = q[0]; U[u + k * 2 + 1] = q[1]; }
  }
  return part;
}
const bend = (y) => { const k = Math.max(0, y - 1.05); return 0.14 * k * k; };
/** One unit long, hanging from the origin down -Y. */
const bone = (r0, r1, r2) => tube([[0.02, r0 * 0.7], [0, r0], [-0.45, r1], [-0.97, r2], [-1, r2 * 0.8]], 5, R.skin);
const finger = (len, r) => merge(tube([[0.006, r], [-len * 0.42, r * 0.86], [-len * 0.46, r * 1.12], [-len * 0.52, r * 0.84], [-len * 0.95, r * 0.6]], 4, R.skin), tube([[-len * 0.93, r * 0.62], [-len * 1.05, r * 0.5], [-len * 1.24, r * 0.1]], 4, R.nail));

function parts() {
  const rng = makeRng(77), L = [];
  // the cloth, hanging from the shoulders to the shins in strips
  const cloth = [tube([[1.99, 0.045], [1.95, 0.105], [1.83, 0.128], [1.55, 0.1], [1.2, 0.092], [0.85, 0.115], [0.62, 0.13]], 9, R.cloth, { sx: 1.75, sz: 0.68 })];
  for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, l = 0.12 + rng() * 0.32, w = 0.052, x = Math.cos(a) * 0.222, z = Math.sin(a) * 0.086; cloth.push(moved(block(-w / 2, -l, -0.004, w / 2, 0.05, 0.004, R.cloth), M4().makeRotationY(Math.PI / 2 - a).setPosition(x, 0.63, z))); }
  // ribs and backbone where it has rotted through, collarbones
  const c = merge(...cloth); for (let i = 0; i < c.P.length; i += 3) c.P[i + 2] += bend(c.P[i + 1]);
  const bones = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) bones.push(moved(block(0.012, -0.006, 0, 0.105, 0.006, 0.02, R.skin), M4().makeRotationZ(s < 0 ? Math.PI + 0.25 : -0.25).setPosition(0, 1.79 - i * 0.055, 0.072 + bend(1.79 - i * 0.055) - i * 0.004)));
  for (const s of [-1, 1]) bones.push(moved(tube([[0, 0.02], [-0.17, 0.014]], 4, R.skin), M4().makeRotationZ(s * 1.32).setPosition(0.01 * s, 1.955, 0.12 + bend(1.95) - 0.05)));
  // legs: only shins and long feet show
  const legs = []; for (const s of [-1, 1]) legs.push(moved(tube([[1, 0.05], [0.52, 0.04], [0.46, 0.05], [0.3, 0.042], [0.05, 0.026], [0.02, 0.03]], 5, R.skin), M4().makeTranslation(s * 0.085, 0, s * 0.03)), moved(tube([[0.11, 0.018], [0.02, 0.042], [-0.05, 0.03], [-0.07, 0.022]], 5, R.skin, { sx: 1, sz: 0.5 }), M4().makeRotationX(Math.PI / 2).setPosition(s * 0.09, 0.024, 0.05 + s * 0.03)));
  L.push(['body', merge(c, ...bones, ...legs)]);
  for (let i = 0; i < 4; i++) L.push(['neck' + i, merge(tube([[0.05, 0.044 - i * 0.003], [-0.5, 0.036 - i * 0.002], [-1.05, 0.044 - i * 0.003]], 6, R.skin), moved(block(-0.012, -0.7, -0.058, 0.012, -0.3, -0.03, R.skin), M4()))]);
  // skull: pivot where the neck goes in, between the ears
  const skull = mask(tube([[0.215, 0.028], [0.2, 0.066], [0.15, 0.098], [0.07, 0.104], [-0.01, 0.092], [-0.07, 0.078], [-0.082, 0.07]], 10, R.skin, { sx: 0.95, sz: 1.12, phase: Math.PI / 10, caps: [R.skin, R.gum] }), R.face, 0.2, -0.085, 0.215);
  const teeth = []; for (let i = -3; i <= 3; i++) teeth.push(moved(tube([[0.012, 0.0075], [-0.018 - (i & 1) * 0.008, 0.0055], [-0.03 - (i & 1) * 0.01, 0.001]], 4, () => R.jaw(0.27, 0.93)), M4().makeTranslation(i * 0.0165, -0.075, 0.078 - Math.abs(i) * 0.0052)));
  const hair = []; for (let i = 0; i < 26; i++) { const a = -0.55 + i / 25 * (Math.PI + 1.1), l = 0.3 + rng() * 0.34, w = 0.02 + rng() * 0.02, front = Math.sin(a) < 0; const x = Math.cos(a) * 0.1, z = -Math.sin(a) * 0.112; if (front && Math.abs(x) < 0.07) continue; hair.push(moved(block(-w / 2, -l, -0.003, w / 2, 0.02, 0.004, R.hair), M4().makeRotationY(Math.atan2(x, z)).multiply(M4().makeRotationX(0.1 * rng())).setPosition(x, 0.13 + rng() * 0.04, z))); }
  hair.push(tube([[0.226, 0.034], [0.208, 0.078], [0.165, 0.108], [0.12, 0.112]], 10, R.hair, { sx: 0.97, sz: 1.14, phase: Math.PI / 10 }));
  const h2 = hair[hair.length - 1]; for (let i = 0; i < h2.P.length; i += 3) h2.P[i + 2] -= 0.012;
  for (const [x, l] of [[-0.052, 0.27], [0.034, 0.2], [0.062, 0.31]]) hair.push(moved(block(-0.006, -l, 0, 0.006, 0, 0.003, R.hair), M4().makeRotationX(-0.05).setPosition(x, 0.17, 0.104 - Math.abs(x) * 0.5)));
  L.push(['head', merge(skull, ...teeth, ...hair)]);
  const jaw = mask(tube([[0, 0.071], [-0.03, 0.074], [-0.075, 0.05], [-0.1, 0.022]], 10, R.skin, { sx: 0.95, sz: 1.12, phase: Math.PI / 10, caps: [R.gum, R.skin] }), R.jaw, 0.16, -0.1, 0.004);
  const low = []; for (let i = -3; i <= 3; i++) low.push(moved(tube([[0.024 + (i & 1) * 0.008, 0.001], [0.01, 0.0055], [-0.01, 0.007]], 4, () => R.jaw(0.27, 0.93)), M4().makeTranslation(i * 0.0155, 0, 0.07 - Math.abs(i) * 0.005)));
  L.push(['jaw', merge(jaw, ...low)], ['maw', tube([[0, 0.066], [-0.5, 0.056], [-1, 0.064]], 9, R.gum, { sx: 0.95, sz: 0.9 })]);
  for (const s of ['L', 'R']) {
    L.push(['up' + s, bone(0.036, 0.024, 0.026)], ['lo' + s, bone(0.03, 0.022, 0.017)]);
    L.push(['hand' + s, tube([[0.02, 0.018], [-0.03, 0.03], [-0.085, 0.032], [-0.1, 0.022]], 6, R.skin, { sx: 1.25, sz: 0.55 })]);
    for (let i = 0; i < 5; i++) L.push([`f${i}${s}`, finger([0.13, 0.19, 0.215, 0.2, 0.165][i], [0.0095, 0.0092, 0.0092, 0.0088, 0.008][i])]);
  }
  return L;
}

export function createFigure() {
  const tex = canvasTex(64, 64, paint); tex.userData.shared = true;
  const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0x000000, flatShading: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0 });
  const P = new Posed(parts(), m, 3); P.geo.userData.shared = true; P.mesh.name = 'behind'; P.mesh.frustumCulled = false;
  const object = new THREE.Group(), face = new THREE.Object3D(); object.add(P.mesh, face); object.userData.keep = true; object.visible = false;
  const a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), DOWN = V(0, -1, 0), one = V(1, 1, 1), e = new THREE.Euler(), mtx = M4(), mh = M4(), mf = M4();
  /** A unit part stretched from p to r. */
  function seg(name, p, r) { d.subVectors(r, p); const l = d.length() || 1e-3; q.setFromUnitVectors(DOWN, d.divideScalar(l)); P.set(name, mtx.compose(p, q, one.set(1, l, 1))); one.set(1, 1, 1); }
  const neck = [V(), V(), V(), V(), V()], S = V(), H = V(), E = V(), pole = V(), hd = V(), hx = V(), hz = V();
  /** Elbows and hands stay out of the walls (p in its own space; m = how far from them). */
  const inRoom = (p, m) => { const w = object.rotation.y, c0 = Math.cos(w), s0 = Math.sin(w), o = object.position; const x = clamp(o.x + p.x * c0 + p.z * s0, m - 1, 1 - m) - o.x, z = Math.min(1 - m, o.z - p.x * s0 + p.z * c0) - o.z; p.x = x * c0 - z * s0; p.z = x * s0 + z * c0; return p; };
  const fig = {
    object, face, mesh: P.mesh, eye: 1.6, near: 0.1, tilt: 0, turn: 0, open: 0, reach: 0, t: 0, breath: 0,
    set alpha(k) { m.opacity = k; object.visible = k > 0.004; }, get alpha() { return m.opacity; },
    glow(k) { m.emissive.setRGB(0.42 * k, 0.4 * k, 0.33 * k); },
    /** eye: height of your eyes above the floor; near: how far its head hangs in front of its feet; tilt, turn: the head;
     *  open: the jaw, 0..1; reach: the hands, 0 at its knees .. 1 on both sides of your face. */
    pose(dt = 0) {
      const f = fig; f.t += dt; const t = f.t, br = Math.sin(t * 2.1) * 0.006, k = f.reach, y = clamp(f.eye - 0.03, 0.95, 2.02);
      P.set('body', mtx.makeScale(1 + br, 1, 1 + br * 2).setPosition(Math.sin(t * 0.7) * 0.01, 0, 0));
      // the neck: up out of the cloth, then forward and down to your height
      a.set(0, 1.95, 0.1); b.set(0, 1.95 + 0.17 + Math.max(0, y - 1.75) * 0.6, 0.1 + f.near * 0.15); c.set(Math.sin(f.tilt) * -0.05, y + 0.12 + 0.16 * clamp((1.95 - y) / 0.4, 0, 1), f.near - 0.08); d.set(Math.sin(t * 0.9) * 0.008, y - 0.03, f.near - 0.02);
      const head = hd.copy(d).clone();
      for (let i = 0; i <= 4; i++) { const u = i / 4, v = 1 - u; neck[i].set(0, 0, 0).addScaledVector(a, v * v * v).addScaledVector(b, 3 * v * v * u).addScaledVector(c, 3 * v * u * u).addScaledVector(head, u * u * u); neck[i].y = Math.min(neck[i].y, 2.33); }
      for (let i = 0; i < 4; i++) seg('neck' + i, neck[i], neck[i + 1]);
      mh.makeRotationFromEuler(e.set(0.04 + Math.sin(t * 1.3) * 0.02 - 0.1 * f.open, f.turn, f.tilt, 'YXZ')).setPosition(head); P.set('head', mh);
      const o = f.open; P.set('jaw', mtx.copy(mh).multiply(mf.makeRotationX(0.34 * o).setPosition(0, -0.079 - 0.105 * o, 0.002 - 0.012 * o)));
      P.set('maw', o > 0.02 ? mtx.copy(mh).multiply(mf.makeScale(1, 0.01 + 0.125 * o, 1).setPosition(0, -0.076, -0.004)) : null);
      face.position.set(0, 0.03, 0.115).applyMatrix4(mh);
      for (const [s, n] of [[-1, 'R'], [1, 'L']]) {
        S.set(s * 0.185, 1.9, 0.09); const w = Math.sin(t * (s > 0 ? 1.1 : 0.93)) * 0.012;
        H.set(s * (0.25 + 0.02 * k), 0.83 + w, 0.1).lerp(a.set(s * 0.235 + w, y + s * 0.05, f.near + 0.075), k); inRoom(H, 0.07 + 0.09 * k);
        // elbow: two bones, bent outwards and down
        const l1 = 0.55, l2 = 0.56; d.subVectors(H, S); const D = clamp(d.length(), 0.1, l1 + l2 - 0.004); d.normalize(); H.copy(S).addScaledVector(d, D);
        const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); pole.set(s * (0.25 + 0.75 * k), -0.35 * k, -1 + 0.75 * k); pole.addScaledVector(d, -pole.dot(d)).normalize();
        E.copy(S).addScaledVector(d, x).addScaledVector(pole, h); inRoom(E, 0.05); seg('up' + n, S, E); seg('lo' + n, E, H);
        // the hand: hanging, or open beside your cheek
        hd.set(s * 0.02, -1, 0.06).lerp(a.set(-s * 0.28, 0.93, 0.22), k).normalize(); hz.set(-s * (1 - k * 0.55), 0, 0.15 + k * 0.6); hz.addScaledVector(hd, -hz.dot(hd)).normalize(); hx.crossVectors(hd, hz).negate();
        mf.makeBasis(hx, hd.negate(), hz); if (mf.determinant() < 0) { hx.negate(); mf.makeBasis(hx, hd, hz); } mf.setPosition(H); P.set('hand' + n, mf);
        for (let i = 0; i < 5; i++) { const sp = (i - 2) * (0.07 + 0.16 * k), cu = -0.16 - 0.1 * Math.max(0, Math.sin(t * 2.6 + i * 0.9 + s)) - 0.25 * k; P.set(`f${i}${n}`, mtx.copy(mf).multiply(mh2.makeRotationFromEuler(e.set(cu, 0, sp * (i ? 1 : 2.2), 'XYZ')).setPosition((i - 2) * 0.0165, i ? -0.092 : -0.04, 0))); }
      }
      P.flush();
    },
  };
  const mh2 = M4();
  fig.pose();
  return { fig, tex };
}

/** Two of its fingers and the knuckles they grow from: along -Y, they curl towards +Z. */
export function createFingers(tex) {
  const m = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0x1c1b16, flatShading: true, side: THREE.DoubleSide });
  const L = [['palm', merge(tube([[0.17, 0.02], [0.1, 0.018], [0.05, 0.034], [0, 0.03]], 6, R.skin, { sx: 1.2, sz: 0.7 }))]];
  for (let i = 0; i < 2; i++) { const l = i ? 0.062 : 0.068, r = 0.0098; L.push([`a${i}`, tube([[0.006, r * 1.15], [-l * 0.5, r * 0.88], [-l, r]], 5, R.skin)], [`b${i}`, tube([[0.004, r * 1.12], [-l * 0.5, r * 0.8], [-l * 0.92, r * 0.86]], 5, R.skin)], [`c${i}`, merge(tube([[0.004, r], [-l * 0.5, r * 0.74], [-l * 0.8, r * 0.55]], 5, R.skin), tube([[-l * 0.74, r * 0.62], [-l, r * 0.5], [-l * 1.3, r * 0.1]], 4, R.nail))]); }
  const P = new Posed(L, m, 0.6); P.mesh.visible = false; P.mesh.name = 'behind-fingers'; P.mesh.userData.keep = true; P.mesh.frustumCulled = false;
  const A = M4(), B = M4(), E = new THREE.Euler();
  P.set('palm', A.identity());
  return { mesh: P.mesh,
    /** They feel their way: k = how far they are straightened. */
    pose(t, k) { for (let i = 0; i < 2; i++) { const c = 0.62 - 0.3 * k + Math.sin(t * 2.3 + i * 1.9) * 0.13, l = i ? 0.062 : 0.068; A.makeRotationFromEuler(E.set(-c * 0.5, 0, (i ? 1 : -1) * 0.06)).setPosition(i ? 0.017 : -0.016, 0, 0); P.set(`a${i}`, A); A.multiply(B.makeRotationX(-c).setPosition(0, -l, 0)); P.set(`b${i}`, A); A.multiply(B.makeRotationX(-c * 0.8).setPosition(0, -l * 0.92, 0)); P.set(`c${i}`, A); } P.flush(); } };
}

/** What the dark glass shows: a painted figure on two panes (one draw call) just inside the windows. */
export function createReflection(WIN) {
  const tex = canvasTex(40, 104, (g, W, H) => {
    g.clearRect(0, 0, W, H); const p = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const C = '#0d0f0c', D = '#0b0c0a', S = '#8a8973', E = '#5c6153';
    for (let y = 18; y < H; y++) { const w = y < 23 ? 5 + (y - 18) * 2.2 : y < 40 ? 15 - (y - 23) * 0.12 : 12 + (y - 40) * 0.06; p(C, Math.round(20 - w), y, Math.round(w * 2), 1); p(E, Math.round(20 + w) - 1, y, 1, 1); }
    for (const s of [-1, 1]) for (let y = 21; y < 84; y++) p(y > 72 ? S : D, 20 + s * (15 + Math.round((y - 21) * 0.03)) - 1, y, y > 72 ? 2 : 3, 1);
    p(D, 14, 2, 12, 28); p(D, 12, 5, 16, 27); p(S, 16, 6, 8, 11); p(S, 17, 5, 6, 14); p('#959479', 17, 6, 6, 3); p('#5e5d4d', 16, 13, 1, 4); p('#5e5d4d', 23, 13, 1, 4); // hair, face
    p('#1a1b16', 16, 9, 3, 3); p('#1a1b16', 21, 9, 3, 3); p('#c4c0a4', 17, 10, 1, 1); p('#c4c0a4', 22, 10, 1, 1); p('#15140f', 18, 14, 4, 5);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const g = new THREE.BufferGeometry(), pos = [], uv = new THREE.Float32BufferAttribute(new Float32Array(16), 2).setUsage(THREE.DynamicDrawUsage), idx = [];
  const Z = -1.0545; for (const s of [-1, 1]) for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) pos.push(s * WIN.x + (i - 0.5) * (WIN.w - 0.02), j ? WIN.y1 - 0.01 : WIN.y0 + 0.01, Z);
  for (const k of [0, 4]) idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', uv); g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false }), mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; mesh.visible = false; mesh.userData.keep = true; mesh.name = 'behind-glass';
  return { mesh,
    set alpha(k) { m.opacity = k; mesh.visible = k > 0.004; }, get alpha() { return m.opacity; },
    /** head: your eyes; the figure (0.78 x 2.03 m) stands at depth z behind you and shows in the window round wx. */
    place(head, z, wx, h = 2.2) {
      const zi = 2 * Z - z, s = (head.z - Z) / (head.z - zi), tx = clamp(head.x + (wx - head.x) / s, -0.72, 0.72);
      for (let i = 0; i < 8; i++) { const fx = head.x + (pos[i * 3] - head.x) / s, fy = head.y + (pos[i * 3 + 1] - head.y) / s; uv.setXY(i, (fx - tx) / 0.78 + 0.5, (fy - (h - 2.03)) / 2.03); }
      uv.needsUpdate = true;
    } };
}
