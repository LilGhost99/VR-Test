// cuatas: the sisters. A kind of event (events.js), planned with the apparitions (events.ghosts), needs an empty floor; the floor becomes a nursery.
//   Two girls dressed for their first communion stand at the end of the hall with a candle each. At every blackout they are nearer.
//   Then the rooms burst and the whole storey fills with blood, and it comes in. CLOSE: it only leaks in and drains with the ride.
//   Leave the doors open and it goes over your head (about nine seconds). Everything here is one height field, one square of surface in the cabin and some drops.
// S.level: how deep it is in the cabin (m). S.hall: how deep in the hall. S.front: where the wave is (z).
import * as THREE from 'three';
import { makeHumanoid, idlePose } from '../humanoid.js';
import { propMesh } from '../style/wear.js';
import { CABIN } from '../room.js';
import { makeRng, mat, flat, canvasTex } from '../psx.js';
import { audio } from '../audio.js';
import { tr } from '../platform.js';

export const FLOOD = { far: 2.6, near: 2.3, close: 1.5, speed: 5.2, hall: 1.32, rise: 0.17, leak: 0.62, over: 1.5, hold: 3.4 };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const DOOR = -1.13, NZ = 34, NX = 9, BACK = 13;

/** One of the two. They are the same, down to the parting in the hair. */
function sister() {
  const h = makeHumanoid({ seed: 1957, female: true, height: 0.69, width: 0.76, skin: 0xa79c86, hair: 0x17130f, hairStyle: 'braids', top: 'dress-shirt', shirt: 0xb0a890, collar: true, tie: false, print: 'none', jacket: false, skirt: 0xb0a890, socks: 0x9a927c, sockHigh: true, shoes: 0x8a8470, wear: null, glasses: false, faceOpts: { age: 0 } });
  h.head.scale.setScalar(1.15); h.face.frozen = h.face.locked = true;
  const cone = (a, b, c) => new THREE.CylinderGeometry(a, b, c, 9, 1, true);
  h.hips.add(propMesh([[cone(0.15, 0.31, 0.5), 0xb4ac96, 0, -0.2, 0], [cone(0.31, 0.34, 0.09), 0x968e78, 0, -0.49, 0], [[0.3, 0.05, 0.25], 0x8f8770, 0, 0.04, 0]], { side: THREE.DoubleSide }));
  h.head.add(propMesh([[new THREE.CylinderGeometry(0.115, 0.125, 0.03, 9), 0xa8a08a, 0, 0.235, 0], ...Array.from({ length: 9 }, (_, i) => [new THREE.IcosahedronGeometry(0.018, 0), 0xbcb49c, Math.sin(i * 0.698) * 0.122, 0.25, Math.cos(i * 0.698) * 0.122]), ...[-1, 1].map((s) => [[0.012, 0.52, 0.17], 0x9a927c, s * 0.135, -0.02, -0.06, 0, 0, s * 0.1]), [[0.28, 0.6, 0.012], 0x8f8771, 0, -0.06, -0.15, 0.1]]));
  const candle = propMesh([[new THREE.CylinderGeometry(0.014, 0.016, 0.3, 6), 0xb8ae8e, 0, 0.12, 0], [new THREE.CylinderGeometry(0.045, 0.03, 0.03, 7), 0x8c846a, 0, 0.0, 0], [[0.06, 0.09, 0.006], 0x9a927c, 0, -0.05, 0.03]]); h.holdInHand('L', candle, { align: 'arm' }); candle.rotation.x = 1.75;
  const paint = (k) => h.face.draw((g, w) => { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const x of [w / 2 - 6, w / 2 + 6]) { p('#5a4e42', x - 5, 12, 10, 10); p('#0b0906', x - 4, 13, 8, 8); if (k) p('#d8d2b4', x - 1, 16, 2, 2); } if (k) { p('#120807', w / 2 - 8, 27, 16, 4); for (let i = 0; i < 8; i++) p('#c9c2a8', w / 2 - 7 + i * 2, 27, 1, 1); } else p('#4a2a24', w / 2 - 4, 28, 8, 1); });
  paint(0); return { h, paint, pose(t, up) { idlePose(h, t); for (const [a, s] of [[h.armL, -1], [h.armR, 1]]) { a.shoulder.rotation.set(-0.5 * up, 0, -s * 0.28 * up); a.elbow.rotation.x = -1.15 * up; a.elbow.rotation.z = -s * 0.2 * up; } } };
}

