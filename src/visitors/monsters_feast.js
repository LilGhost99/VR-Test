// Three guests of the parties the hotel gave before the fire.
//   novia     the bride: a veil to the chin. At the doors she lifts it.
//   nino      the birthday child: his arms are too long and his balloon looks round by itself.
//   imitador  the mimic: a perfect person in every way, only it moves when you move. Turn your head and see.
import * as THREE from 'three';
import { monster, human } from './registry.js';
import { faceLife } from './kit.js';
import { propMesh } from '../style/wear.js';
import { closeHand, FIST } from '../humanoid.js';
import { reachTo } from '../acting.js';
import { css, clamp, smooth, damp, px, paint, openMouth, tornCheeks, voidEyes, bloodTears, makeMaw, makeGlints, makeClaws, rig, handsOnGlass, resetPose, wrap, scareClock, WIN_X, INK, BONE, SOCKET, OXBLOOD, OXDARK, BRUISE } from './monsters_subtle.js';

const cone = (r0, r1, h, n = 9) => new THREE.CylinderGeometry(r0, r1, h, n, 1, true);
/** Lace: a net with flowers in it, drawn, with real holes. */
const lace = (ctx, w0, h0, hem) => { const w = w0 * 3, h = h0 * 3, P = 27, t = ctx.canvasTex(w, h, (g) => { g.clearRect(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const net = hem == null ? (x + y) % 5 === 0 || (x - y + 1000) % 5 === 0 : (x + y) % 3 === 0 || (x - y + 999) % 3 === 0, e = Math.min(x, w - 1 - x, h - 1 - y), scal = e < 4 + 2 * Math.abs(Math.sin((e === h - 1 - y ? x : y) * 0.35)), row = Math.floor(y / P), u = ((x + (row % 2) * P / 2) % P) - P / 2, v = (y % P) - P / 2, r = Math.hypot(u, v), bloom = r < 5 + 2.4 * Math.cos(Math.atan2(v, u) * 5) && r > 1.4, leaf = Math.abs(r - 9.5) < 1 && Math.abs(Math.sin(Math.atan2(v, u) * 1.5)) > 0.6;
  if (net || scal || bloom || leaf) { g.fillStyle = scal ? '#aaa28a' : bloom ? '#b8b096' : leaf ? '#a49c84' : '#8f8872'; g.fillRect(x, y, 1, 1); } } if (hem) for (let i = 0; i < w; i++) { const q = 9 + (Math.floor(i / 2) * 7) % 27; g.fillStyle = OXDARK; g.fillRect(i, h - q, 1, q); } }); return t; };
/** Forward run with the arms where fn puts them; the walk's own swing is replaced. */
const run = (ctx, h, cyc, k) => ctx.walkCycle(h, cyc, k, { bob: 0.06, armSwing: 0 });

