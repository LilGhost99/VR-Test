// What you hear (and once in a while think you see) while the power is out. Nothing here is a clue: it comes on any dark floor,
// whoever is at the doors. Sounds are procedural and placed round the head: behind it, in the walls, down the hall, on the roof.
import * as THREE from 'three';
import { audio } from './audio.js';

export const DARK_SFX = { first: [0.5, 1.1], gap: [1.7, 3.6], eyes: 0.6 }; // s to the first one / between two; chance that a dark floor has eyes in it
const R = (a, b) => a + Math.random() * (b - a), P = (x, y, z) => new THREE.Vector3(x, y, z), at = (p, k, life = 5) => audio.at(p, k, life); // (loudness measured by tools/dark.py)
const step = (p, k) => { const o = at(p, k, 1.5), t = audio.now; audio._noise(o, t, 0.09, { f: R(260, 380), a: 0.002, vol: 1 }); audio._tone(o, t, 0.08, { f: 92, f2: 55, a: 0.002, vol: 0.5 }); };

/** name -> play(). far: only with the doors open (it comes from the hall). */
const S = {
  /** Bare feet, running from one end of the hall to the other. */
  run: { far: true, play() { const s = Math.random() < 0.5 ? 1 : -1; for (let i = 0; i < 13; i++) audio.later(() => step(P(0.8 * s, 0.1, -14 + i * 0.85), 1 + i * 0.12), i * 120 + R(0, 22)); } },
  /** Nails down the outside of the cabin wall. */
  nails() { const s = Math.random() < 0.5 ? 1 : -1, o = at(P(1.25 * s, 1.5, R(-0.5, 0.7)), 5.95), t = audio.now; for (let i = 0; i < 4; i++) { const u = t + i * 0.05; audio._noise(o, u, 1.25, { type: 'bandpass', f: 2300 + i * 420, f2: 1500 + i * 260, q: 9, a: 0.15, vol: 0.32 }); } for (let i = 0; i < 9; i++) audio._noise(o, t + 0.1 + i * 0.12 + R(0, 0.04), 0.02, { type: 'bandpass', f: R(2600, 3600), q: 6, a: 0.001, vol: 0.4 }); },
  /** Somebody breathes in, right behind you. */
  breath() { const o = at(P(R(-0.35, 0.35), 1.6, 0.85), 2.97), t = audio.now; audio._noise(o, t, 0.95, { type: 'bandpass', f: 620, f2: 1150, q: 1.8, a: 0.5, vol: 0.5 }); audio._noise(o, t + 1.15, 1.5, { type: 'bandpass', f: 900, f2: 380, q: 1.5, a: 0.25, vol: 0.55 }); },
  /** Words with no words in them, from one ear to the other. */
  whisper() { const s = Math.random() < 0.5 ? 1 : -1; for (let i = 0; i < 9; i++) audio.later(() => { const o = at(P(s * (0.8 - i * 0.18), 1.62, 0.55), 2.29, 1), t = audio.now; audio._noise(o, t, R(0.08, 0.17), { type: 'bandpass', f: R(1700, 3600), f2: R(1300, 2800), q: 3.2, a: 0.03, vol: 0.7 }); }, i * R(130, 175)); },
  /** The shaft: a long metal groan under the floor. */
  groan() { const o = at(P(R(-1, 1), -1.5, 0), 2.09, 6), t = audio.now, f = R(58, 82); audio._tone(o, t, 2.6, { type: 'sawtooth', f, f2: f * 0.72, a: 0.5, vol: 0.16 }); audio._tone(o, t + 0.2, 2.2, { type: 'sawtooth', f: f * 2.76, f2: f * 2.1, a: 0.6, vol: 0.06 }); audio._noise(o, t, 2.4, { type: 'bandpass', f: 240, f2: 130, q: 7, a: 0.6, vol: 0.6 }); },
  /** A child laughs, far away. */
  child: { far: true, play() { const z = R(-15, -11), o = at(P(R(-0.6, 0.6), 1, z), 8.55, 4), t = audio.now; for (let i = 0; i < 6; i++) { const f = 640 + 190 * Math.sin(i * 1.7) + R(-20, 20); audio._tone(o, t + i * 0.17, 0.13, { type: 'triangle', f, f2: f * 0.8, a: 0.02, vol: 0.34 }); audio._noise(o, t + i * 0.17, 0.07, { type: 'bandpass', f: 2100, q: 2, a: 0.01, vol: 0.12 }); } } },
  /** Something heavy is dragged over the tiles, stops, goes on. */
  drag: { far: true, play() { for (let i = 0; i < 3; i++) audio.later(() => { const o = at(P(-0.5, 0.05, -11 + i * 1.3), 9.00, 3), t = audio.now; audio._noise(o, t, 0.85, { type: 'bandpass', f: 340, f2: 240, q: 1.6, a: 0.12, vol: 0.9 }); audio._noise(o, t, 0.85, { type: 'bandpass', f: 1500, q: 6, a: 0.2, vol: 0.12 }); }, i * 1050); } },
  /** Three knocks from inside the wall. */
  knock() { audio.knock(P(R(-1, 1) < 0 ? -1.1 : 1.1, 1.2, R(0, 0.8)), 3); },
  /** Somebody hums, badly out of tune, and stops in the middle. */
  hum: { far: true, play() { const n = [0, 3, 7, 3, 5, 2, -1].slice(0, 4 + Math.floor(R(0, 3.9))), o = at(P(0.4, 1.4, -9), 3.90, 7), t = audio.now; n.forEach((k, i) => { const f = 233 * 2 ** (k / 12) * R(0.985, 1.012); audio._tone(o, t + i * 0.46, 0.44, { type: 'sine', f, f2: f * R(0.97, 1), a: 0.08, vol: 0.3 }); audio._tone(o, t + i * 0.46, 0.44, { type: 'triangle', f: f * 2.01, a: 0.1, vol: 0.05 }); }); } },
  /** Fingers on the roof. */
  roof() { for (let i = 0; i < 7; i++) audio.later(() => { const o = at(P(-0.5 + i * 0.16, 2.6, 0.3), 3.50, 1), t = audio.now; audio._noise(o, t, 0.04, { type: 'bandpass', f: 720, q: 4, a: 0.001, vol: 1 }); }, i * R(75, 100)); },
  /** A scream, storeys below. */
  scream() { const o = at(P(0, -9, -3), 11.96, 5), t = audio.now; audio._tone(o, t, 1.5, { type: 'sawtooth', f: 720, f2: 410, a: 0.08, vol: 0.12 }); audio._noise(o, t, 1.5, { type: 'bandpass', f: 1250, f2: 700, q: 4, a: 0.1, vol: 0.5 }); },
};

