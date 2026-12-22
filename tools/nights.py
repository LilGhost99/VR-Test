import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
# Nights (progress.js): night 1 has no impostors / no gun, winning unlocks + saves night 2, night 2 has 1 impostor + gun.
WIN_RUN = '''(() => {
  const g = DBG.game;
  for (let i=0;i<60*60*12;i++){
    g.update(1/60);
    const v=g.visitor;
    if (v && v.def.kind==='monster' && v.phase==='wait' && g.state==='open') g.pressClose();
    if (g.state==='win'||g.state==='gameover') break;
  }
  return {state:g.state, stats:g.stats};
})()'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 800, 'height': 600})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        url = f'http://localhost:{PORT}/index.html?debug&still'
        await pg.goto(url); await pg.wait_for_function('window.DBG')
        await pg.evaluate("localStorage.clear()")
        await pg.reload(); await pg.wait_for_function('window.DBG')
        ok = True
        def check(name, cond, info=''):
            nonlocal ok
            ok = ok and bool(cond)
            print(('PASS ' if cond else 'FAIL ') + name, info)

        # ---- night 1 (empty storage -> default) ----
        r = await pg.evaluate('''(() => { const g=DBG.game; document.getElementById('menu').style.display='none'; g.start();
          return {night:g.night, features:g.features, imps:g.schedule.filter(e=>e.impostor).length, card:DBG.nightCard.visible}; })()''')
        print('night1', r)
        check('default night is 1', r['night'] == 1)
        check('night 1: no impostors scheduled', r['imps'] == 0)
        check('night 1: no gun', r['features']['gun'] is False)
        check('title card shown', r['card'])
        await pg.evaluate('DBG.step(1.2); DBG.look(0, 0)')
        await pg.screenshot(path=os.path.join(OUT, 'night1_card.png'))
        r = await pg.evaluate(WIN_RUN)
        print('night1 run', r)
        check('night 1 ends in win', r['state'] == 'win')
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('dlii-progress'))")
        print('saved', saved)
        check('night 2 unlocked + saved', saved and saved['unlocked'] >= 2 and saved['night'] == 2)
        await pg.evaluate('DBG.renderer.render(DBG.scene, DBG.camera)')
        await pg.screenshot(path=os.path.join(OUT, 'night1_win.png'))
        btns = await pg.evaluate("DBG.scene.getObjectByName('menu').visible")
        check('win menu visible', btns)

        # ---- main menu with Continue (after a reload: read back from storage) ----
        await pg.reload(); await pg.wait_for_function('window.DBG')
        await pg.evaluate("document.getElementById('menu').style.display='none'; DBG.game.toTitle(); DBG.look(0,0)")
        await pg.wait_for_timeout(300)
        await pg.evaluate('DBG.renderer.render(DBG.scene, DBG.camera)')
        await pg.screenshot(path=os.path.join(OUT, 'menu_continue.png'))

        # ---- night 2 ----
        r = await pg.evaluate('''(() => { const g=DBG.game; g.start();
          return {night:g.night, features:g.features, imps:g.schedule.filter(e=>e.impostor).map(e=>e.floor)}; })()''')
        print('night2 (continue)', r)
        check('continue -> night 2', r['night'] == 2)
        check('night 2: exactly 1 impostor', len(r['imps']) == 1)
        check('night 2: impostor not on tutorial floors, floor >= 7', all(f <= 18 and f >= 7 for f in r['imps']))
        check('night 2: gun', r['features']['gun'] is True)
        r = await pg.evaluate('({gun: DBG.gear.available("gun"), rounds: DBG.gear.rounds, inHand: DBG.gear.has("gun"), loaded: DBG.gun.live, torch: DBG.gear.available("torch")})')
        check('night 2: revolver (empty) and 3 rounds in the box, hands empty', r == {'gun': True, 'rounds': 3, 'inHand': False, 'loaded': 0, 'torch': False}, r)
        await pg.evaluate('DBG.step(1.5); DBG.look(0, 0)')
        await pg.screenshot(path=os.path.join(OUT, 'night2_card.png'))

        # ---- game over keeps the night; start({night}) works for tests ----
        r = await pg.evaluate('''(() => { const g=DBG.game; g.start({night:3});
          const a={night:g.night, imps:g.schedule.filter(e=>e.impostor).length, gun:g.features.gun};
          g.start({night:2}); return a; })()''')
        print('night3', r)
        check('night 3: 2 impostors', r['imps'] == 2 and r['night'] == 3)
        saved = await pg.evaluate("JSON.parse(localStorage.getItem('dlii-progress'))")
        check('locked night 3 not saved as current', saved['night'] == 2 and saved['unlocked'] == 2, saved)

        print('errors:', errs[:10])
        check('no errors', errs == [])
        print('ALL PASS' if ok else 'SOME FAILED')
        await b.close()
asyncio.run(main())