export function cuatas({ ctx, kind, add, vis, lights, open, snd, sfx, eye, dir, at: where }) {
  const { game, elev, haptics } = ctx, v = new THREE.Vector3();
  const skin = () => canvasTex(48, 48, (g) => { const r = makeRng(66); g.fillStyle = '#4c0c08'; g.fillRect(0, 0, 48, 48); for (let i = 0; i < 90; i++) { g.fillStyle = ['#5e120c', '#3a0805', '#6e1a10', '#8a2a1a'][i % 9 === 0 ? 3 : i % 3]; g.fillRect(r.int(0, 44), r.int(0, 47), r.int(2, 9), 1); } }, 2, 2);
  const roar = (p, life, vol) => snd(p, vol, (o, n) => { audio._noise(o, n, life, { type: 'lowpass', f: 260, f2: 520, a: 0.5, vol: 1 }); audio._noise(o, n + 0.1, life, { type: 'bandpass', f: 900, f2: 500, q: 0.8, a: 0.7, vol: 0.4 }); audio._tone(o, n, life, { type: 'sawtooth', f: 41, f2: 33, a: 0.6, vol: 0.22 }); }, life + 1);
  const slosh = (p, k = 1) => snd(p, 1.3 * k, (o, n) => { audio._noise(o, n, 0.7, { type: 'bandpass', f: 380 + Math.random() * 200, f2: 180, q: 1.4, a: 0.08, vol: 1 }); for (let i = 0; i < 3; i++) audio._tone(o, n + 0.1 + i * 0.13, 0.14, { f: 150 + Math.random() * 90, f2: 320, a: 0.02, vol: 0.18 }); });

  /** The blood of the hall (h), of the cabin (c), the drops (d) and what it is like under it (u). */
  function build(at) {
    const m = mat({ map: skin(), side: THREE.DoubleSide, emissive: 0x1c0302 }), g = new THREE.BufferGeometry(), n = NZ * NX, idx = [], uv = new Float32Array(n * 2);
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; idx.push(a, a + 1, a + NX, a + 1, a + NX + 1, a + NX); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const h = new THREE.Mesh(g, m); h.frustumCulled = false; h.name = 'blood'; at.group.add(h);
    const cg = new THREE.PlaneGeometry(CABIN.x * 2 + 0.12, CABIN.back + 1.04, 9, 9).rotateX(-Math.PI / 2), c = new THREE.Mesh(cg, m); c.position.set(0, 0, (CABIN.back - 1) / 2 - 0.03); c.visible = false; c.frustumCulled = false; elev.group.add(c);
    const N = 170, dp = new Float32Array(N * 3).fill(-9), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const d = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x5a0e08, size: 0.055, fog: true })); d.frustumCulled = false; at.group.add(d);
    const u = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: 0x2a0403, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false })); u.position.z = -0.4; u.renderOrder = 990; u.visible = false; ctx.camera.add(u);
    return { m, h, c, d, u, v: Array.from({ length: N }, () => [0, 0, 0]), next: 0, free() { for (const q of [h, c, d, u]) { q.removeFromParent(); q.geometry.dispose(); } m.map.dispose(); m.dispose(); d.material.dispose(); u.material.dispose(); } };
  }
  const drop = (B, x, y, z, a, b, c) => { const i = B.next = (B.next + 1) % B.v.length; B.d.geometry.attributes.position.setXYZ(i, x, y, z); B.v[i] = [a, b, c]; };
  function blood(S, dt) {
    const B = S.B, P = B.h.geometry.attributes.position, U = B.h.geometry.attributes.uv, L = S.hall, t = S.t, calm = S.front >= DOOR ? 1 : 0, W = game.doorT, pour = calm && W > 0.12 ? 0.85 : 0, F = S.front + pour, low = clamp(S.level / Math.max(0.1, L)), lip = (z) => 0.52 * W + (1.21 - 0.52 * W) * smooth(DOOR + 0.02, DOOR - 0.1, z); // (doors open: it pours over the sill)
    for (let j = 0; j < NZ; j++) { // rows close together at the front of the wave, wider behind it
      const s = BACK * Math.pow(j / (NZ - 1), 2.1), z = F - s, crest = calm ? 0 : 0.34 * Math.exp(-(((s - 0.5) / 0.55) ** 2)), rise = pour ? low + (1 - low) * smooth(0.05, 1.15, s) : calm ? 1 : smooth(-0.02, 0.5, s), wide = pour ? lip(z) : 1.21;
      for (let i = 0; i < NX; i++) { const x = (i / (NX - 1) - 0.5) * 2 * wide; let y = (L + crest) * rise + (0.05 * Math.sin(z * 2.1 + t * 3.1 + x) + 0.035 * Math.sin(x * 4.3 - t * 4.7 + z)) * rise * Math.min(1, L * 2);
        for (const o of S.jets) y += S.gush * 0.85 * Math.exp(-(((z - o.z) / 0.5) ** 2)) * clamp(0.35 + 0.65 * o.s * x / 1.2) * rise; y = Math.min(y, 2.55); if (j === 0) y = pour ? S.level - 0.05 : -0.04; const lead = calm ? 0 : 0.13 * Math.sin(x * 5 + t * 6) * (1 - rise);
        const q = j * NX + i; P.setXYZ(q, x, y, z + lead); U.setXY(q, x * 0.7, (z - t * (pour ? 1.6 : calm ? 0.1 : 0)) * 0.5); } }
    P.needsUpdate = U.needsUpdate = true; B.h.geometry.computeVertexNormals(); B.h.visible = L > 0.02;
    // in the cabin
    const C = B.c, Q = C.geometry.attributes.position, l = S.level; C.visible = l > 0.004; if (C.visible) { C.position.y = 0.012 + l; const k = Math.min(1, l * 4) * (0.35 + S.rough); for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), z = Q.getZ(i); Q.setY(i, k * (0.024 * Math.sin(x * 5 + t * 3.3) + 0.02 * Math.sin(z * 6.1 - t * 4.1 + x * 2))); } Q.needsUpdate = true; C.geometry.computeVertexNormals(); }
    const under = 0.012 + l - (eye.y - 0.02); B.u.visible = under > -0.05; if (B.u.visible) B.u.material.opacity = 0.93 * smooth(-0.05, 0.07, under);
    // drops
    const D = B.d.geometry.attributes.position; for (let i = 0; i < D.count; i++) { const y = D.getY(i); if (y < -5) continue; const a = B.v[i]; a[1] -= 9 * dt; if (y + a[1] * dt < 0) D.setY(i, -9); else D.setXYZ(i, D.getX(i) + a[0] * dt, y + a[1] * dt, D.getZ(i) + a[2] * dt); } D.needsUpdate = true;
  }
  const red = (S, k) => { const a = where(); a.lightSpecs.forEach((q, i) => { q.color = new THREE.Color(S.lamps[i].color).lerp(new THREE.Color(0xff3a22), k).getHex(); }); };
  const twinsAt = (S, z, gap) => S.G.forEach((g, i) => { g.h.root.position.set((i ? 1 : -1) * gap, 0, z); g.h.root.rotation.y = 0; });
  /** Black for a moment; f happens in the dark. */
  const blink = (S, f) => { S.dark = 0.42; S.then = f; audio.lightPop(); };

  const K = kind({ name: 'cuatas', through: true,
    ok: (e, i) => i >= 2 && e.kind === 'empty' && !e.dark && !e.event,
    plant(e) { e.theme = 'nursery'; },
    begin(S) {
      const at = where(); S.B = build(at); S.free = () => { if (S.B) { S.B.free(); S.B = null; } }; S.lamps = at.lightSpecs.map((q) => ({ ...q })); S.G = [0, 1].map(() => { const g = sister(); g.D = add(g.h, 1.9); return g; }); twinsAt(S, -8.6, 0.27); Object.assign(at.lightSpecs[2], { x: 0, y: 2.3, z: -7.6, base: 2.2, k: 1 });
      S.hall = S.level = S.gush = S.rough = 0; S.front = -30; S.jets = []; S.up = 1; S.spray = 0; S.dark = 0; S.stage = 0; S.close = false;
    },
    update(S, dt) {
      const at = where(), shut = game.doorT < 0.04, closing = !['opening', 'open'].includes(game.state); S.k += dt; if (game.state === 'open' && game.stateT > 6) game.stateT = 6; ctx.events.rate = S.stage < 7 && S.stage >= 3 ? 0 : ctx.events.rate;
      if (S.dark > 0) { S.dark -= dt; lights(S.dark > 0 ? 0 : 1); if (S.dark < 0.2 && S.then) { const f = S.then; S.then = null; f(); } }
      const blackout = S.dark > 0.06;
      if (S.stage < 3 && closing) { S.stage = 3; S.k = 0; S.burst = false; } // shut in their faces: it comes all the same
      if (S.stage === 0) { if (!open() || game.doorT < 0.7) S.k = 0; else { if (!S.hum) { S.hum = true; sfx.drone(v.set(0, 1.2, -8)); } if (S.k > FLOOD.far && !S.then) { S.stage = 1; S.k = 0; blink(S, () => { twinsAt(S, -5.4, 0.25); Object.assign(at.lightSpecs[2], { z: -4.6 }); }); } } }
      else if (S.stage === 1) { if (S.k > 0.6 && !S.said) { S.said = true; ctx.ahead(tr('TAKE US DOWN', 'LLÉVANOS'), true); for (const x of [-0.25, 0.25]) audio.whisper(v.set(x, 1.1, -5.4).clone(), 1.5); } if (S.k > FLOOD.near) { S.stage = 2; S.k = 0; ctx.hush(); blink(S, () => { twinsAt(S, -3.0, 0.23); Object.assign(at.lightSpecs[2], { z: -2.4 }); S.G.forEach((g) => g.paint(1)); S.up = 0; sfx.crack(v.set(0, 1.1, -3)); haptics.play('jam'); game.fearPulse = 0.8; }); } }
      else if (S.stage === 2) { if (S.k > 0.7 && !S.rumble) { S.rumble = true; roar(v.set(0, 1, -9), 9, 2.6); game.doorShake = 0.25; } if (S.k > FLOOD.close) { S.stage = 3; S.k = 0; } }
      if (S.stage === 3) { // the rooms burst
        if (!S.burst) { S.burst = true; const R = at.life.rooms; S.jets = R.map((o) => ({ s: o.s, z: o.z })); for (const o of R) at.life.swing(o, 1, 0.12); S.front = Math.min(-4.6, ...R.map((o) => o.z + 0.4)); S.gush = 1; if (!S.rumble) { S.rumble = true; roar(v.set(0, 1, -7), 9, 2.6); } haptics.play('jam'); game.doorShake = 0.4; if (!closing) ctx.ahead(tr('CLOSE THE DOORS!', '¡CIERRA LAS PUERTAS!')); S.spray = 1; }
        red(S, smooth(0, 1.2, S.k)); S.hall = FLOOD.hall * smooth(0, 1.6, S.k) * 0.8; S.front = Math.min(DOOR, S.front + dt * FLOOD.speed * smooth(0, 0.6, S.k)); S.gush = 1 - 0.55 * smooth(0.4, 2.5, S.k);
        if (S.front >= DOOR) { S.stage = 4; S.k = 0; slosh(v.set(0, 0.6, DOOR), 1.6); haptics.play('shutHard'); game.doorShake = 0.7; S.rough = 1; if (game.doorT < 0.5) wash(S, 1); else for (let i = 0; i < 46; i++) drop(S.B, (Math.random() - 0.5) * 1.0, 0.4 + Math.random() * 0.9, DOOR, (Math.random() - 0.5) * 1.6, 1 + Math.random() * 2, 1.2 + Math.random() * 2); }
      } else if (S.stage === 4) { // it is at the doors, or through them
        S.hall = Math.min(FLOOD.hall, S.hall + dt * 0.25); S.gush = Math.max(0.12, S.gush - dt * 0.2); S.rough = Math.max(0.25, S.rough - dt * 0.35); const wide = clamp(game.doorT);
        if (!shut) { S.level += dt * (FLOOD.rise * (0.35 + 0.65 * wide)); S.shutK = 0; S.hall = Math.max(S.hall, S.level + 0.06); if (closing) S.want = Math.max(FLOOD.leak, S.level + 0.22); if (S.k > 3.2 && !S.told2 && !closing) { S.told2 = true; ctx.ahead(tr('CLOSE THEM!', '¡CIERRA YA!')); audio.heartbeat(0.9); }
          if (S.level > eye.y - 0.1 || S.level > FLOOD.over) { ctx.hush(); const g = sister(), o = new THREE.Group(); o.add(g.h.root); g.paint(1); S.drowned = true; ctx.attack(tr('The Sisters', 'Las Cuatas'), tr('They only wanted company. Shut the doors before it comes in.', 'Solo querian compania. Cierra antes de que entre.'), v.set(0, 0, -0.9).clone(), { object: o, h: g.h, update(dt2, s) { g.pose(s.t, 0); g.h.head.rotation.z = 0.35 * Math.sin((s.scareT || 0) * 9); } }); return true; } }
        else { if (!S.shut) { S.shut = true; S.k = 0; ctx.hush(); S.want = Math.max(FLOOD.leak, S.level + 0.22); wash(S, 1); slosh(v.set(0, 0.8, -1), 1.3); } S.level += (S.want - S.level) * Math.min(1, dt * 0.95); if (Math.random() < dt * 26) drop(S.B, (Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 1.05), 0.2 + Math.random() * 1.5, -1.02, (Math.random() - 0.5) * 0.4, 0.2, 0.7 + Math.random() * 1.1); if (S.k % 1.3 < dt) slosh(v.set(Math.random() - 0.5, S.level, 0), 0.7); if (S.k > FLOOD.hold) { S.stage = 5; S.k = 0; audio.lightPop(); game.cabin(0.03); haptics.play('jam'); } }
      } else if (S.stage === 5) { // dark; and there they are, in here, up to the eyes
        S.rough = 0.12; const on = S.k > 0.75 && S.k < 2.15; game.cabin(on ? (S.k < 0.85 || (S.k > 1.2 && S.k < 1.28) ? 0.12 : 0.62) : 0.03);
        if (S.k > 0.5 && !S.inside) { S.inside = true; for (const g of S.G) { elev.group.add(g.D.group); elev.group.add(g.h.root); g.D.group.visible = false; } }
        if (S.inside) S.G.forEach((g, i) => { const o = g.h.root, s = i ? 1 : -1; o.position.set(s * 0.34, S.level - 0.97 - 0.18 * (1 - smooth(0.6, 1.5, S.k)), -0.62); o.rotation.y = Math.atan2(eye.x - o.position.x, eye.z - o.position.z); });
        if (S.k > 0.8 && !S.boo) { S.boo = true; sfx.crack(v.set(0, 0.8, -0.6)); audio.giggle(v.set(0.3, 0.8, -0.6)); game.fearPulse = 1; haptics.play('shutHard'); } if (S.k > 2.15 && !S.gone) { S.gone = true; audio.lightPop(); } if (S.k > 2.75) { S.stage = 6; S.k = 0; S.level = 0; S.hall = 0; S.front = -30; for (const g of S.G) g.D.on = false; red(S, 0); }
      } else if (S.stage === 6) { game.cabin(S.k < 0.1 ? 0.5 : S.k < 0.2 ? 0.1 : S.k < 0.4 ? 0.8 : 1); if (S.k > 0.9) { S.stage = 7; S.k = 0; } } // dry. Only the glass remembers
      else if (S.stage === 7) { ctx.lerpRate(dt, 1); if (ctx.events.rate > 0.97) { at.lightSpecs.forEach((q, i) => Object.assign(q, S.lamps[i])); return true; } }
      if (S.spray && S.stage < 5 && S.k < 6) for (const o of S.jets) if (Math.random() < dt * 40 * S.gush) drop(S.B, o.s * 1.1, 0.5 + Math.random() * 1.6, o.z + (Math.random() - 0.5), -o.s * (1.4 + Math.random() * 3), 1 + Math.random() * 2.5, (Math.random() - 0.2) * 3);
      if (S.stage < 6) blood(S, dt); else S.B.h.visible = S.B.c.visible = S.B.d.visible = S.B.u.visible = false;
      S.G.forEach((g) => { g.pose(S.t, S.up); if (S.stage === 5) { g.h.head.rotation.set(-0.1, 0, 0); } else g.h.head.rotation.set(0, 0, S.up ? 0 : (g === S.G[0] ? -1 : 1) * 0.24); g.h.root.updateMatrixWorld(true); });
      vis(!blackout && (S.stage !== 5 || (S.inside && S.k > 0.7 && S.k < 2.15))); return false;
    },
    over(S) { S.free(); ctx.hush(); if (game.state === 'descending') game.cabin(1); },
  });
  /** It hits the glass and runs down it. */
  function wash(S, k) { const G = elev.glass; for (const x of [-0.27, 0.27]) for (let i = 0; i < 5; i++) { const a = x + (Math.random() - 0.5) * 0.3, y = 1.25 + Math.random() * 0.45; G.spatter('blood', a, y, 0.07 + Math.random() * 0.08, 16); G.run('blood', a, y, 0.05 + Math.random() * 0.05, 2 + (i % 3)); } }
  return K;
}
