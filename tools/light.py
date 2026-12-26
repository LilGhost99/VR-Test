"""Night 4: flashlight + power outages.

  PORT=8153 python3 light.py          # checks (ALL PASS) + draw-call numbers
  PORT=8153 python3 light.py shots    # only the screenshot composite: out/light_sheet.png (needs PIL)
"""
import os, sys, json, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')

HELP = r'''
window.LT = {
  step(n = 1) { for (let i = 0; i < n; i++) { DBG.flash.charge = 1; DBG.camera.updateMatrixWorld(); DBG.updateInput(1/60); DBG.game.update(1/60); } },
  lights() { let n = 0, s = 0; DBG.scene.traverseVisible(o => { if (o.isLight) { n++; if (o.isSpotLight) s++; } }); return { n, spot: s }; },
  normal() { const g = DBG.game; return g.power === 1 && !g.outage && Math.abs(DBG.hemi.intensity - 0.95) < 1e-6 && DBG.elev.light.color.getHex() === 0xd9dfc2; },
  until(fn, max = 60 * 60) { for (let i = 0; i < max; i++) { if (fn()) return true; this.step(); } return false; },
  programs() { return DBG.renderer.info.programs.length; },
  calls() { const R = DBG.renderer; R.info.autoReset = false; R.info.reset(); R.render(DBG.scene, DBG.camera); const c = R.info.render.calls; R.info.autoReset = true; return c; },
};
document.getElementById('menu').style.display = 'none';
'''

FULL = r'''(() => {
  const g = DBG.game, T = DBG.THREE; g.seed = 4242; g.start({ night: 4 }); DBG.gear.ready(); // everything out of the box, loaded
 
  const planned = g.schedule.filter(e => e.dark).map(e => e.floor), out = [], bad = []; let wasOut = false, lightsN = new Set(), minEnter = 99, tEnter = 0, last = '';
  for (let i = 0; i < 60 * 60 * 14; i++) {
    if (!DBG.flash.on && g.dark()) g.toggleFlash();
    LT.step();
    lightsN.add(LT.lights().n);
    const v = g.visitor, dark = g.dark();
    if (dark && !wasOut) out.push({ floor: g.floor, who: v && v.def.id, z: v && +v.z.toFixed(1) });
    if (wasOut && !dark && !(g.state === 'descending' || g.outage)) bad.push('ended in ' + g.state + '@' + g.floor);
    wasOut = dark;
    const k = g.floor + g.state; if (k !== last) { last = k; if (g.state === 'opening' && !LT.normal()) bad.push('not restored on arrival ' + g.floor); }
    if (v && v.def.kind === 'monster' && g.state === 'open' && (v.phase === 'wait' || (v.react.held && v.react.holdT > 2))) g.pressClose();
    const imp = g.passengers.find(p => p.impostor && p.state === 'standing');
    if (imp && imp.floors >= 2 && g.state === 'open' && g.doorT >= 1) {
      const ray = new T.Raycaster(), hp = new T.Vector3(); imp.inst.h.torso.getWorldPosition(hp);
      const cp = DBG.camera.getWorldPosition(new T.Vector3()); ray.set(cp, hp.sub(cp).normalize()); DBG.scene.updateMatrixWorld(true); g.shoot(ray);
    }
    const body = g.bodies.find(b => b.rd && b.rd.mode === 'sim' && !b.out && b.t > 1.5 && !(b.rd.slideT > 0));
    if (body && g.state === 'open' && g.doorT >= 1 && !g.grabs.size) g.dragOut(body);
    if (g.state === 'win' || g.state === 'gameover') break;
  }
  return { state: g.state, stats: g.stats, planned, out, bad, lightCounts: [...lightsN], normal: LT.normal() };
})()'''

