// The floor turns with whatever is standing on it. When a visitor drops the act (inst.m > 0) the lights blink and the hall is another place.
//   altar  the bride's: candles come alight down both walls, white cloth and dead flowers, a bell. Then they go out one by one, towards you.
//   party  the child's: balloons rise from the floor, streamers, a music box running down. All of them turn round at once.
//   flip   the mimic's: the whole hall upside down, and it hangs there too, copying you.
//   blood, burn, doors   anybody's.
// Dice are Math.random on purpose: the same night never plays the same way twice. Mostly their own, now and then somebody else's.
// Never on people, and only once it has shown itself: until then the hall says nothing.
import * as THREE from 'three';
import { propMesh } from './style/wear.js';
import { makeRng, mat, flat, canvasTex } from './psx.js';
import { audio } from './audio.js';
import { balloonFace } from './visitors/monsters_feast.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), W = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const STYLES = ['altar', 'party', 'flip', 'blood', 'burn', 'doors'];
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
        const at = S.at, v = game.visitor, F = S.F = new THREE.Group(); F.name = 'upside down'; for (const c of at.group.children.slice()) if (c !== S.g && !(v && (c === v.inst.object || c === v.wrap)) && !game.bodies.some((b) => b.inst.object === c)) F.add(c); at.group.add(F); F.scale.y = -1; F.position.y = at.height;
        // it hangs there as well, more than once
        const h = v && v.inst.h, dbl = S.own && h && events.KINDS.mirror.double; if (dbl) { S.D = [0, 1, 2].map((i) => { const D = dbl(v.inst.object, h.face.mesh); for (const m of D.group.children) { m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse.identity(); m.frustumCulled = false; } const G = new THREE.Group(); G.add(D.group); G.position.set((i - 1) * 0.62, at.height - 0.06, -0.9 - i * 1.5); G.scale.set(i % 2 ? 1 : -1, -1, 1); S.g.add(G); return D; }); }
        groan(-4);
      },
      update(dt, t) { S.lamp(1, 0, 0.35, -4.4, LAMP.flip, 2.4 * (Math.random() < 0.04 ? 0.3 : 1)); S.lamp(2, 0, 0.35, -9.5, LAMP.flip, 1.8); },
      free() { const F = S.F; if (F) { for (const c of F.children.slice()) S.at.group.add(c); F.removeFromParent(); } if (S.D) for (const D of S.D) D.dispose(); S.D = S.F = null; },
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
  };

  const free = (o) => o.traverse((n) => { if (n.isSkinnedMesh) return; if (n.isInstancedMesh) n.dispose(); if (n.geometry) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); } });
  function drop() {
    if (!S) return; const at = S.at; if (S.play.free) S.play.free(); free(S.g); S.g.removeFromParent(); at.lightSpecs.forEach((q, i) => Object.assign(q, S.lamps[i])); if (at === game.corridor && at.setPower && !game.outage) at.setPower(1); S = null;
  }
  return {
    get on() { return S; }, STYLES,
    /** v: the visitor that has just given itself away. */
    play(v, style = null) {
      const at = game.corridor; if (S || !at || !at.life || !at.life.rooms || game.dark() || at.theme.outdoor) return null; const own = v.inst.style, any = STYLES.slice(3); const pick = style || (own && Math.random() < 0.7 ? own : any[Math.floor(Math.random() * any.length)]);
      S = { t: 0, name: pick, own: own === pick, at, play: PLAY[pick], made: false, g: new THREE.Group(), eye: new THREE.Vector3(), r: makeRng((Math.random() * 1e9) >>> 0), lamps: at.lightSpecs.map((q) => ({ ...q })) }; S.g.name = 'shift';
      S.lamp = (i, x, y, z, color, base) => { const q = at.lightSpecs[i]; q.x = x; q.y = y; q.z = z; q.color = color; q.base = base; q.k = 1; }; audio.lightPop(); return pick;
    },
    update(dt) {
      if (!S) return; const at = S.at; if (game.corridor !== at || !at.group.parent || ['win', 'gameover', 'hub', 'intro'].includes(game.state)) { drop(); return; } if (game.state === 'jumpscare') return;
      S.t += dt; const t = S.t; if (!S.made && t > 0.12) { S.made = true; at.group.add(S.g); S.play.make(); S.g.updateMatrixWorld(true); }
      if (S.name === 'flip' && !S.back && game.state === 'descending') S.back = t; // (rights itself in the dark as you leave, or there would be a hole above it)
      const p = t < 0.05 ? 0.3 : t < 0.32 ? 0 : t < 0.4 ? 0.7 : t < 0.47 ? 0.1 : 1; if (!game.outage && at.setPower) at.setPower(S.back ? (t - S.back < 0.3 ? 0 : 1) : p); if (S.back && t - S.back > 0.15) { drop(); return; }
      camera.getWorldPosition(S.eye); if (S.made) S.play.update(dt, t - 0.12);
    },
    drop,
  };
}
