// Shared helpers for building visitors.
import * as THREE from 'three';
import { makeHumanoid, walkCycle, idlePose, drawHumanFace } from '../humanoid.js';
import { mat, flat, canvasTex } from '../psx.js';
import { audio } from '../audio.js';

const SKINS = [0xc9a48c, 0xb89a86, 0xa47e66, 0x8d6650, 0xd8b8a0, 0x7a5642, 0xbfa08a, 0xe0c2a8];
const HAIRS = [0x141010, 0x231a14, 0x3a2a1e, 0x5a4636, 0x6b4a2a, 0x6b6560, 0x1a1a1f, 0x8a6a3a];
// early-2000s clothing palettes
const TEE = [0x9a9a96, 0x7d7f80, 0xd8d4cc, 0x2a2c30, 0x5a2e2a, 0x3e4a5c, 0x6b7a4a, 0x8a3a30, 0x3a3a52, 0xb8a888];
const UNDER = [0x3a5a32, 0x2f4a2a, 0x22263a, 0x1c1c1e, 0x5a1e22, 0x6a6a6a, 0x2a3a4a];
const RINGER = [0x9a2a3a, 0x7a1e28, 0x22305a, 0x1c1c1e, 0xd8d4cc, 0x3a5a32];
const HOODIE = [0x22305a, 0x2a2c30, 0x6b6b70, 0x5a2e2a, 0x3a4a3a, 0x8a8170];
const SWEATER = [0x5a4a3a, 0x3a3a52, 0x6a2a2a, 0x8a8170, 0x2f3d33, 0xa89a78];
const DRESS = [0xd8d4cc, 0xc8d0dc, 0xe0dcc8, 0x9aa8b8];
const PRINT_INK = [0x1a1a1a, 0xd8d0c0, 0xb02a2a, 0xd8b040, 0x2a2a6a];
const DENIM = [0x4a6390, 0x5a74a0, 0x3a4f78, 0x6a84b0, 0x2c3a5a, 0x7890b8];
const SLACKS = [0x2a2724, 0x3d3a35, 0x1c1f26, 0x4a4a4a, 0x3a3328, 0x2b2b30];
const JACKET = { leather: [0x1c1a18, 0x2a1c14, 0x3a2418], denim: [0x3a4f78, 0x5a74a0], work: [0x55483a, 0x4a3a28, 0x3a4030, 0x6a5232], plain: [0x2b2f38, 0x3c3c3a, 0x4a3328, 0x1f2a24] };
const SKIRTS = [0x3a2a2a, 0x2a2a3a, 0x4a4040, 0x2a3a2a, 0x1c1c22];

/** Random but believable early-2000s person. `extra` overrides anything. */
export function outfit(rng, extra = {}) {
  const female = rng.chance(0.5);
  const top = rng.pick(['tee', 'tee', 'tee-long', 'tee-long', 'hoodie', 'sweater', 'dress-shirt']);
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
    printColor: darkTop ? rng.pick([0xd8d0c0, 0xd8b040, 0xb02a2a]) : rng.pick(PRINT_INK),
    ringer: (top === 'tee' || top === 'tee-long') && rng.chance(0.45) ? rng.pick(RINGER) : null,
    undershirt: top === 'tee-long' ? rng.pick(UNDER) : undefined,
    jacket, jacketStyle,
    pantsStyle, denim,
    pants: denim ? rng.pick(DENIM) : rng.pick(SLACKS),
    chain: denim && rng.chance(0.25),
    belt: rng.pick([0x1c1612, 0x3a2414, 0x101010]),
    shoes: rng.pick([0x1a1714, 0x101010, 0x3a2a1e, 0xb8b4aa, 0x2a3a5a]),
    shoeStyle: pantsStyle === 'slacks' ? rng.pick(['dress', 'sneaker']) : rng.pick(['sneaker', 'sneaker', 'boot']),
    skirt,
    height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
    width: rng.range(0.94, 1.08),
    ...extra,
  };
}

/** The reference look: grey ringer tee with a print, green undershirt, baggy jeans, chain, black shoes. */
export const REFERENCE_OUTFIT = {
  top: 'tee-long', shirt: 0x9a9a96, print: 'logo', printText: 'NIGHT DOG', printColor: 0x1a1a1a, ringer: 0x9a2a3a,
  undershirt: 0x3a5a32, pantsStyle: 'baggy', denim: true, pants: 0x5a74a0, chain: true, shoes: 0x101010, shoeStyle: 'boot',
  hairStyle: 'swoop', hair: 0x6b4a2a, skin: 0xd8b8a0,
};

export function makeCtx(rng) {
  return { THREE, rng, makeHumanoid, walkCycle, idlePose, drawHumanFace, outfit, mat, flat, canvasTex, audio };
}

/** Simple prop helpers */
export function briefcase(color = 0x3a2618) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.08), mat({ color }));
  b.position.y = -0.12; g.add(b);
  return g;
}
export function shoulderBag(color = 0x4a3a2c) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.08), mat({ color }));
  b.position.set(0.22, -0.05, 0.08);
  return b;
}
