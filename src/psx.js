// Shared look: clean faceted low-poly + hand-painted pixel textures (matte, desaturated, olive palette).
// Everything that draws a material or a canvas texture goes through the helpers below.
import { onLang } from './platform.js';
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
/** The same for something with words on it that hangs there for good: it is painted again when the language changes. */
export function wordTex(w, h, draw, ...rest) {
  const t = canvasTex(w, h, draw, ...rest); onLang(() => { const g = t.image.getContext('2d'); g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; }); return t;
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

// ---------- hand-painted pixel helpers (deliberate colour blocks, not per-pixel noise) ----------
function shade(hex, k) { // k < 1 darker, > 1 lighter (clamped, never pure black/white)
  const c = hexToRgb(hex).map((v) => Math.max(14, Math.min(232, Math.round(v * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
/** Base fill + a few rectangles of slightly lighter / darker paint, aligned to a pixel grid. */
export function paintBlocks(g, w, h, base, rng, { n = 14, min = 2, max = 8, spread = 0.08 } = {}) {
  g.fillStyle = shade(base, 1); g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const bw = min + Math.floor(rng() * (max - min)), bh = min + Math.floor(rng() * (max - min));
    g.fillStyle = shade(base, 1 + (rng() - 0.5) * 2 * spread);
    g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), bw, bh);
  }
}
/** Fake ambient occlusion painted as stepped dark bands at the bottom (and optionally top) of a surface. */
export function aoBands(g, w, h, { bottom = 4, top = 0, step = 2, color = 'rgba(20,18,12,', max = 0.45 } = {}) {
  for (let i = 0; i < bottom; i++) { g.fillStyle = color + (max * (1 - i / bottom)) + ')'; g.fillRect(0, h - (i + 1) * step, w, step); }
  for (let i = 0; i < top; i++) { g.fillStyle = color + (max * 0.6 * (1 - i / top)) + ')'; g.fillRect(0, i * step, w, step); }
}
/** Rust: blocky patches concentrated low and in the corners, with a few short vertical runs. */
export function rustBlocks(g, w, h, rng, { amount = 10, low = 0.7 } = {}) {
  for (let i = 0; i < amount; i++) {
    const corner = rng() < 0.5;
    const x = corner ? (rng() < 0.5 ? 0 : w - 6) + Math.floor(rng() * 4) : Math.floor(rng() * w);
    const y = Math.floor(h * low + rng() * h * (1 - low)) - 2;
    g.fillStyle = shade(PAL.rust, 0.85 + rng() * 0.35); g.fillRect(x, y, 2 + Math.floor(rng() * 4), 2 + Math.floor(rng() * 3));
    if (rng() < 0.5) { g.fillStyle = shade(PAL.rust, 0.75); g.fillRect(x + 1, y - 3 - Math.floor(rng() * 8), 1, 4 + Math.floor(rng() * 6)); }
  }
}

export const TEX = {
  // dirty greenish steel cabin panels: vertical brushed blocks, seams, rivets, rust at the bottom
  steel: () => cached('steel', () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(7);
    g.fillStyle = shade(PAL.steel, 1); g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = shade(PAL.steel, 0.94 + rng() * 0.12); g.fillRect(x, 0, 2, h); } // brushed strokes
    for (let i = 0; i < 6; i++) { g.fillStyle = shade(PAL.steel, 1.12); g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), 1, 6 + Math.floor(rng() * 10)); } // scratches
    g.fillStyle = shade(PAL.steel, 0.55); g.fillRect(0, 0, 1, h); g.fillRect(w / 2, 0, 1, h);       // panel seams
    g.fillStyle = shade(PAL.steel, 1.25); g.fillRect(1, 0, 1, h); g.fillRect(w / 2 + 1, 0, 1, h);
    for (let y = 4; y < h; y += 16) for (const x of [3, w / 2 - 4, w / 2 + 3, w - 4]) { g.fillStyle = shade(PAL.steel, 0.6); g.fillRect(x, y, 2, 2); g.fillStyle = shade(PAL.steel, 1.3); g.fillRect(x, y, 1, 1); }
    rustBlocks(g, w, h, rng, { amount: 9, low: 0.72 });
    aoBands(g, w, h, { bottom: 4, step: 2 });
  })),
  // cabin floor: olive-grey diamond plate with grime in the corners
  diamondPlate: () => cached('dplate', () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(21);
    g.fillStyle = shade(PAL.baseboard, 1); g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < w; x += 4) {
      g.fillStyle = shade(PAL.baseboard, 1.3); g.fillRect(x, y, 2, 1);
      g.fillStyle = shade(PAL.baseboard, 0.7); g.fillRect(x + 1, y + 1, 2, 1);
    }
    for (let i = 0; i < 5; i++) { g.fillStyle = shade(PAL.baseboard, 0.75); g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), 3, 2); }
  })),
  slab: (n) => cached('slab' + n, () => canvasTex(64, 32, (g, w, h) => {
    const rng = makeRng(31 + n);
    paintBlocks(g, w, h, 0x5a5a50, rng, { n: 16 });
    for (let x = -h; x < w; x += 8) { g.fillStyle = shade(0xa08a3a, 1); g.beginPath(); g.moveTo(x, h - 6); g.lineTo(x + 4, h - 6); g.lineTo(x + 8, h - 1); g.lineTo(x + 4, h - 1); g.fill(); }
    g.fillStyle = shade(PAL.charcoal, 0.8); g.fillRect(0, h - 7, w, 1); g.fillRect(0, h - 1, w, 1);
    g.fillStyle = shade(PAL.bone, 0.85); g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n).padStart(2, '0'), w / 2, 12);
    rustBlocks(g, w, h, rng, { amount: 5, low: 0.4 });
  })),
  // plaster / concrete walls: painted blocks, stains, stepped AO at the bottom
  concrete: (tint = PAL.wallUpper, key = 'c') => cached('concrete' + key + tint, () => canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(tint & 0xffff);
    paintBlocks(g, w, h, tint, rng, { n: 22, min: 2, max: 10, spread: 0.07 });
    for (let i = 0; i < 4; i++) { g.fillStyle = shade(tint, 0.82); g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h * 0.6), 1, 6 + Math.floor(rng() * 14)); } // water runs
    for (let i = 0; i < 3; i++) { g.fillStyle = shade(tint, 0.86); const x = Math.floor(rng() * w), y = Math.floor(rng() * h); g.fillRect(x, y, 6, 4); g.fillRect(x + 1, y - 1, 4, 6); } // damp patches
    aoBands(g, w, h, { bottom: 5, top: 2, step: 2 });
  })),
  wallLower: (tint = PAL.baseboard) => cached('wl' + tint, () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(tint & 0xfff);
    paintBlocks(g, w, h, tint, rng, { n: 10, spread: 0.06 });
    g.fillStyle = shade(tint, 1.25); g.fillRect(0, 0, w, 1); g.fillStyle = shade(tint, 0.7); g.fillRect(0, 1, w, 1); // top lip
    rustBlocks(g, w, h, rng, { amount: 3, low: 0.6 });
    aoBands(g, w, h, { bottom: 3, step: 2 });
  })),
  // floor tiles: joints + grime collected in the corners
  tile: () => cached('tile', () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(3);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      const b = 0.92 + rng() * 0.14;
      g.fillStyle = shade(PAL.baseboard, b); g.fillRect(tx * 16, ty * 16, 16, 16);
      g.fillStyle = shade(PAL.baseboard, b * 1.1); g.fillRect(tx * 16 + 2, ty * 16 + 2, 6, 3); // painted highlight
      g.fillStyle = shade(PAL.baseboard, b * 0.82); g.fillRect(tx * 16 + 1, ty * 16 + 13, 3, 2); // grime in a corner
    }
    g.fillStyle = shade(PAL.baseboard, 0.55); g.fillRect(0, 0, w, 1); g.fillRect(0, 16, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(16, 0, 1, h);
  })),
  wetConcrete: () => cached('wet', () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(11);
    paintBlocks(g, w, h, 0x45483f, rng, { n: 12, spread: 0.1 });
    for (let i = 0; i < 4; i++) { g.fillStyle = shade(0x45483f, 1.25); g.fillRect(Math.floor(rng() * w), Math.floor(rng() * h), 4, 1); } // wet glints
    g.fillStyle = shade(0x45483f, 0.7); g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); // slab joints
  })),
  carpet: () => cached('carpet', () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(5);
    paintBlocks(g, w, h, 0x4e2a24, rng, { n: 10, spread: 0.1 });
    g.fillStyle = shade(0x4e2a24, 0.75); for (let i = 0; i < w; i += 8) { g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
    g.fillStyle = shade(0x6b5a2e, 0.9); for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) g.fillRect(x - 1, y - 1, 2, 2); // worn pattern dots
  })),
  wood: () => cached('wood', () => canvasTex(16, 32, (g, w, h) => {
    const rng = makeRng(9);
    paintBlocks(g, w, h, 0x5c4330, rng, { n: 6, spread: 0.06 });
    for (let x = 0; x < w; x += 4) { g.fillStyle = shade(0x5c4330, 0.8); g.fillRect(x, 0, 1, h); }
    aoBands(g, w, h, { bottom: 2, step: 2 });
  })),
  // apartment doors: painted panels with bevel blocks, brass knob, scuffs at the bottom
  door: (tint = 0x5a4230) => cached('door' + tint, () => canvasTex(16, 32, (g, w, h) => {
    const rng = makeRng(tint & 0xfff);
    paintBlocks(g, w, h, tint, rng, { n: 5, spread: 0.05 });
    for (const [y, ph] of [[3, 11], [17, 12]]) {
      g.fillStyle = shade(tint, 0.7); g.fillRect(3, y, w - 6, ph);
      g.fillStyle = shade(tint, 1.18); g.fillRect(3, y, w - 6, 1); g.fillRect(3, y, 1, ph);
      g.fillStyle = shade(tint, 0.95); g.fillRect(4, y + 1, w - 8, ph - 2);
    }
    g.fillStyle = shade(0x9a8050, 1); g.fillRect(w - 4, 16, 2, 2);
    aoBands(g, w, h, { bottom: 2, step: 1 });
  })),
  ceiling: () => cached('ceil', () => canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(13);
    for (let ty = 0; ty < 2; ty++) for (let tx = 0; tx < 2; tx++) {
      g.fillStyle = shade(PAL.ceiling, 0.94 + rng() * 0.1); g.fillRect(tx * 16, ty * 16, 16, 16);
      for (let i = 0; i < 5; i++) { g.fillStyle = shade(PAL.ceiling, 0.85); g.fillRect(tx * 16 + Math.floor(rng() * 14), ty * 16 + Math.floor(rng() * 14), 1, 1); } // acoustic pits
    }
    g.fillStyle = shade(PAL.ceiling, 0.6); g.fillRect(0, 0, w, 1); g.fillRect(0, 16, w, 1); g.fillRect(0, 0, 1, h); g.fillRect(16, 0, 1, h);
    g.fillStyle = shade(PAL.rust, 1.1); g.fillRect(18, 4, 6, 4); g.fillRect(19, 3, 4, 6); // water stain
  })),
  pipe: () => cached('pipe', () => canvasTex(8, 16, (g, w, h) => {
    const rng = makeRng(17);
    paintBlocks(g, w, h, PAL.steel, rng, { n: 3 });
    g.fillStyle = shade(PAL.steel, 1.3); g.fillRect(2, 0, 1, h);
    rustBlocks(g, w, h, rng, { amount: 2, low: 0.2 });
  })),
};
