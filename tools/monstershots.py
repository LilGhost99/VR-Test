# Every monster waiting at the door, attacking the closed door and in the jumpscare, in one sheet:
#   python3 monstershots.py out/x.png [ids...]   (humans too if named). Env: SZ = frame width (default 200).
import os, sys, asyncio, io
from PIL import Image, ImageDraw
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123'); SZ = int(os.environ.get('SZ', '200'))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 300, 'height': 330}); logs = []
        pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
        pg.on('console', lambda m: logs.append(m.text[:200]) if m.type=='error' and '404' not in m.text and 'ERR_' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=30000); await pg.wait_for_timeout(1200)
        ids = sys.argv[2:] or [i for i, _ in (await pg.evaluate('DBG.ids()'))['monsters']]
        await pg.evaluate("DBG.scene.traverse(o=>{ if(o.renderOrder>=999) o.visible=false })")
        cols = []
        async def grab(): return Image.open(io.BytesIO(await pg.screenshot())).convert('RGB').resize((SZ, int(SZ * 1.1)), Image.LANCZOS)
        run = '''(async (a)=>{ const g=DBG.game, i=a.id; const mk=Math.random; let s=12345; Math.random=()=>{ s=(s*16807)%2147483647; return s/2147483647; };
          const wait=()=>{ DBG.setup({id:i,t:2,theme:'apartment'}); for(let k=0;k<200;k++){ DBG.step(0.25); if(!g.visitor||g.visitor.phase!=='approach') break; } DBG.step(0.7); };
          wait();
          if(a.m==='attack'){ g.pressClose ? g.pressClose() : g.close && g.close(); for(let k=0;k<10;k++) DBG.step(0.25); }
          if(a.m==='scare'){ for(let k=0;k<80;k++){ if(DBG.step(0.2)==='jumpscare') break; } DBG.step(a.t||0.7); }
          Math.random=mk; return g.state; })'''
        for i in ids:
            fr = []
            for m in ('wait', 'attack', 'scare'):
                st = await pg.evaluate(run, {'id': i, 'm': m}); fr.append(await grab())
            cols.append((i, fr)); print(i, st, flush=True)
        n = min(8, len(cols)); rows = -(-len(cols) // n); H = int(SZ * 1.1)
        im = Image.new('RGB', (n * SZ, rows * (H * 3 + 16)), (24, 24, 22)); d = ImageDraw.Draw(im)
        for k, (i, fr) in enumerate(cols):
            x, y = (k % n) * SZ, (k // n) * (H * 3 + 16); d.text((x + 4, y + 2), i, fill=(220, 215, 195))
            for r, f in enumerate(fr): im.paste(f, (x, y + 16 + r * H))
        im.save(sys.argv[1]); print('errors:', logs[:5]); await b.close()
asyncio.run(main())
