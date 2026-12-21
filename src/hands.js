// Player hands: a modeled PS2-style hand on each controller (fingers follow trigger / grip),
// or skinned joint boxes when Quest hand tracking is on. Exposes fingertip positions for poking buttons.
import * as THREE from 'three';
import { mat, canvasTex, makeRng, PAL, css } from './psx.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
/** Where the right hand sits (controller space) while it holds the pistol; tuned with tools/ragdoll.py. */
export const GRIP_HAND = new THREE.Vector3(0.012, -0.035, 0.085);
/** Where the pistol sits in the controller's target-ray space (barrel along the ray). */
export const GUN_OFFSET = new THREE.Vector3(0.0, -0.02, 0.02);
const SKIN = PAL.skin;

function skinTex() { // painted pixel blocks: lit top, shadowed knuckle creases
  return canvasTex(8, 8, (g) => {
    g.fillStyle = css(PAL.skin); g.fillRect(0, 0, 8, 8);
    g.fillStyle = css(PAL.skinLight); g.fillRect(0, 0, 8, 3);
    g.fillStyle = css(PAL.skinShadow); g.fillRect(0, 7, 8, 1); g.fillRect(2, 4, 1, 1); g.fillRect(5, 4, 1, 1);
  });
}
function sleeveTex() { // olive work-shirt cuff, ribbed
  return canvasTex(8, 8, (g) => {
    g.fillStyle = css(PAL.olive); g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#3a4836'; for (let y = 1; y < 8; y += 2) g.fillRect(0, y, 8, 1);
  });
}

let M = null;
function mats() {
  if (!M) M = { skin: mat({ map: skinTex() }), nail: mat({ color: PAL.skinLight }), sleeve: mat({ map: sleeveTex() }) };
  return M;
}
function box(m, w, h, d, x, y, z) { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b; }

/**
 * Hand in a "handshake" frame: palm vertical (Y-Z plane), fingers pointing -Z, back of the hand toward
 * +X for the right hand (mirrored for the left). Fingers curl around Y toward the palm.
 */
