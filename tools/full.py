import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 640})
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        await pg.goto('http://localhost:8123/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        r = await pg.evaluate('''(() => {
          const g = DBG.game; document.getElementById('menu').style.display='none'; g.start();
          const log=[]; let last='';
          for (let i=0;i<60*60*12;i++){
            g.update(1/60);
            const v=g.visitor;
            if (v && v.def.kind==='monster' && v.phase==='wait' && g.state==='open') g.pressClose();
            const imp = g.passengers.find(p=>p.impostor && p.state==='standing');
            if (imp && imp.floors>=2 && g.state==='open' && g.doorT>=1) { // throw the impostor out
              const T=DBG.THREE, ray=new T.Raycaster(), hp=new T.Vector3(); imp.inst.h.torso.getWorldPosition(hp);
              const cp=DBG.camera.getWorldPosition(new T.Vector3()); ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true); g.tryKick(ray);
            }
            const k=g.floor+':'+g.state; if(k!==last){last=k; if(g.state==='open') log.push(g.floor+' '+(v?v.def.id:'empty'));}
            if (g.state==='win'||g.state==='gameover') break;
          }
          return {state:g.state, stats:g.stats, log, passengers:g.passengers.length};
        })()''')
        print(r)
        await pg.evaluate('DBG.renderer.render(DBG.scene, DBG.camera)')
        await pg.screenshot(path=os.path.join(OUT,'win.png'))
        print('errors:', errs[:10])
        await b.close()
asyncio.run(main())
