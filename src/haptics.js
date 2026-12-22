// Controller vibration (Quest). Everything is a safe no-op without a headset, with hand tracking or without actuators.
//   haptics.play(name, hand, k)   a PATTERNS entry; hand 'left' | 'right' | 'both'; k = strength 0..1 / duration (see below)
//   haptics.pulse(hand, v, ms)    one plain pulse
//   haptics.impact(kind, k)       something hits the shut door (same kinds as game.doorImpact)
//   haptics.grab(hand) / haptics.drag(hand, pos, dt)   taking hold of a body / its weight moving, called every frame while held
//   haptics.scare(stage)          the jumpscare, stage by stage
//   haptics.update(dt)            once per game frame, last. Patterns run on GAME time, so they freeze and stop with the game
//   haptics.stop()                silence now (pause, menus, session end, new run)
// An actuator plays one pulse at a time (a new one replaces the old), so voices are mixed here: the strongest wins.
//
// NEVER LEAK THE ANSWER: nothing here may feel different for a monster than for a human until the player has closed
// the door on it. Visitors have no hook on purpose; tools/haptics.py checks every one of them.

// steps: [strength 0..1, milliseconds]
const PATTERNS = {
  shot: () => [[1, 90], [0.55, 60], [0.2, 90]],
  dry: () => [[0.2, 20]],
  button: () => [[0.5, 30]],
  // supply box and revolver (gearbox.js)
  pick: () => [[0.3, 25]],
  latch: () => [[0.45, 25], [0, 30], [0.2, 30]],
  load: () => [[0.15, 60], [0.55, 30]],
  cylOpen: () => [[0.35, 25], [0.1, 40]],
  cylShut: () => [[0, 90], [0.6, 35], [0.15, 40]],
  // events (events.js)
  jam: () => [[0.9, 80], [0.3, 60], [0.5, 60]],
  strain: () => [[0.35, 60], [0.2, 60]],
  shutHard: () => [[1, 70], [0.4, 90]],
  snap: () => [[1, 170], [0.55, 120], [0.3, 180]],                // the cable (ev/cable.js)
  fall: (k) => [[0.1 + 0.16 * k, 90], [0.06, 40], [0.12 + 0.2 * k, 90], [0.06, 40]],
  slip: () => [[1, 90], [0.2, 40], [0.7, 60], [0.15, 40], [0.45, 120]],
  grind: (k) => [[0.35 + 0.55 * k, 55], [0.15 + 0.3 * k, 35], [0.3 + 0.5 * k, 70]],
  crash: () => [[1, 420], [0.5, 160], [0.2, 260]],
  grab: () => [[0.4, 45], [0.15, 60]],
  touch: () => [[0.16, 25]],                                       // a hand laid on somebody, the same whoever it is
  wall: () => [[0.12, 18]],                                        // the hand meets a wall or a door
  hit: (k) => [[0.35 + 0.65 * k, 45 + 35 * k], [0.15 + 0.2 * k, 60]], // k = how fast the fist was; never who it met
  heartbeat: (k) => [[0.55 * k, 90], [0, 150], [0.36 * k, 80]], // second thud 0.24 s after the first, like audio.heartbeat
  liftStart: () => [[0.5, 130], [0.35, 200], [0.22, 250], [0.12, 300]],
  liftStop: () => [[0.45, 90], [0.2, 140], [0.1, 160]],
  crack: () => [[0.7, 40]],
  rise: (T) => { // the body getting up: slow surges that come closer together and stronger; k = seconds
    const s = [[0.45, 250]]; let t = 0.25;
    while (t < T - 0.1) { const u = t / T, gap = 260 - 190 * u; s.push([0.08, gap], [0.25 + 0.5 * u, 110]); t += (gap + 110) / 1000; }
    return s;
  },
};
const IMPACTS = {
  slam: (k) => [[0.45 + 0.55 * k, 100], [0.2 + 0.3 * k, 90], [0.15 * k, 140]],
  thump: () => [[0.45, 70], [0.15, 80]],
  scratch: () => { const s = []; for (let i = 0; i < 9; i++) s.push([i % 2 ? 0.24 : 0.34, 38], [0.04, 28]); return s; }, // rough buzz
  tap: () => [[0.2, 30]],
  knock: () => [[0.22, 35], [0, 185], [0.22, 35], [0, 185], [0.22, 35]], // three raps, 0.22 s apart like audio.knock
  // breathe: nothing
};
const SCARE = {
  lunge: () => [[1, 110], [0.75, 110]],
  freeze: () => [[1, 230]],
  shake: () => { const s = []; for (let i = 0; i < 11; i++) { const f = 1 - i * 0.045; s.push([0.95 * f, 45], [0.45 * f, 35]); } return s; },
  black: () => [[0.35, 40]],
};
const LEVELS = { off: 0, low: 0.5, full: 1 };
const HANDS = ['left', 'right'];

