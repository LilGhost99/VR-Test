// DON'T LET IT IN — WebXR elevator horror. Entry point: renderer, input, game loop.
import * as THREE from 'three';
import { setSnapRes, makeRng } from './psx.js';
import { audio } from './audio.js';
import { buildElevator } from './elevator.js';
import { buildCorridor, buildLobby, THEMES, COR } from './corridor.js';
import { makeTextPanel } from './ui.js';
import { walkCycle, idlePose } from './humanoid.js';
import { MONSTERS, HUMANS } from './visitors/index.js';
import { makeCtx } from './visitors/kit.js';
import { createHands } from './hands.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const START_FLOOR = 20;

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * 0.4);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFramebufferScaleFactor(0.8);
renderer.domElement.id = 'game';
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020202);
scene.fog = new THREE.Fog(0x050505, 3, 20);
scene.add(new THREE.AmbientLight(0x404048, 0.8));

const player = new THREE.Group(); // dolly
player.position.set(0, 0, 0.3);
scene.add(player);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 1.6, 0);
player.add(camera);

const elev = buildElevator();
scene.add(elev.group);
// shared pool of corridor lights (constant count keeps Quest from recompiling shaders)
const corridorLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffd9a8, 0, 9, 1.4); scene.add(l); return l; });

// red vignette sphere for hits
const vignette = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0x880000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, fog: false }));
vignette.renderOrder = 1000; camera.add(vignette);

const panel = makeTextPanel(1.3, 0.8);
panel.mesh.visible = false;
scene.add(panel.mesh);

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

