// Head and face texture in the faceted low-poly / hand-painted pixel style (hair and headwear: hair.js).
// Skull = coarse sphere pushed into a long faceted head (flat shading shows every plane); the face is the
// front patch of the same surface with a planar-UV 32x40 pixel texture painted in deliberate colour blocks.
// Monsters repaint it through face.draw(fn) in the same 32x40 coordinates. Every person has a set of face
// traits (brows, lids, lips, nose, age, freckles...) drawn from opts.seed + opts.faceOpts; drawHumanFace() called
// from inside face.draw() uses them by default, so whatever hides among people gets as varied a face as they do.
import * as THREE from 'three';
import { mat, finishTex, PAL, makeRng } from '../psx.js';
import { buildHair } from './hair.js';

// ---------------------------------------------------------------- shape
// Skull local frame: centre at (0,0,0); the skull mesh is placed at (0, 0.12, 0) in the head group.
// Half extents kept from the previous head (monsters_nightmare mirrors them).
const HW = 0.102, HH = 0.128, HD = 0.112;
// jaw variants [how much it narrows, how late]: only the lower face changes, the eye area is the same on everyone
// 'plain' = the coarse head monsters_nightmare.js fits its masks and split skulls to: used for every hairless head
const JAWS = { plain: [0.3, 2.2], square: [0.3, 2.2], slim: [0.4, 1.8], round: [0.27, 3.4], long: [0.38, 2.6] };

/** Map a unit-sphere direction to the head surface: long face, square jaw, cheekbones, flat front. */
function shape(ux, uy, uz, out, jawK = JAWS.square) {
  const below = Math.max(0, -uy);
  const jaw = 1 - jawK[0] * Math.pow(below, jawK[1]);         // narrows toward the chin
  let x = ux * HW * jaw;
  if (uz > 0 && Math.abs(ux) > 0.55 && uy > -0.45 && uy < 0.1) x *= 1.045; // cheekbones
  if (uy > 0.55) x *= 0.97;                                   // temples
  const y = uy * HH;
  let z = uz * HD * (uz > 0 ? 0.82 : 1.04) * (1 - 0.2 * Math.pow(below, 2));
  if (uz > 0 && uy < -0.6) z += 0.014 * (below - 0.6) * uz;    // chin juts a little
  if (uz > 0.6 && Math.abs(ux) < 0.4 && uy > 0.15 && uy < 0.45) z += 0.004; // brow ridge
  if (uz < 0 && uy > -0.2) z -= 0.008 * (-uz);                 // back of the skull
  out.set(x, y, z);
  return out;
}

const _v = new THREE.Vector3(), _c = new THREE.Vector3();
const segOf = (jaw) => (jaw === 'plain' ? [10, 8] : [SEG_W, SEG_H]);
const SEG_W = 12, SEG_H = 10; // coarse on purpose: flat shading turns every quad into a visible facet

/** Geometry from the triangles of a coarse unit sphere for which pred(centroid) holds, mapped through shape().
 *  planar = UVs over the 32x40 face canvas (x [-0.1,0.1], y [-0.125,0.125]); otherwise baked vertex shading. */
function buildPart(pred, jaw, { push = 0, seg = [SEG_W, SEG_H] } = {}) {
  const src = new THREE.SphereGeometry(1, seg[0], seg[1]).toNonIndexed();
  const P = src.attributes.position;
  const pos = [], uvs = [], cols = [];
  for (let i = 0; i < P.count; i += 3) {
    _c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) _c.x += P.getX(i + k) / 3, _c.y += P.getY(i + k) / 3, _c.z += P.getZ(i + k) / 3;
    _c.normalize();
    if (!pred(_c)) continue;
    for (let k = 0; k < 3; k++) {
      _v.set(P.getX(i + k), P.getY(i + k), P.getZ(i + k)).normalize();
      const ux = _v.x, uy = _v.y, uz = _v.z;
      shape(ux, uy, uz, _v, jaw);
      if (push) { _v.x += ux * push; _v.y += uy * push; _v.z += uz * push; }
      pos.push(_v.x, _v.y, _v.z);
      uvs.push((_v.x + 0.1) / 0.2, (_v.y + 0.125) / 0.25);
      const s = uy < -0.45 ? 0.86 - 0.3 * Math.min(1, (-uy - 0.45) * 1.8) * (uz > 0 ? 0.8 : 1) : uz < 0.45 ? 0.93 : 1; // under the jaw, behind the ears
      cols.push(s, s, s);
    }
  }
  src.dispose();
  return { pos, uvs, cols };
}
function toGeo({ pos, uvs, cols }, planar) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (!planar) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals(); // non-indexed: per-face normals -> facets even before flatShading
  return g;
}

