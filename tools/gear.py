"""Supply box and revolver: what each night puts in the box, PC clicks, VR hands (fake controllers), loading, fire order,
stowing, restart, nothing lost, nothing leaked, and how long a player has once an impostor gives itself away.

  PORT=8162 python3 gear.py          # checks (ALL PASS)
  PORT=8162 python3 gear.py shots    # only the picture: out/gear_sheet.png (needs PIL)
"""
import os, sys, asyncio
from playwright.async_api import async_playwright
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')

HELP = r'''
window.GT = (() => { const T = DBG.THREE, g = DBG.game, G = DBG.gear, R = DBG.renderer; document.getElementById('menu').style.display = 'none';
  const L = { T, g, G,
    step(n = 1) { for (let i = 0; i < n; i++) { DBG.camera.updateMatrixWorld(); DBG.updateInput(1 / 60); g.update(1 / 60); } },
    /** Ray from the eye (or `from`) to a point of the box (box-local). */
    ray(p, from) { DBG.scene.updateMatrixWorld(true); const w = G.root.localToWorld(new T.Vector3(...p)), o = from || DBG.camera.getWorldPosition(new T.Vector3()); return new T.Raycaster(o.clone(), w.sub(o).normalize()); },
    /** The same as clicking there on the flat screen: through the real mouse handler. */
    click(p) { DBG.camera.lookAt(G.root.localToWorld(new T.Vector3(...p))); DBG.camera.updateMatrixWorld(); const ev = (t, o) => new PointerEvent(t, { clientX: innerWidth / 2, clientY: innerHeight / 2, button: 0, bubbles: true, ...o }); DBG.renderer.domElement.dispatchEvent(ev('pointerdown')); window.dispatchEvent(ev('pointerup')); L.step(2); },
    state() { return { gun: G.has('gun'), torch: G.has('torch'), note: G.has('note'), rounds: G.rounds, live: DBG.gun.live, open: DBG.gun.open, lid: G.lidOpen, held: G.holdingRound, total: G.total }; },
    P: { lid: [0.13, 0.2, 0], gun: [0.05, 0.27, 0.03], rounds: [0.06, 0.05, -0.1], torch: [0.06, 0.06, 0.08], note: [0.06, 0.23, 0], openLid: [0.16, 0.55, 0] },
    /** Fake Quest controllers. */
    vr() { const mk = (h) => ({ handedness: h, gamepad: { buttons: Array.from({ length: 7 }, () => ({ value: 0, pressed: false, touched: false })), axes: [0, 0, 0, 0] } });
      Object.defineProperty(R.xr, 'isPresenting', { value: true, configurable: true, writable: true });
      L.src = { left: mk('left'), right: mk('right') }; L.c = { left: R.xr.getController(0), right: R.xr.getController(1) };
      for (const s of ['left', 'right']) { const c = L.c[s]; c.dispatchEvent({ type: 'connected', data: L.src[s] }); c.matrixAutoUpdate = true; c.visible = true; c.position.set(s === 'left' ? -0.2 : 0.2, 1.2, 0); c.rotation.set(0, 0, 0); } G.toVR(); L.step(2); },
    flat() { for (const s of ['left', 'right']) L.c[s].dispatchEvent({ type: 'disconnected' }); R.xr.isPresenting = false; },
    press(s, i, on) { L.src[s].gamepad.buttons[i] = { value: on ? 1 : 0, pressed: on, touched: on }; },
    tap(s, i) { L.press(s, i, true); L.step(3); L.press(s, i, false); L.step(3); },
    palm(s) { return (DBG.hands.palm && DBG.hands.palm(s)) || L.c[s].localToWorld(new T.Vector3(0, -0.04, 0.05)); },
    /** Move a controller so that its palm is at a world point. */
    reach(s, w) { const c = L.c[s]; for (let k = 0; k < 3; k++) { c.updateWorldMatrix(true, true); c.position.add(w.clone().sub(L.palm(s))); L.step(1); } },
    to(s, p) { L.reach(s, G.root.localToWorld(new T.Vector3(...p))); },
    aim(s, p) { const c = L.c[s], w = G.root.localToWorld(new T.Vector3(...p)); c.up.set(0, 1, 0); c.updateWorldMatrix(true, false); const m = new T.Matrix4().lookAt(c.getWorldPosition(new T.Vector3()), w, c.up); c.quaternion.setFromRotationMatrix(m); c.updateWorldMatrix(false, true); c.dispatchEvent({ type: 'selectstart' }); L.step(2); },
  };
  return L; })(); 1'''

