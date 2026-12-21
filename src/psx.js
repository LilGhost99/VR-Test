// Shared look: clean faceted low-poly + hand-painted pixel textures (matte, desaturated, olive palette).
// Everything that draws a material or a canvas texture goes through the helpers below.
import * as THREE from 'three';

/** Unified palette (no pure black / pure white anywhere). */
export const PAL = {
  // clothes / office
  beige: 0xb3ae97, olive: 0x2f3b2b, charcoal: 0x333330, shoeBrown: 0x4a2f1e,
  // warm stylised skin
  skin: 0xc28a5e, skinLight: 0xd49d72, skinShadow: 0x6b442d,
  // environment
  steel: 0x5e635b, wallUpper: 0x8c8975, baseboard: 0x4d5049, rust: 0x6e452e, ceiling: 0x69685a,
  // light
  fluoro: 0xd9dfc2,
  // darkest / lightest values used instead of #000 / #fff
  ink: 0x15160f, bone: 0xe6e2d0,
};
export const css = (hex) => '#' + (hex >>> 0).toString(16).padStart(6, '0');

// The old PS1 vertex snapping is gone for good (it read as glitchy / sickening in a headset).
// Kept as no-ops so older callers keep working.
export function setSnapRes() {}
export function psxify(m) { return m; }

/**
 * Lit material: matte, flat-shaded facets. MeshLambert + flatShading gives the faceted painted look
 * at a fraction of MeshStandard's cost on Quest. opts are passed straight through (map, color, side, ...);
 * pass { metal: true } for steel edges / handrails (a touch brighter, still matte).
 */
export function mat(opts = {}) {
  const { metal, ...o } = opts;
  const m = new THREE.MeshLambertMaterial({ flatShading: true, ...o });
  if (metal) m.emissive = new THREE.Color(0x0b0c0a); // a little lift instead of a specular highlight
  return m;
}
/** Unlit material (glowing tubes, displays, decals). */
export function flat(opts = {}) {
  return new THREE.MeshBasicMaterial(opts);
}

// ---------- seeded RNG ----------
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  const r = () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  return r;
}

// ---------- canvas textures ----------
/**
 * The one helper for every pixel texture. Drawn with smoothing off, sRGB, Nearest magnification.
 * Characters / faces / clothes / signs: no mipmaps (crisp pixels up close).
 * opts.far = true for big surfaces seen at a distance (walls, floors, ceilings): keeps Nearest pixels
 * up close but adds mipmaps so a 20 m corridor doesn't shimmer in VR.
 */
