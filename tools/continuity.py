"""Movement continuity: no visitor may teleport.

For every monster (and a few humans) it spawns the visitor, presses CLOSE at several moments
(far away early in the approach, mid-approach, while waiting at the door), steps the game at 1/60
and records the root's world position and rotation.y every frame, from the spawn until the cabin
has left. Reports the biggest frame-to-frame jump before and after the close.
FAIL if any jump > 0.15 m or > 0.5 rad.

  PORT=8144 python3 continuity.py            # all monsters + 3 humans
  PORT=8144 python3 continuity.py crawler    # only these ids
  NOGUARD=1 PORT=8144 python3 continuity.py  # without the engine's guard: jumps the monster's own code makes
"""
import os, sys, json, asyncio
from playwright.async_api import async_playwright

PORT = os.environ.get('PORT', '8123')
NOGUARD = os.environ.get('NOGUARD') == '1'  # turn off the engine's anti-teleport guard: shows jumps a visitor's own code makes
MAX_POS, MAX_ROT = 0.15, 0.5
HUMANS = ['salaryman', 'schoolgirl', 'night-dog']
MOMENTS = [('far', -15), ('mid', -8), ('wait', None)]

JS = r'''(([id, kind, at, NOGUARD]) => {
  const g = DBG.game, T = DBG.THREE;
  DBG.setup({ id, kind, t: 0 }); g.noGuard = NOGUARD;
  const v0 = g.visitor; if (!v0) return { err: 'no visitor' };
  const o = v0.inst.object, P = new T.Vector3(), H = new T.Vector3();
  let last = null, lastH = null, closed = false, n = 0;
  const r = { pre: { p: 0, r: 0, h: 0 }, post: { p: 0, r: 0, h: 0 }, worst: null, closeZ: null, endZ: null, frames: 0 };
  // measured in the storey's own frame (the visitor's parent): descent moves the whole storey smoothly,
  // only the visitor's own motion counts
  const sample = () => {
    const par = o.parent; o.updateMatrixWorld(true);
    P.copy(o.position); const ry = o.rotation.y;
    if (v0.inst.h && v0.inst.h.head) { v0.inst.h.head.getWorldPosition(H); if (par) par.worldToLocal(H); } else H.copy(P);
    if (last) {
      const dp = P.distanceTo(last.p);
      let dr = Math.abs(ry - last.r) % (Math.PI * 2); if (dr > Math.PI) dr = Math.PI * 2 - dr;
      const dh = H.distanceTo(last.h);
      const b = closed ? r.post : r.pre;
      if (dp > b.p) { b.p = dp; if (!r.worst || dp > r.worst.dp) r.worst = { dp: +dp.toFixed(3), f: n, phase: v0.phase, z: +P.z.toFixed(3), state: g.state, doorT: +g.doorT.toFixed(2) }; }
      if (dr > b.r) b.r = dr;
      if (dh > b.h) b.h = dh;
    }
    last = { p: P.clone(), r: ry, h: H.clone() };
  };
  const step = () => { DBG.camera.updateMatrixWorld(); g.update(1 / 60); n++; };
  sample();
  // until the close moment
  for (let i = 0; i < 60 * 40; i++) {
    if (g.visitor !== v0) return { err: 'visitor gone before close' };
    const ok = at === null ? (v0.phase === 'wait' && v0.phaseT > 0.6) : v0.z >= at;
    if (ok) break;
    if (v0.phase === 'enter') return { err: 'entered before close' };
    step(); sample();
  }
  r.closeZ = +v0.z.toFixed(2); r.closePhase = v0.phase;
  g.pressClose(); closed = true;
  for (let i = 0; i < 60 * 14 && g.visitor === v0 && g.state !== 'opening'; i++) { step(); if (g.visitor === v0) sample(); }
  o.getWorldPosition(P);
  r.endZ = +o.position.z.toFixed(3); r.frames = n; r.state = g.state;
  for (const k of ['pre', 'post']) for (const q of ['p', 'r', 'h']) r[k][q] = +r[k][q].toFixed(3);
  return r;
})'''

async def main():
    only = sys.argv[1:]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 320, 'height': 240})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        ids = await pg.evaluate('DBG.ids()')
        todo = [(m[0], 'monster') for m in ids['monsters']] + [(h, 'human') for h in HUMANS if h in ids['humans']]
        if only: todo = [t for t in todo if t[0] in only] or [(i, 'monster') for i in only]
        fails = []
        summary = {}
        for vid, kind in todo:
            worst = {'pre': 0, 'post': 0, 'rot': 0}
            for name, at in MOMENTS:
                r = await pg.evaluate(JS, [vid, kind, at, NOGUARD])
                if 'err' in r:
                    print(f'{vid:12s} {name:4s} ERR {r["err"]}'); fails.append(f'{vid}/{name}: {r["err"]}'); continue
                bad = r['post']['p'] > MAX_POS or r['pre']['p'] > MAX_POS or max(r['pre']['r'], r['post']['r']) > MAX_ROT
                print(f'{vid:12s} {name:4s} close@z={r["closeZ"]:6.2f} pre: pos {r["pre"]["p"]:.3f} rot {r["pre"]["r"]:.3f} head {r["pre"]["h"]:.3f} | '
                      f'post: pos {r["post"]["p"]:.3f} rot {r["post"]["r"]:.3f} head {r["post"]["h"]:.3f} | end z {r["endZ"]} {"FAIL" if bad else "ok"}'
                      + (f'  worst {json.dumps(r["worst"])}' if bad and r['worst'] else ''))
                if bad: fails.append(f'{vid}/{name}')
                worst['pre'] = max(worst['pre'], r['pre']['p']); worst['post'] = max(worst['post'], r['post']['p'])
                worst['rot'] = max(worst['rot'], r['pre']['r'], r['post']['r'])
            summary[vid] = worst
        print('\nper id max jump (m pre-close / m post-close / rad):')
        for k, w in summary.items(): print(f'  {k:12s} {w["pre"]:.3f} / {w["post"]:.3f} / {w["rot"]:.3f}')
        print('errors:', errs[:5])
        print('ALL PASS' if not fails and not errs else 'FAIL: ' + ', '.join(fails))
        await b.close()
asyncio.run(main())
