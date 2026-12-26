// The revolver: an old six-shot service gun. Fluted cylinder on a crane that swings out to the left, exposed hammer,
// octagonal barrel with an ejector rod, blade sight, chequered wooden grip with a medallion, worn blued steel.
// Everything (moving parts and the six cartridges too) is ONE mesh = one draw call, see Posed in lowpoly.js.
// There is no counter: what is in it is what you see in the chambers.
//
// Frame: barrel along -Z, up +Y. Origin = top of the grip, where the hand closes round it. The grip is about 0.030 wide,
// 0.045 deep and 0.10 long, its bottom raked back (+Z) 0.3 rad; the trigger sits at about (0, -0.002, -0.014).
import * as THREE from 'three';
import { mat, canvasTex } from './psx.js';
import { regions, lathe, extrude, strap, block, plateWithHoles, merge, toGeometry, Posed } from './lowpoly.js';

// ---------------------------------------------------------------- the painted atlas (64 x 64)
export const R = regions(64, 64, {
  blue: [0, 0, 32, 16], cyl: [0, 16, 32, 16], worn: [32, 0, 16, 16], face: [32, 16, 16, 16],
  wood: [0, 32, 24, 32], woodEdge: [24, 32, 8, 32], brass: [48, 0, 16, 16], lead: [48, 16, 8, 8], primer: [56, 16, 8, 8],
  dark: [48, 24, 8, 8], medal: [56, 24, 8, 8], primerSpent: [32, 32, 8, 8], soot: [40, 32, 8, 16], bright: [48, 32, 8, 8],
});
let _mat = null;
/** Shared by the gun, every loose round and the spent cases. */
export function gunMaterial() {
  if (_mat) return _mat;
  const tex = canvasTex(64, 64, (g) => {
    const p = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    // blued steel: dark slate, rubbed to bare metal along the upper edge, a few scratches and freckles of rust
    p('#48525a', 0, 0, 32, 16); p('#56616a', 0, 1, 32, 3); p('#6c7470', 0, 0, 32, 1); p('#3a434a', 0, 11, 32, 5);
    p('#5a6362', 3, 3, 6, 1); p('#5a6362', 18, 5, 8, 1); p('#4f585c', 11, 7, 1, 4); p('#4f585c', 24, 8, 1, 5); p('#7d827a', 27, 0, 5, 2); p('#7d827a', 0, 0, 4, 2);
    p('#6e452e', 14, 10, 2, 1); p('#6e452e', 15, 11, 1, 1); p('#553522', 29, 12, 2, 1); p('#553522', 6, 13, 1, 1);
    // cylinder: v runs from the back (top of the region) to the front, with stop notches and a ring worn by the bolt
    p('#4b555e', 0, 16, 32, 16); p('#6c7470', 0, 16, 32, 1); p('#59625f', 0, 20, 32, 1); p('#2b3136', 0, 21, 32, 1);
    p('#58636c', 0, 23, 32, 3); p('#5a6362', 0, 30, 32, 1); p('#2c3237', 0, 31, 32, 1);
    // bare worn steel
    p('#767c74', 32, 0, 16, 16); p('#8d9287', 32, 0, 16, 4); p('#5f655f', 32, 11, 16, 5); p('#9aa094', 36, 2, 5, 1); p('#6e452e', 44, 12, 2, 2);
    // cylinder face: grey steel, burnt round the chambers
    p('#596063', 32, 16, 16, 16); p('#6a716f', 37, 21, 6, 6); p('#454b4e', 32, 16, 16, 2); p('#454b4e', 32, 30, 16, 2); p('#454b4e', 32, 16, 2, 16); p('#454b4e', 46, 16, 2, 16);
    // grip: walnut, diamond chequering inside a plain border, worn pale where the palm sits
    p('#5b3d27', 0, 32, 24, 32); p('#6d4b30', 0, 32, 24, 3); p('#4a301e', 0, 58, 24, 6); p('#684831', 2, 36, 1, 20); p('#684831', 20, 40, 1, 14);
    for (let y = 40; y < 59; y++) for (let x = 5; x < 20; x++) if ((x + y) % 3 === 0 || (x - y + 60) % 3 === 0) p('#4a301e', x, y, 1, 1); else p('#6b4a30', x, y, 1, 1);
    p('#7c5a3c', 8, 45, 5, 4); p('#7c5a3c', 13, 49, 3, 3); p('#3a2415', 2, 57, 5, 1);
    p('#543823', 24, 32, 8, 32); p('#6d4b30', 26, 32, 2, 32); p('#3e2818', 31, 36, 1, 20);
    // brass case: rim line, bright band, tarnish
    p('#a97d36', 48, 0, 16, 16); p('#d3ab5c', 48, 0, 16, 2); p('#6f5120', 48, 2, 16, 1); p('#c59847', 51, 4, 3, 12); p('#8d6629', 60, 4, 3, 12); p('#7c5a26', 48, 14, 16, 2);
    p('#968c7c', 48, 16, 8, 8); p('#b9af9d', 49, 17, 2, 6); p('#766d5f', 48, 16, 8, 2);                             // lead
    p('#c39a4d', 56, 16, 8, 8); p('#8a6428', 58, 18, 4, 4); p('#d9d2b4', 59, 19, 2, 2); p('#e0bd74', 57, 17, 6, 1);     // base of a live round
    p('#17191a', 48, 24, 8, 8);                                                                                    // bores
    p('#b08d4b', 56, 24, 8, 8); p('#6f5120', 57, 25, 6, 6); p('#d3ab5c', 58, 27, 4, 1); p('#d3ab5c', 59, 26, 2, 4);      // medallion
    p('#8a6b34', 32, 32, 8, 8); p('#4b3a1d', 34, 34, 4, 4); p('#15130f', 35, 35, 2, 2);                               // base of a fired one: struck primer
    p('#8a6b34', 40, 32, 8, 16); p('#5c4622', 40, 40, 8, 5); p('#1e1a14', 40, 45, 8, 3);                              // its case, sooty at the mouth
    p('#b7ab86', 48, 32, 8, 8);                                                                                    // sight blade tip
  });
  return (_mat = mat({ map: tex, emissive: 0x000000 }));
}