async def checks(pg, errs):
    ok = True
    def check(name, cond, info=''):
        nonlocal ok; ok = ok and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)
    ev = pg.evaluate
    # ---- what is in it ----
    r = await ev('''(() => { const o = {}; for (const n of [1, 2, 3, 4, 7]) { GT.g.start({ night: n }); GT.step(5); o[n] = { items: ['note', 'gun', 'torch'].filter(k => GT.G.available(k)), rounds: GT.G.rounds, imps: GT.g.schedule.filter(e => e.impostor).length, s: GT.state(), inBox: DBG.gun.root.parent === GT.G.places.gun, torchIn: DBG.flash.root.parent === GT.G.places.torch, vis: [DBG.gun.root.visible, DBG.flash.root.visible] }; } return o; })()''')
    want = {'1': ['note'], '2': ['gun'], '3': ['gun', 'torch'], '4': ['gun', 'torch'], '7': ['gun', 'torch']}
    check('contents per night', {k: v['items'] for k, v in r.items()} == want, {k: (v['items'], v['rounds']) for k, v in r.items()})
    check('rounds = impostors + 2 or 3, all in the box, gun empty, hands empty, lid shut', all(v['rounds'] == (0 if k == '1' else v['imps'] + (2 if k == '2' else 3)) and v['s']['live'] == 0 and not v['s']['gun'] and not v['s']['torch'] and not v['s']['lid'] for k, v in r.items()))
    await ev('GT.g.spare = 1')  # (the rest counts from three rounds)
    check('the revolver and the torch lie in their places', all(r[k]['inBox'] for k in '2347') and not r['1']['inBox'] and r['3']['torchIn'] and not r['2']['torchIn'])
    # ---- hint, and time to do it ----
    r = await ev('''(() => { const g = GT.g, o = {}; for (const n of [2, 4]) { g.start({ night: n }); let t = 0; while (g.travel === 0 && t < 40) { GT.step(); t += 1/60; } const moves = t; while (g.state !== 'open') { GT.step(); t += 1/60; } o[n] = { moves: +moves.toFixed(1), doors: +t.toFixed(1), waiting: GT.G.waiting() };
        g.start({ night: n }); GT.step(60 * 5); GT.G.ready(); t = 0; while (g.travel === 0) { GT.step(); t += 1/60; } o[n].after = +t.toFixed(1); } return o; })()''')
    check('first ride: 14 s in hand before the cabin moves, and it leaves soon after you are ready', all(v['moves'] > 13 and v['doors'] > 18 and v['waiting'] and v['after'] < 2 for v in r.values()), r)
    # ---- PC: clicks ----
    r = await ev('''(() => { const { g, G, P } = GT, o = {}; g.start({ night: 4 }); GT.step(30); const s = () => GT.state(); o.start = s(); g.shoot(GT.ray(P.gun)); o.noGun = s();
      GT.click(P.lid); GT.step(60); o.lid = s(); GT.click(P.gun); o.gun = s(); GT.click(P.rounds); GT.step(15); o.one = s(); GT.click(P.rounds); GT.click(P.rounds); GT.step(15); o.three = s(); GT.click(P.rounds); o.none = s();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); GT.step(20); o.shut = s(); GT.click(P.torch); o.torch = s(); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); o.on = DBG.flash.on;
      GT.click(P.torch); o.torchBack = s(); o.off = DBG.flash.on; GT.click(P.gun); o.gunBack = s(); GT.click(P.gun); GT.click(P.openLid); GT.step(60); o.lidShut = s();
      g.start({ night: 1 }); GT.step(30); GT.click(P.lid); GT.step(60); GT.click(P.note); o.note = s(); GT.click(P.lid); o.noteBack = s(); g.start({ night: 2 }); return o; })()''')
    check('PC: click opens the box, takes the gun, loads round by round, R shuts it', r['noGun'] == r['start'] and r['lid']['lid'] and r['gun']['gun'] and r['one']['live'] == 1 and r['one']['open'] and r['three']['live'] == 3 and r['three']['rounds'] == 0 and r['none']['live'] == 3 and not r['shut']['open'], r['three'])
    check('PC: torch by click, F works, click its place puts it back (and out)', r['torch']['torch'] and r['on'] and not r['torchBack']['torch'] and not r['off'])
    check('PC: gun goes back loaded and comes out loaded; the lid shuts', not r['gunBack']['gun'] and r['gunBack']['live'] == 3 and r['lidShut']['gun'] and r['lidShut']['live'] == 3 and not r['lidShut']['lid'])
    check('PC: the note is read and put back', r['note']['note'] and not r['noteBack']['note'])
    # ---- firing order, dry fire, spent cases ----
    r = await ev('''(() => { const { g, G, T } = GT, o = { seq: [] }; const up = new T.Raycaster(new T.Vector3(0, 1.6, 0), new T.Vector3(0, 0, 1)); const S = () => { const q = g.shoot(up); GT.step(20); return q; };
      g.start({ night: 3 }); GT.step(10); G.setLid(true); G.take('gun'); G.cylinder(true); G.takeRound({ direct: true }); G.takeRound({ direct: true }); o.openPull = S(); o.shut = !DBG.gun.open; o.a = [S(), S(), S()]; o.ch = DBG.gun.chambers.slice();
      G.cylinder(true); GT.step(5); o.fell = G.ammo.spentOnFloor; o.left = DBG.gun.chambers.filter(Boolean).length; GT.step(120); G.takeRound({ direct: true }); G.cylinder(false); GT.step(20); o.b = [S(), S()]; o.total = G.total;
      // partly fired, topped up: the live ones come up first whatever chamber they are in
      let bad = 0; for (let k = 0; k < 60; k++) { G.reset({ gun: true }, 0, true); G.take('gun'); let live = 0; for (let j = 0; j < 8; j++) { G.cylinder(true); const n = Math.floor(Math.random() * 7); for (let i = 0; i < n && DBG.gun.canLoad(); i++) { G.takeRound({ direct: true }); } G.cylinder(false); DBG.gun.settle(); live = DBG.gun.live; const f = Math.floor(Math.random() * 8); for (let i = 0; i < f; i++) { const q = DBG.gun.fire(); if ((q === 'live') !== (live > 0)) bad++; live = Math.max(0, live - 1); } if (DBG.gun.live !== live) bad++; } } o.bad = bad; return o; })()''')
    check('trigger on an open cylinder shuts it, then 2 shots, then a dry click', r['openPull'] == 'closed' and r['shut'] and r['a'][:2] == ['wasted', 'wasted'] and r['a'][2] == 'empty', r['a'])
    check('spent cases stay in until it is opened, then drop out', r['ch'].count('spent') == 2 and r['fell'] == 2 and r['left'] == 0)
    check('reloaded: one shot, then dry; nothing left', r['b'] == ['wasted', 'empty'] and r['total'] == 0, r['b'])
    check('480 random part-loads: never a click while a live round is in it, never one lost', r['bad'] == 0, r['bad'])
    # ---- VR ----
    r = await ev(r'''(() => { const { g, G, P, T } = GT, o = {}, s = () => GT.state(); g.start({ night: 4 }); GT.vr(); GT.step(5); const W = (p) => G.root.localToWorld(new T.Vector3(...p));
      // lift the lid with the grip
      const edge = [0.14, 0.06, 0]; GT.to('left', edge); GT.press('left', 1, true); GT.step(3); for (let i = 1; i <= 20; i++) { const a = i / 20 * 2.4; GT.to('left', [0.125 + Math.sin(a) * 0.3, 0.36 - Math.cos(a) * 0.3, 0]); } o.follows = +G.lidAngle.toFixed(2); GT.press('left', 1, false); GT.step(60); o.lid = s();
      GT.c.right.position.set(0, 1.2, 0.5); GT.aim('right', P.gun); o.far0 = G.has('gun'); GT.c.right.rotation.set(0, 0, 0); GT.to('right', P.gun); GT.press('right', 1, true); GT.step(20); o.gun = s(); o.inHand = DBG.gun.root.parent === GT.c.right; o.stays = DBG.hands.holding('right');
      GT.to('left', P.torch); GT.tap('left', 1); o.torch = s(); o.torchHand = DBG.flash.root.parent === GT.c.left; GT.tap('left', 4); o.lit = DBG.flash.on;
      GT.tap('right', 4); GT.step(20); o.open = s(); o.aOnlyGun = DBG.flash.on;
      GT.to('left', P.rounds); GT.tap('left', 1); o.round = s(); o.chest = DBG.flash.root.parent === G.chest && DBG.flash.on && G.ammo.inHand.parent === GT.c.left;
      const lp = new T.Vector3(), bring = (d) => { DBG.gun.loadPoint(lp); const q = G.ammo.inHand.getWorldPosition(new T.Vector3()); GT.c.left.position.add(lp.clone().add(new T.Vector3(-d, 0, 0)).sub(q)); GT.step(2); };
      GT.c.right.position.set(0.15, 1.2, 0); GT.step(1); bring(0.25); o.far = s(); bring(0.07); o.in1 = s(); o.back = DBG.flash.root.parent === GT.c.left;
      // changed my mind: a second squeeze anywhere puts the round back
      GT.to('left', P.rounds); GT.tap('left', 1); GT.reach('left', new T.Vector3(-0.2, 1.1, 0.3)); GT.tap('left', 1); o.dropped = s();
      // by pointing from across the cabin
      GT.c.left.position.set(-0.1, 1.2, 0.5); GT.aim('left', P.rounds); o.pointed = s(); bring(0.05); o.in2 = s();
      // flick
      for (let i = 0; i < 40; i++) GT.step(); for (let i = 0; i < 8; i++) { GT.c.right.rotation.z += 0.22; GT.step(); } o.flick = s(); GT.c.right.rotation.z = 0; GT.step(30);
      // a round brought to a shut gun opens it; the trigger shuts it, the next pull fires
      GT.c.left.position.set(-0.1, 1.2, 0.5); GT.aim('left', P.rounds); bring(0.3); GT.step(5); bring(0.06); GT.step(40); o.auto = s(); GT.c.left.position.set(-0.5, 1, 0.6); GT.step(20);
      GT.c.right.dispatchEvent({ type: 'selectstart' }); GT.step(20); o.trigShut = s(); GT.c.right.dispatchEvent({ type: 'selectstart' }); GT.step(20); o.fired = s();
      // the gun in the hand: right grip at the box near other things does nothing, at its place puts it back
      GT.to('right', P.torch); o.busy = s(); GT.to('right', P.gun); GT.press('right', 1, false); GT.step(3); o.stowed = s(); o.boxed = DBG.gun.root.parent === G.places.gun; GT.press('right', 1, true); GT.step(3); o.again = s(); GT.press('right', 1, false); GT.step(3);
      GT.to('left', P.torch); GT.tap('left', 1); o.torchBack = s();
      return o; })()''')
    a = r
    check('VR: the lid follows the hand and stays up', 2.0 < a['follows'] < 2.7 and a['lid']['lid'], a['follows'])
    check('VR: the gun is picked up by hand only (not by pointing) and stays while the grip is squeezed', not a['far0'] and a['gun']['gun'] and a['inHand'] and a['stays'])
    check('VR: grip takes the torch, X lights it, A opens the cylinder (and leaves the light alone)', a['torch']['torch'] and a['torchHand'] and a['lit'] and a['open']['open'] and a['aOnlyGun'])
    check('VR: a round in the left hand, the lit torch hangs on the chest meanwhile and comes back', a['round']['held'] and a['round']['rounds'] == 2 and a['chest'] and a['back'])
    check('VR: goes in when near, not from 25 cm', a['far']['held'] and a['far']['live'] == 0 and a['in1']['live'] == 1 and not a['in1']['held'])
    check('VR: letting go of a round puts it back', a['dropped']['rounds'] == 2 and not a['dropped']['held'])
    check('VR: point + trigger takes a round from across the cabin', a['pointed']['held'] and a['in2']['live'] == 2)
    check('VR: a flick shuts it', not a['flick']['open'] and a['flick']['live'] == 2)
    check('VR: a round brought to the shut gun opens it and goes in; the trigger shuts it, then fires', a['auto']['live'] == 3 and a['auto']['open'] and not a['trigShut']['open'] and a['trigShut']['live'] == 3 and a['fired']['live'] == 2)
    check('VR: gun and torch go back to their places', a['busy']['gun'] and not a['stowed']['gun'] and a['boxed'] and a['stowed']['live'] == 2 and a['again']['gun'] and not a['torchBack']['torch'])
    check('no round is ever lost on the way', all(a[k]['total'] == 3 for k in ['lid', 'gun', 'open', 'round', 'far', 'in1', 'dropped', 'pointed', 'in2', 'flick', 'auto', 'trigShut']) and a['stowed']['total'] == 2)
    r = await ev(r'''(() => { const { g, G, P, T } = GT, o = {}; GT.flat(); DBG.setup({ id: 'nurse', kind: 'human', night: 4, torch: true, t: 0.05 }); GT.vr(); GT.step(5); const v = g.visitor; g.visitor = null;
      g.passengers.push({ inst: v.inst, spot: 0, t: 0, x: -0.3, z: 0, state: 'standing', wp: 0, impostor: false, floors: 0, react: v.react }); DBG.scene.attach(v.inst.object); v.inst.object.position.set(-0.3, 0, 0); g.autoCloseAt = null;
      const b = g.shotPassenger(g.passengers[0], new T.Vector3(-0.3, 1.2, 0), new T.Vector3(0, 0, -1)); GT.step(150); const body = () => b.rd.particles[b.rd.idx.chest].p.clone();
      for (const s of ['left', 'right']) { GT.reach(s, body()); GT.press(s, 1, true); GT.step(4); o[s] = g.grabs.size; o[s + 'Items'] = G.has('gun') && G.has('torch'); GT.press(s, 1, false); GT.step(3); o[s + 'Let'] = g.grabs.size; GT.c[s].position.set(0.6, 1.4, 0.6); GT.step(60); }
      // with a round between the fingers too
      GT.G.setLid(true); GT.step(60); DBG.gear.reset(g.features, 3); G.setLid(true); GT.step(60); G.take('gun'); G.take('torch'); GT.to('left', P.rounds); GT.tap('left', 1); o.held = G.holdingRound; GT.reach('left', body()); GT.press('left', 1, true); GT.step(4); o.withRound = g.grabs.size; o.stillHeld = G.holdingRound; GT.press('left', 1, false); GT.step(3);
      // hand tracking: no gun on a bare hand; one controller only
      GT.src.right.hand = {}; GT.c.right.dispatchEvent({ type: 'connected', data: GT.src.right }); G.reset(g.features, 3); G.setLid(true); GT.step(60); GT.c.right.position.set(0, 1.2, 0.5); GT.aim('right', P.gun); o.bare = G.has('gun'); GT.c.right.rotation.set(0, 0, 0);
      delete GT.src.right.hand; GT.c.right.dispatchEvent({ type: 'connected', data: GT.src.right }); GT.c.left.dispatchEvent({ type: 'disconnected' }); GT.step(3); GT.to('right', P.gun); GT.press('right', 1, true); GT.step(3); GT.tap('right', 4); GT.step(20); o.oneOpen = DBG.gun.open; const lp = new T.Vector3(); for (let i = 0; i < 6; i++) { const w = G.ammo.next(new T.Vector3()) && G.root.localToWorld(G.ammo.next(new T.Vector3())); if (w && w.isVector3) { DBG.gun.loadPoint(lp); GT.c.right.position.add(w.sub(lp)); } GT.step(30); } o.oneLoaded = DBG.gun.live; GT.press('right', 1, false); GT.step(3); GT.flat(); return o; })()''')
    check('dragging bodies with either hand works with the gun, the torch and a round in hand', all(r[k] == 1 for k in ['left', 'right', 'withRound']) and r['leftLet'] == r['rightLet'] == 0 and r['leftItems'] and r['rightItems'] and r['held'] and r['stillHeld'], r)
    check('bare tracked hand: the gun stays in the box; one controller can load alone', not r['bare'] and r['oneOpen'] and r['oneLoaded'] == 3)
    # ---- forgotten torch in the dark ----
    r = await ev('''(() => { const { g, G, P } = GT; const D = () => { DBG.setup({ id: 'salaryman', kind: 'human', night: 4, dark: true, t: 0.05 }); G.reset(g.features, 3); for (let i = 0; i < 60 * 40 && !g.dark(); i++) GT.step(); }; D(); const glow = G.root.children[0].material.emissive.r, asked = g.toggleFlash(); GT.step(3); const blink = G.root.children[0].material.emissive.r; const v = g.visitor; let t = 0;
      GT.step(30); GT.click(P.lid); GT.step(60); GT.click(P.torch); g.toggleFlash(); const on = DBG.flash.on; while (g.visitor === v && v.phase !== 'enter' && t < 60) { GT.step(); t += 1/60; } return { glow, asked, on, left: +t.toFixed(1) }; })()''')
    check('forgot the torch: the box glows in the dark, F asks for it, there is time to get it', r['glow'] > 0.4 and not r['asked'] and r['on'] and r['left'] > 6, r)
    # ---- worn: holster and chest clip ----
    r = await ev('''(() => { const { g, G, T } = GT, o = {}; g.start({ night: 4 }); GT.step(10); G.ready(); GT.vr(); GT.step(10); const W = (q) => q.getWorldPosition(new T.Vector3()), up = new T.Raycaster(new T.Vector3(0, 1.6, 0), new T.Vector3(0, 0, 1)); const s = () => [G.worn('gun'), G.worn('torch'), DBG.hands.holding('right'), DBG.hands.holding('left')];
      GT.reach('right', W(G.hip)); GT.press('right', 1, true); GT.step(3); GT.c.right.position.set(0.3, 1.4, -0.4); GT.step(20); o.a = s(); GT.press('right', 1, false); GT.step(3); o.mid = DBG.gun.root.position.length(); GT.step(20); o.gun = s(); o.home = DBG.gun.root.position.length(); o.gunIn = o.mid > 0.05 && o.home === 0 && DBG.gun.root.parent === G.hip; o.noShot = g.shoot(up); GT.reach('left', W(G.chest)); GT.tap('left', 1); o.both = s();
      GT.c.left.position.set(-0.5, 0.9, -0.3); GT.c.right.position.set(0.5, 0.9, -0.3); GT.step(5); g.toggleFlash(); GT.step(20); DBG.camera.rotation.set(-0.3, 0.7, 0, 'YXZ'); GT.step(60); const look = DBG.camera.getWorldDirection(new T.Vector3()); o.lit = DBG.flash.on; o.aim = +DBG.flash.dir.dot(look).toFixed(3); o.chest = +(DBG.camera.getWorldPosition(new T.Vector3()).y - DBG.flash.root.getWorldPosition(new T.Vector3()).y).toFixed(2);
      DBG.camera.rotation.set(-1.1, 0, 0, 'YXZ'); GT.step(60); const h = W(G.hip), e = DBG.camera.getWorldPosition(new T.Vector3()); o.hip = [h.x - e.x, h.y - e.y, h.z - e.z].map(q => +q.toFixed(2)); DBG.camera.rotation.set(0, 0, 0); GT.step(60);
      GT.tap('right', 4); o.noDraw = s(); GT.reach('right', W(G.hip)); GT.press('right', 1, true); GT.step(3); o.drawn = s(); o.live = DBG.gun.live; o.shot = g.shoot(up); g.pause(); GT.step(5); o.paused = s(); DBG.menu.onAction('resume'); GT.step(5); o.resumed = s(); GT.tap('right', 4); GT.step(20); o.cyl = [G.worn('gun'), DBG.gun.open]; GT.press('right', 1, false); GT.step(3); o.shutGo = [G.worn('gun'), DBG.gun.open]; GT.tap('left', 3); o.back = s();
      G.setWorn('gun', true); G.setWorn('torch', true); G.stow('torch'); G.stow('gun'); o.inBox = [DBG.gun.root.parent === G.places.gun, DBG.flash.root.parent === G.places.torch]; g.start({ night: 4 }); GT.step(5); o.reset = s().concat(G.has('gun')); GT.flat(); return o; })()''')
    check('worn, VR: letting go drops the gun into the holster, grip at the chest clips the torch, no shot from the holster; the light follows the eyes', r['a'] == [False, False, True, True] and r['gun'] == [True, False, False, True] and r['gunIn'] and r['noShot'] is None and r['both'] == [True, True, False, False] and r['lit'] and r['aim'] > 0.98 and 0.2 < r['chest'] < 0.45, r)
    check('worn, VR: drawn with the grip at the hip, loaded; a pause does not drop it; letting go shuts the cylinder; all goes back in the box', r['drawn'][0] is False and r['drawn'][2] and r['live'] > 0 and r['shot'] and r['noDraw'][0] and not r['paused'][0] and not r['resumed'][0] and r['cyl'] == [False, True] and r['shutGo'] == [True, False] and r['back'][:2] == [True, False] and r['inBox'] == [True, True] and r['reset'] == [False] * 5 and -0.75 < r['hip'][1] < -0.45, r['hip'])
    r = await ev('''(() => { const { g, G } = GT, o = {}, key = (c) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c })); GT.step(5); }; g.start({ night: 4 }); GT.step(10); G.ready(); g.toggleFlash(); key('KeyG'); key('KeyT'); o.w = [G.worn('gun'), G.worn('torch'), DBG.flash.on, DBG.gun.root.parent === DBG.camera]; DBG.camera.rotation.set(0, 0, 0); GT.step(20); o.dir = +DBG.flash.dir.z.toFixed(2); key('KeyG'); key('KeyT'); o.b = [G.worn('gun'), G.worn('torch'), DBG.gun.root.parent === DBG.camera, DBG.flash.root.parent === DBG.camera]; return o; })()''')
    check('worn, PC: G and T', r['w'] == [True, True, True, False] and r['dir'] < -0.95 and r['b'] == [False, False, True, True], r)
    # ---- restart / menus put everything back ----
    r = await ev('''(() => { const { g, G } = GT, o = []; for (const how of ['restart', 'title', 'night1', 'over']) { g.start({ night: 4 }); G.ready(); G.cylinder(true); const up = new GT.T.Raycaster(new GT.T.Vector3(0, 1.6, 0), new GT.T.Vector3(0, 0, 1)); g.shoot(up); GT.step(20); g.shoot(up); G.cylinder(true); GT.step(30);
        if (how === 'title') { g.pause(); DBG.menu.onAction('title'); g.start({ night: 4 }); } else if (how === 'night1') g.start({ night: 1 }); else if (how === 'over') { DBG.setup({ id: 'smiler', night: 4, torch: true, t: 0.05 }); for (let i = 0; i < 60 * 60 && g.state !== 'gameover'; i++) GT.step(); DBG.menu.onAction('restart'); } else { g.pause(); DBG.menu.onAction('restart'); }
        GT.step(5); o.push({ how, ...GT.state(), floor: G.ammo.spentOnFloor, on: DBG.flash.on, items: ['note', 'gun', 'torch'].filter(k => G.available(k)).join() }); } return o; })()''')
    check('restart, menu, game over: all back in the box', all(not q['gun'] and not q['torch'] and not q['open'] and not q['lid'] and q['live'] == 0 and q['floor'] == 0 and not q['on'] and q['rounds'] == (0 if q['how'] == 'night1' else 3) for q in r), [(q['how'], q['items'], q['rounds']) for q in r])
    # ---- fairness: from the tells everybody notices (3 floors on) to the attack, closing as fast as the game lets you ----
    r = await ev('''(() => { const g = GT.g, out = []; for (let k = 0; k < 6; k++) { g.seed = 900 + k * 77; g.start({ night: 2 }); let t3 = null, t = 0, t2 = null; for (let i = 0; i < 60 * 60 * 10; i++) { g.update(1/60); t += 1/60; const v = g.visitor, imp = g.passengers.find(p => p.impostor);
          if (imp && imp.floors === 2 && t2 === null) t2 = t; if (imp && imp.floors === 3 && t3 === null) t3 = t; if (v && !v.impostor && (g.state === 'open' || g.state === 'opening') && (imp || v.def.kind === 'monster')) g.pressClose(); if (g.state === 'jumpscare' || g.state === 'win') break; }
          out.push([g.state, +(t - t2).toFixed(1), +(t - t3).toFixed(1)]); } return out; })()''')
    check('impostor: at least 20 s from its third floor to the attack even when rushing every door', all(q[0] == 'jumpscare' and q[2] >= 20 for q in r), r)
    r = await ev('''(() => { const { g, G } = GT; const run = (busy) => { for (let q = 900; ; q++) { g.seed = q; g.start({ night: 2 }); if (g.schedule[2].impostor) break; } if (busy) { G.setLid(true); G.take('gun'); } for (let i = 0; i < 60 * 60 * 10; i++) { g.update(1/60); const v = g.visitor, imp = g.passengers.find(p => p.impostor); if (busy && imp && imp.floors === 5 && !DBG.gun.open) G.cylinder(true); if (v && !v.impostor && g.state === 'open') g.pressClose(); if (g.state === 'jumpscare') return g.schedule.findIndex((e) => e.floor === g.floor); } }; return [run(false), run(true)]; })()''')
    check('caught while loading: one floor of grace, not more', r[1] - r[0] == 1, r)
    # ---- leaks, draw calls ----
    r = await ev('''(() => { const { g, G } = GT, R = DBG.renderer, out = []; const up = new GT.T.Raycaster(new GT.T.Vector3(0, 1.6, 0), new GT.T.Vector3(0, 0, 1)); for (let k = 0; k < 8; k++) { DBG.setup({ kind: 'none', night: 4, torch: false, theme: ['hotel', 'utility'][k % 2], floor: 5 + k % 2, t: 1 }); g.clearVisitor(); G.reset(g.features, 3); G.ready(); for (let i = 0; i < 4; i++) { g.shoot(up); GT.step(10); } G.cylinder(true); GT.step(90); R.render(DBG.scene, DBG.camera); out.push(R.info.memory.geometries + '/' + R.info.memory.textures + '/' + R.info.programs.length); } return out; })()''')
    check('geometries / textures / programs stay flat', len(set(r[2:])) <= 2 and r[-1] == r[-3], r)
    r = await ev('''(() => { const { g, G } = GT, R = DBG.renderer, o = {}; const calls = () => { R.info.autoReset = false; R.info.reset(); const c = new GT.T.PerspectiveCamera(100, 1, 0.02, 60); c.position.set(0.7, 1.7, 0.8); c.lookAt(-0.7, 1, -1); R.render(DBG.scene, c); const n = R.info.render.calls; R.info.autoReset = true; return n; };
      DBG.setup({ kind: 'none', night: 4, theme: 'hotel', floor: 5, t: 1 }); g.clearVisitor(); G.reset(g.features, 3); G.setLid(true); GT.step(60); o.inBox = calls(); for (const p of ['gun', 'torch']) G.places[p].visible = false; G.root.visible = false; o.without = calls(); G.root.visible = true; for (const p of ['gun', 'torch']) G.places[p].visible = true; return o; })()''')
    check('the open box with everything in it: at most 5 draw calls', r['inBox'] - r['without'] <= 5, r)
    print('errors:', errs[:10]); check('no errors', errs == [])
    print('ALL PASS' if ok else 'SOME FAILED')

