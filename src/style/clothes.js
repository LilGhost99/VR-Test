// Hand-painted pixel clothing (clean faceted low-poly look). Every texture is painted at REAL low
// resolution with deliberate colour blocks and baked shading (no per-pixel noise), and every colour is
// pulled into the game's matte, desaturated family (see PAL in psx.js; no pure black / white).
//
// WRAP UV convention (CONTRACT.md): u = 0.5 front (+Z), u = 0 / 1 back centre, u = 0.25 the part's +X
// side (the wearer's LEFT), u = 0.75 its -X side (wearer's right). v = 1 (canvas top) collar / waist /
// shoulder, v = 0 (canvas bottom) hem / cuff. Seen from the front, u grows to the viewer's LEFT, so text
// is painted mirrored and "wearer's left" sits at x < centre.
//
// Canvas sizes (one texel is ~1.5-2 cm on the body): torso 64x32, arm segments 16x16, leg 32x64,
// pelvis 48x8, skirt 48x24, shoes 32x24 (side view, sole strip, view from above; see SHOES in humanoid.js).
import { mat, canvasTex, makeRng, PAL } from '../psx.js';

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
// Everything is drawn in the old units on a canvas twice as fine, so half a unit is one texel: cloth can have a soft edge, letters stay as they were.
const FINE = 2, half = (v) => Math.floor(v * FINE) / FINE;
const cloth = (w, h, draw) => { const t = canvasTex(w * FINE, h * FINE, (g) => { g.scale(FINE, FINE); draw(g, w, h); }); t.userData.fine = FINE; return t; }; // (fine: ev/mirror.js packs it at its old size)
function rect(g, x, y, w, h, c) { g.fillStyle = cs(c); g.fillRect(half(x), half(y), half(w), half(h)); }
const veil = (g, x, y, w, h, a) => { g.fillStyle = `rgba(22,18,14,${a})`; g.fillRect(half(x), half(y), half(w), half(h)); }; // a shadow over whatever is there
/** A crease from a to b: thin, darker in its middle, a hint of light along one side. k: how deep (0..1). */
function crease(g, x0, y0, x1, y1, c, k = 0.5) {
  const n = Math.max(2, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * FINE)), up = Math.abs(x1 - x0) > Math.abs(y1 - y0);
  for (let i = 0; i <= n; i++) { const t = i / n, m = Math.sin(t * Math.PI), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + (up ? Math.sin(t * Math.PI) * 0.6 : 0); if (m < 0.15) continue; rect(g, x, y, 0.5, 0.5, shade(c, 1 - 0.26 * k * m)); rect(g, up ? x : x - 0.5, up ? y - 0.5 : y, 0.5, 0.5, shade(c, 1 + 0.09 * k * m)); }
}

/** Wrap shading in steps: lit front, darker to the sides and the back. */
function wrapBands(g, W, H, c, y0 = 0) {
  const T = [1.05, 1, 0.95, 0.89, 0.83, 0.77, 0.71].map((k) => shade(c, k));
  for (let x = 0; x < W; x += 0.5) {
    const k = Math.cos(((x + 0.25) / W - 0.47) * Math.PI * 2); // 1 front, -1 back (the light comes a little from one side)
    rect(g, x, y0, 0.5, H - y0, T[Math.min(6, Math.floor((1 - k) * 3.5))]);
  }
}
/** Painted fold: a short soft diagonal. */
function fold(g, x, y, len, dir, c, W) { for (const o of [0, -W, W]) crease(g, x + o, y, x + o + (len + 1) * dir, y + (len + 1) * 0.55, c, 0.6); }
/** Draw fn at x offsets 0, -W, +W so graphics wrap across the back seam. */
function wrapDraw(g, W, fn) { for (const o of [0, -W, W]) { g.save(); g.translate(o, 0); fn(); g.restore(); } }
function grime(g, W, H, rng, n, c) { for (let i = 0; i < n; i++) rect(g, rng() * W, rng() * H, 0.5 + rng(), 0.5, shade(c, 0.88)); }

// ---------------------------------------------------------------- tiny pixel font (3x5)
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '111100101101111', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '111101101101101', O: '111101101101111',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010',
  9: '010101011001110', ' ': '000000000000000', '-': '000000111000000', '!': '010010010000010', '.': '000000000000010',
  '&': '010101010101011',
};
const textWidth = (s) => s.length * 4 - 1;
/** Mirrored pixel text centred at cx (reads correctly once wrapped on the body). */
function pixText(g, s, cx, y, c) {
  s = s.toUpperCase();
  const tw = textWidth(s), x0 = Math.round(cx - tw / 2);
  g.fillStyle = cs(c);
  let x = 0;
  for (const ch of s) {
    const bits = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') g.fillRect(x0 + tw - (x + (i % 3)) - 1, y + Math.floor(i / 3) * 1.5, 1, 1.5);
    x += 4;
  }
}

