// The menu in the headset and on a PC: what the phone's pages are made of (paper.js), as things on a steel plate of the lift:
// a brass plate with the name of the page, forms on yellow paper, embossed tape beside push buttons that light up, label holders.
// Everything is a canvas of a few hundred art pixels, PXM to the metre. menu.js hangs them up.
import { letters, bitmap, pushButton, paperSheet, metalSheet, stamp } from './paper.js';
import { pixelTextWidth } from './cabin/panel.js';

export const PXM = 300;
export const INK = '#2c241a', RED = '#a8281a', GREEN = '#35573a', TAPE = '#f4efe2';
const cv = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(g, c.width, c.height); return c; };
let sheets = null; const sheet = (k) => (sheets || (sheets = { paper: paperSheet(), metal: metalSheet() }))[k];
const tile = (g, k, x, y, w, h, ox = 0, oy = 0) => { const s = sheet(k); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); for (let j = y - oy; j < y + h; j += s.height) for (let i = x - ox; i < x + w; i += s.width) g.drawImage(s, i, j); g.restore(); };
const wide = (t, k = 1, font) => pixelTextWidth(String(t), font) * k;
/** Words k times as big. align: where x is. */
function say(g, t, x, y, color, { k = 1, font = '5x7', align = 'center', shade = null } = {}) {
  const w = wide(t, 1, font), x0 = Math.round(align === 'center' ? x - (w * k) / 2 : align === 'right' ? x - w * k : x);
  if (k === 1) { if (shade) letters(g, t, x0 + 1, y + 1, shade, { font }); letters(g, t, x0, y, color, { font }); return; }
  g.drawImage(cv(w + 2, 14, (q) => { if (shade) letters(q, t, 1, 5, shade, { font }); letters(q, t, 0, 4, color, { font }); }), x0, y - 4 * k, (w + 2) * k, 14 * k);
}
/** The biggest way to write it in w. */
const fit = (t, w, top = 2) => { for (let k = top; k >= 1; k--) if (wide(t, k) <= w) return { k, font: '5x7' }; return { k: 1, font: '3x5' }; };
export const wrap = (t, n) => { const L = []; let q = ''; for (const s of String(t).split(' ')) { if (q && (q + ' ' + s).length > n) { L.push(q); q = s; } else q = q ? q + ' ' + s : s; } L.push(q); return L; };

/** The plate all of it is screwed to. */
export const slab = (w, h) => cv(w, h, (g) => {
  tile(g, 'metal', 0, 0, w, h); g.fillStyle = 'rgba(255,250,220,0.05)'; g.fillRect(w * 0.18 | 0, 0, w * 0.2 | 0, h); g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(w * 0.78 | 0, 0, w, h); for (let i = 0; i < 5; i++) g.fillRect(0, h - 26 + i * 5, w, h);
  g.fillStyle = '#8b8f7e'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillStyle = '#17170f'; g.fillRect(0, h - 3, w, 3); g.fillRect(w - 3, 0, 3, h); g.fillStyle = '#2a2c23'; g.fillRect(5, 5, w - 10, 1); g.fillRect(5, 5, 1, h - 10); g.fillStyle = '#62665a'; g.fillRect(5, h - 6, w - 10, 1); g.fillRect(w - 6, 5, 1, h - 10);
  for (const [x, y] of [[10, 10], [w - 15, 10], [10, h - 15], [w - 15, h - 15]]) { g.fillStyle = '#12120c'; g.fillRect(x, y, 6, 6); g.fillStyle = '#8c8f80'; g.fillRect(x, y, 5, 5); g.fillStyle = '#1d1e17'; g.fillRect(x + 1, y + 2, 3, 1); g.fillStyle = 'rgba(110,60,24,0.5)'; g.fillRect(x + 1, y + 6, 1, 5); g.fillRect(x + 3, y + 6, 1, 9); }
});
/** The name of the page. */
export const brass = (t, bad = false, max = 300) => { const { k, font } = fit(t, max, 3), w = Math.min(330, wide(t, k, font) + 26), h = 7 * k + 15; return cv(w, h, (g) => {
  g.fillStyle = '#17130c'; g.fillRect(0, 0, w, h); g.fillStyle = bad ? '#96281a' : '#a88a42'; g.fillRect(2, 2, w - 4, h - 4); g.fillStyle = bad ? '#d8604a' : '#d9bd6c'; g.fillRect(2, 2, w - 4, 2); g.fillStyle = bad ? '#5a140c' : '#6e5826'; g.fillRect(2, h - 4, w - 4, 2); for (const x of [5, w - 7]) { g.fillRect(x, h / 2 - 1 | 0, 2, 2); }
  say(g, t, w / 2, k > 1 ? 9 : 8, bad ? '#f6e6c8' : '#1d170c', { k, font, shade: bad ? '#4a0f08' : '#d9bd6c' });
}); };

/**
 * A sheet of yellow paper. lines, each one of:
 *  { t, k, color, left }   words (they turn the corner by themselves)     { row: [left, right], color, k }
 *  { box: [head, words] }  a red frame                                    { rule: true }   { gap: n }
 * mark: { t, x, word } a stamp over it. tone: 'red' for a card of another colour.
 */
