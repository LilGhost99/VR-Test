import asyncio, sys
from playwright.async_api import async_playwright
RUN = '''((kick) => {
  const g = DBG.game, T = DBG.THREE; document.getElementById('menu').style.display='none'; g.start();
  const imps = g.schedule.filter(e=>e.impostor).map(e=>e.floor+':'+e.def.id);
  const log=[]; let last='', shot=null;
  for (let i=0;i<60*60*14;i++){
    g.update(1/60);
    const v=g.visitor;
    if (v && v.def.kind==='monster' && v.phase==='wait' && g.state==='open') g.pressClose();
    const imp = g.passengers.find(p=>p.impostor && p.state==='standing');
    if (kick && imp && imp.floors>=kick && g.state==='open' && g.doorT>=1) {
      const ray = new T.Raycaster(); const hp = new T.Vector3(); imp.inst.h.torso.getWorldPosition(hp);
      DBG.camera.updateMatrixWorld(); const cp = DBG.camera.getWorldPosition(new T.Vector3());
      ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true);
      const ok=g.tryKick(ray); if(ok) log.push('KICK@'+g.floor); else if(!g._kf){g._kf=1; log.push('kickfail@'+g.floor);}
    }
    const k=g.floor+':'+g.state; if(k!==last){last=k; if(g.state==='open') log.push(g.floor+' '+(v?v.def.id+(v.impostor?'*':''):'empty'));}
    if (g.state==='win'||g.state==='gameover') break;
  }
  return {imps, state:g.state, stats:g.stats, log:log.join(' | '), menu: document.body.innerText.slice(0,0)};
})'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for kick in [0, 2]:
            pg = await b.new_page(viewport={'width': 480, 'height': 640})
            errs=[]
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
            await pg.goto('http://localhost:8123/index.html?debug&still'); await pg.wait_for_function('window.DBG')
            r = await pg.evaluate(RUN + f'({kick})')
            print('kick' if kick else 'nokick', r); print('errors:', errs[:5])
            await pg.close()
        await b.close()
asyncio.run(main())
