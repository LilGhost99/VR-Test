// Swarm pack D: eight varied, genuinely human visitors. Several are red herrings
// (they look or move a bit wrong) but they blink, breathe and make human sounds.
import { human } from './registry.js';

const hexCss = (n) => '#' + n.toString(16).padStart(6, '0');
let G = null; // shared geometry, created once
function geo(THREE) {
  if (!G) G = { box: new THREE.BoxGeometry(1, 1, 1) };
  return G;
}
function part(ctx, material, w, h, d, x = 0, y = 0, z = 0) {
  const m = new ctx.THREE.Mesh(geo(ctx.THREE).box, material);
  m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}

/**
 * Face controller: repaints only when blink/mood changes.
 * extras(g, w, h, mood) paints on top of the base human face.
 */
function faceCtl(ctx, h, opts, extras = null, faceOpts = {}) {
  const skinCss = hexCss(opts.skin ?? 0xb89a86);
  const rng = ctx.rng;
  let closed = false, mood = 'normal', half = !!faceOpts.half, t = rng.range(0.5, 3);
  let dirty = true;
  const paint = () => h.face.draw((g, w, hh) => {
    ctx.drawHumanFace(g, w, hh, { skinCss, ...faceOpts });
    const ey = faceOpts.eyeY ?? 17, ex = faceOpts.eyeSpread ?? 6;
    if (mood === 'sad') { // brows tilt up in the middle, mouth corners down
      g.fillStyle = faceOpts.browCss || '#2a1d16';
      g.fillRect(w / 2 - ex - 1, ey - 5, 3, 1); g.fillRect(w / 2 + ex - 2, ey - 5, 3, 1);
      g.fillStyle = skinCss; g.fillRect(w / 2 - 4, ey + 12, 8, 1);
      g.fillStyle = faceOpts.mouthCss || '#6d3a34';
      g.fillRect(w / 2 - 3, ey + 12, 6, 1); g.fillRect(w / 2 - 5, ey + 13, 2, 1); g.fillRect(w / 2 + 3, ey + 13, 2, 1);
    }
    if (extras) extras(g, w, hh, mood);
    const lid = 'rgba(90,55,42,0.95)';
    if (closed) { g.fillStyle = lid; g.fillRect(w / 2 - ex - 2, ey - 1, 5, 3); g.fillRect(w / 2 + ex - 3, ey - 1, 5, 3); }
    else if (half) { g.fillStyle = lid; g.fillRect(w / 2 - ex - 2, ey - 1, 5, 2); g.fillRect(w / 2 + ex - 3, ey - 1, 5, 2); }
  });
  return {
    setMood(m) { if (m !== mood) { mood = m; dirty = true; } },
    update(dt) {
      t -= dt;
      if (t < 0) { closed = !closed; t = closed ? 0.11 : rng.range(1.8, 4.5); dirty = true; }
      if (dirty) { dirty = false; paint(); }
    },
  };
}

/** Small natural head movement while waiting at the door. */
function doorLook(h, s, k = 1) {
  h.head.rotation.y = (Math.sin(s.phaseT * 0.9) * 0.18 + Math.sin(s.phaseT * 2.3) * 0.04) * k;
  h.head.rotation.x = Math.sin(s.phaseT * 0.6) * 0.05 * k;
}

function sadOnReject(ctx, h, fc, p) {
  if (p === 'rejected') {
    fc.setMood('sad');
    ctx.audio.later(() => ctx.audio.whisper(h.root.position, 0.9), 2200);
  }
  if (p === 'inside' || p === 'leaving') fc.setMood('normal');
}

// 1. Schoolgirl -------------------------------------------------------------
human({
  id: 'schoolgirl',
  name: 'Schoolgirl',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xd8b8a0, hair: 0x231a14, hairStyle: 'bob', shirt: 0xd8d4cc,
      jacket: 0x5a3a30, skirt: 0x3a2a30, pants: 0x3a2a30, shoes: 0x1a1210, height: 0.9, width: 0.92 };
    const h = ctx.makeHumanoid(o);
    // bag strap across the chest + bag
    const strap = part(ctx, ctx.mat({ color: 0x2a1d16 }), 0.03, 0.62, 0.01, 0, 0.32, 0.118);
    strap.rotation.z = 0.7; h.torso.add(strap);
    h.torso.add(part(ctx, ctx.mat({ color: 0x3a2a22 }), 0.24, 0.18, 0.08, 0.2, 0.05, 0.08));
    const fc = faceCtl(ctx, h, o, (g, w) => { g.fillStyle = 'rgba(190,90,90,0.25)'; g.fillRect(6, 22, 4, 2); g.fillRect(w - 10, 22, 4, 2); },
      { mouthCss: '#8a4a48' });
    return {
      object: h.root, h, speed: 1.0, waitTime: 2.8,
      update(dt, s) {
        fc.update(dt);
        h.armR.shoulder.rotation.x = -0.25; h.armR.elbow.rotation.x = -0.9; // holding strap
        if (s.phase === 'wait') { // shy: looks down, glances up
          h.head.rotation.x = 0.28 - (Math.sin(s.phaseT * 1.1) > 0.6 ? 0.3 : 0);
          h.head.rotation.y = Math.sin(s.phaseT * 0.7) * 0.1;
        }
        if (s.phase === 'rejected') h.head.rotation.x = 0.35;
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
      step() { ctx.audio.step(h.root.position, 0.2); },
    };
  },
});

