// Shared helpers for building visitors.
import * as THREE from 'three';
import { makeHumanoid, walkCycle, idlePose, drawHumanFace } from '../humanoid.js';
import { mat, flat, canvasTex, PAL } from '../psx.js';
import { audio } from '../audio.js';
import { propMesh } from '../style/wear.js';
import { chatter } from '../style/face.js';

// Warm stylised skin range built around PAL.skin (#c28a5e / light #d49d72 / shadow #6b442d), pale to deep.
const SKINS = [0xc28a5e, 0xd49d72, 0xb47e55, 0xdcae88, 0xc99470, 0x9a6844, 0x7e5236, 0xa87250, 0xd0a07c, 0x64402c, 0x8a5a3a, 0xe0b894];
// natural hair: near-black, dark / mid brown, chestnut, auburn, sandy, blond; greys for the older ones
const HAIRS = [0x2e2722, 0x3a2a20, 0x4a3424, 0x5e4028, 0x6e4426, 0x7c4226, 0x8a6a40, 0xa88850];
const DARK_HAIRS = [0x2a2420, 0x332822, 0x40302a], GREYS = [0x7a776c, 0x96938a, 0xaeaca0, 0x5e5a52];
const HAIR_M = ['crop', 'crop', 'side', 'side', 'messy', 'messy', 'slick', 'buzz', 'receding', 'curly'];
const HAIR_F = ['bob', 'long', 'long', 'wavy', 'wavy', 'ponytail', 'ponytail', 'bun', 'curly', 'braids'];
const lumOf = (h) => ((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.59 + (h & 255) * 0.11;
/** Skin, hair, age, glasses: what a person looks like whatever they wear. */
function person(rng, female) {
  const skin = rng.pick(SKINS), deep = lumOf(skin) < 105;
  const age = rng.pick([0, 0, 0, 0.1, 0.25, 0.35, 0.5, 0.75]);
  let hairStyle = rng.pick(female ? HAIR_F : HAIR_M);
  if (deep && rng.chance(0.55)) hairStyle = rng.pick(female ? ['afro', 'curly', 'bun', 'braids'] : ['buzz', 'afro', 'buzz', 'curly']);
  if (!female && age > 0.4 && rng.chance(0.6)) hairStyle = rng.pick(['balding', 'receding', 'slick']);
  if (female && age > 0.4 && rng.chance(0.5)) hairStyle = rng.pick(['bob', 'bun']);
  const hair = age > 0.6 || (age > 0.4 && rng.chance(0.5)) ? rng.pick(GREYS) : rng.pick(deep ? DARK_HAIRS : HAIRS);
  return { skin, hair, hairStyle, faceOpts: { age }, glasses: rng.chance(0.08 + age * 0.35) ? rng.pick([0x2a2622, 0x4a3424, 0x6a6a60]) : false, glassesShape: rng.pick(['square', 'round']), hairBand: rng.pick([0x5a3a34, 0x34405a, 0x8a8468, 0x3c4a34]) };
}
/** A cap, beanie or raised hood for some. */
function headwear(rng, female, top) {
  if (top === 'hoodie' && rng.chance(0.25)) return { hairStyle: 'hood' };
  if (rng.chance(0.1)) return { hairStyle: female ? 'beanie' : rng.pick(['cap', 'cap', 'beanie']), capColor: rng.pick([0x33372c, 0x5a3a30, 0x3a4250, 0x6a6452, 0x44443e]) };
  return {};
}
/** Something worn over the clothes, now and then. */
function extras(rng, jacket) {
  const r = rng();
  if (r < 0.2) return [{ kind: 'messenger', color: rng.pick([0x4a3426, 0x3e4636, 0x3a3a3c, 0x5a4632]) }];
  if (r < 0.28) return ['headphones'];
  if (r < 0.36 && !jacket) return [{ kind: 'lanyard', color: rng.pick([0x34405a, 0x6a2e2a, 0x3c4a34]) }];
  return null;
}
// Matte, desaturated clothing family (makeClothing() pulls anything else into it too).
const TEE = [0x8e8c80, 0x75776c, 0xb3ae97, 0x3a3b36, 0x6a3c30, 0x4a5258, 0x5c6248, 0x7a4a3a, 0x48485a, 0xa09a7e];
const UNDER = [PAL.olive, 0x3c4a34, 0x2e3238, 0x333330, 0x56302a, 0x6a6a60, 0x3a4248];
const RINGER = [0x7a3a34, 0x6a2e2a, 0x34405a, 0x333330, 0xb3ae97, 0x3c4a34];   // brick / oxblood / slate...
const HOODIE = [0x34405a, 0x3a3b36, 0x6b6b62, 0x5a3a30, 0x3e4a3a, 0x8a8170];
const SWEATER = [0x5a4a3a, 0x48485a, 0x63362e, 0x8a8170, 0x3a4a3c, 0x9a8e6e];
const DRESS = [PAL.beige, 0xa9aea0, 0xbab49c, 0x97a0a0, 0xc0a89c, 0x8c9cae, 0xb8a878];
const CHECKED = [[0x8a3a30, 0x22242c], [0x3a5a4a, 0x1e2430], [0x34507a, 0xb0aa94], [0xa8904a, 0x5a3426], [0x6a4a3a, 0xb0a070], [0x9a9684, 0x7a3a30]]; // plaid: cloth, bars
const BLOUSE = [[0xc0b8a0, 'flowers', 0x8a3a3a], [0x3a4a62, 'dots', 0xc8c2ac], [0x7a3038, 'dots', 0xc8bc9c], [0x4a6a5c, 'flowers', 0xc8a05a], [0xb8b4a4, 'stripes', 0x3a5a78], [0xa8603a, 'flowers', 0xd8c89a]];
const POLO = [0x7a3830, 0x34506a, 0x4a6248, 0xb09a5a, 0x5a4a62, 0xa8a490];
const PRINT_INK = [PAL.ink, PAL.bone, 0x8a3a30, 0xa8904a, 0x3a3e5a];
const DENIM = [0x4f5d78, 0x54688a, 0x43506a, 0x62789a, 0x343e54, 0x6a82a4, 0x363a4c]; // dull blue, and black
const SLACKS = [PAL.charcoal, 0x3d3a35, 0x2e3034, 0x4a4a44, 0x3e3628, 0x34342e];
const JACKET = { leather: [0x2a2420, 0x34261c, 0x3e2c20], denim: [0x434f60, 0x5c6a78], work: [0x5a4c3a, 0x6a5434, 0x3e4a34, 0x665436], plain: [0x44484c, 0x5a4a38, 0x5e4c3a, 0x3e4a3e], blazer: [0x2e3a52, 0x34383c, 0x4a2e30, 0x5a5444], knit: [0x6a3a30, 0x4a5a44, 0x7a6640, 0x44506a] };
const SKIRTS = [0x5a3634, 0x34405a, 0x6a5a44, 0x3a5040, 0x2e2e32, 0x7a5a34];
const SHOES = [0x2a2620, 0x241e18, PAL.shoeBrown, 0xa8a492, 0x3a4250];

/** Random but believable person in the game's muted palette. `extra` overrides anything. */
export function outfit(rng, extra = {}) {
  const female = rng.chance(0.5);
  const who = person(rng, female);
  const top = rng.pick(['tee', 'tee', 'tee-long', 'tee-long', 'hoodie', 'sweater', 'dress-shirt', 'office', 'plaid', 'nice', 'polo']);
  if (top === 'office') { // the reference office worker, with small variations
    return {
      ...OFFICE_OUTFIT,
      seed: rng.int(1, 99999), female,
      ...who, wear: rng.chance(0.3) ? ['lanyard'] : rng.chance(0.4) ? ['pens'] : null, watch: rng.chance(0.5),
      shirt: rng.pick(DRESS),
      tie: female ? false : rng.pick([PAL.olive, PAL.olive, 0x5a3a30, 0x34405a]),
      height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
      width: rng.range(0.94, 1.06),
      ...fit(extra),
    };
  }
  if (top === 'plaid' || top === 'nice' || top === 'polo') { // the ordinary clothes of the street: a checked shirt, a guayabera or a blouse, a polo
    const [shirt, pattern, patternColor] = top === 'plaid' ? (([a, b]) => [a, 'plaid', b])(rng.pick(CHECKED)) : top === 'polo' ? [rng.pick(POLO), 'none', 0] : female ? rng.pick(BLOUSE) : [rng.pick([0xc4beaa, 0xb8c0b8, 0xc0b094, 0x9ab0b8]), 'none', 0];
    const guay = top === 'nice' && !female, skirt = female && rng.chance(0.5) ? rng.pick(SKIRTS) : false, jeans = !guay && rng.chance(0.55), coat = top !== 'polo' && !guay && rng.chance(0.3) ? rng.pick(top === 'plaid' ? ['denim', 'work', 'leather'] : ['knit', 'blazer']) : null;
    return { seed: rng.int(1, 99999), female, ...who, ...headwear(rng, female, top), wear: extras(rng, !!coat), watch: rng.chance(0.35), top: top === 'polo' ? 'polo' : 'dress-shirt', shirt, pattern, patternColor, guayabera: guay, untucked: top === 'plaid' ? rng.chance(0.6) : undefined, print: 'none', tie: false,
      rolledSleeves: top === 'plaid' && !coat && rng.chance(0.6), sleeves: guay && rng.chance(0.6) ? 'short' : undefined, jacket: coat ? rng.pick(JACKET[coat]) : false, jacketStyle: coat || undefined, pantsStyle: jeans ? 'jeans' : 'slacks', denim: jeans, pants: jeans ? rng.pick(DENIM) : rng.pick(SLACKS), pantsPattern: !jeans && rng.chance(0.25) ? 'check' : 'none', belt: rng.pick([0x2a2018, 0x5a3a22, 0x24201a]),
      shoes: jeans ? rng.pick(SHOES) : rng.pick([PAL.shoeBrown, 0x2a2620, 0x5a3a22]), shoeStyle: jeans ? rng.pick(['sneaker', 'boot']) : 'dress', skirt, skirtPattern: skirt && top !== 'plaid' && pattern === 'none' && rng.chance(0.5) ? 'plaid' : 'none', socks: skirt ? rng.pick([null, 0x3a3436, 0x4a463e, 0x8e8c80]) : null, sockHigh: rng.chance(0.6),
      height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07), width: rng.range(0.94, 1.08), ...fit(extra) };
  }
  const shirt = top === 'hoodie' ? rng.pick(HOODIE) : top === 'sweater' ? rng.pick(SWEATER)
    : top === 'dress-shirt' ? rng.pick(DRESS) : rng.pick(TEE);
  const printable = top === 'tee' || top === 'tee-long' || top === 'hoodie';
  const print = printable ? rng.pick(['logo', 'logo', 'text', 'skull', 'stripe', 'none', 'target']) : (top === 'sweater' && rng.chance(0.3) ? 'stripe' : 'none');
  const skirt = female && rng.chance(0.35) ? rng.pick(SKIRTS) : false;
  const pantsStyle = rng.pick(['jeans', 'jeans', 'baggy', 'slacks']);
  const denim = pantsStyle === 'jeans' || pantsStyle === 'baggy';
  let jacket = false, jacketStyle;
  if (rng.chance(top === 'dress-shirt' ? 0.6 : 0.25)) {
    jacketStyle = top === 'dress-shirt' ? rng.pick(['plain', 'blazer', 'knit']) : rng.pick(['leather', 'denim', 'work']);
    jacket = rng.pick(JACKET[jacketStyle]);
  }
  const darkTop = (shirt & 0xff) + ((shirt >> 8) & 0xff) + ((shirt >> 16) & 0xff) < 300;
  return {
    seed: rng.int(1, 99999),
    female,
    ...who, ...headwear(rng, female, top), wear: extras(rng, jacket), watch: rng.chance(0.3),
    top, shirt, print,
    printColor: darkTop ? rng.pick([PAL.bone, 0xa8904a, 0x8a3a30]) : rng.pick(PRINT_INK),
    ringer: (top === 'tee' || top === 'tee-long') && rng.chance(0.45) ? rng.pick(RINGER) : null,
    undershirt: top === 'tee-long' ? rng.pick(UNDER) : undefined,
    rolledSleeves: top === 'dress-shirt' && !jacket && rng.chance(0.6),
    tie: top === 'dress-shirt' && !female && rng.chance(0.6) ? rng.pick([PAL.olive, 0x5a3a30, 0x34405a]) : false,
    jacket, jacketStyle,
    pantsStyle, denim,
    pants: denim ? rng.pick(DENIM) : rng.pick(SLACKS),
    chain: denim && rng.chance(0.25),
    belt: rng.pick([0x2a2018, 0x3e2a1c, 0x24201a]),
    shoes: pantsStyle === 'slacks' ? rng.pick([PAL.shoeBrown, 0x2a2620, 0x3a2a1e]) : rng.pick(SHOES),
    shoeStyle: pantsStyle === 'slacks' ? rng.pick(['dress', 'dress', 'sneaker']) : rng.pick(['sneaker', 'sneaker', 'boot']),
    skirt, socks: skirt ? rng.pick([null, 0x3a3436, 0x4a463e, 0x6a6a60]) : null, sockHigh: rng.chance(0.6),
    height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
    width: rng.range(0.94, 1.08),
    ...fit(extra),
  };
}
/** Overrides from a visitor: a forced bald head is one that gets taken apart or hidden, so nothing is put on it. */
const PLAIN = { pattern: 'none', guayabera: false, untucked: undefined };
const fit = (extra) => ({ ...(extra.shirt != null || extra.top ? PLAIN : {}), ...(extra.hairStyle === 'bald' ? { glasses: false, wear: null } : {}), ...extra }); // (a shirt of its own comes without the pattern of another)

/** The user's reference office worker: beige rolled-sleeve shirt, olive tie, charcoal pleated slacks,
 *  two-tone brown loafers. */
export const OFFICE_OUTFIT = {
  top: 'dress-shirt', shirt: PAL.beige, rolledSleeves: true, sleeves: 'rolled', collar: true, tie: PAL.olive, print: 'none', pattern: 'none', guayabera: false, untucked: false, pantsPattern: 'none', skirtPattern: 'none',
  pantsStyle: 'slacks', denim: false, pants: PAL.charcoal, belt: 0x24201a,
  shoes: PAL.shoeBrown, shoeStyle: 'dress', jacket: false, skirt: false,
  hairStyle: 'swoop', hair: 0x4a3424, skin: PAL.skin,
};

/** The night-dog kid (earlier reference), recoloured into the muted palette: grey ringer tee with a print,
 *  olive undershirt, dull grey-blue baggy jeans, chain, dark boots. */
export const REFERENCE_OUTFIT = {
  top: 'tee-long', shirt: 0x8e8c80, print: 'logo', printText: 'NIGHT DOG', printColor: PAL.ink, ringer: 0x7a3a34,
  undershirt: 0x3c4a34, pantsStyle: 'baggy', denim: true, pants: 0x5c6a78, chain: true, shoes: 0x2a2620, shoeStyle: 'boot',
  hairStyle: 'messy', hair: 0x8a6a40, skin: 0xd49d72,
};

/**
 * A living human face: blinks, glances aside now and then, lifts its brows, holds a mood. Repaints only on a change.
 * Stops dead when the face is frozen (an impostor's tell, a body) or locked (something else is painting it).
 */
export function faceLife(h, rng, { half = false, mood = null, glances = 1 } = {}) {
  const f = h.face; f.traits.half = half;
  let blinkT = rng.range(1, 4), closed = false, lookT = rng.range(2, 6), look = 0, browT = rng.range(4, 10), brow = false, base = mood, dirty = !!(half || mood);
  const paint = () => { dirty = false; f.human({ blink: closed, look, mood: brow && !base ? 'raise' : base }); };
  return {
    setMood(m) { m = m === 'normal' ? mood : m; if (m !== base) { base = m; dirty = true; } },
    update(dt) {
      if (f.locked) return;
      if (chatter(f, dt)) dirty = true; // (everybody's mouth moves, whoever they are)
      if (f.frozen) { if (closed || dirty) { closed = false; paint(); } return; } // never freeze mid-blink
      blinkT -= dt;
      if (blinkT <= 0) { closed = !closed; blinkT = closed ? 0.12 : rng.range(2, 5); dirty = true; }
      lookT -= dt;
      if (lookT <= 0) { look = look || !glances ? 0 : rng.chance(0.5) ? 1 : -1; lookT = look ? rng.range(0.4, 1.3) : rng.range(2.5, 7) / Math.max(0.2, glances); dirty = true; }
      browT -= dt;
      if (browT <= 0) { brow = !brow; browT = brow ? rng.range(0.35, 0.8) : rng.range(5, 12); if (!base) dirty = true; }
      if (dirty) paint();
    },
  };
}

export function makeCtx(rng) {
  return { THREE, rng, makeHumanoid, walkCycle, idlePose, drawHumanFace, outfit, mat, flat, canvasTex, audio };
}

/** Simple prop helpers */
export function briefcase(color = 0x3e2a1c) {
  // handle at the origin (it sits in the fist), case hanging below it, long side running front-to-back
  const dark = 0x2a1c12, brass = 0x8a7a4a, seam = new THREE.Color(color).multiplyScalar(0.75).getHex();
  return propMesh([[[0.34, 0.24, 0.08], color, 0, -0.155, 0], [[0.346, 0.012, 0.086], seam, 0, -0.095, 0], [[0.11, 0.018, 0.022], dark],
    ...[-0.05, 0.05].map((x) => [[0.016, 0.03, 0.02], dark, x, -0.022, 0]), ...[-0.1, 0.1].map((x) => [[0.03, 0.022, 0.088], brass, x, -0.09, 0]),
    ...[-1, 1].flatMap((s) => [[[0.03, 0.03, 0.084], seam, s * 0.157, -0.262, 0], [[0.03, 0.03, 0.084], seam, s * 0.157, -0.048, 0]])]);
}
export function shoulderBag(color = 0x4a3c2e) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.08), mat({ color }));
  b.position.set(0.22, -0.05, 0.08);
  return b;
}
