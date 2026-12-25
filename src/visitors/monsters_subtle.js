// Subtle impostors (difficulty 2-3): human from afar, one fair tell up close.
// The tell stays small while they walk up and wait. Close the door on one and the act drops: each runs, hops,
// glides or backs up to the glass on its own (no snapping: they own their transform and move there), then does
// its own thing at the door windows. The jumpscare is the full reveal (3D jaw, teeth, glinting eyes, claws).
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { monster } from './registry.js';
import { WIN, winFaceX } from '../elevator.js';
import './sfx_subtle.js';

const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (cur, want, k, dt) => cur + (want - cur) * Math.min(1, k * dt);
// unified palette (psx.js PAL family): no pure black / white
const INK = '#15160f', BONE = '#e6e2d0', SOCKET = '#3a2f26', OXBLOOD = '#5e1c16', OXDARK = '#3a120e', LIP = '#4a2a24';
const VEIN = '#3e2630', BRUISE = '#4a3a3a', SICK = '#b9a650';
const H_INK = 0x15160f, H_BONE = 0xd9d2b4, H_OX = 0x5e1c16, H_GUM = 0x7a2a22, H_NAIL = 0x3a3428;

const DOOR_Z = WIN.outerZ;   // outer face of the closed doors (main.js DOOR_FACE_Z)
const WIN_X = winFaceX(-1.45);     // a face behind the glass at x = ±WIN_X looks centred in that door's window
// mouth / eyes in head-group space (face canvas 32x40 mapped over the skull front, head shape scaled 1.1)
const MOUTH_Y = 0.064, MOUTH_Z = 0.087, EYE_Y = 0.141, EYE_X = 0.041, EYE_Z = 0.104;

// ---------------------------------------------------------------- paint helpers (32x40 logical face grid)
const px = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

/** Repaint a humanoid face: normal human face + overlay fn(g,w,h) in pixel blocks on the 32x40 grid. */
function paint(ctx, h, skinCss, o, overlay) {
  h.face.draw((g, w, hh) => {
    ctx.drawHumanFace(g, w, hh, { skinCss, ...o });
    if (overlay) overlay(g, w, hh);
  });
}
/** Mouth torn open (behind the 3D jaw): ink void, oxblood gum lines. k 0..1 = how far down it goes. */
function openMouth(g, k = 1, wide = 0) {
  const x0 = 11 - wide, mw = 10 + wide * 2, h = Math.round(4 + 9 * k);
  px(g, OXDARK, x0 - 1, 27, mw + 2, h + 1);
  px(g, INK, x0, 28, mw, h);
  px(g, OXBLOOD, x0 + 1, 28, mw - 2, 1);
}
/** Cheeks split from the mouth corners toward the ears. */
function tornCheeks(g, len = 6) {
  for (let i = 0; i < len; i++) {
    px(g, OXDARK, 10 - i, 28 - Math.floor(i * 0.6), 1, 2);
    px(g, OXDARK, 21 + i, 28 - Math.floor(i * 0.6), 1, 2);
    if (i % 2) { px(g, OXBLOOD, 10 - i, 30 - Math.floor(i * 0.6), 1, 1); px(g, OXBLOOD, 21 + i, 30 - Math.floor(i * 0.6), 1, 1); }
  }
}
/** Empty black holes where the eyes should be. k 0..1 grows them; ragged bruised rims. */
function voidEyes(g, k, veins = false) {
  const s = 3 + Math.round(k * 3);
  for (const cx of [10, 22]) {
    if (veins) {
      px(g, VEIN, cx - 6, 14, 2, 1); px(g, VEIN, cx + 4, 13, 2, 1); px(g, VEIN, cx - 5, 21, 1, 2);
      px(g, VEIN, cx + 4, 21, 1, 3); px(g, VEIN, cx - 1, 11, 1, 2); px(g, VEIN, cx + 5, 17, 2, 1);
    }
    px(g, BRUISE, cx - Math.ceil(s / 2) - 2, 16 - Math.floor(s / 2), s + 4, s + 3);
    px(g, SOCKET, cx - Math.ceil(s / 2) - 1, 16 - Math.floor(s / 2), s + 2, s + 2);
    px(g, INK, cx - Math.ceil(s / 2), 17 - Math.floor(s / 2), s, s);
    px(g, SOCKET, cx - Math.ceil(s / 2) + 1, 17 + Math.ceil(s / 2) - 1, 1, 1); // ragged lower lid
  }
}
/** Blood running from the eyes, len pixels. */
function bloodTears(g, len) {
  if (len <= 0) return;
  for (const [x, d] of [[9, 0], [11, 3], [21, 1], [23, 4]]) {
    const l = Math.max(0, len - d); if (!l) continue;
    px(g, OXBLOOD, x, 20, 1, l);
    px(g, OXDARK, x, 20 + l - 1, 1, 1);
    if (l > 6) px(g, OXBLOOD, x - 1, 20 + l - 2, 1, 2);
  }
}

// ---------------------------------------------------------------- 3D reveal parts
/** Non-indexed copy with a flat vertex colour (so one material + one draw call covers many colours). */
function tint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g !== geo) geo.dispose();
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
function merged(list) { const g = mergeGeometries(list); for (const p of list) p.dispose(); return g; }
function boxAt(w, h, d, x, y, z, hex) { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return tint(b, hex); }
/** Pyramid tooth / claw: n-sided cone pointing along dir (+1 up / -1 down). */
function spike(r, len, x, y, z, dir, hex, lean = 0) {
  const c = new THREE.ConeGeometry(r, len, 4);
  c.translate(0, len / 2, 0);              // base at the origin
  if (dir < 0) c.rotateX(Math.PI);
  if (lean) c.rotateX(lean);
  c.translate(x, y, z);
  return tint(c, hex);
}

/**
 * Unhinged jaw, attached to the head group: upper gum + teeth (fixed), a dark cavity that stretches, and a
 * lower jaw (gum, teeth, chin) that drops. set(k) 0..1 (0 = hidden). Three meshes, one material.
 */
