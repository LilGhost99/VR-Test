// Points, the streak and the grade. During the ride only the streak shows (a small xN on the floor display); everything else
// waits for the end. It must never tell on anybody: whoever gets in counts the same at that moment, impostor or not.
export const POINTS = {
  right: 100,            // a right call, times the streak
  quick: 60,             // up to this much more for shutting a monster out while it is still far away, times the streak
  home: [60, 40, 8],     // somebody got to their floor: base + per floor they rode with you (this many at most)
  caught: 300,           // an impostor shot
  shot: -250, lost: -50, // an innocent shot / taken in the hall
  win: 500,              // made it down, times the night (up to 5)
};
export const STEP = 2, TOP = 5;  // right calls in a row for the next multiplier; the highest one
const KEY = 'dlii-best';
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } };
export const bestOf = (night) => Number(load()[night]) || 0;

/** onStreak(mult, up): the multiplier changed (up: true) or the streak broke (false). */
export function createScore({ onStreak = () => {} } = {}) {
  let pts = 0, streak = 0, top = 1, wrong = 0, dead = 0;
  const mult = () => Math.min(TOP, 1 + Math.floor(streak / STEP));
  const add = (n) => { pts = Math.max(0, pts + Math.round(n)); };
  const S = {
    get points() { return pts; }, get mult() { return mult(); }, get streak() { return streak; },
    reset() { pts = streak = wrong = dead = 0; top = 1; onStreak(1, null); },
    /** They are in (whoever they are). real: a person; only that is worth points, and that stays secret until the end. */
    letIn(real) { if (real) add(POINTS.right * mult()); up(); },
    /** The doors shut on something that was not human, z metres away. */
    keptOut(z) { add((POINTS.right + POINTS.quick * Math.max(0, Math.min(1, (z - 2) / 10))) * mult()); up(); },
    /** The doors shut on a person. */
    refused() { wrong++; down(); },
    /** The same, but nobody may notice yet (copy.js: the wrong one of two). */
    left() { wrong++; up(); },
    home(floors) { const [a, b, c] = POINTS.home; add(a + b * Math.min(c, Math.max(1, floors))); },
    bonus(n) { add(n); },
    caught() { add(POINTS.caught); }, shot() { add(POINTS.shot); dead++; down(); }, lost() { add(POINTS.lost); dead += 0.5; },
    /** The run is over. save: it counts for the record. */
    finish(won, night, save = true) {
      if (won) add(POINTS.win * Math.min(5, night));
      const m = wrong + dead * 2, grade = !won ? '-' : m === 0 ? 'A+' : m <= 1 ? 'A' : m <= 2 ? 'B' : m <= 3 ? 'C' : m <= 5 ? 'D' : 'F', old = bestOf(night), record = save && pts > old;
      if (record) { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), [night]: pts })); } catch (e) { /* ignore */ } }
      return { points: pts, grade, best: Math.max(old, save ? pts : 0), record: record && old > 0, top };
    },
  };
  function up() { const m = mult(); streak++; if (mult() !== m) { top = Math.max(top, mult()); onStreak(mult(), true); } }
  function down() { const m = mult(); streak = 0; if (m > 1) onStreak(1, false); }
  return S;
}
