"""Phone controls with real (emulated) fingers: landscape phone, multi-touch.   python3 phone.py [shots]"""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True); PORT = os.environ.get('PORT', '8123')
UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        W, H = [int(x) for x in os.environ.get('SIZE', '844x390').split('x')]
        cx = await b.new_context(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True, device_scale_factor=2, user_agent=UA, locale=os.environ.get('LOC', 'en-US')); pg = await cx.new_page(); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(2500); ev = pg.evaluate; cdp = await cx.new_cdp_session(pg)
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        now = {}
        async def touch(kind): await cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': k} for k, (x, y) in now.items()]})
        async def down(k, x, y): now[k] = (x, y); await touch('touchStart')
        async def move(k, x, y): now[k] = (x, y); await touch('touchMove')
        async def up(k): now.pop(k); await touch('touchEnd')
        async def tap(x, y): await down(9, x, y); await up(9)
        step = lambda n=1: ev('(n) => { const g = DBG.game; for (let i = 0; i < n; i++) { const [y, p] = DBG.lookNow(); DBG.camera.rotation.set(p, y, 0, "YXZ"); DBG.camera.updateMatrixWorld(); DBG.updateInput(1 / 60); if (!g.paused) g.update(1 / 60); } }', n)
        async def mid(sel): r = await ev("(s) => { const e = document.querySelector(s), q = e.getBoundingClientRect(); return { on: getComputedStyle(e).display !== 'none', x: q.x + q.width / 2, y: q.y + q.height / 2, r: q.right, b: q.bottom, l: q.x, t: q.y }; }", sel); return r
        async def snap(n): await ev('() => { DBG.look(...DBG.lookNow()); }'); await pg.screenshot(path=os.path.join(OUT, f'phone_{n}.png'))
        await pg.wait_for_function('DBG.menu.visible'); check('straight to the first screen', await ev("DBG.game.state === 'intro' && document.getElementById('menu').style.display === 'none' && document.getElementById('pm').classList.contains('home')"))
        await ev("localStorage.setItem('dlii-progress', JSON.stringify({ night: 3, unlocked: 4 })); localStorage.setItem('dlii-best', JSON.stringify({ 3: 2140 })); DBG.menu.show('title')")
        for i, t in enumerate((2, 6, 4, 4)): await step(int(t * 60)); await snap(f'home{i}')
        q = await ev("() => { const r = [...document.querySelectorAll('#pm .h button')].map((b) => { const q = b.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, b.textContent]; }); return r; }")
        lap = [(a[4], b[4]) for i, a in enumerate(q) for b in q[i + 1:] if a[0] < b[2] - 3 and b[0] < a[2] - 3 and a[1] < b[3] and b[1] < a[3]]; check('first screen: everything on it, nothing on top of anything', not lap and all(k[0] >= 0 and k[1] >= 0 and k[2] <= W and k[3] <= H and k[3] - k[1] >= 36 for k in q), lap or len(q))
        check('somebody is outside the doors', await ev("!!DBG.game.visitor && DBG.game.visitor.z > -2 && DBG.game.doorT === 0"), await ev('DBG.game.visitor && DBG.game.visitor.z'))
        N = pg.locator('#pm .nights button'); await N.nth(5).tap(); await step(1); t = await pg.inner_text('#pm .sign'); await pg.locator('#pm .go').tap(); await step(1); check('a locked night says what to do and does not start', 'night 5' in t and await ev('DBG.menu.visible'), t)
        await N.nth(1).tap(); await pg.locator('#pm .go').tap(); await step(3); check('choosing a night and PLAY', await ev("!DBG.menu.visible && DBG.game.night === 2 && !DBG.game.visitor && !(DBG.camera.view && DBG.camera.view.enabled)"))
        await ev("DBG.game.toTitle()"); await step(3)
        # every screen of the phone menu: big letters, nothing cut off sideways, buttons a thumb can hit
        SCREENS = {'title': {}, 'howto': {}, 'settings': {}, 'dev': {}, 'pause': {'night': 2}, 'gameover': {'night': 3, 'floor': 9, 'name': 'The Smiler', 'hint': 'Its smile kept growing past its face.', 'stats': {'saved': 3, 'blocked': 4, 'lost': 1}, 'score': {'points': 2140, 'grade': '-', 'best': 3000, 'top': 3}, 'link': 'x'}, 'win': {'night': 3, 'stats': {'saved': 5, 'blocked': 6, 'leftBehind': 1}, 'score': {'points': 4210, 'grade': 'A', 'best': 4210, 'record': True, 'top': 5}, 'beat': 4000, 'link': 'x'}}
        for n, d in SCREENS.items():
            q = await ev("([n, d]) => { DBG.menu.show(n, d); document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { a.cancel(); } }); const r = document.getElementById('pm'), B = [...r.querySelectorAll('button:not(.dev)')], P = [...r.querySelectorAll('p')]; return { small: P.length ? Math.min(...P.map((p) => parseFloat(getComputedStyle(p).fontSize))) : 99, h: Math.min(...B.map((b) => b.offsetHeight)), wide: [...r.children].some((c) => c.scrollWidth > c.clientWidth + 1), over: [...r.children].map((c) => c.scrollHeight - c.clientHeight), panel: DBG.menu.group.visible, main: B[0].getBoundingClientRect().bottom }; }", [n, d])
            check(f'menu page {n}: readable', q['small'] >= 15 and q['h'] >= 42 and not q['wide'] and not q['panel'] and q['main'] <= H, q); await pg.screenshot(path=os.path.join(OUT, f'phone_m_{n}.png'))
        await ev("DBG.menu.show('title')"); await pg.locator('#pm .go').tap(); await step(2); check('a tap on a menu button works', await ev('!DBG.menu.visible'))
        r = await ev("() => { const m = DBG.renderer.info.memory, o = [], g = DBG.game; g.toTitle(); for (let k = 0; k < 7; k++) { for (let i = 0; i < 60 * 24; i++) g.update(1 / 60); g.clearVisitor(); g.toTitle(); DBG.renderer.render(DBG.scene, DBG.camera); o.push([m.geometries, m.textures]); } DBG.menu.hide(); g.lobby = null; return o; }")
        check('first screen left on for minutes: nothing piles up', r[-1][0] - r[2][0] <= 6 and r[-1][1] - r[2][1] <= 3, r)
        # both thumbs
        S = "() => { const c = DBG.camera.getWorldPosition(new DBG.THREE.Vector3()), d = DBG.camera.getWorldDirection(new DBG.THREE.Vector3()); return [c.x, c.z, Math.atan2(-d.x, -d.z)]; }"
        await ev("() => { DBG.setup({ id: 'commuter', kind: 'human', t: 1 }); DBG.look(0, 0); window.requestAnimationFrame(() => 0); }")
        a = await ev(S); await down(1, 120, H - 110); await move(1, 120, H - 150); await down(2, W * 0.7, 150); await move(2, W * 0.7 - 60, 150); await ev('() => 0'); await step(20); s = await ev('({ ...DBG.mobile.move })'); await up(1); await up(2); await step(2); c = await ev(S)
        look = await ev('(() => { const r = DBG.mobile; return { move: r.move }; })()'); check('left thumb walks forward', s['y'] < -.8 and c[1] < a[1] - .1, [s, a, c]); check('letting go stops', look['move'] == {'x': 0, 'y': 0}, look)
        yaw = await ev('(() => { const o = DBG.lookNow(); return o; })()'); check('the other thumb looks round at the same time', .2 < abs(yaw[0]) < .5, yaw)
        # tapping does not fire; the FIRE button does
        await ev("() => { DBG.setup({ id: 'commuter', kind: 'human', t: 1, night: 2 }); DBG.look(0, 0.5); }"); await step(2); n0 = await ev('DBG.gun.live'); await tap(W * 0.55, 60); await step(2); n1 = await ev('DBG.gun.live'); f = await mid('#t-fire'); await tap(f['x'], f['y']); await step(2); n2 = await ev('DBG.gun.live'); check('a tap never fires, FIRE does', n0 == n1 and n2 == n0 - 1, [n0, n1, n2])
        l = await mid('#t-load'); await tap(l['x'], l['y']); await step(40); o1 = await ev('DBG.gun.open'); await tap(l['x'], l['y']); await step(40); check('OPEN GUN / SHUT GUN', o1 and not await ev('DBG.gun.open'))
        # CLOSE
        await ev("() => { DBG.setup({ id: 'smiler', t: 3 }); DBG.look(0, 0); }"); await step(60); q = await mid('#t-close'); await snap('door'); await tap(q['x'], q['y']); await step(2); check('CLOSE shuts the doors', await ev("DBG.game.state") == 'closing')
        # the jammed doors: keep it held
        await ev("() => { const g = DBG.game; g.eventsOn = true; DBG.setup({ id: 'butcher', t: 0 }); g.schedule[0].event = 'door'; g.entry = g.schedule[0]; for (let i = 0; i < 6000 && !(g.visitor.z > -2); i++) g.update(1 / 60); g.pressClose(); for (let i = 0; i < 600 && DBG.events.active !== 'door'; i++) g.update(1 / 60); }"); await step(3); await snap('jam')
        q = await mid('#t-hold'); await down(1, q['x'], q['y']); await step(60 * 9); await up(1); check('jammed doors: holding the button in the middle pushes them shut', await ev("DBG.events.active !== 'door' && !['jumpscare', 'gameover'].includes(DBG.game.state)"), await ev('DBG.game.state')); await ev('DBG.game.eventsOn = false')
        # supply box by tapping: lid, revolver, round
        r = await ev("""() => { const g = DBG.game, T = DBG.THREE; g.start({ night: 2 }); g.update(1 / 60); const w = DBG.gear.root.getWorldPosition(new T.Vector3()), c = DBG.camera.getWorldPosition(new T.Vector3()), d = w.clone().sub(c).add(new T.Vector3(0, .18, 0)).normalize(); DBG.look(Math.atan2(-d.x, -d.z), Math.asin(d.y)); return 1; }"""); await step(5)
        P = "(q) => { DBG.camera.updateMatrixWorld(true); const v = DBG.gear.root.localToWorld(new DBG.THREE.Vector3(...q)).project(DBG.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }"
        await tap(*await ev(P, [.12, .18, 0])); await step(80); o = [await ev('DBG.gear.lidOpen')]; await snap('box'); await tap(*await ev(P, [.05, .24, .01])); await step(20); o.append(await ev("DBG.gear.has('gun')"))
        await tap(*await ev(P, [.062, .055, -.1])); await step(40); o.append(await ev('DBG.gun.live')); check('the red box: tap the lid, the revolver, a round', o[0] and o[1] and o[2] == 1, o)
        # drag bodies out from every corner
        res = []
        for k in range(8):
            await ev("""(k) => { const g = DBG.game, T = DBG.THREE; g.start({ night: 2 }); DBG.setup({ id: 'none', t: 0 }); g.schedule = []; g.clearVisitor(); g.spawnVisitor(DBG.HUMANS[k], 5 + k, k % 2 === 0); const v = g.visitor; v.z = -1; g.boardPassenger(v); const p = g.passengers[0], [x, z] = [[-0.62, 0.62], [0.62, 0.62], [-0.72, -0.05], [0.72, -0.05]][k % 4]; p.spot = k % 4; p.x = x; p.z = z; p.inst.object.position.set(x, 0, z); p.state = 'standing';
              g.autoCloseAt = null; g.setState('open'); g.doorT = g.doorTarget = 1; g.update(1 / 60); const c = DBG.camera.getWorldPosition(new T.Vector3()), r = new T.Raycaster(c, new T.Vector3(x, 1.2, z).sub(c).normalize()); DBG.scene.updateMatrixWorld(true); g.tryKick(r); const d = r.ray.direction; DBG.look(Math.atan2(-d.x, -d.z), -0.5); }""", k)
            await step(150); g = await mid('#t-grab'); await down(1, g['x'], g['y']); await step(8); held = await ev("DBG.game.grabs.has('pc')")
            if k == 1: await snap('drag')
            y0 = (await ev('DBG.lookNow()'))[0]; dx = y0 / 0.0052; dy = (await ev('DBG.lookNow()'))[1] / 0.0046
            for i in range(1, 11): await move(1, g['x'] + dx * i / 10, g['y'] + dy * 0.6 * i / 10); await step(4)
            await step(20); await up(1); await step(60 * 3); res.append([g['on'], held, await ev('DBG.game.bodies.every((b) => b.out)')])
        check('hold DRAG, turn to the doors, let go: the body is out', all(all(q) for q in res), res)
        # light, pause, upright
        await ev("() => { DBG.game.start({ night: 4 }); DBG.gear.ready(); }"); await step(3); q = await mid('#t-light'); await tap(q['x'], q['y']); await step(5); check('LIGHT', await ev('DBG.flash.on')); await ev("DBG.setup({ id: 'nurse', kind: 'human', night: 4, dark: true, torch: true, t: 7 })"); await step(2); await snap('dark')
        B = [await mid('#t-' + k) for k in ('close', 'fire', 'load', 'light', 'grab', 'push', 'pause')]; vis = [q for q in B if q['on']]; over = any(a is not c and a['l'] < c['r'] and c['l'] < a['r'] and a['t'] < c['b'] and c['t'] < a['b'] for a in vis for c in vis); check('buttons on the screen and not over each other', not over and all(q['l'] >= 0 and q['t'] >= 0 and q['r'] <= W and q['b'] <= H for q in vis))
        q = await mid('#t-pause'); await tap(q['x'], q['y']); await step(2); check('pause', await ev('DBG.game.paused && DBG.menu.visible')); await snap('pause'); await ev("DBG.menu.onAction('resume')"); await step(2)
        await pg.set_viewport_size({'width': H, 'height': W}); await pg.wait_for_timeout(500); check('held upright: it waits and says so', await ev("DBG.game.paused && getComputedStyle(document.getElementById('turn')).display === 'flex'")); await pg.screenshot(path=os.path.join(OUT, 'phone_turn.png')); await pg.set_viewport_size({'width': W, 'height': H}); await pg.wait_for_timeout(500); check('sideways again', await ev("getComputedStyle(document.getElementById('turn')).display === 'none' && DBG.menu.visible"))
        check('no errors', not errs, errs[:4]); print('ALL PASS' if not bad else f'FAIL: {bad}'); await b.close()
asyncio.run(main())
