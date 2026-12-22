// What you look like: chosen in front of the mirror of the changing room (arrival.js) and kept on this device. Looks only, nothing here changes the game.
// player.js builds the body from outfitOf(), hands.js paints your own hands and sleeves from handLook().
import * as THREE from 'three';
const KEY = 'dlii-look';
export const SKINS = [0xe0b894, 0xd49d72, 0xc28a5e, 0xb47e55, 0x9a6844, 0x7e5236, 0x64402c];
export const HAIRS = [0x1e1a18, 0x33241a, 0x5e4028, 0x7c4226, 0xa88850, 0x96938a];
/** [vest and cap, shirt, tie, English, Spanish] */
export const SUITS = [[0x8e382e, 0x9c927c, 0x2a2420, 'WINE', 'VINO'], [0x34466e, 0x8f8c7c, 0x24283a, 'NAVY', 'AZUL'], [0x2f5a48, 0x9a947c, 0x2a241c, 'GREEN', 'VERDE'], [0x35343a, 0x7c7a72, 0x5a201c, 'BLACK', 'NEGRO'], [0x8a6a2c, 0x5c5444, 0x2c2418, 'MUSTARD', 'MOSTAZA'], [0x6e6a62, 0x3c4450, 0x201f22, 'GREY', 'GRIS']];
const CUT = { m: ['crop', 'side', 'slick', 'messy', 'curly', 'afro', 'buzz', 'long', 'balding'], w: ['bob', 'long', 'wavy', 'ponytail', 'bun', 'curly', 'braids', 'afro', 'crop'] };
const FACES = [{ age: 0.3, brow: 'flat', lid: 1, tired: true, nose: 'straight', jaw: 'square', lips: 0 }, { age: 0, brow: 'arch', lid: 0, tired: false, nose: 'button', jaw: 'round', lips: 1 }, { age: 0.12, brow: 'thick', lid: 0, tired: false, nose: 'wide', jaw: 'long', lips: 1 }, { age: 0.55, brow: 'thick', lid: 1, tired: true, nose: 'hook', jaw: 'long', lips: 0 }, { age: 0.8, brow: 'flat', lid: 1, tired: true, nose: 'wide', jaw: 'round', lips: 0 }, { age: 0.05, brow: 'thin', lid: 0, tired: false, nose: 'straight', jaw: 'long', lips: 2, freckles: true }];
const BEARDS = [null, 'stubble', 'moustache', 'full'], SEE = [false, 'square', 'round'];
/** Every row of the page: key, how many choices, its name, the name of choice i. */
export const ROWS = [
  { k: 'body', n: () => 2, name: ['BODY', 'CUERPO'], of: (i) => [['MAN', 'HOMBRE'], ['WOMAN', 'MUJER']][i] },
  { k: 'skin', n: () => SKINS.length, name: ['SKIN', 'PIEL'] },
  { k: 'face', n: () => FACES.length, name: ['FACE', 'CARA'] },
  { k: 'hair', n: () => 9, name: ['HAIR', 'PELO'] },
  { k: 'dye', n: () => HAIRS.length, name: ['HAIR COLOR', 'COLOR DE PELO'] },
  { k: 'beard', n: (L) => (L.body ? 1 : BEARDS.length), name: ['BEARD', 'BARBA'], of: (i) => [['NONE', 'SIN'], ['STUBBLE', 'DE DIAS'], ['MOUSTACHE', 'BIGOTE'], ['FULL', 'COMPLETA']][i] },
  { k: 'glasses', n: () => SEE.length, name: ['GLASSES', 'LENTES'], of: (i) => [['NONE', 'SIN'], ['SQUARE', 'CUADRADOS'], ['ROUND', 'REDONDOS']][i] },
  { k: 'hat', n: () => 3, name: ['HAT', 'GORRA'], of: (i) => [['BELLHOP', 'BOTONES'], ['CAP', 'CACHUCHA'], ['NONE', 'SIN']][i] },
  { k: 'suit', n: () => SUITS.length, name: ['UNIFORM', 'UNIFORME'], of: (i) => SUITS[i].slice(3) },
  { k: 'gloves', n: () => 2, name: ['GLOVES', 'GUANTES'], of: (i) => [['NONE', 'SIN'], ['WHITE', 'BLANCOS']][i] },
];
const DEFAULT = { body: 0, skin: 2, face: 0, hair: 0, dye: 1, beard: 1, glasses: 0, hat: 0, suit: 0, gloves: 0 };
function clean(o) { const L = { ...DEFAULT }; for (const r of ROWS) { const v = o && o[r.k]; if (Number.isInteger(v) && v >= 0 && v < r.n(L)) L[r.k] = v; } if (L.body) L.beard = 0; return L; }
let L = (() => { try { return clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return { ...DEFAULT }; } })(), v = 0; const ears = [];
const saved = () => { v++; try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* storage unavailable */ } for (const f of ears) f(); };
export const look = {
  get version() { return v; }, get now() { return { ...L }; },
  onChange(f) { ears.push(f); },
  set(o) { L = clean({ ...L, ...o }); saved(); },
  step(k, d = 1) { const r = ROWS.find((q) => q.k === k), n = r.n(L); look.set({ [k]: (L[k] + d + n) % n }); },
  random(rnd = Math.random) { const o = {}; for (const r of ROWS) o[r.k] = Math.floor(rnd() * r.n(o)); L = clean(o); saved(); },
};
/** The little round hat of a hotel porter, over whatever hair there is. */
const pillbox = (col) => (c) => {
  const B = c.B, T = new THREE.Matrix4().makeRotationX(-0.13).setPosition(0, 0.251, -0.004), put = (r0, r1, h, y, hex) => { B.color(new THREE.Color(hex)); B.geo(new THREE.CylinderGeometry(r0, r1, h, 12).translate(0, y, 0).applyMatrix4(T), 0, 0, 0); };
  B.tile = 'flat'; put(0.078, 0.084, 0.062, 0.0, col); put(0.0865, 0.0865, 0.012, -0.024, 0xc0a050); put(0.0795, 0.0795, 0.006, 0.026, 0xc0a050); put(0.011, 0.011, 0.012, 0.034, 0xc0a050);
};
/** makeHumanoid() options. */
export function outfitOf(q = L) {
  const [vest, shirt, tie] = SUITS[q.suit], w = !!q.body, f = FACES[q.face], hair = HAIRS[q.dye], beard = w ? null : BEARDS[q.beard];
  return {
    seed: 4131 + q.face * 17, female: w, height: w ? 0.97 : 1, width: w ? 0.97 : 1.04, skin: SKINS[q.skin], hair, hairStyle: q.hat === 1 ? 'cap' : CUT[w ? 'w' : 'm'][q.hair], capColor: vest, capBadge: 0xc0a050, headExtra: q.hat === 0 ? pillbox(vest) : null,
    top: 'dress-shirt', shirt, collar: true, tie, print: 'none', jacket: vest, vest: true, jacketStyle: 'plain', wear: [{ kind: 'badge', y: 0.45 }],
    pantsStyle: 'slacks', denim: false, pants: 0x4a4a46, belt: 0x24201a, shoes: 0x2a2018, shoeStyle: 'dress', skirt: false,
    gloves: q.gloves ? 0xc8c4b4 : false, glasses: SEE[q.glasses] ? 0x2a2622 : false, glassesShape: SEE[q.glasses] || 'square',
    beard3d: beard === 'moustache' ? 'moustache' : beard === 'full' ? 'full' : undefined, beardColor: hair,
    faceOpts: { curl: 0, freckles: false, mole: null, ...f, beard: beard === 'stubble' ? 'stubble' : beard === 'full' ? 'full' : null },
  };
}
/** What your own hands and cuffs are painted with. */
export const handLook = (q = L) => ({ skin: SKINS[q.skin], shirt: SUITS[q.suit][1], gloves: !!q.gloves });
