import os
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 400})
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        r = await pg.evaluate('''(() => {
          const g = DBG.game; document.getElementById('menu').style.display='none'; g.start();
          const log=[];
          for (let i=0;i<60*60*12;i++){
            const before = g.passengers.map(q=>[q, q.x, q.z]);
            g.update(1/60);
            const v=g.visitor;
            if (v && v.def.kind==='monster' && v.phase==='wait' && g.state==='open') g.pressClose();
            for (const [q,x0,z0] of before) if (q.state==='leaving' && i%20===0) {
              const o=q.inst.object; const wq=new DBG.THREE.Quaternion(); o.getWorldQuaternion(wq);
              const f=new DBG.THREE.Vector3(0,0,1).applyQuaternion(wq);
              log.push([q.inst.h? 'h':'-', +q.x.toFixed(2), +q.z.toFixed(2), 'mv', +(q.x-x0).toFixed(3), +(q.z-z0).toFixed(3), 'fwd', +f.x.toFixed(2), +f.z.toFixed(2), 'rotY', +o.rotation.y.toFixed(2), o.parent===DBG.scene?'scene':'grp']);
            }
            if (log.length>40) break;
          }
          return log;
        })()''')
        for l in r: print(l)
        await b.close()
asyncio.run(main())
