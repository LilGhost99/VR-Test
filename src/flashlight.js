// Night 4+: the flashlight (waits in the supply box, then the left hand; gearbox.js), how lit somebody is, how people / things react to being lit, and the
// schedule + curves of the power outages. The game loop side (when the power dies, freezing a light-hater) is in
// main.js; everything here is inert (not even in the scene) on nights without features.flashlight.
//
// Cost on Quest while enabled: ONE extra SpotLight without shadows that stays in the scene all night (intensity 0
// when off: the light count never changes, so no shader is ever recompiled mid-run), 1 draw call for the model,
// and, only while it shines, 1 for the beam + lens and 1 for the dust motes.
import * as THREE from 'three';
import { mat, canvasTex, makeRng } from './psx.js';
import { audio } from './audio.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How the beam looks and reaches; tuned with tools/light.py so tells read at 8 m on a dark floor. */
export const BEAM = { color: 0xfff0cc, intensity: 4.7, angle: 0.39, penumbra: 0.75, decay: 0.6, range: 11 };
const TIRED = new THREE.Color(0xffa552);
/** Where it sits in the left controller's target-ray space / on the flat screen. */
const VR_POS = new THREE.Vector3(0, -0.02, 0.02);
const PC_POS = new THREE.Vector3(-0.19, -0.165, -0.38);

// ---------------------------------------------------------------- model
// An old army angle-head torch: olive body held upright in the fist like the pistol's grip, head pointing forward.
// Frame: beam along -Z, up +Y, origin where the hand closes.
const R = { olive: [0, 0.5, 0.5, 1], dark: [0.5, 0.5, 1, 1], metal: [0, 0, 0.5, 0.5], lens: [0.5, 0, 0.75, 0.5], led: [0.8, 0.1, 0.95, 0.4] };
const pip = (i) => [0.8, 1 - (8 + i * 2 + 1.5) / 16, 0.95, 1 - (8 + i * 2 + 0.5) / 16]; // one lamp of the battery gauge

/** The battery. drain: a full one, in seconds of light; charge: seconds in its clips in the supply box (needs the
 *  mains, so not during a power cut); low / dying: it dims / stutters; jolt: what a shake or a smack squeezes out. */
export const BATTERY = { drain: 62, charge: 14, low: 0.3, dying: 0.13, jolt: 0.022, joltMax: 0.07 };
function atlas(emissive) {
  return canvasTex(16, 16, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 16, 16);
    const p = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (emissive) return; // (the gauge is painted by gauge())
    p('#4d5638', 0, 0, 8, 8); p('#626c48', 0, 0, 8, 1); p('#3b432b', 0, 7, 8, 1); p('#3b432b', 2, 2, 1, 4); p('#3b432b', 5, 2, 1, 4); p('#6e452e', 6, 5, 2, 1);
    p('#2b2d25', 8, 0, 8, 8); p('#3a3d32', 8, 0, 8, 2);
    p('#7a7f74', 0, 8, 8, 8); p('#5e635b', 0, 11, 8, 5); p('#6e452e', 1, 14, 2, 1);
    p('#8b9184', 8, 8, 4, 8); p('#a4a798', 9, 9, 1, 3);
    p('#231b12', 12, 8, 4, 8);
  });
}
function part(g, region, x, y, z, rx = 0) {
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
  const uv = n.attributes.uv, [u0, v0, u1, v1] = region;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (0.04 + 0.92 * uv.getX(i)) * (u1 - u0), v0 + (0.04 + 0.92 * uv.getY(i)) * (v1 - v0));
  return n;
}
function mergeGeo(geos, color = false) {
  const P = [], U = [], C = [];
  for (const g of geos) {
    P.push(...g.attributes.position.array);
    if (color) C.push(...g.attributes.color.array); else U.push(...g.attributes.uv.array);
    g.dispose();
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (color) o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); else o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  o.computeVertexNormals();
  return o;
}
const cyl = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n, 1);
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const HEAD_Y = 0.046, LENS_Z = -0.058;