// 2. Construction worker ---------------------------------------------------------
human({
  id: 'worker',
  name: 'Construction worker',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xa47e66, hair: 0x231a14, hairStyle: 'helmet', shirt: 0x8a8170,
      jacket: 0x55483a, pants: 0x3d3a35, shoes: 0x2a1d10, height: 1.04, width: 1.1 };
    const h = ctx.makeHumanoid(o);
    const vis = ctx.flat({ color: 0xb8c43a });
    h.torso.add(part(ctx, vis, 0.385, 0.03, 0.225, 0, 0.2, 0));
    h.torso.add(part(ctx, vis, 0.385, 0.03, 0.225, 0, 0.42, 0));
    const fc = faceCtl(ctx, h, o, (g, w, hh) => { // stubble + dirt
      g.fillStyle = 'rgba(40,28,20,0.45)'; g.fillRect(5, 26, w - 10, hh - 27);
      g.fillStyle = 'rgba(30,25,20,0.3)'; g.fillRect(4, 8, 5, 3);
    }, { browCss: '#1a120c' });
    return {
      object: h.root, h, speed: 1.15, waitTime: 2.2,
      update(dt, s) {
        fc.update(dt);
        if (s.phase === 'wait') { doorLook(h, s, 0.7); h.armL.shoulder.rotation.x = -0.1; }
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
      step() { ctx.audio.step(h.root.position, 0.85); },
    };
  },
});

// 3. Woman in a navy hoodie with a backpack --------------------------------------
human({
  id: 'hoodie',
  name: 'Woman in a hoodie',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xc9a48c, hair: 0x1a1412, hairStyle: 'long', shirt: 0x1f2a3e,
      jacket: 0x1f2a3e, pants: 0x3a3e48, shoes: 0xb0aca4, height: 0.95 };
    const h = ctx.makeHumanoid(o);
    const navy = ctx.mat({ color: 0x1c2638 });
    h.torso.add(part(ctx, navy, 0.3, 0.12, 0.1, 0, 0.6, -0.12)); // hood bunched behind the neck
    h.torso.add(part(ctx, ctx.mat({ color: 0x2f2a26 }), 0.3, 0.38, 0.14, 0, 0.32, -0.18)); // backpack
    h.torso.add(part(ctx, ctx.mat({ color: 0x8a8070 }), 0.02, 0.18, 0.01, -0.04, 0.4, 0.117)); // drawstrings
    h.torso.add(part(ctx, ctx.mat({ color: 0x8a8070 }), 0.02, 0.18, 0.01, 0.04, 0.4, 0.117));
    const fc = faceCtl(ctx, h, o);
    return {
      object: h.root, h, speed: 1.15, waitTime: 2.4,
      update(dt, s) {
        fc.update(dt);
        // hands in the front pocket
        h.armL.shoulder.rotation.x = -0.35; h.armR.shoulder.rotation.x = -0.35;
        h.armL.elbow.rotation.x = -0.9; h.armR.elbow.rotation.x = -0.9;
        h.armL.shoulder.rotation.z = 0.25; h.armR.shoulder.rotation.z = -0.25;
        if (s.phase === 'wait') doorLook(h, s);
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
    };
  },
});

