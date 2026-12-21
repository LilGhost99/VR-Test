// Body-horror monsters (swarm agent A). Difficulty 1-2: wrong bodies, wrong movement.
import * as THREE from 'three';
import { monster } from './registry.js';

// Tapered 8-sided limb, top at y=0 running down to y=-1 (scale.y = length, scale.x/z = top radius).
const LIMB = new THREE.CylinderGeometry(1, 0.72, 1, 8, 2).translate(0, -0.5, 0);
// Rounded knuckle / joint
const BALL = new THREE.SphereGeometry(1, 8, 6);
// Hair strand: flat tapered ribbon hanging from y=0 to y=-1
const STRAND = new THREE.CylinderGeometry(1, 0.35, 1, 4, 3).translate(0, -0.5, 0);
// Neck ring
const RING = new THREE.TorusGeometry(1, 0.22, 5, 10).rotateX(Math.PI / 2);
function limb(m, r, len, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(LIMB, m); b.scale.set(r, len, r); b.position.set(x, y, z); return b;
}
function ball(m, r, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(BALL, m); b.scale.setScalar(r); b.position.set(x, y, z); return b;
}
const texCache = new Map();
/** Pale, veined dead skin painted on a canvas (PS2 style, crunchy texels). */
function deadSkin(ctx, hex) {
  if (!texCache.has(hex)) {
    texCache.set(hex, ctx.mat({ map: ctx.canvasTex(32, 64, (g, w, h) => {
      g.fillStyle = cssOf(hex); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { // mottling
        g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,30,35' : '230,225,215'},${0.05 + Math.random() * 0.08})`;
        g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 2, 2);
      }
      g.strokeStyle = 'rgba(60,40,70,0.35)'; g.lineWidth = 1; // veins
      for (let i = 0; i < 5; i++) {
        g.beginPath(); let x = Math.random() * w; g.moveTo(x, 0);
        for (let y = 0; y < h; y += 6) { x += (Math.random() - 0.5) * 5; g.lineTo(x, y); }
        g.stroke();
      }
      const sh = g.createLinearGradient(0, 0, w, 0); // baked side shading
      sh.addColorStop(0, 'rgba(0,0,0,0.3)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.3)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
    }) }));
  }
  return texCache.get(hex);
}
let hairMat = null;
function strandMat(ctx) {
  if (!hairMat) hairMat = ctx.mat({ map: ctx.canvasTex(16, 64, (g, w, h) => {
    g.fillStyle = '#0d0b0b'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) { g.fillStyle = `rgba(90,80,75,${Math.random() * 0.35})`; g.fillRect(x, 0, 1, h); }
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, h - 10, w, 10);
  }), side: THREE.DoubleSide });
  return hairMat;
}
const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const cssOf = (hex) => '#' + hex.toString(16).padStart(6, '0');

