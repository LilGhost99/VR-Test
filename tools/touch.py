"""Hands: poses, pushing and hitting people, with fake VR controllers.

  PORT=8161 python3 -I tools/touch.py          # checks (ALL PASS)
  PORT=8161 python3 -I tools/touch.py shots    # only the picture out/hands_sheet.png (needs PIL)
                                               #   BEFORE=<commit>: also draws that commit's old hands (default db288da)
"""
import os, sys, json, asyncio, subprocess
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tools', 'out'); os.makedirs(OUT, exist_ok=True)
PORT = os.environ.get('PORT', '8123')

HELP = r'''
document.getElementById('menu').style.display = 'none';
window.TT = (() => {
  const g = DBG.game, T = DBG.THREE, R = DBG.renderer, dt = 1 / 72, xr = R.xr;
  const mk = (hand) => ({ handedness: hand, gamepad: { buttons: Array.from({ length: 7 }, () => ({ value: 0, pressed: false, touched: false })), axes: [0, 0, 0, 0] } });
  const S = { left: mk('left'), right: mk('right') }, C = { left: xr.getController(0), right: xr.getController(1) };
  const TT = { S, C, dt, off: {}, hapt: [], snd: [] };
  const play0 = DBG.haptics.play; DBG.haptics.play = (n, h, k) => { if (n === 'hit' || n === 'touch') TT.hapt.push([n, h, k]); return play0(n, h, k); };
  TT.vr = (on) => {
    if (on) { Object.defineProperty(xr, 'isPresenting', { value: true, configurable: true, writable: true });
      for (const s of ['left', 'right']) { C[s].dispatchEvent({ type: 'connected', data: S[s] }); C[s].matrixAutoUpdate = true; C[s].visible = true; C[s].position.set(s === 'left' ? -0.25 : 0.25, 0.7, 0.2); C[s].rotation.set(0, 0, 0); }
      DBG.gear.toVR(); TT.step(20);
    } else { for (const s of ['left', 'right']) { C[s].dispatchEvent({ type: 'disconnected' }); C[s].visible = false; } delete xr.isPresenting; if (xr.isPresenting) xr.isPresenting = false; }
  };
  TT.step = (n = 1, f) => { for (let i = 0; i < n; i++) { if (f) f(i); DBG.camera.updateMatrixWorld(); DBG.updateInput(dt); g.update(dt); TT.watch(); } };
  /** Put a hand's knuckles at a world point (moves the controller). */
  TT.to = (side, p) => { const k = DBG.hands.knuckles(side); const c = C[side]; const d = p.clone().sub(k); c.position.add(d); c.updateMatrixWorld(true); };
  /** Move them in a straight line at speed (m/s); returns when there. */
  TT.line = (side, a, b, speed) => { TT.to(side, a); TT.step(6); const base = C[side].position.clone(), d = b.clone().sub(a), n = Math.max(1, Math.round(d.length() / speed / dt)); TT.step(n, (i) => { C[side].position.copy(base).addScaledVector(d, (i + 1) / n); C[side].updateMatrixWorld(true); }); };
  TT.park = () => { C.left.position.set(-0.25, 0.7, 0.2); C.right.position.set(0.25, 0.7, 0.2); };
  // ---- what must never happen
  TT.bad = []; TT.max = 0; TT.last = new Map(); TT.doorBad = [];
  TT.watch = () => {
    const seen = new Map();
    for (const p of g.passengers) {
      const o = p.inst.object.position; seen.set(p.inst, o.clone()); const l = TT.last.get(p.inst);
      if (l) { const j = l.distanceTo(o); if (g.state !== 'jumpscare') TT.max = Math.max(TT.max, j); if (j > 0.15) TT.bad.push('jump ' + j.toFixed(3)); }
      if (p.state === 'standing' && (Math.abs(o.x) > 0.86 || o.z > 0.88 || o.z < -0.88)) TT.bad.push('wall ' + o.x.toFixed(2) + ',' + o.z.toFixed(2));
      if (p.state === 'standing') for (const q of g.passengers) if (q !== p && q.state === 'standing' && Math.hypot(q.x - p.x, q.z - p.z) < 0.36) TT.bad.push('overlap ' + Math.hypot(q.x - p.x, q.z - p.z).toFixed(2));
    }
    const v = g.visitor; if (v) { const o = v.inst.object.position; seen.set(v.inst, o.clone()); const l = TT.last.get(v.inst); if (l && g.state !== 'jumpscare') { const j = l.distanceTo(o); TT.max = Math.max(TT.max, j); if (j > 0.15) TT.bad.push('visitor jump ' + j.toFixed(3)); } }
    TT.last = seen;
  };
  /** An open cabin with these people in it: [{ id, spot, imp, stoic }]. */
  TT.cabin = (list, night = 1) => {
    TT.park(); g.start({ night }); DBG.setup({ id: 'none', t: 0 }); g.schedule = []; g.clearVisitor(); TT.last.clear();
    list.forEach((q) => {
      g.spawnVisitor(DBG.HUMANS.find((d) => d.id === (q.id || 'commuter')), q.seed || 5, !!q.imp); const v = g.visitor; v.z = -1; v.inst.object.position.set(0, 0, -1); g.boardPassenger(v);
      const p = g.passengers[g.passengers.length - 1]; p.spot = q.spot; const [x, z] = [[-0.62, 0.62], [0.62, 0.62], [-0.72, -0.05], [0.72, -0.05]][q.spot]; p.x = x; p.z = z; p.inst.object.position.set(x, 0, z); p.inst.object.rotation.y = Math.PI; p.state = 'standing'; p.floors = q.floors || 0;
    });
    g.autoCloseAt = null; g.setState('open'); g.doorT = g.doorTarget = 1; TT.last.clear(); TT.step(60); TT.hapt.length = 0;
    return g.passengers;
  };
  TT.temper = (p, stoic) => { const o = p.inst.object.position, side = o.x < 0 ? 1 : -1; const y = new T.Vector3(o.x + side * 0.19, 1.25, o.z); TT.line('right', y.clone().add(new T.Vector3(side * 0.2, 0, 0)), y, 0.4); TT.park(); const st = DBG.touch.stateOf(p.inst); st.stoic = stoic; st.look = st.face = st.lookK = 0; TT.step(150); TT.hapt.length = 0; return st; };
  /** A punch travelling in +-x at the head / chest. */
  TT.punch = (p, speed, part = 'body', side = 'right', d = p.x < 0 ? -1 : 1) => { const o = p.inst.object.position; p.inst.object.updateWorldMatrix(true, true); const y = part === 'head' ? p.inst.h.head.localToWorld(new T.Vector3(0, 0.12, 0)).y : 1.3;
    TT.line(side, new T.Vector3(o.x - d * 0.5, y, o.z), new T.Vector3(o.x - d * 0.12, y, o.z), speed); const c = TT.C[side].position; TT.step(4, () => { c.x -= d * 0.06; }); };
  TT.headAt = (p) => p.inst.h.head.getWorldPosition(new T.Vector3());
  TT.err = []; return TT;
})(); 1'''