const isFace = (c) => c.z > 0.45 && c.y < 0.62 && c.y > -0.97 && Math.abs(c.x) < 0.82;
const frontZ = (yLocal) => { const uy = Math.max(-1, Math.min(1, yLocal / HH)); return shape(0, uy, Math.sqrt(1 - uy * uy), _v).z; };

// shared geometries (built lazily once, never disposed per character)
const G = {};
function geo(key, fn) { if (!G[key]) { G[key] = fn(); G[key].userData.shared = true; } return G[key]; }
const FACE = (jaw) => geo('face_' + jaw, () => toGeo(buildPart(isFace, JAWS[jaw], { push: 0.0015, seg: segOf(jaw) }), true));
/** Skull + ears in one mesh (vertex colours bake the shade under the jaw and inside the ear). */
const SKULL = (jaw, ear) => geo('skull_' + jaw + ear, () => {
  const o = buildPart(() => true, JAWS[jaw], { seg: segOf(jaw) });
  // ear: rim (outer edge), an inner bowl a step darker, a lobe. Profile in (z, y), tilted back, standing off the head
  const k = ear === 'big' ? 1.22 : ear === 'small' ? 0.88 : 1;
  const rim = [[0.013, 0.012], [0.007, 0.03], [-0.008, 0.034], [-0.021, 0.024], [-0.02, 0.004], [-0.009, -0.018], [0.004, -0.029], [0.011, -0.014]];
  for (const s of ear === 'none' ? [] : [-1, 1]) {
    const p = (i, out, sc) => { const [z, y] = rim[(i + 8) % 8]; const zz = z * sc * k, yy = y * sc * k; return [s * (HW * 0.965 + out + (-zz) * 0.42), yy - 0.002, zz - 0.012]; };
    const tri = (a, b, c, sh, out = 1) => { const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]); for (const v of nx * s * out < 0 ? [a, c, b] : [a, b, c]) { o.pos.push(...v); o.uvs.push(0.5, 0.5); o.cols.push(sh, sh, sh); } };
    const mid = [s * (HW * 0.965 + 0.006), 0.002, -0.014];
    for (let i = 0; i < 8; i++) {
      const a = p(i, 0.013, 1), b = p(i + 1, 0.013, 1), ia = p(i, 0.012, 0.66), ib = p(i + 1, 0.012, 0.66), ra = p(i, -0.012, 0.86), rb = p(i + 1, -0.012, 0.86);
      tri(ia, a, b, 1.04); tri(ia, b, ib, 1.04);          // rim, facing out
      tri(mid, ia, ib, 0.66);                             // bowl
      tri(a, ra, b, 0.84); tri(b, ra, rb, 0.84);          // edge / back
    }
  }
  return toGeo(o, false);
});

