// つぶ（しぶき・湯気・あわ・ハート・ほこり・けむり・ほのお・きらきら）と、記号（！・あせ・ぐるぐる星）
import { V } from './view.js';
import { TAU, clamp, rng } from './util.js';

const R = rng(7);
export const rand = (a = 0, b = 1) => a + (b - a) * R();

export const FX = {
  list: [],
  clear() { this.list.length = 0; },
  add(p) {
    const q = Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, r: 0.01, life: 1, age: 0, drag: 0, grow: 0, a: 1, rot: 0, spin: 0, floor: -1e9 }, p);
    this.list.push(q);
    if (this.list.length > 900) this.list.splice(0, this.list.length - 900);
    return q;
  },
  // ---- よく使う出し方 ----
  splash(x, y, size, n = 24, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + rand(-1.1, 1.1) * (o.spread ?? 1);
      const sp = Math.sqrt(9.8 * size * 1.6) * rand(0.45, 1.25) * (o.pow ?? 1);
      this.add({ k: 'drop', x: x + rand(-0.3, 0.3) * size, y, vx: Math.cos(a) * sp + (o.vx ?? 0), vy: Math.sin(a) * sp, g: 9.8, r: size * rand(0.025, 0.06), life: rand(0.8, 1.6), floor: o.floor ?? 0, col: o.col });
    }
    for (let i = 0; i < 3; i++) this.add({ k: 'ring', x, y: y, r: size * 0.3, grow: size * rand(1.2, 2), life: rand(0.8, 1.4), a: 0.7 });
  },
  drops(x, y, size, n, vx = 0, vy = 0, o = {}) {
    for (let i = 0; i < n; i++) this.add({ k: 'drop', x: x + rand(-0.5, 0.5) * size, y: y + rand(-0.3, 0.3) * size, vx: vx + rand(-1, 1) * Math.sqrt(size) * 1.5, vy: vy + rand(0, 1) * Math.sqrt(size) * 2, g: 9.8, r: size * rand(0.03, 0.07), life: rand(0.5, 1.1), floor: o.floor ?? 0, col: o.col });
  },
  ring(x, y, size, life = 1.2, a = 0.6) { this.add({ k: 'ring', x, y, r: size * 0.2, grow: size, life, a }); },
  steam(x, y, size) { this.add({ k: 'steam', x: x + rand(-0.5, 0.5) * size, y, vx: rand(-0.1, 0.1) * size, vy: size * rand(0.35, 0.6), r: size * rand(0.15, 0.3), grow: size * 0.35, life: rand(2, 3.2), a: 0.32 }); },
  bubble(x, y, size) { this.add({ k: 'bubble', x: x + rand(-0.5, 0.5) * size, y, vx: 0, vy: size * rand(0.4, 0.9), r: size * rand(0.04, 0.1), life: rand(1.2, 2.2), seed: rand(0, 9) }); },
  hearts(x, y, size, n = 5) { for (let i = 0; i < n; i++) this.add({ k: 'heart', x: x + rand(-0.4, 0.4) * size, y: y + rand(0, 0.3) * size, vx: rand(-0.15, 0.15) * size, vy: size * rand(0.35, 0.6), r: size * rand(0.07, 0.11), life: rand(1.6, 2.4), delay: i * 0.12, seed: rand(0, 9) }); },
  notes(x, y, size, n = 3) { for (let i = 0; i < n; i++) this.add({ k: 'note', x: x + rand(-0.2, 0.2) * size, y, vx: rand(0.1, 0.3) * size, vy: size * rand(0.3, 0.5), r: size * rand(0.08, 0.11), life: 2, delay: i * 0.35, seed: rand(0, 9) }); },
  sparkle(x, y, size, n = 8) { for (let i = 0; i < n; i++) this.add({ k: 'spark', x: x + rand(-0.6, 0.6) * size, y: y + rand(-0.4, 0.6) * size, r: size * rand(0.05, 0.1), life: rand(0.6, 1.2), delay: rand(0, 0.5), spin: rand(-3, 3) }); },
  dust(x, y, size, n = 6, dir = 0) { for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + rand(-0.4, 0.4) * size, y: y + rand(0, 0.15) * size, vx: (rand(-0.5, 0.5) + dir) * size, vy: rand(0.05, 0.3) * size, r: size * rand(0.12, 0.22), grow: size * 0.4, life: rand(0.8, 1.4), drag: 2, a: 0.45 }); },
  smoke(x, y, size, n = 4, vy = 0, col) { for (let i = 0; i < n; i++) this.add({ k: 'dust', x: x + rand(-0.5, 0.5) * size, y: y + rand(-0.2, 0.2) * size, vx: rand(-1.2, 1.2) * size, vy: vy + rand(-0.1, 0.4) * size, r: size * rand(0.3, 0.55), grow: size * 0.9, life: rand(1.6, 2.6), drag: 0.8, a: 0.7, col: col || [235, 232, 228] }); },
  flame(x, y, size, n = 4) { for (let i = 0; i < n; i++) this.add({ k: 'flame', x: x + rand(-0.25, 0.25) * size, y, vx: rand(-0.3, 0.3) * size, vy: -size * rand(2.5, 4), r: size * rand(0.22, 0.4), grow: -size * 0.2, life: rand(0.25, 0.45) }); },
  confetti(x, y, size, n = 30) {
    const cols = ['#ff6b8a', '#ffd34d', '#59c7ff', '#7be38a', '#c58bff', '#ff9f43'];
    for (let i = 0; i < n; i++) { const a = rand(0.3, Math.PI - 0.3); const sp = Math.sqrt(9.8 * size) * rand(0.8, 1.5); this.add({ k: 'conf', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 9.8 * 0.6, drag: 1.6, r: size * rand(0.02, 0.035), life: rand(1.6, 2.4), col: cols[i % cols.length], spin: rand(-12, 12), rot: rand(0, 6) }); }
  },
  // 記号：'!' 'sweat' 'stars' 'zz' 'growl' 'wind' 'cold' 'question'
  mark(kind, x, y, size, life = 1.5, o = {}) { return this.add(Object.assign({ k: 'mark', m: kind, x, y, r: size, life }, o)); },

  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.age >= p.life) { L.splice(i, 1); continue; }
      if (p.follow) { const f = p.follow(); p.x = f[0]; p.y = f[1]; continue; }
      p.vy -= p.g * dt;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.r = Math.max(0, p.r + p.grow * dt);
      p.rot += p.spin * dt;
      if (p.k === 'drop' && p.y < p.floor && p.vy < 0) { L.splice(i, 1); continue; }
      if (p.k === 'bubble') p.x += Math.sin(p.age * 6 + p.seed) * p.r * 0.05;
    }
  },
  draw(g, layer) {
    for (const p of this.list) {
      if (p.delay > 0) continue;
      if ((p.layer || 0) !== (layer || 0)) continue;
      const x = V.sx(p.x), y = V.sy(p.y);
      const r = Math.max(0.8, p.r * V.ppm);
      const t = p.age / p.life;
      if (x < -r * 3 - 60 || x > V.W + r * 3 + 60 || y < -r * 3 - 60 || y > V.H + r * 3 + 60) continue;
      const fade = clamp(Math.min(t / 0.12, (1 - t) / 0.3));
      g.save();
      g.globalAlpha = p.a * fade;
      switch (p.k) {
        case 'drop': {
          const c = p.col || [215, 238, 255];
          const sp = Math.hypot(p.vx, p.vy) * V.ppm * 0.02;
          const ang = Math.atan2(-p.vy, p.vx);
          g.translate(x, y); g.rotate(ang);
          g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.85)`;
          g.beginPath(); g.ellipse(0, 0, r + Math.min(r * 2, sp), r, 0, 0, TAU); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(r * 0.2, -r * 0.35, r * 0.35, 0, TAU); g.fill();
          break;
        }
        case 'ring': {
          g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = Math.max(1, r * 0.08);
          g.beginPath(); g.ellipse(x, y, r, r * 0.28, 0, 0, TAU); g.stroke();
          break;
        }
        case 'steam': {
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          break;
        }
        case 'bubble': {
          g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(1, r * 0.12);
          g.fillStyle = 'rgba(200,235,255,0.18)';
          g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU); g.fill();
          break;
        }
        case 'heart': {
          g.translate(x + Math.sin(p.age * 3 + p.seed) * r * 0.4, y); g.scale(r / 10, r / 10);
          g.fillStyle = '#ff5f8f'; heart(g);
          g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(-4, -3, 2, 0, TAU); g.fill();
          break;
        }
        case 'note': {
          g.translate(x + Math.sin(p.age * 3 + p.seed) * r * 0.4, y); g.scale(r / 10, r / 10);
          g.fillStyle = '#5b7cff'; g.strokeStyle = '#5b7cff'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(-3, 6, 4.5, 3.4, -0.4, 0, TAU); g.fill();
          g.beginPath(); g.moveTo(1, 5); g.lineTo(1, -10); g.quadraticCurveTo(7, -7, 8, -2); g.stroke();
          break;
        }
        case 'spark': {
          const tw = Math.sin(t * Math.PI);
          g.translate(x, y); g.rotate(p.rot); g.scale(r * tw / 10, r * tw / 10);
          g.fillStyle = '#fff7c2';
          g.beginPath();
          for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? 3 : 10; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          g.closePath(); g.fill();
          break;
        }
        case 'dust': {
          const c = p.col || [190, 170, 140];
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.8)`); gr.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          break;
        }
        case 'flame': {
          g.globalCompositeOperation = 'lighter';
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, 'rgba(255,250,210,0.95)'); gr.addColorStop(0.4, 'rgba(255,170,40,0.7)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          break;
        }
        case 'conf': {
          g.translate(x, y); g.rotate(p.rot); g.scale(1, Math.cos(p.age * 9));
          g.fillStyle = p.col; g.fillRect(-r, -r * 0.6, r * 2, r * 1.2);
          break;
        }
        case 'mark': drawMark(g, p, x, y, r, t); break;
      }
      g.restore();
    }
  },
};

