// PS2-style low-poly humanoid: lofted torso and limbs, mitten hands, chunky shoes, baggy jeans.
// Front of the body is +Z. Root sits on the floor (y = 0). See src/style/CONTRACT.md.
import * as THREE from 'three';
import { buildHead, drawHumanFace } from './style/face.js';
import { makeClothing } from './style/clothes.js';
export { drawHumanFace };

// ---------------------------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------------------------

/**
 * Loft a tube through elliptical rings stacked along Y.
 * rings: [{ y, rx, rz, cx = 0, cz = 0 }] bottom -> top.
 * WRAP UVs: u = 0.5 at front (+Z), u = 0.25 at +X, u = 0/1 at the back. v = 0 bottom ring, 1 top ring.
 * opts: sides, capTop, capBottom, arc: [u0, u1] (partial wrap, e.g. an open jacket)
 */
function loft(rings, { sides = 8, capTop = false, capBottom = false, arc = null } = {}) {
  const pos = [], uv = [], idx = [];
  const u0 = arc ? arc[0] : 0, u1 = arc ? arc[1] : 1;
  const y0 = rings[0].y, y1 = rings[rings.length - 1].y;
  const cols = sides + 1;
  for (const r of rings) {
    const v = (r.y - y0) / (y1 - y0 || 1);
    for (let j = 0; j <= sides; j++) {
      const u = u0 + (u1 - u0) * (j / sides);
      const th = (u - 0.5) * Math.PI * 2;
      pos.push((r.cx || 0) - Math.sin(th) * r.rx, r.y, (r.cz || 0) + Math.cos(th) * r.rz);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const cap = (ri, up) => {
    const r = rings[ri];
    const ci = pos.length / 3;
    pos.push(r.cx || 0, r.y, r.cz || 0); uv.push(0.5, up ? 1 : 0);
    const base = ri * cols;
    for (let j = 0; j < sides; j++) {
      if (up) idx.push(ci, base + j + 1, base + j);
      else idx.push(ci, base + j, base + j + 1);
    }
  };
  if (capTop) cap(rings.length - 1, true);
  if (capBottom) cap(0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Merge geometries (each converted to non-indexed) into one. */
function merge(geos) {
  const P = [], N = [], U = [];
  for (let g of geos) {
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    U.push(...(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2)));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return out;
}

/** Remap Y so [center - len/2, center + len/2] -> [-0.5, 0.5]. Mesh then uses scale.y = len, position.y = center
 *  (same convention as the old box parts, which monster packs stretch). */
function unitY(g, center, len) { g.translate(0, -center, 0); g.scale(1, 1 / len, 1); g.computeVertexNormals(); return g; }

const GEO = new Map();
function cached(key, fn) { if (!GEO.has(key)) { const g = fn(); g.userData.shared = true; GEO.set(key, g); } return GEO.get(key); }

// ---- body parts (all built in the joint's local space) ----

const torsoGeo = () => cached('torso', () => loft([
  { y: 0.03, rx: 0.150, rz: 0.098 },
  { y: 0.16, rx: 0.152, rz: 0.102 },
  { y: 0.30, rx: 0.172, rz: 0.112, cz: 0.004 },
  { y: 0.44, rx: 0.188, rz: 0.112, cz: 0.006 },
  { y: 0.53, rx: 0.190, rz: 0.104, cz: 0.002 },
  { y: 0.575, rx: 0.180, rz: 0.094 },        // shoulder line (meets the deltoid caps)
  { y: 0.615, rx: 0.120, rz: 0.080 },        // trapezius slope
  { y: 0.655, rx: 0.068, rz: 0.066, cz: -0.004 }, // base of a thick neck
], { sides: 10, capTop: true }));

const pelvisGeo = () => cached('pelvis', () => loft([
  { y: -0.13, rx: 0.165, rz: 0.104 },
  { y: -0.05, rx: 0.162, rz: 0.106 },
  { y: 0.05, rx: 0.152, rz: 0.100 },
], { sides: 10, capBottom: true }));

const neckGeo = () => cached('neck', () => unitY(loft([
  { y: -0.01, rx: 0.066, rz: 0.064 }, { y: 0.06, rx: 0.06, rz: 0.06 }, { y: 0.13, rx: 0.055, rz: 0.056, cz: 0.006 },
], { sides: 8 }), 0.04, 0.1));

const upperArmGeo = () => cached('uarm', () => unitY(loft([
  { y: -0.31, rx: 0.044, rz: 0.046 },
  { y: -0.22, rx: 0.050, rz: 0.052 },
  { y: -0.10, rx: 0.058, rz: 0.058 },
  { y: -0.03, rx: 0.056, rz: 0.056 },
  { y: 0.012, rx: 0.054, rz: 0.054 }, // rounded deltoid cap, sinks into the shoulder line
  { y: 0.03, rx: 0.036, rz: 0.04 },
], { sides: 8, capTop: true }), -0.15, 0.3));

const foreArmGeo = () => cached('farm', () => unitY(loft([
  { y: -0.285, rx: 0.033, rz: 0.03 },
  { y: -0.20, rx: 0.038, rz: 0.036 },
  { y: -0.08, rx: 0.044, rz: 0.042 },
  { y: 0.02, rx: 0.044, rz: 0.044 },
], { sides: 8 }), -0.135, 0.27));

/** Mitten hand with fingers curling slightly forward, plus a thumb (side = -1 left, +1 right). */
const handGeo = (side) => cached('hand' + side, () => {
  const palm = loft([
    { y: -0.085, rx: 0.016, rz: 0.012, cz: 0.012 }, // fingertips curl forward
    { y: -0.065, rx: 0.030, rz: 0.017, cz: 0.008 },
    { y: -0.03, rx: 0.036, rz: 0.019, cz: 0.002 },
    { y: 0.0, rx: 0.035, rz: 0.020 },
    { y: 0.03, rx: 0.028, rz: 0.019 },
    { y: 0.045, rx: 0.022, rz: 0.018 },
  ], { sides: 6, capTop: true, capBottom: true });
  const thumb = loft([
    { y: -0.035, rx: 0.009, rz: 0.009 }, { y: -0.01, rx: 0.012, rz: 0.012 }, { y: 0.02, rx: 0.012, rz: 0.012 },
  ], { sides: 5, capBottom: true });
  // thumb sits on the front of the palm, angled forward/down and toward the body
  thumb.rotateX(0.25); thumb.rotateZ(-side * 0.45); thumb.translate(side * 0.03, -0.014, 0.01);
  // the whole hand is rotated so the palm faces the thigh (thumb forward)
  const g = merge([palm, thumb]);
  g.computeVertexNormals();
  return g;
});

const thighGeo = (baggy) => cached('thigh' + baggy, () => unitY(loft([
  { y: -0.46, rx: 0.068 + baggy * 0.006, rz: 0.072 + baggy * 0.006 },
  { y: -0.30, rx: 0.074 + baggy * 0.008, rz: 0.078 + baggy * 0.008 },
  { y: -0.12, rx: 0.084 + baggy * 0.006, rz: 0.088 + baggy * 0.006 },
  { y: 0.03, rx: 0.088, rz: 0.092 },
], { sides: 8 }), -0.225, 0.45));

const shinGeo = (baggy) => cached('shin' + baggy, () => unitY(baggy
  ? loft([ // baggy jeans: flare and bunch over the shoe
    { y: -0.445, rx: 0.088, rz: 0.098, cz: 0.012 },
    { y: -0.41, rx: 0.084, rz: 0.090, cz: 0.008 },
    { y: -0.37, rx: 0.074, rz: 0.080, cz: 0.004 }, // bunch fold
    { y: -0.33, rx: 0.077, rz: 0.082, cz: 0.004 },
    { y: -0.18, rx: 0.066, rz: 0.070 },
    { y: 0.02, rx: 0.068, rz: 0.072 },
  ], { sides: 8, capBottom: true })
  : loft([ // slim (bare legs / tight trousers)
    { y: -0.44, rx: 0.032, rz: 0.034 },
    { y: -0.30, rx: 0.040, rz: 0.044, cz: -0.004 },
    { y: -0.15, rx: 0.050, rz: 0.056, cz: -0.008 }, // calf
    { y: 0.02, rx: 0.052, rz: 0.054 },
  ], { sides: 8 }), -0.22, 0.44));

/** Chunky shoe: thick sole, rounded toe cap, padded collar. Local origin = old foot centre. */
const shoeGeo = () => cached('shoe', () => {
  const upper = loft([
    { y: -0.105, rx: 0.045, rz: 0.020 }, // heel
    { y: -0.06, rx: 0.054, rz: 0.040 },
    { y: 0.01, rx: 0.056, rz: 0.042 },
    { y: 0.08, rx: 0.052, rz: 0.036 },
    { y: 0.125, rx: 0.036, rz: 0.024 }, // toe
    { y: 0.14, rx: 0.012, rz: 0.010 },
  ], { sides: 8, capBottom: true, capTop: true });
  // loft runs along +Y: lay it along +Z (toe forward), flatten the bottom onto the sole
  upper.rotateX(Math.PI / 2);
  upper.scale(1, 1, 1);
  upper.translate(0, 0.012, 0.02);
  const p = upper.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.006) p.setY(i, -0.006);
  upper.computeVertexNormals();
  const sole = new THREE.BoxGeometry(0.118, 0.03, 0.265); sole.translate(0, -0.02, 0.022);
  const collar = loft([{ y: 0.0, rx: 0.05, rz: 0.05 }, { y: 0.03, rx: 0.046, rz: 0.048 }], { sides: 8 });
  collar.translate(0, 0.03, -0.035);
  return merge([upper, sole, collar]);
});

const skirtGeo = () => cached('skirt', () => {
  const g = loft([
    { y: -0.46, rx: 0.235, rz: 0.17, cz: 0.01 },
    { y: -0.25, rx: 0.205, rz: 0.15 },
    { y: -0.05, rx: 0.172, rz: 0.115 },
    { y: 0.06, rx: 0.158, rz: 0.104 },
  ], { sides: 10 });
  return g;
});

const jacketGeo = () => cached('jacket', () => loft([
  { y: 0.0, rx: 0.165, rz: 0.115 },
  { y: 0.16, rx: 0.167, rz: 0.118 },
  { y: 0.30, rx: 0.186, rz: 0.126, cz: 0.004 },
  { y: 0.44, rx: 0.201, rz: 0.125, cz: 0.006 },
  { y: 0.53, rx: 0.199, rz: 0.113, cz: 0.002 },
  { y: 0.585, rx: 0.152, rz: 0.092 },
  { y: 0.62, rx: 0.08, rz: 0.068 },
], { sides: 12, arc: [0.56, 1.44] }));  // wraps from just right of front, round the back, to just left: open front

const collarGeo = () => cached('collar', () => loft([
  { y: 0.585, rx: 0.1, rz: 0.075 }, { y: 0.66, rx: 0.115, rz: 0.088, cz: -0.012 },
], { sides: 10, arc: [0.6, 1.4] }));

const lapelGeo = (side) => cached('lapel' + side, () => {
  // flat folded-back strip along the open edge of the jacket
  const g = new THREE.BoxGeometry(0.045, 0.5, 0.012);
  g.rotateZ(side * 0.1);
  g.translate(side * 0.085, 0.33, 0.118);
  return g;
});

function part(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}

/** Mesh using a unitY() geometry: scale.y = len, position.y = center. */
function sized(geo, material, center, len) {
  const m = new THREE.Mesh(geo, material);
  m.scale.y = len; m.position.y = center;
  return m;
}

// ---------------------------------------------------------------------------------------------

/**
 * makeHumanoid(opts) -> h   (opts documented in CONTRACT.md / kit.outfit)
 */
export function makeHumanoid(opts = {}) {
  const M = makeClothing(opts);
  const top = M.shirt;
  const baggy = opts.pantsStyle === 'slacks' ? 0 : 1;

  const root = new THREE.Group();
  root.name = 'humanoid';
  const body = new THREE.Group();
  const hs = opts.height ?? 1, ws = opts.width ?? 1;
  body.scale.set(ws, hs, ws);
  root.add(body);

  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  hips.add(part(pelvisGeo(), M.hipsPants || M.pants));

  const torso = new THREE.Group(); hips.add(torso);
  torso.add(part(torsoGeo(), top));
  if (M.jacket) {
    M.jacket.side = THREE.DoubleSide;
    torso.add(part(jacketGeo(), M.jacket));
    torso.add(part(collarGeo(), M.jacket));
    torso.add(part(lapelGeo(-1), M.jacket));
    torso.add(part(lapelGeo(1), M.jacket));
  }

  const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
  neck.add(sized(neckGeo(), M.skin, 0.04, 0.1));

  const head = new THREE.Group(); head.position.y = 0.09; neck.add(head);
  const headShape = new THREE.Group(); headShape.scale.setScalar(1.1); headShape.position.y = -0.01; head.add(headShape);
  const { skull, face } = buildHead(headShape, M, opts);

  function makeArm(side) {
    const shoulder = new THREE.Group(); shoulder.position.set(0.235 * side, 0.56, 0); torso.add(shoulder);
    const upper = sized(upperArmGeo(), M.upperArm || top, -0.15, 0.3); shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; shoulder.add(elbow);
    const fore = sized(foreArmGeo(), M.foreArm || top, -0.135, 0.27); elbow.add(fore);
    const hand = part(handGeo(side), M.skin, 0, -0.32, 0);
    hand.scale.setScalar(1.2);
    hand.rotation.y = -side * 1.2; // palm toward the thigh, thumb forward
    elbow.add(hand);
    shoulder.rotation.z = 0.07 * side;
    elbow.rotation.x = -0.08;
    return { shoulder, upper, elbow, fore, hand };
  }
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(0.095 * side, -0.02, 0); hips.add(hip);
    const thigh = sized(thighGeo(baggy), M.pants, -0.225, 0.45); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const shin = sized(shinGeo(M.skirt ? 0 : baggy), M.pants, -0.22, 0.44); knee.add(shin);
    const foot = part(shoeGeo(), M.shoes, 0, -0.455, 0.04); knee.add(foot);
    return { hip, thigh, knee, shin, foot };
  }
  const armL = makeArm(-1), armR = makeArm(1);
  const legL = makeLeg(-1), legR = makeLeg(1);

  if (M.skirt) {
    M.skirt.side = THREE.DoubleSide;
    hips.add(part(skirtGeo(), M.skirt));
    legL.shin.material = M.skin; legR.shin.material = M.skin;
    legL.thigh.visible = legR.thigh.visible = false;
  }

  return {
    root, body, hips, torso, neck, head, skull, face, armL, armR, legL, legR, mats: M,
    height: 1.72 * hs,
    /** Attach a prop to a hand ('L'|'R'). */
    holdInHand(side, obj) { (side === 'L' ? armL : armR).elbow.add(obj); obj.position.y += -0.38; return obj; },
  };
}

/** Standard walk cycle. phase in radians, amt 0..1. o: { stiff, limp, armSwing, bob } */
export function walkCycle(h, phase, amt = 1, o = {}) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const stride = (o.stiff ? 0.25 : 0.45) * amt;
  const limp = o.limp ? 0.4 : 1;
  h.legL.hip.rotation.x = s * stride;
  h.legR.hip.rotation.x = -s * stride * limp;
  const kL = Math.max(0, -c) * 0.7 * amt, kR = Math.max(0, c) * 0.7 * amt * (o.limp ? 0.3 : 1);
  h.legL.knee.rotation.x = kL;
  h.legR.knee.rotation.x = kR;
  // foot roll: toes lift on the forward swing, heel lifts on push-off
  h.legL.foot.rotation.x = -s * 0.25 * amt - kL * 0.3;
  h.legR.foot.rotation.x = s * 0.25 * amt * limp - kR * 0.3;
  const arm = (o.armSwing ?? 0.35) * amt;
  h.armL.shoulder.rotation.x = -s * arm;
  h.armR.shoulder.rotation.x = s * arm;
  h.armL.elbow.rotation.x = (-0.15 - Math.max(0, s) * 0.15) * amt;
  h.armR.elbow.rotation.x = (-0.15 - Math.max(0, -s) * 0.15) * amt;
  h.hips.position.y = 0.95 + Math.abs(c) * (o.bob ?? 0.03) * amt - (o.limp ? Math.max(0, s) * 0.04 : 0);
  h.hips.rotation.y = -s * 0.05 * amt; // hips swing with the legs
  h.torso.rotation.y = s * 0.1 * amt;  // shoulders counter-rotate
  h.hips.rotation.z = c * 0.02 * amt;
}

/** Subtle idle breathing / weight shift. */
export function idlePose(h, t, amt = 1) {
  h.legL.hip.rotation.x *= 0.85; h.legR.hip.rotation.x *= 0.85;
  h.legL.knee.rotation.x *= 0.85; h.legR.knee.rotation.x *= 0.85;
  h.legL.foot.rotation.x *= 0.85; h.legR.foot.rotation.x *= 0.85;
  h.armL.shoulder.rotation.x *= 0.85; h.armR.shoulder.rotation.x *= 0.85;
  h.hips.rotation.y *= 0.85; h.torso.rotation.y *= 0.85; h.hips.rotation.z *= 0.85;
  h.hips.position.y = 0.95 + Math.sin(t * 1.7) * 0.004 * amt;
  h.torso.rotation.x = Math.sin(t * 1.7) * 0.01 * amt;
}
