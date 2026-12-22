"""Hands against walls, the hanging chain, the battery, dragging a body out and blood.

  python3 feel.py          # checks (ALL PASS)
  python3 feel.py shots    # out/feel_*.png
"""
import os, sys, re, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
src = open(os.path.join(HERE, 'touch.py')).read()
HELP = src[src.index('window.TT = (() => {'):]; HELP = HELP[:HELP.index("'''")]
MORE = r'''
window.FL = (() => {
  const g = DBG.game, T = DBG.THREE, V = (...a) => new T.Vector3(...a), v = V();
  const F = { V };
  /** Worst depth of the visible hands and what they hold behind the walls / shut part of the doors, vertex by vertex. */
  F.depth = (through = false) => { let bad = 0, where = null; const gap = Math.max(0, DBG.elev.doorR.position.x - 0.285);
    const see = (p, what) => { let d = Math.max(Math.abs(p.x) - 1.0, p.z - 1.0, -p.y, p.y - 2.4); if (p.z < -1.0) { const inGap = Math.abs(p.x) < gap + 0.004 && p.y < 2.1; if (!inGap && !(through && p.z < -1.115)) d = Math.max(d, Math.abs(p.x) < 0.5 ? -1.048 - p.z : -1.0 - p.z); else d = -1; } if (d > bad) { bad = d; where = [what, F.vi, +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]; } };
    for (const s of DBG.hands.slots) { if (!s.model || !s.model.root.visible) continue; const m = s.model.mesh; DBG.scene.updateMatrixWorld(true); m.skeleton.update(); const n = m.geometry.attributes.position.count; const pal = s.model.rig.palm.getWorldPosition(V());
      for (let i = 0; i < n; i += 2) { m.getVertexPosition(i, v); m.localToWorld(v); if (v.distanceTo(pal) < 0.16 && v.clone().sub(pal).dot(V(0, 0, 1).transformDirection(s.model.rig.palm.matrixWorld)) < 0.05) { F.vi = s.model.side[0] + m.geometry.attributes.skinIndex.getX(i) + ' ' + [...Array(3)].map((_, e) => m.geometry.attributes.position.getComponent(i, e).toFixed(3)); see(v, 'hand'); } }
    }
    for (const [o, w] of [[DBG.gun.root, 'gun'], [DBG.flash.body, 'torch']]) if (o.parent && DBG.hands.slots.some((s) => { for (let q = o; q; q = q.parent) if (q === s.grip) return true; return false; })) o.traverse((n) => { if (n.isMesh && n.visible && n !== DBG.gun.flash) { const P = n.geometry.attributes.position; n.updateWorldMatrix(true, false); for (let i = 0; i < P.count; i += 3) see(v.fromBufferAttribute(P, i).applyMatrix4(n.matrixWorld), w); } });
    return { bad: +bad.toFixed(4), where }; };
  /** Shoot passenger q from the eyes. */
  F.shoot = (q, high = 1.25) => { DBG.camera.updateMatrixWorld(); const c = DBG.camera.getWorldPosition(V()), o = q.inst.object.position, r = new T.Raycaster(c, V(o.x, high, o.z).sub(c).normalize()); DBG.scene.updateMatrixWorld(true); return g.tryKick(r); };
  F.aim = (side, at, from) => { const C = TT.C[side]; C.position.copy(C.parent.worldToLocal(from.clone())); C.updateMatrixWorld(true); const m = new T.Matrix4().lookAt(from, at, V(0, 1, 0)), q = new T.Quaternion().setFromRotationMatrix(m), pq = C.parent.getWorldQuaternion(new T.Quaternion()).invert(); C.quaternion.copy(pq.multiply(q)); C.updateMatrixWorld(true); };
  return F;
})();
'''
async def main():
    shots = 'shots' in sys.argv
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 760, 'height': 620}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1500)
        await pg.evaluate("document.getElementById('menu').style.display = 'none'"); await pg.add_script_tag(content=HELP + MORE); ev = pg.evaluate
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        if shots: return await pictures(pg, errs)
        # ---- hands and walls ----
        r = await ev('''() => { const g = DBG.game, T = DBG.THREE, { V } = FL, out = {}; TT.vr(true); TT.cabin([], 4); g.eventsOn = false; DBG.gear.take('torch', { silent: true }); TT.S.right.gamepad.buttons[1].value = 1; DBG.gear.take('gun', { silent: true }); DBG.gear.setWorn('gun', false, { silent: true }); TT.step(3);
          const R = (a, b) => a + Math.random() * (b - a);
          for (const [name, door] of [['shut', 0], ['half', 0.35], ['open', 1]]) { let worst = { bad: 0 }, moved = 0; for (let k = 0; k < 160; k++) {
            g.doorT = g.doorTarget = door; g.state = door === 1 ? 'open' : 'closing'; g.stateT = 0; DBG.elev.setDoor(door);
            for (const s of ['left', 'right']) { const c = TT.C[s]; c.position.set(R(-1.5, 1.5), R(0.05, 2.4), R(-1.0, 1.4)); if (door === 1) c.position.z = R(-0.95, 1.4); c.rotation.set(R(-1.2, 1.2), R(-3.1, 3.1), R(-1.5, 1.5)); c.updateMatrixWorld(true); }
            DBG.camera.updateMatrixWorld(); DBG.updateInput(1 / 72); DBG.updateInput(1 / 72); const d = FL.depth(); if (d.bad > worst.bad) worst = d; if (DBG.hands.push.left.length() > 0.01) moved++; }
            out[name] = { ...worst, moved, held: [DBG.hands.holding('right'), DBG.hands.holding('left')] }; }
          return out; }''')
        for k, q in r.items(): check(f'hands, gun and torch stay inside the cabin, doors {k} (deepest point, m)', q['bad'] < 0.02 and q['moved'] > 15, q)
        r = await ev('''() => { const g = DBG.game, { V } = FL; TT.S.right.gamepad.buttons[1].value = 0; TT.cabin([], 1); TT.step(5); const C = TT.C.right; const o = {}; C.rotation.set(0, 0, 0);
          const at = (x, y, z) => { for (let k = 0; k < 16; k++) { const q = V(x, y, z).sub(DBG.hands.rawPalm('right')); C.position.addScaledVector(q, 0.5); C.updateMatrixWorld(true); TT.step(1); } return DBG.hands.palm('right').toArray().map((n) => +n.toFixed(3)); };
          g.doorT = g.doorTarget = 1; o.free = at(0.1, 1.3, 0.1); o.out = at(0.1, 1.2, -1.45); o.side = at(0.9, 1.2, -1.45); o.back = at(0.1, 1.2, -0.5); o.wall = at(1.4, 1.2, -0.2); const a = at(1.4, 1.2, -0.2); o.slide = at(1.4, 1.5, 0.1); 
          const n0 = TT.last; let n = 0; const p0 = DBG.haptics.play; DBG.haptics.play = (k, ...r) => { if (k === 'wall') n++; return p0(k, ...r); }; at(0.3, 1.3, 0); TT.step(40); for (let i = 0; i < 120; i++) { at(1.02 + 0.01 * Math.sin(i), 1.3, 0); } o.ticks = n; DBG.haptics.play = p0; return o; }''')
        check('a free hand is where it really is; out through the open doors too; along a wall it slides', abs(r['free'][0] - .1) < .01 and r['out'][2] < -1.4 and abs(r['back'][2] + .5) < .01 and .85 < r['wall'][0] < .97 and abs(r['slide'][1] - 1.5) < .02 and abs(r['slide'][2] - .1) < .02, r)
        check('one tick per touch, not a buzz', 1 <= r['ticks'] <= 3, r['ticks'])
        # ---- the chain ----
        r = await ev('''() => { const g = DBG.game, E = DBG.events, T = DBG.THREE, { V } = FL, o = {}; TT.vr(false); g.eventsOn = true; g.start({ night: 3 }); DBG.gear.ready();
          const handle = () => { const c = DBG.elev.group.getObjectByName('hatch-chain'), P = c.geometry.attributes.position; let y = 9, x = 0, z = 0, near = 9; const cam = DBG.camera.getWorldPosition(V()), v = V(); for (let i = 0; i < P.count; i++) { c.localToWorld(v.fromBufferAttribute(P, i)); near = Math.min(near, v.distanceTo(cam)); y = Math.min(y, v.y); if (i >= P.count - 48) { x += v.x / 48; z += v.z / 48; } } return { y: +y.toFixed(3), x: +x.toFixed(3), z: +z.toFixed(3), near: +near.toFixed(3) }; };
          TT.step(200); o.rest = handle(); let sway = 0; for (let i = 0; i < 200; i++) { TT.step(1); const h = handle(); sway = Math.max(sway, Math.hypot(h.x - 0.3, h.z - 0.6)); } o.sway = +sway.toFixed(3);
          const cur = E.KINDS.roof; g.setState('descending'); g.entry = g.schedule[3] || g.schedule[0]; g.entry.event = 'roof'; g.entry.eventDone = false; let i = 0; for (; i < 72 * 12 && cur.stage !== 'open'; i++) TT.step(); TT.step(60); o.down = handle();
          // stand right under it: it never hangs in the face
          const p = DBG.camera.parent.position.clone(); let near = 9; const cam = DBG.camera.getWorldPosition(V()); DBG.camera.parent.position.add(V(0.3 - cam.x, 0, 0.6 - cam.z)); for (let k = 0; k < 150; k++) { DBG.camera.updateMatrixWorld(true); g.update(1 / 72); if (k > 60) near = Math.min(near, handle().near); } o.face = near; DBG.camera.parent.position.copy(p); DBG.camera.updateMatrixWorld(true);
          E.stop(); g.setState('descending'); for (let k = 0; k < 72 * 5; k++) DBG.events.update(1 / 72); o.up = handle(); return o; }''')
        check('chain: over the head at rest, barely sways', r['rest']['y'] > 1.98 and r['sway'] < .05, r)
        check('chain: comes down for the roof, back up after, never in the face', 1.6 < r['down']['y'] < 1.78 and r['face'] > .12 and r['up']['y'] > 1.95, r)
        # ---- battery ----
        r = await ev('''() => { const g = DBG.game, f = DBG.flash, o = {}; g.eventsOn = false; TT.vr(true); g.start({ night: 4 }); DBG.gear.take('torch', { silent: true }); g.schedule = []; TT.step(5); const tick = (n) => { for (let i = 0; i < n; i++) { DBG.camera.updateMatrixWorld(); DBG.updateInput(1 / 72); } };
          o.start = f.charge; g.toggleFlash(); tick(72 * 10); o.ten = f.charge; o.bright = f.light.intensity; tick(72 * 40); o.fifty = f.charge; o.weak = f.light.intensity; let gaps = 0; for (let i = 0; i < 72 * 11; i++) { tick(1); if (f.level === 0) gaps++; } o.gaps = gaps; tick(72 * 3); o.dead = [f.charge, f.light.intensity, f.on];
          const c0 = f.charge; g.toggleFlash(); tick(3); o.smack = [f.charge, f.light.intensity > 0]; tick(72 * 5); o.deadAgain = f.charge;
          const C = TT.C.left, x = C.position.x; for (let i = 0; i < 150; i++) { C.position.x = x + Math.sin(i / 72 * 6.28 * 4) * 0.09; C.updateMatrixWorld(true); tick(1); } o.shake = f.charge; C.position.x = x;
          DBG.gear.stow('torch', { silent: true }); let t = 0; while (f.charge < 1 && t < 72 * 40) { g.t += 0; DBG.gear.update(1 / 72); tick(1); t++; } o.fill = +(t / 72).toFixed(1); f.charge = 0.2; g.power = 0; DBG.gear.update(1); o.noMains = f.charge; g.power = 1;
          g.start({ night: 4, dev: { night: 4, battery: false, dark: 'normal', impostor: 'normal', events: 'normal', crew: 'normal', length: 20 } }); DBG.gear.take('torch', { silent: true }); g.toggleFlash(); tick(72 * 20); o.dev = f.charge; TT.vr(false); return o; }''')
        check('battery: about a minute of light, weaker at the end, stutters, dies', r['start'] == 1 and .8 < r['ten'] < .88 and .1 < r['fifty'] < .3 and r['weak'] < r['bright'] * .9 and r['gaps'] > 5 and r['dead'][0] == 0 and r['dead'][1] == 0, r)
        check('battery: a smack or a shake gives a few seconds; the box fills it, not during a power cut; DEV: endless', r['smack'][0] > 0 and r['smack'][1] and r['deadAgain'] == 0 and .01 < r['shake'] < .08 and 8 < r['fill'] < 16 and r['noMains'] == .2 and r['dev'] == 1, r)
        # ---- blood + dragging ----
        r = await ev('''() => { const g = DBG.game, T = DBG.THREE, { V } = FL, res = []; g.eventsOn = false;
          for (let k = 0; k < 14; k++) { const imp = k % 2 === 0, near = k % 3 === 2; TT.vr(true); const [q] = TT.cabin([{ spot: k % 4, imp, seed: 20 + k, id: DBG.HUMANS[k % DBG.HUMANS.length].id }], 2); const hit = FL.shoot(q); const o = { spot: k % 4, near, hit, drops: DBG.gore.flying, wounds: DBG.gore.wounds.length };
            TT.step(72 * 3); o.stains = DBG.gore.stains; const b = g.bodies[0]; o.tip = DBG.events.tipping; const P = DBG.gore.mesh.geometry.attributes.position, n = DBG.gore.mesh.geometry.drawRange.count; let far = 0; for (let i = 0; i < n; i++) far = Math.max(far, Math.abs(P.getX(i)) - 1, P.getZ(i) - 1, -1.0 - P.getZ(i), -P.getY(i), P.getY(i) - 2.4); o.far = +far.toFixed(3);
            // stand in the middle, squeeze, one arm's movement towards the doors, let go
            const C = TT.C.left, c = b.rd.center(), cam = DBG.camera.getWorldPosition(V()); const from = near ? c.clone().add(V(0, 0.33, 0)) : V(cam.x - 0.15, 1.15, cam.z - 0.2); FL.aim('left', c, from); if (near) { for (let j = 0; j < 8; j++) { C.position.add(c.clone().add(V(0, 0.2, 0)).sub(DBG.hands.rawPalm('left'))); C.updateMatrixWorld(true); TT.step(1); } } TT.step(1);
            TT.S.left.gamepad.buttons[1].value = 1; TT.step(2); o.grabbed = g.grabs.size; const p0 = C.position.clone(), to = near ? V(0, 0.55, -0.85).sub(DBG.hands.rawPalm('left')) : V(-c.x * 0.3, 0.05, -(c.z + 0.85) / 2.6 - 0.08); TT.step(65, (i) => { C.position.copy(p0).addScaledVector(to, Math.min(1, (i + 1) / 55)); C.updateMatrixWorld(true); });
            o.moved = +(c.z - b.rd.center().z).toFixed(2); TT.S.left.gamepad.buttons[1].value = 0; let t = 0; while (!b.out && t++ < 72 * 7) TT.step(); o.out = b.out; o.t = +(t / 72).toFixed(1); o.z = +b.rd.center().z.toFixed(2); g.pressClose(); TT.step(72 * 3); o.gone = !g.bodies.includes(b); res.push(o); TT.vr(false); }
          g.start({ night: 2 }); return { res, clear: DBG.gore.stains }; }''')
        for o in r['res']: print('   ', o)
        q = r['res']; check('a shot: drops, wounds and stains, all on this side of the walls', all(o['drops'] > 15 and o['wounds'] >= 1 and o['stains'] > 3 and o['far'] < .09 for o in q)); check('gone in the next run', r['clear'] == 0)
        check('one pull and the body is out, crouched or standing up', all(o['grabbed'] == 1 and o['out'] and o['gone'] for o in q), [o['t'] for o in q]); check('the game says how', all(o['tip'] for o in q))
        for shoot in (False, True):
          r = await ev('''(shoot) => { const m = DBG.renderer.info.memory, out = []; for (let k = 0; k < 16; k++) { const [q] = TT.cabin([{ spot: k % 4, seed: 3 }], 2); if (shoot) FL.shoot(q); TT.step(200); const g = DBG.game; DBG.renderer.render(DBG.scene, DBG.camera); g.toTitle(); DBG.renderer.render(DBG.scene, DBG.camera); out.push([m.geometries, m.textures]); } return out; }''', shoot)
          check('nothing left behind in memory, ' + ('shooting' if shoot else 'just riding'), r[-1][0] - r[4][0] <= 1 and r[-1][1] == r[4][1], r) # (a prop used for the first time may add one)
        print('errors:', errs); check('no errors', not errs); print('ALL PASS' if not bad else 'SOME FAILED ' + str(bad)); await b.close()
