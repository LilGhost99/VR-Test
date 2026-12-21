// DON'T LET IT IN — WebXR elevator horror. Entry point: renderer, input, game loop.
import * as THREE from 'three';
import { makeRng, PAL } from './psx.js';
import { audio } from './audio.js';
import { buildElevator } from './elevator.js';
import { buildCorridor, THEMES, COR } from './corridor.js';
import { buildPatio } from './patio.js';
import { createMenu } from './menu.js';
import { makeTextPanel } from './ui.js';
import { walkCycle, idlePose } from './humanoid.js';
import { MONSTERS, HUMANS } from './visitors/index.js';
import { makeCtx } from './visitors/kit.js';
import { createHands } from './hands.js';
import { loadProgress, setCurrentNight, completeNight, featuresForNight, nightInfo, clampNight } from './progress.js';
import { createNightCard } from './nightcard.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
let START_FLOOR = 20; // set from the menu's floors setting when a run starts

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * 0.4);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFramebufferScaleFactor(0.8);
renderer.domElement.id = 'game';
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
// dark grey-olive exponential fog swallows the far end of each corridor
scene.fog = new THREE.FogExp2(0x1a1c16, 0.085);
// dim hemisphere fill (olive-grey sky / dark brown bounce): nothing ever goes pure black
scene.add(new THREE.HemisphereLight(0x7a7d6c, 0x3b2c1f, 0.95));

const player = new THREE.Group(); // dolly
player.position.set(0, 0, 0.3);
scene.add(player);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 1.6, 0);
player.add(camera);

const elev = buildElevator();
scene.add(elev.group);
// shared pool of corridor lights (constant count keeps Quest from recompiling shaders)
const corridorLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(PAL.fluoro, 0, 9, 1.4); scene.add(l); return l; });
// light 0 is the fluorescent tube just outside the doors, in front of / above where visitors stop (z -1.75),
// so it rakes across their faces, noses and clothes instead of back-lighting them
const DOOR_LAMP = { x: 0, y: 2.55, z: -1.42 };

// red vignette sphere for hits
const vignette = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0x880000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, fog: false }));
vignette.renderOrder = 1000; camera.add(vignette);

const panel = makeTextPanel(1.3, 0.8);
panel.mesh.visible = false;
scene.add(panel.mesh);
const nightCard = createNightCard({ scene, camera, renderer });

// ---------------- input ----------------
const raycaster = new THREE.Raycaster();
const tmpM = new THREE.Matrix4();
const controllers = [];
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffaa66, transparent: true, opacity: 0.5 }));
  line.scale.z = 2; c.add(line);
  c.userData.line = line;
  c.addEventListener('selectstart', () => onSelect(c));
  c.addEventListener('connected', (e) => { c.userData.input = e.data; });
  player.add(c);
  controllers.push(c);
}
const hands = createHands(renderer, player);

function o3pos(o) { return o.getWorldPosition(new THREE.Vector3()).setY(1.5); }
function rayFrom(obj) {
  tmpM.identity().extractRotation(obj.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(obj.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
}
function hitsClose() { return raycaster.intersectObject(elev.closeHit, false).length > 0; }
function onSelect(src) {
  audio.init();
  if (src) rayFrom(src);
  if (menu.visible) { menu.select(raycaster); return; }
  if (hitsClose()) game.pressClose();
  else game.tryKick(raycaster);
}

// desktop / phone look controls
let yaw = 0, pitch = 0, dragging = false, moved = 0, lastX = 0, lastY = 0;
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('pointermove', (e) => {
  if (!dragging || renderer.xr.isPresenting) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  yaw -= dx * 0.004; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.004));
});
window.addEventListener('pointerup', (e) => {
  if (!dragging) return; dragging = false;
  if (moved < 8 && !renderer.xr.isPresenting) {
    audio.init();
    const ndc = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (menu.visible) menu.select(raycaster);
    else if (hitsClose()) game.pressClose();
    else game.tryKick(raycaster);
  }
});
const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Escape' || e.code === 'KeyP') { if (menu.visible && game.paused) menu.onAction('resume'); else game.pause(); }
  if ((e.code === 'Space' || e.code === 'KeyC') && !menu.visible) { audio.init(); game.pressClose(); }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting || !menu.visible) return;
  raycaster.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  menu.hover(raycaster);
});
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});

// ---------------- game ----------------
const PASSENGER_SPOTS = [[-0.62, 0.62], [0.62, 0.62], [-0.72, -0.05], [0.72, -0.05]];
const SPAWN_Z = -19, STOP_Z = -1.75, ENTER_Z = -0.95;
const DESCENT_TIME = 4.6;
const DOOR_FACE_Z = -1.105;   // outer face of the closed doors: nothing outside may cross it
const visBox = new THREE.Box3();
/** Shortest signed angle from a to b, always in [-PI, PI] (JS % keeps the sign, which made people spin the long way). */
/** Re-parent keeping the world transform, but store the result as a pure yaw. Object3D.attach() decomposes
 *  yaws past 90 deg into Euler (PI, y', PI); code that then only edits rotation.y walks people backwards. */
const _fq = new THREE.Quaternion(), _fv = new THREE.Vector3();
function attachUpright(parent, o) {
  o.getWorldQuaternion(_fq);
  _fv.set(0, 0, 1).applyQuaternion(_fq);
  const yaw = Math.atan2(_fv.x, _fv.z);
  parent.attach(o);
  o.rotation.set(0, yaw, 0); // our parents (scene, corridor groups) are never rotated
}
/** Free per-instance GPU resources of a removed character. Geometries cached by humanoid.js / face.js are
 *  marked userData.shared and stay; a disposed shared texture is simply re-uploaded if used again. */
function disposeObject(o) {
  if (!o) return;
  o.removeFromParent();
  o.traverse((n) => {
    if (n.geometry && !n.geometry.userData.shared) n.geometry.dispose(); // per-instance props / pieces
    const mats = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
    for (const m of mats) {
      for (const k of ['map', 'emissiveMap', 'alphaMap']) if (m[k] && !m[k].userData.shared) m[k].dispose();
      m.dispose();
    }
  });
}
function angDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
const camWorld = new THREE.Vector3();

