import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
# Renders the pistol in the VR hand, and a shot passenger falling, at rest, and dragged out through the doors.
# usage: PORT=8131 python3 tools/ragdoll.py [human-id]
import asyncio, sys, json
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
WHO = sys.argv[1] if len(sys.argv) > 1 else 'commuter'
HELPERS = '''
window.RD = {
  cam: new DBG.THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.02, 60),
  view(pos, at, hideGun = true) { const T = DBG.THREE; this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
    this.cam.position.set(...pos); this.cam.lookAt(new T.Vector3(...at));
    const gv = DBG.gun.root.visible; if (hideGun) DBG.gun.root.visible = false;
    DBG.scene.updateMatrixWorld(true); DBG.renderer.render(DBG.scene, this.cam); DBG.gun.root.visible = gv; },
  step(t) { const s = 1 / 60; for (let i = 0; i < t / s; i++) { DBG.camera.updateMatrixWorld(); DBG.game.update(s); } },
  aimAt(obj) { const T = DBG.THREE, g = DBG.game; const hp = new T.Vector3(); obj.getWorldPosition(hp);
    DBG.camera.updateMatrixWorld(); const cp = DBG.camera.getWorldPosition(new T.Vector3());
    const ray = new T.Raycaster(); ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true); return ray; },
  /** lowest point of any mesh of the body, and the longest limb stretch vs rest */
  check(b) { const T = DBG.THREE, B = new T.Box3(); b.inst.object.updateMatrixWorld(true); B.setFromObject(b.inst.object);
    let worst = 0; for (const c of b.rd.cons) if (c.type === 'eq') { const d = b.rd.particles[c.a].p.distanceTo(b.rd.particles[c.b].p); worst = Math.max(worst, Math.abs(d - c.rest) / c.rest); }
    const ps = b.rd.particles.map(p => +(p.p.y - p.r).toFixed(3)); return { minY: +(new T.Box3().setFromObject(b.inst.object, true)).min.y.toFixed(3), stretch: +worst.toFixed(3), minParticle: Math.min(...ps), sleeping: b.rd.sleeping, centre: b.rd.center().toArray().map(v => +v.toFixed(2)), out: b.out }; },
};
'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 640, 'height': 640})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        await pg.wait_for_timeout(800)
        await pg.evaluate(HELPERS)
        await pg.evaluate('DBG.game.night = 2; DBG.game.features = Object.assign({}, DBG.game.features, { gun: true })')  # gun unlocks on night 2
        # 1) pistol in the right VR hand (fake controller in front of the camera)
        await pg.evaluate('''(async () => {
          const T = DBG.THREE, H = await import('./src/hands.js');
          DBG.setup({ kind: 'none', floor: 9, theme: 'office', t: 1 }); DBG.game.clearVisitor();
          const ctrl = new T.Group(); DBG.scene.add(ctrl); window.CTRL = ctrl;
          const hand = DBG.hands._build('right'); ctrl.add(hand.root); hand.pose(0.1, 0, false, true);
          const g = DBG.gun.root; g.removeFromParent(); ctrl.add(g); g.position.copy(H.GUN_OFFSET); g.rotation.set(0, 0, 0); g.visible = true;
          DBG.gun.setAmmo(3);
          ctrl.position.set(0.12, 1.25, -0.1); ctrl.rotation.set(0.05, 0.15, 0); window.HAND = hand;
        })()''')
        views = {'gun_eye': ([0.02, 1.5, 0.3], [0.1, 1.24, -0.25]), 'gun_side': ([0.55, 1.3, -0.12], [0.12, 1.24, -0.12]),
                 'gun_left': ([-0.35, 1.3, -0.12], [0.12, 1.24, -0.12]), 'gun_below': ([0.25, 1.0, 0.15], [0.12, 1.24, -0.1])}
        for k, (pos, at) in views.items():
            await pg.evaluate(f'RD.view({json.dumps(pos)}, {json.dumps(at)}, false)')
            await pg.screenshot(path=os.path.join(OUT, f'rd_{k}.png'))
        # firing frame
        await pg.evaluate('''(() => { HAND.pose(1, 0, false, true); DBG.gun.fire(); DBG.gun.update(0.016); RD.view([0.02, 1.5, 0.3], [0.1, 1.24, -0.25], false); })()''')
        await pg.screenshot(path=os.path.join(OUT, 'rd_gun_fire.png'))
        await pg.evaluate('(() => { CTRL.removeFromParent(); DBG.gun.update(1); })()')
        # 2) a passenger boards, gets shot
        r = await pg.evaluate(f'''(() => {{
          const g = DBG.game; DBG.setup({{ id: '{WHO}', kind: 'human', floor: 9, theme: 'office', t: 2 }});
          for (let i = 0; i < 60 * 25 && !g.passengers.some(p => p.state === 'standing'); i++) g.update(1 / 60);
          RD.step(1.0);
          const p = g.passengers[0]; if (!p) return 'no passenger';
          const res = g.shoot(RD.aimAt(p.inst.h.torso));
          return {{ res, state: g.state, spot: [p.x, p.z], ammo: g.ammo }};
        }})()''')
        print('shot:', r)
        await pg.evaluate('RD.step(0.05)')
        await pg.evaluate('RD.view([0.3, 1.5, -0.6], [-0.4, 0.6, 0.5])'); await pg.screenshot(path=os.path.join(OUT, 'rd_fall0.png'))
        await pg.evaluate('RD.step(0.25)')
        await pg.evaluate('RD.view([0.3, 1.5, -0.6], [-0.4, 0.6, 0.5])'); await pg.screenshot(path=os.path.join(OUT, 'rd_fall1.png'))
        print('mid-fall:', await pg.evaluate('RD.check(DBG.game.bodies[0])'))
        await pg.evaluate('RD.step(0.3)')
        await pg.evaluate('RD.view([0.3, 1.5, -0.6], [-0.4, 0.4, 0.5])'); await pg.screenshot(path=os.path.join(OUT, 'rd_fall2.png'))
        await pg.evaluate('RD.step(3)')
        print('rest:', await pg.evaluate('RD.check(DBG.game.bodies[0])'))
        await pg.evaluate('RD.view([0.4, 1.6, -0.7], [-0.4, 0.2, 0.4])'); await pg.screenshot(path=os.path.join(OUT, 'rd_rest.png'))
        await pg.evaluate('RD.view([-0.85, 0.5, -0.8], [-0.4, 0.1, 0.5])'); await pg.screenshot(path=os.path.join(OUT, 'rd_rest_low.png'))
        await pg.evaluate('RD.view([0.0, 2.3, 0.0], [-0.3, 0.0, 0.3])'); await pg.screenshot(path=os.path.join(OUT, 'rd_rest_top.png'))
        # 3) drag it out through the open doors
        r = await pg.evaluate('''(() => { const g = DBG.game; g.state = 'open'; g.setState('open'); g.doorTarget = 1; g.doorT = 1; g.autoCloseAt = null;
            return g.dragOut(g.bodies[0]); })()''')
        print('dragOut:', r)
        for i, t in enumerate([0.8, 0.9, 1.0, 0.8]):
            await pg.evaluate(f'RD.step({t})')
            await pg.evaluate('RD.view([0.55, 1.7, 0.85], [-0.1, 0.3, -1.1])'); await pg.screenshot(path=os.path.join(OUT, f'rd_drag{i}.png'))
            print('drag', i, await pg.evaluate('(() => { const b = DBG.game.bodies[0]; return b ? RD.check(b) : "gone"; })()'))
        await pg.evaluate('RD.step(2)')
        await pg.evaluate('RD.view([0.3, 1.6, 0.2], [0, 0.2, -2.0])'); await pg.screenshot(path=os.path.join(OUT, 'rd_out.png'))
        print('out:', await pg.evaluate('(() => { const b = DBG.game.bodies[0]; return b ? RD.check(b) : "gone"; })()'))
        # doors close: the body is freed
        r = await pg.evaluate('''(() => { const g = DBG.game; g.setState('closing'); g.doorTarget = 0; RD.step(2); return { bodies: g.bodies.length, doorT: g.doorT }; })()''')
        print('after close:', r)
        # 4) an impostor shot but left inside: it gets back up (jerky, twitching) and attacks
        r = await pg.evaluate(f'''(() => {{
          const g = DBG.game; DBG.setup({{ id: 'salaryman', kind: 'human', floor: 9, theme: 'office', t: 2 }});
          for (let i = 0; i < 60 * 25 && !g.passengers.some(p => p.state === 'standing'); i++) g.update(1 / 60);
          RD.step(1.0); const p = g.passengers[0]; p.impostor = true; p.floors = 2;
          const res = g.shoot(RD.aimAt(p.inst.h.torso)); RD.step(4);
          const b = g.bodies[0]; g.riseBody(b, 3.6); return {{ res, mode: b.rd.mode }};
        }})()''')
        print('rise:', r)
        for i, t in enumerate([0.7, 0.9, 0.9, 0.9]):
            await pg.evaluate(f'RD.step({t})')
            await pg.evaluate('(() => { const b = DBG.game.bodies[0]; const c = b ? b.inst.object.position : {x:-0.5, z:0.5}; RD.view([0.35, 1.55, -0.55], [c.x, 0.7, c.z]); })()')
            await pg.screenshot(path=os.path.join(OUT, f'rd_rise{i}.png'))
        print('after rise:', await pg.evaluate('({ state: DBG.game.state, bodies: DBG.game.bodies.length })'))
        print('errors:', errs[:10])
        await b.close()
asyncio.run(main())
