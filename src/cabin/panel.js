// Elevator control panel — faceted low-poly + hand-painted pixel textures (dirty greenish steel, amber light).
// Local origin: on the front wall surface, x = 0 is the panel centre line; the panel faces +Z (into the cabin).
// y = height from the floor.
// API: buildPanel() -> { group, closeHit, setDisplay(n, arrow), setHover(on), press(action) }
// Also exports the pixel fonts (pixelText / pixelTextWidth) used by the cabin signage.
import * as THREE from 'three';
import { mat, flat, canvasTex, wordTex, PAL, css } from '../psx.js';
import { tr } from '../platform.js';

// ============================== pixel fonts ==============================
const F57 = {
  A: '01110,10001,10001,11111,10001,10001,10001', B: '11110,10001,10001,11110,10001,10001,11110',
  C: '01110,10001,10000,10000,10000,10001,01110', D: '11110,10001,10001,10001,10001,10001,11110',
  E: '11111,10000,10000,11110,10000,10000,11111', F: '11111,10000,10000,11110,10000,10000,10000',
  G: '01110,10001,10000,10111,10001,10001,01111', H: '10001,10001,10001,11111,10001,10001,10001',
  I: '01110,00100,00100,00100,00100,00100,01110', J: '00111,00010,00010,00010,00010,10010,01100',
  K: '10001,10010,10100,11000,10100,10010,10001', L: '10000,10000,10000,10000,10000,10000,11111',
  M: '10001,11011,10101,10101,10001,10001,10001', N: '10001,10001,11001,10101,10011,10001,10001',
  O: '01110,10001,10001,10001,10001,10001,01110', P: '11110,10001,10001,11110,10000,10000,10000',
  Q: '01110,10001,10001,10001,10101,10010,01101', R: '11110,10001,10001,11110,10100,10010,10001',
  S: '01111,10000,10000,01110,00001,00001,11110', T: '11111,00100,00100,00100,00100,00100,00100',
  U: '10001,10001,10001,10001,10001,10001,01110', V: '10001,10001,10001,10001,10001,01010,00100',
  W: '10001,10001,10001,10101,10101,10101,01010', X: '10001,10001,01010,00100,01010,10001,10001',
  Y: '10001,10001,01010,00100,00100,00100,00100', Z: '11111,00001,00010,00100,01000,10000,11111',
  0: '01110,10001,10011,10101,11001,10001,01110', 1: '00100,01100,00100,00100,00100,00100,01110',
  2: '01110,10001,00001,00010,00100,01000,11111', 3: '11111,00010,00100,00010,00001,10001,01110',
  4: '00010,00110,01010,10010,11111,00010,00010', 5: '11111,10000,11110,00001,00001,10001,01110',
  6: '00110,01000,10000,11110,10001,10001,01110', 7: '11111,00001,00010,00100,01000,01000,01000',
  8: '01110,10001,10001,01110,10001,10001,01110', 9: '01110,10001,10001,01111,00001,00010,01100',
  "'": '00100,00100,01000,00000,00000,00000,00000', '!': '00100,00100,00100,00100,00100,00000,00100',
  '.': '00000,00000,00000,00000,00000,01100,01100', '-': '00000,00000,00000,11111,00000,00000,00000',
  '+': '00000,00100,00100,11111,00100,00100,00000', '/': '00001,00010,00010,00100,01000,01000,10000', ':': '00000,01100,01100,00000,01100,01100,00000',
  '$': '00100,01111,10100,01110,00101,11110,00100', ',': '00000,00000,00000,00000,01100,00100,01000', '?': '01110,10001,00001,00010,00100,00000,00100',
  'Á': '00010,00100,01110,10001,11111,10001,10001', 'É': '00010,00100,11111,10000,11110,10000,11111', 'Í': '00010,00100,01110,00100,00100,00100,01110', 'Ó': '00010,00100,01110,10001,10001,10001,01110',
  'Ú': '00010,00100,10001,10001,10001,10001,01110', 'Ñ': '01110,00000,10001,11001,10101,10011,10001', '¿': '00100,00000,00100,01000,10000,10001,01110', '¡': '00100,00000,00100,00100,00100,00100,00100',
  '<': '00010,00100,01000,10000,01000,00100,00010', '>': '01000,00100,00010,00001,00010,00100,01000',
};
const F35 = {
  A: '010,101,111,101,101', B: '110,101,110,101,110', C: '011,100,100,100,011', D: '110,101,101,101,110',
  E: '111,100,110,100,111', F: '111,100,110,100,100', G: '011,100,101,101,011', H: '101,101,111,101,101',
  I: '111,010,010,010,111', J: '001,001,001,101,010', K: '101,101,110,101,101', L: '100,100,100,100,111',
  M: '101,111,111,101,101', N: '110,101,101,101,101', O: '010,101,101,101,010', P: '110,101,110,100,100',
  Q: '010,101,101,110,011', R: '110,101,110,101,101', S: '011,100,010,001,110', T: '111,010,010,010,010',
  U: '101,101,101,101,111', V: '101,101,101,101,010', W: '101,101,111,111,101', X: '101,101,010,101,101',
  Y: '101,101,010,010,010', Z: '111,001,010,100,111',
  0: '111,101,101,101,111', 1: '010,110,010,010,111', 2: '110,001,010,100,111', 3: '110,001,010,001,110',
  4: '101,101,111,001,001', 5: '111,100,110,001,110', 6: '011,100,111,101,111', 7: '111,001,010,010,010',
  8: '111,101,111,101,111', 9: '111,101,111,001,110',
  '.': '000,000,000,000,010', '-': '000,000,111,000,000', '/': '001,001,010,100,100', "'": '010,010,000,000,000',
  '!': '010,010,010,000,010', ':': '000,010,000,010,000', ',': '000,000,000,010,100', '$': '011,110,010,011,110', '?': '110,001,010,000,010', '+': '000,010,111,010,000',
};
const FONTS = { '5x7': { g: F57, w: 5, h: 7 }, '3x5': { g: F35, w: 3, h: 5 } };

