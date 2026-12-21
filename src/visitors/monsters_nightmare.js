// Swarm pack C — NIGHTMARE TRANSFORMATIONS.
// Things that look almost right from the far end of the corridor, then come apart at the door.
import * as THREE from 'three';
import { monster } from './registry.js';
import { briefcase } from './kit.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
function faceCanvas(w = 32, h = 40) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { c, g: c.getContext('2d'), tex };
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
// During the jumpscare the engine puts the ROOT ~0.3 m in front of the camera. Hunched or leaning
// bodies push the head past that; slide the body back so `node` ends up where the root was.
function centerOnCamera(root, node, extra = 0) {
  root.updateMatrixWorld(true);
  node.getWorldPosition(_b);
  const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
  const ahead = (_b.x - root.position.x) * fx + (_b.z - root.position.z) * fz;
  root.translateZ(-ahead - extra);
}
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------------------
// OPEN FACE — a tired businessman. A thin seam runs down his face; at ~3 m the
// two halves of his head peel apart like petals around a ring of teeth.
// ---------------------------------------------------------------------------
monster({
  id: 'open-face',
  name: 'Open Face',
  difficulty: 2,
  hint: 'There was a seam down the middle of his face.',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xb59a88, skinCss = '#b59a88';
    const h = ctx.makeHumanoid(ctx.outfit(rng, {
      skin, shirt: 0xcfcac0, jacket: 0x2d2c30, pants: 0x2d2c30, hairStyle: 'bald', height: 1.02, width: 1.0,
    }));
    const tie = box(ctx.mat({ color: 0x3a1414 }), 0.04, 0.3, 0.01, 0, 0.42, 0.118); h.torso.add(tie);
    h.holdInHand('R', briefcase(0x2a1c12));
    h.skull.visible = false; h.face.mesh.visible = false;

    // our own face texture, split across two half-heads
    const F = faceCanvas();
    let lastSeam = -1;
    function paintFace(seam) { // seam 0..1
      const q = Math.round(seam * 10); if (q === lastSeam) return; lastSeam = q;
      const g = F.g, w = 32, hh = 40;
      ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: '#0c0806' });
      g.fillStyle = 'rgba(40,20,20,0.35)'; g.fillRect(w / 2 - 9, 19, 6, 2); g.fillRect(w / 2 + 3, 19, 6, 2); // eye bags
      if (seam > 0) {
        g.fillStyle = `rgba(90,10,10,${0.35 + seam * 0.65})`;
        g.fillRect(w / 2 - 1, 0, 1 + (seam > 0.5 ? 1 : 0), hh);
        for (let y = 2; y < hh; y += 5) if (seam > 0.3) g.fillRect(w / 2 - 1 + ((y / 5) % 2 ? 1 : -1), y, 1, 2 + seam * 3); // drips
      }
      F.tex.needsUpdate = true;
    }
    paintFace(0);
    const skinM = ctx.mat({ color: skin });
    const hairM = ctx.mat({ color: 0x1a1512 });
    const faceM = ctx.mat({ map: F.tex });
    const fleshM = ctx.flat({ color: 0x5a0a0a });
    const gumM = ctx.flat({ color: 0x8a1c1c });
    const toothM = ctx.flat({ color: 0xd8cfae });
    const voidM = ctx.flat({ color: 0x0a0000 });

    const halves = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(0.1 * side, 0.0, 0); h.head.add(pivot);
      const inner = -0.05 * side; // half centre relative to pivot
      pivot.add(box(skinM, 0.1, 0.25, 0.22, inner, 0.12, 0));
      pivot.add(box(hairM, 0.105, 0.05, 0.235, inner, 0.265, -0.005));
      pivot.add(box(hairM, 0.105, 0.2, 0.03, inner, 0.17, -0.115));
      const geo = new THREE.PlaneGeometry(0.1, 0.25);
      const uv = geo.attributes.uv;
      const u0 = side < 0 ? 0 : 0.5, u1 = side < 0 ? 0.5 : 1;
      uv.setX(0, u0); uv.setX(1, u1); uv.setX(2, u0); uv.setX(3, u1);
      const fm = new THREE.Mesh(geo, faceM); fm.position.set(inner, 0.12, 0.1105); pivot.add(fm);
      // raw inner cut surface + a row of teeth along the edge
      const cutX = -0.1 * side + 0.002 * side;
      pivot.add(box(fleshM, 0.004, 0.24, 0.21, cutX, 0.12, 0));
      for (let i = 0; i < 6; i++) {
        pivot.add(box(toothM, 0.02, 0.018, 0.014, cutX - 0.008 * side, 0.03 + i * 0.038, 0.1 - (i % 2) * 0.01));
      }
      halves.push(pivot);
    }
    // the maw hidden between the halves: a dark throat ringed with teeth
    const maw = new THREE.Group(); maw.position.set(0, 0.12, 0); h.head.add(maw);
    maw.add(box(voidM, 0.11, 0.2, 0.16, 0, 0, -0.01));
    maw.add(box(gumM, 0.13, 0.22, 0.02, 0, 0, 0.07));
    const ring = new THREE.Group(); ring.position.z = 0.085; maw.add(ring);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const t = box(toothM, 0.014, 0.035, 0.03, Math.cos(a) * 0.05, Math.sin(a) * 0.075, 0);
      t.rotation.z = a + Math.PI / 2; ring.add(t);
    }
    maw.scale.setScalar(0.3); maw.visible = false;

    let open = 0, opened = false, bangT = 0;
    function setOpen(k, t) {
      const e = ease(k);
      halves[0].rotation.z = e * 1.15 + (e > 0.5 ? Math.sin(t * 23) * 0.03 : 0);
      halves[1].rotation.z = -e * 1.15 - (e > 0.5 ? Math.sin(t * 19) * 0.03 : 0);
      halves[0].rotation.y = -e * 0.35; halves[1].rotation.y = e * 0.35;
      maw.visible = e > 0.02;
      maw.scale.setScalar(0.3 + e * 0.8);
      ring.rotation.z = t * 1.5 * e; // the teeth slowly churn
    }
    return {
      object: h.root, h, speed: 1.05, waitTime: 2.6,
      update(dt, s) {
        h.armR.shoulder.rotation.x *= 0.3;
        if (s.phase === 'approach') paintFace(Math.max(0, Math.min(1, (8 - s.dist) / 5)));
        const triggered = s.dist < 3.3 || s.phase !== 'approach';
        if (triggered && s.phase !== 'inside') {
          if (!opened) { opened = true; audio.crack(h.root.position); audio.growl(h.root.position, 2.2); }
          open = Math.min(1, open + dt * (s.phase === 'jumpscare' ? 4 : 0.8));
        }
        setOpen(open, s.t);
        if (opened) { h.head.rotation.x = -0.15 * open; h.armL.shoulder.rotation.z = -0.1 - open * 0.25; }
        if (s.phase === 'rejected') {
          bangT -= dt;
          if (bangT < 0 && s.phaseT > 1.3 && s.phaseT < 6) { bangT = 0.7; audio.bang(h.root.position); }
          h.armL.shoulder.rotation.x = -1.4 + Math.sin(s.phaseT * 9) * 0.3;
        }
        if (s.phase === 'jumpscare') {
          h.armL.shoulder.rotation.x = -1.6; h.armR.shoulder.rotation.x = -1.6;
          h.head.rotation.x = -0.4;
          centerOnCamera(h.root, maw, 0.12);
        }
      },
    };
  },
});