function rayFrom(obj) {
  tmpM.identity().extractRotation(obj.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(obj.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
}
function hitsClose() { return raycaster.intersectObject(elev.closeHit, false).length > 0; }
function onSelect(src) {
  audio.init();
  if (game.state === 'intro' || game.state === 'gameover' || game.state === 'win') { game.next(); return; }
  if (src) rayFrom(src);
  if (hitsClose()) game.pressClose();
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
    if (game.state === 'intro' || game.state === 'gameover' || game.state === 'win') game.next();
    else if (hitsClose()) game.pressClose();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'KeyC') { audio.init(); onSelect(null); if (game.state === 'open') game.pressClose(); }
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
const camWorld = new THREE.Vector3();

const game = {
  state: 'intro', floor: START_FLOOR, t: 0, stateT: 0,
  corridor: null, visitor: null, schedule: [], passengers: [],
  stats: { saved: 0, leftBehind: 0, blocked: 0, humans: 0 },
  doorT: 0, doorTarget: 0, seed: (Date.now() & 0xffff) || 1,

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
    warmup();
    this.showPanel([
      { text: "DON'T LET IT IN", size: 58, color: '#c21b1b', gap: 18 },
      { text: 'You are going down. 20 floors.', size: 26 },
      { text: 'On every floor the doors open.', size: 26 },
      { text: 'Something walks toward you.', size: 26, gap: 14 },
      { text: 'Let HUMANS in.', size: 30, color: '#e8e0c8' },
      { text: 'If it is NOT human, press CLOSE.', size: 30, color: '#ff8a1e', gap: 14 },
      { text: 'Point at the CLOSE button and pull the trigger', size: 20, color: '#999' },
      { text: '(or touch it with your hand)', size: 20, color: '#999', gap: 18 },
      { text: '— pull the trigger to begin —', size: 24, color: '#ccc' },
    ]);
  },

  buildSchedule() {
    const rng = makeRng(this.seed);
    const n = START_FLOOR - 1; // floors 20..2
    const kinds = [];
    for (let i = 0; i < 8; i++) kinds.push('human');
    for (let i = 0; i < 9; i++) kinds.push('monster');
    for (let i = 0; i < n - 17; i++) kinds.push('empty');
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
        const want = 1 + Math.floor((i / n) * 3); // difficulty ramps 1 -> 3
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
  },

  makeCorridorFor(floor) {
    const entry = this.schedule.find((e) => e.floor === floor);
    const rng = makeRng(entry ? entry.seed : floor * 77);
    const themes = Object.keys(THEMES);
    const c = floor === 1 ? buildLobby(rng) : buildCorridor(entry ? entry.theme : themes[floor % themes.length], rng, { floor });
    c.floor = floor;
    scene.add(c.group);
    return c;
  },

  start() {
    this.stats = { saved: 0, leftBehind: 0, blocked: 0, humans: 0 };
    for (const p of this.passengers) p.inst.object.removeFromParent();
    this.passengers = [];
    this.clearVisitor();
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    this.buildSchedule();
    this.floor = START_FLOOR + 1;
    if (this.corridor) this.corridor.dispose();
    if (this.nextCorridor) { this.nextCorridor.dispose(); this.nextCorridor = null; }
    this.corridor = this.makeCorridorFor(this.floor);
    this.corridor.group.position.y = 0;
    elev.clearHandprints();
    warmup();
    panel.mesh.visible = false;
    elev.setLight(1);
    scene.fog.color.setHex(0x050505);
    this.descend();
  },

  next() {
    if (this.state === 'intro' || this.state === 'gameover' || this.state === 'win') { audio.click(); this.start(); }
  },

  descend() {
    this.setState('descending');
    this.doorTarget = 0;
    audio.setMoving(true);
    audio.thunk();
    audio.setDread(0.1);
    elev.setDisplay(this.floor, '▼');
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
    const u = Math.min(1, this.stateT / T);
    const s = COR.storey * (0.5 - 0.5 * Math.cos(Math.PI * u)); // ease in / ease out
    const speed = Math.sin(Math.PI * u);
    this.travel = s;
    if (this.corridor) this.corridor.group.position.y = s;
    if (this.nextCorridor) this.nextCorridor.group.position.y = s - COR.storey;
    // rattling cabin, stronger at full speed
    // smooth low-frequency sway (per-frame random noise reads as glitching in a headset)
    elev.group.position.y = (Math.sin(this.t * 9.1) * 0.0012 + Math.sin(this.t * 3.7) * 0.0008) * (0.25 + speed);
    elev.group.rotation.z = Math.sin(this.t * 2.3) * 0.0007 * speed;
    if (this.stateT < 0.25) elev.group.position.y -= Math.sin(this.stateT / 0.25 * Math.PI) * 0.006; // start jolt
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
    if (entry && entry.def) this.spawnVisitor(entry.def, entry.seed);
    this.entry = entry;
    this.setState('opening');
    this.doorTarget = 1;
    setTimeout(() => audio.door(), 600);
  },

  spawnVisitor(def, seed) {
    const rng = makeRng(seed);
    let inst;
    try { inst = def.build(makeCtx(rng)); } catch (err) { console.error('visitor build failed', def.id, err); return; }
    if (!inst || !inst.object) return;
    const v = {
      def, inst, rng, phase: 'approach', phaseT: 0, t: 0, z: SPAWN_Z, x: rng.range(-0.15, 0.15),
      walkPhase: 0, lastStep: 0, active: false, entered: false,
    };
    inst.object.position.set(v.x, 0, v.z);
    if (!inst.ownsTransform) inst.object.rotation.y = 0;
    this.corridor.group.add(inst.object); // rides up with this storey when the cabin leaves
    this.visitor = v;
    if (def.kind === 'human') this.stats.humans++;
    this.callPhase(v, 'approach');
  },

  clearVisitor() {
    if (this.visitor && !this.visitor.entered) this.visitor.inst.object.removeFromParent();
    this.visitor = null;
  },

  callPhase(v, p) {
    v.phase = p; v.phaseT = 0;
    try { v.inst.onPhase && v.inst.onPhase(p, this.sInfo(v)); } catch (e) { console.error(e); }
  },

  sInfo(v) {
    camera.getWorldPosition(camWorld);
    const o = v.inst.object.position;
    return {
      t: v.t, phase: v.phase, phaseT: v.phaseT, z: v.z, walkPhase: v.walkPhase, moving: v.moving,
      dist: Math.hypot(o.x - camWorld.x, o.z - camWorld.z), player: camWorld.clone(), cam: camera,
    };
  },

  pressClose() {
    elev.pressAnim(1); setTimeout(() => elev.pressAnim(0), 150);
    if (this.state !== 'open') { audio.buzz(); return; }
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
      if (v.def.kind === 'monster') this.stats.blocked++; else this.stats.leftBehind++;
      this.callPhase(v, 'rejected');
      v.slam = { t: 0, cool: 0.4, contact: false };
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

  /** Closed (or closing) doors are solid: push the whole visitor (arms, heads, props) back outside. */
  doorCollide(v) {
    if (this.doorT > 0.97 && this.state !== 'closing' && this.state !== 'descending') return v.contact = false;
    const o = v.inst.object;
    o.updateMatrixWorld(true);
    visBox.setFromObject(o);
    const over = visBox.max.z - DOOR_FACE_Z;
    v.contact = over > -0.01;
    if (over > 0) {
      o.position.z -= over;
      if (!v.inst.ownsTransform) v.z -= over;
    }
    return v.contact;
  },

  /** Door shut in its face: monsters throw themselves at the door, humans come up and knock. */
  updateRejected(v, dt) {
    const sl = v.slam; if (!sl) return;
    sl.t += dt; sl.cool -= dt;
    if (this.doorT > 0.35 || this.travel > 1.6) return; // wait for the doors; stop once we're away
    const monster = v.def.kind === 'monster';
    if (v.inst.ownsTransform) { // can't drive it: just make noise against the door now and then
      if (sl.cool <= 0) { sl.cool = monster ? 1.4 : 2.5; this.doorImpact(v, monster); }
      return;
    }
    if (sl.cool > 0) { v.z -= (monster ? 0.35 : 0.1) * dt; return; } // backing off before the next hit
    v.z += (monster ? 3.2 : 0.7) * dt; v.moving = !monster;
    if (v.contact) {
      this.doorImpact(v, monster);
      sl.cool = monster ? 0.6 + Math.random() * 0.9 : 2.2 + Math.random();
    }
  },

  doorImpact(v, monster) {
    const p = v.inst.object.getWorldPosition(new THREE.Vector3());
    p.z = DOOR_FACE_Z;
    if (monster) {
      audio.bang(p); this.doorShake = 0.4;
      if (Math.random() < 0.45) elev.addHandprint();
      if (Math.random() < 0.5) elev.setLight(0.3);
      try { v.inst.onPhase && v.inst.onPhase('slam', this.sInfo(v)); } catch (e) { /* optional hook */ }
    } else {
      audio.knock(p, 3); this.doorShake = 0.08;
    }
  },

  boardPassenger(v) {
    v.entered = true;
    scene.attach(v.inst.object);
    this.stats.saved++;
    if (this.passengers.length >= PASSENGER_SPOTS.length) this.passengerLeave(this.passengers[0]);
    const used = new Set(this.passengers.map((p) => p.spot));
    const spot = PASSENGER_SPOTS.findIndex((_, i) => !used.has(i));
    this.passengers.push({ inst: v.inst, spot, t: 0, x: v.inst.object.position.x, z: v.inst.object.position.z, state: 'walking', wp: 0 });
    this.callPhase(v, 'inside');
    this.visitor = null;
    // close automatically after someone boards
    setTimeout(() => { if (this.state === 'open') { this.setState('closing'); this.doorTarget = 0; audio.door(); } }, 1400);
  },

  passengerLeave(p) { p.state = 'leaving'; try { p.inst.onPhase && p.inst.onPhase('leaving', {}); } catch (e) { /* ignore */ } },

  updatePassengers(dt) {
    for (const p of this.passengers.slice()) {
      const o = p.inst.object, h = p.inst.h;
      p.t += dt;
      let tx, tz;
      if (p.state === 'walking') { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      else if (p.state === 'leaving') { tx = 0; tz = p.z < -0.9 ? -12 : -1.2; }
      else { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      const canMove = p.state !== 'leaving' || this.doorT > 0.8;
      if (d > 0.04 && canMove) {
        const sp = 0.9 * dt;
        p.x += (dx / d) * Math.min(sp, d); p.z += (dz / d) * Math.min(sp, d);
        if (!p.inst.ownsTransform) {
          const targetYaw = Math.atan2(dx, dz);
          o.rotation.y += (((targetYaw - o.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
        }
        p.wp += dt * 4.5;
        if (h && p.inst.gait !== 'custom') walkCycle(h, p.wp, 1);
      } else {
        if (p.state === 'walking') p.state = 'standing';
        if (p.state === 'standing' && !p.inst.ownsTransform) {
          const want = Math.PI; // face the doors like everyone else
          o.rotation.y += (((want - o.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 3);
        }
        if (h && p.inst.gait !== 'custom') idlePose(h, p.t);
      }
      if (!p.inst.ownsTransform) { o.position.x = p.x; o.position.z = p.z; }
      // once out of the cabin they belong to that storey and ride away with it
      if (p.state === 'leaving' && p.z < -1.3 && this.corridor && o.parent !== this.corridor.group) this.corridor.group.attach(o);
      if (p.state === 'leaving' && (p.z < -10 || this.state === 'descending')) { this.passengers.splice(this.passengers.indexOf(p), 1); if (p.z < -10) o.removeFromParent(); }
      try { p.inst.update && p.inst.update(dt, { t: p.t, phase: 'inside', phaseT: p.t, z: p.z, dist: 1, walkPhase: p.wp, moving: d > 0.04, player: camWorld, cam: camera }); } catch (e) { /* ignore */ }
    }
  },

  jumpscare() {
    const v = this.visitor;
    this.setState('jumpscare');
    v.entered = true;
    scene.attach(v.inst.object);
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
    const q = camera.getWorldQuaternion(new THREE.Quaternion());
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q); fwd.y = 0; fwd.normalize();
    const dist = Math.max(0.5, 1.1 - sc.t * 2.5);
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
      o.removeFromParent();
      vignette.material.opacity = 0;
      elev.setLight(0.05);
      this.scare = null;
      this.setState('gameover');
      audio.setDread(0.3);
      const d = sc.v.def;
      this.showPanel([
        { text: 'YOU LET IT IN', size: 60, color: '#c21b1b', gap: 16 },
        { text: `Floor ${this.floor}  —  ${d.name || 'It'}`, size: 28, color: '#ddd', gap: 10 },
        { text: d.hint || 'It was not human.', size: 24, color: '#ff8a1e', gap: 18 },
        { text: `Humans saved: ${this.stats.saved}   Monsters stopped: ${this.stats.blocked}`, size: 22, color: '#aaa', gap: 20 },
        { text: '— pull the trigger to try again —', size: 24, color: '#ccc' },
      ]);
    }
  },

  win() {
    this.setState('win');
    audio.setDread(0);
    const s = this.stats;
    const lines = [
      { text: 'GROUND FLOOR', size: 54, color: '#e8e0c8', gap: 14 },
      { text: 'You made it down.', size: 28, gap: 16 },
      { text: `Humans saved: ${s.saved}`, size: 26, color: '#9fd39f' },
      { text: `Humans left behind: ${s.leftBehind}`, size: 26, color: s.leftBehind ? '#e07a5a' : '#9fd39f' },
      { text: `Monsters stopped: ${s.blocked}`, size: 26, color: '#ff8a1e', gap: 16 },
    ];
    if (s.leftBehind >= 3) lines.push({ text: 'Was it worth it? They are still knocking.', size: 22, color: '#c21b1b', gap: 14 });
    else if (s.leftBehind === 0) lines.push({ text: 'Nobody was left behind. Nobody you know of.', size: 22, color: '#aaa', gap: 14 });
    lines.push({ text: '— pull the trigger to ride again —', size: 24, color: '#ccc' });
    this.showPanel(lines, { border: '#2a3a5a' });
  },

  applyCorridorLights() {
    const c = this.activeCorridor();
    if (!c) return;
    for (let i = 0; i < corridorLights.length; i++) {
      const L = corridorLights[i], sp = c.lightSpecs[i];
      if (!sp) { L.intensity = 0; continue; }
      L.position.set(sp.x, sp.y + c.group.position.y, sp.z);
      L.color.setHex(sp.color); L.intensity = sp.base * sp.k;
    }
    if (c !== this.fogFrom) { this.fogFrom = c; scene.fog.color.setHex(c.theme.fog); scene.background.setHex(c.theme.fog); }
  },

  update(dt) {
    this.t += dt; this.stateT += dt;
    // doors
    const ds = dt / 1.3;
    if (this.doorT < this.doorTarget) this.doorT = Math.min(this.doorTarget, this.doorT + ds);
    else if (this.doorT > this.doorTarget) this.doorT = Math.max(this.doorTarget, this.doorT - ds);
    elev.setDoor(this.doorT);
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
          if (this.floor === 1) { this.win(); break; }
          this.setState('open');
        }
        break;
      case 'open':
        // empty floors and visitors who never reach the door: doors close by themselves
        if (!this.visitor && this.stateT > 9) { this.setState('closing'); this.doorTarget = 0; audio.door(); }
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
      const p = this.passengers.find((q) => q.state === 'standing'); if (p) this.passengerLeave(p);
    }
  },
};
window.GAME = game;

// Build every character + corridor once and compile their shaders up front, so nothing stalls mid-game
// the first time a new kind of character or material appears.
let warmed = false;
function warmup() {
  if (warmed) return; warmed = true;
  const tmp = new THREE.Group(); tmp.position.set(0, -60, 0); scene.add(tmp);
  for (const def of [...MONSTERS, ...HUMANS]) {
    try { const inst = def.build(makeCtx(makeRng(7))); if (inst && inst.object) tmp.add(inst.object); } catch (e) { /* ignore */ }
  }
  for (const th of Object.keys(THEMES)) { const c = buildCorridor(th, makeRng(3), { floor: 5 }); tmp.add(c.group); }
  tmp.add(buildLobby(makeRng(4)).group);
  try { renderer.compile(scene, camera); } catch (e) { console.warn('warmup compile failed', e); }
  tmp.removeFromParent();
}

// ---------------- hover + poke ----------------
const pokePos = new THREE.Vector3(), btnPos = new THREE.Vector3();
let pokeCooldown = 0;
function updateInput(dt) {
  let hover = false;
  pokeCooldown -= dt;
  if (renderer.xr.isPresenting) {
    elev.closeHit.getWorldPosition(btnPos);
    for (const c of controllers) {
      rayFrom(c);
      const hit = raycaster.intersectObject(elev.closeHit, false)[0];
      hover ||= !!hit;
      // faint short pointer normally; a full beam only when it's on the CLOSE button
      c.userData.line.scale.z = hit ? hit.distance : 0.25;
      c.userData.line.material.opacity = hit ? 0.9 : 0.12;
    }
    hands.update();
    for (const tip of hands.tips) {
      if (tip && tip.distanceTo(btnPos) < 0.06 && pokeCooldown <= 0) { pokeCooldown = 1; game.pressClose(); }
    }
  }
  elev.setHover(hover);
}

// ---------------- loop ----------------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (!renderer.xr.isPresenting) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  updateInput(dt);
  game.update(dt);
  camera.updateMatrixWorld();
  audio.updateListener(camera);
  renderer.render(scene, camera);
}

// ---------------- boot / menu ----------------
const ui = document.getElementById('menu');
const vrBtn = document.getElementById('vr');
const flatBtn = document.getElementById('flat');

renderer.xr.addEventListener('sessionstart', () => {
  setSnapRes(4096, 4096); // no vertex wobble in the headset (it reads as glitchy + sickness)
  ui.style.display = 'none';
  audio.init();
  setTimeout(() => game.intro(), 200);
});
renderer.xr.addEventListener('sessionend', () => { ui.style.display = ''; setSnapRes(320, 240); });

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
  ui.style.display = 'none'; audio.init(); game.start();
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
    game, scene, camera, renderer, THREE,
  };
}
