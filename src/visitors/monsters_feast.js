// Three guests of the parties the hotel gave before the fire.
//   novia     the bride: a veil to the chin. At the doors she lifts it.
//   nino      the birthday child: his arms are too long and his balloon looks round by itself.
//   imitador  the mimic: a perfect person in every way, only it moves when you move. Turn your head and see.
import * as THREE from 'three';
import { monster } from './registry.js';
import { faceLife } from './kit.js';
import { propMesh } from '../style/wear.js';
import { css, clamp, smooth, damp, px, paint, openMouth, tornCheeks, voidEyes, bloodTears, makeMaw, makeGlints, makeClaws, rig, handsOnGlass, resetPose, wrap, scareClock, WIN_X, INK, BONE, SOCKET, OXBLOOD, OXDARK, BRUISE } from './monsters_subtle.js';

const cone = (r0, r1, h, n = 9) => new THREE.CylinderGeometry(r0, r1, h, n, 1, true);
/** Lace: a net with flowers in it, drawn, with real holes. */
const lace = (ctx, w, h, hem) => { const t = ctx.canvasTex(w, h, (g) => { g.clearRect(0, 0, w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const net = (x + y) % 3 === 0 || (x - y + 99) % 3 === 0, edge = x < 2 || x > w - 3 || y > h - 4, bloom = Math.hypot((x % 10) - 5, (y % 12) - 6) < 2.1; if (net || edge || bloom) { g.fillStyle = edge ? '#aaa28a' : bloom ? '#b8b096' : '#8f8872'; g.fillRect(x, y, 1, 1); } } if (hem) for (let i = 0; i < w; i++) { const q = 3 + (i * 7) % 9; g.fillStyle = OXDARK; g.fillRect(i, h - q, 1, q); } }); return t; };
/** Forward run with the arms where fn puts them; the walk's own swing is replaced. */
const run = (ctx, h, cyc, k) => ctx.walkCycle(h, cyc, k, { bob: 0.06, armSwing: 0 });

