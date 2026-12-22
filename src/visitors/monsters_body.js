// Body-horror monsters (BODY pack). Wrong bodies, wrong movement. Each one owns its root (ownsTransform)
// and moves it smoothly with makeMover(): no position jumps, whatever moment you shut the door on it.
// Phases: approach (walk + its tell), wait (the face doing something wrong), rejected (rush the door,
// then its own signature attack on the windows), jumpscare (a close-up beat: pause, then the lunge).
import * as THREE from 'three';
import { monster } from './registry.js';
import {
  winFaceX,
  DOOR, lerp, clamp01, smooth, damp, hash, twitch, makeMover, makePoser, makeMaw, makeGlints,
  makeLongFingers, vmerge, vcMat, COL, doorRush, doorState, noticePush,
} from './sfx_body.js';

// Low-sided, flat-shaded pieces, shared by every instance (never disposed).
const LIMB = new THREE.CylinderGeometry(1, 0.72, 1, 6, 1).translate(0, -0.5, 0);
const STRAND = new THREE.CylinderGeometry(1, 0.35, 1, 4, 2).translate(0, -0.5, 0);
for (const g of [LIMB, STRAND]) g.userData.shared = true;

// ---- palette (psx.js PAL family; never pure black / white) ----
const INK = '#15160f', BONE = '#e6e2d0', BONE_DIM = '#c9c2a8', SOCKET = '#3a2f26', SOCKET_DEEP = '#241d17';
const OXBLOOD = '#5e1c16', OXDARK = '#3a120e', RED = '#7a2018';
const PALE = 0xa8a490; // dead, desaturated skin (not white)
const cssOf = (hex) => '#' + hex.toString(16).padStart(6, '0');
const R = Math.round;
const PI = Math.PI;

/** Pale dead face painted in pixel blocks on the 32x40 grid.
 *  o: { open 0..1, eyes:'stare'|'black'|'white'|'tiny'|'roll'|'wide', look -1..1 (pupils), tears, veins, gaunt, blood } */
function deadFace(g, w, h, skinCss, o = {}, base) {
  base(g, w, h, { skinCss, irisCss: '#2e3029', mouthCss: '#4a3a36', age: 0.6 });
  g.fillStyle = 'rgba(150,156,136,0.32)'; g.fillRect(0, 0, w, h);                 // grey-olive pallor wash
  g.fillStyle = 'rgba(40,34,26,0.5)'; g.fillRect(5, 23, 4, 5); g.fillRect(23, 23, 4, 5); // hollow cheeks
  if (o.gaunt) { g.fillStyle = 'rgba(30,24,18,0.55)'; g.fillRect(4, 22, 5, 8); g.fillRect(23, 22, 5, 8); g.fillRect(7, 11, 18, 1); }
  const L = w / 2 - 6, Rr = w / 2 + 6;
  for (const cx of [L, Rr]) {                                                       // sunken sockets
    g.fillStyle = SOCKET; g.fillRect(cx - 5, 13, 10, 8);
    g.fillStyle = SOCKET_DEEP; g.fillRect(cx - 4, 14, 8, 6);
  }
  if (o.veins) { // dark veins crawling out of the sockets
    g.fillStyle = '#4a3e4a';
    for (const [x, y, ww, hh] of [[3, 12, 1, 3], [2, 15, 1, 4], [28, 12, 1, 3], [29, 16, 1, 4], [8, 21, 1, 3], [23, 21, 1, 3], [15, 9, 1, 3]]) g.fillRect(x, y, ww, hh);
  }
  const e = o.eyes || 'stare', lk = R((o.look || 0) * 2);
  for (const cx of [L, Rr]) {
    if (e === 'black') { g.fillStyle = INK; g.fillRect(cx - 3, 15, 6, 4); g.fillStyle = '#3a3a34'; g.fillRect(cx - 2, 15, 1, 1); }
    else if (e === 'white') { g.fillStyle = BONE; g.fillRect(cx - 3, 15, 6, 4); g.fillStyle = BONE_DIM; g.fillRect(cx - 3, 18, 6, 1); }
    else if (e === 'roll') { g.fillStyle = BONE; g.fillRect(cx - 3, 15, 6, 4); g.fillStyle = INK; g.fillRect(cx - 1, 15, 2, 1); g.fillStyle = '#a04a3a'; g.fillRect(cx - 3, 18, 1, 1); g.fillRect(cx + 2, 17, 1, 1); }
    else if (e === 'wide') { g.fillStyle = BONE; g.fillRect(cx - 4, 14, 8, 6); g.fillStyle = INK; g.fillRect(cx - 1 + lk, 16, 1, 1); g.fillStyle = '#a04a3a'; g.fillRect(cx - 4, 19, 2, 1); g.fillRect(cx + 3, 14, 1, 2); }
    else {
      g.fillStyle = BONE; g.fillRect(cx - 3, 15, 6, 4);
      const s = e === 'tiny' ? 1 : 2;
      g.fillStyle = INK; g.fillRect(cx - 1 + lk, 16, s, s);
    }
  }
  if (o.tears) {
    g.fillStyle = OXBLOOD; g.fillRect(L - 1, 19, 1, 10); g.fillRect(Rr, 19, 1, 12); g.fillRect(L + 2, 19, 1, 5);
    g.fillStyle = OXDARK; g.fillRect(L - 1, 28, 1, 2); g.fillRect(Rr, 30, 1, 2);
  }
  g.fillStyle = 'rgba(40,24,20,0.5)'; g.fillRect(w / 2 - 1, 20, 2, 5);              // nose shadow
  const k = o.open || 0;
  const mw = 2 * R((6 + k * 10) / 2), mh = R(1 + k * 14), my = R(28 + k * 2);
  const x0 = w / 2 - mw / 2, y0 = my - R(mh / 2);
  g.fillStyle = INK; g.fillRect(x0, y0, mw, mh);
  if (mh > 3) { g.fillStyle = OXDARK; g.fillRect(x0 + 1, y0 + 1, mw - 2, mh - 2); g.fillStyle = INK; g.fillRect(x0 + 2, y0 + 2, mw - 4, Math.max(1, mh - 4)); }
  if (k > 0.4) {
    g.fillStyle = BONE_DIM;
    for (let x = x0 + 1; x < x0 + mw - 1; x += 2) { g.fillRect(x, y0, 1, 2); g.fillRect(x, y0 + mh - 2, 1, 2); }
    g.fillStyle = OXBLOOD; g.fillRect(w / 2 - 2, y0 + mh - 3, 4, 2);
  }
  if (o.blood) { g.fillStyle = RED; g.fillRect(x0, y0 + mh, 2, 4); g.fillRect(x0 + mw - 3, y0 + mh, 1, 6); g.fillStyle = OXDARK; g.fillRect(x0 + mw - 3, y0 + mh + 6, 1, 1); }
}

/** Face painter that only repaints when the quantised state changes. */
function facePainter(h, skinCss, ctx) {
  let key = '';
  return (o) => {
    const k = JSON.stringify(o);
    if (k === key) return;
    key = k;
    h.face.draw((g, w, hh) => deadFace(g, w, hh, skinCss, o, ctx.drawHumanFace));
  };
}

