// 描画：カメラ（シフトレンズのピンホール）・空・床・遠景・影・品物・仕上げ
import { mkCanvas, ctx2, pickMip, litSprite, rgb, itemTile, scaled } from './assets.js';
import { TEX, ridge, skyline, rng } from './textures.js';

// ---------------- カメラ ----------------
// z=0 の面（主役の立つ面）は「中心 cx,cy・1m あたり s px」で写る。
// eyeK: 目の高さ（画面の高さに対する割合、中心より上が＋）。persp: 奥行きの強さ（大きいほど望遠）
export class Camera {
  constructor() {
    this.W = 1366; this.H = 1024;
    this.cx = 0; this.cy = 1; this.s = 200; this.eyeK = 0.1; this.persp = 1.6;
    this.eyeMin = 0.0005; this.eyeAbs = null; this.sx = 0; this.sy = 0;
    this.update();
  }
  update() {
    this.Vh = this.H / this.s;
    let eye = this.eyeAbs != null ? this.eyeAbs : this.cy + this.eyeK * this.Vh;
    this.eyeY = Math.max(this.eyeMin, eye);
    this.D = this.persp * this.Vh;
    this.Yh = this.H / 2 + (this.cy - this.eyeY) * this.s + this.sy;
  }
  k(z) { return this.D / (this.D + z); }
  X(x, z = 0) { return this.W / 2 + (x - this.cx) * this.s * this.D / (this.D + z) + this.sx; }
  Y(y, z = 0) { return this.Yh + (this.eyeY - y) * this.s * this.D / (this.D + z); }
  floorZ(Y) { return this.eyeY * this.s * this.D / Math.max(1e-6, Y - this.Yh) - this.D; }
  // 画面の点 → z=0 面の世界座標
  unX(X) { return (X - this.W / 2 - this.sx) / this.s + this.cx; }
  unY(Y) { return this.cy - (Y - this.H / 2 - this.sy) / this.s; }
}

