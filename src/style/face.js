// Head, face texture and hair in the faceted low-poly / hand-painted pixel style.
// Skull = coarse sphere pushed into a long faceted head (flat shading shows every plane); the face is the
// front patch of the same surface with a planar-UV 32x40 pixel texture painted in deliberate colour blocks.
// Monsters repaint it through face.draw(fn) in the same 32x40 coordinates.
import * as THREE from 'three';
import { mat, canvasTex, finishTex, PAL, makeRng } from '../psx.js';

// ---------------------------------------------------------------- shape
// Skull local frame: centre at (0,0,0); the skull mesh is placed at (0, 0.12, 0) in the head group.
// Half extents kept from the previous head (monsters_nightmare mirrors them).
const HW = 0.102, HH = 0.128, HD = 0.112;

/** Map a unit-sphere direction to the head surface: long face, square jaw, cheekbones, flat front. */
function shape(ux, uy, uz, out) {
  const below = Math.max(0, -uy);
  const jaw = 1 - 0.3 * Math.pow(below, 2.2);                 // square jaw that narrows late, at the chin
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
const SEG_W = 10, SEG_H = 8; // coarse on purpose: flat shading turns every quad into a visible facet

/**
 * Geometry from the triangles of a coarse unit sphere for which pred(centroid) holds, mapped through
 * shape(). uvMode 'planar' maps the 32x40 face canvas over x [-0.1,0.1], y [-0.125,0.125].
 */
function buildPart(pred, { scale = 1, sy = scale, yOff = 0, push = 0, uvMode = 'sphere', shade = false, warp = null, segW = SEG_W, segH = SEG_H } = {}) {
  const src = new THREE.SphereGeometry(1, segW, segH).toNonIndexed();
  const P = src.attributes.position, UV = src.attributes.uv;
  const pos = [], uvs = [], cols = [];
  for (let i = 0; i < P.count; i += 3) {
    _c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) _c.x += P.getX(i + k) / 3, _c.y += P.getY(i + k) / 3, _c.z += P.getZ(i + k) / 3;
    _c.normalize();
    if (!pred(_c)) continue;
    for (let k = 0; k < 3; k++) {
      _v.set(P.getX(i + k), P.getY(i + k), P.getZ(i + k)).normalize();
      const ux = _v.x, uy = _v.y, uz = _v.z;
      shape(ux, uy, uz, _v);
      _v.x *= scale; _v.z *= scale; _v.y = _v.y * sy + yOff;
      if (push) { _v.x += ux * push; _v.y += uy * push; _v.z += uz * push; }
      if (warp) warp(_v, ux, uy, uz);
      pos.push(_v.x, _v.y, _v.z);
      if (uvMode === 'planar') uvs.push((_v.x + 0.1) / 0.2, (_v.y + 0.125) / 0.25);
      else uvs.push(UV.getX(i + k) * 2, UV.getY(i + k));
      if (shade) { const s = 0.6 + 0.4 * Math.max(0, Math.min(1, (uy + 0.6) / 1.4)); cols.push(s, s, s); }
    }
  }
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (shade) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals(); // non-indexed: per-face normals -> facets even before flatShading
  return g;
}

const isFace = (c) => c.z > 0.45 && c.y < 0.62 && c.y > -0.97 && Math.abs(c.x) < 0.82;
const frontZ = (yLocal) => { const uy = Math.max(-1, Math.min(1, yLocal / HH)); return shape(0, uy, Math.sqrt(1 - uy * uy), _v).z; };

// shared geometries (built lazily once, never disposed per character)
const G = {};
function geo(key, fn) { if (!G[key]) { G[key] = fn(); G[key].userData.shared = true; } return G[key]; }
const SKULL = () => geo('skull', () => buildPart(() => true));
const FACE = () => geo('face', () => buildPart(isFace, { push: 0.0015, uvMode: 'planar' }));

