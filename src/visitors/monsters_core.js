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
    const h = ctx.makeHumanoid(ctx.outfit(rng));
    const paint = (k) => h.face.draw((g, w, hh) => {
      ctx.drawHumanFace(g, w, hh, { skinCss: '#b89a86', irisCss: '#000' });
      // eyes never blink and pupils are tiny
      g.fillStyle = '#e8e0d6'; g.fillRect(w / 2 - 8, 16, 5, 3); g.fillRect(w / 2 + 3, 16, 5, 3);
      g.fillStyle = '#000'; g.fillRect(w / 2 - 6, 17, 1, 1); g.fillRect(w / 2 + 5, 17, 1, 1);
      // smile: k 0..1 -> from normal to ear-to-ear with teeth
      const mw = 8 + k * 26, my = 29, mh = 1 + k * 6;
      g.fillStyle = '#2a0808'; g.fillRect(w / 2 - mw / 2, my - mh / 2, mw, mh);
      if (k > 0.3) {
        g.fillStyle = '#d8d0b0';
        for (let x = w / 2 - mw / 2 + 1; x < w / 2 + mw / 2 - 1; x += 2) { g.fillRect(x, my - mh / 2, 1, 2); g.fillRect(x, my + mh / 2 - 2, 1, 2); }
      }
      // corners curl upward
      g.fillStyle = '#2a0808';
      g.fillRect(w / 2 - mw / 2 - 1, my - mh / 2 - 2 * k, 2, 2); g.fillRect(w / 2 + mw / 2 - 1, my - mh / 2 - 2 * k, 2, 2);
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
