// Corridor outside the elevator, rebuilt for every floor. Runs from z = -1.12 to z = -1.12 - LEN.
import * as THREE from 'three';
import { mat, flat, TEX, PAL, canvasTex } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.userData.shared = true;
function box(m, w, h, d, x, y, z) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
/** Per-corridor clone of a cached texture with its own repeat. Owned by the corridor (disposed with it). */
function tiled(tex, rx, ry) { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; t.userData.owned = true; return t; }

/** Visual signature of a material (two materials with the same key render identically). */
function matKey(m) {
  const c = (x) => (x && x.isColor ? x.getHexString() : '');
  return [m.type, c(m.color), c(m.emissive), m.map ? m.map.uuid : '', m.alphaMap ? m.alphaMap.uuid : '', m.side,
    m.transparent, m.opacity, m.alphaTest, m.depthWrite, m.depthTest, m.flatShading, m.vertexColors, m.fog,
    m.polygonOffset, m.polygonOffsetFactor, m.visible, m.wireframe].join('|');
}

/**
 * Merge every static mesh under `root` that shares a material into one mesh per material (transforms baked,
 * UVs untouched, so per-material texture repeats look identical). Meshes (or ancestors) with userData.keep stay
 * as they are. Call before the root is moved (root must be at the identity transform).
 * Returns an ownership snapshot for disposeOwned(): geometries + materials + owned textures created here.
 */
export function bakeStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    for (let a = o; a && a !== root; a = a.parent) if (a.userData.keep) return;
    if (Array.isArray(o.material)) return;
    // group by what the material LOOKS like, not by object identity: many builders make a fresh but
    // identical mat({ color }) per piece, and each one would otherwise cost its own draw call
    const k = matKey(o.material);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(o);
  });
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const m = new THREE.Matrix4();
  for (const [, meshes] of groups) {
    if (meshes.length < 2) continue;
    const material = meshes[0].material;
    const geos = meshes.map((o) => {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      g.morphAttributes = {};
      g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      return g;
    });
    // all parts must expose the same attributes to merge; otherwise leave this material's meshes alone
    const sig = (g) => Object.keys(g.attributes).sort().join();
    if (geos.some((g) => sig(g) !== sig(geos[0]))) { geos.forEach((g) => g.dispose()); continue; }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.renderOrder = Math.max(...meshes.map((o) => o.renderOrder));
    for (const o of meshes) {
      o.removeFromParent();
      if (!o.geometry.userData.shared && !meshes.some((q) => q !== o && q.geometry === o.geometry && q.parent)) o.geometry.dispose();
    }
    root.add(mesh);
  }
  // drop groups left empty by the merge
  const empties = [];
  root.traverse((o) => { if (o !== root && !o.isMesh && !o.isLine && !o.isPoints && o.children.length === 0 && o.type === 'Group') empties.push(o); });
  empties.forEach((o) => o.removeFromParent());
  return snapshotOwned(root);
}

/** Everything this storey created (taken right after building, so later visitors are never included). */
export function snapshotOwned(root) {
  const own = { geos: new Set(), mats: new Set(), texs: new Set() };
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) own.geos.add(o.geometry);
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const mt of ms) {
      own.mats.add(mt);
      for (const k of ['map', 'emissiveMap', 'alphaMap']) if (mt[k] && mt[k].userData.owned) own.texs.add(mt[k]);
    }
  });
  return own;
}
export function disposeOwned(own) {
  own.geos.forEach((g) => g.dispose());
  own.mats.forEach((mt) => mt.dispose());
  own.texs.forEach((t) => t.dispose());
}

export const COR = { start: -1.12, len: 22, w: 2.4, h: 2.9, storey: 3.8 };