export function canvasTex(w, h, draw, repeatX = 1, repeatY = 1, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  return finishTex(new THREE.CanvasTexture(c), repeatX, repeatY, opts);
}
/** Apply the shared settings to a texture made elsewhere (e.g. a face canvas). */
export function finishTex(t, repeatX = 1, repeatY = 1, opts = {}) {
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  if (opts.far) { t.minFilter = THREE.NearestMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; }
  else { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  if (t.image) t.userData.canvas = t.image;
  return t;
}
/** Mark a cached texture as environment (mipmapped). */
export function farTex(t) { return finishTex(t, t.repeat.x, t.repeat.y, { far: true }); }

function hexToRgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
export function rgb(r, g, b, a = 1) {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

/** Fill with a base colour plus per-pixel noise. */
export function noiseFill(g, w, h, base, amt = 20, rng = Math.random) {
  const [r, gg, b] = hexToRgb(base);
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = (rng() - 0.5) * amt;
    img.data[i * 4] = r + n; img.data[i * 4 + 1] = gg + n; img.data[i * 4 + 2] = b + n; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
export function stains(g, w, h, rng, count, color, maxR) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = color;
    const x = rng() * w, y = rng() * h, r = 1 + rng() * maxR;
    g.globalAlpha = 0.15 + rng() * 0.35;
    g.beginPath(); g.ellipse(x, y, r, r * (0.4 + rng()), rng() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}
export function drips(g, w, h, rng, count, color) {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rng() * w, y0 = rng() * h * 0.4, len = rng() * h * 0.6;
    g.globalAlpha = 0.2 + rng() * 0.3;
    g.fillRect(x | 0, y0 | 0, 1, len | 0);
  }
  g.globalAlpha = 1;
}

const texCache = new Map();
function cached(key, fn) {
  if (!texCache.has(key)) { const t = farTex(fn()); t.userData.shared = true; texCache.set(key, t); } // environment: mipmapped, never disposed
  return texCache.get(key);
}

export const TEX = {
  steel: () => cached('steel', () => canvasTex(128, 128, (g, w, h) => {
    const rng = makeRng(7);
    noiseFill(g, w, h, 0x6a6d72, 8, rng);
    // brushed horizontal grain
    for (let y = 0; y < h; y++) { g.fillStyle = rgb(255, 255, 255, rng() * 0.06); g.fillRect(0, y, w, 1); }
    // soft vertical sheen bands (like the reference cabin)
    for (let x = 0; x < w; x++) {
      const b = Math.sin((x / w) * Math.PI * 2) * 0.1 + Math.sin((x / w) * Math.PI * 6 + 1) * 0.04;
      g.fillStyle = b > 0 ? rgb(255, 240, 220, b) : rgb(0, 0, 0, -b);
      g.fillRect(x, 0, 1, h);
    }
    // panel seams + rivets
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 1, h); g.fillRect(w / 2, 0, 1, h);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(1, 0, 1, h); g.fillRect(w / 2 + 1, 0, 1, h);
    g.fillStyle = 'rgba(20,20,20,0.6)';
    for (let y = 4; y < h; y += 20) { g.fillRect(4, y, 2, 2); g.fillRect(w / 2 + 4, y, 2, 2); g.fillRect(w / 2 - 6, y, 2, 2); g.fillRect(w - 6, y, 2, 2); }
    // rust streaks running down from the rivets, grime at the bottom
    for (let i = 0; i < 14; i++) {
      const x = (rng() * w) | 0, y0 = (rng() * h * 0.6) | 0, len = 8 + rng() * 50;
      const gr = g.createLinearGradient(0, y0, 0, y0 + len);
      gr.addColorStop(0, 'rgba(110,55,20,0.55)'); gr.addColorStop(1, 'rgba(110,55,20,0)');
      g.fillStyle = gr; g.fillRect(x, y0, 1 + (rng() * 2 | 0), len);
    }
    const gb = g.createLinearGradient(0, h * 0.75, 0, h);
    gb.addColorStop(0, 'rgba(30,20,10,0)'); gb.addColorStop(1, 'rgba(30,20,10,0.55)');
    g.fillStyle = gb; g.fillRect(0, h * 0.75, w, h * 0.25);
    stains(g, w, h, rng, 6, '#5a3014', 2);
  })),
  diamondPlate: () => cached('dplate', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(21);
    noiseFill(g, w, h, 0x4a4b4d, 10, rng);
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) {
      g.fillStyle = 'rgba(200,200,200,0.35)'; g.fillRect(x, y + 1, 3, 1);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x + 1, y + 2, 3, 1);
    }
    stains(g, w, h, rng, 14, '#1a1410', 6);
    stains(g, w, h, rng, 6, '#5a3014', 3);
  })),
  slab: (n) => cached('slab' + n, () => canvasTex(128, 64, (g, w, h) => {
    const rng = makeRng(31 + n);
    noiseFill(g, w, h, 0x4d4a45, 22, rng);
    stains(g, w, h, rng, 16, '#1d1a16', 6);
    // hazard stripe along the landing sill
    for (let x = -h; x < w; x += 12) { g.fillStyle = '#b8902a'; g.beginPath(); g.moveTo(x, h - 10); g.lineTo(x + 6, h - 10); g.lineTo(x + 12, h - 2); g.lineTo(x + 6, h - 2); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, h - 11, w, 1); g.fillRect(0, h - 2, w, 2);
    // stencilled floor number
    g.fillStyle = 'rgba(210,200,180,0.75)'; g.font = 'bold 26px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n).padStart(2, '0'), w / 2, 24);
    drips(g, w, h, rng, 14, '#151310');
  })),
  concrete: (tint = 0x6a6458, key = 'c') => cached('concrete' + key + tint, () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(tint & 0xffff);
    noiseFill(g, w, h, tint, 22, rng);
    stains(g, w, h, rng, 30, '#2a2620', 6);
    drips(g, w, h, rng, 22, '#1d1a15');
  })),
  wallLower: (tint = 0x3d5245) => cached('wl' + tint, () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(tint & 0xfff);
    noiseFill(g, w, h, tint, 18, rng);
    stains(g, w, h, rng, 24, '#121510', 5);
  })),
  tile: () => cached('tile', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(3);
    noiseFill(g, w, h, 0x3a3a38, 16, rng);
    g.fillStyle = '#1b1b1a';
    for (let i = 0; i <= 4; i++) { g.fillRect(0, i * 16, w, 1); g.fillRect(i * 16, 0, 1, h); }
    stains(g, w, h, rng, 20, '#0d0c0b', 6);
    stains(g, w, h, rng, 8, '#8f8f86', 3); // wet highlights
  })),
  wetConcrete: () => cached('wet', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(11);
    noiseFill(g, w, h, 0x2e2d2b, 14, rng);
    stains(g, w, h, rng, 22, '#0e0d0c', 8);
    stains(g, w, h, rng, 14, '#77746c', 4);
  })),
  carpet: () => cached('carpet', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(5);
    noiseFill(g, w, h, 0x4a1012, 26, rng);
    stains(g, w, h, rng, 18, '#1a0405', 7);
  })),
  wood: () => cached('wood', () => canvasTex(32, 64, (g, w, h) => {
    const rng = makeRng(9);
    noiseFill(g, w, h, 0x4a3324, 14, rng);
    for (let x = 0; x < w; x += 2) { g.fillStyle = rgb(0, 0, 0, rng() * 0.25); g.fillRect(x, 0, 1, h); }
    stains(g, w, h, rng, 6, '#140b06', 4);
  })),
  door: (tint = 0x4b3a2e) => cached('door' + tint, () => canvasTex(32, 64, (g, w, h) => {
    const rng = makeRng(tint & 0xfff);
    noiseFill(g, w, h, tint, 14, rng);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.strokeRect(3.5, 4.5, w - 7, 24); g.strokeRect(3.5, 34.5, w - 7, 25);
    g.fillStyle = '#b8a070'; g.fillRect(w - 7, 32, 3, 3);
    stains(g, w, h, rng, 10, '#120c08', 4);
  })),
  ceiling: () => cached('ceil', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(13);
    noiseFill(g, w, h, 0x2d2c2a, 12, rng);
    g.fillStyle = '#151413';
    for (let i = 0; i <= 2; i++) { g.fillRect(0, i * 32, w, 1); g.fillRect(i * 32, 0, 1, h); }
    stains(g, w, h, rng, 14, '#3d2a15', 6);
  })),
  pipe: () => cached('pipe', () => canvasTex(16, 32, (g, w, h) => {
    const rng = makeRng(17);
    noiseFill(g, w, h, 0x4c4a44, 18, rng);
    stains(g, w, h, rng, 8, '#5a2e12', 3);
  })),
};
