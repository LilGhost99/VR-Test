// What people do when something terrible happens in front of them, and what they say to you about it.
//   shocks   a shot (who was hit, or nobody), a gun pointed at them, a blow on the doors, the lights. Every shock starts with a jolt - never two people at the same
//            moment - and goes on in one of a dozen ways (STYLES): hands over the ears, down on the haunches, hands up, face to the wall, the sign of the cross...
//            Everybody has some they do more often, and two people side by side never do the same one. Then they come down again: a hand on the heart, arms round themselves.
//   words    LINES by what happened, one or two of them, never all at once; after a killing somebody asks you about it on the ride (WHY, answered with yes / no: talk.js).
//   aiming   keep the gun on somebody and they notice. Take it away and they breathe again.
// Whoever is not a person does the same, only later, and without trembling: it has to see first how it is done.
// main.js: undo() first thing, shock level = p.fear; pose() after the idle / walk pose. visitor(): the one in the hall, person or dressed as one.
import * as THREE from 'three';
import { squat } from './humanoid.js';
import { reachTo } from './acting.js';
import { GROW } from './room.js';
import { tr, TOUCH } from './platform.js';
import { audio } from './audio.js';
import { terror } from './ev/two.js';

const FITS = (w, open) => (open || w.z > -0.94) && Math.abs(w.x) < (w.z > -0.95 ? 0.97 + GROW : w.z > -1.2 ? 0.5 : 1.14) && w.z < 1 + GROW; // (the inside of the lift, the doorway, the hall)
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, sin = Math.sin;
/** o: { t, k, s (a side), tr (trembling 0..1), hand(side, x, y, z, px, py, pz, k), head(x, z), body(x, y, z), low(m, bent) }. Torso: shoulders at y 0.56, mouth 0.66, crown 0.95. face: where they turn: 'you' | 'it' | 'wall' | null. */
export const STYLES = {
  cover: { arms: 2, at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.09, 0.74 + s * o.s * 0.05, 0.25, s, -0.6, 0.2); o.body(0.1, -o.s * 0.22, 0); o.head(0.16, o.s * 0.1); o.low(0.05, 0.03); } },
  duck: { arms: 2, at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.1, 0.93, -0.01, s, 0.1, 0.55); o.body(0.42, o.s * 0.1, 0); o.head(0.34, 0); o.low(0.27, 0.12); } },
  ears: { arms: 2, at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.125, 0.78, 0.03, s, -0.1, 0.35); o.body(0.2, 0, o.s * 0.05); o.head(0.24, o.s * 0.06); o.low(0.07, 0.04); } },
  mouth: { arms: 1, face: 'it', at(o) { o.hand(o.s, o.s * 0.02, 0.655, 0.205, o.s, -0.8, 0.1); o.hand(-o.s, o.s * 0.1, 0.3, 0.19, -o.s, -0.6, 0.1); o.body(-0.07, 0, 0); o.head(0.06, -o.s * 0.05); o.low(0.015); } },
  heads: { arms: 2, face: 'it', at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.12, 0.88, 0.09, s, 0.05, 0.3); o.body(-0.05, 0.1 * sin(o.t * 0.9), 0); o.head(0.02, 0.08 * sin(o.t * 1.3)); o.low(0.03); } },
  back: { arms: 2, at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.31, 0.1, -0.12, s * 0.5, 0, -1); o.body(-0.13, 0, 0); o.head(-0.06, o.s * 0.08); o.low(0.05, -0.03); } },
  up: { arms: 2, face: 'you', at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.34, 0.8 + 0.03 * s * o.s, 0.2, s * 0.8, -1, -0.1); o.body(-0.07, 0, 0); o.head(-0.02, 0); o.low(0.03); } },
  hide: { arms: 2, face: 'wall', at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.055, 0.73, 0.2, s, -0.85, 0.1); const sob = Math.max(0, sin(o.t * 5.3)) * sin(o.t * 1.1) ** 2; o.body(0.24 + 0.05 * sob, 0, 0); o.head(0.3, 0); o.low(0.06, 0.04); } },
  hug: { arms: 2, at(o) { const q = sin(o.t * 3) * 0.015; o.hand(o.s, -o.s * 0.17, 0.43 + q, 0.14, o.s * 0.6, -1, 0.3); o.hand(-o.s, o.s * 0.15, 0.36 - q, 0.18, -o.s * 0.6, -1, 0.3); o.body(0.14, 0.05 * sin(o.t * 0.8), 0); o.head(0.12, 0); o.low(0.03); } },
  heart: { arms: 1, at(o) { const br = Math.max(0, sin(o.t * 4.6)); o.hand(o.s, -o.s * 0.045, 0.42, 0.175 + 0.01 * br, o.s, -0.7, 0); o.body(0.1 - 0.09 * br, 0, 0); o.head(0.14 - 0.12 * br, 0); o.low(0.02); } },
  knees: { arms: 2, at(o) { const br = Math.max(0, sin(o.t * 5)); for (const s of [-1, 1]) o.hand(s, s * 0.14, -0.13, 0.27, s, 0.2, -0.3); o.body(0.58 - 0.07 * br, 0, 0); o.head(-0.1 + 0.1 * br, 0); o.low(0.11, 0.14); } },
  pray: { arms: 2, at(o) { for (const s of [-1, 1]) o.hand(s, s * 0.022, 0.52, 0.2, s, -0.7, 0); o.body(0.1, 0, 0); o.head(0.3 + 0.03 * sin(o.t * 6), 0); o.low(0.02); } },
  // (both hands full)
  shrink: { arms: 0, at(o) { o.body(0.16 + 0.02 * sin(o.t * 6), o.s * 0.5, o.s * 0.08); o.head(0.24, o.s * 0.16); o.low(0.15, 0.07); } },
  turn: { arms: 0, face: 'wall', at(o) { o.body(0.26, 0, 0); o.head(0.34, 0); o.low(0.08, 0.05); } },
  /** Forehead, chest, one shoulder, the other, and the thumb kissed. */
  cross: { arms: 1, right: true, secs: 2.7, at(o) { const P = [[0.02, 0.86, 0.17], [0.02, 0.4, 0.19], [-0.15, 0.56, 0.15], [0.15, 0.56, 0.16], [0.02, 0.66, 0.21]], u = clamp(o.t / 2.3) * 4, i = Math.min(3, Math.floor(u)), f = sm(0.25, 0.85, u - i), a = P[i], b = P[i + 1]; o.hand(1, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + 0.03 * sin(f * Math.PI), 1, -0.7, 0.1); o.head(0.24, 0); o.body(0.05, 0, 0); } },
};
/** first: what they do at once; then: what comes after it, when the worst is over. */
const PLAN = {
  bang: { first: ['ears', 'duck', 'cover', 'ears'], then: ['heart', 'hug', null, null], hold: 1.3 },
  killed: { first: ['mouth', 'heads', 'duck', 'back', 'up', 'ears'], then: ['up', 'hide', 'hug', 'cross', 'pray', 'back', 'mouth'], hold: 1.7 },
  thing: { first: ['duck', 'ears', 'cover', 'back', 'heads'], then: ['heart', 'cross', 'knees', 'hug'], hold: 2.2 },
  doors: { first: ['back', 'cover', 'ears', 'hug', 'heads'], then: ['pray', 'hug', 'back', 'mouth'], hold: 2.6 },
  aimed: { first: ['up'], then: ['heart', 'hug'], hold: 1 },
};
const LINES = {
  killed: [['WHAT DID YOU DO?!', '¡¿QUÉ HICISTE?!'], ['THAT WAS A PERSON!', '¡ERA UNA PERSONA!'], ['NO, NO, NO. YOU KILLED THEM.', 'NO, NO, NO. LO MATASTE.'], ['OH GOD. OH GOD.', 'AY, DIOS. AY, DIOS.'], ['WHY?! THEY DID NOTHING TO YOU!', '¡¿POR QUÉ?! ¡NO TE HIZO NADA!'], ['YOU ARE WORSE THAN THEY ARE.', 'TÚ ERES PEOR QUE ELLOS.']],
  second: [['DO NOT LOOK AT ME LIKE THAT. PLEASE.', 'NO ME VEAS ASÍ. POR FAVOR.'], ['I DID NOT SEE ANYTHING.', 'YO NO VI NADA. TE LO JURO.'], ['PUT THAT AWAY.', 'YA GUARDA ESO.'], ['I WANT TO GET OUT.', 'YO YA ME QUIERO BAJAR.'], ['NOBODY MOVE. NOBODY MOVE.', 'NADIE SE MUEVA. NADIE SE MUEVA.']],
  thing: [['HOW DID YOU KNOW?', '¿CÓMO SUPISTE?'], ['IT WAS STANDING RIGHT NEXT TO ME!', '¡LO TENÍA AQUÍ JUNTITO!'], ['DID YOU SEE ITS FACE?!', '¡¿LE VISTE LA CARA?!'], ['THANK YOU. THANK YOU.', 'GRACIAS. GRACIAS.'], ['I TALKED TO THAT!', '¡YO PLATIQUÉ CON ESO!'], ['IS IT REALLY DEAD?', '¿DE VERAS YA SE MURIÓ?']],
  bang: [['WHAT IS WRONG WITH YOU?', '¿QUÉ TE PASA?'], ['MY EARS!', '¡MIS OÍDOS!'], ['WHAT ARE YOU SHOOTING AT?!', '¡¿A QUÉ LE TIRAS?!'], ['WARN ME NEXT TIME!', '¡AVISA, NO MANCHES!'], ['YOU COULD HAVE HIT ME!', '¡CASI ME DAS A MÍ!']],
  hurt: [['AGAIN! SHOOT IT AGAIN!', '¡OTRA VEZ! ¡DALE OTRA VEZ!'], ['IT DOES NOT FALL!', '¡NO SE CAE!'], ['THE DOORS! SHUT THE DOORS!', '¡LA PUERTA! ¡CIERRA LA PUERTA!']],
  aimed: [['HEY! POINT THAT SOMEWHERE ELSE.', '¡OYE! APUNTA PARA OTRO LADO.'], ['NO, NO! I AM A PERSON!', '¡NO, NO! ¡YO SÍ SOY PERSONA!'], ['EASY. EASY. I DID NOT DO ANYTHING.', 'TRANQUILO. YO NO HICE NADA.'], ['PLEASE. NOT ME.', 'POR FAVOR. A MÍ NO.'], ['CAREFUL WITH THAT.', 'CUIDADO CON ESO.']],
  still: [['WHAT DO YOU WANT ME TO DO?', '¿QUÉ QUIERES QUE HAGA?'], ['I HAVE CHILDREN.', 'TENGO HIJOS.'], ['TOUCH MY HAND. IT IS WARM. SEE?', 'TÓCAME LA MANO. ESTÁ CALIENTE. ¿VES?']],
  lowered: [['PHEW. THANK YOU.', 'UF. GRACIAS.'], ['DO NOT DO THAT AGAIN.', 'NO LO VUELVAS A HACER.'], ['MY LEGS ARE SHAKING.', 'ME TIEMBLAN LAS PIERNAS.']],
  click: [['WERE YOU GOING TO SHOOT ME?!', '¡¿ME IBAS A DISPARAR?!'], ['IT WAS EMPTY. IT WAS EMPTY.', 'ESTABA VACÍA. ESTABA VACÍA.']],
  body: [['ARE YOU GOING TO LEAVE THEM THERE?', '¿LO VAS A DEJAR AHÍ TIRADO?'], ['I CAN NOT STOP LOOKING.', 'NO PUEDO DEJAR DE VERLO.'], ['TAKE THEM OUT. PLEASE.', 'SÁCALO DE AQUÍ. POR FAVOR.'], ['IT MOVED. I SWEAR IT MOVED.', 'SE MOVIÓ. TE JURO QUE SE MOVIÓ.']],
  out: [['REST IN PEACE.', 'QUE DESCANSE EN PAZ.'], ['JUST LIKE THAT? THROWN AWAY?', '¿ASÍ NADA MÁS? ¿COMO BASURA?'], ['DO NOT LOOK BACK.', 'NO VOLTEES PARA ALLÁ.']],
  shut: [['THEY WERE ASKING FOR HELP!', '¡TE ESTABA PIDIENDO AYUDA!'], ['AND IF IT WAS A PERSON?', '¿Y SI SÍ ERA PERSONA?'], ['GOOD. BETTER SAFE.', 'BIEN HECHO. MÁS VALE.'], ['YOU DID NOT EVEN HESITATE.', 'NI LO PENSASTE.']],
  slam: [['DO NOT OPEN! DO NOT OPEN!', '¡NO ABRAS! ¡NO ABRAS!'], ['WILL THE GLASS HOLD?', '¿SÍ AGUANTA EL VIDRIO?'], ['LET US GO DOWN ALREADY!', '¡YA BÁJALE! ¡YA BÁJALE!'], ['IT IS LOOKING AT ME.', 'ME ESTÁ VIENDO A MÍ.']],
  hall: [['DO NOT SHOOT! DO NOT SHOOT!', '¡NO DISPARES! ¡NO DISPARES!'], ['HEY! I AM COMING IN, THAT IS ALL!', '¡OYE! ¡YO NADA MÁS VOY A SUBIR!'], ['WHAT WAS THAT?!', '¡¿QUÉ FUE ESO?!']],
};
/** Asked on the ride after you shot somebody who was one of them. [q, yes, no] as in talk.js. */
export const WHY = [
  { q: ['ARE YOU GOING TO SHOOT ME TOO?', '¿A MÍ TAMBIÉN ME VAS A DISPARAR?'], y: ['THEN LET ME PRAY FIRST.', 'ENTONCES DÉJAME REZAR.'], n: ['THEN PUT THAT THING AWAY.', 'ENTONCES GUARDA ESA COSA.'], fx: { y: 'next' } },
  { q: ['DID YOU KNOW IT WAS A PERSON?', '¿SABÍAS QUE SÍ ERA PERSONA?'], y: ['AND YOU SAY IT JUST LIKE THAT.', 'Y LO DICES ASÍ NADA MÁS.'], n: ['WE ALL MAKE MISTAKES. NOT LIKE THAT ONE.', 'TODOS NOS EQUIVOCAMOS. PERO NO ASÍ.'] },
  { q: ['CAN I GET OFF? I WILL NOT SAY ANYTHING.', '¿ME DEJAS BAJAR? NO LE DIGO A NADIE.'], y: ['THANK YOU. I SAW NOTHING.', 'GRACIAS. YO NO VI NADA.'], n: ['OKAY. OKAY. I STAY QUIET.', 'BUENO. BUENO. ME QUEDO CALLADO.'], fx: { y: 'next' } },
];
/** After the thing among them is dead. */
export const RELIEF = [
  { q: ['ARE THERE MORE LIKE THAT IN HERE?', '¿HAY MÁS DE ÉSOS AQUÍ ADENTRO?'], y: ['WHO? TELL ME WHO.', '¿QUIÉN? DIME QUIÉN.'], n: ['THAT IS WHAT WE THOUGHT BEFORE.', 'ESO CREÍAMOS HACE RATO.'], fx: { y: 'watch' } },
  { q: ['WOULD YOU KNOW IF IT WAS ME?', '¿TE DARÍAS CUENTA SI FUERA YO?'], y: ['GOOD. THEN DO NOT HESITATE.', 'QUÉ BUENO. ENTONCES NI LO DUDES.'], n: ['THAT DOES NOT CALM ME DOWN.', 'ESO NO ME TRANQUILIZA NADA.'] },
];

