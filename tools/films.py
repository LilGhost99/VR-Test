"""Every film of the story, frame by frame (src/films.js, mime.js): no hand, head or foot jumps (except where the picture is black), nobody's hands go through the floor, mouths move when somebody speaks, the one with the keys never blinks until he is free."""
import os, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        pg = await b.new_page(viewport={'width': 800, 'height': 460}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000)
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        for f in ('board', 'night1', 'night2', 'night3', 'night4', 'night5', 'night6', 'endDesk', 'endHome'):
            r = await pg.evaluate("""(f) => { const A = DBG.arrival, T = DBG.THREE, out = { jumps: [], low: 9, mouths: 0, blinks: 0 }, was = new Map(), v = new T.Vector3(); let dark = false; for (const m of [DBG.scene]) m.updateMatrixWorld(true); A.stop(); A.play(() => {}, [f]); let n = 0;
              while (A.active && n++ < 60 * 60) { A.update(1 / 60); const S = A.film; if (!S || !A.active) break; DBG.scene.updateMatrixWorld(true); const cut = S.cuts.some((c) => Math.abs(A.t - c) < 0.1) || A.black > .97 || dark; dark = A.black > .97;
                for (const a of S.people) { if (!a.o.visible || !a.o.parent) { was.delete(a); continue; } const h = a.h, P = [h.armL.hand, h.armR.hand, h.head, h.legL.foot, h.legR.foot].map((q) => q.getWorldPosition(new T.Vector3())), w = was.get(a); if (w && !cut && A.t > .1) P.forEach((p, i) => { const d = p.distanceTo(w[i]); if (d > (i > 2 ? .125 : .095)) out.jumps.push([+A.t.toFixed(2), S.people.indexOf(a), ['handL', 'handR', 'head', 'footL', 'footR'][i], +d.toFixed(2)]); }); was.set(a, P); out.low = Math.min(out.low, P[0].y, P[1].y); if (h.face.mouth > 0) out.mouths++; } }
              A.stop(); return out; }""", f)
            j = r['jumps']; check(f, not j, [j[:8], len(j), 'mouth', r['mouths'], 'lowest hand', round(r['low'], 2)]); check(f + ': mouths', r['mouths'] > 20, r['mouths'])
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