const game = {
  state: 'intro', floor: START_FLOOR, t: 0, stateT: 0,
  corridor: null, visitor: null, schedule: [], passengers: [],
  stats: { saved: 0, leftBehind: 0, blocked: 0, humans: 0 },
  doorT: 0, doorTarget: 0, seed: (Date.now() & 0xffff) || 1,
  night: 1, features: featuresForNight(1), // set by start(); see progress.js

  setState(s) { this.state = s; this.stateT = 0; },

  showPanel(lines, opts) {
    panel.set(lines, opts);
    panel.mesh.visible = true;
    camera.getWorldPosition(camWorld);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    const flatDist = renderer.xr.isPresenting ? 1.1 : Math.max(1.1, 0.72 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect));
    panel.mesh.position.copy(camWorld).addScaledVector(dir, flatDist);
    panel.mesh.position.y = camWorld.y - 0.05;
    panel.mesh.lookAt(camWorld.x, panel.mesh.position.y, camWorld.z);
  },

  intro() {
    this.setState('intro');
    this.openMenu('title');
  },

  openMenu(screen, data) {
    panel.mesh.visible = false; nightCard.hide();
    menu.show(screen, { night: this.night, ...data });
    camera.getWorldPosition(camWorld);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    menu.place(camWorld.clone(), dir);
  },

  pause() {
    if (this.state === 'win' && this.exploring && !menu.visible) { this.openMenu('win', { stats: { ...this.stats }, floors: START_FLOOR }); return; }
    if (this.paused || ['intro', 'gameover', 'win', 'jumpscare'].includes(this.state)) return;
    this.paused = true; audio.setMoving(false); this.openMenu('pause');
  },

  buildSchedule() {
    const rng = makeRng(this.seed);
    const n = START_FLOOR - 1; // floors 20..2
    const kinds = [];
    const nH = Math.round(n * 0.42), nM = Math.round(n * 0.47);
    for (let i = 0; i < nH; i++) kinds.push('human');
    for (let i = 0; i < nM; i++) kinds.push('monster');
    while (kinds.length < n) kinds.push('empty');
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    // first floor is a human, second a monster (teach the rules)
    const fix = (idx, k) => { const j = kinds.indexOf(k, idx); if (j >= 0) [kinds[idx], kinds[j]] = [kinds[j], kinds[idx]]; };
    fix(0, 'human'); fix(1, 'monster');
    const usedM = new Set(), usedH = new Set();
    const themes = Object.keys(THEMES);
    this.schedule = kinds.map((k, i) => {
      const floor = START_FLOOR - i;
      let def = null;
      if (k === 'monster' && MONSTERS.length) {
        const want = Math.min(3, 1 + Math.floor((i / n) * 3) + (this.features.monsterBias || 0)); // difficulty ramps 1 -> 3 (later nights: tougher)
        let pool = MONSTERS.filter((m) => !usedM.has(m.id));
        if (!pool.length) { usedM.clear(); pool = MONSTERS.slice(); }
        pool.sort((a, b) => Math.abs(a.difficulty - want) - Math.abs(b.difficulty - want) || rng() - 0.5);
        const best = pool.filter((m) => Math.abs(m.difficulty - want) === Math.abs(pool[0].difficulty - want));
        def = best[Math.floor(rng() * best.length)]; usedM.add(def.id);
      } else if (k === 'human' && HUMANS.length) {
        let pool = HUMANS.filter((m) => !usedH.has(m.id));
        if (!pool.length) { usedH.clear(); pool = HUMANS.slice(); }
        def = pool[Math.floor(rng() * pool.length)]; usedH.add(def.id);
      }
      return { floor, kind: def ? k : 'empty', def, theme: themes[Math.floor(rng() * themes.length)], seed: Math.floor(rng() * 1e9) };
    });
    // impostors: a "human" that is not. Never the tutorial floors, and early enough to show its tells before the ground floor.
    const cand = this.schedule.filter((e, i) => i >= 2 && e.kind === 'human' && e.floor >= 7);
    const nImp = Math.min(cand.length, this.features.impostors || 0); // per night (progress.js)
    for (let i = 0; i < nImp; i++) { const e = cand.splice(Math.floor(rng() * cand.length), 1)[0]; e.impostor = true; }
  },

  makeCorridorFor(floor) {
    const entry = this.schedule.find((e) => e.floor === floor);
    const rng = makeRng(entry ? entry.seed : floor * 77);
    const themes = Object.keys(THEMES);
    const c = floor === 1 ? buildPatio(rng) : buildCorridor(entry ? entry.theme : themes[floor % themes.length], rng, { floor });
    c.floor = floor;
    scene.add(c.group);
    return c;
  },

  /** Wipe everything a run leaves behind (people, storeys, decals, flags, the player's position). */
  resetRun() {
    for (const p of this.passengers) disposeObject(p.inst.object);
    this.passengers = [];
    this.clearVisitor();
    if (this.scare) { disposeObject(this.scare.v.inst.object); this.scare = null; }
    if (this.nextCorridor) { this.nextCorridor.dispose(); this.nextCorridor = null; }
    if (this.corridor) this.corridor.group.position.y = 0;
    this.halfway = false; this.fearPulse = 0; this.doorShake = 0; this.entry = null; this.travel = 0;
    this.autoCloseAt = null; this.paused = false; this.exploring = false;
    elev.group.position.y = 0; elev.group.rotation.z = 0;
    elev.clearDecals(); elev.setLight(1); vignette.material.opacity = 0;
    audio.setDread(0); audio.setMoving(false); audio.cancelLater();
    player.position.set(0, 0, 0.3); player.rotation.set(0, 0, 0);
  },

  /** opts.night: play that night (tests / menu); otherwise the saved current night. */
  start(opts = {}) {
    START_FLOOR = menu.settings.floors || 20;
    menu.hide();
    this.night = clampNight(opts && opts.night != null ? opts.night : loadProgress().night);
    this.features = featuresForNight(this.night);
    setCurrentNight(this.night); // only sticks for unlocked nights
    this.resetRun();
    this.stats = { saved: 0, leftBehind: 0, blocked: 0, humans: 0, impostors: 0, kicked: 0 };
    this.glareUntil = 0;
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    this.buildSchedule();
    this.floor = START_FLOOR + 1;
    if (this.corridor) this.corridor.dispose();
    if (this.nextCorridor) { this.nextCorridor.dispose(); this.nextCorridor = null; }
    this.corridor = this.makeCorridorFor(this.floor);
    this.corridor.group.position.y = 0;
    panel.mesh.visible = false;
    elev.setLight(1);
    scene.fog.color.setHex(0x1a1c16);
    this.descend();
    // title card; a night that unlocks something holds the cabin a few seconds longer so it can be read
    const info = nightInfo(this.night);
    nightCard.show(info, info.intro.length ? 9 : 5.5);
    this.stateT = info.intro.length ? -4 : -1.2;
  },

  next() {
    if (this.state === 'intro' || this.state === 'gameover' || this.state === 'win') { audio.click(); this.start(); }
  },

  toTitle() {
    this.resetRun();
    this.doorTarget = 0; this.doorT = 0; elev.setDoor(0);
    this.intro();
  },

  descend() {
    this.autoCloseAt = null;
    for (const p of this.passengers) if (p.impostor && p.state !== 'leaving') p.floors++;
    this.setState('descending');
    this.doorTarget = 0;
    audio.setMoving(true);
    audio.thunk();
    audio.setDread(0.1);
    elev.setDisplay(this.floor > START_FLOOR ? START_FLOOR : this.floor, '▼');
    // build the storey below now; it slides up into place while the old one slides away
    if (this.nextCorridor) this.nextCorridor.dispose();
    this.nextCorridor = this.makeCorridorFor(this.floor - 1);
    this.nextCorridor.group.position.y = -COR.storey;
    this.travel = 0;
  },

  /** Returns the corridor whose lights/fog should be active right now. */
  activeCorridor() {
    if (this.state === 'descending' && this.nextCorridor && this.travel > COR.storey * 0.5) return this.nextCorridor;
    return this.corridor || this.nextCorridor;
  },

  updateDescent() {
    const T = DESCENT_TIME;
    const u = Math.max(0, Math.min(1, this.stateT / T)); // stateT < 0: held (night title card)
    const s = COR.storey * (0.5 - 0.5 * Math.cos(Math.PI * u)); // ease in / ease out
    const speed = Math.sin(Math.PI * u);
    this.travel = s;
    if (this.corridor) this.corridor.group.position.y = s;
    if (this.nextCorridor) this.nextCorridor.group.position.y = s - COR.storey;
    // rattling cabin, stronger at full speed
    // smooth low-frequency sway (per-frame random noise reads as glitching in a headset)
    elev.group.position.y = (Math.sin(this.t * 9.1) * 0.0012 + Math.sin(this.t * 3.7) * 0.0008) * (0.25 + speed);
    elev.group.rotation.z = Math.sin(this.t * 2.3) * 0.0007 * speed;
    if (this.stateT >= 0 && this.stateT < 0.25) elev.group.position.y -= Math.sin(this.stateT / 0.25 * Math.PI) * 0.006; // start jolt
    if (Math.random() < 0.008 * speed) elev.setLight(0.35); else elev.setLight(1);
    if (u > 0.5 && !this.halfway) { this.halfway = true; elev.setDisplay(this.floor - 1, '▼'); }
    if (u >= 1) {
      this.halfway = false;
      elev.group.position.y = 0; elev.group.rotation.z = 0;
      if (this.corridor) this.corridor.dispose();
      this.corridor = this.nextCorridor; this.nextCorridor = null;
      this.corridor.group.position.y = 0;
      this.arrive();
    }
  },

  arrive() {
    this.floor -= 1;
    this.travel = 0;
    elev.setDisplay(this.floor);
    audio.setMoving(false);
    audio.ding();
    audio.thunk();
    const entry = this.schedule.find((e) => e.floor === this.floor);
    if (!this.corridor || this.corridor.floor !== this.floor) {
      if (this.corridor) this.corridor.dispose();
      this.corridor = this.makeCorridorFor(this.floor);
    }
    this.corridor.group.position.y = 0;
    scene.fog.color.setHex(this.corridor.theme.fog);
    scene.background.setHex(this.corridor.theme.fog);
    this.clearVisitor();
    if (this.floor === 1) { this.setState('opening'); this.doorTarget = 1; audio.door(); return; }
    if (entry && entry.def) this.spawnVisitor(entry.def, entry.seed, entry.impostor);
    this.entry = entry;
    this.setState('opening');
    this.doorTarget = 1;
    audio.later(() => audio.door(), 600);
  },

  spawnVisitor(def, seed, impostor = false) {
    const rng = makeRng(seed);
    let inst;
    try { inst = def.build(makeCtx(rng)); } catch (err) { console.error('visitor build failed', def.id, err); return; }
    if (!inst || !inst.object) return;
    const v = {
      def, inst, rng, phase: 'approach', phaseT: 0, t: 0, z: SPAWN_Z, x: rng.range(-0.15, 0.15),
      walkPhase: 0, lastStep: 0, active: false, entered: false, impostor,
    };
    inst.object.position.set(v.x, 0, v.z);
    if (!inst.ownsTransform) inst.object.rotation.y = 0;
    this.corridor.group.add(inst.object); // rides up with this storey when the cabin leaves
    this.visitor = v;
    if (def.kind === 'human' && !impostor) this.stats.humans++;
    this.callPhase(v, 'approach');
  },

  clearVisitor() {
    if (this.visitor && !this.visitor.entered) disposeObject(this.visitor.inst.object);
    this.visitor = null;
  },

  callPhase(v, p) {
    v.phase = p; v.phaseT = 0;
    try { v.inst.onPhase && v.inst.onPhase(p, this.sInfo(v)); } catch (e) { console.error(e); }
  },

  sInfo(v) {
    camera.getWorldPosition(camWorld);
    const o = v.inst.object.position, S = this._s || (this._s = { player: new THREE.Vector3(), cam: camera });
    S.t = v.t; S.phase = v.phase; S.phaseT = v.phaseT; S.z = v.z; S.walkPhase = v.walkPhase; S.moving = v.moving;
    S.dist = Math.hypot(o.x - camWorld.x, o.z - camWorld.z); S.player.copy(camWorld);
    return S;
  },

  /** True while someone getting off is still inside the cabin or in the doorway. */
  leaverInDoorway() { return this.passengers.some((p) => p.state === 'leaving' && p.z > -1.4); },

  pressClose() {
    elev.pressAnim(1); setTimeout(() => elev.pressAnim(0), 150);
    if (this.paused || menuOpen()) return;
    const canClose = this.state === 'open' || (this.state === 'opening' && this.floor !== 1);
    if (!canClose || this.leaverInDoorway()) { audio.buzz(); return; }
    const vv = this.visitor;
    if (vv && vv.phase === 'enter' && vv.z > -1.5) { // too late: it's already in the doorway, the sensor keeps the door open
      audio.buzz(); this.doorShake = 0.25; return;
    }
    audio.click();
    this.setState('closing');
    this.doorTarget = 0;
    audio.door();
    const v = this.visitor;
    if (v && !v.entered) {
      if (v.def.kind === 'monster') this.stats.blocked++;
      else if (v.z > -9) this.stats.leftBehind++; // only counts if they got close enough to see you do it
      this.callPhase(v, 'rejected');
      v.slam = { t: 0, cool: 0.4 };
    }
  },

  updateVisitor(dt) {
    const v = this.visitor; if (!v) return;
    const inst = v.inst, o = inst.object;
    v.t += dt; v.phaseT += dt;
    const speed = inst.speed ?? 1.1;
    v.moving = false;
    if (v.phase === 'approach') {
      if (this.doorT > 0.5 || v.z > -12) { // starts walking once the doors open
        v.z = Math.min(STOP_Z, v.z + speed * dt); v.moving = true;
        if (v.z >= STOP_Z) this.callPhase(v, 'wait');
      }
    } else if (v.phase === 'wait') {
      if (v.phaseT > (inst.waitTime ?? 2.5) && this.state === 'open') this.callPhase(v, 'enter');
    } else if (v.phase === 'enter') {
      v.z = Math.min(ENTER_Z, v.z + 1.0 * dt); v.moving = true;
      if (v.z > -1.15 && this.state === 'open') {
        if (v.def.kind === 'monster') { this.jumpscare(); return; }
        if (v.z >= ENTER_Z) this.boardPassenger(v);
      }
    }
    if (!inst.ownsTransform) { o.position.z = v.z; o.position.x = v.x; }
    if (v.moving) {
      v.walkPhase += dt * speed * 5.2;
      const stepIdx = Math.floor(v.walkPhase / Math.PI);
      if (stepIdx !== v.lastStep) {
        v.lastStep = stepIdx;
        if (inst.step) inst.step(this.sInfo(v)); else audio.step(o.position, 0.4);
      }
    }
    if (inst.h && inst.gait !== 'custom') {
      if (v.moving) walkCycle(inst.h, v.walkPhase, 1); else idlePose(inst.h, v.t);
    }
    if (v.phase === 'rejected') this.updateRejected(v, dt);
    try { inst.update && inst.update(dt, this.sInfo(v)); } catch (e) { console.error(e); }
    this.doorCollide(v);
    // dread rises as things get close
    const s = this.sInfo(v);
    audio.setDread(Math.max(0.1, 1 - s.dist / 12) * (v.def.kind === 'monster' ? 1 : 0.4));
  },

  /** Closed (or closing) doors are solid: anything crossing the door's outer face is pushed back out and
   *  the push is kept (v.z moves too), so a body resting on the door doesn't bounce frame to frame. */
  doorCollide(v) {
    const blocking = !(this.doorT > 0.97 && this.state !== 'closing' && this.state !== 'descending');
    const o = v.inst.object;
    // early-out on the object's real position: some monsters place their own root (leaning, peeking)
    if (!blocking || o.position.z < DOOR_FACE_Z - 2.5) { v.contact = false; return false; }
    o.updateMatrixWorld(true);
    visBox.setFromObject(o);
    const over = visBox.max.z - DOOR_FACE_Z;
    if (over > 0) {
      o.position.z -= over;
      // keep the engine's z in step only when it actually drives the root (a pack that sets its own z would make v.z drift away)
      if (!v.inst.ownsTransform && Math.abs(v.z - (o.position.z + over)) < 0.01) v.z -= over;
    }
    v.contact = over > -0.035;
    return v.contact;
  },

  /** How this visitor treats a door shut in its face. */
  attackStyle(v) {
    if (v.def.kind !== 'monster') return 'human';
    if (v.def.doorAttack) return v.def.doorAttack;
    const id = v.def.id;
    if (['open-face', 'butcher', 'hollow', 'backwards'].includes(id)) return 'blood';   // already bleeding
    if (['crawler', 'spider-arms', 'tall-man', 'neck-snap', 'rider'].includes(id)) return 'scratch';
    return 'press'; // smiler, twins, stare, floater, backknees: stand at the glass, breathe, stare, tap
  },

  /** Door shut in its face. */
  updateRejected(v, dt) {
    const sl = v.slam; if (!sl) return;
    sl.t += dt; sl.cool -= dt;
    if (this.doorT > 0.35 || this.travel > 0.5) return; // wait for the doors; stop once the cabin is moving away
    const style = sl.style || (sl.style = this.attackStyle(v));
    const own = v.inst.ownsTransform;
    const h = v.inst.h, poseArms = h && v.inst.gait !== 'custom';

    if (style === 'human') {
      // walk up, knock a few times, then give up and walk away
      if (!sl.giveUp && sl.t > 6.5) sl.giveUp = true;
      if (sl.giveUp) {
        if (!own) {
          v.inst.object.rotation.y += (Math.PI - v.inst.object.rotation.y) * Math.min(1, dt * 3);
          if (sl.t > 7.2) { v.z -= 0.8 * dt; v.moving = true; }
        }
        return;
      }
      if (!v.contact && !own && v.z < DOOR_FACE_Z - 0.34) { v.z += 0.6 * dt; v.moving = true; return; }
      if (poseArms) { // knocking arm
        const k = Math.sin(sl.t * 9) > 0.3 ? 1 : 0;
        h.armR.shoulder.rotation.x = -1.35; h.armR.elbow.rotation.x = -0.9 - k * 0.35;
      }
      if (sl.cool <= 0) { sl.cool = 2.3 + Math.random(); this.doorImpact(v, 'knock'); }
      return;
    }
    if (style === 'press') {
      // creep up until the face almost touches the glass, then stay there breathing and staring
      if (!own && !v.contact) { v.z += 0.35 * dt; v.moving = true; }
      if (v.contact && sl.cool <= 0) {
        sl.cool = 1.6 + Math.random() * 1.2;
        this.doorImpact(v, Math.random() < 0.35 ? 'tap' : 'breathe');
      }
      return;
    }
    if (style === 'scratch') {
      if (!own && !v.contact) { v.z += 1.4 * dt; v.moving = true; }
      if (poseArms) { // claws up on the glass, raking down
        const r = Math.sin(sl.t * 5);
        h.armL.shoulder.rotation.x = -2.0 + r * 0.25; h.armR.shoulder.rotation.x = -2.0 - r * 0.25;
        h.armL.elbow.rotation.x = -0.5; h.armR.elbow.rotation.x = -0.5;
      }
      if (v.contact && sl.cool <= 0) { sl.cool = 0.9 + Math.random() * 0.8; this.doorImpact(v, 'scratch'); }
      return;
    }
    // 'blood' (and default): throw itself at the door, back off, again
    if (own) { if (sl.cool <= 0) { sl.cool = 1.4; this.doorImpact(v, 'slam'); } return; }
    if (sl.cool > 0) { v.z -= 0.35 * dt; return; }
    v.z += 3.2 * dt;
    if (poseArms) { h.armL.shoulder.rotation.x = h.armR.shoulder.rotation.x = -1.7; }
    if (v.contact) { this.doorImpact(v, 'slam'); sl.cool = 0.6 + Math.random() * 0.9; }
  },

  /** Where on the glass this visitor touches (head height, its x). */
  contactPoint(v) {
    const p = new THREE.Vector3();
    if (v.inst.h) v.inst.h.head.getWorldPosition(p); else { v.inst.object.getWorldPosition(p); p.y = 1.5; }
    return p;
  },

  doorImpact(v, kind) {
    const c = this.contactPoint(v);
    const p = new THREE.Vector3(c.x, c.y, DOOR_FACE_Z);
    const bleeds = this.attackStyle(v) === 'blood';
    if (kind === 'slam') {
      audio.bang(p); this.doorShake = 0.4; this.fearPulse = 1;
      if (bleeds && (!v.bled || Math.random() < 0.5)) { v.bled = true; elev.addDecal('blood', c.x, c.y - 0.05); }
      if (Math.random() < 0.4) elev.setLight(0.3);
    } else if (kind === 'scratch') {
      audio.scrape ? audio.scrape(p) : audio.crack(p);
      this.doorShake = 0.12; this.fearPulse = 0.7;
      if (Math.random() < 0.7) elev.addDecal('scratch', c.x, c.y - 0.1);
    } else if (kind === 'breathe') {
      audio.breath(p); elev.addDecal('fog', c.x, c.y - 0.04);
    } else if (kind === 'tap') {
      audio.knock(p, 1); this.doorShake = 0.05;
      if (Math.random() < 0.5) elev.addDecal('smudge', c.x, c.y);
    } else if (kind === 'knock') {
      audio.knock(p, 3); this.doorShake = 0.06;
    }
    try { v.inst.onPhase && v.inst.onPhase('slam', this.sInfo(v)); } catch (e) { /* optional hook */ }
  },

  boardPassenger(v) {
    v.entered = true;
    attachUpright(scene, v.inst.object);
    if (!v.impostor) this.stats.saved++;
    if (this.passengers.length >= PASSENGER_SPOTS.length) this.passengerLeave(this.passengers.find((q) => !q.impostor && q.state !== 'leaving') || this.passengers[0]); // the impostor never volunteers to get off
    const used = new Set(this.passengers.map((p) => p.spot));
    const spot = PASSENGER_SPOTS.findIndex((_, i) => !used.has(i));
    this.passengers.push({ inst: v.inst, spot, t: 0, x: v.inst.object.position.x, z: v.inst.object.position.z, state: 'walking', wp: 0, impostor: v.impostor, floors: 0 });
    this.callPhase(v, 'inside');
    this.visitor = null;
    // close automatically after someone boards
    this.autoCloseAt = this.t + 1.4; // game time, so pause freezes it
  },

  /** Little signs of life + fear reactions for people riding with you. */
  passengerLife(p, h, o, dt) {
    const f = p.fear || 0;
    camera.getWorldPosition(camWorld);
    // where to look: the threat when scared, otherwise now and then at the player
    p.lookT = (p.lookT || 0) - dt;
    if (p.lookT <= 0) { p.lookT = 2 + Math.random() * 4; p.lookAtPlayer = Math.random() < 0.45; p.lookOff = (Math.random() - 0.5) * 0.8; }
    let target = null;
    if (f > 0.2 && this.visitor) target = this.visitor.inst.object.position;
    else if (f > 0.2) target = new THREE.Vector3(0, 1.5, -1.1);
    else if (p.lookAtPlayer) target = camWorld;
    // you just shut the door on a person: everyone stares at you
    if (f <= 0.2 && this.visitor && this.visitor.def.kind === 'human' && this.visitor.phase === 'rejected' && this.doorT < 0.5) target = camWorld;
    if (this.glareUntil > this.t && !p.impostor) target = camWorld; // you threw a person out: they all stare
    if (p.impostor && p.floors >= 1) target = camWorld; // it never stops watching you
    let yawRel = p.lookOff * 0.5;
    if (target) {
      const ang = Math.atan2(target.x - o.position.x, target.z - o.position.z);
      yawRel = angDiff(o.rotation.y, ang);
    }
    if (f > 0.3 && !p.inst.ownsTransform) { // turn the whole body toward the threat
      o.rotation.y += Math.max(-dt * 3, Math.min(dt * 3, yawRel * 0.5));
      yawRel *= 0.5;
    }
    const neck = p.impostor && p.floors >= 2 ? 2.9 : 1.1; // a human neck stops at ~60 degrees; this one doesn't
    const before = p.headYaw || 0;
    p.headYaw = before + (Math.max(-neck, Math.min(neck, yawRel)) - before) * Math.min(1, dt * (neck > 2 ? 1.2 : 3));
    if (Math.abs(p.headYaw) > 1.5 && Math.abs(before) <= 1.5) audio.crack(o.position);
    h.head.rotation.y = p.headYaw;
    if (f > 0.05) {
      // arms up to protect the face, head pulled back, trembling
      const k = f;
      h.armL.shoulder.rotation.x += (-1.25 - h.armL.shoulder.rotation.x) * k;
      h.armR.shoulder.rotation.x += (-1.25 - h.armR.shoulder.rotation.x) * k;
      h.armL.elbow.rotation.x += (-1.6 - h.armL.elbow.rotation.x) * k;
      h.armR.elbow.rotation.x += (-1.6 - h.armR.elbow.rotation.x) * k;
      h.armL.shoulder.rotation.z = -0.25 * k; h.armR.shoulder.rotation.z = 0.25 * k;
      h.head.rotation.x = -0.15 * k + Math.sin(p.t * 37) * 0.02 * k;
      h.torso.rotation.z = Math.sin(p.t * 41) * 0.015 * k;
      h.torso.rotation.x = 0.12 * k; // hunched
      if (h.legL && h.legR) { h.legL.knee.rotation.x = 0.25 * k; h.legR.knee.rotation.x = 0.25 * k; h.hips.position.y = 0.95 - 0.04 * k; }
    } else {
      h.head.rotation.x = Math.sin(p.t * 0.6) * 0.04; // breathing / looking around
    }
  },

  passengerLeave(p) { p.state = 'leaving'; try { p.inst.onPhase && p.inst.onPhase('leaving', {}); } catch (e) { /* ignore */ } },

  updatePassengers(dt) {
    for (const p of this.passengers.slice()) {
      const o = p.inst.object, h = p.inst.h;
      p.t += dt;
      let tx, tz;
      // ---- fear: ONLY once the door has shut (it must not give the answer away while you're still deciding).
      // A monster you rejected throwing itself at the door terrifies them; a jumpscare does too.
      const v = this.visitor;
      let want = (this.fearPulse || 0);
      if (v && v.def.kind === 'monster' && v.phase === 'rejected' && this.doorT < 0.15) want = Math.max(want, 0.55);
      if (this.state === 'jumpscare') want = 1;
      if (p.impostor) want = 0; // tell: nothing frightens it
      const prevFear = p.fear || 0;
      p.fear = prevFear + (want - prevFear) * Math.min(1, dt * (want > prevFear ? 4 : 0.5));
      if (prevFear < 0.6 && p.fear >= 0.6 && (!p.gaspT || p.t - p.gaspT > 4)) { p.gaspT = p.t; audio.gasp ? audio.gasp(o.position) : audio.breath(o.position); }
      if (p.state === 'walking') { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      else if (p.state === 'leaving') {
        // out of the doors, then step aside to the wall and walk off along it (never through whoever is coming)
        const side = p.leaveSide || (p.leaveSide = (p.x < 0 ? -1 : 1));
        const endZ = this.state === 'win' ? -6.5 - (p.spot || 0) * 0.9 : -12; // on the ground floor they stop in the courtyard
        if (p.z > -1.25) { tx = 0; tz = -1.35; }
        else if (Math.abs(p.x) < 0.75 && p.z > -4) { tx = side * 0.85; tz = p.z - 0.6; }
        else { tx = this.state === 'win' && p.z < -4.5 ? side * (1.2 + (p.spot || 0) * 0.5) : side * 0.85; tz = endZ; }
      }
      else { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      const canMove = p.state !== 'leaving' || this.doorT > 0.8;
      if (d > 0.04 && canMove) {
        const sp = 0.9 * dt;
        p.x += (dx / d) * Math.min(sp, d); p.z += (dz / d) * Math.min(sp, d);
        if (!p.inst.ownsTransform) {
          const targetYaw = Math.atan2(dx, dz);
          o.rotation.y += angDiff(o.rotation.y, targetYaw) * Math.min(1, dt * 6);
        }
        p.wp += dt * 4.5;
        if (h && p.inst.gait !== 'custom') walkCycle(h, p.wp, 1);
      } else {
        if (p.state === 'walking') p.state = 'standing';
        if (p.state === 'standing' && !p.inst.ownsTransform) {
          const want = Math.PI; // face the doors like everyone else
          o.rotation.y += angDiff(o.rotation.y, want) * Math.min(1, dt * 3);
        }
        if (h && p.inst.gait !== 'custom') idlePose(h, p.t);
      }
      // backing away toward the rear wall when scared
      if (p.state === 'standing' && p.fear > 0.05 && !p.inst.ownsTransform) {
        const [sx, sz] = PASSENGER_SPOTS[p.spot];
        const backZ = Math.min(0.84, sz + 0.25 * p.fear);
        p.z += (backZ - p.z) * Math.min(1, dt * 2);
        p.x += (sx * (1 + 0.1 * p.fear) - p.x) * Math.min(1, dt * 2);
      }
      // personal space: never overlap another passenger or the player
      if (p.state !== 'leaving' || p.z > -1.2) {
        for (const q of this.passengers) {
          if (q === p || (q.state === 'leaving' && q.z < -1.2)) continue;
          const ex = p.x - q.x, ez = p.z - q.z, dd = Math.hypot(ex, ez) || 0.001;
          const room = (q.impostor && q.floors >= 3 && !p.impostor) ? 0.7 : 0.46; // the others edge away from it
          if (dd < room) { const k = (room - dd) * 0.5; p.x += (ex / dd) * k; p.z += (ez / dd) * k; }
        }
        camera.getWorldPosition(camWorld);
        const ex = p.x - camWorld.x, ez = p.z - camWorld.z, dd = Math.hypot(ex, ez) || 0.001;
        if (dd < 0.38) { const k = 0.38 - dd; p.x += (ex / dd) * k; p.z += (ez / dd) * k; }
        if (p.state !== 'leaving') { p.x = Math.max(-0.8, Math.min(0.8, p.x)); p.z = Math.max(-0.85, Math.min(0.84, p.z)); }
      }
      if (!p.inst.ownsTransform) { o.position.x = p.x; o.position.z = p.z; }
      // once out of the cabin they belong to that storey and ride away with it
      if (p.state === 'leaving' && p.z < -1.3 && this.corridor && o.parent !== this.corridor.group) attachUpright(this.corridor.group, o);
      if (p.state === 'leaving' && this.state !== 'win' && (p.z < -10 || (this.state === 'descending' && p.z < -1.3))) {
        this.passengers.splice(this.passengers.indexOf(p), 1);
        if (p.z < -10) disposeObject(o); // otherwise it rides away with its storey and is freed with it
      }
      try { p.inst.update && p.inst.update(dt, { t: p.t, phase: 'inside', phaseT: p.t, z: p.z, dist: 1, walkPhase: p.wp, moving: d > 0.04, player: camWorld, cam: camera }); } catch (e) { /* ignore */ }
      if (h && p.state === 'standing') this.passengerLife(p, h, o, dt);
      if (p.impostor) this.impostorTick(p, h, o, dt);
      if (p.unmasked) o.rotation.y = Math.atan2(camWorld.x - o.position.x, camWorld.z - o.position.z); // backs out, eyes on you
    }
  },

  /** The impostor's tells, worse every floor it rides with you. */
  impostorTick(p, h, o, dt) {
    if (!h || p.unmasked || p.state === 'leaving') return;
    const L = p.floors;
    if (L >= 1) h.face.frozen = true; // stops blinking
    if (L >= 2) {
      // twitches
      p.twT = (p.twT ?? 2) - dt;
      if (p.twT <= 0) { p.twT = 1.5 + Math.random() * (6 - L); p.twJ = 0.12; p.twA = (Math.random() - 0.5) * 0.9; }
      if (p.twJ > 0) { p.twJ -= dt; h.head.rotation.z = p.twA; h.armL.elbow.rotation.x -= 0.4; } else h.head.rotation.z *= 0.8;
      // whispers while you ride
      if (this.state === 'descending' && Math.random() < dt * 0.25) { const hp = new THREE.Vector3(); h.head.getWorldPosition(hp); audio.whisper(hp, 1.2); }
    }
    if (L >= 3) {
      // a wrong face for a frame or two, mostly when the light dips
      p.glT = (p.glT ?? 3) - dt;
      if (p.glT <= 0 && !p.glOn) { p.glOn = 0.09; h.face.draw((g, w) => this.wrongFace(g, w, false)); }
      if (p.glOn) { p.glOn -= dt; if (p.glOn <= 0) { p.glOn = 0; p.glT = 2.5 + Math.random() * 5; h.face.human(); } }
      // creeps toward you, only while you are not looking at it
      if (p.state === 'standing') {
        camera.getWorldPosition(camWorld); camera.getWorldQuaternion(_fq);
        const fwd = _fv.set(0, 0, -1).applyQuaternion(_fq);
        const dx = camWorld.x - p.x, dz = camWorld.z - p.z, d = Math.hypot(dx, dz) || 1;
        const seen = (-dx * fwd.x - dz * fwd.z) / d > 0.55;
        if (!seen && d > 0.5) { p.x += (dx / d) * dt * 0.12 * (L - 2); p.z += (dz / d) * dt * 0.12 * (L - 2); }
      }
    }
    // it stops pretending
    if (L >= 5 && this.state === 'descending' && this.stateT > 2.2) this.passengerAttack(p);
  },

  /** 32x40 face paint: black eyes, a mouth that opens too far. */
  wrongFace(g, w, open) {
    g.fillStyle = '#050403'; g.fillRect(w / 2 - 8, 15, 5, 4); g.fillRect(w / 2 + 3, 15, 5, 4);
    g.fillStyle = '#b8ae8e'; g.fillRect(w / 2 - 6, 16, 1, 1); g.fillRect(w / 2 + 5, 16, 1, 1);
    if (open) {
      g.fillStyle = '#0b0504'; g.fillRect(w / 2 - 4, 26, 8, 13);
      g.fillStyle = '#a89f7c'; for (let x = -4; x < 4; x += 2) { g.fillRect(w / 2 + x, 26, 1, 2); g.fillRect(w / 2 + x + 1, 37, 1, 2); }
    }
  },

  /** Point at someone riding with you (doors open) and pull the trigger: they're out. */
  tryKick(ray) {
    if (this.state !== 'open' || this.doorT < 0.95) return false;
    const list = this.passengers.filter((p) => p.state === 'standing' || p.state === 'walking');
    if (!list.length) return false;
    const hits = ray.intersectObjects(list.map((p) => p.inst.object), true);
    if (!hits.length || hits[0].distance > 4) return false;
    const p = list.find((q) => { let o = hits[0].object; while (o) { if (o === q.inst.object) return true; o = o.parent; } return false; });
    if (!p) return false;
    this.autoCloseAt = null;
    const h = p.inst.h;
    if (p.impostor) {
      p.unmasked = true; this.stats.impostors++;
      if (h) { h.face.locked = true; h.face.draw((g, w) => this.wrongFace(g, w, true)); h.head.rotation.z = 0.35; }
      const hp = o3pos(p.inst.object);
      audio.sting(); audio.growl(hp, 1.6); audio.later(() => audio.scrape(hp), 500);
      this.fearPulse = 0.9;
    } else {
      this.stats.kicked++;
      this.glareUntil = this.t + 6;
      audio.breath(o3pos(p.inst.object));
    }
    this.passengerLeave(p);
    this.autoCloseAt = this.t + 3.5;
    return true;
  },

  /** The impostor you kept drops the act. */
  passengerAttack(p) {
    this.passengers.splice(this.passengers.indexOf(p), 1);
    const h = p.inst.h;
    if (h) { h.face.locked = true; h.face.draw((g, w) => this.wrongFace(g, w, true)); }
    if (this.visitor && !this.visitor.entered) this.clearVisitor();
    const base = p.inst; const def = { name: 'The passenger', hint: 'It rode with you. It never blinked, never flinched, and its head turned too far.' };
    this.visitor = { def, inst: base, rng: makeRng(1), phase: 'inside', phaseT: 0, t: 0, z: p.z, x: p.x, walkPhase: 0, entered: true };
    this.jumpscare();
  },

  jumpscare() {
    const v = this.visitor;
    this.setState('jumpscare');
    v.entered = true;
    attachUpright(scene, v.inst.object);
    this.callPhase(v, 'jumpscare');
    audio.screech();
    audio.setDread(1);
    this.scare = { v, t: 0 };
  },

  updateJumpscare(dt) {
    const sc = this.scare; if (!sc) return;
    sc.t += dt;
    const o = sc.v.inst.object;
    camera.getWorldPosition(camWorld);
    camera.getWorldQuaternion(_fq);
    const fwd = _fv.set(0, 0, -1).applyQuaternion(_fq); fwd.y = 0; fwd.normalize();
    let dist = Math.max(0.5, 1.1 - sc.t * 2.5);
    // keep it inside the cabin even if the player is facing a wall
    for (let i = 0; i < 12; i++) {
      const x = camWorld.x + fwd.x * dist, z = camWorld.z + fwd.z * dist;
      if (Math.abs(x) <= 0.8 && z >= -0.95 && z <= 0.88) break;
      dist = Math.max(0.3, dist - 0.08);
    }
    o.position.copy(camWorld).addScaledVector(fwd, dist);
    o.position.y = 0;
    o.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0);
    o.updateMatrixWorld(true);
    // put its head at eye level
    let headY = 1.55;
    if (sc.v.inst.h) { const hp = new THREE.Vector3(); sc.v.inst.h.head.getWorldPosition(hp); headY = hp.y + 0.12; }
    o.position.y = camWorld.y - headY + (Math.random() - 0.5) * 0.03;
    o.position.x += (Math.random() - 0.5) * 0.03;
    if (sc.v.inst.h) { sc.v.inst.h.head.rotation.z = (Math.random() - 0.5) * 0.3; }
    try { sc.v.inst.update && sc.v.inst.update(dt, this.sInfo(sc.v)); } catch (e) { /* ignore */ }
    vignette.material.opacity = Math.min(0.3, sc.t * 1.5) * (0.6 + Math.random() * 0.4);
    elev.setLight(sc.t > 1.3 ? 0.15 : (Math.random() < 0.3 ? 0.55 : 1.3));
    if (sc.t > 1.6) {
      disposeObject(o);
      vignette.material.opacity = 0;
      elev.setLight(0.05);
      this.scare = null;
      this.setState('gameover');
      audio.setDread(0.3);
      const d = sc.v.def;
      this.openMenu('gameover', { floor: this.floor, name: d.name || 'It', hint: d.hint || 'It was not human.', stats: { ...this.stats } });
    }
  },

  win() {
    this.setState('win');
    completeNight(this.night); // unlocks + saves night N+1 (game over keeps the same night)
    audio.setDread(0);
    // everyone who rode down with you walks out into the night first
    for (const p of this.passengers) if (p.state !== 'leaving') this.passengerLeave(p);
    this.openMenu('win', { stats: { ...this.stats }, floors: START_FLOOR });
  },

  applyCorridorLights() {
    const c = this.activeCorridor();
    if (!c) return;
    for (let i = 0; i < corridorLights.length; i++) {
      const L = corridorLights[i], sp = c.lightSpecs[i];
      if (!sp) { L.intensity = 0; continue; }
      if (i === 0 && !c.theme.outdoor) L.position.set(DOOR_LAMP.x, DOOR_LAMP.y + c.group.position.y, DOOR_LAMP.z);
      else L.position.set(sp.x, sp.y + c.group.position.y, sp.z);
      L.color.setHex(sp.color); L.intensity = sp.base * sp.k;
    }
    if (c !== this.fogFrom) { this.fogFrom = c; scene.fog.color.setHex(c.theme.fog); scene.background.setHex(c.theme.fog); }
  },

  update(dt) {
    this.dtLast = dt;
    audio.tickLater(dt); // game-time sound timers (not called while paused)
    this.t += dt; this.stateT += dt;
    // doors
    const ds = dt / 1.3;
    if (this.doorT < this.doorTarget) this.doorT = Math.min(this.doorTarget, this.doorT + ds);
    else if (this.doorT > this.doorTarget) this.doorT = Math.max(this.doorTarget, this.doorT - ds);
    elev.setDoor(this.doorT);
    elev.updateDecals(dt);
    nightCard.update(dt);
    this.fearPulse = Math.max(0, (this.fearPulse || 0) - dt * 0.4);
    if (this.doorShake > 0) {
      this.doorShake = Math.max(0, this.doorShake - dt);
      const a = this.doorShake * 0.02;
      elev.doorL.position.x += (Math.random() - 0.5) * a; elev.doorR.position.x += (Math.random() - 0.5) * a;
      elev.doorL.position.z = elev.doorR.position.z = -1.065 + Math.random() * a * 0.5;
    } else elev.doorL.position.z = elev.doorR.position.z = -1.065;

    switch (this.state) {
      case 'descending': this.updateDescent(); break;
      case 'opening':
        if (this.doorT >= 1) {
          if (this.floor === 1) {
            const imp = this.passengers.find((p) => p.impostor && p.state !== 'leaving');
            if (imp) { this.passengerAttack(imp); break; }
            this.win(); break;
          }
          this.setState('open');
        }
        break;
      case 'open':
        if (this.autoCloseAt != null && this.t >= this.autoCloseAt && !this.leaverInDoorway()) {
          this.autoCloseAt = null; this.setState('closing'); this.doorTarget = 0; audio.door(); break;
        }
        // empty floors and visitors who never reach the door: doors close by themselves
        if (!this.visitor && this.autoCloseAt == null && this.stateT > 9 && !this.leaverInDoorway()) { this.setState('closing'); this.doorTarget = 0; audio.door(); }
        break;
      case 'closing':
        if (this.doorT <= 0) {
          if (this.visitor && !this.visitor.entered) {
            // rejected visitor stays pressed to the glass until the cabin leaves
          }
          const angry = this.visitor && this.visitor.phase === 'rejected' && this.visitor.def.kind === 'monster';
          if (this.stateT > (angry ? 3.2 : 1.8)) this.descend();
        }
        break;
      case 'jumpscare': this.updateJumpscare(dt); break;
    }
    if (this.state !== 'jumpscare') this.updateVisitor(dt);
    this.updatePassengers(dt);
    if (this.corridor) this.corridor.update(dt);
    if (this.nextCorridor) this.nextCorridor.update(dt);
    this.applyCorridorLights();
    // passengers leave on arrival if crowded
    if (this.state === 'open' && this.stateT < dt * 1.5 && this.passengers.length >= 3) {
      const p = this.passengers.find((q) => q.state === 'standing' && !q.impostor); if (p) this.passengerLeave(p);
    }
  },
};
window.GAME = game;

