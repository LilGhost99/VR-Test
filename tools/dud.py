"""CLOSE failing with the power on (src/dud.js), those who turn (monsters_feast.js) and the hall that turns with them (src/shift.js):
the same odds for people and the rest, never a trap, random, nothing left behind, and people never turn."""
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
        ev = lambda js: pg.evaluate('(() => { const { g, E, T } = EV, D = DBG.dud; if (!window.ON) { window.ON = 1; D.on = true; } const H = DBG.shift, R = DBG.renderer; ' + js + ' })()')
        await ev("""let fl = 3; window.GO = (id, z = -4, seed = 77, force = 2) => { DBG.menu.hide(); D.reset(); fl = 4 + (fl + 1) % 14; DBG.setup({ id, kind: 'monster', t: 0, theme: 'hotel', seed, near: true, floor: fl }); g.eventsOn = false; g.night = 5; const C = DBG.camera; C.parent.position.set(0, 0, .3); C.position.set(0, 1.6, 0); C.rotation.set(0, 0, 0, 'YXZ'); EV.until(() => g.visitor.z > z && g.state === 'open', 2000); D.force = force; D.roll({}); };
          window.PLAY = (secs, gap, id) => { let n = 0, t = 0; while (g.state === 'open' && t < secs * 60) { if (t % gap === 0) { g.pressClose(); n++; } EV.step(); t++; } return [id, n, g.state, +(t / 60).toFixed(2)]; };""")
        ids = await ev("return DBG.ids();"); mon = [m[0] for m in ids['monsters']]; hum = ids['humans']
        r = await ev("""const o = { h: [0, 0], m: [0, 0], needs: {} }; D.force = null; for (const [k, id] of [['h', 'nurse'], ['m', 'smiler']]) { GO(id); D.force = null; for (let i = 0; i < 1500; i++) { D.roll({}); o[k][1]++; if (D.state) { o[k][0]++; o.needs[D.state.need] = 1; } } } g.night = 2; D.roll({}); o.early = D.state; g.night = 5; D.roll({ event: 'door' }); o.ev = D.state; D.roll({ dark: true }); o.dark = D.state; return o;""")
        check('by chance, person or not alike; one to three presses; not before night 3, nor with an event or a power cut', all(.34 < r[k][0] / r[k][1] < .5 for k in 'hm') and sorted(r['needs']) == ['1', '2', '3'] and not r['early'] and not r['ev'] and not r['dark'], r)
        r = await ev("const o = []; for (const id of %s) for (const z of [-4, -1.76]) { GO(id, z, 77, 3); o.push(PLAY(12, 20, id)); } return o;" % (mon + hum))
        check('whoever keeps pressing always shuts them out', all(x[2] == 'closing' for x in r), [x for x in r if x[2] != 'closing'])
        r = await ev("const o = []; for (const id of ['novia', 'nino', 'imitador']) for (const z of [-4, -1.76]) { GO(id, z, 77, 1); g.pressClose(); let t = 0, m0 = g.visitor.inst.m; EV.step(210); const v = g.visitor, m = v && v.inst.m, on = H.on && H.on.name; g.pressClose(); o.push([id, m0, m, on, g.state]); } return o;")
        check('press once, it turns in front of you and takes the hall along, and there is still time for a second press', all(x[1] == 0 and x[2] == 1 and x[3] and x[4] == 'closing' for x in r), r)
        r = await ev("const o = []; for (const id of ['novia', 'nino', 'imitador']) { GO(id, -4, 77, 1); g.pressClose(); let t = 0; while (g.state === 'open' && t++ < 1200) EV.step(); o.push([id, g.state, +(t / 60).toFixed(1)]); } return o;")
        check('press once and give up: it comes in', all(x[1] == 'jumpscare' and 3.5 < x[2] < 12 for x in r), r)
        r = await ev("const o = []; for (const id of ['recien-casada', 'festejado', 'nurse', 'commuter']) { GO(id, -4, 77, 9); g.pressClose(); let sh = 0, t = 0; while (g.visitor && t++ < 900) { EV.step(); if (H.on || (g.visitor && g.visitor.phase === 'turn')) sh++; } o.push([id, sh, g.passengers.length]); } return o;")
        check('people look, and get on; the hall stays as it is', all(x[1] == 0 and x[2] >= 1 for x in r), r)
        r = await ev("""const o = {}, G = []; for (const s of H.STYLES) { GO('novia', -4, 77, 9); const c = g.corridor, kids = c.group.children.length, lamps = JSON.stringify(c.lightSpecs.map((q) => [q.x, q.y, q.z, q.color])); H.play(g.visitor, s); let calls = 0; for (let i = 0; i < 6; i++) { EV.step(45); EV.shot(); calls = Math.max(calls, R.info.render.calls); } H.drop(); EV.shot(); const same = JSON.stringify(c.lightSpecs.map((q) => [q.x, q.y, q.z, q.color])) === lamps; o[s] = [calls, same, c.group.children.length === kids, c.power]; } return o;""")
        check('every kind of hall: within budget, and put back as it was', all(v[0] < 135 and v[1] and v[2] and v[3] == 1 for v in r.values()), r)
        r = await ev("""const o = []; for (let q = 0; q < 3; q++) { for (const s of H.STYLES) { GO('imitador', -4, 77, 9); H.play(g.visitor, s); EV.step(120); EV.shot(); } GO('nurse'); EV.shot(); o.push([R.info.memory.geometries, R.info.memory.textures]); } return o;""")
        check('memory flat', r[2][0] - r[1][0] <= 3 and r[2][1] - r[1][1] <= 3, r)
        r = await ev("""const o = {}; for (const id of ['novia', 'nino', 'imitador']) { const own = {}, tells = {}; for (let s = 1; s <= 24; s++) { GO(id, -1.76, s * 991, 0); D.reset(); const v = g.visitor; EV.until(() => v.phase === 'wait', 300); EV.until(() => v.inst.m > 0 || v.phase !== 'wait', 600); own[v.phase] = (own[v.phase] || 0) + 1; tells[v.inst.tell] = 1; } o[id] = [own, Object.keys(tells).length]; } return o;""")
        check('left alone, some show themselves at the doors and some do not', all(x[0].get('wait', 0) >= 4 and x[0].get('enter', 0) >= 4 for x in r.values()) and r['novia'][1] == 3 and r['nino'][1] == 3, r)
        r = await ev("""const o = []; D.on = false; for (const s of H.STYLES) { GO('imitador', -4, 77, 0); H.play(g.visitor, s); EV.step(60); g.pressClose(); const t = EV.until(() => g.state === 'descending', 900); EV.step(40); EV.shot(); g.schedule = []; o.push([s, t !== null, ['flip', 'stretch', 'long', 'tilt', 'lean'].includes(s) ? !H.on : !!H.on]); EV.until(() => !H.on, 1500); o[o.length - 1].push(!H.on); } return o;""")
        check('the ride goes on, and the hall upside down rights itself', all(x[1] and x[2] and x[3] for x in r), r)
        r = await ev("D.on = true; g.start({ night: 5, dev: { night: 5, visitor: 'novia', dark: 'none', impostor: 'none', immortal: true, ammo: true, ready: true, crew: 'off', events: 'button', length: 5 } }); g.eventsOn = true; const f = D.force; EV.until(() => g.state === 'open', 4000); EV.step(60); g.pressClose(); const st = [g.state, g.visitor.phase]; g.toTitle(); return [f, ...st, !D.state];")
        check('DEV > EVENTS > BUTTON: it fails on every floor', 1 <= r[0] <= 3 and r[1] == 'open' and r[2] == 'turn' and r[3], r)
        r = await ev("const TT = ['novia', 'nino', 'imitador'], o = { n: 0, bad: 0, phone: !!E.KINDS.phone, five: 0 }; g.start({ night: 3 }); for (let s = 1; s <= 150; s++) { g.seed = s * 7919; g.buildSchedule(); o.n++; const q = g.schedule.filter((e) => e.dud); if (!q.some((e) => TT.includes(e.def.id)) || (q.some((e) => e.kind === 'human') ? 0 : (o.alone = (o.alone || 0) + 1, 0)) || q.some((e) => e.event || e.dark || e.impostor)) o.bad++; const ids = g.schedule.filter((e) => e.kind === 'monster').map((e) => e.def.id); if (new Set(ids).size !== ids.length) o.five++; } g.start({ night: 5 }); o.later = g.schedule.some((e) => e.dud); g.toTitle(); return o;")
        check('night 3 is about the button: one that turns, always, and nearly always a person too; no telephone', r['bad'] == 0 and r.get('alone', 0) <= 15 and r['five'] == 0 and not r['phone'] and not r['later'], r)
        check('no errors', not errs, errs[:4]); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