/** Paints a pale, dead face. o: { open 0..1 (mouth), eyes:'stare'|'black'|'white'|'tiny', tears } */
function deadFace(g, w, h, skinCss, o = {}, base) {
  // detailed PS2 human face first, then make it dead
  base(g, w, h, { skinCss, irisCss: '#2a2a2a', mouthCss: '#4a3a3e', age: 0.6 });
  g.fillStyle = 'rgba(150,160,150,0.28)'; g.fillRect(0, 0, w, h); // grey-green pallor
  g.fillStyle = 'rgba(40,30,45,0.25)'; g.fillRect(w / 2 - 12, 22, 4, 6); g.fillRect(w / 2 + 8, 22, 4, 6); // hollow cheeks
  // sunken sockets
  const so = g.createRadialGradient(0, 0, 0, 0, 0, 5);
  so.addColorStop(0, 'rgba(30,10,20,0.75)'); so.addColorStop(1, 'rgba(30,10,20,0)');
  for (const ex of [w / 2 - 6, w / 2 + 6]) { g.save(); g.translate(ex, 17); g.fillStyle = so; g.fillRect(-6, -6, 12, 12); g.restore(); }
  const e = o.eyes || 'stare';
  if (e === 'black') {
    g.fillStyle = '#000'; g.fillRect(w / 2 - 9, 15, 6, 4); g.fillRect(w / 2 + 3, 15, 6, 4);
  } else if (e === 'white') {
    g.fillStyle = '#efe9da'; g.fillRect(w / 2 - 9, 15, 6, 4); g.fillRect(w / 2 + 3, 15, 6, 4);
  } else {
    g.fillStyle = '#e6dfcf'; g.fillRect(w / 2 - 9, 15, 6, 4); g.fillRect(w / 2 + 3, 15, 6, 4);
    g.fillStyle = '#000';
    const s = e === 'tiny' ? 1 : 2;
    g.fillRect(w / 2 - 7, 16, s, s); g.fillRect(w / 2 + 5, 16, s, s);
  }
  if (o.tears) { g.fillStyle = '#3a0505'; g.fillRect(w / 2 - 7, 19, 1, 10); g.fillRect(w / 2 + 6, 19, 1, 12); }
  // nose
  g.fillStyle = 'rgba(40,20,20,0.45)'; g.fillRect(w / 2 - 1, 20, 2, 5);
  // mouth: from a line to a gaping void that runs off the chin
  const k = o.open || 0;
  const mw = 6 + k * 10, mh = 1 + k * 14, my = 28 + k * 2;
  g.fillStyle = '#120202'; g.fillRect(w / 2 - mw / 2, my - mh / 2, mw, mh);
  if (k > 0.4) {
    g.fillStyle = '#cfc6a6';
    for (let x = w / 2 - mw / 2; x < w / 2 + mw / 2; x += 2) g.fillRect(x, my - mh / 2, 1, 2);
    g.fillStyle = '#5a0a0a'; g.fillRect(w / 2 - 2, my + mh / 2 - 3, 4, 3); // tongue
  }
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

function stretchArm(arm, k) {
  arm.upper.scale.y = 0.3 * k; arm.upper.position.y = -0.15 * k;
  arm.elbow.position.y = -0.3 * k;
  arm.fore.scale.y = 0.27 * k; arm.fore.position.y = -0.135 * k;
  arm.hand.position.y = -0.32 * k;
}
function setNeck(h, L) {
  const nm = h.neck.children[0];
  nm.scale.y = L; nm.position.y = L / 2 - 0.01;
  h.head.position.y = L - 0.01;
}

// ------------------------------------------------------------------
// 1. THE REVERSED — walks backwards, face twisted round over its back.
// ------------------------------------------------------------------
monster({
  id: 'backwards',
  name: 'The Reversed',
  difficulty: 1,
  hint: 'It walked backwards. Its face was on the back of its head.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xa59a8e;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: rng.pick(['short', 'swoop', 'bob']), top: 'sweater', jacket: false, skirt: false, pantsStyle: 'jeans' }));
    h.body.rotation.y = Math.PI; // body faces away…
    h.head.rotation.y = Math.PI; // …but the face looks at you
    setNeck(h, 0.17);
    // raw twisted skin rings round the neck
    const twistM = ctx.mat({ color: 0x6a2622 });
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(RING, twistM); r.scale.set(0.05, 0.05, 0.05); r.position.y = 0.03 + i * 0.045;
      r.rotation.set(0.15 * (i - 1), i * 0.6, 0.1); h.neck.add(r);
    }
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'stare' });
    let crackT = 0, reach = 0;
    return {
      object: h.root, h, speed: 0.85, waitTime: 3.4,
      update(dt, s) {
        const P = s.phase;
        if (s.moving && P === 'approach') {
          // reverse the swing so it reads as stepping backwards
          for (const l of [h.legL, h.legR, h.armL, h.armR]) (l.hip || l.shoulder).rotation.x *= -1;
          h.head.rotation.z = Math.sin(s.t * 1.3) * 0.08;
          paint({ eyes: 'stare' });
        }
        if (P === 'wait' || P === 'enter' || P === 'rejected' || P === 'jumpscare') {
          reach = Math.min(1, reach + dt * (P === 'jumpscare' ? 4 : 0.55));
          const tw = Math.sin(s.t * 23) * 0.04 * reach;
          // lean backwards toward you, arms bend the wrong way and reach back
          const js = P === 'jumpscare';
          h.torso.rotation.x = js ? 0 : -0.25 * reach;
          h.neck.rotation.x = js ? 0 : 0.2 * reach;
          for (const [a, sg] of [[h.armL, 1], [h.armR, -1]]) {
            a.shoulder.rotation.x = (js ? 2.6 : 1.35) * reach + tw;
            a.shoulder.rotation.z = sg * 0.45 * reach;
            a.elbow.rotation.x = 1.3 * reach + tw * sg; // hyperextended: bends the wrong way
          }
          h.legL.knee.rotation.x = 0; h.legR.knee.rotation.x = 0;
          h.head.rotation.z = Math.sin(s.t * 9) * 0.1 * reach + (P === 'rejected' ? 0.4 : 0);
          crackT -= dt;
          if (crackT < 0 && reach < 1 && P === 'wait') { audio.crack(h.root.position); crackT = 0.6; }
          const open = P === 'jumpscare' ? 1 : P === 'rejected' ? 0.8 : Math.round(clamp01(s.phaseT / 3) * 4) / 4 * 0.6;
          paint({ eyes: P === 'jumpscare' ? 'white' : 'stare', open, tears: reach > 0.6 });
        }
        if (P === 'rejected') {
          // presses its face to the glass
          h.root.position.z = lerp(-1.75, -1.38, clamp01(s.phaseT * 1.5));
          h.torso.rotation.x = -0.65;
        }
      },
      onPhase(p) {
        if (p === 'wait') audio.whisper(h.root.position, 2.4);
        if (p === 'rejected') audio.growl(h.root.position, 1.2);
      },
    };
  },
});

