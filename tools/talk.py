"""Conversations with the passengers (src/talk.js): asking, answering (phone buttons, Y / N, nodding), silence, interruptions, what answers change, lengths, how often; and what clothes cost to paint."""
import os, sys, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True); PORT = os.environ.get('PORT', '8123')
HELP = open(os.path.join(HERE, 'crew.py')).read().split("HELP = r'''")[1].split("'''")[0]
RIDE = """() => { window.RIDE = (ids, f = null) => { const { g, C } = CW; CW.scene(ids, null, null, { night: 3 }); C.CREW.chat = 0; g.pressClose(); CW.until(() => g.state === 'descending', 60 * 20); CW.step(20); C.hush(); const p = g.passengers[0]; p.crew.tellIn = 0; C.talk.ask(p, f); CW.step(60); return p; }; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, str(i)[:700], flush=True); bad.append(n) if not c else None
        async def page(**k):
            cx = await b.new_context(**({'viewport': {'width': 800, 'height': 500}} | k)); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000); await pg.evaluate(HELP); await pg.evaluate(RIDE); return pg
        pc = await page(); ev = pc.evaluate
        r = await ev("""async () => { const m = await import('./src/talk.js'), W = 32, bad = [], ok = (t) => t.length <= W || [...t].some((c, i) => c === ' ' && i <= W && t.length - i - 1 <= W), all = [...Object.values(m.TALK).flat(), ...m.ANY, ...Object.values(m.WHEN)]; let n = 0;
          for (const q of all) for (const L of [q.q, q.y, q.n]) for (const t of L) { n++; if (!ok(t)) bad.push(t); } for (const d of m.DUO) for (const L of d) for (const t of L) { n++; if (!ok(t)) bad.push(t); } return { q: all.length, n, bad }; }""")
        check('every line fits in two rows', not r['bad'] and r['q'] > 45, r)
        await ev("RIDE(['nurse', 'worker'])"); a = await ev("CW.C.asking"); await pc.keyboard.press('y'); r = await ev("(() => { CW.step(90); return [CW.C.asking, CW.C.log.slice(-2).map((q) => q[1]), CW.C.talk.log.at(-1), CW.g.passengers[0].crew.trust]; })()")
        check('PC: Y answers, they reply', a and not r[0] and len(r[1]) == 2 and r[2][1] == 'y' and r[3] == 1, r)
        await ev("RIDE(['nurse'])"); await pc.keyboard.press('n'); r = await ev("CW.C.talk.log.at(-1)"); check('PC: N', r[1] == 'n', r)
        r = await ev("(() => { RIDE(['nurse', 'worker']); const n = CW.C.talk.log.length; let i = 0; for (; i < 60 * 12 && CW.C.asking; i++) { CW.g.stateT = 1; CW.g.travel = Math.min(CW.g.travel, .4); CW.C.update(1 / 60); } return [CW.C.asking, CW.C.talk.log.length - n, +(i / 60).toFixed(1)]; })()")
        check('saying nothing is fine: it goes away', not r[0] and r[1] == 0 and 5 < r[2] < 9, r)
        r = await ev("(() => { RIDE(['nurse', 'worker']); CW.g.outage = { fake: 1 }; CW.C.talk.update(1 / 60, true); const a = CW.C.asking; CW.g.outage = null; return [a, CW.C.answer(true)]; })()"); check('something happens: nobody waits for an answer', r == [False, False], r)
        r = await ev("""async () => { const { ANY, TALK } = await import('./src/talk.js'), o = {}, D = (q, yes, k = 0) => { const p = RIDE(['nurse', 'worker'], q); p.crew.dest = 5; CW.C.answer(yes); return p; };
          o.next = D(ANY.find((q) => q.fx && q.fx.y === 'next'), true).crew.dest; o.stay = D(ANY.find((q) => q.fx && q.fx.y === 'stay'), true).crew.dest; o.no = D(ANY.find((q) => q.fx && q.fx.y === 'stay'), false).crew.dest; o.watch = D(TALK.hoodie[2], true).crew.watch; o.help = D(TALK.worker[2], true).crew.sure; return o; }""")
        check('answers change where they go and what they do', r['next'] > 5 and r['stay'] == 1 and r['no'] == 5 and r['watch'] and r['help'], r)
        r = await ev("""async () => { const { createTalk } = await import('./src/talk.js'), T = DBG.THREE, cam = new T.PerspectiveCamera(), run = (f, vr = true) => { let said = []; const p = { state: 'standing', crew: { id: 'x' }, inst: { object: new T.Group() } }, g = { passengers: [p], bodies: [], schedule: [], floor: 12, stats: {} }, api = { say: (i, t) => said.push(t), standing: () => [p], free: () => true, hushOne() {}, accuse() {} }, k = createTalk({ game: g, camera: cam, crewOf: () => api, inVR: () => vr }); k.reset(5); k.ask(p); for (let i = 0; i < 300 && k.asking; i++) { const [x, y] = f(i / 60); cam.rotation.set(x, y, 0, 'YXZ'); cam.updateMatrixWorld(true); k.update(1 / 60, false); } return k.log.map((q) => q[1]).join(); };
          return { nod: run((t) => [0.16 * Math.sin(t * 9), 0.02 * Math.sin(t * 3)]), shake: run((t) => [0.02 * Math.sin(t * 5), 0.26 * Math.sin(t * 9)]), still: run((t) => [0.01 * Math.sin(t * 2), 0.02 * Math.sin(t)]), look: run((t) => [t < 1 ? 0 : -0.5 * Math.min(1, t - 1), 0.9 * Math.sin(t * 0.9)]) }; }""")
        check('headset: nodding is yes, shaking is no, looking round is nothing', r == {'nod': 'y', 'shake': 'n', 'still': '', 'look': ''}, r)
        r = await ev("""() => { const n = { rides: 0, ask: 0, duo: 0 }; for (const seed of [3, 11, 29]) { const r = CW.play(seed, 3, { events: 'none' }); n.rides += r.stats.floors || 18; n.said = (n.said || 0) + r.said.length; n.q = (n.q || 0) + r.said.filter((t) => t.includes('?')).length; } n.bad = CW.bad.filter((q) => q[0] !== 'HANGS').length; return n; }""")
        check('whole runs: they talk, not all the time', r['said'] > 25 and r['said'] / r['rides'] < 4.5, r)
        ph = await page(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, locale='es-MX', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')
        S = "(DBG.mobile.open(), DBG.mobile.update({ menu: false, charge: 1, ask: CW.C.asking, es: true }))"
        r = await ph.evaluate("(() => { const p = RIDE(['nurse', 'worker', 'old-man']), e = p.inst.object.position; for (let i = 0; i < 40; i++) { DBG.look(Math.atan2(-e.x, -(e.z - .3)), -.02); CW.step(1); } " + S + "; DBG.renderer.render(DBG.scene, DBG.camera); return getComputedStyle(document.getElementById('t-yes')).display; })()"); await ph.wait_for_timeout(300); await ph.screenshot(path=os.path.join(OUT, 'talk_phone.png')); await ph.locator('#t-yes').tap(); a = await ph.evaluate("(CW.step(60), " + S + ", [CW.C.talk.log.at(-1), getComputedStyle(document.getElementById('t-yes')).display, CW.C.log.at(-1)[1]])")
        check('phone: two buttons only while somebody asks', r == 'block' and a[0] and a[0][1] == 'y' and a[1] == 'none', [r, a])
        r = await ev("""async () => { const k = await import('./src/visitors/kit.js'), { makeRng } = await import('./src/psx.js'), { makeHumanoid } = await import('./src/humanoid.js'), T = []; for (let i = 0; i < 60; i++) { const o = k.outfit(makeRng(i * 7919 + 5)), t = performance.now(); makeHumanoid(o); T.push(performance.now() - t); } T.sort((a, b) => a - b); return { mid: Math.round(T[30]), worst: Math.round(T[59]) }; }"""); check('somebody new to dress takes no time to speak of', r['mid'] < 60, r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
