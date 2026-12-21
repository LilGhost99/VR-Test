# Contact sheet of people: python3 people.py out/x.png 'views=front,side,face&cell=150'  (query: see debug/sheet.html). Prints {id: [draw calls, triangles]}.
import os, sys, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1700, 'height': 1000})
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        pg.on('console', lambda m: print('CONSOLE', m.text[:300]) if m.type=='error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/debug/sheet.html?' + sys.argv[2]); await pg.wait_for_function('window.DONE || window.FAIL', timeout=60000)
        el = await pg.query_selector('canvas'); await el.screenshot(path=sys.argv[1])
        print(await pg.evaluate('JSON.stringify(INFO)'))
        await b.close()
asyncio.run(main())
