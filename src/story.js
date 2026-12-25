// The story, told in the courtyard and never in the way of a night:
//   notes     the operator before you, Tomas, left one for each night survived. They lie about the courtyard with a faint light on them. The last one says how to leave.
//   calls     the manager rings the telephone by the mirror once per night. You can let it ring.
//   finale    after the seventh night (and any later one): sign the manager's contract, walk out to the taxi, or find Tomas behind the sheet (only somebody who read all six notes sees who it is) and take him along.
// The three endings are films (arrival.js endDesk, endSame, endDawn). Saved in localStorage 'dlii-story'.
import * as THREE from 'three';
import { canvasTex } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { TYPE, paperTile } from './paper.js';
import { makeHumanoid, idlePose, walkCycle } from './humanoid.js';
import { outfitOf } from './look.js';
import { loadProgress } from './progress.js';
import { sfx } from './sfx_events.js';
import { tr, how, tap } from './platform.js';

export const NOTES = [
  [['They told me seven nights. I am on the third.', 'If you are reading this, you came in through the same door I did.', 'Tomas Rivas, operator'], ['Me dijeron siete noches. Voy en la tercera.', 'Si lees esto, entraste por la misma puerta que yo.', 'Tomás Rivas, elevadorista']],
  [['They are not monsters. They are guests.', 'The hotel burned down in 1957 with everybody asleep.', 'Nobody has told them.'], ['No son monstruos. Son huéspedes.', 'El hotel se quemó en 1957 con todos dormidos.', 'Nadie les ha avisado.']],
  [['First you forget your name.', 'Then how you used to walk.', 'Then what your face was like. Look at them again.'], ['Primero se te olvida tu nombre.', 'Luego cómo caminabas.', 'Luego cómo era tu cara. Fíjate bien en ellos.']],
  [['I found a photograph behind the desk. June 1957.', 'The manager is in it.', 'Same jacket. Same tie. Same age.'], ['Encontré una foto atrás de la recepción. Junio de 1957.', 'Ahí sale el gerente.', 'El mismo saco. La misma corbata. La misma edad.']],
  [['Six nights now.', 'Today I looked in the mirror', 'and it took him a moment to look back.'], ['Ya llevo seis.', 'Hoy me vi en el espejo', 'y el del espejo tardó en voltear.']],
  [['When you finish he will hand you a paper. Do not sign it.', 'Do not get in the taxi alone either. It always comes back.', 'If you see me behind the sheet, call me by my name.'], ['Al terminar te va a dar un papel. No lo firmes.', 'Tampoco te subas solo al taxi. Siempre regresa.', 'Si me ves atrás de la sábana, dime por mi nombre.']],
];
/** By nights unlocked (2 .. 7). */
const CALLS = {
  2: [['Good work last night.', 'Tonight one of them will get in.', 'It will look like a person.'], ['Buen trabajo anoche.', 'Hoy se le va a subir uno de ellos.', 'Se va a ver como gente.']],
  3: [['The button fails now and then.', 'Do not stop pressing.', 'Nobody has come to fix it.'], ['El botón falla de repente.', 'Usted sígale picando.', 'Nadie ha querido venir a arreglarlo.']],
  4: [['The lights will go out tonight.', 'It is not the wiring.', 'The building remembers.'], ['Hoy se va a ir la luz.', 'No es la instalación.', 'Es que el edificio se acuerda.']],
  5: [['Have you found papers out there?', 'The last one left them. Rubbish.', 'Do not read them.'], ['¿Ha encontrado papeles en el patio?', 'Son basura del anterior.', 'No los lea.']],
  6: [['The last one asked questions too.', 'He had one night left.', 'You have two.'], ['El anterior también preguntaba mucho.', 'Le faltaba una noche.', 'A usted le faltan dos.']],
  7: [['Last night. Your contract is ready.', 'A permanent position.', 'Nobody retires from here.'], ['Última noche. Ya está su contrato.', 'Es de planta.', 'Aquí nadie se jubila.']],
};
export const ENDINGS = { desk: { n: 1, film: 'endDesk', name: ['THE CONTRACT', 'EL CONTRATO'], sub: ['A permanent position', 'Puesto de planta'] }, same: { n: 2, film: 'endSame', name: ['THE SAME SEAT', 'EL MISMO ASIENTO'], sub: ['Somebody was left in the courtyard', 'Alguien se quedó en el patio'] }, dawn: { n: 3, film: 'endDawn', name: ['TWO PASSENGERS', 'DOS PASAJEROS'], sub: ['Tomas remembers his name', 'Tomás ya se acuerda de su nombre'] } };

