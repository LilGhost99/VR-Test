import os, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
# Pacing: stops per night, skipped storeys, impostors early enough, smooth ride past them, length of a whole night.
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 400}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        r = await pg.evaluate('''() => { const g = DBG.game, o = {}; for (const n of [1, 2, 3, 4, 5, 6, 7]) { const q = { stops: new Set(), drops: {}, bad: [], imp: [99, 0], humans: [99, 0] };
          for (let s = 1; s <= 80; s++) { g.seed = s * 7919; g.start({ night: n }); const c = g.schedule; q.stops.add(c.length);
            c.forEach((e, i) => { const d = e.floor - e.to; q.drops[d] = (q.drops[d] || 0) + 1; if (d < 1 || d > 3 || (c[i + 1] ? c[i + 1].floor : 1) !== e.to) q.bad.push([s, i]); });
            if (c[0].floor !== 20 || (n === 1 && (c[0].kind !== 'human' || c[1].kind !== 'monster' || !['crawler', 'butcher', 'tall-man', 'backwards'].includes(c[1].def.id)))) q.bad.push(['start', s]);
            const im = c.map((e, i) => e.impostor ? i : -1).filter(i => i >= 0); if (im.some(i => i < 2 || i > c.length - 5)) q.bad.push(['imp', s, im]);
            const mm = (a, v) => { a[0] = Math.min(a[0], v); a[1] = Math.max(a[1], v); }; mm(q.imp, im.length); mm(q.humans, c.filter(e => e.kind === 'human').length); }
          q.stops = [...q.stops]; o[n] = q; } return o; }''')
        for n, st, im in ((1, 7, 0), (2, 9, 1), (3, 11, 2), (4, 13, 2), (5, 14, 2), (6, 15, 2), (7, 15, 2)):
            q = r[str(n)]; check(f'night {n}: {st} stops, chained floors, {im} impostor(s) early enough', q['stops'] == [st] and not q['bad'] and q['imp'] == [im, im] and q['humans'][0] >= 3, q)
        r = await pg.evaluate('''() => { const g = DBG.game, o = { max: 0, shown: [], builds: [] }; g.seed = 5; g.start({ night: 1 }); DBG.gear.ready();
          let last = null, st = ''; const lens = []; for (let i = 0; i < 60 * 240; i++) { const t0 = performance.now(), was = g.state; g.update(1 / 60); if (was !== 'descending' && g.state === 'descending') o.builds.push([g.drops, Math.round(performance.now() - t0)]);
            if (g.state === 'descending') { if (last !== null && g.travel > last) o.max = Math.max(o.max, (g.travel - last) * 60); last = g.travel; const c = g.activeCorridor(); if (Math.abs(c.group.position.y) > 1.9) o.gap = [g.travel, c.group.position.y]; } else last = null;
            if (g.visitor && g.visitor.def.kind === 'monster' && g.state === 'open') g.pressClose(); if (g.state === 'win') { o.t = Math.round(i / 60); break; } } o.left = g.shaft.length; o.state = g.state; return o; }''')
        check('a whole ride: wins, always a lit storey at the windows, nothing left behind', r['state'] == 'win' and r['left'] == 0 and 'gap' not in r and r['max'] < 3.2, r)
        r = await pg.evaluate('''() => { const g = DBG.game, o = {}; for (const n of [1, 2, 3, 4]) { const L = []; for (let s = 1; s <= 3; s++) { g.seed = s * 991; g.start({ night: n }); DBG.gear.ready(); let t = 0; for (; t < 60 * 900; t++) { g.update(1 / 60); const v = g.visitor; if (v && v.def.kind === 'monster' && g.state === 'open' && v.z > -5) g.pressClose();
            const im = g.passengers.find(p => p.impostor); if (im) { g.passengers.splice(g.passengers.indexOf(im), 1); im.inst.object.removeFromParent(); } if (g.state === 'win' || g.state === 'gameover') break; } L.push(g.state + ' ' + (t / 3600).toFixed(1)); } o[n] = L; } return o; }''')
        print('minutes per night (closing at 5 m):', r)
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
