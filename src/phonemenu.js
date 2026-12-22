// The menu on a phone: the same screens as the floating panel (menu.js builds both), as an ordinary page with big plain letters.
// Text on the left, buttons on the right; it scrolls if it has to.
import { spanish, tr } from './platform.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';

const CSS = `
#pm { position: fixed; inset: 0; z-index: 7; display: none; box-sizing: border-box; padding: 12px calc(20px + env(safe-area-inset-right)) 12px calc(20px + env(safe-area-inset-left)); gap: 22px;
  background: linear-gradient(90deg, rgba(8,7,5,0.95), rgba(8,7,5,0.86) 55%, rgba(8,7,5,0.6)); color: #f0eadb; font: 600 17px/1.35 -apple-system, system-ui, Roboto, "Segoe UI", sans-serif; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
#pm.on { display: flex; } #pm .l, #pm .r { flex: 1 1 0; min-width: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-y; display: flex; flex-direction: column; } #pm .r { flex: 1.05 1 0; }
#pm .l > :first-child, #pm .r > :first-child { margin-top: auto; } #pm .l > :last-child, #pm .r > :last-child { margin-bottom: auto; }
#pm h1 { margin: 0 0 8px; color: #e0301f; font: 900 clamp(26px, 8.4vh, 38px)/1.05 -apple-system, system-ui, Roboto, sans-serif; letter-spacing: 0.5px; } #pm h1.pale { color: #f0e6cc; }
#pm p { font-size: 18px; margin: 3px 0; max-width: none; line-height: 1.35; } #pm p.big { font-size: 22px; font-weight: 800; } #pm p.dim { font-size: 15px; font-weight: 500; color: #b9b0a0; } #pm p.gap { margin-bottom: 11px; }
#pm .box { margin: 8px 0; padding: 9px 12px; background: rgba(110,24,8,0.55); border-left: 4px solid #ff8a1e; color: #ffd9a8; } #pm .box b { display: block; font-size: 13px; color: #ffb468; }
#pm .row { display: flex; gap: 10px; margin: 5px 0; }
#pm button { all: unset; box-sizing: border-box; flex: 1 1 0; min-width: 0; min-height: 52px; padding: 6px 10px; text-align: center; background: #33372b; border: 3px solid #6f7466; box-shadow: inset 3px 3px 0 rgba(255,255,255,0.1), inset -3px -3px 0 rgba(0,0,0,0.4); color: #fff6e6; font: 800 18px/1.15 -apple-system, system-ui, Roboto, sans-serif; touch-action: manipulation; }
#pm button.main { background: #9c2114; border-color: #e2563f; min-height: 62px; font-size: 21px; } #pm button.small { min-height: 42px; font-size: 15px; } #pm button.num { flex: 0 1 60px; }
/* the first screen: the doors on the right, everything to press on the left and along the bottom */
#pm.home { background: linear-gradient(90deg, rgba(8,7,5,0.9), rgba(8,7,5,0.72) 34%, rgba(8,7,5,0) 60%), linear-gradient(0deg, rgba(8,7,5,0.85), rgba(8,7,5,0) 38%); }
#pm.home .l, #pm.home .r { display: none; } #pm .h { display: none; } #pm.home .h { display: block; position: absolute; inset: 0; }
#pm .h canvas { position: absolute; left: calc(22px + env(safe-area-inset-left)); top: 5%; height: 40%; max-width: 46%; object-fit: contain; object-position: left top; image-rendering: pixelated; animation: pmf 7s infinite; }
@keyframes pmf { 0%, 41%, 43%, 45%, 88%, 100% { opacity: 1; } 42%, 44%, 89% { opacity: 0.35; } }
#pm .h .go { position: absolute; left: calc(22px + env(safe-area-inset-left)); bottom: 82px; width: min(300px, 38%); height: 72px; font-size: 27px; letter-spacing: 1px; animation: pmg 2.4s ease-in-out infinite; } @keyframes pmg { 50% { background: #b82a19; border-color: #ff8a6a; } }
#pm .h .two { position: absolute; left: calc(22px + env(safe-area-inset-left)); bottom: 16px; width: min(300px, 38%); display: flex; gap: 10px; } #pm .h .two button { min-height: 54px; font-size: 15px; }
#pm .h .lift { position: absolute; right: calc(20px + env(safe-area-inset-right)); bottom: 14px; width: 53%; text-align: right; } #pm .h .nights { display: flex; gap: 7px; justify-content: flex-end; }
#pm .h .nights button { flex: 0 1 50px; min-width: 0; height: 50px; min-height: 50px; padding: 0; font-size: 21px; background: #8b8f82; border-color: #5d6157; color: #1b1d16; } #pm .h .nights button.sel { background: #f0a53a; border-color: #ffd890; color: #3a1d05; box-shadow: 0 0 16px rgba(255,160,50,0.65); } #pm .h .nights button.no { background: #34372e; border-color: #4a4e45; color: #7d8274; box-shadow: none; }
#pm .h .sign { display: inline-block; margin-bottom: 9px; padding: 6px 12px; background: rgba(42,28,16,0.94); border: 3px solid #2b2e28; color: #ffc36a; font-size: 17px; font-weight: 800; } #pm .h .sign small { display: inline; margin: 0 0 0 10px; font-size: 15px; font-weight: 700; color: #d99a4a; }
#pm .h .dev { position: absolute; right: calc(14px + env(safe-area-inset-right)); top: 10px; width: 58px; min-height: 36px; font-size: 13px; opacity: 0.6; }
#pm .h .rec { right: calc(82px + env(safe-area-inset-right)); width: 112px; opacity: 1; } #pm .h .who { right: calc(204px + env(safe-area-inset-right)); width: 124px; } #pm.mirror { background: linear-gradient(90deg, rgba(8,7,5,0) 40%, rgba(8,7,5,0.72) 54%); } #pm.mirror .l { flex: 0.86 1 0; pointer-events: none; } #pm.mirror .l h1 { margin: 0; font-size: 22px; text-shadow: 0 2px 6px #000; } #pm.mirror .l > :last-child { margin-bottom: 0; } #pm.mirror .l > :first-child { margin-top: 0; } #pm.mirror .row { margin: 3px 0; gap: 7px; } #pm.mirror .r button { min-height: 44px; padding: 3px 6px; font-size: 14px; } #pm.mirror .r button span { margin-top: 1px; font-size: 13px; }
@media (max-height: 372px) { #pm.mirror .r button { min-height: 38px; padding: 1px 6px; } #pm.mirror .row { margin: 2px 0; } }
@media (max-height: 328px) { #pm.mirror .r button { min-height: 34px; font-size: 13px; padding: 0 6px; } #pm.mirror .r button span { font-size: 12px; margin-top: 0; } #pm.mirror .row { margin: 1.5px 0; } #pm.mirror .r { padding-top: 4px; padding-bottom: 4px; } }
#pm p.mono { font: 700 clamp(12px, 2.1vw, 17px)/1.5 ui-monospace, Menlo, Consolas, monospace; white-space: pre; margin: 0; }
#pm button:active { background: #6e6555; } #pm button.main:active { background: #c93a26; } #pm button span { display: block; margin-top: 3px; font-size: 14px; font-weight: 700; color: #ffb35c; }
`;
// label -> Spanish. Whatever isn't here (names, numbers) stays as it is.
const ES = {
  'YOUR CHARACTER': 'TU PERSONAJE', CHARACTER: 'PERSONAJE', DONE: 'LISTO', RANDOM: 'AL AZAR', 'WATCH THE ARRIVAL': 'VER LA LLEGADA', BODY: 'CUERPO', SKIN: 'PIEL', FACE: 'CARA', HAIR: 'PELO', 'HAIR COLOR': 'COLOR DE PELO', BEARD: 'BARBA', GLASSES: 'LENTES', HAT: 'GORRA', UNIFORM: 'UNIFORME', GLOVES: 'GUANTES', MASK: 'MÁSCARA', RECORDS: 'RÉCORDS', 'YOUR NAME': 'TU NOMBRE', START: 'JUGAR', CONTINUE: 'CONTINUAR', 'NEW GAME': 'JUEGO NUEVO', 'HOW TO PLAY': 'CÓMO SE JUEGA', SETTINGS: 'AJUSTES', BACK: 'REGRESAR', RESUME: 'SEGUIR', RESTART: 'EMPEZAR DE NUEVO', 'MAIN MENU': 'MENÚ PRINCIPAL', PAUSED: 'PAUSA',
  'TRY AGAIN': 'OTRA VEZ', 'NEXT NIGHT': 'SIGUIENTE NOCHE', 'WALK OUTSIDE': 'SALIR A CAMINAR', 'YOU LET IT IN': 'LO DEJASTE ENTRAR', 'WHAT GAVE IT AWAY': 'QUÉ LO DELATABA', 'NIGHT LENGTH': 'DURACIÓN', 'WALK SPEED': 'VELOCIDAD AL CAMINAR', VIBRATION: 'VIBRACIÓN', 'LOOK SPEED': 'VELOCIDAD DE LA CÁMARA', LANGUAGE: 'IDIOMA',
  'CHALLENGE A FRIEND': 'RETA A UN AMIGO', 'TAKE THE CHALLENGE': 'ACEPTAR EL RETO', SHORT: 'CORTA', NORMAL: 'NORMAL', LONG: 'LARGA', SLOW: 'LENTA', FAST: 'RÁPIDA', OFF: 'NO', LOW: 'POCA', FULL: 'TODA', NIGHT: 'NOCHE',
};
const HINTS = { // the death screen, monster by monster
  'It walked backwards. Its face was on the back of its head.': 'Caminaba de espaldas. Tenía la cara en la nuca.', 'Its neck was too long. It had to bend to look at you.': 'Tenía el cuello demasiado largo. Se agachaba para verte.', 'People do not crawl. Its head was upside down.': 'La gente no gatea. Y traía la cabeza al revés.',
  'It kept its hands behind its back. It had too many of them.': 'Escondía las manos atrás. Tenía demasiadas.', 'Its smile kept growing past its face.': 'La sonrisa se le salía de la cara.', 'There was a seam down the middle of his face.': 'Tenía una costura a la mitad de la cara.', 'Nobody human is that big. Or drags a cleaver.': 'Nadie es tan grande. Ni arrastra un machete.',
  'Her head twitched before she reached you.': 'La cabeza le daba tirones antes de llegar contigo.', 'Look at the shoulders. Something was riding on its back.': 'Fíjate en los hombros. Traía algo montado en la espalda.', 'Its eyes were empty black holes. Look at the eyes.': 'Tenía hoyos negros en vez de ojos. Fíjate en los ojos.',
  'Two identical people moving in perfect sync. Nobody walks like that.': 'Eran dos iguales moviéndose al mismo tiempo. Nadie camina así.', 'Its knees bent the wrong way when it walked. Watch the legs.': 'Las rodillas se le doblaban al revés. Fíjate en las piernas.', 'Its feet never touched the floor and it made no footsteps.': 'No pisaba el suelo y no se oían sus pasos.',
  'Its head never stopped pointing at you, even when its body turned away.': 'Su cabeza no dejaba de apuntarte, aunque el cuerpo volteara.', 'It was not human.': 'No era humano.',
};
export const word = (s) => { if (!spanish() || !s) return s; const t = String(s); return ES[t] || HINTS[t] || t.replace(/^< (.*) >$/, (m, a) => `< ${ES[a] || a} >`).replace(/^NIGHT (\d+)$/, 'NOCHE $1').replace(/^NIGHT (\d+) COMPLETE$/, 'NOCHE $1 SUPERADA'); };