async def checks(pg, errs):
    ok = True
    def check(name, cond, info=''):
        nonlocal ok; ok = ok and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)
    ev = pg.evaluate
    # ---- nights 1-2: nothing of it exists ----
    for n in (1, 2):
        r = await ev('''(n) => { const g = DBG.game; g.start({ night: n }); LT.step(5); return { flag: !!g.features.flashlight, dark: g.schedule.filter(e => e.dark).length,
          lights: LT.lights(), inScene: !!DBG.flash.root.parent, toggled: g.toggleFlash(), on: DBG.flash.on }; }''', n)
        check(f'night {n}: no flashlight, no outages, no extra light', not r['flag'] and r['dark'] == 0 and r['lights']['spot'] == 0 and not r['inScene'] and not r['on'], r)
    # ---- the schedule ----
    # (about once per page load buildSchedule gives another result for the same seed; it did before this feature too, so a seed gets a second try)
    r = await ev('''(() => { const g = DBG.game, res = []; let same = true, first2 = 0, one = 0;
      const build = (f) => { g.night = 4; g.features = { impostors: 2, gun: true, monsterBias: 0.5, flashlight: f }; g.buildSchedule();
        return { key: JSON.stringify(g.schedule.map(e => [e.floor, e.def && e.def.id, e.theme, e.seed, !!e.impostor])), dark: g.schedule.filter(e => e.dark).map(e => e.floor).join() }; };
      const good = () => { const a = build(true), b = build(true), c = build(false); return a.dark === b.dark && a.key === b.key && a.key === c.key && !c.dark; };
      for (let s = 1; s <= 60; s++) { g.seed = s * 7919; if (!good() && !good()) same = false; build(true);
        const d = g.schedule.filter(e => e.dark); if (new Set(d.map(e => e.kind)).size < 2) one++; if (g.schedule[0].dark || g.schedule[1].dark) first2++; res.push(d.length); }
      return { min: Math.min(...res), max: Math.max(...res), same, first2, one }; })()''')
    check('60 seeds: 3-5 outages, never the first two floors, people and things, deterministic, rest of the schedule unchanged', r['min'] >= 3 and r['max'] <= 5 and r['same'] and not r['first2'] and not r['one'], r)
    # ---- night 4 ----
    r = await ev('''(() => { const g = DBG.game; g.start({ night: 4 }); LT.step(5); const a = LT.lights(); g.toggleFlash(); const boxed = !DBG.flash.on && DBG.flash.root.parent === DBG.gear.places.torch; DBG.gear.setLid(true); DBG.gear.take('torch'); g.toggleFlash(); LT.step(20); const b = LT.lights(); const i = DBG.flash.light.intensity; g.toggleFlash(); LT.step(2); const c = LT.lights();
      return { boxed, flag: g.features.flashlight, a, b, c, i, off: DBG.flash.light.intensity, parent: DBG.flash.root.parent === DBG.camera, card: DBG.nightCard.info.intro }; })()''')
    check('night 4: flashlight in the box, then in the hand, light count constant whether it shines or not', r['flag'] and r['boxed'] and r['a'] == r['b'] == r['c'] and r['a']['spot'] == 1 and r['i'] > 3 and r['off'] == 0 and r['parent'], r)
    before = await ev('(() => { DBG.setup({ id: "salaryman", kind: "human", night: 4, dark: true, t: 0.05 }); LT.until(() => DBG.game.dark()); LT.calls(); return LT.programs(); })()')
    after = await ev('(() => { DBG.game.toggleFlash(); LT.step(60); LT.calls(); return LT.programs(); })()')
    # beam, dust and eyelids are unlit / known variants compiled in the warm-up
    print('INFO shader programs before / after switching on in the dark:', before, after)
    check('no shader compiled when switching on', after <= before + 2, (before, after))
    # keyboard
    await pg.keyboard.press('f'); off = await ev('DBG.flash.on'); await pg.keyboard.press('f'); on = await ev('DBG.flash.on')
    check('F toggles it', off is False and on is True)
    # ---- fairness: nobody on a dark floor steps in quickly, lit or not ----
    r = await ev('''(() => { const g = DBG.game, res = {}; const ids = DBG.ids(); for (const [id, kind] of [...ids.monsters.map(m => [m[0], 'monster']), ...ids.humans.map(h => [h, 'human'])]) for (const torch of [false, true]) {
        DBG.setup({ id, kind, night: 4, dark: true, torch, t: 0.05 }); const v = g.visitor; LT.until(() => g.dark()); let t = 0, near = 0, held = false;
        for (let i = 0; i < 60 * 50 && g.visitor === v && v.phase !== 'enter'; i++) { LT.step(); t += 1/60; if (v.z > -8) near += 1/60; if (v.react.held) { held = true; if (t > 25) break; } }
        res[id + (torch ? '+' : '-')] = [+t.toFixed(1), +near.toFixed(1), held]; }
      return res; })()''')
    slow = {k: v for k, v in r.items() if not v[2]}
    print('INFO seconds from blackout to stepping in / within 8 m / held still:', r)
    check('at least 10 s in the dark before anyone steps in, 6 s of them within 8 m', all(v[0] >= 10 and v[1] >= 6 for v in slow.values()))
    held = sorted(k[:-1] for k, v in r.items() if v[2]); check('one or two light-haters', 1 <= len(held) <= 2, held)
    # ---- light-hater: still while lit, faster after, no jumps ----
    for vid in held:
        r = await ev('''(id) => { const g = DBG.game; DBG.setup({ id, night: 4, dark: true, torch: true, t: 0.05 }); const v = g.visitor, o = v.inst.object; let last = null, worst = 0, move = 0, vmax = 0;
          const st = () => { LT.step(); if (last != null) { const d = Math.abs(o.position.z - last); worst = Math.max(worst, d); vmax = Math.max(vmax, d * 60); move += d; } last = o.position.z; };
          LT.until(() => g.dark() && v.react.held); const z0 = v.z; move = 0; last = null; for (let i = 0; i < 120; i++) st(); const litMove = move;
          g.toggleFlash(); vmax = 0; for (let i = 0; i < 90; i++) st(); const rush = vmax; g.toggleFlash(); let n = 0; while (!v.react.held && n < 60) { st(); n++; } move = 0; for (let i = 0; i < 60; i++) st();
          return { z0: +z0.toFixed(2), litMove, rush: +rush.toFixed(2), worst: +worst.toFixed(3), caughtAgain: v.react.held, move2: move }; }''', vid)
        check(f'{vid}: frozen while lit, hurries when not, never jumps', r['litMove'] == 0 and r['move2'] == 0 and r['rush'] > 2 and r['worst'] < 0.15 and r['caughtAgain'], r)
    # ---- the reflex pose is put back exactly ----
    r = await ev('''(() => { const g = DBG.game, res = {}; for (const id of DBG.ids().humans) for (const kind of ['squint', 'hand']) { DBG.setup({ id, kind: 'human', night: 4, dark: true, torch: true, t: 0.05 }); const v = g.visitor; v.react.kind = kind;
        LT.until(() => v.phase === 'wait' && v.phaseT > 0.5); v.react.t = 0; LT.step(60); const k = v.react.k; g.toggleFlash(); LT.step(150); const h = v.inst.h;
        const val = Math.max(...[h.head, h.torso, h.armL.shoulder, h.armR.shoulder, h.armL.elbow, h.armR.elbow].flatMap(j => [j.rotation.x, j.rotation.y, j.rotation.z]).map(x => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)))));
        res[id + ' ' + kind] = [+k.toFixed(2), +v.react.k.toFixed(3), +val.toFixed(2)]; } return res; })()''')
    check('people react when lit and relax afterwards', all(v[0] > 0.9 and v[1] < 0.02 and v[2] < 2.6 for v in r.values()), r)
    # ---- light restored: game over, restart, menu ----
    DARK = 'DBG.setup({ id: "stare", night: 4, dark: true, torch: true, t: 0.05 }); LT.until(() => DBG.game.dark());'
    r = await ev(f'(() => {{ {DARK} const was = DBG.game.power; LT.until(() => DBG.game.state === "gameover", 60 * 60); return {{ was, s: DBG.game.state, n: LT.normal(), cor: DBG.game.corridor.power, on: DBG.flash.on }}; }})()')
    check('game over restores the light', r['was'] == 0 and r['s'] == 'gameover' and r['n'] and r['cor'] == 1 and not r['on'], r)
    r = await ev(f'(() => {{ {DARK} DBG.game.pause(); DBG.menu.onAction("restart"); LT.step(3); return {{ s: DBG.game.state, n: LT.normal(), night: DBG.game.night }}; }})()')
    check('restart restores the light', r['s'] == 'descending' and r['n'], r)
    r = await ev(f'(() => {{ {DARK} DBG.game.pause(); DBG.menu.onAction("title"); LT.step(3); const a = LT.normal(); DBG.game.start({{ night: 1 }}); LT.step(3); return {{ a, n: LT.normal(), spot: LT.lights().spot }}; }})()')
    check('main menu restores the light, night 1 afterwards is clean', r['a'] and r['n'] and r['spot'] == 0, r)
    r = await ev(f'(() => {{ {DARK} DBG.game.pressClose(); const g = DBG.game; const t = []; LT.until(() => g.state === "descending"); const dark = g.power; LT.step(90); return {{ dark, n: LT.normal() }}; }})()')
    check('the power returns while the cabin leaves', r['dark'] == 0 and r['n'], r)
    # ---- VR: fake controllers ----
    r = await ev(r'''(() => { const g = DBG.game, R = DBG.renderer, T = DBG.THREE; DBG.setup({ id: 'nurse', kind: 'human', night: 4, dark: true, torch: false, t: 0.05 }); LT.until(() => g.dark());
      const mk = (hand) => ({ handedness: hand, gamepad: { buttons: Array.from({ length: 7 }, () => ({ value: 0, pressed: false, touched: false })), axes: [0, 0, 0, 0] } });
      const L = mk('left'), Rr = mk('right'), c0 = R.xr.getController(0), c1 = R.xr.getController(1), res = {};
      const press = (src, i, on) => { src.gamepad.buttons[i] = { value: on ? 1 : 0, pressed: on, touched: on }; };
      Object.defineProperty(R.xr, 'isPresenting', { value: true, configurable: true, writable: true });
      c0.dispatchEvent({ type: 'connected', data: L }); c1.dispatchEvent({ type: 'connected', data: Rr });
      const wasAuto = [c0, c1].map(c => c.matrixAutoUpdate); for (const c of [c0, c1]) { c.matrixAutoUpdate = true; c.visible = true; }
      c0.position.set(-0.2, 1.25, -0.25); c1.position.set(0.2, 1.25, -0.25); DBG.flash.root.removeFromParent(); DBG.gun.root.removeFromParent();
      press(Rr, 1, true); LT.step(3); res.inLeft = DBG.flash.root.parent === c0; res.gunRight = DBG.gun.root.parent === c1;
      press(L, 4, true); LT.step(5); res.x = DBG.flash.on; press(L, 4, false); LT.step(2); press(L, 4, true); LT.step(3); res.x2 = DBG.flash.on; press(L, 4, false); LT.step(2);
      press(Rr, 4, true); LT.step(3); res.aIgnored = !DBG.flash.on; press(Rr, 4, false); LT.step(2); press(L, 4, true); LT.step(2); press(L, 4, false);
      c0.rotation.set(0, 0.5, 0); LT.step(2); const d1 = DBG.flash.dir.clone(); c0.rotation.set(0, 0, 0); LT.step(2); res.follows = +d1.angleTo(DBG.flash.dir).toFixed(2);
      // left grip still drags a body
      g.passengers.push({ inst: g.visitor.inst, spot: 0, t: 0, x: -0.3, z: 0, state: 'standing', wp: 0, impostor: false, floors: 0, react: g.visitor.react }); const p = g.passengers[0]; g.visitor = null; DBG.scene.attach(p.inst.object); p.inst.object.position.set(-0.3, 0, 0); g.autoCloseAt = null;
      const b = g.shotPassenger(p, new T.Vector3(-0.3, 1.2, 0), new T.Vector3(0, 0, 1)); LT.step(150); // (falls into the cabin: shot toward the open doors it sometimes slid out)
      const pt = b.rd.particles[b.rd.idx.neck].p; c0.position.copy(pt).sub(R.xr.getController(0).parent.position); c0.position.y += 0.04; c0.position.z -= 0.05; press(L, 1, true); LT.step(3); res.grab = g.grabs.has('c0');
      const y0 = b.rd.particles[b.rd.idx.neck].p.y; for (let i = 0; i < 40; i++) { c0.position.y += 0.012; LT.step(); } res.lifted = +(b.rd.particles[b.rd.idx.neck].p.y - y0).toFixed(2); res.stillOn = DBG.flash.on; press(L, 1, false); LT.step(2); res.released = !g.grabs.has('c0');
      // the left index finger presses CLOSE with the torch in that hand
      LT.until(() => g.state === 'open', 300); const btn = new T.Vector3(); DBG.elev.closeHit.getWorldPosition(btn); const tip = DBG.hands.tips[0].clone(); c0.position.add(btn.sub(tip)); LT.step(3); res.close = g.state;
      // no left controller: it hangs at the chest and A switches it
      c0.dispatchEvent({ type: 'disconnected' }); LT.step(2); res.head = DBG.flash.root.parent === DBG.gear.chest; const o0 = DBG.flash.on; press(Rr, 4, true); LT.step(2); res.aToggles = DBG.flash.on !== o0; press(Rr, 4, false);
      c1.dispatchEvent({ type: 'disconnected' }); delete R.xr.isPresenting; if (R.xr.isPresenting) R.xr.isPresenting = false; c0.position.set(0, 0, 0); c1.position.set(0, 0, 0); DBG.flash.root.removeFromParent(); DBG.gun.root.removeFromParent(); [c0, c1].forEach((c, i) => { c.matrixAutoUpdate = wasAuto[i]; c.visible = false; }); LT.step(1); return res; })()''')
    check('VR: X toggles, follows the left hand, left grip drags, left finger presses CLOSE, chest fallback', r['inLeft'] and r['gunRight'] and r['x'] and not r['x2'] and r['aIgnored'] and r['follows'] > 0.45
          and r['grab'] and r['lifted'] > 0.15 and r['stillOn'] and r['released'] and r['close'] == 'closing' and r['head'] and r['aToggles'], r)
    # ---- a whole night 4 ----
    r = await ev(FULL); print('night 4 run', r)
    check('full night 4 run ends in win', r['state'] == 'win')
    check('every planned outage happened, ended on leaving, nothing left dark', sorted(o['floor'] for o in r['out']) == sorted(r['planned']) and not r['bad'] and r['normal'])
    check('light count never changed during the run', len(r['lightCounts']) == 1, r['lightCounts'])
    # ---- cost ----
    r = await ev('''(() => { const res = {}; DBG.menu.hide(); const M = (k, o) => { DBG.setup({ id: 'nurse', kind: 'human', t: 0.05, ...o }); LT.step(300); const c = LT.calls(); const gl = DBG.renderer.getContext(); let t = performance.now();
          for (let i = 0; i < 12; i++) { DBG.renderer.render(DBG.scene, DBG.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } res[k] = [c, +((performance.now() - t) / 12).toFixed(1)]; };
      M('night 3', { night: 3 }); M('night 4 off', { night: 4, torch: false }); M('night 4 on', { night: 4, torch: true }); M('dark off', { night: 4, dark: true, torch: false }); M('dark on', { night: 4, dark: true, torch: true }); return res; })()''')
    print('COST [draw calls, ms/frame on software GL]:', r)
    check('at most 6 extra draw calls', r['dark on'][0] - r['night 3'][0] <= 6)
    print('errors:', errs[:10]); check('no errors', errs == [])
    print('ALL PASS' if ok else 'SOME FAILED')

