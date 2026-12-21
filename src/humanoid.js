// Procedural low-poly humanoid made of boxes with a pixel-art canvas face.
// Front of the body is +Z. Root sits on the floor (y = 0).
import * as THREE from 'three';
import { mat, canvasTex, noiseFill, makeRng } from './psx.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

function box(material, w, h, d, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(BOX, material);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}

function clothTex(color, seed) {
  return canvasTex(16, 16, (g, w, h) => {
    const rng = makeRng(seed);
    noiseFill(g, w, h, color, 16, rng);
    for (let i = 0; i < 6; i++) { // grime
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect((rng() * w) | 0, (rng() * h) | 0, 1 + ((rng() * 3) | 0), 1 + ((rng() * 3) | 0));
    }
  });
}

/** Default human face painter. g = 2D context on a 32x40 canvas. */
export function drawHumanFace(g, w, h, o = {}) {
  const skin = o.skinCss || '#b89a86';
  g.clearRect(0, 0, w, h);
  g.fillStyle = skin; g.fillRect(0, 0, w, h);
  // shading
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, h - 6, w, 6);
  const ey = o.eyeY ?? 17, ex = o.eyeSpread ?? 6;
  // brows
  g.fillStyle = o.browCss || '#2a1d16';
  g.fillRect(w / 2 - ex - 3, ey - 4, 6, 1); g.fillRect(w / 2 + ex - 3, ey - 4, 6, 1);
  // eyes
  g.fillStyle = '#e8e0d6';
  g.fillRect(w / 2 - ex - 2, ey - 1, 5, 3); g.fillRect(w / 2 + ex - 3, ey - 1, 5, 3);
  g.fillStyle = o.irisCss || '#1a120e';
  g.fillRect(w / 2 - ex - 1, ey - 1, 2, 3); g.fillRect(w / 2 + ex - 2, ey - 1, 2, 3);
  // nose
  g.fillStyle = 'rgba(60,30,20,0.35)'; g.fillRect(w / 2 - 1, ey + 2, 2, 6);
  g.fillStyle = 'rgba(60,30,20,0.5)'; g.fillRect(w / 2 - 2, ey + 8, 4, 1);
  // mouth
  g.fillStyle = o.mouthCss || '#6d3a34';
  g.fillRect(w / 2 - 4, ey + 12, 8, 1);
  if (o.beard) { g.fillStyle = 'rgba(30,20,15,0.6)'; g.fillRect(4, ey + 9, w - 8, h - ey - 9); }
}

/**
 * makeHumanoid(opts) -> h
 * opts: skin, shirt, pants, shoes, hair (color), hairStyle: 'short'|'long'|'bob'|'bald'|'helmet'|'cap',
 *       skirt (color|false), jacket (color|false), height (scale, default 1), width (scale),
 *       face: (g,w,h,o) => void custom face painter, faceOpts, seed
 */