// ------------------------------------------------------------------
// 2. THE TALL MAN — neck and arms keep growing; ducks and peeks in sideways.
// ------------------------------------------------------------------
monster({
  id: 'tall-man',
  name: 'The Tall Man',
  difficulty: 2,
  hint: 'Its neck was too long. It had to bend to look at you.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xb3a596;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: 'short', top: 'dress-shirt', shirt: 0xd0ccc2, jacket: 0x1f2124, jacketStyle: 'plain', pants: 0x1f2124, pantsStyle: 'slacks', skirt: false, female: false, height: 1.08, width: 0.9 }));
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'tiny' });
    let neckL = 0.1, armK = 1.3, bend = 0, crackT = 0;
    stretchArm(h.armL, armK); stretchArm(h.armR, armK);
    return {
      object: h.root, h, speed: 0.8, waitTime: 3.8,
      update(dt, s) {
        const P = s.phase;
        // grows as it gets close
        const grow = P === 'approach' ? clamp01((8 - s.dist) / 6) : 1;
        const targetNeck = 0.1 + grow * 0.55 + (P === 'jumpscare' ? 0.2 : 0);
        const prev = neckL;
        neckL = lerp(neckL, targetNeck, Math.min(1, dt * 1.5));
        setNeck(h, neckL);
        armK = 1.3 + grow * 0.45;
        stretchArm(h.armL, armK); stretchArm(h.armR, armK);
        crackT -= dt;
        if (neckL - prev > 0.002 && crackT < 0) { audio.crack(h.root.position); crackT = 0.9; }
        // arms hang limp, dragging fingertips
        h.armL.shoulder.rotation.x *= 0.3; h.armR.shoulder.rotation.x *= 0.3;
        h.armL.elbow.rotation.x = 0; h.armR.elbow.rotation.x = 0;
        if (P === 'approach') {
          h.head.rotation.z = Math.sin(s.t * 0.9) * 0.1;
          paint({ eyes: 'tiny' });
        } else {
          // duck under the frame and peek in sideways
          bend = P === 'jumpscare' ? Math.max(0, bend - dt * 6) : Math.min(1, bend + dt * 0.7);
          h.torso.rotation.x = 0.4 * bend;
          h.neck.rotation.x = 0.55 * bend;
          h.head.rotation.x = -0.75 * bend;
          h.head.rotation.z = (P === 'jumpscare' ? 0.6 : 1.25 * bend) + Math.sin(s.t * 17) * 0.05;
          h.legL.knee.rotation.x = 0.35 * bend; h.legR.knee.rotation.x = 0.35 * bend;
          h.hips.position.y = 0.95 - 0.08 * bend;
          // long arms reach for the door frame
          h.armL.shoulder.rotation.x = -1.2 * bend; h.armR.shoulder.rotation.x = -1.2 * bend;
          h.armL.shoulder.rotation.z = -0.5 * bend; h.armR.shoulder.rotation.z = 0.5 * bend;
          const open = P === 'jumpscare' ? 1 : P === 'rejected' ? 0.5 : Math.round(clamp01((s.phaseT - 1.5) / 2) * 3) / 3 * 0.5;
          paint({ eyes: P === 'jumpscare' ? 'black' : 'stare', open });
        }
        if (P === 'rejected') h.root.position.z = lerp(-1.75, -1.5, clamp01(s.phaseT));
      },
      onPhase(p) {
        if (p === 'wait') audio.breath(h.root.position);
        if (p === 'rejected') audio.growl(h.root.position, 1.6);
      },
    };
  },
});

