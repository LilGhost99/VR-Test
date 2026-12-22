// NO VOLTEES / DO NOT LOOK BACK. A kind of cabin event, see events.js (KINDS) and HANDOFF.md.
//
// NOTES
// The ride slows, the lights sink, the wall phone rings once (or clicks) and falls off its hook: "DO NOT LOOK BACK", then "EYES ON THE
// DOORS". For 12-16 s something stands behind you: breath, steps, a nail along the wall, a whisper, two fingers at the edge of
// your view, a tall shape in the dark glass. Keep facing the doors until it leaves (+300).
//
// The rule (watch): the way the head points, sideways only, against the doors. Past OUT for longer than GRACE = you looked.
//   1st time: everything goes dark and quiet, a hiss, and it is there; WARN seconds to turn back. 2nd time, or staying = it has you.
//   Inside BACK you are safe again. A jump of the view (snap turn) gets a longer grace and a longer warning; looking straight up or
//   down never counts; time spent looking away does not count towards the end. Before the line has been in view for READ seconds, and until
//   you have faced the doors once (at most LATE seconds later), nothing counts.
// stages: call -> read -> watch (<-> warn) -> leave, or caught -> ctx.attack().
// It is only in the scene while you look (warn / caught): everywhere else there is nothing to see. It is put in place while
// the cabin is black, where there is room (spot()), never in a wall or a person.
// Everything it does is a script drawn from the entry's seed (plan()); K = tuning. Hooks: p.crew.cower (crew.js, main.js) = where a
// passenger backs off to and what they stare at; attack(..., body) / attackFrom take an instance as the body.
import * as THREE from 'three';
import { makeRng } from '../psx.js';
import { tr } from '../platform.js';
import { WIN } from '../elevator.js';
import { sfx as evSfx } from '../sfx_events.js';
import { sfx } from '../sfx_behind.js';
import { createFigure, createFingers, createReflection } from './behind_fig.js';