function makeMaw(ctx, h, skinHex, { n = 8, len = 1, w = 0.074, drop = 0.15, seed = 1, fangs = false } = {}) {
  const m = ctx.mat({ vertexColors: true });
  const root = new THREE.Group();
  root.position.set(0, MOUTH_Y, MOUTH_Z); root.rotation.x = 0.2; // bottom of the mouth tucks under the chin
  const tooth = (i) => (0.009 + ((i * 7 + seed * 3) % 5) * 0.003 + (fangs && (i === 1 || i === n - 2) ? 0.012 : 0)) * len;
  const U = [boxAt(w + 0.012, 0.012, 0.016, 0, 0.004, -0.004, H_GUM)];
  for (let i = 0; i < n; i++) U.push(spike(0.0058, tooth(i), -w / 2 + (i + 0.5) * w / n, -0.001, 0.002, -1, H_BONE, -0.12));
  const upper = new THREE.Mesh(merged(U), m);
  const cavity = new THREE.Mesh(merged([boxAt(w, 1, 0.006, 0, -0.5, -0.006, H_INK), boxAt(w * 0.8, 1, 0.004, 0, -0.5, -0.0095, H_OX)]), m);
  const J = [boxAt(w + 0.012, 0.012, 0.016, 0, -0.004, -0.004, H_GUM), boxAt(w + 0.02, 0.034, 0.03, 0, -0.026, -0.012, skinHex)];
  for (let i = 0; i < n - 1; i++) J.push(spike(0.0055, tooth(i + 2) * 0.9, -w / 2 + (i + 1) * w / n, 0.001, 0.002, 1, H_BONE, 0.1));
  const jaw = new THREE.Mesh(merged(J), m);
  root.add(upper, cavity, jaw);
  h.head.add(root);
  root.visible = false;
  let last = -1;
  return {
    root, jaw,
    set(k, shake = 0) {
      k = clamp(k, 0, 1);
      if (k === last && !shake) return; last = k;
      root.visible = k > 0;
      const gap = 0.008 + k * drop;
      cavity.scale.y = gap;
      jaw.position.y = -gap; jaw.position.x = shake;
      jaw.rotation.x = k * 0.25;
    },
  };
}
/** Two pinpoints of light in the eyes (unlit: they catch the corridor light in the dark). */
function makeGlints(h, color, size = 0.011, spread = EYE_X, y = EYE_Y) {
  const a = new THREE.PlaneGeometry(size, size); a.translate(-spread, y, EYE_Z);
  const b = new THREE.PlaneGeometry(size, size); b.translate(spread, y, EYE_Z);
  const mesh = new THREE.Mesh(merged([a, b]), new THREE.MeshBasicMaterial({ color }));
  mesh.visible = false;
  h.head.add(mesh);
  return mesh;
}
/** Long dark nails grown out of the fingers (child of the hand mesh). set via .scale.y (0 hides). */
function makeClaws(ctx, arm, len = 0.11, hex = H_NAIL) {
  const G = [];
  for (let i = 0; i < 4; i++) G.push(spike(0.0075, len * (i === 1 || i === 2 ? 1 : 0.8), -0.027 + i * 0.018, -0.1, 0.01, -1, hex, -0.35));
  const mesh = new THREE.Mesh(merged(G), ctx.mat({ vertexColors: true }));
  mesh.visible = false;
  arm.hand.add(mesh);
  return {
    mesh,
    set(k) { mesh.visible = k > 0.02; mesh.scale.set(1, Math.max(0.02, k), 1); },
  };
}

// ---------------------------------------------------------------- movement
// The engine drives the root's z in every phase (approach, wait, enter and the rush to the glass after the
// door shuts; s.z / s.vel). Each monster's own offsets (sideways to line up with a door window, hover height,
// body yaw) live on an INNER group and are eased, so nothing ever snaps when the phase changes.
const _box = new THREE.Box3();
function rig(outer, inner) {
  const d = { off: inner.position.x, gap: 9, at: false, lastZ: null, v: 0 };
  /** Call once per frame first: velocity toward the door (engine's s.vel when it has one). */
  d.tick = (dt, s) => {
    const raw = s.vel != null ? s.vel : (d.lastZ == null || dt <= 0 ? 0 : (s.z - d.lastZ) / dt);
    d.lastZ = s.z; d.v = damp(d.v, raw, 10, dt);
    if (s.phase !== 'rejected') d.at = false;
    return d.v;
  };
  /** Distance from the frontmost point of the pose to the door's outer face (after posing). */
  d.measure = () => {
    outer.updateMatrixWorld(true); _box.setFromObject(outer);
    d.gap = DOOR_Z - _box.max.z;
    if (d.gap < 0.06) d.at = true; // latched: it made it to the glass
    return d.gap;
  };
  /** Ease the inner offset so the inner root sits at world x = wx (null = back to centre). */
  d.slide = (dt, wx, speed = 1.2) => {
    const want = wx == null ? 0 : wx - outer.position.x;
    d.off += clamp(want - d.off, -speed * dt, speed * dt);
    inner.position.x = d.off;
  };
  return d;
}
/** Elbows bent, palms flat on the glass either side of the face (short reach: the face gets close too). */
function handsOnGlass(h, k, spread = 0.3, lift = 0) {
  h.armL.shoulder.rotation.x = h.armR.shoulder.rotation.x = (-0.6 - lift) * k;
  h.armL.shoulder.rotation.z = -spread * k; h.armR.shoulder.rotation.z = spread * k;
  h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -2.1 * k;
  h.armL.elbow.rotation.z = 0.15 * k; h.armR.elbow.rotation.z = -0.15 * k;
}
/** Neutral pose every frame (each phase then poses what it needs: no leftovers from an earlier phase). */
function resetPose(h) {
  for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(0, 0, 0.07 * sd); a.elbow.rotation.set(-0.08, 0, 0); }
  for (const l of [h.legL, h.legR]) { l.hip.rotation.x = 0; l.knee.rotation.x = 0; l.foot.rotation.x = 0; }
  h.hips.position.y = 0.95; h.hips.rotation.set(0, 0, 0); h.torso.rotation.set(0, 0, 0);
}
/** Wrap the humanoid: the engine moves `outer`, the monster moves h.root inside it. */
function wrap(h) { const outer = new THREE.Group(); outer.add(h.root); return outer; }
/** Seconds into the jumpscare (the engine's s.scareT when it has one; phaseT doesn't advance then). */
function scareClock() { let t = 0; return (s, dt) => (t += dt, s.scareT != null ? s.scareT : t); }

