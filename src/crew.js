// The people riding with you: where they are going, what they say, and what they do about it.
//
//   Everybody who gets on has a floor. When the cabin stops there they step up to the doors, look out, and either get off,
//   change their mind, or let whoever is coming get in first. Press CLOSE before they are through the doors and they stay.
//   Getting off with a monster in the hall ends badly. Whoever got off can be waiting at a later stop: safe and sound, or
//   (if the hall went dark on them, from the nights with impostors on) wearing the same face with something else behind it.
//   They talk to you too, and you can answer: talk.js.
//   They also give advice about who is at the doors, talk on the ride, accuse each other, and lean on the doors when these jam.
//
// NOTHING HERE IS PROOF. Advice comes from a temperament (sharp: usually right, panicky: always "shut it", kind: always "let
// them in", impostor: always the wrong way round) and people also refuse to get off because of an ordinary person.
// Everything is drawn from the run's seed, so each run plays differently and tests can repeat one.
//
// main.js calls: reset, board, update (once a frame), and from updatePassengers place / face / look / pose. State: p.crew.
import * as THREE from 'three';
import { makeRng, canvasTex } from './psx.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { audio } from './audio.js';
import { spanish } from './platform.js';
import { createTalk } from './talk.js';
import { sfx } from './sfx_crew.js';
import { sfx as evSfx } from './sfx_events.js';

