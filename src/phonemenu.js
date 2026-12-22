// The menu on a phone: the same screens as the floating panel (menu.js builds both), as an ordinary page with big plain letters.
// Text on the left, buttons on the right; it scrolls if it has to.
import { spanish, tr } from './platform.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { icon, FACE } from './icons.js';
import { wallet } from './wallet.js';

const CSS = `
#pm { --ink: #f4ecd6; --dim: #b3a98f; --brass: #d8a748; --line: rgba(216,167,72,0.34); --red: #a62a1b;
  position: fixed; inset: 0; z-index: 7; display: none; box-sizing: border-box; flex-wrap: wrap; align-content: stretch; gap: 0 22px; padding: max(10px, env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left));
  background: radial-gradient(120% 140% at 75% 40%, rgba(16,14,10,0.72), rgba(9,8,6,0.95) 70%); color: var(--ink); font: 600 17px/1.35 system-ui, -apple-system, Roboto, sans-serif; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
#pm.on { display: flex; } #pm small { display: inline; margin: 0; } #pm svg { width: 1.35em; height: 1.35em; flex: none; display: block; }
/* one line on top of every page: the way back, what this is, your money */
#pm .t { flex: 1 0 100%; display: flex; align-items: center; gap: 14px; min-height: 44px; max-height: 48px; } #pm .t:empty { display: none; } #pm h1 { flex: 1; min-width: 0; margin: 0; color: var(--ink); font: 800 28px/1 ${FACE}; letter-spacing: 1.5px; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #pm h1.bad { color: #ff5a40; } #pm h1.good { color: #ffd27a; }
#pm .l, #pm .r { flex: 1 1 0; min-width: 0; height: calc(100% - 52px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; -webkit-overflow-scrolling: touch; touch-action: pan-y; display: flex; flex-direction: column; } #pm .l::-webkit-scrollbar, #pm .r::-webkit-scrollbar { display: none; } #pm .r { flex: 1.05 1 0; } #pm .l:empty, #pm .r:empty { display: none; }
#pm .l > :first-child, #pm .r > :first-child { margin-top: auto; } #pm .l > :last-child, #pm .r > :last-child { margin-bottom: auto; }
#pm p { font-size: 18px; margin: 3px 0; line-height: 1.35; } #pm p.big { font-size: 22px; font-weight: 800; } #pm p.dim { font-size: 15px; font-weight: 500; color: var(--dim); } #pm p.gap { margin-bottom: 11px; }
/* buttons */
#pm button { all: unset; box-sizing: border-box; position: relative; flex: 1 1 0; min-width: 0; min-height: 52px; padding: 6px 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; border-radius: 9px; background: linear-gradient(180deg, rgba(62,60,48,0.95), rgba(40,39,31,0.95)); box-shadow: inset 0 0 0 1.5px rgba(216,200,150,0.22), inset 0 1.5px 0 rgba(255,255,255,0.14), 0 2px 0 rgba(0,0,0,0.5); color: var(--ink); font: 700 19px/1.1 ${FACE}; letter-spacing: 0.7px; touch-action: manipulation; }
#pm button:active { transform: translateY(2px); box-shadow: inset 0 0 0 1.5px var(--brass); filter: brightness(1.25); } #pm button span { display: block; margin-top: 3px; font-size: 15px; font-weight: 700; color: #ffc470; }
#pm button.main { min-height: 62px; font-size: 24px; background: linear-gradient(180deg, #c23a26, #8a1f13); box-shadow: inset 0 0 0 1.5px rgba(255,170,130,0.5), inset 0 1.5px 0 rgba(255,255,255,0.25), 0 3px 0 rgba(0,0,0,0.55); } #pm button.main span { color: #ffdcae; }
#pm button.small { min-height: 42px; font-size: 16px; } #pm button.num { flex: 0 1 60px; } #pm button.back { flex: none; min-height: 42px; flex-direction: row; gap: 4px; padding: 0 14px 0 8px; font-size: 16px; }
#pm .row { display: flex; gap: 10px; margin: 5px 0; flex: none; }
/* a setting: what it is, and its value between two arrows (left third: the one before) */
#pm button.opt { min-height: 54px; padding: 4px 24px; white-space: nowrap; font-size: 15px; color: var(--dim); letter-spacing: 0.9px; } #pm button.opt span { margin-top: 1px; font-size: 19px; color: var(--ink); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; } #pm button.opt svg { position: absolute; top: 50%; width: 24px; height: 24px; margin-top: -12px; left: 5px; color: var(--brass); } #pm button.opt svg + svg { left: auto; right: 5px; } #pm button.opt.cost { box-shadow: inset 0 0 0 1.5px var(--brass); color: #ffc24a; } #pm button.opt.cost span { color: #ffd98a; }
#pm.wide .r { flex: 1 1 100%; } #pm .chip { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 13px 0 8px; border-radius: 17px; background: rgba(20,17,10,0.8); box-shadow: inset 0 0 0 1.5px var(--line); color: #ffd27a; font: 800 19px/1 ${FACE}; letter-spacing: 0.5px; }
#pm .box { margin: 7px 0; padding: 9px 13px; border-radius: 8px; background: rgba(122,30,14,0.5); box-shadow: inset 3px 0 0 #ff8a4a; color: #ffe3c2; font-size: 18px; } #pm .box b { display: block; font: 700 14px/1.3 ${FACE}; letter-spacing: 1px; color: #ffb482; }
/* the end of a night */
#pm .sum { display: flex; align-items: center; gap: 14px; margin: 2px 0 8px; } #pm .stamp { flex: none; width: 74px; height: 74px; box-sizing: border-box; border: 3px solid #e8503a; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #ff6a50; font: 800 38px/1 ${FACE}; transform: rotate(-9deg); box-shadow: inset 0 0 0 3px rgba(9,8,6,1), inset 0 0 0 4.5px rgba(232,80,58,0.6); animation: pms 0.35s cubic-bezier(0.2, 1.6, 0.4, 1) both; } @keyframes pms { from { transform: rotate(8deg) scale(2.2); opacity: 0; } }
#pm .pts { font: 800 34px/1 ${FACE}; letter-spacing: 0.5px; } #pm .pts small { margin-left: 7px; font-size: 16px; color: var(--dim); letter-spacing: 1px; } #pm .sub { margin-top: 5px; font-size: 15px; font-weight: 600; color: var(--dim); } #pm .sub.hot { color: #9fe09a; font-weight: 800; }
#pm .tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; margin: 3px 0; } #pm .tile { padding: 7px 3px 6px; border-radius: 8px; background: rgba(48,46,36,0.72); text-align: center; font: 600 13px/1.1 ${FACE}; color: var(--dim); letter-spacing: 0.3px; } #pm .tile b { display: block; margin-bottom: 2px; font-size: 25px; line-height: 1; color: var(--ink); } #pm .tile.ok b { color: #9fe09a; } #pm .tile.no b { color: #ff8468; } #pm .tile.nil { opacity: 0.5; }
#pm .pay { display: flex; align-items: center; justify-content: space-between; margin: 7px 0 3px; padding: 7px 13px; border-radius: 8px; background: linear-gradient(90deg, rgba(150,112,40,0.5), rgba(96,72,28,0.25)); color: #ffdf9a; font: 800 20px/1.1 ${FACE}; letter-spacing: 0.6px; } #pm .pay i { font-style: normal; font-size: 16px; color: #d8c08a; }
/* how to play */
#pm .cards { display: flex; gap: 12px; flex: none; margin: 0 0 9px; } #pm .card { flex: 1; display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 11px; background: rgba(52,74,46,0.62); box-shadow: inset 0 0 0 1.5px rgba(160,220,140,0.35); font: 700 21px/1.12 ${FACE}; letter-spacing: 0.3px; } #pm .card svg { width: 46px; height: 46px; color: #b5e8a2; stroke-width: 1.5; } #pm .card small { display: block; margin-bottom: 3px; font: inherit; font-size: 15px; color: #c9dcbc; letter-spacing: 1px; } #pm .card.no { background: rgba(122,30,18,0.62); box-shadow: inset 0 0 0 1.5px rgba(255,140,110,0.4); } #pm .card.no svg { color: #ff9a80; } #pm .card.no small { color: #ffc9b4; }
#pm .tips { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; flex: none; } #pm .tip { padding: 10px 8px; border-radius: 10px; background: rgba(48,46,36,0.72); text-align: center; font-size: 15px; line-height: 1.25; } #pm .tip svg { width: 34px; height: 34px; margin: 0 auto 5px; color: var(--brass); } #pm .tip b { display: block; font: 800 17px/1.15 ${FACE}; letter-spacing: 0.4px; color: var(--ink); }
/* records */
#pm table { width: 100%; border-collapse: collapse; font: 700 19px/1.1 ${FACE}; } #pm td { padding: 5px 8px; border-bottom: 1px solid rgba(216,200,150,0.13); } #pm td:first-child { width: 1.6em; color: var(--dim); text-align: right; } #pm td:last-child { text-align: right; font-size: 21px; } #pm tr.top td { color: #ffd27a; } #pm tr.me td { background: rgba(216,167,72,0.2); color: #ffe6ac; } #pm tr.fr td { color: #8fd0df; } #pm td.w { letter-spacing: 2px; }
/* the first screen: the doors on the right, everything to press along the bottom */
#pm.home { background: linear-gradient(90deg, rgba(8,7,5,0.9), rgba(8,7,5,0.66) 36%, rgba(8,7,5,0) 62%), linear-gradient(0deg, rgba(8,7,5,0.88), rgba(8,7,5,0) 40%); }
#pm.home .l, #pm.home .r, #pm.home .t { display: none; } #pm .h { display: none; } #pm.home .h { display: block; position: absolute; inset: 0; --x: calc(22px + env(safe-area-inset-left)); --w: min(372px, 46%); }
#pm .h canvas { position: absolute; left: var(--x); top: 5%; height: 36%; max-width: 44%; object-fit: contain; object-position: left top; image-rendering: pixelated; animation: pmf 7s infinite; }
@keyframes pmf { 0%, 41%, 43%, 45%, 88%, 100% { opacity: 1; } 42%, 44%, 89% { opacity: 0.35; } }
#pm .h .lift { position: absolute; left: var(--x); bottom: calc(max(14px, env(safe-area-inset-bottom)) + 78px); width: var(--w); } #pm .h .sign { margin-bottom: 5px; white-space: nowrap; color: #ffcf82; font: 700 20px/1.1 ${FACE}; letter-spacing: 0.6px; text-shadow: 0 2px 5px #000; } #pm .h .sign small { margin-left: 10px; font-size: 16px; color: var(--dim); }
#pm .h .nights { display: flex; } #pm .h .nights button { isolation: isolate; flex: 1 1 0; height: 48px; min-height: 42px; padding: 0; font-size: 21px; letter-spacing: 0; background: none; box-shadow: none; color: #1d1a12; }
#pm .h .nights button::before { content: ''; position: absolute; z-index: -1; left: 50%; top: 50%; width: clamp(28px, 5.2vw, 44px); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background: radial-gradient(circle at 40% 32%, #d8d2bc, #8d8872 72%); box-shadow: 0 0 0 2.5px #4a4436, 0 0 0 4px #a07c38, inset 0 -2px 3px rgba(0,0,0,0.4); }
#pm .h .nights button.sel { color: #3a1d05; } #pm .h .nights button.sel::before { background: radial-gradient(circle at 45% 38%, #fff3c4, #f7a93a 62%, #c8741a); box-shadow: 0 0 0 2.5px #4a4436, 0 0 0 4px #e8b85a, 0 0 18px 3px rgba(255,160,50,0.7); } #pm .h .nights button.no { color: #857d66; } #pm .h .nights button.no::before { background: #2b2a22; box-shadow: 0 0 0 2.5px #24221b, 0 0 0 4px #5a4a2a; }
#pm .h .go { position: absolute; left: var(--x); bottom: max(14px, env(safe-area-inset-bottom)); width: var(--w); height: 66px; font-size: 31px; letter-spacing: 3px; animation: pmg 2.6s ease-in-out infinite; } @keyframes pmg { 50% { filter: brightness(1.22); } }
#pm .h .tabs { position: absolute; right: calc(16px + env(safe-area-inset-right)); bottom: max(14px, env(safe-area-inset-bottom)); display: flex; gap: 8px; } #pm .h .tabs button { flex: none; width: 84px; height: 62px; padding: 5px 2px; gap: 4px; font-size: 13px; letter-spacing: 0; background: rgba(24,22,16,0.84); } #pm .h .tabs svg { width: 27px; height: 27px; color: var(--brass); }
#pm .h .top { position: absolute; right: calc(16px + env(safe-area-inset-right)); top: max(12px, env(safe-area-inset-top)); display: flex; gap: 9px; align-items: center; } #pm .h .dev { flex: none; min-height: 36px; padding: 0 12px; font-size: 14px; opacity: 0.6; }
@media (max-width: 700px) { #pm .h .tabs { gap: 6px; } #pm .h .tabs button { width: 64px; height: 58px; font-size: 10.5px; } #pm .h .sign { font-size: 17px; } #pm .h .sign small { font-size: 14px; } #pm .tile { font-size: 11.5px; letter-spacing: 0; } #pm button { padding: 6px 6px; } #pm .row > :nth-child(3), #pm .row:has(> :nth-child(3)) button { font-size: 14px; letter-spacing: 0; } #pm .pay { font-size: 17px; white-space: nowrap; } #pm .pay i { font-size: 13.5px; } #pm.mirror .r button.opt { padding: 1px 18px; font-size: 11.5px; letter-spacing: 0.2px; } #pm.mirror .r button.opt span { font-size: 15px; } #pm.mirror button.opt svg { width: 20px; height: 20px; margin-top: -10px; left: 2px; } #pm.mirror button.opt svg + svg { left: auto; right: 2px; } #pm.mirror .r button:not(.opt) { font-size: 14.5px; letter-spacing: 0; white-space: nowrap; } } @media (max-width: 600px) { #pm.home .h { --w: 45%; } #pm .h .tabs button { width: 57px; font-size: 10.5px; } #pm .h .sign { font-size: 15px; } #pm .h .sign small { font-size: 12.5px; margin-left: 7px; } #pm .tile { font-size: 10.5px; } }
/* in front of the mirror: you on the left, the choices on the right */
#pm.mirror { background: linear-gradient(90deg, rgba(8,7,5,0) 38%, rgba(8,7,5,0.78) 54%); } #pm.mirror .t { position: absolute; left: calc(20px + env(safe-area-inset-left)); top: 10px; width: 44%; } #pm.mirror h1 { font-size: 22px; text-shadow: 0 2px 6px #000; } #pm.mirror .r { flex: none; width: 52%; margin-left: auto; height: 100%; } #pm.mirror .l { display: none; } #pm.mirror .row { margin: 2.5px 0; gap: 6px; } #pm.mirror button.opt { min-height: 45px; font-size: 13px; } #pm.mirror button.opt span { font-size: 17px; margin-top: 0; } #pm.mirror .r button:not(.opt) { min-height: 48px; padding: 3px 8px; font-size: 18px; } #pm.mirror .r button:not(.opt) span { margin-top: 0; font-size: 14px; }
@media (max-height: 372px) { #pm.mirror { padding-top: 6px; padding-bottom: 6px; } #pm.mirror .r button.opt { min-height: 38px; padding-top: 1px; padding-bottom: 1px; font-size: 12px; } #pm.mirror .r button.opt span { font-size: 16px; line-height: 1; } #pm.mirror .r button:not(.opt) { min-height: 42px; } #pm .t { min-height: 42px; } #pm .tile { padding: 5px 3px 4px; } #pm .tile b { font-size: 21px; } #pm .stamp { width: 62px; height: 62px; font-size: 31px; } #pm .pts { font-size: 28px; } #pm .card { padding: 8px 13px; font-size: 18px; } #pm .card svg { width: 36px; height: 36px; } #pm .tip { padding: 7px 6px; } #pm .tip svg { width: 27px; height: 27px; } #pm .row { margin: 4px 0; } #pm td { padding: 3px 8px; } #pm .box { margin: 4px 0; padding: 6px 12px; font-size: 16px; } }
@media (max-height: 328px) { #pm.mirror .r button.opt { min-height: 35px; font-size: 11.5px; } #pm.mirror .r button.opt span { font-size: 15px; } #pm.mirror .r button:not(.opt) { min-height: 38px; font-size: 16px; } #pm.mirror .r button:not(.opt) span { font-size: 12px; } #pm.mirror .row { margin: 1.5px 0; } }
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
const NAMES = { // who it was
  Backknees: 'El de las rodillas al revés', 'Neck Snap': 'La del cuello roto', 'Open Face': 'Cara Abierta', 'The Butcher': 'El Carnicero', 'The Crawler': 'El que gatea', 'The Floater': 'La que flota', 'The Hollow': 'El Hueco', 'The Reversed': 'El Volteado', 'The Rider': 'El que carga a otro', 'The Smiler': 'El Sonriente', 'The Spider': 'La Araña', 'The Tall Man': 'El Alto', 'The Twins': 'Los Gemelos', 'The Watcher': 'El que te mira', It: 'Eso',
  'The one on the roof': 'El del techo', 'Whatever lives in the shaft': 'Lo que vive en el cubo', 'The one behind you': 'El que estaba atrás de ti', 'The one that listens': 'El que escucha',
};
export const word = (s) => { if (!spanish() || !s) return s; const t = String(s); return ES[t] || HINTS[t] || NAMES[t] || t.replace(/^< (.*) >$/, (m, a) => `< ${ES[a] || a} >`).replace(/^NIGHT (\d+)$/, 'NOCHE $1').replace(/^NIGHT (\d+) COMPLETE$/, 'NOCHE $1 SUPERADA'); };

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
  const root = document.createElement('div'); root.id = 'pm'; root.innerHTML = '<div class="t"></div><div class="l"></div><div class="r"></div><div class="h"></div>'; document.body.appendChild(root);
  const [T, L, R, H] = root.children; let rows = new Map(), page = '', kept = [0, 0];
  for (const n of ['pointerdown', 'pointerup']) root.addEventListener(n, (e) => e.stopPropagation());
  const el = (tag, cls, text, to) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; to.appendChild(e); return e; };
  const pic = (e, ...n) => { for (const q of n) e.insertAdjacentHTML('beforeend', icon(q)); return e; };
  const press = (cls, t, to, fn, ic) => { const e = el('button', cls, '', to); e.type = 'button'; if (ic) pic(e, ic); e.appendChild(document.createTextNode(t)); e.addEventListener('click', fn); return e; };
  const wide = () => root.classList.toggle('wide', !L.firstChild);
  return {
    root,
    clear() { kept = [L.scrollTop, R.scrollTop]; root.classList.remove('home', 'mirror', 'wide'); T.textContent = H.textContent = L.textContent = R.textContent = ''; rows = new Map(); L.scrollTop = R.scrollTop = 0; },
    title(t, pale) { const same = t === page; page = t; root.classList.toggle('mirror', t === 'YOUR CHARACTER'); el('h1', /COMPLETE$/.test(t) ? 'good' : /^YOU (LET|HIT)|^LO DEJ|^TOCASTE/.test(t) ? 'bad' : '', word(t), T); if (same) requestAnimationFrame(() => { if (page === t) { L.scrollTop = kept[0]; R.scrollTop = kept[1]; } }); }, // (a changed setting must not throw the page back to its top)
    /** lines: [{ text, color, cls: 'big' | 'dim' | 'gap' }] */
    text(lines) { for (const l of lines) if (l.text && l.text.trim()) { const p = el('p', l.cls || '', word(l.text).replace(/ {2,}/g, ' · '), L); if (l.color) p.style.color = l.color; } wide(); },
    box(head, t) { const d = el('div', 'box', '', L); el('b', '', word(head), d); d.appendChild(document.createTextNode(word(t))); },
    /** Buttons with the same y share a row, as on the panel. fn(-1) when the left arrow of a setting was touched. */
    button(label, y, fn, { sub, w = 0.62, cls = '' } = {}) {
      if (label === 'BACK') { const b = press('back', word(label), T, () => fn(), 'back'); T.insertBefore(b, T.firstChild); wide(); return b; }
      const k = y.toFixed(3); let r = rows.get(k); if (!r) { r = el('div', 'row', '', R); rows.set(k, r); }
      const opt = sub && /^< .* >/.test(sub), b = el('button', cls + (w < 0.2 ? ' num' : '') + (opt ? ' opt' : '') + (opt && /\$/.test(sub) ? ' cost' : ''), word(label), r); b.type = 'button';
      if (opt) { const m = /^< (.*) >(.*)$/.exec(sub); if (m[2].trim()) b.firstChild.nodeValue += ` ${m[2].trim()}`; el('span', '', word(m[1]), b); pic(b, 'prev', 'next'); } else if (sub) el('span', '', word(sub), b);
      b.addEventListener('click', (e) => { const q = b.getBoundingClientRect(); fn(opt && e.clientX && e.clientX - q.left < q.width * 0.33 ? -1 : 1); }); wide(); return b;
    },
    /** The end of a run. d: what menu.js was shown (score, stats, pay, cash, beat ...), won, ending: { text, color }. */
    result(d, won, ending) {
      const s = d.stats || {}, r = d.score, t = (a, b) => tr(a, b);
      if (!won) { el('p', 'big', `${t('Floor', 'Piso')} ${d.floor ?? '?'} · ${word(d.name || 'It')}`, L); this.box(d.why || 'WHAT GAVE IT AWAY', d.hint || 'It was not human.'); }
      if (r) {
        const a = el('div', 'sum', '', L); if (r.grade && r.grade !== '-') el('div', 'stamp', r.grade, a); const c = el('div', '', '', a), p = el('div', 'pts', String(r.points), c); el('small', '', t('POINTS', 'PUNTOS'), p);
        const [txt, hot] = d.beat ? (r.points > d.beat ? [t(`YOU BEAT YOUR FRIEND (${d.beat})`, `LE GANASTE A TU AMIGO (${d.beat})`), 1] : [t(`Your friend still wins with ${d.beat}`, `Tu amigo te sigue ganando con ${d.beat}`), 0]) : r.record ? [t('NEW RECORD', 'NUEVO RÉCORD'), 1] : r.best ? [t(`Best ${r.best} · Streak x${r.top}`, `Récord ${r.best} · Racha x${r.top}`), 0] : ['', 0]; if (txt) el('div', 'sub' + (hot ? ' hot' : ''), txt, c);
      }
      const g = el('div', 'tiles', '', L), tile = (n, label, good) => { const e = el('div', 'tile' + (!n ? ' nil' : good ? ' ok' : ' no'), '', g); el('b', '', String(n || 0), e); e.appendChild(document.createTextNode(label)); };
      tile(s.saved, t('Saved', 'Salvados'), true); tile(s.blocked, t('Monsters', 'Monstruos'), true); tile(s.impostors, t('Impostors', 'Impostores'), true); tile((s.leftBehind || 0) + (s.lost || 0) + (s.kicked || 0), t('Lost', 'Perdidos'), false);
      if (d.pay && d.pay.total) { const e = el('div', 'pay', `${t('PAY', 'PAGA')} $${d.pay.total}`, L); el('i', '', `${t('YOU HAVE', 'TIENES')} $${d.cash ?? 0}`, e); }
      if (ending) { const p = el('p', 'dim', ending.text, L); p.style.marginTop = '6px'; }
    },
    /** How to play, in pictures. */
    how() {
      const t = (a, b) => tr(a, b), c = el('div', 'cards', '', R), card = (cls, ic, a, b) => { const e = pic(el('div', 'card' + cls, '', c), ic), d = el('div', '', '', e); el('small', '', a, d); d.appendChild(document.createTextNode(b)); }, g = el('div', 'tips', '', R), tip = (ic, a, b) => { const e = pic(el('div', 'tip', '', g), ic); el('b', '', a, e); e.appendChild(document.createTextNode(b)); };
      card('', 'person', t('HUMAN', 'ES HUMANO'), t('Let them in', 'Déjalo entrar')); card(' no', 'monster', t('NOT HUMAN', 'NO ES HUMANO'), t('Tap CLOSE', 'Toca CERRAR'));
      tip('walk', t('Left thumb', 'Pulgar izquierdo'), t('You walk', 'Caminas')); tip('eye', t('Right thumb', 'Pulgar derecho'), t('You look round', 'Volteas a ver')); tip('tap', t('Tap things', 'Toca las cosas'), t('To use them', 'Para usarlas')); tip('trophy', t('In a row', 'Aciertos seguidos'), t('x2, x3... a mistake: x1', 'x2, x3... si fallas: x1'));
    },
    /** rows: [{ i, w, n, g, p, me, friend }] */
    table(list, none) { if (!list.length) { el('p', 'big', none, L); wide(); return; } const t = el('table', '', '', L); for (const q of list) { const r = el('tr', q.me ? 'me' : q.friend ? 'fr' : q.i === 1 ? 'top' : '', '', t); el('td', '', String(q.i), r); el('td', 'w', q.w, r); el('td', '', q.friend ? tr('FRIEND', 'AMIGO') : `${tr('NIGHT', 'NOCHE')} ${q.n}`, r); el('td', '', q.g === '-' ? '' : q.g, r); el('td', '', String(q.p), r); } wide(); },
    /** The first screen. nights: [{ n, name, open, best }], at: the chosen one; go(n), how, settings, dev (or null). */
    home({ nights, at, go, how, settings, records, look, dev }) {
      page = 'home'; root.classList.add('home'); H.appendChild(logo()); let sel = nights.find((q) => q.n === at) || nights[0];
      const lift = el('div', 'lift', '', H), sign = el('div', 'sign', '', lift), row = el('div', 'nights', '', lift), play = press('main go', tr('PLAY', 'JUGAR'), H, () => { if (sel.open) go(sel.n); });
      const tabs = el('div', 'tabs', '', H); if (look) press('who', tr('CHARACTER', 'PERSONAJE'), tabs, look, 'mask'); if (records) press('rec', tr('RECORDS', 'RÉCORDS'), tabs, records, 'trophy'); press('', tr('HELP', 'AYUDA'), tabs, how, 'help'); press('', tr('SETTINGS', 'AJUSTES'), tabs, settings, 'gear');
      const top = el('div', 'top', '', H); if (wallet.cash) pic(el('div', 'chip', '', top), 'coin').appendChild(document.createTextNode(`$${wallet.cash}`)); if (dev) press('dev', 'DEV', top, dev);
      const paint = () => {
        sign.textContent = sel.open ? `${tr('NIGHT', 'NOCHE')} ${sel.n}: ${sel.name}` : tr(`Survive night ${sel.n - 1} first`, `Primero pasa la noche ${sel.n - 1}`); if (sel.open && sel.best) el('small', '', `${tr('Best', 'Récord')} ${sel.best}`, sign);
        [...row.children].forEach((e, i) => { e.className = (nights[i] === sel ? 'sel' : '') + (nights[i].open ? '' : ' no'); }); play.style.opacity = sel.open ? 1 : 0.4;
      };
      for (const q of nights) press('', String(q.n), row, () => { sel = q; paint(); }); paint();
    },
    show(on) { root.classList.toggle('on', on); },
  };
}
