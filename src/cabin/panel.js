// Elevator control panel (brushed stainless, slightly grimy, 90s/2000s). Local origin: on the front wall
// surface, x = 0 is the panel centre line; the panel faces +Z (into the cabin). y = height from the floor.
// API: buildPanel() -> { group, closeHit, setDisplay(n, arrow), setHover(on), press(action) }
import * as THREE from 'three';
import { mat, flat, canvasTex, makeRng } from '../psx.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x, y, z) { const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b; }

// ---- layout (metres) ----
const PW = 0.26, PH = 0.96, PY = 1.26;          // faceplate size / centre
const PX = 1000;                                 // texture pixels per metre
const T = 0.012;                                 // faceplate thickness (front face at z = T)
const DISP = { y: 1.575, w: 0.15, h: 0.082 };
const FLOOR_ROWS = [1.455, 1.385, 1.315];
const FLOOR_LABELS = [['20', '15'], ['10', '5'], ['2', '1']];
const DOOR_Y = 1.18, ALARM_Y = 1.075, KEY_Y = 0.975, GRILLE_Y = 0.94;
const BTN_R = 0.024;

/** faceplate-local metres -> canvas pixels */
const cx = (x) => (x + PW / 2) * PX;
const cy = (y) => (PY + PH / 2 - y) * PX;

