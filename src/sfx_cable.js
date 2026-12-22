// Sounds of the snapped cable (ev/cable.js). Everything long is made of short overlapping pieces played on game time, so a
// pause silences it within half a second and nothing is ever left running.
import { audio } from './audio.js';
import { voice } from './sfx_touch.js';

const go = (gain, p, life) => (audio.ready ? [p ? audio.at(p, gain, life) : audio._plain(gain, life), audio.now] : null);
const R = Math.random;
export const sfx = {
  /** One strand of the cable lets go, up in the shaft: a plucked steel string, then the end of it whipping about. */
  ping(p, k = 1) {
    const s = go(1.1 * k, p); if (!s) return; const [o, t] = s, f = 940 + 260 * k;
    audio._noise(o, t, 0.03, { type: 'highpass', f: 3000, a: 0.001, vol: 1 });
    for (const [m, v, d] of [[1, 0.3, 1.5], [2.76, 0.16, 1.1], [5.4, 0.1, 0.7], [0.503, 0.18, 1.8]]) audio._tone(o, t, d, { type: 'triangle', f: f * m, f2: f * m * 0.93, a: 0.001, vol: v });
    for (let i = 0; i < 4; i++) audio._noise(o, t + 0.16 + i * 0.09 + R() * 0.03, 0.05, { type: 'bandpass', f: 2600 - i * 320, q: 5, a: 0.002, vol: 0.5 });
  },
  /** The whole cabin hangs from what is left. */
  groan(k = 1) {
    const s = go(0.8 * k); if (!s) return; const [o, t] = s;
    audio._tone(o, t, 1.3, { type: 'sawtooth', f: 96, f2: 61, a: 0.25, vol: 0.14 }); audio._tone(o, t + 0.1, 1.1, { type: 'sawtooth', f: 412, f2: 291, a: 0.3, vol: 0.05 });
    audio._noise(o, t, 1.2, { type: 'bandpass', f: 380, f2: 210, q: 7, a: 0.3, vol: 1 });
  },
  jerk() { const s = go(0.9); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.3, { f: 210, a: 0.002, vol: 1 }); audio._tone(o, t, 0.3, { f: 74, f2: 38, a: 0.002, vol: 0.6 }); },
  dust(p) { const s = go(0.4, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 7; i++) audio._noise(o, t + i * 0.06 + R() * 0.05, 0.04, { type: 'highpass', f: 2600 + R() * 2000, a: 0.001, vol: 0.4 }); },
  /** It goes. */
  snap(p) {
    const s = go(1.7, p, 4), q = go(1); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.09, { type: 'highpass', f: 1200, a: 0.0008, vol: 1 }); audio._noise(o, t, 0.5, { f: 1600, f2: 120, a: 0.001, vol: 1 });
    for (const [f, d] of [[620, 1.4], [1470, 1], [2610, 0.7]]) audio._tone(o, t, d, { type: 'sawtooth', f, f2: f * 0.55, a: 0.001, vol: 0.1 });
    for (let i = 0; i < 6; i++) audio._noise(o, t + 0.22 + i * 0.1 + R() * 0.04, 0.12, { type: 'bandpass', f: 3400 - i * 380, f2: 900, q: 3, a: 0.004, vol: 0.9 - i * 0.1 }); // the loose end lashing the roof
    audio._tone(q[0], t, 0.9, { f: 64, f2: 22, a: 0.003, vol: 1 });
  },
  /** The air in the shaft. v 0..1: how fast. Call every 0.28 s. */
  wind(v) {
    const s = go(0.35 + 0.55 * v); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.75, { type: 'bandpass', f: 260 + 520 * v + R() * 90, q: 1.1, a: 0.3, vol: 0.9 }); audio._noise(o, t, 0.7, { type: 'bandpass', f: 1500 + 1300 * v, q: 5 + R() * 4, a: 0.3, vol: 0.4 * v });
    audio._tone(o, t, 0.7, { type: 'triangle', f: (330 + 420 * v) * (0.97 + R() * 0.06), f2: (350 + 460 * v), a: 0.3, vol: 0.07 * v }); audio._noise(o, t, 0.5, { f: 90, a: 0.15, vol: 0.7 * v });
  },
  /** Guide shoes on dry rail. */
  shriek(p, v) {
    const s = go(0.75, p); if (!s) return; const [o, t] = s, f = 700 + 900 * v + R() * 500, d = 0.35 + R() * 0.4;
    for (const m of [1, 1.51, 2.03]) audio._tone(o, t, d, { type: 'sawtooth', f: f * m, f2: f * m * (0.86 + R() * 0.3), a: 0.05, vol: 0.055 });
    audio._noise(o, t, d, { type: 'bandpass', f: f * 1.8, q: 6, a: 0.04, vol: 0.7 });
  },
  storey(v) { const s = go(0.3 + 0.25 * v); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.2, { type: 'bandpass', f: 520, f2: 170, q: 1.3, a: 0.05, vol: 1 }); },
  ratchet(p, u) { const s = go(0.9, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.03, { type: 'bandpass', f: 1200 + 700 * u, q: 3, a: 0.001, vol: 1 }); audio._tone(o, t, 0.09, { type: 'square', f: 150 + 90 * u, vol: 0.09, a: 0.002 }); },
  take(p) { const s = go(0.8, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.05, { type: 'bandpass', f: 900, q: 2, a: 0.001, vol: 1 }); },
  /** The shoes bite, slip, and let go again. */
  slip(p) {
    const s = go(1.3, p); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.12, { type: 'highpass', f: 900, a: 0.001, vol: 1 });
    audio._noise(o, t + 0.05, 0.55, { type: 'bandpass', f: 2700, f2: 1500, q: 3, a: 0.02, vol: 1 }); audio._tone(o, t, 0.5, { type: 'sawtooth', f: 1180, f2: 640, a: 0.004, vol: 0.13 }); audio._tone(o, t + 0.42, 0.18, { type: 'square', f: 130, f2: 70, a: 0.002, vol: 0.2 });
  },
  /** Steel stopping steel. k 1 -> 0 as it slows. Call every 0.15 s. */
  grind(p, k) {
    const s = go(0.6 + 0.6 * k, p, 2); if (!s) return; const [o, t] = s, f = 240 + 900 * k;
    audio._noise(o, t, 0.32, { type: 'bandpass', f: f * 1.6, q: 2.5, a: 0.03, vol: 1 }); audio._noise(o, t, 0.3, { f: 170, a: 0.02, vol: 0.9 });
    for (const m of [1, 1.34, 2.11]) audio._tone(o, t, 0.3, { type: 'sawtooth', f: f * m * (0.97 + R() * 0.06), f2: f * m * 0.9, a: 0.03, vol: 0.06 });
  },
  stop() { const s = go(1.3); if (!s) return; const [o, t] = s; audio._noise(o, t, 0.6, { f: 190, a: 0.002, vol: 1 }); audio._tone(o, t, 0.6, { f: 58, f2: 27, a: 0.003, vol: 0.9 }); audio._noise(o, t + 0.05, 0.6, { type: 'bandpass', f: 640, q: 9, a: 0.003, vol: 0.5 }); },
  creak(p) { const s = go(0.5, p); if (!s) return; const [o, t] = s; const f = 210 + R() * 160; audio._tone(o, t, 0.6, { type: 'sawtooth', f, f2: f * 0.82, a: 0.15, vol: 0.06 }); audio._noise(o, t, 0.55, { type: 'bandpass', f: f * 2.2, q: 9, a: 0.15, vol: 0.7 }); },
  /** The bottom of the shaft. */
  crash() {
    const s = go(1.8, null, 5); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 1.5, { f: 2600, f2: 70, a: 0.0008, vol: 1 }); audio._noise(o, t, 0.35, { type: 'highpass', f: 900, a: 0.0008, vol: 0.9 }); audio._tone(o, t, 1.6, { f: 52, f2: 18, a: 0.002, vol: 1 });
    for (const [f, d] of [[173, 1.6], [391, 1.3], [842, 1], [1490, 0.8]]) audio._noise(o, t, d, { type: 'bandpass', f, q: 11, a: 0.002, vol: 1 });
    for (let i = 0; i < 9; i++) audio._noise(o, t + 0.12 + i * 0.07 + R() * 0.05, 0.1, { type: 'bandpass', f: 500 + R() * 2600, q: 4, a: 0.001, vol: 0.6 * (1 - i / 10) });
  },
  /** Somebody aboard. */
  scream(p, pitch) { const f = 250 * pitch, d = 0.8 + R() * 0.5; voice(p, { contour: [[0, f], [0.1, f * 1.9], [d * 0.6, f * 2.1], [d, f * 1.3]], v0: [860, 1450], v1: [720, 1250], gain: 1.25, rough: 110, breath: 0.35 }); },
};