const menu = createMenu({ scene, camera, audio, renderer });
menu.onAction = (action, value) => {
  audio.click();
  if (action === 'start') game.start(value || {});           // value: { night } (title: continue / new game / night select)
  else if (action === 'restart') game.start({ night: game.night }); // try again = same night
  else if (action === 'nextnight') game.start({ night: game.night + 1 });
  else if (action === 'resume') { menu.hide(); game.paused = false; if (game.state === 'descending') audio.setMoving(true); }
  else if (action === 'title') game.toTitle();
  else if (action === 'explore') { menu.hide(); game.exploring = true; } // walk out into the courtyard; B/Y brings the menu back
  else if (action === 'exitvr') { const sess = renderer.xr.getSession(); if (sess) sess.end(); }
};

// Build every character + corridor once and compile their shaders up front, so nothing stalls mid-game
// the first time a new kind of character or material appears.
function menuOpen() { return menu.visible; }
let warmed = false;
function warmup() {
  if (warmed) return; warmed = true;
  const tmp = new THREE.Group(); tmp.position.set(0, -60, 0); scene.add(tmp);
  // also every material variant that only shows up mid-game: door decals, hands, the menu
  for (const k of ['blood', 'scratch', 'fog', 'smudge']) elev.addDecal(k, 0.2, 1.5);
  try { tmp.add(hands._build('right').root); } catch (e) { /* ignore */ }
  const menuWasOpen = menu.visible; if (!menuWasOpen) menu.show('title');
  for (const def of [...MONSTERS, ...HUMANS]) {
    try { const inst = def.build(makeCtx(makeRng(7))); if (inst && inst.object) tmp.add(inst.object); } catch (e) { /* ignore */ }
  }
  for (const th of Object.keys(THEMES)) { const c = buildCorridor(th, makeRng(3), { floor: 5 }); tmp.add(c.group); }
  tmp.add(buildPatio(makeRng(4)).group);
  try { renderer.compile(scene, camera); } catch (e) { console.warn('warmup compile failed', e); }
  elev.clearDecals();
  if (!menuWasOpen) menu.hide();
  tmp.traverse((n) => { if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => m.dispose()); });
  tmp.removeFromParent();
}
// warm up while the page is idle on the landing screen, not when the headset session starts
setTimeout(() => { try { warmup(); } catch (e) { console.warn(e); } }, 300);