// ------------------------------------------------------------------
// 3. THE CRAWLER — on all fours, stop-motion jerks, rises with cracking joints.
// ------------------------------------------------------------------
monster({
  id: 'crawler',
  name: 'The Crawler',
  difficulty: 1,
  hint: 'People do not crawl. Its head was upside down.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0x9c958c;
    const h = ctx.makeHumanoid(ctx.outfit(rng, {
      skin, hair: 0x0c0a0a, hairStyle: 'bald', top: 'sweater', shirt: 0x6f6a62, jacket: false, skirt: 0x2a2624, female: true, height: 0.96,
    }));
    const flip = new THREE.Group(); flip.position.y = 0.12;
    for (const c of h.head.children.slice()) { c.position.y -= 0.12; flip.add(c); }
    h.head.add(flip); flip.rotation.z = Math.PI; // upside down, always
    // matted black hair: a scalp cap plus long strands that always hang toward the floor
    const hm = strandMat(ctx);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hm);
    cap.scale.set(0.108, 0.134, 0.12); cap.rotation.x = -0.55; cap.position.set(0, 0.005, -0.005);
    flip.add(cap);
    const hairPivot = new THREE.Group(); hairPivot.position.set(0, 0.11, -0.02); flip.add(hairPivot);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const st = new THREE.Mesh(STRAND, hm);
      const len = rng.range(0.38, 0.62);
      st.scale.set(rng.range(0.018, 0.03), len, 0.012);
      st.position.set(Math.cos(a) * 0.085, 0, Math.sin(a) * 0.085);
      st.rotation.set(Math.sin(a) * 0.12, -a, Math.cos(a) * 0.12);
      hairPivot.add(st);
    }
    const _q = new THREE.Quaternion();
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'white' });
    let shownZ = -19, holdT = 0, rise = 0, crackT = 0, pose = 0;
    return {
      object: h.root, h, speed: 1.3, waitTime: 4.2, gait: 'custom',
      step(s) { if (rng.chance(0.25)) audio.crack(h.root.position); else audio.step(h.root.position, 0.15); },
      update(dt, s) {
        const P = s.phase;
        const o = h.root;
        // stop-motion: position and pose only update in bursts
        holdT -= dt;
        if (P === 'approach') {
          if (holdT < 0) {
            holdT = rng.chance(0.15) ? rng.range(0.5, 1.1) : rng.range(0.07, 0.16);
            shownZ = s.z; pose = s.walkPhase;
          }
          o.position.z = shownZ;
        }
        if (P === 'wait' || P === 'enter' || P === 'rejected' || P === 'jumpscare') {
          rise = Math.min(1, rise + dt * (P === 'jumpscare' ? 3 : 0.45));
          crackT -= dt;
          if (crackT < 0 && rise < 1) { audio.crack(o.position); crackT = rng.range(0.25, 0.6); }
        }
        // jerky rise: quantised steps
        const r = Math.floor(rise * 6) / 6;
        const ps = Math.sin(pose), pc = Math.cos(pose);
        // crawl pose (r=0) -> standing (r=1)
        h.hips.position.y = lerp(0.52, 0.95, r);
        h.torso.rotation.x = lerp(Math.PI / 2 - 0.15, 0.05, r);
        h.neck.rotation.x = lerp(-1.3, 0, r);
        h.head.rotation.x = lerp(0, -0.2, r);
        h.legL.hip.rotation.x = lerp(0.15 + ps * 0.3, 0, r);
        h.legR.hip.rotation.x = lerp(0.15 - ps * 0.3, 0, r);
        h.legL.knee.rotation.x = lerp(Math.PI / 2, 0, r);
        h.legR.knee.rotation.x = lerp(Math.PI / 2, 0, r);
        h.armL.shoulder.rotation.x = lerp(-Math.PI / 2 + 0.25 - ps * 0.35, -0.2, r);
        h.armR.shoulder.rotation.x = lerp(-Math.PI / 2 + 0.25 + ps * 0.35, -0.2, r);
        h.armL.elbow.rotation.x = lerp(Math.max(0, pc) * 0.5, 0.6, r); // standing: elbows bent backwards
        h.armR.elbow.rotation.x = lerp(Math.max(0, -pc) * 0.5, 0.6, r);
        h.armL.shoulder.rotation.z = lerp(-0.35, -0.15, r); h.armR.shoulder.rotation.z = lerp(0.35, 0.15, r);
        if (rise > 0) {
          const tw = (Math.sin(s.t * 31) > 0.7 ? 0.15 : 0) * (1 - r * 0.5);
          h.head.rotation.y = tw;
        }
        // strands hang world-down whatever the head is doing
        flip.updateWorldMatrix(true, false);
        flip.getWorldQuaternion(_q); hairPivot.quaternion.copy(_q.invert());
        hairPivot.rotation.z += Math.sin(s.t * 3) * 0.04;
        const open = P === 'jumpscare' ? 1 : P === 'rejected' ? 0.7 : r > 0.8 ? 0.4 : 0;
        paint({ eyes: P === 'jumpscare' ? 'black' : 'white', open });
        if (P === 'rejected') {
          h.root.position.z = lerp(-1.75, -1.4, clamp01(s.phaseT * 2));
          h.head.rotation.y = Math.sin(s.t * 20) * 0.2;
        }
      },
      onPhase(p) {
        if (p === 'wait') audio.giggle(h.root.position);
        if (p === 'rejected') audio.growl(h.root.position, 1.0);
      },
    };
  },
});