// ---------------------------------------------------------------------------
// THE BUTCHER — far too big, pale mask, stained apron, a cleaver dragging on the floor.
// ---------------------------------------------------------------------------
monster({
  id: 'butcher',
  name: 'The Butcher',
  difficulty: 1,
  hint: 'Nobody human is that big. Or drags a cleaver.',
  build(ctx) {
    const { rng, audio } = ctx;
    const h = ctx.makeHumanoid({
      seed: rng.int(1, 9999), skin: 0x8f7f72, shirt: 0x3c3e36, pants: 0x26231e, shoes: 0x120f0c,
      hairStyle: 'bald', height: 1.25, width: 1.42,
      face: (g, w, hh) => {
        // pale hockey mask with breathing holes and black eye slits
        g.fillStyle = '#2a201a'; g.fillRect(0, 0, w, hh);
        g.fillStyle = '#d6d0bc'; g.fillRect(2, 1, w - 4, hh - 3);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(2, hh - 10, w - 4, 7); g.fillRect(2, 1, 3, hh - 3); g.fillRect(w - 5, 1, 3, hh - 3);
        g.fillStyle = '#000';
        g.fillRect(6, 13, 7, 4); g.fillRect(w - 13, 13, 7, 4);
        g.fillStyle = '#7a0000'; g.fillRect(9, 14, 1, 1); g.fillRect(w - 10, 14, 1, 1);
        g.fillStyle = '#111';
        for (const [x, y] of [[16, 8], [12, 23], [20, 23], [16, 27], [10, 30], [22, 30], [14, 33], [18, 33], [16, 20]]) g.fillRect(x - 1, y, 2, 2);
        g.fillStyle = '#8a1010'; // red chevrons like a goalie mask
        g.fillRect(4, 6, 5, 1); g.fillRect(w - 9, 6, 5, 1); g.fillRect(5, 7, 3, 1); g.fillRect(w - 8, 7, 3, 1);
        g.fillStyle = 'rgba(110,10,10,0.7)'; g.fillRect(21, 15, 2, 14); g.fillRect(8, 26, 3, 6); // blood
      },
    });
    // hood/back of the head: dirty burlap
    const hoodM = ctx.mat({ color: 0x3a3226 });
    h.head.add(box(hoodM, 0.22, 0.27, 0.2, 0, 0.13, -0.02));
    h.head.add(box(ctx.mat({ color: 0x5a4a3a }), 0.025, 0.01, 0.26, -0.11, 0.2, 0)); // mask strap
    h.head.add(box(ctx.mat({ color: 0x5a4a3a }), 0.025, 0.01, 0.26, 0.11, 0.2, 0));
    // stained apron
    const apronTex = ctx.canvasTex(24, 40, (g, w, hh) => {
      g.fillStyle = '#9b958a'; g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = rng.chance(0.7) ? 'rgba(90,5,5,0.7)' : 'rgba(40,0,0,0.8)';
        const x = rng.int(0, w), y = rng.int(0, hh); g.fillRect(x, y, rng.int(1, 4), rng.int(1, 6));
      }
      g.fillStyle = 'rgba(70,0,0,0.85)'; for (let x = 2; x < w; x += 4) g.fillRect(x, hh - rng.int(6, 16), 2, 16);
    });
    const apronM = ctx.mat({ map: apronTex });
    h.torso.add(box(apronM, 0.34, 0.44, 0.01, 0, 0.3, 0.115));
    h.hips.add(box(apronM, 0.36, 0.5, 0.01, 0, -0.24, 0.115));
    h.torso.add(box(ctx.mat({ color: 0x2a2520 }), 0.02, 0.25, 0.01, -0.12, 0.62, 0.112));
    h.torso.add(box(ctx.mat({ color: 0x2a2520 }), 0.02, 0.25, 0.01, 0.12, 0.62, 0.112));
    // hunched shoulders
    h.torso.add(box(h.mats.shirt, 0.3, 0.12, 0.2, 0, 0.6, -0.04));
    // cleaver in right hand, blade towards the floor
    const cleaver = new THREE.Group();
    cleaver.add(box(ctx.mat({ color: 0x2b1a10 }), 0.03, 0.12, 0.03, 0, -0.03, 0));
    const bladeTex = ctx.canvasTex(16, 24, (g, w, hh) => {
      g.fillStyle = '#7a7d80'; g.fillRect(0, 0, w, hh);
      g.fillStyle = '#b8bcc0'; g.fillRect(0, hh - 3, w, 3);
      for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(100,0,0,0.75)'; g.fillRect(rng.int(0, w), rng.int(0, hh), rng.int(1, 3), rng.int(1, 4)); }
      g.fillStyle = '#111'; g.fillRect(3, 3, 2, 2);
    });
    const blade = box(ctx.mat({ map: bladeTex }), 0.012, 0.28, 0.14, 0, -0.22, 0.05);
    cleaver.add(blade);
    h.holdInHand('R', cleaver);
    cleaver.position.y += 0.05;

    let breathT = 1, bangT = 0, scrapeT = 0;
    const scrape = (p) => {
      if (!audio.ready) return;
      const out = audio.at(p, 0.55);
      const c = audio.ctx, t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = audio.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 8;
      f.frequency.setValueAtTime(2600 + Math.random() * 900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.5);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + 0.6);
    };
    return {
      object: h.root, h, speed: 0.62, waitTime: 1.8,
      step(s) { audio.step(h.root.position, 1); if (Math.floor(s.walkPhase / Math.PI) % 2 === 0) scrape(h.root.position); },
      update(dt, s) {
        h.torso.rotation.x = 0.28; h.head.rotation.x = -0.22; // hunched, staring up from under its brow
        h.armR.shoulder.rotation.x = 0.25; h.armR.elbow.rotation.x = 0;
        h.armR.shoulder.rotation.z = 0.25;
        h.armL.shoulder.rotation.z = -0.25;
        if (s.phase === 'approach' && s.moving) h.root.rotation.z = Math.sin(s.walkPhase) * 0.05; // lumbering sway
        else h.root.rotation.z *= 0.9;
        breathT -= dt;
        if (breathT < 0 && s.dist < 8) { breathT = 2.4; audio.breath(h.head.getWorldPosition(new THREE.Vector3())); }
        if (s.phase === 'wait') { // tilts its head, studying you through the glass
          h.head.rotation.z = Math.sin(s.phaseT * 1.3) * 0.25;
          scrapeT -= dt; if (scrapeT < 0) { scrapeT = 0.9; scrape(h.root.position); }
        }
        if (s.phase === 'rejected') {
          const a = s.phaseT * 4;
          h.armR.shoulder.rotation.x = -2.6 + Math.max(0, Math.sin(a)) * 1.6; // chopping the door
          bangT -= dt;
          if (bangT < 0 && s.phaseT > 1.2 && s.phaseT < 7) { bangT = Math.PI / 4; audio.bang(h.root.position); }
        }
        if (s.phase === 'jumpscare') {
          h.armR.shoulder.rotation.x = -3.0; h.armR.elbow.rotation.x = -0.6;
          h.armL.shoulder.rotation.x = -1.2;
          h.torso.rotation.x = 0.4;
          centerOnCamera(h.root, h.skull, 0.05);
        }
      },
      onPhase(p) {
        if (p === 'wait') audio.growl(h.root.position, 2.4);
        if (p === 'rejected') setTimeout(() => audio.growl(h.root.position, 2), 900);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// NECK SNAP — an office worker. A tiny twitch on the way. At the door her
// neck cracks sideways, stretches, and the head keeps turning upside down.
// ---------------------------------------------------------------------------
monster({
  id: 'neck-snap',
  name: 'Neck Snap',
  difficulty: 2,
  hint: 'Her head twitched before she reached you.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng, {
      skin: 0xcfae98, hair: 0x15100d, hairStyle: rng.pick(['bob', 'long']), shirt: 0xd9d3c6, jacket: 0x4a3328,
      skirt: 0x3a2a2a, pants: 0x3a2a2a, height: 0.95,
    });
    const h = ctx.makeHumanoid(o);
    const skinCss = '#cfae98';
    let lastK = -1;
    function paint(k) { // 0 normal .. 1 eyes rolled back, jaw hanging
      const q = Math.round(k * 8); if (q === lastK) return; lastK = q;
      const kk = q / 8;
      h.face.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: '#140c08', mouthCss: '#7a3a36' });
        if (kk > 0) {
          // pupils roll up out of sight
          g.fillStyle = '#ece6dc'; g.fillRect(w / 2 - 8, 16, 5, 3); g.fillRect(w / 2 + 3, 16, 5, 3);
          if (kk < 0.5) { g.fillStyle = '#140c08'; g.fillRect(w / 2 - 7, 16, 2, 1); g.fillRect(w / 2 + 4, 16, 2, 1); }
          g.fillStyle = 'rgba(150,40,40,0.8)'; g.fillRect(w / 2 - 8, 18, 1, 1); g.fillRect(w / 2 + 7, 18, 1, 1);
          // jaw hangs open
          const mh = 1 + kk * 9;
          g.fillStyle = '#1a0505'; g.fillRect(w / 2 - 3, 28, 6, mh);
          g.fillStyle = '#d8d0b0'; g.fillRect(w / 2 - 3, 28, 6, 1);
          g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 6);
        }
      });
    }
    paint(0);
    let twitchT = rng.range(1, 2), twitch = 0, cracked = false, crackT = 0;
    const neckMesh = h.neck.children[0];
    return {
      object: h.root, h, speed: 1.0, waitTime: 4.2,
      update(dt, s) {
        // the tell: little twitches on the approach
        twitchT -= dt;
        if (s.phase === 'approach' && twitchT < 0 && s.dist < 13) {
          twitchT = rng.range(1.2, 2.6); twitch = 0.18;
          if (s.dist < 7) audio.crack(h.head.getWorldPosition(new THREE.Vector3()));
        }
        twitch *= Math.pow(0.0005, dt);
        let tilt = (twitch > 0.01 ? Math.sin(s.t * 60) * twitch : 0);
        let stretch = 1, k = 0;
        if (s.phase === 'wait' || s.phase === 'enter' || s.phase === 'rejected' || s.phase === 'jumpscare') {
          const pt = s.phase === 'wait' ? s.phaseT : 4 + s.phaseT;
          if (pt > 0.7 && !cracked) { cracked = true; audio.crack(h.root.position); audio.crack(h.root.position); crackT = 0; }
          if (cracked) {
            crackT += dt;
            const snap = ease(crackT / 0.15) * 1.65;                // violent snap to ~95°
            const roll = Math.max(0, crackT - 0.9) * 0.45;          // then the slow turn upside down
            tilt = Math.min(Math.PI, snap + roll) + Math.sin(s.t * 31) * 0.02;
            stretch = 1 + Math.min(1.8, crackT * 0.7);
            k = Math.min(1, crackT * 0.9);
            if (Math.random() < dt * 1.2) audio.crack(h.root.position);
          }
        }
        if (s.phase === 'jumpscare') { tilt = Math.PI; stretch = 2.8; k = 1; }
        h.neck.rotation.z = tilt * 0.35;
        h.head.rotation.z = tilt * 0.65;
        neckMesh.scale.y = 0.1 * stretch; neckMesh.position.y = 0.04 * stretch;
        h.head.position.y = 0.09 * stretch;
        paint(k);
        if (cracked) { h.armL.shoulder.rotation.z = -0.15 - k * 0.2; h.armR.shoulder.rotation.z = 0.15 + k * 0.2; }
        if (s.phase === 'rejected' && s.phaseT > 1.3) { // face pressed to the glass, arms clawing
          h.armL.shoulder.rotation.x = -1.7 + Math.sin(s.phaseT * 12) * 0.2;
          h.armR.shoulder.rotation.x = -1.7 + Math.cos(s.phaseT * 11) * 0.2;
        }
        if (s.phase === 'jumpscare') {
          h.armL.shoulder.rotation.x = -0.9; h.armR.shoulder.rotation.x = -0.9;
          h.root.translateZ(-0.12);
          // the engine aims the head *pivot* at eye level; lift so the upside-down face is there instead
          h.root.updateMatrixWorld(true);
          h.head.getWorldPosition(_a); h.skull.getWorldPosition(_b);
          h.root.position.y += (_a.y + 0.12) - _b.y;
        }
      },
      onPhase(p) {
        if (p === 'rejected') { audio.whisper(h.root.position, 2.5); setTimeout(() => audio.knock(h.root.position, 6), 1500); }
        if (p === 'wait') audio.breath(h.root.position);
      },
    };
  },
});

