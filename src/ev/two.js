// Two people come at once. A kind of cabin event, see events.js (KINDS) and HANDOFF.md.
//
// NOTES
//   Two figures run down the hall at the open doors, one after the other. There is time for one.
//   normal   a person in front (looks back, waves, trips once), a monster behind. Let the person in, then CLOSE: the monster is
//            in the doorway TWO.margin seconds later. CLOSE too early: the person hammers on the glass until it gets there (doom).
//   twist    about one in four, never the first time in a run. What runs in front only looks like a person: bolt upright, arms
//            hanging, head on one side, grinning, never looks back. The person behind yells that it is not one of theirs. Shut it
//            out (they run for it), or shoot it (it dies like any impostor in the hall) and let the person in.
//   game.visitor = the one in front, moved by main.js updateVisitor (v.run = m/s, v.cad = leg rate, v.rig = pose on top,
//   v.sure = too late to shut on them past this z, the press counts as soon as they are in: v.pressed).
//   game.second = the one behind, moved by drive() here, until the first is in / dead / at the glass; then it is game.visitor.
//   Whoever is still out there when the event is over (somebody running for it) is moved by frame() and rides away with the storey.
//   The haze thins and the far lamps come up a little while it is on (frame()), corridor.inWay keeps the runners off open side doors.
//   Moved to a later stop when it can't be here: full cabin, somebody aboard gets off here, impostor / returning / dark stop.
import { makeRng } from '../psx.js';
import { tr } from '../platform.js';
import { MONSTERS, HUMANS } from '../visitors/registry.js';
import { walkCycle, idlePose, drawHumanFace } from '../humanoid.js';
import { sfx as crewSfx } from '../sfx_crew.js';
import { sfx as evSfx } from '../sfx_events.js';
import { voice } from '../sfx_touch.js';
import * as THREE from 'three';

export const TWO = {
  margin: [1.15, 1.75],   // s between "they are in" and "it is in the doorway" (CLOSE does nothing from then on)
  run: 2.9, wrongRun: 2.45, inside: 1.9, // m/s: the person, the wrong one, crossing the threshold
  start: -16.8,           // where the first one starts running
  sure: -2.3,             // a press from here on waits until the person is in
  twist: 0.25, bonus: 150,
};
const WIDE = 0.42; // how far off the middle line they run, one on each side: both can be seen
const RUNNERS = ['commuter', 'salaryman', 'night-dog', 'schoolgirl', 'worker', 'hoodie', 'nurse', 'phone-guy']; // (nobody with a cane or a limp)
const CHASERS = ['smiler', 'tall-man', 'spider-arms', 'hollow', 'backknees'];                                  // legs, and as fast as they are told
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const toward = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));

const sfx = {
  cry(p, pitch = 1) { const f = 300 * pitch; voice(p, { contour: [[0, f], [0.08, f * 1.5], [0.3, f * 1.35], [0.42, f * 0.9]], v0: [820, 1400], v1: [640, 1150], gain: 1.6, rough: 80, breath: 0.35 }); },
  pant(p) { if (!audio.ready) return; const o = audio.at(p, 0.7, 2), t = audio.now; audio._noise(o, t, 0.16, { type: 'bandpass', f: 1500, f2: 900, q: 1.4, a: 0.05, vol: 0.8 }); audio._noise(o, t + 0.2, 0.2, { type: 'bandpass', f: 800, f2: 500, q: 1.4, a: 0.04, vol: 1 }); },
  slap(p, k) { if (!audio.ready) return; const o = audio.at(p, k, 2), t = audio.now; audio._noise(o, t, 0.1, { f: 520, f2: 160, a: 0.002, vol: 1 }); audio._tone(o, t, 0.12, { f: 96, f2: 48, a: 0.002, vol: 0.5 }); },
  throat(p) { if (!audio.ready) return; const o = audio.at(p, 1.2, 3), t = audio.now; audio._tone(o, t, 0.9, { type: 'sawtooth', f: 74, f2: 46, a: 0.12, vol: 0.3 }); for (let i = 0; i < 8; i++) audio._noise(o, t + i * 0.09, 0.07, { type: 'bandpass', f: 380 + (i % 3) * 70, q: 6, a: 0.004, vol: 0.9 }); },
};
let audio; // (from ctx: the same object everywhere)

/** Scared stiff: brows up, mouth open, whatever expression the body asks for. Returns what takes it off again. */
export function terror(f) {
  const human = f.human, over = f.overlay;
  f.overlay = (g, w, h, x) => { if (over) over(g, w, h, x); const m = w / 2; g.fillStyle = '#2a0f0c'; g.fillRect(m - 2, 26, 5, 4); g.fillStyle = '#8a4238'; g.fillRect(m - 1, 29, 3, 1); g.fillStyle = '#c9c0a0'; g.fillRect(m - 1, 26, 3, 1); };
  f.human = function (x = {}) { human.call(this, { ...x, half: false, wide: true, mood: 'worried' }); }; f.human();
  return () => { f.human = human; f.overlay = over; f.human(); };
}
/** Eyes that never shut and a grin that is much too long. */
function grin(g, w) {
  const m = w / 2, p = (c, ...r) => { g.fillStyle = c; g.fillRect(...r); };
  for (const x of [m - 8, m + 3]) { p('#cfc7a6', x, 14, 5, 5); p('#15110d', x + 2, 16, 1, 1); p('#3a2018', x, 13, 5, 1); }
  for (let i = -8; i < 8; i++) { const y = 28 - Math.round(((i + 0.5) / 8) ** 2 * 5); p('#1a0a08', m + i, y, 1, 3); if (i % 2) p('#d3cba8', m + i, y + 1, 1, 1); }
}

