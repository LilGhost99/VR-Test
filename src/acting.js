// What bodies do by themselves, on top of whatever pose they have this frame:
//   gestures  people (and whatever is dressed as one: nobody can tell by this) look at a watch, rub their neck, cross their arms, look back down the hall...
//             Some do a lot of it, some nothing at all. Only with hands that are free (nothing carried, nothing the visitor itself needs them for).
//   weight    the trunk lags when somebody sets off and tips over a little when they stop; the shoulders follow the head
//   fury      what came out of a disguise does not stand there: it snaps through a few impossible poses, breathes hard, twitches, and some of
//             them move like an old film with half its frames missing
// main.js: undo() before the visitor's own update, pose() after it (before rig / contact), so no animation of anybody ever sees these changes.
import { GROW } from './room.js';
import * as THREE from 'three';
import { audio } from './audio.js';

export const ACT = { on: true, none: 0.25, film: 0.4 };
/** Hands that are never free, by who it is (what is really held is found out by itself). */
const BUSY = { hoodie: 'LR', injured: 'LR', 'recien-casada': 'LR', festejado: 'R', nurse: 'L', 'old-man': 'R', schoolgirl: 'R' };
const STOOP = { hollow: [0.34, 0.3, 0.42, 0.3], 'open-face': [0.2, 0.1, 0.3, 0.5], smiler: [0.14, 0.12, 0, 0] }; // how some of them stand when they are out: trunk, neck, arms, elbows
const STILL = ['stare', 'twins'], CLOSE = ['hips', 'wave', 'back', 'peek']; // (what does not tremble; what is not done inside the lift)
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, sin = Math.sin;
const _u = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _x = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _w = new THREE.Vector3();

/** The same turn can be written in several ways: the one nearest to the last frame's (others blend these numbers one by one, and a flip there is an arm that jumps). */
const TAU = Math.PI * 2, wrapTo = (a, b) => a + TAU * Math.round((b - a) / TAU), _alt = new THREE.Vector3(), _one = new THREE.Vector3();
function near(e, was, k) {
  if (k < 0.1) was.set(0, 0, 0); // (a new movement starts from the arm hanging down)
  _one.set(wrapTo(e.x, was.x), wrapTo(e.y, was.y), wrapTo(e.z, was.z)); _alt.set(wrapTo(e.x + Math.PI, was.x), wrapTo(Math.PI - e.y, was.y), wrapTo(e.z + Math.PI, was.z)); if (_alt.distanceToSquared(was) < _one.distanceToSquared(was)) _one.copy(_alt); e.set(_one.x, _one.y, _one.z); was.copy(_one);
}
/** The wrist of an arm at (x, y, z) of the torso, the elbow towards (px, py, pz), by k. The hand travels there from where it is (never two turns
 *  blended: when they are half a circle apart the way round flips, and the arm jumps). */
const _w0 = new THREE.Vector3(), _e0 = new THREE.Vector3(), LOW = 0.335;
export function reachTo(arm, x, y, z, px, py, pz, k) {
  if (k <= 0) return; const S = arm.shoulder.position, a = 0.3, b = LOW, eb = arm.elbow.rotation.x;
  _e0.set(0, -a, 0).applyQuaternion(arm.shoulder.quaternion); _w0.set(0, -b * Math.cos(eb), -b * Math.sin(eb)).applyQuaternion(arm.shoulder.quaternion).add(_e0); // where elbow and wrist are now, from the shoulder
  const arc = Math.sin(Math.PI * k) * 0.09, sd = Math.sign(S.x) || 1; _d.set(x - S.x, y - S.y, z - S.z).sub(_w0).multiplyScalar(k).add(_w0); _d.z += arc; _d.x += sd * arc * 0.6; // round the body, not through it
  const d = clamp(_d.length(), 0.12, a + b - 0.004); _d.normalize(); const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(1 - c * c);
  _p.copy(_e0).addScaledVector(_d, -_e0.dot(_d)); if (_p.lengthSq() < 1e-5) _p.set(sd * 0.3, -0.2, -1); _p.normalize().multiplyScalar(1 - k); _u.set(px, py, pz).normalize(); _p.addScaledVector(_u, k); _p.addScaledVector(_d, -_p.dot(_d)); if (_p.lengthSq() < 1e-5) _p.set(sd, -0.3, -0.5).addScaledVector(_d, -(sd * _d.x - 0.3 * _d.y - 0.5 * _d.z)); _p.normalize();
  _u.copy(_d).multiplyScalar(c).addScaledVector(_p, s); _f.copy(_d).multiplyScalar(d).addScaledVector(_u, -a).normalize(); // upper arm, forearm
  const bend = Math.acos(clamp(_u.dot(_f), -1, 1)); _f.addScaledVector(_u, -_f.dot(_u)); if (_f.lengthSq() < 1e-6) return; _f.normalize(); _u.negate(); _x.crossVectors(_u, _f); _m.makeBasis(_x, _u, _f); _q.setFromRotationMatrix(_m);
  const w = Math.min(1, k * 6), e = arm.elbow.rotation; arm.shoulder.quaternion.slerp(_q, w); near(arm.shoulder.rotation, arm.was || (arm.was = new THREE.Vector3()), k); e.x += (-bend - e.x) * w; e.y *= 1 - w; e.z *= 1 - w;
}