function buildBody() {
  const X = Math.PI / 2;
  return mergeGeo([
    part(cyl(0.0165, 0.0165, 0.125, 7), R.olive, 0, -0.045, 0.02),          // battery tube, in the fist
    part(cyl(0.019, 0.018, 0.016, 7), R.dark, 0, -0.112, 0.02),             // screw cap
    part(cyl(0.0185, 0.0185, 0.012, 7), R.dark, 0, 0.012, 0.02),            // collar
    part(cyl(0.024, 0.02, 0.05, 8), R.olive, 0, HEAD_Y, -0.004, -X),        // head, pointing forward
    part(cyl(0.031, 0.024, 0.022, 8), R.metal, 0, HEAD_Y, -0.04, -X),       // flared bezel
    part(cyl(0.026, 0.026, 0.003, 8), R.lens, 0, HEAD_Y, -0.0515, -X),      // glass
    part(bx(0.01, 0.07, 0.004), R.metal, 0.012, -0.035, 0.039),             // belt clip
    part(bx(0.012, 0.008, 0.02), R.dark, 0, HEAD_Y + 0.025, 0.004),         // switch
    part(bx(0.036, 0.013, 0.004), R.dark, 0, HEAD_Y + 0.004, 0.0215),       // battery gauge, facing whoever holds it
    ...[0, 1, 2, 3].map((i) => part(bx(0.006, 0.0075, 0.004), pip(i), -0.0126 + i * 0.0084, HEAD_Y + 0.004, 0.0235)),
  ]);
}

/** Lens glow + a faint faceted cone of lit air: one additive mesh, brightness in the vertex colours. */
function buildBeam() {
  const col = new THREE.Color(BEAM.color);
  const paint = (g, fn) => {
    const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
    const p = n.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = col.r * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * k; }
    n.setAttribute('color', new THREE.BufferAttribute(c, 3)); return n;
  };
  const list = [paint(new THREE.CircleGeometry(0.026, 8).rotateY(Math.PI), () => 1)];
  const L = 4.5;
  for (const [r, k] of [[0.5, 0.006], [0.85, 0.004], [1.25, 0.003]]) { // two nested shells: a soft edge without a shader
    const g = new THREE.CylinderGeometry(r, 0.026, L, 10, 5, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -L / 2);
    list.push(paint(g, (x, y, z) => k * Math.pow(1 - Math.min(1, -z / L), 1.6)));
  }
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(mergeGeo(list, true), m);
  mesh.position.set(0, HEAD_Y, LENS_Z + 0.004); mesh.renderOrder = 6; mesh.visible = false; mesh.frustumCulled = false;
  return mesh;
}

// dust hanging in the doorway and just outside it: fixed in the world, only the motes inside the beam show up
const MOTES = 44;
function buildDust() {
  const rng = makeRng(404), P = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) { P[i * 3] = rng.range(-1, 1); P[i * 3 + 1] = rng.range(0.7, 2.3); P[i * 3 + 2] = rng.range(-5.5, -0.4); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.007, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 6;
  return pts;
}

// ---------------------------------------------------------------- eyelids / eye shine
// Painted on every face at the same pixels (32x40 canvas over x +-0.1, y +-0.125): a pair of small quads laid on the
// face, moved from face to face. Never parented to a character (it would be disposed with it).
const PX = 0.2 / 32, EYE_L = 10, EYE_R = 22;
const pxX = (u) => u * PX - 0.1, pxY = (v) => 0.125 - v * PX;
function eyeQuads(faceGeo, rects) {
  const probe = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
  const zAt = (x, y) => { rc.set(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)); const h = rc.intersectObject(probe, false)[0]; return (h ? h.point.z : 0.09) + 0.0022; };
  const P = [], C = [];
  for (const [u, v, w, h, k] of rects) {
    const x0 = pxX(u), x1 = pxX(u + w), y0 = pxY(v), y1 = pxY(v + h);
    const q = [[x0, y1], [x1, y1], [x1, y0], [x0, y1], [x1, y0], [x0, y0]];
    for (const [x, y] of q) { P.push(x, y, zAt(x, y)); C.push(k, k, k); }
  }
  probe.material.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- reactions