// ---------------------------------------------------------------- Hollow
monster({
  id: 'hollow',
  name: 'The Hollow',
  difficulty: 2,
  doorAttack: 'scratch',
  hint: 'Its eyes were empty black holes. Look at the eyes.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    const skin = css(o.skin);
    const maw = makeMaw(ctx, h, o.skin, { n: 9, len: 1.3, drop: 0.17, seed: 3, fangs: true });
    const glint = makeGlints(h, 0xd0583a, 0.008);
    const clawL = makeClaws(ctx, h.armL, 0.12), clawR = makeClaws(ctx, h.armR, 0.12);
    let key = '';
    const draw = (eyes, tear, mouth, torn) => {
      const k = `${eyes}|${tear}|${mouth}|${torn}`;
      if (k === key) return; key = k;
      paint(ctx, h, skin, {}, (g) => {
        if (eyes > 0) voidEyes(g, Math.min(1, eyes / 3), eyes > 3);
        bloodTears(g, tear);
        if (mouth) openMouth(g, mouth, torn ? 1 : 0);
        if (torn) tornCheeks(g, 7);
      });
    };
    draw(0, 0, 0, 0);
    const A = { run: 0, bash: 0, rake: 9, jaw: 0, cyc: 0, k: 0 };
    return {
      object: outer, h, gait: 'custom', speed: 1.0, waitTime: 3.0,
      update(dt, s) {
        resetPose(h);
        const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') {
          // a beat of stillness, then the jaw drops to the chest, eyes light up, clawed hands grab at you
          const t = scareT(s, dt), open = smooth(0.12, 0.3, t);
          R.slide(dt, null, 3);
          draw(4, 18, 1, 1);
          maw.set(0.25 + 0.75 * open, open > 0.5 ? (rng() - 0.5) * 0.006 : 0);
          glint.visible = true; clawL.set(1); clawR.set(1);
          h.head.rotation.x = -0.25 * open + (rng() - 0.5) * 0.08 * open;
          h.head.rotation.z = 0.35 * (1 - open) + (rng() - 0.5) * 0.12 * open;
          h.torso.rotation.x = 0.25 * open;
          for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) {
            a.shoulder.rotation.x = -1.45 - 0.25 * Math.sin(t * 30 + sd) * open;
            a.shoulder.rotation.z = sd * (0.45 - 0.25 * open);
            a.elbow.rotation.x = -0.25;
          }
          return;
        }
        if (s.phase === 'rejected') {
          A.run += dt;
          // the eyes go black at once; it stares for a beat, then charges the glass
          draw(4, Math.min(16, 6 + Math.floor(A.run * 6)), R.at ? Math.ceil(Math.min(1, A.jaw) * 4) / 4 : 0, R.at && A.jaw > 0.4 ? 1 : 0);
          glint.visible = true;
          R.slide(dt, -WIN_X, 1.6);
          if (!R.at) {
            const run = smooth(0.15, 1.2, v), move = Math.min(1, Math.abs(v) / 0.25);
            A.cyc += dt * (4 + v * 2.4);
            if (A.run < 0.35 || move < 0.05) {
              h.head.rotation.x = damp(h.head.rotation.x, -0.12, 20, dt);
              h.torso.rotation.x = 0.12; // hunched, about to go
            } else {
              ctx.walkCycle(h, A.cyc, (0.8 + 0.7 * run) * move, { bob: 0.07, armSwing: 0.15 });
              h.torso.rotation.x = 0.22 + 0.18 * run; h.head.rotation.x = -0.15 - 0.15 * run;
              const sw = Math.sin(A.cyc) * 0.25 * move;
              h.armL.shoulder.rotation.x = 0.55 * run + sw; h.armR.shoulder.rotation.x = 0.55 * run - sw; // arms trail behind
              h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.2;
            }
            R.measure();
            return;
          }
          // at the window: palms flat on the glass, face pressed in, jaw unhinging; it bashes its forehead
          A.jaw = Math.min(1, A.jaw + dt * 0.45);
          A.k = Math.min(1, A.k + dt * 2.5); // blend into the door pose (a snap would shove the body off the glass)
          A.bash += dt; A.rake += dt;
          if (A.bash > 1.3) A.bash = 0;
          const pull = A.bash < 0.35 ? smooth(0, 0.35, A.bash) : 1 - smooth(0.35, 0.42, A.bash);
          if (A.bash >= 0.4 && A.bash - dt < 0.4) audio.subtleHeadbutt(outer.position);
          const k = smooth(0, 1, A.k);
          h.torso.rotation.x = (0.06 - pull * 0.2) * k;
          h.head.rotation.x = (-0.05 - pull * 0.15 + (rng() - 0.5) * 0.03) * k;
          h.head.rotation.z = Math.sin(s.t * 1.3) * 0.18 * k;
          handsOnGlass(h, k, 0.15, 0.1);
          const rk = A.rake < 0.7 ? Math.sin(A.rake / 0.7 * Math.PI) * k : 0; // claws dragged down the glass
          h.armL.shoulder.rotation.x += rk * 0.5; h.armR.shoulder.rotation.x += rk * 0.45;
          clawL.set(Math.min(1, A.jaw * 2)); clawR.set(Math.min(1, A.jaw * 2));
          maw.set(A.jaw * (0.75 + 0.1 * Math.sin(s.t * 23)), (rng() - 0.5) * 0.002);
          R.measure();
          return;
        }
        // ---- approach / wait / enter: a normal person, except the eyes up close
        R.slide(dt, null);
        if (s.moving) ctx.walkCycle(h, s.walkPhase, 1, { armSwing: 0.22 }); else ctx.idlePose(h, s.t);
        const eyes = s.dist > 5 ? 0 : s.dist > 4 ? 1 : s.dist > 3 ? 2 : 3;
        const tear = (s.phase === 'wait' || s.phase === 'enter') ? Math.min(14, Math.floor(s.phaseT * 4)) : 0;
        draw(eyes, tear, 0, 0);
        if (s.phase === 'wait') {
          // the head bows while it bleeds... then jerks up to look straight at you
          const t = s.phaseT;
          h.head.rotation.x = t < 2.1 ? 0.28 * smooth(0, 2, t) : damp(h.head.rotation.x, -0.06, 25, dt);
          h.torso.rotation.x = Math.sin(t * 2.4) * 0.025; // heavy breathing
          const sh = 0.07 + Math.max(0, Math.sin(t * 2.4)) * 0.03;
          h.armL.shoulder.rotation.z = -sh; h.armR.shoulder.rotation.z = sh;
        } else h.head.rotation.x = damp(h.head.rotation.x, 0, 6, dt);
      },
      onPhase(p) {
        if (p === 'wait') { audio.breath(outer.position); audio.later(() => audio.breath(outer.position), 1300); }
        if (p === 'rejected') audio.later(() => audio.subtleJaw(outer.position), 300);
        if (p === 'slam') { A.rake = 0; audio.subtleSlap(outer.position); }
        if (p === 'jumpscare') { audio.subtleJaw(); audio.later(() => audio.subtleScream(0.9), 120); }
      },
    };
  },
});

