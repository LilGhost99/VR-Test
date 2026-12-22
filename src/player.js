// The one you play: the night operator of the elevator. Olive work shirt (the sleeves you see on your own hands), wine-red vest and cap,
// name badge, tired eyes. Seen in the mirror (ev/mirror.js) and once in a while somewhere it should not be (ev/ghosts.js).
// He follows your head and hands: pose({ eye, yaw, look, pitch, hands }).
import * as THREE from 'three';
import { PAL, makeRng } from './psx.js';
import { makeHumanoid, idlePose } from './humanoid.js';
import { faceLife } from './visitors/kit.js';
import { propMesh } from './style/wear.js';

export const OPERATOR = {
  seed: 4131, female: false, height: 1.0, width: 1.04, skin: PAL.skin, hair: 0x33241a, hairStyle: 'cap', capColor: 0x7e2e28, capBadge: 0xc0a050,
  top: 'dress-shirt', shirt: 0x56664a, collar: true, tie: 0x2a2c24, print: 'none', jacket: 0x8e382e, vest: true, jacketStyle: 'plain', wear: [{ kind: 'badge', y: 0.45 }],
  pantsStyle: 'slacks', denim: false, pants: 0x4a4a46, belt: 0x24201a, shoes: 0x2a2018, shoeStyle: 'dress', skirt: false,
  faceOpts: { age: 0.3, beard: 'stubble', brow: 'flat', lid: 1, tired: true, lips: 0, curl: 0, nose: 'straight', jaw: 'square', freckles: false },
};
const EYE = 1.775, UP = 0.3, FORE = 0.29; // how high his eyes are; shoulder to elbow, elbow to wrist
const v = new THREE.Vector3(), d = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), w2 = new THREE.Vector3(), w3 = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), A = new THREE.Matrix4(), B = new THREE.Matrix4();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Bend an arm of a humanoid so that its wrist is at `at` (world). The elbow hangs down and out. The torso's matrixWorld must be current. */
export function reachArm(h, side, at) {
  const arm = side === 'L' ? h.armL : h.armR, s = side === 'L' ? -1 : 1; h.torso.worldToLocal(v.copy(at)); d.subVectors(v, arm.shoulder.position);
  const D = clamp(d.length(), 0.12, UP + FORE - 0.004), bend = Math.PI - Math.acos(clamp((UP * UP + FORE * FORE - D * D) / (2 * UP * FORE), -1, 1));
  e1.set(0, -(UP + FORE * Math.cos(bend)), FORE * Math.sin(bend)).normalize(); e2.crossVectors(X, e1);
  d.normalize(); w2.set(s * 0.45, -1, -0.35); w2.addScaledVector(d, -w2.dot(d)).normalize(); w3.crossVectors(d, w2);
  A.makeBasis(d, w2, w3); B.makeBasis(e1, e2, X).transpose(); arm.shoulder.quaternion.setFromRotationMatrix(A.multiply(B)); arm.elbow.rotation.set(-bend, 0, 0);
}

/** A simple revolver for his hand where yours can't be shown (PC, phone). */
const gunProp = () => propMesh([[[0.022, 0.035, 0.16], 0x555a52, 0, 0.012, 0.13], [[0.036, 0.04, 0.05], 0x43473f, 0, 0.005, 0.03], [[0.024, 0.09, 0.034], 0x4a2f1e, 0, -0.045, -0.012, 0.3], [[0.012, 0.018, 0.012], 0x555a52, 0, 0.034, -0.012]]);

export function makePlayer() {
  const h = makeHumanoid(OPERATOR), rng = makeRng(4131), life = faceLife(h, rng, { glances: 0.6 }), gun = gunProp(); let t = 0;
  gun.position.set(0, -0.32, 0.02); gun.rotation.x = Math.PI / 2; gun.visible = false; h.armL.elbow.add(gun); // (armL is on his right: see humanoid.js. The barrel goes on where the forearm points)
  const P = {
    h, object: h.root, gun, EYE,
    /** eye: world; yaw: his body; look, pitch: where the eyes go; hands: { L, R } wrists (world) or null, his left and right; own: true hides his own hand there (yours is in the picture);
     *  armed: holds the revolver up by himself; up: 0..1 the right hand raised, palm out. */
    pose({ eye, yaw, look = yaw, pitch = 0, hands = {}, armed = false, up = 0, dt = 0 }) {
      t += dt; const o = h.root, sy = Math.sin(yaw), cy = Math.cos(yaw), lean = clamp(pitch, -0.5, 0.9);
      idlePose(h, t); h.armL.shoulder.rotation.set(0.04, 0, -0.09); h.armR.shoulder.rotation.set(0.04, 0, 0.09); h.armL.elbow.rotation.set(-0.16, 0, 0); h.armR.elbow.rotation.set(-0.16, 0, 0);
      o.rotation.set(0, yaw, 0); o.position.set(eye.x - sy * 0.1, eye.y - EYE, eye.z - cy * 0.1); h.torso.rotation.x += lean * 0.12;
      h.head.rotation.set(lean * 0.8, clamp(angle(look - yaw), -1.2, 1.2), 0, 'YXZ');
      gun.visible = armed && !hands.R; if (gun.visible) { h.armL.shoulder.rotation.set(-0.95, 0, 0.12); h.armL.elbow.rotation.set(-0.75, 0, 0); }
      if (up > 0) { h.armL.shoulder.rotation.set(-0.5 * up, 0, -0.09 - 0.55 * up); h.armL.elbow.rotation.set(-0.16 - 2.1 * up, 0, 0); }
      o.updateMatrixWorld(true);
      for (const s of ['L', 'R']) { const at = hands[s], arm = s === 'L' ? h.armR : h.armL; arm.hand.visible = !(at && hands.own); if (at) reachArm(h, s === 'L' ? 'R' : 'L', at); }
      o.updateMatrixWorld(true);
    },
    live(dt) { life.update(dt); },
  };
  return P;
}
