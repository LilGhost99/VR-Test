// The cable snaps. A kind of cabin event, see events.js (KINDS) and HANDOFF.md.
// NOTES
//   warn   (2.7 s) a strand twangs, the ride jerks, dust falls, people look up.
//   fall   (TUNE.limit s) free fall. The red lever on the right wall (z 0.33, above the rail, straight to the right of where you
//          stand) has to go all the way down twice: the first time the shoes slip. VR: grip the handle, it follows the hand.
//          PC / phone: click / tap it again and again, or hold (mouse on it, or SPACE / CLOSE).
//   brake  it bites: 2-4 s of grinding. The distance is chosen so that the shaft ends up exactly as it was at the snap, so the
//          ride then goes on with nothing skipped (the ride's own clock stands still all the while: events.rate = 0).
//   hush   silence, dust, a whimper; `go` hands the ride back.   crash  too late: black, noise, nothing, the card (game.die).
// COMFORT: the view and the cabin NEVER move for this. Falling is the storeys outside, sound, light, vibration and people.
// The storeys outside are the ones the ride already has (left, passed and next one) going round and round: nothing is built.
// People: every human aboard panics; about a quarter are stoic (a hand on the rail, no more), and so is an impostor (the same
// deliberate tell as its missing fear, and just as unreliable). Poses are laid over the others' and taken off in before().
// game.falling (main.js, activeCorridor) = what the hall lights and the fog follow meanwhile.
import { GROW, CABIN } from '../room.js';
import * as THREE from 'three';
import { mat, canvasTex, makeRng } from '../psx.js';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { pixelText } from '../cabin/panel.js';
import { tr, onLang } from '../platform.js';
import { COR } from '../corridor.js';
import { sfx } from '../sfx_cable.js';
import { sfx as people } from '../sfx_touch.js';

export const TUNE = {
  warn: 2.7, limit: 10.5, grace: 0.9,      // s; grace: a little more if the second pull is already under way
  speed: [13, 17],                         // m/s: soon after the snap, at the bottom (a storey is 3.8 m: never over 4.5 a second)
  slip: 0.8, pull: 1.75, back: 0.22,       // how far down the first pull lets go; fastest travel per second; creeping back up
  click: 0.34, hold: 0.85,                 // PC / phone: per click; per second while held
  hush: 2.6, bonus: [250, 100, 3.5, 9.5],  // points: most, least, within s, from s
};
const AT = { x: 1.0, y: 1.4, z: 0.33 }, PIVOT = { y: -0.1, z: 0.032 }, ARM = 0.2, TH = [0.36, 2.2]; // on the wall; lever angle from straight up: rest, pulled
const OUT = CABIN.x - AT.x; // how far it stands out of the wall
const S0 = COR.storey, G = 9.8, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mod = (a, n) => ((a % n) + n) % n;

