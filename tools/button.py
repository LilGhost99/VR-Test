"""CLOSE dying in a power cut: it takes a few presses, says nothing about who is there, always answers in time, in VR a finger has to come off it, and it is gone with the power cut."""
import os, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); pg = await b.new_page(viewport={'width': 640, 'height': 420}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        await pg.evaluate('''() => { document.getElementById('menu').style.display = 'none'; const g = DBG.game; window.UP = () => { DBG.camera.updateMatrixWorld(); DBG.updateInput(1 / 60); g.update(1 / 60); };
          window.GO = (who, on = true) => { g.buttonDies = on; g.trouble = 'button'; g.eventsOn = false; g.start({ night: 5, dev: { night: 5, visitor: who, dark: 'all', impostor: 'none', immortal: false, ammo: true, ready: true, crew: 'off', events: 'none', length: 12 } }); let i = 0; while (!(g.dark() && g.state === 'open' && g.visitor) && i++ < 6000 && g.state !== 'gameover') UP(); return g.dark(); }; }''')
        r = await pg.evaluate('''() => { const g = DBG.game, o = { n: [] }; for (let q = 0; q < 14; q++) { if (!GO(q % 2 ? '*human' : 'crawler')) { o.no = 1; continue; } let n = 0; while (g.state === 'open' && n < 40) { g.pressClose(); n++; for (let i = 0; i < 10; i++) UP(); } o.n.push([n, g.state]); } GO('*human', false); g.pressClose(); o.off = g.state; return o; }''')
        check('between four and seven presses, person or not; never with the switch off', len(r['n']) == 14 and all(4 <= n <= 7 and s == 'closing' for n, s in r['n']) and r['off'] == 'closing', r)
        r = await pg.evaluate('''() => { const g = DBG.game, o = []; for (const who of ['crawler', 'nurse', 'phone-guy', 'rider', 'open-face', 'drunk']) { if (!GO(who)) { o.push([who, 'light']); continue; } g.dead.need = 999; let i = 0, n = 0; while (g.state === 'open' && i++ < 60 * 40) { UP(); if (i % 15 === 0 && g.state === 'open') { g.pressClose(); n++; } } o.push([who, n, g.state]); } return o; }''')
        check('whoever keeps pressing is never caught, however bad the luck', all(x[2] == 'closing' for x in r if x[1] != 'light') and len([x for x in r if x[1] != 'light']) >= 4, r)
        r = await pg.evaluate('''() => { const g = DBG.game, o = {}; GO('*human'); o.a = g.buttonGlow(0); g.pressClose(); let on = 0; for (let i = 0; i < 120; i++) { UP(); on += g.buttonGlow(0); } o.lit = on; g.toTitle(); o.dead = g.dead; o.quiet = !g.deadPress(); return o; }''')
        check('it glows until touched, then hardly; nothing left at the title', r['a'] == 1 and r['lit'] < 60 and r['dead'] is None and r['quiet'], r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