function buildHand(side) {
  const m = mats();
  const s = side === 'left' ? -1 : 1;
  const root = new THREE.Group();
  const hand = new THREE.Group(); root.add(hand);
  // palm
  hand.add(box(m.skin, 0.028, 0.085, 0.09, 0.012 * s, 0, 0.0));
  hand.add(box(m.skin, 0.024, 0.07, 0.03, 0.01 * s, -0.004, 0.055)); // heel of the hand
  // cuff / sleeve
  hand.add(box(m.skin, 0.024, 0.05, 0.04, 0.01 * s, -0.006, 0.085)); // wrist
  const cuff = box(m.sleeve, 0.048, 0.06, 0.14, 0.01 * s, -0.008, 0.17); hand.add(cuff);
  const fingers = [];
  const ys = [0.031, 0.011, -0.009, -0.029], lens = [0.045, 0.05, 0.047, 0.037];
  for (let i = 0; i < 4; i++) {
    const knuckle = new THREE.Group(); knuckle.position.set(0.012 * s, ys[i], -0.045); hand.add(knuckle);
    const L = lens[i];
    knuckle.add(box(m.skin, 0.019, 0.018, L * 0.55, 0, 0, -L * 0.275));
    const mid = new THREE.Group(); mid.position.z = -L * 0.55; knuckle.add(mid);
    mid.add(box(m.skin, 0.017, 0.016, L * 0.5, 0, 0, -L * 0.25));
    mid.add(box(m.nail, 0.004, 0.012, 0.01, 0.008 * s, 0, -L * 0.42));
    const tip = new THREE.Object3D(); tip.position.z = -L * 0.5; mid.add(tip);
    fingers.push({ knuckle, mid, tip });
  }
  const thumbBase = new THREE.Group(); thumbBase.position.set(-0.006 * s, 0.035, -0.005); hand.add(thumbBase);
  thumbBase.rotation.set(0.35, 0.35 * s, 0);
  thumbBase.add(box(m.skin, 0.022, 0.02, 0.04, 0, 0, -0.02));
  const thumbTip = new THREE.Group(); thumbTip.position.z = -0.04; thumbBase.add(thumbTip);
  thumbTip.add(box(m.skin, 0.019, 0.018, 0.03, 0, 0, -0.015));

  // WebXR grip space: -Z runs along the held handle toward the thumb, +X is the back of the right hand,
  // +Y points toward the forearm. In the handshake frame the handle runs along +Y (thumb on top) and the
  // forearm along +Z, so rotate -90 deg about X. Origin = centre of the curled fingers (where the handle is).
  // Attached to the TARGET-RAY space instead of the grip: its -Z is exactly where the user points and +Y is
  // up, so a handshake hand (index along -Z, thumb up, back of the right hand to the right) can't come out
  // flipped. Offset so the wrist sits behind / below the ray origin, roughly where the real hand is.
  root.rotation.x = 0.35; // wrist dips a little below the pointing line
  hand.position.set(0.012 * s, -0.035, 0.085);
  const restHandPos = hand.position.clone();

  return {
    root, fingers, thumbBase, indexTip: fingers[0].tip,
    /** Holding something (the pistol): hand aligned with the ray, fist round the grip, index on the trigger. */
    pose(trigger, squeeze, thumbDown, holding = false, point = false) {
      if (holding) {
        root.rotation.x = 0;
        hand.position.set(GRIP_HAND.x * s, GRIP_HAND.y, GRIP_HAND.z);
        const c2 = (f, k1, k2) => { f.knuckle.rotation.y = s * k1; f.mid.rotation.y = s * k2; };
        if (point) c2(fingers[0], 0.12 + trigger * 0.5, 0.1 + trigger * 0.6); // flashlight: index stays out, to press CLOSE
        else c2(fingers[0], 0.55 + trigger * 0.45, 0.9 + trigger * 0.4); // index curled onto the trigger
        for (let i = 1; i < 4; i++) c2(fingers[i], 1.35, 1.5);      // wrapped round the grip
        thumbBase.rotation.set(0.1, 0.75 * s, 0);                    // along the far side of the frame
        return;
      }
      root.rotation.x = 0.35; hand.position.copy(restHandPos);
      // curl = rotation toward the palm (around Y); index follows trigger, rest follow grip
      // positive rotation about Y swings -Z toward -X: the palm side of a right hand (mirrored for left)
      const c = (f, k) => {
        f.knuckle.rotation.y = s * k * 1.3;
        f.mid.rotation.y = s * k * 1.45;
      };
      c(fingers[0], 0.15 + trigger * 0.8);
      for (let i = 1; i < 4; i++) c(fingers[i], 0.35 + squeeze * 0.65);
      thumbBase.rotation.y = 0.35 * s + (thumbDown ? 0.45 * s : 0);
      thumbBase.rotation.x = thumbDown ? 0.15 : 0.35;
    },
  };
}

const JOINTS = [
  'wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip',
];