/** ctx: { scene, camera, flash }. */
export function createDark({ scene, camera, flash }) {
  // two eyes that catch no light: one draw call, only while they are open
  const g = new THREE.BufferGeometry(), e = 0.011, q = []; for (const s of [-1, 1]) for (const [x, y] of [[-1, -0.55], [1, -0.55], [1, 0.55], [-1, -0.55], [1, 0.55], [-1, 0.55]]) q.push(s * 0.034 + x * e, y * e, 0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const m = new THREE.MeshBasicMaterial({ color: 0xb9b48a, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const eyes = new THREE.Mesh(g, m); eyes.name = 'eyes in the dark'; eyes.visible = false; scene.add(eyes);
  let on = false, t = 0, next = 0, bag = [], last = null, eye = null; const v = new THREE.Vector3();
  const api = {
    eyes, log: [], get next() { return next; },
    reset() { on = false; eyes.visible = false; eye = null; bag = []; last = null; },
    /** dark: the power is out right now; open: the doors are open; busy: something louder is going on. z: where the visitor is (nothing looks through it). */
    update(dt, dark, open, busy, z) {
      if (!dark) { if (on) { on = false; eyes.visible = false; eye = null; } return; }
      if (!on) { on = true; t = 0; next = R(...DARK_SFX.first); eye = Math.random() < DARK_SFX.eyes ? { at: R(1.2, 3), t: 0, n: 0 } : null; }
      t += dt;
      if (!busy && t > next) {
        if (!bag.length) bag = Object.keys(S).filter((k) => k !== last).sort(() => Math.random() - 0.5);
        const i = bag.findIndex((k) => open || !S[k].far); next = t + R(...DARK_SFX.gap);
        if (i >= 0) { last = bag.splice(i, 1)[0]; api.log.push(last); if (api.log.length > 40) api.log.shift(); if (audio.ready) (S[last].play || S[last])(); } else bag = [];
      }
      // the eyes: far down the hall, they look, blink, and are gone when the light finds them
      if (!eye || !open) { eyes.visible = false; return; }
      if (t > eye.at) {
        if (!eye.t) eyes.position.set((Math.random() < 0.5 ? -1 : 1) * R(0.62, 0.88), R(0.7, 2.1), Math.min(-9, (z ?? -5) - R(4, 7)));
        eye.t += dt; const u = eye.t, blink = Math.abs((u % 2.3) - 1.6) < 0.07 ? 0.05 : 1; if (flash.on && flash.lit(eyes.position) > 0.12 && u < 3.4) eye.t = 3.4;
        const k = Math.min(1, u / 0.7) * Math.max(0, Math.min(1, (4 - eye.t) / 0.5)); eyes.visible = k > 0.01; m.opacity = 0.95 * k; camera.getWorldPosition(v); const far = Math.max(1, v.distanceTo(eyes.position) / 1.35); eyes.scale.set(far, far * blink, 1); eyes.lookAt(v); // (never smaller than a pixel or two on the headset)
        if (eye.t >= 4) { eyes.visible = false; if (eye.n++ < 1) { eye.t = 0; eye.at = t + R(2.5, 5); } else eye = null; }
      }
    },
  };
  return api;
}

export const DARK_NOISES = S;