// ---------------------------------------------------------------- cartridges
export const ROUND_LEN = 0.0405;
/** Origin = back of the rim, bullet along -Z. */
const roundLive = () => lathe([[0, 0.0068], [-0.0015, 0.0068], [-0.0016, 0.006], [-0.0245, 0.006], [-0.025, 0.0055], [-0.033, 0.005], [-0.0388, 0.003], [-0.0405, 0.0006]], 8, R.brass, { caps: [R.primer, null] });
// (the bullet is painted by remapping the last rings to lead)
function paintLead(part) {
  for (let i = 0; i < part.P.length / 9; i++) {
    const z = Math.max(part.P[i * 9 + 2], part.P[i * 9 + 5], part.P[i * 9 + 8]);
    if (z < -0.0244) for (let k = 0; k < 3; k++) { const y = part.P[i * 9 + k * 3 + 1], u = R.lead(0.5 + y * 60, Math.max(0, Math.min(1, (part.P[i * 9 + k * 3 + 2] + 0.0405) / 0.0161))); part.U[i * 6 + k * 2] = u[0]; part.U[i * 6 + k * 2 + 1] = u[1]; }
  }
  return part;
}
export const livePart = () => paintLead(roundLive());
export const spentPart = () => lathe([[0, 0.0068], [-0.0015, 0.0068], [-0.0016, 0.006], [-0.0245, 0.0062], [-0.0245, 0.0052], [-0.008, 0.005]], 8, R.soot, { caps: [R.primerSpent, R.dark] });
/** One loose round for the hand. */
export function buildRound() { const m = new THREE.Mesh(toGeometry(livePart()), gunMaterial()); m.name = 'round'; m.geometry.userData.shared = true; return m; }

// ---------------------------------------------------------------- the gun
const AX = 0.0295, RING = 0.0148, CR = 0.0236;        // cylinder axis height, chamber circle, outer radius
const BACK = -0.015, FRONT = -0.056, BORE = AX + RING; // cylinder faces, barrel axis height
const PIVOT = [-0.004, 0.002], SWING = 1.85;          // the crane's hinge (x, y) and how far it opens
const HAMMER = [0.006, 0.026], TRIG = [-0.0105, 0.004]; // pivots (z, y)
const STEP = Math.PI / 3, TOP = Math.PI / 2;
const chamberAt = (k) => [Math.cos(TOP + k * STEP) * RING, Math.sin(TOP + k * STEP) * RING];