async def checks(pg, errs):
    ok = True
    def check(name, cond, info=''):
        nonlocal ok; ok = ok and bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)
    ev = pg.evaluate
    # sounds are counted, not heard
    await ev('''(async () => { const m = await import('./src/sfx_touch.js'); for (const k of Object.keys(m.sfx)) { const f = m.sfx[k]; m.sfx[k] = (...a) => { TT.snd.push(k); return f(...a); }; } })()''')

    # ---- 1. the hands themselves ----
    r = await ev(r'''(() => { const T = DBG.THREE, H = DBG.hands, o = {}; const M = H._measure;
      o.middle = M.FINGERS[1].L.reduce((a, b) => a + b, 0);
      for (const side of ['left', 'right']) { const h = H._build(side); h.snap('open'); h.hand.rotation.set(0, 0, 0); h.root.updateMatrixWorld(true); const s = side === 'left' ? -1 : 1;
        const P = (b, z = 0) => b.localToWorld(new T.Vector3(0, 0, z)), c = P(h.rig.palm), mid = P(h.rig.f[1][2]), th = P(h.rig.t[2]), back = new T.Vector3(1, 0, 0).transformDirection(h.rig.palm.matrixWorld).multiplyScalar(s);
        // seen from the back, fingers up: the thumb is on the left of a right hand, on the right of a left hand
        const up = mid.sub(c).normalize(), right = new T.Vector3().crossVectors(up, back), t = th.sub(c).dot(right); o['thumb ' + side] = +(t * 1000).toFixed(0);
        o['draws ' + side] = (() => { let n = 0; h.root.traverse((q) => { if (q.isMesh) n++; }); return n; })(); o['tris ' + side] = h.mesh.geometry.attributes.position.count / 3; }
      return o; })()''')
    check('proportions: middle finger 0.08-0.095 m from the knuckle, one mesh per hand, thumbs on the right sides', 0.08 <= r['middle'] <= 0.095 and r['draws left'] == r['draws right'] == 1 and r['thumb right'] < -20 and r['thumb left'] > 20 and r['tris left'] == r['tris right'] < 1800, r)
    # clearance of every finger from the handle, in the pose that holds it
    r = await ev(r'''(() => { const T = DBG.THREE, H = DBG.hands, res = {}; const M = H._measure, at = new T.Vector3(0, -0.02, 0.02), v = new T.Vector3();
      const box = (p, h, r, c, rot) => { v.copy(p).sub(at).sub(c); const y = v.y * Math.cos(rot) + v.z * Math.sin(rot), z = -v.y * Math.sin(rot) + v.z * Math.cos(rot); const d = [Math.abs(v.x) - h[0] + r, Math.abs(y) - h[1] + r, Math.abs(z) - h[2] + r]; return Math.hypot(...d.map((q) => Math.max(q, 0))) + Math.min(Math.max(...d), 0) - r; };
      const cyl = (p) => { v.copy(p).sub(at); return Math.max(Math.hypot(v.x, v.z - 0.02) - 0.0165, -0.107 - v.y, v.y - 0.018); };
      const obj = { pistol: (p) => box(p, [0.015, 0.05, 0.0225], 0.008, new T.Vector3(0, -0.045, 0.026), -0.3), torch: cyl };
      for (const [k, f] of Object.entries(obj)) for (const side of ['left', 'right']) { const h = H._build(side); h.snap(k, at); h.root.updateMatrixWorld(true); let worst = 1, touch = 0;
        h.rig.f.forEach((b, i) => { let near = 1; b.forEach((bone, j) => { for (let u = 0; u <= 1; u += 0.1) { const p = bone.localToWorld(new T.Vector3(0, 0, -M.FINGERS[i].L[j] * u)); const r = M.FINGERS[i].r * [0.95, 0.88, 0.75][j]; const d = f(p) - r; worst = Math.min(worst, d); near = Math.min(near, d); } }); if (near < 0.0025) touch++; });
        const tip = h.rig.f[0][2].localToWorld(new T.Vector3(0, 0, -0.011)).sub(at); res[k + ' ' + side] = { worst: +(worst * 1000).toFixed(1), touch, toTrigger: +(tip.distanceTo(new T.Vector3(0, -0.002, -0.014)) * 1000).toFixed(1) }; }
      return res; })()''')
    check('grips: no finger more than 2.5 mm (skin gives) into the handle, the fingers touch it, the index is at the trigger', all(v['worst'] > -2.5 for v in r.values()) and r['pistol right']['touch'] >= 3 and r['torch left']['touch'] == 3 and r['pistol right']['toTrigger'] < 14, r)
    await ev('TT.vr(true)')
    r = await ev(r'''(() => { const s = TT.S.right.gamepad.buttons, h = DBG.hands.slots.find((q) => q.source && q.source.handedness === 'right').model; TT.step(40);
      const c0 = Float32Array.from(h.cur); let worst = 0, prev = Float32Array.from(h.cur); const run = (n) => { for (let i = 0; i < n; i++) { TT.step(); for (let k = 6; k < 22; k++) worst = Math.max(worst, Math.abs(h.cur[k] - prev[k]) / TT.dt); prev = Float32Array.from(h.cur); } };
      s[1].value = 1; s[1].touched = true; run(3); const early = h.cur[11]; run(40); const pointing = [h.cur[7], h.cur[11]]; s[0].touched = true; run(40); const fist = [h.cur[7], h.cur[11]]; s[0].touched = false; s[1].value = 0; run(40); const back = Math.abs(h.cur[11] - c0[11]);
      return { early, pointing, fist, back, worst: +worst.toFixed(1) }; })()''')
    check('finger motion: grip closes smoothly (never above 17.5 rad/s), grip without the trigger points, with it makes a fist', r['early'] < 1.2 and r['pointing'][0] < 0.1 and r['pointing'][1] > 1.3 and min(r['fist']) > 1.3 and r['back'] < 0.02 and r['worst'] <= 17.5, r)
    # bare tracked hands: feed the mesh our own skeleton as joints, it must land on them
    r = await ev(r'''(() => { const T = DBG.THREE, H = DBG.hands, out = {}; const N = ['index', 'middle', 'ring', 'pinky'], G = ['proximal', 'intermediate', 'distal'];
      for (const side of ['left', 'right']) for (const pose of ['open', 'fist']) { const s = side === 'left' ? -1 : 1, src = H._build(side), dst = H._build(side); src.snap(pose); src.root.updateMatrixWorld(true); const J = {}, fix = new T.Matrix4().makeRotationZ(-s * Math.PI / 2);
        const j = (n, m, z = 0) => { J[n] = { visible: true, matrix: m.clone().multiply(new T.Matrix4().makeTranslation(0, 0, z)).multiply(fix) }; };
        j('wrist', src.rig.fore.matrixWorld); j('middle-finger-metacarpal', src.rig.palm.matrixWorld); N.forEach((n, i) => { G.forEach((g, k) => j(`${n}-finger-phalanx-${g}`, src.rig.f[i][k].matrixWorld)); j(`${n}-finger-tip`, src.rig.f[i][2].matrixWorld, -0.02); });
        ['metacarpal', 'phalanx-proximal', 'phalanx-distal'].forEach((g, k) => j('thumb-' + g, src.rig.t[k].matrixWorld));
        const ok = dst.track(J); dst.root.updateMatrixWorld(true); let e = 0; src.rig.bones.forEach((b, i) => { for (const z of [0, -0.02]) e = Math.max(e, b.localToWorld(new T.Vector3(0.01, 0, z)).distanceTo(dst.rig.bones[i].localToWorld(new T.Vector3(0.01, 0, z)))); }); out[side + ' ' + pose] = [ok, +(e * 1000).toFixed(2)]; }
      return out; })()''')
    check('hand tracking drives the same mesh (every joint within 1 mm)', all(v[0] and v[1] < 1 for v in r.values()), r)

    # ---- 2. pushing ----
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game; const [p] = TT.cabin([{ spot: 2 }]); const st = TT.temper(p, false); TT.bad.length = 0; TT.max = 0; TT.snd.length = 0;
      const x0 = p.x, z0 = p.z; g.passengers; p.spot = 2; const a = new T.Vector3(x0, 1.3, z0 + 0.45), b = new T.Vector3(x0, 1.3, z0 - 0.12); // from behind, toward the door
      let steps = 0, lean = 0; const w = TT.watch; TT.watch = () => { w(); lean = Math.max(lean, Math.abs(p.inst.h.torso.rotation.x)); }; TT.line('right', a, b, 0.7); TT.step(30); const moved = p.z - z0; TT.watch = w; const open = DBG.hands.slots.find((q) => q.source.handedness === 'right').model.cur[11]; steps = st.step; TT.park(); TT.step(50); const stayed = p.z - z0; TT.step(72 * 5); return { moved, stayed, back: Math.hypot(p.x - x0, p.z - z0), max: TT.max, lean, steps, open, bad: TT.bad.slice(0, 3), hapt: TT.hapt.slice(0, 3), snd: [...new Set(TT.snd)], held: DBG.touch.holds(p) }; })()''')
    check('push: gives way smoothly, leans, steps, stays a moment, then goes back to the spot', r['moved'] < -0.12 and r['stayed'] < -0.08 and r['back'] < 0.05 and r['max'] < 0.03 and r['lean'] > 0.06 and r['steps'] > 1 and not r['bad'] and not r['held'], r)
    check('the empty hand opens up to push; one light tap in that hand only', r['open'] < 0.25 and len(r['hapt']) >= 1 and all(h[0] == 'touch' and h[1] == 'right' for h in r['hapt']), r['hapt'])
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game, res = {}; const go = (name, list, i, d, dist) => { const ps = TT.cabin(list), p = ps[i]; ps.forEach((q) => TT.temper(q, false)); TT.bad.length = 0; TT.max = 0; TT.line('right', new T.Vector3(p.x - d[0] * 0.45, 1.3, p.z - d[1] * 0.45), new T.Vector3(p.x + d[0] * dist, 1.3, p.z + d[1] * dist), 1.2); TT.step(60); res[name] = { at: [+p.x.toFixed(2), +p.z.toFixed(2)], max: +TT.max.toFixed(3), bad: TT.bad.slice(0, 4) }; TT.park(); TT.step(200); res[name].bad.push(...TT.bad.slice(0, 2)); };
      go('side wall', [{ spot: 2 }], 0, [-1, 0], 0.5); go('back wall', [{ spot: 0 }], 0, [0, 1], 0.5); go('open door', [{ spot: 2 }], 0, [0, -1], 1.2);
      go('someone behind', [{ spot: 2 }, { spot: 0, id: 'nurse' }], 0, [0, 1], 0.7); go('four people', [{ spot: 0 }, { spot: 1, id: 'nurse' }, { spot: 2, id: 'worker' }, { spot: 3, id: 'salaryman' }], 2, [1, 0], 0.8);
      const [p] = TT.cabin([{ spot: 2 }]); TT.temper(p, false); g.doorT = g.doorTarget = 0; g.setState('closing'); g.stateT = -99; TT.bad.length = 0; TT.line('right', new T.Vector3(p.x, 1.3, p.z + 0.45), new T.Vector3(p.x, 1.3, p.z - 1), 1.2); TT.step(30); res['shut door'] = { at: [p.x, p.z], max: 0, bad: TT.bad.slice(0, 3) }; TT.park(); return res; })()''')
    check('never through walls, the door or each other; never a jump', all(not v['bad'] and v['max'] < 0.06 for v in r.values()), r)

    # ---- 3. hitting ----
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game, res = {};
      const one = (name, o, speed, part, n = 1, dir) => { const [p] = TT.cabin([{ spot: 2, ...o }]); const st = TT.temper(p, !!o.stoic); TT.snd.length = 0; TT.hapt.length = 0; TT.bad.length = 0; TT.max = 0; const x0 = p.x, z0 = p.z, h = p.inst.h; let snap = 0, guard = 0, cower = 0, look = 0, far = 0;
        const w = TT.watch; TT.watch = () => { w(); snap = Math.max(snap, Math.abs(st.hz), Math.abs(st.hy)); guard = Math.max(guard, st.guardK); cower = Math.max(cower, st.cowerK); far = Math.max(far, Math.hypot(p.x - x0, p.z - z0)); };
        for (let i = 0; i < n; i++) { p.x = p.x; TT.punch(p, speed, part, 'right', dir); TT.step(20); } const t1 = 30; TT.step(72); const cp = DBG.camera.getWorldPosition(new T.Vector3()), hd = new T.Vector3(0, 0, 1).applyQuaternion(h.head.getWorldQuaternion(new T.Quaternion())), to = cp.sub(TT.headAt(p)).setY(0).normalize(); look = hd.setY(0).normalize().dot(to); TT.watch = w;
        res[name] = { hits: st.hits.length, snap: +snap.toFixed(2), guard: +guard.toFixed(2), cower: +cower.toFixed(2), far: +far.toFixed(2), look: +look.toFixed(2), snd: TT.snd.slice(), hapt: TT.hapt.filter((h) => h[0] === 'hit').map((h) => [h[1], +h[2].toFixed(2)]), max: +TT.max.toFixed(3), bad: TT.bad.slice(0, 3), alive: g.passengers.includes(p), floors: p.floors };
        TT.park(); TT.step(72 * 8); res[name].calm = +(Math.abs(h.torso.rotation.x) + Math.abs(h.head.rotation.z)).toFixed(3); res[name].home = +Math.hypot(p.x - x0, p.z - z0).toFixed(2); };
      one('slow 1.2 m/s', {}, 1.2, 'body'); one('light', {}, 2.3, 'body'); one('head', {}, 3, 'head'); one('hard', {}, 6, 'head'); one('three', {}, 3, 'body', 3); one('hard, with room', { spot: 2 }, 6, 'body', 1, 1); one('stoic', { stoic: true }, 2.6, 'head'); one('impostor', { imp: true, floors: 1 }, 3, 'head'); one('impostor x3', { imp: true, floors: 1 }, 3, 'head', 3); return res; })()''')
    for k, v in r.items(): print('   ', k, v)
    h = r['head']; imp = r['impostor']; stoic = r['stoic']
    check('a slow hand is not a hit', r['slow 1.2 m/s']['hits'] == 0 and not r['slow 1.2 m/s']['hapt'])
    check('one hit: thud, a voice, head snaps, arms up, stares at you', h['hits'] == 1 and 'thud' in h['snd'] and 'yelp' in h['snd'] and h['snap'] > 0.2 and h['guard'] > 0.8 and h['look'] > 0.85, )
    check('vibration by strength, in the hitting hand', all(q[0] == 'right' for v in r.values() for q in v['hapt']) and r['light']['hapt'][0][1] < h['hapt'][0][1] < r['hard']['hapt'][0][1])
    check('three quick hits / one very hard one: stumbles and cowers, then calms down and goes home', all(r[k]['cower'] > 0.8 and r[k]['far'] > 0.02 and r[k]['calm'] < 0.35 and r[k]['home'] < 0.06 for k in ['hard', 'three']) and r['three']['hits'] == 3)
    check('impostor: hardly moves, no voice, looks at you slowly', imp['snap'] < 0.15 and imp['guard'] == 0 and imp['cower'] == 0 and set(imp['snd']) <= {'thud', 'pat'} and r['impostor x3']['cower'] == 0)
    check('...a stoic human does nearly the same the first time', stoic['guard'] == 0 and set(stoic['snd']) <= {'thud', 'pat'} and stoic['snap'] < h['snap'])
    check('...and testing it three times costs a floor', imp['floors'] == 1 and r['impostor x3']['floors'] == 2)
    check('same vibration for a person and an impostor at the same speed', abs(imp['hapt'][0][1] - h['hapt'][0][1]) < 0.06, (imp['hapt'], h['hapt']))
    check('nobody dies, no jumps, nobody in a wall', all(v['alive'] and not v['bad'] and v['max'] < 0.06 for v in r.values()), {k: v['max'] for k, v in r.items()})
    q = r['hard, with room']; check('with room to move, a very hard hit sends them 0.2 m or more', q['far'] > 0.2 and q['cower'] > 0.8, q['far'])
    # turning / walking with the stick while a hand is near someone is not a punch; menu / pause: nothing
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game; const [p] = TT.cabin([{ spot: 2 }]); TT.temper(p, false); TT.hapt.length = 0; TT.bad.length = 0; TT.max = 0; const ax = TT.S.left.gamepad.axes; TT.to('left', new T.Vector3(p.x + 0.1, 1.3, p.z + 0.4)); TT.step(5); TT.hapt.length = 0; ax[3] = -1; TT.step(60); ax[3] = 0; TT.step(5);
      const pl = DBG.camera.parent; const hits = TT.hapt.filter((h) => h[0] === 'hit').length; TT.S.right.gamepad.axes[2] = 1; TT.step(3); TT.S.right.gamepad.axes[2] = 0; TT.step(20); const res = { hits, turn: TT.hapt.filter((h) => h[0] === 'hit').length, max: TT.max, bad: TT.bad.slice(0, 3) }; pl.position.set(0, 0, 0.3); pl.rotation.set(0, 0, 0); TT.park(); TT.step(5); return res; })()''')
    check('walking / snap-turning into somebody is not a hit', r['hits'] == 0 and r['turn'] == 0 and not r['bad'], r)
    # which grown-up reacts how: share of stoic people
    r = await ev(r'''(() => { let n = 0; const N = 24; for (let i = 0; i < N; i++) { const [p] = TT.cabin([{ spot: 2, seed: i + 3, id: DBG.HUMANS[i % DBG.HUMANS.length].id }]); const o = p.inst.object.position; TT.line('right', new DBG.THREE.Vector3(o.x + 0.45, 1.25, o.z), new DBG.THREE.Vector3(o.x + 0.15, 1.25, o.z), 0.6); if (DBG.touch.stateOf(p.inst).stoic) n++; } return [n, N]; })()''')
    check('some people barely react too (about a quarter)', 2 <= r[0] <= 12, r)

    # ---- 4. the open door ----
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game, res = {}; const all = [...DBG.HUMANS.map((d) => [d.id, 'human']), ...DBG.MONSTERS.map((d) => [d.id, 'monster'])];
      for (const [id, kind] of all) { g.start({ night: 1 }); TT.park(); DBG.setup({ id, kind, t: 0.05 }); TT.last.clear(); TT.bad.length = 0; TT.max = 0; TT.hapt.length = 0; const v = g.visitor, pl = DBG.camera.parent; for (let i = 0; i < 72 * 40 && !(v.phase === 'wait' && g.state === 'open'); i++) TT.step(); pl.position.set(0, 0, -0.75); TT.step(3);
        const z0 = v.z, m0 = TT.max; TT.max = 0; TT.line('right', new T.Vector3(v.x, 1.35, -1.2), new T.Vector3(v.x, 1.35, -1.95), 1.0); let zmin = v.z, tEnter = null; for (let i = 0; i < 72 * 3; i++) { TT.step(); zmin = Math.min(zmin, v.z); if (i === 20) TT.park(); if (v.phase === 'enter' && tEnter === null) { tEnter = i * TT.dt; break; } if (v.phase === 'jumpscare' || g.state !== 'open') break; }
        let closed = null; if (kind === 'monster') { TT.step(8); g.pressClose('right'); closed = g.state; TT.step(72 * 3); }
        res[id] = { kind, back: +(z0 - zmin).toFixed(2), tEnter: tEnter && +tEnter.toFixed(2), closed, max: +TT.max.toFixed(3), bad: TT.bad.slice(0, 2), hapt: TT.hapt.map((h) => h[0]).join() , st: g.state }; pl.position.set(0, 0, 0.3); TT.park(); TT.step(2); }
      return res; })()''')
    H = {k: v for k, v in r.items() if v['kind'] == 'human'}; M = {k: v for k, v in r.items() if v['kind'] == 'monster'}
    print('    humans', H); print('    monsters', M)
    check('people at the open door step back a little when pushed (0.05-0.4 m)', all(0.05 < v['back'] <= 0.4 for v in H.values()), {k: v['back'] for k, v in H.items()})
    check('monsters do not budge', all(v['back'] < 0.05 for v in M.values()))
    check('a touched monster comes in after a warning, and CLOSE still works then', all((v['tEnter'] is None or v['tEnter'] > 1.4) and v['closed'] == 'closing' for v in M.values()), {k: (v['tEnter'], v['closed']) for k, v in M.items()})
    check('door: no jumps', all(not v['bad'] for v in r.values()), {k: v['bad'] for k, v in r.items() if v['bad']})

    # ---- 5. does not get in the way ----
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game, o = {}; const btn = DBG.elev.closeHit.getWorldPosition(new T.Vector3());
      const ps = TT.cabin([{ spot: 3 }]); TT.temper(ps[0], false); ps[0].spot = 3; TT.hapt.length = 0; const tip = () => DBG.hands.tips[DBG.hands.slots.findIndex((s) => s.source && s.source.handedness === 'right')];
      const c = TT.C.right; c.position.add(btn.clone().add(new T.Vector3(0, 0, 0.3)).sub(tip())); TT.step(10); const base = c.position.clone(), d = btn.clone().sub(tip()); TT.step(9, (i) => c.position.copy(base).addScaledVector(d, (i + 1) / 9)); TT.step(3); o.close = g.state; o.hits = TT.hapt.filter((h) => h[0] === 'hit').length;
      // dragging a body past a standing passenger
      const two = TT.cabin([{ spot: 2 }, { spot: 0, id: 'nurse' }], 2); const b = g.shotPassenger(two[0], new T.Vector3(two[0].x, 1.2, two[0].z), new T.Vector3(0, 0, -1)); TT.step(200); TT.hapt.length = 0; TT.last.clear(); const q = b.rd.particles[b.rd.idx.chest].p; const pc = () => c.localToWorld(new T.Vector3(0, -0.04, 0.05)); c.position.add(q.clone().sub(pc())); c.updateMatrixWorld(true); TT.S.right.gamepad.buttons[1].value = 1; TT.step(3); o.grab = g.grabs.size; const n = g.passengers[0]; const s = c.position.clone(), e = new T.Vector3(n.x, 1.0, n.z).sub(pc()); TT.step(12, (i) => c.position.copy(s).addScaledVector(e, (i + 1) / 12)); o.still = g.grabs.size; o.bodyHits = TT.hapt.length; TT.S.right.gamepad.buttons[1].value = 0; TT.step(2); o.free = g.grabs.size; TT.park();
      // the pistol in the fist counts
      const [p] = TT.cabin([{ spot: 2 }], 2); TT.temper(p, false); o.pistol = DBG.hands.holding('right'); TT.hapt.length = 0; TT.punch(p, 3.2, 'head'); TT.step(10); o.pistolHits = TT.hapt.filter((h) => h[0] === 'hit').length; o.live = DBG.gun.live; TT.park(); TT.step(10); return o; })()''')
    check('CLOSE by fingertip next to a passenger works and hits nobody; a hand hauling a body touches nobody; pistol-whipping is a hit', r['close'] == 'closing' and r['hits'] == 0 and r['grab'] == 1 and r['still'] == 1 and r['bodyHits'] == 0 and r['free'] == 0 and r['pistol'] and r['pistolHits'] == 1, r)
    # the supply box, loading: hands with a job never push or hit whoever stands right there
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game, G = DBG.gear, o = {}; const [p] = TT.cabin([{ spot: 2 }], 2); TT.temper(p, false); const near = () => { p.x = -0.62; p.z = -0.3; p.inst.object.position.set(p.x, 0, p.z); TT.last.clear(); }; G.reset(g.features, 3); TT.step(10); near(); TT.hapt.length = 0; TT.snd.length = 0;
      const W = (q) => G.root.localToWorld(new T.Vector3(...q)), palm = (s) => DBG.hands.palm(s), go = (s, w, n = 6) => { const c = TT.C[s], a = c.position.clone(), d = w.clone().sub(palm(s)); TT.step(n, (i) => c.position.copy(a).addScaledVector(d, (i + 1) / n)); near(); }, B = (s, k, v) => { TT.S[s].gamepad.buttons[k] = { value: v, pressed: !!v, touched: !!v }; TT.step(3); near(); };
      go('left', W([0.14, 0.06, 0]).add(new T.Vector3(0.1, 0, 0.0)), 20); go('left', W([0.14, 0.06, 0])); B('left', 1, 1); for (let i = 1; i <= 10; i++) { const a = i * 0.24; go('left', W([0.125 + Math.sin(a) * 0.3, 0.36 - Math.cos(a) * 0.3, 0]), 2); } B('left', 1, 0); TT.step(50); near(); o.lid = G.lidOpen;
      go('right', W([0.05, 0.27, 0.03])); B('right', 1, 1); B('right', 1, 0); o.gun = G.has('gun'); B('right', 4, 1); B('right', 4, 0); TT.step(20); near(); o.open = DBG.gun.open;
      go('left', W([0.06, 0.05, -0.1])); B('left', 1, 1); B('left', 1, 0); o.round = G.holdingRound; go('right', new T.Vector3(p.x + 0.12, 1.3, p.z)); const lp = DBG.gun.loadPoint(new T.Vector3()); const q = DBG.gear.ammo.inHand.getWorldPosition(new T.Vector3()); go('left', palm('left').add((lp && lp.isVector3 ? lp : palm('right')).clone().sub(q)), 5); TT.step(5); o.live = DBG.gun.live;
      o.hapt = TT.hapt.slice(); o.snd = TT.snd.slice(); TT.park(); TT.step(60); return o; })()''')
    check('opening the box, taking the revolver and a round, and loading right beside a passenger never touches them', r['lid'] and r['gun'] and r['open'] and r['round'] and r['live'] == 1 and not r['hapt'] and not r['snd'], r)
    # hit someone, then shoot them / leave / restart: the overlay never outlives them
    r = await ev(r'''(() => { const T = DBG.THREE, g = DBG.game; const [p] = TT.cabin([{ spot: 2 }], 2); TT.temper(p, false); TT.punch(p, 3, 'head'); TT.step(10); const b = g.shotPassenger(p, new T.Vector3(p.x, 1.2, p.z), new T.Vector3(-1, 0, 0)); TT.park(); TT.step(300); let st = 0; for (const c of b.rd.cons) if (c.type === 'eq') st = Math.max(st, Math.abs(b.rd.particles[c.a].p.distanceTo(b.rd.particles[c.b].p) - c.rest) / c.rest); const left = DBG.touch.states.size;
      const [q] = TT.cabin([{ spot: 2 }]); TT.punch(q, 3, 'head'); g.passengerLeave(q); let n = 0; while (g.passengers.includes(q) && n++ < 72 * 30) TT.step(); const gone = !g.passengers.includes(q); TT.step(2); const s2 = DBG.touch.states.size; g.start({ night: 1 }); return { stretch: +st.toFixed(3), left, gone, s2, after: DBG.touch.states.size }; })()''')
    check('shot / leaving / restarting right after a hit is clean', r['stretch'] < 0.06 and r['left'] == 0 and r['gone'] and r['s2'] == 0 and r['after'] == 0, r)

    # ---- 6. flat screen ----
    await ev('TT.vr(false)')
    r = await ev(r'''(() => { const g = DBG.game; const [p] = TT.cabin([{ spot: 2 }]); const st0 = p.x; g.passengers; const T = DBG.THREE, c = DBG.camera, cp = c.getWorldPosition(new T.Vector3()); const yaw = Math.atan2(-(p.x - cp.x), -(p.z - cp.z)); DBG.look(yaw, -0.2); return { x: p.x, z: p.z }; })()''')
    await pg.mouse.click(300, 200, button='right')
    a = await ev('(() => { TT.snd; const p = DBG.game.passengers[0]; TT.step(40); return { x: p.x, z: p.z, touched: !!DBG.touch.stateOf(p.inst), hits: DBG.touch.stateOf(p.inst) && DBG.touch.stateOf(p.inst).hits.length }; })()')
    await pg.keyboard.press('q')
    b = await ev('(() => { const p = DBG.game.passengers[0]; TT.step(20); const n = DBG.touch.stateOf(p.inst).hits.length; TT.step(72 * 9); return { hits: n, x: p.x, z: p.z, jab: DBG.camera.children.length }; })()')
    check('PC: right click shoves whoever is under the mouse, Q hits, they go back', a['touched'] and a['hits'] == 0 and ((a['x'] - r['x']) ** 2 + (a['z'] - r['z']) ** 2) ** .5 > 0.03 and b['hits'] == 1 and ((b['x'] - r['x']) ** 2 + (b['z'] - r['z']) ** 2) ** .5 < 0.08, (r, a, b))
    r = await ev(r'''(() => { DBG.look(0, 0); const gl = DBG.renderer.info.memory; const n = []; for (let i = 0; i < 5; i++) { TT.vr(true); const [p] = TT.cabin([{ spot: 2 }]); TT.punch(p, 3); TT.step(20); DBG.renderer.render(DBG.scene, DBG.camera); TT.vr(false); DBG.game.toTitle(); DBG.renderer.render(DBG.scene, DBG.camera); n.push(gl.geometries + '/' + gl.textures); } return n; })()''')
    check('nothing leaks over five rounds', len(set(r[1:])) == 1, r)
    print('errors:', errs[:10]); check('no errors', errs == [])
    print('ALL PASS' if ok else 'SOME FAILED')

SHEET = r"""
window.PV = async (old) => {
  const T = DBG.THREE, H0 = old ? await import('/tools/out/_old_hands.js') : null; let oldHands = null;
  if (H0) { const fake = { xr: { getController: () => new T.Group(), getHand: () => new T.Group() } }; oldHands = H0.createHands(fake, new T.Group()); }
  const sc = new T.Scene(); sc.background = new T.Color(0x55584c); sc.add(new T.HemisphereLight(0xb8baa8, 0x5b4c3f, 1.9)); const d = new T.DirectionalLight(0xd9dfc2, 2); d.position.set(0.4, 1, 0.6); sc.add(d);
  const wood = new T.MeshLambertMaterial({ color: 0x5c4a35, flatShading: true }), met = new T.MeshLambertMaterial({ color: 0x8b9184, flatShading: true }), brass = new T.MeshLambertMaterial({ color: 0xa8904a, flatShading: true });
  const box = (g, m, w, h, dd, x, y, z, rx = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, dd), m); b.position.set(x, y, z); b.rotation.x = rx; g.add(b); };
  // stand-in with the agreed handle and trigger (the revolver itself is gun.js)
  const gun = new T.Group(); box(gun, wood, 0.03, 0.1, 0.045, 0, -0.045, 0.026, -0.3); box(gun, met, 0.024, 0.04, 0.09, 0, 0.024, -0.03); box(gun, met, 0.014, 0.014, 0.13, 0, 0.034, -0.13); box(gun, met, 0.005, 0.018, 0.006, 0, -0.002, -0.014); box(gun, met, 0.008, 0.003, 0.04, 0, -0.018, -0.03); box(gun, met, 0.008, 0.02, 0.003, 0, -0.008, -0.05);
  const torch = new T.Group(); { const c = new T.Mesh(DBG.flash.body.geometry, DBG.flash.body.material); torch.add(c); }
  const bul = new T.Group(); { const c = new T.Mesh(new T.CylinderGeometry(0.0055, 0.0055, 0.022, 7), brass); c.rotation.x = Math.PI / 2; c.position.z = 0.006; bul.add(c); const n = new T.Mesh(new T.ConeGeometry(0.0055, 0.012, 7), met); n.rotation.x = -Math.PI / 2; n.position.z = -0.011; bul.add(n); }
  const cam = new T.PerspectiveCamera(30, 1, 0.01, 10), at = new T.Vector3(0, -0.02, 0.02);
  window.PVshow = (which, side, pose, view) => {
    const g = new T.Group(); sc.add(g); g.position.set(0, 1.3, 0); const held = { pistol: gun, pull: gun, torch, bullet: bul }[pose] || null; let h;
    if (which === 'old') { h = oldHands._build(side); g.add(h.root); if (pose === 'pistol') h.pose(0.1, 0, false, true); else if (pose === 'torch') h.pose(0, 0, false, true, true); else if (pose === 'fist') h.pose(1, 1, true); else if (pose === 'point') h.pose(0, 1, true); else h.pose(0, 0, false); }
    else { h = DBG.hands._build(side); g.add(h.root); if (pose === 'pull') h.drive(h.want({ hold: 'pistol', at, trigger: 1 }), 0); else if (held) h.snap(pose, at); else h.snap(pose); }
    if (held) { g.add(held); held.position.copy(at); }
    const s = side === 'left' ? -1 : 1, V = { eye: [-0.12 * s, 0.30, 0.36], thumb: [-0.44 * s, 0.10, -0.04], back: [0.46 * s, 0.08, 0.02], below: [-0.12 * s, -0.40, -0.02], front: [-0.10 * s, 0.05, -0.46] }[view];
    cam.position.set(V[0], 1.3 + V[1], V[2]); cam.lookAt(0.01 * s, 1.262, 0.03); DBG.renderer.render(sc, cam); sc.remove(g); if (held) held.removeFromParent();
  };
};"""
async def shots(pg):
    from PIL import Image, ImageDraw, ImageFont
    old = os.path.join(OUT, '_old_hands.js'); have = False
    try:
        src = subprocess.run(['git', '-C', ROOT, 'show', os.environ.get('BEFORE', 'db288da') + ':src/hands.js'], capture_output=True, text=True, check=True).stdout
        open(old, 'w').write(src.replace("'./psx.js'", "'/src/psx.js'")); have = True
    except Exception as e: print('no old hands:', e)
    W = 390; await pg.set_viewport_size({'width': W, 'height': W}); await pg.evaluate('DBG.renderer.setPixelRatio(1)'); await pg.evaluate(SHEET + f'; PV({str(have).lower()})')
    fp = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; font = ImageFont.truetype(fp, 20) if os.path.exists(fp) else ImageFont.load_default()
    tiles = []
    async def snap(label):
        f = os.path.join(OUT, '_t.png'); await pg.screenshot(path=f); tiles.append((label, Image.open(f).convert('RGB').copy()))
    def hand(which, side, pose, view, label): return ('hand', (which, side, pose, view), label)
    PLAY = r"""(() => { const T = DBG.THREE, g = DBG.game; window.VIEW = (pos, at, fov = 62) => { const c = window._c || (window._c = new T.PerspectiveCamera(fov, 1, 0.02, 60)); c.fov = fov; c.updateProjectionMatrix(); c.position.set(...pos); c.lookAt(new T.Vector3(...at)); DBG.scene.updateMatrixWorld(true); const X = DBG.renderer.xr, was = X.isPresenting; X.isPresenting = false; const lines = DBG.controllers.map((q) => { const l = q.userData.line, v = l.visible; l.visible = false; return [l, v]; }); DBG.renderer.render(DBG.scene, c); X.isPresenting = was; for (const [l, v] of lines) l.visible = v; };
      window.SEE = (p, fov) => { const e = DBG.camera.getWorldPosition(new T.Vector3()), h = TT.headAt(p); VIEW([e.x, e.y, e.z], [h.x, h.y - 0.22, h.z], fov); };
      window.WALK = (x, z) => { DBG.camera.parent.position.set(x, 0, z); }; TT.vr(true); return 1; })()"""
    H = 'hand'
    rows = [
        ('BEFORE', [hand('old', 'right', 'rest', 'eye', 'relaxed'), hand('old', 'right', 'point', 'back', 'pointing'), hand('old', 'right', 'pistol', 'thumb', 'pistol grip')]) if have else None,
        ('NOW', [hand('new', 'right', 'rest', 'eye', 'relaxed'), hand('new', 'right', 'point', 'back', 'pointing'), hand('new', 'right', 'pistol', 'thumb', 'pistol grip')]),
        ('OPEN HAND, FIST', [hand('new', 'right', 'open', 'back', 'open (to push)'), hand('new', 'left', 'open', 'thumb', 'left, palm'), hand('new', 'right', 'fist', 'thumb', 'fist')]),
        ('PISTOL', [hand('new', 'right', 'pistol', 'eye', "from your eye"), hand('new', 'right', 'pull', 'back', 'trigger pulled'), hand('new', 'right', 'pistol', 'below', 'from below')]),
        ('FLASHLIGHT, BULLET', [hand('new', 'left', 'torch', 'eye', 'flashlight, index free'), hand('new', 'left', 'torch', 'thumb', 'flashlight, side'), hand('new', 'right', 'bullet', 'thumb', 'bullet')]),
        ('PUSHING A PASSENGER', [
            ('js', PLAY + "; { const [p] = TT.cabin([{ spot: 2 }]); window.P = p; const st = TT.temper(p, false); WALK(-0.15, 0.55); TT.step(30); const o = p.inst.object.position; TT.line('right', new DBG.THREE.Vector3(o.x + 0.12, 1.32, o.z + 0.42), new DBG.THREE.Vector3(o.x + 0.06, 1.32, o.z + 0.2), 0.5); window.O = o.clone(); SEE(p); }", 'hand on the back'),
            ('js', "{ const c = TT.C.right.position; TT.step(26, () => { c.z -= 0.010; }); SEE(P); }", 'pushed: steps and leans'),
            ('js', "{ TT.park(); TT.step(45); SEE(P); }", 'looks round at you')]),
        ('HITTING', [
            ('js', "{ const [p] = TT.cabin([{ spot: 2 }]); window.P = p; const st = TT.temper(p, false); WALK(0.1, 0.35); TT.S.right.gamepad.buttons[1].value = 1; TT.S.right.gamepad.buttons[0].touched = true; st.face = 9; st.look = 9; TT.step(60); const o = p.inst.object.position, y = TT.headAt(p).y + 0.08; TT.line('right', new DBG.THREE.Vector3(o.x + 0.42, y, o.z + 0.2), new DBG.THREE.Vector3(o.x + 0.10, y, o.z + 0.02), 3.6); SEE(p, 58); }", 'a punch'),
            ('js', "{ TT.step(6); SEE(P, 58); }", 'the head snaps'),
            ('js', "{ TT.C.right.position.set(0.3, 0.9, 0.0); TT.step(26); SEE(P, 58); }", 'hands up')]),
        ('AGAIN AND AGAIN', [
            ('js', "{ TT.punch(P, 3.2, 'body'); TT.C.right.position.set(0.3, 0.9, 0); TT.step(60); SEE(P, 66); }", 'second hit: cowers'),
            ('js', "{ const [p] = TT.cabin([{ spot: 2, id: 'worker' }]); window.P = p; TT.temper(p, false); WALK(0.45, 0.6); TT.step(20); TT.punch(p, 6, 'body', 'right', 1); TT.C.right.position.set(0.3, 0.9, 0); TT.step(16); SEE(p, 72); }", 'very hard: stumbles'),
            ('js', "{ const [p] = TT.cabin([{ spot: 2, imp: true, floors: 1 }]); window.P = p; TT.temper(p, false); WALK(0.1, 0.35); TT.punch(p, 3.6, 'head'); TT.C.right.position.set(0.3, 0.9, 0); TT.step(150); SEE(p, 58); }", 'an impostor: just looks')]),
        ('AT THE OPEN DOOR', [
            ('js', "{ const g = DBG.game; g.start({ night: 1 }); TT.park(); TT.S.right.gamepad.buttons[1].value = 0; DBG.setup({ id: 'nurse', kind: 'human', t: 0.05 }); const v = g.visitor; for (let i = 0; i < 3000 && !(v.phase === 'wait' && g.state === 'open'); i++) TT.step(); WALK(0.1, -0.6); TT.step(3); window.Q = v; TT.line('right', new DBG.THREE.Vector3(v.x + 0.05, 1.35, -1.2), new DBG.THREE.Vector3(v.x + 0.05, 1.35, -1.58), 0.8); SEE(v, 58); }", 'a visitor'),
            ('js', "{ const c = TT.C.right.position; TT.step(22, () => { c.z -= 0.009; }); SEE(Q, 58); }", 'shoved back'),
            ('js', "{ const g = DBG.game; DBG.setup({ id: 'smiler', t: 0.05 }); TT.park(); WALK(0, 0.3); const v = g.visitor; for (let i = 0; i < 3000 && !(v.phase === 'wait' && g.state === 'open'); i++) TT.step(); WALK(0.1, -0.6); TT.step(3); TT.line('right', new DBG.THREE.Vector3(v.x + 0.05, 1.35, -1.2), new DBG.THREE.Vector3(v.x + 0.05, 1.35, -1.6), 0.8); TT.step(80); SEE(v, 58); }", 'a monster does not budge')]),
    ]
    rows = [r for r in rows if r]
    S = Image.new('RGB', (W * 3 + 20, (W + 36) * len(rows)), (16, 17, 13)); d = ImageDraw.Draw(S)
    for i, (title, items) in enumerate(rows):
        y = i * (W + 36); d.text((8, y + 6), title, fill=(230, 226, 208), font=font)
        for c, (kind, arg, label) in enumerate(items):
            if kind == 'hand': await pg.evaluate('(a) => PVshow(...a)', list(arg))
            else: await pg.evaluate(arg)
            await snap(label); x = c * (W + 10); S.paste(tiles[-1][1], (x, y + 36)); d.rectangle((x, y + 36 + W - 28, x + W, y + 36 + W), fill=(16, 17, 13)); d.text((x + 8, y + W + 10), label, fill=(242, 189, 106), font=font)
    S.save(os.path.join(OUT, 'hands_sheet.png')); print('sheet', os.path.join(OUT, 'hands_sheet.png'), S.size)
    for f in (old, os.path.join(OUT, '_t.png')):
        if os.path.exists(f): os.remove(f)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 600, 'height': 400})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG'); await pg.wait_for_timeout(1500)
        await pg.evaluate(HELP)
        if 'shots' in sys.argv[1:]: await shots(pg); print('errors:', errs[:10])
        else: await checks(pg, errs)
        await b.close()
if __name__ == '__main__': asyncio.run(main())
