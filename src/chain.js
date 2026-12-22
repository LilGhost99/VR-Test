// The hatch chain: a real hanging chain (verlet, one draw call). Most nights it is drawn up out of the way, its handle over
// your head; it only comes down when there is something to shut out. It sways with the ride, swings when a hand or a
// head brushes it (it never hangs in your eyes: the head pushes it aside), and settles by itself.
import * as THREE from 'three';

export const LEN = 0.695, UP = 0.36;            // from the ceiling to the handle; how much of it is drawn up at rest
const N = 11, SEG = LEN / (N - 1), STEP = 1 / 60;

/** mesh: vertex-coloured links hanging down -Y from the origin; at: where it comes through the frame (parent space). */
export function createChain(mesh, at, sfx) {
  const P = [], O = []; for (let i = 0; i < N; i++) { P.push(new THREE.Vector3(at.x, at.y - i * SEG, at.z)); O.push(P[i].clone()); }
  const pos = mesh.geometry.attributes.position, base = pos.array.slice(), links = [];
  pos.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.position.set(0, 0, 0);
  for (let i = 0; i < pos.count; i += 24) { let c = 0; for (let k = 0; k < 24; k++) c += base[(i + k) * 3 + 1]; links.push({ i, s: -c / 24 }); }
  let up = UP, vUp = 0, acc = 0, still = 0, clink = 0, t = 0;
  const v = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), balls = [];

  function step(o) {
    t += STEP;
    const goal = (o.down ? 0 : UP) - (o.pull || 0); // it drops with a bounce, and is drawn up slowly
    if (o.down || o.pull) { vUp += ((goal - up) * 90 - vUp * 11) * STEP; up += vUp * STEP; } else { vUp = 0; up += Math.max(-0.4 * STEP, Math.min(0.16 * STEP, goal - up)); }
    const air = o.moving ? 0.05 : 0.012; // the ride: hardly anything
    let m = 0;
    for (let i = 0; i < N; i++) {
      const p = P[i], w = O[i]; v.subVectors(p, w).multiplyScalar(0.985); w.copy(p);
      const s = i * SEG;
      if (s <= up + 0.012 || i === 0) { p.set(at.x, at.y + up - s, at.z); continue; } // still inside the ceiling
      v.x += Math.sin(t * 1.7 + 0.6) * air * STEP * STEP; v.z += Math.sin(t * 1.23) * air * 0.7 * STEP * STEP;
      if (v.length() > 0.06) v.setLength(0.06); p.add(v); p.y -= 9.8 * STEP * STEP; m = Math.max(m, v.length());
    }
    for (let it = 0; it < 14; it++) {
      if (o.held) { P[N - 1].copy(o.held); }
      for (let i = 1; i < N; i++) {
        const A = P[i - 1], B = P[i], fixA = (i - 1) * SEG <= up + 0.012, fixB = i * SEG <= up + 0.012 || (o.held && i === N - 1); if (fixA && fixB) continue;
        v.subVectors(B, A); const d = v.length() || 1e-6, k = (d - SEG) / d;
        if (fixA) B.addScaledVector(v, -k); else if (fixB) A.addScaledVector(v, k); else { A.addScaledVector(v, k * 0.5); B.addScaledVector(v, -k * 0.5); }
      }
      if (!o.held) for (const b of balls) for (let i = 1; i < N; i++) {
        if (i * SEG <= up + 0.012) continue; v.subVectors(P[i], b.p); const d = v.length(); if (d >= b.r) continue;
        if (v.x * v.x + v.z * v.z < 1e-5) v.x = 0.01; v.y *= 0.2; v.setLength(Math.min(b.r - d, 0.03)); P[i].add(v); still = 0;
        if (b.hand && clink <= 0 && it === 0) { clink = 1.6; sfx(0.35); } // a quiet clink, not every time
      }
    }
    still = m > 0.0004 ? 0 : still + STEP; clink -= STEP;
  }

  /** The point s metres down the chain, and which way it hangs there. */
  function along(s, out, dir) { const f = Math.max(0, Math.min(N - 1.001, s / SEG)), i = Math.floor(f), u = f - i; out.lerpVectors(P[i], P[i + 1], u); if (dir) { dir.subVectors(P[i + 1], P[i]).normalize(); const n = i + 2 < N ? i + 2 : i + 1; a.subVectors(P[n], P[n - 1]).normalize(); dir.lerp(a, u * 0.5).normalize(); } return out; }
  function pose() {
    const A = pos.array, c = new THREE.Vector3(), d = new THREE.Vector3();
    for (const L of links) {
      along(L.s, c, d); q.setFromUnitVectors(DOWN, d);
      for (let k = L.i; k < L.i + 24; k++) { v.set(base[k * 3], base[k * 3 + 1] + L.s, base[k * 3 + 2]).applyQuaternion(q).add(c); A[k * 3] = v.x; A[k * 3 + 1] = v.y; A[k * 3 + 2] = v.z; }
    }
    pos.needsUpdate = true;
  }
  pose();
  return {
    /** Where the handle hangs now (parent space). */
    handle: (out = new THREE.Vector3()) => out.copy(P[N - 1]),
    get up() { return up; }, P,
    /** A knock through the whole cabin: k in m/s. */
    knock(k = 0.2) { const g = Math.random() * 6.28; for (let i = 1; i < N; i++) { O[i].x -= Math.cos(g) * k * STEP * i / N; O[i].z -= Math.sin(g) * k * STEP * i / N; } still = 0; },
    /** o: { down, pull, held (Vector3 | null), moving }; balls: [{ p, r, hand }] things that push it aside, parent space. */
    update(dt, o, list) {
      balls.length = 0; for (const b of list) balls.push(b);
      acc = Math.min(acc + dt, STEP * 3); let n = 0; while (acc >= STEP) { acc -= STEP; step(o); n++; } if (n) pose();
    },
    reset() { up = UP; vUp = 0; for (let i = 0; i < N; i++) { P[i].set(at.x, at.y + up - i * SEG, at.z); O[i].copy(P[i]); } pose(); },
  };
}
