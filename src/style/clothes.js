// What people wear, painted. Matte, a little faded; every colour is pulled into the game's family (PAL in psx.js; no pure black / white).
//
// WRAP UV convention (CONTRACT.md): u = 0.5 front (+Z), u = 0 / 1 back centre, u = 0.25 the part's +X side, u = 0.75 its -X side. v = 1 (canvas top) collar /
// waist / shoulder, v = 0 (canvas bottom) hem / cuff. Seen from the front, u grows to the viewer's LEFT, so words are painted mirrored.
import * as THREE from 'three';
import { mat as flatMat, canvasTex, makeRng, PAL } from '../psx.js';
import { pixelText } from '../cabin/panel.js';
const mat = (o) => flatMat({ flatShading: false, ...o }); // cloth is soft: only faces, hands and things keep their hard facets

// ---------------------------------------------------------------- colour helpers
const texCache = new Map();
function cached(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}
const hexRgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const rgbHex = (r, g, b) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);

function toHsl(c) {
  let [r, g, b] = hexRgb(c).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl(h, s, l) {
  if (s === 0) return rgbHex(l * 255, l * 255, l * 255);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return rgbHex(f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255);
}
/** Pull any colour into the muted, desaturated, slightly olive family (matte paint, no pure black/white). */
export function muted(c, { sat = 0.3, lo = 0.11, hi = 0.76 } = {}) {
  let [h, s, l] = toHsl(c);
  s = Math.min(s, sat) * 0.85;
  l = Math.max(lo, Math.min(hi, l)); // clamp, so palette colours like PAL.beige stay exactly where they are
  // nudge greys and cool tones a touch toward olive so everything lives in one world
  const olive = 0.17;
  const dh = ((olive - h + 1.5) % 1) - 0.5;
  h = (h + dh * (s < 0.08 ? 0.6 : 0.12) + 1) % 1;
  if (s < 0.08) s = Math.max(s, 0.06);
  return fromHsl(h, s, l);
}
function shade(c, k) { // k < 1 darker, > 1 lighter; stays inside the no-pure-black/white range
  const [r, g, b] = hexRgb(c);
  const f = (v) => Math.max(16, Math.min(232, Math.round(k >= 1 ? v + (232 - v) * (k - 1) : v * k)));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
const lum = (c) => { const [r, g, b] = hexRgb(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
const cs = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
// Shoes and stockings are drawn in the old units on a canvas twice as fine, so half a unit is one texel: cloth can have a soft edge, letters stay as they were.
const F2 = 2, half = (v) => Math.floor(v * F2) / F2;
const cloth = (w, h, draw) => { const t = canvasTex(w * F2, h * F2, (g) => { g.scale(F2, F2); draw(g, w, h); }); t.userData.fine = F2; return t; }; // (fine: ev/mirror.js packs it at its old size)
function rect(g, x, y, w, h, c) { g.fillStyle = cs(c); g.fillRect(half(x), half(y), half(w), half(h)); }
/** Wrap shading in steps: lit front, darker to the sides and the back. */
function wrapBands(g, W, H, c, y0 = 0) {
  const T = [1.05, 1, 0.95, 0.89, 0.83, 0.77, 0.71].map((k) => shade(c, k));
  for (let x = 0; x < W; x += 0.5) {
    const k = Math.cos(((x + 0.25) / W - 0.47) * Math.PI * 2); // 1 front, -1 back (the light comes a little from one side)
    rect(g, x, y0, 0.5, H - y0, T[Math.min(6, Math.floor((1 - k) * 3.5))]);
  }
}

// ---------------------------------------------------------------- cloth
// A garment is painted flat first (colour, weave, seams, pockets) and then the whole of it is shaded once with a relief: every fold is a soft ridge, lit from
// above and the left, dark on its far side. The relief of a kind of garment is worked out once and used for every colour of it.
// Units: torso 64 x 32 (tucked in) or 37 (hanging loose), 51 rows to the metre from the base of the neck down; jackets 64 x 48 (40 rows of jacket, 8 of plain
// cloth for lapels and collar); one arm segment 16 x 16; a leg 32 x 64 (thigh on top, shin below); hips 48 x 8. FINE canvas pixels to a unit.
const FINE = 4, ROW = 51.1;
export const LOOSE = 37;
const row = (y) => (0.652 - y) * ROW; // height on the torso (m) -> row
const R = (g, x, y, w, h, c) => { g.fillStyle = typeof c === 'string' ? c : cs(c); g.fillRect(x, y, w, h); };
const poly = (g, pts, c) => { g.fillStyle = cs(c); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const line = (g, pts, c, w = 0.3) => { g.strokeStyle = cs(c); g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
/** Stitches along a line. */
const stitch = (g, pts, c) => { g.setLineDash([0.55, 0.45]); line(g, pts, c, 0.25); g.setLineDash([]); };
const dot = (g, x, y, r, c) => { g.fillStyle = cs(c); g.beginPath(); g.ellipse(x, y, r, r * (g.sq || 1), 0, 0, 6.3); g.fill(); };
const both = (W, fn) => { for (const o of [0, -W, W]) fn(o); };

const reliefs = new Map();
/** folds: [x0, y0, x1, y1, width, depth, from]: a ridge from a to b; it fades towards b (from: 1) or towards both ends (0). shade: [x, y, rx, ry, k] soft shadows. */
function relief(key, W, H, make) {
  if (reliefs.has(key)) return reliefs.get(key);
  const w = W * FINE, h = H * FINE, K = new Float32Array(w * h), o = make(makeRng(key.length * 131 + key.charCodeAt(0))); const { folds = [], shade = [], wrap = 0.16 } = o;
  for (let x = 0; x < w; x++) { const k = 1.03 - wrap * (1 - Math.cos(((x + 0.5) / w - 0.485) * Math.PI * 2)) * 0.5; for (let y = 0; y < h; y++) K[y * w + x] = k; }
  for (const [x0, y0, x1, y1, wd, dp, from = 1] of folds) for (const o2 of [0, -W, W]) {
    const ax = (x0 + o2) * FINE, ay = y0 * FINE, bx = (x1 + o2) * FINE, by = y1 * FINE, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, r = wd * FINE; let nx = -dy / L, ny = dx / L; if (ny > 0.05 || (Math.abs(ny) <= 0.05 && nx > 0)) { nx = -nx; ny = -ny; }
    const X0 = Math.max(0, Math.floor(Math.min(ax, bx) - r * 2.2)), X1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + r * 2.2)), Y0 = Math.max(0, Math.floor(Math.min(ay, by) - r * 2.2)), Y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + r * 2.2));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const px = x + 0.5 - ax, py = y + 0.5 - ay, t = (px * dx + py * dy) / L / L; if (t < -0.02 || t > 1) continue; const T = from ? Math.min(1, (t + 0.02) * 7) * (1 - t) ** 0.8 : Math.sin(Math.PI * Math.max(0, t)) ** 0.7;
      const wide = from ? 0.55 + 0.75 * t : 1, s = ((px * nx + py * ny) - Math.sin(t * Math.PI) * r * 0.5) / (r * wide); if (s < -2.2 || s > 2.2) continue; K[y * w + x] += dp * T * (s > 0 ? s * Math.exp(-s * s * 1.6) * 1.5 : s * Math.exp(-s * s * 2.6) * 2.7);
    }
  }
  for (const [x, y, rx, ry, k] of shade) for (const o2 of [0, -W, W]) { const X0 = Math.max(0, Math.floor((x + o2 - rx) * FINE)), X1 = Math.min(w, Math.ceil((x + o2 + rx) * FINE)), Y0 = Math.max(0, Math.floor((y - ry) * FINE)), Y1 = Math.min(h, Math.ceil((y + ry) * FINE)); for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) { const d = ((i / FINE - x - o2) / rx) ** 2 + ((j / FINE - y) / ry) ** 2; if (d < 1) K[j * w + i] *= 1 - k * (1 - d) ** 1.3; } }
  let n = 7; for (let i = 0; i < K.length; i++) { n = (n * 16807) % 2147483647; K[i] = Math.round(Math.max(0.42, Math.min(1.24, K[i] + (n / 2147483647 - 0.5) * 0.022)) * 30) / 30; } // (in steps, like paint; the grain of the cloth)
  reliefs.set(key, K); return K;
}
function garment(W, H, K, draw) {
  const t = canvasTex(W * FINE, H * FINE, (g) => { g.scale(FINE, FINE); g.sq = 1; draw(g, W, H); g.setTransform(1, 0, 0, 1, 0, 0); if (!K) return; const im = g.getImageData(0, 0, W * FINE, H * FINE), d = im.data; for (let i = 0, j = 0; j < K.length; i += 4, j++) { const k = K[j]; for (let q = 0; q < 3; q++) { const v = d[i + q] * k; d[i + q] = v < 13 ? 13 : v > 236 ? 236 : v; } d[i + 3] = 255; } g.putImageData(im, 0, 0); });
  t.userData.fine = FINE; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; return t; // (seen from down the hall it must not crawl)
}

