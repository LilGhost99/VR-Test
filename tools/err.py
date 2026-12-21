import asyncio
from playwright.async_api import async_playwright
import os
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page()
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        pg.on('console', lambda m: print('CONSOLE', m.type, m.text[:300]))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_timeout(4000)
        await b.close()
asyncio.run(main())