// Each: secs, arms ('one' | 'both' | ''), at(o): o = { t, k, s: side (-1 L, 1 R), hand(side, x, y, z, px, py, pz) , head(x, y, z), body(x, y, z), foot(side, x), r: a number of this time }
export const GESTURES = {
  watch: { secs: [1.6, 2.6], arms: 'one', walk: true, at(o) { o.hand(o.s, o.s * 0.07, 0.4, 0.27, o.s, -0.35, 0.1); o.head(0.42, o.s * 0.16, 0); } },
  scratch: { secs: [1.6, 2.8], arms: 'one', at(o) { const q = sin(o.t * 15) * 0.014; o.hand(o.s, o.s * 0.15, 0.86 + q, -0.02 + q, o.s, 0.1, 0.35); o.head(0.12, -o.s * 0.1, -o.s * 0.14); } },
  nape: { secs: [2, 3.6], arms: 'one', at(o) { const q = sin(o.t * 5) * 0.02; o.hand(o.s, o.s * (0.12 + q), 0.68, -0.1, o.s, 0.35, 0.5); o.head(0.3, 0, -o.s * 0.16); o.body(0.04, 0, 0); } },
  chin: { secs: [2.4, 4.5], arms: 'both', at(o) { o.hand(o.s, o.s * 0.045, 0.63, 0.19, o.s * 0.45, -1, 0.4); o.hand(-o.s, o.s * 0.1, 0.29, 0.2, -o.s, -0.6, 0.1); o.head(0.08, -o.s * 0.12, o.s * 0.07); } },
  crossed: { secs: [3, 8], arms: 'both', at(o) { o.hand(o.s, -o.s * 0.13, 0.33, 0.2, o.s, -0.7, 0); o.hand(-o.s, o.s * 0.12, 0.38, 0.17, -o.s, -0.7, 0); o.body(-0.03, 0, 0); } },
  hips: { secs: [2.4, 5], arms: 'both', at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.17, 0.04, 0.09, s, 0, -0.5); o.body(-0.05, 0, 0); } },
  hip: { secs: [2.4, 5], arms: 'one', at(o) { o.hand(o.s, o.s * 0.17, 0.04, 0.09, o.s, 0, -0.5); o.body(-0.02, -o.s * 0.06, o.s * 0.03); } },
  pocket: { secs: [3, 7], arms: 'one', walk: true, at(o) { o.hand(o.s, o.s * 0.2, 0.0, 0.07, o.s * 0.6, 0, -1); } },
  brow: { secs: [1.3, 1.8], arms: 'one', walk: true, at(o) { const q = sm(0.25, 0.75, o.u); o.hand(o.s, o.s * (-0.03 + 0.15 * q), 0.83, 0.17 - 0.05 * q, o.s, -0.1, 0.3); o.head(0.1 - 0.12 * q, 0, 0); } },
  yawn: { secs: [2.2, 3], arms: 'one', at(o) { o.hand(o.s, o.s * 0.03, 0.655, 0.2, o.s, -0.8, 0.1); const q = Math.sin(o.u * Math.PI); o.head(-0.3 * q, 0, o.s * 0.06); o.body(-0.07 * q, 0, 0); } },
  cough: { secs: [1.4, 1.8], arms: 'one', at(o) { const q = Math.max(0, sin(o.t * 13)) * (o.u > 0.2 && o.u < 0.75 ? 1 : 0); o.hand(o.s, o.s * 0.03, 0.655, 0.2, o.s, -0.8, 0.1); o.head(0.16 + 0.13 * q, o.s * 0.2, 0); o.body(0.07 + 0.07 * q, 0, 0); } },
  tug: { secs: [1.4, 2.2], arms: 'both', at(o) { const q = Math.abs(sin(o.t * 5)) * 0.03; for (const s of [-1, 1]) o.hand(s, s * 0.08, 0.17 - q, 0.17, s, -0.3, -0.2); o.head(0.34, 0, 0); } },
  rub: { secs: [1.8, 3.2], arms: 'both', at(o) { const q = sin(o.t * 9) * 0.022; o.hand(1, 0.035, 0.25 + q, 0.25 + q, 1, -0.5, -0.2); o.hand(-1, -0.035, 0.25 - q, 0.25 - q, -1, -0.5, -0.2); o.head(0.14, 0, 0); o.body(0.05, 0, 0); } },
  hug: { secs: [2.4, 5], arms: 'both', at(o) { const q = sin(o.t * 3) * 0.02; o.hand(o.s, -o.s * 0.17, 0.42 + q, 0.14, o.s * 0.6, -1, 0.3); o.hand(-o.s, o.s * 0.15, 0.36 - q, 0.18, -o.s * 0.6, -1, 0.3); o.body(0.07, 0, 0); o.head(0.1, 0, 0); } },
  wave: { secs: [1.3, 1.9], arms: 'one', far: true, walk: true, at(o) { o.hand(o.s, o.s * (0.36 + sin(o.t * 12) * 0.07), 0.9, 0.12, o.s, -0.6, -0.2); } },
  back: { secs: [1.5, 2.6], arms: '', at(o) { const q = sm(0, 0.22, o.u) - sm(0.72, 1, o.u); o.head(0, o.s * 0.85 * q, 0); o.body(0, o.s * 0.55 * q, 0); } },
  up: { secs: [1.3, 2.4], arms: '', at(o) { o.head(-0.36, o.s * 0.08, 0); } },
  peek: { secs: [1.2, 2.2], arms: '', at(o) { o.body(0.06, 0, -o.s * 0.16); o.head(0.02, -o.s * 0.15, -o.s * 0.1); } },
  roll: { secs: [1.6, 2.6], arms: '', at(o) { o.head(0.22 * Math.cos(o.u * 6.28) - 0.1, 0, 0.32 * sin(o.u * 6.28)); } },
  tap: { secs: [1.6, 4], arms: '', at(o) { o.foot(o.s, -0.32 * Math.max(0, sin(o.t * 11))); } },
};
const NAMES = Object.keys(GESTURES);

