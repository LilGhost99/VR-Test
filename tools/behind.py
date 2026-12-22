"""Do not look back (src/ev/behind.js).   PORT=8133 python3 tools/behind.py"""
import os, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = os.environ.get('PORT', '8123')
src = open(os.path.join(HERE, 'events.py')).read(); HELP = src[src.index("HELP = r'''") + 11:]; HELP = HELP[:HELP.index("'''")]
MORE = r'''() => { const { g, E, T } = EV, B = E.KINDS.behind; window.B = B; const v = new T.Vector3(), q = new T.Vector3(), eye = new T.Vector3();
  EV.look = (y, p = 0) => { DBG.camera.rotation.set(p, y, 0, 'YXZ'); DBG.camera.updateMatrixWorld(); };
  EV.ride = (seed = 77, x = {}) => { EV.look(0); E.stop(); DBG.menu.hide(); g.seed = seed; g.start({ night: 4, dev: { night: 4, visitor: null, dark: 'none', impostor: 'none', immortal: false, ammo: true, ready: true, events: 'behind', length: 20, ...x } });
    for (let i = 0; i < 60 * 200 && E.active !== 'behind'; i++) { EV.step(); const w = g.visitor; if (w && w.def.kind === 'monster' && g.state === 'open') g.pressClose(); } return E.active === 'behind'; };
  EV.st = (s, max = 1800) => EV.until(() => B.stage === s, max);
  EV.over = () => EV.until(() => E.active !== 'behind', 3000);
  EV.dead = () => { const t = EV.until(() => g.state === 'gameover', 300); return t != null; };
  /** Nobody out of the room, nothing of it in a wall, in a person or in your eyes. */
  EV.check = (o) => { DBG.camera.getWorldPosition(eye);
    const scan = (m, name, near) => { m.updateWorldMatrix(true, false); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 2) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); if (name === 'nail') { q.copy(v).project(DBG.camera); if (Math.abs(q.x) > 1.05 || Math.abs(q.y) > 1.05) continue; } const out = Math.max(Math.abs(v.x) - 1, v.z - 1, -1.03 - v.z, v.y - 2.4, -0.01 - v.y); if (out > (o[name + 'Out'] ?? -9)) o[name + 'Out'] = +out.toFixed(3); const d = v.distanceTo(eye); if (d < (o[name + 'Eye'] ?? 9)) o[name + 'Eye'] = +d.toFixed(3); } };
    if (B.nails.mesh.visible && B.stage !== 'call') { o.frames = (o.frames || 0) + 1; scan(B.nails.mesh, 'nail'); }
    if (B.stage && B.stage !== 'call' && B.fig.object.visible) { scan(B.fig.mesh, 'fig'); for (const p of g.passengers) { const d = Math.hypot(p.x - B.fig.object.position.x, p.z - B.fig.object.position.z); if (d < (o.person ?? 9)) o.person = +d.toFixed(2); } }
    for (const p of g.passengers) if (Math.abs(p.x) > 0.81 || p.z > 0.85 || p.z < -0.86) o.wall = [p.x, p.z]; };
  /** Biggest step from one frame to the next of everything that moves. */
  EV.jump = (o) => { const L = o._ || (o._ = {}), see = (k, on, q) => { if (on) { v.copy(q); if (L[k]) { const d = L[k].distanceTo(v); if (d > (o[k] || 0)) o[k] = +d.toFixed(3); L[k].copy(v); } else L[k] = v.clone(); } else L[k] = null; }, w = new T.Vector3();
    see('handset', !!B.stage, DBG.scene.worldToLocal ? handsetAt(w) : w); see('nails', B.nails.mesh.visible && B.stage !== 'call', B.nails.mesh.position); see('glass', true, w.set(B.glass.alpha, 0, 0)); see('fig', !!B.stage && B.fig.alpha > 0.2, B.fig.object.position); see('face', !!B.stage && B.fig.alpha > 0.2, B.fig.face.position);
    g.passengers.forEach((p) => see('p' + p.inst.object.id, true, w.set(p.x, 0, p.z))); };
  let hs = null; function handsetAt(w) { return B.handset.getWorldPosition(w); } }'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []; bad = []
        async def page(q='', **k):
            pg = await b.new_page(viewport={'width': 640, 'height': 360}, **k)
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{q}'); await pg.wait_for_function('window.DBG'); await pg.evaluate(HELP); await pg.evaluate(MORE); return pg
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        pg = await page(); ev = pg.evaluate
        r = await ev('''() => { const { g } = EV, q = { n: 0, bad: 0 }; g.start({ night: 4 }); g.features.events = ['phone', 'behind']; g.features.eventCount = 2; g.features.fresh = ['behind']; for (let s = 1; s < 80; s++) { g.seed = s * 7919; g.buildSchedule(); g.schedule.forEach((e, i) => { if (e.event === 'behind') { q.n++; if (e.dark || i < 3 || !(e.to > 1)) q.bad++; } }); } return q; }''')
        check('planned once a night, never after a dark floor', r['n'] >= 70 and not r['bad'], r)
        # ---- doing nothing is right
        r = await ev('''() => { const { g, E } = EV, out = []; for (const s of [3, 8, 21, 34]) { EV.ride(s, { visitor: '*human' }); const o = { }, p0 = g.score.points, s0 = g.stateT; let t = 0, w = 0, inOff = 0; const nv = DBG.elev.glass;
            for (; t < 60 * 60 && E.active; t++) { EV.step(); EV.check(o); EV.jump(o); if (B.stage === 'watch') w++; if (B.fig.object.visible && B.stage !== 'call') o.seen = true; if (B.glass.alpha > (o.refl || 0)) o.refl = +B.glass.alpha.toFixed(2); }
            delete o._; o.t = +(t / 60).toFixed(1); o.watch = +(w / 60).toFixed(1); o.pts = g.score.points - p0; o.held = +(g.stateT - s0).toFixed(2); o.after = [g.power, E.rate, B.nails.mesh.visible, B.glass.alpha, g.state]; o.on = EV.until(() => g.state === 'open', 1500) != null; out.push(o); } return out; }''')
        check('facing the doors: it leaves after 12-16 s, +300, the ride goes on, it was never seen', all(11.9 < q['watch'] < 16.1 and q['pts'] == 300 and q['on'] and not q.get('seen') and q['after'] == [1, 1, False, 0, 'descending'] and q['held'] < 3.2 for q in r) and len({q['watch'] for q in r}) == 4, r)
        check('fingers and the shape in the glass come, inside the room, never at the eyes', all(q.get('frames', 0) > 60 and q['nailEye'] > 0.24 and q['nailOut'] < 0.0 and q['refl'] > 0.4 and 'wall' not in q for q in r))
        check('nothing jumps', all(all(v < 0.1 for k, v in q.items() if k in ('handset', 'nails', 'glass') or k.startswith('p') and k != 'pts') for q in r), [{k: v for k, v in q.items() if k in ('handset', 'nails', 'glass') or k[0] == 'p'} for q in r])
        # ---- looking
        r = await ev('''() => { const { g, E } = EV, o = {}; EV.ride(5); EV.look(2.6); o.early = EV.st('watch') != null; o.early2 = B.info.looks; EV.until(() => B.stage === 'warn', 200); o.first = B.stage; EV.look(0); EV.step(20); o.back = B.stage; EV.over(); o.end = g.state;
          EV.ride(6); EV.st('watch'); EV.step(30); for (let i = 0; i < 6; i++) { EV.look(1.45); EV.step(16); EV.look(0.3); EV.step(20); } o.glances = B.info.looks; EV.look(1.22); EV.step(120); o.phone = B.info.looks; EV.look(0, 1.45); EV.step(60); EV.look(0.3, -1.5); EV.step(60); o.pitch = B.info.looks; EV.look(0); EV.step(5); o.st = B.stage;
          return o; }''')
        check('looking away while the line is not read yet is only ever a warning', r['early'] and r['early2'] == 0 and r['first'] == 'warn' and r['back'] == 'watch' and r['end'] == 'descending', r)
        check('short glances, 70 degrees, the floor and the ceiling are free', r['glances'] == 0 and r['phone'] == 0 and r['pitch'] == 0 and r['st'] == 'watch', r)
        r = await ev('''() => { const { g, E } = EV, out = []; for (const [s, y] of [[11, 3.1], [12, -1.6], [13, 1.6]]) { const o = {}; EV.ride(s, { visitor: '*human' }); EV.st('watch'); EV.step(100); const c = B.info.clock; EV.look(y); let t = 0; for (; t < 300 && B.stage === 'watch'; t++) EV.step(); o.grace = +(t / 60).toFixed(2); t = 0; for (; t < 300 && B.stage === 'warn'; t++) { EV.step(); EV.check(o); EV.jump(o); } o.warn = +(t / 60).toFixed(2); t = 0; for (; t < 300 && B.stage === 'caught'; t++) { EV.step(); EV.check(o); EV.jump(o); } o.seen = +(t / 60).toFixed(2); delete o._; o.state = g.state; o.dead = EV.dead(); o.after = [g.power, E.rate, B.fig.object.parent === null, E.active]; out.push(o); } return out; }''')
        check('staying turned kills: grace, one warning, then it', all(0.3 < q['grace'] < 0.7 and 0.7 < q['warn'] < 1.3 and q['seen'] < 0.7 and q['state'] == 'jumpscare' and q['dead'] and q['after'] == [1, 1, True, None] for q in r), r)
        check('...it stands in the room, clear of people and of your eyes', all(q['figOut'] < 0.02 and q['figEye'] > 0.1 and q.get('person', 9) > 0.38 for q in r))
        r = await ev('''() => { const { g, E } = EV, o = {}; EV.ride(14); EV.st('watch'); EV.step(60); const turn = (to, s) => { const a = DBG.camera.rotation.y, n = Math.round(s * 60); for (let i = 1; i <= n; i++) { EV.look(a + (to - a) * i / n); EV.step(); } };
          turn(2, 0.5); EV.st('warn', 60); o.a = B.stage; EV.step(12); turn(0, 0.4); o.b = B.stage; EV.step(30); o.gone = !B.fig.object.visible; EV.step(100); turn(2, 0.5); EV.st('caught', 60); o.c = B.stage; EV.look(0); EV.until(() => g.state === 'jumpscare', 100); o.d = g.state; EV.dead();
          const S = (y) => { EV.look(DBG.camera.rotation.y + y); EV.step(18); }; EV.ride(15); EV.st('watch'); EV.step(60); S(-Math.PI / 4); S(-Math.PI / 4); o.s1 = B.stage; S(Math.PI / 4); o.s2 = [B.stage, B.info.looks]; S(-Math.PI / 4); S(-Math.PI / 4); EV.step(24); o.s3 = B.stage; S(Math.PI / 4); S(Math.PI / 4); S(Math.PI / 4); o.s4 = B.stage; EV.look(0); o.end = [EV.over() != null, g.state]; return o; }''')
        check('turn back in time and it is gone; the second look is the last', r['a'] == 'warn' and r['b'] == 'watch' and r['gone'] and r['c'] == 'caught' and r['d'] == 'jumpscare', r)
        check('snap turns: a step too far is only a warning, with time to come back', r['s1'] == 'watch' and r['s2'] == ['watch', 0] and r['s3'] == 'warn' and r['s4'] == 'watch' and r['end'] == [True, 'descending'], r)
        # ---- everywhere in the cabin, full of people, with a body
        r = await ev('''() => { const { g, E, T } = EV, o = { n: 0 }, P = DBG.camera.parent; let s = 40; for (const x of [-0.75, 0, 0.75]) for (const z of [-0.75, 0, 0.78]) { EV.ride(s++, { visitor: '*human' }); EV.st('watch'); P.position.set(x, 0, z); EV.step(30); EV.look([2, -2, 3.1][s % 3]); const L = { x, z }; for (let i = 0; i < 300 && E.active; i++) { EV.step(); if (E.active) EV.check(L); } if (g.state !== 'jumpscare') L.alive = g.state; o.n++; for (const k of ['figOut']) if (L[k] > (o[k] ?? -9)) { o[k] = L[k]; o.at = [x, z]; } for (const k of ['figEye', 'person']) if (L[k] < (o[k] ?? 9)) { o[k] = L[k]; o[k + 'At'] = [x, z]; } if (L.alive || L.wall) o.bad = L; EV.dead(); }
          for (const x of [-0.75, 0.75]) for (const z of [-0.8, 0.8]) { EV.ride(s++, { visitor: '*human' }); EV.st('watch'); P.position.set(x, 0, z); const L = {}; for (let i = 0; i < 1500 && E.active; i++) { EV.look(Math.sin(i / 50) * 0.7, Math.sin(i / 71) * 0.4); EV.step(); EV.check(L); } if ((L.nailOut ?? -9) > (o.nailOut ?? -9)) o.nailOut = L.nailOut; if ((L.nailEye ?? 9) < (o.nailEye ?? 9)) o.nailEye = L.nailEye; if (L.wall) o.bad = L; } return o; }''')
        check('wherever you stand: not in a wall, a person or your eyes', 'bad' not in r and r['figOut'] < 0.03 and r['figEye'] > 0.08 and r.get('person', 9) > 0.36 and r.get('nailOut', -1) < 0.0 and r.get('nailEye', 9) > 0.24, r)
        r = await ev('''() => { const { g, E, T } = EV, o = {}; EV.ride(61, { visitor: '*human' }); DBG.scene.updateMatrixWorld(true); const q = g.passengers[0], c = DBG.camera.getWorldPosition(new T.Vector3()), at = q.inst.h.torso.getWorldPosition(new T.Vector3()); o.shot = g.shoot(new T.Raycaster(c, at.sub(c).normalize())); o.bodies = g.bodies.length; const ps = g.score.points; o.t = EV.over(); o.pts = g.score.points - ps; o.state = g.state; EV.ride(62); EV.st('watch'); const n = g.shoot(new T.Raycaster(c, new T.Vector3(0, 0, 1))); EV.step(30); o.back = [n, B.stage]; return o; }''')
        check('with a body on the floor; shooting backwards blind does nothing', r['shot'] == 'human' and r['bodies'] == 1 and r['t'] and r['pts'] == 300 and r['state'] == 'descending' and r['back'][1] == 'watch', r)
        r = await ev('''() => { const { g, E } = EV, o = {}; EV.vr(true); EV.ride(63); o.t = EV.over(); o.s = g.state; EV.ride(64); EV.st('watch'); EV.step(20); EV.look(2.4); o.kill = EV.until(() => g.state === 'jumpscare', 300); EV.vr(false); EV.look(0); EV.dead(); EV.ride(65, { immortal: true }); EV.st('watch'); EV.look(3); EV.until(() => g.state === 'jumpscare'); EV.look(0); o.imm = EV.until(() => g.state === 'open', 2000) != null; o.power = [g.power, E.rate]; return o; }''')
        check('VR; and "can\'t die" goes on afterwards', r['t'] and r['s'] == 'descending' and r['kill'] and r['imm'] and r['power'] == [1, 1], r)
        # ---- people stare past you and back off
        r = await ev('''() => { const { g } = EV; EV.ride(70, { visitor: '*human' }); EV.st('watch'); EV.step(60 * 8); const o = g.passengers.filter((p) => p.crew && p.state === 'standing').map((p) => ({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), off: +Math.abs(Math.atan2(Math.sin(p.inst.object.rotation.y + p.headYaw - Math.atan2(-p.x, 0.6 - p.z)), Math.cos(p.inst.object.rotation.y + p.headYaw - Math.atan2(-p.x, 0.6 - p.z)))).toFixed(2) })); EV.over(); return [o, g.passengers.every((p) => !p.crew || !p.crew.cower)]; }''')
        check('the others back into the corners, eyes on what is behind you', len(r[0]) > 0 and all(abs(q['x']) > 0.66 and q['off'] < 0.5 for q in r[0]) and r[1], r)
        # ---- quitting in the middle of every stage, memory
        r = await ev('''() => { const { g, E } = EV, out = [], mem = [], R = DBG.renderer; let s = 100;
          const clean = () => [E.active, E.rate, g.power, B.nails.mesh.visible, B.glass.alpha, B.fig.object.visible, B.handset.position.y.toFixed(2), DBG.scene.getObjectByName('behind-glass').visible].join();
          for (let k = 0; k < 6; k++) { for (const st of ['call', 'read', 'watch', 'fingers', 'warn', 'caught', 'leave', 'scare']) { EV.ride(s++); if (st === 'fingers') EV.until(() => B.nails.mesh.visible, 1500); else if (['warn', 'caught', 'scare'].includes(st)) { EV.st('watch'); EV.step(20); EV.look(2.8); if (st === 'scare') { EV.until(() => g.state === 'jumpscare', 400); } else EV.st(st); } else EV.st(st); EV.step(9); if (k === 0) EV.shot(); 
              if (k % 2) { g.pause(); const t0 = B.info.clock; DBG.menu.onAction('title'); } else { g.eventsOn = false; g.start({ night: 4 }); g.eventsOn = true; } out.push(clean()); EV.look(0); }
            g.eventsOn = false; DBG.setup({ kind: 'none', night: 4, t: 1 }); g.clearVisitor(); EV.shot(); mem.push(R.info.memory.geometries + '/' + R.info.memory.textures); g.eventsOn = true; } return [[...new Set(out)], mem]; }''')
        check('quit or restart in any stage: all put away', r[0] == [',1,1,false,0,false,0.12,false'], r[0]); check('memory flat over 6 repeats', r[1][1] == r[1][3] == r[1][5] and r[1][2] == r[1][4], r[1])
        # ---- PC mouse and phone thumb: the real input, dragged
        async def drag(q, how):
            r = await how.evaluate('''() => { const { g } = EV; if (EV.ride(9)) EV.st('watch'); EV.step(40); return [B.stage, DBG.lookNow()]; }'''); return r
        await drag(pg, pg); await pg.mouse.move(560, 60); await pg.mouse.down(); await pg.mouse.move(100, 60, steps=12); await pg.mouse.up()
        r = await ev('''() => { const [y] = DBG.lookNow(); EV.look(y); EV.step(40); return [y, B.stage]; }'''); check('PC: dragging the mouse far round is a look back', abs(r[0]) > 1.4 and r[1] == 'warn', r)
        await pg.close()
        ph = await page('&touch&lang=es', has_touch=True); await drag(ph, ph)
        await ph.evaluate('''() => { DBG.mobile.open(); DBG.menu.hide(); DBG.updateInput(1 / 60); }''')
        await ph.evaluate('''() => { const f = (t, x) => (t === 'pointerdown' ? document.elementFromPoint(400, 120) || window : window).dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: x, clientY: 120, bubbles: true, cancelable: true })); f('pointerdown', 600); for (let x = 600; x > 280; x -= 20) f('pointermove', x); f('pointerup', 280); }''')
        r = await ph.evaluate('''() => { const [y] = DBG.lookNow(); EV.look(y); EV.step(45); const a = [y, B.stage]; EV.look(0); EV.step(20); a.push(B.stage, EV.over() != null, EV.g.state); return a; }''')
        check('phone: a thumb that drags too far gets a warning and can go back', abs(r[0]) > 1.31 and r[1] == 'warn' and r[2] == 'watch' and r[3] and r[4] == 'descending', r); await ph.close()
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