/** The name of the game in the cabin's own pixel letters, chipped and dripping. */
function logo() {
  const c = document.createElement('canvas'), k = 4, lines = ["DON'T LET", 'IT IN'], w = pixelTextWidth(lines[0], '5x7', k) + 8; c.width = w; c.height = 2 * 7 * k + 34; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  lines.forEach((t, i) => { const y = 2 + i * (7 * k + 9); pixelText(g, t, 6, y + 3, '#3a0806', { scale: k }); pixelText(g, t, 3, y, i ? '#efe3c4' : '#d42a1c', { scale: k }); });
  const im = g.getImageData(0, 0, w, c.height).data, full = (x, y) => im[(y * w + x) * 4] > 180; // it runs from the lower edges
  g.fillStyle = '#a81b10'; for (let n = 0, q = 0; n < 15 && q < 900; q++) { const x = Math.floor(r() * w), i = r() < 0.6 ? 0 : 1, y = 2 + i * (7 * k + 9) + 7 * k - 1; if (full(x, y) && !full(x, y + 1)) { g.fillRect(x, y + 1, r() < 0.4 ? 2 : 1, 2 + Math.floor(r() * (i ? 14 : 8))); n++; } }
  g.globalCompositeOperation = 'destination-out'; for (let n = 0; n < 70; n++) g.fillRect(Math.floor(r() * w), Math.floor(r() * c.height), 1 + Math.floor(r() * 3), 1);
  return c;
}

