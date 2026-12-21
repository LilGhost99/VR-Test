# Character style contract (PS2 / "Bully" look)

Target look: early-2000s PS2 characters (reference: Bully / GTA SA townsfolk). Smooth-ish low poly
(6–10 sided limbs, shaped torso, rounded head), painted 64–128 px textures with baked shading, folds,
seams and prints. Layered clothing (tee over long sleeve, open jackets, baggy jeans with flared hems,
chunky shoes). Still crunchy: NearestFilter textures + the PS1 vertex snap from psx.js `mat()`.

Three modules, three owners. Nobody edits another owner's file.

## 1. `src/humanoid.js`  (BODY agent)
`makeHumanoid(opts) -> h` and `walkCycle`, `idlePose` (signatures unchanged). Builds body meshes and
assembles everything. Calls `makeClothing(opts)` and `buildHead(head, M, opts)`.

The returned object MUST keep this API and these joint positions (monster packs depend on them):
```
h.root (Group, on floor y=0, front = +Z)
  h.body (Group, scale = (opts.width, opts.height, opts.width))
    h.hips (Group, y = 0.95)
      h.torso (Group at hips origin). Torso volume ~ y 0.04..0.60, width ~0.38, depth ~0.22
        h.neck (Group, y = 0.60)          neck mesh y 0..0.09
          h.head (Group, y = 0.09)        skull centred at (0, 0.12, 0), ~0.20w x 0.25h x 0.22d
        h.armL/armR.shoulder (Group, x = ∓/±0.235, y = 0.56)
          .upper (Mesh, extends down to y=-0.30), .elbow (Group, y=-0.30)
            .fore (Mesh, down to -0.28), .hand (Mesh, centred y=-0.32, ~0.08 tall)
      h.legL/legR.hip (Group, x = ∓/±0.095, y = -0.02)
        .thigh (Mesh, down to -0.45), .knee (Group, y=-0.45)
          .shin (Mesh, down to -0.44), .foot (Mesh, sole at y≈-0.49, toe forward +Z)
h.skull, h.face (see below), h.mats {skin, shirt, pants, shoes, hair, jacket}, h.height,
h.holdInHand(side 'L'|'R', obj)  -> attaches obj to that elbow at y -0.38
```
armL is on -X, armR on +X. Monsters rotate/scale these groups and add their own meshes to them.

## 2. `src/style/face.js`  (FACE agent)
- `buildHead(head, M, opts) -> { skull, face }` — adds skull mesh, face, ears/nose, hair to `head` group.
- `face` object API (MUST keep): `{ mesh, canvas, ctx, tex, draw(fn), human(extra) }`
  - canvas is 32x40 real pixels; `draw(fn)` calls `fn(g, 32, 40)`.
  - `human(extra)` repaints the default human face (opts.faceOpts + extra).
- `drawHumanFace(g, w, h, o)` — paints a detailed human face covering (0,0,w,h) of `g`. Paint the detail on
  a 64x80 offscreen canvas and `g.drawImage(off, 0, 0, w, h)` so it stays hi-res under the x2 scale.
  `o`: skinCss, browCss, irisCss, mouthCss, eyeY (logical, default 17), eyeSpread (default 6), beard, age (0..1), female.
  Monsters draw ON TOP of this in logical coords: eyes around y≈16–19, x = 16±6; mouth around y≈28–30.
- Hair (hair.js, opts.hairStyle): crop, buzz, side, slick, messy, curly, afro, balding, receding, bob, long, wavy, ponytail, bun,
  braids, helmet (opts.helmetColor), cap / beanie / hood (opts.capColor), bald (coarse head for masks). Old names 'short' and
  'swoop' pick a fitting cut from the seed. Colour opts.hair; opts.hairLen, hairBand, beard3d ('moustache' | 'full' | 'long'),
  beardColor, glasses (colour | true), glassesShape ('square' | 'round').
- Face traits (opts.faceOpts, otherwise from opts.seed): brow, lid, lips, mouthW, curl, cheek, freckles, mole, age, beard, jaw, nose,
  ears, tired. Expressions: `face.human({ blink, look, mood })`; `face.overlay` is painted over every expression.
- Face texture must look right on whatever front surface the skull has (a slightly curved patch is fine).

## 3. `src/style/clothes.js` + `outfit()` in `src/visitors/kit.js`  (CLOTHES agent)
`makeClothing(opts) -> M` with psx `mat()` materials:
```
M.skin       skin (hands, neck, bare forearms/shins)
M.shirt      torso top (the outermost torso layer: tee / hoodie / shirt / scrubs)
M.upperArm   upper arm (tee sleeve; may paint the undershirt band near the elbow)
M.foreArm    forearm (long undersleeve, jacket sleeve, or = M.skin when bare)
M.pants      legs (jeans/slacks/scrubs), M.hipsPants  pelvis/waist area (belt, pockets)
M.shoes      shoes, M.hair hair, M.jacket (or null) open-jacket shell, M.skirt (or null)
```
Texture UV convention (BODY agent maps UVs to match):
- Torso / jacket / limb textures are WRAP textures: u goes around the part (u=0.5 is the FRONT, +Z;
  u=0 and 1 the back centre, u=0.25 the part's +X side), v=0 at the bottom, v=1 at the top.
- Pants texture: one leg; v=0 hem, v=1 waist. Torso texture: v=0 waist, v=1 collar.
- 64x32 torso, 32x64 legs, 16x16 arms, 32x24 shoes (side view, sole strip, top view), NearestFilter (use `canvasTex` from psx.js).
Opts accepted (old ones must keep working): skin, hair, shirt, pants, shoes, jacket (color|false),
skirt (color|false), seed, plus new: top ('tee'|'tee-long'|'hoodie'|'dress-shirt'|'scrubs'|'sweater'),
undershirt (color), print ('none'|'logo'|'skull'|'stripe'|'text'), printColor, pantsStyle
('jeans'|'baggy'|'slacks'|'scrubs'), denim (true for blue jeans look). Invent prints — no real brands.
`outfit(rng, extra)` returns random believable opts using these.

Also accepted: female, wear ([...] see wear.js), vest (jacket without sleeves), gloves (colour), socks (colour), sockHigh, watch,
jacketStyle 'plain' | 'blazer' | 'leather' | 'denim' | 'work' | 'hivis' | 'knit'.
Head-worn things = one mesh, torso-worn things = one mesh. `M.skinV` has baked vertex shading: only use it on geometry with colours.
