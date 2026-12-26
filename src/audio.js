// Procedural Web Audio: no sound files needed. Positional sounds use world coordinates.
export class Audio {
  constructor() { this.ctx = null; this.ready = false; this._later = []; }

  /** Run fn after ms of GAME time (frozen while paused, dropped on restart). Use instead of setTimeout. */
  later(fn, ms) { this._later.push({ t: ms / 1000, fn }); }
  tickLater(dt) {
    if (!this._later.length) return;
    const due = [];
    this._later = this._later.filter((e) => ((e.t -= dt) > 0 ? true : (due.push(e.fn), false)));
    for (const fn of due) { try { fn(); } catch (e) { /* a visitor may be gone */ } }
  }
  cancelLater() { this._later.length = 0; }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.noiseBuf = this._makeNoise(2);
    this.ready = true;
    this._startHum();
    this._startDrone();
    this._startPresence();
  }

  _makeNoise(sec) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * sec, this.ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  /** Update listener from a THREE camera (world). */
  updateListener(cam) {
    if (!this.ready) return;
    const l = this.ctx.listener, e = cam.matrixWorld.elements;
    const px = e[12], py = e[13], pz = e[14];
    const fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
    if (l.positionX) {
      const t = this.now;
      l.positionX.setTargetAtTime(px, t, 0.02); l.positionY.setTargetAtTime(py, t, 0.02); l.positionZ.setTargetAtTime(pz, t, 0.02);
      l.forwardX.setTargetAtTime(fx, t, 0.02); l.forwardY.setTargetAtTime(fy, t, 0.02); l.forwardZ.setTargetAtTime(fz, t, 0.02);
      l.upX.setTargetAtTime(ux, t, 0.02); l.upY.setTargetAtTime(uy, t, 0.02); l.upZ.setTargetAtTime(uz, t, 0.02);
    } else {
      l.setPosition(px, py, pz); l.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  }

  /** Returns an input node positioned at p ({x,y,z}); null if audio off. Use for custom sounds. */
  at(p, gain = 1, life = 6) {
    if (!this.ready) return null;
    const pan = this.ctx.createPanner();
    pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 1; pan.rolloffFactor = 1.2;
    if (pan.positionX) { pan.positionX.value = p.x; pan.positionY.value = p.y; pan.positionZ.value = p.z; }
    else pan.setPosition(p.x, p.y, p.z);
    const g = this.ctx.createGain(); g.gain.value = gain;
    g.connect(pan); pan.connect(this.master);
    // one-shot positional emitters: tear the panner down once its sounds are over (HRTF panners are costly)
    setTimeout(() => { try { g.disconnect(); pan.disconnect(); } catch (e) { /* already gone */ } }, life * 1000);
    return g;
  }
  _out(p, gain) { return p ? this.at(p, gain) : this._plain(gain); }
  _plain(gain = 1, life = 4) {
    const g = this.ctx.createGain(); g.gain.value = gain; g.connect(this.master);
    setTimeout(() => { try { g.disconnect(); } catch (e) { /* gone */ } }, life * 1000);
    return g;
  }

  _noise(out, t, dur, { type = 'lowpass', f = 800, f2 = null, q = 1, a = 0.005, vol = 1 } = {}) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.onended = () => { s.disconnect(); fl.disconnect(); g.disconnect(); };
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone(out, t, dur, { type = 'sine', f = 440, f2 = null, a = 0.01, vol = 0.3, detune = 0 } = {}) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  // ---------- ambience ----------
  _startHum() {
    const c = this.ctx;
    this.humGain = c.createGain(); this.humGain.gain.value = 0.05; this.humGain.connect(this.master);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 140;
    o.connect(f); f.connect(this.humGain); o.start();
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 220;
    const ng = c.createGain(); ng.gain.value = 0.5;
    n.connect(nf); nf.connect(ng); ng.connect(this.humGain); n.start();
  }
  setMoving(on) {
    if (!this.ready) return;
    this.humGain.gain.setTargetAtTime(on ? 0.22 : 0.05, this.now, 0.4);
  }
  _startDrone() {
    const c = this.ctx;
    this.droneGain = c.createGain(); this.droneGain.gain.value = 0; this.droneGain.connect(this.master);
    [55, 58.3, 82.4, 116.5].forEach((fq, i) => {
      const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sawtooth'; o.frequency.value = fq;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.1 + i * 0.07;
      const lg = c.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune); lfo.start();
      const g = c.createGain(); g.gain.value = 0.25;
      o.connect(f); f.connect(g); g.connect(this.droneGain); o.start();
    });
  }
  /** 0..1 dread level. */
  setDread(v) {
    if (!this.ready) return;
    this.droneGain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.18, this.now, 0.6);
  }

  /** "Something is right outside": a low beating throb + a dry airy hiss on top of the drone. 0..1. */
  _startPresence() {
    const c = this.ctx;
    this.presGain = c.createGain(); this.presGain.gain.value = 0; this.presGain.connect(this.master);
    const trem = c.createGain(); trem.gain.value = 0.5; trem.connect(this.presGain);
    const lfo = c.createOscillator(); lfo.frequency.value = 1.35; // slow pulse, a bit under a resting heartbeat
    const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(trem.gain); lfo.start();
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 38; o.connect(trem); o.start();
    const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 41.5;
    const g2 = c.createGain(); g2.gain.value = 0.35; o2.connect(g2); g2.connect(trem); o2.start();
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1700; nf.Q.value = 0.7;
    const ng = c.createGain(); ng.gain.value = 0.05; n.connect(nf); nf.connect(ng); ng.connect(this.presGain); n.start();
  }
  setPresence(v) {
    if (!this.ready) return;
    this.presGain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.55, this.now, v > (this._pres || 0) ? 0.25 : 1.2);
    this._pres = v;
  }
  /** Two close thuds; volume 0..1. */
  heartbeat(vol = 0.6) {
    if (!this.ready) return; const o = this._plain(vol), t = this.now;
    this._tone(o, t, 0.16, { f: 62, f2: 40, a: 0.008, vol: 0.9 });
    this._tone(o, t + 0.24, 0.14, { f: 55, f2: 36, a: 0.008, vol: 0.6 });
  }

  // ---------- one shots ----------
  ding() {
    if (!this.ready) return; const t = this.now, o = this._plain(0.5);
    this._tone(o, t, 1.6, { f: 1318, vol: 0.25 }); this._tone(o, t + 0.35, 2.0, { f: 1046, vol: 0.25 });
  }
  door(dur = 1.2) {
    if (!this.ready) return; const t = this.now, o = this._plain(0.6);
    this._noise(o, t, dur, { type: 'bandpass', f: 300, f2: 180, q: 3, a: 0.1, vol: 0.5 });
    this._tone(o, t, dur, { type: 'square', f: 70, f2: 60, vol: 0.05, a: 0.1 });
    this._noise(o, t + dur - 0.05, 0.25, { f: 200, vol: 0.9 }); // clunk
  }
  click() { if (!this.ready) return; const o = this._plain(0.4); this._noise(o, this.now, 0.05, { type: 'highpass', f: 2000, vol: 0.8 }); }
  buzz() { if (!this.ready) return; const o = this._plain(0.25); this._tone(o, this.now, 0.25, { type: 'square', f: 110, vol: 0.2 }); }
  /** A storey goes by without stopping. */
  passFloor() { if (!this.ready) return; const o = this._plain(0.35), t = this.now; this._noise(o, t, 0.5, { type: 'bandpass', f: 240, f2: 110, q: 1.5, a: 0.18, vol: 0.9 }); this._tone(o, t, 0.12, { type: 'square', f: 880, vol: 0.05 }); }
  thunk() { if (!this.ready) return; const o = this._plain(0.8); this._noise(o, this.now, 0.4, { f: 120, vol: 1 }); this._tone(o, this.now, 0.4, { f: 60, f2: 35, vol: 0.4 }); }
  step(p, heavy = 0.5) {
    if (!this.ready) return; const o = this._out(p, 0.5 + heavy * 0.6);
    this._noise(o, this.now, 0.12 + heavy * 0.1, { f: 300 + (1 - heavy) * 600, vol: 0.8 });
  }
  wetStep(p) { if (!this.ready) return; const o = this._out(p, 0.6); this._noise(o, this.now, 0.18, { type: 'bandpass', f: 900, f2: 300, q: 2, vol: 0.8 }); }
  knock(p, n = 3) {
    if (!this.ready) return; const o = this._out(p, 1.2);
    for (let i = 0; i < n; i++) this._noise(o, this.now + i * 0.22, 0.12, { f: 400, vol: 1 });
  }
  bang(p) {
    if (!this.ready) return; const o = this._out(p, 1.6);
    this._noise(o, this.now, 0.5, { f: 250, vol: 1 }); this._tone(o, this.now, 0.5, { type: 'square', f: 90, f2: 40, vol: 0.3 });
  }
  whisper(p, dur = 1.5) {
    if (!this.ready) return; const o = this._out(p, 0.9); const t = this.now;
    for (let i = 0; i < 5; i++) this._noise(o, t + i * dur / 5, dur / 4, { type: 'bandpass', f: 2500 + Math.random() * 2500, q: 6, a: 0.05, vol: 0.5 });
  }
  breath(p) { if (!this.ready) return; const o = this._out(p, 0.8); this._noise(o, this.now, 1.1, { type: 'bandpass', f: 600, f2: 1200, q: 1.5, a: 0.5, vol: 0.6 }); }
  giggle(p) {
    if (!this.ready) return; const o = this._out(p, 0.7);
    for (let i = 0; i < 6; i++) this._tone(o, this.now + i * 0.11, 0.09, { type: 'triangle', f: 900 - i * 40, f2: 700 - i * 40, vol: 0.2 });
  }
  growl(p, dur = 1.4) {
    if (!this.ready) return; const o = this._out(p, 1.2); const t = this.now;
    this._tone(o, t, dur, { type: 'sawtooth', f: 70, f2: 55, a: 0.2, vol: 0.4 });
    this._tone(o, t, dur, { type: 'sawtooth', f: 73, f2: 52, a: 0.2, vol: 0.3, detune: 30 });
    this._noise(o, t, dur, { type: 'bandpass', f: 300, q: 1, a: 0.2, vol: 0.5 });
  }
  breathe(inwards, k) { // your own, close to the ear
    if (!this.ready) return; const o = this._plain(k), t = this.now;
    this._noise(o, t, inwards ? 0.34 : 0.5, { type: 'bandpass', f: inwards ? 1500 : 900, f2: inwards ? 2300 : 480, q: 1.1, a: inwards ? 0.16 : 0.06, vol: 0.8 });
  }
  gasp(p) { // sharp frightened inhale
    if (!this.ready) return; const o = this._out(p, 0.9);
    this._noise(o, this.now, 0.35, { type: 'bandpass', f: 900, f2: 2200, q: 2, a: 0.02, vol: 0.9 });
  }
  scrape(p) { // nails / claws dragged down glass
    if (!this.ready) return; const o = this._out(p, 1.1); const t = this.now;
    this._noise(o, t, 0.7, { type: 'bandpass', f: 3200, f2: 1800, q: 8, a: 0.02, vol: 0.8 });
    this._tone(o, t, 0.6, { type: 'sawtooth', f: 1900, f2: 1300, vol: 0.06, a: 0.02 });
  }
  crack(p) { // bones
    if (!this.ready) return; const o = this._out(p, 1);
    for (let i = 0; i < 4; i++) this._noise(o, this.now + Math.random() * 0.4, 0.04, { type: 'highpass', f: 1500, vol: 1 });
  }
  hum(p, dur = 2, f = 220) { // a person humming a song badly
    if (!this.ready) return; const o = this._out(p, 0.5);
    const notes = [0, 3, 5, 3, 0, -2];
    notes.forEach((n, i) => this._tone(o, this.now + i * dur / notes.length, dur / notes.length * 0.95,
      { type: 'triangle', f: f * Math.pow(2, n / 12), vol: 0.15, a: 0.05 }));
  }
  screech() {
    if (!this.ready) return; const o = this._plain(1.0); const t = this.now;
    this._noise(o, t, 1.6, { type: 'bandpass', f: 1800, f2: 900, q: 1, a: 0.01, vol: 1 });
    for (let i = 0; i < 4; i++) this._tone(o, t, 1.5, { type: 'sawtooth', f: 400 + i * 37, f2: 180 + i * 20, vol: 0.25, a: 0.01 });
    this._noise(o, t, 0.6, { f: 120, vol: 1 });
  }
  /** Body against the steel-framed glass door. k 0..1: low boom of the steel, the panel ringing, the glass
   *  rattling in its frame (a burst of tiny ticks), and for big hits a sub thump you feel. */
  doorHit(p, k = 1) {
    if (!this.ready) return; const t = this.now, o = this._out(p, 1.1 + k * 0.9);
    this._noise(o, t, 0.35 + k * 0.3, { f: 180 + k * 120, f2: 90, a: 0.002, vol: 1 });
    this._tone(o, t, 0.5 + k * 0.4, { f: 70 + k * 20, f2: 34, a: 0.002, vol: 0.55 });
    for (const [f, d] of [[420, 0.9], [910, 0.7], [1530, 0.55], [2380, 0.4]]) this._noise(o, t + 0.004, d * (0.5 + k * 0.6), { type: 'bandpass', f: f * (0.95 + Math.random() * 0.1), q: 14, a: 0.003, vol: 0.55 * k + 0.2 });
    const n = 5 + Math.round(k * 7);
    for (let i = 0; i < n; i++) this._noise(o, t + 0.03 + i * (0.018 + Math.random() * 0.03), 0.03, { type: 'highpass', f: 3500 + Math.random() * 2500, a: 0.001, vol: 0.45 * (1 - i / n) + 0.1 });
    if (k > 0.6) { const s = this._plain(0.7 * k); this._tone(s, t, 0.45, { f: 46, f2: 28, a: 0.004, vol: 0.9 }); }
  }
  /** Flesh against glass: a dull thud with a squeak as skin drags. */
  glassThump(p) {
    if (!this.ready) return; const t = this.now, o = this._out(p, 1.2);
    this._noise(o, t, 0.22, { f: 260, f2: 120, a: 0.003, vol: 1 });
    this._tone(o, t, 0.2, { f: 95, f2: 60, a: 0.003, vol: 0.4 });
    this._tone(o, t + 0.12, 0.35, { type: 'triangle', f: 1400, f2: 900, a: 0.03, vol: 0.05 });
    for (let i = 0; i < 3; i++) this._noise(o, t + 0.02 + i * 0.03, 0.025, { type: 'highpass', f: 4200, a: 0.001, vol: 0.3 });
  }
  /** The jumpscare: a sub-bass hit + a ripped, distorted multi-voice scream with a falling pitch and a
   *  screeching high layer. Non-positional (it is in your face). */
  scream(dur = 1.5) {
    if (!this.ready) return; const c = this.ctx, t = this.now;
    const out = this._plain(0.85, dur + 1);
    const sh = c.createWaveShaper(); // hard clipping: rough throat
    const curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 4); }
    sh.curve = curve; const pre = c.createGain(); pre.gain.value = 0.9; pre.connect(sh);
    const post = c.createGain(); post.gain.value = 0.45; sh.connect(post); post.connect(out);
    const vib = c.createOscillator(); vib.frequency.value = 23; const vg = c.createGain(); vg.gain.value = 40; vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.1);
    for (let i = 0; i < 5; i++) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      const f0 = 330 + i * 71 + Math.random() * 20;
      o.frequency.setValueAtTime(f0 * 0.7, t); o.frequency.exponentialRampToValueAtTime(f0 * 1.3, t + 0.12);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + dur);
      vg.connect(o.detune);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = [900, 1300, 2500, 3300, 700][i]; bp.Q.value = 2.2;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.03); g.gain.setValueAtTime(0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp); bp.connect(g); g.connect(pre); o.start(t); o.stop(t + dur + 0.05);
      o.onended = () => { o.disconnect(); bp.disconnect(); g.disconnect(); };
    }
    this._noise(pre, t, dur, { type: 'bandpass', f: 2400, f2: 1100, q: 1.2, a: 0.01, vol: 0.9 }); // breath / rasp
    this._noise(out, t, 0.9, { type: 'highpass', f: 5000, f2: 2500, a: 0.005, vol: 0.25 });     // screech on top
    // the hit: sub drop + a wide crack
    this._tone(out, t, 0.7, { f: 55, f2: 24, a: 0.002, vol: 1 });
    this._noise(out, t, 0.25, { f: 900, f2: 120, a: 0.001, vol: 1 });
    setTimeout(() => { try { sh.disconnect(); pre.disconnect(); post.disconnect(); vg.disconnect(); } catch (e) { /* gone */ } }, (dur + 1) * 1000);
  }
  /** The light dies: an electrical pop and a falling buzz. */
  lightPop() {
    if (!this.ready) return; const t = this.now, o = this._plain(0.6);
    this._noise(o, t, 0.06, { type: 'highpass', f: 2500, a: 0.001, vol: 1 });
    this._tone(o, t, 0.4, { type: 'square', f: 120, f2: 50, a: 0.002, vol: 0.12 });
  }
  /** Pistol shot in a small steel box: a hard crack + low thump, a fast flutter echo and a metallic ring. */
  gunshot() {
    if (!this.ready) return; const c = this.ctx, t = this.now;
    const o = this._plain(1.0, 3);
    // flutter echo between the cabin walls (short feedback delay, darkening each pass)
    const dl = c.createDelay(0.1); dl.delayTime.value = 0.0105;
    const fb = c.createGain(); fb.gain.value = 0.52;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const wet = c.createGain(); wet.gain.value = 0.55;
    o.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(this.master);
    setTimeout(() => { try { dl.disconnect(); lp.disconnect(); fb.disconnect(); wet.disconnect(); } catch (e) { /* gone */ } }, 3000);
    this._noise(o, t, 0.05, { type: 'highpass', f: 1400, a: 0.0008, vol: 1 });
    this._noise(o, t, 0.22, { type: 'lowpass', f: 3000, f2: 250, a: 0.0008, vol: 1 });
    this._tone(o, t, 0.18, { type: 'sine', f: 140, f2: 38, a: 0.001, vol: 0.9 });
    // the box rings: narrow resonances + a few inharmonic partials
    for (const [f, d] of [[640, 0.9], [1150, 0.75], [1890, 0.6], [2970, 0.45]]) this._noise(o, t + 0.003, d, { type: 'bandpass', f, q: 16, a: 0.003, vol: 1 });
    for (const [f, v] of [[412, 0.035], [1093, 0.025], [1747, 0.018]]) this._tone(o, t, 0.7, { type: 'sine', f, f2: f * 0.985, a: 0.002, vol: v });
  }
  dryClick() {
    if (!this.ready) return; const o = this._plain(0.5), t = this.now;
    this._noise(o, t, 0.02, { type: 'highpass', f: 3500, a: 0.001, vol: 0.9 });
    this._noise(o, t + 0.045, 0.02, { type: 'highpass', f: 2500, a: 0.001, vol: 0.6 });
    this._tone(o, t, 0.04, { type: 'square', f: 2400, vol: 0.04, a: 0.001 });
  }
  ricochet(p) { // bullet hits steel / concrete
    if (!this.ready) return; const o = this._out(p, 1.1), t = this.now;
    this._noise(o, t, 0.05, { type: 'highpass', f: 2000, a: 0.001, vol: 1 });
    this._tone(o, t + 0.01, 0.25, { type: 'sine', f: 2600 + Math.random() * 900, f2: 1500, a: 0.002, vol: 0.09 });
  }
  shriek(p) { // the thing inside the impostor, shot
    if (!this.ready) return; const o = this._out(p, 1.4), t = this.now;
    this._noise(o, t, 0.9, { type: 'bandpass', f: 1300, f2: 3400, q: 3, a: 0.02, vol: 1 });
    for (let i = 0; i < 3; i++) this._tone(o, t, 0.85, { type: 'sawtooth', f: 520 + i * 61, f2: 1500 + i * 90, a: 0.02, vol: 0.16 });
  }
  thud(p, k = 1) { // a body hitting the floor plate
    if (!this.ready) return; const o = this._out(p, 0.6 + 0.6 * Math.min(1, k)), t = this.now;
    this._noise(o, t, 0.28, { f: 170, vol: 1 });
    this._tone(o, t, 0.25, { f: 75, f2: 38, vol: 0.5 });
    this._noise(o, t, 0.16, { type: 'bandpass', f: 480, q: 4, vol: 0.4 });
  }
  streak(m) { // the display ticks up; 0: it drops
    if (!this.ready) return; const o = this._plain(0.22), t = this.now;
    if (m) for (let i = 0; i < 2; i++) this._tone(o, t + i * 0.09, 0.09, { type: 'square', f: (520 + m * 70) * (i ? 1.5 : 1), a: 0.004, vol: 0.12 });
    else this._tone(o, t, 0.4, { type: 'square', f: 300, f2: 110, a: 0.005, vol: 0.12 });
  }
  sting() { // short horror stab
    if (!this.ready) return; const o = this._plain(0.6); const t = this.now;
    [220, 233, 311, 466].forEach((f) => this._tone(o, t, 1.8, { type: 'sawtooth', f, vol: 0.12, a: 0.01 }));
  }
}

export const audio = new Audio();
