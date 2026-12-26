// What the phone's pages and buttons are made of: the stationery and the hardware of the Hotel Umbral, 1978, in the game's own pixels.
// pixel lettering (the cabin's font, with accents), little pictures, paper, metal, key tags, push buttons. Everything is drawn, nothing is loaded.
import { pixelText, pixelTextWidth } from './cabin/panel.js';

/** What a typewriter would have written: the phone's own version of one. */
export const TYPE = '"American Typewriter", "Courier Prime", "Courier New", "serif-monospace", monospace';
const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(g, c.width, c.height); return c; };
const rand = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------- letters
const fix = (s) => String(s).normalize('NFC').toUpperCase().replace(/[·•—–]/g, '-').replace(/[“”"]/g, "'");
/** Text in the cabin's font at (x, y), accents and Spanish signs included. font: '5x7' or '3x5'. */
export function letters(g, text, x, y, color, { font = '5x7', align = 'left' } = {}) {
  const t = fix(text), big = font === '5x7', W = big ? 6 : 4, w = pixelTextWidth(t, font); let q = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x); g.fillStyle = color;
  for (const ch of t) {
    const [b, m] = ch.normalize('NFD'), up = big ? [[2, -2], [3, -3]] : [[1, -2], [2, -2]];
    if (ch === '¡') { g.fillStyle = color; if (big) { g.fillRect(q + 2, y + 1, 1, 1); g.fillRect(q + 2, y + 3, 1, 5); } else { g.fillRect(q + 1, y, 1, 1); g.fillRect(q + 1, y + 2, 1, 3); } }
    else if (ch === '¿') { const c = cv(5, 7, (k) => pixelText(k, '?', 0, 0, color)); g.save(); g.translate(q + 5, y + 8); g.rotate(Math.PI); g.drawImage(c, 0, 0); g.restore(); }
    else pixelText(g, ({ '%': '/', '(': '<', ')': '>' })[b] || b, q, y, color, { font });
    if (m) { g.fillStyle = color; for (const [u, v] of m === '\u0303' ? (big ? [[1, -2], [2, -3], [3, -2], [4, -3]] : [[0, -2], [1, -2], [2, -2]]) : m === '\u0308' ? [[1, -2], [3, -2]] : up) g.fillRect(q + u, y + v, 1, 1); }
    q += W;
  }
  return w;
}
const DPR = () => Math.max(1, Math.min(4, window.devicePixelRatio || 1));
/** An element with words in it, drawn: the real text is there too (for whoever reads pages aloud, and for the tests). lines: string or array; k: css px per letter pixel. */
export function pix(text, { k = 2, color = '#f0e6c8', font = '5x7', shade = null, align = 'center', cls = '' } = {}) {
  const e = document.createElement('span'); e.className = 'px ' + cls; const hid = document.createElement('i'); e.append(hid); let c = null;
  e.write = (t, o = {}) => {
    const L = [].concat(t).map(String), fh = font === '5x7' ? 7 : 5, up = 3, lh = fh + up + 1; color = o.color || color; hid.textContent = L.join('\n'); const w = Math.max(1, ...L.map((s) => pixelTextWidth(fix(s), font))) + (shade ? 1 : 0), h = L.length * lh - 1 + (shade ? 1 : 0), s = Math.round(k * DPR()) / DPR();
    if (c) c.remove(); c = cv(w, h, (g) => L.forEach((q, i) => { const x = align === 'center' ? (w - (shade ? 1 : 0)) / 2 : 0, y = up + i * lh; if (shade) letters(g, q, x + 1, y + 1, shade, { font, align }); letters(g, q, x, y, color, { font, align }); })); c.style.width = `${w * s}px`; e.append(c); return e;
  };
  return e.write(text);
}

// ---------------------------------------------------------------- little pictures, 13 x 13. '#': the colour, 'o': half of it
const B = {
  mask: '.............|.###########.|.#ooooooooo#.|.#o##ooo##o#.|.#o##ooo##o#.|.#ooooooooo#.|.#oooo#oooo#.|.#ooooooooo#.|.#oo#####oo#.|..#oooooooo#.|...#ooooo#...|....#####....|.............',
  cup: '.............|...#######...|.##ooooooo##.|.#.#ooooo#.#.|.#.#ooooo#.#.|..##ooooo##..|....#ooo#....|.....#o#.....|......#......|......#......|....#####....|...#######...|.............',
  help: '.............|....#####....|...##...##...|...##...##...|........##...|.......##....|......##.....|.....##......|.....##......|.............|.....##......|.....##......|.............',
  gear: '.....###.....|..#..#o#..#..|.###ooooo###.|..#oo###oo#..|...o#...#o...|###o#...#o###|#ooo#...#ooo#|###o#...#o###|...o#...#o...|..#oo###oo#..|.###ooooo###.|..#..#o#..#..|.....###.....',
  close: '......#......|......#......|......#......|..#...#...#..|..##..#..##..|..###.#.###..|#######.#####.|..###.#.###..|..##..#..##..|..#...#...#..|......#......|......#......|......#......',
  aim: '......#......|......#......|....#####....|...#.....#...|..#.......#..|..#...#...#..|###..###..###|..#...#...#..|..#.......#..|...#.....#...|....#####....|......#......|......#......',
  drum: '....#####....|..##ooooo##..|.#oo.oo.ooo#.|.#o...o...o#.|#ooo.ooo.ooo#|#ooooo#ooooo#|#o..oo#oo..o#|#o..ooooo..o#|#oooooooooo#.|.#ooo...oo#..|.#ooo...oo#..|..##ooooo##..|....#####....',
  torch: '.............|........#...#|.......##..#.|########o.#..|#oooooo#o....|#oooooo#o.###|#oooooo#o....|########o.#..|.......##..#.|........#...#|.............|.............|.............',
  hand: '....#.#......|...#o#o#.#...|...#o#o##o#..|.#.#o#o##o#..|#o##o#o##o#..|#oo#o#oooo#..|.#ooooooooo#.|.#ooooooooo#.|..#oooooooo#.|..#ooooooo#..|...#oooooo#..|...#ooooo#...|....#####....',
  drag: '.............|.............|.........#...|........##...|.......######|........##...|.........#...|.##..........|####.........|############.|.###########.|.............|#############',
  take: '......#......|.....###.....|....#####....|......#......|......#......|......#......|......#......|.#....#....#.|.#.........#.|.#.........#.|.#.........#.|.###########.|.............',
  pause: '.............|.............|...###.###...|...###.###...|...###.###...|...###.###...|...###.###...|...###.###...|...###.###...|...###.###...|...###.###...|.............|.............',
  walk: '......##.....|......##.....|.....##......|....####.....|...#.##.#....|..#..##..#...|.....##......|.....###.....|....#..#.....|...#....#....|..#.....#....|..#.....##...|.............',
  run: '........##...|........##...|....####.....|...#.###..#..|..#..##.##...|.....##......|#....###.....|.....#.##....|##..##..##...|...##....#...|.##......#...|.........##..|.............',
  eye: '.............|.............|....#####....|..##ooooo##..|.#oo.###.oo#.|#oo.##o##.oo#|#oo.#####.oo#|.#oo.###.oo#.|..##ooooo##..|....#####....|.............|.............|.............',
  tap: '....##.......|...#oo#......|...#oo#......|...#oo#......|...#oo###....|...#oooo###..|.###oooooo#..|#oo#oooooo#..|#ooooooooo#..|.#oooooooo#..|..#ooooooo#..|...#ooooo#...|...#######...',
  man: '.....###.....|....#ooo#....|....#ooo#....|.....###.....|...#######...|..#ooooooo#..|..#o#ooo#o#..|..#o#ooo#o#..|..#o#ooo#o#..|....#ooo#....|....#o#o#....|....#o#o#....|....##.##....',
  thing: '#...#####...#|#..#ooooo#..#|.#.#.ooo.#.#.|.##ooooooo##.|..##.o.o.##..|...##.o.##...|.##ooooooo##.|#.#ooooooo#.#|#.#ooooooo#.#|#.#oo###oo#.#|..#o#...#o#..|..#o#...#o#..|.##.#...#.##.',
};
const RGB = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, mul = (h, k) => `rgb(${RGB(h).map((q) => Math.max(0, Math.min(255, q * k | 0))).join()})`;
export function bitmap(g, name, x, y, color, s = 1) { (B[name] || '').split('|').forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { g.fillStyle = r[i] === '#' ? color : mul(color, 0.55); g.fillRect(x + i * s, y + j * s, s, s); } }); }
export function picture(name, color, k = 3) { const c = cv(13, 13, (g) => bitmap(g, name, 0, 0, color)); c.style.width = `${13 * k}px`; c.className = 'pic'; return c; }