/** Faceted noses: a wedge whose bridge is flush with the face. [half width, length, tip out, bridge out, tip lift] */
const NOSES = { straight: [0.0125, 0.052, 0.024, 0.006, 0.006], button: [0.012, 0.044, 0.02, 0.002, 0.011], hook: [0.013, 0.057, 0.029, 0.014, 0.0], wide: [0.0175, 0.05, 0.022, 0.003, 0.006], long: [0.012, 0.06, 0.028, 0.007, 0.003] };
const NOSE = (kind) => geo('nose_' + kind, () => {
  const [w, len, tip, br, lift] = NOSES[kind], top = 0.03, bot = top - len, m = (top + bot) / 2 + 0.003;
  const v = [
    [0, top, 0], [-w, bot, 0], [w, bot, 0],                       // 0-2 on the face
    [0, top - 0.004, 0.004], [0, m, 0.006 + br + tip * 0.3], [0, bot + lift, tip], // 3-5 ridge
    [-w * 0.95, bot + 0.002, tip * 0.45], [w * 0.95, bot + 0.002, tip * 0.45], [0, bot + 0.001, tip * 0.72], // 6-8 wings + base
    [-w * 0.5, m, 0.0], [w * 0.5, m, 0.0],                        // 9-10 sides of the bridge
  ];
  const tri = [
    [0, 9, 3, 0.95], [9, 4, 3, 0.98], [9, 1, 6, 0.9], [9, 6, 4, 0.96], [6, 5, 4, 1],     // left flank
    [0, 3, 10, 0.95], [10, 3, 4, 0.98], [10, 7, 2, 0.9], [10, 4, 7, 0.96], [7, 4, 5, 1], // right flank
    [6, 8, 5, 0.86], [7, 5, 8, 0.86], [1, 8, 6, 0.55], [1, 2, 8, 0.55], [2, 7, 8, 0.55], // tip + underside
  ];
  const pos = [], cols = [], uvs = [];
  for (const [a, b, c, s] of tri) for (const i of [a, b, c]) { pos.push(...v[i]); cols.push(s, s, s); uvs.push(0.5, 0.5); }
  return toGeo({ pos, uvs, cols }, false);
});

// ---------------------------------------------------------------- face painting (32x40, real pixels)
const FW = 32, FH = 40;
const off = document.createElement('canvas'); off.width = FW; off.height = FH;
const ox = off.getContext('2d');

