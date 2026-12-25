// Tiny self-contained verlet ragdoll that drives the existing humanoid rig (src/humanoid.js).
// Particles sit on the rig's joints; distance constraints keep bones rigid, a 7-point braced torso keeps the
// chest + pelvis solid, simple cone/hinge limits stop knees and elbows bending the wrong way, and particles
// collide with the cabin floor, walls, the closed doors and (through an open doorway) the corridor.
// Fixed 60 Hz steps; a body that stops moving goes to sleep (no cost on Quest until something wakes it).
import { GROW } from './room.js';
import * as THREE from 'three';

const STEP = 1 / 60, GRAV = 9.8, ITER = 10;
/** Debug switches for tests: limits / mins on-off, skip: ['head'|'thigh'|'knee'|'elbow'], k: limit stiffness, thigh: bounds. */
export const RD_DEBUG = { limits: true, mins: true };
/** Cabin / doorway / corridor geometry (see elevator.js CAB and corridor.js COR). */
export const ZONE = { cabX: 0.97 + GROW, cabBack: 0.97 + GROW, wallIn: -0.97, doorOut: -1.09, doorHalf: 0.55, corX: 1.17 };

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const NEG_Y = new THREE.Vector3(0, -1, 0), POS_Y = new THREE.Vector3(0, 1, 0);
// hand / foot particles sit at the centre of the hand and of the shoe (joint-local), so nothing pokes through the floor
const HAND_AT = [0, -0.35, 0.01], FOOT_AT = [0, -0.455, 0], TOE_AT = [0, -0.462, 0.15], HEAD_AT = [0, 0.145, 0.02];
const HAND_DIR = new THREE.Vector3(...HAND_AT).normalize(), FOOT_DIR = new THREE.Vector3(...FOOT_AT).normalize();
const SHOE_AT = new THREE.Vector3(0, -0.455, 0.04); // foot mesh origin (humanoid.js makeLeg)
const TOE_DIR = new THREE.Vector3(...TOE_AT).sub(SHOE_AT).normalize();
const NECK_DIR = new THREE.Vector3(HEAD_AT[0], HEAD_AT[1] + 0.09, HEAD_AT[2]).normalize();
const THIGH = { back: -0.35, up: 0.85, inw: null, out: 0.8 }; // (an inward limit fought the knee spacing and made bodies crawl)
const HEAD_DIR = new THREE.Vector3(0, 0.21, 0).normalize();
const _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();

class Particle {
  constructor(name, pos, r, w = 1) { this.name = name; this.p = pos.clone(); this.o = pos.clone(); this.r = r; this.w = w; this.w0 = w; }
}

function worldOf(obj, x = 0, y = 0, z = 0) { return obj.localToWorld(new THREE.Vector3(x, y, z)); }

/**
 * makeRagdoll(inst, opts) -> rd
 * inst: visitor instance ({ object, h }). Humanoids get a full ragdoll; anything else a 2-particle rigid tip-over.
 * opts.rng (optional) for small random variations.
 */
