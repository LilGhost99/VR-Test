// How you play: on your feet or in a chair, how tall you are in there, and where "straight ahead" is.
// In VR it all goes into the reference space, so head, controllers and tracked hands move together and nothing else has to know.
//   standing  your real height (+ lift)
//   seated    your head in the chair (seat) counts as somebody standing (+ lift): buttons, faces and the glass are where they belong
//   center    where you look now becomes the doors, where you are now becomes the middle of the cabin
// PC and phone have only the lift. Saved in settings.body { sit, seat, lift, done }.
import * as THREE from 'three';

export const EYES = 1.64, HAIR = 0.11, LIFT = 0.3; // eyes of somebody standing; from the eyes to the top of the head; how far it can be adjusted
const FLAT = 1.6, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createStance({ renderer, camera, settings, save, stand }) {
  const B = settings.body, xr = renderer.xr, at = { x: 0, z: 0, w: 0 }, p = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), e = new THREE.Euler();
  let base = null, off = 0, then = null, wait = 0, still = null;
  const vr = () => xr.isPresenting;
  const lift = () => { off = clamp(B.lift + (B.sit && B.seat ? Math.max(0, EYES - B.seat) : 0), -0.6, 1.2); return off; };
  /** The head as the headset gives it, before any of this. */
  const raw = () => { p.copy(camera.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP, at.w); p.x += at.x; p.z += at.z; p.y -= off; d.set(0, 0, -1).applyQuaternion(camera.quaternion); return { x: p.x, y: p.y, z: p.z, w: at.w + (d.x * d.x + d.z * d.z > 0.05 ? Math.atan2(-d.x, -d.z) : 0) }; };
  function apply() {
    lift(); if (!vr()) { camera.position.y = FLAT + clamp(B.lift, -LIFT, LIFT); return; }
    if (!base || typeof XRRigidTransform === 'undefined') return;
    q.setFromEuler(e.set(0, at.w, 0)); xr.setReferenceSpace(base.getOffsetReferenceSpace(new XRRigidTransform({ x: at.x, y: -off, z: at.z }, { x: 0, y: q.y, z: 0, w: q.w })));
  }
  const moved = (f) => { then = f || null; wait = 3; }; // (a new space counts from the next frames on)
  const reset = () => { Object.assign(at, { x: 0, z: 0, w: 0 }); apply(); if (B.sit) still = { t: 0, y: null }; }; // the headset's own "recenter": it has just done that part
  const api = {
    onMove: null, // the panel in front of you has to follow
    get vr() { return vr(); }, get sit() { return !!B.sit; }, get off() { return off; }, get at() { return at; },
    /** Metres from the floor to the top of your head, as the game sees you. */
    get tall() { return (vr() ? camera.position.y : FLAT + B.lift) + HAIR; },
    begin() { xr.setReferenceSpace(null); base = xr.getReferenceSpace(); Object.assign(at, { x: 0, z: 0, w: 0 }); if (base && base.addEventListener) base.addEventListener('reset', reset); apply(); if (B.sit) still = { t: 0, y: null }; },
    end() { if (base && base.removeEventListener) base.removeEventListener('reset', reset); base = null; then = still = null; off = 0; xr.setReferenceSpace(null); apply(); },
    /** true: in a chair, measured now. */
    set(sit) { const r = raw(); still = null; B.sit = sit; if (sit && vr()) B.seat = clamp(r.y, 0.6, EYES + 0.2); B.lift = 0; save(); apply(); moved(); },
    step(k) { B.lift = clamp(Math.round((B.lift + k * 0.03) * 100) / 100, -LIFT, LIFT); save(); apply(); moved(); },
    /** cabin: you are put in the middle of it, facing the doors. Elsewhere you stay where you are, only the head is straight. */
    center(cabin) { if (!vr()) return; const r = raw(), was = stand.where(); Object.assign(at, { x: r.x, z: r.z, w: r.w }); if (B.sit) B.seat = clamp(r.y, 0.6, EYES + 0.2); save(); apply(); moved(() => (cabin ? stand.at(0, 0.3, 0) : stand.at(was.x, was.z, was.w))); },
    update(dt) {
      if (wait > 0 && --wait === 0) { if (then) then(); then = null; if (api.onMove) api.onMove(); }
      if (still && vr()) { const y = raw().y; still.t += dt; if (still.y == null || Math.abs(y - still.y) > 0.02) { still.y = y; still.from = still.t; } // a session begins in the chair: as soon as the head has been quiet for a second, it is measured again
        if (still.t - still.from > 1 && y > 0.6) { if (Math.abs(y - B.seat) > 0.04 && y < EYES) { B.seat = y; save(); apply(); moved(); } still = null; } else if (still.t > 12) still = null; }
    },
  };
  apply(); return api;
}
