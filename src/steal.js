// Taking things from the people in the cabin (and from bodies on its floor): hats, glasses, bags, whatever they wear or hold.
//
// NOTES
//  How a thing comes off: hats / glasses (style/hair.js) and bags, scarf... (style/wear.js) are triangles inside one mesh, marked
//    in mesh.userData.items. Nothing extra is drawn until one is taken: then that person's mesh is rebuilt without it (a hat
//    leaves hair behind, built on the spot) and a loose copy of the triangles is made. Things in a hand are meshes already.
//  VR   squeeze the grip on the thing and pull: it resists, gives, and stays in the hand while the grip is held. Let go = throw /
//       drop; let go of a hat at your own head = you wear it. Hold it out to its owner and they take it. A thing on the floor comes
//       to the hand when you point at it and squeeze. Order for a squeeze: events, supply box / belt, this, bodies.
//  PC   X: take what is in the middle of the view / give it back to whoever is there / throw it (looking up with a hat: wear it).
//       A click on the thing takes it too, except with the revolver in hand (a click fires).
//  Phone  the TAKE / GIVE BACK / DROP button (mobile.js), or a tap on the thing.
//  What it is for: laughs; at most STEAL.finds useful things a run (a round, some battery, a TRUE note about a coming floor:
//    entry.noted keeps crew.js from changing that floor); half of the impostors hide something under one of their things (WRONG).
//    How they REACT proves nothing: stoic people (touch.js) take it calmly, impostors now and then copy a person, late.
//    The finds are drawn the same for everybody. Not giving it back costs STEAL.cost at their floor (steal.home), never said.
//  Hooks: main.js (before / after / show / grip / select / key / reset / board / faceYaw), crew.js (home, comeBack), touch.js (busy).
import { GROW } from './room.js';
import * as THREE from 'three';
import { makeRng, mat, canvasTex } from './psx.js';
import { propMesh } from './style/wear.js';
import { audio } from './audio.js';
import { how, tr } from './platform.js';
import { sfx } from './sfx_steal.js';
import { sfx as voice } from './sfx_touch.js';
import { sfx as gearSfx } from './sfx_gear.js';

export const STEAL = {
  far: 1.5,          // m: how far away you can take something without a VR hand
  cost: 60,          // points less for somebody who gets home without it
  finds: 2,          // useful things a run, at most
  wrong: 0.55,       // chance that an impostor hides something under one of its things
  patience: 6.5,     // s they keep reaching for it
  toss: 3.1, max: 5.5, // m/s: a throw with the button / the fastest VR throw
  battery: 0.4,      // what a battery puts into the flashlight
};
/** r: how close a hand must be; pull: m of stretch before it gives; up: the axis that stands up when it lies on the floor (none: the
 *  shortest); land: sound; find: chance of something inside; wrong: what an impostor may hide there; at: where the owner's hand goes. */
