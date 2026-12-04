// 画面の部品：たな（29品）・観点ボタン・まほうの星・たなのつまみ（文字はつかわない）
import { ITEMS } from './catalog.js';
import { mkCanvas, ctx2, pickMip } from './assets.js';
import { TEX } from './textures.js';

const TAU = Math.PI * 2;
export const MODES = ['h', 'w', 'a', 'v'];

export class UI {
  constructor() {
    this.W = 1366; this.H = 1024;
    this.trayOpen = 0; this.trayTarget = 0;
    this.sel = [];          // 選んだ品物 id
    this.bump = {};         // 品物ごとのはずみ
    this.mode = null; this.modesOn = false; this.modeFlash = 0;
    this.star = { on: false, show: false, awake: 1, x: 0, y: 0, hint: 0, spin: 0, wake: 0, t: 0 };
    this.handle = { show: false, hint: 0 };
    this.t = 0;
  }
  layout(W, H) {
    this.W = W; this.H = H;
    const n = 15;
    this.trayH = Math.min(250, Math.max(190, H * 0.24));
    this.cellW = (W - 24) / n;
    this.rowH = (this.trayH - 26) / 2;
    this.star.x = W / 2; this.star.y = Math.max(58, H * 0.07);
    this.starR = Math.min(46, H * 0.048);
    this.btnR = Math.min(40, H * 0.042);
    this.trayCv = null;
  }
  // たなの絵（品物ごと）をつくる
  buildTray(dpr) {
    const W = this.W, th = this.trayH;
    const c = mkCanvas(W * dpr, th * dpr), g = ctx2(c);
    g.scale(dpr, dpr);
    // 背板
    const back = g.createLinearGradient(0, 0, 0, th);
    back.addColorStop(0, '#3a2a1e'); back.addColorStop(1, '#22170f');
    g.fillStyle = back; this.round(g, 6, 8, W - 12, th - 8, 18); g.fill();
    g.save(); this.round(g, 6, 8, W - 12, th - 8, 18); g.clip();
    g.globalAlpha = 0.25; g.globalCompositeOperation = 'overlay';
    g.fillStyle = g.createPattern(TEX.wood, 'repeat'); g.fillRect(0, 0, W, th);
    g.restore();
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    this.cells = [];
    const list = ITEMS.map(it => it.id).concat(['dice']);
    for (let i = 0; i < list.length; i++) {
      const row = i < 15 ? 0 : 1, col = i % 15;
      const x0 = 12 + col * this.cellW, y0 = 14 + row * this.rowH;
      const shelfY = y0 + this.rowH - 10;
      this.cells.push({ id: list[i], x: x0, y: y0, w: this.cellW, h: this.rowH, shelfY });
    }
    // 棚板
    for (let row = 0; row < 2; row++) {
      const y = 14 + (row + 1) * this.rowH - 10;
      const gr = g.createLinearGradient(0, y - 2, 0, y + 12);
      gr.addColorStop(0, '#b98a5e'); gr.addColorStop(0.2, '#8a5e3a'); gr.addColorStop(1, '#4a311f');
      g.fillStyle = gr; g.fillRect(12, y, W - 24, 12);
      g.globalAlpha = 0.35; g.globalCompositeOperation = 'multiply';
      g.fillStyle = g.createPattern(TEX.wood, 'repeat'); g.fillRect(12, y, W - 24, 12);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      const sh = g.createLinearGradient(0, y + 12, 0, y + 22);
      sh.addColorStop(0, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh; g.fillRect(12, y + 12, W - 24, 10);
    }
    this.trayCv = c; this.trayDpr = dpr;
  }
  thumbRect(cell, it) {
    const sp = it.spr, b = sp.box;
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const maxW = cell.w * 0.86, maxH = cell.h * 0.78;
    const s = Math.min(maxW / bw, maxH / bh);
    return { s, x: cell.x + cell.w / 2 - (b.x0 + bw / 2) * s, y: cell.shelfY - b.y1 * s, w: sp.w * s, h: sp.h * s };
  }
  drawTray(g, dpr) {
    if (this.trayOpen <= 0.001) return;
    if (!this.trayCv || this.trayDpr !== dpr) this.buildTray(dpr);
    const th = this.trayH;
    const y = this.H - th * this.trayOpen;
    g.save();
    g.translate(0, y);
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 24;
    g.drawImage(this.trayCv, 0, 0, this.W, th);
    g.shadowBlur = 0;
    for (const c of this.cells) {
      const bump = this.bump[c.id] || 0;
      const selIdx = this.sel.indexOf(c.id);
      if (c.id === 'dice') { this.drawDice(g, c, bump); continue; }
      const it = ITEMS.find(i => i.id === c.id);
      const r = this.thumbRect(c, it);
      const lift = bump * 14 + (selIdx >= 0 ? 6 : 0);
      if (selIdx >= 0) {
        const gr = g.createRadialGradient(c.x + c.w / 2, c.shelfY - c.h * 0.35, 4, c.x + c.w / 2, c.shelfY - c.h * 0.35, c.w * 0.7);
        gr.addColorStop(0, 'rgba(255,230,140,0.75)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
        g.fillStyle = gr; g.fillRect(c.x - 10, c.y - 10, c.w + 20, c.h + 10);
      }
      // 接地影
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath(); g.ellipse(c.x + c.w / 2, c.shelfY + 1, Math.min(c.w * 0.4, (it.spr.box.x1 - it.spr.box.x0) * r.s * 0.5), 3, 0, 0, TAU); g.fill();
      const lv = pickMip(it.spr.base, r.w * dpr);
      const sq = 1 + Math.sin(bump * Math.PI) * 0.12;
      g.save();
      g.translate(c.x + c.w / 2, c.shelfY - lift);
      g.scale(1 / Math.sqrt(sq), sq);
      g.drawImage(lv, r.x - (c.x + c.w / 2), r.y - c.shelfY, r.w, r.h);
      g.restore();
    }
    g.restore();
  }
  drawDice(g, c, bump) {
    // おまかせ（さいころ）
    const cx = c.x + c.w / 2, cy = c.shelfY - c.h * 0.36 - bump * 14, s = Math.min(c.w, c.h) * 0.3;
    g.save(); g.translate(cx, cy); g.rotate(-0.2 + Math.sin(this.t * 1.5) * 0.08 + bump * 3);
    const gr = g.createLinearGradient(-s, -s, s, s);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d8dde8');
    g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    g.fillStyle = gr; this.round(g, -s, -s, s * 2, s * 2, s * 0.3); g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.fillStyle = '#e0364c';
    for (const [x, y] of [[-0.5, -0.5], [0.5, 0.5], [0, 0], [0.5, -0.5], [-0.5, 0.5]]) { g.beginPath(); g.arc(x * s, y * s, s * 0.17, 0, TAU); g.fill(); }
    g.restore();
  }
  hitTray(x, y) {
    if (this.trayOpen < 0.6 || !this.cells) return null;
    const ty = this.H - this.trayH * this.trayOpen;
    if (y < ty) return null;
    let best = null, bd = 1e9;
    for (const c of this.cells) {
      const cx = c.x + c.w / 2, cy = ty + c.y + c.h / 2;
      const d = Math.hypot((x - cx) / c.w, (y - cy) / c.h);
      if (d < bd) { bd = d; best = c; }
    }
    return bd < 0.9 ? best.id : null;
  }

  // ---- 観点ボタン ----
  modeBtns() {
    const r = this.btnR, x = this.W - r - 18;
    const y0 = this.H * 0.5 - r * 3.4;
    return MODES.map((m, i) => ({ m, x, y: y0 + i * r * 2.3, r }));
  }
  drawModes(g, S) {
    if (!this.modesOn) return;
    for (const b of this.modeBtns()) {
      const on = b.m === this.mode;
      g.save(); g.translate(b.x, b.y);
      const pulse = on ? 1 + Math.sin(this.t * 4) * 0.03 : 1;
      g.scale(pulse, pulse);
      g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 12; g.shadowOffsetY = 3;
      const gr = g.createRadialGradient(-b.r * 0.3, -b.r * 0.4, 2, 0, 0, b.r);
      gr.addColorStop(0, on ? 'rgba(255,236,170,0.95)' : 'rgba(80,96,120,0.75)');
      gr.addColorStop(1, on ? 'rgba(232,160,40,0.95)' : 'rgba(30,38,52,0.8)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, b.r, 0, TAU); g.fill();
      g.shadowBlur = 0; g.shadowOffsetY = 0;
      g.strokeStyle = on ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.35)'; g.lineWidth = on ? 3 : 1.5;
      g.beginPath(); g.arc(0, 0, b.r - 1.5, 0, TAU); g.stroke();
      this.modeIcon(g, b.m, b.r * 0.62, on);
      g.restore();
    }
  }
  modeIcon(g, m, s, on) {
    const col = on ? '#5a3300' : '#ffffff';
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = Math.max(2, s * 0.12); g.lineCap = 'round'; g.lineJoin = 'round';
    const box = (x, y, w, h) => { this.round(g, x, y, w, h, Math.min(w, h) * 0.25); g.fill(); };
    const arrow = (x0, y0, x1, y1) => {
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const a = Math.atan2(y1 - y0, x1 - x0), L = s * 0.28;
      for (const [p, aa] of [[[x1, y1], a], [[x0, y0], a + Math.PI]]) {
        g.beginPath(); g.moveTo(p[0] + Math.cos(aa + 2.5) * L, p[1] + Math.sin(aa + 2.5) * L); g.lineTo(p[0], p[1]); g.lineTo(p[0] + Math.cos(aa - 2.5) * L, p[1] + Math.sin(aa - 2.5) * L); g.stroke();
      }
    };
    if (m === 'h') {
      for (let i = 0; i < 3; i++) box(-s * 0.62, s * 0.62 - (i + 1) * s * 0.42, s * 0.5, s * 0.36);
      arrow(s * 0.45, s * 0.7, s * 0.45, -s * 0.75);
    } else if (m === 'w') {
      for (let i = 0; i < 3; i++) box(-s * 0.75 + i * s * 0.52, s * 0.05, s * 0.44, s * 0.44);
      arrow(-s * 0.8, -s * 0.4, s * 0.8, -s * 0.4);
    } else if (m === 'a') {
      // ななめから見た床のます目
      const P = (u, v) => [-s * 0.85 + u * s * 1.2 + v * s * 0.5, s * 0.55 - v * s * 1.0];
      g.lineWidth = Math.max(1.5, s * 0.08);
      for (let i = 0; i <= 3; i++) {
        let a = P(i / 3, 0), b = P(i / 3, 1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        a = P(0, i / 3); b = P(1, i / 3); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
      const q = [P(0, 0), P(1 / 3, 0), P(1 / 3 + 0, 1 / 3), P(0, 1 / 3)];
      g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill();
    } else {
      // 立方体
      const a = s * 0.62, o = s * 0.32;
      g.lineWidth = Math.max(1.5, s * 0.09);
      g.beginPath();
      g.rect(-a * 0.8 - o * 0.3, -a * 0.35 + o * 0.3, a * 1.25, a * 1.25);
      g.moveTo(-a * 0.8 - o * 0.3, -a * 0.35 + o * 0.3); g.lineTo(-a * 0.8 + o * 0.7, -a * 0.35 - o * 0.7);
      g.lineTo(-a * 0.8 + o * 0.7 + a * 1.25, -a * 0.35 - o * 0.7); g.lineTo(-a * 0.8 - o * 0.3 + a * 1.25, -a * 0.35 + o * 0.3);
      g.moveTo(-a * 0.8 + o * 0.7 + a * 1.25, -a * 0.35 - o * 0.7); g.lineTo(-a * 0.8 + o * 0.7 + a * 1.25, -a * 0.35 - o * 0.7 + a * 1.25);
      g.lineTo(-a * 0.8 - o * 0.3 + a * 1.25, -a * 0.35 + o * 0.3 + a * 1.25);
      g.stroke();
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(-a * 0.8 - o * 0.3 + a * (0.22 + i * 0.4), -a * 0.35 + o * 0.3 + a * (0.22 + j * 0.4), s * 0.08, 0, TAU); g.fill(); }
    }
  }
  hitMode(x, y) {
    if (!this.modesOn) return null;
    for (const b of this.modeBtns()) if (Math.hypot(x - b.x, y - b.y) < b.r * 1.25) return b.m;
    return null;
  }

  // ---- まほうの星 ----
  drawStar(g) {
    const st = this.star;
    if (!st.show) return;
    const R = this.starR * (1 + st.hint * 0.12 * Math.sin(this.t * 9));
    const aw = st.awake;
    const bob = Math.sin(this.t * (aw > 0.5 ? 2.2 : 0.9)) * 4;
    g.save();
    g.translate(st.x, st.y + bob);
    // 光の輪
    const halo = g.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.6);
    halo.addColorStop(0, `rgba(255,220,120,${0.55 * aw + 0.08})`); halo.addColorStop(1, 'rgba(255,200,80,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = halo; g.beginPath(); g.arc(0, 0, R * 2.6, 0, TAU); g.fill();
    if (st.hint > 0) {
      for (let k = 0; k < 2; k++) {
        const ph = (this.t * 0.9 + k * 0.5) % 1;
        g.strokeStyle = `rgba(255,240,180,${(1 - ph) * 0.6 * st.hint})`; g.lineWidth = 3;
        g.beginPath(); g.arc(0, 0, R * (1.2 + ph * 1.4), 0, TAU); g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.rotate(st.spin + Math.sin(this.t * 1.3) * 0.08 * aw - (1 - aw) * 0.35);
    // 星
    const path = () => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.46 : R;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
    };
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
    const body = g.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.05, 0, 0, R);
    const c0 = mixCol([255, 250, 214], [196, 204, 226], 1 - aw), c1 = mixCol([255, 196, 50], [118, 128, 160], 1 - aw), c2 = mixCol([214, 130, 0], [70, 78, 104], 1 - aw);
    body.addColorStop(0, `rgb(${c0})`); body.addColorStop(0.55, `rgb(${c1})`); body.addColorStop(1, `rgb(${c2})`);
    g.lineJoin = 'round';
    path(); g.fillStyle = body; g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.lineWidth = 3; g.strokeStyle = `rgba(255,255,255,${0.35 + aw * 0.4})`; path(); g.stroke();
    // つや
    g.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * aw})`;
    g.beginPath(); g.ellipse(-R * 0.22, -R * 0.3, R * 0.18, R * 0.09, -0.6, 0, TAU); g.fill();
    g.restore();
    // きらきら（起きているとき）
    if (aw > 0.3) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const a = this.t * 0.8 + i * TAU / 5, rr = R * (1.45 + 0.25 * Math.sin(this.t * 3 + i));
        const x = st.x + Math.cos(a) * rr, y = st.y + bob + Math.sin(a) * rr * 0.7, s = 3 + 2 * Math.sin(this.t * 5 + i * 2);
        g.globalAlpha = aw * 0.9; g.fillStyle = '#fff6c8';
        g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x + s * 0.5, y); g.lineTo(x, y + s * 2); g.lineTo(x - s * 0.5, y); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(x - s * 2, y); g.lineTo(x, y + s * 0.5); g.lineTo(x + s * 2, y); g.lineTo(x, y - s * 0.5); g.closePath(); g.fill();
      }
      g.restore();
    } else {
      // ねむっているとき：小さな泡がのぼる
      g.save();
      for (let i = 0; i < 3; i++) {
        const ph = (this.t * 0.35 + i / 3) % 1;
        g.globalAlpha = (1 - ph) * 0.7 * (1 - aw);
        g.strokeStyle = '#dfe6ff'; g.lineWidth = 2;
        g.beginPath(); g.arc(st.x + R * 0.9 + ph * R * 0.8, st.y - R * 0.6 - ph * R * 1.6, 3 + ph * 6, 0, TAU); g.stroke();
      }
      g.restore();
    }
  }
  hitStar(x, y) {
    const st = this.star;
    return st.show && Math.hypot(x - st.x, y - st.y) < this.starR * 2.1;
  }

  // ---- たなのつまみ（たなが閉じているとき）----
  handleRect() { return { x: 18, y: this.H - 92, w: 132, h: 76 }; }
  drawHandle(g, dpr) {
    if (!this.handle.show || this.trayOpen > 0.5) return;
    const r = this.handleRect();
    const j = this.handle.hint > 0 ? Math.abs(Math.sin(this.t * 5)) * 8 * this.handle.hint : 0;
    g.save(); g.translate(0, -j);
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
    const gr = g.createLinearGradient(0, r.y, 0, r.y + r.h);
    gr.addColorStop(0, '#4a3524'); gr.addColorStop(1, '#2a1c12');
    g.fillStyle = gr; this.round(g, r.x, r.y, r.w, r.h, 16); g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.fillStyle = '#9a6c44'; g.fillRect(r.x + 8, r.y + r.h - 18, r.w - 16, 6);
    const ids = ['apple', 'cat', 'bus'];
    ids.forEach((id, i) => {
      const it = ITEMS.find(t => t.id === id);
      const cell = { x: r.x + 8 + i * (r.w - 16) / 3, y: r.y + 6, w: (r.w - 16) / 3, h: r.h - 18, shelfY: r.y + r.h - 18 };
      const tr = this.thumbRect(cell, it);
      g.drawImage(pickMip(it.spr.base, tr.w * dpr), tr.x, tr.y, tr.w, tr.h);
    });
    g.restore();
  }
  hitHandle(x, y) {
    if (!this.handle.show || this.trayOpen > 0.5) return false;
    const r = this.handleRect();
    return x > r.x - 20 && x < r.x + r.w + 20 && y > r.y - 30 && y < r.y + r.h + 20;
  }

  update(dt) {
    this.t += dt;
    this.trayOpen += (this.trayTarget - this.trayOpen) * Math.min(1, dt * 7);
    for (const k in this.bump) { this.bump[k] = Math.max(0, this.bump[k] - dt * 2.5); }
    const st = this.star;
    st.awake += ((st.on ? 1 : 0) - st.awake) * Math.min(1, dt * 3);
    st.spin *= Math.exp(-dt * 3);
  }
  draw(g, dpr) {
    this.drawModes(g);
    this.drawStar(g);
    this.drawHandle(g, dpr);
    this.drawTray(g, dpr);
  }
  round(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
}
function mixCol(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(','); }
