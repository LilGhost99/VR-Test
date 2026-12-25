// People who come back. Whoever rode with you is remembered (face, clothes, what you answered: localStorage 'dlii-people'), and from the third night on one of
// them may get on again and remember you: "you told me you were afraid". Sometimes it is not them any more. The ones the hall took always come back like that.
//
// NOTHING IS SAID ABOUT WHO IS WHO: the same people, the same words. But what is behind the face was not there that night. It gets your answer wrong half of
// the time; people get it wrong now and then too. Who comes and where: plan(), on places the night had for a person / an impostor anyway, so nothing gets harder.
// Not in a friend's challenge (there everybody plays the same night) and not in the dev mode.
import { makeRng } from './psx.js';

const KEY = 'dlii-people', KEEP = 12;
export const BACK = { from: 3, one: 0.8, two: 0.35, wrong: 0.4, liar: 0.5, slip: 0.1 }; // first night; chance of one, of a second (from night 5); that it is not them; that it / a person remembers it wrong

/** What they remember, by question (talk.js, in English): what you said, yes / no. Two rows of 32 letters at most. [English, Spanish] */
const M = (en, es, nen, nes) => ({ y: [en, es], n: [nen, nes] });
export const MEMORY = {
  'HAVE YOU WORKED HERE LONG?': M('STILL HERE? YOU SAID IT HAD BEEN LONG.', '¿SIGUES AQUÍ? DIJISTE QUE YA LLEVABAS MUCHO.', 'YOU SAID YOU WERE NEW. NOT ANY MORE.', 'DIJISTE QUE LLEVABAS POCO AQUÍ. YA NO.'),
  'ARE YOU AFRAID?': M('YOU TOLD ME YOU WERE AFRAID. I AM NOT ANY MORE.', 'ME DIJISTE QUE TE DABA MIEDO. A MÍ YA NO.', 'YOU TOLD ME YOU WERE NOT AFRAID. GOOD.', 'ME DIJISTE QUE NO TE DABA MIEDO. QUÉ BUENO.'),
  'IS IT TRUE WHAT THEY SAY ABOUT HERE?': M('YOU TOLD ME IT WAS TRUE. IT WAS.', 'ME DIJISTE QUE SÍ ERA CIERTO. Y SÍ.', 'YOU TOLD ME IT WAS NOT TRUE. HA.', 'ME DIJISTE QUE NO ERA CIERTO. AJÁ.'),
  'DO I LOOK NORMAL TO YOU?': M('YOU SAID I LOOKED NORMAL. AND TODAY?', 'DIJISTE QUE ME VEÍAS NORMAL. ¿Y HOY?', 'YOU SAID I DID NOT LOOK NORMAL. I CHECKED.', 'DIJISTE QUE NO ME VEÍAS NORMAL. YA ME VI.'),
  'DO YOU HEAR THE SCRATCHING TOO?': M('YOU SAID YOU HEARD IT TOO. IT STOPPED.', 'DIJISTE QUE TÚ TAMBIÉN LO OÍAS. YA SE CALLÓ.', 'YOU SAID YOU HEARD NOTHING. I STILL DO.', 'DIJISTE QUE NO OÍAS NADA. YO TODAVÍA.'),
  'CAN I GET OFF AT THE NEXT ONE?': M('LAST TIME YOU LET ME GET OFF. THANKS.', 'LA OTRA VEZ SÍ ME DEJASTE BAJAR. GRACIAS.', 'LAST TIME YOU DID NOT LET ME OFF. GOOD.', 'LA OTRA VEZ NO ME DEJASTE BAJAR. HICISTE BIEN.'),
  'WILL YOU WAIT UNTIL I AM INSIDE?': M('YOU SAID YOU WOULD WAIT. I DO NOT FORGET.', 'DIJISTE QUE ME ESPERABAS. NO SE ME OLVIDA.', 'YOU SAID YOU WOULD NOT WAIT. I RAN.', 'DIJISTE QUE NO ME ESPERABAS. CORRÍ.'),
  'DO YOU TRUST EVERYBODY IN HERE?': M('YOU SAID YOU TRUST EVERYBODY. ME TOO?', 'DIJISTE QUE TE FIABAS DE TODOS. ¿DE MÍ TAMBIÉN?', 'YOU SAID YOU TRUST NOBODY. KEEP IT UP.', 'DIJISTE QUE NO TE FIABAS DE NADIE. SIGUE ASÍ.'),
  'HAVE WE MET?': M('YOU SAID WE HAD MET. NOW WE HAVE.', 'DIJISTE QUE YA NOS CONOCÍAMOS. AHORA SÍ.', 'YOU SAID WE HAD NEVER MET. AND NOW?', 'DIJISTE QUE NO NOS CONOCÍAMOS. ¿Y AHORA?'),
  'DOES IT GO LOWER THAN THE LOBBY?': M('YOU SAID IT GOES LOWER. I DREAMED OF IT.', 'DIJISTE QUE SÍ BAJABA MÁS. YA LO SOÑÉ.', 'YOU SAID IT GOES NO LOWER. IT DOES.', 'DIJISTE QUE NO BAJABA MÁS. SÍ BAJA.'),
  'DO YOU HAVE FAMILY?': M('HOW IS THE FAMILY? YOU SAID YOU HAD ONE.', '¿CÓMO ESTÁ TU FAMILIA? DIJISTE QUE SÍ TENÍAS.', 'YOU SAID YOU HAD NO FAMILY. BETTER.', 'DIJISTE QUE NO TENÍAS FAMILIA. MEJOR.'),
  'IS IT STILL RAINING?': M('YOU SAID IT WAS RAINING. IT STILL IS.', 'DIJISTE QUE ESTABA LLOVIENDO. SIGUE.', 'YOU SAID THE RAIN WAS OVER. I GOT SOAKED.', 'DIJISTE QUE YA NO LLOVÍA. ME EMPAPÉ.'),
  'IF I SCREAM, WILL YOU OPEN?': M('YOU SAID YOU WOULD OPEN IF I SCREAMED. I DID.', 'DIJISTE QUE SI GRITABA ME ABRÍAS. GRITÉ.', 'YOU SAID YOU WOULD NOT OPEN. YOU WERE RIGHT.', 'DIJISTE QUE NO ME ABRÍAS. HICISTE BIEN.'),
  'SHALL I KEEP YOU COMPANY?': M('YOU WANTED COMPANY. HERE I AM AGAIN.', 'QUERÍAS COMPAÑÍA. AQUÍ ESTOY OTRA VEZ.', 'I KNOW, I KNOW. YOU WANT NO COMPANY.', 'YA SÉ, YA SÉ. NO QUIERES COMPAÑÍA.'),
  'DID MY MOM COME DOWN ALREADY?': M('YOU SAID MY MOM HAD COME DOWN. SHE WAS NOT THERE.', 'DIJISTE QUE MI MAMÁ YA HABÍA BAJADO. NO ESTABA.', 'YOU SAID MY MOM HAD NOT COME DOWN. I FOUND HER.', 'DIJISTE QUE MI MAMÁ NO HABÍA BAJADO. YA LA HALLÉ.'),
  'CAN I STAY NEXT TO YOU?': M('YOU LET ME STAY NEXT TO YOU. AGAIN?', 'ME DEJASTE QUEDARME JUNTO A TI. ¿OTRA VEZ?', 'I KNOW. IN THE CORNER, LIKE LAST TIME.', 'YA SÉ. EN LA ESQUINA, COMO LA OTRA VEZ.'),
  'DID ANYBODY CHECK THIS CABLE?': M('YOU SAID THEY HAD CHECKED THE CABLE. RIGHT?', 'DIJO QUE YA HABÍAN REVISADO EL CABLE. ¿VERDAD?', 'YOU SAID NOBODY HAD CHECKED THE CABLE. AND NOW?', 'DIJO QUE NO HABÍAN REVISADO EL CABLE. ¿Y AHORA?'),
  'IF THE DOORS JAM, DO I HELP YOU?': M('YOU WANTED HELP WITH THE DOORS. HERE I AM.', 'QUERÍA AYUDA CON LA PUERTA. AQUÍ ESTOY.', 'I KNOW, BOSS. YOU DO THE DOORS YOURSELF.', 'YA SÉ, JEFE. LA PUERTA LA CIERRA USTED.'),
  'ARE YOU ALWAYS THIS QUIET?': M('STILL QUIET. YOU SAID YOU ALWAYS ARE.', 'SIGUES CALLADO. DIJISTE QUE SIEMPRE ERAS ASÍ.', 'YOU SAID YOU WERE NOT ALWAYS QUIET. SURE.', 'DIJISTE QUE NO SIEMPRE ERAS CALLADO. SÍ, CLARO.'),
  'WERE YOU HERE IN FIFTY-SEVEN?': M('YOU TOLD ME YOU WERE HERE IN FIFTY-SEVEN.', 'USTED ME DIJO QUE SÍ ESTABA AQUÍ EN EL 57.', 'YOU TOLD ME YOU WERE NOT HERE IN 57. LUCKY YOU.', 'USTED ME DIJO QUE NO ESTABA EN EL 57. QUÉ SUERTE.'),
  'MY WIFE LIVES ON TWO. DO YOU KNOW HER?': M('YOU SAID YOU KNEW MY WIFE. SHE SAYS HELLO.', 'DIJO QUE CONOCÍA A MI ESPOSA. LE MANDA SALUDOS.', 'YOU SAID YOU DID NOT KNOW MY WIFE. YOU WILL.', 'DIJO QUE NO CONOCÍA A MI ESPOSA. YA LA VA A VER.'),
  'WILL YOU WAIT IF I AM SLOW?': M('YOU SAID YOU WOULD WAIT FOR ME. GOD BLESS YOU.', 'DIJO QUE SÍ ME ESPERABA. DIOS SE LO PAGUE.', 'YOU SAID YOU WOULD NOT WAIT. I AM FASTER NOW.', 'DIJO QUE NO ME ESPERABA. YA CAMINO MÁS RÁPIDO.'),
  'DOES IT LOOK BAD?': M('YOU SAID IT LOOKED BAD. THEY SEWED IT UP.', 'DIJISTE QUE SE VEÍA FEO. YA ME COSIERON.', 'YOU SAID IT DID NOT LOOK BAD. IT WAS.', 'DIJISTE QUE NO SE VEÍA FEO. SÍ ESTABA.'),
  'IF I FALL ASLEEP, WILL YOU WAKE ME?': M('YOU PROMISED TO WAKE ME. I REMEMBER.', 'PROMETISTE DESPERTARME. YO SÍ ME ACUERDO.', 'YOU SAID YOU WOULD NOT WAKE ME. I SLEPT.', 'DIJISTE QUE NO ME DESPERTABAS. ME DORMÍ.'),
  'DO YOU FEEL ALL RIGHT?': M('YOU SAID YOU FELT FINE. I DID NOT BELIEVE IT.', 'DIJISTE QUE TE SENTÍAS BIEN. NO TE CREÍ.', 'YOU SAID YOU FELT BAD. DID YOU SLEEP?', 'DIJISTE QUE TE SENTÍAS MAL. ¿YA DORMISTE?'),
  'EVER SEEN SOMEBODY WITHOUT A PULSE?': M('YOU SAID YOU HAD SEEN ONE WITHOUT A PULSE.', 'DIJISTE QUE SÍ HABÍAS VISTO A UNO SIN PULSO.', 'YOU SAID YOU HAD NEVER SEEN ONE. AND NOW?', 'DIJISTE QUE NUNCA HABÍAS VISTO A UNO. ¿Y YA?'),
  'DO YOU GET A SIGNAL IN HERE?': M('YOU SAID YOU GET A SIGNAL. I STILL DO NOT.', 'DIJISTE QUE A TI SÍ TE AGARRA. A MÍ TODAVÍA NO.', 'YOU SAID YOU GET NO SIGNAL EITHER. SAME HERE.', 'DIJISTE QUE A TI TAMPOCO TE AGARRA. ESTAMOS IGUAL.'),
  'CAN I TAKE YOUR PICTURE?': M('I KEPT YOUR PICTURE. YOU SAID I COULD.', 'GUARDÉ TU FOTO. DIJISTE QUE SÍ PODÍA.', 'I DELETED YOUR PICTURE. YOU SAID NO.', 'BORRÉ TU FOTO. DIJISTE QUE NO QUERÍAS.'),
  'WANT A SIP?': M('YOU DID WANT A SIP! I REMEMBER YOU.', '¡TÚ SÍ QUERÍAS UN TRAGUITO! ME ACUERDO.', 'YOU DO NOT DRINK. I KNOW, I KNOW.', 'TÚ NO TOMAS. YA SÉ, YA SÉ.'),
  'ARE THERE TWO OF YOU?': M('YOU SAID THERE WERE TWO OF YOU. WHERE IS HE?', 'DIJISTE QUE ERAN DOS. ¿Y EL OTRO?', 'YOU SAID YOU WERE ONLY ONE. HMM.', 'DIJISTE QUE NADA MÁS ERAS UNO. MMM.'),
  'DO THEY PAY YOU WELL, AT LEAST?': M('YOU SAID THEY PAY YOU WELL. LEND ME SOME.', 'DIJISTE QUE SÍ TE PAGABAN BIEN. PRÉSTAME.', 'DO THEY PAY YOU BETTER? YOU SAID NO.', '¿YA TE PAGAN MEJOR? DIJISTE QUE NO.'),
  'DID MY BOSS GET ON HERE?': M('YOU SAID MY BOSS GOT ON. HE CAME TO WORK.', 'DIJISTE QUE MI JEFE SÍ SE SUBIÓ. FUE A TRABAJAR.', 'YOU SAID MY BOSS WAS NOT HERE. HE CALLED ME.', 'DIJISTE QUE MI JEFE NO SE SUBIÓ. ME HABLÓ ANOCHE.'),
  'DID ONE OF THEM EVER GET IN?': M('I TOLD EVERYBODY ONE GOT IN. YOU SAID SO.', 'LES CONTÉ QUE SE TE METIÓ UNO. TÚ DIJISTE.', 'YOU SAID NONE EVER GOT IN. SURE.', 'DIJISTE QUE NUNCA SE TE METIÓ NINGUNO. AJÁ.'),
  'WANT ME TO RIDE DOWN WITH YOU?': M('SHALL WE RIDE DOWN AGAIN? YOU SAID YES.', '¿BAJAMOS JUNTOS OTRA VEZ? DIJISTE QUE SÍ.', 'I KNOW. YOU WOULD RATHER GO ALONE.', 'YA SÉ. PREFIERES BAJAR SIN MÍ.'),
  'HAVE YOU SEEN MY HUSBAND?': M('YOU SAID YOU HAD SEEN MY HUSBAND. I DID NOT.', 'DIJISTE QUE SÍ HABÍAS VISTO A MI ESPOSO. YO NO.', 'YOU SAID YOU HAD NOT SEEN HIM. HE CAME BACK.', 'DIJISTE QUE NO LO HABÍAS VISTO. YA REGRESÓ.'),
  'DID THEY INVITE YOU TOO?': M('YOU SAID THEY INVITED YOU. I DID NOT SEE YOU.', 'DIJISTE QUE TAMBIÉN TE INVITARON. NO TE VI.', 'YOU SAID THEY DID NOT INVITE YOU. I SAVED YOU CAKE.', 'DIJISTE QUE NO TE INVITARON. TE GUARDÉ PASTEL.'),
};
/** For any other question. */
export const VAGUE = M('I ASKED YOU SOMETHING. YOU SAID YES.', 'LA OTRA NOCHE TE PREGUNTÉ ALGO. DIJISTE QUE SÍ.', 'I ASKED YOU SOMETHING. YOU SAID NO.', 'LA OTRA NOCHE TE PREGUNTÉ ALGO. DIJISTE QUE NO.');
/** You never answered them: they ask instead. */
export const HELLO = { q: ['DO YOU REMEMBER ME?', '¿TE ACUERDAS DE MÍ?'], y: ['FROM THE OTHER NIGHT. YES.', 'DE LA OTRA NOCHE. SÍ.'], n: ['STRANGE. I REMEMBER YOU.', 'QUÉ RARO. YO DE TI SÍ.'], fx: null };

