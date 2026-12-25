// The copy: whoever waits at this stop looks exactly like somebody already riding with you. One of the two is false.
//
// NOTES
//   When it happens: planned like any other 'stop' event, but only decided on arrival, while the doors are still shut: there must be a
//   person (with a floor further down) standing in the cabin, a free way to the front for them, and room for one more. If not, the
//   entry plays as planned and the event moves to a later stop. The scheduled visitor is freed and the twin takes its place
//   (same def, same seed = same face and clothes, as in crew.js comeBack). Floors with a person or with nobody qualify, not dark ones.
//   What you see: the one inside steps up to the front left, the one outside stops dead in the hall; both freeze, then point at
//   each other and plead with you, in turns. After COPY.wait seconds the one outside simply walks in.
//   Which one is false: 50/50 from the entry's seed. It shows 2 or 3 of these, one after another, again and again:
//     lag    does whatever the other one does, half a second late, and says the same words
//     smile  now and then a smile a touch too wide, then with teeth
//     tilt   its head sinks slowly to one side while the other one talks
//     blink  never blinks (the other one blinks a lot)
//     calm   does not pant or tremble, no fear in the face
//     side   (only outside, only with a bag or such) what it wears is on the wrong side: you know the one who rode with you
//   Afterwards: the false one, if aboard, is an ordinary impostor passenger (stage() picks where its tells start). One more round is
//   put in the box. Nothing tells you whether you were right: whichever one you shut out, the streak goes up (score.js left()).
//   Engine hooks: p.crew.act = { at, yaw } (crew.js place / face), v.twin (main.js pressClose), before() (main.js update).
//   Poses lie on top of everything else: frame() puts them on after the engine has posed everybody, before() takes them off.
import { SPOTS } from '../room.js';
import * as THREE from 'three';
import { makeRng } from '../psx.js';
import { tr } from '../platform.js';
import { audio } from '../audio.js';
import { drawHumanFace } from '../humanoid.js';
import { makeReact, undoReact } from '../flashlight.js';

