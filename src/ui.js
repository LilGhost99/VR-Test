// Canvas-text panels that work inside VR.
import * as THREE from 'three';

export function makeTextPanel(width = 1.2, height = 0.7, pxPerM = 420) {
  const c = document.createElement('canvas');
  c.width = Math.round(width * pxPerM); c.height = Math.round(height * pxPerM);
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
  m.renderOrder = 999;
  const panel = {
    mesh: m, canvas: c, ctx: g,
    /** lines: [{text, size(px), color, gap}] */
    set(lines, { bg = 'rgba(0,0,0,0.82)', border = '#5a1010' } = {}) {
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
      if (border) { g.strokeStyle = border; g.lineWidth = 6; g.strokeRect(3, 3, c.width - 6, c.height - 6); }
      let total = 0;
      for (const l of lines) total += (l.size || 32) * 1.25 + (l.gap || 0);
      let y = (c.height - total) / 2;
      g.textAlign = 'center'; g.textBaseline = 'top';
      for (const l of lines) {
        const s = l.size || 32;
        let fs = s;
        g.font = `${l.bold === false ? '' : 'bold '}${fs}px "Courier New", monospace`;
        while (g.measureText(l.text).width > c.width * 0.93 && fs > 10) { fs -= 1; g.font = `${l.bold === false ? '' : 'bold '}${fs}px "Courier New", monospace`; }
        g.fillStyle = l.color || '#ddd';
        g.fillText(l.text, c.width / 2, y);
        y += s * 1.25 + (l.gap || 0);
      }
      tex.needsUpdate = true;
    },
  };
  return panel;
}
