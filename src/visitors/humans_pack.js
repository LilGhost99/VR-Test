// Swarm pack D: eight varied, genuinely human visitors. Several are red herrings
// (they look or move a bit wrong) but they blink, breathe and make human sounds.
// Style: matte, desaturated, hand-painted pixel blocks (no pure black/white, no smooth gradients).
import { human } from './registry.js';
import { faceLife } from './kit.js';
import { reachTo } from '../acting.js';
import { propMesh } from '../style/wear.js';
import { PAL } from '../psx.js';

/** Darken / lighten a hex colour into a css string (keeps it inside the painted palette). */
function tone(hex, k) {
  const r = Math.max(18, Math.min(228, ((hex >> 16) & 255) * k)), g = Math.max(18, Math.min(228, ((hex >> 8) & 255) * k)),
    b = Math.max(18, Math.min(228, (hex & 255) * k));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
/** Adds something to every expression of a person's face (dirt, a cut, blush...): fn(g, w, h, state). */
function faceCtl(ctx, h, extras = null, o = {}) {
  if (extras) { h.face.overlay = extras; h.face.human(); }
  return faceLife(h, ctx.rng, o);
}

/** A name for what is in the hand (it can be taken: steal.js), and an arm that comes down by itself once it is gone. */
const thing = (kind, o) => { o.userData.thing = kind; return o; };
function hang(arm, side, dt) { const k = Math.min(1, dt * 4); arm.shoulder.rotation.y -= arm.shoulder.rotation.y * k; arm.shoulder.rotation.z += (0.07 * side - arm.shoulder.rotation.z) * k; arm.elbow.rotation.x += (-0.1 - arm.elbow.rotation.x) * k; }

/** An arm that carries / holds something: rot = [shoulder x, elbow x, shoulder z]. Down when it is gone, back up smoothly when it is returned. */
function carry(h, kind, arm, side, dt, rot) {
  const K = h.back || (h.back = {}); if (h.lost[kind]) { K[kind] = 0; hang(arm, side, dt); return false; }
  const k = K[kind] = Math.min(1, (K[kind] ?? 1) + dt * 1.4), e = k * k; arm.shoulder.rotation.x += (rot[0] - arm.shoulder.rotation.x) * e; arm.elbow.rotation.x += (rot[1] - arm.elbow.rotation.x) * e; if (rot[2] != null) arm.shoulder.rotation.z += (rot[2] - arm.shoulder.rotation.z) * e; return true;
}

/** Small natural head movement while waiting at the door. */
function doorLook(h, s, k = 1) {
  h.head.rotation.y = (Math.sin(s.phaseT * 0.9) * 0.18 + Math.sin(s.phaseT * 2.3) * 0.04) * k;
  h.head.rotation.x = Math.sin(s.phaseT * 0.6) * 0.05 * k;
}

function sadOnReject(ctx, h, fc, p) {
  if (p === 'rejected') {
    fc.setMood('worried');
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
    // two plaits with ribbons, freckles, a blazer two sizes too big, knee socks, satchel
    const o = { seed: rng.int(1, 9e4), female: true, skin: PAL.skinLight, hair: 0x7c4226, hairStyle: 'braids', hairBand: 0x6a2e2a, top: 'dress-shirt', shirt: 0xbab49c, tie: 0x7a2e2a,
      jacket: 0x34384a, jacketStyle: 'blazer', skirt: 0x5a3634, skirtPattern: 'plaid', skirtColor: 0x2e3448, pants: 0x3a3236, socks: 0x8e8c80, shoes: 0x2a2018, height: 0.9, width: 0.92, wear: [{ kind: 'messenger', color: 0x5a3e26 }],
      faceOpts: { age: 0, freckles: true, mole: null, brow: 'thin', lid: 0, lips: 1, mouthW: 6, curl: 0, cheek: 0, nose: 'button', jaw: 'round', ears: 'mid', irisCss: '#5e5a34' } };
    const h = ctx.makeHumanoid(o);
    const fc = faceCtl(ctx, h, null, { glances: 1.6 });
    return {
      object: h.root, h, speed: 1.0, waitTime: 2.8,
      update(dt, s) {
        fc.update(dt);
        carry(h, 'messenger', h.armR, 1, dt, [-0.25, -0.9]); // holding strap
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
    // hard hat, moustache going grey, hi-vis vest over a work shirt, gloves, tool belt
    const o = { seed: rng.int(1, 9e4), female: false, skin: 0xb07a52, hair: 0x4a3a2c, hairStyle: 'helmet', helmetColor: 0x9a7a2e, beard3d: 'moustache', beardColor: 0x54442f,
      top: 'sweater', shirt: 0x5c4a3a, jacket: 0xb8701e, jacketStyle: 'hivis', vest: true, gloves: 0x7a6a4a, denim: true, pantsStyle: 'jeans', pants: 0x434f60, shoes: 0x5a4028, shoeStyle: 'boot', wear: ['toolbelt'], height: 1.04, width: 1.12,
      faceOpts: { age: 0.55, beard: 'stubble', brow: 'thick', lid: 0, cheek: 0, nose: 'wide', jaw: 'square', ears: 'big', curl: 0 } };
    const h = ctx.makeHumanoid(o);
    const dirt = tone(0xb07a52, 0.74);
    const fc = faceCtl(ctx, h, (g) => { g.fillStyle = dirt; g.fillRect(6, 7, 4, 1); g.fillRect(7, 8, 4, 1); g.fillRect(23, 23, 3, 1); g.fillRect(24, 24, 3, 1); });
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
    // long wavy auburn hair, slate hoodie, backpack
    const o = { seed: rng.int(1, 9e4), female: true, skin: 0xdcae88, hair: 0x8a4a2a, hairStyle: 'wavy', hairLen: 0.17, top: 'hoodie', shirt: 0x5a3a44, ringer: 0xb8b09a, undershirt: 0xb0aa98, print: 'none', wear: [{ kind: 'backpack', color: 0x5a5238 }],
      jacket: false, denim: true, pantsStyle: 'jeans', pants: 0x3a424e, shoes: 0xa8a492, shoeStyle: 'sneaker', height: 0.95,
      faceOpts: { age: 0, freckles: false, mole: [22, 26], brow: 'arch', lid: 0, lips: 2, mouthW: 6, curl: 1, cheek: 0, nose: 'straight', jaw: 'slim', irisCss: '#48605c' } };
    const h = ctx.makeHumanoid(o);
    const fc = faceCtl(ctx, h);
    return {
      object: h.root, h, speed: 1.15, waitTime: 2.4,
      update(dt, s) {
        fc.update(dt);
        // hands in the front pocket
        h.armL.shoulder.rotation.set(0.12, 0.85, -0.1); h.armR.shoulder.rotation.set(0.12, -0.85, 0.1);
        h.armL.elbow.rotation.x = -1.12; h.armR.elbow.rotation.x = -1.12;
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
    // white hair round a bald crown, moustache, round glasses, cardigan and scarf
    const o = { seed: rng.int(1, 9e4), female: false, skin: 0xcfa27e, hair: 0xaeaca0, hairStyle: 'balding', beard3d: 'moustache', glasses: 0x6a6048, glassesShape: 'round', top: 'dress-shirt', shirt: 0xa9aea0,
      jacket: 0x6a5238, jacketStyle: 'knit', pantsStyle: 'slacks', pants: 0x3e3a30, shoes: PAL.shoeBrown, wear: [{ kind: 'scarf', color: 0x5a3a34 }], height: 0.93,
      faceOpts: { age: 1, eyeY: 17, browCss: '#a5a294', beard: null, brow: 'thick', lid: 1, cheek: 1, nose: 'hook', ears: 'big', jaw: 'long', curl: 0, irisCss: '#3e4e58' } };
    const h = ctx.makeHumanoid(o);
    const wood = 0x5a3c26, T = ctx.THREE;
    h.holdInHand('R', thing('cane', propMesh([[new T.CylinderGeometry(0.013, 0.01, 0.82, 6), wood, 0, -0.33, 0.03], [[0.026, 0.026, 0.12], 0x6e4a2e, 0, 0.08, 0.035], [new T.CylinderGeometry(0.014, 0.014, 0.03, 6), 0x2a2622, 0, -0.735, 0.03]])));
    const fc = faceCtl(ctx, h, null, { glances: 0.6 });
    let breathT = 0;
    return {
      object: h.root, h, speed: 0.6, waitTime: 3.4,
      update(dt, s) {
        fc.update(dt);
        h.torso.rotation.x = 0.17 + (s.moving ? h.torso.rotation.x * 0.4 : 0); h.head.rotation.x = -0.13; // a little bent, slow and steady: the cane goes down with the other foot
        if (!carry(h, 'cane', h.armR, 1, dt, [-0.35 + (s.moving ? Math.sin(s.walkPhase) * 0.15 : 0), 0])) { h.torso.rotation.x += 0.08 + Math.sin(s.t * 2.3) * 0.02; h.hips.rotation.z += Math.sin(s.t * 1.6) * 0.02; } // not steady without it
        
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
    // hair stuck to his forehead, torn bloody shirt, a cut over the eye
    const cloth = 0x5e1c14, dark = 0x3c120e, blood = (pts, w, color = cloth, off = 0.003) => ({ kind: 'patch', pts, w, color, off });
    const o = { seed: rng.int(1, 9e4), female: false, skin: 0xc99470, hair: 0x5e4028, hairStyle: 'messy', top: 'dress-shirt', shirt: PAL.beige, pantsStyle: 'slacks',
      pants: 0x3a3c38, shoes: PAL.shoeBrown, height: 1.0,
      wear: [blood([[0.33, 0.56], [0.27, 0.565], [0.2, 0.56], [0.13, 0.565]], [0.05, 0.13, 0.15, 0.09]), blood([[0.24, 0.55], [0.19, 0.555], [0.14, 0.55]], [0.04, 0.08, 0.05], dark, 0.006), blood([[0.16, 0.59], [0.1, 0.592], [0.04, 0.59]], [0.03, 0.026, 0.02]), blood([[0.18, 0.525], [0.1, 0.52], [0.045, 0.522]], [0.03, 0.022, 0.014])],
      faceOpts: { age: 0.15, beard: 'stubble', brow: 'flat', lid: 0, cheek: 1, nose: 'straight', jaw: 'square', curl: -1 } };
    const h = ctx.makeHumanoid(o);
    // the wounded forearm wrapped in a soaked rag, a stain on the thigh
    const T = ctx.THREE;
    h.armL.elbow.add(propMesh([[new T.CylinderGeometry(0.047, 0.045, 0.12, 8, 1, true), 0x8a7a62, 0, -0.15, 0], [new T.CylinderGeometry(0.049, 0.048, 0.055, 8, 1, true), cloth, 0, -0.16, 0], [[0.05, 0.02, 0.03], 0x7a6a54, 0.02, -0.1, 0.045, 0.3, 0, 0.5]]));
    const cut = '#5e1c16', cutDk = '#3e120e', bruise = tone(0xc99470, 0.72);
    const fc = faceCtl(ctx, h, (g, w) => { // cut on the forehead with a drip, a bruised cheekbone
      g.fillStyle = cut; g.fillRect(w / 2 + 4, 6, 4, 2); g.fillRect(w / 2 + 7, 8, 1, 5); g.fillRect(w / 2 + 9, 13, 1, 9);
      g.fillStyle = cutDk; g.fillRect(w / 2 + 5, 6, 2, 1); g.fillRect(w / 2 + 9, 22, 1, 2);
      g.fillStyle = bruise; g.fillRect(6, 21, 4, 2);
    }, { mood: 'worried', glances: 2.5 });
    let glance = rng.range(1, 2.5), back = 0, breathT = 0;
    return {
      object: h.root, h, speed: 1.45, waitTime: 1.8,
      update(dt, s) {
        fc.update(dt);
        // right hand clutches the wounded left forearm
        h.armL.shoulder.rotation.set(-0.1, 0.8, 0.02); h.armL.elbow.rotation.x = -1.35;
        h.armR.shoulder.rotation.set(-0.35, -0.85, 0.1); h.armR.elbow.rotation.x = -1.3;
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
    // tight bun, scrubs, stethoscope, badge and watch; the tired end of a double shift
    const scrubs = 0x5a6e68; // muted grey-teal
    const o = { seed: rng.int(1, 9e4), female: true, skin: 0x8a5a3a, hair: 0x332822, hairStyle: 'bun', hairBand: 0x8a8468, top: 'scrubs', shirt: scrubs, watch: true,
      pantsStyle: 'scrubs', pants: scrubs, shoes: 0xbdb8a6, shoeStyle: 'sneaker', height: 0.96, wear: ['stethoscope', { kind: 'badge', y: 0.4 }],
      faceOpts: { age: 0.2, tired: true, brow: 'arch', lid: 1, lips: 2, mouthW: 8, curl: 0, mole: null, freckles: false, cheek: 0, nose: 'wide', jaw: 'round', irisCss: '#3a2a20' } };
    const h = ctx.makeHumanoid(o);
    const fc = faceCtl(ctx, h, null);
    return {
      object: h.root, h, speed: 1.25, waitTime: 2.2,
      update(dt, s) {
        fc.update(dt);
        if (s.phase === 'wait') { doorLook(h, s); h.armL.shoulder.rotation.set(-0.45, 0.75, -0.07); h.armL.elbow.rotation.x = -1.45; } else h.armL.shoulder.rotation.y = 0; // checks watch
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
    // cap, goatee, denim jacket over a hoodie-coloured tee, never off his phone
    const o = { seed: rng.int(1, 9e4), female: false, skin: 0xa87048, hair: 0x332822, hairStyle: 'cap', capColor: 0x5a3a30, capBadge: 0xa8904a, top: 'tee', print: 'text', shirt: 0x8e8c80,
      jacket: 0x46587a, jacketStyle: 'denim', pantsStyle: 'jeans', denim: true, pants: 0x363a4c, shoes: 0xa8a492, shoeStyle: 'sneaker', height: 1.0,
      faceOpts: { age: 0, beard: 'goatee', brow: 'thick', lid: 1, cheek: 0, nose: 'wide', jaw: 'square', curl: 0, lips: 1 } };
    const h = ctx.makeHumanoid(o);
    const phone = new ctx.THREE.Group(), SCREEN = 0xb8c4a6; // dim greenish-white, not cold blue
    phone.add(propMesh([[[0.075, 0.135, 0.012], 0x22231e, 0, -0.02, 0.006], [[0.02, 0.02, 0.004], 0x3a3a34, 0.02, 0.028, -0.001]]));
    const screen = new ctx.THREE.Mesh(new ctx.THREE.BoxGeometry(0.065, 0.115, 0.002), ctx.flat({ color: SCREEN })); screen.position.set(0, -0.02, 0.0125);
    phone.add(screen);
    h.holdInHand('R', thing('phone', phone), { grip: 'palm' }); phone.userData.screen = screen; // lying on the open palm, screen toward his face
    // screen glow on the lower face: stepped bands of greenish pixels, strongest at the chin (no gradient)
    const glow = ['rgba(190,204,166,0.34)', 'rgba(190,204,166,0.22)', 'rgba(190,204,166,0.12)'];
    const fc = faceCtl(ctx, h, (g, w, hh) => {
      if (h.lost.phone) return;
      g.fillStyle = glow[0]; g.fillRect(4, hh - 8, w - 8, 8);
      g.fillStyle = glow[1]; g.fillRect(4, hh - 14, w - 8, 6);
      g.fillStyle = glow[2]; g.fillRect(5, hh - 20, w - 10, 6);
      g.fillStyle = glow[1]; g.fillRect(w / 2 - 2, 20, 4, 5); // underside of the nose catches it
    }, { glances: 0 });
    const sc = new ctx.THREE.Color();
    let lookUp = 0;
    return {
      object: h.root, h, speed: 0.9, waitTime: 3.0,
      update(dt, s) {
        fc.update(dt);
        if (!carry(h, 'phone', h.armR, 1, dt, [-0.35, -1.75, -0.12])) return; // phone up at chest height, screen toward the face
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
    // hair gone at the temples, tie pulled loose, flushed, three days without shaving
    const o = { seed: rng.int(1, 9e4), female: false, skin: PAL.skin, hair: 0x6e4426, hairStyle: 'receding', top: 'dress-shirt', shirt: 0xb0aa96, tie: 0x7a2e2a, looseTie: true,
      jacket: 0x5a4632, jacketStyle: 'plain', pantsStyle: 'slacks', pants: 0x3a342c, shoes: PAL.shoeBrown, height: 1.02, width: 1.1,
      faceOpts: { age: 0.5, beard: 'stubble', brow: 'flat', cheek: 0, nose: 'wide', jaw: 'round', ears: 'mid', curl: 1, tired: true } };
    const h = ctx.makeHumanoid(o);
    const T = ctx.THREE, glass = 0x4a5a34;
    // a bottle stands across the fist, its neck on the side of the thumb: with the forearm up it is upright
    const bottle = thing('bottle', propMesh([[new T.CylinderGeometry(0.03, 0.03, 0.15, 9), glass, 0, -0.03, 0], [new T.CylinderGeometry(0.0125, 0.03, 0.045, 9), glass, 0, 0.067, 0], [new T.CylinderGeometry(0.0115, 0.0125, 0.065, 7), glass, 0, 0.12, 0], [new T.CylinderGeometry(0.0145, 0.0145, 0.012, 7), 0x6a7a48, 0, 0.15, 0], [new T.CylinderGeometry(0.031, 0.031, 0.045, 9), 0xa89a76, 0, -0.062, 0], [new T.CylinderGeometry(0.0315, 0.0315, 0.01, 9), 0x7a3a34, 0, -0.05, 0]]));
    bottle.rotation.z = Math.PI / 2; h.holdInHand('L', bottle); let sip = 0, sipT = rng.range(0.6, 1.8);
    const flush = 'rgba(150,54,40,0.3)';
    const fc = faceCtl(ctx, h, (g, w) => { // flushed cheeks and nose
      g.fillStyle = flush; g.fillRect(5, 21, 5, 3); g.fillRect(w - 10, 21, 5, 3); g.fillRect(w / 2 - 3, 21, 6, 4);
    }, { half: true });
    let humT = rng.range(2, 5);
    return {
      object: h.root, h, speed: 0.85, waitTime: 3.0,
      update(dt, s) {
        fc.update(dt);
        const sw = (Math.sin(s.t * 1.3) * 0.09 + Math.sin(s.t * 0.7) * 0.05) * (s.moving ? 0.28 : 0.5); // (he smells of it and hums; he does not walk crooked)
        h.torso.rotation.z += sw; h.head.rotation.z = -sw * 1.2; h.head.rotation.x = 0.12;
        const has = carry(h, 'bottle', h.armL, -1, dt, [h.armL.shoulder.rotation.x * 0.35 - 0.12, -1.28 + sw * 0.5, -0.12]);
        sipT -= dt; if (sipT < 0 && has && ['wait', 'inside'].includes(s.phase) && !s.moving) { sip = 2.3; sipT = rng.range(6, 12); } // a swig now and then
        if (s.phase === 'wait') h.head.rotation.y = Math.sin(s.phaseT * 0.5) * 0.25;
        if (sip > 0) { sip = has && s.phase !== 'rejected' ? sip - dt : 0; const u = 1 - sip / 2.3, q = Math.min(1, u / 0.25, (1 - u) / 0.25), k = Math.max(0, q * q * (3 - 2 * q)); h.head.rotation.x -= 0.42 * k; h.head.rotation.y *= 1 - k; h.head.rotation.z *= 1 - k; reachTo(h.armL, -0.035, 0.7 + 0.02 * k, 0.25, -1, -0.5, 0.15, k); }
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