const texCache = new Map();
/** Pale, veined dead skin (16x32 pixel blocks). Cached and shared. */
function deadSkin(ctx, hex) {
  if (!texCache.has(hex)) {
    const rng = ctx.rng;
    const t = ctx.canvasTex(16, 32, (g, w, h) => {
      const sh = (k) => { const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => Math.max(21, Math.min(230, R(v * k)))); return `rgb(${c})`; };
      g.fillStyle = sh(1); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) { g.fillStyle = sh(rng() < 0.5 ? 0.86 : 1.08); g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), 2 + (rng() < 0.4 ? 1 : 0), 2); }
      for (let i = 0; i < 3; i++) {
        let x = Math.floor(rng() * w);
        for (let y = 0; y < h; y += 3) { g.fillStyle = '#625c66'; g.fillRect(x, y, 1, 3); x = Math.max(0, Math.min(w - 1, x + (rng() < 0.5 ? -1 : 1))); }
      }
      g.fillStyle = sh(0.72); g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h);
      g.fillStyle = sh(0.84); g.fillRect(2, 0, 1, h); g.fillRect(w - 3, 0, 1, h);
    });
    t.userData.shared = true;
    texCache.set(hex, t);
  }
  return ctx.mat({ map: texCache.get(hex) });
}

function stretchArm(arm, k) {
  arm.upper.scale.y = 0.3 * k; arm.upper.position.y = -0.15 * k;
  arm.elbow.position.y = -0.3 * k;
  arm.fore.scale.y = 0.27 * k; arm.fore.position.y = -0.135 * k;
  arm.hand.position.y = -0.30 * k;
}
function setNeck(h, L) {
  const nm = h.neck.children[0];
  nm.scale.y = L; nm.position.y = L / 2 - 0.01;
  h.head.position.y = L - 0.01;
}
function thinLimbs(h, k) {
  for (const a of [h.armL, h.armR]) { a.upper.scale.x = a.upper.scale.z = k; a.fore.scale.x = a.fore.scale.z = k; }
}
/** Spine knobs pushing through the clothes on the back of the torso (+ optional blood runs), one mesh. */
function spineDetail(ctx, h, { knobs = 7, blood = 0, z = -0.1, y0 = 0.16, y1 = 0.58, size = 0.03 } = {}) {
  const parts = [];
  for (let i = 0; i < knobs; i++) {
    const y = lerp(y0, y1, i / (knobs - 1));
    const b = new THREE.OctahedronGeometry(size * (0.8 + 0.4 * Math.sin(i * 1.7) ** 2), 0);
    b.scale(1.2, 0.8, 0.9); b.translate(0, y, z - 0.006);
    parts.push([b, i % 2 ? COL.BONE_D : COL.BONE]);
  }
  for (let i = 0; i < blood; i++) {
    const x = (ctx.rng() - 0.5) * 0.14, l = ctx.rng.range(0.12, 0.34);
    const s = new THREE.BoxGeometry(0.014 + ctx.rng() * 0.012, l, 0.006); s.translate(x, 0.62 - l / 2, z + 0.004 - Math.abs(x) * 0.25);
    parts.push([s, i % 2 ? COL.BLOOD : 0x5e1c16]);
  }
  const m = new THREE.Mesh(vmerge(parts), vcMat(ctx));
  h.torso.add(m);
  return m;
}