function parse(css, fallback) {
  if (!css) return fallback;
  if (css[0] === '#') {
    const n = parseInt(css.slice(1).padEnd(6, '0').slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = css.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : fallback;
}
const hexRgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
/** Colour as css, clamped away from pure black / white. */
const col = (c) => `rgb(${Math.max(16, Math.min(232, c[0])) | 0},${Math.max(14, Math.min(228, c[1])) | 0},${Math.max(12, Math.min(220, c[2])) | 0})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/** Skin ramp derived from the base tone so any opts.skin keeps the same painted look as PAL.skin. */
function skinRamp(base) {
  const ref = hexRgb(PAL.skin), refL = hexRgb(PAL.skinLight), refS = hexRgb(PAL.skinShadow);
  const ratio = (r, b) => [r[0] / b[0], r[1] / b[1], r[2] / b[2]];
  const rl = ratio(refL, ref), rs = ratio(refS, ref);
  const light = [base[0] * rl[0], base[1] * rl[1], base[2] * rl[2]];
  const shadow = [base[0] * rs[0], base[1] * rs[1], base[2] * rs[2]];
  return { base, light, mid: mix(base, shadow, 0.35), shadow, deep: mul(shadow, 0.6) };
}


// ---------------------------------------------------------------- traits
/** What makes this face this person's: drawn from the seed, overridden by opts.faceOpts. */
export function faceTraits(opts = {}) {
  const r = makeRng((Math.abs(opts.seed ?? 1) | 0) * 7919 + 13); r(); r(); r();
  const pick = (a) => a[(r() * a.length) | 0];
  const female = opts.female ?? ['bob', 'long', 'ponytail', 'wavy', 'bun', 'braids'].includes(opts.hairStyle);
  const hair = parse(opts.hair != null ? '#' + opts.hair.toString(16).padStart(6, '0') : null, [61, 44, 32]);
  const t = {
    female,
    browCss: rgbCss(mul(hair, 0.82)),
    irisCss: pick(['#4a3020', '#5a3a22', '#3a2a20', '#5e5a34', '#48605c', '#5c4a2c', '#3e4e58']),
    brow: female ? pick(['arch', 'arch', 'thin', 'flat']) : pick(['flat', 'slant', 'thick', 'flat', 'arch']),
    lid: pick([0, 0, 1, 0]),                     // 1 = heavy lids
    lips: female ? pick([1, 1, 2]) : pick([0, 0, 1]),
    mouthW: pick([6, 6, 8]),
    curl: pick([0, 0, -1, 1]),                   // mouth corners
    cheek: pick([0, 0, 1]),                      // hollow cheeks
    freckles: r() < 0.14, mole: r() < 0.2 ? pick([[8, 25], [23, 27], [21, 32], [10, 30]]) : null,
    age: Math.max(0, pick([0, 0, 0, 0.25, 0.4, 0.6]) - (female ? 0.2 : 0)),
    beard: female ? null : pick([null, null, null, 'stubble', 'stubble', 'moustache', 'goatee', 'full']),
    beardCss: rgbCss(mul(hair, 0.95)),
    jaw: female ? pick(['slim', 'slim', 'round']) : pick(['square', 'square', 'long', 'round']),
    nose: female ? pick(['button', 'straight', 'straight', 'wide']) : pick(['straight', 'hook', 'wide', 'long', 'straight']),
    ears: pick(['mid', 'mid', 'big', 'small']),
    w: 0.965 + r() * 0.07, h: 0.975 + r() * 0.05,
  };
  Object.assign(t, opts.faceOpts || {});
  if (t.beard === true) t.beard = 'stubble';
  if (opts.hairStyle === 'bald') Object.assign(t, { jaw: 'plain', w: 1, h: 1, ears: 'small' });
  if (['bob', 'long', 'wavy', 'hood'].includes(opts.hairStyle) || (opts.hairStyle === 'beanie' && female)) t.ears = 'none'; // under the hair
  return t;
}
const rgbCss = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
let current = null; // traits of the head being painted (set by face.draw)

/**
 * Paints a human face over (0,0,w,h) of g in hand-placed colour blocks.
 * o: skinCss, browCss, irisCss, mouthCss, eyeY (17), eyeSpread (6), beard, age (0..1), female, the traits above, and
 * for expressions: blink, half (sleepy), look (-1..1 pixels), mood ('worried' | 'raise' | 'frown' | 'smile' | 'sad'), wide (scared eyes),
 * open (0..1: the mouth, talking or gasping), grin (0..1: teeth, further than a mouth goes).
 */
export function drawHumanFace(g, w, h, o = {}) {
  o = current ? { ...current, ...o } : o;
  const x = ox;
  const S = skinRamp(parse(o.skinCss, hexRgb(PAL.skin)));
  const age = o.age ?? 0, fem = !!o.female, beard = o.beard === true ? 'stubble' : o.beard, mood = o.mood;
  const ey = Math.round(o.eyeY ?? 17), ex = Math.round(o.eyeSpread ?? 6);
  const L = 16 - ex, R = 16 + ex;               // eye centres (monsters expect 10 and 22)
  const dark = S.base[0] * 0.3 + S.base[1] * 0.59 + S.base[2] * 0.11 < 95;
  const px = (c, X, Y, W = 1, H = 1) => { x.fillStyle = col(c); x.fillRect(X, Y, W, H); };
  const both = (c, X, Y, W = 1, H = 1) => { px(c, X, Y, W, H); px(c, 32 - X - W, Y, W, H); }; // mirrored
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, FW, FH);
  const half = mix(S.base, S.light, 0.5), edge = mix(S.base, S.mid, 0.5), warm = mix(S.base, [186, 92, 74], 0.22);

  // ---- planes: base, lit front with stepped corners, sides turning away (light from upper left)
  px(S.base, 0, 0, FW, FH);
  px(half, 7, 4, 18, 7); px(half, 9, 3, 14, 1); px(S.light, 9, 5, 9, 4); px(S.light, 11, 9, 6, 1);  // forehead
  px(edge, 0, 0, 3, FH); px(edge, 29, 0, 3, FH); px(edge, 3, 8, 1, 10); px(S.mid, 28, 8, 1, 14);   // side planes
  px(mix(S.base, S.mid, 0.6), 0, 0, FW, 2);                                                         // hairline shadow
  // cheeks: lit bone, a little blood under the skin, hollow below
  both(half, 5, ey + 4, 6, 3); px(S.light, 6, ey + 4, 4, 2); px(half, 22, ey + 4, 4, 1);
  if (!dark || fem) both(mix(warm, S.base, fem ? 0.1 : 0.45), 5, ey + 6, 4, 2);
  both(edge, 4, ey + 9, 5, 3); both(o.cheek ? S.mid : edge, 5, ey + 10, 3, 4); if (o.cheek) both(mix(S.mid, S.shadow, 0.4), 5, ey + 9, 2, 3);
  px(S.mid, 25, ey + 8, 3, 5);
  // jaw turning under
  px(edge, 3, FH - 6, 4, 3); px(S.mid, 25, FH - 6, 4, 3); both(S.mid, 0, FH - 4, 7, 4); both(mix(S.mid, S.shadow, 0.5), 0, FH - 2, 9, 2);

  // ---- eye sockets
  both(edge, L - 4, ey - 4, 8, 8); both(S.mid, L - 3, ey - 3, 6, 2);
  px(S.mid, L + 3, ey - 4, 1, 5); px(S.mid, R - 4, ey - 4, 1, 5);           // sides of the bridge
  both(mix(S.mid, S.shadow, age * 0.7), L - 2, ey + 2, 5, 1);               // lower lid
  if (age > 0.3 || o.tired) { both(mix(S.mid, S.shadow, 0.1 + age * 0.35), L - 2, ey + 3, 5, 1); both(edge, L - 2, ey + 4, 4, 1); }

  // ---- eyes: 6 x 3 px (lid line, white, iris), the same place and size on everyone
  const iris = parse(o.irisCss, [74, 48, 32]), look = Math.max(-1, Math.min(1, Math.round(o.look || 0)));
  const white = mix(mix(hexRgb(PAL.bone), S.base, 0.16), [120, 110, 96], 0.12), lash = mix(S.deep, [30, 22, 18], 0.5);
  const closed = !!o.blink, heavy = !o.wide && (!!o.lid || !!o.half);
  for (const [cx, d] of [[L, -1], [R, 1]]) {
    const x0 = d < 0 ? cx - 3 : cx - 3, inner = d < 0 ? cx + 2 : cx - 3, outer = d < 0 ? cx - 3 : cx + 2;
    if (closed) {
      px(mix(S.base, S.mid, 0.55), x0, ey - 2, 6, 3); px(lash, x0 + 1, ey + 1, 4, 1); px(S.shadow, outer, ey, 1, 1); if (fem) px(lash, outer, ey + 1, 1, 1);
      continue;
    }
    px(mix(S.mid, S.shadow, 0.5), x0, ey - 2, 6, 1);                                   // lid crease
    px(white, x0 + (d < 0 ? 1 : 0), ey - 1, 5, 2); px(mul(white, 0.8), x0 + (d < 0 ? 1 : 0), ey - 1, 5, 1); // white, shaded by the lid
    px(mix(warm, S.shadow, 0.3), inner, ey, 1, 1);                                     // tear duct
    const ix = (d < 0 ? cx - 1 : cx - 1) + look;
    px(iris, ix, ey - 1, 2, 2); px(mul(iris, 1.5), ix + (d < 0 ? 0 : 1), ey, 1, 1);   // iris, lit from below
    px([24, 19, 16], ix + (d < 0 ? 1 : 0), ey - 1, 1, 1);                              // pupil
    px(lash, x0, ey - 2, 6, 1); px(lash, outer, ey - 1, 1, 1);                         // upper lid
    if (o.wide) { px(white, x0 + 1, ey - 2, 4, 1); px(lash, x0 + 1, ey - 3, 4, 1); px(lash, outer, ey - 2, 1, 1); px(white, x0 + (d < 0 ? 1 : 0), ey - 1, 5, 2); px(mul(white, 0.82), x0 + 1, ey + 1, 4, 1); px(iris, ix, ey - 1, 2, 2); px([24, 19, 16], ix + (d < 0 ? 1 : 0), ey - 1, 1, 1); } // (scared: white all round)
    if (heavy) { px(mix(S.base, S.mid, 0.8), x0, ey - 2, 6, 1); px(lash, x0 + 1, ey - 1, 4, 1); px(iris, ix, ey, 2, 1); }
    if (fem) { px(lash, outer + d, ey - 2, 1, 1); if (o.shadow) px(parse(o.shadow, S.shadow), x0, ey - 3, 6, 1); }
  }

  // ---- brows
  const brow = parse(o.browCss, [46, 32, 24]), kind = o.brow || 'flat';
  const lift = mood === 'raise' || o.wide ? -1 : 0;
  for (const [cx, d] of [[L, 1], [R, -1]]) for (let i = -4; i <= 3; i++) { // i: -4 outer end .. 3 inner end
    let y = ey - 5 + lift, th = 2;
    if (kind === 'arch') { y += i === -4 ? 0 : i <= 0 ? -1 : 0; th = fem ? 1 : 2; }
    else if (kind === 'slant') { y += i >= 2 ? 1 : 0; if (fem) th = 1; }
    else if (kind === 'thin') { y += i === -4 ? 1 : 0; th = 1; }
    else if (kind === 'thick') { y += i === -4 ? 1 : 0; th = i === -4 ? 1 : 2; }
    else y += i === -4 ? 1 : 0;
    if (mood === 'worried' || mood === 'sad') y += i >= 1 ? -1 : i <= -3 ? 1 : 0;
    if (mood === 'frown') y += i >= 1 ? 1 : 0;
    if (i === 3 && kind === 'thin') continue;
    const bx = d > 0 ? cx + i : cx - 1 - i;
    px(i % 3 === 0 ? mul(brow, 1.2) : brow, bx, y, 1, i === -4 && th > 1 ? 1 : th);
    if (kind === 'thick' && i > -3 && i < 3 && i % 2) px(brow, bx, y - 1, 1, 1);
  }
  if (mood === 'frown') { px(S.mid, 15, ey - 5, 1, 2); px(S.mid, 17, ey - 5, 1, 2); }

  // ---- nose: the bridge and wings behind the 3D wedge
  px(half, 15, ey - 3, 2, 9); px(S.light, 15, ey, 1, 6);
  px(S.mid, 17, ey - 1, 1, 7); px(S.mid, 18, ey + 4, 1, 4); px(edge, 13, ey + 4, 1, 4);
  px(S.shadow, 13, ey + 8, 6, 1); px(S.deep, 14, ey + 8, 1, 1); px(S.deep, 17, ey + 8, 1, 1);
  px(S.mid, 13, ey + 9, 6, 1);

  // ---- mouth (y ~28-30)
  const my = ey + 12, lips = o.lips ?? (fem ? 1 : 0), mw = o.mouthW ?? 6, m0 = 16 - mw / 2;
  const lip = parse(o.mouthCss, mix(mix(S.shadow, S.base, dark ? 0.15 : 0.35), [168, 70, 62], fem ? 0.5 : 0.28));
  const curl = mood === 'smile' ? 1 : mood === 'worried' || mood === 'sad' ? -1 : o.curl || 0;
  px(edge, 15, my - 2, 2, 1);                                                         // philtrum
  px(mul(lip, 0.92), m0 + 1, my - 1, mw - 2, 1); if (lips < 1) px(mix(lip, S.base, 0.55), m0 + 1, my - 1, mw - 2, 1);
  px(mix(mul(lip, 0.5), S.deep, 0.5), m0, my, mw, 1);                                 // mouth line
  px(lips ? mix(lip, S.light, 0.12) : mix(lip, S.base, 0.5), m0 + 1, my + 1, mw - 2, 1);
  if (lips > 1) px(lip, m0 + 2, my + 2, mw - 4, 1);
  px(mix(lip, S.light, 0.5), 15, my + 1, 2, 1);
  both(mix(S.mid, S.shadow, 0.5), m0 - 1, my - curl, 1, 1); if (curl) both(mix(mul(lip, 0.7), S.mid, 0.35), m0 - 1, my - curl, 1, 1);
  px(S.mid, 13, my + 3, 6, 1); px(half, 13, my + 5, 6, 3); px(S.light, 14, my + 5, 3, 2); // chin

  if (mood === 'smile' && !o.blink) both(mix(S.base, S.light, 0.35), L - 2, ey + 1, 4, 1); // (a smile lifts the lower lids)

  // ---- freckles, moles
  if (o.freckles) for (const [a, b] of [[7, 5], [9, 6], [11, 5], [6, 7], [10, 8], [13, 6], [8, 8]]) { px(mix(S.base, S.shadow, 0.35), a, ey + b); px(mix(S.base, S.shadow, 0.35), 31 - a + (b & 1), ey + b); }
  if (o.mole) px(mix(S.shadow, [50, 34, 28], 0.5), o.mole[0], o.mole[1]);

  // ---- beards: hair-coloured pixels, thinning at the edges; the mouth stays visible
  if (beard) {
    const bc = parse(o.beardCss, [58, 44, 34]), blend = beard === 'stubble' ? 0.3 : 0.86;
    const put = (X, Y, k = 1) => { if (Y >= my - 1 && Y <= my + 1 && X >= m0 - (Y === my ? 1 : 0) && X < m0 + mw + (Y === my ? 1 : 0)) return; const v = ((X * 7 + Y * 13) % 5) / 5; px(mix(S.base, mul(bc, 0.85 + v * 0.35), blend * k), X, Y); };
    if (beard === 'moustache' || beard === 'goatee' || beard === 'full') for (let X = 11; X <= 20; X++) { put(X, my - 2, X === 11 || X === 20 ? 0.6 : 1); if (X < 14 || X > 17 || beard === 'full') put(X, my - 1, 0.95); if (X === 11 || X === 20) put(X, my, 1); }
    if (beard === 'goatee' || beard === 'full') for (let Y = my + 2; Y < FH; Y++) for (let X = 12; X <= 19; X++) if (!(Y === my + 2 && (X < 14 || X > 17))) put(X, Y);
    if (beard === 'goatee') { put(11, my + 1); put(20, my + 1); put(11, my + 2); put(20, my + 2); }
    if (beard === 'full' || beard === 'stubble') for (let Y = ey + 6; Y < FH; Y++) {
      const reach = Y < my - 3 ? 3 : Y < my ? 5 : Y < my + 3 ? 9 : 14;
      for (let X = 2; X < 2 + reach; X++) { const e = X === 1 + reach || Y === ey + 6 ? 0.55 : 1; if (beard === 'stubble' && (X + Y * 3) % 4 === 0) continue; put(X, Y, e); put(31 - X, Y, e); }
    }
    if (beard === 'stubble') for (let X = 11; X <= 20; X++) if (X % 3) put(X, my - 2, 0.9);
  }

  // ---- age: lines that deepen with the years
  if (age > 0.2) {
    const wr = mix(S.base, S.shadow, 0.2 + age * 0.35);
    px(wr, 10, 6, 11, 1); if (age > 0.5) { px(wr, 9, 8, 14, 1); px(wr, 12, 4, 9, 1); }
    both(wr, 10, ey + 8, 1, 2); both(wr, 9, ey + 10, 1, 3);                       // nose to mouth
    if (age > 0.45) { both(wr, L - 5, ey - 1, 1, 1); both(wr, L - 5, ey + 1, 1, 1); both(wr, L - 4, ey + 2, 1, 1); } // crow's feet
    if (age > 0.7) { both(wr, 11, my + 2, 1, 3); both(wr, 7, ey + 6, 1, 3); px(wr, 15, ey - 5, 1, 2); px(wr, 16, ey - 4, 1, 1); both(mix(S.base, S.shadow, 0.22), 5, 9, 2, 1); }
  }

  // ---- the mouth in use: over the beard, so that it can always be seen
  const inside = mix(mul(lip, 0.22), [18, 8, 8], 0.6), teeth = mix(hexRgb(PAL.bone), S.base, 0.28);
  if (o.open > 0.05 && !o.grin) { const n = 1 + Math.round(o.open * 3), c = o.open > 0.75 ? 1 : 0; px(mul(lip, 0.85), m0 + 1, my - 1, mw - 2, 1); px(inside, m0 + c, my, mw - 2 * c, n); if (n > 1) px(teeth, m0 + 1 + c, my, mw - 2 - 2 * c, 1); if (n > 2) px(mix(inside, lip, 0.5), m0 + 2, my + n - 1, mw - 4, 1); px(lip, m0 + 1, my + n, mw - 2, 1); }
  if (o.grin > 0.05) { const n = Math.round(1 + o.grin * 3), a = 16 - n - 3, W = (n + 3) * 2; px(inside, a, my - 1, W, 3); both(inside, a - 1, my - 2, 1, 2); if (n > 2) both(inside, a - 2, my - 3, 1, 2); for (let X = 0; X < W; X++) px(X % 2 ? teeth : mul(teeth, 0.82), a + X, my - 1, 1, X % 2 ? 2 : 1); both(S.mid, a - 2, my - 4, 1, 2); }

  const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
  g.drawImage(off, 0, 0, w, h);
  g.imageSmoothingEnabled = sm;
}

/** Somebody is saying something: the mouth opens and shuts with the syllables. True when the face has to be painted again. */
export function chatter(f, dt) {
  if (!(f.saying > 0) && !f.mouth) return false; f.saying -= dt; f.sayT = (f.sayT || 0) - dt; let m = f.mouth; if (f.saying <= 0) m = 0; else if (f.sayT <= 0) { f.sayT = 0.07 + Math.random() * 0.08; m = m > 0.15 ? (Math.random() < 0.65 ? 0 : 0.3) : [0.3, 0.6, 0.6, 0.9][Math.floor(Math.random() * 4)]; } if (m === f.mouth) return false; f.mouth = m; return true;
}

// ---------------------------------------------------------------- head builder
/** Builds skull, face, nose and hair into the head group. Returns { skull, face, hair, swing, traits }. */
export function buildHead(head, M, opts = {}) {
  const T = faceTraits(opts), jaw = JAWS[T.jaw] ? T.jaw : 'square';
  head.scale.x *= T.w; head.scale.y *= T.h; // small, so anything monsters attach at fixed places still fits
  const skinM = M.skinV || M.skin;
  const skull = new THREE.Mesh(SKULL(jaw, T.ears), skinM);
  skull.position.set(0, 0.12, 0);
  head.add(skull);

  // 32x40 real-pixel face texture
  const canvas = document.createElement('canvas'); canvas.width = FW; canvas.height = FH;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const tex = finishTex(new THREE.CanvasTexture(canvas));
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const mesh = new THREE.Mesh(FACE(jaw), mat({ map: tex }));
  mesh.position.set(0, 0.12, 0);
  head.add(mesh);
  // nose (child of the face so monsters hiding the face hide it too)
  const ny = -0.014, nose = new THREE.Mesh(NOSE(NOSES[T.nose] ? T.nose : 'straight'), skinM);
  nose.position.set(0, ny, frontZ(ny) - 0.001); mesh.add(nose);

  const skinHex = opts.skin ?? PAL.skin;
  const skinCss = '#' + skinHex.toString(16).padStart(6, '0');
  const own = { skinCss, ...T };
  const face = {
    mesh, canvas, ctx, tex, traits: own,
    /** Painted over every normal human expression (dirt, a cut, blush): fn(g, 32, 40, extra). */
    overlay: opts.faceOverlay || null,
    /** fn(g, 32, 40): native 32x40 canvas, smoothing off. drawHumanFace() inside fn starts from this person's traits. */
    draw(fn) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      const prev = current; current = own;
      try { fn(ctx, FW, FH); } finally { current = prev; }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      tex.needsUpdate = true;
    },
    /** How far the mouth is open while somebody talks (chatter()). */
    mouth: 0, saying: 0,
    human(extra = {}) { if (this.locked) return; if (this.mouth && extra.open == null) extra = { ...extra, open: this.mouth }; this.draw((g, w, h) => { drawHumanFace(g, w, h, extra); if (this.overlay) this.overlay(g, w, h, extra); }); },
  };
  if (opts.face) face.draw((g, w, h) => opts.face(g, w, h, { skinCss }));
  else face.human();

  const S = (ux, uy, uz, out) => shape(ux, uy, uz, out, JAWS[jaw]);
  const { mesh: hair, swing } = buildHair(head, S, M, opts, T);
  return { skull, face, hair, swing, traits: T };
}
