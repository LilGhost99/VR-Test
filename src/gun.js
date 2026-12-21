// The pistol: a faceted low-poly sidearm in the game's matte palette. One merged mesh (one draw call) with a
// 16x16 pixel atlas, a tiny pixel ammo counter on the back of the slide, and a muzzle flash that is only
// visible for a couple of frames (unlit, additive, no dynamic light).
// Frame: barrel along -Z, up +Y. Origin = top-centre of the grip, where the hand closes around it.
import * as THREE from 'three';
import { mat, canvasTex, css, PAL } from './psx.js';

// atlas regions (u0, v0, u1, v1) in a 16x16 texture
const R = {
  slide: [0, 0.5, 0.5, 1], slideTop: [0, 0.875, 0.5, 1], frame: [0.5, 0.5, 1, 1],
  grip: [0, 0, 0.5, 0.5], metal: [0.5, 0, 1, 0.5],
};
function atlas() {
  return canvasTex(16, 16, (g) => {
    // slide: gunmetal with worn lighter top edge and rear serrations (top-left quarter, canvas y 0..8)
    g.fillStyle = '#4c4f47'; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#6d7166'; g.fillRect(0, 0, 8, 2);
    g.fillStyle = '#33352f'; for (let x = 5; x < 8; x++) if (x % 2) g.fillRect(x, 2, 1, 5);
    g.fillStyle = '#3f413b'; g.fillRect(0, 7, 8, 1);
    // frame: slightly greener polymer (top-right)
    g.fillStyle = '#474c3e'; g.fillRect(8, 0, 8, 8);
    g.fillStyle = '#5a6050'; g.fillRect(8, 0, 8, 1);
    // grip: olive-brown with checkering (bottom-left)
    g.fillStyle = '#5c4a35'; g.fillRect(0, 8, 8, 8);
    g.fillStyle = '#433627'; for (let y = 9; y < 16; y++) for (let x = (y % 2); x < 8; x += 2) g.fillRect(x, y, 1, 1);
    g.fillStyle = '#6e5a40'; g.fillRect(0, 8, 8, 1);
    // bare metal bits (bottom-right): trigger, sights, barrel crown
    g.fillStyle = css(PAL.steel); g.fillRect(8, 8, 8, 8);
    g.fillStyle = '#7a7f74'; g.fillRect(8, 8, 8, 2);
  });
}

function boxPart(w, h, d, x, y, z, region, taperTop = 1, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  if (taperTop !== 1) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * taperTop);
  const uv = g.attributes.uv, [u0, v0, u1, v1] = region;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g.toNonIndexed();
}
function merge(geos) {
  const P = [], U = [];
  for (const g of geos) { P.push(...g.attributes.position.array); U.push(...g.attributes.uv.array); g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  out.computeVertexNormals();
  return out;
}

// 3x5 pixel digits
const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];