/** Prism nose: a triangular wedge, bridge flush with the face, tip sticking out ~2.4 cm. */
const NOSE = () => geo('nose', () => {
  const g = new THREE.BufferGeometry();
  // back (on the face): top 0, bottom-left 1, bottom-right 2 ; ridge: top 3, tip 4 ; nostril wings 5, 6
  const v = [
    0, 0.030, 0.0, -0.012, -0.022, 0.0, 0.012, -0.022, 0.0,
    0, 0.028, 0.004, 0, -0.016, 0.024,
    -0.011, -0.024, 0.012, 0.011, -0.024, 0.012,
  ];
  const tri = [
    0, 1, 3, 1, 4, 3, 1, 5, 4,       // left flank
    0, 3, 2, 2, 3, 4, 2, 4, 6,       // right flank
    1, 2, 5, 2, 6, 5, 5, 6, 4,       // underside (nostrils)
  ];
  const pos = [];
  for (const i of tri) pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
});
/** Faceted ear: a bevelled slab (octagonal prism, thin). */
const EAR = () => geo('ear', () => { const c = new THREE.CylinderGeometry(1, 0.85, 1, 6, 1); c.rotateZ(Math.PI / 2); return c.toNonIndexed(); });
const BOXG = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 8, 1));
/** Hair lock: a tapered block (wide root, narrower tip) so tufts read as chunky strands. */
const LOCK = () => geo('lock', () => {
  const g = new THREE.CylinderGeometry(0.55, 1, 1, 4, 1); // 4 sides = a squared, tapered block
  g.rotateY(Math.PI / 4); g.translate(0, 0.5, 0);           // root at the origin, grows along +Y
  return g.toNonIndexed();
});

// hair shells (scaled copies of the skull surface, faceted)
const HAIR = {
  short: () => geo('h_short', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.3 : c.y > 0.58) && !(Math.abs(c.x) > 0.8 && c.z > 0 && c.y < 0.35), { scale: 1.07, sy: 1.06, yOff: 0.006, shade: true })),
  buzz: () => geo('h_buzz', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.25 : c.y > 0.62) && !(Math.abs(c.x) > 0.8 && c.z > 0 && c.y < 0.4), { scale: 1.03, sy: 1.025, shade: true })),
  bob: () => geo('h_bob', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.72 : c.y > 0.54) && !(c.z > 0.3 && c.y < 0.54), { scale: 1.12, sy: 1.07, yOff: 0.004, shade: true })),
  dome: () => geo('h_dome', () => buildPart((c) => c.y > 0.18, { scale: 1.16, sy: 1.12, yOff: 0.012, shade: true })),
  cap: () => geo('h_cap', () => buildPart((c) => c.y > 0.3, { scale: 1.12, sy: 1.08, yOff: 0.008, shade: true })),
};

/** Hair texture: a few deliberate darker / lighter strand bands (16x16, crisp). */
let hairTex = null;
function hairBands() {
  if (hairTex) return hairTex;
  hairTex = canvasTex(16, 16, (g, w, h) => {
    const rng = makeRng(41);
    g.fillStyle = 'rgb(200,200,200)'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { const k = 165 + Math.floor(rng() * 60); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, 0, 2, h); }
    g.fillStyle = 'rgb(235,235,235)'; g.fillRect(3, 2, 1, 6); g.fillRect(10, 5, 1, 5);   // a couple of highlight strands
    g.fillStyle = 'rgb(120,120,120)'; g.fillRect(6, 9, 2, 5); g.fillRect(13, 1, 1, 6);  // clumps
  });
  return hairTex;
}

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

/**
 * Paints the default human face over (0,0,w,h) of g in hand-placed colour blocks.
 * o: skinCss, browCss, irisCss, mouthCss, eyeY (17), eyeSpread (6), beard, age (0..1), female.
 */