// All three pass for ordinary people. Something is off, a different thing each time (`tell`), and then they turn: in front of you when CLOSE does not
// obey (phase 'turn', src/dud.js), or by themselves while they wait (`own`), or behind the glass. inst.turns: how long it takes. inst.m: 0 a person .. 1 not.
const GOWN = { clean: 0xaaa28a, fresh: [0xb8a890, 0x9a5a52, 0xc0b69c, 0xa87a6a], dead: [0x3a2418, 0x4a3a28, 0x2c1a14, 0x54462e] };
/** Everything a bride wears. */
function bridal(ctx, h, { dead = false, hem = false } = {}) {
  const skirt = (foot, k = 1) => { // a full skirt in deep folds, to the floor
    const N = 72, R = [[0.045, 0.156, 0.108], [0.0, 0.166, 0.12], [-0.12, 0.2, 0.158], [-0.3, 0.262, 0.226], [-0.5, 0.325, 0.296], [-0.7, 0.382, 0.358], [-0.8, 0.41, 0.388], [-0.905, 0.442, 0.42]], P = [], C = [], I = [], a = new THREE.Color(GOWN.clean), z = new THREE.Color(foot), c = new THREE.Color();
    R.forEach(([y, rx, rz]) => { const d = clamp((0.02 - y) / 0.5, 0, 1); for (let j = 0; j <= N; j++) { const t = j / N * 6.2832, f = 0.62 * Math.sin(t * 12) + 0.38 * Math.sin(t * 7 + 1), q = 1 + 0.055 * d * f; P.push(Math.sin(t) * rx * q, y, Math.cos(t) * rz * q); c.copy(a).lerp(z, smooth(0.62, 0.86, -y)).multiplyScalar((0.9 + 0.2 * d * f + (y < -0.79 && y > -0.82 ? -0.12 : 0)) * k); C.push(c.r, c.g, c.b); } });
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < N; j++) { const p = i * (N + 1) + j; I.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return new THREE.Mesh(g, ctx.mat({ vertexColors: true, flatShading: false, side: THREE.DoubleSide }));
  }, gown = new THREE.Group(), white = skirt(0xa29a82), red = skirt(0x6a2c22); if (h.skirt) h.skirt.visible = false;
  const sash = propMesh([[cone(0.163, 0.165, 0.055, 18).scale(1, 1, 0.71), 0x8c846c, 0, 0.032, 0.001], [[0.075, 0.05, 0.025], 0x9a927a, -0.045, 0.03, -0.128, 0, 0, 0.35], [[0.075, 0.05, 0.025], 0x9a927a, 0.045, 0.03, -0.128, 0, 0, -0.35], [[0.03, 0.036, 0.034], 0x7c745e, 0, 0.03, -0.13], [[0.03, 0.34, 0.008], 0x8c846c, -0.03, -0.14, -0.19, 0.32, 0, 0.08], [[0.03, 0.38, 0.008], 0x928a72, 0.03, -0.16, -0.196, 0.32, 0, -0.08]], { side: THREE.DoubleSide }); // (a bow behind)
  gown.add(white, red, sash); h.hips.add(gown);
  const train = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0, 3, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.62), ctx.mat({ map: lace(ctx, 40, 50, hem), alphaTest: 0.5, side: THREE.DoubleSide })); train.position.y = 0.02; h.root.add(train);
  // the veil: a front that turns on the crown of her head, and what hangs behind
  const vm = ctx.mat({ map: lace(ctx, 36, 40), alphaTest: 0.5, side: THREE.DoubleSide }), veil = new THREE.Group(); veil.position.set(0, 0.25, 0.03); h.head.add(veil);
  const front = new THREE.CylinderGeometry(0.125, 0.165, 0.33, 9, 1, true, -1.35, 2.7).translate(0, -0.165, -0.02); veil.add(new THREE.Mesh(front, vm)); const back = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.26, 0.75, 9, 1, true, 1.3, 3.68).translate(0, -0.12, -0.01), vm); h.head.add(back);
  const crown = (c) => propMesh([[new THREE.CylinderGeometry(0.108, 0.125, 0.05, 9), 0x9a927a, 0, 0.255, 0], ...Array.from({ length: 11 }, (_, i) => { const a = i * 0.571; return [new THREE.IcosahedronGeometry(0.021, 0), i % 3 ? 0x9a927a : c, Math.sin(a) * 0.125, 0.262, Math.cos(a) * 0.125]; })]); h.head.add(crown(0x8a4a42));
  // the flowers: a tight dome on a wrapped handle. Its origin is where the hands close on it
  const bunch = (c, stem, ribbon) => propMesh([...Array.from({ length: 19 }, (_, i) => { const a = i * 2.4, q = Math.sqrt(i / 19) * 0.082, y = 0.13 - q * q * 5; return [new THREE.IcosahedronGeometry(0.026 + (i % 3) * 0.003, 0), c[i % 4], Math.cos(a) * q, y, Math.sin(a) * q]; }), ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.698; return [[0.034, 0.05, 0.006], stem, Math.sin(a) * 0.078, 0.078, Math.cos(a) * 0.078, 0.9, a, 0]; }),
    [new THREE.CylinderGeometry(0.036, 0.015, 0.07, 8), stem, 0, 0.062, 0], [new THREE.CylinderGeometry(0.0145, 0.0135, 0.15, 8), ribbon, 0, -0.03, 0], [new THREE.CylinderGeometry(0.017, 0.012, 0.03, 7), stem, 0, -0.118, 0], [[0.012, 0.22, 0.004], ribbon, 0.012, -0.2, 0.012, 0, 0, 0.1], [[0.012, 0.27, 0.004], ribbon, -0.012, -0.22, 0.01, 0, 0, -0.07]]);
  const posy = new THREE.Group(), live = bunch(GOWN.fresh, 0x4a5a34, 0xa89f86), gone = bunch(GOWN.dead, 0x2e2a1c, 0x5a523e); posy.add(live, gone); h.torso.add(posy);
  const rot = (d, b) => { live.visible = !d; gone.visible = d; white.visible = !b; red.visible = b; }; rot(dead, hem);
  /** Both hands round the handle, in front of her: the right one above, the left one under it. q: 1 holding .. 0 let go. */
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), grip = [h.armL, h.armR], own = (on) => { for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { if (on) closeHand(a, sd, true); a.gripping = on; if (!on) closeHand(a, sd, false); } }; let has = true; own(true);
  const hold = (q, t = 0) => {
    if (q <= 0.35 && has) { has = false; own(false); } const y = 0.205 + Math.sin(t * 1.7) * 0.003; for (const a of grip) a.shoulder.rotation.set(-0.3 * q, 0, 0), a.elbow.rotation.set(-0.9 * q, 0, 0);
    reachTo(h.armR, 0.02, y + 0.01, 0.235, 1, -0.55, -0.35, q); reachTo(h.armL, -0.02, y - 0.055, 0.235, -1, -0.55, -0.35, q); if (!posy.visible) return;
    h.torso.updateWorldMatrix(true, true); h.torso.worldToLocal(h.armR.hand.localToWorld(pa.copy(FIST))); h.torso.worldToLocal(h.armL.hand.localToWorld(pb.copy(FIST))); posy.position.copy(pa).add(pb).multiplyScalar(0.5); posy.position.y += 0.004; posy.rotation.set(0.24, 0, 0); // (it leans away from her a little)
  };
  const fold = (q) => { veil.rotation.x = -4.15 * q; veil.scale.set(1, 1 - 0.25 * q, 1 - 0.45 * q); }; // (up, over, and down her back)
  /** The flowers are gone and her hands are free. */
  const letGo = () => { posy.visible = false; if (has) { has = false; own(false); } };
  return { gown, train, veil, posy, rot, hold, fold, letGo };
}
const bride = (rng, skin) => ({ seed: rng.int(1, 9999), female: true, height: 1.0, width: 0.92, skin, hair: rng.pick([0x1c1612, 0x3a2418, 0x4a3220]), hairStyle: 'long', top: 'bodice', shirt: 0xb4ac94, collar: false, tie: false, print: 'none', jacket: false, skirt: 0xb0a890, socks: null, wear: null, glasses: false, shoes: 0x8a8470, faceOpts: { age: 0.1 } });
const SKINS = [0xb89a78, 0xa88462, 0xc0a486, 0x94704e];
const HAT = () => propMesh([[new THREE.ConeGeometry(0.07, 0.2, 8), 0x7a2a26, 0.02, 0.35, 0, 0, 0, -0.16], [new THREE.CylinderGeometry(0.073, 0.073, 0.016, 8), 0xa8903c, 0.004, 0.258, 0, 0, 0, -0.16], [new THREE.IcosahedronGeometry(0.025, 0), 0xa8903c, 0.036, 0.455, 0], ...[0.3, 0.36, 0.41].map((y, i) => [[0.02, 0.02, 0.15 - i * 0.045], i % 2 ? 0x3c5668 : 0xa8903c, 0.012 + i * 0.008, y, 0])]);
export const balloon = (c = 0x7e2420, d = 0x5e1c16) => propMesh([[new THREE.IcosahedronGeometry(0.17, 1).scale(1, 1.2, 1), c, 0, 0, 0], [new THREE.ConeGeometry(0.03, 0.05, 5), d, 0, -0.215, 0]]);
export const balloonFace = (canvasTex) => canvasTex(24, 26, (g) => { g.clearRect(0, 0, 24, 26); const b = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const x of [4, 14]) { b(INK, x, 5, 6, 7); b(BONE, x + 2, 8, 2, 2); } b(INK, 3, 16, 18, 6); b(INK, 1, 14, 3, 3); b(INK, 20, 14, 3, 3); for (let i = 0; i < 8; i++) { b(BONE, 4 + i * 2, 16, 1, 2); b(BONE, 5 + i * 2, 20, 1, 2); } });

