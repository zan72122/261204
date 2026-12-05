// カメラ（実物の m → 画面の px）と、写真素材を世界に置く描き方
import { SPR, pickMip } from './assets.js';
import { lerp, clamp } from './util.js';

export const V = {
  W: 1366, H: 1024, dpr: 1,
  x: 0, y: 0, ppm: 100,       // いまのカメラ（画面の中心に来る世界の点、1m が何px）
  tx: 0, ty: 0, tppm: 100,    // 目標
  shake: 0,
  sx(x) { return this.W / 2 + (x - this.x) * this.ppm; },
  sy(y) { return this.H / 2 - (y - this.y) * this.ppm; },
  wx(px) { return this.x + (px - this.W / 2) / this.ppm; },
  wy(py) { return this.y - (py - this.H / 2) / this.ppm; },
  set(c) { this.tx = c.x; this.ty = c.y; this.tppm = c.ppm; },
  jump(c) { this.set(c); this.x = c.x; this.y = c.y; this.ppm = c.ppm; },
  // 目標へなめらかに近づける（倍率は対数で）
  update(dt, k = 4) {
    const a = 1 - Math.exp(-k * dt);
    this.x = lerp(this.x, this.tx, a);
    this.y = lerp(this.y, this.ty, a);
    this.ppm = Math.exp(lerp(Math.log(this.ppm), Math.log(this.tppm), a));
  },
};

// 世界の四角（x0..x1, y0..y1）が、画面の余白の内側に収まるカメラ
export function frame(x0, x1, y0, y1, m = {}) {
  const L = m.l ?? 60, R = m.r ?? 60, T = m.t ?? 90, B = m.b ?? (V.trayH ?? 260) + 20;
  const aw = Math.max(50, V.W - L - R), ah = Math.max(50, V.H - T - B);
  const ppm = Math.min(aw / Math.max(1e-6, x1 - x0), ah / Math.max(1e-6, y1 - y0));
  // 四角の中心が、使える範囲の中心にくる（縦は ground ぞろえを優先：下の辺を下にそろえる）
  const cxScr = L + aw / 2, cyScr = T + ah / 2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let y = cy + (cyScr - V.H / 2) / ppm;
  if (m.ground != null) {
    // 下の辺（y0）を画面の下の余白の位置に
    y = y0 + ((V.H - B) - V.H / 2) / ppm;
  }
  const x = cx - (cxScr - V.W / 2) / ppm;
  return { x, y, ppm };
}
export function mixCam(a, b, p) {
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), ppm: Math.exp(lerp(Math.log(a.ppm), Math.log(b.ppm), p)) };
}

// 素材の外わくの実物の大きさ（m）
export function dims(id, s = 1) { const sp = SPR[id]; return { w: sp.wm * s, h: sp.hm * s }; }