export function paper(lines, w, { h = 0, mark = null, tone = null, pad = 10 } = {}) {
  const n = Math.floor((w - pad * 2 + 1) / 6), out = []; let y = 11;
  for (const l of lines) {
    if (l.gap) { y += l.gap; continue; } if (l.rule) { out.push([y - 1, l]); y += 6; continue; }
    if (l.box) { const L = wrap(l.box[1], n - 2), bh = 17 + L.length * 12; out.push([y - 2, { box: l.box[0], L, bh }]); y += bh + 5; continue; }
    if (l.row) { out.push([y, l]); y += 12 * (l.k || 1); continue; }
    const k = l.k || 1; for (const t of l.left && !l.wrap ? [l.t] : wrap(l.t, Math.floor(n / k))) { out.push([y, { ...l, t }]); y += 11 * k + 1; }
  }
  const H = Math.max(h, y + 5); return cv(w, H, (g) => {
    if (tone) { g.fillStyle = tone; g.fillRect(0, 0, w, H); g.fillStyle = '#e0c890'; g.fillRect(3, 3, w - 6, 1); g.fillRect(3, H - 4, w - 6, 1); g.fillRect(3, 3, 1, H - 6); g.fillRect(w - 4, 3, 1, H - 6); }
    else { tile(g, 'paper', 0, 0, w, H, (w * 7) % 90, (H * 5) % 70); g.fillStyle = 'rgba(92,62,22,0.16)'; for (let i = 0; i < 4; i++) { g.fillRect(0, 0, w, 4 - i); g.fillRect(0, H - 6 + i, w, 6); g.fillRect(0, 0, 4 - i, H); g.fillRect(w - 6 + i, 0, 6, H); } for (let i = 0; i < w; i += 7) { g.clearRect(i, 0, 3 + (i % 3), i % 5 ? 0 : 1); g.clearRect(i + 2, H - 1, 4, i % 4 ? 0 : 1); } g.clearRect(0, 0, 2, 2); g.clearRect(w - 2, H - 2, 2, 2); }
    const def = tone ? '#f0dfae' : INK, dy = Math.max(0, Math.round((H - y - 5) / 2));
    for (const [q, l] of out) {
      const a = q + dy; if (l.rule) { g.fillStyle = 'rgba(44,36,26,0.55)'; g.fillRect(pad, a, w - pad * 2, 1); g.fillRect(pad, a + 2, w - pad * 2, 1); }
      else if (l.box) { g.fillStyle = 'rgba(168,40,26,0.75)'; const x = pad, W = w - pad * 2; g.fillRect(x, a, W, 1); g.fillRect(x, a + l.bh - 1, W, 1); g.fillRect(x, a, 1, l.bh); g.fillRect(x + W - 1, a, 1, l.bh); say(g, l.box, x + 6, a + 5, RED, { font: '3x5', align: 'left' }); l.L.forEach((t, i) => say(g, t, x + 6, a + 16 + i * 12, '#7c1a10', { align: 'left' })); }
      else if (l.row) { say(g, l.row[0], pad, a, l.color || def, { k: l.k || 1, align: 'left' }); say(g, l.row[1], w - pad, a, l.color2 || l.color || def, { k: l.k || 1, align: 'right' }); }
      else say(g, l.t, l.left ? pad : w / 2, a, l.color || def, { k: l.k || 1, align: l.left ? 'left' : 'center' });
    }
    if (mark) { const s = stamp(mark.t, RED, !mark.word); g.save(); g.translate(mark.x < 0 ? w + mark.x : mark.x, H * (mark.y ?? 0.5)); g.rotate(-0.18); g.globalAlpha = 0.9; g.drawImage(s, -s.width / 2 | 0, -s.height / 2 | 0); g.restore(); }
  });
}
/** An enamel sign with a picture: what to do with one of these. */
export const enamel = (pic, color, a, b, w) => cv(w, 44, (g) => { g.fillStyle = '#14120d'; g.fillRect(0, 0, w, 44); g.fillStyle = '#d3c79c'; g.fillRect(2, 2, w - 4, 40); g.fillStyle = color; for (const [x, y, u, v] of [[4, 4, w - 8, 2], [4, 38, w - 8, 2], [4, 4, 2, 36], [w - 6, 4, 2, 36]]) g.fillRect(x, y, u, v); bitmap(g, pic, 11, 9, color, 2); const x = 40 + (w - 48) / 2; say(g, a, x, 14, color); say(g, b, x, 26, INK); });
/** A note with a picture: which hand does what. */
export const note = (pic, a, b, w, h = 50) => cv(w, h, (g) => { tile(g, 'paper', 0, 0, w, h, (a.length * 17) % 60, (b.length * 11) % 50); g.fillStyle = 'rgba(92,62,22,0.2)'; g.fillRect(0, h - 3, w, 3); g.fillRect(w - 2, 0, 2, h); g.fillStyle = 'rgba(200,190,150,0.75)'; g.fillRect(w / 2 - 9 | 0, 0, 18, 3); bitmap(g, pic, w / 2 - 6 | 0, 5, GREEN); say(g, a, w / 2, 23, INK, fit(a, w - 4, 1)); wrap(b, Math.floor((w - 4) / 6)).slice(0, 2).forEach((t, i) => say(g, t, w / 2, 34 + i * 10 - (b.length * 6 > w - 4 ? 1 : 0), '#6a5836', fit(t, w - 4, 1))); });