function frameParts() {
  const top = BORE + 0.0088;
  const bar = [];
  bar.push(lathe([[-0.07, 0.0104], [-0.079, 0.0104], [-0.0805, 0.0096], [-0.18, 0.0092], [-0.1825, 0.0082], [-0.1825, 0.0046], [-0.168, 0.0046]], 8, R.blue, { cy: BORE, phase: Math.PI / 8, caps: [R.blue, R.dark], wrap: 2 })); // octagonal barrel, bored
  bar.push(extrude([[-0.077, BORE - 0.006], [-0.108, BORE - 0.006], [-0.13, BORE - 0.0065], [-0.127, AX - 0.0052], [-0.112, AX - 0.006], [-0.112, AX + 0.005], [-0.077, AX + 0.006]], 0.0078, R.blue, { b: 0.0016, edge: R.worn })); // lug that shrouds the ejector rod
  bar.push(extrude([[-0.153, top - 0.001], [-0.158, top + 0.0045], [-0.172, top + 0.0125], [-0.1765, top + 0.0125], [-0.1785, top - 0.001]], 0.0034, R.worn));  // front blade
  bar.push(block(-0.0018, top + 0.0095, -0.1722, 0.0018, top + 0.0128, -0.1714, R.bright));
  // frame: top strap, front ring, lower bar, the standing breech with the hump behind it
  bar.push(extrude([[-0.0785, 0.0537], [-0.0785, 0.059], [-0.074, 0.0622], [-0.016, 0.0622], [-0.007, 0.0602], [-0.005, 0.0537]], 0.0145, R.blue, { b: 0.0022, edge: R.worn }));
  bar.push(extrude([[-0.0642, 0.0545], [-0.0785, 0.0545], [-0.0785, 0.012], [-0.072, 0.0004], [-0.0642, 0.0004]], 0.0165, R.blue, { b: 0.0022, edge: R.worn }));
  bar.push(extrude([[-0.0655, 0.0048], [-0.069, 0.0012], [-0.062, -0.0035], [-0.03, -0.005], [-0.002, -0.006], [0.004, 0.0048]], 0.0145, R.blue, { b: 0.0022, edge: R.worn }));
  bar.push(extrude([[-0.0122, 0.0002], [-0.0122, 0.0592], [-0.0062, 0.0592], [-0.0045, 0.047], [0.0015, 0.0415], [0.0135, 0.0405], [0.023, 0.0325], [0.0275, 0.0205], [0.0335, 0.0128], [0.0385, 0.0105], [0.037, 0.003], [0.027, -0.007], [-0.003, -0.008]], 0.0165, R.blue, { b: 0.003, edge: R.worn }));
  for (const s of [-1, 1]) bar.push(block(s * 0.0042 - 0.0018, 0.0615, -0.0135, s * 0.0042 + 0.0018, 0.0652, -0.0095, R.worn)); // rear notch
  bar.push(strap([[-0.0385, -0.0025], [-0.0415, -0.012], [-0.037, -0.0215], [-0.027, -0.0265], [-0.014, -0.0265], [-0.0045, -0.0215], [-0.0005, -0.0135]], 0.003, 0.0088, R.blue, { edge: R.worn })); // trigger guard
  // grip: swept walnut with a steel back strap and butt cap
  const wood = [[0.001, 0.0035], [-0.005, -0.006], [-0.0055, -0.015], [0.0005, -0.031], [0.006, -0.048], [0.0085, -0.066], [0.0085, -0.082], [0.0115, -0.0955], [0.0185, -0.1], [0.044, -0.1], [0.0515, -0.0935], [0.052, -0.083], [0.0475, -0.065], [0.0415, -0.047], [0.0365, -0.03], [0.0355, -0.013], [0.0365, -0.001], [0.0325, 0.0055]];
  bar.push(extrude(wood, 0.03, R.wood, { b: 0.0075, edge: R.woodEdge }));
  bar.push(strap([[0.0365, 0.008], [0.0372, -0.004], [0.0368, -0.014], [0.0378, -0.0305], [0.0428, -0.0475], [0.0488, -0.0655], [0.0532, -0.083], [0.0528, -0.094]], 0.003, 0.0125, R.blue, { edge: R.worn }));
  bar.push(extrude([[0.0135, -0.0985], [0.0185, -0.1015], [0.0442, -0.1015], [0.052, -0.096], [0.047, -0.0975]], 0.0165, R.worn));
  for (const s of [-1, 1]) {
    const q = lathe([[0.0163, 0.0052], [0.0148, 0.0058]], 8, R.medal, { caps: [R.medal, null] });     // medallion
    const w = lathe([[0.0158, 0.0024], [0.0148, 0.0027]], 6, R.worn, { caps: [R.worn, null] });       // grip screw
    for (const [pt, y, z] of [[q, -0.0165, 0.0155], [w, -0.074, 0.0295]]) {
      for (let i = 0; i < pt.P.length; i += 3) { const a = pt.P[i], b = pt.P[i + 1], c = pt.P[i + 2]; pt.P[i] = s * c; pt.P[i + 1] = b + y; pt.P[i + 2] = -s * a + z; }
      bar.push(pt);
    }
  }
  bar.push(block(-0.0104, 0.023, -0.003, -0.0078, 0.0315, 0.0075, R.worn));                             // cylinder latch (left)
  return merge(...bar);
}

