// Sounds of taking things from people (steal.js). Procedural; silent while audio is off.
import { audio } from './audio.js';
const go = (gain, p) => (audio.ready ? [p ? audio.at(p, gain) : audio._plain(gain), audio.now] : null);
const tick = (o, t, f, vol = 0.8, dur = 0.02, q = 2.5) => audio._noise(o, t, dur, { type: 'bandpass', f, q, a: 0.001, vol });

/** What a thing sounds like when it lands. */
const LAND = {
  cloth: (o, t, k) => audio._noise(o, t, 0.12, { f: 420, f2: 160, a: 0.004, vol: 0.8 * k }),
  plastic: (o, t, k) => { tick(o, t, 1500, 0.9 * k, 0.04); audio._tone(o, t, 0.08, { type: 'triangle', f: 430, f2: 300, a: 0.001, vol: 0.2 * k }); },
  small: (o, t, k) => { tick(o, t, 3100, 0.8 * k); tick(o, t + 0.035, 2500, 0.5 * k); },
  wood: (o, t, k) => { audio._tone(o, t, 0.14, { type: 'triangle', f: 620, f2: 560, a: 0.001, vol: 0.35 * k }); tick(o, t, 1100, 0.9 * k, 0.04); },
  glass: (o, t, k) => { audio._tone(o, t, 0.22, { type: 'sine', f: 1870, a: 0.001, vol: 0.2 * k }); audio._tone(o, t, 0.14, { type: 'sine', f: 2790, a: 0.001, vol: 0.12 * k }); tick(o, t, 2300, 0.6 * k); },
  bag: (o, t, k) => { audio._noise(o, t, 0.16, { f: 300, f2: 110, a: 0.003, vol: k }); audio._tone(o, t, 0.13, { f: 95, f2: 55, a: 0.002, vol: 0.35 * k }); for (let i = 0; i < 3; i++) tick(o, t + 0.03 + i * 0.03, 2200 + i * 500, 0.2 * k); },
};
export const sfx = {
  land(p, kind = 'cloth', k = 1) { const s = go(0.8, p); if (s) (LAND[kind] || LAND.cloth)(s[0], s[1], Math.min(1, k)); },
  /** Cloth and leather under strain. */
  tug(p) { const s = go(0.5, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.16, { type: 'bandpass', f: 640, f2: 980, q: 2, a: 0.05, vol: 0.8 }); audio._tone(o, t, 0.13, { type: 'sawtooth', f: 210, f2: 290, a: 0.04, vol: 0.03 }); },
  /** It comes off. */
  pop(p) { const s = go(0.9, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.1, { type: 'bandpass', f: 900, f2: 2100, q: 1.2, a: 0.006, vol: 1 }); audio._tone(o, t, 0.09, { type: 'triangle', f: 190, f2: 420, a: 0.003, vol: 0.3 }); },
  /** Through the air. */
  whoosh(p) { const s = go(0.45, p); if (!s) return; audio._noise(s[0], s[1], 0.26, { type: 'bandpass', f: 380, f2: 1200, q: 1.4, a: 0.09, vol: 0.8 }); },
  /** They have it back: a hand closes on it. */
  back(p) { const s = go(0.7, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.09, { type: 'bandpass', f: 760, f2: 420, q: 1, a: 0.004, vol: 1 }); audio._noise(o, t + 0.1, 0.12, { f: 500, a: 0.01, vol: 0.5 }); },
  /** A zip, and something that was inside. */
  zip(p) { const s = go(0.9, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 11; i++) tick(o, t + i * 0.02, 1700 + i * 170, 0.5, 0.014, 4); audio._tone(o, t + 0.3, 0.35, { type: 'triangle', f: 880, a: 0.004, vol: 0.12 }); audio._tone(o, t + 0.39, 0.5, { type: 'triangle', f: 1318, a: 0.004, vol: 0.1 }); },
  /** Something in there is alive. */
  heart(p, k = 1) { const s = go(1.1 * k, p); if (!s) return; const [o, t] = s; for (const [d, v] of [[0, 1], [0.21, 0.65]]) { audio._tone(o, t + d, 0.16, { f: 74, f2: 44, a: 0.008, vol: 0.8 * v }); audio._noise(o, t + d, 0.1, { type: 'bandpass', f: 340, f2: 180, q: 2, a: 0.01, vol: 0.4 * v }); } },
  /** Skin coming away. */
  peel(p) { const s = go(1, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 9; i++) audio._noise(o, t + i * 0.035 + Math.random() * 0.015, 0.05, { type: 'bandpass', f: 500 + Math.random() * 900, q: 5, a: 0.004, vol: 0.8 }); audio._tone(o, t, 0.9, { type: 'sawtooth', f: 62, f2: 44, a: 0.2, vol: 0.12 }); },
};
