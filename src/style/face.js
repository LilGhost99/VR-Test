// Head, face texture and hair in a PS2 ("Bully"-era) style.
// Skull = deformed low-poly sphere; the face is the front patch of that same surface with a
// planar-UV canvas texture (64x80 real px, monsters paint it in 32x40 logical coords).
import * as THREE from 'three';
import { mat, canvasTex } from '../psx.js';

// ---------------------------------------------------------------- shape
// Skull local frame: centre at (0,0,0); the skull mesh is placed at (0, 0.12, 0) in the head group.
const HW = 0.102, HH = 0.128, HD = 0.112;

/** Map a unit-sphere direction to the head surface. */
function shape(ux, uy, uz, out) {
  const below = Math.max(0, -uy);
  const jaw = 1 - 0.42 * Math.pow(below, 1.6);            // narrower jaw / chin
  let x = ux * HW * jaw;
  let y = uy * HH;
  let z = uz * HD * (uz > 0 ? 0.84 : 1.04) * (1 - 0.22 * Math.pow(below, 1.6));
  if (uz > 0 && uy < -0.55) z += 0.012 * (below - 0.55) * uz; // chin juts a little
  if (uz < 0 && uy > -0.2) z -= 0.008 * (-uz);               // back of the skull bulge
  out.set(x, y, z);
  return out;
}

const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();

/**
 * Build a geometry from the triangles of a unit sphere for which pred(centroid) is true,
 * mapped through shape(), scaled about the origin. uvMode 'planar' maps face canvas, else sphere UVs.
 */
function buildPart(pred, { scale = 1, sy = scale, yOff = 0, push = 0, uvMode = 'sphere', shade = false, warp = null } = {}) {
  const src = new THREE.SphereGeometry(1, 14, 11).toNonIndexed();
  const P = src.attributes.position, UV = src.attributes.uv;
  const pos = [], uvs = [], cols = [], nrm = [];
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
      _n.set(ux / HW, uy / HH, uz / HD).normalize(); nrm.push(_n.x, _n.y, _n.z);
      if (uvMode === 'planar') uvs.push((_v.x + 0.1) / 0.2, (_v.y + 0.125) / 0.25);
      else uvs.push(UV.getX(i + k) * 3, UV.getY(i + k));
      if (shade) { const s = 0.55 + 0.45 * Math.max(0, Math.min(1, (uy + 0.6) / 1.4)); cols.push(s, s, s); }
    }
  }
  src.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (shade) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

const isFace = (c) => c.z > 0.5 && c.y < 0.66 && c.y > -0.97 && Math.abs(c.x) < 0.8;
const frontZ = (yLocal) => { const uy = Math.max(-1, Math.min(1, yLocal / HH)); return shape(0, uy, Math.sqrt(1 - uy * uy), _v).z; };

// shared geometries (built lazily once)
const G = {};
function geo(key, fn) { if (!G[key]) { G[key] = fn(); G[key].userData.shared = true; } return G[key]; }
const SKULL = () => geo('skull', () => buildPart(() => true));
const FACE = () => geo('face', () => buildPart(isFace, { push: 0.0015, uvMode: 'planar' }));
const EAR = () => geo('ear', () => new THREE.SphereGeometry(1, 6, 4));
const NOSE = () => geo('nose', () => {
  // a little wedge: wider at the nostrils, thin at the bridge
  const g = new THREE.BufferGeometry();
  const v = [
    0, 0.02, 0.001, -0.008, -0.018, 0.0, 0.008, -0.018, 0.0,     // back plane (on face)
    0, 0.016, 0.006, -0.011, -0.02, 0.016, 0.011, -0.02, 0.016,  // front
  ];
  const idx = [3, 5, 4, 0, 3, 4, 0, 4, 1, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
});
const BOXG = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
const CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1));
const CONE = () => geo('cone', () => new THREE.CylinderGeometry(0.55, 1, 1, 6, 1));