export function createPhoneMenu() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'pm'; root.innerHTML = '<div class="l"></div><div class="r"></div><div class="h"></div>'; document.body.appendChild(root);
  const [L, R, H] = root.children; let rows = new Map(), y0 = null;
  for (const n of ['pointerdown', 'pointerup']) root.addEventListener(n, (e) => e.stopPropagation());
  const el = (tag, cls, text, to) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; to.appendChild(e); return e; };
  return {
    root,
    clear() { root.classList.remove('home', 'mirror'); H.textContent = ''; L.textContent = R.textContent = ''; rows = new Map(); y0 = null; L.scrollTop = R.scrollTop = 0; },
    title(t, pale) { root.classList.toggle('mirror', t === 'YOUR CHARACTER'); el('h1', pale ? 'pale' : '', word(t), L); },
    /** lines: [{ text, color, cls: 'big' | 'dim' | 'gap' }] */
    text(lines) { for (const l of lines) if (l.text && l.text.trim()) { const p = el('p', l.cls || '', l.cls === 'mono' ? l.text.replace(/ {3}/g, '  ') : word(l.text).replace(/ {2,}/g, ' · '), L); if (l.color) p.style.color = l.color; } },
    box(head, t) { const d = el('div', 'box', '', L); el('b', '', word(head), d); d.appendChild(document.createTextNode(word(t))); },
    /** Buttons with the same y share a row, as on the panel. */
    button(label, y, fn, { sub, w = 0.62, cls = '' } = {}) {
      const k = y.toFixed(3); let r = rows.get(k); if (!r) { r = el('div', 'row', '', R); rows.set(k, r); }
      const b = el('button', cls + (w < 0.2 ? ' num' : ''), word(label), r); b.type = 'button'; if (sub) el('span', '', word(sub), b); b.addEventListener('click', fn); return b;
    },
    /** The first screen. nights: [{ n, name, open, best }], at: the chosen one; go(n), how, settings, dev (or null). */
    home({ nights, at, go, how, settings, records, look, dev }) {
      root.classList.add('home'); H.appendChild(logo()); let sel = nights.find((q) => q.n === at) || nights[0];
      const b = (cls, t, to, fn) => { const e = el('button', cls, t, to); e.type = 'button'; e.addEventListener('click', fn); return e; };
      const play = b('main go', tr('PLAY', 'JUGAR'), H, () => { if (sel.open) go(sel.n); }), two = el('div', 'two', '', H); b('', tr('HOW TO PLAY', 'CÓMO SE JUEGA'), two, how); b('', tr('SETTINGS', 'AJUSTES'), two, settings); if (look) b('dev who', tr('CHARACTER', 'PERSONAJE'), H, look); if (records) b('dev rec', tr('RECORDS', 'RÉCORDS'), H, records); if (dev) b('dev', 'DEV', H, dev);
      const lift = el('div', 'lift', '', H), sign = el('div', 'sign', '', lift), row = el('div', 'nights', '', lift);
      const paint = () => {
        sign.textContent = sel.open ? `${tr('NIGHT', 'NOCHE')} ${sel.n}: ${sel.name}` : tr(`Survive night ${sel.n - 1} first`, `Primero pasa la noche ${sel.n - 1}`); if (sel.open && sel.best) el('small', '', `${tr('Best', 'Récord')} ${sel.best}`, sign);
        [...row.children].forEach((e, i) => { e.className = (nights[i] === sel ? 'sel' : '') + (nights[i].open ? '' : ' no'); }); play.style.opacity = sel.open ? 1 : 0.4;
      };
      for (const q of nights) b('', String(q.n), row, () => { sel = q; paint(); }); paint();
    },
    show(on) { root.classList.toggle('on', on); },
  };
}