export const CREW = {
  ground: 0.3,                                   // chance that somebody rides all the way down
  go: { empty: 0.92, human: 0.7, monster: 0.4 }, // chance to really get off, by what is out there
  advice: 0.32, chat: 0.42, accuse: 0.3,         // per stop / per ride / of the chats
  back: 0.45, backTaken: 0.75,                   // chance that someone who got off / was taken turns up again (once a run)
  near: -9,                                      // a visitor closer than this goes first
  stay: -0.72,                                   // CLOSE still keeps a leaver who is not past this z
  meet: 1.5, maxTaken: 2, help: 0.8,              // help: somebody leans on jammed doors
};
const EN = {
  floor: ['%, PLEASE.', 'FLOOR %.', 'I LIVE ON %.', '%. HURRY.', '% FOR ME.', 'CAN YOU STOP AT %?'],
  ground: ['ALL THE WAY DOWN.', 'GROUND FLOOR. PLEASE.', 'JUST GET ME OUT OF HERE.', 'DOWN. AS FAR AS IT GOES.'],
  silent: ['...'],
  mine: ['THIS IS ME.', 'MY FLOOR.', 'THIS IS MY STOP.', 'HERE. THIS IS IT.'],
  bye: ['THANK YOU.', 'GOOD LUCK.', 'TAKE CARE.', 'DO NOT STOP FOR ANYONE.'],
  no: ['NO. NOT HERE.', 'NOT THIS ONE.', 'I CHANGED MY MIND.', 'KEEP GOING. PLEASE.', 'IT LOOKS WRONG OUT THERE.'],
  after: ['AFTER YOU.', 'LET THEM IN FIRST.', 'WAIT. SOMEBODY IS COMING.'],
  missed: ['THAT WAS MY FLOOR!', 'HEY! I LIVE THERE!', 'WHY DID YOU DO THAT?'],
  full: ['TAKE MY PLACE.', 'IT IS TOO FULL. I WILL WALK.'],
  open: ['LET THEM IN.', 'THEY NEED HELP.', 'I KNOW THAT PERSON!', 'OPEN. THEY ARE SCARED.', 'WE CAN NOT LEAVE THEM.'],
  shut: ['SHUT IT. SHUT IT!', 'THAT IS NOT A PERSON.', 'DO NOT LET THAT IN.', 'LOOK AT HOW IT WALKS.', 'CLOSE THE DOORS!'],
  chat: ['LONG NIGHT.', 'DID YOU HEAR THAT?', 'MY SISTER IS DOWN THERE.', 'IS IT ALWAYS THIS SLOW?', 'I HEARD SCREAMING UP THERE.', 'DO NOT STOP. PLEASE.', 'HOW MANY ARE LEFT?', 'IT KNEW MY NAME.', 'ARE WE ALMOST THERE?'],
  odd: ['YOU SMELL WARM.', 'I LIKE IT IN HERE.', 'ARE WE ALMOST THERE?', 'YOUR HEART IS SO LOUD.', 'I HAVE BEEN HERE BEFORE.'],
  accuse: ['DO NOT TRUST THAT ONE.', 'THAT ONE KEEPS STARING.', 'WHO IS THAT?', 'THAT ONE IS NOT BREATHING.'],
  back: ['IT IS ME. WRONG FLOOR.', 'YOU KNOW ME. LET ME IN.', 'I HAD TO COME BACK.', 'REMEMBER ME?'],
  push: ['PUSH!', 'HELP ME PUSH!', 'I HAVE GOT THIS SIDE!'],
  letin: ['LET IT IN.', 'IT IS COLD OUT THERE.'],
  horror: ['OH GOD. SHUT IT!', 'IT TOOK THEM!', 'CLOSE IT! CLOSE IT!'],
};
// The same lines, one by one, for a phone in Spanish (at most two rows of 32 letters).
const ES = {
  floor: ['AL %, POR FAVOR.', 'PISO %.', 'YO VIVO EN EL %.', 'AL %. RÁPIDO.', 'YO VOY AL %.', '¿ME DEJAS EN EL %?'],
  ground: ['HASTA ABAJO.', 'A LA PLANTA BAJA, POR FAVOR.', 'NADA MÁS SÁCAME DE AQUÍ.', 'ABAJO. LO MÁS ABAJO QUE SE PUEDA.'],
  silent: ['...'],
  mine: ['AQUÍ ES.', 'ÉSTE ES MI PISO.', 'AQUÍ ME BAJO.', 'YA. AQUÍ MERO.'],
  bye: ['GRACIAS.', 'SUERTE.', 'CUÍDATE.', 'NO TE PARES POR NADIE.'],
  no: ['NO. AQUÍ NO.', 'NO, ÉSTE NO ES.', 'SIEMPRE NO ME BAJO.', 'SÍGUELE. POR FAVOR.', 'ALGO ANDA MAL ALLÁ AFUERA.'],
  after: ['PÁSALE TÚ PRIMERO.', 'DEJA QUE ENTRE PRIMERO.', 'ESPÉRATE. AHÍ VIENE ALGUIEN.'],
  missed: ['¡ÉSE ERA MI PISO!', '¡OYE! ¡AHÍ VIVO!', '¿POR QUÉ HICISTE ESO?'],
  full: ['TE DEJO MI LUGAR.', 'YA NO CABEMOS. YO ME VOY A PIE.'],
  open: ['DÉJALO ENTRAR.', 'NECESITA AYUDA.', '¡YO LO CONOZCO!', 'ÁBRELE. TIENE MIEDO.', 'NO LO PODEMOS DEJAR AHÍ.'],
  shut: ['¡CIERRA! ¡CIÉRRALE!', 'ESO NO ES UNA PERSONA.', 'NO DEJES QUE ENTRE ESO.', 'MIRA CÓMO CAMINA.', '¡CIERRA LA PUERTA!'],
  chat: ['QUÉ NOCHE TAN LARGA.', '¿OÍSTE ESO?', 'MI HERMANA ESTÁ ALLÁ ABAJO.', '¿SIEMPRE BAJA ASÍ DE LENTO?', 'OÍ GRITOS ALLÁ ARRIBA.', 'NO TE PARES. POR FAVOR.', '¿CUÁNTOS PISOS FALTAN?', 'SE SABÍA MI NOMBRE.', '¿YA MERO LLEGAMOS?'],
  odd: ['HUELES CALIENTITO.', 'ME GUSTA AQUÍ ADENTRO.', '¿YA MERO LLEGAMOS?', 'SE OYE MUCHO TU CORAZÓN.', 'YO YA HABÍA ESTADO AQUÍ.'],
  accuse: ['NO TE FÍES DE ÉSE.', 'ÉSE NO DEJA DE MIRAR.', '¿Y ÉSE QUIÉN ES?', 'ÉSE NO ESTÁ RESPIRANDO.'],
  back: ['SOY YO. ME EQUIVOQUÉ DE PISO.', 'YA ME CONOCES. ÁBREME.', 'ME TUVE QUE REGRESAR.', '¿TE ACUERDAS DE MÍ?'],
  push: ['¡EMPUJA!', '¡AYÚDAME A EMPUJAR!', '¡YO TENGO ESTE LADO!'],
  letin: ['DÉJALO ENTRAR.', 'HACE FRÍO ALLÁ AFUERA.'],
  horror: ['¡DIOS MÍO! ¡CIERRA!', '¡SE LO LLEVÓ!', '¡CIÉRRALE! ¡CIÉRRALE!'],
};
const L = new Proxy(EN, { get: (o, k) => (spanish() ? ES : o)[k] });
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const full = (arm) => !!(arm.gripping || arm.gripPalm); // something in that hand (humanoid.js holdInHand)
const toward = (a, b, k) => a + (b - a) * k;

