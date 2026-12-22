import os, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
# SETTINGS > START FROM ZERO: asks once, wipes only this game's keys, reloads, and PLAY shows the arrival again.
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); bad = []; errs = []
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i)
            if not c: bad.append(n)
        for w, h in ((844, 390), (667, 331), (568, 320)):
            cx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='es-MX'); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still&arrival'); await pg.wait_for_function('window.DBG')
            await pg.evaluate("localStorage.setItem('other-page', '1'); for (const [k, v] of [['arrived', '1'], ['progress', '{\"night\":5,\"unlocked\":5}'], ['wallet', '{\"cash\":300,\"own\":[]}'], ['best', '{\"1\":900}'], ['name', 'CAM']]) localStorage.setItem('dlii-' + k, v)")
            await pg.reload(); await pg.wait_for_function('window.DBG'); await pg.evaluate("document.getElementById('menu').style.display = 'none'; DBG.game.toTitle()")
            before = await pg.inner_text('#pm'); await pg.evaluate("DBG.menu.show('settings')")
            z = pg.get_by_text('EMPEZAR DE CERO').first; await z.scroll_into_view_if_needed(); await pg.screenshot(path=os.path.join(OUT, f'reset_a_{w}.png')); await z.tap(); keep = await pg.evaluate("localStorage.getItem('dlii-name')")
            y = pg.get_by_text('SÍ, BORRAR TODO').first; await y.scroll_into_view_if_needed(); await pg.screenshot(path=os.path.join(OUT, f'reset_b_{w}.png')); await pg.evaluate('window.old = 1'); await y.tap(); await pg.wait_for_function('window.DBG && !window.old')
            left = await pg.evaluate("Object.keys(localStorage)"); await pg.evaluate("document.getElementById('menu').style.display = 'none'; DBG.game.toTitle()")
            r = await pg.evaluate("({ cash: DBG.wallet ? DBG.wallet.cash : 0, open: document.querySelectorAll('#pm .nights button:not(.no)').length, due: DBG.arrival.due })"); await pg.locator('#pm .go').tap(); r['film'] = await pg.evaluate('DBG.arrival.active && DBG.arrival.shot')
            check(f'{w}x{h}: asks, wipes, and PLAY is the arrival', '$300' in before and keep == 'CAM' and 'other-page' in left and not [k for k in left if k.startswith('dlii-') and k not in ('dlii-settings',)] and r['open'] == 1 and r['due'] and r['film'] == 'taxi', [keep, left, r])
        pg = await b.new_page(viewport={'width': 800, 'height': 600}); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        await pg.evaluate("document.getElementById('menu').style.display = 'none'; DBG.game.toTitle(); DBG.menu.show('settings'); DBG.renderer.render(DBG.scene, DBG.camera)"); await pg.screenshot(path=os.path.join(OUT, 'reset_vr.png'))
        check('no errors', not errs, errs[:3]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