/** Width in pixels of `text` in a pixel font (1 px spacing). */
export function pixelTextWidth(text, font = '5x7', scale = 1) {
  const f = FONTS[font];
  return Math.max(0, text.length * (f.w + 1) - 1) * scale;
}
/**
 * Draw `text` as deliberate pixel blocks. align: 'left' | 'center' | 'right' around x. y = top.
 * shadow: optional colour drawn 1 px down/right first (engraved / printed look).
 */
export function pixelText(g, text, x, y, color, { font = '5x7', scale = 1, align = 'left', shadow = null } = {}) {
  const f = FONTS[font];
  const w = pixelTextWidth(text, font, scale);
  let x0 = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const pass = (col, ox, oy) => {
    g.fillStyle = col;
    let cx = x0 + ox;
    for (const ch of text.toUpperCase()) {
      const glyph = f.g[ch] || f.g[ch.normalize('NFD')[0]]; // (the small font has no accents)
      if (glyph) {
        glyph.split(',').forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) if (row[rx] === '1') g.fillRect(cx + rx * scale, y + oy + ry * scale, scale, scale);
        });
      }
      cx += (f.w + 1) * scale;
    }
  };
  if (shadow) pass(shadow, scale, scale);
  pass(color, 0, 0);
  return w;
}

// ============================== layout (metres) ==============================
const PW = 0.26, PH = 0.96, PY = 1.26;          // faceplate size / centre
const P = 400;                                   // faceplate texture pixels per metre (2.5 mm pixels)
const BACK_T = 0.008, FACE_T = 0.008;            // backing frame + faceplate thickness
const FZ = BACK_T + FACE_T;                      // faceplate front surface
const DISP = { y: 1.575, w: 0.15, h: 0.075 };
const FLOOR_ROWS = [1.455, 1.385, 1.315];
const FLOOR_LABELS = [['20', '15'], ['10', '5'], ['2', '1']];
const DOOR_Y = 1.18, ALARM_Y = 1.075, KEY_Y = 0.975, GRILLE_Y = 0.94;
const FB = 0.036;                                // floor button size

const px = (x) => Math.round((x + PW / 2) * P);
const py = (y) => Math.round((PY + PH / 2 - y) * P);