const KEY = 'dlii-story', num = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'number' || typeof x === 'string') : []);
let D = (() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; return { notes: num(s.notes), call: Number(s.call) || 0, ends: num(s.ends), due: !!s.due }; } catch (e) { return { notes: [], call: 0, ends: [], due: false }; } })(), test = null;
const save = () => { if (test) return; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* storage unavailable */ } };
export const story = {
  get notes() { return (test || D).notes; }, get ends() { return D.ends; }, get due() { return (test || D).due; },
  /** The seventh night is over: the courtyard is waiting for a decision. */
  set due(on) { if (test) { if (!on) test = null; return; } if (D.due !== on) { D.due = on; save(); } },
  /** DEV: the finale with every note read; nothing of it is kept. */
  rehearse() { test = { notes: [1, 2, 3, 4, 5, 6], call: 9, ends: [], due: true }; },
  read(n) { const S = test || D; if (!S.notes.includes(n)) { S.notes.push(n); save(); } },
  /** The call that has not been answered, or 0. */
  get call() { const u = Math.min(7, loadProgress().unlocked); return !test && CALLS[u] && D.call < u ? u : 0; }, heard(n) { D.call = Math.max(D.call, n); save(); },
  end(id) { if (test) { test = null; return; } if (!D.ends.includes(id)) D.ends.push(id); D.due = false; save(); },
};

// ------------------------------------------------------------------------------------------------ reading
/** A sheet of paper before your eyes: a page on a flat screen, a sheet in the air in the headset. */
export function createReader({ camera, scene, inVR }) {
  const W = 176, H = 176, tex = canvasTex(W, H, () => {}), sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: tex, fog: false, depthTest: false, transparent: true, side: THREE.DoubleSide })); sheet.renderOrder = 1490; sheet.visible = false; scene.add(sheet);
  const el = document.createElement('div'); el.id = 'note'; el.style.cssText = 'position:fixed;inset:0;z-index:7;display:none;align-items:center;justify-content:center;background:rgba(5,4,3,.45);cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none';
  const page = document.createElement('div'); page.style.cssText = `box-sizing:border-box;width:min(540px,76vw);max-height:92vh;padding:clamp(14px,4.4vh,34px) clamp(18px,4vw,38px);transform:rotate(-1.1deg);background:${paperTile()} 0 0 / 384px;color:#2c241a;box-shadow:inset 0 0 34px rgba(92,62,22,.45),5px 7px 0 rgba(0,0,0,.5);font:700 clamp(16px,4.6vh,23px)/1.36 ${TYPE}`; el.appendChild(page); document.body.appendChild(el);
  let open = false, since = 0; const e = new THREE.Vector3(), d = new THREE.Vector3();
  const wrap = (s, n) => { const out = ['']; for (const w of s.split(' ')) { if ((out[out.length - 1] + ' ' + w).trim().length > n) out.push(w); else out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim(); } return out; };
  const R = {
    el, sheet, get open() { return open; },
    show(n) {
      const lines = tr(NOTES[n - 1][0], NOTES[n - 1][1]), head = tr(`NOTE ${n} OF 6`, `NOTA ${n} DE 6`); open = true; since = performance.now(); sfx.clip && sfx.slide(null);
      if (!inVR()) { page.textContent = ''; const put = (t, css) => { const p = document.createElement('div'); p.textContent = t; p.style.cssText = css; page.appendChild(p); }; put(head, 'font-size:.68em;letter-spacing:.12em;color:#a8281a;margin-bottom:.7em'); lines.forEach((t, i) => put(t, `margin-bottom:${i === 2 ? 0 : 0.62}em`)); put(how('Click to put it back', 'Tap to put it back', 'Toca para dejarla en su lugar', 'Haz clic para dejarla en su lugar'), 'font-size:.62em;opacity:.55;margin-top:1.1em;text-align:right'); el.style.display = 'flex'; return; }
      const g = tex.image.getContext('2d'); g.fillStyle = '#c4b48a'; g.fillRect(0, 0, W, H); for (let i = 0; i < 120; i++) { g.fillStyle = i % 2 ? '#bdac80' : '#cbbc94'; g.fillRect((i * 53) % W, (i * 37) % H, 6, 1); } pixelText(g, head, 10, 11, '#a8281a'); let y = 30; for (const t of lines) { for (const l of wrap(t, 26)) { pixelText(g, l, 10, y, '#2c241a'); y += 11; } y += 7; } pixelText(g, 'TRIGGER: PUT IT BACK', W - 10, H - 13, '#7a6c4c', { font: '3x5', align: 'right' }); tex.needsUpdate = true;
      camera.getWorldPosition(e); camera.getWorldDirection(d); d.y = 0; d.normalize(); sheet.position.copy(e).addScaledVector(d, 0.72); sheet.position.y = e.y - 0.1; sheet.lookAt(e.x, e.y, e.z); sheet.visible = true;
    },
    /** false: too soon, the same press that opened it. */
    close() { if (!open || performance.now() - since < 250) return false; open = false; sheet.visible = false; el.style.display = 'none'; return true; },
    update() { if (open && sheet.visible) { camera.getWorldPosition(e); if (e.distanceTo(sheet.position) > 1.7) { open = false; sheet.visible = false; } } }, hush() { open = false; sheet.visible = false; el.style.display = 'none'; },
  };
  for (const n of ['pointerdown', 'pointermove', 'click']) el.addEventListener(n, (q) => { q.stopPropagation(); if (q.cancelable) q.preventDefault(); }); el.addEventListener('pointerup', (q) => { q.stopPropagation(); R.close(); });
  addEventListener('keydown', (q) => { if (open && ['Escape', 'Enter', 'Space', 'KeyE'].includes(q.code)) { q.stopImmediatePropagation(); q.preventDefault(); R.close(); } }, true);
  return R;
}

