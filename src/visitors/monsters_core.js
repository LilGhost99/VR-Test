// Reference monster. Other packs follow this pattern.
import { monster } from './registry.js';
import { lerp, clamp01, smooth, damp, twitch, makeMover, makePoser, makeMaw, makeGlints, winFaceX, doorRush, doorState, noticePush } from './sfx_body.js';

// "The Smiler": looks normal walking up. At the door its smile slowly tears wider than its face.
// Rejected, it skips to the doors, mashes the grin into a window and taps; jumpscare: the grin splits open.
monster({
  id: 'smiler',
  name: 'The Smiler',
  difficulty: 1,
  doorAttack: 'press',
  hint: 'Its smile kept growing past its face.',
  build(ctx) {
    const { rng, audio } = ctx;
    const o0 = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o0);
    const skinCss = '#' + o0.skin.toString(16).padStart(6, '0'); // same tone as the body: no seam at the face
    const INK = '#15160f', BONE = '#e6e2d0', TEETH = '#d6cfb4', GUM = '#3a120e', RED = '#7a2018', DARK = '#5e1c16';
    // k 0..1 normal -> ear to ear; k 1..1.5 the corners tear up the cheeks and bleed. eyes 0..1 wider.
    const paint = (k, eyes, look = 0) => h.face.draw((g, w, hh) => {
      ctx.drawHumanFace(g, w, hh, { skinCss, irisCss: INK });
      const ew = 5 + Math.round(eyes * 2), eh = 3 + Math.round(eyes * 2);
      for (const cx of [w / 2 - 6, w / 2 + 6]) {
        g.fillStyle = BONE; g.fillRect(cx - Math.floor(ew / 2), 18 - eh + 1, ew, eh);   // never blinks
        g.fillStyle = INK; g.fillRect(cx + look, 17 - Math.round(eyes), 1, 1);           // pin-prick pupils
        if (eyes > 0.5) { g.fillStyle = '#a04a3a'; g.fillRect(cx - Math.floor(ew / 2), 18, 1, 1); g.fillRect(cx + 2, 18 - eh + 1, 1, 1); }
        if (k > 0.5) { g.fillStyle = 'rgba(60,40,30,0.6)'; g.fillRect(cx - 3, 19, 6, 1); } // cheeks pushed up into the eyes
      }
      const kk = Math.min(1, k);
      const mw = 2 * Math.round((8 + kk * 24) / 2), mh = 1 + Math.round(kk * 6), my = 29;
      const x0 = w / 2 - mw / 2, y0 = my - Math.floor(mh / 2);
      g.fillStyle = GUM; g.fillRect(x0 - 1, y0 - 1, mw + 2, mh + 2);
      g.fillStyle = INK; g.fillRect(x0, y0, mw, mh);
      if (kk > 0.3) {
        g.fillStyle = TEETH;
        for (let x = x0 + 1; x < x0 + mw - 1; x += 2) { g.fillRect(x, y0, 1, 2); g.fillRect(x, y0 + mh - 2, 1, 2); }
        if (kk > 0.7) { g.fillStyle = BONE; for (let x = x0 + 2; x < x0 + mw - 2; x += 4) g.fillRect(x, y0 + 2, 1, 1); } // a second row
      }
      const up = Math.round(2 * kk);
      g.fillStyle = INK;
      g.fillRect(x0 - 1, y0 - up, 2, 2); g.fillRect(x0 + mw - 1, y0 - up, 2, 2);
      if (k > 1) { // torn corners running up the cheeks toward the ears, bleeding
        const tr = Math.round((k - 1) * 14);
        g.fillStyle = DARK;
        for (let i = 0; i < tr; i++) { g.fillRect(x0 - 1 - Math.floor(i / 2), y0 - up - i, 2, 1); g.fillRect(x0 + mw - 1 + Math.floor(i / 2), y0 - up - i, 2, 1); }
        g.fillStyle = RED; g.fillRect(x0, y0 + mh + 1, 1, 4); g.fillRect(x0 + mw - 1, y0 + mh + 1, 1, 6); g.fillRect(w / 2, y0 + mh + 1, 1, 3);
      }
    });
    paint(0, 0);
    const maw = makeMaw(ctx, h.head, { skin: o0.skin, w: 0.13, len: 0.03, double: true, rows: 13, max: 1.35 });
    const glints = makeGlints(ctx, h.head, { size: 0.008, color: 0xe8e4c0 });
    const o = h.root, mv = makeMover(o), pose = makePoser();
    const x0 = o.position.x;
    let last = '', door = null, wp = 0, jsT = 0, tilt = 0, tapT = 0, laughT = 0, hop = 0;
    const show = (k, e, look = 0) => {
      const key = Math.round(k * 20) + '|' + Math.round(e * 4) + '|' + look;
      if (key !== last) { last = key; paint(Math.round(k * 20) / 20, Math.round(e * 4) / 4, look); }
    };
    return {
      object: o, h, speed: 0.95, waitTime: 3.2, gait: 'custom', ownsTransform: true,
      update(dt, s) {
        const P = s.phase;
        if (P === 'jumpscare') return this.scare(dt, s);
        noticePush(door, mv, o, dt);
        if (P === 'approach' || P === 'enter') {
          mv.follow(s.z, dt); mv.x = x0; mv.apply();
          if (s.moving) { wp = s.walkPhase; ctx.walkCycle(h, wp, 1, { bob: 0.045 }); } else ctx.idlePose(h, s.t);
          // the body bobs, the head does not: it stays perfectly level, locked on you
          h.neck.rotation.x = 0; h.head.rotation.set(0, 0, 0);
          show(Math.max(0, (6 - s.dist) / 6) * 0.15, 0);
          pose.capture();
        } else if (P === 'wait') {
          mv.follow(s.z, dt); mv.x = x0; mv.apply();
          ctx.idlePose(h, s.t);
          // tilts its head a notch at a time (cracks), shoulders shaking with laughter it doesn't make
          const k = Math.min(1.15, 0.15 + s.phaseT * 0.33);
          const want = Math.min(0.55, Math.floor(s.phaseT * 1.6) * 0.09);
          if (want > tilt) { tilt = want; audio.crack(o.position); }
          const shake = s.phaseT > 1.2 ? Math.max(0, Math.sin(s.t * 18)) * 0.05 : 0;
          pose.rot(h.head, 0.05, 0, tilt).add(h.head, 0, 0, twitch(s.t, 9, 1.4) * 0.08);
          pose.rot(h.armL.shoulder, 0, 0, -0.07 - shake).rot(h.armR.shoulder, 0, 0, 0.07 + shake);
          pose.rot(h.torso, 0.02 + shake * 0.4, 0, 0);
          pose.apply(dt, 10);
          show(k, clamp01((s.phaseT - 1) / 1.5));
        } else if (P === 'rejected') {
          if (!door) { door = doorState(x0 >= 0 ? 1 : -1); audio.bodyLaugh(o.position, 0.8); }
          doorRush(door, mv, dt, { vmax: 5, acc: 9, x: winFaceX(-1.55) });
          mv.apply();
          if (!door.docked) {
            // skips to the doors: big happy bouncing steps, arms swinging, head still dead level
            wp += dt * Math.max(mv.speed(), 1) * 4.2;
            ctx.walkCycle(h, wp, 1.2, { armSwing: 0.7, bob: 0.1 });
            hop = Math.abs(Math.sin(wp)) * 0.06;
            h.head.rotation.set(0, 0, tilt);
            show(1.05, 1);
            pose.capture();
          } else {
            // signature: mashes the grin into one window, head tilting further and further, one finger
            // tapping the glass; every few seconds it slides along to grin through the other window
            const t = door.t;
            if (Math.floor(t / 4.5) % 2 !== (door.flip || 0)) { door.flip = Math.floor(t / 4.5) % 2; door.side *= -1; audio.bodySqueak(o.position, 0.6); }
            hop = damp(hop, 0, 8, dt);
            tilt = Math.min(1.0, tilt + dt * 0.12);
            const tap = Math.sin(t * 7) > 0.4 ? 1 : 0;
            pose.rot(h.torso, 0.1, 0, 0).rot(h.neck, 0.15, 0, 0).rot(h.head, -0.1, 0, tilt * (door.side > 0 ? -1 : 1));
            pose.rot(h.armR.shoulder, -0.6, 0, 0.1).rot(h.armR.elbow, -2.1 + tap * 0.3, 0, -0.2);
            pose.rot(h.armL.shoulder, -0.6, 0, -0.1).rot(h.armL.elbow, -2.1, 0, 0.2);
            for (const l of [h.legL, h.legR]) pose.rot(l.hip, 0, 0, 0).rot(l.knee, 0, 0, 0).rot(l.foot, 0, 0, 0);
            h.hips.position.x = damp(h.hips.position.x, 0, 10, dt); h.hips.position.y = damp(h.hips.position.y, 0.963, 10, dt); h.hips.rotation.y = damp(h.hips.rotation.y, 0, 10, dt); h.hips.rotation.z = damp(h.hips.rotation.z, 0, 10, dt);
            pose.apply(dt, 12);
            tapT -= dt;
            if (tap && tapT < 0) { tapT = 0.85; audio.knock(o.position, 1); }
            laughT -= dt;
            if (laughT < 0) { laughT = 3.5; audio.bodyLaugh(o.position, 0.65); }
            glints.visible = true;
            show(Math.min(1.5, 1.05 + t * 0.12), 1, door.side > 0 ? -1 : 1);
          }
        }
        o.position.y = hop;
      },
      scare(dt, s) {
        // (the engine moves the root) the grin, too close, holds for a beat; then the head tips back and
        // the mouth splits open down to its chest, teeth all the way back
        jsT += dt;
        const t = jsT;
        const go = smooth((t - 0.35) / 0.15);
        glints.visible = true;
        h.neck.rotation.set(-0.25 * go, 0, 0);
        h.head.rotation.set(-0.3 * go + (go > 0 ? Math.sin(t * 37) * 0.05 : 0), 0, lerp(0.35, 0.1, go) + (go > 0 ? Math.sin(t * 23) * 0.08 : 0));
        maw.open(go * 1.0, Math.sin(t * 30) * 0.06 * go);
        for (const [a, sg] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(lerp(0, -1.3, go), 0, sg * lerp(0.07, 0.5, go)); a.elbow.rotation.set(lerp(-0.1, -0.6, go), 0, 0); }
        show(go > 0 ? 1.5 : 1.1, 1);
      },
      onPhase(p) {
        if (p === 'wait') audio.giggle(o.position);
        if (p === 'jumpscare') { jsT = 0; audio.later(() => audio.bodyScream(null, 1.25), 350); }
      },
    };
  },
});
