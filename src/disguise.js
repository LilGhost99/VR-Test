// Most of them come dressed as people. From night 2 a monster on an ordinary floor may wear a disguise: a guest in the very same clothes (the
// options of its own humanoid), with ONE thing wrong, another every time (TELLS). When it stops pretending - CLOSE fails (dud.js), or it is tired of
// waiting, or the doors shut on it, or it is shot - the body jerks, the lights go, and what stands there in the next light is the real one, furious.
//   v.inst  the disguise until then, the monster afterwards.   v.real  the monster, waiting.   v.unmasked  it is out
// The three of monsters_feast.js turn by themselves (inst.turns) and never wear one. Dice: Math.random, so no two runs agree.
// A person may get the dark blink too (dud.js): lights that fail prove nothing.
import * as THREE from 'three';
import { makeCtx, outfit, faceLife } from './visitors/kit.js';
import { propMesh } from './style/wear.js';
import { paint, px, css, INK, BONE, OXDARK } from './visitors/monsters_subtle.js';
import { audio } from './audio.js';

export const MASK = { chance: { 1: 0, 2: 0.45, 3: 0.7, 4: 0.75, 5: 0.75, 6: 0.8, 7: 0.8 }, own: 0.4, black: 0.16, turns: 2.5, tear: 0.3, back: -3.6, rush: 2.6 }; // tear, back, rush: at your door with its disguise still on: off with it, and what it is comes in as what it is
/** What each one does to the hall (shift.js). */
export const HALL = { smiler: 'grins', backwards: 'long', 'tall-man': 'stretch', crawler: 'hands', 'spider-arms': 'web', 'open-face': 'flesh', butcher: 'meat', 'neck-snap': 'tilt', rider: 'crowd', hollow: 'void', twins: 'rows', backknees: 'lean', floater: 'float', stare: 'eyes' };
const SKINS = [0xb89a78, 0xa88462, 0xc0a486, 0x94704e, 0x7a583c], clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const BLOOD = (y, w) => propMesh([[[w, 0.05, w], 0x5a120c, 0, y + 0.02, 0], [[w * 0.9, 0.09, w * 0.9], 0x6e1a10, 0, y - 0.05, 0.004], [[0.02, 0.12, 0.02], 0x4a0d08, w * 0.4, y + 0.06, 0.02], [[0.018, 0.08, 0.018], 0x4a0d08, -w * 0.35, y + 0.05, 0.03]]);
export const TELLS = {
  still: { hint: 'They never blinked. Not once.', dead: true },
  smile: { hint: 'The smile was too wide, and it never moved.', dead: true, make(h, skin, ctx) { paint(ctx, h, skin, {}, (g) => { px(g, OXDARK, 6, 27, 20, 3); px(g, OXDARK, 4, 24, 2, 4); px(g, OXDARK, 26, 24, 2, 4); for (let i = 0; i < 10; i++) px(g, BONE, 6 + i * 2, 27, 1, 2); }); } },
  eyes: { hint: 'The eyes were black. All of them, not just the middle.', dead: true, make(h, skin, ctx) { paint(ctx, h, skin, {}, (g) => { for (const x of [7, 19]) { px(g, INK, x, 14, 6, 5); px(g, '#6a6250', x + 1, 15, 1, 1); } }); } },
  slide: { hint: 'The legs did not move. They slid over the floor, without a sound.', slide: true },
  neck: { hint: 'The head hung too far to one side.', pose(h, t, s) { h.head.rotation.z = 0.62; h.head.rotation.x = 0.06; } },
  arms: { hint: 'The arms were too long.', make(h) { for (const a of [h.armL, h.armR]) a.shoulder.scale.y = 1.34; } },
  feet: { hint: 'The feet pointed backwards.', make(h) { for (const l of [h.legL, h.legR]) l.foot.rotation.y = Math.PI; } },
  hands: { hint: 'There was blood on the hands, up to the wrists.', make(h) { for (const a of [h.armL, h.armR]) { const b = BLOOD(-0.27, 0.085); a.elbow.add(b); const c = BLOOD(-0.05, 0.1); a.hand.add(c); } } },
  twitch: { hint: 'The head jerked now and then, as if something pulled at it.', pose(h, t, s) { const u = (t * 0.83 + s) % 1; if (u < 0.13) { h.head.rotation.z = 0.55 * Math.sin(u / 0.13 * Math.PI) * (Math.floor(t * 0.83 + s) % 2 ? 1 : -1); h.head.rotation.y = 0.35 * Math.sin(u / 0.13 * 9); } } },
};

