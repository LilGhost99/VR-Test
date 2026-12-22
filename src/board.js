// The board of records in the courtyard: a list of the best nights, one tab per night, and three letters to sign with.
// Everything on it can be touched with a finger, pointed at (trigger), clicked or tapped.
import * as THREE from 'three';
import { canvasTex } from './psx.js';
import { pixelText, pixelTextWidth } from './cabin/panel.js';
import { records } from './records.js';
import { tr } from './platform.js';

export const BW = 208, BH = 176, WIDE = 1.95, HIGH = WIDE * BH / BW; // pixels, metres
const ROWS = 7, Y0 = 50, DY = 11;
const C = { bg: '#1d2620', line: '#3c4a3e', head: '#f0b84a', text: '#d9d3b6', dim: '#8d927c', mine: '#ffe08a', gold: '#f3c95a', silver: '#c9cfc8', bronze: '#cc8a55', friend: '#7fc6d6', btn: '#33453a', btnOn: '#c9782a' };

export function createBoard({ onPress = () => {} } = {}) {
  const tex = canvasTex(BW, BH, () => {}); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.userData.shared = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, HIGH), new THREE.MeshBasicMaterial({ map: tex, fog: false })); mesh.name = 'records'; mesh.geometry.userData.shared = true;
  let tab = 0, hot = [], over = null, t = 0, blink = true, cool = 0;
  const tabs = () => [0, ...records.nights()];
  function draw() {
    const g = tex.image.getContext('2d'), R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, T = (s, x, y, c, o) => pixelText(g, String(s), x, y, c, o); hot = [];
    R(C.bg, 0, 0, BW, BH); R('#222d25', 3, 3, BW - 6, BH - 6); for (let i = 0; i < 40; i++) R(i % 2 ? '#1f2922' : '#263229', (i * 53) % (BW - 12) + 4, (i * 37) % (BH - 10) + 4, 5, 1);
    T(tr('BEST NIGHTS', 'MEJORES NOCHES'), BW / 2, 8, C.head, { align: 'center', scale: 2, shadow: '#5a2c10' });
    const mine = records.last, L = records.list(tab), name = tab ? tr(`NIGHT ${tab}`, `NOCHE ${tab}`) : tr('ALL NIGHTS', 'TODAS');
    const key = (id, x, y, w, h, paint) => { R(over === id ? C.btnOn : C.btn, x, y, w, h); R('rgba(0,0,0,0.35)', x, y + h - 1, w, 1); paint(x + w / 2, y + h / 2); hot.push({ id, x: x - 2, y: y - 2, w: w + 4, h: h + 4 }); };
    const tri = (d) => (x, y) => { for (let i = 0; i < 4; i++) { if (d === 'l') R(C.text, x - 2 + i, y - i, 1, i * 2 + 1); else if (d === 'r') R(C.text, x + 2 - i, y - i, 1, i * 2 + 1); else if (d === 'u') R(C.text, x - i, y - 2 + i, i * 2 + 1, 1); else R(C.text, x - i, y + 2 - i, i * 2 + 1, 1); } };
    if (tabs().length > 1) { key('prev', 46, 26, 16, 12, tri('l')); key('next', BW - 62, 26, 16, 12, tri('r')); } T(name, BW / 2, 29, C.text, { align: 'center' });
    R(C.line, 8, 42, BW - 16, 1);
    // the first ones, and the run just played wherever it came in
    const at = mine ? L.findIndex((e) => e.id === mine.id) : -1, show = L.slice(0, ROWS).map((e, i) => [e, i]); if (at >= ROWS) show[ROWS - 1] = [L[at], at];
    show.forEach(([e, i], r) => {
      const y = Y0 - 3 + r * DY, me = mine && e.id === mine.id, c = me ? (blink ? C.mine : '#b98a35') : e.r ? C.friend : i === 0 ? C.gold : i === 1 ? C.silver : i === 2 ? C.bronze : C.text;
      if (me) R('rgba(240,184,74,0.16)', 6, y - 2, BW - 12, DY);
      T(i + 1, 24, y, c, { align: 'right' }); T(e.w, 34, y, c); T(e.r ? tr('FRIEND', 'AMIGO') : tr('NIGHT', 'NOCHE'), 64, y + 1, C.dim, { font: '3x5' }); if (!e.r) T(e.n, 87, y, c); T(e.g === '-' ? '' : e.g, 112, y, c); T(e.p, BW - 12, y, c, { align: 'right' });
      const x0 = 124, x1 = BW - 16 - pixelTextWidth(String(e.p)); for (let x = x0; x < x1; x += 4) R(C.line, x, y + 6, 1, 1);
    });
    if (!L.length) { T(tr('NOBODY YET', 'AUN NO HAY NADIE'), BW / 2, 74, C.dim, { align: 'center' }); T(tr('SURVIVE A NIGHT', 'SOBREVIVE UNA NOCHE'), BW / 2, 88, C.dim, { align: 'center' }); }
    // ---- sign it
    R(C.line, 8, 126, BW - 16, 1); T(mine ? tr('SIGN IT', 'FIRMA AQUI') : tr('YOUR NAME', 'TU NOMBRE'), 14, 141, mine ? C.head : C.dim); if (mine) T(`${mine.p} ${tr('POINTS', 'PUNTOS')}`, 14, 153, C.text);
    records.name.split('').forEach((l, i) => { const x = 104 + i * 32; key('u' + i, x, 129, 24, 11, tri('u')); R('#11160f', x, 141, 24, 19); T(l, x + 7, 144, C.mine, { scale: 2 }); key('d' + i, x, 161, 24, 11, tri('d')); });
    if (B.share && records.last) key('share', 12, 162, 84, 11, (x, y) => T(tr('CHALLENGE A FRIEND', 'RETAR A UN AMIGO'), x, y - 2, C.friend, { font: '3x5', align: 'center' }));
    tex.needsUpdate = true;
  }
  const v = new THREE.Vector3(), zone = (px, py) => hot.find((h) => px >= h.x && px < h.x + h.w && py >= h.y && py < h.y + h.h) || null;
  function press(id) { if (id === 'share') { onPress(id, mesh.getWorldPosition(v)); if (B.share) B.share(); return true; } if (id === 'prev' || id === 'next') { const l = tabs(); tab = l[(Math.max(0, l.indexOf(tab)) + (id === 'next' ? 1 : l.length - 1)) % l.length]; } else records.turn(Number(id[1]), id[0] === 'u' ? 1 : -1); onPress(id, mesh.getWorldPosition(v)); draw(); return true; }
  const under = (ray, far = 5) => { const h = ray.intersectObject(mesh, false)[0]; return h && h.distance < far && h.uv ? zone(h.uv.x * BW, (1 - h.uv.y) * BH) : null; };
  const B = {
    /** Set by the game: sends the link of the last night (or null). */
    share: null, mesh, draw, press, get hot() { return hot; }, get tab() { return tab; },
    /** The end of a night: this run is on it. */
    refresh() { const m = records.last; tab = 0; if (m && records.list(0).findIndex((e) => e.id === m.id) >= ROWS) tab = m.n; draw(); },
    select(ray) { const z = under(ray); return z ? press(z.id) : false; },
    hover(ray) { const z = ray && under(ray), id = z ? z.id : null; if (id !== over) { over = id; draw(); } return !!z; },
    /** A fingertip (world). */
    poke(p) { if (cool > 0) return false; mesh.worldToLocal(v.copy(p)); if (Math.abs(v.z) > 0.035) return false; const z = zone((v.x / WIDE + 0.5) * BW, (0.5 - v.y / HIGH) * BH); if (!z) return false; cool = 0.28; return press(z.id); },
    /** World position of the middle of a key (tests). */
    at(id) { const h = hot.find((q) => q.id === id); return h && mesh.localToWorld(new THREE.Vector3(((h.x + h.w / 2) / BW - 0.5) * WIDE, (0.5 - (h.y + h.h / 2) / BH) * HIGH, 0)); },
    update(dt) { cool -= dt; t += dt; const b = t % 1 < 0.65; if (b !== blink) { blink = b; if (records.last) draw(); } },
  };
  draw(); return B;
}
