import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')  # screenshots go here
os.makedirs(OUT, exist_ok=True)
import asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
# Controller vibration: a fake XR session with fake motors records every pulse. Checks each event, the right hand,
# silence when off / paused / in menus, and that no visitor feels different before the door is closed on it.
SETUP = r'''
window.H = (() => {
  const g = DBG.game, T = DBG.THREE, xr = DBG.renderer.xr, dt = 1/72;
  document.getElementById('menu').style.display = 'none';
  const H = { log: [], t: 0, kind: 'haptic', dt };
  const motor = (hand) => {
    const rec = (v, ms) => { H.log.push({ hand, v: +v.toFixed(3), ms, t: +H.t.toFixed(4) });
      if (!(v >= 0 && v <= 1) || !(ms > 0)) throw new Error('bad pulse ' + v + ' ' + ms);
      if (H.kind === 'throw') throw new Error('fake throw');
      return H.kind === 'reject' ? Promise.reject(new Error('fake reject')) : Promise.resolve(true); };
    return { pulse: rec, playEffect: (type, o) => rec(o.strongMagnitude, o.duration) };
  };
  const src = (hand) => {
    const m = motor(hand);
    const gp = { axes: [0,0,0,0], buttons: [0,1,2,3,4,5].map(() => ({ value: 0, pressed: false, touched: false })) };
    Object.defineProperty(gp, 'hapticActuators', { get: () => H.kind === 'vibration' || H.kind === 'none' ? undefined : H.kind === 'empty' ? [] : [{ pulse: m.pulse }] });
    Object.defineProperty(gp, 'vibrationActuator', { get: () => H.kind === 'vibration' ? { playEffect: m.playEffect } : null });
    const s = { handedness: hand, gamepad: gp };
    Object.defineProperty(s, 'hand', { get: () => H.kind === 'tracking' ? {} : null });
    return s;
  };
  H.L = src('left'); H.R = src('right');
  H.session = { inputSources: [H.L, H.R], visibilityState: 'visible' };
  xr.getSession = () => H.session;
  // order: which source sits on controller 0 / 1 (the browser may use either order)
  H.connect = (a, b) => { [a, b].forEach((s, i) => DBG.controllers[i].dispatchEvent({ type: 'connected', data: s })); };
  H.ctrl = (hand) => DBG.controllers.find((c) => c.userData.input.handedness === hand);
  H.connect(H.R, H.L);
  H.run = (sec, f) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { if (f && f(i) === false) return false; DBG.camera.updateMatrixWorld(); g.update(dt); H.t += dt; } return true; };
  H.take = () => { const l = H.log.filter((e) => e.v > 0); H.log.length = 0; return l; };
  /** Doors open on this visitor, nothing of the lift left in the motors. */
  H.visitor = (id) => { g.start({ night: 1 }); DBG.setup({ id, t: 0 }); H.log.length = 0; H.t = 0; };
  /** An empty cabin (doors open), a body on the floor, one bullet. */
  H.body = (impostor) => {
    g.start({ night: 2 }); DBG.setup({ id: 'none', t: 0 }); g.schedule = [];
    const def = DBG.HUMANS[0]; g.spawnVisitor(def, 5, impostor); const v = g.visitor; v.z = -1; v.inst.object.position.set(0, 0, -1);
    g.boardPassenger(v); g.autoCloseAt = null; H.run(3);
    const p = g.passengers[0]; const b = g.shotPassenger(p, new T.Vector3(p.x, 1.2, p.z), new T.Vector3(0, 0, -1)); H.run(2.5); H.take(); return b;
  };
  return H;
})(); 1'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 800, 'height': 600})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        ev = pg.evaluate
        async def load():
            await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
            await pg.wait_for_timeout(1500)  # warm-up done
        await load(); await ev('localStorage.clear()'); await load(); await ev(SETUP)
        ok = True
        def check(name, cond, info=''):
            nonlocal ok
            ok = ok and bool(cond)
            print(('PASS ' if cond else 'FAIL ') + name, info)
        hs = lambda l: sorted({e['hand'] for e in l})
        mx = lambda l: max([e['v'] for e in l], default=0)

        # ---- 1. no leak: every visitor, doors open -> walks up -> waits -> steps in ----
        r = await ev(r'''(() => { const g = DBG.game, out = {};
          for (const d of [...DBG.MONSTERS, ...DBG.HUMANS, { ...DBG.HUMANS[0], id: DBG.HUMANS[0].id, imp: true }]) {
            H.visitor(d.id); if (d.imp) g.visitor.impostor = true;
            const seen = {};
            H.run(60, () => { const v = g.visitor; if (v) seen[v.phase] = 1; return !!v && !v.entered && g.state !== 'jumpscare' && !(v.phase === 'enter' && v.z > -1.2); });
            out[(d.imp ? 'IMPOSTOR ' : '') + d.id] = { kind: d.kind, log: H.take(), seen: Object.keys(seen).join() };
          } return out; })()''')
        # the only thing felt is the lift stopping: same pulses, same instants, for everybody
        sigs = {}
        for k, v in r.items(): sigs.setdefault(str([(e['hand'], e['v'], e['ms'], e['t']) for e in v['log']]), []).append(k)
        check(f'approach/wait/enter: {len(r)} visitors feel identical', len(sigs) == 1, [v for v in sigs.values()][1:])
        check('...and only the lift stop, over in 0.5 s', all(e['t'] < 0.5 for v in r.values() for e in v['log']) and all(v['log'] for v in r.values()))
        check('...all of them walked up, waited and stepped in', all(v['seen'] == 'approach,wait,enter' for v in r.values()), [k for k, v in r.items() if v['seen'] != 'approach,wait,enter'])

        # ---- 2. CLOSE, then the hits on the door ----
        r = await ev(r'''(() => { const g = DBG.game, out = {}; const imp0 = g.doorImpact, A = Object.getPrototypeOf(DBG.game);
          for (const d of [...DBG.MONSTERS, ...DBG.HUMANS]) {
            const hits = []; g.doorImpact = function (v, k, s = 1) { hits.push({ kind: k, k: s, t: +H.t.toFixed(4) }); return imp0.call(this, v, k, s); };
            H.visitor(d.id); H.run(60, () => !(g.visitor.phase === 'wait' && g.state === 'open')); H.run(0.5); H.take();
            const tc = +H.t.toFixed(4); g.pressClose('left'); H.run(6.5, () => g.state === 'closing'); // until the lift moves off
            out[d.id] = { kind: d.kind, tc, hits, log: H.take() };
          } g.doorImpact = imp0; return out; })()''')
        first = [[e for e in v['log'] if e['t'] <= v['tc'] + 0.001] for v in r.values()]
        check('CLOSE clicks the pressing hand only, the same for all', all([(e['hand'], e['v']) for e in f] == [('left', 0.5)] for f in first))
        peaks, beats, miss = {}, 0, []
        for k, v in r.items():
            for h in v['hits']:
                w = [e for e in v['log'] if h['t'] - 0.001 <= e['t'] <= h['t'] + 0.05]
                if h['kind'] == 'breathe': continue
                if hs(w) != ['left', 'right']: miss.append((k, h))
                peaks.setdefault(h['kind'], []).append((round(h['k'], 2), mx(w)))
        for kind in peaks: print('   ', kind, 'n=%d' % len(peaks[kind]), 'strength', min(q[1] for q in peaks[kind]), '..', max(q[1] for q in peaks[kind]))
        check('every hit is felt in both hands', not miss, miss[:3])
        check('humans at the door: light knocks only', all(mx([e for e in v['log'] if e['t'] > v['tc'] + 0.1]) <= 0.25 for v in r.values() if v['kind'] == 'human'))
        # isolated: strength order + breathe is silent
        iso = await ev(r'''(() => { const g = DBG.game, o = {}; H.visitor('none'); H.run(2); H.take();
          for (const [n, k, s] of [['slam1','slam',1],['slam.4','slam',0.4],['thump','thump',1],['scratch','scratch',1],['tap','tap',1],['knock','knock',1],['breathe','breathe',1]]) { DBG.haptics.impact(k, s); H.run(1); o[n] = H.take().filter(e => e.hand === 'left'); } return o; })()''')
        m = {k: mx(v) for k, v in iso.items()}
        check('slam > weak slam > thump > scratch > knock/tap > breathe 0', m['slam1'] > m['slam.4'] > m['thump'] > m['scratch'] > max(m['tap'], m['knock']) > 0 == m['breathe'], m)
        check('scratch is a rough buzz, knock is three raps', len(iso['scratch']) >= 12 and len(iso['knock']) == 3, [len(iso['scratch']), [e['t'] for e in iso['knock']]])

        # ---- 3. heartbeat: same frame as the sound ----
        r = await ev(r'''(async () => { const { audio } = await import('./src/audio.js'); const g = DBG.game, beats = [], hb = audio.heartbeat;
          audio.heartbeat = (v) => beats.push(+H.t.toFixed(4)); const imp0 = g.doorImpact; g.doorImpact = () => {}; // hits off: only the heart
          H.visitor('smiler'); H.run(60, () => !(g.visitor.phase === 'wait' && g.state === 'open')); g.pressClose('left'); H.run(0.6); H.take(); beats.length = 0;
          H.run(4, () => g.state === 'closing'); audio.heartbeat = hb; g.doorImpact = imp0; return { beats, log: H.take() }; })()''')
        t = [e['t'] for e in r['log'] if e['hand'] == 'left']
        check('heartbeat: both thuds with every beat, both hands', len(r['beats']) >= 1 and all(any(abs(x - q) < 0.002 for x in t) and (any(abs(x - q - 0.24) < 0.03 for x in t) or q == r['beats'][-1]) for q in r['beats']) and hs(r['log']) == ['left', 'right'], f"{len(r['beats'])} beats, {len(t)} pulses")

        # ---- 4. real input path: trigger on CLOSE, fingertip on CLOSE, pistol; both controller orders ----
        for order in ['H.R, H.L', 'H.L, H.R']:
            r = await ev(r'''(() => { const g = DBG.game, T = DBG.THREE, o = {}; H.connect(%s);
              DBG.renderer.xr.isPresenting = true;
              H.visitorX = () => { DBG.renderer.xr.isPresenting = false; H.visitor('none'); H.run(2); H.take(); DBG.renderer.xr.isPresenting = true; };
              const btn = () => DBG.elev.closeHit.getWorldPosition(new T.Vector3());
              const aim = (c, from, at) => { c.position.copy(c.parent.worldToLocal(from.clone())); c.up.set(0, 1, 0); c.updateMatrixWorld(true);
                const m = new T.Matrix4().lookAt(from, at, c.up); c.quaternion.setFromRotationMatrix(m); c.matrixAutoUpdate = true; c.updateMatrix(); c.updateMatrixWorld(true); c.visible = true; };
              for (const hand of ['left', 'right']) {
                H.visitorX(); const b = btn(), c = H.ctrl(hand), other = H.ctrl(hand === 'left' ? 'right' : 'left');
                aim(other, new T.Vector3(0, 1, 0.9), new T.Vector3(0, 1, 5));
                aim(c, b.clone().add(new T.Vector3(0, 0, 0.6)), b); c.dispatchEvent({ type: 'selectstart' }); H.run(0.3); o['point ' + hand] = H.take();
                // fingertip: move the hand so its tip lands on the button
                H.visitorX(); aim(c, b.clone().add(new T.Vector3(0, 0, 0.3)), b); DBG.updateInput(H.dt); DBG.hands.update(); H.take();
                const tip = DBG.hands.tips[DBG.controllers.indexOf(c)].clone(); c.position.add(btn().sub(tip)); c.updateMatrix(); c.updateMatrixWorld(true);
                for (let i = 0; i < 80; i++) DBG.updateInput(H.dt); H.take(); H.run(1.2); c.position.z += 0.3; c.updateMatrix(); c.updateMatrixWorld(true); for (let i = 0; i < 4; i++) DBG.updateInput(H.dt); H.take(); c.position.z -= 0.3; c.updateMatrix(); c.updateMatrixWorld(true); // (cooldown from the first touch; the finger has to come off the button)
                for (let i = 0; i < 80; i++) { DBG.updateInput(H.dt); } H.run(0.2); o['poke ' + hand] = H.take();
              }
              // pistol: right trigger fires, left trigger doesn't
              DBG.renderer.xr.isPresenting = false; g.start({ night: 2 }); DBG.setup({ id: 'none', t: 0 }); H.run(2); DBG.gear.reset(g.features, 1); DBG.gear.ready(); DBG.renderer.xr.isPresenting = true; H.take();
              const r = H.ctrl('right'), l = H.ctrl('left'); for (const c of [r, l]) aim(c, new T.Vector3(0.1, 1.3, 0.3), new T.Vector3(0.1, 1.3, 5));
              r.userData.squeeze = true; { const G = r.userData.input.gamepad; G.buttons = G.buttons || []; G.buttons[1] = { value: 1, pressed: true, touched: true }; } // the gun is in the fist
              DBG.updateInput(H.dt); DBG.updateInput(H.dt);
              l.dispatchEvent({ type: 'selectstart' }); H.run(0.3); o.leftTrigger = H.take();
              r.dispatchEvent({ type: 'selectstart' }); H.run(0.5); o.shot = H.take();
              r.dispatchEvent({ type: 'selectstart' }); H.run(0.5); o.dry = H.take(); r.userData.input.gamepad.buttons[1] = { value: 0, pressed: false, touched: false }; r.userData.squeeze = false;
              DBG.renderer.xr.isPresenting = false; return o; })()''' % order)
            tag = f'[controller 0 = {order[2]}]'
            for h in ['left', 'right']:
                check(f'{tag} CLOSE by pointer / fingertip, {h}', all(hs(r[f'{w} {h}']) == [h] for w in ['point', 'poke']), [hs(r[f'{w} {h}']) for w in ['point', 'poke']])
            check(f'{tag} shot: strong, right only', hs(r['shot']) == ['right'] and mx(r['shot']) == 1 and not r['leftTrigger'], mx(r['shot']))
            check(f'{tag} dry click: tiny, right only', hs(r['dry']) == ['right'] and 0 < mx(r['dry']) <= 0.25 and len(r['dry']) == 1, mx(r['dry']))

        # ---- 4b. supply box and revolver: felt in the hand that does it, silent box otherwise ----
        r = await ev(r'''(() => { const g = DBG.game, G = DBG.gear, o = {}; DBG.renderer.xr.isPresenting = false; g.start({ night: 4 }); DBG.setup({ id: 'none', night: 4, t: 0 }); H.run(2); G.reset(g.features, 3); H.take(); DBG.renderer.xr.isPresenting = true;
          const d = (k, f) => { f(); H.run(0.5); o[k] = H.take(); };
          d('lid', () => G.setLid(true)); d('gun', () => { G.grip('right', new DBG.THREE.Vector3(0.3, 1, 0.3), true); G.take('gun'); }); d('torch', () => G.take('torch')); d('open', () => G.cylinder(true)); d('round', () => G.takeRound({ direct: false })); d('load', () => G.load()); d('shut', () => G.cylinder(false)); d('idle', () => {}); d('stow', () => G.stow('torch'));
          DBG.renderer.xr.isPresenting = false; return o; })()''')
        check('box and revolver: gun / cylinder right, torch / round left, a round going in both, nothing while idle', [hs(r[k]) for k in ['gun', 'open', 'shut', 'torch', 'round', 'stow', 'load', 'lid', 'idle']] == [['right']] * 3 + [['left']] * 3 + [['left', 'right'], [], []], {k: mx(v) for k, v in r.items()})

        # ---- 5. bodies: squeeze, still, slow, fast; impostor body feels the same; tug-of-war ----
        r = await ev(r'''(() => { const g = DBG.game, T = DBG.THREE, o = {};
          for (const imp of [false, true]) for (const id of ['c0', 'c1']) {
            const b = H.body(imp), i = b.rd.idx.chest, p = b.rd.particles[i].p.clone(), k = (imp ? 'imp ' : '') + id;
            const hand = DBG.controllers[+id[1]].userData.input.handedness;
            g.grabStart(id, p); H.run(0.2); const grab = H.take(); H.run(1); H.take(); H.run(1); const still = H.take();
            const move = (sp, sec) => { const q = g.grabs.get(id).b.rd.target.clone(); let s = 0; H.run(sec, () => { s += H.dt; g.grabMove(id, q.clone().add(new T.Vector3(0, (1 - Math.cos(s * sp / 0.2)) * 0.2, 0))); }); return H.take(); };
            const slow = move(0.3, 1.2); H.run(0.5); H.take(); const fast = move(1.6, 1.2); g.grabEnd(id); H.run(0.15); H.take(); H.run(0.5); const after = H.take();
            o[k] = { hand, grab, still, slow, fast, after };
          }
          H.body(false); const b = g.bodies[0], p = b.rd.particles[b.rd.idx.chest].p.clone(); H.take();
          H.run(1, () => { g.grabStart('c0', p); g.grabStart('c1', p); }); o.war = H.take();
          H.body(false); const b2 = g.bodies[0]; H.take(); g.grabRay('pc', new T.Ray(new T.Vector3(0, 1.6, 0.3), b2.rd.center().clone().sub(new T.Vector3(0, 1.6, 0.3)).normalize())); H.run(0.5); o.pc = { held: g.grabs.has('pc'), log: H.take() };
          return o; })()''')
        for k in ['c0', 'c1', 'imp c0', 'imp c1']:
            q = r[k]
            check(f'body {k} ({q["hand"]}): grab, drag by speed, that hand only', all(hs(q[w]) == [q['hand']] for w in ['grab', 'slow', 'fast']) and mx(q['fast']) > mx(q['slow']) > 0 and mx(q['fast']) <= 0.31 and not q['after'],
                  dict(grab=mx(q['grab']), still=mx(q['still']), slow=mx(q['slow']), fast=mx(q['fast']), after=mx(q['after']), pulses_per_s=round(len(q['fast']) / 1.2)))
        check('holding still is (nearly) silent', all(len(r[k]['still']) <= 3 for k in ['c0', 'c1', 'imp c0', 'imp c1']), [len(r[k]['still']) for k in ['c0', 'c1', 'imp c0', 'imp c1']])
        check('two hands on one body: no buzzing', len([e for e in r['war'] if e['v'] >= 0.39]) <= 2, len(r['war']))
        check('PC grab: no vibration', r['pc']['held'] and not r['pc']['log'])

        # ---- 6. lift, impostor rising, jumpscare ----
        r = await ev(r'''(() => { const g = DBG.game, o = {};
          g.start({ night: 1 }); H.log.length = 0; let t0 = null, t1 = null, x0 = null; H.t = 0;
          H.run(20, () => { if (t0 === null && g.travel > 0) t0 = H.t; if (g.state === 'opening') { t1 = H.t; return false; } }); const vis = g.visitor; H.run(0.6); o.lift = { t0, t1, log: H.take() };
          const b = H.body(true); b.floors = 2; g.riseBody(b, 3.6); H.t = 0; let js = null; H.run(6, () => { if (g.state === 'jumpscare') { js = H.t; return false; } }); o.rise = { js, log: H.take() };
          const st = []; H.t = 0; const upd = g.updateJumpscare; g.updateJumpscare = function (d) { upd.call(this, d); if (this.scare && (!st.length || st[st.length - 1].s !== this.scare.stage)) st.push({ s: this.scare.stage, t: H.t }); };
          H.run(4, () => g.state !== 'gameover'); g.updateJumpscare = upd; const tEnd = H.t; H.run(1); o.scare = { st, tEnd, log: H.take(), state: g.state };
          return o; })()''')
        L = r['lift']; t = [e['t'] for e in L['log'] if e['hand'] == 'left']
        check('lift: rumbles when it moves off and when it stops, still in between', hs(L['log']) == ['left', 'right'] and abs(min(t) - L['t0']) < 0.03 and any(abs(x - L['t1']) < 0.03 for x in t) and not [x for x in t if L['t0'] + 1 < x < L['t1'] - 0.03], (round(L['t0'], 2), round(L['t1'], 2), t))
        R = r['rise']; a = mx([e for e in R['log'] if 0.4 < e['t'] < 1.2 and e['v'] != 0.7]); z = mx([e for e in R['log'] if e['t'] > 2.8 and e['v'] != 0.7])
        check('impostor rising: both hands, building up', R['js'] and hs(R['log']) == ['left', 'right'] and z > a > 0, (a, z, R['js']))
        S = r['scare']; st = {q['s']: q['t'] for q in S['st']}; at = lambda x, y: [e for e in S['log'] if st[x] - 0.02 <= e['t'] < y - 0.02]
        check('jumpscare: dead cut, lunge + freeze at full, shake rough and fading, one pop in the black', S['state'] == 'gameover' and not at('cut', st['lunge']) and mx(at('lunge', st['freeze'])) == 1 and mx(at('freeze', st['shake'])) == 1
              and len(at('shake', st['black'])) > 20 and len(at('black', 99)) == 2 and not [e for e in S['log'] if e['t'] > S['tEnd']], {k: (round(v, 2)) for k, v in st.items()})

        # ---- touching / hitting people: by speed only (tools/touch.py checks that it is the same for people and impostors)
        r = await ev(r'''(() => { const o = {}; H.visitor('none'); H.run(2); H.take(); for (const [n, e, k] of [['touch', 'touch'], ['light', 'hit', 0], ['hard', 'hit', 1]]) { DBG.haptics.play(e, 'left', k); H.run(0.4); o[n] = H.take(); } return o; })()''')
        check('hands on people: a tap < a light hit < a hard hit, that hand only', all(hs(q) == ['left'] for q in r.values()) and 0 < mx(r['touch']) < mx(r['light']) < mx(r['hard']) == 1, {k: mx(q) for k, q in r.items()})

        # ---- 7. silence: pause, off, low, session over / blurred, new run ----
        r = await ev(r'''(() => { const g = DBG.game, o = {}, hp = DBG.haptics; const ready = () => { H.visitor('none'); H.run(2); H.log.length = 0; };
          const all = () => { g.pressClose('left'); for (const n of ['pick', 'latch', 'load', 'cylOpen', 'cylShut']) hp.play(n, 'right'); hp.play('shot', 'right'); hp.play('dry', 'right'); hp.impact('slam', 1); hp.play('heartbeat'); hp.play('liftStart'); hp.scare('lunge'); hp.play('rise', 'both', 3); hp.grab('left'); };
          ready(); hp.play('rise', 'both', 3); H.run(0.1); H.log.length = 0; g.pause(); o.pauseStops = H.log.map(e => [e.hand, e.v]); H.log.length = 0;
          all(); for (let i = 0; i < 100; i++) hp.update(H.dt); o.paused = H.log.length;
          DBG.menu.onAction('resume'); H.run(1); o.resumed = H.log.length;
          const S = DBG.menu.settings;
          S.vibration = 'off'; ready(); all(); H.run(3); o.off = H.log.length;
          S.vibration = 'full'; ready(); hp.impact('slam', 1); H.run(0.5); o.full = Math.max(...H.take().map(e => e.v));
          S.vibration = 'low'; ready(); hp.impact('slam', 1); H.run(0.5); o.low = Math.max(...H.take().map(e => e.v));
          S.vibration = 'full'; ready(); hp.play('rise', 'both', 3); H.run(0.1); S.vibration = 'off'; H.log.length = 0; H.run(1); o.offMid = H.take().length; S.vibration = 'full';
          ready(); hp.play('rise', 'both', 3); H.run(0.1); H.log.length = 0; g.resetRun(); H.run(0.5); o.reset = H.take().length;
          ready(); H.session.visibilityState = 'visible-blurred'; all(); H.run(1); o.blurred = H.log.length; H.session.visibilityState = 'visible';
          ready(); const s = H.session; hp.play('rise', 'both', 3); H.run(0.1); H.log.length = 0; H.session = null; DBG.renderer.xr.dispatchEvent({ type: 'sessionend' }); H.run(1); o.ended = H.take().length; H.session = s;
          return o; })()''')
        print('   ', r)
        check('pause cuts the motors at once', sorted(r['pauseStops']) == [['left', 0], ['right', 0]])
        check('nothing while paused, nothing left over on resume', r['paused'] == 0 and r['resumed'] == 0)
        check('OFF: nothing at all, also when switched mid-pattern', r['off'] == 0 and r['offMid'] == 0)
        check('LOW is half of FULL', r['full'] == 1 and r['low'] == 0.5)
        check('new run / headset menu / session end: silent', r['reset'] == 0 and r['blurred'] == 0 and r['ended'] == 0)

        # ---- 8. odd hardware ----
        r = await ev(r'''(async () => { const o = {}; for (const k of ['vibration', 'reject', 'throw', 'none', 'empty', 'tracking']) { H.kind = k; H.visitor('none'); H.run(2); H.log.length = 0; DBG.haptics.impact('slam', 1); DBG.game.pressClose('right'); H.run(1); o[k] = H.take().length; }
          H.kind = 'haptic'; await new Promise(r => setTimeout(r, 200)); return o; })()''')
        check('vibrationActuator fallback works; rejected / throwing motors are survived', r['vibration'] > 0 and r['reject'] > 0 and r['throw'] > 0, r)
        check('no motors / hand tracking: no-op', r['none'] == r['empty'] == r['tracking'] == 0)

        # ---- 9. the setting: click through, saved, read back after a reload ----
        await load()
        CLICK = r'''((name) => { const T = DBG.THREE, c = DBG.camera, m = DBG.menu; c.updateMatrixWorld(); m.group.updateMatrixWorld(true);
          let f = null; m.group.traverse(n => { if (n.userData.btn && n.userData.btn.label === name) f = n; }); if (!f) return 'no button';
          const cp = c.getWorldPosition(new T.Vector3()), r = new T.Raycaster(cp, f.getWorldPosition(new T.Vector3()).sub(cp).normalize()); m.select(r); return m.settings.vibration; })'''
        await ev("document.getElementById('menu').style.display='none'; DBG.game.toTitle(); DBG.look(0,0)")
        await ev(CLICK + "('SETTINGS')")
        seq = [await ev('DBG.menu.settings.vibration')]
        await ev('DBG.menu.update(0); DBG.look(0,0)'); await pg.screenshot(path=os.path.join(OUT, 'haptics_settings_full.png'))
        for i in range(3):
            seq.append(await ev(CLICK + "('VIBRATION')"))
            if i == 0: await ev('DBG.menu.hover(new DBG.THREE.Raycaster()); DBG.look(0,0)'); await pg.screenshot(path=os.path.join(OUT, 'haptics_settings_off.png'))
        check('setting cycles full > off > low > full', seq == ['full', 'off', 'low', 'full'], seq)
        await ev(CLICK + "('VIBRATION')"); saved = await ev("localStorage.getItem('dlii-settings')")
        await load(); back = await ev('DBG.menu.settings.vibration')
        check('saved with the other settings and read back', '"vibration":"off"' in saved and '"floors"' in saved and back == 'off', saved)
        await ev('localStorage.clear()')

        print('errors:', errs[:10])
        check('no errors', errs == [])
        print('ALL PASS' if ok else 'SOME FAILED')
        await b.close()
asyncio.run(main())
