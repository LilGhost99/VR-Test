import os
import asyncio, sys
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
RUN = '''((mode) => {  // mode: 'nokick' | 'shoot+drag' | 'shoot-only'
  const g = DBG.game, T = DBG.THREE; document.getElementById('menu').style.display='none'; g.start({night: 2}); DBG.gear.ready(); // take the revolver out of the box and load it
  const imps = g.schedule.filter(e=>e.impostor).map(e=>e.floor+':'+e.def.id);
  const log=[]; let last='', rose=false;
  for (let i=0;i<60*60*14;i++){
    g.update(1/60);
    const v=g.visitor;
    if (v && v.def.kind==='monster' && v.phase==='wait' && g.state==='open') g.pressClose();
    const imp = g.passengers.find(p=>p.impostor && p.state==='standing');
    if (mode!=='nokick' && imp && imp.floors>=2 && g.state==='open' && g.doorT>=1) {
      const ray = new T.Raycaster(); const hp = new T.Vector3(); imp.inst.h.torso.getWorldPosition(hp);
      DBG.camera.updateMatrixWorld(); const cp = DBG.camera.getWorldPosition(new T.Vector3());
      ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true);
      log.push('SHOT@'+g.floor+':'+g.shoot(ray));
    }
    const body = g.bodies.find(b=>b.rd && b.rd.mode==='sim' && !b.out && b.t>1.5 && !(b.rd.slideT>0));
    if (mode==='shoot+drag' && body && g.state==='open' && g.doorT>=1 && !g.grabs.size) { g.dragOut(body); log.push('DRAG@'+g.floor); }
    if (!rose && g.bodies.some(b=>b.rd && b.rd.mode==='rise')) { rose=true; log.push('RISES@'+g.floor+'/'+g.state); }
    const k=g.floor+':'+g.state; if(k!==last){last=k; if(g.state==='open') log.push(g.floor+' '+(v?v.def.id+(v.impostor?'*':''):'empty'));}
    if (g.state==='win'||g.state==='gameover') break;
  }
  const scare = g.scare || null;
  return {imps, state:g.state, stats:g.stats, ammo:DBG.gear.total, bodies:g.bodies.length, log:log.join(' | ')};
})'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for mode in ['nokick', 'shoot+drag', 'shoot-only']:
            pg = await b.new_page(viewport={'width': 480, 'height': 640})
            errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
            r = await pg.evaluate(RUN + f'("{mode}")')
            print(mode, '->', r['state'], r); print('errors:', errs[:5])
            await pg.close()
        await b.close()
asyncio.run(main())
