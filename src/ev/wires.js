// THE WIRES: a short between floors. Dark, and nothing moves until the four cut wires under the button panel are joined again.
//   Open the little door under the buttons (it spits sparks), the board tips out towards you; take the bare end of a wire and pull it across to the terminal
//   with the same colour AND the same mark (nobody has to tell red from green). Every wire that is right gives some of the light back; a wrong one is a short:
//   a blue flash that lights up everything, the wire jumps out of your hand, and time goes by. Too slow and what lives in the shaft gets in.
// Phone / PC: a tap opens it, you bend down to it (main.js lean), a finger or the mouse drags the wire. Walking away, or a drag beside the board, stands you up.
// VR: squeeze on the door, squeeze on a wire, carry it there. No knees needed: the board comes out and up on its arm.
// It is the kind 'fuse' (the name the nights know it by). Wires are ropes of a few points (Verlet), in the board's own space.
import * as THREE from 'three';
import { mat, canvasTex, wordTex, makeRng } from '../psx.js';
import { pixelText } from '../cabin/panel.js';
import { tr } from '../platform.js';
import { sfx } from '../sfx_events.js';

export const WIRES = { n: 4, late: 46, snap: 0.058, short: 3.5, knocks: [11, 20, 28, 34, 39, 43] }; // s until something gets in; m: how near is there; s a mistake costs
const AT = [0.78, 0.565, -0.965], W = 0.31, H = 0.38, DEEP = 0.06, BW = 0.28, BH = 0.345, TIP = 0.5; // on the wall under the buttons; the board, and how far it tips out
const YS = [0, 1, 2, 3].map((i) => -0.075 - i * 0.073), X0 = -0.124, X1 = 0.046, N = 8, REST = 0.082, FACE = 0.004;
const HUE = [['#c8321e', 0xc8321e], ['#e0b02a', 0xe0b02a], ['#3f82d0', 0x3f82d0], ['#e8e2d0', 0xe8e2d0]]; // red, yellow, blue, white: far apart in brightness too
const MARK = [['..#..', '.###.', '#####', '.###.', '..#..'], ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'], ['#####', '#...#', '#...#', '#...#', '#####'], ['..#..', '..#..', '#####', '..#..', '..#..']]; // diamond, cross, square, plus
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), P = 300, CW = Math.round(BW * P), CH = Math.round(BH * P);

