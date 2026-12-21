// Faceted low-poly humanoid (flat-shaded planes + pixel textures): lofted torso and limbs, angular hands,
// rolled sleeves, straight legs, loafers.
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
// Style: clean faceted low-poly. Few sides (6-8) so flat shading reads as crisp planes; lanky office-worker
// proportions (narrow waist, square shoulder planes, straight legs), angular oversized hands.

const torsoGeo = () => cached('torso', () => loft([
  { y: 0.03, rx: 0.146, rz: 0.090 },
  { y: 0.17, rx: 0.144, rz: 0.092 },             // narrow waist
  { y: 0.31, rx: 0.160, rz: 0.100, cz: 0.004 },
  { y: 0.45, rx: 0.180, rz: 0.104, cz: 0.006 },  // chest plane
  { y: 0.53, rx: 0.198, rz: 0.098, cz: 0.002 },
  { y: 0.585, rx: 0.205, rz: 0.088 },            // square shoulder plane: covers the top of the arms
  { y: 0.605, rx: 0.15, rz: 0.078 },             // trapezius slope
  { y: 0.625, rx: 0.095, rz: 0.07 },
  { y: 0.652, rx: 0.066, rz: 0.062, cz: -0.004 },// base of the neck
], { sides: 8, capTop: true }));

const pelvisGeo = () => cached('pelvis', () => loft([
  { y: -0.13, rx: 0.152, rz: 0.098 },
  { y: -0.05, rx: 0.152, rz: 0.100 },
  { y: 0.05, rx: 0.147, rz: 0.092 },
], { sides: 8, capBottom: true }));

const neckGeo = () => cached('neck', () => unitY(loft([
  { y: -0.01, rx: 0.062, rz: 0.060 }, { y: 0.06, rx: 0.054, rz: 0.054 }, { y: 0.13, rx: 0.05, rz: 0.052, cz: 0.006 },
], { sides: 6 }), 0.04, 0.1));

const upperArmGeo = () => cached('uarm', () => unitY(loft([
  { y: -0.31, rx: 0.044, rz: 0.044 },
  { y: -0.21, rx: 0.047, rz: 0.048 },
  { y: -0.09, rx: 0.053, rz: 0.053 },
  { y: -0.025, rx: 0.052, rz: 0.053 },
  { y: 0.0, rx: 0.046, rz: 0.048 },   // flat deltoid top, hidden under the shoulder plane
  { y: 0.014, rx: 0.03, rz: 0.034 },
], { sides: 6, capTop: true }), -0.15, 0.3));

const foreArmGeo = () => cached('farm', () => unitY(loft([
  { y: -0.285, rx: 0.031, rz: 0.027 }, // wrist
  { y: -0.20, rx: 0.036, rz: 0.032 },
  { y: -0.08, rx: 0.043, rz: 0.040 },
  { y: 0.02, rx: 0.043, rz: 0.042 },
], { sides: 6 }), -0.135, 0.27));

/** Rolled-up sleeve: a stepped ring of folded cloth just below the elbow (on the elbow joint). */
const cuffGeo = () => cached('cuff', () => loft([
  { y: -0.085, rx: 0.046, rz: 0.044 },
  { y: -0.08, rx: 0.055, rz: 0.053 },   // lower fold
  { y: -0.055, rx: 0.056, rz: 0.054 },
  { y: -0.05, rx: 0.051, rz: 0.050 },   // step in
  { y: -0.045, rx: 0.058, rz: 0.056 },  // upper fold (bigger: stepped volume)
  { y: -0.012, rx: 0.058, rz: 0.056 },
  { y: 0.0, rx: 0.050, rz: 0.050 },
], { sides: 6 }));

/** Angular oversized hand: blocky palm, one finger block bent slightly forward, a thumb wedge.
 *  Built with the palm facing -X/+X sideways (side = -1 left, +1 right); the arm turns it to face the thigh. */
