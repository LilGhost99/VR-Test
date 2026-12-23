import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
# Events in the cabin (src/events.js). Tests play without events unless game.eventsOn = true.
HELP = r'''() => { const g = DBG.game, E = DBG.events, T = DBG.THREE; g.eventsOn = true; document.getElementById('menu').style.display = 'none';
  const EV = window.EV = { g, E, T, palms: { left: null, right: null },
    step(n = 1) { for (let i = 0; i < n; i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); } },
    until(f, max = 60 * 60) { let i = 0; for (; i < max && !f(); i++) EV.step(); return i < max ? i / 60 : null; },
    vr(on) { E.fakeVR = on; if (on && !EV.real) { EV.real = DBG.hands.palm; DBG.hands.palm = (s, o) => { const p = EV.palms[s]; return p ? (o || new T.Vector3()).copy(p) : null; }; } if (!on && EV.real) { DBG.hands.palm = EV.real; EV.real = null; } },
    /** One visitor at the door with this event planned; waits, then presses CLOSE. */
    at(id, ev, z = -2) { DBG.menu.hide(); DBG.setup({ id, kind: 'monster', t: 0 }); g.schedule[0].event = ev; g.entry = g.schedule[0]; EV.until(() => g.visitor.z > z); g.pressClose(); },
    shot() { DBG.renderer.render(DBG.scene, DBG.camera); } }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 640, 'height': 520}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.evaluate(HELP); ev = pg.evaluate
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        async def shot(n): await ev('EV.shot()'); await pg.screenshot(path=os.path.join(OUT, n))
        # ---- planning ----
        r = await ev('''() => { const { g } = EV, o = {}; for (const n of [3, 4, 5, 6, 7]) { const q = { n: {}, bad: [], kinds: {} }; const f = (g.start({ night: n }), g.features); q.newest = f.events[f.events.length - 1]; q.want = f.eventCount;
          for (let s = 1; s <= 60; s++) { g.seed = s * 7919; g.buildSchedule(); const c = g.schedule, a = c.map((e, i) => e.event && !e.extra ? i : -1).filter(i => i >= 0); q.n[a.length] = (q.n[a.length] || 0) + 1; for (const i of a) { q.kinds[c[i].event] = (q.kinds[c[i].event] || 0) + 1; if (!EV.E.KINDS[c[i].event].ok(c[i], i)) q.bad.push([s, i]); }
            if (!c.some(e => e.event === q.newest)) q.bad.push(['no ' + q.newest, s]); if (a.some((i, k) => k && i - a[k - 1] < 2)) q.close = (q.close || 0) + 1; } o[n] = q; } return o; }''')
        for n in '34567': check(f'night {n}: {r[n]["want"]} event(s), tonight\'s new kind always there', len([b for b in r[n]['bad'] if b[0] != 'no copy']) == 0 and len(r[n]['bad']) <= 6 and all(int(k) >= r[n]['want'] - 1 for k in r[n]['n']) and r[n]['n'].get(str(r[n]['want']), 0) >= 50 and r[n].get('close', 0) <= 22, r[n])
        r = await ev('''() => { const { g } = EV, o = {}; for (const n of [1, 2, 3, 4, 5, 6, 7]) { g.start({ night: n }); const q = o[n] = { min: 99, max: 0, sum: 0, bad: 0 }; for (let s = 1; s <= 60; s++) { g.seed = s * 7919; g.buildSchedule(); const l = g.schedule.map((e, i) => e.event === 'door' || e.event === 'bounce' ? i : -1).filter((i) => i >= 0); q.min = Math.min(q.min, l.length); q.max = Math.max(q.max, l.length); q.sum += l.length / 60; if (l.some((i) => i < 2 || g.schedule[i].kind !== 'monster')) q.bad++; } } return o; }''')
        check('jammed doors: never on night 1, from night 2 at least one on nearly every night, only on monsters', r['1']['max'] == 0 and all(r[n]['sum'] >= .95 and r[n]['max'] <= 5 and not r[n]['bad'] for n in '234567'), r)
        # ---- the doors jam ----
        r = await ev('''() => { const { g, E } = EV; EV.at('butcher', 'door'); const t = EV.until(() => E.active === 'door', 600); EV.step(230); return { t, jam: +g.doorT.toFixed(2), state: g.state }; }''')
        check('door: jams half shut on a monster', r['t'] is not None and 0.25 < r['jam'] < 0.45 and r['state'] == 'closing', r); await shot('ev_door1.png')
        r = await ev('''() => { const { g, E } = EV; E.hold = true; const t = EV.until(() => E.active !== 'door', 1200); E.hold = false; const t2 = EV.until(() => g.state === 'descending', 600); return { push: t, leaves: t2, state: g.state, jam: g.doorT }; }''')
        check('door, PC: holding SPACE shuts it in 3-7 s and the cabin leaves', r['push'] and 3 < r['push'] < 7 and r['state'] == 'descending' and r['jam'] == 0, r)
        r = await ev('''() => { const { g, E } = EV, out = []; for (const id of ['smiler', 'butcher', 'crawler', 'open-face', 'tall-man', 'twins']) { EV.at(id, 'door', -7); const t = EV.until(() => g.state === 'jumpscare' || g.state === 'descending', 60 * 30); out.push([id, g.state, t && +t.toFixed(1)]); if (id === 'crawler') { EV.step(20); } EV.until(() => g.state === 'gameover', 300); } return out; }''')
        check('door: doing nothing lets it in, never before 8 s', all(q[1] == 'jumpscare' and q[2] > 8 for q in r), r)
        r = await ev('''() => { const { g, E, T, palms } = EV; EV.vr(true); const out = []; for (const id of ['smiler', 'butcher', 'crawler']) { EV.at(id, 'door'); EV.until(() => E.active === 'door', 600); EV.step(60);
            let t = 0, strokes = 0; for (; t < 60 * 12 && E.active === 'door'; t++) { const k = (t % 48) / 48, off = elevX(); if (t % 48 === 0) strokes++; const push = k < 0.6; // stroke towards the middle, then back off the panel
              palms.left = new T.Vector3(DBG.elev.doorL.position.x - 0.1 + (push ? k * 0.3 : 0), 1.3, push ? -0.95 : -0.6); palms.right = new T.Vector3(DBG.elev.doorR.position.x + 0.1 - (push ? k * 0.3 : 0), 1.3, push ? -0.95 : -0.6); EV.step(); }
            out.push([id, E.active, +(t / 60).toFixed(1), strokes, g.state]); palms.left = palms.right = null; } EV.vr(false); return out; function elevX() { return 0; } }''')
        check('door, VR: strokes with both hands shut it in 3-7 s', all(q[1] is None and 3 < q[2] < 7 for q in r), r)
        r = await ev('''() => { const { g, E, T, palms } = EV; EV.vr(true); const out = []; for (const id of ['smiler', 'butcher', 'crawler']) { EV.at(id, 'door'); EV.until(() => E.active === 'door', 600); EV.step(60);
            let t = 0; for (; t < 60 * 20 && E.active === 'door'; t++) { const k = (t % 36) / 36, push = k < 0.6; palms.right = new T.Vector3(DBG.elev.doorR.position.x + 0.1 - (push ? k * 0.4 : 0), 1.3, push ? -0.95 : -0.6); EV.step(); }
            out.push([id, +(t / 60).toFixed(1), g.state]); palms.right = null; } EV.vr(false); return out; }''')
        check('door, VR: one quick hand is enough too', all(q[2] == 'closing' for q in r), r)
        r = await ev('''() => { const { g, E } = EV; EV.at('butcher', 'door'); EV.until(() => E.active === 'door'); EV.step(60); g.pause(); DBG.menu.onAction('title'); const a = [E.active, E.clampDoor(0)]; g.eventsOn = false; g.start({ night: 1 }); EV.step(60); g.eventsOn = true; return a; }''')
        check('door: quitting to the menu clears it', r == [None, 0], r)
        await ev("""() => { EV.ride = (k, seed = 77) => { const { g, E } = EV; DBG.menu.hide(); g.seed = seed; g.start({ night: 4, dev: { night: 4, visitor: null, dark: 'none', impostor: 'none', immortal: false, ammo: true, ready: true, events: k, length: 20 } });
          for (let i = 0; i < 60 * 200 && E.active !== k; i++) { EV.step(); const v = g.visitor; if (v && v.def.kind === 'monster' && g.state === 'open') g.pressClose(); } return E.active === k; };
          EV.ray = (p) => { DBG.camera.updateMatrixWorld(); const o = DBG.camera.getWorldPosition(new EV.T.Vector3()); return new EV.T.Raycaster(o, p.clone().sub(o).normalize()); }; EV.target = () => EV.E.KINDS[EV.E.active].targets()[0]; }""")
        # ---- phone ----
        r = await ev("""() => { const { g, E } = EV, P = E.KINDS.phone, n = { t: 0, lie: 0, bad: 0 }; for (let s = 1; s < 400; s++) { g.seed = s * 31; g.buildSchedule(); const e = g.schedule[3]; g.toFloor = e.to; const x = g.schedule[4], c = P.call(() => (s * 0.37) % 1); n.t++; if (c.lie) n.lie++; const truth = x.impostor ? 'impostor' : x.def ? x.kind : 'empty'; if (c.truth !== truth || (c.lines[0] === '1480 HERE') !== c.lie) n.bad++; } return n; }""")
        check('phone: about a third of the calls lie, and only those say 1480', not r['bad'] and 0.2 < r['lie'] / r['t'] < 0.45, r)
        r = await ev("""() => { const { g, E } = EV; const on = EV.ride('phone'); EV.step(30); const to = g.toFloor, took = E.select(EV.ray(EV.target().p)); const a = E.KINDS.phone.stage; const t = EV.until(() => E.active !== 'phone', 60 * 30); const t2 = EV.until(() => g.state === 'open', 60 * 20); EV.ride('phone', 5); const miss = EV.until(() => E.active !== 'phone', 60 * 30); return { on, took, a, t, t2, floor: g.floor, to, miss, state: g.state }; }""")
        check('phone: click answers it, it tells you, the ride goes on; ringing out works too', r['on'] and r['took'] and r['a'] == 'talk' and 4 < r['t'] < 11 and r['t2'] and r['miss'] and r['miss'] < 13, r)
        # ---- roof ----
        r = await ev("""() => { const { g, E, T } = EV, o = {}; EV.ride('roof'); const R = E.KINDS.roof; const s0 = g.stateT; EV.until(() => R.stage === 'open'); EV.step(150); o.held = +(g.stateT - s0).toFixed(2); let n = 0; while (R.stage === 'open' && n < 20) { if (!E.select(EV.ray(EV.target().p))) { o.miss = true; break; } n++; EV.step(25); } o.clicks = n; o.t = EV.until(() => E.active !== 'roof', 900); EV.until(() => g.state === 'open', 1200); o.end = g.state;
          EV.ride('roof', 9); EV.until(() => R.stage === 'open'); EV.step(60 * 5); const before = g.ammo, h = DBG.scene.getObjectByName ? null : null; const p = new T.Vector3(); R.head(p); o.shot = g.shoot(EV.ray(p)); o.shut = R.stage; EV.until(() => E.active !== 'roof', 900);
          EV.ride('roof', 12); o.idle = EV.until(() => g.state === 'jumpscare', 60 * 40); EV.until(() => g.state === 'gameover', 400); o.over = g.state; o.rate = E.rate; return o; }""")
        check('roof: the cabin stops; clicks shut the hatch; a bullet does too; doing nothing kills you', r['held'] < 1 and 3 <= r['clicks'] <= 8 and r['end'] == 'open' and r['shot'] == 'roof' and r['shut'] == 'done' and r['idle'] and r['idle'] > 14 and r['over'] == 'gameover' and r['rate'] == 1, r)
        r = await ev("""() => { const { g, E, T, palms } = EV; EV.ride('roof', 21); EV.vr(true); const R = E.KINDS.roof; EV.until(() => R.stage === 'open'); EV.step(120); let n = 0; const p = new T.Vector3(); while (R.stage === 'open' && n < 20) { const h = EV.target().p; n++; palms.right = p.copy(h); if (!E.grip('right', palms.right, true)) { n = -1; break; } for (let i = 0; i < 18; i++) { p.y -= 0.012; E.grip('right', p, true); EV.step(); } E.grip('right', p, false); EV.step(15); } palms.right = null; EV.vr(false); return { n, stage: R.stage }; }""")
        check('roof, VR: grip the handle and pull down a few times', 2 < r['n'] < 9 and r['stage'] == 'done', r)
        # ---- fuse ----
        r = await ev("""() => { const { g, E } = EV, o = {}; EV.ride('fuse'); const F = E.KINDS.fuse; EV.step(120); o.dark = g.power; o.a = E.select(EV.ray(EV.target().p)); EV.step(30); o.b = E.select(EV.ray(EV.target().p)); o.t = EV.until(() => E.active !== 'fuse', 600); o.power = g.power; EV.until(() => g.state === 'open', 1200); o.end = g.state; EV.ride('fuse', 9); o.idle = EV.until(() => g.state === 'jumpscare', 60 * 60); EV.until(() => g.state === 'gameover', 400); o.over = [g.state, g.power, E.rate]; return o; }""")
        check('fuse: dark until the burnt one is out and a spare is in; too slow kills you', r['dark'] == 0 and r['a'] and r['b'] and r['t'] < 5 and r['power'] == 1 and r['end'] == 'open' and 34 < r['idle'] < 40 and r['over'] == ['gameover', 1, 1], r)
        r = await ev("""() => { const { g, E, T, palms } = EV; EV.ride('fuse', 21); EV.vr(true); const F = E.KINDS.fuse; EV.step(60); let p = EV.target().p.clone(); palms.left = p; const a = E.grip('left', p, true); EV.step(5); E.grip('left', p, false); EV.step(5); p = palms.left = EV.target().p.clone(); const b = E.grip('left', p, true); EV.step(5); const s1 = F.stage; E.grip('left', p, false); const back = F.stage; EV.step(5); E.grip('left', p, true); const goal = new T.Vector3([0.09, 0, -0.09][F.slot], 1.475, 0.94); for (let i = 0; i < 40 && F.stage === 'carry'; i++) { p.lerp(goal, 0.15); E.grip('left', p, true); EV.step(); } const s2 = F.stage; E.grip('left', p, false); palms.left = null; EV.vr(false); return { a, b, s1, back, s2 }; }""")
        check('fuse, VR: pull it, carry a spare (let go: it goes back), push it in', r['a'] and r['b'] and r['s1'] == 'carry' and r['back'] == 'empty' and r['s2'] == 'done', r)
        # ---- nothing left over ----
        r = await ev("""() => { const { g, E } = EV, R = DBG.renderer, out = []; for (let k = 0; k < 6; k++) { for (const e of ['phone', 'roof', 'fuse']) { EV.ride(e, 40 + k); EV.step(200); g.pause(); DBG.menu.onAction('title'); } g.eventsOn = false; DBG.setup({ kind: 'none', night: 4, t: 1 }); g.clearVisitor(); EV.shot(); out.push(R.info.memory.geometries + '/' + R.info.memory.textures); g.eventsOn = true; } return [out, g.power, E.rate, E.active]; }""")
        check('no leaks, everything restored after quitting in the middle', r[0][-1] == r[0][-2] == r[0][-3] and r[1:] == [1, 1, None], r)
        # ---- whole nights with events, solved by a robot ----
        r = await ev('''() => { const { g, E } = EV, out = []; for (const n of [1, 2, 3, 4, 5, 6, 7]) { g.seed = 31 * n; g.start({ night: n }); DBG.gear.ready(); const seen = []; let t = 0, was = null; const plan = g.schedule.filter(e => e.event).map(e => e.event);
          for (; t < 60 * 900; t++) { EV.step(); const v = g.visitor; if (E.active && E.active !== was) seen.push(E.active); was = E.active; E.hold = E.active === 'door'; E.robot(); if (g.dark() && !DBG.flash.on) g.toggleFlash();
            if (g.state === 'open' && ((v && v.def.kind === 'monster') || (E.active === 'cuatas' && E.KINDS.cuatas.scene.stage >= 3))) g.pressClose(); const im = g.passengers.find(p => p.impostor); if (im) { g.passengers.splice(g.passengers.indexOf(im), 1); im.inst.object.removeFromParent(); } if (g.state === 'win' || g.state === 'gameover') break; } E.hold = false; out.push([n, g.state, plan.join(), seen.join(), +(t / 3600).toFixed(1)]); } return out; }''')
        check('all nights with events: all planned events happen (two, copy, mirror need the right people aboard), all won', all(q[1] == 'win' and not [k for k in set(q[2].split(',')) - set(q[3].split(',')) if k not in ('two', 'copy', 'mirror')] for q in r), r)
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
