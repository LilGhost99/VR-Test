// BODY pack: extra procedural sounds (Audio.prototype.body*) + small shared helpers for the body-horror
// monsters (monsters_body.js: backwards, tall-man, crawler, spider-arms; monsters_core.js: smiler).
// Everything is procedural; per-instance geometry is freed by disposeObject, cached geometry is userData.shared.
import * as THREE from 'three';
import { Audio } from '../audio.js';
import { WIN, winFaceX } from '../elevator.js';

// ------------------------------------------------------------------ sounds
const P = Audio.prototype;
/** Neck vertebrae ratcheting round one notch at a time. */
P.bodyRatchet = function (p, n = 6, gap = 0.07) {
  if (!this.ready) return; const o = this._out(p, 1.1), t = this.now;
  for (let i = 0; i < n; i++) {
    const tt = t + i * gap * (1 - i * 0.04);
    this._noise(o, tt, 0.035, { type: 'highpass', f: 1800 + (i % 3) * 400, a: 0.001, vol: 1 });
    this._noise(o, tt + 0.005, 0.05, { type: 'bandpass', f: 380, q: 3, a: 0.002, vol: 0.6 });
  }
};
/** Hard fingertips / knees clattering on the floor tiles, very fast. */
P.bodyScuttle = function (p, n = 8) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  for (let i = 0; i < n; i++) this._noise(o, t + i * 0.045 + Math.random() * 0.015, 0.03, { type: 'bandpass', f: 1400 + Math.random() * 900, q: 4, a: 0.001, vol: 0.9 });
};
/** Wet palm slapped flat on the glass. */
P.bodySlap = function (p, k = 1) {
  if (!this.ready) return; const o = this._out(p, 0.9 + 0.5 * k), t = this.now;
  this._noise(o, t, 0.09, { type: 'lowpass', f: 1600, f2: 300, a: 0.001, vol: 1 });
  this._noise(o, t, 0.16, { type: 'bandpass', f: 520, q: 2, a: 0.002, vol: 0.7 });
  this._tone(o, t, 0.12, { type: 'sine', f: 140, f2: 70, a: 0.002, vol: 0.35 * k });
};
/** Skin dragged across glass: a rubbery squeal. */
P.bodySqueak = function (p, dur = 0.5) {
  if (!this.ready) return; const o = this._out(p, 0.8), t = this.now;
  this._tone(o, t, dur, { type: 'sawtooth', f: 900 + Math.random() * 300, f2: 620, a: 0.03, vol: 0.07 });
  this._noise(o, t, dur, { type: 'bandpass', f: 2400, f2: 1500, q: 10, a: 0.03, vol: 0.5 });
};
/** Long rattling inhale through a throat that is the wrong shape. */
P.bodyInhale = function (p, dur = 1.6) {
  if (!this.ready) return; const o = this._out(p, 1.0), t = this.now;
  const n = Math.round(dur * 14);
  for (let i = 0; i < n; i++) this._noise(o, t + i * dur / n, dur / n * 0.8, { type: 'bandpass', f: 500 + i * 30, q: 2.5, a: 0.01, vol: 0.25 + 0.5 * (i / n) });
  this._tone(o, t, dur, { type: 'sawtooth', f: 48, f2: 62, a: 0.3, vol: 0.12 });
};
/** Teeth chattering very fast. */
P.bodyChatter = function (p, dur = 0.8) {
  if (!this.ready) return; const o = this._out(p, 0.8), t = this.now;
  for (let x = 0; x < dur; x += 0.032) this._noise(o, t + x, 0.012, { type: 'highpass', f: 3200, a: 0.001, vol: 0.6 });
};
/** Giggle pitched down and slowed: an adult trying to sound like a child. */
P.bodyLaugh = function (p, low = 1) {
  if (!this.ready) return; const o = this._out(p, 0.9), t = this.now;
  for (let i = 0; i < 7; i++) {
    const f = (520 - i * 28) * low;
    this._tone(o, t + i * 0.15, 0.12, { type: 'triangle', f, f2: f * 0.7, a: 0.01, vol: 0.18 });
    this._noise(o, t + i * 0.15, 0.1, { type: 'bandpass', f: f * 2, q: 3, a: 0.01, vol: 0.25 });
  }
};
/** The jumpscare scream: a falling tearing howl with a sub thump, layered on the engine's screech. */
P.bodyScream = function (p, pitch = 1) {
  if (!this.ready) return; const o = this._out(p, 1.4), t = this.now;
  this._noise(o, t, 0.12, { type: 'lowpass', f: 180, a: 0.001, vol: 1 });                       // hit
  for (let i = 0; i < 5; i++) this._tone(o, t + 0.02, 1.25, { type: 'sawtooth', f: (640 + i * 53) * pitch, f2: (210 + i * 17) * pitch, a: 0.015, vol: 0.13 });
  this._noise(o, t + 0.02, 1.3, { type: 'bandpass', f: 2600 * pitch, f2: 900, q: 1.4, a: 0.015, vol: 0.9 });
  this._tone(o, t, 0.5, { type: 'sine', f: 80, f2: 30, a: 0.002, vol: 0.5 });
};
/** Something heavy thrown back-first at the doors (a second layer on top of the engine's bang). */
P.bodyThud = function (p) {
  if (!this.ready) return; const o = this._out(p, 1.2), t = this.now;
  this._noise(o, t, 0.3, { type: 'lowpass', f: 160, a: 0.002, vol: 1 });
  this._tone(o, t, 0.3, { type: 'sine', f: 62, f2: 34, a: 0.002, vol: 0.5 });
};

