import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
ids=['butcher','crawler','tall-man','spider-arms','open-face','neck-snap','twins','night-dog']
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 360, 'height': 480})
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        pg.on('console', lambda m: print('CONSOLE', m.text[:200]) if m.type=='error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        for k,i in enumerate(ids):
            kind = 'human' if i=='night-dog' else 'monster'
            await pg.evaluate(f'DBG.setup({{id:"{i}",kind:"{kind}",t:2}})')
            for _ in range(200):
                ph = await pg.evaluate('(DBG.step(0.25), DBG.game.visitor && DBG.game.visitor.phase)')
                if ph != 'approach': break
            await pg.evaluate('DBG.step(0.8)')
            r = await pg.evaluate('''(() => { const g=DBG.game; g.pressClose(); let maxz=-9, hits=0, n=0; const B=new DBG.THREE.Box3();
               for (let i=0;i<60*3.6;i++){ g.update(1/60); const v=g.visitor; if(!v) break; v.inst.object.updateMatrixWorld(true); B.setFromObject(v.inst.object);
                 if (g.doorT<0.05) maxz=Math.max(maxz,B.max.z); if(g.doorShake>0.35) n++; }
               DBG.renderer.render(DBG.scene, DBG.camera); return {state:g.state, maxz:+maxz.toFixed(3), slamFrames:n}; })()''')
            print(i, r)
            await pg.screenshot(path=os.path.join(OUT, f'sl_{k}.png'))
        await b.close()
asyncio.run(main())