// palette shades (all derived from the shared palette, no pure black / white)
const C = {
  steelDk: '#454a42', steel: css(PAL.steel), steelLt: '#6f7469', steelHi: '#858a7d',
  frame: '#2b2e28', ink: css(PAL.ink), rust: css(PAL.rust), rustDk: '#553522', rustLt: '#87593a',
  grime: '#3d3b30', amber: '#e3962f', amberLt: '#f2bd6a', amberDk: '#8a5418', amberBg: '#2a1c10',
  btn: '#8b8f82', btnLt: '#a4a798', btnDk: '#5d6157', ochre: '#b48a2c', ochreLt: '#cda24a', ochreDk: '#7a5c1c',
};

// ============================== textures ==============================
function faceplateTex() {
  const W = Math.round(PW * P), H = Math.round(PH * P); // 104 x 384
  return wordTex(W, H, (g) => {
    // vertical brushed bands, painted as deliberate 2–5 px columns in three steel tones
    const tones = [C.steel, C.steelDk, C.steel, C.steelLt, C.steel, C.steel, C.steelDk];
    let x = 0, k = 0;
    while (x < W) { const bw = 2 + ((k * 7) % 4); g.fillStyle = tones[k % tones.length]; g.fillRect(x, 0, bw, H); x += bw; k++; }
    // broad sheen bands (lighter 1/3 across, darker toward the right edge)
    g.fillStyle = 'rgba(160,168,150,0.10)'; g.fillRect(18, 0, 22, H);
    g.fillStyle = 'rgba(20,22,18,0.16)'; g.fillRect(W - 20, 0, 20, H);
    // grime building up toward the bottom: stepped bands, not noise
    [[H - 70, 0.08], [H - 48, 0.12], [H - 30, 0.18], [H - 14, 0.26]].forEach(([y, a]) => { g.fillStyle = `rgba(50,44,30,${a})`; g.fillRect(0, y, W, H - y); });
    // scratches: a few deliberate diagonal hairlines in the light tone
    g.fillStyle = C.steelHi;
    [[10, 300, 14, 1], [60, 250, 22, -1], [78, 120, 10, 1], [30, 210, 9, -1], [88, 330, 16, -1]].forEach(([sx, sy, len, d]) => {
      for (let i = 0; i < len; i++) g.fillRect(sx + i * d, sy + i, 1, 1);
    });
    // rust: blocks in the bottom corners and runs from the lower screws
    const rustBlob = (x0, y0, cells) => cells.forEach(([dx, dy, c]) => { g.fillStyle = c; g.fillRect(x0 + dx * 2, y0 + dy * 2, 2, 2); });
    const R = C.rust, Rd = C.rustDk, Rl = C.rustLt;
    rustBlob(3, H - 22, [[0, 0, R], [1, 0, Rd], [0, 1, Rd], [1, 1, R], [2, 1, R], [0, 2, R], [1, 2, Rl], [2, 2, Rd], [3, 2, R], [0, 3, Rd], [1, 3, R], [2, 3, R], [3, 3, Rd], [4, 3, R], [0, 4, R], [1, 4, Rd], [2, 4, R], [3, 4, R], [4, 4, Rd], [5, 4, R]]);
    rustBlob(W - 13, H - 18, [[3, 0, R], [4, 0, Rd], [2, 1, R], [3, 1, Rl], [4, 1, R], [1, 2, R], [2, 2, Rd], [3, 2, R], [4, 2, R], [0, 3, Rd], [1, 3, R], [2, 3, R], [3, 3, Rd], [4, 3, R]]);
    g.fillStyle = 'rgba(110,69,46,0.55)';
    [[7, 12, 22], [W - 8, 12, 14], [7, H - 40, 18], [W - 8, H - 40, 10]].forEach(([rx, ry, len]) => g.fillRect(rx, ry, 1, len));
    // bevel: 2 px light top/left, dark bottom/right
    g.fillStyle = C.steelHi; g.fillRect(0, 0, W, 2); g.fillRect(0, 0, 2, H);
    g.fillStyle = C.frame; g.fillRect(0, H - 2, W, 2); g.fillRect(W - 2, 0, 2, H);
    // screws: 3x3 pixel heads with a slot
    const screw = (sx, sy) => {
      g.fillStyle = C.frame; g.fillRect(sx - 2, sy - 2, 5, 5);
      g.fillStyle = C.btnLt; g.fillRect(sx - 1, sy - 1, 3, 3);
      g.fillStyle = C.steelDk; g.fillRect(sx - 1, sy, 3, 1);
    };
    screw(7, 7); screw(W - 8, 7); screw(7, H - 8); screw(W - 8, H - 8);
    // maker plate (engraved)
    const mY = py(1.705);
    g.fillStyle = C.steelDk; g.fillRect(12, mY - 6, W - 24, 12);
    g.fillStyle = C.steelHi; g.fillRect(12, mY + 6, W - 24, 1);
    g.fillStyle = C.frame; g.fillRect(12, mY - 6, W - 24, 1);
    pixelText(g, 'HARTWELL LIFT', W / 2, mY - 3, C.steelHi, { font: '3x5', align: 'center', shadow: C.frame });
    // engraved labels
    const lab = (t, x0, y0) => pixelText(g, t, px(x0), py(y0), C.ink, { font: '3x5', align: 'center', shadow: C.steelHi });
    lab(tr('OPEN', 'ABRIR'), -0.05, DOOR_Y - 0.03);
    lab(tr('CLOSE', 'CERRAR'), 0.05, DOOR_Y - 0.03);
    lab(tr('ALARM', 'ALARMA'), 0, ALARM_Y - 0.032);
    lab(tr('KEY', 'LLAVE'), -0.055, KEY_Y - 0.024);
    lab(tr('PHONE', 'TELEFONO'), 0.055, GRILLE_Y + 0.05);
    // emergency phone grille: 5x4 grid of pixel holes
    for (let r = -2; r <= 1; r++) for (let c = -2; c <= 2; c++) {
      const hx = px(0.055) + c * 4, hy = py(GRILLE_Y) + r * 4;
      g.fillStyle = C.ink; g.fillRect(hx, hy, 2, 2);
      g.fillStyle = C.steelHi; g.fillRect(hx, hy + 2, 2, 1);
    }
    // recessed floor-button field: darker panel with a 1 px inner shadow
    const fx0 = px(-0.085), fx1 = px(0.085), fy0 = py(1.495), fy1 = py(1.275);
    g.fillStyle = 'rgba(30,32,26,0.35)'; g.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    g.fillStyle = C.frame; g.fillRect(fx0, fy0, fx1 - fx0, 1); g.fillRect(fx0, fy0, 1, fy1 - fy0);
    g.fillStyle = C.steelHi; g.fillRect(fx0, fy1, fx1 - fx0, 1); g.fillRect(fx1, fy0, 1, fy1 - fy0 + 1);
    // braille dots beside the door buttons
    g.fillStyle = C.steelHi; [[0, 0], [2, 0], [0, 2], [2, 4]].forEach(([bx, by]) => g.fillRect(px(0.105) + bx, py(DOOR_Y + 0.01) + by, 1, 1));
    // expired inspection sticker (low, left)
    const sx = px(-0.11), sy = py(0.86);
    g.fillStyle = '#8f8a6c'; g.fillRect(sx, sy, 22, 14);
    g.fillStyle = '#6e1f18'; g.fillRect(sx, sy, 22, 4);
    pixelText(g, '1999', sx + 11, sy + 7, C.ink, { font: '3x5', align: 'center' });
  });
}

