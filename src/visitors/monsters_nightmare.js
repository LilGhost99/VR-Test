// Swarm pack C — NIGHTMARE TRANSFORMATIONS.
// Things that look almost right from the far end of the corridor, then come apart at the door.
//
// All four drive their own root (ownsTransform): while approaching / waiting they follow the engine's z
// (with their own stutters and lags), and when the door is shut on them they RUN to it themselves — no
// snapping — and stand off at exactly the distance their attack needs (measured by posing the attack and
// reading the bounding box), so the door's collision never has to shove them.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { monster } from './registry.js';
import { briefcase } from './kit.js';
import { PAL, css, finishTex } from '../psx.js';
import { WIN, winFaceX } from '../elevator.js';
import './sfx_night.js';

// pack palette: matte, desaturated, no pure black/white (ink / bone are the extremes)
const OX = 0x4a1712, OX_DK = 0x2e0f0c, OX_LT = 0x6b231b;      // oxblood blood, dried / fresh
const AGED_BONE = 0xc9c0a2;                                      // the butcher's mask, old teeth
const PALE = 0xa8ab98, PALE_LT = 0xbcbfac, PALE_DK = 0x7d8070;   // the rider's grey-olive pallor
const TOOTH = 0xd6cfb4;
const INK = css(PAL.ink), BONE = css(PAL.bone);
const rgbaOf = (hex, a) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

