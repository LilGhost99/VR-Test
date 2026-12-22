"""The people riding along (src/crew.js): whole runs checked frame by frame (nobody in the doors, nobody stuck, no jumps),
each kind of scene staged once, how much two runs differ, and pictures (out/crew_*.png)."""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
HELP = r'''() => { const g = DBG.game, C = DBG.crew, T = DBG.THREE; document.getElementById('menu').style.display = 'none';
  const box = new T.Box3();
  const W = window.CW = { g, C, T, bad: [], n: {}, max: {},
    step(n = 1) { for (let i = 0; i < n; i++) { DBG.camera.updateMatrixWorld(); W.pre(); g.update(1 / 60); W.check(); } },
    until(f, max = 60 * 60) { let i = 0; for (; i < max && !f(); i++) W.step(); return i < max ? +(i / 60).toFixed(2) : null; },
    last: new Map(),
    pre() { W.last.clear(); for (const p of g.passengers) W.last.set(p, [p.x, p.z, p.inst.object.rotation.y, p.state]); },
    note(k, x) { if (W.bad.length < 25) W.bad.push([k, g.floor, g.state, ...x]); },
    check() { const half = g.doorT * 0.55; // each panel's edge
      for (const p of g.passengers) { const l = W.last.get(p), o = p.inst.object;
        if (!isFinite(p.x + p.z + o.rotation.y)) W.note('NaN', [p.inst.h && p.crew && p.crew.id]);
        if (l) { const d = Math.hypot(p.x - l[0], p.z - l[1]); W.max.move = Math.max(W.max.move || 0, d); if (d > 0.09) W.note('jump', [+d.toFixed(3), p.state]);
          let r = Math.abs(o.rotation.y - l[2]) % (Math.PI * 2); r = Math.min(r, Math.PI * 2 - r); W.max.turn = Math.max(W.max.turn || 0, r); if (r > 0.35 && !p.inst.ownsTransform) W.note('spin', [+r.toFixed(2), p.state]); }
        // in the line of the doors: only while they are wide open, and between the panels
        if (p.z < -0.93 && p.z > -1.25) { W.n.through = (W.n.through || 0) + 1; if (g.doorT < 0.97) W.note('in the closing doors', [p.state, +p.z.toFixed(2), +g.doorT.toFixed(2)]);
          if (Math.abs(p.x) > 0.36) W.note('clips a panel', [+p.x.toFixed(2), +p.z.toFixed(2)]); }
        if (p.z > -1.2 && p.state === 'leaving') { p._lt = (p._lt || 0) + 1 / 60; if (p._lt > 9) { p._lt = 0; W.note('stuck leaving', [+p.x.toFixed(2), +p.z.toFixed(2)]); } } else p._lt = 0;
        if (p.z < -1.25 && Math.abs(p.x) > 1.0) W.note('in the corridor wall', [+p.x.toFixed(2)]);
        // arms and all: nothing of anybody inside reaches through shut doors
        if ((W.k = (W.k || 0) + 1) % 7 === 0 && p.z > -1 && (g.doorT < 0.02 || (p.crew && p.crew.help))) { o.updateMatrixWorld(true); box.setFromObject(o, true); W.max.reach = Math.min(W.max.reach || 0, box.min.z); W.max.help = p.crew && p.crew.help ? Math.min(W.max.help || 0, box.min.z) : W.max.help; if (box.min.z < -1.085) W.note('reaches through the doors', [p.crew && p.crew.id, +box.min.z.toFixed(2), !!(p.crew && p.crew.help)]); } }
      for (const b of g.bodies) if (b.far && b.rd && b.rd.mode === 'sim' && Math.max(...b.rd.particles.map(q => q.p.z)) > -1.12) W.note('body in the doorway', []);
      const t = W.stage === g.floor + g.state ? (W.st += 1 / 60) : (W.stage = g.floor + g.state, W.st = 0); if (W.st > 70) { W.note('HANGS', [g.passengers.map(p => p.state + ':' + p.z.toFixed(2)).join()]); W.st = 0; } },
    /** A player who closes on monsters (sometimes late or on people), and shrugs impostors off. */
    play(seed, night, dev = {}) { g.seed = seed; const E = DBG.events; g.start({ night, dev: { night, visitor: null, dark: 'normal', impostor: 'normal', immortal: false, ammo: true, ready: true, events: 'normal', crew: 'normal', length: 20, ...dev } }); let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      let at = null, floor = 0, n = 0; for (; n < 60 * 60 * 14 && !['win', 'gameover'].includes(g.state); n++) { W.step(); if (E.active === 'door') E.hold = true; else E.hold = false; if (E.active) E.robot();
          if (g.floor !== floor) { floor = g.floor; at = rnd(); } const v = g.visitor;
          if (g.state === 'open' && v && v.def.kind === 'monster' && (v.phase === 'wait' || v.z > -16 + at * 13)) g.pressClose(); else if (g.state === 'open' && v && v.def.kind === 'human' && at < 0.12 && v.z > -6) g.pressClose(); else if (g.state === 'open' && !v && at > 0.9 && g.stateT > at * 2) g.pressClose();
          const im = g.passengers.find(p => p.impostor && p.floors >= 4); if (im) { g.passengers.splice(g.passengers.indexOf(im), 1); im.inst.object.removeFromParent(); } }
      E.hold = false; return { state: g.state, min: +(n / 3600).toFixed(1), stats: { ...g.stats }, said: C.log.map(q => q[1]), back: C.returns, kinds: g.schedule.map(e => e.kind[0] + (e.back ? '*' : '')).join('') }; },
    /** A cabin with these people standing in it, at a stop with this visitor. */
    scene(ids, visitor, kind, o = {}) { DBG.setup({ id: 'none', kind: 'human', night: o.night || 1, t: 0 }); g.features = { ...g.features, crew: 'all' }; g.schedule = []; g.clearVisitor(); g.setState('open'); g.doorT = g.doorTarget = 1; C.on = false;
      for (const id of ids) { g.spawnVisitor(DBG.HUMANS.find(h => h.id === id), 77 + ids.indexOf(id) * 13); const v = g.visitor; v.z = -0.95; v.inst.object.position.z = -0.95; C.on = true; g.boardPassenger(v); C.on = false; g.autoCloseAt = null; for (let i = 0; i < 200; i++) g.update(1 / 60); g.autoCloseAt = null; }
      C.on = true; for (const p of g.passengers) { p.crew.tellIn = 0; p.crew.dest = 1; } g.stateT = 0;
      g.schedule = [{ floor: 12, to: 10, kind: visitor ? kind : 'empty', def: visitor ? [...DBG.MONSTERS, ...DBG.HUMANS].find(d => d.id === visitor) : null, theme: 'apartment', seed: 5 }, ...[10, 9, 7, 5, 4, 2].map(f => ({ floor: f, to: f - 1, kind: 'human', def: DBG.HUMANS[f % DBG.HUMANS.length], theme: 'hotel', seed: f * 9 }))];
      if (o.dest) g.passengers[0].crew.dest = 12; g.floor = 13; g.toFloor = 12; g.arrive(); W.stage = null; },
    look(y, p) { DBG.look(y, p); } }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 640, 'height': 520}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.evaluate(HELP); ev = pg.evaluate
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, str(i)[:900], flush=True); bad.append(n) if not c else None
        async def shot(n, y=0, q=-0.05): await ev(f'CW.look({y}, {q})'); await pg.screenshot(path=os.path.join(OUT, n))
        if 'runs' not in sys.argv:
            # ---- one scene at a time ----
            r = await ev('''() => { const { g, C } = CW, o = {}; CW.scene(['nurse', 'worker'], null, null, { dest: 1 }); g.stats.home = 0; C.CREW.go.empty = 1; o.open = CW.until(() => g.state === 'open'); o.leaves = CW.until(() => g.passengers.some(p => p.state === 'leaving'), 600); o.out = CW.until(() => !g.leaverInDoorway(), 600); o.said = C.log.map(q => q[1]); o.rest = g.passengers.filter(p => p.state === 'standing').length; o.shut = CW.until(() => g.state === 'descending', 1200); o.home = g.stats.home; o.left = g.passengers.length; C.CREW.go.empty = 0.92; return o; }''')
            check('empty floor: steps up, looks out, gets off, the doors wait and then shut', r['leaves'] and 0.7 < r['leaves'] < 4 and r['out'] and r['rest'] == 1 and r['shut'] and r['home'] == 1 and r['left'] == 1, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; C.CREW.go.monster = 1; CW.scene(['commuter', 'nurse'], 'smiler', 'monster', { dest: 1 }); g.stats.saved = 2; g.stats.lost = 0; const p = g.passengers[0]; CW.until(() => C.killing, 60 * 30); o.at = [+p.z.toFixed(1), +g.visitor.z.toFixed(1)]; o.t = +g.stateT.toFixed(1); return o; }''')
            zoom = '(() => { const c = DBG.camera; c.fov = 24; c.updateProjectionMatrix(); DBG.look(0, -0.09); c.fov = 70; c.updateProjectionMatrix(); })()'
            await ev('CW.step(24)'); await ev(zoom); await pg.screenshot(path=os.path.join(OUT, 'crew_kill1.png')); await ev('CW.step(100)'); await ev(zoom); await pg.screenshot(path=os.path.join(OUT, 'crew_kill2.png'))
            r2 = await ev('''() => { const { g, C } = CW, o = {}; CW.step(60); o.over = !C.killing; o.body = g.bodies.length; o.power = g.corridor.setPower ? 'on' : ''; o.stats = { ...g.stats }; const z = g.visitor.z; CW.step(60); o.walksOn = g.visitor.z > z; g.pressClose(); o.down = CW.until(() => g.state === 'descending', 900); CW.step(200); o.bodies = g.bodies.length; CW.until(() => g.state === 'open', 900); o.riding = g.riding.length; C.CREW.go.monster = 0.4; return o; }''')
            check('met in the hall: freezes, lights die, body on the floor, the thing walks on, all freed', r2['over'] and r2['body'] == 1 and r2['stats']['lost'] == 1 and r2['stats']['saved'] == 1 and r2['walksOn'] and r2['down'] and r2['bodies'] == 0 and r2['riding'] == 0, (r, r2))
            r = await ev('''() => { const { g, C } = CW, o = {}; C.CREW.go.human = 0; CW.scene(['old-man'], 'nurse', 'human', { dest: 1 }); const p = g.passengers[0]; o.no = CW.until(() => p.crew.off && p.crew.off.stage === 'no', 900); CW.step(25); return Object.assign(o, { said: C.log.map(q => q[1]), dest: p.crew.dest, state: p.state }); }''')
            await ev('''() => { DBG.camera.position.set(0.5, 1.62, -0.7); const p = CW.g.passengers[0]; const y = Math.atan2(0.5 - p.x, -0.7 - p.z); DBG.look(y, -0.1); for (let i = 0; i < 25; i++) DBG.crew.settle(1 / 60); DBG.look(y, -0.1); }'''); await pg.screenshot(path=os.path.join(OUT, 'crew_no.png')); await ev('DBG.camera.position.set(0, 1.6, 0)')
            r['back'] = await ev('() => { CW.step(150); const p = CW.g.passengers[0]; CW.C.CREW.go.human = 0.7; return [+(p.x).toFixed(2), +(p.z).toFixed(2), p.state]; }')
            check('changes their mind: says so, backs away to their place, wants another floor', r['no'] and r['dest'] != 12 and r['back'][2] == 'standing' and abs(abs(r['back'][0]) - 0.62) < 0.15 and r['back'][1] > 0.45, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; CW.scene(['worker'], null, null, { dest: 1 }); C.CREW.go.empty = 1; CW.until(() => g.passengers[0].state === 'leaving', 900); CW.step(20); o.z = +g.passengers[0].z.toFixed(2); g.pressClose(); o.state = g.passengers[0].state; o.game = g.state; o.said = C.log.at(-1)[1]; o.shut = CW.until(() => g.state === 'descending', 600); o.still = g.passengers.length; C.CREW.go.empty = 0.92; return o; }''')
            check('CLOSE keeps somebody who is still inside, and they mind', r['state'] == 'standing' and r['game'] == 'closing' and r['shut'] and r['still'] == 1, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; CW.scene(['worker'], null, null, { dest: 1 }); C.CREW.go.empty = 1; CW.until(() => g.passengers[0].z < -0.85, 900); g.pressClose(); o.game = g.state; CW.step(60 * 5); g.pressClose(); o.then = g.state; C.CREW.go.empty = 0.92; return o; }''')
            check('CLOSE with somebody in the doorway: the doors stay open until they are through', r['game'] == 'open' and r['then'] == 'closing', r)
            r = await ev('''() => { const { g, C } = CW, o = {}; C.CREW.go.human = 1; CW.scene(['nurse', 'worker'], 'commuter', 'human', { dest: 1 }); const p = g.passengers[0]; p.crew.off = null; CW.until(() => g.state === 'open'); p.crew.off.t = -99; CW.until(() => g.visitor && g.visitor.z > -7, 1500); p.crew.off.t = 0; CW.step(60); o.stage = p.crew.off.stage; o.boarded = CW.until(() => !g.visitor, 1500); o.leaves = CW.until(() => !g.passengers.includes(p) || p.z < -1.4, 900); o.shut = CW.until(() => g.state === 'descending', 1200); o.aboard = g.passengers.length; C.CREW.go.human = 0.7; return o; }''')
            check('somebody is coming in: the one getting off waits, then both pass', r['stage'] == 'hold' and r['boarded'] and r['leaves'] and r['shut'] and r['aboard'] == 2, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; C.CREW.advice = 1; CW.scene(['nurse', 'hoodie'], 'stare', 'monster'); CW.until(() => C.log.length > 0, 60 * 20); CW.step(40); const p = g.passengers.find(q => q.crew.point); o.said = C.log.map(q => q[1]); o.arm = p && +Math.min(p.inst.h.armL.shoulder.rotation.x, p.inst.h.armR.shoulder.rotation.x).toFixed(2); o.p = p && [p.x, p.z]; C.CREW.advice = 0.32; return o; }''')
            await shot('crew_advice.png', 0.7 if r['p'] and r['p'][0] < 0 else -0.7, -0.05)
            await ev('''() => { DBG.camera.position.set(0, 1.6, 0.8); DBG.look(0, -0.05); for (let i = 0; i < 40; i++) DBG.crew.settle(1 / 60); DBG.look(0, -0.05); }'''); await pg.screenshot(path=os.path.join(OUT, 'crew_advice2.png')); await ev('DBG.camera.position.set(0, 1.6, 0)')
            check('advice: speaks and points at the hall', r['said'] and r['arm'] is not None and r['arm'] < -1.2, r)
            for k in range(5):
                r = await ev('''(k) => { const { g, C } = CW, E = DBG.events, o = {}; C.CREW.help = 1; g.eventsOn = true; CW.scene([['worker', 'commuter', 'nurse'], ['schoolgirl'], ['old-man'], ['salaryman'], ['hoodie']][k], 'smiler', 'monster', { night: 1 }); g.schedule[0].event = 'door'; for (const p of g.passengers) p.crew.temper = 'sharp'; CW.until(() => g.visitor.z > -2.2, 1500); g.pressClose(); o.jam = CW.until(() => E.active === 'door', 600); o.help = CW.until(() => g.passengers.some(p => p.crew.helpK > 0.9), 300); const p = g.passengers.find(q => q.crew.help); o.p = p && [+p.x.toFixed(2), +p.z.toFixed(2)]; o.said = C.log.map(q => q[1]); return o; }''', k)
                if k == 0: await shot('crew_push.png', 0.45 if r['p'] and r['p'][0] < 0 else -0.45, -0.12)
                r['shut'] = await ev('() => { const E = DBG.events; E.hold = true; const t = CW.until(() => E.active !== "door", 900); E.hold = false; CW.step(120); CW.g.eventsOn = false; CW.C.CREW.help = 0.8; return [t, CW.g.passengers.map(p => p.crew.help)]; }')
                check(f'jammed doors {k}: somebody with free hands leans on them (and goes back)', ((r['help'] is not None) != (k in (2, 3))) and r['shut'][0] and not any(r['shut'][1]), r)
            r = await ev('''() => { const { g, C } = CW, o = {}; C.CREW.chat = 1; C.CREW.accuse = 1; CW.scene(['worker', 'schoolgirl'], null, null); CW.until(() => g.state === 'open'); g.pressClose(); CW.until(() => C.log.length > 0, 60 * 12); CW.step(45); const p = g.passengers.find(q => q.crew.point); o.said = C.log.map(q => q[1]); if (p) { const q = p.crew.point.at, o2 = p.inst.object, d = new CW.T.Vector3(q.x - p.x, 0, q.z - p.z).normalize(); o.aim = +(Math.sin(o2.rotation.y) * d.x + Math.cos(o2.rotation.y) * d.z).toFixed(2); } C.CREW.chat = 0.42; C.CREW.accuse = 0.3; return o; }''')
            await ev('''() => { DBG.camera.position.set(0, 1.62, -0.75); DBG.look(Math.PI, -0.1); for (let i = 0; i < 30; i++) DBG.crew.settle(1 / 60); DBG.look(Math.PI, -0.1); }'''); await pg.screenshot(path=os.path.join(OUT, 'crew_accuse.png')); await ev('DBG.camera.position.set(0, 1.6, 0)')
            check('accuses another passenger, turned to them and pointing', r.get('aim', 0) > 0.75, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; const count = (night, taken) => { let n = 0, imp = 0; for (let s = 1; s <= 120; s++) { CW.scene(['nurse'], null, null, { night }); g.features = { ...g.features, impostors: night > 1 ? 1 : 0 }; C.reset(s); const p = g.passengers[0]; g.stats.saved = 1; p.crew.lost = taken; C.gone(p); const e = g.schedule.find(q => q.back); if (e) { n++; imp += !!e.impostor; if (e.seed !== p.crew.seed || e.def !== p.crew.def) n = -999; } } return [n, imp]; }; o.safe = count(2, false); o.taken = count(2, true); o.n1 = count(1, true); return o; }''')
            check('comes back later: same face; after a safe exit always themselves, after the hall always not; night 1 never', 35 < r['safe'][0] < 75 and r['safe'][1] == 0 and r['taken'][0] > 60 and r['taken'][1] == r['taken'][0] and r['n1'][0] == 0, r)
            r = await ev('''() => { const { g, C } = CW, o = {}; CW.scene(['nurse', 'worker'], 'hoodie', 'human', { dest: 1 }); CW.until(() => C.plates.some(p => p.who), 900); g.pause(); o.hidden = C.plates.every(p => !p.m.visible); DBG.menu.onAction('resume'); o.back = C.plates.some(p => p.m.visible); DBG.menu.onAction('restart'); o.clean = C.plates.every(p => !p.m.visible) && !g.passengers.length; return o; }''')
            check('pause hides the plates, resume brings them back, restart clears', all(r.values()), r)
            r = await ev('() => CW.bad'); check('scenes: nobody in the doors, no jumps, nobody stuck', not r, r)
        # ---- whole runs ----
        runs = []
        for i in range(int(os.environ.get('RUNS', '10'))):
            for dev in ([{}] if i % 3 else [{'crew': 'busy'}]):
                n = 1 + i % 4; q = await ev(f'() => CW.play({1000 + i * 7717}, {n}, {__import__("json").dumps(dev)})'); q['n'] = n; runs.append(q)
                print('  run', n, dev, q['state'], q['min'], 'min', {k: v for k, v in q['stats'].items() if v}, 'lines', len(q['said']), 'back', q['back'], q['kinds'], flush=True)
        r = await ev('() => ({ bad: CW.bad, max: CW.max, n: CW.n })')
        check('whole runs, frame by frame: nobody in moving doors or walls, no jumps or spins, nobody stuck, nothing hangs', not r['bad'], r)
        check('every run reaches an end', all(q['state'] in ('win', 'gameover') for q in runs), [q['state'] for q in runs])
        allsaid = [s for q in runs for s in q['said']]
        if runs: check('runs differ: different mixes, many different lines, people get home', len({q['kinds'] for q in runs}) == len(runs) and len(set(allsaid)) > min(25, 6 * len(runs)) and sum(q['stats']['home'] for q in runs) >= len(runs), (len(set(allsaid)), sum(q['stats']['home'] for q in runs), sum(q['stats']['lost'] for q in runs)))
        r = await ev('''() => { const R = DBG.renderer, out = []; for (let k = 0; k < 5; k++) { CW.play(5555, 1, { crew: 'busy', length: 5 }); CW.g.toTitle(); DBG.menu.hide(); R.render(DBG.scene, DBG.camera); out.push(R.info.memory.geometries + '/' + R.info.memory.textures); } return out; }''')
        check('the same run again and again frees everything', len(set(r[2:])) == 1, r)
        check('no errors', not errs, errs[:6]); print('ALL PASS' if not bad else f'FAIL: {bad}'); await b.close()
asyncio.run(main())