/** What the cloth is woven or printed with, over its colour. ax: how much wider than high a unit is drawn there. */
function weave(g, W, H, kind, c, pc, sx = 1, sy = 0.7) {
  if (!kind || kind === 'none') return; const a = (k, x, y, w, h, col) => { g.globalAlpha = k; R(g, x, y, w, h, col); g.globalAlpha = 1; };
  if (kind === 'plaid') { const n = Math.max(1, Math.round(W / 5.33 / sx)), u = W / n, v = u * sy; for (let i = 0; i < n; i++) { a(0.42, i * u, 0, u * 0.42, H, pc); a(0.5, i * u + u * 0.68, 0, u * 0.07, H, shade(c, 1.5)); } for (let y = 0; y < H; y += v) { a(0.42, 0, y, W, v * 0.42, pc); a(0.5, 0, y + v * 0.68, W, v * 0.07, shade(c, 1.5)); } }
  else if (kind === 'stripes') { const n = Math.round(W / 1.6 / sx); for (let i = 0; i < n; i++) a(0.75, i * W / n, 0, W / n * 0.26, H, pc); }
  else if (kind === 'check') { const n = Math.round(W / 1.6 / sx), u = W / n; for (let i = 0; i < n; i++) a(0.6, i * u, 0, u * 0.18, H, pc); for (let y = 0; y < H; y += u * sy) a(0.6, 0, y, W, u * sy * 0.18, pc); }
  else if (kind === 'dots') { const n = Math.round(W / 2.667 / sx), u = W / n; g.sq = sy; for (let j = 0, y = u * sy * 0.5; y < H; y += u * sy, j++) for (let i = 0; i < n; i++) dot(g, (i + (j % 2) * 0.5 + 0.25) * u, y, 0.42 * sx, pc); g.sq = 1; }
  else if (kind === 'flowers') { const n = Math.round(W / 5.33 / sx), u = W / n, r = makeRng(9), leaf = 0x4a5a3a; g.sq = sy; for (let j = 0, y = u * sy * 0.5; y < H; y += u * sy, j++) for (let i = 0; i < n; i++) { const x = (i + (j % 2) * 0.5 + 0.25) * u + (r() - 0.5), q = r() * 6; for (let p = 0; p < 5; p++) dot(g, x + Math.cos(q + p * 1.257) * 0.75 * sx, y + Math.sin(q + p * 1.257) * 0.75 * sx * sy, 0.55 * sx, pc); dot(g, x, y, 0.4 * sx, shade(c, 1.6)); dot(g, x + 1.7 * sx, y + 0.9 * sy, 0.4 * sx, leaf); } g.sq = 1; }
  else if (kind === 'knit') { for (let x = 0; x < W; x += 1) a(0.5, x, 0, 0.3, H, shade(c, 0.7)); for (let y = 0; y < H; y += 0.7) a(0.16, 0, y, W, 0.22, shade(c, 0.6)); }
  else if (kind === 'cord') { for (let x = 0; x < W; x += 0.75) a(0.55, x, 0, 0.3, H, shade(c, 0.68)); }
  else if (kind === 'tweed') { const r = makeRng(5); for (let i = 0; i < W * H * 1.5; i++) a(0.26, r() * W, r() * H, 0.5, 0.35, r() < 0.5 ? shade(c, 0.68) : shade(c, 1.22)); }
  else if (kind === 'denim') { const r = makeRng(6); for (let i = 0; i < W * H * 1.2; i++) a(0.28, r() * W, r() * H, 0.25, 0.8, r() < 0.5 ? shade(c, 0.76) : shade(c, 1.3)); }
}
const rib = (g, W, y, h, c, step = 1) => { R(g, 0, y, W, h, shade(c, 0.93)); for (let x = 0; x < W; x += step) R(g, x, y, step * 0.4, h, shade(c, 0.72)); R(g, 0, y - 0.25, W, 0.3, shade(c, 0.6)); };
const seam = (g, x, y0, y1, c) => { R(g, x, y0, 0.25, y1 - y0, shade(c, 0.66)); R(g, x + 0.25, y0, 0.25, y1 - y0, shade(c, 1.1)); };
/** A pocket sewn on: w x h at (x, y); flap: rows of flap; point: how far it comes to a point. */
function pocket(g, x, y, w, h, c, { flap = 0, point = 0.8, button = null, st = null } = {}) {
  poly(g, [[x - 0.2, y], [x + w + 0.3, y], [x + w + 0.3, y + h - point + 0.4], [x + w / 2, y + h + 0.45], [x - 0.2, y + h - point + 0.4]], shade(c, 0.66)); poly(g, [[x, y], [x + w, y], [x + w, y + h - point], [x + w / 2, y + h], [x, y + h - point]], shade(c, 1.02));
  if (st) stitch(g, [[x + 0.4, y], [x + 0.4, y + h - point - 0.2], [x + w / 2, y + h - 0.45], [x + w - 0.4, y + h - point - 0.2], [x + w - 0.4, y]], st);
  if (flap) { poly(g, [[x - 0.2, y], [x + w + 0.3, y], [x + w + 0.3, y + flap - 0.4], [x + w / 2, y + flap + 0.7], [x - 0.2, y + flap - 0.4]], shade(c, 0.6)); poly(g, [[x - 0.1, y - 0.2], [x + w + 0.1, y - 0.2], [x + w + 0.1, y + flap - 0.6], [x + w / 2, y + flap + 0.35], [x - 0.1, y + flap - 0.6]], shade(c, 1.07)); } else { R(g, x, y, w, 0.7, shade(c, 1.08)); R(g, x, y + 0.7, w, 0.2, shade(c, 0.76)); }
  if (button != null) { dot(g, x + w / 2, y + (flap ? flap - 0.5 : 0.4), 0.36, button); }
}
const button = (g, x, y, c, r = 0.42) => { g.sq = 0.72; dot(g, x + 0.12, y + 0.16, r, shade(c, 0.42)); dot(g, x, y, r, c); dot(g, x, y, r * 0.3, shade(c, 0.5)); g.sq = 1; };

// ---------------------------------------------------------------- prints on the front
const WORDS = ['NIGHT DOG', 'NIGHT SHIFT', 'DEAD END', 'KRANK', 'LOW TIDE', 'SUBWAY 9', 'GRAVEYARD', 'NO SIGNAL', 'RUST CITY', 'MOTEL 13', 'BAD OMEN', 'GOOD BOY'];
/** Words the right way round once they are on somebody (the texture is worn mirrored). s: units to a letter pixel. */
function words(g, s, x, y, c, k = 0.5) { const t = document.createElement('canvas'), w = s.length * 6 - 1; t.width = w; t.height = 7; pixelText(t.getContext('2d'), s, 0, 0, cs(c)); g.save(); g.imageSmoothingEnabled = false; g.translate(x, y); g.scale(-k, k * 0.72); g.drawImage(t, -w / 2, 0); g.restore(); }
function print(g, W, kind, pc, c, word) {
  const x = W / 2, sq = 0.72; if (kind === 'stripe') { R(g, 0, 9, W, 2.6, pc); R(g, 0, 12.4, W, 0.8, pc); R(g, 0, 7.4, W, 0.8, pc); return; }
  if (kind === 'target') { g.sq = sq; for (const [r, q] of [[6, pc], [4.6, c], [3.4, pc], [2, c], [1, pc]]) dot(g, x, 12, r, q); g.sq = 1; }
  else if (kind === 'skull') { g.sq = sq; dot(g, x, 10.6, 4.6, pc); g.sq = 1; R(g, x - 2.6, 12.2, 5.2, 3.2, pc); g.sq = sq * 1.15; for (const s of [-1, 1]) dot(g, x + s * 1.8, 11, 1.25, c); g.sq = 1; poly(g, [[x, 12.2], [x - 0.6, 13.2], [x + 0.6, 13.2]], c); for (let i = -2; i < 3; i++) R(g, x + i - 0.12, 14, 0.25, 1.4, c); }
  else if (kind === 'logo' || kind === 'text') {
    const [a, b] = word.split(' '), k = Math.min(0.62, 17 / (Math.max(a.length, (b || '').length) * 6));
    if (kind === 'logo') { g.sq = sq; dot(g, x, 9, 3.6, pc); dot(g, x - 1.3, 8.6, 2.9, c); dot(g, x + 4.6, 7.6, 0.4, pc); dot(g, x - 4.4, 10, 0.3, pc); dot(g, x - 3, 6.6, 0.3, pc); g.sq = 1; words(g, b ? `${a} ${b}` : a, x, 13, pc, Math.min(0.42, 18 / ((a.length + (b ? b.length + 1 : 0)) * 6))); R(g, x - 5, 16.4, 10, 0.35, pc); } // (a moon, and the name under it)
    else { words(g, a, x, 7.6, pc, k); if (b) words(g, b, x, 7.6 + k * 0.72 * 9.5, pc, k); }
  }
  const r = makeRng(word.length * 7 + 3); for (let i = 0; i < 46; i++) { g.globalAlpha = 0.7; R(g, x - 9 + r() * 18, 5 + r() * 12, 0.25 + r() * 0.5, 0.25, c); } g.globalAlpha = 1; // (washed many times)
}

