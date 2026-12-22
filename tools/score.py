"""Points, streak, grade, first-night lessons, challenge link, Spanish.   python3 score.py"""
import os, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True); PORT = os.environ.get('PORT', '8123')
RUN = r'''(how) => { const g = DBG.game, tips = [], seen = [], T0 = DBG.events.tip; DBG.events.tip = (t, s) => { const r = T0(t, s); if (r) tips.push([g.floor, t]); return r; }; let leak = [], m0 = 1;
  document.getElementById('menu').style.display = 'none'; if (how.seed != null) g.start({ night: how.night, challenge: { night: how.night, seed: how.seed, beat: 100, floors: 20 } }); else { g.start({ night: how.night }); } DBG.gear.ready();
  for (let i = 0; i < 60 * 900 && !['win', 'gameover'].includes(g.state); i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); const v = g.visitor;
    if (v && g.state === 'open' && v.phase !== 'enter' && !v.entered) { const bad = v.def.kind === 'monster' || (v.impostor && how.know); if ((how.wrong ? !bad && v.z > -4 : false) || (bad && v.z > -6)) g.pressClose(); }
    const im = g.passengers.find((p) => p.impostor); if (im) { g.passengers.splice(g.passengers.indexOf(im), 1); im.inst.object.removeFromParent(); }
    if (g.score.mult !== m0) { m0 = g.score.mult; seen.push(m0); } }
  DBG.events.tip = T0; return { state: g.state, tips, seen, pts: g.score.points, final: g.final && g.final.score, link: g.final && g.final.link, seed: g.runSeed, who: g.schedule.map((e) => (e.def ? e.def.id : '-') + (e.impostor ? '!' : '') + e.floor + (e.dark ? 'd' : '') + (e.event || '')).join() }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        async def page(path='', **k):
            cx = await b.new_context(**({'viewport': {'width': 640, 'height': 480}} | k)); pg = await cx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{path}'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(800); return pg
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        pg = await page(); r = await pg.evaluate(RUN, {'night': 1})
        check('night 1, first time: three short lessons, human then monster', [t[1] for t in r['tips']][:2] == ['A HUMAN. LET THEM IN', 'NOT HUMAN! PRESS SPACE'] and len(r['tips']) <= 3, r['tips'])
        check('no mistakes: streak climbs, A+, points, record saved', r['state'] == 'win' and r['seen'] == sorted(r['seen']) and r['seen'][-1] >= 3 and r['final']['grade'] == 'A+' and r['pts'] > 1000 and await pg.evaluate("JSON.parse(localStorage.getItem('dlii-best'))['1']") == r['pts'], r)
        await pg.evaluate("DBG.look(0, 0)"); await pg.screenshot(path=os.path.join(OUT, 'score_win.png'))
        q = await pg.evaluate(RUN, {'night': 1}); check('second time: no lessons', q['tips'] == [], q['tips'])
        q = await pg.evaluate(RUN, {'night': 1, 'wrong': True}); check('shutting people out: no streak left, bad grade, fewer points', q['final']['grade'] in ('C', 'D', 'F') and q['pts'] < r['pts'] * .7 and 1 in q['seen'] + [1], [q['final'], q['seen']])
        # the streak must not tell on an impostor who just got in
        q = await pg.evaluate('''() => { const g = DBG.game, o = []; for (const imp of [false, true]) { g.score.reset(); const L = []; const e = DBG.elev.setStreak; DBG.elev.setStreak = (m) => { L.push(m); e(m); }; for (let i = 0; i < 6; i++) g.score.letIn(!imp); DBG.elev.setStreak = e; o.push(L.join()); } return o; }'''); check('the display says the same for a person and an impostor', q[0] == q[1] and q[0], q)
        # the same link, the same night: on another device
        a = await pg.evaluate(RUN, {'night': 4, 'seed': 777, 'know': True}); pg2 = await page('&' + a['link'].split('?')[1]); c = await pg2.evaluate("import('./src/platform.js').then((m) => m.challenge)"); d = await pg2.evaluate(RUN, {'night': c['night'], 'seed': c['seed'], 'know': True})
        check('challenge link: same night, same people, same floors; does not unlock nights', a['who'] == d['who'] and c['beat'] == a['pts'] and await pg2.evaluate("JSON.parse(localStorage.getItem('dlii-progress') || '{\"unlocked\":1}').unlocked") == 1, [a['link'], a['pts'], d['pts']])
        for bad_link in ('&n=0&s=1&b=1', '&n=2&s=-4&b=1', '&n=2&s=5&b=<x>'):
            z = await page(bad_link); check('a broken link is ignored ' + bad_link, await z.evaluate("import('./src/platform.js').then((m) => m.challenge)") is None)
        # a phone in Spanish
        es = await page('&n=2&s=5&b=1200', viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, device_scale_factor=2, locale='es-MX', user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')
        await es.screenshot(path=os.path.join(OUT, 'es_land.png')); await es.locator('#flat').tap(); await es.wait_for_timeout(300); t = await es.inner_text('#pm'); check('Spanish: the challenge comes first', 'ACEPTAR EL RETO' in t and '1200' in t, t.replace('\n', ' | ')); await es.screenshot(path=os.path.join(OUT, 'es_reto.png'))
        await es.locator('#pm button').nth(1).tap()
        D = {'title': {'seen': True}, 'howto': {}, 'settings': {}, 'pause': {'night': 2}, 'gameover': {'night': 3, 'floor': 9, 'name': 'The Smiler', 'hint': 'Its smile kept growing past its face.', 'stats': {'saved': 3, 'blocked': 4, 'lost': 1}, 'score': {'points': 2140, 'grade': '-', 'best': 3000, 'top': 3}, 'link': 'x'}, 'win': {'night': 3, 'stats': {'saved': 5, 'blocked': 6, 'leftBehind': 1}, 'score': {'points': 4210, 'grade': 'A', 'best': 4210, 'record': True, 'top': 5}, 'link': 'x'}}
        for n, x in D.items(): await es.evaluate("([n, d]) => DBG.menu.show(n, d)", [n, x]); await es.screenshot(path=os.path.join(OUT, f'es_{n}.png'))
        r = await es.evaluate(RUN, {'night': 1}); check('lessons in Spanish', r['tips'][0][1].startswith('ES HUMANO'), r['tips'])
        r = await es.evaluate("() => { DBG.menu.hide(); DBG.setup({ id: 'butcher', t: 4, night: 2 }); DBG.nightCard.hide(); DBG.game.score.reset(); for (let i = 0; i < 5; i++) DBG.game.score.letIn(true); DBG.events.tip('NO ES HUMANO! CIERRA', 5); for (let i = 0; i < 12; i++) DBG.updateInput(1 / 60); DBG.look(0, 0); return document.getElementById('touch').innerText; }"); await es.screenshot(path=os.path.join(OUT, 'es_play.png')); check('Spanish buttons and the streak', 'CERRAR' in r and 'x3' in r, r.replace('\n', ' '))
        check('no errors', not errs, errs[:4]); print('ALL PASS' if not bad else f'FAIL: {bad}'); await b.close()
asyncio.run(main())