/**
 * createHaptics({ session, level, active })
 *  session()  the running XRSession or null
 *  level()    'off' | 'low' | 'full' (the menu setting)
 *  active()   false while paused or in a menu
 */
export function createHaptics({ session, level, active, phone = false }) {
  let voices = [];  // { hand, key, steps, i, left (ms) }
  const out = {};   // what each hand's motor was last told: { act, v, left }
  const held = {};  // drag feel: { x, y, z, sp, since }
  for (const h of HANDS) { out[h] = { act: null, v: 0, left: 0 }; held[h] = { x: NaN, y: 0, z: 0, sp: 0, since: 9 }; }

  const gain = () => (active() ? LEVELS[level()] ?? 1 : 0);

  /** By handedness, never by controller index (the order is not fixed). */
  function actuator(hand) {
    const s = session();
    if (!s || !s.inputSources || (s.visibilityState && s.visibilityState !== 'visible')) return null;
    for (const src of s.inputSources) {
      if (!src || src.handedness !== hand || src.hand || !src.gamepad) continue;
      const list = src.gamepad.hapticActuators;
      return (list && list[0]) || src.gamepad.vibrationActuator || null;
    }
    return null;
  }
  function drive(act, v, ms) {
    try {
      const r = act.pulse ? act.pulse(v, ms)
        : act.playEffect ? act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: v, weakMagnitude: v }) : null;
      if (r && r.catch) r.catch(() => { /* controller asleep or gone */ });
    } catch (e) { /* unsupported */ }
  }
  function silence(o) { if (o.left > 0 && o.act) drive(o.act, 0, 1); o.act = null; o.v = 0; o.left = 0; }

  function start(key, hand, steps) {
    if (!gain()) return;
    for (const h of HANDS) {
      if (hand !== h && hand !== 'both') continue;
      voices = voices.filter((w) => w.hand !== h || w.key !== key); // the same event restarts, it doesn't pile up
      voices.push({ hand: h, key, steps, i: 0, left: steps[0][1] });
    }
  }

  return {
    play(name, hand = 'both', k = 1) { start(name, hand, PATTERNS[name](k)); },
    pulse(hand, v, ms) { start('pulse', hand, [[v, ms]]); },
    impact(kind, k = 1) { if (IMPACTS[kind]) start('impact', 'both', IMPACTS[kind](k)); },
    scare(stage) {
      if (stage === 'cut') this.stop(); // a dead moment before it lands
      else if (SCARE[stage]) start('scare', 'both', SCARE[stage]());
    },
    grab(hand) {
      const d = held[hand]; if (!d) return;
      const again = d.since < 0.3; // two hands fighting over one body re-grab every frame: one tug, not a buzz
      d.since = 0; d.x = NaN; d.sp = 0;
      if (!again) this.play('grab', hand);
    },
    drag(hand, p, dt) {
      const d = held[hand]; if (!d || !(dt > 0)) return;
      const v = Number.isNaN(d.x) ? 0 : Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z) / dt;
      d.x = p.x; d.y = p.y; d.z = p.z;
      d.sp += (Math.min(v, 3) - d.sp) * Math.min(1, dt * 12);
      // in steps of 0.03, so a steady pull isn't a new command every frame
      const lv = d.sp < 0.12 ? 0 : Math.round(Math.min(0.3, 0.06 + d.sp * 0.16) / 0.03) * 0.03;
      if (lv) start('drag', hand, [[lv, 60]]);
    },
    stop() { voices.length = 0; for (const h of HANDS) { silence(out[h]); held[h].x = NaN; held[h].sp = 0; } },
    update(dt) {
      const g = gain(), ms = dt * 1000;
      if (!g) { this.stop(); return; }
      for (const h of HANDS) {
        held[h].since += dt;
        const o = out[h];
        o.left -= ms; if (o.left <= 0) o.v = 0;
        let v = 0, dur = 0;
        for (const w of voices) if (w.hand === h && w.steps[w.i][0] > v) { v = w.steps[w.i][0]; dur = w.left; }
        v = Math.min(1, v * g);
        // a new strength, or this one goes on longer than the motor was told (the drag feel)
        if (v > 0 && (Math.abs(v - o.v) > 0.01 || (o.left <= ms && dur > o.left + 1))) {
          const act = actuator(h);
          if (phone && !act && h === 'right' && v > 0.25 && navigator.vibrate) { try { navigator.vibrate(Math.round(dur)); } catch (e) { /* off */ } o.v = v; o.left = dur; } // (Android; an iPhone has none)
          if (act) { drive(act, v, Math.max(1, Math.round(dur))); o.act = act; o.v = v; o.left = dur; }
        } else if (v === 0 && o.left > ms) silence(o);
      }
      voices = voices.filter((w) => {
        w.left -= ms;
        while (w.left <= 0) { if (++w.i >= w.steps.length) return false; w.left += w.steps[w.i][1]; }
        return true;
      });
    },
  };
}