export function createDisguise({ game, shift }) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)]; let last = null, dark = null;
  const api = {
    on: true, force: null, tell: null, // force: true / false (tests, DEV)
    /** Does the one that has just been put at the end of the hall come dressed up? */
    wear(v, entry) {
      if (!v || v.def.kind !== 'monster' || v.inst.turns || !HALL[v.def.id]) return false; v.inst.style = HALL[v.def.id];
      if (!api.on || entry.dark || entry.of || entry.back || (entry.event && !['door', 'peek'].includes(entry.event))) return false;
      if (!(api.force ?? (Math.random() < (MASK.chance[Math.min(7, game.night)] || 0)))) return false;
      const rng = v.rng, ctx = makeCtx(rng), src = v.look || {}, odd = ['butcher', 'crawler'].includes(v.def.id), pale = !SKINS.includes(src.skin) && ['backwards', 'tall-man', 'spider-arms', 'crawler', 'butcher'].includes(v.def.id);
      const o = { ...(odd ? outfit(rng) : src), face: undefined, skin: pale ? pick(SKINS) : src.skin, height: clamp(src.height ?? 1, 0.92, 1.05), width: clamp(src.width ?? 1, 0.92, 1.08) };
      const h = ctx.makeHumanoid(o), name = api.tell || pick(Object.keys(TELLS).filter((k) => k !== last)), T = TELLS[name], life = T.dead ? null : faceLife(h, rng), skin = css(o.skin), own = Math.random() < MASK.own, phase = Math.random(); last = name;
      if (T.make) T.make(h, skin, ctx); if (T.dead) h.face.frozen = true;
      let m = 0, c = 0, cracked = false;
      const inst = { object: h.root, h, gait: 'custom', speed: clamp(v.inst.speed ?? 1, 0.85, 1.15), waitTime: 3.1, turns: MASK.turns, style: HALL[v.def.id], tell: name, hint: T.hint, mask: true, get m() { return m; },
        update(dt, s) {
          if (life && !c) life.update(dt);
          if (s.moving && !T.slide) ctx.walkCycle(h, s.walkPhase, 1, { armSwing: 0.24 }); else { ctx.idlePose(h, T.dead || T.slide ? 0 : s.t); }
          if (T.pose) T.pose(h, s.t, phase); if (name === 'feet') { h.legL.foot.rotation.x *= -1; h.legR.foot.rotation.x *= -1; }
          const go = s.phase === 'turn' ? s.phaseT > 0.72 : s.phase === 'rejected' ? s.phaseT > 0.12 : c > 0 || (own && s.phase === 'wait' && s.phaseT > 0.9) || inst.torn;
          if (go) c += dt / (s.phase === 'rejected' ? 0.12 : inst.torn ? MASK.tear : 0.6);
          if (c > 0) { // something inside it moves
            if (!cracked) { cracked = true; audio.crack(h.root.position); audio.later(() => audio.crack(h.root.position), 260); }
            const q = Math.min(1, c), j = (k) => (Math.random() - 0.5) * k * q; h.torso.rotation.x = -0.32 * smooth(0.1, 0.8, q) + j(0.16); h.torso.rotation.z = j(0.3); h.head.rotation.set(-0.5 * smooth(0.2, 0.9, q) + j(0.4), j(0.7), 0.5 * smooth(0.3, 0.6, q) + j(0.5));
            for (const [a, sd] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.z = sd * (0.12 + 0.75 * smooth(0.1, 0.7, q)) + j(0.35); a.shoulder.rotation.x = j(0.5); a.elbow.rotation.x = -1.1 * smooth(0.2, 0.9, q) + j(0.6); } h.legL.knee.rotation.x += 0.18 * q;
          }
          if (c >= 1) m = Math.min(1, m + dt / MASK.black);
        },
        step(s) { if (!T.slide) audio.step(h.root.position, 0.4); },
      };
      const real = v.inst.object, at = real.parent; v.real = v.inst; v.real.tell = name; if (!v.real.hint) v.real.hint = T.hint; at.remove(real); inst.object.position.copy(real.position); at.add(inst.object); v.inst = inst; v.shown = inst.object.position.clone(); v.shownRy = 0; return true;
    },
    /** It is inside the doorway and nobody has noticed: now it does not have to pretend any more. */
    tear(v) { if (v && v.real && !v.unmasked) v.inst.torn = true; },
    /** Off with it, at once. The caller sees to the dark. */
    drop(v) {
      if (!v || !v.real || v.unmasked) return false; const mask = v.inst, o = mask.object, r = v.real, ro = r.object, at = o.parent; if (!at) return false; if (api.before) api.before(v);
      ro.position.copy(o.position); if (v.torn < 9) { v.torn = 9; v.z = ro.position.z = MASK.back; } /* (the light was gone: it is back there now, as what it is, and comes) */ if (!r.ownsTransform) ro.rotation.y = o.rotation.y; at.add(ro); at.remove(o); v.inst = r; v.unmasked = true; v.worn = mask.hint; v.front = null; r.waitTime = mask.waitTime; v.shown = ro.position.clone(); v.shownRy = ro.rotation.y; if (!('m' in r)) r.m = 1;
      if (v.phase !== 'jumpscare') { try { r.onPhase && r.onPhase(v.torn != null ? 'approach' : 'rejected', game.sInfo(v)); } catch (e) { console.error(e); } } if (v.torn === 9) { try { for (let i = 0; i < 12; i++) r.update && r.update(1 / 60, game.sInfo(v)); } catch (e) { console.error(e); } } ro.updateMatrixWorld(true); game.disposeLater(o); return true;
    },
    /** The lights, for a moment, with nothing behind it. */
    blink(secs = 0.3) { const at = game.corridor; if (!at || !at.setPower || shift.on || game.dark()) return; dark = { t: 0, secs, at }; audio.lightPop(); },
    update(dt) {
      if (dark) { dark.t += dt; const { t, secs, at } = dark, end = t > secs + 0.2 || at !== game.corridor || shift.on; if (!shift.on && at === game.corridor && !game.outage) at.setPower(end ? 1 : t < 0.04 ? 0.3 : t < secs ? 0 : t < secs + 0.07 ? 0.7 : t < secs + 0.13 ? 0.12 : 1); if (end) dark = null; }
      const v = game.visitor; if (!v || !v.real || v.unmasked) return; if (v.inst.m > 0.05 && !shift.on && !dark) api.blink(0.34); if (v.inst.m >= 1) { api.drop(v); game.fearPulse = 1; if (game.corridor.life) game.corridor.life.kick(1.4); audio.shriek(v.inst.object.position); }
    },
    reset() { dark = null; },
  };
  return api;
}