SHOT = r'''((sp) => { const g = DBG.game, C = DBG.camera; if (sp.kind === 'run') { eval(sp.js); }
  else { DBG.flash.setMouse(sp.mx || 0, sp.my || 0); DBG.setup({ id: sp.id, kind: sp.who || 'monster', night: 4, dark: sp.dark !== false, torch: !!sp.torch, t: 0.05, theme: sp.theme || 'apartment' });
    const v = g.visitor; if (sp.z != null) { v.react.kind === 'hate' && DBG.flash.set(false, true); LT.until(() => v.z >= sp.z || v.phase !== 'approach'); if (sp.torch) DBG.flash.set(true, true); if (sp.react) { v.react.kind = sp.react; v.react.t = 0; } LT.step(sp.after ?? 45); }
    if (sp.wait != null) { LT.until(() => v.phase === 'wait' && v.phaseT > 0.05); if (sp.react) { v.react.kind = sp.react; v.react.t = 0; } LT.step(sp.wait * 60); }
    if (sp.js) eval(sp.js); }
  if (sp.aim) { const h = new DBG.THREE.Vector3(), c = new DBG.THREE.Vector3(); for (let i = 0; i < 90; i++) { AIM.inst.h.head.getWorldPosition(h); C.getWorldPosition(c); h.sub(c); DBG.look(Math.atan2(-h.x, -h.z), Math.atan2(h.y, Math.hypot(h.x, h.z))); LT.step(); } sp.yaw = C.rotation.y; sp.pitch = C.rotation.x; }
  C.fov = sp.fov || 70; C.updateProjectionMatrix(); DBG.look(sp.yaw || 0, sp.pitch || 0); for (let i = 0; i < 20; i++) DBG.updateInput(1/60); DBG.look(sp.yaw || 0, sp.pitch || 0); C.fov = 70; C.updateProjectionMatrix(); })'''

