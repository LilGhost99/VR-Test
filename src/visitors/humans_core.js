// Baseline humans. Normal people with small human quirks.
import { human } from './registry.js';
import { briefcase, shoulderBag } from './kit.js';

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
    const h = ctx.makeHumanoid(ctx.outfit(rng, { shirt: 0xd8d4cc, jacket: 0x2b2b30, pants: 0x2b2b30, hairStyle: 'short' }));
    const tie = new ctx.THREE.Mesh(new ctx.THREE.BoxGeometry(0.04, 0.3, 0.01), ctx.mat({ color: 0x4a1a1a }));
    tie.position.set(0, 0.42, 0.118); h.torso.add(tie);
    h.holdInHand('R', briefcase());
    return {
      object: h.root, h, speed: 1.2,
      update(dt, s) {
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