function stainlessFace() {
  return canvasTex(Math.round(PW * PX), Math.round(PH * PX), (g, w, h) => {
    const rng = makeRng(42);
    // base brushed steel
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const row = (rng() - 0.5) * 18;            // horizontal brushing: per-row tone
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const band = Math.sin(x / w * Math.PI * 2.2 + 0.6) * 10; // soft sheen
        const n = row + band + (rng() - 0.5) * 10 + 150;
        img.data[i] = n; img.data[i + 1] = n + 1; img.data[i + 2] = n + 4; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // grime toward the edges / bottom
    const edge = g.createLinearGradient(0, 0, 0, h);
    edge.addColorStop(0, 'rgba(40,32,20,0.18)'); edge.addColorStop(0.15, 'rgba(0,0,0,0)');
    edge.addColorStop(0.8, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(45,35,20,0.35)');
    g.fillStyle = edge; g.fillRect(0, 0, w, h);
    // bevel
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, h - 3, w, 3); g.fillRect(w - 3, 0, 3, h);
    // screws
    const screw = (x, y) => {
      g.fillStyle = '#5c5e62'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
      g.fillStyle = '#b4b6ba'; g.beginPath(); g.arc(x - 1, y - 1, 5.5, 0, 7); g.fill();
      g.strokeStyle = '#3a3b3e'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y + 2); g.lineTo(x + 4, y - 2); g.stroke();
    };
    screw(16, 16); screw(w - 16, 16); screw(16, h - 16); screw(w - 16, h - 16);
    // engraved maker plate
    const mpY = cy(1.705);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(28, mpY - 18, w - 56, 36);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.strokeRect(28, mpY - 18, w - 56, 36);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(29, mpY + 17, w - 58, 1);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#2a2a2c'; g.font = 'bold 15px "Arial Black", Arial, sans-serif';
    g.fillText('HARTWELL LIFT CO.', w / 2, mpY - 5);
    g.font = 'bold 10px Arial, sans-serif'; g.fillText('8 PERSONS  ·  630 KG', w / 2, mpY + 10);
    // display recess outline
    g.fillStyle = '#1b1b1d';
    g.fillRect(cx(-DISP.w / 2) - 8, cy(DISP.y + DISP.h / 2) - 8, DISP.w * PX + 16, DISP.h * PX + 16);
    // engraved group frames
    const frame = (y0, y1) => {
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(24, cy(y0), w - 48, cy(y1) - cy(y0));
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.strokeRect(26, cy(y0) + 2, w - 48, cy(y1) - cy(y0));
    };
    frame(1.495, 1.275); frame(1.225, 1.135);
    // braille dots beside each floor button
    g.fillStyle = 'rgba(70,70,74,0.9)';
    FLOOR_ROWS.forEach((y) => [-1, 1].forEach((s) => {
      const bx = cx(s * 0.045) + (s < 0 ? -40 : 32);
      for (let k = 0; k < 4; k++) if ((k * 7 + y * 100) % 3 > 0.8) { g.beginPath(); g.arc(bx + (k % 2) * 6, cy(y) - 6 + Math.floor(k / 2) * 6, 2, 0, 7); g.fill(); }
    }));
    // labels
    g.fillStyle = '#26272a'; g.font = 'bold 12px Arial, sans-serif';
    g.fillText('OPEN', cx(-0.05), cy(DOOR_Y - 0.037));
    g.fillText('CLOSE', cx(0.05), cy(DOOR_Y - 0.037));
    g.fillText('ALARM', cx(0), cy(ALARM_Y - 0.04));
    g.font = 'bold 10px Arial, sans-serif';
    g.fillText('INDEPENDENT', cx(-0.055), cy(KEY_Y - 0.036));
    g.fillText('EMERGENCY', cx(0.055), cy(GRILLE_Y + 0.05));
    g.fillText('PHONE', cx(0.055), cy(GRILLE_Y - 0.05));
    // key switch escutcheon
    g.fillStyle = '#4a4b4e'; g.beginPath(); g.arc(cx(-0.055), cy(KEY_Y), 20, 0, 7); g.fill();
    g.fillStyle = '#9a9ca0'; g.beginPath(); g.arc(cx(-0.055), cy(KEY_Y), 16, 0, 7); g.fill();
    g.fillStyle = '#26272a'; g.font = 'bold 9px Arial'; g.fillText('OFF', cx(-0.055) - 26, cy(KEY_Y) - 16); g.fillText('ON', cx(-0.055) + 24, cy(KEY_Y) - 16);
    // phone speaker grille
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
      if (r * r + c * c > 11) continue;
      g.fillStyle = '#141416'; g.beginPath(); g.arc(cx(0.055) + c * 9, cy(GRILLE_Y) + r * 9, 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(cx(0.055) + c * 9 - 2, cy(GRILLE_Y) + r * 9 + 3, 4, 1);
    }
    // inspection sticker
    const isY = cy(0.83);
    g.fillStyle = '#d8cfa8'; g.fillRect(48, isY - 22, w - 96, 44);
    g.strokeStyle = '#8a1a1a'; g.lineWidth = 2; g.strokeRect(51, isY - 19, w - 102, 38);
    g.fillStyle = '#4a1010'; g.font = 'bold 10px Arial'; g.fillText('CERTIFICATE OF INSPECTION', w / 2, isY - 8);
    g.fillStyle = '#333'; g.font = '9px Arial'; g.fillText('EXPIRES  03 / 1998', w / 2, isY + 8);
    g.fillStyle = 'rgba(90,60,20,0.35)'; g.fillRect(48, isY + 10, w - 96, 12); // water damage
    // fingerprint smudges around the buttons, scratches
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(60,50,40,${0.04 + rng() * 0.06})`;
      g.beginPath(); g.ellipse(cx((rng() - 0.5) * 0.18), cy(1.05 + rng() * 0.45), 4 + rng() * 9, 3 + rng() * 6, rng() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const x = rng() * w, y = rng() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 50, y + (rng() - 0.5) * 12); g.stroke(); }
  });
}

/** Round mushroom button face: convex shading + printed number, optional lit ring. */
function roundFaceTex(label, { lit = false, color = null, icon = null } = {}) {
  return canvasTex(64, 64, (g, w, h) => {
    const c = w / 2;
    g.clearRect(0, 0, w, h);
    if (lit) { // glowing amber ring
      g.fillStyle = '#ff9a2a'; g.beginPath(); g.arc(c, c, 32, 0, 7); g.fill();
      g.fillStyle = '#ffd08a'; g.beginPath(); g.arc(c, c, 29, 0, 7); g.fill();
    } else {
      g.fillStyle = '#3c3d40'; g.beginPath(); g.arc(c, c, 32, 0, 7); g.fill();
    }
    const grad = g.createRadialGradient(c - 8, c - 10, 2, c, c, 27);
    if (color) { grad.addColorStop(0, '#fff2a0'); grad.addColorStop(0.6, color); grad.addColorStop(1, '#8a6a10'); }
    else { grad.addColorStop(0, '#f2f2ee'); grad.addColorStop(0.55, '#c4c4bf'); grad.addColorStop(1, '#7c7c78'); }
    g.fillStyle = grad; g.beginPath(); g.arc(c, c, 26, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.5; g.beginPath(); g.arc(c, c, 26, 0, 7); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (icon === 'bell') {
      g.fillStyle = '#2a2008';
      g.beginPath(); g.moveTo(c - 13, c + 9); g.quadraticCurveTo(c - 11, c - 15, c, c - 15); g.quadraticCurveTo(c + 11, c - 15, c + 13, c + 9); g.closePath(); g.fill();
      g.fillRect(c - 15, c + 8, 30, 4); g.beginPath(); g.arc(c, c + 14, 4, 0, 7); g.fill();
    } else {
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = 'bold 26px Arial, sans-serif'; g.fillText(label, c + 1, c + 2);
      g.fillStyle = '#1c1c1e'; g.fillText(label, c, c + 1);
    }
  });
}

/** Rectangular door button face with a pictogram. */
function doorFaceTex(kind) {
  return canvasTex(96, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ececea'); grad.addColorStop(0.5, '#c2c2bd'); grad.addColorStop(1, '#8a8a86');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.fillStyle = '#1c1c1e';
    const m = w / 2, y = h / 2;
    g.fillRect(m - 2, y - 18, 4, 36); // centre line
    const tri = (tx, dir) => { g.beginPath(); g.moveTo(tx, y); g.lineTo(tx - dir * 16, y - 13); g.lineTo(tx - dir * 16, y + 13); g.closePath(); g.fill(); };
    if (kind === 'open') { tri(m - 30, -1); tri(m + 30, 1); }      // ◀ | ▶
    else { tri(m - 6, 1); tri(m + 6, -1); }                         // ▶ | ◀
  });
}

export function buildPanel() {
  const cp = new THREE.Group();

  // ---- faceplate (stainless front, dark edges) ----
  const faceMat = mat({ map: stainlessFace() });
  const edgeMat = mat({ color: 0x55575b });
  const plate = new THREE.Mesh(BOX, [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, edgeMat]);
  plate.scale.set(PW, PH, T); plate.position.set(0, PY, T / 2);
  cp.add(plate);

  // ---- floor display: recessed, amber dot-matrix that glows ----
  const DW = 150, DH = 82;
  const dispCanvas = document.createElement('canvas'); dispCanvas.width = DW; dispCanvas.height = DH;
  const dispTex = new THREE.CanvasTexture(dispCanvas);
  dispTex.magFilter = THREE.LinearFilter; dispTex.minFilter = THREE.LinearFilter; dispTex.generateMipmaps = false;
  dispTex.colorSpace = THREE.SRGBColorSpace;
  cp.add(box(mat({ color: 0x141416 }), DISP.w + 0.012, DISP.h + 0.012, 0.004, 0, DISP.y, T + 0.001)); // bezel
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(DISP.w, DISP.h), flat({ map: dispTex }));
  disp.position.set(0, DISP.y, T + 0.0048); cp.add(disp);
  // glass glare strip
  const glare = new THREE.Mesh(new THREE.PlaneGeometry(DISP.w, DISP.h * 0.35),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.05, depthWrite: false }));
  glare.position.set(0, DISP.y + DISP.h * 0.28, T + 0.006); cp.add(glare);

  const grid = document.createElement('canvas'); grid.width = 30; grid.height = 15;
  const gx = grid.getContext('2d', { willReadFrequently: true });
  function setDisplay(n, arrow = '') {
    // rasterise the text at 30x15 cells, then draw each cell as a glowing amber dot
    gx.clearRect(0, 0, 30, 15);
    gx.fillStyle = '#fff'; gx.font = 'bold 14px Arial, sans-serif'; gx.textAlign = 'center'; gx.textBaseline = 'middle';
    gx.fillText(String(n).padStart(2, '0'), 19, 8);
    if (arrow === '▼' || arrow === '▲') {
      gx.beginPath();
      if (arrow === '▼') { gx.moveTo(1, 4); gx.lineTo(9, 4); gx.lineTo(5, 11); } else { gx.moveTo(1, 11); gx.lineTo(9, 11); gx.lineTo(5, 4); }
      gx.closePath(); gx.fill();
    }
    const on = gx.getImageData(0, 0, 30, 15).data;
    const x = dispCanvas.getContext('2d');
    x.fillStyle = '#0d0603'; x.fillRect(0, 0, DW, DH);
    const cw = DW / 30, ch = DH / 15;
    for (let j = 0; j < 15; j++) for (let i = 0; i < 30; i++) {
      const lit = on[(j * 30 + i) * 4 + 3] > 100;
      const px = i * cw + cw / 2, py = j * ch + ch / 2;
      if (lit) {
        x.shadowColor = '#ff6a00'; x.shadowBlur = 6; x.fillStyle = '#ffb040';
      } else { x.shadowBlur = 0; x.fillStyle = '#2a1206'; }
      x.beginPath(); x.arc(px, py, cw * 0.36, 0, 7); x.fill();
    }
    x.shadowBlur = 0;
    dispTex.needsUpdate = true;
  }
  setDisplay(20);

  // ---- buttons ----
  const rimGeo = new THREE.CylinderGeometry(BTN_R * 1.2, BTN_R * 1.28, 0.006, 20); rimGeo.rotateX(Math.PI / 2); // axis -> Z
  const capGeo = new THREE.CylinderGeometry(BTN_R, BTN_R, 0.008, 20); capGeo.rotateX(Math.PI / 2);
  const faceGeo = new THREE.CircleGeometry(BTN_R * 1.04, 20);                       // faces +Z, into the cabin
  const rimMat = mat({ color: 0x6a6c70 });
  const capMat = mat({ color: 0xa8a8a4 });
  const buttons = {};
  function roundButton(name, x, y, faceMat) {
    const holder = new THREE.Group(); holder.position.set(x, y, T); cp.add(holder);
    const rim = new THREE.Mesh(rimGeo, rimMat); rim.position.z = 0.003; holder.add(rim);
    const btn = new THREE.Group(); holder.add(btn);
    const cap = new THREE.Mesh(capGeo, capMat); cap.position.z = 0.007; btn.add(cap);
    const face = new THREE.Mesh(faceGeo, faceMat); face.position.z = 0.0125; btn.add(face);
    buttons[name] = { btn, rest: 0 };
    return { holder, btn, face };
  }
  FLOOR_ROWS.forEach((y, r) => FLOOR_LABELS[r].forEach((label, c) => {
    const lit = label === '1';
    const fm = lit ? flat({ map: roundFaceTex(label, { lit: true }) }) : mat({ map: roundFaceTex(label) });
    roundButton(label, c ? 0.045 : -0.045, y, fm);
  }));
  roundButton('alarm', 0, ALARM_Y, mat({ map: roundFaceTex('', { color: '#e8b820', icon: 'bell' }) }));

  // rectangular door buttons
  const dbGeo = new THREE.BoxGeometry(0.074, 0.046, 0.008);
  const dbFaceGeo = new THREE.PlaneGeometry(0.07, 0.042);
  const dbBodyMat = mat({ color: 0x8e8e8a });
  let closeFaceMat = null;
  for (const [kind, x] of [['open', -0.05], ['close', 0.05]]) {
    const holder = new THREE.Group(); holder.position.set(x, DOOR_Y, T); cp.add(holder);
    holder.add(box(rimMat, 0.082, 0.054, 0.004, 0, 0, 0.002)); // bezel
    const btn = new THREE.Group(); holder.add(btn);
    const body = new THREE.Mesh(dbGeo, dbBodyMat); body.position.z = 0.006; btn.add(body);
    const fm = mat({ map: doorFaceTex(kind), emissive: 0x000000 });
    if (kind === 'close') closeFaceMat = fm;
    const face = new THREE.Mesh(dbFaceGeo, fm); face.position.z = 0.0118; btn.add(face);
    buttons[kind] = { btn, rest: 0 };
  }

  // key switch: chrome cylinder with a key in it
  const key = new THREE.Group(); key.position.set(-0.055, KEY_Y, T); cp.add(key);
  const kGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.01, 14); kGeo.rotateX(Math.PI / 2);
  const kc = new THREE.Mesh(kGeo, mat({ color: 0xc8c8c4 })); kc.position.z = 0.005; key.add(kc);
  const keyBlade = box(mat({ color: 0xb08a3a }), 0.004, 0.022, 0.018, 0, 0, 0.018); keyBlade.rotation.z = -0.6; key.add(keyBlade);

  // invisible generous hit box in front of CLOSE (VR pointing / poking)
  const closeHit = box(new THREE.MeshBasicMaterial({ visible: false }), 0.13, 0.1, 0.12, 0.05, DOOR_Y, 0.05);
  closeHit.userData.action = 'close';
  cp.add(closeHit);

  return {
    group: cp, closeHit,
    setDisplay,
    setHover(on) { closeFaceMat.emissive.setHex(on ? 0x5a3a14 : 0x000000); },
    press(action) {
      const b = buttons[action] || buttons.close;
      b.btn.position.z = -0.005;
      setTimeout(() => { b.btn.position.z = 0; }, 160);
    },
  };
}