// ------------------------------------------------------------------
// 1. THE REVERSED — walks backwards, face twisted round over its back.
// ------------------------------------------------------------------
monster({
  id: 'backwards',
  name: 'The Reversed',
  difficulty: 1,
  doorAttack: 'blood',
  hint: 'It walked backwards. Its face was on the back of its head.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = PALE;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: rng.pick(['short', 'swoop', 'bob']), top: 'sweater', jacket: false, skirt: false, pantsStyle: 'jeans' }));
    h.body.rotation.y = PI; // body faces away…
    h.head.rotation.y = PI; // …but the face looks at you
    setNeck(h, 0.19);
    // the twist: raw rings of torn skin round the neck + loose flaps (one mesh)
    const tw = [];
    for (let i = 0; i < 4; i++) {
      const r = new THREE.TorusGeometry(0.056 - i * 0.002, 0.011, 4, 9); r.rotateX(PI / 2 + 0.18 * (i - 1.5)); r.rotateY(i * 0.7);
      r.translate(0, 0.02 + i * 0.045, 0.002); tw.push([r, i % 2 ? 0x5e1c16 : 0x7a2a20]);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2, f = new THREE.BoxGeometry(0.03, 0.06, 0.006);
      f.translate(0, -0.03, 0); f.rotateX(0.5); f.rotateY(a); f.translate(Math.sin(a) * 0.06, 0.12, Math.cos(a) * 0.06);
      tw.push([f, i % 2 ? PALE : 0x8a5a4a]);
    }
    h.neck.add(new THREE.Mesh(vmerge(tw), vcMat(ctx)));
    spineDetail(ctx, h, { knobs: 7, blood: 5 }); // the back you see is its back: spine poking through, blood from the neck
    const maw = makeMaw(ctx, h.head, { skin, w: 0.1, len: 0.032 });
    const glints = makeGlints(ctx, h.head, { color: 0xe0dcc0 });
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'stare' });

    const o = h.root, mv = makeMover(o), pose = makePoser();
    const x0 = o.position.x;
    let wp = 0, freezeT = 0, nextFreeze = rng.range(2.2, 3.4), tilt = 0, reach = 0, crackT = 0, door = null, slamCyc = 9, sqT = 1, jsT = 0, ratchetN = 0;
    return {
      object: o, h, speed: 0.85, waitTime: 3.4, gait: 'custom', ownsTransform: true,
      step() { audio.step(o.position, 0.35); },
      update(dt, s) {
        const P = s.phase;
        if (P === 'jumpscare') return this.scare(dt, s);
        noticePush(door, mv, o, dt);
        crackT -= dt;
        if (P === 'approach' || P === 'wait' || P === 'enter') {
          // backwards walk with dead stops mid-stride; it catches up afterwards, faster
          if (P === 'approach' && freezeT <= 0) {
            nextFreeze -= dt;
            if (nextFreeze < 0 && s.dist > 5) { freezeT = rng.range(1.0, 1.7); nextFreeze = rng.range(2.6, 4.2); }
          }
          if (freezeT > 0) { freezeT -= dt; mv.vz = 0; if (freezeT <= 0) { audio.crack(o.position); } }
          else mv.seek(x0, s.z, dt, 2.4, 5);
          mv.apply();
          const spd = mv.speed();
          if (spd > 0.05) wp += dt * spd * 5.6;
          if (P === 'approach') {
            if (freezeT > 0) { // frozen mid-step: only the head moves, ratcheting over to one side
              const k = 1 - freezeT / 1.4;
              const want = clamp01(k * 1.6) * 1.35;
              const q = Math.floor(want * 5) / 5;
              if (q > tilt + 0.01) { tilt = q; audio.bodyRatchet(o.position, 1, 0.05); }
              h.head.rotation.z = tilt;
              paint({ eyes: 'stare', look: 0 });
            } else {
              tilt = damp(tilt, 0, 18, dt); // snaps back upright
              ctx.walkCycle(h, -wp, clamp01(spd / 0.8), { stiff: true, armSwing: 0.2 }); // phase reversed: steps backwards
              h.head.rotation.z = tilt + Math.sin(s.t * 1.3) * 0.06;
              h.head.rotation.x = 0; h.head.rotation.y = PI;
              paint({ eyes: 'stare' });
            }
            pose.capture();
          } else {
            // waiting: leans back toward you, arms bend the wrong way and reach back, neck keeps twisting
            reach = Math.min(1, reach + dt * 0.55);
            const tq = twitch(s.t, 3, 1.3, 0.08);
            pose.rot(h.torso, -0.28 * reach, 0, 0);
            pose.rot(h.neck, 0.22 * reach, 0, 0);
            for (const [a, sg] of [[h.armL, 1], [h.armR, -1]]) {
              pose.rot(a.shoulder, 1.35 * reach, 0, sg * 0.45 * reach);
              pose.rot(a.elbow, 1.3 * reach, 0, 0);
              pose.add(a.elbow, Math.sin(s.t * 23 + sg) * 0.05 * reach);
            }
            for (const l of [h.legL, h.legR]) { pose.rot(l.hip, 0, 0, 0); pose.rot(l.knee, 0, 0, 0); pose.rot(l.foot, 0, 0, 0); }
            // the head keeps turning past where a neck can go, a notch at a time, then whips back
            const cyc = (s.phaseT % 3.2) / 3.2;
            const turn = cyc < 0.8 ? Math.floor(cyc / 0.8 * 6) / 6 * 0.9 : (1 - (cyc - 0.8) / 0.2) * 0.9;
            const n = Math.floor(cyc / 0.8 * 6);
            if (cyc < 0.8 && n !== ratchetN) { ratchetN = n; audio.bodyRatchet(o.position, 1, 0.05); }
            pose.rot(h.head, 0, PI + turn, Math.sin(s.t * 0.9) * 0.15 * reach);
            pose.add(h.head, tq * 0.2, 0, tq * 0.3);
            pose.add(h.torso, Math.sin(s.t * 6.5) * 0.012 * reach); // shallow, fast breathing
            pose.apply(dt, 6);
            const open = R(clamp01(s.phaseT / 3) * 4) / 4 * 0.6;
            paint({ eyes: s.phaseT > 2 ? 'wide' : 'stare', open, tears: reach > 0.6, veins: reach > 0.8 });
          }
        } else if (P === 'rejected') {
          if (!door) { door = doorState(o.position.x < 0 ? -1 : 1); door.side = x0 >= 0 ? 1 : -1; slamCyc = 9; audio.growl(o.position, 1.2); }
          doorRush(door, mv, dt, { vmax: 6.5, acc: 9, x: winFaceX(-1.8) });
          mv.apply();
          const spd = mv.speed();
          if (!door.docked) {
            // sprints at the door BACKWARDS, arms flailing, head locked on you
            wp += dt * Math.max(spd, 1) * 4.2;
            ctx.walkCycle(h, -wp, 1.25, { armSwing: 0.9, bob: 0.06 });
            h.torso.rotation.x = -0.18; h.head.rotation.set(0, PI, Math.sin(s.t * 14) * 0.12);
            pose.capture();
            paint({ eyes: 'wide', open: 0.5, tears: true, veins: true });
          } else {
            // signature: slams its BACK into the doors, head whipping back into the glass, palms slapping
            // the window either side of its face; between hits it leans away to wind up
            slamCyc += dt;
            if (slamCyc > 1.4) slamCyc -= 1.4; // keeps its rhythm even without the engine's slam events
            const c = slamCyc;
            const lean = -0.42 + 0.34 * smooth((c - 0.2) / 0.7) - 0.34 * smooth((c - 1.08) / 0.28);
            pose.rot(h.torso, lean, 0, Math.sin(s.t * 1.7) * 0.06);
            pose.rot(h.neck, 0.35, 0, 0);
            pose.rot(h.head, -0.1, PI + Math.sin(s.t * 2.3) * 0.25, Math.sin(s.t * 1.1) * 0.35);
            for (const [a, sg] of [[h.armL, 1], [h.armR, -1]]) {
              const slap = smooth((c - 1.0) / 0.3) - smooth((c - 0.1) / 0.5);
              pose.rot(a.shoulder, 2.2 + 0.2 * slap, 0, sg * 1.45);
              pose.rot(a.elbow, 1.5 - 0.5 * slap, 0, 0);
            }
            for (const l of [h.legL, h.legR]) { pose.rot(l.hip, 0.6, 0, 0); pose.rot(l.knee, 1.1, 0, 0); pose.rot(l.foot, -0.45, 0, 0); }
            pose.posY(h.hips, 0.74);
            if (c < 0.12) pose.add(h.head, 0.35 * (1 - c / 0.12), 0, 0.25); // whiplash on impact
            pose.apply(dt, c < 0.15 || c > 1.05 ? 22 : 7);
            sqT -= dt;
            if (sqT < 0 && c > 0.3 && c < 0.9) { sqT = 1.1; audio.bodySqueak(o.position, 0.45); }
            paint({ eyes: c < 0.4 ? 'roll' : 'wide', open: c < 0.4 ? 1 : 0.75, tears: true, veins: true, blood: true });
            maw.open(c < 0.4 ? 0.35 : 0.15);
          }
        } else {
          mv.apply();
        }
      },
      scare(dt, s) {
        // 0-0.35s: dead still, too close, face pin-pricked. Then the head spins a full turn in clicks,
        // the jaw unhinges and the wrong-way arms come at you.
        jsT += dt;
        const t = jsT;
        glints.visible = t < 0.35 || t > 0.75;
        h.body.rotation.y = PI;
        h.torso.rotation.set(-0.15, 0, 0); h.neck.rotation.set(0.1, 0, 0);
        const spin = t < 0.35 ? 0 : t < 0.75 ? Math.floor((t - 0.35) / 0.4 * 8) / 8 : 1;
        h.head.rotation.set(0, PI + spin * PI * 2, t > 0.75 ? Math.sin(t * 40) * 0.12 : 0);
        const go = smooth((t - 0.72) / 0.18);
        for (const [a, sg] of [[h.armL, 1], [h.armR, -1]]) {
          a.shoulder.rotation.set(lerp(0.3, 1.55, go) + Math.sin(t * 50 + sg) * 0.05 * go, 0, sg * lerp(0.2, 0.35, go));
          a.elbow.rotation.set(lerp(0.2, 0.9, go), 0, 0);
        }
        maw.open(go * (0.95 + Math.sin(t * 30) * 0.05));
        paint({ eyes: t > 0.75 ? 'roll' : 'tiny', open: go, tears: true, veins: t > 0.75, blood: go > 0.5 });
      },
      onPhase(p) {
        if (p === 'wait') audio.whisper(o.position, 2.4);
        if (p === 'slam') { slamCyc = 0; audio.bodyThud(o.position); audio.later(() => audio.bodySlap(o.position, 1), 40); }
        if (p === 'jumpscare') { jsT = 0; audio.later(() => audio.bodyRatchet(null, 8, 0.05), 350); audio.later(() => audio.bodyScream(null, 0.9), 720); }
      },
    };
  },
});