export function createFright({ game, camera, crew, events, gear, gun, inVR }) {
  const v = new THREE.Vector3(), eye = new THREE.Vector3(), pick = (a) => a[Math.floor(Math.random() * a.length)], L = (p) => tr(p[0], p[1]); let said = [], due = [], aim = null, coolAim = 0, calmT = 0, seenBody = new WeakSet(), slamT = 0, T = 0;
  const people = (f = () => true) => game.passengers.filter((p) => p.inst.h && p.state === 'standing' && !p.unmasked && !p.caught && f(p)), quiet = () => !crew.on || (game.devRun ? game.devRun.crew === 'none' : game.features && game.features.crew === 'off');
  const JOINTS = (h) => [h.torso, h.neck, h.head, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.hips, h.legL.hip, h.legL.knee, h.legL.foot, h.legR.hip, h.legR.knee, h.legR.foot];
  const empty = (h, s) => { const a = s < 0 ? h.armL : h.armR; return !a.gripping && !a.gripPalm && !(h.lost && h.lost.arm); }, itAt = () => (game.corpseInside && game.corpseInside()) || (game.visitor && !game.visitor.entered ? game.visitor.inst.object.position : null);
  const st = (inst) => inst.fr || (inst.fr = { style: null, next: null, t: 9, hold: 0, k: 0, jolt: 9, in: 0, s: Math.random() < 0.5 ? -1 : 1, like: Object.keys(STYLES).filter(() => Math.random() < 0.4), amp: 0.7 + Math.random() * 0.6, rate: 34 + Math.random() * 14, last: null, saved: null, lvl: 0 });

  /** One that these hands can do, that nobody next to them is doing. */
  function choose(inst, list, others) {
    const h = inst.h, hands = (empty(h, -1) ? 1 : 0) + (empty(h, 1) ? 1 : 0), F = st(inst), can = (n) => n == null || ((STYLES[n].arms <= hands) && !(STYLES[n].right && !empty(h, 1))), taken = others.map((q) => q.fr && (q.fr.want || q.fr.style)); let c = list.filter((n) => can(n) && n !== F.last && !(n && taken.includes(n))); if (!c.length) c = list.filter(can); if (!hands) return pick(['shrink', 'shrink', 'turn']); if (!c.length) return 'heart'; const mine = c.filter((n) => F.like.includes(n)); return pick(mine.length && Math.random() < 0.6 ? mine : c);
  }
  /** Something happened: this one starts, a moment after it did. */
  function start(inst, kind, late, others = []) {
    const F = st(inst), P = PLAN[kind]; if (kind === 'doors' && F.style && F.t < 2.5) return; F.kind = kind; F.in = late; F.want = choose(inst, P.first, others); F.after = choose(inst, P.then, others); F.holdFor = P.hold * (0.75 + Math.random() * 0.6); F.fresh = true;
  }
  function all(kind, not = null) { const Q = people((p) => p !== not); Q.forEach((p, i) => start(p.inst, kind, p.impostor ? 0.55 + Math.random() * 0.35 : 0.02 + Math.random() * 0.17 + i * 0.03, Q.filter((q) => q !== p).map((q) => q.inst))); }

  // ---------------------------------------------------------------- words
  const speak = (list, wait, who = null, o = {}) => { if (!quiet() && game.night > 1) due.push({ t: wait, list, who, o }); };
  function talk(dt) {
    for (const d of due.slice()) { d.t -= dt; if (d.t > 0) continue; due.splice(due.indexOf(d), 1); if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state) || crew.asking) continue; const Q = people((p) => p.crew && (!d.o.not || p !== d.o.not)), p = d.who && Q.includes(d.who) ? d.who : d.who ? null : pick(Q); if (!p) continue; let c = d.list.filter((l) => !said.includes(l)); if (!c.length) { said = said.filter((l) => !d.list.includes(l)); c = d.list; } const l = pick(c); said.push(l); crew.say(p.inst, L(l), { mood: d.o.mood || 'scared', hold: 1.7 }); p.crew.eye = 'you'; p.crew.eyeT = 2.8; p.crew.eyeIn = 0; if (d.o.f) d.o.f(p); }
  }

  // ---------------------------------------------------------------- the gun on somebody
  function aiming(dt) {
    coolAim -= dt; const ok = gear.inHand('gun') && !gun.open && !game.paused && ['open', 'opening', 'closing', 'descending'].includes(game.state) && !events.active && !(crew.talk && crew.talk.busy) && !game.dark(); let who = null;
    if (ok && game.night > 1) { const ray = api.ray && api.ray(); if (ray) { let best = 2.4; for (const p of people((q) => q.crew)) { p.inst.h.head.getWorldPosition(v); const d = v.distanceTo(ray.origin); v.y -= 0.12; if (d < best && ray.distanceToPoint(v) < 0.2 && ray.direction.dot(v.sub(ray.origin)) > 0) { best = d; who = p; } } } }
    if (aim && aim.p !== who) { aim.off += dt; if (aim.off > 0.7) { if (aim.told && people().includes(aim.p)) { const F = st(aim.p.inst); F.hold = Math.min(F.hold, 0.2); if (Math.random() < 0.7) speak(LINES.lowered, 0.35, aim.p, { mood: 'calm' }); coolAim = 16; } aim = null; } return; }
    if (!who) return; if (!aim) { if (coolAim > 0 || (who.aimedAt || 0) >= 2) return; aim = { p: who, t: 0, off: 0, told: 0 }; } aim.t += dt; aim.off = 0; const need = TOUCH && !inVR() ? 2.4 : 1.1;
    if (!aim.told && aim.t > need) { aim.told = 1; who.aimedAt = (who.aimedAt || 0) + 1; start(who.inst, 'aimed', who.impostor ? 0.35 : 0.05); st(who.inst).lvl = 0.75; speak(LINES.aimed, who.impostor ? 0.5 : 0.2, who); audio.gasp(who.inst.object.position); }
    else if (aim.told === 1 && aim.t > need + 4.2) { aim.told = 2; speak(LINES.still, 0, who); for (const q of people((x) => x !== who)) { if (q.crew) { q.crew.eye = who.inst.object; q.crew.eyeT = 2; q.crew.eyeIn = Math.random() * 0.4; } } }
    if (aim.told) { const F = st(who.inst); F.hold = Math.max(F.hold, 0.4); F.lvl = Math.max(F.lvl, 0.7); }
  }

  const api = {
    STYLES, LINES, ray: null, get aim() { return aim; }, due: () => due.length,
    reset() { said = []; due = []; aim = null; coolAim = 0; slamT = 0; api.ask = null; seenBody = new WeakSet(); },
    /** r: what shoot() came to. where: 'cabin' | 'hall'. */
    shot(r, { hall = false, victim = null } = {}) {
      if (['closed', null, 'roof', 'gate', 'them'].includes(r)) return; const V = game.visitor && !game.visitor.entered && game.visitor;
      if (r === 'empty') { const ray = api.ray && api.ray(); if (!ray) return; for (const p of people((q) => q.crew)) { p.inst.h.head.getWorldPosition(v); v.y -= 0.12; if (v.distanceTo(ray.origin) < 2.4 && ray.distanceToPoint(v) < 0.22 && ray.direction.dot(v.sub(ray.origin)) > 0) { start(p.inst, 'aimed', p.impostor ? 0.5 : 0.06); st(p.inst).lvl = 0.9; speak(LINES.click, 0.5, p); return; } } return; }
      if (r === 'human') { all('killed', victim); for (const p of people()) st(p.inst).lvl = 1; speak(LINES.killed, 0.9 + Math.random() * 0.5); if (people().length > 1 || Math.random() < 0.5) speak(LINES.second, 4 + Math.random() * 1.2); if (Math.random() < 0.85) api.ask = WHY; if (V) api.visitor(V, 'killed'); }
      else if (r === 'impostor') { all('thing', victim); for (const p of people()) st(p.inst).lvl = 1; speak(LINES.thing, 2.3 + Math.random() * 0.7); if (!hall && Math.random() < 0.6) api.ask = RELIEF; }
      else if (r === 'visitor') { all('doors'); for (const p of people()) st(p.inst).lvl = 0.7; if (Math.random() < 0.6) speak(LINES.hurt, 0.5); }
      else { all('bang'); for (const p of people()) st(p.inst).lvl = 0.65; if (Math.random() < 0.75) speak(LINES.bang, 0.8 + Math.random() * 0.4); if (V) api.visitor(V, 'bang'); }
    },
    /** The one out there heard it too: stops, hands up or arms over the head. Person or not, all the same. */
    visitor(V, kind) { if (!V.inst.h || !(V.def.kind === 'human' || V.inst.mask) || V.unmasked || !['approach', 'wait'].includes(V.phase) || V.run) return; const F = st(V.inst); start(V.inst, kind === 'killed' ? 'aimed' : 'bang', 0.05 + Math.random() * 0.12); F.lvl = 0.9; F.holdFor = 1.5; F.after = null; V.holdT = Math.max(V.holdT || 0, 1.7); V.flinchT = Math.max(V.flinchT || 0, V.phase === 'wait' ? V.phaseT + 1.2 : 0); if (!quiet() && V.z > -11 && Math.random() < 0.6) audio.later(() => { if (game.visitor === V && !V.entered) crew.say(V.inst, L(pick(LINES.hall)), { mood: 'scared', hold: 1.3 }); }, 420); },
    /** The doors shut on somebody who looked like a person. */
    refused() { if (Math.random() < 0.4) speak(LINES.shut, 1.1, null, { mood: 'calm' }); },
    /** How scared, 0..1; the engine's own fear counts too (doors, lights, a body in here). */
    level(p, dt, want) {
      const F = st(p.inst); if (p.impostor) want = want > 0.3 ? want * 0.8 : 0; if (want > 0.45 && F.lvl < 0.2 && !F.fresh && !F.style) start(p.inst, 'doors', p.impostor ? 0.7 + Math.random() * 0.3 : Math.random() * 0.35, people((q) => q !== p).map((q) => q.inst));
      F.lvl = Math.max(want, F.lvl - dt * (F.hold > 0 || F.fresh ? 0 : 0.16)); return F.lvl;
    },
    /** Off again, before anything else moves them. */
    undo(inst) { const F = inst.fr; if (!F || !F.saved) return; for (const [j, x, y, z] of F.saved) j.rotation.set(x, y, z); const h = inst.h; h.hips.position.copy(F.hip); F.saved = null; },
    /** lvl: how much of it. Which way they want to face: F.yaw (null: as usual). */
    pose(inst, dt, lvl, { fake = false, inside = true } = {}) {
      const F = st(inst), h = inst.h; if (!h.legL) return; F.jolt += dt; if (F.fresh) { F.in -= dt; if (F.in <= 0) { F.fresh = false; F.jolt = 0; F.soon = F.want; F.want = null; F.hold = F.holdFor; } }
      const busy = inst.acts && inst.acts.doing; if (busy && (F.jolt < 1 || F.style)) inst.acts.drop();
      if (F.soon !== undefined && F.jolt > 0.1 && !busy) { if (F.style !== F.soon) F.swap = F.soon; F.soon = undefined; }
      if (F.swap !== undefined) { F.k = Math.max(0, F.k - dt * 2.7); if (F.k <= 0 || !F.style) { F.style = F.swap; F.swap = undefined; F.t = 0; F.k = 0; if (F.style) F.last = F.style; } }
      else if (F.style) { F.t += dt; F.hold -= dt; const secs = STYLES[F.style].secs, over = secs ? F.t > secs : F.hold <= 0; if (over && F.after !== undefined) { F.swap = F.after; F.after = undefined; F.hold = 2.2 + Math.random() * 3; } else if (over && (lvl < 0.3 || secs)) { F.swap = null; F.after = undefined; } else if (over && F.after === undefined && F.hold < -2.5) { F.swap = choose(inst, (PLAN[F.kind] || PLAN.doors).then.filter(Boolean), game.passengers.filter((q) => q.inst !== inst && q.inst.fr).map((q) => q.inst)); F.hold = 2.5 + Math.random() * 3; } /* nobody stays in one pose for ever */ F.k = Math.min(1, F.k + dt * (F.jolt < 0.7 ? 3.7 : 2.4)); }
      const wild = (F.style || F.jolt < 0.6) && lvl > 0.35 && !['heart', 'pray', 'cross'].includes(F.style), f = h.face; if (wild && !F.calm && f && f.human && !f.locked) F.calm = terror(f); else if (!wild && F.calm) { if (!f.locked) F.calm(); F.calm = null; } // (the face too)
      const jolt = F.jolt < 0.55 ? Math.exp(-F.jolt * 7) * Math.min(1, F.jolt / 0.08) : 0; if (jolt < 0.01 && (!F.style || F.k <= 0) ) return; api.undo(inst);
      F.hip = (F.hip || new THREE.Vector3()).copy(h.hips.position); F.saved = JOINTS(h).map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]); const k = sm(0, 1, F.k) * clamp(0.55 + lvl * 0.7), shake = fake ? 0 : clamp(lvl * 1.2) * F.amp;
      let low = 0, bent = 0; const o = { t: F.t, k, s: F.style && STYLES[F.style].arms === 1 && !empty(h, F.s) ? -F.s : F.s, hand(s, x, y, z, a, b, c) { if (!empty(h, s)) return; const q = shake * 0.007; reachTo(s < 0 ? h.armL : h.armR, x + sin(F.t * F.rate + s) * q, y + sin(F.t * F.rate * 1.13 + s * 2) * q, z, a, b, c, k * (s < 0 ? F.fl ?? 1 : F.fr1 ?? 1)); }, head(x, z) { const e = h.head.rotation; e.x += (x - e.x) * k; e.z += (z - e.z) * k; }, body(x, y, z) { const e = h.torso.rotation; e.x += x * k; e.y += y * k; e.z += z * k; }, low(d, b = 0) { low = d * k; bent = b * k; } };
      if (F.style) STYLES[F.style].at(o);
      const e = h.torso.rotation; e.z += sin(F.t * F.rate) * 0.007 * shake * k; h.head.rotation.x += sin(F.t * F.rate * 0.93) * 0.011 * shake * k; // the shivers
      if (jolt > 0) { const j = jolt * F.amp; low += 0.075 * j; bent += 0.03 * j; e.x += 0.16 * j; h.head.rotation.x += 0.22 * j; h.neck.rotation.x -= 0.1 * j; for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { a.shoulder.rotation.x -= 0.45 * j; a.shoulder.rotation.z -= (inside ? 0.06 : 0.28) * j * m; a.elbow.rotation.x -= 0.6 * j; } }
      if (low > 0.002) squat(h, low, bent);
      if (inside && F.style) { inst.object.updateMatrixWorld(true); for (const [A, n] of [[h.armL, 'fl'], [h.armR, 'fr1']]) { const open = game.doorT > 0.98 && game.state !== 'closing', ok = FITS(A.elbow.getWorldPosition(v), open) && FITS(A.hand.getWorldPosition(v), open) && FITS(A.hand.localToWorld(v.set(0, -0.16, 0)), open); F[n] = clamp((F[n] ?? 1) + (ok ? dt * 0.8 : -dt * (open ? 5 : 12)), open ? 0.3 : 0, 1); } } // (not through the walls)
    },
    /** The direction somebody frightened turns to, or null. */
    face(p) {
      const F = p.inst.fr; if (!F || !F.style || F.k < 0.2 || F.swap !== undefined) return null; const f = STYLES[F.style].face; if (f === 'you') { camera.getWorldPosition(eye); return Math.atan2(eye.x - p.x, eye.z - p.z); } if (f === 'wall') return Math.atan2(p.x < 0 ? -1 : 1, 0.35); if (f === 'it') { const a = itAt(); return a && Math.hypot(a.x - p.x, a.z - p.z) > 0.25 ? Math.atan2(a.x - p.x, a.z - p.z) : null; } return null;
    },
    /** After a killing they keep away from you: metres, [x, z] to add to their place. */
    away(p) { if (!(game.glareUntil > game.t) || p.impostor) return null; camera.getWorldPosition(eye); const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz) || 1; if (d > 1.25) return null; const k = Math.min(0.22, (1.25 - d) * 0.4); return [dx / d * k * 0.3, dz / d * k]; },
    update(dt) {
      T += dt; if (['intro', 'gameover', 'win', 'hub', 'below'].includes(game.state)) { due.length = 0; aim = null; return; } if (game.state === 'jumpscare') { if (!calmT) all('thing'); calmT = 1; return; } calmT = 0; talk(dt); aiming(dt);
      // a body that has been dragged out; one that lies there on the way down
      for (const b of game.bodies) { if (b.far || b.impostor) continue; if (b.out && !seenBody.has(b)) { seenBody.add(b); if (Math.random() < 0.7) speak(LINES.out, 0.7, null, { mood: 'whisper' }); const c = people((p) => !p.impostor); for (const p of c) if (Math.random() < 0.5) { const F = st(p.inst); if (empty(p.inst.h, 1)) { F.want = 'cross'; F.after = null; F.in = Math.random() * 0.8; F.holdFor = 2.7; F.fresh = true; F.lvl = Math.max(F.lvl, 0.5); } } } else if (!b.out && b.t > 9 && !b.told && game.state === 'descending') { b.told = true; speak(LINES.body, 0.2, null, { mood: 'whisper' }); } }
      const V = game.visitor; slamT -= dt; if (V && V.def.kind === 'monster' && V.phase === 'rejected' && V.slam && V.slam.hits > 0 && slamT <= 0 && !events.active) { slamT = 25; if (Math.random() < 0.55) speak(LINES.slam, 0.25); }
    },
  };
  return api;
}