// ---------------------------------------------------------------- stuffs (tiles, as css background images)
const url = (c) => `url(${c.toDataURL()})`;
export const paperSheet = () => cv(128, 128, (g, w, h) => {
  const r = rand(71); g.fillStyle = '#cbbb92'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = ['rgba(96,74,40,0.10)', 'rgba(240,228,190,0.16)', 'rgba(110,84,44,0.07)'][i % 3]; g.fillRect(r() * w | 0, r() * h | 0, 1 + (r() < 0.2 ? 1 : 0), 1); }
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(120,88,40,0.05)'; const x = r() * w, y = r() * h, q = 4 + r() * 14; for (let j = -q; j < q; j++) { const l = Math.sqrt(q * q - j * j); g.fillRect(x - l | 0, y + j | 0, l * 2 | 0, 1); } }
  for (let a = 0; a < 6.28; a += 0.045) { if (r() < 0.2) continue; g.fillStyle = `rgba(104,66,26,${0.12 + r() * 0.16})`; g.fillRect(94 + Math.cos(a) * 17 | 0, 38 + Math.sin(a) * 17 | 0, 1 + (r() < 0.4 ? 1 : 0), 1); } // (somebody's coffee)
  g.fillStyle = 'rgba(90,66,30,0.13)'; g.fillRect(0, 84, w, 1); g.fillStyle = 'rgba(250,240,208,0.2)'; g.fillRect(0, 85, w, 1);
});
export const metalSheet = () => cv(64, 64, (g, w, h) => { const r = rand(9); g.fillStyle = '#474b3f'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,220,0.035)' : 'rgba(0,0,0,0.07)'; g.fillRect(x, 0, 1, h); } for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(214,206,160,0.10)'; g.fillRect(r() * w | 0, r() * h | 0, 1, 1 + r() * 5 | 0); } for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(122,66,26,0.25)'; g.fillRect(r() * w | 0, r() * h | 0, 1 + r() * 2 | 0, 1); } });
export const paperTile = () => url(paperSheet()), metalTile = () => url(metalSheet());