// ---------------------------------------------------------------- people dressed the same: a gown or a party hat proves nothing
human({
  id: 'recien-casada', name: 'The newlywed',
  build(ctx) {
    const { rng } = ctx, h = ctx.makeHumanoid(bride(rng, rng.pick(SKINS))), B = bridal(ctx, h), life = faceLife(h, rng), nerves = rng.range(1.1, 1.9);
    return { object: h.root, h, speed: rng.range(0.85, 1.0), waitTime: 3.0,
      update(dt, s) { life.update(dt); const inside = s.phase === 'inside'; B.train.visible = !inside; B.hold(1, s.t); B.veil.rotation.x = Math.sin(s.t * 2.1 + 0.6) * 0.035; // (it moves with her breath)
        if (s.phase === 'wait') { h.head.rotation.y = Math.sin(s.t * nerves) * 0.22; h.head.rotation.x = 0.05; } /* set, never added: nothing puts it back */ B.gown.rotation.z = Math.sin(s.walkPhase || 0) * 0.02; } };
  },
});
human({
  id: 'festejado', name: 'The birthday guest',
  build(ctx) {
    const { rng } = ctx, o = ctx.outfit(rng, { glasses: false }), h = ctx.makeHumanoid({ ...o, hairStyle: o.female ? 'bob' : 'side', wear: null }), life = faceLife(h, rng); h.head.add(HAT());
    const [c, d] = rng.pick([[0x7e2420, 0x5e1c16], [0x3c5668, 0x2a3c48], [0xa8903c, 0x7a6828]]), bal = balloon(c, d), cord = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1, 0.006).translate(0, 0.5, 0), ctx.mat({ color: 0x8a8470 })); h.root.add(bal, cord); const wr = new THREE.Vector3(), wb = new THREE.Vector3();
    return { object: h.root, h, speed: rng.range(1.0, 1.2), waitTime: 2.7,
      update(dt, s) { life.update(dt); const i = s.phase === 'inside', low = i ? 1.9 : 2.02; h.armR.shoulder.rotation.x = -0.5; h.armR.elbow.rotation.x = -1.0; if (s.phase === 'wait') h.head.rotation.z = Math.sin(s.t * 1.7) * 0.07; // (it floats behind, as they do)
        bal.position.set(0.26 + Math.sin(s.t * 0.9) * 0.04, low + Math.sin(s.t * 1.4) * 0.03, i ? 0.02 : -0.05 - (s.moving ? 0.14 : 0)); h.root.updateMatrixWorld(true); h.armR.elbow.localToWorld(wr.set(0, -0.31, 0)); h.root.worldToLocal(wr); wb.copy(bal.position); wb.y -= 0.23; cord.position.copy(wr); wb.sub(wr); cord.scale.y = wb.length(); cord.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, wb.normalize()); } };
  },
});

