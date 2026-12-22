// Pesos and what you bought with them. Only looks can be bought (look.js); points and records have nothing to do with it.
// localStorage 'dlii-wallet' = { cash, own: ['hat:3', ...] }.
const KEY = 'dlii-wallet';
export const PAY = {
  base: 60, night: 10,             // a night survived: base + per night number (up to 7)
  home: 15, caught: 25,            // everybody who got down alive; every impostor shot
  grade: { 'A+': 60, A: 40, B: 20 },
  refused: -15, shot: -40,         // a person left behind; an innocent shot
  least: 30, tip: 5,               // never less than this; what people give you themselves (yours even if you do not make it)
};
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return { cash: Math.max(0, Math.min(99999, Math.floor(Number(s && s.cash) || 0))), own: Array.isArray(s && s.own) ? s.own.filter((x) => typeof x === 'string') : [], due: Math.max(0, Math.min(99999, Math.floor(Number(s && s.due) || 0))), paid: !!(s && s.paid) }; } catch (e) { return { cash: 0, own: [], due: 0, paid: false }; } };
let W = load(); const save = () => { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) { /* storage unavailable */ } };
export const wallet = {
  get cash() { return W.cash; }, owns: (id) => W.own.includes(id), get own() { return W.own.slice(); },
  reload() { W = load(); },
  /** The first pay is handed over in the courtyard (hub.js): until you take it, it is owed. paid: that has happened. */
  get due() { return W.due; }, get paid() { return W.paid; }, owe(n) { W.due += Math.round(n); save(); }, collect() { const n = W.due; W.due = 0; W.paid = true; this.add(n); return n; },
  add(n) { W.cash = Math.max(0, Math.min(99999, W.cash + Math.round(n))); save(); },
  /** false: not enough money, or already yours. */
  buy(id, price) { if (W.own.includes(id) || W.cash < price) return false; W.cash -= price; W.own.push(id); save(); return true; },
  /** What is in the envelope: { total, lines: [[English, Spanish, pesos]] }. Nothing is kept here: add() it. */
  count({ won, night = 1, stats = {}, grade = '-' }) {
    const s = stats, lines = [], put = (en, es, n) => { if (n) lines.push([en, es, n]); }, home = Math.max(0, s.home || 0);
    if (!won) { put('TIPS', 'PROPINAS', home * PAY.tip); return { total: home * PAY.tip, lines }; }
    put('THE NIGHT', 'LA NOCHE', PAY.base + PAY.night * Math.min(7, night)); put('PEOPLE HOME', 'GENTE A SALVO', home * PAY.home); put('IMPOSTORS', 'IMPOSTORES', (s.impostors || 0) * PAY.caught); put('GOOD WORK', 'BUEN TRABAJO', PAY.grade[grade] || 0); put('LEFT BEHIND', 'ABANDONADOS', (s.leftBehind || 0) * PAY.refused); put('INNOCENTS', 'INOCENTES', (s.kicked || 0) * PAY.shot);
    return { total: Math.max(PAY.least, lines.reduce((a, l) => a + l[2], 0)), lines };
  },
};
