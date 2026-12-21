// Shared helpers for building visitors.
import * as THREE from 'three';
import { makeHumanoid, walkCycle, idlePose, drawHumanFace } from '../humanoid.js';
import { mat, flat, canvasTex } from '../psx.js';
import { audio } from '../audio.js';

const SKINS = [0xc9a48c, 0xb89a86, 0xa47e66, 0x8d6650, 0xd8b8a0, 0x7a5642, 0xbfa08a];
const HAIRS = [0x141010, 0x231a14, 0x3a2a1e, 0x5a4636, 0x6b6560, 0x1a1a1f];
const SHIRTS = [0xd8d4cc, 0x6b6b70, 0x3e4a5c, 0x5a2e2a, 0x2f3d33, 0x8a8170, 0x4a4552, 0x1e2228];
const PANTS = [0x2f3340, 0x2a2724, 0x3d3a35, 0x1c1f26, 0x4a4a4a, 0x3a3328];
const JACKETS = [0x4a3328, 0x2b2f38, 0x3c3c3a, 0x55483a, 0x1f2a24, 0x5d2b22, false, false];

/** Random but believable person. */
export function outfit(rng, extra = {}) {
  const female = rng.chance(0.5);
  return {
    seed: rng.int(1, 99999),
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIRS),
    hairStyle: female ? rng.pick(['bob', 'long', 'long']) : rng.pick(['short', 'short', 'bald', 'cap']),
    shirt: rng.pick(SHIRTS),
    pants: rng.pick(PANTS),
    jacket: rng.pick(JACKETS),
    skirt: female && rng.chance(0.4) ? rng.pick([0x3a2a2a, 0x2a2a3a, 0x4a4040]) : false,
    height: female ? rng.range(0.92, 1.0) : rng.range(0.97, 1.07),
    width: rng.range(0.94, 1.08),
    ...extra,
  };
}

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
