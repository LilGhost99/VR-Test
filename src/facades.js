// The Centro at night: fronts of buildings, drawn once on one sheet and put together floor by floor (street.js block()).
// A cell is 7 m of front and one floor (3.2 m), 128 x 64. Rows: STYLES. Columns: 0-2 street level (shutter down / shop open / big door), 3-6 a floor (other windows lit), 7 the top.
// Where the sheet is half transparent it shines by itself (windows, shops): the light of the lamps does not touch it.
import * as THREE from 'three';
import { makeRng } from './psx.js';

const CW = 128, CH = 64, COLS = 8;
/** wall, trim, frames of the windows, plinth; win: how the windows are. */
const STYLES = [
  { wall: '#8a7a66', trim: '#b0a48e', frame: '#3a2f26', base: '#54504a', win: 'balcony', course: 8, n: 3 },   // stone, with French windows
  { wall: '#8c5a48', trim: '#b8a68a', frame: '#4a3524', base: '#4c4642', win: 'shutter', course: 0, n: 3 },   // red plaster, wooden shutters
  { wall: '#7c8078', trim: '#a4a89c', frame: '#2c3032', base: '#45484a', win: 'deco', course: 0, n: 2 },      // the thirties
  { wall: '#5f6a72', trim: '#8c969a', frame: '#23282c', base: '#3a4044', win: 'ribbon', course: 0, n: 1 },    // the fifties, all glass
  { wall: '#a08a5c', trim: '#c4b68c', frame: '#3c3020', base: '#5a5244', win: 'arch', course: 0, n: 3 },      // ochre, arches
  { wall: '#6c5a4c', trim: '#9a8a78', frame: '#2a2622', base: '#443e3a', win: 'plain', course: 4, n: 3 },     // brick
  { wall: '#8a7f70', trim: '#a89e8e', frame: '#2a2119', base: '#5e564b', win: 'plain', course: 0, n: 0 },     // the hotel itself
];
const mixHex = (a, b, k) => { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), f = (s) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k); return `rgb(${f(16)},${f(8)},${f(0)})`; };

