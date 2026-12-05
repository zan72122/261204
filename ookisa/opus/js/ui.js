// 画面の部品：候補のカード3枚・思い浮かべの吹き出し・図鑑ボタン・つぎへボタン・図鑑の画面
import { V, dims } from './view.js';
import { SPR, pickMip } from './assets.js';
import { TAU, clamp, lerp, E } from './util.js';
import { heart } from './fx.js';

export const UI = {
  u: 1, trayH: 260, cards: [], tray: 1, trayT: 1,
  zb: { x: 0, y: 0, r: 40, bump: 0 }, nb: { x: 0, y: 0, r: 56, on: 0, t: 0 },
  layout() {
    const W = V.W, H = V.H;
    const u = this.u = Math.min(W / 1366, H / 1024);
    this.trayH = clamp(H * 0.25, 150, 290);
    V.trayH = this.trayH;
    const ch = this.trayH - 34 * u, cw = Math.min(W * 0.25, ch * 1.42);
    const gap = Math.min(40 * u, (W - cw * 3) / 4);
    const x0 = (W - (cw * 3 + gap * 2)) / 2;
    this.cards = [0, 1, 2].map(i => ({ x: x0 + i * (cw + gap), y: H - this.trayH + 12 * u, w: cw, h: ch }));
    this.zb.r = 46 * u; this.zb.x = W - 70 * u; this.zb.y = 66 * u;
    this.nb.r = 64 * u; this.nb.x = W - 96 * u; this.nb.y = H - this.trayH - 90 * u;
  },
  update(dt) {
    this.tray = lerp(this.tray, this.trayT, 1 - Math.exp(-8 * dt));
    this.zb.bump = Math.max(0, this.zb.bump - dt * 2);
    this.nb.t += dt;
  },
  trayOffset() { return (1 - this.tray) * (this.trayH + 30); },
};