export function buildPistol() {
  const root = new THREE.Group(); root.name = 'pistol';
  const kick = new THREE.Group(); root.add(kick); // recoil pivot (at the grip)
  const parts = [
    boxPart(0.026, 0.03, 0.175, 0, 0.036, -0.048, R.slide, 0.72),         // slide, bevelled top
    boxPart(0.022, 0.016, 0.1, 0, 0.014, -0.078, R.frame),               // frame / dust cover
    boxPart(0.012, 0.012, 0.01, 0, 0.038, -0.139, R.metal),              // barrel crown
    boxPart(0.005, 0.007, 0.006, 0, 0.054, -0.128, R.metal),             // front sight
    boxPart(0.016, 0.006, 0.008, 0, 0.054, 0.03, R.metal),               // rear sight
    boxPart(0.012, 0.014, 0.012, 0, 0.03, 0.044, R.metal, 1, -0.4),      // hammer
    boxPart(0.027, 0.105, 0.042, 0, -0.045, 0.026, R.grip, 1, 0.3),      // grip, raked back
    boxPart(0.029, 0.012, 0.046, 0, -0.096, 0.044, R.frame, 1, 0.3),     // magazine base plate
    boxPart(0.018, 0.022, 0.03, 0, 0.004, 0.012, R.frame),               // grip / frame join
    boxPart(0.012, 0.004, 0.046, 0, -0.016, -0.02, R.frame),             // trigger guard bottom
    boxPart(0.012, 0.024, 0.005, 0, -0.005, -0.043, R.frame),            // trigger guard front
    boxPart(0.005, 0.018, 0.006, 0, -0.002, -0.014, R.metal, 1, 0.25),   // trigger
  ];
  const body = new THREE.Mesh(merge(parts), mat({ map: atlas() }));
  kick.add(body);

  // ammo counter on the back of the slide, facing the shooter's eye
  const cc = document.createElement('canvas'); cc.width = 8; cc.height = 8;
  const cg = cc.getContext('2d'); cg.imageSmoothingEnabled = false;
  const ctex = new THREE.CanvasTexture(cc);
  ctex.colorSpace = THREE.SRGBColorSpace; ctex.magFilter = ctex.minFilter = THREE.NearestFilter; ctex.generateMipmaps = false;
  const counter = new THREE.Mesh(new THREE.PlaneGeometry(0.019, 0.019),
    mat({ map: ctex, emissive: 0x5a5c48, emissiveMap: ctex }));
  counter.position.set(0, 0.035, 0.0405); // just behind the slide's back face (0.0395), no coplanar faces
  kick.add(counter);
  function setAmmo(n) {
    cg.fillStyle = '#1b1c17'; cg.fillRect(0, 0, 8, 8);
    const s = String(Math.max(0, Math.min(99, n)));
    cg.fillStyle = n > 0 ? '#b7b48f' : '#7a2a20';
    const draw = (d, ox) => { const b = DIG[d]; for (let i = 0; i < 15; i++) if (b[i] === '1') cg.fillRect(ox + (i % 3), 1 + Math.floor(i / 3), 1, 1); };
    if (s.length === 1) draw(+s, 2); else { draw(+s[0], 0); draw(+s[1], 4); }
    // one notch per bullet along the bottom row (up to 8)
    cg.fillStyle = '#6d6b52'; for (let i = 0; i < Math.min(8, n); i++) if (i % 2 === 0) cg.fillRect(i, 7, 1, 1);
    ctex.needsUpdate = true;
  }

  // muzzle flash: three crossed quads with a pixel star burst
  const ftex = canvasTex(16, 16, (g) => {
    g.fillStyle = 'rgba(255,170,60,0.9)';
    g.fillRect(7, 0, 2, 16); g.fillRect(0, 7, 16, 2);
    g.fillStyle = 'rgba(255,200,110,0.95)'; g.fillRect(4, 4, 8, 8);
    g.fillRect(2, 6, 12, 4); g.fillRect(6, 2, 4, 12);
    g.fillStyle = 'rgba(255,240,200,1)'; g.fillRect(6, 6, 4, 4);
  });
  const fq = [];
  for (let k = 0; k < 3; k++) {
    const q = new THREE.PlaneGeometry(1, 1);
    if (k === 1) { q.rotateY(Math.PI / 2); q.scale(1, 1, 1.8); q.translate(0, 0, -0.45); }
    if (k === 2) { q.rotateX(Math.PI / 2); q.scale(1, 1, 1.8); q.translate(0, 0, -0.45); }
    fq.push(q.toNonIndexed());
  }
  const P = [], U = [];
  for (const g of fq) { P.push(...g.attributes.position.array); U.push(...g.attributes.uv.array); g.dispose(); }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const flashMat = new THREE.MeshBasicMaterial({ map: ftex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const flash = new THREE.Mesh(fg, flashMat);
  flash.position.set(0, 0.038, -0.15); flash.scale.setScalar(0.07); flash.visible = false; flash.renderOrder = 5;
  kick.add(flash);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.038, -0.145); kick.add(muzzle);

  let kickT = 0, flashT = 0;
  setAmmo(0);
  return {
    root, muzzle, flash, setAmmo,
    flashGeo: fg, flashMat,
    fire() { kickT = 1; flashT = 0.05; flash.visible = true; flash.rotation.z = Math.random() * Math.PI; flash.scale.setScalar(0.06 + Math.random() * 0.03); },
    dry() { kickT = Math.max(kickT, 0.12); },
    update(dt) {
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) flash.visible = false; }
      kickT = Math.max(0, kickT - dt * 7);
      const k = kickT * kickT;
      kick.rotation.x = k * 0.38; kick.position.z = k * 0.03; kick.position.y = k * 0.006;
    },
    /** Ray along the barrel, in world space (taken before recoil). */
    ray(raycaster) {
      root.updateMatrixWorld(true);
      raycaster.ray.origin.setFromMatrixPosition(muzzle.matrixWorld);
      const q = root.getWorldQuaternion(new THREE.Quaternion());
      raycaster.ray.direction.set(0, 0, -1).applyQuaternion(q).normalize();
      return raycaster;
    },
  };
}
