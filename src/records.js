// The best nights played on this device, with three letters to sign each. A friend's score that came in with a challenge link is on the list too.
// Kept in localStorage; there is no server (GitHub Pages), so nobody else sees it unless you send them a link.
const KEY = 'dlii-board', NAME = 'dlii-name', MAX = 60;
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const cleanName = (s) => { const t = String(s || '').toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, '').slice(0, 3); return t.length === 3 ? t : ''; };
const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
function load() {
  let L = null; try { L = JSON.parse(get(KEY) || 'null'); } catch (e) { /* corrupt */ }
  if (Array.isArray(L)) return L.filter((e) => e && Number.isFinite(e.p) && Number.isFinite(e.n)).map((e) => ({ id: Number(e.id) || 0, w: cleanName(e.w) || 'AAA', n: Math.floor(e.n), p: Math.round(e.p), g: /^[A-F]\+?$/.test(e.g) ? e.g : '-', r: e.r ? 1 : 0, k: e.k }));
  const out = []; try { const b = JSON.parse(get('dlii-best') || '{}'); for (const n in b) if (Number(b[n]) > 0) out.push({ id: -Number(n), w: name(), n: Number(n), p: Number(b[n]), g: '-', r: 0 }); } catch (e) { /* nothing from before */ }
  put(KEY, JSON.stringify(out)); return out; // (records from before there was a board: once)
}
const name = () => cleanName(get(NAME)) || 'AAA';
const order = (L) => L.sort((a, b) => b.p - a.p || a.id - b.id);
let last = null; // the run just played: { id }
export const records = {
  AZ,
  get name() { return name(); },
  get named() { return !!cleanName(get(NAME)); },
  get last() { return last == null ? null : load().find((e) => e.id === last) || null; },
  forget() { last = null; },
  /** night: 0 = all of them */
  list(night = 0) { return order(load().filter((e) => !night || e.n === night)); },
  nights() { return [...new Set(load().map((e) => e.n))].sort((a, b) => a - b); },
  /** A run is over. Returns its place on the whole board (1 = best). */
  add({ points, grade, night }) {
    if (!(points > 0)) { last = null; return 0; } const L = load(), id = Math.max(0, ...L.map((e) => e.id)) + 1;
    L.push({ id, w: name(), n: night, p: points, g: grade, r: 0 }); last = id; put(KEY, JSON.stringify(order(L).filter((e, i) => i < MAX || e.id === id))); return order(L).findIndex((e) => e.id === id) + 1;
  },
  /** The score a friend sent (once per link). */
  rival(c) { if (!c || !(c.beat > 0)) return; const L = load(), k = `${c.night}.${c.seed}.${c.beat}`; if (L.some((e) => e.k === k)) return; L.push({ id: Math.max(0, ...L.map((e) => e.id)) + 1, w: c.who || 'VIP', n: c.night, p: c.beat, g: '-', r: 1, k }); put(KEY, JSON.stringify(order(L).slice(0, MAX))); },
  /** Three letters: for the run just played, and for the next ones. */
  sign(w) { w = cleanName(w); if (!w) return false; put(NAME, w); if (last != null) { const L = load(), e = L.find((q) => q.id === last); if (e) { e.w = w; put(KEY, JSON.stringify(L)); } } return true; },
  /** Letter i one further (d: 1 / -1). */
  turn(i, d) { const w = name().split(''); w[i] = AZ[(AZ.indexOf(w[i]) + d + AZ.length) % AZ.length]; records.sign(w.join('')); },
};
