// SOMEBODY DOWN THE HALL CANNOT WALK. The doors open and there he sits, against the wall, holding his leg: "help me".
//   Shut the doors, or go out there, get him on his feet and bring him in, his arm over your shoulders. You are slow with him. From the far end the lamps
//   go out one after the other and the dark comes after you: a wall of it (dark()), with something in it. Get in, shut the doors.
//   About one in three (never the first time in a run) he is not a person. Until he turns everything is the same, but for two small things: he hangs on to one leg
//   and then limps on the other, and he never blinks. Half way his leg does not hurt any more. Throw him off (PUSH, a click, a hand, a bullet) and run.
//   game.visitor is empty while it is on (nobody walks up to the doors); game.hallWalk lets you out there, game.drag is how slow you are. Tests: tools/help.py.
import * as THREE from 'three';
import { makeRng } from '../psx.js';
import { COR } from '../corridor.js';
import { HUMANS } from '../visitors/registry.js';
import { walkCycle, idlePose } from '../humanoid.js';
import { reachArm } from '../player.js';
import { tr } from '../platform.js';
import { audio } from '../audio.js';
import { sfx } from '../sfx_events.js';

export const HELP = { twist: 0.34, carry: 0.6, spare: 3.4, stay: 3, bonus: 250, shake: 2.6, step: 1.6, last: -1.4 }; // chance that he is not one; your pace with him; s in hand at the doors; s it waits outside them; points; s to throw him off; m from lamp to lamp; how far the dark comes
const WHO = ['commuter', 'salaryman', 'worker', 'hoodie'];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, turnTo = (a, b, m) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + clamp(d, -m, m); };

