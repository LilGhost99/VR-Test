// The courtyard as the first screen: you are already down there. What this file adds to patio.js:
//   the time clock   beside the way to the elevator: which night, and GO UP. Walking into the cabin does the same.
//   the mirror       on the other side: your character.
//   the company      some of those you saved, a night later. Fewer each time, and then they stop turning round.
//   what happens     every little while something small, so that standing there is never nothing (see DOINGS)
//   the hints        one line at the foot of the view, only where it is needed, each of them twice in a lifetime
// The game decides nothing here: main.js (enterHub, updateOutside) moves the player and starts the night.
import * as THREE from 'three';
import { canvasTex, makeRng } from './psx.js';
import { pixelText } from './cabin/panel.js';
import { idlePose, makeHumanoid } from './humanoid.js';
import { reachArm } from './player.js';
import { createStory } from './story.js';
import { HUMANS } from './visitors/index.js';
import { makeCtx } from './visitors/kit.js';
import { loadProgress, NIGHTS } from './progress.js';
import { bestOf } from './score.js';
import { audio } from './audio.js';
import { tr, how, spanish } from './platform.js';

const Z = -4.32; // the wall you come out of (its outer face)
export const HUB = { clock: [-1.98, 1.5, Z - 0.07], mirror: [2.5, 1.22, Z - 0.06], start: [0.2, -9.0] };
const CW = 144, CH = 112, WIDE = 0.9, HIGH = WIDE * CH / CW, INK = '#2c241a', RED = '#a8281a', GREEN = '#35573a';
/** How many of the saved wait round the fountain, by nights unlocked. From STARE on they only look at the elevator. */
const COMPANY = [0, 1, 2, 3, 3, 2, 0], STARE = 5;
const PLACES = [[-1.95, -9.7, 0.5], [1.75, -9.45, -0.4], [2.15, -12.35, -1.2]];
/** Who runs the hotel: behind the desk when you arrive (arrival.js), and here. */
export const MANAGER = { seed: 903, female: false, height: 1.07, width: 0.96, skin: 0xc9b49a, hair: 0x15130f, hairStyle: 'slick', top: 'dress-shirt', shirt: 0xb8b4a4, collar: true, tie: 0x5a1814, print: 'none', jacket: 0x1e1c20, jacketStyle: 'blazer', skirt: false, pantsStyle: 'slacks', pants: 0x1c1a1e, shoeStyle: 'dress', faceOpts: { age: 0.45, beard: 'moustache', brow: 'flat', tired: false, curl: 1 } };
const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Vector3();
const basic = (o) => new THREE.MeshBasicMaterial({ fog: false, ...o });
const slab = (to, c, x, y, z, a, b, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), basic({ color: c })); m.position.set(a, b, d); to.add(m); return m; };

// ------------------------------------------------------------------------------------------------ hints
const SEEN = 'dlii-hints'; let told = (() => { try { return JSON.parse(localStorage.getItem(SEEN) || '{}') || {}; } catch (e) { return {}; } })();
export function createHints({ camera, inVR }) {
  const W = 224, H = 13, tex = canvasTex(W, H, () => {}), plane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86 * H / W), basic({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false })); plane.renderOrder = 1500; plane.position.set(0, -0.36, -1.15); plane.visible = false; camera.add(plane);
  const el = document.createElement('div'); el.id = 'hint'; el.style.cssText = 'position:fixed;left:50%;bottom:max(20px,5vh);transform:translateX(-50%);z-index:4;pointer-events:none;opacity:0;transition:opacity .7s;white-space:nowrap;font:700 clamp(14px,2.9vh,21px)/1.2 "Courier Prime","Courier New",monospace;letter-spacing:.03em;color:#e8dcb4;text-shadow:0 0 3px #000,0 1px 4px #000,0 0 9px #000'; document.body.appendChild(el);
  let t = 0, k = 0, last = '';
  const H2 = {
    el, plane, get text() { return t > 0 ? last : ''; },
    /** id: counts how often it has been given (max times, ever); none: always. */
    say(text, { id = null, max = 2, secs = 4 } = {}) {
      if (id) { if ((told[id] || 0) >= max) return false; told[id] = (told[id] || 0) + 1; try { localStorage.setItem(SEEN, JSON.stringify(told)); } catch (e) { /* storage unavailable */ } }
      last = text; t = secs; if (inVR()) { const g = tex.image.getContext('2d'); g.clearRect(0, 0, W, H); pixelText(g, text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), W / 2, 3, '#e8dcb4', { align: 'center', shadow: '#000' }); tex.needsUpdate = true; } else { el.textContent = text; el.style.opacity = 0.92; } return true;
    },
    forget() { told = {}; }, hush() { t = 0; k = 0; plane.visible = false; el.style.opacity = 0; },
    update(dt) { if (t > 0) { t -= dt; if (t <= 0) el.style.opacity = 0; } k += ((t > 0 && inVR() ? 0.92 : 0) - k) * Math.min(1, dt * 4); plane.visible = k > 0.02; plane.material.opacity = k; },
  };
  return H2;
}