// hair shells (scaled copies of the skull surface)
const HAIR = {
  short: () => geo('h_short', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.32 : c.y > 0.6) && !(Math.abs(c.x) > 0.8 && c.z > 0 && c.y < 0.35), { scale: 1.09, sy: 1.08, yOff: 0.006, shade: true })),
  buzz: () => geo('h_buzz', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.25 : c.y > 0.64) && !(Math.abs(c.x) > 0.8 && c.z > 0 && c.y < 0.4), { scale: 1.035, sy: 1.03, shade: true })),
  swoop: () => geo('h_swoop', () => buildPart(
    (c) => (c.z < 0.3 ? c.y > -0.32 : c.y > 0.62 - 0.22 * Math.max(0, c.x)) && !(Math.abs(c.x) > 0.8 && c.z > 0 && c.y < 0.35),
    { scale: 1.1, sy: 1.08, yOff: 0.006, shade: true,
      warp: (v, ux, uy, uz) => {
        const top = Math.max(0, uy - 0.1);
        v.y += top * top * 0.03 * (1 + 0.6 * Math.max(0, uz));      // volume, higher at the front
        v.x += top * 0.018;                                         // swept to +X
        if (uz > 0.3 && uy > 0.3) v.z += 0.012 * uz * top;           // fringe juts forward a little
      } })),
  top: () => geo('h_top', () => buildPart((c) => c.y > 0.45 && c.z > -0.6, { scale: 1.12, sy: 1.14, yOff: 0.008, shade: true })),
  bob: () => geo('h_bob', () => buildPart((c) => (c.z < 0.3 ? c.y > -0.75 : c.y > 0.56) && !(c.z > 0.3 && c.y < 0.56), { scale: 1.13, sy: 1.08, yOff: 0.004, shade: true })),
  dome: () => geo('h_dome', () => buildPart((c) => c.y > 0.18, { scale: 1.16, sy: 1.12, yOff: 0.012, shade: true })),
  cap: () => geo('h_cap', () => buildPart((c) => c.y > 0.3, { scale: 1.12, sy: 1.08, yOff: 0.008, shade: true })),
};

let strandTex = null;
function hairStrands() {
  if (strandTex) return strandTex;
  strandTex = canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
      const k = 150 + ((Math.sin(x * 1.7) * 0.5 + 0.5) * 70 + Math.random() * 40) | 0;
      g.fillStyle = `rgb(${k},${k},${k})`;
      g.fillRect(x, 0, 1, h);
    }
    for (let i = 0; i < 40; i++) { // clumps / highlights
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.3)';
      g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, 1, 3 + ((Math.random() * 8) | 0));
    }
  });
  return strandTex;
}

// ---------------------------------------------------------------- face painting
const off = document.createElement('canvas'); off.width = 64; off.height = 80;
const ox = off.getContext('2d');

function parse(css, fallback = [184, 154, 134]) {
  if (!css) return fallback;
  if (css[0] === '#') {
    const n = parseInt(css.slice(1).padEnd(6, '0').slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = css.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2]] : fallback;
}
const rgba = (c, k = 1, a = 1) => `rgba(${Math.max(0, Math.min(255, c[0] * k)) | 0},${Math.max(0, Math.min(255, c[1] * k)) | 0},${Math.max(0, Math.min(255, c[2] * k)) | 0},${a})`;
function ell(x, cx, cy, rx, ry, fill) { x.fillStyle = fill; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); }