// ---------------------------------------------------------------- prints (front & back)
const PRINT_WORDS = ['NIGHT DOG', 'NIGHT SHIFT', 'DEAD END', 'KRANK', 'LOW TIDE', 'SUBWAY 9', 'GRAVEYARD', 'NO SIGNAL', 'RUST CITY', 'MOTEL 13', 'BAD OMEN', 'GOOD BOY'];
const pickWord = (seed, word) => word || PRINT_WORDS[Math.abs(seed) % PRINT_WORDS.length];
function frontPrint(g, W, print, pc, body, seed, word) {
  const cx = W / 2;
  if (print === 'logo' || print === 'text') {
    const parts = pickWord(seed + (print === 'text' ? 3 : 0), word).split(' ');
    pixText(g, parts[0], cx, 7, pc);
    if (parts[1]) pixText(g, parts[1], cx, 15.5, pc);
  } else if (print === 'skull') {
    const S = ['01110', '11111', '10101', '11111', '01010'];
    S.forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') rect(g, cx - 2 + x, 8 + y, 1, 1, pc); }));
    rect(g, cx - 2, 14, 5, 1, shade(pc, 0.8));
  } else if (print === 'stripe') {
    rect(g, 0, 10, W, 2, pc); rect(g, 0, 13, W, 1, shade(pc, 0.75));
  } else if (print === 'target') {
    rect(g, cx - 3, 8, 7, 7, pc); rect(g, cx - 2, 9, 5, 5, body); rect(g, cx - 1, 10, 3, 3, pc);
  }
}
function backPrint(g, W, print, pc, seed) {
  if (print === 'none' || print === 'stripe') return;
  const rng = makeRng(seed * 7 + 1);
  wrapDraw(g, W, () => {
    rect(g, -5, 7, 10, 9, shade(pc, 0.6)); rect(g, -4, 8, 8, 7, pc);
    for (let i = 0; i < 8; i++) rect(g, -3 + (rng() * 6 | 0), 9 + (rng() * 5 | 0), 1, 1, shade(pc, 0.55));
  });
}

