// Ground floor: the doors open onto a short covered passage and a night-time courtyard (the way out).
// Same interface as buildCorridor(): { group, theme, lightSpecs[3], height, update(dt), dispose() }.
// Style: clean faceted low-poly + hand-painted pixel textures (real low resolution, deliberate colour
// blocks, baked shading / fake AO), matte olive-grey palette, no pure black or white.
import * as THREE from 'three';
import { mat, flat, TEX, canvasTex, makeRng, PAL, css } from './psx.js';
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

// ---------- pixel painting helpers ----------
/** Hex colour scaled by k (k < 1 darker), as a css string. */
function sh(hex, k = 1, a = 1) {
  const r = Math.min(255, ((hex >> 16) & 255) * k) | 0, g = Math.min(255, ((hex >> 8) & 255) * k) | 0, b = Math.min(255, (hex & 255) * k) | 0;
  return `rgba(${r},${g},${b},${a})`;
}
/** Hand-painted mottling: chunky 2-4 px blocks of a slightly lighter / darker tone, never per-pixel noise. */
function mottle(g, rng, x0, y0, w, h, base, n, amt = 0.08) {
  for (let i = 0; i < n; i++) {
    const bw = rng.int(2, 4), bh = rng.int(1, 3);
    g.fillStyle = sh(base, rng() < 0.5 ? 1 - amt : 1 + amt);
    g.fillRect(x0 + rng.int(0, w - bw), y0 + rng.int(0, h - bh), bw, bh);
  }
}
/** Painted ambient occlusion: stepped darkening bands toward the bottom edge. */
function aoBottom(g, w, h, steps = 4, stepH = 2, strength = 0.42) {
  for (let i = 0; i < steps; i++) {
    g.fillStyle = `rgba(21,22,15,${(strength * (i + 1)) / steps})`;
    g.fillRect(0, h - (steps - i) * stepH, w, stepH);
  }
}
/** A blocky stain / water mark: a few overlapping rectangles. */
function blot(g, rng, x, y, r, color) {
  g.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const bw = rng.int(Math.max(2, r - 1), r + 2), bh = rng.int(1, r);
    g.fillRect((x + rng.int(-r, r) - bw / 2) | 0, (y + rng.int(-1, r) - bh / 2) | 0, bw, bh);
  }
}

// ---------- textures (painted at real low resolution) ----------
const FAR = { far: true };
const WARM_WIN = 0xc9a25e, WARM_WIN_DIM = 0x9c7a45, COLD_WIN = 0x8a9a8c, DARK_WIN = 0x22241e;