function cylinderPart() {
  const n = 30, flute = (d) => (j) => { const m = (j + 30) % 5; return m === 2 || m === 3 ? CR - d : CR; }; // flutes between the chambers
  const outline = (r) => Array.from({ length: n }, (_, j) => { const t = TOP + (j / n) * Math.PI * 2, q = typeof r === 'function' ? r(j) : r; return [Math.cos(t) * q, Math.sin(t) * q]; });
  const hole = (k, r) => { const [x, y] = chamberAt(k); return Array.from({ length: 8 }, (_, j) => [x + Math.cos((j / 8) * Math.PI * 2) * r, y + Math.sin((j / 8) * Math.PI * 2) * r]); };
  const holes = [0, 1, 2, 3, 4, 5].map((k) => hole(k, 0.0063)), out = [];
  out.push(lathe([[BACK, CR - 0.0012], [BACK - 0.0016, CR], [-0.031, CR], [-0.0355, flute(0.0046)], [FRONT + 0.0012, flute(0.0052)], [FRONT, flute(0.0055)]], n, R.cyl, { phase: TOP, caps: [null, null], wrap: 6 }));
  out.push(plateWithHoles(outline(CR - 0.0012), holes, BACK, true, R.face, CR));
  out.push(plateWithHoles(outline(flute(0.0055)), holes, FRONT, false, R.face, CR));
  for (let k = 0; k < 6; k++) { const [cx, cy] = chamberAt(k); out.push(lathe([[BACK, 0.0063], [FRONT, 0.0063]], 8, R.dark, { cx, cy, inside: true, caps: [null, null] })); }
  out.push(lathe([[BACK + 0.0016, 0.005], [BACK, 0.0062]], 6, R.worn, { caps: [R.worn, null] }));                  // extractor star
  return merge(...out);
}
function cranePart() { // relative to the hinge; the ejector rod sits on the cylinder's axis
  const x = -PIVOT[0], y = AX - PIVOT[1];
  return merge(
    lathe([[FRONT - 0.0004, 0.0066], [-0.0636, 0.0066]], 8, R.worn, { cx: x, cy: y }),
    block(-0.004, -0.003, -0.0634, 0.0075, y, FRONT - 0.0008, R.blue),
    lathe([[-0.0636, 0.0028], [-0.105, 0.0028], [-0.1055, 0.0042], [-0.1108, 0.0038]], 6, R.worn, { cx: x, cy: y }),
  );
}
const hammerPart = () => extrude([[-0.0098, 0.0215], [-0.0098, 0.0292], [-0.0045, 0.0325], [0.0045, 0.0345], [0.0135, 0.0325], [0.0165, 0.0292], [0.0125, 0.0282], [0.0058, 0.0268], [0.0042, 0.0165], [0.004, -0.002], [-0.004, -0.002], [-0.0062, 0.012]], 0.0072, R.worn, { b: 0.0014 });
const triggerPart = () => extrude([[-0.0035, 0.001], [0.0025, 0.001], [0.0022, -0.006], [0.0002, -0.012], [-0.0042, -0.0185], [-0.0066, -0.0185], [-0.0042, -0.0125], [-0.003, -0.0065]], 0.0052, R.worn, { b: 0.0008 });

const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _t = new THREE.Matrix4(), _cy = new THREE.Matrix4();
const ease = (x) => x * x * (3 - 2 * x);

