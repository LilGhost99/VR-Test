// Corridor outside the elevator, rebuilt for every floor. Runs from z = -1.12 to z = -1.12 - LEN.
import * as THREE from 'three';
import { mat, flat, makeRng, TEX, PAL, canvasTex } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { ROOM, planRooms, dressHall } from './hall.js';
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
  school: { wall: 0x8c8c70, lower: 0x4e5e50, floor: 'tile', ceilH: 2.9, doorTint: 0x5e4a2c, light: 0xdcdcb0, fog: 0x1a1c15 },
  morgue: { wall: 0x7c8882, lower: 0x5c6a66, floor: 'tile', ceilH: 2.8, doorTint: 0x525c58, light: 0xb8dcd4, fog: 0x141a1a },
  flood: { wall: 0x5c6652, lower: 0x37402f, floor: 'wetConcrete', ceilH: 2.8, doorTint: 0x3e4034, light: 0xa8c8a0, fog: 0x121a14, pipes: true },
  party: { wall: 0x8c7a66, lower: 'wood', floor: 'wetConcrete', ceilH: 2.7, doorTint: 0x5a3428, light: 0xe0c898, fog: 0x1c1712 },
  burnt: { wall: 0x3c362d, lower: 0x1f1b16, floor: 'wetConcrete', ceilH: 2.8, doorTint: 0x2a211a, light: 0xd88448, fog: 0x150f0b, pipes: true }, // (what the fire of 1957 left)
  chapel: { wall: 0x8c8574, lower: 'wood', floor: 'tile', ceilH: 2.9, doorTint: 0x4a2c1c, light: 0xe8c890, fog: 0x1a1511 },
  nursery: { wall: 0x8a8878, lower: 0x6c4a48, floor: 'carpet', ceilH: 2.7, doorTint: 0x7a6a58, light: 0xe6d0b2, fog: 0x1a1614 },
  cantina: { wall: 0x66745f, lower: 0x6a2c22, floor: 'tile', ceilH: 2.8, doorTint: 0x5a3018, light: 0xe2b060, fog: 0x19140d },
};
for (const k of Object.keys(THEMES)) THEMES[k].name = k;

/** A box that runs along the hall from z0 (nearer) to z1, with the piece of the wall's texture that belongs there. */
function seg(m, w, y0, y1, x, z0, z1, len, full) {
  const d = z0 - z1, q = new THREE.BoxGeometry(w, y1 - y0, d), uv = q.attributes.uv, v0 = y0 / full, vk = (y1 - y0) / full;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * d / len, v0 + uv.getY(i) * vk);
  const b = new THREE.Mesh(q, m); b.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2); return b;
}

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

  // rooms with doors that open (hall.js): the walls get real holes there
  const rooms = opts.floor != null && T.name ? planRooms({ ...T, dice: makeRng }, ((opts.seed ?? opts.floor * 77) ^ 0x2f0d) >>> 0) : [];
  const runs = (s) => { const out = []; let z = start; for (const o of rooms.filter((q) => q.s === s).sort((a, b) => b.z - a.z)) { out.push([z, o.z + ROOM.half + 0.025]); z = o.z - ROOM.half - 0.025; } out.push([z, zEnd]); return out; };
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
      for (const [a, b] of runs(s)) { g.add(seg(wallM, 0.06, 0, h, s * (w / 2 + 0.03), a, b, len, h)); if (lowerM) g.add(seg(lowerM, 0.02, 0, 1, s * (w / 2 - 0.005), a, b, len, 1)); }
      for (const o of rooms) if (o.s === s) g.add(seg(wallM, 0.06, ROOM.top + 0.02, h, s * (w / 2 + 0.03), o.z + ROOM.half + 0.025, o.z - ROOM.half - 0.025, len, h));
    }
  }
  // baseboard (zocalo) with real relief along both walls
  const baseM = mat({ map: tiled(TEX.wallLower(PAL.baseboard), len / 1.2, 1) });
  for (const s of [-1, 1]) for (const [a, b] of runs(s)) g.add(seg(baseM, 0.03, 0, 0.13, s * (w / 2 - 0.015), a, b, len, 0.13));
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
  const inWay = [], doors = [], spots = []; // inWay: what sticks out into the hall, [side, z]; spots: wall that is taken, [side, z, half]
  const frame = (s, z, half, top, out = 0.05) => { // jambs + header standing proud of the wall; the leaf sits recessed in it
    const x = s * (w / 2 - 0.01) - s * 0.015 + s * (out - 0.05) / 2;
    g.add(box(frameM, out, top + 0.04, 0.07, x, (top + 0.04) / 2, z - half - 0.035)); g.add(box(frameM, out, top + 0.04, 0.07, x, (top + 0.04) / 2, z + half + 0.035));
    g.add(box(frameM, out, 0.07, half * 2 + 0.14, x, top + 0.005, z));
  };
  for (const o of rooms) { frame(o.s, o.z, ROOM.half, ROOM.top, 0.13); doors.push({ s: o.s, z: o.z, live: true }); spots.push([o.s, o.z, ROOM.half + 0.32]); }
  for (let z = start - 2.5; z > zEnd + 1.5; z -= rng.range(2.6, 4.2)) {
    for (const s of [-1, 1]) {
      if (T.windows && s === -1) continue;
      if (!rng.chance(0.5) || rooms.some((o) => o.s === s && Math.abs(o.z - z) < 1.35)) continue;
      frame(s, z, 0.43, 2.05); g.add(box(doorM, 0.02, 2.04, 0.86, s * (w / 2 - 0.005), 1.02, z)); doors.push({ s, z }); spots.push([s, z, 0.55]);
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
      if (spots.some(([q, at, half]) => q === s && Math.abs(at - z) < half + 0.4)) continue;
      spots.push([s, z, 0.4]); g.add(box(cm, 0.3, 1.1, 0.7, s * (w / 2 - 0.17), 0.9, z));
    }
  }
  if (T.wheelchair && rng.chance(0.8)) {
    const wc = new THREE.Group(); const m2 = mat({ color: 0x55575a });
    const wheel = new THREE.TorusGeometry(0.28, 0.02, 4, 12);
    for (const s of [-1, 1]) { const wh = new THREE.Mesh(wheel, m2); wh.rotation.y = Math.PI / 2; wh.position.set(s * 0.26, 0.3, 0); wc.add(wh); }
    wc.add(box(mat({ color: 0x1c2a33 }), 0.46, 0.05, 0.42, 0, 0.5, 0));
    wc.add(box(mat({ color: 0x1c2a33 }), 0.46, 0.45, 0.04, 0, 0.75, -0.2));
    let wz = start - rng.range(3, 9); for (let i = 0; i < 9 && rooms.some((o) => o.s < 0 && Math.abs(o.z - wz) < 1.1); i++) wz -= 0.5; spots.push([-1, wz, 0.45]);
    wc.position.set(-0.85, 0, wz); wc.rotation.y = rng.range(-0.5, 0.5); g.add(wc); inWay.push([-1, wc.position.z]);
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

  const life = dressHall({ g, theme: T, h, start, end: zEnd, rng, floor: opts.floor, rooms, doors, spots, inWay, doorM, lightSpecs });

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
    group: g, theme: T, lightSpecs, height: h, emergency, inWay, life,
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
      life.update(dt, power);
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