// 4. Old man with a cane (red herring: hunched, limping, slow) ---------------------
human({
  id: 'old-man',
  name: 'Old man with a cane',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xbfa08a, hair: 0x9a958e, hairStyle: 'short', shirt: 0x8a8170,
      jacket: 0x4a4038, pants: 0x3a3328, shoes: 0x1a1410, height: 0.93 };
    const h = ctx.makeHumanoid(o);
    const cane = part(ctx, ctx.mat({ color: 0x3a2616 }), 0.03, 0.86, 0.03, 0, -0.33, 0.03);
    h.holdInHand('R', cane);
    const fc = faceCtl(ctx, h, o, (g, w) => { // wrinkles, grey brows
      g.fillStyle = 'rgba(70,45,35,0.35)';
      g.fillRect(8, 9, w - 16, 1); g.fillRect(9, 11, w - 18, 1);
      g.fillRect(6, 24, 2, 4); g.fillRect(w - 8, 24, 2, 4);
    }, { browCss: '#a8a49c', eyeY: 18 });
    let breathT = 0;
    return {
      object: h.root, h, speed: 0.6, waitTime: 3.4,
      update(dt, s) {
        fc.update(dt);
        if (s.moving) ctx.walkCycle(h, s.walkPhase, 0.7, { limp: true, stiff: true, armSwing: 0.1 });
        h.torso.rotation.x = 0.28; h.head.rotation.x = -0.22; // hunched, but looks ahead
        h.armR.shoulder.rotation.x = -0.35 + (s.moving ? Math.sin(s.walkPhase) * 0.15 : 0);
        h.armR.elbow.rotation.x = 0;
        h.hips.position.y -= 0.04;
        if (s.phase === 'wait') {
          doorLook(h, s, 0.5);
          breathT -= dt; if (breathT < 0) { breathT = 2.2; ctx.audio.breath(h.root.position); }
        }
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
      step(s) { ctx.audio.step(h.root.position, 0.3); },
    };
  },
});

// 5. Injured man (red herring: blood, panicked, keeps looking behind him) ----------------
human({
  id: 'injured',
  name: 'Injured man',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xb89a86, hair: 0x3a2a1e, hairStyle: 'short', shirt: 0xc8c4bc,
      pants: 0x2f3340, shoes: 0x1a1714, height: 1.0 };
    const h = ctx.makeHumanoid(o);
    const blood = ctx.mat({ color: 0x4a0606 });
    h.armL.elbow.add(part(ctx, blood, 0.085, 0.16, 0.095, 0, -0.12, 0));
    h.torso.add(part(ctx, blood, 0.14, 0.2, 0.01, -0.09, 0.22, 0.113));
    h.torso.add(part(ctx, blood, 0.06, 0.12, 0.01, -0.02, 0.08, 0.113));
    h.legL.hip.add(part(ctx, blood, 0.135, 0.08, 0.145, 0, -0.15, 0));
    const fc = faceCtl(ctx, h, o, (g, w) => { // cut on forehead, sweat-pale
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, w, 40);
      g.fillStyle = '#5a0808'; g.fillRect(w / 2 + 3, 5, 4, 2); g.fillRect(w / 2 + 5, 7, 1, 7);
    }, { eyeY: 17 });
    let glance = rng.range(1, 2.5), back = 0, breathT = 0;
    return {
      object: h.root, h, speed: 1.45, waitTime: 1.8,
      update(dt, s) {
        fc.update(dt);
        // right hand clutches the wounded left forearm
        h.armL.shoulder.rotation.x = -0.45; h.armL.elbow.rotation.x = -1.35; h.armL.shoulder.rotation.z = 0.15;
        h.armR.shoulder.rotation.x = -0.55; h.armR.elbow.rotation.x = -1.1; h.armR.shoulder.rotation.z = -0.45;
        glance -= dt;
        if (glance < 0) { back = back ? 0 : 1; glance = back ? 0.7 : rng.range(1.2, 2.5); }
        const want = back ? (s.phase === 'approach' ? 1.2 : 0.9) : 0;
        h.head.rotation.y += (want - h.head.rotation.y) * Math.min(1, dt * 8);
        if (s.phase === 'wait' || s.phase === 'rejected') {
          breathT -= dt; if (breathT < 0) { breathT = 1.1; ctx.audio.breath(h.root.position); }
        }
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); if (p === 'rejected') ctx.audio.later(() => ctx.audio.knock(h.root.position, 6), 2600); },
      step() { ctx.audio.step(h.root.position, 0.5); },
    };
  },
});

// 6. Nurse -------------------------------------------------------------------
human({
  id: 'nurse',
  name: 'Nurse',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0x8d6650, hair: 0x141010, hairStyle: 'bob', shirt: 0x5f8f8a,
      pants: 0x5f8f8a, shoes: 0xd0ccc4, height: 0.96 };
    const h = ctx.makeHumanoid(o);
    h.torso.add(part(ctx, ctx.flat({ color: 0xdedad0 }), 0.06, 0.08, 0.01, 0.1, 0.45, 0.115)); // ID badge
    h.torso.add(part(ctx, ctx.mat({ color: 0x4a5a5a }), 0.36, 0.02, 0.23, 0, 0.6, 0)); // v-neck collar
    const fc = faceCtl(ctx, h, o, (g, w) => { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w / 2 - 9, 19, 6, 2); g.fillRect(w / 2 + 3, 19, 6, 2); }); // tired eyes
    return {
      object: h.root, h, speed: 1.25, waitTime: 2.2,
      update(dt, s) {
        fc.update(dt);
        if (s.phase === 'wait') { doorLook(h, s); h.armL.shoulder.rotation.x = -0.6; h.armL.elbow.rotation.x = -1.3; } // checks watch
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
    };
  },
});