// ------------------------------------------------------------------------------------------------ what lies in the courtyard
/** x, y, z, turn, lying (1) or pinned up (0). The fountain, a bench, the table with candles, the foot of a tree, the wall by the gate, the bench by the sheet. */
const PLACES = [[0.32, 0.585, -9.98, 0.2, 1], [3.6, 0.52, -11.3, -1.3, 1], [3.3, 0.765, -13.02, -0.6, 1], [-2.76, 0.475, -7.86, 0.9, 1], [2.05, 1.45, -17.2, 0, 0], [-3.55, 0.52, -12.62, 1.4, 1]];
const PHONE = [1.68, 1.42, -4.36], TOMAS = [-2.35, 0, -13.55];
const v = new THREE.Vector3(), w = new THREE.Vector3();
const basic = (o) => new THREE.MeshBasicMaterial({ fog: false, ...o });

/** patio, root: where it goes. finale: a decision is waiting. */
export function createStory({ patio, root, hints, reader, inVR, finale }) {
  const u = loadProgress().unlocked, G = new THREE.Group(); G.name = 'story'; root.add(G); let t = 0, cool = 0;
  // ---- the notes
  const paper = canvasTex(20, 26, (g) => { g.fillStyle = '#e2d6b2'; g.fillRect(0, 0, 20, 26); g.fillStyle = '#6a5c44'; for (let i = 0; i < 7; i++) g.fillRect(3, 4 + i * 3, 9 + (i * 7) % 6, 1); g.fillStyle = '#b8a880'; g.fillRect(0, 13, 20, 1); }), halo = canvasTex(24, 24, (g) => { for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const k = Math.max(0, 1 - Math.hypot(x - 11.5, y - 11.5) / 12); g.fillStyle = `rgba(255,226,160,${k * k})`; g.fillRect(x, y, 1, 1); } });
  const notes = PLACES.map(([x, y, z, ry, flat], i) => { const n = i + 1; if (n > (story.notes.length === 6 && finale ? 6 : u - 1)) return null; const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.set(0, ry, 0); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27), basic({ map: paper, side: THREE.DoubleSide })); if (flat) { p.rotation.x = -Math.PI / 2 + 0.24; p.position.y = 0.045; } o.add(p); const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), basic({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.y = 0.06; o.add(glow); const hit = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 6), basic({})); hit.visible = false; o.add(hit); G.add(o); return { n, o, p, glow, hit }; }).filter(Boolean);
  // ---- the telephone
  const tel = new THREE.Group(); tel.position.set(...PHONE); tel.rotation.y = Math.PI; tel.scale.setScalar(1.25); G.add(tel); const box = (to, c, a, b, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), basic({ color: c, fog: true })); m.position.set(x, y, z); to.add(m); return m; };
  box(tel, 0x7a5a34, 0.34, 0.5, 0.03, 0, 0, -0.01); box(tel, 0x1c1e22, 0.24, 0.32, 0.09, 0, -0.05, 0.04); box(tel, 0x8a7c50, 0.1, 0.1, 0.012, 0, -0.07, 0.09); box(tel, 0x16171a, 0.045, 0.045, 0.016, 0, -0.07, 0.095); const lampM = box(tel, 0x5a1410, 0.03, 0.03, 0.03, 0.08, 0.08, 0.09), hand = new THREE.Group(); hand.position.set(0, 0.165, 0.075); tel.add(hand); box(hand, 0x4a4e54, 0.27, 0.035, 0.04, 0, 0.01, 0); for (const s of [-1, 1]) box(hand, 0x4a4e54, 0.06, 0.06, 0.055, s * 0.1, -0.015, 0);
  const telHit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), basic({})); telHit.visible = false; tel.add(telHit); let ring = finale ? 0 : story.call, rt = 2.6, rings = 0, talk = null;
  const answer = () => { if (!ring || talk) return false; talk = { n: ring, i: -1, t: 0.7 }; story.heard(ring); ring = 0; sfx.hook(tel.position, true); hand.position.set(-0.2, -0.02, 0.1); hand.rotation.z = 1.35; return true; };
  // ---- Tomas
  let tom = null; if (finale) patio.quiet = true; const knows = story.notes.length >= 6;
  if (finale) { const h = makeHumanoid({ ...outfitOf({ body: 0, skin: 1, face: 0, hair: 1, dye: 5, beard: 1, glasses: 0, hat: 0, mask: 0, suit: 3, gloves: 0 }), seed: 1957 }); h.root.position.set(...TOMAS); h.root.rotation.y = knows ? 0.5 : Math.PI; G.add(h.root); h.root.visible = knows; const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), basic({})); hit.visible = false; hit.position.y = 1.2; h.root.add(hit); tom = { h, hit, on: false, ph: 0, t: 0 }; }
  const call = () => { if (!tom || !knows || tom.on) return false; tom.on = true; hints.say(tr('Tomas. He follows you. Take the taxi', 'Tomás. Ya te sigue. Vayan al taxi'), { secs: 6 }); sfx.voice(v.copy(tom.h.root.position).setY(1.5), 3, false); return true; };

  const see = (ray, m, far) => { m.updateWorldMatrix(true, false); const c = ray.intersectObject(m, false)[0]; return c && c.distance < far ? c.distance : 0; };
  const pick = (ray) => { if (tom && knows && !tom.on && see(ray, tom.hit, 4)) return call; if ((ring || talk) && see(ray, telHit, 3.4)) return answer; let best = null, at = 9; for (const n of notes) { const d = see(ray, n.hit, 3.4); if (d && d < at) { at = d; best = n; } } return best && (() => { story.read(best.n); reader.show(best.n); return true; }); };
  const S = {
    notes, tel, get tom() { return tom; }, get ringing() { return ring; }, get talking() { return !!talk; }, get following() { return !!(tom && tom.on); }, spot: { phone: telHit, tomas: tom && tom.hit },
    select(ray) { if (reader.open) return reader.close() || true; const f = pick(ray); return f ? f() || true : false; },
    hover(ray) { return !!(ray && pick(ray)); },
    poke(p) { if (cool > 0) return false; if (reader.open) return false; const near = (o, r) => o.getWorldPosition(w).distanceTo(p) < r; if (ring && near(hand, 0.13)) { cool = 0.6; return answer(); } if (tom && knows && !tom.on && near(tom.hit, 0.45)) { cool = 0.6; return call(); } for (const n of notes) if (near(n.p, 0.13)) { cool = 0.9; story.read(n.n); reader.show(n.n); return true; } return false; },
    update(dt, eye, gaze, busy) {
      t += dt; cool -= dt; reader.update(); const say = (a, o) => hints.say(a, o);
      for (const n of notes) { const got = story.notes.includes(n.n); n.glow.visible = !got; n.glow.lookAt(eye); n.glow.material.opacity = 0.42 + 0.26 * Math.sin(t * 2.1 + n.n); n.p.material.color.setScalar(got ? 0.45 : 0.95); if (!got && !busy && !hints.text && Math.hypot(n.o.position.x - eye.x, n.o.position.z - eye.z) < 2 && w.copy(n.o.position).sub(eye).normalize().dot(gaze) > 0.72) say(tap('the paper to read it', 'el papel para leerlo', inVR()), { id: 'note' }); }
      if (ring && !busy) { rt -= dt; if (rt < 0 && rings < 9) { rt = 3.1; rings++; sfx.ring(tel.position); if (rings === 2 && !hints.text) say(tr('The telephone, by the mirror', 'El teléfono, junto al espejo'), { id: 'phone' }); } }
      const loud = ring && rings < 9 && rt > 1.9; hand.position.y = !talk && !ring ? 0.165 : talk ? hand.position.y : 0.165 + (loud ? Math.abs(Math.sin(t * 60)) * 0.012 : 0); lampM.material.color.setHex(ring && Math.sin(t * 6) > 0 ? 0xff4a30 : 0x5a1410);
      if (talk) { talk.t -= dt; if (talk.t <= 0) { const L = tr(CALLS[talk.n][0], CALLS[talk.n][1]); if (++talk.i < L.length) { say(L[talk.i], { secs: 3.3 }); sfx.voice(tel.position, Math.round(L[talk.i].length / 3.4), true); talk.t = 3.5; } else { talk = null; sfx.hook(tel.position, false); hand.position.set(0, 0.165, 0.075); hand.rotation.z = 0; } } }
      if (tom) { const h = tom.h, o = h.root, dx = eye.x - o.position.x, dz = eye.z - o.position.z, d = Math.hypot(dx, dz) || 1; tom.t += dt; if (!knows) return; let a = (Math.atan2(dx, dz) - o.rotation.y) % 6.2832; if (a > Math.PI) a -= 6.2832; if (a < -Math.PI) a += 6.2832; if (tom.on || d < 4) o.rotation.y += a * Math.min(1, dt * 3); if (tom.on && d > 1.35) { const s = Math.min(d - 1.3, dt * (d > 4 ? 2.6 : 1.75)); o.position.x += dx / d * s; o.position.z += dz / d * s; const f = Math.hypot(o.position.x, o.position.z + 11.2); if (f < 1.75) { o.position.x *= 1.75 / f; o.position.z = -11.2 + (o.position.z + 11.2) * 1.75 / f; } tom.ph += s * 5.2; walkCycle(h, tom.ph, 1); } else idlePose(h, tom.t);
        if (!tom.on && d < 3.2 && !tom.told && !busy) { tom.told = true; say(inVR() ? tr('Touch him. You know his name', 'Tócalo. Ya sabes cómo se llama') : how('Click him. You know his name', 'Tap him. You know his name', 'Tócalo. Ya sabes cómo se llama', 'Hazle clic. Ya sabes cómo se llama'), { secs: 5 }); } }
    },
    dispose() { patio.quiet = false; reader.hush(); G.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); for (const a of [].concat(m.material || [])) { for (const k of ['map', 'emissiveMap', 'alphaMap']) if (a[k] && !a[k].userData.shared) a[k].dispose(); a.dispose(); } }); G.removeFromParent(); },
  };
  return S;
}
