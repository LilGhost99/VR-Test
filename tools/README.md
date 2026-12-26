# Test tools

Headless checks for the game, run with Playwright + Chrome (software GL, no GPU needed).
Screenshots go to `tools/out/` (git-ignored).

## Setup

```bash
pip install playwright --break-system-packages   # if missing
cd <repo root> && python3 -m http.server 8123    # keep this running (background); other port: PORT=8131 python3 tools/x.py
cd tools
```

Most scripts read the port from the `PORT` env var (default 8123): `PORT=8132 python3 slam.py`.

Scripts launch Chrome at `/usr/bin/google-chrome` with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
If that path doesn't exist, change `executable_path` (or remove it to use Playwright's bundled Chromium).

All of them load `index.html?debug&still`, which exposes `window.DBG`
(`setup, step, look, travel, ids, game, scene, camera, renderer, THREE, MONSTERS, HUMANS`)
(`DBG.gear.ready()` takes everything out of the supply box and loads the revolver; `DBG.setup` does it by itself on nights with a gun)
and stops the render loop so the game is stepped by hand (`DBG.game.update(1/60)`).

## Scripts

| Script | What it checks | Good result |
|---|---|---|
| `full.py` | Simulates a whole run: lets humans in, closes on monsters, shoots impostors and drags their bodies out | `state: 'win'`, `errors: []` |
| `imp.py` | Three runs: never shooting the impostor, shooting + dragging it out, shooting but leaving the body inside | `nokick → gameover`, `shoot+drag → win`, `shoot-only → gameover` (it rises) |
| `ragdoll.py` | Renders the pistol in the VR hand, a shot body falling / at rest / dragged out, and an impostor getting back up; prints floor/stretch checks | images `out/rd_*.png`, `errors: []` |
| `impshot.py` | Renders an impostor's tells (stare, wrong face, unmask) | images in `out/` |
| `slam.py` | Monsters throwing themselves at the door never pass it | every `maxz` about `-1.01` to `-1.07` (loose boxes; the exact check is `glass.py`) |
| `leak.py` | Geometry/texture counts stay flat floor after floor, and after shoot → drag out → doors close | same numbers every line (after the first warm-up pair) |
| `perf.py` | Draw calls (cabin+corridor ≈ 65, courtyard ≈ 94) | no big jump |
| `gallery.py` | Renders every visitor at the door / in the jumpscare | images in `out/` |
| `leave2.py` | Passengers getting off walk forward (not backwards/merged) | forward-facing |
| `nights.py` | Nights: night 1 has no impostors/gun, a win unlocks + saves night 2, night 2 has 1 impostor + gun; card/win/menu screenshots | `ALL PASS` |
| `light.py` | Night 4: no flashlight on nights 1-3, outages scheduled / start / end, light restored on game over, restart and menu, light-haters, reflexes, fake VR controllers, a whole night 4 run, draw calls. `light.py shots` renders `out/light_sheet.png` | `ALL PASS` |
| `gear.py` | Supply box and revolver: contents per night, PC clicks, fake VR controllers (lid, grip, point, A, flick, loading, one-handed, bare hands), firing order, spent cases, stow, restart, no round lost, time before an impostor attacks, leaks, draw calls. `gear.py shots` renders `out/gear_sheet.png` | `ALL PASS` |
| `haptics.py` | Controller vibration with fake motors: every event on the right hand, silent when off / paused / in menus, no visitor feels different before CLOSE; settings screenshots | `ALL PASS` |
| `touch.py` | Hands (proportions, grips do not go through the handle, smooth fingers, tracked hands) and pushing / hitting people with fake controllers: smooth, back to their spot, never through walls / door / each other, impostor difference, visitors at the door, CLOSE and bodies unaffected, PC shove / punch. `touch.py shots` renders `out/hands_sheet.png` | `ALL PASS` |
| `continuity.py` | Every monster + 3 humans, CLOSE pressed far away (z -15), mid-approach (z -8) and while waiting: max frame-to-frame jump of the root. `NOGUARD=1` turns off the engine's anti-teleport guard to show jumps a visitor's own code makes | `ALL PASS` (no jump > 0.15 m / 0.5 rad) |
| `doorshots.py` | `python3 doorshots.py PREFIX id...`: door attack, a far rejection coming at the door, and the jumpscare strip (`out/PREFIX_js_strip_<id>.png`) | images in `out/` |
| `winshots.py` | `python3 winshots.py PREFIX [ids...]`: what the player sees through the door windows while each monster attacks (seeded; env `T` = seconds after CLOSE, `SZ` = frame size) | faces centred in a window, strips `out/PREFIX_<id>.png` |
| `people.py` | `python3 people.py out/x.png 'views=face,faceq,q,back,hand,shoe&cell=200'`: contact sheet of every human (or `ids=`, or `n=12&seed=3` random outfits, `opts={json}`); prints draw calls and triangles per person | 18-22 draw calls each |
| `monstershots.py` | `python3 monstershots.py out/x.png [ids...]`: every monster waiting, attacking the door and in the jumpscare, one sheet | `errors: []`, masks and maws fit the heads |
| `err.py` | Loads the page and reports console errors | `[]` |
| `shot.py` | Generic screenshots: `python3 shot.py PREFIX '[{"id":"salaryman","t":2}]'` | |
| `preview.py` | Character preview page: `python3 preview.py out/a.png 'n=5&seed=3&view=front'` (views: front/back/side/face/backface/hands/grip) | |

