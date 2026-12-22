"""Noises in the dark: every one makes sound and none clips; they come only while the power is out, a few seconds apart; the far ones only with the doors open."""
import os, asyncio
from playwright.async_api import async_playwright
PORT = os.environ.get('PORT', '8123')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': 480, 'height': 400}); errs = []; bad = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://localhost:{PORT}/index.html?debug&still'); await pg.wait_for_function('window.DBG')
        def check(n, c, i=''):
            print('PASS' if c else 'FAIL', n, i); bad.append(n) if not c else None
        r = await pg.evaluate('''() => { const d = DBG.darkness, o = {}; const run = (dark, open, s) => { d.reset(); d.log.length = 0; for (let i = 0; i < 60 * s; i++) d.update(1 / 60, dark, open, false, -5); return d.log.slice(); };
          o.lit = run(false, true, 60).length; o.shut = [...new Set(run(true, false, 120))]; const l = run(true, true, 120); o.open = [...new Set(l)]; o.twice = l.some((k, i) => i && l[i - 1] === k); d.reset(); o.gone = !d.eyes.visible;
          d.log.length = 0; let n = 0; for (let i = 0; i < 60 * 120; i++) { const k = d.log.length; d.update(1 / 60, true, true, false, -5); if (d.log.length > k || i === 0) n++; } o.n = n; d.reset(); return o; }''')
        check('only in the dark; doors shut: nothing from the hall; never the same twice running', r['lit'] == 0 and not set(r['shut']) & {'run', 'child', 'drag', 'hum'} and len(r['open']) == 11 and not r['twice'] and r['gone'] and 32 < r['n'] < 80, r)
        r = await pg.evaluate('''async () => { const { audio } = await import('./src/audio.js'), { DARK_NOISES: S } = await import('./src/dark.js'); audio.init(); await audio.ctx.resume(); for (const k of ['humGain', 'droneGain', 'presGain']) if (audio[k]) audio[k].disconnect(); const c = audio.ctx, an = c.createAnalyser(); an.fftSize = 32768; audio.master.connect(an);
          const buf = new Float32Array(32768), wait = (ms) => new Promise((r) => setTimeout(r, ms)), peak = () => { an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); return m; }; const later = audio.later; audio.later = (f, ms) => setTimeout(f, ms);
          await wait(900); const o = { _quiet: peak() }; for (const k in S) { (S[k].play || S[k])(); let m = 0; for (let i = 0; i < 5; i++) { await wait(500); m = Math.max(m, peak()); } o[k] = +m.toFixed(3); await wait(900); } audio.later = later; return o; }''')
        q = r.pop('_quiet'); check('every noise can be heard and none clips', all(q + .07 < v < .5 for v in r.values()), {'quiet': round(q, 3), **r})
        check('no errors', not errs, errs); print('FAIL: ' + str(bad) if bad else 'ALL PASS'); await b.close()
asyncio.run(main())
