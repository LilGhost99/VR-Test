// Is this a phone / tablet? (the Quest browser also reports touch, but there people play in VR). ?touch forces it, ?touch=0 turns it off.
const q = new URLSearchParams(location.search), ua = navigator.userAgent || '';
export const TOUCH = q.has('touch') ? q.get('touch') !== '0'
  : !/OculusBrowser|Quest|Wolvic/i.test(ua) && navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Phones can be read in Spanish or English (it follows the phone; SETTINGS changes it). The headset and the PC are in English.
let lang = /^es/i.test(navigator.language || '') ? 'es' : 'en';
try { const s = localStorage.getItem('dlii-lang'); if (s === 'es' || s === 'en') lang = s; } catch (e) { /* storage unavailable */ }
if (q.has('lang')) lang = q.get('lang') === 'es' ? 'es' : 'en';
export const spanish = () => TOUCH && lang === 'es';
export function setLang(l) { lang = l; try { localStorage.setItem('dlii-lang', l); } catch (e) { /* ignore */ } }
/** The right words for the device: how(PC text, phone text, phone text in Spanish). The pixel fonts have no accents: pick words without them. */
export const how = (pc, phone, es) => (TOUCH ? (spanish() && es) || phone : pc);
/** Same words everywhere, Spanish on a Spanish phone. */
export const tr = (en, es) => (spanish() ? es : en);

/** A link from a friend: the same night, the same people, a score to beat. ?n=night&s=seed&b=points&l=length */
export const challenge = (() => {
  const w = (q.get('w') || '').toUpperCase(), n = Number(q.get('n')), s = Number(q.get('s')), b = Number(q.get('b')), l = Number(q.get('l'));
  return n >= 1 && n <= 99 && Number.isInteger(n) && Number.isInteger(s) && s >= 0 && s < 2 ** 31 && b >= 0 && b < 1e7 ? { night: n, seed: s, beat: Math.round(b), floors: [10, 20, 30].includes(l) ? l : 20, who: /^[A-Z0-9]{3}$/.test(w) ? w : null } : null;
})();
export const challengeLink = (c) => `${location.origin}${location.pathname}?n=${c.night}&s=${c.seed}&b=${c.beat}&l=${c.floors}${c.who ? `&w=${c.who}` : ''}`;
