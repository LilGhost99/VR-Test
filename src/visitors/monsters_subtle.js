// Subtle impostors (difficulty 2-3): human from afar, one fair tell up close.
import { monster } from './registry.js';

const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// unified palette (psx.js PAL family): no pure black / white
const INK = '#15160f', BONE = '#e6e2d0', SOCKET = '#3a2f26', OXBLOOD = '#5e1c16', OXDARK = '#3a120e', LIP = '#4a2a24';

/** Repaint a humanoid face: normal human face + overlay fn(g,w,h) in pixel blocks on the 32x40 grid. */
function paint(ctx, h, skinCss, o, overlay) {
  h.face.draw((g, w, hh) => {
    ctx.drawHumanFace(g, w, hh, { skinCss, ...o });
    if (overlay) overlay(g, w, hh);
  });
}
/** Wide-open screaming mouth used for jumpscares: ink void, oxblood gums. */
function scream(g, w, hh, k = 1) {
  const mw = 2 * Math.round((10 + 8 * k) / 2), mh = Math.round(6 + 10 * k);
  const x0 = w / 2 - mw / 2, y0 = 26 - Math.round(mh / 4);
  g.fillStyle = OXDARK; g.fillRect(x0 - 1, y0 - 1, mw + 2, mh + 2);
  g.fillStyle = INK; g.fillRect(x0, y0, mw, mh);
  g.fillStyle = OXBLOOD; g.fillRect(x0 + 2, y0 + 1, mw - 4, 2); g.fillRect(x0 + 2, y0 + mh - 3, mw - 4, 2);
}
/** Empty black holes where the eyes should be (k 0..1 grows them). */
function voidEyes(g, w, k) {
  const s = 4 + Math.round(k * 2);
  for (const cx of [w / 2 - 6, w / 2 + 6]) {
    g.fillStyle = SOCKET; g.fillRect(cx - Math.ceil(s / 2) - 1, 16 - Math.floor(s / 2), s + 2, s + 2);
    g.fillStyle = INK; g.fillRect(cx - Math.ceil(s / 2), 17 - Math.floor(s / 2), s, s);
  }
}

// ---------------------------------------------------------------- Hollow
monster({
  id: 'hollow',
  name: 'The Hollow',
  difficulty: 2,
  hint: 'Its eyes were empty black holes. Look at the eyes.',
  build(ctx) {
    const { rng } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    const skin = css(o.skin);
    let key = '';
    const draw = (eyes, tear, mouth) => {
      const k = `${eyes}|${tear}|${mouth}`;
      if (k === key) return; key = k;
      paint(ctx, h, skin, {}, (g, w) => {
        if (eyes > 0) voidEyes(g, w, eyes / 3);
        if (tear > 0) { // dark blood tears running down
          g.fillStyle = OXBLOOD;
          g.fillRect(w / 2 - 7, 20, 1, tear); g.fillRect(w / 2 + 6, 20, 1, Math.max(0, tear - 3));
          if (tear > 2) { g.fillStyle = OXDARK; g.fillRect(w / 2 - 7, 20 + tear - 1, 1, 1); if (tear > 5) g.fillRect(w / 2 + 6, 20 + tear - 4, 1, 1); }
        }
        if (mouth) scream(g, w, 40, 1);
      });
    };
    draw(0, 0, false);
    return {
      object: h.root, h, speed: 1.0, waitTime: 3.0,
      update(dt, s) {
        if (s.phase === 'jumpscare') return draw(3, 14, true);
        // eyes look normal from afar and hollow up close
        const eyes = s.dist > 5 ? 0 : s.dist > 4 ? 1 : s.dist > 3 ? 2 : 3;
        const tear = (s.phase === 'wait' || s.phase === 'enter' || s.phase === 'rejected') ? Math.min(14, Math.floor(s.phaseT * 4)) : 0;
        draw(eyes, tear, false);
        h.head.rotation.x = s.phase === 'wait' ? -0.05 : 0;
      },
      onPhase(p) {
        if (p === 'wait') ctx.audio.breath(h.root.position);
        if (p === 'rejected') ctx.audio.later(() => ctx.audio.knock(h.root.position, 2), 2600);
      },
    };
  },
});