export function heart(g) {
  g.beginPath();
  g.moveTo(0, 8);
  g.bezierCurveTo(-12, 0, -10, -11, -3.5, -9);
  g.bezierCurveTo(-1, -8.2, 0, -6, 0, -5);
  g.bezierCurveTo(0, -6, 1, -8.2, 3.5, -9);
  g.bezierCurveTo(10, -11, 12, 0, 0, 8);
  g.fill();
}

function drawMark(g, p, x, y, r, t) {
  const pop = Math.min(1, p.age / 0.15);
  const s = r / 20 * (0.6 + 0.4 * pop) * (1 + 0.15 * Math.sin(p.age * 9) * (p.m === '!' ? 1 : 0));
  g.translate(x, y); g.scale(s, s);
  g.lineJoin = 'round'; g.lineCap = 'round';
  switch (p.m) {
    case '!': {
      g.fillStyle = '#ff4d3d'; g.strokeStyle = '#fff'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-5, -22); g.lineTo(5, -22); g.lineTo(3, 4); g.lineTo(-3, 4); g.closePath(); g.stroke(); g.fill();
      g.beginPath(); g.arc(0, 13, 5, 0, TAU); g.stroke(); g.fill();
      break;
    }
    case '?': {
      g.font = 'bold 40px "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = '#fff'; g.strokeText('?', 0, 0);
      g.fillStyle = '#4a7dff'; g.fillText('?', 0, 0);
      break;
    }
    case 'sweat': {
      const dy = t * 10;
      g.translate(0, dy);
      g.fillStyle = '#8fd3ff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(0, -14); g.bezierCurveTo(7, -2, 9, 4, 0, 9); g.bezierCurveTo(-9, 4, -7, -2, 0, -14); g.stroke(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-2.5, 2, 2, 0, TAU); g.fill();
      break;
    }
    case 'stars': {
      for (let i = 0; i < 3; i++) {
        const a = p.age * 5 + i * TAU / 3;
        g.save(); g.translate(Math.cos(a) * 22, Math.sin(a) * 7); g.rotate(a);
        g.fillStyle = '#ffd84d'; g.strokeStyle = '#c98a00'; g.lineWidth = 1.5;
        g.beginPath();
        for (let k = 0; k < 10; k++) { const b = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? 3 : 7.5; g.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
        g.closePath(); g.fill(); g.stroke(); g.restore();
      }
      break;
    }
    case 'zz': {
      // ねむりのあわ（文字を使わない）
      for (let i = 0; i < 3; i++) {
        const k = ((p.age * 0.6 + i / 3) % 1);
        g.globalAlpha *= 1;
        g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; g.fillStyle = `rgba(190,215,255,${0.35 * (1 - k)})`; g.lineWidth = 2;
        g.beginPath(); g.arc(k * 14, -k * 40, 4 + k * 9, 0, TAU); g.fill(); g.stroke();
      }
      break;
    }
    case 'growl': {
      // おなかのぐうぐう（くねくね線）
      g.strokeStyle = 'rgba(120,80,40,0.85)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        const rr = 8 + i * 7 + (p.age * 20 % 7);
        g.arc(0, 0, rr, -0.6, 0.6); g.stroke();
        g.beginPath(); g.arc(0, 0, rr, Math.PI - 0.6, Math.PI + 0.6); g.stroke();
      }
      break;
    }
    case 'cold': {
      g.strokeStyle = 'rgba(140,200,255,0.9)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const yy = -12 + i * 12, ph = p.age * 8 + i;
        g.beginPath(); g.moveTo(-18, yy);
        for (let k = 0; k <= 6; k++) g.lineTo(-18 + k * 6, yy + Math.sin(ph + k) * 3);
        g.stroke();
      }
      break;
    }
    case 'wind': {
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        const k = (p.age * 2 + i * 0.33) % 1, yy = -14 + i * 14;
        g.beginPath(); g.moveTo(30 - k * 60, yy); g.lineTo(10 - k * 60, yy); g.stroke();
      }
      break;
    }
    case 'echo': {
      for (let i = 0; i < 3; i++) {
        const k = (p.age * 0.9 + i / 3) % 1;
        g.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, 6 + k * 40, -0.7, 0.7); g.stroke();
      }
      break;
    }
  }
}