async def pictures(pg, errs):
    ev = pg.evaluate
    async def snap(n): await ev('() => { const xr = DBG.renderer.xr; if (xr.isPresenting) xr.isPresenting = false; DBG.scene.updateMatrixWorld(true); DBG.renderer.render(DBG.scene, DBG.camera); }'); await pg.screenshot(path=os.path.join(OUT, f'feel_{n}.png'))
    LOOK = 'window.CAM = (x, y, z, tx, ty, tz) => { const c = DBG.camera; c.parent.updateMatrixWorld(true); c.position.copy(c.parent.worldToLocal(FL.V(x, y, z))); c.lookAt(tx, ty, tz); c.updateMatrixWorld(true); }; 0'
    await ev(LOOK)
    # someone shot against the wall, just hit / later
    await ev('''() => { DBG.game.eventsOn = false; const [q] = TT.cabin([{ spot: 3, id: 'commuter' }], 2); window.Q = q; FL.shoot(q, 1.3); for (let i = 0; i < 5; i++) DBG.game.update(1 / 72); CAM(-0.75, 1.55, 0.75, 0.75, 1.15, -0.1); }'''); await snap('hit')
    await ev('() => { for (let i = 0; i < 72 * 11; i++) DBG.game.update(1 / 72); DBG.game.setState("open"); DBG.events.stop(); CAM(-0.75, 1.75, 0.8, 0.62, 0.55, -0.15); }'); await snap('after')
    await ev('() => { const g = DBG.game; g.dragOut(); for (let i = 0; i < 72 * 1.7; i++) g.update(1 / 72); DBG.events.stop(); CAM(-0.5, 1.85, 0.85, 0.15, 0.1, -0.5); }'); await snap('drag')
    await ev('''() => { const [q] = TT.cabin([{ spot: 0, imp: true, id: 'worker' }], 2); FL.shoot(q, 1.3); for (let i = 0; i < 40; i++) DBG.game.update(1 / 72); CAM(0.6, 1.6, 0.3, -0.6, 1.25, 0.65); }'''); await snap('ichor')
    # a hand on the glass, one on the wall
    await ev('''() => { TT.vr(true); TT.cabin([], 4); const g = DBG.game; g.doorT = g.doorTarget = 0; g.state = 'closing'; DBG.elev.setDoor(0); DBG.gear.take('torch', { silent: true }); const C = TT.C; C.right.position.set(0.25, 1.35, -1.6); C.right.rotation.set(1.1, 0, 0); C.left.position.set(-0.25, 1.3, -1.7); C.left.rotation.set(0, 0.3, 0); C.left.updateMatrixWorld(true); C.right.updateMatrixWorld(true); DBG.say(); DBG.hands.setReach('right', 1); for (let i = 0; i < 30; i++) DBG.updateInput(1 / 72); CAM(0.75, 1.65, -0.35, 0, 1.35, -1.05); }'''); await snap('glass')
    # the chain, the gauge
    await ev('''() => { TT.vr(false); const g = DBG.game; g.start({ night: 4 }); DBG.gear.ready(); CAM(-0.45, 1.5, -0.4, 0.25, 2.1, 0.6); for (let i = 0; i < 40; i++) g.update(1 / 72); }'''); await snap('chain')
    print(errs)
asyncio.run(main())
