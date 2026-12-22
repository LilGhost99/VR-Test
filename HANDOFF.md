# HANDOFF — read this first

Notes for whoever (human or AI) continues this project. Owner: Josh (LilGhost99). He plays on a **Meta Quest** and has **no computer** (phone + Quest only), so you commit and push straight to `main`; he tests on the live site. Talk to him in Spanish.

Live site: https://lilghost99.github.io/VR-Test/ (GitHub Pages from `main` / root; if it's not enabled, he enables it in Settings → Pages).

## STATUS / where we are (update this with every push)
Josh's brother found a run too long and repetitive. Plan agreed with Josh (2026-12-21):
1. [DONE] Shorter nights: 9 / 11 / 13 / 15 stops (`stops` in progress.js), always from floor 20, skipping 0-2 storeys at random (`entry.to`, `game.shaft`). About 4-6.5 min per night. Test: `tools/pace.py`.
2. [DONE, untested on a headset] Events inside the cabin: `src/events.js` (+ `src/sfx_events.js`, `tools/events.py`). Per night: `features.events` (last one = the new one, always happens) and `eventCount`. Night 1 door, 2 +phone, 3 +roof, 4 +fuse.
   - door: the panels jam half shut on a rejected monster; push them together (PC: hold SPACE / mouse on the doors).
   - phone: rings on the ride, tells you about the next stop; "1408" tells the truth, "1480" lies (a third of the calls).
   - roof: the cabin stops, the hatch behind you opens; pull the chain (3 or so times) or shoot what looks in.
   - fuse: dark and stopped until you pull the burnt fuse and put a spare in (box on the back wall).
   Rides are held through `events.rate`. DEV page row EVENTS forces one kind everywhere. Tests run without events unless `game.eventsOn = true`; `events.robot()` solves the current one.
3. [IDEAS] Emergency brake, wiping the glass, passengers that fight or panic, odd floors (nobody, a crowd standing still, your own cabin across the hall), an ending for night 5.
   To tune after Josh tests: `JAM` in events.js (door force / time; Josh found it too easy, now ~5 s and 6-7 strokes, `max` caps the speed), roof 13 s, fuse 37 s, chain height 1.7 m.
4. [DONE, untested on a headset] Free hands: the revolver goes in a holster at the right hip and the torch clips to the chest (`gear.setWorn(id, on)`, `worn` / `inHand` in gearbox.js; `carryWear` places both under the head: tune `hip` / `chest` positions and the reach in `atWear`). Revolver in VR: it is in the right hand ONLY while the grip is squeezed (`gripped()`, `gear.letGo`), never by pointing or the trigger; let go and it swings into the holster (or back in the box at its place), a pause doesn't drop it; READY GEAR starts with it holstered. Torch: grip at the chest or click the left stick. PC: G / T. The worn torch stays lit and shines where you look. A squeeze near a body is always for the body.
5. [DONE, untested on a headset] Passenger stories: `src/crew.js` (+ `src/sfx_crew.js`, `tools/crew.py`). Josh wanted it ambitious, animated, random and never stuck on the doors.
   - Everybody has a floor (`p.crew.dest`). There they step up, look out, then get off / change their mind / let the visitor in first. CLOSE while they are still inside keeps them (`crew.keep`). The old "3 aboard, one leaves" rule is gone.
   - Getting off with a monster in the hall: `meets` / `updateKill` (hands up, the hall goes dark, scream, ragdoll; `b.far` bodies stay and ride away with the storey, `game.riding`).
   - Whoever got off may wait at a later stop (`comeBack`, once a run, `entry.back`): after a safe exit always themselves, after the hall always an impostor with the same face (only nights with impostors, at least 4 stops from the end, and one more round appears in the box).
   - Advice, chat, accusations, help on jammed doors: by temperament (`CREW`, `L` = all lines and odds). NEVER make any of it reliable: it must stay a hint.
   - The mix of humans / monsters / empty floors varies per run, and only night 1 starts human, monster.
   DEV row PASSENGERS: BUSY = everything happens all the time, QUIET = off.
Do them ONE AT A TIME: finish, run the tests, push, tick it here. Unfinished work goes on a branch named `wip-...`, with a note here, never on `main`.

## The game: "DON'T LET IT IN"
WebXR horror game. You ride an elevator from floor 20 down to 1, stopping at some of the floors. At each stop the doors open and someone walks toward you. **Let humans in; if it's not human, press CLOSE.** Let a monster in → jumpscare → game over. Floor 1 is a night courtyard = win.