export function buildPistol() {
  const root = new THREE.Group(); root.name = 'pistol';
  const kick = new THREE.Group(); root.add(kick); // recoil pivot (at the grip)
  const live = livePart(), spent = spentPart(), parts = [['frame', frameParts()], ['crane', cranePart()], ['cyl', cylinderPart()], ['hammer', hammerPart()], ['trigger', triggerPart()]];
  for (let k = 0; k < 6; k++) parts.push(['live' + k, live], ['spent' + k, spent]);
  const posed = new Posed(parts, gunMaterial(), 0.25), body = posed.mesh;
  body.geometry.userData.shared = true;
  kick.add(body);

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
  flash.position.set(0, BORE, -0.188); flash.scale.setScalar(0.08); flash.visible = false; flash.renderOrder = 5;
  kick.add(flash);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, BORE, -0.183); kick.add(muzzle);
  root.userData.solid = [[0, BORE, -0.18, 0.014], [0, BORE - 0.02, -0.06, 0.026]]; // what walls stop (hands.js)

  // ---- state ----
  // chamber k is under the hammer when top === k. Rounds always fill a run of neighbouring chambers, and shutting the
  // cylinder turns it so that the next pull brings up the first live one: no clicking through the empty ones.
  const ch = new Array(6).fill(null);
  let top = 0, open = false, spin = 0;                                 // spin: extra whole turns, so it always rolls onwards
  let openT = 0, angle = 0, pull = 0, pullSpent = false, hammer = 0, dropT = 0, trigT = 0, kickT = 0, flashT = 0, rodT = 0, slide = -1, slideT = 0, dirty = true;
  const target = () => -(top + spin * 6) * STEP;
  const live_ = () => ch.filter((c) => c === 'live').length;
  /** First live chamber of the run, in firing order (-1: none). */
  const firstLive = () => { for (let i = 0; i < 6; i++) if (ch[i] === 'live' && ch[(i + 5) % 6] !== 'live') return i; return ch[0] === 'live' ? (top + 1) % 6 : -1; };
  function nextFree() {
    const f = firstLive(); if (f < 0) return (top + 1) % 6; // (an open cylinder holds nothing spent)
    for (let i = 0; i < 6; i++) { const k = (f + i) % 6; if (ch[k] === null) return k; } return -1;
  }
  const advance = (k) => { if (k <= top) spin++; top = k; };

  function pose() {
    const o = ease(openT), T = angle - (pullSpent ? 0 : ease(pull) * STEP) * (1 - o);
    _cy.makeTranslation(PIVOT[0], PIVOT[1], 0).multiply(_r.makeRotationZ(SWING * o));
    posed.set('crane', _cy);
    _cy.multiply(_t.makeTranslation(-PIVOT[0], AX - PIVOT[1], 0)).multiply(_r.makeRotationZ(T));
    posed.set('cyl', _cy);
    for (let k = 0; k < 6; k++) {
      const [x, y] = chamberAt(k), back = k === slide ? 0.045 * (1 - ease(slideT)) : 0;
      _m.copy(_cy).multiply(_t.makeTranslation(x, y, BACK + 0.0013 + back));
      posed.set('live' + k, ch[k] === 'live' ? _m : null); posed.set('spent' + k, ch[k] === 'spent' ? _m : null);
    }
    posed.set('hammer', _m.makeTranslation(0, HAMMER[1], HAMMER[0]).multiply(_r.makeRotationX(0.78 * Math.max(hammer, pullSpent ? 0 : ease(pull)))));
    posed.set('trigger', _m.makeTranslation(0, TRIG[1], TRIG[0]).multiply(_r.makeRotationX(-0.36 * Math.max(trigT, pull))));
    posed.flush();
  }

  const gun = {
    root, muzzle, flash, body, flashGeo: fg, flashMat, material: gunMaterial(),
    chambers: ch,
    get live() { return live_(); },
    get open() { return open; },
    get swing() { return openT; },
    get top() { return top; },
    /** World position of the mouth of the next free chamber (where a round goes in). */
    loadPoint(out) { kick.updateWorldMatrix(true, false); const o = ease(openT); return out.set(-0.031 * o, AX - 0.03 * o, BACK + 0.012).applyMatrix4(kick.matrixWorld); },
    canLoad() { return open && nextFree() >= 0; },
    /** Swing the cylinder out / in. Returns the world matrices of the spent cases that drop out. */
    setOpen(v) {
      if (v === open) return []; open = v; dirty = true;
      if (v) {
        const out = []; let any = false;
        kick.updateWorldMatrix(true, false);
        for (let k = 0; k < 6; k++) if (ch[k] === 'spent') {
          const t = TOP + k * STEP + angle; ch[k] = null; any = true;
          out.push(new THREE.Matrix4().copy(kick.matrixWorld).multiply(_t.makeTranslation(-0.031 + Math.cos(t) * RING, AX - 0.03 + Math.sin(t) * RING, BACK + 0.02)));
        }
        if (any) rodT = 1;
        return out;
      }
      const f = firstLive(); if (f >= 0) { const w = (f + 5) % 6; if (w !== top) advance(w); }
      return [];
    },
    /** One round into the next free chamber. */
    insert() {
      if (!open) return false; const k = nextFree(); if (k < 0) return false;
      ch[k] = 'live'; slide = k; slideT = 0; dirty = true; return true;
    },
    /** Six live ones, shut or open (the basement: nobody has time to load down there). */
    refill() { ch.fill('live'); dirty = true; },
    /** Pull the trigger: the cylinder turns one chamber, the hammer falls. 'live' = it went off, 'empty' = a dry click. */
    fire() {
      if (open) return null;
      angle -= pullSpent ? 0 : ease(pull) * STEP; // carry on from where the finger had turned it
      advance((top + 1) % 6); pullSpent = pull > 0; hammer = 1; dropT = 0.045; trigT = 1; dirty = true;
      if (ch[top] !== 'live') return 'empty';
      ch[top] = 'spent';
      kickT = 1; flashT = 0.05; flash.visible = true; flash.rotation.z = Math.random() * Math.PI; flash.scale.setScalar(0.07 + Math.random() * 0.03);
      return 'live';
    },
    /** Analogue trigger 0..1 (controllers): hammer and cylinder follow the finger. */
    setPull(v) { if (v < 0.12) { pullSpent = false; v = 0; } if (v !== pull) { pull = v; dirty = true; } },
    reset() { ch.fill(null); open = false; openT = 0; top = 0; spin = 0; angle = 0; pull = 0; pullSpent = false; hammer = dropT = trigT = kickT = flashT = 0; slide = -1; flash.visible = false; kick.rotation.x = 0; kick.position.set(0, 0, 0); dirty = false; pose(); },
    settle() { openT = open ? 1 : 0; angle = target(); slide = -1; dirty = false; pose(); }, // skip the animations (READY GEAR, tests)
    update(dt) {
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) flash.visible = false; }
      kickT = Math.max(0, kickT - dt * 5);
      const k = kickT * kickT;
      kick.rotation.x = k * 0.5; kick.position.z = k * 0.035; kick.position.y = k * 0.01;
      // moving parts
      const goal = open ? 1 : 0, was = [openT, angle, hammer, trigT, slideT, slide].join();
      if (openT !== goal) openT = goal > openT ? Math.min(1, openT + dt / 0.2) : Math.max(0, openT - dt / 0.13);
      const d = target() - angle; angle = Math.abs(d) < 0.001 ? target() : angle + Math.sign(d) * Math.min(Math.abs(d), Math.max(Math.abs(d) * 18, 4) * dt);
      if (dropT > 0) dropT -= dt; else hammer = Math.max(0, hammer - dt / 0.03);
      trigT = Math.max(0, trigT - dt / 0.16);
      if (slide >= 0) { slideT += dt / 0.16; if (slideT >= 1) slide = -1; }
      if (dirty || was !== [openT, angle, hammer, trigT, slideT, slide].join()) { dirty = false; pose(); }
    },
    /** Ray along the bore, in world space (taken before recoil). It starts at the breech: a muzzle poked into somebody
     *  must not shoot past them. */
    ray(raycaster) {
      root.updateMatrixWorld(true);
      raycaster.ray.origin.set(0, BORE, 0).applyMatrix4(root.matrixWorld);
      const q = root.getWorldQuaternion(new THREE.Quaternion());
      raycaster.ray.direction.set(0, 0, -1).applyQuaternion(q).normalize();
      return raycaster;
    },
  };
  gun.reset();
  return gun;
}
