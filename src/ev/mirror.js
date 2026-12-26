// NOT IN THE GAME ANY MORE (Josh did not like it): no night has it. The file stays because ghosts.js draws its people with the stand-ins made here.
// THE MIRROR: old, cracked, filthy, leaning out from the back wall over the fuse box. It tells the truth about who is aboard.
//
// NOTES
//   Picture   a planar reflection into a small texture (RT), drawn from scene.onBeforeRender: world matrices and the headset pose
//             are fresh there, nothing of the real frame has been drawn yet, and tests that only step the game pay nothing.
//             The virtual eye stands behind the wall and its frustum passes exactly through the mirror's four corners (near plane
//             = the glass), so the texture maps 1:1 onto the quad and nothing between the wall and the glass can get in.
//             The target passes for an XR target with sRGB output: same shader programs as the real picture, no recompiling.
//             One picture (from between the eyes) for both eyes: flat, but the glass is dirty and it is half the price.
//             Only when the glass is on screen, every 3rd frame (EVERY), every 2nd during the event. mirror.stats = last draw calls.
//   Hidden    everything in the scene that is not on the list in `pass` (menus, plates, HUD, beam, what hangs from the camera).
//             Lights always stay: their number is part of every shader.
//   Clues     per impostor (seeded, two impostors never share one): 'none' no reflection; 'still' it stands stiff, faces you and
//             smiles whatever the real one does; 'face' the head is turned right round to you with its real face.
//             From its first ride on, never at the doors. Turned on in a wink of the glass (which happens for ANYBODY who has
//             just settled in, so the wink says nothing). Poses are put on for the pass and taken off again.
//   Event     stutter -> "LOOK IN THE MIRROR" -> waits for your eyes (LOOK s at most) -> one of VARIANTS -> stutter, gone.
//             hand: it breathes on the glass, a palm slaps the inside of the glass and wipes the dirt off as it slides (the marks stay all night)
//             extra: one more person stands beside you in there, and turns its head
//             you: your own shape stops copying you and comes up to the glass
//             turn: everybody in there turns to look at you; nobody out here does
//             Never harmful. A bullet cracks the glass (up to 6, always works) and cuts the scare short.
import { GROW } from '../room.js';
import { makePlayer } from '../player.js';
import { look } from '../look.js';
import * as THREE from 'three';
import { mat, canvasTex, makeRng, finishTex } from '../psx.js';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { HUMANS } from '../visitors/registry.js';
import { makeCtx } from '../visitors/kit.js';
import { tr } from '../platform.js';

const W = 0.96, H = 0.58, TILT = 0.35, FOOT = 1.625; // metres; radians it leans out; height of the lower edge
const RW = 400, RH = 240, CW = 160, CH = 96, EVERY = 3, HITS = 6;
const LOOK = 5.5, HOLD = 0.1; // seconds it waits for you to turn round; ride speed meanwhile
const VARIANTS = ['hand', 'extra', 'you', 'turn'], LENGTH = { hand: 5.9, extra: 5, you: 5.2, turn: 4 };
export const CLUES = ['none', 'still', 'face'];
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));

