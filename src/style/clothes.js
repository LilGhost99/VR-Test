// PS2-era ("Bully"-style) procedural clothing. All textures are painted on small canvases
// and follow the WRAP UV convention in CONTRACT.md:
//   u = 0.5 front (+Z), u = 0 / 1 back centre, u = 0.25 the part's +X side, u = 0.75 its -X side.
//   v = 1 (canvas top) collar / waist / shoulder; v = 0 (canvas bottom) hem / cuff.
// Canvas sizes are chosen so texels are roughly square on the body:
//   torso 128x64, arm segments 32x32, leg 64x128, pelvis 96x16, skirt 96x48, shoes 32x16.
import { mat, canvasTex, makeRng } from '../psx.js';

// ---------------------------------------------------------------- helpers
const texCache = new Map();
function cached(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}
const hexRgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = (c, a = 1) => { const [r, g, b] = hexRgb(c); return `rgba(${r},${g},${b},${a})`; };
function shade(c, k) { // k < 1 darker, > 1 lighter
  const [r, g, b] = hexRgb(c);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k)));
  return (f(r) << 16) | (f(g) << 8) | f(b);
}
const lum = (c) => { const [r, g, b] = hexRgb(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };

/** Base colour + fine noise. */
function base(g, w, h, color, rng, amt = 14) {
  const [r, gg, b] = hexRgb(color);
  const img = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const n = (rng() - 0.5) * amt;
    img.data[i * 4] = r + n; img.data[i * 4 + 1] = gg + n; img.data[i * 4 + 2] = b + n; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
/** Baked wrap shading: front brightest, back and sides darker. */
function wrapShade(g, w, h, strength = 0.22) {
  for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w;
    const k = (1 + Math.cos((u - 0.5) * Math.PI * 2)) / 2; // 1 front, 0 back
    const side = Math.abs(Math.sin((u - 0.5) * Math.PI * 2)); // 1 at the sides
    const a = strength * (1 - k) * 0.6 + strength * side * 0.5;
    g.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; g.fillRect(x, 0, 1, h);
  }
}
/** Soft vertical fold streaks + diagonal wrinkles. */
function folds(g, w, h, rng, n = 8, alpha = 0.16) {
  for (let i = 0; i < n; i++) {
    const x = rng() * w, y = rng() * h, len = 4 + rng() * h * 0.4, dx = (rng() - 0.5) * 0.6;
    for (let t = 0; t < len; t++) {
      g.fillStyle = `rgba(0,0,0,${alpha})`; g.fillRect(((x + dx * t) % w + w) % w | 0, (y + t) % h | 0, 1, 1);
      g.fillStyle = `rgba(255,255,255,${alpha * 0.5})`; g.fillRect(((x + dx * t + 1) % w + w) % w | 0, (y + t) % h | 0, 1, 1);
    }
  }
}
function grime(g, w, h, rng, n = 10, alpha = 0.18) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(30,20,10,${(alpha * (0.4 + rng())).toFixed(3)})`;
    g.fillRect(rng() * w | 0, rng() * h | 0, 1 + (rng() * 3 | 0), 1 + (rng() * 2 | 0));
  }
}
/** Draw fn at x offsets 0, -w, +w so graphics wrap across the back seam. */
function wrapDraw(g, w, fn) { for (const o of [0, -w, w]) { g.save(); g.translate(o, 0); fn(); g.restore(); } }
function hline(g, y, w, color) { g.fillStyle = color; g.fillRect(0, y, w, 1); }
function vline(g, x, y0, y1, color) { g.fillStyle = color; g.fillRect(x, y0, 1, y1 - y0); }
function stitch(g, x, y0, y1, color) { g.fillStyle = color; for (let y = y0; y < y1; y += 2) g.fillRect(x, y, 1, 1); }

// ---------------------------------------------------------------- tiny pixel font (3x5)
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010',
  9: '010101011001110', ' ': '000000000000000', '-': '000000111000000', '!': '010010010000010', '.': '000000000000010',
  '&': '010101010101011',
};
function textWidth(s, sc = 1) { return (s.length * 4 - 1) * sc; }
/** Pixel text centred at cx, top at y. */
// NOTE: with the contract's UV convention (u grows toward the wearer's -X side) u runs right-to-left
// when you look at the front or back of a person, so text is painted MIRRORED to read correctly in 3D.
function pixText(g, s, cx, y, color, sc = 1) {
  s = s.toUpperCase();
  const tw = textWidth(s, sc);
  const x0 = Math.round(cx - tw / 2);
  let x = 0;
  g.fillStyle = color;
  for (const ch of s) {
    const bits = FONT[ch] || FONT[' '];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') {
      const lx = x + (i % 3) * sc;
      g.fillRect(x0 + tw - lx - sc, y + Math.floor(i / 3) * sc, sc, sc);
    }
    x += 4 * sc;
  }
}

// ---------------------------------------------------------------- prints (front & back)
const PRINT_WORDS = ['NIGHT DOG', 'NIGHT SHIFT', 'DEAD END', 'KRANK', 'LOW TIDE', 'SUBWAY 9', 'GRAVEYARD', 'NO SIGNAL', 'RUST CITY', 'MOTEL 13', 'BAD OMEN', 'GOOD BOY'];
function pickWord(seed, word) { return word || PRINT_WORDS[Math.abs(seed) % PRINT_WORDS.length]; }

function skullIcon(g, cx, cy, color, dark, sc = 1) {
  const S = [
    '0011111100',
    '0111111110',
    '1111111111',
    '1100110011',
    '1100110011',
    '1111001111',
    '0111111110',
    '0010101010',
    '0011111100',
  ];
  S.forEach((row, y) => [...row].forEach((b, x) => {
    if (b === '1') { g.fillStyle = color; g.fillRect(cx - 5 * sc + x * sc, cy - 4 * sc + y * sc, sc, sc); }
  }));
  g.fillStyle = dark;
}
function frontPrint(g, W, H, print, pc, bodyColor, seed, word) {
  const cx = W / 2; // front centre
  const dark = css(shade(bodyColor, 0.5));
  if (print === 'logo') {
    const w = pickWord(seed, word);
    pixText(g, w, cx, 16, css(pc));
    // little underline swoosh
    g.fillStyle = css(pc, 0.8); g.fillRect(cx - textWidth(w) / 2, 23, textWidth(w), 1);
  } else if (print === 'text') {
    const w = pickWord(seed + 3, word);
    const parts = w.split(' ');
    pixText(g, parts[0], cx, 14, css(pc), 2);
    if (parts[1]) pixText(g, parts[1], cx, 26, css(pc));
  } else if (print === 'skull') {
    skullIcon(g, cx, 22, css(pc), dark, 1);
    pixText(g, pickWord(seed + 7, null).split(' ')[0], cx, 33, css(pc));
  } else if (print === 'stripe') {
    g.fillStyle = css(pc); g.fillRect(0, 18, W, 4);
    g.fillStyle = css(shade(pc, 0.6)); g.fillRect(0, 24, W, 2);
  } else if (print === 'target') {
    for (let r = 9; r > 0; r -= 3) { g.fillStyle = r % 2 ? css(pc) : css(bodyColor); g.beginPath(); g.arc(cx, 24, r, 0, 7); g.fill(); }
  }
}
function backPrint(g, W, H, print, pc, seed) {
  if (print === 'none' || print === 'stripe') return;
  // square graphic in the middle of the back (u = 0), like the reference tee
  wrapDraw(g, W, () => {
    g.fillStyle = css(shade(pc, 0.55)); g.fillRect(-9, 12, 18, 18);
    g.fillStyle = css(pc); g.fillRect(-8, 13, 16, 16);
    g.fillStyle = css(shade(pc, 0.4));
    // abstract splat / dog head
    const rng = makeRng(seed * 7 + 1);
    for (let i = 0; i < 26; i++) g.fillRect(-6 + (rng() * 12 | 0), 15 + (rng() * 12 | 0), 1 + (rng() * 2 | 0), 1);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(-8, 13, 16, 1);
  });
}

// ---------------------------------------------------------------- torso tops (128 x 64)
function collarCrew(g, W, color) {
  const cx = W / 2;
  g.fillStyle = color;
  // front scoop
  for (let x = -9; x <= 9; x++) { const d = Math.round(Math.sqrt(Math.max(0, 81 - x * x)) / 3); g.fillRect(cx + x, 0, 1, 1 + d); }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = -7; x <= 7; x++) { const d = Math.round(Math.sqrt(Math.max(0, 49 - x * x)) / 3); g.fillRect(cx + x, 0, 1, d); }
  hline(g, 0, W, color); // band all around
}
function hem(g, W, H, rows = 2) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, H - rows, W, rows); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, H - rows - 1, W, 1); }
function sideSeams(g, W, H, a = 0.25) { vline(g, W / 4 | 0, 0, H, `rgba(0,0,0,${a})`); vline(g, (W * 3 / 4) | 0, 0, H, `rgba(0,0,0,${a})`); }

function topTexture(o) {
  const key = `top|${o.top}|${o.color}|${o.print}|${o.pc}|${o.ringer}|${o.word}|${o.seedK}`;
  return cached(key, () => canvasTex(128, 64, (g, W, H) => {
    const rng = makeRng(1000 + o.seedK);
    const c = o.color;
    if (o.top === 'sweater') {
      base(g, W, H, c, rng, 10);
      for (let x = 0; x < W; x += 2) vline(g, x, 0, H, 'rgba(0,0,0,0.1)'); // knit ribs
      for (let y = 0; y < H; y += 3) hline(g, y, W, 'rgba(255,255,255,0.04)');
      g.fillStyle = css(shade(c, 0.8)); g.fillRect(0, H - 5, W, 5);
      for (let x = 0; x < W; x += 2) vline(g, x, H - 5, H, 'rgba(0,0,0,0.2)');
      collarCrew(g, W, css(shade(c, 0.75)));
      if (o.print === 'stripe') { g.fillStyle = css(o.pc); g.fillRect(0, 16, W, 3); g.fillRect(0, 22, W, 3); }
    } else if (o.top === 'dress-shirt') {
      base(g, W, H, c, rng, 8);
      folds(g, W, H, rng, 10, 0.08);
      const cx = W / 2;
      vline(g, cx, 0, H, 'rgba(0,0,0,0.25)'); vline(g, cx + 2, 0, H, 'rgba(0,0,0,0.12)');
      for (let y = 5; y < H - 2; y += 8) { g.fillStyle = '#efece4'; g.fillRect(cx + 1, y, 1, 1); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(cx + 1, y + 1, 1, 1); }
      // collar points
      g.fillStyle = css(shade(c, 1.1)); g.fillRect(cx - 7, 0, 6, 2); g.fillRect(cx + 2, 0, 6, 2);
      g.fillStyle = css(shade(c, 1.1)); g.fillRect(cx - 4, 2, 3, 2); g.fillRect(cx + 2, 2, 3, 2);
      hline(g, 0, W, css(shade(c, 0.8)));
      // breast pocket on the wearer's left (-X side of front)
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.strokeRect(cx + 7.5, 12.5, 8, 8);
      // tucked in: belt-line shading at waist
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, H - 3, W, 3);
    } else if (o.top === 'scrubs') {
      base(g, W, H, c, rng, 8);
      folds(g, W, H, rng, 8, 0.1);
      const cx = W / 2;
      g.fillStyle = css(shade(c, 0.7));
      for (let y = 0; y < 12; y++) { g.fillRect(cx - 7 + (y * 0.6 | 0), y, 1, 1); g.fillRect(cx + 7 - (y * 0.6 | 0), y, 1, 1); }
      g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < 11; y++) g.fillRect(cx - 6 + (y * 0.6 | 0), y, 13 - (y * 1.2 | 0), 1);
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeRect(cx + 9.5, 16.5, 8, 9); // chest pocket
      g.fillStyle = css(shade(c, 0.8)); g.fillRect(cx - 18, 44, 12, 1); g.fillRect(cx + 7, 44, 12, 1); // hip pockets
      hem(g, W, H);
    } else if (o.top === 'hoodie') {
      base(g, W, H, c, rng, 12);
      wrapShade(g, W, H, 0.18);
      folds(g, W, H, rng, 12, 0.14);
      const cx = W / 2;
      // kangaroo pocket
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(cx - 16, 40, 32, 16);
      g.fillStyle = css(shade(c, 1.06)); g.fillRect(cx - 15, 41, 30, 14);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(cx - 15, 41, 30, 1); vline(g, cx - 15, 41, 55, 'rgba(0,0,0,0.3)'); vline(g, cx + 14, 41, 55, 'rgba(0,0,0,0.3)');
      if (o.print !== 'none' && o.print !== 'stripe') frontPrint(g, W, H, o.print === 'skull' ? 'skull' : 'logo', o.pc, c, o.seedK, o.word);
      // neck opening + drawstrings
      g.fillStyle = css(shade(c, 0.55)); for (let x = -6; x <= 6; x++) g.fillRect(cx + x, 0, 1, 3 - Math.abs(x) / 3 | 0);
      g.fillStyle = o.ringer ? css(o.ringer) : '#d8d4c8'; g.fillRect(cx - 3, 2, 1, 13); g.fillRect(cx + 3, 2, 1, 11);
      g.fillRect(cx - 3, 15, 1, 1);
      // hood bunched on the back
      wrapDraw(g, W, () => { g.fillStyle = css(shade(c, 0.75)); g.fillRect(-14, 0, 28, 10); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-14, 10, 28, 1); g.fillRect(-1, 0, 2, 9); });
      // ribbed hem
      g.fillStyle = css(shade(c, 0.82)); g.fillRect(0, H - 5, W, 5);
      for (let x = 0; x < W; x += 2) vline(g, x, H - 5, H, 'rgba(0,0,0,0.18)');
    } else { // tee / tee-long / plain long-sleeve
      base(g, W, H, c, rng, 12);
      wrapShade(g, W, H, 0.18);
      folds(g, W, H, rng, 14, 0.13);
      // wrinkles pulling toward the waist
      for (let i = 0; i < 6; i++) { const x = W / 2 + (rng() - 0.5) * 40 | 0; g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, H - 14 + (rng() * 6 | 0), 6, 1); }
      sideSeams(g, W, H, 0.18);
      if (o.top !== 'plain') {
        frontPrint(g, W, H, o.print, o.pc, c, o.seedK, o.word);
        backPrint(g, W, H, o.print, o.ringer || o.pc, o.seedK);
      }
      collarCrew(g, W, o.ringer ? css(o.ringer) : css(shade(c, 0.78)));
      if (o.top === 'tee-long' && o.under) { // undershirt peeks out at the collar
        g.fillStyle = css(o.under); for (let x = -5; x <= 5; x++) g.fillRect(W / 2 + x, 0, 1, 1);
      }
      hem(g, W, H);
    }
    grime(g, W, H, rng, 14, 0.15);
  }));
}

// ---------------------------------------------------------------- open jacket (128 x 64, transparent front)
function jacketTexture(color, style, seedK) {
  return cached(`jacket|${color}|${style}`, () => canvasTex(128, 64, (g, W, H) => {
    const rng = makeRng(2000 + seedK);
    base(g, W, H, color, rng, style === 'denim' ? 22 : 12);
    if (style === 'denim') { for (let i = 0; i < W + H; i += 2) { g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < H; y++) g.fillRect((i - y + W) % W, y, 1, 1); } }
    if (style === 'leather') { for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(rng() * W | 0, rng() * H | 0, 1 + (rng() * 4 | 0), 1); } }
    wrapShade(g, W, H, 0.2);
    folds(g, W, H, rng, 14, 0.15);
    const cx = W / 2;
    // front edges + lapels
    const edge = css(shade(color, 0.6));
    g.fillStyle = edge; g.fillRect(cx - 9, 0, 1, H); g.fillRect(cx + 8, 0, 1, H);
    if (style === 'blazer' || style === 'plain') {
      g.fillStyle = css(shade(color, 0.8));
      for (let y = 0; y < 18; y++) { const wl = Math.max(0, 7 - (y / 2.6 | 0)); g.fillRect(cx - 9 - wl, y, wl, 1); g.fillRect(cx + 9, y, wl, 1); }
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < 18; y++) { const wl = Math.max(0, 7 - (y / 2.6 | 0)); g.fillRect(cx - 9 - wl, y, 1, 1); g.fillRect(cx + 8 + wl, y, 1, 1); }
      g.fillStyle = '#1a1a1a'; g.fillRect(cx - 12, 34, 1, 1); g.fillRect(cx - 12, 44, 1, 1);
    }
    if (style === 'denim' || style === 'work') {
      // chest pockets with flaps + stitching
      for (const px of [cx - 22, cx + 12]) {
        g.fillStyle = css(shade(color, 0.85)); g.fillRect(px, 12, 10, 4);
        stitch(g, px, 12, 22, 'rgba(255,190,90,0.5)'); stitch(g, px + 9, 12, 22, 'rgba(255,190,90,0.5)');
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px, 22, 10, 1);
      }
      g.fillStyle = css(shade(color, 0.8)); g.fillRect(0, H - 5, W, 5); // waistband
      stitch(g, cx - 10, 0, H, 'rgba(255,190,90,0.45)'); stitch(g, cx + 9, 0, H, 'rgba(255,190,90,0.45)');
    }
    if (style === 'leather') {
      g.fillStyle = '#8a8a86'; for (let y = 2; y < H; y += 3) g.fillRect(cx - 10, y, 1, 1); // zip teeth
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(cx - 24, 38, 10, 1); g.fillRect(cx + 14, 38, 10, 1);
      g.fillStyle = css(shade(color, 0.7)); g.fillRect(0, H - 4, W, 4);
    }
    // collar around the back of the neck
    wrapDraw(g, W, () => { g.fillStyle = css(shade(color, style === 'denim' ? 0.75 : 0.85)); g.fillRect(-20, 0, 40, 4); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-20, 4, 40, 1); });
    grime(g, W, H, rng, 16, 0.2);
    // the open front: transparent strip so the shirt shows through
    g.clearRect(cx - 8, 0, 16, H);
    g.clearRect(cx - 10, 0, 20, 6); // neck opening a bit wider
  }));
}

// ---------------------------------------------------------------- arm segments (32 x 32)
function sleeveTexture(kind, o) {
  const key = `arm|${kind}|${o.color}|${o.under}|${o.ringer}|${o.skin}|${o.cuff}`;
  return cached(key, () => canvasTex(32, 32, (g, W, H) => {
    const rng = makeRng(3000 + (o.color & 0xffff));
    if (kind === 'tee-upper') { // short tee sleeve over undershirt or skin
      const lower = o.under ?? o.skin;
      base(g, W, H, lower, rng, o.under ? 12 : 6);
      if (o.under) { folds(g, W, H, rng, 4, 0.12); }
      base_rect(g, 0, 0, W, 15, o.color, rng);
      wrapShade(g, W, 15, 0.15);
      folds(g, W, 15, rng, 3, 0.12);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 15, W, 1); // sleeve shadow on the arm
      if (o.ringer) { g.fillStyle = css(o.ringer); g.fillRect(0, 10, W, 2); g.fillRect(0, 13, W, 2); }
      else { g.fillStyle = css(shade(o.color, 0.8)); g.fillRect(0, 13, W, 2); }
      if (!o.under) { g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(0, 16, W, 2); }
    } else if (kind === 'long') { // full long sleeve (undershirt, sweater, hoodie, shirt, jacket)
      base(g, W, H, o.color, rng, o.knit ? 8 : 12);
      if (o.knit) for (let x = 0; x < W; x += 2) vline(g, x, 0, H, 'rgba(0,0,0,0.1)');
      wrapShade(g, W, H, 0.15);
      folds(g, W, H, rng, 5, 0.14);
      // elbow bunching
      for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(W / 2 - 6 + (rng() * 6 | 0), 2 + i * 3, 8, 1); }
      if (o.cuff) { g.fillStyle = css(shade(o.color, o.cuff === 'rib' ? 0.8 : 0.85)); g.fillRect(0, H - 5, W, 5); if (o.cuff === 'rib') for (let x = 0; x < W; x += 2) vline(g, x, H - 5, H, 'rgba(0,0,0,0.2)'); else hline(g, H - 5, W, 'rgba(0,0,0,0.3)'); }
      if (o.stripe) { g.fillStyle = css(o.stripe); g.fillRect(0, 6, W, 2); }
    }
    grime(g, W, H, rng, 4, 0.15);
  }));
}
function base_rect(g, x0, y0, w, h, color, rng) {
  const [r, gg, b] = hexRgb(color);
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const n = (rng() - 0.5) * 12; g.fillStyle = `rgb(${r + n | 0},${gg + n | 0},${b + n | 0})`; g.fillRect(x, y, 1, 1);
  }
}

// ---------------------------------------------------------------- legs (64 x 128, one leg)
function legTexture(style, color, seedK, chain) {
  return cached(`leg|${style}|${color}`, () => canvasTex(64, 128, (g, W, H) => {
    const rng = makeRng(4000 + (color & 0xffff));
    const denim = style === 'jeans' || style === 'baggy';
    base(g, W, H, color, rng, denim ? 20 : 10);
    if (denim) {
      // diagonal twill + vertical slubs
      for (let y = 0; y < H; y++) for (let x = (y % 3); x < W; x += 3) { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, 1, 1); }
      for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(rng() * W | 0, rng() * H | 0, 1, 3 + (rng() * 8 | 0)); }
      // fades: front thigh + knee (front is x = 32)
      const fade = (cy, ry, a) => { for (let y = -ry; y <= ry; y++) for (let x = -12; x <= 12; x++) { const d = (x * x) / 144 + (y * y) / (ry * ry); if (d < 1 && rng() < (1 - d) * 0.9) { g.fillStyle = `rgba(230,235,245,${a})`; g.fillRect(32 + x, cy + y, 1, 1); } } };
      fade(26, 18, 0.16); fade(62, 7, 0.2);
    }
    wrapShade(g, W, H, 0.16);
    // side seams (both sides, so one texture works for left and right legs)
    const seamC = denim ? 'rgba(220,160,80,0.45)' : 'rgba(0,0,0,0.2)';
    for (const sx of [16, 48]) { vline(g, sx, 0, H, 'rgba(0,0,0,0.28)'); if (denim) stitch(g, sx + 1, 0, H, seamC); }
    if (denim) {
      // front pocket opening + coin pocket at the top front
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < 10; i++) g.fillRect(20 + i, 2 + (i * i / 12 | 0), 1, 1);
      stitch(g, 22, 3, 10, seamC);
      // back pocket (back centre is x = 0 / 64)
      wrapDraw(g, W, () => { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.strokeRect(-6.5, 4.5, 12, 13); stitch(g, -5, 6, 17, seamC); stitch(g, 4, 6, 17, seamC); g.fillStyle = seamC; for (let x = -5; x < 5; x += 2) g.fillRect(x, 17, 1, 1); });
      if (chain) { // wallet chain loop on the side
        g.fillStyle = '#a8a8a8';
        for (let i = 0; i < 14; i++) { const t = i / 13; g.fillRect(14 + Math.round(t * 12), 3 + Math.round(Math.sin(t * Math.PI) * 14), 1, 1); }
      }
      // knee creases + hem bunching (baggy jeans stack up on the shoe)
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(24 + (rng() * 6 | 0), 58 + i * 3, 14, 1); }
      const bunch = style === 'baggy' ? 6 : 3;
      for (let i = 0; i < bunch; i++) {
        const y = H - 4 - i * 4;
        for (let x = 0; x < W; x++) { const yy = y + Math.round(Math.sin(x / 4 + i) * 1.2); g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(x, yy, 1, 1); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x, yy - 1, 1, 1); }
      }
      g.fillStyle = css(shade(color, 0.75)); g.fillRect(0, H - 2, W, 2); // frayed hem
      for (let x = 0; x < W; x += 3) { g.fillStyle = 'rgba(230,230,240,0.4)'; g.fillRect(x, H - 1, 1, 1); }
    } else if (style === 'slacks') {
      vline(g, 32, 0, H, 'rgba(255,255,255,0.12)'); vline(g, 33, 0, H, 'rgba(0,0,0,0.12)'); // pressed crease
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < 8; i++) g.fillRect(19 + i, 2 + i, 1, 1);
      folds(g, W, H, rng, 6, 0.08);
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, H - 3, W, 3);
    } else { // scrubs
      folds(g, W, H, rng, 10, 0.12);
      g.fillStyle = css(shade(color, 0.8)); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.strokeRect(10.5, 40.5, 10, 10); // cargo pocket
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, H - 3, W, 3);
    }
    grime(g, W, H, rng, 20, 0.2);
    // dirt near the hem
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(40,30,20,0.25)'; g.fillRect(rng() * W | 0, H - 12 + (rng() * 10 | 0), 1, 1); }
  }));
}

// ---------------------------------------------------------------- pelvis (96 x 16)
function hipsTexture(style, color, belt, chain) {
  return cached(`hips|${style}|${color}|${belt}|${chain}`, () => canvasTex(96, 16, (g, W, H) => {
    const rng = makeRng(5000 + (color & 0xffff));
    const denim = style === 'jeans' || style === 'baggy';
    base(g, W, H, color, rng, denim ? 20 : 10);
    wrapShade(g, W, H, 0.15);
    const cx = W / 2;
    if (style !== 'scrubs') {
      // belt + buckle
      g.fillStyle = css(belt); g.fillRect(0, 0, W, 3);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, W, 1);
      g.fillStyle = '#b8b0a0'; g.fillRect(cx - 2, 0, 5, 3); g.fillStyle = css(belt); g.fillRect(cx - 1, 1, 3, 1);
      // belt loops
      g.fillStyle = css(shade(color, 0.8)); for (const x of [cx - 16, cx + 16, 0, W / 4, W * 3 / 4]) g.fillRect(x | 0, 0, 2, 4);
      // fly
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(cx + 2, 3, 1, H - 3);
      if (denim) { stitch(g, cx + 4, 3, H - 2, 'rgba(220,160,80,0.5)'); g.fillStyle = 'rgba(220,160,80,0.5)'; g.fillRect(cx + 3, H - 2, 2, 1); }
      // front pocket curves
      g.fillStyle = 'rgba(0,0,0,0.3)';
      for (let i = 0; i < 8; i++) { g.fillRect(cx - 12 - i, 4 + (i * i / 8 | 0), 1, 1); g.fillRect(cx + 12 + i, 4 + (i * i / 8 | 0), 1, 1); }
      // back pocket tops
      wrapDraw(g, W, () => { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-14, 9, 10, 1); g.fillRect(4, 9, 10, 1); });
      if (chain) { // wallet chain from front belt loop to the back pocket on the +X side
        g.fillStyle = '#b4b4b0';
        for (let i = 0; i < 22; i++) { const t = i / 21; g.fillRect(Math.round(cx - 16 - t * 26), 3 + Math.round(Math.sin(t * Math.PI) * 10), 1, 1); }
      }
    } else {
      g.fillStyle = css(shade(color, 0.85)); g.fillRect(0, 0, W, 3);
      g.fillStyle = '#e8e4da'; g.fillRect(cx - 1, 3, 1, 6); g.fillRect(cx + 2, 3, 1, 5); // drawstring
    }
    grime(g, W, H, rng, 6, 0.15);
  }));
}

// ---------------------------------------------------------------- skirt (96 x 48)
function skirtTexture(color) {
  return cached(`skirt|${color}`, () => canvasTex(96, 48, (g, W, H) => {
    const rng = makeRng(6000 + (color & 0xffff));
    base(g, W, H, color, rng, 12);
    wrapShade(g, W, H, 0.15);
    for (let x = 0; x < W; x += 6) { vline(g, x, 4, H, 'rgba(0,0,0,0.22)'); vline(g, x + 1, 4, H, 'rgba(255,255,255,0.07)'); } // pleats
    g.fillStyle = css(shade(color, 0.8)); g.fillRect(0, 0, W, 4); hline(g, 4, W, 'rgba(0,0,0,0.3)');
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, H - 2, W, 2);
    grime(g, W, H, rng, 8, 0.15);
  }));
}

// ---------------------------------------------------------------- shoes (32 x 16)
function shoeTexture(style, color) {
  return cached(`shoe|${style}|${color}`, () => canvasTex(32, 16, (g, W, H) => {
    const rng = makeRng(7000 + (color & 0xffff));
    base(g, W, H, color, rng, 10);
    if (style === 'sneaker') {
      g.fillStyle = '#d8d4c8'; g.fillRect(0, H - 5, W, 5);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, H - 5, W, 1); g.fillRect(0, H - 1, W, 1);
      g.fillStyle = '#e8e4da'; for (let y = 2; y < H - 6; y += 2) g.fillRect(W / 2 - 2, y, 4, 1); // laces
      g.fillStyle = css(shade(color, 1.4)); g.fillRect(W / 4 - 2, 5, 5, 2); g.fillRect(W * 3 / 4 - 2, 5, 5, 2); // side swoosh-ish panel
    } else if (style === 'boot') {
      g.fillStyle = '#141210'; g.fillRect(0, H - 4, W, 4);
      g.fillStyle = 'rgba(255,255,255,0.1)'; for (let x = 0; x < W; x += 2) g.fillRect(x, H - 4, 1, 1);
      g.fillStyle = '#6a6458'; for (let y = 1; y < H - 5; y += 2) { g.fillRect(W / 2 - 3, y, 1, 1); g.fillRect(W / 2 + 2, y, 1, 1); }
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(W / 2 - 4, H - 7, 8, 1); // scuffed toe shine
    } else { // dress shoe
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(W / 2 - 3, H - 8, 6, 1);
      g.fillStyle = '#0c0a08'; g.fillRect(0, H - 2, W, 2);
    }
    grime(g, W, H, rng, 6, 0.25);
  }));
}

// ---------------------------------------------------------------- opts → materials
function inferPants(o) {
  if (o.pantsStyle) return o.pantsStyle;
  if (o.denim) return 'jeans';
  const [r, g, b] = hexRgb(o.pants ?? 0x2f3340);
  return (b > r + 18 && b >= g) ? 'jeans' : 'slacks';
}

export function makeClothing(opts = {}) {
  const seedK = Math.abs(opts.seed ?? 1) % 997;
  const skinC = opts.skin ?? 0xb89a86;
  const topKind = opts.top ?? 'plain'; // legacy callers (only a shirt colour) keep full sleeves
  const shirtC = opts.shirt ?? 0x6b6b70;
  const print = opts.print ?? 'none';
  const pc = opts.printColor ?? (lum(shirtC) > 0.5 ? 0x1a1a1a : 0xd8d0c0);
  const ringer = opts.ringer ?? null;
  const under = topKind === 'tee-long' ? (opts.undershirt ?? 0x2f4a2a) : null;

  const skin = mat({ color: skinC });
  const shirt = mat({ map: topTexture({ top: topKind, color: shirtC, print, pc, ringer, under, word: opts.printText, seedK }) });

  let upperArm, foreArm;
  if (topKind === 'tee' || topKind === 'tee-long') {
    upperArm = mat({ map: sleeveTexture('tee-upper', { color: shirtC, under, ringer, skin: skinC }) });
    foreArm = under ? mat({ map: sleeveTexture('long', { color: under, cuff: 'rib' }) }) : skin;
  } else if (topKind === 'scrubs') {
    upperArm = mat({ map: sleeveTexture('tee-upper', { color: shirtC, under: opts.undershirt ?? null, ringer: null, skin: skinC }) });
    foreArm = opts.undershirt ? mat({ map: sleeveTexture('long', { color: opts.undershirt, cuff: 'rib' }) }) : skin;
  } else {
    const knit = topKind === 'sweater';
    const cuff = topKind === 'dress-shirt' ? 'shirt' : 'rib';
    upperArm = mat({ map: sleeveTexture('long', { color: shirtC, knit }) });
    foreArm = mat({ map: sleeveTexture('long', { color: shirtC, knit, cuff }) });
  }

  let jacket = null;
  if (opts.jacket) {
    const js = opts.jacketStyle ?? 'plain';
    jacket = mat({ map: jacketTexture(opts.jacket, js, seedK), transparent: false, alphaTest: 0.5 });
    upperArm = mat({ map: sleeveTexture('long', { color: opts.jacket, stripe: js === 'leather' ? null : null }) });
    foreArm = mat({ map: sleeveTexture('long', { color: opts.jacket, cuff: js === 'denim' || js === 'work' ? 'shirt' : 'rib' }) });
  }

  const pantsStyle = inferPants(opts);
  const pantsC = opts.pants ?? (pantsStyle === 'jeans' || pantsStyle === 'baggy' ? 0x4a6390 : 0x2f3340);
  const chain = !!opts.chain;
  const pants = mat({ map: legTexture(pantsStyle, pantsC, seedK, chain) });
  const hipsPants = mat({ map: hipsTexture(pantsStyle, pantsC, opts.belt ?? 0x1c1612, chain) });

  const shoeStyle = opts.shoeStyle ?? (pantsStyle === 'slacks' ? 'dress' : 'sneaker');
  const shoes = mat({ map: shoeTexture(shoeStyle, opts.shoes ?? 0x1a1714) });
  const skirt = opts.skirt ? mat({ map: skirtTexture(opts.skirt) }) : null;

  return {
    skin, shirt, upperArm, foreArm, pants, hipsPants, shoes,
    hair: mat({ color: opts.hair ?? 0x1e1712 }),
    jacket, skirt,
  };
}

/** For debugging: returns the canvases of the textures behind a clothing set. */
export function debugCanvases(M) {
  const out = {};
  for (const [k, m] of Object.entries(M)) if (m && m.map && m.map.userData.canvas) out[k] = m.map.userData.canvas;
  return out;
}
