// The loose things of a storey: washing, balloons, cut paper, cables, flames, coats, a lamp on a cord, sheets of paper on the floor, dust, a rat.
// hall.js paints them (Paint.soft) in ONE mesh of their own; here each hangs from its point on a spring and is pushed by whatever goes past:
//   pass(id, x, z, dt)   somebody is there (person or not: the air does not know)        kick(k)   the whole floor jolts (the lift arrives, a blow, a change)
// None of it is a clue. Leaning is a shear (cheap, no matrices): a few thousand vertices, only while the hall can be seen.
import * as THREE from 'three';
import { mat, flat } from './psx.js';
import { propMesh } from './style/wear.js';
import { audio } from './audio.js';

const sin = Math.sin, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), R2 = 0.95 * 0.95;
let RAT = null; // (one for the whole building: it is made late, a storey would not know to throw it away)
function ratMesh() { if (!RAT) { const c = 0x2c2620; RAT = propMesh([[new THREE.IcosahedronGeometry(0.05, 1).scale(0.8, 0.75, 1.7), c, 0, 0.045, 0], [new THREE.ConeGeometry(0.03, 0.08, 5).rotateX(Math.PI / 2), 0x352d25, 0, 0.045, 0.1], [new THREE.CylinderGeometry(0.004, 0.008, 0.19, 4).rotateX(Math.PI / 2 + 0.12), 0x5a4038, 0, 0.03, -0.17], [[0.012, 0.022, 0.008], 0x4a3a32, 0.018, 0.08, 0.06], [[0.012, 0.022, 0.008], 0x4a3a32, -0.018, 0.08, 0.06]]); } return RAT; }
export function createSway({ g, paint, lamp, start, end, wall, dust = true, rng }) {
  const G = paint.groups, geo = paint.empty ? null : paint.geo(), pos = geo && geo.attributes.position.array, base = geo && pos.slice(), mesh = geo && new THREE.Mesh(geo, mat({ vertexColors: true })); if (mesh) { mesh.name = 'loose'; mesh.userData.keep = true; mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage); geo.boundingSphere.radius += 0.6; g.add(mesh); }
  for (const q of G) { q.lx = q.lz = q.vx = q.vz = q.a = q.va = 0; q.ox = q.oz = q.oy = 0; q.p = rng() * 40; q.L = Math.max(0.05, q.o.L || 0.5); q.w = q.o.w || Math.sqrt(9.8 / q.L) * 0.9; q.w2 = q.w * q.w; q.c = q.o.c || 0.9; q.br = q.o.br ?? 0.02; }
  // ---- dust in the light
  const N = 40, dp = new Float32Array(N * 3), dv = []; let motes = null; if (dust) { for (let i = 0; i < N; i++) { dp[i * 3] = (rng() * 2 - 1) * 1.1; dp[i * 3 + 1] = 0.3 + rng() * 2.2; dp[i * 3 + 2] = start - 0.4 - rng() * 5; dv.push(rng() * 40, 0, 0); } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3).setUsage(THREE.DynamicDrawUsage)); dg.computeBoundingSphere(); motes = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x8a846c, size: 0.009, transparent: true, opacity: 0.3, depthWrite: false })); motes.name = 'dust'; motes.raycast = () => {}; /* (or it stops bullets) */ motes.userData.keep = true; g.add(motes); }
  const bodies = new Map(); let t = rng() * 50, rat = null; const bulb = lamp && new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), flat({ color: lamp.color })); if (bulb) { bulb.userData.keep = true; g.add(bulb); } const at0 = lamp && { x: lamp.x, y: lamp.y, z: lamp.z };
  const push = (q, x, z) => { q.vx += x; q.vz += z; };
  const api = {
    mesh, groups: G, get rat() { return rat; },
    pass(id, x, z, dt) {
      let b = bodies.get(id); if (!b) { bodies.set(id, { x, z, t }); return; } const vx = (x - b.x) / Math.max(dt, 1e-3), vz = (z - b.z) / Math.max(dt, 1e-3); b.x = x; b.z = z; b.t = t; const v = Math.hypot(vx, vz); if (v < 0.05 || v > 9) return;
      for (const q of G) { const dx = q.x + q.ox - x, dz = q.z + q.oz - z, d2 = dx * dx + dz * dz; if (d2 > R2) continue; const k = (1 - d2 / R2) * dt * q.w * (q.o.lamp ? 0.1 : q.kind === 'cloth' ? 0.85 : 0.6); push(q, vx * k + dx * v * k * 0.8, vz * k + dz * v * k * 0.8); if (q.kind === 'sheet' && q.oy < 0.02 && v > 0.6 && d2 < 0.2) { q.va = 1 + rng(); q.fx = vx * 0.35 + dx * 1.2; q.fz = vz * 0.3 + dz * 0.6; } }
      if (motes) for (let i = 0; i < N; i++) { const j = i * 3, dx = dp[j] - x, dz = dp[j + 2] - z; if (dx * dx + dz * dz < 0.5) { dv[j + 1] += (vx * 0.5 + dx * v) * dt * 2; dv[j + 2] += (vz * 0.6 + dz * v) * dt * 2; } }
    },
    kick(k = 1) { for (const q of G) { const s = q.kind === 'sheet' ? 0 : k; push(q, (rng() - 0.5) * 1.3 * s, (rng() - 0.5) * 2.2 * s); if (q.kind === 'spin') q.va += (rng() - 0.5) * 3 * k; } },
    /** Along the foot of a wall and into a hole. */
    run(side = rng() < 0.5 ? -1 : 1) { if (!rat) { rat = new THREE.Group(); rat.add(ratMesh()); rat.userData.keep = true; g.add(rat); } rat.visible = true; rat.t = 0; rat.s = side; rat.stop = 0.7 + rng() * 0.5; rat.v = 0; rat.position.set(side * (wall - 0.09), 0, start - 9.5 - rng() * 2); if (audio.ready) { const o = audio.at(rat.position, 0.8, 4), n = audio.now; for (let i = 0; i < 26; i++) audio._noise(o, n + i * 0.075 + rng() * 0.03, 0.02, { type: 'highpass', f: 2600 + rng() * 1500, a: 0.001, vol: 0.5 }); for (const d of [0.4, 1.5]) audio._tone(o, n + d, 0.09, { f: 3300, f2: 4100, a: 0.01, vol: 0.14 }); } },
    update(dt, power) {
      dt = Math.min(dt, 0.05); t += dt; if (bodies.size) for (const [k, b] of bodies) if (t - b.t > 1) bodies.delete(k);
      if (geo) {
        for (const q of G) {
          const kd = q.kind; if (kd !== 'sheet' && kd !== 'tick') { const wx = sin(t * 0.7 + q.p) * q.br * q.w2, wz = sin(t * 0.93 + q.p * 1.7) * q.br * q.w2; q.vx += (wx - q.w2 * q.lx - q.c * q.vx) * dt; q.vz += (wz - q.w2 * q.lz - q.c * q.vz) * dt; q.lx = clamp(q.lx + q.vx * dt, -0.5, 0.5); q.lz = clamp(q.lz + q.vz * dt, -0.5, 0.5); }
          if (q.room != null) { const out = q.lx * q.nx, lo = -q.room; if (out < lo) { q.lx = lo * q.nx; if (q.vx * q.nx < 0) q.vx *= -0.25; } } // (the wall is there)
          const { x, y, z, i0, i1, lx, lz } = q; let c = 1, s = 0;
          if (kd === 'spin') { q.va += (0.35 - q.va) * dt * 0.4 + (Math.abs(q.vx) + Math.abs(q.vz)) * dt * 0.6; q.a += q.va * dt; c = Math.cos(q.a); s = sin(q.a); } else if (kd === 'tick') { const w = Math.floor(t), f = Math.min(1, (t - w) * 9); q.a = (w + f + sin(f * 9) * (1 - f) * 0.3) * -Math.PI / 30 * q.uz; c = Math.cos(q.a); s = sin(q.a); }
          else if (kd === 'sheet') { if (q.va > 0) { q.va -= dt; q.a += dt * 5 * q.va; q.ox = clamp(q.ox + q.fx * dt, -1.05 - x, 1.05 - x); q.oz += q.fz * dt; q.oy += (Math.max(0, sin(Math.min(1, q.va) * Math.PI)) * 0.13 - q.oy) * dt * 6; } else if (q.oy > 0.0005) q.oy *= 0.9; else if (q.done) continue; q.done = !(q.va > 0) && q.oy <= 0.0005; c = Math.cos(q.a); s = sin(q.a); }
          const fl = kd === 'flame' ? 0.85 + 0.35 * sin(t * 13 + q.p) * sin(t * 7.1 + q.p * 3) - Math.min(0.5, Math.hypot(q.vx, q.vz) * 0.12) : 1, wave = q.o.wave || 0, up = kd === 'up' ? -1 : 1, il = 1 / q.L;
          for (let i = i0; i < i1; i += 3) {
            let rx = base[i] - x, ry = base[i + 1] - y, rz = base[i + 2] - z;
            if (kd === 'spin') { const a = rx * c + rz * s; rz = rz * c - rx * s; rx = a; } else if (kd === 'tick') { const a = ry * c - rz * s; rz = rz * c + ry * s; ry = a; } else if (kd === 'sheet') { const a = rx * c + rz * s; rz = rz * c - rx * s; rx = a; pos[i] = x + rx + q.ox; pos[i + 1] = y + ry + q.oy * (1 + sin(rx * 20 + t * 14) * 0.35); pos[i + 2] = z + rz + q.oz; continue; }
            else if (kd === 'rock') { pos[i] = base[i]; pos[i + 1] = base[i + 1] + rz * lz * 0.8 + Math.abs(lz) * 0.02; pos[i + 2] = z + rz - ry * lz * 0.8; continue; } else if (kd === 'flame') { ry *= Math.max(0.2, fl); }
            const h = Math.min(-ry * up, q.L * (up < 0 ? 0.86 : 1.2)), b = kd === 'cloth' ? h * (0.35 + 0.65 * h * il) : h, r = wave ? sin(t * 3.1 + ry * 7 + q.p) * wave * h * (0.4 + Math.min(2, Math.hypot(q.vx, q.vz))) : 0;
            pos[i] = x + rx + lx * b + r; pos[i + 1] = y + ry + (lx * lx + lz * lz) * h * 0.4 * up; pos[i + 2] = z + rz + lz * b + r * 0.4;
          }
          if (q.o.lamp && at0) { lamp.x = at0.x + lx * q.L * 1.1; lamp.z = z + lz * q.L * 1.1; lamp.y = y - q.L - 0.16; bulb.position.set(lx * q.L * 1.1, y - q.L - 0.03, lamp.z); bulb.material.color.setHex(lamp.color).multiplyScalar(0.05 + 0.95 * power * lamp.k); }
        }
        geo.attributes.position.needsUpdate = true;
      }
      if (motes) { motes.visible = power > 0.1; if (motes.visible) { for (let i = 0; i < N; i++) { const j = i * 3, p = dv[j]; dv[j + 1] *= 1 - dt * 1.4; dv[j + 2] *= 1 - dt * 1.4; dp[j] += (dv[j + 1] + sin(t * 0.4 + p) * 0.03) * dt; dp[j + 1] += (sin(t * 0.31 + p * 2) * 0.03 - 0.012) * dt; dp[j + 2] += (dv[j + 2] + sin(t * 0.27 + p * 3) * 0.03) * dt; if (dp[j + 1] < 0.1) dp[j + 1] = 2.5; if (Math.abs(dp[j]) > 1.15) dp[j] *= 0.95; } motes.geometry.attributes.position.needsUpdate = true; motes.material.opacity = 0.3 * power; } }
      if (rat && rat.visible) { rat.t += dt; const halt = rat.t > rat.stop && rat.t < rat.stop + 0.45, v = halt ? 0 : 3.1; rat.v += (v - rat.v) * Math.min(1, dt * 14); rat.position.z += rat.v * dt; rat.position.y = Math.abs(sin(rat.t * 26)) * 0.012 * rat.v / 3; rat.rotation.y = sin(rat.t * 13) * 0.12 * rat.v / 3; rat.rotation.x = halt ? -0.35 * sin(Math.min(1, (rat.t - rat.stop) / 0.45) * Math.PI) : 0; if (rat.position.z > start - 1.9) { rat.position.x += -rat.s * dt * 0 + rat.s * dt * 1.6; rat.rotation.y = rat.s * 1.1; if (Math.abs(rat.position.x) > wall + 0.15) rat.visible = false; } }
    },
  };
  return api;
}
