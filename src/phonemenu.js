// The menu on a phone: the same screens as the floating panel (menu.js builds both), as an ordinary page with big plain letters.
// Text on the left, buttons on the right; it scrolls if it has to.
import { spanish } from './platform.js';

const CSS = `
#pm { position: fixed; inset: 0; z-index: 7; display: none; box-sizing: border-box; padding: 12px calc(20px + env(safe-area-inset-right)) 12px calc(20px + env(safe-area-inset-left)); gap: 22px;
  background: linear-gradient(90deg, rgba(8,5,4,0.94), rgba(8,5,4,0.8)); color: #f0eadb; font: 600 17px/1.35 -apple-system, system-ui, Roboto, "Segoe UI", sans-serif; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
#pm.on { display: flex; } #pm .l, #pm .r { flex: 1 1 0; min-width: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; touch-action: pan-y; display: flex; flex-direction: column; } #pm .r { flex: 1.05 1 0; }
#pm .l > :first-child, #pm .r > :first-child { margin-top: auto; } #pm .l > :last-child, #pm .r > :last-child { margin-bottom: auto; }
#pm h1 { margin: 0 0 8px; color: #e0301f; font: 900 clamp(26px, 8.4vh, 38px)/1.05 -apple-system, system-ui, Roboto, sans-serif; letter-spacing: 0.5px; } #pm h1.pale { color: #f0e6cc; }
#pm p { font-size: 18px; margin: 3px 0; max-width: none; line-height: 1.35; } #pm p.big { font-size: 22px; font-weight: 800; } #pm p.dim { font-size: 15px; font-weight: 500; color: #b9b0a0; } #pm p.gap { margin-bottom: 11px; }
#pm .box { margin: 8px 0; padding: 9px 12px; background: rgba(110,24,8,0.55); border-left: 4px solid #ff8a1e; color: #ffd9a8; } #pm .box b { display: block; font-size: 13px; color: #ffb468; }
#pm .row { display: flex; gap: 10px; margin: 5px 0; }
#pm button { all: unset; box-sizing: border-box; flex: 1 1 0; min-width: 0; min-height: 52px; padding: 6px 10px; text-align: center; background: #2a2723; border: 2px solid #6b645a; color: #fff6e6; font: 800 18px/1.15 -apple-system, system-ui, Roboto, sans-serif; touch-action: manipulation; }
#pm button.main { background: #9c2114; border-color: #e2563f; min-height: 62px; font-size: 21px; } #pm button.small { min-height: 42px; font-size: 15px; } #pm button.num { flex: 0 1 60px; }
#pm button:active { background: #6e6555; } #pm button.main:active { background: #c93a26; } #pm button span { display: block; margin-top: 3px; font-size: 14px; font-weight: 700; color: #ffb35c; }
`;
// label -> Spanish. Whatever isn't here (names, numbers) stays as it is.
const ES = {
  START: 'JUGAR', CONTINUE: 'CONTINUAR', 'NEW GAME': 'JUEGO NUEVO', 'HOW TO PLAY': 'CÓMO SE JUEGA', SETTINGS: 'AJUSTES', BACK: 'REGRESAR', RESUME: 'SEGUIR', RESTART: 'EMPEZAR DE NUEVO', 'MAIN MENU': 'MENÚ PRINCIPAL', PAUSED: 'PAUSA',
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

export function createPhoneMenu() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'pm'; root.innerHTML = '<div class="l"></div><div class="r"></div>'; document.body.appendChild(root);
  const [L, R] = root.children; let rows = new Map(), y0 = null;
  for (const n of ['pointerdown', 'pointerup']) root.addEventListener(n, (e) => e.stopPropagation());
  const el = (tag, cls, text, to) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; to.appendChild(e); return e; };
  return {
    root,
    clear() { L.textContent = R.textContent = ''; rows = new Map(); y0 = null; L.scrollTop = R.scrollTop = 0; },
    title(t, pale) { el('h1', pale ? 'pale' : '', word(t), L); },
    /** lines: [{ text, color, cls: 'big' | 'dim' | 'gap' }] */
    text(lines) { for (const l of lines) if (l.text && l.text.trim()) { const p = el('p', l.cls || '', word(l.text).replace(/ {2,}/g, ' · '), L); if (l.color) p.style.color = l.color; } },
    box(head, t) { const d = el('div', 'box', '', L); el('b', '', word(head), d); d.appendChild(document.createTextNode(word(t))); },
    /** Buttons with the same y share a row, as on the panel. */
    button(label, y, fn, { sub, w = 0.62, cls = '' } = {}) {
      const k = y.toFixed(3); let r = rows.get(k); if (!r) { r = el('div', 'row', '', R); rows.set(k, r); }
      const b = el('button', cls + (w < 0.2 ? ' num' : ''), word(label), r); b.type = 'button'; if (sub) el('span', '', word(sub), b); b.addEventListener('click', fn); return b;
    },
    show(on) { root.classList.toggle('on', on); },
  };
}
