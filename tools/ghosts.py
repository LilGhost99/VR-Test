"""You (src/player.js) and the apparitions (src/ev/ghosts.js): planning, each one from start to end, shutting the doors in the middle, shooting at them,
nothing left behind, nobody treated differently, his arms reach your hands."""
import os, re, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = os.environ.get('PORT', '8123')
HELP = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
MORE = '''() => { const { g, E } = EV; EV.front = () => { const C = DBG.camera; C.parent.position.set(0, 0, 0.3); C.position.set(0, 1.6, 0); C.rotation.set(0, 0, 0, 'YXZ'); C.updateMatrixWorld(); };
  EV.ghost = (k, seed = 501, visitor = null, o = {}) => { DBG.menu.hide(); g.eventsOn = true; g.seed = seed; g.start({ night: 5, dev: { night: 5, visitor, dark: 'none', impostor: 'none', immortal: true, ammo: true, ready: true, crew: 'off', events: k, length: 20, ...o } }); EV.front(); let i = 0; while (E.active !== k && i++ < 60 * 240) { EV.step(); if (g.state === 'open' && !E.active) g.pressClose(); } return E.active === k; }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 360}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000); await pg.evaluate(HELP); await pg.evaluate(MORE)
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        ev = lambda js: pg.evaluate('(() => { const { g, E, T } = EV, R = DBG.renderer; ' + js + ' })()')
        r = await ev("""const o = {}; for (let n = 1; n <= 7; n++) { g.start({ night: n }); const q = o[n] = {}; for (let s = 1; s <= 60; s++) { g.seed = s * 7919; g.buildSchedule(); g.schedule.forEach((e, i) => { if (['peek', 'line', 'self'].includes(e.event)) { q[e.event] = (q[e.event] || 0) + 1; if (e.event !== 'peek' && e.kind !== 'empty' || e.dark) q.bad = (q.bad || 0) + 1; } }); } } return o;""")
        check('planned: none on night 1, the door from night 2, the others from 3 and 4, most nights', not r['1'] and all(r[n].get('peek', 0) > 45 and not r[n].get('bad') for n in '234567') and 'line' not in r['2'] and r['3']['line'] > 50 and r['4']['self'] > 50 and r['7']['line'] > 30 and r['7']['self'] > 50, r)
        for k in ('peek', 'line', 'self'):
            r = await ev("const ok = EV.ghost('%s'), K = E.KINDS['%s']; const G = R.info.memory.geometries; let n = 0, calls = 0; const st = new Set(); while (E.active && n++ < 60 * 30) { EV.step(); if (K.scene) st.add(K.scene.stage); if (n %% 40 === 0) { EV.shot(); calls = Math.max(calls, R.info.render.calls); } } const s = g.state, power = g.corridor.power; let m = 0; while (m++ < 60 * 40 && !(g.state === 'descending' && !g.corridor.group.visible) && K.scene) { EV.step(); if (g.state === 'open') g.pressClose(); } return { ok, secs: n / 60, stages: [...st].length, state: s, power, calls, left: K.cast.length, next: g.state, scene: !!K.scene };" % (k, k))
            check(f'{k}: runs to its end, the light is back, it is all gone afterwards', r['ok'] and 5 < r['secs'] < 17 and r['stages'] >= 5 and r['power'] == 1 and r['left'] == 0 and not r['scene'] and r['calls'] < 120, r)
        r = await ev("""const o = []; for (const k of ['peek', 'line', 'self']) for (const at of [30, 200, 330, 460]) { EV.ghost(k, 600 + at); while (g.state !== 'open') EV.step(); for (let i = 0; i < at; i++) EV.step(); if (g.state === 'open') g.pressClose(); let n = 0; g.eventsOn = false; const c0 = g.corridor; while (n++ < 60 * 25 && g.corridor === c0 && c0.group.visible) EV.step(); if (g.state !== 'opening') EV.step(3); if (E.active === k || E.KINDS[k].cast.length || g.state === 'jumpscare') o.push([k, at, E.active, g.state, E.KINDS[k].cast.length]); } return o;""")
        check('doors shut in the middle of it: it ends and leaves nothing', not r, r)
        r = await ev("""const o = {}; for (const k of ['peek', 'line', 'self']) { EV.ghost(k); while (g.state !== 'open') EV.step(); EV.step(170); const s = E.KINDS[k].scene.stage, c = DBG.camera; c.updateMatrixWorld(); const hit = g.shoot(new T.Raycaster(new T.Vector3(0, 1.5, 0), new T.Vector3(0, 0, -1))); EV.step(30); o[k] = [s, E.KINDS[k].scene && E.KINDS[k].scene.stage, hit, g.bodies.length]; } return o;""")
        check('a shot goes through them, and they do not stay', all(v[3] == 0 for v in r.values()) and r['line'][1] > r['line'][0], r)
        r = await ev("""const f = (vis) => { const z = []; for (let s = 1; s <= 12; s++) { EV.ghost('peek', s * 31, vis); z.push([+g.visitor.z.toFixed(2), !!g.visitor.room, E.KINDS.peek.scene.o.i]); } return JSON.stringify(z); }; return [f('smiler'), f('nurse')];""")
        check('half a face at a door says nothing about who is coming', r[0] == r[1], r[0][:120])
        r = await ev("""const P = E.KINDS.mirror.player, o = [], v = new T.Vector3(); for (const yaw of [0, 1.2, 3]) for (const [x, y, z] of [[.2, 1.2, .35], [.35, 1.5, .3], [.15, .95, .2], [-.05, 1.35, .4]]) { const m = new T.Matrix4().makeRotationY(yaw), R_ = new T.Vector3(-x, y, z).applyMatrix4(m), L_ = new T.Vector3(x, y, z).applyMatrix4(m); P.pose({ eye: new T.Vector3(0, 1.7, 0), yaw, hands: { L: L_, R: R_ } }); for (const [a, q] of [[P.h.armR, L_], [P.h.armL, R_]]) { a.elbow.localToWorld(v.set(0, -.29, 0)); o.push(+v.distanceTo(q).toFixed(3)); } } P.pose({ eye: new T.Vector3(0, 1.7, 0), yaw: 0, hands: {} }); const e = P.h.head.localToWorld(new T.Vector3(0, .13, .1)); return [Math.max(...o), o, +e.y.toFixed(2), +e.z.toFixed(2)];""")
        check('his wrists are where yours are, his eyes where yours are', r[0] < .03 and abs(r[2] - 1.7) < .06 and abs(r[3]) < .06, r)
        r = await ev("""const o = []; for (let i = 0; i < 9; i++) { EV.ghost(['peek', 'line', 'self'][i % 3], 900 + i % 3); while (g.state !== 'open') EV.step(); for (let n = 0; n < 6; n++) { EV.step(50); EV.shot(); } g.toTitle(); DBG.menu.hide(); EV.shot(); if (i % 3 === 2) o.push([R.info.memory.geometries, R.info.memory.textures]); } return o;""")
        check('memory flat', r[2][0] - r[1][0] <= 4 and r[2][1] - r[1][1] <= 4, r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