// 写真を、外わくの下の中央が (cx, by)、外わくの高さ hpx で描く（画面の座標）
export function drawMini(g, id, cx, by, hpx, o = {}) {
  const sp = SPR[id];
  if (!sp) return;
  const k = hpx / sp.bh;
  const img = o.sil ? sp.sil : pickMip(sp.levels, sp.W * k * V.dpr);
  g.save();
  g.translate(cx, by);
  if (o.rot) g.rotate(o.rot);
  const fl = o.flip ? -1 : 1;
  g.scale(fl * k * (o.sx ?? 1), k * (o.sy ?? 1));
  const ax = o.ax ?? 0.5, ay = o.ay ?? 1;
  g.drawImage(img, 0, 0, img.width, img.height, -(sp.box.x0 + ax * sp.bw), -(sp.box.y0 + ay * sp.bh), sp.W, sp.H);
  g.restore();
}
// 外わくの幅・高さの大きいほうを m px に
export function fitMini(id, m) { const sp = SPR[id]; return sp ? m * sp.bh / Math.max(sp.bw, sp.bh) : m; }

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ---- 候補のカード ----
// sizes: 場面の中で一番小さい物〜大きい物を、カードの中で 0.42〜1.0 の大きさで（対数で）見せる
export function cardSizes(sc) {
  const L = sc.cands.map(c => { const d = dims(c.item, c.s ?? 1); return Math.log(Math.max(d.w, d.h)); });
  const lo = Math.min(...L), hi = Math.max(...L);
  return L.map(l => 0.32 + 0.68 * (hi > lo ? (l - lo) / (hi - lo) : 1));
}
export function drawCards(g, sc, st, t) {
  const off = UI.trayOffset();
  if (off > UI.trayH + 20) return;
  const u = UI.u;
  // たな
  g.save();
  g.translate(0, off);
  const ty = V.H - UI.trayH;
  const tg = g.createLinearGradient(0, ty - 30 * u, 0, V.H);
  tg.addColorStop(0, 'rgba(255,248,236,0)'); tg.addColorStop(0.18, 'rgba(255,246,230,0.55)'); tg.addColorStop(1, 'rgba(240,226,204,0.85)');
  g.fillStyle = tg; g.fillRect(0, ty - 30 * u, V.W, UI.trayH + 30 * u);
  const sizes = cardSizes(sc);
  st.order.forEach((ci, i) => {
    const c = UI.cards[i], cand = sc.cands[ci];
    const out = st.out === ci;
    const press = st.press === i ? 1 : 0;
    const bob = Math.sin(t * 1.6 + i * 2.1) * 3 * u;
    const lift = (st.hover === i ? -6 : 0) * u;
    g.save();
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2 + bob + lift;
    g.translate(cx, cy);
    const sc2 = 1 - press * 0.05;
    g.scale(sc2, sc2);
    // かげ
    g.fillStyle = 'rgba(60,40,20,0.18)'; rrect(g, -c.w / 2 + 4 * u, -c.h / 2 + 10 * u, c.w, c.h, 26 * u); g.fill();
    // カード
    const cg = g.createLinearGradient(0, -c.h / 2, 0, c.h / 2);
    cg.addColorStop(0, '#fffdf8'); cg.addColorStop(1, '#f3e9da');
    g.fillStyle = cg; rrect(g, -c.w / 2, -c.h / 2, c.w, c.h, 26 * u); g.fill();
    g.strokeStyle = st.tried.has(ci) && !out ? 'rgba(255,170,90,0.75)' : 'rgba(200,180,150,0.6)';
    g.lineWidth = 3 * u; g.stroke();
    // 中身
    const inner = Math.min(c.w, c.h) * 0.78;
    const m = inner * sizes[ci];
    const sp = SPR[cand.item];
    if (sp) {
      const r = cardFit(cand, m, c.w);
      const by = c.h / 2 - 22 * u;
      // 床のかげ
      g.fillStyle = 'rgba(80,60,40,0.16)';
      g.beginPath(); g.ellipse(0, by, Math.min(c.w * 0.42, r.w * 0.55), 8 * u, 0, 0, TAU); g.fill();
      g.globalAlpha = out ? 0.16 : 1;
      if (r.turn) drawMini(g, cand.item, 0, by - r.h / 2, r.hpx, { sil: out, rot: -cand.cardRot, ax: 0.5, ay: 0.5 });
      else drawMini(g, cand.item, 0, by, r.hpx, { sil: out });
      g.globalAlpha = 1;
    }
    g.restore();
  });
  g.restore();
}
export function hitCard(x, y) {
  const off = UI.trayOffset();
  if (off > 20) return -1;
  for (let i = 0; i < 3; i++) {
    const c = UI.cards[i];
    if (x > c.x - 12 && x < c.x + c.w + 12 && y > c.y - 16 && y < c.y + c.h + 20) return i;
  }
  return -1;
}
// カードの中の物の画面上の位置と大きさ（飛び出すときに使う）
export function cardItemRect(sc, i, ci) {
  const c = UI.cards[i], u = UI.u;
  const sizes = cardSizes(sc);
  const inner = Math.min(c.w, c.h) * 0.78;
  const m = inner * sizes[ci];
  const r = cardFit(sc.cands[ci], m, c.w);
  return { cx: c.x + c.w / 2, by: c.y + c.h - 22 * u + UI.trayOffset(), hpx: r.h, turn: r.turn };
}
// カードの中の絵の大きさ（cardRot で横だおしの絵は縦横を入れかえる）。hpx は drawMini に渡す値、w/h は見た目の幅と高さ
export function cardFit(cand, m, cw) {
  const sp = SPR[cand.item];
  const turn = !!cand.cardRot;
  const asp = turn ? sp.bh / sp.bw : sp.bw / sp.bh;
  let h = asp > 1 ? m / asp : m;
  if (h * asp > cw * 0.86) h = cw * 0.86 / asp;
  return { turn, w: h * asp, h, hpx: turn ? h * sp.bh / sp.bw : h };
}

