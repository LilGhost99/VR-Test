// Nights (Five Nights at Freddy's style): new mechanics unlock only after you've made it all the way down once.
// Persisted in localStorage under 'dlii-progress' = { night, unlocked }. Storage may be unavailable (private
// mode, file://, quota) -> every access is wrapped and falls back to night 1.

const KEY = 'dlii-progress';
import { how } from './platform.js';
export const MAX_NIGHT = 99;

/**
 * Data-driven night table. `features` is what the game reads (game.features):
 *   stops        how many of the 20 floors the cabin stops at (it skips 0-2 storeys at random between stops)
 *   impostors    how many "humans" in the schedule are not (0 = none)
 *   gun          the revolver and its rounds are in the supply box (gearbox.js: what lies in it follows these flags)
 *   flashlight   a flashlight in the box too, and the power fails on 3-5 floors of the run (flashlight.js)
 *   events       kinds of trouble in the cabin tonight (events.js), the last one is tonight's new one; eventCount: how many
 *   monsterBias  added to the wanted monster difficulty (1..3 ramp) in buildSchedule: tougher mix
 * Card text (5x7 pixel font, keep `line` <= 36 chars): title card shown inside the cabin when the night starts; `intro` lines explain a new mechanic.
 */
export const NIGHTS = [
  { n: 1, sub: '12:00 AM', line: 'Let humans in. Keep the rest out.',
    features: { stops: 9, impostors: 0, gun: false, monsterBias: 0, events: ['door'], eventCount: 1 } },
  { n: 2, sub: '12:00 AM', line: 'They learned to look like us.',
    intro: ['Some of them are not human.', 'Gun and rounds in the wall box.', 'Load it. Drag the bodies out.'],
    features: { stops: 11, impostors: 1, gun: true, monsterBias: 0, events: ['door', 'phone'], eventCount: 2 } },
  { n: 3, sub: '12:00 AM', line: 'There are more of them tonight.',
    features: { stops: 13, impostors: 2, gun: true, monsterBias: 0.5, events: ['door', 'phone', 'roof'], eventCount: 3 } },
  { n: 4, sub: '12:00 AM', line: "It knows which floor you're on.",
    intro: ['The power fails on some floors.', how('Flashlight in the box. X / PC F', 'The flashlight is in the box.'), 'Light their faces. Then decide.'],
    features: {
      stops: 15, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true,
      events: ['door', 'phone', 'roof', 'fuse'], eventCount: 4,
    } },
];

export function clampNight(n) {
  n = Math.floor(Number(n));
  return Number.isFinite(n) ? Math.max(1, Math.min(MAX_NIGHT, n)) : 1;
}

function entry(n) { n = clampNight(n); return NIGHTS[Math.min(n, NIGHTS.length) - 1]; }

/** Features for night n (nights past the table repeat the last row). Always a fresh object. */
export function featuresForNight(n) { return { ...entry(n).features }; }

/** Text for the title card: { night, title, sub, line, intro[] } */
export function nightInfo(n) {
  n = clampNight(n);
  const e = entry(n);
  return {
    night: n, title: `NIGHT ${n}`, sub: e.sub,
    line: n > NIGHTS.length ? 'It is still down there.' : e.line,
    intro: e.n === n && e.intro ? e.intro.slice() : [],
  };
}

/** { night: current night to play, unlocked: highest night reached } — safe defaults on any error. */
export function loadProgress() {
  const p = { night: 1, unlocked: 1 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') {
      if (Number.isFinite(s.unlocked)) p.unlocked = clampNight(s.unlocked);
      if (Number.isFinite(s.night)) p.night = Math.min(clampNight(s.night), p.unlocked);
    }
  } catch (e) { /* storage unavailable or corrupt */ }
  return p;
}

function save(p) { try { localStorage.setItem(KEY, JSON.stringify({ night: p.night, unlocked: p.unlocked })); } catch (e) { /* ignore */ } }

/** Remember the night being played (only nights already unlocked). */
export function setCurrentNight(n) {
  const p = loadProgress();
  n = clampNight(n);
  if (n > p.unlocked) return p;
  p.night = n; save(p); return p;
}

/** Night n was survived: unlock n+1 and make it the current night. */
export function completeNight(n) {
  const p = loadProgress();
  const next = clampNight(clampNight(n) + 1);
  p.unlocked = Math.max(p.unlocked, next);
  p.night = next; save(p); return p;
}
