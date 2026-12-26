// Acting for the films (films.js) and the last door (last.js): a body with weight and a face.
//   actor(h, x, z, ry)   .go(x, z, speed, then)  walks there: sets off, slows down, turns round in small steps
//                        .want  where the head goes (it takes a moment; the eyes get there first)      .face  { mood, wide, open, grin, look, shut, half }
//                        .says(text)  mouth, voice and small nods       .jolt(k)  a fright       .after(h, dt)  hands: reach(), grip()
// Eyes blink by themselves unless blinks is false: the one with the keys never does.
import * as THREE from 'three';
import { idlePose, walkCycle, cadence, paceFor, squat, closeHand } from './humanoid.js';
import { createActor, reachTo } from './acting.js';
import { chatter } from './style/face.js';
import { sfx } from './sfx_crew.js';
import { audio } from './audio.js';

const v = new THREE.Vector3(), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function actor(h, x, z, ry, { y = 0, blinks = true, pitch = 1, parent = null, quietFeet = false } = {}) {
  const o = h.root, F = h.face; o.position.set(x, y, z); o.rotation.y = ry; if (parent) parent.add(o);
  const body = createActor(h, 'film', () => 0.5), head = { x: 0, y: 0, z: 0 }, K = { t: Math.random() * 9 }; let ph = 0, foot = 0, vel = 0, blinkT = 1 + Math.random() * 2, shut = 0, key = '', scare = 0, start = 0, voice = 0, turning = 0, nodT = 0; F.frozen = !blinks; F.saying = F.mouth = 0;
  const step = () => { const f = Math.floor(ph / Math.PI); if (f !== foot) { foot = f; if (!quietFeet) audio.step(o.position, 0.5); } };
  const a = {
    h, o, ry, to: null, want: { x: 0, y: 0, z: 0 }, face: {}, after: null, still: 1, blinks, pose: null, get t() { return K.t; }, set t(q) { K.t = q; }, get walking() { return !!a.to; },
    go(X, Z, speed = 1.15, then = null) { a.to = { X, Z, speed, then }; },
    /** There at once, facing ry (a cut in the film). */
    put(X, Z, r) { a.to = null; vel = 0; o.position.x = X; o.position.z = Z; if (r != null) a.ry = o.rotation.y = r; },
    /** Moved by somebody else (last.js): s metres this frame, to x, z. The legs keep up. */
    drive(s, X, Z) { a.driven = Math.abs(s) > 1e-5 ? s : 0; o.position.x = X; o.position.z = Z; },
    says(text) { F.saying = Math.max(0.5, text.length * 0.062); voice = 0; nodT = 0; },
    jolt(k = 1) { scare = k; }, head(x = 0, yy = 0, zz = 0) { a.want.x = x; a.want.y = yy; a.want.z = zz; }, snap() { Object.assign(head, a.want); },
    grip(side, on) { closeHand(side === 'L' ? h.armL : h.armR, side === 'L' ? -1 : 1, on); },
    update(dt) {
      K.t += dt; body.undo(); const T = a.to; let moving = false;
      if (T) {
        const dx = T.X - o.position.x, dz = T.Z - o.position.z, d = Math.hypot(dx, dz), off = turnTo(o.rotation.y, Math.atan2(dx, dz)), brake = Math.sqrt(2 * 1.9 * Math.max(0, d)); o.rotation.y += off * Math.min(1, dt * 5.5);
        vel += clamp(Math.min(T.speed * clamp(1.3 - Math.abs(off)), Math.max(0.16, brake)) - vel, -3 * dt, 2.6 * dt); const s = Math.min(d, vel * dt); h.paceK = paceFor(Math.max(0.35, vel)); if (d > 1e-4) { o.position.x += dx / d * s; o.position.z += dz / d * s; } ph += Math.max(s * cadence(h), Math.abs(off) > 0.5 ? dt * 5 : 0); walkCycle(h, ph, clamp(0.35 + vel * 0.8)); moving = true; step(); if (d < 0.02) { a.to = null; vel = 0; a.ry = T.then == null ? o.rotation.y : T.then; }
      } else if (a.driven) { h.paceK = paceFor(clamp(Math.abs(a.driven) / Math.max(dt, 1e-3), 0.4, 2)); ph += a.driven * cadence(h); walkCycle(h, ph, 1); moving = true; step(); o.rotation.y += turnTo(o.rotation.y, a.ry) * Math.min(1, dt * 5);
      } else {
        const off = turnTo(o.rotation.y, a.ry); turning += ((Math.abs(off) > 0.1 ? 1 : 0) - turning) * Math.min(1, dt * 8); o.rotation.y += clamp(off * 4, -2.5, 2.5) * dt; vel = 0;
        if (turning > 0.25 && Math.abs(off) > 0.06) { ph += dt * 6.4; h.paceK = 0.5; walkCycle(h, ph, 0.34 * turning); step(); } else idlePose(h, K.t, a.still);
      }
      if (a.pose) a.pose(h, dt);
      // the eyes first, then the head, a little of it in the neck
      const eyes = Math.round(clamp((a.want.y - head.y) * 3.2, -1, 1)), q = 1 - Math.exp(-dt * 6.5), say = F.saying > 0 ? 1 : 0; nodT += say * dt; for (const k of ['x', 'y', 'z']) head[k] += (a.want[k] - head[k]) * q;
      h.neck.rotation.x += head.x * 0.3; h.neck.rotation.y += head.y * 0.22; h.head.rotation.set(head.x * 0.75 + say * (Math.sin(nodT * 6.1) * 0.028 + Math.sin(nodT * 2.3) * 0.03), head.y * 0.78, head.z + say * Math.sin(nodT * 1.9) * 0.025); h.torso.rotation.x += say * Math.sin(nodT * 3.1) * 0.008;
      start += ((scare > 0 ? scare * scare * (3 - 2 * scare) : 0) - start) * Math.min(1, dt * 14); if (start > 0.004) { const u = start; if (!T) squat(h, 0.07 * u, 0.03 * u); h.torso.rotation.x += -0.12 * u; h.head.rotation.x -= 0.12 * u; for (const [A, s] of [[h.armL, -1], [h.armR, 1]]) { A.shoulder.rotation.z += s * 0.32 * u; A.shoulder.rotation.x -= 0.28 * u; A.elbow.rotation.x -= 0.75 * u; } scare = Math.max(0, scare - dt * 1.3); }
      body.pose(dt, { person: true, calm: false, moving, dist: 9, inside: false, look: 0, x: o.position.x, z: o.position.z, ry: o.rotation.y, t: K.t, at: o.position, raw: true });
      o.updateMatrixWorld(true); if (a.after) a.after(h, dt);
      // ---- the face
      if (F.locked) return; if (a.blinks) { blinkT -= dt; if (blinkT < 0) { blinkT = 1.6 + Math.random() * 3.2; shut = 0.13; } shut -= dt; }
      if (F.saying > 0 && (voice -= dt) < 0) { voice = 0.13 + Math.random() * 0.05; h.head.getWorldPosition(v); sfx.syllable(v, pitch, 'calm', F.saying < 0.3); }
      const again = chatter(F, dt), f = { mood: null, wide: false, half: false, grin: 0, ...a.face }; f.look = a.face.look ?? eyes; f.blink = !!a.face.shut || (a.blinks && shut > 0); if (a.face.open && !F.mouth) f.open = a.face.open; const k = [f.mood, f.wide, f.half, f.grin, f.look, f.blink, f.open].join(); if (again || k !== key) { key = k; F.human(f); }
    },
  };
  return a;
}
/** The wrist of a hand (L: the one on his right) goes k of the way to a point of the world, round the body, elbow down and out. */
export function reach(h, side, p, k, out = 0.75) { if (k < 0.002) return; const s = side === 'L' ? -1 : 1; h.torso.updateWorldMatrix(true, false); h.torso.worldToLocal(v.copy(p)); reachTo(side === 'L' ? h.armL : h.armR, v.x, v.y, v.z, s * out, -0.85, -0.3, k); h.root.updateMatrixWorld(true); }
