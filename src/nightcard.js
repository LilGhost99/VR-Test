// "NIGHT N" title card (FNAF style) shown inside the cabin when a night starts.
// A world-space pixel plate (works in the headset and on a flat screen), painted with the cabin's pixel fonts,
// drawn on top of everything, lazily following the head, fading out after a few seconds.
import * as THREE from 'three';
import { canvasTex, PAL, css, makeRng } from './psx.js';
import { pixelText } from './cabin/panel.js';

const PW = 224, PH = 128;          // logical pixels (NearestFilter: crisp blocks)
const M_PER_PX = 0.005;            // 5 mm per pixel -> 5x7 letters 3.5 cm tall at ~1.1 m (1.12 m wide)
const ORDER = 1500;                // under the menu (2000+), over the world
const C = { bone: css(PAL.bone), boneDk: '#9c9886', amber: '#d9932e', amberDk: '#6a3c12', red: '#8a1a12', redDk: '#3a0806', olive: '#a9ad8f', ink: '#0b0c08' };

function paint(g, w, h, info, rng) {
  g.clearRect(0, 0, w, h);
  // soft dark slab: alpha falls off toward the edges in 2-px steps (blocky, not a smooth gradient)
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
    const d = Math.max(Math.abs(dx) * 0.92, Math.abs(dy));
    const a = Math.max(0, Math.min(0.9, (1.08 - d) * 3.2));
    if (a <= 0) continue;
    g.fillStyle = `rgba(11,12,8,${(Math.round(a * 8) / 8).toFixed(3)})`; g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 1; y < h; y += 3) g.fillRect(6, y, w - 12, 1); // scanlines
  const hasIntro = info.intro.length > 0;
  let y = hasIntro ? 12 : 32;
  pixelText(g, info.sub, w / 2, y, C.amber, { align: 'center', shadow: C.amberDk }); y += 13;
  // big title: 4x scaled 5x7, red under-shadow, chipped and dripping
  const s = 4;
  pixelText(g, info.title, w / 2 + 1, y + 2, C.red, { scale: s, align: 'center' });
  const tw = pixelText(g, info.title, w / 2, y, C.bone, { scale: s, align: 'center' });
  const x0 = Math.round(w / 2 - tw / 2);
  g.fillStyle = C.ink;
  for (let i = 0; i < 14; i++) g.fillRect(x0 + Math.floor(rng() * tw), y + Math.floor(rng() * 7 * s), 1 + Math.floor(rng() * 2), 1);
  g.fillStyle = C.red;
  for (let i = 0; i < 5; i++) { const dx = x0 + 2 + Math.floor(rng() * (tw - 4)); g.fillRect(dx, y + 7 * s, 1 + (rng() < 0.4 ? 1 : 0), 2 + Math.floor(rng() * 6)); }
  y += 7 * s + 10;
  pixelText(g, info.line, w / 2, y, C.olive, { align: 'center', shadow: C.ink }); y += 13;
  if (hasIntro) {
    const bw = 196, bh = info.intro.length * 11 + 8, bx = Math.round((w - bw) / 2);
    g.fillStyle = 'rgba(60,14,6,0.85)'; g.fillRect(bx, y, bw, bh);
    g.fillStyle = C.amberDk; g.fillRect(bx, y, bw, 1); g.fillRect(bx, y + bh - 1, bw, 1); g.fillRect(bx, y, 1, bh); g.fillRect(bx + bw - 1, y, 1, bh);
    let ly = y + 5;
    info.intro.forEach((t, i) => { pixelText(g, t, w / 2, ly, i === 0 ? C.bone : C.amber, { align: 'center', shadow: C.redDk }); ly += 11; });
  }
}

export function createNightCard({ scene, camera, renderer }) {
  const geo = new THREE.PlaneGeometry(PW * M_PER_PX, PH * M_PER_PX);
  const matl = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(geo, matl);
  mesh.name = 'nightcard'; mesh.renderOrder = ORDER; mesh.visible = false; mesh.frustumCulled = false;
  scene.add(mesh);
  let t = 0, dur = 0, info = null, yawNow = 0;
  const cam = new THREE.Vector3(), q = new THREE.Quaternion(), f = new THREE.Vector3();

  function camYaw() {
    camera.getWorldPosition(cam); camera.getWorldQuaternion(q);
    f.set(0, 0, -1).applyQuaternion(q); f.y = 0;
    if (f.lengthSq() < 1e-4) f.set(0, 0, -1);
    return Math.atan2(f.x, f.z);
  }
  function placeAt(yaw) {
    let dist = 1.05;
    if (!(renderer && renderer.xr && renderer.xr.isPresenting) && camera.isPerspectiveCamera) {
      const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      dist = Math.max(1.05, (PW * M_PER_PX / 2 + 0.06) / (tv * camera.aspect), (PH * M_PER_PX / 2 + 0.05) / tv);
    }
    mesh.position.set(cam.x + Math.sin(yaw) * dist, cam.y - 0.04, cam.z + Math.cos(yaw) * dist);
    mesh.lookAt(cam.x, mesh.position.y, cam.z);
  }

  return {
    mesh,
    get visible() { return mesh.visible; },
    get info() { return info; },
    /** info from progress.nightInfo(); seconds on screen (fade included) */
    show(nInfo, seconds = 5) {
      info = nInfo; t = 0; dur = seconds;
      if (matl.map) matl.map.dispose();
      matl.map = canvasTex(PW, PH, (g, w, h) => paint(g, w, h, nInfo, makeRng(nInfo.night * 131 + 7)));
      // crisp blocks when magnified (headset); mipmapped when minified (low-res flat screen) so thin strokes don't drop out
      matl.map.minFilter = THREE.LinearMipmapLinearFilter; matl.map.generateMipmaps = true;
      matl.map.wrapS = matl.map.wrapT = THREE.ClampToEdgeWrapping;
      matl.needsUpdate = true;
      yawNow = camYaw(); placeAt(yawNow);
      matl.opacity = 0; mesh.visible = true;
    },
    hide() { mesh.visible = false; t = dur; },
    /** game time: pauses with the game */
    update(dt) {
      if (!mesh.visible) return;
      t += dt;
      if (t >= dur) { mesh.visible = false; return; }
      // lazy follow: only swing round when the head has turned well away
      const y = camYaw();
      let d = y - yawNow; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 0.6) yawNow += d * Math.min(1, dt * 3);
      placeAt(yawNow);
      const fin = Math.min(1, t / 0.5), fout = Math.min(1, (dur - t) / 1.2);
      let a = Math.min(fin, fout);
      if (t > 0.9 && t < 1.05) a *= 0.35; // a single CRT stutter
      matl.opacity = a;
    },
    dispose() { mesh.removeFromParent(); if (matl.map) matl.map.dispose(); matl.dispose(); geo.dispose(); },
  };
}