const JOINTS = (h) => [h.torso, h.neck, h.head, h.armL.shoulder, h.armR.shoulder, h.armL.elbow, h.armR.elbow, h.legL.foot, h.legR.foot, h.hips, h.legL.hip, h.legR.hip, h.legL.knee, h.legR.knee];
/** One body. person: it behaves like people do. */
export function createActor(h, id, rnd = Math.random) {
  const J = JOINTS(h), was = J.map(() => new THREE.Euler()), held = J.map(() => new THREE.Euler()), prev = J.map(() => new THREE.Euler()), off = J.map(() => new THREE.Vector3()), offY = new THREE.Vector3(), prevY = new THREE.Vector3(), wasY = new THREE.Vector3(), r = (a, b) => a + (b - a) * rnd(), busy = BUSY[id] || '', lazy = rnd() < ACT.none, pace = r(0.6, 1.5), liked = NAMES.filter(() => rnd() < 0.55);
  let on = false, melt = 0, seen = false, g = null, next = r(0.25, 1), last = null, k = 0, px = null, pz = 0, vf = 0, vs = 0, lean = 0, leanV = 0, side = 0, sideV = 0, turn = 0, fury = -1, snap = 0, pose = null, twitch = 0, twT = r(0.4, 1.5), film = 0, frame = 0, tremble = r(0.7, 1.3), bent = (rnd() < 0.5 ? -1 : 1) * r(0.08, 0.2);
  const free = (s) => { const a = s < 0 ? h.armL : h.armR; return !busy.includes(s < 0 ? 'L' : 'R') && !a.gripping && !a.gripPalm && !(h.lost && h.lost.arm); };
  const o = { t: 0, u: 0, k: 0, s: 1, hand(s, x, y, z, a, b, c) { reachTo(s < 0 ? h.armL : h.armR, x, y, z, a, b, c, o.k); }, head(x, y, z) { const e = h.head.rotation, q = o.k * o.look; e.x += (x - e.x) * q; e.y += (y - e.y) * q; e.z += z * q; }, body(x, y, z) { const e = h.torso.rotation; e.x += x * o.k; e.y += y * o.k; e.z += z * o.k; }, foot(s, x) { (s < 0 ? h.legL : h.legR).foot.rotation.x += x * o.k; }, look: 1 };
  const choose = (c) => { const L = NAMES.filter((n) => { const G = GESTURES[n]; if (n === last || (c.moving && !G.walk) || (G.far && !(c.dist > 4)) || (c.inside && CLOSE.includes(n))) return false; return G.arms === 'both' ? free(1) && free(-1) : G.arms ? free(1) || free(-1) : true; }); const F = L.filter((n) => liked.includes(n)), A = F.length > 1 ? F : L; return A[Math.floor(rnd() * A.length)]; };
  /** Would this one put a hand or an elbow through something? (c.fits: the inside of the lift, the doorway, the hall) */
  const fits = (c) => { if (!c.fits || !g || !g.G.arms) return true; h.torso.updateWorldMatrix(true, false); for (const A of [h.armL, h.armR]) { A.shoulder.updateWorldMatrix(false, true); if (!c.fits(A.elbow.getWorldPosition(_w)) || !c.fits(A.hand.getWorldPosition(_w))) return false; } return true; };
  const api = {
    get doing() { return g && g.n; }, get mad() { return fury >= 0; },
    /** Start one (tests, events). */
    play(n, secs, s) { const G = GESTURES[n]; g = { n, G, t: 0, secs: secs || r(...G.secs), off: false, s: s || (free(1) && (rnd() < 0.62 || !free(-1)) ? 1 : -1) }; },
    stop() { if (g) g.off = true; },
    /** ...and quickly: something has happened. */
    drop() { if (g) { g.off = true; g.fast = 3; } },
    /** It is out: from now on it moves like what it is. */
    throe(secs = 0.95) { fury = secs; g = null; film = rnd() < ACT.film ? r(9, 14) : 0; },
    undo() { if (!on) return; on = false; for (let i = 0; i < J.length; i++) J[i].rotation.copy(was[i]); h.hips.position.copy(wasY); },
    /** c: { person, moving, dist, inside, calm (free to fidget), look (0: the head is busy with something), x, z, ry (where it is), t } */
    pose(dt, c) {
      for (let i = 0; i < J.length; i++) was[i].copy(J[i].rotation); wasY.copy(h.hips.position); on = true; if (!ACT.on || dt <= 0) return;
      // ---- no cuts: when the whole body is suddenly in another pose it gets there in a few frames
      if (c.raw) melt = 0; else if (seen) { let n = 0; for (let i = 0; i < J.length; i++) { const a = J[i].rotation, b = prev[i]; if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) > 0.2) n++; } if (n >= 3 || Math.abs(h.hips.position.y - prevY.y) > 0.03) { const e = melt * melt * (3 - 2 * melt); for (let i = 0; i < J.length; i++) { const a = J[i].rotation, b = prev[i], o = off[i]; o.set(b.x - a.x + o.x * e, b.y - a.y + o.y * e, b.z - a.z + o.z * e); } offY.multiplyScalar(e).add(prevY).sub(h.hips.position); melt = 1; } }
      for (let i = 0; i < J.length; i++) prev[i].copy(J[i].rotation); prevY.copy(h.hips.position); seen = true;
      if (melt > 0) { melt = Math.max(0, melt - dt / 0.2); const e = melt * melt * (3 - 2 * melt); for (let i = 0; i < J.length; i++) { const a = J[i].rotation, o = off[i]; a.x += o.x * e; a.y += o.y * e; a.z += o.z * e; } h.hips.position.addScaledVector(offY, e); }
      // ---- weight
      if (px != null && dt < 0.1) { const co = Math.cos(c.ry), si = sin(c.ry), dx = (c.x - px) / dt, dz = (c.z - pz) / dt, f = dx * si + dz * co, l = dx * co - dz * si; if (c.inside && !c.moving) { vf = f; vs = l; } /* (pushed about: touch.js does the leaning) */ else if (Math.abs(f) + Math.abs(l) < 5) { leanV = clamp(leanV - (f - vf) * 0.65, -1.1, 1.1); sideV = clamp(sideV + (l - vs) * 0.45, -0.8, 0.8); vf = f; vs = l; } } px = c.x; pz = c.z;
      const n = Math.max(1, Math.ceil(dt / 0.02)), q = dt / n; for (let i = 0; i < n; i++) { leanV += (-52 * lean - 5.2 * leanV) * q; lean += leanV * q; sideV += (-52 * side - 5.2 * sideV) * q; side += sideV * q; } lean = clamp(lean, -0.2, 0.2); side = clamp(side, -0.14, 0.14);
      const T = h.torso.rotation, H = h.head.rotation, N = h.neck.rotation; T.x += lean; T.z += side; N.x -= lean * 0.45; for (const a of [h.armL, h.armR]) if (c.person && !a.gripping && !a.gripPalm) a.shoulder.rotation.x -= lean * 1.3;
      if (c.person) { const w = clamp(H.y, -1.2, 1.2) * 0.24; turn += (w - turn) * Math.min(1, dt * 3.2); T.y += turn; H.y -= turn * 0.85; } // (the shoulders come after the eyes)
      // ---- gestures
      if (c.person && c.calm) {
        if (!g && !lazy) { next -= dt; if (next <= 0) { const m = choose(c); next = r(0.5, c.inside ? 9 : c.moving ? 5 : 2.6) * pace; if (m) { last = m; api.play(m); if (c.fits) { o.t = o.u = 0.5; o.s = g.s; o.k = 1; o.look = 0; for (let i = 0; i < J.length; i++) held[i].copy(J[i].rotation); g.G.at(o); const ok = fits(c); for (let i = 0; i < J.length; i++) J[i].rotation.copy(held[i]); if (!ok) g = null; } } } }
      } else api.stop();
      if (g) { g.t += dt; if (c.moving && !g.G.walk) api.stop(); o.t = g.t; o.u = clamp(g.t / g.secs); o.s = g.s; k = clamp(k + (g.off || g.t > g.secs - 0.38 ? -dt / 0.38 * (g.fast || 1) : dt / 0.36)); o.k = k * k * (3 - 2 * k); o.look = c.look ?? 1; if (k <= 0 && (g.off || g.t > 0.1)) g = null; else { g.G.at(o); if (!fits(c)) { g.off = true; g.fast = 2; } } }
      // ---- fury
      if (c.fury && !STILL.includes(id)) {
        const t = c.t; let a = 0; if (fury > 0) { fury = Math.max(0, fury - dt); snap -= dt; if (snap <= 0 || !pose) { snap = r(0.06, 0.13); pose = { h: [r(-0.7, 0.5), r(-0.9, 0.9), r(-1, 1)], b: [r(-0.4, 0.45), r(-0.5, 0.5), r(-0.4, 0.4)], l: [r(-1.6, 0.6), r(-0.6, 0.2), r(-2, -0.1)], r: [r(-1.6, 0.6), r(-0.2, 0.6), r(-2, -0.1)] }; if (rnd() < 0.4) audio.crack && audio.crack(c.at); } a = sm(0, 0.3, fury) * 0.95; } else if (fury < 0) fury = 0;
        if (a > 0) { H.x += (pose.h[0] - H.x) * a; H.y += (pose.h[1] - H.y) * a; H.z += (pose.h[2] - H.z) * a; T.x += pose.b[0] * a; T.y += pose.b[1] * a; T.z += pose.b[2] * a; for (const [A, P, s] of [[h.armL, pose.l, -1], [h.armR, pose.r, 1]]) { const S = A.shoulder.rotation; S.x += (P[0] - S.x) * a; S.z += (P[1] - S.z) * a; A.elbow.rotation.x += (P[2] - A.elbow.rotation.x) * a; } }
        const P = STOOP[id]; if (P) { const u = sm(0, 1, 1 - fury) * (c.touching ? 0.3 : 1), z = sin(t * 1.3 + bent) * 0.12 + sin(t * 0.47) * 0.08; T.x += P[0] * u; N.x -= P[1] * u; T.z += (bent + z) * 0.6 * u; H.z -= (bent * 2 + z) * u; if (!c.touching) { h.armL.shoulder.rotation.x -= (P[2] + z) * u; h.armR.shoulder.rotation.x -= (P[2] * 0.5 - z) * u; h.armL.elbow.rotation.x -= P[3] * u; h.armR.elbow.rotation.x -= P[3] * 1.5 * u; } } // (it does not carry itself upright any more)
        const w = tremble, br = sin(t * 6.4); T.x += br * 0.022 * w; N.x -= br * 0.012 * w; H.z += sin(t * 43) * 0.014 * w; H.x += sin(t * 37 + 1) * 0.011 * w; for (const [A, s] of [[h.armL, -1], [h.armR, 1]]) { A.shoulder.rotation.z += s * (0.03 + 0.03 * br) * w + sin(t * 41 + s) * 0.01 * w; A.elbow.rotation.x += sin(t * 47 + s * 2) * 0.018 * w; }
        twT -= dt; if (twT <= 0) { twT = r(0.5, 2.6); twitch = 0.11; api.tw = [r(-0.25, 0.25), r(-0.5, 0.5), r(-0.55, 0.55)]; } if (twitch > 0) { twitch -= dt; H.x += api.tw[0]; H.y += api.tw[1]; H.z += api.tw[2]; T.z -= api.tw[2] * 0.2; }
        if (film && !c.touching) { frame -= dt; if (frame > 0) { for (let i = 0; i < J.length; i++) J[i].rotation.copy(held[i]); } else { frame = 1 / film * (rnd() < 0.12 ? 2.2 : 1); for (let i = 0; i < J.length; i++) held[i].copy(J[i].rotation); } } // (it moves on every fifth frame or so)
      }
    },
  };
  return api;
}
const actorOf = (inst, id) => inst.acts || (inst.acts = createActor(inst.h, id)), usable = (h) => h && h.torso && h.neck && h.armL && h.armR && h.legL && h.legR && h.legL.foot;
const scared = (inst) => !!inst.fr && (!!inst.fr.style || inst.fr.jolt < 0.7 || inst.fr.swap != null); const _c = {}; export const FITS = (w) => Math.abs(w.x) < (w.z > -0.93 ? 0.94 + GROW : w.z > -1.22 ? 0.47 : 1.12) && w.z < 0.98 + GROW;
/** Somebody out in the hall. */
export function actVisitor(v, dt, game) {
  const inst = v.inst, h = inst.h; if (!usable(h)) return; const human = v.def.kind === 'human', mask = !!inst.mask, A = actorOf(inst, v.def.id), O = inst.object;
  const c = _c; c.person = human || mask; c.moving = v.moving; c.dist = Math.abs(v.z); c.inside = false; c.x = O.position.x; c.z = O.position.z; c.ry = O.rotation.y; c.t = v.t; c.look = v.contact ? 0 : 1; c.at = O.position; c.fits = FITS; c.raw = scared(inst); c.fury = !!v.unmasked; c.touching = !!v.contact;
  c.calm = (v.phase === 'approach' || v.phase === 'wait') && !v.room && !(inst.m > 0) && !v.rig && !v.run && !(v.holdT > 0) && !(v.react && v.react.k > 0.15) && !v.hurt && !(v.flinchT > 0 && v.react && v.react.lit > 0.3);
  if (v.unmasked && !A.mad && v.phase !== 'jumpscare') A.throe(); A.pose(dt, c);
}
/** Somebody in the lift (or getting out of it). */
export function actPassenger(p, dt, calm) {
  const inst = p.inst, h = inst.h; if (!usable(h) || p.unmasked) return; const A = actorOf(inst, p.def ? p.def.id : ''), O = inst.object, c = _c;
  c.person = true; c.moving = p.state !== 'standing'; c.dist = 0; c.inside = true; c.x = O.position.x; c.z = O.position.z; c.ry = O.rotation.y; c.t = p.t; c.look = p.impostor && p.floors ? 0 : 0.8; c.fits = FITS; c.fury = false; c.raw = scared(inst); c.touching = false; c.calm = calm && p.state === 'standing' && !((p.fear || 0) > 0.12) && !p.caught && !(p.react && p.react.k > 0.15); A.pose(dt, c);
}
export const unact = (inst) => { if (inst && inst.acts) inst.acts.undo(); };
