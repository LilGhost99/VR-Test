// Signage inside the cabin, in elevator-local coordinates (= world while the cabin sits at y=0).
// Front wall inner surface z≈-0.97, side walls x=±1.0, back wall z≈+0.97, ceiling 2.4.
import * as THREE from 'three';
import { mat, canvasTex, makeRng } from '../psx.js';

const FRONT = -0.97, SIDE = 1.0, BACK = 1.0;

/** Text textures stay crisp in VR: linear magnification instead of the crunchy nearest filter. */
function textTex(w, h, draw) {
  const t = canvasTex(w, h, draw);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function grime(g, w, h, rng, n, color, maxR) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.05 + rng() * 0.18;
    g.fillStyle = color;
    g.beginPath(); g.ellipse(rng() * w, rng() * h, 1 + rng() * maxR, 1 + rng() * maxR * 0.6, rng() * 3, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
function edgeDarken(g, w, h, a = 0.35) {
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(20,12,4,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

/** Flat decal on a wall: plane + slight polygon offset so it never z-fights. */
function plate(tex, w, h, opts = {}) {
  const m = mat({ map: tex, transparent: !!opts.transparent, alphaTest: opts.transparent ? 0.05 : 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

export function buildSigns() {
  const g = new THREE.Group();
  const rng = makeRng(404);

  // ---------------- 1. main warning plate above the door ----------------
  // An engraved enamel plate (cream with dark red lettering) in a stainless bezel, screwed to the header.
  const mainTex = textTex(1024, 192, (x, w, h) => {
    // enamel base
    const bg = x.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#e9e0c6'); bg.addColorStop(1, '#d6caa8');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    // red border band
    x.strokeStyle = '#7a0c0c'; x.lineWidth = 10; x.strokeRect(18, 18, w - 36, h - 36);
    x.strokeStyle = '#7a0c0c'; x.lineWidth = 2; x.strokeRect(32, 32, w - 64, h - 64);
    // warning triangles
    const tri = (cx) => {
      x.fillStyle = '#7a0c0c';
      x.beginPath(); x.moveTo(cx, 52); x.lineTo(cx + 46, 136); x.lineTo(cx - 46, 136); x.closePath(); x.fill();
      x.fillStyle = '#e9e0c6'; x.font = 'bold 58px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('!', cx, 106);
    };
    tri(96); tri(w - 96);
    // lettering
    x.fillStyle = '#6a0a0a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 54px Arial, Helvetica, sans-serif';
    x.fillText('CLOSE THE DOOR', w / 2, 70);
    x.font = 'bold 54px Arial, Helvetica, sans-serif';
    x.fillText("IF THEY AREN'T HUMAN", w / 2, 124);
    x.fillStyle = '#3a2a1c'; x.font = 'bold 17px Arial, Helvetica, sans-serif';
    x.fillText('BUILDING MANAGEMENT  ·  DO NOT HOLD THE DOOR FOR ANYONE YOU DO NOT RECOGNISE', w / 2, 163);
    // age: chips, rust bleed, grime, a smear
    grime(x, w, h, rng, 60, '#5a4020', 10);
    for (let i = 0; i < 14; i++) { // enamel chips (dark metal showing through)
      x.fillStyle = '#2b2620'; x.globalAlpha = 0.85;
      const cx = rng() < 0.5 ? rng() * 60 : w - rng() * 60, cy = rng() * h;
      x.beginPath(); x.ellipse(cx, cy, 2 + rng() * 6, 2 + rng() * 4, rng() * 3, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    for (let i = 0; i < 8; i++) { // rust streaks from the screws
      const sx = [40, w - 40][i % 2], sy = [40, h - 40][(i >> 1) % 2];
      const gr = x.createLinearGradient(0, sy, 0, sy + 40 + rng() * 40);
      gr.addColorStop(0, 'rgba(120,60,20,0.5)'); gr.addColorStop(1, 'rgba(120,60,20,0)');
      x.fillStyle = gr; x.fillRect(sx - 2 + rng() * 4, sy, 3, 80);
    }
    // someone's dried hand smear across the corner
    x.fillStyle = 'rgba(90,15,10,0.28)';
    for (let i = 0; i < 4; i++) x.fillRect(w - 260 + i * 14, 120 + i * 3, 9, 60);
    edgeDarken(x, w, h, 0.3);
  });
  const mainW = 0.86, mainH = 0.16;
  const bezelM = mat({ color: 0x8d8f92 });
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.03, mainH + 0.03, 0.012), bezelM);
  bezel.position.set(0, 2.25, FRONT + 0.006);
  g.add(bezel);
  const main = plate(mainTex, mainW, mainH);
  main.position.set(0, 2.25, FRONT + 0.0125);
  g.add(main);
  // four screw heads (one merged-ish mesh each would be overkill; one instanced box set)
  const screwGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6); screwGeo.rotateX(Math.PI / 2);
  const screws = new THREE.InstancedMesh(screwGeo, mat({ color: 0x5c5a55 }), 4);
  const tmp = new THREE.Object3D();
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], i) => {
    tmp.position.set(sx * (mainW / 2 + 0.006), 2.25 + sy * (mainH / 2 + 0.006), FRONT + 0.014);
    tmp.updateMatrix(); screws.setMatrixAt(i, tmp.matrix);
  });
  g.add(screws);

  // ---------------- 2. capacity plate (front wall, left of the door) ----------------
  const capTex = textTex(256, 128, (x, w, h) => {
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#b9bcbf'); bg.addColorStop(1, '#8e9194');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { x.fillStyle = `rgba(255,255,255,${rng() * 0.06})`; x.fillRect(0, y, w, 1); }
    x.strokeStyle = '#3a3c3e'; x.lineWidth = 4; x.strokeRect(6, 6, w - 12, h - 12);
    x.fillStyle = '#1d1e20'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 30px Arial, Helvetica, sans-serif'; x.fillText('MAX 8 PERSONS', w / 2, 40);
    x.font = 'bold 34px Arial, Helvetica, sans-serif'; x.fillText('630 KG', w / 2, 80);
    x.font = '13px Arial, Helvetica, sans-serif'; x.fillText('LIFT No. 2  ·  SERIAL 0413-B', w / 2, 110);
    grime(x, w, h, rng, 25, '#3a2a18', 8);
  });
  const cap = plate(capTex, 0.2, 0.1);
  cap.position.set(-0.78, 1.55, FRONT + 0.004);
  g.add(cap);

  // ---------------- 3. emergency instructions (front wall, left, under the capacity plate) ----------------
  const emTex = textTex(256, 384, (x, w, h) => {
    x.fillStyle = '#e8e4d8'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#a3141a'; x.fillRect(0, 0, w, 64);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 24px Arial, Helvetica, sans-serif'; x.fillText('IN CASE OF', w / 2, 22); x.fillText('EMERGENCY', w / 2, 46);
    x.fillStyle = '#222'; x.textAlign = 'left'; x.font = '17px Arial, Helvetica, sans-serif';
    const lines = ['1. Stay calm.', '2. Press the ALARM button.', '3. Do not force the doors.', '4. Wait for assistance.', '5. Do not open the doors', '    for anyone who knocks', '    more than three times.'];
    lines.forEach((l, i) => x.fillText(l, 18, 96 + i * 30));
    // the last instruction was added later with a marker
    x.fillStyle = 'rgba(160,20,20,0.9)'; x.font = 'italic bold 18px "Comic Sans MS", "Segoe Print", cursive';
    x.fillText('6. Never look back.', 26, 320);
    x.strokeStyle = '#555'; x.lineWidth = 2; x.strokeRect(4, 4, w - 8, h - 8);
    grime(x, w, h, rng, 30, '#6b5a3a', 12);
    edgeDarken(x, w, h, 0.35);
  });
  const em = plate(emTex, 0.17, 0.255);
  em.position.set(-0.78, 1.25, FRONT + 0.004);
  em.rotation.z = 0.015;
  g.add(em);

  // ---------------- 4. inspection certificate in a frame (left side wall) ----------------
  const certTex = textTex(384, 256, (x, w, h) => {
    x.fillStyle = '#efe9d6'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#5b6e4a'; x.lineWidth = 6; x.strokeRect(12, 12, w - 24, h - 24);
    x.fillStyle = '#2a3326'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 26px Georgia, "Times New Roman", serif'; x.fillText('CERTIFICATE OF INSPECTION', w / 2, 48);
    x.font = '16px Georgia, "Times New Roman", serif';
    x.fillText('This elevator has been inspected and', w / 2, 90);
    x.fillText('found SAFE for passenger use.', w / 2, 112);
    x.textAlign = 'left'; x.font = '15px Georgia, serif';
    x.fillText('Inspector: ____________', 40, 160); x.fillText('Expires: 10 / 31 / 1999', 40, 190);
    // handwritten scribble over it
    x.strokeStyle = 'rgba(30,30,90,0.85)'; x.lineWidth = 2; x.beginPath();
    x.moveTo(118, 162); for (let i = 0; i < 9; i++) x.quadraticCurveTo(130 + i * 12, 140 + (i % 2) * 30, 140 + i * 12, 160);
    x.stroke();
    x.fillStyle = 'rgba(150,20,20,0.85)'; x.font = 'italic bold 22px "Segoe Print", "Comic Sans MS", cursive';
    x.save(); x.translate(w / 2 + 30, 214); x.rotate(-0.08); x.fillText('NOT SAFE', 0, 0); x.restore();
    grime(x, w, h, rng, 30, '#7a6a40', 14);
    edgeDarken(x, w, h, 0.4);
  });
  const frameM = mat({ color: 0x3a2a1c });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.34), frameM);
  frame.position.set(-SIDE + 0.006, 1.55, 0.25);
  g.add(frame);
  const cert = plate(certTex, 0.3, 0.2);
  cert.rotation.y = Math.PI / 2;
  cert.position.set(-SIDE + 0.013, 1.55, 0.25);
  g.add(cert);

  // ---------------- 5. creepy handwritten note taped to the right wall ----------------
  const noteTex = textTex(256, 320, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.save(); x.translate(w / 2, h / 2); x.rotate(0.04); x.translate(-w / 2, -h / 2);
    x.fillStyle = '#f2ecd0'; x.fillRect(16, 20, w - 32, h - 40);
    x.strokeStyle = 'rgba(90,120,170,0.35)'; x.lineWidth = 1; // ruled lines
    for (let y = 70; y < h - 30; y += 26) { x.beginPath(); x.moveTo(20, y); x.lineTo(w - 20, y); x.stroke(); }
    x.fillStyle = '#1b1b2a'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = 'bold 25px "Segoe Print", "Comic Sans MS", cursive';
    ['DON\'T LOOK', 'AT THEIR EYES', 'TOO LONG.', '', 'THEY KNOW', 'WHEN YOU KNOW'].forEach((l, i) => x.fillText(l, 30, 66 + i * 26 + (i > 3 ? 4 : 0)));
    x.fillStyle = 'rgba(120,10,10,0.75)'; x.font = 'bold 20px "Segoe Print", cursive'; x.fillText('- room 1408', 110, h - 44);
    grime(x, w, h, rng, 12, '#8a7040', 10);
    x.restore();
    // tape strips
    x.fillStyle = 'rgba(230,225,190,0.75)';
    x.save(); x.translate(w / 2, 22); x.rotate(-0.12); x.fillRect(-40, -10, 80, 20); x.restore();
  });
  const note = plate(noteTex, 0.16, 0.2, { transparent: true });
  note.rotation.y = -Math.PI / 2;
  note.position.set(SIDE - 0.004, 1.38, 0.35);
  g.add(note);

  // ---------------- 6. scratched tally marks + graffiti (back wall, low) ----------------
  const tallyTex = textTex(256, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = 'rgba(225,225,215,0.75)'; x.lineCap = 'round';
    let tx = 14;
    for (let grp = 0; grp < 5; grp++) { // groups of five, getting shakier
      for (let i = 0; i < 4; i++) {
        x.lineWidth = 2 + rng();
        x.beginPath(); x.moveTo(tx + i * 8 + rng() * 2, 18 + rng() * 4); x.lineTo(tx + i * 8 + (rng() - 0.5) * 4, 64 + rng() * 6); x.stroke();
      }
      x.beginPath(); x.moveTo(tx - 4, 58); x.lineTo(tx + 32, 22 + grp * 2); x.stroke();
      tx += 46;
    }
    x.fillStyle = 'rgba(200,200,190,0.7)'; x.font = 'bold 22px "Courier New", monospace';
    x.save(); x.translate(20, 108); x.rotate(-0.04); x.fillText('FLOORS DONE. STILL GOING DOWN', 0, 0); x.restore();
  });
  const tally = plate(tallyTex, 0.36, 0.18, { transparent: true });
  tally.rotation.y = Math.PI;
  tally.position.set(0.35, 0.62, BACK - 0.004);
  g.add(tally);

  return { group: g };
}