Run `full.py`, `slam.py`, `continuity.py` and `leak.py` after any change to `src/main.js`, the door, or visitors.
- `pace.py` — stops per night, skipped storeys, impostor placement, ride continuity, minutes per night.
- `events.py` — jammed door and the other cabin events: planning per night, solving them on PC / with VR hands, failing, whole nights with a robot.

`crew.py` (passengers, `src/crew.js`): stages every scene, then plays whole random runs checking each frame that nobody is in moving doors, walls or stuck. `RUNS=12` for more runs, `RUNS=0` for the scenes only, `python3 crew.py runs` for the runs only. Run it after touching passengers, doors or the schedule.

`glass.py` (marks on the windows, `src/glass.js` + `src/contact.js`): rejects every monster at the door at real speed and checks, vertex by vertex, that no part of it comes through the shut doors, that it leaves its own kind of mark before the cabin goes, and the cost per frame. `python3 glass.py shots` also saves the windows. Run it after touching a monster's door attack.

`feel.py` (hands against walls vertex by vertex, hanging chain, battery, dragging bodies out with a VR hand, blood): `ALL PASS`. `python3 feel.py shots` renders `out/feel_*.png`.

`phone.py` (landscape phone with emulated fingers, `SIZE=667x331` for a small one): both thumbs, every button, supply box, jammed doors, dragging bodies, turning the phone: `ALL PASS`, pictures in `out/phone_*.png`.

`score.py` (points, streak, first-night lessons, challenge link on a second device, Spanish phone pages in `out/es_*.png`): `ALL PASS`.

`shoot.py` (shooting every monster far away, waiting and stepping in; closing and jammed doors, shut glass, people, impostors): `ALL PASS`. `FROM=13` for only the last monsters, `shots` for pictures.

One test per new event: `two.py`, `copy.py`, `behind.py`, `mirror.py`, `cable.py`; `steal.py` for taking things; `dark.py` for the noises in a power cut (and how loud they are). All end in `ALL PASS`.

`hall.py`: rooms, who comes out of them, the furniture and the small events of a floor.

`ghosts.py`: the main character (mirror, arms) and the apparitions.
`stance.py`: standing, seated, height and centre in a real WebXR session on an emulated Quest 3 (needs `npm i iwer`, path in IWER).
`quiet.py`: no orders on screen after night 3, voices stay.
`acts.py`: planted feet, gestures, nothing left behind, loose things of every floor, the rat.   `anim.py`: film strips of how anybody moves.

`disguise.py`: monsters dressed as people: who, the nine tells, always off in time, shot, let in, whole nights.
`dud.py`: CLOSE failing, monsters that turn, the hall that turns with them.
`cuatas.py`: the sisters and the flood of blood, start to end.

`patio.py`: the courtyard, the board of records, storage, the phone page.
- `arrival.py`: the arrival film, skipping, the changing room, starting night 1 from it, phone pages, memory.
- `button.py`: the CLOSE button dying in a power cut.
- `despair.py`: doors that come open again, panic, the thing that listens, the floor that repeats, the failing flashlight.
- `shop.py`: pay, the stall, trying on and buying clothes, storage, phone pages.

- `reset.py`: SETTINGS > START FROM ZERO (asks once, wipes the `dlii-` keys, reloads; PLAY shows the arrival again).
- `hub.py`: the courtyard as the first screen: clock, mirror, walking into the elevator, quick button, menu, hints, happenings, phones, and the page as a player opens it.
- `films.py`: every film frame by frame: nothing jumps, mouths move.
- `tear.py`: a disguise that comes off in the doorway, every monster; the hint on the death page.
- `story.py`: a film after each of the first six nights, the last door of night 7, both endings, DEV > ENDINGS, WATCH THE STORY, what is kept, memory, every line on phones. Pictures: `vrtour.py out.png story`.
- `talk.py`: conversations with the passengers (asking, answering on every device, silence, interruptions, consequences).
- `vrtour.py`: pictures and a seven-night soak inside an emulated headset session.
- `regulars.py`: people who come back from other nights, and that no page or sign is left in English on a Spanish PC / headset.
- `wires.py`: the wires under the buttons and the button that holds jammed doors, with touches, mouse and hands.
- `crank.py`: the crank in the back wall (night 6), and what each night plans.
- `help.py`: somebody down the hall who cannot walk (night 5): every way it can end.
- `walk.py`: how people walk. `fright.py`: what they do and say when you shoot or aim.
- `basement.py`: the end of night 7: a walker goes to the motor and runs back; death, again, leaks.