const handGeo = (side) => cached('hand' + side, () => {
  const palm = new THREE.BoxGeometry(0.078, 0.078, 0.032); palm.translate(0, -0.012, 0);
  // taper the palm toward the wrist so it isn't a plain brick
  const pp = palm.attributes.position;
  for (let i = 0; i < pp.count; i++) if (pp.getY(i) > 0.0) pp.setX(i, pp.getX(i) * 0.78);
  const fingers = new THREE.BoxGeometry(0.074, 0.052, 0.027);
  const fp = fingers.attributes.position;
  for (let i = 0; i < fp.count; i++) if (fp.getY(i) < 0) { fp.setX(i, fp.getX(i) * 0.86); fp.setZ(i, fp.getZ(i) * 0.8); }
  fingers.rotateX(0.18); fingers.translate(0, -0.074, 0.005);        // curled a little forward
  const tip = new THREE.BoxGeometry(0.064, 0.022, 0.024); tip.rotateX(0.45); tip.translate(0, -0.1, 0.013);
  const thumb = new THREE.BoxGeometry(0.024, 0.05, 0.024);
  const tp = thumb.attributes.position;
  for (let i = 0; i < tp.count; i++) if (tp.getY(i) < 0) { tp.setX(i, tp.getX(i) * 0.7); tp.setZ(i, tp.getZ(i) * 0.7); } // wedge
  // tip (the narrow end, -Y) leans toward the palm (+Z) and away from the fingers (side * X): root tucked at
  // the wrist, tip hanging forward-down once the arm turns the palm to the thigh
  thumb.rotateX(-0.3); thumb.rotateZ(side * 0.42); thumb.translate(side * 0.044, -0.03, 0.014);
  const g = merge([palm, fingers, tip, thumb]);
  g.computeVertexNormals();
  return g;
});

/** Closed fist for holding things (same frame as handGeo; palm side = +Z). The fingers roll into a bundle
 *  in front of the palm, the knuckles make a ridge at the bottom and the thumb locks across the front. */
const FIST_CENTER = new THREE.Vector3(0, -0.045, 0.03); // where a handle passes through (hand frame, unscaled)
const fistGeo = (side) => cached('fist' + side, () => {
  const palm = new THREE.BoxGeometry(0.078, 0.078, 0.032); palm.translate(0, -0.012, 0);
  const pp = palm.attributes.position;
  for (let i = 0; i < pp.count; i++) if (pp.getY(i) > 0.0) pp.setX(i, pp.getX(i) * 0.78);
  const knuckles = new THREE.BoxGeometry(0.076, 0.03, 0.05); knuckles.translate(0, -0.064, 0.02);
  const bundle = new THREE.BoxGeometry(0.07, 0.046, 0.03);   // curled fingers wrapped round the handle
  const bp = bundle.attributes.position;
  for (let i = 0; i < bp.count; i++) if (bp.getZ(i) > 0) bp.setY(i, bp.getY(i) * 0.8);
  bundle.translate(0, -0.042, 0.05);
  const thumb = new THREE.BoxGeometry(0.024, 0.05, 0.022);
  thumb.rotateZ(-side * 0.95); thumb.translate(side * 0.008, -0.026, 0.068);
  const g = merge([palm, knuckles, bundle, thumb]);
  g.computeVertexNormals();
  return g;
});

/** Straight legs. kind: 'slacks' (straight trousers), 'jeans' (a touch wider, small break at the hem),
 *  'bare' (skin under a skirt: calf shape). */
const thighGeo = (kind) => cached('thigh' + kind, () => {
  const w = kind === 'jeans' ? 0.006 : kind === 'bare' ? -0.012 : 0;
  return unitY(loft([
    { y: -0.46, rx: 0.062 + w, rz: 0.064 + w },
    { y: -0.30, rx: 0.068 + w, rz: 0.071 + w },
    { y: -0.12, rx: 0.077 + w, rz: 0.081 + w },
    { y: 0.03, rx: 0.084, rz: 0.088 },
  ], { sides: 6 }), -0.225, 0.45);
});

