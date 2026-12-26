// THE BASEMENT: how the seventh night ends. The doors start to open on the courtyard, something gives, and the lift goes on down: S1, S2, S3.
// It has no current left. All week you kept the door; now you are the one who has to go out there: across the machine room to the motor, three pulls on the lever, and back.
//   out    the room is dark. The people down there are the ones who never got in (those the hall took come back with their own face: regulars.js). They stand and look at the wall.
//          Nobody moves while you can see it. After the second pull the light dies, and when it is back they have all turned round.
//   run    the motor runs and the lamps stutter. Whoever is behind you moves only in the dark. Everybody has a pace and a way of their own: some run, some limp, some crawl, and no two stand on one spot.
//          On the way something is thrown at you out of the dark (jump: from behind a sheet, round the boiler, down from the pipes). It frightens, it does not hold you.
//   gate   a rolling grille hangs over the last stretch, held up by one red padlock. Get past it, turn round and shoot the lock: it comes down in front of them. It lasts a few seconds.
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

export const BELOW = { deep: 3, sink: 7.5, rise: 5, lit: 1.0, dark: 0.45, run: 4.1, first: 1.7, reach: 0.72, pulls: 3, grace: 6.4, hold: 9 }; // storeys; s down, s up; lamps on / off while you run (s); how fast they are in the dark (m/s); s before it begins; m: they have you; s to turn round and shoot once you are past the grille; s it holds them
const HX = 3.1, Z0 = -1.12, Z1 = -27.2, D = -10, H = 3.1, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const GATE = { z: -6, x: 1.02, h: 2.36, lock: new THREE.Vector3(0, 2.06, -5.86) }; // the grille: where, half its width, how high it goes
const WALLS = [[-9, 0.75, -15.25, -14.95], [-0.75, 9, -20.25, -19.95], [-9, -GATE.x, -6.12, -5.88], [GATE.x, 9, -6.12, -5.88]]; // the two fences and the wall with the grille: x from, to, z from, to
const SHEETS = [[-1.95, -8.1, 1.8], [1.95, -9.6, 1.8], [-2.0, -11.1, 1.7], [1.9, -12.5, 1.7]]; // washing on lines, either side of the way: x, z, width
const THINGS = [[-9, -1.75, -19.4, -17.4], [1.9, 9, -23.8, -21.4], [-9, -2.2, -2.7, -1.2], [-0.95, 0.95, -40, -25.75], [2.35, 9, -19.0, -16.6], [2.5, 9, -4.4, -2.8], [2.42, 9, -7.8, -6.6], ...SHEETS.map(([x, z, w]) => [x < 0 ? -9 : x - w / 2, x < 0 ? x + w / 2 : 9, z - 0.04, z + 0.04])]; // boiler, tanks, suitcases, the motor, shelves
const WAY = [[0, -0.6], [0, -13.1], [1.7, -14.3], [1.7, -15.9], [0.1, -17.6], [-1.27, -19.3], [-1.45, -20.9], [0, -23.2], [0, -25.3]]; // from the doors to the motor
const LEN = [0]; for (let i = 1; i < WAY.length; i++) LEN.push(LEN[i - 1] + Math.hypot(WAY[i][0] - WAY[i - 1][0], WAY[i][1] - WAY[i - 1][1]));
export const LEVER = new THREE.Vector3(0.62, 1.32, -25.72);
/** Out of everything that stands there. m: how thick you are. */
function free(x, z, m, down) { for (const [a, b, c, d] of down ? [...WALLS, ...THINGS, [-GATE.x, GATE.x, -6.06, -5.94]] : [...WALLS, ...THINGS]) if (x > a - m && x < b + m && z > c - m && z < d + m) { const q = [x - (a - m), b + m - x, z - (c - m), d + m - z], i = q.indexOf(Math.min(...q)); if (i === 0) x = a - m; else if (i === 1) x = b + m; else if (i === 2) z = c - m; else z = d + m; } return [x, z]; }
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
  for (const z of [-3.4, -8.8, -12.8, -17, -21.2, -24.6]) { K.b(iron, HX * 2, 0.16, 0.2, 0, H - 0.1, z); K.cyl(rust, 0.05, 2.8, -2.95, 1.4, z + 0.3); }
  room(K, r, g);
  K.free(0, D);
  // the boiler: a face of a door and two dead gauges
  K.cyl(0x4a4d44, 0.72, 1.9, -2.45, 1.0, -8.4); for (const y of [0.3, 1.0, 1.7]) K.cyl(0x35382f, 0.745, 0.06, -2.45, y, -8.4); K.cyl(rust, 0.14, 1.2, -2.45, 2.5, -8.4); K.b(0x2a2d26, 0.05, 0.42, 0.42, -1.74, 0.75, -8.4); K.b(0x5a2a18, 0.04, 0.3, 0.3, -1.71, 0.75, -8.4); for (const z of [-8.62, -8.18]) K.cyl(0xa09870, 0.07, 0.04, -1.76, 1.35, z, 0, 0, Math.PI / 2);
  // tanks
  for (const z of [-12.0, -13.2]) { K.cyl(0x4e5648, 0.5, 1.7, 2.5, 0.9, z); K.cyl(0x343a30, 0.52, 0.05, 2.5, 0.35, z); K.cyl(0x343a30, 0.52, 0.05, 2.5, 1.45, z); K.cyl(rust, 0.05, 1.2, 2.5, 2.3, z); }
  // what they had with them: suitcases, a pile of them, shoes in pairs along the wall
  K.free(0, 0);
  const bags = [0x5a3a24, 0x3a4a44, 0x6a4a34, 0x44382c, 0x5a5444, 0x4a2c26]; for (let i = 0; i < 15; i++) { const lay = i % 3 === 0, w = 0.5 + r() * 0.24, h = 0.34 + r() * 0.14, d = 0.17 + r() * 0.06, x = -2.75 + (i % 3) * 0.26 + r() * 0.1, z = -1.45 - Math.floor(i / 3) % 3 * 0.42 - r() * 0.1, y = Math.floor(i / 9) * 0.42; K.b(bags[i % 6], lay ? w : d, lay ? d : h, lay ? h : w, x, y + (lay ? d : h) / 2, z, 0, r() * 0.7 - 0.35, 0); K.b(0x2a2018, 0.03, 0.03, 0.14, x, y + (lay ? d : h) + 0.012, z); }
  K.free(0, D); for (let i = 0; i < 11; i++) { const z = -5.9 - i * 0.33, x = i < 5 ? -2.95 : 2.2; for (const o of [-0.05, 0.05]) K.b(i % 3 ? 0x2a2620 : 0x5a3a2a, 0.2, 0.07, 0.075, x, 0.035, z + o + (i > 4 ? 1.2 : 0)); }
  // shelves
  for (const y of [0.35, 0.95, 1.55, 2.15]) K.b(0x4a4a3e, 0.6, 0.03, 2.3, 2.72, y, -7.8); for (const z of [-6.68, -8.92]) for (const x of [2.44, 3.0]) K.b(iron, 0.05, 2.3, 0.05, x, 1.15, z); for (let i = 0; i < 16; i++) { const h = 0.16 + r() * 0.26; K.b([0x6a5a40, 0x4c5648, 0x5a4434, 0x77705a][i % 4], 0.3 + r() * 0.16, h, 0.2 + r() * 0.14, 2.72, [0.365, 0.965, 1.565][i % 3] + h / 2, -6.95 - (i % 6) * 0.34 - r() * 0.05, 0, r() - 0.5, 0); }
  // the motor: a flywheel, a belt, its bed, and the switchboard with the lever
  K.b(0x35382f, 1.7, 0.3, 1.1, 0, 0.15, -16.5); K.cyl(0x4b5a4c, 0.42, 1.0, -0.1, 0.75, -16.5, 0, 0, Math.PI / 2); for (const x of [-0.45, -0.2, 0.05, 0.3]) K.cyl(0x384438, 0.445, 0.05, x, 0.75, -16.5, 0, 0, Math.PI / 2); K.b(0x5b6a58, 0.4, 0.26, 0.4, -0.1, 1.24, -16.5); K.cyl(rust, 0.05, 2, -0.1, 2.2, -16.5);
  K.b(0x2d302a, 0.42, 1.25, 0.12, 0.62, 1.3, -15.86); K.b(0x4a4e44, 0.36, 1.18, 0.02, 0.62, 1.3, -15.79); for (const y of [1.02, 1.62]) for (const x of [0.54, 0.7]) K.b(0xa07a3a, 0.03, 0.07, 0.05, x, y, -15.76); K.cyl(0x9a9270, 0.08, 0.03, 0.62, 1.78, -15.77, Math.PI / 2); K.b(iron, 0.06, 0.7, 0.06, 0.62, 0.35, -15.86);
  const M = new THREE.Mesh(K.geo(), mat({ vertexColors: true })); g.add(M);
  // two fences you can see through
  const net = canvasTex(32, 32, (c) => { c.clearRect(0, 0, 32, 32); c.fillStyle = '#8a8874'; for (let i = 0; i < 32; i++) { c.fillRect(i, i, 2, 1); c.fillRect(31 - i, i, 2, 1); } }); net.wrapS = net.wrapT = THREE.RepeatWrapping; net.userData.owned = true; const F = new Paint(); F.free(0, 0);
  for (const [a, b, z] of [[-HX, 0.75, -15.1], [-0.75, HX, -20.1]]) { const w = b - a, m = mat({ map: rep(net, w * 3.2, 2.3 * 3.2), alphaTest: 0.5, side: THREE.DoubleSide }), p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.3), m); p.position.set((a + b) / 2, 1.2, z); g.add(p); for (let x = a + 0.03; x <= b; x += (w - 0.06) / 3) F.b(0x55584c, 0.05, 2.4, 0.05, x, 1.2, z); for (const y of [0.06, 2.37]) F.b(0x55584c, w, 0.05, 0.04, (a + b) / 2, y, z); }
  g.add(new THREE.Mesh(F.geo(), mat({ vertexColors: true })));
  // water on the floor, and what somebody wrote where only the light of the motor gets to
  const wet = new THREE.MeshBasicMaterial({ color: 0x9aa890, transparent: true, opacity: 0.07, depthWrite: false }); for (const [x, z, w, d] of [[1.4, -16.6, 1.7, 1.3], [-1.6, -22.4, 1.9, 1.5], [0.4, -2.9, 1.2, 0.8], [0.2, -9.4, 1.0, 1.9]]) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.5, 9), wet); p.rotation.x = -Math.PI / 2; p.scale.set(w, d, 1); p.position.set(x, 0.012, z); g.add(p); }
  const words = canvasTex(150, 44, (c, w, h) => { c.clearRect(0, 0, w, h); const t = tr(['YOU LEFT', 'US HERE'], ['AQUÍ NOS', 'DEJASTE']); t.forEach((q, i) => { pixelText(c, q, w / 2 + (i ? 5 : -4), 5 + i * 20, '#5a1a10', { align: 'center', scale: 2 }); pixelText(c, q, w / 2 + (i ? 5 : -4), 4 + i * 20, '#8c2a18', { align: 'center', scale: 2 }); }); for (const x of [31, 58, 84, 112]) { c.fillStyle = 'rgba(120,34,20,0.8)'; c.fillRect(x, 16 + x % 5, 1, 9 + x % 13); } }); words.userData.owned = true; const W = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.05), mat({ map: words, transparent: true })); W.position.set(-0.3, 2.35, Z1 + 0.012); g.add(W);
  // moving things: lever, flywheel, two lamps
  const owned = bakeStatic(g); const lever = new THREE.Group(); lever.position.set(LEVER.x, 1.02, LEVER.z - 0.02); const paintM = mat({ vertexColors: true, emissive: 0x3a1008 }), L = new Paint(); L.free(0, 0); L.b(0xb08a40, 0.03, 0.56, 0.02, -0.08, 0.28, 0.03); L.b(0xb08a40, 0.03, 0.56, 0.02, 0.08, 0.28, 0.03); L.b(0x8c2a18, 0.24, 0.05, 0.05, 0, 0.58, 0.04); L.cyl(0xa83a22, 0.026, 0.16, 0, 0.67, 0.06, 0.5); lever.add(new THREE.Mesh(L.geo(), paintM)); g.add(lever);
  const wheel = new THREE.Group(), Q = new Paint(); Q.free(0, 0); wheel.position.set(-0.78, 0.8, -26.5); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; Q.b(i % 2 ? 0x6a3a22 : 0x4e4a3c, 0.09, 0.24, 0.09, 0, Math.cos(a) * 0.55, Math.sin(a) * 0.55, a + Math.PI / 2); if (i % 4 === 0) Q.b(0x57564a, 0.05, 0.54, 0.05, 0, Math.cos(a) * 0.27, Math.sin(a) * 0.27, a); } wheel.add(new THREE.Mesh(Q.geo(), mat({ vertexColors: true }))); g.add(wheel);
  const bulbs = [];
  const LAMPS = [[0, 2.55, -1.42, 0xffc890, 1.5], [0.7, 2.66, -4.2, 0xffb070, 1.3], [0, 2.66, -8.9, 0xffb070, 1.4], [0, 2.66, -12.1, 0xffb070, 1.3], [0.9, 2.62, -17.6, 0xffb070, 1.6], [-1.2, 2.66, -21.2, 0xffa060, 1.2], [0, 2.7, -24.9, 0xc84020, 1.9]], bulbM = LAMPS.map(() => flat({ color: 0x3a2a18 })); // (three of them really give light: the one at the doors and the two nearest to you)
  LAMPS.forEach(([x, y, z], i) => { const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), bulbM[i]); b.position.set(x, y, z); g.add(b); bulbs.push(b); }); const pilotM = flat({ color: 0xff3018 }), pilot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), pilotM); pilot.position.set(LEVER.x, 1.9, LEVER.z - 0.05); g.add(pilot);
  const spec = (i) => ({ x: LAMPS[i][0], y: LAMPS[i][1] - 0.06, z: LAMPS[i][2], color: LAMPS[i][3], base: LAMPS[i][4], k: 1, i, f: 1 }), lightSpecs = [spec(0), spec(1), spec(2)];
  const wash = washing(g), gate = grille(g);
  let t = 0, spin = 0, turn = 0, blaze = 0, all = 1, at = 0, own = [lever, wheel, pilot, wash.mesh, gate.root, ...bulbs];
  const api = { group: g, theme: { name: 'basement', fog: 0x0a0a08, haze: 0.1, ceilH: H }, lightSpecs, height: H, power: 1, lever, wash, gate, get lampK() { return all; }, floor: 0, solids: [], setPower() {}, setTall() {},
    /** k: all the lamps at once (0 dark); on: the motor feeds them. */
    lamps(k, on) { all = k; blaze = on ? 1 : 0; },
    /** 0 up .. 1 down. */
    pull(k) { lever.rotation.x = k * 1.9; },
    motor(v) { spin = v; },
/** Where the player is: the light goes with him from lamp to lamp. */
    near(z) { at = z; },
    update(dt) { t += dt; const flick = (i) => (blaze ? 1 : i % 3 === 1 ? (Math.sin(t * 23 + i) * Math.sin(t * 3.7 + i * 2) > 0.55 ? 0.25 : 1) : i % 3 === 2 ? 0.75 + 0.25 * Math.sin(t * 2.2 + i) : 1);
      const l = LAMPS.map((q, i) => i).slice(1).sort((a, b) => Math.abs(LAMPS[a][2] - at) - Math.abs(LAMPS[b][2] - at)).slice(0, 2); for (const n of [1, 2]) { const q = lightSpecs[n]; if (!l.includes(q.i)) { q.f = Math.max(0, q.f - dt * 6); if (q.f <= 0 || all < 0.05) { const w = l.find((i) => i !== lightSpecs[3 - n].i); if (w != null) { Object.assign(q, spec(w)); q.f = 0; } } } else q.f = Math.min(1, q.f + dt * 6); }
      lightSpecs.forEach((q) => { const L = LAMPS[q.i]; q.k = all * flick(q.i) * q.f; q.base = blaze ? 3.1 : L[4]; q.color = blaze ? 0xf0ead0 : L[3]; }); LAMPS.forEach((L, i) => bulbM[i].color.setHex(blaze ? 0xfff4d0 : L[3]).multiplyScalar(0.12 + 0.88 * all * flick(i))); wash.update(t, dt); gate.update(dt, t); turn += (spin * 14 - turn) * Math.min(1, dt * 1.2); wheel.rotation.x += turn * dt; pilotM.color.setHex(blaze ? 0x58c03a : Math.sin(t * 5) > 0 ? 0xff3018 : 0x4a1008); },
    dispose() { g.removeFromParent(); disposeOwned(owned); for (const o of own) o.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); if (n.material.map && n.material.map.userData.owned) n.material.map.dispose(); n.material.dispose(); } }); own = []; } };
  return api;
}

