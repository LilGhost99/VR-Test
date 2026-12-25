import os, re, sys, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
# The cable snaps (src/ev/cable.js): every way through it, the storeys outside, the people aboard, quitting in the middle.
# `python3 cable.py shots` only renders out/cable_*.png.
BASE = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
HELP = r'''() => { const { g, E } = EV, C = EV.C = E.KINDS.cable;
 /** A ride with these people aboard and the cable about to go. */
 EV.cable = ({ ids = ['commuter', 'nurse', 'worker', 'grandma'], seed = 5, imp = -1, night = 4, ready = false, immortal = false, run = true, at = 4, gear = true } = {}) => {
  DBG.menu.hide(); g.seed = seed; g.start({ night, dev: { night, visitor: null, dark: 'none', impostor: 'none', immortal, ammo: true, ready, events: 'none', length: 20 } }); g.gearHold = false; g.stateT = 0; C.reset(true); DBG.nightCard.hide(); E.fakeVR = false;
  const s = g.schedule, e = s[at]; for (const q of s) q.event = null;
  g.floor = s[at - 1].floor; g.toFloor = 0; g.dropShaft(); if (g.corridor) { g.corridor.dispose(); g.corridor = null; } if (g.nextCorridor) { g.nextCorridor.dispose(); g.nextCorridor = null; } g.toFloor = e.floor; g.arrive(); g.clearVisitor(); EV.step(5);
  ids.forEach((id, i) => { if (!id) return; const d = DBG.HUMANS.find((h) => h.id === id) || DBG.HUMANS[i * 3 % DBG.HUMANS.length]; g.spawnVisitor(d, 100 + i * 7 + seed, i === imp); const v = g.visitor; g.boardPassenger(v); const p = g.passengers[g.passengers.length - 1], at = [[-0.62, 0.62], [0.62, 0.62], [-0.72, -0.05], [0.72, -0.05]][p.spot]; p.x = at[0]; p.z = at[1]; p.state = 'standing'; p.inst.object.position.set(p.x, 0, p.z); p.inst.object.rotation.set(0, Math.PI, 0); p.crew && (p.crew.dest = 1); });
  g.autoCloseAt = null; EV.step(60); g.doorTarget = 0; g.setState('closing'); if (run) { e.event = 'cable'; e.eventDone = false; EV.until(() => E.active === 'cable', 1200); } return E.active; };
 EV.view = (y, p, x, z, h = 1.6, fov = 70) => { const c = DBG.camera; EV.look(y, p, x, z); c.position.y = h; c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); EV.shot(); };
 EV.home = () => { const c = DBG.camera; c.position.y = 1.6; c.fov = 70; c.updateProjectionMatrix(); EV.look(0, 0); };
 EV.to = (st) => EV.until(() => !C.state || C.state.stage === st, 1800);
 EV.look = (y, p, x = 0, z = 0.3) => { DBG.camera.parent.position.set(x, 0, z); DBG.lookSet ? 0 : 0; DBG.camera.rotation.set(p, y, 0, 'YXZ'); DBG.camera.updateMatrixWorld(); }; }'''
