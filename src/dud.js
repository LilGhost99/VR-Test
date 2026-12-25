// CLOSE does nothing, with the power on. Any floor from night 3, by chance, whoever is standing there: that it fails says nothing.
// They look at the button. They look at you. Then a person shrugs it off, and what is not a person stops pretending: phase 'turn' for those that can
// (inst.turns), the lights and the hall (shift.js) for the rest. It obeys again after a press or three, and always when there is no time left.
import * as THREE from 'three';
import { audio } from './audio.js';
import { tr, how } from './platform.js';

export const DUD = { chance: { 3: 0.35, 4: 0.35, 5: 0.42, 6: 0.42, 7: 0.42 }, need: [1, 3], hold: 1.05, look: 1.6, scene: 0.6, glass: 0.55, fake: 0.4 }; // fake: the lights fail on somebody harmless as well
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

export function createDud({ game, events, shift, camera, haptics, elev }) {
  let d = null, told = false; const eye = new THREE.Vector3(), q0 = new THREE.Quaternion(), qa = new THREE.Quaternion(), e = new THREE.Euler();
  const wait = (v) => (v.inst.waitTime ?? 2.5) + (v.flinchT || 0);
  const late = (v) => !!v && !v.entered && v.phase !== 'turn' && (v.phase === 'enter' || v.turned || (v.phase === 'wait' && v.phaseT > wait(v) - 0.6) || v.z > (v.sure ?? 9) - 1.4 || (v.run && (v.sure ?? -1.5) - v.z < v.run * 1.2));
  const api = {
    on: true, force: null, // force (tests, DEV): how many presses fail, on every floor
    get state() { return d; }, get failing() { return d && d.got && !d.ok ? d : null; },
    /** A floor with somebody on it: does the button work here? */
    roll(entry) { d = null; const v = game.visitor; if (!v || !entry || !api.on || game.farStart) return; const p = api.force != null || entry.dud ? 1 : DUD.chance[Math.min(7, game.night)] || 0; if (entry.event || entry.dark || entry.of || Math.random() >= p) return; d = { need: api.force ?? DUD.need[0] + Math.floor(Math.random() * (DUD.need[1] - DUD.need[0] + 1)), got: 0, t: 0, last: -9, first: 0, ok: false, v }; },
    /** true: pressed, and nothing happened. */
    press(hand) {
      if (!d || d.ok || game.state !== 'open' || game.leaverInDoorway() || events.active) return false; const v = d.v; if (v !== game.visitor || v.entered) return false;
      if (d.t - d.last > 0.15) { d.got++; d.last = d.t; } if (d.got === 1) d.first = d.t;
      if (late(v) || (d.got > d.need && d.t - d.first > DUD.hold)) { d.ok = true; if (d.got > 1) haptics.play('shutHard', hand); events.hush && events.hush(); return false; }
      audio.dryClick(); game.doorShake = 0.1;
      if (d.got === 1) { d.look = 0; d.q = null; v.holdT = Math.max(v.holdT || 0, 1.3); v.flinchT = (v.flinchT || 0) + 1.3; if (v.def.kind === 'monster' && v.inst.turns && !v.turned && !(v.inst.m > 0) && (v.phase === 'approach' || v.phase === 'wait')) { v.after = v.phase; game.callPhase(v, 'turn'); } else if (v.def.kind === 'monster' && !v.inst.mask && Math.random() < DUD.scene) d.scene = 0.85; else if (v.def.kind === 'human' && Math.random() < DUD.fake) d.fake = 1.2; }
      else { audio.buzz(); audio.heartbeat(0.8); if (!told && d.got === 2) { told = true; events.tip(how('KEEP PRESSING!', 'KEEP TAPPING!', '¡SÍGUELE PICANDO!'), 1.6); } }
      return true;
    },
    /** Before anything moves them: the look of last frame off again. */
    before() { if (d && d.h) { d.h.quaternion.copy(q0); d.h = null; } },
    update(dt) {
      if (d) { d.t += dt; const v = d.v; if (v !== game.visitor) { d = null; }
        else { if (d.fake > 0 && (d.fake -= dt) <= 0 && api.blink) { api.blink(0.45); game.fearPulse = 0.5; }
          if (d.scene > 0 && (d.scene -= dt) <= 0) { shift.play(v); v.rush = Math.max(v.rush || 1, 1.15); game.fearPulse = 0.8; audio.crack(v.inst.object.position); }
          if (d.look != null) { d.look += dt; const h = v.inst.h && v.inst.h.head, o = v.inst.object; if (h && v.phase !== 'rejected' && !v.entered && d.look < DUD.look && h.parent) { // the button, then you
            camera.getWorldPosition(eye); const u = d.look, k = smooth(0.05, 0.25, u) * (1 - smooth(DUD.look - 0.35, DUD.look, u)), b = smooth(0.62, 0.8, u), to = (x, z) => Math.atan2(x - o.position.x, z - o.position.z), yaw = to(0.95, -0.95) * (1 - b) * 1.15 + to(eye.x, eye.z) * b, pit = 0.3 * (1 - b); q0.copy(h.quaternion); qa.setFromEuler(e.set(pit, Math.max(-0.9, Math.min(0.9, yaw)), 0, 'YXZ')); h.quaternion.slerp(qa, k); d.h = h; h.updateMatrixWorld(true); } } } }
      // whoever stops pretending takes the hall along
      const v = game.visitor; if (v && !v.entered && v.inst.m > 0.05 && !v.shifted) { v.shifted = true; if (v.phase === 'rejected' ? Math.random() < DUD.glass : v.phase !== 'jumpscare') { shift.play(v); game.fearPulse = 0.9; haptics.play('jam'); } }
      shift.update(dt);
    },
    reset() { api.before(); d = null; shift.drop(); },
  };
  return api;
}
