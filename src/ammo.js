// Loose rounds: the ones standing in the supply box, the one between the player's fingers, and the spent cases that
// drop out of the cylinder and stay on the cabin floor for the rest of the run.
import { GROW } from './room.js';
import * as THREE from 'three';
import { Posed } from './lowpoly.js';
import { gunMaterial, livePart, spentPart, buildRound } from './gun.js';
import { sfx } from './sfx_gear.js';

export const TRAY = 6;       // places in the block
const CASES = 8;             // spent cases kept on the floor (the oldest is reused)

/** at(i): Matrix4 of place i, box-local. */
export function createAmmo({ box, floor, at }) {
  const part = livePart();
  const tray = new Posed(Array.from({ length: TRAY }, (_, i) => ['r' + i, part]), gunMaterial(), 0.6);
  box.add(tray.mesh);
  const inHand = buildRound(); // exists all the time; in the hand or nowhere
  const sp = spentPart(), pile = new Posed(Array.from({ length: CASES }, (_, i) => ['c' + i, sp]), gunMaterial(), 3);
  pile.mesh.visible = false; pile.mesh.frustumCulled = false; floor.add(pile.mesh);
  const cases = []; let slot = 0, count = 0, endless = false;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), m = new THREE.Matrix4(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);

  const show = () => { for (let i = 0; i < TRAY; i++) tray.set('r' + i, i < count ? at(i) : null); tray.flush(); };
  const ammo = {
    inHand,
    get count() { return count; },
    get endless() { return endless; },
    fill(n, forever = false) { endless = forever; count = Math.min(TRAY, forever ? TRAY : n); show(); },
    take() { if (count <= 0) return false; if (!endless) { count--; show(); } return true; },
    putBack() { if (!endless && count < TRAY) { count++; show(); } },
    /** Where the next round to be taken stands (box-local), or null. */
    next(out) { return count > 0 ? out.setFromMatrixPosition(at(count - 1)) : null; },
    /** Spent cases leave the gun: world matrices from gun.setOpen(). */
    drop(list) {
      for (const w of list) {
        floor.updateWorldMatrix(true, false); m.copy(floor.matrixWorld).invert().multiply(w);
        const c = { i: slot, p: new THREE.Vector3().setFromMatrixPosition(m), r: new THREE.Euler().setFromRotationMatrix(m), bounce: 0, rest: false,
          v: new THREE.Vector3((Math.random() - 0.7) * 0.5, -0.1, 0.35 + Math.random() * 0.3), s: 6 + Math.random() * 8, yaw: Math.random() * 6 };
        const old = cases.findIndex((k) => k.i === slot); if (old >= 0) cases.splice(old, 1);
        cases.push(c); slot = (slot + 1) % CASES;
      }
      pile.mesh.visible = cases.length > 0; ammo.update(0, true);
    },
    clear() { cases.length = 0; slot = 0; for (let i = 0; i < CASES; i++) pile.set('c' + i, null); pile.flush(); pile.mesh.visible = false; },
    get spentOnFloor() { return cases.length; },
    update(dt, force = false) {
      if (!cases.length || (!force && cases.every((c) => c.rest))) return;
      for (const c of cases) {
        if (c.rest && !force) continue;
        if (!c.rest) {
          c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); c.r.x += c.s * dt; c.yaw += c.s * 0.3 * dt;
          if (Math.abs(c.p.x) > 0.95 + GROW) { c.p.x = Math.sign(c.p.x) * (0.95 + GROW); c.v.x *= -0.4; }
          if (c.p.z > 0.95 + GROW || c.p.z < -0.93) { c.p.z = Math.max(-0.93, Math.min(0.95 + GROW, c.p.z)); c.v.z *= -0.4; }
          if (c.p.y < 0.0068) {
            c.p.y = 0.0068; const hit = -c.v.y; c.bounce++;
            if (hit > 0.3) sfx.brass(v.copy(c.p), Math.min(1, hit / 3));
            c.v.y = hit * 0.36; c.v.x *= 0.6; c.v.z *= 0.6; c.s *= 0.5;
            if (c.bounce > 4 || hit < 0.25) { c.rest = true; }
          }
        }
        if (c.rest || c.p.y < 0.02) c.r.set(0, c.yaw, 0); // it lies on its side
        q.setFromEuler(e.set(c.r.x, c.yaw, 0, 'YXZ')); pile.set('c' + c.i, m.compose(c.p, q, one));
      }
      pile.flush();
    },
  };
  show(); ammo.clear();
  return ammo;
}
