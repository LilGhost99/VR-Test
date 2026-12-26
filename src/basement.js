// THE BASEMENT: how the seventh night ends. The doors start to open on the courtyard, something gives, and the lift goes on down: S1, S2, S3.
// It has no current left. All week you kept the door; now you are the one who has to go out there: across the machine room to the motor, three pulls on the lever, and back.
//   out    the room is dark. The people down there are the ones who never got in (those the hall took come back with their own face: regulars.js). They stand and look at the wall.
//          Nobody moves while you can see it. After the second pull the light dies, and when it is back they have all turned round.
//   run    the motor runs and the lamps stutter. Whoever is behind you moves only in the dark. Get in, press CLOSE. Those between you and the lift only stretch out their arms.
//   rise   up to the courtyard, and the night is won.
// If they get you: TRY AGAIN starts down here, not at the top. The state of the game is 'below' all the while. Tests: tools/basement.py.
import * as THREE from 'three';
import { mat, flat, canvasTex, makeRng, TEX } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { bakeStatic, disposeOwned, COR } from './corridor.js';
import { Paint } from './hall.js';
import { makeHumanoid, idlePose, walkCycle } from './humanoid.js';
import { reachArm } from './player.js';
import { outfit, makeCtx } from './visitors/kit.js';
import { HUMANS } from './visitors/registry.js';
import { audio } from './audio.js';
import { sfx } from './sfx_events.js';
import { GROW } from './room.js';
import { tr } from './platform.js';

export const BELOW = { deep: 3, sink: 7.5, rise: 5, lit: 1.0, dark: 0.45, run: 4.1, first: 1.7, reach: 0.72, pulls: 3 }; // storeys; s down, s up; lamps on / off while you run (s); how fast they are in the dark (m/s); s before it begins; m: they have you
const HX = 3.1, Z0 = -1.12, Z1 = -17.2, H = 3.1, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const WALLS = [[-9, 0.75, -5.25, -4.95], [-0.75, 9, -10.25, -9.95]]; // the two fences: x from, to, z from, to
const THINGS = [[-9, -1.75, -9.4, -7.4], [1.9, 9, -13.8, -11.4], [-9, -2.2, -2.7, -1.2], [-0.95, 0.95, -30, -15.75], [2.35, 9, -9.0, -6.6]]; // boiler, tanks, suitcases, the motor, shelves
const WAY = [[0, -0.6], [0, -2.6], [1.7, -4.3], [1.7, -5.9], [0.1, -7.6], [-1.27, -9.3], [-1.45, -10.9], [0, -13.2], [0, -15.3]]; // round the fences, from the doors to the motor
const LEN = [0]; for (let i = 1; i < WAY.length; i++) LEN.push(LEN[i - 1] + Math.hypot(WAY[i][0] - WAY[i - 1][0], WAY[i][1] - WAY[i - 1][1]));
export const LEVER = new THREE.Vector3(0.62, 1.32, -15.72);
/** The nearest point of the way: metres from the doors, and how far off it. */
export function along(x, z) { let best = 0, d0 = 1e9; for (let i = 1; i < WAY.length; i++) { const [ax, az] = WAY[i - 1], [bx, bz] = WAY[i], dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(ax + dx * k - x, az + dz * k - z); if (d < d0) { d0 = d; best = LEN[i - 1] + (LEN[i] - LEN[i - 1]) * k; } } return [best, d0]; }
export function onWay(s, out = new THREE.Vector3()) { s = clamp(s, 0, LEN[LEN.length - 1]); let i = 1; while (i < WAY.length - 1 && LEN[i] < s) i++; const k = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1]); return out.set(WAY[i - 1][0] + (WAY[i][0] - WAY[i - 1][0]) * k, 0, WAY[i - 1][1] + (WAY[i][1] - WAY[i - 1][1]) * k); }

