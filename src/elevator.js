// The elevator cabin. Player stands near the origin facing -Z (the doors).
import { CABIN } from './room.js';
import { createGlass } from './glass.js';
import * as THREE from 'three';
import { mat, flat, TEX, canvasTex, PAL } from './psx.js';
import { buildPanel } from './cabin/panel.js';
import { buildSigns } from './cabin/signs.js';
import { bakeStatic } from './corridor.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(m, w, h, d, x, y, z) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
function tiled(tex, rx, ry) { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; }

export const CAB = { w: CABIN.x * 2, d: CABIN.back + 1, h: CABIN.h, doorW: 1.1, doorH: 2.1, frontZ: -1.0 };
/** The window in each door panel, world coordinates with the doors shut: centred on x = ±x, y0..y1, w wide.
 *  outerZ = the solid outer face of the doors, glassZ = the pane, eyeZ = where the player usually stands. */
export const WIN = { x: 0.27, w: 0.4, y0: 1.04, y1: 1.94, cy: 1.49, h: 0.9, outerZ: -1.105, glassZ: -1.06, eyeZ: 0.3 };
/** World x (times ±1) where something at depth z must be to look centred in a window from the middle of the cabin:
 *  the further behind the glass, the further out. */
export const winFaceX = (z) => WIN.x * (WIN.eyeZ - z) / (WIN.eyeZ - WIN.glassZ);