// ------------------------------------------------------------------
// 4. THE SPIDER — a second and third pair of arms folded behind its back.
// ------------------------------------------------------------------
monster({
  id: 'spider-arms',
  name: 'The Spider',
  difficulty: 2,
  hint: 'It kept its hands behind its back. It had too many of them.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xb09a88;
    const h = ctx.makeHumanoid(ctx.outfit(rng, { skin, hairStyle: rng.pick(['bob', 'short', 'swoop']), jacket: 0x3c3c3a, jacketStyle: 'work', skirt: false, width: 1.05 }));
    const skinM = h.mats.skin, sleeveM = h.mats.jacket || h.mats.shirt;
    const extra = [];
    // 2 extra pairs, hidden down the spine
    for (const [y, pair] of [[0.48, 0], [0.3, 1]]) {
      for (const side of [-1, 1]) {
        const sh = new THREE.Group(); sh.position.set(side * 0.06, y, -0.12); h.torso.add(sh);
        const len = 0.42 + pair * 0.06;
        const pale = deadSkin(ctx, 0xb4ab9f);
        sh.add(ball(pale, 0.03));
        sh.add(limb(pair ? pale : sleeveM, 0.028, len));
        const el = new THREE.Group(); el.position.y = -len; sh.add(el);
        el.add(ball(pale, 0.022));
        el.add(limb(pale, 0.021, len));
        const hand = new THREE.Group(); hand.position.y = -len; el.add(hand);
        const palm = ball(pale, 0.03, 0, -0.025, 0); palm.scale.set(0.028, 0.035, 0.014); hand.add(palm);
        const fingers = [];
        for (let f = 0; f < 4; f++) { // long jointed fingers
          const fg = new THREE.Group(); fg.position.set((f - 1.5) * 0.013, -0.05, 0); hand.add(fg);
          fg.add(limb(pale, 0.0065, 0.07));
          const tip = new THREE.Group(); tip.position.y = -0.07; tip.rotation.x = -0.5; fg.add(tip);
          tip.add(limb(pale, 0.005, 0.06));
          fingers.push(fg);
        }
        extra.push({ sh, el, hand, fingers, side, pair, seed: rng.range(0, 10) });
      }
    }
    const paint = facePainter(h, cssOf(skin), ctx);
    paint({ eyes: 'stare' });
    let unfold = 0, crackT = 0;
    return {
      object: h.root, h, speed: 1.0, waitTime: 3.4,
      update(dt, s) {
        const P = s.phase;
        // its own arms barely move: they are not what it uses
        h.armL.shoulder.rotation.x *= 0.2; h.armR.shoulder.rotation.x *= 0.2;
        if (P !== 'approach') unfold = Math.min(1, unfold + dt * (P === 'jumpscare' ? 4 : 0.6));
        crackT -= dt;
        if (unfold > 0 && unfold < 1 && crackT < 0) { audio.crack(h.root.position); crackT = 0.35; }
        for (const a of extra) {
          const tw = Math.sin(s.t * (14 + a.seed) + a.seed) * 0.12 * unfold;
          const ph = a.pair ? 0.25 : 0;
          // folded: hanging down the spine. unfolded: splayed out like legs, reaching forward
          const up = a.pair ? 1.7 : 2.6; // top pair rises over its head like spider legs
          a.sh.rotation.z = a.side * lerp(0.05, up, unfold) + tw;
          a.sh.rotation.x = lerp(0.1, -0.6 - ph, unfold);
          a.el.rotation.z = -a.side * lerp(0, a.pair ? 1.5 : 2.2, unfold) + tw * 0.7;
          a.el.rotation.x = lerp(-0.2, -0.6, unfold);
          for (let f = 0; f < 4; f++) a.fingers[f].rotation.x = Math.sin(s.t * 20 + f + a.seed) * 0.5 * unfold - 0.3 * unfold;
          if (P === 'jumpscare') a.sh.rotation.x = -1.4;
        }
        if (P !== 'approach') {
          h.head.rotation.z = Math.sin(s.t * 3) * 0.12 * unfold + 0.25 * unfold;
          h.torso.rotation.x = 0.12 * unfold;
        }
        const open = P === 'jumpscare' ? 1 : P === 'rejected' ? 0.6 : unfold > 0.9 ? 0.25 : 0;
        paint({ eyes: P === 'jumpscare' ? 'black' : 'stare', open });
        if (P === 'rejected') {
          h.root.position.z = lerp(-1.75, -1.45, clamp01(s.phaseT * 2));
          for (const a of extra) a.sh.rotation.x = -1.3 + Math.sin(s.t * 25 + a.seed) * 0.2; // scrabbling at the glass
        }
      },
      onPhase(p) {
        if (p === 'wait') audio.breath(h.root.position);
        if (p === 'rejected') { audio.crack(h.root.position); audio.knock(h.root.position, 8); }
      },
    };
  },
});