// ---------------------------------------------------------------- torso tops (64 x 32)
// The torso texture spans waist (bottom) to collar (top); front centre is x = 32.
function collar(g, W, c, kind) {
  const cx = W / 2;
  if (kind === 'crew') {
    rect(g, 0, 0, W, 1, shade(c, 0.78));
    rect(g, cx - 4, 0, 8, 2, shade(c, 0.78)); rect(g, cx - 3, 0, 6, 1, shade(c, 0.5)); // neck opening shadow
  }
}
function topTexture(o) {
  const key = `top|${o.top}|${o.color}|${o.print}|${o.pc}|${o.ringer}|${o.under}|${o.word}|${o.tie}|${o.skin}|${o.seedK}`;
  return cached(key, () => cloth(64, 32, (g, W, H) => {
    const rng = makeRng(1000 + o.seedK);
    const c = o.color, cx = W / 2;
    wrapBands(g, W, H, c);
    // side seams + side folds pulling toward the waist (every garment)
    for (const sx of [W / 4, W * 3 / 4]) rect(g, sx, 0, 1, H, shade(c, 0.66));
    for (const d of [-1, 1]) { // from the armpits towards the chest, and pulled in at the waist, front and back
      const a = cx + d * W / 4; crease(g, a - d * 1, 9, a - d * 8, 12.5, c, 0.7); crease(g, a - d * 1.5, 11.5, a - d * 6, 16, c, 0.5); crease(g, a - d * 1, 27, a - d * 8, 22.5, c, 0.65); crease(g, a - d * 2, 30, a - d * 10, 27, c, 0.6);
      const b = d > 0 ? 0 : W; crease(g, b + d * 14, 10, b + d * 7, 14, c, 0.6); crease(g, b + d * 14, 26, b + d * 6, 23, c, 0.6); veil(g, a - 2, 8, 4, 7, 0.1); }
    veil(g, 0, H - 4, W, 4, 0.06); veil(g, 0, 0, W, 2.5, 0.08);

    if (o.top === 'dress-shirt') {
      // open collar: V-neck showing skin, inner shadow, two collar wings, button placket, breast pocket
      const skin = o.skin, sd = shade(skin, 0.72);
      for (let y = 0; y < 7; y += 0.5) { const hw = Math.max(0.5, Math.round((4.4 - y * 0.62) * 2) / 2); rect(g, cx - hw - 0.5, y, hw * 2 + 1, 0.5, shade(c, 0.84)); rect(g, cx - hw, y, hw * 2, 0.5, y < 2 ? sd : shade(skin, 0.9)); }
      for (const d of [-1, 1]) crease(g, cx + d * 9, 4.5, cx + d * 4.5, 6.5, c, 0.7); // shadow of the collar points
      rect(g, 0, 0, W, 1, shade(c, 0.82)); // collar band round the back
      crease(g, cx - 4, 17, cx - 3, 28, c, 0.45); crease(g, cx + 5, 14, cx + 4, 27, c, 0.45); crease(g, cx + 8, 20, cx + 7, 29, c, 0.4);
      // placket + buttons
      rect(g, cx - 1, 7, 2.5, H - 7, shade(c, 1.03)); rect(g, cx + 1.5, 7, 0.5, H - 7, shade(c, 0.74)); rect(g, cx - 1.5, 7, 0.5, H - 7, shade(c, 0.88));
      for (let y = 9; y < H - 3; y += 4.5) { rect(g, cx - 0.25, y, 1, 1, shade(c, 1.35)); rect(g, cx - 0.25, y + 1, 1, 0.5, shade(c, 0.66)); }
      // breast pocket on the wearer's left (viewer's right, x < cx) with a shadow under the flap
      rect(g, cx - 11, 9, 6, 6.5, shade(c, 0.97)); rect(g, cx - 11, 9, 6, 0.5, shade(c, 0.74)); rect(g, cx - 11, 10.5, 6, 0.5, shade(c, 0.86)); rect(g, cx - 11, 15.5, 6, 0.5, shade(c, 0.74)); rect(g, cx - 11.5, 9, 0.5, 6.5, shade(c, 0.82)); rect(g, cx - 5, 9, 0.5, 6.5, shade(c, 0.82));
      // tucked in: blousing over the belt line
      rect(g, 0, H - 1, W, 1, shade(c, 0.72)); for (let x = 1; x < W; x += 3.5) crease(g, x, H - 4 - (x * 7 % 3), x + 0.5, H - 0.5, c, 0.6);
      if (o.tie) { // loosened tie, knot under the V, shaded with a light centre strip
        const t = o.tie;
        for (let y = 7; y < H - 3; y += 0.5) { const w = Math.max(0.5, (y < 14 ? 1 : y < H - 6 ? 1.5 : 1.5 - Math.floor((y - H + 6) * 2 / 2.5) * 0.5)); rect(g, cx + w, y, 0.5, 0.5, shade(c, 0.76)); rect(g, cx - w, y, w * 2, 0.5, t); rect(g, cx - w, y, 0.5, 0.5, shade(t, 0.8)); if (y * 2 % 9 < 2) rect(g, cx - w + 0.5, y, w * 2 - 0.5, 0.5, shade(t, 1.16)); } // widens downwards, a stripe across, a point at the end
        rect(g, cx - 1.5, 5, 3, 2, shade(t, 0.95)); rect(g, cx - 1.5, 7, 3, 0.5, shade(t, 0.62)); rect(g, cx - 1, 5, 1, 1.5, shade(t, 1.12)); // knot
      }
    } else if (o.top === 'scrubs') {
      for (let y = 0; y < 7; y += 0.5) { const hw = Math.max(0, Math.round((4 - y * 0.58) * 2) / 2); rect(g, cx - hw - 1, y, 1, 0.5, shade(c, 0.82)); rect(g, cx + hw, y, 1, 0.5, shade(c, 0.82)); rect(g, cx - hw - 1.5, y, 0.5, 0.5, shade(c, 0.66)); rect(g, cx + hw + 1, y, 0.5, 0.5, shade(c, 0.66)); if (hw > 0) rect(g, cx - hw, y, hw * 2, 0.5, shade(o.skin, y < 2 ? 0.72 : 0.88)); }
      rect(g, cx - 12, 9, 6, 5, shade(c, 0.9)); rect(g, cx - 12, 9, 6, 1, shade(c, 0.66)); // chest pocket
      rect(g, 0, H - 2, W, 2, shade(c, 0.74));
    } else if (o.top === 'hoodie') {
      // kangaroo pocket, hood bunched at the back, drawstrings, ribbed hem
      rect(g, cx - 9, 21, 18, 8, shade(c, 0.9)); rect(g, cx - 9, 21, 18, 1, shade(c, 0.64));
      rect(g, cx - 9, 21, 1, 8, shade(c, 0.66)); rect(g, cx + 8, 21, 1, 8, shade(c, 0.66));
      if (o.print !== 'none' && o.print !== 'stripe') frontPrint(g, W, o.print === 'skull' ? 'skull' : 'logo', o.pc, c, o.seedK, o.word);
      for (let x = -3; x <= 3; x++) rect(g, cx + x, 0, 1, 2 - (Math.abs(x) >> 1), shade(c, 0.5));
      const cord = o.ringer ?? shade(c, 1.3);
      rect(g, cx - 2, 2, 1, 7, cord); rect(g, cx + 2, 2, 1, 6, cord);
      wrapDraw(g, W, () => { rect(g, -8, 0, 16, 5, shade(c, 0.78)); rect(g, -8, 5, 16, 1, shade(c, 0.6)); rect(g, -1, 0, 2, 4, shade(c, 0.66)); });
      rect(g, 0, H - 3, W, 3, shade(c, 0.8)); for (let x = 0; x < W; x += 2) rect(g, x, H - 3, 1, 3, shade(c, 0.7));
    } else if (o.top === 'sweater') {
      for (let x = 0; x < W; x += 2) rect(g, x, 2, 1, H - 5, shade(c, 0.92)); // knit ribs
      rect(g, 0, H - 3, W, 3, shade(c, 0.8)); for (let x = 0; x < W; x += 2) rect(g, x, H - 3, 1, 3, shade(c, 0.68));
      collar(g, W, c, 'crew');
      if (o.print === 'stripe') { rect(g, 0, 9, W, 2, o.pc); rect(g, 0, 12, W, 2, o.pc); }
    } else { // tee / tee-long / plain long-sleeve
      if (o.top !== 'plain') { frontPrint(g, W, o.print, o.pc, c, o.seedK, o.word); backPrint(g, W, o.print, o.ringer ?? o.pc, o.seedK); }
      if (o.ringer) { rect(g, 0, 0, W, 1, o.ringer); rect(g, cx - 4, 0, 8, 2, o.ringer); rect(g, cx - 3, 0, 6, 1, shade(o.ringer, 0.6)); }
      else collar(g, W, c, 'crew');
      if (o.under) rect(g, cx - 2, 0, 4, 1, o.under); // undershirt peeks at the neck
      rect(g, 0, H - 1, W, 1, shade(c, 0.72)); // hem
    }
    grime(g, W, H, rng, 6, c);
  }));
}

