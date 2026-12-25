// Signage inside the cabin — hand-painted pixel plates in the shared matte palette, with low-poly relief.
// Elevator-local coordinates (= world while the cabin sits at y=0).
// Front wall inner surface z≈-0.97, side walls x=±1.0, back wall z≈+1.0, ceiling 2.4.
import { CABIN } from '../room.js';
import * as THREE from 'three';
import { mat, wordTex, canvasTex, PAL, css } from '../psx.js';
import { tr } from '../platform.js';
import { pixelText, pixelTextWidth } from './panel.js';

const FRONT = -0.97, SIDE = CABIN.x, BACK = CABIN.back;

const C = {
  enamel: '#c4bc9c', enamelLt: '#d2cbad', enamelDk: '#a49c7e', beige: css(PAL.beige), wall: css(PAL.wallUpper),
  red: '#6e1f18', redLt: '#8a2c22', ink: css(PAL.ink), inkSoft: '#3a3528',
  rust: css(PAL.rust), rustDk: '#553522', rustLt: '#87593a',
  steel: css(PAL.steel), steelLt: '#858a7d', steelDk: '#454a42',
  paper: '#cdc6a8', paperDk: '#aaa284', tape: 'rgba(196,188,150,0.75)', scratch: '#8f9384',
};

const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x, y, z) { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b; }