export function makeRagdoll(inst, opts = {}) {
  const rng = opts.rng || Math.random;
  const obj = inst.object, h = inst.h;
  obj.updateMatrixWorld(true);
  const rd = {
    particles: [], cons: [], limits: [], sleeping: false, sleepN: 0, pinned: -1, target: new THREE.Vector3(),
    impacts: 0, onImpact: null, mode: 'sim', humanoid: !!(h && h.legL && h.armL && h.hips),
  };
  const P = (name) => rd.particles[rd.idx[name]];
  rd.idx = {};
  const add = (name, pos, r, w = 1) => { rd.idx[name] = rd.particles.length; rd.particles.push(new Particle(name, pos, r, w)); };
  const con = (a, b, k = 1, type = 'eq', f = 1) => {
    const A = P(a), B = P(b);
    rd.cons.push({ a: rd.idx[a], b: rd.idx[b], rest: A.p.distanceTo(B.p) * f, k, type });
  };

  if (rd.humanoid) {
    // --- move the body's (non-uniform) scale onto the hips so the hips can rotate freely in world space
    const s = h.body.scale.clone();
    rd.bodyScale = s;
    h.body.scale.set(1, 1, 1);
    h.hips.scale.copy(s);
    h.hips.position.multiply(s);
    h.hips.rotation.set(0, h.hips.rotation.y, 0);
    h.torso.rotation.set(0, 0, 0); h.neck.rotation.set(0, 0, 0); h.head.rotation.set(0, 0, 0);
    for (const L of [h.legL, h.legR]) L.foot.rotation.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const sc = (s.x + s.y) / 2;
    add('head', worldOf(h.head, ...HEAD_AT), 0.155 * sc);
    add('neck', worldOf(h.neck), 0.07 * sc);
    add('shL', worldOf(h.armL.shoulder), 0.075 * sc); add('shR', worldOf(h.armR.shoulder), 0.075 * sc);
    add('chest', worldOf(h.torso, 0, 0.36, 0.06), 0.1 * sc, 0.7); add('back', worldOf(h.torso, 0, 0.32, -0.06), 0.1 * sc, 0.7);
    add('hipL', worldOf(h.legL.hip), 0.1 * sc, 0.7); add('hipR', worldOf(h.legR.hip), 0.1 * sc, 0.7);
    add('elL', worldOf(h.armL.elbow), 0.05 * sc); add('elR', worldOf(h.armR.elbow), 0.05 * sc);
    add('haL', worldOf(h.armL.elbow, ...HAND_AT), 0.06 * sc); add('haR', worldOf(h.armR.elbow, ...HAND_AT), 0.06 * sc);
    add('knL', worldOf(h.legL.knee), 0.065 * sc); add('knR', worldOf(h.legR.knee), 0.065 * sc);
    add('ftL', worldOf(h.legL.knee, ...FOOT_AT), 0.05 * sc); add('ftR', worldOf(h.legR.knee, ...FOOT_AT), 0.05 * sc);
    add('toL', worldOf(h.legL.knee, ...TOE_AT), 0.042 * sc); add('toR', worldOf(h.legR.knee, ...TOE_AT), 0.042 * sc);
    const T = ['neck', 'shL', 'shR', 'chest', 'back', 'hipL', 'hipR'];
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) con(T[i], T[j]);
    con('head', 'neck'); con('head', 'shL', 1, 'min', 0.85); con('head', 'shR', 1, 'min', 0.85); con('head', 'chest', 1, 'min', 0.8);
    for (const S of ['L', 'R']) {
      con('sh' + S, 'el' + S); con('el' + S, 'ha' + S);
      rd.cons.push({ a: rd.idx['sh' + S], b: rd.idx['ha' + S], rest: 0.6 * 0.3 * s.y, k: 1, type: 'min' });
      con('hip' + S, 'kn' + S); con('kn' + S, 'ft' + S); con('kn' + S, 'to' + S); con('ft' + S, 'to' + S);
      rd.cons.push({ a: rd.idx['hip' + S], b: rd.idx['ft' + S], rest: 0.75 * 0.45 * s.y, k: 1, type: 'min' });
      for (const t of ['chest', 'back']) {
        rd.cons.push({ a: rd.idx['el' + S], b: rd.idx[t], rest: 0.14 * sc, k: 1, type: 'min' });
        rd.cons.push({ a: rd.idx['ha' + S], b: rd.idx[t], rest: 0.13 * sc, k: 1, type: 'min' });
      }
    }
    rd.cons.push({ a: rd.idx.knL, b: rd.idx.knR, rest: 0.13 * sc, k: 1, type: 'min' });
    rd.cons.push({ a: rd.idx.ftL, b: rd.idx.ftR, rest: 0.11 * sc, k: 1, type: 'min' });
    rd.cons.push({ a: rd.idx.toL, b: rd.idx.toR, rest: 0.09 * sc, k: 1, type: 'min' });
    rd.cons.push({ a: rd.idx.haL, b: rd.idx.haR, rest: 0.08 * sc, k: 1, type: 'min' });
    // rest offsets of the torso points in hips-local space (scaled), to rebuild the hips transform
    h.hips.updateMatrixWorld(true);
    _m.copy(h.hips.matrixWorld);
    const R = new THREE.Matrix4().extractRotation(_m), Ri = R.clone().invert();
    const hipsPos = new THREE.Vector3().setFromMatrixPosition(_m);
    rd.torsoIdx = T.map((n) => rd.idx[n]);
    rd.torsoSet = new Set(rd.torsoIdx);
    rd.torsoRest = new THREE.Vector3();
    for (const i of rd.torsoIdx) rd.torsoRest.add(_v.copy(rd.particles[i].p).sub(hipsPos).applyMatrix4(Ri));
    rd.torsoRest.multiplyScalar(1 / T.length);
    // the frame read from the particles at rest vs the real hips rotation (normally identity)
    rd.frameFix = new THREE.Quaternion();
    const f0 = torsoFrame(new THREE.Quaternion());
    rd.frameFix.copy(f0).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(R));
  } else {
    // anything without a rig: a stiff 2-point body that tips over
    const bb = new THREE.Box3().setFromObject(obj);
    const hgt = Math.max(0.4, bb.max.y - bb.min.y);
    const base = worldOf(obj, 0, 0.15, 0), top = worldOf(obj, 0, hgt * 0.8, 0);
    add('base', base, 0.15); add('top', top, 0.15);
    con('base', 'top');
    rd.rigid = { q0: obj.quaternion.clone(), off: 0.15 };
    rd.rigidUp = new THREE.Vector3().subVectors(top, base).normalize();
  }

  function torsoFrame(out) {
    const shL = P('shL').p, shR = P('shR').p, hL = P('hipL').p, hR = P('hipR').p, nk = P('neck').p;
    _X.subVectors(shR, shL).add(_w.subVectors(hR, hL)).normalize();
    _Y.copy(nk).sub(_a.addVectors(hL, hR).multiplyScalar(0.5));
    _Y.addScaledVector(_X, -_Y.dot(_X)).normalize();
    _Z.crossVectors(_X, _Y);
    _m2.makeBasis(_X, _Y, _Z);
    out.setFromRotationMatrix(_m2);
    if (rd.frameFix) out.multiply(rd.frameFix);
    return out;
  }
  rd.torsoFrame = torsoFrame;

  // ---- joint limits (computed in the parent segment's frame; corrections move the distal particle) ----
  const hipsQ = new THREE.Quaternion(), segQ = new THREE.Quaternion();
  /** dir of b-a in frame Q, clamped by fn(local) (which edits it in place), written back to b. */
  function limit(Q, ia, ib, len, fn, k = RD_DEBUG.k ?? 0.5) {
    const A = rd.particles[ia], B = rd.particles[ib];
    if (A.w + B.w === 0) return;
    _v.subVectors(B.p, A.p); const d = _v.length() || 1e-6;
    _qi.copy(Q).invert();
    _v.multiplyScalar(1 / d).applyQuaternion(_qi);
    if (!fn(_v)) return;
    _v.normalize().applyQuaternion(Q).multiplyScalar(len || d);
    // correction split between both ends (mass-weighted) so a limit never pushes the body along
    _w.copy(A.p).add(_v).sub(B.p).multiplyScalar(k);
    const ws = A.w + B.w;
    B.p.addScaledVector(_w, B.w / ws);
    if (rd.torsoSet && rd.torsoSet.has(ia)) {
      // the reaction goes to the whole (rigid) torso, so it can't twist the frame the limit is measured in
      const n = rd.torsoIdx.length, f = -A.w / ws / n * (A.w ? 1 : 0);
      for (const i of rd.torsoIdx) if (rd.particles[i].w) rd.particles[i].p.addScaledVector(_w, f);
    } else A.p.addScaledVector(_w, -A.w / ws);
  }
  function segFrame(parentQ, ia, ib, rest, out) {
    _v.subVectors(rd.particles[ib].p, rd.particles[ia].p).normalize();
    _qi.copy(parentQ).invert(); _v.applyQuaternion(_qi);
    _q2.setFromUnitVectors(rest, _v);
    return out.copy(parentQ).multiply(_q2);
  }
  function applyLimits() {
    if (!rd.humanoid) return;
    torsoFrame(hipsQ);
    // head can't flop more than ~60 degrees off the spine
    const on = (k) => !RD_DEBUG.skip || !RD_DEBUG.skip.includes(k);
    if (on('head')) limit(hipsQ, rd.idx.neck, rd.idx.head, 0, (l) => { if (l.y >= 0.5) return false; l.y = 0.5; return true; }, 0.5);
    for (const [S, sd] of [['L', -1], ['R', 1]]) {
      // thigh: little extension backward, no crossing far under the other leg, not up through the belly
      if (on('thigh')) limit(hipsQ, rd.idx['hip' + S], rd.idx['kn' + S], 0, (l) => {
        let c = false;
        const L = RD_DEBUG.thigh || THIGH;
        if (L.back != null && l.z < L.back) { l.z = L.back; c = true; }
        if (L.up != null && l.y > L.up) { l.y = L.up; c = true; }
        if (L.inw != null && l.x * sd < L.inw) { l.x = L.inw * sd; c = true; }
        if (L.out != null && l.x * sd > L.out) { l.x = L.out * sd; c = true; }
        return c;
      });
      // knee: a hinge that only bends backward
      segFrame(hipsQ, rd.idx['hip' + S], rd.idx['kn' + S], NEG_Y, segQ);
      if (on('knee')) limit(segQ, rd.idx['kn' + S], rd.idx['ft' + S], 0, (l) => {
        let c = false;
        if (l.z > 0.04) { l.z = 0.04; c = true; }
        if (Math.abs(l.x) > 0.35) { l.x = Math.sign(l.x) * 0.35; c = true; }
        return c;
      });
      // elbow: hinge that only bends forward
      segFrame(hipsQ, rd.idx['sh' + S], rd.idx['el' + S], NEG_Y, segQ);
      if (on('elbow')) limit(segQ, rd.idx['el' + S], rd.idx['ha' + S], 0, (l) => {
        let c = false;
        if (l.z < HAND_DIR.z - 0.04) { l.z = HAND_DIR.z - 0.04; c = true; }
        return c;
      });
    }
  }

  // ---- collision with the world ----
  function collide(pt, env, out) {
    const p = pt.p, r = pt.r;
    if (p.y < r) { p.y = r; if (pt.o.y > p.y) pt.o.y = p.y; }
    const Z = ZONE;
    const gap = env.gap; // half-width of the doorway that is passable now (0 = closed)
    const slabIn = Z.wallIn + r, slabOut = Z.doorOut - r;
    const inOpening = Math.abs(p.x) < gap - r;
    if (p.z < slabIn && p.z > slabOut && !inOpening) {
      // inside the wall / door slab: push back to the side it came from (or the body's side)
      const fromIn = pt.o.z >= (Z.wallIn + Z.doorOut) / 2;
      const side = (pt.o.z < slabIn && pt.o.z > slabOut) ? !out : fromIn;
      p.z = side ? slabIn : slabOut;
    }
    if (gap < r) { // doors shut: everything belongs on its own side
      if (!out && p.z < slabIn) p.z = slabIn;
      if (out && p.z > slabOut) p.z = slabOut;
    }
    if (p.z >= slabIn || (p.z > slabOut && inOpening)) {
      // cabin (or the doorway itself)
      const lim = p.z >= Z.wallIn ? Z.cabX - r : gap - r;
      if (p.z >= Z.wallIn) { if (p.x > lim) p.x = lim; if (p.x < -lim) p.x = -lim; }
      if (p.z > Z.cabBack - r) p.z = Z.cabBack - r;
    } else if (p.z <= slabOut) {
      const lim = Z.corX - r; if (p.x > lim) p.x = lim; if (p.x < -lim) p.x = -lim;
    }
    // people standing around: vertical cylinders
    if (env.obstacles) for (const ob of env.obstacles) {
      const dx = p.x - ob.x, dz = p.z - ob.z, rr = ob.r + r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && p.y < (ob.h || 1.8)) { const d = Math.sqrt(d2) || 1e-4; p.x = ob.x + dx / d * rr; p.z = ob.z + dz / d * rr; }
    }
  }

  function solve(env, out) {
    for (let it = 0; it < ITER; it++) {
      for (const c of rd.cons) {
        const A = rd.particles[c.a], B = rd.particles[c.b];
        _v.subVectors(B.p, A.p); const d = _v.length();
        if (d < 1e-6) continue;
        if (c.type === 'min' && (d >= c.rest || !RD_DEBUG.mins)) continue;
        const ws = A.w + B.w; if (ws === 0) continue;
        const diff = (d - c.rest) / d * c.k;
        A.p.addScaledVector(_v, diff * A.w / ws);
        B.p.addScaledVector(_v, -diff * B.w / ws);
      }
      if (RD_DEBUG.limits) applyLimits();
      for (const pt of rd.particles) collide(pt, env, out);
      if (rd.pinned >= 0) rd.particles[rd.pinned].p.copy(rd.pinPos);
    }
  }

  rd.pinPos = new THREE.Vector3();
  rd.step = function (env, out) {
    let maxV = 0;
    for (let i = 0; i < rd.particles.length; i++) {
      const pt = rd.particles[i];
      _v.subVectors(pt.p, pt.o).multiplyScalar(0.995);
      const vl = _v.length(); if (vl > 0.1) _v.multiplyScalar(0.1 / vl); // 6 m/s cap: nothing explodes
      pt.o.copy(pt.p);
      if (i === rd.pinned) {
        // pinned: follow the hand, but stay in the world (walls / doors)
        rd.pinPos.copy(rd.target);
        const save = pt.p.clone(); pt.p.copy(rd.pinPos); collide(pt, env, out); rd.pinPos.copy(pt.p); pt.p.copy(save);
        // move toward it (fast but not instant, so a yank doesn't teleport the body)
        _w.subVectors(rd.pinPos, pt.p); const dl = _w.length(); if (dl > 0.08) _w.multiplyScalar(0.08 / dl);
        pt.p.add(_w); rd.pinPos.copy(pt.p);
        continue;
      }
      pt.p.add(_v); pt.p.y -= GRAV * STEP * STEP;
    }
    solve(env, out);
    for (const pt of rd.particles) {
      const vy = pt.p.y - pt.o.y;
      if (pt.p.y <= pt.r + 0.003) {
        // floor friction (the cabin floor is rubber-ish steel plate)
        const fr = rd.slideT > 0 ? 0.9 : rd.pinned >= 0 ? 0.84 : 0.65; // (held by a hand it comes along easily)
        let vx = (pt.p.x - pt.o.x) * fr, vz = (pt.p.z - pt.o.z) * fr;
        if (!(rd.slideT > 0) && vx * vx + vz * vz < 0.0012 * 0.0012) vx = vz = 0; // static friction
        pt.o.x = pt.p.x - vx; pt.o.z = pt.p.z - vz;
        if (pt.hitV && rd.onImpact && pt.r > 0.08 && rd.impacts < 4) { rd.impacts++; rd.onImpact(pt.p, pt.hitV); }
        pt.hitV = 0;
      } else if (vy < -0.025) pt.hitV = -vy / STEP; else if (vy > 0) pt.hitV = 0;
      maxV = Math.max(maxV, pt.p.distanceToSquared(pt.o));
    }
    rd.lastV = Math.sqrt(maxV);
    // sleep once it's barely moving and its centre hasn't crept anywhere for half a second
    if (rd.pinned < 0 && !(rd.slideT > 0) && maxV < 0.004 * 0.004) {
      rd.sleepN++;
      if (rd.sleepN === 1) rd.sleepRef = rd.center(rd.sleepRef || new THREE.Vector3());
      else if (rd.sleepN >= 30) {
        if (rd.center(_b).distanceTo(rd.sleepRef) < 0.004) { rd.sleeping = true; for (const pt of rd.particles) pt.o.copy(pt.p); }
        rd.sleepN = 0;
      }
    } else rd.sleepN = 0;
  };

  rd.acc = 0;
  /** env: { gap, obstacles, out } */
  rd.update = function (dt, env) {
    if (rd.mode !== 'sim') return;
    if (rd.sleeping) return;
    rd.acc = Math.min(rd.acc + dt, STEP * 3);
    let n = 0;
    while (rd.acc >= STEP) {
      rd.acc -= STEP; n++;
      if (rd.slideT > 0) { rd.slideT -= STEP; rd.slideStep(); if (rd.slideT <= 0) rd.slideT = 0; }
      rd.step(env, !!env.out);
    }
    if (n) rd.pose();
  };
  rd.wake = function () { rd.sleeping = false; rd.sleepN = 0; };

  /** Bullet / shove: velocity (m/s) along dir at the particles near point. */
  rd.impulse = function (point, dir, speed = 3) {
    rd.wake();
    for (const pt of rd.particles) {
      const d = pt.p.distanceTo(point);
      const k = Math.max(0, 1 - d / 0.45);
      if (k <= 0) continue;
      pt.o.addScaledVector(dir, -speed * k * STEP);
    }
  };
  /** Everything gets a velocity (m/s), e.g. to make the knees buckle on a hit. */
  rd.kick = function (name, vel) { const pt = P(name); if (pt) { rd.wake(); pt.o.addScaledVector(vel, -STEP); } };

  rd.nearest = function (pos) {
    let best = -1, bd = Infinity;
    rd.particles.forEach((pt, i) => { const d = pt.p.distanceTo(pos) - pt.r; if (d < bd) { bd = d; best = i; } });
    return { i: best, d: bd };
  };
  rd.grab = function (i, pos) { rd.wake(); if (rd.pinned >= 0) rd.particles[rd.pinned].w = rd.particles[rd.pinned].w0; rd.pinned = i; rd.particles[i].w = 0; rd.target.copy(pos); rd.pinPos.copy(rd.particles[i].p); };
  rd.release = function () {
    if (rd.pinned < 0) return;
    const pt = rd.particles[rd.pinned]; pt.w = pt.w0; rd.pinned = -1; rd.wake();
    // a hand flick carries over, a bit damped
    _v.subVectors(pt.p, pt.o); if (_v.length() > 0.05) _v.setLength(0.05); pt.o.copy(pt.p).sub(_v);
  };
  /** Shoved over the threshold: the whole body slides out through the doorway for t seconds. */
  rd.slide = function (t = 1.6) { rd.slideT = t; rd.wake(); };
  rd.slideStep = function () {
    for (const pt of rd.particles) {
      const vz = pt.p.z - pt.o.z, want = -1.6 * STEP;
      if (vz > want) pt.o.z = pt.p.z - want;
      const vx = pt.p.x - pt.o.x, wx = -pt.p.x * 2.2 * STEP; // funnel toward the middle of the doorway
      pt.o.x = pt.p.x - (vx * 0.6 + wx * 0.4);
    }
  };
  rd.center = function (out = new THREE.Vector3()) {
    out.set(0, 0, 0);
    if (rd.humanoid) { for (const i of rd.torsoIdx) out.add(rd.particles[i].p); return out.multiplyScalar(1 / rd.torsoIdx.length); }
    for (const pt of rd.particles) out.add(pt.p); return out.multiplyScalar(1 / rd.particles.length);
  };
  rd.minZ = function () { let z = Infinity; for (const pt of rd.particles) z = Math.min(z, pt.p.z - pt.r); return z; };

  // ---- drive the rig from the particles ----
  const tq = new THREE.Quaternion();
  function aim(joint, target, rest, from = joint.position) {
    joint.parent.updateMatrixWorld(true);
    _a.copy(target); joint.parent.worldToLocal(_a); _a.sub(from);
    if (_a.lengthSq() < 1e-10) return;
    joint.quaternion.setFromUnitVectors(rest, _a.normalize());
    joint.updateMatrixWorld(true);
  }
  rd.pose = function () {
    if (!rd.humanoid) {
      const b = P('base').p, t = P('top').p;
      _v.subVectors(t, b).normalize();
      _q.setFromUnitVectors(rd.rigidUp, _v);
      obj.quaternion.copy(_q).multiply(rd.rigid.q0);
      obj.position.copy(b).sub(_w.set(0, rd.rigid.off, 0).applyQuaternion(obj.quaternion));
      if (obj.parent) obj.parent.worldToLocal(obj.position);
      return;
    }
    // hips: rotation from the torso frame, origin from the torso points' centroid
    torsoFrame(tq);
    rd.center(_b).sub(_w.copy(rd.torsoRest).applyQuaternion(tq));
    h.body.updateMatrixWorld(true);
    _m.copy(h.body.matrixWorld).invert();
    h.hips.position.copy(_b).applyMatrix4(_m);
    h.body.getWorldQuaternion(_q); h.hips.quaternion.copy(_q.invert()).multiply(tq);
    h.torso.quaternion.identity();
    h.hips.updateMatrixWorld(true);
    aim(h.neck, P('head').p, NECK_DIR);
    for (const S of ['L', 'R']) {
      const arm = h['arm' + S], leg = h['leg' + S];
      aim(arm.shoulder, P('el' + S).p, NEG_Y);
      aim(arm.elbow, P('ha' + S).p, HAND_DIR);
      aim(leg.hip, P('kn' + S).p, NEG_Y);
      aim(leg.knee, P('ft' + S).p, FOOT_DIR);
      aim(leg.foot, P('to' + S).p, TOE_DIR, SHOE_AT);
    }
  };

  // ---- getting back up (the impostor): jerky, wrong, twitching ----
  const REST = rd.humanoid ? [
    [h.neck, new THREE.Quaternion()], [h.head, new THREE.Quaternion()], [h.torso, new THREE.Quaternion()],
    [h.armL.shoulder, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.07))],
    [h.armR.shoulder, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.07))],
    [h.armL.elbow, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0))],
    [h.armR.elbow, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0))],
    [h.legL.hip, new THREE.Quaternion()], [h.legR.hip, new THREE.Quaternion()],
    [h.legL.knee, new THREE.Quaternion()], [h.legR.knee, new THREE.Quaternion()],
  ] : [];
  const KNEEL = rd.humanoid ? new Map([
    [h.legL.hip, new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.45, 0, -0.1))],
    [h.legR.hip, new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.3, 0, 0.12))],
    [h.legL.knee, new THREE.Quaternion().setFromEuler(new THREE.Euler(2.2, 0, 0))],
    [h.legR.knee, new THREE.Quaternion().setFromEuler(new THREE.Euler(2.0, 0, 0))],
  ]) : new Map();
  rd.startRise = function (T, yaw, cb = {}) {
    rd.mode = 'rise'; rd.riseT = 0; rd.riseDur = T; rd.cb = cb; rd.twitchT = 0.2;
    if (!rd.humanoid) { rd.rise0 = obj.quaternion.clone(); return; }
    h.hips.updateMatrixWorld(true);
    const hw = h.hips.matrixWorld.clone();
    const c = rd.center(new THREE.Vector3());
    const wp = new THREE.Vector3(c.x, 0, c.z);
    if (obj.parent) obj.parent.worldToLocal(wp);
    obj.position.copy(wp); obj.rotation.set(0, yaw, 0);
    obj.updateMatrixWorld(true);
    const local = new THREE.Matrix4().copy(h.body.matrixWorld).invert().multiply(hw);
    const pp = new THREE.Vector3(), pq = new THREE.Quaternion(), ps = new THREE.Vector3();
    local.decompose(pp, pq, ps);
    h.hips.position.copy(pp); h.hips.quaternion.copy(pq);
    rd.rise0 = { p: pp.clone(), q: pq.clone(), j: REST.map(([o]) => o.quaternion.clone()) };
  };
  const jerky = (u) => { u = Math.max(0, Math.min(1, u)); const n = 7, k = Math.floor(u * n), f = u * n - k; return Math.min(1, (k + Math.pow(f, 5)) / n); };
  rd.updateRise = function (dt) {
    if (rd.mode !== 'rise') return false;
    rd.riseT += dt;
    const u = rd.riseT / rd.riseDur;
    if (!rd.humanoid) {
      obj.quaternion.slerpQuaternions(rd.rise0, rd.rigid.q0, jerky(u));
      if (u >= 1) { rd.mode = 'done'; rd.cb.done && rd.cb.done(); return true; }
      return false;
    }
    const s = rd.bodyScale;
    const uA = jerky(u * 1.7), uT = jerky((u - 0.2) * 1.3);
    h.hips.position.lerpVectors(rd.rise0.p, _v.set(0, 0.95 * s.y, 0), uT);
    h.hips.quaternion.slerpQuaternions(rd.rise0.q, _q.identity(), uT);
    REST.forEach(([o, qr], i) => {
      const leg = KNEEL.get(o);
      if (leg) { // legs fold under it first (a kneel), then straighten
        const a = jerky(u * 2.2), b2 = jerky((u - 0.5) * 2);
        o.quaternion.slerpQuaternions(rd.rise0.j[i], leg, a);
        if (b2 > 0) o.quaternion.slerp(qr, b2);
        return;
      }
      const k = (o === h.neck || o === h.head || o === h.torso) ? uT : uA;
      o.quaternion.slerpQuaternions(rd.rise0.j[i], qr, k);
    });
    // twitches: the head snaps sideways, an arm jerks
    rd.twitchT -= dt;
    if (rd.twitchT <= 0 && u < 1) {
      rd.twitchT = 0.18 + rng() * 0.45;
      rd.tw = { t: 0.09, hz: (rng() - 0.5) * 1.4, ax: (rng() - 0.5) * 1.2, side: rng() < 0.5 ? h.armL : h.armR };
      rd.cb.twitch && rd.cb.twitch();
    }
    if (rd.tw && rd.tw.t > 0) {
      rd.tw.t -= dt;
      h.head.quaternion.multiply(_q.setFromEuler(new THREE.Euler(0, 0, rd.tw.hz)));
      rd.tw.side.shoulder.quaternion.multiply(_q.setFromEuler(new THREE.Euler(rd.tw.ax, 0, 0)));
    }
    // never sink into the floor mid-rise
    obj.updateMatrixWorld(true);
    let low = Infinity;
    for (const o of [h.legL.foot, h.legR.foot, h.head, h.armL.hand, h.armR.hand]) { o.getWorldPosition(_a); low = Math.min(low, _a.y); }
    if (low < 0.05) { h.hips.position.y += 0.05 - low; }
    if (u >= 1) {
      // back to the normal rig layout (scale on the body again) so the jumpscare code finds a regular humanoid
      h.hips.scale.set(1, 1, 1); h.body.scale.copy(s);
      h.hips.position.set(0, 0.95, 0); h.hips.quaternion.identity();
      rd.mode = 'done';
      rd.cb.done && rd.cb.done();
      return true;
    }
    return false;
  };

  rd.pose();
  return rd;
}
