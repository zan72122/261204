import * as THREE from 'three';
import { rng, tileNoise, fbm, clamp } from './util.js';
import { shape2D } from './shapes.js';
// Procedural textures (ported from the mockup renderer). No image files, no text.
const cache = {};
export function canvasTex(w, h, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h, c);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function pix(w, h, fn, { srgb = true } = {}) {
  return canvasTex(w, h, (g) => {
    const im = g.createImageData(w, h); const d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x / w, y / h, x, y); const i = (y * w + x) * 4; d[i] = clamp(c[0], 0, 255); d[i + 1] = clamp(c[1], 0, 255); d[i + 2] = clamp(c[2], 0, 255); d[i + 3] = c[3] ?? 255; }
    g.putImageData(im, 0, 0);
  }, { srgb });
}
function memo(k, f) { return cache[k] || (cache[k] = f()); }
const hex = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

export const TEX = {
  wood: () => memo('wood', () => {
    const n = tileNoise(11), r = rng(5); const rows = 10; const cols = []; for (let i = 0; i < rows; i++) cols.push({ off: r(), tone: [0.92 + r() * 0.16, r()] });
    return pix(1024, 1024, (u, v) => {
      const row = Math.floor(v * rows); const rv = v * rows - row; const R = cols[row];
      const segL = 0.5; const uu = (u + R.off) % 1; const seg = Math.floor(uu / segL); const su = (uu % segL) / segL; const tone = R.tone[0] * (seg % 2 ? 1.04 : 0.97);
      const grain = fbm(n, u * 1, v * rows * 0.25 + row * 0.37, 3, 4); const lines = 0.5 + 0.5 * Math.sin((rv * 7 + grain * 9 + row * 3.1) * 3.1);
      const k = tone * (0.9 + 0.12 * lines) * (0.94 + 0.12 * fbm(n, u * 4 + row, v * 4, 2, 8));
      let c = [201 * k, 150 * k, 102 * k];
      const gap = Math.min(rv, 1 - rv) * rows * 1024 / 10; if (gap < 1.2) c = c.map(x => x * 0.55);
      const eg = Math.min(su, 1 - su) * segL * 1024; if (eg < 1.0) c = c.map(x => x * 0.6);
      return c;
    });
  }),
  wall: () => memo('wall', () => { const n = tileNoise(21); const b = hex('#f3e9da'); return pix(512, 512, (u, v) => { const s = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 16); const k = 0.97 + 0.03 * s * 0.6 + 0.04 * (fbm(n, u, v, 3, 16) - 0.5); return [b[0] * k, b[1] * k, b[2] * k]; }); }),
  fabric: () => memo('fabric', () => { const n = tileNoise(31); return pix(256, 256, (u, v, x, y) => { const w = ((x + y) % 2 ? 1 : 0.96) * (0.96 + 0.08 * fbm(n, u, v, 3, 32)); return [255 * w, 255 * w, 255 * w]; }); }),
  grass: () => memo('grass', () => { const n = tileNoise(61); return pix(512, 512, (u, v) => { const k = 0.75 + 0.35 * fbm(n, u, v, 4, 8) + 0.12 * (n(u * 256, v * 256, 256) - 0.5); const y = 0.85 + 0.3 * fbm(n, u + 0.3, v, 3, 4); return [96 * k * y, 168 * k, 74 * k]; }); }),
  leaves: () => memo('leaves', () => { const r = rng(3); return canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#4f9a4a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, a = r() * 6.28; const l = 8 + r() * 10; const t = r(); g.fillStyle = `hsl(${95 + t * 40},${45 + r() * 20}%,${28 + r() * 28}%)`; g.beginPath(); g.ellipse(x, y, l, l * 0.45, a, 0, 6.28); g.fill(); } }); }),
  rug: () => memo('rug', () => { const n = tileNoise(81); const ring = ['#efe3cf', '#e7b9a3', '#efe3cf', '#b9cfa9', '#efe3cf', '#f1cf86', '#efe3cf', '#9fc3d6', '#efe3cf'].map(hex); return pix(768, 768, (u, v) => { const dx = u - 0.5, dy = v - 0.5; const rr = Math.sqrt(dx * dx + dy * dy) * 2; const idx = Math.min(ring.length - 1, Math.floor(rr * ring.length * 0.98)); const c = ring[idx]; const fz = 0.9 + 0.18 * fbm(n, u, v, 3, 64); return [c[0] * fz, c[1] * fz, c[2] * fz]; }); }),
  futon: () => memo('futon', () => {
    const r = rng(8); return canvasTex(1024, 1024, (g, w, h) => {
      const cols = ['#f6a6b2', '#fbd3c8', '#f4c27a', '#f6a6b2', '#fde7d8', '#f08a9a']; const N = 6;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        g.fillStyle = cols[(i * 7 + j * 3) % cols.length]; g.fillRect(i * w / N, j * h / N, w / N + 1, h / N + 1); g.fillStyle = 'rgba(255,255,255,0.85)';
        for (let k = 0; k < 4; k++) { const cx = i * w / N + r() * w / N, cy = j * h / N + r() * h / N; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(cx + Math.cos(p * 1.256) * 7, cy + Math.sin(p * 1.256) * 7, 5, 0, 6.28); g.fill(); } g.fillStyle = 'rgba(255,210,90,0.95)'; g.beginPath(); g.arc(cx, cy, 4, 0, 6.28); g.fill(); g.fillStyle = 'rgba(255,255,255,0.85)'; }
      }
      g.strokeStyle = 'rgba(120,60,60,0.25)'; g.lineWidth = 3; g.setLineDash([10, 8]); for (let i = 0; i <= N; i++) { g.beginPath(); g.moveTo(i * w / N, 0); g.lineTo(i * w / N, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / N); g.lineTo(w, i * h / N); g.stroke(); }
    });
  }),
  catFur: () => memo('catfur', () => {
    const n = tileNoise(91); const base = hex('#f4a557'), dark = hex('#d9772f'), belly = hex('#fff2e2');
    return pix(512, 256, (u, v) => {
      const back = Math.max(0, Math.cos((u - 0.75) * Math.PI * 2)); const s = Math.sin(v * Math.PI * 2 * 7 + (fbm(n, u, v, 3, 4) - 0.5) * 5); const stripe = Math.max(0, s) ** 3 * smooth(0.15, 0.55, back);
      const bellyK = Math.max(0, Math.cos((u - 0.25) * Math.PI * 2)); const bk = smooth(0.55, 0.85, bellyK);
      let c = base.map((x, i) => x + (dark[i] - x) * stripe * 0.85); c = c.map((x, i) => x + (belly[i] - x) * bk); const fz = 0.95 + 0.1 * fbm(n, u, v, 2, 64); return c.map(x => x * fz);
    });
  }),
  catTail: () => memo('cattail', () => { const base = hex('#f4a557'), dark = hex('#d9772f'); return pix(256, 32, (u) => { const s = Math.sin(u * Math.PI * 2 * 6); const stripe = Math.max(0, s) ** 3; return base.map((x, i) => x + (dark[i] - x) * stripe * 0.8); }); }),
  catHead: () => memo('cathead', () => {
    const base = hex('#f4a557'), dark = hex('#d9772f');
    return pix(512, 256, (u, v) => {
      let k = 0; const du = Math.abs(u - 0.25); if (v < 0.34 && du < 0.07) { const s = Math.sin((u - 0.25) * Math.PI * 2 * 36); k = Math.max(0, s) ** 2 * smooth(0.34, 0.12, v); }
      const side = Math.min(Math.abs(u - 0.02), Math.abs(u - 0.48)); if (v > 0.35 && v < 0.55 && side < 0.08) k = Math.max(k, 0.7 * Math.max(0, Math.sin(v * Math.PI * 2 * 10)) ** 2);
      return base.map((x, i) => x + (dark[i] - x) * k * 0.85);
    });
  }),
  rainbow: () => memo('rainbow', () => canvasTex(1024, 64, (g, w, h) => { const cols = ['#ff5a7a', '#ffa03a', '#ffd93d', '#5fd36a', '#3da5ff', '#9b6bff']; const N = 48; for (let i = 0; i < N; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); const x = i * w / N; g.moveTo(x, 0); g.lineTo(x + w / N, 0); g.lineTo(x + w / N + w / N * 0.8, h); g.lineTo(x + w / N * 0.8, h); g.closePath(); g.fill(); g.beginPath(); g.moveTo(x - w, 0); g.lineTo(x - w + w / N, 0); g.lineTo(x - w + w / N * 1.8, h); g.lineTo(x - w + w / N * 0.8, h); g.fill(); } })),
  blob: () => memo('blob', () => radialGlow('rgba(0,0,0,0.55)', 'rgba(0,0,0,0)')),
  glow: () => memo('glow', () => radialGlow()),
  softGlow: () => memo('softglow', () => canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })),
};