export function createRegulars({ humans }) {
  let list = [], run = 0, now = new Map(); // now: tonight's passengers -> what they were told
  try { const s = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(s)) list = s.filter((r) => r && typeof r.id === 'string' && Number.isFinite(r.seed) && Array.isArray(r.said)); } catch (e) { /* storage unavailable or corrupt */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* ignore */ } };
  const R = {
    on: true, get list() { return list; },
    /** A new night begins. live: is it one that counts? */
    begin(live) { run = live && R.on ? Date.now() : 0; now = new Map(); },
    /** You answered: key (the question), 'y' or 'n'. */
    told(p, key, k) { if (!now.has(p)) now.set(p, []); now.get(p).push([key, k]); },
    /** They got off, or the night is over ('home'), or the hall took them ('taken'). */
    gone(p, fate) {
      const c = p.crew; if (!run || !c || !c.def || p.impostor || c.again || c.noted) return; c.noted = true; const old = list.find((r) => r.id === c.id && r.seed === c.seed), said = [...(now.get(p) || []), ...(old ? old.said : [])].slice(0, 4);
      list = [{ id: c.id, seed: c.seed, said, fate, run, met: old ? old.met + 1 : 1 }, ...list.filter((r) => r !== old && !(r.id === c.id && !r.said.length))].slice(0, KEEP); save();
    },
    /** Who comes back tonight: puts them into the schedule (after the events have chosen their floors). */
    plan(schedule, night, seed) {
      if (!run || night < BACK.from) return []; const r = makeRng((seed ^ 0x4e1b5) >>> 0); for (let i = 0; i < 4; i++) r();
      const want = (r() < BACK.one ? 1 : 0) + (night >= 5 && r() < BACK.two ? 1 : 0), out = []; let pool = list.filter((q) => q.run !== run && q.met < 4 && humans.some((h) => h.id === q.id));
      for (let n = 0; n < want && pool.length; n++) {
        const it = r() < BACK.wrong, can = pool.filter((q) => it || q.fate !== 'taken'), best = can.filter((q) => (it && q.fate === 'taken') || q.said.length), from = best.length && r() < 0.85 ? best : can; if (!from.length) continue; // (first whether it is them, then who: coming back must not be a sign of anything)
        const q = from[Math.floor(r() * from.length)]; pool = pool.filter((x) => x.id !== q.id);
        const free = (e, i) => i >= 1 && i < schedule.length - 1 && e.kind === 'human' && !e.event && !e.kept && !e.dud && !e.noted && !e.regular, at = schedule.filter((e, i) => free(e, i) && !!e.impostor === it); if (!at.length) continue;
        const e = at[Math.floor(r() * at.length)], def = humans.find((h) => h.id === q.id), twin = schedule.find((x) => x !== e && x.kind === 'human' && x.def === def); if (twin) { if (twin.event || twin.kept || twin.dud || twin.regular) continue; twin.def = e.def; }
        Object.assign(e, { def, seed: q.seed, regular: q }); out.push(e); if (it) { list = list.filter((x) => x !== q); save(); } // (nobody comes back a second time after that)
      }
      return out;
    },
    /** What this one says to you about the last time. { line } or { ask }. rng: the conversation's. */
    recall(p, rng) {
      const q = p.crew.old; if (!q || !q.said.length) { rng(); rng(); return { ask: HELLO }; } const known = q.said.filter((s) => MEMORY[s[0]]), s = (known.length ? known : q.said)[Math.floor(rng() * (known.length || q.said.length))], off = rng() < (p.impostor ? BACK.liar : BACK.slip);
      if (off) p.crew.misled = true; return { line: (MEMORY[s[0]] || VAGUE)[off ? (s[1] === 'y' ? 'n' : 'y') : s[1]], off };
    },
    forget() { list = []; save(); },
  };
  return R;
}
