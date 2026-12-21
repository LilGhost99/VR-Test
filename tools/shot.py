import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
# usage: python3 shot.py OUTPREFIX 'JSON list of setup dicts' [port]
import sys, json, asyncio
from playwright.async_api import async_playwright
out = sys.argv[1]; setups = json.loads(sys.argv[2]); port = sys.argv[3] if len(sys.argv) > 3 else os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 640, 'height': 800})
        logs = []
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
        for i, s in enumerate(setups):
            await pg.goto(f'http://localhost:{port}/index.html?debug&still', wait_until='load')
            await pg.wait_for_function('window.DBG', timeout=15000)
            r = await pg.evaluate(f'DBG.setup({json.dumps(s)})')
            await pg.screenshot(path=f'{out}{i}.png')
            print(i, s, r)
        for l in logs[:30]: print(l)
        await b.close()
asyncio.run(main())
