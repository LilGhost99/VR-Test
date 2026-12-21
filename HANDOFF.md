# HANDOFF — read this first

Notes for whoever (human or AI) continues this project. Owner: Josh (LilGhost99). He plays on a **Meta Quest** and has **no computer** (phone + Quest only), so you commit and push straight to `main`; he tests on the live site. Talk to him in Spanish.

Live site: https://lilghost99.github.io/VR-Test/ (GitHub Pages from `main` / root; if it's not enabled, he enables it in Settings → Pages).

## The game: "DON'T LET IT IN"
WebXR horror game. You ride an elevator from floor 20 down to 1. On each floor the doors open and someone walks toward you. **Let humans in; if it's not human, press CLOSE.** Let a monster in → jumpscare → game over. Floor 1 is a night courtyard = win.

- **Nights** (FNAF style, `src/progress.js`): night 1 = classic (no impostors, no gun); night 2 unlocks impostors (1) + the pistol; night 3 = 2 impostors; night 4+ adds the flashlight and power cuts. Winning unlocks the next night (saved in localStorage). New mechanics should unlock on later nights via the `NIGHTS` table flags.
- **Impostors**: 1–2 "humans" per run are monsters. Their tells grow with every floor they ride with you: no blinking and no fear (1), stares at you and its head turns past ~60° with a bone crack, twitches, whispers (2), a wrong face flashes, others edge away, it creeps toward you only while you're not looking (3+). After 5 floors, or on reaching the courtyard, it attacks. You carry a **pistol** (right VR hand; PC: click) with one bullet per impostor + 1 (counter on the back of the slide). Shoot a passenger → impostors unmask, shriek and drop; humans just drop (the others cower and glare; stats.kicked). Bodies are verlet ragdolls (`src/ragdoll.js`). Drag them out: VR squeeze near a body, PC hold right mouse / E; push the held part past the open doors and let go and it slides out. An impostor body still inside 2 floors later (or at the courtyard) gets back up and attacks. `game.features.gun === false` disables the gun.
- **Flashlight + power cuts** (night 4+, `features.flashlight`): torch in the left hand, X on the left controller (PC: F, or click the torch; bare tracked hand: pinch; no left controller: A) switches it. 3-5 floors per run (`entry.dark`, `scheduleOutages`) lose power about a second after the doors open and get it back when the cabin leaves. People squint, look away or shield their eyes when lit (some barely react); most monsters have no reflex, some have eye shine, `hollow` and `floater` freeze while lit on dark floors and hurry when the light leaves them. A visitor def can set `light: '...'` (see `src/flashlight.js`).
- Walk inside the cabin (left stick / WASD), snap or smooth turn, menu (B/Y or Esc pauses; settings; how to play; "walk outside" at the end).
- Passengers react with fear **only after the door has closed** (so they don't give the answer away). They leave forward through the door.
- Monsters attack the door by type: bleeding ones leave dripping blood, others scratch or press. The door is solid (collision at z = -1.105).
- VR hands (attached to the controller target-ray space).

## Code map
- `src/main.js` — game state machine (intro/opening/open/closing/descending/jumpscare/win/gameover), descent animation, door collision + attack styles, passengers (`updatePassengers`, `passengerLife`), impostors (`impostorTick`, `passengerAttack`, `wrongFace`), gun + bodies (`shoot`, `tryKick` = hit test, `shotPassenger`, `dropBody`, `updateBodies`, `grabStart/grabRay/grabMove/grabEnd`, `riseBody`, `dragOut` test helper), schedule (`buildSchedule`), input, locomotion, `disposeObject`, `window.DBG` (debug).
- `src/elevator.js` cabin + doors + blood/scratch decals · `src/corridor.js` floor corridors (THEMES) · `src/patio.js` courtyard.
- `src/humanoid.js` the body rig (joints/pivots; `holdInHand(side, obj, {grip:'palm'|align})`).
- `src/style/hair.js` everything on the head (hair styles, beards, glasses, hats) in ONE vertex-coloured mesh, plus a swinging one for loose hair · `src/style/wear.js` bags, scarf, lanyard, tool belt... (`opts.wear`) in one mesh, `propMesh()` for small props.
- `src/style/` look: `psx.js` (palette `PAL`, `mat()`, `canvasTex()`), `face.js` (32×40 pixel faces, `face.draw(fn)`, `face.human()`, `locked`/`frozen` flags), `clothes.js`. Rules in `src/style/CONTRACT.md`.
- `src/visitors/` — `registry.js` (`monster()/human()` defs → `build(ctx)` returns `{object, h, speed, update, onPhase…}`), `kit.js`, `humans_*.js`, `monsters_*.js`.
- `src/progress.js` nights (FNAF style): `NIGHTS` table, `featuresForNight(n)` → `game.features` ({impostors, gun, monsterBias, …}), saved in localStorage `dlii-progress` = {night, unlocked}. Winning night N unlocks N+1; game over keeps the night. `game.start({night})`. `src/nightcard.js` the "NIGHT N" title card shown in the cabin.
- `src/gun.js` pistol model (merged mesh, ammo counter, muzzle flash, recoil) · `src/ragdoll.js` verlet ragdoll on the humanoid rig (collision with cabin/doors/corridor, sleep, rise animation).
- `src/flashlight.js` torch model, beam, dust, `lit(point)`, reactions (`applyReact` / `undoReact` overlay a pose and take it off again next frame), outage schedule and curves. In `main.js`: `updateOutage`, `setPower`, `cabin(v)` (ALL cabin light changes go through it, except the jumpscare), `lightHold`, `darkWait`, `updateReactions`. The SpotLight stays in the scene all night with intensity 0 when off: never add, remove or hide it mid-run (shader recompiles).
- `src/haptics.js` controller vibration (patterns on game time, strongest voice wins, by `inputSource.handedness`); setting `menu.settings.vibration` off/low/full. Never hook it to a visitor before CLOSE: it would give the answer away (`tools/haptics.py` checks).
- `src/cabin/` button panel + signs · `src/menu.js` · `src/hands.js` · `src/audio.js` (procedural WebAudio).
- `vendor/` Three.js r170 + BufferGeometryUtils (no build step, importmap).

## Conventions (don't break these)
- Look: faceted low-poly + crisp hand-painted pixel textures, matte olive palette, `MeshLambertMaterial` flatShading, `FogExp2`. No vertex snapping.
- Randomness in visitors: `ctx.rng`, never `Math.random`. Timers: `audio.later(fn, ms)` (game time, pauses with the game), never `setTimeout`.
- Performance on Quest: static meshes are merged with `bakeStatic` (by material); keep draw calls ≈ 65 in the cabin. Mark cached/shared geometries `userData.shared = true`; `disposeObject` frees the rest — check with `tools/leak.py`.
- Avoid coplanar faces near the door frame (it caused flicker before).

## Testing
See `tools/README.md`. Minimum after changes: `full.py` (win, no errors), `slam.py`, `leak.py`. Send Josh a screenshot of anything visual.

## Ideas backlog (in priority order)
1. Impostor tells: Josh says they're fine (noticed ~floor 3). Next: tune the pistol/ragdoll/drag feel after he tests on the Quest (grip pose is crude; bodies slide out once pushed past the doors).
2. (Intercom: Josh said NO, don't build it.) Done: bigger door windows, controller haptics, flashlight + power cuts on night 4.
3. Events between floors: elevator stalls, footsteps on the roof, display shows "-6".
4. Meta Store prep: PWA manifest + service worker, package with Bubblewrap, sideload to the Quest; Josh creates the Meta developer account himself.

## Known nits (not fixed)
- **People**: every face has traits drawn from `opts.seed` + `opts.faceOpts` (`faceTraits` in face.js). `drawHumanFace()` called inside `face.draw()` uses that person's traits, so monsters that repaint a human face keep their host's brows, beard and lips: never pass traits by hand there. `faceLife()` in kit.js blinks / glances and stops when `face.frozen` or `face.locked`. `hairStyle: 'bald'` gives the old coarse head that the masks in monsters_nightmare.js are fitted to: don't use it for ordinary people (use 'balding' / 'buzz'). Check with `tools/people.py` and `tools/monstershots.py`.
- By contract `armR` is on +X = the character's anatomical LEFT, so `holdInHand('R')` puts objects in the left hand. Monster packs depend on it.
- Every gunshot makes humans flinch but not impostors (a warning shot reveals one, costing the spare bullet). Remove the `fearPulse 0.35` line in `shoot()` if unwanted.
- Monsters never teleport: when rejected they move to the glass (engine rush in `updateRejected`, or their own capped motion if `ownsTransform`). `tools/continuity.py` must stay ALL PASS. Packs with `ownsTransform` count as touching the door within 0.14 m.
- Per-pack monster sounds live in `src/visitors/sfx_*.js`.
- **Icon**: `tools/make_icon.py` draws `icons/*` and `favicon.ico` (linked from index.html + manifest.webmanifest).
- **Dev mode**: always on in the normal link (Josh wants it there); set `DEV = false` in `src/dev.js` before a public release. DEV button on the title and pause menus (`src/dev.js`, `buildDev` in menu.js): night, one visitor for every floor, length, power cuts, impostor on the first floor, can't die, endless ammo. Dev runs never touch the saved nights. When a new mechanic is added, add a switch for it there. Test: `tools/dev.py`.