// ---------------------------------------------------------------- Twins
monster({
  id: 'twins',
  name: 'The Twins',
  difficulty: 2,
  hint: 'Two identical people moving in perfect sync. Nobody walks like that.',
  build(ctx) {
    const { rng } = ctx;
    const o = ctx.outfit(rng);
    const group = new ctx.THREE.Group();
    const a = ctx.makeHumanoid(o), b = ctx.makeHumanoid(o);
    a.root.position.x = -0.3; b.root.position.x = 0.3;
    group.add(a.root, b.root);
    const skin = css(o.skin);
    let screaming = false;
    const both = (fn) => { fn(a); fn(b); };
    return {
      object: group, h: a, gait: 'custom', speed: 1.05, waitTime: 2.8,
      update(dt, s) {
        both((h) => {
          if (s.moving) ctx.walkCycle(h, s.walkPhase, 1); else ctx.idlePose(h, s.t);
          // identical, mechanical head turns
          h.head.rotation.y = s.phase === 'approach' ? Math.round(Math.sin(s.t * 0.6) * 2) * 0.25 : 0;
          h.head.rotation.z = s.phase === 'wait' || s.phase === 'rejected' ? Math.min(0.35, s.phaseT * 0.15) : 0;
        });
        if (s.phase === 'jumpscare' && !screaming) {
          screaming = true;
          // one lunges at your face, the other peers over its shoulder
          a.root.position.set(0, 0, 0); b.root.position.set(0.32, 0, -0.35);
          both((h) => paint(ctx, h, skin, { irisCss: INK }, (g, w) => { voidEyes(g, w, 0.5); scream(g, w, 40, 1); }));
        }
      },
      onPhase(p) {
        if (p === 'wait') { ctx.audio.hum(a.root.getWorldPosition(new ctx.THREE.Vector3()), 2.2, 196); ctx.audio.hum(b.root.getWorldPosition(new ctx.THREE.Vector3()), 2.2, 196); }
        if (p === 'rejected') ctx.audio.whisper(group.position, 2);
      },
    };
  },
});

// ---------------------------------------------------------------- Backknees
monster({
  id: 'backknees',
  name: 'Backknees',
  difficulty: 2,
  hint: 'Its knees bent the wrong way when it walked. Watch the legs.',
  build(ctx) {
    const { rng } = ctx;
    const o = ctx.outfit(rng, { skirt: false });
    const h = ctx.makeHumanoid(o);
    const skin = css(o.skin);
    let face = 0;
    return {
      object: h.root, h, gait: 'custom', speed: 0.9, waitTime: 2.6,
      update(dt, s) {
        if (s.moving) {
          ctx.walkCycle(h, s.walkPhase, 1, { bob: 0.06 });
          // invert the knees: shins kick forward like a bird's legs
          h.legL.knee.rotation.x = -h.legL.knee.rotation.x * 1.6;
          h.legR.knee.rotation.x = -h.legR.knee.rotation.x * 1.6;
          h.legL.hip.rotation.x -= 0.15; h.legR.hip.rotation.x -= 0.15;
        } else {
          ctx.idlePose(h, s.t);
          // stands with knees bent backward, slight bounce
          h.legL.hip.rotation.x = -0.35; h.legR.hip.rotation.x = -0.35;
          h.legL.knee.rotation.x = -0.6; h.legR.knee.rotation.x = -0.6;
          h.hips.position.y = 0.9 + Math.sin(s.t * 3) * 0.008;
        }
        const want = s.phase === 'jumpscare' ? 2 : 1;
        if (want !== face) {
          face = want;
          if (want === 2) paint(ctx, h, skin, {}, (g, w) => { voidEyes(g, w, 0.3); scream(g, w, 40, 1); });
        }
      },
      step(s) { ctx.audio.step(h.root.position, 0.2); if (rng.chance(0.25)) ctx.audio.crack(h.root.position); },
      onPhase(p) { if (p === 'rejected' || p === 'wait') ctx.audio.crack(h.root.position); },
    };
  },
});

