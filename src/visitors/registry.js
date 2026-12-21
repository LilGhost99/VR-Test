// Visitor registry + the contract every human / monster follows.
//
// A visitor definition:
//   {
//     id: 'unique-id',
//     name: 'The Smiler',          // shown on the death screen
//     difficulty: 1 | 2 | 3,       // 1 = obvious, 3 = very subtle (monsters only)
//     hint: 'Its smile never moved.', // shown on death screen: what should have tipped you off
//     light: 'blank',              // optional, reaction to the flashlight (see flashlight.js): 'squint' | 'hand' | 'flinch' |
//                                  //   'late' | 'blank' | 'shine' (eyes reflect) | 'hate' (freezes while lit, hurries when not)
//     build(ctx) => instance
//   }
//
// ctx (passed to build):
//   THREE, rng (seeded: rng(), rng.range(a,b), rng.int(a,b), rng.pick(arr), rng.chance(p)),
//   makeHumanoid(opts), walkCycle(h, phase, amt, o), idlePose(h, t, amt), drawHumanFace(g,w,h,o),
//   outfit(rng) -> random realistic humanoid opts, mat(opts), flat(opts), canvasTex(w,h,draw), audio
//
// instance returned by build:
//   {
//     object: THREE.Object3D,   // REQUIRED. Root on the floor, front facing +Z (toward the player).
//     h: humanoid,              // optional, enables default walk animation + jumpscare head placement
//     speed: 1.1,               // m/s while approaching (default 1.1)
//     waitTime: 2.5,            // seconds it stands at the door before stepping in
//     gait: 'default'|'custom', // 'custom' = you animate limbs yourself in update()
//     ownsTransform: false,     // true = engine will NOT set object.position.x / rotation.y
//     update(dt, s) {},         // every frame. s = { t, phase, phaseT, z, dist, walkPhase, moving, player (Vector3 head pos, world), cam,
//                           //   lit (0..1: the player's flashlight is on its face), dark (the power is out on this floor) }
//     onPhase(phase, s) {},     // 'approach' | 'wait' | 'enter' | 'rejected' | 'inside' | 'jumpscare' | 'leaving'
//     step(s) {},               // optional custom footstep sound (called on each footfall)
//   }
//
// World layout: player head ~ (0, 1.6, 0.3). Elevator door plane z = -1.0, opening x in [-0.55, 0.55].
// Visitors spawn around z = -19 and stop at z = -1.75 to wait. Corridor is 2.4 m wide, ~2.8 m tall.

export const MONSTERS = [];
export const HUMANS = [];

export function monster(def) { MONSTERS.push({ kind: 'monster', difficulty: 2, ...def }); }
export function human(def) { HUMANS.push({ kind: 'human', ...def }); }
