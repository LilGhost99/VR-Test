// What a visitor does to the shut doors, made physical: hands that really land on the glass, faces that really press into it,
// and marks (glass.js) printed from whatever part of the body is touching, where it touches.
//
// Once a frame after the visitor has posed itself (main.js updateVisitor, phase 'rejected'):
//   1. press    the body moves up (and leans) until its face is where this one's PROFILE wants it: on the pane, grinding on it,
//               hovering a hand's breadth away, or thrown at it when the engine reports a blow (impact())
//   2. hands    each arm is solved (two-bone IK) so that its palm or fingertips are on the glass: following its own animation
//               ('snap'), or one of the plans below (slap, plant, rake, tap, draw, chop)
//   3. print    triangles within a few mm..cm of the pane are rasterised into it; claw tips leave lines along their path
// undo() takes 1 and 2 off again before the visitor's next update, so its own animation never knows.
import * as THREE from 'three';
import { WIN } from './elevator.js';
import { audio } from './audio.js';
import { closeHand, FIST } from './humanoid.js';

export const PLANE = -1.078; // where skin stops: just inside the window opening (the marks are 11 mm further in)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();

// face:  how  'press' stays on the pane | 'grind' rubs in circles | 'near' hovers `gap` away | null (its own business)
//        kind what the skin leaves; bash: a blow throws it at the pane; crack: 0..1 how badly the glass takes it
//        eyes: something running out of the eyes; ring: something torn open round the face
// hands: plan per arm [left on screen, right on screen] or one for both; kind: what the palms leave; claws: what the tips do
// breath: seconds between breaths (dir -1 down, +1 up: it hangs upside down)
export const PROFILE = {
  smiler: { face: { how: 'press', kind: 'grease', sway: 0.02, bash: 0.5 }, hands: 'smile', kind: 'grease', breath: 1.5 },
  backwards: { face: { how: 'near', gap: 0.07, kind: 'blood', bash: 1, crack: 0.8, amount: 0.9 }, hands: 'slap', kind: 'blood', body: 'blood' },
  'tall-man': { face: { how: 'near', gap: 0.03, kind: 'grease', bash: 0.4 }, hands: 'rake', kind: 'grime', claws: 'scratch', breath: 1.9, dir: 1 },
  crawler: { face: { how: 'press', kind: 'grease', sway: 0.03 }, hands: 'rake', quick: 0.62, down: true, kind: 'grime', claws: 'scratch', breath: 0.8, dir: 1 },
  'spider-arms': { face: { how: 'press', kind: 'grease', sway: 0.015 }, hands: 'slap', kind: 'grime', breath: 1.2 },
  hollow: { face: { how: 'press', kind: 'grease', bash: 1, crack: 0.75, eyes: 'ichor', sway: 0.012 }, hands: 'rake', kind: 'ichor', claws: 'scratch', palms: 0.5 },
  twins: { face: { how: 'press', kind: 'grease', amount: 0.8 }, hands: 'plant', kind: 'grease', sync: true, breath: 2.2 },
  backknees: { face: { how: 'near', gap: 0.02, kind: 'grease', bash: 0.8, crack: 0.45 }, hands: 'rake', kind: 'grime', claws: 'scratch', palms: 0.3 },
  floater: { face: { how: 'near', gap: 0.015, kind: 'frost' }, hands: 'tap', kind: 'frost', claws: 'scratch', frost: 0.16, down: true },
  stare: { face: { how: 'near', gap: 0.035, kind: 'grease' }, hands: 'plant', kind: 'grease', breath: 3.2 },
  'open-face': { face: { how: 'grind', kind: 'blood', bash: 1, crack: 0.7, r: 0.035, ring: 'blood' }, hands: 'slap', kind: 'blood' },
  butcher: { face: { how: 'near', gap: 0.045, kind: 'grease' }, hands: ['plant', 'chop'], kind: 'blood', breath: 1.3 },
  'neck-snap': { face: { how: 'press', kind: 'grease', sway: 0.025 }, hands: 'plant', kind: 'grease', breath: 1.1, dir: 1 },
  rider: { face: { how: 'press', kind: 'grease', sway: 0.012 }, hands: 'rake', kind: 'grime', palms: 0.4, claws: 'scratch', breath: 1.0 },
  novia: { face: { how: 'press', kind: 'blood', bash: 0.8, crack: 0.5, sway: 0.02 }, hands: 'rake', kind: 'blood', claws: 'scratch', breath: 1.6 },
  nino: { face: { how: 'press', kind: 'grease', sway: 0.03 }, hands: 'slap', kind: 'grime', breath: 2.4 },
  imitador: { face: { how: 'near', gap: 0.02, kind: 'grease', bash: 0.4 }, hands: 'plant', kind: 'grease', sync: true, breath: 1.8 },
  human: { face: { how: null }, hands: 'snap', kind: 'grease', amount: 0.7 },
};

const _a = V(), _b = V(), _c = V(), _d = V(), _n = V(), _q = Q(), _q2 = Q(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), DOWN = new THREE.Vector3(0, -1, 0);
const FLAT = Q().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI); // palm to the glass, fingers up (hand frame: fingers -Y, palm +Z)
const PALM = new THREE.Vector3(0, -0.032, 0.014), TIP = new THREE.Vector3(0, -0.112, 0.012);

