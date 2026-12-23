"""Orders on screen: nights 1-3 as always; from night 4 none, except five events the first time ever, and whatever somebody says."""
import os, re, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = os.environ.get('PORT', '8123')
HELP = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 320, 'height': 240}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000); await pg.evaluate(HELP)
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        await pg.evaluate("""() => { const { g, E, T } = EV; let plate = null; DBG.scene.traverse((o) => { if (o.renderOrder === 1400) plate = o; }); window.PL = plate;
          // seconds of text on screen during one event of a night. The player does nothing for a while, then what is sensible
          window.TXT = (k, night, secs = 16) => { DBG.menu.hide(); g.eventsOn = true; g.seed = 501; g.start({ night, dev: { night, visitor: ['door', 'bounce', 'panic', 'loop'].includes(k) ? '*monster' : null, dark: 'none', impostor: 'none', immortal: true, ammo: true, ready: true, crew: 'off', events: k, length: 20 } });
            let i = 0; while (E.active !== k && i++ < 60 * 200) { EV.step(); if (g.state === 'open' && !E.active && g.stateT > 1.2) g.pressClose(); } if (E.active !== k) return null; let on = 0, n = 0; while (E.active === k && n++ < secs * 60) { EV.step(); if (PL.visible) on++; if (n > 400 && g.state === 'open') g.pressClose(); } return +(on / 60).toFixed(1); }; }""")
        ev = lambda js: pg.evaluate('(() => { const { g, E } = EV; ' + js + ' })()')
        r = await ev("localStorage.removeItem('dlii-told'); const o = {}; for (const k of ['door', 'roof', 'fuse']) o[k] = TXT(k, 3); return [o, localStorage.getItem('dlii-told')];")
        check('nights 1-3: told what to do', all(v and v > .5 for v in r[0].values()), r)
        first = await ev("localStorage.removeItem('dlii-told'); const o = {}; for (const k of ['roof', 'fuse', 'cable', 'behind', 'still']) o[k] = TXT(k, 6); return o;")
        check('night 6, the first time ever: the five that cannot be guessed say so', all(v and v > .3 for v in first.values()), first)
        r = await ev("const o = {}; for (const k of ['roof', 'fuse', 'cable', 'behind', 'still', 'door', 'bounce', 'panic']) o[k] = TXT(k, 6); return o;")
        check('after that, not a word', all(v == 0 for v in r.values()), r)
        r = await ev("const o = {}; for (const k of ['phone', 'cuatas']) o[k] = TXT(k, 6, 5); return o;")
        check('the sisters still speak', r['cuatas'] and r['cuatas'] > .5, r)
        r = await ev("E.stop(); const o = []; for (const n of [3, 4]) { g.night = n; o.push(E.tip('X', 1), E.tip('Y', 1, true)); } return o;")
        check('tips: until night 3; what you read on a found thing, always', r == [True, True, False, True], r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