export function drawHumanFace(g, w, h, o = {}) {
  const x = ox;
  const S = skinRamp(parse(o.skinCss, hexRgb(PAL.skin)));
  const age = o.age ?? 0, fem = !!o.female;
  const ey = Math.round(o.eyeY ?? 17), ex = Math.round(o.eyeSpread ?? 6);
  const L = 16 - ex, R = 16 + ex;               // eye centres (monsters expect 10 and 22)
  const px = (c, X, Y, W = 1, H = 1) => { x.fillStyle = col(c); x.fillRect(X, Y, W, H); };
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, FW, FH);

  // ---- planes: base, lit front, shaded sides and temples (light from upper left)
  px(S.base, 0, 0, FW, FH);
  px(S.light, 5, 4, 12, 9);                     // forehead, lit side
  px(mix(S.base, S.light, 0.5), 17, 4, 9, 9);
  px(S.mid, 0, 0, 3, FH); px(S.mid, 28, 0, 4, FH);                // side planes
  px(S.shadow, 30, 6, 2, 28); px(S.mid, 26, 14, 2, 18);          // right side turns away (shadow side)
  px(mix(S.mid, S.shadow, 0.4), 0, 0, FW, 3);                    // hairline shadow
  // cheekbones: warm lit blocks, hollow below
  px(S.light, 5, ey + 4, 5, 3); px(mix(S.base, S.light, 0.6), 22, ey + 4, 4, 2);
  px(S.mid, 4, ey + 8, 5, 4); px(S.mid, 23, ey + 8, 5, 4);
  if (fem) { px(mix(S.light, [200, 110, 100], 0.35), 5, ey + 5, 4, 2); px(mix(S.base, [200, 110, 100], 0.3), 23, ey + 5, 3, 2); }

  // ---- eye sockets + eyes (dark, heavy-lidded like the reference)
  for (const cx of [L, R]) {
    px(S.mid, cx - 4, ey - 3, 8, 6);                 // socket
    px(S.shadow, cx - 3, ey - 1, 6, 3);              // deep socket
    px(mix(S.shadow, S.mid, 0.5), cx - 3, ey + 2, 6, 1); // bags
  }
  const iris = parse(o.irisCss, [58, 40, 28]);
  for (const cx of [L, R]) {
    px(mix(hexRgb(PAL.bone), S.base, 0.3), cx - 2, ey, 4, 1);  // whites (a sliver, under a heavy lid)
    px(mul(iris, 0.8), cx - (cx < 16 ? 0 : 1), ey, 2, 1);      // iris looking slightly inward
    px(S.deep, cx - 3, ey - 1, 6, 1);                          // upper lid line
    if (fem) { px(S.deep, cx + (cx < 16 ? -3 : 2), ey - 2, 1, 1); }
  }
  // ---- brows: thick, angular, slanting down toward the nose (tired / worried)
  const brow = parse(o.browCss, [46, 32, 24]);
  for (const [cx, dir] of [[L, -1], [R, 1]]) {
    const th = fem ? 1 : 2;
    for (let i = -4; i <= 3; i++) {
      const bx = cx + i * dir;
      const by = ey - 5 + (i >= 2 ? 1 : 0) - (i <= -3 ? 1 : 0); // inner end low, outer end lifts then drops
      px(brow, bx, by, 1, th);
    }
    px(mul(brow, 1.25), cx + 3 * dir, ey - 4, 1, 1);
  }
  // ---- nose: lit bridge block, shadow plane on the right, dark nostril line
  px(S.light, 15, ey - 2, 2, 9);                    // bridge (warm block)
  px(mix(S.light, S.base, 0.4), 14, ey + 3, 1, 4);
  px(S.mid, 17, ey, 2, 8);                          // shadow side
  px(S.shadow, 17, ey + 5, 2, 3);
  px(S.light, 14, ey + 7, 4, 1);                    // tip
  px(S.deep, 13, ey + 9, 2, 1); px(S.deep, 17, ey + 9, 3, 1); // nostrils
  px(S.shadow, 14, ey + 10, 5, 1);                  // shadow under the nose

  // ---- mouth (y ~28-30)
  const my = ey + 12;
  const lip = parse(o.mouthCss, fem ? [150, 78, 72] : mix(S.shadow, [120, 70, 60], 0.4));
  px(S.mid, 15, my - 2, 2, 1);                      // philtrum
  px(mul(lip, 0.85), 12, my, 8, 1);                 // mouth line / upper lip
  px(mul(lip, 0.6), 13, my, 6, 1);
  px(fem ? lip : mix(S.base, lip, 0.4), 13, my + 1, 6, 1); // lower lip
  px(S.light, 14, my + 2, 4, 1);                    // lip highlight
  px(S.mid, 11, my - 1, 1, 2); px(S.mid, 20, my - 1, 1, 2); // corners
  px(S.mid, 12, my + 4, 8, 2);                      // under-lip / chin cleft shadow
  px(S.light, 13, FH - 4, 6, 2);                    // chin highlight

  // ---- jaw shadow / stubble as a stepped gradient
  const stub = o.beard ? 1 : 0.45;
  const steps = [[my + 3, 0.18], [my + 5, 0.3], [my + 7, 0.42], [FH - 2, 0.5]];
  for (const [y0, k] of steps) {
    const c = mix(S.base, mix(S.shadow, [60, 48, 38], 0.4), k * stub);
    px(c, 3, y0, 7, 2); px(c, 22, y0, 7, 2);        // along the jaw
    if (o.beard) px(c, 10, y0 + 1, 12, 1);          // under the mouth too
  }
  if (o.beard) {                                    // a few deliberate stubble blocks on the upper lip / chin
    const sb = mix(S.shadow, [55, 42, 34], 0.5);
    for (const [bx, by] of [[11, my - 1], [19, my - 1], [12, my + 5], [18, my + 5], [15, my + 6], [9, my + 2], [22, my + 2]]) px(sb, bx, by, 2, 1);
  }
  px(S.deep, 0, FH - 2, 4, 2); px(S.deep, 28, FH - 2, 4, 2); // jaw corners turn under

  // ---- age
  if (age > 0) {
    const wr = mix(S.base, S.shadow, 0.35 + age * 0.4);
    px(wr, 9, 6, 14, 1); px(wr, 10, 9, 12, 1);                     // forehead lines
    px(wr, L - 5, ey, 1, 2); px(wr, R + 4, ey, 1, 2);              // crow's feet
    px(wr, 11, ey + 8, 1, 4); px(wr, 20, ey + 8, 1, 4);            // nasolabial folds
  }

  const sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
  g.drawImage(off, 0, 0, w, h);
  g.imageSmoothingEnabled = sm;
}