// ---------------------------------------------------------------- torso
const FOLDS = {
  /** Shirt, tucked in: pulled from the armpits and gathered into the belt. */
  tucked: (H) => ({ folds: [...[-1, 1].flatMap((d) => { const a = 32 + d * 15.5; return [[a, 8.5, a - d * 9, 12, 1.1, 0.2], [a, 10.5, a - d * 8, 17, 1, 0.17], [a - d, 13, a - d * 4, 21, 0.9, 0.12], [a - d * 2, H - 1, a - d * 6, 21, 1.1, 0.2], [a - d * 7, H - 1, a - d * 8.5, 20, 0.9, 0.16], [a - d * 11, H - 1, a - d * 11, 24, 0.8, 0.13], [a, 24, a - d * 9, 20.5, 1, 0.12], [a + d, 9, a + d * 8, 14, 1.1, 0.18], [a + d * 2, H - 1, a + d * 6, 20, 1.1, 0.18], [a + d * 8, H - 1, a + d * 9, 23, 1, 0.14]]; })], shade: [[16, 12, 4, 9, 0.2], [48, 12, 4, 9, 0.2], [32, H, 40, 3, 0.22], [32, 0, 40, 2.4, 0.15]] }),
  /** T-shirt, hanging: from the shoulders and the chest straight down. */
  loose: (H) => ({ folds: [...[-1, 1].flatMap((d) => { const a = 32 + d * 15.5; return [[a, 9, a - d * 8, 12.5, 1.2, 0.2], [a, 11.5, a - d * 7, 18, 1.1, 0.17], [a - d * 4, 15, a - d * 6, 34, 1.3, 0.14], [a - d * 11, 19, a - d * 9.5, H, 1.3, 0.12], [a - d, 30, a - d * 12, 26, 1.4, 0.15], [a, 33.5, a - d * 9, 31, 1.1, 0.13], [a + d, 9.5, a + d * 8, 15, 1.2, 0.18], [a + d * 5, 17, a + d * 6, H, 1.4, 0.14], [a + d, 30, a + d * 11, 27, 1.3, 0.14]]; })], shade: [[16, 12, 4, 10, 0.2], [48, 12, 4, 10, 0.2], [32, 0, 40, 2, 0.12], [32, H + 0.5, 40, 2, 0.16]] }),
  /** Sweatshirt or jumper: few folds, fat ones, gathered over the ribbing. */
  thick: (H) => ({ folds: [...[-1, 1].flatMap((d) => { const a = 32 + d * 15.5; return [[a, 9, a - d * 9, 13, 1.8, 0.2], [a, 13, a - d * 7, 20, 1.6, 0.15], [a - d * 2, H - 4, a - d * 8, 25, 1.7, 0.2], [a - d * 9, H - 4, a - d * 11, 25.5, 1.4, 0.15], [a + d, 10, a + d * 8, 15, 1.7, 0.17], [a + d * 4, H - 4, a + d * 9, 25, 1.7, 0.18]]; }), [27, H - 4, 28, 27, 1.2, 0.13], [37, H - 4, 36, 27, 1.2, 0.13]], shade: [[16, 12, 4, 10, 0.2], [48, 12, 4, 10, 0.2], [32, H - 3.5, 40, 2, 0.2], [32, 0, 40, 2, 0.12]] }),
};
/** The neck of a shirt: skin down to `to`, w wide at the top. */
function neckline(g, W, c, skin, w, to, round = false) {
  const x = W / 2, edge = []; for (let i = 0; i <= 12; i++) { const t = i / 12, q = round ? Math.sqrt(1 - t * t) : 1 - t; edge.push([w * q, to * t]); }
  const side = (k, s) => edge.map(([a, b]) => [x + s * a * k, b * k]), ring = (k) => [...side(k, 1), ...side(k, -1).reverse()]; poly(g, ring(1.16), shade(c, 0.72)); poly(g, ring(1), shade(skin, 0.94)); poly(g, [[x - w, 0], [x + w, 0], [x + w * 0.6, Math.min(1.6, to * 0.5)], [x - w * 0.6, Math.min(1.6, to * 0.5)]], shade(skin, 0.72));
}
/** The ribbed band round a neck. */
function crew(g, W, c) { const p = (r, q) => Array.from({ length: 17 }, (_, i) => { const a = (i / 8 - 1) * 1.57; return [W / 2 + Math.sin(a) * r, Math.cos(a) * q]; }); line(g, p(4.2, 2.95), c, 0.95); line(g, p(4.75, 3.45), shade(c, 0.6), 0.25); line(g, p(4.2, 2.95), shade(c, 0.86), 0.25); }
function topTexture(o) {
  const { top, color: c, out } = o, key = `top|${top}|${c}|${o.print}|${o.pc}|${o.ringer}|${o.under}|${o.word}|${o.tie}|${o.skin}|${o.pattern}|${o.wc}|${out}|${o.guay}`, H0 = out ? LOOSE : 32, kind = top === 'hoodie' || top === 'sweater' ? 'thick' : out ? 'loose' : 'tucked';
  return cached(key, () => garment(64, H0, relief(`torso${kind}${H0}`, 64, H0, () => FOLDS[kind](H0)), (g, W, H) => {
    const x = W / 2; R(g, 0, 0, W, H, c); weave(g, W, H, top === 'sweater' ? 'knit' : o.pattern, c, o.wc); for (const sx of [W / 4, W * 3 / 4]) seam(g, sx, 9, H, c);
    if (top === 'dress-shirt' || top === 'polo') {
      const polo = top === 'polo', bt = lum(c) > 0.5 ? shade(c, 1.35) : 0xb8b09a, end = polo ? 11 : H;
      if (o.tie) neckline(g, W, c, o.skin, 2, o.tie === 'loose' ? 5 : 1.2); else neckline(g, W, c, o.skin, 3.6, polo ? 5.4 : 6.4);
      R(g, x - 1.3, o.tie ? 1.5 : 5.6, 2.7, end - 5.6 + (o.tie ? 4 : 0), shade(c, 1.05)); R(g, x + 1.4, o.tie ? 1.5 : 5.6, 0.3, end - 5.6 + (o.tie ? 4 : 0), shade(c, 0.62)); stitch(g, [[x - 1, 6], [x - 1, end]], shade(c, 0.8)); if (polo) R(g, x - 1.3, end - 0.2, 3, 0.3, shade(c, 0.6));
      for (let y = polo ? 7 : 7.6; y < end - 1.4; y += polo ? 2.6 : 4.3) button(g, x, y, bt);
      if (o.guay) { // guayabera: four pockets and rows of tucks, front and back
        for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { const u = x + s * (7.4 + i * 0.75); R(g, u, 3, 0.28, H - 4, shade(c, 0.76)); R(g, u + 0.28, 3, 0.2, H - 4, shade(c, 1.12)); } for (let y = 6; y < H - 2; y += 1.7) dot(g, x + s * 8.6, y, 0.26, shade(c, 0.6)); }
        for (const s of [-1, 1]) for (const y of [9, 25.5]) pocket(g, x + s * 8.6 - 3, y, 6, y > 20 ? 7.5 : 6.5, c, { button: bt }); both(W, (q) => { for (const u of [-6, -5.2, 5.2, 6]) { R(g, q + u, 4, 0.28, H - 5, shade(c, 0.76)); } });
      } else if (!polo) { pocket(g, x - 11.4, 9.2, 5.8, 6.2, c, { st: shade(c, 0.8) }); both(W, (q) => { R(g, q - 13, 5.4, 26, 0.3, shade(c, 0.74)); R(g, q - 0.9, 5.7, 0.3, H, shade(c, 0.84)); R(g, q + 0.7, 5.7, 0.3, H, shade(c, 0.84)); }); } // (yoke and box pleat behind)
      if (o.tie) for (let i = 0; i < 4; i++) { g.globalAlpha = 0.09; poly(g, [[x - 0.2 - i * 0.12, 5], [x + 1.1 + i * 0.2, 5], [x + 2.2 + i * 0.25, H - 6], [x + 0.4, H - 4 + i * 0.3], [x - 0.8, H - 6]], 0x16120e); g.globalAlpha = 1; } // the tie itself lies on it (humanoid.js)
      if (out) { R(g, 0, H - 1, W, 0.25, shade(c, 0.72)); R(g, 0, H - 0.35, W, 0.35, shade(c, 0.6)); }
    } else if (top === 'bodice') { // of a wedding dress: lace to the throat, small buttons, darts to a narrow waist
      const nk = shade(c, 0.9); neckline(g, W, nk, o.skin, 3.4, 2.2, true); for (let y = 0.6; y < 9; y += 1.25) for (let i = 0; i < W; i += 1.7) { const e = y > 7 ? 0.5 + 0.5 * Math.sin(i * 0.74) : 1; if (e < 0.4) continue; g.globalAlpha = 0.5; g.sq = 0.7; dot(g, i + (Math.round(y / 1.25) % 2) * 0.85, y, 0.5, shade(c, 0.74)); dot(g, i + (Math.round(y / 1.25) % 2) * 0.85, y, 0.24, shade(c, 1.2)); g.sq = 1; g.globalAlpha = 1; }
      for (let i = 0; i < W; i += 2) poly(g, [[i, 9], [i + 1, 10.1], [i + 2, 9], [i + 2, 9.5], [i + 1, 10.6], [i, 9.5]], shade(c, 0.72)); for (const s of [-1, 1]) for (const u of [4.5, 9.5]) { line(g, [[x + s * u, 13], [x + s * u * 0.7, H]], shade(c, 0.76), 0.3); line(g, [[x + s * u + 0.3, 13], [x + s * u * 0.7 + 0.3, H]], shade(c, 1.15), 0.25); } for (let y = 3.6; y < H - 1; y += 1.9) button(g, x, y, shade(c, 1.4), 0.34); both(W, (q) => { for (let y = 2; y < H - 1; y += 1.4) button(g, q, y, shade(c, 1.4), 0.34); });
    } else if (top === 'scrubs') {
      if (o.under) neckline(g, W, c, o.under, 4, 6.6); else neckline(g, W, c, o.skin, 4, 6.6); line(g, [[x - 4.6, 0], [x, 7.6], [x + 4.6, 0]], shade(c, 1.1), 0.9); line(g, [[x - 5.3, 0], [x, 8.6], [x + 5.3, 0]], shade(c, 0.7), 0.25);
      pocket(g, x - 12, 10, 6, 6, c, { point: 0, st: shade(c, 0.8) }); for (const s of [-1, 1]) pocket(g, x + s * 9 - 3.7, 25, 7.4, 8, c, { point: 0, st: shade(c, 0.8) }); R(g, 0, H - 1.6, W, 0.3, shade(c, 0.74)); R(g, 0, H - 0.4, W, 0.4, shade(c, 0.6)); for (const sx of [W / 4, W * 3 / 4]) R(g, sx - 0.2, H - 4, 0.6, 4, shade(c, 0.45));
    } else if (top === 'hoodie') {
      neckline(g, W, c, o.under ?? 0x8a8678, 3.6, 2.6, true); print(g, W, o.print, o.pc, c, o.word);
      poly(g, [[x - 6.5, 20.5], [x + 6.5, 20.5], [x + 10.6, 25.6], [x + 10.6, 32.6], [x - 10.6, 32.6], [x - 10.6, 25.6]], shade(c, 0.62)); poly(g, [[x - 6.3, 20.8], [x + 6.3, 20.8], [x + 10.2, 25.7], [x + 10.2, 32.6], [x - 10.2, 32.6], [x - 10.2, 25.7]], shade(c, 1.03)); for (const s of [-1, 1]) { line(g, [[x + s * 6.4, 20.8], [x + s * 10.3, 25.8]], shade(c, 0.42), 0.6); stitch(g, [[x + s * 5.6, 21], [x + s * 9.5, 26], [x + s * 9.5, 32]], shade(c, 0.78)); }
      R(g, x - 0.12, 3, 0.25, 17.6, shade(c, 0.86)); g.sq = 0.72; for (const s of [-1, 1]) dot(g, x + s * 2.7, 3.2, 0.45, 0x8a8468); g.sq = 1; rib(g, W, H - 3.6, 3.6, c);
    } else if (top === 'sweater') {
      if (o.print === 'stripe') { for (const [y, h] of [[10, 2.2], [13.4, 0.8], [15.4, 2.2]]) { R(g, 0, y, W, h, o.pc); } g.globalAlpha = 0.5; for (let u = 0; u < W; u += 1) R(g, u, 10, 0.3, 8, shade(c, 0.6)); g.globalAlpha = 1; }
      neckline(g, W, c, o.under ?? o.skin, 3.7, 2.4, true); crew(g, W, c); rib(g, W, H - 3.6, 3.6, c);
      for (const s of [-1, 1]) for (let y = 0.5; y < 9; y += 0.9) R(g, x + s * (7 + y * 0.9), y, 0.7, 0.35, shade(c, 0.7)); // the raglan seam
    } else { // tee / tee-long / a plain long sleeve
      if (top !== 'plain') print(g, W, o.print, o.pc, c, o.word); const nk = o.ringer ?? shade(c, 0.86); neckline(g, W, nk, o.under ?? o.skin, 3.7, 2.5, true); crew(g, W, nk);
      both(W, (q) => R(g, q - 6, 0, 12, 0.9, nk)); if (out) { R(g, 0, H - 1.3, W, 0.25, shade(c, 0.7)); stitch(g, [[0, H - 0.9], [W, H - 0.9]], shade(c, 0.8)); R(g, 0, H - 0.35, W, 0.35, shade(c, 0.58)); }
    }
  }));
}