/** Square button face (16x16): bevelled metal with a pixel number, or amber when lit. */
function squareFaceTex(label, { lit = false, color = null, icon = null } = {}) {
  return canvasTex(16, 16, (g) => {
    const base = lit ? C.amber : color === 'ochre' ? C.ochre : C.btn;
    const lt = lit ? C.amberLt : color === 'ochre' ? C.ochreLt : C.btnLt;
    const dk = lit ? C.amberDk : color === 'ochre' ? C.ochreDk : C.btnDk;
    g.fillStyle = base; g.fillRect(0, 0, 16, 16);
    // stepped bevel: 2 rings of light (top/left) and shadow (bottom/right)
    g.fillStyle = lt; g.fillRect(0, 0, 16, 1); g.fillRect(0, 0, 1, 16); g.fillRect(1, 1, 14, 1); g.fillRect(1, 1, 1, 14);
    g.fillStyle = dk; g.fillRect(0, 15, 16, 1); g.fillRect(15, 0, 1, 16); g.fillRect(1, 14, 14, 1); g.fillRect(14, 1, 1, 14);
    if (icon === 'bell') {
      g.fillStyle = C.ink;
      [[7, 3, 2, 1], [6, 4, 4, 1], [5, 5, 6, 4], [4, 9, 8, 1], [3, 10, 10, 1], [7, 11, 2, 2]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    } else if (label) {
      const ink = lit ? '#4a2a0c' : C.ink;
      pixelText(g, label, 8, 5, ink, { font: '3x5', align: 'center', shadow: lit ? C.amberLt : C.btnLt });
    }
  });
}

/** Rectangular door button face (24x16) with a pixel pictogram: open = <|>, close = >|<. */
function doorFaceTex(kind) {
  return canvasTex(24, 16, (g) => {
    g.fillStyle = C.btn; g.fillRect(0, 0, 24, 16);
    g.fillStyle = C.btnLt; g.fillRect(0, 0, 24, 1); g.fillRect(0, 0, 1, 16); g.fillRect(1, 1, 22, 1);
    g.fillStyle = C.btnDk; g.fillRect(0, 15, 24, 1); g.fillRect(23, 0, 1, 16); g.fillRect(1, 14, 22, 1);
    g.fillStyle = C.ink;
    g.fillRect(11, 4, 2, 8); // the door split bar
    const tri = (x, dir) => { for (let i = 0; i < 4; i++) g.fillRect(dir > 0 ? x + i : x - i, 4 + i, 1, 8 - i * 2); };
    if (kind === 'open') { tri(9, -1); tri(14, 1); } else { tri(5, 1); tri(18, -1); }
  });
}

// ============================== geometry helpers ==============================
const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x, y, z) { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b; }
/** Raised frame of 4 strips around a w×h opening: real low-poly relief around wells, display, etc. */
function frameStrips(group, m, w, h, t, depth, x, y, z) {
  group.add(box(m, w + 2 * t, t, depth, x, y + h / 2 + t / 2, z));
  group.add(box(m, w + 2 * t, t, depth, x, y - h / 2 - t / 2, z));
  group.add(box(m, t, h, depth, x - w / 2 - t / 2, y, z));
  group.add(box(m, t, h, depth, x + w / 2 + t / 2, y, z));
}