export function buildElevator() {
  const g = new THREE.Group();
  const steel = TEX.steel();
  const wallM = mat({ map: tiled(steel, 2.5, 1) });
  const sideM = mat({ map: tiled(steel, 3.4, 1) });
  const floorM = mat({ map: tiled(TEX.diamondPlate(), 3.75, 3.4) });
  const ceilM = mat({ map: tiled(TEX.ceiling(), 2, 2) });
  const trimM = mat({ color: 0x3a3e36, metal: true });

  const { w, d, h, doorW, doorH, frontZ } = CAB, back = CABIN.back, zc = (back - 1) / 2; // zc: the middle, front to back
  g.add(box(floorM, w, 0.05, d, 0, -0.025, zc));
  g.add(box(ceilM, w, 0.05, d, 0, h + 0.025, zc));
  g.add(box(sideM, 0.05, h, d, -w / 2 - 0.025, h / 2, zc));
  g.add(box(sideM, 0.05, h, d, w / 2 + 0.025, h / 2, zc));
  g.add(box(wallM, w, h, 0.05, 0, h / 2, back + 0.025));
  // handrail on brackets (steel edge: the only slightly brighter metal in the cabin)
  const railM = mat({ color: 0x8b9184, metal: true });
  const bracketM = mat({ color: 0x4a4e45, metal: true });
  g.add(box(railM, w - 0.2, 0.045, 0.045, 0, 0.95, back - 0.07));
  g.add(box(railM, 0.045, 0.045, d - 0.3, -w / 2 + 0.07, 0.95, zc + 0.1));
  g.add(box(railM, 0.045, 0.045, d - 0.3, w / 2 - 0.07, 0.95, zc + 0.1));
  for (const x of [-0.85, 0, 0.85]) g.add(box(bracketM, 0.03, 0.03, 0.06, x, 0.95, back - 0.03));
  for (const z of [-0.5, 0.25, 0.95]) for (const sx of [-1, 1]) g.add(box(bracketM, 0.06, 0.03, 0.03, sx * (w / 2 - 0.03), 0.95, z));
  // diamond-plate kick plates around the base of the walls (real relief, catches the light)
  const kickM = mat({ map: tiled(TEX.diamondPlate(), 4, 0.25), metal: true });
  g.add(box(kickM, w - 0.02, 0.16, 0.012, 0, 0.08, back - 0.006));
  g.add(box(kickM, 0.012, 0.16, d - 0.02, -w / 2 + 0.006, 0.08, zc));
  g.add(box(kickM, 0.012, 0.16, d - 0.02, w / 2 - 0.006, 0.08, zc));

  // steel posts in the corners, and on the left, by the doors, the cupboard that carries the red box (it stands out so that an arm gets there)
  for (const sx of [-1, 1]) for (const [z, dz] of [[back - 0.03, 0.06], [frontZ + 0.055, 0.05]]) g.add(box(trimM, 0.06, h, dz, sx * (w / 2 - 0.03), h / 2, z));
  const cw = CABIN.x - 1, cupM = mat({ map: tiled(steel, 0.5, 1) }); g.add(box(cupM, cw, h, 0.5, -1 - cw / 2, h / 2, -0.61));
  for (const z of [-0.61 - 0.25, -0.61 + 0.25]) g.add(box(trimM, 0.02, h, 0.022, -1.0, h / 2, z)); for (const y of [0.03, 0.62, 1.62, h - 0.03]) g.add(box(trimM, 0.012, 0.02, 0.5, -0.997, y, -0.61));
  for (let i = 0; i < 6; i++) g.add(box(trimM, 0.01, 0.012, 0.3, -0.997, 0.24 + i * 0.045, -0.61)); // louvres
  // and on the right a duct down from the ceiling: the brake sits on it, the note is taped to it
  g.add(box(cupM, cw, h - 0.98, 0.3, 1 + cw / 2, 0.98 + (h - 0.98) / 2, 0.33)); for (const y of [0.985, h - 0.02]) g.add(box(trimM, cw + 0.012, 0.03, 0.32, 1 + cw / 2 - 0.006, y, 0.33));
  // front wall with door opening
  const sideW = (w - doorW) / 2;
  const fz = frontZ;
  g.add(box(wallM, sideW, h, 0.06, -(doorW / 2 + sideW / 2), h / 2, fz));
  g.add(box(wallM, sideW, h, 0.06, (doorW / 2 + sideW / 2), h / 2, fz));
  g.add(box(wallM, doorW, h - doorH, 0.06, 0, doorH + (h - doorH) / 2, fz));
  // door frame trim: it stands proud of the wall on every side (inset into the opening, in front of the wall
  // face, below the header) so no face is coplanar with the wall -> no flicker when you look at the frame up close
  g.add(box(trimM, 0.07, doorH + 0.02, 0.12, -doorW / 2 - 0.015, doorH / 2 - 0.01, fz + 0.005));
  g.add(box(trimM, 0.07, doorH + 0.02, 0.12, doorW / 2 + 0.015, doorH / 2 - 0.01, fz + 0.005));
  g.add(box(trimM, doorW + 0.16, 0.07, 0.12, 0, doorH + 0.015, fz + 0.005));
  // threshold: aluminium-ish sill with two door-guide rails (grooves) running across it
  g.add(box(mat({ color: 0x5c6157, metal: true }), doorW + 0.1, 0.02, 0.2, 0, 0.0, fz - 0.05));
  const grooveM = mat({ color: 0x1f2119 });
  g.add(box(grooveM, doorW + 0.1, 0.008, 0.012, 0, 0.011, fz - 0.04));
  g.add(box(grooveM, doorW + 0.1, 0.008, 0.012, 0, 0.011, fz - 0.09));

  // sliding doors with big wired-glass windows (outside the front wall so they slide behind it).
  // Three meshes per panel: steel, frame (vertex colours) and glass.
  const doorM = mat({ map: tiled(steel, 1, 1) });
  const frameM = mat({ vertexColors: true, metal: true });
  const winH = WIN.h;
  // safety glass: a faint tint with a wide wire grid, thin enough to leave the faces behind it readable
  const wireTex = canvasTex(80, 180, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(154,163,143,0.1)'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(196,204,182,0.05)'; // a dull reflection across the pane
    for (let y = 0; y < H; y++) { const a = Math.round((y - 30) * 0.55); x.fillRect(a, y, 16, 1); x.fillRect(a + 24, y, 5, 1); }
    x.fillStyle = 'rgba(48,52,42,0.42)';
    for (let i = 1; i < 5; i++) x.fillRect(i * 16, 0, 1, H);
    for (let y = 16; y < H; y += 16) x.fillRect(0, y, W, 1);
  });
  // mipmapped, not nearest: one-pixel wires would crawl in the headset
  wireTex.minFilter = THREE.LinearMipmapLinearFilter; wireTex.magFilter = THREE.LinearFilter; wireTex.generateMipmaps = true;
  const glassM = new THREE.MeshBasicMaterial({ map: wireTex, transparent: true, depthWrite: false });
  function panel(side) {
    const p = new THREE.Group();
    const pw = doorW / 2 + 0.02, cx = side * (WIN.x - pw / 2); // window centre, panel local
    const L = -pw / 2, R = pw / 2, wl = cx - WIN.w / 2, wr = cx + WIN.w / 2;
    // [x0, x1, y0, y1] plates round the opening; the steel texture runs across the whole panel, not per plate
    const steelGeo = mergeGeometries([[L, wl, 0, doorH], [wr, R, 0, doorH], [wl, wr, 0, WIN.y0], [wl, wr, WIN.y1, doorH]].map(([x0, x1, y0, y1]) => {
      const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.04).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
      const P = b.attributes.position, U = b.attributes.uv;
      for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) / pw + 0.5, P.getY(i) / doorH);
      return b;
    }));
    p.add(new THREE.Mesh(steelGeo, doorM));
    const parts = [];
    const bar = (hex, w, h, d, x, y, z) => {
      const b = new THREE.BoxGeometry(w, h, d).translate(x, y, z), c = new THREE.Color(hex), n = b.attributes.position.count;
      b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
      parts.push(b);
    };
    // window frame: a heavy bolted steel ring standing proud on the cabin side, with a dark rubber gasket inside
    const F = 0.034, zf = 0.004, fd = 0.052, FR = 0x737868, GA = 0x1f2119;
    for (const s of [-1, 1]) {
      bar(FR, F, winH + F * 2, fd, cx + s * (WIN.w / 2 + F / 2 - 0.008), WIN.y0 + winH / 2, zf);
      bar(GA, 0.008, winH, 0.03, cx + s * (WIN.w / 2 - 0.011), WIN.y0 + winH / 2, 0.003);
    }
    for (const [y, s] of [[WIN.y0, -1], [WIN.y1, 1]]) {
      bar(FR, WIN.w - 0.016, F, fd - 0.002, cx, y + s * (F / 2 - 0.008), zf);
      bar(GA, WIN.w - 0.016, 0.008, 0.03, cx, y - s * 0.011, 0.003);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bar(0x3a3e36, 0.012, 0.012, 0.006, cx + s * (WIN.w / 2 + F / 2 - 0.008), WIN.y0 + 0.02 + i * (winH - 0.04) / 3, zf + fd / 2 + 0.002);
    // below the window: a riveted armour plate and a kick strip; a rubber seal where the panels meet
    bar(0x565b4f, pw - 0.13, 0.3, 0.008, cx, 0.7, 0.022);
    for (const s of [-1, 1]) for (const y of [0.58, 0.82]) bar(0x3a3e36, 0.014, 0.014, 0.006, cx + s * (pw / 2 - 0.09), y, 0.028);
    bar(0x4a4e45, pw - 0.02, 0.2, 0.008, 0, 0.12, 0.022);
    bar(GA, 0.012, doorH, 0.044, -side * (pw / 2 - 0.006), doorH / 2, 0);
    p.add(new THREE.Mesh(mergeGeometries(parts), frameM));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.w, winH), glassM);
    glass.position.set(cx, WIN.y0 + winH / 2, 0.005); p.add(glass);
    p.position.set(side * pw / 2, 0, fz - 0.065);
    p.userData.closedX = side * pw / 2;
    p.userData.openX = side * (pw / 2 + pw - 0.02);
    p.userData.winX = cx;
    return p;
  }
  const doorL = panel(-1), doorR = panel(1);
  g.add(doorL, doorR);
  // hide the slid-open door panels behind a pocket wall on the outside
  const pocketM = mat({ color: 0x1d1f19 });
  g.add(box(pocketM, sideW + 0.1, h, 0.006, -(doorW / 2 + sideW / 2 + 0.05), h / 2, fz - 0.093));
  g.add(box(pocketM, sideW + 0.1, h, 0.006, (doorW / 2 + sideW / 2 + 0.05), h / 2, fz - 0.093));

  // ---- control panel (src/cabin/panel.js) + signage (src/cabin/signs.js) ----
  const ctrlPanel = buildPanel();
  ctrlPanel.group.position.set(0.78, 0, fz + 0.035);
  g.add(ctrlPanel.group);
  const closeHit = ctrlPanel.closeHit;
  const signs = buildSigns();
  g.add(signs.group);

  // ---- light ----
  // recessed fluorescent fixture: steel frame + diffuser
  const lightPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.28), flat({ color: PAL.fluoro }));
  lightPanel.rotation.x = Math.PI / 2; lightPanel.position.set(0, h - 0.012, 0.1); g.add(lightPanel);
  const fixM = mat({ color: 0x4a4e45, metal: true });
  g.add(box(fixM, 1.1, 0.025, 0.04, 0, h - 0.012, 0.1 - 0.16));
  g.add(box(fixM, 1.1, 0.025, 0.04, 0, h - 0.012, 0.1 + 0.16));
  g.add(box(fixM, 0.04, 0.025, 0.28, -0.53, h - 0.012, 0.1));
  g.add(box(fixM, 0.04, 0.025, 0.28, 0.53, h - 0.012, 0.1));
  const light = new THREE.PointLight(0xd9dfc2, 2.95, 7, 1.6); // dim greenish-white fluorescent
  light.position.set(0, h - 0.2, 0.1); g.add(light);

  // ---- the panes: blood, scratches, breath, cracks... (glass.js; printed by contact.js) ----
  const glass = createGlass({ doorL, doorR, WIN });

  // merge every static cabin mesh that shares a material (walls, trims, rails, plates, signs, panel plate);
  // doors slide, the CLOSE hit box is raycast and the buttons press, so they stay separate
  doorL.userData.keep = doorR.userData.keep = true;
  closeHit.userData.keep = true;
  lightPanel.userData.keep = true;
  bakeStatic(g);

  return {
    group: g, doorL, doorR, glass, closeHit, panel: ctrlPanel, signs, light, lightPanel,
    setDisplay: (n, arrow) => ctrlPanel.setDisplay(n, arrow), setStreak: (m) => ctrlPanel.setStreak(m),
    /** t: 0 closed .. 1 open */
    setDoor(t) {
      const e = t * t * (3 - 2 * t);
      for (const p of [doorL, doorR]) p.position.x = p.userData.closedX + (p.userData.openX - p.userData.closedX) * e;
    },
    setHover(on) { ctrlPanel.setHover(on); },
    pressAnim(t) { if (t > 0) ctrlPanel.press('close'); },
    setLight(v) { glass.setLight(Math.min(1, v)); light.intensity = 2.95 * v; lightPanel.material.color.setHex(PAL.fluoro).multiplyScalar(0.2 + 0.8 * Math.min(1, v)); },
  };
}