// ---------------------------------------------------------------- jacket (64 x 48: row 0 = 0.632 m; the shell goes down as far as its cut does)
const jr = (y) => (0.632 - y) * ROW;
function jacketTexture(c, style, lining) {
  const soft = style === 'knit', stiff = style === 'leather' || style === 'denim';
  return cached(`jacket|${c}|${style}`, () => garment(64, 48, relief(`jacket${soft}${stiff}`, 64, 48, () => ({ folds: [...[-1, 1].flatMap((d) => { const a = 32 + d * 15.5, k = stiff ? 1.3 : soft ? 0.8 : 1, w = soft ? 1.7 : 1.2; return [[a, 8.5, a - d * 7, 13, w, 0.18 * k], [a, 12, a - d * 6, 20, w, 0.14 * k], [a - d, 27, a - d * 9, 23, w, 0.15 * k], [a - d, 30, a - d * 10, 28, w * 0.9, 0.12 * k], [a - d * 6, 31, a - d * 5, 41, w, 0.12], [a + d, 9, a + d * 8, 14, w, 0.17 * k], [a + d * 2, 26, a + d * 10, 23, w, 0.15 * k], [a + d * 4, 28, a + d * 7, 41, w * 1.2, 0.14]]; })], shade: [[16, 11, 4, 10, 0.2], [48, 11, 4, 10, 0.2], [32, 0, 40, 2, 0.14]], wrap: 0.14 })), (g, W, H) => {
    const x = W / 2, dark = shade(c, 0.6); R(g, 0, 0, W, H, c); weave(g, W, H, { knit: 'knit', blazer: 'none', plain: 'tweed', denim: 'denim', work: 'none' }[style], c, c); for (const u of [W / 4, W * 3 / 4]) seam(g, u, 8, 41, c);
    R(g, x - 0.12, 0, 0.3, 41, shade(c, 0.4)); // where the two sides meet
    if (style === 'blazer' || style === 'plain') {
      for (const s of [-1, 1]) { const p = x + s * 10.6 - 3.4; R(g, p, jr(0.06), 6.8, 0.35, shade(c, 0.4)); poly(g, [[p - 0.1, jr(0.06) + 0.3], [p + 6.9, jr(0.06) + 0.3], [p + 6.9, jr(0.06) + 2.4], [p - 0.1, jr(0.06) + 2.4]], shade(c, 1.08)); R(g, p, jr(0.06) + 2.4, 6.9, 0.35, dark); line(g, [[x + s * 8.6, 12], [x + s * 8, 28]], shade(c, 0.76), 0.25); } // flaps, darts
      poly(g, [[x - 11.6, 10.4], [x - 7.2, 10], [x - 7.2, 11.1], [x - 11.6, 11.5]], shade(c, 1.12)); R(g, x - 11.6, 11.4, 4.4, 0.25, dark); if (style === 'blazer') poly(g, [[x - 11, 10.4], [x - 10.2, 8.6], [x - 9.2, 10.1], [x - 8.6, 8.8], [x - 7.8, 10.1]], 0xb8b09a);
      for (const y of [0.2, 0.115]) button(g, x + 1.4, jr(y), style === 'blazer' ? 0xa08a4a : shade(c, 0.5), 0.6); both(W, (q) => { R(g, q - 0.1, 2, 0.25, 40, shade(c, 0.74)); R(g, q - 0.1, jr(0.06), 0.4, 14, shade(c, 0.36)); }); R(g, 0, 38.5, W, 0.3, shade(c, 0.72));
    } else if (style === 'waistcoat') {
      for (let i = 0; i < 5; i++) button(g, x + 1.2, jr(0.29 - i * 0.062), 0xa08a4a, 0.55); for (const s of [-1, 1]) { const p = x + s * 9.4 - 2.8; R(g, p, jr(0.12), 5.6, 0.9, shade(c, 1.1)); R(g, p, jr(0.12) + 0.9, 5.6, 0.3, dark); R(g, p, jr(0.12) - 0.2, 5.6, 0.2, 0xa08a4a); line(g, [[x + s * 8, 12], [x + s * 7, 29]], shade(c, 0.76), 0.25); } both(W, (q) => { R(g, q - 0.1, 1, 0.25, 34, shade(c, 0.74)); R(g, q - 5, jr(0.12), 10, 1, shade(c, 0.84)); R(g, q - 1, jr(0.12) - 0.2, 2, 1.4, 0x9a9070); });
    } else if (style === 'denim' || style === 'work') {
      const st = style === 'denim' ? 0xb08a4a : shade(c, 1.4), bt = style === 'denim' ? 0xa09070 : shade(c, 0.45); R(g, 0, 7.4, W, 0.3, dark); stitch(g, [[0, 8], [W, 8]], st); for (const s of [-1, 1]) { pocket(g, x + s * 9.4 - 3.2, 8.4, 6.4, 7, c, { flap: 2.2, button: bt, st }); if (style === 'denim') { line(g, [[x + s * 7, 15.6], [x + s * 5, 30]], shade(c, 0.66), 0.3); stitch(g, [[x + s * 7.6, 15.6], [x + s * 5.6, 30]], st); line(g, [[x + s * 11.4, 15.6], [x + s * 12.4, 30]], shade(c, 0.66), 0.3); } else pocket(g, x + s * 10 - 4, 21.5, 8, 8.6, c, { point: 0, st }); stitch(g, [[x + s * 3.4, 8], [x + s * 3.4, 33]], st); }
      for (let y = 0.4; y > 0; y -= 0.085) button(g, x + 2.2, jr(y), bt, 0.55); both(W, (q) => { for (const s of [-1, 1]) line(g, [[q + s * 8, 8], [q + s * 5, 30]], shade(c, 0.7), 0.3); });
      if (style === 'denim') { R(g, 0, jr(0.045), W, 3, shade(c, 0.95)); R(g, 0, jr(0.045), W, 0.3, dark); stitch(g, [[0, jr(0.045) + 0.7], [W, jr(0.045) + 0.7]], st); stitch(g, [[0, jr(0.045) + 2.4], [W, jr(0.045) + 2.4]], st); g.globalAlpha = 0.25; for (const u of [20, 44]) dot(g, u, 21, 3, shade(c, 1.4)); g.globalAlpha = 1; } else R(g, 0, 35.4, W, 0.3, dark);
    } else if (style === 'hivis') {
      const pale = 0xcac8b6, ed = shade(c, 0.62), strip = (px, py, w, h) => { R(g, px - 0.4, py - 0.4, w + 0.8, h + 0.8, ed); R(g, px, py, w, h, pale); g.globalAlpha = 0.35; for (let u = px; u < px + w; u += 0.6) for (let v = py; v < py + h; v += 0.6) R(g, u, v, 0.25, 0.25, 0x8a8c80); g.globalAlpha = 1; };
      for (const u of [x - 11.5, x + 8.5, 5.5, W - 8.5]) strip(u, 0, 3, 17); for (const y of [17, 26]) strip(-1, y, W + 2, 2.8); R(g, x - 0.6, 6, 1.2, 36, shade(c, 0.5)); for (let y = 8; y < 34; y += 0.8) R(g, x - 0.3, y, 0.6, 0.35, 0x8a8a7c); pocket(g, x - 12, 21, 6, 4.4, c, { point: 0 }); R(g, 0, 32.6, W, 1, ed);
    } else if (style === 'knit') {
      for (const s of [-1, 1]) pocket(g, x + s * 9.6 - 3.4, 23.5, 6.8, 7, c, { point: 0 }); for (let y = 0.3; y > -0.02; y -= 0.075) button(g, x + 1.1, jr(y), 0x5a4228, 0.7); R(g, x + 2.4, 0, 0.3, 40, shade(c, 0.6)); R(g, x - 2.7, 0, 0.3, 40, shade(c, 0.6)); rib(g, W, jr(-0.01), 6, c); for (const s of [-1, 1]) R(g, x + s * 9.6 - 3.4, 23.5, 6.8, 1.2, shade(c, 0.76));
    } else if (style === 'leather') {
      for (const s of [-1, 1]) { line(g, [[x + s * 7.6, 22], [x + s * 11.4, 28]], shade(c, 0.4), 0.6); line(g, [[x + s * 7.3, 22], [x + s * 11.1, 28]], 0x9a9684, 0.25); line(g, [[x + s * 8, 10], [x + s * 7, 21]], shade(c, 0.62), 0.25); R(g, x + s * 2 - 0.15, 4, 0.3, 30, 0x8a8674); } R(g, 0, 7, W, 0.25, dark); both(W, (q) => R(g, q - 0.1, 7, 0.25, 34, dark)); R(g, 0, jr(0.04), W, 3, shade(c, 0.86)); R(g, 0, jr(0.04), W, 0.3, dark);
      const r = makeRng(12); g.globalAlpha = 0.3; for (let i = 0; i < 40; i++) { const u = r() * W, v = r() * 38; line(g, [[u, v], [u + (r() - 0.5) * 5, v + 0.4 + r()]], shade(c, 1.9), 0.3); } g.globalAlpha = 1; // where it shines
    } void lining;
    const L = shade(c, soft ? 0.95 : 1.1); R(g, 0, 41, W, 7, L); weave(g, W, 0, 'none'); R(g, W - 5, 41, 1, 7, shade(c, 0.74)); R(g, W - 2, 41, 2, 7, shade(c, 0.66)); if (soft) for (let u = 0; u < W; u += 5) R(g, u, 41, 1.6, 7, shade(c, 0.72)); // the cloth of lapels and collar, stitched along its outer edge
  }));
}

