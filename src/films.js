// The films in which you see yourself. One after each of the first six nights, one when you put the uniform on, and the two endings.
//   board    in uniform, in front of the elevator
//   night1   your first pay           night2  the mirror of the changing room is late     night3  you do not want to come back
//   night4   a photograph of 1957     night5  the manager's jacket                       night6  a guest asks you something
//   endDesk  he came in: the keys are yours now        endHome  you shut the door on him: you go home
// The story: whoever keeps the keys was an elevator operator once, and can only leave when somebody takes his place. He never blinks.
// The camera stands still in a headset; on a flat screen it drifts a little. Every change of place goes through black.
import * as THREE from 'three';
import { flat, canvasTex, makeRng } from './psx.js';
import { Paint } from './hall.js';
import { grid, tone, vec, lamps, worn, glow } from './street.js';
import { makeHumanoid, idlePose, walkCycle, cadence, paceFor } from './humanoid.js';
import { makePlayer, reachArm } from './player.js';
import { look, outfitOf } from './look.js';
import { MANAGER } from './hub.js';
import { pixelText } from './cabin/panel.js';
import { audio } from './audio.js';
import { tr } from './platform.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, bump = (a, b, c, d, t) => smooth(a, b, t) - smooth(c, d, t);
const YOU = '#ffc46a', SHE = '#c8d4c0', RED = '#ff6a4a', v = new THREE.Vector3(), w = new THREE.Vector3();
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** One film after each of these nights. */
export const NIGHT_FILMS = { 1: 'night1', 2: 'night2', 3: 'night3', 4: 'night4', 5: 'night5', 6: 'night6' };

/** The holes where eyes were, and a mouth that goes too far (the same as in the lobby the first time). */
export const wrong = (h) => { h.face.locked = true; h.face.draw((g, W) => { const p = (c, ...q) => { g.fillStyle = c; g.fillRect(...q); }; for (const x of [W / 2 - 6, W / 2 + 6]) { p('#1a120c', x - 4, 13, 8, 7); p('#e8dcb0', x - 1, 15, 2, 2); } p('#1a0806', 6, 26, 20, 6); for (let i = 0; i < 10; i++) p('#cfc6a2', 6 + i * 2, 27, 1, 4); }); };