// ---------------------------------------------------------------- open jacket (64 x 32, transparent front)
function jacketTexture(color, style) {
  return cached(`jacket|${color}|${style}`, () => cloth(64, 32, (g, W, H) => {
    const rng = makeRng(2000 + (color & 0xffff));
    const c = color, cx = W / 2;
    wrapBands(g, W, H, c);
    for (const sx of [W / 4, W * 3 / 4]) rect(g, sx, 0, 1, H, shade(c, 0.64));
    fold(g, W / 4 + 3, 16, 4, 1, c, W); fold(g, W * 3 / 4 - 3, 16, 4, -1, c, W);
    // the front opening is cut in the geometry; pockets (work / denim), zip (leather), flaps and buttons (coat, blazer)
    rect(g, cx - 5, 0, 1, H, shade(c, 0.6)); rect(g, cx + 4, 0, 1, H, shade(c, 0.6));
    if (style === 'blazer' || style === 'plain') {
      rect(g, cx - 14, 20, 6, 2, shade(c, 0.9)); rect(g, cx + 8, 20, 6, 2, shade(c, 0.9));
      rect(g, cx - 14, 22, 6, 1, shade(c, 0.58)); rect(g, cx + 8, 22, 6, 1, shade(c, 0.58)); // hip pocket flaps
      rect(g, cx - 13, 9, 4, 1, shade(c, 0.6));                                            // breast pocket
      for (const y of [17, 22]) rect(g, cx + 6, y, 1, 1, shade(c, 1.4));                    // buttons
    }
    if (style === 'denim' || style === 'work') {
      for (const px of [cx - 14, cx + 8]) { rect(g, px, 7, 6, 5, shade(c, 0.9)); rect(g, px, 7, 6, 1, shade(c, 0.66)); rect(g, px, 12, 6, 1, shade(c, 0.7)); }
      rect(g, 0, H - 3, W, 3, shade(c, 0.8));
    }
    if (style === 'hivis') { // reflective bands: pale strip between two darker edges, on the chest, the belly and over the shoulders
      const pale = 0xb9b7a0, ed = shade(c, 0.6);
      for (const y of [13, 22]) { rect(g, 0, y - 1, W, 5, ed); rect(g, 0, y, W, 3, pale); rect(g, 0, y + 1, W, 1, shade(pale, 0.86)); }
      for (const x of [cx - 14, cx + 11, 6, W - 9]) { rect(g, x - 1, 0, 5, 13, ed); rect(g, x, 0, 3, 13, pale); }
    }
    if (style === 'knit') { // cardigan: ribs, buttons, two patch pockets
      for (let x = 0; x < W; x += 2) rect(g, x, 0, 1, H - 3, shade(c, 0.9));
      rect(g, 0, H - 3, W, 3, shade(c, 0.74)); for (let y = 12; y < H; y += 5) rect(g, cx + 6, y, 2, 2, 0x6a5a3e);
      for (const x of [cx - 15, cx + 8]) { rect(g, x, 20, 7, 7, shade(c, 0.95)); rect(g, x, 20, 7, 2, shade(c, 0.74)); }
    }
    if (style === 'leather') {
      for (let y = 1; y < H; y += 2) rect(g, cx - 7, y, 1, 1, shade(c, 1.35)); // zip teeth
      rect(g, 0, H - 2, W, 2, shade(c, 0.7));
      for (let i = 0; i < 8; i++) rect(g, rng() * W, rng() * H, 2, 1, shade(c, 1.15)); // creased shine
    }
    if (style === 'plain' || style === 'blazer') wrapDraw(g, W, () => rect(g, 0, 20, 1, H - 20, shade(c, 0.5))); // back vent
    if (style !== 'leather') wrapDraw(g, W, () => { rect(g, -12, 6, 24, 1, shade(c, 0.8)); });                  // yoke seam
    grime(g, W, H, rng, 6, c);
    // lapel / collar cloth (u 0.46..0.54): a step lighter, stitched edge
    rect(g, cx - 3, 0, 6, H, shade(c, style === 'leather' ? 1.12 : 1.07)); rect(g, cx + 2, 0, 1, H, shade(c, 0.72)); rect(g, cx - 3, 0, 1, H, shade(c, 0.9));
  }));
}

