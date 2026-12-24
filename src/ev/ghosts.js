// Apparitions: things that are there, frighten, and do nothing. Kinds of event (see events.js KINDS and HANDOFF.md), planned by events.ghosts().
//   peek  a door down the hall opens by itself; half a face looks round the frame. Look at it and it is gone. (On any floor: it says nothing about who is coming.)
//   line  an empty floor: five people with their backs to you. The light goes, and all the heads have turned round.
//   cuatas  the sisters and the flood: ev/cuatas.js.
//   nada  an empty floor, and nothing happens: steps in the dark that stop at the doors, knocks, a ball, a wheelchair, the light sinking. False alarms.
//   self  an empty floor: another elevator opens at the end of the hall, and you are in it. It does what you do. For a while.
// Everybody here is drawn through mirror.js's stand-ins: two or three draw calls a person.
import * as THREE from 'three';
import { makeHumanoid, idlePose } from '../humanoid.js';
import { outfit } from '../visitors/kit.js';
import { makeRng, flat, canvasTex, PAL } from '../psx.js';
import { makePlayer, reachArm } from '../player.js';
import { Paint } from '../hall.js';
import { audio } from '../audio.js';
import { cuatas } from './cuatas.js';
import { propMesh } from '../style/wear.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const GHOST = { peekIn: 1, peekStay: 6, lineTurn: 2.2, plane: -4.9, copy: 4.6 };

