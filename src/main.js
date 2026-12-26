// DON'T LET IT IN — WebXR elevator horror. Entry point: renderer, input, game loop.
import { GROW, SPOTS } from './room.js';
import * as THREE from 'three';
import { makeRng, PAL } from './psx.js';
import { audio } from './audio.js';
import { buildElevator } from './elevator.js';
import { buildCorridor, THEMES, COR } from './corridor.js';
import { hallPath, PATH } from './hall.js';
import { buildPatio, PATIO } from './patio.js';
import { records } from './records.js';
import { wallet } from './wallet.js';
import { createStall } from './shop.js';
import { createHub, createHints, HUB } from './hub.js';
import { paperTile, metalTile } from './paper.js';
import { story, ENDINGS } from './story.js';
import { createLast } from './last.js';
import { NIGHT_FILMS } from './films.js';
import { look } from './look.js';
import { createArrival } from './arrival.js';
import { DESPAIR } from './ev/despair.js';
import { createMenu } from './menu.js';
import { makeTextPanel } from './ui.js';
import { walkCycle, idlePose, cadence, paceFor } from './humanoid.js';
import { createFright } from './fright.js';
import { MONSTERS, HUMANS } from './visitors/index.js';
import { createRegulars } from './regulars.js';
import { createBelow } from './basement.js';
import { makeCtx } from './visitors/kit.js';
import { createHands } from './hands.js';
import { loadProgress, setCurrentNight, completeNight, featuresForNight, nightInfo, clampNight } from './progress.js';
import { createNightCard } from './nightcard.js';
import { buildPistol } from './gun.js';
import { makeRagdoll, ZONE } from './ragdoll.js';
import { createFlashlight, makeReact, applyReact, undoReact, scheduleOutages, OUTAGE, sfx as lightSfx } from './flashlight.js';
import { createHaptics } from './haptics.js';
import { createContact } from './contact.js';
import { createCrew } from './crew.js';
import { createShift } from './shift.js';
import { createDud } from './dud.js';
import { createDisguise, MASK } from './disguise.js';
import { createStance } from './stance.js';
import { createTouch } from './touch.js';
import { createGear } from './gearbox.js';
import { TOUCH, how, tr, spanish, setLang, onLang, challenge, challengeLink } from './platform.js';
import { createScore } from './score.js';
import { createMobile } from './mobile.js';
import { createSteal } from './steal.js';
import { createGore } from './gore.js';
import { createDark } from './dark.js';
import { sfx as gearSfx } from './sfx_gear.js';
import { createEvents } from './events.js';
import { actVisitor, actPassenger, unact } from './acting.js';
import { DEV, devFeatures, devSchedule } from './dev.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
let START_FLOOR = 20; // where a run starts (the DEV page can start lower)

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * (TOUCH ? 0.5 : 0.4)); // (a phone: small screen, small print)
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
const hemi = new THREE.HemisphereLight(0x7a7d6c, 0x3b2c1f, 0.95);
scene.add(hemi);

const player = new THREE.Group(); // dolly
player.position.set(0, 0, 0.3);
scene.add(player);
const camera = new THREE.PerspectiveCamera(TOUCH ? 62 : 70, window.innerWidth / window.innerHeight, 0.03, 60);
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
// black sphere: the light dying at the start / end of a jumpscare
const blackout = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, fog: false }));
blackout.renderOrder = 1001; blackout.visible = false; camera.add(blackout);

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
  c.addEventListener('selectstart', () => onSelect(c)); c.addEventListener('selectend', () => arrival.release(c.uuid));
  c.addEventListener('squeezestart', () => { c.userData.squeeze = true; });
  c.addEventListener('squeezeend', () => { c.userData.squeeze = false; });
  c.addEventListener('connected', (e) => { c.userData.input = e.data; });
  player.add(c);
  controllers.push(c);
}
const hands = createHands(renderer, player);
const gun = buildPistol();
// night 4+: the flashlight. Not even in the scene on other nights.
const flash = createFlashlight({ scene, camera });
// controller vibration (off / low / full in the settings); silent while paused or in a menu
const haptics = createHaptics({ session: () => renderer.xr.getSession(), level: () => menu.settings.vibration, active: () => !game.paused && !menu.visible, phone: TOUCH });
const handOf = (c) => (c && c.userData.input && c.userData.input.handedness) || undefined; // undefined: unknown
const grabHand = (id) => handOf(controllers[['c0', 'c1'].indexOf(id)]) || 'none';        // 'pc' / 'dbg' grabs: no hand
// a wasted bullet: a little star of sparks where it hits (shares the flash geometry / material)
const spark = new THREE.Mesh(gun.flashGeo, gun.flashMat);
spark.visible = false; spark.renderOrder = 5; scene.add(spark);
// the supply box on the wall: the revolver, its rounds and the flashlight wait in it (made right after `game`, below)
let gear = null;
// jammed doors and other trouble (events.js), also made after `game`
let events = null;

function o3pos(o) { return o.getWorldPosition(new THREE.Vector3()).setY(1.5); }
function rayFrom(obj) {
  tmpM.identity().extractRotation(obj.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(obj.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
}
/** PC: the pointer is on the doors (held down there = pushing). */
function mouseOnDoors() {
  raycaster.setFromCamera(new THREE.Vector2((lastX / innerWidth) * 2 - 1, -(lastY / innerHeight) * 2 + 1), camera);
  const r = raycaster.ray, t = (-1 - r.origin.z) / r.direction.z; if (!(t > 0)) return false;
  return Math.abs(r.origin.x + r.direction.x * t) < 0.6 && Math.abs(r.origin.y + r.direction.y * t - 1.05) < 1.05;
}
function hitsClose() { return raycaster.intersectObject(elev.closeHit, false).length > 0; }
function onSelect(src) {
  audio.init();
  if (src) rayFrom(src);
  if (menu.visible) { menu.select(raycaster); return; }
  if (arrival.active) { if (src) arrival.press(src.uuid); return; }
  if (game.board && game.board.select(raycaster)) { haptics.play('button', handOf(src)); return; } // the records in the courtyard
  if (hitsClose()) { game.pressClose(handOf(src)); return; }
  const hand = src && src.userData.input && src.userData.input.handedness;
  if (game.below.select(raycaster)) return;
  if (gear.select(raycaster, hand)) return; // the supply box
  if (!(hand === 'right' && hands.holding('right')) && events.select(raycaster, hand)) return;
  // right trigger with the revolver in hand: fire along the barrel
  if (hand === 'left' && src.userData.input.hand) { game.toggleFlash(); return; } // bare tracked hand: pinch = switch
  if (hand === 'right' && hands.holding('right')) game.shoot(gun.ray(raycaster));
}
/** PC: grab the body under the mouse (right button) or at the screen centre (E). */
function pcGrab(e) {
  if (renderer.xr.isPresenting || menu.visible) return;
  const ndc = e ? new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1) : new THREE.Vector2(0, 0);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(ndc, camera);
  if (!game.grabRay('pc', raycaster.ray) && e) touch.shove(raycaster.ray); // right click on somebody standing: a shove
}
/** PC: Q throws a punch at whoever is in the middle of the screen. */
function pcPunch() {
  if (renderer.xr.isPresenting || menu.visible) return;
  audio.init(); camera.updateMatrixWorld(); raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  if (events.active === 'help' && events.KINDS.help.push()) return;
  touch.punch(raycaster.ray);
}

// desktop / phone look controls
const gazeW = new THREE.Vector3(); let poked = false;
const DEADBTN = { chance: 0.5, torch: 0.75, min: 3, max: 6 }; // CLOSE dying in a power cut: how often, how many presses do nothing
let yaw = 0, pitch = 0, dragging = false, moved = 0, lastX = 0, lastY = 0;
const cv = renderer.domElement;
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (mobile && e.pointerType !== 'mouse') return; // fingers: mobile.js
  dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY; wire = e.button === 0 ? fingerAt(e.clientX, e.clientY) : null;
  if (e.button === 2) pcGrab(e); // hold the right button to drag a body (you can still look around)
});
window.addEventListener('pointermove', (e) => {
  if (!dragging || renderer.xr.isPresenting) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy); if (wire) { wire.move(e.clientX, e.clientY); return; }
  yaw -= dx * 0.004; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.004));
});
window.addEventListener('pointerup', (e) => {
  if (e.button === 2) { game.grabEnd('pc'); dragging = false; return; }
  if (!dragging) return; dragging = false; if (wire) { wire.up(); wire = null; return; }
  if (moved < 8 && !renderer.xr.isPresenting) {
    if (!useAt(e.clientX, e.clientY)) game.shoot(raycaster); // the shot goes from the camera through where you clicked
  }
});
/** A finger or the mouse put down on something that is dragged (the wires under the buttons): { move(x, y), up() } or null. */
let wire = null; const aimAt = (x, y) => { camera.updateMatrixWorld(); raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera); return raycaster.ray; };
function fingerAt(x, y) { if (!events || menu.visible || game.paused || renderer.xr.isPresenting || !events.handy) return null; const h = events.finger(aimAt(x, y)); return h && { move: (a, b) => h.move(aimAt(a, b)), up: h.up }; }
/** Phone, PC: bend down to what you are working on, and stand up again. True while bent. */
const lean = { y: null, k: 0 }, _lp = new THREE.Vector3();
function bend(dt) {
  const L = !game.paused && events.lean; if (!L && lean.y == null) return false; const k = Math.min(1, dt * 6); lean.k += ((L ? 1 : 0) - lean.k) * k; flash.low = lean.k; if (gun.root.parent === camera) gun.root.position.y -= lean.k * 0.34; // (what you hold goes down out of the way)
  if (!L) { const d = lean.y - player.position.y; player.position.y += d * k; if (!dragging && !events.handy && pitch < -0.1) pitch += (-0.05 - pitch) * k; if (Math.abs(d) < 0.004) { player.position.y = lean.y; lean.y = null; lean.k = flash.low = 0; } return false; }
  if (lean.y == null) lean.y = player.position.y; camera.getWorldPosition(_lp); player.position.addScaledVector(_lp.sub(L.p), -k); _lp.copy(L.look).sub(L.p); const a = Math.atan2(-_lp.x, -_lp.z) - player.rotation.y - yaw; yaw += Math.atan2(Math.sin(a), Math.cos(a)) * k; pitch += (Math.atan2(_lp.y, Math.hypot(_lp.x, _lp.z)) - pitch) * k; camera.rotation.set(pitch, yaw, 0, 'YXZ'); return true;
}
/** Click / tap: use whatever is there. False when it was nothing. */
function useAt(x, y) {
  audio.init(); camera.updateMatrixWorld();
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  if (menu.visible) menu.select(raycaster);
  else if (arrival.active) { /* kept down: skip (arrival.js) */ }
  else if (game.board && game.board.select(raycaster)) { /* the records in the courtyard */ }
  else if (hitsClose()) game.pressClose();
  else if (gear.select(raycaster)) { /* the supply box: lid, items, rounds */ }
  else if (game.below.select(raycaster)) { /* the lever down there */ }
  else if (events.select(raycaster)) { /* chain, fuses */ }
  else if ((TOUCH || !gear.inHand('gun')) && steal.select(raycaster)) { /* somebody's hat... (PC with the revolver in hand: a click fires, use X) */ }
  else if (flash.root.visible && raycaster.intersectObject(flash.body, false).length) game.toggleFlash(); // tap the torch
  else return false;
  return true;
}
// ---- phones ----
const centre = () => { audio.init(); camera.updateMatrixWorld(); raycaster.setFromCamera(new THREE.Vector2(0, 0), camera); return raycaster; };
const mobile = TOUCH ? createMobile({
  canvas: cv,
  look(dx, dy) { tilted = true; const k = menu.settings.look || 1; yaw -= dx * 0.0052 * k; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * 0.0046 * k)); },
  tap(x, y) { if (!renderer.xr.isPresenting) useAt(x, y); },
  finger: (x, y) => fingerAt(x, y),
  act: {
    go() { audio.init(); game.goUp(); }, close() { audio.init(); game.pressClose(); }, fire() { game.shoot(centre()); }, load() { audio.init(); game.toggleCylinder(); },
    light() { audio.init(); game.toggleFlash(); }, push() { pcPunch(); }, take() { steal.use(centre().ray); }, answer(yes) { crew.answer(yes); }, pause() { game.pause(); },
    grab(down) { if (down) game.grabPhone(centre().ray); else game.dropPhone(); },
  },
  turned(p) { if (p) game.pause(); }, // held upright: wait
}) : null;
/** On the first screen the doors stand to the right of the letters. */
let shifted = '';
function shiftView() {
  if (arrival.active) return; const on = game.state === 'intro' && menu.visible, k = on ? innerWidth + 'x' + innerHeight : ''; if (k === shifted) return; shifted = k;
  if (on) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.235, innerHeight * 0.03, innerWidth, innerHeight); else camera.clearViewOffset();
}
const _ray = new THREE.Ray(), centreRay = () => { camera.getWorldPosition(_ray.origin); camera.getWorldDirection(_ray.direction); return _ray; };
/** What the buttons need to know, every frame. */
function mobileState() {
  shiftView();
  const busy = menu.visible || game.paused || ['intro', 'gameover', 'jumpscare'].includes(game.state); camera.getWorldPosition(camWorld);
  const near = (o) => Math.hypot(o.x - camWorld.x, o.z - camWorld.z) < 1.15;
  mobile.update({ hub: !busy && game.outside ? game.corridor.hub.sel : 0, menu: busy || !!game.boarding, gun: gear.inHand('gun'), open: gun.open, torch: gear.has('torch'), charge: flash.charge, lit: flash.on, held: game.grabs.has('pc'),
    body: game.bodies.some((b) => b.rd && b.rd.mode === 'sim' && !b.out && !b.pending), person: events.KINDS.help.onYou || game.passengers.some((p) => p.state === 'standing' && near(p.inst.object.position)), take: busy ? null : steal.offer(centreRay()), jam: events.active === 'door', jamK: events.jamK, work: !!events.lean, ask: crew.asking, walks: (game.exploring || game.below.walk || game.hallWalk) && !(game.drag < 1), mult: game.score.mult, es: tr(0, 1) });
}
document.addEventListener('visibilitychange', () => { if (TOUCH && document.visibilityState !== 'visible') game.pause(); });
const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (arrival.active) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (menu.visible && (game.paused || game.state === 'hub')) menu.onAction('resume'); else game.pause(); }
  if ((e.code === 'Space' || e.code === 'KeyC') && !menu.visible) { audio.init(); game.pressClose(); }
  if (e.code === 'Enter' && !e.repeat && !menu.visible && !arrival.active && game.outside) { audio.init(); game.goUp(); }
  if (e.code === 'KeyE' && !e.repeat) pcGrab(null);
  if (e.code === 'KeyQ' && !e.repeat) pcPunch();
  if (e.code === 'KeyX' && !e.repeat && !renderer.xr.isPresenting && !menu.visible) steal.use(centre().ray); // take / give back / throw (steal.js)
  if ((e.code === 'KeyY' || e.code === 'KeyN') && !e.repeat && !menu.visible && !game.paused) crew.answer(e.code === 'KeyY'); // (somebody asked you something: talk.js)
  if (e.code === 'KeyF' && !e.repeat) { audio.init(); game.toggleFlash(); }
  if (e.code === 'KeyG' && !e.repeat) { audio.init(); game.toggleWorn('gun'); }
  if (e.code === 'KeyT' && !e.repeat) { audio.init(); game.toggleWorn('torch'); }
  if (e.code === 'KeyR' && !e.repeat) { audio.init(); game.toggleCylinder(); }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyE') game.grabEnd('pc'); });
window.addEventListener('pointermove', (e) => {
  if (renderer.xr.isPresenting || !menu.visible) return;
  raycaster.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
  menu.hover(raycaster);
});
const hints = createHints({ camera, inVR: () => renderer.xr.isPresenting });
const mouseAt = new THREE.Vector2();
window.addEventListener('pointermove', (e) => { // the flashlight points at the mouse (a finger only looks around)
  mouseAt.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  if (e.pointerType === 'mouse') flash.setMouse((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
});
window.addEventListener('orientationchange', () => setTimeout(() => window.dispatchEvent(new Event('resize')), 350)); // (iOS settles its size late)
window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});

// ---------------- game ----------------
const PASSENGER_SPOTS = SPOTS;
const SPAWN_Z = -19, STOP_Z = -1.75, ENTER_Z = -0.95;
const LOBBY = ['smiler', 'butcher', 'open-face', 'hollow', 'stare', 'neck-snap', 'tall-man', 'rider']; // who comes to look at you behind the phone's first screen
const PLAIN = ['crawler', 'butcher', 'tall-man', 'backwards']; // nobody takes these for people
const DESCENT_TIME = [0, 4.5, 5.7, 6.8]; // seconds for a ride of 1 / 2 / 3 storeys
const _bc = new THREE.Vector3(), _room = { gap: 0 };
const DOOR_FACE_Z = -1.105;   // outer face of the closed doors: nothing outside may cross it
const visBox = new THREE.Box3(), _cv = new THREE.Vector3();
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
const HEMI = hemi.intensity, CAB_COLOR = elev.light.color.clone(), CAB_DARK = new THREE.Color(0x9a3a26);
const FOG_DARK = new THREE.Color(0x040403), _hp = new THREE.Vector3();
/** What is left of the light on a floor without power: hemisphere fill, cabin emergency glow, the spill at the doors. */
const DARK = { hemi: 0.1, cabin: 0.17, spill: 0.1 };

