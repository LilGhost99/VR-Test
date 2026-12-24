// The floor turns with whatever is standing on it. When a visitor drops the act (inst.m > 0) the lights blink and the hall is another place.
//   altar  the bride's: candles come alight down both walls, white cloth and dead flowers, a bell. Then they go out one by one, towards you.
//   party  the child's: balloons rise from the floor, streamers, a music box running down. All of them turn round at once.
//   flip   the mimic's: the whole hall upside down, and it hangs there too, copying you.
//   grins (smiler) eyes (watcher) hands (crawler) web (spider) flesh (open face) meat (butcher) crowd (rider) void (hollow) rows (twins)
//   float (floater); and those that bend the hall itself: stretch (tall man) long (reversed) tilt (neck snap) lean (backknees).
//   blood, burn, doors   anybody's. disguise.js HALL says whose is whose.
// Dice are Math.random on purpose: the same night never plays the same way twice. Mostly their own, now and then somebody else's.
// Never on people, and only once it has shown itself: until then the hall says nothing.
import * as THREE from 'three';
import { propMesh } from './style/wear.js';
import { makeRng, mat, flat, canvasTex } from './psx.js';
import { audio } from './audio.js';
import { balloonFace } from './visitors/monsters_feast.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), EY = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), W = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const STYLES = ['altar', 'party', 'flip', 'blood', 'burn', 'doors', 'grins', 'eyes', 'hands', 'web', 'flesh', 'meat', 'crowd', 'void', 'rows', 'float', 'stretch', 'long', 'tilt', 'lean'];
const ANY = ['blood', 'burn', 'doors', 'blood', 'burn', 'eyes', 'hands', 'crowd', 'void', 'tilt', 'float']; // anybody's
const LAMP = { altar: 0xffa040, party: 0xd87a8a, flip: 0x8fa898, blood: 0xe0402a, burn: 0xff6a22, doors: 0xc03a24 };

