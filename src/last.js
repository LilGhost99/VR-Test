// The last door. After the seventh night the lift comes down, everybody goes home, the doors shut, and then they open once more: the one with the keys.
// He looks like a person and is not one, and he has told you himself what to do with those. Nothing on the screen says so.
//   he gets in          (you do nothing, or not enough)     ending 1, he hands you the keys
//   you shut the door   CLOSE; he runs, and puts his hand between the doors, so press it three times more     ending 2, you go home
// A bullet only pushes him back a step. Everything here is the real cabin and the real button; the endings are films (films.js).
import * as THREE from 'three';
import { makeHumanoid } from './humanoid.js';
import { actor, reach } from './mime.js';
import { MANAGER } from './hub.js';
import { wrong } from './films.js';
import { sfx } from './sfx_events.js';
import { audio } from './audio.js';
import { tr } from './platform.js';

export const LAST = { leave: 5.5, wait: 2.6, from: -6.2, stop: -2.05, speed: 0.62, run: 5.2, talk: 3.1, patience: 3.6, hand: 0.34, push: 4.2, after: 4.4 };
const SAYS = [['Seven nights. You made it', 'Siete noches. Ya cumplió'], ['I came down for you', 'Bajé por usted'], ['Make room for me', 'Hágame un lugarcito']];
const v = new THREE.Vector3(), w = new THREE.Vector3(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** over(id): 'desk' | 'home'. */
export function createLast({ game, elev, camera, haptics, hints, over }) {
  let stage = null, t = 0, T = 0, man = null, A = null, z = 0, said = 0, tries = 0, back = 0, bangs = 0, light = 1, side = 0.02;
  let hurt = false; const drop = () => { if (man) { A = null; man.root.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); for (const a of [].concat(m.material || [])) { for (const k of ['map', 'emissiveMap']) if (a[k] && !a[k].userData.shared) a[k].dispose(); a.dispose(); } }); man.root.removeFromParent(); man = null; } };
  const to = (s) => { stage = s; t = 0; }, say = (en, es, secs = 2.8) => { hints.say(tr(en, es), { secs }); if (A) A.says(tr(en, es)); };
  const shut = () => { game.doorTarget = 0; audio.door(); }, dim = (k) => { const c = game.corridor; if (c && c.dim) c.dim(k); };
  const hide = (on) => { for (const p of game.passengers) p.inst.object.visible = !on; };
  const L = {
    get active() { return !!stage; }, get stage() { return stage; }, get man() { return man; }, get z() { return z; }, get tries() { return tries; },
    begin() { drop(); T = 0; tries = said = back = bangs = 0; light = 1; side = 0.02; hurt = false; to('home'); game.setState('last'); },
    drop() { if (stage) { hide(false); dim(1); if (game.corridor) game.corridor.live = true; } stage = null; drop(); },
    /** The button, a hand on it, the space bar. */
    close() {
      if (stage !== 'comes' && stage !== 'asks' && stage !== 'jam') return false; if (z > -1.55) return false; audio.click();
      if (stage === 'jam') { tries++; haptics.play('button'); audio.thunk(); game.doorPunch = 0.5; game.doorT = Math.max(0.05, game.doorT - 0.12); if (tries >= 3) { shut(); to('shut'); } return true; }
      shut(); to('closing'); return true; // (however far away he still is: he runs)
    },
    /** A round in the chest: a step back, and he goes on. True if it was him. */
    shoot(ray) { if (!man || !['comes', 'asks', 'jam'].includes(stage)) return false; const o = man.root.position; if (ray.distanceToPoint(v.set(o.x, 1.2, o.z)) > 0.42) return false; back = 0.75; if (stage !== 'comes') to('comes'); t = Math.min(t, (said ? LAST.talk * said + 0.9 : 0.9) - 3.6); if (!hurt) { hurt = true; audio.later(() => say('They already did that to me', 'Eso ya me lo hicieron', 2.6), 900); } return true; },
    update(dt) {
      if (!stage) return; t += dt; T += dt; const c = game.corridor;
      if (man) {
        const o = man.root, goal = stage === 'enter' ? -0.55 : LAST.stop; let s = 0;
        if (back > 0) { back -= dt; z = Math.max(LAST.from, z - dt * 1.5); s = -dt * 1.5; } else if (stage === 'closing') { s = Math.min(Math.max(0, -1.72 - z), dt * LAST.run); z += s; } else if (stage === 'comes' || stage === 'enter') { s = Math.min(Math.max(0, goal - z), dt * (stage === 'enter' ? 0.95 : LAST.speed)); z += s; }
        // (z is his here; the body follows: mime.js)
        side += ((stage === 'shut' && t > 1.2 ? 0.27 : 0.02) - side) * Math.min(1, dt * 5); camera.getWorldPosition(w); const yaw = Math.atan2(w.x - o.position.x, w.z - o.position.z); A.ry = yaw * 0.6; A.head(back > 0 ? -0.2 : 0.04, clamp(yaw - o.rotation.y, -0.7, 0.7), back > 0 ? 0.25 : bangs > 1 ? 0.3 : stage === 'asks' ? 0.1 : 0);
        A.face = back > 0 ? { wide: true, open: 0.4 } : stage === 'closing' ? { wide: true, open: 0.8 } : stage === 'jam' ? { mood: 'frown', open: 0.5 } : stage === 'enter' ? { grin: 0.8 } : stage === 'asks' ? { mood: 'smile' } : {};
        A.drive(s, side, z); A.update(dt);
      }
      switch (stage) {
        case 'home': if (t > LAST.leave) { shut(); to('dark'); } break;
        case 'dark': // nobody out there any more
          light = t < 1.3 ? 1 : t < 1.9 ? (Math.sin(t * 60) > 0 ? 0.7 : 0.1) : 0.5; game.cabin(light); if (t > 1.6 && !man) { hide(true); if (c) { c.live = false; } dim(0.3); elev.setDisplay(1); man = makeHumanoid(MANAGER); man.root.name = 'the last one'; z = LAST.from; man.root.position.set(0.02, 0, z); A = actor(man, 0.02, z, 0, { blinks: false, pitch: 0.86, parent: c ? c.group : elev.group.parent }); A.after = (h) => { if (stage === 'jam') reach(h, 'R', v.set(elev.doorR.position.x - 0.3 + Math.sin(T * 31) * 0.004, 1.44, -1.15), 1, 1); else if (stage === 'asks') { h.torso.localToWorld(v.set(0.16, 0.2, 0.3)); reach(h, 'R', v, Math.min(1, t * 1.5), 0.6); } else if (stage === 'closing' || stage === 'enter') for (const [q, d] of [['L', -1], ['R', 1]]) { h.torso.localToWorld(v.set(d * 0.16, 0.48, 0.5)); reach(h, q, v, stage === 'enter' ? 0.7 : 1, 0.8); } }; audio.setDread(0.7); }
          if (t > LAST.wait + 1) { audio.ding(); game.doorTarget = 1; audio.door(); to('comes'); said = 0; } break;
        case 'comes': case 'asks':
          if (game.doorT > 0.9 && said < SAYS.length && t > (said ? LAST.talk * said + 0.9 : 0.9) && back <= 0) { if (said < 2 || stage === 'asks') say(...SAYS[said++]); }
          if (stage === 'comes' && z >= LAST.stop - 0.01) { to('asks'); said = Math.max(said, 2); }
          if (stage === 'asks') { if (said < 3 && t > 0.7) say(...SAYS[said++]); if (t > LAST.patience + 0.7) to('enter'); } break;
        case 'closing': if (game.doorT <= LAST.hand) { game.doorT = game.doorTarget = LAST.hand; if (z < -1.75) break; to('jam'); tries = 0; haptics.play('hit', 'both', 1); audio.thunk(); game.doorShake = 0.5; say('Somebody has to stay', 'Alguien se tiene que quedar', 3); } break; // (his hand)
        case 'jam': if (tries < 3) game.doorTarget = game.doorT = Math.min(0.62, game.doorT + dt * 0.045); game.doorShake = Math.max(game.doorShake || 0, 0.12); audio.setDread(1); if (t > LAST.push) { game.doorTarget = 1; to('enter'); } break;
        case 'enter': if (game.doorT < 1) game.doorTarget = 1; if (z > -1.05) { game.veil(1); const f = over; L.drop(); f('desk'); } break;
        case 'shut':
          if (game.doorT > 0) break; if (man && z > -3) z = Math.min(-1.5, z + dt); { const at = [0.5, 1.15, 1.75, 3.1]; if (bangs < at.length && t > at[bangs]) { bangs++; audio.doorHit(v.set(0, 1.3, -1.1), bangs < 4 ? 0.8 : 1); game.doorPunch = bangs < 4 ? 0.7 : 1; haptics.play('hit', 'both', 1); if (bangs === 2 && man) { wrong(man); } if (bangs === 4) { game.cabin(0.15); drop(); } } }
          if (t > LAST.after + 1.3) { audio.ding(); game.veil(1); L.drop(); over('home'); } break;
      }
    },
  };
  return L;
}