const RAD = Math.PI / 180;
export const K = { min: 12, max: 16, out: 75 * RAD, back: 68 * RAD, grace: 0.35, graceSnap: 0.6, warn: 0.8, warnSnap: 1.2, read: 2, late: 2.5, seen: 0.55, bonus: 300, power: 0.6 };
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function create(ctx) {
  const { game, elev, haptics, camera, scene, audio, root, vr, world, say, ahead, hush, lerpRate, attack, riding, phoneAt, handset, cradle } = ctx;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), eye = V(), fwd = V(), v = V(), v2 = V();
  let made = null; // built the first night that has it
  const kit = () => {
    if (made) return made;
    const { fig, tex } = createFigure(), nails = createFingers(tex), glass = createReflection(WIN);
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.009, 1, 0.009).translate(0, -0.5, 0), new THREE.MeshLambertMaterial({ color: 0x1a1b16, flatShading: true })); cord.visible = false;
    scene.add(fig.object, nails.mesh); root.add(glass.mesh); phoneAt.add(cord);
    return (made = { fig, nails, glass, cord });
  };
  // the jumpscare gets the thing itself (main.js attackFrom): it is the one you just saw
  const body = {
    get object() { return kit().fig.object; }, get face() { return kit().fig.face; }, speed: 1,
    update(dt, s) { const f = kit().fig; camera.getWorldPosition(eye); f.eye = eye.y; f.near += (0.16 - f.near) * Math.min(1, dt * 8); f.reach += (1 - f.reach) * Math.min(1, dt * 12); f.open += ((s.scareStage === 'shake' ? 0.85 + 0.15 * Math.sin(s.scareT * 50) : 1) - f.open) * Math.min(1, dt * 16); f.tilt *= 1 - Math.min(1, dt * 5); f.turn *= 1 - Math.min(1, dt * 10); f.pose(dt); },
  };

  let st = null, t = 0, T = 0, clock = 0, dur = 14, rng = null, script = [], next = 0, light = 1, yaw = 0, yaw0 = 0, turnV = 0, snapT = 0, over = 0, looks = 0, warnT = 0, armed = false;
  let readT = 0, line = 0, lineT = 0, lineAt = V(), hang = 0, hangV = 0, swing = 0, near = 0, breathT = 0, breathN = 0, ear = 1, fogT = 0, reach = null, refl = 0, reflX = 0.2, blink = 0, rang = false, figT = 0;

  // ---------------------------------------------------------------- where you look
  /** The head against the doors: 0 = at them, + = to the right. Straight up / down keeps the last one. */
  function gaze(dt) {
    camera.getWorldPosition(eye); camera.getWorldDirection(fwd); const flat = Math.hypot(fwd.x, fwd.z); yaw0 = yaw;
    if (flat > 0.34) yaw = Math.atan2(fwd.x, -fwd.z);
    let d = Math.abs(yaw - yaw0); if (d > Math.PI) d = Math.PI * 2 - d; turnV = d / Math.max(dt, 1e-3);
    if (d > 0.45) snapT = 1.2; else snapT -= dt; // a snap turn, not a neck
  }
  const outside = () => Math.abs(yaw) > K.out;
  /** Half of what you see sideways / upwards. */
  const wide = () => (vr() ? 0.8 : Math.atan(Math.tan(camera.fov * RAD / 2) * camera.aspect)), high = () => (vr() ? 0.75 : camera.fov * RAD / 2);
  /** A place behind you: side -1 / +1 = which ear, d = how far, up = from the ears. */
  const rear = (side, d, up = 0, out = V()) => out.set(eye.x + side * (0.12 + 0.35 * d), eye.y + up, clamp(eye.z + d, eye.z + 0.12, 1.02));

  // ---------------------------------------------------------------- what it does, and when: one evening's script
  function plan() {
    const j = () => (rng() - 0.5) * 0.05, R = rng() < 0.5 ? -1 : 1, first = rng() < 0.55, a = [];
    const at = (u, f) => a.push([clamp(u, 0, 0.97) * dur, f]), hand = (s) => () => finger(s);
    at(0.03 + j() / 3, () => sfx.step(rear(R, 1.1, -1.5), 0.6)); at(0.09, () => sfx.step(rear(R, 0.95, -1.5), 0.7)); at(0.12 + j() / 2, () => sfx.cloth(rear(-R, 0.9, -0.4)));
    at(0.16, () => { sfx.step(rear(-R, 0.8, -1.5), 0.8); haptics.play('touch', 'both', 1); });
    const drag = () => { const s = rng() < 0.5 ? 1 : -1; sfx.drag(V(-0.9 * s, 1.35, 0.98), V(0.9 * s, 1.5, 0.98), 2.6); }, wh = () => sfx.whisper(rear(-ear, 0.14, 0.02), 5);
    at(0.24 + j(), first ? drag : wh); at(0.35 + j() / 2, () => { blink = 0.42; audio.lightPop(); });
    at(0.45 + j(), hand(rng() < 0.7 ? R : 0)); at(0.52, () => { sfx.step(rear(R, 0.45, -1.5), 0.9); haptics.play('touch', 'both', 1); }); at(0.55 + j(), () => sfx.cloth(rear(R, 0.3, -0.3)));
    at(0.62 + j(), first ? wh : drag); at(0.75 + j(), hand(rng() < 0.4 ? 0 : -R)); at(0.8, () => sfx.bones(rear(-R, 0.2, 0.1), 5)); at(0.88 + j(), () => sfx.whisper(rear(R, 0.1, 0.03), 7));
    if (rng() < 0.5) at(0.93, hand(R));
    return a.sort((x, y) => x[0] - y[0]);
  }

  // ---------------------------------------------------------------- the fingers at the edge of what you see
  /** side: -1 / +1, 0 = over your forehead. Nowhere to come from there (a wall, a person, the doors): another way, or not at all. */
  function finger(side) {
    if (reach) return;
    for (const s of side ? [side, 0, -side] : [0, 1, -1]) { reach = { s, t: 0, dur: 2.3 + rng() * 0.7, k: 0, phase: rng() * 6 }; place(0); if (roomy()) { sfx.bones(kit().nails.mesh.position, 2); return; } }
    reach = null;
  }
  function place(k) {
    const m = kit().nails.mesh, r = reach, D = 0.43, base = Math.atan2(-fwd.x, -fwd.z), pitch = Math.asin(clamp(fwd.y, -1, 1));
    const bob = Math.sin(r.t * 1.7 + r.phase) * 0.012; r.at = r.at || V(); r.tip = r.tip || V();
    // the base goes from well outside the view to just outside it; the fingers point across, away from the eyes
    if (r.s) { const a = base - r.s * (Math.min(wide(), 1.02) + 0.52 - 0.56 * k), w = base - r.s * Math.max(0, Math.min(wide(), 1.02) - 0.75); r.at.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(D); r.at.y = -0.02 + bob + Math.tan(clamp(pitch, -0.6, 0.6)) * 0.3; v2.set(-Math.sin(w), 0.12, -Math.cos(w)).multiplyScalar(D + 0.05); v2.y += r.at.y; }
    else { const a = Math.min(1.25, pitch + high() + 0.5 - 0.56 * k), h = Math.cos(a) * D; r.at.set(-Math.sin(base) * h + Math.cos(base) * (0.07 + bob), Math.sin(a) * D, -Math.cos(base) * h - Math.sin(base) * 0.07); const b = pitch + 0.05, g = Math.cos(b) * (D + 0.07); v2.set(-Math.sin(base) * g + Math.cos(base) * 0.03, Math.sin(b) * (D + 0.07), -Math.cos(base) * g); }
    r.dir = r.dir || V(); r.dir.subVectors(v2, r.at).normalize(); r.at.add(eye); r.tip.copy(r.at).addScaledVector(r.dir, 0.21);
    // -Y along the fingers, +Z (the way they curl) towards you
    const y = r.dir.clone().negate(), z = eye.clone().sub(r.at); z.normalize(); if (r.s) z.multiplyScalar(0.6).add(v2.set(0, -0.8, 0)); z.addScaledVector(y, -z.dot(y)).normalize(); const x = y.clone().cross(z);
    m.position.copy(r.at); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }
  function roomy() {
    const r = reach; let ok = true;
    for (const k of [1, 0.4]) { place(k); r.root = (r.root || V()).copy(r.at).addScaledVector(r.dir, -0.17); for (const p of [r.at, r.tip, r.root]) { if (Math.abs(p.x) > 0.93 || p.z < -0.9 || p.z > 0.95 || p.y > 2.32) ok = false; for (const q of game.passengers) if (Math.hypot(q.x - p.x, q.z - p.z) < 0.48 && p.y < 2) ok = false; } }
    place(r.k); return ok;
  }
  function moveFingers(dt) {
    const N = kit().nails; if (!reach) { N.mesh.visible = false; return; }
    const r = reach; r.t += dt;
    const away = r.gone || st !== 'watch' || over > 0 || turnV > 1.1 || Math.abs(yaw) > 1.1 || !roomy(); if (away) r.gone = true; // turn to it and it is not there
    const want = away ? 0 : ease(r.t / 0.95) * ease((r.dur - r.t) / 0.8); r.k += (want - r.k) * Math.min(1, dt * (away ? 11 : 9));
    if ((away && r.k < 0.02) || r.t > r.dur + 0.5) { reach = null; N.mesh.visible = false; return; }
    place(r.k); N.mesh.visible = true; N.pose(r.t + r.phase, r.k);
  }

  // ---------------------------------------------------------------- where it stands when you look
  const free = V();
  /** Next to `a` (a direction, radians like yaw): as close as there is room for, clear of walls, people and bodies. */
  function spot(a) {
    let best = null;
    for (const off of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.2, -2.2, 2.7, -2.7, 3.1]) for (const d of [0.68, 0.6, 0.54, 0.49, 0.76]) {
      const x = eye.x + Math.sin(a + off) * d, z = eye.z - Math.cos(a + off) * d; if (Math.abs(x) > 0.76 || z > 0.8 || z < -0.75) continue;
      let s = -Math.abs(off) * 0.6 - Math.abs(d - 0.66) * 1.5;
      for (const q of game.passengers) if (q.state !== 'leaving' || q.z > -1.2) s -= 9 * Math.max(0, 0.52 - Math.hypot(q.x - x, q.z - z));
      for (const b of game.bodies) if (b.rd && !b.out) { const c = b.rd.center(); s -= 2 * Math.max(0, 0.35 - Math.hypot(c.x - x, c.z - z)); }
      if (Math.abs(Math.atan2(Math.sin(a + off), Math.cos(a + off))) < 1.4) s -= 1.5; // not between you and the doors
      if (!best || s > best.s) best = { s, x, z };
    }
    return best ? free.set(best.x, 0, best.z) : free.set(eye.x > 0 ? -0.5 : 0.5, 0, 0.6);
  }
  function stand(a) {
    const f = kit().fig, p = spot(a); if (!f.object.parent) scene.add(f.object); f.object.position.copy(p); f.object.rotation.set(0, Math.atan2(eye.x - p.x, eye.z - p.z), 0);
    f.reach = 0; f.open = 0; f.tilt = 0.12; f.turn = 0; f.eye = eye.y; f.near = clamp(Math.hypot(eye.x - p.x, eye.z - p.z) - 0.42, 0.14, 0.3); f.alpha = 0; f.glow(0); f.pose(0); figT = 0;
  }
  /** How far the thing is from the middle of your view. */
  const offView = () => { const p = kit().fig.object.position; const a = Math.atan2(p.x - eye.x, -(p.z - eye.z)) - yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };

  // ---------------------------------------------------------------- the others: they see it
  const seen = V(0, 2, 0.7);
  function cower(on) {
    for (const p of game.passengers) {
      if (!p.crew) continue; if (!on || p.state !== 'standing') { p.crew.cower = null; continue; }
      const c = p.crew.cower || (p.crew.cower = { at: seen, wait: rng() * 1.6 + 0.3 }); c.wait -= game.dtLast || 0;
      const sx = p.x < 0 ? -1 : 1, back = p.z > 0.3; c.yaw = Math.atan2(seen.x - p.x, seen.z - p.z);
      if (c.wait > 0) { if (c.x == null) { c.x = p.x; c.z = p.z; } continue; } // the head first, then the feet
      const tx = sx * (back ? 0.78 : 0.7), tz = back ? 0.8 : -0.3, k = Math.min(1, (game.dtLast || 0) * 0.9); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k;
    }
  }

  const face = () => { say(tr('EYES ON THE DOORS', 'MIRA LA PUERTA'), v.set(0, clamp(eye.y - 0.42, 0.75, 1.25), -0.93)); };
  function speak(i) { // the line follows you if you are not looking where it was
    line = i; lineT = 0; if (i === 1) ahead(tr('DO NOT LOOK BACK', 'NO VOLTEES')); else if (Math.abs(yaw) < 0.9 && eye.z > -0.45) face(); else ahead(tr('EYES ON THE DOORS', 'MIRA LA PUERTA'));
    lineAt.set(Math.sin(yaw), 0, -Math.cos(yaw));
  }
  const reading = () => lineAt.x * Math.sin(yaw) - lineAt.z * Math.cos(yaw) > Math.cos(0.7);

  const K_ = {
    when: 'ride', K,
    ok: (e, i) => i >= 3 && e.to > 1 && !e.dark,
    ready: () => riding(0.7) && game.power >= 1 && !(game.crewApi && game.crewApi.killing) && !game.bodies.some((b) => b.rd && b.rd.mode === 'rise'),
    get stage() { return st; }, get info() { return { st, clock, dur, looks, warnT, over, yaw, armed, line, readT }; }, get fig() { return kit().fig; }, get nails() { return kit().nails; }, get glass() { return kit().glass; }, get reaching() { return reach; }, handset,
    reset(on) { if (made) made.fig.alpha = 0; if (on) { phoneAt.visible = true; kit(); } },
    begin(e) {
      rng = makeRng((e.seed ^ 0x5be1d) >>> 0); for (let i = 0; i < 4; i++) rng();
      kit().fig.alpha = 0; st = 'call'; t = T = clock = 0; dur = K.min + rng() * (K.max - K.min); ear = rng() < 0.5 ? -1 : 1; script = plan(); next = 0; light = 1; over = looks = warnT = 0; armed = false; readT = 0; line = 0; hang = hangV = swing = 0; near = 0;
      breathT = 0.4; breathN = 0; fogT = 0; reach = null; refl = 0; reflX = (rng() < 0.5 ? -1 : 1) * 0.2; blink = snapT = 0; rang = rng() < 0.5; camera.getWorldDirection(fwd); yaw = Math.atan2(fwd.x, -fwd.z);
      sfx.brown(); audio.setMoving(false); audio.setDread(0.45); seen.set(eye.x * 0.3, 2, 0.75);
    },
    targets: () => [],
    robot() { /* the sensible thing to do is nothing */ },
    update(dt) {
      if (game.state !== 'descending') return true;
      t += dt; T += dt; gaze(dt); const k = kit(), f = k.fig;
      lerpRate(dt, st === 'leave' && t > 1.2 ? 1 : 0.04, 2.6);
      let want = K.power;

      // ---- the phone: one ring or a click, then it falls off the hook and talks
      if (st === 'call') {
        want = 1 + (K.power - 1) * ease(t / 1.1); if (rang && t >= 0.5 && t - dt < 0.5) evSfx.ring(world(phoneAt)); if (!rang) for (const q of [0.45, 0.62, 0.95]) if (t >= q && t - dt < q) evSfx.hook(world(phoneAt), q > 0.9);
        const j = rang ? t > 0.5 && t < 1.4 : (t > 0.45 && t < 0.72); if (j) { const s = Math.sin(t * 90) * 0.0025; handset.position.set(s, 0.12 + Math.abs(s), 0.085); }
        const off = rang ? 1.65 : 1.1; if (t > off) { if (t - dt <= off) { evSfx.hook(world(phoneAt), true); haptics.play('pick', 'both'); } hang = 0.001; }
        if (t > off + 0.75) { st = 'read'; t = 0; speak(1); evSfx.line(world(phoneAt), 5); evSfx.voice(world(phoneAt, 0, -0.35, 0.1), 5, false); }
      } else if (st === 'read') { // nothing counts yet
        lineT += dt; if (reading()) readT += dt; else if (lineT > 0.45) speak(line);
        if (line === 1 && readT > K.read) { speak(2); readT = K.read; evSfx.voice(world(phoneAt, 0, -0.35, 0.1), 6, false); t = 0; }
        else if (line === 2 && (t > 0.9 && Math.abs(yaw) < K.back || t > K.late)) { st = 'watch'; armed = true; t = 0; }
      }
      if (st === 'watch' || st === 'read') {
        near = clamp(clock / dur * 1.25, 0, 1); seen.set(eye.x * 0.5, 2, 0.8 - 0.25 * near);
        breath(dt);
      }

      if (st === 'watch') {
        lineT += dt; if (line && lineT > 2.4) { hush(); line = 0; }
        if (!outside()) { over = Math.max(0, over - dt * (Math.abs(yaw) < K.back ? 9 : 0)); clock += dt; }
        else { over += dt; want *= 1 - 0.55 * ease(over / K.grace); if (over > (snapT > 0 ? K.graceSnap : K.grace)) { if (looks++) grab(); else look(); } }
        if (st === 'watch') {
          while (next < script.length && clock >= script[next][0]) script[next++][1]();
          game.fearPulse = Math.max(game.fearPulse || 0, 0.12 + 0.16 * near);
          if (clock >= dur) leave();
        }
      } else if (st === 'warn') {
        warnT -= dt; figT += dt; want = figT < 0.13 ? 0 : 0.3; const a = ease((figT - 0.06) / 0.1);
        f.alpha = a; f.glow(0.16 * a); f.eye = eye.y; f.tilt = 0.12 + 0.5 * ease(figT / 1.1); f.open = 0.25 * ease((figT - 0.3) / 0.7); f.pose(dt);
        if (Math.abs(yaw) < K.back) { st = 'watch'; hush(); line = 0; over = 0; figT = 0; blink = 0; breathT = 1.7; } // it lets you off, once
        else if (warnT <= 0) grab();
      } else if (st === 'caught') {
        figT += dt; const a = ease((figT - 0.05) / 0.07); want = figT < 0.12 ? 0 : figT < 0.2 ? 1 : figT < 0.26 ? 0.15 : 1;
        f.alpha = Math.max(f.alpha, a); f.glow(0.5 * a); f.eye = eye.y; const u = ease((figT - 0.1) / (K.seen - 0.12)); f.reach = u * 0.85; f.open += (u - f.open) * Math.min(1, dt * 14); f.tilt += (0.5 * (1 - u) - f.tilt) * Math.min(1, dt * 12); f.pose(dt);
        if (figT > K.seen) { st = 'gone'; attack('The one behind you', 'You were told. Keep your eyes on the doors until it leaves.', f.object.position.clone(), body); return true; }
      } else if (st === 'leave') {
        want = t < 1.12 ? K.power * 0.75 : t < 1.2 ? 0.05 : t < 1.3 ? 0.7 : t < 1.36 ? 0.2 : 1;
        for (const [q, i] of [[0.25, 0], [0.6, 1], [0.9, 2]]) if (t >= q && t - dt < q) sfx.step(rear(ear, 0.5 + i * 0.35, -1.5), 0.85 - i * 0.2);
        if (t >= 1.12 && t - dt < 1.12) { sfx.roof(V(0.1, 2.8, 0.7)); game.doorShake = Math.max(game.doorShake || 0, 0.16); haptics.play('touch', 'both', 1); audio.setDread(0.1); }
        if (t >= 1.45 && t - dt < 1.45) { audio.setMoving(true); evSfx.go(); game.score.bonus(K.bonus); ahead(tr('IT IS GONE', 'YA SE FUE')); }
        if (t > 2.6) hush();
      }

      // ---- what is left of it once you have turned back: gone in the dark
      if (st === 'watch' && f.alpha > 0) { figT += dt; f.alpha = Math.max(0, f.alpha - dt * 7); f.glow(0.1 * f.alpha); want = 0; if (f.alpha <= 0) audio.setDread(0.45); }
      if (blink > 0) { blink -= dt; want *= blink > 0.34 ? 0.15 : blink > 0.28 ? 0.9 : blink > 0.1 ? 0.1 : 0.7; }
      light += (want - light) * Math.min(1, dt * (st === 'call' || (st === 'leave' && t > 1.4) ? 8 : 34)); game.setPower(light > 0.995 ? 1 : Math.max(0, light));
      moveFingers(dt); mirror(dt); phone(dt); if (st === 'call') warm(); cower(['read', 'watch', 'warn', 'caught'].includes(st));
      return st === 'leave' && t > 2.6 && ctx.events.rate > 0.97 && hang <= 0;
    },
    end() {
      const k = made; st = null; reach = null; hush(); cower(false); hang = 0;
      if (k) { if (!(game.scare && game.scare.v.inst === body)) k.fig.alpha = 0; else k.fig.alpha = 1; k.nails.mesh.visible = false; k.glass.alpha = 0; k.cord.visible = false; if (!k.fig.object.parent) scene.add(k.fig.object); }
      cradle(); if (game.power < 1 && !game.outage) game.setPower(1); if (game.state === 'descending') { audio.setMoving(true); audio.setDread(0.1); } sfx.quiet();
    },
  };

  /** The first frames: everything is drawn once deep under the floor, so nothing has to be compiled at the moment you see it. */
  function warm() {
    const { fig, nails, glass } = kit(), on = T < 0.07; if (!on && fig.alpha <= 0) return;
    fig.object.position.set(0, -9, 0); fig.alpha = on ? 0.005 : 0; glass.alpha = on ? 0.005 : 0; nails.mesh.position.set(0, -9, 0); nails.mesh.visible = on;
  }
  /** You looked. Black, quiet, a hiss; and when the light comes back it is standing there. */
  function look() {
    st = 'warn'; warnT = snapT > 0 ? K.warnSnap : K.warn; over = 0; reach && (reach.gone = true); sfx.quiet(); audio.setDread(0); audio.lightPop(); stand(yaw + Math.sign(yaw) * 0.45); sfx.hiss(v.copy(kit().fig.object.position).setY(eye.y)); haptics.play('dry', 'both');
    ahead(tr('EYES ON THE DOORS', 'MIRA LA PUERTA')); line = 2; lineT = 0;
  }
  /** Too late. */
  function grab() {
    st = 'caught'; hush(); sfx.quiet(); audio.setDread(1); game.fearPulse = 1; haptics.play('jam');
    if (kit().fig.alpha < 0.05 || offView() > 0.6) { audio.lightPop(); stand(yaw); } else figT = 0.13; // already in front of you: it only has to reach
    sfx.bones(v.copy(kit().fig.object.position).setY(eye.y), 9); audio.growl(v, 0.7);
  }
  function leave() { st = 'leave'; t = 0; hush(); line = 0; reach && (reach.gone = true); ear = -ear; sfx.cloth(rear(ear, 0.3, -0.3)); }

  function breath(dt) {
    breathT -= dt; if (breathT <= 0 && st !== 'leave') {
      breathN++; if (breathN % 2 === 0 || rng() < 0.25) ear = -ear; breathT = 2.35 - 0.45 * near + rng() * 0.3;
      if (st === 'watch' && dur - clock > 1) { sfx.breath(rear(ear, 0.85 - 0.72 * near, 0.04 + 0.1 * near), near); if (near > 0.3) fogT = 0.85; if (near > 0.7) { audio.heartbeat(0.35); haptics.play('heartbeat', 'both', 0.3); } }
    }
    // it breathes out over your shoulder: the pane in front of you goes white
    if (fogT > 0) { const was = fogT; fogT -= dt; if (Math.floor(was * 9) !== Math.floor(fogT * 9)) { const x = clamp(eye.x + ear * 0.14, -0.4, 0.4), X = Math.abs(x) < 0.12 ? 0.14 * (ear || 1) : x; elev.glass.breath(X, clamp(eye.y + 0.02, WIN.y0 + 0.1, WIN.y1 - 0.12), 0.075 + 0.05 * near, 0.1 + 0.1 * near, -1); } }
  }
  function mirror(dt) {
    const g = kit().glass, on = st === 'watch' && over <= 0.05 && kit().fig.alpha <= 0, u = clock / dur;
    const want = on ? 0.62 * ease((u - 0.26) / 0.3) * (blink > 0 ? 0.35 : 1) * (0.86 + 0.14 * Math.sin(T * 0.8)) : 0; refl += (want - refl) * Math.min(1, dt * (on ? 2.6 : 9)); g.alpha = refl < 0.01 && !on ? 0 : refl;
    if (g.alpha > 0) g.place(eye, clamp(Math.max(0.86 - 0.3 * near, eye.z + 0.2), 0.3, 0.95), reflX + Math.sin(T * 0.6) * 0.012, 2.2 + Math.sin(T * 1.9) * 0.008);
  }
  /** The handset: falls, swings at the end of its cord, and is hung up again by somebody as it leaves. */
  function phone(dt) {
    const c = kit().cord; if (hang <= 0) return;
    const up = st === 'leave' && t > 0.35; if (up) { hang = Math.max(0, hang - dt * 1.7); } else { hangV = Math.min(3.4, hangV + dt * 7); hang = Math.min(1, hang + hangV * dt); if (hang < 1) swing = 1; }
    if (hang <= 0) { cradle(); c.visible = false; evSfx.hook(world(phoneAt), false); return; }
    swing *= Math.exp(-dt * 0.42); const e = up ? ease(hang) : hang, s = Math.sin(T * 5.1) * 0.05 * swing * e, out = Math.sin(Math.min(1, e * 1.6) * Math.PI / 2);
    handset.position.set(-0.02 * e + s, 0.12 - 0.6 * e, 0.085 + 0.06 * out); handset.rotation.set(0, 0.5 * Math.sin(T * 1.3) * e * (0.3 + swing), -Math.PI / 2 * ease(e * 1.4) + s * 2.2);
    v.set(-0.02, -0.24, 0.035); v2.copy(handset.position); v2.y += 0.09 * e; v2.x -= s; v2.sub(v); c.position.copy(v); c.scale.set(1, Math.max(0.01, v2.length()), 1); c.quaternion.setFromUnitVectors(DOWN, v2.normalize()); c.visible = true;
  }
  const DOWN = V(0, -1, 0);
  return K_;
}
