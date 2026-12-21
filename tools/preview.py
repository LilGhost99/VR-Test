import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
# usage: python3 preview.py OUT.png 'query string'   e.g. 'n=5&seed=3&view=front'
import sys, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1024, 'height': 640})
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        pg.on('console', lambda m: print('CONSOLE', m.text[:200]) if m.type=='error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/debug/preview.html?' + sys.argv[2]); await pg.wait_for_function('window.DONE', timeout=20000)
        el = await pg.query_selector('canvas'); await el.screenshot(path=sys.argv[1])
        await b.close()
asyncio.run(main())