// ---------------------------------------------------------------- arm segments (16 x 16)
function sleeveTexture(kind, o) {
  const key = `arm|${kind}|${o.color}|${o.under}|${o.ringer}|${o.skin}|${o.cuff}|${o.knit}|${o.band}|${o.watch}`;
  return cached(key, () => cloth(16, 16, (g, W, H) => {
    const c = o.color;
    if (kind === 'tee-upper') { // short tee sleeve over undershirt or skin
      const lower = o.under ?? o.skin;
      wrapBands(g, W, H, lower);
      wrapBands(g, W, 8, c);
      rect(g, 0, 8, W, 1, shade(lower, 0.62)); // shadow the sleeve casts on the arm
      if (o.ringer) { rect(g, 0, 5, W, 1, o.ringer); rect(g, 0, 7, W, 1, o.ringer); }
      else rect(g, 0, 7, W, 1, shade(c, 0.76));
      fold(g, 3, 2, 3, 1, c, W);
      if (o.under) fold(g, 5, 12, 3, 1, lower, W); // elbow crease of the undershirt
    } else if (kind === 'bare') { // bare forearm: the sleeve's shadow or the folded cuff on top, tendons at the wrist, a watch
      wrapBands(g, W, H, o.skin);
      rect(g, 6, 11, 1, 4, shade(o.skin, 0.84)); rect(g, 9, 10, 1, 5, shade(o.skin, 0.86));
      if (c != null) { // rolled cuff: geometry steps at v 0.75 / 0.84
        rect(g, 0, 0, W, 5, shade(c, 1.04)); rect(g, 0, 3, W, 1, shade(c, 0.74)); rect(g, 0, 4, W, 1, shade(c, 0.92)); rect(g, 0, 5, W, 1, shade(o.skin, 0.6));
        for (let x = 1; x < W; x += 5) rect(g, x, 0, 2, 1, shade(c, 1.16));
      } else rect(g, 0, 0, W, 1, shade(o.skin, 0.88));
      if (o.watch) { rect(g, 0, 12, W, 2, 0x2a2420); rect(g, 11, 11, 3, 3, 0x9a917a); rect(g, 12, 12, 1, 1, 0x2a2a24); }
    } else { // full long sleeve
      wrapBands(g, W, H, c);
      if (o.knit) for (let x = 0; x < W; x += 2) rect(g, x, 0, 1, H, shade(c, 0.9));
      for (const [x, y, w] of [[2, 1, 7], [6, 2.5, 7], [1, 4, 5]]) crease(g, x, y, x + w, y + 0.6, c, 0.55); crease(g, 5, 7, 7, 12, c, 0.4); crease(g, 11, 6, 9.5, 11, c, 0.35); // elbow bunching at the top of the forearm / bottom of the upper arm
      if (o.cuff === 'rib') { rect(g, 0, H - 3, W, 3, shade(c, 0.82)); for (let x = 0; x < W; x += 2) rect(g, x, H - 3, 1, 3, shade(c, 0.7)); }
      else if (o.cuff) { rect(g, 0, H - 3, W, 3, shade(c, 1.06)); rect(g, 0, H - 3, W, 1, shade(c, 0.7)); }
    }
  }));
}