/** Paints a detailed human face over (0,0,w,h) of g. See CONTRACT.md for options. */
export function drawHumanFace(g, w, h, o = {}) {
  const x = ox, W = 64, H = 80;
  const skin = parse(o.skinCss);
  const age = o.age ?? 0, fem = !!o.female;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = true;
  x.clearRect(0, 0, W, H);
  // base + soft volume (light from upper left)
  x.fillStyle = rgba(skin); x.fillRect(0, 0, W, H);
  let gr = x.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, rgba(skin)); gr.addColorStop(0.2, rgba(skin)); gr.addColorStop(0.32, rgba(skin, 1.03));
  gr.addColorStop(0.45, rgba(skin, 1.06)); gr.addColorStop(0.65, rgba(skin, 0.97)); gr.addColorStop(0.8, rgba(skin)); gr.addColorStop(1, rgba(skin));
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  gr = x.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, 'rgba(255,240,225,0.10)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)');
  gr.addColorStop(0.85, 'rgba(40,15,10,0.06)'); gr.addColorStop(1, 'rgba(30,10,5,0)');
  x.fillStyle = gr; x.fillRect(0, 0, W, H);

  const ey = (o.eyeY ?? 17) * 2, ex = (o.eyeSpread ?? 6) * 2;
  const L = W / 2 - ex, R = W / 2 + ex;
  // cheekbones / jaw shading
  ell(x, 16, ey + 20, 5, 10, rgba(skin, 0.75, 0.25));
  ell(x, 48, ey + 20, 5, 10, rgba(skin, 0.75, 0.3));
  ell(x, L - 1, ey + 11, 7, 4, 'rgba(255,235,220,0.10)');
  ell(x, R + 1, ey + 11, 7, 4, 'rgba(255,235,220,0.07)');
  ell(x, W / 2, H - 6, 13, 7, 'rgba(255,235,220,0.07)'); // chin highlight
  if (fem) { ell(x, L - 2, ey + 13, 6, 4, 'rgba(200,70,70,0.12)'); ell(x, R + 2, ey + 13, 6, 4, 'rgba(200,70,70,0.12)'); }

  // eye sockets
  for (const cx of [L, R]) ell(x, cx, ey, 8.5, 5.5, rgba(skin, 0.55, 0.35));
  // brow ridge highlight
  x.fillStyle = 'rgba(255,240,225,0.10)'; x.fillRect(L - 8, ey - 12, ex * 2 + 16, 3);

  // eyes
  x.imageSmoothingEnabled = false;
  const iris = parse(o.irisCss || '#3a281c');
  for (const [cx, dir] of [[L, -1], [R, 1]]) {
    ell(x, cx, ey + 0.5, 5.2, 2.4, '#e4dbd0');
    ell(x, cx + 0.3, ey + 0.6, 2.4, 2.4, rgba(iris));
    ell(x, cx + 0.3, ey + 0.6, 1.1, 1.1, '#080605');
    x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(Math.round(cx - 1), Math.round(ey - 1), 1, 1);
    // upper lid + lashes, lower lid
    x.fillStyle = rgba(skin, 0.3); x.fillRect(Math.round(cx - 5.5), Math.round(ey - 2.5), 11, fem ? 2 : 1);
    if (fem) { x.fillRect(Math.round(cx + dir * 5), Math.round(ey - 3.5), 2, 1); }
    x.fillStyle = rgba(skin, 0.55, 0.7); x.fillRect(Math.round(cx - 6), Math.round(ey - 4), 12, 1); // crease
    x.fillStyle = rgba(skin, 0.6, 0.6); x.fillRect(Math.round(cx - 4), Math.round(ey + 3), 8, 1);
  }
  // brows
  const brow = parse(o.browCss || '#2e2018');
  x.fillStyle = rgba(brow);
  for (const [cx, dir] of [[L, -1], [R, 1]]) {
    for (let i = -6; i <= 6; i++) {
      const by = ey - 8 - (i * dir > 1 ? 1 : 0) + (i * dir > 4 ? 1 : 0);
      const th = fem ? 1 : (Math.abs(i) < 5 ? 2 : 1);
      x.fillRect(Math.round(cx + i), by, 1, th);
    }
  }
  x.fillStyle = rgba(brow, 1, 0.35); x.fillRect(L - 6, ey - 6, 12, 1); x.fillRect(R - 6, ey - 6, 12, 1);

  // nose: bridge shadow on the right, tip, nostrils
  x.imageSmoothingEnabled = true;
  gr = x.createLinearGradient(W / 2 - 3, 0, W / 2 + 5, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, rgba(skin, 0.6, 0.5)); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(W / 2 - 3, ey + 2, 8, 14);
  x.fillStyle = 'rgba(255,240,225,0.16)'; x.fillRect(W / 2 - 2, ey + 3, 2, 12);
  ell(x, W / 2, ey + 17, 5, 2.6, rgba(skin, 0.68, 0.6));
  ell(x, W / 2 - 0.5, ey + 15.5, 2.5, 1.6, 'rgba(255,235,220,0.18)');
  x.fillStyle = rgba(skin, 0.3, 0.9); x.fillRect(W / 2 - 4, ey + 18, 2, 1); x.fillRect(W / 2 + 2, ey + 18, 2, 1);

  // mouth (logical y ~29 => 58)
  const my = ey + 24, mw = fem ? 8 : 9;
  const lip = parse(o.mouthCss || (fem ? '#9a4c4a' : '#8a5048'));
  x.fillStyle = rgba(skin, 0.75, 0.5); x.fillRect(W / 2 - 1, my - 5, 2, 4); // philtrum
  x.fillStyle = rgba(lip, 0.75); x.fillRect(W / 2 - mw, my - 2, mw * 2, 2);         // upper lip
  x.fillStyle = rgba(lip, 0.35); x.fillRect(W / 2 - mw + 1, my, mw * 2 - 2, 1);     // line
  x.fillStyle = rgba(lip, 1.0); x.fillRect(W / 2 - mw + 2, my + 1, mw * 2 - 4, fem ? 3 : 2); // lower lip
  x.fillStyle = 'rgba(255,230,220,0.2)'; x.fillRect(W / 2 - 3, my + 1, 6, 1);
  x.fillStyle = rgba(skin, 0.5, 0.6); x.fillRect(W / 2 - mw - 1, my - 1, 1, 2); x.fillRect(W / 2 + mw, my - 1, 1, 2);
  ell(x, W / 2, my + 7, 6, 2, rgba(skin, 0.7, 0.4)); // under-lip shadow

  // age
  if (age > 0) {
    x.fillStyle = rgba(skin, 0.6, 0.35 + age * 0.4);
    for (let i = 0; i < 3; i++) x.fillRect(W / 2 - 12, ey - 15 - i * 3, 24, 1);
    x.fillRect(L - 9, ey, 2, 1); x.fillRect(L - 9, ey + 2, 2, 1); x.fillRect(R + 8, ey, 2, 1); x.fillRect(R + 8, ey + 2, 2, 1);
    x.fillRect(L - 3, ey + 5, 7, 1); x.fillRect(R - 3, ey + 5, 7, 1);
    for (let i = 0; i < 9; i++) { x.fillRect(W / 2 - 9 - i * 0.4, ey + 14 + i, 1, 1); x.fillRect(W / 2 + 8 + i * 0.4, ey + 14 + i, 1, 1); }
  }
  // stubble
  if (o.beard) {
    for (let i = 0; i < 520; i++) {
      const px = Math.random() * W, py = ey + 14 + Math.random() * (H - ey - 14);
      const nearMouth = Math.abs(px - W / 2) < mw && Math.abs(py - my) < 3;
      if (nearMouth || (py < ey + 20 && Math.abs(px - W / 2) < 7)) continue;
      x.fillStyle = `rgba(40,28,22,${0.25 + Math.random() * 0.3})`; x.fillRect(px | 0, py | 0, 1, 1);
    }
  }
  // skin pores / grain (PS2 texture noise)
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; x.fillRect((Math.random() * W) | 0, (Math.random() * H) | 0, 1, 1); }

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