export function createShift({ game, camera, events, haptics }) {
  let S = null;
  const snd = (p, vol, f, life) => { if (!audio.ready) return; f(audio.at(p, vol, life), audio.now); };
  const bell = (z, vol = 1.6) => snd(V.set(0, 1.6, z), vol, (o, n) => { for (const [f, a, d] of [[196, 0.5, 4], [233, 0.22, 3], [392, 0.26, 2.4], [587, 0.12, 1.5], [99, 0.4, 4.5]]) audio._tone(o, n, d, { f, f2: f * 0.996, a: 0.004, vol: a }); }, 5);
  /** A tune of its own, in three, slower with every bar. */
  const box = (z) => snd(V.set(0, 1.2, z), 1.5, (o, n) => { let t = n; [76, 79, 84, 83, 79, 76, 77, 81, 79, 74, 77, 76, 72, 75, 71, 70].forEach((k, i) => { const f = 440 * 2 ** ((k - 69 - i * 0.09) / 12); audio._tone(o, t, 0.9, { f, f2: f * 0.985, a: 0.002, vol: 0.22 }); audio._tone(o, t, 0.25, { f: f * 4.02, f2: f * 4, a: 0.001, vol: 0.05 }); t += 0.2 + i * 0.024; }); }, 9);
  const groan = (z) => snd(V.set(0, 1, z), 2, (o, n) => { audio._tone(o, n, 2.6, { type: 'sawtooth', f: 62, f2: 29, a: 0.3, vol: 0.25 }); audio._noise(o, n, 2.4, { type: 'bandpass', f: 240, f2: 90, q: 2, a: 0.4, vol: 0.6 }); }, 3.5);

  // ---- pieces
  const put = (o) => { S.g.add(o); return o; };
  const many = (geo, m, n) => { const q = new THREE.InstancedMesh(geo, m, n); q.frustumCulled = false; for (let i = 0; i < n; i++) q.setMatrixAt(i, ZERO); return put(q); };
  /** Both walls, from the ceiling down: a drawn sheet that is let down. */
  function sheet(draw) { const t = canvasTex(96, 48, draw), m = mat({ map: t, transparent: true, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), h = S.at.height, L = 13.4, out = []; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
    for (const s of [-1, 1]) { const q = put(new THREE.Mesh(new THREE.PlaneGeometry(L, h).translate(0, -h / 2, 0), m)); q.position.set(s * 1.178, h, -1.5 - L / 2); q.rotation.y = -s * Math.PI / 2; q.scale.y = 0.001; out.push(q); } return out; }

  /** Everything of this storey but who stands there, in one group: to turn, stretch or bend. right(): put back. */
  function hall() { const at = S.at, v = game.visitor, F = S.F = new THREE.Group(); F.name = 'bent hall'; for (const c of at.group.children.slice()) if (c !== S.g && !(v && (c === v.inst.object || c === v.wrap || (v.real && c === v.real.object))) && !game.bodies.some((b) => b.inst.object === c)) F.add(c); at.group.add(F); return F; }
  function right() { const F = S.F; if (F) { for (const c of F.children.slice()) S.at.group.add(c); F.removeFromParent(); } S.F = null; }

  const PLAY = {
    altar: {
      make() {
        const r = S.r, C = S.c = [], parts = []; for (let z = -2.7, i = 0; z > -12.6; z -= 0.62, i++) for (const s of [-1, 1]) for (let j = 0; j < 2; j++) { const x = s * (1.09 - j * 0.12 + r.range(-0.03, 0.02)), q = z + r.range(-0.2, 0.2), h = r.range(0.07, 0.34) * (j ? 0.6 : 1); C.push({ x, y: h, z: q }); parts.push([new THREE.CylinderGeometry(0.024, 0.03, h, 5), i % 2 ? 0xa89e82 : 0xb8ae92, x, h / 2, q]); if (r() < 0.5) parts.push([new THREE.CylinderGeometry(0.05, 0.075, 0.012, 6), 0x9a9076, x, 0.012, q]); }
        for (let z = -3.2; z > -12; z -= 1.75) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const u = (i - 3) / 3.5; parts.push([[0.02, 0.09, 0.28], i % 2 ? 0x8f8872 : 0xa69e86, s * 1.165, 2.05 - 0.26 * (1 - u * u), z + u * 0.85, u * -0.42]); if (i === 0) for (let j = 0; j < 5; j++) parts.push([new THREE.IcosahedronGeometry(0.05, 0), [0x3a2418, 0x4a3a28, 0x2c1a14][j % 3], s * (1.13 - (j % 2) * 0.04), 2.02 + Math.sin(j * 2.4) * 0.06, z + u * 0.85 + Math.cos(j * 2.4) * 0.07]); }
        put(propMesh(parts, { side: THREE.DoubleSide })); C.sort((a, b) => a.z - b.z); S.f = many(new THREE.ConeGeometry(0.021, 0.1, 5), flat({ color: 0xffdc8c }), C.length); bell(-9);
      },
      update(dt, t) {
        if (t > 1.5 && !S.b2) { S.b2 = 1; bell(-8); } if (t > 3 && !S.b3) { S.b3 = 1; bell(-7); } const n = S.c.length, on = smooth(0.1, 1.1, t) * n, off = clamp((t - 3) / 6.5) * n; let lit = 0;
        S.c.forEach((c, i) => { const k = i < on && i >= off ? 1 : 0; if (k) lit++; const j = 0.85 + 0.25 * Math.sin(t * 17 + i * 2.7) * Math.sin(t * 6.1 + i); S.f.setMatrixAt(i, k ? M.compose(V.set(c.x, c.y + 0.045 * j, c.z), Q.setFromEuler(E.set(Math.sin(t * 5 + i) * 0.12, 0, 0)), W.set(1, j, 1)) : ZERO); }); S.f.instanceMatrix.needsUpdate = true; const q = lit / n, fl = 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7.7);
        S.lamp(1, 0, 0.6, -5.2, LAMP.altar, 3.6 * q * fl + 0.12); S.lamp(2, 0, 0.7, -10.5, LAMP.altar, 2.6 * Math.min(1, on / n) * (off < n * 0.45 ? 1 : 0.05) * fl);
      },
    },
    party: {
      make() {
        const r = S.r, B = S.c = [], cols = [0x7e2420, 0x3c5668, 0xa8903c, 0x5a6a44, 0x8a5a68], n = 30, parts = []; for (let i = 0; i < n; i++) { const x = r.range(-0.95, 0.95), z = -2.5 - r.range(0, 1) ** 1.3 * 9.5; B.push({ x, z, d: r.range(0, 1.5), v: r.range(0.9, 1.5), y: -0.4, top: S.at.height - 0.24 - r.range(0, 1) ** 2 * 0.6, w: r.range(0, 6), k: r.range(0.85, 1.15), on: true, a: Math.PI }); }
        const g = new THREE.IcosahedronGeometry(0.17, 1).scale(1, 1.2, 1); S.b = many(g, mat({ color: 0xffffff }), n); B.forEach((b, i) => S.b.setColorAt(i, new THREE.Color(cols[i % 5]))); S.b.instanceColor.needsUpdate = true;
        S.k = many(new THREE.CylinderGeometry(0.174, 0.174, 0.27, 7, 1, true, -0.85, 1.7), new THREE.MeshBasicMaterial({ map: balloonFace(canvasTex), alphaTest: 0.5 }), n); S.s = many(new THREE.BoxGeometry(0.005, 0.9, 0.005).translate(0, -0.66, 0), mat({ color: 0x8a8470 }), n);
        for (let z = -2.6; z > -12; z -= 1.9) for (let i = 0; i < 11; i++) { const u = i / 5 - 1, y = S.at.height - 0.12 - 0.3 * (1 - u * u); parts.push([new THREE.ConeGeometry(0.075, 0.17, 3), cols[(i + Math.round(-z)) % 5], u * 1.12, y - 0.08, z + u * 0.3, Math.PI, 0, 0], [[0.23, 0.008, 0.008], 0x6a6450, u * 1.12, y, z + u * 0.3, 0, 0, u * 0.45]); }
        put(propMesh(parts, { side: THREE.DoubleSide })); box(-5);
      },
      update(dt, t) {
        const cam = S.eye, turn = smooth(2.3, 2.9, t); if (t > 2.3 && !S.t1) { S.t1 = 1; groan(-5); if (haptics) haptics.play('jam'); }
        if (t > 3.6 && (S.pop = (S.pop ?? 0) - dt) < 0) { S.pop = 0.35 + Math.random() * 0.9; const L = S.c.filter((b) => b.on && b.y > 1); if (L.length > 9) { const b = L[Math.floor(Math.random() * L.length)]; b.on = false; if (audio.ready) audio.lightPop(); } }
        S.c.forEach((b, i) => { const u = Math.max(0, t - b.d); b.y = Math.min(b.top, -0.35 + u * b.v); const x = b.x + Math.sin(t * 0.8 + b.w) * 0.05, y = b.y + (b.y >= b.top ? Math.sin(t * 1.2 + b.w) * 0.025 : 0); if (!b.on) { S.b.setMatrixAt(i, ZERO); S.k.setMatrixAt(i, ZERO); S.s.setMatrixAt(i, ZERO); return; }
          const at = Math.atan2(cam.x - x, cam.z - b.z); Q.setFromEuler(E.set(0, at + Math.PI * (1 - turn), 0)); M.compose(V.set(x, y, b.z), Q, W.setScalar(b.k)); S.b.setMatrixAt(i, M); S.k.setMatrixAt(i, M); S.s.setMatrixAt(i, M); }); for (const q of [S.b, S.k, S.s]) q.instanceMatrix.needsUpdate = true;
        const c = Math.floor(t * 1.6) % 3; S.lamp(1, 0, 1.9, -4.6, turn > 0.5 ? 0xb03028 : [0xd87a8a, 0x8a9a5a, 0xd0a050][c], 2.6); S.lamp(2, 0, 1.6, -9.5, turn > 0.5 ? 0x8a2018 : 0xb88a60, 2.2);
      },
    },
    flip: {
      make() {
        const at = S.at, v = game.visitor, F = hall(); F.scale.y = -1; F.position.y = at.height;
        // it hangs there as well, more than once
        const h = v && v.inst.h, dbl = S.own && h && events.KINDS.mirror.double; if (dbl) { S.D = [0, 1, 2].map((i) => { const D = dbl(v.inst.object, h.face.mesh); for (const m of D.group.children) { m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse.identity(); m.frustumCulled = false; } const G = new THREE.Group(); G.add(D.group); G.position.set((i - 1) * 0.62, at.height - 0.06, -0.9 - i * 1.5); G.scale.set(i % 2 ? 1 : -1, -1, 1); S.g.add(G); return D; }); }
        groan(-4);
      },
      update(dt, t) { S.lamp(1, 0, 0.35, -4.4, LAMP.flip, 2.4 * (Math.random() < 0.04 ? 0.3 : 1)); S.lamp(2, 0, 0.35, -9.5, LAMP.flip, 1.8); },
      free() { right(); if (S.D) for (const D of S.D) D.dispose(); S.D = null; },
    },
    blood: {
      make() { const r = S.r; S.w = sheet((g, w, h) => { g.clearRect(0, 0, w, h); for (let x = 0; x < w; x++) { const q = 4 + r() ** 2.2 * h * 1.05, c = r(); g.fillStyle = c < 0.3 ? '#5e120c' : c < 0.7 ? '#4a0d08' : '#380a06'; g.fillRect(x, 0, 1, q); if (c < 0.2) g.fillRect(x - 1, 0, 3, q * 0.7); } }); groan(-5); snd(V.set(0, 2, -4), 1.2, (o, n) => audio._noise(o, n, 3, { type: 'bandpass', f: 700, f2: 300, q: 1, a: 0.5, vol: 0.5 }), 4); },
      update(dt, t) { const k = smooth(0, 3.2, t); for (const q of S.w) q.scale.y = Math.max(0.001, k); S.lamp(1, 0, 2.2, -4.6, LAMP.blood, 2.3); S.lamp(2, 0, 2.2, -10, LAMP.blood, 1.6); },
    },
    burn: {
      make() {
        const r = S.r; S.w = sheet((g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const x = r.int(-6, w), y = h - r() ** 1.6 * h, a = r.int(5, 18); g.fillStyle = ['#0c0a08', '#14100c', '#1c140e', '#0a0806'][i % 4]; g.fillRect(x, y, a, h - y); } for (let i = 0; i < 40; i++) { g.fillStyle = i % 3 ? '#8a3210' : '#d0701c'; g.fillRect(r.int(0, w), r.int(h * 0.4, h), r.int(1, 3), 1); } });
        for (const q of S.w) { q.geometry.translate(0, S.at.height, 0); q.position.y = 0; } // (from the floor up)
        const n = 130, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = r.range(-1.1, 1.1); P[i * 3 + 1] = -r.range(0, 2.6); P[i * 3 + 2] = -1.6 - r.range(0, 10); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); S.p = put(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff8a2a, size: 0.028 }))); S.p.frustumCulled = false;
        snd(V.set(0, 1, -5), 1.8, (o, n0) => { audio._noise(o, n0, 6, { type: 'lowpass', f: 420, f2: 300, a: 0.8, vol: 0.8 }); for (let i = 0; i < 26; i++) audio._noise(o, n0 + 0.3 + i * 0.2 * (0.6 + Math.random()), 0.03, { type: 'highpass', f: 2200, a: 0.001, vol: 0.5 }); }, 8);
      },
      update(dt, t) { const k = smooth(0, 2.4, t), P = S.p.geometry.attributes.position; for (const q of S.w) q.scale.y = Math.max(0.001, k); for (let i = 0; i < P.count; i++) { let y = P.getY(i) + dt * (0.5 + (i % 7) * 0.09); if (y > 2.6) y = 0; P.setXYZ(i, P.getX(i) + Math.sin(t * 2 + i) * dt * 0.12, y, P.getZ(i)); } P.needsUpdate = true; const f = 0.75 + 0.25 * Math.sin(t * 11) * Math.sin(t * 7.3); S.lamp(1, 0, 0.4, -4.8, LAMP.burn, 3 * k * f + 0.3); S.lamp(2, 0, 0.4, -9.8, LAMP.burn, 3 * k * f + 0.2); },
    },
    doors: {
      make() { S.bang = 0; },
      update(dt, t) { const L = S.at.life; if (L) L.rooms.forEach((o, i) => { const v = game.visitor; if (v && v.room === o) return; const beat = Math.floor((t - i * 0.23) / 0.62); if (t > i * 0.23 && beat !== o._beat && t < 5) { o._beat = beat; L.swing(o, beat % 2 ? 0 : 1, 0.16); } }); if (t - S.bang > 0.31 && t < 5) { S.bang = t; if (audio.ready) audio.bang(V.set((Math.random() < 0.5 ? -1 : 1) * 1.2, 1.1, -3 - Math.random() * 8).clone()); } S.lamp(1, 0, 2.2, -4.6, LAMP.doors, Math.sin(t * 19) * Math.sin(t * 5.3) > 0.1 ? 2.6 : 0.2); S.lamp(2, 0, 2.2, -10, LAMP.doors, Math.sin(t * 23) > 0 ? 2 : 0.1); },
    },
    // ---- the rest of them (disguise.js, HALL)
    grins: { // smiles come up on the walls, and then there are more, and larger
      make() {
        const grin = (g, x, y, w, c) => { const H = Math.max(5, Math.round(w * 0.34)); for (let i = 0; i < w; i++) { const u = i / (w - 1) * 2 - 1, top = Math.round(y + (1 - u * u) * w * 0.26), n = Math.max(2, Math.round((1 - Math.abs(u) ** 3) * H)); g.fillStyle = '#080504'; g.fillRect(x + i, top - 1, 1, n + 2); if (i % 3 && n > 3) { const q = Math.floor((n - 1) / 2); g.fillStyle = c; g.fillRect(x + i, top, 1, q); g.fillRect(x + i, top + q + 1, 1, n - q - 1); } } };
        const r = S.r; S.w = [sheet((g, w, h) => { g.clearRect(0, 0, w, h); for (const [x, y, q] of [[6, 14, 20], [40, 27, 16], [70, 8, 22]]) grin(g, x, y, q, '#d6ccaa'); }), sheet((g, w, h) => { g.clearRect(0, 0, w, h); for (const [x, y, q] of [[24, 4, 40], [2, 30, 30], [60, 28, 34]]) grin(g, x, y, q, '#e4dab8'); })]; for (const q of S.w.flat()) { q.scale.y = 1; q.visible = false; } groan(-5);
      },
      update(dt, t) { if (t > 0.1) for (const q of S.w[0]) q.visible = true; if (t > 1.7 && !S.b) { S.b = 1; for (const q of S.w[1]) q.visible = true; if (audio.ready) audio.giggle(V.set(0, 1.4, -6).clone()); haptics.play('jam'); } S.lamp(1, 0, 2.1, -4.6, 0xd8b048, t > 1.6 && t < 1.74 ? 0 : 2.6); S.lamp(2, 0, 2.1, -10, 0xb88a30, 1.9); },
    },
    eyes: { // they open one after another, and they are all looking at you
      make() {
        const r = S.r, n = 84, C = S.c = [], tex = (draw) => canvasTex(16, 10, draw); for (let i = 0; i < n; i++) { const up = i % 6 === 0, s = i % 2 ? 1 : -1; C.push({ s, up, x: up ? r.range(-1, 1) : s * 1.17, y: up ? S.at.height - 0.02 : r.range(0.25, S.at.height - 0.25), z: -2 - r.range(0, 1) ** 1.4 * 10.5, k: r.range(1.1, 2.9), d: r.range(0, 2.2), b: r.range(0, 5) }); }
        const white = tex((g) => { g.clearRect(0, 0, 16, 10); for (let x = 0; x < 16; x++) { const u = (x - 7.5) / 8, q = Math.round((1 - u * u) * 4.6); g.fillStyle = '#1a0a08'; g.fillRect(x, 5 - q, 1, q * 2); if (q > 1) { g.fillStyle = x % 5 === 0 ? '#b88a78' : '#d0c8ac'; g.fillRect(x, 5 - q + 1, 1, q * 2 - 2); } } });
        S.o = many(new THREE.PlaneGeometry(0.24, 0.15), new THREE.MeshBasicMaterial({ map: white, alphaTest: 0.5, color: 0xd0c8b0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), n); S.i = many(new THREE.CircleGeometry(0.034, 7), flat({ color: 0x0c0604, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -9 }), n); groan(-6);
      },
      update(dt, t) {
        const N = new THREE.Vector3(), U = new THREE.Vector3(), to = new THREE.Vector3(); S.c.forEach((c, i) => { let k = smooth(c.d, c.d + 0.18, t); const b = (t + c.b) % 5; if (b < 0.16) k *= Math.abs(b - 0.08) / 0.08; Q.setFromEuler(E.set(c.up ? Math.PI / 2 : 0, c.up ? 0 : -c.s * Math.PI / 2, 0)); M.compose(V.set(c.x, c.y, c.z), Q, W.set(c.k, Math.max(0.001, c.k * k), 1)); S.o.setMatrixAt(i, M);
          N.set(1, 0, 0).applyQuaternion(Q); U.set(0, 1, 0).applyQuaternion(Q); to.copy(S.eye).sub(V).normalize(); const n = c.up ? W.set(0, -1, 0) : W.set(-c.s, 0, 0); V.addScaledVector(N, clamp(to.dot(N), -0.8, 0.8) * 0.062 * c.k).addScaledVector(U, clamp(to.dot(U), -0.8, 0.8) * 0.03 * c.k).addScaledVector(n, 0.004); M.compose(V, Q, W.set(c.k, Math.max(0.001, c.k * k), 1)); S.i.setMatrixAt(i, M); }); S.o.instanceMatrix.needsUpdate = S.i.instanceMatrix.needsUpdate = true;
        S.lamp(1, 0, 2.2, -4.6, 0x9aa088, 1.7); S.lamp(2, 0, 2.2, -10, 0x7a8a78, 1.3);
      },
    },
    hands: { // prints of hands, wet, coming along the walls, the floor and the ceiling. Towards you
      make() {
        const r = S.r, n = 64, C = S.c = []; for (let i = 0; i < n; i++) { const w = i % 4, z = -12.5 + i / n * 10.3 + r.range(-0.2, 0.2); C.push({ w, z, a: r.range(-0.6, 0.6), k: r.range(1.1, 1.8), u: r.range(-0.95, 0.95), y: r.range(0.4, 2.3), m: r() < 0.5 ? -1 : 1 }); }
        const t = canvasTex(16, 18, (g) => { g.clearRect(0, 0, 16, 18); g.fillStyle = '#a82a18'; g.fillRect(4, 8, 8, 7); g.fillStyle = '#942214'; for (const [x, y, h] of [[4, 2, 6], [6, 0, 8], [9, 1, 7], [11, 3, 5]]) g.fillRect(x, y, 2, h); g.fillRect(1, 9, 3, 2); g.fillRect(2, 11, 2, 1); g.fillStyle = '#4a0d08'; g.fillRect(5, 15, 1, 3); g.fillRect(9, 14, 1, 3); });
        S.h = many(new THREE.PlaneGeometry(0.21, 0.24), mat({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, emissive: 0x4a0c06 }), n); S.n = 0;
      },
      update(dt, t) {
        const want = Math.min(S.c.length, Math.floor(smooth(0, 1, t / 3.4) * S.c.length)); if (want > S.n) { for (let i = S.n; i < want; i++) { const c = S.c[i], H = S.at.height; if (c.w < 2) { const s = c.w ? 1 : -1; V.set(s * 1.176, c.y, c.z); Q.setFromEuler(EY.set(0, -s * Math.PI / 2, c.a)); } else { const up = c.w === 2; V.set(c.u, up ? H - 0.012 : 0.012, c.z); Q.setFromEuler(EY.set(up ? Math.PI / 2 : -Math.PI / 2, 0, c.a + Math.PI)); } S.h.setMatrixAt(i, M.compose(V, Q, W.set(c.m * c.k, c.k, 1))); if (i % 2 === 0) snd(V, 1.3, (o, n) => { audio._noise(o, n, 0.07, { type: 'lowpass', f: 900, f2: 300, a: 0.001, vol: 1 }); audio._noise(o, n + 0.02, 0.12, { type: 'bandpass', f: 1500, q: 1.5, a: 0.004, vol: 0.3 }); }, 0.4); } S.n = want; S.h.instanceMatrix.needsUpdate = true; }
        S.lamp(1, 0, 2.2, -4.6, 0xb0a888, 2 * (Math.sin(t * 21) * Math.sin(t * 4.7) > 0.75 ? 0.3 : 1)); S.lamp(2, 0, 2.2, -10, 0x8a8068, 1.4);
      },
    },
    web: { // it has been living here for a long time
      make() {
        const r = S.r, H = S.at.height, parts = [], a = new THREE.Vector3(), b = new THREE.Vector3(), thread = (p, q, w) => { const l = p.distanceTo(q); parts.push([new THREE.BoxGeometry(w, l, w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, q.clone().sub(p).normalize())), r() < 0.5 ? 0x9a9684 : 0x7c7868, (p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2]); };
        for (let z = -2.4; z > -12; z -= 1.15) for (const s of [-1, 1]) { const c = new THREE.Vector3(s * 1.15, H - 0.05, z); const E_ = []; for (let i = 0; i < 5; i++) { const u = i / 4; E_.push(new THREE.Vector3(s * (1.17 - 0.85 * u), H - 0.03 - 1.15 * (1 - u), z + r.range(-0.15, 0.15))); thread(c, E_[i], 0.007); } for (const k of [0.35, 0.62, 0.9]) for (let i = 0; i < 4; i++) thread(a.lerpVectors(c, E_[i], k).clone(), b.lerpVectors(c, E_[i + 1], k).clone(), 0.005); if (r() < 0.6) thread(c, new THREE.Vector3(-s * 1.17, r.range(1.95, H - 0.1), z - r.range(0, 0.9)), 0.007); if (r() < 0.6) thread(new THREE.Vector3(s * 1.17, r.range(0.4, 1.4), z), new THREE.Vector3(s * r.range(0.8, 1), 0.01, z - r.range(0.1, 0.5)), 0.006); }
        put(propMesh(parts)); const cocoon = []; for (let i = 0; i < 9; i++) cocoon.push([new THREE.CylinderGeometry([0.05, 0.1, 0.13, 0.19, 0.22, 0.2, 0.16, 0.12, 0.07][i], [0.1, 0.13, 0.19, 0.22, 0.2, 0.16, 0.12, 0.07, 0.03][i], 0.17, 8), i % 2 ? 0x8f8b78 : 0xa39f8a, (i % 2 ? 0.01 : -0.01), -0.55 - i * 0.165, 0, 0, i * 0.6, i % 2 ? 0.07 : -0.07]); cocoon.push([[0.012, 0.5, 0.012], 0x9a9684, 0, -0.24, 0], [[0.05, 0.2, 0.04], 0x8a6a50, 0.17, -1.25, 0.08, 0.3, 0, 0.5], [[0.09, 0.05, 0.05], 0x120c08, 0, -0.78, 0.15]);
        S.k = [[-0.72, -3.6], [0.78, -5.3], [-0.6, -7.6], [0.55, -9.8]].map(([x, z]) => { const q = put(propMesh(cocoon)); q.position.set(x, H, z); q.rotation.order = 'YXZ'; q.rotation.y = r.range(-0.6, 0.6); return q; }); groan(-6);
      },
      update(dt, t) { S.k.forEach((q, i) => { const w = t * 2.1 + i * 1.9, j = (Math.sin(t * 1.3 + i * 4) > 0.8 ? 1 : 0) * Math.sin(t * 38) * 0.035; q.rotation.x = Math.sin(w) * 0.05 + j; q.rotation.z = Math.cos(w * 0.8) * 0.06 + j; }); S.lamp(1, 0, 1.9, -4.4, 0xa8b098, 2.1); S.lamp(2, 0, 1.9, -9, 0x7a8a70, 1.7); },
    },
    flesh: { // the walls are alive, and they have teeth
      make() {
        const r = S.r, draw = (g, w, h) => { g.fillStyle = '#5e1c16'; g.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { g.fillStyle = ['#7a2a20', '#4a1410', '#8a3a2c', '#6a2018', '#a05a48'][i % 9 === 0 ? 4 : i % 4]; const x = r.int(-8, w), y = r.int(0, h); for (let j = 0; j < 10; j++) g.fillRect(x + j * 2, y + Math.round(Math.sin((x + j) * 0.5) * 2), 2, 1); } for (let i = 0; i < 8; i++) { g.fillStyle = '#c8b090'; g.fillRect(r.int(0, w), r.int(0, h), r.int(3, 9), 1); } };
        S.w = sheet(draw); const H = S.at.height, L = 13.4, top = (y, rx) => { const q = put(new THREE.Mesh(new THREE.PlaneGeometry(2.36, L), S.w[0].material.clone())); q.material.map = S.w[0].material.map.clone(); q.material.map.repeat.set(1, 4); q.material.map.needsUpdate = true; q.position.set(0, y, -1.5 - L / 2); q.rotation.x = rx; q.visible = false; return q; }; S.p = [top(H - 0.015, Math.PI / 2), top(0.012, -Math.PI / 2)];
        const n = 120; S.c = Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1, up = i % 4 < 2; return { s, up, z: -1.9 - i / n * 11, k: r.range(0.7, 1.5), a: r.range(-0.25, 0.25) }; }); S.t = 0; S.g2 = many(new THREE.ConeGeometry(0.045, 0.24, 5), mat({ color: 0xc4b48e }), n); groan(-4); snd(V.set(0, 1, -5), 1.4, (o, n0) => { for (let i = 0; i < 9; i++) audio._noise(o, n0 + i * 0.35, 0.3, { type: 'bandpass', f: 260 + (i * 97) % 200, f2: 140, q: 2, a: 0.08, vol: 0.7 }); }, 4);
      },
      free() { for (const q of S.p || []) q.material.map.dispose(); },
      update(dt, t) {
        const k = smooth(0, 1.5, t), b = Math.max(0, Math.sin(t * 5.2)) ** 3; for (const q of S.w) { q.scale.y = Math.max(0.001, k); q.scale.z = 1; q.position.x = Math.sign(q.position.x) * (1.178 - 0.035 * b * k); } for (const q of S.p) q.visible = k > 0.55; const u = smooth(1, 2.6, t), H = S.at.height;
        S.c.forEach((c, i) => { S.g2.setMatrixAt(i, M.compose(V.set(c.s * (1.16 - 0.06 * u), c.up ? H - 0.03 : 0.03, c.z), Q.setFromEuler(E.set(c.a, 0, c.up ? Math.PI + c.s * 0.35 : -c.s * -0.35)), W.setScalar(Math.max(0.001, u * c.k * (1 + 0.15 * b))))); }); S.g2.instanceMatrix.needsUpdate = true; S.lamp(1, 0, 1.6, -4.4, 0xff6a50, 1.9 + 1.1 * b); S.lamp(2, 0, 1.6, -9.5, 0xd04a38, 1.5 + b);
      },
    },
    meat: { // the cold room
      make() {
        const r = S.r, H = S.at.height, C = [[[0.02, 0.5, 0.02], 0x8a8c84, 0, -0.25, 0], [[0.03, 0.1, 0.09], 0x9a9c94, 0, -0.52, 0.03]]; for (let i = 0; i < 8; i++) { const w = [0.13, 0.19, 0.25, 0.28, 0.28, 0.25, 0.2, 0.13][i]; C.push([[w, 0.14, 0.2 - Math.abs(i - 3.5) * 0.02], i % 3 === 0 ? 0x94604a : i % 2 ? 0x6e2a20 : 0x7e382a, 0, -0.62 - i * 0.135, 0]); if (i > 1 && i < 6) for (const s of [-1, 1]) C.push([[0.09, 0.022, 0.012], 0xc0b496, s * w * 0.28, -0.6 - i * 0.135, 0.095]); } C.push([[0.07, 0.3, 0.08], 0x8a3a2c, -0.13, -1.78, 0], [[0.07, 0.24, 0.08], 0x7a2c22, 0.12, -1.74, 0]);
        S.k = []; for (let i = 0; i < 9; i++) { const q = put(propMesh(C)); q.position.set((i % 2 ? 1 : -1) * r.range(0.72, 0.92), H, -2.9 - i * 1.05); q.rotation.order = 'YXZ'; q.userData = { y: r.range(0, 6), w: r.range(0, 6) }; q.scale.setScalar(r.range(0.86, 1)); S.k.push(q); }
        const parts = [[[0.05, 0.05, 11], 0x70726a, -0.82, H - 0.05, -7.4], [[0.05, 0.05, 11], 0x70726a, 0.82, H - 0.05, -7.4]]; for (let i = 0; i < 26; i++) { const w = r.range(0.12, 0.42); parts.push([[w, 0.006, w * r.range(0.6, 1.3)], i % 3 ? 0x4a120c : 0x5e1a12, (i % 2 ? 1 : -1) * r.range(0.3, 0.95), 0.008 + i * 0.0002, -2.6 - r.range(0, 9), 0, r.range(0, 3), 0]); } put(propMesh(parts));
        snd(V.set(0, 2, -6), 1.6, (o, n) => { audio._tone(o, n, 7, { type: 'sawtooth', f: 58, f2: 57, a: 0.5, vol: 0.1 }); for (let i = 0; i < 7; i++) audio._tone(o, n + i * 0.8, 0.5, { type: 'triangle', f: 1300 + (i * 211) % 500, f2: 1100, a: 0.05, vol: 0.035 }); }, 8);
      },
      update(dt, t) { const A = 0.05 + 0.3 * Math.exp(-t * 0.5); S.k.forEach((q, i) => { q.rotation.set(Math.sin(t * 2.6 + i) * A * 0.7, q.userData.y + Math.sin(t * 0.7 + q.userData.w) * 0.5, Math.cos(t * 2.4 + i * 1.7) * A * 0.5); }); const f = Math.sin(t * 40) * Math.sin(t * 3.3) > 0.7 ? 0.4 : 1; S.lamp(1, 0, 2.3, -4.2, 0xa8c4c8, 2.5 * f); S.lamp(2, 0, 2.3, -9, 0x8aa8b0, 2.2); },
    },
    crowd: { // there were more of them. They only move when the light goes
      make() {
        const P = [[[0.17, 0.75, 0.13], 0x24211b, -0.095, 0.375, 0], [[0.17, 0.75, 0.13], 0x201d18, 0.095, 0.375, 0], [[0.4, 0.62, 0.2], 0x26231d, 0, 1.06, 0], [[0.1, 0.7, 0.11], 0x1e1b16, -0.27, 1.0, 0.01, 0, 0, -0.06], [[0.1, 0.7, 0.11], 0x1e1b16, 0.27, 1.0, 0.01, 0, 0, 0.06], [[0.1, 0.1, 0.1], 0x1e1b16, 0, 1.41, 0], [new THREE.IcosahedronGeometry(0.125, 1).scale(0.9, 1.2, 1), 0x2a2720, 0, 1.58, 0]], body = propMesh(P), r = S.r, n = 13; const eyes = new THREE.BoxGeometry(0.03, 0.026, 0.012);
        S.c = Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * r.range(0.45, 0.98), z: -4.6 - i * 0.62 + r.range(-0.2, 0.2), k: r.range(0.9, 1.12), t: r.range(-0.25, 0.25) })); S.b = many(body.geometry, body.material, n); S.e = many(eyes, flat({ color: 0xf0e8c8 }), n * 2); S.go = 0; S.place = () => { S.c.forEach((c, i) => { const z = c.z + S.go * 0.72, x = c.x * (1 + 0.04 * S.go), a = Math.atan2(S.eye.x - x, S.eye.z - z); Q.setFromEuler(EY.set(0, a, c.t)); M.compose(V.set(clamp(x, -1, 1), 0, Math.min(z, -2.3)), Q, W.setScalar(c.k)); S.b.setMatrixAt(i, M); for (const s of [0, 1]) { const m2 = new THREE.Matrix4().makeTranslation((s ? 1 : -1) * 0.042, 1.6, 0.128).premultiply(M); S.e.setMatrixAt(i * 2 + s, m2); } }); S.b.instanceMatrix.needsUpdate = S.e.instanceMatrix.needsUpdate = true; }; S.placed = false; groan(-7);
      },
      update(dt, t) { if (!S.placed) { S.placed = true; S.place(); } const w = [1.3, 2.4, 3.4, 4.3], i = w.findIndex((q) => t >= q && t < q + 0.2), off = i >= 0; if (off && S.go < i + 1) { S.go = i + 1; S.place(); if (audio.ready) { audio.lightPop(); audio.step(V.set(0, 0, -4).clone(), 0.9); } } S.e.visible = !(off && t % 0.1 < 0.05); S.lamp(1, 0, 2.3, -3.4, 0xb8b498, off ? 0 : 2.3); S.lamp(2, 0, 2.3, -7.5, 0xc8c4a8, off ? 0 : 3); },
    },
    void: { // the hall is being eaten from the far end
      make() {
        const r = S.r; S.w = put(new THREE.Mesh(new THREE.PlaneGeometry(2.6, S.at.height + 0.2), new THREE.MeshBasicMaterial({ color: 0x010101, fog: false }))); S.w.position.set(0, S.at.height / 2, -14); const A = [[[0.055, 0.5, 0.055], 0x6a6250, 0, 0.25, 0], [[0.048, 0.42, 0.048], 0x787058, 0, 0.7, 0.05, 0.24], [[0.075, 0.1, 0.035], 0x787058, 0, 0.95, 0.11, 0.3], ...[-0.03, -0.01, 0.01, 0.03].map((x, i) => [[0.013, 0.15 + (i % 2) * 0.03, 0.013], 0x787058, x, 1.06, 0.17, 0.7])], q = propMesh(A); S.n = 16; S.a = many(q.geometry, q.material, S.n); S.c = Array.from({ length: S.n }, () => ({ x: r.range(-1.05, 1.05), y: r.range(0.2, 2.3), w: r.range(0, 6), k: r.range(0.75, 1.15), s: r.range(1.2, 2.4) })); snd(V.set(0, 1.2, -6), 2.2, (o, n) => { audio._noise(o, n, 6, { type: 'lowpass', f: 160, f2: 420, a: 2, vol: 1 }); audio._tone(o, n, 6, { type: 'sawtooth', f: 37, f2: 52, a: 2, vol: 0.2 }); }, 7);
      },
      update(dt, t) { const v = game.visitor, stop = Math.min(-3.6, (v ? v.z : -3) - 1.1), z = -14 + (stop + 14) * smooth(0, 4.2, t); S.w.position.z = z; S.c.forEach((c, i) => { const out = 0.35 + 0.65 * Math.abs(Math.sin(t * c.s * 0.6 + c.w)); Q.setFromEuler(E.set(Math.PI / 2 + Math.sin(t * c.s + c.w) * 0.28, 0, Math.cos(t * c.s * 0.8 + c.w) * 0.3)); S.a.setMatrixAt(i, M.compose(V.set(c.x, c.y, z - 0.95 * (1 - out)), Q, W.setScalar(c.k))); }); S.a.instanceMatrix.needsUpdate = true; S.lamp(1, 0, 2.2, Math.max(-4.4, z + 1.3), 0xa8b0a0, 2); S.lamp(2, 0, 2, Math.max(-9, z + 1.6), 0x8a9488, z > -9 ? 1.2 : 1.8); },
    },
    rows: { // two were not enough
      make() { const v = game.visitor, h = v && v.inst.h, dbl = h && events.KINDS.mirror.double; if (dbl) S.D = [[-0.28, -1.0], [0.3, -2.0], [-0.3, -3.1], [0.28, -4.3], [0, -5.6]].map(([x, z]) => { const D = dbl(v.inst.object, h.face.mesh); for (const m of D.group.children) { m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse.identity(); m.frustumCulled = false; } const G = new THREE.Group(); G.add(D.group); G.position.set(x, 0, z); S.g.add(G); return D; }); groan(-5); },
      update(dt, t) { S.lamp(1, 0, 2.3, -3.8, 0xb8bca0, 2.4 * (Math.random() < 0.05 ? 0.2 : 1)); S.lamp(2, 0, 2.3, -7.6, 0xa8ac90, 2.4); },
      free() { if (S.D) for (const D of S.D) D.dispose(); S.D = null; },
    },
    float: { // nothing here weighs anything any more
      make() {
        const r = S.r, chair = [[[0.36, 0.03, 0.34], 0x5a4632, 0, 0, 0], [[0.36, 0.4, 0.03], 0x4e3c2a, 0, 0.22, -0.16], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [[0.03, 0.4, 0.03], 0x3e3022, x * 0.15, -0.2, z * 0.14])], shoe = [[[0.09, 0.05, 0.24], 0x2a2018, 0, 0, 0], [[0.085, 0.07, 0.11], 0x33281e, 0, 0.055, -0.06]], page = [[[0.17, 0.004, 0.23], 0xa8a088, 0, 0, 0]], bag = [[[0.36, 0.24, 0.11], 0x4a3424, 0, 0, 0], [[0.12, 0.03, 0.03], 0x2c2018, 0, 0.14, 0], [[0.37, 0.02, 0.115], 0x2c2018, 0, 0.03, 0]];
        S.k = [[chair, 4], [shoe, 10], [page, 22], [bag, 4]].map(([p, n]) => { const q = propMesh(p), I = many(q.geometry, q.material, n); I.userData.c = Array.from({ length: n }, () => ({ x: r.range(-0.95, 0.95), z: -2.5 - r.range(0, 1) ** 1.2 * 9, top: r.range(0.5, S.at.height - 0.3), d: r.range(0, 1.3), a: r.range(0, 6), b: r.range(0, 6), s: r.range(-0.6, 0.6) })); return I; }); snd(V.set(0, 1.5, -5), 1.7, (o, n) => { for (const f of [146, 220, 233]) audio._tone(o, n, 6, { f, f2: f * 1.06, a: 2, vol: 0.12 }); audio._noise(o, n, 6, { type: 'bandpass', f: 300, f2: 700, q: 3, a: 2, vol: 0.4 }); }, 7);
      },
      update(dt, t) { for (const I of S.k) { I.userData.c.forEach((c, i) => { const u = smooth(c.d, c.d + 2.6, t), q = Math.max(0, t - c.d); I.setMatrixAt(i, M.compose(V.set(c.x + Math.sin(q * 0.5 + c.a) * 0.06, -0.25 + (c.top + 0.25) * u + Math.sin(q * 0.8 + c.b) * 0.04, c.z), Q.setFromEuler(E.set(c.s * q * 0.8 * u, c.a + q * 0.25, c.b * 0.2 * u + q * c.s * 0.3)), W.setScalar(1))); }); I.instanceMatrix.needsUpdate = true; } S.lamp(1, 0, 1.0 + 0.3 * Math.sin(t * 0.9), -4.6, 0x7ab8a0, 2.3); S.lamp(2, 0, 1.3, -9.5, 0x5a9a90, 2.1); },
    },
    // ---- and those that bend the hall itself
    stretch: { make() { hall(); groan(-4); }, update(dt, t) { const k = smooth(0.1, 3.4, t); S.F.scale.y = 1 + 0.75 * k; S.lamp(1, 0, 2.4 + 1.7 * k, -4.6, 0xa8ac98, 2.8); S.lamp(2, 0, 2.4 + 1.7 * k, -10, 0x8a8e80, 2.4); }, free: right },
    long: { make() { hall(); groan(-8); }, update(dt, t) { const k = 1 + 1.5 * smooth(0.1, 3.2, t); S.F.scale.z = k; S.F.position.z = 1.13 * (k - 1); S.lamp(1, 0, 2.3, -5, 0xb0a488, 2.2); S.lamp(2, 0, 2.3, -12 - 5 * (k - 1), 0x9a8a70, 2.6); }, free: right },
    tilt: { make() { hall(); S.n = 0; S.a = S.b = 0; }, update(dt, t) { const at = [0.05, 0.95, 1.6, 2.5, 3.1], to = [0.07, -0.1, 0.12, -0.14, 0.15]; if (S.n < 5 && t > at[S.n]) { S.b = to[S.n++]; const p = V.set(0, 1.6, -4).clone(); if (audio.ready) { audio.crack(p); audio.bang(p); } haptics.play('jam'); game.doorShake = 0.2; } S.a += (S.b - S.a) * Math.min(1, dt * 26); const c = Math.cos(S.a), s = Math.sin(S.a); S.F.rotation.z = S.a; S.F.position.set(1.3 * s, 1.3 - 1.3 * c, 0); S.lamp(1, -S.a * 4, 2.2, -4.6, 0xb8b090, 2.3); S.lamp(2, -S.a * 4, 2.2, -10, 0x9a927a, 2); }, free: right },
    lean: { make() { hall(); S.F.matrixAutoUpdate = false; groan(-5); }, update(dt, t) { const k = 0.34 * smooth(0, 1.2, t) * Math.sin(t * 1.5), q = 0.1 * smooth(0.6, 2, t) * Math.sin(t * 1.1 + 1); S.F.matrix.set(1, k, 0, 0, 0, 1 + q, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); S.F.matrixWorldNeedsUpdate = true; S.lamp(1, k * 2.2, 2.2, -4.6, 0xa8a088, 2.3); S.lamp(2, k * 2.2, 2.2, -10, 0x8a8470, 2); }, free: right },
  };

  const free = (o) => o.traverse((n) => { if (n.isSkinnedMesh) return; if (n.isInstancedMesh) n.dispose(); if (n.geometry) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); } });
  function drop() {
    if (!S) return; const at = S.at; if (S.play.free) S.play.free(); free(S.g); S.g.removeFromParent(); at.lightSpecs.forEach((q, i) => Object.assign(q, S.lamps[i])); if (at === game.corridor && at.setPower && !game.outage) at.setPower(1); S = null;
  }
  return {
    get on() { return S; }, STYLES,
    /** v: the visitor that has just given itself away. */
    play(v, style = null) {
      const at = game.corridor; if (S || !at || !at.life || !at.life.rooms || game.dark() || at.theme.outdoor) return null; const own = v.inst.style, any = ANY; const pick = style || (own && Math.random() < 0.75 ? own : any[Math.floor(Math.random() * any.length)]);
      S = { t: 0, name: pick, own: own === pick, at, play: PLAY[pick], made: false, g: new THREE.Group(), eye: new THREE.Vector3(), r: makeRng((Math.random() * 1e9) >>> 0), lamps: at.lightSpecs.map((q) => ({ ...q })) }; S.g.name = 'shift';
      S.lamp = (i, x, y, z, color, base) => { const q = at.lightSpecs[i]; q.x = x; q.y = y; q.z = z; q.color = color; q.base = base; q.k = 1; }; audio.lightPop(); return pick;
    },
    update(dt) {
      if (!S) return; const at = S.at; if (game.corridor !== at || !at.group.parent || ['win', 'gameover', 'hub', 'intro'].includes(game.state)) { drop(); return; } if (game.state === 'jumpscare') return;
      S.t += dt; const t = S.t; if (!S.made && t > 0.2) { S.made = true; at.group.add(S.g); S.play.make(); S.g.updateMatrixWorld(true); }
      if (S.F && !S.back && game.state === 'descending') S.back = t; // (rights itself in the dark as you leave, or there would be a hole above it)
      const p = t < 0.05 ? 0.3 : t < 0.32 ? 0 : t < 0.4 ? 0.7 : t < 0.47 ? 0.1 : 1; if (!game.outage && at.setPower) at.setPower(S.back ? (t - S.back < 0.3 ? 0 : 1) : p); if (S.back && t - S.back > 0.15) { drop(); return; }
      camera.getWorldPosition(S.eye); if (S.made) S.play.update(dt, t - 0.2);
    },
    drop,
  };
}
