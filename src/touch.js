// Touching people with your hands: a slow hand pushes, a fast one hits (slapstick: no blood, nobody dies of it).
// Works on the passengers and on a visitor standing at the open door. The game calls
//   before(dt)  first thing in its update: takes last frame's pose overlay off again
//   after(dt)   once everybody has been posed: reads the hands, moves people, puts the overlay back on
//   holds(p) / faceYaw(p)   from updatePassengers: this one is being pushed about / wants to face you
//   shove(ray) / punch(ray) the flat-screen versions (right click / Q)
//
// WHO GIVES THEMSELVES AWAY. Impostors hardly move, make no sound and turn only their head, slowly. About one person in
// four is stoic and at first reacts nearly the same, so a single poke proves nothing. Testing costs something:
// an impostor you keep hitting drops its act a floor sooner; a person you hit cowers behind their arms, which hides
// their tells; a monster at the door you touch comes in early (after a warning you can still answer with CLOSE).
// Vibration and the thud never depend on who it is (haptics.js: never leak the answer).
import { GROW } from './room.js';
import * as THREE from 'three';
import { makeRng } from './psx.js';
import { audio } from './audio.js';
import { sfx } from './sfx_touch.js';

export const TOUCH = {
  hitSpeed: 1.8,   // m/s relative to your own body: faster = a hit
  hardSpeed: 5.2,  // this fast = full strength
  handR: 0.042, headR: 0.12, halfW: 0.205, halfD: 0.125,
  pushMax: 1.1,    // m/s somebody is pushed at most
  back: 0.38,      // m a visitor can be shoved back from the door, in all
  comboT: 4,       // s: hits this close together add up
  warn: 0.8, enter: 2.4, // s after touching a monster: the light dips / it comes in
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const SIDES = ['left', 'right'], BOX_MID = new THREE.Vector3(0.08, 0.2, 0); // middle of the supply box, in its own space

/** opts: { game, hands, gear, player, camera, haptics, closeHit, spots, doorZ, stopZ, inVR() } */
export function createTouch({ game, hands, gear, player, camera, haptics, closeHit, spots, stopZ, inVR }) {
  const states = new Map(); // instance -> state
  const cam = new THREE.Vector3(), btn = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), head = new THREE.Vector3(), hips = new THREE.Vector3(), neck = new THREE.Vector3();
  const track = {}; for (const s of SIDES) track[s] = { pts: [], n: 0, vel: new THREE.Vector3(), speed: 0, hist: [], cool: 0 };
  let T = 0, seed = 1, jab = null;

  // ---------------------------------------------------------------- who can be touched
  /** Everybody within reach of a hand this frame. */
  function people() {
    const out = [];
    for (const p of game.passengers) if (!p.unmasked && p.z > -1.3 && !(game.busyHelping && game.busyHelping(p))) out.push({ p, inst: p.inst, human: !p.impostor, monster: false });
    const v = game.visitor;
    if (v && !v.entered && (v.phase === 'wait' || v.phase === 'enter') && game.doorT > 0.9 && ['open', 'opening'].includes(game.state)) {
      out.push({ v, inst: v.inst, human: v.def.kind === 'human' && !v.impostor, monster: v.def.kind === 'monster' });
    }
    return out;
  }
  function stateOf(P) {
    let st = states.get(P.inst);
    if (!st) {
      const r = makeRng((game.seed ^ (seed++ * 7919)) >>> 0); for (let i = 0; i < 4; i++) r();
      const hgt = P.inst.h ? P.inst.h.height / 1.72 : 1;
      st = {
        rng: r, stoic: P.human && r() < 0.26, pitch: clamp(1 + (1.02 - hgt) * 5, 0.9, 1.75) * r.range(0.93, 1.07),
        vx: 0, vz: 0, idle: 9, away: false, gone: 0, // movement; gone: metres shoved back from the door
        lx: 0, lz: 0, lvx: 0, lvz: 0,                // lean of the body (world x / z), a spring
        hx: 0, hy: 0, hz: 0, hvx: 0, hvy: 0, hvz: 0, // head snap (local), a spring
        look: 0, lookIn: 0, lookK: 0, yaw: 0, face: 0, guard: 0, guardK: 0, cower: 0, cowerK: 0, flail: 0, flailK: 0, step: 0, stepK: 0,
        hits: [], tested: 0, heyT: -9, patT: -9, whimT: 0, disturb: null, contact: {}, saved: null,
      };
      states.set(P.inst, st);
    }
    return st;
  }
  const voiceAt = (P) => { const o = P.inst.object; o.getWorldPosition(q); return { x: q.x, y: 1.5, z: q.z }; };

  // ---------------------------------------------------------------- reactions
  function lookAtYou(P, st, sec, delay) { if (st.look <= 0) st.lookIn = Math.max(st.lookIn, delay); st.look = Math.max(st.look, sec); }

  function felt(P, st, part) { // any light contact: a tap on the shoulder, a hand on the head, a push
    if (P.monster) { disturb(P, st); return; }
    if (!P.human) { lookAtYou(P, st, 4.5, 0.7); return; }
    lookAtYou(P, st, st.stoic ? 1.8 : 2.8, st.stoic ? 0.6 : 0.18);
    if (!st.stoic || part === 'head') st.face = Math.max(st.face, st.stoic ? 0 : 1.6);
  }
  function complain(P, st, chance) { // pushed around for real
    if (!P.human || T - st.heyT < 5) return;
    st.heyT = T; if (!st.stoic && st.rng() < chance) sfx.hey(voiceAt(P), st.pitch);
  }

  /** k 0..1 strength, dir: unit world vector (horizontal) the blow travels along. */
  function hit(P, st, k, dir, part, at) {
    sfx.thud(at, k);
    const yaw = P.inst.object.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = dir.x * c - dir.z * s, lz = dir.x * s + dir.z * c;
    st.hits = st.hits.filter((t) => T - t < TOUCH.comboT); st.hits.push(T);
    const n = st.hits.length, soft = !P.human ? 0.16 : st.stoic && n === 1 && k < 0.6 ? 0.4 : 1;
    const kick = (4.5 + 8 * k) * soft;
    if (part === 'head') { st.hvx += lz * kick; st.hvz -= lx * kick; st.hvy += lx * kick * 0.9; } else { st.hvx += lz * kick * 0.4; st.hvz -= lx * kick * 0.4; }
    st.lvx += dir.x * kick * (part === 'head' ? 0.16 : 0.3); st.lvz += dir.z * kick * (part === 'head' ? 0.16 : 0.3);
    const v = (0.25 + 0.75 * k) * soft; st.vx += dir.x * v; st.vz += dir.z * v; st.idle = 0;
    if (P.monster) { disturb(P, st); return; }
    if (!P.human) {
      lookAtYou(P, st, 7, 0.9);
      if (++st.tested >= 3 && P.p && P.p.floors >= 1 && P.p.floors < 4 && !P.p.provoked) { P.p.provoked = true; P.p.floors++; } // it stops bothering to hide, a floor sooner
      return;
    }
    if (P.v) P.v.flinchT = Math.min(4, (P.v.flinchT || 0) + 1.3); // thinks twice before stepping in
    lookAtYou(P, st, 5 + 2 * k, 0.1); st.face = Math.max(st.face, 3.5);
    if (st.stoic && n === 1 && k < 0.6) return; // takes it without a word
    const m = voiceAt(P);
    if (n >= 3 || k > 0.85) { // sent stumbling
      st.vx += dir.x * 1.0; st.vz += dir.z * 1.0; st.flail = 0.9; st.lvx += dir.x * 2.2; st.lvz += dir.z * 2.2;
      sfx.yelp(m, st.pitch, 1); st.cower = Math.max(st.cower, 4.5); st.cowerIn = 0.8;
    } else if (n === 2) { sfx.yelp(m, st.pitch, k); st.cower = Math.max(st.cower, 3.2); st.cowerIn = 0.12; }
    else { (part === 'head' ? sfx.yelp : sfx.oof)(m, st.pitch, k); st.guard = Math.max(st.guard, 1.5 + k); }
    for (const o of people()) if (o.inst !== P.inst && o.p) { const os = stateOf(o); if (os.rng() < 0.75) lookAtYou(o, os, 1.6, 0.3 + os.rng() * 0.5); } // heads turn, everybody's alike
  }

  /** You put a hand on a monster at the door: it does not mind. It looks, the light dips, then it comes in. */
  function disturb(P, st) {
    if (st.disturb != null) return;
    st.disturb = 0; P.v.flinchT = 1e9; lookAtYou(P, st, 9, 0.5);
  }
  function updateDisturb(P, st, dt) {
    if (st.disturb == null || !P.v) return;
    const t0 = st.disturb; st.disturb += dt;
    if (t0 < TOUCH.warn && st.disturb >= TOUCH.warn) { sfx.wrong(voiceAt(P)); if (game.flicker) game.flicker(0.45, 0.7); }
    if (st.disturb >= TOUCH.enter && P.v.phase === 'wait' && game.state === 'open') game.callPhase(P.v, 'enter');
  }

  // ---------------------------------------------------------------- hands
  function readHands(dt) {
    for (let i = 0; i < 2; i++) {
      const side = SIDES[i], tr = track[side], palm = hands.palm(side, a);
      tr.cool = Math.max(0, tr.cool - dt);
      if (!palm || !inVR()) { tr.n = 0; tr.hist.length = 0; continue; }
      const now = [palm.clone(), hands.knuckles(side, new THREE.Vector3())];
      const obj = hands.heldObject(side); if (obj) now.push(obj.localToWorld(new THREE.Vector3(0, 0.03, side === 'right' ? -0.12 : -0.06))); // the pistol sticks out in front
      // measured in the player's own frame: walking or turning with the stick is not a punch
      player.updateWorldMatrix(true, false);
      const local = now.map((p) => player.worldToLocal(p.clone()));
      if (tr.n && tr.pts[1].distanceTo(local[1]) > Math.max(0.12, 15 * dt)) { tr.n = 0; tr.hist.length = 0; } // the headset lost and found it again: not a punch
      tr.hist.push({ p: local[1].clone(), dt }); if (tr.hist.length > 4) tr.hist.shift();
      tr.vel.set(0, 0, 0); tr.speed = 0;
      if (tr.hist.length > 1) {
        let t = 0; for (let j = 1; j < tr.hist.length; j++) t += tr.hist[j].dt;
        tr.vel.subVectors(tr.hist[tr.hist.length - 1].p, tr.hist[0].p).multiplyScalar(1 / Math.max(1e-3, t)).applyQuaternion(player.quaternion);
        tr.speed = tr.vel.length();
      }
      tr.from = now.map((p, j) => (tr.pts[j] && tr.n ? player.localToWorld(tr.pts[j].clone()) : p));
      tr.to = now; tr.pts = local; tr.n = now.length;
      const slot = hands.slots.findIndex((s) => s.source && s.source.handedness === side);
      // a hand with a job never pushes or hits: hauling a body, on its way to CLOSE, at the supply box, loading the revolver
      const atBox = !!gear.near(now[0]) || gear.root.worldToLocal(a.copy(now[0])).distanceTo(BOX_MID) < 0.27;
      const job = game.grabs.has('c' + slot) || now[1].distanceTo(btn) < 0.17 || atBox || gear.loading() || (side === 'left' && gear.holdingRound) || !!(game.stealApi && game.stealApi.busy(side));
      tr.box = atBox && gear.lidOpen; tr.offT = job ? 0.35 : Math.max(0, (tr.offT || 0) - dt); tr.off = tr.offT > 0; // (and for a moment after)
    }
  }

  /** Is a point (with the hand's radius) in this person? -> { part, depth, nx, nz } (n: from the hand into the body) or null. */
  function inside(P, p) {
    const o = P.inst.object, r = TOUCH.handR;
    if (P.hasHead) {
      q.subVectors(head, p); const d = q.length(), R = TOUCH.headR + r;
      if (d < R) { const h = Math.hypot(q.x, q.z) || 1e-4; return { part: 'head', depth: R - d, nx: q.x / h, nz: q.z / h }; }
    }
    if (p.y < P.y0 - 0.06 - r || p.y > P.y1 + r * 0.5) return null;
    const u = clamp((p.y - P.y0) / Math.max(0.1, P.y1 - P.y0), 0, 1), cx = P.x0 + (P.x1 - P.x0) * u, cz = P.z0 + (P.z1 - P.z0) * u;
    const dx = p.x - cx, dz = p.z - cz, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y);
    const lx = dx * c - dz * s, lz = dx * s + dz * c, A = TOUCH.halfW + r, B = TOUCH.halfD + r, e = Math.hypot(lx / A, lz / B);
    if (e >= 1) return null;
    const d = Math.hypot(dx, dz), rim = e > 1e-3 ? d / e : B;
    return { part: 'body', depth: rim - d, nx: d > 1e-3 ? -dx / d : 0, nz: d > 1e-3 ? -dz / d : 0 };
  }
  function measure(P) { // where the body is right now (only for people near a hand)
    const o = P.inst.object, h = P.inst.h; o.updateWorldMatrix(true, true);
    P.hasHead = !!(h && h.head && h.neck && h.hips);
    if (P.hasHead) { h.head.localToWorld(head.set(0, 0.12, 0)); h.hips.getWorldPosition(hips); h.neck.getWorldPosition(neck); } else { o.getWorldPosition(hips); neck.copy(hips); hips.y += 0.7; neck.y += 1.5; }
    P.x0 = hips.x; P.z0 = hips.z; P.y0 = hips.y; P.x1 = neck.x; P.z1 = neck.z; P.y1 = neck.y;
  }

  function touchWith(P, st, side, tr, dt, want) {
    const on = st.contact[side] || (st.contact[side] = { t: 0, out: 9, armed: true });
    let best = null, at = null;
    for (let j = 0; j < tr.n; j++) { // swept, so a fast fist cannot skip through
      const f = tr.from[j], t = tr.to[j], n = clamp(Math.ceil(f.distanceTo(t) / 0.03), 1, 8);
      for (let i = 1; i <= n; i++) { b.lerpVectors(f, t, i / n); const c = inside(P, b); if (c && (!best || c.depth > best.depth || (c.part === 'head' && best.part !== 'head'))) { best = c; at = b.clone(); if (tr.speed > TOUCH.hitSpeed) break; } }
      if (best && tr.speed > TOUCH.hitSpeed) break;
    }
    if (!best) { on.out += dt; on.t = 0; if (on.out > 0.12) on.armed = true; return; }
    if (best.nx === 0 && best.nz === 0) { best.nx = P.x0 - cam.x; best.nz = P.z0 - cam.z; const l = Math.hypot(best.nx, best.nz) || 1; best.nx /= l; best.nz /= l; }
    const vh = Math.hypot(tr.vel.x, tr.vel.z), toward = (tr.vel.x * best.nx + tr.vel.z * best.nz) / (tr.speed || 1);
    const first = on.out > 0.12; on.out = 0; on.t += dt; st.idle = 0;
    if (tr.speed > TOUCH.hitSpeed && on.armed && tr.cool <= 0 && (toward > 0.3 || (best.part === 'head' && tr.vel.y < -1.2))) {
      const k = clamp((tr.speed - TOUCH.hitSpeed) / (TOUCH.hardSpeed - TOUCH.hitSpeed), 0, 1);
      on.armed = false; tr.cool = 0.22;
      const dir = vh > 0.5 ? { x: tr.vel.x / vh, z: tr.vel.z / vh } : { x: best.nx, z: best.nz };
      haptics.play('hit', side, k);
      hit(P, st, k, dir, best.part, at); return;
    }
    if (first && T - st.patT > 0.35) { st.patT = T; haptics.play('touch', side); sfx.pat(at); felt(P, st, best.part); }
    if (on.t > 0.5 && vh > 0.12) complain(P, st, 0.8);
    want.x += best.nx * best.depth; want.z += best.nz * best.depth;
  }

  // ---------------------------------------------------------------- movement
  function move(P, st, want, dt) {
    const give = P.monster ? 0.08 : !P.human ? 0.14 : st.stoic ? 0.6 : 1;
    const depth = Math.hypot(want.x, want.z);
    if (depth > 0.004) { // pushed: up to the hand's own pace, never a jump
      const sp = Math.min(TOUCH.pushMax, depth / 0.07) * give, ax = (want.x / depth) * sp - st.vx, az = (want.z / depth) * sp - st.vz, l = Math.hypot(ax, az), m = 9 * dt, f = l > m ? m / l : 1;
      st.vx += ax * f; st.vz += az * f;
    } else { const f = Math.exp(-dt * (st.flail > 0 ? 3 : 6)); st.vx *= f; st.vz *= f; }
    let sp = Math.hypot(st.vx, st.vz); if (sp > 2) { st.vx *= 2 / sp; st.vz *= 2 / sp; sp = 2; }
    if (sp < 0.015) { st.vx = st.vz = 0; }
    let x, z; const own = P.inst.ownsTransform, X = P.p || P.v;
    if (own || (P.p && P.p.state === 'leaving')) { st.vx = st.vz = 0; return; } // someone getting off is never blocked
    x = X.x + st.vx * dt; z = X.z + st.vz * dt;
    if (P.p) {
      // keep off the walls, the player and each other (people being shoved do not pass through anybody)
      x = clamp(x, Math.min(-0.8 - GROW, X.x), Math.max(0.8 + GROW, X.x)); z = clamp(z, Math.min(-0.82, X.z), Math.max(0.84 + GROW, X.z));
      const keep = (ox, oz, r) => { const d0 = Math.hypot(X.x - ox, X.z - oz), dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz) || 1e-4, lim = Math.min(r, d0); if (d < lim) { x = ox + (dx / d) * lim; z = oz + (dz / d) * lim; } };
      for (const o of game.passengers) if (o !== P.p && !(o.state === 'leaving' && o.z < -1.2)) keep(o.x, o.z, 0.47);
      keep(cam.x, cam.z, 0.39);
      const [hx, hz] = spots[P.p.spot] || [X.x, X.z];
      if (sp > 0.02 && Math.hypot(x - hx, z - hz) > 0.03 && P.p.state === 'standing') st.away = true;
      if (st.away && st.idle > 1.1 && st.cower <= 0 && st.flail <= 0 && P.p.state === 'standing') { // and back to their place, one step at a time
        const dx = hx - x, dz = hz - z, d = Math.hypot(dx, dz);
        st.ret = (st.ret || 0) + (Math.min(0.42, d * 3) - (st.ret || 0)) * Math.min(1, dt * 5);
        const s = Math.min(st.ret * dt, d); if (d > 1e-4) { const nx = x + (dx / d) * s, nz = z + (dz / d) * s; if (Math.hypot(nx - cam.x, nz - cam.z) > 0.4 || Math.hypot(nx - cam.x, nz - cam.z) > Math.hypot(x - cam.x, z - cam.z)) { x = nx; z = nz; sp = Math.max(sp, st.ret); } }
        if (d < 0.03) { st.away = false; st.ret = 0; }
      } else st.ret = 0;
      if (P.p.state !== 'standing') st.away = false;
    } else {
      const v = P.v, wait = v.phase === 'wait';
      if (st.home == null) st.home = v.x;
      const lost = Math.max(0, v.z - z);
      if (st.gone + lost > TOUCH.back) z = Math.max(z, v.z - Math.max(0, TOUCH.back - st.gone)); // it plants its feet
      st.gone += Math.max(0, v.z - z);
      x = clamp(x, Math.min(-0.3, v.x), Math.max(0.3, v.x)); if (!wait) x = clamp(x, Math.min(-0.2, v.x), Math.max(0.2, v.x));
      z = Math.min(z, wait ? Math.max(stopZ, v.z) : v.z); // never helped through the door
      if (st.idle > 0.9 && wait) { const dz = stopZ - z, dx = st.home - x, s = 0.4 * dt; z += clamp(dz, -s, s); x += clamp(dx, -s, s); if (Math.abs(dz) > 0.02) sp = Math.max(sp, 0.35); }
    }
    const px = X.x, pz = X.z; X.x = x; X.z = z;
    const o = P.inst.object; o.position.x += x - px; o.position.z += z - pz;
    // feet: a step for every ~25 cm of travel
    const d = Math.hypot(x - px, z - pz); st.mx = dt > 0 ? (x - px) / dt : 0; st.mz = dt > 0 ? (z - pz) / dt : 0;
    if (d / Math.max(dt, 1e-3) > 0.05) { const s0 = Math.floor(st.step / Math.PI); st.step += d * 12 + dt * 2; if (Math.floor(st.step / Math.PI) !== s0 && T - (st.stepT || -9) > 0.16) { st.stepT = T; audio.step(o.position, P.human ? 0.3 : 0.15); } }
  }

  // ---------------------------------------------------------------- the pose overlay
  const free = (arm) => arm && arm.shoulder && !(arm.grip || arm.gripArm || arm.gripPalm);
  function pose(P, st, dt) {
    const h = P.inst.h, o = P.inst.object;
    for (const k of ['look', 'lookIn', 'face', 'guard', 'flail', 'cowerIn']) st[k] = Math.max(0, (st[k] || 0) - dt);
    if (!st.cowerIn) st.cower = Math.max(0, st.cower - dt);
    const ease = (k, want, up, down) => { st[k] += (want - st[k]) * (1 - Math.exp(-dt * (want > st[k] ? up : down))); };
    ease('guardK', st.guard > 0 ? 1 : 0, 11, 3); ease('cowerK', st.cower > 0 && !st.cowerIn ? 1 : 0, 7, 2); ease('flailK', st.flail > 0 ? 1 : 0, 14, 5);
    ease('lookK', st.look > 0 && st.lookIn <= 0 ? 1 : 0, P.human ? 7 : 1.1, 2.2);
    ease('stepK', Math.min(1, Math.hypot(st.mx || 0, st.mz || 0) / 0.5), 12, 7); st.mx = st.mz = 0;
    // springs, in small fixed steps
    const lean = P.human ? 0.2 : 0.02, tx = clamp(st.vx * lean, -0.28, 0.28), tz = clamp(st.vz * lean, -0.28, 0.28);
    for (let t = dt; t > 1e-5; t -= 1 / 120) {
      const e = Math.min(t, 1 / 120);
      st.lvx += (-(st.lx - tx) * 95 - st.lvx * 13) * e; st.lvz += (-(st.lz - tz) * 95 - st.lvz * 13) * e; st.lx = clamp(st.lx + st.lvx * e, -0.5, 0.5); st.lz = clamp(st.lz + st.lvz * e, -0.5, 0.5);
      for (const k of ['x', 'y', 'z']) { const a_ = 'h' + k, v = 'hv' + k; st[v] += (-st[a_] * 110 - st[v] * 12) * e; st[a_] = clamp(st[a_] + st[v] * e, -0.7, 0.7); }
    }
    if (st.cowerK > 0.5 && P.human) { st.whimT -= dt; if (st.whimT <= 0) { st.whimT = 1.1 + st.rng() * 0.9; sfx.whimper(voiceAt(P), st.pitch); } }
    if (!h || !h.head || !h.torso) return;
    const busy = st.guardK + st.cowerK + st.flailK + st.lookK + st.stepK + Math.abs(st.lx) + Math.abs(st.lz) + Math.abs(st.hx) + Math.abs(st.hy) + Math.abs(st.hz);
    if (busy < 0.004) return;
    const js = [h.head, h.torso], legs = h.legL && h.legR && P.inst.gait !== 'custom', arms = [h.armL, h.armR].filter(free);
    if (legs) js.push(h.legL.hip, h.legR.hip, h.legL.knee, h.legR.knee, h.legL.foot, h.legR.foot);
    for (const m of arms) js.push(m.shoulder, m.elbow);
    st.saved = js.map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); st.hipsY = h.hips ? h.hips.position.y : null;
    const yaw = o.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), loc = (x, z) => [x * c - z * s, x * s + z * c];
    const [lx, lz] = loc(st.lx, st.lz), cw = st.cowerK, tr = Math.sin(T * 43) * 0.02 * cw;
    h.torso.rotation.x += lz + Math.max(0, 0.42 - h.torso.rotation.x) * cw; // (somebody already bent over does not fold in half)
    h.torso.rotation.z += -lx + tr;
    // the head: eyes on you, plus the snap of a blow (which wins for a moment)
    if (st.lookK > 0.01) {
      o.getWorldPosition(q); const rel = angDiff(yaw, Math.atan2(cam.x - q.x, cam.z - q.z)), dist = Math.hypot(cam.x - q.x, cam.z - q.z);
      const goal = clamp(rel, -1.15, 1.15); st.yaw += (goal - st.yaw) * Math.min(1, dt * 9);
      h.head.rotation.y += (st.yaw - h.head.rotation.y) * st.lookK * (1 - cw * 0.6);
      h.head.rotation.x += (clamp(-Math.atan2(cam.y - 1.62, Math.max(0.4, dist)), -0.3, 0.3) - h.head.rotation.x) * st.lookK * 0.7;
      if (P.human && !st.stoic) h.head.rotation.x += 0.09 * st.lookK * (st.hits.length ? 1 : 0); // a glare from under the brows
    } else st.yaw = h.head.rotation.y;
    h.head.rotation.x += st.hx + 0.35 * cw; h.head.rotation.y += st.hy; h.head.rotation.z += st.hz + tr;
    const mix = (j, ax, v, k) => { j.rotation[ax] += (v - j.rotation[ax]) * k; };
    for (const m of arms) {
      const sd = m === h.armR ? 1 : -1;
      const kk = Math.max(st.guardK, cw, st.flailK); if (kk > 0.01) { mix(m.shoulder, 'y', 0, kk); mix(m.elbow, 'y', 0, kk); } // (arms that were folded or holding a side come free)
      if (st.guardK > 0.01) { const k = st.guardK * (1 - cw); mix(m.shoulder, 'x', -1.12, k); mix(m.shoulder, 'z', -sd * 0.1, k); mix(m.elbow, 'x', -1.45, k); mix(m.elbow, 'z', -sd * 0.42, k); } // palms up in front of the chin
      if (cw > 0.01) { mix(m.shoulder, 'x', -2.0, cw); mix(m.shoulder, 'z', -sd * 0.2, cw); mix(m.elbow, 'x', -1.85, cw); mix(m.elbow, 'z', -sd * 0.6, cw); m.elbow.rotation.x += tr * 2; }
      if (st.flailK > 0.01) { const k = st.flailK, w = Math.sin(T * 15 + sd * 1.3); mix(m.shoulder, 'x', -0.9 + w * 1.0, k); mix(m.shoulder, 'z', sd * (0.9 + 0.3 * w), k); mix(m.elbow, 'x', -0.6 - 0.3 * w, k); }
    }
    if (legs) {
      const [mx, mz] = loc(st.vx + (st.ret ? 0.001 : 0), st.vz), ml = Math.hypot(mx, mz) || 1, w = Math.sin(st.step), k = st.stepK * 0.34, crouch = 0.5 * cw;
      for (const [L, f] of [[h.legL, 1], [h.legR, -1]]) {
        const lift = Math.max(0, f * Math.cos(st.step)) * st.stepK;
        L.hip.rotation.x += -crouch - lift * 0.35 - f * w * k * (mz / ml); L.hip.rotation.z += f * w * k * (mx / ml) * 0.7;
        L.knee.rotation.x += crouch * 2 + lift * 0.75; L.foot.rotation.x += -crouch - lift * 0.3;
      }
      if (h.hips) h.hips.position.y -= 0.9 * (1 - Math.cos(crouch)) + 0.02 * st.stepK;
    }
  }
  function unpose(inst, st) {
    if (!st.saved) return;
    for (const [j, x, y, z] of st.saved) j.rotation.set(x, y, z);
    if (st.hipsY != null) inst.h.hips.position.y = st.hipsY;
    st.saved = null;
  }

  // ---------------------------------------------------------------- flat screen: a hand jabs out from the left
  function rayPerson(ray, reach = 1.35) {
    let best = null; const horiz = Math.hypot(ray.direction.x, ray.direction.z); if (horiz < 0.2) return null;
    for (const P of people()) {
      P.inst.object.getWorldPosition(a); const dx = a.x - ray.origin.x, dz = a.z - ray.origin.z;
      const t = (dx * ray.direction.x + dz * ray.direction.z) / (horiz * horiz), y = ray.origin.y + ray.direction.y * t;
      if (t < 0.1 || t * horiz > reach || y < 0.55 || y > 1.95) continue;
      if (Math.hypot(dx - ray.direction.x * t, dz - ray.direction.z * t) > 0.25 || (best && best.t < t)) continue;
      best = { P, t, y, x: ray.direction.x / horiz, z: ray.direction.z / horiz };
    }
    return best;
  }
  function flatHand(fist) {
    if (!jab) { const m = hands._build('left'); jab = { m, g: new THREE.Group(), t: 9 }; jab.g.add(m.root); }
    jab.m.drive(jab.m.want({ squeeze: fist ? 1 : 0, touch: true, reach: fist ? 0 : 1 }), 0); jab.t = 0; camera.add(jab.g); updateJab(0);
  }
  function updateJab(dt) {
    if (!jab || !jab.g.parent) return;
    jab.t += dt; const u = jab.t / 0.34; if (u >= 1) { jab.g.removeFromParent(); return; }
    const k = Math.sin(Math.min(1, u * 1.15) * Math.PI); jab.g.position.set(-0.17 + 0.1 * k, -0.2 + 0.1 * k, -0.16 - 0.34 * k); jab.g.rotation.set(0.1, -0.25, 0);
  }
  function flatTouch(ray, fist) {
    if (game.paused || ['intro', 'gameover', 'jumpscare'].includes(game.state)) return null;
    camera.getWorldPosition(cam);
    const f = rayPerson(ray); if (!f) return null;
    if (jab && jab.g.parent && jab.t < 0.25) return null;
    flatHand(fist);
    const st = stateOf(f.P), at = { x: ray.origin.x + ray.direction.x * f.t, y: f.y, z: ray.origin.z + ray.direction.z * f.t };
    if (fist) hit(f.P, st, 0.5, f, f.y > 1.45 ? 'head' : 'body', at);
    else { // one good shove
      sfx.pat(at); felt(f.P, st, 'body'); complain(f.P, st, 0.6);
      const k = f.P.monster ? 0.06 : !f.P.human ? 0.12 : st.stoic ? 0.7 : 1.25; st.vx += f.x * k; st.vz += f.z * k; st.lvx += f.x * k * 1.2; st.lvz += f.z * k * 1.2; st.idle = 0;
    }
    return f.P.inst;
  }

  return {
    TOUCH, states, stateOf: (inst) => states.get(inst) || null, track,
    reset() { states.clear(); for (const s of SIDES) { track[s].n = 0; track[s].hist.length = 0; hands.setReach(s, 0); } if (jab) jab.g.removeFromParent(); },
    /** One person in four takes everything calmly (steal.js: the same ones). */
    stoic: (p) => stateOf({ p, inst: p.inst, human: !p.impostor, monster: false }).stoic,
    /** Flat screen: the hand jabs out. */
    reachOut() { flatHand(false); },
    /** Being pushed about, or on the way back: the game must not walk this one to their spot. */
    holds(p) { const st = states.get(p.inst); return !!st && st.away && p.state === 'standing'; },
    /** Where this passenger wants to face (you, after a tap or a blow), or null for the usual. */
    faceYaw(p) { const st = states.get(p.inst); return st && st.face > 0 && !p.impostor ? Math.atan2(cam.x - p.x, cam.z - p.z) : null; },
    shove(ray) { return flatTouch(ray, false); },
    punch(ray) { return flatTouch(ray, true); },
    before() {
      for (const [inst, st] of states) {
        const gone = !game.passengers.some((p) => p.inst === inst) && !(game.visitor && game.visitor.inst === inst);
        const body = gone && game.bodies.some((k) => k.inst === inst && k.rd); // the ragdoll owns those joints now
        if (body) st.saved = null; else unpose(inst, st);
        if (gone) states.delete(inst);
      }
    },
    after(dt) {
      T += dt; camera.getWorldPosition(cam); updateJab(dt);
      if (game.state === 'jumpscare') return;
      closeHit.getWorldPosition(btn); readHands(dt);
      const list = people(), near = { left: 0, right: 0 };
      for (const P of list) {
        const want = { x: 0, z: 0 }; let measured = false, st = states.get(P.inst);
        P.inst.object.getWorldPosition(q); const ox = q.x, oz = q.z;
        for (const side of SIDES) {
          const t = track[side]; if (!t.n) continue;
          const d = Math.min(...t.to.map((p) => Math.hypot(p.x - ox, p.z - oz))); // (a swept fist can start further out)
          if (t.to[1].y > 0.8 && !t.off) near[side] = Math.max(near[side], 1 - smooth(0.3, 0.5, d));
          if (t.off || d > 0.75) { if (st && st.contact[side]) { if (t.off && d < 0.4) { st.contact[side].armed = false; st.contact[side].out = 0; } else st.contact[side].out += dt; } continue; }
          if (!measured) { measure(P); measured = true; st = st || stateOf(P); }
          touchWith(P, st, side, t, dt, want);
        }
        if (!st) continue;
        st.idle += dt;
        move(P, st, want, dt); updateDisturb(P, st, dt); pose(P, st, dt);
      }
      for (const side of SIDES) hands.setReach(side, track[side].n && track[side].box ? 0.8 : near[side]); // opens up at the box too
    },
  };
}
