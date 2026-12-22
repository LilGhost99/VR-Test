// Sounds of "do not look back" (ev/behind.js). Everything is placed in the room (HRTF), so an ear can tell where it stands.
import { audio } from './audio.js';
let live = [];
/** [node, now]; what is still sounding can be cut short with sfx.quiet(). */
const go = (gain, p, life = 4) => {
  if (!audio.ready) return null;
  const o = p ? audio.at(p, gain, life) : audio._plain(gain, life), t = audio.now;
  live = live.filter((q) => q.end > t); live.push({ o, end: t + life }); return [o, t];
};
export const sfx = {
  /** Everything it was doing stops dead. */
  quiet() { if (audio.ready) for (const q of live) if (q.end > audio.now) q.o.gain.setTargetAtTime(0, audio.now, 0.03); live = []; },
  /** Wet breath, in then out. k: how close (0 far .. 1 on your neck). */
  breath(p, k = 0.5) {
    const s = go(0.45 + 0.75 * k, p); if (!s) return; const [o, t] = s, d = 0.62 + Math.random() * 0.15;
    audio._noise(o, t, d, { type: 'bandpass', f: 1500, f2: 2300, q: 1.6, a: d * 0.7, vol: 0.22 });
    audio._noise(o, t + d + 0.12, 1.05, { type: 'bandpass', f: 950, f2: 430, q: 1.3, a: 0.16, vol: 0.6 });
    audio._noise(o, t + d + 0.14, 0.95, { type: 'lowpass', f: 300, a: 0.2, vol: 0.3 });
    const n = 4 + Math.round(k * 5); // spit, bubbling at the back of the throat
    for (let i = 0; i < n; i++) audio._tone(o, t + d + 0.2 + i * 0.085 + Math.random() * 0.03, 0.04, { f: 260 + Math.random() * 260, f2: 480 + Math.random() * 320, a: 0.004, vol: 0.07 + 0.08 * k });
  },
  /** A bare foot put down slowly on the steel plate: the heel, then the skin, then the plate gives. */
  step(p, k = 1) {
    const s = go(0.95 * k, p); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.16, { f: 190, vol: 0.9 }); audio._tone(o, t, 0.2, { f: 66, f2: 44, a: 0.006, vol: 0.4 });
    audio._noise(o, t + 0.09, 0.2, { type: 'bandpass', f: 700, f2: 340, q: 2, a: 0.03, vol: 0.4 });
    audio._tone(o, t + 0.24, 0.5, { type: 'triangle', f: 188, f2: 171, a: 0.12, vol: 0.05 });
  },
  /** A nail along the back wall, from a to b in dur seconds; it ticks over the seams. */
  drag(a, b, dur = 2.4) {
    if (!audio.ready) return; const n = 5; // (five short pieces, each a bit further along: the sound walks)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, s = go(0.8, { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u }, dur + 1); if (!s) return;
      const [o, t] = s, t0 = t + i * dur / n, d = dur / n * 1.35;
      audio._noise(o, t0, d, { type: 'bandpass', f: 2500 + Math.random() * 500, f2: 2100 + Math.random() * 700, q: 9, a: 0.09, vol: 0.55 });
      audio._tone(o, t0, d, { type: 'sawtooth', f: 1240 + Math.random() * 130, f2: 1130 + Math.random() * 160, a: 0.1, vol: 0.022 });
      if (i % 2) { audio._noise(o, t0 + d * 0.5, 0.05, { type: 'bandpass', f: 900, q: 3, a: 0.001, vol: 0.8 }); audio._tone(o, t0 + d * 0.5, 0.3, { type: 'triangle', f: 640, a: 0.002, vol: 0.05 }); }
    }
  },
  /** Words that are not words, right at the ear. */
  whisper(p, n = 5) {
    const s = go(1.15, p); if (!s) return; const [o, t] = s; let at = t;
    for (let i = 0; i < n; i++) {
      const d = 0.13 + Math.random() * 0.12, v = [[700, 1250], [420, 2050], [380, 900], [560, 1700]][Math.floor(Math.random() * 4)];
      if (Math.random() < 0.6) audio._noise(o, at, 0.09, { type: 'highpass', f: 5200, a: 0.03, vol: 0.2 }); // an s, a t
      for (const f of v) audio._noise(o, at + 0.05, d, { type: 'bandpass', f, f2: f * 0.9, q: 7, a: 0.04, vol: 0.6 });
      at += d + 0.05 + (Math.random() < 0.3 ? 0.16 : 0);
    }
  },
  /** Stiff wet cloth. */
  cloth(p) { const s = go(0.6, p); if (!s) return; const [o, t] = s; for (let i = 0; i < 4; i++) audio._noise(o, t + i * 0.13 + Math.random() * 0.05, 0.2, { type: 'bandpass', f: 1500 + Math.random() * 1700, f2: 900, q: 0.9, a: 0.06, vol: 0.32 }); },
  /** Knuckles, unfolding. */
  bones(p, n = 4) { const s = go(0.8, p); if (!s) return; const [o, t] = s; for (let i = 0; i < n; i++) { const at = t + i * 0.07 + Math.random() * 0.05; audio._noise(o, at, 0.03, { type: 'highpass', f: 1700, a: 0.001, vol: 0.7 }); audio._noise(o, at, 0.05, { type: 'bandpass', f: 520, q: 4, a: 0.001, vol: 0.6 }); } },
  /** You looked: the last warning. */
  hiss(p) {
    const s = go(1.5, p); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.85, { type: 'bandpass', f: 4300, f2: 2600, q: 0.9, a: 0.015, vol: 0.95 }); audio._noise(o, t, 0.7, { type: 'bandpass', f: 1100, f2: 700, q: 3, a: 0.03, vol: 0.5 });
    for (let i = 0; i < 8; i++) audio._noise(o, t + 0.1 + i * 0.07, 0.05, { type: 'bandpass', f: 420, q: 6, a: 0.004, vol: 0.6 });
  },
  /** The tube over your head going down to half its light. */
  brown() { const s = go(0.5); if (!s) return; const [o, t] = s; audio._tone(o, t, 1.4, { type: 'sawtooth', f: 118, f2: 74, a: 0.05, vol: 0.07 }); audio._tone(o, t, 1.4, { type: 'square', f: 59, f2: 37, a: 0.05, vol: 0.07 }); },
  /** It is on the roof, and then it is not: a slab dropped shut over your head. */
  roof(p) {
    const s = go(1.5, p); if (!s) return; const [o, t] = s;
    audio._noise(o, t, 0.4, { f: 170, vol: 1 }); audio._tone(o, t, 0.7, { f: 58, f2: 31, a: 0.004, vol: 0.7 }); audio._noise(o, t + 0.02, 0.5, { type: 'bandpass', f: 410, q: 9, a: 0.003, vol: 0.6 });
    audio._tone(o, t + 0.05, 0.9, { type: 'triangle', f: 143, f2: 128, a: 0.02, vol: 0.12 });
  },
};