export function create(ctx) {
  const { game, camera, haptics } = ctx, v = new THREE.Vector3(), eye = new THREE.Vector3(), dir = new THREE.Vector3(), q0 = new THREE.Quaternion();
  let S = null, times = 0;
  const see = () => { camera.updateMatrixWorld(); camera.getWorldPosition(eye); camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize(); };
  const at = () => S.o.getWorldPosition(new THREE.Vector3()).setY(1.2), talk = (text, hold = 1.6, mood = 'scared') => ctx.crew.say(S.v.inst, text, { mood, hold });

  // ---------------------------------------------------------------- the dark: some black sheets one behind the other, the last one solid, and what walks behind them
  const wall = new THREE.Group(); wall.name = 'the dark'; wall.visible = false; wall.userData.keep = true; ctx.scene.add(wall); const sheets = [];
  for (const [z, a] of [[0.9, 0.2], [0.6, 0.32], [0.32, 0.5], [0.12, 0.72], [0, 1]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(COR.w - 0.02, 1), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: a < 1, opacity: a, fog: false, depthWrite: a === 1 })); m.position.z = z; m.renderOrder = 20 - z * 10; m.userData.keep = true; wall.add(m); sheets.push(m); }
  const eyes = new THREE.Group(), eyeM = new THREE.MeshBasicMaterial({ color: 0xd8d2b0, fog: false, transparent: true }); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.017), eyeM); e.position.x = s * 0.055; e.scale.y = 0.7; e.renderOrder = 30; eyes.add(e); } wall.add(eyes);
  const clawM = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x6a6456, fog: false }), claws = [-1, 1].map((s) => { const h = ctx.build([...[-1.5, -0.5, 0.5, 1.5].map((i) => ['#8f8870', 0.02, 0.022, 0.3 - Math.abs(i) * 0.03, 0, i * 0.045, 0.16, 0, 0]), ...[-1.5, -0.5, 0.5, 1.5].map((i) => ['#1c1711', 0.014, 0.014, 0.05, 0, i * 0.045, 0.33 - Math.abs(i) * 0.015]), ['#857e66', 0.03, 0.17, 0.12, 0, 0, 0]], clawM); h.position.set(s * (COR.w / 2 - 0.035), 1.5, 0.2); wall.add(h); return h; }); // fingers along the walls

  // ---------------------------------------------------------------- him
  const JOINTS = (h) => [h.hips, h.torso, h.neck, h.head, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.legL.hip, h.legL.knee, h.legL.foot, h.legR.hip, h.legR.knee, h.legR.foot];
  /** On the floor with his back to the wall. wave: calls you over with the free arm. */
  function sit(t, wave, look) {
    const { h, o, side } = S; idlePose(h, t, 0.4); h.hips.position.set(0, 0.13, 0); h.hips.rotation.set(-0.12, 0, 0); h.torso.rotation.set(0.1 + 0.02 * Math.sin(t * 2.3), 0, 0.06 * S.hold); h.neck.rotation.set(0, 0, 0); h.head.rotation.set(-0.06, clamp(look, -1.35, 1.35), 0.05 * Math.sin(t * 0.9), 'YXZ');
    for (const [L, s] of [[h.legL, -1], [h.legR, 1]]) { const bad = s === S.hold; L.hip.rotation.set(bad ? -1.44 : -1.95, 0, bad ? s * 0.05 : s * 0.16); L.knee.rotation.set(bad ? 0.1 : 1.45, 0, 0); L.foot.rotation.set(bad ? 0.25 : 0.42, 0, 0); }
    o.position.set(S.x0, 0, S.z0); o.rotation.set(0, -side * Math.PI / 2, 0); o.updateMatrixWorld(true);
    const leg = S.hold < 0 ? h.legL : h.legR; leg.knee.getWorldPosition(v); v.y += 0.07; reachArm(h, S.hold < 0 ? 'L' : 'R', v); // the hand on the bad leg
    const free = S.hold < 0 ? h.armR : h.armL, m = S.hold < 0 ? 1 : -1; free.shoulder.rotation.set(-0.5 - 1.7 * wave, 0, (0.3 + 0.35 * Math.sin(t * 7) * wave) * m); free.elbow.rotation.set(-0.5 - 0.35 * wave, 0, 0);
  }
  /** Beside you, half hanging on you. */
  function walk(dt, moving) {
    const { h, o } = S, rx = -dir.z, rz = dir.x, s = S.arm; const tx = clamp(eye.x + rx * 0.43 * s + dir.x * 0.42, -0.98, 0.98), tz = eye.z + rz * 0.43 * s + dir.z * 0.42, k = Math.min(1, dt * 9); // (s: 1 on your right)
    const px = S.px, pz = S.pz; S.px += (tx - S.px) * k; S.pz += (tz - S.pz) * k; const sp = Math.hypot(S.px - px, S.pz - pz) / Math.max(dt, 1e-3); S.go += ((sp > 0.15 ? 1 : 0) - S.go) * Math.min(1, dt * 7); S.ry = turnTo(S.ry, Math.atan2(dir.x, dir.z), dt * 5);
    const p0 = S.ph; if (sp > 0.12 && moving) S.ph += dt * (2.4 + Math.min(1.8, sp) * 2.7); if (Math.floor(p0 / Math.PI) !== Math.floor(S.ph / Math.PI)) { const bad = Math.floor(S.ph / Math.PI) % 2; audio.step(v.set(S.px, 0, S.pz), bad ? 0.55 : 0.25); if (bad && Math.random() < 0.3) audio.gasp && !S.wrong && audio.gasp(at()); }
    if (S.go > 0.3) walkCycle(h, S.ph + (S.limp < 0 ? Math.PI : 0), 0.62, { armSwing: 0.15, limp: 1, crouch: 0.05 }); else idlePose(h, S.t, 0.5);
    h.torso.rotation.z += -s * -0.13; h.torso.rotation.x += 0.16; const bad = S.limp < 0 ? h.legL : h.legR; bad.knee.rotation.x += 0.16; h.head.rotation.set(0.12 + 0.05 * Math.sin(S.ph), s * 0.12, s * 0.12, 'YXZ');
    o.position.set(S.px, 0, S.pz); o.rotation.set(0, S.ry, 0); o.updateMatrixWorld(true);
    reachArm(h, s > 0 ? 'R' : 'L', v.set(eye.x - rx * 0.13 * s + dir.x * 0.4, Math.min(eye.y - 0.21, 1.48), eye.z - rz * 0.13 * s + dir.z * 0.4)); // round your neck: the hand hangs in front of your other shoulder
  }

  /** One pose into the other. */
  function blend(k, first, then) { const h = S.h, J = JOINTS(h); first(); const a = J.map((j) => j.quaternion.clone()), p = S.o.position.clone(), r = S.o.rotation.y, y = h.hips.position.clone(); then(); J.forEach((j, i) => j.quaternion.copy(q0.copy(a[i]).slerp(j.quaternion, k))); S.o.position.lerpVectors(p, S.o.position.clone(), k); S.o.rotation.y = turnTo(r, S.o.rotation.y, 9) * k + r * (1 - k); h.hips.position.lerpVectors(y, h.hips.position.clone(), k); }

  // ---------------------------------------------------------------- the lamps
  function startDark() {
    const L = game.corridor.lightSpecs; S.base = L.map((q) => q.base); S.lamps = L; const pace = Math.max(0.5, 1.92 * HELP.carry * (game.walkPace || 1)); S.D = S.at = Math.max(COR.start - COR.len + 0.4, S.z0 - 8.5); S.v0 = (HELP.last - S.D) / ((-0.7 - S.z0) / pace + HELP.spare); S.next = 0.5; S.stay = 0; for (const m of sheets) { m.scale.y = game.corridor.height; m.position.y = game.corridor.height / 2; } wall.visible = true; wall.position.z = S.D - 1.2;
  }
  /** It comes a lamp at a time. True when it has you. */
  function dark(dt) {
    if (!S.lamps) return false; const fast = S.fast || 1; S.next -= dt * fast;
    if (S.next <= 0 && S.D < HELP.last) { S.D = Math.min(HELP.last, S.D + HELP.step); S.next += HELP.step / S.v0; audio.lightPop(); S.thump = 0.12; if (!S.said && S.stage === 'carry' && S.D > S.z0 - 4.5) { S.said = true; talk(tr('DO NOT LOOK BACK.', 'NO VOLTEES.')); } }
    S.at += (S.D - S.at) * Math.min(1, dt * 7); wall.position.z = S.at; S.lamps.forEach((q, i) => { q.base = q.z < S.at + 0.6 && i ? 0 : S.base[i]; }); if (S.at > -2.6) S.lamps[0].base = S.base[0] * (S.at > -1.7 ? 0.12 : 0.55);
    if (S.thump > 0) { S.thump -= dt; if (S.thump <= 0) { audio.step(v.set(0.3, 0, S.D - 0.5), 1); audio.step(v.set(-0.3, 0, S.D - 0.7), 0.9); } } // it walks when the light goes
    eyes.position.set(Math.sin(S.t * 0.7) * 0.25, 1.95 + Math.sin(S.t * 1.1) * 0.07, 0.05); eyes.rotation.z = Math.sin(S.t * 0.5) * 0.35; eyeM.opacity = Math.sin(S.t * 1.9) > -0.93 ? clamp((S.at + 14) / 4) : 0; claws.forEach((c, i) => { const s = i ? 1 : -1; c.position.y = 1.45 + s * 0.18 + 0.03 * Math.sin(S.t * 2 + i); c.position.z = 0.12 + 0.55 * clamp(S.D - S.at) + 0.12 * Math.max(0, Math.sin(S.t * 1.3 + i * 2)); c.rotation.x = 0.1 * Math.sin(S.t * 1.7 + i); });
    audio.setPresence(clamp(1.15 - (eye.z - S.at) / 7)); audio.setDread(clamp(1 - (eye.z - S.at) / 10, 0.2)); sheets.forEach((m, i) => { m.position.z = Math.min([0.9, 0.6, 0.32, 0.12, 0][i], -1.22 - S.at); }); for (const c of claws) c.visible = S.at < -1.9;
    const inside = eye.z > -0.95; if (!inside && S.at > eye.z - 0.35) S.in = (S.in || 0) + dt; else S.in = 0; if (S.in > 0.3) return true;
    if (S.at > HELP.last - 0.15 && game.doorT > 0.35) { S.stay += dt; if (S.stay > HELP.stay) return true; } return false;
  }
  function taken() {
    game.lost = true; wall.visible = false; S.lamps.forEach((q, i) => { q.base = S.base[i] * 1.3; }); const z = eye.z > -0.95 ? -1.6 : eye.z - 1.4; if (S.stage === 'carry') { leaveHim(); S.o.visible = false; }
    game.attackFrom({ name: 'What came with the dark', hint: S.stage === 'carry' ? 'You were too slow. Do not stop until you are in, and shut the doors.' : 'It comes a lamp at a time. Run, and shut the doors.' }, ['hollow', 'tall-man', 'smiler'][Math.floor(S.rng() * 3)], v.set(0, 0, z).clone()); return true;
  }

  // ---------------------------------------------------------------- what happens to him
  /** He stays on this storey and goes with it. */
  function leaveHim() { if (!S.left) { S.left = true; game.riding.push(S.o); } }
  function face() { const f = S.h.face; f.locked = true; f.frozen = true; f.draw((g, w) => game.wrongFace(g, w, true)); }
  /** Off! He goes over backwards, into the dark. */
  function throwOff(shot) {
    if (S.stage !== 'turn') return false; S.stage = 'run'; S.fall = 0.001; S.fx = S.px; S.fz = S.pz; S.fry = S.ry; game.drag = 1; audio.shriek(at()); sfx.crunch(at()); haptics.play('shutHard'); game.score.bonus(HELP.bonus); game.stats.blocked++; ctx.hush(); S.fast = 1; S.D = Math.max(S.D, eye.z - 2.6); S.next = 0.75; S.v0 = 2.2 * Math.max(1, game.walkPace || 1); game.fearPulse = 0.6; void shot; return true;
  }
  function fall(dt) { // (arms out, down flat, and then the dark is over him)
    S.fall += dt; const u = clamp(S.fall / 0.55), h = S.h, o = S.o, k = u * u; idlePose(h, 0, 0); h.torso.rotation.x = -0.3 * k; h.head.rotation.set(0.3 * k, 0, Math.sin(S.t * 41) * 0.12, 'YXZ'); for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { a.shoulder.rotation.set(-1.9 + 0.5 * Math.sin(S.t * 13 + m), 0, -0.5 * m); a.elbow.rotation.set(-0.3, 0, 0); } h.legL.hip.rotation.x = -0.5 * k; h.legR.hip.rotation.x = -0.2 * k; h.legL.knee.rotation.x = 0.7 * k;
    const back = Math.sin(S.fry), bz = Math.cos(S.fry); o.position.set(clamp(S.fx - back * 0.5 * u, -0.8, 0.8), 0.13 * k, S.fz - bz * 0.7 * u); o.rotation.set(-1.45 * k, S.fry, 0, 'YXZ'); if (u >= 1 && !S.down) { S.down = true; audio.thud(at().setY(0), 1); }
  }
  function limp(dt) { S.fall += dt; const u = ease(S.fall / 0.6), h = S.h; sit(S.t0 || (S.t0 = S.t), 0, 0); h.head.rotation.set(0.75 * u, 0.2, 0.3 * u, 'YXZ'); h.torso.rotation.z += 0.42 * u; for (const a of [h.armL, h.armR]) { a.shoulder.rotation.set(a.shoulder.rotation.x * (1 - u) + 0.05, 0, a.shoulder.rotation.z * (1 - u)); a.elbow.rotation.set(-0.35, 0, 0); } }
  const inCab = () => eye.z > -0.95;

  const K = {
    when: 'stop', force: null, get stage() { return S && S.stage; }, get state() { return S; }, get wall() { return wall; },
    ok: (e, i) => i >= 3 && e.kind === 'human' && !e.dark && !e.impostor && !e.back && !e.kept,
    /** No ordinary person left tonight: one of the others becomes one. */
    make(l, rng, taken = []) { const gap = (i, n) => taken.every((t) => Math.abs(t - i) >= n), all = l.filter((e, i) => i >= 3 && i < l.length - 1 && !e.event && !e.dark && !e.kept && !e.dud && !e.back && !e.impostor), many = all.filter((e) => e.kind === 'monster').length > 1, q = [3, 2, 1].map((n) => all.filter((e) => gap(l.indexOf(e), n) && (many || e.kind !== 'monster'))).find((x) => x.length) || [], e = q[Math.floor(rng() * q.length)]; if (!e) return null; e.kind = 'human'; e.impostor = false; e.def = HUMANS.find((d) => d.id === WHO[0]); if (e.seed == null) e.seed = 1; e.def = HUMANS.find((d) => d.id === WHO[e.seed % WHO.length]); return e; },
    plant(e) { if (!WHO.includes(e.def.id)) e.def = HUMANS.find((d) => d.id === WHO[e.seed % WHO.length]); },
    ready(e) {
      if (game.state !== 'opening' || game.doorT > 0.2 || !game.visitor || game.visitor.entered || e.floor !== game.floor) return false; const here = game.passengers.filter((p) => p.state !== 'leaving');
      if (!WHO.includes(game.visitor.def.id) || game.outage || here.length !== game.passengers.length || here.length > 3 || here.some((p) => p.crew && (p.crew.off || p.crew.dest >= game.floor)) || game.bodies.some((b) => !b.out)) { e.event = null; const l = game.schedule, i = l.indexOf(e), q = l.find((x, j) => j > i && !x.event && !x.eventDone && !x.dud && K.ok(x, j)); if (q) { q.event = 'help'; K.plant(q); } return false; }
      return true;
    },
    begin(e) {
      const rng = makeRng((e.seed ^ 0x4e1b) >>> 0); for (let i = 0; i < 4; i++) rng(); const roll = rng(), aboard = game.passengers.map((p) => p.def && p.def.id);
      if (aboard.includes(game.visitor.def.id)) { const free = WHO.filter((k) => !aboard.includes(k)), had = game.stats.humans; if (free.length) { game.clearVisitor(); game.spawnVisitor(HUMANS.find((d) => d.id === free[Math.floor(rng() * free.length)]), e.seed); game.stats.humans = had; } }
      const wrong = K.force != null ? K.force : times > 0 && roll < HELP.twist; times++; const V = game.visitor, h = V.inst.h; game.visitor = null; const hold = rng() < 0.5 ? -1 : 1;
      // a bare bit of wall, with nothing standing there or in front of it, and one of the hall's lamps right over him
      let side = rng() < 0.5 ? -1 : 1, z0 = -(7.6 + rng() * 1.6); const ray = new THREE.Raycaster(), g = game.corridor.group; g.updateMatrixWorld(true); const wide = (s, z) => { let m = 9; for (const y of [0.25, 0.75]) for (const q of [-0.45, 0, 0.45]) { ray.set(new THREE.Vector3(0, y, z + q), new THREE.Vector3(s, 0, 0)); ray.far = 3; const hit = ray.intersectObject(g, true).find((n) => { for (let o = n.object; o; o = o.parent) if (o === V.inst.object) return false; return true; }); m = Math.min(m, hit ? hit.distance : 9); } return m; }, clear = (s, z) => wide(s, z) > 1.12 && wide(s, z + 1.1) > 0.95; const seen = (s, z) => { const a = new THREE.Vector3(0, 1.6, -1.3), b = new THREE.Vector3(s * 0.7, 0.7, z).sub(a); ray.far = b.length() - 0.3; ray.set(a, b.normalize()); return !ray.intersectObject(g, true).some((n) => { for (let o = n.object; o; o = o.parent) if (o === V.inst.object) return false; return true; }); }; // (from the lift)
      let best = null, spare = null; for (let i = 0; i < 24 && !best; i++) { const s = i % 2 ? -side : side, z = z0 - Math.floor(i / 2) * 0.35; if (clear(s, z) && seen(s, z)) best = [s, z]; else if (clear(s, z)) spare = spare || [s, z]; } best = best || spare; if (best) [side, z0] = best;
      const lamp = game.corridor.lightSpecs[1]; lamp.z = z0 + 0.7; lamp.base *= 1.9;
      S = { v: V, o: V.inst.object, h, rng, wrong, side, z0, x0: side * 0.93, hold, limp: wrong ? -hold : hold, stage: 'call', t: 0, near: 0, lift: 0, line: 0, lineT: 0.9, ph: 0, go: 0, arm: 1, wave: 0 }; S.o.position.set(S.x0, 0, z0); if (wrong) h.face.frozen = true;
      if (V.react) V.react = null; sit(0, 1, 0);
    },
    /** What the feet may do out there. */
    get walk() { return !!S && game.doorT > 0.9 && game.state === 'open' && S.stage !== 'in'; },
    limit(x, z) { let l = 0.86; if (S && (S.stage === 'carry' || S.stage === 'turn')) l = 0.5; const way = (game.corridor && game.corridor.inWay) || []; let a = -l, b = l; for (const [s, q] of way) if (Math.abs(q - z) < 0.55) { if (s < 0) a = Math.max(a, -0.35); else b = Math.min(b, 0.35); } z = Math.max(COR.start - COR.len + 0.5, z); if (S && S.stage === 'call' && Math.hypot(x - S.x0, z - S.z0) < 0.6 && z < -3) { const d = Math.hypot(x - S.x0, z - S.z0) || 1; x = S.x0 + (x - S.x0) / d * 0.6; z = S.z0 + (z - S.z0) / d * 0.6; } return [clamp(x, a, b), z]; },
    /** He hangs on you (the phone's PUSH button). */
    get onYou() { return !!S && S.stage === 'turn'; }, push() { return !!S && throwOff(false); },
    targets() { if (!S) return []; if (S.stage === 'call' && Math.hypot(eye.x - S.x0, eye.z - S.z0) < 1.9) return [{ id: 'up', p: v.set(S.x0 - S.side * 0.2, 0.75, S.z0).clone(), r: 0.6 }]; if (S.stage === 'turn') return [{ id: 'off', p: S.o.getWorldPosition(new THREE.Vector3()).setY(1.35), r: 0.75, tall: 0.4 }]; return []; },
    act(id) { if (!S) return; if (id === 'up' && S.stage === 'call') pick(); else if (id === 'off') throwOff(false); },
    shoot(ray) {
      if (!S || S.fall || !['call', 'carry', 'turn'].includes(S.stage)) return false; const o = S.o.position; let best = 9; for (let y = S.stage === 'call' ? 0.3 : 0.8; y < (S.stage === 'call' ? 1.1 : 1.8); y += 0.2) best = Math.min(best, ray.distanceToPoint(v.set(o.x, y, o.z))); if (best > 0.3 || ray.direction.dot(v.set(o.x, 1, o.z).sub(ray.origin)) < 0) return false;
      if (S.stage === 'turn') return throwOff(true); const was = S.stage; if (S.wrong) { game.score.caught(); audio.shriek(at()); face(); } else { game.score.shot(); game.stats.lost++; audio.gasp(at()); } S.fall = 0.001; S.stage = 'dead'; game.drag = 1; if (was === 'carry') { S.x0 = clamp(S.px, -0.9, 0.9); S.z0 = S.pz; S.v0 *= 1.25; } return true;
    },
    press() {
      if (!S || S.stage === 'in') return false; see(); if (game.state !== 'open') return false; if (!inCab() || S.stage === 'carry' || S.stage === 'turn' || S.stage === 'lift') { audio.buzz(); return true; }
      if (S.stage === 'call') { if (S.wrong) { game.score.keptOut(8); game.stats.blocked++; } else { game.score.refused(); game.stats.leftBehind++; } S.stage = 'shut'; S.late = 0; talk(tr('NO! PLEASE! COME BACK!', '¡NO! ¡POR FAVOR! ¡REGRÉSATE!'), 1.6); } return false;
    },
    update(dt) {
      if (!S || !['opening', 'open', 'closing'].includes(game.state)) return true; S.t += dt; see(); const d = Math.hypot(eye.x - S.x0, eye.z - S.z0); if (game.state === 'open') { game.stateT = Math.min(game.stateT, 1); game.autoCloseAt = null; } game.hallWalk = K.walk || eye.z < -0.95;
      const st = S.stage;
      if (st === 'call' || st === 'shut') {
        S.lineT -= game.doorT > 0.4 ? dt : 0; const L = [tr('HELP ME! OVER HERE!', '¡AYÚDAME! ¡ACÁ!'), tr('I CAN NOT WALK.', 'NO PUEDO CAMINAR.'), tr('PLEASE. BEFORE IT COMES BACK.', 'POR FAVOR. ANTES DE QUE REGRESE.'), tr('DO NOT LEAVE ME HERE.', 'NO ME DEJES AQUÍ.')];
        if (st === 'call' && S.lineT <= 0 && d > 1.4) { talk(L[S.line % 4], 1.8); S.line++; S.lineT = 5 + S.rng() * 1.6; S.wave = 1; if (S.line === 1) ctx.ahead(tr('GO AND HELP. OR CLOSE.', 'VE A AYUDAR. O CIERRA.')); if (S.line === 2) ctx.hush(); }
        const want = Math.atan2(eye.x - S.x0, eye.z - S.z0) + S.side * Math.PI / 2; S.look = (S.look || 0) + (clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.35, 1.35) - (S.look || 0)) * Math.min(1, dt * 4); S.wave += (((S.lineT > 2.6 || st === 'shut') && d > 1.3 ? 1 : d < 2 ? 0.55 : 0) - S.wave) * Math.min(1, dt * 4); sit(S.t, S.wave, S.look);
        if (st === 'call' && d < 1.05) { S.near += dt; if (S.near > 0.7) pick(); } else S.near = 0; if (st === 'shut') { if (game.doorT <= 0) return true; }
      } else if (st === 'lift') {
        S.lift += dt; const u = ease(S.lift / 1.25); blend(u, () => sit(S.t, 0.5 * (1 - u), S.look || 0), () => walk(dt, false)); if (S.lift > 1.25) { S.stage = 'carry'; talk(tr('THANK YOU. THANK YOU.', 'GRACIAS. GRACIAS.'), 1.2, 'calm'); } if (dark(dt)) return taken();
      } else if (st === 'carry') {
        walk(dt, true); if (dark(dt)) return taken();
        if (S.wrong && eye.z > Math.max(-5.6, S.z0 * 0.58)) { S.stage = 'turn'; S.turn = 0; game.drag = 0.12; S.next += 1.2; audio.heartbeat(0.9); }
        else if (!S.wrong && inCab()) board();
      } else if (st === 'turn') {
        S.turn += dt; walk(dt, false); const u = ease((S.turn - 0.45) / 0.5), a = Math.atan2(eye.x - S.px, eye.z - S.pz) - S.ry; S.h.head.rotation.set(0.05, Math.atan2(Math.sin(a), Math.cos(a)) * u, 0.25 * u * -S.arm, 'YXZ'); if (S.turn > 0.45 && !S.shown) { S.shown = true; face(); talk(tr('MY LEG DOES NOT HURT ANY MORE.', 'YA NO ME DUELE LA PIERNA.'), 1.4, 'calm'); game.flicker(0.3, 0.7); haptics.play('jam'); ctx.ahead(tr('PUSH! PUSH!', '¡EMPUJA! ¡EMPUJA!'), true); game.fearPulse = 0.5; }
        S.fast = 0.35; if (S.turn > HELP.shake) { ctx.hush(); game.lost = true; S.left = true; wall.visible = false; S.lamps.forEach((q, i) => { q.base = S.base[i] * 1.3; }); const o = S.o, p = o.position.clone(); o.removeFromParent(); const h = S.h; game.attackFrom({ name: 'The one you carried', hint: 'It held one leg and limped on the other. When it turns, push it off you and run.' }, { object: o, h, update(t, s) { idlePose(h, 0); h.head.rotation.set(0.1, 0, 0.3 * Math.sin((s.scareT || 0) * 14), 'YXZ'); for (const [q, m] of [[h.armL, -1], [h.armR, 1]]) { q.shoulder.rotation.set(-1.5, 0, m * 0.3); q.elbow.rotation.x = -0.3; } } }, p); return true; }
        if (dark(dt)) return taken();
      } else if (st === 'run' || st === 'dead') { if (st === 'run') fall(dt); else limp(dt); if (S.lamps ? dark(dt) : false) return taken(); if (game.state === 'closing' && game.doorT <= 0) { slams(); return true; } if (!S.lamps && st === 'dead' && inCab()) game.stateT = Math.max(game.stateT, 0); }
      else if (st === 'in') { if (dark(dt)) return taken(); if (game.state === 'closing' && game.doorT <= 0) { slams(); return true; } }
      return false;
    },
    end() { if (!S) return; if (S.stage !== 'in') leaveHim(); if (!game.lost) game.hallWalk = false; game.drag = 1; audio.setPresence(0); const at = S; S = null; gone = at.lamps ? { c: game.corridor } : null; if (!gone) wall.visible = false; ctx.hush(); },
    reset() { S = null; times = 0; gone = null; wall.visible = false; game.hallWalk = false; game.drag = 1; game.lost = false; },
    /** The dark goes up with its storey. */
    frame() { if (!gone) return; if (game.corridor !== gone.c || game.travel > 3 || ['intro', 'gameover', 'jumpscare', 'hub'].includes(game.state)) { gone = null; wall.visible = false; wall.position.y = 0; } else wall.position.y = gone.c.group.position.y; },
    robot() { if (S && S.stage === 'call' && game.state === 'open' && S.t > 2) game.pressClose(); },
  };
  let gone = null;
  function pick() { S.stage = 'lift'; S.lift = 0; ctx.hush(); game.drag = HELP.carry; S.px = S.x0; S.pz = S.z0; S.ry = S.o.rotation.y; const r = (S.x0 - eye.x) * -dir.z + (S.z0 - eye.z) * dir.x; S.arm = r >= 0 ? 1 : -1; sfx.strain(at()); haptics.play('strain', 'both'); startDark(); }
  function board() {
    const V = S.v; S.stage = 'in'; S.left = true; V.x = S.o.position.x; V.z = S.o.position.z; V.impostor = false; V.shown = S.o.position.clone(); V.shownRy = S.o.rotation.y; V.walkPhase = S.ph; game.visitor = V; game.boardPassenger(V); game.autoCloseAt = null; game.drag = 1; game.score.bonus(HELP.bonus); const p = game.passengers[game.passengers.length - 1]; if (p.crew) { p.crew.tellIn = 8; } talk(tr('SHUT IT! SHUT IT!', '¡CIERRA! ¡CIERRA!'), 1.4);
  }
  function slams() { for (let i = 0; i < 3; i++) audio.later(() => { audio.bang(v.set(i % 2 ? 0.3 : -0.3, 1.5, -1.1)); game.doorShake = 0.45; game.fearPulse = 0.6; haptics.play('shutHard'); }, 250 + i * 430); }
  return K;
}
