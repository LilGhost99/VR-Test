// Baseline humans. Normal people with small human quirks.
import { human } from './registry.js';
import { briefcase, faceLife, OFFICE_OUTFIT, REFERENCE_OUTFIT } from './kit.js';

/** Humans blink, glance aside and move their brows: returns update(dt). */
export function makeBlinker(h, rng, o) { const life = faceLife(h, rng, o); return (dt) => life.update(dt); }

human({
  id: 'commuter',
  name: 'Commuter',
  build(ctx) {
    const { rng } = ctx;
    // a third of commuters are office workers on their way home (the reference look, varied shirts/ties)
    const { skin, hair, hairStyle, ...office } = OFFICE_OUTFIT;
    const look = rng.chance(0.2)
      ? ctx.outfit(rng, { ...office, shirt: rng.pick([OFFICE_OUTFIT.shirt, 0x9aa08a, 0xa89a84]),
        tie: rng.pick([OFFICE_OUTFIT.tie, 0x5a3a30, 0x3a4048, false]), jacket: false, skirt: false })
      : ctx.outfit(rng);
    const h = ctx.makeHumanoid(look);
    const blink = makeBlinker(h, rng);
    return {
      object: h.root, h, speed: rng.range(0.95, 1.25),
      update(dt, s) {
        blink(dt);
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
    // the user's reference: rolled-sleeve beige shirt, olive tie, charcoal slacks, brown loafers. Neat side part, glasses,
    // tired eyes at the end of a long day
    const h = ctx.makeHumanoid(ctx.outfit(rng, { ...OFFICE_OUTFIT, jacket: false, female: false, pattern: 'stripes', patternColor: 0x5a6a80, hairStyle: 'side',
      hair: rng.pick([0x4a3424, 0x3a2a20, 0x6e4426]), glasses: 0x2a2622, glassesShape: 'square', watch: true, wear: ['pens'], sleeves: 'rolled',
      faceOpts: { age: 0.42, beard: null, brow: 'flat', lid: 1, tired: true, lips: 0, curl: 0, nose: 'straight', jaw: 'long', freckles: false } }));
    const bag = briefcase(); bag.userData.thing = 'briefcase'; h.holdInHand('R', bag);
    const blink = makeBlinker(h, rng);
    return {
      object: h.root, h, speed: 1.2,
      update(dt, s) {
        blink(dt);
        if (!h.lost.briefcase) h.armR.shoulder.rotation.x *= 0.3; // heavy briefcase barely swings
        if (s.phase === 'wait') h.head.rotation.x = 0.25; // checks his watch / looks down
      },
    };
  },
});

// The kid from the reference picture: grey ringer tee, green long sleeves, baggy jeans with a chain.
human({
  id: 'night-dog',
  name: 'The kid',
  build(ctx) {
    const { rng } = ctx;
    const h = ctx.makeHumanoid({ seed: 77, height: 1.0, width: 1.02, ...REFERENCE_OUTFIT, female: false, wear: ['headphones'],
      faceOpts: { age: 0, beard: null, freckles: true, brow: 'slant', lid: 1, curl: -1, lips: 1, jaw: 'slim', nose: 'button', ears: 'big', irisCss: '#48605c' } });
    const blink = makeBlinker(h, rng);
    return {
      object: h.root, h, speed: 1.25,
      update(dt, s) {
        blink(dt);
        // hands in fists, slouching, looks around bored at the door
        h.armL.elbow.rotation.x = Math.min(h.armL.elbow.rotation.x, -0.2);
        if (s.phase === 'wait') { h.head.rotation.y = Math.sin(s.phaseT * 1.3) * 0.35; h.torso.rotation.x = 0.05; }
      },
    };
  },
});