/** What is new on the way: the wall with the rolling grille, posts and lines for the washing, a sink, baskets, irons. */
function room(K, r, g) {
  const wall = 0x4c4a3e, iron = 0x3f433c, trim = 0x5c5a4a, side = HX - GATE.x; K.free(0, 0);
  for (const q of [-1, 1]) { K.b(wall, side, H, 0.22, q * (GATE.x + side / 2), H / 2, GATE.z); K.b(trim, 0.09, GATE.h + 0.05, 0.3, q * (GATE.x + 0.045), (GATE.h + 0.05) / 2, GATE.z); K.b(0x2a2c26, 0.05, GATE.h, 0.06, q * (GATE.x + 0.01), GATE.h / 2, GATE.z); for (let i = 0; i < 6; i++) K.b(i % 2 ? 0x1e1e18 : 0xa8862a, 0.092, 0.16, 0.304, q * (GATE.x + 0.045), 0.14 + i * 0.16, GATE.z); }
  K.b(wall, GATE.x * 2 + 0.1, H - GATE.h, 0.22, 0, (H + GATE.h) / 2, GATE.z); K.cyl(0x55584c, 0.2, GATE.x * 2 + 0.3, 0, GATE.h + 0.27, GATE.z + 0.24, 0, 0, Math.PI / 2); for (const q of [-1, 1]) K.b(iron, 0.05, 0.5, 0.42, q * (GATE.x + 0.17), GATE.h + 0.27, GATE.z + 0.2); // (the roll it hangs on)
  for (const [x, z, w] of SHEETS) { const a = x - w / 2 - 0.08, b = x + w / 2 + 0.06; for (const q of [Math.max(a, -HX + 0.06), Math.min(b, HX - 0.06)]) K.cyl(iron, 0.025, 2.3, q, 1.15, z); K.b(0x8a8266, b - a, 0.008, 0.008, x, 2.2, z); for (let i = 0; i < 5; i++) K.b(0x8a6a40, 0.018, 0.06, 0.03, x - w / 2 + 0.12 + i * (w - 0.24) / 4, 2.19, z); }
  // a stone sink with a board, a basket, a tub
  K.b(0x6a6858, 0.62, 0.8, 1.1, 2.76, 0.4, -7.2); K.b(0x2a2a22, 0.44, 0.03, 0.46, 2.72, 0.805, -7.42); for (let i = 0; i < 6; i++) K.b(0x7a7866, 0.42, 0.02, 0.035, 2.72, 0.81, -6.76 - i * 0.055); K.cyl(0x6b4630, 0.02, 0.5, 2.95, 1.05, -7.4); K.b(0x6b4630, 0.14, 0.03, 0.03, 2.89, 1.28, -7.4);
  K.pot(0x6a5030, 0.3, 0.42, -2.6, 0.21, -9.4); K.b(0x9a9684, 0.4, 0.12, 0.34, -2.6, 0.42, -9.4, 0.1, 0.5, 0.1); K.cyl(0x55625e, 0.34, 0.3, 2.55, 0.15, -11.1); K.cyl(0x1c211e, 0.31, 0.02, 2.55, 0.29, -11.1);
  for (let i = 0; i < 4; i++) K.b(0x4a4a3e, 0.05, 0.9, 0.9, -3.0, 0.45, -3.6 - i * 0.02); K.b(0x5a4a34, 0.5, 0.05, 1.5, 2.78, 0.45, -3.6); for (const z of [-3.0, -4.2]) K.b(0x3a3026, 0.44, 0.44, 0.05, 2.78, 0.22, z); K.b(0x44382c, 0.3, 0.02, 0.24, 2.78, 0.49, -3.5, 0, 0.4); // a bench where somebody waited, and his hat
  K.cyl(0x44382c, 0.09, 0.1, 2.78, 0.54, -3.5);
}

