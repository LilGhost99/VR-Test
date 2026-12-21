// PS1-style rendering helpers: vertex snapping, low-res nearest textures, seeded RNG.
import * as THREE from 'three';

const snapUniform = { value: new THREE.Vector2(320, 240) };
export function setSnapRes(x, y) { snapUniform.value.set(x, y); }

/** Adds PS1 vertex jitter to any built-in material. */
export function psxify(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snapUniform;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      {
        vec4 sp = gl_Position;
        if (sp.w > 0.0) {
          vec2 grid = uSnap * 0.5;
          sp.xy = floor(sp.xy / sp.w * grid + 0.5) / grid * sp.w;
          gl_Position = sp;
        }
      }`
    );
  };
  mat.customProgramCacheKey = () => 'psx1';
  return mat;
}

/** Lit PS1 material. opts: color, map, emissive, transparent, opacity, side */
export function mat(opts = {}) {
  return psxify(new THREE.MeshLambertMaterial(opts));
}
/** Unlit PS1 material (for glowing things, faces in the dark, etc). */
export function flat(opts = {}) {
  return psxify(new THREE.MeshBasicMaterial(opts));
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
export function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  // mipmaps stop distant textures from shimmering in VR; magnification stays crunchy
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.userData.canvas = c;
  return t;
}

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
  if (!texCache.has(key)) texCache.set(key, fn());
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
