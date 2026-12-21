import asyncio
from playwright.async_api import async_playwright
import os
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 320, 'height': 240})
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(800)
        r = await pg.evaluate('''(()=>{ const out=[]; const R=DBG.renderer;
          const seen = new Set(); 
          for(let k=0;k<8;k++){ DBG.setup({kind:'none', theme:['hotel','utility'][k%2], floor: 2+(k%2), t:3}); DBG.game.clearVisitor(); R.render(DBG.scene,DBG.camera);
            const geos=new Set(); DBG.scene.traverse(o=>{ if(o.geometry) geos.add(o.geometry); });
            out.push(R.info.memory.geometries+' live:'+geos.size); }
          return out; })()''')
        print(r)
        await b.close()
asyncio.run(main())