// ============================== build ==============================
export function buildPanel() {
  const cp = new THREE.Group();
  const frameM = mat({ color: 0x2b2e28, metal: true });       // dark steel frame / well rims
  const sideM = mat({ color: PAL.steel, metal: true });
  const faceM = mat({ map: faceplateTex(), metal: true });

  // backing frame (proud of the wall) + faceplate with its own thickness: two stepped layers of relief
  cp.add(box(frameM, PW + 0.024, PH + 0.024, BACK_T, 0, PY, BACK_T / 2));
  const plateGeo = new THREE.BoxGeometry(PW, PH, FACE_T);
  plateGeo.clearGroups(); plateGeo.addGroup(0, 24, 0); plateGeo.addGroup(24, 6, 1); // sides + painted face (back hidden)
  const plate = new THREE.Mesh(plateGeo, [sideM, faceM]);
  plate.position.set(0, PY, BACK_T + FACE_T / 2);
  cp.add(plate);

  // ---- display: recessed amber pixel screen inside a raised bezel ----
  frameStrips(cp, frameM, DISP.w, DISP.h, 0.008, 0.008, 0, DISP.y, FZ + 0.004);
  const dispTex = canvasTex(32, 16, () => {});
  const dg = dispTex.image.getContext('2d'); dg.imageSmoothingEnabled = false;
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(DISP.w, DISP.h), flat({ map: dispTex }));
  disp.position.set(0, DISP.y, FZ + 0.0015); cp.add(disp);
  let streak = 1, now = [20, ''];
  /** The streak, x2 .. x5, small under the arrow (score.js). */
  function setStreak(m) { if (m === streak) return; streak = m; setDisplay(...now); }
  function setDisplay(n, arrow = '') {
    now = [n, arrow];
    dg.fillStyle = C.amberBg; dg.fillRect(0, 0, 32, 16);
    // faint "unlit" dot grid so it reads as a dot-matrix display
    dg.fillStyle = '#35241a'; for (let y = 1; y < 16; y += 2) for (let x = 1; x < 32; x += 2) dg.fillRect(x, y, 1, 1);
    const txt = String(n).padStart(2, '0');
    // soft glow pass (darker amber, offset) then the bright core
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) pixelText(dg, txt, 21 + ox, 4 + oy, C.amberDk, { align: 'center' });
    pixelText(dg, txt, 21, 4, C.amberLt, { align: 'center' });
    if (arrow) {
      const down = arrow !== '▲';
      dg.fillStyle = C.amber;
      for (let i = 0; i < 4; i++) {
        const w = down ? 7 - i * 2 : 1 + i * 2;
        dg.fillRect(5 - Math.floor(w / 2), 6 + i, w, 1);
      }
    }
    if (streak > 1) pixelText(dg, 'x' + streak, 1, 11, '#ff6a3a', { font: '3x5' });
    dispTex.needsUpdate = true;
  }
  setDisplay(20);

  // ---- buttons ----
  const buttons = {};
  const pressables = [];
  const btnSideMat = mat({ color: 0x6b6f64, metal: true });
  /** A square or rectangular button: dark well rim + a protruding box button with a painted face. */
  function button(name, x, y, w, h, faceMat) {
    frameStrips(cp, frameM, w + 0.006, h + 0.006, 0.005, 0.006, x, y, FZ + 0.003);
    // 2 draw groups instead of 6: the four sides (one shared material) + the painted face; the back is never seen
    const geo = new THREE.BoxGeometry(w, h, 0.01);
    geo.clearGroups(); geo.addGroup(0, 24, 0); geo.addGroup(24, 6, 1);
    const btn = new THREE.Mesh(geo, [btnSideMat, faceMat]);
    const rest = FZ + 0.005;
    btn.position.set(x, y, rest);
    cp.add(btn);
    buttons[name] = { btn, rest, faceMat };
    pressables.push(btn);
    return btn;
  }
  FLOOR_ROWS.forEach((y, r) => FLOOR_LABELS[r].forEach((label, c) => {
    const lit = label === '1';
    button('floor' + label, c ? 0.045 : -0.045, y, FB, FB, mat({ map: squareFaceTex(label, { lit }), emissive: lit ? 0x3a2008 : 0x000000 }));
  }));
  button('open', -0.05, DOOR_Y, 0.06, 0.04, mat({ map: doorFaceTex('open') }));
  const closeFaceMat = mat({ map: doorFaceTex('close'), emissive: 0x000000 });
  button('close', 0.05, DOOR_Y, 0.06, 0.04, closeFaceMat);
  button('alarm', 0, ALARM_Y, 0.04, 0.04, mat({ map: squareFaceTex('', { color: 'ochre', icon: 'bell' }) }));

  // ---- key switch: hexagonal lock cylinder + brass key ----
  const key = new THREE.Group(); key.position.set(-0.055, KEY_Y, FZ); cp.add(key);
  const kGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.008, 6); kGeo.rotateX(Math.PI / 2);
  const lock = new THREE.Mesh(kGeo, mat({ color: 0x777b6f, metal: true })); lock.position.z = 0.004; key.add(lock);
  const keyBlade = box(mat({ color: 0x9c7a34 }), 0.005, 0.02, 0.016, 0, 0, 0.016); keyBlade.rotation.z = -0.6; key.add(keyBlade);

  // ---- grille: small raised speaker frame ----
  frameStrips(cp, frameM, 0.05, 0.04, 0.004, 0.004, 0.055, GRILLE_Y - 0.002, FZ + 0.002);

  // generous invisible hit box for VR pointing / poking at CLOSE
  const closeHit = box(new THREE.MeshBasicMaterial({ visible: false }), 0.13, 0.1, 0.12, 0.05, DOOR_Y, 0.05);
  closeHit.userData.action = 'close';
  cp.add(closeHit);

  const timers = new Map();
  return {
    group: cp, closeHit,
    setDisplay, setStreak,
    setHover(on) { closeFaceMat.emissive.setHex(on ? 0x5a3a14 : 0x000000); },
    press(action) {
      const b = buttons[action] || buttons.close;
      b.btn.position.z = b.rest - 0.006; // pushes into its well
      clearTimeout(timers.get(b));
      timers.set(b, setTimeout(() => { b.btn.position.z = b.rest; }, 160));
    },
  };
}
