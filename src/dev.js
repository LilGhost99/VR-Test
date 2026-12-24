// Dev mode: a DEV page on the title and pause menus to try any night,
// visitor, power cut or impostor straight away. A dev run never touches the saved nights.
import { MONSTERS, HUMANS } from './visitors/registry.js';

export const DEV = true; // the DEV button shows for everyone: set to false before a public release

/** What the DEV page edits; a run gets its own copy (game.devRun). */
// ready: start with everything out of the supply box and the revolver loaded; ammo: the box never runs out of rounds
export const dev = { night: 4, visitor: null, dark: 'normal', impostor: 'normal', immortal: true, ammo: true, ready: false, events: 'normal', crew: 'normal', battery: true, length: 20 };

// null = the normal mix, '*monster' / '*human' = only that kind, otherwise a visitor id for every floor
export const visitorList = () => [null, '*monster', '*human', ...MONSTERS.map((m) => m.id), ...HUMANS.map((h) => h.id)];
export function visitorName(id) {
  if (!id) return 'RANDOM MIX';
  if (id === '*monster') return 'ONLY MONSTERS';
  if (id === '*human') return 'ONLY HUMANS';
  const m = MONSTERS.find((d) => d.id === id);
  return `${m ? 'MONSTER' : 'HUMAN'}: ${id.replace(/-/g, ' ').toUpperCase()}`;
}
export const LENGTHS = { 20: 'WHOLE NIGHT', 5: '5 FLOORS', 2: 'COURTYARD NEXT' };

/** The options need their mechanic even on a night that doesn't have it yet. */
export function devFeatures(f, d) {
  if (d.dark === 'all') f.flashlight = true;
  if (d.impostor === 'first') { f.gun = true; f.impostors = Math.max(1, f.impostors || 0); }
  if (d.events === 'copy') { f.gun = true; f.crew = 'all'; } // (it needs people aboard and a way to get rid of one)
  return f;
}

export function devSchedule(schedule, d, rng) {
  const pick = (a) => a[Math.floor(rng() * a.length)];
  schedule.forEach((e, i) => {
    if (d.visitor) {
      const def = d.visitor === '*monster' ? MONSTERS[i % MONSTERS.length] : d.visitor === '*human' ? HUMANS[i % HUMANS.length]
        : [...MONSTERS, ...HUMANS].find((q) => q.id === d.visitor);
      e.def = def; e.kind = def.kind;
      if (e.kind !== 'human') e.impostor = false;
    }
    if (d.events === 'copy' && !d.visitor && e.kind !== 'human' && i !== 1) { e.def = pick(HUMANS); e.kind = 'human'; }
    if (['line', 'self', 'nada', 'cuatas'].includes(d.events) && !d.visitor && i % 2 === 0) { e.def = null; e.kind = 'empty'; e.impostor = false; } // (they need nobody there)
    if (i === 0 && d.impostor === 'first') {
      if (e.kind !== 'human') { e.def = pick(HUMANS); e.kind = 'human'; }
      e.impostor = true;
    } else if (d.impostor === 'none') e.impostor = false;
    if (d.dark !== 'normal') e.dark = d.dark === 'all' && !!e.def;
  });
}