/** A pose on top of whatever the body does by itself. undo() takes it off before the next frame. */
class Rig {
  constructor(h, mode) { this.h = h; this.mode = mode; this.w = 1; this.want = 1; this.t = 0; this.back = 0; this.side = 1; this.wave = 0; this.trip = 0; this.fright = 0; this.point = 0; this.saved = null; this.arm = h.armL.gripping || h.armL.gripPalm ? h.armR : h.armL; }
  undo() { const s = this.saved; if (!s) return; this.saved = null; for (const [j, x, y, z] of s) j.rotation.set(x, y, z); this.h.hips.position.y = this.y; }
  pose(dt, ph) {
    this.undo(); const h = this.h; this.t += dt; this.w = toward(this.w, this.want, dt * 2.6); if (!h.legL) return;
    const hunt = this.mode === 'hunt', wrong = this.mode === 'wrong', t = this.t, w = ease(this.w), s = Math.sin(ph), c = Math.cos(ph);
    const js = [h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.torso, h.head, h.legL.hip, h.legL.knee, h.legL.foot, h.legR.hip, h.legR.knee, h.legR.foot, h.hips];
    this.saved = js.map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); this.y = h.hips.position.y;
    if (w < 0.004 && this.fright < 0.004) return;
    const set = (j, x, y, z, k = w) => { j.rotation.x += (x - j.rotation.x) * k; j.rotation.y += (y - j.rotation.y) * k; j.rotation.z += (z - j.rotation.z) * k; };
    const trip = Math.sin(Math.min(1, this.trip) * Math.PI), wind = Math.sin(t * 17);
    if (hunt) { // both arms out for the one in front, low, head up, great long strides (whichever way its knees go)
      for (const [L, q, d] of [[h.legL, s, c], [h.legR, -s, -c]]) { const rev = L.knee.rotation.x < -0.02 || this.rev; if (rev) this.rev = true; set(L.hip, q * 0.82 - 0.2, 0, 0); set(L.knee, rev ? -0.3 - Math.max(0, -d) * 1.15 : 0.22 + Math.max(0, -d) * 1.1, 0, 0); set(L.foot, clamp(-q * 0.35, -0.4, 0.4), 0, 0); }
      h.hips.position.y += (0.9 + (1 - Math.abs(c)) * 0.06 - h.hips.position.y) * w;
      set(h.torso, 0.34 + 0.04 * Math.abs(c), s * 0.16, 0); set(h.head, -0.3, 0, Math.sin(t * 7.3) * 0.1);
      for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { set(a.shoulder, -1.75 + m * s * 0.35, 0, -m * 0.3); set(a.elbow, -0.3 - (m * s + 1) * 0.3, 0, 0); }
      return;
    }
    const leg = (L, q, d) => { // q: this leg's sine, d: its cosine (< 0 = swinging forward)
      if (wrong) { set(L.hip, q * 0.72 - 0.06, 0, 0); set(L.knee, 0.05 + Math.max(0, -d) * 0.42, 0, 0); set(L.foot, -q * 0.15, 0, 0); return; }
      set(L.hip, q * 0.78 - 0.2 - trip * 0.35, 0, 0); set(L.knee, 0.3 + Math.max(0, -d) * 1.25 + trip * 0.55, 0, 0); set(L.foot, clamp(-q * 0.35 - Math.max(0, -d) * 0.3, -0.5, 0.4), 0, 0);
    };
    leg(h.legL, s, c); leg(h.legR, -s, -c);
    if (wrong) { // nothing above the hips knows that it is running
      set(h.torso, -0.05, 0, 0); set(h.head, 0.04, 0, 0.36); set(h.hips, 0, 0, 0); h.hips.position.y += (0.93 - h.hips.position.y) * w;
      for (const [a, m] of [[h.armL, -1], [h.armR, 1]]) { set(a.shoulder, 0.1, 0, 0.05 * m); set(a.elbow, 0, 0, 0); }
      return;
    }
    const b = ease(this.back) * this.side, wv = ease(this.wave), pt = ease(this.point);
    h.hips.position.y += (0.915 + (1 - Math.abs(c)) * 0.055 - trip * 0.17 - h.hips.position.y) * w;
    set(h.hips, 0.04, -s * 0.12, c * 0.03); set(h.torso, 0.2 + trip * 0.62, s * 0.2 + b * 0.45, trip * 0.12 * this.side); set(h.head, -0.12 - trip * 0.45, b * 1.15, 0);
    for (const [a, m, q] of [[h.armL, 1, -s], [h.armR, -1, s]]) {
      const up = a === this.arm ? wv : 0, p = a === this.arm ? 0 : pt;
      let x = q * 0.85 - 0.1, e = -1.55 - Math.max(0, -q) * 0.2, z = -0.1 * m;
      x += (-1.7 + wind * m * 0.55 - x) * trip; e += (-0.5 - e) * trip; z += (-0.5 * m - z) * trip;  // arms out to catch the fall
      x += (-2.75 - x) * up; e += (-0.35 - e) * up; z += (Math.sin(t * 12) * 0.32 - z) * up;            // over here!
      x += (-1.45 + Math.sin(t * 13) * 0.1 - x) * p; e += (-0.08 - e) * p; z += (0 - z) * p;           // that one!
      set(a.shoulder, x, 0, z); set(a.elbow, e, 0, 0);
    }
    if (this.fright > 0) { // it is here
      const k = ease(this.fright);
      for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { set(a.shoulder, -2.2 + m * 0.15 + Math.sin(t * 43 + m) * 0.05, 0, -0.3 * m, k); set(a.elbow, -0.95, 0, 0, k); }
      set(h.torso, -0.2, 0, 0, k); set(h.head, -0.2 + Math.sin(t * 39) * 0.03, 0, 0, k); for (const L of [h.legL, h.legR]) { set(L.hip, -0.12, 0, 0, k); set(L.knee, 0.33, 0, 0, k); }
    }
  }
}

