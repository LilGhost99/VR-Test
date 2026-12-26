// What is kept of the story: which films of the nights have been seen, and the endings. The films are films.js, the last door is last.js.
//   after each of the first six nights   a short film with you in it, once
//   after the seventh                    the one with the keys at your door (last.js): 'desk' he came in, 'home' you shut the door on him
// Nothing has to be found or read. Saved in localStorage 'dlii-story'.
import { NIGHT_FILMS } from './films.js';

export const ENDINGS = { desk: { n: 1, film: 'endDesk', name: ['THE KEYS', 'LAS LLAVES'], sub: ['Somebody has to stay', 'Alguien se tiene que quedar'] }, home: { n: 2, film: 'endHome', name: ['HOME', 'A TU CASA'], sub: ['You shut the door on him', 'Le cerraste la puerta'] } };
const KEY = 'dlii-story', OLD = { desk: 'desk', same: 'desk', dawn: 'home', home: 'home' }; // (there were three endings once)
let D = (() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; return { seen: (Array.isArray(s.seen) ? s.seen : []).filter((n) => NIGHT_FILMS[n]), ends: [...new Set((Array.isArray(s.ends) ? s.ends : []).map((e) => OLD[e]).filter(Boolean))] }; } catch (e) { return { seen: [], ends: [] }; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* storage unavailable */ } };
export const story = {
  get seen() { return D.seen.slice(); }, get ends() { return D.ends.slice(); },
  /** The film that comes after this night, if you have not seen it yet. */
  after(night) { return !D.seen.includes(night) && NIGHT_FILMS[night] || null; },
  saw(night) { if (NIGHT_FILMS[night] && !D.seen.includes(night)) { D.seen.push(night); save(); } },
  /** The one with the keys comes after night 7, and after later ones too until you know both endings. */
  last(night) { return night === 7 || (night > 7 && D.ends.length < 2); },
  end(id) { if (ENDINGS[id] && !D.ends.includes(id)) { D.ends.push(id); save(); } },
};
