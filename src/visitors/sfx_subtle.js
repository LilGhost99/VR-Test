// Extra procedural sounds for the subtle impostors (monsters_subtle.js). Extends the shared Audio class.
import { Audio } from '../audio.js';

const A = Audio.prototype;

/** Wet flesh slapped on glass (palms, a forehead). */
A.subtleSlap = function (p, k = 1) {
  if (!this.ready) return; const o = this._out(p, 1.1 * k), t = this.now;
  this._noise(o, t, 0.09, { type: 'bandpass', f: 1400, f2: 500, q: 1.2, a: 0.002, vol: 1 });
  this._noise(o, t, 0.25, { type: 'lowpass', f: 380, a: 0.002, vol: 0.8 });
  this._tone(o, t, 0.12, { f: 120, f2: 60, a: 0.002, vol: 0.4 });
};
/** A skull knocking on glass: hard, short, hollow. */
A.subtleHeadbutt = function (p) {
  if (!this.ready) return; const o = this._out(p, 1.5), t = this.now;
  this._noise(o, t, 0.06, { type: 'bandpass', f: 2200, q: 3, a: 0.001, vol: 1 });
  this._tone(o, t, 0.3, { type: 'triangle', f: 210, f2: 140, a: 0.001, vol: 0.5 });
  this._noise(o, t, 0.4, { type: 'lowpass', f: 200, a: 0.002, vol: 0.9 });
};
/** Jaw dislocating: a run of wet pops and a low creak. */
A.subtleJaw = function (p) {
  if (!this.ready) return; const o = this._out(p, 1.2), t = this.now;
  for (let i = 0; i < 6; i++) this._noise(o, t + i * 0.07 + Math.random() * 0.03, 0.035, { type: 'bandpass', f: 900 + Math.random() * 1600, q: 4, a: 0.001, vol: 1 });
  this._tone(o, t, 0.6, { type: 'sawtooth', f: 48, f2: 31, a: 0.05, vol: 0.18 });
};
/** Two throats droning the same note, perfectly together (the twins). */
A.subtleUnison = function (p, dur = 2.2, f = 147) {
  if (!this.ready) return; const o = this._out(p, 0.8), t = this.now;
  this._tone(o, t, dur, { type: 'triangle', f, a: 0.35, vol: 0.16 });
  this._tone(o, t, dur, { type: 'triangle', f: f * 1.004, a: 0.35, vol: 0.16 });
  this._tone(o, t + dur * 0.55, dur * 0.45, { type: 'sawtooth', f: f / 2, f2: f / 2.2, a: 0.2, vol: 0.06 });
  this._noise(o, t, dur, { type: 'bandpass', f: f * 6, q: 5, a: 0.3, vol: 0.12 });
};
/** Air sliding past something big that makes no other sound (the floater gliding). */
A.subtleGlide = function (p, dur = 1.4) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  this._noise(o, t, dur, { type: 'bandpass', f: 300, f2: 1400, q: 0.8, a: dur * 0.6, vol: 0.7 });
};
/** Low voice-like moan that bends down (rope creak / something hanging). */
A.subtleCreak = function (p) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  this._tone(o, t, 0.9, { type: 'sawtooth', f: 95, f2: 70, a: 0.1, vol: 0.12 });
  this._noise(o, t, 0.9, { type: 'bandpass', f: 520, f2: 380, q: 9, a: 0.1, vol: 0.5 });
};
/** Fast clicking of a neck turning in steps. */
A.subtleTick = function (p, n = 3) {
  if (!this.ready) return; const o = this._out(p, 1), t = this.now;
  for (let i = 0; i < n; i++) this._noise(o, t + i * 0.09, 0.025, { type: 'highpass', f: 2400, a: 0.001, vol: 1 });
};
/** Jumpscare layer: a human scream that tears into a noise shriek. */
A.subtleScream = function (pitch = 1) {
  if (!this.ready) return; const o = this._plain(0.9), t = this.now;
  for (let i = 0; i < 3; i++) this._tone(o, t, 1.3, { type: 'sawtooth', f: (330 + i * 23) * pitch, f2: (760 + i * 41) * pitch, a: 0.03, vol: 0.12 });
  this._noise(o, t + 0.2, 1.2, { type: 'bandpass', f: 2400 * pitch, f2: 900, q: 2, a: 0.05, vol: 0.9 });
  this._noise(o, t, 0.3, { type: 'lowpass', f: 160, a: 0.002, vol: 1 });
};
/** Heavy bird-legged landing. */
A.subtleHop = function (p) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  this._noise(o, t, 0.16, { type: 'lowpass', f: 260, a: 0.002, vol: 1 });
  this._noise(o, t + 0.02, 0.04, { type: 'highpass', f: 1800, a: 0.001, vol: 0.5 });
};