/** Lit pixel plate (a quad), nudged toward the viewer in depth so it never fights the wall behind it. */
function plate(tex, w, h, opts = {}) {
  const m = mat({ map: tex, transparent: !!opts.transparent, alphaTest: opts.transparent ? 0.1 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
/** Raised frame around a plate (4 strips): real relief instead of a flat sticker. */
function frame(group, m, w, h, t, depth, x, y, z, rotY = 0) {
  const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = rotY;
  f.add(box(m, w + 2 * t, t, depth, 0, h / 2 + t / 2, 0));
  f.add(box(m, w + 2 * t, t, depth, 0, -h / 2 - t / 2, 0));
  f.add(box(m, t, h, depth, -w / 2 - t / 2, 0, 0));
  f.add(box(m, t, h, depth, w / 2 + t / 2, 0, 0));
  group.add(f);
  return f;
}
/** Stepped edge shading: light 1px top/left, dark bottom/right. */
function bevel(g, w, h, lt, dk) {
  g.fillStyle = lt; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
  g.fillStyle = dk; g.fillRect(0, h - 1, w, 1); g.fillRect(w - 1, 0, 1, h);
}
/** A rust/chip blob painted as 1px cells from a little stencil (deliberate, not noise). */
function rustAt(g, x, y, cells) {
  const cols = [C.rust, C.rustDk, C.rustLt];
  cells.forEach(([dx, dy, k]) => { g.fillStyle = cols[k || 0]; g.fillRect(x + dx, y + dy, 1, 1); });
}
const CHIP = [[0, 0], [1, 0, 1], [0, 1, 1], [1, 1], [2, 1, 2], [0, 2], [1, 2, 1], [2, 2], [3, 2, 1], [1, 3], [2, 3, 1]];
/** Pixel warning triangle (9 wide, 8 tall). */
function warnTri(g, x, y) {
  g.fillStyle = C.red;
  for (let i = 0; i < 8; i++) g.fillRect(x + 4 - Math.floor(i / 2), y + i, 1 + Math.floor(i / 2) * 2, 1);
  g.fillStyle = C.enamelLt; g.fillRect(x + 4, y + 3, 1, 2); g.fillRect(x + 4, y + 6, 1, 1);
}

export function buildSigns() {
  const g = new THREE.Group();
  const steelM = mat({ color: PAL.steel, metal: true });
  const darkM = mat({ color: 0x2b2e28, metal: true });

  // ---------------- 1. main warning plate above the door ----------------
  // 160x28 px on a 0.86 x 0.15 m plate: ~5.4 mm pixels, 5x7 letters ~3.8 cm tall (legible at the door).
  const mainTex = wordTex(160, 28, (x, w, h) => {
    x.fillStyle = C.enamel; x.fillRect(0, 0, w, h);
    x.fillStyle = C.enamelLt; x.fillRect(2, 2, w - 4, 6);            // baked light band toward the top
    x.fillStyle = C.enamelDk; x.fillRect(2, h - 6, w - 4, 4);         // shadow toward the bottom
    // red border band with an inner light line
    x.fillStyle = C.red; x.fillRect(1, 1, w - 2, 1); x.fillRect(1, h - 2, w - 2, 1); x.fillRect(1, 1, 1, h - 2); x.fillRect(w - 2, 1, 1, h - 2);
    warnTri(x, 6, 10); warnTri(x, w - 15, 10);
    pixelText(x, tr('CLOSE THE DOOR', 'CIERRA LA PUERTA'), w / 2, 4, C.red, { align: 'center', shadow: C.enamelDk });
    pixelText(x, tr("IF THEY AREN'T HUMAN", 'SI NO ES HUMANO'), w / 2, 15, C.red, { align: 'center', shadow: C.enamelDk });
    // chips in the enamel + rust creeping from the corners and screws
    rustAt(x, 3, 3, CHIP); rustAt(x, w - 7, h - 6, CHIP); rustAt(x, w - 30, 2, [[0, 0], [1, 0, 1], [1, 1]]);
    x.fillStyle = 'rgba(110,69,46,0.6)'; x.fillRect(4, 7, 1, 6); x.fillRect(w - 5, 6, 1, 9);
    // a dried smear across the end of the text
    x.fillStyle = 'rgba(90,22,16,0.55)'; [[118, 18, 7, 2], [121, 20, 6, 3], [124, 23, 2, 3]].forEach(([a, b, c, d]) => x.fillRect(a, b, c, d));
    bevel(x, w, h, C.enamelLt, C.enamelDk);
  });
  const mainW = 0.86, mainH = 0.15, mainY = 2.25;
  g.add(box(darkM, mainW + 0.02, mainH + 0.02, 0.008, 0, mainY, FRONT + 0.004)); // backing
  frame(g, steelM, mainW, mainH, 0.012, 0.016, 0, mainY, FRONT + 0.008);          // raised steel bezel
  const main = plate(mainTex, mainW, mainH);
  main.position.set(0, mainY, FRONT + 0.0085);
  g.add(main);
  // hex screw heads on the bezel corners
  const screwGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6); screwGeo.rotateX(Math.PI / 2);
  const screwM = mat({ color: 0x777b6f, metal: true });
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy]) => {
    const s = new THREE.Mesh(screwGeo, screwM);
    s.position.set(sx * (mainW / 2 + 0.006), mainY + sy * (mainH / 2 + 0.006), FRONT + 0.018);
    g.add(s);
  });

  // ---------------- 2. capacity plate (front wall, left of the door) ----------------
  const capTex = wordTex(64, 32, (x, w, h) => {
    x.fillStyle = C.steel; x.fillRect(0, 0, w, h);
    x.fillStyle = C.steelLt; x.fillRect(2, 2, w - 4, 2);
    x.fillStyle = C.steelDk; x.fillRect(2, h - 4, w - 4, 2);
    pixelText(x, tr('MAX 8 PERSONS', 'MAX 8 PERSONAS'), w / 2, 5, C.ink, { font: '3x5', align: 'center', shadow: C.steelLt });
    pixelText(x, '630 KG', w / 2, 13, C.ink, { align: 'center', shadow: C.steelLt });
    pixelText(x, tr('LIFT NO.2', 'ELEVADOR 2'), w / 2, 24, C.steelDk, { font: '3x5', align: 'center' });
    rustAt(x, 1, h - 5, CHIP);
    x.fillStyle = C.ink; [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]].forEach(([a, b]) => x.fillRect(a, b, 1, 1)); // rivets
    bevel(x, w, h, C.steelLt, C.ink);
  });
  g.add(box(darkM, 0.205, 0.105, 0.004, -0.78, 1.55, FRONT + 0.002));
  const cap = plate(capTex, 0.2, 0.1);
  cap.position.set(-0.78, 1.55, FRONT + 0.0045);
  g.add(cap);

  // ---------------- 3. emergency placard (front wall, under the capacity plate) ----------------
  const emTex = wordTex(56, 84, (x, w, h) => {
    x.fillStyle = C.paper; x.fillRect(0, 0, w, h);
    x.fillStyle = C.red; x.fillRect(0, 0, w, 15);
    pixelText(x, tr('IN CASE OF', 'EN CASO DE'), w / 2, 2, C.enamelLt, { font: '3x5', align: 'center' });
    pixelText(x, tr('EMERGENCY', 'EMERGENCIA'), w / 2, 8, C.enamelLt, { font: '3x5', align: 'center' });
    tr(['1 PRESS ALARM', '2 USE PHONE', '3 STAY CALM', '4 DO NOT PRY', '  THE DOORS', '5 WAIT'], ['1 USE ALARMA', '2 LLAME', '3 CALMA', '4 NO FUERCE', '  LA PUERTA', '5 ESPERE']).forEach((l, i) => {
      pixelText(x, l, 3, 19 + i * 8, C.inkSoft, { font: '3x5' });
    });
    // someone added a line in red marker
    pixelText(x, tr('6 NEVER', '6 NUNCA'), 3, 68, C.redLt, { font: '3x5' });
    pixelText(x, tr('  LOOK BACK', '  VOLTEE'), 3, 75, C.redLt, { font: '3x5' });
    x.fillStyle = C.paperDk; x.fillRect(0, h - 2, w, 2); x.fillRect(w - 2, 0, 2, h);
    rustAt(x, w - 6, h - 6, CHIP);
  });
  const em = plate(emTex, 0.17, 0.255);
  em.position.set(-0.78, 1.25, FRONT + 0.004);
  em.rotation.z = 0.015;
  g.add(em);

  // ---------------- 4. inspection certificate (left wall, in a raised frame) ----------------
  const certTex = wordTex(96, 64, (x, w, h) => {
    x.fillStyle = C.paper; x.fillRect(0, 0, w, h);
    x.fillStyle = C.paperDk; for (let i = 2; i < w - 2; i += 2) { x.fillRect(i, 2, 1, 1); x.fillRect(i, h - 3, 1, 1); } // dotted border
    pixelText(x, tr('CERTIFICATE', 'CERTIFICADO'), w / 2, 5, C.inkSoft, { align: 'center' });
    pixelText(x, tr('OF INSPECTION', 'DE INSPECCION'), w / 2, 14, C.inkSoft, { font: '3x5', align: 'center' });
    pixelText(x, tr('SAFE FOR', 'APTO PARA'), w / 2, 23, C.inkSoft, { font: '3x5', align: 'center' });
    pixelText(x, tr('PASSENGER USE', 'PASAJEROS'), w / 2, 29, C.inkSoft, { font: '3x5', align: 'center' });
    pixelText(x, tr('EXP 10/31/99', 'VENCE 31/10/99'), 6, 41, C.inkSoft, { font: '3x5' });
    // scribbled signature
    x.fillStyle = C.inkSoft; [[6, 53], [7, 52], [8, 51], [9, 52], [10, 53], [11, 52], [12, 50], [13, 51], [14, 53], [15, 52], [16, 51], [17, 52], [18, 53]].forEach(([a, b]) => x.fillRect(a, b, 1, 1));
    // red "NOT SAFE" stamp in a box
    const sx = 54, sy = 43, sw = pixelTextWidth(tr('NOT SAFE', 'NO APTO'), '3x5') + 6;
    x.fillStyle = C.redLt; x.fillRect(sx, sy, sw, 1); x.fillRect(sx, sy + 10, sw, 1); x.fillRect(sx, sy, 1, 11); x.fillRect(sx + sw - 1, sy, 1, 11);
    pixelText(x, tr('NOT SAFE', 'NO APTO'), sx + 3, sy + 3, C.redLt, { font: '3x5' });
  });
  const frameM = mat({ color: 0x4a2f1e }); // dark wood frame
  g.add(box(frameM, 0.008, 0.23, 0.33, -SIDE + 0.004, 1.55, 0.25));                // backboard
  frame(g, frameM, 0.3, 0.2, 0.014, 0.014, -SIDE + 0.008, 1.55, 0.25, Math.PI / 2); // raised moulding
  const cert = plate(certTex, 0.3, 0.2);
  cert.rotation.y = Math.PI / 2;
  cert.position.set(-SIDE + 0.0095, 1.55, 0.25);
  g.add(cert);

  // ---------------- 6. scratched tally marks (back wall, low) ----------------
  const tallyTex = wordTex(96, 48, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.fillStyle = C.scratch;
    // groups of five: four strokes + a diagonal
    for (let grp = 0; grp < 6; grp++) {
      const gx = 4 + grp * 15, gy = 4 + (grp % 2);
      for (let i = 0; i < 4; i++) x.fillRect(gx + i * 3, gy, 1, 12);
      for (let i = 0; i < 12; i++) x.fillRect(gx - 1 + Math.floor(i * 12 / 12), gy + 11 - i, 1, 1);
    }
    // a seventh, unfinished group on the next row
    for (let i = 0; i < 3; i++) x.fillRect(4 + i * 3, 19, 1, 9);
    pixelText(x, tr('FLOORS DONE.', 'PISOS VAN.'), 18, 21, C.scratch, { font: '3x5' });
    pixelText(x, tr('STILL GOING DOWN', 'Y SIGUE BAJANDO'), 4, 33, C.scratch, { font: '3x5' });
  });
  const tally = plate(tallyTex, 0.36, 0.18, { transparent: true });
  tally.rotation.y = Math.PI;
  tally.position.set(0.35, 0.62, BACK - 0.004);
  g.add(tally);

  return { group: g };
}