export function createCrew({ game, camera, scene, spots, events, haptics, inVR }) {
  let rng = makeRng(1), t = 0, quiet = 0, stop = null, ride = null, kill = null, taken = 0, planned = false, jam = null;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), fwd = new THREE.Vector3();
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const busy = () => !!(game.devRun && game.devRun.crew === 'busy');
  const off = () => !crew.on || !!(game.devRun ? game.devRun.crew === 'none' : game.features.crew === 'off');
  /** Night 2: people only get off. No talk about who is at the doors, nobody taken, nobody back. */
  const calm = () => !busy() && !!game.features && game.features.crew === 'calm';
  const chance = (k) => rng() < k || busy(); // (always one draw, so the dev switch keeps the rest of the run)
  const standing = (f = () => true) => game.passengers.filter((p) => p.crew && p.state === 'standing' && !p.unmasked && f(p));
  const free = (p) => !p.crew.off && !p.crew.help && !p.caught;
  const talk = createTalk({ game, camera, inVR, haptics, crewOf: () => api });

  // ---------------------------------------------------------------- what they say: a plate over the head, typed out
  const PW = 204, PH = 46, X = 2, WIDE = 32, plates = [0, 1].map(() => {
    const tex = canvasTex(PW * X, PH * X, () => {}); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; // text has to be readable from any angle
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PW / 400, PH / 400), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    m.renderOrder = 1390; m.visible = false; m.userData.keep = true; scene.add(m); return { m, tex, who: null };
  });
  /** One row if it fits, otherwise two of about the same length. */
  function rows(text) { if (text.length <= WIDE) return [text]; let cut = -1; for (let i = 0; i < text.length; i++) if (text[i] === ' ' && i <= WIDE && text.length - i - 1 <= WIDE && (cut < 0 || Math.abs(i - text.length / 2) - (text[i - 1] === '.' || text[i - 1] === ',' ? 6 : 0) < Math.abs(cut - text.length / 2) - (text[cut - 1] === '.' || text[cut - 1] === ',' ? 6 : 0))) cut = i; return cut < 0 ? [text] : [text.slice(0, cut), text.slice(cut + 1)]; }
  function draw(pl) {
    const g = pl.tex.image.getContext('2d'); g.setTransform(X, 0, 0, X, 0, 0); g.clearRect(0, 0, PW, PH); const R = pl.rows, a = pl.side < 0 ? '< ' : '', b = pl.side > 0 ? ' >' : '';
    const w = Math.min(PW, Math.max(...R.map((t) => pixelTextWidth(t)), pl.sub ? pixelTextWidth(pl.sub, '3x5') : 0) + 12 + (a || b ? 12 : 0)), x = Math.round((PW - w) / 2), h = 11 * R.length + 7 + (pl.sub ? 9 : 0), y0 = Math.round((PH - h) / 2);
    g.fillStyle = 'rgba(11,12,8,0.82)'; g.fillRect(x, y0, w, h); g.fillStyle = pl.ask ? '#a88a42' : '#5a5f4a'; g.fillRect(x, y0 + h - 1, w, 1); let left = pl.n;
    R.forEach((t, i) => { const last = i === R.length - 1; pixelText(g, (i ? '' : a) + t.slice(0, Math.max(0, left)).padEnd(t.length) + (last ? b : ''), PW / 2, y0 + 5 + i * 11, pl.mood === 'scared' ? '#e8a23a' : '#d8d0ac', { align: 'center' }); left -= t.length + 1; });
    if (pl.sub && pl.n >= pl.text.length) pixelText(g, pl.sub, PW / 2, y0 + 7 + R.length * 11, '#a88a42', { font: '3x5', align: 'center' });
    pl.tex.needsUpdate = true;
  }
  /** inst: a visitor / passenger instance. */
  function say(inst, text, { mood = 'calm', hold = 1.5, up = 0, sub = '', ask = false } = {}) {
    const pl = plates.find((q) => q.who === inst) || plates.find((q) => !q.who) || plates.reduce((a, b) => (a.t > b.t ? a : b));
    const hgt = inst.h ? inst.h.height / 1.72 : 1;
    Object.assign(pl, { who: inst, text, rows: rows(text), sub, ask, up, n: 0, t: 0, side: 0, mood, end: text.length * 0.045 + hold, pitch: Math.max(0.85, Math.min(1.7, 1 + (1.02 - hgt) * 5)), at: null });
    pl.m.visible = true; pl.m.material.opacity = 1; draw(pl); quiet = 0; crew.log.push([game.floor, text]); if (crew.log.length > 200) crew.log.shift();
    if (inst.h) { inst.h._talk = 0; if (inst.h.face) inst.h.face.saying = text.length * 0.045 + 0.1; }
  }
  const headOf = (inst, out) => { if (inst.h && inst.h.head) return inst.h.head.localToWorld(out.set(0, 0.12, 0)); inst.object.getWorldPosition(out); out.y += 1.5; return out; };
  function updatePlates(dt) {
    camera.getWorldPosition(v2); camera.getWorldDirection(fwd); const yaw0 = Math.atan2(fwd.x, fwd.z);
    const wide = inVR() ? 0.42 : Math.min(0.42, Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect) * 0.35);
    for (const pl of plates) {
      if (!pl.who) continue;
      pl.t += dt; const n = Math.min(pl.text.length, Math.floor(pl.t / 0.045));
      headOf(pl.who, v);
      if (n !== pl.n) { for (let i = pl.n; i < n; i++) if (i % 3 === 0 && pl.text[i] !== '.') sfx.syllable(v, pl.pitch, pl.mood, n >= pl.text.length - 3); pl.n = n; pl.dirty = true; }
      // next to the speaker's head; somebody outside your view: at the edge, with an arrow to the side they are on
      const dx = v.x - v2.x, dz = v.z - v2.z, far = Math.max(0.3, Math.hypot(dx, dz)); let a = Math.atan2(dx, dz) - yaw0; a = Math.atan2(Math.sin(a), Math.cos(a));
      const c = Math.max(-wide, Math.min(wide, a)), side = Math.abs(a) > wide + 0.35 ? (a > 0 ? -1 : 1) : 0; // (+yaw = to the left)
      if (side !== pl.side) { pl.side = side; pl.dirty = true; }
      if (pl.dirty) { pl.dirty = false; draw(pl); }
      const d = side ? 1 : Math.max(0.75, Math.min(far, 2.2)), y = side ? v2.y - 0.22 : v2.y + (v.y + 0.24 - v2.y) * (d / far);
      v.set(v2.x + Math.sin(yaw0 + c) * d, Math.max(v2.y - d * 0.35, Math.min(v2.y + d * 0.22, y)) + (side ? 0 : pl.up) + (plates.indexOf(pl) && plates[0].who ? d * (0.06 + 0.02 * (plates[0].rows.length + pl.rows.length) + (plates[0].sub || pl.sub ? 0.02 : 0)) : 0), v2.z + Math.cos(yaw0 + c) * d);
      if (!pl.at) pl.at = v.clone(); else pl.at.lerp(v, Math.min(1, dt * 7)); // trails after the head a little: nothing glued to the eyes
      pl.m.position.copy(pl.at); pl.m.lookAt(v2); pl.m.scale.setScalar(Math.max(0.75, pl.at.distanceTo(v2)) * 1.55 * (0.6 + 0.4 * ease(pl.t / 0.12)));
      pl.m.material.opacity = 1 - ease((pl.t - pl.end) / 0.25);
      if (pl.t > pl.end + 0.25) { pl.who = null; pl.m.visible = false; }
    }
  }

  const api = { say, standing, free, hushOne(inst) { for (const pl of plates) if (pl.who === inst) pl.end = Math.min(pl.end, pl.t); }, accuse };
  function accuse(p, who) { say(p.inst, pick(L.accuse), { mood: 'whisper', hold: 2 }); p.crew.point = { t: 0, dur: 2.4, at: who }; heads(who.inst.object, 2, p); crew.accused = who.impostor; }

  // ---------------------------------------------------------------- where they are going
  function newDest(p, first) {
    const later = game.schedule.filter((e) => e.floor < game.floor), a = rng(), b = rng(), k = first ? 2 : 1;
    p.crew.dest = busy() && later[0] ? later[0].floor : a < CREW.ground || later.length <= k ? 1 : later[Math.min(later.length - 1, k + Math.floor(b * 4) - (first ? 1 : 0))].floor;
  }
  function floorLine(p) {
    const c = p.crew, r = rng(), q = pick(L.floor);
    if (p.impostor && r < 0.3) return q.replace('%', game.floor + 1 + Math.floor(rng() * 3)); // a floor you have left behind
    if (r > (p.impostor ? 0.7 : 0.86)) return pick(L.silent);
    if (c.id === 'drunk' && r < 0.6) return q.replace('%', 40 + Math.floor(rng() * 50));
    return c.dest === 1 ? pick(L.ground) : q.replace('%', c.dest);
  }

  const entry = () => game.schedule.find((e) => e.floor === game.floor);
  const outside = () => { const w = game.visitor; return w && !w.entered ? w : null; };
  /** Give the others something to look at. */
  function heads(target, sec, but) { for (const q of standing((x) => x !== but)) { q.crew.eye = target; q.crew.eyeT = sec * (0.7 + rng() * 0.6); q.crew.eyeIn = 0.1 + rng() * 0.45; } }

  // ---------------------------------------------------------------- a stop
  function arrive() {
    stop = { floor: game.floor, t: 0, advised: false, adviseZ: -8 + rng() * 4.5, advise: chance(CREW.advice) && !calm() && events.active !== 'copy', greet: false };
    const w = outside(), kind = w ? w.def.kind : 'empty';
    let n = 0;
    for (const p of standing()) {
      const c = p.crew; if (c.dest < game.floor || n >= 2 || events.active === 'copy') continue; // (two of the same: nobody gets off now)
      const r = rng(), go = !p.impostor && (busy() || r < CREW.go[kind]);
      c.off = { stage: 'step', t: -0.25 - n * 1.1 - rng() * 0.6, go, think: 0.9 + rng() * 0.9, said: false }; n++;
    }
  }
  function updateStop(dt) {
    stop.t += dt; const w = outside();
    for (const p of game.passengers) {
      const c = p.crew; if (!c || !c.off) continue;
      const o = c.off; o.t += dt;
      if (p.state === 'leaving') { // through the doors, or stuck behind somebody: never hold the doors for ever
        if (p.z > -1.2 && o.t > 7.5) stay(p, null);
        continue;
      }
      if (game.state !== 'open') { if (game.state === 'closing' && !o.done) { o.done = true; c.off = null; newDest(p); if (o.t > 0 && !p.impostor && o.stage !== 'no') { say(p.inst, pick(L.missed), { mood: 'scared' }); c.eye = 'you'; c.eyeT = 3.5; c.eyeIn = 0; } } continue; }
      if (o.t < 0) continue;
      if (!o.said) { o.said = true; if (rng() < 0.8) say(p.inst, pick(L.mine)); }
      if (o.stage === 'step') {
        const close = w && w.z > CREW.near;
        if (close) { o.stage = 'hold'; o.wait = 0; if (rng() < 0.6) say(p.inst, pick(L.after)); }
        else if (o.t > o.think) { if (o.go) leave(p, pick(L.bye)); else refuse(p); }
      } else if (o.stage === 'hold') {
        if (!w) { o.wait += dt; if (o.wait > 1) { if (o.go) leave(p, pick(L.bye)); else refuse(p); } } // (the doors wait for whoever is on the way out)
      } else if (o.stage === 'no' && o.t > o.until) c.off = null;
    }
    // advice about who is coming
    if (stop.advise && !stop.advised && w && w.z > stop.adviseZ && game.state === 'open' && quiet > 1.6 && !game.dark()) {
      stop.advised = true; const p = pick(standing(free)) || null;
      if (p) {
        const bad = w.impostor ? rng() < 0.5 : w.def.kind === 'monster', r = rng(), T = p.crew.temper;
        const shut = p.impostor ? !bad : T === 'panicky' ? true : T === 'kind' ? false : r < 0.8 ? bad : !bad;
        say(p.inst, pick(shut ? L.shut : L.open), { mood: shut ? 'scared' : 'calm' }); p.crew.point = { t: 0, dur: 1.9, at: null }; heads(w.inst.object, 1.5, p);
      }
    }
    if (w && entry() && entry().back && !stop.greet && w.phase === 'wait' && w.phaseT > 0.3) { stop.greet = true; say(w.inst, pick(L.back)); heads(w.inst.object, 2); }
  }
  function leave(p, line) {
    const o = p.crew.off || (p.crew.off = { stage: 'go', t: 0 }); o.stage = 'go'; o.t = 0;
    const said = rng() < 0.7, kind = line && talk.bye(p); if (line && (said || kind)) say(p.inst, kind || line); p.crew.nod = 0.9; game.passengerLeave(p); heads(p.inst.object, 1.6, p);
  }
  function refuse(p) {
    const o = p.crew.off; o.stage = 'no'; o.t = 0; o.until = 1.6; say(p.inst, pick(L.no), { mood: 'scared' }); p.crew.shake = 1.1; newDest(p);
  }
  /** On the way out, but they stay after all. */
  function stay(p, line) { p.state = 'standing'; p.leaveSide = 0; p.crew.off = null; newDest(p); if (line) say(p.inst, line, { mood: 'scared' }); p.crew.eye = 'you'; p.crew.eyeT = 3.5; p.crew.eyeIn = 0; }

  // ---------------------------------------------------------------- it meets somebody in the hall
  function meets() {
    const w = outside(); if (kill || !w || w.def.kind !== 'monster' || taken >= CREW.maxTaken) return;
    if (!['approach', 'rejected'].includes(w.phase) || game.travel > 0.05 || !['open', 'closing'].includes(game.state)) return;
    const wz = w.inst.object.position.z;
    const p = game.passengers.find((q) => q.crew && q.state === 'leaving' && q.z < -2.3 && Math.abs(wz - q.z) < CREW.meet && q.inst.h);
    if (!p) return;
    taken++; kill = { p, w, t: 0, c: game.corridor, stage: 0 }; p.caught = true; p.crew.frightT = 0; p.crew.fright = w.inst.object;
    if (w.phase === 'approach') w.holdT = 2.3;
    audio.gasp(p.inst.object.position); game.flicker(0.3, 0.45); heads(p.inst.object, 3);
  }
  const lights = (k) => { if (!game.outage && kill.c === game.corridor && kill.c.setPower) kill.c.setPower(k); };
  function updateKill(dt) {
    const K = kill, p = K.p; K.t += dt;
    if (game.state === 'jumpscare' || game.corridor !== K.c || !['open', 'closing'].includes(game.state)) { endKill(); return; }
    const at = headOf(p.inst, v2.set(0, 0, 0)).clone();
    if (K.stage === 0 && K.t > 0.5) { K.stage = 1; p.crew.lost = true; sfx.scream(at, 1.25); audio.lightPop(); haptics.play('jam'); }
    if (K.stage >= 1 && K.stage < 3) lights(K.t < 0.56 ? 0.5 : K.t < 0.62 ? 0.05 : K.t < 0.7 ? 0.7 : 0);
    if (K.stage === 1 && K.t > 0.95) { // in the dark
      K.stage = 2; evSfx.crunch(at); audio.thud(at, 1);
      const d = new THREE.Vector3(p.x < 0 ? -1 : 1, 0, -0.7).normalize(); // thrown at the wall, down the hall: never into the doorway
      const i = game.passengers.indexOf(p); if (i >= 0) game.passengers.splice(i, 1);
      const b = { inst: p.inst, h: p.inst.h, impostor: false, floors: 0, out: true, far: true, t: 0, hit: { point: new THREE.Vector3(p.x, 1.25, p.z), dir: d }, pending: 0, rd: null };
      p.inst.h.face.frozen = true; game.bodies.push(b); game.dropBody(b); lose(p);
    }
    if (K.stage === 2 && K.t > 1.55) { K.stage = 3; audio.lightPop(); game.fearPulse = 0.9; }
    if (K.stage === 3) lights(K.t < 1.62 ? 0.6 : K.t < 1.74 ? 0.1 : K.t < 1.86 ? 0.8 : K.t < 1.95 ? 0.35 : 1);
    if (K.t > 2.3) { endKill(); const q = pick(standing((x) => !x.impostor)); if (q) { say(q.inst, pick(L.horror), { mood: 'scared' }); q.crew.point = { t: 0, dur: 1.6, at: null }; } }
  }
  function endKill() { if (kill.c && kill.c === game.corridor && kill.c.setPower && !game.outage) kill.c.setPower(1); kill.p.caught = false; kill = null; }

  function lose(p) { p.crew.lost = false; if (game.regulars) game.regulars.gone(p, 'taken'); if (!p.crew.again) game.stats.saved--; game.stats.lost++; game.score.lost(); comeBack(p, true); }

  /** Whoever got off may be waiting at a later stop. */
  function comeBack(p, wasTaken) {
    const r = rng(), r2 = rng(); if (planned || p.impostor || !p.crew.def || p.crew.again || (wasTaken && !game.features.impostors)) return;
    if (!busy() && r > (wasTaken ? CREW.backTaken : CREW.back)) return;
    const later = game.schedule.filter((e) => e.floor < game.floor && e.floor !== game.toFloor && !e.impostor && !e.event && !e.noted);
    const last = wasTaken ? game.schedule.length - 4 : game.schedule.length; // what is behind the face needs stops left to give itself away
    const c = later.slice(1).filter((e) => game.schedule.indexOf(e) <= last); if (!c.length) return;
    const e = c[Math.floor(r2 * c.length)]; planned = true; Object.assign(e, { def: p.crew.def, seed: p.crew.seed, kind: 'human', impostor: wasTaken, back: true });
    if (wasTaken && game.spareRound) game.spareRound(); // one more round stands in the box: always one per impostor, and a spare
  }

  // ---------------------------------------------------------------- the ride
  function updateRide(dt) {
    if (game.fright && game.fright.ask && game.stateT > 1.2 && !events.active && !game.gearHold && !game.outage && quiet > 2.2 && !talk.busy) { const c = standing((p) => free(p)), Q = game.fright.ask; game.fright.ask = null; if (c.length) { talk.ask(pick(c), pick(Q)); if (ride) ride.chat = false; return; } } // (you shot somebody: they want to know: fright.js)
    if (!ride) { ride = { chat: chance(CREW.chat) && !calm(), at: 0.9 + rng() * 1.8 }; if (events.dueRide) ride.chat = false; else talk.roll(ride, calm()); } // (one thing at a time: no small talk on a ride where something is going to happen)
    if (ride.talk && game.stateT > ride.at && !game.gearHold && !events.active && !game.outage && quiet > 2.5 && !busy()) { if (talk.begin(ride)) { ride.chat = false; return; } }
    if (!ride.chat || game.stateT < ride.at || game.gearHold || events.active || game.outage || quiet < 2.5) return;
    ride.chat = false; const p = pick(standing(free)); if (!p) return;
    const others = standing((q) => q !== p), imp = others.find((q) => q.impostor && q.floors >= 1), r = rng(), r2 = rng();
    if (others.length && r < CREW.accuse) {
      const people = others.filter((q) => !q.impostor), who = !p.impostor && imp && (r2 < 0.65 || !people.length) ? imp : pick(people.length ? people : others);
      accuse(p, who);
    } else { say(p.inst, pick(p.impostor && p.floors >= 2 && r2 < 0.6 ? L.odd : L.chat), { mood: r2 < 0.3 ? 'whisper' : 'calm' }); p.crew.eye = 'you'; p.crew.eyeT = 2.6; p.crew.eyeIn = 0; }
  }

  // ---------------------------------------------------------------- the doors jam: somebody puts their weight into it
  function updateJam(dt) {
    const on = events.active === 'door';
    if (on && !jam) { jam = { t: 0, p: null, said: false, r: rng(), r2: rng() }; }
    if (!on) { if (jam && jam.p) jam.p.crew.help = 0; jam = null; return; }
    jam.t += dt;
    if (!jam.p && jam.t > 0.7) { const c = standing((p) => !p.impostor && p.crew.temper !== 'panicky' && p.inst.h && !full(p.inst.h.armL) && !full(p.inst.h.armR)); if (c.length && (jam.r < CREW.help || c.some((p) => p.crew.sure))) { jam.p = c.find((p) => p.crew.sure) || c[Math.floor(jam.r2 * c.length)]; jam.p.crew.help = 1; jam.p.crew.off = null; say(jam.p.inst, pick(L.push), { mood: 'scared' }); } else jam.t = -99; }
    if (!jam.said && jam.t > 2.4 && quiet > 1.5) { jam.said = true; const i = standing((p) => p.impostor && p.floors >= 2)[0]; if (i) say(i.inst, pick(L.letin), { mood: 'whisper' }); }
  }

  const crew = {
    on: true, log: [], CREW, say, talk,
    /** Yes or no to whoever is asking (phone buttons, Y / N). */
    answer: (yes) => talk.answer(yes), get asking() { return talk.open; },
    get killing() { return !!kill; }, get returns() { return planned; }, get plates() { return plates; },
    reset(seed = 1) {
      rng = makeRng(Math.imul(seed ^ 0x2c9f17, 0x9e3779b1) >>> 0); for (let i = 0; i < 5; i++) rng();
      if (kill) { kill.p.caught = false; if (kill.c && kill.c.setPower) kill.c.setPower(1); } kill = null;
      t = quiet = taken = 0; stop = ride = jam = null; planned = false; crew.log.length = 0; crew.accused = null; talk.reset(seed); crew.hush();
    },
    settle: (dt) => updatePlates(dt), // (pictures: only the plates move)
    hush() { talk.stop(); for (const pl of plates) { pl.who = null; pl.m.visible = false; } },
    show(on) { for (const pl of plates) pl.m.visible = on && !!pl.who; },
    /** Somebody just got on. */
    board(p, w) {
      if (off()) return; const r = rng();
      p.crew = { id: w.def.id, def: w.def, seed: w.seed, again: !!w.again, old: w.regular || null, temper: r < 0.4 ? 'sharp' : r < 0.7 ? 'panicky' : 'kind', dest: 1, off: null, help: 0, helpK: 0, eyeT: 0, tellIn: 0.9 + rng() * 0.5 };
      newDest(p, true);
    },
    /** No room for the one who just got on: this one gives up the place. */
    makeRoom() { const c = game.passengers.filter((p) => !p.impostor && p.state !== 'leaving'); const p = c.length ? c[Math.floor(rng() * c.length)] : null; if (p) { if (p.crew) leave(p, pick(L.full)); else game.passengerLeave(p); } return p; },
    /** CLOSE while somebody is on the way out: whoever is still inside stays. */
    keep() { for (const p of game.passengers) if (p.crew && p.crew.off && p.state === 'leaving' && p.z > CREW.stay && !p.caught) stay(p, pick(L.missed)); },
    /** Out of sight, or the cabin left. */
    gone(p) { if (!p.crew || p.caught) return; if (p.crew.lost) { lose(p); return; } game.stats.home++; if (game.regulars) game.regulars.gone(p, 'home'); if (!p.impostor) game.score.home(p.floors); if (game.stealApi) game.stealApi.home(p); if (!calm()) comeBack(p, false); },
    /** What a helper adds to the push on jammed doors, in door widths per second. */
    push() { return jam && jam.p && jam.p.crew.helpK > 0.8 ? 0.016 : 0; },
    helping: (p) => !!(p.crew && p.crew.helpK > 0.05),

    // ---- from updatePassengers ----
    /** Where a standing passenger wants to be instead of the usual spot: [x, z, backwards] or null. */
    place(p) {
      const c = p.crew; if (!c) return null; if (c.cower) return [c.cower.x, c.cower.z, true, c.cower.yaw]; if (c.act) return c.act.at; const [sx, sz] = spots[p.spot]; // (cower: ev/behind.js; act: an event moves them, ev/copy.js)
      if (c.help) return [Math.sign(sx) * 0.6, Math.min(-0.17, (c.reach || 0.88) - 0.985), false]; // palms on the steel, not through it
      if (c.off && c.off.t > 0 && c.off.stage !== 'no') return sz > 0.3 ? [sx * 1.02, sz - 0.24, false] : [sx * 0.8, sz - 0.42, false]; // one step up to the doors
      if (c.off && c.off.stage === 'no') return [sx, sz, true]; // backs away from them
      return null;
    },
    face(p) {
      const c = p.crew; if (!c) return null; if (c.cower) return c.cower.yaw;
      if (c.act) return c.act.yaw;
      if (p.caught && c.fright) return Math.atan2(c.fright.position.x - p.x, c.fright.position.z - p.z);
      if (c.point && c.point.at) return Math.atan2(c.point.at.x - p.x, c.point.at.z - p.z);
      if (c.turned > 0 && !c.off) { camera.getWorldPosition(v2); const dx = v2.x - p.x, dz = v2.z - p.z; if (dx * dx + dz * dz > 0.09) return Math.atan2(dx, dz); } // talking to you: the whole body, not only the eyes
      return null;
    },
    /** Something to look at right now (world position), or null. */
    look(p) {
      const c = p.crew; if (!c) return null; if (c.cower) return c.cower.at;
      if (c.point && c.point.at) return c.point.at.inst.object.position;
      if (c.point || (c.off && c.off.t > 0)) { const w = outside(); return w ? w.inst.object.position : (c.ahead || (c.ahead = new THREE.Vector3(0, 1.5, -6))); }
      if (c.eyeT > 0 && c.eyeIn <= 0) return c.eye === 'you' ? camera.getWorldPosition(c.you || (c.you = new THREE.Vector3())) : c.eye && c.eye.parent ? c.eye.position : null;
      return null;
    },
    /** Takes last frame's gesture off again (elbows, legs and the torso's lean are not reset by the idle pose). */
    undo(p) { const s = p.crew && p.crew.saved; if (!s) return; p.crew.saved = null; for (const [j, x, y, z] of s) j.rotation.set(x, y, z); },
    /** Gestures on top of the idle / walk pose. */
    pose(p, h, dt) {
      const c = p.crew; if (!c || !h) return;
      if (h.legL) c.saved = [h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.torso, h.head, h.legL.hip, h.legL.knee, h.legR.hip, h.legR.knee].map((j) => [j, j.rotation.x, j.rotation.y, j.rotation.z]);
      c.eyeIn = (c.eyeIn || 0) - dt; if (c.eyeIn <= 0 && c.eyeT > 0) c.eyeT -= dt;
      const mix = (j, ax, val, k) => { j.rotation[ax] = toward(j.rotation[ax], val, k); };
      // pointing: the arm on the side of it goes up quickly, holds, sinks
      if (c.point) {
        const q = c.point; q.t += dt; const k = ease(q.t / 0.28) * (1 - ease((q.t - q.dur + 0.45) / 0.45)), arm = p.x < 0 ? (full(h.armL) ? h.armR : h.armL) : full(h.armR) ? h.armL : h.armR; // (not with the hand that holds the cane)
        mix(arm.shoulder, 'x', -1.42 + Math.sin(q.t * 11) * 0.05 * (q.t < 1 ? 1 : 0.3), k); mix(arm.elbow, 'x', -0.12, k); arm.shoulder.rotation.z *= 1 - k; mix(h.torso, 'x', 0.07, k);
        if (q.t > q.dur) c.point = null;
      }
      // pushing the jammed panel: feet back, weight forward, shoving in time with the breath
      c.helpK = toward(c.helpK || 0, c.help && p.z < -0.11 ? 1 : 0, Math.min(1, dt * 7));
      if (c.helpK > 0.01) {
        const k = c.helpK, s = Math.sin(t * 5.2), sh = Math.max(0, s);
        for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { mix(a.shoulder, 'x', -1.12 - sh * 0.05, k); mix(a.elbow, 'x', -0.85 + sh * 0.18, k); mix(a.shoulder, 'z', 0.06 * m, k); }
        if (k > 0.5) for (const a of [h.armL, h.armR]) { a.hand.updateWorldMatrix(true, false); const tip = Math.min(a.hand.localToWorld(v.set(0, -0.12, 0)).z, a.hand.localToWorld(v.set(0, 0, 0)).z - 0.03); c.reach = Math.max(c.reach || 0, p.inst.object.position.z - tip); } // how far these arms go
        mix(h.torso, 'x', 0.15 + sh * 0.06, k); mix(h.head, 'x', 0.12 + sh * 0.08, k);
        if (h.legL) { mix(h.legL.hip, 'x', -0.38, k); mix(h.legL.knee, 'x', 0.42, k); mix(h.legR.hip, 'x', 0.34, k); mix(h.legR.knee, 'x', 0.1, k); }
      }
      if (c.turned > 0) c.turned -= dt;
      if (c.shake > 0) { c.shake -= dt; const k = Math.min(1, c.shake * 3); h.head.rotation.y += Math.sin(t * 13) * 0.3 * k; h.armL.shoulder.rotation.x = toward(h.armL.shoulder.rotation.x, -0.55, k * 0.8); mix(h.armL.elbow, 'x', -1.35, k * 0.8); } // no, no
      if (c.nod > 0) { c.nod -= dt; h.head.rotation.x += Math.max(0, Math.sin((0.9 - c.nod) / 0.45 * Math.PI)) * 0.22; }
      // stepping up to look out: leans over to see down the hall
      c.peek = toward(c.peek || 0, c.off && c.off.t > 0 && (c.off.stage === 'step' || c.off.stage === 'hold') ? 1 : 0, Math.min(1, dt * 4));
      if (c.peek > 0.01) { h.torso.rotation.x += 0.12 * c.peek; h.torso.rotation.z += (p.x < 0 ? -1 : 1) * 0.07 * c.peek * (0.7 + 0.3 * Math.sin(t * 1.7)); }
      // face to face with it: a step short, arms up, bent back
      if (p.caught) {
        c.frightT += dt; const k = ease(c.frightT / 0.2);
        for (const [a, m] of [[h.armL, 1], [h.armR, -1]]) { mix(a.shoulder, 'x', -2.35 + 0.35 * m * 0.5 + Math.sin(t * 43 + m) * 0.05, k); mix(a.elbow, 'x', -0.95, k); mix(a.shoulder, 'z', -0.3 * m, k); } // hands up over the head: seen from behind too
        mix(h.torso, 'x', -0.22, k); mix(h.head, 'x', -0.2 + Math.sin(t * 39) * 0.03, k); if (h.legL) { mix(h.legL.knee, 'x', 0.35, k); mix(h.legR.knee, 'x', 0.3, k); }
      }
    },

    /** Once a frame, before the passengers move. */
    update(dt) {
      if (off()) { if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state)) crew.hush(); else updatePlates(dt); return; } // (somebody can still shout at you: steal.js)
      t += dt; quiet += dt;
      for (const p of game.passengers) if (p.crew && p.crew.tellIn > 0 && p.state === 'standing') { p.crew.tellIn -= dt; if (p.crew.tellIn <= 0 && !game.dark()) { say(p.inst, floorLine(p)); p.crew.eye = 'you'; p.crew.eyeT = 1.8; p.crew.eyeIn = 0; } }
      if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state)) { crew.hush(); if (kill) endKill(); return; }
      if (game.state === 'open' && (!stop || stop.floor !== game.floor)) arrive();
      if (stop && stop.floor === game.floor && game.state !== 'descending') { ride = null; updateStop(dt); }
      if (game.state === 'descending') updateRide(dt);
      updateJam(dt); talk.update(dt, !!events.active || !!game.outage || !!kill || !!game.gearHold || (game.state === 'open' && game.stateT > 0.6));
      if (kill) updateKill(dt); else meets();
      updatePlates(dt);
    },
  };
  return crew;
}