// ------------------------------------------------------------------ helpers
/** Elevator door geometry seen from outside (elevator.js): solid face z, the two windows (x = where a face
 *  behind the glass looks centred from inside, y range, y centre). */
export const DOOR = { z: WIN.outerZ, winX: winFaceX(-1.4), winW: WIN.w, y0: WIN.y0, y1: WIN.y1, cy: WIN.cy };
export { winFaceX };
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
/** Deterministic hash 0..1 for an integer (no Math.random in visitors). */
export const hash = (n, seed = 0) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
/** Twitch signal: mostly 0, short random jolts (~rate per second), value -1..1. */
export function twitch(t, seed = 0, rate = 1.5, len = 0.09) {
  const n = Math.floor(t * rate), f = t * rate - n;
  if (hash(n, seed) > 0.45 || f > len * rate) return 0;
  return hash(n + 7, seed) * 2 - 1;
}

/**
 * Smooth root mover for visitors with ownsTransform (the engine then never sets x/z/yaw).
 * follow(): track the engine's z exactly (approach/wait/enter). seek(): move with capped speed and
 * acceleration (no frame-to-frame jumps). sync() picks up the door collision push from the previous frame.
 */
export function makeMover(o) {
  return {
    x: o.position.x, z: o.position.z, vx: 0, vz: 0,
    sync() {
      if (o.position.z < this.z - 1e-5) { this.z = o.position.z; this.vz = Math.min(this.vz, 0); } // pushed back by the door
      this.x = o.position.x;
    },
    follow(z, dt) { this.vz = dt > 0 ? (z - this.z) / dt : 0; this.vx = 0; this.z = z; },
    seek(tx, tz, dt, maxV = 4, acc = 12) {
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      const want = d > 1e-4 ? Math.min(maxV, Math.sqrt(2 * acc * d)) : 0;
      const wx = d > 1e-4 ? (dx / d) * want : 0, wz = d > 1e-4 ? (dz / d) * want : 0;
      const ax = wx - this.vx, az = wz - this.vz, a = Math.hypot(ax, az), lim = acc * dt;
      if (a > lim) { this.vx += (ax / a) * lim; this.vz += (az / a) * lim; } else { this.vx = wx; this.vz = wz; }
      this.x += this.vx * dt; this.z += this.vz * dt;
    },
    speed() { return Math.hypot(this.vx, this.vz); },
    apply() { o.position.x = this.x; o.position.z = this.z; },
  };
}

/** Merge [geometry, hexColour] pairs into one non-indexed geometry with vertex colours (one draw call). */
export function vmerge(parts) {
  const P = [], C = [];
  const col = new THREE.Color();
  for (const [g0, hex] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    col.setHex(hex);
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { P.push(a[i], a[i + 1], a[i + 2]); C.push(col.r, col.g, col.b); }
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  out.computeVertexNormals();
  return out;
}
/** Flat-shaded Lambert that uses vertex colours (one material for a whole detail mesh). */
export function vcMat(ctx, extra = {}) { return ctx.mat({ vertexColors: true, ...extra }); }

const BONE = 0xd8d2b8, BONE_D = 0xa8a084, GUM = 0x4a1612, THROAT = 0x14100c, TONGUE = 0x6a2420, BLOOD = 0x4e140f;
export const COL = { BONE, BONE_D, GUM, THROAT, TONGUE, BLOOD, INK: 0x15160f };

/** A ring of crooked teeth along an arc (pointing down when dir = -1, up when +1). */
function teethArc(rng, n, w, depth, len, dir, y, z, list, colour = BONE) {
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const x = (u - 0.5) * w;
    const zz = z - Math.pow((u - 0.5) * 2, 2) * depth;      // curved jaw line
    const l = len * (0.6 + rng() * 0.7) * (Math.abs(u - 0.5) < 0.12 ? 0.8 : 1);
    const c = new THREE.ConeGeometry(0.0075 + rng() * 0.004, l, 4);
    c.rotateY(Math.PI / 4 + (rng() - 0.5) * 0.6);
    if (dir < 0) c.rotateX(Math.PI);
    c.rotateZ((rng() - 0.5) * 0.35);
    c.translate(x, y + dir * l / 2, zz);
    list.push([c, rng() < 0.2 ? BONE_D : colour]);
  }
}