// ---------------- hover + poke ----------------
const pokePos = new THREE.Vector3(), btnPos = new THREE.Vector3();
let pokeCooldown = 0;
// ---- walking around inside the cabin ----
const CAB_LIMIT = { x: 0.78, zMin: -0.82, zMax: 0.82 };
const _mvF = new THREE.Vector3(), _mvR = new THREE.Vector3();
const headW = new THREE.Vector3();
let snapReady = true, pauseHeld = false;
function clampPlayer() {
  camera.getWorldPosition(headW);
  if (game.exploring) { // out of the cabin, through the passage, into the courtyard (no further than the gate)
    const inPassage = headW.z > -4.4;
    const lim = headW.z > -1.0 ? 0.78 : inPassage ? 1.1 : 4.0;
    const dx = Math.max(-lim, Math.min(lim, headW.x)) - headW.x;
    const dz = Math.max(-17.5, Math.min(0.82, headW.z)) - headW.z;
    player.position.x += dx; player.position.z += dz;
    return;
  }
  const dx = Math.max(-CAB_LIMIT.x, Math.min(CAB_LIMIT.x, headW.x)) - headW.x;
  const dz = Math.max(CAB_LIMIT.zMin, Math.min(CAB_LIMIT.zMax, headW.z)) - headW.z;
  player.position.x += dx; player.position.z += dz;
}
function movePlayer(ax, ay, dt) { // ax/ay: -1..1 stick (y forward = -1)
  if (Math.abs(ax) < 0.15 && Math.abs(ay) < 0.15) return;
  camera.getWorldQuaternion(_fq);
  const fwd = _mvF.set(0, 0, -1).applyQuaternion(_fq); fwd.y = 0; fwd.normalize();
  const right = _mvR.set(-fwd.z, 0, fwd.x);
  const sp = (menu.settings.moveSpeed || 1.2) * dt;
  player.position.addScaledVector(fwd, -ay * sp).addScaledVector(right, ax * sp);
}
function turnPlayer(angle) { // rotate the dolly around the head so the view pivots in place
  camera.getWorldPosition(headW);
  player.position.sub(headW).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(headW);
  player.rotation.y += angle;
}