export function createFilms({ root, SHOTS, say, view, slide, dark, lamp3, lights, air, at, solid, clear, avenue, inVR }) {
  // ---- the camera: from, to, and how far it drifts in secs
  let move = null, mt = 0;
  const cam = (from, to, drift = null, secs = 8) => { const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2]; view(from[0], from[1], from[2], Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz))); move = drift && !inVR() ? { from, drift, secs } : null; mt = 0; };
  const drifts = (dt) => { if (!move) return; mt += dt; const k = smooth(-0.35, 1, mt / move.secs) - smooth(-0.35, 1, 0); slide(move.from[0] + move.drift[0] * k, move.from[1] + move.drift[1] * k, move.from[2] + move.drift[2] * k); };
  /** cuts: [[second, what changes]], each through black. */
  const cuts = (list) => (t) => { for (const c of list) { const k = bump(c[0] - 0.35, c[0] - 0.02, c[0] + 0.08, c[0] + 0.5, t); if (k > 0) dark(k); if (t >= c[0] && !c.done) { c.done = true; c[1](); } } };
  /** The light goes, something is different, the light comes back. */
  const blink = (t, a, b, k = 1) => { if (t > a && t < b) dark(k); };
  // ---- people
  /** Somebody who walks to where you send him and otherwise stands and breathes. after(h, t, dt): what his arms and head do. */
  function actor(h, x, z, ry, y = 0) {
    h.root.position.set(x, y, z); h.root.rotation.y = ry; root.add(h.root);
    const a = { h, o: h.root, t: Math.random() * 9, ph: 0, to: null, ry, after: null, live: null, foot: 0,
      go(X, Z, speed = 1.15, then = null) { a.to = { X, Z, speed, then }; }, get walking() { return !!a.to; },
      update(dt) {
        a.t += dt; const o = a.o;
        if (a.to) { const T = a.to, dx = T.X - o.position.x, dz = T.Z - o.position.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz), off = turnTo(o.rotation.y, want); o.rotation.y += off * Math.min(1, dt * 7); const s = Math.min(d, T.speed * dt * clamp(1.25 - Math.abs(off))); h.paceK = paceFor(T.speed); o.position.x += dx / (d || 1) * s; o.position.z += dz / (d || 1) * s; a.ph += s * cadence(h); walkCycle(h, a.ph, 1); const f = Math.floor(a.ph / Math.PI); if (f !== a.foot) { a.foot = f; audio.step(o.position, 0.5); } if (d < 0.02) { a.to = null; a.ry = T.then == null ? o.rotation.y : T.then; } }
        else { o.rotation.y += turnTo(o.rotation.y, a.ry) * Math.min(1, dt * 3.2); idlePose(h, a.t); }
        h.head.rotation.set(0, 0, 0); if (a.after) { o.updateMatrixWorld(true); a.after(h, dt); } if (a.live) a.live(dt);
      } };
    return a;
  }
  const you = (x, z, ry, y = 0) => { const P = makePlayer(), a = actor(P.h, x, z, ry, y); a.live = (dt) => P.live(dt); return a; };
  /** You, dressed as he is. */
  const heir = (x, z, ry) => { const a = actor(makeHumanoid({ ...outfitOf({ ...look.now, hat: 2 }), jacket: MANAGER.jacket, vest: false, jacketStyle: 'blazer', shirt: MANAGER.shirt, tie: MANAGER.tie, pants: MANAGER.pants, wear: [] }), x, z, ry); return a; };
  const keeper = (x, z, ry) => { const h = makeHumanoid(MANAGER); h.face.frozen = true; return actor(h, x, z, ry); };
  /** A hand (L: the one on his right) goes k of the way from where it hangs to a point. */
  const reach = (h, side, p, k) => { if (k < 0.002) return; h.root.updateMatrixWorld(true); w.set(side === 'L' ? -0.25 : 0.25, 0.86, 0.06); h.root.localToWorld(w); reachArm(h, side, v.copy(p).lerp(w, 1 - k)); };
  const nod = (h, x = 0, y = 0, z = 0) => h.head.rotation.set(x, y, z);
  const props = (f) => { const g = new THREE.Group(), k = new Paint(() => 0.85); k.free(0, 0); f(k); solid(k, g); root.add(g); return g; };
  const ringOfKeys = () => props((k) => { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.b(0xb08a3a, 0.016, 0.006, 0.006, Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0, 0, 0, a + Math.PI / 2); } for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.3, x = Math.cos(a), y = Math.sin(a), c = i % 2 ? 0xc8a850 : 0x9a9486; k.b(c, 0.075, 0.007, 0.004, x * 0.066, y * 0.066, i * 0.004 - 0.008, 0, 0, a); k.b(c, 0.018, 0.02, 0.004, x * 0.098, y * 0.098, i * 0.004 - 0.008, 0, 0, a); } });
  const jingle = (p) => at(p, 1.2, (o, n) => { for (let i = 0; i < 7; i++) audio._tone(o, n + i * 0.045 + Math.random() * 0.02, 0.2, { f: 2600 + Math.random() * 1900, a: 0.001, vol: 0.09 }); }, 2);
  const thud = (p, vol = 2) => at(p, vol, (o, n) => { audio._noise(o, n, 0.5, { type: 'bandpass', f: 900, f2: 300, q: 2, a: 0.005, vol: 1 }); audio._tone(o, n, 1.4, { f: 74, f2: 40, a: 0.005, vol: 0.8 }); });
  /** A low note that grows under a scene. */
  const drone = (p, secs, f = 58) => at(p, 1.1, (o, n) => { audio._tone(o, n, secs, { type: 'sawtooth', f, f2: f * 0.94, a: secs * 0.6, vol: 0.05 }); audio._tone(o, n, secs, { type: 'triangle', f: f * 1.49, f2: f * 1.41, a: secs * 0.7, vol: 0.05 }); }, secs + 1);
  /** A film: who is in it, its cuts, its words. */
  const film = (dur, cast, cutList, cues, each = null) => { const c = cuts(cutList); return { dur, cues, cast, update(t, dt) { drifts(dt); if (each) each(t, dt); for (const a of cast) if (a.o.visible && a.o.parent) a.update(dt); c(t); } }; };
  /** The lobby with nobody in it. */
  const lobby = () => { const S = SHOTS.lobby(); S.man.root.removeFromParent(); return S; };
  const DESK = [0.95, 1.13, -0.95];

  return {
    // ------------------------------------------------------------------------------------------ in uniform for the first time
    board() {
      const S = lobby(), m = keeper(0.15, -2.2, -0.9), a = you(-0.9, -1.9, Math.PI + 0.3); cam([0.35, 1.5, -3.0], [-1.6, 1.4, -4.9], [-0.25, 0, -0.35], 6); a.go(-1.6, -4.5, 0.75, Math.PI); lamp3(1, -0.7, 2.3, -3.6, 0xffc890, 2); S.num(1); let open = 0, rang = false;
      a.after = (h) => { const k = bump(7.2, 7.8, 8.9, 9.5, T); if (k > 0) { h.head.getWorldPosition(w); reach(h, 'L', w.add(vec(-0.13, 0.13, 0.14).applyAxisAngle(Y, a.o.rotation.y)), k); nod(h, 0.12 * k); } }; m.after = (h) => nod(h, 0, clamp(turnTo(m.o.rotation.y, Math.atan2(a.o.position.x - m.o.position.x, a.o.position.z - m.o.position.z)), -1.1, 1.1)); let T = 0;
      return film(12.5, [m, a], [[6.4, () => { a.to = null; a.o.position.set(-1.6, 0, -4.0); a.ry = a.o.rotation.y = Math.PI; m.o.position.set(-0.55, 0, -1.6); m.ry = m.o.rotation.y = Math.PI + 0.35; cam([-1.35, 1.52, -5.5], [-1.45, 1.5, -3], [0, 0, 0.3], 6); lamp3(1, -1.4, 2.3, -5.3, 0xffdca0, 2.4); }]],
        [[1.2, () => say(tr('It suits you', 'Le quedó bien el uniforme'), '', 3)], [4.2, () => say(tr('Go on. They are waiting upstairs', 'Ándele, súbase'), tr('', 'Arriba ya lo están esperando'), 3)], [8.6, () => say(tr('FIRST NIGHT', 'PRIMERA NOCHE'), '', 3, YOU)]],
        (t, dt) => { T = t; S.clock(dt); if (t > 4.6 && !rang) { rang = true; audio.ding(); audio.door(); } open = smooth(4.8, 6.2, t); S.doors.forEach((d, i) => { d.position.x = -1.6 + (i ? 1 : -1) * (0.28 + 0.5 * open); }); });
    },
    // ------------------------------------------------------------------------------------------ 1: the pay
    night1() {
      const S = lobby(), m = keeper(1.0, -1.62, 0), a = you(-0.9, 2.4, Math.PI - 0.5), env = props((k) => { k.b(0xc8b890, 0.2, 0.012, 0.11, 0, 0, 0); k.b(0xa89868, 0.2, 0.004, 0.03, 0, 0.008, -0.035); k.b(0x7a1c14, 0.03, 0.005, 0.03, 0, 0.011, -0.02); }), p0 = vec(1.0, 1.36, -1.3), p1 = vec(1.0, 1.13, -0.86); let T = 0; a.go(1.0, -0.28, 1.15, Math.PI); cam([-1.15, 1.5, -0.35], [1.0, 1.36, -0.95], [0.4, 0, -0.1], 9); lamp3(1, -0.4, 2.1, -0.6, 0xffc890, 1.5);
      m.after = (h) => { const k = bump(2.6, 3.4, 4.9, 5.7, T); reach(h, 'R', w.copy(env.position).setY(env.position.y + 0.02).add(vec(0.05, 0, -0.1)).clone(), k); nod(h, 0.1 * k); };
      a.after = (h) => { const k = bump(5.4, 6.2, 8.0, 9.2, T); reach(h, 'L', T < 6.5 ? p1.clone().add(vec(0.04, 0.03, 0.1)) : vec(1.1, 1.13 + 0.16 * smooth(6.5, 7.4, T), -0.5 - 0.04), k); nod(h, 0.35 * bump(4.6, 5.4, 8.2, 9, T)); };
      return film(22, [m, a], [[9.6, () => { cam([1.72, 1.6, -2.05], [0.98, 1.5, -0.2], [-0.1, 0, 0.14], 7); lamp3(1, 0.6, 1.9, -1.2, 0xffc880, 1.7); a.o.rotation.y = a.ry = Math.PI - 0.15; }], [16.2, () => { lamp3(1, 0.5, 2.0, -0.3, 0xffc890, 1.4); cam([0.25, 1.5, 0.45], [1.0, 1.55, -1.6], [0.16, 0, -0.35], 6); a.o.position.set(1.75, 0, -0.1); a.o.rotation.y = a.ry = Math.PI + 0.35; }]],
        [[2.8, () => say(tr('Your first night', 'Su primera noche'), tr('This is yours', 'Aquí está lo suyo'), 3.4)], [10.4, () => say(tr('And the one before me?', '¿Y el que estaba antes?'), '', 2.6, YOU)], [13.2, () => say(tr('He stayed', 'Se quedó'), '', 2.6)], [17, () => say(tr('You have six left', 'Le faltan seis'), tr('Not one less', 'Ni una menos'), 3.6)]],
        (t, dt) => { T = t; S.clock(dt); env.position.lerpVectors(p0, p1, smooth(3.4, 4.6, t)); env.visible = t > 2.9 && t < 9.4; if (t > 6.5) env.position.set(1.05, 1.14 + 0.16 * smooth(6.5, 7.4, t), -0.62 - 0.24 * (1 - smooth(6.5, 7.4, t))); });
    },
    // ------------------------------------------------------------------------------------------ 2: the mirror is late
    night2() {
      SHOTS.mirror(); const a = you(-0.72, -0.72, Math.PI), P = makePlayer(), g = new THREE.Group(); g.position.set(-0.72, 0, -2.28); g.scale.x = -1; root.add(g); const b = actor(P.h, 0, 0, 0); g.add(b.o); lamp3(0, -0.72, 1.75, -1.35, 0xffd8a0, 2.2); lamp3(1, 0.3, 2.2, -0.2, 0xffc890, 0.8); cam([0.12, 1.62, 0.55], [-0.62, 1.52, -1.7], [-0.12, 0, -0.3], 12); let T = 0; b.t = a.t; b.live = a.live && ((dt) => { if (T < 14.2) P.live(dt); });
      // the same movements, his some time after yours: nothing at first, then more and more
      const does = (h, t, me) => { const wash = bump(2.2, 3.0, 5.4, 6.2, t), rub = Math.sin(t * 7) * 0.02 * wash; nod(h, 0.3 * wash + 0.12 * bump(12.6, 13.2, 13.8, 14.4, t), 0.62 * bump(7.0, 7.5, 8.3, 8.8, t) - 0.62 * bump(9.6, 10.0, 10.9, 11.3, t)); if (wash > 0.002) { h.root.updateMatrixWorld(true); h.head.getWorldPosition(v); const f = me ? -1 : 1, c = v.clone(); for (const [s, q] of [['L', -1], ['R', 1]]) { const p = vec(c.x + q * f * 0.075, c.y + 0.02 + rub, c.z + f * 0.15); reach(h, s, p, wash); } } };
      const late = (t) => t - 0.95 * smooth(6.4, 9.6, t); a.after = (h) => does(h, T, true);
      b.after = (h) => { if (T < 14.6) { // (his arms are worked out as if he stood in the room, not in the glass)
        g.scale.x = 1; g.updateMatrixWorld(true); does(h, late(T), false); g.scale.x = -1; } else nod(h, 0.06, 0.16 * smooth(16.4, 17.2, T), 0.14 * smooth(16.6, 17.4, T)); };
      let gone = false, grin = false;
      return film(20.5, [a, b], [[15.7, () => { cam([-0.42, 1.6, -0.75], [-0.7, 1.56, -2.28], [-0.1, 0, -0.35], 5); }]], [[1.2, () => say(tr('Second night', 'Segunda noche'), tr('You see faces where there are none', 'Ya ves caras hasta donde no hay'), 4, YOU)], [12, () => say(tr('You are tired', 'Es el cansancio'), '', 2.4, YOU)]],
        (t) => { T = t; if (t > 14.2 && !gone) { gone = true; a.go(1.9, 0.75, 1.1); drone([0, 1.5, -2], 6); } if (t > 16.8 && !grin) { grin = true; P.h.face.frozen = true; P.h.face.human({ mood: 'smile', wide: true }); thud([-0.7, 1.6, -2.2], 1.5); } if (t > 19.6) dark(1); });
    },
    // ------------------------------------------------------------------------------------------ 3: every street is this one
    night3() {
      const S = SHOTS.hotel(); S.taxi.visible = false; S.down.visible = false; const a = you(0, 1.5, 0, 0.14); cam([0.7, 1.45, 7.0], [-0.6, 1.6, 1], [-0.7, 0, 0], 8); lamp3(1, 0.2, 2.4, 5.6, 0xffc890, 2.2); a.go(-0.6, 3.1, 1.25); let T = 0, left = false, sign = false;
      a.after = (h) => { nod(h, T > 9 ? -0.42 * smooth(15.4, 16.4, T) : 0.12, 0.5 * bump(1.4, 1.9, 2.5, 3, T)); if (T > 17.6) nod(h, -0.42 + 0.62 * smooth(17.6, 18.4, T)); };
      return film(21.5, [a], [[8.6, () => { a.o.position.set(7.6, 0.14, 3.0); a.o.rotation.y = -Math.PI / 2; a.go(-0.2, 3.2, 1.25, Math.PI); cam([-1.0, 1.45, 7.0], [1.2, 1.7, 1], [0.5, 0, -0.3], 9); lamp3(1, 2.4, 2.6, 5.4, 0xffc890, 2.4); }], [15.4, () => { a.to = null; a.o.position.set(-0.2, 0.14, 3.2); a.o.rotation.y = a.ry = Math.PI; cam([1.0, 1.35, 4.9], [-0.35, 2.15, 1.2], [-0.15, 0, -0.3], 6); lamp3(1, 1.2, 2.2, 4.4, 0xffc890, 1.6); }]],
        [[1.0, () => say(tr('Third night', 'Tercera noche'), tr('You are not coming back', 'Ya no piensas volver'), 3.6, YOU)], [9.6, () => say(tr('You walked twenty blocks', 'Caminaste veinte cuadras'), tr('Straight on, without turning', 'Derecho, sin dar vuelta'), 4, YOU)], [16.2, () => say(tr('And you are here again', 'Y otra vez estás aquí'), '', 4, YOU)]],
        (t, dt) => { T = t; S.weather(t, dt); if (t > 2.4 && !left) { left = true; a.go(-8.6, 3.0, 1.55); } if (t > 18.4 && !sign) { sign = true; audio.door(); } const o = smooth(18.4, 21, t); S.leaf.forEach((g, i) => { g.rotation.y = (i ? 1 : -1) * -1.25 * o; }); });
    },
    // ------------------------------------------------------------------------------------------ 4: the photograph
    night4() {
      const S = lobby(), a = you(1.0, -1.75, 2.9), m = keeper(1.95, -1.95, -1.9), pic = props((k) => { k.b(0x3a2414, 0.24, 0.18, 0.014, 0, 0, 0); k.b(0xb8a478, 0.2, 0.14, 0.006, 0, 0, 0.007); k.b(0x4a3a24, 0.035, 0.09, 0.004, -0.03, -0.01, 0.011); k.b(0x4a3a24, 0.1, 0.06, 0.003, 0.03, 0.02, 0.011); }), hold = vec(0.98, 1.3, -1.28), O = 40; let T = 0; m.o.visible = false; a.go(0.98, -1.62, 0.6, 0.0);
      cam([0.1, 1.5, 0.75], [1.05, 1.35, -1.6], [0.25, 0, -0.35], 7); lamp3(0, 1.4, 1.5, -0.8, 0xffc070, 1.6);
      // what is in the picture, built a long way from here: the lobby when it was new, and him in your place
      const r = makeRng(57), k = new Paint(lamps([[O, 3, 1, 0xffe0a8, 1.6, 2]], 0x4a4030)); k.free(0, 0); const wl = worn(r, 0x9a8a68, 3); grid(k, vec(O - 3, 0, 2), vec(6, 0, 0), vec(0, 0, -3), 12, 6, (i, j) => tone(r, (i + j) % 2 ? 0xa89c80 : 0x3a342a, 0.06)); grid(k, vec(O - 3, 0, -1), vec(6, 0, 0), vec(0, 3.4, 0), 16, 10, (i, j) => (j < 3 ? tone(r, 0x5a3c22, 0.08) : wl(i, j, 16, 10))); k.b(0xb0a488, 1.7, 2.6, 0.12, O, 1.3, -0.95); for (const s of [-1, 1]) { k.b(0x7c7660, 0.6, 2.2, 0.06, O + s * 0.31, 1.1, -0.88); k.b(0x2a261c, 0.2, 0.7, 0.07, O + s * 0.31, 1.5, -0.88); k.pot(0x8a7a5a, 0.24, 0.5, O + s * 1.5, 0.25, -0.5, Math.PI); } k.b(0xc8a040, 0.9, 0.4, 0.06, O, 2.9, -0.88); solid(k);
      const F = outfitOf({ ...look.now, body: 0, hat: 0, mask: 0, glasses: 0, suit: look.now.suit, beard: 0 }), old = makeHumanoid({ ...F, seed: MANAGER.seed, skin: MANAGER.skin, hair: MANAGER.hair, hairStyle: MANAGER.hairStyle, height: MANAGER.height, width: MANAGER.width, faceOpts: MANAGER.faceOpts, gloves: 0xc9c5b6 }); old.root.position.set(O, 0, -0.25); idlePose(old, 1); old.root.visible = false; root.add(old.root);
      const mask = canvasTex(256, 192, (g) => { g.clearRect(0, 0, 256, 192); g.fillStyle = '#070605'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#4a2e18'; g.fillRect(58, 40, 140, 112); g.fillStyle = '#c8b88e'; g.fillRect(63, 45, 130, 102); g.clearRect(69, 61, 118, 80); g.fillStyle = 'rgba(150,108,48,0.32)'; g.fillRect(69, 61, 118, 80); pixelText(g, tr('HOTEL UMBRAL, 1957', 'HOTEL UMBRAL, 1957'), 128, 50, '#3a2a18', { align: 'center' }); g.fillStyle = 'rgba(220,200,150,0.5)'; for (let i = 0; i < 26; i++) g.fillRect(70 + (i * 47) % 116, 62 + (i * 31) % 78, 1, 1 + i % 3); }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.65), new THREE.MeshBasicMaterial({ map: mask, transparent: true, fog: false, depthTest: false })); sheet.renderOrder = 900; sheet.position.set(O, 1.42, 0.98); sheet.visible = false; root.add(sheet);
      a.after = (h) => { const q = bump(1.2, 2.2, 12.6, 13.6, T); pic.position.copy(hold).setY(1.3 - 0.17 * smooth(12.6, 13.6, T)); for (const [s, x] of [['L', -0.11], ['R', 0.11]]) reach(h, s, pic.position.clone().add(vec(x, -0.03, -0.05)), T > 12.6 ? Math.max(q, 0.45) : q); nod(h, 0.42 * q, T > 13.4 ? 0.95 * smooth(16.4, 17.0, T) : 0); }; m.after = (h) => nod(h, 0.08, 0, 0);
      return film(21.5, [a, m], [[5.6, () => { sheet.visible = old.root.visible = true; cam([O, 1.36, 1.72], [O, 1.36, 0]); lamp3(0, O, 2.4, 1.6, 0xffe0b0, 2.4); }], [11.8, () => { sheet.visible = old.root.visible = false; lamp3(0, 1.4, 1.5, -0.8, 0xffc070, 1.6); cam([0.35, 1.5, 0.2], [1.2, 1.42, -1.7], [0.1, 0, -0.2], 8); }]],
        [[1.0, () => say(tr('Fourth night', 'Cuarta noche'), tr('Nobody at the desk', 'No hay nadie en la recepción'), 3.6, YOU)], [6.6, () => say(tr('It is him', 'Es él'), tr('He has not aged a day', 'Está igualito'), 4.2, YOU)], [15.6, () => say(tr('I started', 'Yo también empecé'), tr('in the elevator too', 'en el elevador'), 4.4)]],
        (t, dt) => { T = t; S.clock(dt); blink(t, 14.2, 14.35, 0.8); blink(t, 14.6, 15.1); if (t > 14.6 && !m.o.visible) { m.o.visible = true; m.o.position.set(1.62, 0, -1.98); m.o.rotation.y = m.ry = -0.95; audio.lightPop(); } if (t > 15.1 && !S.hit) { S.hit = true; thud([1.6, 1.6, -2], 1.6); } });
    },
    // ------------------------------------------------------------------------------------------ 5: it fits
    night5() {
      const S = lobby(), a = you(0.0, 1.35, 0), b = heir(0.0, 1.35, 0), m = keeper(0.06, 0.92, 0); b.o.visible = false; cam([-0.1, 1.5, 3.0], [0.12, 1.36, 1.2], [0.08, 0, -0.5], 15); lamp3(0, 0.3, 2.2, 2.9, 0xffd090, 2.6); lamp3(1, -1.6, 2.2, 0.2, 0xffb060, 0.9); let T = 0, on = false;
      const coat = props((k) => { const C = 0x2c2a30, L = 0x45424a; k.b(0x8a6a3a, 0.3, 0.02, 0.02, 0, 0.012, 0); k.b(0x9a9486, 0.012, 0.09, 0.012, 0, 0.06, 0); for (const q of [-1, 1]) { k.b(C, 0.2, 0.1, 0.1, q * 0.1, -0.035, 0, 0, 0, -q * 0.22); k.b(C, 0.175, 0.58, 0.09, q * 0.088, -0.35, 0); k.b(C, 0.085, 0.56, 0.085, q * 0.215, -0.34, -0.005, 0, 0, q * 0.07); k.b(L, 0.045, 0.3, 0.012, q * 0.045, -0.18, 0.05, 0, 0, q * 0.2); k.b(L, 0.07, 0.016, 0.01, q * 0.1, -0.45, 0.048); } for (let i = 0; i < 2; i++) k.b(0xb08a3a, 0.016, 0.016, 0.01, 0.01, -0.36 - i * 0.1, 0.05); });
      m.after = (h) => { const y = a.h.body ? 1.46 : 1.44; if (T < 6.9) { const u = smooth(2.2, 3.4, T); coat.position.set(0.74 - 0.1 * u, 1.12 + 0.28 * u, 1.5); coat.rotation.y = -0.15 * u; reach(h, 'R', vec(0.74 - 0.1 * u, 1.2 + 0.28 * u, 1.46), 1); } else for (const [s, x] of [['L', -0.2], ['R', 0.2]]) reach(h, s, vec(x - 0.1, y, 1.36), 1); nod(h, 0.1, T < 6.9 ? 0 : 0.22, T < 6.9 ? 0 : 0.12); };
      const face = (h) => nod(h, 0.42 * bump(7.6, 8.3, 10.4, 11.2, T), -0.5 * bump(3.0, 3.6, 5.6, 6.2, T) + 0.34 * smooth(14.8, 15.6, T)); a.after = face; b.after = face; b.h.face.human({}); m.o.position.set(0.52, 0, 1.08); a.o.position.x = b.o.position.x = -0.1;
      return film(21, [a, b, m], [], [[1.0, () => say(tr('Fifth night', 'Quinta noche'), '', 1.8, YOU)], [3.0, () => say(tr('Try it on', 'Pruébeselo'), tr("It is the manager's jacket", 'Es el saco de la gerencia'), 3.4)], [8.4, () => say(tr('Made to measure', 'Le queda a la medida'), '', 3)], [12, () => say(tr('I am only here for seven nights', 'Yo nada más vengo siete noches'), '', 3, YOU)], [15.8, () => say(tr('That is what I said', 'Eso mismo dije yo'), '', 3.8)]],
        (t, dt) => { T = t; S.clock(dt); blink(t, 6.3, 6.42, 0.75); blink(t, 6.7, 7.4); if (t > 6.9 && !on) { on = true; a.o.visible = false; b.o.visible = true; coat.visible = false; b.live = null; audio.lightPop(); m.o.position.set(0.1, 0, 0.96); drone([0, 1.5, 0], 9, 52); } if (on) { const s = Math.floor(t / 3.1); if (t % 3.1 < 0.12 !== !!b.shut) { b.shut = !b.shut; b.h.face.human({ blink: b.shut && t < 15.6 }); } } }); // (at the end you do not blink either)
    },
    // ------------------------------------------------------------------------------------------ 6: did you ever see him blink?
    night6() {
      const S = lobby(), a = you(-1.75, -4.5, 1.2), old = makeHumanoid({ seed: 70, female: true, height: 0.9, width: 1.0, skin: 0xb98a64, hair: 0xaeaca0, hairStyle: 'bun', top: 'sweater', shirt: 0x5a4a5e, tie: false, print: 'none', jacket: 0x6a5a48, jacketStyle: 'knit', skirt: 0x3a3438, pants: 0x3a3438, shoes: 0x2a2620, glasses: 0x4a3424, glassesShape: 'round', faceOpts: { age: 0.95, tired: true } }), s = actor(old, -1.55, -5.1, 0.2), m = keeper(1.25, -1.62, Math.PI + 0.75), key = ringOfKeys(); let T = 0, smile = false; key.visible = false; S.num(1); S.doors.forEach((d, i) => { d.position.x = -1.6 + (i ? 1 : -1) * 0.78; }); s.go(-1.0, -3.95, 0.7, -2.2); m.o.visible = false;
      cam([-2.35, 1.42, -2.6], [-1.25, 1.32, -4.3], [0.15, 0, -0.35], 9); lamp3(1, -1.7, 2.3, -3.2, 0xffc078, 2.3);
      s.after = (h) => { const k = bump(3.6, 4.4, 12.0, 13, T); a.o.updateMatrixWorld(true); reach(h, 'L', vec(-1.42, 1.12, -4.28), k); nod(h, -0.16, T > 9.7 ? 1.0 * smooth(9.7, 10.4, T) : 0.1); }; a.after = (h) => nod(h, 0.2 - 0.2 * smooth(10.4, 11, T), 0.1 + 0.0 * T); m.after = (h) => { key.position.set(1.02, 1.32, -1.12); key.rotation.set(0, 0.2, Math.sin(T * 2.4) * 0.14); reach(h, 'L', vec(1.02, 1.36, -1.16), 1); nod(h, 0.07, 0, 0.12 * smooth(17.6, 18.6, T)); };
      return film(22, [a, s, m], [[12.8, () => { m.o.visible = key.visible = true; m.o.rotation.y = m.ry = 0; cam([0.95, 1.55, 0.25], [1.17, 1.5, -1.6], [0.06, 0, -0.55], 8); lamp3(0, 1.0, 1.25, -0.55, 0xffc070, 1.7); }]],
        [[1.0, () => say(tr('Sixth night', 'Sexta noche'), '', 2.2, YOU)], [4.2, () => say(tr('Tell me something', 'Oiga, joven'), tr('Did you ever see him blink?', '¿Usted lo ha visto parpadear?'), 3.6, SHE)], [8.0, () => say(tr('Who?', '¿A quién?'), '', 1.6, YOU)], [10.0, () => say(tr('The one with the keys', 'Al de las llaves'), '', 2.6, SHE)], [14.0, () => say(tr('Tomorrow is the last one', 'Mañana es la última'), tr('I have your place ready', 'Ya le tengo su lugar'), 4.2)]],
        (t, dt) => { T = t; S.clock(dt); if (t > 13.4 && !S.keys) { S.keys = true; jingle([1, 1.3, -1.1]); drone([1, 1.3, -1.5], 8, 50); } if (t > 17.6 && !smile) { smile = true; m.h.face.human({ mood: 'smile' }); } });
    },
    // ------------------------------------------------------------------------------------------ the end: he came in
    endDesk() {
      const S = lobby(), b = heir(1.25, -1.62, 0), m = keeper(0.62, -0.3, 2.6), key = ringOfKeys(), n = actor(makeHumanoid({ seed: 4242, female: false, height: 0.98, width: 0.97, skin: 0xb07c56, hair: 0x2a1c14, hairStyle: 'messy', top: 'dress-shirt', shirt: 0x8c8a7a, tie: false, print: 'none', jacket: 0x4a4636, jacketStyle: 'plain', pants: 0x2c2a26, faceOpts: { age: 0.1, tired: true } }), 0, 4.2, Math.PI - 0.1); n.o.visible = false; let T = 0, off = false, gone = false, came = false, snap = false; b.h.face.frozen = true; b.h.face.human({});
      cam([-0.95, 1.52, -0.7], [0.95, 1.38, -0.95], [0.3, 0, 0.05], 9); lamp3(1, -0.3, 2.1, -0.2, 0xffc080, 1.9);
      const drop = vec(1.0, 1.15, -0.9); m.after = (h) => { const k = bump(1.6, 2.5, 4.6, 5.4, T); key.position.lerpVectors(vec(0.86, 1.4, -0.66), drop, smooth(3.0, 3.9, T)); if (T < 4.2) reach(h, 'R', key.position.clone().add(vec(-0.02, 0.05, 0.08)), k); nod(h, 0.12 * k); };
      b.after = (h) => { const k = smooth(8.4, 9.4, T); if (T < 13.4) reach(h, 'L', drop.clone().add(vec(0.05, 0.04, -0.09)), k); else { h.armL.shoulder.rotation.set(-0.35, 0, -0.1); h.armR.shoulder.rotation.set(-0.35, 0, 0.1); h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.75; } nod(h, snap ? 0.1 : 0.4 * bump(3, 4, 11.2, 12.2, T), 0, snap ? 0.3 : 0); };
      return film(33, [b, m, n], [[7.4, () => { cam([0.55, 1.5, 0.45], [1.2, 1.42, -1.6], [0.12, 0, -0.4], 8); }], [14.4, () => { cam([0.42, 1.62, -2.35], [0.35, 1.35, 3], [0, 0, 0.25], 8); n.o.visible = true; key.visible = false; came = true; audio.door(); lamp3(1, 0.1, 2.5, 3.0, 0xffb868, 1.5); }], [20.4, () => { cam([-0.3, 1.6, 2.7], [0.75, 1.42, -1.2], [0.1, 0, -0.5], 8); n.o.visible = false; lamp3(0, 1.5, 1.35, -0.75, 0xffc070, 1.5); b.o.rotation.y = b.ry = -0.32; }]],
        [[1.2, () => say(tr('Twenty-one years', 'Veintiún años'), tr('waiting for somebody', 'esperando a alguien'), 3.4)], [4.9, () => say(tr('Now I can go', 'Ya me puedo ir'), '', 2.4)], [9.6, () => say(tr('A permanent position', 'Puesto de planta'), tr('Nobody retires from here', 'Aquí nadie se jubila'), 3.8, YOU)], [16.0, () => say(tr('Good evening', 'Buenas noches'), tr('I came about the job', 'Vengo por el trabajo'), 3.4, SHE)], [21.4, () => say(tr('You must be the new one', 'Usted es el nuevo, ¿verdad?'), tr('You are late', 'Llega tarde'), 3.4, YOU)], [25.6, () => say(tr('Seven nights', 'Siete noches'), tr('Not one less', 'Ni una menos'), 3.2, YOU)]],
        (t, dt) => { T = t; S.clock(dt); if (t > 3.8 && !S.keys) { S.keys = true; jingle([1, 1.2, -0.9]); } blink(t, 6.3, 6.4, 0.8); blink(t, 6.62, 7.4); if (t > 6.62 && !gone) { gone = true; m.o.visible = false; audio.lightPop(); } if (came && !off) { off = true; n.go(0.15, 1.9, 0.95, Math.PI - 0.2); }
          blink(t, 29.2, 29.9); if (t > 29.3 && !snap) { snap = true; audio.lightPop(); b.o.position.set(0.2, 0, 1.35); b.ry = b.o.rotation.y = -0.18; wrong(b.h); lamp3(0, 0.1, 1.0, 1.95, 0xffb060, 1.3); } if (t > 29.9 && !S.hit) { S.hit = true; thud([0, 1.6, 2.2], 2.4); say(tr('Welcome', 'Bienvenido'), '', 1.4, RED); } if (t > 31.6) dark(1); });
    },
    // ------------------------------------------------------------------------------------------ the end: you shut the door on him
    endHome() {
      let a = you(0, 0.95, 0, 0.3), P2 = null; const S = SHOTS.hotel(); S.taxi.visible = false; S.down.visible = false; S.rain.visible = false; air(0x6e5a56, 0.034); S.leaf.forEach((g, i) => { g.rotation.y = (i ? 1 : -1) * -1.25; }); cam([1.1, 1.45, 6.9], [-0.05, 1.55, 1], [-0.25, 0, 0.3], 9); a.go(0.1, 4.2, 0.95, 0); lamp3(1, 1.0, 2.3, 6.3, 0xffc8a0, 2.4); let T = 0, ride = null, lot = false, out = false, T0 = 0; 
      a.after = (h) => { if (!ride) { nod(h, T < 5 ? -0.12 : lot ? 0 : -0.1, 0, 0); a.o.position.y = lot ? 0 : 0.14 + 0.26 * (1 - smooth(0.7, 1.5, a.o.position.z)); } };
      const c = cuts([
        [8.8, () => { // from across the street: there is nothing there
          a.o.removeFromParent(); clear(); lot = true; air(0xb08a74, 0.03); S.town = avenue(); const r = makeRng(12), k = new Paint(lamps([[0, 6, 12, 0xffc090, 5, 6]], 0x4a4450)); k.free(0, 0); grid(k, vec(-7, 0.13, 6), vec(14, 0, 0), vec(0, 0, -6), 20, 9, (i, j) => tone(r, (i + j) % 2 ? 0x5c5a58 : 0x54524f, 0.08)); grid(k, vec(-7, 0.1, 0), vec(14, 0, 0), vec(0, 0.3, -9), 20, 12, () => tone(r, 0x5a4c38, 0.24)); grid(k, vec(-14, 0, 14), vec(28, 0, 0), vec(0, 0, -8), 24, 8, () => tone(r, 0x34363c, 0.16)); for (const s of [-1, 1]) grid(k, vec(s > 0 ? 7 : -14, 0.13, 6), vec(7, 0, 0), vec(0, 0, -6), 10, 9, (i, j) => tone(r, (i + j) % 2 ? 0x5c5a58 : 0x54524f, 0.08)); k.b(0x6a6864, 28, 0.15, 0.14, 0, 0.07, 6);
          for (let i = 0; i < 26; i++) { const x = -6.8 + i * 0.545, h = 1.5 + r() * 0.35; if (i === 11 || i === 12) continue; k.b([0x6a5238, 0x5a4630, 0x74603e][i % 3], 0.5, h, 0.05, x, 0.13 + h / 2, 0.1, 0, 0, (r() - 0.5) * 0.05); } for (const y of [0.55, 1.25]) k.b(0x4a3a28, 13.8, 0.09, 0.05, 0, y, 0.04); for (let i = 0; i < 46; i++) { const h = 0.3 + r() * 0.7; k.b(r() < 0.5 ? 0x5e6a3a : 0x7a7444, 0.03, h, 0.03, -6.6 + r() * 13.2, 0.2 + h / 2, -0.5 - r() * 6, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4); }
          for (const [x, y, z, W, H] of [[-4.6, 1.7, -7.5, 1.2, 3.4], [-3.2, 0.9, -7.4, 1.6, 1.8], [4.2, 2.3, -7.8, 0.9, 4.6], [5.4, 1.1, -7.6, 1.4, 2.2]]) k.b(0x2c2622, W, H, 0.4, x, y, z); solid(k); // (what is left of the back wall, black)
          const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), flat({ map: canvasTex(76, 38, (g) => { g.fillStyle = '#c8bc98'; g.fillRect(0, 0, 76, 38); g.strokeStyle = '#7a1c14'; g.strokeRect(2.5, 2.5, 71, 33); pixelText(g, tr('LOT', 'TERRENO'), 38, 8, '#7a1c14', { align: 'center' }); pixelText(g, tr('FOR SALE', 'EN VENTA'), 38, 21, '#2a2018', { align: 'center' }); }) })); sg.position.set(2.5, 1.35, 0.16); sg.rotation.z = -0.03; root.add(sg);
          root.add(a.o); a.to = null; a.o.position.set(-0.75, 0, 9.6); a.o.rotation.y = a.ry = Math.PI; lamp3(0, 1, 3, 12.5, 0xffc090, 2.6); cam([0.55, 1.5, 12.6], [-0.25, 1.5, 4], [0, 0.2, 0.7], 8); }],
        [18.0, () => { clear(); lot = false; T0 = T; ride = SHOTS.taxi({ dawn: true, cues: [] }); P2 = makePlayer({ ...look.now, hat: 2 }); a = actor(P2.h, 0.3, 0.42, Math.PI, -0.55); a.live = (q) => P2.live(q); cam([0.17, 1.13, -0.6], [0.26, 1.02, 0.6]); lamp3(1, 0.1, 1.3, -0.45, 0xffd0a0, 1.5); a.after = (h) => { for (const l of [h.legL, h.legR]) { l.hip.rotation.x = -1.45; l.knee.rotation.x = 1.3; } nod(h, 0.02, 0.75 * bump(26.2, 27, 30, 31, T)); }; }],
      ]);
      return { dur: 37, cues: [[1.4, () => say(tr('It is getting light', 'Ya está amaneciendo'), '', 3, YOU)], [10, () => say(tr('Where the hotel was', 'Donde estaba el hotel'), tr('there is an empty lot', 'hay un terreno baldío'), 3.8, YOU)], [14.2, () => say(tr('It burned down in 1957', 'Se quemó en 1957'), '', 3, YOU)], [19.2, () => say(tr('You are the first one who calls me', 'Es el primero que me habla'), tr('to go home', 'para el regreso'), 3.8)], [23.6, () => say(tr('Where to?', '¿A dónde lo llevo?'), '', 2.4)], [27, () => say(tr('Home', 'A mi casa'), '', 3, YOU)], [31, () => say(tr('I still know the way', 'Todavía me acuerdo'), tr('', 'por dónde es'), 3.6, YOU)]],
        update(t, dt) { T = t; drifts(dt); if (!lot && !ride) { S.weather(t, 0); if (t > 5.2 && !out) { out = true; audio.lightPop(); } const on = t < 5.2 ? 1 : t < 6 && Math.sin(t * 50) > 0 ? 0.8 : 0.06; for (const q of S.neon) q.material.color.setScalar(on); } else if (lot && S.town) S.town(t); if (ride) ride.update(Math.min(13, 2 + t - T0), dt); a.update(dt); c(t); } };
    },
  };
}
const Y = new THREE.Vector3(0, 1, 0);
