"""The copy (src/ev/copy.js): two identical people, one of them false.   python3 copy.py [shots]   -> ALL PASS / out/copy_*.png"""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True); PORT = os.environ.get('PORT', '8123')
H = r'''(() => { const g = DBG.game, T = DBG.THREE, E = DBG.events, K = E.KINDS.copy; g.eventsOn = true; document.getElementById('menu').style.display = 'none'; const box = new T.Box3(), v3 = new T.Vector3();
  const C = window.CP = { g, T, E, K, bad: [], max: {}, last: new Map(),
    note(k, x) { if (C.bad.length < 20) C.bad.push([k, g.floor, g.state, x]); },
    tips(h) { return [h.armL, h.armR].map((a) => a.hand.localToWorld(new T.Vector3(0, -0.13, 0))); },
    step(n = 1) { for (let i = 0; i < n; i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); C.check(); } },
    until(f, max = 60 * 60) { let i = 0; for (; i < max && !f(); i++) C.step(); return i < max ? +(i / 60).toFixed(2) : null; },
    /** Joints and roots never jump; nobody in a wall, a door or another person. */
    check() { const S = K.scene; if (!S || ['jumpscare', 'gameover'].includes(g.state)) { C.last.clear(); return; }
      for (const who of ['in', 'out']) { const a = S.A[who], o = a.inst.object, h = a.h; if (!(g.passengers.some((p) => p.inst === a.inst) || (g.visitor && g.visitor.inst === a.inst))) { C.last.delete(a); continue; }
        o.updateWorldMatrix(true, true); const now = [o.position.clone(), h.head.localToWorld(new T.Vector3(0, 0.12, 0.1)), ...C.tips(h)], l = C.last.get(a), nm = ['root', 'head', 'handL', 'handR'];
        const k0 = a._k0 || 0; a._k0 = a.k; if (l && k0 > 0 && a.k > 0) now.forEach((q, i) => { const d = q.distanceTo(l[i]); C.max[nm[i]] = Math.max(C.max[nm[i]] || 0, +d.toFixed(3)); if (d > [0.11, 0.135, 0.185, 0.185][i]) C.note('jump ' + who + ' ' + nm[i], +d.toFixed(3)); }); C.last.set(a, now);
        if (!(a.k > 0.2) || (who === 'out' && g.doorT < 0.02)) continue; // (shut: contact.js puts its hands on the glass) (nothing of ours: the engine's own walking about)
        const edge = g.doorT * 0.55; // each panel's inner edge
        for (const q of now.slice(1)) { if (Math.abs(q.x) > (q.z > -1.1 ? 1.26 : 1.2)) C.note('in a wall ' + who, q.toArray().map((n) => +n.toFixed(2))); if (q.z < -0.99 && q.z > -1.07 && Math.abs(q.x) > edge + 0.03) C.note('through a door ' + who, [...q.toArray().map((n) => +n.toFixed(2)), +edge.toFixed(2)]); }
        if (who === 'in' && o.position.z > -1.2) for (const q of g.passengers) if (q.inst !== a.inst && q.state === 'standing') { const d = Math.hypot(q.x - o.position.x, q.z - o.position.z); C.max.near = Math.min(C.max.near ?? 9, d); if (d < 0.3) C.note('inside somebody', +d.toFixed(2)); } } },
    /** Plays until the two stand there. o: who is false ('in' | 'out'), clues, visitor, stage: 'begin' | 'meet' | 'wait'. */
    go(o = {}) { DBG.menu.hide(); g.paused = false; for (let s = o.seed || 1; s < (o.seed || 1) + 60; s++) { g.seed = s * 7919; g.start({ night: 5, dev: { night: 5, visitor: o.visitor || '*human', dark: 'none', impostor: 'none', immortal: false, ammo: true, ready: o.ready !== false, events: 'copy', crew: 'normal', length: 20 } }); C.last.clear();
        if (o.visitor2) for (const e of g.schedule) e.def = DBG.HUMANS.find((h) => h.id === o.visitor2);
        for (let i = 0; i < 60 * 260 && E.active !== 'copy' && !['win', 'gameover'].includes(g.state); i++) C.step(); if (E.active !== 'copy') continue; const S = K.scene; if (o.bad && S.out !== (o.bad === 'out')) continue; if (o.alone && g.passengers.length > 1) continue;
        if (o.clues) S.clues = o.clues; if (o.stage === 'begin') return true; const st = o.stage || 'wait'; return C.until(() => (st === 'meet' ? S.T >= 0 : g.visitor && g.visitor.phase === 'wait'), 60 * 40) != null; } return false; },
    ray(inst) { DBG.scene.updateMatrixWorld(true); const c = DBG.camera.getWorldPosition(new T.Vector3()), p = inst.h.torso.localToWorld(new T.Vector3(0, 0.3, 0)); return new T.Raycaster(c, p.sub(c).normalize()); },
    stats() { return { ...g.stats, pts: g.score.points, mult: g.score.mult, streak: g.score.streak }; },
    look(y = 0, p = -0.05, x = 0, z = 0) { DBG.camera.position.set(x, 1.6, z); for (let i = 0; i < 25; i++) DBG.crew.settle(1 / 60); DBG.look(y, p); } }; })()'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []; bad = []; shots = 'shots' in sys.argv
        pg = await b.new_page(viewport={'width': 1000, 'height': 480} if shots else {'width': 640, 'height': 480})
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still' + ('&touch' if shots else '')); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(800); await pg.evaluate(H); ev = pg.evaluate
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, str(i)[:900], flush=True); bad.append(n) if not c else None
        if shots:
            async def snap(n, *a): await ev('(a) => CP.look(...a)', list(a)); await pg.screenshot(path=os.path.join(OUT, f'copy_{n}.png'))
            for n, vis, who, clues, t in [('meet', 'schoolgirl', 'out', ['smile', 'lag'], -1), ('point', 'worker', 'in', ['lag', 'calm'], 0.6), ('smile', 'commuter', 'out', ['smile', 'calm'], 0.9), ('smile_in', 'nurse', 'in', ['smile', 'blink'], 1.2), ('tilt', 'hoodie', 'out', ['tilt', 'blink'], 2.0), ('tilt_in', 'schoolgirl', 'in', ['tilt', 'blink'], 2.0), ('side', 'schoolgirl', 'out', ['side', 'calm'], 1.6), ('old', 'old-man', 'in', ['lag', 'smile'], 5.0)]:
                ok = await ev('''([vis, who, clues, t]) => { const ok = CP.go({ visitor: vis, bad: who, clues: clues, stage: t < 0 ? 'meet' : 'wait' }); const S = CP.K.scene; if (clues.includes('side')) for (const m of [S.A.out.h.wear, S.A.out.h.hair, S.A.out.h.swing, S.A.out.h.face.mesh]) if (m) m.scale.x = -Math.abs(m.scale.x); if (t < 0) CP.step(50); else CP.until(() => S.T - S.W - .2 >= t, 1200); return [ok, S.T, S.v.z, S.p.x, S.p.z, S.v.phase]; }''', [vis, who, clues, t])
                print(n, ok); await snap(n, 0.12, -0.12)
            print(errs[:4]); await b.close(); return
        # ---- planning ----
        r = await ev('''() => { const { g, K, E } = CP, o = { n: 0, bad: 0, none: 0 }; g.eventsOn = false; g.start({ night: 5 }); const f = { ...g.features, events: ['door', 'copy'], eventCount: 3, fresh: undefined, old: undefined, odd: undefined }; for (let s = 1; s <= 200; s++) { g.seed = s * 7919; g.buildSchedule(); E.plan(g.schedule, f, g.seed); const e = g.schedule.filter((q) => q.event === 'copy'); if (!e.length) o.none++; for (const q of e) { o.n++; if (q.kind === 'monster' || q.impostor || q.dark || g.schedule.indexOf(q) < 3) o.bad++; } } g.features.gun = false; o.gunless = g.schedule.some((e, i) => K.ok(e, i)); g.eventsOn = true; return o; }''')
        check('planned for ordinary people or empty floors only, never without the gun', r['n'] > 150 and not r['bad'] and r['none'] < 12 and not r['gunless'], r)
        r = await ev('''() => { const n = { in: 0, out: 0 }, c = {}, two = {}, first = {}; for (let s = 1; s <= 24; s++) { CP.go({ seed: s * 101, stage: 'begin' }); const S = CP.K.scene; n[S.out ? 'out' : 'in']++; two[S.clues.length] = (two[S.clues.length] || 0) + 1; for (const k of S.clues) c[k] = (c[k] || 0) + 1; first[S.clues.join()] = 1; } return { n, c, two, kinds: Object.keys(first).length }; }''')
        check('either one can be the false one; the signs differ from run to run', min(r['n'].values()) >= 5 and len(r['c']) >= 5 and r['kinds'] >= 9 and set(r['two']) <= {'2', '3'}, r)
        r = await ev('''() => { const { g, K } = CP; CP.go({ seed: 5, stage: 'begin' }); const S = K.scene, a = S.A.in.h, b = S.A.out.h; const d1 = a.face.canvas.width; const same = S.v.def === S.p.crew.def && S.v.seed === S.p.crew.seed && a.height === b.height && a.hair.geometry.attributes.position.count === b.hair.geometry.attributes.position.count; return { same, door: +g.doorT.toFixed(2), z: S.v.z, humans: g.stats.humans, sched: g.schedule.filter((e) => e.floor >= g.floor && e.kind === 'human').length }; }''')
        check('same person, swapped behind shut doors, the count of people stays right', r['same'] and r['door'] < 0.06 and r['humans'] == r['sched'] - 1, r)
        # ---- every ending, both ways round ----
        END = '''([bad, what, seed]) => { const { g, K, E } = CP; if (!CP.go({ bad, seed })) return null; const S = K.scene, p = S.p, v = S.v, a = CP.stats(), o = { clues: S.clues.join(), T: +S.T.toFixed(1) }; CP.step(what === 'early' ? 1 : 60 * 4);
          if (what === 'shut' || what === 'early') g.pressClose(); else if (what === 'shootIn') o.hit = g.tryKick(CP.ray(p.inst)); else if (what === 'shootOut') o.hit = g.tryKick(CP.ray(v.inst));
          if (what === 'shootIn') { CP.step(100); g.dragOut(); }
          o.t = CP.until(() => g.state === 'descending', 60 * 60); CP.step(2); const s = CP.stats(); o.d = {}; for (const k in s) if (s[k] !== a[k]) o.d[k] = s[k] - a[k]; const im = g.passengers.find((q) => q.impostor); o.imp = im ? im.floors : null; o.aboard = g.passengers.map((q) => (q.impostor ? 'F' : 'h') + q.state[0]).join(' '); o.bodies = g.bodies.length; o.act = E.active; o.both = g.passengers.filter((q) => q.inst === p.inst || q.inst === v.inst).length; CP.step(150); o.scene = !!K.scene; o.lock = g.passengers.some((q) => q.inst.h.face.locked); return o; }'''
        want = {
            ('out', 'shut'): lambda o: o['imp'] is None and o['both'] == 1 and o['d'].get('blocked') == 1 and o['d'].get('pts', 0) >= 300 and o['d'].get('streak') == 1,
            ('in', 'shut'): lambda o: o['imp'] is not None and o['imp'] >= 1 and o['both'] == 1 and o['d'].get('leftBehind') == 1 and o['d'].get('saved') == -1 and not o['d'].get('pts') and o['d'].get('streak') == 1,
            ('out', 'nothing'): lambda o: o['imp'] is not None and o['both'] == 2,
            ('in', 'nothing'): lambda o: o['imp'] is not None and o['both'] == 2 and o['d'].get('pts', 0) > 0,
            ('in', 'shootIn'): lambda o: o['hit'] == 'impostor' and o['imp'] is None and o['both'] == 1 and o['d'].get('impostors') == 1 and o['bodies'] == 0,
            ('out', 'shootIn'): lambda o: o['hit'] == 'human' and o['imp'] is not None and o['both'] == 1 and o['d'].get('kicked') == 1,
            ('out', 'shootOut'): lambda o: o['hit'] == 'impostor' and o['imp'] is None and o['both'] == 1 and o['d'].get('impostors') == 1,
            ('in', 'shootOut'): lambda o: o['hit'] == 'human' and o['imp'] is not None and o['both'] == 1 and o['d'].get('kicked') == 1,
            ('out', 'early'): lambda o: o['imp'] is None and o['both'] == 1,
        }
        for i, ((who, what), f) in enumerate(want.items()):
            r = await ev(END, [who, what, 300 + 40 * i]); check(f'false one {who}, {what}', bool(r) and r['t'] is not None and f(r) and r['act'] is None and not r['scene'] and not r['lock'], r)
        r = await ev('''() => { const { g } = CP, o = []; for (const bad of ['in', 'out']) { CP.go({ bad, seed: 700 }); CP.until(() => g.state === 'descending', 3600); for (const e of g.schedule) e.event = null; const f = []; for (let i = 0; i < 60 * 60 * 9 && !['gameover', 'win'].includes(g.state); i++) { CP.step(); const im = g.passengers.find((q) => q.impostor); if (im && f.at(-1) !== im.floors) f.push(im.floors); } o.push([g.state, f.join('')]); } return o; }''')
        check('keep it and it goes through its stages and gets you', all(q[0] == 'gameover' and len(q[1]) >= 2 for q in r), r)
        # ---- moving ----
        r = await ev('''() => { const { g, K } = CP, o = {}; for (const id of DBG.HUMANS.map((h) => h.id)) for (const bad of ['in', 'out']) { const ok = CP.go({ visitor: id, bad, seed: 900 }); const n = CP.bad.length; if (!ok) { o[id + bad] = 'no'; continue; } if (bad === 'in') CP.step(60 * 7), g.pressClose(); CP.until(() => g.state === 'descending', 3600); CP.step(120); if (false && CP.bad.length > n) o[id + bad] = CP.bad.length - n; } return o; }''')
        check('all kinds of people, both ways: none missing', not r, r)
        for t in (0.3, 0.9, 1.5, 2.1, 3.3): await ev('(t) => { const { g } = CP; for (const s of [21, 57]) { CP.go({ seed: s }); CP.step(Math.round(t * 60)); g.pressClose(); CP.until(() => g.state === "descending", 1200); CP.step(60); } }', t)
        m = await ev('({ bad: CP.bad, max: CP.max })'); check('no jump, nobody in a wall, a door or somebody else (CLOSE at any moment too)', not m['bad'], m)
        # ---- quit / restart at every stage ----
        r = await ev('''() => { const { g, K, E } = CP, o = []; const at = { begin: () => CP.go({ stage: 'begin', seed: 31 }), step: () => { CP.go({ stage: 'begin', seed: 32 }); CP.until(() => K.scene.stepped); CP.step(30); }, meet: () => { CP.go({ stage: 'meet', seed: 33 }); CP.step(30); }, wait: () => { CP.go({ seed: 34 }); CP.step(200); }, shut: () => { CP.go({ seed: 35 }); CP.step(100); g.pressClose(); CP.step(8); }, shot: () => { CP.go({ seed: 36 }); g.tryKick(CP.ray(K.scene.p.inst)); CP.step(20); }, ride: () => { CP.go({ seed: 37 }); CP.until(() => g.state === 'descending', 3600); CP.step(3); } };
          for (const how of ['title', 'restart']) for (const k in at) { at[k](); g.pause(); const p = g.paused, z = K.scene && K.scene.T; DBG.menu.onAction(how); o.push([how, k, p, !!K.scene, E.active, g.passengers.length, g.state]); if (how === 'restart') CP.step(120); } return o; }''')
        check('quit or restart at every stage', all(q[2] and not q[3] and q[4] is None and q[5] == 0 for q in r), r)
        r = await ev('''() => { const m = DBG.renderer.info.memory, o = []; for (let k = 0; k < 6; k++) { CP.go({ seed: 50, bad: 'in' }); CP.step(120); if (k % 2) CP.g.pressClose(); CP.step(200); DBG.look(0, 0); CP.g.pause(); DBG.menu.onAction('title'); DBG.look(0, 0); o.push([m.geometries, m.textures]); } return o; }''')
        check('memory flat', r[-1] == r[-2] == r[-3], r)
        # ---- the three ways to play ----
        r = await ev('''() => { const { g, K, E } = CP, o = {}; CP.go({ seed: 60 }); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); o.pc = g.state; window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); CP.go({ seed: 61 }); const c = DBG.camera.getWorldPosition(new CP.T.Vector3()), q = DBG.elev.closeHit.getWorldPosition(new CP.T.Vector3()), r = new CP.T.Raycaster(c, q.clone().sub(c).normalize()); DBG.scene.updateMatrixWorld(true); const hit = r.intersectObjects([DBG.elev.closeHit, K.scene.p.inst.object], true)[0]; o.close = hit && hit.object === DBG.elev.closeHit; E.fakeVR = true; g.pressClose('right'); o.vr = g.state; E.fakeVR = false; CP.go({ seed: 62, bad: 'in' }); CP.step(60); const ray = CP.ray(K.scene.p.inst); o.gun = g.shoot(ray); return o; }''')
        check('CLOSE is never hidden behind them; keys, hand and a real shot work', r['pc'] == 'closing' and r['close'] and r['vr'] == 'closing' and r['gun'] == 'impostor', r)
        await pg.close(); pg = await b.new_page(viewport={'width': 844, 'height': 390}, has_touch=True, is_mobile=True, locale='es-MX'); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still&touch'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1200); await pg.evaluate(H)
        r = await pg.evaluate('''() => { const { g, K } = CP; CP.go({ seed: 63 }); CP.step(150); const seen = K.scene && ['in', 'out'].map((w) => { DBG.camera.updateMatrixWorld(); const q = K.scene.A[w].h.head.localToWorld(new CP.T.Vector3(0, 0.12, 0)).project(DBG.camera); return [+q.x.toFixed(2), +q.y.toFixed(2)]; }); DBG.updateInput(1 / 60); return { seen, said: DBG.crew.log.map((q) => q[1]).slice(-5) }; }''')
        await pg.evaluate('CP.g.paused = false'); btn = await pg.evaluate('''() => { const e = [...document.querySelectorAll('#touch .b')].filter((q) => /^(CERRAR|CLOSE)$/i.test(q.textContent.trim()) && q.getBoundingClientRect().width).map((q) => q.getBoundingClientRect())[0]; return e && [e.x + e.width / 2, e.y + e.height / 2]; }''')
        if btn: await pg.touchscreen.tap(*btn)
        r['btn'] = btn; r['state'] = await pg.evaluate('CP.g.state'); check('phone: both faces in view without turning, Spanish, the CLOSE button works', r['seen'] and all(abs(q[0]) < 0.95 and abs(q[1]) < 0.95 for q in r['seen']) and r['state'] == 'closing' and all(len(s) <= 64 and all(ch in 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZÁÉÍÓÚ¿?¡!.,0123456789 ' for ch in s) for s in r['said']), r)
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