/** Hair / headwear. Children of the head group (skull centre at y=0.12). */
function buildHair(head, M, opts) {
  const style = opts.hairStyle ?? 'short';
  if (style === 'bald') return;
  const B = BOXG();
  if (style === 'helmet') {
    const hc = opts.helmetColor ?? 0xc9a227;
    const hm = mat({ color: hc });
    addMesh(head, HAIR.dome(), mat({ color: hc, vertexColors: true }), 0, 0.12, 0, 1.02, 1.02, 1.02);
    addMesh(head, CYL(), hm, 0, 0.15, 0.005, 0.145, 0.012, 0.15);           // brim all round
    addMesh(head, B, hm, 0, 0.245, 0, 0.03, 0.03, 0.2);                       // ridge
    return;
  }
  const hc = M.hair ? M.hair.color : new THREE.Color(opts.hair ?? 0x2a1d14);
  const hs = mat({ color: hc, map: hairStrands(), vertexColors: true }); // shells (have vertex shading)
  const hm = mat({ color: hc.clone().multiplyScalar(0.85), map: hairStrands() }); // solid chunks
  if (style === 'cap') {
    const cc = opts.capColor ?? 0x2a2e3a;
    addMesh(head, HAIR.buzz(), hs, 0, 0.12, 0, 1, 1, 1);
    addMesh(head, HAIR.cap(), mat({ color: cc, vertexColors: true }), 0, 0.122, 0, 1.0, 1.0, 1.0);
    const cm = mat({ color: new THREE.Color(cc).multiplyScalar(0.8) });
    addMesh(head, B, cm, 0, 0.183, 0.125, 0.17, 0.012, 0.09, 0.12);          // brim
    addMesh(head, B, cm, 0, 0.255, 0.0, 0.02, 0.012, 0.02);                   // button
    return;
  }
  if (style === 'buzz') { addMesh(head, HAIR.buzz(), hs, 0, 0.12, 0, 1, 1, 1); return; }

  if (style !== 'swoop') addMesh(head, HAIR.short(), hs, 0, 0.12, 0, 1, 1, 1);
  // (no sideburn boxes: read as holes from the side)

  if (style === 'short') {
    addMesh(head, B, hm, -0.02, 0.212, 0.085, 0.15, 0.03, 0.05, 0.35, 0, 0.12); // short fringe
  } else if (style === 'swoop') {
    // one sculpted shell: volume on top, fringe swept across to +X (like the reference)
    addMesh(head, HAIR.swoop(), hs, 0, 0.12, 0, 1, 1, 1);
  } else if (style === 'bob' || style === 'long' || style === 'ponytail') {
    if (style !== 'ponytail') {
      addMesh(head, HAIR.bob(), hs, 0, 0.12, 0, 1, 1, 1);
      const len = style === 'long' ? 0.34 : 0.13;
      // side curtains framing the face (stay outside |x| > 0.1)
      addMesh(head, B, hm, -0.112, 0.17 - len / 2, 0.01, 0.025, len + 0.12, 0.17, 0, 0, 0.04);
      addMesh(head, B, hm, 0.112, 0.17 - len / 2, 0.01, 0.025, len + 0.12, 0.17, 0, 0, -0.04);
      addMesh(head, B, hm, 0, 0.13 - len / 2, -0.1, 0.22, len + 0.1, 0.05, -0.08);
    } else {
      addMesh(head, CONE(), hm, 0, 0.06, -0.15, 0.03, 0.2, 0.03, -0.35);          // tail
      addMesh(head, B, hm, 0, 0.17, -0.125, 0.04, 0.03, 0.03);                    // tie
    }
    addMesh(head, B, hm, -0.03, 0.218, 0.088, 0.17, 0.035, 0.04, 0.35, 0, 0.15);  // fringe
  }
}