export function createContact({ game, glass, camera, haptics }) {
  let st = null; // the visitor being handled

  // ---------------------------------------------------------------- what it is made of
  function meshesUnder(node, skip) { const out = []; if (!node) return out; (function walk(o) { if (skip && skip.has(o)) return; if (o.isMesh && o.geometry.attributes.position && !o.isSkinnedMesh) out.push(o); for (const c of o.children) walk(c); })(node); return out; }
  /** The far ends of a clawed hand's fingers, in its own space: picks points that stick out furthest and are apart. */
  function tipsOf(mesh) {
    if (mesh.userData.tips) return mesh.userData.tips;
    const P = mesh.geometry.attributes.position, l = []; let lo = 1e9; for (let i = 0; i < P.count; i++) { const v = V().fromBufferAttribute(P, i); l.push(v); lo = Math.min(lo, v.y); }
    l.sort((a, b) => a.y - b.y); const out = []; for (const v of l) { if (v.y > lo * 0.55 || out.length >= 5) break; if (out.every((o) => Math.hypot(o.x - v.x, o.z - v.z) > 0.012)) out.push(v); }
    return (mesh.userData.tips = out);
  }
  function begin(v) {
    const inst = v.inst, P = PROFILE[v.def.kind === 'human' ? 'human' : v.def.id] || PROFILE.human, G = inst.glass || {};
    const people = [inst.h, ...(G.twin ? [G.twin] : [])].filter((h) => h && h.armL && h.head);
    const S = { v, P, t: 0, n: 0, tick: 0, rigs: [], shift: V(), lean: 0, on: 0, hit: -9, hitK: 0, breathT: 0.7, frostT: 0, extra: G.extra || [], extraClaws: G.claws || [], blade: G.blade || null, trail: new Map(), saved: null, sounds: 0 };
    people.forEach((h, k) => {
      const inArms = new Set([h.armL.shoulder, h.armR.shoulder, h.hair, h.swing, ...(G.extraRoots || [])]);
      const face = k === 0 && inst.face ? inst.face : h.head, hs = new Set([h.hair, h.swing]);
      const R = { h, face, hair: [...meshesUnder(h.hair), ...meshesUnder(h.swing), ...meshesUnder(h.neck, new Set([h.head]))], head: meshesUnder(face, hs), core: meshesUnder(h.torso, new Set([...inArms, h.neck])).concat(meshesUnder(h.hips, new Set([...inArms, h.torso]))).filter((m) => !(G.loose || []).includes(m)), arms: [], cw: V(), slideX: 0 };
      if (P.hands && !G.onlyLimbs) for (const [i, arm] of [h.armL, h.armR].entries()) {
        const claws = arm.hand.children.filter((m) => m.isMesh);
        R.arms.push({ arm, claws, i, plan: null, w: 0, phase: 'air', t: 0, dur: 0.5, from: V(), to: V(), at: V(), lift: 0.12, roll: 0, tilt: 0, drag: V(), stay: 0.5, load: 1, down: false, seed: v.rng(), saved: null, n: 0 });
      }
      if (k === 0) for (const L of G.limbs || []) { // more arms: one stiff piece below the elbow, fingers and all
        if (L.hand) { R.arms.push({ arm: { shoulder: L.shoulder, elbow: L.elbow, hand: L.hand }, skin: L.skin, claws: L.claws, i: R.arms.length, plan: null, phase: 'air', t: 0, dur: 0.5, from: V(), to: V(), at: V(), lift: 0.12, roll: 0, tilt: 0, drag: V(), stay: 0.5, seed: v.rng(), n: 0 }); continue; }
        const mesh = L.lower, g = mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const end = L.end || (L.end = new THREE.Object3D()); end.position.set(0, mesh.position.y + g.boundingBox.min.y, 0); if (!end.parent) L.elbow.add(end);
        R.arms.push({ arm: { shoulder: L.shoulder, elbow: L.elbow, hand: end }, stiff: mesh, claws: [], i: R.arms.length, plan: null, phase: 'air', t: 0, dur: 0.5, from: V(), to: V(), at: V(), lift: 0.12, roll: 0, tilt: 0, drag: V(), stay: 0.5, seed: v.rng(), n: 0 });
      }
      for (const A of R.arms) { A.all = meshesUnder(A.arm.shoulder);  const t = A.claws.flatMap((m) => tipsOf(m).map((p) => p.clone().applyMatrix4((m.updateMatrix(), m.matrix)))); if (t.length) A.tip = t.reduce((a, b) => (b.y < a.y ? b : a)).setX(0); }
      S.rigs.push(R);
    });
    return S;
  }

  // ---------------------------------------------------------------- arms
  let beat = 0; // frames
  /** Two-bone solve: the hand's `local` point at world T, the hand turned to q, the elbow towards `pole`. */
  function reach(arm, T, q, local, pole) {
    const { shoulder, elbow, hand } = arm, par = shoulder.parent; par.updateWorldMatrix(true, false);
    const sc = _a.setFromMatrixColumn(par.matrixWorld, 0).length(), L1 = Math.abs(elbow.position.y) * sc, L2 = Math.abs(hand.position.y) * sc, hs = hand.scale.y * sc;
    const S = _a.copy(shoulder.position).applyMatrix4(par.matrixWorld), W = q ? _b.copy(local).multiplyScalar(hs).applyQuaternion(q).negate().add(T) : _b.copy(T);
    const dir = _c.subVectors(W, S); let d = dir.length(); const max = (L1 + L2) * 0.992, min = Math.abs(L1 - L2) * 1.05 + 0.02; dir.divideScalar(d || 1); d = clamp(d, min, max);
    const cosB = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1), bend = Math.PI - Math.acos(cosB); // 0 = straight
    // where the hand would be with only the elbow bent, then turn that onto the target; then roll the elbow towards the pole
    const v0 = _d.set(0, -L1 - L2 * Math.cos(bend), L2 * Math.sin(bend)).normalize(), qs = _q.setFromUnitVectors(v0, dir);
    const e = _n.set(0, -1, 0).applyQuaternion(qs); e.addScaledVector(dir, -e.dot(dir)); const p = pole.clone().addScaledVector(dir, -pole.dot(dir));
    if (e.lengthSq() > 1e-6 && p.lengthSq() > 1e-6) { e.normalize(); p.normalize(); const a = Math.atan2(_d.crossVectors(e, p).dot(dir), clamp(e.dot(p), -1, 1)); qs.premultiply(_q2.setFromAxisAngle(dir, a)); }
    par.getWorldQuaternion(_q2); shoulder.quaternion.copy(_q2.invert()).multiply(qs); elbow.rotation.set(-bend, 0, 0);
    // the hand: undo everything above it
    const qe = qs.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -bend)); if (q) { const w = arm.wrist || (arm.wrist = { q: new THREE.Quaternion(), at: -9 }); if (beat - w.at > 1) w.q.copy(hand.quaternion); w.at = beat; w.q.rotateTowards(qe.invert().multiply(q), 0.24); hand.quaternion.copy(w.q); } // (a wrist turns, it does not flip)
    if (arm.carry && q) { // what it holds hangs on the forearm: turn it with the hand
      const c = arm.carry, g = c.node, dq = hand.quaternion.clone().multiply(c.hand); g.quaternion.copy(dq).multiply(c.q); g.position.copy(c.p).sub(hand.position).applyQuaternion(dq).add(hand.position);
    }
    shoulder.updateWorldMatrix(false, true); return d >= max - 1e-3;
  }
  const paneX = (x) => glass.centre(x);
  /** Somewhere on the glass beside, under or over the face, that this arm can get to. */
  function spot(S, R, A, out) {
    const f = R.fc, r = S.v.rng, sh = A.arm.shoulder.getWorldPosition(_a), side = A.sd, px = paneX(f.x);
    let best = null, bs = -1e9;
    for (let i = 0; i < 14; i++) {
      const other = r() < 0.3, cx = other ? -px : px, x = clamp(cx + (r() * 2 - 1) * 0.125 + (other ? 0 : side * 0.05), cx - 0.135, cx + 0.135), y = clamp(f.y + (S.P.down ? 1 : -1) * (0.05 + r() * 0.42) + (r() < 0.3 ? 0.32 : 0), WIN.y0 + 0.07, WIN.y1 - 0.13);
      const d = Math.hypot(x - sh.x, y - sh.y, PLANE - sh.z), can = A.can || (A.can = Math.abs(A.arm.elbow.position.y) + Math.abs(A.arm.hand.position.y)), far = Math.hypot(x - f.x, y - f.y);
      let s = r() * 0.15 - Math.max(0, d - can * 0.94) * 9 - Math.max(0, 0.2 - far) * 9 - glass.cover(x, y, 0.06) * 0.7 - Math.max(0, side * (f.x - x) - (other ? 9 : 0.02)) * 3;
      if (S.art) s -= Math.max(0, 0.2 - Math.hypot(S.art.x - x, S.art.y - y)) * 14; // not over the drawing
      for (const o of R.arms) if (o !== A) s -= Math.max(0, 0.17 - Math.hypot(o.to.x - x, o.to.y - y)) * 5; s -= Math.max(0, 0.13 - Math.hypot(A.to.x - x, A.to.y - y)) * 4;
      if (s > bs) { bs = s; best = [x, y]; }
    }
    return out.set(best[0], best[1], PLANE);
  }
  const plans = {
    // lands hard, sticks, slides a little under its own weight, comes off
    slap: (S, R, A, r) => { spot(S, R, A, A.to); A.lift = 0.2; A.dur = 0.3 + r() * 0.25; A.stay = 0.25 + r() * 0.55; A.roll = (r() - 0.5) * 0.7; A.tilt = 0; A.drag.set((r() - 0.5) * 0.03, r() < 0.55 ? -0.05 - r() * 0.14 : -0.01, 0); A.local = PALM; },
    // both palms flat on the pane, shifting now and then, like somebody trying to see in
    plant: (S, R, A, r) => { spot(S, R, A, A.to); A.lift = 0.05; A.dur = 0.55 + r() * 0.3; A.stay = 1.4 + r() * 1.8; A.roll = (A.to.x < R.fc.x ? 1 : -1) * (0.1 + r() * 0.3); A.tilt = 0; A.drag.set(0, -0.012 - r() * 0.03, 0); A.local = PALM; },
    // claws: up high, then dragged down the pane
    rake: (S, R, A, r) => { spot(S, R, A, A.to); A.to.y = clamp(Math.max(A.to.y, R.fc.y - 0.02) + 0.05 + r() * 0.12, WIN.y0 + 0.3, WIN.y1 - 0.08); const over = Math.abs(A.to.x - R.fc.x) < 0.125, low = R.fc.y < 1.45; if (over && !low) A.to.y = Math.min(A.to.y, R.fc.y - 0.17); /* not over its own eyes */ A.lift = 0.1; A.dur = 0.35 + r() * 0.3; A.stay = 0.6 + r() * 0.45; A.roll = (r() - 0.5) * 0.5; A.tilt = 0.5; A.drag.set((r() - 0.5) * 0.14, -0.3 - r() * 0.25, 0); if (over && low) A.drag.y = -Math.max(0.06, Math.min(-A.drag.y, A.to.y - R.fc.y - 0.17)); A.local = A.tip || TIP; A.byTip = true; if (S.P.quick) { A.dur *= S.P.quick; A.stay *= S.P.quick; } },
    // finger ends only: tick, tick
    tap: (S, R, A, r) => { if (A.n % 4 === 0) spot(S, R, A, A.to); else { A.to.x += (r() - 0.5) * 0.03; A.to.y += (r() - 0.5) * 0.03; } A.lift = 0.035; A.dur = A.n % 4 === 0 ? 0.7 : 0.13; A.stay = A.n % 4 === 3 ? 0.9 + r() : 0.05; A.roll = (r() - 0.5) * 0.3; A.tilt = 0.55; A.drag.set(0, 0, 0); A.local = A.tip || TIP; A.byTip = true; },
  };
  // a smile, drawn with one finger: [x, y, pen down] in units of 7 cm round a spot
  const SMILE = (() => { const o = [], L = (x, y, d = 1) => o.push([x, y, d]); L(-0.45, 0.62, 0); L(-0.45, 0.62); L(-0.45, 0.25); L(0.45, 0.62, 0); L(0.45, 0.62); L(0.45, 0.25); L(-0.95, -0.1, 0); for (let i = 0; i <= 14; i++) { const a = Math.PI + i / 14 * Math.PI; L(Math.cos(a) * 0.95, -0.1 + Math.sin(a) * 0.72); } return o; })();

  // The doors are jammed (events.js sets game.prying): it holds the edge of a panel in each free hand and pulls. Its own hands: whatever they are like.
  const X_ = V(), Y_ = V(), Z_ = V(), BASE = new THREE.Vector3(0, 0.012, 0.012);
  const pries = (A) => game.prying && !A.stiff && !A.skin && A.arm.hand.geometry && !A.arm.gripping && !A.arm.gripPalm;
  function pry(S, A, q, dt) {
    if (A.plan !== 'pry') { A.plan = 'pry'; A.t = 0; A.arm.hand.localToWorld(A.from.copy(PALM)); A.at.copy(A.from); A.nails = A.claws.some((m) => m.visible); A.y0 = clamp(A.arm.shoulder.getWorldPosition(_a).y - 0.1 - A.i * 0.13, 1.02, 1.6); if (!A.nails) closeHand(A.arm, A.i ? 1 : -1, true); }
    A.t += dt; const s = A.sd, edge = s < 0 ? game.prying.l : game.prying.r, k = ease(A.t / 0.35), pull = Math.sin(S.t * 6.5 + A.i) * 0.006 + Math.sin(S.t * 23 + A.i * 2) * 0.0025;
    if (A.nails) { Y_.set(-s, 0, 0); Z_.set(0, 0, -1); A.local = BASE; X_.set(edge - s * 0.012, A.y0 + pull, -1.006); } // flat on the inside, nails out along the steel
    else { Y_.set(0, 0, -1); Z_.set(s, 0, 0); A.local = FIST; X_.set(edge + s * 0.012, A.y0 + pull, -1.058); } // wrapped round the edge
    A.at.lerpVectors(A.from, X_, k); X_.crossVectors(Y_, Z_); q.setFromRotationMatrix(_m.makeBasis(X_, Y_, Z_)); q.premultiply(_q.setFromAxisAngle(_c.set(0, 0, 1), pull * 6)); return k >= 1;
  }
  const letGo = (S) => { if (S) for (const R of S.rigs) for (const A of R.arms) if (A.plan === 'pry') { A.plan = null; A.on = false; closeHand(A.arm, A.i ? 1 : -1, false); } };

  /** Where this arm wants its contact point (A.at) and how the hand is turned; true while it is on the glass. */
  function plan(S, R, A, name, dt) {
    const r = S.v.rng; A.t += dt;
    if (A.plan !== name) { A.plan = name; A.phase = 'air'; A.t = 0; A.n = 0; A.byTip = false; A.arm.hand.localToWorld(A.from.copy(PALM)); A.at.copy(A.from); A.to.copy(A.from); if (plans[name]) plans[name](S, R, A, r); }
    if (name === 'draw') { // breathes on the pane first, then a finger draws
      const D = A.draw || (A.draw = { i: 0, c: V(), wait: 0.3 }); A.local = TIP; A.byTip = true; A.tilt = 0.35; A.roll = -0.15;
      if (game.doorT > 0.02) { A.at.z = Math.min(A.at.z, PLANE - 0.05); return false; } // (not on a window that is still moving)
      if (D.i === 0 && D.wait > 0) { if (!D.set) { D.set = true; const px = paneX(R.fc.x), other = Math.abs(A.arm.shoulder.getWorldPosition(_a).x + px) < 0.68; D.c.set(other ? -px : px, clamp(R.fc.y - (other ? 0.1 : 0.33), WIN.y0 + 0.13, WIN.y1 - 0.2), PLANE); } D.wait -= dt; if (D.wait < 0.29 && !D.fog) { D.fog = 1; S.art = D.c; } if (D.fog && D.fog < 7) { D.fog++; glass.breath(D.c.x, D.c.y, 0.115, 0.55, 0); } A.at.lerp(_a.set(D.c.x + SMILE[0][0] * 0.075, D.c.y + SMILE[0][1] * 0.075, PLANE - 0.06), Math.min(1, dt * 12)); return false; }
      const p = SMILE[Math.min(D.i, SMILE.length - 1)]; _a.set(D.c.x + p[0] * 0.075, D.c.y + p[1] * 0.075, PLANE - (p[2] ? 0 : 0.05)); const ox = A.at.x, oy = A.at.y, d = A.at.distanceTo(_a), sp = (p[2] ? 0.55 : 1) * dt;
      if (d <= sp) { A.at.copy(_a); if (p[2]) glass.wipe(ox, oy, A.at.x, A.at.y, 5); D.i++; if (D.i > SMILE.length) { S.drawn = true; A.draw = null; A.plan = null; A.over = 'plant'; } } else A.at.lerp(_a, sp / d); if (p[2] && A.at.z > PLANE - 0.012) glass.wipe(ox, oy, A.at.x, A.at.y, 5); return !!p[2];
    }
    if (name === 'chop') { // the cleaver: slow up, fast down, stuck, wrenched out
      const C = 1.35, k = (A.t % C) / C, f = R.fc, px = -paneX(f.x), hitX = px + 0.05 + (A.jx || 0) * 0.6;
      if (k < 0.1 && A.t - dt > 0 && ((A.t - dt) % C) / C > 0.5) { A.jx = (r() - 0.5) * 0.12; A.jy = (r() - 0.5) * 0.3; A.cut = false; }
      const up = ease(k / 0.42), dn = ease((k - 0.44) / 0.09), out = ease((k - 0.8) / 0.18), y = WIN.cy + 0.02 + (A.jy || 0);
      A.local = PALM; A.at.set(hitX + 0.05, lerp(lerp(y - 0.05, y + 0.34, up), y - 0.1, dn), PLANE - lerp(0.42, 0.3, dn) - 0.1 * out + (k > 0.55 && k < 0.8 ? Math.sin(A.t * 70) * 0.004 : 0));
      A.chop = lerp(lerp(0.3, -0.5, up), 0.95, dn) - out * 0.6; A.hot = k > 0.5 && k < 0.6; return false;
    }
    if (A.phase === 'air') {
      const u = clamp(A.t / A.dur, 0, 1), e = ease(u); A.at.lerpVectors(A.from, A.to, e); A.at.z = lerp(A.from.z, PLANE, e) - Math.sin(Math.PI * Math.pow(u, 1.7)) * A.lift; // hangs back, then falls on the glass
      if (u >= 1) { A.phase = 'stay'; A.t = 0; A.land = true; A.start = A.to.clone(); }
      return false;
    }
    const u = clamp(A.t / A.stay, 0, 1); A.at.copy(A.start).addScaledVector(A.drag, name === 'rake' ? ease(u * 1.05) : u * u); A.at.y = clamp(A.at.y, WIN.y0 + 0.02, WIN.y1 - 0.02);
    if (u >= 1) { A.phase = 'air'; A.t = 0; A.n++; A.from.copy(A.at); plans[name](S, R, A, r); }
    return true;
  }

  // ---------------------------------------------------------------- sounds of it (quiet: the blows have their own)
  const snd = {
    slap(p, k) { if (!audio.ready) return; const o = audio.at(p, 0.5 * k + 0.15, 1), t = audio.now; audio._noise(o, t, 0.07, { f: 700, f2: 240, a: 0.001, vol: 1 }); audio._tone(o, t, 0.1, { f: 140, f2: 80, a: 0.001, vol: 0.35 }); audio._noise(o, t + 0.004, 0.02, { type: 'highpass', f: 3000, a: 0.001, vol: 0.4 }); },
    squeak(p) { if (!audio.ready) return; const o = audio.at(p, 0.3, 1), t = audio.now, f = 900 + Math.random() * 500; audio._tone(o, t, 0.3, { type: 'triangle', f, f2: f * 1.25, a: 0.05, vol: 0.18 }); audio._noise(o, t, 0.3, { type: 'bandpass', f: f * 1.6, q: 9, a: 0.06, vol: 0.4 }); },
    tick(p) { if (!audio.ready) return; const o = audio.at(p, 0.45, 1), t = audio.now; audio._noise(o, t, 0.018, { type: 'bandpass', f: 3400, q: 3, a: 0.001, vol: 1 }); audio._tone(o, t, 0.05, { f: 1900, f2: 1500, a: 0.001, vol: 0.12 }); },
    claws(p) { audio.scrape(p); },
    glass(p, k) { if (!audio.ready) return; const o = audio.at(p, 0.9 + k * 0.5, 2), t = audio.now; for (let i = 0; i < 7; i++) audio._noise(o, t + i * i * 0.006, 0.03, { type: 'bandpass', f: 2600 + Math.random() * 4200, q: 5, a: 0.001, vol: 1 - i * 0.1 }); for (let i = 0; i < 5; i++) audio._tone(o, t + 0.03 + Math.random() * 0.2, 0.09, { f: 3200 + Math.random() * 3000, a: 0.001, vol: 0.07 }); },
  };

  // ---------------------------------------------------------------- printing
  const vs = []; for (let i = 0; i < 4000; i++) vs.push([0, 0, 0]);
  /** Every triangle of these meshes that lies against the pane. Returns the frontmost z seen. */
  function print(meshes, kind, tol, amount, only = null) {
    let n = 0;
    for (const m of meshes) {
      if (!m.visible) continue; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); _s.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); if (_s.center.z + _s.radius < PLANE - tol) continue;
      const P = g.attributes.position; if (P.count > vs.length) continue; const e = m.matrixWorld.elements;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), o = vs[i]; o[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; o[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; o[2] = PLANE - (e[2] * x + e[6] * y + e[10] * z + e[14]); }
      const I = g.index, c = I ? I.count : P.count;
      for (let i = 0; i < c; i += 3) { const a = vs[I ? I.getX(i) : i], b = vs[I ? I.getX(i + 1) : i + 1], d = vs[I ? I.getX(i + 2) : i + 2]; if (a[2] > tol && b[2] > tol && d[2] > tol) continue; if (only && Math.hypot((a[0] + b[0] + d[0]) / 3 - only.x, (a[1] + b[1] + d[1]) / 3 - only.y) > 0.12) continue; n += glass.tri(kind, a, b, d, tol, amount); }
    }
    return n;
  }
  /** Tips leave a line from where they were last frame. */
  function lines(S, mesh, tips, kind, tol, width) {
    if (!mesh.visible) return false; let on = false;
    tips.forEach((p, i) => {
      const key = mesh.uuid + i, w = _a.copy(p).applyMatrix4(mesh.matrixWorld), was = S.trail.get(key), hit = PLANE - w.z < tol;
      if (!hit) { if (was) S.trail.delete(key); return; } on = true;
      if (was) { const d = Math.hypot(w.x - was[0], w.y - was[1]); if (d > 0.0025 && d < 0.06) { glass.stroke(kind, was[0], was[1], w.x, w.y, width); was[0] = w.x; was[1] = w.y; } else if (d >= 0.06) { was[0] = w.x; was[1] = w.y; } } else S.trail.set(key, [w.x, w.y]);
    });
    return on;
  }
  /** Frontmost z of these meshes (all vertices). */
  function front(meshes) {
    let z = -99; for (const m of meshes) { if (!m.visible) continue; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); _s.copy(g.boundingSphere).applyMatrix4(m.matrixWorld); if (_s.center.z + _s.radius < z) continue; const P = g.attributes.position, e = m.matrixWorld.elements; for (let i = 0; i < P.count; i++) { const q = e[2] * P.getX(i) + e[6] * P.getY(i) + e[10] * P.getZ(i) + e[14]; if (q > z) z = q; } }
    return z;
  }

  const contact = {
    get state() { return st; }, PROFILE,
    /** Seconds it has been at the glass (the cabin lets it finish what it does there). */
    get time() { return st ? st.atT || 0 : 0; },
    reset() { letGo(st); st = null; },
    /** Does it have hold of the doors? */
    get prying() { return !!st && st.on > 0.9 && st.rigs.some((R) => R.arms.some((A) => A.plan === 'pry' && A.t > 0.3)); },
    /** Back to the visitor's own pose. */
    undo(v) { beat++;
      if (!st || st.v !== v || !st.saved) return; const o = v.inst.object; o.position.sub(st.saved.off);
      for (const [n, x, y, z, w] of st.saved.rot) n.quaternion.set(x, y, z, w); if (st.saved.pos) st.saved.pos[0].position.copy(st.saved.pos[1]); st.saved = null;
    },
    /** The engine reports a blow (doorImpact): c = where on the glass its face is. */
    impact(v, kind, k) {
      const S = st && st.v === v ? st : (st = begin(v)), P = S.P;
      if (kind === 'slam' || kind === 'thump') { S.hit = S.t; S.hitK = kind === 'slam' ? k : 0.4; S.cracked = false; S.hitKind = kind; }
      if (kind === 'breathe') S.breathT = 0;
      if (kind === 'knock' || kind === 'tap') for (const R of S.rigs) for (const A of R.arms) A.knock = S.t;
    },
    update(v, dt) {
      if (!v || v.phase !== 'rejected' || game.doorT > (game.prying ? 0.8 : 0.36) || game.travel > 1.6) { S0(); return; }
      if (!st || st.v !== v) { letGo(st); st = begin(v); }
      if (!game.prying) letGo(st);
      const S = st, P = S.P, o = v.inst.object, F = P.face; S.t += dt; S.n++;
      const near = o.position.z > PLANE - (v.front || 0.4) - (game.prying ? 0.75 : 0.5) && (v.contact || S.on > 0 || game.prying) && game.travel < 0.3; S.on = clamp(S.on + (near ? dt * 2.6 : -dt * 4), 0, 1);
      if (S.on <= 0) return;
      const saved = S.saved = { off: V(), rot: [] }, keep = (n) => saved.rot.push([n, n.quaternion.x, n.quaternion.y, n.quaternion.z, n.quaternion.w]);
      const w = ease(S.on), since = S.t - S.hit; o.updateMatrixWorld(true);

      // ---- 1. the body: how far its face is from where it should be
      { let fz = -99, cz = -99; for (const R of S.rigs) { fz = Math.max(fz, front(R.head)); cz = Math.max(cz, front(R.core)); } S.gap = PLANE - fz; S.room = PLANE - 0.004 - cz; S.shift.z = Math.min(S.shift.z, Math.max(0, S.gap), Math.max(0, S.room)); }
      if (F.how) {
        let want = F.how === 'near' ? F.gap : 0;
        if (F.bash) { const b = since < 0.22 ? 0 : since < 0.42 ? ease((since - 0.22) / 0.2) : 1 - ease((since - 0.42) / 0.4); want = since < 0.2 ? 0 : Math.max(want, want + b * (0.1 + 0.08 * F.bash * S.hitK)); }
        const need = S.gap - want, dz = Math.min(need, S.room); // the chest gets there first: the rest is leaning
        const rate = since < 0.2 ? 5 : since < 0.9 ? 1.4 : 0.8; S.shift.z += clamp(dz - S.shift.z, -rate * dt, rate * dt);
        const rest = clamp(need - S.shift.z, 0, 0.3); S.lean += clamp(rest / 0.62 - S.lean, -1.4 * dt, (since < 0.2 ? 6 : 1.1) * dt); S.lean = clamp(S.lean, 0, 0.55);
        const sway = F.how === 'grind' ? F.r : F.sway || 0, sp = F.how === 'grind' ? 5.2 : 0.9; S.shift.x = Math.sin(S.t * sp) * sway * w; S.shift.y = (F.how === 'grind' ? Math.cos(S.t * sp) : Math.sin(S.t * sp * 0.63)) * sway * 0.8 * w;
      }
      { // a face that comes closer has to move in as well, or the window frame hides it
        const f = S.rigs[0].face.localToWorld(_b.set(0, 0, 0)), eye = WIN.eyeZ, k = (eye - PLANE + Math.max(0, S.gap - S.shift.z)) / (eye - PLANE + Math.max(0, S.gap)); S.inX = S.rigs.length > 1 ? 0 : f.x * (k - 1) * w; }
      saved.off.set(S.shift.x + S.inX, S.shift.y, S.shift.z * w); o.position.add(saved.off);
      if (S.lean > 0.002) for (const R of S.rigs) { const { torso, head } = R.h; keep(torso); keep(head); const e = torso.matrixWorld.elements, a = S.lean * w * (e[10] < 0 ? -1 : 1); torso.rotateX(a); head.quaternion.premultiply(_q.setFromAxisAngle(_c.set(1, 0, 0), -a * 0.8)); } // (its back to the door: it leans backwards)
      o.updateMatrixWorld(true);
      { // solid: whatever of head, hair, chest or knees would be past the pane now takes the whole body back with it
        let over = 0; for (const R of S.rigs) over = Math.max(over, front(R.head) - PLANE, front(R.core) - PLANE + 0.004, front(R.hair) - PLANE - 0.01);
        if (over > 0) { o.position.z -= over; saved.off.z -= over; o.updateMatrixWorld(true); } }

      // ---- 2. arms
      for (const R of S.rigs) {
        if (!R.sided) { R.sided = true; const xs = R.arms.map((A) => A.arm.shoulder.getWorldPosition(V()).x), m = xs.reduce((a, b) => a + b, 0) / (xs.length || 1); R.arms.forEach((A, i) => { A.sd = xs[i] < m ? -1 : 1; }); } // left or right on screen: settled once (a head that leans over must not swap the hands)
        R.fc = R.fc || V(); R.face.localToWorld(R.fc.set(0, R.face === R.h.head ? 0.12 : 0.02, 0)); if (S.rigs.length > 1 && R !== S.rigs[0] && P.sync) { mirror(S, S.rigs[0], R, keep); continue; }
        for (const A of R.arms) {
          const arm = A.arm; keep(arm.shoulder); keep(arm.elbow); keep(arm.hand); arm.carry = null;
          if (S.blade && arm.grip) { keep(arm.grip); saved.pos = [arm.grip, arm.grip.position.clone()]; if (A.plan === 'chop') arm.carry = { node: arm.grip, hand: arm.hand.quaternion.clone().invert(), q: arm.grip.quaternion.clone(), p: arm.grip.position.clone() }; }
          const sh = arm.shoulder.getWorldPosition(_a), name = A.over || (Array.isArray(P.hands) ? P.hands[A.sd < 0 ? 0 : 1] : P.hands === 'smile' ? (A.sd === (R.pen || (R.pen = R.fc.x < 0 ? 1 : -1)) ? 'draw' : 'plant') : P.hands); let q = FLAT.clone(), on = false, blend = w;
          if (name === 'snap' && !pries(A)) { // its own movement, laid onto the glass when it comes close
            arm.hand.localToWorld(A.at.copy(PALM)); const deep = PLANE - A.at.z; blend = w * clamp(1.6 - deep / 0.14, 0, 1); if (S.knockAt !== A.knock && A.knock != null) blend = Math.max(blend, w * ease(1 - (S.t - A.knock) / 0.7));
            A.k = lerp(A.k || 0, blend, Math.min(1, dt * 10)); blend = A.k; if (blend < 0.02) { if (front(A.all) < PLANE) continue; blend = 0.02; } arm.hand.getWorldQuaternion(_q2); const up = _b.set(0, -1, 0).applyQuaternion(_q2); q.premultiply(_q.setFromAxisAngle(_c.set(0, 0, 1), Math.atan2(-up.x, up.y || 0.01))); A.at.z = lerp(A.at.z, PLANE, blend); A.local = PALM; on = blend > 0.6;
            q.slerp(_q2, 1 - blend);
          } else {
            on = pries(A) && R === S.rigs[0] ? false : plan(S, R, A, name, dt); if (P.down) q.premultiply(_q.setFromAxisAngle(_c.set(0, 0, 1), Math.PI)); q.premultiply(_q.setFromAxisAngle(_c.set(0, 0, 1), A.roll)); q.premultiply(_q.setFromAxisAngle(_c.set(1, 0, 0), (name === 'chop' ? 0 : A.tilt) * (P.down ? -1 : 1)));
            if (name === 'chop') { q.identity().setFromAxisAngle(_c.set(1, 0, 0), Math.PI - 0.0).premultiply(_q.setFromAxisAngle(_c.set(1, 0, 0), A.chop)).premultiply(_q.setFromAxisAngle(_c.set(0, 0, 1), -0.45)).multiply(_q.setFromAxisAngle(_c.set(0, 1, 0), -0.95)); /* turned so that you see the flat of the blade */ }
          }
          const T = A.at.clone(); if (S.on < 1 && name !== 'snap' && A.local && !pries(A)) { arm.hand.localToWorld(_b.copy(A.local)); T.lerpVectors(_b, A.at, w); arm.hand.getWorldQuaternion(_q2); q.slerp(_q2, 1 - w); }
          if (R === S.rigs[0] && pries(A)) { // through the gap: nothing below applies
            pry(S, A, q, dt); A.on = false; const T = V().copy(A.at); reach(arm, T, q, A.local, V().set(A.sd * 0.35, -1, -0.3)); continue; }
          const pole = V().set(A.sd * 0.55, P.down || A.stiff ? 0.6 : -0.75, -0.8);
          if (A.stiff) { reach(arm, T, null, null, pole); const over = front([A.stiff]) - (PLANE + 0.001); if (over > 0) { T.z -= over; reach(arm, T, null, null, pole); } }
          else {
          reach(arm, T, q, A.local, pole);
          // nothing goes through: whatever of the hand is too far in is pushed back out
          const hz = front([A.skin || arm.hand, ...(name === 'chop' && S.blade ? [S.blade] : []), ...A.claws.filter((m) => m.visible)]); const over = hz - (PLANE + 0.001), short = A.byTip && on ? PLANE - hz : 0; if (over > 0 || short > 0.002) { T.z -= over > 0 ? over : -Math.min(short, 0.05); reach(arm, T, q, A.local, pole); }
          }
          keepOut(A, T, A.stiff ? null : q, A.stiff ? null : A.local, pole); // elbows neither
          A.on = on && S.on > 0.9;
          if (A.land) { A.land = false; const p = A.at.clone(); if (name === 'slap') { snd.slap(p, 1); A.bleed = true; game.doorShake = Math.max(game.doorShake || 0, 0.05); } else if (name === 'plant') snd.slap(p, 0.25); else if (name === 'tap') snd.tick(p); else if (name === 'rake') snd.claws(p); }
          else if (on && name !== 'rake' && A.drag.y < -0.08 && !A.sq) { A.sq = true; snd.squeak(A.at.clone()); } if (!on) A.sq = false;
        }
      }
      o.updateMatrixWorld(true);

      // ---- 3. marks
      if (S.on < 0.85) return;
      S.atT = (S.atT || 0) + dt;
      S.tick -= dt; const fresh = S.tick <= 0; if (fresh) S.tick = 0.05;
      const amt = P.amount ?? 1;
      for (const R of S.rigs) {
        for (const A of R.arms) {
          if (P.claws) for (const c of A.claws) { if (A.on) lines(S, c, tipsOf(c), P.claws, 0.034, 2); else for (let i = 0; i < 6; i++) S.trail.delete(c.uuid + i); } // (in the air: the line ends)
          if (fresh && P.kind && A.on !== false && A.plan !== 'draw') { const n = print([A.stiff || A.skin || A.arm.hand], P.kind, A.stiff ? 0.035 : A.byTip ? 0.012 : 0.022, amt * (P.palms ?? 1) * (A.phase === 'stay' && A.plan !== 'plant' ? lerp(1, 0.32, clamp(A.t / A.stay, 0, 1)) : 0.9), A.stiff ? A.arm.hand.getWorldPosition(_c) : null); if (n > 60 && A.bleed && (P.kind === 'blood' || P.kind === 'ichor')) { A.bleed = false; glass.run(P.kind, A.at.x, A.at.y, 0.085, 1 + Math.floor(v.rng() * 3)); if (P.kind === 'blood') glass.spatter('blood', A.at.x, A.at.y, 0.11, 7); } }
        }
        if (fresh && F.kind && F.how) {
          const tol = F.kind === 'blood' ? 0.026 : 0.02; const mv = R.was ? Math.hypot(R.fc.x - R.was.x, R.fc.y - R.was.y) / 0.05 : 0; (R.was || (R.was = V())).copy(R.fc); const n = F.kind === 'frost' || (mv > 0.7 && since > 0.3) ? 0 : print(R.head, F.kind, tol, F.amount ?? 1); R.touch = n > 40;
          if (F.eyes && S.gap - S.shift.z < 0.04) for (const sx of [-1, 1]) { const e = R.h.head.localToWorld(_b.set(sx * 0.041, 0.14, 0.104)); if (!R.wept || v.rng() < 0.035) { R.wept = true; glass.spatter(F.eyes, e.x, e.y, 0.018, 9); glass.run(F.eyes, e.x, e.y - 0.01, 0.022, 1); } }
          if (F.ring && n > 40 && v.rng() < 0.1) glass.run(F.ring, R.fc.x, R.fc.y - 0.05, 0.1, 1);
        }
        if (P.body && fresh && since < 0.3) { if (print(R.core, P.body, 0.02, 0.85) > 80 && v.rng() < 0.3) glass.run(P.body, R.fc.x, R.fc.y - 0.3, 0.12, 1); }
      }
      if (fresh && S.extra.length) print(S.extra, P.extra, P.extraTol || 0.03, 0.9);
      for (const c of S.extraClaws) if (lines(S, c, tipsOf(c), P.claws || 'scratch', 0.04, 2) && S.t - S.sounds > 1.1) { S.sounds = S.t; snd.claws(c.getWorldPosition(V())); }
      if (S.blade) { const A = S.rigs[0].arms.find((a) => a.plan === 'chop'); if (A && A.hot && !A.cut) { // where the edge meets the pane
        const g = S.blade.geometry, B = g.attributes.position; let top = null, bot = null, z = -99; for (let i = 0; i < B.count; i++) { const p = V().fromBufferAttribute(B, i).applyMatrix4(S.blade.matrixWorld); z = Math.max(z, p.z); if (!top || p.z > top.z) top = p; }
        if (top) { A.cut = true; const x = clamp(top.x, paneX(top.x) - 0.15, paneX(top.x) + 0.15), y = clamp(top.y, WIN.y0 + 0.14, WIN.y1 - 0.12), a = (v.rng() - 0.5) * 0.06; glass.gash(x - a, y + 0.1, x + a, y - 0.12); glass.crack(x, y - 0.02, 0.35); glass.spatter('blood', x, y, 0.15, 16, -1.2 + v.rng() * 0.6); glass.run('blood', x, y - 0.06, 0.06, 2); snd.glass(top, 0.8); game.doorPunch = Math.max(game.doorPunch || 0, 0.6); game.doorPunchSide = Math.sign(x); game.doorShake = Math.max(game.doorShake || 0, 0.5); haptics && haptics.impact('slam', 0.7); } } }
      // a blow that lands: the pane gives where the head hit it
      if (F.crack && since < 0.2 && since > 0.03 && !S.cracked && S.hitKind === 'slam' && (S.gap - S.shift.z < 0.06 || P.body)) { S.cracked = true; const f = S.rigs[0].fc, x = clamp(f.x, paneX(f.x) - 0.16, paneX(f.x) + 0.16), y = f.y + 0.03; glass.crack(x, y, F.crack * (0.5 + S.hitK * 0.5)); snd.glass(V().set(x, y, PLANE), S.hitK); if (F.kind === 'blood') { glass.spatter('blood', x, y, 0.17, 22); glass.run('blood', x, y, 0.1, 3); } }
      // breath
      if (P.breath) { S.breathT -= dt; if (S.breathT <= 0) { if (!S.out) { S.out = 0.45; } S.out -= dt; for (const R of S.rigs) { const m = R.face.localToWorld(_b.set(0, R.face === R.h.head ? 0.055 : -0.05, 0.1)); if (PLANE - m.z < 0.17 && fresh) glass.breath(m.x, m.y, 0.05 + 0.035 * (1 - S.out / 0.45), 0.24, P.dir || -1); } if (S.out <= 0.02) { S.out = 0; S.breathT = P.breath * (0.8 + v.rng() * 0.5); } } }
      if (P.frost) { S.frostT -= dt; if (S.frostT <= 0) { S.frostT = 0.22; const f = S.rigs[0].fc; S.fr = Math.min(P.frost, (S.fr || 0.03) + 0.006); for (let i = 0; i < 2; i++) { const a = v.rng() * 6.283, q = 0.09 + v.rng() * S.fr * 0.6; glass.frost(f.x + Math.cos(a) * q, f.y + Math.sin(a) * q * 1.2, S.fr * 0.5, 0.5); } } }
    },
  };
  function S0() { letGo(st); if (st && st.on > 0) st.on = 0; }
  /** Whatever of this arm (elbow, forearm, claws, what it holds) is past the pane: pull the hand back until it isn't. */
  function keepOut(A, T, q, local, pole) {
    for (let n = 0; n < 9; n++) { const over = front(A.all) - (PLANE + 0.002); if (over <= 0) return; T.z -= over + 0.004; if (n > 2) { pole = pole.clone(); pole.z -= 1.5; T.z -= 0.04; if (A.plan !== 'chop') T.x = lerp(T.x, clamp(T.x, -0.4, 0.4), 0.5); } if (n > 1 && n < 5 && q && A.plan !== 'chop') q.premultiply(_q.setFromAxisAngle(_c.set(1, 0, 0), -0.3)); /* (the cleaver keeps its angle) */ reach(A.arm, T, q, local, pole); }
  }
  /** The second twin's hands do exactly what the first one's do, mirrored. */
  function mirror(S, A, B, keep) {
    for (const a of A.arms) { const b = B.arms[1 - a.i]; if (!b || a.plan === 'pry') continue; for (const n of [b.arm.shoulder, b.arm.elbow, b.arm.hand]) keep(n);
      const T = V().set(-a.at.x + (A.fc.x + B.fc.x), a.at.y, a.at.z); a.arm.hand.getWorldQuaternion(_q2); const q = new THREE.Quaternion(_q2.x, -_q2.y, -_q2.z, _q2.w), sh = b.arm.shoulder.getWorldPosition(_a);
      const w = ease(S.on), L = a.local || PALM, pole = V().set((b.sd || 1) * 0.55, -0.75, -0.8); if (w < 1) { T.lerpVectors(b.arm.hand.localToWorld(_b.copy(L)).clone(), T, w); b.arm.hand.getWorldQuaternion(_q2); q.slerp(_q2, 1 - w); }
      reach(b.arm, T, q, L, pole); keepOut(b, T, q, L, pole); b.on = a.on; b.byTip = a.byTip; b.at.copy(T); }
  }
  return contact;
}