/** Embossed tape and the push button beside it. kind: 'main' (red) or ''. */
export const tape = (w, h, label, { sub = null, kind = '', lit = false, on = false } = {}) => cv(w, h, (g) => {
  const main = kind === 'main', d = Math.min(h - 6, 34), lamp = w > 80, x0 = lamp ? d + 7 : 3; g.fillStyle = '#0a0907'; g.fillRect(0, 0, w, h);
  g.fillStyle = main ? (lit ? '#c8402c' : '#a22616') : lit ? '#4a4738' : '#2b2a25'; g.fillRect(1, 1, w - 2, h - 2); g.fillStyle = main ? '#e8705a' : lit ? '#8a8568' : '#5b5a50'; g.fillRect(1, 1, w - 2, 2); g.fillStyle = main ? '#560f07' : '#12110e'; g.fillRect(1, h - 3, w - 2, 2); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(1, h / 2 | 0, w - 2, h / 2 - 2 | 0);
  if (lamp) g.drawImage(pushButton(d, lit || on ? { cap: '#d98a26', ring: '#e0b85a' } : { cap: main ? '#6e2a1c' : '#4c4e42' }), 4, Math.round((h - d) / 2));
  const room = w - x0 - 5, cx = x0 + room / 2, f = fit(label, room, main && h > 32 ? 2 : 1), s = sub ? fit(sub, room, 1) : null, H = 7 * f.k + (sub ? 13 : 0); let y = Math.round((h - H) / 2) + (f.k > 1 ? 1 : 0); const two = f.font === '3x5' && label.includes(' ') && h > 24 && !sub;
  if (two) { const c = wrap(label, Math.floor(room / 6)); y = Math.round((h - c.length * 11 + 4) / 2); c.forEach((t, i) => say(g, t, cx, y + i * 11, TAPE, { shade: 'rgba(0,0,0,0.55)', ...fit(t, room, 1) })); return; }
  say(g, label, cx, y, TAPE, { ...f, shade: 'rgba(0,0,0,0.55)' }); if (sub) say(g, sub, cx, y + 7 * f.k + 6, '#ffd68a', { ...s, shade: 'rgba(0,0,0,0.5)' });
});
/** A label holder: what it is and a card in the window. The left third goes back one. */
export const holder = (w, h, label, value, { price = '', lit = false } = {}) => cv(w, h, (g) => {
  tile(g, 'metal', 0, 0, w, h); g.fillStyle = lit ? 'rgba(255,190,90,0.16)' : 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, w, h); g.fillStyle = '#8b8c70'; g.fillRect(0, 0, w, 1); g.fillStyle = '#0d0d09'; g.fillRect(0, h - 2, w, 2);
  const wh = h > 30 ? 13 : 11, y = h - wh - (h > 30 ? 4 : 3), x = 17, W = w - 34, t = price ? `${label}  ${price}` : label; say(g, t, w / 2, h > 30 ? Math.max(3, Math.round((y - 5) / 2)) : 3, price ? '#ffcf5a' : '#e6dcb4', { ...(h > 30 ? fit(t, w - 8, 1) : { font: '3x5' }), shade: '#17150f' });
  g.fillStyle = '#17150f'; g.fillRect(x - 2, y - 2, W + 4, wh + 4); g.fillStyle = '#8c7a44'; g.strokeStyle = '#8c7a44'; g.strokeRect(x - 1.5, y - 1.5, W + 3, wh + 3); tile(g, 'paper', x, y, W, wh, 20, 9); if (lit) { g.fillStyle = 'rgba(255,214,130,0.4)'; g.fillRect(x, y, W, wh); } g.fillStyle = 'rgba(60,40,10,0.35)'; g.fillRect(x, y, W, 1);
  say(g, value, w / 2, y + (h > 30 ? 4 : 3), INK, fit(value, W - 4, 1)); g.fillStyle = lit ? '#ffd87a' : '#e0b85a'; for (let i = 0; i < 6; i++) { g.fillRect(5 + i, y + 6 - i, 1, 1 + i * 2); g.fillRect(w - 6 - i, y + 6 - i, 1, 1 + i * 2); }
});
/** One round button of the lift with a number on it. on: the chosen one. off: that floor does not answer yet. */
export const round = (d, t, { lit = false, on = false, off = false } = {}) => cv(d, d, (g) => { g.drawImage(pushButton(d, { lines: d > 34 || String(t).length > 1 ? [String(t)] : [String(t)], font: '5x7', cap: off ? '#2e2f28' : on ? '#b8701c' : lit ? '#8a7a4c' : '#4c4e42', ring: on || lit ? '#e0b85a' : off ? '#4a4634' : '#8c7a44', ink: off ? '#6a6a5c' : '#fff4d6' }), 0, 0); });