// ---------------------------------------------------------------- head builder
function addMesh(parent, geometry, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}

/** Chunky tapered lock rooted at (x,y,z) on the head, length len, thickness w, tilted by rx/rz. */
function lock(head, m, x, y, z, len, w, rx, rz, ry = 0) {
  return addMesh(head, LOCK(), m, x, y, z, w, len, w * 0.8, rx, ry, rz);
}

/** Hair / headwear. Children of the head group (skull centre at y=0.12). */
function buildHair(head, M, opts) {
  const style = opts.hairStyle ?? 'short';
  if (style === 'bald') return;
  const B = BOXG();
  if (style === 'helmet') {
    const hc = opts.helmetColor ?? 0xb08f2a;
    const hm = mat({ color: hc });
    addMesh(head, HAIR.dome(), mat({ color: hc, vertexColors: true }), 0, 0.12, 0, 1.02, 1.02, 1.02);
    addMesh(head, CYL(), hm, 0, 0.15, 0.005, 0.145, 0.012, 0.15);  // brim all round
    addMesh(head, B, hm, 0, 0.245, 0, 0.03, 0.03, 0.2);              // ridge
    return;
  }
  const hc = M.hair ? M.hair.color : new THREE.Color(opts.hair ?? 0x2e2219);
  const hs = mat({ color: hc, map: hairBands(), vertexColors: true });       // shell
  const hm = mat({ color: hc.clone().multiplyScalar(0.92), map: hairBands() }); // locks
  if (style === 'cap') {
    const cc = opts.capColor ?? 0x33372c;
    addMesh(head, HAIR.buzz(), hs, 0, 0.12, 0, 1, 1, 1);
    addMesh(head, HAIR.cap(), mat({ color: cc, vertexColors: true }), 0, 0.122, 0, 1.0, 1.0, 1.0);
    const cm = mat({ color: new THREE.Color(cc).multiplyScalar(0.8) });
    addMesh(head, B, cm, 0, 0.183, 0.125, 0.17, 0.012, 0.09, 0.12);  // brim
    addMesh(head, B, cm, 0, 0.255, 0.0, 0.02, 0.012, 0.02);           // button
    lock(head, hm, -0.1, 0.13, -0.02, 0.05, 0.03, 0, 2.6);             // hair poking out under the cap
    return;
  }
  if (style === 'buzz') {
    addMesh(head, HAIR.buzz(), hs, 0, 0.12, 0, 1, 1, 1);
    lock(head, hm, 0.0, 0.235, 0.06, 0.035, 0.05, 0.9, 0);             // short front tuft
    return;
  }
  if (style === 'bob' || style === 'long' || style === 'ponytail') {
    if (style !== 'ponytail') {
      addMesh(head, HAIR.bob(), hs, 0, 0.12, 0, 1, 1, 1);
      const len = style === 'long' ? 0.34 : 0.14;
      // faceted side curtains framing the face, ending in angled locks
      addMesh(head, B, hm, -0.112, 0.17 - len / 2, 0.01, 0.026, len + 0.12, 0.16, 0, 0, 0.05);
      addMesh(head, B, hm, 0.112, 0.17 - len / 2, 0.01, 0.026, len + 0.12, 0.16, 0, 0, -0.05);
      addMesh(head, B, hm, 0, 0.13 - len / 2, -0.1, 0.22, len + 0.1, 0.05, -0.08);
      lock(head, hm, -0.11, 0.1 - len, 0.04, 0.06, 0.03, Math.PI, 0.25);
      lock(head, hm, 0.11, 0.1 - len, 0.04, 0.06, 0.03, Math.PI, -0.25);
    } else {
      addMesh(head, HAIR.short(), hs, 0, 0.12, 0, 1, 1, 1);
      lock(head, hm, 0, 0.17, -0.12, 0.22, 0.05, -2.6, 0);              // tail hanging down the back
      addMesh(head, B, hm, 0, 0.17, -0.125, 0.04, 0.03, 0.03);         // tie
    }
    // fringe: three angled locks swept across the forehead
    lock(head, hm, -0.05, 0.235, 0.07, 0.07, 0.04, 1.9, -0.5);
    lock(head, hm, 0.0, 0.24, 0.075, 0.06, 0.04, 1.95, 0.3);
    lock(head, hm, 0.05, 0.232, 0.07, 0.05, 0.035, 1.9, 0.7);
    return;
  }

  // 'short' / 'swoop' (default men's cut): faceted shell + messy chunky locks (like the reference)
  addMesh(head, HAIR.short(), hs, 0, 0.12, 0, 1, 1, 1);
  const messy = style === 'swoop' ? 1.25 : 1;
  // crown volume: locks pointing up / back
  lock(head, hm, -0.025, 0.232, 0.0, 0.042 * messy, 0.065, -0.45, 0.1);
  lock(head, hm, 0.03, 0.236, -0.03, 0.038 * messy, 0.06, -0.75, -0.12);
  // fringe falling over the forehead, swept to one side
  lock(head, hm, -0.035, 0.235, 0.07, 0.075 * messy, 0.045, 2.0, -0.45);
  lock(head, hm, 0.015, 0.24, 0.075, 0.065 * messy, 0.04, 2.05, 0.15);
  // tufts sticking out over the ears (the reference's messy silhouette)
  lock(head, hm, -0.098, 0.2, 0.01, 0.04 * messy, 0.032, 0.15, 2.15);
  lock(head, hm, 0.098, 0.205, -0.015, 0.035 * messy, 0.028, 0.1, -2.1);
}