// ---------------------------------------------------------------- legs (32 x 64, one leg)
function legTexture(style, color, chain) {
  return cached(`leg|${style}|${color}|${chain}`, () => cloth(32, 64, (g, W, H) => {
    const rng = makeRng(4000 + (color & 0xffff));
    const c = color, denim = style === 'jeans' || style === 'baggy', fx = W / 2;
    wrapBands(g, W, H, c);
    for (const sx of [8, 24]) rect(g, sx, 0, 1, H, shade(c, 0.66)); // side seams (both sides: one texture for L/R)
    if (denim) {
      for (const sx of [9, 25]) for (let y = 1; y < H; y += 1.5) rect(g, sx, y, 0.5, 1, shade(c, 1.32)); // stitching
      rect(g, fx - 4, 10, 7, 10, shade(c, 1.1)); rect(g, fx - 3, 31, 5, 4, shade(c, 1.12)); // thigh + knee fades
      for (let i = 0; i < 6; i++) rect(g, 10 + (i * 1.2 | 0), 1 + (i * i / 6 | 0), 1, 1, shade(c, 0.56)); // front pocket mouth
      wrapDraw(g, W, () => { rect(g, -3, 3, 6, 6, shade(c, 0.86)); rect(g, -3, 3, 6, 1, shade(c, 0.62)); }); // back pocket
      if (chain) for (let i = 0; i < 8; i++) rect(g, 6 + i, 2 + Math.round(Math.sin(i / 7 * Math.PI) * 6), 1, 1, 0x9a9a8e);
    } else if (style === 'slacks') {
      // pressed crease down the front, pleat at the waist, a soft break over the shoe
      rect(g, fx, 0, 1, H, shade(c, 1.22)); rect(g, fx + 1, 0, 1, H, shade(c, 0.78));
      rect(g, fx - 3, 0, 1, 6, shade(c, 0.7)); rect(g, fx - 2, 0, 1, 5, shade(c, 1.1)); // pleat
      for (let i = 0; i < 5; i++) rect(g, 10 + i, 1 + i, 1, 1, shade(c, 0.6)); // slash pocket
    } else { // scrubs
      rect(g, 5, 22, 5, 6, shade(c, 0.88)); rect(g, 5, 22, 5, 1, shade(c, 0.66)); // cargo pocket
    }
    if (style === 'scrubs') { rect(g, fx, 2, 1, 12, shade(c, 0.86)); fold(g, fx - 6, 44, 5, 1, c, W); }
    // hand-drawn folds behind the knee and at the hip, then knee creases + the break / bunching at the hem
    wrapDraw(g, W, () => { for (const y of [29, 32, 35]) crease(g, -4, y, 4, y + 0.6, c, 0.8); });
    for (const [x0, y0, x1, y1, k] of [[-7, 3, -1, 6.5, 0.7], [7, 4, 1.5, 7, 0.6], [-7, 7, -3, 10, 0.45], [-6, 30, 0, 31.5, 0.6], [6, 32, 1, 33.5, 0.6], [-5, 34, 1, 35, 0.45], [-5, 16, -4, 26, 0.35], [5, 40, 4, 54, 0.35], [-3, 44, -4, 57, 0.3]]) crease(g, fx + x0, y0, fx + x1, y1, c, k);
    veil(g, 0, 0, W, 3, 0.1);
    const bunch = style === 'baggy' ? 3 : 1;
    for (let i = 0; i < bunch; i++) { for (let x = 0; x < W; x += 2) rect(g, x, H - 4 - i * 3 + ((x >> 2) % 2) * 0.5, 2, 0.5, shade(c, 0.78)); }
    rect(g, 0, H - 1, W, 1, shade(c, 0.6));
    grime(g, W, 12, rng, 3, c);
    for (let i = 0; i < 4; i++) rect(g, rng() * W, H - 6 + (rng() * 4 | 0), 1, 1, shade(c, 0.78)); // dirt at the hem
  }));
}