/** The room. The same interface as a corridor. */
export function buildBasement(seed = 1) {
  const g = new THREE.Group(), r = makeRng(seed), box = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; }, rep = (t, x, y) => { const q = t.clone(); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.repeat.set(x, y); q.needsUpdate = true; q.userData.owned = true; return q; };
  const len = Z0 - Z1, zc = (Z0 + Z1) / 2, wallT = TEX.concrete(0x5a584a, 'w'), wallM = mat({ map: rep(wallT, len / 2.4, 1.2) }), endM = mat({ map: rep(wallT, HX, 1.2) });
  box(mat({ map: rep(TEX.wetConcrete(), HX * 2 / 1.3, len / 1.3), color: 0x9a9684 }), HX * 2, 0.05, len, 0, -0.025, zc); box(mat({ map: rep(TEX.ceiling(), HX * 2 / 1.5, len / 1.5), color: 0x6a675a }), HX * 2, 0.05, len, 0, H + 0.025, zc);
  for (const s of [-1, 1]) { box(wallM, 0.06, H, len, s * (HX + 0.03), H / 2, zc); box(endM, HX - 0.55, H, 0.04, s * (0.55 + (HX - 0.55) / 2), H / 2, Z0); } box(endM, HX * 2, H, 0.06, 0, H / 2, Z1 - 0.03); box(endM, 1.1, H - 2.1, 0.04, 0, 2.1 + (H - 2.1) / 2, Z0);
  // the shaft over it: bare concrete, and which floor you are passing
  for (let k = 1; k < BELOW.deep; k++) { const t = canvasTex(110, 66, (c, w, h) => { c.fillStyle = '#3c3b32'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(150,140,110,0.08)'; c.fillRect((i * 41) % w, (i * 29) % h, 3 + i % 9, 2 + i % 5); } pixelText(c, 'S' + (BELOW.deep - k), w / 2, 20, '#8a2a1a', { align: 'center', scale: 4 }); c.fillStyle = 'rgba(110,40,24,0.5)'; for (const x of [38, 52, 70]) c.fillRect(x, 48, 2, 10 + x % 7); }); t.userData.owned = true; const m = flat({ map: t, color: 0x8a8678 }), p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.56), m); p.position.set(0, k * COR.storey + 1.3, Z0 - 0.35); g.add(p); }
  const shaft = box(mat({ color: 0x2b2a24 }), 4, COR.storey * BELOW.deep - H, 0.1, 0, H + (COR.storey * BELOW.deep - H) / 2, Z0 - 0.45); void shaft;
  const K = new Paint(), rust = 0x6b4630, iron = 0x3f433c, pale = 0x77745f; K.free(0, 0);
  // pipes, everywhere
  for (const [x, y, rad, c] of [[-2.8, 2.8, 0.09, rust], [-2.5, 2.9, 0.05, pale], [2.75, 2.75, 0.12, iron], [2.4, 2.9, 0.05, rust], [0.9, 2.95, 0.06, pale]]) K.cyl(c, rad, len, x, y, zc, Math.PI / 2);
  for (const z of [-3.4, -7, -11.2, -14.6]) { K.b(iron, HX * 2, 0.16, 0.2, 0, H - 0.1, z); K.cyl(rust, 0.05, 2.8, -2.95, 1.4, z + 0.3); }
  // the boiler: a face of a door and two dead gauges
  K.cyl(0x4a4d44, 0.72, 1.9, -2.45, 1.0, -8.4); for (const y of [0.3, 1.0, 1.7]) K.cyl(0x35382f, 0.745, 0.06, -2.45, y, -8.4); K.cyl(rust, 0.14, 1.2, -2.45, 2.5, -8.4); K.b(0x2a2d26, 0.05, 0.42, 0.42, -1.74, 0.75, -8.4); K.b(0x5a2a18, 0.04, 0.3, 0.3, -1.71, 0.75, -8.4); for (const z of [-8.62, -8.18]) K.cyl(0xa09870, 0.07, 0.04, -1.76, 1.35, z, 0, 0, Math.PI / 2);
  // tanks
  for (const z of [-12.0, -13.2]) { K.cyl(0x4e5648, 0.5, 1.7, 2.5, 0.9, z); K.cyl(0x343a30, 0.52, 0.05, 2.5, 0.35, z); K.cyl(0x343a30, 0.52, 0.05, 2.5, 1.45, z); K.cyl(rust, 0.05, 1.2, 2.5, 2.3, z); }
  // what they had with them: suitcases, a pile of them, shoes in pairs along the wall
  const bags = [0x5a3a24, 0x3a4a44, 0x6a4a34, 0x44382c, 0x5a5444, 0x4a2c26]; for (let i = 0; i < 15; i++) { const lay = i % 3 === 0, w = 0.5 + r() * 0.24, h = 0.34 + r() * 0.14, d = 0.17 + r() * 0.06, x = -2.75 + (i % 3) * 0.26 + r() * 0.1, z = -1.45 - Math.floor(i / 3) % 3 * 0.42 - r() * 0.1, y = Math.floor(i / 9) * 0.42; K.b(bags[i % 6], lay ? w : d, lay ? d : h, lay ? h : w, x, y + (lay ? d : h) / 2, z, 0, r() * 0.7 - 0.35, 0); K.b(0x2a2018, 0.03, 0.03, 0.14, x, y + (lay ? d : h) + 0.012, z); }
  for (let i = 0; i < 11; i++) { const z = -5.9 - i * 0.33, x = i < 5 ? -2.95 : 2.2; for (const o of [-0.05, 0.05]) K.b(i % 3 ? 0x2a2620 : 0x5a3a2a, 0.2, 0.07, 0.075, x, 0.035, z + o + (i > 4 ? 1.2 : 0)); }
  // shelves
  for (const y of [0.35, 0.95, 1.55, 2.15]) K.b(0x4a4a3e, 0.6, 0.03, 2.3, 2.72, y, -7.8); for (const z of [-6.68, -8.92]) for (const x of [2.44, 3.0]) K.b(iron, 0.05, 2.3, 0.05, x, 1.15, z); for (let i = 0; i < 16; i++) { const h = 0.16 + r() * 0.26; K.b([0x6a5a40, 0x4c5648, 0x5a4434, 0x77705a][i % 4], 0.3 + r() * 0.16, h, 0.2 + r() * 0.14, 2.72, [0.365, 0.965, 1.565][i % 3] + h / 2, -6.95 - (i % 6) * 0.34 - r() * 0.05, 0, r() - 0.5, 0); }
  // the motor: a flywheel, a belt, its bed, and the switchboard with the lever
  K.b(0x35382f, 1.7, 0.3, 1.1, 0, 0.15, -16.5); K.cyl(0x4b5a4c, 0.42, 1.0, -0.1, 0.75, -16.5, 0, 0, Math.PI / 2); for (const x of [-0.45, -0.2, 0.05, 0.3]) K.cyl(0x384438, 0.445, 0.05, x, 0.75, -16.5, 0, 0, Math.PI / 2); K.b(0x5b6a58, 0.4, 0.26, 0.4, -0.1, 1.24, -16.5); K.cyl(rust, 0.05, 2, -0.1, 2.2, -16.5);
  K.b(0x2d302a, 0.42, 1.25, 0.12, 0.62, 1.3, -15.86); K.b(0x4a4e44, 0.36, 1.18, 0.02, 0.62, 1.3, -15.79); for (const y of [1.02, 1.62]) for (const x of [0.54, 0.7]) K.b(0xa07a3a, 0.03, 0.07, 0.05, x, y, -15.76); K.cyl(0x9a9270, 0.08, 0.03, 0.62, 1.78, -15.77, Math.PI / 2); K.b(iron, 0.06, 0.7, 0.06, 0.62, 0.35, -15.86);
  const M = new THREE.Mesh(K.geo(), mat({ vertexColors: true })); g.add(M);
  // two fences you can see through
  const net = canvasTex(32, 32, (c) => { c.clearRect(0, 0, 32, 32); c.fillStyle = '#8a8874'; for (let i = 0; i < 32; i++) { c.fillRect(i, i, 2, 1); c.fillRect(31 - i, i, 2, 1); } }); net.wrapS = net.wrapT = THREE.RepeatWrapping; net.userData.owned = true; const F = new Paint(); F.free(0, 0);
  for (const [a, b, z] of [[-HX, 0.75, -5.1], [-0.75, HX, -10.1]]) { const w = b - a, m = mat({ map: rep(net, w * 3.2, 2.3 * 3.2), alphaTest: 0.5, side: THREE.DoubleSide }), p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.3), m); p.position.set((a + b) / 2, 1.2, z); g.add(p); for (let x = a + 0.03; x <= b; x += (w - 0.06) / 3) F.b(0x55584c, 0.05, 2.4, 0.05, x, 1.2, z); for (const y of [0.06, 2.37]) F.b(0x55584c, w, 0.05, 0.04, (a + b) / 2, y, z); }
  g.add(new THREE.Mesh(F.geo(), mat({ vertexColors: true })));
  // water on the floor, and what somebody wrote where only the light of the motor gets to
  const wet = new THREE.MeshBasicMaterial({ color: 0x9aa890, transparent: true, opacity: 0.07, depthWrite: false }); for (const [x, z, w, d] of [[1.4, -6.6, 1.7, 1.3], [-1.6, -12.4, 1.9, 1.5], [0.4, -2.9, 1.2, 0.8]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.5, 9), wet); p.rotation.x = -Math.PI / 2; p.scale.set(w, d, 1); p.position.set(x, 0.012, z); g.add(p); }
  const words = canvasTex(150, 44, (c, w, h) => { c.clearRect(0, 0, w, h); const t = tr(['YOU LEFT', 'US HERE'], ['AQUÍ NOS', 'DEJASTE']); t.forEach((q, i) => { pixelText(c, q, w / 2 + (i ? 5 : -4), 5 + i * 20, '#5a1a10', { align: 'center', scale: 2 }); pixelText(c, q, w / 2 + (i ? 5 : -4), 4 + i * 20, '#8c2a18', { align: 'center', scale: 2 }); }); for (const x of [31, 58, 84, 112]) { c.fillStyle = 'rgba(120,34,20,0.8)'; c.fillRect(x, 16 + x % 5, 1, 9 + x % 13); } }); words.userData.owned = true; const W = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.05), mat({ map: words, transparent: true })); W.position.set(-0.3, 2.35, Z1 + 0.012); g.add(W);
  // moving things: lever, flywheel, two lamps
  const owned = bakeStatic(g); const lever = new THREE.Group(); lever.position.set(LEVER.x, 1.02, LEVER.z - 0.02); const paintM = mat({ vertexColors: true, emissive: 0x3a1008 }), L = new Paint(); L.free(0, 0); L.b(0xb08a40, 0.03, 0.56, 0.02, -0.08, 0.28, 0.03); L.b(0xb08a40, 0.03, 0.56, 0.02, 0.08, 0.28, 0.03); L.b(0x8c2a18, 0.24, 0.05, 0.05, 0, 0.58, 0.04); L.cyl(0xa83a22, 0.026, 0.16, 0, 0.67, 0.06, 0.5); lever.add(new THREE.Mesh(L.geo(), paintM)); g.add(lever);
  const wheel = new THREE.Group(), Q = new Paint(); Q.free(0, 0); wheel.position.set(-0.78, 0.8, -16.5); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; Q.b(i % 2 ? 0x6a3a22 : 0x4e4a3c, 0.09, 0.24, 0.09, 0, Math.cos(a) * 0.55, Math.sin(a) * 0.55, a + Math.PI / 2); if (i % 4 === 0) Q.b(0x57564a, 0.05, 0.54, 0.05, 0, Math.cos(a) * 0.27, Math.sin(a) * 0.27, a); } wheel.add(new THREE.Mesh(Q.geo(), mat({ vertexColors: true }))); g.add(wheel);
  const bulbM = [0, 1, 2].map(() => flat({ color: 0x3a2a18 })), bulbs = [[0, 2.55, -1.42], [0.9, 2.62, -7.6], [0, 2.7, -14.9]]; bulbs.forEach(([x, y, z], i) => { const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), bulbM[i]); b.position.set(x, y, z); g.add(b); }); const pilotM = flat({ color: 0xff3018 }), pilot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), pilotM); pilot.position.set(LEVER.x, 1.9, LEVER.z - 0.05); g.add(pilot);
  const lightSpecs = [{ x: 0, y: 2.55, z: -1.42, color: 0xffc890, base: 1.5, k: 1 }, { x: 0.9, y: 2.5, z: -7.6, color: 0xffb070, base: 1.6, k: 1 }, { x: 0.1, y: 2.2, z: -14.7, color: 0xc84020, base: 1.9, k: 1 }], warm = lightSpecs.map((q) => q.color);
  let t = 0, spin = 0, turn = 0, blaze = 0, all = 1, own = [lever, wheel, pilot];
  const api = { group: g, theme: { name: 'basement', fog: 0x0a0a08, haze: 0.1, ceilH: H }, lightSpecs, height: H, power: 1, lever, floor: 0, solids: [], setPower() {}, setTall() {},
    /** k: all the lamps at once (0 dark); on: the motor feeds them. */
    lamps(k, on) { all = k; blaze = on ? 1 : 0; },
    /** 0 up .. 1 down. */
    pull(k) { lever.rotation.x = k * 1.9; },
    motor(v) { spin = v; },
    update(dt) { t += dt; const f = [1, Math.sin(t * 23) * Math.sin(t * 3.7) > 0.55 ? 0.25 : 1, 0.75 + 0.25 * Math.sin(t * 2.2)]; lightSpecs.forEach((q, i) => { q.k = all * (blaze ? 1 : f[i]); q.base = blaze ? [2.8, 3.4, 3.2][i] : [1.5, 1.6, 1.9][i]; q.color = blaze ? 0xf0ead0 : warm[i]; bulbM[i].color.setHex(blaze ? 0xfff4d0 : warm[i]).multiplyScalar(0.12 + 0.88 * q.k); }); turn += (spin * 14 - turn) * Math.min(1, dt * 1.2); wheel.rotation.x += turn * dt; pilotM.color.setHex(blaze ? 0x58c03a : Math.sin(t * 5) > 0 ? 0xff3018 : 0x4a1008); },
    dispose() { g.removeFromParent(); disposeOwned(owned); for (const o of own) o.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } }); own = []; } };
  return api;
}

