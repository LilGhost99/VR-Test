// The elevator cabin. Player stands near the origin facing -Z (the doors).
import * as THREE from 'three';
import { mat, flat, TEX, canvasTex } from './psx.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x, y, z) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
function tiled(tex, rx, ry) { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; }

export const CAB = { w: 2.0, d: 2.0, h: 2.4, doorW: 1.1, doorH: 2.1, frontZ: -1.0 };

export function buildElevator() {
  const g = new THREE.Group();
  const steel = TEX.steel();
  const wallM = mat({ map: tiled(steel, 2, 1) });
  const sideM = mat({ map: tiled(steel, 3, 1) });
  const floorM = mat({ map: tiled(TEX.diamondPlate(), 3, 3) });
  const ceilM = mat({ map: tiled(TEX.ceiling(), 2, 2) });
  const trimM = mat({ color: 0x2a2b2e });

  const { w, d, h, doorW, doorH, frontZ } = CAB;
  g.add(box(floorM, w, 0.05, d, 0, -0.025, 0));
  g.add(box(ceilM, w, 0.05, d, 0, h + 0.025, 0));
  g.add(box(sideM, 0.05, h, d, -w / 2 - 0.025, h / 2, 0));
  g.add(box(sideM, 0.05, h, d, w / 2 + 0.025, h / 2, 0));
  g.add(box(wallM, w, h, 0.05, 0, h / 2, d / 2 + 0.025));
  // handrail
  const railM = mat({ color: 0x8a8a86 });
  g.add(box(railM, w - 0.2, 0.04, 0.04, 0, 0.95, d / 2 - 0.06));
  g.add(box(railM, 0.04, 0.04, d - 0.3, -w / 2 + 0.06, 0.95, 0.1));
  g.add(box(railM, 0.04, 0.04, d - 0.3, w / 2 - 0.06, 0.95, 0.1));

  // front wall with door opening
  const sideW = (w - doorW) / 2;
  const fz = frontZ;
  g.add(box(wallM, sideW, h, 0.06, -(doorW / 2 + sideW / 2), h / 2, fz));
  g.add(box(wallM, sideW, h, 0.06, (doorW / 2 + sideW / 2), h / 2, fz));
  g.add(box(wallM, doorW, h - doorH, 0.06, 0, doorH + (h - doorH) / 2, fz));
  // door frame trim
  g.add(box(trimM, 0.05, doorH, 0.1, -doorW / 2 - 0.025, doorH / 2, fz));
  g.add(box(trimM, 0.05, doorH, 0.1, doorW / 2 + 0.025, doorH / 2, fz));
  g.add(box(trimM, doorW + 0.1, 0.05, 0.1, 0, doorH + 0.025, fz));
  // threshold
  g.add(box(mat({ color: 0x3a3a3a }), doorW, 0.02, 0.2, 0, 0.0, fz - 0.05));

  // sliding doors with windows (outside the front wall so they slide behind it)
  const doorM = mat({ map: tiled(steel, 1, 1) });
  const glassM = new THREE.MeshBasicMaterial({ color: 0x8899aa, transparent: true, opacity: 0.12, depthWrite: false });
  function panel(side) {
    const p = new THREE.Group();
    const pw = doorW / 2 + 0.02, win = { w: 0.22, y0: 1.15, y1: 1.85 };
    const edge = (pw - win.w) / 2;
    p.add(box(doorM, edge, doorH, 0.04, -pw / 2 + edge / 2, doorH / 2, 0));
    p.add(box(doorM, edge, doorH, 0.04, pw / 2 - edge / 2, doorH / 2, 0));
    p.add(box(doorM, win.w, win.y0, 0.04, 0, win.y0 / 2, 0));
    p.add(box(doorM, win.w, doorH - win.y1, 0.04, 0, win.y1 + (doorH - win.y1) / 2, 0));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(win.w, win.y1 - win.y0), glassM);
    glass.position.set(0, (win.y0 + win.y1) / 2, 0.005); p.add(glass);
    // window frame
    const wf = mat({ color: 0x6d6d6a });
    p.add(box(wf, win.w + 0.03, 0.02, 0.05, 0, win.y0, 0));
    p.add(box(wf, win.w + 0.03, 0.02, 0.05, 0, win.y1, 0));
    p.position.set(side * pw / 2, 0, fz - 0.065);
    p.userData.closedX = side * pw / 2;
    p.userData.openX = side * (pw / 2 + pw - 0.02);
    return p;
  }
  const doorL = panel(-1), doorR = panel(1);
  g.add(doorL, doorR);
  // hide the slid-open door panels behind a pocket wall on the outside
  const pocketM = mat({ color: 0x141414 });
  g.add(box(pocketM, sideW + 0.1, h, 0.02, -(doorW / 2 + sideW / 2 + 0.05), h / 2, fz - 0.11));
  g.add(box(pocketM, sideW + 0.1, h, 0.02, (doorW / 2 + sideW / 2 + 0.05), h / 2, fz - 0.11));

  // ---- control panel (right of the door, on the front wall) ----
  const cp = new THREE.Group();
  cp.position.set(0.78, 0, fz + 0.035);
  g.add(cp);
  cp.add(box(mat({ color: 0x2c2e31 }), 0.26, 0.9, 0.02, 0, 1.25, 0));
  // floor display
  const dispCanvas = document.createElement('canvas'); dispCanvas.width = 48; dispCanvas.height = 32;
  const dispTex = new THREE.CanvasTexture(dispCanvas);
  dispTex.magFilter = dispTex.minFilter = THREE.NearestFilter; dispTex.generateMipmaps = false;
  dispTex.colorSpace = THREE.SRGBColorSpace;
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.11), flat({ map: dispTex }));
  disp.position.set(0, 1.58, 0.012); cp.add(disp);
  cp.add(box(mat({ color: 0x777 }), 0.18, 0.13, 0.01, 0, 1.58, 0.006));
  function setDisplay(n, arrow = '') {
    const x = dispCanvas.getContext('2d');
    x.fillStyle = '#120804'; x.fillRect(0, 0, 48, 32);
    x.font = 'bold 20px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ff8a1e'; x.shadowColor = '#ff5a00'; x.shadowBlur = 4;
    x.fillText(String(n).padStart(2, '0'), 24, 18);
    if (arrow) { x.font = 'bold 9px monospace'; x.fillText(arrow, 24, 5); }
    x.shadowBlur = 0;
    dispTex.needsUpdate = true;
  }
  setDisplay(20);
  // decorative floor buttons
  const labels = ['20', '15', '10', '5', '3', '1'];
  const btnGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.015, 10);
  const btnMats = labels.map((l) => {
    const t = canvasTex(24, 24, (x) => {
      x.fillStyle = '#8b8b86'; x.beginPath(); x.arc(12, 12, 12, 0, 7); x.fill();
      x.fillStyle = '#222'; x.font = 'bold 9px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(l, 12, 12);
    });
    return mat({ map: t });
  });
  const litMat = flat({ color: 0xff8a1e });
  labels.forEach((l, i) => {
    const b = new THREE.Mesh(btnGeo, l === '1' ? litMat : btnMats[i]);
    b.rotation.x = Math.PI / 2;
    b.position.set(i % 2 ? 0.045 : -0.045, 1.43 - Math.floor(i / 2) * 0.065, 0.015);
    cp.add(b);
  });
  // CLOSE button
  const closeTex = canvasTex(64, 28, (x) => {
    x.fillStyle = '#a9a9a2'; x.fillRect(0, 0, 64, 28);
    x.fillStyle = '#3a3a3a'; x.fillRect(1, 1, 62, 1); x.fillRect(1, 26, 62, 1);
    x.fillStyle = '#1a1a1a'; x.font = 'bold 13px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('CLOSE', 32, 15);
    x.fillText('▶|◀', 32, 4);
  });
  const closeMat = mat({ map: closeTex, emissive: 0x000000 });
  const closeBtn = box(closeMat, 0.15, 0.065, 0.025, 0, 1.18, 0.02);
  cp.add(closeBtn);
  // generous invisible hit box for VR pointing / poking
  const closeHit = box(new THREE.MeshBasicMaterial({ visible: false }), 0.24, 0.14, 0.12, 0, 1.18, 0.04);
  closeHit.userData.action = 'close';
  cp.add(closeHit);

  // ---- warning sticker above the door ----
  const signTex = canvasTex(256, 48, (x) => {
    x.fillStyle = '#c9b98a'; x.fillRect(0, 0, 256, 48);
    x.fillStyle = 'rgba(80,40,10,0.35)'; for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 256, Math.random() * 48, 3, 2);
    x.fillStyle = '#5a0b0b'; x.font = 'bold 15px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('CLOSE THE DOOR IF THEY', 128, 15);
    x.fillText("AREN'T HUMAN", 128, 33);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.11), mat({ map: signTex }));
  sign.position.set(0, 2.24, fz + 0.035); sign.rotation.z = 0.02; g.add(sign);

  // ---- light ----
  const lightPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), flat({ color: 0xd8d2c0 }));
  lightPanel.rotation.x = Math.PI / 2; lightPanel.position.set(0, h - 0.002, 0.1); g.add(lightPanel);
  const light = new THREE.PointLight(0xffe8c8, 3.2, 6, 1.6);
  light.position.set(0, h - 0.2, 0.1); g.add(light);

  // ---- bloody handprints left on the outside of the doors (they stay for the whole ride) ----
  const printTex = [0, 1, 2].map((k) => canvasTex(32, 40, (x) => {
    x.clearRect(0, 0, 32, 40);
    x.fillStyle = 'rgba(95,8,8,0.9)';
    // palm + fingers
    x.beginPath(); x.ellipse(16, 27, 8, 9, 0, 0, 7); x.fill();
    const fx = [9, 13.5, 18, 22.5], fl = [10, 13, 12, 9];
    fx.forEach((f, i) => { x.fillRect(f - 1.6 + (k - 1) * i * 0.3, 20 - fl[i], 3.2, fl[i] + 2); });
    x.save(); x.translate(8, 28); x.rotate(-0.9); x.fillRect(-1.5, -8, 3.2, 9); x.restore(); // thumb
    // smears dripping down
    x.fillStyle = 'rgba(80,5,5,0.7)';
    for (let i = 0; i < 5; i++) x.fillRect(9 + Math.random() * 14, 30, 1.5, 4 + Math.random() * 10);
    if (k === 2) { x.fillStyle = 'rgba(80,5,5,0.5)'; x.fillRect(6, 4, 20, 34); } // smeared print
  }));
  const printGeo = new THREE.PlaneGeometry(0.11, 0.14);
  const prints = [];
  function addHandprint() {
    const panelObj = Math.random() < 0.5 ? doorL : doorR;
    const m = new THREE.Mesh(printGeo, new THREE.MeshBasicMaterial({
      map: printTex[Math.floor(Math.random() * 3)], transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2,
    }));
    m.position.set((Math.random() - 0.5) * 0.2, 1.2 + Math.random() * 0.6, -0.024);
    m.rotation.set(0, Math.PI, (Math.random() - 0.5) * 0.8);
    panelObj.add(m); prints.push(m);
    if (prints.length > 10) prints.shift().removeFromParent();
  }
  function clearHandprints() { while (prints.length) prints.pop().removeFromParent(); }

  return {
    group: g, doorL, doorR, addHandprint, clearHandprints, closeBtn, closeHit, closeMat, light, lightPanel, setDisplay,
    /** t: 0 closed .. 1 open */
    setDoor(t) {
      const e = t * t * (3 - 2 * t);
      for (const p of [doorL, doorR]) p.position.x = p.userData.closedX + (p.userData.openX - p.userData.closedX) * e;
    },
    setHover(on) { closeMat.emissive.setHex(on ? 0x553311 : 0x000000); },
    pressAnim(t) { closeBtn.position.z = 0.02 - (t > 0 ? 0.008 : 0); },
    setLight(v) { light.intensity = 3.2 * v; lightPanel.material.color.setScalar(0.15 + 0.7 * v); },
  };
}