export const COPY = {
  spawn: -12.5,          // where the twin stands when the doors open (nobody wants to wait for the whole hall)
  step: -10.5, meet: -4.4, // the one inside comes to the front / they see each other
  freeze: 1.3,           // s of standing dead still
  wait: 13,              // s at the doors before it walks in by itself
  slot: 2.3, talk: 2.0,  // one gesture + line, and how long it lasts
  clue: [0.2, 2.6, 5.2], // s after the one outside has reached the doors: when each sign starts to show
  lag: 0.6, at: [-0.46, -0.4], bonus: 200, clearOut: 8,
};
const LINES = {
  point: [['THAT IS NOT ME!', '¡ÉSE NO SOY YO!'], ['DO NOT LET IT IN!', '¡NO LO DEJES ENTRAR!'], ['IT STOLE MY FACE!', '¡ME ROBÓ LA CARA!']],
  heart: [['IT IS ME!', '¡SOY YO!'], ['I AM THE REAL ONE!', '¡YO SOY EL DE VERDAD!'], ['YOU KNOW ME!', '¡TÚ ME CONOCES!']],
  plead: [['LOOK AT ME. PLEASE.', 'MÍRAME. POR FAVOR.'], ['YOU HAVE TO BELIEVE ME.', 'ME TIENES QUE CREER.'], ['PLEASE. NOT ME.', 'POR FAVOR. A MÍ NO.']],
  no: [['¡NO! ¡NO! ¡NO!', '¡NO! ¡NO! ¡NO!'], ['IT IS LYING!', '¡ESTÁ MINTIENDO!'], ['DO NOT LISTEN TO IT!', '¡NO LE HAGAS CASO!']],
};
const SPOT = SPOTS;
const TWO = [['THERE ARE TWO OF THEM!', '¡SON DOS!'], ['THEY ARE THE SAME!', '¡SON IGUALITOS!']];
const STRONG = ['lag', 'smile', 'tilt'], SOFT = ['blink', 'calm'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const angDiff = (a, b) => { const d = (b - a) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
/** 0 -> 1 -> 0: up in `up` s, held, down again, every `per` s. */
const pulse = (t, per, up, hold, down) => { if (t < 0) return 0; t %= per; return ease(t / up) * (1 - ease((t - up - hold) / down)); };
const holds = (arm) => !!(arm.gripping || arm.gripPalm);

const sfx = {
  /** They see each other: one note, and the same note a little wrong. */
  meet(p) {
    if (!audio.ready) return; const o = audio.at(p, 1), t = audio.now;
    for (const [f, d] of [[196, 0], [207, 0.16], [392, 0.02], [411, 0.2]]) audio._tone(o, t + d, 2.4, { type: 'triangle', f, f2: f * 0.985, vol: f > 300 ? 0.07 : 0.16, a: 0.25 });
    audio._tone(o, t, 1.6, { type: 'sine', f: 52, f2: 41, vol: 0.4, a: 0.08 }); audio._noise(o, t, 0.9, { type: 'bandpass', f: 1500, q: 1.2, a: 0.4, vol: 0.18 });
  },
};

export function create(ctx) {
  const { game, camera, ahead, hush } = ctx, cam = new THREE.Vector3(), v3 = new THREE.Vector3();
  let S = null;
  const aboard = () => game.passengers.filter((p) => p.state !== 'leaving');

  /** Who could have a double at this stop, and the way to the front (nobody in it). The left side first: CLOSE is on the right. */
  function candidate() {
    if (aboard().length > 3 || game.passengers.some((p) => p.state !== 'standing') || game.bodies.some((b) => !b.out)) return null;
    const at = (s) => aboard().find((p) => p.spot === s), fit = (p) => p && p.crew && p.crew.def && p.crew.seed != null && !p.impostor && !p.unmasked && !p.crew.twin && p.crew.dest < game.floor && p.inst.h && p.inst.h.legL && !p.inst.ownsTransform;
    for (const [s, block, path] of [[2, null, []], [0, 2, []], [3, null, []], [1, 3, [[0.62, -0.3]]]]) if (fit(at(s)) && (block == null || !at(block))) return { p: at(s), path };
    return null;
  }
  /** No double here: a later stop gets it. */
  function later(e) {
    e.eventDone = true; const next = game.schedule.find((q) => q.floor < e.floor && !q.event && K.ok(q, game.schedule.indexOf(q))); if (next) next.event = 'copy';
  }

  // ---------------------------------------------------------------- the two of them
  const actor = (inst, bad) => ({ inst, h: inst.h, bad, k: 0, want: 0, yaw: inst.h.head.rotation.y, saved: null, key: '', fade: 1, blinkT: 0.6, shut: 0, gone: false });
  function script(rng, first) {
    const kinds = ['point', 'heart', 'plead', 'no'], out = []; let last = null;
    for (let i = 0; i < 9; i++) { let g = i === 0 ? 'point' : kinds[Math.floor(rng() * 4)]; if (g === last) g = kinds[(kinds.indexOf(g) + 1) % 4]; last = g; const l = LINES[g]; out.push({ g, line: l[i === 0 ? first : Math.floor(rng() * l.length)] }); }
    return out;
  }
  function begin(e) {
    const c = candidate(); if (!c) return;
    const { p, path } = c, rng = makeRng((e.seed ^ 0x5c0b1e) >>> 0); for (let i = 0; i < 4; i++) rng();
    const out = rng() < 0.5, was = game.visitor; // out: the one in the hall is the false one
    if (was && was.def.kind === 'human' && !was.impostor && !was.again) game.stats.humans--; // that one never came
    game.clearVisitor(); game.spawnVisitor(p.crew.def, p.crew.seed, out, true);
    const v = game.visitor; if (!v || !v.inst.h) return;
    v.twin = true; v.z = COPY.spawn; v.x = 0; v.inst.object.position.set(0, 0, v.z); v.shown.copy(v.inst.object.position); v.inst.waitTime = COPY.wait; v.inst.h.face.frozen = false;
    p.crew.twin = true;
    if (!out) { p.impostor = true; p.floors = 0; if (p.react) { undoReact(p.react); p.react = makeReact(p.crew.def, true, p.crew.seed); } }
    if (game.spareRound) game.spareRound(); // there is always a bullet for it
    // ---- what gives it away
    const strong = STRONG.slice(), h = v.inst.h;
    if (out && h.wear) { h.wear.geometry.computeBoundingBox(); const b = h.wear.geometry.boundingBox; if (Math.abs(b.min.x + b.max.x) > 0.06) strong.push('side', 'side'); }
    const a = strong[Math.floor(rng() * strong.length)], rest = [...STRONG, ...SOFT].filter((k) => k !== a), clues = [a];
    for (let n = 1 + (rng() < 0.6 ? 1 : 0); n > 0; n--) clues.push(...rest.splice(Math.floor(rng() * rest.length), 1));
    if (clues.includes('side')) for (const m of [h.wear, h.hair, h.swing, h.face.mesh]) if (m) m.scale.x *= -1;
    if (rng() < 0.5 && a !== 'side') clues.reverse();
    S = { e, p, v, out, clues, rng, t: 0, T: -1, W: -1, A: { in: actor(p.inst, !out), out: actor(v.inst, out) }, path: [...path, COPY.at], home: [...path.slice().reverse(), SPOT[p.spot]], scripts: [script(rng, 0), script(rng, 1)], said: {}, over: null, stepped: false, look: 0, counted: !p.crew.again, tiltTo: rng() < 0.5 ? -1 : 1 };
  }

  // ---------------------------------------------------------------- the scene
  const real = () => (S.out ? 'in' : 'out');
  /** When clue c shows (seconds since it began), < 0: not yet, or not this time. */
  const clue = (c) => { const i = S.clues.indexOf(c); return i < 0 || S.W < 0 ? -1 : S.T - S.W - COPY.clue[i]; };
  /** What this one is doing at the moment: { g: gesture, k: how much of it, n, talk } */
  function acting(who) {
    const lag = S.clues.includes('lag'), t = S.T - COPY.freeze - 0.4, none = { g: null, k: 0, n: -1, talk: false };
    const R = (tt, off, sc) => { // one gesture every `slot * 2` seconds (or every slot, when the other one only copies)
      const per = lag ? COPY.slot + 0.7 : COPY.slot * 2; tt -= off; if (tt < 0) return none; const n = Math.floor(tt / per), u = tt - n * per, q = sc[n % sc.length];
      return { g: q.g, line: q.line, n, talk: u < COPY.talk, k: ease(u / 0.32) * (1 - ease((u - COPY.talk + 0.38) / 0.38)), u };
    };
    if (lag) return R(t, who === real() ? 0 : COPY.lag, S.scripts[0]);
    return R(t, who === 'in' ? 0 : COPY.slot, S.scripts[who === 'in' ? 0 : 1]);
  }
  function meet() {
    const { p, v } = S; S.T = 0; v.holdT = COPY.freeze; S.A.in.want = S.A.out.want = 1;
    sfx.meet(v.inst.object.position); audio.gasp(p.inst.object.position); audio.later(() => audio.gasp(v.inst.object.position), 260); game.flicker(0.35, 0.6); audio.setDread(0.6);
    for (const a of Object.values(S.A)) a.h.face.locked = true;
  }
  function direct(dt) {
    const { p, v } = S, crew = ctx.crew;
    // ---- is it decided?
    const how = !game.passengers.includes(p) ? 'shotIn' : game.visitor !== v ? (v.entered ? 'both' : 'shotOut') : !['opening', 'open'].includes(game.state) ? 'shut' : null;
    if (how) { resolve(how); return; }
    if (!S.stepped && v.z > COPY.step && game.state === 'open') { S.stepped = true; p.crew.act = { at: [p.x, p.z, false], yaw: Math.PI, i: 0, t: 0 }; }
    if (S.T < 0) { if (v.z > COPY.meet) meet(); return; }
    S.T += dt; if (S.W < 0 && v.phase === 'wait') S.W = S.T; if (S.T > 0.5 && !S.told) { S.told = true; ahead(tr('WHICH ONE IS REAL?', '¿CUÁL ES EL DE VERDAD?')); } if (S.T > 3 && !S.hushed) { S.hushed = true; hush(); }
    const others = game.passengers.filter((q) => q !== p && q.crew && q.state === 'standing');
    if (S.T > 0.8 && !S.gasped) { S.gasped = true; const q = others[Math.floor(S.rng() * others.length)]; if (q) crew.say(q.inst, tr(...TWO[Math.floor(S.rng() * TWO.length)]), { mood: 'scared', hold: 0.6 }); }
    S.look -= dt; if (S.look <= 0) { S.look = 1.9; S.turn = !S.turn; for (const q of others) { q.crew.eye = (S.turn ? v : p).inst.object; q.crew.eyeT = 1.9; q.crew.eyeIn = 0.1 + S.rng() * 0.5; } }
    for (const who of ['in', 'out']) { const a = acting(who); if (a.talk && S.said[who] !== a.n) { S.said[who] = a.n; crew.say(S.A[who].inst, tr(...a.line), { mood: 'scared', hold: 0.9 }); } }
  }
  function resolve(how) {
    S.over = how; hush(); for (const a of Object.values(S.A)) a.want = 0;
    const { p, v } = S; if (how === 'shut') S.A.out.want = S.A.out.k > 0 ? 1 : 0; // (arms stay down until the panels have met: see frame)
    if (how === 'shotIn') { // the other one is let off the hook (it takes a moment to dare)
      v.inst.waitTime = (v.phase === 'wait' ? v.phaseT : 0) + 3; audio.later(() => { if (S && game.visitor === v && v.phase !== 'rejected') ctx.crew.say(v.inst, tr('THANK YOU.', 'GRACIAS.'), { mood: 'whisper' }); }, 1500);
    } else if (p.crew && p.crew.act) { p.crew.act.i = 0; p.crew.act.t = -0.5; p.crew.act.at = [p.x, p.z, true]; S.path = S.home; } // back to their place, without turning round
  }
  /** The false one from here on: tells that start further along when there are few stops left. */
  function stage() {
    S.staged = true; const im = game.passengers.find((p) => p.impostor && (p === S.p || p.inst === S.v.inst)); if (!im) return;
    const left = game.schedule.filter((e) => e.floor < game.floor).length; im.floors = left >= 4 ? 1 : left === 3 ? 2 : 3;
  }
  /** Walks the one inside from point to point; the feet are the engine's (crew.place). */
  function walk(dt) {
    const { p } = S, act = p.crew && p.crew.act; if (!act) return;
    act.t += dt; const q = S.path[act.i];
    if (!q) { p.crew.act = null; return; }
    if (act.t > 0) { act.at[0] = q[0]; act.at[1] = q[1]; }
    if (act.t > 0 && (Math.hypot(p.x - q[0], p.z - q[1]) < 0.12 || act.t > 3) && (act.i < S.path.length - 1 || S.over)) { act.i++; act.t = 0; }
    camera.getWorldPosition(cam); const you = Math.atan2(cam.x - p.x, cam.z - p.z), him = Math.atan2(S.v.x - p.x, S.v.z - p.z), a = S.T >= 0 && !S.over ? acting('in') : null;
    if (S.over && act.t < 0 && act.i === 0) return; // (arms down first)
    act.yaw = S.over ? Math.PI : S.T < COPY.freeze + 0.3 ? him : you + angDiff(you, him) * (a.g === 'point' && a.talk ? 0.62 : 0.34);
  }

  // ---------------------------------------------------------------- bodies and faces
  function pose(who, dt) {
    const a = S.A[who], h = a.h, o = a.inst.object, oth = S.A[who === 'in' ? 'out' : 'in'].inst.object;
    a.k = clamp(a.k + (a.want ? dt / 0.45 : -dt / 0.6), 0, 1); const js = [h.head, h.torso, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.legL.hip, h.legL.knee, h.legR.hip, h.legR.knee, h.legL.foot, h.legR.foot]; a.saved = js.map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); a.torsoY = h.torso.position.y;
    if (a.k > 0) act(a, who, dt, h, o, oth); else if (!a.want && a.key) release(a);
    soften(a, js, dt);
  }
  /** The engine goes from walking to standing (and back) in one frame: any joint that snaps is carried over instead. */
  function soften(a, js, dt) {
    const raw = js.map((j) => [j.rotation.x, j.rotation.y, j.rotation.z]);
    if (a.raw && raw.some((r, i) => r.some((n, c) => Math.abs(n - a.raw[i][c]) > dt * 8))) { a.from = a.shown; a.soft = 0; }
    if (a.from) { a.soft += dt / 0.32; const e = ease(a.soft); js.forEach((j, i) => { const f = a.from[i]; j.rotation.set(f[0] + (raw[i][0] - f[0]) * e, f[1] + (raw[i][1] - f[1]) * e, f[2] + (raw[i][2] - f[2]) * e); }); if (a.soft >= 1) a.from = null; }
    for (const j of js.slice(2, 6)) { const m = a.arm || (a.arm = new Map()), l = m.get(j), q = j.quaternion.clone(); if (l) { j.quaternion.copy(l).rotateTowards(q, Math.max(dt, 1 / 60) * 7.5); l.copy(j.quaternion); } else m.set(j, q); } // (no arm is faster than that)
    a.raw = raw; a.shown = js.map((j) => [j.rotation.x, j.rotation.y, j.rotation.z]);
  }
  function act(a, who, dt, h, o, oth) {
    const k = ease(a.k), mix = (j, x, y, z, w = k) => { const r = j.rotation; r.x += (x - r.x) * w; r.y += (y - r.y) * w; r.z += (z - r.z) * w; };
    a.fade = S.over || (who === 'out' && S.v.phase === 'enter') ? Math.max(0, a.fade - dt / 0.4) : 1; // (stepping in: arms down)
     const T = S.T, froze = T < COPY.freeze, now = froze ? { g: null, k: 0 } : acting(who), g = now.k * a.fade, yaw = o.rotation.y;
    const calm = a.bad && clue('calm') > 0, dread = froze ? 0 : calm ? 0 : ease((T - COPY.freeze) / 0.8);
    // ---- arms
    camera.getWorldPosition(cam); const toOther = angDiff(yaw, Math.atan2(oth.position.x - o.position.x, oth.position.z - o.position.z)), toYou = angDiff(yaw, Math.atan2(cam.x - o.position.x, cam.z - o.position.z));
    if (a.n !== now.n && !S.over) { a.n = now.n; a.near = toOther > 0 ? h.armR : h.armL; } // the arm on the other one's side, kept for the whole gesture
    const near = a.near || h.armR; const one = holds(near) ? (near === h.armR ? h.armL : h.armR) : near; // (armR is on +X)
    const sh = one === h.armR ? 0.23 : -0.23, aim = a.aim = S.over && a.aim != null ? a.aim : angDiff(yaw, Math.atan2(oth.position.x - o.position.x - Math.cos(yaw) * sh, oth.position.z - o.position.z + Math.sin(yaw) * sh)); // from the shoulder, not from the middle
    for (const [m, sd] of [[h.armL, -1], [h.armR, 1]]) {
      if (holds(m)) continue;
      let x = -0.14, y = 0, z = 0.09 * sd, e = -0.36; const go = (X, Y, Z, E) => { x += (X - x) * g; y += (Y - y) * g; z += (Z - z) * g; e += (E - e) * g; };
      if (now.g === 'point' && m === one) go(-1.36, 0, clamp(aim, -0.9, 0.9), -0.16);
      else if (now.g === 'heart' && m === one) go(-0.42 + Math.sin(T * 9) * 0.05, -0.8 * sd, 0, -1.78);
      else if (now.g === 'plead') go(-0.72 + Math.sin(T * 6 + sd) * 0.05, 0, 0.26 * sd, -1.0);
      else if (now.g === 'no' && m === one) go(-1.0, 0, 0.1 * sd, -1.2 + Math.sin(T * 12) * 0.08);
      mix(m.shoulder, x, y, z + 0.04 * sd * dread * Math.sin(T * 9.4)); mix(m.elbow, e, 0, 0);
    }
    // ---- breath: short and high up
    const pant = Math.sin(T * 9.4); h.torso.rotation.x += (0.035 * pant + (now.g === 'point' ? 0.06 * g : 0)) * k * dread; h.torso.position.y += 0.007 * pant * k * dread;
    // ---- head
    const look = froze ? toOther : S.over ? toYou : !now.g ? toOther : now.g === 'point' ? toOther * (now.u < 1.1 ? 1 : 0) + toYou * (now.u < 1.1 ? 0 : 1) : now.talk ? toYou : toOther;
    a.yaw += (clamp(look, -1.15, 1.15) - a.yaw) * (1 - Math.exp(-dt * 6.5));
    const shake = now.g === 'no' ? Math.sin(now.u * 12) * 0.32 * g : 0, tilt = a.bad ? pulse(clue('tilt'), 5.4, 1.4, 2.2, 0.9) * 0.55 * S.tiltTo : 0;
    mix(h.head, 0.02 - 0.05 * g + Math.sin(T * 39) * 0.008 * dread, a.yaw + shake, tilt + Math.sin(T * 31) * 0.008 * dread);
    // ---- face
    a.blinkT -= dt; if (a.blinkT <= 0) { a.shut = a.shut ? 0 : 1; a.blinkT = a.shut ? 0.15 : 0.7 + S.rng() * 1.1; }
    const s = a.bad ? clue('smile') : -1, sp = s < 0 ? 9 : s % 4.3, grin = sp < 0.3 ? 1 : sp < 1.7 ? 2 : sp < 2 ? 1 : 0, never = a.bad && S.clues.includes('blink');
    paint(a, { blink: !!a.shut && !never && !froze && !grin, mood: froze ? 'raise' : grin ? null : calm ? 'none' : 'worried', grin, calm });
  }
  function paint(a, f) {
    const key = [f.blink, f.mood, f.grin].join(); if (key === a.key) return; a.key = key; const F = a.h.face;
    F.draw((g, w, hh) => {
      const o = { blink: f.blink, look: 0, mood: f.mood === 'none' ? null : f.mood }; if (f.calm || f.grin) o.half = false; drawHumanFace(g, w, hh, o); if (F.overlay) F.overlay(g, w, hh, o);
      if (!f.grin) return; const px = (c, x, y, W = 1, H = 1) => { g.fillStyle = c; g.fillRect(x, y, W, H); }, dark = '#24100d', lip = '#6e3328', tooth = '#c9bf9d';
      if (f.grin === 1) { px(dark, 11, 29, 10, 1); px(dark, 10, 28); px(dark, 21, 28); px(lip, 12, 30, 8, 1); return; }
      px(lip, 9, 27, 14, 5); px(dark, 9, 27, 14, 4); px(lip, 11, 27, 10, 1); px(dark, 7, 25, 2, 3); px(dark, 23, 25, 2, 3); px(dark, 6, 24); px(dark, 25, 24); // corners halfway up the cheeks
      for (let x = 10; x < 22; x++) if (x % 3 !== 0) { px(tooth, x, 28); px(tooth, x, 30); } px(tooth, 10, 28, 12, 1); px(dark, 13, 28); px(dark, 16, 28); px(dark, 19, 28);
    });
  }
  /** The face is its own again. */
  function release(a) { a.key = ''; if (alive(a)) { a.h.face.locked = false; a.h.face.human({ mood: 'worried' }); } }
  const alive = (a) => (game.visitor && game.visitor.inst === a.inst) || game.passengers.some((p) => p.inst === a.inst);
  function unpose(a) { if (!a.saved) return; for (const [j, x, y, z] of a.saved) j.rotation.set(x, y, z); a.h.torso.position.y = a.torsoY; a.saved = null; }
  /** Put everything away, whatever is going on. */
  function drop() { if (!S) return; for (const a of Object.values(S.A)) { if (alive(a)) { unpose(a); if (a.key || a.h.face.locked) release(a); } } if (S.p.crew) S.p.crew.act = null; S = null; }

  const K = {
    when: 'stop', COPY,
    ok: (e) => { const s = game.schedule, i = s.indexOf(e); return i >= 3 && i <= s.length - 3 && (e.kind === 'human' || e.kind === 'empty') && !e.impostor && !e.back && !e.dark && game.features.gun !== false && game.features.crew !== 'off'; },
    ready(e) { // (the frame it arrives: the doors are shut and nobody has seen who is out there)
      if (game.state !== 'opening' || game.doorT > 0.06 || game.corridor !== null && game.corridor.floor !== e.floor) return false;
      if (S || e.back || !candidate()) { later(e); return false; }
      return true;
    },
    begin, update: () => !S || !!S.over, end() { if (S && !S.over) drop(); }, reset: drop,
    before() { if (S) for (const a of Object.values(S.A)) { if (alive(a)) unpose(a); else { a.saved = null; a.gone = true; } } },
    frame(dt) {
      if (!S) return;
      if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state)) { for (const a of Object.values(S.A)) if (a.saved === null) a.want = 0; drop(); return; }
      S.t += dt; if (!S.over) direct(dt); else if (S.T >= 0) S.T += dt;
      if (S.over === 'shotIn' && S.v.entered && !S.held) { S.held = true; if (game.autoCloseAt != null && game.bodies.some((b) => !b.out)) game.autoCloseAt = game.t + COPY.clearOut; } // time to drag the body out
      if (S.over === 'shut' && game.doorT < 0.02) S.A.out.want = 0;
      if (S.over && !S.staged && game.state === 'descending') stage();
      if (game.passengers.includes(S.p)) walk(dt);
      for (const who of ['in', 'out']) if (!S.A[who].gone && alive(S.A[who])) pose(who, dt);
      if (S.staged && !(S.p.crew && S.p.crew.act && game.passengers.includes(S.p)) && Object.values(S.A).every((a) => a.k <= 0 || !alive(a))) S = null;
    },
    /** CLOSE on the one in the hall. The streak must not tell which one it was: the other one is still in here. */
    closed(v) {
      if (v.impostor) { game.stats.blocked++; game.score.keptOut(-v.z); if (S && game.passengers.includes(S.p)) game.score.bonus(COPY.bonus); }
      else { game.score.left(); if (v.z > -9) game.stats.leftBehind++; if (S && S.counted) { S.counted = false; game.stats.saved = Math.max(0, game.stats.saved - 1); } }
    },
    /** Tests: shoot-free way through: shut the doors once it is at them. */
    robot() { if (S && S.v.phase === 'wait' && S.v.phaseT > 3 && game.state === 'open') game.pressClose(); },
    get scene() { return S; }, stage, acting,
  };
  return K;
}
