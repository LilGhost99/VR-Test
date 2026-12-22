// What you look like: chosen in front of the mirror of the changing room (arrival.js) and kept on this device. Looks only, nothing here changes the game.
// player.js builds the body from outfitOf(), hands.js paints your own hands and sleeves from handLook().
import * as THREE from 'three';
import { wallet } from './wallet.js';
const KEY = 'dlii-look';
export const SKINS = [0xe0b894, 0xd49d72, 0xc28a5e, 0xb47e55, 0x9a6844, 0x7e5236, 0x64402c];
export const HAIRS = [0x1e1a18, 0x33241a, 0x5e4028, 0x7c4226, 0xa88850, 0x96938a];
/** [vest and cap, shirt, tie, English, Spanish] */
export const SUITS = [[0x8e382e, 0x9c927c, 0x2a2420, 'WINE', 'VINO'], [0x34466e, 0x8f8c7c, 0x24283a, 'NAVY', 'AZUL'], [0x2f5a48, 0x9a947c, 0x2a241c, 'GREEN', 'VERDE'], [0x35343a, 0x7c7a72, 0x5a201c, 'BLACK', 'NEGRO'], [0x8a6a2c, 0x5c5444, 0x2c2418, 'MUSTARD', 'MOSTAZA'], [0x6e6a62, 0x3c4450, 0x201f22, 'GREY', 'GRIS'],
  [0xb8b2a0, 0x3a3634, 0x7a1f1c, 'WHITE TIE', 'GALA BLANCA'], [0x5a3468, 0xa09880, 0x2a1c30, 'PURPLE', 'MORADO'], [0x8a1c1c, 0xc0a050, 0x1c1614, 'RED AND GOLD', 'ROJO Y ORO']]; // (the last three: the stall)
