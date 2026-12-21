import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 400})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1500)
        for i,(th,fl) in enumerate([('apartment',12),('utility',11),('hotel',10),('hospital',9),('office',8),('apartment',1)]):
            r = await pg.evaluate(f'''(()=>{{ DBG.setup({{kind:"none",theme:"{th}",floor:{fl},t:4}}); DBG.game.clearVisitor();
              DBG.scene.traverse(o=>{{ if(o.renderOrder>=999) o.visible=false }});
              DBG.renderer.info.autoReset=false; DBG.renderer.info.reset(); DBG.renderer.render(DBG.scene,DBG.camera);
              return [DBG.renderer.info.render.calls, DBG.renderer.info.memory.textures, DBG.renderer.info.memory.geometries]; }})()''')
            print(th if fl!=1 else 'patio', 'calls,tex,geo =', r)
            await pg.screenshot(path=os.path.join(OUT, f'pf_{i}.png'))
        # memory growth over repeated floors
        r = await pg.evaluate('''(()=>{ const out=[]; for(let k=0;k<12;k++){ DBG.setup({id: k%2? 'butcher':'night-dog', kind: k%2?'monster':'human', theme:['hotel','utility','office'][k%3], t:6}); out.push(DBG.renderer.info.memory.textures+'/'+DBG.renderer.info.memory.geometries); } return out; })()''')
        print('tex/geo over 12 floors:', r)
        print('errors', errs[:5])
        await b.close()
asyncio.run(main())