/**
 * A 3D unhinging jaw for the jumpscare / door attack, added to a humanoid head group.
 * Upper teeth + throat stay on the skull; the lower jaw (skin plate + teeth + tongue) swings down.
 * Hidden until open(k) > 0. 2 draw calls when visible, 0 when hidden.
 * o: { skin (hex), y (mouth height, head local), z (front), w (width), len (tooth length), rows }
 */
export function makeMaw(ctx, head, o = {}) {
  const rng = ctx.rng;
  const y = o.y ?? 0.058, z = o.z ?? 0.082, w = o.w ?? 0.1, len = o.len ?? 0.03;
  const g = new THREE.Group(); g.position.set(0, y, z); head.add(g);
  const up = [];
  const cav = new THREE.BoxGeometry(w * 1.05, 0.05, 0.08); cav.translate(0, -0.012, -0.05); up.push([cav, THROAT]);
  const gum = new THREE.BoxGeometry(w * 1.02, 0.014, 0.03); gum.translate(0, 0.004, -0.008); up.push([gum, GUM]);
  teethArc(rng, o.rows ?? 9, w * 0.95, 0.03, len, -1, -0.002, 0.004, up);
  if (o.double) teethArc(rng, 7, w * 0.75, 0.025, len * 0.8, -1, -0.002, -0.022, up);
  const mat = vcMat(ctx);
  const upper = new THREE.Mesh(vmerge(up), mat); g.add(upper);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.006, -0.06); g.add(jaw);
  const lo = [];
  const plate = new THREE.BoxGeometry(w * 1.08, 0.022, 0.1); plate.translate(0, -0.022, 0.05); lo.push([plate, o.skin ?? 0xa8a490]);
  const chin = new THREE.BoxGeometry(w * 0.8, 0.03, 0.02); chin.translate(0, -0.03, 0.098); lo.push([chin, o.skin ?? 0xa8a490]);
  const lgum = new THREE.BoxGeometry(w * 0.98, 0.012, 0.028); lgum.translate(0, -0.006, 0.07); lo.push([lgum, GUM]);
  const tongue = new THREE.BoxGeometry(w * 0.45, 0.014, 0.08); tongue.translate(0, -0.004, 0.035); lo.push([tongue, TONGUE]);
  teethArc(rng, o.rows ?? 9, w * 0.92, 0.03, len * 0.85, 1, -0.004, 0.068, lo);
  const lower = new THREE.Mesh(vmerge(lo), mat); jaw.add(lower);
  g.visible = false;
  return {
    group: g, jaw, k: 0,
    open(k, wobble = 0) {
      this.k = k;
      g.visible = k > 0.02;
      jaw.rotation.x = k * (o.max ?? 1.25) + wobble;
      g.scale.set(1 + k * 0.25, 1, 1);
    },
  };
}

/** Two pin-prick unlit eye glints (one merged mesh) at the eye sockets of a humanoid head. Toggle .visible. */
export function makeGlints(ctx, head, o = {}) {
  const s = o.size ?? 0.012, y = o.y ?? 0.143, z = o.z ?? 0.106, sp = o.spread ?? 0.037;
  const a = new THREE.PlaneGeometry(s, s * 0.8); a.translate(-sp, y, z);
  const b = new THREE.PlaneGeometry(s, s * 0.8); b.translate(sp, y, z);
  const g = vmerge([[a, 0xffffff], [b, 0xffffff]]);
  const m = new THREE.Mesh(g, ctx.flat({ color: o.color ?? 0xe8e4b0, fog: true }));
  m.visible = false; head.add(m);
  return m;
}

/**
 * Pose blender: each frame set target rotations (rot) and one-frame offsets (add, for twitches/jitter),
 * then apply(dt, rate) eases every joint toward its target (no joint ever snaps unless rate is huge).
 * After animating joints directly (e.g. walkCycle), call capture() so the next blended pose starts there.
 */