export function create(ctx, K) { // K: KINDS (the mirror's stand-ins)
  const { game, camera, haptics } = ctx, eye = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const see = () => { camera.updateMatrixWorld(); camera.getWorldPosition(eye); camera.getWorldDirection(dir); };
  const snd = (p, gain, f, life = 4) => { if (audio.ready) f(audio.at(p, gain, life), audio.now); };
  const sfx = {
    gasp: (p) => snd(p, 2.4, (o, n) => { audio._noise(o, n, 0.34, { type: 'bandpass', f: 700, f2: 2100, q: 2, a: 0.16, vol: 0.9 }); audio._tone(o, n, 0.3, { type: 'sawtooth', f: 310, f2: 520, a: 0.12, vol: 0.05 }); }),
    crack: (p) => snd(p, 2.6, (o, n) => { for (let i = 0; i < 7; i++) audio._noise(o, n + i * 0.026, 0.035, { type: 'bandpass', f: 900 + (i * 577) % 1500, q: 4, a: 0.001, vol: 1 }); audio._tone(o, n, 0.9, { f: 72, f2: 38, a: 0.004, vol: 0.7 }); }),
    drone: (p) => snd(p, 1.5, (o, n) => { for (const f of [98, 104, 147.5]) audio._tone(o, n, 4.5, { type: 'sawtooth', f, f2: f * 0.97, a: 1.8, vol: 0.05 }); }, 6),
    scrape: (p) => snd(p, 1.5, (o, n) => audio._noise(o, n, 1.1, { type: 'bandpass', f: 420, f2: 300, q: 5, a: 0.2, vol: 1 })),
  };
  // ---- who is out there: { fig, dbl } drawn through a stand-in, parented to the storey
  let cast = [], extras = [], at = null; // at: the storey they belong to
  function add(h, glow = 1.6) { // (glow: a little light of their own, so that a face can be read down there)
    const o = h.root; o.visible = false; at.group.add(o); o.updateMatrixWorld(true); const D = K.mirror.double(o, h.face.mesh); at.group.add(D.group); cast.push(D); D.h = h; D.on = true; for (const m of D.group.children) if (m.material.color && m.material.isMeshLambertMaterial) m.material.color.setScalar(glow); return D; }
  function clear() { // (its geometries: the shared ones stay)
    for (const D of cast) { D.dispose(); D.h.root.removeFromParent(); D.h.root.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k of ['map', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } }); }
    for (const m of extras) { m.removeFromParent(); m.traverse((n) => { if (n.isMesh) { n.geometry.dispose(); n.material.dispose(); } }); } cast = []; extras = []; at = null;
  }
  const vis = (on) => { for (const D of cast) D.group.visible = on && D.on; };
  const lights = (k) => { if (!game.outage && at && at === game.corridor && at.setPower) at.setPower(k); };
  const open = () => game.state === 'open' || (game.state === 'opening' && game.doorT > 0.5), leaving = () => !['opening', 'open'].includes(game.state) && game.doorT < 0.05;
  const hall = () => game.corridor && game.corridor.life && game.corridor.life.rooms.length;
  /** All of them share this: which storey, tidy up when it is gone. */
  let S = null;
  const kind = (def) => ({ when: 'stop', ready: (e) => !e.dark && game.state === 'opening' && game.doorT < 0.1 && !!hall(), end() { if (S) { lights(1); S.done = true; if (def.over) def.over(S); } }, reset() { drop(); }, ...def,
    begin(e) { drop(); at = game.corridor; S = { t: 0, rng: makeRng((e.seed ^ 0x6057) >>> 0), stage: 0, k: 0, who: def.name }; for (let i = 0; i < 5; i++) S.rng(); def.begin(S); },
    update(dt) { if (!S || S.done || game.corridor !== at || (!def.through && leaving())) return true; S.t += dt; see(); return !!def.update(S, dt); },
    /** Shots go through. It does not like them, though. */
    shoot() { if (S) S.shot = true; return false; },
    frame(dt) { if (S && S.who === def.name && (game.corridor !== at || (S.done && (!at.group.visible || cast.every((D) => !D.on))) || ['intro', 'win', 'gameover'].includes(game.state))) drop(); },
    robot() {} , get scene() { return S; }, get cast() { return cast; } });
  function drop() { if (S && S.free) S.free(); if (at && at === game.corridor) lights(1); clear(); S = null; }

  // ================================================================ half a face at a door
  const peek = kind({ name: 'peek',
    ok: (e, i) => i >= 2 && !e.dark && !e.event && !e.impostor, // (an impostor at the doors is enough to look at)
    begin(S) {
      const L = at.life, mine = game.visitor && game.visitor.room; S.o = L.rooms.find((o) => o !== mine) || L.rooms[0];
      const h = makeHumanoid({ ...outfit(S.rng2 = makeRng(977), { female: true }), female: true, height: 1.0, width: 0.9, hairStyle: 'long', hair: 0x14120e, skin: 0xa59b84, top: 'dress-shirt', shirt: 0x8f8a78, jacket: false, skirt: false, pantsStyle: 'slacks', pants: 0x6d6a5c, print: 'none', tie: false, wear: null, glasses: null });
      h.face.frozen = h.face.locked = true; h.face.draw((g, w) => { const p = (c, ...r) => { g.fillStyle = c; g.fillRect(...r); }; for (const x of [w / 2 - 6, w / 2 + 6]) { p('#3a2f26', x - 5, 12, 10, 10); p('#0b0906', x - 4, 13, 8, 8); p('#d8d2b4', x - 1, 16, 2, 2); } p('#2a1512', w / 2 - 7, 28, 14, 2); p('#120807', w / 2 - 6, 29, 12, 1); p('#5a4a3c', w / 2 - 8, 26, 1, 3); p('#5a4a3c', w / 2 + 7, 26, 1, 3); });
      S.D = add(h, 3); S.D.on = false; S.out = 0; S.look = 0;
    },
    update(S, dt) {
      const o = S.o, L = at.life, h = S.D.h, H = h.root, door = v2.set(o.s * 1.2, 1.4, o.z);
      if (S.stage === 0 && S.t > GHOST.peekIn && open()) { S.stage = 1; L.swing(o, 1, 2.2); }
      else if (S.stage === 1 && o.k > 0.92) { S.stage = 2; S.k = 0; S.D.on = true; sfx.scrape(door); }
      else if (S.stage === 2) { // round the edge of the frame, very slowly
        S.k += dt; S.out = smooth(0, 2, S.k) * 0.92 + smooth(2, 7, S.k) * 0.08;
        const to = v.set(H.position.x, 1.6, H.position.z).sub(eye).normalize(); if (S.k > 1.7 && dir.dot(to) > 0.962) S.look += dt; // (it is seen)
        if (S.look > 0.75 || S.k > GHOST.peekStay || S.shot) { S.stage = 3; S.k = 0; S.from = S.out; sfx.gasp(door); if (S.look > 0.7) haptics.play('jam'); }
      } else if (S.stage === 3) { S.k += dt; S.out = S.from * (1 - smooth(0, 0.22, S.k)); if (S.k > 0.24) { S.D.on = false; if (S.k > 0.5) { S.stage = 4; S.k = 0; L.swing(o, 0, 1.5); } } }
      else if (S.stage === 4) { S.k += dt; if (S.k > 1.6) return true; }
      if (S.D.on) { // always exactly half of it past the edge, wherever you stand
        const jz = o.z + 0.58, hz = o.z + 0.1, edge = eye.x + (o.s * 1.13 - eye.x) * ((eye.z - hz) / (eye.z - jz)), x = o.s * clamp(o.s * edge, 1.0, 1.5) + o.s * (1 - S.out) * 0.55, tilt = 0.24;
        idlePose(h, S.t); H.rotation.set(0, Math.atan2(eye.x - x, eye.z - hz) * 0.7, 0); H.rotation.z = o.s * tilt; H.position.set(x + o.s * Math.sin(tilt) * 1.62, 0, hz); h.head.rotation.set(0.05, 0, o.s * 0.12 * S.out, 'YXZ'); H.updateMatrixWorld(true);
        const near = o.s > 0 ? 'L' : 'R'; if (S.out > 0.5) { reachArm(h, near, v.set(o.s * 1.17, 1.28, o.z + 0.5)); } H.updateMatrixWorld(true);
      }
      vis(true); return false;
    } });

  // ================================================================ five backs
  const SPOTS = [[-0.52, 0], [0.02, -0.12], [0.55, 0.06], [-0.26, -0.75], [0.3, -0.7]];
  const line = kind({ name: 'line', ok: (e, i) => i >= 1 && e.kind === 'empty' && !e.dark && !e.event,
    begin(S) {
      S.z = -6.3; S.spec = at.lightSpecs[2]; S.was = { ...S.spec }; S.lamp = () => Object.assign(S.spec, { x: 0, y: 2.45, z: S.z + 0.75, color: 0xd9dfc2, base: 1.5, k: 1 }); S.lamp(); S.F = SPOTS.map(([x, z], i) => { const r = makeRng(3300 + i * 71 + Math.floor(S.rng() * 5) * 13); for (let q = 0; q < 4; q++) r(); const o = outfit(r, { skin: 0x9f9680, wear: null }), h = makeHumanoid(o); h.face.frozen = h.face.locked = true;
        h.face.draw((g, w) => { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const q of [w / 2 - 6, w / 2 + 6]) { p('#4a3f32', q - 4, 13, 8, 8); p('#0c0a07', q - 3, 14, 6, 6); } p('#0c0a07', w / 2 - 3, 26, 6, 8); });
        h.root.position.set(x, 0, S.z + z); h.root.rotation.y = Math.PI + (i - 2) * 0.03; const D = add(h); return { D, h, x, z }; });
      S.turn = 0; S.look = 0;
    },
    update(S, dt) {
      if (game.stateT > 6 && game.state === 'open') game.stateT = 6; // the doors wait
      const p = v2.set(0, 1.5, S.z); if (open() && !S.drone) { S.drone = true; sfx.drone(p); }
      if (v.copy(p).sub(eye).normalize().dot(dir) > 0.9 && open()) S.look += dt;
      S.k += dt;
      if (S.stage === 0) { if (!open()) S.k = 0; else if ((S.look > GHOST.lineTurn && S.k > GHOST.lineTurn) || S.k > 6 || S.shot) { S.stage = 1; S.k = 0; S.shot = false; } }
      else if (S.stage === 1) { S.turn = smooth(0, 0.16, S.k); if (!S.snap) { S.snap = true; sfx.crack(p); haptics.play('jam'); } lights(S.k < 0.1 ? 0.35 : S.k < 0.3 ? 1 : S.k < 0.36 ? 0.5 : 1); if (S.k > 1.9 || S.shot) { S.stage = 2; S.k = 0; audio.lightPop(); } }
      else if (S.stage === 2) { lights(0); if (S.k > 0.55 && !S.near) { S.near = true; S.z = -3.3; S.lamp(); S.F.forEach((f) => { f.D.on = true; }); } vis(S.k > 0.55 || S.k < 0.05); if (S.k > 0.75) { S.stage = 3; S.k = 0; audio.lightPop(); sfx.crack(v2.set(0, 1.5, S.z)); game.fearPulse = 0.8; haptics.play('jam'); } }
      else if (S.stage === 3) { lights(S.k < 0.07 ? 0.6 : S.k < 0.12 ? 0.15 : 1); if (S.k > 1.05) { S.stage = 4; S.k = 0; audio.lightPop(); } }
      else { lights(S.k < 0.7 ? 0 : S.k < 0.78 ? 0.6 : S.k < 0.86 ? 0.2 : 1); if (S.k > 0.4 && S.F[0].D.on) { for (const f of S.F) f.D.on = false; Object.assign(S.spec, S.was); } if (S.k > 1.5) { lights(1); return true; } }
      for (const f of S.F) { const h = f.h, o = h.root; idlePose(h, 0); o.position.set(f.x, 0, S.z + f.z); h.head.rotation.set(S.stage ? 0.1 : 0.16, Math.PI * S.turn, S.near ? 0.22 * (f.x < 0 ? 1 : -1) : 0, 'YXZ'); o.updateMatrixWorld(true); }
      if (S.stage !== 2) vis(true); return false;
    } });

  // ================================================================ the other elevator
  /** Its front wall, its cabin, painted with its own light; two panels and a lamp plate. Group at the plane of its doors, facing you. */
  function cabin(theme) {
    const g = new THREE.Group(), L = new THREE.Vector3(0, 2.1, -0.75), d = new THREE.Vector3(), lit = new Paint((p, n) => { d.subVectors(L, p); const q = d.length(); return 0.16 + 1.25 * Math.max(0.15, n.dot(d) / q) / (0.6 + q * q * 0.55); }), wall = new Paint(() => 0.2), k = lit, steel = 0x6c7264; k.free(0, 0); wall.free(0, 0);
    const h = theme.ceilH || 2.8; for (const s of [-1, 1]) { wall.b(theme.wall, 0.62, h, 0.08, s * 0.89, h / 2, 0); wall.b(0x3a3d36, 0.09, 2.2, 0.14, s * 0.6, 1.1, 0.02); } wall.b(theme.wall, 1.2, h - 2.16, 0.08, 0, 2.16 + (h - 2.16) / 2, 0); wall.b(0x3a3d36, 1.29, 0.1, 0.14, 0, 2.17, 0.02); wall.b(0x23251f, 0.36, 0.16, 0.05, 0, 2.42, 0.05);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { k.b(i % 2 ? steel : 0x646a5c, 0.36, 0.46, 0.02, -0.9 + i * 0.36, 0.23 + j * 0.46, -1.75); if (i < 5) for (const s of [-1, 1]) k.b(j % 2 ? steel : 0x646a5c, 0.02, 0.46, 0.34, s * 1.06, 0.23 + j * 0.46, -0.22 - i * 0.34); }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { k.b(0x4d5049, 0.44, 0.02, 0.44, -0.88 + i * 0.44, -0.005, -0.28 - j * 0.44); k.b(0x56594e, 0.44, 0.02, 0.44, -0.88 + i * 0.44, 2.31, -0.28 - j * 0.44); }
    k.b(0xffffff, 0.5, 0.02, 0.3, 0, 2.29, -0.8); k.b(0x3a3d36, 1.7, 0.05, 0.04, 0, 0.95, -1.7); k.b(0x85887a, 0.24, 0.7, 0.02, -0.72, 1.35, -0.12, 0, Math.PI); // (rail, panel)
    const m = flat({ vertexColors: true }), in_ = new THREE.Mesh(lit.geo(), m), out = new THREE.Mesh(wall.geo(), flat({ vertexColors: true })), leaves = [-1, 1].map((s) => { const q = new Paint(() => 0.36).free(0, 0); q.b(steel, 0.58, 2.12, 0.04, 0, 1.06, 0); q.b(0x2b2e26, 0.012, 2.1, 0.045, s * -0.28, 1.06, 0); q.b(0x20231c, 0.16, 0.66, 0.046, 0, 1.5, 0); const l = new THREE.Mesh(q.geo(), out.material); l.position.set(s * 0.29, 0, -0.06); g.add(l); return l; });
    g.add(in_, out); return { g, in_, out, leaves, open: 0, light: 1, set() { for (let i = 0; i < 2; i++) leaves[i].position.x = (i ? 1 : -1) * (0.29 + 0.55 * this.open); m.color.setScalar(this.light); in_.visible = this.open > 0.003; } };
  }
  const self = kind({ name: 'self', ok: (e, i) => i >= 1 && e.kind === 'empty' && !e.dark && !e.event,
    begin(S) {
      const c = S.c = cabin(at.theme); let z = GHOST.plane; for (const o of at.life.rooms) if (Math.abs(o.z - z) < 0.75) z = o.z - 0.8; c.g.position.z = S.z = z; at.group.add(c.g); extras.push(c.g); c.set();
      S.P = makePlayer(); S.D = add(S.P.h, 2.1); S.D.on = false; S.spec = at.lightSpecs[2]; S.was = { ...S.spec }; S.yaw = 0; S.up = 0; S.smile = 0;
    },
    update(S, dt) {
      if (game.stateT > 6 && game.state === 'open') game.stateT = 6;
      const c = S.c, P = S.P, door = v2.set(0, 1.4, S.z).clone(); S.k += dt;
      if (S.stage === 0) { if (!open()) S.k = 0; else if (S.k > 1.1) { S.stage = 1; S.k = 0; audio.ding(); audio.door(); } }
      else if (S.stage === 1) { S.D.on = true; c.open = smooth(0.35, 1.5, S.k); if (S.k > 1.5) { S.stage = 2; S.k = 0; sfx.drone(door); } }
      else if (S.stage === 2) { if (S.k > GHOST.copy || S.shot) { S.stage = 3; S.k = 0; S.keep = { eye: P.at.clone(), yaw: P.yaw, look: P.look, pitch: P.pitch }; } }
      else if (S.stage === 3) { // it has stopped doing what you do
        S.up = smooth(0.8, 1.6, S.k) - smooth(3.0, 3.5, S.k); if (S.k > 1.9 && !S.grin) { S.grin = true; P.h.face.locked = true; K.mirror.grin(P.h.face); sfx.crack(door); haptics.play('jam'); game.fearPulse = 0.7; }
        if (S.k > 3.1) { S.stage = 4; S.k = 0; audio.door(); }
      } else if (S.stage === 4) { c.open = 1 - smooth(0.1, 1.2, S.k); if (S.k > 1.5) { S.stage = 5; S.k = 0; audio.lightPop(); } }
      else { lights(S.k < 0.6 ? 0 : S.k < 0.68 ? 0.7 : S.k < 0.76 ? 0.2 : 1); if (S.k > 0.3 && c.g.visible) { c.g.visible = false; S.D.on = false; Object.assign(S.spec, S.was); } if (S.k > 1.3) { lights(1); return true; } }
      if (S.stage < 5) { // the last lamp of the hall hangs in there meanwhile
        Object.assign(S.spec, { x: 0, y: 2.0, z: S.z - 0.35, color: PAL.fluoro, base: 2.4 * c.open, k: 1 }); c.light = Math.sin(S.t * 31) * Math.sin(S.t * 5.1) > 0.8 ? 0.7 : 1; c.set();
        let look = Math.atan2(dir.x, dir.z), pitch = -Math.asin(clamp(dir.y, -1, 1)); S.yaw += Math.atan2(Math.sin(look - S.yaw), Math.cos(look - S.yaw)) * Math.min(1, dt * 7); if (S.t < 0.1) S.yaw = look;
        // where you are in your cabin, half a turn round: a copy, not a mirror image
        const T = (p, out = new THREE.Vector3()) => out.set(-p.x, p.y, S.z - Math.max(0.42, p.z + 1.1)), hands = {}; for (const [q, side] of [['L', 'left'], ['R', 'right']]) { const p = ctx.hands.palm(side, v); if (p) hands[q] = T(p); }
        let to = { eye: T(eye), yaw: S.yaw + Math.PI, look: look + Math.PI, pitch };
        if (S.keep) { const k = smooth(0.2, 0.8, S.k + (S.stage > 3 ? 9 : 0)), a = Math.atan2(eye.x - S.keep.eye.x, eye.z - S.keep.eye.z), mix = (p, q) => p + Math.atan2(Math.sin(q - p), Math.cos(q - p)) * k; to = { eye: S.keep.eye, yaw: mix(S.keep.yaw, a), look: mix(S.keep.look, a), pitch: S.keep.pitch * (1 - k) }; }
        P.at = to.eye; P.yaw = to.yaw; P.look = to.look; P.pitch = to.pitch; P.pose({ ...to, hands: S.keep ? {} : hands, armed: !S.keep && !hands.R && !!game.armed, up: Math.max(0, S.up), dt }); P.live(dt); if (S.grin) P.h.head.rotation.z = 0.35; P.object.updateMatrixWorld(true);
      }
      vis(true); return false;
    } });
  const flood = cuatas({ ctx, kind, add, vis, lights, open, snd, sfx, eye, dir, at: () => at });

  // ================================================================ nothing at all
  const NADA = ['steps', 'knock', 'ball', 'chair', 'sink']; let lastN = null;
  const tap = (p, k = 1) => snd(p, 2.2 * k, (o, n) => { audio._noise(o, n, 0.06, { type: 'lowpass', f: 700, f2: 240, a: 0.001, vol: 1 }); audio._tone(o, n, 0.12, { f: 128, f2: 84, a: 0.002, vol: 0.6 }); }, 0.6);
  const squeak = (p) => snd(p, 1, (o, n) => audio._tone(o, n, 0.22, { type: 'triangle', f: 1250, f2: 1520, a: 0.05, vol: 0.12 }), 0.6);
  const nada = kind({ name: 'nada', ok: (e, i) => i >= 1 && e.kind === 'empty' && !e.dark && !e.event,
    begin(S) {
      const L = NADA.filter((q) => q !== lastN); S.what = lastN = nada.force || L[Math.floor(Math.random() * L.length)]; S.n = 0; S.z = -10.5; S.o = at.life.rooms[Math.floor(Math.random() * Math.min(2, at.life.rooms.length))];
      if (S.what === 'ball') { S.p = propMesh([[new THREE.IcosahedronGeometry(0.11, 1), 0x7a2a20, 0, 0, 0], [new THREE.CylinderGeometry(0.1115, 0.1115, 0.035, 12), 0xb0a484, 0, 0, 0]], { emissive: 0x1c0a08 }); S.v = 0; S.y = 1.1; }
      if (S.what === 'chair') { const w = []; for (const s of [-1, 1]) { w.push([new THREE.TorusGeometry(0.27, 0.014, 4, 14).rotateY(Math.PI / 2), 0x6a6c66, s * 0.27, 0.285, -0.08], [new THREE.TorusGeometry(0.075, 0.014, 4, 8).rotateY(Math.PI / 2), 0x3a3a36, s * 0.22, 0.09, 0.32], [[0.02, 0.02, 0.4], 0x6a6c66, s * 0.24, 0.68, 0.02], [[0.02, 0.5, 0.02], 0x6a6c66, s * 0.23, 0.72, -0.2], [[0.05, 0.03, 0.26], 0x2e2822, s * 0.24, 0.7, 0.04], [[0.02, 0.4, 0.02], 0x6a6c66, s * 0.22, 0.3, 0.24], [[0.12, 0.012, 0.14], 0x55574f, s * 0.12, 0.1, 0.36]); for (let i = 0; i < 4; i++) w.push([[0.008, 0.52, 0.012], 0x7a7c74, s * 0.27, 0.285, -0.08, i * 0.785]); } w.push([[0.42, 0.03, 0.4], 0x3a2c22, 0, 0.48, 0.02], [[0.42, 0.42, 0.025], 0x42332a, 0, 0.74, -0.2], [[0.3, 0.02, 0.26], 0x6a2018, 0.02, 0.5, 0.03]); S.p = propMesh(w, { side: THREE.DoubleSide, emissive: 0x1e1e1a }); }
      if (S.p) { S.p.visible = false; at.group.add(S.p); extras.push(S.p); }
    },
    update(S, dt) {
      if (game.stateT > 6 && game.state === 'open') game.stateT = 6; S.k += dt; if (S.stage === 0) { if (!open()) { S.k = 0; return false; } if (S.k > 0.9) { S.stage = 1; S.k = 0; } return false; }
      const k = S.k, on = (q) => k >= q && k - dt < q;
      if (S.what === 'steps') { // the light goes. Somebody walks up to the doors, and stops there. The light comes back
        if (S.stage === 1) { lights(k < 0.05 ? 0.4 : 0); if (on(0.02) || !S.a) { if (!S.a) audio.lightPop(); S.a = 1; } S.st = (S.st || 0.7) - dt; if (S.st <= 0 && S.z < -1.6) { S.z = Math.min(-1.5, S.z + 1.15); S.st = 0.5; audio.step(v2.set((S.n++ % 2 ? 0.1 : -0.1), 0, S.z).clone(), 0.75); } if (S.z >= -1.6) { S.hold = (S.hold || 0) + dt; if (S.hold > 0.5 && !S.br) { S.br = 1; audio.breath(v2.set(0, 1.55, -1.35).clone()); } if (S.hold > 2.1) { S.stage = 2; S.k = 0; audio.lightPop(); game.fearPulse = 0.7; } } }
        else { lights(k < 0.06 ? 0.8 : k < 0.14 ? 0.1 : 1); if (k > 1.6) { lights(1); return true; } }
      } else if (S.what === 'knock') { // from inside a room. You do not have to answer
        const o = S.o, p = v2.set(o.s * 1.15, 1.35, o.z); for (const q of [0.1, 0.42, 0.74, 2.7, 2.95, 3.2, 3.45]) if (on(q)) tap(p.clone(), q > 2 ? 1.5 : 1); if (on(5.0)) at.life.swing(o, 1, 2.6); if (k > 9) { at.life.swing(o, 0, 0.14); haptics.play('jam'); return true; }
      } else if (S.what === 'ball') { // it bounces out of the dark, and rolls up to your feet
        S.p.visible = k < 6.6; if (S.z < -2.15) { const sp = Math.min(2.3, 0.35 + Math.max(0, -2.15 - S.z) * 0.62); S.z += sp * dt; S.v -= 7.5 * dt; S.y += S.v * dt; if (S.y < 0.11) { S.y = 0.11; if (S.v < -0.5) tap(v2.set(0, 0.1, S.z).clone(), 0.6); S.v = -S.v * (S.z < -4 ? 0.86 : 0.45); if (S.v < 0.4) S.v = 0; } S.p.rotation.x += sp * dt / 0.11; } S.p.position.set(0.12 * Math.sin(S.z * 0.7), S.y, S.z);
        lights(k > 6.4 && k < 6.8 ? 0 : k >= 6.8 && k < 6.87 ? 0.5 : 1); if (on(6.4)) audio.lightPop(); if (on(7.0)) audio.giggle(v2.set(0.4, 1.2, 0.9).clone()); if (k > 8) return true;
      } else if (S.what === 'chair') { // it comes by itself, and it is empty
        S.p.visible = true; const sp = S.z < -2.6 ? Math.min(1.15, 0.12 + (-2.6 - S.z) * 0.5) * smooth(0, 1, k) : 0; S.z += sp * dt; S.sq = (S.sq || 0) + sp * dt; if (S.sq > 0.55) { S.sq = 0; squeak(v2.set(0, 0.4, S.z).clone()); } S.p.position.set(0.1 * Math.sin(S.z * 0.4), 0, S.z); S.p.rotation.y = 0.12 * Math.sin(S.z * 0.4); if (S.z > -2.7) { S.hold = (S.hold || 0) + dt; S.p.rotation.y += 0.5 * smooth(1.4, 1.7, S.hold); if (S.hold > 1.4 && !S.c) { S.c = 1; squeak(v2.set(0, 0.4, S.z).clone()); } if (S.hold > 3.2) return true; } if (k > 22) return true;
      } else { // the light sinks, slowly, and there is no sound at all. Then it comes back
        const q = smooth(0, 3, k) * (1 - smooth(5.6, 5.7, k)); lights(1 - 0.93 * q); if (on(0.1)) { audio.setMoving(false); audio.setDread(0); } for (const t of [2.2, 3.1, 3.9, 4.6, 5.2]) if (on(t)) audio.heartbeat(0.5 + t * 0.06); if (on(5.6)) { audio.lightPop(); } if (k > 6.8) { lights(1); return true; }
      }
      return false;
    } });
  return { peek, line, self, nada, cuatas: flood };
}