const BOX = new THREE.BoxGeometry(1, 1, 1);
BOX.userData.shared = true;
function box(m, w, h, d, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(BOX, m); b.scale.set(w, h, d); b.position.set(x, y, z); return b;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// ---- PS2-style shapes that match src/style/face.js (rounded skull) and humanoid.js (tapered limbs) ----
const HW = 0.102, HH = 0.128, HD = 0.112; // skull half-extents, same as style/face.js
function headShape(ux, uy, uz, out) {
  const below = Math.max(0, -uy);
  const jaw = 1 - 0.42 * Math.pow(below, 1.6);
  let z = uz * HD * (uz > 0 ? 0.84 : 1.04) * (1 - 0.22 * Math.pow(below, 1.6));
  if (uz > 0 && uy < -0.55) z += 0.012 * (below - 0.55) * uz;
  if (uz < 0 && uy > -0.2) z -= 0.008 * (-uz);
  return out.set(ux * HW * jaw, uy * HH, z);
}
const isFaceDir = (c) => c.z > 0.5 && c.y < 0.66 && c.y > -0.97 && Math.abs(c.x) < 0.8;
const GEO = new Map();
function cached(k, fn) { if (!GEO.has(k)) { const g = fn(); g.userData.shared = true; GEO.set(k, g); } return GEO.get(k); }
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
/** Triangles of the skull surface whose direction passes pred(); centred at the skull centre.
 *  planar: UVs map the 64x80 face canvas exactly like style/face.js. */
function headPart(key, pred, { scale = 1, push = 0, planar = false } = {}) {
  return cached('hp:' + key, () => {
    const src = new THREE.SphereGeometry(1, 10, 8).toNonIndexed(); // coarse: flat shading shows the facets
    const P = src.attributes.position, UV = src.attributes.uv;
    const pos = [], uvs = [], nrm = [];
    for (let i = 0; i < P.count; i += 3) {
      _c.set(0, 0, 0);
      for (let k = 0; k < 3; k++) { _c.x += P.getX(i + k); _c.y += P.getY(i + k); _c.z += P.getZ(i + k); }
      _c.normalize();
      if (!pred(_c)) continue;
      for (let k = 0; k < 3; k++) {
        _n.set(P.getX(i + k), P.getY(i + k), P.getZ(i + k)).normalize();
        headShape(_n.x, _n.y, _n.z, _v);
        _v.multiplyScalar(scale).addScaledVector(_n, push);
        pos.push(_v.x, _v.y, _v.z);
        if (planar) uvs.push((_v.x / scale + 0.1) / 0.2, (_v.y / scale + 0.125) / 0.25);
        else uvs.push(UV.getX(i + k) * 3, UV.getY(i + k));
        _v.set(_n.x / HW, _n.y / HH, _n.z / HD).normalize(); nrm.push(_v.x, _v.y, _v.z);
      }
    }
    src.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    return g;
  });
}
/** Tapered limb hanging down from its origin: radius rTop at 0, rBot at -len. */
function limbGeo(rTop, rBot, len, sides = 6) {
  return cached(`limb:${rTop}:${rBot}:${len}:${sides}`, () => {
    const g = new THREE.CylinderGeometry(rTop, rBot, len, sides, 1); g.translate(0, -len / 2, 0); return g;
  });
}
const sphereGeo = (w = 10, h = 7) => cached('sph' + w + 'x' + h, () => new THREE.SphereGeometry(1, w, h));
const coneGeo = () => cached('cone', () => new THREE.ConeGeometry(1, 1, 5));
function mesh(geo, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); return o;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
/** Static parts baked into ONE cached geometry (one draw call). parts: [geo, [x,y,z], [rx,ry,rz], [sx,sy,sz]].
 *  Indexed and non-indexed inputs are both fine (everything is de-indexed). */
function baked(key, partsFn) {
  return cached('bk:' + key, () => {
    const geos = partsFn().map(([g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]]) => {
      const c = (g.index ? g.toNonIndexed() : g.clone());
      for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
      _m4.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s));
      c.applyMatrix4(_m4);
      if (!g.userData.shared) g.dispose();
      return c;
    });
    const out = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return out;
  });
}
/** Native 32x40 painted face canvas (big crisp pixels), same logical space as style/face.js. */
function hiFace() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 40;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const tex = finishTex(new THREE.CanvasTexture(c));
  return {
    c, g, tex,
    draw(fn) { g.imageSmoothingEnabled = false; fn(g, 32, 40); tex.needsUpdate = true; },
  };
}
/** Fill a rect snapped to whole pixels (no soft anti-aliased edges on a 32x40 canvas). */
function px(g, color, x, y, w = 1, h = 1) { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
// During the jumpscare the engine puts the ROOT ~0.3 m in front of the camera. Hunched or leaning
// bodies push the head past that; slide the body back so `node` ends up where the root was.
function centerOnCamera(root, node, extra = 0) {
  root.updateMatrixWorld(true);
  node.getWorldPosition(_b);
  const fx = Math.sin(root.rotation.y), fz = Math.cos(root.rotation.y);
  const ahead = (_b.x - root.position.x) * fx + (_b.z - root.position.z) * fz;
  root.translateZ(-ahead - extra);
}
/** Slide the body sideways so `node` sits on the root's forward line (the camera's line of sight in a jumpscare). */
function centerLateral(root, node) {
  root.updateMatrixWorld(true);
  node.getWorldPosition(_b);
  const rx = Math.cos(root.rotation.y), rz = -Math.sin(root.rotation.y);
  const side = (_b.x - root.position.x) * rx + (_b.z - root.position.z) * rz;
  root.position.x -= rx * side; root.position.z -= rz * side;
}
/** Put `node` at the camera's eye height (the engine aims the neck pivot there). */
function liftTo(root, node, eyeY) {
  root.updateMatrixWorld(true); node.getWorldPosition(_b);
  root.position.y += eyeY - _b.y;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const pulse = (t, a, b) => (t < a || t > b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI)); // 0..1..0 over [a,b]

// ---------------------------------------------------------------------------
// Shared motion: pose layers + a root driver with door stand-off.
// ---------------------------------------------------------------------------
const DOOR_Z = WIN.outerZ;       // outer face of the closed doors (main.js DOOR_FACE_Z)
const _box = new THREE.Box3();

/** Neutral standing pose (what makeHumanoid builds), so each frame can be posed from scratch. */
function restPose(h) {
  for (const j of [h.hips, h.torso, h.neck, h.head, h.legL.hip, h.legL.knee, h.legR.hip, h.legR.knee, h.armL.elbow, h.armR.elbow]) j.rotation.set(0, 0, 0);
  h.legL.foot.rotation.set(0, 0, 0); h.legR.foot.rotation.set(0, 0, 0);
  h.armL.shoulder.rotation.set(0, 0, -0.07); h.armR.shoulder.rotation.set(0, 0, 0.07);
  h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.08;
  h.hips.position.set(0, 0.95, 0);
}
const JOINT = {
  hips: (h) => h.hips, torso: (h) => h.torso, neck: (h) => h.neck, head: (h) => h.head,
  ls: (h) => h.armL.shoulder, le: (h) => h.armL.elbow, rs: (h) => h.armR.shoulder, re: (h) => h.armR.elbow,
  lh: (h) => h.legL.hip, lk: (h) => h.legL.knee, rh: (h) => h.legR.hip, rk: (h) => h.legR.knee,
};
/** Add a pose layer: P = { torso: [rx, ry, rz], ls: [...], ..., hipsY: dy, hipsZ: dz } scaled by w. */
function addPose(h, P, w = 1) {
  if (w <= 0) return;
  for (const k in P) {
    const v = P[k];
    if (k === 'hipsY') h.hips.position.y += v * w;
    else if (k === 'hipsZ') h.hips.position.z += v * w;
    else { const r = JOINT[k](h).rotation; r.x += v[0] * w; r.y += (v[1] || 0) * w; r.z += (v[2] || 0) * w; }
  }
}

/** Front-most point of the whole visitor, relative to its root (z). */
function frontReach(root) {
  root.updateMatrixWorld(true);
  _box.setFromObject(root);
  root.getWorldPosition(_b);
  return _box.max.z - _b.z;
}

/** Root driver. Follows the engine's z with its own lag (stutters / stops), and runs to the door itself. */
function makeMover(root) {
  return {
    x: 0, z: 0, v: 0, ready: false, wp: 0, lastStep: 0, moved: 0, standZ: null, stepped: false,
    sync() {
      if (!this.ready) { this.x = root.position.x; this.z = root.position.z; this.ready = true; }
      else this.z = Math.min(this.z, root.position.z); // the closed door may have pushed us back
    },
    /** Chase the engine's z (tz) at up to vmax m/s; hold = stand still this frame (it catches up later). */
    follow(dt, tz, vmax, hold = false) {
      const d = hold ? 0 : clamp(tz - this.z, -vmax * dt, vmax * dt);
      this.z += d; this.moved = Math.abs(d); this.v = this.moved / Math.max(dt, 1e-4);
      this._walk(this.moved);
    },
    /** Run to (tx, tz): accelerate to vmax, brake to stop exactly on tz. */
    rush(dt, tx, tz, vmax, acc, dec = 7, hold = false) {
      const d = tz - this.z;
      let st = 0;
      if (d < -0.0005) hold = false; // shut in at the glass: back off at once to make room for the attack
      if (hold) this.v = Math.max(0, this.v - dec * 2 * dt);
      else if (d > 0.0005) { this.v = Math.min(this.v + acc * dt, vmax, Math.sqrt(2 * dec * d) + 0.05); st = Math.min(d, this.v * dt); }
      else if (d < -0.0005) { st = -Math.min(-d, 1.5 * dt); this.v = 0; } // backs off from the glass to make room
      else this.v = 0;
      this.z += st;
      const dx = tx - this.x, sx = hold ? 0 : clamp(dx, -1.4 * dt, 1.4 * dt);
      this.x += sx;
      this.moved = Math.abs(st) + Math.abs(sx) * 0.5;
      this._walk(this.moved);
    },
    _walk(m) {
      this.wp += m * 5.2;
      const i = Math.floor(this.wp / Math.PI);
      this.stepped = i !== this.lastStep; this.lastStep = i;
    },
    apply() { root.position.x = this.x; root.position.z = this.z; },
    /** 0..1: how far into its attack stance it is. Behind the stand-off it ramps up over `range`; closer than
     *  the stand-off (rejected right at the door) it stays out of the stance until it has backed off. */
    near(range) {
      const d = this.target - this.z;
      return d >= 0 ? clamp(1 - d / range, 0, 1) : clamp(1 + d / 0.06, 0, 1);
    },
    /** 1 when there's room in front for big moves, fading to 0 while it is still closer than its stand-off. */
    room() { const d = this.target - this.z; return d >= 0 ? 1 : clamp(1 + d / 0.15, 0, 1); },
    /** Measure how far the attack poses reach in front of the root; stand that far from the door.
     *  With `node`, also how far that part sits to the side of the root (so it can be lined up on a window). */
    measure(poseFn, n = 12, node = null, margin = 0) {
      let r = -1, dx = 0, dz = 0;
      for (let i = 0; i < n; i++) {
        poseFn(i / n); r = Math.max(r, frontReach(root));
        if (node) { node.getWorldPosition(_a); root.getWorldPosition(_b); dx += (_a.x - _b.x) / n; dz += (_a.z - _b.z) / n; }
      }
      this.standZ = DOOR_Z - r - margin;
      this.dx = dx; this.faceZ = this.standZ + dz;
      return this.standZ;
    },
    /** Root x that shows the measured part centred in the window on `side` (-1 | 1). */
    winX(side) { return side * winFaceX(this.faceZ) - this.dx; },
    /** Where to stand while rejected. If the engine drives z toward the glass (newer engines expose s.vel and
     *  move s.z in 'rejected'), follow it — never closer than the measured stand-off; otherwise run to the stand-off. */
    rejectTarget(s) {
      if (this.z0 === undefined) this.z0 = s.z;
      const engineDrives = s.vel !== undefined || Math.abs(s.z - this.z0) > 0.02;
      this.target = engineDrives ? Math.min(s.z, this.standZ) : this.standZ;
      return this.target;
    },
  };
}

// ---------------------------------------------------------------------------
// OPEN FACE — a tired businessman. A thin seam runs down his face. Shut the door
// on him and his head peels open like a flower around a ring of churning teeth,
// he runs at the glass and grinds the open head against the window.
// ---------------------------------------------------------------------------
monster({
  id: 'open-face',
  name: 'Open Face',
  difficulty: 2,
  hint: 'There was a seam down the middle of his face.',
  doorAttack: 'blood',
  build(ctx) {
    const { rng, audio } = ctx;
    const skin = 0xb58866, skinCss = css(skin); // tired, a little grey under the warm skin
    const h = ctx.makeHumanoid(ctx.outfit(rng, {
      skin, top: 'dress-shirt', shirt: PAL.beige, print: 'none', tie: OX, jacket: PAL.charcoal, jacketStyle: 'plain',
      pantsStyle: 'slacks', pants: PAL.charcoal, shoeStyle: 'dress', shoes: PAL.shoeBrown, skirt: false,
      hairStyle: 'bald', height: 1.02, width: 1.0,
    }));
    const bc = briefcase(0x3a2a1c);
    h.holdInHand('R', bc);
    h.skull.visible = false; h.face.mesh.visible = false; // we build a head that can split in two

    // painted face shared by both halves (same 64x80 layout as the human faces)
    const F = hiFace();
    let lastSeam = -1;
    function paintFace(seam) { // seam 0..1
      const q = Math.round(seam * 10); if (q === lastSeam) return; lastSeam = q;
      F.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK, age: 0.5 });
        px(g, rgbaOf(PAL.skinShadow, 0.55), w / 2 - 9, 19, 6, 2); px(g, rgbaOf(PAL.skinShadow, 0.55), w / 2 + 3, 19, 6, 2); // eye bags
        // the tell, always there: a hairline seam from the scalp to the chin, a shade too dark
        px(g, rgbaOf(0x5a2a20, 0.35 + seam * 0.6), w / 2, 0, 1, hh);
        if (seam > 0.25) {
          // stitched stair-steps once it starts to give, a bead of blood at the lip
          const c = rgbaOf(seam > 0.6 ? OX_DK : OX, 0.5 + seam * 0.5);
          px(g, c, w / 2, 0, seam > 0.6 ? 2 : 1, hh);
          for (let y = 2; y < hh; y += 5) px(g, rgbaOf(OX, 0.9), w / 2 + ((y / 5) % 2 ? 2 : -1), y, 1, 2 + Math.round(seam * 2));
          if (seam > 0.5) { px(g, rgbaOf(OX_DK, 0.9), w / 2 - 1, 29, 4, 1); px(g, rgbaOf(OX, 0.85), w / 2 + 1, 30, 1, 3 + Math.round(seam * 6)); }
        }
      });
    }
    paintFace(0);
    const skinM = ctx.mat({ color: skin });
    const hairM = ctx.mat({ map: ctx.canvasTex(16, 16, (g, w, hh) => { // receding dark hair: painted strand blocks
      g.fillStyle = '#2a231c'; g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 2) px(g, rng.chance(0.5) ? '#3a3026' : '#1f1a15', x, rng.int(0, 6), 1, rng.int(4, 10));
    }) });
    const faceM = ctx.mat({ map: F.tex });
    // the inside of his head: hand-painted pixel blocks in oxblood / ink / bone, high contrast so it pops in VR
    const fleshTex = ctx.canvasTex(16, 16, (g, w, hh) => {
      g.fillStyle = css(OX); g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 9; i++) px(g, css(rng.chance(0.5) ? OX_LT : OX_DK), rng.int(0, w - 3), rng.int(0, hh - 3), rng.int(2, 4), rng.int(1, 3));
      px(g, css(0xa86a50), 0, 0, w, 1); px(g, css(OX_DK), 0, hh - 1, w, 1); // fat line at the rim, dark core
      for (let i = 0; i < 5; i++) px(g, rgbaOf(PAL.bone, 0.7), rng.int(1, w - 2), rng.int(2, hh - 3), 1, 1);   // bone chips
      for (let y = 3; y < hh; y += 4) px(g, css(0x8a3a2c), rng.int(0, 4), y, rng.int(4, 9), 1);               // wet ridges
    });
    const fleshM = ctx.mat({ map: fleshTex, side: THREE.DoubleSide, emissive: 0x220806 });
    const gumTex = ctx.canvasTex(16, 8, (g, w, hh) => {
      g.fillStyle = css(OX_LT); g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 2) px(g, css(OX_DK), x, hh - 2 - (x % 4 ? 1 : 0), 1, 3); // dark pockets between teeth
      px(g, css(0x8a3a2c), 0, 0, w, 1);
    });
    const gumM = ctx.mat({ map: gumTex, emissive: 0x2a0a08 });
    const toothM = ctx.mat({ color: TOOTH, emissive: 0x262216 }); // teeth catch the light even in the fog
    const throatTex = ctx.canvasTex(16, 16, (g, w, hh) => { // concentric stepped rings into the dark
      const ring = [OX_LT, OX, OX_DK, PAL.ink];
      ring.forEach((c, i) => px(g, css(c), i * 2, i * 2, w - i * 4, hh - i * 4));
    });
    const voidM = ctx.flat({ map: throatTex });

    const halves = [], halfIn = [];
    for (const side of [-1, 1]) {
      // hinge at the outer side of the jaw: the halves peel outward like petals
      const pivot = new THREE.Group(); pivot.position.set(0.1 * side, 0.0, 0); h.head.add(pivot);
      const half = new THREE.Group(); half.position.set(-0.1 * side, 0.12, 0); pivot.add(half);
      const mine = (c) => c.x * side > 0;
      // skull shell + ear in one mesh
      half.add(new THREE.Mesh(baked('of-skull' + side, () => [
        [headPart('of-skull-raw' + side, (c) => mine(c) && !isFaceDir(c))],
        [sphereGeo(6, 4), [side * (HW + 0.004), 0, -0.008], [0, 0, 0], [0.012, 0.03, 0.02]],
      ]), skinM));
      half.add(new THREE.Mesh(headPart('of-face' + side, (c) => mine(c) && isFaceDir(c), { push: 0.0015, planar: true }), faceM));
      // receding short hair (crown + back)
      half.add(new THREE.Mesh(headPart('of-hair' + side, (c) => mine(c) && ((c.y > 0.42 && c.z < 0.72) || (c.z < -0.25 && c.y > -0.35)), { scale: 1.03, push: 0.004 }), hairM));
      // raw cut surface where the head splits
      const cut = mesh(cached('cutdisc', () => { const g = new THREE.CircleGeometry(1, 16); g.rotateY(Math.PI / 2); return g; }),
        fleshM, side * 0.0015, -0.005, -0.004, 1, HH * 0.93, HD * 0.86);
      half.add(cut);
      // two uneven rows of teeth along the cut, pointing at the other half (one mesh)
      half.add(new THREE.Mesh(baked('of-teeth' + side, () => {
        const parts = [], r = makeLocalRng(side > 0 ? 7 : 11);
        for (let i = 0; i < 10; i++) {
          const y = -0.105 + i * 0.024, front = 0.075 - Math.abs(y) * 0.28;
          const L = 0.022 + r() * 0.022;
          parts.push([coneGeo(), [side * (0.002 + L * 0.3), y, front], [0, 0, side * Math.PI / 2 + (r() - 0.5) * 0.5], [0.0075, L, 0.0075]]);
          if (i % 2) parts.push([coneGeo(), [side * 0.006, y + 0.01, front - 0.03], [0, 0, side * Math.PI / 2], [0.006, 0.02, 0.006]]);
        }
        return parts;
      }), toothM));
      halves.push(pivot); halfIn.push(half);
    }
    // the maw hidden between the halves: a dark throat ringed with churning teeth, and a tongue
    const maw = new THREE.Group(); maw.position.set(0, 0.12, 0); h.head.add(maw);
    maw.add(mesh(sphereGeo(), voidM, 0, 0, -0.005, 0.055, 0.085, 0.05));
    maw.add(mesh(cached('gum', () => new THREE.TorusGeometry(1, 0.28, 5, 14)), gumM, 0, 0, 0.055, 0.06, 0.088, 0.03));
    const ring = new THREE.Group(); ring.position.z = 0.07; maw.add(ring);
    ring.add(new THREE.Mesh(baked('of-ring', () => {
      const parts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, L = i % 2 ? 0.026 : 0.036;
        parts.push([coneGeo(), [Math.cos(a) * 0.05, Math.sin(a) * 0.076, 0], [0, 0, a + Math.PI / 2], [0.009, L, 0.009]]);
      }
      return parts;
    }), toothM));
    const ring2 = new THREE.Group(); ring2.position.z = 0.035; ring2.scale.setScalar(0.62); maw.add(ring2);
    ring2.add(new THREE.Mesh(baked('of-ring'), toothM)); // a second, smaller ring deeper in, turning the other way
    // tongue: a chain of tapering segments that writhes out of the throat
    const tongue = [];
    let parent = maw;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group(); seg.position.z = i === 0 ? 0.02 : 0.045; parent.add(seg);
      const r = 0.022 * (1 - i * 0.12);
      seg.add(mesh(cached('tseg', () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0, 0.5); return g; }), gumM, 0, 0, 0, r * 1.5, r, 0.05));
      tongue.push(seg); parent = seg;
    }
    maw.scale.setScalar(0.3); maw.visible = false;

    let open = 0, hitch = 0, hitchT = rng.range(2, 3.5), wetT = 0, rejT = -1, jsT = 0, roared = false, dropped = null, bash = 0;
    const mv = makeMover(h.root);
    const winSide = rng.chance(0.5) ? -1 : 1;
    function setOpen(k, t, spread = 0) {
      const e = ease(k);
      const flut = e > 0.5 ? 1 : 0;
      halves[0].rotation.z = e * (1.15 + spread) + flut * Math.sin(t * 23) * 0.04;
      halves[1].rotation.z = -e * (1.15 + spread) - flut * Math.sin(t * 19) * 0.04;
      halves[0].rotation.y = -e * (0.35 + spread * 0.5); halves[1].rotation.y = e * (0.35 + spread * 0.5);
      maw.visible = e > 0.02;
      maw.scale.setScalar(0.3 + e * 0.8);
      ring.rotation.z = t * 1.8 * e; ring2.rotation.z = -t * 2.6 * e; // the teeth churn, two rings against each other
      tongue.forEach((sg, i) => { sg.visible = e > 0.4; sg.rotation.x = (0.12 + Math.sin(t * 7 - i * 0.9) * 0.2) * e; sg.rotation.y = Math.sin(t * 5.3 - i * 1.1) * 0.22 * e; });
    }
    // door attack: open head ground against the window, hands slapping the glass round it
    const ATT = (k, b) => ({
      torso: [0.22 + b * 0.16, 0, 0], neck: [-0.1, 0, 0], head: [-0.22 - b * 0.1, 0, Math.sin(k * 6.283) * 0.12],
      ls: [-0.3, 0, -1.95 + Math.sin(k * 6.283) * 0.25], le: [-0.35 - Math.max(0, Math.sin(k * 6.283)) * 0.25, 0, 0],
      rs: [-0.3, 0, 1.95 + Math.sin(k * 6.283) * 0.25], re: [-0.35 - Math.max(0, -Math.sin(k * 6.283)) * 0.25, 0, 0],
      lh: [-0.12, 0, 0], rh: [0.18, 0, 0], lk: [0.15, 0, 0], rk: [0.1, 0, 0],
    });
    function attackPose(k, b) { restPose(h); addPose(h, ATT(k, b)); setOpen(1, 0, 0.25); }
    return {
      object: h.root, h, speed: 1.05, waitTime: 2.6, gait: 'custom', ownsTransform: true,
      step() {}, // footsteps come from our own stride (stutters and the charge)
      update(dt, s) {
        if (s.phase === 'jumpscare') {
          jsT = s.scareT !== undefined ? s.scareT : jsT + dt;
          const placeRoot = s.scareStage === undefined; // newer engines place the root themselves
          restPose(h);
          const lunge = ease(jsT / 0.18);
          addPose(h, { torso: [0.15 + lunge * 0.2, 0, 0], head: [-0.35, 0, Math.sin(jsT * 40) * 0.08], ls: [-1.9, 0, -0.5], le: [-0.6, 0, 0], rs: [-1.9, 0, 0.5], re: [-0.6, 0, 0] });
          setOpen(1, s.t + jsT * 3, 0.35 + Math.sin(jsT * 30) * 0.08);
          tongue.forEach((sg, i) => { sg.rotation.x = 0.1 + Math.sin(jsT * 18 - i) * 0.12; sg.rotation.y = Math.sin(jsT * 13 - i) * 0.2; });
          if (placeRoot) centerOnCamera(h.root, maw, 0.1 - lunge * 0.06);
          return;
        }
        mv.sync();
        const t = s.t;
        // --- root ---
        if (s.phase === 'rejected') {
          rejT += dt;
          // measure once the briefcase is out of his hand (it drops at 0.3 s); until then he stands frozen
          if (mv.standZ === null && dropped) { mv.measure((k) => attackPose(k, k > 0.5 ? 1 : 0), 12, maw); }
          if (mv.standZ === null) mv.follow(dt, mv.z, 0, true); else mv.rush(dt, mv.winX(winSide), mv.rejectTarget(s), 4.6, 7, 8, rejT < 0.45);
        } else {
          hitchT -= dt;
          const holdStep = hitch > 0.5; // a dead stop when the head hitches
          mv.follow(dt, s.z, 1.05 * 1.8, holdStep);
        }
        mv.apply();
        if (mv.stepped) audio.step(h.root.position, s.phase === 'rejected' ? 1 : 0.45);
        const run = s.phase === 'rejected' ? clamp(mv.v / 3, 0, 1) || 0 : 0; // (|| 0: the first moments after being shut out have no speed yet)
        const near = s.phase === 'rejected' ? mv.near(0.5) || 0 : 0;
        // --- body ---
        restPose(h);
        const walkAmt = clamp(mv.v / 1.05, 0, 1.4) * (1 - near);
        if (walkAmt > 0.02) ctx.walkCycle(h, mv.wp, Math.min(1.3, walkAmt), { stiff: s.phase !== 'rejected', armSwing: 0.2 });
        else { h.hips.position.y = 0.95; } // no breathing at all: unnaturally still
        // approach: now and then the head hitches and the seam parts a hair, with a wet click
        if (s.phase === 'approach' || s.phase === 'wait') {
          if (hitchT < 0 && s.dist < 11) {
            hitchT = rng.range(2.4, 4.2); hitch = 1;
            if (s.dist < 7) audio.nightSqueak(h.head.getWorldPosition(_a), 0.15);
          }
        }
        hitch = Math.max(0, hitch - dt / 0.22);
        let openK = hitch * 0.05;
        if (s.phase === 'approach') { paintFace(clamp((7 - s.dist) / 6, 0, 0.45)); h.head.rotation.x += clamp((6 - s.dist) / 4, 0, 1) * 0.12; }
        if (s.phase === 'wait') {
          // still as a photograph. The seam weeps; once, the two halves of his face slide out of line, then back.
          paintFace(clamp(0.45 + s.phaseT * 0.12, 0, 0.75));
          h.head.rotation.x += 0.12; h.head.rotation.z = ease(s.phaseT / 2) * 0.1;
          const slip = pulse(s.phaseT, 1.0, 1.7);
          halfIn[0].position.y = 0.12 + slip * 0.008; halfIn[1].position.y = 0.12 - slip * 0.004;
          if (s.phaseT > 1.0 && !wetT) { wetT = 1; audio.nightSqueak(h.head.getWorldPosition(_a), 0.2); }
          h.armL.shoulder.rotation.z -= pulse(s.phaseT, 1.4, 1.6) * 0.05; // one finger-twitch of the free hand
        } else { halfIn[0].position.y = halfIn[1].position.y = 0.12; }
        if (s.phase === 'enter') { openK = Math.min(0.35, s.phaseT * 0.3); paintFace(0.9); }
        if (s.phase === 'rejected') {
          paintFace(1);
          // a beat of stillness... then the head tears open
          if (rejT > 0.3 && !roared) {
            roared = true;
            audio.nightTear(h.head.getWorldPosition(_a), 0.9); audio.later(() => audio.nightRoar(h.root.position, 1.6, 1.3), 450);
            // the briefcase drops where he stood
            h.root.attach(bc); dropped = { x: mv.x + bc.position.x, z: mv.z + bc.position.z, y: bc.position.y, vy: 0 };
          }
          open = rejT < 0.3 ? 0.03 : Math.min(1, open + dt * 3.2);
          openK = open;
          // running: lurching sprint, arms out in front
          addPose(h, { torso: [0.3, 0, Math.sin(mv.wp) * 0.08], head: [-0.25, 0, 0], ls: [-1.5 + Math.sin(t * 13) * 0.35, 0, -0.2], rs: [-1.5 - Math.sin(t * 11) * 0.35, 0, 0.2], le: [-0.4, 0, 0], re: [-0.4, 0, 0] }, run * (1 - near));
          // at the glass: grinds the open head on the window, hands slapping round it; the engine's slams make it bash
          bash = Math.max(0, bash - dt * 3.5);
          if (near > 0) addPose(h, ATT((t * 0.9) % 1, ease(bash)), near);
          if (near > 0.9 && rng() < dt * 0.6) audio.nightGurgle(h.head.getWorldPosition(_a), 0.8);
        }
        setOpen(openK, t, s.phase === 'rejected' ? near * 0.25 : 0);
        if (dropped) { // fall, then lie still on the floor where it was dropped
          dropped.vy -= 9.8 * dt; dropped.y = Math.max(0.29, dropped.y + dropped.vy * dt);
          bc.position.set(dropped.x - mv.x, dropped.y, dropped.z - mv.z); bc.rotation.set(0, 0.4, dropped.y <= 0.29 ? 0.12 : 0);
        }
      },
      onPhase(p) {
        if (p === 'rejected') { rejT = 0; mv.standZ = null; mv.z0 = undefined; }
        if (p === 'slam') { bash = 1; audio.nightGurgle(h.head.getWorldPosition(_a), 0.5); }
        if (p === 'jumpscare') { jsT = 0; audio.nightTear(null, 0.6); audio.nightRoar(null, 1.5, 1.4); }
      },
    };
  },
});