// ---------------------------------------------------------------- the bride
monster({
  id: 'novia', name: 'The Bride', difficulty: 2, doorAttack: 'blood', light: 'blank',
  hint: 'The veil never moved with her breath. She was not breathing.',
  build(ctx) {
    const { rng, audio } = ctx, skinHex = 0x9c9680, skin = css(skinHex);
    const h = ctx.makeHumanoid({ seed: rng.int(1, 9999), female: true, height: 1.0, width: 0.92, skin: skinHex, hair: 0x1c1612, hairStyle: 'long', top: 'dress-shirt', shirt: 0xb4ac94, collar: false, tie: false, print: 'none', jacket: false, skirt: 0xb0a890, socks: null, wear: null, glasses: false, shoes: 0x8a8470, faceOpts: { age: 0.1 } });
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    // the gown: to the floor, its hem has been through something
    const gown = propMesh([[cone(0.15, 0.27, 0.42), 0xb2aa92, 0, -0.17, 0], [cone(0.27, 0.4, 0.4), 0xaaa28a, 0, -0.57, 0], [cone(0.4, 0.45, 0.13), 0x6a4a3e, 0, -0.835, 0], ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.698; return [[0.035, 0.6, 0.02], i % 2 ? 0x9c947c : 0xbab29a, Math.sin(a) * 0.29, -0.5, Math.cos(a) * 0.29, -Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2]; }), [[0.3, 0.05, 0.26], 0x8c846c, 0, 0.03, 0]], { side: THREE.DoubleSide }); h.hips.add(gown); // (over the skirt)
    const train = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0, 3, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.62), ctx.mat({ map: lace(ctx, 40, 50, true), alphaTest: 0.5, side: THREE.DoubleSide })); train.position.y = 0.02; h.root.add(train);
    // the veil: a front that turns on the crown of her head, and what hangs behind
    const tex = lace(ctx, 36, 40, false), vm = ctx.mat({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }); const veil = new THREE.Group(); veil.position.set(0, 0.25, 0.03); h.head.add(veil);
    const front = new THREE.CylinderGeometry(0.125, 0.165, 0.33, 9, 1, true, -1.35, 2.7).translate(0, -0.165, -0.02); veil.add(new THREE.Mesh(front, vm)); const back = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.26, 0.75, 9, 1, true, 1.3, 3.68).translate(0, -0.12, -0.01), vm); h.head.add(back);
    h.head.add(propMesh([[new THREE.CylinderGeometry(0.108, 0.125, 0.05, 9), 0x9a927a, 0, 0.255, 0], ...Array.from({ length: 11 }, (_, i) => { const a = i * 0.571; return [new THREE.IcosahedronGeometry(0.021, 0), i % 3 ? 0x8a826a : 0x5a2a24, Math.sin(a) * 0.125, 0.262, Math.cos(a) * 0.125]; })]));
    const posy = propMesh([...Array.from({ length: 10 }, (_, i) => { const a = i * 2.4, r = 0.02 + i * 0.0075; return [new THREE.IcosahedronGeometry(0.032, 0), [0x4a241e, 0x6a5a44, 0x3a1a16, 0x7a6e54][i % 4], Math.cos(a) * r, 0.05 + (i % 3) * 0.012, Math.sin(a) * r]; }), [[0.03, 0.17, 0.03], 0x2e3220, 0, -0.05, 0], [[0.012, 0.2, 0.004], 0x8a826a, 0.03, -0.14, 0.01, 0, 0, 0.2], [[0.012, 0.24, 0.004], 0x8a826a, -0.02, -0.15, 0.01, 0, 0, -0.1]]); h.torso.add(posy); posy.position.set(0, 0.17, 0.33);
    const maw = makeMaw(ctx, h, skinHex, { n: 10, len: 1.25, drop: 0.19, seed: 6 }), glint = makeGlints(h, 0xd8d0b0, 0.007), cL = makeClaws(ctx, h.armL, 0.09, 0x2a1814), cR = makeClaws(ctx, h.armR, 0.09, 0x2a1814);
    let key = ''; const draw = (k) => { if (k === key) return; key = k; paint(ctx, h, skin, { age: 0.2 }, (g) => { voidEyes(g, 0.75, true); for (const cx of [10, 22]) for (let i = 0; i < 4; i++) { px(g, '#5c5240', cx - 5 + i * 3, 13, 1, 9); } px(g, '#5c5240', 6, 17, 9, 1); px(g, '#5c5240', 18, 17, 9, 1); bloodTears(g, 9); if (k === 'scream') { openMouth(g, 1, 2); tornCheeks(g, 6); } else { px(g, OXDARK, 11, 29, 11, 1); for (let i = 0; i < 5; i++) px(g, '#5c5240', 11 + i * 2, 27, 1, 5); } }); };
    draw('sewn'); let up = 0, cyc = 0, A = 0, k = 0, bash = 0;
    const hold = (q) => { h.armL.shoulder.rotation.set(-0.62 * q, 0, -0.1 + 0.38 * q); h.armR.shoulder.rotation.set(-0.62 * q, 0, 0.1 - 0.38 * q); h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -1.05 * q; h.armL.elbow.rotation.z = 0.2 * q; h.armR.elbow.rotation.z = -0.2 * q; };
    const lift = (dt, to, sp) => { up = damp(up, to, sp, dt); veil.rotation.x = -2.5 * up; };
    return { object: outer, h, gait: 'custom', speed: 0.8, waitTime: 3.4,
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s); train.visible = s.phase !== 'jumpscare';
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), o = smooth(0.14, 0.34, t); R.slide(dt, null, 3); lift(dt, 1, 22); draw(t > 0.16 ? 'scream' : 'sewn'); posy.visible = false; glint.visible = true; cL.set(1); cR.set(1); maw.set(o * (0.9 + 0.1 * Math.sin(t * 41)), o > 0.6 ? (rng() - 0.5) * 0.007 : 0); h.head.rotation.x = 0.3 * (1 - o) - 0.15 * o; h.head.rotation.z = Math.sin(t * 27) * 0.09 * o; h.torso.rotation.x = 0.2 * o; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.5, 0, sd * (0.6 - 0.35 * o)); a.elbow.rotation.x = -0.3 - 0.2 * Math.sin(t * 22 + sd); } return; }
        if (s.phase === 'rejected') {
          A += dt; lift(dt, 1, 5); glint.visible = true; R.slide(dt, WIN_X, 1.5); if (A > 0.25) posy.visible = false; cL.set(1); cR.set(1);
          if (!R.at) { cyc += dt * (3 + v * 2.4); const m = Math.min(1, Math.abs(v) / 0.3); run(ctx, h, cyc, 0.7 * m); h.torso.rotation.x = 0.1 + 0.2 * m; h.head.rotation.x = -0.2 * m; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.35 * m, 0, sd * 0.25); a.elbow.rotation.x = -0.25; } R.measure(); return; }
          k = Math.min(1, k + dt * 2.5); bash += dt; if (bash > 1.7) { bash = 0; audio.subtleHeadbutt(outer.position); } const q = smooth(0, 1, k); draw(k > 0.6 ? 'scream' : 'sewn'); maw.set(q * (0.6 + 0.25 * Math.sin(s.t * 3)), (rng() - 0.5) * 0.002); h.torso.rotation.x = 0.06 * q; h.head.rotation.z = Math.sin(s.t * 1.1) * 0.25 * q; h.head.rotation.x = (-0.05 - 0.14 * smooth(1.3, 1.7, bash)) * q; handsOnGlass(h, q, 0.2, 0.15); R.measure(); return;
        }
        // she comes up the aisle; nothing of her moves but the feet
        R.slide(dt, null); draw('sewn'); if (s.moving) { ctx.walkCycle(h, s.walkPhase, 0.45, { bob: 0.015, armSwing: 0 }); h.torso.rotation.set(0, 0, 0); } h.head.rotation.set(0.2, 0, 0); hold(1);
        if (s.phase === 'wait') { const t = s.phaseT, q = smooth(0.7, 2.7, t); lift(dt, q, 14); h.head.rotation.x = 0.2 - 0.26 * q; const a = Math.sin(clamp((t - 0.4) / 2.6, 0, 1) * Math.PI); h.armL.shoulder.rotation.x = -0.62 - 1.35 * a; h.armL.elbow.rotation.x = -1.05 - 0.75 * a; h.armL.shoulder.rotation.z = -0.1 + 0.38 * (1 - a); } else lift(dt, s.phase === 'enter' ? 1 : 0, 6);
        gown.rotation.z = Math.sin(s.walkPhase || 0) * 0.02;
      },
      step() { audio.step(outer.position, 0.16); },
      onPhase(p) { if (p === 'wait') audio.whisper(outer.position, 1.6); if (p === 'rejected') audio.later(() => audio.subtleJaw(outer.position), 350); if (p === 'slam') audio.subtleSlap(outer.position); if (p === 'jumpscare') { audio.subtleJaw(); audio.later(() => audio.subtleScream(1.15), 140); } },
    };
  },
});