SCENES = r'''
(() => { const { T, g, G } = GT, gun = DBG.gun, R = DBG.renderer, cam = new T.PerspectiveCamera(40, 1, 0.01, 60); R.setPixelRatio(1);
  const view = (p, a, fov) => { cam.fov = fov; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(new T.Vector3(...a)); DBG.scene.updateMatrixWorld(true); R.render(DBG.scene, cam); };
  let rigs = []; const clean = (n) => { rigs.forEach(r => r.removeFromParent()); rigs = []; g.start({ night: n }); for (let i = 0; i < 70; i++) g.update(1/60); DBG.nightCard.hide(); g.fearPulse = 0; };
  const bare = (open, n, fired, half) => { clean(4); G.reset(g.features, 6); G.setLid(true, true); G.take('gun', { silent: true }); G.cylinder(true); for (let i = 0; i < n; i++) G.takeRound({ direct: true, silent: true }); if (!open) G.cylinder(false); gun.settle(); for (let i = 0; i < fired; i++) { gun.fire(); for (let k = 0; k < 40; k++) gun.update(1/60); }
    if (half) { gun.insert(); for (let k = 0; k < 4; k++) gun.update(1/60); } DBG.scene.add(gun.root); rigs.push(gun.root); gun.root.position.set(0.1, 1.5, 0.2); gun.root.rotation.set(0, 0, 0); gun.root.visible = true; };
  const box = (n, open, dark) => { clean(n); if (open) G.setLid(true, true); if (dark) g.setPower(0); for (let i = 0; i < 70; i++) g.update(1/60); };
  const hands = (open) => { clean(4); G.setLid(true, true); G.take('gun', { silent: true }); G.cylinder(true); G.takeRound({ direct: true, silent: true }); G.takeRound({ direct: true, silent: true }); if (!open) G.cylinder(false); gun.settle(); for (let i = 0; i < 40; i++) g.update(1/60); gun.settle();
    const r = new T.Group(), l = new T.Group(); rigs.push(r, l); DBG.scene.add(r, l); const hr = DBG.hands._build('right'); r.add(hr.root); hr.snap ? hr.snap('pistol', new T.Vector3(0, -0.02, 0.02)) : hr.pose(0, 0, false, true); r.add(gun.root); gun.root.position.set(0, -0.02, 0.02); gun.root.rotation.set(0, 0, 0); gun.root.visible = true; r.position.set(0.1, 1.3, -0.05); r.rotation.set(0.05, 0.1, 0);
    if (open) { const at = new T.Vector3(0.004, -0.012, -0.045), hl = DBG.hands._build('left'); l.add(hl.root); hl.snap ? hl.snap('bullet', at) : hl.pose(0, 0.2, false); const b = G.ammo.inHand; l.add(b); b.visible = true; b.position.copy(at); l.position.set(0.02, 1.3, 0.09); l.rotation.set(0, -0.25, 0); } };
  const pc = (n, f, y = 0, p = 0) => { clean(n); G.setLid(true, true); f(); for (let i = 0; i < 50; i++) { DBG.camera.updateMatrixWorld(); DBG.updateInput(1/60); g.update(1/60); } DBG.nightCard.hide(); DBG.look(y, p); DBG.updateInput(1/60); DBG.look(y, p); };
  const B = [[-0.25, 1.45, -0.3], [-0.95, 1.25, -0.62], 50], M = [0.1, 1.485, 0.14];
  const menu = (l) => { g.toTitle(); DBG.look(0, 0); let b; DBG.menu.group.traverse(o => { if (o.userData.btn && o.userData.btn.label === l) b = o.userData.btn; }); b.onClick(); cam.position.set(0, 0, 0); DBG.camera.fov = 58; DBG.camera.updateProjectionMatrix(); DBG.look(0, -0.03); DBG.camera.fov = 70; DBG.camera.updateProjectionMatrix(); };
  const card = (n) => { rigs.forEach(r => r.removeFromParent()); rigs = []; g.start({ night: n }); for (let i = 0; i < 110; i++) g.update(1/60); DBG.look(0, 0); };
  window.SC = { right: () => { bare(false, 6, 0); view([0.52, 1.53, 0.14], M, 40); }, left: () => { bare(false, 6, 0); view([-0.32, 1.53, 0.14], M, 40); }, front: () => { bare(false, 6, 0); view([0.34, 1.62, -0.14], M, 40); },
    back: () => { bare(false, 4, 2); view([0.0, 1.62, 0.44], [0.1, 1.5, 0.14], 32); }, open: () => { bare(true, 3, 0); view([-0.1, 1.62, 0.42], [0.08, 1.5, 0.16], 28); }, loading: () => { bare(true, 2, 0, true); view([-0.14, 1.56, 0.36], [0.07, 1.495, 0.17], 24); },
    hand: () => { hands(false); view([0.0, 1.55, 0.35], [0.09, 1.27, -0.2], 42); }, handload: () => { hands(true); view([0.0, 1.58, 0.32], [0.05, 1.27, -0.05], 42); }, pcload: () => pc(4, () => { G.takeRound(); G.takeRound(); G.takeRound(); }),
    closed: () => { box(2, false); view(...B); }, n1: () => { box(1, true); view(...B); }, n2: () => { box(2, true); view(...B); }, n4: () => { box(4, true); view(...B); }, dark: () => { box(4, true, true); view(...B); }, darkshut: () => { box(4, false, true); view([0, 1.6, 0.3], [-0.9, 1.25, -0.8], 70); },
    place: () => { box(2, false); view([0.75, 1.75, 0.85], [-0.45, 1.15, -1], 78); }, eye: () => { box(4, true); view([0, 1.6, 0.3], [-0.6, 1.35, -0.9], 70); }, lid: () => { box(4, true); view([-0.32, 1.55, -0.6], [-0.95, 1.55, -0.61], 40); },
    note: () => pc(1, () => G.take('note')), card2: () => card(2), card4: () => card(4), howto: () => menu('HOW TO PLAY'), dev: () => menu('DEV'), seated: () => { box(4, true); view([-0.35, 1.18, 0.0], [-0.95, 1.2, -0.65], 70); } }; })(); 1'''