/** The sheets: they stir, and one can be torn aside (hit: which, from 0..1). */
function washing(g) {
  const N = 7, M = 5, map = canvasTex(64, 64, (c) => { c.fillStyle = '#a8a290'; c.fillRect(0, 0, 64, 64); for (let i = 0; i < 60; i++) { c.fillStyle = i % 3 ? 'rgba(70,60,40,0.10)' : 'rgba(210,206,184,0.18)'; c.fillRect((i * 37) % 64, (i * 23) % 64, 2 + i % 7, 1 + i % 9); } c.fillStyle = 'rgba(74,44,26,0.35)'; c.fillRect(38, 40, 12, 9); c.fillRect(41, 47, 5, 10); c.fillStyle = 'rgba(40,36,26,0.35)'; c.fillRect(0, 60, 64, 4); for (const x of [14, 31, 50]) { c.fillStyle = 'rgba(40,36,26,0.14)'; c.fillRect(x, 0, 2, 64); } });
  map.userData.owned = true; const P = [], U = [], C = [], I = []; SHEETS.forEach(([x, z, w], s) => { const o = P.length / 3, h = 1.62 + (s % 2) * 0.12; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { P.push(x + (i / N - 0.5) * w, 2.17 - j / M * h, z); U.push(i / N + s * 0.31, 1 - j / M); const k = (0.82 + 0.18 * ((i + s) % 2)) * (1 - 0.25 * j / M); C.push(k, k * 0.98, k * 0.92); } for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(I); geo.computeVertexNormals(); map.wrapS = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(geo, mat({ map, vertexColors: true, side: THREE.DoubleSide, emissive: 0x100e0a })); mesh.name = 'wash'; mesh.frustumCulled = false; g.add(mesh); const base = P.slice(), hit = SHEETS.map(() => 0), wind = SHEETS.map(() => 0);
  return { mesh, hit, wind, update(t, dt) { const q = geo.attributes.position; let n = 0; SHEETS.forEach(([x, , w], s) => { const p = hit[s], sd = x < 0 ? 1 : -1; wind[s] = Math.max(0, wind[s] - dt * 0.8); const a = 0.035 + wind[s] * 0.22; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++, n++) { const d = j / M, u = sd > 0 ? i / N : 1 - i / N; // u: 1 at the edge by the way
      const sway = Math.sin(t * 1.3 + i * 0.8 + s * 2) * a * d + Math.sin(t * 2.9 + i * 1.7 + s) * a * 0.35 * d, pull = p * u * d; q.array[n * 3] = base[n * 3] + sd * pull * 0.42; q.array[n * 3 + 1] = base[n * 3 + 1] - p * u * u * (0.25 + d * 0.35); q.array[n * 3 + 2] = base[n * 3 + 2] + sway - pull * 0.5; } }); q.needsUpdate = true; } };
}

/** The rolling grille. k: 0 up .. 1 down; torn: 0 .. 1 (they have lifted it); push: somebody throws himself against it. */
function grille(g) {
  const root = new THREE.Group(); root.name = 'grille'; root.position.set(0, 0, GATE.z); g.add(root); const W = GATE.x * 2 - 0.02;
  const map = canvasTex(32, 32, (c) => { c.clearRect(0, 0, 32, 32); const p = (f, x, y, w, h) => { c.fillStyle = f; c.fillRect(x, y, w, h); }; for (const y of [2, 18]) { p('#8f8c78', 0, y, 32, 3); p('#4a4a3e', 0, y + 3, 32, 1); } for (const [x, y] of [[4, 4], [20, 20]]) { p('#6d6a58', x, y, 3, 15); p('#a29e88', x, y, 1, 15); } p('#6d6a58', 20, 0, 3, 3); }); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.userData.owned = true;
  const N = 6, geo = new THREE.PlaneGeometry(W, 1, N, N).translate(0, -0.5, 0), net = new THREE.Mesh(geo, mat({ map, alphaTest: 0.5, side: THREE.DoubleSide })); net.position.y = GATE.h; net.frustumCulled = false; const base = geo.attributes.position.array.slice(), uv = geo.attributes.uv, uv0 = uv.array.slice(); root.add(net);
  const B = new Paint(); B.free(0, 0); B.b(0x77745f, W, 0.09, 0.05, 0, 0.045, 0); B.b(0x3a3c34, W, 0.02, 0.07, 0, 0.01, 0); B.b(0x8c2a18, 0.16, 0.05, 0.06, 0, 0.06, 0.012); const bar = new THREE.Mesh(B.geo(), mat({ vertexColors: true })); root.add(bar);
  // the padlock on its chain: red, as big as a fist and a half, right in the middle
  const lock = new THREE.Group(), L = new Paint(); L.free(0, 0); for (let i = 0; i < 4; i++) L.b(i % 2 ? 0x8b8f82 : 0x6b6e60, i % 2 ? 0.014 : 0.034, 0.05, i % 2 ? 0.034 : 0.014, 0, -0.03 - i * 0.042, 0); for (const x of [-0.042, 0.042]) L.b(0xa8a896, 0.018, 0.1, 0.02, x, -0.225, 0); L.b(0xa8a896, 0.102, 0.02, 0.02, 0, -0.18, 0); L.b(0xb8301c, 0.17, 0.15, 0.06, 0, -0.33, 0); L.b(0x8c2012, 0.17, 0.02, 0.062, 0, -0.395, 0); L.b(0xd8b048, 0.05, 0.05, 0.064, 0, -0.32, 0); L.b(0x140c08, 0.014, 0.03, 0.068, 0, -0.325, 0);
  const lockM = mat({ vertexColors: true, emissive: 0x3a0c06 }); lock.add(new THREE.Mesh(L.geo(), lockM)); lock.position.set(0, GATE.h + 0.03, 0.14); root.add(lock);
  let k = 0, v = 0, wob = 0, push = 0, px = 0, fall = 0, fv = 0, on = false, t0 = 0;
  const api = { root, lock, net, bar, get k() { return k; }, torn: 0, falling: false,
    drop() { if (api.falling || k > 0.5) return; api.falling = true; v = 0; fv = 1.2; fall = 0.001; },
    /** Somebody hits it, at x. */
    hit(x, s = 1) { push = Math.max(push, s); px = x; wob = 0; }, set lit(b) { on = b; },
    reset() { k = v = push = fall = fv = 0; api.torn = 0; api.falling = false; lock.visible = true; lock.position.y = GATE.h + 0.03; lock.rotation.set(0, 0, 0); },
    update(dt, t) {
      t0 = t; if (api.falling) { v += dt * 15; k += v * dt / GATE.h; if (k >= 1) { k = 1; if (v > 1.5) { v *= -0.16; k = 0.999; if (api.onSlam) { const f = api.onSlam; api.onSlam = null; f(); } } else { v = 0; api.falling = false; } } }
      if (fall > 0 && lock.visible) { fv -= 9.8 * dt; lock.position.y += fv * dt; lock.position.z += dt * 0.5; lock.rotation.x += dt * 9; if (lock.position.y < 0.35) lock.visible = false; } else lock.rotation.z = Math.sin(t * 1.7) * 0.07 * (on ? 1.6 : 1);
      lockM.emissive.setHex(on ? (Math.sin(t * 11) > -0.2 ? 0xd02a12 : 0x5a1008) : 0x3a0c06);
      push = Math.max(0, push - dt * 3.2); wob += dt; const len = Math.max(0.02, GATE.h * k * (1 - 0.46 * api.torn) - 0.02), P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], d = (x - px) * 1.3, e = (-y - 0.42) * 2.2, b = Math.exp(-d * d - e * e) * Math.sin(Math.min(1, push * 1.4) * Math.PI * 0.5) * (Math.cos(wob * 26) * 0.35 + 0.65); P.array[i * 3 + 1] = y * len + api.torn * 0.34 * -Math.abs(x) * -y; P.array[i * 3 + 2] = b * 0.22 + api.torn * -y * 0.16; uv.array[i * 2] = uv0[i * 2] * W * 3.4; uv.array[i * 2 + 1] = (uv0[i * 2 + 1] - 1) * len * 3.4; } P.needsUpdate = uv.needsUpdate = true;
      net.visible = k > 0.02; bar.position.set(0, GATE.h - 0.05 - len, push * 0.03 + api.torn * 0.16); bar.rotation.z = Math.sin(wob * 30) * 0.02 * push + api.torn * 0.07; } };
  return api;
}

