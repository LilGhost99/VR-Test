// Things that go wrong with the elevator: small jobs inside the cabin that break up the ride. Which kinds a night has comes
// from features.events (progress.js); plan() spreads them over the run (entry.event = at that stop or on the ride after it).
//
//   door   the doors jam half shut on a monster. Push the panels together with your hands (PC: hold SPACE, or hold the mouse
//          on the doors). Every blow from outside opens them a little; too slow and it gets in.
//
// A kind is an object in KINDS: { when: 'stop' | 'ride', ok(entry, i), begin(entry), update(dt) -> true when over, end() }.
// The debug page (tools) plays without events unless it asks: game.eventsOn = true (see tools/events.py).
import * as THREE from 'three';
import { mat, canvasTex, makeRng, PAL, css } from './psx.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { block, merge, toGeometry, regions } from './lowpoly.js';
import { audio } from './audio.js';
import { sfx } from './sfx_events.js';

export const KIND_NAMES = ['door'];
export const JAM = { at: 0.34, push: 0.5, hold: 0.06, back: 0.012, pc: 0.12, blow: 0.03, reach: 9, limit: 15 };

export function createEvents({ game, elev, hands, haptics, renderer, camera, scene }) {
  let cur = null, curK = null, curE = null; // what is going on right now
  const v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const vr = () => renderer.xr.isPresenting || events.fakeVR; // (fakeVR: tests)
  const panelTravel = elev.doorR.userData.openX - elev.doorR.userData.closedX;

  // ---- a small plate that says what to do ----
  const PW = 132, PH = 24, ptex = canvasTex(PW, PH, () => {});
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.2), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  plate.renderOrder = 1400; plate.visible = false; plate.userData.keep = true; scene.add(plate);
  function say(text, at, rotY = 0) {
    const g = ptex.image.getContext('2d'); g.clearRect(0, 0, PW, PH);
    const w = Math.min(PW, pixelTextWidth(text) + 14), x0 = Math.round((PW - w) / 2);
    g.fillStyle = 'rgba(11,12,8,0.86)'; g.fillRect(x0, 2, w, PH - 4); g.fillStyle = '#6a3c12'; g.fillRect(x0, 2, w, 1); g.fillRect(x0, PH - 3, w, 1);
    pixelText(g, text, PW / 2, 9, '#e8a23a', { align: 'center' }); ptex.needsUpdate = true;
    plate.position.copy(at); plate.rotation.set(0, rotY, 0); plate.visible = true;
  }
  const hush = () => { plate.visible = false; };

  // ================================================================ the doors jam
  // pale fingers hooked round the edge of the left panel: it is trying to get them open
  const fingers = (() => {
    const tex = canvasTex(8, 8, (g) => { g.fillStyle = '#9a9478'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#b8b296'; g.fillRect(0, 0, 8, 2); g.fillStyle = '#6e5a46'; g.fillRect(0, 5, 8, 1); g.fillStyle = '#3a1512'; g.fillRect(6, 0, 2, 8); });
    const g = new THREE.Group(), m = mat({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 4; i++) { // round the edge and onto the inside of the panel
      const a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, m), y = -i * 0.034, L = [0.05, 0.062, 0.058, 0.044][i];
      a.scale.set(0.02, 0.022, 0.075); a.position.set(0.012, y, 0); b.scale.set(L, 0.021, 0.018); b.position.set(-L / 2 + 0.02, y - 0.002, 0.034); b.rotation.z = 0.08 * (i - 1.5);
      g.add(a, b);
    }
    g.visible = false; return g;
  })();
  const door = {
    when: 'stop', jam: null,
    ok: (e, i) => i >= 3 && e.kind === 'monster',
    ready: () => game.state === 'closing' && game.doorT <= 0.42 && game.visitor && game.visitor.phase === 'rejected' && game.visitor.def.kind === 'monster',
    begin() {
      door.jam = JAM.at; door.t = 0; door.near = 0; door.hits = 0; door.squeal = 0; door.last = {}; door.warned = 0;
      elev.doorL.add(fingers); fingers.position.set((0.55 + 0.02) / 2, 1.32, 0); fingers.visible = false;
      sfx.jam(v.set(0, 1.4, -1)); haptics.play('jam'); game.doorShake = 0.3;
      say(vr() ? 'PUSH THE DOORS SHUT' : 'HOLD SPACE TO PUSH', v.set(0, 0.8, -0.93));
    },
    /** How hard the player pushes this frame, in door widths per second. */
    force(dt) {
      let f = 0; door.hand = null;
      if (vr()) for (const side of ['left', 'right']) {
        const p = hands.palm(side, v); if (!p) { door.last[side] = null; continue; }
        const L = elev.doorL, R = elev.doorR, half = 0.285;
        // the palm on a panel (or hooked round its edge): the panel follows it, never the other way
        const s = Math.abs(p.x - L.position.x) < half + 0.06 ? -1 : Math.abs(p.x - R.position.x) < half + 0.06 ? 1 : 0;
        const on = s && p.z < -0.86 && p.z > -1.3 && p.y > 0.3 && p.y < 2.1;
        if (!on) { door.last[side] = null; continue; }
        const was = door.last[side], inward = was != null ? (was - p.x) * s : 0; door.last[side] = p.x;
        f += JAM.hold + Math.max(0, Math.min(0.03, inward)) / panelTravel * JAM.push / dt; door.hand = door.hand ? 'both' : side;
      } else if (events.hold) f = JAM.pc;
      return Math.min(0.4, f);
    },
    update(dt) {
      const vis = game.visitor; door.t += dt;
      if (game.state !== 'closing' || !vis) return true;
      const f = door.force(dt); let j = door.jam - f * dt + (f > 0.02 ? 0 : JAM.back * dt);
      const h = vis.slam ? vis.slam.hits : 0; if (h > door.hits) { door.hits = h; j += JAM.blow; }
      door.jam = Math.max(0, Math.min(0.42, j));
      door.squeal -= dt; if (f > 0.04 && door.squeal <= 0) { door.squeal = 0.2 + Math.random() * 0.15; sfx.strain(v.set(0, 1.4, -1)); haptics.play('strain', door.hand || 'both'); }
      if (vis.contact || vis.touching) door.near += dt;
      fingers.visible = door.near > 0.8 && door.jam > 0.05; if (fingers.visible) fingers.position.y = 1.32 + Math.sin(door.t * 7) * 0.008;
      const left = Math.min(JAM.reach - door.near, JAM.limit - door.t);
      if (left < 4 && door.warned === 0) { door.warned = 1; game.flicker(0.35, 0.8); audio.heartbeat(0.7); }
      if (left < 2 && door.warned === 1) { door.warned = 2; game.flicker(0.35, 0.8); }
      if (left <= 0) { hush(); door.jam = null; fingers.visible = false; game.doorTarget = 1; game.jumpscare(); return true; }
      if (door.jam <= 0.012) {
        const bit = fingers.visible || door.near > 0.8; fingers.visible = false; sfx.shut(v.set(0, 1.3, -1)); haptics.play('shutHard'); game.doorShake = 0.35;
        if (bit) { sfx.crunch(v.set(0, 1.3, -1.05)); elev.addDecal('blood', -0.1, 1.3); }
        game.stateT = 1.4; // one more look at it through the glass, then down
        return true;
      }
      return false;
    },
    end() { door.jam = null; fingers.visible = false; fingers.removeFromParent(); },
  };

  const KINDS = { door };

  const events = {
    hold: false,                     // PC: SPACE or the mouse held on the doors
    get active() { return curK; }, KINDS,
    /** Spread tonight's kinds over the run. Own random stream: the visitors of a seed stay the same. */
    plan(schedule, features, seed, forced = null) {
      for (const e of schedule) e.event = null;
      const kinds = forced === 'none' ? [] : forced && forced !== 'normal' ? [forced] : (features.events || []).filter((k) => KINDS[k]);
      if (!kinds.length) return;
      const rng = makeRng((seed ^ 0x3e7a11) >>> 0); for (let i = 0; i < 5; i++) rng();
      if (forced && forced !== 'normal') { schedule.forEach((e, i) => { if (i < schedule.length - 1 || KINDS[forced].when === 'stop') if (KINDS[forced].ok(e, 99)) e.event = forced; }); return; }
      const n = Math.max(1, features.eventCount || 1), taken = [];
      const order = [kinds[kinds.length - 1], ...kinds.slice(0, -1).map((k) => [rng(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1])]; // tonight's new one always happens
      for (let q = 0; q < n; q++) {
        const k = order[q % order.length], K = KINDS[k];
        const c = schedule.map((e, i) => i).filter((i) => K.ok(schedule[i], i) && !schedule[i].event && (K.when === 'stop' || i < schedule.length - 1));
        const far = c.filter((i) => taken.every((t) => Math.abs(t - i) >= 3)), near = c.filter((i) => taken.every((t) => Math.abs(t - i) >= 2)), pool = far.length ? far : near.length ? near : c;
        if (!pool.length) continue;
        const i = pool[Math.floor(rng() * pool.length)]; schedule[i].event = k; taken.push(i);
      }
    },
    reset() { events.stop(); },
    stop() { if (cur) { const c = cur; cur = null; curK = null; c.end(); } hush(); },
    /** The doors can't get past this while they are jammed. */
    clampDoor(t) { return door.jam != null ? door.jam : t; },
    update(dt) {
      if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state)) { if (cur) events.stop(); return; }
      if (cur) { if (cur.update(dt)) events.stop(); return; }
      const e = game.entry; if (!e || !e.event || e.eventDone || !game.eventsOn) return;
      const K = KINDS[e.event];
      if (K && K.ready(e)) { e.eventDone = true; cur = K; curK = e.event; curE = e; K.begin(e); }
    },
  };
  return events;
}
