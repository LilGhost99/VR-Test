// Four things that make you despair of the elevator. Kinds of cabin event, see events.js (KINDS) and HANDOFF.md.
//   bounce  you shut the doors on a monster, and half way they come open again: it has its fingers in. Press CLOSE again (once or twice).
//   panic   somebody aboard loses their nerve and hits OPEN while you shut the doors. Three times at most; one shove and they stop.
//           Nobody of that kind aboard: a bounce instead.
//   still   the cabin stops between floors, something walks on the roof and listens. Do not move: turning, walking, waving your hands
//           and pressing things is noise. Too much of it and it comes in.
//   loop    you ride down, and it is the floor you just left: same hall, same number, same thing at the end of it. Closer.
//           plant() makes the next stop (from night 5 maybe the next two) a copy of a monster's stop.
// None of it says who is what before you have decided: bounce and panic start once the doors are closing on a monster.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { sfx } from '../sfx_events.js';
import { how, tr } from '../platform.js';

export const DESPAIR = {
  wide: 0.85, at: { bounce: 0.5, panic: 0.6 }, again: 0.45, twice: 0.4, shots: 3, // how far the doors come open; where they stop; a second time; times they hit OPEN
  near: { bounce: 6, panic: 9 },            // s with it standing at the open doors before it is too late
  listen: [6.5, 8.5], grace: 1.1, warn: 0.4, // still: s it listens; s before it counts; when it notices
  close: [-3.9, -2.9],                      // loop: how far away it starts the first time and the second
};
const R = (a, b) => a + Math.random() * (b - a), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export function create(ctx) {
  const { game, elev, hands, haptics, camera, vr, ahead, hush, lerpRate, attack, riding, fingers } = ctx, v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const it = () => { const w = game.visitor; return w && w.def.kind === 'monster' && w.phase === 'rejected' ? w : null; };

  // ================================================================ the doors come open again
  let D = null; // { who: 'bounce' | 'panic', n, max, near, p, saved }
  const arms = (p) => { const h = p.inst.h; return h && h.armL && h.armR && h.torso ? h : null; };
  function hysteric() {
    const c = game.passengers.filter((p) => p.state === 'standing' && !p.impostor && !p.unmasked && !p.caught && p.crew && !p.crew.act && !p.crew.cower && !(p.crew.off && p.crew.off.t > 0) && arms(p));
    c.sort((a, b) => (b.crew.temper === 'panicky') - (a.crew.temper === 'panicky') || b.x - a.x); return c[0] || null;
  }
  /** Nobody aboard who could do it: it waits for a later stop, as long as there is one. */
  function aboard(e) { if (game.state !== 'closing' || hysteric()) return true; const s = game.schedule, i = s.indexOf(e), n = s.find((q, k) => k > i && !q.event && !q.kept && !q.of && q.kind === 'monster' && !q.dark); if (!n) return true; e.event = null; n.event = 'panic'; return false; }
  const button = (out) => elev.closeHit.getWorldPosition(out);
  function open() { // the doors come back
    game.doorTarget = DESPAIR.wide; D.n++; D.wait = 0.4; game.doorShake = 0.3; audio.door(0.8); haptics.play('jam');
    if (D.who === 'bounce') { sfx.jam(v.set(0, 1.4, -1)); elev.doorL.add(fingers); fingers.position.set(0.285, 1.32, 0); fingers.visible = true; } else { audio.click(); if (D.p && ctx.crew) ctx.crew.say(D.p.inst, D.n === 1 ? tr('OPEN IT! LET ME OUT!', 'ABRE! DEJAME SALIR!') : D.n === 2 ? tr('I WANT OUT!', 'QUIERO SALIR!') : tr('PLEASE! OPEN!', 'POR FAVOR! ABRE!'), { mood: 'scared', hold: 1 }); audio.gasp(D.p ? D.p.inst.object.position : v); }
    audio.heartbeat(0.8); game.fearPulse = Math.max(game.fearPulse || 0, 0.6);
    ahead(D.who === 'panic' ? (D.n === 1 ? tr('STOP THEM! CLOSE AGAIN!', 'EMPUJALO! CIERRA OTRA VEZ!') : tr('CLOSE AGAIN!', 'CIERRA OTRA VEZ!')) : tr('AGAIN! CLOSE!', 'OTRA VEZ! CIERRA!'));
  }
  function letGo(line) { const p = D && D.p; if (!p) return; if (p.crew) p.crew.act = null; if (line && ctx.crew && game.passengers.includes(p)) ctx.crew.say(p.inst, line, { mood: 'scared' }); D.p = null; }
  function undo() { if (!D || !D.saved) return; for (const [j, x, y, z] of D.saved) j.rotation.set(x, y, z); D.saved = null; }
  const doors = (who) => ({
    when: 'stop', ok: (e, i) => i >= 2 && e.kind === 'monster' && !e.dark,
    ready: (e) => (who === 'panic' && !aboard(e) ? false : true) && game.state === 'closing' && game.doorTarget === 0 && game.doorT <= DESPAIR.at[who] && game.doorT > 0.2 && !!it(),
    begin() {
      const p = who === 'panic' ? hysteric() : null; D = { who: p ? 'panic' : 'bounce', n: 0, near: 0, wait: 0, t: 0, p, saved: null }; D.max = p ? DESPAIR.shots : Math.random() < DESPAIR.twice ? 2 : 1; D.near = 0; D.shutting = false;
      if (p) { button(v); D.to = [v.x - 0.2, v.z + 0.42]; p.crew.act = { at: [D.to[0], D.to[1], false, Math.atan2(v.x - D.to[0], v.z - D.to[1])], yaw: Math.atan2(v.x - D.to[0], v.z - D.to[1]) }; }
      open();
    },
    /** CLOSE. */
    press() { if (!D) return false; if (!D.shutting) { D.shutting = true; audio.click(); audio.door(0.9); game.doorTarget = 0; fingers.visible = false; if (D.who === 'bounce') { sfx.crunch(v.set(0, 1.3, -1.05)); } } return true; },
    before: undo,
    update(dt) {
      if (game.state !== 'closing') return true; const w = it(); D.t += dt; D.wait -= dt; const p = D.p;
      if (p && (!game.passengers.includes(p) || p.state !== 'standing')) letGo();
      if (D.p && game.shoved && game.shoved(D.p)) { D.max = D.n; letGo(tr('SORRY... SORRY...', 'PERDON... PERDON...')); hush(); ahead(tr('NOW CLOSE!', 'AHORA CIERRA!')); }
      if (D.p) { // at the buttons, quicker than anybody walks, an arm out
        const dx = D.to[0] - p.x, dz = D.to[1] - p.z, d = Math.hypot(dx, dz), q = Math.min(d, dt * 1.5); if (d > 0.02) { p.x += dx / d * q; p.z += dz / d * q; } const h = arms(p), a = full(h.armR) ? h.armL : h.armR, k = clamp(1.2 - d * 1.6), hit = clamp(1 - Math.abs(D.wait - 0.2) * 5);
        D.saved = [a.shoulder, a.elbow, h.torso, h.head].map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); a.shoulder.rotation.x += (-1.5 - 0.15 * hit - a.shoulder.rotation.x) * k; a.shoulder.rotation.z *= 1 - k; a.elbow.rotation.x += (-0.5 + 0.35 * hit - a.elbow.rotation.x) * k; h.torso.rotation.x += 0.1 * k; h.torso.rotation.z += Math.sin(D.t * 23) * 0.02; h.head.rotation.x += Math.sin(D.t * 31) * 0.03;
      }
      if (fingers.visible) fingers.position.y = 1.32 + Math.sin(D.t * 7) * 0.008;
      if (game.doorT <= 0) { game.stateT = 1.1; game.doorShake = 0.35; haptics.play('shutHard'); sfx.shut(v.set(0, 1.3, -1)); return true; }
      if (!w) { game.doorTarget = 0; D.shutting = true; return false; } // (gone or down: nothing in the way)
      if (D.shutting) { if (D.n < D.max && game.doorT <= DESPAIR.again && (D.who === 'bounce' || (D.p && Math.hypot(D.to[0] - p.x, D.to[1] - p.z) < 0.35))) { D.shutting = false; open(); } }
      else if (!w.hurt && w.z > -2.6) { const was = D.near; D.near += dt; if (was < 2.5 && D.near >= 2.5) { audio.heartbeat(0.9); game.flicker(0.3, 0.7); } if (D.near > DESPAIR.near[D.who]) { game.doorTarget = 1; hush(); game.jumpscare(); return true; } }
      return false;
    },
    robot() { if (D && !D.shutting && D.t > 0.5 && game.doorT > 0.8) game.pressClose(); },
    end() { undo(); letGo(); fingers.visible = false; fingers.removeFromParent(); if (game.state === 'closing') game.doorTarget = 0; D = null; },
    get info() { return D; },
  });
  const full = (a) => !!(a.gripping || a.gripPalm);

  // ================================================================ it is listening
  const Q = new THREE.Quaternion(); let S = null;
  /** How much noise you are making, 0 none .. 1+ a lot. */
  function stir(dt) {
    camera.getWorldPosition(v); camera.getWorldQuaternion(Q); let n = 0; const L = S.last;
    if (L) { const sp = v.distanceTo(L.p) / dt, w = 2 * Math.acos(clamp(Math.abs(Q.dot(L.q)))) / dt; n = vr() ? Math.max((sp - 0.22) / 0.5, (w - 0.9) / 1.6) : Math.max((sp - 0.05) / 0.5, (w - 0.22) / 0.9); }
    const H = {}; if (vr()) for (const s of ['left', 'right']) { const p = (hands.rawPalm || hands.palm)(s, v2); H[s] = p ? p.clone() : null; if (p && L && L.h[s]) n = Math.max(n, (p.distanceTo(L.h[s]) / dt - 0.45) / 1.1); }
    S.last = { p: v.clone(), q: Q.clone(), h: H }; S.n += (clamp(n, 0, 1.6) - S.n) * Math.min(1, dt * 9); return S.n < 0.06 ? 0 : S.n;
  }
  const above = (x, z) => new THREE.Vector3(x, 2.65, z);
  function noise(k) { if (S && S.stage === 'listen' && S.t > DESPAIR.grace) S.heard += k; }
  const still = {
    when: 'ride', ok: (e, i) => i >= 3 && !e.dark, ready: () => riding(0.9),
    begin() { S = { stage: 'stop', t: 0, i: 0, heard: 0, n: 0, last: null, warned: false, T: R(...DESPAIR.listen), bang: R(2.6, 4) }; sfx.stop(); audio.setMoving(false); game.flicker(0.5, 0.9); haptics.play('jam'); game.doorShake = 0.2; game.fearPulse = 0.5; },
    press() { noise(0.45); audio.click(); return true; }, shoot() { noise(1); return false; },
    update(dt) {
      if (game.state !== 'descending') return true; S.t += dt; const n = stir(dt);
      lerpRate(dt, S.stage === 'done' && S.t > 1.2 ? 1 : 0, 3); const dim = S.stage === 'done' ? Math.max(0, 1 - S.t) : Math.min(1, S.stage === 'stop' ? S.t / 0.9 : 1); game.setPower(1 - 0.72 * dim);
      if (S.stage === 'stop') { // from the back wall to right over your head
        const at = [1.0, 1.55, 2.05, 2.6]; if (S.i < at.length && S.t > at[S.i]) { sfx.roofStep(above(0.35 - S.i * 0.12, 1 - S.i * 0.3)); game.doorShake = Math.max(game.doorShake || 0, 0.1); haptics.play('touch', 'both'); S.i++; }
        if (S.i === 1 && !S.told) { S.told = true; ahead(tr("DON'T MOVE", 'NO TE MUEVAS')); }
        if (S.t > 3) { S.stage = 'listen'; S.t = 0; S.breath = 0.6; }
      } else if (S.stage === 'listen') {
        if (S.t > DESPAIR.grace) S.heard = Math.max(0, S.heard + (n > 0 ? n * 0.95 : -0.05) * dt);
        S.breath -= dt; if (S.breath < 0) { S.breath = 2.3; audio.breath(above(R(-0.2, 0.2), 0.2)); if (S.t > 2.5) hush(); }
        S.beat = (S.beat || 0) - dt; if (S.beat < 0) { S.beat = 1.15 - 0.5 * clamp(S.heard); audio.heartbeat(0.35 + 0.5 * clamp(S.heard)); }
        if (S.bang && S.t > S.bang) { S.bang = 0; sfx.roofStep(above(0, 0.1), 1.3); game.doorShake = 0.25; haptics.play('jam'); } // (it wants to know whether you jump)
        if (S.heard > DESPAIR.warn && !S.warned) { S.warned = true; ahead(tr('IT HEARD YOU. STILL!', 'TE OYO. QUIETO!')); sfx.rattle(above(0, 0.2)); audio.growl(above(0, 0.2), 1); game.flicker(0.25, 0.6); }
        if (S.heard >= 1) { S.stage = 'over'; attack('The one that listens', 'You moved while it was right above you.', new THREE.Vector3(0, 0.4, 0.75)); return true; }
        if (S.t > S.T) { S.stage = 'done'; S.t = 0; hush(); for (let i = 0; i < 4; i++) audio.later(() => sfx.roofStep(above(i * 0.45, 0.2 - i * 0.3), 0.8 - i * 0.17), 150 + i * 260); audio.later(() => audio.setMoving(true), 1300); }
      } else if (ctx.events.rate > 0.97) return true;
      return false;
    },
    robot() { /* a sensible player does nothing at all */ },
    end() { if (!game.outage) game.setPower(1); S = null; }, get info() { return S; },
  };

  // ================================================================ the same floor
  const free = (q) => q && !q.event && !q.dark && !q.back && !q.kept && !(q.kind === 'human' && q.impostor);
  function copy(from, to, level) { Object.assign(to, { repeat: from.repeat || from.floor, of: from, level, theme: from.theme, seed: from.seed, def: from.def, kind: 'monster', impostor: false }); }
  let W = null;
  const loop = {
    when: 'stop',
    ok(e, i) { const s = game.schedule || [], k = s.indexOf(e), p = s[k - 1]; return i >= 3 && k > 0 && !e.dark && !e.back && !(e.kind === 'human' && e.impostor) && (e.of ? e.of === p : !!p && p.kind === 'monster' && !p.back && !p.of && (!p.event || p.event === 'door')); },
    /** The stop picked for it becomes the one before it again. */
    plant(e, schedule) { const i = schedule.indexOf(e), p = schedule[i - 1]; if (!p || p.kind !== 'monster') return; p.kept = true; copy(p, e, 0); const n = schedule[i + 1]; if (game.night >= 5 && i + 1 < schedule.length - 1 && free(n) && n.kind !== 'human') { copy(e, n, 1); n.event = 'loop'; n.extra = true; } },
    ready: (e) => !!e.of && game.state === 'open' && game.doorT > 0.9 && !!game.visitor,
    begin(e) { W = { t: 0, e, said: false }; game.flicker(0.5, 0.8); audio.lightPop(); audio.setDread(0.6); },
    update(dt) {
      W.t += dt; if (!W.said && W.t > 0.7) { W.said = true; const p = game.passengers.find((q) => q.state === 'standing' && !q.impostor && q.crew); if (p && ctx.crew) ctx.crew.say(p.inst, W.e.level ? tr('AGAIN?! NO! NO!', 'OTRA VEZ?! NO! NO!') : tr('WE WERE JUST HERE', 'YA PASAMOS POR AQUI'), { mood: 'scared' }); }
      return W.t > 1.6 || game.state !== 'open';
    },
    robot() {}, end() { W = null; },
  };
  return { bounce: doors('bounce'), panic: doors('panic'), still, loop };
}