// ---------------------------------------------------------------- Twins
monster({
  id: 'twins',
  name: 'The Twins',
  difficulty: 2,
  doorAttack: 'press',
  hint: 'Two identical people moving in perfect sync. Nobody walks like that.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng);
    const group = new THREE.Group();
    const a = ctx.makeHumanoid(o), b = ctx.makeHumanoid(o);
    a.root.position.x = -0.3; b.root.position.x = 0.3;
    group.add(a.root, b.root);
    const R = rig(group, new THREE.Object3D()), scareT = scareClock();
    const skin = css(o.skin);
    const T = [a, b].map((h) => ({ h, maw: makeMaw(ctx, h, o.skin, { n: 8, len: 0.9, drop: 0.12, seed: 5 }), key: '' }));
    const draw = (t, eyes, mouth) => {
      const k = `${eyes}|${mouth}`; if (k === t.key) return; t.key = k;
      paint(ctx, t.h, skin, eyes >= 2 ? { irisCss: INK } : {}, (g) => {
        if (eyes === 1) for (const cx of [10, 22]) { px(g, skin, cx - 3, 16, 6, 3); px(g, SOCKET, cx - 3, 18, 6, 1); } // blink: lids shut
        if (eyes >= 2) for (const cx of [10, 22]) { // dead white eyes, pinprick pupils
          px(g, SOCKET, cx - 4, 14, 8, 6); px(g, BONE, cx - 3, 15, 6, 4); px(g, INK, cx - 1 + (cx < 16 ? 1 : 0), 16, 1, 2);
          if (eyes === 3) { px(g, VEIN, cx - 3, 15, 1, 1); px(g, VEIN, cx + 2, 18, 1, 1); px(g, VEIN, cx - 4, 20, 2, 1); }
        }
        if (mouth) openMouth(g, mouth);
      });
    };
    const A = { run: 0, cyc: 0, blink: 2.2, knock: 9, hum: 0, k: 0 };
    const both = (fn) => { for (const t of T) fn(t.h, t); };
    // each twin eases sideways to its own target (world x) — never a jump
    const side = (dt, xa, xb, sp = 1.2) => {
      a.root.position.x += clamp(xa - group.position.x - a.root.position.x, -sp * dt, sp * dt);
      b.root.position.x += clamp(xb - group.position.x - b.root.position.x, -sp * dt, sp * dt);
    };
    return {
      object: group, h: a, gait: 'custom', glass: { twin: b }, speed: 1.05, waitTime: 2.8,
      update(dt, s) {
        both((h) => resetPose(h));
        const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') {
          // one at your face; the other slides out beside it, head turning upside down; same scream, same mouth
          const t = scareT(s, dt), open = smooth(0.08, 0.25, t);
          both((h, tw) => { draw(tw, 3, 1); tw.maw.set(0.3 + 0.7 * open); });
          a.root.position.set(damp(a.root.position.x, 0, 12, dt), 0, 0); a.root.rotation.y = 0;
          b.root.position.set(damp(b.root.position.x, 0.34, 12, dt), 0, damp(b.root.position.z, -0.22, 12, dt));
          b.root.rotation.y = damp(b.root.rotation.y, -0.35, 12, dt);
          a.head.rotation.z = 0.5 * open; b.head.rotation.z = 0.5 * open + 2.4 * smooth(0.3, 1.2, t);
          both((h) => { h.torso.rotation.x = 0.2 * open; h.armL.shoulder.rotation.x = h.armR.shoulder.rotation.x = -1.3 * open; h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.3; });
          return;
        }
        if (s.phase === 'rejected') {
          A.run += dt;
          both((h, tw) => draw(tw, 2, R.at ? Math.ceil(smooth(1.5, 3, A.hum) * 3) / 3 : 0));
          side(dt, -WIN_X, WIN_X); // each one to its own window
          if (!R.at) {
            // lockstep, stiff-legged, arms dead at their sides, both heads snapped straight at you
            const move = Math.min(1, Math.abs(v) / 0.25);
            A.cyc += dt * (4 + v * 2.2);
            both((h) => {
              ctx.walkCycle(h, A.cyc, 1.1 * move, { stiff: true, armSwing: 0 });
              h.torso.rotation.y = 0; h.hips.rotation.y = 0; h.torso.rotation.x = 0.08;
              h.head.rotation.y = damp(h.head.rotation.y, 0, 20, dt); h.head.rotation.z = damp(h.head.rotation.z, 0, 20, dt);
            });
            R.measure();
            return;
          }
          // at the glass: faces pressed in both windows, mirrored like a reflection, heads tilting together to 90 deg
          A.hum += dt; A.knock += dt; A.k = Math.min(1, A.k + dt * 2.5);
          const k = smooth(0, 1, A.k);
          const tilt = 1.35 * smooth(0.5, 4.5, A.hum) + Math.sin(A.hum * 0.9) * 0.05;
          const kn = A.knock < 0.45 ? Math.max(0, Math.sin(A.knock / 0.45 * Math.PI * 3)) : 0; // three identical taps
          both((h, tw) => {
            handsOnGlass(h, k, 0.08, 0.05);
            h.armL.elbow.rotation.x -= kn * 0.35 * k; h.armR.elbow.rotation.x -= kn * 0.35 * k;
            h.head.rotation.y = 0;
            h.head.rotation.z = h === a ? tilt : -tilt;
            h.head.rotation.x = -0.05 + kn * 0.08;
            h.torso.rotation.x = Math.sin(s.t * 1.7) * 0.015;
            tw.maw.set(smooth(1.5, 3, A.hum) * 0.6);
          });
          R.measure();
          return;
        }
        // ---- approach / wait / enter: the same person twice, in perfect sync
        side(dt, group.position.x - 0.3, group.position.x + 0.3);
        A.blink -= dt;
        const blink = A.blink < 0 && A.blink > -0.14;
        if (A.blink < -0.14) A.blink = 2.2 + rng() * 1.5;
        both((h, tw) => {
          if (s.moving) ctx.walkCycle(h, s.walkPhase, 1); else ctx.idlePose(h, s.t);
          draw(tw, blink ? 1 : 0, 0);
          // identical, mechanical head turns
          h.head.rotation.y = s.phase === 'approach' ? Math.round(Math.sin(s.t * 0.6) * 2) * 0.25 : 0;
          // waiting: both heads tilt the same way... then snap to the other side together
          h.head.rotation.z = s.phase === 'wait' ? (s.phaseT < 2 ? Math.min(0.3, s.phaseT * 0.15) : damp(h.head.rotation.z, -0.25, 18, dt)) : 0;
          if (!s.moving) h.torso.rotation.x = Math.sin(s.t * 1.7) * 0.012; // breathing, in sync
        });
      },
      onPhase(p) {
        const wp = () => group.getWorldPosition(new THREE.Vector3());
        if (p === 'wait') audio.subtleUnison(wp(), 2.4, 196);
        if (p === 'rejected') { audio.whisper(wp(), 2); audio.later(() => audio.subtleUnison(wp(), 3.5, 147), 1800); }
        if (p === 'slam') { A.knock = 0; audio.knock(wp(), 3); }
        if (p === 'jumpscare') { audio.subtleScream(1.1); audio.subtleUnison(null, 1.5, 220); }
      },
    };
  },
});

