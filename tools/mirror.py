import os, re, sys, asyncio, json
from playwright.async_api import async_playwright
# The mirror (src/ev/mirror.js): what it shows, who is wrong in it, the event, bullets, putting everything back.
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')
HELP = re.search(r"HELP = r'''(.*?)'''", open(os.path.join(HERE, 'events.py')).read(), re.S).group(1)
MORE = r'''() => { const { g, E, T } = EV, K = EV.K = E.KINDS.mirror, C = DBG.camera, R = DBG.renderer;
  /** A night with the mirror, n people let in, the first `imps` of them impostors; stops on a ride. */
  EV.cab = (n = 3, imps = 0, seed = 77, o = {}) => { DBG.menu.hide(); g.eventsOn = false; g.seed = seed; g.start({ night: 4, dev: { night: 4, visitor: '*human', dark: 'none', impostor: 'none', immortal: false, ammo: true, ready: true, crew: 'off', events: 'mirror', length: 20, ...o } });
    let made = 0; for (let i = 0; i < 60 * 300; i++) { EV.step(); if (g.visitor && !g.visitor.seenT) { g.visitor.seenT = 1; if (made++ < imps) g.visitor.impostor = true; }
      if (g.passengers.filter(p => p.state === 'standing').length >= n && g.state === 'descending' && g.stateT > 0.5) break; if (g.state === 'open' && g.passengers.length >= n) g.pressClose(); } g.eventsOn = true; };
  EV.back = (x = 0, z = 0.05, y = 1.6) => { C.parent.position.set(x, 0, z); C.parent.rotation.y = 0; C.position.set(0, y, 0); C.rotation.set(0.3, Math.PI, 0, 'YXZ'); C.updateMatrixWorld(); };
  EV.front = () => { C.parent.position.set(0, 0, 0.3); C.position.set(0, 1.6, 0); C.rotation.set(0, 0, 0, 'YXZ'); C.updateMatrixWorld(); };
  /** What the glass shows, averaged over a box of the texture (as seen: left to right). */
  EV.px = () => { const b = new Uint8Array(400 * 240 * 4); R.readRenderTargetPixels(K.rt, 0, 0, 400, 240, b); return b; };
  EV.diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n / (a.length / 4); };
  EV.look = () => { EV.step(8); EV.shot(); return EV.px(); };
  EV.ray = (u, y) => { const p = K.glass.localToWorld(new T.Vector3((u - 0.5) * 0.96, (y - 0.5) * 0.58, 0)), c = C.getWorldPosition(new T.Vector3()); return new T.Raycaster(c, p.sub(c).normalize()); }; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        errs = []; bad = []
        async def page(q=''):
            pg = await b.new_page(viewport={'width': 640, 'height': 460})
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still{q}'); await pg.wait_for_function('window.DBG'); await pg.evaluate(HELP); await pg.evaluate(MORE); return pg
        pg = await page()
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, json.dumps(i, default=str)[:700]); bad.append(n) if not c else None
        ev = lambda js: pg.evaluate('(() => { const { g, E, T } = EV, K = EV.K, R = DBG.renderer; ' + js + ' })()')
        # ---- only on its nights, costs nothing otherwise ----
        r = await ev("g.start({ night: 3 }); EV.back(); EV.step(30); EV.shot(); const off = [K.glass.parent.visible, K.stats.passes]; EV.cab(1, 0); EV.front(); EV.step(5); const n = K.stats.passes; EV.shot(); const front = K.stats.passes - n; EV.step(400); return { off, front, on: K.glass.parent.visible };")
        check('hangs there only on its nights; not drawn while you look at the doors', r == {'off': [False, 0], 'front': 0, 'on': True}, r)
        # ---- the picture ----
        r = await ev("""EV.cab(4, 0, 78); g.eventsOn = false; EV.back(); EV.step(20); const n0 = K.stats.passes; for (let i = 0; i < 12; i++) { EV.step(); EV.shot(); } const every = 12 / (K.stats.passes - n0); const people = K.stats.calls;
          const vis = []; DBG.scene.traverse(o => vis.push([o, o.visible])); const rot = g.passengers.map(p => p.inst.h.head.rotation.toArray().join()); R.info.autoReset = true; EV.step(8);
          const rt2 = new T.WebGLRenderTarget(64, 48), before = [R.xr.enabled, R.autoClear, R.shadowMap.autoUpdate, DBG.scene.matrixWorldAutoUpdate]; R.setRenderTarget(rt2); const n = K.stats.passes; R.render(DBG.scene, DBG.camera); const same = R.getRenderTarget() === rt2 && K.stats.passes === n + 1; R.setRenderTarget(null);
          const after = [R.xr.enabled, R.autoClear, R.shadowMap.autoUpdate, DBG.scene.matrixWorldAutoUpdate]; const b2 = new Uint8Array(64 * 48 * 4); R.readRenderTargetPixels(rt2, 0, 0, 64, 48, b2); rt2.dispose(); let lit = 0; for (let i = 0; i < b2.length; i += 4) if (b2[i] + b2[i + 1] + b2[i + 2] > 30) lit++;
          return { every, people, same, state: before.join() === after.join(), lit: lit / 3072, leftHidden: vis.filter(([o, v]) => o.visible !== v && !DBG.game.crewApi.plates.some((q) => q.m === o)).length, kids: DBG.scene.children.filter(o => o.type === 'Group' && !o.parent).length };""")
        check('4 people aboard: under 40 draw calls, every 3rd frame, renderer and scene put back', r['people'] <= 40 and 2.9 < r['every'] < 3.1 and r['same'] and r['state'] and r['lit'] > 0.4 and r['leftHidden'] == 0, r)
        r = await ev("""EV.back(); EV.step(4); EV.until(() => g.state === 'open'); let top = 0; for (let i = 0; i < 900 && !(g.visitor && g.visitor.z > -1.95); i += 30) { EV.step(30); EV.back(); EV.shot(); if (g.visitor && g.visitor.def.kind === 'human') top = Math.max(top, K.stats.calls); } const h = top; return [h, g.state, g.passengers.length];""")
        check('with the doors open: under 50', 20 < r[0] <= 50, r)
        await pg.screenshot(path=os.path.join(OUT, 'mirror_open.png'))
        r = await ev("""const out = []; for (const [x, z, y] of [[0, 0.3, 1.6], [0.7, 0.8, 1.2], [-0.7, 0.8, 1.9], [0, 0.82, 1.75], [0, -0.8, 1.6], [0.78, -0.8, 1.1]]) { EV.back(x, z, y); const a = EV.look(); let s = 0, nan = 0; for (let i = 0; i < a.length; i += 4) s += a[i] + a[i + 1] + a[i + 2]; out.push(Math.round(s / (a.length / 4))); } return out;""")
        check('a picture from every corner of the cabin', all(q > 12 for q in r), r)
        # ---- the clues ----
        r = await ev("""const out = [], kinds = new Set(); for (const s of [3, 11, 12, 25]) { EV.cab(3, 2, s); g.eventsOn = false; EV.front(); EV.step(30); out.push(g.passengers.map(p => [!!p.impostor, K.clueOf(p)])); g.passengers.forEach(p => p.impostor && kinds.add(K.clueOf(p))); } return { out, kinds: [...kinds] };""")
        check('every impostor has a clue, two never the same, nobody else has one', all(all((c is not None) == i for i, c in q) and len({c for i, c in q if i}) == 2 for q in r['out']) and set(r['kinds']) == {'none', 'still', 'face'}, r)
        r = await ev("""const res = {}; for (let s = 1; s < 30 && Object.keys(res).length < 3; s++) { EV.cab(1, 1, s); g.eventsOn = false; EV.back(); EV.step(40); const p = g.passengers[0], c = K.clueOf(p); if (res[c]) continue; const was = p.inst.h.head.rotation.toArray().join(), o = p.inst.object, ry = o.rotation.y, m = p.inst.h.face.mesh.material, now = () => { for (let i = 0; i < 4; i++) EV.shot(); return EV.px(); }, a = now();
            const kept = p.inst.h.face.mesh.material === m && o.visible; p.impostor = false; const K2 = K.clueOf(p); EV.shot(); g.passengers.splice(0, 1); const e = now(); g.passengers.push(p); res[c] = { gone: EV.diff(a, e), kept, order: p.inst.h.head.rotation.order }; } return res;""")
        check("'none': as if nobody stood there; the others do show; the real person is left alone", set(r) == {'none', 'still', 'face'} and r['none']['gone'] < 0.01 and r['still']['gone'] > 0.012 and r['face']['gone'] > 0.005 and all(q['kept'] and q['order'] == 'XYZ' for q in r.values()), r)
        r = await ev("""g.eventsOn = false; const kit = []; EV.cab(1, 0, 5); g.eventsOn = false; EV.until(() => g.state === 'open'); if (g.visitor) g.visitor.impostor = true; EV.until(() => g.visitor && g.visitor.z > -2, 900); EV.back(); const v = g.visitor; const a = EV.look(); if (v) v.impostor = false; const b = EV.look(); const boarded = []; if (v) { v.impostor = true; } for (let i = 0; i < 900 && g.state !== 'descending'; i++) { EV.step(); const p = g.passengers.find(q => q.impostor); if (p) boarded.push(K.clueOf(p)); if (p && p.state === 'standing' && g.state === 'open') g.pressClose(); } return { at: !!v, diff: EV.diff(a, b), clue: boarded.filter(Boolean).length, frames: boarded.length };""")
        check('nothing wrong with whoever is at the doors, nor before the first ride', r['at'] and r['diff'] < 0.05 and r['clue'] == 0 and r['frames'] > 0, r)
        r = await ev("""const cnt = (imp) => { EV.cab(1, imp, 41); g.eventsOn = false; let w = 0; EV.back(); EV.until(() => g.state === 'open'); if (g.visitor) g.visitor.impostor = !!imp; for (let i = 0; i < 60 * 22; i++) { EV.step(); if (i % 3 === 0) { EV.back(); EV.shot(); } if (g.state === 'open' && g.passengers.length > 1 && g.passengers.every(p => p.state === 'standing')) g.pressClose(); if (K.uniforms.wink.value < 0.5) w++; } return w; }; return [cnt(0), cnt(1)];""")
        check('the wink of the glass is the same for a person and an impostor', r[0] > 0 and abs(r[0] - r[1]) <= 4, r)
        # ---- planning ----
        r = await ev("""const o = { none: 0, bad: 0, late: 0, n: 0 }; g.start({ night: 5 }); const f = g.features, ev0 = [f.events, f.fresh, f.eventCount]; f.events = ['two', 'door', 'mirror']; f.fresh = null; f.eventCount = 3; for (let s = 1; s <= 80; s++) { g.seed = s * 7919; g.buildSchedule(); const i = g.schedule.findIndex(e => e.event === 'mirror'); o.n++; if (i < 0) o.none++; else { if (!K.ok(g.schedule[i], i)) o.bad++; const im = g.schedule.map((e, k) => e.impostor ? k : -1).filter(k => k >= 0); if (im.length && !im.some(k => i >= k && i <= k + 2)) o.late++; } } [f.events, f.fresh, f.eventCount] = ev0; return o;""")
        check('planned every time, while an impostor should be aboard', r['none'] == 0 and r['bad'] == 0 and r['late'] == 0, r)
        r = await ev("""g.start({ night: 5 }); const dv = g.devRun; g.schedule.forEach(e => { e.event = null; }); g.schedule[1].event = 'mirror'; const s = g.schedule; g.passengers = []; const e = s[1]; g.state = 'descending'; g.stateT = 1.5; g.gearHold = false; const ok = K.ready(e); return { ok, moved: s.findIndex(q => q.event === 'mirror') };""")
        check('nobody aboard: it waits for a later ride', not r['ok'] and r['moved'] == 2, r)
        # ---- the event: each variant, watched / ignored / left in the middle ----
        for v in ['hand', 'extra', 'you', 'turn']:
            r = await ev("""K.force = '%s'; EV.cab(3, 1, 81); EV.front(); const n = g.passengers.length; EV.until(() => E.active === 'mirror', 600); const T0 = g.t, st = []; let a = null, top = 0, dark = 0, jump = 0, prev = null, spun = false;
              for (let i = 0; i < 60 * 25 && E.active === 'mirror'; i++) { EV.step(); if (K.ev.stage === 'look' && K.ev.t > 0.3 && !spun) { spun = true; } if (spun) EV.back(); if (st[st.length - 1] !== K.ev.stage) st.push(K.ev.stage);
                const p = K.you2.on ? DBG.scene.children.find(o => o.userData.eyes) : null; if (p && prev) jump = Math.max(jump, p.position.distanceTo(prev)); prev = p ? p.position.clone() : null;
                if (K.ev.stage === 'scare') { if (!a && K.ev.t > 0.1) { EV.shot(); a = EV.px(); } if (Math.abs(K.ev.t - 4) < 0.009 || (!K.snap && K.ev.t > 3.8)) { K.snap = 1; EV.shot(); K.d = EV.diff(a, EV.px()); top = K.stats.calls; } } }
              const d = K.d; K.snap = K.d = 0; const t = g.t - T0; EV.step(); return { st: st.join(), t: +t.toFixed(1), d, top, jump, rate: E.rate, extra: !!K.extra.o, state: g.state, n: [n, g.passengers.length], arrives: EV.until(() => g.state === 'open', 1500) != null };""" % v)
            check(f'{v}: stutter, look, scare, gone; harmless; the ride goes on', r['st'].startswith('stutter,look,scare,gone,over') and 6 < r['t'] < 14 and r['rate'] == 1 and not r['extra'] and r['arrives'] and r['n'][0] == r['n'][1] and r['top'] <= 45 and r['jump'] < 0.05 and (v == 'hand' or r['d'] > 0.004), r)
            r = await ev("""K.force = '%s'; EV.cab(2, 1, 60); EV.front(); const t = EV.until(() => E.active === 'mirror', 600); const n = EV.until(() => E.active !== 'mirror', 60 * 30); return { t, n, state: g.state, rate: E.rate };""" % v)
            check(f'{v}: never looking is fine too', r['t'] is not None and r['n'] and r['n'] < 17 and r['state'] in ('descending', 'opening') and r['rate'] == 1, r)
        r = await ev("""const out = [], L = E.KINDS; for (const v of K.VARIANTS) for (const at of ['stutter', 'look', 'scare', 'gone', 'over']) for (const how of ['title', 'restart', 'over']) { K.force = v; EV.cab(2, 1, 90); EV.back(); if (EV.until(() => K.ev.stage === at, 60 * 20) == null) { out.push([v, at, 'never']); continue; } EV.step(20); EV.shot(); if (how === 'title') { g.pause(); const s = K.ev.t; EV.shot(); DBG.menu.onAction('title'); } else if (how === 'restart') { g.pause(); DBG.menu.onAction('restart'); } else { g.jumpscare && g.passengerAttack(g.passengers[0]); EV.step(60 * 7); }
              if (E.active || K.ev.stage || K.extra.o || K.you2.on || K.ev.turn || (how !== 'over' && E.rate !== 1) || DBG.scene.children.some(o => o.userData.eyes && o.visible)) out.push([v, at, how, E.active, K.ev.stage, E.rate]); g.eventsOn = false; g.start({ night: 1 }); EV.step(3); g.eventsOn = true; if (K.glass.parent.visible) out.push('still hangs'); } return out;""")
        check('title, restart and game over in the middle of every stage put everything away', r == [], r)
        # ---- bullets ----
        r = await ev("""K.force = 'extra'; EV.cab(2, 0, 81); EV.back(); g.features.gun = true; const S = (u, y) => { DBG.gear.ready(); EV.back(); return g.shoot(EV.ray(u, y)); }; const a = []; EV.until(() => K.ev.stage === 'scare', 1200); EV.step(60); a.push(S(0.45, 0.6), K.hits, K.ev.stage); a.push(EV.until(() => E.active !== 'mirror', 900) != null); g.eventsOn = false; for (let i = 0; i < 8; i++) { S(0.2 + i * 0.08, 0.3 + (i % 3) * 0.2); EV.step(30); } a.push(K.hits); EV.back(); const p = EV.look(); let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i]; a.push(s > 0); g.start({ night: 5, dev: g.devRun }); a.push(K.hits); return a;""")
        check('a bullet cracks it, ends the scare, it still works, whole again next night', r == ['wasted', 1, 'gone', True, 6, True, 0], r)
        await pg.screenshot(path=os.path.join(OUT, 'mirror_shot.png'))
        # ---- people keep clear of it ----
        r = await ev("""EV.cab(4, 0, 33); g.eventsOn = false; let worst = 9, jump = 0; const v = new T.Vector3(), last = new Map(); for (let i = 0; i < 900 && g.state !== 'opening'; i++) { g.fearPulse = 1; const q = g.passengers[0]; if (i > 100) { q.x = 0.15; q.z = 0.95; } EV.step(); K.glass.parent.updateWorldMatrix(true, true); for (const p of g.passengers) { p.inst.h.head.updateWorldMatrix(true, false); v.set(0, 0.25, -0.12).applyMatrix4(p.inst.h.head.matrixWorld); if (Math.abs(v.x) < 0.49) { const w = K.glass.worldToLocal(v.clone()); if (w.y > -0.31) worst = Math.min(worst, w.z); } const o = p.inst.object.position, l = last.get(p); if (l && p !== q) jump = Math.max(jump, l.distanceTo(o)); last.set(p, o.clone()); } } return { worst, jump, at: g.passengers[0].z };""")
        check('nobody gets a head through it, nobody jumps', r['worst'] > -0.02 and r['jump'] < 0.09, r)
        # ---- memory ----
        r = await ev("""const out = []; for (let k = 0; k < 6; k++) { for (const v of K.VARIANTS) { K.force = v; EV.cab(3, 2, 50); EV.back(); EV.until(() => K.ev.stage === 'scare', 1500); for (let i = 0; i < 10; i++) { EV.step(12); EV.shot(); } g.pause(); DBG.menu.onAction('title'); } g.eventsOn = false; DBG.setup({ kind: 'none', night: 4, t: 1 }); g.clearVisitor(); EV.shot(); out.push(R.info.memory.geometries + '/' + R.info.memory.textures + '/' + R.info.programs.length); g.eventsOn = true; } return out;""")
        check('memory flat over 6 rounds', len(set(r[1:])) == 1, r)
        await pg.close()
        # ---- VR hands, phone ----
        pg = await page(); r = await ev("""E.fakeVR = true; const h = DBG.hands._build('right'); const gr = DBG.hands.slots[0].grip; gr.visible = true; gr.add(h.root); h.root.position.set(0.2, 1.3, 0.1); K.force = 'you'; EV.cab(2, 0, 81); EV.back(); g.eventsOn = false; const now = () => { K.uniforms.t.value; for (let i = 0; i < 4; i++) EV.shot(); return EV.px(); }; EV.step(8); h.root.visible = true; const a = now(), a2 = now(); h.root.visible = false; const b = now(); h.root.removeFromParent(); gr.visible = false; g.eventsOn = true; const t = EV.until(() => E.active === 'mirror', 900), e = EV.until(() => E.active !== 'mirror', 1500); return { d: EV.diff(a, b), still: EV.diff(a, a2), t, e };""")
        check('VR: your hands show in it; the event runs', r['d'] > 0.001 and r['d'] > r['still'] * 1.6 and r['e'], r)
        await pg.close(); pg = await page('&touch&lang=es'); r = await ev("""K.force = 'turn'; EV.cab(2, 1, 81); let said = 0; const t = EV.until(() => K.ev.stage === 'look', 900); EV.back(); const e = EV.until(() => E.active !== 'mirror', 1500); return { t, e, tap: E.select(EV.ray(0.5, 0.5)) };""")
        check('phone, in Spanish: the event runs, a tap on it does no harm', r['t'] is not None and r['e'] and not r['tap'], r)
        check('no errors', not errs, errs[:4]); await b.close(); print('ALL PASS' if not bad else f'FAIL: {bad}')
asyncio.run(main())
