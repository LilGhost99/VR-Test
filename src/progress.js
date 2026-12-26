// Nights (Five Nights at Freddy's style): new mechanics unlock only after you've made it all the way down once.
// Persisted in localStorage under 'dlii-progress' = { night, unlocked }. Storage may be unavailable (private
// mode, file://, quota) -> every access is wrapped and falls back to night 1.

const KEY = 'dlii-progress';
import { how, tr } from './platform.js';
export const MAX_NIGHT = 99;

/**
 * Data-driven night table. `features` is what the game reads (game.features):
 *   stops        how many of the 20 floors the cabin stops at (it skips 0-2 storeys at random between stops)
 *   impostors    how many "humans" in the schedule are not (0 = none)
 *   gun          the revolver and its rounds are in the supply box (gearbox.js: what lies in it follows these flags)
 *   crew         what passengers do: 'off' (they ride down with you), 'calm' (they also get off at their floor), otherwise everything (crew.js)
 *   jam          how often the doors jam on a monster, besides the events (at least once a night)
 *   ghosts       apparitions of the night, each once (ev/ghosts.js)
 *   ONE NEW THING PER NIGHT: whoever starts must understand night 1 without reading anything.
 *   turn         at least one monster that passes for a person and a dead CLOSE button in front of it, and one in front of a person (dud.js)
 *   flashlight   a flashlight in the box too, and the power fails on 3-5 floors of the run (flashlight.js)
 *   events       kinds of trouble in the cabin tonight (events.js), eventCount: how many; fresh: the new ones, they always happen
 *   monsterBias  added to the wanted monster difficulty (1..3 ramp) in buildSchedule: tougher mix
 * Card text (5x7 pixel font, keep `line` <= 36 chars): title card shown inside the cabin when the night starts; `intro` lines explain a new mechanic.
 */
export const NIGHTS = [
  { n: 1, name: ['Open or shut', 'Abrir o cerrar'], sub: '12:00 AM', line: 'Let humans in. Keep the rest out.', es: 'Si es humano, abre. Si no, cierra.',
    features: { stops: 7, impostors: 0, gun: false, monsterBias: 0, events: [], eventCount: 0, crew: 'off' } },
  { n: 2, name: ['The gun', 'La pistola'], sub: '12:00 AM', line: 'They learned to look like us.', es: 'Aprendieron a parecerse.',
    intro: ['Some of them are not human.', 'Gun and rounds in the wall box.', 'Load it. Drag the bodies out.'],
    introEs: ['Algunos no son humanos.', 'Pistola y balas en la caja.', 'Cárgala. Saca los cuerpos.'],
    features: { stops: 9, impostors: 1, gun: true, monsterBias: 0, events: [], eventCount: 0, jam: 0.35, ghosts: ['peek'], crew: 'calm' } },
  { n: 3, name: ['The power cuts', 'Los apagones'], sub: '12:00 AM', line: "It knows which floor you're on.", es: 'Sabe en qué piso vas.',
    intro: ['The power fails on some floors.', how('Flashlight in the box. X / PC F', 'The flashlight is in the box.'), 'Light their faces. Then decide.'],
    introEs: ['La luz se va en unos pisos.', 'Hay una linterna en la caja.', 'Alumbra su cara. Luego decide.'],
    features: { stops: 11, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true, events: ['bounce'], fresh: ['bounce'], old: [], odd: [], eventCount: 1, ghosts: ['nada', 'peek'], jam: 0.25 } },
  { n: 4, name: ['The roof', 'El techo'], sub: '12:00 AM', line: 'Not everything uses the doors.', es: 'No todo entra por la puerta.',
    intro: ['There is a hatch above you.', 'If it opens, pull the chain.'], introEs: ['Arriba hay una trampilla.', 'Si se abre, jala la cadena.'],
    features: { stops: 12, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true, events: ['two', 'loop', 'roof'], fresh: ['roof', 'roof'], old: [], odd: ['two', 'loop'], eventCount: 3, ghosts: ['line', 'peek'], jam: 0.25 } },
  { n: 5, name: ['The box', 'La caja'], sub: '12:00 AM', line: 'It says DO NOT OPEN.', es: 'Dice NO ABRIR.',
    intro: ['The wires in here are old.', 'Under the buttons there is a panel.', 'Join the ones that match.'], introEs: ['Los cables ya están viejos.', 'Abajo de los botones hay un panel.', 'Une los que son iguales.'],
    features: { stops: 13, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true, events: ['two', 'loop', 'panic', 'copy', 'roof', 'fuse'], fresh: ['fuse', 'fuse'], old: ['roof'], odd: ['copy', 'panic', 'two', 'loop'], eventCount: 4, ghosts: ['self', 'peek'], jam: 0.25 } },
  { n: 6, name: ['The crank', 'La manivela'], sub: '12:00 AM', line: 'It hears you.', es: 'Te está oyendo.',
    intro: ['If the motor dies, wind it down.', 'The crank is behind you.', 'Red lamp: do not turn it.'], introEs: ['Si se para el motor, bájalo tú.', 'La manivela está atrás de ti.', 'Foco rojo: no le muevas.'],
    features: { stops: 14, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true, events: ['panic', 'copy', 'still', 'behind', 'roof', 'fuse', 'crank'], fresh: ['crank', 'crank'], old: ['roof', 'fuse'], odd: ['behind', 'still', 'copy', 'panic'], eventCount: 4, ghosts: ['cuatas', 'peek'], jam: 0.25 } },
  { n: 7, name: ['All the way down', 'Hasta abajo'], sub: '12:00 AM', line: 'It goes lower than the lobby.', es: 'Baja más que el lobby.',
    intro: ['The cable will not last the night.', 'Red lever: emergency brake.'], introEs: ['El cable no va a aguantar.', 'Palanca roja: el freno.'],
    features: { stops: 14, impostors: 2, gun: true, monsterBias: 0.5, flashlight: true, events: ['roof', 'fuse', 'crank', 'cable'], fresh: ['cable'], old: ['roof', 'fuse', 'crank'], odd: [], eventCount: 4, ghosts: ['cuatas', 'line', 'peek'], jam: 0.25, basement: true } },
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
    night: n, title: tr(`NIGHT ${n}`, `NOCHE ${n}`), sub: e.sub,
    line: n > NIGHTS.length ? tr('It is still down there.', 'Sigue ahí abajo.') : tr(e.line, e.es),
    intro: e.n === n && e.intro ? tr(e.intro, e.introEs).slice() : [],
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