/** Tiny local RNG for baking cached geometry (cached once, so it must not depend on the visitor's seed). */
function makeLocalRng(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

// ---------------------------------------------------------------------------
// THE BUTCHER — far too big, bone mask with something red behind the eye slits,
// a stained apron, a meat hook on a chain, a cleaver dragging on the floor.
// Shut the door and it charges, then hacks at the window.
// ---------------------------------------------------------------------------
monster({
  id: 'butcher',
  name: 'The Butcher',
  difficulty: 1,
  hint: 'Nobody human is that big. Or drags a cleaver.',
  doorAttack: 'scratch', // cleaver gouges on the glass
  build(ctx) {
    const { rng, audio } = ctx;
    const h = ctx.makeHumanoid({
      seed: rng.int(1, 9999), skin: 0x7d6650, top: 'sweater', shirt: 0x3c3e36, print: 'none',
      pantsStyle: 'slacks', pants: PAL.charcoal, shoeStyle: 'boot', shoes: 0x2a2118,
      hairStyle: 'bald', height: 1.25, width: 1.42,
      face: (g, w, hh) => { g.fillStyle = '#2b211a'; g.fillRect(0, 0, w, hh); }, // what's under the mask
    });
    // the mask covers the face: hide anything that sticks out of it (the faceted prism nose, ears are under the hood)
    for (const c of h.face.mesh.children) c.visible = false;
    // huge raw hands
    h.armL.hand.scale.setScalar(1.6); h.armR.hand.scale.setScalar(1.6);
    // dirty burlap hood over the skull, leaving the face for the mask
    const hoodM = ctx.mat({ map: ctx.canvasTex(32, 32, (g, w, hh) => { // burlap: woven blocks, darker seams, old blood
      g.fillStyle = '#4a4232'; g.fillRect(0, 0, w, hh);
      for (let y = 0; y < hh; y += 2) for (let x = (y / 2) % 2 ? 1 : 0; x < w; x += 2) px(g, '#564d3a', x, y, 1, 1); // weave
      for (let y = 0; y < hh; y += 8) px(g, '#353025', 0, y, w, 1);                                                   // seams
      for (let i = 0; i < 6; i++) { const x = rng.int(0, w - 4), y = rng.int(0, hh - 5); px(g, css(OX), x, y, 3, 2); px(g, css(OX_DK), x + 1, y + 1, 2, 3); }
      for (let x = 1; x < w; x += 4) px(g, '#2a251c', x, rng.int(0, 3), 1, 2);                                        // stitches at the crown
    }) });
    const headC = new THREE.Group(); headC.position.y = 0.12; h.head.add(headC);
    // hood + a ragged neck flap in one mesh
    headC.add(new THREE.Mesh(baked('bu-hood', () => [
      [headPart('bu-hood-raw', (c) => !(c.z > 0.42 && c.y < 0.7 && c.y > -0.92), { scale: 1.04, push: 0.006 })],
      [new THREE.CylinderGeometry(0.1, 0.135, 0.12, 8, 1, true), [0, -0.15, -0.01], [0, 0, 0], [1.05, 1, 1.0]],
    ]), hoodM));
    // curved hockey-style mask shell that sits proud of the face
    const maskTex = hiFace();
    maskTex.draw((g, w, hh) => { // aged bone hockey mask: baked shading, pixel cracks, ink holes, oxblood
      g.fillStyle = css(AGED_BONE); g.fillRect(0, 0, w, hh);
      px(g, css(0xb3aa8c), 0, 0, 3, hh); px(g, css(0xb3aa8c), w - 3, 0, 3, hh);   // sides turn away from the light
      px(g, css(0xa39a7c), 0, hh - 8, w, 8); px(g, css(0x948b6e), 0, hh - 4, w, 4); // stepped shadow under the chin
      px(g, css(0xd9d2b8), 9, 4, 14, 2); px(g, css(0xd9d2b8), 11, 6, 10, 1);       // painted forehead light
      px(g, css(0x8f8668), 7, 13, 8, 1); px(g, css(0x8f8668), w - 15, 13, 8, 1);   // heavy brow shadow
      px(g, INK, 8, 15, 6, 3); px(g, INK, w - 14, 15, 6, 3);                      // eye slits
      for (const [x, y] of [[16, 9], [13, 24], [19, 24], [16, 28], [11, 31], [21, 31], [14, 34], [18, 34], [16, 21]]) px(g, css(0x2b2620), x - 1, y, 2, 2);
      px(g, css(OX), 6, 8, 5, 1); px(g, css(OX), w - 11, 8, 5, 1); px(g, css(OX), 7, 9, 3, 1); px(g, css(OX), w - 10, 9, 3, 1); // chevrons
      // cracks: stepped 1-px brown lines
      const crack = (pts) => { for (const [x, y, l, down] of pts) px(g, css(0x6a5f48), x, y, down ? 1 : l, down ? l : 1); };
      crack([[4, 5, 3, 0], [6, 6, 3, 1], [7, 9, 2, 0], [8, 10, 2, 1], [25, 22, 3, 1], [24, 25, 2, 0], [23, 26, 3, 1]]);
      // dried blood runs: dark core, lighter edge
      for (const [x, y, l] of [[20, 17, 13], [9, 27, 6], [21, 31, 6], [11, 18, 9]]) { px(g, css(OX), x, y, 2, l); px(g, css(OX_DK), x, y + 1, 1, l - 1); }
      px(g, css(0x8f8668), 4, 22, 2, 2); px(g, css(0x8f8668), 25, 12, 2, 1);        // scuffs
      // a fresh hand-print smear across the jaw
      px(g, rgbaOf(OX_LT, 0.85), 18, 32, 7, 3); for (let i = 0; i < 4; i++) px(g, rgbaOf(OX_LT, 0.85), 18 + i * 2, 29, 1, 3);
    });
    const maskM = ctx.mat({ map: maskTex.tex, side: THREE.DoubleSide });
    headC.add(new THREE.Mesh(headPart('bu-mask', (c) => c.z > 0.38 && c.y < 0.78 && c.y > -0.88 && Math.abs(c.x) < 0.86, { push: 0.014, planar: true }), maskM));
    // something red looks back out of the eye slits (unlit pin-points, they glow in the fog)
    const eyeM = ctx.flat({ color: 0xa8241a });
    const eyes = new THREE.Mesh(baked('bu-eyes', () => [
      [BOX, [-0.031, 0.021, 0.104], [0, -0.25, 0], [0.011, 0.006, 0.003]], [BOX, [0.031, 0.021, 0.104], [0, 0.25, 0], [0.011, 0.006, 0.003]],
    ]), eyeM);
    headC.add(eyes);
    // elastic straps around the head
    const strapM = ctx.mat({ color: 0x4a3c2e });
    headC.add(new THREE.Mesh(baked('bu-straps', () => [0.05, -0.03].map((y) => [new THREE.TorusGeometry(1, 0.06, 3, 12, Math.PI), [0, y, -0.004], [-Math.PI / 2, 0, 0], [HW + 0.007, HD * 1.06, 0.1]])), strapM));
    // stained apron
    const apronTex = ctx.canvasTex(24, 40, (g, w, hh) => { // dirty canvas apron soaked in old oxblood
      g.fillStyle = '#8a8672'; g.fillRect(0, 0, w, hh);
      px(g, '#767260', 0, 0, 2, hh); px(g, '#767260', w - 2, 0, 2, hh);                 // folds at the sides
      for (let y = 6; y < hh; y += 9) px(g, '#7c7865', 0, y, w, 1);                         // creases
      for (let i = 0; i < 11; i++) { // splatter clusters: dried core + fresher rim, stepped edges
        const x = rng.int(1, w - 6), y = rng.int(2, hh - 8), sw = rng.int(3, 6), sh = rng.int(2, 5);
        px(g, css(OX), x, y, sw, sh); px(g, css(OX_DK), x + 1, y + 1, Math.max(1, sw - 2), Math.max(1, sh - 1));
        if (rng.chance(0.6)) px(g, css(OX), x + rng.int(0, sw - 1), y + sh, 1, rng.int(2, 6));   // a drip
      }
      for (let i = 0; i < 3; i++) { const x = rng.int(2, w - 6), y = rng.int(8, hh - 12); for (let k = 0; k < 4; k++) px(g, css(OX_LT), x + k * 1.5, y + (k % 2), 1, 5); } // wiped fingers
      px(g, css(OX), 0, hh - 4, w, 4); px(g, css(OX_DK), 0, hh - 2, w, 2);              // soaked hem
      for (let x = rng.int(0, 2); x < w; x += rng.int(2, 5)) {                            // uneven wicking up from it
        const l = rng.int(3, 12), bw = rng.int(1, 2); px(g, css(OX), x, hh - 4 - l, bw, l); if (l > 5) px(g, css(OX_DK), x, hh - 4 - l + 3, 1, l - 3);
      }
    });
    const apronM = ctx.mat({ map: apronTex, side: THREE.DoubleSide });
    // apron wraps the front of the body (open arcs of a cylinder, squashed to the torso's oval)
    const arc = (r, len) => cached(`apron:${r}:${len}`, () => new THREE.CylinderGeometry(r, r * 1.08, len, 8, 1, true, -0.95, 1.9));
    h.torso.add(mesh(arc(0.118, 0.46), apronM, 0, 0.3, 0.004, 1.55, 1, 1));
    h.hips.add(mesh(arc(0.112, 0.52), apronM, 0, -0.22, 0.01, 1.6, 1, 1));
    // hunched, heavy upper back + a bull neck
    h.torso.add(mesh(baked('bu-hump', () => [
      [sphereGeo(10, 6), [0, 0.56, -0.05], [0, 0, 0], [0.17, 0.1, 0.11]],
      [sphereGeo(10, 6), [0, 0.62, -0.02], [0, 0, 0], [0.09, 0.07, 0.08]],
    ]), h.mats.shirt));
    // meat hook on a chain swinging from the belt
    const steelM = ctx.mat({ color: 0x575a52, metal: true });
    const hook = new THREE.Group(); hook.position.set(0.15, -0.06, 0.1); h.hips.add(hook);
    hook.add(new THREE.Mesh(baked('bu-hook', () => {
      const parts = [];
      for (let i = 0; i < 5; i++) parts.push([new THREE.TorusGeometry(0.014, 0.004, 3, 6), [0, -0.012 - i * 0.022, 0], [0, i % 2 ? Math.PI / 2 : 0, 0]]);
      parts.push([new THREE.TorusGeometry(0.04, 0.0065, 4, 9, Math.PI * 1.35), [0, -0.165, 0], [0, 0, Math.PI * 0.85]]);
      parts.push([new THREE.ConeGeometry(0.007, 0.03, 4), [0.035, -0.15, 0], [0, 0, 0.4]]);
      return parts;
    }), steelM));
    // cleaver in right hand, blade towards the floor
    const cleaver = new THREE.Group();
    cleaver.add(box(ctx.mat({ color: 0x3a2618 }), 0.034, 0.14, 0.034, 0, -0.03, 0));
    const bladeTex = ctx.canvasTex(16, 24, (g, w, hh) => { // dull greenish steel, honed edge, rust and blood blocks
      g.fillStyle = css(PAL.steel); g.fillRect(0, 0, w, hh);
      for (let x = 0; x < w; x += 3) px(g, '#686d64', x, 0, 1, hh - 3);
      px(g, '#a9ad9f', 0, hh - 3, w, 2); px(g, '#8a8f82', 0, hh - 1, w, 1);                // honed edge
      for (let i = 0; i < 7; i++) { const x = rng.int(0, w - 3), y = rng.int(4, hh - 4); px(g, css(OX), x, y, rng.int(2, 3), rng.int(1, 3)); }
      px(g, css(OX_LT), 0, hh - 6, w, 3);                                                   // fresh along the edge
      px(g, css(PAL.rust), 0, 0, w, 2); px(g, INK, 3, 3, 2, 2); px(g, INK, w - 5, 3, 3, 3);   // rusty spine, rivet, hanging hole
    });
    const blade = box(ctx.mat({ map: bladeTex, side: THREE.DoubleSide, emissive: 0x0c0d0b }), 0.014, 0.34, 0.17, 0, -0.26, 0.06);
    cleaver.add(blade);
    h.holdInHand('R', cleaver);
    cleaver.position.y += 0.05;
    const cleaverBase = cleaver.rotation.clone();

    let breathT = 1, scrapeT = 0, stopT = rng.range(3, 5), stopping = 0, rejT = -1, jsT = 0, chopHit = false, tapT = 0;
    const mv = makeMover(h.root);
    const scrape = (p) => audio.nightDrag(p, 0.55);
    // the chop cycle (1.25 s): slow wind-up, a fast drop onto the right window, blade stuck, wrench free
    const CHOP = 1.25;
    // its elbow is held out level with the shoulder so the blade comes down inside the other window
    function chopZ(k) { // forearm swing in the body's frontal plane, from an upper arm held out sideways (+ = up)
      if (k < 0.45) return lerp(-1.3, 0.9, ease(k / 0.45));           // raise, leaning back
      if (k < 0.57) return lerp(0.9, -1.3, ease((k - 0.45) / 0.12));   // CHOP
      if (k < 0.85) return -1.3 + Math.sin((k - 0.57) * 90) * 0.05;    // stuck in the door, wrenching
      return -1.3;
    }
    const ATT = (k) => {
      const lean = k < 0.45 ? -ease(k / 0.45) * 0.12 : k < 0.57 ? lerp(-0.12, 0.2, ease((k - 0.45) / 0.12)) : 0.2 - ease((k - 0.57) / 0.43) * 0.2;
      return {
        // it squats so the mask fills the window, peering up through it
        torso: [0.3 + lean, -0.15, 0], head: [-0.45, 0.2, 0.22],
        rs: [-0.15, 0, 1.9], re: [-0.1, 0, chopZ(k)],
        ls: [-0.2, 0, -1.5], le: [-0.5, 0, 0],                   // the other hand grips the door frame
        lh: [-0.85, 0, 0], lk: [1.35, 0, 0], rh: [-0.6, 0, 0], rk: [1.1, 0, 0], hipsY: -0.2,
      };
    };
    function attackPose(k) { restPose(h); addPose(h, { torso: [0.28, 0, 0], head: [-0.22, 0, 0] }); addPose(h, ATT(k)); cleaver.rotation.copy(cleaverBase); cleaver.rotation.x -= 0.9; }
    return {
      object: h.root, h, glass: { blade }, speed: 0.62, waitTime: 1.8, gait: 'custom', ownsTransform: true,
      step() {},
      update(dt, s) {
        if (s.phase === 'jumpscare') {
          jsT = s.scareT !== undefined ? s.scareT : jsT + dt;
          const placeRoot = s.scareStage === undefined; // newer engines place the root themselves
          restPose(h);
          // raised cleaver, then it comes down right in front of your eyes
          const down = jsT < 0.32 ? 0 : ease((jsT - 0.32) / 0.1);
          addPose(h, { torso: [0.35 + down * 0.25, 0, 0], head: [-0.35 + down * 0.15, 0, Math.sin(jsT * 37) * 0.06],
            rs: [lerp(-3.1, -1.0, down), 0, -0.35], re: [-0.5 * (1 - down), 0, 0], ls: [-1.4, 0, -0.45], le: [-0.9, 0, 0] });
          if (down > 0 && !chopHit) { chopHit = true; audio.nightChop(null); }
          if (placeRoot) centerOnCamera(h.root, headC, 0.04);
          return;
        }
        mv.sync();
        const t = s.t;
        if (s.phase === 'rejected') {
          rejT += dt;
          if (mv.standZ === null) mv.measure(attackPose, 16, headC);
          mv.rush(dt, mv.winX(-1), mv.rejectTarget(s), 4.0, 4.5, 6, rejT < 0.5);
        } else {
          // lumbers, and every few seconds stops dead to look at you, then comes on again
          stopT -= dt;
          if (stopT < 0 && s.phase === 'approach' && s.dist > 4) { stopT = rng.range(3.5, 5.5); stopping = 1.1; audio.nightInhale(h.head.getWorldPosition(_a), 1); }
          stopping = Math.max(0, stopping - dt);
          mv.follow(dt, s.z, 0.62 * 1.9, stopping > 0);
        }
        mv.apply();
        if (mv.stepped) { audio.step(h.root.position, 1); if (s.phase !== 'rejected' && (mv.lastStep & 1)) scrape(h.root.position); }
        const run = s.phase === 'rejected' ? clamp(mv.v / 2.5, 0, 1) : 0;
        const near = s.phase === 'rejected' ? mv.near(0.45) : 0;

        restPose(h);
        const walkAmt = clamp(mv.v / 0.62, 0, 1.5) * (1 - near);
        if (walkAmt > 0.02) ctx.walkCycle(h, mv.wp, Math.min(1.3, walkAmt), { limp: true, stiff: true, armSwing: 0.12, bob: 0.05 });
        // hunched, staring up from under its brow; the cleaver arm hangs so the tip drags the floor
        const heave = Math.sin(t * 1.6) * 0.5 + 0.5;
        addPose(h, { torso: [0.28 + heave * 0.03, 0, Math.sin(mv.wp) * 0.05 * walkAmt], head: [-0.22, 0, 0], rs: [0.22, 0, 0.18], re: [0.08, 0, 0], ls: [0, 0, -0.2] });
        if (stopping > 0) { // stopped: the head turns to find you, slowly, then a little too far
          const k = pulse(1.1 - stopping, 0, 1.1);
          addPose(h, { head: [0.05, 0, 0.35], neck: [0, 0, 0.12] }, k);
        }
        breathT -= dt;
        if (breathT < 0 && s.dist < 9) { breathT = 2.4; audio.breath(h.head.getWorldPosition(_a)); }
        if (s.phase === 'wait') {
          // studies you through the doorway, head rolling; taps the flat of the cleaver on its thigh
          addPose(h, { head: [0, Math.sin(s.phaseT * 0.9) * 0.2, Math.sin(s.phaseT * 1.3) * 0.28] });
          const tap = Math.max(0, Math.sin(s.phaseT * 7.5));
          addPose(h, { rs: [-0.25 * tap, 0, 0.05], re: [-0.4 * tap, 0, 0] });
          tapT -= dt; if (tapT < 0) { tapT = 0.84; audio.knock(h.root.position, 1); }
        }
        if (s.phase === 'enter') addPose(h, { rs: [-2.2 * ease(s.phaseT / 0.6), 0, 0] });
        if (s.phase === 'rejected') {
          // charge: cleaver up, shoulders forward, wide stomping run
          addPose(h, { torso: [0.12, 0, 0], rs: [-0.2, 0, 2.6], re: [-0.3, 0, 0], ls: [-0.4 + Math.sin(mv.wp) * 0.4, 0, -0.25] }, Math.max(run, ease(rejT / 0.5)) * (1 - near) * mv.room());
          if (near > 0) {
            const k = ((rejT * 1) % CHOP) / CHOP;
            addPose(h, ATT(k), near);
            const hit = k > 0.55 && k < 0.61;
            if (hit && !chopHit && near > 0.95) { chopHit = true; audio.nightChop(h.armR.hand.getWorldPosition(_a)); audio.bang(_a); }
            if (k < 0.45) chopHit = false;
            if (k > 0.25 && k < 0.27 && near > 0.95 && rng() < 0.5) audio.nightRoar(h.head.getWorldPosition(_a), 0.6, 1.2);
          }
          scrapeT -= dt;
        }
        cleaver.rotation.copy(cleaverBase);
        if (s.phase === 'approach' || s.phase === 'wait') cleaver.rotation.x += 0.35; // blade tip trails back on the floor
        if (s.phase === 'rejected') cleaver.rotation.x -= 0.9 * clamp(rejT / 0.5, 0, 1); // blade turned edge-down for hacking
        hook.rotation.z = Math.sin(t * 2.1 + mv.wp * 0.5) * 0.25 * (0.3 + walkAmt);
        hook.rotation.x = Math.sin(t * 1.7) * 0.15;
      },
      onPhase(p) {
        if (p === 'wait') audio.growl(h.root.position, 2.4);
        if (p === 'rejected') { rejT = 0; mv.standZ = null; mv.z0 = undefined; chopHit = false; audio.nightRoar(h.head.getWorldPosition(_a), 1.8); }
        if (p === 'jumpscare') { jsT = 0; chopHit = false; audio.nightRoar(null, 1.5, 1.1); }
      },
    };
  },
});

// ---------------------------------------------------------------------------
// NECK SNAP — an office worker. A tiny twitch on the way; at the door her head
// rests at an angle a little past comfortable. Shut the door and her neck snaps,
// stretches, the head turns upside down, and she scuttles at the window in
// stop-motion jerks to press her inverted face to the glass.
// ---------------------------------------------------------------------------
monster({
  id: 'neck-snap',
  name: 'Neck Snap',
  difficulty: 2,
  hint: 'Her head twitched before she reached you.',
  doorAttack: 'press', // face on the glass: fog, smudges, forehead taps
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng, {
      skin: 0xc99a74, hair: 0x241a14, hairStyle: rng.pick(['bob', 'long']), top: 'dress-shirt', print: 'none', shirt: PAL.beige, jacket: 0x4a3a2c,
      skirt: 0x3a3630, pants: 0x3a3630, height: 0.95,
    });
    const h = ctx.makeHumanoid(o);
    const skinCss = css(0xc99a74);
    let lastK = -1;
    function paint(k, look = 0) { // 0 normal .. 1 eyes rolled back, jaw hanging to the chest
      const q = Math.round(k * 8) * 10 + look; if (q === lastK) return; lastK = q;
      const kk = Math.round(k * 8) / 8;
      h.face.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK, mouthCss: css(0x6a3a2e), female: true });
        if (look && kk === 0) { // the polite smile is held a beat too long: corners pulled up, no blink
          px(g, css(0x6a3a2e), w / 2 - 4, 28, 1, 1); px(g, css(0x6a3a2e), w / 2 + 3, 28, 1, 1);
          px(g, rgbaOf(PAL.skinShadow, 0.35), w / 2 - 5, 27, 1, 1); px(g, rgbaOf(PAL.skinShadow, 0.35), w / 2 + 4, 27, 1, 1);
        }
        if (kk > 0) {
          // pupils roll up out of sight: bone whites with an ink sliver, oxblood veins
          px(g, css(0xd9d4c0), w / 2 - 8, 16, 5, 3); px(g, css(0xd9d4c0), w / 2 + 3, 16, 5, 3);
          if (kk < 0.5) { px(g, INK, w / 2 - 7, 16, 2, 1); px(g, INK, w / 2 + 4, 16, 2, 1); }
          px(g, css(0x8a3a2c), w / 2 - 8, 18, 1, 1); px(g, css(0x8a3a2c), w / 2 + 7, 18, 1, 1); px(g, css(0x8a3a2c), w / 2 + 3, 16, 1, 1);
          // jaw hangs open, far too far: a long dark slot with teeth top and bottom, a dark tongue
          const mh = Math.round(1 + kk * 11);
          px(g, css(0x24100c), w / 2 - 3, 27, 6, mh);
          px(g, css(TOOTH), w / 2 - 3, 27, 6, 1); if (mh > 4) px(g, css(TOOTH), w / 2 - 2, 27 + mh - 1, 4, 1);
          if (mh > 6) px(g, css(OX), w / 2 - 2, 27 + mh - 4, 4, 2);
          px(g, rgbaOf(PAL.skinShadow, 0.5), 0, 0, w, 6); // the light falls off as the head turns over
          if (kk > 0.6) { px(g, rgbaOf(OX, 0.9), w / 2 - 7, 19, 1, 4); px(g, rgbaOf(OX, 0.9), w / 2 + 6, 19, 1, 5); } // bloody tears
        }
      });
    }
    paint(0);
    // the stretched neck: skin tube striped with tendons + knuckled vertebrae, only shown once it pulls out
    const neckTex = ctx.canvasTex(16, 32, (g, w, hh) => {
      g.fillStyle = skinCss; g.fillRect(0, 0, w, hh);
      for (let x = 1; x < w; x += 4) px(g, css(0x9c7458), x, 0, 1, hh);                   // tendons
      for (let y = 2; y < hh; y += 6) px(g, rgbaOf(0x6b2a20, 0.7), 0, y, w, 1);             // stretch tears
      for (let i = 0; i < 5; i++) px(g, css(0x7a4a3a), rng.int(0, w - 3), rng.int(0, hh - 3), 2, 2); // bruising
    });
    const neckM = ctx.mat({ map: neckTex });
    const neckStretch = new THREE.Group(); h.neck.add(neckStretch);
    neckStretch.add(new THREE.Mesh(baked('ns-neck', () => {
      const parts = [[limbGeo(0.042, 0.036, 1, 7)]];
      for (let i = 0; i < 6; i++) parts.push([sphereGeo(6, 4), [0, -0.12 - i * 0.15, -0.034], [0, 0, 0], [0.016, 0.03, 0.014]]);
      return parts;
    }), neckM));
    neckStretch.visible = false;

    let twitchT = rng.range(1, 2), twitch = 0, stutter = 0, stutterT = rng.range(2.5, 4), cracked = false, crackT = 0, rejT = -1, jsT = 0, burstT = 0, burst = 0, tapT = 0;
    let roll = 0;
    const neckMesh = h.neck.children[0];
    const mv = makeMover(h.root);
    const winSide = rng.chance(0.5) ? -1 : 1;
    // head offset from the neck pivot (upside down, on the stretched neck) puts the face in the window
    function neckSet(tilt, stretch, fwd = 0) {
      h.neck.rotation.z = tilt * 0.35; h.neck.rotation.x = fwd;
      h.head.rotation.z = tilt * 0.65;
      neckMesh.scale.y = 0.1 * Math.min(stretch, 1.4); neckMesh.position.y = 0.04 * Math.min(stretch, 1.4);
      h.head.position.y = 0.09 * stretch;
      const long = stretch > 1.25;
      neckStretch.visible = long;
      if (long) { neckStretch.position.y = 0.09 * stretch; neckStretch.scale.set(1, 0.09 * stretch - 0.02, 1); }
    }
    // the press: bent at the waist toward the glass, the long neck curling the inverted face into the window
    const ATT = (k) => ({
      torso: [0.27, 0, 0], neck: [-0.4, 0, 0], head: [0.1 + Math.sin(k * 6.283) * 0.05, Math.sin(k * 6.283) * 0.25, 0],
      ls: [-0.3, 0, -1.75 + Math.sin(k * 12.566) * 0.08], le: [-0.4, 0, 0], rs: [-0.3, 0, 1.75 - Math.cos(k * 12.566) * 0.08], re: [-0.4, 0, 0],
      lh: [-0.42, 0, 0], rh: [-0.42, 0, 0], lk: [0.35, 0, 0], rk: [0.35, 0, 0], hipsY: -0.04,
    });
    const STRETCH_AT = 2.3;
    function attackPose(k) { restPose(h); addPose(h, ATT(k)); neckSet(Math.PI, STRETCH_AT, -0.4); }
    return {
      object: h.root, h, speed: 1.0, waitTime: 4.2, gait: 'custom', ownsTransform: true,
      step() {},
      update(dt, s) {
        if (s.phase === 'jumpscare') {
          jsT = s.scareT !== undefined ? s.scareT : jsT + dt;
          const placeRoot = s.scareStage === undefined; // newer engines place the root themselves
          restPose(h);
          // the head flips upside down in one crack, the jaw drops, then it shakes, fast
          const flip = ease(jsT / 0.12);
          neckSet(Math.PI * flip + Math.sin(jsT * 55) * 0.06, 1 + 1.9 * flip, -0.25 * flip);
          paint(Math.min(1, 0.4 + jsT * 3));
          addPose(h, { torso: [0.2, 0, 0], ls: [-1.2, 0, -0.6], rs: [-1.2, 0, 0.6], le: [-0.9, 0, 0], re: [-0.9, 0, 0] });
          if (placeRoot) {
            h.root.translateZ(-0.12);
            h.root.updateMatrixWorld(true);
            h.head.getWorldPosition(_a); h.skull.getWorldPosition(_b);
            h.root.position.y += (_a.y + 0.12) - _b.y;
            centerLateral(h.root, h.skull);
          }
          return;
        }
        mv.sync();
        const t = s.t;
        // ----- root -----
        if (s.phase === 'rejected') {
          rejT += dt;
          if (mv.standZ === null) mv.measure(attackPose, 8, h.skull);
          // stop-motion scuttle: bursts of speed, dead stops
          burstT -= dt;
          if (burstT < 0) { burst = burst ? 0 : 1; burstT = burst ? rng.range(0.22, 0.4) : rng.range(0.1, 0.22); if (burst && rejT > 0.9) audio.nightRatchet(h.head.getWorldPosition(_a), 2, 0.04); }
          mv.rush(dt, mv.winX(winSide), mv.rejectTarget(s), 5.2, 30, 9, rejT < 0.9 || (!burst && mv.standZ - mv.z > 0.25));
        } else {
          // on the way: once in a while she freezes mid-stride for a beat, then carries on as if nothing happened
          stutterT -= dt;
          if (stutterT < 0 && s.phase === 'approach') { stutterT = rng.range(2.6, 4.5); stutter = rng.range(0.22, 0.4); }
          stutter = Math.max(0, stutter - dt);
          mv.follow(dt, s.z, 1.0 * 1.6, stutter > 0);
        }
        mv.apply();
        if (mv.stepped) audio.step(h.root.position, 0.35);
        const near = s.phase === 'rejected' ? mv.near(0.4) : 0;
        // ----- body -----
        restPose(h);
        const walkAmt = clamp(mv.v / 1.0, 0, 1.6) * (1 - near);
        if (walkAmt > 0.02) ctx.walkCycle(h, mv.wp, Math.min(1.3, walkAmt), { armSwing: s.phase === 'rejected' ? 0.05 : 0.3 });
        else ctx.idlePose(h, t, s.phase === 'wait' ? 0 : 1); // she doesn't breathe at the door

        // the tell: little twitches on the approach
        twitchT -= dt;
        if (s.phase === 'approach' && twitchT < 0 && s.dist < 13) {
          twitchT = rng.range(1.4, 2.8); twitch = 0.2;
          if (s.dist < 7) audio.crack(h.head.getWorldPosition(_a));
        }
        twitch *= Math.pow(0.0005, dt);
        let tilt = (twitch > 0.01 ? Math.sin(t * 60) * twitch : 0), stretch = 1, k = 0, fwd = 0, look = 0;
        if (s.phase === 'wait') {
          // a polite smile; the head settles slowly to an angle a little past comfortable. One soft click.
          tilt = ease(s.phaseT / 3) * 0.42 + pulse(s.phaseT, 2.6, 2.75) * 0.12;
          if (s.phaseT > 2.6 && s.phaseT - dt <= 2.6) audio.crack(h.head.getWorldPosition(_a));
          look = s.phaseT > 1.5 ? 1 : 0;
        }
        if (s.phase === 'enter') { tilt = 0.42 + ease(s.phaseT / 0.3) * 1.2; k = 0.4; }
        if (s.phase === 'rejected') {
          // the snap: a ratchet of cracks, then the violent turn, then slowly all the way over
          if (rejT > 0.15 && !cracked) { cracked = true; crackT = 0; audio.nightRatchet(h.head.getWorldPosition(_a), 8, 0.05); audio.later(() => audio.nightShriek(h.root.position, 1.2), 700); }
          if (cracked) {
            crackT += dt;
            const snap = ease(crackT / 0.12) * 1.65;                // violent snap to ~95°
            roll = Math.min(Math.PI - 1.65, roll + dt * (crackT > 0.55 ? 2.2 : 0));
            tilt = snap + roll + Math.sin(t * 31) * 0.025;
            stretch = 1 + ease((crackT - 0.4) / 1.2) * (STRETCH_AT - 1);
            k = Math.min(1, crackT * 1.2);
            if (rng() < dt * 1.5) audio.crack(h.root.position);
          } else tilt = 0.42;
          // arms dangle and twitch while she runs, body pitched forward
          const runK = clamp(mv.v / 2, 0, 1) * (1 - near);
          addPose(h, { torso: [0.35, 0, 0], ls: [0.2 + Math.sin(t * 17) * 0.25, 0, -0.1], rs: [0.2 + Math.sin(t * 13 + 1) * 0.25, 0, 0.1], le: [-0.2, 0, 0], re: [-0.2, 0, 0] }, Math.max(runK, burst ? 0 : 0.5 * (1 - near)));
          if (near > 0) {
            const kk = (t * 0.35) % 1;
            addPose(h, ATT(kk), near);
            fwd = -0.4 * near;
            if (near > 0.95) {
              tapT -= dt;
              if (tapT < 0) { tapT = rng.range(0.7, 1.4); if (rng.chance(0.5)) audio.nightSqueak(h.head.getWorldPosition(_a), 0.6); else audio.nightTaps(h.head.getWorldPosition(_a), 4); }
            }
          }
        }
        neckSet(Math.min(Math.PI, tilt), stretch, fwd);
        paint(k, look);
      },
      onPhase(p) {
        if (p === 'rejected') { rejT = 0; mv.standZ = null; mv.z0 = undefined; }
        if (p === 'slam') audio.breath(h.head.getWorldPosition(_a));
        if (p === 'wait') audio.breath(h.root.position);
        if (p === 'jumpscare') { jsT = 0; audio.nightRatchet(null, 5, 0.025); audio.nightShriek(null, 1.4); }
      },
    };
  },
});