const shinGeo = (kind) => cached('shin' + kind, () => unitY(kind === 'bare'
  ? loft([
    { y: -0.44, rx: 0.031, rz: 0.033 },
    { y: -0.30, rx: 0.039, rz: 0.043, cz: -0.004 },
    { y: -0.15, rx: 0.049, rz: 0.055, cz: -0.008 }, // calf
    { y: 0.02, rx: 0.05, rz: 0.052 },
  ], { sides: 6 })
  : loft([ // straight trouser leg, hem resting on the shoe
    { y: -0.445, rx: 0.066 + (kind === 'jeans' ? 0.008 : 0), rz: 0.072 + (kind === 'jeans' ? 0.008 : 0), cz: 0.008 },
    { y: -0.40, rx: 0.063 + (kind === 'jeans' ? 0.006 : 0), rz: 0.067 + (kind === 'jeans' ? 0.006 : 0), cz: 0.004 },
    { y: -0.20, rx: 0.062, rz: 0.065 },
    { y: 0.02, rx: 0.066, rz: 0.07 },
  ], { sides: 6, capBottom: true }), -0.22, 0.44));

/** Low loafer: slim faceted upper, flat thin sole, a raised strap (apron) across the instep.
 *  Local origin = old foot centre. Two tones come from the clothes texture. */
const shoeGeo = () => cached('shoe', () => {
  const upper = loft([
    { y: -0.105, rx: 0.040, rz: 0.018 }, // heel
    { y: -0.06, rx: 0.046, rz: 0.030 },
    { y: 0.01, rx: 0.048, rz: 0.030 },
    { y: 0.075, rx: 0.044, rz: 0.024 },
    { y: 0.12, rx: 0.032, rz: 0.016 },  // toe
    { y: 0.138, rx: 0.014, rz: 0.008 },
  ], { sides: 6, capBottom: true, capTop: true });
  upper.rotateX(Math.PI / 2);
  upper.translate(0, 0.0, 0.02);
  const p = upper.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.008) p.setY(i, -0.008);
  upper.computeVertexNormals();
  const sole = new THREE.BoxGeometry(0.1, 0.018, 0.255); sole.translate(0, -0.016, 0.022);
  const heel = new THREE.BoxGeometry(0.086, 0.012, 0.06); heel.translate(0, -0.03, -0.07);
  const strap = new THREE.BoxGeometry(0.084, 0.012, 0.03); strap.translate(0, 0.026, 0.045); // loafer apron strap
  return merge([upper, sole, heel, strap]);
});

const skirtGeo = () => cached('skirt', () => loft([
  { y: -0.46, rx: 0.225, rz: 0.165, cz: 0.01 },
  { y: -0.25, rx: 0.198, rz: 0.145 },
  { y: -0.05, rx: 0.165, rz: 0.11 },
  { y: 0.06, rx: 0.152, rz: 0.098 },
], { sides: 8 }));

const jacketGeo = () => cached('jacket', () => loft([
  { y: 0.0, rx: 0.160, rz: 0.108 },
  { y: 0.17, rx: 0.159, rz: 0.110 },
  { y: 0.31, rx: 0.175, rz: 0.118, cz: 0.004 },
  { y: 0.45, rx: 0.194, rz: 0.118, cz: 0.006 },
  { y: 0.535, rx: 0.201, rz: 0.108, cz: 0.002 },
  { y: 0.585, rx: 0.156, rz: 0.09 },
  { y: 0.62, rx: 0.08, rz: 0.068 },
], { sides: 10, arc: [0.56, 1.44] }));  // wraps from just right of front, round the back, to just left: open front

const collarGeo = () => cached('collar', () => loft([
  { y: 0.585, rx: 0.1, rz: 0.075 }, { y: 0.66, rx: 0.115, rz: 0.088, cz: -0.012 },
], { sides: 8, arc: [0.6, 1.4] }));

/** Shirt collar: a band round the back of the neck + two pointed wings folded down at the front (open V). */
const shirtCollarGeo = () => cached('shirtCollar', () => {
  const band = loft([{ y: 0.6, rx: 0.074, rz: 0.07 }, { y: 0.655, rx: 0.08, rz: 0.075, cz: -0.004 }], { sides: 8, arc: [0.62, 1.38] });
  const wing = (s) => {
    const w = new THREE.BoxGeometry(0.08, 0.058, 0.012);
    const wp = w.attributes.position; // point the lower outer corner
    for (let i = 0; i < wp.count; i++) if (wp.getY(i) < 0 && wp.getX(i) * s > 0) wp.setY(i, wp.getY(i) - 0.018);
    w.rotateX(-0.45); w.rotateZ(-s * 0.55); w.rotateY(s * 0.35); // outer point down, outer edge wraps back round the neck
    w.translate(s * 0.052, 0.612, 0.072);
    return w;
  };
  return merge([band, wing(-1), wing(1)]);
});

