// Sounds of the events (events.js).
import { audio } from './audio.js';
const go = (gain, p) => (audio.ready ? [p ? audio.at(p, gain) : audio._plain(gain), audio.now] : null);
export const sfx = {
  jam(p) { // the doors bite on something and stop dead
    const s = go(1, p); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.3, { f: 260, vol: 1 }); audio._tone(o, t, 0.35, { type: 'square', f: 92, f2: 60, vol: 0.16 });
    for (let i = 0; i < 4; i++) audio._tone(o, t + 0.06 + i * 0.09, 0.12, { type: 'sawtooth', f: 610 - i * 70, f2: 480 - i * 60, vol: 0.07, a: 0.02 });
  },
  strain(p, k = 1) { // steel dragged along a dry rail
    const s = go(0.5 * k, p); if (!s) return; const [o, t] = s; const f = 300 + Math.random() * 260;
    audio._tone(o, t, 0.22, { type: 'sawtooth', f, f2: f * 0.8, vol: 0.1, a: 0.04 }); audio._noise(o, t, 0.2, { type: 'bandpass', f: 700, q: 2, a: 0.03, vol: 0.7 });
  },
  shut(p) { const s = go(1.1, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.25, { f: 340, vol: 1 }); audio._tone(o, t, 0.3, { type: 'triangle', f: 130, f2: 70, vol: 0.4 }); audio._noise(o, t, 0.03, { type: 'bandpass', f: 2300, q: 2, a: 0.001, vol: 0.8 }); },
  crunch(p) { const s = go(0.9, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 6; i++) audio._noise(o, t + i * 0.025 + Math.random() * 0.02, 0.04, { type: 'bandpass', f: 900 + Math.random() * 1400, q: 3, a: 0.001, vol: 0.9 }); },
};
Object.assign(sfx, {
  stop() { // the cabin stops between floors
    const s = go(1); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.5, { f: 180, vol: 1 }); audio._tone(o, t, 0.9, { type: 'sawtooth', f: 74, f2: 26, vol: 0.18, a: 0.02 });
    audio._tone(o, t + 0.05, 0.7, { type: 'sawtooth', f: 520, f2: 260, vol: 0.05, a: 0.05 });
  },
  go() { const s = go(0.8); if (!s) return; const [o, t] = s; audio._tone(o, t, 0.8, { type: 'sawtooth', f: 28, f2: 66, vol: 0.16, a: 0.1 }); audio._noise(o, t, 0.3, { f: 220, vol: 0.8 }); },
  ring(p) { // an old bell, two strokes
    const s = go(1.1, p); if (!s) return; const [o, t] = s;
    for (const t0 of [0, 0.55]) for (let i = 0; i < 9; i++) { audio._tone(o, t + t0 + i * 0.043, 0.09, { type: 'triangle', f: i % 2 ? 1290 : 1530, vol: 0.2, a: 0.002 }); audio._tone(o, t + t0 + i * 0.043, 0.05, { type: 'sine', f: 3700, vol: 0.05, a: 0.002 }); }
  },
  hook(p, up) { const s = go(0.9, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.05, { type: 'bandpass', f: up ? 1700 : 1100, q: 2, a: 0.001, vol: 1 }); audio._tone(o, t + 0.03, 0.25, { type: 'triangle', f: 1500, vol: 0.05, a: 0.002 }); },
  line(p, dur) { const s = go(0.35, p); if (!s) return; const [o, t] = s; audio._noise(o, t, dur, { type: 'bandpass', f: 1900, q: 0.8, a: 0.1, vol: 0.35 }); },
  /** A voice down a bad line: no words, only the shape of them. wrong: it is not a throat that makes this. */
  voice(p, syllables, wrong) {
    const s = go(1.3, p); if (!s) return; const [o, t] = s; let at = t; const base = wrong ? 88 : 128;
    for (let i = 0; i < syllables; i++) {
      const d = 0.09 + Math.random() * 0.08, f = base * (0.9 + Math.random() * 0.3), v = [[640, 1190], [440, 1900], [360, 820], [530, 1650]][Math.floor(Math.random() * 4)];
      for (const q of v) { audio._noise(o, at, d, { type: 'bandpass', f: q, q: 9, a: 0.02, vol: 0.55 }); audio._tone(o, at, d, { type: 'sawtooth', f, f2: f * (wrong ? 0.82 : 0.95), vol: 0.05, a: 0.02 }); }
      audio._tone(o, at, d, { type: 'square', f: f * 4, vol: 0.02, a: 0.02 }); at += d + (Math.random() < 0.22 ? 0.13 : 0.02);
    }
  },
  roofStep(p, k = 1) { const s = go(1.5 * k, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.22, { f: 210, vol: 1 }); audio._tone(o, t, 0.3, { type: 'sine', f: 68, f2: 40, vol: 0.5, a: 0.003 }); audio._noise(o, t + 0.03, 0.12, { type: 'bandpass', f: 540, q: 4, a: 0.002, vol: 0.5 }); },
  hatch(p, k = 1) { const s = go(1.2 * k, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.12, { type: 'bandpass', f: 760, q: 2, a: 0.001, vol: 1 }); audio._tone(o, t, 0.35, { type: 'triangle', f: 210, f2: 180, vol: 0.2, a: 0.002 }); audio._tone(o, t, 0.25, { type: 'square', f: 97, vol: 0.06, a: 0.002 }); },
  slide(p) { const s = go(0.8, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.5, { type: 'bandpass', f: 420, f2: 700, q: 3, a: 0.1, vol: 0.9 }); audio._tone(o, t, 0.45, { type: 'sawtooth', f: 330, f2: 410, vol: 0.05, a: 0.1 }); },
  chain(p) { const s = go(0.7, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 7; i++) audio._noise(o, t + i * 0.028 + Math.random() * 0.012, 0.03, { type: 'bandpass', f: 2600 + Math.random() * 1800, q: 5, a: 0.001, vol: 0.8 }); },
  rattle(p) { const s = go(1, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 9; i++) audio._noise(o, t + i * 0.075, 0.09, { type: 'bandpass', f: 340 + Math.random() * 120, q: 6, a: 0.005, vol: 1 }); }, // a throat, clicking
  blow(p) { const s = go(1.2, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.09, { type: 'highpass', f: 1800, a: 0.001, vol: 1 }); audio._tone(o, t, 0.18, { type: 'sawtooth', f: 900, f2: 90, vol: 0.2, a: 0.001 }); audio._noise(o, t + 0.08, 0.5, { type: 'highpass', f: 4200, a: 0.01, vol: 0.2 }); },
  /** A short: a crack, then the hiss of it. */
  zap(p) { const s = go(1.3, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.05, { type: 'highpass', f: 1200, a: 0.001, vol: 1 }); for (let i = 0; i < 6; i++) { audio._noise(o, t + 0.03 + i * 0.035 * (0.6 + Math.random()), 0.03, { type: 'bandpass', f: 2200 + Math.random() * 3600, q: 2, a: 0.001, vol: 0.9 }); audio._tone(o, t + i * 0.04, 0.05, { type: 'square', f: 120, vol: 0.12, a: 0.001 }); } },
  buzz(p, k = 1) { const s = go(0.5 * k, p); if (!s) return; const [o, t] = s; audio._tone(o, t, 0.12 + Math.random() * 0.12, { type: 'sawtooth', f: 120, vol: 0.12, a: 0.004 }); audio._noise(o, t, 0.1, { type: 'bandpass', f: 3600, q: 3, a: 0.002, vol: 0.6 }); },
  /** Some of the current is back: the motor hums, a little higher every time. */
  hum(p, n) { const s = go(0.8, p); if (!s) return; const [o, t] = s; audio._tone(o, t, 1.1, { type: 'sawtooth', f: 30 + n * 9, f2: 38 + n * 12, vol: 0.13, a: 0.12 }); },
  clip(p, on) { const s = go(1, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.03, { type: 'bandpass', f: on ? 1300 : 2100, q: 2, a: 0.001, vol: 1 }); if (on) audio._tone(o, t + 0.04, 0.5, { type: 'sawtooth', f: 60, f2: 100, vol: 0.12, a: 0.05 }); },
  glass(p) { const s = go(0.7, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 5; i++) audio._tone(o, t + 0.25 + i * 0.03 * Math.random(), 0.12, { f: 2600 + Math.random() * 2600, vol: 0.12, a: 0.001 }); },
});
