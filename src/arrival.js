// How you got here. The first time you play: a taxi through the Centro, Mexico City, 1978; the front of the hotel; the man at the desk; the changing room,
// where you choose what you look like (look.js). Then the elevator. Can be skipped (press twice) and seen again from HOW TO PLAY; the changing room also opens from the title.
// For a headset: you never move by yourself except sitting in the taxi; every change of place goes through black.
import * as THREE from 'three';
import { mat, flat, canvasTex, finishTex, makeRng, PAL } from './psx.js';
import { Paint } from './hall.js';
import { grid, tone, vec, glow, lamps, worn, vocho, block } from './street.js';
import { makeHumanoid, idlePose } from './humanoid.js';
import { makePlayer } from './player.js';
import { look } from './look.js';
import { pixelText } from './cabin/panel.js';
import { audio } from './audio.js';
import { tr, how } from './platform.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const SEEN = 'dlii-arrived', FADE = 0.7;

/** view(x, y | null, z, yaw, pitch): puts the eyes there (y null: standing, whatever their height). world(on): the elevator and its halls. dark(k): 0..1 black. */
export function createArrival({ scene, camera, lights, fog, view, world, dark, menu, tilt, inVR }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  // ---- what is said
  const TW = 208, TH = 34, tex = canvasTex(TW, TH, () => {}), plate = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.255), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false })); plate.renderOrder = 1500; plate.visible = false; scene.add(plate); let sayT = 0;
  // (on a flat screen the words are real text at the foot of the page: the picture is too coarse for small letters)
  const sub = document.createElement('div'); sub.id = 'arrival-sub'; sub.style.cssText = 'position:fixed;left:50%;bottom:max(26px,6vh);transform:translateX(-50%);z-index:30;display:none;pointer-events:none;text-align:center;white-space:pre-line;font:600 clamp(17px,3.1vh,28px)/1.35 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;padding:8px 18px;background:rgba(6,6,5,.72);text-shadow:0 2px 3px #000'; document.body.appendChild(sub);
  const hush = () => { plate.visible = false; sub.style.display = 'none'; };
  const eye = new THREE.Vector3(), dir = new THREE.Vector3();
  function say(a, b = '', secs = 3.4, color = '#e8dcb4') {
    sayT = secs; if (!inVR()) { sub.textContent = b ? `${a}\n${b}` : a; sub.style.color = color; sub.style.display = 'block'; return; }
    const g = tex.image.getContext('2d'); g.clearRect(0, 0, TW, TH); g.fillStyle = 'rgba(8,8,6,0.8)'; g.fillRect(0, b ? 0 : 7, TW, b ? TH : 20); pixelText(g, a, TW / 2, b ? 6 : 13, color, { align: 'center' }); if (b) pixelText(g, b, TW / 2, 20, color, { align: 'center' }); tex.needsUpdate = true;
    camera.getWorldPosition(eye); camera.getWorldDirection(dir); dir.y = 0; dir.normalize(); plate.position.set(eye.x + dir.x * 1.5, eye.y - 0.52, eye.z + dir.z * 1.5); plate.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0); plate.visible = true; sayT = secs;
  }
  const at = (p, g, f, life = 5) => { if (audio.ready) f(audio.at(vec(...p), g, life), audio.now); };
  // ---- one place at a time
  const M = () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const solid = (k, to = root) => { const g = k.geo(); g.deleteAttribute('normal'); const m = new THREE.Mesh(g, M()); to.add(m); return m; };
  function clear() { root.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const q of ['map', 'emissiveMap']) if (m[q] && !m[q].userData.shared) m[q].dispose(); m.dispose(); } }); root.clear(); hush(); for (const l of lights) l.intensity = 0; }
  const sign = (text, w, h, color, o = {}) => { const k = 2, cw = Math.round(w * 40), ch = Math.round(h * 40), t = canvasTex(cw, ch, (g) => { g.fillStyle = '#0c0a10'; g.fillRect(0, 0, cw, ch); g.strokeStyle = color; g.strokeRect(1.5, 1.5, cw - 3, ch - 3); if (o.down) text.split('').forEach((c, i) => pixelText(g, c, cw / 2, 6 + i * (7 * k + 4), color, { align: 'center', scale: k })); else pixelText(g, text, cw / 2, ch / 2 - 3, color, { align: 'center', scale: 1 }); }); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, fog: false })); };
  function rain(n, box, speed = 9, slant = 0) { const p = new Float32Array(n * 6), q = Array.from({ length: n }, () => [box[0] + Math.random() * (box[1] - box[0]), Math.random() * box[4], box[2] + Math.random() * (box[3] - box[2]), 0.8 + Math.random() * 0.4]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9aa4b4, transparent: true, opacity: 0.35, depthWrite: false })); m.frustumCulled = false; root.add(m);
    return (dt, sl = slant) => { for (let i = 0; i < n; i++) { const d = q[i]; d[1] -= dt * speed * d[3]; if (d[1] < 0) d[1] += box[4]; const j = i * 6; p[j] = d[0]; p[j + 1] = d[1]; p[j + 2] = d[2]; p[j + 3] = d[0]; p[j + 4] = d[1] + 0.28; p[j + 5] = d[2] - sl * 0.28; } g.attributes.position.needsUpdate = true; }; }
  const lamp3 = (i, x, y, z, c, k) => { const l = lights[i]; l.position.set(x, y, z); l.color.setHex(c); l.intensity = k; };
  const air = (hex, d) => { fog.color.setHex(hex); fog.density = d; scene.background.setHex(hex); };
  const wet = (vol = 0.5) => { let t = 0; return (dt) => { t -= dt; if (t < 0) { t = 1.4; at([0, 3, 0], vol, (o, n) => { audio._noise(o, n, 2.8, { type: 'highpass', f: 1900, a: 1.2, vol: 0.12 }); audio._noise(o, n, 2.8, { type: 'bandpass', f: 640, q: 0.6, a: 1.2, vol: 0.16 }); }); } }; };
  /** An old song on a bad radio. */
  const bolero = (p, vol) => { const N = [0, 3, 7, 8, 7, 3, 2, 0, -5, 0, 3, 5, 3, 2, -1, 0]; let i = 0, t = 0.5; return (dt) => { t -= dt; if (t < 0) { t = 0.42; const f = 233 * 2 ** (N[i++ % 16] / 12) * (1 + Math.sin(i * 0.7) * 0.006); at(p, vol, (o, n) => { audio._noise(o, n, 0.45, { type: 'bandpass', f: 2300, q: 1, a: 0.05, vol: 0.05 }); audio._tone(o, n, 0.44, { type: 'triangle', f: f * 2, a: 0.04, vol: 0.12 }); if (i % 4 === 1) audio._tone(o, n, 0.6, { type: 'triangle', f: f / 2, a: 0.01, vol: 0.16 }); }, 2); } }; };

  const SHOTS = {
    // ------------------------------------------------------------------------------------------ the taxi
    taxi() {
      const r = makeRng(1978), LEN = 56; air(0x0c0e16, 0.024); view(0.1, 1.13, 0.5, 0, 0.02);
      // the city goes by: one block, three times
      const signs = [], list = []; for (let z = -4; z > -LEN; z -= 14) for (const s of [-1, 1]) list.push([s * 4.6, 5.4, z - (s > 0 ? 7 : 0), 0xffa850, 5, 3.2]);
      for (const l of list.slice()) for (const d of [-LEN, LEN]) if (Math.abs(l[2] + d + LEN / 2) < LEN / 2 + 9) list.push([l[0], l[1], l[2] + d, l[3], l[4], l[5]]); const k = new Paint(lamps(list, 0x12151f, 40)); k.free(0, 0);
      grid(k, vec(-4, 0, 0), vec(8, 0, 0), vec(0, 0, -LEN), 16, 100, (i, j) => tone(r, (i === 7 || i === 8) && j % 10 < 4 ? 0x8a8468 : 0x34363c, 0.16)); for (const s of [-1, 1]) { grid(k, vec(s > 0 ? 4 : -6.5, 0.14, 0), vec(2.5, 0, 0), vec(0, 0, -LEN), 4, 60, (i, j) => tone(r, 0x5c5a58, 0.1)); k.b(0x6a6864, 0.12, 0.15, LEN, s * 4, 0.07, -LEN / 2); }
      block(k, r, -1, 6.5, 0, LEN, signs); block(k, r, 1, 6.5, 0, LEN, signs);
      for (let z = -4; z > -LEN; z -= 14) for (const s of [-1, 1]) { const q = z - (s > 0 ? 7 : 0); k.cyl(0x23241f, 0.07, 5.4, s * 5, 2.7, q); k.b(0x23241f, 0.7, 0.07, 0.07, s * 4.7, 5.4, q); glow(k, (e) => { e.b(0xffd890, 0.4, 0.1, 0.2, s * 4.5, 5.33, q); for (let i = 0; i < 5; i++) e.b(0x5a4022, 0.24 - i * 0.03, 0.004, 0.5, s * (3.4 - i * 0.05) + (r() - 0.5) * 0.2, 0.012, q + 2.5 - i * 1.1); }); }
      for (const [x, z, c] of [[-3.1, -9, 0x4a6a7a], [3.1, -17, 0x8a8a80], [-3.1, -31, 0x7a3a2e], [3.1, -40, 0x3f5a48], [3.1, -46, 0x6a6450]]) vocho(k, x, z, 0, { body: c, roof: c }); k.free(0, 0); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.b(0x101014, 0.02, 0.02, LEN, s * 5.2, 6.2 + i * 0.22, -LEN / 2);
      const M1 = M(), G1 = k.geo(); G1.deleteAttribute('normal'); const town = new THREE.Group(), tiles = [0, 1, 2].map((i) => { const m = new THREE.Mesh(G1, M1); m.position.z = 12 - i * LEN; m.frustumCulled = false; town.add(m); return m; }); root.add(town);
      const neon = signs.map(([t, x, y, z, s, c]) => { const w = t.length * 0.16 + 0.4, m = sign(t, w, 0.42, '#' + c.toString(16).padStart(6, '0')); m.position.set(x, y, z); town.add(m); m.userData.z = z; return m; });
      // the tall towers of the Centro, always the same distance away
      const far = canvasTex(192, 96, (g, w, h) => { const q = makeRng(4); g.clearRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = q.int(0, w - 14), bw = q.int(8, 20), bh = q.int(14, 42); g.fillStyle = '#11131c'; g.fillRect(x, h - bh, bw, bh); for (let j = 0; j < bh / 2; j++) if (q() < 0.5) { g.fillStyle = q() < 0.8 ? '#5a4726' : '#3a4a4a'; g.fillRect(x + q.int(1, bw - 2), h - q.int(2, bh), 1, 1); } } const T = 92; g.fillStyle = '#171a26'; g.fillRect(T, 26, 13, 70); g.fillRect(T + 2, 18, 9, 10); g.fillRect(T + 4, 11, 5, 8); g.fillRect(T + 6, 0, 1, 12); for (let y = 28; y < 94; y += 3) for (let x = 0; x < 6; x++) if (q() < 0.42) { g.fillStyle = '#8a6a34'; g.fillRect(T + 1 + x * 2, y, 1, 1); } g.fillStyle = '#e03a2a'; g.fillRect(T + 6, 0, 1, 1); }), sky = new THREE.Mesh(new THREE.PlaneGeometry(70, 35), new THREE.MeshBasicMaterial({ map: far, transparent: true, fog: false, depthWrite: false })); sky.position.set(0, 15, -58); sky.renderOrder = -2; root.add(sky);
      // inside: a beetle with the front seat taken out, as all of them had
      const c = new Paint(lamps([[0.1, 0.95, -0.7, 0xb0c890, 0.13], [0, 1.6, -2.2, 0xffb060, 0.6], [0.9, 1.4, -0.2, 0xffb060, 0.12]], 0x1b1d26)); c.free(0, 0); const vin = 0x3c2a22, met = 0xa8842e;
      c.b(0x1c1a1a, 1.3, 0.05, 2.4, 0, 0.12, -0.2); c.b(vin, 1.24, 0.16, 0.5, 0, 0.42, 0.62); c.b(met, 1.24, 0.24, 0.1, 0, 0.86, -0.93); c.b(0x26221c, 1.24, 0.06, 0.24, 0, 0.98, -0.88); c.b(0x1c1a18, 1.26, 0.05, 1.7, 0, 1.47, 0.0); for (const s of [-1, 1]) { c.b(vin, 0.05, 0.58, 1.9, s * 0.63, 0.62, 0); c.b(met, 0.06, 0.05, 1.9, s * 0.63, 0.93, 0); c.b(met, 0.05, 0.56, 0.06, s * 0.6, 1.2, -0.86, -0.32); c.b(met, 0.05, 0.5, 0.07, s * 0.62, 1.2, -0.08); c.b(met, 0.05, 0.05, 1.8, s * 0.6, 1.44, 0); } c.b(met, 1.2, 0.05, 0.06, 0, 1.45, -0.77);
      c.b(vin, 0.44, 0.12, 0.42, -0.31, 0.42, -0.28); c.b(vin, 0.44, 0.52, 0.1, -0.31, 0.7, -0.04, 0.12); c.b(0x26201c, 0.3, 0.1, 0.09, -0.31, 1.0, 0.0, 0.12);
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; c.b(0xd8d0b4, 0.088, 0.022, 0.022, -0.31 + Math.cos(a) * 0.185, 0.93 + Math.sin(a) * 0.165, -0.62 + Math.sin(a) * -0.07, 0, 0, a + Math.PI / 2); } c.b(0xd8d0b4, 0.36, 0.02, 0.02, -0.31, 0.93, -0.62); c.cyl(0x2a2620, 0.03, 0.3, -0.31, 0.88, -0.76, 1.15);
      c.b(0x2a2c28, 0.2, 0.15, 0.12, 0.2, 1.06, -0.86); c.b(0x8a8674, 0.3, 0.09, 0.02, 0.02, 1.36, -0.72); c.b(0x1a1814, 0.02, 0.09, 0.02, 0.02, 1.42, -0.73); solid(c);
      const meter = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.09), new THREE.MeshBasicMaterial({ map: canvasTex(26, 13, (g) => { g.fillStyle = '#160605'; g.fillRect(0, 0, 26, 13); pixelText(g, '28', 13, 3, '#ff4a2a', { align: 'center' }); }), fog: false })); meter.position.set(0.2, 1.07, -0.798); root.add(meter);
      const eyes = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.075), flat({ map: canvasTex(28, 8, (g) => { const p = (a, ...q) => { g.fillStyle = a; g.fillRect(...q); }; p('#1c1816', 0, 0, 28, 8); p('#5a4030', 5, 1, 18, 7); for (const x of [7, 16]) { p('#1a120c', x - 1, 1, 6, 1); p('#c8bc9a', x, 3, 4, 2); p('#0a0806', x + 1, 3, 2, 2); } p('#3a281c', 12, 3, 3, 5); }) })); eyes.position.set(0.02, 1.36, -0.708); root.add(eyes);
      const beads = new THREE.Group(), bk = new Paint(() => 0.8); bk.free(0, 0); for (let i = 0; i < 9; i++) bk.ball(0x6a2a1c, 0.0085, (i % 2 ? 0.012 : -0.012), -0.02 - i * 0.02, 0); bk.b(0xa88a4a, 0.01, 0.06, 0.006, 0, -0.23, 0); bk.b(0xa88a4a, 0.036, 0.01, 0.006, 0, -0.22, 0); solid(bk, beads); beads.position.set(0.02, 1.32, -0.7); root.add(beads);
      const wip = [-0.3, 0.24].map((x) => { const g = new THREE.Group(), w = new Paint(() => 0.5); w.free(0, 0); w.b(0x101010, 0.018, 0.34, 0.01, 0, 0.17, 0); solid(w, g); g.position.set(x, 1.0, -1.0); g.rotation.x = 0.28; root.add(g); return g; });
      const drops = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), new THREE.MeshBasicMaterial({ map: canvasTex(96, 40, (g) => { const q = makeRng(3); g.clearRect(0, 0, 96, 40); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${q() < 0.5 ? '255,200,130' : '170,190,215'},${0.2 + q() * 0.4})`; g.fillRect(q.int(0, 95), q.int(0, 38), 1, 1 + (q() < 0.25 ? 1 : 0)); } }), transparent: true, depthWrite: false, fog: false })); drops.position.set(0, 1.2, -0.96); drops.rotation.x = -0.3; root.add(drops);
      // the driver
      const h = makeHumanoid({ seed: 61, female: false, height: 0.98, width: 1.02, skin: 0x9a6844, hair: 0x5e5a52, hairStyle: 'cap', capColor: 0x3a3630, top: 'dress-shirt', shirt: 0x7a7668, tie: false, print: 'none', jacket: 0x4a3c30, jacketStyle: 'leather', skirt: false, pantsStyle: 'slacks', pants: 0x2e2c28, faceOpts: { age: 0.7, beard: 'moustache' } }); h.root.position.set(-0.31, -0.5, -0.22); h.root.rotation.y = Math.PI; for (const l of [h.legL, h.legR]) { l.hip.rotation.x = -1.45; l.knee.rotation.x = 1.2; } for (const [a, s] of [[h.armL, 1], [h.armR, -1]]) { a.shoulder.rotation.set(-0.75, 0, s * 0.12); a.elbow.rotation.x = -0.55; } root.add(h.root);
      lamp3(0, 0.3, 1.3, -1.6, 0xffb070, 0.9); lamp3(1, 0.35, 1.0, -0.6, 0xa8c088, 0.25);
      const fall = rain(260, [-6, 6, -22, -1.4, 7], 10), hiss = wet(0.55), radio = bolero([0.2, 0.9, -0.9], 0.55); let s = 0, puff = 0, sq = 0;
      return { dur: 21, cues: [[0.6, () => say(tr('MEXICO CITY, 1978', 'CIUDAD DE MEXICO, 1978'), tr('ALMOST MIDNIGHT', 'CASI MEDIANOCHE'), 3.6, '#ffc46a')], [5.2, () => { say(tr('THE UMBRAL? AT THIS HOUR?', 'AL UMBRAL? A ESTA HORA?')); }], [9.8, () => say(tr('I DROVE THE LAST ONE TOO', 'AL DE ANTES TAMBIEN LO TRAJE'), tr('SAME SEAT. SAME RAIN.', 'EN ESE ASIENTO. ASI LLOVIA.'), 4)], [14.8, () => say(tr('HE NEVER CALLED', 'NUNCA ME HABLO'), tr('FOR THE RIDE BACK', 'PARA IR POR EL'), 3.8)]],
        update(t, dt) {
          const v = 7.5 * smooth(0, 1.5, t + 1.5) * (1 - smooth(16.5, 20, t)); s += v * dt; tiles.forEach((m, i) => { m.position.z = 12 - i * LEN + (s % LEN); }); neon.forEach((m, i) => { let z = m.userData.z + (s % LEN) + 12; if (z > 10) z -= LEN; m.position.z = z; m.visible = !(i % 4 === 1 && Math.sin(t * 27) * Math.sin(t * 6.1) > 0.3); });
          fall(dt, v * 0.09); hiss(dt); radio(dt); const w = Math.sin(t * 3.1); for (const q of wip) q.rotation.z = w * 0.95; drops.material.opacity = 0.35 + 0.65 * Math.abs(w); drops.material.map.offset.y = (Math.floor(t * 9) % 40) / 40; sq -= dt; if (sq < 0) { sq = 1.01; at([0, 1.2, -1], 0.25, (o, n) => audio._tone(o, n, 0.3, { type: 'sawtooth', f: 520, f2: 760, a: 0.08, vol: 0.03 }), 1); }
          puff -= dt; if (puff < 0) { puff = 0.5; at([0, 0.5, 1.6], 1.1, (o, n) => { for (let i = 0; i < 9; i++) audio._noise(o, n + i * 0.055, 0.045, { type: 'lowpass', f: 150 + v * 11, a: 0.004, vol: 0.6 }); audio._tone(o, n, 0.56, { type: 'sawtooth', f: 38 + v * 2.4, a: 0.05, vol: 0.1 }); }, 2); }
          beads.rotation.z = Math.sin(t * 2.3) * 0.12; beads.rotation.x = Math.sin(t * 1.7) * 0.08 - smooth(16.5, 18, t) * 0.25 * (1 - smooth(18, 20.5, t)); h.torso.rotation.z = Math.sin(t * 1.3) * 0.012; h.head.rotation.y = -0.5 * (smooth(5, 5.6, t) - smooth(7.4, 8, t)) - 0.35 * (smooth(14.6, 15.2, t) - smooth(18, 18.6, t));
          const look = t % 5.5 > 5 && t < 14 ? 0 : 1; eyes.material.color.setScalar(0.55 + 0.45 * look); lights[0].intensity = 0.55 + 0.7 * Math.max(0, Math.sin(s * 0.45)) ** 3;
        } };
    },
    // ------------------------------------------------------------------------------------------ the front of the hotel
    hotel() {
      const r = makeRng(20); air(0x0d0f18, 0.018); view(0.7, null, 11, 0, 0.42);
      const k = new Paint(lamps([[0, 3.0, 1.6, 0xffb860, 2.6, 1.6], [-7.5, 5.2, 5, 0xffa850, 5, 3], [3.2, 7, 1.2, 0xff4a4a, 1.6, 2]], 0x171b28, 70)); k.free(0, 0); const st = worn(r, 0x8a8074, 6), up = worn(r, 0x6e665e, 1);
      grid(k, vec(-14, 0, 14), vec(28, 0, 0), vec(0, 0, -8), 46, 14, () => tone(r, 0x34363c, 0.16)); grid(k, vec(-14, 0.14, 6), vec(28, 0, 0), vec(0, 0, -6), 46, 10, (i, j) => tone(r, (i + j) % 2 ? 0x5c5a58 : 0x54524f, 0.08)); k.b(0x6a6864, 28, 0.15, 0.14, 0, 0.07, 6);
      grid(k, vec(-7, 0, 0), vec(5.6, 0, 0), vec(0, 6.5, 0), 14, 14, (i, j) => st(i, j, 14, 14)); grid(k, vec(1.4, 0, 0), vec(5.6, 0, 0), vec(0, 6.5, 0), 14, 14, (i, j) => st(i, j, 14, 14)); grid(k, vec(-1.4, 3.2, 0), vec(2.8, 0, 0), vec(0, 3.3, 0), 7, 8, () => tone(r, 0x8a8074)); grid(k, vec(-7, 6.5, 0), vec(14, 0, 0), vec(0, 12, 0), 28, 20, (i, j) => up(i, j + 6, 28, 26));
      for (const x of [-6.8, -4.4, -1.75, 1.75, 4.4, 6.8]) { k.b(0x9a9082, 0.5, 6.7, 0.35, x, 3.35, 0.1); k.b(0x9a9082, 0.7, 0.4, 0.5, x, 6.5, 0.12); k.b(0x7a7268, 0.3, 12, 0.25, x, 12.7, 0.06); } k.b(0xa89e8e, 14.4, 0.35, 0.8, 0, 6.85, 0.2);
      for (let f = 0; f < 4; f++) for (let i = 0; i < 5; i++) { const x = [-5.6, -3.1, 0, 3.1, 5.6][i], y = 8.4 + f * 2.9; k.b(0x8a8074, 1.3, 1.9, 0.1, x, y, 0.03); k.b(0x0e1016, 1.0, 1.6, 0.12, x, y, 0.05); k.b(0x3a3630, 0.05, 1.6, 0.14, x, y, 0.06); } for (const x of [-3.1, 3.1]) { k.b(0x8a8074, 1.5, 2.3, 0.1, x, 3, 0.03); k.b(0x14161c, 1.2, 2, 0.12, x, 3, 0.05); for (let i = -2; i < 3; i++) k.b(0x1c1b1a, 0.03, 2.1, 0.05, x + i * 0.25, 3, 0.16); }
      k.b(0x5a201c, 3.6, 0.1, 1.9, 0, 3.35, 0.95); k.b(0x7a2a22, 3.6, 0.3, 0.05, 0, 3.25, 1.9); for (const s of [-1, 1]) { k.b(0x8a6a2c, 0.05, 3.3, 0.05, s * 1.7, 1.65, 1.8); k.pot(0x6a6864, 0.3, 0.6, s * 1.9, 0.44, 0.9, Math.PI); for (let i = 0; i < 6; i++) k.b(0x4a4a34, 0.05, 0.9, 0.02, s * 1.9 + Math.cos(i) * 0.12, 1.1, 0.9 + Math.sin(i) * 0.12, Math.sin(i) * 0.3, 0, -Math.cos(i) * 0.3); } glow(k, (q) => { q.b(0xffd48a, 0.8, 0.04, 0.3, 0, 3.28, 1.0); for (let i = 0; i < 9; i++) q.b(i % 3 ? 0x5a4222 : 0x4a2020, 0.5 - i * 0.03, 0.004, 0.2, (r() - 0.5) * 0.7, 0.012, 6.4 + i * 0.55); });
      for (let i = 0; i < 2; i++) k.b(0x7a746a, 3.4 - i * 0.5, 0.14, 0.7 - i * 0.3, 0, 0.21 + i * 0.13, 0.3 - i * 0.1); k.b(0x050506, 5, 5, 0.02, 0, 2, -0.6);
      vocho(k, -9.6, 8.3, Math.PI / 2, { body: 0x3c4a56, roof: 0x3c4a56 }); solid(k);
      // the tower over you: twenty floors, and one light that comes down behind the windows
      const T = canvasTex(80, 160, (g, w, h) => { const q = makeRng(8); g.fillStyle = '#1b1d28'; g.fillRect(0, 0, w, h); for (let f = 0; f < 16; f++) for (let c = 0; c < 9; c++) { const x = 5 + c * 8, y = 4 + f * 10; g.fillStyle = '#262938'; g.fillRect(x - 1, y - 1, 6, 8); g.fillStyle = q() < 0.05 ? '#7a5a2c' : '#0b0c12'; g.fillRect(x, y, 4, 6); } }), tw = new THREE.Mesh(new THREE.PlaneGeometry(12, 34), new THREE.MeshBasicMaterial({ map: T, fog: false })); tw.position.set(0, 18.4 + 17, -0.6); root.add(tw);
      const down = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1), flat({ color: 0xffcc70, fog: false })); down.position.set(0, 50, 0.14); root.add(down); const who = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.8), flat({ color: 0x120c08, fog: false })); who.position.z = 0.01; who.position.y = -0.1; down.add(who);
      const neon = sign('HOTEL', 0.95, 2.75, '#ff4a4a', { down: true }), neon2 = sign('UMBRAL', 0.95, 3.2, '#ff4a4a', { down: true }); neon.position.set(3.35, 14.2, 0.75); neon2.position.set(3.35, 11.0, 0.75); root.add(neon, neon2);
      const name = sign('GRAN HOTEL UMBRAL', 3.1, 0.42, '#ffc060'); name.position.set(0, 3.68, 1.93); root.add(name);
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.86), flat({ map: canvasTex(80, 112, (g) => { g.fillStyle = '#a89c7c'; g.fillRect(0, 0, 80, 112); const T2 = (s, y, c = '#2a2018') => pixelText(g, s, 40, y, c, { align: 'center' }); T2(tr('OPERATOR', 'SE SOLICITA'), 7); T2(tr('WANTED', 'ELEVADOR'), 18); T2(tr('NIGHTS', 'NOCTURNO'), 29, '#7a1c14'); for (let i = 0; i < 6; i++) { g.fillStyle = '#4a4030'; g.fillRect(14, 48 + i * 10, 30 + (i * 13) % 22, 3); g.fillStyle = '#7a1c14'; g.fillRect(10, 49 + i * 10, 58, 1); } }) })); paper.position.set(-1.12, 1.62, 0.24); paper.rotation.y = 0; root.add(paper);
      const leaf = [-1, 1].map((s) => { const g = new THREE.Group(), q = new Paint(lamps([[0, 3.0, 1.6, 0xffb860, 1.6, 1.6]], 0x171b28)); q.free(0, 0); q.b(0x4a3020, 0.76, 2.6, 0.06, -s * 0.38, 1.3, 0); q.b(0x6a4a30, 0.6, 0.7, 0.08, -s * 0.38, 0.5, 0); glow(q, (e) => e.b(0x6a4c28, 0.52, 1.4, 0.07, -s * 0.38, 1.7, 0)); q.b(0xb08a3a, 0.03, 0.34, 0.14, -s * 0.68, 1.2, 0); solid(q, g); g.position.set(s * 0.78, 0.4, 0.02); root.add(g); return g; });
      const taxi = new THREE.Group(), tk = new Paint(lamps([[0, 4, 3, 0xffb060, 2, 2]], 0x20242e)); vocho(tk, 0, 0, 0, { lights: true }); solid(tk, taxi); taxi.rotation.y = -Math.PI / 2; taxi.position.set(3.2, 0, 8.4); root.add(taxi);
      const fall = rain(420, [-9, 9, 0.4, 12, 11], 10), hiss = wet(0.8); lamp3(0, 0, 3, 2, 0xffb860, 3); let two = false, creak = false;
      return { dur: 21, cues: [[1.6, () => say(tr('SEVEN NIGHTS OF WORK', 'SIETE NOCHES DE TRABAJO'), tr('PAID LIKE SEVEN MONTHS', 'PAGADAS COMO SIETE MESES'), 4)], [6.4, () => say(tr('NOBODY SAID WHY', 'NADIE TE DIJO POR QUE'), '', 3)], [12.6, () => say(tr('ALL THE NAMES', 'TODOS LOS NOMBRES'), tr('ARE CROSSED OUT', 'ESTAN TACHADOS'), 3.6)]],
        update(t, dt) {
          fall(dt); hiss(dt); tilt(0.42 * (1 - smooth(3.5, 8, t))); taxi.position.x = 3.2 + smooth(0.6, 6, t) * 24 * smooth(0.6, 6, t); taxi.visible = t < 6.5; if (t > 0.7 && !this.off) { this.off = true; at([5, 0.5, 8], 1.4, (o, n) => { for (let i = 0; i < 40; i++) audio._noise(o, n + i * 0.09, 0.06, { type: 'lowpass', f: 220 + i * 5, a: 0.004, vol: 0.6 * (1 - i / 44) }); }); }
          const u = clamp((t - 1) / 9), fl = Math.floor((1 - u) * 16); down.position.y = 19.2 + fl * 2.125; down.visible = t > 1 && t < 10 && Math.sin(t * 40) > -0.85; const a = Math.sin(t * 31) * Math.sin(t * 7.7) > 0.45 ? 0.25 : 1; neon.material.color.setScalar(a); neon2.material.color.setScalar(t % 3.1 < 0.12 ? 0.2 : 1);
          if (t > 10.2 && !two) { two = true; } const cut = t > 10.4 && t < 11.6; if (cut) { dark(smooth(10.4, 10.9, t) - smooth(11.1, 11.6, t)); if (t > 11 && !this.near) { this.near = true; view(-0.35, null, 3.1, 0.1, 0); } }
          const o = smooth(16, 19.5, t); for (let i = 0; i < 2; i++) leaf[i].rotation.y = (i ? 1 : -1) * -1.25 * o; if (t > 16 && !creak) { creak = true; at([0, 1.4, 0], 2, (g, n) => { for (let i = 0; i < 60; i++) { const f = 240 + 120 * Math.sin(i * 0.09); audio._tone(g, n + i * 0.055, 0.04, { type: 'sawtooth', f, f2: f * 0.8, a: 0.004, vol: 0.12 }); } }); }
        } };
    },
    // ------------------------------------------------------------------------------------------ the desk
    lobby() {
      const r = makeRng(31); air(0x0c0b0a, 0.03); view(-0.3, null, 3.4, 0, 0);
      const k = new Paint(lamps([[1.35, 1.75, -0.7, 0xffc070, 1.5, 0.8], [-1.6, 3.0, -4.7, 0xffb060, 1.4, 1.2], [0, 3.6, 2, 0xffa850, 0.7, 1.5]], 0x15130f)); k.free(0, 0); const H = 4.2;
      grid(k, vec(-4, 0, 5), vec(8, 0, 0), vec(0, 0, -11), 16, 22, (i, j) => tone(r, (i + j) % 2 ? 0x8a8270 : 0x26241f, 0.08)); grid(k, vec(-4, H, -6), vec(8, 0, 0), vec(0, 0, 11), 12, 16, () => tone(r, 0x4a4234)); const w = worn(r, 0x6a5a48, 4);
      grid(k, vec(-4, 0, 5 - 11), vec(8, 0, 0), vec(0, H, 0), 24, 13, (i, j) => (j < 4 ? tone(r, 0x3a2618, 0.1) : w(i, j, 24, 13))); grid(k, vec(4, 0, -6), vec(0, 0, 11), vec(0, H, 0), 30, 13, (i, j) => null); grid(k, vec(4, 0, 5), vec(0, 0, -11), vec(0, H, 0), 30, 13, (i, j) => (j < 4 ? tone(r, 0x3a2618, 0.1) : w(i, j, 30, 13))); grid(k, vec(-4, 0, -6), vec(0, 0, 11), vec(0, H, 0), 30, 13, (i, j) => (j < 4 ? tone(r, 0x3a2618, 0.1) : w(i, j, 30, 13)));
      for (const [x, z] of [[-2.9, -2.4], [2.9, -3.4], [-2.9, 1.6], [2.9, 1.6]]) { k.cyl(0x7a6e5c, 0.24, H, x, H / 2, z); k.b(0x8a7e6a, 0.7, 0.25, 0.7, x, 0.12, z); k.b(0x8a7e6a, 0.8, 0.3, 0.8, x, H - 0.15, z); }
      k.b(0x4a2e1c, 2.3, 1.05, 0.6, 1.35, 0.52, -1.0); k.b(0x6a4428, 2.45, 0.07, 0.74, 1.35, 1.08, -1.0); for (let i = 0; i < 4; i++) k.b(0x35200f, 0.5, 0.75, 0.03, 0.5 + i * 0.56, 0.5, -0.69); k.b(0x3a2618, 2.3, 1.5, 0.08, 1.35, 1.85, -2.6); for (let i = 0; i < 40; i++) { const x = 0.38 + (i % 10) * 0.215, y = 1.28 + Math.floor(i / 10) * 0.34; k.b(0x1c1008, 0.18, 0.28, 0.03, x, y, -2.55); if (i % 7 !== 3) { k.b(0xb08a3a, 0.02, 0.1, 0.02, x, y + 0.02, -2.52); k.b(0x7a2a22, 0.045, 0.06, 0.012, x, y - 0.06, -2.515); } }
      k.cyl(0xb08a3a, 0.1, 0.03, 1.55, 1.13, -0.86); k.pot(0xb08a3a, 0.02, 0.36, 1.55, 1.3, -0.86); k.b(0x2a4a38, 0.36, 0.1, 0.16, 1.55, 1.5, -0.86); glow(k, (q) => q.b(0xffe0a0, 0.32, 0.02, 0.12, 1.55, 1.445, -0.86)); k.pot(0xc0a050, 0.055, 0.045, 0.75, 1.14, -0.82); k.b(0xc8bc98, 0.32, 0.012, 0.42, 1.0, 1.122, -0.88, 0, 0.1); k.b(0x7a1c14, 0.2, 0.004, 0.02, 1.0, 1.131, -0.78, 0, 0.1);
      // the elevator at the end, its dial, a clock
      k.b(0x7a746a, 1.9, 2.75, 0.14, -1.6, 1.37, -5.93); k.b(0xa8842e, 0.9, 0.5, 0.06, -1.6, 3.05, -5.86); k.b(0x1a1814, 0.78, 0.38, 0.07, -1.6, 3.05, -5.85); k.cyl(0x3a2c1c, 0.3, 0.06, 1.35, 3.3, -5.92, Math.PI / 2); k.cyl(0xb8ac8c, 0.26, 0.07, 1.35, 3.3, -5.92, Math.PI / 2); k.b(0x15120e, 0.02, 0.2, 0.02, 1.33, 3.39, -5.87, 0, 0, 0.08); k.b(0x15120e, 0.02, 0.14, 0.02, 1.33, 3.36, -5.87, 0, 0, 0.35); k.b(0x5a201c, 1.3, 0.012, 8, -1.2, 0.008, -1.5); const inner = new Paint(() => 1); inner.free(0, 0); inner.b(0x6e7264, 1.1, 2.1, 0.02, -1.6, 1.05, -5.84); inner.b(0xd9dfc2, 0.5, 0.05, 0.03, -1.6, 2.03, -5.82); inner.b(0x3a3d36, 1.1, 0.05, 0.03, -1.6, 0.9, -5.82); solid(k); solid(inner);
      const doors = [-1, 1].map((s) => { const q = new Paint(lamps([[-1.6, 3.0, -4.7, 0xffb060, 1.4, 1.2]], 0x24221c)); q.free(0, 0); q.b(0x5e635b, 0.56, 2.12, 0.05, 0, 1.06, 0); q.b(0x14160f, 0.2, 0.7, 0.055, 0, 1.5, 0); const m = solid(q); m.position.set(-1.6 + s * 0.28, 0, -5.8); return m; });
      const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), flat({ map: canvasTex(24, 12, () => {}) })), num = (n) => { const g = dial.material.map.image.getContext('2d'); g.fillStyle = '#120a04'; g.fillRect(0, 0, 24, 12); pixelText(g, String(n), 12, 3, '#ff9a2c', { align: 'center' }); dial.material.map.needsUpdate = true; }; dial.position.set(-1.6, 3.05, -5.8); root.add(dial); num(20); let shown = 20;
      const h = makeHumanoid({ seed: 903, female: false, height: 1.07, width: 0.96, skin: 0xc9b49a, hair: 0x15130f, hairStyle: 'slick', top: 'dress-shirt', shirt: 0xb8b4a4, collar: true, tie: 0x5a1814, print: 'none', jacket: 0x1e1c20, jacketStyle: 'blazer', skirt: false, pantsStyle: 'slacks', pants: 0x1c1a1e, shoeStyle: 'dress', faceOpts: { age: 0.45, beard: 'moustache', brow: 'flat', tired: false, curl: 1 } }); h.face.frozen = true; h.root.position.set(1.25, 0, -1.62); h.root.rotation.y = -0.32; root.add(h.root);
      lamp3(0, 1.5, 1.35, -0.75, 0xffc070, 1.5); lamp3(1, -1.6, 2.6, -4.6, 0xffb060, 1.6); let tick = 0, gone = false, snap = false;
      return { dur: 25, cues: [[1.2, () => say(tr('YOU ARE LATE', 'LLEGA TARDE'))], [5, () => say(tr('SEVEN NIGHTS.', 'SIETE NOCHES.'), tr('NOT ONE LESS.', 'NI UNA MENOS.'), 3.6)], [9.4, () => say(tr('LET THE PEOPLE IN', 'SUBA A LA GENTE'), tr('ONLY THE PEOPLE', 'SOLO A LA GENTE'), 3.8)], [13.8, () => say(tr('IF IT KNOCKS LIKE A PERSON', 'SI TOCA COMO GENTE'), tr('AND IS NOT ONE, CLOSE.', 'Y NO ES GENTE, CIERRE.'), 4.2)]],
        update(t, dt) {
          tick -= dt; if (tick < 0) { tick = 1; at([1.35, 3.3, -5.9], 1.6, (o, n) => audio._noise(o, n, 0.03, { type: 'bandpass', f: 2600, q: 5, a: 0.001, vol: 0.8 }), 1); at([0, 3, 0], 0.4, (o, n) => audio._noise(o, n, 1.3, { type: 'bandpass', f: 420, q: 0.8, a: 0.5, vol: 0.12 }), 2); }
          const n = t < 14 ? Math.max(1, 20 - Math.floor(t * 1.4)) : 1; if (n !== shown) { shown = n; num(n); if (n === 1) audio.ding(); }
          idlePose(h, t); camera.getWorldPosition(eye); const o = h.root; h.armL.shoulder.rotation.set(-0.35, 0, -0.1); h.armR.shoulder.rotation.set(-0.35, 0, 0.1); h.armL.elbow.rotation.x = h.armR.elbow.rotation.x = -0.75;
          // the light goes; he is on this side of the desk; the light goes; nobody
          const off = (t > 18.6 && t < 19.5) || (t > 20.7 && t < 21.2), f = off ? 0 : t > 18.2 && t < 18.6 ? (Math.sin(t * 60) > 0 ? 0.3 : 1) : 1; dark(off ? 1 : 0); lights[0].intensity = 1.5 * f; if (t > 19 && !snap) { snap = true; audio.lightPop(); o.position.set(0.12, 0, 2.25); h.face.locked = true; h.face.draw((g, w) => { const p = (c, ...a) => { g.fillStyle = c; g.fillRect(...a); }; for (const x of [w / 2 - 6, w / 2 + 6]) { p('#1a120c', x - 4, 13, 8, 7); p('#e8dcb0', x - 1, 15, 2, 2); } p('#1a0806', 6, 26, 20, 6); for (let i = 0; i < 10; i++) p('#cfc6a2', 6 + i * 2, 27, 1, 4); }); lamp3(0, 0.3, 1.0, 2.8, 0xffb060, 1.2); }
          if (snap && !gone) { o.rotation.y = Math.atan2(eye.x - o.position.x, eye.z - o.position.z); h.head.rotation.z = 0.32; h.torso.rotation.x = 0.16; if (t > 19.5 && !this.hit) { this.hit = true; at([0.1, 1.6, 2.2], 2.4, (g, m) => { audio._noise(g, m, 0.5, { type: 'bandpass', f: 900, f2: 300, q: 2, a: 0.005, vol: 1 }); audio._tone(g, m, 1.4, { f: 74, f2: 40, a: 0.005, vol: 0.8 }); }); say(tr('WELCOME', 'BIENVENIDO'), '', 1.1, '#ff6a4a'); } } if (t > 20.9 && !gone) { gone = true; audio.lightPop(); o.visible = false; lamp3(0, 1.5, 1.35, -0.75, 0xffc070, 1.5); audio.later && 0; } if (!snap) h.head.rotation.y = 0.32 * 0;
          const q = smooth(21.8, 23.3, t); doors.forEach((d, i) => { d.position.x = -1.6 + (i ? 1 : -1) * (0.28 + 0.5 * q); }); if (t > 21.8 && !this.open) { this.open = true; audio.door(); }
        } };
    },
    // ------------------------------------------------------------------------------------------ the changing room
    mirror() {
      const r = makeRng(44); air(0x0f1210, 0.03); view(0, null, 0.35, 0, 0);
      const bulbs = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) bulbs.push([-0.72 + s * 0.6, 0.75 + i * 0.42, -1.42]); const k = new Paint(lamps([[-0.72, 1.7, -1.0, 0xffd090, 0.7, 0.8], [0, 2.4, 0, 0xc8d8b0, 0.35]], 0x1c201c)); k.free(0, 0); const w = worn(r, 0x7c8272, 3);
      const wall = (i, j, nu, nv) => (j < nv * 0.45 ? tone(r, (i + j) % 2 ? 0x7a8478 : 0x6c766a, 0.05) : w(i, j, nu, nv)); grid(k, vec(-2.4, 0, 1.6), vec(4.8, 0, 0), vec(0, 0, -5), 16, 16, (i, j) => tone(r, (i + j) % 2 ? 0x5a5c54 : 0x44463f, 0.06)); grid(k, vec(-2.4, 2.8, -3.4), vec(4.8, 0, 0), vec(0, 0, 5), 8, 8, () => tone(r, 0x5a5a4e));
      grid(k, vec(0.02, 0, -1.55), vec(2.4, 0, 0), vec(0, 2.8, 0), 12, 14, (i, j) => wall(i, j, 12, 14)); grid(k, vec(-2.4, 0, -1.55), vec(0.98, 0, 0), vec(0, 2.8, 0), 5, 14, (i, j) => wall(i, j, 5, 14)); grid(k, vec(-1.42, 2.25, -1.55), vec(1.44, 0, 0), vec(0, 0.55, 0), 7, 3, () => tone(r, 0x7c8272)); grid(k, vec(-1.42, 0, -1.55), vec(1.44, 0, 0), vec(0, 0.2, 0), 7, 1, () => tone(r, 0x5a6458)); grid(k, vec(-2.4, 0, -1.55), vec(0, 0, 3.2).multiplyScalar(-1).negate(), vec(0, 2.8, 0), 14, 14, (i, j) => wall(i, j, 14, 14)); grid(k, vec(2.4, 0, 1.6), vec(0, 0, -3.2), vec(0, 2.8, 0), 14, 14, (i, j) => wall(i, j, 14, 14));
      grid(k, vec(-2.0, 0, -3.3), vec(2.6, 0, 0), vec(0, 2.8, 0), 8, 9, () => tone(r, 0x3c423a)); grid(k, vec(-2, 0, -1.6), vec(2.6, 0, 0), vec(0, 0, -1.7), 8, 6, (i, j) => tone(r, (i + j) % 2 ? 0x4a4c45 : 0x393b35)); // (what the glass shows)
      k.b(0x4a3020, 0.09, 2.15, 0.1, -1.46, 1.22, -1.5); k.b(0x4a3020, 0.09, 2.15, 0.1, 0.02, 1.22, -1.5); k.b(0x4a3020, 1.56, 0.09, 0.1, -0.72, 2.28, -1.5); k.b(0x4a3020, 1.56, 0.09, 0.1, -0.72, 0.17, -1.5); glow(k, (q) => bulbs.forEach(([x, y, z], i) => q.ball(i === 5 ? 0x3a3428 : 0xffe4a8, 0.035, x + (x < -0.72 ? -0.135 : 0.135), y, z)));
      for (let i = 0; i < 3; i++) { const z = -1.1 + i * 0.5; k.b(0x4a5650, 0.4, 1.9, 0.46, -2.2, 0.95, z); for (let q = 0; q < 3; q++) k.b(0x20241f, 0.42, 0.015, 0.2, -2.2, 1.6 + q * 0.05, z); k.b(0x9a968a, 0.43, 0.09, 0.02, -2.2, 1.0, z + 0.15); } for (let i = 0; i < 4; i++) { k.b(0x8a6a3a, 0.03, 0.03, 0.1, 0.6 + i * 0.35, 1.85, -1.49); if (i !== 2) { k.b([0x5a2a24, 0x4a4a46, 0, 0x34384a][i], 0.26, 0.9, 0.08, 0.6 + i * 0.35, 1.36, -1.47); } } solid(k);
      const stand = new THREE.Group(); stand.position.set(-0.72, 0, -2.25); root.add(stand); let P = null, seen = -1, turn = 0; lamp3(0, -0.72, 1.75, -1.35, 0xffd8a0, 2.6); lamp3(1, 0.3, 2.2, -1.9, 0xffc890, 0.9);
      return { dur: Infinity, cues: [], update(t, dt) {
        if (seen !== look.version) { seen = look.version; if (P) { P.object.removeFromParent(); P.dispose(); } P = makePlayer(); stand.add(P.object); turn = 0; }
        turn += dt; P.pose({ eye: vec(0, P.EYE, 0), yaw: Math.sin(turn * 0.8) * 0.75, look: Math.sin(turn * 0.8) * 0.45, dt }); P.object.position.set(0, 0, 0); P.live(dt); lights[0].intensity = Math.sin(t * 37) * Math.sin(t * 5.3) > 0.86 ? 1.6 : 2.6;
      } };
    },
  };

  let order = [], shot = null, name = '', t = 0, cue = 0, done = null, ask = 0, leaving = 0, inMenu = false;
  function next() {
    clear(); shot = null; name = order.shift(); if (!name) { finish(); return; } t = 0; cue = 0; leaving = 0; dark(1); shot = SHOTS[name]();
    if (name === 'mirror') { menu(true); inMenu = true; }
  }
  function finish() { const f = done; done = null; clear(); root.visible = false; order = []; name = ''; dark(0); world(true); A.active = false; if (inMenu) { menu(false); inMenu = false; } if (f) f(); }
  const A = {
    active: false, root, plate, get shot() { return name; }, get t() { return t; }, SHOTS,
    /** Not seen yet on this device. */
    get due() { try { return !localStorage.getItem(SEEN); } catch (e) { return false; } },
    /** shots: which ones, in order. */
    play(then, shots = ['taxi', 'hotel', 'lobby', 'mirror']) { if (A.active) return; A.active = true; done = then; order = shots.slice(); world(false); root.visible = true; ask = 0; try { if (shots.length > 1) localStorage.setItem(SEEN, '1'); } catch (e) { /* storage unavailable */ } next(); },
    /** The page in front of the mirror is finished. */
    ready() { if (name === 'mirror' && !leaving) { leaving = 0.001; menu(false); inMenu = false; } },
    /** Any press during the film: the second one within three seconds skips to the mirror. */
    tap() { if (!A.active || name === 'mirror') return; if (ask > 0) { ask = 0; order = order.filter((n) => n === 'mirror'); leaving = Math.max(leaving, 0.001); } else { ask = 3; say(how('PRESS AGAIN TO SKIP', 'TAP AGAIN TO SKIP', 'TOCA OTRA VEZ PARA SALTAR'), '', 2.6, '#9aa48c'); } },
    stop() { if (A.active) { done = null; finish(); } },
    update(dt) {
      if (!A.active || !shot) return; ask -= dt; t += dt; if (sayT > 0) { sayT -= dt; if (sayT <= 0) hush(); }
      if (!leaving) dark(1 - smooth(0.15, 0.15 + FADE, t)); while (cue < shot.cues.length && t > shot.cues[cue][0]) { if (ask <= 0) shot.cues[cue][1](); cue++; }
      shot.update(t, dt); if (!leaving && t > shot.dur - FADE) leaving = 0.001; if (leaving) { leaving += dt; dark(smooth(0, FADE, leaving)); if (leaving > FADE + 0.1) next(); }
    },
  };
  return A;
}