/** game.below: { stage, active, sink(), update(dt), close(), select(ray), grab(p), clamp(head), retry(), drop() } */
export function createBelow({ game, elev, camera, scene, haptics, events, crew, flash, mirror, place, speed }) {
  let S = null, cast = []; const eye = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), DEEP = COR.storey * BELOW.deep;
  const see = () => { camera.updateMatrixWorld(); camera.getWorldPosition(eye); camera.getWorldDirection(dir); }, say = (en, es, s = 3) => events.tip(tr(en, es), s, true);
  const snd = (p, gain, f) => { if (audio.ready) f(audio.at(p, gain), audio.now); };
  const drip = () => snd(v.set((Math.random() - 0.5) * 5, 0.1, -3 - Math.random() * 12), 0.8, (o, n) => { audio._tone(o, n, 0.09, { type: 'sine', f: 1100 + Math.random() * 700, f2: 600, vol: 0.12, a: 0.001 }); }), whisper = (p) => audio.whisper && audio.whisper(p.clone(), 1);
  const pull = (p, k) => snd(p, 1.6, (o, n) => { audio._noise(o, n, 0.06, { type: 'bandpass', f: 1400, q: 2, a: 0.001, vol: 1 }); for (let i = 0; i < 3 + k * 2; i++) audio._tone(o, n + 0.12 + i * 0.17, 0.16, { type: 'sawtooth', f: 34 + i * 3 + k * 6, f2: 28, vol: 0.2, a: 0.02 }); audio._noise(o, n + 0.1, 0.5, { f: 180, a: 0.05, vol: 0.7 }); });

  // ---------------------------------------------------------------- the ones who stand there: [x, z, which way they look]
  const SPOTS = [[2.72, -3.1, 1.57], [-1.1, -4.35, 3.0], [2.62, -5.75, 1.5], [-0.75, -6.1, 3.1], [0.75, -9.2, 3.2], [-0.3, -11.1, 3.2], [-2.75, -12.9, -1.57], [1.35, -12.6, 1.7], [-2.3, -15.5, -2.6]];
  function people() {
    const at = S.room.group, r = makeRng((game.seed ^ 0x5b1) >>> 0); for (let i = 0; i < 6; i++) r(); const lost = (game.regulars ? game.regulars.list : []).filter((q) => q.fate === 'taken').slice(0, 3);
    SPOTS.forEach(([x, z, ry], i) => {
      const o = outfit(makeRng((game.seed + 977 * i) >>> 0), { skin: [0x9f9680, 0x8d8672, 0xa39a86][i % 3], wear: null }), old = lost[i] && HUMANS.find((q) => q.id === lost[i].id), inst = old && old.build(makeCtx(makeRng(lost[i].seed))), h = inst && inst.h ? inst.h : makeHumanoid(o); h.face.frozen = h.face.locked = true;
      h.face.draw((g, w) => { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const q of [w / 2 - 6, w / 2 + 6]) { p('#4a3f32', q - 4, 13, 8, 8); p('#0c0a07', q - 3, 14, 6, 6); p('#d8d2b4', q, 16, 1, 1); } p('#1a0f0a', w / 2 - 4, 26, 8, 7); p('#0c0a07', w / 2 - 3, 27, 6, 6); });
      const R = inst && inst.h ? inst.object : h.root; R.visible = false; at.add(R); R.position.set(x, 0, z); R.rotation.y = ry; R.updateMatrixWorld(true); const D = mirror().double(R, h.face.mesh); at.add(D.group); for (const m of D.group.children) if (m.material.color && m.material.isMeshLambertMaterial) m.material.color.setScalar(1.5);
      cast.push({ h, D, R, x, z, ry, s: 0, off: 0, turn: 0, head: 0, arms: 0, ph: r() * 9, t: r() * 20, chase: false, k: 0.9 + r() * 0.25 });
    });
  }
  const freeOne = (c) => { c.D.dispose(); c.R.removeFromParent(); c.R.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k of ['map', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }); };
  function empty() { for (const c of cast) freeOne(c); cast = []; }
  function pose(c, dt, moving) {
    const h = c.h, R = c.R; if (moving) { c.ph += dt * 11; walkCycle(h, c.ph, 1.15, { armSwing: 0.1 }); } else idlePose(h, c.t, 0.25);
    const want = Math.atan2(eye.x - c.x, eye.z - c.z), d = Math.atan2(Math.sin(want - c.ry), Math.cos(want - c.ry)); R.position.set(c.x, 0, c.z); R.rotation.y = c.ry + d * c.turn; const rest = d * (1 - c.turn); h.head.rotation.set(0.14 * (1 - c.head), clamp(rest, -2.6, 2.6) * c.head, 0.2 * c.head * (c.off < 0 ? 1 : -1), 'YXZ');
R.updateMatrixWorld(true); if (c.arms > 0.3) { const dx = eye.x - c.x, dz = eye.z - c.z, l = Math.hypot(dx, dz) || 1; for (const [q, sd] of [['L', -1], ['R', 1]]) reachArm(h, q, v.set(c.x + dx / l * 0.52 * c.arms + dz / l * 0.15 * sd, 1.32 + 0.05 * Math.sin(c.ph + sd), game.doorT < 0.9 || S.stage === 'shut' ? Math.min(-1.2, c.z + dz / l * 0.52 * c.arms - dx / l * 0.15 * sd) : c.z + dz / l * 0.52 * c.arms - dx / l * 0.15 * sd)); } R.updateMatrixWorld(true);
  }

  const to = (st) => { S.stage = st; S.t = 0; };
  function swap(room) { // which of the two is the storey the game knows
    const other = game.corridor === room ? game.nextCorridor : game.corridor; game.corridor = room; game.nextCorridor = other; scene.fog.color.setHex(room.theme.fog); scene.background.setHex(room.theme.fog);
  }
  function caught(c) { const o = new THREE.Group(), h = c.h; cast = cast.filter((q) => q !== c); c.D.dispose(); c.R.removeFromParent(); o.add(c.R); c.R.visible = true; c.R.position.set(0, 0, 0); c.R.rotation.set(0, 0, 0); S.over = true; game.setPower(1); audio.setMoving(false);
    game.attackFrom({ name: 'The ones you left', hint: 'They only move in the dark. Pull, run, and shut the doors.' }, { object: o, h, update(dt, s) { idlePose(h, 0); h.head.rotation.set(0.1, 0, 0.3 * Math.sin((s.scareT || 0) * 14), 'YXZ'); for (const [a, q] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.5, 0, q * 0.3); a.elbow.rotation.x = -0.3; } } }, new THREE.Vector3(c.x, 0, c.z)); }

  const A = {
    get active() { return !!S; }, get stage() { return S && S.stage; }, get state() { return S; }, get cast() { return cast; }, get room() { return S && S.room; },
    /** You can walk out there. */
    get walk() { return !!S && ['out', 'run'].includes(S.stage) && game.doorT > 0.9; },
    /** At the lobby, instead of the courtyard. */
    sink() { game.setState('below'); S = { stage: 'lobby', t: 0, pulls: 0, lever: 0, want: 0, room: null, dark: false, c: 0, told: 0, drip: 1 }; elev.setDisplay('1'); game.doorTarget = 0; },
    build() { const room = buildBasement(game.seed); scene.add(room.group); S.room = room; if (game.nextCorridor) game.nextCorridor.dispose(); game.nextCorridor = room; people(); },
    /** Straight to the bottom, doors shut (after dying there, and for tests). */
    retry() {
      empty(); if (S && S.room && S.room !== game.corridor && S.room !== game.nextCorridor) S.room.dispose(); S = { stage: 'lobby', t: 0, pulls: 0, lever: 0, want: 0, room: null, dark: false, c: 0, told: 0, drip: 1, again: true }; if (game.nextCorridor) { game.nextCorridor.dispose(); game.nextCorridor = null; } A.build(); const old = game.corridor; swap(S.room); if (old && old !== S.room) old.dispose(); game.nextCorridor = null; S.room.group.position.y = 0;
      game.setState('below'); game.doorT = game.doorTarget = 0; elev.setDoor(0); place(); game.floor = 1; elev.setDisplay('S3'); game.setPower(0.35); for (const p of game.passengers) p.inst.object.visible = true; flash.charge = Math.max(flash.charge, 0.8); audio.setMoving(false); to('stop');
    },
    update(dt) {
      if (!S || S.over || game.state !== 'below') return; S.t += dt; S.c += dt; see(); const st = S.stage, room = S.room;
      if (st === 'lobby') { // nearly home
        if (S.t > 0.7 && !S.crack) { S.crack = true; audio.door(); game.doorTarget = 0.16; } if (S.t > 1.7 && game.doorTarget > 0) { game.doorTarget = 0; sfx.jam(v.set(0, 1.4, -1)); game.doorShake = 0.4; haptics.play('jam'); } if (S.t > 2.3 && S.t - dt <= 2.3) { sfx.stop(); game.setPower(0.3); game.fearPulse = 0.6; elev.setDisplay('?'); }
        if (S.t > 3.2 && !room) A.build(); if (S.t > 3.5) { room.group.position.y = -DEEP; to('sink'); audio.setMoving(true); audio.thunk(); haptics.play('liftStart'); audio.setDread(0.5); }
      } else if (st === 'sink') {
        const u = clamp(S.t / BELOW.sink), s = DEEP * (0.5 - 0.5 * Math.cos(Math.PI * u)); if (!S.swapped) { game.corridor.group.position.y = s; if (s > COR.storey * 0.6) { S.swapped = true; const up = game.corridor; swap(room); up.dispose(); game.nextCorridor = null; } } room.group.position.y = s - DEEP; game.setPower(Math.sin(S.t * 19) * Math.sin(S.t * 4.3) > 0.7 ? 0.08 : 0.3);
        const f = Math.min(BELOW.deep, Math.round(s / COR.storey)); if (f !== S.f) { S.f = f; elev.setDisplay(f ? 'S' + f : '1', '▼'); if (f) audio.passFloor(); }
        if (u >= 1) { room.group.position.y = 0; audio.setMoving(false); audio.thunk(); haptics.play('liftStop'); game.doorShake = 0.4; elev.setDisplay('S' + BELOW.deep); game.setPower(0.35); flash.charge = Math.max(flash.charge, 0.8); to('stop'); }
      } else if (st === 'stop') { if (S.t > 1.3 && game.doorTarget === 0) { audio.door(); game.doorTarget = 1; } if (game.doorT >= 1) { game.exploring = true; to('out'); const p = game.passengers.find((q) => q.state === 'standing' && q.crew); if (p && crew.say) crew.say(p.inst, tr('YOU ARE NOT LEAVING US HERE?', '¿NO NOS VAS A DEJAR AQUÍ, VERDAD?'), { hold: 3 }); } }
      else if (st === 'out') {
        S.drip -= dt; if (S.drip < 0) { S.drip = 0.6 + Math.random() * 2.6; drip(); if (Math.random() < 0.25 && cast.length) whisper(v.set(cast[Math.floor(Math.random() * cast.length)].x, 1.5, -8)); }
        if (S.told === 0 && S.t > (game.passengers.length && !S.again ? 4 : 1)) { S.told = 1; say('START THE MOTOR. FAR END', 'PRENDE EL MOTOR. AL FONDO', 4); }
        S.lever += (S.want - S.lever) * Math.min(1, dt * (S.want ? 14 : 5)); room.pull(S.lever); if (S.want && S.lever > 0.96) { S.want = 0; S.pulls++; const p = LEVER.clone(); pull(p, S.pulls); sfx.clip(p, true); haptics.play('shutHard'); if (S.pulls === 2) { S.dark = 1.15; audio.lightPop(); } if (S.pulls >= BELOW.pulls) { S.want = 1; to('run'); room.motor(1); audio.setMoving(true); sfx.go(); audio.setDread(0.8); S.on = true; S.beat = BELOW.first; room.lamps(1, true); game.fearPulse = 0.6; for (const c of cast) { c.turn = Math.max(c.turn, 0.15); [c.s] = along(c.x, c.z); c.chase = c.s > along(eye.x, eye.z)[0] + 1.2; onWay(c.s, v); c.off = c.x - v.x; } } }
        if (S.dark > 0) { S.dark -= dt; const on = S.dark <= 0; room.lamps(on ? 1 : 0, false); if (!S.turned && S.dark < 0.5) { S.turned = true; for (const c of cast) c.head = 1; } if (on) { audio.lightPop(); snd(v.set(0, 1.5, -11), 2.4, (o, n) => { for (let i = 0; i < 8; i++) audio._noise(o, n + i * 0.03, 0.035, { type: 'bandpass', f: 900 + (i * 577) % 1500, q: 4, a: 0.001, vol: 1 }); }); game.fearPulse = 0.5; haptics.play('jam'); } }
        for (const c of cast) { // before that: only the one you have just walked past, and only behind your back
          const d = Math.hypot(c.x - eye.x, c.z - eye.z), ahead = ((c.x - eye.x) * dir.x + (c.z - eye.z) * dir.z) / Math.max(0.1, d); if (!S.turned && d < 2.6 && ahead < 0.1) c.head = Math.min(1, c.head + dt * 0.8); }
      } else if (st === 'run') {
        S.lever += (1 - S.lever) * Math.min(1, dt * 10); room.pull(S.lever); S.beat -= dt; if (S.beat <= 0) { S.on = !S.on; S.beat = S.on ? BELOW.lit * (0.75 + Math.random() * 0.5) : BELOW.dark * (0.85 + Math.random() * 0.3); room.lamps(S.on ? 1 : 0, true); if (S.on) audio.lightPop(); haptics.play('touch', 'both'); }
        if (S.t > 0.25 && S.told < 2) { S.told = 2; say('RUN!', '¡CORRE!', 2.2); const p = game.passengers.find((q) => q.state === 'standing' && q.crew); if (p && crew.say) crew.say(p.inst, tr('RUN! RUN!', '¡CÓRRELE! ¡CÓRRELE!'), { hold: 2 }); }
        const [me] = along(eye.x, eye.z), inside = eye.z > -0.95, k = speed(); let near = 9; if (me < (S.best ?? 99) - 0.5) { S.best = me; S.idle = 0; } else S.idle = (S.idle || 0) + dt; // (you stand there: everybody comes)
        for (const c of cast) {
          c.head = 1; c.arms = Math.min(1, c.arms + dt * 2); const d = Math.hypot(c.x - eye.x, c.z - eye.z); if (!c.chase) { if (!S.on) c.turn = Math.min(1, c.turn + dt * 3); if (c.s > me + 2.5 || (S.idle > 4.5 && !inside)) c.chase = true; } // (once you have passed them)
          if (c.chase && !S.on && S.t > BELOW.first) { c.go = true; c.turn = Math.min(1, c.turn + dt * 6); const gap = Math.abs(c.s - me), v0 = BELOW.run * c.k * k * clamp(gap / 2.6, 0.5, 1.7), lim = game.doorT < 0.9 || inside ? 1.0 + Math.abs(c.off) * 0.3 : 0, aim = Math.max(lim, me); // (near ones slower, far ones faster: at a run they stay a few steps behind)
            c.s += clamp(aim - c.s, -v0 * dt, v0 * dt); c.off *= Math.max(0, 1 - dt * 1.6); if (Math.abs(c.off) < 0.22) c.off += (c.ph % 2 > 1 ? 1 : -1) * dt * 0.4; onWay(c.s, v); const own = inside ? 0 : smooth(1.6, 0.4, gap), nx = v.x + c.off + (eye.x - v.x - c.off) * own, nz = v.z + (eye.z - v.z) * own, lx = nx - c.x, lz = nz - c.z, l = Math.hypot(lx, lz), m = Math.min(l, (v0 + 0.8) * dt); if (l > 1e-3) { c.x += lx / l * m; c.z += lz / l * m; } if (Math.random() < dt * 7) audio.step(v.set(c.x, 0, c.z), 0.7); } else c.go = false;
          if (c.chase) near = Math.min(near, d); if (c.chase && !S.on && S.t > BELOW.first && d < BELOW.reach && game.doorT > 0.35) { caught(c); return; } }
        audio.setPresence(clamp(1.4 - near / 4)); if (inside) { S.in = (S.in || 0) + dt; if (S.in > 1.4 && game.doorTarget === 1 && !S.told3) { S.told3 = true; say('SHUT THEM!', '¡CIERRA!', 2); } if (S.in > 7 && game.doorTarget === 1 && cast.length) { const c = cast.filter((q) => q.chase).sort((a, b) => a.s - b.s)[0]; if (c) { caught(c); return; } } } else S.in = 0;
        if (game.doorTarget === 0 && game.doorT <= 0) { game.exploring = false; room.lamps(0, true); audio.lightPop(); to('shut'); S.hits = 0; audio.setPresence(0.6); }
      } else if (st === 'shut') { // they are at the glass
        if (S.t > 0.8 && !S.faces) { S.faces = true; const l = cast.slice().sort((a, b) => a.s - b.s).slice(0, 4), X = [-0.3, 0.3, -0.72, 0.72]; l.forEach((c, i) => { c.x = X[i]; c.z = i < 2 ? -1.52 : -1.95; c.turn = c.head = 1; c.arms = 1; }); room.lamps(1, true); audio.lightPop(); game.fearPulse = 0.9; haptics.play('jam'); audio.bang(v.set(0.3, 1.4, -1.1)); game.doorShake = 0.5; }
        if (S.faces && S.hits < 3 && S.t > 1.3 + S.hits * 0.42) { S.hits++; audio.bang(v.set(S.hits % 2 ? -0.3 : 0.3, 1.4, -1.1)); game.doorShake = 0.4; haptics.play('shutHard'); }
        if (S.t > 2.9) { room.lamps(0.0, true); game.setPower(1); audio.setMoving(true); audio.thunk(); haptics.play('liftStart'); audio.setPresence(0); audio.setDread(0.1); const up = game.makeCorridorFor(1); up.group.position.y = DEEP; if (up.setTall) up.setTall(false); game.nextCorridor = up; S.f = -1; to('rise'); }
      } else if (st === 'rise') {
        const u = clamp(S.t / BELOW.rise), s = DEEP * (0.5 - 0.5 * Math.cos(Math.PI * u)); if (game.nextCorridor) { game.nextCorridor.group.position.y = DEEP - s; if (s > DEEP - COR.storey * 0.6) { empty(); const up = game.nextCorridor; swap(up); if (up.setTall) up.setTall(true); room.dispose(); game.nextCorridor = null; } else room.group.position.y = -s; } else game.corridor.group.position.y = DEEP - s;
        const f = BELOW.deep - Math.min(BELOW.deep, Math.round(s / COR.storey)); if (f !== S.f) { S.f = f; elev.setDisplay(f ? 'S' + f : '1', f ? '▲' : ''); }
        if (u >= 1) { game.corridor.group.position.y = 0; S = null; audio.setMoving(false); audio.ding(); audio.thunk(); haptics.play('liftStop'); game.setState('opening'); game.doorTarget = 1; audio.door(); return; }
      }
      if (S && S.room && S.stage !== 'rise') for (const c of cast) { pose(c, dt, !!c.go && !S.on); c.D.group.visible = Math.abs(S.room.group.position.y) < 3; }
    },
    /** CLOSE. True when it does something. */
    close() { if (S && S.stage === 'run' && game.doorTarget === 1 && eye.z > -0.95) { game.doorTarget = 0; return true; } return false; },
    /** The lever, from afar (tap, click, trigger) or with the hand on it. */
    select(ray) { if (!S || S.stage !== 'out' || S.want || S.dark > 0) return false; see(); if (Math.hypot(eye.x - LEVER.x, eye.z - LEVER.z) > 2.3 || ray.ray.distanceToPoint(v.copy(LEVER)) > 0.42) return false; S.want = 1; sfx.strain(LEVER.clone()); haptics.play('strain', 'both'); return true; },
    grab(p) { if (!S || S.stage !== 'out' || S.want || S.dark > 0 || p.distanceTo(v.set(LEVER.x, 1.6, LEVER.z)) > 0.32) return false; S.want = 1; sfx.strain(LEVER.clone()); return true; },
    /** Where the head may be. */
    clamp(h) {
      let { x, z } = h; if (z > -1.35) { const lim = z > -0.83 ? 0.78 + GROW : 0.4; if (z > -1.25 || Math.abs(x) < 0.9) x = clamp(x, -lim, lim); else z = -1.36; z = Math.min(0.82 + GROW, z); } else { x = clamp(x, -HX + 0.28, HX - 0.28); if (z > -1.45 && Math.abs(x) > 0.42) z = -1.45; z = Math.max(Z1 + 0.3, z); }
      const m = 0.24; for (const [a, b, c, d] of [...WALLS, ...THINGS]) if (x > a - m && x < b + m && z > c - m && z < d + m) { const q = [x - (a - m), b + m - x, z - (c - m), d + m - z], i = q.indexOf(Math.min(...q)); if (i === 0) x = a - m; else if (i === 1) x = b + m; else if (i === 2) z = c - m; else z = d + m; } if (z < -1.45) { x = clamp(x, -HX + 0.28, HX - 0.28); z = Math.max(Z1 + 0.3, z); } return [x, z];
    },
    /** Everything put away (menu, another night). */
    drop() { empty(); if (S && S.room && S.room !== game.corridor && S.room !== game.nextCorridor) S.room.dispose(); S = null; },
  };
  return A;
}