// One palette for every storey (aged beige walls, olive-grey floors, stained ceilings, greenish fluorescent).
// Themes only vary trim, floor finish and props, so the whole building reads as one place.
export const THEMES = {
  apartment: { wall: PAL.wallUpper, lower: null, floor: 'wetConcrete', ceilH: 2.8, doorTint: 0x5a4230, light: PAL.fluoro, fog: 0x1a1c16 },
  utility: { wall: 0x7a7866, lower: null, floor: 'wetConcrete', ceilH: 2.9, doorTint: 0x4a4e46, light: PAL.fluoro, fog: 0x181a15, pipes: true, cabinets: true },
  hotel: { wall: 0x8a8068, lower: 'wood', floor: 'carpet', ceilH: 2.7, doorTint: 0x4e3424, light: 0xd8d6b8, fog: 0x1b1a14, windows: true },
  hospital: { wall: 0x939079, lower: PAL.baseboard, floor: 'tile', ceilH: 2.8, doorTint: 0x6a6450, light: PAL.fluoro, fog: 0x191c17, wheelchair: true },
  office: { wall: PAL.wallUpper, lower: 0x5a5a4a, floor: 'tile', ceilH: 2.7, doorTint: 0x564434, light: PAL.fluoro, fog: 0x1a1c16, windows: true },
};