// ---------------------------------------------------------------- Backknees
monster({
  id: 'backknees',
  name: 'Backknees',
  difficulty: 2,
  doorAttack: 'scratch',
  hint: 'Its knees bent the wrong way when it walked. Watch the legs.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng, { skirt: false });
    const h = ctx.makeHumanoid(o);
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    const skin = css(o.skin);
    const maw = makeMaw(ctx, h, o.skin, { n: 10, len: 1.1, drop: 0.15, seed: 2, fangs: true });
    const glint = makeGlints(h, 0xc8b040, 0.009);
    const clawL = makeClaws(ctx, h.armL, 0.1), clawR = makeClaws(ctx, h.armR, 0.1);
    let key = '';
    const draw = (k) => {
      if (k === key) return; key = k;
      if (k === 'human') return h.face.human();
      paint(ctx, h, skin, {}, (g) => { // goat eyes: sick yellow, horizontal slit pupils
        for (const cx of [10, 22]) { px(g, SOCKET, cx - 4, 14, 8, 6); px(g, SICK, cx - 3, 15, 6, 4); px(g, INK, cx - 3, 16, 6, 2); px(g, OXDARK, cx - 3, 15, 6, 1); }
        if (k === 'scream') { openMouth(g, 1, 1); tornCheeks(g, 5); }
      });
    };
    const bird = { t: 0, rx: 0, ry: 0, rz: 0 };
    const A = { run: 0, hop: 0, cyc: 0, crouch: 0, bend: 0, k: 0 };
    /** Legs bent backward. bend 0 = standing on reversed knees, 1 = deep crouch. Returns the hips height. */
    const reversed = (bend) => {
      const ang = 0.35 + bend * 0.85; // thigh swings back, shin forward: the knee points backward, foot under the hips
      h.legL.hip.rotation.x = h.legR.hip.rotation.x = ang;
      h.legL.knee.rotation.x = h.legR.knee.rotation.x = -2 * ang;
      h.legL.foot.rotation.x = h.legR.foot.rotation.x = ang; // sole flat on the floor
      return 0.055 + 0.905 * Math.cos(ang);
    };
    return {
      object: outer, h, gait: 'custom', speed: 0.9, waitTime: 2.6,
      update(dt, s) {
        resetPose(h);
        const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') {
          // head cocked sideways like a bird... snaps straight, jaw splits, it pecks at your face
          const t = scareT(s, dt), snap = smooth(0.18, 0.24, t);
          R.slide(dt, null, 3); h.root.position.y = damp(h.root.position.y, 0, 12, dt);
          draw(t > 0.18 ? 'scream' : 'goat');
          glint.visible = true; clawL.set(1); clawR.set(1);
          maw.set(snap * (0.85 + 0.15 * Math.sin(t * 40)));
          h.head.rotation.z = 1.2 * (1 - snap); h.head.rotation.y = 0; h.head.rotation.x = 0;
          const peck = t > 0.3 ? Math.max(0, Math.sin((t - 0.3) * 14)) : 0;
          h.head.position.z = peck * 0.035; h.neck.rotation.x = peck * 0.12;
          h.hips.position.y = reversed(0.25);
          h.torso.rotation.x = 0.08;
          for (const [arm, sd] of [[h.armL, -1], [h.armR, 1]]) { arm.shoulder.rotation.x = -0.5; arm.shoulder.rotation.z = sd * 1.1; arm.elbow.rotation.x = -1.3; }
          return;
        }
        if (s.phase === 'rejected') {
          A.run += dt;
          draw('goat'); glint.visible = true;
          h.head.position.z = 0; h.neck.rotation.x = 0; h.head.rotation.y = damp(h.head.rotation.y, 0, 10, dt);
          R.slide(dt, WIN_X, 1.4);
          if (!R.at) {
            // drops into a crouch and bounds at the door in long bird-legged hops
            A.crouch = Math.min(1, A.crouch + dt * 3);
            const hopping = smooth(0.3, 1.2, v);
            const prev = A.hop; A.hop += dt / 0.42 * hopping;
            const air = Math.sin((A.hop % 1) * Math.PI) * hopping;
            if (Math.floor(A.hop) !== Math.floor(prev)) audio.subtleHop(outer.position);
            const bend = A.crouch * (0.75 - air * 0.6);
            A.bend = bend;
            h.hips.position.y = reversed(bend);
            h.root.position.y = damp(h.root.position.y, air * 0.3 * A.crouch, 20, dt);
            h.torso.rotation.x = 0.55 * A.crouch; h.head.rotation.x = -0.55 * A.crouch; h.head.rotation.z = damp(h.head.rotation.z, 0, 10, dt);
            for (const [arm, sd] of [[h.armL, -1], [h.armR, 1]]) { arm.shoulder.rotation.x = 0.9 * A.crouch; arm.shoulder.rotation.z = sd * 0.25; arm.elbow.rotation.x = -0.6; }
            clawL.set(A.crouch); clawR.set(A.crouch);
            R.measure();
            return;
          }
          // at the door: hides below the window, the eyes creep up over the sill, then it springs at the glass
          A.cyc += dt; const c = A.cyc % 2.8;
          h.root.position.y = damp(h.root.position.y, 0, 12, dt);
          let bend;
          if (c < 1.1) bend = 1.4 - 0.2 * smooth(0, 1.1, c);           // rising slowly: only the eyes show
          else if (c < 1.6) bend = 1.2 + Math.sin(c * 30) * 0.005;   // frozen, staring
          else if (c < 1.75) bend = 1.2 - 1.2 * smooth(1.6, 1.75, c); // springs up
          else bend = 1.4 * smooth(1.85, 2.8, c);                            // slides down, raking the glass
          if (c >= 1.75 && c - dt < 1.75) audio.subtleHeadbutt(outer.position);
          A.bend += clamp(bend - A.bend, -7 * dt, 7 * dt); bend = A.bend; // rate-limited: no snaps
          A.k = Math.min(1, A.k + dt * 2.5); const k = smooth(0, 1, A.k);
          h.hips.position.y = reversed(bend);
          h.torso.rotation.x = 0.15 + bend * 0.35; h.head.rotation.x = -0.15 - bend * 0.35;
          h.head.rotation.z = c < 1.6 ? Math.round(Math.sin(A.cyc * 2) * 2) * 0.12 : 0; // bird tilts
          for (const [arm, sd] of [[h.armL, -1], [h.armR, 1]]) {
            arm.shoulder.rotation.x = (-1.1 + bend * 0.35 + (c > 1.75 ? smooth(1.75, 2.8, c) : A.cyc > 2.8 ? 1 - smooth(0, 0.7, c) : 0) * 0.9) * k;
            arm.shoulder.rotation.z = sd * 0.35 * k; arm.elbow.rotation.x = -1.4 * k;
          }
          clawL.set(1); clawR.set(1);
          maw.set(c > 1.6 && c < 2.4 ? 0.55 : 0);
          R.measure();
          return;
        }
        // ---- approach / wait / enter: knees bend backward; it bobs its head like a bird
        R.slide(dt, null);
        h.root.position.y = damp(h.root.position.y, 0, 12, dt);
        if (s.moving) {
          ctx.walkCycle(h, s.walkPhase, 1, { bob: 0.06, crouch: 0.07 });
          // the same steps with the knees the other way: they give backwards like a bird's, and the feet still land where they should
          for (const l of [h.legL, h.legR]) { const f = l.knee.rotation.x; l.hip.rotation.x += f; l.knee.rotation.x = -f; l.foot.rotation.x += f; }
          h.head.position.z = Math.max(0, Math.sin(s.walkPhase * 2)) * 0.02; // pigeon bob
        } else {
          ctx.idlePose(h, s.t);
          h.hips.position.y = reversed(0) + Math.sin(s.t * 3) * 0.008;
          h.head.position.z = 0;
          // jerky bird head tilts: holds, then snaps to a new angle
          bird.t -= dt;
          if (bird.t <= 0) { bird.t = 0.5 + rng() * 0.8; bird.rz = (rng() - 0.5) * 0.35; bird.ry = (rng() - 0.5) * 0.4; bird.rx = (rng() - 0.5) * 0.12; }
          h.head.rotation.z = damp(h.head.rotation.z, bird.rz, 30, dt);
          h.head.rotation.y = damp(h.head.rotation.y, bird.ry, 30, dt);
          h.head.rotation.x = damp(h.head.rotation.x, bird.rx, 30, dt);
        }
        draw('human');
      },
      step() { audio.step(outer.position, 0.2); if (rng.chance(0.25)) audio.crack(outer.position); },
      onPhase(p) {
        if (p === 'wait') audio.crack(outer.position);
        if (p === 'rejected') { audio.crack(outer.position); audio.later(() => audio.crack(outer.position), 250); }
        if (p === 'slam') audio.subtleTick(outer.position, 4);
        if (p === 'jumpscare') { audio.crack(); audio.later(() => audio.subtleScream(1.25), 170); }
      },
    };
  },
});

