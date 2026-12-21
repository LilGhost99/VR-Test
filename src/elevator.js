// The elevator cabin. Player stands near the origin facing -Z (the doors).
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

export const CAB = { w: 2.0, d: 2.0, h: 2.4, doorW: 1.1, doorH: 2.1, frontZ: -1.0 };
/** The window in each door panel, world coordinates with the doors shut: centred on x = ±x, y0..y1, w wide.
 *  outerZ = the solid outer face of the doors, glassZ = the pane, eyeZ = where the player usually stands. */
export const WIN = { x: 0.27, w: 0.4, y0: 1.04, y1: 1.94, cy: 1.49, h: 0.9, outerZ: -1.105, glassZ: -1.06, eyeZ: 0.3 };
/** World x (times ±1) where something at depth z must be to look centred in a window from the middle of the cabin:
 *  the further behind the glass, the further out. */
export const winFaceX = (z) => WIN.x * (WIN.eyeZ - z) / (WIN.eyeZ - WIN.glassZ);

export function buildElevator() {
  const g = new THREE.Group();
  const steel = TEX.steel();
  const wallM = mat({ map: tiled(steel, 2, 1) });
  const sideM = mat({ map: tiled(steel, 3, 1) });
  const floorM = mat({ map: tiled(TEX.diamondPlate(), 3, 3) });
  const ceilM = mat({ map: tiled(TEX.ceiling(), 2, 2) });
  const trimM = mat({ color: 0x3a3e36, metal: true });

  const { w, d, h, doorW, doorH, frontZ } = CAB;
  g.add(box(floorM, w, 0.05, d, 0, -0.025, 0));
  g.add(box(ceilM, w, 0.05, d, 0, h + 0.025, 0));
  g.add(box(sideM, 0.05, h, d, -w / 2 - 0.025, h / 2, 0));
  g.add(box(sideM, 0.05, h, d, w / 2 + 0.025, h / 2, 0));
  g.add(box(wallM, w, h, 0.05, 0, h / 2, d / 2 + 0.025));
  // handrail on brackets (steel edge: the only slightly brighter metal in the cabin)
  const railM = mat({ color: 0x8b9184, metal: true });
  const bracketM = mat({ color: 0x4a4e45, metal: true });
  g.add(box(railM, w - 0.2, 0.045, 0.045, 0, 0.95, d / 2 - 0.07));
  g.add(box(railM, 0.045, 0.045, d - 0.3, -w / 2 + 0.07, 0.95, 0.1));
  g.add(box(railM, 0.045, 0.045, d - 0.3, w / 2 - 0.07, 0.95, 0.1));
  for (const x of [-0.65, 0, 0.65]) g.add(box(bracketM, 0.03, 0.03, 0.06, x, 0.95, d / 2 - 0.03));
  for (const z of [-0.55, 0.1, 0.75]) for (const sx of [-1, 1]) g.add(box(bracketM, 0.06, 0.03, 0.03, sx * (w / 2 - 0.03), 0.95, z));
  // diamond-plate kick plates around the base of the walls (real relief, catches the light)
  const kickM = mat({ map: tiled(TEX.diamondPlate(), 4, 0.25), metal: true });
  g.add(box(kickM, w - 0.02, 0.16, 0.012, 0, 0.08, d / 2 - 0.006));
  g.add(box(kickM, 0.012, 0.16, d - 0.02, -w / 2 + 0.006, 0.08, 0));
  g.add(box(kickM, 0.012, 0.16, d - 0.02, w / 2 - 0.006, 0.08, 0));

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
  const lightPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.25), flat({ color: PAL.fluoro }));
  lightPanel.rotation.x = Math.PI / 2; lightPanel.position.set(0, h - 0.012, 0.1); g.add(lightPanel);
  const fixM = mat({ color: 0x4a4e45, metal: true });
  g.add(box(fixM, 0.9, 0.025, 0.04, 0, h - 0.012, 0.1 - 0.145));
  g.add(box(fixM, 0.9, 0.025, 0.04, 0, h - 0.012, 0.1 + 0.145));
  g.add(box(fixM, 0.04, 0.025, 0.25, -0.43, h - 0.012, 0.1));
  g.add(box(fixM, 0.04, 0.025, 0.25, 0.43, h - 0.012, 0.1));
  const light = new THREE.PointLight(0xd9dfc2, 2.3, 6, 1.6); // dim greenish-white fluorescent
  light.position.set(0, h - 0.2, 0.1); g.add(light);

  // ---- marks left on the outside of the door windows (they stay for the whole ride) ----
  // kinds: 'blood' handprint whose drips run down over time, 'scratch' claw marks in the glass,
  //        'fog' breath on the glass that fades, 'smudge' greasy face/hand print.
  // all door marks are deliberate pixel blocks at low res (oxblood blood, bone-grey scratches, breath)
  const px = (x, c, list) => { x.fillStyle = c; for (const [a, b, w, h] of list) x.fillRect(a, b, w, h); };
  const OX = 'rgba(94,28,22,0.95)', OXD = 'rgba(62,18,14,0.95)', OXL = 'rgba(122,44,32,0.9)';
  const TEXS = {
    blood: [0, 1, 2].map((k) => canvasTex(16, 20, (x) => {
      x.clearRect(0, 0, 16, 20);
      px(x, OX, [[4, 11, 8, 7], [3, 13, 10, 4], [5, 18, 6, 1]]);                           // palm
      px(x, OX, [[4 + k % 2, 5, 2, 6], [6, 3, 2, 8], [9, 4 - (k === 1 ? 1 : 0), 2, 7], [11, 6, 2, 5]]); // fingers
      px(x, OX, [[1, 11, 3, 2], [2, 10, 2, 2]]);                                            // thumb
      px(x, OXD, [[5, 15, 6, 2], [7, 12, 2, 2]]); px(x, OXL, [[5, 11, 2, 1], [9, 12, 1, 1]]);
      if (k === 2) px(x, 'rgba(94,28,22,0.45)', [[3, 2, 10, 17]]);                          // smeared
    })),
    drip: canvasTex(4, 32, (x) => {
      x.clearRect(0, 0, 4, 32);
      px(x, OX, [[1, 0, 2, 26]]); px(x, OXD, [[1, 26, 2, 2], [0, 28, 4, 3]]); px(x, OXL, [[1, 4, 1, 8]]);
    }),
    scratch: [0, 1].map((k) => canvasTex(24, 24, (x) => {
      x.clearRect(0, 0, 24, 24);
      for (let i = 0; i < 4; i++) for (let y = 2 + i; y < 22 - i; y++) {
        const cx = 4 + i * 4 + Math.round(Math.sin((y + k * 5) * 0.25) * 1.5);
        x.fillStyle = y % 5 === 0 ? 'rgba(230,226,208,0.85)' : 'rgba(200,204,188,0.6)'; x.fillRect(cx, y, 1, 1);
        if (y < 6 + i) { x.fillStyle = 'rgba(230,226,208,0.35)'; x.fillRect(cx + 1, y, 1, 1); }
      }
    })),
    fog: canvasTex(16, 16, (x) => {
      x.clearRect(0, 0, 16, 16);
      px(x, 'rgba(206,212,196,0.22)', [[3, 3, 10, 10], [2, 5, 12, 6], [5, 2, 6, 12]]);
      px(x, 'rgba(216,222,206,0.3)', [[5, 5, 6, 6], [4, 6, 8, 4]]);
    }),
    smudge: canvasTex(16, 20, (x) => {
      x.clearRect(0, 0, 16, 20);
      px(x, 'rgba(188,180,156,0.25)', [[3, 3, 10, 14], [2, 5, 12, 10], [4, 2, 8, 16]]);
      px(x, 'rgba(150,142,120,0.3)', [[4, 7, 2, 1], [10, 7, 2, 1], [6, 13, 4, 1]]);
    }),
  };
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  const decals = [];
  let seq = 0; // stacking order: every mark gets its own depth
  const SIZE = { blood: [0.14, 0.175], scratch: [0.17, 0.17], fog: [0.2, 0.2], smudge: [0.14, 0.18] };
  const KEEP = { blood: 3, scratch: 4, smudge: 2 }; // marks per window; older ones wear off so the glass never fills up
  const FACE_R = 0.12;                              // half a face: marks land around it, not on it
  /** Leave a mark near the world point (wx, wy) = the attacker's face (for breath, its mouth: it fades);
   *  everything else lands beside / below the face, and marks already under it are rubbed thin. */
  function addDecal(kind, wx = 0, wy = 1.5) {
    const panelObj = wx < 0 ? doorL : doorR, cx = panelObj.userData.winX;
    const tex = Array.isArray(TEXS[kind]) ? TEXS[kind][Math.floor(Math.random() * TEXS[kind].length)] : TEXS[kind];
    const size = SIZE[kind], mx = WIN.w / 2 - size[0] / 2 - 0.005, y0 = WIN.y0 + size[1] / 2 + 0.01, y1 = WIN.y1 - size[1] / 2 - 0.01;
    const fx = Math.max(-WIN.w / 2, Math.min(WIN.w / 2, wx - panelObj.userData.closedX - cx)), fy = Math.max(WIN.y0, Math.min(WIN.y1, wy)); // face, window local
    const mine = decals.filter((d) => d.parent === panelObj && KEEP[d.userData.kind]);
    let lx = 0, ly = 0, best = -1e9;
    for (let i = 0; i < 14; i++) {
      const x = kind === 'fog' ? fx + (Math.random() - 0.5) * 0.04 : (Math.random() * 2 - 1) * mx;
      const y = kind === 'fog' ? fy : fy - 0.12 + (Math.random() - 0.5) * 0.75;
      const px_ = Math.max(-mx, Math.min(mx, x)), py = Math.max(y0, Math.min(y1, y));
      let score = Math.random() * 0.1 - Math.abs(py - fy) * 0.25 + Math.min(0, Math.hypot(px_ - fx, py - fy) - FACE_R - size[1] / 2) * 6;
      for (const d of mine) score += Math.min(0, Math.hypot(px_ + cx - d.position.x, py - d.position.y) - 0.15) * 2; // spread out
      if (score > best) { best = score; lx = px_; ly = py; }
      if (kind === 'fog') break;
    }
    if (KEEP[kind]) {
      for (const d of mine) if (Math.hypot(d.position.x - cx - fx, d.position.y - fy) < FACE_R + 0.03) d.userData.want = Math.min(d.userData.want, 0.35);
      const same = mine.filter((d) => d.userData.kind === kind && d.userData.want > 0);
      for (let i = 0; i <= same.length - KEEP[kind]; i++) same[i].userData.want = 0;
    }
    const m = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    lx += cx;
    m.scale.set(size[0], size[1], 1);
    m.position.set(lx, ly, -0.024 - (seq = (seq + 1) % 40) * 0.0004);
    m.rotation.set(0, Math.PI, kind === 'fog' ? 0 : (Math.random() - 0.5) * 0.7);
    m.userData = { kind, t: 0, want: 1 };
    panelObj.add(m); decals.push(m);
    if (kind === 'blood') { // 1-3 drips that run down the glass over a few seconds
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const d = new THREE.Mesh(decalGeo, new THREE.MeshBasicMaterial({ map: TEXS.drip, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }));
        d.userData = { kind: 'drip', t: 0, want: 1, owner: m, len: 0.15 + Math.random() * 0.45, speed: 0.025 + Math.random() * 0.05, top: ly - 0.04, delay: Math.random() * 1.2 };
        d.position.set(lx + (Math.random() - 0.5) * 0.08, ly, -0.025 - (seq = (seq + 1) % 40) * 0.0004);
        d.rotation.y = Math.PI; d.scale.set(0.014, 0.001, 1);
        panelObj.add(d); decals.push(d);
      }
    }
    while (decals.length > 40) decals.shift().removeFromParent();
    return m;
  }
  function updateDecals(dt) {
    for (let i = decals.length - 1; i >= 0; i--) {
      const d = decals[i], u = d.userData; u.t += dt;
      if (u.owner) u.want = u.owner.userData.want;
      if (u.kind === 'drip' && u.t > u.delay) {
        const L = Math.min(u.len, (u.t - u.delay) * u.speed * (1 + Math.sin(u.t * 3) * 0.3));
        d.scale.y = Math.max(0.001, L); d.position.y = u.top - L / 2;
      }
      if (u.kind === 'fog') d.material.opacity = Math.max(0, 0.75 * (1 - u.t / 2.5));
      else if (d.material.opacity !== u.want) d.material.opacity = Math.max(u.want, d.material.opacity - dt * 0.8);
      if (d.material.opacity <= 0) { d.removeFromParent(); decals.splice(i, 1); }
    }
  }
  function clearDecals() { while (decals.length) decals.pop().removeFromParent(); }

  // merge every static cabin mesh that shares a material (walls, trims, rails, plates, signs, panel plate);
  // doors slide, the CLOSE hit box is raycast and the buttons press, so they stay separate
  doorL.userData.keep = doorR.userData.keep = true;
  closeHit.userData.keep = true;
  lightPanel.userData.keep = true;
  bakeStatic(g);

  return {
    group: g, doorL, doorR, addDecal, updateDecals, clearDecals,
    addHandprint: () => addDecal('blood', Math.random() - 0.5, 1.5), clearHandprints: clearDecals, closeHit, panel: ctrlPanel, signs, light, lightPanel,
    setDisplay: (n, arrow) => ctrlPanel.setDisplay(n, arrow),
    /** t: 0 closed .. 1 open */
    setDoor(t) {
      const e = t * t * (3 - 2 * t);
      for (const p of [doorL, doorR]) p.position.x = p.userData.closedX + (p.userData.openX - p.userData.closedX) * e;
    },
    setHover(on) { ctrlPanel.setHover(on); },
    pressAnim(t) { if (t > 0) ctrlPanel.press('close'); },
    setLight(v) { light.intensity = 2.3 * v; lightPanel.material.color.setHex(PAL.fluoro).multiplyScalar(0.2 + 0.8 * Math.min(1, v)); },
  };
}