const KIND = {
  hat: { r: 0.15, pull: 0.07, up: 1, land: 'cloth', limp: (x, y, z) => [x, y < 0.17 ? 0.17 + (y - 0.17) * 0.25 : y, z], find: 0.18, wrong: 'scalp', at: ['head', 0.08, 0.255, 0.03], en: 'MY HAT!', es: '¡MI GORRA!' },
  glasses: { r: 0.08, pull: 0.04, up: 1, land: 'small', wrong: 'eyes', front: true, at: ['head', 0.05, 0.14, 0.17], en: 'MY GLASSES!', es: '¡MIS LENTES!' },
  scarf: { r: 0.12, pull: 0.11, land: 'cloth', find: 0.12, wrong: 'mouth', limp: (x, y, z) => [x, y, z * (y < 0.56 ? 1 : 0.4) - (y < 0.56 ? 0.08 : 0)], at: ['torso', 0.04, 0.62, 0.15], en: 'MY SCARF!', es: '¡MI BUFANDA!' },
  headphones: { r: 0.12, pull: 0.07, up: 1, land: 'plastic', wrong: 'whisper', limp: (x, y, z) => (z > 0.02 ? [x * 1.13, y + 0.012, z - 0.105] : [x, y, z]), at: ['torso', 0.07, 0.62, 0.14], en: 'MY HEADPHONES!', es: '¡MIS AUDÍFONOS!' },
  messenger: { r: 0.17, pull: 0.13, land: 'bag', find: 0.55, wrong: 'warm', pts: [[0.205, 0.02, 0.05], [0.0, 0.33, 0.125]], limp: (x, y, z, a) => (y > 0.105 || a ? [0.205 + (x - 0.205) * 0.06, 0.09 + (y - 0.05) * 0.2, 0.03 + z * 0.75] : [x, y, z]), at: ['torso', 0.2, 0.12, 0.12], en: 'MY BAG!', es: '¡MI BOLSA!' },
  backpack: { r: 0.21, pull: 0.13, up: 2, land: 'bag', find: 0.55, wrong: 'warm', back: true, limp: (x, y, z) => [x, y, z > -0.115 ? -0.115 + (z + 0.115) * 0.16 : z], at: ['torso', 0.1, 0.56, 0.12], en: 'MY BACKPACK!', es: '¡MI MOCHILA!' },
  briefcase: { r: 0.17, pull: 0.12, land: 'plastic', find: 0.55, wrong: 'warm', held: true, en: 'MY PAPERS!', es: '¡MIS PAPELES!' },
  toolbelt: { r: 0.12, pull: 0.12, up: 1, land: 'bag', find: 0.3, wrong: 'warm', pts: [[-0.19, 0, 0.03], [0.19, 0, 0.03]], at: ['torso', 0.18, 0.05, 0.14], en: 'MY TOOLS!', es: '¡MIS HERRAMIENTAS!' },
  lanyard: { r: 0.1, pull: 0.06, land: 'small', front: true, limp: (x, y, z) => [x, y, z * 0.25], at: ['torso', 0.03, 0.42, 0.16], en: 'MY PASS!', es: '¡MI PASE!' },
  badge: { r: 0.07, pull: 0.04, land: 'small', front: true, at: ['torso', 0.06, 0.42, 0.16], en: 'MY BADGE!', es: '¡MI GAFETE!' },
  stethoscope: { r: 0.11, pull: 0.07, land: 'small', wrong: 'whisper', limp: (x, y, z) => [x, y, z * 0.25], at: ['torso', 0.03, 0.46, 0.16], en: 'I NEED THAT!', es: '¡LO NECESITO!' },
  pens: { r: 0.05, pull: 0.03, land: 'small', front: true, at: ['torso', 0.07, 0.5, 0.15], en: 'MY PENS!', es: '¡MIS PLUMAS!' },
  cane: { r: 0.12, pull: 0.11, land: 'wood', held: true, pts: [[0, 0.07, 0.035], [0, -0.3, 0.03]], en: 'MY CANE!', es: '¡MI BASTÓN!' },
  phone: { r: 0.1, pull: 0.05, land: 'plastic', find: 0.35, wrong: 'screen', held: true, en: 'MY PHONE!', es: '¡MI CELULAR!' },
  bottle: { r: 0.11, pull: 0.09, land: 'glass', held: true, en: 'MY BOTTLE!', es: '¡MI BOTELLA!' },
};
const SAY = {
  hey: ['HEY! THAT IS MINE!', 'GIVE THAT BACK!', 'WHAT ARE YOU DOING?'], heyEs: ['¡OYE! ¡ESO ES MÍO!', '¡DEVUÉLVEMELO!', '¿QUÉ HACES?'],
  beg: ['PLEASE. GIVE IT BACK.', 'NO! PLEASE!'], begEs: ['DÁMELO. POR FAVOR.', '¡NO! ¡POR FAVOR!'],
  ok: ['THANK YOU.', 'DO NOT DO THAT AGAIN.', 'VERY FUNNY.'], okEs: ['GRACIAS.', 'NO LO VUELVAS A HACER.', 'QUÉ CHISTOSO.'],
  tell: ['THAT ONE IS A THIEF.', 'IT TOOK MY THINGS!', 'WATCH YOUR POCKETS.'], tellEs: ['AQUÍ HAY UN RATERO.', '¡SE ROBÓ MIS COSAS!', 'CUIDEN SUS COSAS.'],
  side: ['GIVE IT BACK TO THEM.', 'THAT WAS NOT NICE.'], sideEs: ['YA DEVUÉLVELE SUS COSAS.', 'QUÉ GACHO.'],
  keep: ['KEEP IT.', 'I DO NOT NEED IT.'], keepEs: ['QUÉDATELO.', 'NO LO NECESITO.'],
  worn: ['IT DOES NOT SUIT YOU.'], wornEs: ['NI TE QUEDA.'], gone: ['IT IS GONE!'], goneEs: ['¡YA SE PERDIÓ!'], bye: ['THIEF.'], byeEs: ['RATERO.'],
};
const line = (k, r) => { const l = tr(SAY[k], SAY[k + 'Es']); return l[Math.floor(r() * l.length)]; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
const ROOM = { x: 0.975 + GROW, back: 0.975 + GROW, front: -0.97, door: -1.03, outer: -1.12, half: 0.545, top: 2.08, hall: 1.16 };

/** opts: { game, camera, scene, hands, gear, flash, haptics, events, crew, touch, dispose(object), inVR(), menuOpen() } */
export function createSteal({ game, camera, scene, hands, gear, flash, haptics, events, crew, touch, dispose, inVR, menuOpen }) {
  const kits = new WeakMap();            // instance -> { list of things, meshes }
  const states = new Map();              // instance -> how they are taking it
  const loose = [];                      // everything that is off somebody: { root, state, ... }
  const grips = { left: null, right: null };  // VR: what each squeeze is busy with
  const gone = new Map();                // def + seed -> kinds they lost (somebody who comes back later comes back without them)
  let T = 0, finds = 0, drop = null, pcItem = null, tipT = 0, tips = {}, shown = true;
  const a = new V3(), b = new V3(), c = new V3(), d = new V3(), e3 = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qa = new THREE.Quaternion(), m4 = new THREE.Matrix4(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), cam = new V3(), ray0 = new THREE.Ray();
  const live = () => !game.paused && !menuOpen() && !['intro', 'gameover', 'jumpscare'].includes(game.state);

  // ================================================================ what somebody has on them
  function kit(inst, seed = null, impostor = false) {
    let K = kits.get(inst); if (K) return K; const h = inst.h; if (!h || !h.torso || !h.emptyHand) return null;
    K = { inst, h, things: [], meshes: [], rng: makeRng(((seed == null ? game.seed ^ 0x51ea : seed) ^ 0x2b7e15) >>> 0) }; for (let i = 0; i < 4; i++) K.rng();
    const add = (kind, o) => { const k = KIND[kind]; if (k) K.things.push({ kind, k, K, item: null, first: true, luck: K.rng(), pick: K.rng(), wrong: null, ...o }); };
    for (const mesh of [h.hair, h.wear]) if (mesh && mesh.userData.items) {
      const M = { mesh, base: mesh.geometry, items: mesh.userData.items, off: new Set(), extra: {} }; K.meshes.push(M);
      for (const kind of new Set(M.items.map((r) => r.kind))) if (KIND[kind]) add(kind, { M, c: middle(M, kind) });
    }
    for (const [side, arm] of [['L', h.armL], ['R', h.armR]]) for (const g of ['grip', 'gripArm', 'gripPalm']) if (arm[g]) for (const o of arm[g].children) if (o.userData.thing) {
      o.updateWorldMatrix(true, true); const box = new THREE.Box3(), im = m4.copy(o.matrixWorld).invert().clone(); o.traverse((n) => { if (n.isMesh) { n.geometry.computeBoundingBox(); box.union(n.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(im, n.matrixWorld))); } });
      add(o.userData.thing, { obj: o, side, arm, c: box.getCenter(new V3()), half: box.getSize(new V3()).multiplyScalar(0.5) });
    }
    if (impostor && K.rng() < STEAL.wrong) { const l = K.things.filter((t) => t.k.wrong); if (l.length) { const t = l[Math.floor(K.rng() * l.length)]; t.wrong = t.k.wrong; } }
    kits.set(inst, K); return K;
  }
  function middle(M, kind) { const P = M.base.attributes.position, bx = new THREE.Box3(); for (const r of M.items) if (r.kind === kind) for (let i = r.a; i < r.b; i++) bx.expandByPoint(a.fromBufferAttribute(P, i)); return bx.getCenter(new V3()); }
  const carrier = (t) => (t.M ? t.M.mesh : t.obj);
  /** Where a hand can take hold of it, in the world. */
  function points(t) { const o = carrier(t); return (t.k.pts || [t.c.toArray()]).map((p) => o.localToWorld(new V3(...p))); }

  /** The person's mesh as it should be now: without what is off, plus what shows instead. */
  function rebuild(M) {
    const old = M.mesh.geometry, ex = Object.values(M.extra); let g = M.base;
    if (M.off.size || ex.length) {
      g = new THREE.BufferGeometry(); const keep = [], n = M.base.attributes.position.count, cut = M.items.filter((r) => M.off.has(r.kind)).sort((p, r) => p.a - r.a); let at = 0;
      for (const r of cut) { if (r.a > at) keep.push([at, r.a]); at = Math.max(at, r.b); } if (at < n) keep.push([at, n]);
      for (const name of Object.keys(M.base.attributes)) {
        const A = M.base.attributes[name], s = A.itemSize; let len = 0; for (const [x, y] of keep) len += (y - x) * s; for (const x of ex) len += x.attributes[name].array.length;
        const out = new Float32Array(len); let o = 0; for (const [x, y] of keep) { out.set(A.array.subarray(x * s, y * s), o); o += (y - x) * s; } for (const x of ex) { out.set(x.attributes[name].array, o); o += x.attributes[name].array.length; }
        g.setAttribute(name, new THREE.BufferAttribute(out, s));
      }
    }
    if (old !== g) { old.dispose(); M.mesh.geometry = g; } // (the original is only freed on the graphics card: it goes up again when they get it back)
    M.mesh.visible = g.attributes.position.count > 0;
  }

  // ================================================================ taking it off
  /** The loose copy, in exactly the place where the thing was. */
  function detach(t) {
    const h = t.K.h, src = carrier(t); src.updateWorldMatrix(true, true);
    const root = new THREE.Group(); root.name = 'loose-' + t.kind; root.userData.keep = true;
    const it = { t, root, kind: t.kind, k: t.k, state: 'tug', p: new V3(), q: new THREE.Quaternion(), v: new V3(), w: new V3(), h: new V3(), e: new V3(), out: false, asleep: false, still: 0, limp: 0, age: 0, trail: [], land: 9 };
    src.matrixWorld.decompose(a, it.q, b); it.p.copy(t.c).applyMatrix4(src.matrixWorld);
    if (t.M) {
      const M = t.M, kinds = t.wrong === 'scalp' ? ['hat', 'under'] : [t.kind], R = M.items.filter((r) => kinds.includes(r.kind)); let n = 0; for (const r of R) n += r.b - r.a;
      let W = new Float32Array(n * 3), L = new Float32Array(n * 3), j = 0; const geo = new THREE.BufferGeometry(); qa.copy(it.q).invert(); // sizes and proportions of the person are baked in
      const P = M.base.attributes.position, put = (A, x, y, z) => { a.set(x, y, z).applyMatrix4(src.matrixWorld).sub(it.p).applyQuaternion(qa); A[j * 3] = a.x; A[j * 3 + 1] = a.y; A[j * 3 + 2] = a.z; };
      R.forEach((r) => { for (let i = r.a; i < r.b; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), strap = t.kind === 'messenger' && i - r.a < 14 * 24; put(W, x, y, z); put(L, ...(t.k.limp ? t.k.limp(x, y, z, strap) : [x, y, z])); j++; } });
      geo.setAttribute('position', new THREE.BufferAttribute(W.slice(), 3));
      for (const name of Object.keys(M.base.attributes)) if (name !== 'position') { const A = M.base.attributes[name], s = A.itemSize, out = new Float32Array(n * s); let o = 0; for (const r of R) { out.set(A.array.subarray(r.a * s, r.b * s), o); o += (r.b - r.a) * s; } geo.setAttribute(name, new THREE.BufferAttribute(out, s)); }
      if (t.kind === 'hat') { // seen from inside too now
        const m = n * 2, W2 = new Float32Array(m * 3), L2 = new Float32Array(m * 3); W2.set(W); L2.set(L);
        for (const name of Object.keys(geo.attributes)) { const A = geo.attributes[name], s = A.itemSize, out = new Float32Array(m * s); out.set(A.array); const dim = name === 'color' ? 0.6 : 1; for (let i = 0; i < n; i++) { const from = i - (i % 3) + [0, 2, 1][i % 3]; for (let x = 0; x < s; x++) out[(n + i) * s + x] = A.array[from * s + x] * dim; } geo.setAttribute(name, new THREE.BufferAttribute(out, s)); }
        W2.set(geo.attributes.position.array.subarray(n * 3), n * 3); for (let i = 0; i < n; i++) { const from = i - (i % 3) + [0, 2, 1][i % 3]; for (let x = 0; x < 3; x++) L2[(n + i) * 3 + x] = L[from * 3 + x]; } W = W2; L = L2;
      }
      it.mesh = new THREE.Mesh(geo, M.mesh.material.clone()); it.mesh.frustumCulled = false; root.add(it.mesh); if (t.k.limp || t.kind === 'hat') { it.W = W; it.L = L; }
      const bx = new THREE.Box3().setFromArray(L); bx.getSize(it.h).multiplyScalar(0.5); it.mid = bx.getCenter(new V3()); // (limp, it is not quite where it was: the middle moves with it)
      for (const x of kinds) M.off.add(x);
      if (t.kind === 'hat' && M.mesh.userData.bare) M.extra.hat = M.mesh.userData.bare(t.wrong === 'scalp');
      rebuild(M);
    } else {
      const o = t.obj; t.local = { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), hold: o.userData.hold }; src.updateWorldMatrix(true, false);
      t.back = new THREE.Matrix4().copy(t.arm.elbow.matrixWorld).invert().multiply(m4.compose(it.p, it.q, e3.set(1, 1, 1))); // where it belongs, seen from the elbow
      root.add(o); o.position.copy(t.c).multiply(b).negate(); o.quaternion.identity(); o.scale.copy(b); it.h.copy(t.half).multiply(b); it.mid = new V3();
      h.emptyHand(t.side);
    }
    h.lost[t.kind] = true; t.item = it; root.position.copy(it.p); root.quaternion.copy(it.q); scene.add(root); loose.push(it);
    if (t.kind === 'glasses') h.face.traits.half = true;     // squinting
    if (t.kind === 'phone' && !h.face.locked) h.face.human(); // (its light goes off the face)
    return it;
  }
  /** Back where it was, as if nothing had happened. */
  function restore(it) {
    const t = it.t, h = t.K.h; t.item = null; h.lost[t.kind] = false; conceal(it);
    if (t.M) { t.M.off.delete(t.kind); if (t.kind === 'hat') { t.M.off.delete('under'); if (t.M.extra.hat) { t.M.extra.hat.dispose(); delete t.M.extra.hat; } } rebuild(t.M); t.M.mesh.visible = true; }
    else { const o = t.obj, l = t.local; o.position.copy(l.p); o.quaternion.copy(l.q); o.scale.copy(l.s); h.holdInHand(l.hold.side, o, l.hold.opts); }
    if (t.kind === 'glasses') h.face.traits.half = false; if (!h.face.locked) h.face.human();
    forget(it);
  }
  /** The loose thing is no more. */
  function forget(it) {
    const i = loose.indexOf(it); if (i >= 0) loose.splice(i, 1);
    for (const s of ['left', 'right']) if (grips[s] && grips[s].it === it) { if (grips[s].torch) gear.setWorn('torch', false, { silent: true }); grips[s] = { it: null }; }
    if (pcItem === it) pcItem = null; if (drop && drop.it === it) drop.it = null; dispose(it.root);
  }
  /** World transform of its place on the owner, right now. */
  function home(t, p, r) {
    if (t.M) { const o = t.M.mesh; o.updateWorldMatrix(true, false); o.matrixWorld.decompose(a, r, b); p.copy(t.c).applyMatrix4(o.matrixWorld); } else { t.arm.elbow.updateWorldMatrix(true, false); m4.multiplyMatrices(t.arm.elbow.matrixWorld, t.back).decompose(p, r, b); }
  }

  // ---------------------------------------------------------------- what an impostor hides
  const boxes = (l) => propMesh(l.map(([hex, w, h, dd, x, y, z, rz = 0]) => [[w, h, dd], hex, x, y, z, 0, 0, rz]));
  function reveal(it) {
    const t = it.t, h = t.K.h; if (!t.wrong || it.shownWrong) return; it.shownWrong = true; const at = it.p.clone();
    if (t.wrong === 'scalp') { sfx.peel(at); return; }
    if (t.wrong === 'eyes') { // the eyes stay on the glasses
      const L = []; for (const s of [-1, 1]) { const x = s * 0.0415; L.push([0xc9c2a6, 0.036, 0.019, 0.002, x, 0, 0.004], [0x39281c, 0.014, 0.017, 0.002, x + 0.002, 0, 0.0055], [0x0c0a08, 0.007, 0.009, 0.002, x + 0.002, 0.001, 0.0068], [0xece6cc, 0.003, 0.003, 0.002, x + 0.005, 0.004, 0.0078], [0x5e2a20, 0.037, 0.003, 0.002, x, 0.0095, 0.005], [0x7a4a38, 0.033, 0.002, 0.002, x, -0.0095, 0.005]); }
      it.eyes = boxes(L); it.eyes.position.set(0, 0.002, it.h.z - 0.012); it.root.add(it.eyes);
      const f = h.face; t.blank = f.overlay; f.overlay = (g, w, hh, s) => { if (t.blank) t.blank(g, w, hh, s); const S = f.traits.skinCss, y = Math.round(f.traits.eyeY || 17); g.fillStyle = S; g.fillRect(5, y - 5, 9, 9); g.fillRect(18, y - 5, 9, 9); g.fillStyle = 'rgba(60,30,18,0.22)'; g.fillRect(6, y - 3, 7, 4); g.fillRect(19, y - 3, 7, 4); g.fillStyle = 'rgba(40,16,10,0.55)'; g.fillRect(7, y, 5, 1); g.fillRect(20, y, 5, 1); }; // skin, and a crease where a lid would be
      if (!f.locked) f.human(); sfx.peel(at); return;
    }
    if (t.wrong === 'mouth' && !t.mouth) { // under the scarf, in the throat
      const g = new THREE.Group(), up = boxes([[0x6d2a22, 0.062, 0.008, 0.012, 0, 0.004, 0], [0x120605, 0.052, 0.012, 0.004, 0, -0.004, -0.004], ...[-2, -1, 0, 1, 2].map((i) => [0xc4bc98, 0.008, 0.01, 0.005, i * 0.0102, -0.003, 0.002])]);
      const low = boxes([[0x7a3026, 0.056, 0.009, 0.013, 0, -0.004, 0.001], ...[-1.5, -0.5, 0.5, 1.5].map((i) => [0xb8b08c, 0.008, 0.009, 0.005, i * 0.0108, 0.003, 0.002])]), in_ = boxes([[0x0a0403, 0.052, 0.024, 0.004, 0, -0.008, -0.006]]);
      g.add(up, in_, low); g.position.set(0, 0.062, h.sex === 'f' ? 0.058 : 0.066); g.rotation.x = 0.04; g.scale.set(1.25, 1.5, 1.2); h.neck.add(g); t.mouth = { g, low, t: 0 }; sfx.peel(at); return;
    }
    if (t.wrong === 'screen' && !t.eyeTex) { // it was looking at him
      const x = canvasTex(13, 23, (g) => { const p = (col, ...r) => { g.fillStyle = col; g.fillRect(...r); }; p('#1a0d0a', 0, 0, 13, 23); p('#5e2a20', 1, 7, 11, 9); p('#c9c2a6', 1, 9, 11, 5); p('#c9c2a6', 3, 8, 7, 7); p('#6d1a14', 1, 12, 3, 1); p('#6d1a14', 9, 10, 3, 1); p('#7a5a20', 4, 8, 5, 7); p('#0a0604', 5, 8, 3, 7); p('#f2ecd0', 5, 9, 1, 1); });
      const s = t.obj.userData.screen; t.eyeTex = x; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.115), new THREE.MeshBasicMaterial({ map: x })); m.position.set(0, 0, 0.0016); s.add(m); t.eye = m;
    }
  }
  function conceal(it) {
    const t = it.t, h = t.K.h; if (!it.shownWrong) return;
    if (t.wrong === 'eyes') h.face.overlay = t.blank; if (t.mouth) { dispose(t.mouth.g); t.mouth = null; } if (t.eye) { dispose(t.eye); t.eye = t.eyeTex = null; }
  }
  /** Things that go on by themselves: a heart in the bag, whispers, the mouth. */
  function creep(it, dt) {
    const t = it.t; if (!it.shownWrong) return; it.creepT = (it.creepT ?? 0.7) - dt; const near = it.p.distanceTo(cam) < 1.6;
    if (t.wrong === 'warm') { it.beat = (it.beat || 0) + dt; const u = it.beat % 1.05, k = Math.exp(-u * 9) + 0.6 * Math.exp(-Math.max(0, u - 0.21) * 9) * (u > 0.21); it.root.scale.setScalar(1 + 0.045 * k); if (it.beat - dt < 0 || Math.floor(it.beat / 1.05) !== Math.floor((it.beat - dt) / 1.05)) { if (near) sfx.heart(it.p, it.state === 'hand' ? 1 : 0.6); if (it.side) haptics.play('heartbeat', it.side, 0.7); } }
    if (t.wrong === 'whisper' && it.creepT <= 0 && near) { it.creepT = 3.4; audio.whisper(it.p, 1.6); }
    if (t.eye) t.eye.visible = (T % 3.7) > 0.13;
  }

  // ---------------------------------------------------------------- something useful in it
  const LOOT = { round: [[0xa08040, 0.012, 0.03, 0.012, 0, -0.006, 0], [0x6a5a48, 0.0095, 0.012, 0.0095, 0, 0.015, 0]], battery: [[0x3c4a34, 0.026, 0.05, 0.026, 0, -0.004, 0], [0xa08040, 0.0265, 0.012, 0.0265, 0, 0.015, 0], [0x9a9a8c, 0.01, 0.007, 0.01, 0, 0.0245, 0]], note: [[0xcdc6a8, 0.1, 0.07, 0.002, 0, 0, 0], ...[0, 1, 2, 3].map((i) => [0x5a5444, [0.07, 0.078, 0.06, 0.04][i], 0.003, 0.001, -0.004, 0.02 - i * 0.013, 0.0013])] };
  /** A true word about a stop that is still to come (never about an impostor: nobody could have known). */
  function hint(r) {
    const l = game.schedule.filter((e) => e.floor < game.floor && e.floor !== game.toFloor && !e.impostor && !e.back && !e.noted && !(e.event && !['door', 'roof', 'fuse'].includes(e.event))).slice(0, 4); if (!l.length) return null;
    const bad = l.filter((e) => e.kind === 'monster'), e = bad.length && r < 0.7 ? bad[Math.floor(r / 0.7 * bad.length)] : l[Math.floor(r * l.length)], n = e.floor; e.noted = true;
    return e.kind === 'monster' ? tr(`NOTE: ${n} IS NOT HUMAN`, `NOTA: EL ${n} NO ES HUMANO`) : e.kind === 'human' ? tr(`NOTE: SOMEBODY LIVES ON ${n}`, `NOTA: HAY ALGUIEN EN EL ${n}`) : tr(`NOTE: NOBODY ON ${n}`, `NOTA: NO HAY NADIE EN ${n}`);
  }
  function search(it) {
    const t = it.t; if (!t.first) return; t.first = false; if (finds >= STEAL.finds || !(t.luck < (t.k.find || 0) * (steal.lucky || 1)) || drop) return;
    const f = game.features || {}, can = []; if (f.gun && !gear.ammo.endless && gear.available('gun') && gear.ammo.count < 6) can.push('round'); if (f.flashlight) can.push('battery'); if (t.kind === 'phone') can.length = 0; can.push('note');
    let kind = can[Math.floor(t.pick * can.length)], text = null; if (kind === 'note' && !(text = hint((t.pick * 7.31) % 1))) { can.pop(); kind = can[0]; if (!kind) return; }
    finds++; if (!text) text = kind === 'round' ? tr('A ROUND! IT IS IN THE BOX', '¡UNA BALA! ESTÁ EN LA CAJA') : tr('A BATTERY! MORE LIGHT', '¡UNA PILA! MÁS LUZ');
    const g = boxes(LOOT[kind]); g.visible = false; scene.add(g); drop = { it, g, kind, text, t: -0.45, p: new V3(), from: new V3(), told: false, done: false };
  }
  function updateDrop(dt) {
    const D = drop; if (!D) return; const was = D.t; D.t += dt; if (D.t < 0) return;
    if (was < 0) { D.g.visible = true; D.from.copy(D.it ? D.it.p : cam); D.p.copy(D.from); sfx.zip(D.from); haptics.play('pick', (D.it && D.it.side) || 'both'); D.g.scale.setScalar(0.01); }
    camera.getWorldDirection(a); a.y = 0; if (a.lengthSq() < 1e-4) a.set(0, 0, -1); a.normalize(); // comes up in front of you, turns, goes where it is of use
    const show = b.copy(cam).addScaledVector(a, 0.55).setY(cam.y - 0.05), k = 1.9, up = ease(D.t / 0.45), off = ease((D.t - k) / 0.6);
    if (off <= 0) { c.lerpVectors(D.from, show, up); D.p.lerp(c, up < 1 ? 1 : Math.min(1, dt * 8)); D.end = null; } else {
      if (!D.end) { D.end = D.p.clone(); }
      if (D.kind === 'round') { gear.root.updateWorldMatrix(true, false); gear.root.localToWorld(c.set(0.06, 0.2, -0.1)); } else if (D.kind === 'battery') flash.root.getWorldPosition(c); else c.copy(cam).addScaledVector(a, 0.3).setY(cam.y - 0.6);
      D.p.lerpVectors(D.end, c, off); D.p.y += Math.sin(off * Math.PI) * 0.09;
    }
    D.g.position.copy(D.p); D.g.rotation.set(0.15, Math.atan2(-a.x, -a.z) + (D.kind === 'note' ? 0.15 * Math.sin(D.t * 2) : D.t * 2.4), 0); D.g.scale.setScalar(Math.max(0.01, (D.kind === 'note' ? 1.5 : 2.4) * up * (1 - 0.7 * off)));
    if (!D.told && D.t > 0.3) { if (events.tip(D.text, 4, true)) D.told = true; else if (D.t > 1.5) D.t = 1.5; } // (something is going on: it waits to be read)
    if (off >= 1 && !D.done) {
      D.done = true; if (D.kind === 'round') { gear.ammo.putBack(); gearSfx.round(); } else if (D.kind === 'battery') { flash.charge = flash.charge + STEAL.battery; gearSfx.cylShut(); } else gearSfx.paper(D.p);
      dispose(D.g); drop = null;
    }
  }

  // ================================================================ the owner
  function stateOf(p) {
    let st = states.get(p.inst); if (st) return st;
    const K = kit(p.inst, p.seed, p.impostor), r = makeRng(((p.seed || game.seed) ^ 0x77f1) >>> 0); for (let i = 0; i < 4; i++) r();
    st = { p, K, r, human: !p.impostor, stoic: touch.stoic(p), temper: (p.crew && p.crew.temper) || (r() < 0.4 ? 'sharp' : r() < 0.5 ? 'panicky' : 'kind'), mode: r(), pitch: clamp(1 + (1.02 - p.inst.h.height / 1.72) * 5, 0.9, 1.75),
      t: null, it: null, plan: null, tug: new V3(), lean: new V3(), armK: 0, armV: 0, sd: 1, goal: new V3(), lookK: 0, yaw: 0, pit: 0, jolt: 0, hop: 0, saved: null, give: null, said: {}, robbed: 0, rest: 0 };
    states.set(p.inst, st); return st;
  }
  const say = (st, text, o) => { if (game.passengers.includes(st.p) && !st.p.unmasked) crew.say(st.p.inst, text, o); };
  const headAt = (h, out) => h.head.localToWorld(out.set(0, 0.12, 0));

  /** It just came off. */
  function robbed(st, it) {
    const { r } = st; st.t = 0; st.it = it; st.said = {}; st.give = null; st.near = 0; st.away = false; st.robbed++; st.hits = (st.hits || 0) + 1;
    const P = STEAL.patience + r() * 2.5;
    st.plan = st.human && !st.stoic ? { jolt: 1, feel: [0.1, 1.35], look: 0.35, reach: [1.2, P], cry: 0.3, tell: P + 0.6 }
      : st.stoic && st.human ? { jolt: 0.4, feel: st.mode < 0.5 ? [0.7, 1.5] : null, look: 0.6, reach: [1.6, 4.5], cry: st.mode < 0.35 ? 2.2 : null }
      : st.mode < 0.4 ? { jolt: 0.1 } : st.mode < 0.7 ? { jolt: 0.12, look: 1.3, keep: 2.4 } : { jolt: 0.15, feel: [1.25, 2.1], astray: true, look: 1.5, cry: 1.7, reach: st.mode > 0.86 ? [2.4, 5.5] : null };
    st.jolt = st.plan.jolt; st.tug.set(0, 0, 0); if (st.human && !st.stoic) (st.temper === 'panicky' ? voice.yelp : voice.hey)(headAt(it.t.K.h, a).clone(), st.pitch, 0.3);
    if (!crew.CREW) return; for (const p of game.passengers) if (p !== st.p && p.state === 'standing') { const o = stateOf(p); o.glance = { at: it, in: 0.25 + o.r() * 0.6 + (p.impostor ? 0.7 : 0), t: 1.4 + o.r() }; } // the others see it too
  }
  const wants = (st) => st.it && st.it.t.item === st.it && ['hand', 'free', 'head'].includes(st.it.state);
  function updateOwner(st, dt) {
    const { p, K } = st, h = K.h, it = st.it, plan = st.plan; if (st.glance) { st.glance.in -= dt; if (st.glance.in < 0) st.glance.t -= dt; if (st.glance.t <= 0) st.glance = null; }
    if (st.t != null && plan) {
      const t0 = st.t; st.t += dt; const now = (x) => x != null && t0 < x && st.t >= x, quiet = !events.active, w = game.visitor && !game.visitor.entered;
      if (now(plan.cry) && !st.give) { const r = st.r(); say(st, !st.human ? line('hey', st.r) : r < 0.55 ? tr(it.k.en, it.k.es) : line(st.temper === 'sharp' ? 'hey' : 'beg', st.r), { mood: st.human && !st.stoic ? 'scared' : 'calm' }); }
      if (now(plan.keep) && !st.give) say(st, line('keep', st.r));
      if (wants(st) && it.out && it.state === 'free' && !st.said.gone && st.human && !st.stoic && st.t > 0.8) { st.said.gone = true; say(st, line('gone', st.r), { mood: 'scared' }); }
      if (wants(st) && it.state === 'head' && !st.said.worn && st.t > 1 && !st.stoic && st.human) { st.said.worn = true; say(st, line('worn', st.r)); }
      if (st.t >= plan.tell && !st.said.tell && quiet && !w && wants(st)) { // to the others: about you
        st.said.tell = true; say(st, line('tell', st.r), { mood: 'whisper', hold: 2 }); const o = game.passengers.filter((q) => q !== p && q.state === 'standing');
        for (const q of o) if (q.crew) { q.crew.eye = 'you'; q.crew.eyeT = 2.4; q.crew.eyeIn = 0.3 + st.r() * 0.5; } const s = o.find((q) => !q.impostor && !touch.stoic(q)); if (s && st.r() < 0.6) { st.side = { q: s, t: 2.3 }; }
      }
      if (st.side && (st.side.t -= dt) < 0) { const s = st.side.q; st.side = null; if (game.passengers.includes(s) && quiet && !w && wants(st)) crew.say(s.inst, line('side', st.r)); }
      if (p.state === 'leaving' && !st.said.bye && st.human && st.robbed > 0) { st.said.bye = true; if (st.r() < 0.7) say(st, line('bye', st.r), { mood: 'scared' }); }
    }
    // it is being held out to them
    if (st.give) updateGive(st, dt);
    else if (wants(st) && it.state === 'hand' && it.side && plan) {
      headAt(h, a); a.y -= 0.35; const dd = a.distanceTo(it.p), sp = it.v.length(); if (dd > 0.64) st.away = true;
      st.near = dd < 0.55 && sp < 0.9 && (st.away ? st.t > 0.8 : st.t > 2.2) ? st.near + dt : 0; if (st.near > (st.human ? 0.18 : 0.8)) startGive(st, it);
    }
  }
  function startGive(st, it) { if (st.give || !st.K.h || it.t.K !== st.K) return false; st.it = it; st.give = { it, t: 0, stage: 'grab', p: new V3(), q: new THREE.Quaternion() }; st.give.dur = st.human ? 0.42 : 0.75; return true; }
  function updateGive(st, dt) {
    const G = st.give, it = G.it; if (it.t.item !== it || (G.stage === 'grab' && it.state !== 'hand')) { st.give = null; return; } G.t += dt;
    if (G.stage === 'grab' && G.t > G.dur) { // their hand is on it: yours lets go
      G.stage = 'put'; G.t = 0; G.p.copy(it.p); home(it.t, a, q); G.q.copy(q).invert().multiply(it.q); letGo(it); it.state = 'give'; it.v.set(0, 0, 0); sfx.back(it.p.clone()); haptics.play('pick', it.side || 'both'); it.side = null;
    } else if (G.stage === 'put') {
      const u = G.t / 0.62, k = ease(u); home(it.t, a, q); it.p.lerpVectors(G.p, a, k); const arc = Math.sin(Math.min(1, u) * Math.PI) * 0.07; it.p.y += it.k.at && it.k.at[0] === 'head' ? arc * 1.4 : arc; it.q.copy(q).multiply(q2.identity().slerp(G.q, 1 - k)); it.limp = Math.min(it.limp, 1 - ease((u - 0.25) / 0.6)); it.root.scale.setScalar(1);
      if (u >= 1) {
        const kind = it.kind; restore(it); st.give = null; st.robbed = Math.max(0, st.robbed - 1); st.it = null; st.t = null; const more = K_more(st); gone.delete(key(st.p) + kind);
        if (st.human && !st.stoic) { say(st, st.hits > 1 && st.r() < 0.6 ? tr(SAY.ok[1], SAY.okEs[1]) : line('ok', st.r)); if (st.p.crew) st.p.crew.nod = 0.9; } if (more) { st.it = more; st.t = 9; st.plan = { reach: null }; }
      }
    }
  }
  const K_more = (st) => { const t = st.K.things.find((x) => x.item && x.item.root); return t ? t.item : null; };
  const key = (p) => `${p.def ? p.def.id : '?'}:${p.seed}:`;

  // ---------------------------------------------------------------- their pose, on top of everything else
  const A = new V3(), B = new V3(), L1 = 0.3, L2 = 0.335;
  /** Two bones to a point in the torso's frame. */
  function solve(st, arm, sn, tgt, k, dt) {
    const S = arm.shoulder; if (k < 0.004) { st.el = null; return; } A.copy(tgt).sub(S.position); const dist = clamp(A.length(), 0.17, L1 + L2 - 0.012), flex = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1));
    A.normalize(); B.set(0, -L1 - L2 * Math.cos(flex), L2 * Math.sin(flex)).normalize(); q.setFromUnitVectors(B, A);
    S.getWorldPosition(e3); const side = Math.abs(e3.x) > 0.76 + GROW || e3.z > 0.76 + GROW ? 0.05 : 0.7; // (by a wall the elbow stays in)
    b.set(side * sn, -1, -0.3); b.addScaledVector(A, -b.dot(A)); if (b.lengthSq() < 1e-4) b.set(sn, 0, 0).addScaledVector(A, -sn * A.x); b.normalize(); // the elbow hangs down and outward...
    if (!st.el) { st.el = new V3(0, -1, 0).applyQuaternion(S.quaternion); if (k > 0.5) st.el.copy(b); } const el = st.el; el.addScaledVector(A, -el.dot(A)); if (el.lengthSq() < 1e-6) el.copy(b); el.normalize();
    const an = el.angleTo(b); if (an > 1e-4) { c.crossVectors(el, b).dot(A) < 0 ? c.copy(A).negate() : c.copy(A); el.applyAxisAngle(c, Math.min(an, 6 * dt)); } // ...and swings round to there: it never flips over
    a.set(0, -1, 0).applyQuaternion(q); a.addScaledVector(A, -a.dot(A)); if (a.lengthSq() > 1e-6) { a.normalize(); const tw = a.angleTo(el); q2.setFromAxisAngle(A, c.crossVectors(a, el).dot(A) < 0 ? -tw : tw); q.premultiply(q2); }
    q2.copy(S.quaternion).slerp(q, k); if (st.qs && T - st.qt < 0.1 && st.qa === arm) { const w = st.qs.angleTo(q2), m = 11 * dt + 0.02; if (w > m) q2.copy(st.qs.slerp(q2, m / w)); } else st.qs = new THREE.Quaternion(); st.qs.copy(q2); st.qt = T; st.qa = arm; /* (half a circle apart the way round flips: never faster than an arm) */ S.quaternion.copy(q2); const E = arm.elbow.rotation; E.x += (-flex - E.x) * k; E.y *= 1 - k; E.z *= 1 - k;
  }
  const full = (arm) => !!(arm.gripping || arm.gripPalm);
  function pose(st, dt) {
    const { p, K } = st, h = K.h, o = p.inst.object, it = st.it, plan = st.plan, G = st.give, ts = touch.stateOf(p.inst), off = p.caught || p.unmasked || (p.crew && p.crew.help) || (ts && (ts.cowerK > 0.3 || ts.flailK > 0.3)) || p.fear > 0.35;
    st.jolt = Math.max(0, st.jolt - dt * 2.6); const pulling = st.pull && st.pull.state === 'tug' ? st.pull : null; if (st.pull && !pulling) st.pull = null;
    // ---- what the arm is doing
    let goal = 0, rate = 7; const t = st.t; d.set(0, 0, 0); const on = !off && p.state !== 'walking'; let mode = null;
    if (on && G) { mode = 'give'; goal = G.stage === 'put' && it.k.held ? 1 - ease((G.t - 0.35) / 0.3) : 1; rate = 10; } else if (on && t != null && plan && plan.feel && t > plan.feel[0] && t < plan.feel[1]) { mode = 'feel'; goal = 1; rate = st.human ? 7 : 4; }
    else if (on && plan && plan.reach && t > plan.reach[0] && t < plan.reach[1] && wants(st) && p.z > -0.95 && !(it.out && it.state === 'free') && it.p.distanceTo(o.position) < 2.6) { mode = 'reach'; goal = st.stoic ? 0.85 : 1; rate = st.human && !st.stoic ? 6 : 3; }
    if (st.wait > 0) st.wait -= dt;
    if (mode && mode !== st.mode2) { // which arm: the free one on that side
      const free = [[h.armL, -1], [h.armR, 1]].filter(([m, s]) => !full(m) || (mode === 'feel' && it.k.held)); const side = it.k.held && it.t.side ? (it.t.side === 'L' ? -1 : 1) : Math.sign(h.torso.worldToLocal(e3.copy(it.p)).x) || 1; const f = free.find(([, s]) => s === side) || free[0];
      if (!f) mode = null; else if (st.armK < 0.05 || f[1] === st.sd) { if (st.armK < 0.05) st.goal.set(0.2 * f[1], 0.25, 0.12); st.sd = f[1]; st.mode2 = mode; } else goal = 0;
    }
    if (!mode) { goal = 0; if (st.armK < 0.02) st.mode2 = null; } const arm = st.sd > 0 ? h.armR : h.armL;
    h.torso.updateWorldMatrix(true, false);
    if (st.mode2 === 'feel' && it) {
      const at = it.k.at, pat = Math.sin(t * 15) * 0.012; if (!at) d.set(0.1 * st.sd, 0.33 + pat, 0.3); // (a hand that had something in it: he looks at it)
      else if (at[0] === 'head') { d.set(at[1] * st.sd, at[2] + pat, at[3]); if (plan.astray) d.set(0.03 * st.sd, 0.02 + pat * 0.3, 0.15); h.torso.worldToLocal(h.head.localToWorld(d)); } else d.set(at[1] * st.sd, at[2] + (plan.astray ? -0.2 : 0) + pat, at[3] + 0.02);
    } else if (st.mode2 && it) {
      h.torso.worldToLocal(d.copy(it.p)); if (st.mode2 === 'reach') { // as far as the arm goes, fingers working, never into your face
        A.copy(arm.shoulder.position); d.sub(A); const l = d.length() || 1; d.multiplyScalar(Math.min(0.56, Math.max(0.2, l - 0.06)) / l).add(A); d.y += Math.sin(T * 9) * 0.018; d.x += Math.sin(T * 5.3) * 0.014;
        h.torso.localToWorld(e3.copy(d)); const cd = Math.hypot(e3.x - cam.x, e3.z - cam.z); if (cd < 0.24 && e3.y > cam.y - 0.35) { e3.y = cam.y - 0.35; d.copy(h.torso.worldToLocal(e3)); }
      }
    } else d.copy(st.goal);
    if (st.mode2) { d.z = Math.max(d.z, 0.06); h.torso.localToWorld(e3.copy(d)); /* (nobody reaches behind their own back) */ const x = e3.x, z = e3.z; e3.x = clamp(x, -0.9 - GROW, 0.9 + GROW); e3.z = clamp(z, p.z < -0.95 ? -9 : -0.88, 0.9 + GROW); if (x !== e3.x || z !== e3.z) d.copy(h.torso.worldToLocal(e3)); } // not through a wall
    d.sub(st.goal); { const l = d.length(), m = l * (1 - Math.exp(-dt * (G ? 14 : 8))); if (l > 1e-5) st.goal.addScaledVector(d, Math.min(m, 2.6 * dt) / l); } { const w = (goal > st.armK ? rate : 5) * 1.25; for (let s = dt; s > 1e-5; s -= 1 / 120) { const e = Math.min(s, 1 / 120); st.armV += (w * w * (goal - st.armK) - 2 * w * st.armV) * e; st.armK = clamp(st.armK + st.armV * e, 0, 1); } } // (starts and stops softly)
    // ---- eyes on it (or on your face), bent toward it, thrown by the pull
    let look = null; if (on && it && (G || (wants(st) && plan && plan.look != null && t > plan.look && t < (plan.reach ? plan.reach[1] : plan.look + 3)))) look = G || t % 3.1 < 2.1 || (it.out && it.state === 'free') ? it.p : cam; else if (on && st.mode2 === 'feel' && it.k.held && st.human) look = h.torso.localToWorld(e3.copy(st.goal)); else if (on && st.glance && st.glance.in < 0) look = st.glance.at.p;
    if (look) {
      headAt(h, a); const dx = look.x - a.x, dy = look.y - a.y, dz = look.z - a.z, yaw = clamp(angDiff(o.rotation.y + h.torso.rotation.y, Math.atan2(dx, dz)), -1.05, 1.05), pit = clamp(-Math.atan2(dy, Math.max(0.25, Math.hypot(dx, dz))) - h.torso.rotation.x, -0.5, 0.5), s = 1 - Math.exp(-dt * (st.human ? 9 : 2.2));
      if (st.lookK < 0.02) { st.yaw = h.head.rotation.y; st.pit = h.head.rotation.x; } st.yaw += (yaw - st.yaw) * s; st.pit += (pit - st.pit) * s;
    }
    st.lookK += ((look && !(p.impostor && Math.abs(h.head.rotation.y) > 1.2) ? 1 : 0) - st.lookK) * (1 - Math.exp(-dt * (st.human ? 8 : 2.5)));
    const lean = b.set(0, 0, 0); if (pulling) lean.copy(st.tug); else if (it && st.mode2 === 'reach' && st.armK > 0.3) { lean.copy(it.p).sub(o.position).setY(0); const l = lean.length() || 1; lean.multiplyScalar(clamp((l - 0.55) * 0.35, 0, 0.14) / l * st.armK); }
    st.lean.lerp(lean, 1 - Math.exp(-dt * 12)); const high = it && st.mode2 === 'reach' && it.p.y > 1.45 * h.height / 1.72 + 0.35 && st.human && !st.stoic && st.temper !== 'kind'; st.hopK = (st.hopK || 0) + ((high ? 1 : 0) - (st.hopK || 0)) * Math.min(1, dt * 5);
    if (st.armK + st.lookK + st.jolt + st.lean.length() + st.hopK < 0.004) { st.el = null; return; }
    // ---- on it goes
    const js = [h.torso, h.head, arm.shoulder, arm.elbow]; st.saved = js.map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); st.hipsY = h.hips.position.y;
    const cy = Math.cos(o.rotation.y), sy = Math.sin(o.rotation.y), lx = st.lean.x * cy - st.lean.z * sy, lz = st.lean.x * sy + st.lean.z * cy, onHead = pulling && (pulling.kind === 'hat' || pulling.kind === 'glasses'), J = Math.sin(st.jolt * Math.PI) * st.jolt;
    h.torso.rotation.x += lz * (onHead ? 0.7 : 1.5) - 0.13 * J; h.torso.rotation.z -= lx * (onHead ? 0.7 : 1.5); if (onHead) { h.head.rotation.x += lz * 2.4; h.head.rotation.z -= lx * 2.4; }
    h.head.rotation.y += (st.yaw - h.head.rotation.y) * st.lookK; h.head.rotation.x += (st.pit - h.head.rotation.x) * st.lookK - 0.2 * J;
    solve(st, arm, st.sd, st.goal, st.armK, dt); if (st.hopK > 0.02) h.hips.position.y += Math.abs(Math.sin(T * 7.5)) * 0.055 * st.hopK;
  }
  function unpose(st) { if (!st.saved) return; for (const [j, x, y, z] of st.saved) j.rotation.set(x, y, z); st.K.h.hips.position.y = st.hipsY; st.saved = null; }

  // ================================================================ loose things: in a hand, in the air, on the floor
  /** Half its size along the world's axes, the way it is turned now. */
  function extent(it) { m4.makeRotationFromQuaternion(it.q); const E = m4.elements, h = it.h; it.e.set(Math.abs(E[0]) * h.x + Math.abs(E[4]) * h.y + Math.abs(E[8]) * h.z, Math.abs(E[1]) * h.x + Math.abs(E[5]) * h.y + Math.abs(E[9]) * h.z, Math.abs(E[2]) * h.x + Math.abs(E[6]) * h.y + Math.abs(E[10]) * h.z); return it.e; }
  const doorsOpen = () => game.doorT > 0.97 && game.doorTarget === 1;
  /** Never through a wall, the steel or the frame. soft: only the position (it is in a hand). Returns how hard it hit something. */
  function walls(it, soft) {
    const e = extent(it), p = it.p, v = it.v; let hit = 0; const stop = (ax, to, s) => { if (!soft) { const k = v[ax] * s; if (k > 0) { hit = Math.max(hit, k); v[ax] *= -0.32; } } p[ax] = to; };
    const door = Math.abs(p.x) < 0.49 + e.x * 0.2 && p.y < ROOM.top ? ROOM.door : ROOM.front, open = doorsOpen(), lim = ROOM.half - e.x, fits = open && p.y + e.y < ROOM.top;
    if (!it.out) {
      if (Math.abs(p.x) > ROOM.x - e.x) stop('x', Math.sign(p.x) * (ROOM.x - e.x), Math.sign(p.x)); if (p.z > ROOM.back - e.z) stop('z', ROOM.back - e.z, 1);
      if (p.z < ROOM.front + e.z) { // at the doors
        if (fits && Math.abs(p.x) <= lim + 0.03) { if (Math.abs(p.x) > lim) stop('x', Math.sign(p.x) * lim, Math.sign(p.x)); if (p.z < -1.06) it.out = true; }
        else if (!it.push && p.z < door + e.z) stop('z', door + e.z, -1);
      }
    } else {
      const wide = game.exploring && p.z < -4.6 ? 3.9 : ROOM.hall; if (Math.abs(p.x) > wide - e.x) stop('x', Math.sign(p.x) * (wide - e.x), Math.sign(p.x)); if (p.z < -17) stop('z', -17, -1);
      if (p.z > ROOM.outer - e.z) { if (fits && Math.abs(p.x) <= lim + 0.03) { if (Math.abs(p.x) > lim) stop('x', Math.sign(p.x) * lim, Math.sign(p.x)); if (p.z > -1.02) it.out = false; } else if (!it.push) stop('z', ROOM.outer - e.z, 1); }
    }
    if (p.y > 2.38 - e.y) stop('y', 2.38 - e.y, 1); if (soft && p.y < e.y) p.y = e.y; return hit;
  }
  function keepOff(it, x, z, r, y1, dt) { // a person's legs, a body: nothing lies inside them
    if (it.p.y - it.e.y > y1) return; const dx = it.p.x - x, dz = it.p.z - z, l = Math.hypot(dx, dz) || 1e-4, R = r + Math.min(it.e.x, it.e.z) * 0.7; if (l >= R) return;
    const nx = dx / l, nz = dz / l, sp = it.v.x * nx + it.v.z * nz; if (sp < -0.9) { it.v.x -= 1.4 * sp * nx; it.v.z -= 1.4 * sp * nz; sfx.land(it.p.clone(), 'cloth', 0.5); } const s = Math.min(R - l, 0.9 * dt); it.p.x += nx * s; it.p.z += nz * s; if (s > 1e-4) { it.asleep = false; it.still = 0; }
  }
  function fall(it, dt) {
    it.push = false; const near = it.p.z < ROOM.front + it.e.z + 0.03 && it.p.z > ROOM.outer - it.e.z - 0.03;
    if (near && !doorsOpen() && Math.abs(it.p.x) < 0.7) { it.push = true; it.asleep = false; const to = it.out || it.p.z < -1.04 ? -1 : 1; if (it.p.y < 1.2 || game.doorT < 0.8) { it.p.z += to * Math.min(dt * 1.5, Math.abs((to > 0 ? ROOM.front + it.e.z + 0.031 : ROOM.outer - it.e.z - 0.031) - it.p.z)); if (to < 0) it.out = true; } if (it.v.z * to < 0) it.v.z = 0; } // the doors are shutting: out of their way
    for (const p of game.passengers) keepOff(it, p.x, p.z, 0.15, 1.6, dt); const v = game.visitor; if (v && !v.entered && v.z > -7 && it.out) keepOff(it, v.inst.object.position.x, v.inst.object.position.z, 0.2, 1.7, dt); if (it.p.y < 0.5) keepOff(it, cam.x, cam.z, 0.13, 0.5, dt);
    if (it.asleep) { extent(it); walls(it, true); return; }
    const n = Math.max(1, Math.ceil(dt / (1 / 90))), s = dt / n;
    for (let i = 0; i < n; i++) {
      it.v.y -= 9.8 * s; it.v.multiplyScalar(1 - s * 0.35); it.p.addScaledVector(it.v, s); const w = it.w.length(); if (w > 1e-3) it.q.premultiply(q.setFromAxisAngle(a.copy(it.w).divideScalar(w), w * s)).normalize();
      const hit = walls(it, false); if (hit > 0.5 && it.land > 0.12) { it.land = 0; sfx.land(it.p.clone(), it.k.land, hit / 3); it.w.multiplyScalar(-0.5); } it.land += s;
      const b0 = BOXAT; if (!it.out && it.p.x - it.e.x < b0.x && Math.abs(it.p.z - b0.z) < b0.w + it.e.z && it.p.y - it.e.y < b0.y1 && it.p.y + it.e.y > b0.y0) it.p.x += Math.min(1.6 * s, b0.x - it.p.x + it.e.x); // off the supply box
      if (it.p.y <= it.e.y) {
        const dn = -it.v.y; if (dn > 0.45 && it.land > 0.08) { it.land = 0; sfx.land(it.p.clone(), it.k.land, dn / 3.5); } it.v.y = dn > 0.7 ? dn * (it.k.land === 'cloth' || it.k.land === 'bag' ? 0.12 : 0.28) : 0; it.p.y += Math.min(it.e.y - it.p.y, 2.2 * s); // (a corner coming down lifts it, never in one go)
        const f = Math.exp(-s * (it.kind === 'bottle' ? 2.4 : 7)); it.v.x *= f; it.v.z *= f; it.w.multiplyScalar(Math.exp(-s * 9)); settle(it, s);
      }
    }
    const fast = it.v.x * it.v.x + it.v.z * it.v.z; it.still = it.p.y - it.e.y < 0.004 && fast < 0.0009 && it.flat < 0.02 && !it.push ? it.still + dt : 0; if (it.still > 0.25) { it.asleep = true; it.v.set(0, 0, 0); it.w.set(0, 0, 0); it.p.y = Math.max(it.p.y, it.e.y); }
  }
  const BOXAT = { x: -0.855, z: -0.61, w: 0.19, y0: 1.0, y1: 1.4 };
  /** Lies down on its flat side, whichever way up it fell. */
  function settle(it, s) {
    const h = it.h, ax = it.k.up ?? (h.x < h.y ? (h.x < h.z ? 0 : 2) : h.y < h.z ? 1 : 2); a.set(ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, ax === 2 ? 1 : 0).applyQuaternion(it.q); b.set(0, a.y >= (it.kind === 'hat' ? -0.35 : 0) ? 1 : -1, 0);
    it.flat = a.angleTo(b); if (it.flat < 1e-3) return; q.setFromUnitVectors(a, b); q2.identity().slerp(q, Math.min(1, s * 9 * (0.6 + 0.4 / Math.max(0.4, it.flat)))); it.q.premultiply(q2).normalize();
  }
  const slotOf = (side) => hands.slots.find((s) => s.source && s.source.handedness === side && s.model) || null;
  /** Where the thing is while you have it. */
  function inHand(it, dt) {
    const was = b.copy(it.p).clone();
    if (it.side) {
      const s = slotOf(it.side); if (!s) { release(it.side); return; } s.grip.updateWorldMatrix(true, false); s.grip.getWorldQuaternion(q); s.grip.getWorldPosition(a).add(hands.push[it.side] || a.set(0, 0, 0));
      const palm = hands.palm(it.side, c); if (palm) { d.copy(palm).sub(a).applyQuaternion(q2.copy(q).invert()); const L = it.hold.p, off = e3.copy(L).sub(d), max = Math.max(0.03, Math.min(it.h.x, it.h.y, it.h.z) + 0.035 + (Math.max(it.h.x, it.h.y, it.h.z) - Math.min(it.h.x, it.h.y, it.h.z)) * 0.75); if (off.length() > max) L.addScaledVector(off, (max / off.length() - 1) * Math.min(1, dt * 12)); }
      it.q.copy(q).multiply(it.hold.q); it.p.copy(it.hold.p).applyQuaternion(q).add(a);
    } else {
      const H = it.hold, k = 1 - Math.exp(-dt * 8.5 * ease((H.t = (H.t || 0) + dt) / 0.35)), low = gear.inHand('torch') ? 0 : -0.19, z = -0.42 - Math.max(it.h.x, it.h.y, it.h.z) * 0.75; d.set(low, -0.2 - (low ? 0 : 0.02), z); const G = [...states.values()].find((s) => s.give && s.give.it === it); if (G) d.set(low * 0.5, -0.13, z - 0.17); H.p.lerp(d, k);
      q2.setFromEuler(eul.set(...(FLAT[it.kind] || [0.25, 0.3, 0.05]))); H.q.slerp(q2, k); camera.getWorldQuaternion(q); it.q.copy(q).multiply(H.q); it.p.copy(H.p).applyQuaternion(q).add(cam); it.p.y += Math.sin(T * 1.6) * 0.003;
    }
    if (it.p.z > -0.96) it.out = false; walls(it, true); if (dt > 0) { it.v.copy(it.p).sub(was).divideScalar(dt); it.trail.push(it.v.clone()); if (it.trail.length > 5) it.trail.shift(); }
  }
  const FLAT = { hat: [0.42, 0.35, 0.05], glasses: [0.1, 0.1, 0.04], cane: [0.2, 0.2, 0.55], phone: [-0.1, 0.12, 0.05], bottle: [0.1, 0.2, 0.12], briefcase: [0.15, 0.5, 0.05], backpack: [0.15, 2.7, 0.05], scarf: [0.1, 0.25, 0.1], messenger: [0.2, -1.1, 0.05] };
  /** Your own hat now: the brim at the top of the view. */
  function onHead(it, dt) { const H = it.hold, k = 1 - Math.exp(-dt * 9 * ease((H.t = (H.t || 0) + dt) / 0.35)); const o = it.t.c, M = it.mid; H.p.lerp(d.set(-M.x, (o.y - 0.14) * 1.1 + M.y + (inVR() ? 0.005 : -0.012), -((o.z - 0.1) * 1.1 + M.z)), k); /* where your eyes would be in it */ H.q.slerp(q2.setFromEuler(eul.set(0.06, Math.PI, 0)), k); camera.getWorldQuaternion(q); it.q.copy(q).multiply(H.q); it.p.copy(H.p).applyQuaternion(q).add(cam); extent(it); }
  const plain = (it) => { it.mesh.geometry.setDrawRange(0, Infinity); if (it.kind === 'hat') it.mesh.material.emissive.setHex(0); };
  function holdFrom(it, o) { if (it.state !== 'head' && it.mesh) plain(it); o.getWorldQuaternion(q).invert(); o.getWorldPosition(a); it.hold = { p: it.p.clone().sub(a).applyQuaternion(q), q: q.clone().multiply(it.q) }; it.trail.length = 0; it.asleep = false; }

  /** Yours. side: a VR hand; null: flat screen. */
  function hold(it, side) {
    it.state = 'hand'; it.side = side; it.root.visible = shown;
    if (side) { const s = slotOf(side); s.grip.updateWorldMatrix(true, false); holdFrom(it, s.grip); it.hold.p.sub(a.copy(hands.push[side] || a.set(0, 0, 0)).applyQuaternion(q)); } else { holdFrom(it, camera); pcItem = it; }
  }
  /** It comes off and is yours. */
  function pop(it, side) {
    const t = it.t, p = game.passengers.find((x) => x.inst === t.K.inst); hold(it, side); sfx.pop(it.p.clone()); haptics.play('latch', side || 'both');
    if (p) { const st = stateOf(p); robbed(st, it); if (!gone.has(key(p) + t.kind)) gone.set(key(p) + t.kind, true); }
    reveal(it); search(it); steal.taken++; if (!tips.give) tips.give = 2.4;
  }
  /** Out of your hand (whatever comes next). */
  function letGo(it) {
    for (const s of ['left', 'right']) if (grips[s] && grips[s].it === it) { if (grips[s].torch) { gear.setWorn('torch', false, { silent: true }); } grips[s] = { it: null }; } if (pcItem === it) pcItem = null;
  }
  function free(it, vel) { letGo(it); if (it.mesh) plain(it); it.state = 'free'; it.side = null; it.asleep = false; it.still = 0; it.v.copy(vel); const l = it.v.length(); if (l > STEAL.max) it.v.multiplyScalar(STEAL.max / l); const s = Math.min(1, l / 3); it.w.set((it.t.luck - 0.5) * 9 * s, (it.t.pick - 0.5) * 7 * s, 4 * s * (it.t.luck > 0.5 ? 1 : -1)); if (l > 1.6) sfx.whoosh(it.p.clone()); it.land = 9; }
  function wear(it) { letGo(it); for (const o of loose) if (o.state === 'head') free(o, a.set(0, 0, 0).clone()); it.state = 'head'; it.side = null; it.mesh.geometry.setDrawRange(0, it.W ? it.W.length / 6 : Infinity); holdFrom(it, camera); /* (from inside only the brim shows) */ const C = it.mesh.geometry.attributes.color; it.mesh.material.emissive.setRGB(C.getX(0) * 0.45, C.getY(0) * 0.45, C.getZ(0) * 0.45); sfx.back(it.p.clone()); }

  // ---------------------------------------------------------------- finding a thing
  /** Everything that could be taken: calls f(thing or loose item, points, radius, person | null). */
  function each(f) {
    for (const p of game.passengers) { if (p.unmasked || p.z < -0.95 || p.caught) continue; const K = kit(p.inst, p.seed, p.impostor); if (K) for (const t of K.things) if (!t.item) f(t, t.k.r, p); }
    for (const x of game.bodies) { if (x.out || x.pending || x.rising || !x.rd || x.rd.mode !== 'sim') continue; const K = kit(x.inst, x.seed, x.impostor); if (K) for (const t of K.things) if (!t.item) f(t, t.k.r * 0.8, null); }
  }
  const seenFrom = (t, p, eye) => { if (!t.k.front && !t.k.back) return true; const j = t.K.h.torso; a.set(0, 0, 1).transformDirection(j.matrixWorld); const s = (eye.x - p.x) * a.x + (eye.z - p.z) * a.z; return t.k.front ? s > -0.04 : s < 0.12; };
  function atHand(palm) {
    let best = null; for (const it of loose) if (it.state === 'free' || it.state === 'head') { const l = it.p.distanceTo(palm) / (0.09 + Math.min(0.14, it.h.length() * 0.8)); if (l < 1 && (!best || l < best.l)) best = { it, l }; }
    each((t, r, person) => { for (const w of points(t)) { const l = w.distanceTo(palm) / r; if (l < 1 && (!best || l < best.l) && seenFrom(t, w, palm)) best = { t, l, person, w }; } }); return best;
  }
  /** Along a ray. wide: extra metres (a button that means "that one there"). */
  function aim(ray, wide = 0, held = null) {
    let best = null; const go = (w, r, far, o) => { const l = e3.copy(w).sub(ray.origin).dot(ray.direction); if (l < 0.12 || l > far) return; const off = ray.distanceToPoint(w) - r * 0.8, s = Math.max(0, off) + l * 0.12; if (off < wide && (!best || s < best.s)) best = { s, off, l, ...o }; };
    if (!held) for (const it of loose) if (it.state === 'free' && !(it.out && !doorsOpen())) go(it.p, Math.min(0.13, it.h.length()), 2.1, { it });
    if (!held) each((t, r, person) => { for (const w of points(t)) if (seenFrom(t, w, ray.origin)) go(w.clone(), r, STEAL.far, { t, person, w }); });
    else for (const p of game.passengers) { const t = held.t; if (p.inst !== t.K.inst || p.unmasked || p.z < -0.95) continue; for (const y of [0.95, 1.2, 1.45]) go(b.set(p.x, y, p.z).clone(), 0.24, STEAL.far + 0.15, { owner: p }); }
    return best;
  }
  function take(best, side) {
    if (best.it) { const it = best.it; hold(it, side); sfx.back(it.p.clone()); haptics.play('pick', side || 'both'); const st = states.get(it.t.K.inst); if (st && st.plan && st.t > 2 && st.human) { st.t = 1.2; } return it; }
    const it = detach(best.t); it.tugT = 0; it.side = side; if (best.person) { const st = stateOf(best.person); st.pull = it; } haptics.play('touch', side || 'both'); sfx.tug(it.p.clone()); return it;
  }
  function cancel(it) { it.d = it.d || new V3(); it.state = 'spring'; it.springT = 0; letGo(it); } // not hard enough: it springs back
  function updateTug(it, dt) {
    const t = it.t, p = game.passengers.find((x) => x.inst === t.K.inst), body = !p && game.bodies.find((x) => x.inst === t.K.inst); if ((!p && !body) || (p && (p.unmasked || p.caught))) { restore(it); return; }
    home(t, a, q); const at = a.clone(), rot = q.clone(), G = it.side ? grips[it.side] : null, st = p && states.get(p.inst); it.tugT += dt;
    if (it.state === 'spring') { it.springT += dt; const k = Math.exp(-it.springT * 16) * Math.cos(it.springT * 38); it.p.copy(at).addScaledVector(it.d, k); it.q.copy(rot); if (st) st.tug.copy(it.d).multiplyScalar(k); if (it.springT > 0.32) restore(it); return; }
    let give = false;
    if (it.side) {
      const palm = hands.palm(it.side, c); if (!palm || !G) { cancel(it); return; } if (!G.from) { G.from = palm.clone().sub(at); it.d = new V3(); }
      d.copy(palm).sub(at).sub(G.from); const l = d.length(); it.d.copy(d).multiplyScalar(l > 1e-4 ? 0.05 * (1 - Math.exp(-l / 0.05)) / l : 0); give = l > t.k.pull && it.tugT > 0.09; const n = Math.floor(l / 0.022); if (n > (G.n || 0)) { G.n = n; haptics.play('touch', it.side); if (n % 2) sfx.tug(it.p.clone()); }
    } else { if (it.tugT === dt) touch.reachOut(); d.copy(cam).sub(at).setY(cam.y - at.y - 0.1).normalize(); const u = it.tugT / 0.3, l = 0.05 * ease(u) * (1 + 0.16 * Math.sin(u * 22)); (it.d || (it.d = new V3())).copy(d).multiplyScalar(l); give = u >= 1; }
    it.p.copy(at).add(it.d); it.q.copy(rot); if (st) st.tug.copy(it.d).multiplyScalar(2.2); if (give) pop(it, it.side);
  }

  // ================================================================ hands, keys, buttons
  function release(side) {
    const G = grips[side]; grips[side] = null; if (!G || !G.it) return; const it = G.it; grips[side] = G; if (it.state === 'tug') { cancel(it); grips[side] = null; return; }
    if (it.state === 'hand') {
      camera.getWorldPosition(cam); const palm = hands.palm(side, c) || it.p; if (it.kind === 'hat' && palm.distanceTo(cam) < 0.3 && palm.y > cam.y - 0.02 && it.v.length() < 1.6) wear(it);
      else { a.set(0, 0, 0); for (const v of it.trail) a.add(v); if (it.trail.length) a.divideScalar(it.trail.length); free(it, a.multiplyScalar(1.15).clone()); }
    }
    grips[side] = null;
  }
  const steal = {
    STEAL, KIND, loose, states, kit, taken: 0, lucky: 0,
    get held() { return pcItem || (grips.left && grips.left.it) || (grips.right && grips.right.it) || null; }, get finds() { return finds; }, get found() { return drop; },
    /** That hand is taking / carrying something: it does not push, hit, open boxes or grab bodies. */
    busy: (side) => !!(grips[side] && !grips[side].other),
    /** VR, every frame per hand, after events and the supply box. True while the squeeze is ours. */
    grip(side, palm, down, ray = null) {
      if (!(side in grips)) return false; const G = grips[side];
      if (down && !G) {
        grips[side] = { it: null, other: true }; if (!live()) return false; if (side === 'left' && gear.holdingRound) return false; if (side === 'right' && gear.inHand('gun')) return false; if (gear.inHand('note') && side === 'left') return false; camera.getWorldPosition(cam);
        let best = atHand(palm); if (!best && ray && !game.bodies.some((x) => x.rd && !x.out && x.rd.mode === 'sim' && x.rd.nearest(palm).d < 0.45)) { const f = aim(ray, 0.02); if (f && f.it) best = f; } if (!best) return false; // from standing: what lies on the floor
        const g = grips[side] = { it: null }; if (side === 'left' && gear.inHand('torch')) g.torch = gear.setWorn('torch', true, { silent: true }); g.it = take(best, side); return true;
      }
      if (!down && G) { release(side); return false; }
      return !!(G && !G.other);
    },
    /** PC click / tap on a thing. True when it was one. */
    select(raycaster) { if (inVR() || !live()) return false; camera.getWorldPosition(cam); if (pcItem) { const g = aim(raycaster.ray, 0, pcItem); return !!g && steal.give(g.owner); } const f = aim(raycaster.ray, 0.015); if (!f) return false; take(f, null); return true; },
    give(p) { const st = stateOf(p); return pcItem && pcItem.state === 'hand' ? startGive(st, pcItem) : false; },
    /** What the key / button would do now: null | 'take' | 'give' | 'wear' | 'hat' | 'drop'. */
    offer(ray) {
      if (!live() || inVR()) return null; camera.getWorldPosition(cam); if (loose.some((x) => (x.state === 'tug' && !x.side) || x.state === 'spring')) return null; if (pcItem) return [...states.values()].some((s) => s.give) ? null : aim(ray, 0.1, pcItem) ? 'give' : pcItem.kind === 'hat' && ray.direction.y > 0.42 ? 'wear' : 'drop';
      return aim(ray, 0.16) ? 'take' : ray.direction.y > 0.42 && loose.some((x) => x.state === 'head') ? 'hat' : null;
    },
    use(ray) {
      const o = steal.offer(ray); if (!o) return false; if (o === 'take') take(aim(ray, 0.16), null); else if (o === 'give') steal.give(aim(ray, 0.1, pcItem).owner); else if (o === 'wear') wear(pcItem); else if (o === 'hat') { const it = loose.find((x) => x.state === 'head'); hold(it, null); sfx.back(it.p.clone()); }
      else { a.copy(ray.direction).multiplyScalar(STEAL.toss); a.y += 0.9; free(pcItem, a.clone()); } return true;
    },
    /** Body yaw of somebody who wants their thing back, or null. */
    faceYaw(p) {
      const st = states.get(p.inst); if (!st || !st.plan || !st.human || p.impostor || (p.crew && p.crew.off) || (game.visitor && !game.visitor.entered)) return null; const it = st.it; if (!it || !(st.give || (wants(st) && st.plan.reach && st.t > 0.7 && st.t < st.plan.reach[1] && !it.out))) return null;
      const at = it.state === 'free' ? it.p : cam; return Math.atan2(at.x - p.x, at.z - p.z);
    },
    /** They reached their floor: without their things that is worth less. */
    home(p) { const K = kits.get(p.inst); if (K && !p.impostor && K.things.some((t) => t.item)) game.score.bonus(-STEAL.cost); },
    robbed: (p) => { const K = kits.get(p.inst); return K ? K.things.filter((t) => t.item).map((t) => t.kind) : []; },
    show(on) { if (on === shown) return; shown = on; for (const it of loose) if (it.state === 'hand' || it.state === 'head') it.root.visible = on; if (drop) drop.g.visible = on && drop.t > 0; },
    reset() {
      for (const it of loose.slice()) { forget(it); it.t.item = null; } for (const s of states.values()) s.saved = null; states.clear(); gone.clear(); grips.left = grips.right = null; pcItem = null; if (drop) { dispose(drop.g); drop = null; } finds = 0; steal.taken = 0; tips = {}; tipT = 0; T = 0; hands.full.left = hands.full.right = false;
    },
    /** First thing in a frame: yesterday's gestures come off again. */
    before() {
      for (const [inst, st] of states) {
        const here = game.passengers.includes(st.p), body = !here && game.bodies.some((k) => k.inst === inst && k.rd); if (body) st.saved = null; else unpose(st);
        if (!here) { states.delete(inst); if (st.give && st.give.it.state === 'give') free(st.give.it, a.set(0, 0, 0).clone()); }
      }
    },
    after(dt) {
      T += dt; camera.getWorldPosition(cam); const S = game.state;
      if (['intro', 'gameover', 'jumpscare'].includes(S)) for (const it of loose.slice()) { if (it.state === 'tug' || it.state === 'spring') restore(it); else if (it.state === 'hand' || it.state === 'head') { free(it, a.set(0, 0, 0).clone()); it.root.visible = true; } }
      if (S === 'jumpscare') { for (const it of loose) if (it.state === 'free') { fall(it, dt); place(it, dt); } return; }
      const v = game.visitor; if (v && v.again && !v.checked && v.inst.h) { v.checked = true; if (!v.impostor) for (const kind of Object.keys(KIND)) if (gone.has(key(v) + kind)) without(v, kind); } // (what comes back wearing somebody has the hat on again, though you still have it)
      for (const it of loose.slice()) {
        it.age += dt; if (it.state === 'tug' || it.state === 'spring') updateTug(it, dt); else if (it.state === 'hand') inHand(it, dt); else if (it.state === 'head') onHead(it, dt); else if (it.state === 'free') fall(it, dt);
        if (it.W && it.state !== 'tug' && it.state !== 'spring' && it.state !== 'give') it.limp = Math.min(1, it.limp + dt / 0.35);
        if (it.state === 'free' && it.out && S === 'descending' && game.corridor) { place(it, 0); game.corridor.group.attach(it.root); game.riding.push(it.root); loose.splice(loose.indexOf(it), 1); continue; } // it stays on that storey (freed with it)
        creep(it, dt);
      }
      for (const st of [...states.values()]) if (game.passengers.includes(st.p)) { updateOwner(st, dt); pose(st, dt); }
      for (const it of loose) place(it, dt);
      for (const p of game.passengers) { const K = kits.get(p.inst); if (K) for (const t of K.things) if (t.mouth) { t.mouth.t += dt; const o = Math.max(0, Math.sin(t.mouth.t * 1.9)) ** 2 * ease(t.mouth.t / 1.5); t.mouth.low.position.y = -0.006 - 0.011 * o; t.mouth.low.rotation.x = 0.2 * o; } }
      for (const s of ['left', 'right']) hands.full[s] = !!(grips[s] && grips[s].it);
      updateDrop(dt); help(dt); thin();
    },
  };
  /** Somebody who came back without what you took. */
  function without(v, kind) { const K = kit(v.inst, v.seed, false), t = K && K.things.find((x) => x.kind === kind); if (!t || t.item) return; const it = detach(t); loose.splice(loose.indexOf(it), 1); dispose(it.root); K.things.splice(K.things.indexOf(t), 1); }
  function place(it) {
    if (it.W) { const P = it.mesh.geometry.attributes.position; if (it.shape !== it.limp) { it.shape = it.limp; const k = ease(it.limp), M = it.mid; for (let i = 0; i < P.array.length; i++) P.array[i] = it.W[i] + (it.L[i] - it.W[i]) * k; it.mesh.position.copy(M).multiplyScalar(-k); P.needsUpdate = true; } } else it.mesh && it.mesh.position.set(0, 0, 0);
    it.root.position.copy(it.p); it.root.quaternion.copy(it.q);
  }
  /** Told once, on the ride, from the second night on. */
  function help(dt) {
    if (steal.taken) { if (tips.give > 0 && steal.held) { tips.give -= dt; if (tips.give <= 0) { const st = states.get(steal.held.t.K.inst); if (st && st.human) events.tip(inVR() ? tr('HOLD IT OUT: GIVE IT BACK', 'ACÉRCASELO PARA DEVOLVERLO') : how('X AT THEM: GIVE IT BACK', 'AT THEM: GIVE BACK', 'APÚNTALE: DEVOLVER', 'X FRENTE A ÉL: DEVOLVER'), 3); } } return; }
    if (game.night < 2 || game.lesson >= 0 || tips.told || events.active || events.tipping || game.state !== 'descending' || game.gearHold || !game.eventsOn) { tipT = 0; return; }
    let on = false; if (inVR()) { for (const s of ['left', 'right']) { const p = hands.palm(s, c); if (p && !hands.holding(s)) { const f = atHand(p.clone()); on = on || !!(f && f.t); } } } else if (!how(0, 1, 1)) { camera.getWorldDirection(a); ray0.set(cam, a.clone()); const f = aim(ray0, 0.02); on = !!(f && f.t); }
    tipT = on ? tipT + dt : 0; if (tipT > 0.6) { tips.told = true; events.tip(inVR() ? tr('GRIP AND PULL: TAKE IT', 'AGARRA Y JALA: QUITÁRSELO') : tr('X: TAKE IT', 'X: QUITÁRSELO'), 2.5); }
  }
  /** Too much on the floor: the oldest one goes, when nobody is looking at it. */
  function thin() {
    if (loose.length <= 9 || game.state !== 'descending') return; camera.getWorldDirection(a); const it = loose.find((x) => x.state === 'free' && x.asleep && b.copy(x.p).sub(cam).normalize().dot(a) < 0.2); if (it) { const t = it.t; forget(it); t.item = { state: 'lost' }; }
  }
  return steal;
}
