// 演出を書くための道具（キーフレーム・歩く・水の中・吹き出し用の頭の位置など）
import { V, drawItem, ptOf, shadow, clipAbove, mixCam, frame } from './view.js';
import { SPR } from './assets.js';
import { clamp, lerp, E, TAU } from './util.js';

// カメラのキーフレーム：[[t, cam], ...]（地平線 hz もいっしょに）
export function camK(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const p = E.io((t - keys[i - 1][0]) / Math.max(1e-6, keys[i][0] - keys[i - 1][0]));
      const a = keys[i - 1][1], b = keys[i][1];
      const c = mixCam(a, b, p); c.hz = lerp(a.hz ?? 0.42, b.hz ?? 0.42, p);
      return c;
    }
  }
  return keys[keys.length - 1][1];
}
export const withHz = (c, hz) => Object.assign(c, { hz });
// 地面ぞろえの枠（x0..x1 と 高さ yT が入る）
export const fr = (x0, x1, y0, y1, hz, m) => { const c = frame(x0, x1, y0, y1, m); c.hz = hz ?? 0.42; return c; };

// キーフレーム： K(t, [[t0,v0],[t1,v1,ease?],...])
export function K(t, keys, ease = E.io) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const p = t1 > t0 ? (t - t0) / (t1 - t0) : 1;
      return lerp(v0, v1, (e || ease)(p));
    }
  }
  return keys[keys.length - 1][1];
}
// 動いているときだけ足音の上下動
export function moving(t, keys, eps = 1e-4) {
  return Math.abs(K(t + 0.02, keys) - K(t - 0.02, keys)) > eps;
}
export function gait(t, keys, h, f = 4) {
  return moving(t, keys) ? Math.abs(Math.sin(t * f * Math.PI)) * h : 0;
}
// 一度だけ（時刻 a をまたいだとき）
export function cross(t0, t1, a) { return t0 < a && t1 >= a; }

// 生きているものの呼吸・まばたき・重心のゆれ
export function life(id, t, seed = 0, k = 1) {
  const br = Math.sin(t * TAU / 3.3 + seed);
  const c = (t + seed * 1.7) % (3.6 + (seed % 1.3));
  const blink = c < 0.17 ? Math.sin(c / 0.17 * Math.PI) : 0;
  return { sx: 1 - 0.005 * br * k, sy: 1 + 0.013 * br * k, rot: 0.006 * Math.sin(t * 0.7 + seed) * k, blink };
}

// 水面より下を薄く（水の中に入っている見え方）。draw は描く関数
export function underwater(g, wl, draw, tint = 'rgba(70,140,190,0.55)', a = 0.35) {
  // 水面より上
  clipAbove(g, wl); draw(1); g.restore();
  // 水面より下：うすく青く
  g.save(); g.beginPath(); g.rect(-10, V.sy(wl), V.W + 20, V.H); g.clip();
  g.globalAlpha = a; draw(1);
  g.restore();
}

// 水の輪（その場で描く、時間で広がる）
export function ripples(g, x, y, size, t, n = 3, speed = 0.8) {
  g.save();
  for (let i = 0; i < n; i++) {
    const k = (t * speed + i / n) % 1;
    const r = size * (0.3 + k * 1.2) * V.ppm;
    g.strokeStyle = `rgba(255,255,255,${0.55 * (1 - k)})`; g.lineWidth = Math.max(1, size * 0.04 * V.ppm);
    g.beginPath(); g.ellipse(V.sx(x), V.sy(y), r, r * 0.3, 0, 0, TAU); g.stroke();
  }
  g.restore();
}

// 水たまり（地面に広がる）
export function puddle(g, x, y, w, a = 0.8, col = '180,215,240') {
  if (w <= 0) return;
  const px = V.sx(x), py = V.sy(y), rw = w * V.ppm / 2, rh = rw * 0.18;
  g.save();
  g.translate(px, py); g.scale(1, rh / Math.max(1, rw));
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rw);
  gr.addColorStop(0, `rgba(${col},${0.65 * a})`); gr.addColorStop(0.8, `rgba(${col},${0.5 * a})`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rw, 0, TAU); g.fill();
  g.fillStyle = `rgba(255,255,255,${0.35 * a})`; g.beginPath(); g.ellipse(-rw * 0.2, -rw * 0.25, rw * 0.35, rw * 0.12, 0, 0, TAU); g.fill();
  g.restore();
}