// Who does what when lit in the face. A visitor definition may set `light: '...'` itself; otherwise monsters use this table.
//   squint / hand / flinch   human reflexes (picked per person)
//   late     copies a squint, a second too late, and never looks away
//   blank    no reflex at all
//   shine    no reflex, and the eyes throw the light back
//   hate     (dark floors) cannot move while lit; hurries as soon as the light leaves it
const MONSTER_LIGHT = { hollow: 'hate', floater: 'hate', stare: 'shine', 'neck-snap': 'shine', backknees: 'shine', 'tall-man': 'shine', smiler: 'late', rider: 'late' };
export function lightKind(def, impostor, seed) {
  if (def.light) return def.light;
  if (def.kind === 'monster') return MONSTER_LIGHT[def.id] || 'blank';
  if (impostor) return 'late';
  const r = makeRng((seed ^ 0x51f15e) >>> 0)(); // own stream: the visitor's rng stays untouched
  return r < 0.42 ? 'squint' : r < 0.78 ? 'hand' : 'flinch'; // some people barely react: no reflex is a hint, not proof
}
export function makeReact(def, impostor, seed) {
  const rng = makeRng((seed ^ 0x2b7e15) >>> 0), kind = lightKind(def, impostor, seed);
  return { kind, side: rng.chance(0.5) ? 1 : -1, delay: kind === 'late' ? rng.range(0.9, 1.3) : rng.range(0.12, 0.35), t: 0, k: 0, lit: 0, seenT: 0, saved: null };
}
/** Put the pose back as the visitor's own animation left it (call before it animates again). */
export function undoReact(r) {
  if (!r || !r.saved) return;
  for (const [o, x, y, z] of r.saved) o.rotation.set(x, y, z);
  r.saved = null;
}
/** Overlay the reflex on whatever pose the visitor has this frame. active = false lets it fade out. */
export function applyReact(r, h, dt, active = true) {
  const lit = active ? r.lit : 0;
  if (r.lit > 0.3) r.seenT += dt;
  r.t = lit > 0.42 ? r.t + dt : Math.max(0, Math.min(r.t, 6) - dt * 3);
  const human = r.kind === 'squint' || r.kind === 'hand' || r.kind === 'flinch';
  let want = r.t > r.delay ? 1 : 0;
  if (human && r.t > 3) want = 1 - 0.3 * smooth(3, 5, r.t); // eyes get used to it
  const wantArm = want && r.kind === 'hand' && r.t < 4.5 ? 1 : 0; // the arm gets tired before that
  r.k += (want - r.k) * Math.min(1, dt * (want > r.k ? 7 : 3));
  r.arm = (r.arm || 0) + (wantArm - (r.arm || 0)) * Math.min(1, dt * (wantArm ? 6 : 2.5));
  if (!h || !h.head || r.k < 0.01 || !(human || r.kind === 'late')) return;
  const free = (a) => a && a.shoulder && !(a.grip || a.gripArm || a.gripPalm);
  const armSide = r.side > 0 ? (free(h.armR) ? 1 : -1) : (free(h.armL) ? -1 : 1);
  const arm = armSide > 0 ? h.armR : h.armL, k = r.k;
  const js = [h.head, h.torso]; if (r.arm > 0.01) js.push(arm.shoulder, arm.elbow);
  r.saved = js.map((o) => [o, o.rotation.x, o.rotation.y, o.rotation.z]);
  if (r.kind === 'late') { h.head.rotation.x += 0.05 * k; return; } // eyes stay on you
  const big = r.kind === 'flinch' ? 0.35 : 1;
  h.head.rotation.y += r.side * 0.34 * k * big; h.head.rotation.x += 0.13 * k * big; h.head.rotation.z += r.side * 0.06 * k * big;
  h.torso.rotation.y += r.side * 0.1 * k * big;
  if (r.arm > 0.01) { // forearm up across the brow, on the side it isn't turning to
    const mix = (o, ax, v) => { o.rotation[ax] += (v - o.rotation[ax]) * r.arm; };
    mix(arm.shoulder, 'x', -1.68); mix(arm.shoulder, 'z', armSide * 0.1); mix(arm.shoulder, 'y', -armSide * 0.45);
    mix(arm.elbow, 'x', -1.7); mix(arm.elbow, 'z', -armSide * 0.55);
  }
}