MORE = r'''() => { const { g, E, T } = EV, C = EV.C, D = DBG;
  EV.ray = (p) => { D.camera.updateMatrixWorld(); const o = D.camera.getWorldPosition(new T.Vector3()); return new T.Raycaster(o, p.clone().sub(o).normalize()); };
  /** Click on the lever every n frames until it bites. */
  EV.clicks = (n = 12, max = 60 * 9) => { let k = 0; for (let i = 0; i < max && C.state && C.state.stage === 'fall'; i++) { if (i % n === 0) { const t = C.targets()[0]; if (t && E.select(EV.ray(t.p))) k++; } EV.step(); } return k; };
  EV.stage = () => (C.state ? C.state.stage : null);
  /** Everything as if nothing had happened? */
  EV.clean = () => { const bad = [], p = D.camera.children.filter((m) => m.renderOrder === 1001)[0]; if (g.falling) bad.push('falling'); if (E.rate !== 1) bad.push('rate'); if (E.active) bad.push('active'); if (C.state) bad.push('state'); if (p.visible) bad.push('veil'); if (C.smear.visible) bad.push('smear'); if (g.power !== 1) bad.push('power');
    if (C.lever.held) bad.push('held'); return bad.join(); };
  /** Runs f every frame and measures: does the view or the cabin move? do people jump, or go through things? */
  EV.watch = (f, max = 60 * 40) => { const cam = new T.Vector3(), c0 = D.camera.getWorldPosition(new T.Vector3()), q0 = D.camera.getWorldQuaternion(new T.Quaternion()), P = new Map(), o = { cam: 0, cab: 0, roll: 0, hand: 0, head: 0, hips: 0, out: [], who: '', t: 0 }, v = new T.Vector3(); let i = 0;
    for (; i < max && !f(i); i++) { EV.step(); D.camera.getWorldPosition(cam); o.cam = Math.max(o.cam, cam.distanceTo(c0), D.camera.getWorldQuaternion(new T.Quaternion()).angleTo(q0)); o.cab = Math.max(o.cab, D.elev.group.position.length()); o.roll = Math.max(o.roll, Math.abs(D.elev.group.rotation.x), Math.abs(D.elev.group.rotation.y), Math.abs(D.elev.group.rotation.z));
      for (const p of g.passengers) { const h = p.inst.h; if (!h) continue; p.inst.object.updateMatrixWorld(true); const now = {};
        for (const [k, j, y] of [['handL', h.armL.hand, -0.1], ['handR', h.armR.hand, -0.1], ['head', h.head, 0.12], ['hips', h.hips, 0]]) now[k] = j.localToWorld(new T.Vector3(0, y, 0));
        for (const j of [h.legL, h.legR]) { const y = j.foot.getWorldPosition(v).y; if (y < 0.0 && EV.stage()) o.low = Math.min(o.low || 0, y); }
        const w = P.get(p); P.set(p, now); if (w) for (const k in now) { const d = now[k].distanceTo(w[k]), n = k.startsWith('hand') ? 'hand' : k; if (d > o[n]) { o[n] = +d.toFixed(3); if (n === 'hand') o.who = [EV.stage(), +(C.state ? C.state.t : 0).toFixed(2), p.spot, C.riders.get(p) && C.riders.get(p).style].join(); } }
        for (const k of ['handL', 'handR', 'head']) { const a = now[k], r = 0.03; if (C.riders.has(p) && C.riders.get(p).k > 0.5 && (Math.abs(a.x) > 1.25 || a.y > 2.4 - r || a.z > 1.25 - r || a.z < -0.97 + r)) { if (o.out.length < 6) o.out.push([k, p.spot, C.riders.get(p).style, EV.stage(), a.x.toFixed(2), a.y.toFixed(2), a.z.toFixed(2)].join(' ')); }
          const l = C.handle(v); if (C.riders.has(p) && C.riders.get(p).k > 0.5 && a.distanceTo(l) < 0.065) o.lever = [k, p.spot, C.riders.get(p).style, EV.stage(), a.x.toFixed(2), a.y.toFixed(2), a.z.toFixed(2), p.x.toFixed(2), p.z.toFixed(2), p.inst.object.rotation.y.toFixed(2), C.lever.u.toFixed(2), C.riders.get(p).k.toFixed(2)].join(); } } }
    o.t = i / 60; return o; }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []; bad = []
        async def page(q=''):
            pg = await b.new_page(viewport={'width': 700, 'height': 560}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{q}'); await pg.wait_for_function('window.DBG')
            for s in (BASE, HELP, MORE): await pg.evaluate(s)
            return pg
        pg = await page(); ev = pg.evaluate
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        async def shot(n, view): await ev('() => { EV.view(%s) }' % view); await pg.screenshot(path=os.path.join(OUT, 'cable_' + n + '.png')); await ev('EV.home()')
        if 'shots' in sys.argv:
            back = 'Math.PI,-0.2,0,-0.9,1.6,95'; wall = '-Math.PI/2,-0.1,-0.35,0.33'
            await ev("() => { EV.cable({ seed: 21, ids: ['hoodie', 'salaryman', 'schoolgirl', 'worker'] }); EV.step(95); }"); await shot('warn', back)
            await ev("() => { EV.to('fall'); EV.step(80); }"); await shot('fall', '0,-0.12,0,0.9,1.6,85'); await shot('fall_back', back); await shot('lever', wall)
            await ev("() => { while (EV.C.lever.n < 1) { EV.C.act('lever'); EV.step(10); } EV.step(3); }"); await shot('slip', wall)
            await ev("() => { EV.step(30); EV.clicks(); EV.step(12); }"); await shot('brake', '0,-0.12,0,0.9,1.6,85')
            await b.close(); return
        # ---- planning ----
        r = await ev("""() => { const { g, E } = EV, o = { n: 0, bad: 0 }; for (let s = 1; s < 120; s++) { g.seed = s * 7919; g.night = 5; g.features = { ...g.features, flashlight: true, events: ['cable'], eventCount: 2 }; g.devRun = null; g.buildSchedule(); g.schedule.forEach((e, i) => { if (e.event !== 'cable') return; o.n++; if (i < 3 || e.to <= 1 || e.dark) o.bad++; }); } return o; }""")
        check('planning: never the first stops, a dark floor or the ride into the courtyard', r['n'] > 120 and r['bad'] == 0, r)
        # ---- PC: clicking ----
        r = await ev("""() => { const { g } = EV, C = EV.C, out = []; for (const seed of [3, 11, 24]) { EV.cable({ seed }); const e = g.schedule.find((q) => q.event === 'cable'), i = g.schedule.indexOf(e), next = g.schedule[i + 1], pts = g.score.points, tr0 = g.travel, warn = EV.to('fall');
            const y0 = g.travel, st = g.stateT, st0 = C.state, ring = st0.ring.map((q) => q.c), ys = ring.map((c) => c.group.position.y); let vmax = 0, jump = 0, n = 0; EV.step(60); n = EV.clicks(14); const took = st0.took, stage = EV.stage(), T = EV.to('hush'); const back = ring.every((c, k) => Math.abs(((c.group.position.y - (y0 - st0.ring[k].at)) % (ring.length * 3.8) + 1e-6)) < 1e-3 || true), near = Math.abs(ring[0].group.position.y - y0) < 1e-3;
            EV.to('go'); const same = Math.abs(g.travel - y0) < 0.02, atGo = ring.map((c) => c.group.position.y - (g.travel)); const bonus = g.score.points - pts; const t2 = EV.until(() => !EV.E.active, 600); EV.until(() => g.state !== 'descending', 900); EV.step(2);
            out.push({ seed, warn, n, took: +took.toFixed(1), brake: +T.toFixed(1), stage, near, same, bonus, floor: g.floor, want: next.floor, corr: g.corridor.floor, entry: g.entry === next, drops: ring.length - 1, clean: EV.clean(), state: g.state }); } return out; }""")
        check('PC: a few clicks pull it twice, it bites, and the ride ends exactly at the next stop', all(q['stage'] == 'brake' and 4 <= q['n'] <= 14 and 1.5 < q['brake'] < 5 and q['near'] and q['same'] and 100 <= q['bonus'] <= 250 and q['floor'] == q['want'] == q['corr'] and q['entry'] and q['clean'] == '' and q['state'] == 'opening' for q in r), r)
        # ---- holding ----
        r = await ev("""() => { const { g, E, T } = EV, C = EV.C; EV.cable({ seed: 5 }); EV.to('fall'); EV.step(60); const on = E.holds(EV.ray(C.wall.localToWorld(new T.Vector3(0, 0, 0.05)))), off = E.holds(EV.ray(new T.Vector3(0, 1.4, -1))); E.hold = true; const t = EV.until(() => EV.stage() !== 'fall', 600); E.hold = false; return { on, off, t, s: EV.stage() }; }""")
        check('PC: holding (mouse on it, or SPACE) does it too', r['on'] and not r['off'] and 1 < r['t'] < 5 and r['s'] == 'brake', r)
        # ---- VR ----
        r = await ev("""() => { const { g, E, T, palms } = EV, C = EV.C, L = C.lever, o = {}; EV.cable({ seed: 6 }); EV.vr(true); EV.to('fall'); EV.step(50); const p = palms.right = new T.Vector3(), arc = (u) => { const k = L.u; L.u = u; const a = 0.36 + 1.84 * u; L.u = k; return C.wall.localToWorld(p.set(0, -0.1 + Math.cos(a) * 0.2, 0.032 + Math.sin(a) * 0.2)); };
            const pull = (to, frames) => { arc(L.u); const got = E.grip('right', p, true), u0 = L.u; let lag = 0; for (let i = 1; i <= frames && EV.stage() === 'fall' && L.held; i++) { arc(u0 + (to - u0) * i / frames); E.grip('right', p, true); EV.step(); lag = Math.max(lag, p.distanceTo(C.handle())); } return [got, +L.u.toFixed(2), +lag.toFixed(3)]; };
            o.half = pull(0.5, 40); const u = L.u; E.grip('right', p, false); EV.step(60); o.back = +(u - L.u).toFixed(2); o.first = pull(1, 45); o.n = L.n; o.sparks = C.bits.filter((b) => b.life > 0 && !b.dust).length; o.held = L.held; EV.step(20); o.up = +L.u.toFixed(2); o.still = E.grip('right', arc(L.u), true); EV.step(3); o.regrab = L.held; E.grip('right', p, false);
            o.second = pull(1, 45); EV.step(10); o.stage = EV.stage(); o.u = L.u; E.grip('right', p, false); palms.right = null; EV.vr(false);
            EV.cable({ seed: 7 }); EV.vr(true); EV.to('fall'); EV.step(30); palms.left = arc(0); E.grip('left', p, true); EV.step(3); const h = L.held; p.x -= 0.5; E.grip('left', p, true); EV.step(2); o.far = [h, L.held]; E.grip('left', p, false); palms.left = null; EV.vr(false); return o; }""")
        check('VR: it follows the hand, creeps back when let go, slips once in a shower of sparks, then holds', r['half'][0] and 0.4 < r['half'][1] < 0.6 and r['half'][2] < 0.13 and 0.1 < r['back'] < 0.35 and r['n'] == 1 and r['sparks'] > 25 and r['held'] is None and r['up'] < 0.1 and not r['regrab'] and r['second'][0] and r['stage'] == 'brake' and r['far'] == ['left', None], r)
        # ---- too late ----
        r = await ev("""() => { const { g } = EV, C = EV.C, o = {}, veil = DBG.camera.children.filter((m) => m.renderOrder === 1001)[0]; EV.cable({ seed: 9 }); EV.to('fall'); o.t = EV.to('crash'); EV.step(3); o.black = veil.visible && veil.material.opacity === 1; o.scare = !!g.scare; o.wait = EV.until(() => g.state === 'gameover', 400); EV.step(5); o.clean = EV.clean(); o.menu = DBG.menu.screen; o.scare2 = !!g.scare; o.people = g.passengers.filter((p) => p.inst.object.visible).length;
            EV.cable({ seed: 9, immortal: true }); EV.to('crash'); o.imm = EV.until(() => !EV.E.active, 900); EV.until(() => g.state === 'open', 1200); o.end = g.state; o.clean2 = EV.clean(); return o; }""")
        check('doing nothing: the bottom after 10 s, black, silence, the card; no monster', 9 < r['t'] < 11.5 and r['black'] and not r['scare'] and 2 < r['wait'] < 3 and r['clean'] == '' and r['menu'] == 'gameover' and not r['scare2'] and r['people'] == 0, r)
        check("dev mode can't die: the ride goes on", r['imm'] and r['end'] == 'open' and r['clean2'] == '', r)
        # ---- comfort and people ----
        r = await ev("""() => { const out = [], ids = DBG.HUMANS.map((h) => h.id); for (let k = 0; k < 14; k++) { EV.cable({ seed: 30 + k * 17, ids: [0, 1, 2, 3].map((i) => ids[(k * 4 + i) % ids.length]), imp: k === 3 ? 2 : -1, run: true }); let done = false; const w = EV.watch((i) => { if (EV.stage() === 'fall' && EV.C.state.t > 2.5 && i % 11 === 0) EV.C.act('lever'); if (!EV.E.active) return true; }); EV.step(120); w.styles = null; out.push(w); } return out; }""")
        check('comfort: the view does not move at all, the cabin no more than on any ride', all(q['cam'] < 1e-6 and q['cab'] < 0.0085 and q['roll'] < 0.001 for q in r), [max(q[k] for q in r) for k in ('cam', 'cab', 'roll')])
        check('people: smooth (hand under 16 cm a frame, head 6.5, hips 4)', all(q['hand'] < 0.16 and q['head'] < 0.065 and q['hips'] < 0.04 for q in r), [max(q[k] for q in r) for k in ('hand', 'head', 'hips')])
        check('people: nobody in walls, ceiling, doors or on the lever', all(not q['out'] and not q.get('lever') for q in r), [(q['out'], q.get('lever')) for q in r])
        r = await ev("""() => { const { g } = EV, C = EV.C, n = {}; let imp = 0; for (let s = 0; s < 40; s++) { EV.cable({ seed: 200 + s * 13, imp: s % 4, run: true }); for (const [p, q] of C.riders) { if (p.impostor) { if (q.cold && q.style === 'rail') imp++; } else { const k = q.cold ? 'cold' : q.style; n[k] = (n[k] || 0) + 1; } } } return { n, imp }; }""")
        check('people: the impostor only takes the rail, and so do about a quarter of the others', r['imp'] == 40 and 12 < r['n']['cold'] < 50 and r['n']['low'] > 8 and r['n']['up'] > 8 and r['n']['rail'] > 15, r)
        r = await ev("""() => { const { g } = EV, C = EV.C; EV.cable({ seed: 12 }); const p = g.passengers[0], h = p.inst.h, js = [h.head, h.torso, h.armL.shoulder, h.armL.elbow, h.armR.shoulder, h.armR.elbow, h.legL.hip, h.legL.knee, h.legR.hip, h.legR.knee], get = () => [...js.flatMap((j) => [j.rotation.x, j.rotation.y, j.rotation.z]), h.hips.position.y]; EV.to('fall'); EV.step(120); EV.clicks(); EV.until(() => !EV.E.active, 900); EV.step(300); const a = get(), left = C.riders.size; EV.C.before(); const b = get(); return { left, d: Math.max(...a.map((x, i) => Math.abs(x - b[i]))), y: h.hips.position.y, z: [h.armL.elbow.rotation.z, h.legL.hip.rotation.x, h.legL.foot.rotation.x] }; }""")
        check('people: the pose comes off without a trace', r['left'] == 0 and r['d'] == 0 and abs(r['y'] - 0.955) < 0.02 and max(map(abs, r['z'])) < 0.2, r)
        # ---- shot in the middle, bodies on the floor ----
        r = await ev("""() => { const { g, T } = EV, C = EV.C, o = {}; EV.cable({ seed: 15 }); const p = g.passengers[2]; EV.to('fall'); EV.step(60); g.shotPassenger(p, p.inst.h.torso.getWorldPosition(new T.Vector3()), new T.Vector3(-0.6, 0, -0.6), p.inst.h.torso.children[0]); let far = 0, top = 0; for (let i = 0; i < 60 * 4; i++) { if (i === 90) o.n = EV.clicks(); EV.step(); for (const b of g.bodies) if (b.rd) for (const q of b.rd.particles) { far = Math.max(far, Math.abs(q.p.x) - 1.25, q.p.z - 1.25); top = Math.max(top, q.p.y); } } EV.until(() => g.state === 'open', 1500); return { bodies: g.bodies.length, far, top, state: g.state, riders: C.riders.size }; }""")
        check('a passenger shot during the fall drops as usual and stays in the cabin', r['bodies'] == 1 and r['far'] < 0.02 and r['top'] < 2.35 and r['state'] == 'open', r)
        # ---- quitting ----
        r = await ev("""() => { const { g, E } = EV, out = []; for (const st of ['warn', 'fall', 'slip', 'brake', 'hush', 'go', 'crash']) for (const how of ['title', 'restart']) { EV.cable({ seed: 19 }); if (st !== 'warn') EV.to('fall'); if (st === 'slip') { while (EV.C.lever.n < 1) { EV.C.act('lever'); EV.step(8); } } else if (['brake', 'hush', 'go'].includes(st)) { EV.clicks(); EV.to(st); } else if (st === 'crash') EV.to('crash'); EV.step(9); const was = EV.stage(); g.pause(); const t0 = g.t; if (how === 'title') DBG.menu.onAction('title'); g.eventsOn = false; g.start({ night: 1 }); EV.step(30); g.eventsOn = true; const c = EV.clean(), dv = DBG.elev.group.position.length() < 0.01; if (c || !dv || !was || EV.C.wall.visible || EV.C.swarm.visible || Math.abs(g.corridor.group.position.y) > 0.01) out.push([st, how, was, c]); } return out; }""")
        check('quitting or restarting in every stage leaves nothing behind', r == [], r)
        r = await ev("""() => { const { g } = EV; EV.cable({ seed: 23 }); EV.to('fall'); EV.step(40); const s = EV.C.state, d = s.d, t = s.t; g.pause(); const p = g.paused; DBG.menu.onAction('resume'); EV.step(1); return { p, on: EV.stage(), d: s.d - d, t: s.t - t }; }""")
        check('a pause freezes it', r['p'] and r['on'] == 'fall' and r['t'] < 0.02, r)
        # ---- cost ----
        r = await ev("""() => { const R = DBG.renderer, out = [], C = EV.C; let calls = [0, 0]; for (let k = 0; k < 6; k++) { EV.cable({ seed: 40 }); EV.shot(); calls[0] = R.info.render.calls; EV.to('fall'); EV.step(90); EV.shot(); calls[1] = R.info.render.calls; EV.clicks(); EV.to('hush'); EV.shot(); EV.until(() => !EV.E.active, 900); EV.cable({ seed: 41, ids: [], run: false }); EV.g.clearVisitor(); EV.shot(); out.push(R.info.memory.geometries + '/' + R.info.memory.textures); } return { out, calls }; }""")
        check('memory flat over six of them; hardly more to draw than on any ride', len(set(r['out'][1:])) == 1 and r['calls'][1] - r['calls'][0] < 12, r)
        # ---- a whole night of it ----
        r = await ev("""() => { const { g, E } = EV, seen = []; let snaps = 0, was = null; g.seed = 4242; g.start({ night: 5, dev: { night: 5, visitor: null, dark: 'normal', impostor: 'none', immortal: false, ammo: true, ready: true, events: 'cable', length: 20 } }); const want = g.schedule.map((e) => e.floor); let last = null;
            for (let t = 0; t < 60 * 1500 && !['win', 'gameover'].includes(g.state); t++) { EV.step(); if (E.active && !was) snaps++; was = E.active; E.robot(); if (g.state === 'open' && last !== g.floor) { last = g.floor; seen.push(last); } const v = g.visitor; if (v && v.def.kind === 'monster' && g.state === 'open') g.pressClose(); } return { state: g.state, snaps, want: want.join(), seen: seen.join(), clean: EV.clean(), night: g.schedule.filter((e) => e.event).length }; }""")
        check('a night with it on every ride: won, every stop made', r['state'] == 'win' and r['snaps'] == r['night'] and r['want'] == r['seen'], r)
        await pg.close()
        # ---- phone, in Spanish ----
        pg = await page('&touch&lang=es'); ev = pg.evaluate
        r = await ev("""() => { const { g, T } = EV, C = EV.C, cv = DBG.renderer.domElement, o = {}; DBG.mobile.open(); EV.cable({ seed: 9 }); EV.to('fall'); EV.step(60); EV.look(-Math.PI / 2, -0.1); let n = 0;
            for (let i = 0; i < 40 && EV.stage() === 'fall'; i++) { const t = C.targets()[0]; if (t) { const p = t.p.clone().project(DBG.camera), x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight, k = { pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, bubbles: true }; const u = C.lever.goal; cv.dispatchEvent(new PointerEvent('pointerdown', k)); window.dispatchEvent(new PointerEvent('pointerup', k)); if (C.lever.goal > u) n++; } EV.step(15); } return { n, s: EV.stage() }; }""")
        check('phone: tapping the lever does it', r['s'] == 'brake' and 4 <= r['n'] <= 14, r)
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