function updateInput(dt) {
  let hover = false;
  pokeCooldown -= dt;
  if (renderer.xr.isPresenting) {
    elev.closeHit.getWorldPosition(btnPos);
    let pauseBtn = false;
    for (const c of controllers) {
      const src = c.userData.input, gp = src && src.gamepad;
      if (gp && !menu.visible && game.state !== 'jumpscare') {
        const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
        if (src.handedness === 'left') movePlayer(ax, ay, dt);
        else if (menu.settings.snapTurn !== false) {
          if (Math.abs(ax) > 0.7 && snapReady) { snapReady = false; turnPlayer(ax > 0 ? -Math.PI / 4 : Math.PI / 4); }
          if (Math.abs(ax) < 0.3) snapReady = true;
        } else if (Math.abs(ax) > 0.2) turnPlayer(-ax * 2.2 * dt);
      }
      if (gp && gp.buttons[5] && gp.buttons[5].pressed) pauseBtn = true; // B or Y button
      rayFrom(c);
      if (menu.visible) {
        const onBtn = menu.hover(raycaster);
        c.userData.line.scale.z = 2; c.userData.line.material.opacity = onBtn ? 0.9 : 0.4;
        continue;
      }
      const hit = raycaster.intersectObject(elev.closeHit, false)[0];
      hover ||= !!hit;
      // faint short pointer normally; a full beam only when it's on the CLOSE button
      c.userData.line.scale.z = hit ? hit.distance : 0.25;
      c.userData.line.material.opacity = hit ? 0.9 : 0.12;
    }
    if (pauseBtn && !pauseHeld) { if (menu.visible && game.paused) menu.onAction('resume'); else game.pause(); }
    pauseHeld = pauseBtn;
    hands.update();
    for (const tip of hands.tips) {
      if (tip && !menu.visible && !game.paused && tip.distanceTo(btnPos) < 0.06 && pokeCooldown <= 0) { pokeCooldown = 1; game.pressClose(); }
    }
  }
  elev.setHover(hover);
  if (!renderer.xr.isPresenting && !menu.visible) { // WASD / arrows
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    movePlayer(kx, ky, dt);
  }
  clampPlayer();
  menu.update(dt);
}