// TV screen: sleeping (dark, sleepy face) or awake (sky, sun, clouds, smiling face). Redrawn for animation.
export function drawTV(g, w, h, awake, t = 0, blink = 0, k = 1) {
  if (!awake) {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1c2028'); gr.addColorStop(1, '#11141a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#4a5160'; g.lineWidth = 16 * k; g.lineCap = 'round';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 170 * k, h * 0.42, 70 * k, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
    g.beginPath(); g.arc(w / 2, h * 0.66, 26 * k, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); return;
  }
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#5cc6ff'); sky.addColorStop(1, '#bdf0ff'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  const sx = w * 0.85, sy = h * 0.2 + Math.sin(t * 1.3) * 6 * k;
  g.fillStyle = '#ffe066'; g.beginPath(); g.arc(sx, sy, 60 * k, 0, 6.28); g.fill(); g.strokeStyle = '#ffe066'; g.lineWidth = 10 * k; g.lineCap = 'round';
  for (let i = 0; i < 10; i++) { const a = i * 0.628 + t * 0.6; g.beginPath(); g.moveTo(sx + Math.cos(a) * 80 * k, sy + Math.sin(a) * 80 * k); g.lineTo(sx + Math.cos(a) * 105 * k, sy + Math.sin(a) * 105 * k); g.stroke(); }
  g.fillStyle = '#fff';
  for (const [x0, y, s, sp] of [[150, 110, 1, 18], [420, 70, 0.8, 11], [760, 150, 0.7, 14]]) { const x = ((x0 * k + t * sp * k) % (w + 300 * k)) - 100 * k; const S = s * k; g.beginPath(); g.arc(x, y * k, 40 * S, 0, 6.28); g.arc(x + 45 * S, y * k - 15 * S, 48 * S, 0, 6.28); g.arc(x + 95 * S, y * k, 38 * S, 0, 6.28); g.fill(); }
  g.fillStyle = '#6fd36f'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.25, h * 0.62, w * 0.55, h * 0.86); g.quadraticCurveTo(w * 0.8, h * 0.66, w, h * 0.8); g.lineTo(w, h); g.fill();
  g.fillStyle = '#4fbf5a'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * 0.4, h * 0.78, w, h * 0.95); g.lineTo(w, h); g.fill();
  // flowers bobbing on the hill
  const fc = ['#ff7aa0', '#ffd23f', '#9b6bff', '#ff8a3d'];
  for (let i = 0; i < 6; i++) { const x = (80 + i * 170) * k, y = h * 0.9 - Math.sin(i * 1.7) * 20 * k + Math.sin(t * 3 + i) * 4 * k; g.fillStyle = fc[i % 4]; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.256) * 12 * k, y + Math.sin(p * 1.256) * 12 * k, 9 * k, 0, 6.28); g.fill(); } g.fillStyle = '#fff6c0'; g.beginPath(); g.arc(x, y, 7 * k, 0, 6.28); g.fill(); }
  // face
  const ey = h * 0.42, bob = Math.sin(t * 2.2) * 5 * k;
  g.fillStyle = '#2b211e';
  for (const s of [-1, 1]) { g.save(); g.translate(w / 2 + s * 170 * k, ey + bob); g.scale(1, Math.max(0.08, 1 - blink)); g.beginPath(); g.ellipse(0, 0, 46 * k, 58 * k, 0, 0, 6.28); g.fill(); g.restore(); }
  if (blink < 0.5) { g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 170 * k - 14 * k, ey + bob - 20 * k, 16 * k, 0, 6.28); g.fill(); g.beginPath(); g.arc(w / 2 + s * 170 * k + 14 * k, ey + bob + 16 * k, 7 * k, 0, 6.28); g.fill(); } }
  g.strokeStyle = '#2b211e'; g.lineWidth = 14 * k; g.lineCap = 'round'; g.beginPath(); g.arc(w / 2, h * 0.58 + bob, 60 * k, Math.PI * 0.15, Math.PI * 0.85); g.stroke();
  g.fillStyle = 'rgba(255,120,150,0.55)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + s * 280 * k, h * 0.58 + bob, 50 * k, 26 * k, 0, 0, 6.28); g.fill(); }
}
export function radialGlow(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') { return canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); }
// a soft glowing silhouette of a plug shape (used as a hint badge next to outlets)
export function shapeBadge(kind, col) {
  return memo('badge-' + kind, () => canvasTex(256, 256, (g, w, h) => {
    const sh = shape2D(kind, 1); const pts = sh.getPoints(48);
    const draw = (s, fill, blur) => { g.save(); g.translate(w / 2, h / 2); g.scale(s, -s); g.shadowColor = fill; g.shadowBlur = blur; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.fillStyle = fill; g.fill(); g.restore(); };
    draw(78, col, 40); draw(78, col, 0); draw(52, '#ffffff', 0); draw(40, col, 0);
  }));
}