/** game.below: { stage, active, sink(), update(dt), close(), select(ray), grab(p), clamp(head), retry(), drop() } */
export function createBelow({ game, elev, camera, scene, haptics, events, crew, flash, mirror, place, speed, gear, gun, inVR }) {
  let S = null, cast = []; const eye = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), DEEP = COR.storey * BELOW.deep;
  const see = () => { camera.updateMatrixWorld(); camera.getWorldPosition(eye); camera.getWorldDirection(dir); }, say = (en, es, s = 3) => events.tip(tr(en, es), s, true);
  const snd = (p, gain, f) => { if (audio.ready) f(audio.at(p, gain), audio.now); };
  const drip = () => snd(v.set((Math.random() - 0.5) * 5, 0.1, -3 - Math.random() * 12), 0.8, (o, n) => { audio._tone(o, n, 0.09, { type: 'sine', f: 1100 + Math.random() * 700, f2: 600, vol: 0.12, a: 0.001 }); }), whisper = (p) => audio.whisper && audio.whisper(p.clone(), 1);
  const pull = (p, k) => snd(p, 1.6, (o, n) => { audio._noise(o, n, 0.06, { type: 'bandpass', f: 1400, q: 2, a: 0.001, vol: 1 }); for (let i = 0; i < 3 + k * 2; i++) audio._tone(o, n + 0.12 + i * 0.17, 0.16, { type: 'sawtooth', f: 34 + i * 3 + k * 6, f2: 28, vol: 0.2, a: 0.02 }); audio._noise(o, n + 0.1, 0.5, { f: 180, a: 0.05, vol: 0.7 }); });

  // ---------------------------------------------------------------- the ones who stand there: [x, z, which way they look]
  const SPOTS = [[-1.75, -7.15, 0.5], [2.2, -8.75, 1.4], [-2.3, -11.9, -2.6], [2.35, -13.6, 1.57], [-1.1, -14.35, 3.0], [2.62, -15.75, 1.5], [-0.75, -16.1, 3.1], [0.75, -19.2, 3.2], [-0.3, -21.1, 3.2], [-2.75, -22.9, -1.57], [1.35, -22.6, 1.7], [-2.3, -25.5, -2.6]];
  // how each of them comes: gait, metres he stays behind the first, his side of the way, how fast
  const WAYS = [['run', 0, 0.15, 1.05], ['limp', 1.1, -0.5, 0.95], ['run', 1.9, 0.55, 1.1], ['crawl', 0.6, -0.2, 1.0], ['stiff', 2.7, 0.1, 0.9], ['run', 3.4, -0.55, 1.05], ['limp', 4.2, 0.45, 0.9], ['crawl', 5.0, 0.2, 0.9], ['stiff', 5.6, -0.4, 0.95], ['run', 6.4, 0.3, 1], ['limp', 7.2, -0.1, 0.9], ['stiff', 8, 0.5, 0.9]];
  // what is thrown at you on the way back: where you are when it happens (z), where it waits, where it ends up
  const JUMPS = { boiler: { z: -18.7, from: [-2.25, -16.95, -0.6], to: [-1.3, -17.1] }, drop: { z: -17.75, from: [0.3, -16.3, 0], to: [0.3, -16.3] }, sheet: { z: -11.15, sheet: 1, from: [1.75, -9.2, -0.4], to: [0.7, -9.72] }, sheet2: { z: -12.65, sheet: 2, from: [-1.75, -10.7, 0.4], to: [-0.7, -11.22] } };
  function people() {
    const at = S.room.group, ways = WAYS.slice(), jumps = [Math.random() < 0.5 ? 'boiler' : 'drop', Math.random() < 0.5 ? 'sheet' : 'sheet2'], list = [...SPOTS, ...jumps.map((k) => [...JUMPS[k].from, k])]; if (Math.random() < 0.35) list.splice(SPOTS.length + (Math.random() < 0.5 ? 0 : 1), 1); // (one of them for sure, often both)
    const r = makeRng((game.seed ^ 0x5b1) >>> 0); for (let i = 0; i < 6; i++) r(); const lost = (game.regulars ? game.regulars.list : []).filter((q) => q.fate === 'taken').slice(0, 3);
    list.forEach(([x, z, ry, jump], i) => {
      const o = outfit(makeRng((game.seed + 977 * i) >>> 0), { skin: [0x9f9680, 0x8d8672, 0xa39a86][i % 3], wear: null }), old = lost[i] && HUMANS.find((q) => q.id === lost[i].id), inst = old && old.build(makeCtx(makeRng(lost[i].seed))), h = inst && inst.h ? inst.h : makeHumanoid(o); h.face.frozen = h.face.locked = true;
      h.face.draw((g, w) => { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const q of [w / 2 - 6, w / 2 + 6]) { p('#4a3f32', q - 4, 13, 8, 8); p('#0c0a07', q - 3, 14, 6, 6); p('#d8d2b4', q, 16, 1, 1); } p('#1a0f0a', w / 2 - 4, 26, 8, 7); p('#0c0a07', w / 2 - 3, 27, 6, 6); });
      const R = inst && inst.h ? inst.object : h.root; R.visible = false; at.add(R); R.position.set(x, 0, z); R.rotation.y = ry; R.updateMatrixWorld(true); const D = mirror().double(R, h.face.mesh); at.add(D.group); for (const m of D.group.children) if (m.material.color && m.material.isMeshLambertMaterial) m.material.color.setScalar(1.5);
      const w = ways[Math.min(i, ways.length - 1)]; if (jump === 'drop') D.group.visible = false; cast.push({ h, D, R, x, z, ry, s: 0, off: 0, turn: 0, head: 0, arms: 0, ph: r() * 9, t: r() * 20, chase: false, gait: 'run', gap: 0, lane: 0, k: 1, way: w, lead: 0.42 + r() * 0.16, sd: r() < 0.5 ? -1 : 1, jump: jump || null, j: 0, y: 0, stun: 0 });
    });
  }
  const freeOne = (c) => { c.D.dispose(); c.R.removeFromParent(); c.R.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k of ['map', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }); };
  function empty() { for (const c of cast) freeOne(c); cast = []; }
  /** go: he is on the move; frozen: he was, and somebody put the light on (he stands as he was caught, one foot in the air). */
  function pose(c, dt, go, frozen) {
    if (c.jump && c.j > 0) return leap(c, dt); const h = c.h, R = c.R, sp = c.v || 0, tremble = frozen ? Math.sin(S.c * 47 + c.ph) * 0.006 : 0; if (go) c.ph += dt * (c.gait === 'crawl' ? 4 + sp * 2.2 : 3.4 + sp * 2.3);
    const want = Math.atan2(eye.x - c.x, eye.z - c.z), d = Math.atan2(Math.sin(want - c.ry), Math.cos(want - c.ry)), ry = c.ry + d * c.turn;
    if (c.gait === 'crawl' && c.low > 0) { crawl(c, ry); return; }
    if (go || frozen) walkCycle(h, c.ph, c.gait === 'run' ? 1.2 : 0.9, c.gait === 'limp' ? { armSwing: 0.1, limp: 1, crouch: 0.05 } : c.gait === 'stiff' ? { armSwing: 0.02, stiff: 1 } : { armSwing: 0.1, crouch: 0.07 }); else idlePose(h, c.t, 0.25);
    if (go || frozen) { const l = c.gait === 'run' ? c.lead : c.gait === 'limp' ? c.lead * 0.6 : 0.06; h.torso.rotation.x += l; h.torso.rotation.z += c.gait === 'limp' ? 0.16 * c.sd : 0; h.neck.rotation.x -= l * 0.6; }
    R.position.set(c.x, 0, c.z); R.rotation.set(0, ry, 0); const rest = d * (1 - c.turn), jerk = go && c.gait === 'stiff' ? Math.sin(c.ph * 1.7) * 0.3 : 0; h.head.rotation.set(0.14 * (1 - c.head) - (go || frozen ? 0.1 : 0) + tremble, clamp(rest, -2.6, 2.6) * c.head + tremble, (0.12 + c.lead * 0.3) * c.head * c.sd + jerk, 'YXZ');
    R.updateMatrixWorld(true); if (c.arms > 0.3) { const dx = eye.x - c.x, dz = eye.z - c.z, l = Math.hypot(dx, dz) || 1, near = c.wall != null; for (const [q, sd] of [['L', -1], ['R', 1]]) { const one = c.gait === 'limp' && q === (c.sd > 0 ? 'L' : 'R'), up = c.gait === 'stiff'; if (one && !near) continue; // (a dead arm)
      const a = 0.52 * c.arms, wave = 0.06 * Math.sin(c.ph * 0.9 + sd * 1.3 + c.lead * 9); v.set(c.x + dx / l * a + dz / l * (up ? 0.22 : 0.13) * sd, (up ? 1.5 : 1.28) + wave + (sd === c.sd ? 0.1 : -0.06), c.z + dz / l * a - dx / l * (up ? 0.22 : 0.13) * sd); if (near) { v.x = c.x + sd * 0.2 + Math.sin(c.t * 1.3 + sd) * 0.03; v.y = (sd === c.sd ? 1.62 : 1.24) + Math.sin(c.t * 3 + sd * 2) * 0.05; v.z = c.wall; } reachArm(h, q, v); } } R.updateMatrixWorld(true);
  }
  /** On his belly: the arms pull, the legs come after. */
  function crawl(c, ry, still = false) {
    const h = c.h, R = c.R, sn = Math.sin(ry), cs = Math.cos(ry), st = Math.sin(c.ph), low = c.low; idlePose(h, 0, 0); h.hips.position.y = 0.95; h.torso.rotation.set(-0.16, 0.14 * st, 0.1 * st); h.neck.rotation.set(-0.35, 0, 0); h.head.rotation.set(-0.75, -0.1 * st, 0.22 * c.sd, 'YXZ');
    for (const [l, q] of [[h.legL, 1], [h.legR, -1]]) { l.hip.rotation.set(-0.12 - 0.22 * Math.max(0, st * q), 0, 0.1 * -q); l.knee.rotation.set(0.25 + 0.5 * Math.max(0, st * q), 0, 0); l.foot.rotation.set(0.9, 0, 0); }
    R.position.set(c.x - sn * 0.85, 0.15 * low + 0.02 * Math.abs(st), c.z - cs * 0.85); R.rotation.set(1.44 * low, ry, 0, 'YXZ'); R.updateMatrixWorld(true);
    for (const [q, sd] of [['L', -1], ['R', 1]]) { const k = still ? 0.55 + 0.1 * sd * c.sd : 0.42 + 0.26 * st * sd, lift = still ? 0.03 : Math.max(0, Math.cos(c.ph) * sd) * 0.13; v.set(c.x + sn * (0.62 + k * 0.5) + cs * 0.2 * sd, 0.05 + lift, c.z + cs * (0.62 + k * 0.5) - sn * 0.2 * sd); reachArm(h, q, v); } R.updateMatrixWorld(true);
  }
  /** The ones that wait for you. j: seconds since. */
  function leap(c, dt) {
    const h = c.h, R = c.R, J = JUMPS[c.jump]; c.j += dt; const u = smooth(0, 0.2, c.j), want = Math.atan2(eye.x - c.x, eye.z - c.z);
    if (c.jump === 'drop') { // out of the pipes, head down, still hanging by the feet
      const f = clamp(c.j / 0.17), sw = Math.sin(c.j * 4.4) * 0.34 * Math.exp(-c.j * 0.55), boing = c.j > 0.17 ? Math.sin((c.j - 0.17) * 16) * 0.1 * Math.exp(-(c.j - 0.17) * 4) : 0; idlePose(h, 0, 0); h.head.rotation.set(-0.5 + Math.sin(c.j * 31) * 0.05 * Math.exp(-c.j), 0, 0.2 * c.sd, 'YXZ'); h.torso.rotation.set(-0.12, 0, sw * 0.4); h.legR.knee.rotation.x = 0.5; h.legR.hip.rotation.x = -0.35;
      if (c.j < 0.5) c.ry = want; R.position.set(c.x, H + 1.75 - 1.72 * f * f - boing, c.z); R.rotation.set(Math.PI + sw, c.ry + Math.PI, sw * 0.5, 'YXZ'); R.updateMatrixWorld(true); h.head.getWorldPosition(v2); const dx = eye.x - v2.x, dz = eye.z - v2.z, l = Math.hypot(dx, dz) || 1, a = 0.46 * Math.exp(-Math.max(0, c.j - 1.6) * 0.8) + 0.06; for (const [q, sd] of [['L', 1], ['R', -1]]) { v.set(v2.x + dx / l * a + dz / l * 0.2 * sd, v2.y - 0.12 - 0.12 * Math.max(0, c.j - 1.6 > 0 ? 1 : 0) + Math.sin(c.j * 9 + sd) * 0.04, v2.z + dz / l * a - dx / l * 0.2 * sd); reachArm(h, q, v); } R.updateMatrixWorld(true); return; }
    const [fx, fz] = J.from, [tx, tz] = J.to; if (c.j < 1.5) { c.x = fx + (tx - fx) * u; c.z = fz + (tz - fz) * u; c.ry = want; } const down = smooth(0.95, 1.3, c.j);
    if (down > 0) { c.low = Math.max(0.05, down); c.ph += dt * (c.j < 2.4 ? 5 : 1.2); crawl(c, c.ry, c.j > 2.4); return; } // (and then he lies there, and still feels about for you)
    c.ph += dt * 13; walkCycle(h, c.ph, 0.6, { armSwing: 0 }); h.torso.rotation.x += 0.5 * u; h.torso.rotation.z = 0.2 * c.sd; h.neck.rotation.x = -0.4; h.head.rotation.set(-0.15 + Math.sin(c.j * 43) * 0.09, Math.sin(c.j * 37) * 0.08, 0.35 * c.sd, 'YXZ'); R.position.set(c.x, 0, c.z); R.rotation.set(0, c.ry, 0); R.updateMatrixWorld(true);
    const dx = eye.x - c.x, dz = eye.z - c.z, l = Math.hypot(dx, dz) || 1; for (const [q, sd] of [['L', -1], ['R', 1]]) { v.set(c.x + dx / l * 0.66 * u + dz / l * 0.2 * sd, 1.38 + 0.12 * sd * c.sd + Math.sin(c.j * 29 + sd) * 0.03, c.z + dz / l * 0.66 * u - dx / l * 0.2 * sd); reachArm(h, q, v); } R.updateMatrixWorld(true);
  }

  const to = (st) => { S.stage = st; S.t = 0; };
  function swap(room) { // which of the two is the storey the game knows
    const other = game.corridor === room ? game.nextCorridor : game.corridor; game.corridor = room; game.nextCorridor = other; scene.fog.color.setHex(room.theme.fog); scene.background.setHex(room.theme.fog);
  }
  function caught(c) { const o = new THREE.Group(), h = c.h; cast = cast.filter((q) => q !== c); c.D.dispose(); c.R.removeFromParent(); o.add(c.R); c.R.visible = true; c.R.position.set(0, 0, 0); c.R.rotation.set(0, 0, 0); S.over = true; game.setPower(1); audio.setMoving(false);
    game.attackFrom({ name: 'The ones you left', hint: S.gate < 1 && S.past > 0 ? 'Get past the grille, turn round and shoot the red padlock.' : 'They only move in the dark. Pull, run, and shut the doors.' }, { object: o, h, update(dt, s) { idlePose(h, 0); h.head.rotation.set(0.1, 0, 0.3 * Math.sin((s.scareT || 0) * 14), 'YXZ'); for (const [a, q] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-1.5, 0, q * 0.3); a.elbow.rotation.x = -0.3; } } }, new THREE.Vector3(c.x, 0, c.z)); }

  // ---------------------------------------------------------------- the way back
  const GS = along(0, GATE.z)[0], TIGHT = [[GS, 0.62], [along(1.7, -15.1)[0], 0.55], [along(-1.35, -20.1)[0], 0.4], [along(-1.27, -18.5)[0], 0.25]];
  const lane = (s, o) => { let w = 0.85; for (const [q, n] of TIGHT) w = Math.min(w, n + Math.abs(s - q) * 0.5); return clamp(o, -w, w); };
  const clang = (g = 1) => snd(v.set(0, 1.2, GATE.z), 2.4 * g, (o, n) => { audio._noise(o, n, 0.09, { type: 'bandpass', f: 1200, q: 1.2, a: 0.001, vol: 1 }); audio._noise(o, n, 0.5, { f: 150, a: 0.002, vol: 1 }); for (let i = 0; i < 5; i++) { audio._tone(o, n + i * 0.004, 0.9 - i * 0.1, { type: 'triangle', f: 187 * (1 + i * 0.73), f2: 180 * (1 + i * 0.73), vol: 0.14 / (1 + i * 0.4), a: 0.001 }); audio._noise(o, n + 0.07 + i * 0.05, 0.05, { type: 'bandpass', f: 2300 + i * 310, q: 5, a: 0.001, vol: 0.4 }); } });
  const rattle = (g = 1) => snd(v.set(0, 1.2, GATE.z), g, (o, n) => { for (let i = 0; i < 9; i++) audio._noise(o, n + i * 0.028 + Math.random() * 0.015, 0.03, { type: 'bandpass', f: 1500 + Math.random() * 1700, q: 5, a: 0.001, vol: 0.8 - i * 0.07 }); });
  function hint(force) { if (S.gate >= 1 || (!force && S.told4)) return; S.told4 = true; const g = gear.has('gun'); say(g ? 'SHOOT THE RED LOCK!' : 'PULL THE RED LOCK!', g ? '¡DISPÁRALE AL CANDADO!' : '¡JALA EL CANDADO ROJO!', 2.6); }
  /** The lock breaks. */
  function release() {
    if (S.gate) return; S.gate = 0.5; const G = S.room.gate; snd(GATE.lock, 1.8, (o, n) => { audio._noise(o, n, 0.05, { type: 'highpass', f: 2200, a: 0.001, vol: 1 }); audio._tone(o, n, 0.4, { type: 'triangle', f: 1240, f2: 1180, vol: 0.3, a: 0.001 }); }); rattle(2); G.lit = false; G.drop();
    G.onSlam = () => { if (!S || S.stage !== 'run') return; S.gate = 1; S.hold = BELOW.hold; clang(1.5); haptics.play('shutHard'); game.doorShake = 0.6; game.fearPulse = 0.7; S.on = false; S.beat = 0.3; S.room.lamps(0, true); // the lamps go with the blow; whoever was already through is not there when they are back
      for (const c of cast) if (!c.jump && c.s < GS + 0.55) { c.s = GS + 0.6 + Math.random() * 0.5; onWay(c.s, v); c.off = lane(c.s, c.off); c.x = v.x + c.off; c.z = v.z; c.chase = c.came = true; } };
  }
  /** The last stretch: you are past the grille and have to turn round; it falls, holds for a while, and then they lift it. */
  function gateway(dt, me) {
    const G = S.room.gate; if (!S.gate && me < GS + 5) G.lit = true;
    if (!S.gate && me < GS - 0.35) { if (!S.past) { S.past = 0.001; S.on = true; S.beat = 1.5; S.room.lamps(1, true); hint(); } S.past += dt; if (S.past > 3.4 && !S.told5) { S.told5 = true; hint(true); } }
    if (S.gate === 1) { S.hold -= dt; if (S.hold < 2.6 && !S.lift) { S.lift = true; rattle(1.6); } if (S.lift && !S.on) G.torn = Math.min(0.34, G.torn + dt * 0.5); if (S.hold <= 0 && !S.on) { S.gate = 2; G.torn = 1; clang(1.1); for (const c of cast) if (c.chase && c.gait !== 'crawl' && Math.random() < 0.3) c.gait = 'crawl'; } }
  }
  /** Something comes out of the dark beside you. */
  function jumps() {
    for (const c of cast) { const J = c.jump && JUMPS[c.jump]; if (!J || c.j || eye.z < J.z || eye.z > J.to[1] + 0.5) continue; c.j = 0.001; S.scared = c.jump; S.on = false; S.beat = 0.2; S.room.lamps(0, true); audio.lightPop(); if (J.sheet != null) S.tear = J.sheet;
      audio.later(() => { if (!S || S.stage !== 'run') return; S.on = true; S.beat = 0.95; S.room.lamps(1, true); audio.scream(0.55); audio.shriek(v.set(c.x, 1.4, c.z)); game.fearPulse = 1; haptics.scare('cut'); if (J.sheet != null) S.room.wash.wind[J.sheet] = 1; }, 190); }
    if (S.tear != null) S.room.wash.hit[S.tear] = Math.min(1, S.room.wash.hit[S.tear] + 0.12);
  }
  /** One of them, one step on: each at his own distance, on his own side, and round whoever is in front. */
  function march(c, dt, me, inside, k, lead) {
    const G = S.room.gate, held = S.gate === 1 || S.gate === 0.5, rush = S.past > BELOW.grace && !S.gate, all = S.idle > 2.6 || inside && (S.gate === 2 || rush); let gap = c.s - me - (all ? c.gap * 0.15 : c.gap), v0 = rush ? 5.6 : BELOW.run * c.k * k * clamp(gap / 2.6, c.gap ? 0.3 : 0.5, 2.3), lim = 0;
    if (c.s > GS) { if (held) lim = GS + (c.gait === 'crawl' ? 0.95 : 0.32) + Math.min(2.4, c.gap * 0.32); else if (S.past && !S.gate && !rush) lim = GS + (c.gait === 'crawl' ? 0.95 : 0.6) + Math.min(3, c.gap * 0.45) + Math.max(0, 2.6 * (1 - S.past / BELOW.grace)); } else if (inside || game.doorT < 0.9) lim = 0.55;
    if (S.gate === 2 && inside) v0 = Math.max(v0, 3.4);
    // whoever is in front: go round him, or wait
    let side = 0, wait = 1; for (const o of lead) { if (o === c || o.jump) continue; const ds = c.s - o.s, dx = c.off - o.off, w = 0.62; if (Math.abs(ds) < 0.95 && Math.abs(dx) < w) { side += (dx || (c.sd * 0.01)) > 0 ? w - Math.abs(dx) : -(w - Math.abs(dx)); if (ds > 0.05 && ds < 0.85) wait = Math.min(wait, ds < 0.5 ? 0.1 : 0.45); } }
    const goal = Math.max(lim, me + (all ? 0 : c.gap * 0.5)), before = c.s; c.s += clamp(goal - c.s, -v0 * wait * dt, v0 * 0.4 * dt); c.off = lane(c.s, c.off + clamp((c.lane - c.off) * 0.8, -0.5, 0.5) * dt + side * dt * 4); onWay(c.s, v);
    const own = inside || held ? 0 : smooth(1.5, 0.4, c.s - me) * (c.s > me - 0.3 ? 1 : 0), nx = v.x + c.off + (eye.x - v.x - c.off) * own, nz = v.z + (eye.z - v.z) * own, lx = nx - c.x, lz = nz - c.z, l = Math.hypot(lx, lz), m = Math.min(l, (Math.max(v0, 1.5) + 0.8) * dt); if (l > 1e-3) { c.x += lx / l * m; c.z += lz / l * m; } [c.x, c.z] = free(c.x, c.z, 0.2, false); c.v = Math.min(5, Math.abs(before - c.s) / Math.max(dt, 1e-3) + 0.8);
    // at the grille: they throw themselves against it, and then stand there with their arms through
    const at = held && G.k > 0.9 && c.s < GS + 0.75; if (at && c.wall == null) { c.wall = GATE.z + 0.2; G.hit(c.x, 1); clang(0.45); rattle(1.2); game.doorShake = Math.max(game.doorShake || 0, 0.15); } if (at && Math.random() < dt * 2.4) { G.hit(c.x, 0.6); rattle(0.9); } if (!held) c.wall = null;
  }

  const A = {
    get active() { return !!S; }, get stage() { return S && S.stage; }, get state() { return S; }, get cast() { return cast; }, get room() { return S && S.room; },
    /** You can walk out there. */
    get walk() { return !!S && ['out', 'run'].includes(S.stage) && game.doorT > 0.9; },
    /** At the lobby, instead of the courtyard. */
    sink() { game.setState('below'); S = { stage: 'lobby', t: 0, pulls: 0, lever: 0, want: 0, room: null, dark: false, c: 0, told: 0, drip: 1, gate: 0, hold: 0 }; elev.setDisplay('1'); game.doorTarget = 0; },
    build() { const room = buildBasement(game.seed); scene.add(room.group); S.room = room; if (game.nextCorridor) game.nextCorridor.dispose(); game.nextCorridor = room; people(); },
    /** Straight to the bottom, doors shut (after dying there, and for tests). */
    retry() {
      empty(); if (S && S.room && S.room !== game.corridor && S.room !== game.nextCorridor) S.room.dispose(); S = { stage: 'lobby', t: 0, pulls: 0, lever: 0, want: 0, room: null, dark: false, c: 0, told: 0, drip: 1, gate: 0, hold: 0, again: true }; if (game.nextCorridor) { game.nextCorridor.dispose(); game.nextCorridor = null; } A.build(); const old = game.corridor; swap(S.room); if (old && old !== S.room) old.dispose(); game.nextCorridor = null; S.room.group.position.y = 0;
      game.setState('below'); game.doorT = game.doorTarget = 0; elev.setDoor(0); place(); game.floor = 1; elev.setDisplay('S3'); game.setPower(0.35); for (const p of game.passengers) p.inst.object.visible = true; flash.charge = Math.max(flash.charge, 0.8); audio.setMoving(false); to('stop'); if (gear.has('gun') && !gun.open) gun.refill();
    },
    update(dt) {
      if (!S || S.over || game.state !== 'below') return; S.t += dt; S.c += dt; see(); if (S.room) S.room.near(eye.z); const st = S.stage, room = S.room;
      if (st === 'lobby') { // nearly home
        if (S.t > 0.7 && !S.crack) { S.crack = true; audio.door(); game.doorTarget = 0.16; } if (S.t > 1.7 && game.doorTarget > 0) { game.doorTarget = 0; sfx.jam(v.set(0, 1.4, -1)); game.doorShake = 0.4; haptics.play('jam'); } if (S.t > 2.3 && S.t - dt <= 2.3) { sfx.stop(); game.setPower(0.3); game.fearPulse = 0.6; elev.setDisplay('?'); }
        if (S.t > 3.2 && !room) A.build(); if (S.t > 3.5) { room.group.position.y = -DEEP; to('sink'); audio.setMoving(true); audio.thunk(); haptics.play('liftStart'); audio.setDread(0.5); }
      } else if (st === 'sink') {
        const u = clamp(S.t / BELOW.sink), s = DEEP * (0.5 - 0.5 * Math.cos(Math.PI * u)); if (!S.swapped) { game.corridor.group.position.y = s; if (s > COR.storey * 0.6) { S.swapped = true; const up = game.corridor; swap(room); up.dispose(); game.nextCorridor = null; } } room.group.position.y = s - DEEP; game.setPower(Math.sin(S.t * 19) * Math.sin(S.t * 4.3) > 0.7 ? 0.08 : 0.3);
        const f = Math.min(BELOW.deep, Math.round(s / COR.storey)); if (f !== S.f) { S.f = f; elev.setDisplay(f ? 'S' + f : '1', '▼'); if (f) audio.passFloor(); }
        if (u >= 1) { room.group.position.y = 0; audio.setMoving(false); audio.thunk(); haptics.play('liftStop'); game.doorShake = 0.4; elev.setDisplay('S' + BELOW.deep); game.setPower(0.35); flash.charge = Math.max(flash.charge, 0.8); to('stop'); }
      } else if (st === 'stop') { if (S.t > 1.3 && game.doorTarget === 0) { audio.door(); game.doorTarget = 1; } if (game.doorT >= 1) { game.exploring = true; to('out'); if (!inVR() && !gear.has('gun')) gear.ready({ torch: false }); const p = game.passengers.find((q) => q.state === 'standing' && q.crew); if (p && crew.say) crew.say(p.inst, tr('YOU ARE NOT LEAVING US HERE?', '¿NO NOS VAS A DEJAR AQUÍ, VERDAD?'), { hold: 3 }); } }
      else if (st === 'out') {
        S.drip -= dt; if (S.drip < 0) { S.drip = 0.6 + Math.random() * 2.6; drip(); if (Math.random() < 0.25 && cast.length) whisper(v.set(cast[Math.floor(Math.random() * cast.length)].x, 1.5, -8)); }
        if (S.told === 0 && S.t > (game.passengers.length && !S.again ? 4 : 1)) { S.told = 1; say('START THE MOTOR. FAR END', 'PRENDE EL MOTOR. AL FONDO', 4); }
        S.lever += (S.want - S.lever) * Math.min(1, dt * (S.want ? 14 : 5)); room.pull(S.lever); if (S.want && S.lever > 0.96) { S.want = 0; S.pulls++; const p = LEVER.clone(); pull(p, S.pulls); sfx.clip(p, true); haptics.play('shutHard'); if (S.pulls === 2) { S.dark = 1.15; audio.lightPop(); } if (S.pulls >= BELOW.pulls) { S.want = 1; to('run'); room.motor(1); audio.setMoving(true); sfx.go(); audio.setDread(0.8); S.on = true; S.beat = BELOW.first; room.lamps(1, true); game.fearPulse = 0.6; for (const c of cast) { c.turn = Math.max(c.turn, 0.15); [c.s] = along(c.x, c.z); onWay(c.s, v); c.off = c.x - v.x; if (!c.jump) { [c.gait, c.gap, c.lane, c.k] = c.way; c.low = 0; } } if (!inVR() && gear.has('gun')) gear.setWorn('gun', false, { silent: true }); if (gear.has('gun') && !gun.open) gun.refill(); } }
        if (S.dark > 0) { S.dark -= dt; const on = S.dark <= 0; room.lamps(on ? 1 : 0, false); if (!S.turned && S.dark < 0.5) { S.turned = true; for (const c of cast) c.head = 1; } if (on) { audio.lightPop(); snd(v.set(0, 1.5, -11), 2.4, (o, n) => { for (let i = 0; i < 8; i++) audio._noise(o, n + i * 0.03, 0.035, { type: 'bandpass', f: 900 + (i * 577) % 1500, q: 4, a: 0.001, vol: 1 }); }); game.fearPulse = 0.5; haptics.play('jam'); } }
        for (const c of cast) { // before that: only the one you have just walked past, and only behind your back
          const d = Math.hypot(c.x - eye.x, c.z - eye.z), ahead = ((c.x - eye.x) * dir.x + (c.z - eye.z) * dir.z) / Math.max(0.1, d); if (!S.turned && d < 2.6 && ahead < 0.1) c.head = Math.min(1, c.head + dt * 0.8); }
      } else if (st === 'run') {
        S.lever += (1 - S.lever) * Math.min(1, dt * 10); room.pull(S.lever); S.beat -= dt; if (S.beat <= 0) { S.on = !S.on; S.beat = S.on ? BELOW.lit * (0.75 + Math.random() * 0.5) : BELOW.dark * (0.85 + Math.random() * 0.3); room.lamps(S.on ? 1 : 0, true); if (S.on) audio.lightPop(); haptics.play('touch', 'both'); }
        if (S.t > 0.25 && S.told < 2) { S.told = 2; say('RUN!', '¡CORRE!', 2.2); const p = game.passengers.find((q) => q.state === 'standing' && q.crew); if (p && crew.say) crew.say(p.inst, tr('RUN! RUN!', '¡CÓRRELE! ¡CÓRRELE!'), { hold: 2 }); }
        const [me] = along(eye.x, eye.z), inside = eye.z > -0.95, k = speed(), G = room.gate; let near = 9; if (me < (S.best ?? 99) - 0.5) { S.best = me; S.idle = 0; } else S.idle = (S.idle || 0) + dt; // (you stand there: everybody comes)
        gateway(dt, me); jumps(); const lead = cast.filter((c) => c.chase).sort((a, b) => a.s - b.s);
        for (const c of cast) {
          if (c.jump) continue; c.head = 1; c.arms = Math.min(1, c.arms + dt * 2); const d = Math.hypot(c.x - eye.x, c.z - eye.z); if (!c.chase) { if (!S.on) c.turn = Math.min(1, c.turn + dt * 3); if (c.s > me + 2.5 || (S.idle > 4.5 && !inside)) c.chase = true; } // (once you have passed them)
          if (c.stun > 0) c.stun -= dt; c.go = false;
          if (c.chase && !S.on && S.t > BELOW.first && c.stun <= 0) { c.go = c.came = true; c.turn = Math.min(1, c.turn + dt * 6); if (c.gait === 'crawl') c.low = Math.min(1, c.low + dt * 5); march(c, dt, me, inside, k, lead); if (Math.random() < dt * (c.gait === 'crawl' ? 4 : 7)) c.gait === 'crawl' ? sfx.crunch(v.set(c.x, 0, c.z)) : audio.step(v.set(c.x, 0, c.z), 0.7); }
          if (c.chase) near = Math.min(near, d); if (c.chase && !S.on && S.t > BELOW.first && d < BELOW.reach + (c.gait === 'crawl' ? 0.15 : 0) && game.doorT > 0.35 && !(G.k > 0.9 && G.torn < 0.5 && (c.z < GATE.z) !== (eye.z < GATE.z))) { caught(c); return; } }
        audio.setPresence(clamp(1.4 - near / 4)); if (inside) { S.in = (S.in || 0) + dt; if (S.in > 0.9 && S.gate >= 1 && game.doorTarget === 1 && !S.told3) { S.told3 = true; say('SHUT THEM!', '¡CIERRA!', 2); } } else S.in = 0;
        if (game.doorTarget === 0 && game.doorT <= 0) { game.exploring = false; room.lamps(0, true); audio.lightPop(); to('shut'); S.hits = 0; audio.setPresence(0.6); }
      } else if (st === 'shut') { // they are at the glass
        if (S.t > 0.8 && !S.faces) { S.faces = true; if (S.gate === 1) { S.gate = 2; room.gate.torn = 1; clang(1.4); } // one flat on the glass, one who has crept up under it, the rest where the light caught them: near, far, one still on his way under the grille
          const l = cast.filter((c) => !c.jump).sort((a, b) => a.s - b.s), up = l.filter((c) => c.gait !== 'crawl'), low = l.filter((c) => c.gait === 'crawl'), AT = [[-0.34, -1.5], [0.62, -2.15], [-0.9, -3.3], [0.35, -4.4], [1.5, -5.0], [-0.4, -7.2], [0.5, -8.0]]; for (const c of l) c.chase = false; up.forEach((c, i) => { const q = AT[i]; if (!q) { c.D.hidden = true; return; } [c.x, c.z] = q; c.turn = c.head = 1; c.arms = i < 4 ? 1 : 0; c.came = i > 0; c.wall = i === 0 ? -1.13 : null; c.ph += i * 1.3; }); low.forEach((c, i) => { [c.x, c.z] = [[0.34, -1.95], [-0.5, -5.9]][i] || [2, -9]; c.turn = c.low = 1; c.came = true; });
          room.lamps(1, true); audio.lightPop(); game.fearPulse = 0.9; haptics.play('jam'); audio.bang(v.set(0.3, 1.4, -1.1)); game.doorShake = 0.5; }
        if (S.faces && S.hits < 3 && S.t > 1.3 + S.hits * 0.42) { S.hits++; audio.bang(v.set(S.hits % 2 ? -0.3 : 0.3, 1.4, -1.1)); game.doorShake = 0.4; haptics.play('shutHard'); }
        if (S.t > 2.9) { room.lamps(0.0, true); game.setPower(1); audio.setMoving(true); audio.thunk(); haptics.play('liftStart'); audio.setPresence(0); audio.setDread(0.1); const up = game.makeCorridorFor(1); up.group.position.y = DEEP; if (up.setTall) up.setTall(false); game.nextCorridor = up; S.f = -1; to('rise'); }
      } else if (st === 'rise') {
        const u = clamp(S.t / BELOW.rise), s = DEEP * (0.5 - 0.5 * Math.cos(Math.PI * u)); if (game.nextCorridor) { game.nextCorridor.group.position.y = DEEP - s; if (s > DEEP - COR.storey * 0.6) { empty(); const up = game.nextCorridor; swap(up); if (up.setTall) up.setTall(true); room.dispose(); game.nextCorridor = null; } else room.group.position.y = -s; } else game.corridor.group.position.y = DEEP - s;
        const f = BELOW.deep - Math.min(BELOW.deep, Math.round(s / COR.storey)); if (f !== S.f) { S.f = f; elev.setDisplay(f ? 'S' + f : '1', f ? '▲' : ''); }
        if (u >= 1) { game.corridor.group.position.y = 0; S = null; audio.setMoving(false); audio.ding(); audio.thunk(); haptics.play('liftStop'); game.setState('opening'); game.doorTarget = 1; audio.door(); return; }
      }
      if (S && S.room && S.stage !== 'rise') for (const c of cast) { if (S.stage === 'shut' || (S.stage === 'run' && !S.on)) c.t += dt; pose(c, dt, !!c.go && !S.on, !!c.came && !c.go); c.D.group.visible = Math.abs(S.room.group.position.y) < 3 && !c.D.hidden && !(c.jump === 'drop' && !c.j); }
    },
    /** CLOSE. True when it does something. */
    close() { see(); if (S && S.stage === 'run' && game.doorTarget === 1 && eye.z > -0.95) { if (S.gate < 1) { hint(true); return false; } game.doorTarget = 0; return true; } return false; },
    /** The lever, from afar (tap, click, trigger) or with the hand on it. */
    select(ray) { if (!S || S.stage !== 'out' || S.want || S.dark > 0) return false; see(); if (Math.hypot(eye.x - LEVER.x, eye.z - LEVER.z) > 2.3 || ray.ray.distanceToPoint(v.copy(LEVER)) > 0.42) return false; S.want = 1; sfx.strain(LEVER.clone()); haptics.play('strain', 'both'); return true; },
    grab(p) { if (S && S.stage === 'run' && S.gate < 1 && p.distanceTo(GATE.lock) < 0.3 && eye.z > GATE.z) { release(); return true; } if (!S || S.stage !== 'out' || S.want || S.dark > 0 || p.distanceTo(v.set(LEVER.x, 1.6, LEVER.z)) > 0.32) return false; S.want = 1; sfx.strain(LEVER.clone()); return true; },
    /** A shot (main.js: shoot). 'gate': the padlock; 'them': one of them goes down for a moment; null: nothing of ours. */
    shoot(ray) {
      if (!S || !['out', 'run'].includes(S.stage)) return null; see(); const L = GATE.lock, R = ray.ray, live = S.stage === 'run'; if (live && gear.has('gun') && !gun.open) audio.later(() => { if (S && S.stage === 'run' && !gun.open && gun.live < 2) gun.refill(); }, 200); // (nobody has time to load down there)
      if (live && S.gate < 1 && eye.z > GATE.z + 0.35 && R.distanceToPoint(L) < 0.3 + 0.03 * eye.distanceTo(L) && R.direction.dot(v.copy(L).sub(R.origin)) > 0) { release(); return 'gate'; }
      let hit = null, best = 0.34; for (const c of cast) { if (c.jump ? !c.j || c.jump === 'drop' : false) continue; v.set(c.x, c.low > 0.5 ? 0.3 : clamp(R.origin.y + R.direction.y * Math.hypot(c.x - R.origin.x, c.z - R.origin.z), 0.3, 1.75), c.z); if (R.direction.dot(v2.copy(v).sub(R.origin)) < 0) continue; const d = R.distanceToPoint(v); if (d < best) { best = d; hit = c; } }
      if (!hit || !live) return null; hit.stun = 1.5; if (!hit.jump) { hit.s += 0.5; hit.gait = 'crawl'; hit.low = 1; hit.came = true; } audio.shriek(v.set(hit.x, 1, hit.z)); haptics.play('touch', 'both'); return 'them';
    },
    /** Where the head may be. */
    clamp(h) {
      let { x, z } = h; if (z > -1.35) { const lim = z > -0.83 ? 0.78 + GROW : 0.4; if (z > -1.25 || Math.abs(x) < 0.9) x = clamp(x, -lim, lim); else z = -1.36; z = Math.min(0.82 + GROW, z); } else { x = clamp(x, -HX + 0.28, HX - 0.28); if (z > -1.45 && Math.abs(x) > 0.42) z = -1.45; z = Math.max(Z1 + 0.3, z); }
      const G = S && S.room && S.room.gate; [x, z] = free(x, z, 0.24, G && G.k > 0.25 && G.torn < 0.5); if (z < -1.45) { x = clamp(x, -HX + 0.28, HX - 0.28); z = Math.max(Z1 + 0.3, z); } return [x, z];
    },
    /** Everything put away (menu, another night). */
    drop() { empty(); if (S && S.room && S.room !== game.corridor && S.room !== game.nextCorridor) S.room.dispose(); S = null; },
  };
  return A;
}
