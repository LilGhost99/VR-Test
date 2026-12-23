// Things that go wrong with the elevator: small jobs inside the cabin that break up the ride. Which kinds a night has comes
// from features.events (progress.js); plan() spreads them over the run (entry.event = at that stop or on the ride after it).
//
//   door   the doors jam half shut on a monster. Push the panels together with your hands (PC: hold SPACE, or hold the mouse
//          on the doors). Every blow from outside opens them a little; too slow and it gets in.
//   phone  it rings on the ride: somebody tells you about the next stop. Whoever says "1408" tells the truth; the other one,
//          "1480", lies. Pick it up (grip, point + trigger, PC: click) or let it ring out.
//   roof   the cabin stops, something walks on the roof and slides the hatch open. Pull the chain (PC: click it) until the
//          hatch is shut, or shoot what looks in.
//   fuse   a fuse blows between floors: dark, and nothing moves until it is swapped (fuse box on the back wall: pull the
//          burnt one, put a spare in). Take too long and it finds you.
//
// Rides are stretched / stopped through events.rate (main.js scales the ride's clock with it).
// A kind is an object in KINDS: { when: 'stop' | 'ride', ok(entry, i), begin(entry), update(dt) -> true when over, end() }.
// The debug page (tools) plays without events unless it asks: game.eventsOn = true (see tools/events.py).
import { how, tr, spanish } from './platform.js';
import { createChain, LEN } from './chain.js';
import * as THREE from 'three';
import { mat, canvasTex, makeRng, PAL, css } from './psx.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { audio } from './audio.js';
import { sfx } from './sfx_events.js';

import { create as evTwo } from './ev/two.js';
import { create as evCopy } from './ev/copy.js';
import { create as evBehind } from './ev/behind.js';
import { create as evMirror } from './ev/mirror.js';
import { create as evCable } from './ev/cable.js';
import { create as evGhosts } from './ev/ghosts.js';
import { create as evDespair } from './ev/despair.js';

export const TEXT_NIGHTS = 3; // from the next night on nobody tells you what to do
export const KIND_NAMES = ['door', 'phone', 'roof', 'fuse', 'two', 'copy', 'behind', 'mirror', 'cable', 'bounce', 'panic', 'still', 'loop', 'peek', 'line', 'self', 'cuatas'];
export const JAM = { at: 0.34, push: 0.11, hold: 0.018, back: 0.025, pc: 0.1, max: 0.18, blow: 0.03, reach: 10, limit: 16 };