// ---------------------------------------------------------------- Floater
monster({
  id: 'floater',
  name: 'The Floater',
  difficulty: 3,
  doorAttack: 'press',
  hint: 'Its feet never touched the floor and it made no footsteps.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    const skin = css(o.skin);
    const maw = makeMaw(ctx, h, o.skin, { n: 8, len: 1.2, drop: 0.16, seed: 4 });
    const glint = makeGlints(h, 0xcfd6c0, 0.007, EYE_X, EYE_Y - 0.004);
    const clawL = makeClaws(ctx, h.armL, 0.14), clawR = makeClaws(ctx, h.armR, 0.14);
    const hc = 1.62 * (o.height ?? 1); // head centre height when upright
    let key = '';
    const draw = (k) => {
      if (k === key) return; key = k;
      if (k === 'human') return h.face.human();
      paint(ctx, h, skin, {}, (g) => { // eyes rolled back white, veined; nose bleeding
        for (const cx of [10, 22]) { px(g, SOCKET, cx - 4, 14, 8, 6); px(g, BONE, cx - 3, 15, 6, 4); px(g, VEIN, cx - 3, 18, 1, 1); px(g, VEIN, cx + 2, 15, 1, 2); px(g, '#8a7a6a', cx - 2, 15, 4, 1); }
        px(g, OXBLOOD, 14, 26, 1, 3); px(g, OXBLOOD, 17, 26, 1, 4);
        if (k === 'scream') openMouth(g, 1);
      });
    };
    const LIFT = 0.12;
    let flip = 0, swing = 0;
    const A = { run: 0, tap: 9, twitch: 3 };
    /** Roll the whole body by th about a horizontal axis at height P above its feet (cartwheel / hang upside down). */
    const roll = (th, P) => { h.body.rotation.z = th; h.body.position.set(P * Math.sin(th), P - P * Math.cos(th), 0); };
    const limp = () => {
      h.legL.knee.rotation.x = h.legR.knee.rotation.x = 0.05;
      h.legL.foot.rotation.x = h.legR.foot.rotation.x = 0.45; // toes point down, like hanging
    };
    h.root.position.y = LIFT;
    return {
      object: outer, h, gait: 'custom', speed: 1.0, waitTime: 3.0,
      update(dt, s) {
        resetPose(h); limp();
        R.tick(dt, s);
        if (s.phase === 'jumpscare') {
          // its body swings up and over its own head: the face hangs upside down in front of you, jaw dropping
          const t = scareT(s, dt), th = Math.PI * smooth(0.04, 0.28, t); // upside down by the time the engine freezes the frame
          R.slide(dt, null, 3); h.root.rotation.y = damp(h.root.rotation.y, 0, 10, dt);
          roll(th, hc); // about the centre of the head, so the face stays at your eye level all the way round
          draw(t > 0.25 ? 'scream' : 'rolled');
          maw.set(smooth(0.25, 0.45, t) * (0.9 + 0.1 * Math.sin(t * 35)));
          glint.visible = true; clawL.set(1); clawR.set(1);
          h.head.rotation.x = 0; h.head.rotation.z = Math.sin(t * 9) * 0.1;
          const k = smooth(0.2, 0.6, t);
          h.armL.shoulder.rotation.z = -2.6 * k; h.armR.shoulder.rotation.z = 2.6 * k;
          return;
        }
        if (s.phase === 'rejected') {
          A.run += dt;
          draw('rolled'); glint.visible = true;
          R.slide(dt, -WIN_X, 1.2);
          // marionette: arms lift out to the sides, head drops, it rises and glides at the door without a sound
          const up = smooth(0, 0.6, A.run);
          if (!R.at && flip === 0) {
            h.armL.shoulder.rotation.z = -1.25 * up; h.armR.shoulder.rotation.z = 1.25 * up;
            h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.15;
            h.root.position.y = damp(h.root.position.y, 0.22, 3, dt);
            h.head.rotation.x = 0.55 * up; h.head.rotation.z = 0.2 * up;
            h.root.rotation.y = damp(h.root.rotation.y, 0, 4, dt);
            R.measure();
            return;
          }
          // at the door: turns upside down (a slow cartwheel) until its face hangs in the window, legs up in the dark
          flip = Math.min(1, flip + dt / 1.3);
          const th = Math.PI * smooth(0, 1, flip);
          const lift = h.root.position.y;
          roll(th, (WIN.cy + 0.15 - lift + hc) / 2); // pivot so the upside-down head ends in the middle of the window
          swing += dt;
          h.root.rotation.y = Math.sin(swing * 0.8) * 0.22 * flip; // slowly turning on an invisible rope
          h.head.rotation.x = 0.55 * (1 - flip) - 0.1 * flip; h.head.rotation.z = 0.2 * (1 - flip);
          // arms fall "up" (toward the floor) and the long fingers tap the glass
          A.tap += dt;
          const tp = A.tap < 0.5 ? Math.max(0, Math.sin(A.tap / 0.5 * Math.PI * 4)) : 0;
          h.armL.shoulder.rotation.z = -1.25 * (1 - flip) - 0.25 * flip; h.armR.shoulder.rotation.z = 1.25 * (1 - flip) + 0.25 * flip;
          h.armL.shoulder.rotation.x = -0.25 * flip - tp * 0.25; h.armR.shoulder.rotation.x = -0.25 * flip - tp * 0.2;
          clawL.set(flip); clawR.set(flip);
          maw.set(smooth(0.7, 1, flip) * (0.55 + 0.25 * Math.sin(swing * 1.7)));
          if (flip >= 1) draw('scream');
          R.measure();
          return;
        }
        // ---- approach / wait / enter: perfectly still body, hovering a few cm off the ground, no footsteps
        R.slide(dt, null);
        h.root.position.y = damp(h.root.position.y, LIFT, 4, dt);
        draw('human');
        // hanging: a slow pendulum turn, the head resting a little to one side
        const amp = s.phase === 'wait' ? 0.22 * smooth(0, 2, s.phaseT) + 0.05 : 0.05;
        h.root.rotation.y = Math.sin(s.t * 0.55) * amp;
        h.head.rotation.z = 0.06 + (s.phase === 'wait' ? 0.1 * smooth(0.5, 2.5, s.phaseT) : 0);
        // now and then one foot jerks, like a twitch at the end of a rope
        A.twitch -= dt;
        if (A.twitch < 0) A.twitch = 2.5 + rng() * 3;
        if (A.twitch < 0.12) h.legR.foot.rotation.x = 0.1;
      },
      step() { /* silent: it doesn't walk */ },
      onPhase(p) {
        if (p === 'wait') audio.whisper(outer.position, 2.5);
        if (p === 'rejected') { audio.later(() => audio.subtleGlide(outer.position, 1.6), 350); audio.later(() => audio.subtleCreak(outer.position), 2200); }
        if (p === 'slam') { A.tap = 0; if (rng.chance(0.5)) audio.subtleCreak(outer.position); }
        if (p === 'jumpscare') { audio.subtleGlide(null, 0.4); audio.later(() => audio.subtleScream(0.8), 200); }
      },
    };
  },
});