// 7. Guy on his phone (red herring: face lit eerily from below, never looks up long) ------
human({
  id: 'phone-guy',
  name: 'Guy on his phone',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xa47e66, hair: 0x141010, hairStyle: 'cap', capColor: 0x1a1a1f,
      shirt: 0x4a4552, jacket: 0x3c3c3a, pants: 0x1c1f26, shoes: 0xd0ccc4, height: 1.0 };
    const h = ctx.makeHumanoid(o);
    const phone = new ctx.THREE.Group();
    phone.add(part(ctx, ctx.mat({ color: 0x111111 }), 0.075, 0.13, 0.012, 0, -0.04, 0.03));
    const screen = part(ctx, ctx.flat({ color: 0x9fc4ff }), 0.065, 0.115, 0.002, 0, -0.04, 0.037);
    phone.add(screen);
    phone.rotation.x = 1.25;
    h.holdInHand('R', phone);
    const fc = faceCtl(ctx, h, o, (g, w, hh) => { // blue screen glow on lower face
      const gr = g.createLinearGradient(0, hh, 0, 8);
      gr.addColorStop(0, 'rgba(140,180,255,0.45)'); gr.addColorStop(1, 'rgba(140,180,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, hh);
    });
    let lookUp = 0;
    return {
      object: h.root, h, speed: 0.9, waitTime: 3.0,
      update(dt, s) {
        fc.update(dt);
        h.armR.shoulder.rotation.x = -0.55; h.armR.elbow.rotation.x = -1.15; h.armR.shoulder.rotation.z = -0.3;
        let down = 0.42;
        if (s.phase === 'wait') { lookUp = (s.phaseT % 2.6) < 0.7 ? 1 : 0; down = lookUp ? -0.02 : 0.42; } // glances up, then back down
        h.head.rotation.x += (down - h.head.rotation.x) * Math.min(1, dt * 7);
        screen.material.color.setScalar(0.85 + Math.sin(s.t * 7) * 0.05);
        screen.material.color.b = 1;
      },
      onPhase(p) { sadOnReject(ctx, h, fc, p); },
    };
  },
});

// 8. Drunk man (red herring: sways, hums off-key, half-closed eyes) ------------------
human({
  id: 'drunk',
  name: 'Drunk man',
  build(ctx) {
    const { rng } = ctx;
    const o = { seed: rng.int(1, 9e4), skin: 0xc9a48c, hair: 0x3a2a1e, hairStyle: 'short', shirt: 0x8a8170,
      jacket: 0x4a3328, pants: 0x2a2724, shoes: 0x1a1714, height: 1.02, width: 1.06 };
    const h = ctx.makeHumanoid(o);
    const bottle = part(ctx, ctx.mat({ color: 0x2a4a22 }), 0.06, 0.2, 0.06, 0, -0.02, 0);
    h.holdInHand('L', bottle);
    h.torso.add(part(ctx, ctx.mat({ color: 0x3a1a1a }), 0.04, 0.25, 0.01, 0.03, 0.4, 0.116)); // loose tie
    const fc = faceCtl(ctx, h, o, (g, w) => { // flushed cheeks and nose, stubble
      g.fillStyle = 'rgba(200,70,60,0.35)'; g.fillRect(5, 21, 5, 3); g.fillRect(w - 10, 21, 5, 3); g.fillRect(w / 2 - 2, 22, 4, 3);
      g.fillStyle = 'rgba(40,28,20,0.3)'; g.fillRect(6, 28, w - 12, 8);
    }, { half: true });
    let humT = rng.range(2, 5);
    return {
      object: h.root, h, speed: 0.85, waitTime: 3.0,
      update(dt, s) {
        fc.update(dt);
        const sw = Math.sin(s.t * 1.3) * 0.09 + Math.sin(s.t * 0.7) * 0.05;
        h.hips.rotation.z = sw; h.hips.position.x = sw * 0.25;
        h.head.rotation.z = -sw * 1.2; h.head.rotation.x = 0.12;
        h.armL.shoulder.rotation.z = -0.15; h.armL.elbow.rotation.x = -0.3;
        if (s.phase === 'wait') h.head.rotation.y = Math.sin(s.phaseT * 0.5) * 0.25;
        humT -= dt;
        if (humT < 0 && s.phase !== 'jumpscare') { humT = rng.range(4, 7); ctx.audio.hum(h.root.position, 2.2, rng.range(150, 190)); }
      },
      onPhase(p) {
        sadOnReject(ctx, h, fc, p);
        if (p === 'wait') ctx.audio.hum(h.root.position, 1.6, 170);
      },
      step(s) { ctx.audio.step(h.root.position, 0.6); },
    };
  },
});