// ---------------------------------------------------------------------------
// THE RIDER — a worn-out person. Something pale is clinging to their back:
// long fingers hooked over the shoulders, a second face peeking over their head.
// ---------------------------------------------------------------------------
monster({
  id: 'rider',
  name: 'The Rider',
  difficulty: 3,
  hint: 'Look at the shoulders. Something was riding on its back.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng, { hairStyle: rng.pick(['short', 'bob']), jacket: rng.pick([0x2b2f38, 0x3c3c3a, 0x55483a]), skirt: false });
    const h = ctx.makeHumanoid(o);
    const skinCss = '#' + o.skin.toString(16).padStart(6, '0');
    // the host: exhausted, staring through you
    h.face.draw((g, w, hh) => {
      ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: '#0b0806' });
      g.fillStyle = 'rgba(30,10,30,0.45)'; g.fillRect(w / 2 - 9, 19, 6, 3); g.fillRect(w / 2 + 3, 19, 6, 3);
      g.fillStyle = '#4a2a28'; g.fillRect(w / 2 - 3, 29, 6, 2);
    });
    const paleM = ctx.mat({ color: 0xc8c4bc });
    const paleDark = ctx.mat({ color: 0x9a958c });
    const rider = new THREE.Group(); h.torso.add(rider);
    // body hunched behind the host
    rider.add(box(paleM, 0.3, 0.5, 0.16, 0, 0.45, -0.21));
    rider.add(box(paleDark, 0.04, 0.42, 0.02, 0, 0.45, -0.3)); // spine ridge
    // its head, rising above the host's
    const rHead = new THREE.Group(); rHead.position.set(0, 0.95, -0.13); rider.add(rHead);
    const F = faceCanvas(32, 40);
    let lastK = -1;
    function paintRider(k) {
      const q = Math.round(k * 6); if (q === lastK) return; lastK = q; const kk = q / 6;
      const g = F.g, w = 32, hh = 40;
      g.fillStyle = '#c8c4bc'; g.fillRect(0, 0, w, hh);
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, 3, hh); g.fillRect(w - 3, 0, 3, hh);
      g.fillStyle = '#000';
      const ew = 5 + kk * 2;
      g.fillRect(w / 2 - 4 - ew, 12, ew, 6 + kk * 2); g.fillRect(w / 2 + 4, 12, ew, 6 + kk * 2);
      g.fillStyle = '#fff'; g.fillRect(w / 2 - 6, 14, 1, 1); g.fillRect(w / 2 + 6, 14, 1, 1);
      const mh = 2 + kk * 14;
      g.fillStyle = '#0d0000'; g.fillRect(w / 2 - 3 - kk * 4, 26, 6 + kk * 8, mh);
      if (kk > 0.3) { g.fillStyle = '#d8d0b0'; for (let x = w / 2 - 3 - kk * 4; x < w / 2 + 3 + kk * 4; x += 2) { g.fillRect(x, 26, 1, 2); g.fillRect(x, 26 + mh - 2, 1, 2); } }
      F.tex.needsUpdate = true;
    }
    paintRider(0);
    rHead.add(box(paleM, 0.19, 0.24, 0.2, 0, 0, 0));
    const rFace = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.24), ctx.mat({ map: F.tex }));
    rFace.position.z = 0.101; rHead.add(rFace);
    rHead.add(box(ctx.mat({ color: 0x0c0a09 }), 0.2, 0.03, 0.2, 0, 0.125, -0.02)); // thin black hair
    rHead.add(box(ctx.mat({ color: 0x0c0a09 }), 0.2, 0.3, 0.03, 0, -0.05, -0.1));
    // long arms over the shoulders ending in long fingers down the chest
    const fingers = [];
    for (const side of [-1, 1]) {
      rider.add(box(paleM, 0.07, 0.07, 0.34, side * 0.14, 0.62, -0.05)); // forearm over the shoulder
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Group(); f.position.set(side * (0.09 + i * 0.022), 0.62, 0.115); rider.add(f);
        const len = 0.16 + (i === 1 || i === 2 ? 0.05 : 0);
        const seg = box(paleM, 0.014, len, 0.014, 0, -len / 2, 0); f.add(seg);
        const nail = box(ctx.mat({ color: 0x3a3028 }), 0.016, 0.02, 0.016, 0, -len, 0); f.add(nail);
        f.userData.base = 0.05 + i * 0.03 * side;
        fingers.push(f);
      }
    }
    // a leg wrapped around the host's waist
    for (const side of [-1, 1]) {
      const leg = box(paleM, 0.07, 0.07, 0.28, side * 0.21, 0.03, -0.06); leg.rotation.y = side * 0.25; rider.add(leg);
    }
    let rise = 0, whisperT = 2, bangT = 0;
    return {
      object: h.root, h, speed: 0.9, waitTime: 3.0,
      update(dt, s) {
        h.torso.rotation.x = 0.12; // stooped under the weight
        h.head.rotation.x = 0.05;
        let target = 0;
        if (s.phase === 'wait') target = Math.min(1, s.phaseT / 2.5) * 0.45;
        if (s.phase === 'enter') target = 0.6;
        if (s.phase === 'rejected') target = 1;
        if (s.phase === 'jumpscare') target = 1.4;
        rise += (target - rise) * Math.min(1, dt * 3);
        rHead.position.y = 0.95 + rise * 0.16;
        rHead.position.z = -0.13 + Math.min(0.2, Math.max(0, rise - 0.6) * 0.5); // leans forward over the host
        rHead.rotation.z = Math.sin(s.t * 0.9) * 0.08 + (s.phase === 'wait' ? Math.sin(s.t * 13) * 0.02 : 0);
        rHead.rotation.x = Math.max(0, rise - 0.5) * 0.6;
        paintRider(Math.min(1, rise));
        for (const f of fingers) f.rotation.x = -0.1 + Math.sin(s.t * 2.3 + f.userData.base * 20) * 0.08 * (s.dist < 4 ? 2 : 1);
        whisperT -= dt;
        if (whisperT < 0 && s.dist < 6) { whisperT = 2.2; audio.whisper(rHead.getWorldPosition(new THREE.Vector3()), 1.2); }
        if (s.phase === 'rejected') {
          bangT -= dt;
          if (bangT < 0 && s.phaseT > 1.3 && s.phaseT < 5) { bangT = 0.9; audio.knock(h.root.position, 2); }
          h.armL.shoulder.rotation.x = -1.2; // the host knocks politely while it screams
        }
        if (s.phase === 'jumpscare') {
          h.head.rotation.x = 0.7; h.armL.shoulder.rotation.z = -0.3; h.armR.shoulder.rotation.z = 0.3;
          // put the RIDER's face at eye level, not the host's
          h.root.updateMatrixWorld(true);
          h.head.getWorldPosition(_a); rHead.getWorldPosition(_b);
          h.root.position.y += (_a.y + 0.12) - _b.y;
          h.root.translateZ(-0.24); // its face is ahead of the host's: keep it out of the camera
        }
      },
      onPhase(p) {
        if (p === 'rejected') setTimeout(() => audio.growl(h.root.position, 1.8), 600);
        if (p === 'jumpscare') audio.giggle(h.root.position);
      },
    };
  },
});