// ---------------------------------------------------------------- the bride
monster({
  id: 'novia', name: 'The Bride', difficulty: 2, doorAttack: 'blood', light: 'blank',
  hint: 'The veil never moved with her breath. She was not breathing.',
  build(ctx) {
    const { rng, audio } = ctx, skinHex = rng.pick(SKINS), skin = css(skinHex), tell = rng.pick(['flowers', 'hem', 'veil']), own = rng.chance(0.4);
    const h = ctx.makeHumanoid(bride(rng, skinHex)), outer = wrap(h), R = rig(outer, h.root), scareT = scareClock(), life = faceLife(h, rng);
    const { gown, train, veil, rot, hold, fold, letGo } = bridal(ctx, h, { dead: tell === 'flowers', hem: tell === 'hem' });
    const maw = makeMaw(ctx, h, skinHex, { n: 10, len: 1.25, drop: 0.19, seed: 6 }), glint = makeGlints(h, 0xd8d0b0, 0.007), cL = makeClaws(ctx, h.armL, 0.09, 0x2a1814), cR = makeClaws(ctx, h.armR, 0.09, 0x2a1814);
    let key = ''; const draw = (k) => { if (k === key) return; key = k; paint(ctx, h, skin, { age: 0.2 }, (g) => { voidEyes(g, 0.75, true); for (const cx of [10, 22]) for (let i = 0; i < 4; i++) { px(g, '#5c5240', cx - 5 + i * 3, 13, 1, 9); } px(g, '#5c5240', 6, 17, 9, 1); px(g, '#5c5240', 18, 17, 9, 1); bloodTears(g, 9); if (k === 'scream') { openMouth(g, 1, 2); tornCheeks(g, 6); } else { px(g, OXDARK, 11, 29, 11, 1); for (let i = 0; i < 5; i++) px(g, '#5c5240', 11 + i * 2, 27, 1, 5); } }); };
    let up = 0, cyc = 0, A = 0, k = 0, bash = 0, m = 0;
    const lift = (dt, to, sp) => { up = damp(up, to, sp, dt); fold(up); };
    return { object: outer, h, gait: 'custom', speed: 0.92, waitTime: 3.4, turns: 2.3, style: 'altar', tell, get m() { return m; },
      hint: { flowers: 'Her flowers had been dead for years.', hem: 'The hem of her dress was soaked in blood.', veil: 'The veil never moved with her breath. She was not breathing.' }[tell],
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s); train.visible = s.phase !== 'jumpscare';
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), o = smooth(0.14, 0.34, t); R.slide(dt, null, 3); m = 1; rot(true, true); lift(dt, 1, 22); draw(t > 0.16 ? 'scream' : 'sewn'); letGo(); glint.visible = true; cL.set(1); cR.set(1); maw.set(o * (0.9 + 0.1 * Math.sin(t * 41)), o > 0.6 ? (rng() - 0.5) * 0.007 : 0); h.head.rotation.x = 0.3 * (1 - o) - 0.15 * o; h.head.rotation.z = Math.sin(t * 27) * 0.09 * o; h.torso.rotation.x = 0.2 * o; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.5, 0, sd * (0.6 - 0.35 * o)); a.elbow.rotation.x = -0.3 - 0.2 * Math.sin(t * 22 + sd); } return; }
        if (s.phase === 'rejected') {
          A += dt; m = Math.min(1, m + dt * 1.8); lift(dt, 1, 5); if (up > 0.45) { draw(k > 0.6 ? 'scream' : 'sewn'); glint.visible = true; rot(true, true); } R.slide(dt, WIN_X, 1.5); if (A > 0.25) letGo(); cL.set(1); cR.set(1);
          if (!R.at) { cyc += dt * (3 + v * 2.4); const m = Math.min(1, Math.abs(v) / 0.3); run(ctx, h, cyc, 0.7 * m); h.torso.rotation.x = 0.1 + 0.2 * m; h.head.rotation.x = -0.2 * m; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.35 * m, 0, sd * 0.25); a.elbow.rotation.x = -0.25; } R.measure(); return; }
          k = Math.min(1, k + dt * 2.5); bash += dt; if (bash > 1.7) { bash = 0; audio.subtleHeadbutt(outer.position); } const q = smooth(0, 1, k); draw(k > 0.6 ? 'scream' : 'sewn'); maw.set(q * (0.6 + 0.25 * Math.sin(s.t * 3)), (rng() - 0.5) * 0.002); h.torso.rotation.x = 0.06 * q; h.head.rotation.z = Math.sin(s.t * 1.1) * 0.25 * q; h.head.rotation.x = (-0.05 - 0.14 * smooth(1.3, 1.7, bash)) * q; handsOnGlass(h, q, 0.2, 0.15); R.measure(); return;
        }
        // a bride like any other. Then her hands go up to the veil
        R.slide(dt, null); if (s.moving) { ctx.walkCycle(h, s.walkPhase, 0.75, { bob: 0.02, armSwing: 0 }); h.torso.rotation.set(0, 0, 0); } else ctx.idlePose(h, s.t);
        if (s.phase === 'turn' ? s.phaseT > 0.75 : m > 0 || (own && s.phase === 'wait' && s.phaseT > 0.7)) m = Math.min(1, m + dt / 1.45);
        if (!m) { if (tell !== 'veil') { life.update(dt); veil.rotation.x = Math.sin(s.t * 2.1) * 0.035; } hold(1, tell === 'veil' ? 0 : s.t); h.head.rotation.set(0.05, tell === 'veil' ? 0 : s.phase === 'wait' ? Math.sin(s.t * 1.3) * 0.15 : 0, 0); }
        else { const q = smooth(0.05, 0.5, m), g = smooth(0, 0.35, m) * (1 - smooth(0.55, 0.8, m)), o = smooth(0.7, 1, m), c = smooth(0.55, 0.9, m); up = q; fold(q); if (m > 0.2) { draw(m > 0.8 ? 'scream' : 'sewn'); glint.visible = true; } if (m > 0.35) rot(true, true); if (m > 0.62) letGo(); cL.set(c); cR.set(c); maw.set(o * (0.55 + 0.1 * Math.sin(s.t * 5)));
          hold(1 - c); for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.x -= 1.45 * g + 0.45 * c; a.elbow.rotation.x -= 0.75 * g + 0.5 * c; a.shoulder.rotation.z += sd * 0.2 * c; } h.head.rotation.set(0.12 - 0.2 * q, 0, Math.sin(s.t * 1.1) * 0.3 * o + (m > 0.7 && m < 0.95 ? (rng() - 0.5) * 0.25 : 0)); }
        gown.rotation.z = Math.sin(s.walkPhase || 0) * 0.02;
      },
      step() { audio.step(outer.position, 0.16); },
      onPhase(p) { if (p === 'turn') { audio.later(() => audio.whisper(outer.position, 1.6), 700); audio.later(() => audio.subtleJaw(outer.position), 1750); } if (p === 'rejected') audio.later(() => audio.subtleJaw(outer.position), 350); if (p === 'slam') audio.subtleSlap(outer.position); if (p === 'jumpscare') { audio.subtleJaw(); audio.later(() => audio.subtleScream(1.15), 140); } },
    };
  },
});