let sheet = null;
function draw() {
  const c = document.createElement('canvas'); c.width = CW * COLS; c.height = 512; const g = c.getContext('2d'), r = makeRng(1910); for (let i = 0; i < 5; i++) r();
  const R = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  /** Something that gives light: cut out first, then painted half transparent. */
  const lit = (x, y, w, h, fn) => { g.clearRect(x, y, w, h); g.globalAlpha = 0.5; fn(); g.globalAlpha = 1; };
  STYLES.forEach((S, row) => {
    const Y = row * CH, dk = (k) => mixHex(S.wall, '#000000', k), lt = (k) => mixHex(S.wall, '#ffffff', k), tl = (k) => mixHex(S.trim, '#ffffff', k), td = (k) => mixHex(S.trim, '#000000', k);
    /** The Umbral: 0 cut stone (street level), 1 plaster (above), 2 four windows of 32 x 64, the last two lit, 3 the same dark. */
    const hotel = (Y) => {
      R('#8a7f70', 0, Y, CW, CH); for (let y = 0, i = 0; y < CH; y += 8, i++) for (let x = -(i % 2) * 8; x < CW; x += 16) { R(mixHex('#8a7f70', r() < 0.5 ? '#000000' : '#ffffff', r() * 0.09), x, Y + y, 16, 8); R('#5e564b', x, Y + y, 1, 8); R('#a39885', x + 1, Y + y, 15, 1); R('#665d51', x, Y + y + 7, 16, 1); }
      R('#766d62', CW, Y, CW, CH); for (let i = 0; i < 60; i++) { g.globalAlpha = 0.07; R(r() < 0.5 ? '#000' : '#fff', CW + r() * (CW - 14), Y + r() * (CH - 5), 5 + r() * 14, 1 + r() * 4); } g.globalAlpha = 1;
      for (let i = 0; i < 8; i++) { const X = CW * 2 + i * 32, on = i === 2 || i === 3; pane(X, Y, 32, 64, on); R('#2a2119', X, Y, 2, 64); R('#2a2119', X + 30, Y, 2, 64); R('#2a2119', X, Y, 32, 2); R('#2a2119', X, Y + 62, 32, 2); R('#2a2119', X + 15, Y, 2, 64); R('#2a2119', X, Y + 20, 32, 2); if (!on) { R('#20262c', X + 2, Y + 2, 5 + (i % 3) * 3, 60); R('#282f36', X + 3, Y + 2, 1, 60); } }
    };
    const wall = (X) => {
      R(S.wall, X, Y, CW, CH); for (let i = 0; i < 26; i++) { g.globalAlpha = 0.1; R(r() < 0.5 ? '#000' : '#fff', X + r() * CW - 6, Y + r() * CH, 6 + r() * 16, 1 + r() * 5); g.globalAlpha = 1; }
      if (S.course) for (let y = 0; y < CH; y += S.course) { R(dk(0.16), X, Y + y, CW, 1); for (let x = (y / S.course) % 2 ? 0 : S.course; x < CW; x += S.course * 2) R(dk(0.13), X + x, Y + y, 1, S.course); }
    };
    /** Glass at x, y: dark with a streak of sky in it, or somebody still up. */
    const pane = (x, y, w, h, on) => {
      if (on) lit(x, y, w, h, () => { const C = [['#d89a4a', '#e8b868', '#8a5426'], ['#c88a40', '#dca458', '#7a4a22'], ['#7a9a86', '#94b09a', '#466054']][r() < 0.4 ? 0 : r() < 0.8 ? 1 : 2]; R(C[0], x, y, w, h); R(C[1], x + w * 0.25, y + h * 0.12, w * 0.5, h * 0.45); const q = r();
        if (q < 0.5) { R(C[2], x, y, w * 0.24, h); R(C[2], x + w * 0.78, y, w * 0.24, h); } else if (q < 0.75) R(C[2], x, y, w, h * 0.42); if (r() < 0.22) { R('#241408', x + w * 0.38, y + h * 0.42, w * 0.26, h * 0.6); R('#241408', x + w * 0.42, y + h * 0.26, w * 0.18, h * 0.2); } }); // (curtains; a blind; somebody standing there)
      else { R('#11151b', x, y, w, h); R('#1b222b', x, y, w, h * 0.4); for (let i = 0; i < w * 0.5; i++) R('#2a343f', x + i + w * 0.15, y + h * 0.55 - i, 1, 2); if (r() < 0.4) R('#3a3a34', x, y, w * 0.3, h); }
    };
    const window3 = (x, y, w, h, on) => { // x: the middle
      const X = Math.round(x - w / 2); if (S.win === 'arch') { for (let i = 0; i < 6; i++) { const a = [w * 0.34, w * 0.6, w * 0.78, w * 0.9, w * 0.97, w][i]; R(S.trim, x - a / 2 - 3, y - 6 + i, a + 6, 1); } }
      R(dk(0.5), X - 3, y - 1, w + 6, h + 3); R(S.trim, X - 4, y - 2, w + 8, 2); R(tl(0.15), X - 4, y - 3, w + 8, 1); R(S.trim, X - 3, y, 2, h); R(S.trim, X + w + 1, y, 2, h); R(dk(0.65), X - 1, y, w + 2, h + 1); pane(X, y + 1, w, h - 1, on);
      if (S.win === 'arch') for (let i = 0; i < 4; i++) { const a = [w * 0.4, w * 0.66, w * 0.84, w * 0.95][i]; R('#161a20', x - a / 2, y - 3 + i, a, 1); }
      g.fillStyle = S.frame; g.fillRect(X, y + 1, 1, h - 1); g.fillRect(X + w - 1, y + 1, 1, h - 1); g.fillRect(Math.round(x), y + 1, 1, h - 1); g.fillRect(X, Math.round(y + h * 0.34), w, 1); if (h > 30) g.fillRect(X, Math.round(y + h * 0.67), w, 1);
      R(tl(0.1), X - 5, y + h, w + 10, 2); R(dk(0.45), X - 4, y + h + 2, w + 8, 2); g.globalAlpha = 0.18; for (const s of [X - 3, X + w + 1]) R('#000', s, y + h + 4, 2, 5 + r() * 8); g.globalAlpha = 1; // the sill, and what the rain has run down from it
    };
    const floor = (X, v) => {
      wall(X); const lamp = () => r() < 0.17;
      if (S.win === 'ribbon') { { const y = Y + 14; R(td(0.1), X, y - 3, CW, 3); R(dk(0.6), X, y, CW, 32); for (let i = 0; i < 8; i++) { pane(X + 2 + i * 16, y + 1, 13, 30, r() < 0.14); R(S.frame, X + i * 16, y, 2, 32); } R(S.frame, X, y + 11, CW, 1); R(td(0), X, y + 32, CW, 3); R(dk(0.4), X, y + 35, CW, 2); } R(dk(0.2), X, Y + 62, CW, 2); return; }
      if (S.win === 'deco') { for (const m of [32, 96]) { for (let i = 0; i < 3; i++) { const x = X + m - 17 + i * 17; window3(x, Y + 13, 13, 34, lamp()); } } for (const m of [2, 62, 122]) for (let i = 0; i < 3; i++) { R(tl(0.05), X + m + i * 2, Y, 1, CH); R(dk(0.3), X + m + i * 2 + 1, Y, 1, CH); } R(S.trim, X, Y, CW, 2); return; }
      for (let i = 0; i < 3; i++) {
        const x = X + 22 + i * 42; if (S.win === 'balcony') {
          window3(x, Y + 11, 19, 42, lamp()); R(S.trim, x - 12, Y + 5, 24, 2); R(td(0.2), x - 10, Y + 7, 20, 1); R(tl(0.1), x - 17, Y + 54, 34, 3); R(dk(0.55), x - 16, Y + 57, 32, 2); // (the ironwork is really there: street.js)
        } else if (S.win === 'shutter') { window3(x, Y + 14, 17, 32, lamp()); for (const s of [-1, 1]) { const q = x + s * 15 - 4; R('#3c4a3c', q, Y + 14, 8, 33); R('#2c382c', q + 7, Y + 14, 1, 33); for (let y = 16; y < 46; y += 2) R('#30402f', q + 1, Y + y, 6, 1); } } else window3(x, Y + (S.win === 'arch' ? 17 : 14), 19, S.win === 'arch' ? 31 : 32, lamp());
      }
      R(S.trim, X, Y + 61, CW, 2); R(dk(0.4), X, Y + 63, CW, 1); if (v % 2) R('#4a4a46', X + 1, Y, 2, CH);
    };
    const ground = (X, kind) => {
      wall(X); R(S.trim, X, Y, CW, 3); R(tl(0.12), X, Y, CW, 1); R(dk(0.45), X, Y + 3, CW, 1); R(S.base, X, Y + 53, CW, 11); R(mixHex(S.base, '#ffffff', 0.18), X, Y + 53, CW, 1); g.globalAlpha = 0.25; for (let i = 0; i < 16; i++) R('#000', X + r() * CW, Y + 46 + r() * 8, 3 + r() * 7, 12); g.globalAlpha = 1;
      const hole = (x, y, w, h) => { R(S.trim, X + x - 3, Y + y - 3, w + 6, h + 3); R(dk(0.6), X + x - 1, Y + y - 1, w + 2, h + 1); };
      const door = (x) => { hole(x, 16, 20, 48); R('#3e2a1c', X + x, Y + 16, 20, 48); R('#20150e', X + x + 10, Y + 16, 1, 48); for (const q of [2, 12]) { R('#54392a', X + x + q, Y + 30, 6, 13); R('#54392a', X + x + q, Y + 47, 6, 13); R('#2c1d13', X + x + q + 1, Y + 31, 4, 11); R('#2c1d13', X + x + q + 1, Y + 48, 4, 11); } pane(X + x + 1, Y + 17, 18, 9, r() < 0.4); for (let i = 3; i < 18; i += 4) R('#1c1a18', X + x + i, Y + 17, 1, 9); R('#a8843a', X + x + 12, Y + 44, 1, 3); };
      if (kind === 2) { door(54); for (const x of [14, 94]) { hole(x, 18, 20, 26); pane(X + x, Y + 18, 20, 26, r() < 0.3); for (let i = 1; i < 20; i += 3) R('#17181a', X + x + i, Y + 16, 1, 30); R('#17181a', X + x - 1, Y + 24, 22, 1); R('#17181a', X + x - 1, Y + 37, 22, 1); } return; }
      const w = 78, x0 = 8; hole(x0, 17, w, 47); door(100);
      if (kind === 0) { R('#5c625e', X + x0, Y + 17, w, 47); for (let y = 17; y < 63; y += 3) { R('#444a47', X + x0, Y + y + 2, w, 1); R('#727974', X + x0, Y + y, w, 1); } R('#2a2d2b', X + x0, Y + 61, w, 2); R('#8a7a3a', X + x0 + w / 2 - 2, Y + 57, 4, 3); const n = 2 + (r() * 3 | 0); for (let i = 0; i < n; i++) { const px = X + x0 + 4 + r() * (w - 18); R('#a89c80', px, Y + 34 + r() * 6, 9, 13); R('#6e3428', px + 1, Y + 38 + r() * 3, 7, 3); R('#4a463c', px + 1, Y + 44, 6, 1); } } // posters
      else { // open late: shelves, a counter, somebody behind it
        const A = [['#e0b060', '#f0d088', '#8a5a28'], ['#a8c8a0', '#cce0b8', '#5a7458'], ['#e09a58', '#f0be80', '#7a4426'], ['#d8c890', '#ece2b4', '#7a6a40']][row % 4]; lit(X + x0, Y + 17, w, 45, () => { R(A[0], X + x0, Y + 17, w, 45); R(A[1], X + x0, Y + 17, w, 7); for (const y of [30, 38, 46]) { R(A[2], X + x0 + 26, Y + y, w - 28, 1); for (let i = 0; i < 16; i++) R(['#8a3a2a', '#3a5a6a', '#6a7a3a', '#e8d8a8', '#4a3a28'][r() * 5 | 0], X + x0 + 28 + i * 3, Y + y - 4 - (r() * 2 | 0), 2, 5); } R(A[2], X + x0 + 4, Y + 48, w - 8, 14); R('#2a1a10', X + x0 + 12, Y + 36, 8, 14); R('#2a1a10', X + x0 + 13, Y + 31, 5, 5); });
        for (const q of [0, 26, 52, w - 2]) R('#24282a', X + x0 + q, Y + 17, 2, 47); R('#24282a', X + x0, Y + 25, w, 1); R('#24282a', X + x0, Y + 60, w, 3);
      }
    };
    const top = (X) => { wall(X); R(S.trim, X, Y + 40, CW, 3); R(tl(0.15), X, Y + 28, CW, 4); R(S.trim, X, Y + 32, CW, 5); R(dk(0.5), X, Y + 43, CW, 3); for (let i = 0; i < CW; i += 6) { R(S.trim, X + i, Y + 37, 3, 3); R(dk(0.45), X + i + 3, Y + 37, 3, 3); } for (let i = 4; i < CW; i += 20) { R(td(0.12), X + i, Y + 6, 12, 18); R(dk(0.25), X + i + 1, Y + 7, 10, 16); } R(tl(0.1), X, Y, CW, 3); R(dk(0.35), X, Y + 3, CW, 1); };
    if (row === 6) { hotel(Y); return; }
    for (let i = 0; i < 3; i++) ground(CW * i, i); for (let i = 3; i < 7; i++) floor(CW * i, i); top(CW * 7);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.userData.shared = true; return t;
}
export const facadeMat = () => {
  if (!sheet) sheet = draw(); const m = new THREE.MeshBasicMaterial({ map: sheet, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (p) => { p.fragmentShader = p.fragmentShader.replace('#include <color_fragment>', 'float own = 1.0 - smoothstep( 0.55, 0.95, diffuseColor.a ); diffuseColor.rgb *= mix( vColor.rgb, vec3( 1.0 ), own ); diffuseColor.a = 1.0;'); }; m.customProgramCacheKey = () => 'facade'; return m;
};
export const FRONT = STYLES.slice(0, 6), HOTEL = 6;

/** Fronts gathered into one mesh; light: like Paint's. */
export class Fronts {
  constructor(light) { this.light = light; this.p = []; this.c = []; this.uv = []; }
  /** Cell (col, row) from corner a along U and up V; h: how much of the cell's height is used (from its foot); part: [x0, y0, x1, y1] of the cell in pixels. */
  put(a, U, V, col, row, h = 1, part = null) {
    const n = new THREE.Vector3().crossVectors(U, V).normalize(), N = 6, Q = 3, at = (i, j) => a.clone().addScaledVector(U, i / N).addScaledVector(V, j / Q), e = 0.5, [X0, Y0, X1, Y1] = part || [0, CH - CH * h, CW, CH];
    const P = []; for (let j = 0; j <= Q; j++) for (let i = 0; i <= N; i++) { const p = at(i, j), l = this.light ? this.light(p, n) : [1, 1, 1]; P.push([p.x, p.y, p.z, l[0], l[1], l[2], (col * CW + X0 + e + (X1 - X0 - 2 * e) * i / N) / (CW * COLS), 1 - (row * CH + Y1 - e - (Y1 - Y0 - 2 * e) * j / Q) / 512]); }
    for (let j = 0; j < Q; j++) for (let i = 0; i < N; i++) { const b = j * (N + 1) + i; for (const k of [b, b + 1, b + N + 2, b, b + N + 2, b + N + 1]) { const q = P[k]; this.p.push(q[0], q[1], q[2]); this.c.push(q[3], q[4], q[5]); this.uv.push(q[6], q[7]); } }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeBoundingSphere(); return g; }
}