export function makePoser() {
  const T = new Map();
  const get = (o) => {
    let t = T.get(o);
    if (!t) { t = { o, x: o.rotation.x, y: o.rotation.y, z: o.rotation.z, cx: o.rotation.x, cy: o.rotation.y, cz: o.rotation.z, ax: 0, ay: 0, az: 0, py: null, cpy: o.position.y }; T.set(o, t); }
    return t;
  };
  return {
    rot(o, x, y, z) { const t = get(o); if (x != null) t.x = x; if (y != null) t.y = y; if (z != null) t.z = z; return this; },
    posY(o, y) { const t = get(o); if (t.py == null) t.cpy = o.position.y; t.py = y; return this; },
    add(o, x = 0, y = 0, z = 0) { const t = get(o); t.ax += x; t.ay += y; t.az += z; return this; },
    apply(dt, rate = 12) {
      const k = 1 - Math.exp(-rate * dt);
      for (const t of T.values()) {
        t.cx += (t.x - t.cx) * k; t.cy += (t.y - t.cy) * k; t.cz += (t.z - t.cz) * k;
        t.o.rotation.set(t.cx + t.ax, t.cy + t.ay, t.cz + t.az);
        t.ax = t.ay = t.az = 0;
        if (t.py != null) { t.cpy += (t.py - t.cpy) * k; t.o.position.y = t.cpy; }
      }
    },
    /** Joints were animated directly: blend from where they are now. */
    capture() {
      for (const t of T.values()) {
        t.cx = t.x = t.o.rotation.x; t.cy = t.y = t.o.rotation.y; t.cz = t.z = t.o.rotation.z;
        t.ax = t.ay = t.az = 0;
        if (t.py != null) { t.cpy = t.py = t.o.position.y; }
      }
    },
  };
}

/** Long, thin jointless fingers with dark nail tips (one mesh) hanging from a humanoid hand. */
export function makeLongFingers(ctx, hand, skinHex, { len = 0.15, n = 4, spread = 0.016, claw = 0x2a221a, side = 1 } = {}) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spread;
    const l = len * (i === 0 || i === n - 1 ? 0.82 : 1) * (0.92 + ctx.rng() * 0.16);
    const f = new THREE.CylinderGeometry(0.0062, 0.0042, l, 4, 1); f.rotateY(Math.PI / 4); f.translate(x, -l / 2, 0);
    // knuckle bend: lower half slightly forward
    const pa = f.attributes.position;
    for (let k = 0; k < pa.count; k++) { const y = pa.getY(k); if (y < -l * 0.5) pa.setZ(k, pa.getZ(k) + (-l * 0.5 - y) * 0.35); }
    parts.push([f, skinHex]);
    const nail = new THREE.ConeGeometry(0.0048, 0.03, 4); nail.rotateX(Math.PI); nail.translate(x, -l - 0.012, (l * 0.5) * 0.35); parts.push([nail, claw]);
  }
  const m = new THREE.Mesh(vmerge(parts), vcMat(ctx));
  m.position.set(0, -0.06, 0.004);
  hand.add(m);
  return m;
}

/** The rejected-phase brain shared by every body monster: rush the door so that its FRONT (whatever part
 *  sticks out most: hands, face) decelerates onto the glass, then hold there and slide between windows.
 *  st = doorState(); mv = makeMover(root). Never assigns an absolute position: always eases. */
export function doorRush(st, mv, dt, { vmax = 5, acc = 10, x = DOOR.winX } = {}) {
  const tz = DOOR.z - st.ahead - 0.004;
  if (!st.docked) {
    mv.seek(st.side * x, tz, dt, vmax, acc);
    if (st.pushed || mv.z > tz - 0.06) { st.docked = true; st.t = 0; }
  } else {
    st.t += dt;
    mv.seek(st.side * x, tz, dt, 2.5, 8); // hold the glass as the pose changes; shuffle to the target window
  }
}
export function doorState(side) { return { docked: false, t: 0, side, pushed: false, sinceContact: 9, ahead: 0.3 }; }
const _box = new THREE.Box3();
/** Start of update for ownsTransform monsters: notices the door's push-back from last frame and measures
 *  how far in front of the root the body reaches (so the rush brakes before the glass, not after). */
export function noticePush(st, mv, o, dt) {
  const pushed = o.position.z < mv.z - 1e-5;
  if (st) {
    st.pushed = pushed; st.sinceContact = pushed ? 0 : st.sinceContact + dt;
    o.updateMatrixWorld(true); _box.setFromObject(o);
    const parentZ = o.parent ? o.parent.matrixWorld.elements[14] : 0;
    st.ahead = damp(st.ahead, Math.max(0.05, _box.max.z - parentZ - o.position.z), 20, dt);
  }
  mv.sync();
}