// ------------------------------------------------------------------
// 2. THE TALL MAN — too smooth, too tall; neck and arms keep growing. At the door its neck folds over
//    and it looks in at you upside down.
// ------------------------------------------------------------------
monster({
  id: 'tall-man',
  name: 'The Tall Man',
  difficulty: 2,
  doorAttack: 'scratch',
  hint: 'Its neck was too long. It had to bend to look at you.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xb0a48e;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: 'short', hair: 0x1e1c17, top: 'dress-shirt', shirt: 0xd0ccc2, tie: 0x2a2624, jacket: 0x1f2124, jacketStyle: 'plain', pants: 0x1f2124, pantsStyle: 'slacks', shoes: 0x1e1c18, skirt: false, female: false, height: 1.1, width: 0.86 }));
    thinLimbs(h, 0.85);
    const fingers = [makeLongFingers(ctx, h.armL.hand, skin, { len: 0.12 }), makeLongFingers(ctx, h.armR.hand, skin, { len: 0.12 })];
    // a narrow-brimmed hat: the silhouette you remember (one mesh)
    const hatParts = [];
    const brim = new THREE.CylinderGeometry(0.15, 0.155, 0.012, 10); hatParts.push([brim, 0x1c1d1f]);
    const crown = new THREE.CylinderGeometry(0.088, 0.104, 0.11, 8); crown.translate(0, 0.06, 0); hatParts.push([crown, 0x232426]);
    const band = new THREE.CylinderGeometry(0.106, 0.106, 0.022, 8); band.translate(0, 0.018, 0); hatParts.push([band, 0x3a1612]);
    const hat = new THREE.Mesh(vmerge(hatParts), vcMat(ctx));
    hat.position.set(0, 0.245, -0.004); hat.rotation.x = -0.06; h.head.add(hat);
    const maw = makeMaw(ctx, h.head, { skin, w: 0.095, len: 0.04, double: true, max: 1.4 });
    const glints = makeGlints(ctx, h.head, { color: 0xd8d4a8, size: 0.009 });
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'tiny', gaunt: true });

    const o = h.root, mv = makeMover(o), pose = makePoser();
    const x0 = o.position.x;
    let neckL = 0.1, armK = 1.25, crackT = 0, wp = 0, door = null, hatFall = null, jsT = 0, ratchet = 0;
    stretchArm(h.armL, armK); stretchArm(h.armR, armK);
    const lookYaw = (s) => Math.atan2(s.player.x - o.position.x, s.player.z - o.position.z) - o.rotation.y;
    return {
      object: o, h, speed: 0.8, waitTime: 3.8, gait: 'custom', ownsTransform: true,
      step() { audio.step(o.position, 0.2); },
      update(dt, s) {
        const P = s.phase;
        if (P === 'jumpscare') return this.scare(dt, s);
        noticePush(door, mv, o, dt);
        crackT -= dt;
        // grows as it gets close (in cracking notches)
        const grow = P === 'approach' ? clamp01((8 - s.dist) / 6) : 1;
        const want = 0.1 + grow * 0.38 + (P === 'rejected' ? 0.1 : 0);
        const prev = neckL;
        neckL = damp(neckL, want, P === 'rejected' ? 3 : 1.4, dt);
        setNeck(h, neckL);
        armK = 1.25 + grow * 0.4 + (P === 'rejected' ? 0.15 : 0);
        stretchArm(h.armL, armK); stretchArm(h.armR, armK);
        if (neckL - prev > 0.0015 && crackT < 0) { audio.crack(o.position); crackT = 0.8; }
        if (hatFall) { // the hat drops off when it goes for the door
          hatFall.v -= 9.8 * dt; hat.position.y = Math.max(0.03, hat.position.y + hatFall.v * dt);
          if (hat.position.y > 0.031) hat.position.z -= 0.9 * dt; // knocked off backwards, away from the doors
          hat.rotation.x += hatFall.r * dt * (hat.position.y > 0.031 ? 1 : 0); hat.rotation.z += hatFall.r * 0.5 * dt * (hat.position.y > 0.031 ? 1 : 0);
        }
        if (P === 'approach' || P === 'enter') {
          mv.follow(s.z, dt); mv.x = x0; mv.apply();
          if (s.moving) wp = s.walkPhase;
          // glides: no bob, arms dead at its sides, the head stays level and keeps turning to find you
          ctx.walkCycle(h, wp, s.moving ? 0.8 : 0, { stiff: true, armSwing: 0.04, bob: 0 });
          h.hips.position.y = 0.95; h.torso.rotation.y = 0; h.hips.rotation.y = 0;
          h.head.rotation.set(0, Math.max(-0.5, Math.min(0.5, lookYaw(s))) * 0.9, Math.sin(s.t * 0.9) * 0.08);
          for (const f of fingers) f.rotation.x = Math.sin(s.t * 2.1 + f.id) * 0.15;
          paint({ eyes: 'tiny', gaunt: true });
          pose.capture();
        } else if (P === 'wait') {
          mv.follow(s.z, dt); mv.x = x0; mv.apply();
          // ducks under the frame to peer in; the head tilts over a notch at a time; fingers drum
          const b = smooth(s.phaseT / 1.6);
          const tilt = Math.min(1.2, Math.floor(Math.max(0, s.phaseT - 1.2) * 2.5) * 0.2);
          if (tilt > ratchet) { ratchet = tilt; audio.bodyRatchet(o.position, 2, 0.06); }
          pose.rot(h.torso, 0.38 * b, 0, 0).rot(h.neck, 0.55 * b, 0, 0).rot(h.head, -0.7 * b, 0, 0.25 * b + tilt);
          for (const l of [h.legL, h.legR]) { pose.rot(l.hip, -0.2 * b, 0, 0).rot(l.knee, 0.35 * b, 0, 0).rot(l.foot, -0.1 * b, 0, 0); }
          pose.posY(h.hips, 0.95 - 0.08 * b);
          pose.rot(h.armL.shoulder, 0.05, 0, -0.08).rot(h.armR.shoulder, 0.05, 0, 0.08);
          pose.rot(h.armL.elbow, 0, 0, 0).rot(h.armR.elbow, 0, 0, 0);
          pose.add(h.torso, Math.sin(s.t * 1.1) * 0.015);
          pose.apply(dt, 5);
          fingers[0].rotation.x = -0.2 + (Math.sin(s.t * 11) > 0.6 ? -0.35 : 0);
          fingers[1].rotation.x = -0.2 + (Math.sin(s.t * 11 + 1.3) > 0.6 ? -0.35 : 0);
          const open = R(clamp01((s.phaseT - 1.8) / 2) * 3) / 3 * 0.5;
          paint({ eyes: s.phaseT > 2.6 ? 'stare' : 'tiny', gaunt: true, open, look: 0 });
        } else if (P === 'rejected') {
          if (!door) {
            door = doorState(x0 >= 0 ? 1 : -1);
            audio.growl(o.position, 1.6);
            hat.updateWorldMatrix(true, false); o.attach(hat); hatFall = { v: 0.6, r: rng.range(2, 4) * (rng.chance(0.5) ? 1 : -1) };
          }
          doorRush(door, mv, dt, { vmax: 4.8, acc: 7 });
          mv.apply();
          if (!door.docked) {
            // huge lurching strides, arms swinging dead, head bobbing on the long neck
            wp += dt * Math.max(mv.speed(), 1) * 3.4;
            const lk = smooth(s.phaseT / 0.7); // ease into the run: its long arms and neck must not poke through the closing doors
            ctx.walkCycle(h, wp, 1.3 * lk, { armSwing: 0.3, bob: 0.07 });
            h.torso.rotation.x = 0.25 * lk; h.neck.rotation.x = 0.3 * lk; h.head.rotation.set(-0.4 * lk, 0, Math.sin(wp) * 0.25 * lk);
            paint({ eyes: 'stare', gaunt: true, open: 0.3 });
            pose.capture();
          } else {
            // signature: hands flat high on the glass raking down, then the neck folds over the top and its
            // face comes down into the window UPSIDE DOWN, jaw dropping; it slides from window to window
            const t = door.t;
            if (t > 2.6 && Math.floor((t - 2.6) / 2.6) % 2 === 0 && !door.swapped) { door.swapped = true; door.side *= -1; audio.bodySqueak(o.position, 0.7); }
            if (t > 2.6 && Math.floor((t - 2.6) / 2.6) % 2 === 1) door.swapped = false;
            const fold = smooth((t - 0.9) / 1.0);
            const rake = Math.sin(t * 3.2);
            const a = lerp(0, 1.8, fold);
            pose.rot(h.torso, lerp(-0.05, 0.1, fold), 0, 0);
            pose.rot(h.neck, a, 0, 0);
            pose.rot(h.head, -a + lerp(0, 0.15, fold), Math.sin(t * 0.7) * 0.2 * fold, fold * PI + Math.sin(t * 1.3) * 0.15 * fold);
            for (const [arm, sg] of [[h.armL, -1], [h.armR, 1]]) {
              pose.rot(arm.shoulder, -2.45 + rake * 0.22 * sg + fold * 0.5, 0, sg * (0.42 + fold * 0.25));
              pose.rot(arm.elbow, -0.35 - fold * 0.4, 0, 0);
            }
            for (const l of [h.legL, h.legR]) { pose.rot(l.hip, 0, 0, 0).rot(l.knee, 0.05, 0, 0).rot(l.foot, 0, 0, 0); }
            pose.posY(h.hips, 0.95);
            pose.apply(dt, t < 1.2 ? 2.5 : 6); // arms come up slowly: a 1 m arm swinging up fast would punch through
            for (const f of fingers) f.rotation.x = -0.6 + Math.sin(t * 9 + f.id) * 0.25;
            maw.open(fold * (0.55 + 0.25 * Math.sin(t * 1.7)), Math.sin(t * 25) * 0.04 * fold);
            glints.visible = fold > 0.6;
            paint({ eyes: fold > 0.5 ? 'wide' : 'stare', gaunt: true, open: fold * 0.6, veins: fold > 0.3 });
            if (fold > 0.5 && crackT < 0) { audio.crack(o.position); crackT = 1.6; }
          }
        } else {
          mv.apply();
        }
      },
      scare(dt, s) {
        // (the engine moves the root) its face, tilted right over on the long neck, hangs in front of you;
        // a beat; then the jaw drops to its chest and the long hands open out either side of your head
        jsT += dt;
        const t = jsT;
        hat.visible = false;
        setNeck(h, 0.5);
        h.torso.rotation.set(0, 0, 0); h.hips.position.y = 0.95;
        h.neck.rotation.set(-0.05, 0, -0.12);
        h.head.rotation.set(-0.1, 0, 0.95 + (t > 0.4 ? Math.sin(t * 37) * 0.1 : 0));
        const go = smooth((t - 0.38) / 0.16);
        maw.open(go * 1.1, Math.sin(t * 31) * 0.05 * go);
        glints.visible = true;
        for (const [arm, sg] of [[h.armL, -1], [h.armR, 1]]) {
          arm.shoulder.rotation.set(lerp(-0.3, -1.25, go), 0, sg * lerp(0.2, 1.25, go));
          arm.elbow.rotation.set(lerp(0, -0.9, go), 0, 0);
        }
        for (const f of fingers) f.rotation.x = -0.4 - go * 0.8 + Math.sin(t * 40) * 0.2 * go;
        paint({ eyes: t > 0.38 ? 'black' : 'wide', gaunt: true, open: 0.3 + go * 0.7, veins: true });
      },
      onPhase(p) {
        if (p === 'wait') audio.breath(o.position);
        if (p === 'slam') audio.later(() => audio.bodySqueak(o.position, 0.5), 80);
        if (p === 'jumpscare') { jsT = 0; audio.later(() => audio.bodyScream(null, 0.75), 380); }
      },
    };
  },
});