// ---------------------------------------------------------------- the birthday child
monster({
  id: 'nino', name: 'The Birthday Child', difficulty: 1, doorAttack: 'scratch',
  hint: 'His hands hung almost to the floor.',
  build(ctx) {
    const { rng, audio } = ctx, skinHex = 0xb89a78, skin = css(skinHex), H0 = 0.68, tell = rng.pick(['arms', 'string', 'smile']), own = rng.chance(0.4);
    const h = ctx.makeHumanoid({ seed: rng.int(1, 9999), female: false, height: H0, width: 0.74, skin: skinHex, hair: 0x2c2018, hairStyle: 'crop', top: 'dress-shirt', shirt: 0xa89f86, collar: true, tie: 0x6a2622, print: 'none', jacket: false, skirt: false, pantsStyle: 'slacks', pants: 0x34384a, wear: null, glasses: false, shoes: 0x241e18, faceOpts: { age: 0 } }); h.head.scale.setScalar(1.16);
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    h.head.add(HAT());
    // the balloon: plain on the side you see first
    const bal = new THREE.Group(), face = balloonFace(ctx.canvasTex);
    const ball = balloon(); bal.add(ball); const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.174, 0.27, 7, 1, true, Math.PI - 0.85, 1.7), new THREE.MeshBasicMaterial({ map: face, alphaTest: 0.5 })); bal.add(mask); outer.add(bal);
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1, 0.006).translate(0, 0.5, 0), ctx.mat({ color: 0x8a8470 })); outer.add(cord);
    const maw = makeMaw(ctx, h, skinHex, { n: 11, len: 1.1, drop: 0.2, seed: 2, w: 0.08 }), glint = makeGlints(h, 0xe0b040, 0.009), cL = makeClaws(ctx, h.armL, 0.07), cR = makeClaws(ctx, h.armR, 0.07);
    let key = ''; const draw = (k) => { if (k === key) return; key = k; if (k === 'kid') { paint(ctx, h, skin, { age: 0 }, (g) => { if (tell === 'smile') { px(g, OXDARK, 7, 27, 18, 3); px(g, OXDARK, 5, 25, 2, 3); px(g, OXDARK, 25, 25, 2, 3); for (let i = 0; i < 9; i++) px(g, BONE, 7 + i * 2, 27, 1, 2); } }); return; } paint(ctx, h, skin, { age: 0 }, (g) => { voidEyes(g, 0.9); px(g, '#e0b040', 9, 16, 2, 2); px(g, '#e0b040', 21, 16, 2, 2); openMouth(g, 0.8, 2); tornCheeks(g, 8); }); };
    draw('kid'); let turn = 0, pop = 0, grow = 0, cyc = 0, A = 0, k = 0, slap = 0, m = 0; const life = faceLife(h, rng); const wr = new THREE.Vector3(), wb = new THREE.Vector3();
    const size = () => { h.body.scale.y = H0 + grow * 0.42; const l0 = tell === 'arms' ? 1.5 : 1.06, l = l0 + (1.32 - l0) * grow; for (const a of [h.armL, h.armR]) a.shoulder.scale.y = l; h.head.scale.y = 1.16 * H0 * 1.02 / h.body.scale.y; };
    const string = (dt, s) => { if (pop) return; bal.position.x = damp(bal.position.x, h.root.position.x + 0.3 + Math.sin(s.t * 0.9) * 0.05, 5, dt); bal.position.y = 1.62 + Math.sin(s.t * 1.3) * 0.03; bal.position.z = damp(bal.position.z, -0.08 - (s.moving ? 0.12 : 0), 3, dt); if (tell === 'string') { bal.position.x -= 0.0; bal.position.z = damp(bal.position.z, 0.42, 6, dt); bal.position.y = 1.5 + Math.sin(s.t * 1.3) * 0.03; } bal.rotation.y = Math.PI * turn; outer.updateMatrixWorld(true); h.armR.elbow.localToWorld(wr.set(0, -0.31, 0)); outer.worldToLocal(wr); wb.copy(bal.position); wb.y -= 0.23; cord.position.copy(wr); wb.sub(wr); cord.scale.y = wb.length(); cord.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, wb.normalize()); };
    size(); bal.position.set(0.3, 1.62, -0.08);
    return { object: outer, h, gait: 'custom', speed: 0.9, waitTime: 3.0, turns: 2.5, style: 'party', tell, get m() { return m; },
      hint: { arms: 'His hands hung almost to the floor.', string: 'There was no wind. The balloon was pulling towards you.', smile: 'He never stopped smiling. Not even to blink.' }[tell],
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), o = smooth(0.1, 0.34, t); bal.visible = cord.visible = false; pop = pop || 1; m = 1; R.slide(dt, null, 3); grow = Math.max(grow, smooth(0, 0.22, t)); size(); draw(t > 0.12 ? 'eat' : 'kid'); glint.visible = true; cL.set(1); cR.set(1); maw.set(o * (0.92 + 0.08 * Math.sin(t * 45)), o > 0.6 ? (rng() - 0.5) * 0.008 : 0); h.head.rotation.z = 0.5 * (1 - o) + Math.sin(t * 24) * 0.12 * o; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.4 - 0.2 * Math.sin(t * 26 + sd), 0, sd * 0.5); a.elbow.rotation.x = -0.4; } return; }
        if (s.phase === 'rejected') {
          A += dt; m = Math.min(1, m + dt * 2); if (!pop && A > 0.35) { pop = 1; bal.visible = cord.visible = false; audio.lightPop && audio.lightPop(); draw('eat'); glint.visible = true; } if (!pop) { turn = Math.min(1, turn + dt * 4); string(dt, s); } R.slide(dt, -WIN_X, 1.4); grow = damp(grow, pop ? (R.at ? 0.5 : 0.85) : 0, 3.2, dt); size(); cL.set(grow); cR.set(grow);
          if (!R.at) { cyc += dt * (4 + v * 3); const m = Math.min(1, Math.abs(v) / 0.3); run(ctx, h, cyc, m); h.torso.rotation.x = 0.35 * m; h.head.rotation.x = -0.35 * m; for (const [a, sd, p] of [[h.armL, -1, 0], [h.armR, 1, Math.PI]]) { a.shoulder.rotation.set(-0.5 * m + Math.sin(cyc + p) * 0.9 * m, 0, sd * 0.35); a.elbow.rotation.x = -0.3; } R.measure(); return; }
          k = Math.min(1, k + dt * 3); slap += dt; const q = smooth(0, 1, k); if (slap > 1.1) { slap = 0; audio.subtleSlap(outer.position); } maw.set(q * (0.35 + 0.3 * Math.abs(Math.sin(s.t * 6)))); h.head.rotation.z = Math.sin(s.t * 2.2) * 0.4 * q; h.torso.rotation.x = 0.04 * q; handsOnGlass(h, q, 0.35, 0.25 + 0.4 * smooth(0.8, 1.05, slap)); R.measure(); return;
        }
        R.slide(dt, null); const u = m > 0.55;
        if (s.phase === 'turn' ? s.phaseT > 0.75 : m > 0 || (own && s.phase === 'wait' && s.phaseT > 0.7)) m = Math.min(1, m + dt / 1.7);
        turn = smooth(0, 0.4, m); if (m > 0.55 && !pop) { pop = 1; bal.visible = cord.visible = false; audio.lightPop && audio.lightPop(); draw('eat'); glint.visible = true; audio.crack(outer.position); }
        if (u) { grow = damp(grow, 0.85, 4, dt); size(); cL.set(grow); cR.set(grow); const o = smooth(0.6, 0.9, m); if (s.moving) { cyc += dt * 7; run(ctx, h, cyc, 0.8); } else ctx.idlePose(h, s.t); h.torso.rotation.x = 0.25 * o; h.head.rotation.set(-0.1 * o, 0, Math.sin(s.t * 2.2) * 0.3 * o + (m < 0.95 ? (rng() - 0.5) * 0.3 : 0)); maw.set(o * (0.5 + 0.2 * Math.abs(Math.sin(s.t * 6)))); for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-0.35 * o + (s.moving ? Math.sin(cyc + sd) * 0.5 : 0), 0, sd * 0.3 * o); a.elbow.rotation.x = -0.3; } return; }
        draw('kid'); if (tell !== 'smile' && !m) life.update(dt); if (s.moving) ctx.walkCycle(h, s.walkPhase, 0.9, { bob: 0.05, armSwing: 0.18 }); else ctx.idlePose(h, s.t); h.head.rotation.set(-0.16, 0, s.moving ? 0 : 0.12);
        h.armR.shoulder.rotation.x = -0.16; if (s.phase === 'wait' && !m) h.armL.shoulder.rotation.z = -0.1 - 0.5 * Math.max(0, Math.sin(s.phaseT * 5)) * smooth(0.2, 0.5, s.phaseT) * (1 - smooth(1.4, 1.8, s.phaseT)); string(dt, s);
      },
      step() { audio.step(outer.position, 0.2); },
      onPhase(p) { if (p === 'turn') audio.later(() => audio.giggle(outer.position), 800); if (p === 'rejected') { audio.later(() => audio.crack(outer.position), 420); audio.later(() => audio.crack(outer.position), 640); } if (p === 'jumpscare') { audio.giggle(); audio.later(() => audio.subtleScream(1.35), 120); } },
    };
  },
});

