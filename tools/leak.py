import os
import asyncio
from playwright.async_api import async_playwright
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
        # bodies: shoot a passenger, drag it out, close the doors (it must be freed completely)
        r = await pg.evaluate('''(()=>{ const out=[]; const R=DBG.renderer, g=DBG.game, T=DBG.THREE;
          g.features = { ...g.features, gun: true }; // night 1 (the default) has no gun: shoot() would return null and nothing would be tested
          for(let k=0;k<6;k++){ DBG.setup({kind:'human', id:['commuter','nurse','worker'][k%3], theme:['hotel','utility'][k%2], floor: 2+(k%2), t:2});
            for (let i=0;i<60*25 && !g.passengers.some(p=>p.state==='standing');i++) g.update(1/60);
            const p=g.passengers[0]; const hp=new T.Vector3(); p.inst.h.torso.getWorldPosition(hp); DBG.camera.updateMatrixWorld();
            const cp=DBG.camera.getWorldPosition(new T.Vector3()); const ray=new T.Raycaster(); ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true);
            const res=g.shoot(ray); for(let i=0;i<120;i++) g.update(1/60);
            g.setState('open'); g.doorTarget=1; g.doorT=1; g.autoCloseAt=null; g.dragOut(g.bodies[0]);
            for(let i=0;i<60*5;i++) g.update(1/60);
            const wasOut = g.bodies.length && g.bodies[0].out;
            g.setState('closing'); g.doorTarget=0; for(let i=0;i<60*2;i++) g.update(1/60);
            g.clearVisitor(); R.render(DBG.scene,DBG.camera);
            out.push(res+' out:'+wasOut+' left:'+g.bodies.length+' geo:'+R.info.memory.geometries+' tex:'+R.info.memory.textures); }
          return out; })()''')
        print('bodies:', r)
        # night 4: dark floors with the flashlight on, and the feature switched off and on again
        r = await pg.evaluate('''(()=>{ const out=[]; const R=DBG.renderer, g=DBG.game;
          for(let k=0;k<8;k++){ DBG.setup({kind:'human', id:'nurse', theme:['hotel','utility'][k%2], floor:2+(k%2), night:4, dark:true, torch:true, t:14}); g.clearVisitor(); R.render(DBG.scene,DBG.camera);
            const a=R.info.memory.geometries+'/'+R.info.memory.textures; DBG.setup({kind:'none', night:3, theme:'hotel', floor:9, t:1}); g.clearVisitor(); R.render(DBG.scene,DBG.camera); out.push(a+' -> '+R.info.memory.geometries+'/'+R.info.memory.textures+' prog:'+R.info.programs.length); }
          return out; })()''')
        print('night 4 on/off (geo/tex):', r)
        await b.close()
asyncio.run(main())
