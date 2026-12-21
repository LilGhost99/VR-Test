import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio, json, sys
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
mode = sys.argv[1]  # 'door' or 'scare'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 360, 'height': 480})
        logs=[]
        pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
        pg.on('console', lambda m: logs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        ids = await pg.evaluate('DBG.ids()')
        allids = [i for i,_ in ids['monsters']] + (ids['humans'] if mode=='door' else [])
        print(ids)
        for k,i in enumerate(allids):
            await pg.evaluate(f'DBG.setup({{id:"{i}",t:2}})')
            for _ in range(200):
                ph = await pg.evaluate('(DBG.step(0.25), DBG.game.visitor && DBG.game.visitor.phase)')
                if ph != 'approach': break
            if mode=='door': await pg.evaluate('DBG.step(1.6)')
            else:
                for _ in range(60):
                    st = await pg.evaluate('DBG.step(0.25)')
                    if st=='jumpscare': break
                await pg.evaluate('DBG.step(0.5)')
            await pg.screenshot(path=os.path.join(OUT, f'g_{mode}_{k:02d}.png'))
        for l in logs: print(l)
        await b.close()
asyncio.run(main())