// 楕円の口（バケツ・おふろの水面）より下を隠すクリップ：楕円の手前のふちより上、かつ口の幅の中だけ見える
export function clipInMouth(g, cx, cy, rx, ry, up = 50) {
  g.save(); g.beginPath();
  const X = V.sx(cx), Y = V.sy(cy), RX = rx * V.ppm, RY = ry * V.ppm;
  g.moveTo(X - RX, Y);
  g.ellipse(X, Y, RX, RY, 0, Math.PI, 0, true);
  g.lineTo(X + RX, Y - up * V.ppm);
  g.lineTo(X - RX, Y - up * V.ppm);
  g.closePath(); g.clip();
}

// 楕円の口の手前のふちより下だけ（容器の手前の壁を、中に入ったものの上に描き直すとき）
export function clipBelowMouth(g, cx, cy, rx, ry) {
  g.save(); g.beginPath();
  const X = V.sx(cx), Y = V.sy(cy), RX = rx * V.ppm, RY = ry * V.ppm;
  g.moveTo(X - RX, Y);
  g.ellipse(X, Y, RX, RY, 0, Math.PI, 0, true);
  g.lineTo(X + RX, V.H + 10); g.lineTo(X - RX, V.H + 10);
  g.closePath(); g.clip();
}
// 遠くから見ても見つけられる目印（画面の大きさで描く白い輪）
export function spot(g, x, y, t, a = 1) {
  const X = V.sx(x), Y = V.sy(y);
  const r = 34 + 6 * Math.sin(t * 5);
  g.save(); g.globalAlpha = a;
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 5;
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 8;
  g.beginPath(); g.arc(X, Y, r, 0, TAU); g.stroke();
  g.restore();
}
// 写真の割合 → 外わく基準
export function bu(id, u, v) { const sp = SPR[id]; return [(u * sp.W - sp.box.x0) / sp.bw, (v * sp.H - sp.box.y0) / sp.bh]; }

// 頭のあたりの点（写真の目の位置、なければ外わくの上の前より）
export function headOf(id, o) {
  const sp = SPR[id];
  if (sp.meta.eye) {
    const [u, v] = sp.meta.eye;
    return ptOf(id, o, (u * sp.W - sp.box.x0) / sp.bw, (v * sp.H - sp.box.y0) / sp.bh);
  }
  return ptOf(id, o, sp.meta.face === -1 ? 0.15 : 0.85, 0.1);
}

// 水面のきらめき（ぼやけた写真の上に、画面の細かさで波の光を重ねる）。poly は世界座標の多角形
export function waterShimmer(g, poly, t, a = 1, seed = 1) {
  g.save();
  g.beginPath();
  poly.forEach(([x, y], i) => { const X = V.sx(x), Y = V.sy(y); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
  g.closePath(); g.clip();
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 = Math.max(x0, V.wx(-40)); x1 = Math.min(x1, V.wx(V.W + 40)); y1 = Math.min(y1, V.wy(-40)); y0 = Math.max(y0, V.wy(V.H + 40));
  let sp = 0.05; while (sp * V.ppm < 34) sp *= 1.5;
  g.lineCap = 'round';
  for (let j = Math.floor(y0 / sp); j <= Math.ceil(y1 / sp); j++) {
    for (let i = Math.floor(x0 / sp); i <= Math.ceil(x1 / sp); i++) {
      let h = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; h -= Math.floor(h);
      const ph = t * (1.6 + h) + h * 40;
      const k = Math.max(0, Math.sin(ph));
      if (k < 0.2) continue;
      const X = V.sx((i + (h - 0.5) * 0.8) * sp + Math.sin(t * 0.7 + j) * sp * 0.2), Y = V.sy((j + h * 0.5) * sp);
      const L = sp * V.ppm * (0.25 + h * 0.3);
      g.strokeStyle = `rgba(235,250,255,${0.55 * k * k * a})`; g.lineWidth = Math.max(1, sp * V.ppm * 0.05);
      g.beginPath(); g.moveTo(X - L, Y); g.quadraticCurveTo(X, Y - L * 0.25, X + L, Y); g.stroke();
    }
  }
  g.restore();
}
// 写真の割合(u,v)の多角形 → 世界の多角形（drawItem と同じ置き方 o で）
export function polyOf(id, o, pts) {
  const sp = SPR[id];
  return pts.map(([u, v]) => ptOf(id, o, (u * sp.W - sp.box.x0) / sp.bw, (v * sp.H - sp.box.y0) / sp.bh));
}
export const POOL_WATER = [[0, 0.22], [0.62, 0.09], [0.96, 0.13], [0.97, 0.17], [0.1, 0.79], [0.07, 0.74], [0, 0.62]];

export { drawItem, ptOf, shadow, V, clamp, lerp, E, TAU };