export function createEvents({ game, elev, hands, haptics, renderer, camera, scene }) {
  let cur = null, curK = null, curE = null; // what is going on right now
  const v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const vr = () => renderer.xr.isPresenting || events.fakeVR; // (fakeVR: tests)
  const panelTravel = elev.doorR.userData.openX - elev.doorR.userData.closedX;

  // ---- a small plate that says what to do ----
  const PW = 172, PH = 24, ptex = canvasTex(PW, PH, () => {});
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.29, 0.18), new THREE.MeshBasicMaterial({ map: ptex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  plate.renderOrder = 1400; plate.visible = false; plate.userData.keep = true; scene.add(plate);
  // Orders are for the first three nights: after that a line of text only gives you room to breathe. What stays: anything SOMEBODY says (voice), and
  // five things nobody could guess, the very first time in your life that they happen (`FIRST`; kept in dlii-told). The game over page still says what to do.
  const FIRST = ['fuse', 'roof', 'cable', 'behind', 'still']; let lesson = false;
  const mute = () => game.night > TEXT_NIGHTS && !lesson;
  const firstTime = (k) => { if (!FIRST.includes(k)) return false; let a = []; try { a = JSON.parse(localStorage.getItem('dlii-told')) || []; } catch (e) { /* private mode */ } if (!Array.isArray(a)) a = []; if (a.includes(k)) return false; try { localStorage.setItem('dlii-told', JSON.stringify([...a, k])); } catch (e) { /* private mode */ } return true; };
  function say(text, at, rotY = 0, k = 1, voice = false) {
    if (!voice && mute()) return;
    plate.scale.setScalar(k);
    const g = ptex.image.getContext('2d'); g.clearRect(0, 0, PW, PH);
    const w = Math.min(PW, pixelTextWidth(text) + 14), x0 = Math.round((PW - w) / 2);
    g.fillStyle = 'rgba(11,12,8,0.86)'; g.fillRect(x0, 2, w, PH - 4); g.fillStyle = '#6a3c12'; g.fillRect(x0, 2, w, 1); g.fillRect(x0, PH - 3, w, 1);
    pixelText(g, text, PW / 2, 9, '#e8a23a', { align: 'center' }); ptex.needsUpdate = true;
    plate.position.copy(at); plate.rotation.set(0, rotY, 0); plate.visible = true;
  }
  const hush = () => { plate.visible = false; };

  // ================================================================ the doors jam
  // pale fingers hooked round the edge of the left panel: it is trying to get them open
  const fingers = (() => {
    const tex = canvasTex(8, 8, (g) => { g.fillStyle = '#9a9478'; g.fillRect(0, 0, 8, 8); g.fillStyle = '#b8b296'; g.fillRect(0, 0, 8, 2); g.fillStyle = '#6e5a46'; g.fillRect(0, 5, 8, 1); g.fillStyle = '#3a1512'; g.fillRect(6, 0, 2, 8); });
    const g = new THREE.Group(), m = mat({ map: tex });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 4; i++) { // round the edge and onto the inside of the panel
      const a = new THREE.Mesh(geo, m), b = new THREE.Mesh(geo, m), y = -i * 0.034, L = [0.05, 0.062, 0.058, 0.044][i];
      a.scale.set(0.02, 0.022, 0.075); a.position.set(0.012, y, 0); b.scale.set(L, 0.021, 0.018); b.position.set(-L / 2 + 0.02, y - 0.002, 0.034); b.rotation.z = 0.08 * (i - 1.5);
      g.add(a, b);
    }
    g.visible = false; return g;
  })();
  const door = {
    when: 'stop', jam: null,
    ok: (e, i) => i >= 2 && e.kind === 'monster',
    ready: () => game.state === 'closing' && game.doorT <= 0.42 && game.visitor && game.visitor.phase === 'rejected' && game.visitor.def.kind === 'monster',
    begin() {
      door.jam = JAM.at; door.t = 0; door.near = 0; door.hits = 0; door.squeal = 0; door.last = {}; door.warned = 0;
      elev.doorL.add(fingers); fingers.position.set((0.55 + 0.02) / 2, 1.32, 0); fingers.visible = false;
      sfx.jam(v.set(0, 1.4, -1)); haptics.play('jam'); game.doorShake = 0.3;
      say(vr() ? 'PUSH THE DOORS SHUT' : how('HOLD SPACE TO PUSH', 'HOLD CLOSE TO PUSH', 'NO SUELTES CERRAR'), v.set(0, 0.8, -0.93));
    },
    /** A bullet through the gap: it lets go for a moment, and the gap is easier to close. */
    shot(k) { if (door.jam == null) return; door.jam = Math.max(0.02, door.jam - 0.13 * k); door.near = Math.max(0, door.near - 3 * k); door.t -= 3 * k; fingers.visible = false; game.doorShake = 0.3; },
    /** How hard the player pushes this frame, in door widths per second. */
    force(dt) {
      let f = 0; door.hand = null;
      if (vr()) for (const side of ['left', 'right']) {
        const p = (hands.rawPalm ? hands.rawPalm(side, v) : hands.palm(side, v)); if (!p) { door.last[side] = null; continue; } // (the real hand: the visible one stops at the steel)
        const L = elev.doorL, R = elev.doorR, half = 0.285;
        // the palm on a panel (or hooked round its edge): the panel follows it, never the other way
        const s = Math.abs(p.x - L.position.x) < half + 0.06 ? -1 : Math.abs(p.x - R.position.x) < half + 0.06 ? 1 : 0;
        const on = s && p.z < -0.86 && p.z > -1.3 && p.y > 0.3 && p.y < 2.1;
        if (!on) { door.last[side] = null; continue; }
        const was = door.last[side], inward = was != null ? (was - p.x) * s : 0; door.last[side] = p.x;
        f += JAM.hold + Math.max(0, Math.min(0.03, inward)) / panelTravel * JAM.push / dt; door.hand = door.hand ? 'both' : side;
      } else if (events.hold) f = JAM.pc;
      return Math.min(JAM.max, f);
    },
    update(dt) {
      const vis = game.visitor; door.t += dt;
      if (game.state !== 'closing' || !vis) return true;
      const f = door.force(dt); let j = door.jam - (f + (game.helpPush ? game.helpPush() : 0)) * dt + (f > 0.02 ? 0 : JAM.back * dt);
      const h = vis.slam ? vis.slam.hits : 0; if (h > door.hits) { door.hits = h; j += JAM.blow; }
      door.jam = Math.max(0, Math.min(0.42, j));
      door.squeal -= dt; if (f > 0.04 && door.squeal <= 0) { door.squeal = 0.2 + Math.random() * 0.15; sfx.strain(v.set(0, 1.4, -1)); haptics.play('strain', door.hand || 'both'); }
      if (vis.contact || vis.touching) door.near += dt;
      fingers.visible = door.near > 0.8 && door.jam > 0.05; if (fingers.visible) fingers.position.y = 1.32 + Math.sin(door.t * 7) * 0.008;
      const left = Math.min(JAM.reach - door.near, JAM.limit - door.t) + (game.night < 3 ? 4 : 0);
      if (left < 4 && door.warned === 0) { door.warned = 1; game.flicker(0.35, 0.8); audio.heartbeat(0.7); }
      if (left < 2 && door.warned === 1) { door.warned = 2; game.flicker(0.35, 0.8); }
      if (left <= 0) { hush(); door.jam = null; fingers.visible = false; game.doorTarget = 1; game.jumpscare(); return true; }
      if (door.jam <= 0.012) {
        const bit = fingers.visible || door.near > 0.8; fingers.visible = false; sfx.shut(v.set(0, 1.3, -1)); haptics.play('shutHard'); game.doorShake = 0.35;
        if (bit) { sfx.crunch(v.set(0, 1.3, -1.05)); elev.glass.spatter('blood', -0.12, 1.32, 0.09, 22); elev.glass.run('blood', -0.12, 1.3, 0.07, 3); }
        game.stateT = 1.4; // one more look at it through the glass, then down
        return true;
      }
      return false;
    },
    end() { door.jam = null; fingers.visible = false; fingers.removeFromParent(); },
  };

  // ================================================================ props (in the cabin from the night that uses them)
  const propM = mat({ vertexColors: true });
  /** [hex, w, h, d, x, y, z, rx, rz] boxes -> one vertex-coloured mesh. */
  const build = (parts, m = propM) => new THREE.Mesh(mergeGeometries(parts.map(([hex, w, h, d, x, y, z, rx = 0, rz = 0]) => {
    const b = new THREE.BoxGeometry(w, h, d), c = new THREE.Color(hex), n = b.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const k = 0.92 + 0.16 * (b.attributes.position.getY(i) > 0 ? 1 : 0); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    b.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (rx) b.rotateX(rx); if (rz) b.rotateZ(rz); return b.translate(x, y, z);
  })), m);
  const root = new THREE.Group(); root.userData.keep = true; elev.group.add(root);
  const world = (o, x = 0, y = 0, z = 0, out = new THREE.Vector3()) => o.localToWorld(out.set(x, y, z));
  /** In front of the eyes, a bit low: where a line of text is read whatever way the player looks. */
  function ahead(text, voice = false) {
    if (!voice && mute()) return;
    camera.getWorldPosition(v); camera.getWorldDirection(v2); v2.y = 0; if (v2.lengthSq() < 1e-4) v2.set(0, 0, -1); v2.normalize();
    say(text, new THREE.Vector3(v.x + v2.x * 0.95, v.y - 0.34, v.z + v2.z * 0.95), Math.atan2(-v2.x, -v2.z), 1, voice);
  }

  // ---- phone: right wall, by the doors ----
  const phoneAt = new THREE.Group(); phoneAt.position.set(1.0, 1.36, -0.6); phoneAt.rotation.y = -Math.PI / 2; phoneAt.scale.setScalar(1.2); root.add(phoneAt); // local +Z = into the cabin
  const phoneBody = build([['#5a5f52', 0.15, 0.24, 0.05, 0, 0, 0.026], ['#6d7364', 0.13, 0.22, 0.012, 0, 0, 0.056], ['#14150f', 0.075, 0.075, 0.008, 0.018, -0.045, 0.065], ['#c4bc9c', 0.03, 0.03, 0.006, 0.018, -0.045, 0.071],
    ['#767c74', 0.02, 0.025, 0.05, -0.045, 0.085, 0.075], ['#767c74', 0.02, 0.025, 0.05, 0.045, 0.085, 0.075], ['#7a2a20', 0.05, 0.014, 0.004, 0.018, 0.022, 0.064], ['#1a1b16', 0.012, 0.16, 0.012, -0.066, -0.17, 0.03], ['#1a1b16', 0.05, 0.012, 0.012, -0.046, -0.25, 0.03]]);
  const handset = build([['#1c1e18', 0.19, 0.028, 0.03, 0, 0.012, 0], ['#26281f', 0.05, 0.045, 0.045, -0.078, -0.012, 0], ['#26281f', 0.05, 0.045, 0.045, 0.078, -0.012, 0], ['#5a5f52', 0.034, 0.006, 0.034, -0.078, -0.036, 0], ['#5a5f52', 0.034, 0.006, 0.034, 0.078, -0.036, 0]]);
  phoneAt.add(phoneBody, handset);
  const HOOK = new THREE.Vector3(0, 0.12, 0.085);
  const cradle = () => { if (handset.parent !== phoneAt) phoneAt.add(handset); handset.position.copy(HOOK); handset.rotation.set(0, 0, 0); };
  cradle();

  // ---- hatch in the ceiling, behind the player ----
  const hatchAt = new THREE.Group(); hatchAt.position.set(0, 2.4, 0.6); root.add(hatchAt);
  const hatchFrame = build([['#3a3e36', 0.62, 0.03, 0.05, 0, -0.012, -0.235], ['#3a3e36', 0.62, 0.03, 0.05, 0, -0.012, 0.235], ['#3a3e36', 0.05, 0.03, 0.42, -0.285, -0.012, 0], ['#3a3e36', 0.05, 0.03, 0.42, 0.285, -0.012, 0], ['#010101', 0.53, 0.004, 0.43, 0, -0.004, 0]]);
  const hatchLid = build([['#565b4f', 0.535, 0.014, 0.425, 0, -0.016, 0], ['#6d7364', 0.42, 0.006, 0.03, 0, -0.025, -0.1], ['#6d7364', 0.42, 0.006, 0.03, 0, -0.025, 0.1], ['#8a5a1e', 0.2, 0.005, 0.05, 0, -0.026, 0]]);
  const chain = build([...Array.from({ length: 18 }, (_, i) => [i % 2 ? '#8b9184' : '#6d7364', i % 2 ? 0.014 : 0.006, 0.034, i % 2 ? 0.006 : 0.014, 0, -0.03 - i * 0.036, 0]), ['#7a2a20', 0.12, 0.03, 0.03, 0, -0.695, 0], ['#93392c', 0.12, 0.008, 0.034, 0, -0.68, 0]]);
  chain.name = 'hatch-chain'; hatchAt.add(hatchFrame, hatchLid, chain);
  const links = createChain(chain, new THREE.Vector3(0.3, 0, 0), (k) => sfx.chain(world(hatchAt), k)); // hangs by itself; drawn up over your head until it is needed
  const PULL = new THREE.Vector3(), hold = new THREE.Vector3(), ballP = [0, 1, 2].map(() => ({ p: new THREE.Vector3(), r: 0.06, hand: true })), ballList = [];
  let lastShake = 0, wasMoving = false;
  /** Every frame, event or not. */
  function hangChain(dt) {
    if (!hatchAt.visible) return;
    const open = roof.stage === 'open', moving = game.state === 'descending' && events.rate > 0.5, shake = game.doorShake || 0; let held = null;
    if (shake > lastShake + 0.05) links.knock(0.25 + shake); lastShake = shake;
    if (moving !== wasMoving) { wasMoving = moving; links.knock(0.22); }
    ballList.length = 0;
    camera.getWorldPosition(v); const b0 = ballP[2]; b0.p.copy(v); hatchAt.worldToLocal(b0.p); b0.p.y -= 0.02; b0.r = 0.24; b0.hand = false; ballList.push(b0);
    if (vr()) ['left', 'right'].forEach((s, i) => { const p = hands.palm(s, v); if (!p) return; const l = hatchAt.worldToLocal(ballP[i].p.copy(p)); if (open && roof.held === s) held = hold.copy(l); else ballList.push(ballP[i]); });
    if (held) { const d = held.length() ? v.copy(held).sub(v2.set(0.3, 0, 0)).length() : 0, max = LEN + (roof.pull || 0); if (d > max) held.sub(v2).setLength(max).add(v2); }
    links.update(dt, { down: open, pull: open ? roof.pull || 0 : 0, held, moving }, ballList);
  }
  // what looks in: a head hanging upside down and an arm that is too long
  const lurker = (() => {
    const g = new THREE.Group(), face = canvasTex(32, 32, (x) => {
      const p = (c, ...r) => { x.fillStyle = c; x.fillRect(...r); };
      p('#a39c80', 0, 0, 32, 32); p('#b7b093', 5, 2, 22, 10); p('#7d755d', 0, 0, 3, 32); p('#7d755d', 29, 0, 3, 32); p('#7d755d', 6, 20, 3, 6); p('#7d755d', 23, 20, 3, 6);
      p('#070605', 5, 9, 8, 7); p('#070605', 19, 9, 8, 7); p('#3a1a14', 6, 16, 2, 8); p('#3a1a14', 24, 16, 1, 6); p('#f2ecd0', 9, 12, 2, 2); p('#f2ecd0', 21, 12, 2, 2);
      p('#5d543f', 15, 13, 2, 6); p('#0a0504', 7, 21, 18, 9); p('#6d1a14', 7, 20, 18, 1); for (let i = 0; i < 9; i++) { p('#d8d0ac', 7 + i * 2, 21, 1, 2 + (i % 2)); p('#c4bc98', 8 + i * 2, 27 + (i % 2), 1, 3 - (i % 2)); }
    });
    const fm = mat({ map: face, emissive: 0x6a6450, emissiveMap: face }), skin = mat({ color: 0x9a9378 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.2), [skin, skin, skin, skin, fm, skin]); // +Z = the face
    const taper = head.geometry.attributes.position; for (let i = 0; i < taper.count; i++) if (taper.getY(i) < 0) taper.setX(i, taper.getX(i) * 0.7);
    const hang = new THREE.Group(); hang.rotation.order = 'YXZ'; hang.rotation.z = Math.PI; hang.add(head);
    const hair = build(Array.from({ length: 11 }, (_, i) => ['#15120d', 0.018, 0.2 + (i * 37 % 11) * 0.012, 0.016, -0.1 + i * 0.02, 0.2, i % 3 === 0 ? 0.09 : -0.09])); hang.add(hair);
    const arm = build([['#9a9378', 0.05, 0.42, 0.05, 0, -0.21, 0], ['#a39c80', 0.044, 0.4, 0.044, 0, -0.6, 0.01], ['#8a836a', 0.075, 0.09, 0.03, 0, -0.83, 0.01], ...[-1.5, -0.5, 0.5, 1.5].map((q) => ['#a39c80', 0.014, 0.17, 0.014, q * 0.021, -0.95, 0.012, 0.12, q * 0.05]), ...[-1.5, -0.5, 0.5, 1.5].map((q) => ['#1a1510', 0.012, 0.03, 0.012, q * 0.027, -1.045, 0.025])]);
    arm.position.set(-0.17, 0, -0.04); g.add(hang, arm); g.visible = false; g.userData = { hang, arm }; return g;
  })();
  hatchAt.add(lurker);

  // ---- fuse box: back wall ----
  const fuseAt = new THREE.Group(); fuseAt.position.set(0, 1.42, 1.0); fuseAt.rotation.y = Math.PI; root.add(fuseAt); // local +Z = into the cabin
  const glowM = mat({ vertexColors: true, emissive: 0x000000 });
  const fuseBox = build([['#3f4539', 0.34, 0.26, 0.03, 0, 0, 0.016], ['#565b4f', 0.36, 0.02, 0.07, 0, 0.13, 0.035], ['#565b4f', 0.36, 0.02, 0.07, 0, -0.13, 0.035], ['#565b4f', 0.02, 0.26, 0.07, -0.17, 0, 0.035], ['#565b4f', 0.02, 0.26, 0.07, 0.17, 0, 0.035],
    ['#1a1b16', 0.29, 0.075, 0.012, 0, 0.055, 0.034], ...[-0.09, 0, 0.09].flatMap((x) => [['#9a7a3a', 0.05, 0.012, 0.03, x, 0.087, 0.045], ['#9a7a3a', 0.05, 0.012, 0.03, x, 0.023, 0.045]]), ['#8a5a1e', 0.2, 0.05, 0.004, 0, -0.03, 0.034], ['#26281f', 0.2, 0.02, 0.03, 0, -0.105, 0.045]], glowM);
  const lampM = new THREE.MeshBasicMaterial({ color: 0x2a0a06 }), lamp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.016), lampM); lamp.position.set(0.14, 0.1, 0.05);
  fuseAt.add(fuseBox, lamp);
  const mkFuse = (burnt) => build([[burnt ? '#1c1712' : '#b9ad86', 0.03, 0.045, 0.03, 0, 0, 0], ['#a08040', 0.034, 0.012, 0.034, 0, 0.026, 0], ['#a08040', 0.034, 0.012, 0.034, 0, -0.026, 0], [burnt ? '#0c0a08' : '#7a2a20', 0.031, 0.008, 0.031, 0, 0, 0]], glowM);
  const FX = [-0.09, 0, 0.09], slotAt = (i) => new THREE.Vector3(FX[i], 0.055, 0.056), clipAt = (i) => new THREE.Vector3(-0.045 + i * 0.09, -0.07, 0.052);
  const good = [0, 1, 2].map(() => mkFuse(false)), burnt = mkFuse(true), spare = [0, 1].map(() => mkFuse(false));
  for (const m of [...good, burnt, ...spare]) fuseAt.add(m);

  // ---------------------------------------------------------------- the ride stops
  const lerpRate = (dt, to, k = 2.2) => { events.rate += (to - events.rate) * Math.min(1, dt * k); if (Math.abs(to - events.rate) < 0.004) events.rate = to; };
  function attack(name, hint, pos, body = 'crawler') { hush(); game.attackFrom({ name, hint }, body, pos); }
  const riding = (from) => game.state === 'descending' && game.stateT > from && !game.gearHold && !game.outage;

  // ================================================================ the phone
  const LINES = () => spanish() ? {
    human: [['EL QUE SIGUE TIENE MIEDO', 'DEJALO ENTRAR'], ['HAY ALGUIEN ESPERANDO', 'TE NECESITA'], ['ESTE TODAVIA RESPIRA', 'ABRELE']],
    monster: [['EL QUE SIGUE NO ESTA VIVO', 'CIERRA LA PUERTA'], ['TRAE PUESTO A ALGUIEN', 'NO ESPERES'], ['NO DEJES ENTRAR A ESE', 'APURATE']],
    empty: [['AHI NO HAY NADIE', 'SIGUE BAJANDO'], ['ESE PISO ESTA VACIO', 'CIERRA DE TODOS MODOS']],
    impostor: [['A ESTE NO LO DISTINGO', 'VIGILALO DE CERCA']],
  } : {
    human: [['THE NEXT ONE IS SCARED', 'LET THEM IN'], ['SOMEBODY IS WAITING', 'THEY NEED YOU'], ['THIS ONE STILL BREATHES', 'OPEN FOR THEM']],
    monster: [['THE NEXT ONE IS NOT ALIVE', 'SHUT THE DOORS'], ['IT IS WEARING SOMEBODY', 'DO NOT WAIT'], ['DO NOT LET THAT ONE IN', 'BE QUICK']],
    empty: [['NOBODY IS THERE', 'KEEP GOING'], ['THAT FLOOR IS EMPTY', 'SHUT IT ANYWAY']],
    impostor: [["I CAN'T MAKE THIS ONE OUT", 'WATCH IT CLOSELY']],
  };
  const phone = {
    when: 'ride', ok: (e, i) => i >= 2 && e.to > 1, ready: () => riding(0.7),
    /** What is said about the next stop. lie: one in three. */
    call(rng) {
      const n = game.schedule.find((e) => e.floor === game.toFloor) || {}, truth = n.impostor || n.event === 'copy' ? 'impostor' : n.def ? n.kind : 'empty';
      const lie = truth !== 'impostor' && rng() < 0.34, about = !lie ? truth : truth === 'monster' ? 'human' : 'monster';
      const l = LINES()[about]; return { truth, lie, lines: [tr(lie ? '1480 HERE' : '1408 HERE', lie ? 'HABLA EL 1480' : 'HABLA EL 1408'), ...l[Math.floor(rng() * l.length)]] };
    },
    begin(e) { phone.t = 0; phone.stage = 'ring'; phone.ringT = 0; phone.msg = phone.call(makeRng((e.seed ^ 0x77e1) >>> 0)); phone.side = null; phone.line = -1; },
    targets: () => (phone.stage === 'ring' ? [{ id: 'handset', p: world(phoneAt, 0, 0.06, 0.09), r: 0.17 }] : phone.stage === 'talk' ? [{ id: 'hangup', p: world(phoneAt, 0, 0.06, 0.09), r: 0.17 }] : []),
    act(id, side) {
      if (id === 'handset') { phone.stage = 'talk'; phone.t = 0; phone.side = side || null; sfx.hook(world(phoneAt), true); sfx.line(world(phoneAt), 6.5); haptics.play('pick', side || 'both'); if (vr() && side) scene.add(handset); else { camera.add(handset); handset.position.set(-0.27, -0.13, -0.32); handset.rotation.set(0.2, 0.4, 1.1); } hush(); }
      else phone.stage = 'over';
    },
    update(dt) {
      if (game.state !== 'descending') return true;
      phone.t += dt; lerpRate(dt, phone.stage === 'over' ? 1 : 0.08);
      if (phone.stage === 'ring') {
        phone.ringT -= dt; if (phone.ringT <= 0) { phone.ringT = 1.9; sfx.ring(world(phoneAt)); if (phone.t < 0.1) ahead(tr('PHONE, RIGHT OF THE DOORS', 'EL TELEFONO, A LA DERECHA')); }
        const k = phone.ringT > 0.95 ? Math.sin(phone.t * 90) * 0.0025 : 0; handset.position.set(HOOK.x + k, HOOK.y + Math.abs(k), HOOK.z);
        if (phone.t > 2.6) hush();
        if (phone.t > 9) { phone.stage = 'over'; phone.missed = true; }
      } else if (phone.stage === 'talk') {
        if (vr() && phone.side) { const p = hands.palm(phone.side, v); if (p) { handset.position.copy(p); camera.getWorldQuaternion(handset.quaternion); handset.rotateZ(1.2); } }
        const i = Math.floor((phone.t - 0.5) / 1.75);
        if (i !== phone.line && i >= 0) { phone.line = i; if (i < phone.msg.lines.length) { const s = phone.msg.lines[i]; ahead(s, true); sfx.voice(world(phoneAt), Math.round(s.length / 3.2), phone.msg.lie); } else phone.stage = 'over'; }
      }
      if (phone.stage === 'over') { if (handset.parent !== phoneAt) { cradle(); sfx.hook(world(phoneAt), false); } hush(); return events.rate > 0.97; }
      return false;
    },
    end() { cradle(); phone.stage = null; },
  };

  // ================================================================ something on the roof
  const roof = {
    when: 'ride', ok: (e, i) => i >= 2, ready: () => riding(1.1),
    begin() { roof.t = 0; roof.stage = 'steps'; roof.open = 0; roof.n = 0; roof.openT = 0; roof.held = null; roof.pull = 0; sfx.stop(); audio.setMoving(false); game.flicker(0.6, 0.9); haptics.play('jam'); },
    targets: () => (roof.stage === 'open' ? [{ id: 'chain', p: hatchAt.localToWorld(links.handle(PULL).clone()), r: 0.22, tall: 0.35 }] : []),
    /** PC click / trigger: one pull. In VR the grip holds the handle and the arm does the pulling. */
    act(id, side, held) { if (held) { roof.held = side; roof.from = null; sfx.chain(world(hatchAt)); haptics.play('latch', side); } else { roof.yank(0.36); roof.pull = 0.16; } },
    release(side) { if (roof.held === side) roof.held = null; },
    yank(k) { roof.open -= k; sfx.chain(world(hatchAt)); sfx.slide(world(hatchAt)); haptics.play('strain', roof.held || 'both'); },
    shut(shot) {
      roof.stage = 'done'; roof.t = 0; roof.open = 0; hush(); sfx.hatch(world(hatchAt), 1.2); game.doorShake = 0.3; haptics.play('shutHard'); game.fearPulse = 0.5;
      if (shot) audio.shriek(world(hatchAt)); else { sfx.crunch(world(hatchAt)); sfx.rattle(world(hatchAt)); }
      for (let i = 1; i < 4; i++) audio.later(() => sfx.roofStep(new THREE.Vector3(i * 0.5, 2.7, 0.6 + i * 0.3), 0.8 - i * 0.15), 500 + i * 230);
    },
    head: (out) => world(lurker.userData.hang, 0, 0, 0, out),
    /** A bullet. true: it hit what is looking in. */
    shoot(ray) { if (roof.stage !== 'open' || roof.open < 0.35) return false; if (ray.distanceToPoint(world(lurker.userData.hang, 0, 0, 0, v)) > 0.24) return false; roof.shut(true); return true; },
    update(dt) {
      if (game.state !== 'descending') return true;
      roof.t += dt; lerpRate(dt, roof.stage === 'done' && roof.t > 0.9 ? 1 : 0, 3);
      if (roof.stage === 'steps') {
        const at = [0.7, 1.35, 1.95, 2.5, 3.0]; // from over the doors to right above you
        if (roof.n < at.length && roof.t > at[roof.n]) { sfx.roofStep(new THREE.Vector3(0.5 - roof.n * 0.12, 2.6, -0.8 + roof.n * 0.33)); game.doorShake = Math.max(game.doorShake || 0, 0.12); haptics.play('touch', 'both'); if (roof.n === 2) game.flicker(0.3, 0.6); roof.n++; }
        if (roof.t > 3.8) { roof.stage = 'open'; roof.t = 0; sfx.hatch(world(hatchAt)); ahead(vr() ? 'ABOVE YOU! PULL THE CHAIN' : how('ABOVE YOU! CLICK THE CHAIN', 'ABOVE YOU! TAP THE CHAIN', 'ARRIBA! TOCA LA CADENA')); }
      } else if (roof.stage === 'open') {
        const was = roof.open; roof.openT += dt;
        if (roof.held) {
          const p = hands.palm(roof.held, v); const y = p ? p.y : null;
          if (y != null) { if (roof.from == null || y > roof.from) roof.from = y; const d = roof.from - y; roof.pull = Math.min(0.2, d); if (d > 0.17) { roof.yank(0.36); roof.from = y - 0.02; roof.held = null; } }
        } else roof.pull = Math.max(0, roof.pull - dt * 0.5);
        roof.open = Math.min(1, roof.open + dt * (roof.openT < 2 ? 0.45 : 0.13)); // it pushes back
        if (was < 0.3 && roof.open >= 0.3) { sfx.slide(world(hatchAt)); sfx.rattle(world(hatchAt)); }
        if (Math.random() < dt * 0.35) sfx.rattle(world(hatchAt));
        if (roof.t > 3.4) hush();
        if (roof.open <= 0) { roof.shut(false); }
        else if (roof.openT > 13) { roof.stage = 'done'; attack('The one on the roof', 'You heard it up there. The hatch was open far too long.', new THREE.Vector3(0, 0.4, 0.75)); return true; }
      } else if (events.rate > 0.97) return true;
      roof.pose();
      return false;
    },
    pose() {
      const o = roof.open; hatchLid.position.x = -o * 0.5; hatchLid.visible = o < 0.98;
      lurker.visible = roof.stage === 'open' && o > 0.25; if (!lurker.visible) return;
      const k = Math.min(1, roof.openT / 8) * Math.min(1, (o - 0.25) / 0.4), { hang, arm } = lurker.userData;
      hang.position.set(0.05 + Math.sin(roof.t * 0.9) * 0.02, 0.16 - 0.66 * k, 0); hang.rotation.z = Math.PI + Math.sin(roof.t * 1.3) * 0.12 + (Math.sin(roof.t * 5.3) > 0.93 ? 0.35 : 0);
      camera.getWorldPosition(v); hatchAt.worldToLocal(v); hang.rotation.y = Math.atan2(v.x - hang.position.x, v.z - hang.position.z); // the whole of it turns to you
      arm.position.y = 0.72 - 0.55 * k; arm.rotation.x = Math.sin(roof.t * 1.7) * 0.1 - 0.15; arm.rotation.z = Math.sin(roof.t * 1.1) * 0.12;
    },
    end() { roof.open = 0; roof.pull = 0; roof.stage = null; roof.held = null; roof.pose(); },
  };

  // ================================================================ the fuse
  const dieAt = [[0, 0.3], [0.08, 1], [0.2, 0.1], [0.3, 0.6], [0.42, 0]];
  const fuse = {
    when: 'ride', ok: (e, i) => i >= 2, ready: () => riding(1.3), slot: 1,
    begin(e) {
      fuse.t = 0; fuse.stage = 'burnt'; fuse.slot = e.floor % 3; fuse.side = null; fuse.knock = 0; fuse.fall = 0; fuse.on = null; sfx.stop(); sfx.blow(world(fuseAt)); audio.setMoving(false); haptics.play('jam'); game.fearPulse = 0.45; fuse.pose();
    },
    targets() {
      if (fuse.stage === 'burnt') return [{ id: 'pull', p: world(fuseAt, ...slotAt(fuse.slot).toArray()), r: 0.13 }];
      if (fuse.stage === 'empty') return spare.map((_, i) => ({ id: 'spare' + i, p: world(fuseAt, ...clipAt(i).toArray()), r: 0.11 }));
      return [];
    },
    act(id, side, held) {
      if (id === 'pull') { fuse.stage = 'empty'; fuse.fall = 0.001; sfx.clip(world(fuseAt), false); sfx.glass(world(fuseAt)); haptics.play('latch', side || 'both'); say(tr('NOW PUT A SPARE IN', 'AHORA PON UNO NUEVO'), world(fuseAt, 0, 0.21, 0.1), Math.PI, 0.5); }
      else { fuse.on = +id.slice(5); sfx.clip(world(fuseAt), false); haptics.play('pick', side || 'both'); if (vr() && side && held) { fuse.stage = 'carry'; fuse.side = side; } else { fuse.stage = 'fly'; fuse.flyT = 0; } }
    },
    release(side) { if (fuse.stage === 'carry' && fuse.side === side) { fuse.stage = 'empty'; fuse.on = null; sfx.clip(world(fuseAt), false); } }, // let go: it is back in its clip
    fit() { fuse.stage = 'done'; fuse.back = 0; hush(); sfx.clip(world(fuseAt), true); sfx.go(); haptics.play('shutHard'); },
    update(dt) {
      if (game.state !== 'descending') return true;
      fuse.t += dt; lerpRate(dt, fuse.stage === 'done' && fuse.back > 0.7 ? 1 : 0, 3.5);
      if (fuse.stage !== 'done') {
        let p = 0; for (const [t0, k] of dieAt) if (fuse.t >= t0) p = k; game.setPower(p);
        if (fuse.t > 0.9 && fuse.t - dt <= 0.9) ahead(tr('A FUSE BLEW. BEHIND YOU', 'UN FUSIBLE. DETRAS DE TI'));
        if (fuse.t > 5 && fuse.t - dt <= 5 && fuse.stage === 'burnt') say(tr('PULL THE BURNT ONE OUT', 'SACA EL QUEMADO'), world(fuseAt, 0, 0.21, 0.1), Math.PI, 0.5);
        const knocks = [9, 16, 22, 27, 31, 34]; if (fuse.knock < knocks.length && fuse.t > knocks[fuse.knock]) { fuse.knock++; const q = new THREE.Vector3(Math.random() - 0.5, 1.4, -1.15); audio.bang(q); game.doorShake = 0.25 + fuse.knock * 0.05; haptics.play('touch', 'both'); if (fuse.knock > 3) sfx.rattle(q); if (fuse.knock > 4) audio.heartbeat(0.8); }
        if (fuse.t > 37) { fuse.stage = 'late'; attack('Whatever lives in the shaft', 'You sat in the dark too long. Pull the burnt fuse, push a spare in.', new THREE.Vector3(0, 0, -0.8)); return true; }
        if (fuse.stage === 'carry') { const q = hands.palm(fuse.side, v); if (q) { spare[fuse.on].position.copy(fuseAt.worldToLocal(q)); spare[fuse.on].position.z += 0.04; if (spare[fuse.on].position.distanceTo(slotAt(fuse.slot)) < 0.1) fuse.fit(); } }
        else if (fuse.stage === 'fly') { fuse.flyT += dt / 0.35; const u = Math.min(1, fuse.flyT); spare[fuse.on].position.lerpVectors(clipAt(fuse.on), slotAt(fuse.slot), u); spare[fuse.on].position.z += Math.sin(u * Math.PI) * 0.06; if (u >= 1) fuse.fit(); }
        if (fuse.fall > 0) fuse.fall += dt;
      } else { fuse.back += dt; game.setPower(fuse.back < 0.15 ? 0.5 : fuse.back < 0.25 ? 0.1 : fuse.back < 0.5 ? 0.7 : fuse.back < 0.58 ? 0.3 : 1); if (fuse.back > 0.7 && fuse.back - dt <= 0.7) audio.setMoving(true); if (fuse.back > 0.7 && events.rate > 0.97) return true; }
      fuse.pose(); return false;
    },
    pose() {
      const on = !!fuse.stage, s = fuse.slot; for (let i = 0; i < 3; i++) { good[i].position.copy(slotAt(i)); good[i].visible = !(on && i === s); }
      burnt.visible = on && (fuse.stage === 'burnt' || (fuse.fall > 0 && fuse.fall < 0.6)); burnt.position.copy(slotAt(s)); if (fuse.fall > 0) { burnt.position.z += fuse.fall * 0.25; burnt.position.y -= 4.9 * fuse.fall * fuse.fall; burnt.rotation.x = fuse.fall * 7; } else burnt.rotation.x = 0;
      for (let i = 0; i < 2; i++) { if (!(on && fuse.on === i)) spare[i].position.copy(clipAt(i)); else if (fuse.stage === 'done') spare[i].position.copy(slotAt(s)); }
      const lit = on && fuse.stage !== 'done', b = lit && Math.sin(fuse.t * 9) > -0.2; lampM.color.setHex(b ? 0xff5a30 : lit ? 0x5a1a10 : 0x1d3a16); glowM.emissive.setHex(lit ? 0x4a2418 : 0x000000);
    },
    end() { if (game.power < 1 && !game.outage) game.setPower(1); fuse.stage = null; fuse.on = null; fuse.fall = 0; fuse.pose(); },
  };
  fuse.pose(); roof.pose();

  const KINDS = { door, phone, roof, fuse };
  // ---- the ones with a file of their own (src/ev). Besides the usual methods they may have
  //   reset(on)  a new run / back to the title: put everything away; on: tonight has this kind (props that hang there all night)
  //   before()   first thing every frame: take a pose overlay off again
  //   holds(ray) PC: true while the mouse held there counts as events.hold
  //   frame(dt)  every frame, whether it is going on or not (keep it nearly free)
  //   robot()    tests: do what a sensible player would do now
  const ctx = {
    game, elev, hands, haptics, renderer, camera, scene, audio, root, vr, build, world, say, ahead, hush, lerpRate, attack, riding, phoneAt, handset, cradle, links, fingers,
    get events() { return events; }, get crew() { return game.crewApi; }, get entry() { return curE; },
  };
  const OWN = { two: evTwo, copy: evCopy, behind: evBehind, mirror: evMirror, cable: evCable };
  for (const k in OWN) KINDS[k] = OWN[k](ctx);
  { const G = evDespair(ctx); for (const k in G) { OWN[k] = G[k]; KINDS[k] = G[k]; } }
  { const G = evGhosts(ctx, KINDS); for (const k in G) { OWN[k] = G[k]; KINDS[k] = G[k]; } }

  let tipT = 0;
  const events = {
    rate: 1, fakeVR: false,
    hold: false,                     // PC: SPACE or the mouse held on the doors
    get active() { return curK; }, KINDS, ahead,
    /** Spread tonight's kinds over the run. Own random stream: the visitors of a seed stay the same. */
    plan(schedule, features, seed, forced = null) {
      for (const e of schedule) e.event = null; const mark = (e, k) => { e.event = k; if (KINDS[k].plant) KINDS[k].plant(e, schedule); };
      const kinds = forced === 'none' ? [] : forced && forced !== 'normal' ? [forced] : (features.events || []).filter((k) => KINDS[k]);
      if (!kinds.length) { if (forced !== 'none') { events.ghosts(schedule, features, seed); events.jams(schedule, features, seed); } return; }
      const rng = makeRng((seed ^ 0x3e7a11) >>> 0); for (let i = 0; i < 5; i++) rng();
      if (forced && forced !== 'normal') { schedule.forEach((e, i) => { if (i < schedule.length - 1 || KINDS[forced].when === 'stop') if (!e.event && KINDS[forced].ok(e, 99)) mark(e, forced); }); return; }
      const n = Math.max(1, features.eventCount || 1), taken = [];
      const fresh = features.fresh && features.fresh.length ? features.fresh.filter((k) => KINDS[k]) : [kinds[kinds.length - 1]];
      const order = [...fresh, ...kinds.filter((k) => !fresh.includes(k)).map((k) => [rng(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1])]; // tonight's new ones always happen
      for (let q = 0; q < n; q++) {
        const k = order[q % order.length], K = KINDS[k];
        const c = schedule.map((e, i) => i).filter((i) => K.ok(schedule[i], i) && !schedule[i].event && !(schedule[i].kept && K.when === 'stop') && (K.when === 'stop' || i < schedule.length - 1));
        const far = c.filter((i) => taken.every((t) => Math.abs(t - i) >= 3)), near = c.filter((i) => taken.every((t) => Math.abs(t - i) >= 2)), pool = far.length ? far : near.length ? near : c;
        if (!pool.length) continue;
        const i = pool[Math.floor(rng() * pool.length)]; mark(schedule[i], k); taken.push(i);
      }
      events.ghosts(schedule, features, seed); events.jams(schedule, features, seed);
    },
    /** Tonight's apparitions (features.ghosts, ev/ghosts.js), each once, besides the events. */
    ghosts(schedule, features, seed) {
      const r = makeRng((seed ^ 0x6a05) >>> 0); for (let i = 0; i < 5; i++) r();
      for (const k of features.ghosts || []) { const c = schedule.filter((e, i) => KINDS[k].ok(e, i) && !e.event && !e.kept);
        if (!c.length && k !== 'peek' && schedule.filter((e) => e.kind === 'monster').length > 3) { const m = schedule.filter((e, i) => i >= 2 && i < schedule.length - 1 && e.kind === 'monster' && !e.event && !e.dark && !e.kept), e = m[Math.floor(r() * m.length)]; if (e) { e.kind = 'empty'; e.def = null; e.impostor = false; c.push(e); } } // (they need nobody there)
        if (c.length) { const e = c[Math.floor(r() * c.length)]; e.event = k; e.extra = true; if (KINDS[k].plant) KINDS[k].plant(e, schedule); } }
    },
    /** Besides tonight's events the doors may jam on any monster (features.jam: how often). It is just an old elevator. */
    jams(schedule, features, seed) {
      const p = features.jam || 0; if (!p) return; const r = makeRng((seed ^ 0x1a77ed) >>> 0); for (let i = 0; i < 3; i++) r();
      let last = -9, any = false; const c = schedule.filter((e, i) => i >= 2 && e.kind === 'monster' && !e.event);
      schedule.forEach((e, i) => { const k = r(); if (e.event === 'door') { last = i; return; } if (c.includes(e) && k < p && i - last >= 2) { e.event = 'door'; e.extra = true; last = i; any = true; } });
      if (!any && c.length) { const e = c[Math.floor(r() * c.length)]; e.event = 'door'; e.extra = true; } // at least once a night
    },
    reset(features = game.features) {
      events.stop(); const f = (features && features.events) || [], d = game.devRun && game.devRun.events, has = (k) => f.includes(k) || d === k;
      phoneAt.visible = has('phone'); hatchAt.visible = has('roof'); fuseAt.visible = has('fuse'); for (const k in OWN) if (KINDS[k].reset) KINDS[k].reset(has(k)); links.reset(); tipT = 0; // from the night they matter
    },
    stop() { events.rate = 1; if (cur) { const c = cur; cur = null; curK = null; c.end(); } lesson = false; hush(); },

    // ---- things to touch: { id, p (world), r } ----
    /** PC click, or a ray + trigger. True when an event took it. */
    select(raycaster, side) {
      if (!cur || !cur.targets) return false; let best = null;
      for (const q of cur.targets()) { const d = raycaster.ray.distanceToPoint(q.tall ? v2.copy(q.p).setY(q.p.y + Math.max(0, Math.min(q.tall, raycaster.ray.closestPointToPoint(q.p, v).y - q.p.y))) : q.p); if (d < q.r * 0.8 && (!best || d < best.d)) best = { d, q }; }
      if (!best) return false; cur.act(best.q.id, side, false); return true;
    },
    grips: {},
    /** Every frame per controller. True while this squeeze belongs to an event. */
    grip(side, palm, down) {
      const was = events.grips[side];
      if (down && !was) { events.grips[side] = 'other'; if (cur && cur.targets) { let best = null; for (const q of cur.targets()) { const d = palm.distanceTo(q.p); if (d < q.r && (!best || d < best.d)) best = { d, q }; } if (best) { events.grips[side] = 'mine'; cur.act(best.q.id, side, true); } } }
      else if (!down && was) { if (was === 'mine' && cur && cur.release) cur.release(side); events.grips[side] = null; }
      return events.grips[side] === 'mine';
    },
    /** CLOSE was pressed: true when it belongs to an event. */
    press(hand) { return !!(cur && cur.press && cur.press(hand)); },
    /** A shot: true when it hit something that belongs to an event. */
    shoot(raycaster) { return !!(cur && cur.shoot && cur.shoot(raycaster.ray)); },
    /** A bullet that ended in something of the cabin (hit: the raycaster's). */
    wall(hit) { for (const k in OWN) if (typeof KINDS[k].wall === 'function') KINDS[k].wall(hit); },
    /** Tests: do what a player would do about the current event, a little every frame. */
    robot() { const c = cur; if (c && c.robot) { c.robot(); return; } if (!c || !c.targets) return; const q = c.targets()[0]; if (!q || q.id === 'hangup' || (events.botT = (events.botT || 0) + 1) % 30) return; c.act(q.id, undefined, false); },
    /** First thing in a frame: poses laid over people last frame come off again (the last overlay on is the first one off). */
    before() { for (const k in OWN) if (KINDS[k].before) KINDS[k].before(); },
    /** PC: the mouse is held on something that can be held (sets events.hold). */
    holds(raycaster) { return !!(cur && cur.holds && cur.holds(raycaster.ray)); },
    /** The doors can't get past this while they are jammed. */
    clampDoor(t) { return door.jam != null ? door.jam : t; },
    /** A line of help in front of the eyes for a few seconds, when nothing else is going on. */
    tip(text, s = 3.5, voice = false) { if (cur || (!voice && mute())) return false; ahead(text, voice); tipT = s; return true; },
    get tipping() { return tipT > 0; },
    /** First thing in a frame: poses laid over people come off again. */
    update(dt) {
      hangChain(dt); for (const k in OWN) if (KINDS[k].frame) KINDS[k].frame(dt);
      if (tipT > 0 && !cur) { tipT -= dt; if (tipT <= 0) hush(); } 
      if (['intro', 'gameover', 'jumpscare', 'win'].includes(game.state)) { if (cur) events.stop(); return; }
      if (cur) { if (cur.update(dt)) events.stop(); return; }
      const e = game.entry; if (!e || !e.event || e.eventDone || !game.eventsOn) return;
      const K = KINDS[e.event];
      if (K && K.ready(e)) { if (tipT > 0) { tipT = 0; hush(); } e.eventDone = true; cur = K; curK = e.event; curE = e; lesson = firstTime(curK); K.begin(e); }
    },
  };
  return events;
}