// ---------------- loop ----------------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (!renderer.xr.isPresenting) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  updateInput(dt);
  if (!game.paused) game.update(dt);
  camera.updateMatrixWorld();
  audio.updateListener(camera);
  renderer.render(scene, camera);
}

// ---------------- boot / menu ----------------
const ui = document.getElementById('menu');
const vrBtn = document.getElementById('vr');
const flatBtn = document.getElementById('flat');

renderer.xr.addEventListener('sessionstart', () => {
  ui.style.display = 'none';
  audio.init();
  setTimeout(() => game.toTitle(), 200);
});
renderer.xr.addEventListener('sessionend', () => {
  ui.style.display = '';
  game.resetRun(); game.setState('intro'); menu.hide(); // nothing keeps running behind the landing page
});

async function setupVR() {
  if (!navigator.xr) { vrBtn.textContent = 'VR NOT AVAILABLE'; vrBtn.disabled = true; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) { vrBtn.textContent = 'VR NOT AVAILABLE'; vrBtn.disabled = true; return; }
  vrBtn.addEventListener('click', async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await renderer.xr.setSession(session);
      session.updateTargetFrameRate?.(72).catch?.(() => {});
    } catch (e) { console.error(e); vrBtn.textContent = 'VR FAILED: ' + e.message; }
  });
}
setupVR();
flatBtn.addEventListener('click', () => {
  ui.style.display = 'none'; audio.init(); game.toTitle();
});

