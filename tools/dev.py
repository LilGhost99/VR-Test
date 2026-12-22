import os, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
# Dev mode (src/dev.js): menu page, forced visitor / power cuts / impostor, can't die, progress untouched.
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 800, 'height': 600}, device_scale_factor=2)
        errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        def check(name, cond, info=''):
            print('PASS' if cond else 'FAIL', name, info)
            if not cond: bad.append(name)
        async def load(q):
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{q}'); await pg.wait_for_function('window.DBG')
            await pg.evaluate('''() => { document.getElementById('menu').style.display = 'none'; window.press = (label) => {
              const m = DBG.menu, T = DBG.THREE; m.group.updateMatrixWorld(true); let f = null;
              m.group.traverse((o) => { if (o.userData.btn && o.userData.btn.label === label) f = o.userData.btn.face; });
              if (!f) return false; const c = f.getWorldPosition(new T.Vector3()), n = new T.Vector3(0, 0, 1).applyQuaternion(f.getWorldQuaternion(new T.Quaternion()));
              return m.select(new T.Raycaster(c.clone().addScaledVector(n, 0.3), n.negate())); };
              DBG.camera.updateMatrixWorld(); DBG.game.toTitle(); }''')
        shot = lambda n: pg.screenshot(path=os.path.join(OUT, n))
        run = '''(o) => { const g = DBG.game; g.start(o); const seen = [], scares = []; let was = '', dark = 0, left = null;
          for (let i = 0; i < 60 * 60 * 14; i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); if (g.dark()) dark++;
            if (g.state !== was) { if (g.state === 'open') seen.push(g.visitor ? g.visitor.def.id : '-'); if (g.state === 'jumpscare') scares.push(g.floor); was = g.state; }
            if (g.state === 'win' || g.state === 'gameover') break; }
          return { state: g.state, floor: g.floor, seen, scares, dark, saved: localStorage.getItem('dlii-progress') }; }'''
        base = "{night:4,visitor:null,dark:'normal',impostor:'normal',immortal:true,ammo:true,length:5}"
        await load('')
        await pg.evaluate('localStorage.clear()')
        await pg.evaluate('DBG.renderer.render(DBG.scene, DBG.camera)'); await shot('dev_title.png')
        check('DEV opens', await pg.evaluate("press('DEV')") and await pg.evaluate('DBG.menu.screen') == 'dev')
        for l in ['>', '>', '>', 'POWER CUTS']: await pg.evaluate(f"press('{l}')")
        await pg.evaluate('DBG.renderer.render(DBG.scene, DBG.camera)'); await shot('dev_menu.png')
        await pg.evaluate("press('START TEST')")
        r = await pg.evaluate('({n: DBG.game.night, ids: [...new Set(DBG.game.schedule.map(e => e.def.id))], dark: DBG.game.schedule.every(e => e.dark), v: DBG.menu.visible})')
        check('menu starts the chosen test', r['n'] == 4 and len(r['ids']) == 1 and r['dark'] and not r['v'], r)
        await pg.evaluate('DBG.step(1); DBG.game.pause()')
        check('DEV from pause and back', await pg.evaluate("press('DEV') && press('BACK') && DBG.menu.screen === 'pause'"))
        r = await pg.evaluate(f"({run})({{night:4, dev:{{...{base}, visitor:'butcher', dark:'all'}}}})")
        check("can't die: scared on every floor, still reaches the courtyard", r['state'] == 'win' and len(r['scares']) == 4 and r['dark'] > 0, r)
        check('progress untouched', r['saved'] is None, r['saved'])
        r = await pg.evaluate(f"({run})({{night:1, dev:{{...{base}, visitor:'*human', impostor:'first', length:20}}}})")
        check('impostor attacks and the ride goes on', r['state'] == 'win' and len(r['scares']) >= 1, {k: r[k] for k in ('state', 'scares')})
        r = await pg.evaluate(f"({run})({{night:1, dev:{{...{base}, length:2}}}})")
        check('courtyard next', r['state'] == 'win' and len(r['seen']) == 1, r)
        r = await pg.evaluate(f"({run})({{night:1, dev:{{...{base}, visitor:'smiler', immortal:false}}}})")
        check("can die when it's off", r['state'] == 'gameover', r['state'])
        r = await pg.evaluate(f"(() => {{ const g = DBG.game, G = DBG.gear; g.start({{night:4, dev:{{...{base}, ready:true}}}}); const a = [G.has('gun'), G.has('torch'), DBG.gun.live, DBG.gun.open]; g.start({{night:4, dev:{base}}}); return [a, G.has('gun'), G.has('torch'), DBG.gun.live, G.rounds]; }})()")
        check('READY GEAR: in hand and loaded; off: all in the box', r == [[True, True, 6, False], False, False, 0, 6], r)
        ammo = await pg.evaluate(f"(() => {{ const g = DBG.game; g.start({{night:4, dev:{base}}}); const G = DBG.gear, a = G.rounds, out = {{}}; G.ready(); for (let i = 0; i < 20; i++) {{ const r = g.shoot(new DBG.THREE.Raycaster(new DBG.THREE.Vector3(0,1.6,0), new DBG.THREE.Vector3(0,0,1))); out[r] = (out[r] || 0) + 1; if (r === 'empty') G.ready(); DBG.step(0.3); }} return [a, G.rounds, out]; }})()")
        check('endless ammo: the box never empties, the cylinder does', ammo[0] == ammo[1] == 6 and ammo[2].get('empty', 0) >= 2 and ammo[2].get('wasted', 0) >= 16, ammo)
        for kind in ('cable', 'behind', 'mirror', 'phone', 'roof', 'fuse', 'two'):
            q = await pg.evaluate('''(k) => { const g = DBG.game, E = DBG.events; g.eventsOn = true; g.seed = 328; g.start({ night: 4, dev: { night: 4, visitor: null, dark: 'normal', impostor: 'normal', immortal: true, ammo: true, ready: false, events: k, crew: 'normal', battery: true, length: 20 } });
              let at = null, i = 0; for (; i < 60 * 90 && !at; i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); if (E.active === k) at = g.floor; const v = g.visitor; if (v && v.def.kind === 'monster' && g.state === 'open' && v.z > -4) g.pressClose(); } g.eventsOn = false; g.toTitle(); return [at, Math.round(i / 60)]; }''', kind); check(f'EVENTS: {kind}, with the red box never touched: it comes within a stop or two', q[0] and q[1] < 75, q)
        r = await pg.evaluate('(() => { const g = DBG.game; g.start({night:1}); return [g.devRun, g.night, g.schedule.length]; })()')
        check('a normal run afterwards is normal', r == [None, 1, 7], r)
        check('no errors', not errs, errs[:5])
        await b.close()
        print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
