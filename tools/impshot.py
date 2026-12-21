import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 400, 'height': 400})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        await pg.evaluate('''(()=>{const g=DBG.game; document.getElementById('menu').style.display='none'; g.start({night:3});
          g.schedule[0].impostor=true;
          for(let i=0;i<60*40;i++){ g.update(1/60); if(g.passengers.length && g.passengers[0].state==='standing' && g.state==='descending') break; }
          const p=g.passengers[0]; p.floors=3; window.P=p;
          // a normal passenger too, for contrast
          for(let i=0;i<60*3;i++) g.update(1/60);
        })()''')
        # player stands at the front, looks back at the impostor (left rear corner)
        async def shot(name, yaw, pitch=-0.05, steps=0):
            await pg.evaluate(f'''(()=>{{const g=DBG.game; for(let i=0;i<{steps};i++) g.update(1/60); DBG.look({yaw},{pitch});}})()''')
            await pg.screenshot(path=os.path.join(OUT, f'{name}.png'))
        # look away (to the right wall) -> its head should track past what a neck allows
        await pg.evaluate('DBG.look(-1.57, 0)')
        await shot('imp_a', 2.6, -0.1, 120)   # glance back at it
        await pg.evaluate('''(()=>{const h=P.inst.h; h.face.draw((g,w)=>DBG.game.wrongFace(g,w,false));})()''')
        await shot('imp_b', 2.6, -0.1, 0)
        await pg.evaluate('''(()=>{const h=P.inst.h; h.face.locked=true; h.face.draw((g,w)=>DBG.game.wrongFace(g,w,true)); h.head.rotation.z=0.35; })()''')
        await shot('imp_c', 2.6, -0.1, 0)
        print(await pg.evaluate('({hy:P.inst.h.head.rotation.y, x:P.x, z:P.z, f:P.fear, frozen:P.inst.h.face.frozen})'), errs)
        await b.close()
asyncio.run(main())