const airV = new THREE.Vector3();
const game = {
  tipped: {}, challenge: null,
  score: createScore({ onStreak(m, up) { elev.setStreak(m); if (up === null) return; audio.streak(up ? m : 0); haptics.play(up ? 'touch' : 'dry', 'both'); } }),
  state: 'intro', floor: START_FLOOR, t: 0, stateT: 0,
  corridor: null, visitor: null, second: null, schedule: [], passengers: [],
  stats: { saved: 0, leftBehind: 0, blocked: 0, humans: 0, home: 0, lost: 0 },
  doorT: 0, doorTarget: 0, seed: (Date.now() & 0xffff) || 1,
  night: 1, features: featuresForNight(1), // set by start(); see progress.js
  bodies: [], grabs: new Map(),
  power: 1, outage: null, cabV: 1, // power cuts (night 4+)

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
    panel.mesh.visible = false; nightCard.hide(); crew.show(false); haptics.stop();
    menu.show(screen, { night: this.night, ...data }); this.placeMenu();
  },
  placeMenu() {
    camera.getWorldPosition(camWorld);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    menu.place(camWorld.clone(), dir);
  },

  pause() {
    if (this.state === 'win' && this.exploring && !menu.visible) { this.openMenu('win', { stats: { ...this.stats }, floors: START_FLOOR, ...this.final }); return; }
    if (this.state === 'hub') { if (!this.boarding && !menu.visible) { hints.hush(); this.openMenu('title', { hub: true, seen: true }); } return; }
    if (this.paused || ['intro', 'gameover', 'win', 'jumpscare'].includes(this.state)) return;
    this.paused = true; audio.setMoving(false); this.openMenu('pause');
  },

  /** Tonight is about the button: one that can turn (monsters_feast.js), with a CLOSE that fails, and somebody harmless with one too. */
  plantTurn() {
    const r = makeRng((this.seed ^ 0x6d13) >>> 0); r(); const free = (k) => this.schedule.filter((e, i) => i >= 2 && e.kind === k && !e.event && !e.dark && !e.jam && !e.impostor), any = (l) => l[Math.floor(r() * l.length)], T = ['novia', 'nino'];
    const m = free('monster'), h = free('human'); let e = m.find((q) => T.includes(q.def.id)); if (!e && m.length) { e = any(m); const id = any(T), old = this.schedule.find((q) => q.def && q.def.id === id); if (old) old.def = e.def; e.def = MONSTERS.find((d) => d.id === id); }
    for (const q of [e, any(h)]) if (q) q.dud = true;
  },
  buildSchedule() {
    const rng = makeRng(this.seed);
    // the cabin does not stop everywhere: each night has its number of stops and skips a random 0-2 storeys between them
    const dv = this.devRun, whole = dv && dv.length < 20;
    const k0 = { 10: 0.7, 30: 1.4 }[this.challenge ? this.challenge.floors : menu.settings.floors] || 1; // settings: short / normal / long night
    const n = whole ? START_FLOOR - 1 : Math.max(7, Math.min(START_FLOOR - 1, Math.round((this.features.stops || START_FLOOR - 1) * k0)));
    const drop = new Array(n).fill(1); // storeys from stop i to the next one (the last: to the courtyard)
    const dr = makeRng((this.seed ^ 0x51a7e) >>> 0);
    for (let left = START_FLOOR - 1 - n; left > 0;) { const i = Math.floor(dr() * n); if (drop[i] < 3) { drop[i]++; left--; } }
    const kinds = [];
    // no two runs alike: how many people / monsters / empty floors varies (you can't count them off)
    const nH = Math.max(3, Math.round(n * (0.34 + rng() * 0.16))), nM = Math.max(3, Math.min(n - nH, Math.round(n * (0.4 + rng() * 0.16))));
    for (let i = 0; i < nH; i++) kinds.push('human');
    for (let i = 0; i < nM; i++) kinds.push('monster');
    while (kinds.length < n) kinds.push('empty');
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    // first floor is a human, second a monster (teach the rules)
    const fix = (idx, k) => { const j = kinds.indexOf(k, idx); if (j >= 0) [kinds[idx], kinds[j]] = [kinds[j], kinds[idx]]; };
    if (this.night === 1) { fix(0, 'human'); fix(1, 'monster'); } // later nights start with anything
    // enough people early on for tonight's impostors: it must get on with at least five stops left to show its tells
    const lastImp = Math.max(2, n - 5), early = () => kinds.reduce((c, k, i) => c + (k === 'human' && i >= 2 && i <= lastImp), 0);
    while (early() < Math.min(this.features.impostors || 0, lastImp - 1)) {
      const spots = kinds.map((k, i) => i).filter((i) => i >= 2 && i <= lastImp && kinds[i] !== 'human'), i = spots[Math.floor(rng() * spots.length)];
      const j = kinds.findIndex((k, q) => q > lastImp && k === 'human');
      if (j >= 0) [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; else kinds[i] = 'human';
    }
    const usedM = new Set(), usedH = new Set();
    const themes = Object.keys(THEMES);
    let at = START_FLOOR;
    this.schedule = kinds.map((k, i) => {
      const floor = at, to = at -= drop[i];
      let def = null;
      if (k === 'monster' && MONSTERS.length) {
        const want = Math.min(3, 1 + Math.floor((i / n) * 3) + (this.features.monsterBias || 0)); // difficulty ramps 1 -> 3 (later nights: tougher)
        let pool = MONSTERS.filter((m) => !usedM.has(m.id));
        if (!pool.length) { usedM.clear(); pool = MONSTERS.slice(); }
        pool.sort((a, b) => Math.abs(a.difficulty - want) - Math.abs(b.difficulty - want));
        const best = pool.filter((m) => Math.abs(m.difficulty - want) === Math.abs(pool[0].difficulty - want));
        def = best[Math.floor(rng() * best.length)]; usedM.add(def.id);
      } else if (k === 'human' && HUMANS.length) {
        let pool = HUMANS.filter((m) => !usedH.has(m.id));
        if (!pool.length) { usedH.clear(); pool = HUMANS.slice(); }
        def = pool[Math.floor(rng() * pool.length)]; usedH.add(def.id);
      }
      return { floor, to, kind: def ? k : 'empty', def, theme: themes[Math.floor(rng() * themes.length)], seed: Math.floor(rng() * 1e9) };
    });
    // impostors: a "human" that is not. Never the tutorial floors, and early enough to show its tells before the ground floor.
    const cand = this.schedule.filter((e, i) => i >= 2 && i <= lastImp && e.kind === 'human');
    const nImp = Math.min(cand.length, this.features.impostors || 0); // per night (progress.js)
    for (let i = 0; i < nImp; i++) { const e = cand.splice(Math.floor(rng() * cand.length), 1)[0]; e.impostor = true; }
    if (this.features.flashlight) scheduleOutages(this.schedule, this.seed); // floors where the power dies (own random stream)
    // night 1 teaches: the first monster is one nobody can take for a person
    if (this.night === 1) { const e = this.schedule[1], j = MONSTERS.filter((m) => PLAIN.includes(m.id)); if (j.length && e.kind === 'monster') { const d = j[Math.floor(makeRng(this.seed ^ 0x77)() * j.length)], o = this.schedule.find((q, i) => i > 1 && q.def === d); if (o) o.def = e.def; e.def = d; } }
    { const r = makeRng((this.seed ^ 0x2b7d) >>> 0); r(); for (const e of this.schedule) { const at = e.def && { novia: 'chapel', 'recien-casada': 'chapel', nino: 'party', festejado: 'party' }[e.def.id], k = r(); if (at && k < 0.4) e.theme = at; } } // (now and then where you would expect them, person or not)
    if (this.devRun) devSchedule(this.schedule, this.devRun, rng);
    if (this.features.turn && !this.devRun) this.plantTurn(); // (before the events: they leave those two floors alone)
    dud.force = dv && dv.events === 'button' ? 1 + Math.floor(Math.random() * 3) : null; events.plan(this.schedule, this.features, this.seed, dv && (dv.events === 'button' ? 'none' : dv.events));
  },

  makeCorridorFor(floor) {
    const entry = this.schedule.find((e) => e.floor === floor);
    if (entry && entry.of && (entry.of.kind !== 'monster' || entry.of.def !== entry.def)) { entry.of = null; entry.repeat = 0; if (entry.event === 'loop') entry.event = null; } // (somebody else turned up there: ev/despair.js loop)
    const rng = makeRng(entry ? entry.seed : floor * 77);
    const themes = Object.keys(THEMES);
    const c = floor === 1 ? buildPatio(rng) : buildCorridor(entry ? entry.theme : themes[floor % themes.length], rng, { floor: (entry && entry.repeat) || floor, dark: !!(entry && entry.dark), seed: entry ? entry.seed : undefined });
    c.floor = floor;
    scene.add(c.group);
    return c;
  },

  /** Wipe everything a run leaves behind (people, storeys, decals, flags, the player's position). */
  resetRun() {
    if (this.below) this.below.drop(); if (this.last) this.last.drop(); this.sunk = false; darkness.reset(); steal.reset(); events.reset(); dud.reset(); disguise.reset(); crew.reset(this.seed); this.endOutage(); flash.set(false, true); gore.clear(); flash.charge = 1; flash.drains = !(this.devRun && this.devRun.battery === false); this.tipped = {}; gear.reset(this.features); touch.reset();
    for (const p of this.passengers) disposeObject(p.inst.object);
    this.passengers = []; this.dropRiding();
    for (const b of this.bodies) disposeObject(b.inst.object);
    this.bodies = []; this.grabs.clear(); this.dbgDrag = null; spark.visible = false;
    this.clearVisitor();
    if (this.scare) { disposeObject(this.scare.v.inst.object); this.scare = null; }
    if (this.nextCorridor) { this.nextCorridor.dispose(); this.nextCorridor = null; }
    if (this.corridor) this.corridor.group.position.y = 0;
    this.dropShaft(); this.fearPulse = 0; this.doorShake = 0; this.doorPunch = 0; this.flickerT = 0; this.entry = null; this.travel = 0;
    this.autoCloseAt = null; this.paused = false; this.exploring = false; this.boarding = null; hints.hush(); this.hallWalk = this.lost = false; this.drag = 1; fright.reset();
    elev.group.position.y = 0; elev.group.rotation.z = 0;
    elev.glass.clear(); contact.reset(); this.cabin(1); vignette.material.opacity = 0; blackout.material.opacity = 0; blackout.visible = false;
    audio.setDread(0); audio.setPresence(0); audio.setMoving(false); audio.cancelLater(); haptics.stop();
    player.position.set(0, 0, 0.3); player.rotation.set(0, 0, 0);
  },

  /** opts.night: play that night (tests / menu); otherwise the saved current night. */
  start(opts = {}) {
    const dv = this.devRun = opts.dev ? { ...opts.dev } : null; // DEV page (dev.js)
    START_FLOOR = dv ? dv.length : 20;
    menu.hide();
    if (this.state === 'hub' || this.boarding || this.exploring || this.hallWalk) { yaw = pitch = 0; this.doorT = this.doorTarget = 0; elev.setDoor(0); } // up from the courtyard: facing the doors, and they are shut
    this.challenge = opts.challenge || null; this.lobby = null; if (mobile) mobile.full();
    this.night = clampNight(opts && opts.night != null ? opts.night : loadProgress().night);
    this.features = featuresForNight(this.night);
    if (dv) devFeatures(this.features, dv);
    else if (!this.challenge) setCurrentNight(this.night); // only sticks for unlocked nights
    this.resetRun();
    this.applyFeatures();
    this.stats = { saved: 0, leftBehind: 0, blocked: 0, humans: 0, impostors: 0, kicked: 0, home: 0, lost: 0 };
    this.glareUntil = 0;
    this.seed = this.challenge ? this.challenge.seed : (this.seed * 1103515245 + 12345) & 0x7fffffff;
    this.runSeed = this.seed; this.score.reset(); this.lesson = this.night === 1 && !dv && loadProgress().unlocked === 1 ? 0 : -1;
    this.buildSchedule(); crew.reset(this.seed); regulars.begin(!dv && !this.challenge); regulars.plan(this.schedule, this.night, this.seed);
    // one round per impostor in this run, plus two or three to throw back what is at the doors, all in the box; the gun is empty
    gear.reset(this.features, this.schedule.filter((e) => e.impostor).length + (this.spare ?? (this.night > 2 ? 3 : 2)), !!(dv && dv.ammo));
    if (dv && dv.ready) gear.ready();
    this.startT = this.t;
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
    // ...and long enough to empty the box and load, unless that is done sooner (see updateDescent)
    this.stateT = gear.done() ? (info.intro.length ? -4 : -1.2) : info.intro.length ? -14 : -9; this.gearHold = !gear.done();
    if (gear.waiting()) audio.later(() => gear.setLidHint(), 1500);
  },

  /** Things a night adds to / removes from the scene. Between runs only: the flashlight changes the light count. */
  applyFeatures() {
    const on = !!this.features.flashlight;
    if (on === flash.enabled) return;
    flash.setEnabled(on); gear.reset(this.features);
    if (on) warmFlash(); // compile everything with the extra light now, not when the first visitor walks up
  },
  toggleFlash() {
    if (!flash.enabled || this.paused || menuOpen() || ['intro', 'gameover', 'jumpscare'].includes(this.state)) return false;
    if (!gear.has('torch')) { gear.nag(); return false; } // still in the box: its lamp blinks
    if (flash.charge <= 0) { flash.set(false); lightSfx.toggle(false); haptics.play('dry', 'left'); return false; } // dead: it clicks, and that is all
    flash.toggle(); haptics.play('dry', 'left'); return flash.on;
  },
  /** Holster / draw the revolver, clip the torch to the chest / take it. */
  toggleWorn(id) {
    if (this.paused || menuOpen() || ['intro', 'gameover', 'jumpscare'].includes(this.state)) return false;
    if (!gear.has(id)) { if (gear.available(id)) gear.nag(); return false; }
    return gear.setWorn(id);
  },
  toggleCylinder() {
    if (this.paused || menuOpen() || ['intro', 'gameover', 'jumpscare'].includes(this.state)) return false;
    if (!gear.has('gun')) { if (gear.available('gun')) gear.nag(); return false; }
    return gear.cylinder();
  },

  // ---- power cuts (night 4+) ----
  /** Every cabin light change goes through here: without power only the emergency glow is left.
   *  v > 1 (gunshot flare) is seen in full either way. */
  cabin(v) {
    this.cabV = v;
    const p = this.power;
    if (p >= 1) { elev.setLight(v); return; }
    elev.setLight(v > 1 ? v : v * p + DARK.cabin * (1 - p));
    elev.light.color.copy(CAB_COLOR).lerp(CAB_DARK, v > 1 ? 0 : 1 - p);
    if (v <= 1) elev.lightPanel.material.color.multiplyScalar(0.12 + 0.88 * p);
  },
  setPower(p) {
    if (p === this.power) return;
    this.power = p;
    hemi.intensity = HEMI * (DARK.hemi + (1 - DARK.hemi) * p);
    if (p >= 1) elev.light.color.copy(CAB_COLOR);
    this.cabin(this.cabV);
  },
  beginOutage() {
    this.outage = { t: 0, stage: 'dying', corridor: this.corridor };
    audio.lightPop();
  },
  /** Back to mains at once (game over, restart, menu). */
  endOutage() {
    if (this.outage && this.outage.corridor) this.outage.corridor.setPower(1);
    this.outage = null; this.fogP = null; this.fogFrom = null; this.dead = null; this.faint = null;
    this.setPower(1);
  },
  /** The cabin has shut and is leaving: the lights stutter back on (the storey left behind stays dark). */
  restorePower() { this.dead = null; this.faint = null; if (this.outage && this.outage.stage !== 'back') { this.outage.stage = 'back'; this.outage.t = 0; } },
  updateOutage(dt) {
    const o = this.outage;
    if (!o) {
      if (this.entry && this.entry.dark && !this.entry.outDone && this.corridor && this.corridor.floor === this.entry.floor
        && (this.state === 'opening' || this.state === 'open') && this.doorT > 0.55) { this.entry.outDone = true; this.beginOutage(); }
      return;
    }
    if (this.state === 'jumpscare') return; // the scare owns the lights
    const t0 = o.t; o.t += dt;
    if (o.stage === 'dying') {
      const p = OUTAGE.die(o.t); this.setPower(p); if (o.corridor.setPower) o.corridor.setPower(p);
      if (o.t >= OUTAGE.dieT) {
        o.stage = 'out'; this.setPower(0); o.corridor.setPower(0);
        audio.lightPop(); lightSfx.powerDown(); this.armButton();
        this.fearPulse = Math.max(this.fearPulse || 0, 0.45); // the people with you flinch; whatever isn't people doesn't
      }
    } else if (o.stage === 'back') {
      if (t0 < 0.5 && o.t >= 0.5) lightSfx.powerUp();
      this.setPower(OUTAGE.back(o.t));
      if (o.t >= OUTAGE.backT) { this.outage = null; this.setPower(1); }
    }
  },
  // ---- CLOSE without power: it glows on its battery until you touch it, and then it may well go out. Press and press: it catches after a few.
  // The same for whoever is coming (nothing is given away), never together with doors that jam, and it always answers in time: see `late`.
  buttonDies: !DEBUG, dead: null, // (tests turn it on: tools/button.py)
  armButton() {
    const e = this.entry, all = this.devRun && this.devRun.dark === 'all'; this.dead = null; this.faint = null;
    if (!this.buttonDies || !e || (e.event && !all) || events.active || !(all || Math.random() < DEADBTN.chance)) { if (this.buttonDies && e && !e.event && Math.random() < DEADBTN.torch) this.faint = { due: true, v: null }; return; }
    if (all && (this.trouble || (this.entry.floor % 2 ? 'torch' : 'button')) === 'torch') { this.faint = { due: true, v: null }; return; }
    this.dead = { need: DEADBTN.min + Math.floor(Math.random() * (DEADBTN.max - DEADBTN.min + 1)), got: 0, last: -9, t: 0, ok: false };
  },
  // ---- the flashlight fails with somebody right in front of you: hit it (shake it, F, LIGHT) and it comes back. Never on a floor where CLOSE dies.
  updateTorch(dt) {
    const f = this.faint, v = this.visitor; if (!f || !f.due || !this.dark() || !v || v.entered || flash.fault || !['approach', 'wait'].includes(v.phase) || v.z < -5 || flash.level < 0.2 || this.litOf(v.inst) < 0.3) return;
    f.lit = (f.lit || 0) + dt; if (f.lit < 0.45) return; f.due = false; f.v = v; flash.falter(2 + Math.floor(Math.random() * 3), 6); audio.heartbeat(0.8);
    events.tip(renderer.xr.isPresenting || events.fakeVR ? tr('SHAKE THE FLASHLIGHT!', '¡SACUDE LA LINTERNA!') : how('HIT IT! PRESS F', 'HIT IT! TAP LIGHT', '¡PÉGALE! TOCA LUZ', '¡PÉGALE! TECLA F'), 3);
  },
  /** true: pressed, and nothing happened. */
  deadPress(hand) {
    const d = this.dead; if (!d || d.ok || !this.dark() || this.state !== 'open' || this.leaverInDoorway()) return false;
    const v = this.visitor, late = v && !v.entered && (v.phase === 'enter' || (v.phase === 'wait' && v.phaseT > (v.inst.waitTime ?? 2.5) + this.darkWait(v) - 0.5) || (v.run && (v.sure ?? -1.5) - v.z < v.run * 1.2) || v.z > (v.sure ?? 9) - 1.5);
    if (d.t - d.last > 0.13) { d.got++; d.last = d.t; }
    if (late || d.got > d.need) { d.ok = true; lightSfx.powerUp(); haptics.play('shutHard', hand); return false; }
    audio.dryClick(); if (d.got === 1) { audio.lightPop(); audio.heartbeat(0.7); if (!this.toldDead) { this.toldDead = true; events.ahead(how('DEAD! KEEP PRESSING!', 'DEAD! KEEP TAPPING!', '¡NO SIRVE! ¡SÍGUELE PICANDO!')); } } else { audio.buzz(); if (d.got > 2) audio.heartbeat(0.8); }
    this.doorShake = 0.12; return true;
  },
  /** How bright CLOSE is: 1 on, 0 off. */
  buttonGlow(dt) { const d = dud.failing || this.dead; if (!d || d.ok || (!this.dark() && d === this.dead)) return 1; if (d === this.dead) d.t += dt; if (!d.got) return 1; const s = d.t - d.last; return s < 0.09 || (s < 0.3 && Math.sin(d.t * 90) > 0.4) || Math.sin(d.t * 23) * Math.sin(d.t * 3.7) > 0.88 ? 1 : 0; },
  dark() { return !!this.outage && this.outage.stage === 'out'; },

  /** Flat screen: distance to whatever the view points at (a passenger's face, the cabin wall, or down the hall). */
  torchReach() {
    camera.getWorldPosition(camWorld); camera.getWorldDirection(_fv);
    let best = _fv.z < -0.6 ? (this.doorT > 0.5 ? 5 : 1.3) : 1.1;
    for (const p of this.passengers) {
      _cv.copy(p.inst.object.position).sub(camWorld); _cv.y = 0; const d = _cv.length();
      if (d > 0.1 && d < 2 && (_cv.x * _fv.x + _cv.z * _fv.z) / d > 0.9 * Math.hypot(_fv.x, _fv.z)) best = Math.min(best, d);
    }
    return best;
  },

  /** How lit a person / thing is by the flashlight. Eyes level; the chest counts for a bit less. */
  litOf(inst) {
    if (flash.level < 0.15 || !flash.enabled) return 0;
    if (inst.h && inst.h.head) inst.h.head.localToWorld(_hp.set(0, 0.12, 0));
    else { inst.object.getWorldPosition(_hp); _hp.y += 1.4; }
    const face = flash.lit(_hp); _hp.y -= 0.4;
    return Math.max(face, flash.lit(_hp) * 0.6);
  },
  /** Reflexes + eyelids / eye shine, after everybody has been posed this frame. */
  updateReactions(dt) {
    if (!flash.enabled) return;
    let squinter = null, shiner = null;
    const each = (r, inst, active) => {
      if (!r) return;
      if (active || r.k > 0.01) applyReact(r, inst.h, dt, active);
      const h = inst.h;
      if (!active || r.k < 0.3 || flash.level <= 0 || !h || !h.face || !h.face.mesh.visible) return;
      if (r.kind === 'shine') { if (!shiner || r.lit > shiner.lit) { shiner = r; r.h = h; } r.shown = true; }
      else if (r.kind !== 'blank' && r.kind !== 'hate' && (!squinter || r.lit > squinter.lit)) { squinter = r; r.h = h; }
    };
    const v = this.visitor;
    if (v && !v.entered) each(v.react, v.inst, v.phase === 'approach' || v.phase === 'wait' || v.phase === 'enter');
    for (const p of this.passengers) each(p.react, p.inst, !p.unmasked && !(p.fear > 0.3));
    flash.eyes(squinter, shiner);
  },
  /** A light-hater on a dark floor: true = it is held still this frame. When the light leaves it, it hurries for a moment. */
  lightHold(v, dt) {
    const r = v.react;
    v.rush = v.rush || 1;
    if (!r || r.kind !== 'hate' || !['approach', 'wait', 'enter'].includes(v.phase)) { v.rush = 1; return false; }
    if (!this.dark()) { r.held = false; v.rush = 1; return false; }
    if (r.lit > 0.35 || (r.held && r.lit > 0.2)) {
      r.holdT = (r.holdT || 0) + dt;
      if (r.holdT > 0.12) { r.held = true; r.froze = true; r.hurry = 1.7; v.rush = 1; return true; }
    } else { r.held = false; r.holdT = 0; }
    r.hurry = Math.max(0, (r.hurry || 0) - dt);
    v.rush += ((r.hurry > 0 ? 2.9 : 1) - v.rush) * Math.min(1, dt * 5);
    return false;
  },
  /** On a dark floor nobody steps in before you have had time to find them with the light. */
  darkWait(v) { return this.dark() ? (this.faint && this.faint.v === v ? 2.5 : 0) + 1.2 + (v.react && v.react.seenT < 1 ? 2.8 : 0) : 0; },
  /** A line for the death screen about what the flashlight showed, or would have. */
  lightTip(v) {
    const r = v && v.react; if (!r) return null;
    if (r.froze) return tr('It stood still in the light. It hurried in the dark.', 'Con la luz se quedaba quieto. A oscuras corría.');
    if (r.shown) return tr('Its eyes shone back at your flashlight.', 'Los ojos le brillaban con tu linterna.');
    if (v.sawDark && r.seenT < 0.5) return tr('You never put the light on its face.', 'Nunca le alumbraste la cara.');
    if (v.sawDark && r.kind === 'blank') return tr('The light in its face did not bother it.', 'La luz en la cara no le molestó.');
    return null;
  },

  next() {
    if (this.state === 'intro' || this.state === 'gameover' || this.state === 'win') { audio.click(); this.start(); }
  },

  /** The first screen. Somebody who has been through the arrival starts in the courtyard (hub.js); before that, and for a friend's challenge, a page. */
  get hubbed() { return (DEBUG ? params.has('hub') : !arrival.due) && !(challenge && !menu.greeted); },
  toTitle(at) {
    this.lobby = null; if (this.hubbed) { this.enterHub(at); return; }
    this.resetRun();
    this.doorTarget = 0; this.doorT = 0; elev.setDoor(0);
    if (mobile) this.openLobby();
    this.intro();
  },

  // ---- the courtyard as the first screen (hub.js)
  /** at: 'mirror' puts you in front of it, otherwise beside the fountain, the elevator lit in front of you. */
  enterHub(at) {
    this.reworded = false; this.resetRun(); menu.hide(); panel.mesh.visible = false; nightCard.hide(); this.schedule = []; this.floor = 1; this.toFloor = 0; this.devRun = null; this.challenge = null; if (mobile) mobile.open();
    if (this.corridor) this.corridor.dispose(); this.corridor = this.makeCorridorFor(1); this.fogFrom = null; this.fogP = null;
    this.doorT = this.doorTarget = 1; elev.setDoor(1); elev.setLight(1); elev.setDisplay(1); this.furnish(true); this.corridor.live = true; this.corridor.board.refresh();
    this.setState('hub'); this.exploring = true; this.left = true; this.told = 0;
    if (at === 'mirror') standAt(HUB.mirror[0] - 0.25, HUB.mirror[2] - 1.7, Math.PI - 0.1); else standAt(...HUB.start, Math.PI);
  },
  /** The stall, the clock, the mirror. company: those you saved, a night later (not when tonight's are here). */
  furnish(company, pay = 0) {
    const c = this.corridor; if (!c || !c.solids) return; if (!c.stall) c.stall = createStall({ parent: c.group, pay });
    if (!c.hub) c.hub = createHub({ patio: c, company, hints, inVR: () => renderer.xr.isPresenting, go: (n) => this.goUp(n), dress: () => menu.onAction('look'), lift: () => { this.blink = 0.7; } });
    const L = this.shared; c.board.share = L && !renderer.xr.isPresenting ? () => share(L) : null;
  },
  /** Out in the courtyard, whichever way you got there. */
  get walkPace() { return (menu.settings.moveSpeed || 1.2) / 1.2; },
  get outside() { return (this.state === 'hub' || this.state === 'win') && !!this.exploring && !this.boarding && !!(this.corridor && this.corridor.hub); },
  /** One of the two (story.js), as a film, and its title; then the page of the night. */
  ending(id, keep = true) { const E = ENDINGS[id], es = spanish() ? 1 : 0; hints.hush(); events.hushTip(); arrival.card = [tr(`ENDING ${E.n} OF 2`, `FINAL ${E.n} DE 2`), E.name[es], E.sub[es]]; arrival.play(() => { if (keep) story.end(id); this.doorT = this.doorTarget = 1; elev.setDoor(1); this.cabin(1); if (keep && this.final) { this.setState('win'); this.openMenu('win', { stats: { ...this.stats }, floors: START_FLOOR, ...this.final }); } else this.toTitle(); }, [E.film, 'card']); },
  /** The film that comes after tonight, the first time; then whatever you had asked for. False: there is none. */
  tale(then) { if (this.state !== 'win' || this.devRun || this.challenge) return false; const f = story.after(this.night); if (!f) return false; const n = this.night; menu.hide(); arrival.play(() => { story.saw(n); then(); }, [f]); return true; },
  /** Straight into the night chosen on the clock. */
  goUp(night) { if (!this.outside) return; this.boarding = { t: 0, night: night || this.corridor.hub.sel, fast: true }; hints.hush(); audio.ding(); },
  updateOutside(dt) {
    const b = this.boarding;
    if (b) { // the doors shut behind you, black for a breath, twentieth floor
      if (!b.fast && this.doorT > 0) return; b.t += dt; this.veil(Math.min(1, b.t / 0.4)); if (b.t > 0.5) { menu.onAction('start', { night: b.night }); }
      return;
    }
    if (this.blink > 0) { this.blink -= dt; elev.setLight(this.blink <= 0 || Math.sin(this.blink * 31) > 0 ? 1 : 0.15); }
    if (!this.outside) return; const hub = this.corridor.hub; camera.getWorldPosition(camWorld); camera.getWorldDirection(gazeW); hub.update(dt, camWorld, gazeW, menu.visible); if (!this.outside || menu.visible) return;
    if (this.told >= 0 && (this.told += dt) > 1.6) { this.told = -1; hints.say(renderer.xr.isPresenting ? tr('Walk into the elevator to begin', 'Entra al elevador para empezar') : how('Walk into the elevator, or press ENTER', 'Walk into the elevator, or tap PLAY', 'Entra al elevador, o toca JUGAR', 'Entra al elevador, o aprieta ENTER'), { id: 'walk', max: 3, secs: 5 }); }
    if (camWorld.z < -1.7) this.left = true; else if (this.left && camWorld.z > -0.3) { this.exploring = false; this.boarding = { t: 0, night: hub.sel }; this.doorTarget = 0; audio.door(); hints.hush(); }
  },

  // ---- behind the first screen of a phone: a lit hall, the shut doors, and somebody who is closer every time the light fails ----
  openLobby() {
    yaw = pitch = 0; this.entry = null; this.schedule = []; this.floor = 13; if (this.corridor) this.corridor.dispose(); this.corridor = this.makeCorridorFor(13); elev.setDisplay(13);
    scene.fog.color.setHex(this.corridor.theme.fog); scene.background.setHex(this.corridor.theme.fog); this.lobby = { t: 3, i: -1, dark: 0, last: null };
  },
  updateLobby(dt) {
    const L = this.lobby; if (!L || this.state !== 'intro') return; const c = this.corridor, at = [-9, -5, -2.7, STOP_Z], w = this.visitor;
    if (w && L.i >= 0) { // its face in the middle of a window, whatever way it likes to stand
      const o = w.inst.object, h = w.inst.h && w.inst.h.head; o.updateWorldMatrix(true, true); (h || o).getWorldPosition(_hp);
      o.position.x += L.side * Math.min(0.85, 0.27 * (0.3 - _hp.z) / 1.36) - _hp.x;
    }
    if (L.dark > 0) { // while it is dark: nobody sees it move
      const was = L.dark; L.dark -= dt; if (c.setPower) c.setPower(L.dark > 0 ? 0 : 1);
      if (was > 0.2 && L.dark <= 0.2) {
        L.i++; if (L.i >= at.length) { L.i = -1; this.clearVisitor(); L.t = 5; return; }
        if (!this.visitor) { const list = MONSTERS.filter((m) => LOBBY.includes(m.id) && m !== L.last); L.last = list[Math.floor(Math.random() * list.length)]; L.side = Math.random() < 0.5 ? -1 : 1; this.spawnVisitor(L.last, Math.floor(Math.random() * 1e6)); }
        const v = this.visitor; if (v) { v.z = at[L.i]; v.x = 0; if (v.phase !== 'wait') this.callPhase(v, 'wait'); v.inst.object.position.set(v.x, 0, v.z); v.shown.copy(v.inst.object.position); }
      }
      return;
    }
    L.t -= dt; if (L.t <= 0) { L.t = L.i === at.length - 2 ? 6.5 : 3.6; L.dark = 0.42; this.flicker(0.4, 0.8); audio.lightPop(); }
  },

  descend() {
    this.autoCloseAt = null;
    for (const p of this.passengers) if (p.impostor && p.state !== 'leaving') p.floors++;
    for (const b of this.bodies.slice()) {
      if (b.out) { if (b.far) this.riding.push(b.inst.object); this.removeBody(b, b.far); } // it stays on that floor (a far one is seen riding away with it)
      else if (b.impostor) b.floors++;
    }
    for (const id of [...this.grabs.keys()]) this.grabEnd(id);
    this.setState('descending');
    this.restorePower();
    this.doorTarget = 0;
    audio.setMoving(true);
    audio.thunk();
    audio.setDread(0.1);
    elev.setDisplay(this.floor > START_FLOOR ? START_FLOOR : this.floor, '▼');
    // build the storey below now; it slides up into place while the old one slides away
    if (this.nextCorridor) this.nextCorridor.dispose();
    this.dropShaft();
    const here = this.schedule.find((e) => e.floor === this.floor);
    this.toFloor = Math.max(1, here && here.to ? here.to : this.floor - 1);
    const d = this.drops = this.floor - this.toFloor;
    this.rideT = (DESCENT_TIME[d] || 1.6 * d + 2) * (0.92 + Math.random() * 0.2);
    // the storeys it does not stop at slide past the windows
    for (let k = 1; k < d; k++) { const c = this.makeCorridorFor(this.floor - k); c.group.position.y = -COR.storey * k; this.shaft.push({ c, at: COR.storey * k }); }
    this.nextCorridor = this.makeCorridorFor(this.toFloor);
    this.nextCorridor.group.position.y = -COR.storey * d;
    if (this.nextCorridor.setTall) this.nextCorridor.setTall(false);
    this.travel = 0;
  },

  /** Returns the corridor whose lights/fog should be active right now. */
  activeCorridor() {
    if (this.falling) return this.falling; // (ev/cable.js)
    if (this.state === 'descending' && this.nextCorridor && this.travel > COR.storey * 0.5) {
      const k = Math.round(this.travel / COR.storey), p = this.shaft.find((q) => Math.round(q.at / COR.storey) === k);
      return p ? p.c : this.nextCorridor;
    }
    return this.corridor || this.nextCorridor;
  },

  /** People (and bodies) left on a storey: they slide away with it and are freed once it is out of sight. */
  riding: [],
  dropRiding() { for (const o of this.riding) disposeObject(o); this.riding = []; },

  /** Storeys being passed without stopping. */
  shaft: [],
  dropShaft() { for (const p of this.shaft) p.c.dispose(); this.shaft = []; this.passed = 0; },

  /** While somebody talks to you the cabin crawls, and it does not get there before you have answered (or let it pass) and heard the reply. */
  pace: 1,
  talkPace(dt) {
    const T = this.rideT || DESCENT_TIME[1], slow = this.stateT > 0 && !events.active && crew.talk.busy, want = slow ? Math.max(0, Math.min(0.35, 0.85 - this.stateT / T)) : 1;
    this.pace += (want - this.pace) * Math.min(1, dt * (slow ? 5 : 2)); return this.pace;
  },

  updateDescent() {
    const T = this.rideT || DESCENT_TIME[1], total = COR.storey * (this.drops || 1);
    if (this.gearHold && this.stateT < -1.2 && this.t - this.startT > 4 && gear.done()) { this.gearHold = false; this.stateT = -1.2; }
    if (this.stateT > 0) this.gearHold = false; // it left with things still in the box: no more waiting (events look at this)
    const u = Math.max(0, Math.min(1, this.stateT / T)); // stateT < 0: held (night title card)
    const s = total * (0.5 - 0.5 * Math.cos(Math.PI * u)); // ease in / ease out
    const speed = Math.sin(Math.PI * u);
    if (this.stateT > 0 && this.stateT - this.dtLast <= 0) haptics.play('liftStart'); // first moving frame
    this.travel = s;
    if (this.corridor) this.corridor.group.position.y = s;
    if (this.nextCorridor) {
      this.nextCorridor.group.position.y = s - total;
      if (this.nextCorridor.setTall) this.nextCorridor.setTall(s > total - COR.storey * 0.5); // courtyard: see patio.js
    }
    for (const p of this.shaft) { p.c.group.position.y = s - p.at; p.c.group.visible = Math.abs(s - p.at) < COR.storey * 1.3; }
    if (this.corridor) this.corridor.group.visible = s < COR.storey * 1.3;
    // rattling cabin, stronger at full speed
    // smooth low-frequency sway (per-frame random noise reads as glitching in a headset)
    elev.group.position.y = (Math.sin(this.t * 9.1) * 0.0012 + Math.sin(this.t * 3.7) * 0.0008) * (0.25 + speed);
    elev.group.rotation.z = Math.sin(this.t * 2.3) * 0.0007 * speed;
    if (this.stateT >= 0 && this.stateT < 0.25) elev.group.position.y -= Math.sin(this.stateT / 0.25 * Math.PI) * 0.006; // start jolt
    if (Math.random() < 0.008 * speed) this.cabin(0.35); else this.cabin(1);
    const pass = Math.min(this.drops || 1, Math.round(s / COR.storey));
    if (pass !== this.passed) { this.passed = pass; elev.setDisplay(this.floor - pass, '▼'); if (pass < this.drops) audio.passFloor(); }
    if (u >= 1) {
      this.dropShaft(); this.dropRiding();
      elev.group.position.y = 0; elev.group.rotation.z = 0;
      if (this.corridor) this.corridor.dispose();
      this.corridor = this.nextCorridor; this.nextCorridor = null;
      this.corridor.group.position.y = 0;
      this.arrive();
    }
  },

  arrive() {
    this.floor = this.toFloor || this.floor - 1; this.toFloor = 0;
    this.travel = 0;
    elev.setDisplay(this.floor);
    audio.setMoving(false);
    audio.ding();
    audio.thunk(); haptics.play('liftStop');
    const entry = this.schedule.find((e) => e.floor === this.floor);
    if (!this.corridor || this.corridor.floor !== this.floor) {
      if (this.corridor) this.corridor.dispose();
      this.corridor = this.makeCorridorFor(this.floor);
    }
    this.corridor.group.position.y = 0;
    scene.fog.color.setHex(this.corridor.theme.fog);
    scene.background.setHex(this.corridor.theme.fog);
    if (entry && entry.repeat) elev.setDisplay(entry.repeat); // (the same floor again)
    this.clearVisitor(); elev.glass.age(); // what is on the glass dries
    for (const b of this.bodies.slice()) if (b.out) this.removeBody(b);
    if (this.floor === 1) { if (this.features.basement && !this.sunk && !this.passengers.some((p) => p.impostor && p.state !== 'leaving') && !this.bodies.some((b) => b.impostor && !b.out)) { this.sunk = true; this.below.sink(); return; } this.setState('opening'); this.doorTarget = 1; audio.door(); return; }
    if (entry && entry.def) { this.spawnVisitor(entry.def, entry.seed, entry.impostor, entry.back); this.visitor.regular = entry.regular || null; disguise.wear(this.visitor, entry); if (!this.farStart) this.comeFrom(entry); }
    this.entry = entry; dud.roll(entry);
    // small things that happen on a floor by themselves: always on an empty one, now and then on the others
    if (this.corridor.life && !this.farStart && !(entry && entry.event && entry.event !== 'door')) { const q = makeRng((((entry && entry.seed) || this.floor * 77) ^ 0x57a1) >>> 0); q(); q(); const nobody = !(entry && entry.def), n = q(), m = q(); if (nobody || n < 0.35) this.corridor.life.stir(m < 0.3 ? 'open' : m < 0.52 ? 'slam' : m < 0.7 ? 'rattle' : m < 0.84 ? 'rat' : 'lamps', this.visitor && this.visitor.room); }
    if (this.corridor.life) this.corridor.life.kick(0.55); // the lift has just stopped: everything that hangs still swings
    this.setState('opening');
    this.doorTarget = 1;
    audio.later(() => audio.door(), 600);
  },

  /** How far away they are when the doors open, and how fast they come. The same for people and for the others: it must say nothing.
   *  Close enough that there are only a few seconds to decide; further on the first two floors ever, on dark floors, and when somebody aboard gets off here. */
  comeFrom(entry) {
    const v = this.visitor; if (!v) return; const r = makeRng((entry.seed ^ 0x51de) >>> 0); r(); r(); const a = r(), n = Math.min(this.night, 6), i = this.schedule.indexOf(entry);
    const off = this.features.crew !== 'off' && this.passengers.some((p) => p.crew && p.state === 'standing' && p.crew.dest >= this.floor);
    let z = -(4.6 + (1 - n / 6) * 2.2 + a * 2.6), k = 1.2 + n * 0.04 + r() * 0.15;
    if (entry.of) { for (const p of this.passengers) if (p.crew && p.state === 'standing' && p.crew.dest >= this.floor) p.crew.dest = this.floor - 1; // (nobody gets off at the floor you just left)
      v.pace = 1; v.z = z = DESPAIR.close[entry.level || 0]; v.inst.object.position.z = z; v.shown.copy(v.inst.object.position); return; }
    if (off) { z = -12.5; k = 1.1; } else if (this.night === 1 && i < 2) { z = -9.5; k = 1.1; } else if (entry.dark) { z = -(7.5 + a * 2); k = 1.1; }
    // ...and more often than not they come out of a room: its door opens, the light falls across the hall, and then they are there
    const L = this.corridor.life, fits = !['butcher', 'twins', 'crawler', 'spider-arms', 'stare', 'novia', 'recien-casada', 'festejado', 'nino'].includes(v.def.id) || (!!v.inst.mask && v.def.id !== 'twins'); // (too wide or too long for the bend; the twins not even dressed up as one: unmasked in the bend they came out one behind the other)
    if (L && L.rooms.length && fits && !off && (!entry.event || entry.event === 'door' || entry.event === 'peek') && !(this.night === 1 && i < 1) && r() < 0.7) {
      let o = L.rooms.slice().sort((p, q) => Math.abs(p.zm - PATH - z) - Math.abs(q.zm - PATH - z))[0]; if (entry.event === 'peek') o = L.rooms[1]; z = o.zm - PATH;
      v.room = o; v.life = L; v.wrap = new THREE.Group(); v.wrap.name = 'way out'; this.corridor.group.add(v.wrap); v.wrap.add(v.inst.object); v.wrap.visible = false; hallPath(o, z, v.x, v.wrap);
    }
    v.pace = k; v.z = z; v.inst.object.position.z = z; v.shown.copy(v.inst.object.position);
  },

  /** The revolver is in your hand (not in the box, not on your belt). */
  get armed() { return gear.has('gun') && !gear.worn.gun; },

  /** Out of the room and into the hall (hall.js): the door, the bend, the shadow. Every frame, whatever else moves them. */
  leaveRoom() {
    const v = this.visitor; if (!v || !v.room) return; const o = v.room, L = v.life, P = v.wrap; if (v.inst.object.parent !== P) return;
    if (this.travel < 0.05 && o.want === 0 && !v.shutIn && (v.phase === 'rejected' || (this.doorT > 0.3 && this.state !== 'descending'))) L.swing(o, 1, v.phase === 'rejected' ? 0.22 : 0.75);
    const at = hallPath(o, v.z, v.x, P); P.visible = o.k > 0.01;
    L.cast(o, at.x, at.z, this.corridor.power ?? 1);
    if (o.want > 0 && !v.shutIn && at.u > PATH - 0.35 && v.phase === 'rejected' && v.vel < 0) { v.shutIn = true; L.swing(o, 0, 0.6); } // went back in, and shut the door
  },

  spawnVisitor(def, seed, impostor = false, again = false) {
    const rng = makeRng(seed);
    let inst;
    let worn = null; try { const c = makeCtx(rng), mk = c.makeHumanoid; if (def.kind === 'monster') c.makeHumanoid = (o) => { worn = worn || o; return mk(o); }; inst = def.build(c); } catch (err) { console.error('visitor build failed', def.id, err); return; }
    if (!inst || !inst.object) return;
    const v = {
      def, inst, rng, phase: 'approach', phaseT: 0, t: 0, z: SPAWN_Z, x: rng.range(-0.15, 0.15),
      walkPhase: 0, lastStep: 0, active: false, entered: false, impostor, vel: 0, seed, again, look: worn, // (look: what it wears, for its disguise)
    };
    if (flash.enabled) v.react = makeReact(def, impostor, seed);
    inst.object.position.set(v.x, 0, v.z);
    if (!inst.ownsTransform) inst.object.rotation.y = 0;
    v.shown = inst.object.position.clone(); v.shownRy = inst.object.rotation.y; // continuity guard (see keepContinuous)
    this.corridor.group.add(inst.object); // rides up with this storey when the cabin leaves
    this.visitor = v;
    if (def.kind === 'human' && !impostor && !again) this.stats.humans++;
    if (again && impostor && inst.h && inst.h.face) inst.h.face.frozen = true; // it wears a face you know, and forgets to blink
    this.callPhase(v, 'approach');
  },

  clearVisitor() {
    if (this.presence) { this.presence = 0; audio.setPresence(0); }
    if (this.visitor && !this.visitor.entered) disposeObject(this.visitor.inst.object);
    if (this.visitor && this.visitor.real && !this.visitor.unmasked) disposeObject(this.visitor.real.object);
    this.visitor = null;
  },

  callPhase(v, p) {
    v.phase = p; v.phaseT = 0;
    try { v.inst.onPhase && v.inst.onPhase(p, this.sInfo(v)); } catch (e) { console.error(e); }
  },

  disposeLater(o) { audio.later ? setTimeout(() => disposeObject(o), 1500) : disposeObject(o); },
  sInfo(v) {
    camera.getWorldPosition(camWorld);
    const o = v.inst.object.position, S = this._s || (this._s = { player: new THREE.Vector3(), cam: camera });
    S.t = v.t; S.phase = v.torn >= 9 && v.phase === 'enter' ? 'approach' : v.unmasked && ['turn', 'approach', 'wait', 'enter'].includes(v.phase) ? 'rejected' : v.phase; // (out of its disguise: no more manners)
     S.phaseT = v.phaseT; S.z = v.z; S.walkPhase = v.walkPhase; S.moving = v.moving;
    S.lit = v.react ? v.react.lit : 0; S.dark = this.dark();
    S.scareT = this.scare ? this.scare.t : 0; S.scareStage = this.scare ? this.scare.stage : null; S.vel = v.vel || 0;
    S.dist = Math.hypot(o.x - camWorld.x, o.z - camWorld.z); S.player.copy(camWorld);
    return S;
  },

  /** A body is being dragged / shoved through the doorway (the door sensor keeps the doors open). */
  bodyBusy() {
    if (this.grabs.size) return true;
    return this.bodies.some((b) => b.rd && !b.out && (b.rd.slideT > 0 || (!b.rd.sleeping && b.rd.minZ() < -1.0)));
  },

  /** True while someone getting off is still inside the cabin or in the doorway. */
  leaverInDoorway() { return this.passengers.some((p) => p.state === 'leaving' && p.z > -1.4); },

  /** hand: 'left' | 'right' when a controller pressed it. */
  pressClose(hand) {
    elev.pressAnim(1); audio.later(() => elev.pressAnim(0), 150);
    if (this.paused || menuOpen()) return;
    haptics.play('button', hand); // the same click whether or not the door obeys
    if (this.state === 'last') { if (!this.last.close()) audio.buzz(); return; }
    if (this.state === 'below') { if (this.below.close()) { audio.click(); audio.door(); } else audio.buzz(); return; }
    if (events.press(hand)) return;
    if (this.deadPress(hand) || dud.press(hand)) return;
    const canClose = this.state === 'open' || (this.state === 'opening' && this.floor !== 1);
    if (canClose) crew.keep();
    if (!canClose || this.leaverInDoorway()) { audio.buzz(); return; }
    const vv = this.visitor;
    if (vv && ((vv.phase === 'enter' && vv.z > -1.5) || vv.z > vv.sure)) { // too late: it's already in the doorway, the sensor keeps the door open
      vv.pressed = true;
      audio.buzz(); this.doorShake = 0.25; return;
    }
    audio.click();
    this.setState('closing');
    this.doorTarget = 0;
    audio.door();
    const v = this.visitor;
    if (v && !v.entered) {
      if (v.twin) events.KINDS.copy.closed(v); // (copy.js)
      else if (v.def.kind === 'monster' || v.impostor) this.score.keptOut(-v.z); else this.score.refused();
      if (v.twin) { /* counted */ } else if (v.def.kind === 'monster' || v.impostor) this.stats.blocked++;
      else if (v.z > -9) this.stats.leftBehind++; // only counts if they got close enough to see you do it
      v.slam = { t: 0, cool: 0.4, hits: 0, freeze: v.z > -3 ? 0.35 + v.rng() * 0.25 : 0.12, startZ: v.z };
      if (v.def.kind === 'human' || v.inst.mask) fright.refused(); v.vel = v.moving ? (v.moveSpeed ?? (v.inst.speed ?? 1.1)) : 0; // carries on at the pace it had
      this.callPhase(v, 'rejected');
    }
  },

  updateVisitor(dt) {
    const v = this.visitor; if (!v) return;
    const inst = v.inst, o = inst.object;
    contact.undo(v); if (inst.fr) fright.undo(inst);
    if (v.hurt) { if (v.react) undoReact(v.react); if (this.updateHurt(v, dt)) return; }
    if (v.react) {
      undoReact(v.react);
      v.react.lit = this.doorT > 0.3 ? this.litOf(inst) : 0;
      if (this.dark()) v.sawDark = true;
      if (this.lightHold(v, dt)) { v.vel = 0; v.moving = false; return; } // caught in the light: not a hair moves
    }
    v.t += dt; v.phaseT += dt;
    if (v.holdT > 0) v.holdT -= dt; // busy with somebody in the hall (crew.js)
    const speed = v.run || (inst.speed ?? 1.1) * (v.rush || 1) * (v.weak || 1) * (v.phase === 'approach' ? v.pace || 1 : 1); // (v.run, cad, rig: somebody running, ev/two.js)
    if (v.rig) v.rig.undo(); unact(inst);
    v.moving = false; v.moveSpeed = speed; if (inst.h && (v.def.kind === 'human' || inst.mask)) inst.h.paceK = v.cad ? 1 : paceFor(v.phase === 'enter' ? v.run || 1 : v.phase === 'rejected' ? Math.abs(v.vel || 0) : speed);
    if (v.phase === 'approach') {
      if ((this.doorT > (v.pace ? 0.35 : 0.5) || v.walks || (!v.pace && v.z > -12)) && !(v.holdT > 0) && !(v.room && v.room.k < 0.6)) {
        v.walks = true; // starts walking once the doors open
        v.z = Math.min(STOP_Z, v.z + speed * dt); v.moving = true;
        if (v.z >= STOP_Z) { this.callPhase(v, 'wait'); v.vel = 0; }
      }
    } else if (v.phase === 'wait') {
      if (v.phaseT > (inst.waitTime ?? 2.5) + (v.react ? this.darkWait(v) : 0) + (v.flinchT || 0) && this.state === 'open') this.callPhase(v, 'enter');
    } else if (v.phase === 'turn') { // CLOSE did not obey, and it stops pretending where it stands (dud.js)
      v.vel = 0; if (v.phaseT > (inst.turns || MASK.turns)) { v.turned = true; v.rush = 1.3; const w = v.after === 'wait'; this.callPhase(v, w ? 'wait' : 'approach'); if (w) v.phaseT = (inst.waitTime ?? 2.5) + (v.flinchT || 0) - 0.9; }
    } else if (v.phase === 'enter') {
      v.z = Math.min(ENTER_Z, v.z + (v.run || (v.torn >= 9 ? MASK.rush : 1.0)) * dt); v.moving = true; if (v.torn >= 9) v.moveSpeed = 2.4;
      if (v.z > -1.15 && this.state === 'open') {
        if (v.def.kind === 'monster') { if (v.real && !v.unmasked && !v.torn) { disguise.tear(v); v.torn = 0.001; } if (v.torn == null || v.torn >= 9) { this.jumpscare(); return; } v.torn += dt; v.z = -1.15; v.moving = false; if (v.torn > 1.2) disguise.drop(v); }
        if (v.z >= ENTER_Z) this.boardPassenger(v);
      }
    }
    if (v.phase === 'rejected') this.updateRejected(v, dt); // moves v.z before the root is placed (no one-frame lag)
    if (!inst.ownsTransform) { o.position.z = v.z; o.position.x = v.x; }
    if (v.moving) {
      v.walkPhase += dt * Math.max(0.3, Math.abs(v.moveSpeed)) * (v.cad || (v.inst.h && (v.def.kind === 'human' || v.inst.mask) ? cadence(v.inst.h) : 5.2)); // (nobody slides: the step fits the speed) legs keep up with a rush, slow down for a creep
      const stepIdx = Math.floor(v.walkPhase / Math.PI);
      if (stepIdx !== v.lastStep) {
        v.lastStep = stepIdx;
        if (inst.step) inst.step(this.sInfo(v)); else audio.step(o.position, 0.4);
      }
    }
    if (inst.h && inst.gait !== 'custom') {
      if (v.moving) walkCycle(inst.h, v.walkPhase, 1); else idlePose(inst.h, v.t);
    }
    if (v.phase === 'rejected') this.rejectedPose(v, dt);
    try { inst.update && inst.update(dt, this.sInfo(v)); } catch (e) { console.error(e); }
    actVisitor(v, dt); this.stirAir(v.inst, dt); if (inst.fr && inst.h) { inst.fr.lvl = Math.max(0, inst.fr.lvl - dt * (inst.fr.hold > 0 || inst.fr.fresh ? 0 : 0.5)); if (v.phase === 'approach' || v.phase === 'wait') fright.pose(inst, dt, inst.fr.lvl, { inside: false }); }
    if (v.rig) v.rig.pose(dt, v.walkPhase);
    this.keepContinuous(v, dt);
    this.doorCollide(v);
    v.shown.copy(o.position); v.shownRy = o.rotation.y;
    contact.update(v, dt); // hands and face on the glass, and what they leave there
    // dread rises as things get close
    const s = this.sInfo(v);
    audio.setDread(Math.max(0.1, 1 - s.dist / 12) * (v.def.kind === 'monster' ? 1 : 0.4));
    // something is right outside the shut door (only AFTER you rejected it: it must not give the answer away)
    const atDoor = v.phase === 'rejected' && v.def.kind === 'monster' && this.doorT < 0.5 && this.travel < 0.8;
    const pres = atDoor ? (v.contact ? 1 : Math.max(0.35, 1 - (DOOR_FACE_Z - o.position.z) / 8)) : 0;
    if (Math.abs(pres - (this.presence || 0)) > 0.05 || (pres === 0 && this.presence)) { this.presence = pres; audio.setPresence(pres); }
    if (atDoor && v.contact) {
      this.beatT = (this.beatT || 0) - dt;
      if (this.beatT <= 0) { this.beatT = 0.85 - 0.25 * Math.min(1, v.slam.t / 6); const bk = 0.45 + 0.3 * Math.min(1, v.slam.t / 6); audio.heartbeat(bk); haptics.play('heartbeat', 'both', bk); }
    }
  },

  /** Washing, balloons, papers: whoever goes past moves them (sway.js). */
  stirAir(inst, dt) { const L = this.corridor && this.corridor.life; if (!L || !L.sway) return; inst.object.getWorldPosition(airV); this.corridor.group.worldToLocal(airV); L.pass(inst, airV.x, airV.z, dt); },

  /** Safety net against teleports: whatever moved the root this frame (the engine or the visitor's own
   *  update), it may not jump. A visitor that writes an absolute position (e.g. "pressed to the glass at
   *  z -1.4") is carried there at the speed the engine's own motion has right now, so it rushes instead of
   *  snapping. The jumpscare is not covered (the engine drives it). */
  keepContinuous(v, dt) {
    const o = v.inst.object;
    if (!v.shown) { v.shown = o.position.clone(); v.shownRy = o.rotation.y; return; }
    if (this.noGuard) return; // tools/continuity.py NOGUARD=1: see the visitor's own motion, unguarded
    const cap = v.phase === 'rejected'
      ? Math.min(0.14, Math.max(0.7, Math.abs(v.vel || 0) * 1.25) * dt + 0.004)
      : 0.14;
    _cv.subVectors(o.position, v.shown);
    const len = _cv.length();
    if (len > cap) o.position.copy(v.shown).addScaledVector(_cv, cap / len);
    const dr = angDiff(v.shownRy, o.rotation.y), rcap = 0.16; // (nobody spins round in a frame)
    if (Math.abs(dr) > rcap) o.rotation.y = v.shownRy + Math.sign(dr) * rcap;
  },

  /** Closed (or closing) doors are solid: anything crossing the door's outer face is pushed back out and
   *  the push is kept (v.z moves too), so a body resting on the door doesn't bounce frame to frame.
   *  While the doors are still sliding shut the push is eased over a few frames (a pose change, a raised
   *  arm, must not knock the whole body back in one frame); once shut it is exact. */
  doorCollide(v) {
    const blocking = !(this.doorT > 0.97 && this.state !== 'closing' && this.state !== 'descending');
    const o = v.inst.object;
    // early-out on the object's real position: some monsters place their own root (leaning, peeking)
    if (!blocking || o.position.z < DOOR_FACE_Z - 2.5) { v.contact = false; return false; }
    o.updateMatrixWorld(true);
    visBox.setFromObject(o);
    v.front = visBox.max.z - o.position.z;
    let over = visBox.max.z - DOOR_FACE_Z;
    if (over > 0) {
      const push = this.doorT > 0.05 ? Math.min(over, 0.05) : over;
      o.position.z -= push;
      // keep the engine's z in step only when it actually drives the root (a pack that sets its own z would make v.z drift away)
      if (!v.inst.ownsTransform && Math.abs(v.z - (o.position.z + push)) < 0.01) v.z -= push;
      over -= push;
    }
    v.contact = over > -0.035;
    // really against the glass (pushed back this frame); packs that place their own root keep a small stand-off
    v.touching = over > (v.inst.ownsTransform ? -0.14 : -0.004);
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

  /** Accelerate / brake v.vel toward a speed that gets it `dist` metres further (no brake = it doesn't slow down). */
  rushTo(v, dist, vmax, acc, brake, dt) {
    if (v.weak) vmax *= v.weak; // (it has been shot)
    const want = dist <= 0 ? 0 : brake ? Math.min(vmax, Math.sqrt(2 * brake * dist)) : vmax;
    const dv = want - v.vel;
    v.vel += Math.max(-(brake || acc) * 1.5 * dt, Math.min(acc * dt, dv));
    v.z += v.vel * dt;
  },

  /** Door shut in its face: it comes at the door with its own kind of motion (always moving, never
   *  snapping), then attacks it. Runs before the root is placed; the pose part is rejectedPose(). */
  updateRejected(v, dt) {
    const sl = v.slam; if (!sl) return;
    sl.t += dt; sl.cool -= dt;
    const own = v.inst.ownsTransform;
    const style = sl.style || (sl.style = this.attackStyle(v));
    if (v.front == null) { const o = v.inst.object; o.updateMatrixWorld(true); visBox.setFromObject(o); v.front = Math.max(0.05, Math.min(0.9, visBox.max.z - o.position.z)); }
    const shut = this.doorT <= 0.35;
    // distance to the glass (or, while the doors are still sliding shut, to the threshold)
    const face = shut ? DOOR_FACE_Z - v.front : STOP_Z + 0.05;
    const dist = face - v.z;
    const fast = Math.abs(v.vel);
    if (this.travel > 0.5) { v.vel = 0; return; } // the cabin has left
    if (sl.t < sl.freeze) { // a beat of stillness: it saw the doors move
      this.rushTo(v, 0, 0, 0, 9, dt);
    } else if (style === 'human') {
      if (!sl.giveUp && (sl.t > 6.5 || (sl.knocks || 0) >= 3)) sl.giveUp = sl.t;
      if (sl.giveUp) {
        if (!own) {
          const o = v.inst.object;
          o.rotation.y += angDiff(o.rotation.y, Math.PI) * Math.min(1, dt * 2.5);
          if (sl.t - sl.giveUp > 0.8) v.vel = Math.max(-0.85, v.vel - 1.2 * dt); // turns round and walks away
          else v.vel -= Math.sign(v.vel) * Math.min(Math.abs(v.vel), 3 * dt);
          v.z += v.vel * dt;
        }
      } else {
        this.rushTo(v, dist + 0.02, 1.05, 1.4, 1.6, dt); // walks up until a hand is on the glass
        if (shut && dist < 0.32 && sl.cool <= 0) { sl.cool = 2.3 + v.rng() * 0.8; sl.knocks = (sl.knocks || 0) + 1; sl.knockT = 0; this.doorImpact(v, 'knock'); }
      }
    } else if (style === 'press') {
      // far: it glides at you faster than its legs move; the last metre is a slow creep until its face is on the glass
      const vmax = dist > 2.2 ? 2.4 : 0.32;
      this.rushTo(v, dist + 0.02, vmax, 2.2, 1.8, dt);
      v.moveSpeed = Math.min(fast, 0.55);
      if (v.contact && shut && sl.cool <= 0) {
        sl.cool = 1.5 + v.rng() * 1.2; sl.hits++;
        const r = v.rng();
        if (r < 0.2) { sl.lean = 1; this.doorImpact(v, 'thump'); } // a sudden forehead against the glass
        else this.doorImpact(v, r < 0.5 ? 'tap' : 'breathe');
      }
    } else if (style === 'scratch') {
      // fast skittering scuttle: speed comes in bursts, then claws on the glass
      const burst = 0.45 + 0.55 * Math.max(0, Math.sin(sl.t * 13.5));
      this.rushTo(v, dist + 0.03, 3.1 * burst, 10, 5, dt);
      if (v.contact && shut && sl.cool <= 0) {
        sl.cool = 0.8 + v.rng() * 0.8; sl.hits++;
        if (v.rng() < 0.22) { v.vel = 1.6; this.doorImpact(v, 'slam', 0.6); } else this.doorImpact(v, 'scratch');
      }
    } else {
      // 'blood' (and default): sprint, throw itself at the glass, stagger back, gather, again
      sl.mode = sl.mode || 'run';
      if (sl.mode === 'run') {
        if (!shut) this.rushTo(v, dist, 5.4, 11, 9, dt);  // can't reach the glass yet: pull up at the threshold
        else this.rushTo(v, dist + 0.3, 5.4, 11, 0, dt);   // no braking: it means to go through
        if (v.touching && shut) {
          const k = Math.min(1, 0.35 + fast / 4.5);
          this.doorImpact(v, 'slam', k); sl.hits++;
          v.vel = -Math.min(2.6, 0.8 + fast * 0.4); sl.mode = 'recoil'; sl.cool = 0.45 + v.rng() * 0.8;
        }
      } else if (sl.mode === 'recoil') {
        v.vel = Math.min(0, v.vel + 7 * dt); v.z += v.vel * dt;
        if (v.vel >= 0) sl.mode = 'gather';
      } else { // gather: heaving, staring, then the next run (from wherever it staggered to)
        this.rushTo(v, 0, 0, 0, 6, dt);
        if (sl.cool <= 0) sl.mode = 'run';
      }
    }
    if (!own) v.z = Math.min(v.z, DOOR_FACE_Z - 0.05); // the root itself can never be past the glass
    v.moving = Math.abs(v.vel) > 0.06;
    if (style !== 'press') v.moveSpeed = Math.abs(v.vel);
  },

  /** Arms / body for the door attack, after the walk cycle (only for engine-posed humanoids). */
  rejectedPose(v, dt) {
    const sl = v.slam, h = v.inst.h; if (!sl || !h || v.inst.gait === 'custom' || !h.armL || !h.armR) return;
    const near = v.inst.object.position.z > DOOR_FACE_Z - v.front - 0.5 && this.doorT < 0.5;
    sl.armK = (sl.armK || 0) + ((near ? 1 : 0) - (sl.armK || 0)) * Math.min(1, dt * 6);
    const k = sl.armK; if (k < 0.01) return;
    const mix = (j, ax, val) => { j.rotation[ax] += (val - j.rotation[ax]) * k; };
    if (sl.style === 'human') {
      if (sl.giveUp) return;
      sl.knockT = (sl.knockT ?? 9) + dt;
      const kn = sl.knockT < 0.66 ? Math.max(0, Math.sin(sl.knockT / 0.22 * Math.PI * 2)) : 0; // three raps
      mix(h.armR.shoulder, 'x', -1.3); mix(h.armR.elbow, 'x', -0.95 - kn * 0.3);
    } else if (sl.style === 'scratch') { // claws up on the glass, raking down
      const r = Math.sin(sl.t * 5);
      mix(h.armL.shoulder, 'x', -2.0 + r * 0.25); mix(h.armR.shoulder, 'x', -2.0 - r * 0.25);
      mix(h.armL.elbow, 'x', -0.5); mix(h.armR.elbow, 'x', -0.5);
      if (h.head) mix(h.head, 'z', Math.sin(sl.t * 2.1) * 0.35);
    } else if (sl.style === 'press') {
      sl.lean = Math.max(0, (sl.lean || 0) - dt * 1.5);
      mix(h.armL.shoulder, 'x', -1.15); mix(h.armR.shoulder, 'x', -1.2);
      mix(h.armL.elbow, 'x', -0.35); mix(h.armR.elbow, 'x', -0.3);
      if (h.head) mix(h.head, 'x', 0.1 + sl.lean * 0.25);
    } else { // blood: arms thrown forward, head down like a battering ram while it runs
      const run = sl.mode === 'run' ? 1 : 0.4;
      mix(h.armL.shoulder, 'x', -1.75 * run); mix(h.armR.shoulder, 'x', -1.6 * run);
      if (h.torso) mix(h.torso, 'x', 0.25 * run);
    }
  },
  /** World position of the visitor's face (skull centre, also when the head hangs upside down). `inst.face` = a head
   *  other than h.head to show (the Rider's own). Returns false when there is no head to measure. */
  faceCentre(v, out, dy = 0) {
    const f = v.inst.face, h = v.inst.h;
    if (f) { f.localToWorld(out.set(0, dy, 0)); return true; }
    if (!h || !h.head) return false;
    h.head.localToWorld(out.set(0, 0.12 + dy, 0)); return true;
  },
  /** Where on the glass this visitor touches (head height, its x). */
  contactPoint(v, dy = 0) {
    const p = new THREE.Vector3();
    if (!this.faceCentre(v, p, dy)) { v.inst.object.getWorldPosition(p); p.y = 1.5; }
    const k = Math.min(1, (0.3 - DOOR_FACE_Z) / (0.3 - p.z)); p.x *= k; p.y = 1.6 + (p.y - 1.6) * k; // the spot on the glass where the player sees that face
    return p;
  },

  /** Something hits the door from outside. k: 0..1 strength. The doors buckle inward (a damped spring,
   *  no random per-frame jitter: that reads as glitching in a headset), steel + glass are heard, heavy hits
   *  make the cabin light stutter. Monsters get onPhase('slam', s) with s.impact = kind, s.impactK = k. */
  doorImpact(v, kind, k = 1) {
    const c = this.contactPoint(v);
    const p = new THREE.Vector3(c.x, c.y, DOOR_FACE_Z);
    if (v.phase === 'rejected') { haptics.impact(kind, k); contact.impact(v, kind, k); } // only ever after CLOSE
    const side = c.x < 0 ? -1 : 1;
    const punch = (amt) => { this.doorPunch = Math.max(this.doorPunch || 0, amt); this.doorPunchSide = side; this.doorShake = Math.max(this.doorShake || 0, amt * 1.2); };
    if (kind === 'slam') {
      audio.doorHit ? audio.doorHit(p, k) : audio.bang(p);
      punch(0.35 + 0.65 * k); this.fearPulse = 1;
      
      if (k > 0.55) this.flicker(0.25 + k * 0.45, k); // heavy hit: the light stutters
    } else if (kind === 'thump') { // forehead / palm against the glass
      audio.glassThump ? audio.glassThump(p) : audio.knock(p, 1);
      punch(0.25); this.fearPulse = 0.8;
      if (v.rng() < 0.5) this.flicker(0.18, 0.4);
    } else if (kind === 'scratch') {
      audio.scrape ? audio.scrape(p) : audio.crack(p);
      punch(0.12); this.fearPulse = 0.7;
    } else if (kind === 'breathe') {
      audio.breath(p);
    } else if (kind === 'tap') {
      audio.knock(p, 1); punch(0.05);
    } else if (kind === 'knock') {
      audio.knock(p, 3); punch(0.06);
    }
    const s = this.sInfo(v); s.impact = kind; s.impactK = k;
    try { v.inst.onPhase && v.inst.onPhase('slam', s); } catch (e) { /* optional hook */ }
    s.impact = null; s.impactK = 0;
  },

  /** Cabin light stutters for `dur` s (k: how dark it gets). Driven in update(); jumpscare/descent own the light. */
  flicker(dur, k = 1) { this.flickerT = Math.max(this.flickerT || 0, dur); this.flickerK = Math.max(this.flickerK || 0, k); },

  boardPassenger(v) {
    v.entered = true;
    attachUpright(scene, v.inst.object);
    if (!v.impostor && !v.again) this.stats.saved++;
    this.score.letIn(!v.impostor);
    if (this.passengers.filter((q) => q.state !== 'leaving').length >= PASSENGER_SPOTS.length) crew.makeRoom(); // the impostor never volunteers to get off
    const used = new Set(this.passengers.filter((p) => p.state !== 'leaving').map((p) => p.spot));
    const spot = Math.max(0, PASSENGER_SPOTS.findIndex((_, i) => !used.has(i)));
    this.passengers.push({ inst: v.inst, spot, t: 0, x: v.inst.object.position.x, z: v.inst.object.position.z, state: 'walking', wp: 0, impostor: v.impostor, floors: 0, react: v.react, seed: v.seed, def: v.def, rig: v.rig, run: v.run, ...(v.rig && { wp: v.walkPhase }) });
    crew.board(this.passengers[this.passengers.length - 1], v);
    this.callPhase(v, 'inside');
    this.visitor = null;
    // close automatically after someone boards
    this.autoCloseAt = this.t + 1.4; // game time, so pause freezes it
  },

  /** Little signs of life + fear reactions for people riding with you. */
  passengerLife(p, h, o, dt) {
    const f = (p.fear || 0) * (p.stood = Math.min(1, (p.stood || 0) + dt * 2)); // (somebody who came in scared: the arms go up, they don't jump there)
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
    const corpse = f > 0.2 && !p.impostor ? this.corpseInside() : null;
    if (corpse && !(this.visitor && this.visitor.def.kind === 'monster')) target = corpse; // can't stop looking at it
    target = crew.look(p) || target;
    if (this.glareUntil > this.t && !p.impostor) target = camWorld; // you shot a person: they all stare at you
    if (p.impostor && p.floors >= 1 && !(p.crew && p.crew.point)) target = camWorld; // it never stops watching you
    let yawRel = p.lookOff * 0.5;
    if (target) {
      const ang = Math.atan2(target.x - o.position.x, target.z - o.position.z);
      yawRel = angDiff(o.rotation.y, ang);
    }
    if (f > 0.3 && !p.inst.ownsTransform && fright.face(p) == null) { // turn the whole body toward the threat
      o.rotation.y += Math.max(-dt * 3, Math.min(dt * 3, yawRel * 0.5));
      yawRel *= 0.5;
    }
    const neck = p.impostor && p.floors >= 2 ? 2.9 : 1.1; // a human neck stops at ~60 degrees; this one doesn't
    const before = p.headYaw || 0;
    p.headYaw = before + (Math.max(-neck, Math.min(neck, yawRel)) - before) * Math.min(1, dt * (neck > 2 ? 1.2 : 3));
    if (Math.abs(p.headYaw) > 1.5 && Math.abs(before) <= 1.5) audio.crack(o.position);
    h.head.rotation.y = p.headYaw;
    if (!(f > 0.05)) h.head.rotation.x = Math.sin(p.t * 0.6) * 0.04; // breathing / looking around
    if (!crew.helping(p)) fright.pose(p.inst, dt, f, { fake: p.impostor }); // (both hands on the doors)
  },

  passengerLeave(p) { p.state = 'leaving'; try { p.inst.onPhase && p.inst.onPhase('leaving', {}); } catch (e) { /* ignore */ } },

  updatePassengers(dt) {
    for (const p of this.passengers.slice()) {
      const o = p.inst.object, h = p.inst.h;
      if (p.react) { undoReact(p.react); p.react.lit = this.litOf(p.inst); }
      crew.undo(p); if (p.rig) p.rig.undo(); unact(p.inst); fright.undo(p.inst);
      p.t += dt;
      let tx, tz;
      // ---- fear: ONLY once the door has shut (it must not give the answer away while you're still deciding).
      // A monster you rejected throwing itself at the door terrifies them; a jumpscare does too.
      const v = this.visitor;
      let want = (this.fearPulse || 0);
      if (v && v.def.kind === 'monster' && v.phase === 'rejected' && this.doorT < 0.15) want = Math.max(want, 0.55);
      if (this.state === 'jumpscare') want = 1;
      if (this.glareUntil > this.t) want = Math.max(want, 0.8);       // you just shot someone
      else if (this.corpseInside()) want = Math.max(want, 0.5);       // ...and they're still lying there
      const prevFear = p.fear || 0;
      want = fright.level(p, dt, want); // (what is not a person does the same, a little late: fright.js)
      p.fear = prevFear + (want - prevFear) * Math.min(1, dt * (want > prevFear ? 4 : 0.5));
      if (!p.impostor && prevFear < 0.6 && p.fear >= 0.6 && (!p.gaspT || p.t - p.gaspT > 4)) { p.gaspT = p.t; audio.gasp ? audio.gasp(o.position) : audio.breath(o.position); }
      if (p.state === 'walking') { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      else if (p.state === 'leaving') {
        // out of the doors, then step aside to the wall and walk off along it (never through whoever is coming)
        const side = p.leaveSide || (p.leaveSide = (p.x < 0 ? -1 : 1));
        const court = this.state === 'win' && this.corridor && this.corridor.spots, L = court && court[side], stand = L && (p.place || (p.place = L[this.passengers.filter((q) => q.place && q.leaveSide === side).length % L.length])), endZ = -18; // on the ground floor they stop round the fountain
        if (p.z > -1.25) { tx = 0; tz = -1.35; }
        else if (Math.abs(p.x) < 0.75 && p.z > -4) { tx = side * 0.85; tz = p.z - 0.6; }
        else if (stand && p.z < -4.4) [tx, tz] = stand;
        else { tx = side * 0.85; tz = endZ; }
      }
      else { [tx, tz] = PASSENGER_SPOTS[p.spot]; }
      const at = p.state === 'standing' ? crew.place(p) : null; if (at) { tx = at[0]; tz = at[1]; } else if (p.state === 'standing' && !p.caught && !touch.holds(p)) { const a = fright.away(p), f = p.fear > 0.05 && !p.inst.ownsTransform ? p.fear : 0; tx *= 1 + 0.1 * f; tz = Math.max(tz, Math.min(0.74 + GROW, tz + 0.25 * f)); if (a) { tx += a[0]; tz += a[1]; } tz = Math.min(0.76 + GROW, tz); } // (scared: a step towards the wall)
      const x0 = p.x, z0 = p.z, ry0 = o.rotation.y, wild = !!p.rig || p.run;
      if (p.caught) { tx = p.x; tz = p.z; }
      if (touch.holds(p)) { tx = p.x; tz = p.z; } // pushed about by the player (touch.js walks them back)
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      const canMove = p.state !== 'leaving' || this.doorT > 0.8;
      const near = p.state === 'standing' && !at && d < 0.4; // a step or two without turning round
      p.going = p.state !== 'standing' || (at ? d > 0.04 : p.going ? d > 0.02 : d > 0.07);
      if (p.going && d > 1e-4 && canMove) {
        const back = !!(at && at[2]), yaw1 = near ? touch.faceYaw(p) ?? steal.faceYaw(p) ?? fright.face(p) ?? crew.face(p) ?? Math.PI : at && at[3] != null ? at[3] : back ? Math.PI : Math.atan2(dx, dz), sp = (near ? 0.4 : at || p.state === 'standing' ? 0.55 : p.run || 0.9) * dt * (wild || near || back || p.inst.ownsTransform ? 1 : Math.max(0.06, Math.cos(angDiff(o.rotation.y, yaw1)) ** 3)); // (first they turn, then they go: nobody walks sideways)
        p.x += (dx / d) * Math.min(sp, d); p.z += (dz / d) * Math.min(sp, d);
        if (!p.inst.ownsTransform) {
          o.rotation.y += Math.max(-dt * 7, Math.min(dt * 7, angDiff(o.rotation.y, yaw1) * Math.min(1, dt * 7))); // (backs away from the doors without turning)
        }
        if (wild || !h) p.wp += dt * (p.run || 0.9) * 5; else { const m = Math.min(sp, d), turnV = Math.abs(angDiff(ry0, o.rotation.y)); h.paceK = paceFor(m / Math.max(dt, 1e-3)); p.wp += (back || (near && dx * Math.sin(o.rotation.y) + dz * Math.cos(o.rotation.y) < 0) ? -1 : 1) * (m * cadence(h) + turnV * 1.4); }
        if (h && p.inst.gait !== 'custom') walkCycle(h, p.wp, 1);
      } else {
        if (p.state === 'walking') p.state = 'standing';
        if (p.state === 'standing' && !p.inst.ownsTransform) {
          const want = touch.faceYaw(p) ?? steal.faceYaw(p) ?? fright.face(p) ?? crew.face(p) ?? Math.PI; // face the doors like everyone else (or whoever just poked them)
          o.rotation.y += angDiff(o.rotation.y, want) * Math.min(1, dt * 3);
        }
        if (p.caught && !p.inst.ownsTransform) o.rotation.y += angDiff(o.rotation.y, crew.face(p) ?? o.rotation.y) * Math.min(1, dt * 11); // spins round to it
        if (p.place && !p.inst.ownsTransform) { // out: they look at the fountain, and at you when you come by
          camera.getWorldPosition(camWorld); const by = Math.hypot(camWorld.x - p.x, camWorld.z - p.z) < 3.2, want = by ? Math.atan2(camWorld.x - p.x, camWorld.z - p.z) : Math.atan2(-p.x, -11.2 - p.z);
          o.rotation.y += angDiff(o.rotation.y, want) * Math.min(1, dt * 2.5);
        }
        // little room in here: pushed, or turning round, they take small steps instead of sliding
        const mv = p.mv || 0, tv = p.tv || 0; p.shuf = Math.max(0, Math.min(1, (p.shuf || 0) + (Math.abs(mv) > 0.09 || tv > 0.55 ? dt * 6 : -dt * 4)));
        if (h && p.inst.gait !== 'custom') { p.stepping = p.stepping ? p.shuf > 0.1 : p.shuf > 0.65; if (p.stepping && !wild && !touch.holds(p)) { const s = Math.max(Math.abs(mv), tv * 0.16); h.paceK = Math.max(0.28, Math.min(0.7, s / 0.7)); p.wp += (mv < -0.05 ? -1 : 1) * dt * Math.max(2.6, s * cadence(h)); walkCycle(h, p.wp, 1, { armSwing: 0.12 }); } else idlePose(h, p.t, 0.35); }
      }
      // personal space: never overlap another passenger or the player
      if (p.state !== 'leaving' || p.z > -1.2) {
        for (const q of this.passengers) {
          if (q === p || (q.state === 'leaving' && q.z < -1.2)) continue;
          const ex = p.x - q.x, ez = p.z - q.z, dd = Math.hypot(ex, ez) || 0.001;
          // the others edge away from it (but someone getting off squeezes past: a wider berth here deadlocked
          // a leaver between the impostor and the player and held the doors open forever)
          const room = (q.impostor && q.floors >= 3 && !p.impostor && p.state !== 'leaving') ? 0.7 : 0.46;
          if (dd < room) { const k = (room - dd) * 0.5; p.x += (ex / dd) * k; p.z += (ez / dd) * k; }
        }
        for (const b of this.bodies) { // nobody stands on a body
          if (!b.rd || b.out || b.rd.mode !== 'sim') continue;
          const c = b.rd.center(), ex = p.x - c.x, ez = p.z - c.z, dd = Math.hypot(ex, ez) || 0.001;
          if (dd < 0.42) { const k = (0.42 - dd) * 0.3; p.x += (ex / dd) * k; p.z += (ez / dd) * k; }
        }
        camera.getWorldPosition(camWorld);
        const ex = p.x - camWorld.x, ez = p.z - camWorld.z, dd = Math.hypot(ex, ez) || 0.001;
        const pr = p.state === 'leaving' ? 0.22 : 0.38;
        if (dd < pr) { const k = pr - dd; p.x += (ex / dd) * k; p.z += (ez / dd) * k; }
        if (p.state !== 'leaving') { p.x = Math.max(-0.8 - GROW, Math.min(0.8 + GROW, p.x)); p.z = Math.max(-0.85, Math.min(0.84 + GROW, p.z)); }
      }
      if (!p.inst.ownsTransform) { o.position.x = p.x; o.position.z = p.z; }
      if (dt > 0) { const f = ((p.x - x0) * Math.sin(o.rotation.y) + (p.z - z0) * Math.cos(o.rotation.y)) / dt, side = Math.abs((p.x - x0) * Math.cos(o.rotation.y) - (p.z - z0) * Math.sin(o.rotation.y)) / dt; p.mv = (p.mv || 0) + ((Math.abs(f) > side ? f : side) - (p.mv || 0)) * Math.min(1, dt * 9); }
      // once out of the cabin they belong to that storey and ride away with it
      if (p.state === 'leaving' && p.z < -1.3 && this.corridor && o.parent !== this.corridor.group) attachUpright(this.corridor.group, o);
      if (p.state === 'leaving' && this.state !== 'win' && (p.z < -16 || (this.state === 'descending' && p.z < -1.3))) {
        this.passengers.splice(this.passengers.indexOf(p), 1);
        crew.gone(p);
        if (p.z < -16) disposeObject(o); else this.riding.push(o); // otherwise it rides away with its storey and is freed with it
      }
      const turned = () => { if (dt > 0) p.tv = (p.tv || 0) + (Math.abs(angDiff(ry0, o.rotation.y)) / dt - (p.tv || 0)) * Math.min(1, dt * 9); }; // (what is left of all the turning of this frame)
      try { p.inst.update && p.inst.update(dt, { t: p.t, phase: 'inside', phaseT: p.t, z: p.z, dist: 1, walkPhase: p.wp, moving: d > 0.04, player: camWorld, cam: camera, lit: p.react ? p.react.lit : 0, dark: this.dark() }); } catch (e) { /* ignore */ }
      if (h && p.state === 'standing') this.passengerLife(p, h, o, dt); else p.stood = 0;
      if (p.state !== 'standing') this.stirAir(p.inst, dt);
      actPassenger(p, dt, !at && !p.rig && !touch.holds(p) && touch.faceYaw(p) == null && steal.faceYaw(p) == null && fright.face(p) == null && crew.face(p) == null);
      if (p.rig) p.rig.pose(dt, p.wp);
      if (h) crew.pose(p, h, dt);
      if (p.impostor) this.impostorTick(p, h, o, dt);
      turned(); if (p.unmasked) o.rotation.y = Math.atan2(camWorld.x - o.position.x, camWorld.z - o.position.z); // backs out, eyes on you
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
    // (never less than 25 s after its third floor, however fast you shut the doors, and one floor more if it catches you
    // in the middle of loading: there is time to open the box and load)
    if (L >= 3 && p.tellT == null) p.tellT = this.t;
    if (L >= 5 && this.state === 'descending' && this.stateT > 2.2 && this.t - p.tellT > 25 && !crew.talk.busy && !(L === 5 && gear.loading())) this.passengerAttack(p);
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

  gunOn() { return !(this.features && this.features.gun === false); },

  /** Pull the trigger. ray: a THREE.Raycaster (VR: along the barrel; PC: camera through the click).
   *  Returns 'impostor' | 'human' | 'body' | 'wasted' | 'empty' | 'closed' (it only shut the cylinder) | null (no gun in
   *  hand / can't shoot now). */
  shoot(ray) { const n = this.bodies.length, r = this.fire(ray), b = this.bodies.length > n ? this.bodies[this.bodies.length - 1] : null; if (r) fright.shot(r, { hall: !!(b && b.far) }); return r; },
  fire(ray) {
    if (!this.gunOn() || this.paused || menuOpen()) return null;
    if (['intro', 'gameover', 'jumpscare'].includes(this.state)) return null;
    const pull = gear.trigger();
    if (pull === null || pull === 'closed') return pull;
    if (pull === 'empty') { audio.dryClick(); haptics.play('dry', 'right'); return 'empty'; }
    audio.gunshot(); haptics.play('shot', 'right');
    // the cabin lights flare for a frame (no extra light: the existing one is just pushed)
    if (this.state !== 'descending') { this.cabin(1.6); audio.later(() => { if (this.state !== 'jumpscare' && this.state !== 'gameover') this.cabin(1); }, 60); }
    this.fearPulse = Math.max(this.fearPulse || 0, 0.35); // everyone human flinches at a gunshot
    if (this.last.active && this.last.shoot(ray)) return 'last';
    if (this.below.active) { const hit = this.below.shoot(ray); if (hit) { if (hit === 'gate') audio.ricochet(ray.ray.origin); return hit; } }
    if (events.active === 'help') { if (events.shoot(ray)) return 'help'; } else if (events.shoot(ray)) { gore.spurt(events.KINDS.roof.head(new THREE.Vector3()), new THREE.Vector3(0, -1, 0)); return 'roof'; }
    return this.tryKick(ray);
  },

  /** Internal hit test for a shot: who / what does this ray hit first? */
  tryKick(ray) {
    scene.updateMatrixWorld();
    const inside = this.passengers.filter((p) => p.z > -1.08);
    const people = [...inside.map((p) => ({ p, o: p.inst.object })), ...this.bodies.map((b) => ({ b, o: b.inst.object }))];
    const vis = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
    const ph = ray.intersectObjects(people.map((q) => q.o), true).find((x) => vis(x.object));
    const envObjs = [elev.group]; if (this.corridor) envObjs.push(this.corridor.group);
    const eh = ray.intersectObjects(envObjs, true).find((x) => x.object !== elev.closeHit && vis(x.object) && !(x.object.material && x.object.material.visible === false));
    if (ph && (!eh || ph.distance <= eh.distance + 0.02) && ph.distance < 6) {
      const who = people.find((q) => { for (let o = ph.object; o; o = o.parent) if (o === q.o) return true; return false; });
      if (who && who.p) { this.shotPassenger(who.p, ph.point, ray.ray.direction.clone(), ph.object); return who.p.impostor ? 'impostor' : 'human'; }
      if (who && who.b) {
        if (who.b.rd && who.b.rd.mode === 'sim') who.b.rd.impulse(ph.point, ray.ray.direction, 2.2);
        audio.thud(ph.point, 0.3); if ((who.b.holes = (who.b.holes || 0) + 1) < 4) gore.shot(ph.object, who.b.inst.object, ph.point, ray.ray.direction.clone(), who.b.impostor ? 'ichor' : 'blood', 0.45);
        return 'body';
      }
    }
    if (events.active === 'door' && this.visitor && !(ph && ph.distance < 1)) { // jammed doors: anything fired into the gap finds it, it is leaning on it
      const q = ray.ray, t = (-1.065 - q.origin.z) / q.direction.z, x = q.origin.x + q.direction.x * t, y = q.origin.y + q.direction.y * t;
      if (t > 0 && Math.abs(x) < elev.doorR.position.x - 0.285 + 0.05 && y > 0.2 && y < 2.1) {
        const vo = this.visitor.inst.object, vh = ray.intersectObject(vo, true).find((n) => vis(n.object)); let m = vh && vh.object; if (!m) vo.traverse((n) => { if (!m && n.isMesh) m = n; });
        return this.shotVisitor(this.visitor, m, vh ? vh.point : new THREE.Vector3(x, y, -1.3), q.direction.clone());
      }
    }
    if (eh) for (const w of [this.visitor, this.second]) { // somebody out there, through the open doors (second: the one behind, ev/two.js)
      if (!w || w.entered) continue; let o = eh.object; while (o && o !== w.inst.object) o = o.parent;
      if (o) return this.shotVisitor(w, eh.object, eh.point, ray.ray.direction.clone());
    }
    // a wall, the steel, the wired glass (it only cracks): the bullet is wasted
    if (eh) {
      const W = elev.glass.WIN; for (let o = eh.object; o; o = o.parent) if ((o === elev.doorL || o === elev.doorR) && eh.point.y > W.y0 && eh.point.y < W.y1) { elev.glass.crack(eh.point.x, eh.point.y, 0.9); break; }
      spark.position.copy(eh.point).addScaledVector(ray.ray.direction, -0.02);
      spark.scale.setScalar(0.05); spark.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      spark.visible = true; this.sparkT = 0.06;
      audio.ricochet(eh.point); events.wall(eh);
    }
    return 'wasted';
  },

  /** Somebody at the doors takes a bullet. A monster is thrown back, stunned, and slower from then on; it never dies.
   *  A person does. So does what only looks like one. */
  shotVisitor(v, object, point, dir) {
    const mon = v.def.kind === 'monster', hp = o3pos(v.inst.object); scene.updateMatrixWorld();
    gore.shot(object, v.inst.object, point, dir, mon || v.impostor ? 'ichor' : 'blood', mon ? 1.5 : 1, mon ? 1.6 : 1); // (seen from further away)
    if (mon) {
      if (disguise.drop(v)) disguise.blink(0.12); // (the disguise does not survive that)
      const n = v.hits = (v.hits || 0) + 1, k = n === 1 ? 1 : n === 2 ? 0.75 : 0.55; // it gets used to it
      contact.undo(v); if (v.hurt) this.unhurt(v);
      v.hurt = { t: 0, dur: 2.3 * k, push: Math.min(1.7 * k, Math.max(0, v.z - (SPAWN_Z + 1))), done: 0, side: v.rng() < 0.5 ? -1 : 1 }; v.weak = n === 1 ? 0.62 : 0.5; v.vel = 0; v.moving = false;
      audio.shriek(hp); audio.later(() => audio.growl(hp, 1.1), 260); if (events.active === 'door') events.KINDS.door.shot(k);
      if (!this.tipped.shot) { this.tipped.shot = true; if (this.state === 'open') events.tip(tr("IT WON'T DIE. CLOSE!", 'NO SE MUERE. CIERRA YA'), 3); }
      return 'visitor';
    }
    // a body in the hall: it stays there and rides away with the storey
    if (v === this.second) this.second = null; else this.visitor = null; this.stateT = Math.min(this.stateT, 4); /* (a moment to see what you did) */ if (v.react) undoReact(v.react); if (v.inst.h) v.inst.h.face.frozen = true;
    attachUpright(scene, v.inst.object);
    const b = { inst: v.inst, h: v.inst.h, impostor: false, floors: 0, out: true, far: true, t: 0, hit: { point: point.clone(), dir: dir.clone() }, pending: 0, rd: null };
    if (v.impostor) { this.stats.impostors++; this.score.caught(); if (v.inst.h) { v.inst.h.face.locked = true; v.inst.h.face.draw((g, w) => this.wrongFace(g, w, true)); } audio.sting(); audio.shriek(hp); }
    else { this.stats.kicked++; this.score.shot(); this.glareUntil = this.t + 8; audio.later(() => audio.breath(hp), 80); this.fearPulse = 1; }
    this.bodies.push(b); this.dropBody(b); return v.impostor ? 'impostor' : 'human';
  },
  /** The flinch lies on top of whatever pose it had: off again before anything else moves it. */
  unhurt(v) { const H = v.hurt, o = v.inst.object, h = v.inst.h; if (!H || !H.on) return; H.on = false; o.rotation.x -= H.rx; o.rotation.z -= H.rz; if (h && h.head) { h.head.rotation.x -= H.hx; h.head.rotation.z -= H.hz; } },
  /** Thrown back and reeling. True while it lasts: nothing else moves it. */
  updateHurt(v, dt) {
    const H = v.hurt; if (!H) return false; this.unhurt(v); H.t += dt; const o = v.inst.object, h = v.inst.h;
    if (H.t >= H.dur) { v.hurt = null; if (v.phase === 'wait' || v.phase === 'enter') this.callPhase(v, 'approach'); return false; }
    const u = Math.min(1, H.t / 0.45), d = H.push * (1 - (1 - u) * (1 - u)), step = d - H.done; H.done = d; v.z -= step; o.position.z -= step; v.shown.copy(o.position); // (v.shown: the guard against jumps)
    const hit = Math.exp(-H.t * 3.2) * Math.min(1, H.t / 0.06), end = Math.min(1, (H.dur - H.t) / 0.5), sway = Math.sin(H.t * 5.2) * 0.05 * end * Math.min(1, H.t * 3);
    H.rx = -0.3 * hit - 0.05 * end * Math.min(1, H.t * 4); H.rz = H.side * (0.14 * hit) + sway; H.hx = 0.45 * end * Math.min(1, H.t * 2.5) - 0.8 * hit; H.hz = Math.sin(H.t * 41) * 0.12 * end;
    o.rotation.x += H.rx; o.rotation.z += H.rz; if (h && h.head) { h.head.rotation.x += H.hx; h.head.rotation.z += H.hz; } H.on = true;
    return true;
  },

  /** A passenger takes a bullet. Impostors unmask and shriek before they drop; people just drop. */
  shotPassenger(p, point, dir, object = null) {
    scene.updateMatrixWorld(); if (object) gore.shot(object, p.inst.object, point, dir, p.impostor ? 'ichor' : 'blood');
    const i = this.passengers.indexOf(p); if (i >= 0) this.passengers.splice(i, 1);
    this.autoCloseAt = null;
    const h = p.inst.h, hp = o3pos(p.inst.object);
    const b = { inst: p.inst, h, impostor: p.impostor, floors: 0, out: false, t: 0, hit: { point: point.clone(), dir: dir.clone() }, pending: 0, rd: null };
    if (p.impostor) {
      this.stats.impostors++; this.score.caught();
      if (h) { h.face.locked = true; h.face.draw((g, w) => this.wrongFace(g, w, true)); h.head.rotation.z = 0.35; }
      audio.sting(); audio.growl(hp, 1.6);
      audio.later(() => audio.shriek(hp), 120);
      b.pending = 0.8; // stands there shrieking, then collapses
    } else {
      this.stats.kicked++; this.score.shot();
      this.glareUntil = this.t + 8;
      audio.later(() => audio.breath(hp), 80);
    }
    if (h) h.face.frozen = true;
    this.fearPulse = 1;
    this.bodies.push(b);
    if (!b.pending) this.dropBody(b);
    return b;
  },

  /** Hand the rig over to the ragdoll, with the bullet's push and the knees giving way. */
  dropBody(b) {
    b.pending = 0;
    b.rd = makeRagdoll(b.inst, { rng: makeRng((this.t * 1000) | 0) });
    b.rd.onImpact = (p, v) => audio.thud(p, v / 3);
    const o = b.inst.object;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const d = b.hit.dir.clone().setY(0).normalize();
    b.rd.impulse(b.hit.point, b.hit.dir, 3.2);
    if (b.rd.humanoid) {
      const kv = fwd.clone().multiplyScalar(1.3).add(d.clone().multiplyScalar(-0.3)); kv.y = -0.3;
      b.rd.kick('knL', kv); b.rd.kick('knR', kv.clone().addScaledVector(fwd, (Math.random() - 0.5) * 0.6));
      b.rd.kick('hipL', new THREE.Vector3(0, -1.2, 0).addScaledVector(d, 0.6)); b.rd.kick('hipR', new THREE.Vector3(0, -1.2, 0).addScaledVector(d, 0.6));
      // the upper body is thrown along the shot (and a little to one side), so it topples instead of squatting
      const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar((Math.random() - 0.5) * 1.2);
      for (const n of ['neck', 'chest', 'back', 'shL', 'shR']) b.rd.kick(n, d.clone().multiplyScalar(1.7).add(side));
      b.rd.kick('head', d.clone().multiplyScalar(2.2).add(side));
    }
  },

  removeBody(b, keepObject = false) {
    const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1);
    for (const [id, g] of this.grabs) if (g.b === b) this.grabs.delete(id);
    if (this.dbgDrag && this.dbgDrag.b === b) this.dbgDrag = null;
    if (!keepObject) disposeObject(b.inst.object);
  },

  /** Centre of a human body lying in the cabin (the others can't stop looking at it), or null. */
  corpseInside() {
    const b = this.bodies.find((q) => q.rd && !q.out && !q.impostor);
    return b ? (this._corpse || (this._corpse = new THREE.Vector3())).copy(b.rd.center()) : null;
  },

  // ---- dragging bodies (VR: squeeze near a body; PC: right mouse / E; tests: dragOut) ----
  grabStart(id, pos) {
    if (this.grabs.has(id)) return true;
    let best = null;
    for (const b of this.bodies) {
      if (!b.rd || b.rd.mode !== 'sim' || b.out) continue;
      const n = b.rd.nearest(pos);
      if (n.d < 0.45 && (!best || n.d < best.d)) best = { b, i: n.i, d: n.d };
    }
    if (!best) return false;
    for (const [k, g] of this.grabs) if (g.b === best.b) this.grabs.delete(k); // one hand per body
    best.b.rd.grab(best.i, pos);
    this.grabs.set(id, { b: best.b, i: best.i }); haptics.grab(grabHand(id));
    return true;
  },
  /** VR, standing up: point at the body and squeeze. It follows the hand's movement, amplified, so nobody has to crouch. */
  grabFar(id, ray, palm) {
    if (this.grabs.has(id) || !this.grabRay(id, ray)) return false;
    const g = this.grabs.get(id); g.dirLocal = null; g.p0 = g.b.rd.particles[g.i].p.clone(); g.palm0 = palm.clone(); haptics.grab(grabHand(id));
    this.grabMove(id, palm); return true;
  },
  /** Grab the body particle closest to a ray (within 2 m, ~0.3 m off the ray); it then stays at that distance. */
  grabRay(id, ray) {
    let best = null;
    const v = new THREE.Vector3();
    for (const b of this.bodies) {
      if (!b.rd || b.rd.mode !== 'sim' || b.out) continue;
      b.rd.particles.forEach((pt, i) => {
        v.subVectors(pt.p, ray.origin); const t = v.dot(ray.direction);
        if (t < 0.2 || t > 2) return;
        const off = v.addScaledVector(ray.direction, -t).length() - pt.r;
        if (off < 0.3 && (!best || off < best.off)) best = { b, i, t, off };
      });
    }
    if (!best) return false;
    for (const [k, g] of this.grabs) if (g.b === best.b) this.grabs.delete(k);
    const tgt = ray.origin.clone().addScaledVector(ray.direction, best.t);
    best.b.rd.grab(best.i, tgt);
    const q = camera.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.grabs.set(id, { b: best.b, i: best.i, dist: Math.max(0.7, Math.min(1.4, best.t)), dirLocal: ray.direction.clone().applyQuaternion(q) });
    return true;
  },
  /** Phone: hold the button and the nearest body hangs in front of you; look at the doors and let go. */
  grabPhone(ray) {
    if (!this.grabRay('pc', ray)) {
      let best = null; for (const b of this.bodies) if (b.rd && b.rd.mode === 'sim' && !b.out) { const c = b.rd.center(new THREE.Vector3()), d = c.distanceTo(ray.origin); if (!best || d < best.d) best = { c, d }; }
      if (!best || !this.grabRay('pc', new THREE.Ray(ray.origin.clone(), best.c.sub(ray.origin).normalize()))) return false;
    }
    const g = this.grabs.get('pc'); g.dist = 1.3; g.dirLocal.set(0, -0.62, -1).normalize(); return true;
  },
  dropPhone() {
    const g = this.grabs.get('pc'); if (!g) return; const b = g.b; this.grabEnd('pc');
    camera.getWorldDirection(_palm); if (this.doorsOpen() && !b.out && b.rd && !(b.rd.slideT > 0) && _palm.z < -0.55) { b.rd.slide(2.4); b.slides = 2; }
  },
  grabMove(id, pos) {
    const g = this.grabs.get(id); if (!g) return; const T = g.b.rd.target;
    if (!g.p0) { T.copy(pos); return; }
    T.subVectors(pos, g.palm0).multiplyScalar(2.6).add(g.p0); T.y = Math.max(0.25, Math.min(1.1, T.y + 0.22)); // a little off the floor: less of it drags
  },
  grabEnd(id) {
    const g = this.grabs.get(id); if (!g) return;
    this.grabs.delete(id);
    const rd = g.b.rd; if (!rd || rd.mode !== 'sim') return;
    const held = rd.particles[g.i].p;
    rd.release();
    // let go of a body at the open doors: a shove, and its weight carries it out
    if (this.doorsOpen() && held.z < -0.6 && !g.b.out) { rd.slide(2.2); g.b.slides = 2; }
  },
  doorsOpen() { return this.doorT > 0.97 && ['open', 'opening', 'win'].includes(this.state); },
  /** Test helper: grab a body by the neck and haul it to the doorway, then let go (it slides out if the doors are open). */
  dragOut(b = this.bodies[0]) {
    if (!b || !b.rd || b.rd.mode !== 'sim') return false;
    const i = b.rd.humanoid ? b.rd.idx.neck : 0;
    const p0 = b.rd.particles[i].p.clone();
    this.grabs.set('dbg', { b, i }); b.rd.grab(i, p0);
    this.dbgDrag = { b, t: 0, path: [p0, new THREE.Vector3(p0.x * 0.4, 0.55, Math.min(p0.z, -0.55)), new THREE.Vector3(0, 0.45, -1.4)] };
    return true;
  },

  updateBodies(dt) {
    if (this.sparkT > 0) { this.sparkT -= dt; if (this.sparkT <= 0) spark.visible = false; }
    gore.update(dt);
    if (!this.bodies.length) return;
    // scripted drag (tests)
    const dd = this.dbgDrag;
    if (dd && this.grabs.has('dbg')) {
      dd.t += dt;
      const u = Math.min(1, dd.t / 2.2), seg = u < 0.45 ? 0 : 1, k = seg === 0 ? u / 0.45 : (u - 0.45) / 0.55;
      this.grabMove('dbg', new THREE.Vector3().lerpVectors(dd.path[seg], dd.path[seg + 1], k));
      if (u >= 1 && dd.t > 2.5) { this.grabEnd('dbg'); this.dbgDrag = null; }
    }
    const gap = this.doorsOpen() ? ZONE.doorHalf : Math.max(0, this.doorT * ZONE.doorHalf - 0.06);
    const moving = this.doorT !== this.doorTarget;
    const obstacles = this._obst || (this._obst = []); obstacles.length = 0;
    for (const p of this.passengers) obstacles.push({ x: p.x, z: p.z, r: 0.16, h: 1.7 });
    if (this.visitor && this.visitor.z > -4) { const vp = this.visitor.inst.object.position; obstacles.push({ x: vp.x, z: vp.z, r: 0.2, h: 1.7 }); }
    for (const b of this.bodies.slice()) {
      b.t += dt;
      if (b.pending > 0) { // the impostor, shot: stands rigid, shrieking, shaking
        b.pending -= dt;
        const h = b.h;
        if (h) { h.head.rotation.z = 0.35 + Math.sin(b.t * 47) * 0.12; h.head.rotation.x = -0.3; h.armL.shoulder.rotation.x = -0.4 + Math.sin(b.t * 31) * 0.2; h.armR.shoulder.rotation.x = -0.5 + Math.sin(b.t * 37) * 0.2; h.torso.rotation.x = -0.12; }
        if (b.pending <= 0) this.dropBody(b);
        continue;
      }
      const rd = b.rd; if (!rd) continue;
      if (rd.mode === 'rise') { rd.updateRise(dt); continue; }
      if (rd.mode !== 'sim') continue;
      if (moving && rd.sleeping && rd.minZ() < -0.85) rd.wake(); // the doors are closing on it
      // shoved / dragged through: once the torso is well past the door line it lies in the corridor
      if (!b.out && this.doorsOpen()) {
        const g = [...this.grabs.entries()].find(([, q]) => q.b === b);
        if (g && rd.particles[g[1].i].p.z < DOOR_FACE_Z - 0.25) this.grabEnd(g[0]); // pushed it over the threshold
        if (rd.center().z < DOOR_FACE_Z - 0.4) {
          b.out = true;
          if (rd.slideT > 0.35) rd.slideT = 0.35; // over the threshold: it slumps there, it doesn't skate down the hall
          for (const [k, q] of this.grabs) if (q.b === b) { q.b.rd.release(); this.grabs.delete(k); }
        }
      }
      if (b.slides > 0 && !b.out && !(rd.slideT > 0) && this.doorsOpen() && rd.minZ() < -0.9) { b.slides--; rd.slide(1.4); } // it got stuck half way: once more
      rd.update(dt, { gap, obstacles, out: b.out });
      gore.body(b.wet || (b.wet = {}), rd.center(_bc), b.impostor ? 'ichor' : 'blood', dt, rd.lastV < 0.0025 || rd.sleeping);
      if (!b.out && b.t > 1.3 && this.doorsOpen() && !this.grabs.size && !(rd.slideT > 0) && !events.active && !(this.tipped.drag > 2) && this.tipped.dragAt !== this.floor) {
        this.tipped.dragAt = this.floor; this.tipped.drag = (this.tipped.drag || 0) + 1; events.tip(renderer.xr.isPresenting || events.fakeVR ? tr('DRAG IT OUT: AIM + GRIP', 'SÁCALO: APUNTA Y AGARRA') : how('DRAG IT OUT: HOLD E', 'HOLD THE DRAG BUTTON', 'USA EL BOTÓN DE ARRASTRAR', 'SÁCALO: DEJA PRESIONADA LA E'), 4);
      }
      if (b.out && !b.far && this.doorT <= 0.001 && this.doorTarget === 0) { this.removeBody(b); continue; } // doors shut on it: gone
      // the impostor you shot but kept: two floors later it gets back up
      if (b.impostor && !b.out && b.floors >= 2 && this.state === 'descending' && this.stateT > 0.6) this.riseBody(b, 3.6);
    }
  },

  /** Twitching, jerky stand, then it goes for you. */
  riseBody(b, T) {
    if (!b.rd || b.rd.mode !== 'sim') return;
    for (const [k, g] of this.grabs) if (g.b === b) { b.rd.release(); this.grabs.delete(k); }
    camera.getWorldPosition(camWorld);
    const c = b.rd.center();
    const yaw = Math.atan2(camWorld.x - c.x, camWorld.z - c.z);
    const h = b.h;
    if (h) { h.face.locked = true; h.face.draw((g, w) => this.wrongFace(g, w, false)); }
    const hp = c.clone();
    audio.crack(hp); audio.growl(hp, 2.2); audio.setDread(0.8); haptics.play('rise', 'both', T);
    b.rising = true;
    b.rd.startRise(T, yaw, {
      twitch: () => { if (Math.random() < 0.6) { audio.crack(hp); haptics.play('crack'); } },
      done: () => {
        this.removeBody(b, true);
        const o = b.inst.object;
        this.passengerAttack({ inst: b.inst, x: o.position.x, z: o.position.z });
      },
    });
  },

  /** The impostor you kept drops the act. */
  passengerAttack(p) {
    const pi = this.passengers.indexOf(p); if (pi >= 0) this.passengers.splice(pi, 1);
    const h = p.inst.h;
    if (h) { h.face.locked = true; h.face.draw((g, w) => this.wrongFace(g, w, true)); }
    if (this.visitor && !this.visitor.entered) this.clearVisitor();
    const base = p.inst; const def = { name: 'The passenger', hint: p.crew && p.crew.misled ? tr('It remembered what you said that night. But it got it wrong.', 'Se acordaba de lo que le dijiste esa noche. Pero al revés.') : 'It rode with you. It never blinked, never flinched, and its head turned too far.' };
    this.visitor = { def, inst: base, rng: makeRng(1), phase: 'inside', phaseT: 0, t: 0, z: p.z, x: p.x, walkPhase: 0, entered: true };
    this.jumpscare();
  },

  /** It got in. Timeline (s): 0-0.07 the light dies; 0.07-0.29 it LUNGES from where it is to your face
   *  (fast ease-out), scream + sub hit; 0.29-0.52 freeze-frame (everything holds, harsh light);
   *  0.52-1.4 it shakes in your face, light strobes; 1.4 black; 1.75 game over.
   *  VR comfort: the camera is never moved or rotated; the monster (and a few mm of cabin rattle) move.
   *  Visitors get onPhase('jumpscare') at the start and can read s.scareT / s.scareStage
   *  ('cut' | 'lunge' | 'freeze' | 'shake' | 'black') in update() to add their own beat. */
  /** Something that was never a visitor gets you: def = { name, hint }, body = the monster it looks like, from = world position. */
  attackFrom(def, body, from) {
    if (this.visitor && !this.visitor.entered) this.clearVisitor();
    const rng = makeRng((this.seed ^ 0x99) >>> 0), inst = typeof body === 'string' ? MONSTERS.find((m) => m.id === body).build(makeCtx(rng)) : body; // (or an instance of its own)
    inst.object.position.copy(from); scene.add(inst.object);
    this.visitor = { def, inst, rng, phase: 'inside', phaseT: 0, t: 0, z: from.z, x: from.x, walkPhase: 0, entered: true };
    this.jumpscare();
  },
  jumpscare() {
    disguise.drop(this.visitor);
    const v = this.visitor, prev = { state: this.state, stateT: this.stateT };
    contact.undo(v); contact.reset();
    this.setState('jumpscare');
    if (v.react) undoReact(v.react);
    if (this.outage) elev.light.color.copy(CAB_COLOR); // the scare lights are the normal ones, the hall behind stays dark
    v.entered = true;
    attachUpright(scene, v.inst.object);
    const o = v.inst.object;
    this.scare = { v, prev, t: 0, stage: 'cut', from: o.position.clone(), fromRy: o.rotation.y, last: o.position.clone() };
    this.callPhase(v, 'jumpscare');
    elev.setLight(0.0); audio.lightPop(); haptics.scare('cut');
    audio.setDread(1); audio.setPresence && audio.setPresence(1);
    this.flickerT = 0;
  },

  updateJumpscare(dt) {
    const sc = this.scare; if (!sc) return;
    sc.t += dt;
    const t = sc.t, o = sc.v.inst.object, h = sc.v.inst.h;
    const T_CUT = 0.07, T_HIT = 0.29, T_FREEZE = 0.52, T_BLACK = 1.4, T_END = 1.75;
    const stage = t < T_CUT ? 'cut' : t < T_HIT ? 'lunge' : t < T_FREEZE ? 'freeze' : t < T_BLACK ? 'shake' : 'black';
    const entering = stage !== sc.stage; sc.stage = stage;
    if (entering) haptics.scare(stage);
    if (entering && stage === 'lunge') { audio.scream ? audio.scream(1.45) : audio.screech(); }
    if (entering && stage === 'freeze') { this.fearPulse = 1; }
    if (entering && stage === 'black') { audio.lightPop(); }
    // where its face ends up: in front of the camera at eye level, kept inside the cabin
    camera.getWorldPosition(camWorld);
    camera.getWorldQuaternion(_fq);
    const fwd = _fv.set(0, 0, -1).applyQuaternion(_fq); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1); fwd.normalize();
    let dist = stage === 'shake' ? 0.44 - Math.min(1, (t - T_FREEZE) / 0.8) * 0.06 : 0.44;
    for (let i = 0; i < 12; i++) {
      const x = camWorld.x + fwd.x * dist, z = camWorld.z + fwd.z * dist;
      if (this.below.active || this.hallWalk || Math.abs(x) <= 0.8 + GROW && z >= -0.95 && z <= 0.88 + GROW) break;
      dist = Math.max(0.3, dist - 0.08);
    }
    const yawEnd = Math.atan2(-fwd.x, -fwd.z);
    if (stage !== 'freeze') {
      // end pose: measure the head height with the root on the floor
      o.position.set(camWorld.x + fwd.x * dist, 0, camWorld.z + fwd.z * dist);
      o.rotation.set(0, yawEnd, 0);
      o.updateMatrixWorld(true);
      let headY = 1.55;
      if (this.faceCentre(sc.v, _cv)) {
        headY = _cv.y;
        // a pose that leans or cranes must not carry the face out of view or through the camera: keep its centre
        // at most 5 cm off to the side and at least 30 cm in front of your eyes
        const dx = _cv.x - camWorld.x, dz = _cv.z - camWorld.z, ahead = dx * fwd.x + dz * fwd.z, side = -dx * fwd.z + dz * fwd.x;
        const da = Math.max(0, 0.3 - ahead), ds = Math.max(-0.05, Math.min(0.05, side)) - side;
        o.position.x += fwd.x * da - fwd.z * ds; o.position.z += fwd.z * da + fwd.x * ds;
      }
      o.position.y = camWorld.y - headY;
      if (stage === 'cut' || stage === 'lunge') {
        const u = stage === 'cut' ? 0 : (t - T_CUT) / (T_HIT - T_CUT);
        const e = 1 - Math.pow(1 - u, 4); // explosive start, lands hard
        _cv.copy(o.position);
        o.position.lerpVectors(sc.from, _cv, e);
        o.position.y += Math.sin(u * Math.PI) * 0.08; // a slight leap
        o.rotation.y = sc.fromRy + angDiff(sc.fromRy, yawEnd) * Math.min(1, e * 1.3);
      } else { // shake: violent, small, fast (the monster moves, never the camera)
        const k = stage === 'shake' ? 1 - Math.min(1, (t - T_FREEZE) / 1.2) * 0.5 : 0.3;
        o.position.x += (Math.random() - 0.5) * 0.05 * k; o.position.y += (Math.random() - 0.5) * 0.04 * k;
        o.rotation.y += (Math.random() - 0.5) * 0.08 * k;
        if (h && h.head) h.head.rotation.z = (Math.random() - 0.5) * 0.45 * k;
      }
      const S = this.sInfo(sc.v);
      try { sc.v.inst.update && sc.v.inst.update(dt, S); } catch (e) { /* ignore */ }
      sc.last.copy(o.position);
    } else {
      o.position.copy(sc.last); // freeze-frame: hold exactly, no update, no jitter
    }
    // light, vignette, blackout, cabin rattle
    if (stage === 'cut') { elev.setLight(0); blackout.material.opacity = 0.55; }
    else if (stage === 'lunge') { elev.setLight(1.9); blackout.material.opacity = 0; }
    else if (stage === 'freeze') elev.setLight(2.1);
    else if (stage === 'shake') elev.setLight(Math.sin(t * 47) > 0.1 ? 1.6 : (Math.random() < 0.5 ? 0.12 : 0.6));
    else { elev.setLight(0.02); blackout.material.opacity = Math.min(1, (t - T_BLACK) / 0.25); }
    blackout.visible = blackout.material.opacity > 0.001;
    vignette.material.opacity = stage === 'freeze' ? 0.32 : stage === 'shake' ? 0.18 + Math.random() * 0.14 : stage === 'lunge' ? 0.12 : 0;
    const rattle = stage === 'lunge' || stage === 'shake' ? 0.005 : 0;
    elev.group.position.x = rattle ? Math.sin(t * 83) * rattle : 0;
    elev.group.position.y = rattle ? Math.sin(t * 71) * rattle * 0.6 : 0;
    if (t > T_END) {
      disposeObject(o);
      vignette.material.opacity = 0; blackout.material.opacity = 0; blackout.visible = false;
      elev.group.position.set(0, 0, 0);
      this.scare = null;
      if (this.devRun && this.devRun.immortal) { this.surviveScare(sc); return; }
      this.setState('gameover');
      const tip = this.lightTip(sc.v);
      this.endOutage(); flash.set(false, true);
      elev.setLight(0.05);
      audio.setDread(0.3); audio.setPresence && audio.setPresence(0);
      const d = sc.v.def;
      if (this.below.active) { this.exploring = false; this.setPower(1); this.openMenu('gameover', { floor: 'S3', name: d.name, hint: d.hint, stats: { ...this.stats }, below: true }); return; } // (the night is not over: from here again)
      this.openMenu('gameover', { floor: this.floor, name: d.name || 'It', hint: sc.v.worn || sc.v.inst.hint || d.hint || 'It was not human.', dressed: !!sc.v.worn, tip, stats: { ...this.stats }, ...this.result(false) });
    }
  },

  /** The black sphere round the head: 0 gone .. 1 nothing to be seen. */
  veil(k) { blackout.material.opacity = k; blackout.visible = k > 0.001; },
  /** The run ends without a monster in your face (it is already black). def: { name, hint, title, why }. False: dev mode "can't die". */
  die(def) {
    if (this.devRun && this.devRun.immortal) return false;
    if (this.visitor && !this.visitor.entered) this.clearVisitor();
    this.setState('gameover'); this.endOutage(); flash.set(false, true); this.fearPulse = 0;
    for (const p of this.passengers) p.inst.object.visible = false; // nobody left standing
    elev.setLight(0.05); audio.setMoving(false); audio.setDread(0.3); audio.setPresence(0);
    this.openMenu('gameover', { floor: this.floor, ...def, stats: { ...this.stats }, ...this.result(false) });
    return true;
  },

  /** Dev mode "can't die": the scare plays, then the ride goes on from where it was. */
  surviveScare(sc) {
    if (this.visitor === sc.v) this.visitor = null; if (this.hallWalk) { this.hallWalk = this.lost = false; this.drag = 1; player.position.set(0, 0, 0.3); player.rotation.set(0, 0, 0); yaw = pitch = 0; }
    this.fearPulse = 0; this.cabin(1);
    audio.setDread(0.1); audio.setPresence && audio.setPresence(0);
    this.autoCloseAt = null;
    if (sc.prev.state === 'descending') { this.setState('descending'); this.stateT = sc.prev.stateT; audio.setMoving(true); }
    else if (this.floor === 1) { this.setState('opening'); this.doorTarget = 1; }
    else { this.setState('closing'); this.doorTarget = 0; audio.door(); }
  },

  /** DEV: the last door, without the seven nights; nothing of it is kept. */
  rehearse() { this.enterHub(); this.exploring = false; standAt(0, 0.3, 0); this.furnish(false); this.final = null; this.rehearsal = true; this.last.begin(); },
  win() {
    this.rehearsal = false;
    for (const p of this.passengers) if (p.state !== 'walking') regulars.gone(p, 'home');
    this.setState('win');
    if (!this.devRun && (!this.challenge || loadProgress().unlocked >= this.night)) completeNight(this.night); // unlocks + saves night N+1 (game over keeps the same night)
    audio.setDread(0);
    // everyone who rode down with you walks out into the night first
    for (const p of this.passengers) if (p.state !== 'leaving') { this.stats.home++; if (!p.impostor) this.score.home(p.floors); steal.home(p); this.passengerLeave(p); }
    this.final = this.result(true);
    this.furnish(false, this.final.pay.total);
    if (this.corridor && this.corridor.board) { this.corridor.live = true; this.corridor.board.refresh(); }
    if (this.final.finale) { this.last.begin(); return; } // (one more at the door: last.js; then the page)
    this.openMenu('win', { stats: { ...this.stats }, floors: START_FLOOR, ...this.final });
  },
  /** The board in the courtyard, while you are out there. */
  get board() {
    if (!this.outside || !this.corridor.board) return null; const c = this.corridor; if (c.touchables) return c.touchables;
    const all = () => [c.board, c.stall, c.hub].filter(Boolean); // (the records; the stall's slate: shop.js; the time clock and the mirror: hub.js)
    return (c.touchables = { select: (r) => all().some((q) => q.select(r)), hover: (r) => all().reduce((a, q) => q.hover(r) || a, false), poke: (p) => all().some((q) => q.poke(p)), refresh: () => all().forEach((q) => q.refresh()), at: (id) => c.board.at(id), get tab() { return c.board.tab; } });
  },

  /** Points, grade, record, and the link that gives a friend this very night. */
  result(won) {
    records.list(); // (first: it takes over the old bests once)
    const r = this.score.finish(won, this.night, !this.devRun), c = this.challenge; records.forget(); if (!this.devRun) records.add({ points: r.points, grade: r.grade, night: this.night }); if (c && c.beat) records.rival(c);
    const link = this.devRun ? null : challengeLink({ night: this.night, seed: this.runSeed, beat: r.points, floors: c ? c.floors : menu.settings.floors }); this.shared = link && r.points > 0 ? { link, points: r.points, night: this.night } : null;
    const pay = wallet.count({ won, night: this.night, stats: this.stats, grade: r.grade }); const fin = won && !this.devRun && !c && story.last(this.night) && (!DEBUG || params.has('hub')); if (!this.devRun) wallet.add(pay.total);
    return { finale: fin, pay, cash: wallet.cash, score: r, beat: c && c.beat, link };
  },

  /** Night 1, first time ever: two floors with a line that says what to do, and one more to let go of the hand. */
  teach() {
    const v = this.visitor; if (this.lesson < 0 || this.state !== 'open' || !v || v.entered || v.z < -9 || (v.room && v.z < v.room.zm - 1.3) || this.lessonAt === this.floor) return;
    const m = v.def.kind === 'monster', i = this.schedule.indexOf(this.entry); if (i > 2) { this.lesson = -1; return; }
    this.lessonAt = this.floor; const vrOn = renderer.xr.isPresenting || events.fakeVR;
    events.tip(i === 2 ? tr('NOW YOU DECIDE', 'AHORA DECIDES TÚ') : m ? (vrOn ? tr('NOT HUMAN! PRESS CLOSE', '¡NO ES HUMANO! CIERRA') : how('NOT HUMAN! PRESS SPACE', 'NOT HUMAN! TAP CLOSE', '¡NO ES HUMANO! CIERRA', '¡NO ES HUMANO! ESPACIO')) : tr('A HUMAN. LET THEM IN', 'ES HUMANO. DÉJALO ENTRAR'), i === 2 ? 2.5 : 5);
  },

  applyCorridorLights() {
    const c = this.activeCorridor();
    if (!c) return;
    const p = c.power ?? 1; // 0 while this storey has no power
    if (c.theme.haze != null) { scene.fog.density = c.theme.haze; this.hazed = true; } else if (this.hazed) { this.hazed = false; scene.fog.density = 0.085; } // (clear air in the courtyard)
    for (let i = 0; i < corridorLights.length; i++) {
      const L = corridorLights[i], sp = c.lightSpecs[i];
      if (!sp) { L.intensity = 0; continue; }
      if (i === 0 && !c.theme.outdoor) L.position.set(DOOR_LAMP.x, DOOR_LAMP.y + c.group.position.y, DOOR_LAMP.z);
      else L.position.set(sp.x, sp.y + c.group.position.y, sp.z);
      L.color.setHex(sp.color); L.intensity = sp.base * sp.k;
      if (p < 1) {
        L.intensity *= p;
        if (i === 0) L.intensity = Math.max(L.intensity, sp.base * (this.jolt ? 0.7 : DARK.spill));
        else if (i === 1 && p < 0.5 && c.emergency) { const e = c.emergency; L.position.set(e.x, e.y + c.group.position.y, e.z); L.color.setHex(e.color); L.intensity = e.base; }
      }
    }
    if (p !== this.fogP) { // the fog goes black with the lights
      this.fogP = p; this.fogFrom = c;
      scene.fog.color.setHex(c.theme.fog).lerp(FOG_DARK, 1 - p); scene.background.copy(scene.fog.color);
    } else if (p < 1) { this.fogFrom = c; }
    else if (c !== this.fogFrom) { this.fogFrom = c; scene.fog.color.setHex(c.theme.fog); scene.background.setHex(c.theme.fog); }
  },

  update(dt) {
    this.dtLast = dt;
    events.before(); steal.before(); touch.before(); // (the last overlay on is the first one off)
    audio.tickLater(dt); // game-time sound timers (not called while paused)
    this.t += dt; this.stateT += this.state === 'descending' ? dt * events.rate * this.talkPace(dt) : dt; // (an event can hold the cabin between floors, a conversation slows it down)
    // doors
    const ds = dt / 1.3;
    if (this.doorT < this.doorTarget) this.doorT = Math.min(this.doorTarget, this.doorT + ds);
    else if (this.doorT > this.doorTarget) this.doorT = Math.max(this.doorTarget, this.doorT - ds);
    this.doorT = events.clampDoor(this.doorT);
    elev.setDoor(this.doorT);
    elev.glass.update(dt);
    nightCard.update(dt);
    this.fearPulse = Math.max(0, (this.fearPulse || 0) - dt * 0.4);
    // doors: a hit buckles them inward and they ring back (damped spring). Rattle is a smooth sine, not noise.
    this.doorShake = Math.max(0, (this.doorShake || 0) - dt * 1.6);
    this.doorPunch = Math.max(0, (this.doorPunch || 0) - dt * 2.2);
    this.doorRing = (this.doorRing || 0) + dt;
    if (this.doorShake > 0 || this.doorPunch > 0) {
      const ring = Math.sin(this.doorRing * 2 * Math.PI * 17), pk = this.doorPunch * this.doorPunch;
      const near = this.doorPunchSide || 1;
      elev.doorL.position.z = -1.065 + pk * (near < 0 ? 0.045 : 0.025) * (0.6 + 0.4 * ring) + ring * this.doorShake * 0.004;
      elev.doorR.position.z = -1.065 + pk * (near > 0 ? 0.045 : 0.025) * (0.6 + 0.4 * ring) - ring * this.doorShake * 0.004;
      elev.doorL.position.x += ring * this.doorShake * 0.006; elev.doorR.position.x -= ring * this.doorShake * 0.006;
      elev.doorL.rotation.y = pk * 0.03 * near; elev.doorR.rotation.y = pk * 0.03 * near;
    } else { elev.doorL.position.z = elev.doorR.position.z = -1.065; elev.doorL.rotation.y = elev.doorR.rotation.y = 0; this.doorRing = 0; }
    if (this.flickerT > 0 && !['jumpscare', 'gameover', 'descending'].includes(this.state)) {
      this.flickerT -= dt;
      if (this.flickerT <= 0) { this.flickerK = 0; this.jolt = 0; this.cabin(1); }
      else { // stutter: mostly dark with brief buzzing returns
        const on = Math.sin(this.t * 61) > 0.35 || Math.sin(this.t * 23.7) > 0.8;
        // no power: the blow jolts the dead tube awake instead, so you see what is hitting the door
        this.jolt = on && this.dark() ? 1 : 0; // (the lamp over the doors too, see applyCorridorLights)
        if (this.dark()) this.cabin(on ? 1.01 : 1); else this.cabin(on ? 0.85 : 1 - this.flickerK * 0.92);
      }
    }

    switch (this.state) {
      case 'descending': this.updateDescent(); break;
      case 'opening':
        if (this.doorT >= 1) {
          if (this.floor === 1) {
            const imp = this.passengers.find((p) => p.impostor && p.state !== 'leaving');
            if (imp) { this.passengerAttack(imp); break; }
            // the impostor you shot but never threw out gets up when the doors open on the courtyard
            const ib = this.bodies.find((b) => b.impostor && !b.out);
            if (ib) { if (ib.rd && ib.rd.mode === 'sim') this.riseBody(ib, 2.4); break; }
            this.win(); break;
          }
          this.setState('open');
        }
        break;
      case 'open':
        if (this.autoCloseAt != null && this.t >= this.autoCloseAt && !this.leaverInDoorway() && !this.bodyBusy()) {
          this.autoCloseAt = null; this.setState('closing'); this.doorTarget = 0; audio.door(); break;
        }
        // empty floors and visitors who never reach the door: doors close by themselves
        if (!this.visitor && this.autoCloseAt == null && this.stateT > (this.bodies.some((b) => !b.out) ? 18 : 9) && !this.leaverInDoorway() && !this.bodyBusy()) { this.setState('closing'); this.doorTarget = 0; audio.door(); }
        break;
      case 'closing':
        if (this.doorT <= 0) {
          if (this.visitor && !this.visitor.entered) {
            // rejected visitor stays pressed to the glass until the cabin leaves
          }
          const vv = this.visitor;
          const angry = vv && vv.phase === 'rejected' && vv.def.kind === 'monster';
          // the cabin answers the button at once: one hit on the glass is enough, and it never waits for a monster that
          // is still down the hall (it keeps attacking while the floor slides away)
          // (one that is at the glass gets a second and a half there: long enough to leave its mark, never past 4 s)
          const at = contact.state && contact.state.v === vv ? contact.time : 0;
          const wait = !angry ? 1.6 : at > 0 ? Math.min(4, Math.max(2.1, this.stateT + 1.5 - at)) : vv.slam && vv.slam.hits ? 2.6 : 2.8;
          if (this.stateT > wait) this.descend();
        }
        break;
      case 'jumpscare': this.updateJumpscare(dt); break;
      case 'below': this.below.update(dt); break;
      case 'last': this.last.update(dt); break;
    }
    this.updateOutage(dt); this.updateTorch(dt); darkness.update(dt, this.dark() && this.state !== 'jumpscare', this.doorT > 0.5, !!events.active || !!this.scare, this.visitor && this.visitor.z);
    if (this.state !== 'jumpscare') { dud.before(); this.updateVisitor(dt); disguise.update(dt); this.leaveRoom(); }
    dud.update(dt);
    if (this.lobby) this.updateLobby(dt);
    this.updateOutside(dt);
    crew.update(dt);
    this.updatePassengers(dt);
    this.updateReactions(dt);
    touch.after(dt); steal.after(dt);
    this.updateBodies(dt);
    gear.update(dt);
    fright.update(dt); events.update(dt); this.teach();
    if (this.corridor) this.corridor.update(dt, this.exploring ? camera.getWorldPosition(camWorld) : null, this.exploring ? camera.getWorldDirection(gazeW) : null);
    if (this.nextCorridor) this.nextCorridor.update(dt);
    for (const p of this.shaft) p.c.update(dt);
    this.applyCorridorLights();
    for (const [id, g] of this.grabs) if (g.b.rd) haptics.drag(grabHand(id), g.b.rd.particles[g.i].p, dt);
    haptics.update(dt);
  },
};
game.shoved = (p) => touch.holds(p);
window.GAME = game;
gear = createGear({ scene, game, camera, elev, hands, gun, flash, haptics, renderer });
const gore = createGore({ parent: elev.group, scene, elev });
const darkness = createDark({ scene, camera, flash });
hands.onWall = (side, p) => { haptics.play('wall', side); gearSfx.pat(p, p.z < -0.98 && elev.glass.WIN.y0 < p.y && p.y < elev.glass.WIN.y1); };
flash.onLow = (dead) => { // told once a night
  const k = dead ? 'dead' : 'low'; haptics.play('dry', 'left'); if (game.tipped[k]) return; game.tipped[k] = true;
  events.tip(dead ? tr('THE BATTERY IS DEAD', 'SE ACABÓ LA PILA') : tr('LOW BATTERY. SAVE IT', 'POCA PILA. CUÍDALA'), 3.5);
};
// pushing and hitting people with your hands
events = createEvents({ game, elev, hands, haptics, renderer, camera, scene });
const contact = createContact({ game, glass: elev.glass, camera, haptics }); game.contact = contact;
const shift = createShift({ game, camera, events, haptics }), dud = createDud({ game, events, shift, camera, haptics, elev }); dud.on = !DEBUG; const disguise = createDisguise({ game, shift }); disguise.on = !DEBUG; dud.blink = (k) => disguise.blink(k); disguise.before = (v) => { dud.before(); contact.undo(v); }; // (tests turn it on: tools/dud.py) CLOSE failing, and the hall that turns
const regulars = createRegulars({ humans: HUMANS }); regulars.on = !DEBUG; game.regulars = regulars; // who rode with you before (tests turn it on)
game.below = { active: false, walk: false, drop() {}, select() {}, grab() {}, shoot() { return null; } };
const crew = createCrew({ game, camera, scene, spots: PASSENGER_SPOTS, events, haptics, inVR: () => renderer.xr.isPresenting });
game.crewApi = crew; const fright = game.fright = createFright({ game, camera, crew, events, gear, gun, inVR: () => renderer.xr.isPresenting });
fright.ray = () => { if (renderer.xr.isPresenting) { const c = controllers.find((q) => q.userData.input && q.userData.input.handedness === 'right'); if (!c) return null; rayFrom(c); return gun.ray ? gun.ray(raycaster).ray : raycaster.ray; } return centreRay(); };
game.below = createBelow({ game, elev, camera, scene, haptics, events, crew, flash, mirror: () => events.KINDS.mirror, gear, gun, inVR: () => renderer.xr.isPresenting, speed: () => (menu.settings.moveSpeed || 1.2) / 1.2, place() { yaw = pitch = 0; player.position.set(0, 0, 0.3); player.rotation.set(0, 0, 0); } });
game.last = createLast({ game, elev, camera, haptics, hints, over: (id) => game.ending(id, !game.rehearsal) });
game.spareRound = () => { if (gear.available('gun') && !gear.ammo.endless) gear.ammo.putBack(); };
game.helpPush = () => crew.push(); game.busyHelping = (p) => crew.helping(p);
game.eventsOn = !DEBUG; // tests play without them unless they ask
const touch = createTouch({ game, hands, gear, player, camera, haptics, closeHit: elev.closeHit, spots: PASSENGER_SPOTS, stopZ: STOP_Z, inVR: () => renderer.xr.isPresenting });
const steal = createSteal({ game, camera, scene, hands, gear, flash, haptics, events, crew, touch, dispose: disposeObject, inVR: () => renderer.xr.isPresenting, menuOpen: () => menu.visible });
game.stealApi = steal; // (crew.js and touch.js ask it)

const menu = createMenu({ scene, camera, audio, renderer });
/** Hand the link to a friend: the phone's own share sheet, otherwise the clipboard. */
async function share({ link, points, night }) {
  const text = tr(`I got ${points} points on night ${night} of DON'T LET IT IN. Same night, same people: beat me.`, `Hice ${points} puntos en la noche ${night} de DON'T LET IT IN. Te toca la misma noche y la misma gente: a ver si me ganas.`);
  if (records.named) link += `&w=${records.name}`; // signed
  try { if (navigator.share) { await navigator.share({ text, url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text} ${link}`); menu.note(tr('LINK COPIED', 'LINK COPIADO')); } catch (e) { window.prompt(tr('Copy this link:', 'Copia este link:'), link); }
}
// ---- how you got here, and the changing room (arrival.js). While it runs the game itself stands still.
const arrival = createArrival({
  scene, camera, lights: corridorLights, fog: scene.fog, inVR: () => renderer.xr.isPresenting, tilt(p) { if (!renderer.xr.isPresenting && !tilted) pitch = p; },
  view(x, y, z, w, p = 0) {
    tilted = false; if (!renderer.xr.isPresenting) { yaw = 0; pitch = p; player.rotation.set(0, w, 0); player.position.set(x, (y ?? 1.62) - camera.position.y, z); camera.rotation.set(pitch, 0, 0, 'YXZ'); player.updateMatrixWorld(true); return; }
    player.updateMatrixWorld(true); const d = camera.getWorldDirection(new THREE.Vector3()); turnPlayer(angDiff(Math.atan2(-d.x, -d.z), w)); player.updateMatrixWorld(true); camera.getWorldPosition(headW); player.position.x += x - headW.x; player.position.z += z - headW.z; player.position.y += y == null ? -player.position.y : y - headW.y; player.updateMatrixWorld(true);
  },
  /** Only a flat screen: the camera drifts, the look round stays. */
  slide(x, y, z) { player.position.set(x, y - camera.position.y, z); player.updateMatrixWorld(true); },
  world(on) { elev.group.visible = on; if (game.corridor) game.corridor.group.visible = on; for (const q of [...game.passengers, ...game.bodies]) q.inst.object.visible = on; /* (nobody of the cabin walks into the film) */ if (on) { player.position.set(0, 0, 0.3); player.rotation.set(0, 0, 0); yaw = pitch = 0; game.hazed = true; game.fogFrom = null; game.fogP = null; shifted = '?'; } else { hints.hush(); nightCard.hide(); panel.mesh.visible = false; menu.hide(); camera.clearViewOffset(); shifted = ''; } },
  dark(k) { blackout.visible = k > 0.002; blackout.material.opacity = k; },
  menu(on) { if (!on) { menu.hide(); return; } menu.show('look', {}); const at = new THREE.Vector3(0.58, 1.5, -0.98); if (!menu.group.visible) return; camera.getWorldPosition(camWorld); at.y = camWorld.y - 0.1; menu.group.position.copy(at); menu.group.lookAt(camWorld.x, at.y, camWorld.z); },
});
menu.leave = () => { if (!game.hubbed) return false; game.toTitle(); return true; };
/** The eyes at x, z looking along w (0: down the halls). */
function standAt(x, z, w) {
  if (!renderer.xr.isPresenting) { yaw = w; pitch = 0; player.rotation.set(0, 0, 0); player.position.set(x, player.position.y, z); camera.rotation.set(0, w, 0, 'YXZ'); player.updateMatrixWorld(true); return; }
  player.updateMatrixWorld(true); const d = camera.getWorldDirection(new THREE.Vector3()); turnPlayer(angDiff(Math.atan2(-d.x, -d.z), w)); player.updateMatrixWorld(true); camera.getWorldPosition(headW); player.position.x += x - headW.x; player.position.z += z - headW.z; player.updateMatrixWorld(true);
}
// standing or in a chair, and how tall (stance.js)
const stance = createStance({ renderer, camera, settings: menu.settings, save: () => menu.save(), stand: { at: standAt, where: () => { camera.getWorldPosition(headW); const d = camera.getWorldDirection(new THREE.Vector3()); return { x: headW.x, z: headW.z, w: Math.atan2(-d.x, -d.z) }; } } });
menu.body = stance; stance.onMove = () => { if (menu.visible && menu.screen === 'body') { menu.render('body'); game.placeMenu(); } };
/** PC, in the courtyard: the two keys worth knowing, small, in a corner. */
const foot = document.createElement('div'); foot.style.cssText = 'position:fixed;right:18px;bottom:14px;z-index:4;pointer-events:none;display:none;font:700 14px/1.2 "Courier New",monospace;color:#b8ac88;text-shadow:0 1px 3px #000'; document.body.appendChild(foot); let footWas = '';
function footer() { const s = !TOUCH && !renderer.xr.isPresenting && !menu.visible && !arrival.active && game.outside ? `ENTER  ${tr('play night', 'jugar la noche')} ${game.corridor.hub.sel}     ESC  ${tr('menu', 'menú')}` : ''; if (s === footWas) return; footWas = s; foot.textContent = s; foot.style.display = s ? 'block' : 'none'; }
let tilted = false; // (somebody turned the view by hand: leave it alone)
/** Input during the film: look round, keep pressing to skip, use the page in front of the mirror. */
function arrivalInput(dt) {
  gear.show(false); if (renderer.xr.isPresenting) { hands.room = null; hands.pointAt = null; hands.update(dt); let over = false; for (const c of controllers) { rayFrom(c); const h = menu.visible && !over && menu.hover(raycaster); over = over || h; c.userData.line.scale.z = menu.visible ? 2 : 0.001; c.userData.line.material.opacity = h ? 0.9 : 0.4; } }
  menu.update(dt); if (mobile) { mobile.free = !menu.visible; mobile.update({ menu: true, es: spanish() }); }
}
menu.onAction = (action, value) => {
  audio.click();
  if (action === 'center') { stance.center(!(game.state === 'hub' || game.exploring)); return; }
  if (action === 'body') { menu.settings.body.done = true; menu.save(); game.toTitle(); return; } // (asked before anything else, the first time)
  if (action === 'ready') { look.settle(); arrival.ready(); return; }
  if (action === 'look') { arrival.play(() => game.toTitle('mirror'), ['mirror']); return; }
  if (action === 'reset') { // as if nobody had ever opened the game: only our own keys (other pages share this address), then a fresh page
    try { Object.keys(localStorage).filter((k) => k.startsWith('dlii-')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* storage unavailable */ }
    location.reload(); return;
  }
  if (['nextnight', 'title', 'restart'].includes(action) && game.tale(() => menu.onAction(action, value))) return;
  if (action === 'finale') { menu.hide(); game.rehearse(); return; }
  if (action === 'arrival') { arrival.play(() => game.toTitle(), ['taxi', 'hotel', 'lobby', 'mirror', 'board', ...story.seen.sort().map((n) => NIGHT_FILMS[n]), ...story.ends.map((e) => ENDINGS[e].film)]); return; }
  if (action === 'film') { arrival.play(() => game.toTitle(), [value]); return; }
  if (action === 'start' && value && value.night === 1 && !value.dev && arrival.due && (!DEBUG || /[?&]arrival/.test(location.search))) { if (mobile) mobile.full(); arrival.play(() => game.start(value)); return; }
  if (action === 'challenge') game.start({ night: challenge.night, challenge });
  else if (action === 'share') share(value);
  else if (action === 'start') game.start(value || {});           // value: { night } (title: continue / new game / night select)
  else if (action === 'restart' && game.below.active) { menu.hide(); game.below.retry(); }
  else if (action === 'restart') game.start({ night: game.night, dev: game.devRun, challenge: game.challenge }); // try again = same night
  else if (action === 'nextnight') game.start({ night: game.night + 1, dev: game.devRun });
  else if (action === 'resume') { if (game.state === 'hub' && game.reworded) { game.toTitle(); return; } menu.hide(); crew.show(true); game.paused = false; if (game.state === 'descending') audio.setMoving(true); }
  else if (action === 'title') game.toTitle();
  else if (action === 'explore') { menu.hide(); game.exploring = true; game.left = false; game.told = 0; if (gear.has('gun')) gear.setWorn('gun', true, { silent: true }); if (game.board) game.board.refresh(); } // walk out into the courtyard; B/Y brings the menu back
  else if (action === 'exitvr') { const sess = renderer.xr.getSession(); if (sess) sess.end(); }
};

// Build every character + corridor once and compile their shaders up front, so nothing stalls mid-game
// the first time a new kind of character or material appears.
function menuOpen() { return menu.visible; }
/** PC: the picture is coarse on purpose, the small print of the menu must not be. */
let sharp = false; function focusMenu() { const on = !TOUCH && !renderer.xr.isPresenting && menu.visible; if (on === sharp || renderer.xr.isPresenting) return; sharp = on; renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * (on ? 1 : 0.4)); }
let warmed = false;
function warmup() {
  if (warmed) return; warmed = true;
  warmPass();
  // night 4 is next (or unlocked): also build the shader variants with the flashlight's extra light now, while idle
  if ((DEV || loadProgress().unlocked >= 3) && !flash.enabled) { flash.setEnabled(true); warmFlash(); flash.setEnabled(false); }
}
// one hidden material per shader variant, kept alive so three.js doesn't throw the compiled program away
let flashWarm = false; const keepAlive = [];
function warmFlash() { if (flashWarm) return; flashWarm = true; warmPass(true); }
function warmPass(keep = false) {
  const tmp = new THREE.Group(); tmp.position.set(0, -60, 0); scene.add(tmp);
  // also every material variant that only shows up mid-game: door decals, hands, the menu
  for (const x of [-0.2, 0.2]) elev.glass.spatter('blood', x, 1.5); elev.glass.update(0.1);
  try { tmp.add(hands._build('right').root); } catch (e) { /* ignore */ }
  const menuWasOpen = menu.visible; if (!menuWasOpen) menu.show('title');
  for (const def of [...MONSTERS, ...HUMANS]) {
    try { const inst = def.build(makeCtx(makeRng(7))); if (inst && inst.object) tmp.add(inst.object); } catch (e) { /* ignore */ }
  }
  for (const th of Object.keys(THEMES)) { const c = buildCorridor(th, makeRng(3), { floor: 5 }); tmp.add(c.group); }
  tmp.add(buildPatio(makeRng(4)).group);
  try { renderer.compile(scene, camera); } catch (e) { console.warn('warmup compile failed', e); }
  elev.glass.clear();
  if (!menuWasOpen) menu.hide();
  const kept = new Set();
  tmp.traverse((n) => {
    if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach((m) => {
      const pr = keep && renderer.properties.get(m).currentProgram;
      if (pr && !kept.has(pr)) { kept.add(pr); keepAlive.push(m); } else if (!keepAlive.includes(m)) m.dispose();
    });
  });
  tmp.removeFromParent();
}
// warm up while the page is idle on the landing screen, not when the headset session starts
setTimeout(() => {
  try { warmup(); } catch (e) { console.warn(e); }
  if (mobile && game.state === 'intro' && !menu.visible) { ui.style.display = 'none'; mobile.open(); game.toTitle(); } // a phone goes straight to its first screen
}, 300);

// ---------------- hover + poke ----------------
const pokePos = new THREE.Vector3(), btnPos = new THREE.Vector3();
let pokeCooldown = 0;
// ---- walking around inside the cabin ----
const CAB_LIMIT = { x: 0.78 + GROW, zMin: -0.82, zMax: 0.82 + GROW };
const _mvF = new THREE.Vector3(), _mvR = new THREE.Vector3();
const headW = new THREE.Vector3();
let snapReady = true, pauseHeld = false, torchHeld = false, cylHeld = false;
let stickHeld = '';
function clampPlayer() {
  camera.getWorldPosition(headW);
  if (game.below.walk) { const [x, z] = game.below.clamp(headW); player.position.x += x - headW.x; player.position.z += z - headW.z; return; }
  if (game.hallWalk) { // out into the hall for somebody (ev/help.js); between the open doors nothing holds you
    let x = headW.x, z = headW.z; if (z > -1.35) { const lim = z > -0.83 ? 0.78 + GROW : 0.4; if (z > -1.25 || Math.abs(x) < 0.9) x = Math.max(-lim, Math.min(lim, x)); z = Math.min(0.82 + GROW, z); if (!events.KINDS.help.walk && z > -0.95) z = Math.max(CAB_LIMIT.zMin, z); } else { [x, z] = events.KINDS.help.limit(x, z); if (z > -1.4 && Math.abs(x) > 0.4) z = -1.4; }
    player.position.x += x - headW.x; player.position.z += z - headW.z; return;
  }
  if (game.exploring && game.state !== 'below') { // out of the cabin, through the passage, into the courtyard (no further than the gate)
    const inPassage = headW.z > -4.4;
    let wallZ = 0, lim = headW.z > -1.0 ? (headW.z > -0.83 ? 0.78 + GROW : 0.4) : inPassage ? 0.98 : headW.z < PATIO.gate + 0.6 ? 1.05 : PATIO.side + 0.85;
    if (!inPassage || Math.abs(headW.x) < 1.15) wallZ = 0; else if (headW.z < -3.4) wallZ = -4.72; // (against the wall beside the passage: stay in the courtyard)
    if (wallZ) { player.position.z += wallZ - headW.z; headW.z = wallZ; lim = PATIO.side + 0.85; }
    let x = Math.max(-lim, Math.min(lim, headW.x)), z = Math.max(-17.6, Math.min(0.82 + GROW, headW.z));
    for (const [sx, sz, r] of (game.corridor && game.corridor.solids) || []) { const ex = x - sx, ez = z - sz, d = Math.hypot(ex, ez); if (d < r && d > 1e-4) { x = sx + ex / d * r; z = sz + ez / d * r; } }
    player.position.x += x - headW.x; player.position.z += z - headW.z;
    if (z < PATIO.gate && game.state === 'hub' && !menu.visible) { const n = Math.max(0, 7 - loadProgress().unlocked + 1); player.position.z += PATIO.gate + 0.15 - z; if (!hints.text) hints.say(n ? tr(`${n} ${n > 1 ? 'nights' : 'night'} to go. Not one less`, `${n > 1 ? `Te faltan ${n} noches` : 'Te falta una noche'}. Ni una menos`) : tr('The taxi does not look at you', 'El taxi no te voltea a ver')); }
    if (z < PATIO.gate && game.state === 'win' && !menu.visible) { player.position.z += PATIO.gate + 0.9 - z; game.pause(); } // through the gate: what now? (the same page as before)
    return;
  }
  const dx = Math.max(-CAB_LIMIT.x, Math.min(CAB_LIMIT.x, headW.x)) - headW.x;
  const dz = Math.max(CAB_LIMIT.zMin, Math.min(CAB_LIMIT.zMax, headW.z)) - headW.z;
  player.position.x += dx; player.position.z += dz;
}
/** Running, outside the cabin only: the button over the stick (phone), Shift (PC), the left stick pressed in while you walk (VR). */
let runK = 0, vrRun = false;
function runs(dt) { const on = (game.exploring || game.hallWalk) && !(game.drag < 1) && !game.paused && (keys.has('ShiftLeft') || keys.has('ShiftRight') || vrRun || !!(mobile && mobile.run)); runK += ((on ? 1 : 0) - runK) * Math.min(1, dt * 6); }
function movePlayer(ax, ay, dt) { // ax/ay: -1..1 stick (y forward = -1)
  if (Math.abs(ax) < 0.15 && Math.abs(ay) < 0.15) return;
  camera.getWorldQuaternion(_fq);
  const fwd = _mvF.set(0, 0, -1).applyQuaternion(_fq); fwd.y = 0; fwd.normalize();
  const right = _mvR.set(-fwd.z, 0, fwd.x);
  const sp = (menu.settings.moveSpeed || 1.2) * dt * (game.exploring || game.hallWalk ? 1.6 * (1 + 0.45 * runK) * (game.drag ?? 1) : 1); // (the courtyard: nobody wants to cross it slowly; runK: running)
  player.position.addScaledVector(fwd, -ay * sp).addScaledVector(right, ax * sp);
}
/** Your own feet and breath, outside the cabin only: what you hear of the others comes in between. */
const stepAt = new THREE.Vector3(); let gone = 0, breath = 0, breathT = 0, inhale = false;
function footfall(dt) {
  camera.getWorldPosition(headW); const d = Math.hypot(headW.x - stepAt.x, headW.z - stepAt.z); stepAt.copy(headW); const out = (game.exploring || game.hallWalk || game.below.walk) && headW.z < -1 && !game.paused && !menu.visible && !['jumpscare', 'gameover'].includes(game.state), tense = game.hallWalk || game.below.walk;
  if (out && d < 0.5) { gone += d; if (gone > (runK > 0.5 ? 0.95 : 0.7)) { gone = 0; audio.step(stepAt.clone().setY(headW.y - 1.6), runK > 0.5 ? 0.5 : 0.22); } }
  breath = Math.max(0, Math.min(1, breath + (out && d > 0.005 && (runK > 0.5 || game.drag < 1) ? dt / 5 : -dt / 7)));
  if (breath > 0.18 && !game.paused && tense) { breathT -= dt; if (breathT <= 0) { inhale = !inhale; breathT = (inhale ? 0.42 : 0.62) * (1.7 - breath * 0.8); audio.breathe && audio.breathe(inhale, 0.12 + breath * 0.3); } }
}
game.breath = () => breath;
function turnPlayer(angle) { // rotate the dolly around the head so the view pivots in place
  camera.getWorldPosition(headW);
  player.position.sub(headW).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(headW);
  player.rotation.y += angle;
}

const _palm = new THREE.Vector3(), _gq = new THREE.Quaternion();
function updateInput(dt) {
  let hover = false;
  pokeCooldown -= dt; runs(dt);
  gear.show(!menu.visible && !game.paused && !['intro', 'hub', 'gameover'].includes(game.state)); steal.show(!menu.visible && !game.paused);
  const torchShown = flash.enabled && !menu.visible && !game.paused && !['intro', 'hub', 'gameover', 'jumpscare'].includes(game.state);
  if (renderer.xr.isPresenting) {
    elev.closeHit.getWorldPosition(btnPos);
    let stick = '';
    let pauseBtn = false, torchBtn = false, cylBtn = false;
    const leftHand = hands.slots.some((s) => s.source && s.source.handedness === 'left');
    for (const c of controllers) {
      const src = c.userData.input, gp = src && src.gamepad;
      if (gp && !menu.visible && game.state !== 'jumpscare') {
        const ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
        if (src.handedness === 'left') { const walks = Math.hypot(ax, ay) > 0.4; if (!walks) vrRun = false; else if ((game.exploring || game.hallWalk) && gp.buttons[3] && gp.buttons[3].pressed) vrRun = true; movePlayer(ax, ay, dt); }
        else if (menu.settings.snapTurn !== false) {
          if (Math.abs(ax) > 0.7 && snapReady) { snapReady = false; turnPlayer(ax > 0 ? -Math.PI / 4 : Math.PI / 4); }
          if (Math.abs(ax) < 0.3) snapReady = true;
        } else if (Math.abs(ax) > 0.2) turnPlayer(-ax * 2.2 * dt);
      }
      if (gp && gp.buttons[5] && gp.buttons[5].pressed) pauseBtn = true; // B or Y button
      if (gp && gp.buttons[4] && gp.buttons[4].pressed && (src.handedness === 'left' || !leftHand)) torchBtn = true; // X: flashlight (A if there is no left controller)
      if (gp && gp.buttons[4] && gp.buttons[4].pressed && src.handedness === 'right') cylBtn = true; // A: the revolver's cylinder
      if (gp && gp.buttons[3] && gp.buttons[3].pressed && !(vrRun && src.handedness === 'left')) stick += src.handedness; // stick click: holster / chest clip
      if (gp && gp.buttons[1]) c.userData.squeeze = gp.buttons[1].value > 0.5 || (c.userData.squeeze && gp.buttons[1].value > 0.3);
      rayFrom(c);
      if (menu.visible) {
        const onBtn = menu.hover(raycaster);
        c.userData.line.scale.z = 2; c.userData.line.material.opacity = onBtn ? 0.9 : 0.4;
        continue;
      }
      const hit = raycaster.intersectObject(elev.closeHit, false)[0];
      hover ||= !!hit;
      // faint short pointer normally; a full beam only when it's on the CLOSE button
      const hand = src ? src.handedness : '';
      const onBox = !hit && !hands.holding(hand === 'right' ? hand : '') && gear.pick(raycaster); // or on the supply box
      c.userData.line.scale.z = hit ? hit.distance : onBox ? onBox.d : 0.25;
      c.userData.line.material.opacity = hit || onBox ? 0.9 : 0.12;
      c.userData.line.visible = !!hit || !!onBox || !hands.holding(hand); // the revolver is its own pointer
      // squeeze at the supply box: its lid / an item. Near a body: grab it; it follows the hand until you let go
      const id = 'c' + controllers.indexOf(c), pm = hands.palm && hands.palm(hand, _palm);
      if (!pm) c.localToWorld(_palm.set(0, -0.04, 0.05));
      const fresh = !!c.userData.squeeze && !c.userData.wasSq; if (fresh && !game.paused) game.below.grab(_palm); c.userData.wasSq = !!c.userData.squeeze;
      const sq = !!c.userData.squeeze && !game.paused, own = steal.busy(hand), mine = events.grip(hand, _palm, sq && !own), box = gear.grip(hand, _palm, sq && !mine && !own);
      if (box || mine || steal.grip(hand, _palm, sq && !mine && !box, raycaster.ray)) { if (game.grabs.has(id)) game.grabEnd(id); } else if (c.userData.squeeze && !game.paused) {
        if (game.grabs.has(id)) game.grabMove(id, _palm); else if (!game.grabStart(id, _palm) && fresh) game.grabFar(id, raycaster.ray, _palm);
      } else if (game.grabs.has(id)) game.grabEnd(id);
    }
    if (pauseBtn && !pauseHeld) { if (menu.visible && (game.paused || game.state === 'hub')) menu.onAction('resume'); else game.pause(); }
    pauseHeld = pauseBtn;
    // one controller only: A is the cylinder while it is out or the box is in reach, otherwise the flashlight
    if (cylBtn && !leftHand && gear.has('torch')) { if (gun.open || gear.root.getWorldPosition(btnPos).distanceTo(_palm) < 0.7) torchBtn = false; else cylBtn = false; elev.closeHit.getWorldPosition(btnPos); }
    for (const [h, id] of [['right', 'gun'], ['left', 'torch']]) if (stick.includes(h) && !stickHeld.includes(h)) game.toggleWorn(id);
    stickHeld = stick;
    if (torchBtn && !torchHeld) game.toggleFlash();
    torchHeld = torchBtn;
    if (cylBtn && !cylHeld) game.toggleCylinder();
    cylHeld = cylBtn;
    hands.pointAt = game.paused || menu.visible ? null : btnPos; // the index finger straightens near CLOSE
    camera.getWorldPosition(camWorld);
    if (game.exploring || camWorld.z < -1 || Math.abs(camWorld.x) > 1 || camWorld.z > 1) hands.room = null; else { hands.room = _room; _room.gap = Math.max(0, elev.doorR.position.x - 0.285); }
    hands.update(dt); gear.carry(dt); gear.vrUpdate(dt);
    if (poked && hands.tips.every((q) => !q || q.distanceTo(btnPos) > 0.075)) poked = false; // (the finger has to come off it)
    for (const tip of hands.tips) {
      if (tip && !menu.visible && game.board && game.board.poke(tip)) haptics.play('button', (hands.slots[hands.tips.indexOf(tip)].source || {}).handedness);
      if (tip && !menu.visible) gear.poke(tip);
      if (tip && !menu.visible && !game.paused && tip.distanceTo(btnPos) < 0.06 && pokeCooldown <= 0 && !poked) { poked = true; pokeCooldown = game.dead && !game.dead.ok && game.dark() ? 0.15 : 1; const sl = hands.slots[hands.tips.indexOf(tip)]; game.pressClose(sl.source ? sl.source.handedness : undefined); }
    }
  }
  if (game.board && !menu.visible) { if (renderer.xr.isPresenting) { for (const c of controllers) { if (!c.visible) continue; rayFrom(c); if (game.board.hover(raycaster)) break; } } else if (!TOUCH) { raycaster.setFromCamera(mouseAt, camera); game.board.hover(raycaster); } }
  { const q = game.buttonGlow(dt), d = dud.failing || (game.dead && !game.dead.ok && game.dead.got > 0); elev.setHover(d ? q > 0 : hover || game.dark()); if (mobile) mobile.dead = d ? 1 - q * 0.6 : 0; } // CLOSE glows on its battery when the power is out
  if (!renderer.xr.isPresenting) {
    gear.holdPC(dt);
    gear.carry(dt);
    if (gear.inHand('torch')) flash.holdPC(game.torchReach());
    const g = game.grabs.get('pc');
    if (g && g.dirLocal) {
      camera.getWorldPosition(_palm); camera.getWorldQuaternion(_gq);
      game.grabMove('pc', _palm.addScaledVector(g.dirLocal.clone().applyQuaternion(_gq), g.dist));
    }
  }
  if (!renderer.xr.isPresenting && !menu.visible) { // WASD / arrows
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
    if ((kx || ky) && events.lean) events.leave(); // (a step stands you up)
    if (!bend(dt)) { movePlayer(kx, ky, dt); if (mobile) movePlayer(mobile.move.x, mobile.move.y, dt); }
  }
  events.hold = !renderer.xr.isPresenting && !menu.visible && (keys.has('Space') || keys.has('KeyC') || (mobile && (events.active === 'door' ? mobile.push : mobile.hold)) || (dragging && moved < 40 && (mouseOnDoors() || events.holds(raycaster))));
  if (!events.lean || renderer.xr.isPresenting) clampPlayer(); footfall(dt);
  flash.update(dt, torchShown);
  menu.update(dt);
  if (mobile) mobileState();
}

// ---------------- loop ----------------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (!renderer.xr.isPresenting) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  if (arrival.active) { arrivalInput(dt); arrival.update(dt); } else { if (mobile) mobile.free = false; updateInput(dt); if (!game.paused) game.update(dt); }
  stance.update(dt); hints.update(dt); footer(); focusMenu();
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
  gear.toVR();
  audio.init();
  stance.begin(); setTimeout(() => { if (!renderer.xr.isPresenting) return; if (menu.settings.body.done) game.toTitle(); else game.openMenu('body', { first: true }); }, 700); // (the head has to be tracked first)
});
renderer.xr.addEventListener('sessionend', () => {
  stance.end();
  ui.style.display = '';
  arrival.stop(); game.resetRun(); game.setState('intro'); menu.hide(); // nothing keeps running behind the landing page
});

if (TOUCH) { // a phone plays on its own screen
  document.body.classList.add('phone'); ui.innerHTML = `<h1>DON'T LET IT IN</h1><p>${tr('Loading...', 'Cargando...')}</p>`;
  addEventListener('pointerup', () => { audio.init(); mobile.full(); }, { once: true, capture: true }); // sound and whole screen need a first tap
  document.addEventListener('click', () => audio.init(), { capture: true });
}
/** The first page of a PC or a Quest: a card on the wall, in either language. */
let vrState = 0; // 0: there is one (or nobody knows yet), 1: no headset
function frontPage() {
  if (TOUCH) return; const $ = (q) => ui.querySelector(q); document.documentElement.lang = tr('en', 'es'); ui.style.setProperty('--paper', paperTile()); ui.style.setProperty('--metal', metalTile());
  $('#say').textContent = tr('You take an elevator 20 floors down. You never know where it stops. Every time the doors open, someone walks toward you.', 'Bajas 20 pisos en elevador y no sabes dónde se va a parar. Cada vez que se abre la puerta, alguien camina hacia ti.');
  $('#rule').innerHTML = tr('Let <b>humans</b> in. <b class="warn">If it is not human, press CLOSE.</b>', 'Si es <b>humano</b>, déjalo entrar. <b class="warn">Si no, aprieta CERRAR.</b>');
  vrBtn.textContent = vrState ? tr('VR NOT AVAILABLE', 'AQUÍ NO HAY VR') : tr('ENTER VR', 'ENTRAR EN VR'); flatBtn.textContent = tr('PLAY WITHOUT VR', 'JUGAR SIN VR'); $('#lang').textContent = tr('ESPAÑOL', 'ENGLISH');
  $('#hint').textContent = tr('Headphones recommended. Contains disturbing imagery and jumpscares.', 'Usa audífonos. Hay sustos e imágenes fuertes.');
}
frontPage(); onLang(() => { game.reworded = true; frontPage(); }); // (what hangs in the courtyard is made again when you go back to it)
if (!TOUCH) document.getElementById('lang').addEventListener('click', () => setLang(spanish() ? 'en' : 'es'));
async function setupVR() {
  if (TOUCH) return;
  if (!navigator.xr) { vrState = 1; frontPage(); vrBtn.disabled = true; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) { vrState = 1; frontPage(); vrBtn.disabled = true; return; }
  vrBtn.addEventListener('click', async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
      await renderer.xr.setSession(session);
      session.updateTargetFrameRate?.(72).catch?.(() => {});
    } catch (e) { console.error(e); vrBtn.textContent = tr('VR FAILED: ', 'NO SE PUDO ENTRAR: ') + e.message; }
  });
}
setupVR();
flatBtn.addEventListener('click', () => {
  ui.style.display = 'none'; audio.init(); if (mobile) mobile.start(); game.toTitle();
});

elev.setDoor(0);
renderer.setAnimationLoop(DEBUG && params.has('still') ? null : frame);

// ---------------- debug helpers (used for automated screenshots) ----------------
if (DEBUG) {
  window.DBG = {
    /** Jump straight to a floor with a given visitor id and simulate t seconds. */
    setup({ near = false, id = null, kind = 'monster', floor = 12, theme = 'apartment', t = 6, yaw: y = 0, pitch: p = 0, dark = false, night = null, torch = null, impostor = false, seed = 1234 } = {}) {
      if (night != null) { game.night = night; game.features = featuresForNight(night); }
      game.endOutage(); game.applyFeatures(); if (game.corridor && !!game.corridor.emergency !== dark) { game.corridor.dispose(); game.corridor = null; }
      ui.style.display = 'none';
      panel.mesh.visible = false; elev.setLight(1); vignette.material.opacity = 0; blackout.material.opacity = 0; blackout.visible = false; elev.group.position.set(0, 0, 0);
      if (game.scare) game.scare.v.inst.object.removeFromParent(); game.scare = null;
      for (const q of game.passengers) q.inst.object.removeFromParent();
      if (game.nextCorridor) { game.nextCorridor.dispose(); game.nextCorridor = null; }
      game.buildSchedule(); crew.reset(seed);
      const pool = kind === 'monster' ? MONSTERS : HUMANS;
      const def = id ? [...MONSTERS, ...HUMANS].find((d) => d.id === id) : pool[0];
      game.schedule = [{ floor, kind: def ? def.kind : 'empty', def, theme, seed, dark, impostor }];
      game.floor = floor + 1; game.toFloor = 0; game.dropShaft(); game.dropRiding(); game.passengers = []; game.autoCloseAt = null;
      for (const b of game.bodies) b.inst.object.removeFromParent(); game.bodies = []; game.grabs.clear();
      gear.reset(game.features, 3); gear.ready(); // everything in hand and loaded
      if (torch != null) flash.set(torch, true);
      game.farStart = !near; game.arrive(); game.farStart = false; // (from the far end, as the tests expect)
      yaw = y; pitch = p;
      const step = 1 / 60;
      for (let i = 0; i < t / step; i++) { camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); if (flash.enabled) updateInput(step); game.update(step); }
      camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld();
      renderer.render(scene, camera);
      return { state: game.state, phase: game.visitor && game.visitor.phase, z: game.visitor && game.visitor.z };
    },
    step(t) { const s = 1 / 60; for (let i = 0; i < t / s; i++) { camera.updateMatrixWorld(); if (flash.enabled) updateInput(s); game.update(s); } renderer.render(scene, camera); return game.state; },
    look(y, p) { yaw = y; pitch = p; camera.rotation.set(pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld(); renderer.render(scene, camera); },
    travel(t, y = 0, p = 0) { yaw = y; pitch = p; camera.rotation.set(pitch, yaw, 0, 'YXZ'); game.doorT = 0; game.descend(); return this.step(t); },
    ids() { return { monsters: MONSTERS.map((m) => [m.id, m.difficulty]), humans: HUMANS.map((h) => h.id) }; },
    lookNow: () => [yaw, pitch],
    arrival, game, scene, camera, renderer, THREE, MONSTERS, HUMANS, nightCard,
    gun, gear, hands, makeRagdoll, buildPistol, elev, haptics, controllers, menu, updateInput, flash, hemi, corridorLights, touch, steal, events, crew, dud, shift, disguise, stance, contact, gore, darkness, mobile, hints, story, say: (n) => nightCard.hide && nightCard.hide(),
  };
}