export function makeHumanoid(opts = {}) {
  const seed = opts.seed ?? 1;
  const skinHex = opts.skin ?? 0xb89a86;
  const M = {
    skin: mat({ color: skinHex }),
    shirt: mat({ map: clothTex(opts.shirt ?? 0x6b6b70, seed + 1) }),
    pants: mat({ map: clothTex(opts.pants ?? 0x2f3340, seed + 2) }),
    shoes: mat({ color: opts.shoes ?? 0x1a1714 }),
    hair: mat({ color: opts.hair ?? 0x1e1712 }),
    jacket: opts.jacket ? mat({ map: clothTex(opts.jacket, seed + 3) }) : null,
  };
  const top = M.jacket || M.shirt;

  const root = new THREE.Group();
  root.name = 'humanoid';
  const body = new THREE.Group(); // scale wrapper
  const hs = opts.height ?? 1, ws = opts.width ?? 1;
  body.scale.set(ws, hs, ws);
  root.add(body);

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(box(M.pants, 0.34, 0.14, 0.2, 0, 0.0, 0));

  const torso = new THREE.Group(); hips.add(torso);
  torso.add(box(top, 0.38, 0.56, 0.22, 0, 0.32, 0));
  if (M.jacket) { // shirt peeking through the open jacket
    torso.add(box(M.shirt, 0.12, 0.5, 0.01, 0, 0.33, 0.111));
  }

  const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
  neck.add(box(M.skin, 0.09, 0.1, 0.09, 0, 0.04, 0));

  const head = new THREE.Group(); head.position.y = 0.09; neck.add(head);
  const skull = box(M.skin, 0.2, 0.25, 0.22, 0, 0.12, 0); head.add(skull);

  // face
  const faceCanvas = document.createElement('canvas'); faceCanvas.width = 32; faceCanvas.height = 40;
  const fctx = faceCanvas.getContext('2d');
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.magFilter = faceTex.minFilter = THREE.NearestFilter; faceTex.generateMipmaps = false;
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = mat({ map: faceTex, transparent: true, alphaTest: 0.05 });
  const faceMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.25), faceMat);
  faceMesh.position.set(0, 0.12, 0.1105);
  head.add(faceMesh);
  const skinCss = '#' + skinHex.toString(16).padStart(6, '0');
  const face = {
    mesh: faceMesh, canvas: faceCanvas, ctx: fctx, tex: faceTex,
    /** Repaint the face: fn(g, w, h). */
    draw(fn) { fn(fctx, 32, 40); faceTex.needsUpdate = true; },
    human(extra = {}) { this.draw((g, w, h) => drawHumanFace(g, w, h, { skinCss, ...opts.faceOpts, ...extra })); },
  };
  if (opts.face) face.draw((g, w, h) => opts.face(g, w, h, { skinCss }));
  else face.human();

  // hair
  const style = opts.hairStyle ?? 'short';
  if (style !== 'bald') {
    if (style === 'helmet') {
      const hm = mat({ color: 0xc9a227 });
      head.add(box(hm, 0.25, 0.1, 0.27, 0, 0.28, 0));
      head.add(box(hm, 0.3, 0.02, 0.32, 0, 0.235, 0.01));
    } else if (style === 'cap') {
      const cm = mat({ color: opts.capColor ?? 0x2a2e3a });
      head.add(box(cm, 0.23, 0.07, 0.24, 0, 0.27, 0));
      head.add(box(cm, 0.2, 0.02, 0.1, 0, 0.245, 0.15));
    } else {
      head.add(box(M.hair, 0.22, 0.06, 0.24, 0, 0.27, -0.005));
      head.add(box(M.hair, 0.22, 0.22, 0.04, 0, 0.16, -0.12));
      head.add(box(M.hair, 0.025, 0.16, 0.2, -0.11, 0.18, -0.01));
      head.add(box(M.hair, 0.025, 0.16, 0.2, 0.11, 0.18, -0.01));
      if (style === 'bob' || style === 'long') {
        head.add(box(M.hair, 0.24, 0.06, 0.04, 0, 0.23, 0.11)); // fringe
        const len = style === 'long' ? 0.42 : 0.2;
        head.add(box(M.hair, 0.25, len, 0.06, 0, 0.2 - len / 2 + 0.05, -0.12));
        head.add(box(M.hair, 0.03, len, 0.22, -0.125, 0.2 - len / 2 + 0.05, -0.01));
        head.add(box(M.hair, 0.03, len, 0.22, 0.125, 0.2 - len / 2 + 0.05, -0.01));
      }
    }
  }

  function makeArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(0.235 * side, 0.56, 0); torso.add(shoulder);
    const upper = box(top, 0.09, 0.3, 0.1, 0, -0.15, 0); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; shoulder.add(elbow);
    const fore = box(top, 0.08, 0.27, 0.09, 0, -0.135, 0); elbow.add(fore);
    const hand = box(M.skin, 0.07, 0.09, 0.05, 0, -0.32, 0); elbow.add(hand);
    shoulder.rotation.z = 0.06 * side;
    return { shoulder, upper, elbow, fore, hand };
  }
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(0.095 * side, -0.02, 0); hips.add(hip);
    const thigh = box(M.pants, 0.13, 0.45, 0.14, 0, -0.225, 0); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const shin = box(M.pants, 0.11, 0.44, 0.12, 0, -0.22, 0); knee.add(shin);
    const foot = box(M.shoes, 0.1, 0.07, 0.22, 0, -0.455, 0.04); knee.add(foot);
    return { hip, thigh, knee, shin, foot };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  const legL = makeLeg(-1), legR = makeLeg(1);

  if (opts.skirt) {
    const sm = mat({ map: clothTex(opts.skirt, seed + 4) });
    const skirt = box(sm, 0.4, 0.5, 0.26, 0, -0.22, 0);
    hips.add(skirt);
    // skirts show skin on the shins
    legL.shin.material = M.skin; legR.shin.material = M.skin;
    legL.thigh.visible = legR.thigh.visible = false;
  }

  const h = {
    root, body, hips, torso, neck, head, skull, face, armL, armR, legL, legR, mats: M,
    height: 1.72 * hs,
    /** Attach a prop to a hand ('L'|'R'). */
    holdInHand(side, obj) { (side === 'L' ? armL : armR).elbow.add(obj); obj.position.y += -0.38; return obj; },
  };
  return h;
}

/** Standard walk cycle. phase in radians, amt 0..1. o: { stiff, limp, armSwing, bob } */
export function walkCycle(h, phase, amt = 1, o = {}) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const stride = (o.stiff ? 0.25 : 0.45) * amt;
  h.legL.hip.rotation.x = s * stride;
  h.legR.hip.rotation.x = -s * stride * (o.limp ? 0.4 : 1);
  h.legL.knee.rotation.x = Math.max(0, -c) * 0.7 * amt;
  h.legR.knee.rotation.x = Math.max(0, c) * 0.7 * amt * (o.limp ? 0.3 : 1);
  const arm = (o.armSwing ?? 0.35) * amt;
  h.armL.shoulder.rotation.x = -s * arm;
  h.armR.shoulder.rotation.x = s * arm;
  h.armL.elbow.rotation.x = -0.15 * amt; h.armR.elbow.rotation.x = -0.15 * amt;
  h.hips.position.y = 0.95 + Math.abs(c) * (o.bob ?? 0.03) * amt - (o.limp ? Math.max(0, s) * 0.04 : 0);
  h.torso.rotation.y = s * 0.06 * amt;
}

/** Subtle idle breathing / weight shift. */
export function idlePose(h, t, amt = 1) {
  h.legL.hip.rotation.x *= 0.85; h.legR.hip.rotation.x *= 0.85;
  h.legL.knee.rotation.x *= 0.85; h.legR.knee.rotation.x *= 0.85;
  h.armL.shoulder.rotation.x *= 0.85; h.armR.shoulder.rotation.x *= 0.85;
  h.hips.position.y = 0.95 + Math.sin(t * 1.7) * 0.004 * amt;
  h.torso.rotation.x = Math.sin(t * 1.7) * 0.01 * amt;
}