const lapelGeo = (side) => cached('lapel' + side, () => {
  const g = new THREE.BoxGeometry(0.045, 0.5, 0.012);
  g.rotateZ(-side * 0.1); // V: wide at the collar, narrowing toward the waist
  g.translate(side * 0.085, 0.33, 0.112);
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
  // straight legs: 'slacks' for trousers / scrubs, 'jeans' a touch wider; bare skin under skirts
  const legKind = (opts.pantsStyle === 'jeans' || opts.pantsStyle === 'baggy' || opts.denim) ? 'jeans' : 'slacks';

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
  // collared shirts get a real collar (open V); the shirt material covers it
  const collared = opts.top === 'dress-shirt' || opts.collar === true || (!opts.top && opts.shirt != null && !M.jacket);
  if (collared && !M.jacket) torso.add(part(shirtCollarGeo(), M.collar || top));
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
    const hand = part(handGeo(side), M.skin, 0, -0.30, 0);
    hand.scale.setScalar(1.22);       // slightly oversized, angular
    hand.rotation.y = -side * 1.35;   // palm toward the thigh, thumb forward
    elbow.add(hand);
    // rolled-up sleeve: bare forearm + a folded cuff of sleeve cloth below the elbow
    let cuff = null;
    const rolled = opts.sleeves === 'rolled' || opts.rolled === true; // office-worker look (reference)
    if (rolled) fore.material = M.skin;
    const bareForearm = fore.material === M.skin;
    if (rolled || (bareForearm && opts.top !== 'tee' && opts.top !== 'scrubs')) {
      cuff = part(cuffGeo(), M.cuff || M.upperArm || top, 0, -0.005, 0);
      elbow.add(cuff);
    }
    shoulder.rotation.z = 0.07 * side;
    elbow.rotation.x = -0.08;
    return { shoulder, upper, elbow, fore, hand, cuff };
  }
  function makeLeg(side) {
    const hip = new THREE.Group(); hip.position.set(0.095 * side, -0.02, 0); hips.add(hip);
    const thigh = sized(thighGeo(M.skirt ? 'bare' : legKind), M.pants, -0.225, 0.45); hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
    const shin = sized(shinGeo(M.skirt ? 'bare' : legKind), M.pants, -0.22, 0.44); knee.add(shin);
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
    /**
     * Put a prop in a hand ('L'|'R'). The hand closes into a fist and the prop hangs from a grip point at
     * the centre of that fist, turned with the hand (so a briefcase handle runs front-to-back through it).
     * Author props with their handle at the origin. opts.align = 'arm' keeps the forearm's frame instead;
     * opts.grip = 'palm' rests a flat object on an open, upturned palm (a phone being looked at).
     */
    holdInHand(side, obj, opts = {}) {
      const arm = side === 'L' ? armL : armR, sn = side === 'L' ? -1 : 1;
      if (opts.grip === 'palm') {
        // flat object resting on an open palm turned up (phone, note): no fist, the hand faces the forearm's
        // +Z (up when the forearm is raised). Author the object lying flat in X/Y with its top face toward +Z.
        arm.hand.rotation.y = 0;
        if (!arm.gripPalm) {
          const a = new THREE.Group();
          a.position.copy(arm.hand.position).add(new THREE.Vector3(0, -0.035, 0.02).multiplyScalar(arm.hand.scale.x));
          arm.elbow.add(a); arm.gripPalm = a;
        }
        arm.gripPalm.add(obj);
        return obj;
      }
      if (!arm.gripping) { arm.hand.geometry = fistGeo(sn); arm.gripping = true; }
      const key = opts.align === 'arm' ? 'gripArm' : 'grip';
      if (!arm[key]) {
        const a = new THREE.Group();
        const c = FIST_CENTER.clone().multiplyScalar(arm.hand.scale.x);
        if (key === 'grip') { c.applyAxisAngle(new THREE.Vector3(0, 1, 0), arm.hand.rotation.y); a.rotation.y = arm.hand.rotation.y; }
        a.position.copy(arm.hand.position).add(c);
        arm.elbow.add(a); arm[key] = a;
      }
      arm[key].add(obj);
      return obj;
    },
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