// ---------------------------------------------------------------- the birthday child
monster({
  id: 'nino', name: 'The Birthday Child', difficulty: 1, doorAttack: 'scratch',
  hint: 'His hands were almost on the floor. And the balloon turned round to look at you.',
  build(ctx) {
    const { rng, audio } = ctx, skinHex = 0xb89a78, skin = css(skinHex), H0 = 0.68;
    const h = ctx.makeHumanoid({ seed: rng.int(1, 9999), female: false, height: H0, width: 0.74, skin: skinHex, hair: 0x2c2018, hairStyle: 'crop', top: 'dress-shirt', shirt: 0xa89f86, collar: true, tie: 0x6a2622, print: 'none', jacket: false, skirt: false, pantsStyle: 'slacks', pants: 0x34384a, wear: null, glasses: false, shoes: 0x241e18, faceOpts: { age: 0 } }); h.head.scale.setScalar(1.16);
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    h.head.add(propMesh([[new THREE.ConeGeometry(0.07, 0.2, 8), 0x7a2a26, 0.02, 0.35, 0, 0, 0, -0.16], [new THREE.CylinderGeometry(0.073, 0.073, 0.016, 8), 0xa8903c, 0.004, 0.258, 0, 0, 0, -0.16], [new THREE.IcosahedronGeometry(0.025, 0), 0xa8903c, 0.036, 0.455, 0], ...[0.3, 0.36, 0.41].map((y, i) => [[0.02, 0.02, 0.15 - i * 0.045], i % 2 ? 0x3c5668 : 0xa8903c, 0.012 + i * 0.008, y, 0])]));
    // the balloon: plain on the side you see first
    const bal = new THREE.Group(), face = ctx.canvasTex(24, 26, (g) => { g.clearRect(0, 0, 24, 26); const b = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const x of [4, 14]) { b(INK, x, 5, 6, 7); b(BONE, x + 2, 8, 2, 2); } b(INK, 3, 16, 18, 6); b(INK, 1, 14, 3, 3); b(INK, 20, 14, 3, 3); for (let i = 0; i < 8; i++) { b(BONE, 4 + i * 2, 16, 1, 2); b(BONE, 5 + i * 2, 20, 1, 2); } });
    const ball = propMesh([[new THREE.IcosahedronGeometry(0.17, 1).scale(1, 1.2, 1), 0x7e2420, 0, 0, 0], [new THREE.ConeGeometry(0.03, 0.05, 5), 0x5e1c16, 0, -0.215, 0]]); bal.add(ball); const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.174, 0.27, 7, 1, true, Math.PI - 0.85, 1.7), new THREE.MeshBasicMaterial({ map: face, alphaTest: 0.5 })); bal.add(mask); outer.add(bal);
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.006, 1, 0.006).translate(0, 0.5, 0), ctx.mat({ color: 0x8a8470 })); outer.add(cord);
    const maw = makeMaw(ctx, h, skinHex, { n: 11, len: 1.1, drop: 0.2, seed: 2, w: 0.08 }), glint = makeGlints(h, 0xe0b040, 0.009), cL = makeClaws(ctx, h.armL, 0.07), cR = makeClaws(ctx, h.armR, 0.07);
    let key = ''; const draw = (k) => { if (k === key) return; key = k; if (k === 'kid') { paint(ctx, h, skin, { age: 0 }, (g) => { px(g, OXBLOOD, 11, 29, 10, 1); px(g, '#c87a6a', 5, 23, 4, 2); px(g, '#c87a6a', 23, 23, 4, 2); }); return; } paint(ctx, h, skin, { age: 0 }, (g) => { voidEyes(g, 0.9); px(g, '#e0b040', 9, 16, 2, 2); px(g, '#e0b040', 21, 16, 2, 2); openMouth(g, 0.8, 2); tornCheeks(g, 8); }); };
    draw('kid'); let turn = 0, pop = 0, grow = 0, cyc = 0, A = 0, k = 0, slap = 0; const wr = new THREE.Vector3(), wb = new THREE.Vector3();
    const size = () => { h.body.scale.y = H0 + grow * 0.42; const l = 1.5 - grow * 0.18; for (const a of [h.armL, h.armR]) a.shoulder.scale.y = l; h.head.scale.y = 1.16 * H0 * 1.02 / h.body.scale.y; };
    const string = (dt, s) => { if (pop) return; bal.position.x = damp(bal.position.x, h.root.position.x + 0.3 + Math.sin(s.t * 0.9) * 0.05, 5, dt); bal.position.y = 1.62 + Math.sin(s.t * 1.3) * 0.03; bal.position.z = damp(bal.position.z, -0.08 - (s.moving ? 0.12 : 0), 3, dt); bal.rotation.y = Math.PI * turn; outer.updateMatrixWorld(true); h.armR.elbow.localToWorld(wr.set(0, -0.31, 0)); outer.worldToLocal(wr); wb.copy(bal.position); wb.y -= 0.23; cord.position.copy(wr); wb.sub(wr); cord.scale.y = wb.length(); cord.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, wb.normalize()); };
    size(); bal.position.set(0.3, 1.62, -0.08);
    return { object: outer, h, gait: 'custom', speed: 0.85, waitTime: 3.0,
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), o = smooth(0.1, 0.34, t); bal.visible = cord.visible = false; pop = pop || 1; R.slide(dt, null, 3); grow = Math.max(grow, smooth(0, 0.22, t)); size(); draw(t > 0.12 ? 'eat' : 'kid'); glint.visible = true; cL.set(1); cR.set(1); maw.set(o * (0.92 + 0.08 * Math.sin(t * 45)), o > 0.6 ? (rng() - 0.5) * 0.008 : 0); h.head.rotation.z = 0.5 * (1 - o) + Math.sin(t * 24) * 0.12 * o; for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.4 - 0.2 * Math.sin(t * 26 + sd), 0, sd * 0.5); a.elbow.rotation.x = -0.4; } return; }
        if (s.phase === 'rejected') {
          A += dt; if (!pop && A > 0.35) { pop = 1; bal.visible = cord.visible = false; audio.lightPop && audio.lightPop(); draw('eat'); glint.visible = true; } if (!pop) { turn = Math.min(1, turn + dt * 4); string(dt, s); } R.slide(dt, -WIN_X, 1.4); grow = damp(grow, pop ? 1 : 0, 3.2, dt); size(); cL.set(grow); cR.set(grow);
          if (!R.at) { cyc += dt * (4 + v * 3); const m = Math.min(1, Math.abs(v) / 0.3); run(ctx, h, cyc, m); h.torso.rotation.x = 0.35 * m; h.head.rotation.x = -0.35 * m; for (const [a, sd, p] of [[h.armL, -1, 0], [h.armR, 1, Math.PI]]) { a.shoulder.rotation.set(-0.5 * m + Math.sin(cyc + p) * 0.9 * m, 0, sd * 0.35); a.elbow.rotation.x = -0.3; } R.measure(); return; }
          k = Math.min(1, k + dt * 3); slap += dt; const q = smooth(0, 1, k); if (slap > 1.1) { slap = 0; audio.subtleSlap(outer.position); } maw.set(q * (0.35 + 0.3 * Math.abs(Math.sin(s.t * 6)))); h.head.rotation.z = Math.sin(s.t * 2.2) * 0.4 * q; h.torso.rotation.x = 0.04 * q; handsOnGlass(h, q, 0.35, 0.25 + 0.4 * smooth(0.8, 1.05, slap)); R.measure(); return;
        }
        R.slide(dt, null); draw('kid'); if (s.moving) ctx.walkCycle(h, s.walkPhase, 0.9, { bob: 0.05, armSwing: 0.18 }); else ctx.idlePose(h, s.t); h.head.rotation.set(-0.16, 0, s.moving ? 0 : 0.12);
        h.armR.shoulder.rotation.x = -0.16; if (s.phase === 'wait') { turn = smooth(1.0, 2.4, s.phaseT); h.armL.shoulder.rotation.z = -0.1 - 0.5 * Math.max(0, Math.sin(s.phaseT * 5)) * smooth(0.2, 0.5, s.phaseT) * (1 - smooth(1.4, 1.8, s.phaseT)); } string(dt, s);
      },
      step() { audio.step(outer.position, 0.2); if (rng.chance(0.2)) audio.giggle(outer.position); },
      onPhase(p) { if (p === 'wait') audio.giggle(outer.position); if (p === 'rejected') { audio.later(() => audio.crack(outer.position), 420); audio.later(() => audio.crack(outer.position), 640); } if (p === 'jumpscare') { audio.giggle(); audio.later(() => audio.subtleScream(1.35), 120); } },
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
    let A = 0, cyc = 0, w = 0;
    return { object: outer, h, gait: 'custom', speed: 1.02, waitTime: 3.6, mimic: now,
      update(dt, s) {
        resetPose(h); const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') { const t = scareT(s, dt), k = smooth(0.2, 0.4, t); R.slide(dt, null, 3); blank(t > 0.18 ? 'open' : 'shut'); maw.set(k * (0.9 + 0.1 * Math.sin(t * 37)), k > 0.6 ? (rng() - 0.5) * 0.006 : 0); h.head.rotation.set(-0.1 * k, 0, 0.6 * smooth(0, 0.18, t) * (1 - k)); for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.45 * k, 0, sd * 0.3); a.elbow.rotation.x = -0.35; } return; }
        if (s.phase === 'rejected') {
          A += dt; if (A > 0.9) blank(R.at && A > 3 ? 'open' : 'shut'); R.slide(dt, WIN_X, 1.2);
          if (!R.at) { cyc += dt * (3 + v * 2.6); const m = Math.min(1, Math.abs(v) / 0.3); ctx.walkCycle(h, cyc, 0.9 * m, { bob: 0.04, armSwing: 0.25 }); copy(dt, s, 1); R.measure(); return; }
          w = Math.min(1, w + dt * 2); copy(dt, s, 1); handsOnGlass(h, smooth(0, 1, w), 0.28, 0.12); maw.set(A > 3 ? 0.35 + 0.25 * Math.sin(s.t * 2) : 0); R.measure(); return;
        }
        life.update(dt); if (s.moving) ctx.walkCycle(h, s.walkPhase, 1, { armSwing: 0.24 }); else ctx.idlePose(h, s.t);
        copy(dt, s, smooth(9, 6, s.dist)); R.slide(dt, s.phase === 'wait' ? outer.position.x + now.x : null, 0.9);
      },
      onPhase(p) { if (p === 'rejected') audio.later(() => audio.subtleTick && audio.subtleTick(outer.position, 3), 900); if (p === 'jumpscare') { audio.crack(); audio.later(() => audio.subtleScream(0.95), 180); } },
    };
  },
});
