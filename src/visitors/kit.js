// Shared helpers for building visitors.
import * as THREE from 'three';
import { makeHumanoid, walkCycle, idlePose, drawHumanFace } from '../humanoid.js';
import { mat, flat, canvasTex, PAL } from '../psx.js';
import { audio } from '../audio.js';

// Warm stylised skin range built around PAL.skin (#c28a5e / light #d49d72 / shadow #6b442d), still varied.
const SKINS = [0xc28a5e, 0xd49d72, 0xb47e55, 0xc99470, 0x9a6844, 0x7e5236, 0xa87250, 0xd0a07c];
const HAIRS = [0x241c16, 0x2e231a, 0x3c2c20, 0x4a3828, 0x5a4430, 0x5e5a50, 0x2a2622, 0x6e5a3a];
// Matte, desaturated clothing family (makeClothing() pulls anything else into it too).
const TEE = [0x8e8c80, 0x75776c, 0xb3ae97, 0x3a3b36, 0x6a3c30, 0x4a5258, 0x5c6248, 0x7a4a3a, 0x48485a, 0xa09a7e];
const UNDER = [PAL.olive, 0x3c4a34, 0x2e3238, 0x333330, 0x56302a, 0x6a6a60, 0x3a4248];
const RINGER = [0x7a3a34, 0x6a2e2a, 0x34405a, 0x333330, 0xb3ae97, 0x3c4a34];   // brick / oxblood / slate...
const HOODIE = [0x34405a, 0x3a3b36, 0x6b6b62, 0x5a3a30, 0x3e4a3a, 0x8a8170];
const SWEATER = [0x5a4a3a, 0x48485a, 0x63362e, 0x8a8170, 0x3a4a3c, 0x9a8e6e];
const DRESS = [PAL.beige, 0xa9aea0, 0xbab49c, 0x97a0a0];
const PRINT_INK = [PAL.ink, PAL.bone, 0x8a3a30, 0xa8904a, 0x3a3e5a];
const DENIM = [0x4f5d6e, 0x5c6a78, 0x434f60, 0x6a7684, 0x38414e, 0x707a86]; // dull grey-blue
const SLACKS = [PAL.charcoal, 0x3d3a35, 0x2e3034, 0x4a4a44, 0x3e3628, 0x34342e];
const JACKET = { leather: [0x2a2420, 0x34261c, 0x3e2c20], denim: [0x434f60, 0x5c6a78], work: [0x5a4c3a, 0x4a3c2c, 0x3e4434, 0x665436], plain: [0x34383c, 0x3e3e3a, 0x4a3a2e, 0x2e3a30] };
const SKIRTS = [0x4a3634, 0x34384a, 0x4e4644, 0x3a4636, 0x2e2e32];
const SHOES = [0x2a2620, 0x241e18, PAL.shoeBrown, 0xa8a492, 0x3a4250];

/** Random but believable person in the game's muted palette. `extra` overrides anything. */
export function outfit(rng, extra = {}) {
  const female = rng.chance(0.5);
  const top = rng.pick(['tee', 'tee', 'tee-long', 'tee-long', 'hoodie', 'sweater', 'dress-shirt', 'office']);
  if (top === 'office') { // the reference office worker, with small variations
    return {
      ...OFFICE_OUTFIT,
      seed: rng.int(1, 99999), female,
      skin: rng.pick(SKINS), hair: rng.pick(HAIRS),
      hairStyle: female ? rng.pick(['bob', 'ponytail']) : rng.pick(['short', 'swoop', 'swoop']),
      shirt: rng.pick(DRESS),
      tie: female ? false : rng.pick([PAL.olive, PAL.olive, 0x5a3a30, 0x34405a]),
      height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
      width: rng.range(0.94, 1.06),
      ...extra,
    };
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
    jacketStyle = top === 'dress-shirt' ? 'plain' : rng.pick(['leather', 'denim', 'work', 'plain']);
    jacket = rng.pick(JACKET[jacketStyle]);
  }
  const darkTop = (shirt & 0xff) + ((shirt >> 8) & 0xff) + ((shirt >> 16) & 0xff) < 300;
  return {
    seed: rng.int(1, 99999),
    female,
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIRS),
    hairStyle: female ? rng.pick(['bob', 'long', 'long', 'ponytail']) : rng.pick(['short', 'swoop', 'swoop', 'buzz', 'bald', 'cap']),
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
    skirt,
    height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
    width: rng.range(0.94, 1.08),
    ...extra,
  };
}

/** The user's reference office worker: beige rolled-sleeve shirt, olive tie, charcoal pleated slacks,
 *  two-tone brown loafers. */
export const OFFICE_OUTFIT = {
  top: 'dress-shirt', shirt: PAL.beige, rolledSleeves: true, sleeves: 'rolled', collar: true, tie: PAL.olive, print: 'none',
  pantsStyle: 'slacks', denim: false, pants: PAL.charcoal, belt: 0x24201a,
  shoes: PAL.shoeBrown, shoeStyle: 'dress', jacket: false, skirt: false,
  hairStyle: 'swoop', hair: 0x2e231a, skin: PAL.skin,
};

/** The night-dog kid (earlier reference), recoloured into the muted palette: grey ringer tee with a print,
 *  olive undershirt, dull grey-blue baggy jeans, chain, dark boots. */
export const REFERENCE_OUTFIT = {
  top: 'tee-long', shirt: 0x8e8c80, print: 'logo', printText: 'NIGHT DOG', printColor: PAL.ink, ringer: 0x7a3a34,
  undershirt: 0x3c4a34, pantsStyle: 'baggy', denim: true, pants: 0x5c6a78, chain: true, shoes: 0x2a2620, shoeStyle: 'boot',
  hairStyle: 'swoop', hair: 0x5a4430, skin: 0xd49d72,
};

export function makeCtx(rng) {
  return { THREE, rng, makeHumanoid, walkCycle, idlePose, drawHumanFace, outfit, mat, flat, canvasTex, audio };
}

/** Simple prop helpers */
export function briefcase(color = 0x3e2a1c) {
  // handle at the origin (it sits in the fist), case hanging below it, long side running front-to-back
  const g = new THREE.Group();
  const m = mat({ color });
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.08), m); b.position.y = -0.155; g.add(b);
  const dark = mat({ color: 0x2a1c12 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.022), dark); g.add(bar);
  for (const x of [-0.05, 0.05]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.03, 0.02), dark); post.position.set(x, -0.022, 0); g.add(post); }
  const latch = mat({ color: 0x8a7a4a, metal: true });
  for (const x of [-0.1, 0.1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.084), latch); l.position.set(x, -0.05, 0); g.add(l); }
  return g;
}
export function shoulderBag(color = 0x4a3c2e) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.08), mat({ color }));
  b.position.set(0.22, -0.05, 0.08);
  return b;
}