// ---------------------------------------------------------------- Floater
monster({
  id: 'floater',
  name: 'The Floater',
  difficulty: 3,
  hint: 'Its feet never touched the floor and it made no footsteps.',
  build(ctx) {
    const { rng } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    const skin = css(o.skin);
    let lift = 0.12, face = 0;
    return {
      object: h.root, h, gait: 'custom', speed: 1.0, waitTime: 3.0,
      update(dt, s) {
        // perfectly still body, hovering a few cm off the ground
        h.legL.hip.rotation.x = h.legR.hip.rotation.x = 0;
        h.legL.knee.rotation.x = h.legR.knee.rotation.x = 0;
        h.legL.foot.rotation.x = h.legR.foot.rotation.x = 0.35; // toes point down, like hanging
        h.armL.shoulder.rotation.x = h.armR.shoulder.rotation.x = 0;
        h.hips.position.y = 0.95;
        if (s.phase === 'rejected') lift = Math.min(0.45, lift + dt * 0.08);
        h.root.position.y = lift;
        const want = s.phase === 'jumpscare' ? 2 : 1;
        if (want !== face) {
          face = want;
          if (want === 2) paint(ctx, h, skin, {}, (g, w) => { voidEyes(g, w, 1); scream(g, w, 40, 1); });
        }
      },
      step() { /* silent: it doesn't walk */ },
      onPhase(p) {
        if (p === 'wait') ctx.audio.whisper(h.root.position, 2.5);
        if (p === 'rejected') ctx.audio.breath(h.root.position);
      },
    };
  },
});

// ---------------------------------------------------------------- Stare
monster({
  id: 'stare',
  name: 'The Watcher',
  difficulty: 3,
  hint: 'Its head never stopped pointing at you, even when its body turned away.',
  build(ctx) {
    const { rng, THREE } = ctx;
    const o = ctx.outfit(rng);
    const h = ctx.makeHumanoid(o);
    h.head.rotation.order = 'YXZ';
    const skin = css(o.skin);
    const hp = new THREE.Vector3();
    let face = -1, bodyYaw = 0;
    const draw = (k) => {
      if (k === face) return; face = k;
      paint(ctx, h, skin, { irisCss: INK }, (g, w) => {
        // eyes too wide open (no lids, never blinks): bone whites ringed by a dark rim so they read at the door
        for (const cx of [w / 2 - 6, w / 2 + 6]) {
          g.fillStyle = SOCKET; g.fillRect(cx - 4, 14, 8, 7);
          g.fillStyle = BONE; g.fillRect(cx - 3, 15, 6, 5);
          g.fillStyle = INK; g.fillRect(cx - 1, 16, 2, 2);
        }
        if (k === 1) { g.fillStyle = LIP; g.fillRect(w / 2 - 6, 29, 12, 1); g.fillRect(w / 2 - 7, 28, 1, 1); g.fillRect(w / 2 + 6, 28, 1, 1); }
        if (k === 2) scream(g, w, 40, 1);
      });
    };
    draw(0);
    return {
      object: h.root, h, speed: 1.0, waitTime: 3.4,
      update(dt, s) {
        // drift off-centre while walking so the locked head has to turn
        if (s.phase === 'approach') h.root.position.x = 0.45 * clamp((s.z + 19) / 10, 0, 1) * clamp((-s.z - 2) / 4, 0, 1);
        // at the door the body slowly turns away; the head does not
        if (s.phase === 'wait' || s.phase === 'rejected') bodyYaw = Math.min(2.4, bodyYaw + dt * 0.9);
        else if (s.phase === 'enter') bodyYaw = Math.max(0, bodyYaw - dt * 4);
        if (s.phase !== 'jumpscare') h.root.rotation.y = bodyYaw;
        // lock the head on the player
        h.head.getWorldPosition(hp);
        const dx = s.player.x - hp.x, dz = s.player.z - hp.z, dy = s.player.y - (hp.y + 0.12);
        const yaw = Math.atan2(dx, dz) - h.root.rotation.y - h.torso.rotation.y;
        h.head.rotation.y = yaw;
        h.head.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.8;
        draw(s.phase === 'jumpscare' ? 2 : (s.phase === 'wait' || s.phase === 'rejected') && s.phaseT > 1.2 ? 1 : 0);
      },
      onPhase(p) {
        if (p === 'wait') ctx.audio.later(() => ctx.audio.crack(h.root.position), 1200);
        if (p === 'rejected') ctx.audio.later(() => ctx.audio.whisper(h.root.position, 2.5), 1500);
      },
    };
  },
});
