"""The sisters and the flood (src/ev/cuatas.js): planning, shut in time, shut at any moment, never shut, nothing left behind; and the mimic copies your head."""
import os, re, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = os.environ.get('PORT', '8123')
HELP = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
MORE = re.search(r"MORE = '''(.*?)'''", open(os.path.join(HERE, 'ghosts.py')).read(), re.S).group(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 360}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000); await pg.evaluate(HELP); await pg.evaluate(MORE)
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        ev = lambda js: pg.evaluate('(() => { const { g, E, T } = EV, R = DBG.renderer; ' + js + ' })()')
        U = "const K = E.KINDS.cuatas, S = () => K.scene, until = (f, n = 2400) => { while (!f() && n-- > 0) EV.step(); return n > 0; }, left = () => { let n = 0; for (const r of [DBG.scene, DBG.elev.group, DBG.camera]) r.traverse((o) => { if (o.name === 'blood') n++; }); return n; };"
        r = await ev(U + """const o = {}; for (let n = 1; n <= 7; n++) { g.start({ night: n }); let c = 0, bad = 0; for (let s = 1; s <= 40; s++) { g.seed = s * 7919; g.buildSchedule(); g.schedule.forEach((e, i) => { if (e.event === 'cuatas') { c++; if (e.theme !== 'nursery' || e.kind !== 'empty' || e.dark || e.jam || i < 2) bad++; } }); } o[n] = [c, bad]; } return o;""")
        check('planned from night 5, on an empty nursery with doors that work', all(r[n][0] == 0 for n in '1234') and all(r[n][0] > 30 and r[n][1] == 0 for n in '567'), r)
        base = await ev("EV.ghost('peek'); EV.until(() => !E.active, 1800); g.eventsOn = false; EV.shot(); return R.info.memory.geometries;")
        r = await ev(U + """EV.ghost('cuatas'); const lamp = g.corridor.lightSpecs.map((q) => q.color).join(), C = g.corridor; let calls = 0, n = 0; until(() => S().stage === 4 && S().k > 1); EV.shot(); calls = R.info.render.calls; const wet = S().level; g.pressClose(); const rate = []; until(() => S().stage === 5 && S().k > 1); rate.push(E.rate); EV.shot(); calls = Math.max(calls, R.info.render.calls); const heads = K.cast.every((D) => D.group.visible); const high = S().level;
          until(() => !E.active); const lamp2 = C.lightSpecs.map((q) => q.color).join(), st = g.state, idx = g.index; g.eventsOn = false; const ok = until(() => g.state === 'open', 3600); EV.shot(); return { wet, high, rate, heads, calls, st, rate2: E.rate, same: lamp.split(',')[0] === lamp2.split(',')[0], next: ok, left: left(), scene: !!S(), extra: DBG.camera.children.filter((o) => o.renderOrder === 990).length };""")
        check('shut in time: it leaks in, they come up in it, and it is all gone', 0 < r['wet'] < .5 and .5 < r['high'] < 1.2 and r['rate'] == [0] and r['heads'] and r['calls'] < 130 and r['same'] and r['next'] and r['rate2'] == 1 and not r['left'] and not r['scene'] and not r['extra'], r)
        r = await ev(U + """const o = []; for (const at of [20, 120, 260, 400]) { EV.ghost('cuatas', 700 + at); until(() => g.state === 'open'); EV.step(at); g.pressClose(); let hi = 0; const a = until(() => { if (S()) hi = Math.max(hi, S().level); return !E.active; }); g.eventsOn = false; const b = until(() => g.state === 'open', 3600); o.push([at, a, b, +hi.toFixed(2), left(), g.state]); } return o;""")
        check('shut at any moment: the ride goes on and nothing is left', all(q[1] and q[2] and q[3] > .5 and not q[4] for q in r), r)
        r = await ev(U + """EV.ghost('cuatas', 501, null, { immortal: false }); until(() => S().stage === 4); let t = 0; while (g.state === 'open' && t < 1200) { EV.step(); t++; } const s = g.state; let n = 0; while (g.state !== 'gameover' && n++ < 1200) EV.step(); EV.step(60); return { t: t / 60, s, end: g.state, left: left(), veil: DBG.camera.children.filter((o) => o.renderOrder === 990).length };""")
        check('never shut: it goes over your head, after a fair while', 5 < r['t'] < 12 and r['s'] == 'jumpscare' and r['end'] == 'gameover' and not r['left'] and not r['veil'], r)
        g0 = await ev(U + "const o = []; for (let i = 0; i < 4; i++) { EV.ghost('cuatas', 501); until(() => S().stage === 4); g.pressClose(); until(() => !E.active); g.eventsOn = false; until(() => g.state === 'open', 3600); EV.shot(); o.push(R.info.memory.geometries); } return o;")
        check('four times over: no geometry piles up', g0[-1] - g0[0] < 25, g0)
        r = await ev("""DBG.setup({ id: 'imitador', kind: 'monster', t: 0 }); g.eventsOn = false; EV.until(() => g.visitor.phase === 'wait', 1200); const C = DBG.camera, m = g.visitor.inst.mimic, ph = g.visitor.phase, h = g.visitor.inst.h, o = []; for (const y of [0, .5, -.5]) { C.rotation.set(0, y, 0, 'YXZ'); EV.step(40); o.push(+h.head.rotation.y.toFixed(3)); } C.rotation.set(0, 0, 0); return [...o, ph, g.visitor.phase, m];""")
        check('the mimic turns its head when you do', abs(r[1] - r[2]) > .3 and abs(r[0] - (r[1] + r[2]) / 2) < .15, r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