// ---- 思い浮かべの吹き出し ----
// head: 頭の画面位置, side: 吹き出しを出す向き
export function drawBubble(g, sc, head, t, a) {
  if (a <= 0.01) return;
  const u = UI.u;
  const bw = 300 * u, bh = 220 * u;
  // 置き場所：頭の右上。画面からはみ出さないように
  let bx = head[0] + 60 * u, by = head[1] - bh - 70 * u;
  bx = clamp(bx, 20 * u, V.W - bw - 130 * u);
  by = clamp(by, 20 * u, V.H - UI.trayH - bh - 30 * u);
  const fy = Math.sin(t * 1.4) * 5 * u;
  by += fy;
  g.save();
  g.globalAlpha = a;
  const pop = E.ob(clamp(a));
  // つながりの小さい丸
  const cx = bx + bw * 0.25, cy = by + bh;
  for (let i = 0; i < 3; i++) {
    const k = (i + 1) / 4;
    const x = lerp(cx, head[0] + 10 * u, k), y = lerp(cy, head[1] - 10 * u, k);
    cloud(g, x, y, (14 - i * 4) * u * pop, true);
  }
  g.translate(bx + bw / 2, by + bh / 2);
  g.scale(pop, pop);
  // 雲の形
  g.save();
  g.shadowColor = 'rgba(40,40,80,0.28)'; g.shadowBlur = 18 * u; g.shadowOffsetY = 6 * u;
  g.fillStyle = '#fffefb';
  cloudShape(g, 0, 0, bw, bh); g.fill();
  g.restore();
  g.save();
  cloudShape(g, 0, 0, bw * 0.98, bh * 0.98); g.clip();
  drawWish(g, sc, t, bw, bh, u);
  g.restore();
  g.restore();
  return { x: bx, y: by, w: bw, h: bh };
}
function cloud(g, x, y, r, outline) {
  g.fillStyle = '#fffefb'; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.fill();
  if (outline) { g.strokeStyle = 'rgba(180,170,200,0.55)'; g.lineWidth = 2; g.stroke(); }
}
function cloudShape(g, ox, oy, w, h) {
  // もこもこの雲：まわりの丸＋まんなかの楕円（重ねて塗る）
  g.beginPath();
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + 0.2;
    const cx = ox + Math.cos(a) * w * 0.34, cy = oy + Math.sin(a) * h * 0.3;
    const r = Math.min(w, h) * (0.24 + 0.04 * Math.sin(i * 2.3));
    g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, TAU);
  }
  g.moveTo(ox + w * 0.4, oy); g.ellipse(ox, oy, w * 0.4, h * 0.34, 0, 0, TAU);
}