const GLOVE = [null, 0xc9c5b6, 0x2a2724, 0x8a201c];
const CUT = { m: ['crop', 'side', 'slick', 'messy', 'curly', 'afro', 'buzz', 'long', 'balding'], w: ['bob', 'long', 'wavy', 'ponytail', 'bun', 'curly', 'braids', 'afro', 'crop'] };
const FACES = [{ age: 0.3, brow: 'flat', lid: 1, tired: true, nose: 'straight', jaw: 'square', lips: 0 }, { age: 0, brow: 'arch', lid: 0, tired: false, nose: 'button', jaw: 'round', lips: 1 }, { age: 0.12, brow: 'thick', lid: 0, tired: false, nose: 'wide', jaw: 'long', lips: 1 }, { age: 0.55, brow: 'thick', lid: 1, tired: true, nose: 'hook', jaw: 'long', lips: 0 }, { age: 0.8, brow: 'flat', lid: 1, tired: true, nose: 'wide', jaw: 'round', lips: 0 }, { age: 0.05, brow: 'thin', lid: 0, tired: false, nose: 'straight', jaw: 'long', lips: 2, freckles: true }];
const BEARDS = [null, 'stubble', 'moustache', 'full'], SEE = [false, 'square', 'round', 'square'], MASK = [null, 'skull', 'wrestler'];
/** Every row of the page: key, how many choices, its name, the name of choice i. home: what you wear when you take a bought one off. */
export const ROWS = [
  { k: 'body', n: () => 2, name: ['BODY', 'CUERPO'], of: (i) => [['MAN', 'HOMBRE'], ['WOMAN', 'MUJER']][i] },
  { k: 'skin', n: () => SKINS.length, name: ['SKIN', 'PIEL'] },
  { k: 'face', n: () => FACES.length, name: ['FACE', 'CARA'] },
  { k: 'hair', n: () => 9, name: ['HAIR', 'PELO'] },
  { k: 'dye', n: () => HAIRS.length, name: ['HAIR COLOR', 'COLOR DE PELO'] },
  { k: 'beard', n: (L) => (L.body ? 1 : BEARDS.length), name: ['BEARD', 'BARBA'], of: (i) => [['NONE', 'SIN'], ['STUBBLE', 'DE DIAS'], ['MOUSTACHE', 'BIGOTE'], ['FULL', 'COMPLETA']][i] },
  { k: 'glasses', n: () => SEE.length, name: ['GLASSES', 'LENTES'], of: (i) => [['NONE', 'SIN'], ['SQUARE', 'CUADRADOS'], ['ROUND', 'REDONDOS'], ['DARK', 'OSCUROS']][i], home: 0 },
  { k: 'hat', n: () => 6, name: ['HAT', 'GORRA'], of: (i) => [['BELLHOP', 'BOTONES'], ['CAP', 'CACHUCHA'], ['NONE', 'SIN'], ['STRAW HAT', 'SOMBRERO'], ['BERET', 'BOINA'], ['MARIGOLDS', 'CEMPASUCHIL']][i], home: 0 },
  { k: 'mask', n: () => MASK.length, name: ['MASK', 'MASCARA'], of: (i) => [['NONE', 'SIN'], ['SKULL', 'CALAVERA'], ['WRESTLER', 'LUCHADOR']][i], home: 0 },
  { k: 'suit', n: () => SUITS.length, name: ['UNIFORM', 'UNIFORME'], of: (i) => SUITS[i].slice(3), home: 0 },
  { k: 'gloves', n: () => 4, name: ['GLOVES', 'GUANTES'], of: (i) => [['NONE', 'SIN'], ['WHITE', 'BLANCOS'], ['LEATHER', 'DE PIEL'], ['RED', 'ROJOS']][i], home: 0 },
];
/** What the stall sells (shop.js): row, choice, pesos, name, what she says about it. */
export const SHOP = [
  ['gloves', 2, 70, 'LEATHER GLOVES', 'GUANTES DE PIEL', 'STILL SHAPED LIKE HIS HANDS', 'TIENEN LA FORMA DE SUS MANOS'], ['hat', 4, 80, 'BERET', 'BOINA', 'STILL WARM', 'TODAVIA ESTA TIBIA'], ['gloves', 3, 90, 'RED GLOVES', 'GUANTES ROJOS', 'THEY WERE WHITE', 'ERAN BLANCOS'], ['glasses', 3, 90, 'DARK GLASSES', 'LENTES OSCUROS', 'HE DID NOT WANT TO SEE', 'YA NO QUERIA VER'],
  ['suit', 7, 110, 'PURPLE UNIFORM', 'UNIFORME MORADO', 'HE GOT TO NIGHT FIVE', 'LLEGO A LA NOCHE CINCO'], ['hat', 3, 120, 'STRAW HAT', 'SOMBRERO', 'IT CAME DOWN ALONE', 'BAJO SOLO EN EL ELEVADOR'], ['suit', 6, 140, 'WHITE TIE', 'GALA BLANCA', 'NEVER WORN. ALMOST', 'SIN ESTRENAR. CASI'], ['hat', 5, 160, 'MARIGOLD CROWN', 'CORONA DE CEMPASUCHIL', 'FOR NOVEMBER. OR SOONER', 'PARA NOVIEMBRE. O ANTES'],
  ['suit', 8, 190, 'RED AND GOLD', 'ROJO Y ORO', 'THE MANAGER IS LOOKING FOR IT', 'EL GERENTE LO ANDA BUSCANDO'], ['mask', 1, 220, 'SKULL PAINT', 'CALAVERA', 'IT DOES NOT WASH OFF', 'NO SE QUITA CON AGUA'], ['mask', 2, 260, 'WRESTLER MASK', 'MASCARA DE LUCHADOR', 'NOBODY EVER SAW HIS FACE', 'NADIE LE VIO LA CARA'],
].map(([k, i, price, en, es, a, b]) => ({ id: `${k}:${i}`, k, i, price, name: [en, es], say: [a, b] }));
const sold = new Map(SHOP.map((q) => [q.id, q]));
/** The article behind a choice you have not paid for, or null. */
export const locked = (k, i) => { const q = sold.get(`${k}:${i}`); return q && !wallet.owns(q.id) ? q : null; };
const DEFAULT = { body: 0, skin: 2, face: 0, hair: 0, dye: 1, beard: 1, glasses: 0, hat: 0, mask: 0, suit: 0, gloves: 0 };
function clean(o) { const L = { ...DEFAULT }; for (const r of ROWS) { const v = o && o[r.k]; if (Number.isInteger(v) && v >= 0 && v < r.n(L)) L[r.k] = v; } if (L.body) L.beard = 0; return L; }
/** Without what is not yours. */
const strip = (o) => { const L = { ...o }; for (const r of ROWS) if (locked(r.k, L[r.k])) L[r.k] = kept[r.k] != null && !locked(r.k, kept[r.k]) ? kept[r.k] : r.home || 0; return L; }; let kept = {};
let L = (() => { try { return strip(clean(JSON.parse(localStorage.getItem(KEY) || 'null'))); } catch (e) { return { ...DEFAULT }; } })(), v = 0; const ears = [];
const saved = () => { v++; kept = strip(L); try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch (e) { /* storage unavailable */ } for (const f of ears) f(); };
export const look = {
  get version() { return v; }, get now() { return { ...L }; },
  onChange(f) { ears.push(f); },
  set(o) { L = clean({ ...L, ...o }); saved(); },
  step(k, d = 1) { const r = ROWS.find((q) => q.k === k), n = r.n(L); look.set({ [k]: (L[k] + d + n) % n }); },
  /** What you are trying on and have not paid for: articles. */
  get trying() { return ROWS.map((r) => locked(r.k, L[r.k])).filter(Boolean); },
  /** Pay for all of it (false: not enough), or put it back. */
  buy() { const T = look.trying, n = T.reduce((a, q) => a + q.price, 0); if (!T.length || wallet.cash < n) return false; for (const q of T) wallet.buy(q.id, q.price); saved(); return true; },
  settle() { if (look.trying.length) { L = strip(L); saved(); } },
  random(rnd = Math.random) { const o = {}; for (const r of ROWS) { do o[r.k] = Math.floor(rnd() * r.n(o)); while (locked(r.k, o[r.k])); } L = clean(o); saved(); },
};
/** The little round hat of a hotel porter, over whatever hair there is. */
const pillbox = (col) => (c) => {
  const B = c.B, T = new THREE.Matrix4().makeRotationX(-0.13).setPosition(0, 0.251, -0.004), put = (r0, r1, h, y, hex) => { B.color(new THREE.Color(hex)); B.geo(new THREE.CylinderGeometry(r0, r1, h, 12).translate(0, y, 0).applyMatrix4(T), 0, 0, 0); };
  B.tile = 'flat'; put(0.078, 0.084, 0.062, 0.0, col); put(0.0865, 0.0865, 0.012, -0.024, 0xc0a050); put(0.0795, 0.0795, 0.006, 0.026, 0xc0a050); put(0.011, 0.011, 0.012, 0.034, 0xc0a050);
};
const thing = (fn) => (c) => { const B = c.B; B.tile = 'flat'; fn((g, hex, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { B.color(new THREE.Color(hex)); B.geo(g, x, y, z, rx, 0, rz); }); };
const HATS = {
  3: thing((put) => { const s = 0xb89a5c; put(new THREE.CylinderGeometry(0.205, 0.2, 0.012, 16), s, 0, 0.205, 0, -0.1); put(new THREE.CylinderGeometry(0.07, 0.108, 0.11, 12), s, 0, 0.262, -0.008, -0.1); put(new THREE.CylinderGeometry(0.106, 0.112, 0.026, 12), 0x5a2a22, 0, 0.222, -0.003, -0.1); }),
  4: thing((put) => { put(new THREE.SphereGeometry(0.128, 12, 6).scale(1, 0.34, 1), 0x1e2028, 0.022, 0.228, -0.012, -0.12, -0.16); put(new THREE.CylinderGeometry(0.098, 0.1, 0.026, 12), 0x15161c, 0, 0.203, 0, -0.12); put(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 5), 0x1e2028, 0.03, 0.278, -0.018); }),
  5: thing((put) => { for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, r = 0.03 + (i % 3) * 0.004; put(new THREE.IcosahedronGeometry(r, 0), [0xe08a1c, 0xf0a42c, 0xd0701c][i % 3], Math.sin(a) * 0.104, 0.2 + Math.cos(a) * 0.012 + (i % 2) * 0.008, Math.cos(a) * 0.106, i, i * 2); if (i % 3 === 0) put(new THREE.IcosahedronGeometry(0.018, 0), 0x3a5028, Math.sin(a + 0.2) * 0.12, 0.185, Math.cos(a + 0.2) * 0.12, i); } }),
};
/** Painted over the face, every expression of it (32 x 40). The eyes stay. */
const PAINT = {
  skull(g) { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }, W = 'rgba(214,206,184,0.9)', K = '#14100e'; g.save(); g.beginPath(); g.rect(0, 0, 32, 40); for (const x of [10, 22]) g.rect(x - 3, 15, 6, 4); g.clip('evenodd'); p(W, 0, 0, 32, 40); for (const x of [10, 22]) { p(K, x - 4, 12, 8, 9); p(K, x - 5, 13, 10, 7); for (let i = 0; i < 8; i++) { const a = i * 0.785; p(i % 2 ? '#a8401e' : '#c87a1c', Math.round(x - 0.5 + Math.cos(a) * 6), Math.round(16 + Math.sin(a) * 6), 1, 1); } } g.restore(); p(K, 14, 22, 2, 3); p(K, 16, 22, 2, 3); p(K, 6, 30, 20, 1); for (let x = 8; x < 25; x += 3) p(K, x, 28, 1, 5); p('#a8401e', 15, 5, 2, 5); p('#a8401e', 13, 7, 6, 1); p('#3c5a68', 11, 9, 1, 1); p('#3c5a68', 20, 9, 1, 1); },
  wrestler(g) { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }, A = '#28486a', B = '#c0a050'; g.save(); g.beginPath(); g.rect(0, 0, 32, 40); for (const x of [10, 22]) g.rect(x - 3, 14, 6, 5); g.rect(11, 27, 10, 5); g.clip('evenodd'); p(A, 0, 0, 32, 40); for (const [x, s] of [[10, -1], [22, 1]]) { p(B, x - 4, 13, 8, 7); p(B, x + s * 4 - (s < 0 ? 1 : 0), 11, 2, 4); p(B, x + s * 6 - (s < 0 ? 1 : 0), 9, 1, 4); } p(B, 10, 26, 12, 7); p(B, 15, 0, 2, 12); p(B, 13, 9, 6, 1); g.restore(); },
};
/** makeHumanoid() options. */
export function outfitOf(q = L) {
  const [vest, shirt, tie] = SUITS[q.suit], w = !!q.body, f = FACES[q.face], hair = HAIRS[q.dye], beard = w || q.mask === 2 ? null : BEARDS[q.beard];
  return {
    seed: 4131 + q.face * 17, female: w, maskShell: MASK[q.mask] === 'wrestler' ? 0x28486a : null, faceOverlay: PAINT[MASK[q.mask]] || null, height: w ? 0.97 : 1, width: w ? 0.97 : 1.04, skin: SKINS[q.skin], hair, hairStyle: q.hat === 1 ? 'cap' : q.mask === 2 ? 'bald' : CUT[w ? 'w' : 'm'][q.hair], capColor: vest, capBadge: 0xc0a050, headExtra: q.hat === 0 ? pillbox(vest) : HATS[q.hat] || null,
    top: 'dress-shirt', shirt, collar: true, tie, print: 'none', jacket: vest, vest: true, jacketStyle: 'plain', wear: [{ kind: 'badge', y: 0.45 }],
    pantsStyle: 'slacks', denim: false, pants: 0x4a4a46, belt: 0x24201a, shoes: 0x2a2018, shoeStyle: 'dress', skirt: false,
    gloves: q.gloves ? GLOVE[q.gloves] : false, glasses: SEE[q.glasses] ? (q.glasses === 3 ? 0x0c0c0e : 0x2a2622) : false, darkLens: q.glasses === 3, glassesShape: SEE[q.glasses] || 'square',
    beard3d: beard === 'moustache' ? 'moustache' : beard === 'full' ? 'full' : undefined, beardColor: hair,
    faceOpts: { ...(q.mask === 2 ? { ears: 'none' } : {}), curl: 0, freckles: false, mole: null, ...f, beard: beard === 'stubble' ? 'stubble' : beard === 'full' ? 'full' : null },
  };
}
/** What your own hands and cuffs are painted with. */
export const handLook = (q = L) => ({ skin: SKINS[q.skin], shirt: SUITS[q.suit][1], gloves: GLOVE[q.gloves] });