export function create(ctx) {
  const { game, elev, hands, haptics, camera, audio, root, vr, say, ahead, hush, riding, build, links } = ctx;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), cam = new THREE.Vector3();
  let S = null, clock = 0; // S: what is going on; null the rest of the night

  // ---------------------------------------------------------------- the brake on the wall: one mesh for the plate, one for the lever
  const FW = 44, FH = 100, TW = 64, TH_ = 128, texel = (x, y) => [(x + 0.5) / TW, 1 - (y + 0.5) / TH_];
  const face = canvasTex(TW, TH_, () => {}), glow = canvasTex(TW, TH_, () => {});
  function paint() {
    const g = face.image.getContext('2d'), e = glow.image.getContext('2d'), word = tr('BRAKE', 'FRENO');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, TW, TH_); e.fillStyle = '#000000'; e.fillRect(0, 0, TW, TH_);
    g.fillStyle = '#3c4036'; g.fillRect(0, 0, FW, FH); g.fillStyle = '#4a4e43'; g.fillRect(4, 4, FW - 8, 9);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (x < 4 || x >= FW - 4 || y < 4 || y >= FH - 4) { g.fillStyle = mod(x + y, 10) < 5 ? '#b08a2a' : '#1c1a12'; g.fillRect(x, y, 1, 1); }
    g.fillStyle = '#6a1a10'; g.fillRect(5, 15, FW - 10, 13); pixelText(g, word, FW / 2, 18, '#f0d8a0', { align: 'center' }); pixelText(e, word, FW / 2, 18, '#c08a40', { align: 'center' });
    for (const x of [8, FW - 11]) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const y = 56 + i * 11; for (const [q, c] of [[g, '#e0c078'], [e, '#8a5a28']]) { q.fillStyle = c; q.fillRect(x + k - 1, y + k, 1, 2); q.fillRect(x + 3 - k, y + k, 1, 2); } } // arrows down, both sides of the slot
    for (const [x, y] of [[6, 6], [FW - 8, 6], [6, FH - 8], [FW - 8, FH - 8]]) { g.fillStyle = '#4a4e45'; g.fillRect(x, y, 2, 2); }
    g.fillStyle = '#5a1008'; g.fillRect(56, 0, 8, 8); e.fillStyle = '#ff3a18'; e.fillRect(56, 0, 8, 8); // the lamp
    face.needsUpdate = glow.needsUpdate = true;
  }
  const plateM = mat({ vertexColors: true, map: face, emissive: 0xffffff, emissiveMap: glow }); plateM.emissiveIntensity = 0;
  const leverM = mat({ vertexColors: true, emissive: 0xff3010 }); leverM.emissiveIntensity = 0;
  const onTexel = (m, x, y) => { const A = m.geometry.attributes.uv, [a, b] = texel(x, y); for (let i = 0; i < A.count; i++) A.setXY(i, a, b); return m.geometry; };
  const plate = (() => {
    const iron = onTexel(build([['#3a3e36', 0.234, 0.514, 0.012, 0, 0, 0.007], ['#14150f', 0.034, 0.23, 0.006, 0, -0.115, 0.019], ['#4a4e45', 0.012, 0.09, 0.034, -0.026, PIVOT.y, 0.032], ['#4a4e45', 0.012, 0.09, 0.034, 0.026, PIVOT.y, 0.032],
      ['#2c2f28', 0.05, 0.02, 0.03, 0, 0.215, 0.028], ['#33372f', 0.25, 0.53, OUT, 0, 0, -OUT / 2], ['#23261f', 0.262, 0.016, OUT + 0.006, 0, 0.268, -OUT / 2], ['#23261f', 0.262, 0.016, OUT + 0.006, 0, -0.268, -OUT / 2], ['#4a4e45', 0.02, 0.73, 0.02, 0, 0.635, 0.014 - OUT], ['#2c2f28', 0.036, 0.02, 0.026, 0, 0.66, 0.016 - OUT]]), 50, 60); // (the box it stands out of the wall on, so that an arm gets there, and its conduit up to the ceiling)
    const lamp = onTexel(build([['#ffffff', 0.036, 0.03, 0.03, 0, 0.215, 0.054]]), 60, 4);
    const front = new THREE.PlaneGeometry(0.22, 0.5).translate(0, 0, 0.0145), U = front.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * FW / TW, 1 - (1 - U.getY(i)) * FH / TH_);
    front.setAttribute('color', new THREE.BufferAttribute(new Float32Array(U.count * 3).fill(1), 3));
    const m = new THREE.Mesh(mergeGeometries([iron, lamp, front]), plateM); m.name = 'brake-plate'; return m;
  })();
  const lever = build([['#4a4e45', 0.026, 0.17, 0.018, 0, 0.09, 0], ['#6d7364', 0.034, 0.034, 0.03, 0, 0, 0], ['#a82a18', 0.118, 0.032, 0.032, 0, ARM, 0], ['#d04a30', 0.12, 0.01, 0.034, 0, ARM + 0.006, 0], ['#5a140c', 0.012, 0.038, 0.038, -0.058, ARM, 0], ['#5a140c', 0.012, 0.038, 0.038, 0.058, ARM, 0]], leverM);
  lever.name = 'brake-lever'; lever.position.set(0, PIVOT.y, PIVOT.z);
  const wall = new THREE.Group(); wall.name = 'brake'; wall.position.set(AT.x, AT.y, AT.z); wall.rotation.y = -Math.PI / 2; wall.visible = false; wall.add(plate, lever); root.add(wall); // local +Z = into the cabin, +X = towards the back
  const L = { u: 0, goal: 0, vel: 0, n: 0, held: null, off: 0, tick: 0, spring: 0 };
  const poseLever = () => { lever.rotation.x = TH[0] + (TH[1] - TH[0]) * L.u; };
  const handle = (out = new THREE.Vector3()) => { const a = TH[0] + (TH[1] - TH[0]) * L.u; return wall.localToWorld(out.set(0, PIVOT.y + Math.cos(a) * ARM, PIVOT.z + Math.sin(a) * ARM)); };
  const HUB = () => wall.localToWorld(new THREE.Vector3(0, PIVOT.y, 0.05));
  paint(); onLang(paint); poseLever();

  // ---------------------------------------------------------------- sparks and dust: one pool, one draw call
  const N = 150, bits = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, life: 0, w: 0, dust: false })); let next = 0, live = 0;
  const geo = new THREE.BufferGeometry(), P = new Float32Array(N * 12), C = new Float32Array(N * 12), idx = []; for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const swarm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); swarm.frustumCulled = false; swarm.visible = false; swarm.name = 'brake-sparks'; root.add(swarm);
  const rnd = (a, b) => a + Math.random() * (b - a); // (looks only: nothing is decided with it)
  function bit(dust, x, y, z, vx, vy, vz, life, w) { const b = bits[next = (next + 1) % N]; b.dust = dust; b.p.set(x, y, z); b.v.set(vx, vy, vz); b.t = 0; b.life = life; b.w = w; }
  /** From the edges of the doors, where the shoes run: up while falling, down while braking. */
  function doorSparks(n, up) {
    for (let i = 0; i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1, mid = Math.random() < 0.25; bit(false, mid ? rnd(-0.01, 0.01) : s * rnd(0.5, 0.54), up > 0 ? rnd(0.02, 1.2) : rnd(0.9, 2.05), -0.955, mid ? rnd(-0.5, 0.5) : -s * rnd(0.1, 1), up * rnd(1.2, 4), rnd(0.2, 1.5), rnd(0.3, 0.7), rnd(0.004, 0.008)); }
  }
  function burst(at, n) { for (let i = 0; i < n; i++) bit(false, at.x - 0.02, at.y, at.z, -rnd(0.4, 2.6), rnd(-1.5, 2.5), rnd(-1.6, 1.6), rnd(0.35, 0.9), rnd(0.003, 0.007)); }
  function dust(n) { for (let i = 0; i < n; i++) bit(true, rnd(-0.9, 0.9), 2.385, rnd(-0.85, 0.9), rnd(-0.06, 0.06), -rnd(0.05, 0.5), rnd(-0.06, 0.06), rnd(1.6, 3.4), rnd(0.004, 0.011)); }
  function moveBits(dt) {
    const falling = S && S.stage === 'fall'; live = 0; camera.getWorldPosition(cam); elev.group.worldToLocal(cam);
    for (const b of bits) {
      if (b.life <= 0) continue; b.t += dt; if (b.t >= b.life) { b.life = 0; continue; }
      if (b.dust) { const k = Math.min(1, dt * 2.5), sink = falling ? 0.5 : -0.42; b.v.y += (sink - b.v.y) * k; b.v.x += Math.sin(b.t * 3 + b.w * 900) * 0.12 * dt; } else { b.v.y -= falling ? -2 * dt : G * dt; b.v.multiplyScalar(1 - 0.9 * dt); }
      b.p.addScaledVector(b.v, dt);
      if (b.p.y < 0.012) { b.p.y = 0.012; if (b.dust) { b.v.set(0, 0, 0); } else { b.v.y = Math.abs(b.v.y) * 0.35; b.v.x *= 0.6; b.v.z *= 0.6; } } if (b.p.y > 2.385) { b.p.y = 2.385; b.v.y = Math.min(0, b.v.y); }
      if (Math.abs(b.p.x) > 0.985 + GROW) { b.p.x = Math.sign(b.p.x) * (0.985 + GROW); b.v.x *= -0.4; } if (b.p.z > 0.985 + GROW) { b.p.z = 0.985 + GROW; b.v.z *= -0.4; } if (b.p.z < -0.96) { b.p.z = -0.96; b.v.z *= -0.4; }
      const j = live++ * 12, sp = b.v.length(), len = b.dust ? b.w : Math.max(b.w * 1.5, Math.min(0.09, sp * 0.028)), u = b.t / b.life;
      v.copy(b.v); if (sp < 0.05) v.set(0, 1, 0); v.normalize(); v2.subVectors(cam, b.p).cross(v); if (v2.lengthSq() < 1e-8) v2.set(1, 0, 0); v2.setLength(b.w * 0.5 * (b.dust ? Math.min(1, (1 - u) * 5) : 1 - u * 0.6));
      for (let c = 0; c < 4; c++) { const a = c < 2 ? 0 : -len, s = c % 2 ? 1 : -1; P[j + c * 3] = b.p.x + v.x * a + v2.x * s; P[j + c * 3 + 1] = b.p.y + v.y * a + v2.y * s; P[j + c * 3 + 2] = b.p.z + v.z * a + v2.z * s;
        const tail = b.dust ? 1 : c < 2 ? 1 : 0.55; C[j + c * 3] = b.dust ? 0.2 : tail * (1 - u * 0.4); C[j + c * 3 + 1] = b.dust ? 0.185 : tail * (0.75 - u * 0.62); C[j + c * 3 + 2] = b.dust ? 0.13 : tail * Math.max(0, 0.35 - u * 0.7); }
    }
    swarm.visible = live > 0; geo.setDrawRange(0, live * 6); if (live) geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  }
  const clearBits = () => { for (const b of bits) b.life = 0; live = 0; swarm.visible = false; geo.setDrawRange(0, 0); };

  // ---------------------------------------------------------------- the shaft outside: a smear over the storeys that go by
  const smearT = canvasTex(64, 128, (g, w, h) => { // one storey: lit hall (its lamp), slab, dark
    const r = makeRng(77); g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { const slab = Math.max(0, 1 - Math.abs(y - 100) / 22), lamp = Math.pow(Math.max(0, 1 - Math.abs(y - 58) / 30), 1.6), hall = 26 + 150 * lamp; g.fillStyle = `rgba(${Math.round(hall)},${Math.round(hall * 1.02)},${Math.round(hall * 0.78)},${(0.42 + 0.5 * Math.min(1, slab * 1.6) + 0.2 * lamp).toFixed(3)})`; g.fillRect(0, y, w, 1); }
    for (let i = 0; i < 70; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * h), l = 24 + Math.floor(r() * 60), c = r() < 0.6 ? '6,6,4' : '200,196,150', q = 0.25 + r() * 0.4, W = r() < 0.3 ? 2 : 1; for (let k = 0; k < l; k++) { g.fillStyle = `rgba(${c},${(q * Math.sin(k / l * Math.PI)).toFixed(3)})`; g.fillRect(x, (y + k) % h, W, 1); } }
  });
  smearT.magFilter = THREE.LinearFilter; smearT.repeat.set(1, 2.2 / S0);
  const smear = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), new THREE.MeshBasicMaterial({ map: smearT, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  smear.position.set(0, 1.1, -1.17); smear.renderOrder = -1; smear.visible = false; smear.name = 'shaft-smear'; root.add(smear);
  const ghost = { floor: 0, theme: { fog: 0, outdoor: false }, power: 1, group: { position: new THREE.Vector3() }, lightSpecs: [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0, color: 0, base: 0, k: 0 })), of: null }; // what the hall lights follow (main.js activeCorridor)
  /** Put the ride's own storeys where they are after falling S.d metres (a whole turn = where they were). */
  function shaft() {
    let near = null, ny = 1e9; const turn = S.ring.length * S0;
    for (const q of S.ring) { const y = mod(S.s0 - q.at + S.d + turn / 2, turn) - turn / 2; q.c.group.position.y = y; q.c.group.visible = Math.abs(y) < S0 * 1.3; if (Math.abs(y) < ny) { ny = Math.abs(y); near = q.c; } }
    const k = clamp(S.v / 13, 0, 1); smear.visible = k > 0.06; smear.material.opacity = 0.8 * ease((k - 0.06) / 0.8); smearT.offset.y = mod(-S.d / S0, 1);
    if (ghost.of !== near) { ghost.of = near; ghost.theme.fog = near.theme.fog; game.fogFrom = null; }
    ghost.floor = near.floor; ghost.power = near.power ?? 1; ghost.group.position.y = near.group.position.y; const soft = 1 - k * (0.35 + 0.4 * ease(ny / 1.9)); // (the lamps going by must not flash like a strobe)
    ghost.lightSpecs.forEach((g, i) => { const s = near.lightSpecs[i]; if (s) Object.assign(g, { x: s.x, y: s.y, z: s.z, color: s.color, base: s.base, k: s.k * soft }); else g.base = 0; });
    game.falling = ghost;
  }
  const JUNK = ['-1', '-2', '-3', '-7', '00', '88', '-9', '66', '--', '-0', '13', '-8'];
  function display() {
    const n = Math.floor(S.d / S0); if (n === S.shown) return; S.shown = n; const f = game.floor - (game.passed || 0) - n;
    elev.setDisplay(f >= 1 ? f : S.stage === 'fall' ? JUNK[Math.floor(S.rng() * JUNK.length)] : '--', '▼');
    if (S.v > 2) sfx.storey(clamp(S.v / 15, 0, 1));
  }

  // ---------------------------------------------------------------- the people aboard
  const riders = new Map(), PQ = new THREE.Quaternion(), WQ = new THREE.Quaternion(), HQ = new THREE.Quaternion(), QA = new THREE.Quaternion();
  const full = (a) => !!(a.gripping || a.gripPalm);
  function enlist() {
    riders.clear(); if (!S) return;
    for (const p of game.passengers) {
      const h = p.inst.h; if (!h || !h.head || !h.torso || !h.armL || p.state === 'leaving') continue;
      const r = makeRng(Math.imul(S.seed ^ ((p.spot + 1) * 0x5bd1e995), 0x9e3779b1) >>> 0); for (let i = 0; i < 5; i++) r(); const cold = p.impostor || r() < 0.25, a = r(), pan = p.crew && p.crew.temper === 'panicky';
      // (whoever stands behind the lever keeps their arms off it: a hand on the rail)
      const style = cold || p.spot === 1 ? 'rail' : a < (pan ? 0.25 : 0.45) ? 'rail' : a < (pan ? 0.7 : 0.78) ? 'up' : 'low';
      riders.set(p, { style, cold, ph: r() * 6.28, late: (cold ? 0.35 : 0.05) + r() * 0.25, lookIn: 0.12 + r() * 0.4, k: 0, vk: 0, look: 0, fl: 0, shy: !!p.impostor, pitch: h.sex === 'f' ? 1.5 : 1, saved: null, y: 0 });
    }
  }
  /** Elbow and shoulder so that the wrist is at world T; k = how much of it. */
  function reach(arm, T, pole, k) {
    const { shoulder, elbow, hand } = arm, par = shoulder.parent; par.updateWorldMatrix(true, false);
    const sc = v.setFromMatrixColumn(par.matrixWorld, 1).length(), l1 = Math.abs(elbow.position.y) * sc, l2 = Math.abs(hand.position.y) * sc;
    const A = v.copy(shoulder.position).applyMatrix4(par.matrixWorld), dir = v2.subVectors(T, A); let d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.985);
    const bend = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    const q = QA.setFromUnitVectors(v3.set(0, -l1 - l2 * Math.cos(bend), l2 * Math.sin(bend)).normalize(), dir), e = v.set(0, -1, 0).applyQuaternion(q); e.addScaledVector(dir, -e.dot(dir)); const o = v3.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (e.lengthSq() > 1e-6 && o.lengthSq() > 1e-6) { e.normalize(); o.normalize(); const c = clamp(e.dot(o), -1, 1); q.premultiply(HQ.setFromAxisAngle(dir, Math.atan2(e.cross(o).dot(dir), c))); }
    par.getWorldQuaternion(PQ); WQ.copy(PQ.invert()).multiply(q); shoulder.quaternion.slerp(WQ, k); elbow.rotation.x += (-bend - elbow.rotation.x) * k; elbow.rotation.y *= 1 - k; elbow.rotation.z *= 1 - k;
  }
  const RAIL = new THREE.Vector3(), BACK = new THREE.Vector3();
  function pose(p, q, dt) {
    const h = p.inst.h, st = S ? S.stage : null, wild = st === 'fall' || st === 'brake', on = wild && S.t > q.late ? 1 : st === 'hush' && S.t < 0.5 ? 0.8 : 0, w = on > q.k ? 6.2 : 3.4;
    for (let t = dt; t > 1e-5; t -= 1 / 60) { const e = Math.min(t, 1 / 60); q.vk += ((on - q.k) * w * w - 2 * w * q.vk) * e; q.k = clamp(q.k + q.vk * e, 0, 1.02); }
    const up = !q.shy && ((st === 'warn' && S.t > q.lookIn) || (st === 'hush' && S.t > 1 && S.t < 2.1)) ? 1 : 0; q.look += (up - q.look) * (1 - Math.exp(-dt * (up ? 6.3 : 4)));
    q.fl += ((st === 'fall' && S.t > 0.12 ? 1 : 0) - q.fl) * (1 - Math.exp(-dt * (st === 'fall' ? 2.2 : 12)));
    const k = clamp(q.k, 0, 1), sl = slam.x, fl = q.fl; if (k + q.look + fl + Math.abs(sl) < 0.004 && !(q.lag > 0.04)) { q.k = q.look = q.fl = 0; return; }
    const legs = h.legL && h.legR && p.inst.gait !== 'custom', js = [h.head, h.torso, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow]; if (legs) js.push(h.legL.hip, h.legR.hip, h.legL.knee, h.legR.knee, h.legL.foot, h.legR.foot); if (h.swing) js.push(h.swing);
    q.saved = js.map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); q.y = h.hips ? h.hips.position.y : null;
    const mix = (j, ax, val, c) => { j.rotation[ax] += (val - j.rotation[ax]) * c; }, T = clock, tr1 = Math.sin(T * 41 + q.ph) * 0.018 * k * (q.cold ? 0.15 : 1), slow = Math.sin(T * 2.3 + q.ph), low = q.style === 'low' ? k : 0;
    // the whole body first, then the arms, which have to end up on things
    const c = 0.78 * low + (q.style === 'rail' && !q.cold ? 0.2 : 0.06) * k + 0.42 * clamp(sl, 0, 1);
    if (h.hips && legs) {
      h.hips.position.y += -0.9 * (1 - Math.cos(c)) + fl * (0.026 + 0.008 * slow) * (1 - low * 0.6);
      for (const [g, f] of [[h.legL, 1], [h.legR, -1]]) { const dang = fl * (1 - low) * 0.09 * (1 + f * Math.sin(T * 3.1 + q.ph)); g.hip.rotation.x -= c + dang; g.knee.rotation.x += c * 2 + dang * 2.2; g.foot.rotation.x += -c + fl * (1 - low) * 0.3; }
    }
    if (h.hips && legs) { const y = Math.min(h.legL.foot.getWorldPosition(v).y, h.legR.foot.getWorldPosition(v).y); if (y < 0.02) h.hips.position.y += (0.02 - y) * Math.min(1, (k + Math.abs(sl)) * 2); } // never through the floor
    h.torso.rotation.x += (q.style === 'low' ? 0.42 : q.cold ? 0 : q.style === 'up' ? -0.1 : 0.1) * k + 0.22 * clamp(sl, -0.3, 1); h.torso.rotation.z += tr1 + (q.cold ? 0 : 0.03 * slow * k);
    if (h.swing) mix(h.swing, 'x', 0.75 + 0.12 * slow, fl * 0.9);
    if (!q.shy) { mix(h.head, 'x', -0.52, q.look); if (!q.cold) { mix(h.head, 'x', q.style === 'low' ? 0.35 : -0.26, k * (1 - q.look)); h.head.rotation.y += Math.sin(T * 5.3 + q.ph) * 0.16 * k; } }
    h.head.rotation.x += 0.3 * clamp(sl, -0.4, 1) * (q.shy ? 0.3 : 1) + tr1;
    const side = p.x < 0 ? -1 : 1, near = (a) => a.shoulder.getWorldPosition(v).x * side, wallArm = near(h.armL) > near(h.armR) ? h.armL : h.armR;
    for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) {
      if (full(a)) { a.shoulder.rotation.x += (-0.18 + Math.sin(T * 17 + q.ph) * 0.03) * k * (q.cold ? 0.2 : 1); if (p.spot === 1) a.shoulder.rotation.x += 0.45 * k; /* (clear of the brake) */ if (a !== wallArm) continue; const e = Math.abs(a.hand.localToWorld(v.set(0, -0.1, 0)).x) - 0.93 - GROW; a.shoulder.rotation.z -= sd * (0.08 + Math.max(0, e) * 2) * k; continue; } // what they carry stays in the hand
      const i = Math.sin(T * 12.7 + q.ph + sd) * 0.09 * k, tuck = ease(k / 0.45), out = ease((k - 0.45) / 0.55);
      if (q.style === 'rail' && a === wallArm) { // hand on the rail of the side wall, elbow back
        RAIL.set(side * (0.876 + GROW), 1.035, clamp(p.z - 0.12 + (p.spot === 1 ? 0.12 : 0), -0.6, 0.78 + GROW)); reach(a, RAIL, BACK.set(-side * 0.15, 0, 1), k);
        const e = a.hand.localToWorld(v.set(0, -0.1, 0)).x * side - 0.95 - GROW; if (e > 0) { RAIL.x -= side * e * 1.3; reach(a, RAIL, BACK, k); } // fingers stay this side of the wall
      } else if (q.cold) continue;
      else if (q.style === 'low') { mix(a.shoulder, 'x', -2.0 + i, k); mix(a.shoulder, 'z', -sd * 0.2, k); mix(a.shoulder, 'y', 0, k); mix(a.elbow, 'x', -1.85, tuck); mix(a.elbow, 'z', -sd * 0.6, k); } // over the head
      else if (q.style === 'rail') { mix(a.elbow, 'x', -2.05 + i, tuck); mix(a.shoulder, 'x', (p.spot === 1 ? -0.45 : -1.0) + i, k * k); mix(a.shoulder, 'z', -sd * 0.28, k); mix(a.shoulder, 'y', 0, k); mix(a.elbow, 'z', -sd * 0.35, k); } // the other at the throat
      else { mix(a.elbow, 'x', -2.15 + 1.75 * out + i, tuck); mix(a.shoulder, 'x', -2.72 + i * 1.6, k * k); mix(a.shoulder, 'z', -sd * 0.1, k); mix(a.shoulder, 'y', 0, k); } // folded on the way up: no arm sweeps through the wall or the phone
    }
    tame(p, q, h, dt);
  }
  /** Hands stay under the ceiling, and nothing whips: an arm turns no faster than an arm can, whatever it was doing before the cable went. */
  function tame(p, q, h, dt) {
    q.lag = 0; for (const a of [h.armL, h.armR]) {
      for (let i = 0; i < 4; i++) { const over = a.hand.localToWorld(v.set(0, -0.13, 0)).y - 2.33; if (over <= 0) break; a.elbow.rotation.x -= Math.min(0.5, over * 5 + 0.05); }
      for (const j of [a.shoulder, a.elbow]) { const m = q.last || (q.last = new Map()), l = m.get(j); if (l && clock - l.at < 0.05) { WQ.copy(j.quaternion); j.quaternion.copy(l.q).rotateTowards(WQ, Math.max(1 / 60, dt) * 7.5); q.lag = Math.max(q.lag, j.quaternion.angleTo(WQ)); } if (l) { l.q.copy(j.quaternion); l.at = clock; } else m.set(j, { q: j.quaternion.clone(), at: clock }); }
    }
  }
  /** Start of the next frame: every joint back where the others left it. */
  function before() { for (const [p, q] of riders) { if (!q.saved) continue; if (game.passengers.includes(p)) { for (const [j, x, y, z] of q.saved) j.rotation.set(x, y, z); if (q.y != null) p.inst.h.hips.position.y = q.y; } q.saved = null; } }
  const slam = { x: 0, v: 0 }; // knees giving way under a jolt (a damped spring)
  const headOf = (p) => p.inst.h.head.getWorldPosition(new THREE.Vector3());
  const pickRider = (f = () => true) => { const a = [...riders].filter(([p, q]) => game.passengers.includes(p) && f(q)); return a.length ? a[Math.floor(S.rng() * a.length)] : null; };
  function shout(text, hot) { const a = pickRider(); if (a && ctx.crew) ctx.crew.say(a[0].inst, text, { mood: hot ? 'scared' : 'calm', hold: 1.1 }); }
  /** Bodies lying about: k m/s upwards. */
  function toss(k) { for (const b of game.bodies) if (b.rd && b.rd.mode === 'sim' && !b.out) { b.rd.wake(); for (const q of b.rd.particles) q.o.y -= k * (0.7 + 0.6 * Math.random()) / 60; } }

  // ---------------------------------------------------------------- the lever
  function grabbed(side) { L.held = side; const p = hands.palm(side, v3); L.off = p ? angle(p) - L.u : 0; sfx.take(handle()); haptics.play('latch', side); }
  const letGo = () => { L.held = null; };
  /** Where along its travel (0..1, and beyond) a hand at world p has the lever. */
  function angle(p) { const q = wall.worldToLocal(v2.copy(p)), y = q.y - PIVOT.y, z = Math.max(0.01, q.z - PIVOT.z); return (Math.atan2(z, y) - TH[0]) / (TH[1] - TH[0]); }
  function moveLever(dt) {
    const was = L.u, can = S && S.stage === 'fall';
    if (S && ['brake', 'hush'].includes(S.stage)) { L.goal = 1; L.vel = 0; L.u += (1 - L.u) * (1 - Math.exp(-dt * 14)); }
    else if (L.spring > 0) { L.spring -= dt; L.u += (0 - L.u) * (1 - Math.exp(-dt * 13)); L.goal = L.u; } // it kicked back up
    else if (can && L.held) {
      const p = hands.palm(L.held, v3); if (!p || p.distanceTo(handle(v)) > 0.3) letGo();
      else { L.off *= Math.exp(-dt * 3); L.goal = clamp(angle(p) - L.off, 0, 1.02); L.u += clamp((L.goal - L.u) * 13, -2.5, TUNE.pull * (1 - 0.35 * L.u)) * dt; } // heavier the further it goes
    } else {
      if (can && ctx.events.hold) L.goal = Math.min(1.05, Math.max(L.goal, L.u) + TUNE.hold * dt); else L.goal = Math.max(0, L.goal - TUNE.back * dt);
      L.u += clamp((L.goal - L.u) * 14, -TUNE.back * 1.4, TUNE.pull) * dt;
    }
    L.u = clamp(L.u, 0, 1); poseLever();
    const n = Math.floor(L.u * 9); if (can && n > L.tick) { sfx.ratchet(handle(v), L.u); haptics.play('strain', L.held || 'both'); } L.tick = n;
    if (can && L.n === 0 && L.u >= TUNE.slip && was < TUNE.slip) slipped(); else if (can && L.n > 0 && L.u >= 0.975) bite();
  }
  function slipped() {
    L.n = 1; L.held = null; L.spring = 0.38; L.goal = 0; S.v *= 0.62; S.slipT = 0.55; slam.v += 5; toss(-0.4);
    const at = HUB(); sfx.slip(at); burst(at, 34); doorSparks(14, 1); haptics.play('slip'); game.doorShake = 0.45; ctx.events.grips.left = ctx.events.grips.left && 'other'; ctx.events.grips.right = ctx.events.grips.right && 'other'; S.sign = null;
  }
  function bite() {
    const [most, least, a, b] = TUNE.bonus; S.took = S.t; game.score.bonus(Math.round(most + (least - most) * clamp((S.t - a) / (b - a), 0, 1)));
    const turn = S.ring.length * S0; S.d0 = S.d; S.d1 = Math.ceil((S.d + S.v * 1.15) / turn) * turn; S.v0 = Math.max(6, S.v);
    // the way it slows: a straight brake with four bites in it
    const f = [0]; for (let i = 0; i < 80; i++) { const u = (i + 0.5) / 80; f.push(f[i] + (1 - u) * (1 - 0.75 * Math.sin(u * Math.PI * 8) * Math.min(1, u * 5))); } S.curve = f.map((x) => x / f[80]);
    S.T = (S.d1 - S.d0) * (S.curve[1] * 80) / S.v0; to('brake'); L.held = null; hush(); slam.v += 9; toss(-0.6); sfx.take(HUB()); sfx.slip(HUB()); burst(HUB(), 20); doorSparks(24, -1); haptics.play('snap'); game.doorShake = 0.6; S.jolt = 0;
  }

  // ---------------------------------------------------------------- what to do, and where
  function guide(dt) {
    S.signT = (S.signT || 0) - dt; if (S.t < 0.45 || L.held || L.spring > 0) { if (S.sign) { S.sign = null; hush(); } return; }
    camera.getWorldPosition(cam); camera.getWorldDirection(v); wall.getWorldPosition(v2); let a = Math.atan2(v2.x - cam.x, v2.z - cam.z) - Math.atan2(v.x, v.z); a = Math.atan2(Math.sin(a), Math.cos(a)); // (+ = to the left)
    const mode = Math.abs(a) < (S.sign === 'wall' ? 0.72 : 0.5) ? 'wall' : a > 0 ? '<' : '>'; if (mode === S.sign && (mode === 'wall' || S.signT > 0)) return;
    S.sign = mode; S.signT = 0.7; // (follows a turning head)
    if (mode === 'wall') say(L.n ? tr('AGAIN! ALL THE WAY DOWN', '¡OTRA VEZ! ¡HASTA ABAJO!') : tr('PULL THE RED BRAKE', 'JALA EL FRENO ROJO'), new THREE.Vector3(0.93, 1.78, AT.z), -Math.PI / 2, 0.52);
    else { const t = tr('PULL THE RED BRAKE', 'JALA EL FRENO ROJO'); ahead(mode === '<' ? '< ' + t : t + ' >'); }
  }

  // ---------------------------------------------------------------- the event
  function to(stage) { S.stage = stage; S.t = 0; S.next = 0; }
  const every = (dt, key, s) => { S[key] = (S[key] || 0) - dt; if (S[key] > 0) return false; S[key] = s; return true; };
  const release = () => { if (!S || !S.ring) return; game.falling = null; ghost.of = null; smear.visible = false; for (const q of S.ring) { const y = game.travel - q.at; q.c.group.position.y = y; q.c.group.visible = Math.abs(y) < S0 * 1.3; } };
  function snap() {
    to('fall'); S.s0 = game.travel; S.d = 0; S.shown = -1; S.v = S.was; L.n = 0; L.goal = L.u = L.tick = 0;
    S.ring = [{ c: game.corridor, at: 0 }, ...game.shaft.map((q) => ({ c: q.c, at: q.at })), { c: game.nextCorridor, at: S0 * (game.drops || 1) }];
    ctx.events.rate = 0; sfx.snap(new THREE.Vector3(0, 2.8, 0.2)); audio.lightPop(); haptics.play('snap'); game.doorShake = 0.6; dust(26); doorSparks(18, 1); toss(0.9); S.screams = 1 + Math.floor(S.rng() * 2); S.dark = 0.22; audio.setDread(0.5);
  }
  const cable = {
    when: 'ride', ok: (e, i) => i >= 3 && e.to > 1 && !e.dark,
    ready: () => riding(0.5) && game.doorT <= 0 && game.stateT < (game.rideT || 4.5) * 0.45 && !!game.corridor && !!game.nextCorridor && game.nextCorridor.floor > 1 && !game.bodies.some((b) => b.rising || (b.impostor && !b.out && b.floors >= 2)),
    begin(e) { S = { stage: 'warn', t: 0, seed: (e.seed ^ 0xcab1e) >>> 0, was: 0, next: 0, v: 0, d: 0 }; S.rng = makeRng(S.seed); S.rng(); enlist(); slam.x = slam.v = 0; S.last = game.travel; },
    targets() { if (!S || S.stage !== 'fall' || L.spring > 0) return []; const a = [{ id: 'lever', p: handle(), r: 0.18 }]; if (!vr()) a.push({ id: 'plate', p: wall.localToWorld(new THREE.Vector3(0, -0.02, 0.05)), r: 0.29 }); return a; },
    act(id, side, held) { if (!S || S.stage !== 'fall') return; if (held) grabbed(side); else { L.goal = Math.min(1.05, Math.max(L.goal, L.u) + TUNE.click); sfx.take(handle()); haptics.play('strain', side || 'both'); } },
    release(side) { if (L.held === side) letGo(); },
    /** PC: the mouse held down on it (main.js events.hold). */
    holds(ray) { return !!S && S.stage === 'fall' && ray.distanceToPoint(wall.localToWorld(v.set(0, -0.02, 0.05))) < 0.24; },
    update(dt) {
      if (game.state !== 'descending') return true;
      const ev = ctx.events; S.t += dt; const crossed = (at) => S.t >= at && S.t - dt < at;
      if (S.stage === 'warn') {
        // two strands: at each the cabin catches for a moment
        const hit = [0.12, 1.45], since = S.t - (S.t >= hit[1] ? hit[1] : hit[0]), rate = since < 0 ? 1 : since < 0.12 ? 1 - 0.95 * ease(since / 0.12) : 0.05 + 0.4 * ease((since - 0.12) / 0.7); ev.rate = rate;
        if (crossed(hit[0])) { sfx.ping(new THREE.Vector3(0.3, 2.9, 0.3), 0.7); }
        if (crossed(hit[0] + 0.1) || crossed(hit[1] + 0.1)) { const k = S.t > 1 ? 1 : 0.6; sfx.jerk(); sfx.dust(new THREE.Vector3(0, 2.4, 0)); dust(k > 0.8 ? 26 : 14); game.doorShake = 0.3 * k; haptics.play('jam'); slam.v += 3.5 * k; if (k > 0.8) sfx.groan(); }
        if (crossed(0.75) && S.rng() < 0.6) shout(tr('WHAT WAS THAT?', '¿QUÉ FUE ESO?'));
        if (crossed(hit[1])) sfx.ping(new THREE.Vector3(-0.35, 2.9, 0), 1);
        const b = since > 0.1 && since < 0.5 ? 0.35 + 0.65 * ease((since - 0.1) / 0.4) * (Math.sin(S.t * 47) > -0.3 ? 1 : 0.6) : 1; game.cabin(b);
        S.was = Math.max(0, (game.travel - S.last) / Math.max(dt, 1e-3)); S.last = game.travel;
        if (S.t > TUNE.warn) snap();
        return false;
      }
      ev.rate = 0;
      if (S.stage === 'fall') {
        const k = clamp(S.t / TUNE.limit, 0, 1), top = TUNE.speed[0] + (TUNE.speed[1] - TUNE.speed[0]) * k; S.slipT = Math.max(0, (S.slipT || 0) - dt);
        S.v = S.v > top ? S.v + (top - S.v) * Math.min(1, dt * 3) : Math.min(top, S.v + (S.slipT > 0 ? 2 : G) * dt); S.d += S.v * dt; const f = clamp(S.v / 15, 0, 1);
        if (S.d > S0 * 1.35 && !S.empty) { S.empty = true; game.clearVisitor(); game.dropRiding(); } // whatever was at the last stop stayed up there
        if (every(dt, 'windT', 0.28)) sfx.wind(f); if (every(dt, 'shriekT', 0.35 + S.rng() * 0.6)) sfx.shriek(new THREE.Vector3(S.rng() < 0.5 ? -1 : 1, 0.6 + S.rng() * 1.6, -1), f);
        if (every(dt, 'sparkT', 0.05)) doorSparks(1 + Math.floor(f * 3.2), 1); if (every(dt, 'rumbleT', 0.24)) haptics.play('fall', 'both', f); if (every(dt, 'tossT', 0.7)) toss(0.35);
        game.doorShake = Math.max(game.doorShake || 0, 0.12 + 0.1 * f);
        if (S.screams > 0 && S.t > 0.25 && every(dt, 'screamT', 1.3)) { S.screams--; const a = pickRider((q) => !q.cold); if (a) sfx.scream(headOf(a[0]), a[1].pitch * rnd(0.94, 1.08)); }
        if (crossed(3) && L.n === 0) shout(tr('THE BRAKE! PULL IT!', '¡EL FRENO! ¡JÁLALO!'), true);
        if (S.t > TUNE.limit - 3.4 && every(dt, 'beatT', 0.75)) audio.heartbeat(0.9);
        // the lamp: a dying stutter, never so dark that the lever is lost
        S.dark = Math.max(0, S.dark - dt); const st = Math.sin(clock * 13.7) + Math.sin(clock * 8.3 + 1.7) + Math.sin(clock * 21.1) * 0.6; game.cabin(S.dark > 0 ? 0.04 : clamp(0.62 + st * 0.16, 0.24, 0.95));
        if (links && links.P) for (let i = 1; i < links.P.length; i++) { const q = links.P[i]; q.y = Math.min(-0.035, q.y + 0.0046 * dt * 60 * (i / links.P.length + 0.4)); } // the hatch chain floats up
        guide(dt); if (S.stage !== 'fall') return false;
        const late = L.n > 0 && L.u > 0.45 ? TUNE.grace : 0;
        if (S.t > TUNE.limit + late) { to('crash'); hush(); S.v = 0; letGo(); if (ctx.crew) ctx.crew.hush(); game.veil(1); game.cabin(0); sfx.crash(); haptics.play('crash'); audio.setMoving(false); audio.setDread(0); }
      } else if (S.stage === 'brake') {
        const u = clamp(S.t / S.T, 0, 1), i = Math.min(79, Math.floor(u * 80)), w = u * 80 - i, was = S.d; S.d = S.d0 + (S.d1 - S.d0) * (S.curve[i] + (S.curve[i + 1] - S.curve[i]) * w); S.v = Math.max(0, (S.d - was) / Math.max(dt, 1e-3)); const k = clamp(S.v / S.v0, 0, 1);
        if (every(dt, 'grindT', 0.15)) { sfx.grind(new THREE.Vector3(S.rng() < 0.5 ? -0.8 : 0.8, 1, -1), k); haptics.play('grind', 'both', k); } if (every(dt, 'sparkT', 0.035)) doorSparks(1 + Math.round(k * 3), -1); if (every(dt, 'windT', 0.28)) sfx.wind(k * 0.6);
        const j = Math.floor(u * 4 + 0.75); if (j > S.jolt) { S.jolt = j; slam.v += 3.2 * (1 - u * 0.4); game.doorShake = 0.4; sfx.jerk(); dust(8); }
        const st = Math.sin(clock * 29) + Math.sin(clock * 17.3); game.cabin(clamp(0.7 + st * 0.14, 0.35, 1));
        if (u >= 1) { S.d = S.d1; S.v = 0; to('hush'); sfx.stop(); haptics.play('shutHard'); slam.v += 5; game.doorShake = 0.35; dust(34); audio.setMoving(false); audio.setDread(0.1); }
      } else if (S.stage === 'hush') {
        S.v = 0; game.cabin(S.t < 0.5 ? 0.3 + 0.5 * ease(S.t / 0.5) : S.t < 0.62 ? 0.35 : 0.85 + 0.15 * ease((S.t - 0.62) / 0.6)); if (S.lit != null) { S.lit -= dt / 0.9; game.veil(clamp(S.lit, 0, 1)); if (S.lit <= 0) S.lit = null; }
        if (crossed(0.75)) sfx.creak(new THREE.Vector3(0.5, 2.6, 0)); if (crossed(1.0) || crossed(1.75)) { const a = pickRider((q) => !q.cold); if (a) people.whimper(headOf(a[0]), a[1].pitch); } if (crossed(1.5)) dust(8);
        if (crossed(0.35)) S.shown = -1; // the display finds itself again
        if (S.t > TUNE.hush) { to('go'); release(); S.ring = null; sfx.jerk(); audio.setMoving(true); haptics.play('liftStart'); return false; }
      } else if (S.stage === 'crash') {
        game.cabin(0); if (S.t < 2.5) return false;
        if (game.die({ name: tr('The cable', 'El cable'), hint: tr('You never reached the brake.', 'No llegaste al freno.'), title: tr('YOU HIT THE BOTTOM', 'TOCASTE FONDO'), why: tr('WHAT KILLED YOU', 'QUÉ TE MATÓ') })) return true;
        const turn = S.ring.length * S0; S.d = S.d1 = Math.round(S.d / turn) * turn; to('hush'); S.lit = 1; // dev mode, can't die: as if the brake had caught
      } else if (S.stage === 'go') { ev.rate = ease(S.t / 1.1); if (S.t > 1.1) { ev.rate = 1; return true; } return false; }
      shaft(); if (S.stage === 'hush' && S.t > 0.35) { if (S.shown === -1) { S.shown = 0; elev.setDisplay(game.floor - (game.passed || 0), '▼'); } } else if (S.stage !== 'crash') display();
      return false;
    },
    end() {
      if (S) { const done = S.stage === 'go'; if (S.ring) release(); if (!done) { before(); riders.clear(); clearBits(); slam.x = slam.v = 0; game.veil(0); if (game.state === 'descending') elev.setDisplay(game.floor - (game.passed || 0), '▼'); if (!['jumpscare', 'gameover'].includes(game.state)) game.cabin(1); } }
      S = null; game.falling = null; L.held = null; L.spring = 0; L.n = 0; hush();
    },
    // ---- besides the event itself
    before,
    reset(on) { if (S) cable.end(); before(); riders.clear(); clearBits(); L.u = L.goal = L.tick = L.n = L.spring = 0; L.held = null; poseLever(); plateM.emissiveIntensity = leverM.emissiveIntensity = 0; if (on) paint(); wall.visible = on; slam.x = slam.v = 0; },
    frame(dt) {
      if (!wall.visible && !S) return; clock += dt; moveLever(dt); if (live || swarm.visible || S) moveBits(dt);
      const want = S && ['fall', 'brake'].includes(S.stage) ? (L.held ? 0.55 : 0.5 + 0.5 * Math.sin(clock * 2 * Math.PI * 2.2)) : 0, g = plateM.emissiveIntensity + (want * 1.3 - plateM.emissiveIntensity) * Math.min(1, dt * 16); plateM.emissiveIntensity = g < 0.003 ? 0 : g; leverM.emissiveIntensity = plateM.emissiveIntensity * 0.3;
      for (let t = dt; t > 1e-5; t -= 1 / 90) { const e = Math.min(t, 1 / 90); slam.v += (-slam.x * 95 - slam.v * 11) * e; slam.x = clamp(slam.x + slam.v * e, -0.5, 1); }
      for (const [p, q] of riders) if (game.passengers.includes(p) && p.state !== 'leaving') pose(p, q, dt); if (!S && riders.size && Math.abs(slam.x) + Math.abs(slam.v) < 0.01 && ![...riders.values()].some((q) => q.saved)) riders.clear();
    },
    robot() { if (S && S.stage === 'fall' && (cable.bot = (cable.bot || 0) + 1) % 22 === 0) cable.act('lever', undefined, false); },
    // tests
    get state() { return S; }, lever: L, wall, handle, riders, TUNE, bits, swarm, smear,
  };
  return cable;
}