ROWS = [('THE REVOLVER', [('right', 'Right side'), ('left', 'Left side'), ('front', 'Loaded: the bullets show')]),
        ('', [('back', '4 loaded, 2 fired (dark primers)'), ('open', 'Open, 3 loaded'), ('loading', 'A round going in')]),
        ('IN USE', [('hand', 'In the VR hand'), ('handload', 'VR: bringing it a round'), ('pcload', 'PC: click the rounds')]),
        ('THE BOX', [('closed', 'Shut'), ('n1', 'Night 1: a note'), ('n2', 'Nights 2-3: 2-3 rounds')]),
        ('', [('n4', 'Night 4: and the flashlight'), ('dark', 'Power cut'), ('darkshut', 'Power cut, shut')]),
        ('ITS PLACE', [('place', 'From the far corner'), ('eye', 'Where you stand'), ('seated', 'Sitting, one step closer')]),
        ('TEXT', [('lid', 'Inside the lid'), ('note', 'The note'), ('card2', 'Night 2')]), ('', [('card4', 'Night 4'), ('howto', 'How to play'), ('dev', 'DEV page')])]

async def shots(pg):
    from PIL import Image, ImageDraw, ImageFont
    TW, TH = 390, 340; await pg.set_viewport_size({'width': TW, 'height': TH}); await pg.wait_for_timeout(200); await pg.evaluate(SCENES)
    fp = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; font = ImageFont.truetype(fp, 18) if os.path.exists(fp) else ImageFont.load_default()
    S = Image.new('RGB', (TW * 3 + 20, len(ROWS) * (TH + 34) + sum(28 for t, _ in ROWS if t)), (16, 17, 13)); d = ImageDraw.Draw(S); y = 0
    for title, cells in ROWS:
        if title: d.text((8, y + 4), title, fill=(230, 226, 208), font=font); y += 28
        for i, (n, label) in enumerate(cells):
            await pg.evaluate(f'SC.{n}()'); f = os.path.join(OUT, f'gear_{n}.png'); await pg.screenshot(path=f); x = i * (TW + 10)
            S.paste(Image.open(f).convert('RGB'), (x, y)); d.text((x + 6, y + TH + 4), label, fill=(242, 189, 106), font=font)
        y += TH + 34
    p = os.path.join(OUT, 'gear_sheet.png'); S.save(p); print('sheet', p, S.size)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 640, 'height': 480}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1500); await pg.evaluate(HELP)
        if 'shots' in sys.argv[1:]: await shots(pg); print('errors:', errs[:10])
        else: await checks(pg, errs)
        await b.close()
asyncio.run(main())
