// THE CRANK: the motor dies between floors and you wind the lift down by hand, at the back wall. Every turn is a little of the way: the storeys crawl past.
//   It lives IN the wall: a plate flush with it springs open, and the handle folds out. Nothing sticks into the cabin (the player likes the room there is).
//   It is loud, and something in the shaft comes to see what it is. First you hear it climb down (dust, nails on tin, the lamp stutters), then the lamp goes red and
//   long fingers feel their way out of the vent above the crank. Hold still until they are gone. Turning while they listen brings them to your hand.
// Phone / PC: a finger or the mouse goes round and round (main.js: events.finger, bend). VR: squeeze the handle and wind.
// Both ways round count. The ride's own clock is the crank: events.rate = how fast you turn.
import * as THREE from 'three';
import { mat, makeRng } from '../psx.js';
import { CABIN } from '../room.js';
import { tr, how } from '../platform.js';
import { audio } from '../audio.js';
import { sfx } from '../sfx_events.js';

export const CRANK = { turns: 13, max: 13, near: 0.8, grace: 0.45, stay: [2.4, 4.4], late: 95, visits: [[0.16, 0.3], [0.46, 0.62], [0.78, 0.9]] }; // turns to the next floor; rad/s at most; s of warning; s it listens; s in all; when it comes (part of the way)
const AT = [0, 1.26, CABIN.back - 0.026], R = 0.125, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function create(ctx) {
  const { game, hands, haptics, root, vr, say, ahead, hush, lerpRate, attack, riding, build } = ctx, v = new THREE.Vector3(), v2 = new THREE.Vector3(), pl = new THREE.Plane(), nrm = new THREE.Vector3();
  let S = null, clock = 0; const D = CABIN.back - AT[2];
  // ---------------------------------------------------------------- the machine on the back wall (local +z = into the cabin)
  const box = new THREE.Group(); box.name = 'crank'; box.position.set(...AT); box.rotation.y = Math.PI; root.add(box);
  const gear = (r, n, z) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return ['#8f8b72', 0.02, 0.016, 0.012, Math.cos(a) * r, Math.sin(a) * r, z, 0, a]; });
  const X = 0.185, Y = 0.205;
  box.add(build([['#14150f', X * 2, Y * 2, 0.003, 0, 0, -0.0235], ...[-1, 1].flatMap((q) => [['#4b5046', 0.03, Y * 2 + 0.06, D, q * (X + 0.015), 0, -D / 2], ['#4b5046', X * 2, 0.03, D, 0, q * (Y + 0.015), -D / 2], ['#23261f', 0.006, Y * 2, 0.02, q * (X - 0.003), 0, -0.012], ['#23261f', X * 2, 0.006, 0.02, 0, q * (Y - 0.003), -0.012]]), // the hole in the wall and its frame
    ...[[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => ['#8b8f82', 0.012, 0.012, 0.004, x * (X + 0.015), y * (Y + 0.015), 0.001]), ['#3c4038', 0.05, Y * 2 - 0.02, 0.008, -0.153, 0, -0.018], ['#0c0d09', 0.014, 0.27, 0.003, -0.15, -0.035, -0.013], ['#8c7a44', 0.028, 0.006, 0.005, -0.15, 0.105, -0.012], ['#8c7a44', 0.028, 0.006, 0.005, -0.15, -0.175, -0.012],
    ['#4a4e43', 0.4, 0.1, 0.012, 0, 0.4, -D + 0.006], ['#070705', 0.33, 0.046, 0.003, 0, 0.4, -D + 0.0125], ['#5d6157', 0.35, 0.007, 0.008, 0, 0.427, -D + 0.014], ['#2a2d26', 0.35, 0.006, 0.008, 0, 0.373, -D + 0.014], ...[[-0.185, 0.436], [0.185, 0.436], [-0.185, 0.364], [0.185, 0.364]].map(([x, y]) => ['#8b8f82', 0.01, 0.01, 0.004, x, y, -D + 0.013])])); // the vent, flat too
  // the plate over it, hinged on the left, with a pull ring and what is behind it scratched on
  const door = new THREE.Group(); door.position.set(-X, 0, 0.002); box.add(door); door.add(build([['#474c42', X * 2 - 0.006, Y * 2 - 0.006, 0.007, X, 0, 0.002], ['#565b50', X * 2 - 0.05, 0.008, 0.003, X, Y - 0.03, 0.007], ['#33372f', X * 2 - 0.05, 0.008, 0.003, X, -Y + 0.03, 0.007], ...[-0.13, 0.13].map((y) => ['#6d7166', 0.014, 0.07, 0.012, 0.004, y, 0.004]), ['#23261f', 0.034, 0.06, 0.003, X * 2 - 0.035, 0, 0.0065], ['#8b8f82', 0.01, 0.05, 0.008, X * 2 - 0.035, 0, 0.011],
    ...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2; return ['#a08a48', 0.036, 0.008, 0.002, X - 0.01 + Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0.0065, 0, a + Math.PI / 2]; }), ['#a08a48', 0.008, 0.08, 0.002, X - 0.01, 0.04, 0.007], ['#a08a48', 0.022, 0.022, 0.002, X - 0.01, 0.082, 0.007], ['#5c6156', X * 2 - 0.04, Y * 2 - 0.04, 0.003, X, 0, -0.003], ['#474c42', X * 2 - 0.09, 0.02, 0.006, X, 0.08, -0.005], ['#474c42', X * 2 - 0.09, 0.02, 0.006, X, -0.08, -0.005]]));
  let open = 0, pop = 0; // the plate: how far open, how fast
  const wheel = new THREE.Group(); wheel.position.set(0.035, -0.02, -0.019); box.add(wheel);
  wheel.add(build([...gear(0.118, 18, 0.004), ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return ['#7d7a64', 0.062, 0.014, 0.012, Math.cos(a) * 0.106, Math.sin(a) * 0.106, 0.004, 0, a + Math.PI / 2]; }), ...[0, 1, 2].map((i) => ['#6a6852', 0.2, 0.018, 0.01, 0, 0, 0.004, 0, i / 3 * Math.PI]), ['#7c7a66', 0.05, 0.05, 0.03, 0, 0, 0.012, 0, 0.6], ['#b0ac92', 0.024, R + 0.03, 0.014, 0, R / 2, 0.03], ['#6b6956', 0.034, 0.034, 0.02, 0, R, 0.032]]));
  const grip = build([['#6e4426', 0.036, 0.036, 0.075, 0, 0, 0.038], ['#8a5a34', 0.028, 0.042, 0.06, 0, 0, 0.038], ['#8a5a34', 0.042, 0.028, 0.06, 0, 0, 0.038], ['#b09a5a', 0.04, 0.04, 0.008, 0, 0, 0.078]]); grip.position.set(0, R, 0.04); wheel.add(grip);
  const cab = build([['#c89a24', 0.03, 0.022, 0.012, 0, 0, 0]], mat({ vertexColors: true, emissive: 0x6a4c10 })); cab.position.set(-0.15, 0.09, -0.008); box.add(cab);
  const lampM = new THREE.MeshBasicMaterial({ color: 0x1d1a10 }), lamp = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.03), lampM); lamp.position.set(-0.15, 0.155, -0.015); box.add(lamp, (() => { const c = build([['#23251e', 0.05, 0.006, 0.03, -0.15, 0.155, -0.0145], ['#23251e', 0.006, 0.05, 0.03, -0.15, 0.155, -0.0145]]); return c; })());
  // a glow on the machine itself, so that it can be found in the dark
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.4), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.position.z = -0.0205; box.add(halo);

  // ---------------------------------------------------------------- the hand in the vent: five fingers of four joints, longer than they should be
  const claw = new THREE.Group(); claw.position.set(0, 0.4, -D + 0.022); claw.visible = false; box.add(claw);
  const skin = mat({ color: 0x9a927c, emissive: 0x4a2418 }), dark = mat({ color: 0x2a241c }), segG = [0.0125, 0.0105, 0.0085, 0.007].map((r, i) => new THREE.CylinderGeometry(r * 0.82, r, 0.1 - i * 0.012, 5).translate(0, -(0.1 - i * 0.012) / 2, 0)), knuckle = new THREE.IcosahedronGeometry(0.0135, 0), nail = new THREE.ConeGeometry(0.0065, 0.04, 4).rotateX(Math.PI).translate(0, -0.085, 0.002);
  const fingers = [-0.115, -0.06, 0.0, 0.058, 0.118].map((x, i) => { const f = { x, j: [], len: [0.86, 1.05, 1.15, 1.08, 0.8][i], ph: i * 1.7 }; let p = claw; for (let k = 0; k < 4; k++) { const g = new THREE.Group(); if (k) g.position.y = -(0.1 - (k - 1) * 0.012); else g.position.set(x, 0.01, -0.01); g.add(new THREE.Mesh(segG[k], skin), new THREE.Mesh(knuckle, skin)); if (k === 3) g.add(new THREE.Mesh(nail, dark)); p.add(g); f.j.push(g); p = g; } return f; });
  function feel(ext, alert, t) { // ext: how far out; alert: 0 feeling about .. 1 at your hand
    claw.visible = ext > 0.01; if (!claw.visible) return; const a = smooth(0.3, 1, alert);
    for (const f of fingers) { const e = clamp(ext * 1.35 - Math.abs(f.x) * 1.6), tapping = Math.max(0, Math.sin(t * 5.2 + f.ph)) ** 6 * (1 - a), s = Math.sin(t * 1.1 + f.ph) * 0.5 + Math.sin(t * 0.63 + f.ph * 2) * 0.5; f.j[0].scale.setScalar(1).y = Math.max(0.01, e * f.len * (1 + a * 0.55)); f.j[0].rotation.set(-0.55 * (1 - e) - 0.42 - a * 0.25 - tapping * 0.12, 0, -f.x * (2.4 - a * 3.4) + s * 0.1); f.j[1].rotation.set(0.32 + s * 0.14 + tapping * 0.4 - a * 0.2, 0, 0); f.j[2].rotation.set(0.34 + tapping * 0.45 + a * 0.3, 0, 0); f.j[3].rotation.set(0.3 + tapping * 0.3 + a * 0.5, 0, 0); }
    claw.position.x = Math.sin(t * 0.8) * 0.02 * (1 - a); claw.rotation.x = a * -0.12;
  }

  const spot = (out = new THREE.Vector3()) => box.localToWorld(out.set(0.035, -0.02, 0.05)), hand = (out = new THREE.Vector3()) => grip.localToWorld(out.set(0, 0, 0.04)), vent = (out = new THREE.Vector3()) => box.localToWorld(out.set(0, 0.4, 0));
  /** The angle of a world point round the axle (local, from straight up, against the clock); null too near the middle. */
  function angle(p) { box.worldToLocal(v2.copy(p)); const x = v2.x - 0.035, y = v2.y + 0.02; return Math.hypot(x, y) < 0.03 ? null : Math.atan2(-x, y); }
  function onFace(ray, out) { nrm.set(0, 0, 1).transformDirection(box.matrixWorld); pl.setFromNormalAndCoplanarPoint(nrm, spot(v2)); return ray.intersectPlane(pl, out); }
  const snd = { // (a pawl on a cog; nails on tin, coming down)
    tick(p, k) { if (!audio.ready) return; const o = audio.at(p, 0.55 * k), t = audio.now; audio._noise(o, t, 0.022, { type: 'bandpass', f: 1500 + Math.random() * 500, q: 2.4, a: 0.001, vol: 1 }); audio._tone(o, t, 0.05, { type: 'square', f: 190, f2: 150, vol: 0.05, a: 0.001 }); },
    creak(p) { if (!audio.ready) return; const o = audio.at(p, 0.5), t = audio.now, f = 210 + Math.random() * 120; audio._tone(o, t, 0.3, { type: 'sawtooth', f, f2: f * 1.25, vol: 0.07, a: 0.08 }); },
    climb(y, k = 1) { if (!audio.ready) return; const p = new THREE.Vector3((Math.random() - 0.5) * 0.8, y, 1.3), o = audio.at(p, 1.5 * k), t = audio.now; audio._noise(o, t, 0.16, { type: 'bandpass', f: 2300, f2: 1300, q: 3, a: 0.02, vol: 0.9 }); audio._noise(o, t + 0.17, 0.05, { f: 260, a: 0.002, vol: 1 }); },
    breath(p) { if (!audio.ready) return; const o = audio.at(p, 1.2), t = audio.now; audio._noise(o, t, 1.1, { type: 'bandpass', f: 520, f2: 900, q: 1.6, a: 0.5, vol: 0.55 }); },
    plate(p, k = 1) { if (!audio.ready) return; const o = audio.at(p, 1.1 * k), t = audio.now; audio._noise(o, t, 0.07, { type: 'bandpass', f: 1900, q: 2, a: 0.001, vol: 1 }); audio._tone(o, t, 0.35, { type: 'triangle', f: 310, f2: 262, vol: 0.22, a: 0.001 }); audio._tone(o, t + 0.2, 0.2, { type: 'sawtooth', f: 260, f2: 420, vol: 0.05, a: 0.05 }); },
    cough() { if (!audio.ready) return; const o = audio._plain(0.8), t = audio.now; for (const [d, f] of [[0, 40], [0.22, 46], [0.5, 60]]) audio._tone(o, t + d, 0.2, { type: 'sawtooth', f, f2: f * 0.8, vol: 0.16, a: 0.02 }); },
  };
  // ---------------------------------------------------------------- the visits
  function next() { const r = CRANK.visits[S.n]; S.due = r ? r[0] + S.rng() * (r[1] - r[0]) : 9; }
  function visit(dt) { // stage: null, 'near' (you can hear it), 'here' (it listens), 'off'
    S.vt += dt; const moving = Math.abs(S.w) > 0.7;
    if (!S.v) { S.quiet = moving ? 0 : S.quiet + dt; S.loud = clamp(S.loud + (Math.abs(S.w) > 10.5 ? dt * 0.3 : -dt * 0.2)); if (S.p >= S.due || S.loud >= 1 || S.quiet > 12) { S.v = 'near'; S.vt = 0; S.steps = 0; S.loud = 0; if (S.p >= S.due) { S.n++; next(); } haptics.play('touch', 'both'); } return; }
    if (S.v === 'near') { const at = [0, 0.26, 0.48, 0.68]; if (S.steps < at.length && S.vt > at[S.steps]) { snd.climb(4 - S.steps * 0.55, 0.7 + S.steps * 0.25); game.doorShake = Math.max(game.doorShake || 0, 0.06 + S.steps * 0.03); S.steps++; } if (S.vt > CRANK.near) { S.v = 'here'; S.vt = 0; S.alert = 0; S.stay = CRANK.stay[0] + S.rng() * (CRANK.stay[1] - CRANK.stay[0]); snd.breath(vent(v)); game.fearPulse = 0.5; if (!S.told2) { S.told2 = true; ctx.events.tipping; say(tr("DON'T TURN IT!", '¡NO LE MUEVAS!'), box.localToWorld(v.set(0, -0.3, 0.12)), Math.PI, 0.5); } } return; }
    if (S.v === 'here') {
      S.ext = Math.min(1, S.ext + dt * 2.6); if (S.vt > CRANK.grace && moving) { const was = S.alert; S.alert += dt * (0.35 + Math.min(1.1, Math.abs(S.w) / 7)); if (was < 0.35 && S.alert >= 0.35) { sfx.crunch(vent(v)); game.doorShake = 0.3; haptics.play('jam'); audio.heartbeat(0.8); } } else S.alert = Math.max(0, S.alert - dt * 0.35);
      if (S.alert >= 1) { S.stage = 'late'; attack('The one with the fingers', 'It heard the crank. When the lamp goes red, let it be until the fingers are gone.', box.localToWorld(new THREE.Vector3(0, 0.3, 0.1))); return true; }
      if (S.vt > S.stay && S.alert < 0.5) { S.v = 'off'; S.vt = 0; hush(); snd.climb(2.6, 0.9); audio.later(() => snd.climb(3.3, 0.6), 260); audio.later(() => snd.climb(4.2, 0.4), 520); }
      return;
    }
    S.ext = Math.max(0, S.ext - dt * 3.4); S.alert = Math.max(0, S.alert - dt); if (S.vt > 0.7) S.v = null;
  }

  function pose() { door.rotation.y = -2.72 * open; const k = smooth(0.45, 0.95, open); wheel.scale.z = 0.12 + 0.88 * k; halo.visible = open > 0.1; }
  pose();
  const K = {
    when: 'ride', ok: (e, i) => i >= 1, ready: () => riding(0.9),
    get stage() { return S && S.stage; }, get state() { return S; },
    begin(e) {
      box.visible = true; const T = game.rideT || 4.5; S = { stage: 'dead', t: 0, a: 0, w: 0, p: 0, s0: game.stateT, span: Math.max(1, T * 0.86 - game.stateT), held: null, to: null, near: false, turned: 0, tick: 0, n: 0, due: 9, v: null, vt: 0, ext: 0, alert: 0, stay: 3, loud: 0, quiet: 0, told: 0, told2: false, told3: 0, back: 0, rng: makeRng((e.seed ^ 0xc4a7) >>> 0) }; for (let i = 0; i < 5; i++) S.rng(); next();
      open = Math.max(open, 0.001); pop = 0; sfx.stop(); snd.cough(); audio.setMoving(false); haptics.play('jam'); game.fearPulse = 0.35; game.doorShake = 0.3;
    },
    targets: () => (S && S.stage !== 'done' && S.t > 0.8 && !S.held ? [{ id: 'crank', p: hand(), r: 0.17 }] : []),
    act(id, side, held) { if (!S || S.stage === 'done') return; if (held && side) { S.held = side; S.stage = 'wind'; haptics.play('latch', side); } else if (!vr()) S.near = true; },
    release(side) { if (S && S.held === side) S.held = null; },
    down(ray) { if (!S || S.stage === 'done' || S.t < 0.8) return false; const p = onFace(ray, v); if (!p || p.distanceTo(spot(v2)) > (S.near ? 0.3 : 0.26)) { S.near = false; return false; } S.near = true; S.held = 'pc'; S.stage = 'wind'; S.to = angle(p); return true; },
    move(ray) { if (!S || S.held !== 'pc') return; const p = onFace(ray, v); if (p) { const a = angle(p); if (a != null) S.to = a; } },
    up() { if (S && S.held === 'pc') { S.held = null; S.to = null; } },
    get lean() { return S && S.near && S.stage !== 'done' ? { p: box.localToWorld(new THREE.Vector3(0, 0.14, 0.62)), look: box.localToWorld(new THREE.Vector3(0, 0.11, 0)) } : null; },
    leave() { if (S) { K.up(); S.near = false; } },
    update(dt) {
      if (game.state !== 'descending') return true; S.t += dt;
      if (S.stage === 'done') { S.back += dt; lerpRate(dt, S.back > 0.5 ? 1 : 0.25, 4); game.setPower(S.back < 0.12 ? 0.8 : S.back < 0.24 ? 0.2 : 1); if (S.back > 0.5 && S.back - dt <= 0.5) { audio.setMoving(true); sfx.go(); } return S.back > 0.9 && ctx.events.rate > 0.97; }
      const low = S.t < 0.5 ? (S.t < 0.1 ? 0.6 : S.t < 0.22 ? 1 : 0.35) : 0.3, red = S.v === 'here' || (S.v === 'near' && Math.sin(S.vt * 40) > 0.2); game.setPower(S.v === 'here' ? 0.12 : S.v === 'near' ? low * (Math.sin(S.vt * 33) > 0 ? 1 : 0.4) : low);
      // the handle after the hand
      let to = S.to; if (S.held && S.held !== 'pc') { const q = hands.palm(S.held, v); to = q ? angle(q) : null; if (q && q.distanceTo(hand(v2)) > 0.34) { S.held = null; to = null; } }
      let step = 0; if (S.held && to != null) step = clamp(wrap(to - S.a) * Math.min(1, dt * 26), -CRANK.max * dt, CRANK.max * dt); S.a = wrap(S.a + step); S.w += ((dt > 0 ? step / dt : 0) - S.w) * Math.min(1, dt * 14);
      const d = Math.abs(step); S.turned += d; S.p = clamp(S.p + d / (Math.PI * 2 * CRANK.turns)); ctx.events.rate = dt > 0 ? Math.max(0, (S.s0 + S.span * S.p - game.stateT) / dt) : 0;
      S.tick += d; if (S.tick > Math.PI / 5) { S.tick = 0; snd.tick(spot(v), 0.7 + Math.random() * 0.4); haptics.play('pick', S.held === 'pc' || !S.held ? 'both' : S.held); if (Math.random() < 0.12) snd.creak(spot(v)); }
      if (visit(dt)) return true; if (S.t > CRANK.late) { attack('The one with the fingers', 'You hung there too long. Wind the lift down yourself: the crank is behind you.', vent()); return true; }
      if (S.told === 0 && S.t > 0.9) { S.told = 1; ahead(tr('THE MOTOR! BEHIND YOU', '¡EL MOTOR! ATRÁS DE TI')); } else if (S.told === 1 && S.near && S.turned < 3 && S.t > 1.2) { S.told = 2; say(how('ROUND AND ROUND', 'ROUND AND ROUND', 'DALE VUELTAS'), box.localToWorld(v.set(0, -0.3, 0.12)), Math.PI, 0.5); } else if (S.told === 1 && S.t > 5) { S.told = 2; say(tr('WIND IT DOWN', 'DALE VUELTAS'), box.localToWorld(v.set(0, -0.3, 0.12)), Math.PI, 0.5); } else if (S.told === 2 && S.turned > 7) { S.told = 3; if (S.v !== 'here') hush(); }
      lampM.color.setHex(S.v === 'here' ? (S.alert > 0.35 && Math.sin(S.t * 40) > 0 ? 0xffb0a0 : 0xff2a14) : red ? 0xff2a14 : Math.sin(S.t * 6) > -0.4 ? 0xffa83a : 0x7a4c18); halo.material.color.setHex(red ? 0xff3a20 : 0xffa040); halo.material.opacity = S.turned < 1 ? 0.16 + 0.08 * Math.sin(S.t * 6) : red ? 0.12 : 0.07;
      if (S.p >= 1) { S.stage = 'done'; S.held = null; S.near = false; S.v = null; hush(); snd.cough(); haptics.play('shutHard'); }
      return false;
    },
    end() { if (!S) return; if (game.power < 1 && !game.outage) game.setPower(1); S = null; claw.visible = false; lampM.color.setHex(0x1d1a10); halo.material.opacity = 0; hush(); },
    reset(on) { S = null; box.visible = !!on; claw.visible = false; open = pop = 0; pose(); wheel.rotation.z = 0; cab.position.y = 0.09; lampM.color.setHex(0x1d1a10); halo.material.opacity = 0; },
    frame(dt) {
      if (box.visible) { const up = S && S.stage !== 'done' && S.t > 0.55, was = open; if (up && pop < 1 && was < 0.01) snd.plate(spot(v)); pop += ((up ? 1 : 0) - open) * dt * (up ? 60 : 26) - pop * dt * (up ? 7 : 9); open += pop * dt; if (open < 0) { if (was > 0.02) snd.plate(spot(v), 0.6); open = 0; pop = 0; } pose(); }
      if (!S) return; clock += dt; wheel.rotation.z = S.a; grip.rotation.z = -S.a; cab.position.y = 0.09 - 0.25 * S.p; feel(S.ext, S.alert, clock); if (S.stage === 'done' && S.ext > 0) S.ext = Math.max(0, S.ext - dt * 4); },
    /** Tests: winds, and stops while somebody listens. */
    robot() { if (!S || S.stage === 'done' || S.t < 1) return; if (S.v && !(S.v === 'near' && S.vt < 0.3)) { K.up(); return; } S.held = 'pc'; S.stage = 'wind'; S.to = wrap(S.a - 0.5); },
    hand, spot, box,
  };
  return K;
}