/** Apartment-block facade: plaster panels, floor ledges, windows with sills and rust runs, AO at the foot. */
function facadeTex(seed, cols, rows) {
  return own(canvasTex(64, 128, (g, w, h) => {
    const rng = makeRng(seed);
    const base = 0x575649; // night-darkened PAL.wallUpper
    g.fillStyle = css(base); g.fillRect(0, 0, w, h);
    mottle(g, rng, 0, 0, w, h, base, 90, 0.07);
    const cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rh;
      // floor ledge: light top edge, shadow underneath
      g.fillStyle = sh(base, 1.15); g.fillRect(0, y0 + rh - 2, w, 1);
      g.fillStyle = sh(base, 0.62); g.fillRect(0, y0 + rh - 1, w, 1);
      for (let c = 0; c < cols; c++) {
        const ww = Math.max(3, Math.round(cw * 0.5)), hh = Math.max(4, Math.round(rh * 0.5));
        const x = Math.round(c * cw + (cw - ww) / 2), y = Math.round(y0 + rh * 0.2);
        // recess shadow around the window
        g.fillStyle = sh(base, 0.7); g.fillRect(x - 1, y - 1, ww + 2, hh + 1);
        const roll = rng();
        if (roll < 0.2) {
          const warm = rng() < 0.8;
          g.fillStyle = css(warm ? WARM_WIN : COLD_WIN); g.fillRect(x, y, ww, hh);
          g.fillStyle = css(warm ? WARM_WIN_DIM : 0x6c786c); g.fillRect(x, y + Math.ceil(hh / 2), ww, Math.floor(hh / 2)); // curtain lower half
          if (rng() < 0.35) { g.fillStyle = css(0x2b2418); g.fillRect(x + (ww >> 1), y + 1, 1, hh - 1); } // someone standing there
        } else {
          g.fillStyle = css(roll < 0.6 ? DARK_WIN : 0x2a2c25); g.fillRect(x, y, ww, hh);
          g.fillStyle = sh(0x4a5048, 1, 0.6); g.fillRect(x, y, 1, 1); // a glint on the glass
        }
        g.fillStyle = css(0x2d2e26); g.fillRect(x + (ww >> 1), y, 1, hh); // mullion
        g.fillStyle = sh(base, 1.2); g.fillRect(x - 1, y + hh, ww + 2, 1); // sill
        if (rng() < 0.35) { // rust run from the sill
          g.fillStyle = sh(PAL.rust, 0.9, 0.7); g.fillRect(x + rng.int(0, ww - 1), y + hh + 1, 1, rng.int(3, 8));
        }
      }
    }
    // damp stains near the top, painted AO at the foot of the wall
    for (let i = 0; i < 5; i++) blot(g, rng, rng.int(4, w - 4), rng.int(2, 18), 3, sh(0x2e2f27, 1, 0.45));
    aoBottom(g, w, h, 5, 2, 0.5);
  }, 1, 1, FAR));
}
/** Courtyard paving: offset slabs in two olive-grey tones, dark joints, chipped corners, moss, wet patches. */
function pavingTex() {
  return own(canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(41);
    const a = 0x45473e, b = 0x3d3f37, joint = 0x26271f;
    g.fillStyle = css(joint); g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 16, row++) {
      for (let x = row % 2 ? -8 : 0; x < w; x += 16) {
        const tone = rng() < 0.5 ? a : b;
        g.fillStyle = css(tone); g.fillRect(x + 1, y + 1, 15, 15);
        g.fillStyle = sh(tone, 1.1); g.fillRect(x + 1, y + 1, 15, 1); // lit top edge
        g.fillStyle = sh(tone, 0.85); g.fillRect(x + 1, y + 15, 15, 1); // shadowed bottom edge
        mottle(g, rng, Math.max(0, x + 2), y + 2, 12, 12, tone, 3, 0.07);
        if (rng() < 0.3) { g.fillStyle = css(joint); g.fillRect(x + 1, y + 1, 2, 2); } // chipped corner
      }
    }
    for (let i = 0; i < 10; i++) { g.fillStyle = css(rng() < 0.6 ? 0x3b4630 : 0x2f3b2b); g.fillRect(rng.int(0, w - 2), rng.int(0, h - 1), rng.int(1, 3), 1); } // moss in the joints
    for (let i = 0; i < 4; i++) blot(g, rng, rng.int(6, w - 6), rng.int(6, h - 6), 3, sh(0x5f6a62, 1, 0.35)); // wet patches
  }, 1, 1, FAR));
}
/** Passage floor tiles: square tiles, joints, AO in each tile corner, rust spots. */
function passageFloorTex() {
  return own(canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(53);
    const t = PAL.baseboard;
    g.fillStyle = css(0x2c2e28); g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      const tone = rng() < 0.5 ? t : 0x52554c;
      g.fillStyle = css(tone); g.fillRect(x + 1, y + 1, 15, 15);
      g.fillStyle = sh(tone, 0.82); g.fillRect(x + 1, y + 13, 15, 3); g.fillRect(x + 13, y + 1, 3, 15); // baked shading
      g.fillStyle = sh(tone, 1.12); g.fillRect(x + 2, y + 2, 6, 1);
    }
    for (let i = 0; i < 5; i++) blot(g, rng, rng.int(4, w - 4), rng.int(4, h - 4), 2, sh(PAL.rust, 1, 0.5));
  }, 1, 1, FAR));
}
/** Passage ceiling: panels with joints and brown water stains. */
function passageCeilingTex() {
  return own(canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(61);
    g.fillStyle = css(PAL.ceiling); g.fillRect(0, 0, w, h);
    mottle(g, rng, 0, 0, w, h, PAL.ceiling, 40, 0.06);
    g.fillStyle = css(0x4a4a3f);
    for (let i = 0; i <= 2; i++) { g.fillRect(0, i * 32, w, 1); g.fillRect(i * 32, 0, 1, h); }
    for (let i = 0; i < 3; i++) blot(g, rng, rng.int(6, w - 6), rng.int(6, h - 6), 4, sh(PAL.rust, 1, 0.35));
  }, 1, 1, FAR));
}
/** Low concrete wall of the passage: board-formed bands, painted AO at the foot. */
function lowWallTex() {
  return own(canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(67);
    const base = 0x5c5d53;
    g.fillStyle = css(base); g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { g.fillStyle = sh(base, 0.86); g.fillRect(0, y, w, 1); }
    mottle(g, rng, 0, 0, w, h, base, 24, 0.08);
    aoBottom(g, w, h, 4, 2, 0.5);
  }, 1, 1, FAR));
}
/** Wet street asphalt beyond the gate. */
function streetTex() {
  return own(canvasTex(64, 64, (g, w, h) => {
    const rng = makeRng(71);
    const base = 0x30322c;
    g.fillStyle = css(base); g.fillRect(0, 0, w, h);
    mottle(g, rng, 0, 0, w, h, base, 70, 0.1);
    for (let i = 0; i < 5; i++) blot(g, rng, rng.int(6, w - 6), rng.int(6, h - 6), 4, sh(0x56605a, 1, 0.45));
    g.fillStyle = sh(0x8c8975, 1, 0.55); for (let x = 2; x < w; x += 16) g.fillRect(x, h / 2, 8, 1); // worn lane paint
  }, 1, 1, FAR));
}
/** Puddle: stepped rings (pixel bands) instead of a smooth gradient. */
function puddleTex() {
  return own(canvasTex(32, 32, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rings = [[15, 'rgba(70,82,76,0.30)'], [12, 'rgba(84,98,90,0.42)'], [8, 'rgba(98,112,102,0.5)'], [4, 'rgba(120,132,118,0.55)']];
    for (const [r, c] of rings) {
      g.fillStyle = c;
      for (let y = -r; y <= r; y++) { const half = Math.round(Math.sqrt(r * r - y * y)); g.fillRect(16 - half, 16 + y, half * 2, 1); }
    }
    g.fillStyle = 'rgba(190,196,176,0.45)'; g.fillRect(11, 12, 5, 1); // moon glint
  }, 1, 1, FAR));
}
function grassTex() {
  return own(canvasTex(32, 32, (g, w, h) => {
    const rng = makeRng(77);
    g.fillStyle = css(PAL.olive); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 50; i++) { g.fillStyle = css(rng.pick([0x3b4a32, 0x263022, 0x44523a])); g.fillRect(rng.int(0, w - 1), rng.int(0, h - 2), 1, rng.int(1, 3)); }
    aoBottom(g, w, h, 2, 1, 0.25);
  }, 1, 1, FAR));
}
/** Hanging laundry: folds as vertical bands, hem shadow, a peg at the top. */
function clothTex(color, seed) {
  return own(canvasTex(16, 16, (g, w, h) => {
    const rng = makeRng(seed);
    g.fillStyle = css(color); g.fillRect(0, 0, w, h);
    for (let x = 2; x < w; x += rng.int(3, 5)) { g.fillStyle = sh(color, 0.82); g.fillRect(x, 1, 1, h - 2); g.fillStyle = sh(color, 1.1); g.fillRect(x + 1, 2, 1, h - 4); }
    g.fillStyle = sh(color, 0.7); g.fillRect(0, h - 2, w, 2);
    g.fillStyle = css(0x6e6a58); g.fillRect(3, 0, 2, 2); g.fillRect(w - 5, 0, 2, 2); // pegs
  }));
}
/** Painted contact shadow strip: stepped bands from dark (bottom row) to clear (top). */
function aoStripTex() {
  return own(canvasTex(4, 16, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(21,22,15,${0.55 - i * 0.13})`; g.fillRect(0, h - (i + 1) * 4, w, 4); }
  }, 1, 1, FAR));
}

export function buildPatio(rng, opts = {}) {
  const g = new THREE.Group();
  const S = COR.start;                    // -1.12
  const vh = 2.8;                          // vestibule ceiling height
  const vEnd = S - 3.2;                    // end of the covered passage
  const W = 9.0, cz0 = vEnd, cz1 = vEnd - 14; // courtyard
  const czc = (cz0 + cz1) / 2;
  const wallH = 10;
  // night stays night, but grey-olive / deep teal-grey like the rest of the game (not blue)
  const theme = { fog: 0x141a17, light: PAL.fluoro, sky: 0x18201c, outdoor: true };
  const vc = mat({ vertexColors: true }); // shared by gate, trees, benches and lamp posts -> merged into one mesh

  // ---------- covered passage (concrete + glass) ----------
  const concrete = mat({ map: tiled(lowWallTex(), 4, 1) });
  const darkFrame = mat({ color: 0x2a2c26 });
  g.add(box(mat({ map: tiled(passageFloorTex(), 1.2, 1.6) }), 2.4, 0.05, 3.2, 0, -0.025, S - 1.6));
  g.add(box(mat({ map: tiled(passageCeilingTex(), 1, 1.4) }), 2.4, 0.05, 3.2, 0, vh + 0.025, S - 1.6));
  const glassM = new THREE.MeshBasicMaterial({ color: 0x2f3d38, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    // low concrete wall + glass panes above (you can see the courtyard through them)
    g.add(box(concrete, 0.08, 0.9, 3.2, s * 1.24, 0.45, S - 1.6));
    g.add(box(darkFrame, 0.12, 0.05, 3.2, s * 1.24, 0.92, S - 1.6)); // capping rail: real relief on the wall top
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
  const nearM = mat({ color: 0x2a2b25 });
  const w = COR.w;
  g.add(box(nearM, (w - 1.1) / 2, vh, 0.04, -(0.55 + (w - 1.1) / 4), vh / 2, S));
  g.add(box(nearM, (w - 1.1) / 2, vh, 0.04, (0.55 + (w - 1.1) / 4), vh / 2, S));
  g.add(box(nearM, 1.1, vh - 2.1, 0.04, 0, 2.1 + (vh - 2.1) / 2, S));
  // "EXIT" sign over the glass doors: muted green, chunky pixel letters
  const exitTex = own(canvasTex(32, 12, (x) => {
    x.fillStyle = css(0x23382a); x.fillRect(0, 0, 32, 12);
    x.fillStyle = css(0x1a2a1f); x.fillRect(0, 10, 32, 2);
    x.fillStyle = css(0x9fd0a0); x.font = 'bold 9px monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('EXIT', 16, 6);
  }));
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135), flat({ map: exitTex }));
  exitSign.position.set(0, vh - 0.22, vEnd + 0.07); exitSign.rotation.y = Math.PI; g.add(exitSign);
  const exitSign2 = exitSign.clone(); exitSign2.rotation.y = 0; exitSign2.position.z = vEnd + 0.09; g.add(exitSign2);
  // ceiling tube light in the passage: a real housing with the glowing tube underneath
  g.add(box(darkFrame, 0.22, 0.05, 1.3, 0, vh - 0.025, S - 1.5));
  const tube = box(flat({ color: PAL.fluoro }), 0.1, 0.03, 1.2, 0, vh - 0.06, S - 1.5); g.add(tube);

  // slab between this storey and the one above (seen through the door windows during the descent)
  const slabH = COR.storey - vh;
  g.add(box(mat({ map: TEX.slab((opts.floor ?? 1) + 1) }), w + 1.0, slabH, 0.3, 0, vh + slabH / 2, S - 0.15));

  // ---------- courtyard ground ----------
  const paving = mat({ map: tiled(pavingTex(), W / 1.6, 14 / 1.6) });
  g.add(box(paving, W, 0.05, 14, 0, -0.025, czc));
  // building we just came out of: facade above / around the passage. Unlit so the lit windows glow;
  // their baked shading + the fog do the work.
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

  // real relief on the facades: a plinth course at the foot and a coping at the top (one merged mesh)
  const trimM = mat({ color: 0x4a4b41 });
  const ledges = [[0.45, 0.06, 0.18], [wallH - 0.1, 0.2, 0.25]]; // [y, height, depth]
  for (const [y, hh, d] of ledges) {
    g.add(box(trimM, 0.3 + d, hh, 14, -W / 2 - 0.15 + d / 2, y, czc));
    g.add(box(trimM, 0.3 + d, hh, 14, W / 2 + 0.15 - d / 2, y, czc));
    // far-wall ledges a hair taller so their top faces never coincide with the side ones at the corners
    g.add(box(trimM, (W - 2.8) / 2, hh + 0.012, 0.3 + d, -(1.4 + (W - 2.8) / 4), y, cz1 - 0.15 + d / 2));
    g.add(box(trimM, (W - 2.8) / 2, hh + 0.012, 0.3 + d, (1.4 + (W - 2.8) / 4), y, cz1 - 0.15 + d / 2));
  }
  // painted contact shadow (fake AO) where the walls meet the ground, and in the corners
  const aoM = new THREE.MeshBasicMaterial({ map: aoStripTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const aoStrip = (len, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.6), aoM);
    m.rotation.set(-Math.PI / 2, 0, ry); m.position.set(x, 0.004, z); g.add(m);
  };
  // (the strip's dark edge is its -Y side: after laying it flat, rz = 0 points it to +Z, PI to -Z, -PI/2 to -X)
  aoStrip(14, -W / 2 + 0.3, czc, -Math.PI / 2);      // left wall foot (dark row against the wall)
  aoStrip(14, W / 2 - 0.3, czc, Math.PI / 2);        // right wall foot
  const side = (W - 2.8) / 2, sideB = (W - 2.6) / 2;
  aoStrip(side, -(1.4 + side / 2), cz1 + 0.3, Math.PI); // far wall foot, either side of the gate
  aoStrip(side, 1.4 + side / 2, cz1 + 0.3, Math.PI);
  aoStrip(sideB, -(1.3 + sideB / 2), cz0 - 0.3, 0);   // wall we came out of, either side of the passage
  aoStrip(sideB, 1.3 + sideB / 2, cz0 - 0.3, 0);

  // ---------- the iron gate (one merged mesh) + the street beyond ----------
  const gateParts = [];
  const iron = 0x26271f;
  for (let x = -1.3; x <= 1.31; x += 0.13) gateParts.push([bx(0.03, 2.4, 0.03, x, 1.2, 0), iron]);
  gateParts.push([bx(2.7, 0.06, 0.05, 0, 0.15, 0), iron], [bx(2.7, 0.06, 0.05, 0, 2.2, 0), iron], [bx(2.7, 0.05, 0.05, 0, 1.2, 0), iron]);
  for (let x = -1.3; x <= 1.31; x += 0.13) gateParts.push([bx(0.06, 0.1, 0.06, x, 2.47, 0, 0.78), PAL.rust]); // rusty spikes
  const gate = new THREE.Mesh(mergeColored(gateParts), vc);
  gate.position.set(0.25, 0, cz1 - 0.15); gate.rotation.y = 0.35; // left ajar: the way out
  g.add(gate);
  const street = mat({ map: tiled(streetTex(), 3, 2) });
  g.add(box(street, 8, 0.05, 5, 0, -0.03, cz1 - 2.8));
  g.add(box(flat({ map: tiled(facadeTex(83, 10, 5), 1, 1) }), 12, 6, 0.3, 0, 3, cz1 - 5.6)); // building across the street
  const streetGlow = new THREE.Mesh(new THREE.CircleGeometry(1.6, 8),
    new THREE.MeshBasicMaterial({ color: 0xd9b070, transparent: true, opacity: 0.16, depthWrite: false }));
  streetGlow.rotation.x = -Math.PI / 2; streetGlow.position.set(1.2, 0.02, cz1 - 2.6); g.add(streetGlow);

  // ---------- sky + moon (ignore fog so they read as far away). Faceted, not round ----------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, 16), new THREE.MeshBasicMaterial({ color: theme.sky, fog: false, side: THREE.DoubleSide }));
  sky.rotation.x = Math.PI / 2; sky.position.set(0, wallH + 0.5, czc); g.add(sky);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(0.9, 8), new THREE.MeshBasicMaterial({ color: PAL.bone, fog: false }));
  moon.position.set(-1.8, wallH + 0.4, cz1 + 3); moon.rotation.x = Math.PI / 2; g.add(moon);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(2.2, 8), new THREE.MeshBasicMaterial({ color: 0x4a5550, transparent: true, opacity: 0.25, fog: false, depthWrite: false }));
  halo.position.set(-1.8, wallH + 0.42, cz1 + 3); halo.rotation.x = Math.PI / 2; g.add(halo);

  // ---------- trees + planters (merged per tree; flat shading gives the facets) ----------
  const trees = [];
  const treeSpots = [[-3.3, cz0 - 3.5], [3.4, cz0 - 6.5], [-3.1, cz0 - 11], [3.2, cz0 - 12.2]];
  for (const [tx, tz] of treeSpots) {
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.09, 0.14, 2.2, 5); trunk.translate(0, 1.1 + 0.45, 0); parts.push([trunk, PAL.shoeBrown]);
    const lean = rng.range(-0.2, 0.2);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.ConeGeometry(1.1 - i * 0.25, 1.3, 6); c.translate(lean * i, 2.4 + i * 0.75, 0);
      parts.push([c, [PAL.olive, 0x36452f, 0x3e4d35][i]]);
    }
    const planter = bx(1.4, 0.45, 1.4, 0, 0.225, 0); parts.push([planter, 0x6b685a]);
    const lip = bx(1.5, 0.06, 1.5, 0, 0.45, 0); parts.push([lip, 0x7a7765]);
    const soil = bx(1.25, 0.05, 1.25, 0, 0.47, 0); parts.push([soil, 0x3a2a1c]);
    const t = new THREE.Mesh(mergeColored(parts), vc);
    t.position.set(tx, 0, tz); t.rotation.y = rng.range(0, 6.28); g.add(t); trees.push(t);
  }
  // patch of overgrown grass in the middle
  const grass = new THREE.Mesh(new THREE.CircleGeometry(1.9, 8), mat({ map: tiled(grassTex(), 3, 3) }));
  grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0.006, czc - 0.5); g.add(grass);

  // ---------- broken fountain ----------
  {
    const parts = [];
    const ring = new THREE.CylinderGeometry(1.15, 1.25, 0.5, 10, 1, true); ring.translate(0, 0.25, 0); parts.push([ring, 0x7a7765]);
    const rim = new THREE.TorusGeometry(1.18, 0.08, 4, 10); rim.rotateX(Math.PI / 2); rim.translate(0, 0.5, 0); parts.push([rim, PAL.wallUpper]);
    const col = new THREE.CylinderGeometry(0.14, 0.18, 1.1, 6); col.translate(0, 0.55, 0); parts.push([col, 0x7a7765]);
    const bowl = new THREE.CylinderGeometry(0.5, 0.15, 0.22, 8); bowl.rotateZ(0.5); bowl.translate(0.25, 1.05, 0.1); parts.push([bowl, 0x6b685a]); // cracked, tilted
    const chunk = bx(0.3, 0.18, 0.22, 0.75, 0.09, 0.6, 0.7); parts.push([chunk, 0x6b685a]);
    const f = new THREE.Mesh(mergeColored(parts), mat({ vertexColors: true, side: THREE.DoubleSide }));
    f.position.set(0, 0, czc - 0.5); g.add(f);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.12, 10), flat({ color: 0x1f2a26 }));
    water.rotation.x = -Math.PI / 2; water.position.set(0, 0.3, czc - 0.5); g.add(water);
  }

  // ---------- benches (merged) ----------
  const benchParts = [];
  const benchAt = (x, z, ry) => {
    const wood = PAL.rust, wood2 = 0x5a3a26, metal = PAL.charcoal;
    const M = new THREE.Matrix4().makeRotationY(ry);
    for (let i = 0; i < 3; i++) benchParts.push([bx(1.5, 0.05, 0.12, 0, 0.45, -0.14 + i * 0.14).applyMatrix4(M).translate(x, 0, z), i % 2 ? wood2 : wood]);
    benchParts.push([bx(1.5, 0.3, 0.05, 0, 0.72, -0.24).applyMatrix4(M).translate(x, 0, z), wood2]);
    for (const s of [-0.65, 0.65]) benchParts.push([bx(0.07, 0.45, 0.4, s, 0.22, -0.05).applyMatrix4(M).translate(x, 0, z), metal]);
  };
  benchAt(-W / 2 + 0.55, cz0 - 7.5, Math.PI / 2);
  benchAt(W / 2 - 0.55, cz0 - 3.2, -Math.PI / 2);
  benchAt(W / 2 - 0.55, cz0 - 9.6, -Math.PI / 2);
  g.add(new THREE.Mesh(mergeColored(benchParts), vc));

  // ---------- a cat on the left bench, eyes catching the light ----------
  const cat = new THREE.Group();
  const catM = mat({ color: 0x1f201b });
  cat.add(box(catM, 0.14, 0.14, 0.28, 0, 0.55, 0));
  cat.add(box(catM, 0.12, 0.11, 0.11, 0, 0.66, 0.15));
  cat.add(box(catM, 0.03, 0.05, 0.02, -0.035, 0.73, 0.16)); cat.add(box(catM, 0.03, 0.05, 0.02, 0.035, 0.73, 0.16));
  const tail = box(catM, 0.03, 0.03, 0.26, 0, 0.5, -0.24); tail.rotation.x = 0.5; tail.userData.keep = true; cat.add(tail);
  const eyeM = flat({ color: 0xb8d070 });
  const eyeGeo = mergeColored([[bx(0.022, 0.014, 0.01, -0.028, 0.675, 0.206), 0xffffff], [bx(0.022, 0.014, 0.01, 0.028, 0.675, 0.206), 0xffffff]]);
  const eyeL = new THREE.Mesh(eyeGeo, eyeM), eyeR = eyeL; // both eyes in one mesh: they blink together
  eyeL.userData.keep = true;
  cat.add(eyeL);
  cat.position.set(-W / 2 + 0.55, 0, cz0 - 7.2); cat.rotation.y = Math.PI * 0.75; g.add(cat);

  // ---------- laundry line across the courtyard ----------
  {
    const y = 4.2, z = cz0 - 5.2;
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, W, 3), mat({ color: PAL.charcoal }));
    line.rotation.z = Math.PI / 2; line.position.set(0, y, z); g.add(line);
    const cloths = [[-2.6, 0x7a3a2e, 0.5, 0.7], [-1.7, PAL.beige, 0.4, 0.55], [-0.4, 0x3d4a4a, 0.6, 0.8], [1.1, 0xc2bca4, 0.35, 0.9], [2.4, 0x3e4d35, 0.5, 0.6]];
    for (const [x, c, cw, ch] of cloths) {
      const cl = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat({ map: clothTex(c, (x * 10) | 0), side: THREE.DoubleSide }));
      cl.position.set(x, y - ch / 2, z); cl.userData.phase = rng() * 6; cl.userData.keep = true; g.add(cl); trees.push(cl);
    }
  }

  // ---------- lamp posts ----------
  const LAMP = 0xe8c890; // warm-ish sodium, muted
  const lampParts = [];
  const lampHeads = [];
  const headM = flat({ color: 0xf0d8a0 });
  const poolM = new THREE.MeshBasicMaterial({ color: 0xe0c080, transparent: true, opacity: 0.12, depthWrite: false });
  const lampSpots = [[-W / 2 + 0.5, cz0 - 4.8], [W / 2 - 0.5, cz0 - 11.5]];
  for (const [lx, lz] of lampSpots) {
    const post = new THREE.CylinderGeometry(0.05, 0.08, 3.2, 6); post.translate(lx, 1.6, lz); lampParts.push([post, PAL.charcoal]);
    const foot = new THREE.CylinderGeometry(0.12, 0.14, 0.2, 6); foot.translate(lx, 0.1, lz); lampParts.push([foot, 0x26271f]);
    const dir = lx < 0 ? 1 : -1;
    lampParts.push([bx(0.5, 0.05, 0.05, lx + dir * 0.22, 3.15, lz), PAL.charcoal]);
    const hood = new THREE.CylinderGeometry(0.06, 0.24, 0.1, 6); hood.translate(lx + dir * 0.45, 3.16, lz); lampParts.push([hood, 0x26271f]);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.12, 6), headM.clone());
    head.userData.keep = true; // the far one flickers on its own
    head.position.set(lx + dir * 0.45, 3.05, lz); g.add(head); lampHeads.push(head);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.4, 8), poolM);
    pool.rotation.x = -Math.PI / 2; pool.position.set(lx + dir * 0.45, 0.012, lz); g.add(pool);
  }
  g.add(new THREE.Mesh(mergeColored(lampParts), vc));

  // ---------- puddles (fake reflections) ----------
  const pM = new THREE.MeshBasicMaterial({ map: puddleTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let i = 0; i < 7; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(rng.range(0.4, 1.0), 8), pM);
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
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9aa79c, transparent: true, opacity: 0.32, depthWrite: false }));
  rain.frustumCulled = false;
  g.add(rain);

  // three real lights: passage fluorescent, near lamp, far lamp
  const lightSpecs = [
    { x: 0, y: vh - 0.3, z: S - 1.5, color: PAL.fluoro, base: 1.8, k: 1 },
    { x: lampSpots[0][0] + 0.45, y: 2.9, z: lampSpots[0][1], color: LAMP, base: 3.0, k: 1 },
    { x: lampSpots[1][0] - 0.45, y: 2.9, z: lampSpots[1][1], color: LAMP, base: 3.0, k: 1 },
  ];

  const owned = bakeStatic(g);
  headM.dispose(); // only its clones are in use

  // the facades and trees are taller than a storey: while the cabin is still sinking past floor 2 they would stand
  // in that floor's corridor, in plain view of the door windows (updateDescent shows them once the slab hides the change)
  const tall = g.children.filter((o) => new THREE.Box3().setFromObject(o).max.y > COR.storey + 0.05);

  let t = 0, flickT = 1, blinkT = 3;
  return {
    group: g, theme, lightSpecs, height: vh,
    setTall(on) { for (const o of tall) o.visible = on; },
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
        lightSpecs[2].k = k; lampHeads[1].material.color.setHex(0xf0d8a0).multiplyScalar(0.3 + 0.7 * k);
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