// 「？」の影（ほしい物のかたち）
function blob(g, path, t, u, qx, qy, qs = 1) {
  g.save();
  g.shadowColor = 'rgba(30,40,70,0.55)'; g.shadowBlur = 10 * u;
  g.fillStyle = 'rgba(52,62,92,0.88)';
  path(); g.fill();
  g.restore();
  const pulse = 1 + 0.08 * Math.sin(t * 3);
  g.save();
  g.translate(qx, qy); g.scale(pulse * qs, pulse * qs);
  g.font = `bold ${46 * u}px "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.fillText('?', 0, 2 * u);
  g.restore();
}

function drawWish(g, sc, t, bw, bh, u) {
  const who = sc.who;
  const w = sc.wish;
  const fl = (SPR[who].meta.face || 1) !== 1;
  const base = bh * 0.3;
  switch (w) {
    case 'bath': {
      // 湯船の影にすわって、湯気
      const hh = bh * 0.42;
      drawMini(g, who, -bw * 0.02, base - hh * 0.05, hh, { flip: fl });
      blob(g, () => { rrBlob(g, -bw * 0.3, base - hh * 0.42, bw * 0.6, hh * 0.62, 22 * u); }, t, u, 0, base - hh * 0.1);
      wave(g, -bw * 0.3, base - hh * 0.42, bw * 0.6, t, u);
      steam(g, -bw * 0.18, base - hh * 0.6, t, u); steam(g, bw * 0.16, base - hh * 0.65, t + 1, u);
      break;
    }
    case 'house': {
      const hh = bh * 0.4;
      blob(g, () => { g.beginPath(); g.moveTo(-bw * 0.05, base); g.lineTo(-bw * 0.05, base - hh * 0.95); g.lineTo(bw * 0.15, base - hh * 1.45); g.lineTo(bw * 0.35, base - hh * 0.95); g.lineTo(bw * 0.35, base); g.closePath(); }, t, u, bw * 0.15, base - hh * 0.62);
      drawMini(g, who, -bw * 0.22, base, hh * 0.85, { flip: fl });
      break;
    }
    case 'ride': case 'drive': {
      const hh = bh * 0.38;
      const vx = Math.sin(t * 2) * 3 * u;
      g.save(); g.translate(vx, 0);
      g.save();
      g.beginPath(); g.rect(-bw, -bh, bw * 2, base - hh * 0.3 + bh); g.clip();
      drawMini(g, who, -bw * 0.02, base + hh * (w === 'ride' ? 0.6 : 0.25), w === 'ride' ? bh * 0.62 : hh * 1.15, { flip: fl });
      g.restore();
      blob(g, () => {
        rrBlob(g, -bw * 0.32, base - hh * 0.42, bw * 0.64, hh * 0.5, 14 * u);
        g.moveTo(-bw * 0.17 + 15 * u, base + 4 * u); g.arc(-bw * 0.17, base + 4 * u, 15 * u, 0, TAU);
        g.moveTo(bw * 0.17 + 15 * u, base + 4 * u); g.arc(bw * 0.17, base + 4 * u, 15 * u, 0, TAU);
      }, t, u, 0, base - hh * 0.17, 0.8);
      g.restore();
      speedLines(g, -bw * 0.36, base - hh * 0.25, t, u);
      break;
    }
    case 'eat': {
      const hh = bh * 0.52;
      drawMini(g, who, -bw * 0.12, base + hh * 0.05, hh, { flip: fl });
      blob(g, () => { g.beginPath(); g.ellipse(bw * 0.25, base - hh * 0.55, bw * 0.1, bw * 0.1, 0, 0, TAU); }, t, u, bw * 0.25, base - hh * 0.55, 0.7);
      break;
    }
    case 'icecream': {
      const hh = bh * 0.62;
      drawMini(g, who, -bw * 0.12, base + hh * 0.12, hh, { flip: fl });
      blob(g, () => { g.beginPath(); g.moveTo(bw * 0.12, base - hh * 0.62); g.lineTo(bw * 0.32, base - hh * 0.62); g.lineTo(bw * 0.22, base - hh * 0.18); g.closePath(); g.moveTo(bw * 0.32, base - hh * 0.64); g.arc(bw * 0.22, base - hh * 0.66, bw * 0.1, 0, Math.PI, true); }, t, u, bw * 0.22, base - hh * 0.6, 0.7);
      break;
    }
    case 'carry': {
      const hh = bh * 0.24;
      drawMini(g, who, -bw * 0.05, base + 6 * u, hh * 1.3, { flip: fl });
      blob(g, () => { g.beginPath(); g.ellipse(bw * 0.02, base - hh * 1.35, bw * 0.12, bw * 0.1, 0, 0, TAU); }, t + Math.sin(t * 4) * 0.2, u, bw * 0.02, base - hh * 1.35, 0.7);
      // あしあとの点線（おうちへ）
      g.fillStyle = 'rgba(120,90,60,0.6)';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-bw * 0.4 + i * 14 * u, base + 8 * u, 3 * u, 0, TAU); g.fill(); }
      g.fillStyle = '#3a281a'; g.beginPath(); g.ellipse(-bw * 0.43, base + 8 * u, 12 * u, 5 * u, 0, 0, TAU); g.fill();
      break;
    }
    case 'sleep': {
      const hh = bh * 0.25;
      blob(g, () => { rrBlob(g, -bw * 0.32, base - hh * 0.4, bw * 0.64, hh * 0.65, 12 * u); }, t, u, bw * 0.12, base - hh * 0.05, 0.7);
      drawMini(g, who, -bw * 0.06, base - hh * 0.35, bw * 0.17, { rot: -Math.PI / 2, ax: 0.5, ay: 0.5, flip: fl });
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.5 + i / 3) % 1;
        g.strokeStyle = `rgba(120,150,220,${0.9 * (1 - k)})`; g.lineWidth = 2.5 * u;
        g.beginPath(); g.arc(-bw * 0.22 + k * 30 * u, base - hh * 1.2 - k * 50 * u, (5 + k * 8) * u, 0, TAU); g.stroke();
      }
      break;
    }
    case 'fly': {
      const hh = bh * 0.42;
      const fyy = Math.sin(t * 1.8) * 6 * u;
      g.strokeStyle = 'rgba(52,62,92,0.88)'; g.lineWidth = 2.5 * u;
      g.beginPath(); g.moveTo(bw * 0.02, base - hh * 0.95 + fyy); g.lineTo(bw * 0.12, base - hh * 1.45 + fyy); g.stroke();
      blob(g, () => { g.beginPath(); g.ellipse(bw * 0.14, base - hh * 1.85 + fyy, bw * 0.12, bw * 0.14, 0, 0, TAU); }, t, u, bw * 0.14, base - hh * 1.85 + fyy, 0.7);
      drawMini(g, who, -bw * 0.02, base + fyy - hh * 0.05, hh, { flip: fl });
      // 足もとの雲
      g.fillStyle = 'rgba(200,220,245,0.9)';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-bw * 0.25 + i * bw * 0.16, base + hh * 0.22, 16 * u, 0, TAU); g.fill(); }
      break;
    }
    case 'high': {
      const hh = bh * 0.3;
      // 太陽
      g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(bw * 0.3, -bh * 0.22, 16 * u, 0, TAU); g.fill();
      g.strokeStyle = '#ffd34d'; g.lineWidth = 3 * u;
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.5; g.beginPath(); g.moveTo(bw * 0.3 + Math.cos(a) * 21 * u, -bh * 0.22 + Math.sin(a) * 21 * u); g.lineTo(bw * 0.3 + Math.cos(a) * 28 * u, -bh * 0.22 + Math.sin(a) * 28 * u); g.stroke(); }
      blob(g, () => { rrBlob(g, -bw * 0.16, base - hh * 1.1, bw * 0.3, hh * 1.1 + 16 * u, 8 * u); }, t, u, -bw * 0.01, base - hh * 0.4, 0.7);
      drawMini(g, who, -bw * 0.01, base - hh * 1.1, hh * 0.85, { flip: fl });
      g.fillStyle = 'rgba(120,160,90,0.6)'; g.fillRect(-bw * 0.5, base + 14 * u, bw, 6 * u);
      break;
    }
    case 'spout': {
      const hh = bh * 0.22;
      // 海
      g.fillStyle = 'rgba(80,150,210,0.5)'; g.fillRect(-bw * 0.5, base + 4 * u, bw, bh);
      drawMini(g, who, 0, base + hh * 0.5, hh * 1.3, { flip: true });
      // しおふき
      const sx = -bw * 0.13;
      g.strokeStyle = 'rgba(120,190,255,0.9)'; g.lineWidth = 6 * u; g.lineCap = 'round';
      g.beginPath(); g.moveTo(sx, base - hh * 0.3); g.lineTo(sx, base - hh * 2.2); g.stroke();
      g.fillStyle = 'rgba(160,210,255,0.9)';
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.5; g.beginPath(); g.arc(sx + Math.cos(a) * 12 * u, base - hh * 2.2 + Math.sin(a) * 6 * u, 5 * u, 0, TAU); g.fill(); }
      const by = Math.sin(t * 3) * 3 * u;
      blob(g, () => { g.beginPath(); g.arc(sx, base - hh * 2.2 - 24 * u + by, 22 * u, 0, TAU); }, t, u, sx, base - hh * 2.2 - 24 * u + by, 0.65);
      break;
    }
  }
}
function rrBlob(g, x, y, w, h, r) { rrect(g, x, y, w, h, r); }
function wave(g, x, y, w, t, u) {
  g.strokeStyle = 'rgba(160,210,255,0.95)'; g.lineWidth = 3 * u;
  g.beginPath();
  for (let i = 0; i <= 20; i++) { const xx = x + i / 20 * w; g.lineTo(xx, y + 4 * u + Math.sin(i * 0.9 + t * 3) * 2.5 * u); }
  g.stroke();
}
function steam(g, x, y, t, u) {
  g.strokeStyle = 'rgba(170,175,200,0.7)'; g.lineWidth = 3 * u; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 12; i++) { const k = i / 12; g.lineTo(x + Math.sin(k * 7 + t * 2.5) * 6 * u, y - k * 36 * u); }
  g.stroke();
}
function speedLines(g, x, y, t, u) {
  g.strokeStyle = 'rgba(120,130,170,0.6)'; g.lineWidth = 3 * u; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const k = (t * 1.5 + i * 0.33) % 1;
    g.globalAlpha = 1 - k;
    g.beginPath(); g.moveTo(x - k * 30 * u, y + (i - 1) * 14 * u); g.lineTo(x - k * 30 * u - 22 * u, y + (i - 1) * 14 * u); g.stroke();
  }
  g.globalAlpha = 1;
}

// ---- ボタン ----
export function drawButtons(g, st, t, got, total) {
  const u = UI.u;
  // 図鑑（本のアイコン＋集めたシールの小さな点）
  const z = UI.zb;
  const bump = 1 + 0.25 * Math.sin(Math.min(1, z.bump) * Math.PI);
  g.save();
  g.translate(z.x, z.y); g.scale(bump, bump);
  g.fillStyle = 'rgba(40,30,20,0.2)'; g.beginPath(); g.arc(3 * u, 5 * u, z.r, 0, TAU); g.fill();
  const bgc = g.createLinearGradient(0, -z.r, 0, z.r); bgc.addColorStop(0, '#fff8ec'); bgc.addColorStop(1, '#f2dcc0');
  g.fillStyle = bgc; g.beginPath(); g.arc(0, 0, z.r, 0, TAU); g.fill();
  g.strokeStyle = '#e0b98a'; g.lineWidth = 3 * u; g.stroke();
  // 本
  const bw = z.r * 0.62, bh = z.r * 0.72;
  g.fillStyle = '#e8574f'; rrect(g, -bw, -bh * 0.55, bw * 0.98, bh * 1.1, 5 * u); g.fill();
  g.fillStyle = '#4a8fe0'; rrect(g, bw * 0.02, -bh * 0.55, bw * 0.98, bh * 1.1, 5 * u); g.fill();
  g.fillStyle = '#fff'; rrect(g, -bw * 0.85, -bh * 0.42, bw * 0.75, bh * 0.85, 3 * u); g.fill(); rrect(g, bw * 0.1, -bh * 0.42, bw * 0.75, bh * 0.85, 3 * u); g.fill();
  g.save(); g.translate(-bw * 0.47, 0); g.scale(u * 1.1, u * 1.1); g.fillStyle = '#ff6b93'; heart(g); g.restore();
  g.save(); g.translate(bw * 0.48, 0); g.scale(u * 1.1, u * 1.1); g.fillStyle = '#ffc93a'; star(g, 8); g.restore();
  g.restore();
  // 集めた数を点で（数字は出さない）
  for (let i = 0; i < total; i++) {
    const a = Math.PI * 0.5 + (i - (total - 1) / 2) * 0.22;
    const x = z.x + Math.cos(a) * (z.r + 12 * u), y = z.y + Math.sin(a) * (z.r + 12 * u);
    g.fillStyle = i < got ? '#ffb02e' : 'rgba(255,255,255,0.55)';
    g.strokeStyle = 'rgba(120,80,30,0.4)'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 5 * u, 0, TAU); g.fill(); g.stroke();
  }
  // つぎへ
  const n = UI.nb;
  if (n.on > 0.02) {
    const p = E.ob(clamp(n.on));
    const pulse = 1 + 0.06 * Math.sin(n.t * 4);
    g.save(); g.translate(n.x, n.y); g.scale(p * pulse, p * pulse);
    g.fillStyle = 'rgba(30,60,20,0.25)'; g.beginPath(); g.arc(4 * u, 6 * u, n.r, 0, TAU); g.fill();
    const gc = g.createLinearGradient(0, -n.r, 0, n.r); gc.addColorStop(0, '#8ee26a'); gc.addColorStop(1, '#3fae3a');
    g.fillStyle = gc; g.beginPath(); g.arc(0, 0, n.r, 0, TAU); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 5 * u; g.stroke();
    g.fillStyle = '#fff';
    const a = n.r * 0.5;
    g.beginPath(); g.moveTo(-a * 0.55, -a * 0.8); g.lineTo(a * 0.75, 0); g.lineTo(-a * 0.55, a * 0.8); g.closePath();
    g.lineJoin = 'round'; g.lineWidth = 8 * u; g.strokeStyle = '#fff'; g.stroke(); g.fill();
    g.restore();
  }
}
export function star(g, r) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const b = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; g.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
  g.closePath(); g.fill();
}
export function hitZukanBtn(x, y) { const z = UI.zb; return Math.hypot(x - z.x, y - z.y) < z.r + 16; }
export function hitNextBtn(x, y) { const n = UI.nb; return n.on > 0.5 && Math.hypot(x - n.x, y - n.y) < n.r + 20; }

// ---- 図鑑の画面 ----
export const ZB = { open: 0, target: 0, cells: [] };
export function layoutZukan(n) {
  const u = UI.u, W = V.W, H = V.H;
  const cols = 4, rows = Math.ceil(n / cols);
  const pad = 40 * u, top = 120 * u;
  const cw = (W - pad * 2 - (cols - 1) * 24 * u) / cols;
  const chh = (H - top - pad - (rows - 1) * 24 * u) / rows;
  const ch = Math.min(chh, cw * 0.8);
  const total = rows * ch + (rows - 1) * 24 * u;
  const y0 = top + (H - top - pad - total) / 2;
  ZB.cells = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = (i / cols) | 0;
    ZB.cells.push({ x: pad + c * (cw + 24 * u), y: y0 + r * (ch + 24 * u), w: cw, h: ch });
  }
  ZB.close = { x: W - 70 * u, y: 66 * u, r: 46 * u };
}
export function drawZukan(g, scenes, got, thumbs, t) {
  const a = E.o(ZB.open);
  if (a < 0.01) return;
  const u = UI.u;
  g.save();
  g.globalAlpha = a;
  // 紙のページ
  const bg = g.createLinearGradient(0, 0, 0, V.H);
  bg.addColorStop(0, '#fbf3e4'); bg.addColorStop(1, '#efdfc4');
  g.fillStyle = bg; g.fillRect(0, 0, V.W, V.H);
  g.fillStyle = 'rgba(180,140,90,0.08)';
  for (let y = 0; y < V.H; y += 28 * u) g.fillRect(0, y, V.W, 1.5 * u);
  // 見出しの飾り（文字なし）：ハートと星
  g.save(); g.translate(V.W / 2 - 40 * u, 62 * u); g.scale(2.6 * u, 2.6 * u); g.fillStyle = '#ff6b93'; heart(g); g.restore();
  g.save(); g.translate(V.W / 2 + 40 * u, 62 * u); g.fillStyle = '#ffc93a'; star(g, 24 * u); g.restore();
  const off = (1 - a) * 60 * u;
  scenes.forEach((sc, i) => {
    const c = ZB.cells[i];
    if (!c) return;
    const have = got.has(sc.id);
    g.save();
    g.translate(0, off);
    const wob = have ? Math.sin(t * 1.2 + i) * 0.012 : 0;
    g.translate(c.x + c.w / 2, c.y + c.h / 2); g.rotate(wob + ((i * 37) % 7 - 3) * 0.006);
    g.fillStyle = 'rgba(80,50,20,0.18)'; rrect(g, -c.w / 2 + 4 * u, -c.h / 2 + 8 * u, c.w, c.h, 18 * u); g.fill();
    g.fillStyle = have ? '#ffffff' : '#ede3d2'; rrect(g, -c.w / 2, -c.h / 2, c.w, c.h, 18 * u); g.fill();
    const m = 10 * u;
    g.save(); rrect(g, -c.w / 2 + m, -c.h / 2 + m, c.w - m * 2, c.h - m * 2, 12 * u); g.clip();
    if (have && thumbs[sc.id]) {
      g.drawImage(thumbs[sc.id], -c.w / 2 + m, -c.h / 2 + m, c.w - m * 2, c.h - m * 2);
    } else {
      g.fillStyle = have ? '#dfe9f2' : '#e2d6c2'; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      // まだの場面：依頼者だけ（影）＋？
      const sp = SPR[sc.who];
      if (sp) {
        const hh = fitMini(sc.who, c.h * 0.6);
        g.globalAlpha = have ? 1 : 0.32;
        drawMini(g, sc.who, -c.w * 0.12, c.h * 0.34, hh, { sil: !have, flip: (sp.meta.face || 1) !== 1 });
        g.globalAlpha = 1;
      }
      if (!have) {
        g.font = `bold ${54 * u}px "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(150,120,90,0.55)'; g.fillText('?', c.w * 0.25, 0);
      }
    }
    g.restore();
    if (have) {
      // シールの星
      g.save(); g.translate(c.w / 2 - 18 * u, -c.h / 2 + 18 * u); g.rotate(t * 0.3 + i);
      g.fillStyle = '#ffc93a'; g.strokeStyle = '#fff'; g.lineWidth = 3 * u; star(g, 18 * u); g.stroke(); g.fill(); g.restore();
    }
    g.restore();
  });
  // とじる（×ではなく、もどる矢印）
  const cb = ZB.close;
  g.save(); g.translate(cb.x, cb.y);
  g.fillStyle = 'rgba(40,30,20,0.2)'; g.beginPath(); g.arc(3 * u, 5 * u, cb.r, 0, TAU); g.fill();
  g.fillStyle = '#7cc3ff'; g.beginPath(); g.arc(0, 0, cb.r, 0, TAU); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4 * u; g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 8 * u; g.lineCap = 'round'; g.lineJoin = 'round';
  const r = cb.r * 0.42;
  g.beginPath(); g.moveTo(r * 0.6, -r); g.lineTo(-r * 0.5, 0); g.lineTo(r * 0.6, r); g.stroke();
  g.restore();
  g.restore();
}
export function hitZukan(x, y) {
  if (ZB.open < 0.6) return null;
  const cb = ZB.close;
  if (Math.hypot(x - cb.x, y - cb.y) < cb.r + 16) return 'close';
  for (let i = 0; i < ZB.cells.length; i++) {
    const c = ZB.cells[i];
    if (x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h) return i;
  }
  return 'bg';
}

// 読みこみ中
export function drawLoading(g, p, t) {
  g.fillStyle = '#cfe6f7'; g.fillRect(0, 0, V.W, V.H);
  const u = UI.u, cx = V.W / 2, cy = V.H / 2, r = 70 * u;
  g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 14 * u; g.lineCap = 'round';
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
  g.strokeStyle = '#ffb02e';
  g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p)); g.stroke();
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + i * TAU / 3;
    g.fillStyle = ['#ff6b93', '#59c7ff', '#7be38a'][i];
    g.beginPath(); g.arc(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, 10 * u, 0, TAU); g.fill();
  }
}
