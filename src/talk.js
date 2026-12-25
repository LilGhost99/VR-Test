// Conversations in the cabin. On the way down somebody may turn to you and ask something that can be answered with yes or no; nobody has to answer.
//   Headset: nod or shake your head. Phone: two small buttons that are only there meanwhile. PC: Y / N.
// Everybody has things of their own to ask, one after another as the night goes on; sometimes two of them talk to each other instead.
//
// NOTHING HERE IS PROOF. Whoever is not a person asks exactly the same things in the same words. Now and then somebody answers with your own word: they do it
// more often, but people do it too. What an answer can change: fx (see `after`): next = gets off at the next stop, stay = rides with you to the bottom,
// watch = tells you later whom they do not trust, help = leans on jammed doors. Kind answers are remembered (crew.trust) and thanked at the door.
//
// A line: [English, Spanish], two rows of 32 letters at most. A question: { q, y, n, m (you said nothing), fx: { y, n } }.
import * as THREE from 'three';
import { makeRng } from './psx.js';
import { spanish, TOUCH } from './platform.js';
import { audio } from './audio.js';

const Q = (en, es, yen, yes, nen, nes, fx = null) => ({ q: [en, es], y: [yen, yes], n: [nen, nes], fx });
export const TALK = {
  schoolgirl: [
    Q('DID MY MOM COME DOWN ALREADY?', '¿NO HA BAJADO MI MAMÁ?', 'REALLY? THEN SHE IS WAITING.', '¿DE VERAS? ENTONCES ME ESTÁ ESPERANDO.', 'SHE SAID FIVE MINUTES.', 'ME DIJO QUE CINCO MINUTOS.'),
    Q('CAN I STAY NEXT TO YOU?', '¿ME PUEDO QUEDAR JUNTO A TI?', 'THANKS. I WILL NOT BOTHER YOU.', 'GRACIAS. NO TE MOLESTO.', 'OKAY. I WILL STAY IN THE CORNER.', 'BUENO. ME QUEDO EN LA ESQUINA.', { y: 'stay' }),
    Q('IF IT LOOKS LIKE MY MOM, DO I GO?', 'SI SE PARECE A MI MAMÁ, ¿ME BAJO?', 'AND WHAT IF IT IS NOT HER?', '¿Y SI NO ES ELLA?', 'LAST TIME SHE DID NOT BLINK.', 'LA OTRA VEZ NO PARPADEABA.'),
  ],
  worker: [
    Q('DID ANYBODY CHECK THIS CABLE?', '¿Y ESTE CABLE YA LO REVISARON?', 'GOOD. I HUNG ONE JUST LIKE IT.', 'QUÉ BUENO. YO COLGUÉ UNO IGUALITO.', 'THEN DO NOT JUMP, BOSS.', 'ENTONCES NI BRINQUE, JEFE.'),
    Q('DID THEY TELL YOU ABOUT THE MISSING FLOOR?', '¿YA LE CONTARON DEL PISO QUE FALTA?', 'THEN YOU KNOW WHY IT HAS NO BUTTON.', 'ENTONCES YA SABE POR QUÉ NO TIENE BOTÓN.', 'WE WALLED IT UP. FROM THE INSIDE.', 'LO TAPIAMOS. DESDE ADENTRO.'),
    Q('IF THE DOORS JAM, DO I HELP YOU?', 'SI SE ATORA LA PUERTA, ¿LE AYUDO?', 'DONE. COUNT ON ME.', 'YA ESTÁ. CUENTE CONMIGO.', 'WHATEVER YOU SAY.', 'COMO USTED DIGA.', { y: 'help' }),
  ],
  hoodie: [
    Q('ARE YOU ALWAYS THIS QUIET?', '¿SIEMPRE HABLAS ASÍ DE POCO?', 'I LIKE THAT.', 'ME CAES BIEN.', 'HA. IF YOU SAY SO.', 'JA. SI TÚ LO DICES.'),
    Q('DID YOU SEE WHO GOT OFF BEFORE?', '¿TE FIJASTE QUIÉN SE BAJÓ ANTES?', 'AND DID THEY HAVE A SHADOW?', '¿Y TENÍA SOMBRA?', 'NOBODY EVER LOOKS.', 'NUNCA NADIE SE FIJA.'),
    Q('SHOULD I WATCH THE OTHERS FOR YOU?', '¿QUIERES QUE VIGILE A LOS DEMÁS?', 'OKAY. I WILL TELL YOU.', 'VA. YO TE AVISO.', 'THEN YOU DO IT.', 'ENTONCES HAZLO TÚ.', { y: 'watch' }),
  ],
  'old-man': [
    Q('WERE YOU HERE IN FIFTY-SEVEN?', '¿USTED YA ESTABA AQUÍ EN EL 57?', 'WELL, IT DOES NOT SHOW.', 'PUES NO SE LE NOTA.', 'THE ANGEL FELL THAT NIGHT. SO DID WE.', 'ESA NOCHE SE CAYÓ EL ÁNGEL. Y NOSOTROS.'),
    Q('MY WIFE LIVES ON TWO. DO YOU KNOW HER?', 'MI ESPOSA VIVE EN EL DOS. ¿LA CONOCE?', 'SHE DIED IN MAY.', 'SE MURIÓ EN MAYO.', 'SHE STILL CALLS ME AT NIGHT.', 'TODAVÍA ME HABLA EN LAS NOCHES.'),
    Q('WILL YOU WAIT IF I AM SLOW?', 'SI ME TARDO EN BAJAR, ¿ME ESPERA?', 'GOD BLESS YOU.', 'DIOS SE LO PAGUE.', 'I GO AS FAST AS I CAN.', 'VOY LO MÁS RÁPIDO QUE PUEDO.'),
  ],
  injured: [
    Q('DOES IT LOOK BAD?', '¿SE ME VE MUY FEO?', 'I KNEW IT.', 'YA SABÍA.', 'THEN WHY ARE YOU STARING?', '¿ENTONCES POR QUÉ ME VES ASÍ?'),
    Q('DO YOU THINK IT FOLLOWED ME?', '¿CREES QUE ME HAYA SEGUIDO?', 'DO NOT OPEN. PLEASE.', 'NO ABRAS. POR FAVOR.', 'IT DOES NOT NEED TO HURRY.', 'ES QUE NO TIENE PRISA.'),
    Q('IF I FALL ASLEEP, WILL YOU WAKE ME?', 'SI ME DUERMO, ¿ME DESPIERTAS?', 'PROMISE ME.', 'PROMÉTEMELO.', 'THEN KEEP TALKING TO ME.', 'ENTONCES NO DEJES DE HABLARME.', { y: 'stay' }),
  ],
  nurse: [
    Q('DO YOU FEEL ALL RIGHT?', '¿TE SIENTES BIEN?', 'YOUR HANDS ARE SHAKING.', 'TE ESTÁN TEMBLANDO LAS MANOS.', 'BREATHE SLOWLY. LIKE THAT.', 'RESPIRA DESPACIO. ASÍ.'),
    Q('EVER SEEN SOMEBODY WITHOUT A PULSE?', '¿HAS VISTO A ALGUIEN SIN PULSO?', 'WALKING, I MEAN.', 'CAMINANDO, DIGO.', 'I HAVE. IT SAID GOOD NIGHT.', 'YO SÍ. ME DIO LAS BUENAS NOCHES.'),
    Q('CAN YOU LEAVE ME AT THE NEXT ONE?', '¿ME DEJAS EN EL QUE SIGUE?', 'THANKS. I AM ON CALL.', 'GRACIAS. ESTOY DE GUARDIA.', 'THEY CAN WAIT. THEY ALWAYS DO.', 'QUE ESPEREN. SIEMPRE ESPERAN.', { y: 'next' }),
  ],
  'phone-guy': [
    Q('DO YOU GET A SIGNAL IN HERE?', '¿A TI SÍ TE AGARRA LA SEÑAL?', 'THEN IT IS ONLY ME.', 'ENTONCES NADA MÁS SOY YO.', 'WELL, THEY KEEP CALLING ME.', 'PUES A MÍ ME SIGUEN MARCANDO.'),
    Q('IT IS MY OWN NUMBER. DO I ANSWER?', 'ES MI PROPIO NÚMERO. ¿CONTESTO?', 'IT ONLY BREATHES.', 'NADA MÁS SE OYE QUE RESPIRA.', 'GOOD. IT STOPPED.', 'YA. DEJÓ DE SONAR.'),
    Q('CAN I TAKE YOUR PICTURE?', '¿TE PUEDO TOMAR UNA FOTO?', 'HEY. THERE IS SOMEBODY BEHIND YOU.', 'OYE. ATRÁS DE TI SALE ALGUIEN.', 'TOO LATE. I DID ALREADY.', 'YA NI MODO. YA TE LA TOMÉ.'),
  ],
  drunk: [
    Q('WANT A SIP?', '¿GUSTAS UN TRAGUITO?', 'HA! BUY YOUR OWN.', '¡JA! CÓMPRATE EL TUYO.', 'MORE FOR ME.', 'MÁS PARA MÍ.'),
    Q('ARE WE GOING UP?', '¿VAMOS PARA ARRIBA?', 'I KNEW IT.', '¡YA DECÍA YO!', 'TELL THAT TO MY STOMACH.', 'DÍSELO A MI PANZA.'),
    Q('ARE THERE TWO OF YOU?', '¿USTEDES SON DOS?', 'THE OTHER ONE IS UGLY.', 'EL OTRO ESTÁ BIEN FEO.', 'THEN WHO IS THAT?', '¿ENTONCES ÉSE QUIÉN ES?'),
  ],
  salaryman: [
    Q('IS THIS THING EVER ON TIME?', '¿ESTA COSA ALGUNA VEZ LLEGA A TIEMPO?', 'NEVER WITH ME.', 'CONMIGO NUNCA.', 'THAT MAKES TWO OF US.', 'YA SOMOS DOS.'),
    Q('DO THEY PAY YOU WELL, AT LEAST?', '¿SIQUIERA TE PAGAN BIEN?', 'THEN THEY KNOW SOMETHING.', 'ENTONCES ALGO SABEN.', 'SAME EVERYWHERE.', 'EN TODOS LADOS ES IGUAL.'),
    Q('DID MY BOSS GET ON HERE?', '¿NO SE SUBIÓ MI JEFE?', 'WAS HE SMILING? HE NEVER SMILES.', '¿Y SONREÍA? ÉL NUNCA SONRÍE.', 'GOOD. WE BURIED HIM ON MONDAY.', 'QUÉ BUENO. LO ENTERRAMOS EL LUNES.'),
  ],
  'night-dog': [
    Q('DOES THIS THING HAVE MUSIC?', '¿ESTA COSA TIENE MÚSICA?', 'WAIT. THAT WAS MUSIC?', 'AH. ¿ESO ERA MÚSICA?', 'BORING.', 'QUÉ ABURRIDO.'),
    Q('DID ONE OF THEM EVER GET IN?', '¿ALGUNA VEZ SE TE METIÓ UNO?', 'NO WAY. AND THEN?', 'NO MANCHES. ¿Y LUEGO?', 'YOU WOULD NOT EVEN NOTICE.', 'NI CUENTA TE DARÍAS.'),
    Q('WANT ME TO RIDE DOWN WITH YOU?', '¿TE ACOMPAÑO HASTA ABAJO?', 'COOL. I HAVE NOWHERE TO GO.', 'SALE. NI TENGO A DÓNDE IR.', 'OKAY, OKAY.', 'YA, YA. ENTENDÍ.', { y: 'stay' }),
  ],
  'recien-casada': [
    Q('HAVE YOU SEEN MY HUSBAND?', '¿NO HAS VISTO A MI ESPOSO?', 'WAS HE ALONE?', '¿IBA SOLO?', 'HE ONLY WENT FOR ICE.', 'NADA MÁS FUE POR HIELO.'),
    Q('DOES THE DRESS LOOK GOOD?', '¿SE ME VE BIEN EL VESTIDO?', 'IT WAS MY GRANDMOTHER WHO DIED IN IT.', 'CON ÉSTE SE CASÓ MI ABUELA. Y MI MAMÁ.', 'IT WAS WHITER THIS MORNING.', 'EN LA MAÑANA ESTABA MÁS BLANCO.'),
  ],
  festejado: [
    Q('DID THEY INVITE YOU TOO?', '¿A TI TAMBIÉN TE INVITARON?', 'AND WHOSE BIRTHDAY IS IT?', '¿Y DE QUIÉN ES EL CUMPLEAÑOS?', 'DO NOT TRY THE CAKE.', 'NI PRUEBES EL PASTEL.'),
    Q('CAN YOU STILL HEAR THE MUSIC?', '¿TODAVÍA OYES LA MÚSICA?', 'ME TOO. AND I LEFT AN HOUR AGO.', 'YO TAMBIÉN. Y ESO QUE YA ME SALÍ.', 'GOOD. THEN IT IS OVER.', 'QUÉ BUENO. YA SE ACABÓ.'),
  ],
};
/** Anybody. */
export const ANY = [
  Q('HAVE YOU WORKED HERE LONG?', '¿YA LLEVAS MUCHO AQUÍ?', 'THEN YOU HAVE SEEN THEM.', 'ENTONCES YA LOS HAS VISTO.', 'THE LAST ONE SAID THAT TOO.', 'ESO DECÍA EL ANTERIOR.'),
  Q('ARE YOU AFRAID?', '¿TE DA MIEDO?', 'ME TOO.', 'A MÍ TAMBIÉN.', 'GIVE IT TIME.', 'YA TE DARÁ.'),
  Q('IS IT TRUE WHAT THEY SAY ABOUT HERE?', '¿ES CIERTO LO QUE DICEN DE AQUÍ?', 'AND YOU STILL WORK HERE?', '¿Y ASÍ VIENES A TRABAJAR?', 'THEN WHY DO YOU WATCH THE DOORS?', '¿ENTONCES POR QUÉ VES TANTO LA PUERTA?'),
  Q('DO I LOOK NORMAL TO YOU?', '¿TÚ ME VES NORMAL?', 'GOOD. I WAS STARTING TO WONDER.', 'QUÉ BUENO. YA ESTABA DUDANDO.', 'YOU DO NOT LOOK SO GOOD EITHER.', 'TÚ TAMPOCO TE VES MUY BIEN.'),
  Q('DO YOU HEAR THE SCRATCHING TOO?', '¿TÚ TAMBIÉN OYES QUE RASCAN?', 'IT IS RIGHT ABOVE US.', 'ES AQUÍ ARRIBITA.', 'FORGET IT.', 'NO, NADA. OLVÍDALO.'),
  Q('CAN I GET OFF AT THE NEXT ONE?', '¿ME PUEDO BAJAR EN EL QUE SIGUE?', 'THANKS.', 'GRACIAS.', 'YOU ARE RIGHT. BETTER NOT.', 'TIENES RAZÓN. MEJOR NO.', { y: 'next' }),
  Q('WILL YOU WAIT UNTIL I AM INSIDE?', '¿TE ESPERAS A QUE ENTRE A MI CUARTO?', 'THANK YOU. REALLY.', 'GRACIAS. DE VERDAD.', 'FINE. THEN I WILL RUN.', 'BUENO. ENTONCES CORRO.'),
  Q('DO YOU TRUST EVERYBODY IN HERE?', '¿TE FÍAS DE TODOS LOS DE AQUÍ?', 'I DO NOT.', 'YO NO.', 'ME NEITHER. I WILL KEEP AN EYE OUT.', 'YO TAMPOCO. AHORITA TE DIGO.', { n: 'watch' }),
  Q('HAVE WE MET?', '¿NO NOS CONOCEMOS?', 'I THOUGHT SO. FROM WHERE?', 'YA DECÍA YO. ¿DE DÓNDE?', 'YOU HAVE ONE OF THOSE FACES.', 'ES QUE TIENES CARA CONOCIDA.'),
  Q('DOES IT GO LOWER THAN THE LOBBY?', '¿ESTO BAJA MÁS ALLÁ DE LA PLANTA BAJA?', 'DO NOT TAKE ME THERE.', 'AHÍ NO ME LLEVES.', 'THEN WHERE DOES THAT NOISE COME FROM?', '¿ENTONCES DE DÓNDE VIENE ESE RUIDO?'),
  Q('DO YOU HAVE FAMILY?', '¿TIENES FAMILIA?', 'CALL THEM WHEN YOU GET OUT.', 'HÁBLALES CUANDO SALGAS.', 'BETTER. IN HERE THEY ASK FOR THEM.', 'MEJOR. AQUÍ PREGUNTAN POR ELLOS.'),
  Q('IS IT STILL RAINING?', '¿SIGUE LLOVIENDO?', 'IT NEVER STOPS HERE.', 'AQUÍ NUNCA SE QUITA.', 'THEN WHY IS THE FLOOR WET?', '¿ENTONCES POR QUÉ ESTÁ MOJADO EL PISO?'),
  Q('IF I SCREAM, WILL YOU OPEN?', 'SI GRITO, ¿ME ABRES?', 'EVEN IF IT IS NOT MY VOICE?', '¿AUNQUE NO SEA MI VOZ?', 'GOOD. DO NOT OPEN.', 'BIEN. NO ABRAS.'),
  Q('SHALL I KEEP YOU COMPANY?', '¿TE HAGO COMPAÑÍA?', 'THEN I STAY.', 'ENTONCES ME QUEDO.', 'AS YOU LIKE.', 'COMO QUIERAS.', { y: 'stay' }),
];
/** Only when it has happened: each once a night. */
export const WHEN = {
  taken: Q('DID YOU SEE WHAT TOOK THEM?', '¿ALCANZASTE A VER QUÉ SE LO LLEVÓ?', 'DO NOT TELL ME.', 'NO ME DIGAS.', 'BETTER THAT WAY.', 'MEJOR ASÍ.'),
  body: Q('THAT ONE WAS NOT A PERSON, RIGHT?', 'ÉSE NO ERA PERSONA, ¿VERDAD?', 'I MEAN, NO. IS THAT WHAT YOU MEAN?', '¿SÍ ERA? ¿O SÍ QUE NO ERA?', 'ARE YOU SURE?', '¿SEGURO?'),
  end: Q('ARE WE GOING TO GET OUT?', '¿SÍ VAMOS A SALIR?', 'DO NOT PROMISE.', 'NO PROMETAS.', 'AT LEAST YOU DO NOT LIE.', 'POR LO MENOS NO ME MIENTES.'),
};
const MUTE = [['OKAY. NEVER MIND.', 'BUENO. NO DIJE NADA.'], ['YOU DID NOT HEAR ME, DID YOU?', 'NI ME OÍSTE, ¿VERDAD?'], ['...', '...'], ['THE QUIET ONES LAST LONGER.', 'LOS CALLADOS DURAN MÁS.'], ['I WOULD NOT ANSWER EITHER.', 'YO TAMPOCO CONTESTARÍA.']];
const ECHO = { y: ['YES.', 'SÍ.'], n: ['NO.', 'NO.'] };
/** Two of them, between themselves. */
export const DUO = [
  [['DO YOU LIVE HERE?', '¿USTED VIVE AQUÍ?'], ['SINCE BEFORE THE ELEVATOR.', 'DESDE ANTES DEL ELEVADOR.']],
  [['EXCUSE ME. YOUR HAND IS FREEZING.', 'OIGA, TIENE LA MANO HELADA.'], ['THAT IS NOT MY HAND.', 'ÉSA NO ES MI MANO.']],
  [['WHICH FLOOR ARE YOU?', '¿A QUÉ PISO VA?'], ['THE ONE AFTER YOURS.', 'AL QUE SIGUE DEL SUYO.']],
  [['DID YOU PRESS SOMETHING?', '¿USTED LE PICÓ A ALGO?'], ['I THOUGHT IT WAS YOU.', 'YO PENSÉ QUE HABÍA SIDO USTED.']],
  [['DO NOT STAND SO CLOSE.', 'NO SE ME PEGUE TANTO.'], ['I HAVE NOT MOVED.', 'SI YO NI ME HE MOVIDO.']],
  [['IT SMELLS OF FLOWERS.', 'HUELE A FLORES.'], ['IT ALWAYS DOES, BEFORE.', 'SIEMPRE HUELE ASÍ, ANTES.']],
  [['WERE YOU HERE ALREADY?', '¿USTED YA ESTABA AQUÍ?'], ['WE GOT ON TOGETHER.', 'NOS SUBIMOS JUNTOS.']],
  [['WHAT TIME IS IT?', '¿QUÉ HORAS TIENE?'], ['THE SAME AS BEFORE.', 'LAS MISMAS DE HACE RATO.']],
  [['DID YOU SLEEP WELL?', '¿PUDO DORMIR?'], ['SOMEBODY WAS UNDER THE BED.', 'ES QUE HABÍA ALGUIEN ABAJO DE LA CAMA.']],
  [['ARE YOU ALL RIGHT?', '¿SE SIENTE BIEN?'], ['ASK ME DOWNSTAIRS.', 'ALLÁ ABAJO LE DIGO.']],
];
const KIND = [['YOU WERE KIND TO ME. THANK YOU.', 'TE PORTASTE BIEN CONMIGO. GRACIAS.'], ['IT WAS NICE TALKING TO YOU.', 'ME DIO GUSTO PLATICAR CONTIGO.'], ['LOOK AFTER YOURSELF. I MEAN IT.', 'CUÍDATE. EN SERIO.']];

