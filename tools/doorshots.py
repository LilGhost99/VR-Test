"""Door attack + jumpscare frames for the engine side (DOOR agent).

  PORT=8144 python3 doorshots.py PREFIX [ids...]
Writes out/PREFIX_atk_<id>.png (2.4 s after the door shut in its face, rejected while waiting),
out/PREFIX_rush_<id>_<k>.png (rejected far away: frames of it coming at the door)
and out/PREFIX_js_<id>_<k>.png (jumpscare strip, lights/lunge/freeze/shake), then a strip
out/PREFIX_js_strip.png per run if PIL is available.
"""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
pre = sys.argv[1] if len(sys.argv) > 1 else 'ds'
ids = sys.argv[2:] or ['butcher', 'crawler', 'smiler']
JS_T = [0.03, 0.12, 0.2, 0.32, 0.5, 0.8, 1.2]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 480})
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        for vid in ids:
            # door attack (rejected while waiting)
            await pg.evaluate(f'DBG.setup({{id:"{vid}",kind:"monster",t:0}})')
            await pg.evaluate('''(() => { const g = DBG.game; for (let i = 0; i < 60 * 40; i++) { const v = g.visitor; if (v.phase === 'wait' && v.phaseT > 0.5) break; g.update(1/60); }
              g.pressClose(); for (let i = 0; i < 60 * 2.4; i++) g.update(1/60); DBG.look(0, 0.05); })()''')
            await pg.screenshot(path=os.path.join(OUT, f'{pre}_atk_{vid}.png'))
            # rejected far away: it comes for the door
            await pg.evaluate(f'DBG.setup({{id:"{vid}",kind:"monster",t:0}})')
            await pg.evaluate('''(() => { const g = DBG.game; for (let i = 0; i < 60 * 40; i++) { if (g.visitor.z >= -12) break; g.update(1/60); } g.pressClose(); })()''')
            for k, dt in enumerate([0.9, 0.9, 0.9, 0.9]):
                await pg.evaluate(f'(() => {{ const g = DBG.game; for (let i = 0; i < 60 * {dt}; i++) g.update(1/60); DBG.look(0, 0.02); }})()')
                await pg.screenshot(path=os.path.join(OUT, f'{pre}_rush_{vid}_{k}.png'))
            # jumpscare: let it in
            await pg.evaluate(f'DBG.setup({{id:"{vid}",kind:"monster",t:0}})')
            await pg.evaluate('''(() => { const g = DBG.game; DBG.look(0, 0); for (let i = 0; i < 60 * 60 && g.state !== 'jumpscare'; i++) { DBG.camera.updateMatrixWorld(); g.update(1/60); } })()''')
            last = 0
            for k, t in enumerate(JS_T):
                await pg.evaluate(f'(() => {{ const g = DBG.game; while (g.scare && g.scare.t < {t}) {{ DBG.camera.updateMatrixWorld(); g.update(1/60); }} DBG.renderer.render(DBG.scene, DBG.camera); }})()')
                await pg.screenshot(path=os.path.join(OUT, f'{pre}_js_{vid}_{k}.png'))
            print(vid, await pg.evaluate('DBG.game.state'))
        await b.close()
    try:
        from PIL import Image, ImageDraw
        for vid in ids:
            fr = [Image.open(os.path.join(OUT, f'{pre}_js_{vid}_{k}.png')).resize((200, 200)) for k in range(len(JS_T))]
            s = Image.new('RGB', (200 * len(fr), 220), (10, 10, 10)); d = ImageDraw.Draw(s)
            for k, im in enumerate(fr): s.paste(im, (200 * k, 20)); d.text((200 * k + 4, 4), f'{vid} t={JS_T[k]}', fill=(230, 230, 230))
            s.save(os.path.join(OUT, f'{pre}_js_strip_{vid}.png'))
    except ImportError:
        pass
asyncio.run(main())
