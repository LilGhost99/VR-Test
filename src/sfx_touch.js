// Sounds for touching, pushing and hitting people (touch.js). Procedural, positional; no-ops while audio is off.
import { audio } from './audio.js';

/** A short voice: buzzing throat through two vowel formants. contour: [[time, pitch], ...], vowel: [f1, f2] -> [f1, f2]. */
export function voice(p, { contour, v0, v1, gain = 0.8, rough = 0, breath = 0.12 }) {
  if (!audio.ready) return;
  const c = audio.ctx, t = audio.now, dur = contour[contour.length - 1][0], out = audio.at(p, gain, dur + 1);
  const o = c.createOscillator(); o.type = 'sawtooth';
  contour.forEach(([dt, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, t + dt) : o.frequency.setValueAtTime(f, t)));
  const nodes = [o], env = c.createGain();
  env.gain.setValueAtTime(0.0001, t); env.gain.exponentialRampToValueAtTime(1, t + 0.018);
  env.gain.setValueAtTime(1, t + dur * 0.45); env.gain.exponentialRampToValueAtTime(0.0001, t + dur); env.connect(out);
  if (rough) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 38; lg.gain.value = rough; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + dur + 0.05); nodes.push(l, lg); }
  for (let i = 0; i < 2; i++) {
    const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = i ? 7 : 4;
    f.frequency.setValueAtTime(v0[i], t); f.frequency.exponentialRampToValueAtTime(v1[i], t + dur * 0.8);
    g.gain.value = i ? 0.7 : 1.1; o.connect(f); f.connect(g); g.connect(env); nodes.push(f, g);
  }
  audio._noise(out, t, dur * 0.8, { type: 'bandpass', f: v0[1], q: 1.5, a: 0.02, vol: breath });
  o.start(t); o.stop(t + dur + 0.05);
  o.onended = () => { for (const n of nodes) n.disconnect(); env.disconnect(); };
}

export const sfx = {
  /** Fist on cloth: k 0..1. Same sound whoever (or whatever) you hit. */
  thud(p, k = 0.5) {
    if (!audio.ready) return; const t = audio.now, o = audio.at(p, 0.7 + k * 0.7, 2);
    audio._noise(o, t, 0.09 + k * 0.07, { f: 420 + k * 500, f2: 130, a: 0.002, vol: 1 });
    audio._tone(o, t, 0.13 + k * 0.08, { f: 125, f2: 48, a: 0.002, vol: 0.55 + k * 0.3 });
    audio._noise(o, t, 0.025, { type: 'highpass', f: 2400, a: 0.001, vol: 0.12 + k * 0.4 }); // the slap of it
  },
  /** A palm on a jacket. */
  pat(p) {
    if (!audio.ready) return; const o = audio.at(p, 0.55, 1);
    audio._noise(o, audio.now, 0.11, { type: 'bandpass', f: 520, f2: 260, q: 1, a: 0.008, vol: 0.7 });
  },
  /** "Ow!" pitch 1 = grown man, higher = smaller person. */
  yelp(p, pitch = 1, k = 0.5) {
    const f = 165 * pitch;
    voice(p, { contour: [[0, f * 1.05], [0.07, f * (1.5 + k * 0.5)], [0.3 + k * 0.12, f * 0.85]], v0: [820, 1250], v1: [420, 820], gain: 0.75 + k * 0.4 });
  },
  /** Air knocked out: "oof". */
  oof(p, pitch = 1, k = 0.5) {
    const f = 120 * pitch;
    voice(p, { contour: [[0, f * 1.25], [0.05, f * 1.3], [0.24, f * 0.75]], v0: [520, 900], v1: [330, 750], gain: 0.7 + k * 0.3, rough: 60, breath: 0.4 });
  },
  /** "Hey!" */
  hey(p, pitch = 1) {
    const f = 140 * pitch;
    voice(p, { contour: [[0, f], [0.08, f * 1.35], [0.34, f * 0.95]], v0: [480, 1500], v1: [330, 2150], gain: 0.75 });
  },
  /** Frightened little whimpers while cowering. */
  whimper(p, pitch = 1) {
    const f = 230 * pitch;
    voice(p, { contour: [[0, f], [0.06, f * 1.12], [0.22, f * 0.86]], v0: [380, 1100], v1: [320, 950], gain: 0.35, rough: 90 });
  },
  /** Something at the door that did not mind being touched. */
  wrong(p) {
    if (!audio.ready) return; const o = audio.at(p, 0.9, 3), t = audio.now;
    audio._tone(o, t, 1.5, { type: 'sawtooth', f: 58, f2: 41, a: 0.35, vol: 0.28 });
    audio._noise(o, t, 1.4, { type: 'bandpass', f: 420, f2: 900, q: 2.5, a: 0.6, vol: 0.5 });
  },
};