// ---------------------------------------------------------------- things
const TAG = { who: '#7a2a22', rec: '#2f4f3e', how: '#2c4256', set: '#7e5c24' };
/** The tag of a room key: a plastic lozenge on a ring. 42 x 54. */
export const keyTag = (kind, pic, label) => cv(42, 54, (g) => {
  const c = TAG[kind]; for (let a = 0; a < 6.28; a += 0.12) { g.fillStyle = a > 3 && a < 5 ? '#d8c078' : '#8a7434'; g.fillRect(20.5 + Math.cos(a) * 5 | 0, 6 + Math.sin(a) * 5 | 0, 1, 1); }
  const row = (y) => { const t = y < 8 ? 12 + y * 1.05 : y > 38 ? 20.5 - (y - 38) * 1.5 : 20.5; return Math.min(20.5, t); };
  for (let y = 0; y < 46; y++) { const w = Math.round(row(y)); if (w < 3) break; g.fillStyle = '#120d0a'; g.fillRect(21 - w, 8 + y, w * 2, 1); if (y > 0 && y < 43) { g.fillStyle = y < 3 ? mul(c, 1.55) : y > 38 ? mul(c, 0.7) : c; g.fillRect(22 - w, 8 + y, w * 2 - 2, 1); g.fillStyle = mul(c, 1.4); g.fillRect(22 - w, 8 + y, 1, 1); g.fillStyle = mul(c, 0.6); g.fillRect(20 + w, 8 + y, 1, 1); } }
  const r = rand(kind.length * 31 + 7); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(4 + r() * 34 | 0, 18 + r() * 26 | 0, 1 + r() * 3 | 0, 1); } g.fillStyle = '#120d0a'; g.fillRect(19, 10, 4, 3); g.fillStyle = '#8a7434'; g.fillRect(20, 9, 2, 3);
  bitmap(g, pic, 15, 17, '#0008' && mul(c, 0.45)); bitmap(g, pic, 14, 16, '#f0dfae'); letters(g, label, 21, 36, mul(c, 0.4), { font: '3x5', align: 'center' }); letters(g, label, 21, 35, '#f6ead0', { font: '3x5', align: 'center' });
});
/** A push button of the lift, d art pixels across. lit: its ring glows. lines: what is engraved under the picture. */
export function pushButton(d, { cap = '#4c4e42', ring = '#8c7a44', pic = null, big = 1, lines = [], ink = '#f0e6c8', font = '3x5', w = d } = {}) {
  return cv(w, d, (g) => {
    const cy = (d - 1) / 2, R = d / 2, in2 = (x, y, r) => { const cx = x < R ? R - 0.5 : x > w - R ? w - R - 0.5 : x; return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
    for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) { if (!in2(x, y, R - 0.2)) continue; const t = (x / w + y / d) / 2; let c = '#0c0a08'; if (in2(x, y, R - 1.3)) c = mul(ring, t < 0.36 ? 1.45 : t < 0.62 ? 1 : 0.62); if (in2(x, y, R - 3.4)) c = '#15120e'; if (in2(x, y, R - 4.4)) c = mul(cap, y < d * 0.24 ? 1.32 : y > d * 0.8 ? 0.7 : 1); if (in2(x, y, R - 4.4) && !in2(x, y - 1, R - 4.4)) c = mul(cap, 1.75); g.fillStyle = c; g.fillRect(x, y, 1, 1); }
    const fh = font === '5x7' ? 7 : 5, lh = fh + 2, th = lines.length * lh - 2, ph = pic ? 13 * big : 0, wide = w > d, H = wide ? 0 : ph + (lines.length ? 2 : 0) + Math.max(0, th); let y = Math.round((d - H) / 2) - (big > 1 ? 3 : 0), dark = mul(cap, 0.4);
    if (pic) { const x = wide ? 9 : Math.round((w - 13 * big) / 2), py = wide ? Math.round((d - 13) / 2) : y; bitmap(g, pic, x + 1, py + 1, '#000000', big); bitmap(g, pic, x, py, ink, big); y += ph + 2; } if (wide) y = Math.round((d - th) / 2);
    lines.forEach((s, i) => { const x = wide && pic ? 9 + 15 + (w - 33) / 2 : w / 2; letters(g, s, x, y + i * lh + 1, dark, { font, align: 'center' }); letters(g, s, x, y + i * lh, ink, { font, align: 'center' }); });
  });
}
/** Ink round something: a red pencil went over it twice. */
export const pencil = (w, h) => cv(w, h, (g) => { const r = rand(w * 7 + h); g.fillStyle = '#b3261a'; for (let k = 0; k < 2; k++) for (let a = -0.4; a < 6.2; a += 0.02) g.fillRect(w / 2 + Math.cos(a) * (w / 2 - 1.5 - k * 1.2) + (r() - 0.5) * 0.6 | 0, h / 2 + Math.sin(a) * (h / 2 - 1.5 - k * 0.8) | 0, 1, 1); });
/** A rubber stamp with one mark or a word in it. */
export const stamp = (word, color = '#a8281a', round = true) => { const tw = pixelTextWidth(fix(word), '5x7', 2), w = round ? 36 : tw + 14, h = round ? 36 : 26; return cv(w, h, (g) => {
  if (round) for (let a = 0; a < 6.29; a += 0.015) { g.fillStyle = color; for (const q of [17.4, 16.6, 14]) g.fillRect(18 + Math.cos(a) * q | 0, 18 + Math.sin(a) * q | 0, 1, 1); } else { g.fillStyle = color; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(w - 2, 0, 2, h); g.fillRect(3, 3, w - 6, 1); g.fillRect(3, h - 4, w - 6, 1); }
  const t = cv(tw + 2, 20, (k) => { k.scale(2, 2); letters(k, word, 0, 2, color); }); g.drawImage(t, Math.round((w - tw) / 2), Math.round((h - 14) / 2) - 4); const r = rand(word.length * 97 + 5); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < w * h * 0.13; i++) { g.fillStyle = `rgba(0,0,0,${0.4 + r() * 0.6})`; g.fillRect(r() * w | 0, r() * h | 0, 1 + (r() < 0.2 ? 1 : 0), 1); } }); };
