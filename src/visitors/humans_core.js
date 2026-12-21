// Baseline humans. Normal people with small human quirks.
import { human } from './registry.js';
import { briefcase, shoulderBag } from './kit.js';
import * as KIT from './kit.js';

/** Humans blink: repaint the face with closed lids for ~0.12 s every 2-5 s (only when it changes). */
export function makeBlinker(h, rng) {
  let t = rng.range(1, 4), closed = false;
  return (dt) => {
    t -= dt;
    if (t > 0) return;
    closed = !closed;
    h.face.human();
    if (closed) {
      h.face.draw((g, w) => { g.fillStyle = 'rgba(120,80,55,0.95)'; g.fillRect(w / 2 - 9, 16, 7, 3); g.fillRect(w / 2 + 2, 16, 7, 3); });
      t = 0.12;
    } else t = rng.range(2, 5);
  };
}

human({
  id: 'commuter',
  name: 'Commuter',
  build(ctx) {
    const { rng } = ctx;
    const h = ctx.makeHumanoid(ctx.outfit(rng));
    if (rng.chance(0.5)) h.torso.add(shoulderBag());
    let blinkT = rng.range(1, 4), closed = false;
    return {
      object: h.root, h, speed: rng.range(0.95, 1.25),
      update(dt, s) {
        blinkT -= dt;
        if (blinkT < 0) { // humans blink
          closed = !closed;
          if (closed) { h.face.human(); h.face.draw((g, w) => { g.fillStyle = 'rgba(70,40,30,0.9)'; g.fillRect(w / 2 - 9, 16, 18, 3); }); blinkT = 0.12; }
          else { h.face.human(); blinkT = rng.range(2, 5); }
        }
        if (s.phase === 'wait') { h.head.rotation.y = Math.sin(s.phaseT * 0.8) * 0.15; }
      },
    };
  },
});

human({
  id: 'salaryman',
  name: 'Office worker',
  build(ctx) {
    const { rng } = ctx;
    // the user's reference: rolled-sleeve beige shirt, olive tie, charcoal slacks, brown loafers
    const base = KIT.OFFICE_OUTFIT || { shirt: 0xb3ae97, pants: 0x333330, hairStyle: 'short' };
    const h = ctx.makeHumanoid(ctx.outfit(rng, { ...base, jacket: false }));
    h.holdInHand('R', briefcase());
    const blink = makeBlinker(h, rng);
    return {
      object: h.root, h, speed: 1.2,
      update(dt, s) {
        blink(dt);
        h.armR.shoulder.rotation.x *= 0.3; // heavy briefcase barely swings
        if (s.phase === 'wait') h.head.rotation.x = 0.25; // checks his watch / looks down
      },
    };
  },
});

// The kid from the reference picture: grey ringer tee, green long sleeves, baggy jeans with a chain.
import { REFERENCE_OUTFIT } from './kit.js';
human({
  id: 'night-dog',
  name: 'The kid',
  build(ctx) {
    const { rng } = ctx;
    const h = ctx.makeHumanoid({ seed: 77, height: 1.0, width: 1.02, ...REFERENCE_OUTFIT });
    let blinkT = rng.range(1, 3), closed = false;
    return {
      object: h.root, h, speed: 1.25,
      update(dt, s) {
        blinkT -= dt;
        if (blinkT < 0) {
          closed = !closed;
          h.face.human();
          if (closed) { h.face.draw((g, w) => { g.fillStyle = 'rgba(150,110,90,1)'; g.fillRect(w / 2 - 9, 16, 7, 3); g.fillRect(w / 2 + 2, 16, 7, 3); }); blinkT = 0.12; }
          else blinkT = rng.range(2, 4.5);
        }
        // hands in fists, slouching, looks around bored at the door
        h.armL.elbow.rotation.x = Math.min(h.armL.elbow.rotation.x, -0.2);
        if (s.phase === 'wait') { h.head.rotation.y = Math.sin(s.phaseT * 1.3) * 0.35; h.torso.rotation.x = 0.05; }
      },
    };
  },
});