// ------------------------------------------------------------------
// 3. THE CRAWLER — on all fours in fast scuttling bursts, head upside down, hair hanging to the floor.
//    Rises at the door with cracking joints; rejected, it drops, scuttles and climbs the doors.
// ------------------------------------------------------------------
monster({
  id: 'crawler',
  name: 'The Crawler',
  difficulty: 1,
  doorAttack: 'scratch',
  hint: 'People do not crawl. Its head was upside down.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0x9e9a86;
    const h = ctx.makeHumanoid(ctx.outfit(rng, {
      skin, hair: 0x1e1c17, hairStyle: 'bald', top: 'sweater', shirt: 0x6f6a62, jacket: false, skirt: 0x2a2624, female: true, height: 0.96, width: 0.92,
    }));
    thinLimbs(h, 0.72);
    const flip = new THREE.Group(); flip.position.y = 0.12;
    for (const c of h.head.children.slice()) { c.position.y -= 0.12; flip.add(c); }
    h.head.add(flip); flip.rotation.z = PI; // upside down, always
    // matted black hair: scalp cap + long strands merged into one mesh that always hangs to the floor
    const hm = ctx.mat({ map: hairTex(ctx), side: THREE.DoubleSide });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 7, 4, 0, PI * 2, 0, PI * 0.55), hm);
    cap.scale.set(0.108, 0.134, 0.12); cap.rotation.x = -0.55; cap.position.set(0, 0.005, -0.005);
    flip.add(cap);
    const hairPivot = new THREE.Group(); hairPivot.position.set(0, 0.11, -0.02); flip.add(hairPivot);
    const strands = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI * 2;
      const st = STRAND.clone();
      const len = rng.range(0.4, 0.68);
      st.scale(rng.range(0.018, 0.032), len, 0.012);
      st.rotateX(Math.sin(a) * 0.12); st.rotateY(-a); st.rotateZ(Math.cos(a) * 0.12);
      st.translate(Math.cos(a) * 0.085, 0, Math.sin(a) * 0.085);
      strands.push(st);
    }
    hairPivot.add(new THREE.Mesh(mergeUV(strands), hm));
    spineDetail(ctx, h, { knobs: 8, blood: 0, size: 0.034 });
    const fingers = [makeLongFingers(ctx, h.armL.hand, skin, { len: 0.11 }), makeLongFingers(ctx, h.armR.hand, skin, { len: 0.11 })];
    const maw = makeMaw(ctx, flip, { skin, y: -0.062, w: 0.1, len: 0.034 });
    const glints = makeGlints(ctx, flip, { y: 0.023, color: 0xe8e4c8 });
    const _q = new THREE.Quaternion();
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'white' });

    const o = h.root, mv = makeMover(o), pose = makePoser();
    const x0 = o.position.x;
    let frozen = false, burstT = 0.3, rise = 0, crackT = 0, cp = 0, door = null, jsT = 0, climb = 0, rollT = 0, y = 0;
    const pose4 = (r, c, t) => {
      // r: 0 crawling .. 1 standing; c: 0..1 climbing the doors (arms up on the glass, legs scrabbling)
      const ps = Math.sin(cp), pc = Math.cos(cp);
      const sc = Math.sin(t * 13);
      pose.posY(h.hips, lerp(lerp(0.5, 0.95, r), 0.98, c));
      pose.rot(h.torso, lerp(lerp(PI / 2 - 0.12, 0.05, r), 0.16, c), 0, lerp(ps * 0.08 * (1 - r), 0, c));
      pose.rot(h.neck, lerp(lerp(-1.3, 0, r), 0.2, c), 0, 0);
      pose.rot(h.head, lerp(lerp(0, -0.2, r), -0.45, c), 0, 0);
      pose.rot(h.legL.hip, lerp(lerp(0.15 + ps * 0.35, 0, r), -0.7 * Math.max(0, sc), c), 0, 0);
      pose.rot(h.legR.hip, lerp(lerp(0.15 - ps * 0.35, 0, r), -0.7 * Math.max(0, -sc), c), 0, 0);
      pose.rot(h.legL.knee, lerp(lerp(PI / 2 + Math.max(0, pc) * 0.2, 0, r), 1.3 * Math.max(0, sc), c), 0, 0);
      pose.rot(h.legR.knee, lerp(lerp(PI / 2 + Math.max(0, -pc) * 0.2, 0, r), 1.3 * Math.max(0, -sc), c), 0, 0);
      pose.rot(h.legL.foot, lerp(0.6, 0, r), 0, 0).rot(h.legR.foot, lerp(0.6, 0, r), 0, 0);
      const sa = Math.sin(t * 9);
      pose.rot(h.armL.shoulder, lerp(lerp(-PI / 2 + 0.25 - ps * 0.4, -0.2, r), -2.7 + sa * 0.25, c), 0, lerp(lerp(-0.4, -0.15, r), -0.3, c));
      pose.rot(h.armR.shoulder, lerp(lerp(-PI / 2 + 0.25 + ps * 0.4, -0.2, r), -2.7 - sa * 0.25, c), 0, lerp(lerp(0.4, 0.15, r), 0.3, c));
      pose.rot(h.armL.elbow, lerp(lerp(Math.max(0, pc) * 0.6, 0.65, r), -0.5, c), 0, 0); // standing: elbows bend backwards
      pose.rot(h.armR.elbow, lerp(lerp(Math.max(0, -pc) * 0.6, 0.65, r), -0.5, c), 0, 0);
    };
    const hangHair = (t) => {
      flip.updateWorldMatrix(true, false);
      flip.getWorldQuaternion(_q); hairPivot.quaternion.copy(_q.invert());
      hairPivot.rotation.z += Math.sin(t * 3) * 0.05;
    };
    return {
      object: o, h, speed: 1.3, waitTime: 4.2, gait: 'custom', ownsTransform: true,
      step() { if (rng.chance(0.3)) audio.crack(o.position); else audio.step(o.position, 0.12); },
      update(dt, s) {
        const P = s.phase;
        if (P === 'jumpscare') return this.scare(dt, s);
        noticePush(door, mv, o, dt);
        crackT -= dt;
        let rate = 14;
        if (P === 'approach') {
          // bursts: dead still, then a fast skitter that catches up (never a jump in position)
          burstT -= dt;
          if (burstT < 0) {
            if (frozen) { frozen = false; burstT = rng.range(0.35, 0.8); audio.bodyScuttle(o.position, 8); }
            else if (s.dist > 4.5) { frozen = true; burstT = rng.range(0.45, 1.2); }
            else burstT = 0.4;
          }
          if (frozen) { mv.vz = damp(mv.vz, 0, 30, dt); mv.z += mv.vz * dt; }
          else mv.seek(x0, s.z, dt, 4.2, 22);
          cp += dt * mv.speed() * 7.5;
          pose4(0, 0, s.t);
          rollT = frozen ? damp(rollT, 0.55 * Math.sign(Math.sin(s.t * 0.37) + 0.01), 3, dt) : damp(rollT, 0, 10, dt);
          pose.add(h.head, 0, 0, rollT);
          rate = 30;
          paint({ eyes: 'white' });
        } else if (P === 'wait' || P === 'enter') {
          mv.seek(x0, s.z, dt, 4.2, 22);
          // rises in jerks (quantised), every joint cracking; hair swinging over its face
          rise = Math.min(1, rise + dt * 0.45);
          if (crackT < 0 && rise < 1) { audio.crack(o.position); crackT = rng.range(0.25, 0.6); }
          const r = Math.floor(rise * 6) / 6;
          pose4(r, 0, s.t);
          const tw = (Math.sin(s.t * 31) > 0.7 ? 0.15 : 0) * (1 - r * 0.5);
          pose.add(h.head, 0, tw, r > 0.9 ? Math.sin(s.t * 0.8) * 0.4 : 0);
          pose.add(h.torso, Math.sin(s.t * 7) * 0.02 * r);
          rate = 40; // snaps from notch to notch
          paint({ eyes: s.phaseT > 3 ? 'roll' : 'white', open: r > 0.8 ? 0.4 : 0 });
        } else if (P === 'rejected') {
          if (!door) { door = doorState(x0 >= 0 ? 1 : -1); audio.growl(o.position, 1.0); audio.later(() => audio.bodyScuttle(o.position, 14), 200); }
          doorRush(door, mv, dt, { vmax: 6, acc: 16 });
          if (!door.docked) {
            // drops back onto all fours and scuttles at the doors
            rise = Math.max(0, rise - dt * 4);
            cp += dt * Math.max(mv.speed(), 1.5) * 8;
            pose4(Math.floor(rise * 4) / 4, 0, s.t);
            rate = 30;
            paint({ eyes: 'white', open: 0.6 });
          } else {
            // signature: climbs the doors — hangs off the window with both hands, upside-down face mashed
            // into the glass, head thrashing, legs scrabbling for a hold; crawls over to the other window
            climb = Math.min(1, climb + dt * 2.5);
            if (door.t > 3 && !door.swapped) { door.swapped = true; door.side *= -1; audio.bodyScuttle(o.position, 10); }
            pose4(1, climb, s.t);
            const thrash = Math.sin(s.t * 21) * 0.25 + Math.sin(s.t * 13.7) * 0.15;
            pose.add(h.head, 0, thrash * climb, thrash * 0.6 * climb);
            rate = 18;
            paint({ eyes: Math.sin(s.t * 3) > 0 ? 'white' : 'roll', open: 1, blood: true });
            maw.open(0.4 + 0.3 * Math.abs(Math.sin(s.t * 6)));
            glints.visible = true;
            if (crackT < 0) { audio.bodyChatter(o.position, 0.6); crackT = 1.3; }
          }
        }
        y = damp(y, climb * (0.08 + 0.05 * Math.sin(s.t * 9)), 8, dt);
        o.position.y = y;
        mv.apply();
        pose.apply(dt, rate);
        for (const f of fingers) f.rotation.x = -0.3 + Math.sin(s.t * 17 + f.id) * 0.3 * (climb + 0.2);
        hangHair(s.t); // strands hang world-down whatever the head is doing
      },
      scare(dt, s) {
        // (the engine moves the root) hunched, head cocked, still; then it uncoils: arms up round your
        // head, jaw open upside down, the head thrashing
        jsT += dt;
        const t = jsT;
        const go = smooth((t - 0.32) / 0.12);
        h.hips.position.y = 0.95; h.torso.rotation.set(lerp(0.5, 0.05, go), 0, 0); h.neck.rotation.set(lerp(-0.6, 0, go), 0, 0);
        h.head.rotation.set(-0.3 * (1 - go), go > 0 ? Math.sin(t * 43) * 0.18 : 0, (1 - go) * 0.5 + (go > 0 ? Math.sin(t * 29) * 0.2 : 0));
        for (const [a, sg] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(lerp(-0.3, -1.9, go), 0, sg * lerp(0.2, 0.7, go)); a.elbow.rotation.set(lerp(0.6, -0.3, go), 0, 0); }
        for (const f of fingers) f.rotation.x = -0.3 - go * 0.6 + Math.sin(t * 40) * 0.25 * go;
        maw.open(go * 1.05);
        glints.visible = true;
        paint({ eyes: go > 0.5 ? 'black' : 'white', open: go, blood: go > 0.5 });
        hangHair(t);
      },
      onPhase(p) {
        if (p === 'wait') audio.giggle(o.position);
        if (p === 'slam') audio.bodySlap(o.position, 0.6);
        if (p === 'jumpscare') { jsT = 0; audio.later(() => audio.bodyScream(null, 1.15), 320); }
      },
    };
  },
});

