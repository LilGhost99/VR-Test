"""Standing or seated, height and front (src/stance.js), in a real WebXR session on an emulated Quest 3.
Needs the emulator once: npm i iwer in some folder, and IWER=<that folder>/node_modules/iwer/build/iwer.min.js"""
import os, asyncio, sys
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123'); IW = open(os.environ.get('IWER', '/tmp/w/iw/node_modules/iwer/build/iwer.min.js')).read(); OUT = sys.argv[1] if len(sys.argv) > 1 else None
INIT = IW + """;(() => { const d = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); d.installRuntime({ forceInstall: true }); window.XD = d; d.position.set(.4, 1.2, .5); })()"""
INFO = """(() => { const V = DBG.THREE.Vector3, e = DBG.camera.getWorldPosition(new V()), d = DBG.camera.getWorldDirection(new V()), c = DBG.controllers.map((q) => +q.getWorldPosition(new V()).y.toFixed(3)); return { vr: DBG.renderer.xr.isPresenting, screen: DBG.menu.visible && DBG.menu.screen, state: DBG.game.state, film: DBG.arrival.active, x: e.x, y: e.y, z: e.z, yaw: Math.atan2(-d.x, -d.z), c, saved: JSON.parse(localStorage.getItem('dlii-settings') || '{}').body, fwd: DBG.menu.group.position.clone().sub(e).normalize().dot(d) }; })()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        near = lambda a, q, t=.02: abs(a - q) < t
        pg = await b.new_page(viewport={'width': 640, 'height': 520})
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text else None)
        await pg.add_init_script(INIT); url = f'http://localhost:{PORT}/index.html?debug&hub'
        async def enter(): await pg.goto(url); await pg.wait_for_function('window.DBG', timeout=60000); await pg.click('#vr'); await pg.wait_for_function('DBG.menu.visible || DBG.game.state === "hub"', timeout=60000); await pg.wait_for_timeout(1500)
        info = lambda: pg.evaluate(INFO)
        async def press(label): # with the ray of a controller, as a player does
            ok = await pg.evaluate("""(l) => { const T = DBG.THREE; let hit = null; DBG.menu.group.updateMatrixWorld(true); DBG.menu.group.traverse((o) => { const q = o.userData.btn; if (q && q.label === l && q.face === o) hit = o; }); if (!hit) return false; const at = hit.getWorldPosition(new T.Vector3()), e = DBG.camera.getWorldPosition(new T.Vector3()); return DBG.menu.select(new T.Raycaster(e, at.sub(e).normalize())); }""", label); await pg.wait_for_timeout(700); return ok
        async def shot(n):
            if OUT: await pg.screenshot(path=f'{OUT}{n}.png')
        await enter(); a = await info(); await shot(1)
        check('the first time in VR it asks before anything else', a['vr'] and a['screen'] == 'body' and a['state'] == 'intro' and near(a['y'], 1.2), a)
        ok = await press('SEATED'); q = await info(); await shot(2)
        check('SEATED: eyes at standing height, the hands go up with the head, the panel follows', ok and near(q['y'], 1.64) and all(near(m - n, .44) for m, n in zip(q['c'], a['c'])) and q['saved']['sit'] and q['fwd'] > .95, q)
        await press('+'); await press('+'); u = await info(); await press('-'); w = await info()
        check('+ and - : three centimetres each', near(u['y'], 1.70) and near(w['y'], 1.67), [u['y'], w['y']])
        await pg.evaluate("XD.quaternion.set(0, Math.sin(.6), 0, Math.cos(.6))"); await pg.wait_for_timeout(300); await press('CENTER ME'); r = await info()
        check('CENTER ME: middle of the cabin, facing the doors', near(r['x'], 0) and near(r['z'], .3) and near(r['yaw'], 0) and near(r['y'], 1.67) and r['fwd'] > .95, r)
        await press('STANDING'); s = await info(); check('STANDING: your real height again', near(s['y'], 1.2) and not s['saved']['sit'], s['y'])
        await press('SEATED'); await press('DONE'); await pg.wait_for_timeout(1500); s = await info(); await shot(3)
        check('DONE: on with the game, still at the right height', s['screen'] != 'body' and s['saved']['done'] and near(s['y'], 1.64) and s['state'] == 'hub', s)
        was = await info(); await pg.evaluate("XD.quaternion.set(0, Math.sin(.2), 0, Math.cos(.2))"); await pg.wait_for_timeout(300); was = await info(); await pg.evaluate("DBG.menu.onAction('center')"); await pg.wait_for_timeout(500); r = await info()
        check('in the courtyard it does not move you', near(was['x'], r['x']) and near(was['z'], r['z']) and near(was['yaw'], r['yaw'], .03), [was, r])
        await pg.evaluate("XD.position.set(-.2, 1.05, 0)"); await enter(); await pg.wait_for_timeout(2500); s = await info(); check('next time: no question; a page opened from the start keeps the chair', s['screen'] != 'body' and near(s['y'], 1.64), s)
        await pg.evaluate("XD.position.set(0, 1.0, 0)"); await pg.wait_for_timeout(400); lean = await info(); check('leaning down is leaning down: it is not corrected while you play', lean['y'] < 1.5, lean['y'])
        await pg.evaluate("DBG.menu.hide(); DBG.game.start({ night: 2 })"); await pg.wait_for_timeout(1500); await pg.evaluate("DBG.game.pause()"); await press('YOUR BODY'); s = await info(); await shot(4); await press('BACK'); t = await info()
        check('from the pause and back to it', s['screen'] == 'body' and t['screen'] == 'pause', [s['screen'], t['screen']])
        await pg.evaluate("DBG.renderer.xr.getSession().end()"); await pg.wait_for_timeout(1000); s = await info(); check('out of VR: the screen has its own height', not s['vr'] and near(s['y'], 1.6), s['y'])
        await pg.close(); pg = await b.new_page(viewport={'width': 900, 'height': 600}); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); await pg.goto(f'http://localhost:{PORT}/index.html?debug'); await pg.wait_for_function('window.DBG'); await pg.click('#flat'); await pg.wait_for_timeout(1500)
        await pg.evaluate("DBG.menu.show('settings', {}); DBG.game.placeMenu()"); await press('YOUR BODY'); await press('+'); s = await info(); await shot(5); check('PC: height only', near(s['y'], 1.63) and s['screen'] == 'body', s['y'])
        await pg.close(); c = await b.new_context(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, locale='es-MX', device_scale_factor=2); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); await pg.goto(f'http://localhost:{PORT}/index.html?debug&phone'); await pg.wait_for_function('window.DBG && DBG.menu.visible', timeout=60000); await pg.evaluate("DBG.menu.show('settings', {})"); await pg.wait_for_timeout(600); await shot(6)
        await pg.evaluate("DBG.menu.show('body', {})"); await pg.wait_for_timeout(500); await shot(7); y0 = (await info())['y']; await pg.evaluate("document.querySelector('#pm button.opt').click()"); await pg.wait_for_timeout(300); s = await info(); check('phone: the same', near(s['y'] - y0, .03, .005), [y0, s['y']])
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
