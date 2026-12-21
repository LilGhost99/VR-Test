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
