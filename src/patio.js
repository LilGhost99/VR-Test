// Ground floor: the doors open onto a short covered passage and a night-time courtyard (the way out).
// Same interface as buildCorridor(): { group, theme, lightSpecs[3], height, update(dt), dispose() }.
import * as THREE from 'three';
import { mat, flat, TEX, canvasTex, noiseFill, stains, drips, makeRng } from './psx.js';
import { COR, bakeStatic, disposeOwned } from './corridor.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.userData.shared = true;
function box(m, w, h, d, x, y, z) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
function tiled(tex, rx, ry) { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; t.userData.owned = true; return t; }
/** Mark a texture created for this courtyard so dispose() frees it. */
function own(t) { t.userData.owned = true; return t; }

/** Concatenate geometries (non-indexed) with a flat vertex colour each: one mesh for many parts. */
function mergeColored(parts) {
  const P = [], N = [], C = [], U = [];
  for (const [geo, color] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(color);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    U.push(...(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2)));
    for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return out;
}
function bx(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); return g;
}

// ---------- textures ----------
function facadeTex(seed, cols, rows) {
  return own(canvasTex(128, 256, (g, w, h) => {
    const rng = makeRng(seed);
    noiseFill(g, w, h, 0x3a3631, 16, rng);
    stains(g, w, h, rng, 30, '#15120f', 8);
    drips(g, w, h, rng, 40, '#100e0c');
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, r * rh + rh - 3, w, 2); // floor ledges
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.22, y = r * rh + rh * 0.22, ww = cw * 0.56, hh = rh * 0.5;
        const lit = rng() < 0.22;
        if (lit) {
          const warm = rng() < 0.8;
          g.fillStyle = warm ? '#d9a65a' : '#8fb0d8';
          g.fillRect(x, y, ww, hh);
          g.fillStyle = 'rgba(80,40,10,0.35)'; g.fillRect(x, y, ww, hh * 0.35); // curtain shadow
          if (rng() < 0.3) { g.fillStyle = 'rgba(20,10,5,0.8)'; g.fillRect(x + ww * 0.45, y + hh * 0.3, ww * 0.22, hh * 0.7); } // silhouette
        } else {
          g.fillStyle = rng() < 0.5 ? '#0b0d12' : '#14171d';
          g.fillRect(x, y, ww, hh);
        }
        g.fillStyle = '#25221e'; g.fillRect(x - 1, y + hh, ww + 2, 2); // sill
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x + ww / 2, y, 1, hh); // mullion
      }
    }
  }));
}
function pavingTex() {
  return own(canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(41);
    noiseFill(g, w, h, 0x2c2c2e, 18, rng);
    g.fillStyle = '#121214';
    for (let y = 0; y < h; y += 16) { g.fillRect(0, y, w, 1); for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) g.fillRect(x, y, 1, 16); }
    stains(g, w, h, rng, 18, '#0a0a0c', 6);
    stains(g, w, h, rng, 10, '#6a7a90', 3); // wet glints
    g.fillStyle = 'rgba(40,60,30,0.5)'; for (let i = 0; i < 30; i++) g.fillRect((rng() * w) | 0, (rng() * h) | 0, 1, 1); // moss
  }));
}
function puddleTex() {
  return own(canvasTex(32, 32, (g, w, h) => {
    const gr = g.createRadialGradient(16, 16, 2, 16, 16, 16);
    gr.addColorStop(0, 'rgba(120,150,190,0.55)'); gr.addColorStop(0.7, 'rgba(60,80,110,0.45)'); gr.addColorStop(1, 'rgba(60,80,110,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }));
}
function grassTex() {
  return own(canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(77);
    noiseFill(g, w, h, 0x1e2a18, 24, rng);
    for (let i = 0; i < 60; i++) { g.fillStyle = rng() < 0.5 ? '#2b3a20' : '#141c10'; g.fillRect((rng() * w) | 0, (rng() * h) | 0, 1, 2); }
  }));
}
function clothTex(color, seed) {
  return own(canvasTex(16, 16, (g, w, h) => { noiseFill(g, w, h, color, 18, makeRng(seed)); stains(g, w, h, makeRng(seed + 1), 4, '#000', 3); }));
}

export function buildPatio(rng, opts = {}) {
  const g = new THREE.Group();
  const S = COR.start;                    // -1.12
  const vh = 2.8;                          // vestibule ceiling height
  const vEnd = S - 3.2;                    // end of the covered passage
  const W = 9.0, cz0 = vEnd, cz1 = vEnd - 14; // courtyard
  const czc = (cz0 + cz1) / 2;
  const wallH = 10;
  const theme = { fog: 0x0a1020, light: 0xbcd0ff, sky: 0x0a1020, outdoor: true };
  const vc = mat({ vertexColors: true }); // shared by gate, trees, benches and lamp posts -> merged into one mesh

  // ---------- covered passage (concrete + glass) ----------
  const concrete = mat({ map: tiled(TEX.concrete(0x55524c, 'pv'), 2, 1.5) });
  const darkFrame = mat({ color: 0x1a1c1f });
  g.add(box(mat({ map: tiled(TEX.tile(), 2, 3) }), 2.4, 0.05, 3.2, 0, -0.025, S - 1.6));
  g.add(box(mat({ map: tiled(TEX.ceiling(), 1.5, 2) }), 2.4, 0.05, 3.2, 0, vh + 0.025, S - 1.6));
  const glassM = new THREE.MeshBasicMaterial({ color: 0x223040, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    // low concrete wall + glass panes above (you can see the courtyard through them)
    g.add(box(concrete, 0.08, 0.9, 3.2, s * 1.24, 0.45, S - 1.6));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.2, vh - 0.9), glassM);
    glass.rotation.y = Math.PI / 2; glass.position.set(s * 1.24, 0.9 + (vh - 0.9) / 2, S - 1.6); g.add(glass);
    for (let z = S - 0.1; z > vEnd - 0.05; z -= 1.05) g.add(box(darkFrame, 0.06, vh - 0.9, 0.06, s * 1.24, 0.9 + (vh - 0.9) / 2, z));
    // open glass exit doors at the end, swung outward
    const door = new THREE.Group();
    door.add(box(darkFrame, 0.04, 2.3, 0.04, 0, 1.15, 0)); door.add(box(darkFrame, 0.04, 2.3, 0.04, s * -0.58, 1.15, 0));
    door.add(box(darkFrame, 0.6, 0.06, 0.04, s * -0.29, 2.28, 0)); door.add(box(darkFrame, 0.6, 0.06, 0.04, s * -0.29, 0.03, 0));
    const dg = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 2.2), glass.material); dg.position.set(s * -0.29, 1.15, 0); door.add(dg);
    door.position.set(s * 1.2, 0, vEnd); door.rotation.y = s * -1.1; g.add(door);
  }
  g.add(box(darkFrame, 2.5, 0.12, 0.1, 0, vh - 0.06, vEnd)); // door header
  // near wall around the elevator opening (like corridor.js)
  const nearM = mat({ color: 0x1b1a18 });
  const w = COR.w;
  g.add(box(nearM, (w - 1.1) / 2, vh, 0.04, -(0.55 + (w - 1.1) / 4), vh / 2, S));
  g.add(box(nearM, (w - 1.1) / 2, vh, 0.04, (0.55 + (w - 1.1) / 4), vh / 2, S));
  g.add(box(nearM, 1.1, vh - 2.1, 0.04, 0, 2.1 + (vh - 2.1) / 2, S));
  // "EXIT" sign glowing over the glass doors
  const exitTex = own(canvasTex(64, 24, (x) => {
    x.fillStyle = '#0a2a12'; x.fillRect(0, 0, 64, 24);
    x.fillStyle = '#4dff7a'; x.font = 'bold 15px "Courier New", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('EXIT', 32, 13);
  }));
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.13), flat({ map: exitTex }));
  exitSign.position.set(0, vh - 0.22, vEnd + 0.07); exitSign.rotation.y = Math.PI; g.add(exitSign);
  const exitSign2 = exitSign.clone(); exitSign2.rotation.y = 0; exitSign2.position.z = vEnd + 0.09; g.add(exitSign2);
  // ceiling tube light in the passage
  const tube = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 1.2), flat({ color: 0xc8d4e8 }));
  tube.rotation.x = Math.PI / 2; tube.position.set(0, vh - 0.01, S - 1.5); g.add(tube);

  // slab between this storey and the one above (seen through the door windows during the descent)
  const slabH = COR.storey - vh;
  g.add(box(mat({ map: TEX.slab((opts.floor ?? 1) + 1) }), w + 1.0, slabH, 0.3, 0, vh + slabH / 2, S - 0.15));

  // ---------- courtyard ground ----------
  const paving = mat({ map: tiled(pavingTex(), W / 1.2, 14 / 1.2) });
  g.add(box(paving, W, 0.05, 14, 0, -0.025, czc));
  // building we just came out of: facade above / around the passage
  const fT = facadeTex(11, 6, 8), fL = facadeTex(23, 8, 8), fR = facadeTex(37, 8, 8), fF = facadeTex(51, 6, 8);
  const facade = (tex, rx) => flat({ map: tiled(tex, rx, 1) });
  const back = facade(fT, 1);
  g.add(box(back, (W - 2.5) / 2, wallH, 0.3, -(1.25 + (W - 2.5) / 4), wallH / 2, cz0 + 0.15));
  g.add(box(back, (W - 2.5) / 2, wallH, 0.3, (1.25 + (W - 2.5) / 4), wallH / 2, cz0 + 0.15));
  g.add(box(back, 2.5, wallH - vh, 0.3, 0, vh + (wallH - vh) / 2, cz0 + 0.15));
  g.add(box(facade(fL, 1.5), 0.3, wallH, 14, -W / 2 - 0.15, wallH / 2, czc));
  g.add(box(facade(fR, 1.5), 0.3, wallH, 14, W / 2 + 0.15, wallH / 2, czc));
  // far wall with the gate opening (x ±1.4, y 0..3)
  const far = facade(fF, 1);
  g.add(box(far, (W - 2.8) / 2, wallH, 0.3, -(1.4 + (W - 2.8) / 4), wallH / 2, cz1 - 0.15));
  g.add(box(far, (W - 2.8) / 2, wallH, 0.3, (1.4 + (W - 2.8) / 4), wallH / 2, cz1 - 0.15));
  g.add(box(far, 2.8, wallH - 3, 0.3, 0, 3 + (wallH - 3) / 2, cz1 - 0.15));

  // ---------- the iron gate (one merged mesh) + the street beyond ----------
  const gateParts = [];
  const iron = 0x16171a;
  for (let x = -1.3; x <= 1.31; x += 0.13) gateParts.push([bx(0.025, 2.4, 0.025, x, 1.2, 0), iron]);
  gateParts.push([bx(2.7, 0.05, 0.04, 0, 0.15, 0), iron], [bx(2.7, 0.05, 0.04, 0, 2.2, 0), iron], [bx(2.7, 0.04, 0.04, 0, 1.2, 0), iron]);
  for (let x = -1.3; x <= 1.31; x += 0.13) gateParts.push([bx(0.05, 0.08, 0.05, x, 2.45, 0, 0.78), iron]); // spikes
  const gate = new THREE.Mesh(mergeColored(gateParts), vc);
  gate.position.set(0.25, 0, cz1 - 0.15); gate.rotation.y = 0.35; // left ajar: the way out
  g.add(gate);
  const street = mat({ map: tiled(TEX.wetConcrete(), 4, 2) });
  g.add(box(street, 8, 0.05, 5, 0, -0.03, cz1 - 2.8));
  g.add(box(mat({ color: 0x0c0d10 }), 12, 6, 0.3, 0, 3, cz1 - 5.6)); // building across the street
  const streetGlow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 10),
    new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.18, depthWrite: false }));
  streetGlow.rotation.x = -Math.PI / 2; streetGlow.position.set(1.2, 0.02, cz1 - 2.6); g.add(streetGlow);

  // ---------- sky + moon (ignore fog so they read as far away) ----------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, 16), new THREE.MeshBasicMaterial({ color: 0x0d1526, fog: false, side: THREE.DoubleSide }));
  sky.rotation.x = Math.PI / 2; sky.position.set(0, wallH + 0.5, czc); g.add(sky);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.9, 14), new THREE.MeshBasicMaterial({ color: 0xdfe6d0, fog: false }));
  moon.position.set(-1.8, wallH + 0.4, cz1 + 3); moon.rotation.x = Math.PI / 2; g.add(moon);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(2.2, 14), new THREE.MeshBasicMaterial({ color: 0x6f7f9a, transparent: true, opacity: 0.25, fog: false, depthWrite: false }));
  halo.position.set(-1.8, wallH + 0.42, cz1 + 3); halo.rotation.x = Math.PI / 2; g.add(halo);

  // ---------- trees + planters (merged per tree) ----------
  const trees = [];
  const treeSpots = [[-3.3, cz0 - 3.5], [3.4, cz0 - 6.5], [-3.1, cz0 - 11], [3.2, cz0 - 12.2]];
  for (const [tx, tz] of treeSpots) {
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.09, 0.14, 2.2, 6); trunk.translate(0, 1.1 + 0.45, 0); parts.push([trunk, 0x3a2a1e]);
    const lean = rng.range(-0.2, 0.2);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.ConeGeometry(1.1 - i * 0.25, 1.3, 7); c.translate(lean * i, 2.4 + i * 0.75, 0);
      parts.push([c, [0x18261a, 0x1d2e1f, 0x223524][i]]);
    }
    const planter = bx(1.4, 0.45, 1.4, 0, 0.225, 0); parts.push([planter, 0x4a4640]);
    const soil = bx(1.25, 0.05, 1.25, 0, 0.45, 0); parts.push([soil, 0x1a140f]);
    const t = new THREE.Mesh(mergeColored(parts), vc);
    t.position.set(tx, 0, tz); t.rotation.y = rng.range(0, 6.28); g.add(t); trees.push(t);
  }
  // patch of overgrown grass in the middle
  const grass = new THREE.Mesh(new THREE.CircleGeometry(1.9, 9), mat({ map: tiled(grassTex(), 3, 3) }));
  grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0.006, czc - 0.5); g.add(grass);

  // ---------- broken fountain ----------
  {
    const parts = [];
    const ring = new THREE.CylinderGeometry(1.15, 1.25, 0.5, 12, 1, true); ring.translate(0, 0.25, 0); parts.push([ring, 0x6b665d]);
    const rim = new THREE.TorusGeometry(1.18, 0.08, 4, 12); rim.rotateX(Math.PI / 2); rim.translate(0, 0.5, 0); parts.push([rim, 0x7a756b]);
    const col = new THREE.CylinderGeometry(0.14, 0.18, 1.1, 7); col.translate(0, 0.55, 0); parts.push([col, 0x6b665d]);
    const bowl = new THREE.CylinderGeometry(0.5, 0.15, 0.22, 9); bowl.rotateZ(0.5); bowl.translate(0.25, 1.05, 0.1); parts.push([bowl, 0x5c584f]); // cracked, tilted
    const chunk = bx(0.3, 0.18, 0.22, 0.75, 0.09, 0.6, 0.7); parts.push([chunk, 0x5c584f]);
    const f = new THREE.Mesh(mergeColored(parts), mat({ vertexColors: true, side: THREE.DoubleSide }));
    f.position.set(0, 0, czc - 0.5); g.add(f);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.12, 12), flat({ color: 0x0e1a22 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.3, czc - 0.5); g.add(water);
  }

  // ---------- benches (merged) ----------
  const benchParts = [];
  const benchAt = (x, z, ry) => {
    const wood = 0x4b3626, metal = 0x1d1f22;
    for (let i = 0; i < 3; i++) benchParts.push([bx(1.5, 0.04, 0.12, 0, 0.45, -0.14 + i * 0.14).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)).translate(x, 0, z), wood]);
    benchParts.push([bx(1.5, 0.3, 0.04, 0, 0.72, -0.24).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)).translate(x, 0, z), wood]);
    for (const s of [-0.65, 0.65]) benchParts.push([bx(0.06, 0.45, 0.4, s, 0.22, -0.05).applyMatrix4(new THREE.Matrix4().makeRotationY(ry)).translate(x, 0, z), metal]);
  };
  benchAt(-W / 2 + 0.55, cz0 - 7.5, Math.PI / 2);
  benchAt(W / 2 - 0.55, cz0 - 3.2, -Math.PI / 2);
  benchAt(W / 2 - 0.55, cz0 - 9.6, -Math.PI / 2);
  g.add(new THREE.Mesh(mergeColored(benchParts), vc));

  // ---------- a cat on the left bench, eyes catching the light ----------
  const cat = new THREE.Group();
  const catM = mat({ color: 0x111111 });
  cat.add(box(catM, 0.14, 0.14, 0.28, 0, 0.55, 0));
  cat.add(box(catM, 0.12, 0.11, 0.11, 0, 0.66, 0.15));
  cat.add(box(catM, 0.03, 0.05, 0.02, -0.035, 0.73, 0.16)); cat.add(box(catM, 0.03, 0.05, 0.02, 0.035, 0.73, 0.16));
  const tail = box(catM, 0.03, 0.03, 0.26, 0, 0.5, -0.24); tail.rotation.x = 0.5; tail.userData.keep = true; cat.add(tail);
  const eyeM = flat({ color: 0x9cff6a });
  const eyeGeo = mergeColored([[bx(0.022, 0.014, 0.01, -0.028, 0.675, 0.206), 0xffffff], [bx(0.022, 0.014, 0.01, 0.028, 0.675, 0.206), 0xffffff]]);
  const eyeL = new THREE.Mesh(eyeGeo, eyeM), eyeR = eyeL; // both eyes in one mesh: they blink together
  eyeL.userData.keep = true;
  cat.add(eyeL);
  cat.position.set(-W / 2 + 0.55, 0, cz0 - 7.2); cat.rotation.y = Math.PI * 0.75; g.add(cat);

  // ---------- laundry line across the courtyard ----------
  {
    const y = 4.2, z = cz0 - 5.2;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, W, 3), mat({ color: 0x222222 }));
    line.rotation.z = Math.PI / 2; line.position.set(0, y, z); g.add(line);
    const cloths = [[-2.6, 0x8a2a2a, 0.5, 0.7], [-1.7, 0xb8b4a8, 0.4, 0.55], [-0.4, 0x2c3c5a, 0.6, 0.8], [1.1, 0xd8d0c0, 0.35, 0.9], [2.4, 0x3c5a34, 0.5, 0.6]];
    for (const [x, c, cw, ch] of cloths) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat({ map: clothTex(c, (x * 10) | 0), side: THREE.DoubleSide }));
      cl.position.set(x, y - ch / 2, z); cl.userData.phase = rng() * 6; cl.userData.keep = true; g.add(cl); trees.push(cl);
    }
  }

  // ---------- lamp posts ----------
  const lampParts = [];
  const lampHeads = [];
  const headM = flat({ color: 0xffe0a8 });
  const poolM = new THREE.MeshBasicMaterial({ color: 0xffcf80, transparent: true, opacity: 0.12, depthWrite: false });
  const lampSpots = [[-W / 2 + 0.5, cz0 - 4.8], [W / 2 - 0.5, cz0 - 11.5]];
  for (const [lx, lz] of lampSpots) {
    const post = new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6); post.translate(lx, 1.6, lz); lampParts.push([post, 0x1b1c1e]);
    const dir = lx < 0 ? 1 : -1;
    lampParts.push([bx(0.5, 0.04, 0.04, lx + dir * 0.22, 3.15, lz), 0x1b1c1e]);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.18, 7), headM.clone());
    head.userData.keep = true; // the far one flickers on its own
    head.position.set(lx + dir * 0.45, 3.05, lz); g.add(head); lampHeads.push(head);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.4, 12), poolM);
    pool.rotation.x = -Math.PI / 2; pool.position.set(lx + dir * 0.45, 0.012, lz); g.add(pool);
  }
  g.add(new THREE.Mesh(mergeColored(lampParts), vc));

  // ---------- puddles (fake reflections) ----------
  const pM = new THREE.MeshBasicMaterial({ map: puddleTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(rng.range(0.4, 1.0), 9), pM);
    p.rotation.x = -Math.PI / 2; p.scale.set(1, rng.range(0.5, 1), 1);
    p.position.set(rng.range(-3.5, 3.5), 0.008, rng.range(cz1 + 1, cz0 - 1)); g.add(p);
  }

  // ---------- rain: short falling streaks, one LineSegments object ----------
  const N = 600, DROP = 0.22;
  const pos = new Float32Array(N * 6), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = rng.range(-W / 2, W / 2), y = rng.range(0, wallH), z = rng.range(cz1, cz0 + 2.5);
    pos.set([x, y, z, x + 0.02, y + DROP, z], i * 6);
    speed[i] = rng.range(6, 9);
  }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x8fa6c4, transparent: true, opacity: 0.35, depthWrite: false }));
  rain.frustumCulled = false;
  g.add(rain);

  // three real lights: passage, near lamp, far lamp
  const lightSpecs = [
    { x: 0, y: vh - 0.3, z: S - 1.5, color: 0xc8d4ff, base: 1.8, k: 1 },
    { x: lampSpots[0][0] + 0.45, y: 2.9, z: lampSpots[0][1], color: 0xffd9a0, base: 3.0, k: 1 },
    { x: lampSpots[1][0] - 0.45, y: 2.9, z: lampSpots[1][1], color: 0xffd9a0, base: 3.0, k: 1 },
  ];

  const owned = bakeStatic(g);
  headM.dispose(); // only its clones are in use

  let t = 0, flickT = 1, blinkT = 3;
  return {
    group: g, theme, lightSpecs, height: vh,
    update(dt) {
      t += dt;
      const a = rainGeo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        let y = a[i * 6 + 1] - speed[i] * dt;
        if (y < 0) y += wallH;
        a[i * 6 + 1] = y; a[i * 6 + 4] = y + DROP;
      }
      rainGeo.attributes.position.needsUpdate = true;
      // far lamp buzzes and flickers now and then
      flickT -= dt;
      if (flickT < 0) {
        flickT = rng.range(0.05, 0.5);
        const k = rng() < 0.15 ? rng.range(0.15, 0.6) : 1;
        lightSpecs[2].k = k; lampHeads[1].material.color.setHex(0xffe0a8).multiplyScalar(0.3 + 0.7 * k);
      }
      // the cat blinks and flicks its tail
      blinkT -= dt;
      const open = !(blinkT < 0.15);
      eyeL.visible = eyeR.visible = open;
      if (blinkT < 0) blinkT = rng.range(2, 6);
      tail.rotation.y = Math.sin(t * 1.3) * 0.4;
      // laundry sways in the wind
      for (const o of trees) if (o.userData.phase !== undefined) o.rotation.x = Math.sin(t * 1.7 + o.userData.phase) * 0.15;
    },
    dispose() {
      g.removeFromParent();
      disposeOwned(owned);
    },
  };
}