export function createHands(renderer, parent) {
  const slots = [];
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getController(i); // target-ray space (see buildHand)
    parent.add(grip);
    const xrHand = renderer.xr.getHand(i);
    parent.add(xrHand);
    const slot = { grip, xrHand, model: null, source: null, tracked: false, jointMeshes: null };
    grip.addEventListener('connected', (e) => {
      slot.source = e.data;
      slot.tracked = !!e.data.hand;
      if (slot.model) slot.model.root.removeFromParent();
      slot.model = buildHand(e.data.handedness === 'left' ? 'left' : 'right');
      grip.add(slot.model.root);
      slot.model.root.visible = !slot.tracked;
    });
    grip.addEventListener('disconnected', () => { slot.source = null; if (slot.model) slot.model.root.visible = false; });
    xrHand.addEventListener('connected', (e) => { slot.tracked = !!e.data.hand; });
    slots.push(slot);
  }

  const tipPos = [new THREE.Vector3(), new THREE.Vector3()];
  // what each hand's controller carries: { side, obj, pos, tracked } — the pistol (right), the flashlight (left)
  const held = { left: null, right: null };
  return {
    slots,
    /** Put obj (e.g. the pistol) in the 'right' / 'left' controller hand; null to take it away. */
    /** opts.pos: where it sits in the target-ray space; opts.tracked: a bare tracked hand carries it too. */
    setHeld(side, obj, opts = {}) {
      const h = held[side];
      if (h && h.obj !== obj) h.obj.removeFromParent();
      held[side] = obj ? { side, obj, pos: opts.pos || GUN_OFFSET, tracked: !!opts.tracked } : null;
    },
    /** The held object is attached and visible (in this hand) right now. */
    holding(side) { const h = held[side]; return !!(h && h.obj.parent && h.obj.visible && h.slot && !h.slot.tracked); },
    /** World positions of the index fingertips (null entries when that hand is absent). */
    tips: [null, null],
    update() {
      const m = mats();
      slots.forEach((slot, i) => {
        this.tips[i] = null;
        if (!slot.source) return;
        const mine = held[slot.source.handedness];
        const carry = () => {
          if (mine.obj.parent !== slot.grip) { slot.grip.add(mine.obj); mine.obj.position.copy(mine.pos); mine.obj.rotation.set(0, 0, 0); }
          mine.slot = slot;
        };
        if (slot.tracked) {
          if (mine && mine.tracked) carry();
          else if (mine && mine.slot === slot) { mine.obj.removeFromParent(); mine.slot = null; } // no pistol on bare tracked hands
          // hand tracking: one skin box per joint (lazy, joints appear after the first frames)
          if (slot.model) slot.model.root.visible = false;
          const joints = slot.xrHand.joints || {};
          if (!slot.jointMeshes && joints['index-finger-tip']) {
            slot.jointMeshes = {};
            for (const name of JOINTS) {
              const j = joints[name]; if (!j) continue;
              const isTip = name.endsWith('tip');
              const mesh = new THREE.Mesh(BOX, isTip ? m.nail : name === 'wrist' ? m.sleeve : m.skin);
              j.add(mesh); slot.jointMeshes[name] = mesh;
            }
          }
          if (slot.jointMeshes) {
            for (const name in slot.jointMeshes) {
              const j = joints[name], mesh = slot.jointMeshes[name];
              const r = (j && j.jointRadius) || 0.008;
              const len = name.includes('metacarpal') ? r * 4 : r * 2.6;
              mesh.scale.set(r * 2, r * 2, name === 'wrist' ? r * 3 : len);
              mesh.position.z = name === 'wrist' ? 0.02 : r * 0.6;
            }
            const tip = joints['index-finger-tip'];
            if (tip && tip.visible !== false) { tip.getWorldPosition(tipPos[i]); this.tips[i] = tipPos[i]; }
          }
        } else if (slot.model) {
          slot.model.root.visible = true;
          if (slot.jointMeshes) for (const n in slot.jointMeshes) slot.jointMeshes[n].visible = false;
          const gp = slot.source.gamepad;
          const b = gp ? gp.buttons : [];
          const trig = b[0] ? b[0].value : 0, sq = b[1] ? b[1].value : 0;
          const thumbDown = !!(b[3] && b[3].touched) || !!(b[4] && b[4].touched) || !!(b[5] && b[5].touched);
          if (mine) carry();
          slot.model.pose(trig, sq, thumbDown, !!mine && mine.obj.visible, slot.source.handedness === 'left');
          slot.model.indexTip.getWorldPosition(tipPos[i]); this.tips[i] = tipPos[i];
        }
      });
    },
    /** For previews/tests outside VR. */
    _build: buildHand,
  };
}