elev.setDoor(0);
renderer.setAnimationLoop(DEBUG && params.has('still') ? null : frame);

// ---------------- debug helpers (used for automated screenshots) ----------------
if (DEBUG) {
  window.DBG = {
    /** Jump straight to a floor with a given visitor id and simulate t seconds. */
    setup({ id = null, kind = 'monster', floor = 12, theme = 'apartment', t = 6, yaw: y = 0, pitch: p = 0 } = {}) {
      ui.style.display = 'none';
      panel.mesh.visible = false; elev.setLight(1); vignette.material.opacity = 0;
      if (game.scare) game.scare.v.inst.object.removeFromParent(); game.scare = null;
      for (const q of game.passengers) q.inst.object.removeFromParent();
      if (game.nextCorridor) { game.nextCorridor.dispose(); game.nextCorridor = null; }
      game.buildSchedule();
      const pool = kind === 'monster' ? MONSTERS : HUMANS;
      const def = id ? [...MONSTERS, ...HUMANS].find((d) => d.id === id) : pool[0];
      game.schedule = [{ floor, kind: def ? def.kind : 'empty', def, theme, seed: 1234 }];
      game.floor = floor + 1; game.passengers = [];
      game.arrive();
      yaw = y; pitch = p;
      const step = 1 / 60;
      for (let i = 0; i < t / step; i++) { camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); game.update(step); }
      camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld();
      renderer.render(scene, camera);
      return { state: game.state, phase: game.visitor && game.visitor.phase, z: game.visitor && game.visitor.z };
    },
    step(t) { const s = 1 / 60; for (let i = 0; i < t / s; i++) { camera.updateMatrixWorld(); game.update(s); } renderer.render(scene, camera); return game.state; },
    look(y, p) { yaw = y; pitch = p; camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); renderer.render(scene, camera); },
    travel(t, y = 0, p = 0) { yaw = y; pitch = p; camera.rotation.set(pitch, yaw, 0, 'YXZ'); game.doorT = 0; game.descend(); return this.step(t); },
    ids() { return { monsters: MONSTERS.map((m) => [m.id, m.difficulty]), humans: HUMANS.map((h) => h.id) }; },
    game, scene, camera, renderer, THREE, MONSTERS, HUMANS, nightCard,
  };
}
