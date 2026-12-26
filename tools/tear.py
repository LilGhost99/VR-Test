"""Something dressed as a person that nobody noticed (src/disguise.js tear): in the doorway the disguise comes off, the light goes, it is back in the hall as what it is and comes. Shut the door in time, or the page says what gave the DISGUISE away. Every monster."""
import os, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        pg = await b.new_page(viewport={'width': 800, 'height': 460}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000)
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        r = await pg.evaluate("""() => { const g = DBG.game, D = DBG.disguise, mr = Math.random, out = [], T = DBG.THREE; g.eventsOn = false; D.on = true; D.force = true; D.tell = 'feet'; const step = () => { DBG.camera.updateMatrixWorld(true); g.update(1 / 60); };
          for (const id of ['crawler', 'smiler', 'backwards', 'tall-man', 'spider-arms', 'open-face', 'butcher', 'neck-snap', 'rider', 'hollow', 'twins', 'backknees', 'floater', 'stare']) for (const shut of [false, true]) {
            Math.random = () => 0.45 + mr() * 0.5; DBG.menu.hide(); g.start({ night: 2, dev: { night: 2, visitor: id, dark: 'none', impostor: 'none', immortal: false, ammo: true, ready: true, crew: 'off', events: 'none', length: 5 } }); let i = 0; while (i++ < 6000 && !(g.visitor && g.visitor.torn > 0)) step(); const v = g.visitor; i = 0; while (i++ < 200 && !v.unmasked) step(); const back = v.z, at = v.inst.object.position.z, wp = new T.Vector3(); let secs = 0, jump = 0, was = v.z;
            if (shut) { for (let k = 0; k < 20; k++) step(); g.pressClose(); } i = 0; while (i++ < 900 && g.state === 'open') { step(); secs += 1 / 60; jump = Math.max(jump, Math.abs(v.z - was)); was = v.z; } if (shut) { for (let k = 0; k < 60; k++) step(); out.push([id, 'shut', g.state, v.phase]); } else { while (i++ < 2000 && g.state !== 'gameover') step(); const t = document.getElementById('menu') ? '' : ''; out.push([id, 'in', g.state, +back.toFixed(1), +at.toFixed(1), +secs.toFixed(2), +jump.toFixed(2), v.worn]); } }
          Math.random = mr; return out; }""")
        for x in r: check(f'{x[0]} {x[1]}', (x[2] == 'gameover' and x[3] < -3 and x[4] < -2.5 and .6 < x[5] < 1.6 and x[6] < .1 and 'backwards' in x[7]) if x[1] == 'in' else (x[2] in ('closing', 'descending') and x[3] == 'rejected'), x)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