export const CHAT = { ask: 0.42, duo: 0.14, calm: 0.3, wait: 6.5, echo: 0.3, echoHuman: 0.07 }; // chances per ride; how long a question hangs in the air (s)
const HINT = 'dlii-nod';

/** ride: { say(inst, text, o), standing(f), free(p), quiet(), busy() } from crew.js. */
export function createTalk({ game, camera, crewOf, inVR, haptics }) {
  let linger = 0; /* s: words still in the air */ let rng = makeRng(3), used = new Set(), ask = null, later = [], rolled = null, hinted = null; const e = new THREE.Vector3();
  const L = (p) => p[spanish() ? 1 : 0], pick = (a) => a[Math.floor(rng() * a.length)];
  const hintsLeft = () => { if (hinted == null) { try { hinted = Number(localStorage.getItem(HINT)) || 0; } catch (x) { hinted = 0; } } return hinted < 3; };
  // ---- yes and no with the head: three swings the same way within a second and a half
  const swing = { p: { at: null, dir: 0, n: 0, t: 9 }, y: { at: null, dir: 0, n: 0, t: 9 } };
  function sway(s, v, th, dt) { s.t += dt; if (s.t > 0.75) { s.n = 0; s.dir = 0; s.at = v; s.t = 0; return 0; } let d = v - s.at; d = Math.atan2(Math.sin(d), Math.cos(d)); if (s.dir && d * s.dir > 0) { s.at = v; s.t = 0; } else if (Math.abs(d) > th) { s.n++; s.dir = Math.sign(d); s.at = v; s.t = 0; } return s.n; }
  function head(dt) { camera.getWorldDirection(e); const n = sway(swing.p, Math.asin(Math.max(-1, Math.min(1, e.y))), 0.075, dt), s = sway(swing.y, Math.atan2(e.x, e.z), 0.13, dt); return n >= 3 && n > s ? true : s >= 3 && s > n ? false : null; }
  const still = () => { for (const s of [swing.p, swing.y]) { s.at = null; s.n = s.dir = 0; s.t = 9; } };

  /** What this one asks next, or null. */
  function question(p) {
    const c = p.crew, S = [['taken', game.stats && game.stats.lost > 0], ['body', game.bodies.length > 0], ['end', game.floor <= 5]].filter(([k, on]) => on && !used.has(k)); if (S.length && rng() < 0.4) { used.add(S[0][0]); return WHEN[S[0][0]]; }
    const own = TALK[c.id] || [], n = c.told || 0; if (own[n] && !used.has(c.id + n) && rng() < 0.72) { c.told = n + 1; used.add(c.id + n); return own[n]; }
    const left = ANY.filter((q) => !used.has(q.q[0]) && !(q.fx && q.fx.y === 'next' && game.floor < 4)); if (!left.length) return null; const q = pick(left); used.add(q.q[0]); return q;
  }
  function start(p, q) { ask = { p, q, t: 0, end: 0 }; still(); const o = crewOf(), sub = inVR() ? (hintsLeft() ? (spanish() ? 'DI SÍ O NO CON LA CABEZA' : 'NOD OR SHAKE YOUR HEAD') : '') : TOUCH ? '' : spanish() ? 'Y  SÍ     N  NO' : 'Y  YES     N  NO'; o.say(p.inst, L(q.q), { hold: CHAT.wait, sub, ask: true }); eyes(p, CHAT.wait + 1.5); ask.end = L(q.q).length * 0.045 + CHAT.wait; }
  const air = (text, s) => { linger = text.length * 0.045 + s; };
  const eyes = (p, s) => { p.crew.eye = 'you'; p.crew.eyeT = s; p.crew.eyeIn = 0; p.crew.turned = s; };
  const here = (p) => game.passengers.includes(p) && p.state === 'standing' && !p.unmasked && p.crew && !p.caught;
  function after(p, fx) {
    const c = p.crew; if (!fx) return; if (fx === 'help') c.temper = c.temper === 'panicky' ? 'kind' : c.temper; if (fx === 'help') c.sure = true; if (fx === 'stay') c.dest = 1; if (fx === 'watch') c.watch = 1 + Math.floor(rng() * 2);
    if (fx === 'next') { const s = game.schedule.filter((x) => x.floor < game.floor).sort((a, b) => b.floor - a.floor)[0]; if (s) c.dest = s.floor; }
  }
  /** Somebody from another night who has not said so yet (regulars.js). */
  const known = () => (game.regulars ? crewOf().standing((p) => p.crew.old && !p.crew.recalled && !p.crew.off && !p.crew.help && !p.caught) : []);
  const T = {
    reset(seed = 1) { rng = makeRng(Math.imul(seed ^ 0x51ab3d, 0x9e3779b1) >>> 0); for (let i = 0; i < 5; i++) rng(); used = new Set(); ask = null; later = []; rolled = null; linger = 0; },
    /** Somebody is talking to you, waits for an answer or has just had it: the cabin takes its time (main.js talkPace). */
    get busy() { return !!ask || later.length > 0 || linger > 0; },
    /** A question is waiting for you. */
    get open() { return !!ask && ask.t > 0.35; }, get asking() { return ask; },
    /** true: yes. */
    answer(yes) {
      if (!T.open || !here(ask.p)) return false; const { p, q } = ask, k = yes ? 'y' : 'n', r = rng(); ask = null; if (inVR()) { hinted = (hinted || 0) + 1; try { localStorage.setItem(HINT, String(hinted)); } catch (x) { /* storage unavailable */ } if (haptics) haptics.play('button', 'both'); }
      const line = r < (p.impostor && p.floors >= 2 ? CHAT.echo : CHAT.echoHuman) ? ECHO[k] : q[k]; crewOf().hushOne(p.inst); later.push({ t: 0.45, f: () => { if (!here(p)) return; crewOf().say(p.inst, L(line), { hold: 2 }); air(L(line), 1.8); eyes(p, 3); if (yes) p.crew.nod = 0.9; else if (rng() < 0.4) p.crew.shake = 0.6; } });
      p.crew.trust = (p.crew.trust || 0) + 1; after(p, q.fx && q.fx[k]); T.log.push([q.q[0], k]); if (game.regulars) game.regulars.told(p, q.q[0], k); return true;
    },
    log: [],
    /** What they say on the way out if you talked. */
    bye(p) { return p.crew.trust && rng() < 0.75 ? L(pick(KIND)) : null; },
    /** Once a ride, before anything else is said: true when a conversation takes this ride. */
    roll(ride, calm) { if (rolled === ride) return false; rolled = ride; const r = rng(); ride.talk = r < (calm ? CHAT.calm : CHAT.ask) ? 'ask' : !calm && r < CHAT.ask + CHAT.duo ? 'duo' : null; if (known().length) ride.talk = 'known'; return !!ride.talk; },
    begin(ride) {
      const o = crewOf(), who = o.standing(o.free), kind = ride.talk; ride.talk = null; if (!who.length) return false;
      const k = known(); if (k.length) { const p = k[0], m = game.regulars.recall(p, rng); p.crew.recalled = true; if (m.ask) start(p, m.ask); else { o.say(p.inst, L(m.line), { hold: 3 }); air(L(m.line), 2.6); eyes(p, L(m.line).length * 0.045 + 3.5); p.crew.nod = 0.6; } return true; }
      const w = who.find((p) => p.crew.watch === 1); if (w) { const x = who.filter((p) => p !== w); w.crew.watch = 0; if (x.length) { o.accuse(w, x.find((p) => p.impostor && rng() < 0.7) || pick(x)); return true; } } for (const p of who) if (p.crew.watch > 1) p.crew.watch--;
      if (kind === 'duo' && who.length > 1) { const a = pick(who), b = pick(who.filter((p) => p !== a)), left = DUO.filter((d) => !used.has(d[0][0])); if (left.length) { const d = pick(left); used.add(d[0][0]); o.say(a.inst, L(d[0])); a.crew.eye = b.inst.object; a.crew.eyeT = 3; a.crew.eyeIn = 0; later.push({ t: L(d[0]).length * 0.045 + 1.1, f: () => { if (!here(a) || !here(b)) return; o.say(b.inst, L(d[1]), { mood: 'whisper' }); air(L(d[1]), 1.6); b.crew.eye = a.inst.object; b.crew.eyeT = 2.6; b.crew.eyeIn = 0; } }); return true; } }
      const p = pick(who), q = question(p); if (!q) return false; start(p, q); return true;
    },
    stop() { ask = null; later = []; linger = 0; },
    update(dt, disturbed) {
      linger = disturbed ? 0 : Math.max(0, linger - dt);
      for (const x of later.slice()) if ((x.t -= dt) <= 0) { later.splice(later.indexOf(x), 1); if (!disturbed) x.f(); }
      if (!ask) return; if (disturbed || !here(ask.p)) { crewOf().hushOne(ask.p.inst); ask = null; return; } // (something happens: nobody waits for an answer now)
      ask.t += dt; if (inVR() && ask.t > 0.6) { const a = head(dt); if (a != null) { T.answer(a); return; } }
      if (ask.t > ask.end) { const p = ask.p; ask = null; if (rng() < 0.6) { const m = L(pick(MUTE)); crewOf().say(p.inst, m, { mood: 'whisper' }); air(m, 1.2); } }
    },
    /** (tests) */
    ask(p, q) { start(p, q || question(p)); },
  };
  void audio; return T;
}