// ---------------------------------------------------------------------------
// THE RIDER — a worn-out person. Something pale is clinging to their back:
// long fingers hooked over the shoulders, its head hidden behind the host's.
// Now and then an eye rises over the host's hair. Shut the door and it climbs
// up, steers the limp host to the glass and rakes both windows with its fingers.
// ---------------------------------------------------------------------------
monster({
  id: 'rider',
  name: 'The Rider',
  difficulty: 3,
  hint: 'Look at the shoulders. Something was riding on its back.',
  doorAttack: 'scratch',
  build(ctx) {
    const { rng, audio } = ctx;
    const o = ctx.outfit(rng, { hairStyle: rng.pick(['short', 'bob']), jacket: rng.pick([0x3a3d36, 0x3c3c3a, 0x4d4436]), skirt: false });
    const h = ctx.makeHumanoid(o);
    const skinCss = css(o.skin);
    // the host: exhausted, staring through you; mouth frames for pleading
    let lastHost = -1;
    function paintHost(m) { // 0 closed, 1 parted, 2 slack (puppet)
      if (m === lastHost) return; lastHost = m;
      h.face.draw((g, w, hh) => {
        ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK });
        px(g, rgbaOf(PAL.skinShadow, 0.7), w / 2 - 9, 19, 6, 3); px(g, rgbaOf(PAL.skinShadow, 0.7), w / 2 + 3, 19, 6, 3);
        if (m === 0) px(g, css(0x4a2a24), w / 2 - 3, 29, 6, 2);
        if (m === 1) { px(g, css(0x24100c), w / 2 - 3, 28, 6, 3); px(g, css(TOOTH), w / 2 - 2, 28, 4, 1); }
        if (m === 2) { // eyes rolled white, jaw slack, a dark trickle from the nose
          px(g, css(0xd9d4c0), w / 2 - 8, 16, 5, 3); px(g, css(0xd9d4c0), w / 2 + 3, 16, 5, 3);
          px(g, css(0x24100c), w / 2 - 3, 28, 6, 5);
          px(g, css(OX), w / 2 - 1, 24, 1, 4);
        }
      });
    }
    paintHost(0);
    const paleTex = ctx.canvasTex(32, 32, (g, w, hh) => { // grey-olive pallor: lit blocks, shadow blocks, stepped veins, ribs
      g.fillStyle = css(PALE); g.fillRect(0, 0, w, hh);
      for (let i = 0; i < 10; i++) px(g, css(rng.chance(0.5) ? PALE_LT : 0x969985), rng.int(0, w - 4), rng.int(0, hh - 3), rng.int(2, 5), rng.int(1, 3));
      for (let y = 6; y < 22; y += 4) px(g, css(0x83877a), 2, y, w - 4, 1);                      // rib shadows
      px(g, css(0x8a8d7c), 0, hh - 4, w, 4);                                                    // underside in shadow
      for (let i = 0; i < 5; i++) { let x = rng.int(0, w - 1); for (let y = 0; y < hh; y += 3) { px(g, css(0x707a74), x, y, 1, 3); x += rng.int(-1, 1); } } // veins
    });
    const paleM = ctx.mat({ map: paleTex });
    const nailM = ctx.mat({ color: 0x2c2a20 });
    const rider = new THREE.Group(); h.torso.add(rider);
    // emaciated body hunched behind the host + knobbly spine (one mesh)
    rider.add(new THREE.Mesh(baked('ri-body', () => {
      const parts = [[sphereGeo(10, 8), [0, 0.44, -0.21], [0, 0, 0], [0.14, 0.26, 0.085]]];
      for (let i = 0; i < 7; i++) parts.push([sphereGeo(6, 4), [0, 0.22 + i * 0.07, -0.288], [0, 0, 0], [0.018, 0.022, 0.018]]);
      for (const sd of [-1, 1]) parts.push([sphereGeo(6, 4), [sd * 0.11, 0.62, -0.2], [0, 0, 0], [0.05, 0.04, 0.05]]); // shoulder knobs
      return parts;
    }), paleM));
    // its head, hidden right behind the host's: same rounded skull as everyone, but wrong
    const HEAD_HIDE = new THREE.Vector3(0, 0.8, -0.27), HEAD_PEEK = new THREE.Vector3(0.0, 0.93, -0.2);
    const rHead = new THREE.Group(); rHead.position.copy(HEAD_HIDE); rider.add(rHead);
    const F = hiFace();
    let lastK = -1;
    function paintRider(k) {
      const q = Math.round(k * 6); if (q === lastK) return; lastK = q; const kk = q / 6;
      F.draw((g, w, hh) => { // stepped bands of pallor (no gradient), ink eyes with a bone glint, oxblood-ink maw
        px(g, css(PALE_LT), 0, 0, w, 14); px(g, css(PALE), 0, 14, w, 14); px(g, css(0x969985), 0, 28, w, 12);
        px(g, css(PALE_DK), 0, 0, 3, hh); px(g, css(PALE_DK), w - 3, 0, 3, hh);
        px(g, css(0x6f7364), w / 2 - 11, 11, 9, 10); px(g, css(0x6f7364), w / 2 + 2, 11, 9, 10);   // sunken sockets
        const ew = Math.round(5 + kk * 2), eh = Math.round(5 + kk * 2);
        px(g, INK, w / 2 - 3 - ew, 13, ew, eh); px(g, INK, w / 2 + 3, 13, ew, eh);
        px(g, css(0x5e5f50), w / 2 - 1, 21, 1, 4); px(g, css(0x5e5f50), w / 2 + 1, 21, 1, 4);    // nose slits
        const mh = Math.round(2 + kk * 12), mw = Math.round(6 + kk * 8), mx = Math.round(w / 2 - mw / 2);
        px(g, css(0x1e0d0a), mx, 27, mw, mh);
        if (mh > 4) px(g, css(OX_DK), mx + 1, 29, mw - 2, mh - 4);                                   // the dark of the throat
        if (kk > 0.3) for (let x = mx; x < mx + mw; x += 2) { px(g, css(TOOTH), x, 27, 1, 2); px(g, css(TOOTH), x, 27 + mh - 2, 1, 2); }
      });
    }
    paintRider(0);
    const rSkull = new THREE.Group(); rSkull.scale.set(0.95, 1.05, 0.95); rHead.add(rSkull);
    rSkull.add(new THREE.Mesh(headPart('ri-skull', (c) => !isFaceDir(c)), paleM));
    rSkull.add(new THREE.Mesh(headPart('ri-face', isFaceDir, { push: 0.0015, planar: true }), ctx.mat({ map: F.tex })));
    // pin-point eyes that catch the light (unlit), set into the painted ink eyes
    const glint = ctx.flat({ color: 0xd8d2b0 });
    rSkull.add(new THREE.Mesh(baked('ri-glint', () => [[BOX, [-0.03, 0.024, 0.098], [0, 0, 0], [0.008, 0.008, 0.004]], [BOX, [0.03, 0.024, 0.098], [0, 0, 0], [0.008, 0.008, 0.004]]]), glint));
    // thin, wet black hair: a shell over the crown + strands hanging down the back and sides (one mesh)
    const hairM = ctx.mat({ color: PAL.ink });
    rSkull.add(new THREE.Mesh(baked('ri-hair', () => {
      const parts = [[headPart('ri-hair-raw', (c) => (c.y > 0.45 && c.z < 0.75) || c.z < -0.1, { scale: 1.04, push: 0.004 })]];
      const r = makeLocalRng(5);
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.2 + (i / 10) * 1.6), len = 0.18 + r() * 0.16;
        parts.push([new THREE.CylinderGeometry(0.012, 0.004, len, 4, 1).translate(0, -len / 2, 0), [Math.cos(a) * 0.09, 0.02, -Math.abs(Math.sin(a)) * 0.08 - 0.02], [-0.15, 0, Math.cos(a) * 0.15]]);
      }
      return parts;
    }), hairM));
    // long jointed arms over the host's shoulders: upper arm forward, forearm hanging down the chest, long fingers
    const arms = [];
    const upperG = limbGeo(0.032, 0.024, 0.34), foreG = limbGeo(0.026, 0.018, 0.3);
    for (const side of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(side * 0.13, 0.64, -0.2); rider.add(sh);
      sh.add(new THREE.Mesh(upperG, paleM));
      const el = new THREE.Group(); el.position.y = -0.34; sh.add(el);
      const fore = new THREE.Mesh(baked('ri-fore', () => [[foreG], [sphereGeo(6, 4), [0, 0, 0], [0, 0, 0], [0.032, 0.032, 0.032]]]), paleM); el.add(fore); // + knobbly elbow
      const hand = new THREE.Group(); hand.position.y = -0.3; el.add(hand);
      // knuckles + four long jointed fingers in one mesh, their black nails in another
      const FL = [0.17, 0.23, 0.23, 0.17];
      hand.add(new THREE.Mesh(baked('ri-fingers', () => {
        const parts = [[sphereGeo(6, 4), [0, -0.01, 0], [0, 0, 0], [0.034, 0.03, 0.018]]];
        FL.forEach((len, i) => {
          const x = (i - 1.5) * 0.019, rz = (i - 1.5) * -0.08;
          parts.push([new THREE.CylinderGeometry(0.008, 0.005, len, 5, 1).translate(0, -len / 2, 0), [x, -0.02, 0], [0.12, 0, rz]]);
          parts.push([sphereGeo(5, 3), [x + Math.sin(-rz) * len * 0.5, -0.02 - len * 0.5, 0.006], [0, 0, 0], [0.0095, 0.012, 0.0095]]);
        });
        return parts;
      }), paleM));
      hand.add(new THREE.Mesh(baked('ri-nails', () => FL.map((len, i) => {
        const x = (i - 1.5) * 0.019, rz = (i - 1.5) * -0.08;
        return [sphereGeo(5, 3), [x + Math.sin(-rz) * len, -0.02 - len * 0.99, 0.012 + len * 0.12], [0, 0, 0], [0.008, 0.016, 0.006]];
      })), nailM));
      const fingers = [];
      arms.push({ side, sh, el, hand, fingers, fore });
    }
    // legs wrapped around the host's waist
    rider.add(new THREE.Mesh(baked('ri-legs', () => {
      const parts = [];
      for (const sd of [-1, 1]) {
        parts.push([new THREE.CylinderGeometry(0.04, 0.028, 0.3, 6, 1).translate(0, -0.15, 0), [sd * 0.17, 0.06, -0.2], [-Math.PI / 2, sd * -0.55, 0]]);
        parts.push([sphereGeo(6, 4), [sd * 0.1, 0.05, 0.08], [0, 0, 0], [0.03, 0.022, 0.05]]); // bony foot on the belly
      }
      return parts;
    }), paleM));

    let rise = 0, peek = 0, peekT = rng.range(3, 5), peekSide = 1, whisperT = 2, rejT = -1, jsT = 0, rakeT = 0;
    const mv = makeMover(h.root);
    // arm pose: [shoulder x, shoulder z, elbow x, finger curl]
    const CLING = [-Math.PI / 2 + 0.08, 0, Math.PI / 2 - 0.15, 0.1];
    function armSet(a, sx, sz, ex, curl, spread = 0) {
      const L = 0.22 + 0.78 * clamp(spread, 0, 1); // the forearm is folded away while it clings; it unfolds to reach
      a.fore.scale.y = L; a.hand.position.y = -0.3 * L;
      a.sh.rotation.set(sx, 0, sz * a.side);
      a.el.rotation.x = ex;
      a.hand.rotation.x = curl; a.hand.scale.x = 1 + spread * 0.6; // curl the fingers in, splay them out
    }
    // door attack: host slumped against the door, the rider up on its shoulders, long arms out to both
    // windows raking down the glass, its head craned over into one window
    const headSide = rng.chance(0.5) ? -1 : 1;
    const REACH = (a, t) => [-Math.PI / 2 - 0.45 + Math.sin(t * 9 + a.side) * 0.15, -0.2, 0.4, 0.5];
    const RAKE = (a, k) => { const rk = Math.sin((k + (a.side > 0 ? 0.5 : 0)) * 6.283); return [-2.45 + rk * 0.18, 0.75, 1.6 - rk * 0.25, 0.1 + rk * 0.2]; };
    /** arms: blend of three poses: clinging -> reaching out -> raking the glass */
    function armsBlend(t, k, reach, near) {
      for (const a of arms) {
        const R = REACH(a, t), K = RAKE(a, k), v = [0, 1, 2, 3].map((i) => lerp(lerp(CLING[i], R[i], reach), K[i], near));
        armSet(a, v[0], v[1], v[2], v[3], Math.max(reach, near));
      }
    }
    function attack(k, w) {
      addPose(h, { torso: [0.3, 0, 0], head: [0.75, 0, -0.35 * headSide], ls: [0.1, 0, 0.1], rs: [0.1, 0, -0.1], le: [-0.1, 0, 0], re: [-0.1, 0, 0], lk: [0.12, 0, 0], rk: [0.05, 0, 0], hipsY: -0.02 }, w);
    }
    function riderHead(rise_, side, w) { // rise 0 hidden .. 1 peeking .. 2 craned over, side for the craning
      if (rise_ <= 1) { rHead.position.lerpVectors(HEAD_HIDE, HEAD_PEEK, rise_); rHead.rotation.set(0, 0, 0); }
      else {
        const c = ease(rise_ - 1);
        // it slides round the host's head and hangs its face beside it, sideways, at window height
        rHead.position.set(side * 0.25 * c, lerp(HEAD_PEEK.y, 0.74, c), lerp(HEAD_PEEK.z, 0.32, c));
        rHead.rotation.set(-0.4 * c, 0, -side * 0.85 * c); // looking up out of the slump, straight at you
      }
      rHead.rotation.z += Math.sin(rejT * 2.1) * 0.06 * w;
    }
    function attackPose(k) { restPose(h); attack(k, 1); armsBlend(0, k, 1, 1); riderHead(2, headSide, 1); }
    return {
      object: h.root, h, face: rHead, glass: { onlyLimbs: true, limbs: arms.map((a) => ({ shoulder: a.sh, elbow: a.el, hand: a.hand, skin: a.hand.children[0], claws: [a.hand.children[1]] })), extraRoots: [rHead, ...arms.map((a) => a.sh)] }, speed: 0.9, waitTime: 3.0, gait: 'custom', ownsTransform: true,
      step() {},
      update(dt, s) {
        if (s.phase === 'jumpscare') {
          jsT = s.scareT !== undefined ? s.scareT : jsT + dt;
          const placeRoot = s.scareStage === undefined; // newer engines place the root themselves
          restPose(h);
          paintHost(2); paintRider(1);
          addPose(h, { head: [0.8, 0, 0.3], ls: [0.2, 0, -0.3], rs: [0.2, 0, 0.3] });
          // it lunges down over the host's head into your face, arms wide, fingers reaching round you
          const l = ease(jsT / 0.15);
          rHead.position.set(0, lerp(0.95, 0.88, l), lerp(-0.1, 0.16, l));
          rHead.rotation.set(0.25 + Math.sin(jsT * 47) * 0.04, Math.sin(jsT * 29) * 0.05, Math.sin(jsT * 41) * 0.06);
          for (const a of arms) armSet(a, -Math.PI / 2 - 0.25 + Math.sin(jsT * 20 + a.side) * 0.08, -0.9, 0.35, 0.25, 1);
          // put the RIDER's face at eye level, ahead of the host's
          if (placeRoot) {
            h.root.updateMatrixWorld(true);
            h.head.getWorldPosition(_a); rHead.getWorldPosition(_b);
            h.root.position.y += (_a.y + 0.12) - _b.y;
            centerOnCamera(h.root, rHead, 0.05);
          }
          return;
        }
        mv.sync();
        const t = s.t;
        if (s.phase === 'rejected') {
          rejT += dt;
          if (mv.standZ === null) mv.measure(attackPose, 12, rHead);
          mv.rush(dt, mv.winX(headSide), mv.rejectTarget(s), 2.8, 4, 6, rejT < 0.7);
        } else mv.follow(dt, s.z, 0.9 * 1.4);
        mv.apply();
        if (mv.stepped) { if (s.phase === 'rejected') audio.wetStep(h.root.position); else audio.step(h.root.position, 0.6); }
        const near = s.phase === 'rejected' ? mv.near(0.4) : 0;

        restPose(h);
        const walkAmt = clamp(mv.v / 0.9, 0, 1.6) * (1 - near);
        // the host shuffles: stiff, short steps, arms barely moving, stooped under the weight
        if (walkAmt > 0.02) ctx.walkCycle(h, mv.wp, Math.min(1.3, walkAmt), { stiff: true, armSwing: 0.08, bob: 0.015 });
        else ctx.idlePose(h, t, 0.6);
        addPose(h, { torso: [0.12, 0, 0], head: [0.06, 0, 0] });

        let target = 0, mouth = 0;
        if (s.phase === 'approach' || s.phase === 'wait') {
          // now and then an eye rises over the host's hair... and sinks back
          peekT -= dt;
          if (peekT < 0 && s.dist < 9) { peekT = rng.range(3.5, 6); peek = 1.4; peekSide = rng.chance(0.5) ? -1 : 1; }
          peek = Math.max(0, peek - dt);
          target = pulse(1.4 - peek, 0, 1.4) * 0.55;
        }
        if (s.phase === 'wait') {
          // the host mouths something (help?), fingers tighten on its shoulders
          mouth = Math.sin(s.phaseT * 6) > 0.2 && s.phaseT > 0.8 && s.phaseT < 2.4 ? 1 : 0;
          addPose(h, { head: [0, -0.08 * pulse(s.phaseT, 1.2, 2.2) * peekSide, 0] });
        }
        if (s.phase === 'enter') target = 1;
        paintHost(s.phase === 'rejected' ? 2 : mouth);
        if (s.phase === 'rejected') {
          // it climbs up; the host's head flops forward like a puppet's and its legs are walked for it
          const up = ease((rejT - 0.2) / 0.6);
          rise += (1 + up * mv.room() - rise) * Math.min(1, dt * 7);
          addPose(h, { head: [0.6 * up, 0, -0.3 * headSide * up], torso: [0.1 * up, 0, 0] });
          addPose(h, { ls: [0.25, 0, 0], rs: [0.25, 0, 0] }, up * (1 - near)); // arms hang
          riderHead(rise, headSide, up);
          armsBlend(t, (rejT * 0.8) % 1, ease(clamp(rejT - 0.5, 0, 1)) * mv.room(), near);
          if (near > 0) attack((rejT * 0.8) % 1, near);
          paintRider(Math.min(1, rise - 0.5));
          if (near > 0.95) {
            rakeT -= dt;
            if (rakeT < 0) { rakeT = 0.62; audio.nightTaps(rHead.getWorldPosition(_a), 6); if (rng.chance(0.4)) audio.nightChitter(_a, 0.7); }
          }
        } else {
          rise += (target - rise) * Math.min(1, dt * 4);
          riderHead(Math.min(1, rise), peekSide, 0);
          if (rise > 0.05) rHead.position.x = peekSide * 0.05 * rise; // the eye comes over one side of the head
          paintRider(s.phase === 'enter' ? 0.6 : 0);
          for (const a of arms) {
            const grip = s.phase === 'wait' ? 0.25 + Math.sin(s.phaseT * 3 + a.side) * 0.05 : 0;
            armSet(a, CLING[0] + Math.sin(t * 1.1 + a.side) * 0.02, 0, CLING[2], CLING[3] + grip + Math.sin(t * 2.3 + a.side * 2) * 0.06);
          }
        }
        whisperT -= dt;
        if (whisperT < 0 && s.dist < 6 && s.phase !== 'rejected') { whisperT = 2.6; audio.whisper(rHead.getWorldPosition(_a), 1.2); }
      },
      onPhase(p) {
        if (p === 'rejected') { rejT = 0; mv.standZ = null; mv.z0 = undefined; audio.later(() => audio.nightChitter(rHead.getWorldPosition(_a), 1.2), 250); audio.later(() => audio.nightShriek(h.root.position, 0.9), 900); }
        if (p === 'jumpscare') { jsT = 0; audio.nightChitter(null, 0.6); audio.nightShriek(null, 1.2); }
      },
    };
  },
});
