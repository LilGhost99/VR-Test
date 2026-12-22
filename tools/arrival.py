"""The arrival film and the changing room: starting night 1, skipping, choosing a look, starting the game, seeing it again; phone pages; memory."""
import os, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True); PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        async def page(path='', **k):
            cx = await b.new_context(**({'viewport': {'width': 800, 'height': 500}} | k)); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{path}'); await pg.wait_for_function('window.DBG', timeout=60000)
            await pg.evaluate("document.getElementById('menu').style.display = 'none'; window.RUN = (s, stop) => { const A = DBG.arrival; for (let i = 0; i < s * 60 && A.active && A.shot !== stop; i++) { A.update(1 / 60); DBG.camera.updateMatrixWorld(); } return A.shot; }"); return pg
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        pg = await page('&arrival'); ev = lambda js: pg.evaluate('(() => { const g = DBG.game, A = DBG.arrival; ' + js + ' })()')
        r = await ev("""DBG.menu.onAction('start', { night: 1 }); const o = { a: A.active, s0: A.shot, st: g.state, seen: [] }; for (let i = 0; i < 60 * 90 && A.shot !== 'mirror'; i++) { A.update(1 / 60); if (o.seen[o.seen.length - 1] !== A.shot) o.seen.push(A.shot); } o.t = document.getElementById('arrival-sub').style.display; return o;""")
        check('the first night starts with the taxi, the hotel, the desk, the mirror', r['a'] and r['st'] == 'intro' and r['seen'] == ['taxi', 'hotel', 'lobby', 'mirror'] and r['t'] == 'none', r)
        r = await ev("""RUN(1); const a = DBG.menu.visible, b = DBG.menu.screen; A.tap(); A.tap(); const s = A.shot; DBG.menu.onAction('ready'); RUN(5); const pl = DBG.camera.parent.position; return { a, b, s, act: A.active, st: g.state, night: g.night, pos: [pl.x, pl.y, +pl.z.toFixed(2)], due: A.due, kids: A.root.children.length };""")
        check('done in front of the mirror: night 1 begins, standing in the elevator', r['a'] and r['b'] == 'look' and r['s'] == 'mirror' and not r['act'] and r['st'] != 'intro' and r['pos'] == [0, 0, .3] and not r['due'] and r['kids'] == 0, r)
        r = await ev("""g.toTitle(); DBG.menu.onAction('start', { night: 1 }); const again = A.active; g.toTitle(); DBG.menu.onAction('arrival'); RUN(3); A.tap(); const one = A.shot; A.tap(); RUN(3); const two = A.shot; DBG.menu.onAction('ready'); RUN(3); const o = { again, one, two, st: g.state, m: DBG.menu.screen, v: DBG.menu.visible }; DBG.menu.onAction('arrival'); RUN(2); A.tap(); RUN(5); A.tap(); o.slow = A.shot; A.stop(); o.off = A.active; g.toTitle(); return o;""")
        check('only once by itself; again when asked; two quick presses skip it, two slow ones do not', not r['again'] and r['one'] == 'taxi' and r['two'] == 'mirror' and r['st'] == 'intro' and r['m'] == 'title' and r['v'] and r['slow'] == 'taxi' and not r['off'], r)
        r = await pg.evaluate("""async () => { const { look, ROWS, outfitOf } = await import('./src/look.js'), { makePlayer } = await import('./src/player.js'), o = { n: 0 }; for (let i = 0; i < 40; i++) { look.random(); const P = makePlayer(); if (!(P.EYE > 1.3 && P.EYE < 1.9)) o.bad = P.EYE; P.dispose(); o.n++; } for (const r of ROWS) { const a = look.now[r.k]; for (let i = 0; i < r.n(look.now); i++) look.step(r.k); if (look.now[r.k] !== a) (o.wrap = o.wrap || []).push(r.k); } o.saved = JSON.parse(localStorage.getItem('dlii-look')); return o; }""")
        check('forty looks at random; every choice comes round; it is kept', r['n'] == 40 and 'bad' not in r and 'wrap' not in r and r['saved'], r)
        r = await ev("""const m = DBG.renderer.info.memory, o = []; for (let i = 0; i < 4; i++) { A.play(() => {}); for (const s of ['taxi', 'hotel', 'lobby', 'mirror']) { RUN(60, s); A.update(1 / 60); DBG.renderer.render(DBG.scene, DBG.camera); } A.stop(); DBG.renderer.render(DBG.scene, DBG.camera); o.push([m.geometries, m.textures]); } return o;""")
        check('memory flat', r[-1][0] - r[1][0] <= 4 and r[-1][1] - r[1][1] <= 4, r)
        ph = dict(has_touch=True, is_mobile=True, device_scale_factor=2, locale='es-MX', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')
        for w, h in ((667, 331), (844, 390), (568, 320)):
            es = await page('&arrival', viewport={'width': w, 'height': h}, **ph); await es.evaluate("DBG.menu.show('title', { seen: true })"); await es.screenshot(path=os.path.join(OUT, f'arr_home_{w}.png'))
            over = await es.evaluate("[...document.querySelectorAll('#pm .dev')].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }).sort((a, b) => a[0] - b[0])")
            await es.locator('#pm .who').tap(); await es.evaluate("RUN(2); DBG.renderer.render(DBG.scene, DBG.camera)"); t = await es.inner_text('#pm'); await es.screenshot(path=os.path.join(OUT, f'arr_look_{w}.png'))
            fit = await es.evaluate("[...document.querySelectorAll('#pm button')].filter((e) => e.offsetWidth).every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })")
            v0 = await es.evaluate("localStorage.getItem('dlii-look')"); await es.get_by_text('UNIFORME').first.tap(); v1 = await es.evaluate("localStorage.getItem('dlii-look')"); await es.get_by_text('LISTO').first.tap(); st = await es.evaluate("(RUN(3), [DBG.arrival.active, DBG.menu.screen])")
            check(f'phone {w}x{h}: the character page', 'TU PERSONAJE' in t and 'PIEL' in t and v0 != v1 and st == [False, 'title'] and fit and all(a[1] <= c[0] + 1 for a, c in zip(over, over[1:])), [fit, st, over])
        await es.evaluate("DBG.menu.onAction('start', { night: 1 }); RUN(2); DBG.renderer.render(DBG.scene, DBG.camera)"); await es.screenshot(path=os.path.join(OUT, 'arr_taxi.png')); check('phone, Spanish words', 'CIUDAD DE MEXICO' in await es.inner_text('#arrival-sub'))
        await es.touchscreen.tap(300, 150); await es.wait_for_timeout(150); await es.touchscreen.tap(300, 150); await es.evaluate("RUN(3)"); check('two taps on the picture skip it', await es.evaluate("DBG.arrival.shot") == 'mirror')
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