// ---------------------------------------------------------------- Stare
monster({
  id: 'stare',
  name: 'The Watcher',
  difficulty: 3,
  doorAttack: 'press',
  hint: 'Its head never stopped pointing at you, even when its body turned away.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    h.head.rotation.order = 'YXZ';
    const outer = wrap(h), R = rig(outer, h.root), scareT = scareClock();
    const skin = css(o.skin);
    const maw = makeMaw(ctx, h, o.skin, { n: 12, len: 0.7, w: 0.09, drop: 0.15, seed: 6 });
    // glowing lidless eyes for the reveal: bone whites with pinprick pupils (unlit: they shine in the window)
    const eyeTex = ctx.canvasTex(8, 8, (g) => { px(g, '#d9d4bc', 0, 0, 8, 8); px(g, INK, 3, 3, 2, 2); px(g, '#8a8270', 0, 0, 8, 1); px(g, '#8a4a40', 0, 7, 8, 1); });
    const eg = [-1, 1].map((sx) => { const p = new THREE.PlaneGeometry(0.026, 0.022); p.translate(sx * EYE_X, EYE_Y + 0.002, EYE_Z); return p; });
    const eyes = new THREE.Mesh(merged(eg), new THREE.MeshBasicMaterial({ map: eyeTex }));
    eyes.visible = false; h.head.add(eyes);
    const hp = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 'YXZ');
    let face = -1, bodyYaw = 0, cracked = false;
    const draw = (k) => {
      if (k === face) return; face = k;
      paint(ctx, h, skin, { irisCss: INK }, (g, w) => {
        // eyes too wide open (no lids, never blinks): bone whites ringed by a dark rim so they read at the door
        for (const cx of [w / 2 - 6, w / 2 + 6]) {
          px(g, SOCKET, cx - 4, 14, 8, 7);
          px(g, BONE, cx - 3, 15, 6, 5);
          px(g, INK, cx - 1, 16, 2, 2);
          if (k >= 2) { px(g, VEIN, cx - 3, 19, 1, 1); px(g, VEIN, cx + 2, 15, 1, 1); }
        }
        if (k === 1) { px(g, LIP, w / 2 - 6, 29, 12, 1); px(g, LIP, w / 2 - 7, 28, 1, 1); px(g, LIP, w / 2 + 6, 28, 1, 1); }
        if (k === 2) { // a grin far too wide: lips pulled back to the ears, every tooth showing
          px(g, OXDARK, 6, 27, 20, 5); px(g, INK, 8, 28, 16, 3);
          for (let i = 0; i < 4; i++) { px(g, LIP, 6 - i, 26 - i, 1, 1); px(g, LIP, 25 + i, 26 - i, 1, 1); }
        }
        if (k === 3) { openMouth(g, 1, 3); tornCheeks(g, 6); }
      });
    };
    draw(0);
    const A = { run: 0, cyc: 0, roll: 0, rollT: 1, tapT: 9, k: 0 };
    /** Point the head at the player whatever the body is doing. Returns the neck-relative yaw. */
    const lock = (s) => {
      h.neck.getWorldQuaternion(q); e.setFromQuaternion(q, 'YXZ');
      h.head.getWorldPosition(hp);
      const dx = s.player.x - hp.x, dz = s.player.z - hp.z, dy = s.player.y - (hp.y + 0.12);
      let yaw = Math.atan2(dx, dz) - e.y;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      h.head.rotation.y = yaw;
      h.head.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.8;
      return yaw;
    };
    return {
      object: outer, h, gait: 'custom', speed: 1.0, waitTime: 3.4,
      update(dt, s) {
        resetPose(h);
        const v = R.tick(dt, s);
        if (s.phase === 'jumpscare') {
          // its back is to you, the head turned all the way round; it keeps twisting, and the grin rips open
          const t = scareT(s, dt), open = smooth(0.2, 0.35, t);
          R.slide(dt, null, 3); h.root.rotation.y = damp(h.root.rotation.y, 0, 10, dt);
          ctx.idlePose(h, s.t);
          h.body.rotation.y = Math.PI;
          draw(t > 0.2 ? 3 : 2);
          eyes.visible = true;
          maw.set(0.15 + 0.85 * open);
          h.head.rotation.y = Math.PI + (t > 0.5 ? Math.round(Math.sin(t * 6) * 2) * 0.18 : 0);
          h.head.rotation.x = 0;
          h.head.rotation.z = t < 0.2 ? 0 : (Math.round((t - 0.2) * 7) * 0.22) % 0.88;
          for (const [arm, sd] of [[h.armL, -1], [h.armR, 1]]) { arm.shoulder.rotation.x = 1.3 * open; arm.shoulder.rotation.z = sd * 0.4; arm.elbow.rotation.x = 0.9 * open; } // arms bent backward, reaching for you
          return;
        }
        if (s.phase === 'rejected') {
          A.run += dt;
          // its back to the door, it walks BACKWARD to the glass; the head never stops facing you
          bodyYaw = Math.min(Math.PI, bodyYaw + dt * 1.6);
          h.root.rotation.y = bodyYaw;
          eyes.visible = A.run > 0.6;
          draw(2);
          R.slide(dt, WIN_X, 1.0);
          if (!R.at) {
            const move = Math.min(1, Math.abs(v) / 0.2);
            A.cyc -= dt * (3 + v * 2.5) * move;
            ctx.walkCycle(h, A.cyc, 1.1 * move, { armSwing: 0.1 });
            lock(s);
            maw.set(0.04);
            R.measure();
            return;
          }
          // pressed against the door: arms bent the wrong way, palms on the glass behind it; the head jerks round
          // in little cracking steps, eyes locked on you, the grin showing every tooth
          ctx.idlePose(h, s.t);
          A.rollT -= dt;
          if (A.rollT <= 0) { A.rollT = 0.9 + rng() * 0.7; A.roll = clamp(A.roll + (rng() < 0.5 ? -1 : 1) * 0.3, -0.9, 0.9); audio.subtleTick(outer.position, 3); }
          A.k = Math.min(1, A.k + dt * 2); const k = smooth(0, 1, A.k);
          for (const [arm, sd] of [[h.armL, -1], [h.armR, 1]]) { arm.shoulder.rotation.x = 0.55 * k; arm.shoulder.rotation.z = sd * (0.07 + 0.23 * k); arm.elbow.rotation.x = -0.08 * (1 - k); }
          A.tapT += dt;
          lock(s);
          h.head.rotation.z = damp(h.head.rotation.z, A.roll, 35, dt);
          h.head.rotation.x += A.tapT < 0.3 ? Math.sin(A.tapT / 0.3 * Math.PI * 2) * 0.06 : 0;
          maw.set(0.06 + 0.04 * smooth(0, 3, A.run));
          R.measure();
          return;
        }
        // ---- approach / wait / enter
        if (s.moving) ctx.walkCycle(h, s.walkPhase, 1); else ctx.idlePose(h, s.t);
        // drift off-centre while walking so the locked head has to turn (an inner offset: eased, never snapped)
        if (s.phase === 'approach') { R.off = 0.45 * clamp((s.z + 19) / 10, 0, 1) * clamp((-s.z - 2) / 4, 0, 1); h.root.position.x = R.off; }
        else R.slide(dt, null, 0.6);
        // at the door the body slowly turns away; the head does not
        if (s.phase === 'wait') bodyYaw = Math.min(2.4, bodyYaw + dt * 0.9);
        else if (s.phase === 'enter') bodyYaw = Math.max(0, bodyYaw - dt * 4);
        h.root.rotation.y = bodyYaw;
        const yaw = lock(s);
        if (Math.abs(yaw) > 1.4 && !cracked) { cracked = true; audio.crack(outer.position); }
        draw(s.phase === 'wait' && s.phaseT > 1.2 ? 1 : 0);
      },
      onPhase(p) {
        if (p === 'rejected') audio.later(() => audio.whisper(outer.position, 2.5), 1500);
        if (p === 'slam') A.tapT = 0;
        if (p === 'jumpscare') { audio.subtleTick(null, 6); audio.later(() => audio.subtleScream(1.0), 250); }
      },
    };
  },
});

export { css, clamp, smooth, damp, px, paint, openMouth, tornCheeks, voidEyes, bloodTears, makeMaw, makeGlints, makeClaws, rig, handsOnGlass, resetPose, wrap, scareClock, merged, tint, WIN_X, INK, BONE, SOCKET, OXBLOOD, OXDARK, BRUISE };