- **Nights** (FNAF style, `src/progress.js`): night 1 = classic (no impostors, no gun); night 2 unlocks impostors (1) + the revolver; night 3 = 2 impostors; night 4+ adds the flashlight and power cuts. Winning unlocks the next night (saved in localStorage). New mechanics should unlock on later nights via the `NIGHTS` table flags.
- **Impostors**: 1–2 "humans" per run are monsters. Their tells grow with every floor they ride with you: no blinking and no fear (1), stares at you and its head turns past ~60° with a bone crack, twitches, whispers (2), a wrong face flashes, others edge away, it creeps toward you only while you're not looking (3+). After 5 floors, or on reaching the courtyard, it attacks. You get a **revolver** and one round per impostor + 1, loose, out of the supply box (see below). Shoot a passenger → impostors unmask, shriek and drop; humans just drop (the others cower and glare; stats.kicked). Bodies are verlet ragdolls (`src/ragdoll.js`). Drag them out: VR squeeze near a body, PC hold right mouse / E; push the held part past the open doors and let go and it slides out. An impostor body still inside 2 floors later (or at the courtyard) gets back up and attacks. `game.features.gun === false` disables the gun.
- **Supply box** (`src/gearbox.js`, red cabinet on the left wall by the doors): holds what the night needs, generated from `game.features` (the `ITEMS` table): night 1 a note, night 2+ the revolver (empty) and its rounds, night 4+ also the flashlight. Hands start empty; the first ride waits up to 14 s for you (`gearHold`). VR: grip (or point + trigger) lifts the lid / takes an item, which then stays in the hand (except the revolver: grip only, and only while squeezed); grip at its empty place puts it back; A swings the cylinder out / in; take a round with the left hand and bring it to the cylinder; a flick of the wrist or the trigger also shuts it. With a round in the left hand the torch hangs on the chest, still lit. With one controller, dip the open cylinder into the rounds. PC: click the lid / items / rounds (each click loads one), R = cylinder, click an empty place = put back. Items can't be lost. The impostor never attacks less than 25 s after its third floor, and gives one more floor if it catches you loading.
- **Flashlight + power cuts** (night 4+, `features.flashlight`): torch in the left hand once taken from the box, X on the left controller (PC: F, or click the torch; bare tracked hand: pinch; no left controller: A) switches it. 3-5 floors per run (`entry.dark`, `scheduleOutages`) lose power about a second after the doors open and get it back when the cabin leaves. People squint, look away or shield their eyes when lit (some barely react); most monsters have no reflex, some have eye shine, `hollow` and `floater` freeze while lit on dark floors and hurry when the light leaves them. A visitor def can set `light: '...'` (see `src/flashlight.js`).
- Walk inside the cabin (left stick / WASD), snap or smooth turn, menu (B/Y or Esc pauses; settings; how to play; "walk outside" at the end).
- Passengers react with fear **only after the door has closed** (so they don't give the answer away); what they SAY before that is unreliable on purpose. They leave forward through the door.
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
- `src/gun.js` revolver: model, cartridges, chamber logic (all moving parts in ONE mesh via `Posed` in `src/lowpoly.js`, a small kit for faceted props: `lathe`, `extrude`, `strap`, `block`); there is no ammo counter, you see the rounds · `src/ammo.js` loose rounds + spent cases · `src/gearbox.js` supply box, picking up / stowing / loading (`gear`), `gear.ready()` = everything in hand and loaded through the real steps (READY GEAR, tests) · `src/sfx_gear.js` its sounds · `src/ragdoll.js` verlet ragdoll on the humanoid rig (collision with cabin/doors/corridor, sleep, rise animation).
- `src/flashlight.js` torch model, beam, dust, `lit(point)`, reactions (`applyReact` / `undoReact` overlay a pose and take it off again next frame), outage schedule and curves. In `main.js`: `updateOutage`, `setPower`, `cabin(v)` (ALL cabin light changes go through it, except the jumpscare), `lightHold`, `darkWait`, `updateReactions`. The SpotLight stays in the scene all night with intensity 0 when off: never add, remove or hide it mid-run (shader recompiles).
- `src/hands.js` one skinned low-poly hand per controller (1 draw call; also driven by the joints with hand tracking). `POSE` table; holding poses are fitted to a handle 0.030 x 0.045 x 0.10 m raked 0.3 rad. `setHeld(side, obj, { pose: 'pistol'|'torch'|'bullet'|'open', pos })`, `palm(side)`, `knuckles(side)`.
- `src/touch.js` pushing / hitting people (`TOUCH` = tuning, sounds in `src/sfx_touch.js`). `before()` / `after()` overlay a pose like the flashlight reflexes do. Impostors and ~1 in 4 stoic humans barely react; hitting an impostor 3 times brings its next stage a floor sooner; a monster touched at the open door steps in 2.4 s later. PC: right click = shove, Q = hit.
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
3. (Events between floors: done, see STATUS.)
4. Meta Store prep: PWA manifest + service worker, package with Bubblewrap, sideload to the Quest; Josh creates the Meta developer account himself.

## Known nits (not fixed)
- **People**: every face has traits drawn from `opts.seed` + `opts.faceOpts` (`faceTraits` in face.js). `drawHumanFace()` called inside `face.draw()` uses that person's traits, so monsters that repaint a human face keep their host's brows, beard and lips: never pass traits by hand there. `faceLife()` in kit.js blinks / glances and stops when `face.frozen` or `face.locked`. `hairStyle: 'bald'` gives the old coarse head that the masks in monsters_nightmare.js are fitted to: don't use it for ordinary people (use 'balding' / 'buzz'). Check with `tools/people.py` and `tools/monstershots.py`.
- By contract `armR` is on +X = the character's anatomical LEFT, so `holdInHand('R')` puts objects in the left hand. Monster packs depend on it.
- Every gunshot makes humans flinch but not impostors (a warning shot reveals one, costing the spare bullet). Remove the `fearPulse 0.35` line in `shoot()` if unwanted.
- Monsters never teleport: when rejected they move to the glass (engine rush in `updateRejected`, or their own capped motion if `ownsTransform`). `tools/continuity.py` must stay ALL PASS. Packs with `ownsTransform` count as touching the door within 0.14 m.
- Per-pack monster sounds live in `src/visitors/sfx_*.js`.
- **Icon**: `tools/make_icon.py` draws `icons/*` and `favicon.ico` (linked from index.html + manifest.webmanifest).
- **Dev mode**: always on in the normal link (Josh wants it there); set `DEV = false` in `src/dev.js` before a public release. DEV button on the title and pause menus (`src/dev.js`, `buildDev` in menu.js): night, one visitor for every floor, length, power cuts, impostor on the first floor, can't die, endless ammo (the box refills), READY GEAR (start with everything in hand, loaded). Dev runs never touch the saved nights. When a new mechanic is added, add a switch for it there. Test: `tools/dev.py`.
