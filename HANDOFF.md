# HANDOFF — read this first

Notes for whoever (human or AI) continues this project. Owner: Josh (LilGhost99). He plays on a **Meta Quest** and has **no computer** (phone + Quest only), so you commit and push straight to `main`; he tests on the live site. Talk to him in Spanish.

Live site: https://lilghost99.github.io/VR-Test/ (GitHub Pages from `main` / root; if it's not enabled, he enables it in Settings → Pages).

## The game: "DON'T LET IT IN"
WebXR horror game. You ride an elevator from floor 20 down to 1. On each floor the doors open and someone walks toward you. **Let humans in; if it's not human, press CLOSE.** Let a monster in → jumpscare → game over. Floor 1 is a night courtyard = win.

- **Impostors** (newest): 1–2 "humans" per run are monsters. Their tells grow with every floor they ride with you: no blinking and no fear (1), stares at you and its head turns past ~60° with a bone crack, twitches, whispers (2), a wrong face flashes, others edge away, it creeps toward you only while you're not looking (3+). After 5 floors, or on reaching the courtyard, it attacks. You carry a **pistol** (right VR hand; PC: click) with one bullet per impostor + 1 (counter on the back of the slide). Shoot a passenger → impostors unmask, shriek and drop; humans just drop (the others cower and glare; stats.kicked). Bodies are verlet ragdolls (`src/ragdoll.js`). Drag them out: VR squeeze near a body, PC hold right mouse / E; push the held part past the open doors and let go and it slides out. An impostor body still inside 2 floors later (or at the courtyard) gets back up and attacks. `game.features.gun === false` disables the gun.
- Walk inside the cabin (left stick / WASD), snap or smooth turn, menu (B/Y or Esc pauses; settings; how to play; "walk outside" at the end).
- Passengers react with fear **only after the door has closed** (so they don't give the answer away). They leave forward through the door.
- Monsters attack the door by type: bleeding ones leave dripping blood, others scratch or press. The door is solid (collision at z = -1.105).
- VR hands (attached to the controller target-ray space).

## Code map
- `src/main.js` — game state machine (intro/opening/open/closing/descending/jumpscare/win/gameover), descent animation, door collision + attack styles, passengers (`updatePassengers`, `passengerLife`), impostors (`impostorTick`, `passengerAttack`, `wrongFace`), gun + bodies (`shoot`, `tryKick` = hit test, `shotPassenger`, `dropBody`, `updateBodies`, `grabStart/grabRay/grabMove/grabEnd`, `riseBody`, `dragOut` test helper), schedule (`buildSchedule`), input, locomotion, `disposeObject`, `window.DBG` (debug).
- `src/elevator.js` cabin + doors + blood/scratch decals · `src/corridor.js` floor corridors (THEMES) · `src/patio.js` courtyard.
- `src/humanoid.js` the body rig (joints/pivots; `holdInHand(side, obj, {grip:'palm'|align})`).
- `src/style/` look: `psx.js` (palette `PAL`, `mat()`, `canvasTex()`), `face.js` (32×40 pixel faces, `face.draw(fn)`, `face.human()`, `locked`/`frozen` flags), `clothes.js`. Rules in `src/style/CONTRACT.md`.
- `src/visitors/` — `registry.js` (`monster()/human()` defs → `build(ctx)` returns `{object, h, speed, update, onPhase…}`), `kit.js`, `humans_*.js`, `monsters_*.js`.
- `src/progress.js` nights (FNAF style): `NIGHTS` table, `featuresForNight(n)` → `game.features` ({impostors, gun, monsterBias, …}), saved in localStorage `dlii-progress` = {night, unlocked}. Winning night N unlocks N+1; game over keeps the night. `game.start({night})`. `src/nightcard.js` the "NIGHT N" title card shown in the cabin.
- `src/gun.js` pistol model (merged mesh, ammo counter, muzzle flash, recoil) · `src/ragdoll.js` verlet ragdoll on the humanoid rig (collision with cabin/doors/corridor, sleep, rise animation).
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
1. Tune impostor tells after Josh tests on the Quest (too obvious / too subtle?).
2. Intercom ("what's your name?" — monsters answer wrong) and a flashlight (dark floors, light-hating monsters).
3. Events between floors: elevator stalls, footsteps on the roof, display shows "-6".
4. Meta Store prep: PWA manifest + service worker, package with Bubblewrap, sideload to the Quest; Josh creates the Meta developer account himself.