// ---------------------------------------------------------------- arms (16 x 16; the row where a short sleeve ends: 8.8)
const ARM = {
  upper: () => ({ folds: [[2, 3, 9, 5.5, 0.8, 0.16, 0], [9, 2.5, 15, 5, 0.8, 0.14, 0], [0, 7, 7, 10, 0.8, 0.15, 0], [8, 8, 15, 11, 0.8, 0.15, 0], [3, 15.6, 10, 12.4, 0.8, 0.22, 0], [9, 15.4, 16, 12.8, 0.8, 0.2, 0], [1, 13.8, 7, 14.8, 0.6, 0.2, 0]], shade: [[8, 16, 14, 2.4, 0.14], [8, 0, 14, 2.4, 0.08]], wrap: 0.2 }),
  fore: () => ({ folds: [[2, 1, 9, 3.4, 0.8, 0.22, 0], [8, 1.4, 15, 3.6, 0.8, 0.2, 0], [0, 4, 7, 5.4, 0.7, 0.16, 0], [9, 6, 15, 8.4, 0.8, 0.13, 0], [1, 8, 8, 10.4, 0.8, 0.12, 0], [4, 12.6, 11, 11.2, 0.8, 0.16, 0], [11, 12.8, 17, 11.6, 0.7, 0.14, 0]], shade: [[8, 0, 14, 2, 0.12], [8, 13, 14, 1.4, 0.12]], wrap: 0.2 }),
  short: () => ({ folds: [[2, 3, 9, 6, 0.8, 0.16, 0], [9, 2.5, 15, 6, 0.8, 0.15, 0], [4, 8.6, 6, 4, 0.8, 0.14], [12, 8.6, 11, 4, 0.8, 0.14]], shade: [[8, 9.6, 14, 1.6, 0.34], [8, 0, 14, 2.4, 0.08]], wrap: 0.2 }),
  bare: () => ({ folds: [[6, 10, 6.6, 16, 0.6, 0.12, 0], [9.4, 9, 9, 16, 0.6, 0.1, 0], [4, 1, 7, 8, 1.6, 0.08, 0]], wrap: 0.22 }),
};
function sleeveTexture(kind, o) {
  const seg = kind === 'long' ? o.seg || 'fore' : kind === 'tee-upper' ? 'short' : 'bare', key = `arm|${kind}|${seg}|${o.color}|${o.under}|${o.ringer}|${o.skin}|${o.cuff}|${o.knit}|${o.watch}|${o.pattern}|${o.wc}|${o.peek}|${o.st}|${o.side}`;
  return cached(key, () => garment(16, 16, relief('arm' + seg, 16, 16, ARM[seg]), (g, W, H) => {
    const c = o.color;
    if (kind === 'tee-upper') { // a short sleeve over an undershirt or the skin
      const low = o.under ?? o.skin; R(g, 0, 0, W, H, low); if (o.under) for (const y of [11, 13.4]) line(g, [[2, y], [14, y + 1]], shade(low, 0.84), 0.3); R(g, 0, 0, W, 8.9, c); weave(g, W, 8.9, o.pattern, c, o.wc, 1, 1.1);
      if (o.ringer) { R(g, 0, 5.4, W, 1, o.ringer); R(g, 0, 7.2, W, 1.7, o.ringer); } else { R(g, 0, 7.5, W, 0.25, shade(c, 0.7)); stitch(g, [[0, 7.9], [W, 7.9]], shade(c, 0.8)); } R(g, 0, 8.55, W, 0.4, shade(o.ringer ?? c, 0.6));
    } else if (kind === 'bare') { // the forearm: rolled cuff or nothing on top, a watch
      R(g, 0, 0, W, H, o.skin); if (c != null) { R(g, 0, 0, W, 5, c); weave(g, W, 5, o.pattern, c, o.wc, 1, 1.1); R(g, 0, 2.9, W, 0.35, shade(c, 0.58)); R(g, 0, 4.6, W, 0.4, shade(c, 0.6)); stitch(g, [[0, 0.8], [W, 0.8]], shade(c, 0.8)); R(g, 0, 5, W, 0.7, shade(o.skin, 0.62)); }
      if (o.watch) { R(g, 0, 12.6, W, 1.4, 0x2a2420); R(g, 0, 12.6, W, 0.3, 0x4a4038); dot(g, 13, 13.3, 1.15, 0xa89a6a); dot(g, 13, 13.3, 0.8, 0xd0c8b0); R(g, 12.9, 12.7, 0.2, 0.7, 0x2a2a24); }
    } else {
      R(g, 0, 0, W, H, c); weave(g, W, H, o.knit ? 'knit' : o.pattern, c, o.wc, 1, 1.1); seam(g, o.st != null ? 1 : 0.2, 0, H, c); if (o.st != null) stitch(g, [[1.9, 0], [1.9, H]], o.st);
      if (seg === 'fore') {
        if (o.cuff === 'lace') { for (let y = 9; y < 16; y += 1.4) for (let i = 0; i < W; i += 1.6) { g.globalAlpha = 0.5; dot(g, i + (Math.round(y / 1.4) % 2) * 0.8, y, 0.45, shade(c, 0.74)); g.globalAlpha = 1; } R(g, 0, 15.5, W, 0.5, shade(c, 0.7)); for (let y = 9; y < 15; y += 1.3) button(g, 12, y, shade(c, 1.4), 0.3); } else if (o.cuff === 'rib') { rib(g, W, 13.2, 3, c, 0.8); }
        else if (o.cuff === 'peek') { for (let i = 0; i < 3; i++) dot(g, 11.4, 10.4 + i * 1.2, 0.34, o.st2 ?? shade(c, 0.5)); R(g, 0, 14.1, W, 0.4, shade(c, 0.5)); if (o.peek != null) { R(g, 0, 14.5, W, 1.5, o.peek); R(g, 0, 15.6, W, 0.4, shade(o.peek, 0.7)); } }
        else if (o.cuff) { R(g, 0, 13, W, 3, shade(c, 1.06)); R(g, 0, 12.8, W, 0.35, shade(c, 0.62)); stitch(g, [[0, 13.7], [W, 13.7]], o.st ?? shade(c, 0.8)); button(g, 11.6, 14.6, o.st != null ? 0xa09070 : shade(c, 1.4), 0.5); R(g, 0, 15.6, W, 0.4, shade(c, 0.6)); }
      }
    }
  }));
}

