// Swarm pack D: eight varied, genuinely human visitors. Several are red herrings
// (they look or move a bit wrong) but they blink, breathe and make human sounds.
// Style: matte, desaturated, hand-painted pixel blocks (no pure black/white, no smooth gradients).
import { human } from './registry.js';
import { PAL, css } from '../psx.js';

let G = null; // shared faceted geometry, created once and never disposed per visitor
function geo(THREE) {
  if (!G) {
    G = { box: new THREE.BoxGeometry(1, 1, 1), hex: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1) };
    for (const k in G) G[k].userData.shared = true;
  }
  return G;
}
function part(ctx, material, w, h, d, x = 0, y = 0, z = 0) {
  const m = new ctx.THREE.Mesh(geo(ctx.THREE).box, material);
  m.scale.set(w, h, d); m.position.set(x, y, z); return m;
}
/** Faceted 6-sided rod / bottle (diameter dia, height h). */
function rod(ctx, material, dia, h, x = 0, y = 0, z = 0) {
  const m = new ctx.THREE.Mesh(geo(ctx.THREE).hex, material);
  m.scale.set(dia, h, dia); m.position.set(x, y, z); return m;
}
/** Darken / lighten a hex colour into a css string (keeps it inside the painted palette). */
function tone(hex, k) {
  const r = Math.max(18, Math.min(228, ((hex >> 16) & 255) * k)), g = Math.max(18, Math.min(228, ((hex >> 8) & 255) * k)),
    b = Math.max(18, Math.min(228, (hex & 255) * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
/** Stepped stubble / dirt: a checker of shadow pixels, denser toward the bottom (no gradients). */
function stubble(g, w, hh, color, y0 = 26, dense = 0.6) {
  g.fillStyle = color;
  for (let y = y0; y < hh - 1; y++) {
    const d = Math.min(1, ((y - y0) / Math.max(1, hh - 1 - y0)) * 0.6 + dense * 0.5);
    for (let x = 6; x < w - 6; x++) if (((x * 7 + y * 13) % 10) / 10 < d && !(y >= 28 && y <= 29 && x > w / 2 - 5 && x < w / 2 + 5)) g.fillRect(x, y, 1, 1);
  }
}

/**
 * Face controller: repaints only when blink/mood changes.
 * extras(g, w, h, mood) paints on top of the base human face (32x40 logical grid).
 */
function faceCtl(ctx, h, opts, extras = null, faceOpts = {}) {
  const skin = opts.skin ?? PAL.skin;
  const skinCss = css(skin);
  const lid = tone(skin, 0.72), brow = faceOpts.browCss || '#2e2318', mouth = faceOpts.mouthCss || '#7a4232';
  const rng = ctx.rng;
  let closed = false, mood = 'normal', half = !!faceOpts.half, t = rng.range(0.5, 3);
  let dirty = true;
  const paint = () => h.face.draw((g, w, hh) => {
    ctx.drawHumanFace(g, w, hh, { skinCss, ...faceOpts });
    const ey = faceOpts.eyeY ?? 17, ex = faceOpts.eyeSpread ?? 6;
    if (mood === 'sad') { // brows tilt up in the middle, mouth corners down
      g.fillStyle = brow;
      g.fillRect(w / 2 - ex - 1, ey - 5, 3, 1); g.fillRect(w / 2 + ex - 2, ey - 5, 3, 1);
      g.fillStyle = skinCss; g.fillRect(w / 2 - 4, ey + 12, 8, 1);
      g.fillStyle = mouth;
      g.fillRect(w / 2 - 3, ey + 12, 6, 1); g.fillRect(w / 2 - 5, ey + 13, 2, 1); g.fillRect(w / 2 + 3, ey + 13, 2, 1);
    }
    if (extras) extras(g, w, hh, mood);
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
    const o = { seed: rng.int(1, 9e4), skin: PAL.skinLight, hair: 0x2a2018, hairStyle: 'bob', shirt: PAL.beige,
      jacket: 0x5e4034, skirt: 0x3a3236, pants: 0x3a3236, shoes: 0x2a2018, height: 0.9, width: 0.92 };
    const h = ctx.makeHumanoid(o);
    // bag strap across the chest + satchel
    const strap = part(ctx, ctx.mat({ color: 0x3a2a20 }), 0.03, 0.62, 0.012, 0, 0.32, 0.118);
    strap.rotation.z = 0.7; h.torso.add(strap);
    h.torso.add(part(ctx, ctx.mat({ color: 0x4a3426 }), 0.24, 0.18, 0.08, 0.2, 0.05, 0.08));
    h.torso.add(part(ctx, ctx.mat({ color: 0x3a2a20 }), 0.24, 0.06, 0.085, 0.2, 0.12, 0.081)); // flap
    const blush = tone(PAL.skinLight, 0.86);
    const fc = faceCtl(ctx, h, o, (g, w) => { g.fillStyle = blush; g.fillRect(6, 22, 4, 2); g.fillRect(w - 10, 22, 4, 2); },
      { mouthCss: '#8a4c3e' });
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
    const o = { seed: rng.int(1, 9e4), skin: 0xb07a52, hair: 0x2a2018, hairStyle: 'helmet', helmetColor: 0x9a7a2e,
      shirt: PAL.wallUpper, jacket: 0x5e5a3a, pants: 0x3d3b34, shoes: PAL.shoeBrown, height: 1.04, width: 1.1 };
    const h = ctx.makeHumanoid(o);
    // dull mustard reflective bands (matte, lit like everything else: no neon glow)
    const band = ctx.mat({ color: 0xa8983e });
    h.torso.add(part(ctx, band, 0.39, 0.03, 0.228, 0, 0.2, 0));
    h.torso.add(part(ctx, band, 0.39, 0.03, 0.228, 0, 0.42, 0));
    const dirt = tone(0xb07a52, 0.62), grime = tone(0xb07a52, 0.78);
    const fc = faceCtl(ctx, h, o, (g, w, hh) => { // stepped stubble + a smear of dirt on the forehead
      stubble(g, w, hh, dirt, 25, 0.7);
      g.fillStyle = grime; g.fillRect(5, 8, 5, 2); g.fillRect(6, 10, 3, 1);
    }, { browCss: '#22180f' });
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

// 3. Woman in a slate hoodie with a backpack --------------------------------------
human({
  id: 'hoodie',
  name: 'Woman in a hoodie',
  build(ctx) {
    const { rng } = ctx;
    const slate = 0x3a4148;
    const o = { seed: rng.int(1, 9e4), skin: PAL.skin, hair: 0x231c16, hairStyle: 'long', top: 'hoodie', shirt: slate,
      jacket: false, pants: 0x3e403c, shoes: 0xa8a492, height: 0.95 };
    const h = ctx.makeHumanoid(o);
    h.torso.add(part(ctx, ctx.mat({ color: 0x343a40 }), 0.3, 0.12, 0.1, 0, 0.6, -0.12)); // hood bunched behind the neck
    h.torso.add(part(ctx, ctx.mat({ color: 0x3a3a30 }), 0.3, 0.38, 0.14, 0, 0.32, -0.18)); // backpack
    h.torso.add(part(ctx, ctx.mat({ color: 0x2e2e26 }), 0.22, 0.12, 0.03, 0, 0.22, -0.265)); // backpack pocket
    const cord = ctx.mat({ color: 0xa8a28a });
    h.torso.add(part(ctx, cord, 0.02, 0.18, 0.012, -0.04, 0.4, 0.117)); // drawstrings
    h.torso.add(part(ctx, cord, 0.02, 0.18, 0.012, 0.04, 0.4, 0.117));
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
    const o = { seed: rng.int(1, 9e4), skin: 0xc49a76, hair: 0x8a877a, hairStyle: 'short', shirt: PAL.beige,
      jacket: 0x4e463a, pants: 0x3a3428, shoes: PAL.shoeBrown, height: 0.93, faceOpts: { age: 1 } };
    const h = ctx.makeHumanoid(o);
    const cane = rod(ctx, ctx.mat({ color: 0x4a3222 }), 0.03, 0.86, 0, -0.33, 0.03);
    h.holdInHand('R', cane);
    h.holdInHand('R', part(ctx, ctx.mat({ color: 0x4a3222 }), 0.09, 0.025, 0.03, 0, 0.11, 0.03)); // handle
    const wrinkle = tone(0xc49a76, 0.7);
    const fc = faceCtl(ctx, h, o, (g, w) => { // wrinkles (pixel lines), grey brows
      g.fillStyle = wrinkle;
      g.fillRect(9, 9, w - 18, 1); g.fillRect(11, 11, w - 22, 1);
      g.fillRect(6, 24, 1, 4); g.fillRect(w - 7, 24, 1, 4);
      g.fillRect(8, 20, 2, 1); g.fillRect(w - 10, 20, 2, 1); // crow's feet
    }, { browCss: '#9a968a', eyeY: 18, age: 1 });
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
    const o = { seed: rng.int(1, 9e4), skin: 0xc28a5e, hair: 0x3a2a1e, hairStyle: 'short', top: 'dress-shirt', shirt: PAL.beige,
      pants: 0x3a3c38, shoes: PAL.shoeBrown, height: 1.0 };
    const h = ctx.makeHumanoid(o);
    // dried oxblood, darker where it pooled (faceted blocks, not a smooth stain)
    const blood = ctx.mat({ color: 0x4e1812 }), bloodDk = ctx.mat({ color: 0x34100c });
    h.armL.elbow.add(part(ctx, blood, 0.088, 0.16, 0.098, 0, -0.12, 0));
    h.armL.elbow.add(part(ctx, bloodDk, 0.09, 0.05, 0.1, 0, -0.2, 0));
    h.torso.add(part(ctx, blood, 0.14, 0.18, 0.012, -0.09, 0.22, 0.113));
    h.torso.add(part(ctx, bloodDk, 0.06, 0.08, 0.013, -0.1, 0.15, 0.113));
    h.torso.add(part(ctx, blood, 0.05, 0.12, 0.012, -0.02, 0.08, 0.113));
    h.legL.hip.add(part(ctx, blood, 0.138, 0.08, 0.148, 0, -0.15, 0));
    const pale = tone(0xc28a5e, 1.08), cut = '#5e1c16', cutDk = '#3e120e';
    const fc = faceCtl(ctx, h, o, (g, w) => { // sweat-pale cheeks, cut on the forehead with a drip
      g.fillStyle = pale; g.fillRect(7, 20, 4, 3); g.fillRect(w - 11, 20, 4, 3);
      g.fillStyle = cut; g.fillRect(w / 2 + 3, 5, 4, 2); g.fillRect(w / 2 + 5, 7, 1, 6);
      g.fillStyle = cutDk; g.fillRect(w / 2 + 4, 5, 2, 1); g.fillRect(w / 2 + 5, 12, 1, 2);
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
    const scrubs = 0x5a6e68; // muted grey-teal
    const o = { seed: rng.int(1, 9e4), skin: 0x8a5a3a, hair: 0x1e1812, hairStyle: 'bob', top: 'scrubs', shirt: scrubs,
      pantsStyle: 'scrubs', pants: scrubs, shoes: 0xbdb8a6, height: 0.96 };
    const h = ctx.makeHumanoid(o);
    h.torso.add(part(ctx, ctx.mat({ color: 0xc8c2ac }), 0.06, 0.08, 0.012, 0.1, 0.45, 0.115)); // ID badge
    h.torso.add(part(ctx, ctx.mat({ color: 0x4e5a3e }), 0.035, 0.012, 0.013, 0.1, 0.475, 0.116)); // badge photo strip
    h.torso.add(part(ctx, ctx.mat({ color: 0x45524d }), 0.36, 0.02, 0.23, 0, 0.6, 0)); // v-neck collar
    const bags = tone(0x8a5a3a, 0.72);
    const fc = faceCtl(ctx, h, o, (g, w) => { g.fillStyle = bags; g.fillRect(w / 2 - 9, 19, 6, 1); g.fillRect(w / 2 + 3, 19, 6, 1); }); // tired eyes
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
    const o = { seed: rng.int(1, 9e4), skin: 0xa87048, hair: 0x1e1812, hairStyle: 'cap', capColor: 0x2e302a,
      shirt: 0x4a4a44, jacket: 0x3e3e38, pants: 0x2c2f2c, shoes: 0xa8a492, height: 1.0 };
    const h = ctx.makeHumanoid(o);
    const phone = new ctx.THREE.Group();
    phone.add(part(ctx, ctx.mat({ color: 0x22231e }), 0.075, 0.13, 0.012, 0, -0.02, 0.006));
    const SCREEN = 0xb8c4a6; // dim greenish-white, not cold blue
    const screen = part(ctx, ctx.flat({ color: SCREEN }), 0.065, 0.115, 0.002, 0, -0.02, 0.0125);
    phone.add(screen);
    h.holdInHand('R', phone, { grip: 'palm' }); // lying on the open palm, screen toward his face
    // screen glow on the lower face: stepped bands of greenish pixels, strongest at the chin (no gradient)
    const glow = ['rgba(190,204,166,0.42)', 'rgba(190,204,166,0.28)', 'rgba(190,204,166,0.16)'];
    const fc = faceCtl(ctx, h, o, (g, w, hh) => {
      g.fillStyle = glow[0]; g.fillRect(4, hh - 8, w - 8, 8);
      g.fillStyle = glow[1]; g.fillRect(4, hh - 14, w - 8, 6);
      g.fillStyle = glow[2]; g.fillRect(5, hh - 20, w - 10, 6);
      g.fillStyle = glow[1]; g.fillRect(w / 2 - 2, 20, 4, 5); // underside of the nose catches it
    });
    const sc = new ctx.THREE.Color();
    let lookUp = 0;
    return {
      object: h.root, h, speed: 0.9, waitTime: 3.0,
      update(dt, s) {
        fc.update(dt);
        h.armR.shoulder.rotation.x = -0.35; h.armR.elbow.rotation.x = -1.75; h.armR.shoulder.rotation.z = -0.12; // phone up at chest height, screen toward the face
        let down = 0.42;
        if (s.phase === 'wait') { lookUp = (s.phaseT % 2.6) < 0.7 ? 1 : 0; down = lookUp ? -0.02 : 0.42; } // glances up, then back down
        h.head.rotation.x += (down - h.head.rotation.x) * Math.min(1, dt * 7);
        screen.material.color.copy(sc.setHex(SCREEN)).multiplyScalar(0.88 + Math.sin(s.t * 7) * 0.06);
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
    const o = { seed: rng.int(1, 9e4), skin: PAL.skin, hair: 0x3a2a1e, hairStyle: 'short', shirt: PAL.beige,
      jacket: 0x4e3a2c, pants: 0x2e2c28, shoes: PAL.shoeBrown, height: 1.02, width: 1.06 };
    const h = ctx.makeHumanoid(o);
    const bottle = new ctx.THREE.Group();
    bottle.add(rod(ctx, ctx.mat({ color: 0x3e4a2e }), 0.065, 0.16, 0, -0.04, 0));
    bottle.add(rod(ctx, ctx.mat({ color: 0x3e4a2e }), 0.025, 0.07, 0, 0.075, 0)); // neck
    bottle.add(part(ctx, ctx.mat({ color: 0xa89a76 }), 0.066, 0.06, 0.066, 0, -0.04, 0)); // label
    h.holdInHand('L', bottle);
    h.torso.add(part(ctx, ctx.mat({ color: 0x5a2e24 }), 0.04, 0.25, 0.012, 0.03, 0.4, 0.116)); // loose oxblood tie
    const flush = tone(PAL.skin, 0.84), nose = tone(PAL.skin, 0.78), stub = tone(PAL.skin, 0.66);
    const fc = faceCtl(ctx, h, o, (g, w, hh) => { // flushed cheeks and nose, stubble
      g.fillStyle = flush; g.fillRect(5, 21, 5, 3); g.fillRect(w - 10, 21, 5, 3);
      g.fillStyle = nose; g.fillRect(w / 2 - 2, 22, 4, 3);
      stubble(g, w, hh, stub, 27, 0.45);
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