// ---------------------------------------------------------------- outages
/** Mark 3-5 floors of a run `dark` (deterministic for a seed; never the first two; spread out; always both people and
 *  things, so darkness itself says nothing). Uses its own random stream: the rest of the schedule is unchanged. */
export function scheduleOutages(schedule, seed) {
  const rng = makeRng((seed ^ 0x0dd1e5) >>> 0);
  for (let i = 0; i < 4; i++) rng();
  const c = schedule.map((e, i) => ({ e, i, r: rng() })).filter((q) => q.i >= 2 && q.e.def).sort((a, b) => a.r - b.r);
  const n = Math.min(c.length, Math.max(3, Math.min(5, Math.round(schedule.length * 0.21) + (rng() < 0.5 ? 0 : 1))));
  const picked = [];
  const take = (ok, gap) => { const k = c.findIndex((q) => !picked.includes(q) && ok(q) && picked.every((p) => Math.abs(p.i - q.i) >= gap)); if (k >= 0) picked.push(c[k]); return k >= 0; };
  const any = () => true;
  take((q) => q.e.kind === 'monster' && lightKind(q.e.def) === 'hate', 2); // the light-haters belong in the dark
  take((q) => q.e.kind === 'human', 2); if (picked.length < 2) take((q) => q.e.kind === 'monster', 2);
  take((q) => q.e.kind === 'human', 2);
  while (picked.length < n && (take(any, 3) || take(any, 2) || take(any, 1)));
  for (const p of picked) p.e.dark = true;
  return picked.map((p) => p.e.floor);
}
const DIE = [[0, 0.35], [0.07, 1], [0.24, 0.2], [0.33, 0.85], [0.52, 0.05], [0.62, 0.55], [0.74, 0.1], [0.9, 0.3], [0.98, 0]];
const BACK = [[0, 0], [0.5, 0.4], [0.58, 0.05], [0.8, 0.7], [0.9, 0.25], [1.05, 1]];
const at = (list, t) => { let v = list[0][1]; for (const [t0, k] of list) if (t >= t0) v = k; return v; };
export const OUTAGE = { dieT: 0.98, backT: 1.05, die: (t) => at(DIE, t), back: (t) => at(BACK, t) };

// ---------------------------------------------------------------- sounds
export const sfx = {
  toggle(on) { // a stiff slide switch
    if (!audio.ready) return; const o = audio._plain(0.5), t = audio.now;
    audio._noise(o, t, 0.018, { type: 'highpass', f: on ? 2600 : 1900, a: 0.001, vol: 0.9 });
    audio._noise(o, t + 0.035, 0.025, { type: 'bandpass', f: on ? 1500 : 1100, q: 3, a: 0.001, vol: 0.9 });
  },
  rattle() { // loose cells in a tin tube
    if (!audio.ready) return; const o = audio._plain(0.45), t = audio.now;
    for (let i = 0; i < 3; i++) audio._noise(o, t + i * 0.035 + Math.random() * 0.012, 0.03, { type: 'bandpass', f: 1300 + Math.random() * 900, q: 3, a: 0.001, vol: 0.8 });
  },
  die() { // the filament gives up
    if (!audio.ready) return; const o = audio._plain(0.4), t = audio.now;
    audio._tone(o, t, 0.35, { type: 'triangle', f: 520, f2: 90, a: 0.005, vol: 0.16 }); audio._noise(o, t + 0.05, 0.02, { type: 'highpass', f: 2400, a: 0.001, vol: 0.8 });
  },
  full(p) { if (!audio.ready) return; const o = audio.at(p, 0.5), t = audio.now; audio._tone(o, t, 0.12, { type: 'sine', f: 880, a: 0.01, vol: 0.14 }); audio._tone(o, t + 0.14, 0.16, { type: 'sine', f: 1175, a: 0.01, vol: 0.14 }); },
  powerDown() {
    if (!audio.ready) return; const o = audio._plain(0.6), t = audio.now;
    audio._tone(o, t, 1.5, { type: 'sawtooth', f: 100, f2: 22, a: 0.01, vol: 0.14 });
    audio._noise(o, t, 0.3, { f: 160, a: 0.002, vol: 0.9 });
    audio.humGain.gain.setTargetAtTime(0.004, t, 0.15); // the silence is the scary part
  },
  powerUp() {
    if (!audio.ready) return; const o = audio._plain(0.5), t = audio.now;
    audio._noise(o, t, 0.12, { f: 260, a: 0.002, vol: 1 });
    audio._tone(o, t, 0.7, { type: 'sawtooth', f: 40, f2: 100, a: 0.2, vol: 0.1 });
  },
};