// ---------------------------------------------------------------- legs
const LEG = {
  slacks: () => ({ folds: [[8, 2, 14, 7, 1, 0.16], [24, 2, 18, 7, 1, 0.16], [8, 5, 13, 11, 1, 0.12], [24, 28, 17, 31, 1, 0.13, 0], [8, 31, 15, 34, 1, 0.15, 0], [23, 34, 16, 37, 0.9, 0.11, 0], [28, 29, 36, 32, 1.1, 0.22, 0], [27, 33, 37, 35, 1.1, 0.2, 0], [4, 36, -4, 39, 1, 0.14, 0], [9, 59, 17, 61, 1, 0.2, 0], [24, 57, 15, 60, 1, 0.15, 0], [28, 58, 36, 61, 1, 0.16, 0]], shade: [[0, 32, 5, 6, 0.14], [16, 64, 20, 3, 0.14]], wrap: 0.2 }),
  jeans: () => ({ folds: [[8, 1, 15, 5, 1, 0.2], [24, 1, 17, 5, 1, 0.2], [8, 4, 14, 10, 1, 0.16], [24, 5, 19, 11, 1, 0.14], [24, 27, 15, 30, 1.1, 0.17, 0], [7, 30, 16, 33, 1.1, 0.19, 0], [25, 33, 15, 36, 1, 0.15, 0], [27, 28, 37, 31, 1.2, 0.26, 0], [27, 32, 37, 34, 1.1, 0.24, 0], [4, 36, -5, 38.5, 1, 0.18, 0], [8, 54, 17, 57, 1.1, 0.2, 0], [25, 56, 14, 60, 1.2, 0.24, 0], [7, 60, 17, 62.5, 1, 0.22, 0], [27, 55, 38, 59, 1.2, 0.2, 0], [29, 60, 38, 62, 1, 0.18, 0]], shade: [[0, 32, 5, 6, 0.16], [16, 64, 20, 3, 0.16]], wrap: 0.2 }),
};
function legTexture(style, c, pattern) {
  const denim = style === 'jeans' || style === 'baggy';
  return cached(`leg|${style}|${c}|${pattern}`, () => garment(32, 64, relief('leg' + denim, 32, 64, denim ? LEG.jeans : LEG.slacks), (g, W, H) => {
    const x = W / 2; R(g, 0, 0, W, H, c); weave(g, W, H, denim ? 'denim' : pattern, c, shade(c, 0.62), 1, 1);
    if (denim) {
      const st = 0xa8844a; g.save(); for (const [u, y, r, q, a] of [[x, 13, 4.5, 11, 0.5], [x, 31, 4.6, 5, 0.6], [x, 44, 3.4, 9, 0.3], [0, 10, 4, 7, 0.3], [W, 10, 4, 7, 0.3]]) for (let i = 5; i > 0; i--) { g.globalAlpha = a * 0.24; g.fillStyle = cs(shade(c, 1.5)); g.beginPath(); g.ellipse(u, y, r * i / 5, q * i / 5, 0, 0, 6.3); g.fill(); } g.restore(); // worn pale on the thigh and the knee
      for (const u of [7.8, 24]) { seam(g, u, 0, H, c); stitch(g, [[u + 0.8, 0], [u + 0.8, H]], st); } R(g, 0, H - 2, W, 0.3, shade(c, 0.62)); stitch(g, [[0, H - 1.5], [W, H - 1.5]], st); for (let i = 0; i < W; i += 1.6) R(g, i, H - 1.2, 0.8, 1.2, shade(c, 1.25)); // (the hem, roped)
      both(W, (q) => { poly(g, [[q - 3.6, 1.6], [q + 3.6, 1.6], [q + 3.6, 7.4], [q, 9], [q - 3.6, 7.4]], shade(c, 0.7)); poly(g, [[q - 3.3, 1.8], [q + 3.3, 1.8], [q + 3.3, 7.2], [q, 8.6], [q - 3.3, 7.2]], shade(c, 1.04)); stitch(g, [[q - 2.9, 2.6], [q + 2.9, 2.6]], st); stitch(g, [[q - 2.9, 2], [q - 2.9, 7], [q, 8.1], [q + 2.9, 7], [q + 2.9, 2]], st); });
    } else if (style === 'slacks') { R(g, x, 0, 0.3, H, shade(c, 1.13)); R(g, x + 0.3, 0, 0.35, H, shade(c, 0.74)); both(W, (q) => R(g, q - 0.1, 9, 0.3, H, shade(c, 0.76))); for (const u of [8, 24]) seam(g, u, 0, H, c); line(g, [[9.4, 0], [8.2, 6.4]], shade(c, 0.5), 0.4); R(g, 0, H - 0.4, W, 0.4, shade(c, 0.6)); both(W, (q) => { R(g, q - 2.6, 2.6, 5.2, 0.35, shade(c, 0.5)); dot(g, q, 3.6, 0.35, shade(c, 0.5)); }); }
    else { for (const u of [8, 24]) seam(g, u, 0, H, c); pocket(g, 5, 14, 6, 8, c, { point: 0, st: shade(c, 0.8) }); R(g, 0, H - 2.4, W, 0.3, shade(c, 0.72)); R(g, 0, H - 0.4, W, 0.4, shade(c, 0.6)); }
  }));
}