// ---------------------------------------------------------------- pelvis (48 x 8)
function hipsTexture(style, color, belt, chain) {
  return cached(`hips|${style}|${color}|${belt}|${chain}`, () => cloth(48, 8, (g, W, H) => {
    const c = color, cx = W / 2, denim = style === 'jeans' || style === 'baggy';
    wrapBands(g, W, H, c);
    if (style === 'scrubs') {
      rect(g, 0, 0, W, 2, shade(c, 0.84)); rect(g, cx - 1, 2, 1, 4, PAL.bone); rect(g, cx + 1, 2, 1, 3, PAL.bone);
      return;
    }
    rect(g, 0, 0, W, 2, belt); rect(g, 0, 0, W, 1, shade(belt, 1.2));                  // belt
    rect(g, cx - 1, 0, 3, 2, muted(0x9a8a60, { sat: 0.3 })); rect(g, cx, 0, 1, 1, belt);  // buckle
    for (const x of [cx - 8, cx + 7, 2, W / 4, W * 3 / 4]) rect(g, x, 0, 1, 2.5, shade(c, 0.86)); // belt loops
    rect(g, cx + 0.5, 2, 0.5, H - 2, shade(c, 0.76));                                           // fly
    if (style === 'slacks') { rect(g, cx - 4, 2, 0.5, H - 2, shade(c, 0.84)); rect(g, cx + 4, 2, 0.5, H - 2, shade(c, 0.84)); } // pleats
    for (let i = 0; i < 4; i++) { rect(g, cx - 6 - i, 2 + (i >> 1), 1, 1, shade(c, 0.6)); rect(g, cx + 6 + i, 2 + (i >> 1), 1, 1, shade(c, 0.6)); } // pocket curves
    wrapDraw(g, W, () => { rect(g, -7, 5, 5, 1, shade(c, 0.66)); rect(g, 2, 5, 5, 1, shade(c, 0.66)); }); // back pocket tops
    if (denim) for (let y = 2.5; y < H; y += 1) rect(g, cx + 2.5, y, 0.5, 0.5, shade(c, 1.3));
    if (chain) for (let i = 0; i < 12; i++) rect(g, Math.round(cx - 8 - i), 2 + Math.round(Math.sin(i / 11 * Math.PI) * 4), 1, 1, 0x9a9a8e);
  }));
}

// ---------------------------------------------------------------- skirt (48 x 24)
function skirtTexture(color) {
  return cached(`skirt|${color}`, () => cloth(48, 24, (g, W, H) => {
    const c = color;
    wrapBands(g, W, H, c);
    for (let x = 0; x < W; x += 4) { rect(g, x, 3, 1, H - 3, shade(c, 0.68)); rect(g, x + 1, 3, 1, H - 3, shade(c, 1.08)); } // pleats
    rect(g, 0, 0, W, 3, shade(c, 0.82)); rect(g, 0, 3, W, 1, shade(c, 0.6));
    rect(g, 0, H - 1, W, 1, shade(c, 0.66));
  }));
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
    for (let i = 0; i < 3; i++) fold(g, 3 + i * 4, H - 6 + i, 3, 1, sock, W);
  }));
}

// ---------------------------------------------------------------- opts -> materials
function inferPants(o) {
  if (o.pantsStyle) return o.pantsStyle;
  if (o.denim) return 'jeans';
  const [r, g, b] = hexRgb(o.pants ?? 0x2f3340);
  return (b > r + 18 && b >= g) ? 'jeans' : 'slacks';
}
const M_OPTS = { sat: 0.24 };

