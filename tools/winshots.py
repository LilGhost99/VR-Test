"""Door-window coverage: every monster attacking the shut doors, seen from the player's position.

  PORT=8123 python3 winshots.py PREFIX [ids...]
Rejected while waiting, then a frame at each time of T (seconds after CLOSE). Math.random is seeded, so two runs
of the same code match. Writes out/PREFIX_<id>.png, one strip per monster (cropped to the doors).
"""
import os, sys, io, asyncio
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
pre = sys.argv[1] if len(sys.argv) > 1 else 'win'
T = [float(x) for x in os.environ.get('T', '0.9,1.4,1.9,2.4,2.9,3.4,3.9').split(',')]
SZ = int(os.environ.get('SZ', '240'))
SEED = 'let __s=7; Math.random=()=>{__s=(__s*16807)%2147483647;return __s/2147483647}'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 480})
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        await pg.set_viewport_size({"width": 2 * SZ, "height": 2 * SZ}); await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        ids = sys.argv[2:] or await pg.evaluate('DBG.MONSTERS.map(m => m.id)')
        for vid in ids:
            await pg.evaluate('() => { ' + SEED + ' }')
            await pg.evaluate(f'DBG.setup({{id:"{vid}",kind:"monster",t:0}})')
            await pg.evaluate('''(() => { const g = DBG.game; for (let i = 0; i < 2400; i++) { const v = g.visitor; if (v.phase === 'wait' && v.phaseT > 0.5) break; g.update(1/60); } g.pressClose(); })()'''.replace('(() => {', '(() => { DBG.elev.clearDecals(); DBG.gun.root.scale.setScalar(1e-4);', 1))
            s = Image.new('RGB', (SZ * len(T), SZ + 16), (10, 10, 10)); d = ImageDraw.Draw(s); last = 0
            for k, t in enumerate(T):
                await pg.evaluate(f'(() => {{ for (let i = 0; i < {round((t - last) * 60)}; i++) DBG.game.update(1/60); DBG.look(0, 0); }})()'); last = t
                im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB')
                s.paste(im.crop((SZ // 3, 7 * SZ // 24, 41 * SZ // 24, 5 * SZ // 3)).resize((SZ, SZ), Image.NEAREST), (SZ * k, 16)); d.text((SZ * k + 4, 2), f'{vid} t={t} {await pg.evaluate("DBG.game.state")}', fill=(230, 230, 230))
            s.save(os.path.join(OUT, f'{pre}_{vid}.png')); print(vid)
        await b.close()
asyncio.run(main())
