// Swarm pack C — NIGHTMARE TRANSFORMATIONS.
// Things that look almost right from the far end of the corridor, then come apart at the door.
import * as THREE from 'three';
import { monster } from './registry.js';
import { briefcase } from './kit.js';
import { PAL, css, finishTex } from '../psx.js';

// pack palette: matte, desaturated, no pure black/white (ink / bone are the extremes)
const OX = 0x4a1712, OX_DK = 0x2e0f0c, OX_LT = 0x6b231b;      // oxblood blood, dried / fresh
const AGED_BONE = 0xc9c0a2;                                      // the butcher's mask, old teeth
const PALE = 0xa8ab98, PALE_LT = 0xbcbfac, PALE_DK = 0x7d8070;   // the rider's grey-olive pallor
const INK = css(PAL.ink), BONE = css(PAL.bone);
const rgbaOf = (hex, a) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.userData.shared = true;
function box(m, w, h, d, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// ---- PS2-style shapes that match src/style/face.js (rounded skull) and humanoid.js (tapered limbs) ----
const HW = 0.102, HH = 0.128, HD = 0.112; // skull half-extents, same as style/face.js
function headShape(ux, uy, uz, out) {
  const below = Math.max(0, -uy);
  const jaw = 1 - 0.42 * Math.pow(below, 1.6);
  let z = uz * HD * (uz > 0 ? 0.84 : 1.04) * (1 - 0.22 * Math.pow(below, 1.6));
  if (uz > 0 && uy < -0.55) z += 0.012 * (below - 0.55) * uz;
  if (uz < 0 && uy > -0.2) z -= 0.008 * (-uz);
  return out.set(ux * HW * jaw, uy * HH, z);
}
const isFaceDir = (c) => c.z > 0.5 && c.y < 0.66 && c.y > -0.97 && Math.abs(c.x) < 0.8;
const GEO = new Map();
function cached(k, fn) { if (!GEO.has(k)) { const g = fn(); g.userData.shared = true; GEO.set(k, g); } return GEO.get(k); }
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
/** Triangles of the skull surface whose direction passes pred(); centred at the skull centre.
 *  planar: UVs map the 64x80 face canvas exactly like style/face.js. */
function headPart(key, pred, { scale = 1, push = 0, planar = false } = {}) {
  return cached('hp:' + key, () => {
    const src = new THREE.SphereGeometry(1, 10, 8).toNonIndexed(); // coarse: flat shading shows the facets
    const P = src.attributes.position, UV = src.attributes.uv;
    const pos = [], uvs = [], nrm = [];
    for (let i = 0; i < P.count; i += 3) {
      _c.set(0, 0, 0);
      for (let k = 0; k < 3; k++) { _c.x += P.getX(i + k); _c.y += P.getY(i + k); _c.z += P.getZ(i + k); }
      _c.normalize();
      if (!pred(_c)) continue;
      for (let k = 0; k < 3; k++) {
        _n.set(P.getX(i + k), P.getY(i + k), P.getZ(i + k)).normalize();
        headShape(_n.x, _n.y, _n.z, _v);
        _v.multiplyScalar(scale).addScaledVector(_n, push);
        pos.push(_v.x, _v.y, _v.z);
        if (planar) uvs.push((_v.x / scale + 0.1) / 0.2, (_v.y / scale + 0.125) / 0.25);
        else uvs.push(UV.getX(i + k) * 3, UV.getY(i + k));
        _v.set(_n.x / HW, _n.y / HH, _n.z / HD).normalize(); nrm.push(_v.x, _v.y, _v.z);
      }
    }
    src.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  });
}
/** Tapered 8-sided limb hanging down from its origin: radius rTop at 0, rBot at -len. */
function limbGeo(rTop, rBot, len, sides = 6) {
  return cached(`limb:${rTop}:${rBot}:${len}:${sides}`, () => {
    const g = new THREE.CylinderGeometry(rTop, rBot, len, sides, 1); g.translate(0, -len / 2, 0); return g;
  });
}
const sphereGeo = (w = 10, h = 7) => cached('sph' + w + 'x' + h, () => new THREE.SphereGeometry(1, w, h));
const coneGeo = () => cached('cone', () => new THREE.ConeGeometry(1, 1, 5));
function mesh(geo, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o;
}
/** Native 32x40 painted face canvas (big crisp pixels), same logical space as style/face.js. */
function hiFace() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 40;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const tex = finishTex(new THREE.CanvasTexture(c));
  return {
    c, g, tex,
    draw(fn) { g.imageSmoothingEnabled = false; fn(g, 32, 40); tex.needsUpdate = true; },
  };
}
/** Fill a rect snapped to whole pixels (no soft anti-aliased edges on a 32x40 canvas). */
function px(g, color, x, y, w = 1, h = 1) { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
// During the jumpscare the engine puts the ROOT ~0.3 m in front of the camera. Hunched or leaning
// bodies push the head past that; slide the body back so `node` ends up where the root was.
function centerOnCamera(root, node, extra = 0) {
  root.updateMatrixWorld(true);
  node.getWorldPosition(_b);
  const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
  const ahead = (_b.x - root.position.x) * fx + (_b.z - root.position.z) * fz;
  root.translateZ(-ahead - extra);
}
/** Slide the body sideways so `node` sits on the root's forward line (the camera's line of sight in a jumpscare). */
function centerLateral(root, node) {
  root.updateMatrixWorld(true);
  node.getWorldPosition(_b);
  const rx = Math.cos(root.rotation.y), rz = -Math.sin(root.rotation.y);
  const side = (_b.x - root.position.x) * rx + (_b.z - root.position.z) * rz;
  root.position.x -= rx * side; root.position.z -= rz * side;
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
    const skin = 0xb58866, skinCss = css(skin); // tired, a little grey under the warm skin
    const h = ctx.makeHumanoid(ctx.outfit(rng, {
      skin, top: 'dress-shirt', shirt: PAL.beige, print: 'none', tie: OX, jacket: PAL.charcoal, jacketStyle: 'plain',
      pantsStyle: 'slacks', pants: PAL.charcoal, shoeStyle: 'dress', shoes: PAL.shoeBrown, skirt: false,
      hairStyle: 'bald', height: 1.02, width: 1.0,
    }));
    h.holdInHand('R', briefcase(0x3a2a1c));
    h.skull.visible = false; h.face.mesh.visible = false; // we build a head that can split in two

    // painted face shared by both halves (same 64x80 layout as the human faces)
    const F = hiFace();
    let lastSeam = -1;
    function paintFace(seam) { // seam 0..1
      const q = Math.round(seam * 10); if (q === lastSeam) return; lastSeam = q;
      F.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK, age: 0.5 });
        px(g, rgbaOf(PAL.skinShadow, 0.55), w / 2 - 9, 19, 6, 2); px(g, rgbaOf(PAL.skinShadow, 0.55), w / 2 + 3, 19, 6, 2); // eye bags
        if (seam > 0) {
          // the seam: a hard oxblood pixel line down the middle, stitched stair-steps once it starts to give
          const c = rgbaOf(seam > 0.5 ? OX_DK : OX, 0.45 + seam * 0.55);
          px(g, c, w / 2, 0, seam > 0.5 ? 2 : 1, hh);
          if (seam > 0.3) for (let y = 2; y < hh; y += 5) px(g, rgbaOf(OX, 0.9), w / 2 + ((y / 5) % 2 ? 2 : -1), y, 1, 2 + Math.round(seam * 2));
          if (seam > 0.6) { px(g, rgbaOf(OX_DK, 0.9), w / 2 - 1, 29, 4, 1); px(g, rgbaOf(OX, 0.8), w / 2 + 1, 30, 1, 4); } // weeping at the lip
        }
      });
    }
    paintFace(0);
    const skinM = ctx.mat({ color: skin });
    const hairM = ctx.mat({ map: ctx.canvasTex(16, 16, (g, w, hh) => { // receding dark hair: painted strand blocks
      g.fillStyle = '#2a231c'; g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 2) px(g, rng.chance(0.5) ? '#3a3026' : '#1f1a15', x, rng.int(0, 6), 1, rng.int(4, 10));
    }) });
    const faceM = ctx.mat({ map: F.tex });
    // the inside of his head: hand-painted pixel blocks in oxblood / ink / bone, high contrast so it pops in VR
    const fleshTex = ctx.canvasTex(16, 16, (g, w, hh) => {
      g.fillStyle = css(OX); g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 9; i++) px(g, css(rng.chance(0.5) ? OX_LT : OX_DK), rng.int(0, w - 3), rng.int(0, hh - 3), rng.int(2, 4), rng.int(1, 3));
      px(g, css(0xa86a50), 0, 0, w, 1); px(g, css(OX_DK), 0, hh - 1, w, 1); // fat line at the rim, dark core
      for (let i = 0; i < 4; i++) px(g, rgbaOf(PAL.bone, 0.6), rng.int(1, w - 2), rng.int(2, hh - 3), 1, 1);   // bone chips
    });
    const fleshM = ctx.flat({ map: fleshTex, side: THREE.DoubleSide });
    const gumTex = ctx.canvasTex(16, 8, (g, w, hh) => {
      g.fillStyle = css(OX_LT); g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 2) px(g, css(OX_DK), x, hh - 2 - (x % 4 ? 1 : 0), 1, 3); // dark pockets between teeth
      px(g, css(0x8a3a2c), 0, 0, w, 1);
    });
    const gumM = ctx.mat({ map: gumTex, emissive: 0x1e0806 });
    const toothM = ctx.mat({ color: 0xd6cfb4, emissive: 0x1a1810 });
    const throatTex = ctx.canvasTex(16, 16, (g, w, hh) => { // concentric stepped rings into the dark
      const ring = [OX_LT, OX, OX_DK, PAL.ink];
      ring.forEach((c, i) => px(g, css(c), i * 2, i * 2, w - i * 4, hh - i * 4));
    });
    const voidM = ctx.flat({ map: throatTex });

    const halves = [];
    for (const side of [-1, 1]) {
      // hinge at the outer side of the jaw: the halves peel outward like petals
      const pivot = new THREE.Group(); pivot.position.set(0.1 * side, 0.0, 0); h.head.add(pivot);
      const half = new THREE.Group(); half.position.set(-0.1 * side, 0.12, 0); pivot.add(half);
      const mine = (c) => c.x * side > 0;
      half.add(new THREE.Mesh(headPart('of-skull' + side, (c) => mine(c) && !isFaceDir(c)), skinM));
      half.add(new THREE.Mesh(headPart('of-face' + side, (c) => mine(c) && isFaceDir(c), { push: 0.0015, planar: true }), faceM));
      // receding short hair (crown + back) and an ear
      half.add(new THREE.Mesh(headPart('of-hair' + side, (c) => mine(c) && ((c.y > 0.42 && c.z < 0.72) || (c.z < -0.25 && c.y > -0.35)), { scale: 1.03, push: 0.004 }), hairM));
      half.add(mesh(sphereGeo(6, 4), skinM, side * (HW + 0.004), 0, -0.008, 0.012, 0.03, 0.02));
      // raw cut surface where the head splits + a row of teeth along the front edge
      const cut = mesh(cached('cutdisc', () => { const g = new THREE.CircleGeometry(1, 16); g.rotateY(Math.PI / 2); return g; }),
        fleshM, side * 0.0015, -0.005, -0.004, 1, HH * 0.93, HD * 0.86);
      half.add(cut);
      for (let i = 0; i < 7; i++) {
        const y = -0.095 + i * 0.03;
        const t = mesh(coneGeo(), toothM, side * 0.004, y, 0.06 - Math.abs(y) * 0.25, 0.007, 0.026, 0.007);
        t.rotation.z = side * Math.PI / 2; half.add(t);
      }
      halves.push(pivot);
    }
    // the maw hidden between the halves: a dark throat ringed with churning teeth
    const maw = new THREE.Group(); maw.position.set(0, 0.12, 0); h.head.add(maw);
    maw.add(mesh(sphereGeo(), voidM, 0, 0, -0.005, 0.055, 0.085, 0.05));
    const gum = mesh(cached('gum', () => new THREE.TorusGeometry(1, 0.28, 5, 14)), gumM, 0, 0, 0.055, 0.06, 0.088, 0.03);
    maw.add(gum);
    const ring = new THREE.Group(); ring.position.z = 0.07; maw.add(ring);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const t = mesh(coneGeo(), toothM, Math.cos(a) * 0.052, Math.sin(a) * 0.078, 0, 0.008, 0.032, 0.008);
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
      seed: rng.int(1, 9999), skin: 0x7d6650, top: 'sweater', shirt: 0x3c3e36, print: 'none',
      pantsStyle: 'slacks', pants: PAL.charcoal, shoeStyle: 'boot', shoes: 0x2a2118,
      hairStyle: 'bald', height: 1.25, width: 1.42,
      face: (g, w, hh) => { g.fillStyle = '#2b211a'; g.fillRect(0, 0, w, hh); }, // what's under the mask
    });
    // the mask covers the face: hide anything that sticks out of it (the faceted prism nose, ears are under the hood)
    for (const c of h.face.mesh.children) c.visible = false;
    // dirty burlap hood over the skull, leaving the face for the mask
    const hoodM = ctx.mat({ map: ctx.canvasTex(32, 32, (g, w, hh) => { // burlap: woven blocks, darker seams, old blood
      g.fillStyle = '#4a4232'; g.fillRect(0, 0, w, hh);
      for (let y = 0; y < hh; y += 2) for (let x = (y / 2) % 2 ? 1 : 0; x < w; x += 2) px(g, '#564d3a', x, y, 1, 1); // weave
      for (let y = 0; y < hh; y += 8) px(g, '#353025', 0, y, w, 1);                                                   // seams
      for (let i = 0; i < 6; i++) { const x = rng.int(0, w - 4), y = rng.int(0, hh - 5); px(g, css(OX), x, y, 3, 2); px(g, css(OX_DK), x + 1, y + 1, 2, 3); }
    }) });
    const headC = new THREE.Group(); headC.position.y = 0.12; h.head.add(headC);
    headC.add(new THREE.Mesh(headPart('bu-hood', (c) => !(c.z > 0.42 && c.y < 0.7 && c.y > -0.92), { scale: 1.04, push: 0.006 }), hoodM));
    // curved hockey-style mask shell that sits proud of the face
    const maskTex = hiFace();
    maskTex.draw((g, w, hh) => { // aged bone hockey mask: baked shading, pixel cracks, ink holes, oxblood
      g.fillStyle = css(AGED_BONE); g.fillRect(0, 0, w, hh);
      px(g, css(0xb3aa8c), 0, 0, 3, hh); px(g, css(0xb3aa8c), w - 3, 0, 3, hh);   // sides turn away from the light
      px(g, css(0xa39a7c), 0, hh - 8, w, 8); px(g, css(0x948b6e), 0, hh - 4, w, 4); // stepped shadow under the chin
      px(g, css(0xd9d2b8), 9, 4, 14, 2); px(g, css(0xd9d2b8), 11, 6, 10, 1);       // painted forehead light
      px(g, INK, 8, 15, 6, 3); px(g, INK, w - 14, 15, 6, 3);                      // eye slits
      px(g, css(OX_LT), 10, 16, 1, 1); px(g, css(OX_LT), w - 11, 16, 1, 1);         // something looks back
      for (const [x, y] of [[16, 9], [13, 24], [19, 24], [16, 28], [11, 31], [21, 31], [14, 34], [18, 34], [16, 21]]) px(g, css(0x2b2620), x - 1, y, 2, 2);
      px(g, css(OX), 6, 8, 5, 1); px(g, css(OX), w - 11, 8, 5, 1); px(g, css(OX), 7, 9, 3, 1); px(g, css(OX), w - 10, 9, 3, 1); // chevrons
      // cracks: stepped 1-px brown lines
      const crack = (pts) => { for (const [x, y, l, down] of pts) px(g, css(0x6a5f48), x, y, down ? 1 : l, down ? l : 1); };
      crack([[4, 5, 3, 0], [6, 6, 3, 1], [7, 9, 2, 0], [8, 10, 2, 1], [25, 22, 3, 1], [24, 25, 2, 0], [23, 26, 3, 1]]);
      // dried blood runs: dark core, lighter edge
      for (const [x, y, l] of [[20, 17, 13], [9, 27, 6], [21, 31, 6]]) { px(g, css(OX), x, y, 2, l); px(g, css(OX_DK), x, y + 1, 1, l - 1); }
      px(g, css(0x8f8668), 4, 22, 2, 2); px(g, css(0x8f8668), 25, 12, 2, 1);        // scuffs
    });
    const maskM = ctx.mat({ map: maskTex.tex, side: THREE.DoubleSide });
    headC.add(new THREE.Mesh(headPart('bu-mask', (c) => c.z > 0.38 && c.y < 0.78 && c.y > -0.88 && Math.abs(c.x) < 0.86, { push: 0.014, planar: true }), maskM));
    // elastic straps around the head
    const strapM = ctx.mat({ color: 0x4a3c2e });
    const strapGeo = cached('strap', () => new THREE.TorusGeometry(1, 0.06, 3, 12, Math.PI)); // half ring round the back
    for (const y of [0.05, -0.03]) {
      const st = mesh(strapGeo, strapM, 0, y, -0.004, HW + 0.007, HD * 1.06, 0.1); st.rotation.x = -Math.PI / 2; headC.add(st);
    }
    // stained apron
    const apronTex = ctx.canvasTex(24, 40, (g, w, hh) => { // dirty canvas apron soaked in old oxblood
      g.fillStyle = '#8a8672'; g.fillRect(0, 0, w, hh);
      px(g, '#767260', 0, 0, 2, hh); px(g, '#767260', w - 2, 0, 2, hh);                 // folds at the sides
      for (let y = 6; y < hh; y += 9) px(g, '#7c7865', 0, y, w, 1);                         // creases
      for (let i = 0; i < 9; i++) { // splatter clusters: dried core + fresher rim, stepped edges
        const x = rng.int(1, w - 6), y = rng.int(2, hh - 8), sw = rng.int(3, 6), sh = rng.int(2, 5);
        px(g, css(OX), x, y, sw, sh); px(g, css(OX_DK), x + 1, y + 1, Math.max(1, sw - 2), Math.max(1, sh - 1));
        if (rng.chance(0.6)) px(g, css(OX), x + rng.int(0, sw - 1), y + sh, 1, rng.int(2, 6));   // a drip
      }
      px(g, css(OX), 0, hh - 4, w, 4); px(g, css(OX_DK), 0, hh - 2, w, 2);              // soaked hem
      for (let x = rng.int(0, 2); x < w; x += rng.int(2, 5)) {                            // uneven wicking up from it
        const l = rng.int(3, 12), bw = rng.int(1, 2); px(g, css(OX), x, hh - 4 - l, bw, l); if (l > 5) px(g, css(OX_DK), x, hh - 4 - l + 3, 1, l - 3);
      }
    });
    const apronM = ctx.mat({ map: apronTex, side: THREE.DoubleSide });
    // apron wraps the front of the body (open arcs of a cylinder, squashed to the torso's oval)
    const arc = (r, len) => cached(`apron:${r}:${len}`, () => new THREE.CylinderGeometry(r, r * 1.08, len, 8, 1, true, -0.95, 1.9));
    h.torso.add(mesh(arc(0.118, 0.46), apronM, 0, 0.3, 0.004, 1.55, 1, 1));
    h.hips.add(mesh(arc(0.112, 0.52), apronM, 0, -0.22, 0.01, 1.6, 1, 1));
    // hunched, heavy upper back
    h.torso.add(mesh(sphereGeo(10, 6), h.mats.shirt, 0, 0.56, -0.05, 0.17, 0.1, 0.11));
    // cleaver in right hand, blade towards the floor
    const cleaver = new THREE.Group();
    cleaver.add(box(ctx.mat({ color: 0x3a2618 }), 0.03, 0.12, 0.03, 0, -0.03, 0));
    const bladeTex = ctx.canvasTex(16, 24, (g, w, hh) => { // dull greenish steel, honed edge, rust and blood blocks
      g.fillStyle = css(PAL.steel); g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 3) px(g, '#686d64', x, 0, 1, hh - 3);
      px(g, '#a9ad9f', 0, hh - 3, w, 2); px(g, '#8a8f82', 0, hh - 1, w, 1);                // honed edge
      for (let i = 0; i < 6; i++) { const x = rng.int(0, w - 3), y = rng.int(4, hh - 4); px(g, css(OX), x, y, rng.int(2, 3), rng.int(1, 3)); }
      px(g, css(PAL.rust), 0, 0, w, 2); px(g, INK, 3, 3, 2, 2);                           // rusty spine, rivet
    });
    const blade = box(ctx.mat({ map: bladeTex, side: THREE.DoubleSide }), 0.012, 0.28, 0.14, 0, -0.22, 0.05);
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
      f.frequency.setValueAtTime(2600 + rng() * 900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.5);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      src.connect(f); f.connect(g); g.connect(out); src.start(t, rng()); src.stop(t + 0.6);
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
          centerOnCamera(h.root, headC, 0.05);
        }
      },
      onPhase(p) {
        if (p === 'wait') audio.growl(h.root.position, 2.4);
        if (p === 'rejected') audio.later(() => audio.growl(h.root.position, 2), 900);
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
      skin: 0xc99a74, hair: 0x241a14, hairStyle: rng.pick(['bob', 'long']), top: 'dress-shirt', print: 'none', shirt: PAL.beige, jacket: 0x4a3a2c,
      skirt: 0x3a3630, pants: 0x3a3630, height: 0.95,
    });
    const h = ctx.makeHumanoid(o);
    const skinCss = css(0xc99a74);
    let lastK = -1;
    function paint(k) { // 0 normal .. 1 eyes rolled back, jaw hanging
      const q = Math.round(k * 8); if (q === lastK) return; lastK = q;
      const kk = q / 8;
      h.face.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK, mouthCss: css(0x6a3a2e), female: true });
        if (kk > 0) {
          // pupils roll up out of sight: bone whites with an ink sliver, oxblood veins
          px(g, css(0xd9d4c0), w / 2 - 8, 16, 5, 3); px(g, css(0xd9d4c0), w / 2 + 3, 16, 5, 3);
          if (kk < 0.5) { px(g, INK, w / 2 - 7, 16, 2, 1); px(g, INK, w / 2 + 4, 16, 2, 1); }
          px(g, css(0x8a3a2c), w / 2 - 8, 18, 1, 1); px(g, css(0x8a3a2c), w / 2 + 7, 18, 1, 1);
          // jaw hangs open
          const mh = Math.round(1 + kk * 9);
          px(g, css(0x24100c), w / 2 - 3, 28, 6, mh);
          px(g, css(0xd6cfb4), w / 2 - 3, 28, 6, 1);
          px(g, rgbaOf(PAL.skinShadow, 0.5), 0, 0, w, 6); // the light falls off as the head turns over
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
            if (rng() < dt * 1.2) audio.crack(h.root.position);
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
          centerLateral(h.root, h.skull);
        }
      },
      onPhase(p) {
        if (p === 'rejected') { audio.whisper(h.root.position, 2.5); audio.later(() => audio.knock(h.root.position, 6), 1500); }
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
    const o = ctx.outfit(rng, { hairStyle: rng.pick(['short', 'bob']), jacket: rng.pick([0x3a3d36, 0x3c3c3a, 0x4d4436]), skirt: false });
    const h = ctx.makeHumanoid(o);
    const skinCss = css(o.skin);
    // the host: exhausted, staring through you
    h.face.draw((g, w, hh) => {
      ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK });
      px(g, rgbaOf(PAL.skinShadow, 0.7), w / 2 - 9, 19, 6, 3); px(g, rgbaOf(PAL.skinShadow, 0.7), w / 2 + 3, 19, 6, 3);
      px(g, css(0x4a2a24), w / 2 - 3, 29, 6, 2);
    });
    const paleTex = ctx.canvasTex(32, 32, (g, w, hh) => { // grey-olive pallor: lit blocks, shadow blocks, stepped veins
      g.fillStyle = css(PALE); g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 10; i++) px(g, css(rng.chance(0.5) ? PALE_LT : 0x969985), rng.int(0, w - 4), rng.int(0, hh - 3), rng.int(2, 5), rng.int(1, 3));
      px(g, css(0x8a8d7c), 0, hh - 4, w, 4);                                                    // underside in shadow
      for (let i = 0; i < 5; i++) { let x = rng.int(0, w - 1); for (let y = 0; y < hh; y += 3) { px(g, css(0x707a74), x, y, 1, 3); x += rng.int(-1, 1); } } // veins
    });
    const paleM = ctx.mat({ map: paleTex });
    const paleDark = ctx.mat({ color: PALE_DK });
    const nailM = ctx.mat({ color: 0x2c2a20 });
    const rider = new THREE.Group(); h.torso.add(rider);
    // emaciated body hunched behind the host + knobbly spine
    rider.add(mesh(sphereGeo(10, 8), paleM, 0, 0.44, -0.21, 0.14, 0.26, 0.085));
    for (let i = 0; i < 6; i++) rider.add(mesh(sphereGeo(6, 4), paleDark, 0, 0.26 + i * 0.07, -0.288, 0.018, 0.022, 0.018));
    // its head, rising above the host's: same rounded skull as everyone, but wrong
    const rHead = new THREE.Group(); rHead.position.set(0, 0.95, -0.13); rider.add(rHead);
    const F = hiFace();
    let lastK = -1;
    function paintRider(k) {
      const q = Math.round(k * 6); if (q === lastK) return; lastK = q; const kk = q / 6;
      F.draw((g, w, hh) => { // stepped bands of pallor (no gradient), ink eyes with a bone glint, oxblood-ink maw
        px(g, css(PALE_LT), 0, 0, w, 14); px(g, css(PALE), 0, 14, w, 14); px(g, css(0x969985), 0, 28, w, 12);
        px(g, css(PALE_DK), 0, 0, 3, hh); px(g, css(PALE_DK), w - 3, 0, 3, hh);
        px(g, css(0x6f7364), w / 2 - 11, 11, 9, 10); px(g, css(0x6f7364), w / 2 + 2, 11, 9, 10);   // sunken sockets
        const ew = Math.round(5 + kk * 2), eh = Math.round(5 + kk * 2);
        px(g, INK, w / 2 - 3 - ew, 13, ew, eh); px(g, INK, w / 2 + 3, 13, ew, eh);
        px(g, BONE, w / 2 - 6, 14, 1, 1); px(g, BONE, w / 2 + 6, 14, 1, 1);
        px(g, css(0x5e5f50), w / 2 - 1, 21, 1, 4); px(g, css(0x5e5f50), w / 2 + 1, 21, 1, 4);    // nose slits
        const mh = Math.round(2 + kk * 12), mw = Math.round(6 + kk * 8), mx = Math.round(w / 2 - mw / 2);
        px(g, css(0x1e0d0a), mx, 27, mw, mh);
        if (mh > 4) px(g, css(OX_DK), mx + 1, 29, mw - 2, mh - 4);                                   // the dark of the throat
        if (kk > 0.3) for (let x = mx; x < mx + mw; x += 2) { px(g, css(0xd6cfb4), x, 27, 1, 2); px(g, css(0xd6cfb4), x, 27 + mh - 2, 1, 2); }
      });
    }
    paintRider(0);
    const rSkull = new THREE.Group(); rSkull.scale.set(0.95, 1.05, 0.95); rHead.add(rSkull);
    rSkull.add(new THREE.Mesh(headPart('ri-skull', (c) => !isFaceDir(c)), paleM));
    const rFace = new THREE.Mesh(headPart('ri-face', isFaceDir, { push: 0.0015, planar: true }), ctx.mat({ map: F.tex }));
    rSkull.add(rFace);
    // thin, wet black hair: a shell over the crown + strands hanging down the back and sides
    const hairM = ctx.mat({ color: PAL.ink });
    rSkull.add(new THREE.Mesh(headPart('ri-hair', (c) => (c.y > 0.45 && c.z < 0.75) || c.z < -0.1, { scale: 1.04, push: 0.004 }), hairM));
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.25 + (i / 8) * 1.5); // around the sides and back
      const len = rng.range(0.18, 0.32);
      const st = mesh(limbGeo(0.012, 0.004, len, 4), hairM, Math.cos(a) * 0.09, 0.02, -Math.abs(Math.sin(a)) * 0.08 - 0.02);
      st.rotation.set(-0.15, 0, Math.cos(a) * 0.15); rSkull.add(st);
    }
    // long tapered arms over the shoulders ending in long fingers down the host's chest
    const fingers = [];
    const upperG = limbGeo(0.034, 0.026, 0.36), fingerG = limbGeo(0.008, 0.005, 1, 5);
    for (const side of [-1, 1]) {
      const arm = mesh(upperG, paleM, side * 0.14, 0.64, -0.22); arm.rotation.x = -Math.PI / 2 + 0.12; rider.add(arm);
      rider.add(mesh(sphereGeo(6, 4), paleM, side * 0.14, 0.655, 0.12, 0.034, 0.03, 0.04)); // knuckles hooked over
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Group(); f.position.set(side * (0.095 + i * 0.022), 0.65, 0.122); rider.add(f);
        const len = 0.16 + (i === 1 || i === 2 ? 0.05 : 0);
        f.add(mesh(fingerG, paleM, 0, 0, 0, 1, len, 1));
        f.add(mesh(sphereGeo(5, 3), nailM, 0, -len, 0.002, 0.008, 0.012, 0.006));
        f.userData.base = 0.05 + i * 0.03 * side;
        fingers.push(f);
      }
    }
    // legs wrapped around the host's waist
    const legG = limbGeo(0.04, 0.028, 0.3);
    for (const side of [-1, 1]) {
      const leg = mesh(legG, paleM, side * 0.17, 0.06, -0.2); leg.rotation.set(-Math.PI / 2, side * -0.55, 0); rider.add(leg);
      rider.add(mesh(sphereGeo(6, 4), paleM, side * 0.1, 0.05, 0.08, 0.03, 0.022, 0.05)); // bony foot on the belly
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
        if (p === 'rejected') audio.later(() => audio.growl(h.root.position, 1.8), 600);
        if (p === 'jumpscare') audio.giggle(h.root.position);
      },
    };
  },
});