let _hairTex = null;
function hairTex(ctx) {
  if (!_hairTex) {
    _hairTex = ctx.canvasTex(8, 32, (g, w, h) => {
      g.fillStyle = '#1e1c17'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#353127'; g.fillRect(2, 0, 1, h - 6); g.fillRect(5, 3, 1, h - 10);
      g.fillStyle = INK; g.fillRect(0, h - 6, w, 6);
    });
    _hairTex.userData.shared = true;
  }
  return _hairTex;
}
/** Merge geometries keeping position/normal/uv (non-indexed); frees the inputs. */
function mergeUV(list) {
  const Pp = [], N = [], U = [];
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    Pp.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array);
    if (g !== g0) g.dispose();
    g0.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return out;
}

// ------------------------------------------------------------------
// 4. THE SPIDER — two more pairs of arms folded down its spine. Looks like a person until the door shuts.
// ------------------------------------------------------------------
/** One extra arm as two vertex-coloured meshes: upper, and forearm + hand + clawed fingers. */
function spiderArm(ctx, len, skinHex, sleeveHex) {
  const rng = ctx.rng;
  const up = [];
  up.push([new THREE.OctahedronGeometry(0.032, 0), skinHex]);
  const u = new THREE.CylinderGeometry(0.028, 0.02, len, 5); u.translate(0, -len / 2, 0); up.push([u, sleeveHex ?? skinHex]);
  const lo = [];
  lo.push([new THREE.OctahedronGeometry(0.024, 0), 0x8a8470]);
  const f = new THREE.CylinderGeometry(0.02, 0.013, len, 5); f.translate(0, -len / 2, 0); lo.push([f, skinHex]);
  const palm = new THREE.BoxGeometry(0.05, 0.06, 0.018); palm.translate(0, -len - 0.03, 0); lo.push([palm, skinHex]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.014, l = 0.1 * (i === 0 || i === 3 ? 0.8 : 1) * (0.9 + rng() * 0.2);
    const a = new THREE.CylinderGeometry(0.0055, 0.004, l, 4); a.translate(x, -len - 0.06 - l / 2, 0);
    const pa = a.attributes.position; // tips curl forward
    for (let k = 0; k < pa.count; k++) { const yy = pa.getY(k) + len + 0.06; if (yy < -l * 0.4) pa.setZ(k, pa.getZ(k) + (-l * 0.4 - yy) * 0.7); }
    lo.push([a, skinHex]);
    const c = new THREE.ConeGeometry(0.0045, 0.028, 4); c.rotateX(PI - 0.6); c.translate(x, -len - 0.06 - l - 0.006, l * 0.42); lo.push([c, 0x2a221a]);
  }
  const thumb = new THREE.CylinderGeometry(0.006, 0.004, 0.06, 4); thumb.rotateZ(0.6); thumb.translate(0.03, -len - 0.05, 0.01); lo.push([thumb, skinHex]);
  return { upGeo: vmerge(up), loGeo: vmerge(lo) };
}