/** Builds skull, face, ears, nose and hair into the head group. Returns { skull, face }. */
export function buildHead(head, M, opts = {}) {
  const skull = new THREE.Mesh(SKULL(), M.skin);
  skull.position.set(0, 0.12, 0);
  head.add(skull);
  // ears (hidden with the skull)
  addMesh(skull, EAR(), M.skin, -HW - 0.004, 0.0, -0.008, 0.012, 0.03, 0.02, 0, 0.3, 0);
  addMesh(skull, EAR(), M.skin, HW + 0.004, 0.0, -0.008, 0.012, 0.03, 0.02, 0, -0.3, 0);

  const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 80;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const faceMat = mat({ map: tex });
  const mesh = new THREE.Mesh(FACE(), faceMat);
  mesh.position.set(0, 0.12, 0);
  head.add(mesh);
  // nose (child of the face so monsters hiding the face hide it too)
  const ny = -0.012;
  addMesh(mesh, NOSE(), M.skin, 0, ny, frontZ(ny) + 0.0015, 1, 1, 1);

  const skinHex = opts.skin ?? 0xb89a86;
  const skinCss = '#' + skinHex.toString(16).padStart(6, '0');
  const female = opts.female ?? ['bob', 'long', 'ponytail'].includes(opts.hairStyle);
  const face = {
    mesh, canvas, ctx, tex,
    /** fn(g, 32, 40): g is pre-scaled x2, smoothing off. */
    draw(fn) {
      ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.imageSmoothingEnabled = false;
      fn(ctx, 32, 40);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      tex.needsUpdate = true;
    },
    human(extra = {}) { this.draw((g, w, h) => drawHumanFace(g, w, h, { skinCss, female, ...opts.faceOpts, ...extra })); },
  };
  if (opts.face) face.draw((g, w, h) => opts.face(g, w, h, { skinCss }));
  else face.human();

  buildHair(head, M, opts);
  return { skull, face };
}
