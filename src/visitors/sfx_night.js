// Extra procedural sounds for the NIGHTMARE pack (open-face, butcher, neck-snap, rider).
// Added onto the shared Audio class so they share its context, noise buffer and panners.
import { Audio } from '../audio.js';

const A = Audio.prototype;
let _k = 0; // cheap deterministic variation (no Math.random in the visitor packs)
const vary = (a, b) => { _k = (_k * 9301 + 49297) % 233280; return a + (b - a) * (_k / 233280); };

/** Wet tearing: skin and gristle pulling apart (open-face splitting). */
A.nightTear = function (p, dur = 0.9) {
  if (!this.ready) return; const o = this._out(p, 1.2), t = this.now;
  this._noise(o, t, dur, { type: 'bandpass', f: 1400, f2: 380, q: 3, a: 0.03, vol: 0.9 });
  for (let i = 0; i < 6; i++) this._noise(o, t + i * dur / 7 + vary(0, 0.04), 0.06, { type: 'bandpass', f: vary(700, 2200), q: 5, a: 0.004, vol: 0.8 });
  this._tone(o, t, dur * 0.8, { type: 'sawtooth', f: 95, f2: 60, a: 0.05, vol: 0.12 });
};
/** Thick bubbling gurgle from a throat that isn't shaped right. */
A.nightGurgle = function (p, dur = 1.2) {
  if (!this.ready) return; const o = this._out(p, 1.0), t = this.now;
  const n = Math.round(dur * 11);
  for (let i = 0; i < n; i++) this._tone(o, t + i * dur / n, 0.07, { type: 'sine', f: vary(110, 260), f2: vary(60, 120), a: 0.005, vol: 0.22 });
  this._noise(o, t, dur, { type: 'lowpass', f: 420, a: 0.1, vol: 0.5 });
};
/** Low, chest-deep roar with a ragged top (butcher, open-face at the glass). */
A.nightRoar = function (p, dur = 1.4, pitch = 1) {
  if (!this.ready) return; const o = this._out(p, 1.6), t = this.now;
  this._tone(o, t, dur, { type: 'sawtooth', f: 62 * pitch, f2: 41 * pitch, a: 0.06, vol: 0.5 });
  this._tone(o, t, dur, { type: 'square', f: 93 * pitch, f2: 70 * pitch, a: 0.06, vol: 0.18, detune: 40 });
  this._noise(o, t, dur, { type: 'bandpass', f: 520 * pitch, f2: 260 * pitch, q: 1.2, a: 0.05, vol: 0.9 });
  this._noise(o, t, dur * 0.5, { type: 'bandpass', f: 2200, q: 2, a: 0.03, vol: 0.35 });
};
/** Heavy steel blade biting into the door: dull thunk + bright ring. */
A.nightChop = function (p) {
  if (!this.ready) return; const o = this._out(p, 1.7), t = this.now;
  this._noise(o, t, 0.25, { f: 300, vol: 1 });
  this._tone(o, t, 0.3, { type: 'square', f: 120, f2: 45, a: 0.002, vol: 0.35 });
  for (const [f, d] of [[1720, 0.7], [2630, 0.5], [3910, 0.35]]) this._noise(o, t + 0.002, d, { type: 'bandpass', f, q: 22, a: 0.002, vol: 0.9 });
};
/** Blade tip dragged on concrete / steel (a long, uneven scrape). */
A.nightDrag = function (p, dur = 0.7) {
  if (!this.ready) return; const o = this._out(p, 0.6), t = this.now;
  this._noise(o, t, dur, { type: 'bandpass', f: vary(2400, 3300), f2: vary(1500, 2000), q: 9, a: 0.04, vol: 0.55 });
  this._noise(o, t + dur * 0.3, dur * 0.4, { type: 'bandpass', f: 4200, q: 14, a: 0.02, vol: 0.25 });
};
/** A neck turning too far: a slow ratchet of small cracks, then one big one. */
A.nightRatchet = function (p, n = 7, gap = 0.07) {
  if (!this.ready) return; const o = this._out(p, 1.1), t = this.now;
  for (let i = 0; i < n; i++) this._noise(o, t + i * gap * vary(0.7, 1.3), 0.03, { type: 'highpass', f: vary(1300, 2600), a: 0.002, vol: 0.85 });
  this._noise(o, t + n * gap + 0.05, 0.08, { type: 'highpass', f: 900, a: 0.002, vol: 1 });
  this._tone(o, t + n * gap + 0.05, 0.12, { type: 'sine', f: 140, f2: 60, a: 0.002, vol: 0.4 });
};
/** Wet skin squeaking down glass. */
A.nightSqueak = function (p, dur = 0.5) {
  if (!this.ready) return; const o = this._out(p, 0.8), t = this.now;
  this._tone(o, t, dur, { type: 'triangle', f: vary(1500, 1900), f2: vary(900, 1200), a: 0.02, vol: 0.12 });
  this._noise(o, t, dur, { type: 'bandpass', f: 2800, f2: 1600, q: 10, a: 0.02, vol: 0.4 });
};
/** Upside-down, airless scream that rises and breaks. */
A.nightShriek = function (p, dur = 1.1) {
  if (!this.ready) return; const o = this._out(p, 1.4), t = this.now;
  for (let i = 0; i < 3; i++) this._tone(o, t, dur, { type: 'sawtooth', f: 310 + i * 47, f2: 1250 + i * 130, a: 0.04, vol: 0.14 });
  this._noise(o, t, dur, { type: 'bandpass', f: 1100, f2: 3600, q: 2.5, a: 0.04, vol: 0.9 });
};
/** Rapid dry clicking from a mouth full of teeth (the rider chattering). */
A.nightChitter = function (p, dur = 0.8) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  const n = Math.round(dur * 26);
  for (let i = 0; i < n; i++) this._noise(o, t + i * dur / n, 0.018, { type: 'bandpass', f: vary(2600, 4200), q: 6, a: 0.001, vol: 0.7 });
};
/** Fingernails tapping glass, many fingers at once. */
A.nightTaps = function (p, n = 8) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  for (let i = 0; i < n; i++) this._noise(o, t + i * vary(0.05, 0.09), 0.025, { type: 'bandpass', f: vary(3000, 4500), q: 8, a: 0.001, vol: 0.8 });
};
/** Deep inhale through something that isn't a mouth. */
A.nightInhale = function (p, dur = 1.0) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  this._noise(o, t, dur, { type: 'bandpass', f: 380, f2: 1500, q: 1.8, a: dur * 0.7, vol: 0.7 });
};