export function buildCorridor(theme, rng, opts = {}) {
  const T = typeof theme === 'string' ? THEMES[theme] : theme;
  const g = new THREE.Group();
  const { start, len, w } = COR;
  const h = T.ceilH;
  const zc = start - len / 2, zEnd = start - len;

  const floorTex = T.floor === 'carpet' ? TEX.carpet() : T.floor === 'tile' ? TEX.tile() : TEX.wetConcrete();
  const floorM = mat({ map: tiled(floorTex, w / 1.2, len / 1.2) });
  g.add(box(floorM, w, 0.05, len, 0, -0.025, zc));
  // wet sheen strip down the middle (fake reflection)
  let sheenM = null;
  if (T.floor !== 'carpet') {
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, len),
      new THREE.MeshBasicMaterial({ color: 0xd9dfc2, transparent: true, opacity: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    sheenM = sheen.material; sheen.rotation.x = -Math.PI / 2; sheen.position.set(0, 0.012, zc); g.add(sheen);
  }
  g.add(box(mat({ map: tiled(TEX.ceiling(), w / 1.5, len / 1.5) }), w, 0.05, len, 0, h + 0.025, zc));

  const wallTex = TEX.concrete(T.wall, 'w');
  const wallM = mat({ map: tiled(wallTex, len / 2, 1) }); // one texture height per wall: painted AO sits at the floor
  const lowerM = T.lower === 'wood' ? mat({ map: tiled(TEX.wood(), len * 2, 1) })
    : T.lower ? mat({ map: tiled(TEX.wallLower(T.lower), len / 1.5, 1) }) : null;
  for (const s of [-1, 1]) {
    if (T.windows && s === -1) {
      // window wall: low wall + glass strips + pillars
      g.add(box(lowerM || wallM, 0.06, 1.0, len, s * (w / 2 + 0.03), 0.5, zc));
      g.add(box(wallM, 0.06, h - 2.2, len, s * (w / 2 + 0.03), 2.2 + (h - 2.2) / 2, zc));
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.2),
        new THREE.MeshBasicMaterial({ color: 0x14170f, side: THREE.DoubleSide }));
      glass.rotation.y = Math.PI / 2; glass.position.set(s * (w / 2 + 0.06), 1.6, zc); g.add(glass);
      const pm = mat({ color: 0x3a3b33 });
      for (let z = start - 0.5; z > zEnd; z -= 1.6) g.add(box(pm, 0.1, 1.2, 0.08, s * (w / 2 - 0.01), 1.6, z));
    } else {
      g.add(box(wallM, 0.06, h, len, s * (w / 2 + 0.03), h / 2, zc));
      if (lowerM) g.add(box(lowerM, 0.02, 1.0, len, s * (w / 2 - 0.005), 0.5, zc));
    }
  }
  // baseboard (zocalo) with real relief along both walls
  const baseM = mat({ map: tiled(TEX.wallLower(PAL.baseboard), len / 1.2, 1) });
  for (const s of [-1, 1]) g.add(box(baseM, 0.03, 0.13, len, s * (w / 2 - 0.015), 0.065, zc));
  // far end wall
  g.add(box(wallM, w, h, 0.06, 0, h / 2, zEnd - 0.03));
  // near wall around the elevator opening
  const nearM = mat({ map: tiled(wallTex, 1, 1) });
  // fluorescent fixture mounted on the wall above the elevator doors (the light that falls on whoever waits there)
  const housingM = mat({ color: 0x4a4d45, metal: true });
  g.add(box(housingM, 0.72, 0.07, 0.13, 0, 2.47, start - 0.085));
  const tube = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.05), flat({ color: PAL.fluoro }));
  const tubeM = tube.material;
  tube.position.set(0, 2.425, start - 0.1); g.add(tube);
  g.add(box(nearM, (w - 1.1) / 2, h, 0.04, -(0.55 + (w - 1.1) / 4), h / 2, start + 0.0));
  g.add(box(nearM, (w - 1.1) / 2, h, 0.04, (0.55 + (w - 1.1) / 4), h / 2, start + 0.0));
  g.add(box(nearM, 1.1, h - 2.1, 0.04, 0, 2.1 + (h - 2.1) / 2, start + 0.0));

  // doors along the corridor
  const doorM = mat({ map: TEX.door(T.doorTint) });
  const frameM = mat({ color: 0x3a3b33 });
  const darkM = flat({ color: PAL.ink });
  const sideDoors = [], inWay = []; // inWay: what sticks out into the hall, [side, z]
  for (let z = start - 2.5; z > zEnd + 1.5; z -= rng.range(2.6, 4.2)) {
    for (const s of [-1, 1]) {
      if (T.windows && s === -1) continue;
      if (!rng.chance(0.7)) continue;
      const x = s * (w / 2 - 0.01);
      // frame = jambs + header standing proud of the wall; the leaf sits recessed in the wall
      g.add(box(frameM, 0.05, 2.12, 0.07, x - s * 0.015, 1.06, z - 0.465));
      g.add(box(frameM, 0.05, 2.12, 0.07, x - s * 0.015, 1.06, z + 0.465));
      g.add(box(frameM, 0.05, 0.07, 1.0, x - s * 0.015, 2.085, z));
      if (rng.chance(0.15)) { // ajar: a black void
        g.add(box(darkM, 0.02, 2.04, 0.86, x + s * 0.02, 1.02, z));
        const d = box(doorM, 0.86, 2.02, 0.04, x - s * 0.43, 1.01, z + 0.43); d.rotation.y = s * 0.6; g.add(d); inWay.push([s, z + 0.43]);
      } else {
        const d = box(doorM, 0.02, 2.04, 0.86, x + s * 0.005, 1.02, z); g.add(d); sideDoors.push(d);
      }
    }
  }

  // pipes along the ceiling
  if (T.pipes) {
    const pipeM = mat({ map: tiled(TEX.pipe(), 1, len) });
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6);
    for (const [x, y, r] of [[-0.95, h - 0.2, 0.07], [-0.75, h - 0.15, 0.05], [0.9, h - 0.25, 0.09]]) {
      const p = new THREE.Mesh(geo, pipeM); p.scale.set(r, len, r); p.rotation.x = Math.PI / 2; p.position.set(x, y, zc); g.add(p);
    }
  }
  if (T.cabinets) {
    const cm = mat({ map: TEX.concrete(0x6b6c69, 'cab') });
    for (let z = start - 4; z > zEnd + 2; z -= rng.range(4, 7)) {
      const s = rng.chance(0.5) ? -1 : 1;
      g.add(box(cm, 0.3, 1.1, 0.7, s * (w / 2 - 0.17), 0.9, z));
    }
  }
  if (T.wheelchair && rng.chance(0.8)) {
    const wc = new THREE.Group(); const m2 = mat({ color: 0x55575a });
    const wheel = new THREE.TorusGeometry(0.28, 0.02, 4, 12);
    for (const s of [-1, 1]) { const wh = new THREE.Mesh(wheel, m2); wh.rotation.y = Math.PI / 2; wh.position.set(s * 0.26, 0.3, 0); wc.add(wh); }
    wc.add(box(mat({ color: 0x1c2a33 }), 0.46, 0.05, 0.42, 0, 0.5, 0));
    wc.add(box(mat({ color: 0x1c2a33 }), 0.46, 0.45, 0.04, 0, 0.75, -0.2));
    wc.position.set(-0.85, 0, start - rng.range(3, 9)); wc.rotation.y = rng.range(-0.5, 0.5); g.add(wc); inWay.push([-1, wc.position.z]);
  }

  // ceiling light fixtures + a few real lights (Quest budget: 3)
  const fixLive = flat({ color: T.light }), fixDead = flat({ color: 0x3a3b33 });
  const fixGeo = new THREE.PlaneGeometry(0.5, 0.18);
  const lightZs = [start - 1.6, start - 8, start - 15];
  for (let z = start - 1.6; z > zEnd; z -= 3.2) {
    const f = new THREE.Mesh(fixGeo, rng.chance(0.25) ? fixDead : fixLive);
    f.rotation.x = Math.PI / 2; f.position.set(0, h - 0.01, z); g.add(f);
  }
  // real lights live in a shared pool in main.js (constant light count = no shader hitches)
  const lightSpecs = lightZs.map((z, i) => ({ x: 0, y: h - 0.3, z, color: T.light, base: i === 0 ? 2.4 : 1.6, k: 1 }));

  // concrete slab between this storey and the one above: seen through the door windows while travelling
  if (opts.floor != null) {
    const slabH = COR.storey - h;
    const slabM = mat({ map: TEX.slab(opts.floor + 1) });
    g.add(box(slabM, w + 1.0, slabH, 0.3, 0, h + slabH / 2, start - 0.15));
    // closed landing doors of the floor above are not needed: the floor above is the previous corridor
  }
  if (opts.extra) opts.extra(g);
  // floors where the power will fail (night 4+): a battery EXIT sign hangs far down the hall; its red glow is all that's left
  let exitM = null;
  const emergency = opts.dark ? { x: 0, y: h - 0.45, z: start - 9.2, color: 0xa02418, base: 1.5 } : null;
  if (opts.dark) {
    const t = canvasTex(28, 11, (x, cw, ch) => { x.fillStyle = '#4a0f0a'; x.fillRect(0, 0, cw, ch); x.fillStyle = '#6e1a10'; x.fillRect(0, 0, cw, 1); x.fillRect(0, ch - 1, cw, 1); pixelText(x, 'EXIT', cw / 2, 2, '#ff6a48', { align: 'center' }); });
    t.userData.owned = true;
    exitM = flat({ map: t, fog: false, color: 0x777777 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.196), exitM); s.position.set(0, h - 0.2, start - 9.5); g.add(s);
  }

  // one mesh per material: ~40-50 draw calls -> ~15
  const owned = bakeStatic(g);

  let flickT = 0, power = 1, flick = 1;
  const glow = () => {
    fixLive.color.setHex(T.light).multiplyScalar(flick * (0.06 + 0.94 * power));
    if (power < 1 || tubeM.userData.dim) { tubeM.color.setHex(PAL.fluoro).multiplyScalar(0.06 + 0.94 * power); tubeM.userData.dim = power < 1; }
    if (sheenM) sheenM.opacity = 0.05 * (0.1 + 0.9 * power);
    if (exitM) exitM.color.setScalar(power < 0.5 ? 1 : 0.45);
  };
  return {
    group: g, theme: T, lightSpecs, height: h, emergency, inWay,
    /** 1 = mains, 0 = power cut (main.js scales the real lights and the fog by it). */
    get power() { return power; },
    setPower(k) { if (k !== power) { power = k; glow(); } },
    update(dt) {
      flickT -= dt;
      if (flickT < 0) {
        flickT = rng.range(0.05, 0.4);
        lightSpecs[1].k = rng() < 0.12 ? rng.range(0.1, 0.6) : 1;
        flick = rng() < 0.04 ? 0.3 : 1; glow(); // all live tubes share one material
      }
    },
    dispose() {
      g.removeFromParent();
      disposeOwned(owned); // only what this storey created: cached textures and any visitors inside stay intact
    },
  };
}

/** Ground floor: lobby with glass doors and rainy night outside. */
export function buildLobby(rng) {
  return buildCorridor({ wall: 0x5c6066, lower: 0x2f3338, floor: 'tile', ceilH: 3.0, doorTint: 0x30343a, light: 0xbcd0ff, fog: 0x04060a, windows: true }, rng, {
    floor: 1,
    extra(g) {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.4), flat({ color: 0x6f8fbf }));
      glass.position.set(0, 1.2, COR.start - COR.len + 0.05); g.add(glass);
      const bar = flat({ color: 0x111 });
      for (const x of [-1, 0, 1]) { const b = new THREE.Mesh(BOX, bar); b.scale.set(0.06, 2.4, 0.05); b.position.set(x, 1.2, COR.start - COR.len + 0.08); g.add(b); }
    },
  });
}