function hipsTexture(style, c, belt, pattern) {
  return cached(`hips|${style}|${c}|${belt}|${pattern}`, () => garment(48, 8, relief('hips', 48, 8, () => ({ folds: [[24, 7.6, 17, 3.6, 0.8, 0.18], [24, 7.6, 31, 3.6, 0.8, 0.18], [22, 7.8, 14, 6, 0.8, 0.14], [26, 7.8, 34, 6, 0.8, 0.14]], wrap: 0.18 })), (g, W, H) => {
    const x = W / 2, denim = style === 'jeans' || style === 'baggy'; R(g, 0, 0, W, H, c); weave(g, W, H, denim ? 'denim' : pattern, c, shade(c, 0.62), 1, 1);
    if (style === 'scrubs') { R(g, 0, 0, W, 1.6, shade(c, 0.92)); for (let i = 0; i < W; i += 0.8) R(g, i, 0, 0.3, 1.6, shade(c, 0.76)); line(g, [[x - 0.5, 1], [x - 1.2, 5]], PAL.bone, 0.45); line(g, [[x + 0.5, 1], [x + 1, 4.4]], PAL.bone, 0.45); return; }
    R(g, 0, 0, W, 1.9, shade(c, 0.94)); R(g, 0, 0.2, W, 1.5, belt); R(g, 0, 0.2, W, 0.25, shade(belt, 1.5)); R(g, 0, 1.7, W, 0.35, shade(c, 0.55)); for (const u of [x - 7, x + 6, 3, W - 4, W / 4, W * 3 / 4]) { R(g, u, 0, 0.9, 2.1, shade(c, 1.05)); R(g, u + 0.9, 0.2, 0.25, 1.8, shade(c, 0.5)); }
    R(g, x - 1.5, 0, 3, 1.9, 0xa8985e); R(g, x - 1, 0.45, 2, 1, belt); R(g, x - 0.2, 0.7, 1.5, 0.35, 0xc8ba84); line(g, [[x + 0.4, 2], [x + 0.4, 7]], shade(c, 0.6), 0.35); line(g, [[x + 1.8, 2], [x + 1.7, 6], [x + 0.4, 7.4]], denim ? 0xa8844a : shade(c, 0.8), 0.25);
    for (const s of [-1, 1]) { line(g, [[x + s * 6.4, 2], [x + s * 8, 4.2], [x + s * 11.4, 5]], shade(c, 0.5), 0.45); if (denim) stitch(g, [[x + s * 6, 2], [x + s * 7.7, 4.6], [x + s * 11.4, 5.5]], 0xa8844a); else line(g, [[x + s * 4, 2], [x + s * 4.1, 8]], shade(c, 0.76), 0.3); }
    both(W, (q) => { R(g, q - 0.12, 2, 0.3, 6, shade(c, 0.62)); if (denim) line(g, [[q - 11, 2.4], [q, 4.4], [q + 11, 2.4]], shade(c, 0.62), 0.3); });
  }));
}

/** A skirt (48 x 24). Its pleats are really there (humanoid.js); this is what they are made of. */
function skirtTexture(c, pattern, wc) {
  return cached(`skirt|${c}|${pattern}|${wc}`, () => garment(48, 24, relief('skirt', 48, 24, () => ({ folds: Array.from({ length: 12 }, (_, i) => [i * 4 + 2, 3, i * 4 + 2, 24, 1.1, 0.12]), shade: [[24, 3.4, 30, 1.6, 0.16]], wrap: 0.18 })), (g, W, H) => { R(g, 0, 0, W, H, c); weave(g, W, H, pattern, c, wc, 1, 1); R(g, 0, 0, W, 2.4, shade(c, 0.9)); R(g, 0, 2.4, W, 0.35, shade(c, 0.5)); R(g, 0, H - 1.4, W, 0.25, shade(c, 0.74)); R(g, 0, H - 0.4, W, 0.4, shade(c, 0.6)); }));
}

// ---------------------------------------------------------------- shoes (32 x 24)
// rows 0-9 the side (heel at x 0, toe at x 31, ankle on top), rows 10-13 the edge of the sole, rows 14-23 from above.
function shoeTexture(style, color, foot) {
  return cached(`shoe|${style}|${color}|${foot}`, () => cloth(32, 24, (g, W, H) => {
    const c = color, dk = shade(c, 0.7), lt = shade(c, 1.18), seam = shade(c, 0.52);
    rect(g, 0, 0, W, 10, c); rect(g, 0, 14, W, 10, c);
    rect(g, 0, 7, W, 3, shade(c, 0.84)); rect(g, 0, 0, W, 1, dk);
    const sole = (a, b, cc) => { rect(g, 0, 10, W, 4, a); rect(g, 0, 10, W, 1, b); rect(g, 0, 13, W, 1, cc); };
    if (style === 'sneaker') {
      sole(PAL.bone, shade(PAL.bone, 0.86), shade(PAL.bone, 0.55)); for (let x = 1; x < W; x += 3) rect(g, x, 12, 1, 1, shade(PAL.bone, 0.72));
      rect(g, 0, 2, 5, 7, dk); rect(g, 5, 2, 1, 8, seam);                                    // heel counter
      for (let i = 0; i < 6; i++) rect(g, 10 + i, 9 - i, 2, 1, PAL.bone);                     // side stripe
      rect(g, 25, 3, 7, 7, shade(PAL.bone, 0.9)); rect(g, 24, 3, 1, 7, seam);                 // toe cap (side)
      rect(g, 25, 14, 7, 10, shade(PAL.bone, 0.94)); rect(g, 24, 14, 1, 10, seam);            // toe cap (top)
      rect(g, 11, 17, 13, 4, shade(c, 0.8)); for (let x = 12; x < 23; x += 2) rect(g, x, 16, 1, 6, PAL.bone); // tongue + laces
      rect(g, 13, 18, 1, 2, shade(PAL.bone, 0.7));
    } else if (style === 'boot') {
      sole(0x2a2822, 0x5a4a34, 0x1c1b17); for (let x = 0; x < W; x += 2) rect(g, x, 12, 1, 2, 0x1c1b17); // lug sole, stitched welt
      for (let x = 1; x < W; x += 2) rect(g, x, 10, 1, 1, shade(c, 1.5));
      rect(g, 24, 2, 8, 7, shade(c, 0.88)); rect(g, 23, 1, 1, 8, seam); rect(g, 26, 3, 4, 1, lt); rect(g, 0, 3, 4, 6, dk);
      rect(g, 23, 14, 1, 10, seam); rect(g, 24, 14, 8, 10, shade(c, 0.9)); rect(g, 26, 16, 3, 2, lt);
      rect(g, 9, 17, 14, 4, shade(c, 0.7)); for (let x = 10; x < 22; x += 2) { rect(g, x, 17, 1, 4, shade(c, 1.45)); rect(g, x, 16, 1, 1, 0x8a8468); rect(g, x, 21, 1, 1, 0x8a8468); }
    } else if (style === 'strap') { // open shoe with a strap: the foot (or sock) shows
      sole(shade(c, 0.6), shade(c, 0.8), shade(c, 0.4));
      rect(g, 7, 14, 14, 10, foot); rect(g, 7, 14, 1, 10, shade(foot, 0.7)); rect(g, 7, 0, 14, 5, foot); rect(g, 7, 5, 14, 1, dk);
      rect(g, 12, 14, 3, 10, c); rect(g, 12, 0, 3, 6, c); rect(g, 14, 14, 1, 10, dk); rect(g, 13, 2, 1, 2, 0xa8a084);
      rect(g, 26, 16, 3, 2, lt);
    } else { // leather lace-ups / loafers
      sole(shade(c, 0.5), shade(c, 0.95), shade(c, 0.34));
      rect(g, 0, 3, 5, 7, dk); rect(g, 23, 2, 1, 8, seam); rect(g, 26, 3, 4, 1, lt); rect(g, 24, 7, 8, 2, dk);
      rect(g, 23, 14, 1, 10, seam); rect(g, 25, 16, 5, 2, lt); rect(g, 24, 22, 8, 2, dk);
      rect(g, 10, 17, 9, 4, shade(c, 0.6)); for (let x = 11; x < 18; x += 2) rect(g, x, 17, 1, 4, shade(c, 0.4)); rect(g, 19, 16, 1, 6, seam);
    }
  }));
}
/** Bare leg in a skirt: knee shading, optional socks / tights (32 x 32, one shin). */
function stockingTexture(skin, sock, high) {
  return cached(`sock|${skin}|${sock}|${high}`, () => cloth(16, 32, (g, W, H) => {
    wrapBands(g, W, H, skin); rect(g, 6, 2, 5, 1, shade(skin, 0.86)); rect(g, 6, 6, 5, 1, shade(skin, 0.82)); rect(g, 7, 3, 3, 2, shade(skin, 1.08)); // knee cap
    if (sock == null) return;
    const y = high ? 7 : 22; g.save(); g.beginPath(); g.rect(0, y, W, H - y); g.clip(); wrapBands(g, W, H, sock); g.restore();
    rect(g, 0, y, W, 2, shade(sock, 0.8)); for (let x = 0; x < W; x += 2) rect(g, x, y, 1, 2, shade(sock, 1.1)); rect(g, 0, y - 1, W, 1, shade(skin, 0.7));
  }));
}

