"""Monsters dressed as people (src/disguise.js): who wears one, that it always comes off, in time, however it ends; nothing left behind."""
import os, re, asyncio
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = os.environ.get('PORT', '8123')
HELP = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 480, 'height': 360}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG', timeout=60000); await pg.evaluate(HELP)
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        ev = lambda js: pg.evaluate('(() => { const { g, E, T } = EV, D = DBG.dud; if (!window.ON) { window.ON = 1; D.on = true; DBG.disguise.on = true; DBG.disguise.force = true; } const H = DBG.shift, R = DBG.renderer; ' + js + ' })()')
        await ev("""let fl = 3; window.GO = (id, z = -4, seed = 77, force = 2) => { DBG.menu.hide(); D.reset(); fl = 4 + (fl + 1) % 14; DBG.setup({ id, kind: 'monster', t: 0, theme: 'hotel', seed, near: true, floor: fl }); g.eventsOn = false; g.night = 5; const C = DBG.camera; C.parent.position.set(0, 0, .3); C.position.set(0, 1.6, 0); C.rotation.set(0, 0, 0, 'YXZ'); EV.until(() => g.visitor.z > z && g.state === 'open', 2000); D.force = force; D.roll({}); };
          window.PLAY = (secs, gap, id) => { let n = 0, t = 0; while (g.state === 'open' && t < secs * 60) { if (t % gap === 0) { g.pressClose(); n++; } EV.step(); t++; } return [id, n, g.state, +(t / 60).toFixed(2)]; };""")
        await pg.evaluate("async () => { window.TL = (await import('./src/disguise.js')).TELLS; }")
        ids = await ev("return DBG.ids().monsters.map((m) => m[0]).filter((q) => !['novia', 'nino', 'imitador'].includes(q));")
        r = await ev("const o = {}, G = DBG.disguise; G.force = null; for (const n of [1, 2, 5]) { o[n] = 0; for (let i = 0; i < 120; i++) { GO('smiler', -11, 77 + i, 0); g.night = n; const v = g.visitor; if (v.inst.mask) { DBG.game.clearVisitor(); } g.spawnVisitor(DBG.MONSTERS.find((m) => m.id === 'smiler'), i + 1); if (G.wear(g.visitor, {})) o[n]++; } } G.force = true; return o;")
        check('never on night 1, sometimes on night 2, mostly later; not all of them', r['1'] == 0 and 30 < r['2'] < 80 and 70 < r['5'] < 110, r)
        FIN = "const fin = (v) => { let ok = true; v.inst.object.updateMatrixWorld(true); v.inst.object.traverse((n) => { for (const e of n.matrixWorld.elements) if (!Number.isFinite(e)) ok = false; }); return ok; };"
        r = await ev(FIN + "const o = []; for (const id of %s) for (const z of [-7, -3.4, -1.76]) { GO(id, z, 77 + o.length, 1); const v = g.visitor, was = !!v.inst.mask && v.real.object.parent === null; g.pressClose(); EV.step(140); const m = [v.unmasked, v.inst.mask, fin(v), H.on && H.on.name, v.inst.object.parent !== null]; g.pressClose(); const st = g.state; let n = 0; while (g.state === 'closing' && n++ < 900) EV.step(); o.push([id, z, was, ...m, st, g.state, fin(v)]); } return o;" % ids)
        check('one press: every one of them shows itself, with its hall, and the second press still shuts it out', all(q[2] and q[3] and not q[4] and q[5] and q[6] and q[7] and q[8] == 'closing' and q[9] == 'descending' and q[10] for q in r), [q for q in r if not (q[2] and q[3] and q[6] and q[8] == 'closing' and q[9] == 'descending')][:4])
        r = await ev(FIN + "const o = []; D.on = false; for (const id of %s) { GO(id, -3, 40 + o.length, 0); const v = g.visitor; g.pressClose(); EV.step(40); const a = v.unmasked; let c = 0; for (let i = 0; i < 260 && g.state !== 'jumpscare'; i++) { EV.step(); if (v.contact) c = 1; } o.push([id, a, c, g.state, fin(v)]); } return o;" % ids)
        check('CLOSE works: the disguise falls behind the closing doors and the real one gets to the glass', all(q[1] and q[3] in ('closing', 'descending') and q[4] for q in r) and sum(q[2] for q in r) >= 5, r) # (the slow ones take longer than the doors, with or without a disguise)
        r = await ev(FIN + "const o = []; for (const id of %s) { GO(id, -2.2, 90 + o.length, 0); const v = g.visitor; let n = 0; while (g.state === 'open' && n++ < 1500) EV.step(); const s = g.state; EV.step(40); o.push([id, s, !v.inst.mask, v.unmasked, +(n / 60).toFixed(1), fin(v)]); } return o;" % ids)
        check('let in: what jumps at you is the real one', all(q[1] == 'jumpscare' and q[2] and q[3] and 2 < q[4] < 9 and q[5] for q in r), r)
        r = await ev("const o = [], V = DBG.THREE.Vector3; for (const id of %s) { GO(id, -4, 90, 0); const v = g.visitor; g.shotVisitor(v, v.inst.h.torso.children.find((c) => c.isMesh) || v.inst.object, new V(0, 1.2, v.z), new V(0, 0, -1)); EV.step(20); o.push([id, v.unmasked, !!v.hurt, g.state]); } return o;" % ids)
        check('shot: the disguise is gone at once', all(q[1] and q[2] and q[3] == 'open' for q in r), [q for q in r if not (q[1] and q[2])])
        r = await ev("const o = []; for (const t of Object.keys(TL)) { DBG.disguise.tell = t; GO('hollow', -1.76, 33, 0); EV.until(() => g.visitor.phase === 'wait', 300); o.push([t, g.visitor.inst.tell, g.visitor.inst.hint.length > 10]); } DBG.disguise.tell = null; return o;")
        check('every tell can be worn', len(r) == 9 and all(q[0] == q[1] and q[2] for q in r), r)
        r = await ev("const o = []; for (let k = 0; k < 3; k++) { for (const id of %s) { GO(id, -4, 77, 0); EV.step(5); EV.shot(); DBG.game.clearVisitor(); } o.push([R.info.memory.geometries, R.info.memory.textures]); } return o;" % ids)
        check('memory flat', r[2][0] - r[1][0] <= 6 and r[2][1] - r[1][1] <= 4, r)
        r = await ev("const o = []; D.on = true; DBG.disguise.force = null; for (let q = 0; q < 6; q++) { g.eventsOn = true; D.force = null; g.start({ night: 3 + q % 5, dev: null }); g.immortal = true; let t = 0; while (t++ < 60 * 420 && !['win', 'gameover'].includes(g.state)) { EV.step(); const v = g.visitor; if (g.state === 'open' && (g.stateT > 5 || (v && v.def.kind === 'monster' && g.stateT > 2.5)) && t % 25 === 0) g.pressClose(); } o.push([g.night, g.state, g.floor]); } return o;")
        check('whole nights with all of it', all(q[1] in ('win', 'gameover') or q[2] < 15 for q in r), r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