export function create(ctx) {
  const { game, hands, haptics, audio, root, vr, say, ahead, hush, lerpRate, attack, riding, build } = ctx;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), nrm = new THREE.Vector3(), pl = new THREE.Plane();
  let S = null, lidA = 0, lidV = 0, tip = 0, clock = 0, order = [0, 1, 2, 3];
  // ---------------------------------------------------------------- the box on the wall
  const box = new THREE.Group(); box.name = 'wire box'; box.position.set(...AT); root.add(box);
  box.add(build([['#3a3e36', W, 0.014, DEEP, 0, H / 2 - 0.007, DEEP / 2], ['#33372f', W, 0.014, DEEP, 0, -H / 2 + 0.007, DEEP / 2], ['#3a3e36', 0.014, H, DEEP, -W / 2 + 0.007, 0, DEEP / 2], ['#33372f', 0.014, H, DEEP, W / 2 - 0.007, 0, DEEP / 2], ['#14150f', W - 0.02, H - 0.02, 0.006, 0, 0, 0.004],
    ['#4a4e45', 0.026, 0.13, 0.026, -0.07, H / 2 + 0.05, 0.014], ['#4a4e45', 0.02, 0.13, 0.02, 0.06, H / 2 + 0.05, 0.012]])); // the pipes the wires come down in
  const lid = new THREE.Group(); lid.position.set(W / 2, 0, DEEP + 0.004); box.add(lid);
  const front = wordTex(90, 114, (g, w, h) => {
    g.fillStyle = '#565b4f'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 3) { g.fillStyle = x % 2 ? 'rgba(20,22,16,0.10)' : 'rgba(170,176,156,0.07)'; g.fillRect(x, 0, 2, h); } g.fillStyle = '#7d8273'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillStyle = '#23251e'; g.fillRect(0, h - 2, w, 2); g.fillRect(w - 2, 0, 2, h);
    for (let y = 0; y < 34; y++) { const q = Math.round(y * 0.6); g.fillStyle = '#17150e'; g.fillRect(45 - q - 2, 18 + y, q * 2 + 5, 1); if (y > 2 && y < 32) { g.fillStyle = '#c89a24'; g.fillRect(45 - q + 1, 18 + y, Math.max(0, q * 2 - 1), 1); } } g.fillStyle = '#17150e'; for (const [x, y, a, b] of [[46, 27, 3, 5], [44, 31, 4, 3], [42, 34, 8, 3], [45, 37, 3, 4], [43, 41, 3, 4], [42, 45, 2, 3]]) g.fillRect(x, y, a, b); // the bolt
    g.fillStyle = '#b9ad86'; g.fillRect(12, 62, w - 24, 13); g.fillStyle = 'rgba(80,50,20,0.35)'; g.fillRect(12, 72, w - 24, 3); pixelText(g, tr('DO NOT OPEN', 'NO ABRIR'), w / 2, 65, '#7c1a10', { align: 'center', font: tr('3x5', '5x7') }); for (const [x, y, l] of [[8, 80, 24], [70, 78, 30], [60, 90, 14], [30, 88, 20]]) { g.fillStyle = 'rgba(116,66,34,0.65)'; g.fillRect(x, y, 2, l); g.fillStyle = 'rgba(60,34,18,0.5)'; g.fillRect(x + 2, y, 1, l - 5); }
    g.fillStyle = 'rgba(18,14,10,0.55)'; g.fillRect(3, 92, 20, 18); g.fillStyle = 'rgba(18,14,10,0.35)'; g.fillRect(3, 80, 12, 14); g.fillRect(22, 98, 14, 12); // (burnt: this is not the first time)
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.008), mat({ color: 0x454a3f })); slab.position.x = -W / 2; lid.add(slab); const frontM = mat({ map: front, emissive: 0xff9a50, emissiveMap: front }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H), frontM); frontM.emissiveIntensity = 0; sheet.position.set(-W / 2, 0, 0.0052); lid.add(sheet);
  lid.add(build([['#8b8f82', 0.018, 0.06, 0.02, -W + 0.022, 0, 0.014], ['#23261f', 0.01, 0.03, 0.03, -W + 0.022, 0, 0.012], ['#5d6157', 0.014, 0.05, 0.012, -0.002, 0.11, 0.004], ['#5d6157', 0.014, 0.05, 0.012, -0.002, -0.11, 0.004]]));
  // ---------------------------------------------------------------- the board
  const board = new THREE.Group(); board.position.set(0, H / 2 - 0.02, DEEP - 0.018); box.add(board); board.visible = false;
  const face = canvasTex(CW, CH, () => {}), glow = canvasTex(CW, CH, () => {}), boardM = mat({ map: face, emissive: 0xffffff, emissiveMap: glow }), px = (x) => Math.round((x + BW / 2) * P), py = (y) => Math.round(-y * P);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), boardM); top.position.set(0, -BH / 2, 0.0005); board.add(top); const back = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.012, BH + 0.012, 0.012), mat({ color: 0x2c2a20 })); back.position.set(0, -BH / 2, -0.0066); board.add(back);
  const posts = build(YS.flatMap((y) => [['#9a7a3a', 0.02, 0.016, 0.016, X0 - 0.004, y, 0.008], ['#5a4a22', 0.008, 0.02, 0.02, X0 + 0.004, y, 0.01], ['#b8923f', 0.018, 0.02, 0.014, X1 + 0.008, y, 0.007], ['#e0c078', 0.01, 0.01, 0.02, X1 + 0.008, y, 0.01]])); board.add(posts);
  function paint() {
    const g = face.image.getContext('2d'), e = glow.image.getContext('2d'); g.fillStyle = '#2a2318'; g.fillRect(0, 0, CW, CH); for (let i = 0; i < 260; i++) { g.fillStyle = i % 3 ? 'rgba(90,72,44,0.25)' : 'rgba(0,0,0,0.25)'; g.fillRect((i * 37) % CW, (i * 53) % CH, 1 + i % 3, 1); } e.fillStyle = '#1a150c'; e.fillRect(0, 0, CW, CH);
    g.fillStyle = '#4a3e28'; g.fillRect(0, 0, CW, 1); g.fillRect(0, 0, 1, CH); g.fillStyle = '#0e0b07'; g.fillRect(0, CH - 1, CW, 1); g.fillRect(CW - 1, 0, 1, CH); pixelText(g, '220 V', CW / 2, 5, '#c89a24', { font: '3x5', align: 'center' }); pixelText(e, '220 V', CW / 2, 5, '#5a4410', { font: '3x5', align: 'center' });
    const mark = (k, x, y, on) => { for (const [q, c, d] of [[g, HUE[k][0], '#14100a'], [e, on, '#1a150c']]) { q.fillStyle = c; q.fillRect(x, y - 6, 13, 13); q.fillStyle = d; MARK[k].forEach((r, j) => [...r].forEach((s, i) => { if (s === '#') q.fillRect(x + 4 + i, y - 2 + j, 1, 1); })); q.fillRect(x + 1, y - 5, 11, 1); q.fillRect(x + 1, y + 5, 11, 1); q.fillRect(x + 1, y - 5, 1, 11); q.fillRect(x + 11, y - 5, 1, 11); } };
    YS.forEach((y0, i) => { const y = py(y0), r = S && S.w[order[i]], dimmed = (k) => '#' + new THREE.Color(HUE[k][1]).multiplyScalar(0.5).getHexString(); g.fillStyle = 'rgba(200,170,90,0.18)'; g.fillRect(px(X0) + 16, y, px(X1) - px(X0) - 18, 1);
      mark(i, px(X0) + 16, y - 5, dimmed(i)); mark(order[i], px(X1) + 7, y, dimmed(order[i])); const lit = r && r.on; for (const [q, c] of [[g, lit ? '#58c03a' : '#4a140c'], [e, lit ? '#58c03a' : S ? '#5a1008' : '#000000']]) { q.fillStyle = c; q.fillRect(CW - 5, y - 3, 3, 7); } });
    face.needsUpdate = glow.needsUpdate = true;
  }
  const ropes = HUE.map(([, hex], i) => { // a four-sided tube through N points and a bare end
    const geo = new THREE.BufferGeometry(), ix = []; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3)); for (let k = 0; k < N - 1; k++) for (let j = 0; j < 4; j++) { const a = k * 4 + j, b = k * 4 + (j + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); } geo.setIndex(ix); geo.computeVertexNormals();
    const m = mat({ color: hex, emissive: hex }); m.emissiveIntensity = 0.28; const mesh = new THREE.Mesh(geo, m), end = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.02, 0.007), mat({ color: 0xd08a4a, emissive: 0x7a4418 })); mesh.frustumCulled = false; board.add(mesh, end);
    const w = { i, mesh, end, m, p: [], q: [], len: REST, held: null, at: new THREE.Vector3(), on: false, spit: 1 }; for (let k = 0; k < N; k++) { w.p.push(new THREE.Vector3()); w.q.push(new THREE.Vector3()); } return w;
  });
  const arm = build([['#4a4e45', 0.014, 0.014, 0.34, -0.11, H / 2 + 0.12, 0.13, 0.95], ['#4a4e45', 0.014, 0.014, 0.34, 0.11, H / 2 + 0.12, 0.13, 0.95]].map((q) => { q[5] = H / 2 - 0.02 + 0.13; q[7] = -0.95; return q; })); arm.visible = false; box.add(arm);
  const sparkM = new THREE.MeshBasicMaterial({ color: 0xbfe0ff, fog: false }), bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.006, 0.006), sparkM, 40), M4 = new THREE.Matrix4(), B = Array.from({ length: 40 }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), t: 0 })); bits.frustumCulled = false; bits.visible = false; root.add(bits);
  let arc = 0;
  function sparks(at, n, k = 1) { let c = 0; for (const b of B) { if (b.t > 0) continue; b.t = 0.25 + Math.random() * 0.35; b.p.copy(at); b.v.set((Math.random() - 0.5) * 1.6, Math.random() * 1.5, 0.3 + Math.random() * 1.1).multiplyScalar(k); if (++c >= n) break; } bits.visible = true; }
  const mid = (out = v) => box.localToWorld(out.set(0, 0, DEEP)), post = (i, out = v) => out.set(X1 + 0.004, YS[i], 0.02), bw = (p, out) => board.localToWorld(out.copy(p));
  const slotOf = (k) => order.indexOf(k); // the terminal where wire k belongs

  function lay(w) { const a = v.set(X0 + 0.004, YS[w.i], 0.014); w.len = REST; w.held = null; w.p.forEach((p, k) => { p.set(a.x + 0.03 * (k / (N - 1)), a.y - REST * 0.6 * (k / (N - 1)), 0.014 + 0.012 * Math.sin(k)); w.q[k].copy(p); }); }
  function swing(w, dt) { // one step of the rope
    const root0 = v2.set(X0 + 0.004, YS[w.i], 0.014), fixed = w.on ? post(slotOf(w.i), v3) : w.held ? v3.copy(w.at) : null, want = fixed ? Math.max(REST, root0.distanceTo(fixed) * 1.08 + 0.006) : REST; w.len += (want - w.len) * Math.min(1, dt * (want > w.len ? 30 : 7)); const seg = w.len / (N - 1), h = Math.min(dt, 1 / 30);
    for (let k = 1; k < N; k++) { const p = w.p[k], q = w.q[k], x = p.x, y = p.y, z = p.z; p.x += (x - q.x) * 0.93; p.y += (y - q.y) * 0.93 - 3.4 * h * h; if (!fixed) p.x += 1.25 * h * h; /* (stiff: it sticks out) */ p.z += (z - q.z) * 0.9 - 0.6 * h * h; q.set(x, y, z); }
    for (let n = 0; n < 7; n++) { w.p[0].copy(root0); if (fixed) w.p[N - 1].copy(fixed); for (let k = 0; k < N - 1; k++) { const a = w.p[k], b = w.p[k + 1], d = v.copy(b).sub(a), l = d.length() || 1e-5, f = (l - seg) / l; if (k === 0) b.addScaledVector(d, -f); else if (fixed && k === N - 2) a.addScaledVector(d, f); else { a.addScaledVector(d, f / 2); b.addScaledVector(d, -f / 2); } } for (const p of w.p) if (p.z < FACE + 0.006) p.z = FACE + 0.006; }
    const A = w.mesh.geometry.attributes.position, R = 0.0052; for (let k = 0; k < N; k++) { const a = w.p[Math.max(0, k - 1)], b = w.p[Math.min(N - 1, k + 1)], d = v.copy(b).sub(a).normalize(), s = nrm.set(-d.y, d.x, 0); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); const u = v2.crossVectors(d, s), c = w.p[k]; for (let j = 0; j < 4; j++) { const e = j === 0 ? s : j === 1 ? u : j === 2 ? s : u, sg = j < 2 ? R : -R; A.setXYZ(k * 4 + j, c.x + e.x * sg, c.y + e.y * sg, c.z + e.z * sg); } }
    A.needsUpdate = true; w.mesh.geometry.computeVertexNormals(); const a = w.p[N - 2], b = w.p[N - 1]; w.end.position.copy(b); w.end.quaternion.setFromUnitVectors(v.set(0, 1, 0), v2.copy(b).sub(a).normalize());
  }
  /** Where a ray meets the board, a little above it. */
  function onBoard(ray, out) { nrm.set(0, 0, 1).transformDirection(board.matrixWorld); pl.setFromNormalAndCoplanarPoint(nrm, board.localToWorld(v.set(0, 0, 0.026))); const p = ray.intersectPlane(pl, out); return p ? board.worldToLocal(p) : null; }
  function take(w, side) { w.held = side; w.at.copy(w.p[N - 1]); sfx.clip(bw(w.at, v), false); haptics.play('pick', side === 'pc' ? 'both' : side); }
  function join(w) {
    w.on = true; w.held = null; paint(); const at = bw(post(slotOf(w.i), v), v3).clone(); sparks(at, 8, 0.7); sfx.clip(at, true); haptics.play('latch', 'both'); S.n = S.w.filter((q) => q.on).length; S.jolt = 0.4;
    if (S.n >= WIRES.n) { S.stage = 'done'; S.back = 0; hush(); sfx.go(); haptics.play('shutHard'); } else sfx.hum(mid(v2), S.n);
  }
  function short(w, i) { // the wrong one
    const at = bw(post(i, v), v3).clone(); w.held = null; S.t += WIRES.short; S.flash = 0.28; S.shorts++; arc = 1; sparks(at, 26, 1.5); sfx.zap(at); haptics.play('slip'); game.doorShake = 0.4; for (let k = 1; k < N; k++) { w.q[k].copy(w.p[k]).add(v.set(0.02, -0.004, -0.03).multiplyScalar(k / N)); } // it jumps out of your hand
  }
  /** Let go of it here: into a terminal, or back where it hangs. */
  function drop(w) { let best = -1, d0 = WIRES.snap; YS.forEach((_, i) => { if (S.w[order[i]].on) return; post(i, v); const d = Math.hypot(v.x - w.at.x, v.y - w.at.y); if (d < d0) { d0 = d; best = i; } }); if (best < 0) { w.held = null; return; } if (order[best] === w.i) join(w); else short(w, best); }
  function open() { if (!S || S.stage !== 'shut') return; S.stage = 'open'; S.near = true; lidV = 5; board.visible = true; sfx.hatch(mid(), 0.7); sfx.strain(mid(), 0.8); sparks(mid(), 14); arc = 0.7; haptics.play('latch', 'both'); hush(); if (S) S.told = 0; }

  const dieAt = [[0, 0.3], [0.08, 1], [0.2, 0.1], [0.3, 0.6], [0.42, 0]], LIGHT = [0, 0.07, 0.15, 0.24];
  paint(); ropes.forEach(lay);
  const K = {
    when: 'ride', ok: (e, i) => i >= 2, ready: () => riding(1.3),
    get stage() { return S && S.stage; }, get state() { return S; }, get order() { return order; },
    begin(e) {
      box.visible = true; // (whatever the night says: never a short without its panel)
      const r = makeRng((e.seed ^ 0x31f7) >>> 0); for (let i = 0; i < 4; i++) r(); do { order = [0, 1, 2, 3].map((k) => [r(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); } while (order.filter((k, i) => k === i).length > 1); // (never all straight across)
      S = { stage: 'shut', t: 0, knock: 0, n: 0, back: 0, flash: 0, jolt: 0, shorts: 0, near: false, told: 0, w: ropes, spit: 0.5 }; for (const w of ropes) { w.on = false; lay(w); } paint();
      sfx.stop(); sfx.blow(mid()); sfx.zap(mid()); sparks(mid(), 20); arc = 1; audio.setMoving(false); haptics.play('jam'); game.fearPulse = 0.45;
    },
    targets() { if (!S) return []; if (S.stage === 'shut') return [{ id: 'lid', p: mid(new THREE.Vector3()), r: 0.24 }]; if (S.stage !== 'open') return []; return S.w.filter((w) => !w.on && !w.held).map((w) => ({ id: 'w' + w.i, p: bw(w.p[N - 1], new THREE.Vector3()), r: 0.13 })); },
    act(id, side, held) { if (id === 'lid') { open(); return; } if (held && side) take(S.w[+id.slice(1)], side); },
    release(side) { const w = S && S.w.find((q) => q.held === side); if (w) drop(w); },
    // ---- a finger or the mouse. down: true when it is ours (a wire, or the board: then the view stays put)
    down(ray) {
      if (!S || S.stage !== 'open') return false; const p = onBoard(ray, v3); if (!p || p.x < -BW / 2 - 0.05 || p.x > BW / 2 + 0.05 || p.y > 0.05 || p.y < -BH - 0.05) { if (S.near) S.near = false; return false; } if (!S.near) { S.near = true; return true; }
      const at = p.clone(); let best = null, d0 = 0.06; for (const w of S.w) { if (w.on || w.held) continue; for (let k = 2; k < N; k++) { const d = Math.hypot(w.p[k].x - at.x, w.p[k].y - at.y) + (N - 1 - k) * 0.002; if (d < d0) { d0 = d; best = w; } } } if (best) { take(best, 'pc'); best.to = at; } return true;
    },
    move(ray) { const w = S && S.w.find((q) => q.held === 'pc'), p = w && onBoard(ray, v3); if (p) w.to = p.clone().set(clamp(p.x, -BW / 2, BW / 2), clamp(p.y, -BH, 0), 0.026); },
    up() { const w = S && S.w.find((q) => q.held === 'pc'); if (w) { if (w.to) w.at.copy(w.to); if (S.stage === 'open') drop(w); else w.held = null; } },
    /** Where the eyes go while you work on it (phone, PC), or null. */
    get lean() { if (!S || !S.near || S.stage !== 'open') return null; const c = board.localToWorld(new THREE.Vector3(0, -BH / 2, 0)), n = new THREE.Vector3(0, 0, 1).transformDirection(board.matrixWorld); return { p: c.clone().addScaledVector(n, 0.43), look: c }; },
    leave() { if (S) { K.up(); S.near = false; } },
    update(dt) {
      if (game.state !== 'descending') return true; S.t += dt; const done = S.stage === 'done'; lerpRate(dt, done && S.back > 0.7 ? 1 : 0, 3.5);
      if (!done) {
        let p = LIGHT[S.n]; if (S.t < 0.6) { p = 0; for (const [t0, k] of dieAt) if (S.t >= t0) p = k; } if (S.n && Math.sin(S.t * 31) * Math.sin(S.t * 7.3) > 0.72) p *= 0.3; if (S.jolt > 0) { S.jolt -= dt; p = Math.sin(S.jolt * 60) > 0 ? 0.7 : 0.05; } if (S.flash > 0) { S.flash -= dt; p = S.flash > 0.17 || S.flash < 0.07 ? 1 : 0; } game.setPower(p);
        if (S.stage === 'shut') { S.spit -= dt; if (S.spit <= 0) { S.spit = 0.5 + Math.random() * 0.9; sparks(box.localToWorld(v.set(-W / 2, -0.06, DEEP)), 5, 0.8); arc = 0.5; sfx.buzz(mid(), 0.8); }
          if (S.told === 0 && S.t > 0.9) { S.told = 1; ahead(tr('A SHORT! OPEN THE PANEL', '¡UN CORTO! ABRE EL PANEL')); } else if (S.told === 1 && S.t > 4) { S.told = 2; say(tr('UNDER THE BUTTONS', 'ABAJO DE LOS BOTONES'), box.localToWorld(v.set(0, 0.29, 0.1)), 0, 0.5); }
        } else if (S.told === 0 && tip > 0.8) { S.told = 1; S.toldT = S.t; say(tr('SAME COLOR, SAME MARK', 'MISMO COLOR, MISMA MARCA'), box.localToWorld(vr() ? v.set(-0.1, 0.52, 0.2) : v.set(0, 0.185, 0.09)), 0, vr() ? 0.5 : 0.3); } else if (S.told === 1 && (S.n > 0 || S.t - S.toldT > 5)) { S.told = 2; hush(); }
        if (S.knock < WIRES.knocks.length && S.t > WIRES.knocks[S.knock]) { S.knock++; const q = new THREE.Vector3(Math.random() - 0.5, 1.4, -1.15); audio.bang(q); game.doorShake = 0.25 + S.knock * 0.05; haptics.play('touch', 'both'); if (S.knock > 3) sfx.rattle(q); if (S.knock > 4) audio.heartbeat(0.8); }
        if (S.t > WIRES.late) { S.stage = 'late'; attack('Whatever lives in the shaft', 'You sat in the dark too long. Open the panel under the buttons and join each wire to its own color and mark.', new THREE.Vector3(0, 0, -0.8)); return true; }
        for (const w of S.w) if (w.held) {
          if (w.held === 'pc') { if (w.to) w.at.lerp(w.to, Math.min(1, dt * 26)); }
          else { const q = hands.palm(w.held, v); if (!q) { w.held = null; continue; } board.worldToLocal(q); q.z -= 0.035; w.at.set(clamp(q.x, -0.24, 0.24), clamp(q.y, -0.42, 0.12), clamp(q.z, 0.012, 0.3)); if (w.at.z < 0.05) for (let i = 0; i < 4; i++) { if (S.w[order[i]].on) continue; post(i, v); if (Math.hypot(v.x - w.at.x, v.y - w.at.y) < 0.032) { drop(w); break; } } } // (in the hand: it goes in when it touches)
        } else if (!w.on && S.stage === 'open') { w.spit -= dt; if (w.spit <= 0) { w.spit = 1.2 + Math.random() * 3; sparks(bw(w.p[N - 1], v), 2, 0.4); arc = Math.max(arc, 0.25); if (Math.random() < 0.5) sfx.buzz(mid(), 0.5); } }
      } else { S.back += dt; S.near = false; game.setPower(S.back < 0.15 ? 0.5 : S.back < 0.25 ? 0.1 : S.back < 0.5 ? 0.7 : S.back < 0.58 ? 0.3 : 1); if (S.back > 0.7 && S.back - dt <= 0.7) { audio.setMoving(true); lidV = -3; } if (S.back > 0.9 && ctx.events.rate > 0.97) return true; }
      return false;
    },
    end() { if (!S) return; if (game.power < 1 && !game.outage) game.setPower(1); for (const w of ropes) w.held = null; S = null; if (lidA > 0.02) lidV = -3; hush(); },
    reset(on) { S = null; box.visible = !!on; lidA = lidV = tip = arc = 0; for (const b of B) b.t = 0; bits.visible = false; pose(); },
    frame(dt) {
      clock += dt; if (!box.visible || (!S && lidA <= 0 && !bits.visible)) return;
      const openIt = S && S.stage === 'open'; if (openIt || lidA > 0) { lidV += (openIt ? 9 : -14) * dt; lidA += lidV * dt; if (lidA > 2.15) { lidA = 2.15; lidV *= -0.35; } if (lidA < 0) { lidA = 0; lidV = 0; sfx.shut(mid()); } } tip += ((openIt ? 1 : 0) - tip) * Math.min(1, dt * (openIt ? 5 : 9)); if (lidA <= 0 && !S) tip = 0;
      pose(); if (board.visible) for (const w of ropes) swing(w, dt || 1 / 90);
      arc = Math.max(0, arc - dt * 5); const flick = arc * (0.6 + 0.4 * Math.sin(clock * 90)); frontM.emissiveIntensity = S && S.stage === 'shut' ? 0.22 + 0.16 * Math.sin(S.t * 5) + flick : 0; boardM.emissiveIntensity = S ? 0.85 + flick * 0.5 : 0; for (const w of ropes) w.m.emissiveIntensity = S ? 0.3 + flick * 0.4 : 0; let any = false;
      B.forEach((b, i) => { if (b.t > 0) { b.t -= dt; b.v.y -= 6 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < 0.02) { b.p.y = 0.02; b.v.y *= -0.4; } any = true; } M4.makeScale(...(b.t > 0 ? [1, 1, 1].map((q) => q * Math.min(1, b.t * 5)) : [0, 0, 0])); M4.setPosition(b.p); bits.setMatrixAt(i, M4); }); bits.instanceMatrix.needsUpdate = true; bits.visible = any;
    },
    /** Tests: what a sensible player does: opens it, joins a wire every second and a half. */
    robot() { if (!S) return; if (S.stage === 'shut') { if (S.t > 1.5) open(); return; } if (S.stage === 'open' && tip > 0.8 && (S.botT = (S.botT || 0) + 1) % 90 === 0) { const w = S.w.find((q) => !q.on); if (w) { take(w, 'pc'); post(slotOf(w.i), v); w.to = w.at.clone().set(v.x, v.y, 0.026); K.up(); } } },
    board, post: (i) => bw(post(i, v), new THREE.Vector3()), slotOf,
  };
  function pose() { lid.rotation.y = lidA; board.visible = lidA > 0.05; const up = vr() ? tip : 0; board.rotation.x = -(TIP + up * 0.3) * tip; board.position.set(0, H / 2 - 0.02 + up * 0.27, DEEP - 0.018 + 0.03 * tip + up * 0.17); /* (headset: it comes out on its arm to where your hands are) */ arm.visible = up > 0.05; arm.scale.z = Math.max(0.05, up); box.updateMatrixWorld(true); }
  return K;
}