// ---------------------------------------------------------------- the mimic
monster({
  id: 'imitador', name: 'The Mimic', difficulty: 3, doorAttack: 'press',
  hint: 'It turned its head when you turned yours. Look away and back: it copies you.',
  build(ctx) {
    const { rng, audio } = ctx, o = ctx.outfit(rng), h = ctx.makeHumanoid(o), outer = wrap(h), R = rig(outer, h.root), scareT = scareClock(), life = faceLife(h, rng), skin = css(o.skin);
    const maw = makeMaw(ctx, h, o.skin, { n: 9, len: 1.15, drop: 0.17, seed: 5 }); let key = '';
    const blank = (k) => { if (k === key) return; key = k; h.face.locked = true; paint(ctx, h, skin, {}, (g, w, hh) => { g.fillStyle = skin; g.fillRect(3, 10, w - 6, hh - 13); px(g, 'rgba(40,30,22,0.28)', 6, 15, 8, 4); px(g, 'rgba(40,30,22,0.28)', 18, 15, 8, 4); px(g, 'rgba(40,30,22,0.22)', 14, 20, 4, 4); if (k === 'open') { openMouth(g, 1, 1); } else px(g, 'rgba(40,30,22,0.35)', 11, 28, 10, 1); }); };
    // what you did a moment ago
    const log = [], D = 0.28, e = new THREE.Euler(), q = new THREE.Quaternion(), now = { y: 0, p: 0, r: 0, x: 0, h: 0 }; let T = 0, y0 = null;
    const copy = (dt, s, k) => {
      T += dt; if (s.cam) { s.cam.getWorldQuaternion(q); e.setFromQuaternion(q, 'YXZ'); } const P = s.player || { x: 0, y: 1.6 }; if (y0 == null) y0 = P.y; y0 = Math.max(P.y, y0 - dt * 0.02); log.push([T, e.y, e.x, e.z, P.x, P.y - y0]); while (log.length > 2 && log[1][0] < T - D) log.shift(); const L = log[0], f = Math.min(1, dt * 14);
      const yaw = Math.atan2(Math.sin(L[1]), Math.cos(L[1])); now.y += (clamp(-yaw, -1.5, 1.5) - now.y) * f; now.p += (clamp(-L[2], -0.7, 0.7) - now.p) * f; now.r += (clamp(L[3], -0.5, 0.5) - now.r) * f; now.x += (clamp(L[4], -0.45, 0.45) - now.x) * f; now.h += (clamp(L[5], -0.5, 0) - now.h) * f; // (a mirror image)
      h.head.rotation.set(now.p * k, now.y * 0.72 * k, now.r * k, 'YXZ'); h.torso.rotation.y = now.y * 0.28 * k; const c = -now.h * k; h.hips.position.y -= c; const a = Math.acos(clamp(1 - c / 0.9, -1, 1)); for (const l of [h.legL, h.legR]) { l.hip.rotation.x -= a; l.knee.rotation.x += 2 * a; l.foot.rotation.x -= a; }
    };
    let A = 0, cyc = 0, w = 0, m = 0; const own = rng.chance(0.4);
    return { object: outer, h, gait: 'custom', speed: 1.02, waitTime: 3.6, turns: 2.4, style: 'flip', tell: 'copy', get m() { return m; }, mimic: now,
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), k = smooth(0.2, 0.4, t); R.slide(dt, null, 3); blank(t > 0.18 ? 'open' : 'shut'); maw.set(k * (0.9 + 0.1 * Math.sin(t * 37)), k > 0.6 ? (rng() - 0.5) * 0.006 : 0); h.head.rotation.set(-0.1 * k, 0, 0.6 * smooth(0, 0.18, t) * (1 - k)); for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.45 * k, 0, sd * 0.3); a.elbow.rotation.x = -0.35; } return; }
        if (s.phase === 'rejected') {
          A += dt; m = Math.min(1, m + dt * 1.5); if (A > 0.9) blank(R.at && A > 3 ? 'open' : 'shut'); R.slide(dt, WIN_X, 1.2);
          if (!R.at) { cyc += dt * (3 + v * 2.6); const m = Math.min(1, Math.abs(v) / 0.3); ctx.walkCycle(h, cyc, 0.9 * m, { bob: 0.04, armSwing: 0.25 }); copy(dt, s, 1); R.measure(); return; }
          w = Math.min(1, w + dt * 2); copy(dt, s, 1); handsOnGlass(h, smooth(0, 1, w), 0.28, 0.12); maw.set(A > 3 ? 0.35 + 0.25 * Math.sin(s.t * 2) : 0); R.measure(); return;
        }
        if (s.phase === 'turn' ? s.phaseT > 0.75 : m > 0 || (own && s.phase === 'wait' && s.phaseT > 0.7)) m = Math.min(1, m + dt / 1.6);
        if (m > 0.2) blank(m > 0.7 ? 'open' : 'shut'); else life.update(dt); if (s.moving) ctx.walkCycle(h, s.walkPhase, 1, { armSwing: 0.24 }); else ctx.idlePose(h, s.t);
        copy(dt, s, smooth(9, 6, s.dist)); R.slide(dt, s.phase === 'wait' ? outer.position.x + now.x : null, 0.9);
        if (s.phase === 'turn') { const q = smooth(0, 0.18, s.phaseT) * (1 - smooth(0.5, 0.8, s.phaseT)); h.armL.shoulder.rotation.x += (-1.45 - h.armL.shoulder.rotation.x) * q; h.armL.elbow.rotation.x += (-0.15 - h.armL.elbow.rotation.x) * q; } // (presses a button that is not there, with you)
        if (m > 0) { const o = smooth(0.6, 1, m); maw.set(o * (0.45 + 0.2 * Math.sin(s.t * 3))); h.head.rotation.z += 0.45 * smooth(0.25, 0.4, m) + (m > 0.3 && m < 0.75 ? (rng() - 0.5) * 0.3 : 0); }
      },
      onPhase(p) { if (p === 'turn') audio.later(() => { audio.crack(outer.position); }, 1250); if (p === 'rejected') audio.later(() => audio.subtleTick && audio.subtleTick(outer.position, 3), 900); if (p === 'jumpscare') { audio.crack(); audio.later(() => audio.subtleScream(0.95), 180); } },
    };
  },
});