// ---------------- 描画 ----------------
export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.g = ctx2(canvas);
    this.cam = new Camera();
    this.buf = null; this.shBuf = null;
    this.style = null; this.t = 0;
    this.patterns = {};
    this.far = {};
  }
  resize(W, H, dpr) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    this.cam.W = W; this.cam.H = H;
    this.buf = mkCanvas(this.cv.width, this.cv.height);
    this.small = mkCanvas(this.cv.width / 6, this.cv.height / 6);
    this.vign = null;
    this.setShadowRes(3);
  }
  setShadowRes(f) {
    this.shF = f;
    this.shBuf = mkCanvas(this.W / f, this.H / f);
    this.shG = ctx2(this.shBuf);
  }
  setStyle(st) {
    this.style = st;
    const p = st.params;
    this.setShadowRes(Math.max(1.5, Math.min(8, p.shadow.soft)));
    const R = rng(st.seed + 5);
    this.far = {
      ridge1: ridge(st.seed + 1, 160, 0.55, 0.02, 0.1),
      ridge2: ridge(st.seed + 2, 160, 0.6, 0.0, 0.06),
      trees: ridge(st.seed + 3, 300, 0.75, 0.01, 0.03),
      city: skyline(st.seed + 4),
      bokeh: Array.from({ length: 26 }, () => ({ x: R(), y: R() * 0.5, r: 0.02 + R() * 0.06, c: R() })),
      seaZ: 0,
    };
  }
  pat(name) {
    if (!this.patterns[name]) this.patterns[name] = this.g.createPattern(TEX[name], 'repeat');
    return this.patterns[name];
  }

  // 1フレーム
  frame(scene, t) {
    this.t = t;
    const g = this.g, cam = this.cam, st = this.style, p = st.params;
    cam.update();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // 背景（ピンぼけするときは小さく描いて広げる）
    const dof = p.cam.dof || 0;
    if (dof >= 2 && st.set !== 'studio') {
      const f = Math.min(8, 1 + dof * 0.7);
      const bw = Math.max(16, Math.round(this.W / f)), bh = Math.max(16, Math.round(this.H / f));
      if (!this.bgS || this.bgS.width !== bw) { this.bgS = mkCanvas(bw, bh); this.bgSG = ctx2(this.bgS); }
      const sg = this.bgSG;
      sg.setTransform(bw / this.W, 0, 0, bh / this.H, 0, 0);
      this.bs = bw / this.W;
      this.drawBackdrop(sg, true);
      this.bs = this.dpr;
      g.drawImage(this.bgS, 0, 0, this.W, this.H);
      // 床は近くだけくっきり：ピンぼけした背景の上に、近い床をグラデーションでかさねる
      this.drawFloor(g, { nearOnly: true });
    } else {
      this.bs = this.dpr;
      this.drawBackdrop(g, false);
    }
    this.drawFloorLight(g);
    // 映りこみ
    if (p.floor.gloss > 0 && scene.ents) this.drawReflections(g, scene.ents, p.floor.gloss);
    // 影
    this.drawShadows(g, scene);
    // 床の上の水たまりなど
    if (scene.under) scene.under(g, this);
    // 品物（奥から）
    const ents = scene.ents.slice().sort((a, b) => (b.z - a.z) || ((a.order || 0) - (b.order || 0)));
    for (const e of ents) this.drawEnt(g, e);
    if (scene.over) scene.over(g, this);
    this.post(g, scene);
  }

  // ---------- 背景 ----------
  drawBackdrop(g, blurredPass) {
    const cam = this.cam, st = this.style, p = st.params, W = this.W, H = this.H;
    const set = st.set;
    const Yh = cam.Yh;
    if (set === 'studio') { this.drawStudio(g); return; }
    // 空
    const sky0 = p.sky[0], sky1 = p.sky[1];
    if (Yh > 0) {
      const gr = g.createLinearGradient(0, Math.min(0, Yh - H), 0, Yh);
      gr.addColorStop(0, rgb(sky0)); gr.addColorStop(1, rgb(sky1));
      g.fillStyle = gr; g.fillRect(0, 0, W, Math.min(H, Yh + 2));
      if (set !== 'underwater' && set !== 'room' && set !== 'table') this.drawSun(g, Yh);
      if (set !== 'underwater' && set !== 'room' && set !== 'table') this.drawClouds(g, Yh);
    }
    if (set === 'room') this.drawRoom(g);
    else if (set === 'table') this.drawTableBg(g, Yh);
    else if (Yh > -40 && Yh < H + 400) this.drawFar(g, Yh, set);
    this.drawFloor(g, {});
  }
  drawStudio(g) {
    const W = this.W, H = this.H, cam = this.cam, p = this.style.params;
    const warm = p.L.mul;
    const top = [0.86 * warm[0], 0.86 * warm[1], 0.86 * warm[2]];
    const gr = g.createLinearGradient(0, 0, 0, H);
    const hz = Math.max(0.05, Math.min(0.95, cam.Yh / H));
    gr.addColorStop(0, rgb(top.map(v => v * 0.82)));
    gr.addColorStop(Math.max(0, hz - 0.25), rgb(top));
    gr.addColorStop(Math.min(1, hz + 0.05), rgb(top.map(v => v * 0.97)));
    gr.addColorStop(1, rgb(top.map(v => v * 0.8)));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const sp = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, W * 0.6);
    sp.addColorStop(0, 'rgba(255,255,255,0.35)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.06; g.globalCompositeOperation = 'multiply';
    g.fillStyle = this.pat('paper'); g.fillRect(0, 0, W, H);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  drawSun(g, Yh) {
    const p = this.style.params, W = this.W, H = this.H;
    if (p.sunElev < -0.02) return;
    const sx = W / 2 + p.sunDir * W * 0.32, sy = Yh - p.sunElev * H * 1.1;
    const c = p.sunCol;
    const r = p.sunVisible ? H * 0.5 : H * 0.3;
    const gr = g.createRadialGradient(sx, sy, 0, sx, sy, r);
    gr.addColorStop(0, rgb(c, p.sunVisible ? 0.95 : 0.35));
    gr.addColorStop(0.08, rgb(c, p.sunVisible ? 0.55 : 0.2));
    gr.addColorStop(1, rgb(c, 0));
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gr; g.fillRect(sx - r, sy - r, r * 2, r * 2);
    if (p.sunVisible) {
      g.fillStyle = rgb([1, 0.98, 0.92], 0.95);
      g.beginPath(); g.arc(sx, sy, H * 0.018, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    this.sunXY = [sx, sy];
  }
  drawClouds(g, Yh) {
    const p = this.style.params, W = this.W, H = this.H, cam = this.cam;
    const img = TEX.clouds;
    const ch = H * 0.42, cw = ch * img.width / img.height;
    const off = ((-cam.cx * 0.02 - this.t * 4) % cw + cw) % cw;
    const night = p.sky[0][2] < 0.4 && p.sky[0][0] < 0.2;
    g.globalAlpha = p.light === '拡散光' ? 0.9 : night ? 0.25 : 0.75;
    for (let x = off - cw; x < W; x += cw) g.drawImage(img, x, Yh - ch * 0.95, cw, ch);
    // 地平線のもや
    g.globalAlpha = 1;
    const hz = g.createLinearGradient(0, Yh - H * 0.18, 0, Yh);
    hz.addColorStop(0, rgb(p.haze.col, 0)); hz.addColorStop(1, rgb(p.haze.col, Math.min(0.85, 0.25 + p.haze.amt * 0.6)));
    g.fillStyle = hz; g.fillRect(0, Yh - H * 0.18, W, H * 0.18 + 1);
  }
  drawFar(g, Yh, set) {
    const p = this.style.params, W = this.W, H = this.H, cam = this.cam, far = this.far;
    const hz = p.haze.col, sky1 = p.sky[1];
    const pan = cam.cx * 0.00001;
    const drawRidge = (pts, scale, col, par) => {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0, Yh + 2);
      const n = pts.length - 1;
      for (let i = 0; i <= 80; i++) {
        const u = ((i / 80) * 0.55 + par) % 1;
        const f = u * n, j = Math.floor(f), t = f - j;
        const v = pts[j] + (pts[Math.min(n, j + 1)] - pts[j]) * t;
        g.lineTo(i / 80 * W, Yh - v * H * scale);
      }
      g.lineTo(W, Yh + 2); g.closePath(); g.fill();
    };
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const night = set === 'citynight';
    if (set === 'plain' || set === 'park' || set === 'seaside') {
      drawRidge(far.ridge1, set === 'plain' ? 1.5 : 0.8, rgb(mix([0.35, 0.42, 0.5], sky1, 0.62 + p.haze.amt * 0.2)), 0.1 + pan);
      drawRidge(far.ridge2, set === 'plain' ? 1.2 : 0.6, rgb(mix([0.25, 0.34, 0.3], sky1, 0.45 + p.haze.amt * 0.2)), 0.3 + pan * 2);
    }
    if (set === 'park') drawRidge(far.trees, 1.3, rgb(mix([0.16, 0.26, 0.14], hz, 0.25 + p.haze.amt * 0.25)), 0.2 + pan * 4);
    if (set === 'street' || set === 'citynight') {
      const img = this.cityImg(night);
      const dw = W * 1.25, dh = img.height * dw / img.width;
      const off = ((-pan * 3 * dw) % dw + dw) % dw;
      for (let x = off - dw; x < W; x += dw) g.drawImage(img, x, Yh - dh + 1, dw, dh);
    }
    if (set === 'underwater') {
      // 上からの光の筋
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const x = W * (0.1 + i * 0.14) + Math.sin(this.t * 0.3 + i) * W * 0.03;
        const gr = g.createLinearGradient(0, 0, 0, Math.max(10, Yh));
        gr.addColorStop(0, 'rgba(160,230,255,0.14)'); gr.addColorStop(1, 'rgba(160,230,255,0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(x - W * 0.02, 0); g.lineTo(x + W * 0.03, 0); g.lineTo(x + W * 0.12, Yh); g.lineTo(x + W * 0.02, Yh); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
  }
  // まちなみ（2層・面の明暗・窓・空気遠近）を一度だけ絵にしておく
  cityImg(night) {
    const p = this.style.params, st = this.style;
    const key = st.seed + '|' + night + '|' + p.sky[1].join() + p.haze.col.join() + p.sunDir;
    if (this.cityC && this.cityKey === key) return this.cityC;
    const w = 1536, h = 200, c = mkCanvas(w, h), g = ctx2(c);
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const sky1 = p.sky[1], hz = p.haze.col;
    const sunR = (p.sunDir || 0) >= 0;
    const layers = night
      ? [{ seed: st.seed + 40, hs: 0.6, col: [0.16, 0.17, 0.26], haze: 0.25 }, { seed: st.seed + 41, hs: 1, col: [0.09, 0.1, 0.16], haze: 0.05 }]
      : [{ seed: st.seed + 40, hs: 0.62, col: mix([0.5, 0.54, 0.6], sky1, 0.62 + p.haze.amt * 0.2), haze: 0.4 },
         { seed: st.seed + 41, hs: 1, col: mix([0.36, 0.38, 0.42], sky1, 0.32 + p.haze.amt * 0.2), haze: 0.15 }];
    for (const L of layers) {
      const R = rng(L.seed);
      for (const b of skyline(L.seed)) {
        const bw = b.w * w * 1.4, bh = (0.12 + b.h * 0.8) * h * L.hs, x = b.x * w * 1.0, y = h - bh;
        const tone = 0.86 + b.lit * 0.24;
        const base = L.col.map(v => v * tone);
        // 正面と横の面
        g.fillStyle = rgb(base); g.fillRect(x, y, bw, bh + 1);
        const sw = bw * (0.18 + R() * 0.12);
        g.fillStyle = rgb(base.map(v => v * (night ? 0.8 : 0.78)));
        g.fillRect(sunR ? x + bw - sw : x, y, sw, bh + 1);
        if (!night) {
          const lg = g.createLinearGradient(0, y, 0, h);
          lg.addColorStop(0, rgb(p.sunCol, 0.12)); lg.addColorStop(1, rgb(p.sunCol, 0));
          g.fillStyle = lg; g.fillRect(sunR ? x : x + sw, y, bw - sw, bh);
        }
        // 屋上
        if (b.lit > 0.75 && bh > h * 0.3) { g.fillStyle = rgb(base.map(v => v * 0.9)); g.fillRect(x + bw * 0.45, y - h * 0.06, Math.max(1, bw * 0.04), h * 0.06); }
        else if (b.lit < 0.25 && bh > h * 0.25) { g.fillStyle = rgb(base); g.fillRect(x + bw * 0.2, y - bh * 0.12, bw * 0.55, bh * 0.12 + 1); }
        // 窓
        const fh = 4 + (L.hs < 1 ? 0 : 1), rows = Math.floor(bh / fh);
        const cols = Math.max(2, Math.round(bw / 5));
        for (let r = 1; r < rows; r++) {
          if (night) {
            for (let k = 0; k < cols; k++) {
              if (R() < 0.34) {
                g.fillStyle = R() < 0.8 ? 'rgba(255,212,140,0.85)' : 'rgba(200,230,255,0.75)';
                g.fillRect(x + (k + 0.25) * bw / cols, y + r * fh + 1, Math.max(1, bw / cols * 0.5), fh * 0.45);
              }
            }
          } else {
            g.fillStyle = 'rgba(0,0,0,0.07)'; g.fillRect(x, y + r * fh, bw, 1.2);
            if (R() < 0.15) { g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x, y + r * fh + 1.2, bw, fh - 1.2); }
          }
        }
      }
      // 空気遠近：上ほど空にとける
      const hg = g.createLinearGradient(0, h * (1 - L.hs), 0, h);
      hg.addColorStop(0, rgb(night ? [0.1, 0.12, 0.2] : hz, L.haze * 0.6)); hg.addColorStop(1, rgb(night ? [0.15, 0.13, 0.18] : hz, L.haze + (night ? 0.1 : 0.25)));
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = hg; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    }
    this.cityC = c; this.cityKey = key;
    return c;
  }
  drawRoom(g) {
    const cam = this.cam, W = this.W, H = this.H, p = this.style.params;
    const zw = 2.6; // 奥の壁
    const yb = cam.Y(0, zw), yt = cam.Y(2.8, zw);
    const wall = [0.86, 0.82, 0.74].map((v, i) => v * p.L.mul[i]);
    const gr = g.createLinearGradient(0, yt, 0, yb);
    gr.addColorStop(0, rgb(wall.map(v => v * 0.78))); gr.addColorStop(1, rgb(wall));
    g.fillStyle = gr; g.fillRect(0, Math.min(yt, 0) - 10, W, yb - Math.min(yt, 0) + 12);
    // 窓
    const wx0 = cam.X(-1.4 + (p.sunDir > 0 ? 2.2 : 0), zw), wx1 = cam.X(-0.2 + (p.sunDir > 0 ? 2.2 : 0), zw);
    const wy0 = cam.Y(2.2, zw), wy1 = cam.Y(0.9, zw);
    const sk = g.createLinearGradient(0, wy0, 0, wy1);
    sk.addColorStop(0, rgb(p.sky[0].map(v => Math.min(1, v * 1.25)))); sk.addColorStop(1, rgb(p.sky[1].map(v => Math.min(1, v * 1.15))));
    g.fillStyle = sk; g.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    g.strokeStyle = rgb(wall.map(v => v * 1.05)); g.lineWidth = Math.max(1, (wx1 - wx0) * 0.04);
    g.strokeRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
    g.beginPath(); g.moveTo((wx0 + wx1) / 2, wy0); g.lineTo((wx0 + wx1) / 2, wy1); g.moveTo(wx0, (wy0 + wy1) / 2); g.lineTo(wx1, (wy0 + wy1) / 2); g.stroke();
    // 幅木
    g.fillStyle = rgb(wall.map(v => v * 0.55));
    g.fillRect(0, cam.Y(0.08, zw), W, yb - cam.Y(0.08, zw) + 1);
    this.room = { zw, wx0, wx1, wy0, wy1 };
  }
  drawTableBg(g, Yh) {
    const W = this.W, H = this.H, p = this.style.params, far = this.far;
    const base = [0.55, 0.47, 0.4].map((v, i) => v * p.L.mul[i]);
    const gr = g.createLinearGradient(0, 0, 0, Math.max(1, Yh));
    gr.addColorStop(0, rgb(base.map(v => v * 0.7))); gr.addColorStop(1, rgb(base.map(v => v * 1.1)));
    g.fillStyle = gr; g.fillRect(0, 0, W, Math.max(0, Yh) + 2);
    // ぼけた光の玉
    g.globalCompositeOperation = 'lighter';
    for (const b of far.bokeh) {
      const x = b.x * W, y = Yh - (0.05 + b.y) * H, r = b.r * H;
      const gg = g.createRadialGradient(x, y, 0, x, y, r);
      const c = b.c < 0.5 ? '255,214,160' : '200,226,255';
      gg.addColorStop(0, `rgba(${c},0.16)`); gg.addColorStop(0.85, `rgba(${c},0.12)`); gg.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- 床 ----------
  floorKind() {
    switch (this.style.set) {
      case 'table': return { tex: 'table', T: 0.6, multi: false };
      case 'room': return { tex: 'wood', T: 1.0, multi: false };
      case 'park': return { tex: 'grass', T: 2.5, multi: true, macro: 'fields' };
      case 'street': return { tex: 'asphalt', T: 3, multi: true, macro: 'plaza' };
      case 'citynight': return { tex: 'asphalt', T: 3, multi: true, macro: 'plaza' };
      case 'seaside': return { tex: 'sand', T: 3, multi: true, sea: true };
      case 'plain': return { tex: 'grass', T: 3, multi: true, macro: 'fields' };
      case 'underwater': return { tex: 'sand', T: 3, multi: true };
      default: return { tex: 'paper', T: 3, multi: false };
    }
  }
  drawFloor(g0, opt) {
    const cam = this.cam, st = this.style, p = st.params, W = this.W, H = this.H;
    if (st.set === 'studio') return;
    const Yh = cam.Yh;
    if (Yh >= H) return;
    const bs = this.bs || this.dpr;
    let g = g0;
    if (opt.nearOnly) {
      // 近くの床だけ別の絵にかいて、遠くに向かってうすくする
      if (!this.nearC || this.nearC.width !== this.cv.width || this.nearC.height !== this.cv.height) { this.nearC = mkCanvas(this.cv.width, this.cv.height); this.nearG = ctx2(this.nearC); }
      g = this.nearG; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.clearRect(0, 0, this.nearC.width, this.nearC.height); g.setTransform(bs, 0, 0, bs, 0, 0);
    }
    const fk = this.floorKind();
    const y0 = Math.max(0, Yh + 0.5);
    // 層：タイルの画面上の大きさで 2 つの層をまぜる
    const kNear = cam.s; // z=0 で 1m あたり px
    const layers = [];
    if (fk.multi) {
      const want = 260; // タイルの見かけ px
      const lev = Math.log(want / (fk.T * kNear)) / Math.log(8);
      const l0 = Math.floor(lev), fr = lev - l0;
      layers.push({ T: fk.T * Math.pow(8, l0), a: 1, tex: fk.tex });
      layers.push({ T: fk.T * Math.pow(8, l0 + 1), a: fr, tex: (l0 + 1 >= 2 && fk.macro) ? fk.macro : fk.tex });
    } else layers.push({ T: fk.T, a: 1, tex: fk.tex });
    const seaZ = fk.sea ? Math.max(30, cam.Vh * 6) : Infinity;
    const tint = p.L.mul;
    // 帯ごとに描く
    let Y = y0;
    const strips = [];
    while (Y < H) {
      const dy = Math.max(1.5, (Y - Yh) * 0.045);
      strips.push([Y, Math.min(H, Y + dy)]);
      Y += dy;
    }
    for (const L of layers) {
      if (L.a <= 0.01) continue;
      const pat = this.pat(L.tex);
      const tp = TEX[L.tex].width;
      g.globalAlpha = L.a;
      for (const [ya, yb] of strips) {
        const ym = (ya + yb) / 2;
        const z = cam.floorZ(ym);
        if (z > seaZ) continue;
        if (opt.nearOnly && z > cam.Vh * 3.4) continue;
        const k = cam.s * cam.D / (cam.D + z);
        const dYdz = -cam.eyeY * cam.s * cam.D / Math.pow(cam.D + z, 2);
        const a = k * L.T / tp, d = dYdz * L.T / tp;
        const e = W / 2 + cam.sx - cam.cx * k, f = ym - z * dYdz;
        g.setTransform(a * bs, 0, 0, d * bs, e * bs, f * bs);
        const u0 = (0 - e) / a, u1 = (W - e) / a;
        const v0 = (ya - f) / d, v1 = (yb + 0.6 - f) / d;
        g.fillStyle = pat;
        g.fillRect(Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0));
      }
      g.setTransform(bs, 0, 0, bs, 0, 0);
    }
    g.globalAlpha = 1;
    // 海
    if (fk.sea && !opt.nearOnly) {
      const Ys = cam.Y(0, seaZ);
      if (Ys > Yh) {
        const gr = g.createLinearGradient(0, Yh, 0, Ys);
        gr.addColorStop(0, rgb([0.36, 0.52, 0.64].map((v, i) => v * 0.6 + p.sky[1][i] * 0.4)));
        gr.addColorStop(1, rgb([0.12, 0.38, 0.5].map((v, i) => v * tint[i])));
        g.fillStyle = gr; g.fillRect(0, Yh, W, Ys - Yh);
        // 波打ちぎわ
        g.fillStyle = 'rgba(255,255,255,0.55)';
        const wv = Math.max(1.5, (Ys - Yh) * 0.05);
        for (let i = 0; i < 3; i++) {
          g.globalAlpha = 0.5 - i * 0.14;
          g.beginPath();
          for (let x = 0; x <= W; x += 20) {
            const yy = Ys - wv * (i * 1.4) + Math.sin(x * 0.02 + this.t * (1.2 + i * 0.3) + i) * wv * 0.6;
            if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
          }
          g.lineTo(W, Ys + wv); g.lineTo(0, Ys + wv); g.closePath(); g.fill();
        }
        g.globalAlpha = 1;
        // 光のきらめき
        g.globalCompositeOperation = 'lighter';
        const R = rng(Math.floor(this.t * 3) + 9);
        for (let i = 0; i < 40; i++) {
          const x = R() * W, yy = Yh + Math.pow(R(), 2) * (Ys - Yh);
          g.fillStyle = 'rgba(255,250,230,0.5)'; g.fillRect(x, yy, 2 + R() * 6, 1);
        }
        g.globalCompositeOperation = 'source-over';
      }
    }
    // 色と霧
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgb(tint); g.fillRect(0, y0, W, H - y0);
    g.globalCompositeOperation = 'source-over';
    const hzA = Math.min(0.92, 0.3 + p.haze.amt * 0.7);
    const fogH = Math.min(H - y0, Math.max(H * 0.12, (H - Yh) * 0.35));
    const fg = g.createLinearGradient(0, y0, 0, y0 + fogH);
    fg.addColorStop(0, rgb(p.haze.col, hzA)); fg.addColorStop(1, rgb(p.haze.col, 0));
    g.fillStyle = fg; g.fillRect(0, y0, W, fogH);
    if (this.style.set === 'underwater') {
      g.fillStyle = rgb(p.haze.col, 0.35); g.fillRect(0, y0, W, H - y0);
    }
    if (opt.nearOnly) {
      const Ya = cam.Y(0, cam.Vh * 3.2), Yb = cam.Y(0, cam.Vh * 1.5);
      g.globalCompositeOperation = 'destination-in';
      const mg = g.createLinearGradient(0, Ya, 0, Math.max(Ya + 1, Yb));
      mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = mg; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      g0.drawImage(this.nearC, 0, 0, W, H);
    }
  }
  // 床の上の光（木もれ日・こうせん・光の筋）
  drawFloorLight(g) {
    const cam = this.cam, p = this.style.params, W = this.W, H = this.H;
    const Yh = Math.max(0, cam.Yh);
    if (this.style.set === 'studio' || Yh >= H) return;
    const fl = p.floor;
    const overlay = (tex, T, alpha, drift, op, fadePx = 0) => {
      const pat = this.pat(tex), tp = TEX[tex].width;
      g.globalCompositeOperation = op; g.globalAlpha = alpha;
      let Y = Yh + 1;
      while (Y < H) {
        const dy = Math.max(2, (Y - cam.Yh) * 0.08), ym = Y + dy / 2;
        const z = cam.floorZ(ym);
        const k = cam.s * cam.D / (cam.D + z);
        const dYdz = -cam.eyeY * cam.s * cam.D / Math.pow(cam.D + z, 2);
        const a = k * T / tp, d = dYdz * T / tp;
        // 模様が小さく見える遠くでは消していく（大きな場面で大きな模様にならないように）
        const px = k * T;
        g.globalAlpha = alpha * Math.max(0, Math.min(1, (px - fadePx) / (fadePx * 3)));
        if (g.globalAlpha <= 0.01) { Y += dy; continue; }
        const e = W / 2 + cam.sx - cam.cx * k + drift * k, f = ym - z * dYdz;
        g.setTransform(a * this.dpr, 0, 0, d * this.dpr, e * this.dpr, f * this.dpr);
        const u0 = (0 - e) / a, u1 = (W - e) / a, v0 = (Y - f) / d, v1 = (Y + dy + 0.6 - f) / d;
        g.fillStyle = pat;
        g.fillRect(Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0));
        Y += dy;
      }
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    };
    const sc = Math.max(0.5, cam.Vh * 0.5);
    // 木もれ日は木の大きさで決まる（場面がどんなに大きくても数mの模様）
    const Td = Math.min(sc * 1.5, 2.4);
    if (fl.dapple) {
      // 木のかげの中に、光のつぶ
      g.fillStyle = 'rgba(16,24,8,0.2)'; g.fillRect(0, Yh, W, H - Yh);
    }
    if (fl.dapple) overlay('dapple', Td, 0.42, Math.sin(this.t * 0.4) * Td * 0.04, 'lighter', 40);
    // 夕暮れのまち：道に街灯の光だまり（遠くは小さく、つぶつぶに）
    if (this.style.set === 'citynight') {
      overlay('lamps', 26, 0.6, 0, 'lighter', 6);
      if (cam.Vh > 60) overlay('lamps', 190, 0.35, 37, 'lighter', 6);
    }
    if (fl.caustic) overlay('caustic', sc * 2.2, 0.35 * fl.caustic, this.t * sc * 0.03, 'lighter');
    if (fl.beams) this.drawBeams(g);
  }
  drawBeams(g) {
    const W = this.W, H = this.H, p = this.style.params;
    const sx = this.sunXY ? this.sunXY[0] : W * (0.5 + p.sunDir * 0.3);
    const sy = this.sunXY ? Math.min(this.sunXY[1], -H * 0.1) : -H * 0.2;
    g.globalCompositeOperation = 'lighter';
    const R = rng(3);
    for (let i = 0; i < 6; i++) {
      const ang = -0.55 + i * 0.22 + Math.sin(this.t * 0.2 + i) * 0.02 + (R() - 0.5) * 0.1;
      const len = H * 1.6;
      const x1 = sx + Math.sin(ang) * len, y1 = sy + Math.cos(ang) * len;
      const wdt = 0.025 + R() * 0.04;
      const gr = g.createLinearGradient(sx, sy, x1, y1);
      const c = p.sunCol.map(v => Math.round(v * 255)).join(',');
      gr.addColorStop(0, `rgba(${c},0.12)`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(sx, sy);
      g.lineTo(sx + Math.sin(ang - wdt) * len, sy + Math.cos(ang - wdt) * len);
      g.lineTo(sx + Math.sin(ang + wdt) * len, sy + Math.cos(ang + wdt) * len);
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- 品物 ----------
  // 品物の見かけの位置（中心）
  entGeom(e) {
    const it = e.it, sp = it.spr, b = sp.box;
    const m = sp.mpp * (e.scale || 1);
    return {
      m,
      bw: (b.x1 - b.x0) * m, bh: (b.y1 - b.y0) * m,
      // 画像の左上から、実体の中心までのずれ（m）
      ox: ((b.x0 + b.x1) / 2) * m, oy: ((b.y0 + b.y1) / 2) * m,
      iw: sp.w * m, ih: sp.h * m,
    };
  }
  drawEnt(g, e) {
    if (e.hidden || e.alpha === 0) return;
    if (e.draw) { e.draw(g, this); return; }
    if (e.type === 'column') return this.drawColumn(g, e);
    if (e.type === 'row') return this.drawRowLOD(g, e);
    if (e.type === 'mass') return this.drawMass(g, e);
    const cam = this.cam, it = e.it, sp = it.spr;
    const G = this.entGeom(e);
    const k = cam.k(e.z || 0);
    const pxs = cam.s * k; // 1m あたり px
    const X = cam.X(e.x, e.z || 0), Y = cam.Y(e.y, e.z || 0);
    const iwp = G.iw * pxs;
    if (iwp < 0.6) return;
    if (X + iwp < -50 || X - iwp > this.W + 50) return;
    const ihp = G.ih * pxs;
    if (Y - ihp > this.H + 50 || Y + ihp < -50) return;
    const lit = e.lit || litSprite(it, this.style.L || { key: 'n' });
    let lv = pickMip(lit.levels, iwp * this.dpr * (e.blur ? 1 / (1 + e.blur) : 1));
    // 写真の画素より何倍も大きく写るときは、小さい段からなめらかに広げて「手前のボケ」に見せる（画素のギザギザを出さない）
    const mag = iwp * this.dpr / lit.levels[0].width;
    if (mag > 3) lv = pickMip(lit.levels, lit.levels[0].width / Math.min(3, mag / 5));
    g.save();
    g.translate(X, Y);
    if (e.rot) g.rotate(-e.rot);
    const sq = e.sq || 1;
    if (sq !== 1) {
      // つぶれ（底を支点に）
      g.translate(0, G.bh * pxs / 2);
      g.scale(1 + (1 - sq) * 0.7, sq);
      g.translate(0, -G.bh * pxs / 2);
    }
    if (e.sx2) g.scale(e.sx2, 1);
    if (e.flip) g.scale(-1, 1);
    g.globalAlpha = e.alpha == null ? 1 : e.alpha;
    g.drawImage(lv, -G.ox * pxs, -G.oy * pxs, G.iw * pxs, G.ih * pxs);
    if (e.tint) {
      // 怒り・ぬれなどの色（シルエットの中だけ）
      g.globalCompositeOperation = 'source-atop';
    }
    g.restore();
    if (e.tint && e.tintA > 0.01) this.drawTint(g, e, lv, G, X, Y, pxs);
  }
  drawTint(g, e, lv, G, X, Y, pxs) {
    // シルエットに色をかぶせる（小さい一時キャンバスで）
    const w = Math.max(2, Math.min(512, Math.round(G.iw * pxs))), h = Math.max(2, Math.min(512, Math.round(G.ih * pxs)));
    if (!this.tmp || this.tmp.width < w || this.tmp.height < h) { this.tmp = mkCanvas(Math.max(w, 256), Math.max(h, 256)); this.tmpG = ctx2(this.tmp); }
    const tg = this.tmpG;
    tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, w, h);
    tg.drawImage(lv, 0, 0, w, h);
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = e.tint; tg.fillRect(0, 0, w, h);
    g.save(); g.translate(X, Y); if (e.rot) g.rotate(-e.rot);
    const sq = e.sq || 1;
    if (sq !== 1) { g.translate(0, G.bh * pxs / 2); g.scale(1 + (1 - sq) * 0.7, sq); g.translate(0, -G.bh * pxs / 2); }
    if (e.flip) g.scale(-1, 1);
    g.globalAlpha = e.tintA; g.globalCompositeOperation = e.tintOp || 'source-over';
    g.drawImage(this.tmp, 0, 0, w, h, -G.ox * pxs, -G.oy * pxs, G.iw * pxs, G.ih * pxs);
    g.restore();
  }
  // 縦に積んだたくさんの品物（模様で描く）
  drawColumn(g, e) {
    const cam = this.cam, it = e.it;
    const k = cam.k(e.z || 0), pxs = cam.s * k;
    const uwPx = it.vis.w * pxs, uhPx = it.vis.uh * pxs;
    const X = cam.X(e.x, e.z || 0);
    const yb = cam.Y(e.y0, e.z || 0), yt = cam.Y(e.y0 + e.n * it.vis.uh, e.z || 0);
    if (yb < -10 || yt > this.H + 10) return;
    const lit = e.lit;
    const tile = itemTile(it, lit, uwPx * this.dpr, 'col');
    const pat = g.createPattern(tile.canvas, 'repeat');
    const sx = uwPx / tile.uw, sy = uhPx / tile.uh;
    g.save();
    g.globalAlpha = e.alpha == null ? 1 : e.alpha;
    const x0 = X - uwPx / 2 + (e.sway || 0);
    g.beginPath(); g.rect(x0, Math.max(-5, yt), uwPx, Math.min(this.H + 5, yb) - Math.max(-5, yt)); g.clip();
    g.translate(x0, yb);
    g.scale(sx, sy);
    g.translate(0, -tile.canvas.height * 1000);
    g.fillStyle = pat;
    const top = (yt - yb) / sy;
    g.fillRect(0, tile.canvas.height * 1000 + top - 2, tile.canvas.width, -top + 4);
    g.restore();
  }
  drawRowLOD(g, e) {
    const cam = this.cam, it = e.it;
    const k = cam.k(e.z || 0), pxs = cam.s * k;
    const uwPx = it.vis.w * pxs, uhPx = it.vis.uh * pxs;
    const x0 = cam.X(e.x0, e.z || 0), x1 = cam.X(e.x0 + e.n * it.vis.w, e.z || 0);
    const yb = cam.Y(e.y, e.z || 0);
    const tile = itemTile(it, e.lit, uwPx * this.dpr, 'row');
    const pat = g.createPattern(tile.canvas, 'repeat');
    g.save();
    g.globalAlpha = e.alpha == null ? 1 : e.alpha;
    const th = Math.max(1, uhPx);
    g.beginPath(); g.rect(x0, yb - th * 1.4, x1 - x0, th * 1.4); g.clip();
    g.translate(x0, yb - tile.canvas.height * (uhPx / tile.uh));
    g.scale(uwPx / tile.uw, uhPx / tile.uh);
    g.fillStyle = pat; g.fillRect(0, 0, (x1 - x0) / (uwPx / tile.uw), tile.canvas.height);
    g.restore();
  }
  // 形の中をうめる（かさ）
  drawMass(g, e) {
    const cam = this.cam, it = e.it, B = e.host;
    const k = cam.k(e.z || 0), pxs = cam.s * k;
    const G = this.entGeom({ it: B, scale: e.hostScale || 1 });
    const X = cam.X(e.x, e.z || 0), Y = cam.Y(e.y, e.z || 0);
    const iw = G.iw * pxs, ih = G.ih * pxs;
    if (iw < 2) return;
    const w = Math.min(2048, Math.ceil(iw * this.dpr)), h = Math.min(2048, Math.ceil(ih * this.dpr));
    if (!this.massC || this.massC.width < w || this.massC.height < h) { this.massC = mkCanvas(Math.max(w, 512), Math.max(h, 512)); this.massG = ctx2(this.massC); }
    const mg = this.massG, sc = w / iw;
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, w, h);
    const uwPx = it.vis.w * pxs * sc, uhPx = it.vis.uh * pxs * sc;
    const tile = itemTile(it, e.lit, uwPx, 'grid');
    const pat = mg.createPattern(tile.canvas, 'repeat');
    mg.save();
    mg.scale(uwPx / tile.uw, uhPx / tile.uh);
    mg.fillStyle = pat;
    // 下から fill の割合だけうめる
    const fillTop = h * (1 - (e.fill == null ? 1 : e.fill));
    const s2 = uhPx / tile.uh;
    mg.fillRect(0, fillTop / s2, w / (uwPx / tile.uw), (h - fillTop) / s2);
    mg.restore();
    // 奥の層の暗さ
    mg.globalCompositeOperation = 'source-atop';
    const gr = mg.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
    // 形で切りぬく
    mg.globalCompositeOperation = 'destination-in';
    mg.drawImage(B.spr.base[0], 0, 0, w, h);
    g.save();
    g.globalAlpha = e.alpha == null ? 1 : e.alpha;
    g.drawImage(this.massC, 0, 0, w, h, X - G.ox * pxs, Y - G.oy * pxs, iw, ih);
    g.restore();
  }

  // ---------- 影 ----------
  drawShadows(g, scene) {
    const cam = this.cam, p = this.style.params, sh = p.shadow;
    const sg = this.shG, f = this.shF;
    sg.setTransform(1 / f, 0, 0, 1 / f, 0, 0);
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, this.W, this.H);
    // 影の向き：高さ 1m あたり x へ dirx, z へ dirz（len 倍）
    const ddx = sh.dirx * sh.len, ddz = sh.dirz * sh.len;
    for (const e of scene.ents) {
      if (e.hidden || e.noShadow || (e.alpha != null && e.alpha < 0.05)) continue;
      if (e.type === 'column') { this.columnShadow(sg, e, ddx, ddz); continue; }
      if (e.type === 'mass' || e.type === 'row' || e.draw) { if (e.shadow) e.shadow(sg, this, ddx, ddz); continue; }
      const it = e.it, sp = it.spr;
      const G = this.entGeom(e);
      const z = e.z || 0;
      // 実体の4すみ（回転つき）→ 地面へ投影
      const c = Math.cos(e.rot || 0), s = Math.sin(e.rot || 0);
      const sq = e.sq || 1;
      const local = (u, v) => { // 画像内の位置（m、中心から、上が＋）
        const vx = u * (e.flip ? -1 : 1) * (1 + (1 - sq) * 0.7), vy = (v + G.bh / 2) * sq - G.bh / 2;
        return [e.x + vx * c - vy * s, e.y + vx * s + vy * c];
      };
      const proj = ([x, y]) => {
        const hy = Math.max(0, y);
        return [cam.X(x + hy * ddx, z + hy * ddz), cam.Y(0, z + hy * ddz)];
      };
      // 画像の左上・右上・左下（画像全体）
      const L = -G.ox, T = G.oy, Rr = G.iw - G.ox, Bm = G.oy - G.ih;
      const pTL = proj(local(L, T)), pTR = proj(local(Rr, T)), pBL = proj(local(L, Bm));
      const lv = sh.soft > 4 ? sp.silSoft : sp.sil;
      const a = (pTR[0] - pTL[0]) / lv.width, b = (pTR[1] - pTL[1]) / lv.width;
      const cc = (pBL[0] - pTL[0]) / lv.height, d = (pBL[1] - pTL[1]) / lv.height;
      const lift = Math.max(0, e.y - G.bh / 2 * Math.abs(c) - G.bw / 2 * Math.abs(s));
      const fade = Math.max(0, 1 - lift / Math.max(0.01, G.bh * 3));
      sg.globalAlpha = (0.85 * fade + 0.15) * (e.alpha == null ? 1 : e.alpha);
      sg.setTransform(a / f, b / f, cc / f, d / f, pTL[0] / f, pTL[1] / f);
      sg.drawImage(lv, 0, 0);
      sg.setTransform(1 / f, 0, 0, 1 / f, 0, 0);
      // 接地の影
      if (fade > 0.05) {
        const cx = cam.X(e.x, z), cy = cam.Y(0, z);
        const k = cam.k(z) * cam.s;
        const rx = Math.max(G.bw * Math.abs(c), G.bh * Math.abs(s)) * 0.5 * k * 1.05;
        const dYdz = cam.eyeY * cam.s * cam.D / Math.pow(cam.D + z, 2);
        const ry = Math.max(1, Math.min(rx * 0.5, (it.d || G.bw) * 0.5 * dYdz * 0.6));
        if (rx > 0.5) {
          sg.globalAlpha = sh.contact * fade * (e.alpha == null ? 1 : e.alpha);
          sg.save(); sg.translate(cx, cy); sg.scale(1, ry / rx);
          const gr = sg.createRadialGradient(0, 0, 0, 0, 0, rx);
          gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          sg.fillStyle = gr; sg.beginPath(); sg.arc(0, 0, rx, 0, Math.PI * 2); sg.fill();
          sg.restore();
        }
      }
    }
    sg.globalAlpha = 1;
    if (scene.extraShadows) scene.extraShadows(sg, this, ddx, ddz);
    g.save();
    g.globalAlpha = sh.alpha;
    g.globalCompositeOperation = 'multiply';
    g.drawImage(this.shBuf, 0, 0, this.W, this.H);
    g.restore();
  }
  columnShadow(sg, e, ddx, ddz) {
    const cam = this.cam, it = e.it, z = e.z || 0;
    const w = it.vis.w, h0 = e.y0, h1 = e.y0 + e.n * it.vis.uh;
    const P = (x, y) => [cam.X(x + y * ddx, z + y * ddz), cam.Y(0, z + y * ddz)];
    const pts = [P(e.x - w / 2, h0), P(e.x + w / 2, h0), P(e.x + w / 2, h1), P(e.x - w / 2, h1)];
    sg.globalAlpha = 0.85;
    sg.fillStyle = '#000';
    sg.beginPath(); pts.forEach((q, i) => i ? sg.lineTo(q[0], q[1]) : sg.moveTo(q[0], q[1])); sg.closePath(); sg.fill();
    sg.globalAlpha = 1;
  }
  drawReflections(g, ents, gloss) {
    const cam = this.cam;
    for (const e of ents) {
      if (e.type || e.hidden || e.draw || (e.alpha != null && e.alpha < 0.1)) continue;
      const it = e.it, G = this.entGeom(e);
      const z = e.z || 0, k = cam.k(z), pxs = cam.s * k;
      const bottom = e.y - G.bh / 2;
      if (bottom > G.bh * 0.5 || Math.abs(e.rot || 0) > 0.3) continue;
      const X = cam.X(e.x, z), Yb = cam.Y(0, z);
      const lit = e.lit || litSprite(it, this.style.L);
      const lv = pickMip(lit.levels, G.iw * pxs * this.dpr * 0.5);
      g.save();
      g.globalAlpha = gloss * 0.35 * (e.alpha == null ? 1 : e.alpha);
      g.translate(X, Yb + bottom * pxs);
      g.scale(e.flip ? -1 : 1, -1);
      g.drawImage(lv, -G.ox * pxs, -(G.oy + G.bh / 2) * pxs, G.iw * pxs, G.ih * pxs);
      g.restore();
    }
  }

  // ---------- 虫めがね：小さすぎて見えない所を丸い窓で大きく ----------
  // f = { x, y, z, Vh（窓に入る高さ m）, ents }
  lens(g, scene, LX, LY, r, f, a = 1) {
    if (a <= 0.01) return;
    const main = this.cam, W = this.W, H = this.H;
    const c2 = new Camera();
    c2.W = W; c2.H = H; c2.eyeK = main.eyeK; c2.persp = main.persp; c2.eyeMin = Math.min(main.eyeMin, f.Vh * 0.05); c2.eyeAbs = null;
    c2.s = 2 * r / f.Vh;
    c2.cx = f.x - (LX - W / 2) / c2.s; c2.cy = f.y + (LY - H / 2) / c2.s;
    if (f.eyeY != null) { c2.eyeAbs = f.eyeY; }
    c2.update();
    for (let it = 0; it < 3 && f.z; it++) {
      const k = c2.k(f.z);
      c2.cx += (c2.X(f.x, f.z) - LX) / (c2.s * k); c2.cy -= (c2.Y(f.y, f.z) - LY) / (c2.s * k); c2.update();
    }
    const rr = r * (0.6 + 0.4 * a);
    g.save();
    g.globalAlpha = 1;
    // 窓のかげ
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
    g.fillStyle = 'rgba(20,20,20,1)'; g.beginPath(); g.arc(LX, LY, rr, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.beginPath(); g.arc(LX, LY, rr, 0, Math.PI * 2); g.clip();
    this.cam = c2;
    const bs = this.bs; this.bs = this.dpr;
    try {
      this.drawBackdrop(g, false);
      this.drawFloorLight(g);
      const ents = (f.ents || scene.ents).filter(e => !e.hidden);
      this.drawShadows(g, { ents });
      if (f.under) f.under(g, this);
      const list = ents.slice().sort((a2, b2) => (b2.z - a2.z) || ((a2.order || 0) - (b2.order || 0)));
      for (const e of list) this.drawEnt(g, e);
    } finally { this.cam = main; this.bs = bs; }
    // ガラスのつや
    const gl = g.createRadialGradient(LX - rr * 0.4, LY - rr * 0.5, rr * 0.05, LX, LY, rr);
    gl.addColorStop(0, 'rgba(255,255,255,0.22)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.03)'); gl.addColorStop(0.92, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gl; g.fillRect(LX - rr, LY - rr, rr * 2, rr * 2);
    g.restore();
    // ふち（金色の輪）
    g.save();
    g.globalAlpha = a;
    g.lineWidth = Math.max(4, r * 0.06);
    const ring = g.createLinearGradient(LX - rr, LY - rr, LX + rr, LY + rr);
    ring.addColorStop(0, '#fff3c4'); ring.addColorStop(0.45, '#d9a640'); ring.addColorStop(1, '#7a5418');
    g.strokeStyle = ring; g.beginPath(); g.arc(LX, LY, rr, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  // ---------- 仕上げ ----------
  post(g, scene) {
    const p = this.style.params, pp = p.post, W = this.W, H = this.H;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // 肩ごし：手前に大きくぼけた人
    if (p.cam.shoulder && scene.shoulder) scene.shoulder(g, this);
    // 木もれ日：手前の上に、ピンぼけした葉っぱのかげ
    if (p.floor.dapple && this.style.set !== 'studio' && this.style.set !== 'room') this.drawCanopy(g);
    // ミニチュア：上下をぼかす
    if (pp.tilt) this.blurBands(g, 0.36, 0.62);
    if (p.cam.macro && !pp.tilt) this.blurBands(g, 0.18, 0.82, 0.6);
    // 水の中：青緑に沈め、上からの明るさ
    if (this.style.set === 'underwater') {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(120,200,210)'; g.globalAlpha = 0.55; g.fillRect(0, 0, W, H);
      g.globalAlpha = 1; g.globalCompositeOperation = 'screen';
      const ug = g.createLinearGradient(0, 0, 0, H);
      ug.addColorStop(0, 'rgba(90,190,210,0.35)'); ug.addColorStop(0.5, 'rgba(20,90,120,0.12)'); ug.addColorStop(1, 'rgba(0,40,60,0)');
      g.fillStyle = ug; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.07;
      g.save(); g.translate((this.t * 12) % 1024, 0); g.scale(4, 3);
      g.fillStyle = this.pat('caustic'); g.fillRect(-256, 0, W / 4 + 512, H / 3); g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // 色かぶり
    if (pp.shadowTint) {
      g.globalCompositeOperation = 'lighten'; g.fillStyle = rgb(pp.shadowTint.map(v => v * 0.35)); g.fillRect(0, 0, W, H);
    }
    if (pp.tint && pp.tintA) {
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = pp.tintA * 2.2; g.fillStyle = rgb(pp.tint); g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    if (pp.warmCool) {
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = pp.warmCool * 0.5;
      const gr = g.createLinearGradient(0, 0, W, 0);
      const warmLeft = (p.sunDir || 0) < 0;
      gr.addColorStop(0, warmLeft ? '#ffb060' : '#4070c0'); gr.addColorStop(1, warmLeft ? '#4070c0' : '#ffb060');
      g.fillStyle = gr; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    }
    if (pp.sat < 0.98) {
      g.globalCompositeOperation = 'saturation'; g.globalAlpha = 1 - pp.sat; g.fillStyle = '#808080'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    }
    if (pp.contrast > 0.02) {
      g.globalCompositeOperation = 'source-over';
      const bg = ctx2(this.buf); bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, this.buf.width, this.buf.height); bg.drawImage(this.cv, 0, 0);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'overlay'; g.globalAlpha = Math.min(0.6, pp.contrast * 1.6);
      g.drawImage(this.buf, 0, 0);
      g.globalAlpha = 1; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    } else if (pp.contrast < -0.02) {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = -pp.contrast * 0.6; g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    }
    if (pp.fade) {
      g.globalCompositeOperation = 'lighten'; g.fillStyle = rgb([pp.fade, pp.fade, pp.fade * 1.05].map(v => v * 1.6)); g.fillRect(0, 0, W, H);
    }
    if (pp.bloom) {
      const sm = this.small, sg = ctx2(sm);
      sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, sm.width, sm.height);
      sg.drawImage(this.cv, 0, 0, sm.width, sm.height);
      g.globalCompositeOperation = 'screen'; g.globalAlpha = pp.bloom * 0.55;
      g.drawImage(sm, 0, 0, W, H); g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
    // 経年：細いきず
    if (pp.scratches) {
      const R = rng(Math.floor(this.t * 8));
      g.strokeStyle = 'rgba(255,246,220,0.12)'; g.lineWidth = 1;
      const nS = R() < 0.6 ? 0 : 1 + Math.floor(R() * 2);
      for (let i = 0; i < nS; i++) { const x = R() * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - 0.5) * 20, H); g.stroke(); }
    }
    // 粒子
    if (pp.grain > 0) {
      g.globalCompositeOperation = 'overlay'; g.globalAlpha = Math.min(0.4, pp.grain * 2.4);
      const ox = Math.floor(Math.random() * 256), oy = Math.floor(Math.random() * 256);
      g.translate(-ox, -oy); g.fillStyle = this.pat('grain'); g.fillRect(ox, oy, W, H); g.translate(ox, oy);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    // 周辺減光
    if (pp.vignette > 0) {
      if (!this.vign || this.vignA !== pp.vignette) {
        this.vign = mkCanvas(W / 4, H / 4); this.vignA = pp.vignette;
        const vg = ctx2(this.vign), w = W / 4, h = H / 4;
        const gr = vg.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.55);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, pp.vignette * 1.3)})`);
        vg.fillStyle = gr; vg.fillRect(0, 0, w, h);
      }
      g.drawImage(this.vign, 0, 0, W, H);
    }
    // けんびきょう
    if (pp.scope) {
      const r = Math.min(W, H) * 0.56;
      const gr = g.createRadialGradient(W / 2, H / 2, r * 0.86, W / 2, H / 2, r * 1.02);
      gr.addColorStop(0, 'rgba(8,10,12,0)'); gr.addColorStop(1, 'rgba(8,10,12,0.96)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (pp.letterbox) {
      g.fillStyle = '#050505';
      g.fillRect(0, 0, W, H * pp.letterbox); g.fillRect(0, H * (1 - pp.letterbox), W, H * pp.letterbox);
    }
    // 図鑑：ものさし
    if (pp.ruler && scene.ruler) scene.ruler(g, this);
  }
  drawCanopy(g) {
    const W = this.W, H = this.H, p = this.style.params;
    const key = W + 'x' + H + '|' + this.style.seed;
    if (this.canKey !== key) {
      this.canKey = key;
      const f = 0.125, cw = Math.round(W * f), ch = Math.round(H * f);
      const c = this.canC = mkCanvas(cw, ch), cg = ctx2(c);
      const R = rng(this.style.seed + 77);
      const side = R() < 0.5 ? -1 : 1;
      const dark = rgb([0.07, 0.11, 0.05].map((v, i) => v * p.L.mul[i]));
      // 枝からたれる葉のかたまり（上のはしの、片がわに寄せる）
      const c1 = mkCanvas(cw, ch), g1 = ctx2(c1);
      g1.fillStyle = dark;
      for (let i = 0; i < 55; i++) {
        const t = Math.pow(R(), 1.8);
        const x = side > 0 ? cw * (1 - t * 0.75) : cw * t * 0.75;
        const y = Math.pow(R(), 1.5) * ch * 0.2 * (1 - t * 0.7);
        const r = (1 + R() * 2.4) * cw / 128;
        g1.save(); g1.translate(x, y); g1.rotate(R() * Math.PI);
        g1.beginPath(); g1.ellipse(0, 0, r * 1.7, r, 0, 0, Math.PI * 2); g1.fill(); g1.restore();
      }
      // 小さくしてから広げて、大きくぼかす
      const c2 = mkCanvas(Math.max(4, Math.round(cw / 4)), Math.max(4, Math.round(ch / 4)));
      ctx2(c2).drawImage(c1, 0, 0, c2.width, c2.height);
      cg.drawImage(c2, 0, 0, cw, ch);
      // 葉のすきまからの光のつぶ（ボケ）
      cg.globalCompositeOperation = 'lighter';
      const lc = p.sunCol || [1, 0.95, 0.8];
      for (let i = 0; i < 14; i++) {
        const x = R() * cw, y = R() * ch * 0.18;
        const r = (1.5 + R() * 2.5) * cw / 128;
        const gr = cg.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${lc.map(v => Math.round(v * 255)).join(',')},0.35)`);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        cg.fillStyle = gr; cg.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
    g.save();
    const sway = Math.sin(this.t * 0.5) * W * 0.004;
    g.globalAlpha = 0.8;
    g.drawImage(this.canC, sway - W * 0.01, -H * 0.01, W * 1.02, H * 1.02);
    g.restore();
  }
  blurBands(g, top, bot, amt = 1) {
    const W = this.W, H = this.H;
    const sm = this.small, sg = ctx2(sm);
    sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, sm.width, sm.height);
    sg.drawImage(this.cv, 0, 0, sm.width, sm.height);
    const bg = ctx2(this.buf);
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalCompositeOperation = 'source-over';
    bg.clearRect(0, 0, this.buf.width, this.buf.height);
    bg.drawImage(sm, 0, 0, this.buf.width, this.buf.height);
    bg.globalCompositeOperation = 'destination-in';
    const gr = bg.createLinearGradient(0, 0, 0, this.buf.height);
    gr.addColorStop(0, `rgba(0,0,0,${amt})`); gr.addColorStop(top, 'rgba(0,0,0,0)');
    gr.addColorStop(bot, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${amt})`);
    bg.fillStyle = gr; bg.fillRect(0, 0, this.buf.width, this.buf.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.buf, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
}