// ---------------------------------------------------------------- the flashlight
export function createFlashlight({ scene, camera }) {
  const root = new THREE.Group(); root.name = 'flashlight'; root.visible = false;
  const ledTex = atlas(true), bodyM = mat({ map: atlas(false), emissive: 0xffffff, emissiveMap: ledTex });
  let charge = 1, level = 1, shown = '', drains = true, charging = false, warned = false, joltT = -9;
  /** Four lamps: green, amber for the last two, red for the last one; the next one blinks while it charges. */
  function gauge() {
    const n = charge <= 0 ? 0 : Math.min(4, Math.ceil(charge * 4 - 0.02)), blink = charging && charge < 1 ? Math.floor(t * 3) % 2 : charge > 0 && charge < BATTERY.dying ? 2 + Math.floor(t * 5) % 2 : 0, key = n + '' + blink;
    if (key === shown) return; shown = key;
    const g = ledTex.image.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 16, 16);
    const c = n >= 3 ? '#7fd05a' : n === 2 ? '#f0a02c' : '#ff3a1c';
    for (let i = 0; i < 4; i++) { let col = i < n && blink !== 3 ? c : null; if (blink === 1 && i === Math.min(3, n - (charge * 4 % 1 ? 1 : 0))) col = null; if (!n && i === 0) col = '#5a0d06'; if (col) { g.fillStyle = col; g.fillRect(12, 8 + i * 2, 4, 2); } }
    ledTex.needsUpdate = true;
  }
  const body = new THREE.Mesh(buildBody(), bodyM); root.add(body);
  const beam = buildBeam(); root.add(beam);
  const dust = buildDust();
  root.userData.solid = [[0, HEAD_Y, LENS_Z, 0.026], [0, -0.112, 0.02, 0.02]]; // what walls stop (hands.js)
  // The light and its target live in the scene itself, never under something that gets hidden: a hidden light
  // drops out of the light count and every lit shader would be rebuilt.
  const light = new THREE.SpotLight(BEAM.color, 0, 0, BEAM.angle, BEAM.penumbra, BEAM.decay);
  light.castShadow = false;
  const pos = new THREE.Vector3(), dir = new THREE.Vector3(0, 0, -1), q = new THREE.Quaternion(), v = new THREE.Vector3(), aim = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
  const mouse = new THREE.Vector2();
  let enabled = false, on = false, k = 0, t = 0, reach = 5;
  let lids = null, shine = null;
  const lidM = mat({ vertexColors: true });
  const shineM = new THREE.MeshBasicMaterial({ color: 0xd8dcae, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

  function eyeMesh(faceGeo, which) {
    const rects = [];
    for (const c of [EYE_L, EYE_R]) {
      if (which === 'lids') rects.push([c - 3, 15, 6, 3, 0.8], [c - 3, 18, 6, 1, 0.4]);
      else rects.push([c - 1, 16, 2, 2, 1]);
    }
    const g = eyeQuads(faceGeo, rects);
    if (which === 'shine') g.deleteAttribute('color');
    const mesh = new THREE.Mesh(g, which === 'lids' ? lidM : shineM);
    mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.frustumCulled = false;
    if (enabled) scene.add(mesh);
    return mesh;
  }

  const fl = {
    root, light, beam, dust, body,
    // ---- battery ----
    get charge() { return charge; }, set charge(c) { charge = Math.max(0, Math.min(1, c)); if (charge > BATTERY.low) warned = false; },
    /** 0..1: how bright it burns right now (0 in the gaps of a dying battery). */
    get level() { return on ? level : 0; },
    /** false: it never runs down (DEV page). */
    get drains() { return drains; }, set drains(d) { drains = d; },
    /** It lies in its clips in the box and the mains is on. */
    feed(dt) { charging = charge < 1; if (charging) { const was = charge; fl.charge = charge + dt / BATTERY.charge; if (charge >= 1 && was < 1) { charging = false; sfx.full(root.getWorldPosition(v)); } } },
    /** Shaken or smacked: an empty battery gives a few more seconds. True when it did something. */
    jolt() { if (!enabled || fl.parked || charge >= BATTERY.joltMax || joltT > 0) return false; joltT = 0.16; fl.charge = Math.min(BATTERY.joltMax, charge + BATTERY.jolt); sfx.rattle(); return true; },
    onLow: null, // (dead): it just got weak / went out
    get enabled() { return enabled; },
    get on() { return on; },
    VR_POS, parked: true, // parked: lying in the supply box (gearbox.js puts it there and takes it out)
    pos, dir,
    /** Put the whole feature in / take it out of the scene. Only between runs (it changes the light count). */
    setEnabled(e) {
      if (e === enabled) return; enabled = e;
      if (e) scene.add(light, light.target, dust);
      else { fl.set(false, true); light.removeFromParent(); light.target.removeFromParent(); dust.removeFromParent(); root.removeFromParent(); fl.parked = true; }
      for (const o of [lids, shine]) if (o) { if (e) scene.add(o); else o.removeFromParent(); }
    },
    set(o, silent = false) {
      if (o && (!enabled || fl.parked)) return;
      if (o === on) return; on = o;
      if (!silent) sfx.toggle(on);
      if (!on) { light.intensity = 0; beam.visible = dust.visible = false; k = 0; if (lids) lids.visible = false; if (shine) shine.visible = false; }
    },
    toggle() { fl.set(!on); return on; },
    /** Flat screen: bottom left, turned toward the mouse (ndc) or the middle of the view. */
    setMouse(x, y) { mouse.set(x, y); },
    holdPC(dist = 5) { // dist: how far away the thing under the pointer is (the torch sits off to one side)
      reach += (dist - reach) * 0.2;
      if (root.parent !== camera) { camera.add(root); root.position.copy(PC_POS); }
      // aim at the point `reach` m along the ray under the pointer
      const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      aim.set(mouse.x * h * camera.aspect, mouse.y * h, -1).normalize().multiplyScalar(reach).sub(PC_POS);
      m4.lookAt(v.set(0, 0, 0), aim, up); q.setFromRotationMatrix(m4);
      root.quaternion.slerp(q, 0.35);
    },
    /** Every rendered frame, after the hand / camera moved. show: the hand is empty in menus. */
    update(dt, show) {
      if (!enabled) return;
      if (fl.parked) show = true;
      root.visible = show;
      t += dt; joltT -= dt; if (!fl.parked) charging = false;
      // pilot light: brighter while the torch is off, so it can be found in the dark
      gauge(); bodyM.emissive.setScalar(on ? 0.75 : 0.8 + 0.2 * Math.sin(t * 3));
      const lit = on && show;
      if (!lit) { light.intensity = 0; beam.visible = dust.visible = false; if (lids) lids.visible = false; if (shine) shine.visible = false; k = 0; return; }
      fl.track();
      if (drains && dt > 0) {
        const was = charge; charge = Math.max(0, charge - dt / BATTERY.drain);
        if (charge < BATTERY.low && !warned) { warned = true; if (fl.onLow) fl.onLow(false); }
        if (charge <= 0 && was > 0) { sfx.die(); if (fl.onLow) fl.onLow(true); }
      }
      // weaker and yellower towards the end; the last of it comes in stutters
      const weak = smooth(0, BATTERY.low, charge);
      level = charge <= 0 ? 0 : 0.34 + 0.66 * weak;
      if (charge > 0 && charge < BATTERY.dying && joltT < -0.5) { const s = Math.sin(t * 9.1) + Math.sin(t * 23.7) * 0.7 + Math.sin(t * 3.3) * 0.9; if (s > 0.9 + 1.2 * (charge / BATTERY.dying)) level = 0; else if (s > 0.4) level *= 0.55; }
      light.color.setHex(BEAM.color).lerp(TIRED, 1 - weak); beam.material.color.copy(light.color).multiplyScalar(level * 0.9 + (level ? 0.1 : 0));
      k = Math.min(1, k + dt * 14); // the filament takes a moment
      const sag = 1 - 0.05 * Math.max(0, Math.sin(t * 7.3) * Math.sin(t * 1.9)); // tired batteries, barely
      light.intensity = BEAM.intensity * k * sag * level;
      beam.visible = level > 0; dust.visible = level > 0; if (!level) { if (lids) lids.visible = false; if (shine) shine.visible = false; return; }
      const p = dust.geometry.attributes.position, c = dust.geometry.attributes.color;
      for (let i = 0; i < MOTES; i++) {
        p.setY(i, p.getY(i) + Math.sin(t * 0.4 + i) * dt * 0.012 - dt * 0.004); if (p.getY(i) < 0.5) p.setY(i, 2.3);
        p.setX(i, p.getX(i) + Math.sin(t * 0.27 + i * 2.1) * dt * 0.014);
        v.set(p.getX(i), p.getY(i), p.getZ(i));
        const b = fl.lit(v) * 0.32; c.setXYZ(i, b, b * 0.94, b * 0.8);
      }
      p.needsUpdate = c.needsUpdate = true; dust.visible = true;
    },
    /** World position / direction of the beam from the model's current place. */
    track() {
      root.updateWorldMatrix(true, true);
      beam.getWorldPosition(pos); beam.getWorldQuaternion(q);
      dir.set(0, 0, -1).applyQuaternion(q);
      light.position.copy(pos); light.target.position.copy(pos).addScaledVector(dir, 5);
      light.updateMatrixWorld(); light.target.updateMatrixWorld();
    },
    /** 0..1: how directly the beam falls on a world point (1 = in the hot spot, close enough). */
    lit(p) {
      if (!on || !enabled || !root.visible || level <= 0) return 0;
      v.subVectors(p, pos); const d = v.length();
      if (d < 0.05) return 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / d)));
      return (1 - smooth(BEAM.angle * 0.45, BEAM.angle * 0.95, ang)) * (1 - smooth(BEAM.range * 0.75, BEAM.range * 1.35, d));
    },
    /** Put the squinting eyelids / the eye shine on faces for this frame. Pass the most-lit one of each (or null). */
    eyes(squinter, shiner) {
      if (!enabled) return;
      if (squinter) {
        const f = squinter.h.face.mesh; lids = lids || eyeMesh(f.geometry, 'lids');
        lidM.color.copy(squinter.h.mats.skin.color); if (squinter.h.mats.skin.map) lidM.color.multiplyScalar(0.8);
        f.updateWorldMatrix(true, false); lids.matrix.copy(f.matrixWorld); lids.matrixWorldNeedsUpdate = true;
      }
      if (lids) lids.visible = !!squinter;
      if (shiner) {
        const f = shiner.h.face.mesh; shine = shine || eyeMesh(f.geometry, 'shine');
        shineM.opacity = 0.55 * Math.min(1, shiner.k);
        f.updateWorldMatrix(true, false); shine.matrix.copy(f.matrixWorld); shine.matrixWorldNeedsUpdate = true;
      }
      if (shine) shine.visible = !!shiner;
    },
    get lids() { return lids; }, get shine() { return shine; },
  };
  return fl;
}