export function makeClothing(opts = {}) {
  const seedK = Math.abs(opts.seed ?? 1) % 997;
  const skinC = opts.skin ?? PAL.skin; // kept exactly: the face is painted from the same colour (no seam)
  const topKind = opts.top ?? 'plain';  // legacy callers (only a shirt colour) keep full sleeves
  const shirtC = muted(opts.shirt ?? 0x6b6b70, M_OPTS);
  const print = opts.print ?? 'none';
  const pc = muted(opts.printColor ?? (lum(shirtC) > 0.45 ? PAL.ink : PAL.bone), { sat: 0.4 });
  const ringer = opts.ringer != null ? muted(opts.ringer, { sat: 0.4 }) : null;
  const under = topKind === 'tee-long' ? muted(opts.undershirt ?? PAL.olive, M_OPTS) : null;
  const tie = opts.tie ? muted(opts.tie === true ? PAL.olive : opts.tie, M_OPTS) : null;
  const rolled = !!opts.rolledSleeves || opts.sleeves === 'rolled' || opts.rolled === true;

  const skin = mat({ color: skinC });
  const skinV = mat({ color: skinC, vertexColors: true }); // head, neck, nose, hands: shading baked in vertex colours
  let foreArmKind = 'sleeve';
  const bare = (cuffC) => { foreArmKind = cuffC != null ? 'rolled' : 'bare'; return mat({ map: sleeveTexture('bare', { color: cuffC, skin: skinC, watch: !!opts.watch }) }); };
  const shirt = mat({ map: topTexture({ top: topKind, color: shirtC, print, pc, ringer, under, word: opts.printText, tie, skin: skinC, seedK }) });

  let upperArm, foreArm;
  if (topKind === 'tee' || topKind === 'tee-long') {
    upperArm = mat({ map: sleeveTexture('tee-upper', { color: shirtC, under, ringer, skin: skinC }) });
    foreArm = under ? mat({ map: sleeveTexture('long', { color: under, cuff: 'rib' }) }) : bare(null);
  } else if (topKind === 'scrubs') {
    const und = opts.undershirt != null ? muted(opts.undershirt, M_OPTS) : null;
    upperArm = mat({ map: sleeveTexture('tee-upper', { color: shirtC, under: und, ringer: null, skin: skinC }) });
    foreArm = und ? mat({ map: sleeveTexture('long', { color: und, cuff: 'rib' }) }) : bare(null);
  } else if (rolled) { // sleeves rolled up to the elbow: bare forearms
    upperArm = mat({ map: sleeveTexture('long', { color: shirtC }) });
    foreArm = bare(shirtC);
  } else {
    const knit = topKind === 'sweater';
    const cuff = topKind === 'dress-shirt' ? 'shirt' : 'rib';
    upperArm = mat({ map: sleeveTexture('long', { color: shirtC, knit }) });
    foreArm = mat({ map: sleeveTexture('long', { color: shirtC, knit, cuff }) });
  }

  let jacket = null, jacketKind = null;
  if (opts.jacket) {
    if (!opts.vest) foreArmKind = 'sleeve';
    const js = opts.jacketStyle ?? 'plain';
    const jc = muted(opts.jacket, M_OPTS);
    jacket = mat({ map: jacketTexture(jc, js) });
    jacketKind = js === 'denim' || js === 'work' || js === 'hivis' || js === 'knit' ? 'collar' : 'lapel';
    if (!opts.vest) { // a vest leaves the shirt sleeves showing
      upperArm = mat({ map: sleeveTexture('long', { color: jc, knit: js === 'knit' }) });
      foreArm = mat({ map: sleeveTexture('long', { color: jc, knit: js === 'knit', cuff: js === 'denim' || js === 'work' ? 'shirt' : 'rib' }) });
    }
  }

  const pantsStyle = inferPants(opts);
  const pantsC = muted(opts.pants ?? (pantsStyle === 'jeans' || pantsStyle === 'baggy' ? 0x4f5d6e : PAL.charcoal), M_OPTS);
  const chain = !!opts.chain;
  const pants = mat({ map: legTexture(pantsStyle, pantsC, chain) });
  const belt = muted(opts.belt ?? 0x2a2018, M_OPTS);
  const hipsPants = mat({ map: hipsTexture(pantsStyle, pantsC, belt, chain) });

  const skirt = opts.skirt ? mat({ map: skirtTexture(muted(opts.skirt, M_OPTS)) }) : null;
  const sock = opts.socks != null ? muted(opts.socks, M_OPTS) : null;
  const shoeStyle = skirt && !opts.boots ? 'strap' : opts.shoeStyle ?? (pantsStyle === 'slacks' ? 'dress' : 'sneaker');
  const shoes = mat({ map: shoeTexture(shoeStyle, muted(opts.shoes ?? (shoeStyle === 'dress' ? PAL.shoeBrown : 0x2a2620), { sat: 0.35 }), sock ?? skinC) });
  const shin = skirt ? mat({ map: stockingTexture(skinC, sock, opts.sockHigh !== false) }) : null;

  return {
    skin, skinV, hands: opts.gloves ? mat({ color: muted(opts.gloves, { sat: 0.35 }), vertexColors: true }) : skinV,
    shirt, upperArm, foreArm, foreArmKind, pants, shin, hipsPants, shoes, shoeStyle,
    hair: mat({ color: muted(opts.hair ?? 0x3d2c20, { sat: 0.55, lo: 0.1, hi: 0.7 }) }),
    jacket, jacketKind, skirt,
  };
}

/** For debugging: returns the canvases of the textures behind a clothing set. */
export function debugCanvases(M) {
  const out = {};
  for (const [k, m] of Object.entries(M)) if (m && m.map && m.map.userData && m.map.userData.canvas) out[k] = m.map.userData.canvas;
  return out;
}