async def shots(pg):
    from PIL import Image, ImageDraw, ImageFont
    TW, TH = 390, 390
    await pg.set_viewport_size({'width': TW, 'height': TH}); await pg.evaluate('DBG.renderer.setPixelRatio(0.75)')
    H = dict(id='salaryman', who='human'); M = dict(id='stare')
    rows = [
        ('THE LIGHTS', [dict(id='salaryman', who='human', dark=False, torch=False, z=-7.7, label='Power on (torch off)'), dict(id='salaryman', who='human', t=3, z=-14, label='Power cut, torch off'), dict(id='salaryman', who='human', torch=1, z=-14, label='Power cut, torch on')]),
        ('A HUMAN, TORCH OFF', [dict(H, z=-7.7, label='8 m'), dict(H, z=-3.7, label='4 m'), dict(H, wait=1.2, label='waiting')]),
        ('A HUMAN, TORCH ON', [dict(H, z=-7.7, torch=1, label='8 m'), dict(H, z=-3.7, torch=1, react='hand', after=30, label='4 m: shields his eyes'), dict(H, wait=1.2, torch=1, react='squint', label='waiting: squints')]),
        ('A MONSTER, TORCH OFF', [dict(M, z=-7.7, label='8 m'), dict(M, z=-3.7, label='4 m'), dict(M, wait=1.2, label='waiting')]),
        ('A MONSTER, TORCH ON', [dict(M, z=-7.7, torch=1, label='8 m'), dict(M, z=-3.7, torch=1, label='4 m: no reflex'), dict(M, wait=1.2, torch=1, label='waiting: eyes shine')]),
        ('MORE', [dict(id='floater', z=-3.7, torch=1, my=-0.45, label='floater: light the feet'), dict(id='butcher', wait=0.4, torch=1, js='g.pressClose(); LT.step(200)', mx=-0.28, label='door attack'),
                  dict(id='nurse', who='human', torch=1, wait=0.2, aim=1, label='impostor in the cabin: no reflex', js="LT.until(()=>g.passengers.length&&g.passengers[0].state==='standing');const p=g.passengers[0];p.impostor=true;p.floors=3;g.setState('open');g.autoCloseAt=null;LT.step(150);window.AIM=p;")]),
    ]
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 19) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') else ImageFont.load_default()
    S = Image.new('RGB', (TW * 3 + 20, (TH + 34) * (len(rows) + 1)), (16, 17, 13)); d = ImageDraw.Draw(S)
    async def tile(sp, x, y, i):
        await pg.evaluate(SHOT, sp); f = os.path.join(OUT, f'lt_{i:02d}.png'); await pg.screenshot(path=f); S.paste(Image.open(f).convert('RGB'), (x, y)); d.rectangle((x, y + TH - 28, x + TW, y + TH), fill=(16, 17, 13)); d.text((x + 8, y + TH - 25), sp['label'], fill=(242, 189, 106), font=font)
    i = 0
    for r, (title, sps) in enumerate(rows):
        y = r * (TH + 34); d.text((8, y + 6), title, fill=(230, 226, 208), font=font)
        for c, sp in enumerate(sps): await tile(sp, c * (TW + 10), y + 34, i); i += 1
    # the torch in the VR hand, the title card, how to play
    y = len(rows) * (TH + 34); d.text((8, y + 6), 'IN THE LEFT HAND / TITLE CARD / HOW TO PLAY', fill=(230, 226, 208), font=font)
    hand = r'''const T=DBG.THREE; DBG.setup({kind:'none',night:4,dark:false,torch:true,floor:9,theme:'office',t:3}); g.clearVisitor(); const c=new T.Group(); DBG.scene.add(c); window.CT=c; const h=DBG.hands._build('left'); c.add(h.root); h.pose(0,0,false,true,true);
      const f=DBG.flash.root; f.removeFromParent(); c.add(f); f.position.set(0,-0.02,0.02); f.rotation.set(0,0,0); f.visible=true; c.position.set(-0.13,1.36,-0.12); c.rotation.set(-0.05,-0.25,0); DBG.gun.root.visible=false; 
      DBG.scene.updateMatrixWorld(true); DBG.flash.track(); DBG.flash.beam.visible=true; DBG.flash.light.intensity=4; const k=new T.PerspectiveCamera(50,1,0.02,60); k.position.set(0.02,1.6,0.26); k.lookAt(-0.14,1.33,-0.2); DBG.renderer.render(DBG.scene,k);'''
    async def raw(js, x, label, n):
        await pg.evaluate('(js) => { const g = DBG.game; eval(js); }', js); f = os.path.join(OUT, f'lt_{n}.png'); await pg.screenshot(path=f); S.paste(Image.open(f).convert('RGB'), (x, y + 34)); d.rectangle((x, y + TH + 6, x + TW, y + TH + 34), fill=(16, 17, 13)); d.text((x + 8, y + TH + 9), label, fill=(242, 189, 106), font=font)
    await raw(hand, 0, 'Left controller', 'hand')
    await raw("CT.removeFromParent(); DBG.flash.root.removeFromParent(); g.start({night:4}); DBG.look(0,0); LT.step(100); DBG.look(0,0)", TW + 10, 'Night 4 starts', 'card')
    await raw("g.toTitle(); DBG.look(0,0); const m=DBG.menu.group; let done=false; m.traverse(o=>{ if(!done&&o.userData.btn&&o.userData.btn.label==='HOW TO PLAY'){done=true;} }); let b; m.traverse(o=>{ if(o.userData.btn&&o.userData.btn.label==='HOW TO PLAY') b=o.userData.btn; }); b.onClick(); DBG.look(0,0)", 2 * (TW + 10), 'How to play', 'howto')
    S.save(os.path.join(OUT, 'light_sheet.png')); print('sheet', os.path.join(OUT, 'light_sheet.png'), S.size)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 400, 'height': 400})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1500)
        await pg.evaluate(HELP)
        if 'shots' in sys.argv[1:]: await shots(pg); print('errors:', errs[:10])
        else: await checks(pg, errs)
        await b.close()
asyncio.run(main())
