"""A tour in a real WebXR session on an emulated Quest 3: vrtour.py out.png scene... (scenes: tools/vr/*.txt, steps separated by ---; HEAD, HAND, BTN, CAB, EV are there).
Needs iwer like stance.py. `soak` plays all seven nights twice and prints any error."""
import asyncio,sys,os,re
HERE=os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
from PIL import Image
IW=open(os.environ.get('IWER', '/tmp/w/iw/node_modules/iwer/build/iwer.min.js')).read()
INIT=IW+""";(()=>{const d=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:false});d.installRuntime({forceInstall:true});window.XD=d;d.position.set(0,1.62,.3);
window.Q=(y,p=0,r=0)=>{const a=Math.sin(y/2),b=Math.cos(y/2),c=Math.sin(p/2),e=Math.cos(p/2);return [b*c,a*e,-a*c,b*e]};
window.HEAD=(x,y,z,yaw=0,pitch=0)=>{d.position.set(x,y,z);d.quaternion.set(...Q(yaw,pitch))};
window.HAND=(s,x,y,z,yaw=0,pitch=0)=>{const c=d.controllers[s];c.position.set(x,y,z);c.quaternion.set(...Q(yaw,pitch))};
window.BTN=(s,b,v)=>d.controllers[s].updateButtonValue(b,v);})()"""
CAB="""(ids,night=5)=>{const g=DBG.game;DBG.menu.hide();if(!window.WENT){window.WENT=1;g.start({night})}DBG.camera.parent.position.set(0,0,0);DBG.camera.parent.rotation.set(0,0,0);g.eventsOn=false;DBG.setup({id:'none',kind:'human',night,t:0});g.features={...g.features,crew:'all'};g.schedule=[];g.clearVisitor();DBG.crew.on=true;for(const id of ids){g.spawnVisitor(DBG.HUMANS.find(h=>h.id===id),77+ids.indexOf(id)*13);const v=g.visitor;v.z=-.95;g.boardPassenger(v);for(let i=0;i<200;i++){g.setState('open');g.stateT=0;g.autoCloseAt=null;g.doorT=g.doorTarget=1;DBG.camera.updateMatrixWorld();g.update(1/60)}}for(const p of g.passengers)if(p.crew){p.crew.tellIn=0;p.crew.dest=1}g.schedule=[{floor:12,to:10,kind:'empty',theme:'apartment',seed:5},...[10,9,7,5].map(f=>({floor:f,to:f-1,kind:'human',def:DBG.HUMANS[0],theme:'hotel',seed:f}))];g.floor=12;g.toFloor=10;g.setState('closing');g.doorTarget=0;for(let i=0;i<120;i++)g.update(1/60);DBG.crew.hush()}"""
async def main():
    out=sys.argv[1]; names=sys.argv[2:]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); errs=[]
        pg=await b.new_page(viewport={'width':760,'height':760}); pg.on('pageerror',lambda e:errs.append(str(e)[:300])); pg.on('console',lambda m:errs.append(m.text[:200]) if m.type=='error' and 'ERR_' not in m.text and '404' not in m.text else None)
        await pg.add_init_script(INIT+";localStorage.setItem('dlii-settings',JSON.stringify({body:{done:true}}));localStorage.setItem('dlii-arrived','1')")
        await pg.goto('http://localhost:8123/index.html?debug&hub'+os.environ.get('Q','')); await pg.wait_for_function('window.DBG',timeout=60000); await pg.click('#vr'); await pg.wait_for_timeout(3500); ims=[]
        ev=pg.evaluate; await ev("()=>{window.CAB="+CAB+"}")
        await ev("()=>{window.MKEV="+('()=>{('+re.search(r"HELP = r'''(.*?)'''",open(HERE+'/events.py').read(),re.S).group(1).strip()+')();('+re.search(r"\nHELP = r'''(.*?)'''",open(HERE+'/cable.py').read(),re.S).group(1).strip()+')()}')+"}")
        async def shot(ms=900): await pg.wait_for_timeout(ms); await pg.screenshot(path='/tmp/_v.png'); ims.append(Image.open('/tmp/_v.png').convert('RGB').resize((560,560)))
        await ev("()=>{HAND('left',-.22,1.15,-.05,0,.3);HAND('right',.22,1.15,-.05,0,.3)}")
        for n in names:
            src=open(HERE+'/vr/'+n+'.txt').read().strip().split('\n---\n')
            for s in src:
                try: r=await ev("(async()=>{"+s+"})()"); print(n,r) if r is not None else 0
                except Exception as e: print('ERR',n,str(e)[:300])
                await shot()
        cols=min(4,len(ims)); S=Image.new('RGB',(560*cols,560*((len(ims)+cols-1)//cols)))
        for i,q in enumerate(ims): S.paste(q,(560*(i%cols),560*(i//cols)))
        S.save(out); print(S.size,errs[:6]); await b.close()
asyncio.run(main())