export function create(ctx) {
  const { game, elev, hands, haptics, renderer, camera, scene, audio, root, build } = ctx;
  let on = false, t = 0, shown = 0;
  const v = new THREE.Vector3(), v2 = new THREE.Vector3(), eye = new THREE.Vector3(), eyeL = new THREE.Vector3(), M = new THREE.Matrix4(), fr = new THREE.Frustum(), ball = new THREE.Sphere();

  // ---------------------------------------------------------------- sounds
  const snd = (gain, f) => { if (!audio.ready) return; glass.getWorldPosition(v); f(audio.at(v, gain), audio.now); };
  const sfx = {
    creak: () => snd(0.8, (o, n) => { audio._tone(o, n, 0.7, { type: 'sawtooth', f: 210, f2: 170, vol: 0.05, a: 0.15 }); audio._noise(o, n, 0.6, { type: 'bandpass', f: 900, f2: 500, q: 6, a: 0.1, vol: 0.6 }); }),
    ringing: () => snd(0.7, (o, n) => { for (const f of [1870, 1883, 2790]) audio._tone(o, n, 2.6, { type: 'sine', f, f2: f * 0.985, vol: 0.05, a: 0.5 }); }), // a wet finger on the rim of a glass
    slap: () => snd(1.3, (o, n) => { audio._noise(o, n, 0.09, { f: 900, a: 0.001, vol: 1 }); audio._tone(o, n, 0.22, { type: 'triangle', f: 150, f2: 90, vol: 0.4, a: 0.002 }); audio._tone(o, n, 0.4, { f: 1240, vol: 0.05, a: 0.002 }); }),
    squeak: (k) => snd(0.55, (o, n) => { const f = 720 + k * 260; audio._tone(o, n, 0.24, { type: 'sawtooth', f, f2: f * 1.16, vol: 0.06, a: 0.05 }); audio._noise(o, n, 0.22, { type: 'bandpass', f: f * 2, q: 8, a: 0.04, vol: 0.5 }); }),
    breath: () => snd(1.1, (o, n) => audio._noise(o, n, 1.2, { type: 'bandpass', f: 520, f2: 1000, q: 1.4, a: 0.5, vol: 0.7 })),
    knock: () => snd(1.2, (o, n) => { audio._tone(o, n, 0.12, { type: 'triangle', f: 330, f2: 250, vol: 0.4, a: 0.001 }); audio._noise(o, n, 0.04, { type: 'bandpass', f: 1900, q: 2, a: 0.001, vol: 0.9 }); }),
    crack: () => snd(1.1, (o, n) => { audio._noise(o, n, 0.12, { type: 'highpass', f: 2600, a: 0.001, vol: 1 }); for (let i = 0; i < 9; i++) audio._tone(o, n + 0.03 + i * 0.045, 0.14, { f: 2300 + (i * 977 % 2600), vol: 0.09, a: 0.001 }); }),
  };

  // ---------------------------------------------------------------- the thing on the wall
  const hang = new THREE.Group(); hang.rotation.order = 'YXZ'; hang.position.set(0, FOOT, 0.985 + GROW); hang.rotation.set(TILT, Math.PI, 0); hang.visible = false; root.add(hang); // local +Z = out of the glass, +Y up along it
  const T = 0.028, frame = build([
    ['#2b2e26', W + 0.02, H + 0.02, 0.012, 0, H / 2, -0.012],
    ['#6b5638', W + 2 * T, T, 0.034, 0, -T / 2, 0.003], ['#7a6442', W + 2 * T, T, 0.034, 0, H + T / 2, 0.003], ['#6b5638', T, H, 0.034, -W / 2 - T / 2, H / 2, 0.003], ['#5d4a30', T, H, 0.034, W / 2 + T / 2, H / 2, 0.003],
    ['#3d3222', W, 0.006, 0.01, 0, 0.003, 0.004], ['#3d3222', W, 0.006, 0.01, 0, H - 0.003, 0.004], ['#3d3222', 0.006, H, 0.01, -W / 2 + 0.003, H / 2, 0.004], ['#3d3222', 0.006, H, 0.01, W / 2 - 0.003, H / 2, 0.004],
    // the iron that holds its top off the wall
    ...[-0.36, 0.36].flatMap((x) => [['#4a4e45', 0.026, 0.012, 0.24, x, H - 0.045, -0.115, -TILT], ['#4a4e45', 0.03, 0.07, 0.01, x, H - 0.03, -0.02]]),
    ...[[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([x, y]) => ['#8b9184', 0.012, 0.012, 0.006, x * (W / 2 + T / 2), y ? H + T / 2 : -T / 2, 0.022]),
  ]);
  hang.add(frame);

  // dirt: `base` keeps what is really on the glass; what is uploaded = base + a hand on the other side
  const base = document.createElement('canvas'); base.width = CW; base.height = CH; const bg = base.getContext('2d', { willReadFrequently: true });
  const dirt = canvasTex(CW, CH, () => {}); dirt.wrapS = dirt.wrapT = THREE.ClampToEdgeWrapping; dirt.userData.shared = true; const dg = dirt.image.getContext('2d');
  const upload = () => { dg.clearRect(0, 0, CW, CH); dg.drawImage(base, 0, 0); dirt.needsUpdate = true; };
  function filth(rng) { // grime thick in the corners, silver gone black at the edges, old wipes, runs, one crack
    const im = bg.createImageData(CW, CH), blob = Array.from({ length: 26 }, () => [rng() * CW, rng() * CH, 6 + rng() * 20, rng()]);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const X = x >> 1, Y = y >> 1, e = Math.min(x, CW - 1 - x, (CH - 1 - y) * 1.2, y * 1.3), n = ((X * 73 + Y * 151 + (X * Y) % 31 * 17) % 97) / 97;
      let a = 0.13 + 0.5 * Math.exp(-e / 9); for (const [bx, by, r, k] of blob) { const d = Math.hypot(x - bx, (y - by) * 1.3); if (d < r) a += 0.14 * k * (1 - d / r); }
      const gone = e < 7 + 5 * Math.sin(x * 0.11) * Math.cos(y * 0.17) && n > 0.45; // silver flaked off
      a = gone ? 0.86 : Math.floor((a + (n - 0.5) * 0.12) * 11) / 11; const c = gone ? [22, 20, 15] : n > 0.8 ? [92, 82, 58] : [74, 70, 52], i = (y * CW + x) * 4;
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255 * Math.max(0.05, Math.min(0.92, a));
    }
    bg.globalCompositeOperation = 'source-over'; bg.putImageData(im, 0, 0);
    for (let i = 0; i < 9; i++) { bg.fillStyle = `rgba(58,46,28,${0.25 + rng() * 0.3})`; bg.fillRect(Math.floor(rng() * CW), Math.floor(rng() * CH * 0.4), 1, 10 + Math.floor(rng() * 40)); }
    bg.globalCompositeOperation = 'destination-out'; // somebody once passed a sleeve over it
    for (let i = 0; i < 46; i++) { const u = i / 45; bg.fillStyle = 'rgba(0,0,0,0.13)'; bg.fillRect(Math.round(24 + u * 104), Math.round(52 - Math.sin(u * 3) * 16), 9, 15); }
    bg.globalCompositeOperation = 'source-over';
    const cx = rng() < 0.5 ? 0 : CW - 1; line(cx, 14 + rng() * 10, cx ? -1 : 1, 0.9, 50, rng); line(cx, 14, cx ? -1 : 1, 0.25, 26, rng);
  }
  function line(x, y, dx, dy, n, rng) { for (let i = 0; i < n && x >= 0 && x < CW && y >= 0 && y < CH; i++) { bg.fillStyle = 'rgba(16,15,11,0.9)'; bg.fillRect(x | 0, (y | 0) + 1, 1, 1); bg.fillStyle = 'rgba(176,178,150,0.75)'; bg.fillRect(x | 0, y | 0, 1, 1); x += dx; y += dy; if (rng() < 0.16) dy += (rng() - 0.5) * 0.7; } }

  const rt = new THREE.WebGLRenderTarget(RW, RH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true });
  rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8'; // holds screen colours as they are
  const hits = Array.from({ length: HITS }, () => new THREE.Vector3(0, 0, 0)); let nHits = 0;
  const U = { tex: { value: rt.texture }, dirt: { value: dirt }, light: { value: 1 }, wink: { value: 1 }, t: { value: 0 }, wave: { value: 1 }, hits: { value: hits } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 q; uniform sampler2D tex, dirt; uniform float light, wink, t, wave; uniform vec3 hits[${HITS}];
      float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      void main(){
        vec2 p = q, o = vec2(0.0); const vec2 S = vec2(${W.toFixed(3)}, ${H.toFixed(3)});
        o.x += (sin(q.y * 23.0 + sin(q.x * 7.0) * 1.7) * 0.0035 + sin(q.y * 9.0 + t * 0.7) * 0.0016) * wave; // old glass
        o.y += sin(q.x * 17.0 + q.y * 5.0) * 0.0035 * wave;
        float cut = smoothstep(-0.01, 0.01, q.y - 0.8 + q.x * 0.35); o += vec2(0.006, -0.008) * (1.0 - cut) * step(q.x, 0.4);
        for (int i = 0; i < ${HITS}; i++) if (hits[i].z > 0.0) { // every bullet leaves shards that point their own way
          vec2 d = (q - hits[i].xy) * S; float r = length(d), id = floor((atan(d.y, d.x) + 3.1416) * 1.75) + floor(r * 13.0) * 11.0 + float(i) * 37.0;
          o += (vec2(h(id), h(id + 5.0)) - 0.5) * 0.13 * exp(-r * 5.0);
        }
        p = clamp(p + o, 0.002, 0.998);
        vec3 c = texture2D(tex, vec2(1.0 - p.x, p.y)).rgb;
        c = c * vec3(0.9, 0.94, 0.78) + vec3(0.018, 0.02, 0.013) * light;
        c = floor(c * 40.0 + 0.5) / 40.0;
        vec4 g = texture2D(dirt, q);
        c = mix(c * wink, g.rgb * light, g.a);
        gl_FragColor = vec4(c, 1.0);
      }` }));
  glass.position.set(0, H / 2, 0); glass.name = 'mirror'; hang.add(glass);

  // ---------------------------------------------------------------- you in there (player.js)
  let P = null; const player = () => { if (P && P.version !== look.version) { const s = stand.get(P.object); if (s) unstand(s); P.dispose(); P = null; } return P || (P = makePlayer()); }, you = { position: new THREE.Vector3(), rotation: new THREE.Euler(), k: 0, tex: null }; // position: the eyes
  /** Head, hands and body where yours are (or, in the event, where it wants them). */
  function poseYou() {
    const p = player(), free = you2.on, w = {}; if (!free) for (const [q, side] of [['L', 'left'], ['R', 'right']]) { const s = hands.slots.find((n) => n.source && n.source.handedness === side && n.model && n.model.root.visible); if (s) w[q] = s.model.rig.fore.getWorldPosition(new THREE.Vector3()); } w.own = true;
    p.pose({ eye: you.position, yaw: you.rotation.y, look: free ? you.rotation.y : me.look, pitch: free ? 0 : me.pitch, hands: w, armed: !free && !!game.armed && !w.R, dt: 0 });
    if (free) { p.h.head.rotation.z = you.rotation.z * 1.5; p.object.updateMatrixWorld(true); }
    if (free && you2.k > 0.62 && !you.tex) you.tex = paint(p.h.face, 'still'); if (!free && you.tex) { you.tex.dispose(); you.tex = null; }
    show(p.object, p.h, you.tex);
    const G = shownNow[shownNow.length - 1].group; if (!G.userData.lit) { G.userData.lit = true; for (const m of G.children) if (m.material.isMeshLambertMaterial) m.material.color.setScalar(1.9); } // (you always know yourself in there)
  }
  const me = { yaw: 0, look: 0, pitch: 0 };

  // ---------------------------------------------------------------- what is wrong with whom
  let folk = new Map(), nImp = 0, wink = 1, winkT = 0, pending = [];
  const clueOf = (p) => { const d = folk.get(p); return d && d.live ? d.clue : null; };
  function paint(face, clue) { // its other face, on its own little canvas
    const c = document.createElement('canvas'); c.width = 32; c.height = 40; const g = c.getContext('2d'); g.drawImage(face.canvas, 0, 0);
    if (clue === 'face') game.wrongFace(g, 32, true);
    else { // much too wide a smile, eyes that never close
      const f = (s, ...r) => { g.fillStyle = s; g.fillRect(...r); };
      for (const x of [7, 19]) { f('#d8d0b4', x, 15, 6, 4); f('#14100c', x + 2, 16, 2, 2); f('#2a1a14', x, 14, 6, 1); }
      f('#1a0a08', 5, 27, 22, 1); f('#1a0a08', 4, 25, 1, 2); f('#1a0a08', 27, 25, 1, 2); f('#1a0a08', 6, 28, 20, 4); f('#1a0a08', 9, 32, 14, 1);
      for (let x = 7; x < 25; x += 2) { f('#cfc6a2', x, 28, 1, 2); f('#b9b08e', x + 1, 30, 1, x < 9 || x > 21 ? 1 : 2); }
    }
    return finishTex(new THREE.CanvasTexture(c));
  }
  function drop(d) { if (d.tex) { d.tex.dispose(); d.tex = null; } }
  function people(dt) {
    for (const [p, d] of folk) if (!game.passengers.includes(p)) { drop(d); folk.delete(p); }
    for (const s of stand.values()) if (s.o !== extra.o && !(P && s.o === P.object) && !(game.visitor && game.visitor.inst.object === s.o) && !game.passengers.some((p) => p.inst.object === s.o)) unstand(s);
    for (const p of game.passengers) {
      let d = folk.get(p);
      if (!d) { folk.set(p, d = { clue: null, live: false, want: false }); if (p.impostor && p.inst.h) { const r = makeRng((game.seed ^ 0x3171) >>> 0); for (let i = 0; i < 6; i++) r(); d.clue = CLUES[(Math.floor(r() * 3) + nImp++) % 3]; } }
      if (game.state === 'descending' && game.stateT > 0.8) d.rode = true; // (its own flag: p.floors only counts for impostors, and a wink at every stop gave the real ones away)
      const want = p.state === 'standing' && (p.floors >= 1 || !!d.rode) && !p.unmasked && !p.caught;
      if (want !== d.want) { d.want = want; if (!pending.includes(d)) pending.push(d); } // the same for everybody, impostor or not
    }
    // a wink of the glass; whatever changes in there changes while it is black
    if (pending.length && winkT <= 0) winkT = shown < 0.4 ? 0.34 : 0.21; // (nobody is looking: no show)
    if (winkT > 0) { const was = winkT; winkT -= dt; if (was > 0.2 && winkT <= 0.2) { for (const d of pending) d.live = d.want; pending = []; } wink = winkT <= 0 ? 1 : winkT > 0.2 ? smooth(0.2, 0.34, winkT) : 1 - smooth(0, 0.2, winkT) * 0.98; if (winkT > 0.2 && was <= 0.21) wink = 1; } else wink = 1;
    // nobody's head goes through the lower edge: a little less room at the back, under the mirror
    for (const p of game.passengers) { if (p.state === 'leaving') continue; const lim = 0.84 + GROW - 0.09 * (1 - smooth(0.5, 0.7, Math.abs(p.x))); if (p.z > lim) { p.z = lim; if (!p.inst.ownsTransform) p.inst.object.position.z = lim; } }
  }

  // ---------------------------------------------------------------- the reflection
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = true;
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), O = new THREE.Vector3(), basis = new THREE.Matrix4();
  const hiddenList = [], poses = [];
  const hide = (o) => { if (o.visible) { o.visible = false; hiddenList.push(o); } };
  const bend = (o) => { poses.push([o, o.rotation.clone(), o.position.clone()]); return o; };
  const stats = { calls: 0, passes: 0 };
  /** Where the glass is, and the eye on the other side of it. False when it can't be seen from here. */
  function aim() {
    glass.matrixWorld.extractBasis(X, Y, N); O.setFromMatrixPosition(glass.matrixWorld); camera.getWorldPosition(eye);
    v.subVectors(eye, O); const d = v.dot(N), ex = v.dot(X), ey = v.dot(Y); if (d < 0.02 || d > 2.6) return false; // (in the wall, or out in the courtyard)
    eyeL.copy(eye).addScaledVector(N, -2 * d); cam.position.copy(eyeL);
    basis.makeBasis(v.copy(X).negate(), Y, v2.copy(N).negate()); cam.quaternion.setFromRotationMatrix(basis);
    cam.near = d; cam.far = d + 9; cam.projectionMatrix.makePerspective(ex - W / 2, ex + W / 2, H / 2 - ey, -H / 2 - ey, cam.near, cam.far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return true;
  }
  const seenBy = (c) => { fr.setFromProjectionMatrix(M.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); ball.center.setFromMatrixPosition(glass.matrixWorld); ball.radius = 0.5; return fr.intersectsSphere(ball); };
  /** Turn a head to the eye that looks out of the glass. k: 0 as it is .. 1 all the way */
  function headTo(h, yaw, k = 1) {
    const o = bend(h.head); h.head.getWorldPosition(v2); const want = angle(Math.atan2(cam.position.x - v2.x, cam.position.z - v2.z) - yaw), pitch = -Math.atan2(cam.position.y - v2.y, Math.hypot(cam.position.x - v2.x, cam.position.z - v2.z));
    o.rotation.set(o.rotation.x * (1 - k) + pitch * 0.8 * k, o.rotation.y + angle(want - o.rotation.y) * k, o.rotation.z * (1 - k), 'YXZ');
  }
  // People are drawn through stand-ins: the 20-odd pieces of a body become 2 or 3 skinned meshes (the face, and the rest on
  // one small atlas) whose "bones" are the real pieces. Built once per person, again when what they wear or hold changes.
  const NIL = { matrixWorld: new THREE.Matrix4().makeScale(0, 0, 0) }, ONE = new THREE.Matrix4(), white = new THREE.Color(1, 1, 1), tint = new THREE.Color(), stand = new Map(), _s = new THREE.Vector3();
  const sizeOf = (m) => { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); return g.boundingSphere.radius * m.getWorldScale(_s).length() / 1.732; };
  const pieces = (o) => { const L = []; o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m.material && !Array.isArray(m.material) && m.geometry.attributes.position && !(m.material.transparent && m.material.blending !== THREE.NormalBlending)) L.push(m); }); return L; };
  function unstand(s) { stand.delete(s.o); if (s.atlas) s.atlas.dispose(); s.group.removeFromParent(); for (const m of s.group.children) { m.geometry.dispose(); m.material.dispose(); } s.skeleton.dispose(); }
  const AW = 128, AH = 256;
  /** Every little texture of a person on one canvas, with a white corner for what has none. Returns the place of each. */
  function atlasOf(L, face) {
    const at = new Map(), c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); at.set(null, [1, 1, 2, 2]);
    const maps = [...new Set(L.filter((m) => m !== face && fits(m)).map((m) => m.material.map).filter(Boolean))].sort((a, b) => b.image.height / (b.userData.fine || 1) - a.image.height / (a.userData.fine || 1)); let x = 4, y = 0, row = 0;
    for (const m of maps) { const k = m.userData.fine || 1, w = m.image.width / k, h = m.image.height / k; if (x + w > AW) { x = 0; y += Math.max(4, row); row = 0; } if (y + h > AH) continue; g.drawImage(m.image, x, y, w, h); at.set(m, [x, y, w, h]); x += w; row = Math.max(row, h); }
    const tex = finishTex(new THREE.CanvasTexture(c)); tex.userData.at = at; return tex;
  }
  const fits = (m) => { const a = m.material, t = a.map; if (!a.isMeshLambertMaterial || a.transparent || a.alphaTest || a.emissiveMap || (a.emissive && a.emissive.getHex())) return false; if (!t) return true; if (!t.image || t.image.width > 64 * (t.userData.fine || 1) || t.image.height > 64 * (t.userData.fine || 1) || t.repeat.x !== 1 || t.repeat.y !== 1) return false; const uv = m.geometry.attributes.uv; if (!uv) return false; for (let i = 0; i < uv.count; i++) if (uv.getX(i) < -0.1 || uv.getX(i) > 1.1 || uv.getY(i) < -0.1 || uv.getY(i) > 1.1) return false; return true; };
  function standIn(o, face) {
    const L = pieces(o); let s = stand.get(o); if (s && s.L.length === L.length && L.every((m, i) => m === s.L[i] && m.geometry === s.G[i])) return s;
    if (s) unstand(s);
    const atlas = atlasOf(L, face), at = atlas.userData.at, inAtlas = L.map((m) => m !== face && fits(m) && at.has(m.material.map || null));
    const by = new Map(), group = new THREE.Group(); group.matrixAutoUpdate = false;
    L.forEach((m, i) => { const a = m.material, k = inAtlas[i] ? 'atlas' + a.side : [a.map ? a.map.uuid : '', a.side, a.transparent, a.alphaTest, a.type, a.emissive ? a.emissive.getHex() : '', a.emissiveMap ? a.emissiveMap.uuid : ''].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(i); });
    const skeleton = new THREE.Skeleton(L.map(() => NIL), L.map(() => ONE));
    for (const list of by.values()) {
      const P = [], UV = [], C = [], I = [], src = L[list[0]].material, packed = inAtlas[list[0]];
      for (const i of list) {
        const m = L[i], g = m.geometry, p = g.attributes.position, uv = g.attributes.uv, c = m.material.vertexColors && g.attributes.color, x = g.index, n = x ? x.count : p.count, col = m.material.color || white, [ax, ay, aw, ah] = packed ? at.get(m.material.map || null) : [0, 0, 0, 0], one = (q) => Math.max(0.01, Math.min(0.99, q));
        for (let q = 0; q < n; q++) { const j = x ? x.getX(q) : q; P.push(p.getX(j), p.getY(j), p.getZ(j)); if (packed) UV.push((ax + (uv ? one(uv.getX(j)) : 0.5) * aw) / AW, 1 - (ay + (1 - (uv ? one(uv.getY(j)) : 0.5)) * ah) / AH); else UV.push(uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0); tint.copy(col); if (c) { tint.r *= c.getX(j); tint.g *= c.getY(j); tint.b *= c.getZ(j); } C.push(tint.r, tint.g, tint.b); I.push(i); }
      }
      const g = new THREE.BufferGeometry(), n = I.length, S = new Uint16Array(n * 4), Wt = new Float32Array(n * 4); for (let i = 0; i < n; i++) { S[i * 4] = I[i]; Wt[i * 4] = 1; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (packed || src.map || src.emissiveMap) g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(S, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4));
      const m = src.clone(); m.vertexColors = true; if (m.isMeshLambertMaterial) m.flatShading = true; /* (no normals in here) */ if (packed) m.map = atlas; if (m.color) m.color.set(0xffffff); const k = new THREE.SkinnedMesh(g, m); k.frustumCulled = false; k.matrixAutoUpdate = false; k.bind(skeleton, ONE); k.userData.src = packed ? null : src; group.add(k);
    }
    s = { o, L, G: L.map((m) => m.geometry), R: L.map(sizeOf), group, skeleton, atlas }; stand.set(o, s); return s;
  }
  /** Lowest thing the glass shows at depth z: legs under that are not drawn. */
  const floorAt = (z) => { v.copy(O).addScaledVector(Y, -H / 2).sub(cam.position); return cam.position.y + v.y * ((z - cam.position.z) / v.z); };
  /** Put somebody in the picture (instead of the real thing). faceTex: another face. */
  function show(o, h, faceTex = null) {
    const s = standIn(o, h && h.face.mesh), low = h ? floorAt(o.position.z) : -9, legs = h ? [low > 0.5 && [h.legL.shin, h.legL.foot, h.legR.shin, h.legR.foot], low > 0.92 && [h.legL.thigh, h.legR.thigh]].filter(Boolean).flat() : [];
    for (let i = 0; i < s.L.length; i++) { let vis = s.R[i] > 0.02 && !legs.includes(s.L[i]); for (let n = s.L[i]; vis && n && n !== o; n = n.parent) vis = n.visible; s.skeleton.bones[i] = vis ? s.L[i] : NIL; }
    for (const m of s.group.children) { const a = m.userData.src; if (!a) continue; m.visible = a.visible; if (h && a === h.face.mesh.material) m.material.map = faceTex || a.map; }
    hide(o); scene.add(s.group); shownNow.push(s);
  }
  const shownNow = [];
  function falsify(p, clue) {
    const o = p.inst.object, h = p.inst.h; if (clue === 'none') { hide(o); return; }
    const d = folk.get(p); if (!d.tex) d.tex = paint(h.face, clue);
    if (clue === 'still') {
      for (const j of [h.hips, h.torso, h.neck, h.head, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.legL.hip, h.legL.knee, h.legR.hip, h.legR.knee]) if (j) bend(j).rotation.set(0, 0, 0);
      h.armL.shoulder.rotation.z = -0.07; h.armR.shoulder.rotation.z = 0.07; bend(o).rotation.y = Math.atan2(cam.position.x - o.position.x, cam.position.z - o.position.z); o.updateMatrixWorld(true); headTo(h, o.rotation.y); h.head.rotation.z = 0.13;
    } else headTo(h, o.rotation.y);
    o.updateMatrixWorld(true); show(o, h, d.tex);
  }
  // what the cabin has that is too small (or see-through) to be worth a draw call in there
  let smallList = null;
  const small = () => smallList || (smallList = (() => { const L = []; elev.group.traverse((m) => { if (m.isMesh && (m.name === 'stains' || Array.isArray(m.material) || (m.material.transparent && m.name !== 'marks') || sizeOf(m) < 0.27 || m === elev.closeHit || m === elev.lightPanel)) L.push(m); }); return L; })());
  /** Of the hall only the big things: walls, floor, ceiling, its doors. */
  const halls = new WeakMap(), _bx = new THREE.Box3();
  function hall(c) { let L = halls.get(c); if (!L) { halls.set(c, L = []); for (const m of c.group.children) if (m.isMesh && m.geometry && m.geometry.attributes.position) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); _bx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).getSize(_s); if (m.material.transparent || _s.z < 1 || (_s.y < 0.15 && m.geometry.attributes.position.count > 24)) L.push(m); } } return L; }
  let since = 99, lastT = -9, busy = false;
  const mayShow = () => on && hang.visible && !['intro', 'jumpscare', 'gameover'].includes(game.state);
  function pass(outer) {
    if (busy || !mayShow()) return; since++;
    if (!seenBy(outer) || !aim()) { return; }
    seenAt = t; if (game.paused && stats.passes) return;
    if (since < (ev.stage ? 2 : EVERY) && Math.abs(t - lastT) < 0.12) return;
    since = 0; lastT = t; busy = true;
    // ---- who is in the picture
    const doors = game.doorT > 0.01 || (game.visitor && !game.visitor.entered && game.visitor.z > -2.2 && game.state !== 'descending'), keep = new Set([elev.group, camera.parent]);
    for (const p of game.passengers) keep.add(p.inst.object); for (const b of game.bodies) keep.add(b.inst.object);
    if (doors && game.corridor && game.floor !== 1) { keep.add(game.corridor.group); for (const o of hall(game.corridor)) hide(o); }
    for (const o of scene.children) if (!keep.has(o) && !o.isLight) hide(o);
    for (const o of camera.parent.children) if (!hands.slots.some((s) => s.grip === o || s.xrHand === o)) hide(o);
    hide(hang); if (you2.on) for (const s of hands.slots) { if (s.grip) hide(s.grip); if (s.xrHand) hide(s.xrHand); }
    for (const o of small()) hide(o); // buttons, notes, panes: nobody misses them in there
    for (const b of game.bodies) if (!b.rd || b.rd.mode === 'sim') hide(b.inst.object); // on the floor, under the edge
    poseYou(); if (extra.o) extra.o.visible = extra.on;
    // ---- what is wrong with them
    for (const p of game.passengers) { const c = clueOf(p); if (c) falsify(p, c); else { if (ev.turn > 0 && p.inst.h && p.state !== 'leaving') { headTo(p.inst.h, p.inst.object.rotation.y, ev.turn); p.inst.object.updateMatrixWorld(true); } show(p.inst.object, p.inst.h); } }
    if (doors && game.visitor && !game.visitor.entered && game.visitor.def.kind === 'human' && game.visitor.inst.h) show(game.visitor.inst.object, game.visitor.inst.h); // (exactly as they are: the glass never tells on whoever is at the doors)
    if (doors && game.doorT > 0.95) { hide(elev.doorL); hide(elev.doorR); }
    if (extra.on) { headTo(extra.h, extra.o.rotation.y, extra.k); extra.o.updateMatrixWorld(true); show(extra.o, extra.h); }
    // ---- draw, and leave the renderer exactly as it was
    const R = renderer, target = R.getRenderTarget(), face = R.getActiveCubeFace(), mip = R.getActiveMipmapLevel(), xr = R.xr.enabled, sh = R.shadowMap.autoUpdate, clear = R.autoClear, auto = R.info.autoReset, mw = scene.matrixWorldAutoUpdate, hook = scene.onBeforeRender, n0 = R.info.render.calls;
    try {
      R.xr.enabled = false; R.shadowMap.autoUpdate = false; R.autoClear = true; R.info.autoReset = false; scene.matrixWorldAutoUpdate = false; scene.onBeforeRender = () => {};
      R.setRenderTarget(rt); R.render(scene, cam);
    } finally {
      stats.calls = R.info.render.calls - n0; stats.passes++; if (auto) R.info.render.calls = n0;
      scene.onBeforeRender = hook; scene.matrixWorldAutoUpdate = mw; R.info.autoReset = auto; R.autoClear = clear; R.shadowMap.autoUpdate = sh; R.xr.enabled = xr; R.setRenderTarget(target, face, mip);
      for (const [o, r, p] of poses.reverse()) { o.rotation.copy(r); o.position.copy(p); } for (const s of shownNow) s.group.removeFromParent(); for (const o of hiddenList) o.visible = true;
      const touched = poses.length; poses.length = shownNow.length = hiddenList.length = 0; if (extra.o) extra.o.visible = false;
      if (touched) for (const p of game.passengers) if (clueOf(p) || ev.turn > 0) p.inst.object.updateMatrixWorld(true);
      busy = false;
    }
  }
  // the shaders of the stand-ins, compiled while the night card is up and kept: the first look must not stutter
  let warmFor = null; const kept = [];
  function warm() {
    const k = game.features && game.features.flashlight ? 'torch' : 'plain'; if (warmFor === k) return; warmFor = k;
    const inst = HUMANS[0].build(makeCtx(makeRng(7))), s = standIn(inst.object, inst.h && inst.h.face.mesh), was = renderer.getRenderTarget();
    try { renderer.setRenderTarget(rt); for (const o of [s.group, hang]) renderer.compile(o, camera, scene); } catch (e) { console.warn('mirror: warm up', e); } finally { renderer.setRenderTarget(was); }
    for (const m of s.group.children) { kept.push(m.material); m.material = m.material.clone(); } unstand(s); dispose(inst.object);
  }
  let seenAt = -9;
  const before = scene.onBeforeRender; scene.onBeforeRender = function (r, s, c, g) { before.call(scene, r, s, c, g); if (on && !busy) { if (game.state !== 'intro') warm(); pass(c); } };

  // ---------------------------------------------------------------- the event
  const ev = { stage: null, t: 0, turn: 0, v: null };
  const extra = { o: null, h: null, on: false, k: 0 }, you2 = { on: false, k: 0 }, hand = { on: false, n: 0 };
  const PW = 34, PH = 43; let handArt = null;
  /** A pale palm pressed flat against the other side. */
  const palmArt = () => handArt || (handArt = (() => {
    const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'), dot = (s, x, y, w = 1, h = 1) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
    // [x of the root, y of the tip, y of the root, lean, half width]
    const F = [[4, 9, 24, -2, 1.9], [10, 2, 23, -0.6, 2.1], [16, 0, 23, 0.7, 2.1], [22, 5, 24, 2.4, 1.9]], C = ['#4a4433', '#857d61', '#a39a7b', '#beb596'];
    const limb = (x0, y0, x1, y1, r) => { for (const [k, q] of [[0, 1], [1, 0]]) for (let i = 0; i <= 24; i++) { const u = i / 24, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, w = r + q - (Math.abs(u - 0.38) < 0.03 || Math.abs(u - 0.7) < 0.03 ? 0.5 : 0); dot(C[k], Math.round(x - w), Math.round(y - w), Math.round(w * 2), Math.round(w * 2)); } };
    limb(25, 34, 30, 24, 2.4);                                                                  // thumb
    for (let y = 22; y < 42; y++) { const e = Math.round(y < 25 ? 1 : y > 36 ? (y - 36) * 1.1 : 0); dot(C[0], 2 + e, y, 24 - 2 * e); dot(C[1], 3 + e, y, 22 - 2 * e); }
    for (const [x, t, b, l, r] of F) limb(x + 1 + l, t + 3, x + 1, b + 2, r);
    for (const [x, t, b, l] of F) { dot(C[3], Math.round(x + l), t + 3, 3, 4); dot(C[2], Math.round(x + l * 0.6), t + 10, 3, 3); } dot(C[3], 29, 23, 2, 4); // where the skin is flat on the glass
    dot(C[2], 4, 25, 20, 4); dot(C[3], 6, 26, 6, 2); dot(C[3], 15, 26, 7, 2); dot(C[2], 5, 34, 7, 5); dot(C[3], 6, 35, 4, 3); dot(C[2], 18, 32, 7, 6); dot(C[3], 20, 33, 4, 4);
    dot('#6a6249', 6, 31, 11, 1); dot('#6a6249', 16, 30, 6, 1); dot('#6a6249', 16, 32, 1, 7); dot('#5a1a12', 9, 29, 4, 1); return c;
  })());
  const stutter = (u) => (Math.sin(u * 71) > 0.2 || Math.sin(u * 27.3) > 0.75 ? 0.9 : 0.06);
  const aboard = () => game.passengers.filter((p) => p.state === 'standing');
  const looking = () => { camera.getWorldPosition(v); camera.getWorldDirection(v2); return O.setFromMatrixPosition(glass.matrixWorld).sub(v).normalize().dot(v2) > 0.8; };
  function freeExtra() {
    const o = extra.o, s = stand.get(o); if (s) unstand(s); extra.o = extra.h = null; extra.on = false; if (!o) return; o.removeFromParent();
    dispose(o);
  }
  function dispose(o) {
    o.traverse((n) => { if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); for (const m of [].concat(n.material || [])) { for (const k of ['map', 'emissiveMap', 'alphaMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } });
  }
  function makeExtra(rng) {
    const pool = HUMANS.filter((d) => !game.schedule.some((e) => e.def === d)), def = (pool.length ? pool : HUMANS)[Math.floor(rng() * (pool.length || HUMANS.length))];
    const inst = def.build(makeCtx(makeRng(Math.floor(rng() * 1e9)))); if (!inst.h) return false;
    // beside you, over your shoulder; where there is most room
    camera.getWorldPosition(v); let best = null;
    for (const [x, z] of [[-0.36, -0.5], [0.36, -0.5], [-0.3, -0.75], [0.3, -0.75], [0, -0.8]]) { const px = Math.max(-0.7, Math.min(0.7, v.x + x)), pz = Math.max(-0.75, v.z + z), room = Math.min(0.62, ...game.passengers.map((p) => Math.hypot(p.x - px, p.z - pz))); if (!best || room > best[2] + 0.02) best = [px, pz, room]; }
    extra.o = inst.object; extra.h = inst.h; extra.k = 0; extra.o.position.set(best[0], 0, best[1]); extra.o.rotation.y = Math.PI; extra.o.visible = false; scene.add(extra.o); // it stands like everybody else, facing the doors
    inst.h.face.frozen = true; inst.h.face.draw((g, w) => game.wrongFace(g, w, false)); return true;
  }
  function start(rng) {
    ev.t = 0; ev.beat = 0;
    if (ev.v === 'extra') extra.on = !!extra.o; else if (ev.v === 'hand') { hand.on = true; hand.x = 48 + Math.floor(rng() * 44); hand.y = -99; hand.drift = (rng() - 0.5) * 26; hand.mirror = rng() < 0.5; } else if (ev.v === 'you') { you2.on = true; you2.at = you.position.clone(); you2.yaw = me.yaw; you2.k = 0; }
  }
  /** Everything supernatural out of the glass (in the dark of a stutter). */
  function gone() { extra.on = false; you2.on = false; ev.turn = 0; you.rotation.z = 0; if (hand.on) { hand.on = false; upload(); } }
  function breath() { // it breathed on the glass first: something for the hand to wipe
    const cx = hand.x + PW / 2 + hand.drift * 0.4, cy = 50; for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) { const d = Math.hypot((x - cx) / 46, (y - cy) / 40), n = ((x * 73 + y * 151 + (x * y) % 31 * 17) % 97) / 97, a = Math.floor((1.15 - d) * 1.6 * 6 + n) / 6; if (a > 0) { bg.fillStyle = `rgba(112,116,96,${Math.min(0.11, a * 0.11)})`; bg.fillRect(x, y, 1, 1); } }
  }
  function wipe(x, y) { // what a hand takes off: four fingers and the heel, not evenly
    bg.globalCompositeOperation = 'destination-out';
    for (const [dx, w, a] of [[1, 4, 0.5], [8, 4, 0.75], [15, 4, 0.75], [23, 4, 0.45]]) { bg.fillStyle = `rgba(0,0,0,${a})`; bg.fillRect(x + (hand.mirror ? PW - dx - w : dx), y + 6, w, 3); }
    bg.fillStyle = 'rgba(0,0,0,0.6)'; bg.fillRect(x + (hand.mirror ? PW - 24 : 4), y + 34, 20, 3); bg.globalCompositeOperation = 'source-over';
  }
  function scare(dt) {
    const L = LENGTH[ev.v], q = ev.t; const beat = (at, f) => { if (q >= at && q - dt < at) f(); };
    if (ev.v === 'hand') {
      beat(0.05, () => sfx.breath());
      if (q < 1.25) { if (Math.floor(q * 7) !== ev.beat) { ev.beat = Math.floor(q * 7); breath(); upload(); } return false; }
      beat(1.25, () => { sfx.slap(); haptics.play('touch', 'both'); game.fearPulse = Math.max(game.fearPulse || 0, 0.2); hand.y = -99; });
      const m = smooth(2.3, 5.1, q), y = Math.round(4 + 46 * m), x = Math.round(hand.x + hand.drift * m);
      if (y !== hand.y) { for (let i = Math.max(4, hand.y); i <= y; i++) wipe(x, i); if (hand.y > 0 && y % 8 === 0) sfx.squeak(y / 50); hand.y = y;
        dg.clearRect(0, 0, CW, CH); dg.save(); if (hand.mirror) { dg.translate(x + PW, y); dg.scale(-1, 1); dg.drawImage(palmArt(), 0, 0); } else dg.drawImage(palmArt(), x, y); dg.restore(); dg.globalAlpha = 0.6; dg.drawImage(base, 0, 0); dg.globalAlpha = 1; dirt.needsUpdate = true; }
    } else if (ev.v === 'extra') { extra.k = smooth(1.4, 3.6, q); beat(1.5, () => audio.crack && audio.crack(glass.getWorldPosition(v))); beat(3.4, () => audio.whisper && audio.whisper(glass.getWorldPosition(v), 1.2)); }
    else if (ev.v === 'you') { you2.k = smooth(1, 3.7, q); beat(3.6, sfx.knock); beat(3.95, sfx.knock); beat(4.3, sfx.knock); }
    else { ev.turn = smooth(0.4, 1.5, q); beat(0.7, () => audio.crack && audio.crack(glass.getWorldPosition(v))); beat(2, () => audio.breath && audio.breath(glass.getWorldPosition(v))); }
    beat(L - 1.1, () => audio.heartbeat(0.7));
    return q >= L;
  }
  function placeYou(dt) {
    camera.getWorldPosition(v); camera.getWorldDirection(v2);
    if (!you2.on) { const want = Math.atan2(v2.x, v2.z); if (Math.hypot(v2.x, v2.z) > 0.2) me.yaw += angle(want - me.yaw) * Math.min(1, dt * 9); you.position.copy(v); you.rotation.y = me.yaw; me.look = want; me.pitch = -Math.asin(Math.max(-1, Math.min(1, v2.y))); return; }
    // on its own now: turns to the glass, walks up to it, leans in
    const k = you2.k, step = Math.sin(ev.t * 6) * 0.012 * Math.sin(Math.PI * k); aim(); you.position.set(you2.at.x * (1 - k), you2.at.y + (1.77 - you2.at.y) * k + step, you2.at.z + (0.7 - you2.at.z) * k);
    const to = Math.atan2(cam.position.x - you.position.x, cam.position.z - you.position.z); you.rotation.y = you2.yaw + angle(to - you2.yaw) * smooth(0, 0.35, k); you.rotation.z = 0.2 * smooth(0.5, 1, k);
  }

  // ---------------------------------------------------------------- a bullet
  function crack(u, y) {
    const rng = makeRng((nHits + 1) * 7703 + Math.floor(u * 997)), i = nHits < HITS ? nHits++ : Math.floor(rng() * HITS), x = u * CW, Yp = (1 - y) * CH; for (let q = 0; q < 4; q++) rng();
    hits[i].set(u, y, 1);
    const n = 8 + Math.floor(rng() * 4), a0 = rng() * 6; let last = null;
    for (let k = 0; k < n; k++) { const a = a0 + (k + rng() * 0.6) / n * Math.PI * 2, L = 14 + rng() * 44; line(x, Yp, Math.cos(a), Math.sin(a), L, rng);
      const p = [x + Math.cos(a) * 9, Yp + Math.sin(a) * 9]; if (last && rng() < 0.75) { const d = Math.hypot(p[0] - last[0], p[1] - last[1]) || 1; line(last[0], last[1], (p[0] - last[0]) / d, (p[1] - last[1]) / d, d, () => 1); } last = p;
      if (nHits >= 3 && k % 4 === 1) { bg.fillStyle = 'rgba(26,22,15,0.97)'; for (let r = 3; r < 13; r++) for (let w = -r * 0.3; w < r * 0.3; w++) bg.fillRect((x + Math.cos(a) * r - Math.sin(a) * w) | 0, (Yp + Math.sin(a) * r + Math.cos(a) * w) | 0, 1, 1); } } // from the third on, splinters are missing
    bg.fillStyle = 'rgba(12,11,8,1)'; bg.fillRect(x - 1.5 | 0, Yp - 1.5 | 0, 4, 4); bg.fillStyle = 'rgba(190,190,164,0.8)'; bg.fillRect(x - 2.5 | 0, Yp - 1 | 0, 1, 2); bg.fillRect(x | 0, Yp - 2.5 | 0, 2, 1);
    upload(); sfx.crack();
    if (ev.stage && ev.stage !== 'gone') { if (ev.stage === 'scare') audio.shriek(glass.getWorldPosition(v)); ev.stage = 'gone'; ev.t = 0; ctx.hush(); }
  }

  const K = {
    /** Somebody drawn as two or three skinned meshes, kept by whoever asks (ev/ghosts.js). o: posed by its owner, hidden, in the scene. */
    double(o, face) { const s = standIn(o, face); stand.delete(o); for (let i = 0; i < s.L.length; i++) { let vis = s.R[i] > 0.02; for (let n = s.L[i]; vis && n && n !== o; n = n.parent) vis = n.visible; s.skeleton.bones[i] = vis ? s.L[i] : NIL; } return { group: s.group, dispose() { unstand(s); } }; },
    /** The smile that is too wide, on a real face. */
    grin(face) { const t = paint(face, 'still'); face.draw((g, w, h) => g.drawImage(t.image, 0, 0, w, h)); t.dispose(); },
    get player() { return player(); }, poseYou,
    when: 'ride', stats, clueOf, ev, extra, you2, glass, rt, CLUES, VARIANTS, uniforms: U, get hits() { return nHits; }, force: null, // force: tests, a VARIANT
    /** Somebody must be able to be aboard; when there are impostors tonight, within a few rides of one getting in. */
    ok(e, i) {
      if (e.to <= 1) return false; if (i === 99) return true; if (i < 2) return false; const s = game.schedule, imp = s.map((q, k) => (q.impostor ? k : -1)).filter((k) => k >= 0 && k < s.length - 1);
      return imp.length ? imp.some((k) => i >= k && i <= k + 2) : s.slice(0, i + 1).some((q) => q.kind === 'human');
    },
    ready(e) {
      if (!ctx.riding(0.9)) return false; if (aboard().length) return true;
      if (!e.mirrorMoved) { e.mirrorMoved = true; const s = game.schedule, i = s.indexOf(e), n = s.find((q, k) => k > i && k < s.length - 1 && !q.event && q.to > 1); if (n && !game.devRun) { n.event = 'mirror'; e.event = null; } } // nobody aboard: on a later ride
      return false;
    },
    begin(e) {
      const rng = makeRng((e.seed ^ 0x91a7) >>> 0); for (let i = 0; i < 4; i++) rng(); ev.rng = rng; ev.stage = 'stutter'; ev.t = 0; ev.gaze = 0; ev.turn = 0; ev.told = 0;
      ev.v = K.force || VARIANTS[Math.floor(rng() * VARIANTS.length)]; if (ev.v === 'extra' && !makeExtra(rng)) ev.v = 'hand';
      audio.lightPop(); sfx.creak(); haptics.play('jam');
    },
    update(dt) {
      if (game.state !== 'descending') return true;
      ev.t += dt; ctx.lerpRate(dt, ev.stage === 'over' ? 1 : HOLD, 2.6);
      if (ev.stage === 'stutter') { game.cabin(stutter(game.t)); if (ev.t > 0.85) { ev.stage = 'look'; ev.t = 0; ctx.ahead(tr('LOOK IN THE MIRROR', 'MIRA EL ESPEJO')); sfx.ringing(); } }
      else if (ev.stage === 'look') {
        ev.gaze = looking() ? ev.gaze + dt : 0; game.cabin(0.72);
        if (ev.t > 2.4 && !ev.told) { ev.told = 1; ctx.hush(); if (!looking()) { ctx.ahead(tr('BEHIND YOU', 'ATRÁS DE TI')); sfx.creak(); } }
        if ((ev.gaze > 0.35 && ev.t > 0.8) || ev.t > LOOK) { ctx.hush(); ev.stage = 'scare'; start(ev.rng); }
      } else if (ev.stage === 'scare') { game.cabin(0.72 - 0.12 * Math.sin(ev.t * 3)); if (scare(dt)) { ev.stage = 'gone'; ev.t = 0; audio.lightPop(); } }
      else if (ev.stage === 'gone') { const k = ev.t < 0.12 ? 0.04 : stutter(game.t); game.cabin(k); if (ev.t > 0.06 && !ev.clean) { ev.clean = true; gone(); } if (ev.t > 0.7) { ev.stage = 'over'; ev.clean = false; } }
      else if (ctx.events.rate > 0.97) return true;
      return false;
    },
    end() { gone(); freeExtra(); ev.stage = null; ev.clean = false; if (game.state === 'descending') game.cabin(1); ctx.hush(); },
    reset(yes) {
      gone(); freeExtra(); for (const d of folk.values()) drop(d); folk.clear(); for (const s of stand.values()) unstand(s); smallList = null; pending = []; nImp = 0; winkT = 0; wink = 1; stats.passes = stats.calls = 0; since = 99; lastT = seenAt = -9; t = 0; ev.stage = null;
      on = !!yes; hang.visible = on; for (const q of hits) q.set(0, 0, 0); nHits = 0; if (on) { const r = makeRng((game.seed ^ 0x5d17) >>> 0); for (let i = 0; i < 4; i++) r(); filth(r); upload(); }
    },
    frame(dt) {
      if (!on) return; t += dt; shown = t - seenAt < 0.1 ? shown + dt : 0; people(dt); placeYou(dt); player().live(dt);
      U.t.value = t; U.wink.value = ev.stage === 'gone' && ev.t < 0.12 ? 0.05 : wink; U.wave.value = 1 + (ev.stage === 'scare' ? 0.7 : 0); U.light.value = 0.16 + 0.84 * Math.min(1.3, elev.light.intensity / 2.3);
    },
    /** A bullet that hit a wall: ours? */
    wall(hit) { if (on && hit.object === glass && hit.uv) crack(hit.uv.x, hit.uv.y); },
  };
  return K;
}