monster({
  id: 'spider-arms',
  name: 'The Spider',
  difficulty: 2,
  doorAttack: 'scratch',
  hint: 'It kept its hands behind its back. It had too many of them.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xa89a84;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: rng.pick(['bob', 'short', 'swoop']), jacket: 0x3c3c3a, jacketStyle: 'work', skirt: false, width: 1.06 }));
    const vm = vcMat(ctx);
    const extra = [];
    for (const [y, pair] of [[0.5, 0], [0.32, 1]]) {
      for (const side of [-1, 1]) {
        const sh = new THREE.Group(); sh.position.set(side * 0.06, y, -0.115); h.torso.add(sh);
        const len = 0.42 + pair * 0.05;
        const { upGeo, loGeo } = spiderArm(ctx, len, pair ? PALE : 0x9e9680, pair ? null : 0x3c3c3a);
        sh.add(new THREE.Mesh(upGeo, vm));
        const el = new THREE.Group(); el.position.y = -len; sh.add(el);
        const lower = new THREE.Mesh(loGeo, vm); lower.position.y = len; el.add(lower); // authored from the shoulder
        extra.push({ sh, el, side, pair, seed: rng.range(0, 10) });
      }
    }
    const maw = makeMaw(ctx, h.head, { skin, w: 0.1, len: 0.03 });
    const glints = makeGlints(ctx, h.head, { color: 0xe0dcbc });
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'stare' });

    const o = h.root, mv = makeMover(o), pose = makePoser();
    const x0 = o.position.x;
    let unfold = 0, wp = 0, door = null, jsT = 0, peekT = rng.range(1.4, 2.2), peek = 0, peekArm = rng.int(0, 3), slapN = 0;
    const foldPose = (a, k, t) => {
      // folded flat down the spine (k=0) -> splayed like legs over its shoulders (k=1)
      const tw = Math.sin(t * (14 + a.seed) + a.seed) * 0.12 * k;
      const upA = a.pair ? 1.7 : 2.6;
      pose.rot(a.sh, lerp(0.12, -0.6 - (a.pair ? 0.25 : 0), k), 0, a.side * lerp(0.04, upA, k) + tw);
      pose.rot(a.el, lerp(-0.25, -0.6, k), 0, -a.side * lerp(0, a.pair ? 1.5 : 2.2, k) + tw * 0.7);
    };
    return {
      object: o, h, glass: { limbs: extra.map((a) => ({ shoulder: a.sh, elbow: a.el, lower: a.el.children[0] })), extraRoots: extra.map((a) => a.sh) }, speed: 1.0, waitTime: 3.4, gait: 'custom', ownsTransform: true,
      update(dt, s) {
        const P = s.phase;
        if (P === 'jumpscare') return this.scare(dt, s);
        noticePush(door, mv, o, dt);
        let rate = 10;
        if (P === 'approach' || P === 'wait' || P === 'enter') {
          mv.follow(s.z, dt); mv.x = x0; mv.apply();
          if (s.moving) { wp = s.walkPhase; ctx.walkCycle(h, wp, 1, { armSwing: 0.04 }); } // its own arms never swing
          else ctx.idlePose(h, s.t, 0.2);
          h.armL.shoulder.rotation.x *= 0.2; h.armR.shoulder.rotation.x *= 0.2;
          // now and then something shifts under the jacket: the back hunches, fingers curl round a hip
          peekT -= dt;
          if (peekT < 0) { peekT = P === 'wait' ? rng.range(1.0, 1.6) : rng.range(3, 5); peek = 1; peekArm = rng.int(0, 3); if (P === 'wait') audio.crack(o.position); }
          peek = Math.max(0, peek - dt * (P === 'wait' ? 0.9 : 1.6));
          const pk = smooth(Math.min(1, peek * 3)) * (P === 'wait' ? 1 : 0.5);
          extra.forEach((a, i) => {
            foldPose(a, 0, s.t);
            if (i === peekArm && a.pair) { pose.rot(a.sh, 0.4 * pk, 0, a.side * 0.5 * pk); pose.rot(a.el, -0.25 - 1.3 * pk, 0.8 * a.side * pk, 0); }
          });
          h.torso.rotation.x += pk * 0.06;
          if (P === 'wait') {
            h.head.rotation.set(0.05, 0, Math.min(0.35, s.phaseT * 0.12) + twitch(s.t, 5, 1.2) * 0.12);
            paint({ eyes: s.phaseT > 2.4 ? 'wide' : 'stare', open: s.phaseT > 2.8 ? 0.15 : 0 });
          } else paint({ eyes: 'stare' });
          rate = 9;
        } else if (P === 'rejected') {
          if (!door) { door = doorState(x0 >= 0 ? 1 : -1); audio.crack(o.position); audio.later(() => audio.crack(o.position), 120); audio.growl(o.position, 1.1); }
          unfold = Math.min(1, unfold + dt * 4); // bursts out of the jacket
          doorRush(door, mv, dt, { vmax: 5.5, acc: 12, x: winFaceX(-1.75) });
          mv.apply();
          if (!door.docked) {
            wp += dt * Math.max(mv.speed(), 1) * 4.5;
            ctx.walkCycle(h, wp, 1.2, { armSwing: 0.1, bob: 0.05 });
            h.torso.rotation.x = 0.3;
            pose.capture();
            for (const a of extra) { foldPose(a, unfold, s.t); pose.add(a.sh, Math.sin(wp + a.seed) * 0.5 * unfold); }
            paint({ eyes: 'wide', open: 0.5 });
            rate = 25;
          } else {
            // signature: six hands on the doors at once, slapping the glass in a rolling rhythm round its
            // face, fingers drumming; then it shuffles over to the other window
            const t = door.t;
            if (t > 2.8 && !door.swapped) { door.swapped = true; door.side *= -1; }
            pose.rot(h.torso, 0.08, 0, Math.sin(t * 1.3) * 0.06).rot(h.neck, 0.1, 0, 0);
            pose.rot(h.head, -0.05, Math.sin(t * 0.9) * 0.2, 0.3 + Math.sin(t * 1.7) * 0.25);
            pose.rot(h.armL.shoulder, -2.2, 0, -0.35).rot(h.armR.shoulder, -2.2, 0, 0.35);
            pose.rot(h.armL.elbow, -0.4, 0, 0).rot(h.armR.elbow, -0.4, 0, 0);
            for (const l of [h.legL, h.legR]) pose.rot(l.hip, 0, 0, 0).rot(l.knee, 0.1, 0, 0).rot(l.foot, 0, 0, 0);
            pose.posY(h.hips, 0.93);
            extra.forEach((a, i) => {
              const hit = Math.max(0, Math.sin(t * 3.2 + i * 1.7)); // forward onto the glass, then back
              pose.rot(a.sh, (a.pair ? -1.15 : -1.55) - hit * 0.35, 0, a.side * (a.pair ? 0.55 : 1.05));
              pose.rot(a.el, -0.35 + hit * 0.25, 0, -a.side * (a.pair ? 0.2 : 0.6));
              const prev = a.hitPrev || 0; a.hitPrev = hit;
              if (prev < 0.95 && hit >= 0.95 && ++slapN % 2 === 0) audio.bodySlap(o.position, 0.7);
            });
            rate = 16;
            paint({ eyes: Math.sin(t * 2.5) > 0.3 ? 'black' : 'wide', open: 0.9, veins: true, tears: t > 1.5 });
            maw.open(0.3 + Math.sin(t * 2) * 0.1);
            glints.visible = true;
          }
        }
        pose.apply(dt, rate);
        if (P === 'rejected' && door && door.docked) for (const a of extra) a.el.rotation.x += Math.sin(s.t * 30 + a.seed) * 0.05; // drumming
      },
      scare(dt, s) {
        // (the engine moves the root) a beat with only its face in yours, then all six arms open round you
        jsT += dt;
        const t = jsT;
        const go = smooth((t - 0.3) / 0.18);
        h.torso.rotation.set(0.15, 0, 0); h.neck.rotation.set(0, 0, 0);
        h.head.rotation.set(0, 0, 0.25 + (go > 0 ? Math.sin(t * 40) * 0.1 : 0));
        for (const a of extra) {
          a.sh.rotation.set(lerp(-0.3, a.pair ? -1.5 : -2.0, go) + Math.sin(t * 25 + a.seed) * 0.1 * go, 0, a.side * lerp(0.3, a.pair ? 0.6 : 1.25, go));
          a.el.rotation.set(lerp(-0.4, -0.9, go), 0, -a.side * lerp(0, 0.9, go));
        }
        h.armL.shoulder.rotation.set(lerp(-0.2, -1.6, go), 0, -0.3); h.armR.shoulder.rotation.set(lerp(-0.2, -1.6, go), 0, 0.3);
        maw.open(go * 1.05, Math.sin(t * 28) * 0.05 * go);
        glints.visible = true;
        paint({ eyes: go > 0.5 ? 'black' : 'wide', open: go, veins: true, blood: go > 0.5 });
      },
      onPhase(p) {
        if (p === 'wait') audio.breath(o.position);
        if (p === 'slam') audio.bodyChatter(o.position, 0.4);
        if (p === 'jumpscare') { jsT = 0; audio.later(() => { audio.crack(null); audio.bodyScream(null, 1.05); }, 300); }
      },
    };
  },
});
