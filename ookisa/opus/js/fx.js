// 粒子の効果（土けむり・しぶき・波紋・きらきら・湯気・あわ・ほこり・かけら・ハート）
import { mkCanvas, ctx2 } from './assets.js';

const soft = new Map();
function softDot(col) {
  if (soft.has(col)) return soft.get(col);
  const c = mkCanvas(64, 64), g = ctx2(c);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${col},1)`); gr.addColorStop(0.45, `rgba(${col},0.55)`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  soft.set(col, c); return c;
}
let star4 = null;
function starSprite() {
  if (star4) return star4;
  const c = mkCanvas(64, 64), g = ctx2(c);
  g.translate(32, 32);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32);
  gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.2, 'rgba(255,220,120,0.8)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 6 : 32; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill();
  star4 = c; return c;
}
let drop = null;
function dropSprite() {
  if (drop) return drop;
  const c = mkCanvas(32, 32), g = ctx2(c);
  const gr = g.createRadialGradient(12, 11, 1, 16, 16, 15);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.3, 'rgba(200,232,250,0.7)');
  gr.addColorStop(0.85, 'rgba(120,180,220,0.5)'); gr.addColorStop(1, 'rgba(120,180,220,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  drop = c; return c;
}

export class FX {
  constructor() { this.ps = []; }
  clear() { this.ps.length = 0; }
  add(p) { if (this.ps.length < 1600) this.ps.push(Object.assign({ t: 0, life: 1, vx: 0, vy: 0, vz: 0, z: 0, g: 0, drag: 0 }, p)); }
  // 土けむり（size: 広がりの大きさ m）
  dust(x, y, z, size, n = 12, col = '170,150,120') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.add({ k: 'dust', x: x + (Math.random() - 0.5) * size, y: y + Math.random() * size * 0.2, z: z + (Math.random() - 0.5) * size * 0.5,
        vx: Math.cos(a) * size * (0.3 + Math.random() * 0.8), vy: size * (0.1 + Math.random() * 0.4), vz: Math.sin(a) * size * 0.3,
        r0: size * 0.15, r1: size * (0.5 + Math.random() * 0.5), life: 1.4 + Math.random() * 1.2, col, a0: 0.5, drag: 1.6 });
    }
  }
  splash(x, y, z, size, n = 24, gs = 9.8) {
    for (let i = 0; i < n; i++) {
      const a = (Math.random() - 0.5) * Math.PI * 0.9;
      const sp = size * (1.5 + Math.random() * 2.5);
      this.add({ k: 'drop', x, y, z: z + (Math.random() - 0.5) * size * 0.4, vx: Math.sin(a) * sp, vy: Math.cos(a) * sp * (0.8 + Math.random() * 0.6),
        vz: (Math.random() - 0.5) * sp * 0.4, g: gs, r0: size * (0.025 + Math.random() * 0.04), life: 3, hitFloor: true });
    }
    this.ripple(x, z, size * 0.3, size * 2.2);
  }
  ripple(x, z, r0, r1, life = 1.4) { this.add({ k: 'ripple', x, y: 0, z, r0, r1, life }); }
  sparkle(x, y, z, size, n = 8) {
    for (let i = 0; i < n; i++) this.add({ k: 'spark', x: x + (Math.random() - 0.5) * size, y: y + (Math.random() - 0.5) * size, z,
      vy: size * 0.2, r0: size * (0.06 + Math.random() * 0.1), life: 0.6 + Math.random() * 0.8, delay: Math.random() * 0.3 });
  }
  steam(x, y, z, size, n = 3) {
    for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + (Math.random() - 0.5) * size * 0.4, y, z, vx: (Math.random() - 0.5) * size * 0.6,
      vy: size * (1 + Math.random()), r0: size * 0.1, r1: size * 0.45, life: 0.9, col: '255,255,255', a0: 0.7, drag: 1.2, delay: i * 0.12 });
  }
  angry(x, y, z, size) {
    // おこった湯気（左右にぷしゅっ）
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) this.add({ k: 'dust', x: x + s * size * 0.15, y, z, vx: s * size * (1.2 + Math.random() * 0.8),
      vy: size * (0.8 + Math.random() * 0.6), r0: size * 0.06, r1: size * 0.28, life: 0.7, col: '255,250,250', a0: 0.85, drag: 2.5, delay: i * 0.06 });
  }
  bubbles(x, y, z, size, n = 6) {
    for (let i = 0; i < n; i++) this.add({ k: 'bubble', x: x + (Math.random() - 0.5) * size, y, z, vy: size * (0.4 + Math.random() * 0.6),
      vx: (Math.random() - 0.5) * size * 0.2, r0: size * (0.02 + Math.random() * 0.04), life: 2 + Math.random() * 2, wob: Math.random() * 6 });
  }
  motes(cx, cy, w, h, n = 40) {
    for (let i = 0; i < n; i++) this.add({ k: 'mote', x: cx + (Math.random() - 0.5) * w, y: cy + (Math.random() - 0.5) * h, z: (Math.random() - 0.5) * w * 0.3,
      vx: (Math.random() - 0.5) * w * 0.01, vy: (Math.random() - 0.5) * h * 0.01, r0: Math.max(w, h) * (0.0015 + Math.random() * 0.002), life: 8 + Math.random() * 6, loop: true, wob: Math.random() * 6 });
  }
  chips(x, y, z, size, col, n = 10, gs = 9.8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      this.add({ k: 'chip', x, y, z, vx: Math.cos(a) * size * (1 + Math.random() * 2), vy: Math.sin(a) * size * (1.5 + Math.random() * 2), g: gs,
        r0: size * (0.04 + Math.random() * 0.06), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, life: 2.5, col, hitFloor: true, bounce: 0.3 });
    }
  }
  hearts(x, y, z, size, n = 4) {
    for (let i = 0; i < n; i++) this.add({ k: 'heart', x: x + (Math.random() - 0.5) * size, y, z, vy: size * (0.5 + Math.random() * 0.4),
      vx: (Math.random() - 0.5) * size * 0.4, r0: size * (0.08 + Math.random() * 0.05), life: 1.6, delay: i * 0.2 });
  }
  zzz(x, y, z, size) { this.add({ k: 'bubble', x, y, z, vy: size * 0.4, vx: size * 0.1, r0: size * 0.05, life: 2.2, wob: 0, col: 'sleep' }); }

  update(dt) {
    const ps = this.ps;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      if (p.t >= p.life) {
        if (p.loop) { p.t = 0; } else { ps.splice(i, 1); continue; }
      }
      if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.vr) p.rot += p.vr * dt;
      if (p.k === 'bubble' && p.wob != null) p.x += Math.sin(p.t * 5 + p.wob) * p.r0 * 0.6 * dt * 10;
      if (p.hitFloor && p.y < 0) {
        if (p.k === 'drop') {
          if (Math.random() < 0.35) this.ripple(p.x, p.z, p.r0 * 2, p.r0 * 14, 0.8);
          ps.splice(i, 1); continue;
        }
        if (p.bounce) { p.y = 0; p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vr *= 0.5; if (Math.abs(p.vy) < 0.05) p.bounce = 0; }
        else { p.y = 0; p.vy = 0; p.vx *= 0.9; }
      }
    }
  }
  draw(g, R, under) {
    const cam = R.cam;
    for (const p of this.ps) {
      if (p.delay > 0) continue;
      if ((p.k === 'ripple') !== !!under) continue;
      const f = p.t / p.life;
      const k = cam.k(p.z || 0) * cam.s;
      const X = cam.X(p.x, p.z || 0), Y = cam.Y(p.y, p.z || 0);
      switch (p.k) {
        case 'dust': {
          const r = (p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - f, 2))) * k;
          if (r < 0.5) break;
          g.globalAlpha = p.a0 * (1 - f) * Math.min(1, p.t * 6);
          g.drawImage(softDot(p.col), X - r, Y - r, r * 2, r * 2);
          break;
        }
        case 'drop': {
          const r = Math.max(0.8, p.r0 * k);
          g.globalAlpha = 0.85;
          g.drawImage(dropSprite(), X - r, Y - r * 1.15, r * 2, r * 2.3);
          break;
        }
        case 'ripple': {
          const r = (p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - f, 2))) * k;
          const dYdz = cam.eyeY * cam.s * cam.D / Math.pow(cam.D + (p.z || 0), 2);
          const ry = Math.max(0.5, Math.min(r * 0.6, (p.r0 + (p.r1 - p.r0) * f) * dYdz));
          g.globalAlpha = 0.5 * (1 - f);
          g.strokeStyle = 'rgba(230,245,255,1)'; g.lineWidth = Math.max(1, r * 0.04);
          g.beginPath(); g.ellipse(X, cam.Y(0, p.z || 0), Math.max(0.5, r), ry, 0, 0, Math.PI * 2); g.stroke();
          break;
        }
        case 'spark': {
          const r = p.r0 * k * (0.5 + Math.sin(f * Math.PI) * 0.8);
          if (r < 0.5) break;
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = Math.sin(f * Math.PI);
          g.drawImage(starSprite(), X - r, Y - r, r * 2, r * 2);
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case 'bubble': {
          const r = Math.max(1, p.r0 * k);
          g.globalAlpha = 0.6 * (1 - f) * Math.min(1, p.t * 4);
          g.strokeStyle = p.col === 'sleep' ? 'rgba(220,230,255,1)' : 'rgba(220,245,255,1)';
          g.lineWidth = Math.max(1, r * 0.15);
          g.beginPath(); g.arc(X, Y, r, 0, Math.PI * 2); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(X - r * 0.35, Y - r * 0.35, r * 0.2, 0, Math.PI * 2); g.fill();
          break;
        }
        case 'mote': {
          const r = Math.max(0.6, p.r0 * k);
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = 0.35 * Math.sin(f * Math.PI);
          g.drawImage(softDot('255,240,210'), X - r * 2, Y - r * 2, r * 4, r * 4);
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case 'chip': {
          const r = Math.max(0.8, p.r0 * k);
          g.globalAlpha = Math.min(1, (1 - f) * 3);
          g.save(); g.translate(X, Y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-r, -r * 0.7, r * 2, r * 1.4); g.restore();
          break;
        }
        case 'heart': {
          const r = Math.max(1, p.r0 * k);
          g.globalAlpha = Math.sin(f * Math.PI);
          g.fillStyle = '#ff6b8a';
          g.beginPath(); g.moveTo(X, Y + r * 0.9);
          g.bezierCurveTo(X - r * 1.6, Y - r * 0.2, X - r * 0.6, Y - r * 1.4, X, Y - r * 0.5);
          g.bezierCurveTo(X + r * 0.6, Y - r * 1.4, X + r * 1.6, Y - r * 0.2, X, Y + r * 0.9);
          g.fill();
          break;
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