// ---------------------------------------------------------------- opts -> materials
function inferPants(o) {
  if (o.pantsStyle) return o.pantsStyle;
  if (o.denim) return 'jeans';
  const [r, g, b] = hexRgb(o.pants ?? 0x2f3340);
  return (b > r + 18 && b >= g) ? 'jeans' : 'slacks';
}
const M_OPTS = { sat: 0.34 };

export function makeClothing(opts = {}) {
  const skinC = opts.skin ?? PAL.skin; // kept exactly: the face is painted from the same colour (no seam)
  const top = opts.top ?? 'plain', shirtC = muted(opts.shirt ?? 0x6b6b70, M_OPTS), shirtLike = top === 'dress-shirt' || top === 'polo';
  const pc = muted(opts.printColor ?? (lum(shirtC) > 0.45 ? PAL.ink : PAL.bone), { sat: 0.5 }), ringer = opts.ringer != null ? muted(opts.ringer, { sat: 0.45 }) : null;
  const under = top === 'tee-long' ? muted(opts.undershirt ?? PAL.olive, M_OPTS) : top !== 'dress-shirt' && opts.undershirt != null ? muted(opts.undershirt, M_OPTS) : null;
  const tie = opts.tie ? muted(opts.tie === true ? PAL.olive : opts.tie, { sat: 0.45 }) : null;
  const pattern = opts.pattern || 'none', wc = muted(opts.patternColor ?? (lum(shirtC) > 0.45 ? 0x3a4458 : 0xb8b09a), { sat: 0.5 }), guay = !!opts.guayabera;
  // does it hang over the trousers?
  const out = top === 'plain' ? false : opts.skirt && top !== 'hoodie' && top !== 'sweater' ? false : opts.untucked ?? (guay || !shirtLike || top === 'polo');
  const word = opts.printText || WORDS[Math.abs(opts.seed ?? 1) % WORDS.length], pk = { pattern, wc };

  const skin = flatMat({ color: skinC }), skinV = flatMat({ color: skinC, vertexColors: true }); // head, neck, nose, hands: shading baked in vertex colours
  const sleeve = (kind, o) => mat({ map: sleeveTexture(kind, o) }), bare = (cuffC) => { foreArmKind = cuffC != null ? 'rolled' : 'bare'; return sleeve('bare', { color: cuffC, skin: skinC, watch: !!opts.watch, ...(cuffC != null ? pk : {}) }); };
  const shirt = mat({ map: topTexture({ top, color: shirtC, print: opts.print ?? 'none', pc: opts.print && opts.print !== 'none' ? pc : 0, ringer, under, word: opts.print === 'logo' || opts.print === 'text' ? word : '', tie: tie != null && (opts.looseTie ? 'loose' : 'tight'), skin: skinC, out, guay, ...pk }) });

  let upperArm, foreArm, foreArmKind = 'sleeve', upperArmKind = 'sleeve'; const rolled = !!opts.rolledSleeves || opts.sleeves === 'rolled' || opts.rolled === true;
  if (top === 'tee' || top === 'tee-long' || top === 'scrubs' || top === 'polo' || opts.sleeves === 'short') {
    upperArm = sleeve('tee-upper', { color: shirtC, under, ringer, skin: skinC, ...pk }); upperArmKind = 'short'; foreArm = under != null ? sleeve('long', { color: under, cuff: 'rib' }) : bare(null);
  } else if (rolled) { upperArm = sleeve('long', { seg: 'upper', color: shirtC, ...pk }); foreArm = bare(shirtC); }
  else { const knit = top === 'sweater'; upperArm = sleeve('long', { seg: 'upper', color: shirtC, knit, ...pk }); foreArm = sleeve('long', { color: shirtC, knit, cuff: top === 'dress-shirt' ? 'shirt' : top === 'bodice' ? 'lace' : 'rib', ...pk }); }

  let foreArmR = opts.watch && foreArmKind !== 'sleeve' ? sleeve('bare', { color: foreArmKind === 'rolled' ? shirtC : null, skin: skinC, watch: false, ...(foreArmKind === 'rolled' ? pk : {}) }) : null, jacket = null, jacketKind = null; // (the watch is on one wrist)
  if (opts.jacket) {
    const s0 = opts.jacketStyle ?? 'plain', js = opts.vest && (s0 === 'plain' || s0 === 'blazer') ? 'waistcoat' : s0, jc = muted(opts.jacket, js === 'hivis' ? { sat: 0.72, lo: 0.3 } : M_OPTS);
    jacket = mat({ map: jacketTexture(jc, js) }); jacketKind = js;
    if (!opts.vest) { // a vest leaves the shirt sleeves showing
      const knit = js === 'knit', st = js === 'denim' ? 0xa8844a : null, peek = js === 'blazer' || js === 'plain', way = js === 'plain' ? 'tweed' : js === 'denim' ? 'denim' : 'none';
      foreArmKind = 'coat'; upperArmKind = 'coat'; foreArmR = null; upperArm = sleeve('long', { seg: 'upper', color: jc, knit, pattern: way, st }); foreArm = sleeve('long', { color: jc, knit, pattern: way, st, cuff: peek ? 'peek' : js === 'denim' || js === 'work' ? 'shirt' : 'rib', peek: peek && top === 'dress-shirt' && !rolled ? shirtC : undefined });
    }
  }

  const pantsStyle = inferPants(opts), pantsC = muted(opts.pants ?? (pantsStyle === 'jeans' || pantsStyle === 'baggy' ? 0x4f5d6e : PAL.charcoal), M_OPTS), pp = opts.pantsPattern || 'none';
  const pants = mat({ map: legTexture(pantsStyle, pantsC, pp) }), hipsPants = mat({ map: hipsTexture(pantsStyle, pantsC, muted(opts.belt ?? 0x2a2018, M_OPTS), pp) });
  const skirt = opts.skirt ? mat({ map: skirtTexture(muted(opts.skirt, M_OPTS), opts.skirtPattern || 'none', muted(opts.skirtColor ?? 0xb8b09a, { sat: 0.5 })) }) : null;
  const sock = opts.socks != null ? muted(opts.socks, M_OPTS) : null;
  const shoeStyle = skirt && !opts.boots ? 'strap' : opts.shoeStyle ?? (pantsStyle === 'slacks' ? 'dress' : 'sneaker');
  const shoes = flatMat({ map: shoeTexture(shoeStyle, muted(opts.shoes ?? (shoeStyle === 'dress' ? PAL.shoeBrown : 0x2a2620), { sat: 0.35 }), sock ?? skinC) });
  const shin = skirt ? mat({ map: stockingTexture(skinC, sock, opts.sockHigh !== false) }) : null;

  return {
    skin, skinV, hands: opts.gloves ? flatMat({ color: muted(opts.gloves, { sat: 0.35 }), vertexColors: true }) : skinV,
    shirt, out, tie, looseTie: !!opts.looseTie, cord: top === 'hoodie' ? ringer ?? shade(shirtC, 1.7) : null, upperArm, upperArmKind, foreArm, foreArmR, foreArmKind, pants, shin, hipsPants, shoes, shoeStyle,
    hair: flatMat({ color: muted(opts.hair ?? 0x3d2c20, { sat: 0.55, lo: 0.1, hi: 0.7 }) }),
    jacket, jacketKind, skirt,
  };
}

/** For debugging: returns the canvases of the textures behind a clothing set. */
export function debugCanvases(M) {
  const out = {};
  for (const [k, m] of Object.entries(M)) if (m && m.map && m.map.userData && m.map.userData.canvas) out[k] = m.map.userData.canvas;
  return out;
}