// 写真素材を置く
// o: { x, y: 足もと（anchor）の世界座標, s: 実物に対する倍率, ax, ay: 外わくの中の基準点(0..1、既定は下の中央),
//      flip: 左右反転（写真の向きに対して）, face: 向かせたい向き(1/-1、写真の face から自動で反転),
//      rot: 回転(rad, 反時計回り), sx, sy: 伸び縮み, alpha, blink: まぶた(0..1), sil: 影色で塗る }
export function drawItem(g, id, o) {
  const sp = SPR[id];
  if (!sp) return;
  const s = o.s ?? 1, ax = o.ax ?? 0.5, ay = o.ay ?? 1;
  let flip = !!o.flip;
  if (o.face) flip = (sp.meta.face || 1) !== o.face;
  const k = sp.mpp * s * V.ppm; // 画面px / 写真px
  const sx = (o.sx ?? 1) * k, sy = (o.sy ?? 1) * k;
  const wpx = sp.W * Math.abs(sx);
  if (wpx < 0.3) return;
  const img = o.sil ? sp.sil : pickMip(sp.levels, wpx * V.dpr);
  g.save();
  if (o.alpha != null) g.globalAlpha *= clamp(o.alpha);
  g.translate(V.sx(o.x), V.sy(o.y));
  if (o.rot) g.rotate(-o.rot);
  g.scale(flip ? -sx : sx, sy);
  const ox = -(sp.box.x0 + ax * sp.bw), oy = -(sp.box.y0 + ay * sp.bh);
  if (o.crop) {
    // 外わく基準の [u0,v0,u1,v1] だけ描く
    const [u0, v0, u1, v1] = o.crop;
    g.beginPath(); g.rect(ox + sp.box.x0 + u0 * sp.bw, oy + sp.box.y0 + v0 * sp.bh, (u1 - u0) * sp.bw, (v1 - v0) * sp.bh); g.clip();
  }
  if (o.holes) {
    // 外わく基準の丸い穴（かじったあと）: [[u,v,r(幅に対する割合)],...]（重なっても穴のまま）
    for (const [u, v, r] of o.holes) {
      const cx = ox + sp.box.x0 + u * sp.bw, cy = oy + sp.box.y0 + v * sp.bh, R = r * sp.bw;
      g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); g.moveTo(cx + R, cy); g.arc(cx, cy, R, 0, Math.PI * 2);
      g.clip('evenodd');
    }
  }
  g.drawImage(img, 0, 0, img.width, img.height, ox, oy, sp.W, sp.H);
  if (o.blink > 0.05 && sp.meta.eye && !o.sil) {
    const [u, v, r] = sp.meta.eye;
    const ex = ox + u * sp.W, ey = oy + v * sp.H, R = r * sp.W * 1.25;
    g.save();
    g.beginPath(); g.ellipse(ex, ey, R, R * 0.95, 0, 0, Math.PI * 2); g.clip();
    const c = sp.lid;
    const yb = ey - R + 2 * R * clamp(o.blink);
    const gr = g.createLinearGradient(0, ey - R, 0, yb + 1);
    gr.addColorStop(0, `rgb(${c[0] * 0.9},${c[1] * 0.9},${c[2] * 0.9})`);
    gr.addColorStop(1, `rgb(${c[0] * 0.75},${c[1] * 0.75},${c[2] * 0.75})`);
    g.fillStyle = gr; g.fillRect(ex - R, ey - R, 2 * R, yb - (ey - R));
    g.restore();
  }
  g.restore();
}

// 写真の中の点（外わく基準 u,v、0..1）が世界のどこにあるか（drawItem と同じ o で）
export function ptOf(id, o, u, v) {
  const sp = SPR[id];
  const s = o.s ?? 1, ax = o.ax ?? 0.5, ay = o.ay ?? 1;
  let flip = !!o.flip;
  if (o.face) flip = (sp.meta.face || 1) !== o.face;
  const lx = (u - ax) * sp.wm * s * (o.sx ?? 1) * (flip ? -1 : 1);
  const ly = -(v - ay) * sp.hm * s * (o.sy ?? 1);
  const r = o.rot || 0, c = Math.cos(r), sn = Math.sin(r);
  return [o.x + lx * c - ly * sn, o.y + lx * sn + ly * c];
}
// 写真全体の割合（u,v）→ 世界
export function ptImg(id, o, u, v) {
  const sp = SPR[id];
  return ptOf(id, o, (u * sp.W - sp.box.x0) / sp.bw, (v * sp.H - sp.box.y0) / sp.bh);
}

// 地面のやわらかい影
export function shadow(g, x, y, w, a = 0.35, hk = 0.16) {
  const px = V.sx(x), py = V.sy(y), rw = w * V.ppm / 2;
  if (rw < 0.5) return;
  const rh = Math.max(1, rw * hk);
  g.save();
  g.translate(px, py); g.scale(1, rh / rw);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rw);
  gr.addColorStop(0, `rgba(20,16,12,${a})`);
  gr.addColorStop(0.55, `rgba(20,16,12,${a * 0.55})`);
  gr.addColorStop(1, 'rgba(20,16,12,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rw, 0, Math.PI * 2); g.fill();
  g.restore();
}

// 世界の水平線 y より上だけ／下だけを描く（クリップを開始）
export function clipAbove(g, y, x0 = -1e9, x1 = 1e9) {
  g.save(); g.beginPath();
  const X0 = Math.max(-10, V.sx(x0)), X1 = Math.min(V.W + 10, V.sx(x1));
  g.rect(X0, -10, X1 - X0, V.sy(y) + 10); g.clip();
}
export function clipBelow(g, y, x0 = -1e9, x1 = 1e9) {
  g.save(); g.beginPath();
  const X0 = Math.max(-10, V.sx(x0)), X1 = Math.min(V.W + 10, V.sx(x1));
  g.rect(X0, V.sy(y), X1 - X0, V.H + 10); g.clip();
}
export function clipRect(g, x0, y0, x1, y1) {
  g.save(); g.beginPath();
  g.rect(V.sx(x0), V.sy(y1), (x1 - x0) * V.ppm, (y1 - y0) * V.ppm); g.clip();
}