/** Builds skull, face, ears, nose and hair into the head group. Returns { skull, face }. */
export function buildHead(head, M, opts = {}) {
  const skull = new THREE.Mesh(SKULL(), M.skin);
  skull.position.set(0, 0.12, 0);
  head.add(skull);
  // ears: bevelled slabs, a bit more pronounced and angled back (hidden with the skull)
  addMesh(skull, EAR(), M.skin, -HW - 0.006, -0.002, -0.01, 0.012, 0.022, 0.032, 0, 0.35, 0.08);
  addMesh(skull, EAR(), M.skin, HW + 0.006, -0.002, -0.01, 0.012, 0.022, 0.032, 0, -0.35, -0.08);

  // 32x40 real-pixel face texture
  const canvas = document.createElement('canvas'); canvas.width = FW; canvas.height = FH;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const tex = finishTex(new THREE.CanvasTexture(canvas));
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const faceMat = mat({ map: tex });
  const mesh = new THREE.Mesh(FACE(), faceMat);
  mesh.position.set(0, 0.12, 0);
  head.add(mesh);
  // prism nose (child of the face so monsters hiding the face hide it too)
  const ny = -0.014;
  addMesh(mesh, NOSE(), M.skin, 0, ny, frontZ(ny) - 0.001, 1, 1, 1);

  const skinHex = opts.skin ?? PAL.skin;
  const skinCss = '#' + skinHex.toString(16).padStart(6, '0');
  const female = opts.female ?? ['bob', 'long', 'ponytail'].includes(opts.hairStyle);
  const face = {
    mesh, canvas, ctx, tex,
    /** fn(g, 32, 40): native 32x40 canvas, smoothing off. */
    draw(fn) {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      fn(ctx, FW, FH);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      tex.needsUpdate = true;
    },
    human(extra = {}) { if (this.locked) return; this.draw((g, w, h) => drawHumanFace(g, w, h, { skinCss, female, ...opts.faceOpts, ...extra })); },
  };
  if (opts.face) face.draw((g, w, h) => opts.face(g, w, h, { skinCss }));
  else face.human();

  buildHair(head, M, opts);
  return { skull, face };
}
