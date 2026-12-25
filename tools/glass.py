"""Marks on the door windows (src/glass.js, src/contact.js): every monster, rejected at the door and played at real speed.
Checks: no part of it comes through the shut doors; it leaves the kind of mark it should, in time; the cabin still leaves
promptly; marks are where its body was; what it costs. Pictures: out/glass_<id>.png (python3 glass.py shots)."""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
WANT = {'smiler': ['grease', 'fog'], 'backwards': ['blood', 'crack'], 'tall-man': ['scratch'], 'crawler': ['scratch'], 'spider-arms': ['grime'], 'hollow': ['scratch', 'ichor', 'crack'],
        'twins': ['grease', 'fog'], 'backknees': ['scratch'], 'floater': ['frost'], 'stare': ['grease'], 'open-face': ['blood', 'crack'], 'butcher': ['blood', 'crack'], 'neck-snap': ['grease', 'fog'], 'rider': ['scratch', 'fog']}
JS = r'''([id, seed]) => { const g = DBG.game, T = DBG.THREE, G = DBG.elev.glass, C = DBG.contact; document.getElementById('menu').style.display = 'none'; G.clear(); C.reset(); DBG.setup({ id, kind: 'monster', t: 0, seed }); g.schedule.push({ floor: 11, to: 1, kind: 'empty', theme: 'hotel', seed: 1 }); g.schedule[0].to = 11;
  for (let i = 0; i < 3600; i++) { const v = g.visitor; if (v.phase === 'wait' && v.phaseT > 0.4) break; DBG.camera.updateMatrixWorld(); g.update(1 / 60); } g.pressClose();
  const p = new T.Vector3(), o = g.visitor.inst.object; let max = -9, who = '', n = 0, cost = 0, worst = 0, shutAt = null, leave = null, jump = 0; const last = new Map(); let shot = null;
  const names = new Map(); const label = (m) => { let q = m, s = m.name; const h = g.visitor && g.visitor.inst.h; while (q && !s) { if (h) { if (q === h.head) s = 'head'; if (q === h.armL.shoulder) s = 'armL'; if (q === h.armR.shoulder) s = 'armR'; if (q === h.torso) s = 'torso'; if (q === h.hips) s = 'hips'; } q = q.parent; } return s; };
  const up = C.update.bind(C); C.update = (v, dt) => { const t = performance.now(); up(v, dt); const d = performance.now() - t; cost += d; worst = Math.max(worst, d); n++; };
  let gmax = {}; const peak = () => { for (const k of ['blood', 'ichor', 'grime', 'grease', 'scratch', 'crack', 'fog', 'frost']) gmax[k] = Math.max(gmax[k] || 0, G.amount(k)); };
  let prevZ = null; for (let i = 0; i < 60 * 9; i++) { DBG.camera.updateMatrixWorld(); g.update(1 / 60); if (g.doorT <= 0.001 && shutAt == null) shutAt = i / 60; if (g.state === 'descending' && leave == null) { leave = i / 60; peak(); }
    if (g.travel > 1.5) break; const v = g.visitor; if (!v) break;
    const z = o.position.z; if (prevZ != null) jump = Math.max(jump, Math.abs(z - prevZ)); prevZ = z;
    if (g.doorT < 0.02 && i % 3 === 0) { o.updateMatrixWorld(true); o.traverse((m) => { if (!m.isMesh || !m.geometry.attributes.position) return; for (let q = m; q; q = q.parent) if (!q.visible) return; const P = m.geometry.attributes.position; for (let k = 0; k < P.count; k++) { p.fromBufferAttribute(P, k).applyMatrix4(m.matrixWorld); if (p.z > max) { max = p.z; who = label(m) + ' ' + [p.x, p.y].map((q) => q.toFixed(2)) + ' @' + (i / 60).toFixed(1); } } }); }
    if (i % 20 === 0) peak(); }
  C.update = up; const drew = !!(C.state && C.state.drawn); return { drew, max: +max.toFixed(3), who, leave, shutAt, jump: +jump.toFixed(3), ms: +(cost / Math.max(1, n)).toFixed(2), worst: +worst.toFixed(1), marks: Object.fromEntries(Object.entries(gmax).filter(([, v]) => v > 25)) }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 560, 'height': 620}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        def check(n, c, i=''): print('PASS' if c else 'FAIL', n, i, flush=True); bad.append(n) if not c else None
        for i, want in WANT.items():
            r = await pg.evaluate(JS, [i, 77]); more = [await pg.evaluate(JS, [i, s]) for s in range(1, int(os.environ.get('SEEDS', '3')) + (6 if i == 'hollow' else 0))] # (a blow that cracks it is luck: one in five)
            for q in more:
                r['max'], r['who'] = max((r['max'], r['who']), (q['max'], q['who'])); r['leave'] = max(r['leave'] or 99, q['leave'] or 99); r['marks'] = {k: max(r['marks'].get(k, 0), q['marks'].get(k, 0)) for k in {*r['marks'], *q['marks']}}
            ok = r['max'] < -1.06 and all(r['marks'].get(k, 0) > 25 for k in want) and r['leave'] and r['leave'] < 5.4
            if i == 'smiler': ok = ok and r['drew'] and all(q['drew'] for q in more) # the smile in the breath gets finished in time
            if 'shots' in sys.argv: await pg.evaluate("(() => { DBG.renderer.setPixelRatio(1); const c = DBG.camera; c.position.z = 0.05; c.fov = 62; c.updateProjectionMatrix(); DBG.look(0, -0.12); c.position.z = 0; c.fov = 70; c.updateProjectionMatrix(); })()"); await pg.screenshot(path=os.path.join(OUT, f'glass_{i}.png'))
            check(i, ok, r)
        r = await pg.evaluate('''() => { const G = DBG.elev.glass; G.clear(); G.spatter('blood', 0.27, 1.5, 0.1, 40); G.run('blood', 0.27, 1.5, 0.1, 3); G.breath(0.27, 1.3); const a = G.amount('blood', 1), f = G.amount('fog', 1); for (let i = 0; i < 60 * 9; i++) G.update(1 / 60); const b = G.amount('blood', 1), f2 = G.amount('fog', 1), l = G.amount('blood', -1); G.crack(0.2, 1.4, 1); const c = G.amount('crack'); G.age(); const e = G.amount('crack'); G.age(); G.age(); const d = G.amount('blood'); for (let i = 0; i < 30; i++) G.age(); const z = G.amount('blood'); const t = performance.now(); for (let i = 0; i < 40; i++) { G.breath(0.27, 1.3); G.update(0.07); } const ms = (performance.now() - t) / 40; G.clear(); return { runs: b > a, fades: f > 100 && f2 < f * 0.3, other: l, crackStays: e > c * 0.9, dries: d < b, goes: z === 0, ms: +ms.toFixed(2) }; }''')
        check('the pane by itself: blood runs, breath fades, marks dry between floors, cracks stay', r['runs'] and r['fades'] and r['other'] == 0 and r['crackStays'] and r['dries'] and r['goes'], r)
        check('no errors', not errs, errs[:5]); print('ALL PASS' if not bad else f'FAIL: {bad}'); await b.close()
asyncio.run(main())