export function create(ctx) {
  audio = ctx.audio; const { game } = ctx, _b = new THREE.Box3();
  let n = 0, told = false;          // this run: times it happened, the plate was shown
  let S = null;                     // what is going on
  let lead = null;                  // shut out and coming at the doors: kept clear of what stands in the hall
  let gone = null;                  // somebody still running about out there after the event
  const FOG = { usual: ctx.scene.fog.density, two: 0.05 }; let haze = FOG.usual;
  const inside = [];                // came in running: slowing down to a walk
  const quietCrew = () => !ctx.crew || !ctx.crew.on || (game.devRun ? game.devRun.crew === 'none' : game.features.crew === 'off');
  const talk = (v, text, hold = 1.3) => { if (!quietCrew()) ctx.crew.say(v.inst, text, { mood: 'scared', hold, up: v.z < -1.5 ? 0.22 : 0 }); else { ctx.ahead(text, true); S.hush = 2.2; } };
  const at = (v) => v.inst.object.getWorldPosition(new THREE.Vector3()).setY(1.4);
  const pitchOf = (v) => (v.inst.h ? clamp(1 + (1.02 - v.inst.h.height / 1.72) * 5, 0.9, 1.6) : 1);
  const cadence = (run) => (6.2 + run * 1.5) / Math.max(0.3, run); // main.js: walkPhase += run * cad * dt

  // ---------------------------------------------------------------- the one behind
  function drive(v, dt) {
    const inst = v.inst, o = inst.object;
    if (v.hurt && game.updateHurt(v, dt)) return;
    if (v.rig) v.rig.undo();
    v.t += dt; v.phaseT += dt; v.moving = Math.abs(v.vel) > 0.05; v.moveSpeed = Math.abs(v.vel); v.z += v.vel * dt;
    if (!inst.ownsTransform) { o.position.z = v.z; o.position.x = v.x; if (v.yaw != null) { const d = v.yaw - o.rotation.y; o.rotation.y += clamp(d, -dt * 7, dt * 7) * Math.min(1, 0.35 + Math.abs(d)); } }
    if (v.moving) { v.walkPhase += dt * v.moveSpeed * cadence(v.moveSpeed); const i = Math.floor(v.walkPhase / Math.PI); if (i !== v.lastStep) { v.lastStep = i; foot(v); } }
    if (inst.h && inst.gait !== 'custom') { if (v.moving) walkCycle(inst.h, v.walkPhase, Math.min(1, v.moveSpeed)); else idlePose(inst.h, v.t); }
    try { inst.update && inst.update(dt, game.sInfo(v)); } catch (e) { console.error(e); }
    if (v.rig) { if (v.rig.mode !== 'hunt') v.rig.want = Math.min(1, v.moveSpeed / 1.8); v.rig.pose(dt, v.walkPhase); }
    game.keepContinuous(v, dt); game.doorCollide(v); v.shown.copy(o.position); v.shownRy = o.rotation.y;
  }
  const foot = (v) => sfx.slap(v.inst.object.getWorldPosition(new THREE.Vector3()), v.def.kind === 'monster' ? 1.1 : 0.7);

  // ---------------------------------------------------------------- getting it started
  const pickDef = (rng, all, ids, first, not = []) => (first && ids.includes(first.id) ? first : ((l) => l[Math.floor(rng() * l.length)])(((l) => (l.length ? l : all.filter((d) => ids.includes(d.id))))(all.filter((d) => ids.includes(d.id) && !not.includes(d.id)))));
  function place(v, z, x) { v.z = z; v.x = x; const o = v.inst.object; o.position.z = z; if (!v.inst.ownsTransform) o.position.x = x; v.shown.copy(o.position); }
  function spawn(def, seed, wrong) { game.visitor = null; const had = game.stats.humans; game.spawnVisitor(def, seed, wrong); if (def.kind === 'human' && !wrong) game.stats.humans = had + 1; return game.visitor; }
  /** Not here: at the next stop where it can be. */
  function later(e) { e.event = null; const l = game.schedule, i = l.indexOf(e), q = l.find((x, j) => j > i && !x.event && !x.eventDone && K.ok(x, j)); if (q) q.event = 'two'; }
  /** Speed of the one in front, by where it is. */
  const pace = (z, top) => (z < -3.6 ? top : top + (TWO.inside - top) * ease((z + 3.6) / 1.9));
  function eta(z, top) { let t = 0; const N = 14, d = (-0.95 - z) / N; for (let i = 0; i < N; i++) t += d / pace(z + (i + 0.5) * d, top); return Math.max(0, t); }

  function begin(e) {
    const rng = makeRng(Math.imul(e.seed ^ 0x2f0a, 0x9e3779b1) >>> 0); for (let i = 0; i < 4; i++) rng();
    const roll = rng(), twist = K.force != null ? K.force : n > 0 && roll < TWO.twist; n++;
    const own = game.visitor, aboard = game.passengers.map((p) => p.crew && p.crew.id).filter(Boolean), h0 = game.stats.humans;
    let front = null, behind = null; const keep = own && !own.impostor ? own : null, seed2 = Math.floor(rng() * 1e9);
    if (twist) {
      if (keep && keep.def.kind === 'human' && RUNNERS.includes(keep.def.id)) behind = keep; else { game.clearVisitor(); game.stats.humans = h0 - (keep && keep.def.kind === 'human' ? 1 : 0); }
      if (!behind) behind = spawn(pickDef(rng, HUMANS, RUNNERS, null, aboard), e.seed, false);
      front = spawn(pickDef(rng, HUMANS, RUNNERS, null, [...aboard, behind.def.id]), seed2, true);
    } else {
      const mon = keep && CHASERS.includes(keep.def.id), hum = keep && RUNNERS.includes(keep.def.id);
      if (mon) behind = keep; else if (hum) front = keep; else { game.clearVisitor(); game.stats.humans = h0 - (keep && keep.def.kind === 'human' ? 1 : 0); }
      if (!front) front = spawn(pickDef(rng, HUMANS, RUNNERS, null, aboard), mon ? seed2 : e.seed, false);
      if (!behind) behind = spawn(pickDef(rng, MONSTERS, CHASERS, null), seed2, false);
    }
    game.visitor = front; game.second = behind; behind.react0 = behind.react; behind.react = null; // (the reflexes to the torch come back when it is its turn)
    const side = rng() < 0.5 ? -1 : 1, top = twist ? TWO.wrongRun : TWO.run * (0.96 + rng() * 0.08);
    S = { t: 0, rng, twist, front, behind, side, top, margin: TWO.margin[0] + rng() * (TWO.margin[1] - TWO.margin[0]), stage: 'run', trip: twist ? 0 : -(6.5 + rng() * 4), tripT: -1, looks: twist ? [] : [-13.2 - rng() * 1.5, -5.6 - rng() * 0.8], lookT: 9, waves: twist ? 9 : -9.4 + rng(), waveT: 9, line: 0, pantT: 0.6, throatT: 1.6, hush: 0, c: game.corridor, dark: false, lit: 0 };
    const z0 = TWO.start - rng() * 0.6; place(front, z0, lane(side, z0)); front.run = top; front.cad = cadence(top); front.rig = new Rig(front.inst.h, twist ? 'wrong' : 'run'); front.rig.side = -side; if (!twist) front.sure = TWO.sure;
    const gap = twist ? 3.1 : (S.margin + 0.55) * top;
    const z1 = Math.max(-22.4, z0 - gap); place(behind, z1, lane(-side, z1)); behind.vel = 0; behind.rig = new Rig(behind.inst.h, twist ? 'run' : 'hunt'); behind.rig.side = side;
    if (twist) { const f = front.inst.h.face; f.draw((g, w, h) => { drawHumanFace(g, w, h, { mood: 'smile' }); if (f.overlay) f.overlay(g, w, h, {}); grin(g, w); }); f.frozen = true; behind.calm = terror(behind.inst.h.face); }
    else { front.calm = terror(front.inst.h.face); behind.def = { ...behind.def, hint: tr('It came in right behind them. Shut the doors the moment they are through.', 'ENTRÓ DETRÁS. CIERRA EN CUANTO PASE LA PERSONA.') }; }
  }

  // ---------------------------------------------------------------- the lights in the hall, for the bad ending
  function lights(k) { if (S && S.c === game.corridor && S.c.setPower && !game.outage) { S.dark = k < 1; S.c.setPower(k); } }
  /** The one behind takes over. */
  function promote(rejected) {
    const v = S.behind; game.second = null; game.visitor = v; v.react = v.react0; S.swapped = true;
    if (rejected) { v.run = 0; v.cad = 0; if (v.rig) v.rig.want = 0; v.slam = { t: 0, cool: 0.2, hits: 0, freeze: 0, startZ: v.z }; if (v.phase !== 'rejected') game.callPhase(v, 'rejected'); lead = { v, side: -S.side, wide: 0 }; }
    else { v.run = Math.max(1.2, v.vel); v.cad = cadence(v.run); }
  }

  // ---------------------------------------------------------------- every frame while it is on
  function update(dt) {
    if (!S || !['opening', 'open', 'closing'].includes(game.state)) return true;
    S.t += dt; const { front, behind } = S;
    if (S.hush > 0) { S.hush -= dt; if (S.hush <= 0) ctx.hush(); }
    if (!told && game.doorT > 0.6) { told = true; ctx.ahead(tr('ONLY ONE OF THEM GETS IN', 'SÓLO UNO PUEDE ENTRAR')); S.hush = 2.4; }
    if (S.stage === 'doom') return doom(dt);
    if (S.stage === 'behind') return last(dt);

    // ---- both in the hall
    const v = front, inHall = game.visitor === front && !front.entered;
    if (inHall && front.phase === 'rejected') { // CLOSE
      if (S.twist) return shutOut();
      S.stage = 'doom'; S.doomT = 0; S.at = 0; if (front.z <= -9) game.stats.leftBehind++; // (you saw them running)
      front.weak = front.z < -8 ? 1.4 : 2.2; front.cad = 3.6; // (far away they give up running: it has them sooner)
      front.run = 0; front.slam.freeze = 0; talk(front, front.z > -8 ? tr('NO! OPEN! OPEN!', '¡NO! ¡ABRE! ¡ABRE!') : tr('NO! WAIT!', '¡NO! ¡ESPÉRATE!')); sfx.cry(at(front), pitchOf(front)); return doom(dt);
    }
    if (inHall) frontRun(v, dt);
    const boarded = !inHall && game.passengers.find((p) => p.inst === front.inst);
    if (boarded) { // in! now the doors
      S.stage = 'behind'; S.saved = boarded; game.autoCloseAt = null; inside.push(boarded); boarded.calm = front.calm; boarded.rig.want = 0; // they do not shut by themselves this time
      const c = boarded.crew; if (c) { c.tellIn = 7; c.eye = behind.inst.object; c.eyeT = 3; c.eyeIn = 0.1; }
      for (const p of game.passengers) if (p.crew && p !== boarded) { p.crew.eye = behind.inst.object; p.crew.eyeT = 2.5; p.crew.eyeIn = 0.1 + S.rng() * 0.3; }
      behindRun(behind, dt, 0); promote(false); S.boardT = S.t; talk(boarded, tr('CLOSE IT! CLOSE IT!', '¡CIERRA! ¡CIERRA!'), 0.9);
      if (front.pressed && game.state === 'open') game.pressClose();
      return false;
    }
    if (!inHall) { // shot in the hall
      if (!game.second) return true;
      drive(behind, dt); promote(false); S.stage = 'behind'; S.boardT = S.t; if (S.twist) { behind.rig.point = 0; S.thanks = 0.9; } return false;
    }
    if (game.second) { behindRun(behind, dt, eta(front.z, S.top) * (S.tripT < 0 && S.trip ? 1.06 : 1)); }
    // the wrong one is through the doorway
    if (S.twist && front.phase === 'enter' && front.z > -1.22 && game.state === 'open') { reveal(front, tr('Not a person', 'NO ERA UNA PERSONA')); ctx.hush(); game.jumpscare(); return true; }
    return false;
  }

  /** How far from the middle line, on that side: less past an open door or a wheelchair. */
  function lane(side, z, wide = WIDE) { let k = 0; for (const [s, at] of (game.corridor && game.corridor.inWay) || []) if (s === side) k = Math.max(k, 1 - ease((Math.abs(z - at) - 0.65) / 1.3)); return side * (wide + (0.05 - wide) * k); }
  const straight = (z) => 1 - ease((z + 5.8) / 3.9); // on the middle line by the time they get to the doors
  function frontRun(v, dt) {
    const h = v.rig; let k = 1;
    if (v.z > -1.95 && v.phase === 'approach' && game.state === 'open') game.callPhase(v, 'enter'); // straight in
    // looks back over the shoulder, trips once, waves
    if (S.looks.length && v.z > S.looks[0]) { S.looks.shift(); S.lookT = 0; if (S.t > 1) sfx.cry(at(v), pitchOf(v)); }
    S.lookT += dt; h.back = clamp(S.lookT < 0.75 ? S.lookT / 0.2 : 1 - (S.lookT - 0.75) / 0.25, 0, 1);
    if (S.trip && S.tripT < 0 && v.z > S.trip) { S.tripT = 0; sfx.cry(at(v), pitchOf(v) * 1.15); audio.thud(at(v), 0.4); }
    if (S.tripT >= 0) { S.tripT += dt; h.trip = Math.min(1, S.tripT / 0.95); k = 1 - 0.55 * Math.sin(h.trip * Math.PI); }
    if (v.z > S.waves && S.waveT > 8) { S.waveT = 0; talk(v, tr('WAIT! HOLD THE DOOR!', '¡ESPERA! ¡NO CIERRES!')); }
    S.waveT += dt; h.wave = S.waveT < 1.6 ? clamp(S.waveT / 0.25, 0, 1) : clamp(1 - (S.waveT - 1.6) / 0.3, 0, 1); if (S.lookT < 1) h.wave *= 1 - h.back;
    v.run = pace(v.z, S.top) * k; v.cad = cadence(v.run); if (S.twist) v.cad *= 0.9;
    v.x = lane(S.side, v.z) * straight(v.z);
    if (!S.twist) { S.pantT -= dt; if (S.pantT <= 0) { S.pantT = 0.62; sfx.pant(at(v)); } }
  }

  /** The one behind: there `margin` seconds after the first is in, whatever happened on the way. */
  function behindRun(v, dt, left) {
    let want = 0; const go = game.doorT > 0.35 || v.vel > 0, f = S.front;
    if (S.twist) {
      const d = f.z - v.z; want = clamp(S.top + (d - 2.9) * 1.6, 0, 3.4); if (v.z > -4.4) want = 0; // stays out of its reach
      v.rig.point = clamp((v.rig.point || 0) + (S.line > 0 && want > 0.4 ? dt : -dt) * 4, 0, 1); v.yaw = 0;
      const lines = [[-14.6, wrongLine()], [-8.8, tr('DO NOT LET IT IN!', '¡NO LO DEJES ENTRAR!')]], l = lines[S.line]; if (l && f.z > l[0]) { S.line++; talk(v, l[1], 1.5); sfx.cry(at(v), pitchOf(v)); }
    } else {
      want = v.hits ? 2.1 * (v.weak || 1) : clamp((-1.5 - v.z) / Math.max(0.12, left + S.margin), 1.7, 4.6);
      if (f.z - v.z < 1.5) want = Math.min(want, Math.max(0, f.run || 0)); // never through the one in front
      S.throatT -= dt; if (S.throatT <= 0) { S.throatT = 1.5 + S.rng() * 0.9; sfx.throat(at(v)); }
    }
    v.x = lane(-S.side, v.z) * straight(v.z);
    if (v.hurt) v.vel = 0; else v.vel = toward(v.vel, go ? want : 0, dt * 9);
    drive(v, dt);
  }
  /** Whose face it is wearing. */
  function wrongLine() {
    const f = S.front, fem = f.inst.h.sex === 'f';
    return f.def.id === 'schoolgirl' ? tr('THAT IS NOT MY DAUGHTER!', '¡ÉSA NO ES MI HIJA!') : fem ? tr('THAT IS NOT MY WIFE!', '¡ÉSA NO ES MI ESPOSA!') : tr('THAT IS NOT MY BROTHER!', '¡ÉSE NO ES MI HERMANO!');
  }

  // ---------------------------------------------------------------- one is in (or dead): only the other is left
  function last(dt) {
    const v = game.visitor; S.pass = (S.pass || 0) + dt;
    if (S.thanks > 0) { S.thanks -= dt; if (S.thanks <= 0 && v === S.behind) { if (v.calm) v.calm(); v.calm = null; } if (S.thanks <= 0 && v === S.behind) talk(v, tr('IS IT DEAD? LET ME IN.', '¿YA SE MURIÓ? DÉJAME ENTRAR.')); }
    if (v !== S.behind || v.entered) return true; // shot, or on board
    if (v.phase === 'rejected') {
      if (v.def.kind === 'monster') { lead = { v, side: -S.side, wide: 0 }; v.rig.want = 0; v.cad = 0; v.run = 0; if (!S.paid) { S.paid = true; if (S.saved && game.passengers.includes(S.saved)) game.score.bonus(TWO.bonus); } } else { v.rig.want = 0; v.run = 0; v.cad = 0; }
      return true;
    }
    if (v.def.kind !== 'monster') { // the way is free: they come in like anybody else, round what lies there
      v.run = v.run && toward(v.run, 0, dt * 1.6); if (v.run && v.run < 1.25) v.run = 0; v.cad = v.run ? cadence(v.run) : 0; v.rig.want = v.run ? 1 : 0;
      const b = game.bodies.find((q) => q.inst === S.front.inst && q.rd), c = b && b.rd.center(); let x = 0;
      if (c && v.z < c.z + 1.1 && v.z > c.z - 2.4) { const free = (q) => Math.abs(lane(q, v.z, 0.72)) > 0.6, q = c.x > 0 ? -1 : 1; x = lane(free(q) || !free(-q) ? q : -q, v.z, 0.72); }
      v.x = toward(v.x, x, dt * 1.3); return false;
    }
    if (v.hits) { v.run = v.hurt ? 1.2 : Math.max(0.7, 1.7 * (v.weak || 1)); v.rig.want = v.hurt ? 0 : 1; } // it has been shot: no hurry any more
    else { const left = S.saved ? Math.max(0.05, S.boardT + S.margin - S.t) : 0; v.run = v.z > -1.6 ? 2 : toward(v.run, S.saved ? clamp((-1.5 - v.z) / left, 1.7, 4.6) : 2.9, dt * 9); }
    v.cad = cadence(v.run); v.x = lane(-S.side, v.z) * straight(v.z);
    if (v.phase === 'approach' && v.z > -1.95 && !v.hurt && game.state === 'open') game.callPhase(v, 'enter');
    S.throatT -= dt; if (S.throatT <= 0) { S.throatT = 1.2; sfx.throat(at(v)); }
    return false;
  }

  /** The wrong one shows what it is. */
  function reveal(v, name) {
    v.def = { ...v.def, kind: 'monster', id: 'smiler', name, // (id: how it goes at the glass, contact.js)
      hint: tr('It never looked back. The one behind it was trying to tell you.', 'NUNCA MIRÓ ATRÁS. EL DE ATRÁS TE LO QUERÍA DECIR.') };
    const f = v.inst.h.face; f.locked = true; f.draw((g, w) => game.wrongFace(g, w, true));
  }
  /** The doors shut on the wrong one. The person behind runs for it. */
  function shutOut() {
    const v = S.front; v.rig.want = 0; v.run = 0; v.cad = 0; v.slam.style = 'press'; reveal(v, tr('Not a person', 'NO ERA UNA PERSONA')); audio.shriek(at(v)); game.score.bonus(TWO.bonus); lead = { v, side: S.side, wide: 0.27 };
    if (game.second) { game.stats.humans--; leave(S.behind); }
    return true;
  }
  function leave(v) { gone = { v, t: 0, side: v.x < 0 ? -1 : 1, c: game.corridor, ride: false }; game.second = null; v.rig.point = 0; v.rig.wave = 0; }
  /** Somebody running back down the hall, out of the story. */
  function updateGone(dt) {
    const G = gone, v = G.v, o = v.inst.object;
    if (!o.parent) { gone = null; return; }
    if (game.state === 'descending' && !G.ride) { G.ride = true; game.riding.push(o); } // freed with its storey
    if (game.travel > 3.4) return;
    G.t += dt; v.yaw = G.t > 0.35 ? Math.PI : 0;
    const turned = Math.abs(o.rotation.y - Math.PI) < 0.9;
    v.vel = toward(v.vel, G.t < 0.35 ? 0 : turned && v.z > -21.5 ? -3 : -0.5 * (v.z > -21.5), dt * 7); v.x = toward(v.x, lane(G.side, v.z, 0.3), dt * 1.4);
    drive(v, dt);
  }

  // ---------------------------------------------------------------- shut out with it
  function doom(dt) {
    const f = S.front, m = S.behind, D = S; D.doomT += dt; game.stateT = Math.min(game.stateT, 0.9); // the cabin waits for the end of it
    const o = f.inst.object;
    if (D.stage2 == null) { // it is coming, they hammer on the doors
      const sl = f.slam, d = f.z - m.z; if (sl) { sl.t = Math.min(sl.t, 4); sl.knocks = 0; sl.cool = Math.min(sl.cool, 0.75); sl.freeze = 0; }
      f.x = toward(f.x, lane(S.side, f.z, 0.28), dt * 1.8); m.x = toward(m.x, lane(-S.side, m.z, 0.2), dt * 1.8);
      f.rig.want = clamp(Math.abs(f.vel || 0) / 2, 0, 1); f.rig.wave = toward(f.rig.wave, 0, dt * 4); f.rig.back = toward(f.rig.back, f.rig.want > 0.5 && d < 3 ? 1 : 0, dt * 4); f.rig.trip = f.rig.trip && f.rig.trip < 1 ? Math.min(1, f.rig.trip + dt) : 0;
      m.vel = m.hurt ? 0 : toward(m.vel, clamp(Math.abs(f.vel || 0) + (d - 0.7) * 3.5, 0.3, 5.4 * (m.weak || 1)), dt * 9); drive(m, dt);
      D.throatT -= dt; if (D.throatT <= 0) { D.throatT = 1.1; sfx.throat(at(m)); }
      if (!m.hurt && d < 1.05) { D.stage2 = 0; D.at = 0; audio.gasp(at(f)); game.flicker(0.3, 0.45); f.weak = 0; }
      return false;
    }
    D.at += dt; const t = D.at;
    if (D.stage2 < 2) { // face to face
      f.rig.want = 0; f.rig.fright = Math.min(1, f.rig.fright + dt * 5); if (f.slam) { f.slam.freeze = 1e9; f.slam.cool = 9; }
      const a = Math.PI - o.rotation.y; o.rotation.y += clamp(a, -dt * 8, dt * 8);
      m.vel = toward(m.vel, 0, dt * 12); drive(m, dt);
      if (D.stage2 === 0 && t > 0.5) { D.stage2 = 1; crewSfx.scream(at(f), pitchOf(f)); audio.lightPop(); }
      if (D.stage2 === 1) lights(t < 0.56 ? 0.5 : t < 0.62 ? 0.05 : t < 0.7 ? 0.7 : 0);
      if (t > 0.98) { // in the dark
        D.stage2 = 2; const p = at(f); evSfx.crunch(p); audio.thud(p, 1); if (f.inst.h.face) f.inst.h.face.frozen = true; game.visitor = null;
        const w = new THREE.Vector3(f.x < 0 ? -1 : 1, 0, -0.8).normalize(), b = { inst: f.inst, h: f.inst.h, impostor: false, floors: 0, out: true, far: true, t: 0, hit: { point: new THREE.Vector3(f.x, 1.25, f.z), dir: w }, pending: 0, rd: null };
        const g = game.corridor.group; if (o.parent === g) { g.updateMatrixWorld(true); ctx.scene.attach(o); } game.bodies.push(b); game.dropBody(b); promote(true);
      }
      return false;
    }
    if (D.stage2 === 2 && t > 1.7) { D.stage2 = 3; audio.lightPop(); game.fearPulse = 0.9; }
    if (D.stage2 === 3) lights(t < 1.77 ? 0.6 : t < 1.89 ? 0.1 : t < 2.01 ? 0.8 : t < 2.1 ? 0.35 : 1);
    if (t > 2.5) { lights(1); const q = game.passengers.filter((p) => p.state === 'standing' && !p.impostor); if (q.length && !quietCrew()) ctx.crew.say(q[Math.floor(S.rng() * q.length)].inst, tr('YOU LEFT THEM OUT THERE.', 'LO DEJASTE AFUERA.'), { mood: 'scared' }); return true; }
    return false;
  }

  const K = {
    when: 'stop', force: null, // force: tests, true / false = with / without the twist
    ok: (e, i) => i >= 2 && !!e.def && !e.dark && !e.impostor && !e.back,
    ready(e) {
      if (game.state !== 'opening' || game.doorT > 0.25 || !game.visitor || game.visitor.entered || e.floor !== game.floor) return false;
      const here = game.passengers.filter((p) => p.state !== 'leaving');
      if (!K.ok(e, 9) || game.outage || here.length !== game.passengers.length || here.length > 3 || here.some((p) => p.crew && (p.crew.off || p.crew.dest >= game.floor)) || game.bodies.some((b) => !b.out)) { later(e); return false; }
      return true;
    },
    begin, update,
    end() {
      if (S && S.dark) lights(1);
      const v = game.second; game.second = null;
      if (S && v && v.inst.object.parent) { if (v.def.kind === 'human') leave(v); else game.riding.push(v.inst.object); }
      if (S && !S.twist && S.front && S.front.rig && game.visitor === S.front) S.front.rig.want = 0;
      S = null;
    },
    reset() { lead = null; if (haze !== FOG.usual) ctx.scene.fog.density = haze = FOG.usual; if (gone && !gone.ride && gone.v.inst.object.parent) game.riding.push(gone.v.inst.object); gone = null; inside.length = 0; n = 0; told = false; }, // (resetRun frees game.riding right after)
    frame(dt) {
      if (lead) { const v = lead.v; if (game.visitor !== v || v.entered || game.travel > 0.3 || !['closing', 'descending'].includes(game.state)) lead = null; else if (!v.hurt) v.x = toward(v.x, lane(lead.side, v.z, lead.wide), dt * 2.2); }
      const fog = ctx.scene.fog, want = S ? FOG.two : FOG.usual; if (haze !== want) { haze = toward(haze, want, dt * 0.03); fog.density = haze; }
      if (S && S.c.lightSpecs && S.lit < 1) { S.lit = Math.min(1, S.lit + dt); S.c.lightSpecs.forEach((L, i) => { if (i) L.base = 1.6 * (1 + S.lit * 1.6); }); } // the air clears a little: you have to see who is behind whom
      if (gone) updateGone(dt);
      for (let i = inside.length - 1; i >= 0; i--) { const p = inside[i]; if (!game.passengers.includes(p)) { inside.splice(i, 1); continue; } if (p.rig) p.run = toward(p.run || 0.9, 0.9, dt * 1.8); if (p.rig && p.rig.w <= 0 && p.run <= 0.9) { p.rig.undo(); p.rig = null; p.run = 0; }
        if (!p.rig && game.state === 'descending' && game.stateT > 0.6) { if (p.calm) p.calm(); p.calm = null; inside.splice(i, 1); } }
    },
    /** Tests: let the person in and shut the other out. */
    robot() { if (!S || game.state !== 'open' || !game.visitor) return; if (S.twist ? game.visitor === S.front && S.front.z > -8 : S.stage === 'behind' && game.visitor.def.kind === 'monster') game.pressClose(); },
    get S() { return S; }, get gone() { return gone; }, TWO,
  };
  return K;
}
