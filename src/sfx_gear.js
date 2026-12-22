// Sounds of the supply box and the revolver's mechanics (the shot itself, the dry click and the ricochet are in audio.js).
import { audio } from './audio.js';

const go = (gain, p) => (audio.ready ? [p ? audio.at(p, gain) : audio._plain(gain), audio.now] : null);
const tick = (o, t, f, vol = 0.8, dur = 0.02) => audio._noise(o, t, dur, { type: 'bandpass', f, q: 2.5, a: 0.001, vol });

export const sfx = {
  latch(p) { const s = go(1.2, p); if (!s) return; const [o, t] = s; tick(o, t, 2400, 1); tick(o, t + 0.05, 1300, 1, 0.04); },
  lid(p, up) { // dry hinge, then sheet metal
    const s = go(0.9, p); if (!s) return; const [o, t] = s;
    for (let i = 0; i < 5; i++) audio._tone(o, t + i * 0.045, 0.05, { type: 'sawtooth', f: (up ? 420 : 560) + i * (up ? 38 : -34), a: 0.01, vol: 0.05 });
    audio._noise(o, t + 0.26, 0.16, { type: 'bandpass', f: 520, q: 3, a: 0.002, vol: 1 }); audio._tone(o, t + 0.26, 0.2, { type: 'triangle', f: 230, f2: 190, a: 0.002, vol: 0.12 });
  },
  take(p) { const s = go(0.7, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.07, { type: 'bandpass', f: 900, a: 0.004, vol: 0.8 }); tick(o, t + 0.05, 2100, 0.5); },
  stow(p) { const s = go(0.8, p); if (!s) return; const [o, t] = s; tick(o, t, 1500, 0.8, 0.03); audio._noise(o, t + 0.02, 0.09, { f: 420, a: 0.002, vol: 0.9 }); },
  paper(p) { const s = go(0.6, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 4; i++) audio._noise(o, t + i * 0.05 + Math.random() * 0.02, 0.05, { type: 'highpass', f: 2600 + i * 300, a: 0.004, vol: 0.6 }); },
  cylOpen() { const s = go(0.55); if (!s) return; const [o, t] = s; tick(o, t, 3000, 1); tick(o, t + 0.06, 1500, 0.7, 0.03); for (let i = 0; i < 3; i++) tick(o, t + 0.09 + i * 0.035, 2600, 0.3, 0.012); },
  cylShut() { const s = go(0.7); if (!s) return; const [o, t] = s; tick(o, t + 0.09, 1700, 1, 0.035); tick(o, t + 0.1, 3400, 0.9); audio._tone(o, t + 0.09, 0.08, { type: 'triangle', f: 340, f2: 240, a: 0.001, vol: 0.12 }); },
  round() { const s = go(0.55); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.08, { type: 'bandpass', f: 1500, f2: 2500, q: 2, a: 0.02, vol: 0.4 }); tick(o, t + 0.09, 2700, 0.9); audio._tone(o, t + 0.09, 0.05, { type: 'triangle', f: 1900, vol: 0.05, a: 0.001 }); },
  brass(p, k = 1) { const s = go(0.35 * k, p); if (!s) return; const [o, t] = s; const f = 3600 + Math.random() * 1500; audio._tone(o, t, 0.13, { type: 'sine', f, a: 0.001, vol: 0.22 }); audio._tone(o, t, 0.07, { type: 'sine', f: f * 1.51, a: 0.001, vol: 0.1 }); },
  pat(p, glass) { // knuckles against the wall / the pane
    const s = go(glass ? 0.5 : 0.4, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.05, { f: glass ? 900 : 380, a: 0.002, vol: 0.9 }); audio._tone(o, t, 0.09, { type: 'triangle', f: glass ? 610 : 170, f2: glass ? 540 : 120, a: 0.002, vol: glass ? 0.12 : 0.2 }); },
  no() { const s = go(0.4); if (!s) return; const [o, t] = s; tick(o, t, 700, 0.8, 0.04); },
};