// ------------------------------------------------------------------------------------------------ the place
/** patio: what buildPatio() returned. go(night), dress(): what the clock and the mirror do. hints: createHints(). */
export function createHub({ patio, company = true, due = 0, onPay = () => {}, finale = false, onSign = () => {}, reader, go, dress, hints, lift, inVR }) {
  const root = new THREE.Group(); root.name = 'hub'; patio.group.add(root);
  // ---- the time clock
  const box = new THREE.Group(); box.position.set(...HUB.clock); box.rotation.y = Math.PI; root.add(box);
  slab(box, 0x3a2416, WIDE + 0.12, HIGH + 0.12, 0.09, 0, 0, -0.05); slab(box, 0x6a4a2a, WIDE + 0.16, 0.05, 0.13, 0, HIGH / 2 + 0.07, -0.03); slab(box, 0x6a4a2a, WIDE + 0.16, 0.05, 0.13, 0, -HIGH / 2 - 0.07, -0.03); slab(box, 0x1d1c1a, 0.4, 0.03, 0.2, 0, HIGH / 2 + 0.2, 0.05); slab(box, 0xffe0a0, 0.34, 0.02, 0.06, 0, HIGH / 2 + 0.18, 0.1);
  const tex = canvasTex(CW, CH, () => {}); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; const card = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, HIGH), basic({ map: tex })); card.name = 'time clock'; box.add(card);
  let hot = [], over = null, cool = 0, t = 0; const p = loadProgress(), last = NIGHTS.length; let sel = Math.min(p.night, p.unlocked);
  const nights = NIGHTS.map((a, i) => (i === last - 1 && p.unlocked > last ? p.unlocked : a.n)), name = (n) => NIGHTS[Math.min(n, last) - 1].name[spanish() ? 1 : 0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  function draw() {
    const g = tex.image.getContext('2d'), R = (c, x, y, a, b) => { g.fillStyle = c; g.fillRect(x, y, a, b); }, T = (s, x, y, c, o) => pixelText(g, String(s), x, y, c, o); hot = [];
    R('#c4b88e', 0, 0, CW, CH); for (let i = 0; i < 60; i++) R(i % 2 ? '#bcae82' : '#ccc098', (i * 53) % CW, (i * 37) % CH, 5, 1);
    T('HOTEL UMBRAL', 8, 7, GREEN); T(tr('TIME CARD', 'TARJETA'), CW - 8, 9, GREEN, { font: '3x5', align: 'right' }); R(GREEN, 6, 17, CW - 12, 1);
    nights.forEach((n, i) => { const x = 7 + i * 19, open = n <= p.unlocked, on = n === sel; R('#5c7a64', x, 22, 17, 27); R(on ? '#e2d49a' : over === 'n' + n && open ? '#dccf9c' : '#c8bc92', x + 1, 23, 15, 25); T(n, x + 8.5, 26, open ? INK : '#9a8c68', { align: 'center' }); if (n < p.unlocked) { T('6:00', x + 9, 37, RED, { font: '3x5', align: 'center' }); R('#1a140c', x + 7, 44, 3, 3); } else if (!open) for (let k = 0; k < 5; k++) R('#9a8c68', x + 3 + k * 2, 44 - k * 2, 2, 1); if (on) for (const [a, b, c, d] of [[0, -1, 17, 1], [0, 27, 17, 1], [-1, 0, 1, 27], [17, 0, 1, 27]]) R(RED, x + a, 22 + b, c, d); if (open) hot.push({ id: 'n' + n, x: x - 1, y: 19, w: 19, h: 33 }); });
    T(name(sel), CW / 2, 56, INK, { align: 'center' }); const best = bestOf(sel); T(best ? `${tr('BEST', 'RECORD')} ${best}` : tr('NOT PLAYED YET', 'SIN JUGAR'), CW / 2, 67, best ? RED : '#7a6c4c', { font: '3x5', align: 'center' });
    R('#5a120a', 14, 77, CW - 28, 27); R(over === 'go' ? '#d8482e' : '#b0301c', 14, 77, CW - 28, 24); R('#e06a50', 14, 77, CW - 28, 1); T(tr('GO UP', 'SUBIR'), CW / 2, 82, '#f6ead0', { align: 'center', scale: 2, shadow: '#4a0f08' }); hot.push({ id: 'go', x: 10, y: 74, w: CW - 20, h: 34 }); tex.needsUpdate = true;
  }
  const zone = (x, y) => hot.find((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h) || null, under = (ray) => { card.updateWorldMatrix(true, false); const c = ray.intersectObject(card, false)[0]; return c && c.distance < 5 && c.uv ? zone(c.uv.x * CW, (1 - c.uv.y) * CH) : null; };
  const press = (id) => { if (audio.click) audio.click(); if (id === 'go') { go(sel); return true; } sel = Number(id.slice(1)); draw(); return true; };

  // ---- the mirror: tarnished, and somebody of your size in it a moment before you get there
  const mir = new THREE.Group(); mir.position.set(...HUB.mirror); mir.rotation.y = Math.PI; root.add(mir);
  slab(mir, 0x4a3020, 0.98, 1.98, 0.07, 0, 0, -0.045); for (const s of [-1, 1]) slab(mir, 0x7a5a34, 0.09, 1.98, 0.1, s * 0.445, 0, -0.03); for (const s of [-1, 1]) slab(mir, 0x7a5a34, 0.98, 0.09, 0.1, 0, s * 0.945, -0.03);
  const glassTex = canvasTex(40, 90, (g) => { const r = makeRng(5); for (let y = 0; y < 90; y++) { g.fillStyle = `rgb(${24 + y * 0.16 | 0},${30 + y * 0.17 | 0},${32 + y * 0.12 | 0})`; g.fillRect(0, y, 40, 1); } g.fillStyle = 'rgba(170,186,180,0.13)'; for (let i = 0; i < 40; i++) { g.fillRect(i, Math.max(0, 40 - i), 1, 9); g.fillRect(i, Math.max(0, 62 - i), 1, 3); } for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? '#12140f' : '#4a4a38'; const e = r() < 0.5; g.fillRect(e ? (r() < 0.5 ? r.int(0, 4) : r.int(35, 39)) : r.int(0, 39), e ? r.int(0, 89) : r() < 0.5 ? r.int(0, 5) : r.int(83, 89), 1, 1 + r.int(0, 2)); } }, 1, 1);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.8), basic({ map: glassTex })); glass.name = 'mirror'; mir.add(glass);
  const me = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5), basic({ transparent: true, opacity: 0, depthWrite: false, map: canvasTex(28, 64, (g) => { g.clearRect(0, 0, 28, 64); g.fillStyle = '#07090a'; const b = (...a) => g.fillRect(...a); b(9, 4, 10, 11); b(10, 0, 8, 4); b(12, 14, 4, 4); b(5, 17, 18, 5); b(4, 19, 20, 22); b(3, 21, 4, 24); b(21, 21, 4, 24); b(7, 40, 6, 24); b(15, 40, 6, 24); }) })); me.position.set(0, -0.14, 0.004); mir.add(me);
  const plaque = canvasTex(60, 13, (g) => { g.fillStyle = '#23384e'; g.fillRect(0, 0, 60, 13); g.fillStyle = '#d8cfae'; g.fillRect(1, 1, 58, 1); g.fillRect(1, 11, 58, 1); pixelText(g, tr('UNIFORM', 'UNIFORME'), 30, 3, '#efe6c6', { align: 'center' }); }), pl = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.212), basic({ map: plaque })); pl.position.set(0, 1.12, 0); mir.add(pl);
  const inGlass = (ray) => { glass.updateWorldMatrix(true, false); const c = ray.intersectObject(glass, false)[0]; return !!c && c.distance < 5; };

  // ---- the sign over the passage, seen from the fountain
  const over2 = canvasTex(96, 20, (g) => { g.fillStyle = '#15100c'; g.fillRect(0, 0, 96, 20); g.strokeStyle = '#8a6a2c'; g.strokeRect(1.5, 1.5, 93, 17); pixelText(g, tr('ELEVATOR', 'ELEVADOR'), 48, 3, '#ffb84a', { align: 'center', scale: 2 }); }), sign = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.4), basic({ map: over2 })); sign.position.set(0, 3.32, Z - 0.16); sign.rotation.y = Math.PI; root.add(sign); slab(root, 0x1d1c1a, 2.0, 0.48, 0.08, 0, 3.32, Z - 0.11);

  // ---- the company
  if (due) finale = false; const n = !company || finale ? 0 : COMPANY[Math.min(p.unlocked, COMPANY.length) - 1], stare = p.unlocked >= STARE, folk = [];
  for (let i = 0; i < n; i++) { try { const def = HUMANS[(p.unlocked * 5 + i * 7) % HUMANS.length], inst = def.build(makeCtx(makeRng(900 + p.unlocked * 31 + i))), o = inst.object, [x, z, ry] = PLACES[i]; if (!inst.h) continue; o.position.set(x, 0, z); o.rotation.y = stare ? Math.atan2(-x, -1 - z) : ry; root.add(o); patio.solids.push([x, z, 0.42]); folk.push({ o, h: inst.h, yaw: 0, t: i * 7 }); } catch (e) { console.warn(e); } }

  // ---- the manager of the hotel with your first pay (only then): he holds out a cheque and it stays there until you take it
  let man = null;
  if (due || finale) {
    const h = makeHumanoid(MANAGER), hold = new THREE.Group(), T = finale ? canvasTex(60, 80, (g) => { const R = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; R('#d6caa4', 0, 0, 60, 80); pixelText(g, tr('CONTRACT', 'CONTRATO'), 30, 6, '#7a1c14', { align: 'center' }); R('#7a1c14', 6, 16, 48, 1); for (let i = 0; i < 10; i++) R('#5a4e3a', 7, 21 + i * 4, 24 + (i * 13) % 22, 1); pixelText(g, tr('FOR EVER', 'DE PLANTA'), 30, 62, '#2c241a', { font: '3x5', align: 'center' }); R('#2c241a', 26, 74, 27, 1); pixelText(g, 'X', 19, 69, '#7a1c14'); }) : canvasTex(92, 42, (g) => { const R = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; R('#b9c8a4', 0, 0, 92, 42); for (let i = 0; i < 92; i += 4) R(i % 8 ? '#aebf98' : '#c4d2b0', i, 14, 2, 14); g.strokeStyle = '#3f6a4c'; g.strokeRect(1.5, 1.5, 89, 39); pixelText(g, 'HOTEL UMBRAL', 5, 5, '#2f5140'); pixelText(g, `$${due}`, 46, 15, '#1c1812', { align: 'center', scale: 2 }); R('#3a4a5a', 58, 35, 26, 1); for (let i = 0; i < 9; i++) R('#20345a', 60 + i * 2.4, 33 - (i * 7) % 4, 2, 1); pixelText(g, tr('CHECK', 'CHEQUE'), 5, 33, '#7a2a22', { font: '3x5' }); });
    h.root.position.set(0, 0, -6.95); root.add(h.root); hold.add(new THREE.Mesh(finale ? new THREE.PlaneGeometry(0.33, 0.44) : new THREE.PlaneGeometry(0.44, 0.2), basic({ map: T, side: THREE.DoubleSide }))); const hit = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), basic({})); hit.visible = false; hold.add(hit); hold.name = 'cheque'; root.add(hold);
    const solid = [0, -6.95, 0.5]; patio.solids.push(solid); man = { h, hold, hit, solid, taken: 0, yaw: 0, at: new THREE.Vector3(), t: 0, near: false };
  }
  /** Yours: it goes to your pocket, he says how many are left. */
  function take() { if (!man || man.taken) return false; if (finale) { audio.click(); onSign(); return true; } man.taken = 0.001; man.from = man.hold.position.clone(); onPay(due); if (audio.ready) { const o = audio.at(man.from, 1.4, 2), m = audio.now; audio._noise(o, m, 0.16, { type: 'highpass', f: 2600, a: 0.01, vol: 0.5 }); [0.2, 0.27, 0.36].forEach((d, k) => audio._tone(o, m + d, 0.25, { f: 2400 + k * 520, f2: 2300 + k * 500, a: 0.001, vol: 0.16 })); } const left = Math.max(1, 8 - p.unlocked); if (hints) hints.say(tr(`${left} ${left > 1 ? 'nights' : 'night'} to go. Not one less`, left > 1 ? `Le faltan ${left} noches. Ni una menos` : 'Le falta una noche. Ni una menos'), { secs: 4 }); return true; }
  const onCheque = (ray, far = 3.4) => { if (!man || man.taken) return false; man.hit.updateWorldMatrix(true, false); const c = ray.intersectObject(man.hit, false)[0]; return !!c && c.distance < far; };
  function updateMan(dt, eye, gaze) {
    const m = man, o = m.h.root; m.t += dt; if (!o.visible) return; idlePose(m.h, m.t * 0.8); const dx = eye.x - o.position.x, dz = eye.z - o.position.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz); let a = (want - o.rotation.y) % 6.2832; if (a > Math.PI) a -= 6.2832; if (a < -Math.PI) a += 6.2832; o.rotation.y += a * Math.min(1, dt * 1.8);
    if (m.taken) { m.taken += dt; const u = Math.min(1, m.taken / 0.5); m.hold.visible = u < 1; m.hold.position.lerpVectors(m.from, w.copy(eye).setY(eye.y - 0.45), u * u); m.hold.scale.setScalar(1 - u * 0.6);
      if (m.taken > 4.6 && !m.told) { m.told = true; hints.say(tr('Spend it at the stall, or go up again', 'Gástalo en el puesto, o vuelve a subir'), { secs: 5 }); }
      if (m.taken > 5 && (dx * gaze.x + dz * gaze.z) / d > -0.35) { o.visible = false; m.solid[2] = 0; } return; } // (you look away; he is gone)
    const s = Math.sin(o.rotation.y), c = Math.cos(o.rotation.y); m.at.set(o.position.x + s * 0.5 - c * 0.12, 1.24 + Math.sin(m.t * 1.6) * 0.012, o.position.z + c * 0.5 + s * 0.12); o.updateMatrixWorld(true); reachArm(m.h, 'L', w.copy(m.at).addScaledVector(q.set(s, 0, c), -0.03).setY(m.at.y - 0.09)); m.hold.position.copy(m.at); m.hold.rotation.set(-0.35, o.rotation.y, 0, 'YXZ');
    if (d < 3 && !m.near) { m.near = true; if (finale) hints.say(inVR() ? 'Touch the contract to sign it' : how('Click the contract to sign it', 'Tap the contract to sign it', 'Toca el contrato para firmarlo'), { secs: 5 }); else hints.say(inVR() ? 'Take the check' : how('Click the check to take it', 'Tap the check to take it', 'Toca el cheque para recogerlo'), { secs: 5 }); }
  }

  // ---- small things that happen. Nothing touches you.
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), basic({ color: 0x7a2a22, fog: true })); ball.visible = false; root.add(ball); let roll = null;
  const who = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.9), basic({ map: me.material.map, transparent: true, opacity: 0.94, depthWrite: false })); who.visible = false; root.add(who); let dip = 0, look = 0;
  const sound = (x, y, z, vol, f, life = 4) => { if (audio.ready) f(audio.at(v.set(x, y, z), vol, life), audio.now); };
  const DOINGS = {
    /** The bulbs go down for a breath; afterwards somebody stands under the arches. */
    dip() { dip = 0.75; audio.lightPop && audio.lightPop(); },
    /** A ball comes out from behind the fountain, on its own. */
    ball(at) { const s = at.x < 0 ? 1 : -1; roll = { t: 0, x0: s * 2.7, z0: -12.6, x1: Math.max(-3, Math.min(3, at.x + s * 0.9)), z1: Math.max(-9.3, Math.min(-6.2, at.z - 0.9)), b: 0 }; if (at.z < -10) roll.z1 = -9.2; ball.visible = true; },
    /** A horn in the street: the taxi has not left. */
    horn() { sound(0.1, 0.8, -21, 2.2, (o, m) => { for (const d of [0, 0.34]) for (const f of [392, 466]) audio._tone(o, m + d, 0.22, { type: 'sawtooth', f, a: 0.01, vol: 0.1 }); }); },
    /** The elevator is waiting for somebody: a bell, and its light blinks. */
    lift() { audio.ding && audio.ding(); if (lift) lift(); },
  };
  const ORDER = ['lift', 'dip', 'ball', 'horn', 'dip']; let next = 14, i = 0, still = 0, was = new THREE.Vector3();

  const tale = createStory({ patio, root, hints, reader, inVR, finale });
  const SPOTS = [ // where a hint is worth something: [id, x, z, words]
    ['clock', HUB.clock[0], Z, () => how('Click a night on the card', 'Tap a night on the card', 'Toca una noche en la tarjeta')], ['mirror', HUB.mirror[0], Z, () => how('Click the mirror to change', 'Tap the mirror to change', 'Toca el espejo para cambiarte')],
    ['stall', -3.1, -5.5, () => how('Click a thing to try it on', 'Tap a thing to try it on', 'Toca una prenda para probártela')], ['board', 3.1, -7.7, () => how('Click the arrows to sign', 'Tap the arrows to sign', 'Toca las flechas para firmar')]];
  const S = {
    tale, finale, take, get man() { return man; }, /** The first pay is still in his hand: nobody goes up before that. */ get owed() { return !!man && !man.taken; },
    root, card, glass, folk, ball, who, DOINGS, press, get sel() { return sel; }, get hot() { return hot; },
    select(ray) { if (reader.open) return tale.select(ray); if (onCheque(ray)) return take(); if (tale.select(ray)) return true; const z = under(ray); if (z) return press(z.id); if (inGlass(ray)) { dress(); return true; } return false; },
    hover(ray) { const z = ray && under(ray), id = z ? z.id : null; if (id !== over) { over = id; draw(); } if (man && !man.taken) man.hold.children[0].material.color.setScalar(ray && onCheque(ray) ? 1.35 : 1); const m = !z && ray && inGlass(ray); glass.material.color.setScalar(m ? 1.5 : 1); return !!z || !!m || tale.hover(ray); },
    poke(a) { if (cool > 0) return false; if (man && !man.taken && a.distanceTo(man.hold.position) < 0.16) { cool = 0.5; return take(); } if (tale.poke(a)) { cool = 0.5; return true; } card.worldToLocal(q.copy(a)); if (Math.abs(q.z) < 0.035) { const z = zone((q.x / WIDE + 0.5) * CW, (0.5 - q.y / HIGH) * CH); if (z) { cool = 0.35; return press(z.id); } } glass.worldToLocal(q.copy(a)); if (Math.abs(q.z) < 0.04 && Math.abs(q.x) < 0.4 && Math.abs(q.y) < 0.9) { cool = 1; dress(); return true; } return false; },
    at(id) { if (id === 'mirror') return glass.getWorldPosition(new THREE.Vector3()); const a = hot.find((x) => x.id === id); return a && card.localToWorld(new THREE.Vector3(((a.x + a.w / 2) / CW - 0.5) * WIDE, (0.5 - (a.y + a.h / 2) / CH) * HIGH, 0)); },
    refresh() { draw(); },
    /** eye, gaze: world; busy: a page is open. */
    update(dt, eye, gaze, busy) {
      t += dt; cool -= dt; if (!eye) return;
      { const d = Math.hypot(eye.x - HUB.mirror[0], eye.z - Z), k = d < 3.4 ? Math.min(0.8, (3.4 - d) * 0.7) : 0; me.material.opacity += (k - me.material.opacity) * Math.min(1, dt * 1.4); me.position.x = Math.max(-0.12, Math.min(0.12, (HUB.mirror[0] - eye.x) * 0.12)); }
      for (const f of folk) { f.t += dt; idlePose(f.h, f.t); let y = 0; if (!stare) { f.h.root.worldToLocal(w.copy(eye)); y = Math.hypot(w.x, w.z) < 4.5 ? Math.max(-1.05, Math.min(1.05, Math.atan2(w.x, w.z))) : Math.sin(f.t * 0.23) * 0.4; } f.yaw += (y - f.yaw) * Math.min(1, dt * 1.7); f.h.head.rotation.y = f.yaw; }
      // the lights going down, and what they leave behind
      if (dip > 0) { const a = dip; dip -= dt; const off = dip > 0 && Math.sin(dip * 47) < 0.75; patio.dim(off ? 0.16 : 1); if (a > 0.4 && dip <= 0.4) { who.visible = !who.visible; look = 0; if (who.visible) { const s = eye.x < 0 ? 1 : -1; who.position.set(s * (patio.side + 0.45), 0.95, Math.max(-16, Math.min(-7, eye.z + (gaze.z > 0 ? 3.4 : -3.8)))); } } if (dip <= 0) patio.dim(1); }
      if (who.visible) { who.rotation.y = Math.atan2(eye.x - who.position.x, eye.z - who.position.z); w.copy(who.position).sub(eye); const d = w.length(); if (d < 2.6 || (look += w.dot(gaze) / d > 0.95 ? dt : 0) > 1.6) { if (dip <= 0) dip = 0.75; } }
      if (roll) { const r = roll, T = 4.6; r.t += dt; const u = Math.min(1, r.t / T), k = 1 - (1 - u) ** 2, hop = Math.abs(Math.sin(u * 13)) * 0.35 * (1 - u) ** 2; const a = u < 0.5 ? 1 : 0; ball.position.set(r.x0 + (r.x1 - r.x0) * k, 0.11 + hop, r.z0 + (r.z1 - r.z0) * k); ball.rotation.x += dt * 6 * (1 - u); const b = Math.floor(u * 13 / Math.PI); if (b !== r.b && a + (1 - u)) { r.b = b; sound(ball.position.x, 0.1, ball.position.z, 1.6 * (1 - u) + 0.2, (o, m) => audio._tone(o, m, 0.09, { f: 190, f2: 90, a: 0.002, vol: 0.6 })); } if (r.t > 26) { roll = null; ball.visible = false; } }
      tale.update(dt, eye, gaze, busy || reader.open || !!due); if (man) updateMan(dt, eye, gaze); if (busy) return;
      if (finale && !S.told && eye.z < -8.6 && !hints.text) { S.told = true; hints.say(tr('The taxi is waiting at the gate', 'El taxi te espera en la puerta'), { secs: 5 }); DOINGS.horn(); }
      if (man && !man.taken) return; // (first things first)
      still = eye.distanceTo(was) > 0.6 ? 0 : still + dt; if (!still) was.copy(eye);
      next -= dt; if (next <= 0) { DOINGS[ORDER[i++ % ORDER.length]](eye); next = 17 + Math.random() * 12; }
      if (hints) for (const [id, x, z, words] of SPOTS) { const dx = x - eye.x, dz = z - eye.z, d = Math.hypot(dx, dz); if (d < 2.3 && !hints.text && !S['h' + id] && (dx * gaze.x + dz * gaze.z) / d > 0.78) { S['h' + id] = true; hints.say(inVR() ? words().replace('Click', 'Touch') : words(), { id }); } }
      if (still > 40) { still = 0; DOINGS.lift(); }
    },
    dispose() { patio.dim(1); tale.dispose(); if (man) folk.push({ o: man.h.root }); for (const f of folk) f.o.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); for (const a of [].concat(m.material || [])) { for (const k of ['map', 'emissiveMap', 'alphaMap']) if (a[k] && !a[k].userData.shared) a[k].dispose(); a.dispose(); } }); for (const f of folk) f.o.removeFromParent(); root.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); for (const a of [].concat(m.material || [])) { if (a.map) a.map.dispose(); a.dispose(); } }); root.removeFromParent(); },
  };
  draw(); return S;
}
