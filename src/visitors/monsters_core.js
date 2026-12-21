// Reference monster. Other packs follow this pattern.
import { monster } from './registry.js';

// "The Smiler": looks normal walking up. At the door its smile slowly tears wider than its face.
monster({
  id: 'smiler',
  name: 'The Smiler',
  difficulty: 1,
  hint: 'Its smile kept growing past its face.',
  build(ctx) {
    const { rng } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    const skinCss = '#' + o.skin.toString(16).padStart(6, '0'); // same tone as the body: no seam at the face
    const INK = '#15160f', BONE = '#e6e2d0', TEETH = '#d6cfb4', GUM = '#3a120e';
    const paint = (k) => h.face.draw((g, w, hh) => {
      ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK });
      // eyes never blink and pupils are pin-pricks
      for (const cx of [w / 2 - 6, w / 2 + 6]) { g.fillStyle = BONE; g.fillRect(cx - 2, 16, 5, 3); g.fillStyle = INK; g.fillRect(cx, 17, 1, 1); }
      // smile: k 0..1 -> from normal to ear-to-ear with teeth (whole pixels only)
      const mw = 2 * Math.round((8 + k * 26) / 2), mh = 1 + Math.round(k * 6), my = 29;
      const x0 = w / 2 - mw / 2, y0 = my - Math.floor(mh / 2);
      g.fillStyle = GUM; g.fillRect(x0 - 1, y0 - 1, mw + 2, mh + 2);
      g.fillStyle = INK; g.fillRect(x0, y0, mw, mh);
      if (k > 0.3) {
        g.fillStyle = TEETH;
        for (let x = x0 + 1; x < x0 + mw - 1; x += 2) { g.fillRect(x, y0, 1, 2); g.fillRect(x, y0 + mh - 2, 1, 2); }
      }
      // corners curl upward
      const up = Math.round(2 * k);
      g.fillStyle = INK;
      g.fillRect(x0 - 1, y0 - up, 2, 2); g.fillRect(x0 + mw - 1, y0 - up, 2, 2);
    });
    paint(0);
    let last = -1;
    return {
      object: h.root, h, speed: 0.95, waitTime: 3.2,
      update(dt, s) {
        let k = 0;
        if (s.phase === 'approach') k = Math.max(0, (6 - s.dist) / 6) * 0.15;
        if (s.phase === 'wait' || s.phase === 'enter' || s.phase === 'rejected' || s.phase === 'jumpscare') k = Math.min(1, 0.15 + s.phaseT * 0.35);
        const q = Math.round(k * 20);
        if (q !== last) { last = q; paint(q / 20); }
        h.head.rotation.z = s.phase === 'wait' ? Math.sin(s.phaseT * 0.7) * 0.08 * k : 0;
      },
      onPhase(p) {
        if (p === 'wait') ctx.audio.giggle(h.root.position);
      },
    };
  },
});
