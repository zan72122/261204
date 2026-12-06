/*
 * 描画と演出。参照画像の雰囲気：暗青の空洞、暗いタイルの壁・床、水色の縁取り、
 * クリーム色の上面ハイライトがある黄色ブロック、緑のゴール、残像の枠、走査線。
 */
(function (root) {
  'use strict';

  var C = {
    bg: '#0b1520',
    cavityTop: '#46547a',
    cavity: '#3e4a67',
    cavityBot: '#36425d',
    wall: '#0c1925',
    tileA: '#122234',
    tileB: '#16283d',
    tileLine: 'rgba(40,62,88,0.55)',
    edge: '#94acd2',
    edgeShadow: 'rgba(10,18,30,0.55)',
    voidTop: '#1a2233',
    voidBot: '#05080d',
    yellow: ['#f4c51b', '#e9b913'],
    hero: '#f7ca22',
    yellowHi: '#fde9a8',
    yellowLo: '#b3820b',
    eye: '#1b1311',
    green: '#52c414',
    greenIn: '#5fd31f',
    greenLine: 'rgba(170,255,120,0.45)',
    greenHi: '#a6ff74',
    trail: [214, 112, 74],
    // 第3拡張：壁パネル（半透明の暗い赤茶）と型（灰色＋斜め縞の縁）
    panel: [112, 34, 38], panelHot: [150, 168, 206], panelLine: [214, 96, 92],
    moldFill: 'rgba(160,172,198,0.13)', moldFit: 'rgba(214,224,244,0.30)',
    moldStripeA: 'rgba(120,130,152,0.75)', moldStripeB: 'rgba(222,228,240,0.9)',
    // 第4拡張：シーソー・スイッチ・扉（鋼の色）と、スイッチと扉をつなぐ青緑の目じるし、風の線と葉っぱ
    steel: '#8190ae', steelHi: '#c9d4ea', steelLo: '#56627e', steelDark: '#283248',
    sw: [72, 226, 200], wind: [205, 228, 255], leaf: ['#a9e47c', '#7cc85a', '#d7ee8c']
  };

  // 色ごとの塗り（拡張：青）。黄色は第1〜6面と同じ色
  var PAL = {
    yellow: {
      base: C.yellow, core: C.hero, hi: C.yellowHi, lo: C.yellowLo, side: 'rgba(150,100,0,0.22)', locked: '#f2d777',
      rgb: '255,212,58', floor: '255,170,60', trail: C.trail
    },
    blue: {
      base: ['#2f8df5', '#2781ea'], core: '#3a98ff', hi: '#aedfff', lo: '#1a50a2', side: 'rgba(6,30,90,0.28)', locked: '#93c6f7',
      rgb: '80,170,255', floor: '90,180,255', trail: [80, 140, 235]
    },
    // 第5拡張：赤（新しい色）。黄・青と明るさをそろえ、ゴールの緑とまぎれない、少し桃色よりの赤
    red: {
      base: ['#ec4d5a', '#e0414f'], core: '#f45a67', hi: '#ffc2c6', lo: '#9c1f2b', side: 'rgba(90,6,20,0.28)', locked: '#f5a3aa',
      rgb: '255,96,108', floor: '255,120,120', trail: [235, 92, 104]
    }
  };
  function palette(c) { return PAL[c] || PAL.yellow; }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }

  // 角ごとに半径を変えられる角丸四角
  function rrect(ctx, x, y, w, h, tl, tr, br, bl) {
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr) ctx.arcTo(x + w, y, x + w, y + tr, tr); else ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - br);
    if (br) ctx.arcTo(x + w, y + h, x + w - br, y + h, br); else ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl) ctx.arcTo(x, y + h, x, y + h - bl, bl); else ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + tl);
    if (tl) ctx.arcTo(x, y, x + tl, y, tl); else ctx.lineTo(x, y);
    ctx.closePath();
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function glowSprite(rgb) {
    var s = 128, c = makeCanvas(s, s), g = c.getContext('2d');
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(' + rgb + ',0.9)');
    gr.addColorStop(0.35, 'rgba(' + rgb + ',0.35)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return c;
  }

  function cellSet(rel) {
    var s = {};
    for (var i = 0; i < rel.length; i++) s[rel[i][0] + ',' + rel[i][1]] = i;
    return s;
  }

  // 形の外周の辺（残像の枠用）
  function outlineEdges(rel) {
    var s = cellSet(rel), out = [];
    for (var i = 0; i < rel.length; i++) {
      var x = rel[i][0], y = rel[i][1];
      if (!((x) + ',' + (y - 1) in s)) out.push([x, y, x + 1, y]);
      if (!((x) + ',' + (y + 1) in s)) out.push([x, y + 1, x + 1, y + 1]);
      if (!((x - 1) + ',' + (y) in s)) out.push([x, y, x, y + 1]);
      if (!((x + 1) + ',' + (y) in s)) out.push([x + 1, y, x + 1, y + 1]);
    }
    return out;
  }

  /* ================= Renderer ================= */
  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0; this.h = 0; this.dpr = 1;
    this.staticLayer = null;
    this.staticKey = '';
    this.glowY = glowSprite('255,214,80');
    this.glowG = glowSprite('120,255,90');
    this.glowW = glowSprite('255,255,235');
    this.glows = {};
    this.thumbs = {};
  }

  Renderer.prototype.glowFor = function (rgb) {
    if (!this.glows[rgb]) this.glows[rgb] = glowSprite(rgb);
    return this.glows[rgb];
  };

  Renderer.prototype.resize = function (w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.staticKey = '';
    this.thumbs = {};
  };

  Renderer.prototype.layout = function (world) {
    var T = Math.floor(Math.min(this.w / world.W, this.h / world.H));
    this.T = T;
    this.ox = Math.round((this.w - world.W * T) / 2);
    this.oy = Math.round((this.h - world.H * T) / 2);
  };

  Renderer.prototype.X = function (x) { return this.ox + x * this.T; };
  Renderer.prototype.Y = function (y) { return this.oy + y * this.T; };

  // 盤面外も壁でつなぎ、底が開いている列は奈落として下へ続ける
  Renderer.prototype.solidExt = function (world, c, r) {
    if (c < 0 || c >= world.W) return true;
    if (r < 0) return true;
    var v = r >= world.H ? world.grid[(world.H - 1) * world.W + c] : world.grid[r * world.W + c];
    // 第5拡張：泉（5）も床と同じく固い。くぼみと絵の具は動く層で上から描く
    return v === 1 || v === 5;
  };

  Renderer.prototype.buildStatic = function (world) {
    var key = world.def.id + ':' + this.w + 'x' + this.h + '@' + this.dpr;
    if (this.staticKey === key) return;
    this.staticKey = key;
    this.layout(world);
    var dpr = this.dpr, T = this.T;
    var cv = makeCanvas(this.w * dpr, this.h * dpr);
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var c0 = Math.floor(-this.ox / T) - 1, c1 = Math.ceil((this.w - this.ox) / T) + 1;
    var r0 = Math.floor(-this.oy / T) - 1, r1 = Math.ceil((this.h - this.oy) / T) + 1;

    g.fillStyle = C.wall;
    g.fillRect(0, 0, this.w, this.h);

    // 空洞（グラデーション＋細かい点の質感）
    var gy0 = this.Y(0), gy1 = this.Y(world.H);
    var grad = g.createLinearGradient(0, gy0, 0, gy1);
    grad.addColorStop(0, C.cavityTop); grad.addColorStop(0.55, C.cavity); grad.addColorStop(1, C.cavityBot);
    var c, r, x, y;
    g.fillStyle = grad;
    for (r = 0; r < world.H; r++) for (c = 0; c < world.W; c++) {
      if (!this.solidExt(world, c, r)) g.fillRect(this.X(c), this.Y(r), T + 0.5, T + 0.5);
    }
    // 奈落
    for (c = 0; c < world.W; c++) {
      if (this.solidExt(world, c, world.H)) continue;
      // 下に開いた列：一番上の空き行から下へ暗く
      var top = world.H - 1;
      while (top > 0 && !this.solidExt(world, c, top - 1)) top--;
      var vg = g.createLinearGradient(0, this.Y(Math.max(top, world.H - 4)), 0, this.h);
      vg.addColorStop(0, 'rgba(5,8,13,0)'); vg.addColorStop(0.5, 'rgba(5,8,13,0.75)'); vg.addColorStop(1, C.voidBot);
      g.fillStyle = C.cavityBot;
      g.fillRect(this.X(c), this.Y(world.H), T + 0.5, this.h - this.Y(world.H));
      g.fillStyle = vg;
      g.fillRect(this.X(c), this.Y(Math.max(top, world.H - 4)), T + 0.5, this.h);
    }
    // 点の質感
    g.fillStyle = 'rgba(160,180,220,0.07)';
    var step = Math.max(3, T / 7);
    for (r = 0; r < world.H; r++) for (c = 0; c < world.W; c++) {
      if (this.solidExt(world, c, r)) continue;
      for (y = this.Y(r) + step / 2; y < this.Y(r + 1); y += step)
        for (x = this.X(c) + step / 2; x < this.X(c + 1); x += step) g.fillRect(x, y, 1, 1);
    }

    // 壁タイル
    var pad = Math.max(1, T * 0.05), rad = T * 0.1;
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      if (!this.solidExt(world, c, r)) continue;
      x = this.X(c); y = this.Y(r);
      g.fillStyle = ((c + r) & 1) ? C.tileA : C.tileB;
      g.beginPath(); rrect(g, x + pad, y + pad, T - 2 * pad, T - 2 * pad, rad, rad, rad, rad); g.fill();
      // 細い斜めの網目
      g.save();
      g.beginPath(); rrect(g, x + pad, y + pad, T - 2 * pad, T - 2 * pad, rad, rad, rad, rad); g.clip();
      g.strokeStyle = C.tileLine; g.lineWidth = 1;
      g.beginPath();
      for (var k = -T; k < T; k += T / 4) { g.moveTo(x + k, y); g.lineTo(x + k + T, y + T); g.moveTo(x + k + T, y); g.lineTo(x + k, y + T); }
      g.stroke();
      g.restore();
    }

    // 空洞の縁取り（水色の線）
    var lw = Math.max(2, T * 0.07);
    g.lineCap = 'round';
    function edgeLine(x1, y1, x2, y2, nx, ny) {
      // 影（空洞側にうっすら）
      g.strokeStyle = C.edgeShadow; g.lineWidth = lw * 1.6;
      g.beginPath(); g.moveTo(x1 + nx * lw, y1 + ny * lw); g.lineTo(x2 + nx * lw, y2 + ny * lw); g.stroke();
      g.strokeStyle = C.edge; g.lineWidth = lw;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    for (r = r0; r <= r1; r++) for (c = c0; c <= c1; c++) {
      if (!this.solidExt(world, c, r)) continue;
      x = this.X(c); y = this.Y(r);
      var h2 = lw / 2;
      if (!this.solidExt(world, c, r - 1) && r - 1 < world.H) edgeLine(x, y + h2, x + T, y + h2, 0, -1);
      if (!this.solidExt(world, c, r + 1) && r + 1 < world.H) edgeLine(x, y + T - h2, x + T, y + T - h2, 0, 1);
      if (!this.solidExt(world, c - 1, r) && r < world.H + 1) edgeLine(x + h2, y, x + h2, y + T, -1, 0);
      if (!this.solidExt(world, c + 1, r) && r < world.H + 1) edgeLine(x + T - h2, y, x + T - h2, y + T, 1, 0);
    }
    this.staticLayer = cv;
  };

  /* ---------- ブロック（ポリオミノ）の描画 ---------- */
  Renderer.prototype.drawPoly = function (rel, px, py, opt) {
    var ctx = this.ctx, T = this.T;
    var s = cellSet(rel);
    var r = T * 0.16;
    var hi = T * 0.17, lo = T * 0.1;
    for (var i = 0; i < rel.length; i++) {
      var cx = rel[i][0], cy = rel[i][1];
      var n = (cx + ',' + (cy - 1)) in s, so = (cx + ',' + (cy + 1)) in s;
      var w = ((cx - 1) + ',' + cy) in s, e = ((cx + 1) + ',' + cy) in s;
      var co = opt.offOf ? opt.offOf(i) : null;
      var ox = co ? co.x * T : 0, oy = co ? co.y * T : 0;
      var x0 = px + ox + cx * T - (w ? 0.6 : 0), y0 = py + oy + cy * T - (n ? 0.6 : 0);
      var x1 = px + ox + (cx + 1) * T + (e ? 0.6 : 0), y1 = py + oy + (cy + 1) * T + (so ? 0.6 : 0);
      var tl = (!n && !w) ? r : 0, tr = (!n && !e) ? r : 0, br = (!so && !e) ? r : 0, bl = (!so && !w) ? r : 0;
      var pal = opt.pal || PAL.yellow;
      var base = opt.colorOf ? opt.colorOf(i) : pal.base[0];
      ctx.fillStyle = base;
      ctx.beginPath(); rrect(ctx, x0, y0, x1 - x0, y1 - y0, tl, tr, br, bl); ctx.fill();
      if (!n) {
        ctx.fillStyle = pal.hi;
        ctx.globalAlpha = (opt.alpha || 1) * 0.9;
        ctx.beginPath(); rrect(ctx, x0, y0, x1 - x0, hi, tl, tr, 0, 0); ctx.fill();
        ctx.globalAlpha = opt.alpha || 1;
      }
      if (!so) {
        ctx.fillStyle = pal.lo;
        ctx.globalAlpha = (opt.alpha || 1) * 0.75;
        ctx.beginPath(); rrect(ctx, x0, y1 - lo, x1 - x0, lo, 0, 0, br, bl); ctx.fill();
        ctx.globalAlpha = opt.alpha || 1;
      }
      if (!w || !e) {
        ctx.fillStyle = pal.side;
        var sw = T * 0.05;
        if (!w) ctx.fillRect(x0, y0 + (n ? 0 : hi), sw, (y1 - y0) - (n ? 0 : hi) - (so ? 0 : lo));
        if (!e) ctx.fillRect(x1 - sw, y0 + (n ? 0 : hi), sw, (y1 - y0) - (n ? 0 : hi) - (so ? 0 : lo));
      }
    }
    // 白い発光（合体の瞬間）
    if (opt.flash > 0) {
      ctx.fillStyle = 'rgba(255,253,236,' + clamp(opt.flash, 0, 1) + ')';
      for (var j = 0; j < rel.length; j++) {
        var qx = rel[j][0], qy = rel[j][1], qo = opt.offOf ? opt.offOf(j) : null;
        ctx.fillRect(px + (qo ? qo.x * T : 0) + qx * T - 0.5, py + (qo ? qo.y * T : 0) + qy * T - 0.5, T + 1, T + 1);
      }
    }
  };

  // ブロックのマスごとの色：元の体（parts を持つ）は、くっついていた順に縞にする
  Renderer.prototype.blockColorFn = function (B, pal) {
    if (B.locked) return function () { return pal.locked; };
    if (!B.parts || !B.parts.length) return function () { return pal.base[0]; };
    var idx = [];
    var nCore = B.core ? B.core.length : 1;
    for (var i = 0; i < nCore; i++) idx.push(-1);
    for (var p = 0; p < B.parts.length; p++) for (var k = 0; k < B.parts[p].cells.length; k++) idx.push(p);
    return function (ci) { var q = idx[ci]; return q === undefined || q < 0 ? pal.base[0] : pal.base[q % 2]; };
  };

  // 体と違う色のブロックが横で接している辺
  // 第5拡張：塗り替わる途中の絵。前の色の形を、のぼってくる線より上だけに描き、線のところに新しい色のつやを引く
  Renderer.prototype.paintWipe = function (rel, px, py, bb, t, oldOpt, newPal) {
    var ctx = this.ctx, T = this.T;
    var top = py + bb.miny * T, bot = py + (bb.maxy + 1) * T;
    var line = bot - (bot - top + T * 0.1) * easeOut(clamp(t, 0, 1));
    ctx.save();
    ctx.beginPath(); ctx.rect(px + bb.minx * T - T, top - T, (bb.maxx - bb.minx + 3) * T, line - top + T); ctx.clip();
    this.drawPoly(rel, px, py, oldOpt);
    ctx.restore();
    if (line > top) {
      ctx.save();
      var k;
      ctx.beginPath();
      for (k = 0; k < rel.length; k++) ctx.rect(px + rel[k][0] * T, py + rel[k][1] * T, T, T);
      ctx.clip();
      ctx.fillStyle = newPal.hi;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      var x0 = px + bb.minx * T, x1 = px + (bb.maxx + 1) * T, n = Math.max(4, (bb.maxx - bb.minx + 1) * 4);
      ctx.moveTo(x0, line + T * 0.06);
      for (k = 0; k <= n; k++) ctx.lineTo(x0 + (x1 - x0) * k / n, line + Math.sin(k * 1.7 + t * 9) * T * 0.04 - T * 0.03);
      ctx.lineTo(x1, line + T * 0.06);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  };

  Renderer.prototype.drawContacts = function (world, pal, blink) {
    var ctx = this.ctx, T = this.T, b = world.body;
    var body = world.bodyAbs(), E = 0.06, segs = [];
    for (var i = 0; i < world.blocks.length; i++) {
      var B = world.blocks[i];
      if (B.color === b.color) continue;
      var bc = world.blockAbs(B);
      for (var j = 0; j < body.length; j++) for (var k = 0; k < bc.length; k++) {
        var a = body[j], c = bc[k];
        var y0 = Math.max(a[1], c[1]), y1 = Math.min(a[1] + 1, c[1] + 1);
        if (y1 - y0 < 0.05) continue;
        if (Math.abs(a[0] + 1 - c[0]) < E) segs.push([c[0], y0, c[0], y1]);
        else if (Math.abs(c[0] + 1 - a[0]) < E) segs.push([a[0], y0, a[0], y1]);
      }
    }
    if (!segs.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(' + pal.floor + ',' + (0.55 + 0.3 * blink).toFixed(3) + ')';
    ctx.lineWidth = Math.max(2, T * 0.08);
    ctx.beginPath();
    for (var s = 0; s < segs.length; s++) {
      var q = segs[s];
      ctx.moveTo(this.X(q[0]), this.Y(q[1]) + T * 0.08); ctx.lineTo(this.X(q[2]), this.Y(q[3]) - T * 0.08);
    }
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  };

  Renderer.prototype.drawEyes = function (cx, cy, eyes, time) {
    var ctx = this.ctx, T = this.T;
    var ex = cx + T * 0.5 + eyes.lookX * T * 0.07, ey = cy + T * 0.52 + eyes.lookY * T * 0.05;
    var dx = T * 0.15;
    ctx.fillStyle = C.eye;
    ctx.strokeStyle = C.eye;
    ctx.lineCap = 'round';
    var mood = eyes.mood;
    if (mood === 'happy') {
      ctx.lineWidth = T * 0.07;
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(ex + s * dx, ey + T * 0.04, T * 0.08, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      return;
    }
    if (eyes.blink > 0 || mood === 'sleepy') {
      ctx.lineWidth = T * 0.06;
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        ctx.beginPath(); ctx.moveTo(ex + s2 * dx - T * 0.06, ey); ctx.lineTo(ex + s2 * dx + T * 0.06, ey); ctx.stroke();
      }
      return;
    }
    var big = mood === 'surprised' ? 1.3 : 1;
    var rw = T * 0.065 * big, rh = T * 0.1 * big;
    for (var s3 = -1; s3 <= 1; s3 += 2) {
      ctx.fillStyle = C.eye;
      ctx.beginPath(); ctx.ellipse(ex + s3 * dx, ey, rw, rh, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(ex + s3 * dx - rw * 0.3, ey - rh * 0.45, Math.max(1, T * 0.022), 0, Math.PI * 2); ctx.fill();
    }
  };

  Renderer.prototype.drawGoal = function (world, fx, time) {
    var ctx = this.ctx, T = this.T;
    var g = world.goal;
    var x = this.X(g.x), y = this.Y(g.y);
    var cleared = world.state === 'clear';
    var pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    var glowA = cleared ? 0.9 : 0.18 + 0.17 * pulse;
    var gs = T * (cleared ? 4.5 : 2.4);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = glowA;
    ctx.drawImage(this.glowG, x + T / 2 - gs / 2, y + T / 2 - gs / 2, gs, gs);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    var pad = T * 0.04, rad = T * 0.18;
    ctx.fillStyle = cleared ? C.greenHi : C.green;
    ctx.beginPath(); rrect(ctx, x + pad, y + pad, T - 2 * pad, T - 2 * pad, rad, rad, rad, rad); ctx.fill();
    ctx.fillStyle = cleared ? '#d4ffb8' : C.greenIn;
    ctx.beginPath(); rrect(ctx, x + T * 0.14, y + T * 0.12, T * 0.72, T * 0.7, rad * 0.6, rad * 0.6, rad * 0.6, rad * 0.6); ctx.fill();
    ctx.strokeStyle = C.greenLine; ctx.lineWidth = Math.max(1, T * 0.025);
    ctx.beginPath();
    ctx.moveTo(x + T / 2, y + T * 0.16); ctx.lineTo(x + T / 2, y + T * 0.84);
    ctx.moveTo(x + T * 0.16, y + T / 2); ctx.lineTo(x + T * 0.84, y + T / 2);
    ctx.stroke();
  };

  /* ---------- 第5拡張：絵の具の泉 ---------- */
  // 床のくぼみに、縁まで絵の具がたまった泉。表面はゆっくり波うち、泡がのぼってはじける。上はうっすら色に光る
  Renderer.prototype.drawFountains = function (world, fx, time) {
    var ctx = this.ctx, T = this.T, F = world.fountains;
    var inset = T * 0.11, lw = Math.max(2, T * 0.07);
    for (var i = 0; i < F.length; i++) {
      var f = F[i], pal = palette(f.color);
      var x0 = this.X(f.x), y0 = this.Y(f.y);
      var L = x0 + inset, R = x0 + T - inset, top = y0 + T * 0.13, bot = y0 + T * 0.86, wdt = R - L;
      // 上の光
      ctx.globalCompositeOperation = 'lighter';
      var gl = ctx.createRadialGradient(x0 + T / 2, top, T * 0.05, x0 + T / 2, top, T * 0.95);
      var ga = 0.2 + 0.06 * Math.sin(time * 2.4 + f.x);
      gl.addColorStop(0, 'rgba(' + pal.rgb + ',' + ga.toFixed(3) + ')'); gl.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
      ctx.fillStyle = gl;
      ctx.fillRect(x0 - T * 0.5, top - T, T * 2, T * 1.2);
      ctx.globalCompositeOperation = 'source-over';
      // くぼみ（暗い縁）
      ctx.fillStyle = C.wall;
      ctx.beginPath(); rrect(ctx, L - lw * 0.5, y0, wdt + lw, bot - y0 + lw * 0.6, 0, 0, T * 0.26, T * 0.26); ctx.fill();
      // 絵の具
      var lg = ctx.createLinearGradient(0, top, 0, bot);
      lg.addColorStop(0, pal.hi); lg.addColorStop(0.18, pal.base[0]); lg.addColorStop(1, pal.lo);
      ctx.fillStyle = lg;
      ctx.beginPath();
      var n = 8, k;
      ctx.moveTo(L, top);
      for (k = 0; k <= n; k++) {
        var xx = L + wdt * k / n;
        ctx.lineTo(xx, top + Math.sin(time * 3.1 + k * 0.9 + f.x * 1.7) * T * 0.022);
      }
      ctx.lineTo(R, bot - T * 0.2);
      ctx.quadraticCurveTo(R, bot, R - T * 0.2, bot);
      ctx.lineTo(L + T * 0.2, bot);
      ctx.quadraticCurveTo(L, bot, L, bot - T * 0.2);
      ctx.closePath(); ctx.fill();
      // 表面のつや
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, T * 0.035); ctx.lineCap = 'round';
      ctx.beginPath();
      var sh = (time * 0.35 + f.x * 0.37) % 1;
      ctx.moveTo(L + wdt * (0.1 + 0.5 * sh), top + T * 0.05); ctx.lineTo(L + wdt * (0.3 + 0.5 * sh), top + T * 0.05);
      ctx.stroke();
      // 泡：底からのぼって、表面ではじける
      for (k = 0; k < 3; k++) {
        var hs = hash(f.x * 7 + f.y, k), ph = (time * (0.45 + 0.2 * hs) + hs * 3) % 1;
        var bx = L + wdt * (0.2 + 0.6 * hash(f.x, k + 5)) + Math.sin(time * 4 + k) * T * 0.02;
        var by = bot - T * 0.08 - ph * (bot - top - T * 0.1);
        var br = T * (0.035 + 0.03 * ph);
        if (ph > 0.94) {
          ctx.strokeStyle = 'rgba(255,255,255,' + ((1 - ph) * 8).toFixed(3) + ')'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(bx, top, br * 2.2, Math.PI, Math.PI * 2); ctx.stroke();
          continue;
        }
        ctx.fillStyle = 'rgba(255,255,255,' + (0.18 + 0.3 * ph).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 塗った瞬間の波紋
    var rp = fx.ripples || [];
    for (var j = 0; j < rp.length; j++) {
      var q = rp[j], a = 1 - q.t;
      if (a <= 0) continue;
      var rpal = palette(q.color);
      ctx.strokeStyle = 'rgba(' + rpal.rgb + ',' + (0.9 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, T * 0.06 * a);
      ctx.beginPath(); ctx.ellipse(this.X(q.x), this.Y(q.y) + T * 0.13, T * (0.3 + 1.4 * q.t), T * (0.08 + 0.3 * q.t), 0, 0, Math.PI * 2); ctx.stroke();
    }
  };

  /* ---------- 第6拡張：色のカーテン ---------- */
  // 天井から下がる、うすい色の幕。いつもゆっくりゆれる（文字は使わない）。
  // 同じ色の体・ブロックがすり抜けている所は、幕がふくらんで明るくなり、入る・出るときに波紋が広がる。
  // ちがう色の体がぶつかると、幕が大きくゆれる（型のパネルの「ぼよん」と同じ）
  Renderer.prototype.curtainDisturb = function (world, K) {
    // この幕の列に重なっているもの（体・ブロック）の縦の中心と、重なりの強さ
    var out = [], self = this;
    function scan(cells, color) {
      if (color !== K.color) return;
      for (var i = 0; i < cells.length; i++) {
        var l = cells[i][0], t = cells[i][1];
        var ox = Math.min(l + 1, K.x + 1) - Math.max(l, K.x);
        if (ox <= 0.02 || t + 1 <= K.y0 || t >= K.y1 + 1) continue;
        out.push({ y: t + 0.5, k: ox, dx: (l + 0.5) - (K.x + 0.5) });
      }
    }
    scan(world.bodyAbs(), world.body.color);
    for (var b = 0; b < world.blocks.length; b++) scan(world.blockAbs(world.blocks[b]), world.blocks[b].color);
    return out;
  };
  Renderer.prototype.drawCurtains = function (world, fx, time) {
    var ctx = this.ctx, T = this.T, Ks = world.curtains;
    for (var i = 0; i < Ks.length; i++) {
      var K = Ks[i], pal = palette(K.color);
      var x0 = this.X(K.x), top = this.Y(K.y0), bot = this.Y(K.y1 + 1), h = bot - top;
      var dist = this.curtainDisturb(world, K);
      var bump = (fx.curtainBump && fx.curtainBump[K.id]) || 0, bumpY = (fx.curtainBumpY && fx.curtainBumpY[K.id]) || (K.y0 + K.y1 + 1) / 2;
      var bumpSide = (fx.curtainBumpSide && fx.curtainBumpSide[K.id]) || 0;
      // ゆれ：y（マス）での左右のずれと、ふくらみ
      var sway = function (yy) {
        var d = (yy - K.y0) / Math.max(1, K.y1 + 1 - K.y0);   // 上は棒に留まっているので、下ほど大きくゆれる
        var v = Math.sin(time * 1.6 + yy * 0.8 + K.x * 1.3) * 0.045 * (0.25 + d) + Math.sin(time * 2.7 + yy * 1.9) * 0.018 * d;
        if (bump > 0.01) v += -bumpSide * bump * 0.22 * Math.exp(-Math.pow(yy - bumpY, 2) / 3) * Math.cos(time * 24) * (0.4 + d);
        return v;
      };
      var bulge = function (yy) {
        var g = 0;
        for (var q = 0; q < dist.length; q++) g += dist[q].k * Math.exp(-Math.pow(yy - dist[q].y, 2) / 0.9);
        return Math.min(1, g);
      };
      var n = Math.max(8, (K.y1 - K.y0 + 1) * 5), k, yy, px;
      var Lx = [], Rx = [], Ys = [];
      for (k = 0; k <= n; k++) {
        yy = K.y0 + (K.y1 + 1 - K.y0) * k / n;
        var sw = sway(yy) * T, bg = bulge(yy) * T * 0.16;
        Ys.push(top + h * k / n);
        Lx.push(x0 + T * 0.1 + sw - bg);
        Rx.push(x0 + T * 0.9 + sw + bg);
      }
      // 幕のうしろの、色のにじみ（暗い背景でも色がわかるように）
      ctx.globalCompositeOperation = 'lighter';
      var hg = ctx.createLinearGradient(x0 - T * 0.4, 0, x0 + T * 1.4, 0);
      hg.addColorStop(0, 'rgba(' + pal.rgb + ',0)'); hg.addColorStop(0.5, 'rgba(' + pal.rgb + ',' + (0.13 + 0.03 * Math.sin(time * 1.9 + K.x)).toFixed(3) + ')');
      hg.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
      ctx.fillStyle = hg;
      ctx.fillRect(x0 - T * 0.4, top, T * 1.8, h);
      ctx.globalCompositeOperation = 'source-over';
      // 幕の本体（上から下へ少し濃く。体が透けて見えるくらい）
      var lg = ctx.createLinearGradient(0, top, 0, bot);
      lg.addColorStop(0, 'rgba(' + pal.rgb + ',0.40)');
      lg.addColorStop(1, 'rgba(' + pal.rgb + ',0.55)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(Lx[0], Ys[0]);
      for (k = 1; k <= n; k++) ctx.lineTo(Lx[k], Ys[k]);
      // すその波
      for (k = 0; k <= 6; k++) {
        px = Lx[n] + (Rx[n] - Lx[n]) * k / 6;
        ctx.lineTo(px, Ys[n] - T * 0.04 + Math.sin(time * 3 + k * 1.4 + K.x) * T * 0.035);
      }
      for (k = n; k >= 0; k--) ctx.lineTo(Rx[k], Ys[k]);
      ctx.closePath(); ctx.fill();
      // 同じ形に光を少し足す（暗い背景で黄色がくすんで見えないように。黄色は多めに）
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(' + pal.rgb + ',' + (K.color === 'yellow' ? 0.22 : 0.1) + ')';
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      // すり抜けている所は明るく（幕ごしに光る）
      if (dist.length) {
        ctx.globalCompositeOperation = 'lighter';
        for (var q = 0; q < dist.length; q++) {
          var cy = this.Y(dist[q].y), cx = x0 + T * 0.5 + sway(dist[q].y) * T;
          var gl = ctx.createRadialGradient(cx, cy, T * 0.05, cx, cy, T * 0.9);
          gl.addColorStop(0, 'rgba(' + pal.rgb + ',' + (0.32 * dist[q].k).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(' + pal.rgb + ',0)');
          ctx.fillStyle = gl;
          ctx.fillRect(cx - T, cy - T, T * 2, T * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      // ひだ（縦の明るい線が3本、ゆれにあわせて動く）
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = Math.max(1, T * 0.035); ctx.lineCap = 'round';
      for (var f = 1; f <= 3; f++) {
        ctx.beginPath();
        for (k = 0; k <= n; k++) {
          var fr = f / 4 + Math.sin(time * 1.3 + f * 2.1 + k * 0.35) * 0.04;
          px = Lx[k] + (Rx[k] - Lx[k]) * fr;
          if (k === 0) ctx.moveTo(px, Ys[k]); else ctx.lineTo(px, Ys[k]);
        }
        ctx.stroke();
      }
      // ふち（左右に色の線）
      ctx.strokeStyle = pal.hi; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(1.2, T * 0.04);
      ctx.beginPath(); ctx.moveTo(Lx[0], Ys[0]); for (k = 1; k <= n; k++) ctx.lineTo(Lx[k], Ys[k]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(Rx[0], Ys[0]); for (k = 1; k <= n; k++) ctx.lineTo(Rx[k], Ys[k]); ctx.stroke();
      ctx.globalAlpha = 1;
      // 上の棒（幕を留めている）と、小さな輪
      ctx.fillStyle = C.steel || '#56657e';
      ctx.beginPath(); rrect(ctx, x0 - T * 0.04, top - T * 0.02, T * 1.08, T * 0.13, T * 0.06, T * 0.06, T * 0.06, T * 0.06); ctx.fill();
      ctx.fillStyle = pal.hi;
      ctx.fillRect(x0 + T * 0.02, top + T * 0.005, T * 0.96, Math.max(1, T * 0.03));
      for (var rg = 0; rg < 3; rg++) {
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, T * 0.025);
        ctx.beginPath(); ctx.arc(x0 + T * (0.22 + rg * 0.28), top + T * 0.1, T * 0.05, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // すり抜けたときの波紋（幕の上を、縦長の輪が広がる）
    var rp = fx.curtainRipples || [];
    ctx.globalCompositeOperation = 'lighter';
    for (var j = 0; j < rp.length; j++) {
      var Q = rp[j], a = 1 - Q.t;
      if (a <= 0) continue;
      var rpal = palette(Q.color);
      ctx.strokeStyle = 'rgba(' + rpal.rgb + ',' + (0.85 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.5, T * 0.07 * a);
      ctx.beginPath(); ctx.ellipse(this.X(Q.x), this.Y(Q.y), T * (0.12 + 0.35 * Q.t), T * (0.2 + 1.3 * Q.t), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * a).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1, T * 0.03 * a);
      ctx.beginPath(); ctx.ellipse(this.X(Q.x), this.Y(Q.y), T * (0.06 + 0.22 * Q.t), T * (0.1 + 0.8 * Q.t), 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  };

  /* ---------- 第5拡張：ゴールの条件（ちょうど判定）---------- */
  // 文字を使わずに見せる：ゴールの上の小さな「この体で来てね」の絵（マスの数・色・形）、ゴールを囲む色の輪、
  // 形の決まりがあれば、ゴールの手前にその形の影（点線）。いまの体が条件に合うと、絵とゴールが明るくなる
  Renderer.prototype.exitIconCells = function (X) {
    if (X.shape) {
      var mx = Infinity, my = Infinity;
      X.shape.cells.forEach(function (c) { mx = Math.min(mx, c[0]); my = Math.min(my, c[1]); });
      return X.shape.cells.map(function (c) { return [c[0] - mx, c[1] - my]; });
    }
    var out = [];
    for (var i = 0; i < (X.size || 0); i++) out.push([i, 0]);
    return out;
  };
  Renderer.prototype.drawExitShadow = function (world, fx, time) {
    var X = world.exit, ctx = this.ctx, T = this.T;
    if (!X || !X.shape || world.state === 'clear') return;
    var pal = X.color ? palette(X.color) : null, ok = world.exitMatched;
    var cells = X.shape.cells;
    ctx.fillStyle = pal ? 'rgba(' + pal.rgb + ',' + (ok ? 0.26 : 0.13).toFixed(3) + ')' : 'rgba(220,235,255,0.12)';
    for (var k = 0; k < cells.length; k++) ctx.fillRect(this.X(cells[k][0]) + 1, this.Y(cells[k][1]) + 1, T - 2, T - 2);
    ctx.save();
    ctx.setLineDash([T * 0.16, T * 0.12]);
    ctx.lineDashOffset = -time * T * 0.5;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, T * 0.07);
    ctx.strokeStyle = ok ? 'rgba(190,255,150,0.95)' : 'rgba(170,235,140,0.6)';
    this.edgePath(cells); ctx.stroke();
    ctx.restore();
  };
  Renderer.prototype.drawExitSign = function (world, fx, time) {
    var X = world.exit, ctx = this.ctx, T = this.T;
    if (!X || world.state === 'clear') return;
    var g = world.goal, ok = world.exitMatched;
    var pal = X.color ? palette(X.color) : null;
    var shake = fx.goalShake || 0, glow = fx.goalGlow || 0;
    var gx = this.X(g.x) + T / 2 + Math.sin(time * 46) * shake * T * 0.12, gy = this.Y(g.y);
    // 色の輪（ゴールを囲む）
    if (pal) {
      var rg = T * 0.06, rad = T * 0.24, pl = 0.75 + 0.25 * Math.sin(time * 3.2);
      ctx.lineWidth = T * 0.13;
      ctx.strokeStyle = pal.base[0];
      ctx.globalAlpha = pl;
      ctx.beginPath(); rrect(ctx, this.X(g.x) - rg, gy - rg, T + 2 * rg, T + 2 * rg, rad, rad, rad, rad); ctx.stroke();
      ctx.lineWidth = Math.max(1, T * 0.035); ctx.strokeStyle = pal.hi;
      ctx.beginPath(); rrect(ctx, this.X(g.x) - rg, gy - rg, T + 2 * rg, T + 2 * rg, rad, rad, rad, rad); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 「この体で来てね」の小さな絵（ゴールの上）
    var cells = this.exitIconCells(X);
    if (!cells.length) return;
    var cw = 0, chh = 0;
    cells.forEach(function (c) { cw = Math.max(cw, c[0] + 1); chh = Math.max(chh, c[1] + 1); });
    var s = T * (cw > 3 ? 0.27 : 0.36), gap = T * 0.045, pad = T * 0.11;
    var iw = cw * s + (cw - 1) * gap, ih = chh * s + (chh - 1) * gap;
    var bw = iw + pad * 2, bh = ih + pad * 2;
    var bob = Math.sin(time * 2.2) * T * 0.04;
    var bx = gx - bw / 2, by = gy - T * 0.26 - bh + bob;
    // 右の壁にかからないよう、はみ出す分だけ左へずらす（角はゴールをさしたまま）
    var maxR = this.X(world.W) - T * 0.15;
    if (bx + bw > maxR) bx = maxR - bw;
    // 台紙と、ゴールをさす小さな角
    ctx.fillStyle = 'rgba(10,20,34,0.78)';
    ctx.beginPath(); rrect(ctx, bx, by, bw, bh, T * 0.12, T * 0.12, T * 0.12, T * 0.12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(gx - T * 0.1, by + bh - 0.5); ctx.lineTo(gx, by + bh + T * 0.12); ctx.lineTo(gx + T * 0.1, by + bh - 0.5); ctx.closePath(); ctx.fill();
    var lit = ok ? 1 : 0;
    ctx.lineWidth = Math.max(1.5, T * 0.045);
    ctx.strokeStyle = ok ? 'rgba(150,255,110,' + (0.75 + 0.25 * Math.sin(time * 6)).toFixed(3) + ')' : 'rgba(150,176,214,0.55)';
    ctx.beginPath(); rrect(ctx, bx, by, bw, bh, T * 0.12, T * 0.12, T * 0.12, T * 0.12); ctx.stroke();
    // マス（色の決まりがなければ、白っぽいマス＝どの色でもよい）
    for (var k = 0; k < cells.length; k++) {
      var cx = bx + pad + cells[k][0] * (s + gap), cy = by + pad + cells[k][1] * (s + gap);
      ctx.fillStyle = pal ? pal.base[k % 2] : '#dfe7f6';
      ctx.beginPath(); rrect(ctx, cx, cy, s, s, s * 0.22, s * 0.22, s * 0.22, s * 0.22); ctx.fill();
      ctx.fillStyle = pal ? pal.hi : '#ffffff';
      ctx.globalAlpha = 0.7;
      ctx.fillRect(cx + s * 0.15, cy + s * 0.12, s * 0.7, s * 0.14);
      ctx.globalAlpha = 1;
    }
    if (lit || glow > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(0.35 * lit + glow * 0.6, 0, 1);
      var gsz = Math.max(bw, bh) * 2.2;
      ctx.drawImage(this.glowG, gx - gsz / 2, by + bh / 2 - gsz / 2, gsz, gsz);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  };

  /* ---------- 1フレームの描画 ---------- */
  Renderer.prototype.draw = function (world, fx, ui, time) {
    var ctx = this.ctx, dpr = this.dpr, T;
    this.buildStatic(world);
    T = this.T;
    // パネルが割れた瞬間の小さな画面ゆれ（第3拡張）
    var shx = 0, shy = 0;
    if (fx.shake > 0.01) { shx = Math.sin(time * 91) * fx.shake * T * 0.09; shy = Math.cos(time * 77) * fx.shake * T * 0.07; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shx || shy) { ctx.fillStyle = C.wall; ctx.fillRect(0, 0, this.w * dpr, this.h * dpr); }
    ctx.drawImage(this.staticLayer, shx * dpr, shy * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);

    // 泡（背景の雰囲気）
    ctx.fillStyle = 'rgba(110,150,210,0.22)';
    for (var bi = 0; bi < fx.bubbles.length; bi++) {
      var bu = fx.bubbles[bi];
      if (bu.hidden) continue;
      ctx.beginPath(); ctx.arc(this.X(bu.x), this.Y(bu.y), bu.r * T, 0, Math.PI * 2); ctx.fill();
    }

    this.drawGoal(world, fx, time);
    // 第5拡張：泉と、ゴールの形の影
    if (world.fountains && world.fountains.length) this.drawFountains(world, fx, time);
    if (world.exit) this.drawExitShadow(world, fx, time);

    // 第4拡張：風（いつも見える線と葉っぱ・境目の影）、スイッチの板と影のブロック、扉、シーソー
    if (world.weightMode) {
      if (world.winds.length) this.drawWind(world, fx, time);
      if (world.sw) this.drawSwitch(world, fx, time);
      if (world.gates.length) this.drawGates(world, fx, time);
      if (world.seesaw) this.drawSeesaw(world, fx, time);
    }

    // 第3拡張：型（パネルのそば）と壁パネル
    if (world.panels && world.panels.length) {
      this.drawMolds(world, fx, time);
      this.drawPanels(world, fx, time);
    }

    // はずれているブロック（拡張：色つき。元の体だったブロックは、くっついていた順の縞を残す）
    var targets = world.state === 'play' ? world.transferTargets() : [];
    var blink = 0.5 + 0.5 * Math.sin(time * 5.2);
    for (var i = 0; i < world.blocks.length; i++) {
      var B = world.blocks[i];
      var wig = fx.wiggle && fx.wiggle[B.id] ? fx.wiggle[B.id] : 0;
      var bx = this.X(B.x + B.off.x + (wig > 0 ? Math.sin(wig * 34) * wig * 0.09 : 0)), by = this.Y(B.y + B.off.y);
      var bpal = palette(B.color);
      var born = B.bornAt >= 0 ? clamp((world.time - B.bornAt) / 0.4, 0, 1) : 1;
      if (born < 1) { ctx.globalAlpha = born; }
      // 乗り移れるブロックは、そっと点滅する
      this.drawPoly(B.cells, bx, by, {
        pal: bpal,
        colorOf: this.blockColorFn(B, bpal),
        flash: Math.max(fx.blockFlash[B.id] || 0, targets.indexOf(B) >= 0 ? 0.06 + 0.16 * blink : 0),
        alpha: born
      });
      // 第5拡張：泉で塗られた直後は、下から新しい色がのぼってくる（上には前の色が少し残る）
      var bw0 = fx.blockWipe && fx.blockWipe[B.id];
      if (bw0 && bw0.t < 1) {
        var opal = palette(bw0.from), bbn = cellBounds(B.cells);
        this.paintWipe(B.cells, bx, by, bbn, bw0.t, { pal: opal, colorOf: this.blockColorFn(B, opal) }, bpal);
      }
      ctx.globalAlpha = 1;
    }
    // 体がさわっている違う色のブロックの辺を、体の色で細く光らせる（参照コマ1・12・13）
    if (world.state === 'play' && world.def.colors) this.drawContacts(world, palette(world.body.color), blink);

    // 残像の枠
    var rel = world.bodyRel();
    if (fx.trail.length) {
      ctx.lineWidth = Math.max(1.5, T * 0.035);
      for (var ti = 0; ti < fx.trail.length; ti++) {
        var tr = fx.trail[ti];
        var a = 0.42 * (1 - tr.age / fx.trailLife);
        if (a <= 0) continue;
        var trc = palette(world.body.color).trail;
        ctx.strokeStyle = 'rgba(' + trc[0] + ',' + trc[1] + ',' + trc[2] + ',' + a.toFixed(3) + ')';
        ctx.beginPath();
        var ed = tr.edges, tx = this.X(tr.x), ty = this.Y(tr.y);
        for (var k = 0; k < ed.length; k++) {
          ctx.moveTo(tx + ed[k][0] * T, ty + ed[k][1] * T);
          ctx.lineTo(tx + ed[k][2] * T, ty + ed[k][3] * T);
        }
        ctx.stroke();
      }
    }

    // 体
    var b = world.body;
    var bodyX = this.X(b.x + b.off.x), bodyY = this.Y(b.y + b.off.y);
    var bb = world.bodyBounds();
    var pal = palette(b.color);
    // 接地の光（床の線が体の色で光る。黄色＝オレンジ）
    if (b.grounded && world.state !== 'intro') {
      ctx.globalCompositeOperation = 'lighter';
      var s0 = cellSet(rel);
      for (var gi = 0; gi < rel.length; gi++) {
        var gx = rel[gi][0], gyy = rel[gi][1];
        if ((gx + ',' + (gyy + 1)) in s0) continue;
        var lx = bodyX + gx * T, ly = bodyY + (gyy + 1) * T;
        var lg = ctx.createLinearGradient(lx - T * 0.6, 0, lx + T * 1.6, 0);
        lg.addColorStop(0, 'rgba(' + pal.floor + ',0)'); lg.addColorStop(0.3, 'rgba(' + pal.floor + ',0.55)');
        lg.addColorStop(0.7, 'rgba(' + pal.floor + ',0.55)'); lg.addColorStop(1, 'rgba(' + pal.floor + ',0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx - T * 0.6, ly - T * 0.03, T * 2.2, T * 0.08);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // 合体した瞬間の光
    if (fx.bodyFlash > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = clamp(fx.bodyFlash, 0, 1) * 0.8;
      var cxm = bodyX + (bb.minx + bb.maxx + 1) / 2 * T, cym = bodyY + (bb.miny + bb.maxy + 1) / 2 * T;
      var gsz = T * (Math.max(bb.w, bb.h) + 3);
      ctx.drawImage(b.color === 'yellow' ? this.glowY : this.glowFor(pal.rgb), cxm - gsz / 2, cym - gsz / 2, gsz, gsz);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.save();
    // つぶれ・のび（足元を基準に）
    var footX = bodyX + (bb.minx + bb.maxx + 1) / 2 * T, footY = bodyY + (bb.maxy + 1) * T;
    ctx.translate(footX, footY);
    ctx.scale(fx.squashX, fx.squashY);
    ctx.translate(-footX, -footY);
    var pieces = b.pieces;
    var pieceIdx = [];
    for (var ci0 = 0; ci0 < b.core.length; ci0++) pieceIdx.push(-1);
    for (var pi = 0; pi < pieces.length; pi++) for (var pc = 0; pc < pieces[pi].cells.length; pc++) pieceIdx.push(pi);
    // くっついたブロックごとに少しだけ色を変える（参照画像の縞）
    this.drawPoly(rel, bodyX, bodyY, {
      pal: pal,
      colorOf: function (ci) {
        var p = pieceIdx[ci];
        if (p < 0) return pal.core;
        return pal.base[p % 2];
      },
      offOf: function (ci) {
        var p = pieceIdx[ci];
        return p < 0 ? null : pieces[p].off;
      },
      flash: fx.bodyFlash
    });
    // 第5拡張：泉で塗られた直後は、下から新しい色がのぼってくる
    if (fx.paintWipe && fx.paintWipe.t < 1) {
      var wpal = palette(fx.paintWipe.from);
      this.paintWipe(rel, bodyX, bodyY, { minx: bb.minx, miny: bb.miny, maxx: bb.maxx, maxy: bb.maxy }, fx.paintWipe.t, {
        pal: wpal,
        colorOf: function (ci) { var p = pieceIdx[ci]; return p < 0 ? wpal.core : wpal.base[p % 2]; },
        offOf: function (ci) { var p = pieceIdx[ci]; return p < 0 ? null : pieces[p].off; }
      }, pal);
    }
    // 目は「もとの形」のいちばん下の段に出る（乗り移ると、新しい体の下の方へ）
    var ec = world.eyeCell();
    if (!fx.eyeMove) this.drawEyes(bodyX + ec[0] * T, bodyY + ec[1] * T, fx.eyes, time);
    ctx.restore();
    if (fx.eyeMove) {
      // 乗り移りの瞬間：目が前の体から新しい体へ、小さく弧をえがいて飛ぶ
      var em = fx.eyeMove, et = easeOut(clamp(em.t, 0, 1));
      var tgx = b.x + b.off.x + ec[0], tgy = b.y + b.off.y + ec[1];
      var exx = lerp(em.fx, tgx, et), eyy = lerp(em.fy, tgy, et) - Math.sin(Math.PI * clamp(em.t, 0, 1)) * 0.7;
      this.drawEyes(this.X(exx), this.Y(eyy), fx.eyes, time);
    }

    // 粒
    for (var q = 0; q < fx.particles.length; q++) {
      var P = fx.particles[q];
      var lifeK = 1 - P.age / P.life;
      if (lifeK <= 0) continue;
      ctx.globalAlpha = clamp(lifeK * 1.4, 0, 1);
      ctx.fillStyle = P.color;
      var ps = P.size * T * (P.shrink ? lifeK : 1);
      if (P.kind === 'shard' || P.kind === 'edge') {
        // パネルの破片：回りながら飛ぶ小さな四角と、白い縁どりのかけら（参照 1-4 の frame02・03）
        ctx.save();
        ctx.translate(this.X(P.x), this.Y(P.y));
        ctx.rotate(P.rot || 0);
        if (P.kind === 'shard') {
          ctx.fillRect(-ps / 2, -ps / 2, ps, ps);
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(-ps / 2, -ps / 2, ps, ps * 0.22);
        } else {
          ctx.strokeStyle = P.color; ctx.lineWidth = Math.max(1.5, T * 0.06); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(-ps / 2, ps / 2); ctx.lineTo(-ps / 2, -ps / 2); ctx.lineTo(ps / 2, -ps / 2); ctx.stroke();
        }
        ctx.restore();
      } else if (P.kind === 'star') {
        var sx = this.X(P.x), sy = this.Y(P.y);
        ctx.beginPath();
        ctx.moveTo(sx, sy - ps); ctx.lineTo(sx + ps * 0.3, sy - ps * 0.3); ctx.lineTo(sx + ps, sy);
        ctx.lineTo(sx + ps * 0.3, sy + ps * 0.3); ctx.lineTo(sx, sy + ps); ctx.lineTo(sx - ps * 0.3, sy + ps * 0.3);
        ctx.lineTo(sx - ps, sy); ctx.lineTo(sx - ps * 0.3, sy - ps * 0.3); ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(this.X(P.x) - ps / 2, this.Y(P.y) - ps / 2, ps, ps);
      }
    }
    ctx.globalAlpha = 1;

    // 第6拡張：色のカーテン（体・ブロックより手前のうすい幕。すり抜けている体は幕ごしに見える）
    if (world.curtains && world.curtains.length) this.drawCurtains(world, fx, time);

    // 第5拡張：ゴールの条件の絵（体より手前に、いつも見える）
    if (world.exit) this.drawExitSign(world, fx, time);

    // ヒントの手
    if (fx.hint && fx.hint.alpha > 0.01) this.drawHint(world, fx.hint, time);
    if (shx || shy) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 画面の暗転・色かぶり（合体の瞬間・成長）
    if (fx.dim > 0) {
      ctx.fillStyle = 'rgba(4,8,20,' + (fx.dim * 0.35).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (fx.warm > 0) {
      ctx.fillStyle = 'rgba(160,90,60,' + (fx.warm * 0.22).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // 画面の縁が光る（黄色＝合体、緑＝クリア）
    if (fx.edge && fx.edge.a > 0.01) this.drawEdgeFlash(fx.edge);

    this.drawUI(ui, time);

    if (ui.fade > 0) {
      ctx.fillStyle = 'rgba(5,9,15,' + clamp(ui.fade, 0, 1).toFixed(3) + ')';
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (ui.menuOpen > 0.01) {
      this.drawMenu(ui, time);
      this.drawUI(ui, time); // 面えらびを閉じるボタンは上に見せる
    }
  };

  Renderer.prototype.drawEdgeFlash = function (edge) {
    var ctx = this.ctx;
    var a = clamp(edge.a, 0, 1);
    var m1 = 10 + (1 - a) * 6, m2 = 24 + (1 - a) * 10;
    var rad = Math.min(this.w, this.h) * 0.05;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(' + edge.rgb + ',' + (a * 0.95).toFixed(3) + ')';
    ctx.beginPath(); rrect(ctx, m1, m1, this.w - 2 * m1, this.h - 2 * m1, rad, rad, rad, rad); ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(' + edge.rgb + ',' + (a * 0.8).toFixed(3) + ')';
    ctx.beginPath(); rrect(ctx, m2, m2, this.w - 2 * m2, this.h - 2 * m2, rad * 0.8, rad * 0.8, rad * 0.8, rad * 0.8); ctx.stroke();
    // 内側のにじみ
    ctx.lineWidth = 18;
    ctx.strokeStyle = 'rgba(' + edge.rgb + ',' + (a * 0.12).toFixed(3) + ')';
    ctx.beginPath(); rrect(ctx, m1 + 6, m1 + 6, this.w - 2 * m1 - 12, this.h - 2 * m1 - 12, rad, rad, rad, rad); ctx.stroke();
  };

  /* ---------- 固定UI：大きなアイコン2つ（面えらび・巻き戻し）と、右上の小さなお助けの星 ---------- */
  // お助けの星は、タップできる広さは他のボタンと同じ（指に十分）で、見た目はその内側に小さく・うすく
  Renderer.prototype.uiButtons = function () {
    var R = clamp(Math.min(this.w, this.h) * 0.048, 30, 46);
    var pad = Math.max(12, R * 0.4);
    return [
      { id: 'menu', x: pad + R, y: pad + R, r: R },
      { id: 'rewind', x: pad + R * 3 + pad * 0.6, y: pad + R, r: R },
      { id: 'help', x: this.w - pad - R, y: pad + R, r: R }
    ];
  };

  // 星の形（5つの角）
  function starPath(ctx, r, inner) {
    ctx.beginPath();
    for (var k = 0; k < 10; k++) {
      var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 === 0 ? r : r * inner;
      if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  Renderer.prototype.drawHelpButton = function (bt, ui, time) {
    var ctx = this.ctx, g = ui.helpGlow || 0, pressed = ui.pressed === 'help';
    var r = bt.r * 0.62 * (pressed ? 0.9 : 1);
    ctx.save();
    ctx.translate(bt.x, bt.y);
    // うすい丸（ふだんは目立たない）
    ctx.fillStyle = 'rgba(10,20,34,' + (0.28 + 0.2 * g).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,176,214,' + (0.28 + 0.4 * g).toFixed(3) + ')'; ctx.lineWidth = 1.5;
    ctx.stroke();
    // 考え中・お助け中は、星のまわりがふんわり光る
    if (g > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      var gl = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.7);
      gl.addColorStop(0, 'rgba(255,220,110,' + (0.35 * g).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,220,110,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    // 星（考え中はくるくる回る）
    ctx.rotate((ui.helpSpin || 0) + Math.sin(time * 1.3) * 0.06);
    var sr = r * 0.62 * (1 + 0.08 * g * Math.sin(time * 9));
    ctx.fillStyle = 'rgba(255,214,90,' + (0.5 + 0.45 * g).toFixed(3) + ')';
    starPath(ctx, sr, 0.46); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,215,' + (0.35 + 0.4 * g).toFixed(3) + ')';
    starPath(ctx, sr * 0.45, 0.46); ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.drawUI = function (ui, time) {
    var ctx = this.ctx;
    var btns = this.uiButtons();
    for (var i = 0; i < btns.length; i++) {
      var bt = btns[i];
      if (bt.id === 'help') { if (!ui.menuOpen || ui.menuOpen < 0.5) this.drawHelpButton(bt, ui, time); continue; }
      var pressed = ui.pressed === bt.id;
      var r = bt.r * (pressed ? 0.9 : 1);
      if (bt.id === 'rewind' && ui.rewindPulse > 0) {
        var pp = (time * 1.6) % 1;
        ctx.strokeStyle = 'rgba(255,210,70,' + ((1 - pp) * 0.7 * ui.rewindPulse).toFixed(3) + ')';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(bt.x, bt.y, r * (1 + pp * 0.6), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = pressed ? 'rgba(40,62,95,0.85)' : 'rgba(10,20,34,0.62)';
      ctx.beginPath(); ctx.arc(bt.x, bt.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(150,176,214,0.7)'; ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.save();
      ctx.translate(bt.x, bt.y);
      if (bt.id === 'menu') {
        // 面えらび：小さな四角4つ（黄・黄・黄・緑）
        var q = r * 0.32, gap = r * 0.1;
        var cols = ['#f4c51b', '#f4c51b', '#f4c51b', '#52c414'];
        for (var k = 0; k < 4; k++) {
          var qx = (k % 2 === 0 ? -q - gap / 2 : gap / 2), qy = (k < 2 ? -q - gap / 2 : gap / 2);
          ctx.fillStyle = cols[k];
          ctx.beginPath(); rrect(ctx, qx, qy, q, q, q * 0.25, q * 0.25, q * 0.25, q * 0.25); ctx.fill();
        }
      } else {
        // 巻き戻し：くるっと矢印
        ctx.strokeStyle = '#e8eef8'; ctx.lineWidth = r * 0.14; ctx.lineCap = 'round';
        var ar = r * 0.42;
        ctx.beginPath(); ctx.arc(0, 0, ar, Math.PI * 0.95, Math.PI * 2.6); ctx.stroke();
        var ax = Math.cos(Math.PI * 0.95) * ar, ay = Math.sin(Math.PI * 0.95) * ar;
        ctx.fillStyle = '#e8eef8';
        ctx.beginPath();
        ctx.moveTo(ax - r * 0.2, ay - r * 0.08);
        ctx.lineTo(ax + r * 0.12, ay - r * 0.12);
        ctx.lineTo(ax - r * 0.02, ay + r * 0.22);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  };

  /* ---------- ヒントの手（文字なしで操作を伝える） ---------- */
  // 指さしの手（指先が (x, y)）。輪郭を先に太く描いてから白で塗り、形の継ぎ目の線を消す
  Renderer.prototype.drawHand = function (x, y, s, press) {
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    var k = s * (press ? 0.92 : 1);
    ctx.scale(k, k);
    function shapes() {
      ctx.beginPath(); rrect(ctx, -0.115, 0, 0.23, 0.62, 0.115, 0.115, 0.04, 0.04);           // 人さし指
      ctx.moveTo(0.4, 0.62); rrect(ctx, -0.2, 0.36, 0.58, 0.58, 0.14, 0.16, 0.22, 0.2);       // 手のひら
      ctx.moveTo(0.25, 0.42); ctx.arc(0.16, 0.42, 0.095, 0, Math.PI * 2);                     // 折った指
      ctx.moveTo(0.37, 0.48); ctx.arc(0.29, 0.48, 0.085, 0, Math.PI * 2);
      ctx.moveTo(0.41, 0.56); ctx.arc(0.355, 0.57, 0.065, 0, Math.PI * 2);
      ctx.moveTo(-0.14, 0.62); ctx.ellipse(-0.23, 0.6, 0.085, 0.17, -0.55, 0, Math.PI * 2);   // 親指
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(18,28,48,0.95)';
    ctx.lineWidth = 0.13;
    shapes(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    shapes(); ctx.fill();
    // 爪
    ctx.fillStyle = 'rgba(255,214,190,0.9)';
    ctx.beginPath(); rrect(ctx, -0.065, 0.05, 0.13, 0.13, 0.06, 0.06, 0.03, 0.03); ctx.fill();
    ctx.restore();
  };

  Renderer.prototype.arrow = function (x, y, dx, dy, len, alpha) {
    var ctx = this.ctx;
    var T = this.T;
    ctx.strokeStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = T * 0.12; ctx.lineCap = 'round';
    var ex = x + dx * len, ey = y + dy * len;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex - dx * T * 0.2, ey - dy * T * 0.2); ctx.stroke();
    var px = -dy, py = dx, hs = T * 0.32;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - dx * hs + px * hs * 0.75, ey - dy * hs + py * hs * 0.75);
    ctx.lineTo(ex - dx * hs - px * hs * 0.75, ey - dy * hs - py * hs * 0.75);
    ctx.closePath(); ctx.fill();
  };

  Renderer.prototype.drawHint = function (world, hint, time) {
    var ctx = this.ctx, T = this.T;
    var b = world.body, bb = world.bodyBounds();
    // 体の上（画面からはみ出さない位置）に出す
    var cx = this.X(b.x + (bb.minx + bb.maxx + 1) / 2);
    var topY = this.Y(b.y + bb.miny);
    var cy = topY - T * 2.6;
    if (cy < T * 2.2) cy = this.Y(b.y + bb.maxy + 1) + T * 1.6;
    cx = clamp(cx, T * 2.5, this.w - T * 2.5);
    cy = clamp(cy, T * 2.2, this.h - T * 2.2);
    var a = hint.alpha;
    var s = T * 1.5;
    var t = time % 1.5;
    var tapB = null;
    if (hint.gesture === 'tap') {
      // タップする指は、乗り移れるブロックの上に出す（体にいちばん近いマス）
      for (var ti = 0; ti < world.blocks.length; ti++) if (world.blocks[ti].letter === hint.tapOn) tapB = world.blocks[ti];
      if (!tapB) return;
      var tb = world.blockAbs(tapB), ba = world.bodyAbs(), bestD = Infinity, pick = tb[0];
      for (var tk = 0; tk < tb.length; tk++) for (var tj = 0; tj < ba.length; tj++) {
        var dd = Math.abs(tb[tk][0] - ba[tj][0]) + Math.abs(tb[tk][1] - ba[tj][1]);
        if (dd < bestD) { bestD = dd; pick = tb[tk]; }
      }
      cx = this.X(pick[0] + 0.5 + tapB.off.x); cy = this.Y(pick[1] + 0.5 + tapB.off.y);
    }
    ctx.globalAlpha = a;
    if (tapB) {
      var t3 = time % 1.3, pressT = t3 - 0.35;
      var pressed = pressT >= 0 && pressT < 0.14;
      if (pressT >= 0 && pressT < 0.7) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * (1 - pressT / 0.7) * 0.95).toFixed(3) + ')';
        ctx.lineWidth = T * 0.09;
        ctx.beginPath(); ctx.arc(cx, cy, T * (0.3 + pressT * 1.5), 0, Math.PI * 2); ctx.stroke();
      }
      var lift = pressT < 0 ? (1 - t3 / 0.35) * T * 0.35 : pressed ? 0 : Math.min(1, (pressT - 0.14) / 0.3) * T * 0.35;
      this.drawHand(cx, cy + lift, s, pressed);
      ctx.globalAlpha = 1;
      return;
    }
    // 背景の丸
    ctx.fillStyle = 'rgba(8,14,26,0.38)';
    ctx.beginPath(); ctx.arc(cx, cy + T * 0.3, T * 1.8, 0, Math.PI * 2); ctx.fill();
    var g = hint.gesture;
    if (g === 'drag-left' || g === 'drag-right') {
      var d = g === 'drag-left' ? -1 : 1;
      var u = easeOut(clamp(t / 1.0, 0, 1));
      var hx = cx + d * lerp(-T * 0.9, T * 0.9, u);
      this.arrow(cx - d * T * 0.9, cy + T * 1.25, d, 0, T * 1.8, 0.75 * a);
      this.drawHand(hx, cy - T * 0.5, s, false);
    } else if (g === 'flick') {
      var u2 = clamp(t / 0.45, 0, 1);
      var hy = cy + lerp(T * 0.5, -T * 0.7, easeOut(u2));
      this.arrow(cx + T * 1.05, cy + T * 0.9, 0, -1, T * 1.7, 0.75 * a);
      ctx.globalAlpha = a * (t < 0.9 ? 1 : clamp(1 - (t - 0.9) / 0.4, 0, 1));
      this.drawHand(cx - T * 0.2, hy - T * 0.2, s, false);
    } else if (g === 'flick-left' || g === 'flick-right') {
      // 難易度改修：ななめ上へのフリック（その向きへ跳ぶ）。矢印も指もななめに動く
      var fdir = g === 'flick-left' ? -1 : 1, ux = 0.6 * fdir, uy = -0.8;
      var u3 = easeOut(clamp(t / 0.45, 0, 1));
      var hx3 = cx + lerp(-ux * T * 0.6, ux * T * 0.6, u3), hy3 = cy + lerp(T * 0.5, -T * 0.5, u3);
      this.arrow(cx - fdir * T * 0.55, cy + T * 1.0, ux, uy, T * 1.8, 0.75 * a);
      ctx.globalAlpha = a * (t < 0.9 ? 1 : clamp(1 - (t - 0.9) / 0.4, 0, 1));
      this.drawHand(hx3 - T * 0.2, hy3 - T * 0.2, s, false);
    } else if (g === 'doubletap') {
      var taps = [0.15, 0.45];
      var press = false;
      for (var i = 0; i < taps.length; i++) {
        var dtp = t - taps[i];
        if (dtp >= 0 && dtp < 0.12) press = true;
        if (dtp >= 0 && dtp < 0.6) {
          var rr = T * (0.25 + dtp * 1.6);
          ctx.strokeStyle = 'rgba(255,255,255,' + (a * (1 - dtp / 0.6) * 0.9).toFixed(3) + ')';
          ctx.lineWidth = T * 0.08;
          ctx.beginPath(); ctx.arc(cx, cy - T * 0.55, rr, 0, Math.PI * 2); ctx.stroke();
        }
      }
      this.drawHand(cx, cy - T * 0.55 + (press ? T * 0.08 : 0), s, press);
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- 面えらび ---------- */
  /* ---------- 第3拡張：型と壁パネル ---------- */
  // 斜め縞の模様（型の縁）
  Renderer.prototype.stripePattern = function () {
    var n = Math.max(6, Math.round(this.T * 0.3 * this.dpr));
    if (this.stripe && this.stripe.n === n) return this.stripe.pat;
    var cv = makeCanvas(n, n), g = cv.getContext('2d');
    g.fillStyle = C.moldStripeA; g.fillRect(0, 0, n, n);
    g.strokeStyle = C.moldStripeB; g.lineWidth = n * 0.3;
    g.beginPath();
    for (var c = 0; c <= 2 * n; c += n) { g.moveTo(c + 1, -1); g.lineTo(-1, c + 1); }
    g.stroke();
    var pat = this.ctx.createPattern(cv, 'repeat');
    if (pat && pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(1 / this.dpr));
    this.stripe = { n: n, pat: pat };
    return pat;
  };

  // いまの体の形が型の中に収まる置き方のうち、体にいちばん近いもの（収まらなければ null）
  // → 型のどのマスが埋まるかを濃く見せる（あと何マス足りないかが、文字なしで分かる）
  Renderer.prototype.moldFit = function (world, mold) {
    var rel = world.bodyRel(), b = world.body;
    var ms = cellSet(mold.cells), best = null, bestD = Infinity;
    for (var i = 0; i < mold.cells.length; i++) {
      var tx = mold.cells[i][0] - rel[0][0], ty = mold.cells[i][1] - rel[0][1];
      var ok = true;
      for (var k = 0; k < rel.length && ok; k++) ok = ((rel[k][0] + tx) + ',' + (rel[k][1] + ty)) in ms;
      if (!ok) continue;
      var d = Math.abs(tx - b.x) + Math.abs(ty - b.y);
      if (d < bestD) { bestD = d; best = { x: tx, y: ty }; }
    }
    if (!best) return null;
    return rel.map(function (c) { return [c[0] + best.x, c[1] + best.y]; });
  };

  Renderer.prototype.edgePath = function (cells) {
    var ctx = this.ctx, T = this.T, ed = outlineEdges(cells);
    ctx.beginPath();
    for (var k = 0; k < ed.length; k++) {
      ctx.moveTo(this.X(ed[k][0]), this.Y(ed[k][1]));
      ctx.lineTo(this.X(ed[k][2]), this.Y(ed[k][3]));
    }
    return T;
  };

  Renderer.prototype.drawMolds = function (world, fx, time) {
    var ctx = this.ctx, T = this.T;
    var pal = palette(world.body.color);
    for (var i = 0; i < world.panels.length; i++) {
      var P = world.panels[i], m = P.mold.cells;
      ctx.globalAlpha = P.broken ? 0.4 : 1;
      ctx.fillStyle = C.moldFill;
      for (var k = 0; k < m.length; k++) ctx.fillRect(this.X(m[k][0]) + 1, this.Y(m[k][1]) + 1, T - 2, T - 2);
      // 体がこの型に収まるなら、埋まるマスを濃く（足りないマスはうすいまま）
      var fit = P.broken || world.state === 'intro' ? null : this.moldFit(world, P.mold);
      if (fit) {
        ctx.fillStyle = C.moldFit;
        for (var f = 0; f < fit.length; f++) ctx.fillRect(this.X(fit[f][0]) + T * 0.1, this.Y(fit[f][1]) + T * 0.1, T * 0.8, T * 0.8);
      }
      // 縞の縁どり
      ctx.lineCap = 'square';
      ctx.lineWidth = T * 0.14;
      ctx.strokeStyle = this.stripePattern() || C.moldStripeB;
      this.edgePath(m); ctx.stroke();
      // 形が合った：型がそっと光る（体の色で）
      var gl = (P.matched && !P.broken ? 0.45 + 0.2 * Math.sin(time * 6) : 0) + (fx.moldGlow && fx.moldGlow[P.id] || 0);
      if (gl > 0.01) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(' + pal.rgb + ',' + clamp(0.5 * gl, 0, 0.8).toFixed(3) + ')';
        ctx.lineWidth = T * 0.24;
        this.edgePath(m); ctx.stroke();
        ctx.fillStyle = 'rgba(' + pal.rgb + ',' + clamp(0.14 * gl, 0, 0.3).toFixed(3) + ')';
        for (var q = 0; q < m.length; q++) ctx.fillRect(this.X(m[q][0]), this.Y(m[q][1]), T, T);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }
  };

  function mixRgb(a, b, t) { return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))].join(','); }

  Renderer.prototype.drawPanels = function (world, fx, time) {
    var ctx = this.ctx, T = this.T;
    for (var i = 0; i < world.panels.length; i++) {
      var P = world.panels[i];
      if (P.broken) continue;
      var bump = fx.panelBump && fx.panelBump[P.id] || 0;
      var hot = fx.panelHot && fx.panelHot[P.id] || 0;
      var sx = bump > 0 ? Math.sin(time * 60) * bump * T * 0.07 : 0;
      var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
      P.cells.forEach(function (c) { minx = Math.min(minx, c[0]); miny = Math.min(miny, c[1]); maxx = Math.max(maxx, c[0]); maxy = Math.max(maxy, c[1]); });
      var x0 = this.X(minx) + sx + T * 0.06, y0 = this.Y(miny) + T * 0.04, w = (maxx - minx + 1) * T - T * 0.12, h = (maxy - miny + 1) * T - T * 0.08;
      var rad = T * 0.14;
      ctx.save();
      ctx.beginPath(); rrect(ctx, x0, y0, w, h, rad, rad, rad, rad);
      var fill = mixRgb(C.panel, C.panelHot, hot * 0.55);
      var gr = ctx.createLinearGradient(0, y0, 0, y0 + h);
      gr.addColorStop(0, 'rgba(' + fill + ',' + (0.55 + 0.15 * hot).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(' + fill + ',' + (0.72 + 0.15 * hot).toFixed(3) + ')');
      ctx.fillStyle = gr; ctx.fill();
      // 中のうすい格子（半透明の板らしさ）
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,200,200,' + (0.06 + 0.08 * hot).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var yy = miny; yy <= maxy + 1; yy++) { ctx.moveTo(x0, this.Y(yy)); ctx.lineTo(x0 + w, this.Y(yy)); }
      ctx.stroke();
      ctx.restore();
      // 縁（ゆっくり息をするように明るさが変わる。合った形が近づくと白っぽく）
      var breathe = 0.55 + 0.12 * Math.sin(time * 2.2 + i);
      ctx.strokeStyle = 'rgba(' + mixRgb(C.panelLine, [240, 244, 255], hot) + ',' + clamp(breathe + 0.35 * hot + 0.4 * bump, 0, 1).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, T * (0.06 + 0.03 * hot));
      ctx.beginPath(); rrect(ctx, x0, y0, w, h, rad, rad, rad, rad); ctx.stroke();
    }
    // 割れた瞬間：パネルが白く光って消える（参照 1-7 の frame07）
    if (fx.panelGhosts) {
      for (var g = 0; g < fx.panelGhosts.length; g++) {
        var G = fx.panelGhosts[g], a = 1 - G.t / 0.18;
        if (a <= 0) continue;
        ctx.fillStyle = 'rgba(226,236,255,' + (a * 0.85).toFixed(3) + ')';
        for (var c = 0; c < G.cells.length; c++) ctx.fillRect(this.X(G.cells[c][0]) - 1, this.Y(G.cells[c][1]) - 1, T + 2, T + 2);
      }
    }
  };

  /* ---------- 第4拡張：重さの仕掛け ---------- */
  function cellBounds(cells) {
    var b = { minx: Infinity, miny: Infinity, maxx: -Infinity, maxy: -Infinity };
    for (var i = 0; i < cells.length; i++) {
      b.minx = Math.min(b.minx, cells[i][0]); b.miny = Math.min(b.miny, cells[i][1]);
      b.maxx = Math.max(b.maxx, cells[i][0]); b.maxy = Math.max(b.maxy, cells[i][1]);
    }
    return b;
  }
  // 決まった乱数（毎フレーム同じ値）
  function hash(i, k) { var v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }
  function swRgba(a) { return 'rgba(' + C.sw.join(',') + ',' + clamp(a, 0, 1).toFixed(3) + ')'; }

  // 影のブロック1つ（点線の枠＋うすい塗り。満ちた分は色がつく）
  Renderer.prototype.ghostCell = function (cx, cy, lit, rgb, alpha) {
    var ctx = this.ctx, T = this.T;
    var x = this.X(cx) + T * 0.1, y = this.Y(cy) + T * 0.1, s = T * 0.8, rad = T * 0.14;
    ctx.beginPath(); rrect(ctx, x, y, s, s, rad, rad, rad, rad);
    ctx.fillStyle = lit ? 'rgba(' + rgb + ',' + (0.42 * alpha).toFixed(3) + ')' : 'rgba(210,222,245,' + (0.08 * alpha).toFixed(3) + ')';
    ctx.fill();
    ctx.setLineDash([T * 0.12, T * 0.09]);
    ctx.lineWidth = Math.max(1.5, T * 0.05);
    ctx.strokeStyle = lit ? 'rgba(' + rgb + ',' + (0.95 * alpha).toFixed(3) + ')' : 'rgba(220,230,250,' + (0.55 * alpha).toFixed(3) + ')';
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // 鋼の板（シーソーの座席・スイッチの板・扉で共通）
  Renderer.prototype.steelBox = function (x0, y0, w, h, rad) {
    var ctx = this.ctx, T = this.T;
    var gr = ctx.createLinearGradient(0, y0, 0, y0 + Math.min(h, T * 2));
    gr.addColorStop(0, C.steelHi); gr.addColorStop(0.18, C.steel); gr.addColorStop(1, C.steelLo);
    ctx.beginPath(); rrect(ctx, x0, y0, w, h, rad, rad, rad, rad);
    ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = Math.max(1.5, T * 0.05); ctx.strokeStyle = C.steelDark; ctx.stroke();
  };

  // 目じるしの灯り（スイッチの板と扉に同じ数だけ並ぶ。乗っている重さの分だけ光る）
  Renderer.prototype.lamp = function (x, y, on, pulse) {
    var ctx = this.ctx, T = this.T, r = T * 0.11;
    if (on) {
      ctx.fillStyle = swRgba(0.25 + 0.15 * pulse);
      ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = on ? 'rgb(' + C.sw.join(',') + ')' : 'rgba(24,34,52,0.9)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(1, T * 0.03); ctx.strokeStyle = on ? 'rgba(230,255,250,0.9)' : 'rgba(150,170,200,0.5)'; ctx.stroke();
  };

  // 風：吹いている場所は、いつも流れる線と葉っぱで見える。流されない重さの目安は、風下の入口の床の影のブロック
  Renderer.prototype.windGhostCells = function (world, Z) {
    var key = world.def.id + ':' + Z.x0 + ',' + Z.y0 + ',' + Z.x1 + ',' + Z.y1;
    this.windGhosts = this.windGhosts || {};
    if (this.windGhosts[key] !== undefined) return this.windGhosts[key];
    var L = root.BP.Engine.parseLevel(world.def), W = L.W, res = null;
    // （第6拡張：カーテン（6）は空気と同じく風が通る）
    var free = function (x, y) { var v = L.grid[y * W + x]; return x >= 0 && x < W && y >= 0 && y < L.H && (v === 0 || v === 6); };
    var floor = function (x, y) { return y + 1 >= L.H || L.grid[(y + 1) * W + x] === 1; };
    for (var y = Z.y1; y >= Z.y0 && !res; y--) {
      var run = [];
      for (var k = 0; k <= Z.x1 - Z.x0; k++) {
        var x = Z.dir < 0 ? Z.x0 + k : Z.x1 - k;
        if (free(x, y) && floor(x, y)) { run.push([x, y]); if (run.length >= Z.min) { res = run; break; } }
        else run = [];
      }
    }
    this.windGhosts[key] = res;
    return res;
  };

  Renderer.prototype.drawWind = function (world, fx, time) {
    var ctx = this.ctx, T = this.T, grid = world.grid, W = world.W;
    var solidAt = function (x, y) { var c = Math.floor(x), r = Math.floor(y); return c < 0 || c >= W || r < 0 || r >= world.H || (grid[r * W + c] !== 0 && grid[r * W + c] !== 6); };
    var bodyW = world.bodyRel().length;
    var bpal = palette(world.body.color);
    for (var zi = 0; zi < world.winds.length; zi++) {
      var Z = world.winds[zi], zw = Z.x1 - Z.x0 + 1, zh = Z.y1 - Z.y0 + 1, dir = Z.dir;
      // うすい帯
      ctx.fillStyle = 'rgba(' + C.wind.join(',') + ',0.05)';
      for (var cy = Z.y0; cy <= Z.y1; cy++) for (var cx = Z.x0; cx <= Z.x1; cx++) {
        if (!solidAt(cx + 0.5, cy + 0.5)) ctx.fillRect(this.X(cx), this.Y(cy), T + 0.5, T + 0.5);
      }
      // 境目の目安：この重さ（マスの数）なら流されない。いまの体の重さの分だけ色がつく
      var gh = this.windGhostCells(world, Z);
      if (gh) {
        var full = bodyW >= Z.min, pulse = 0.5 + 0.5 * Math.sin(time * 3);
        for (var gi = 0; gi < gh.length; gi++) this.ghostCell(gh[gi][0], gh[gi][1], gi < bodyW, bpal.rgb, full ? 0.75 + 0.25 * pulse : 0.85);
      }
      // 流れる線
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, T * 0.045);
      var n = Math.ceil(zw * zh * 0.45);
      for (var i = 0; i < n; i++) {
        var r1 = hash(i, zi + 1), r2 = hash(i, zi + 7), r3 = hash(i, zi + 13);
        var spd = 2.2 * (0.9 + 0.6 * r3), len = 0.5 + 0.9 * r2, span = zw + len;
        var ph = (r1 * span + time * spd) % span;
        var xh = dir > 0 ? Z.x0 + ph : Z.x1 + 1 - ph;
        var yy = Z.y0 + 0.2 + hash(i, zi + 21) * (zh - 0.4) + Math.sin(time * 2.1 + i * 1.7) * 0.07;
        var xa = Math.max(Z.x0, Math.min(Z.x1 + 1, xh)), xb = Math.max(Z.x0, Math.min(Z.x1 + 1, xh - dir * len));
        if (Math.abs(xa - xb) < 0.05 || solidAt((xa + xb) / 2, yy)) continue;
        var edge = clamp(Math.min(ph, span - ph) / 1.2, 0, 1);
        ctx.strokeStyle = 'rgba(' + C.wind.join(',') + ',' + (0.3 * edge).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(this.X(xb), this.Y(yy)); ctx.lineTo(this.X(xa), this.Y(yy)); ctx.stroke();
      }
      // 葉っぱ（くるくる回りながら流れる）
      var nl = Math.max(2, Math.round(zw * zh / 12));
      for (var j = 0; j < nl; j++) {
        var q1 = hash(j, zi + 31), q2 = hash(j, zi + 37);
        var lspan = zw + 1, lph = (q1 * lspan + time * 2.2 * (0.8 + 0.3 * q2)) % lspan;
        var lx = dir > 0 ? Z.x0 - 0.5 + lph : Z.x1 + 1.5 - lph;
        var ly = Z.y0 + 0.3 + q2 * (zh - 0.6) + Math.sin(time * 3.1 + j * 2.3) * 0.22;
        if (solidAt(lx, ly)) continue;
        var la = clamp(Math.min(lph, lspan - lph) / 0.8, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.85 * la;
        ctx.translate(this.X(lx), this.Y(ly));
        ctx.rotate(time * (3 + q2 * 3) * dir + j);
        ctx.fillStyle = C.leaf[j % C.leaf.length];
        ctx.beginPath(); ctx.ellipse(0, 0, T * 0.17, T * 0.08, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(40,90,30,0.6)'; ctx.lineWidth = Math.max(1, T * 0.02);
        ctx.beginPath(); ctx.moveTo(-T * 0.15, 0); ctx.lineTo(T * 0.15, 0); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  };

  // 重さスイッチ：板は乗っている重さの分だけ沈む。上には必要な重さの分の影のブロック。灯りは扉にも同じ数
  Renderer.prototype.drawSwitch = function (world, fx, time) {
    var ctx = this.ctx, T = this.T, S = world.sw;
    var b = cellBounds(S.plate.cells), off = S.plate.off, wd = b.maxx - b.minx + 1;
    var lit = Math.min(S.weight, S.need), pulse = 0.5 + 0.5 * Math.sin(time * 4);
    // 影のブロック（板の上。満ちたら消えていく）
    var ga = S.active ? 0.25 : 0.9;
    var gx0 = b.minx + Math.max(0, Math.floor((wd - S.need) / 2));
    for (var i = 0; i < S.need; i++) {
      var col = i % wd, row = Math.floor(i / wd);
      this.ghostCell(gx0 + col, b.miny - 1 - row + off, i < lit, C.sw.join(','), ga);
    }
    // 板のくぼみ
    var x0 = this.X(b.minx), y0 = this.Y(b.miny), w = wd * T;
    ctx.fillStyle = 'rgba(6,10,18,0.6)';
    ctx.fillRect(x0, y0, w, T);
    // 板（沈んだ分だけ下にずれる。下の床に入る分は見えない）
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - 2, y0 - 2, w + 4, T + 2); ctx.clip();
    var sy = this.Y(b.miny + off);
    this.steelBox(x0 + T * 0.04, sy + T * 0.02, w - T * 0.08, T * 1.2, T * 0.12);
    // 上の縁（入ると青緑に光る）
    ctx.fillStyle = S.active ? swRgba(0.75 + 0.25 * pulse) : swRgba(0.18 + 0.3 * lit / S.need);
    ctx.fillRect(x0 + T * 0.14, sy + T * 0.06, w - T * 0.28, T * 0.08);
    // 灯り
    for (var k = 0; k < S.need; k++) {
      var lx = x0 + w * (k + 1) / (S.need + 1);
      this.lamp(lx, sy + T * 0.48, k < lit, pulse);
    }
    ctx.restore();
  };

  // 扉：スイッチが入っている間、上へすべって開く。灯りはスイッチの板と同じ数・同じ光り方
  Renderer.prototype.drawGates = function (world, fx, time) {
    var ctx = this.ctx, T = this.T;
    var k = clamp(fx.gateK || 0, 0, 1), S = world.sw;
    var lit = S ? Math.min(S.weight, S.need) : 0, need = S ? S.need : 0, pulse = 0.5 + 0.5 * Math.sin(time * 4);
    for (var gi = 0; gi < world.gates.length; gi++) {
      var G = world.gates[gi];
      // 縦の列ごとに1枚の扉
      var cols = {};
      G.cells.forEach(function (c) { (cols[c[0]] = cols[c[0]] || []).push(c[1]); });
      for (var cx in cols) {
        var ys = cols[cx].sort(function (p, q) { return p - q; });
        var runs = [[ys[0], ys[0]]];
        for (var yi = 1; yi < ys.length; yi++) {
          if (ys[yi] === runs[runs.length - 1][1] + 1) runs[runs.length - 1][1] = ys[yi]; else runs.push([ys[yi], ys[yi]]);
        }
        var x = +cx;
        for (var ri = 0; ri < runs.length; ri++) {
          var y0 = runs[ri][0], H = runs[ri][1] - y0 + 1;
          var X0 = this.X(x), Y0 = this.Y(y0);
          // 両わきのレール（開いていても、扉の場所がわかる）
          ctx.fillStyle = 'rgba(20,28,44,0.55)';
          ctx.fillRect(X0 + T * 0.08, Y0, T * 0.07, H * T);
          ctx.fillRect(X0 + T * 0.85, Y0, T * 0.07, H * T);
          ctx.save();
          ctx.beginPath(); ctx.rect(X0, Y0, T, H * T); ctx.clip();
          var top = Y0 - k * H * T;
          this.steelBox(X0 + T * 0.16, top, T * 0.68, H * T, T * 0.1);
          ctx.strokeStyle = 'rgba(30,40,60,0.45)'; ctx.lineWidth = Math.max(1, T * 0.03);
          ctx.beginPath();
          for (var gy = 1; gy < H; gy++) { ctx.moveTo(X0 + T * 0.22, top + gy * T); ctx.lineTo(X0 + T * 0.78, top + gy * T); }
          ctx.stroke();
          // 灯り（たてに並ぶ）
          for (var li = 0; li < need; li++) this.lamp(X0 + T * 0.5, top + H * T * (li + 1) / (need + 1), li < lit, pulse);
          ctx.restore();
        }
      }
    }
  };

  // シーソー：支点の上の丸い軸と、それを通る棒。座席は厚い鋼の板。重い側が下がる
  Renderer.prototype.drawSeesaw = function (world, fx, time) {
    var ctx = this.ctx, T = this.T, Q = world.seesaw, pv = Q.pivot;
    var bl = cellBounds(Q.left.cells), br = cellBounds(Q.right.cells);
    var px = this.X(pv.x), py = this.Y(pv.y);
    // 支点（三角の台）
    ctx.fillStyle = C.steelDark;
    ctx.fillRect(px + T * 0.04, py + T * 0.04, T * 0.92, T * 0.96);
    ctx.fillStyle = C.steelLo;
    ctx.beginPath(); ctx.moveTo(px + T * 0.5, py + T * 0.32); ctx.lineTo(px + T * 0.9, py + T); ctx.lineTo(px + T * 0.1, py + T); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.steel;
    ctx.fillRect(px + T * 0.04, py + T * 0.04, T * 0.92, T * 0.1);
    // 棒（左右の座席の中心を結ぶ。軸を通る）
    var lcx = (bl.minx + bl.maxx + 1) / 2, rcx = (br.minx + br.maxx + 1) / 2, ym = pv.y + 0.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = C.steelDark; ctx.lineWidth = T * 0.3;
    ctx.beginPath(); ctx.moveTo(this.X(lcx), this.Y(ym + Q.left.off)); ctx.lineTo(this.X(rcx), this.Y(ym + Q.right.off)); ctx.stroke();
    ctx.strokeStyle = C.steelHi; ctx.lineWidth = T * 0.12;
    ctx.beginPath(); ctx.moveTo(this.X(lcx), this.Y(ym + Q.left.off)); ctx.lineTo(this.X(rcx), this.Y(ym + Q.right.off)); ctx.stroke();
    // 座席
    var seats = [[bl, Q.left.off], [br, Q.right.off]];
    for (var i = 0; i < 2; i++) {
      var sb = seats[i][0], o = seats[i][1];
      var x0 = this.X(sb.minx) + T * 0.03, y0 = this.Y(sb.miny + o) + T * 0.02;
      var w = (sb.maxx - sb.minx + 1) * T - T * 0.06, h = (sb.maxy - sb.miny + 1) * T - T * 0.04;
      this.steelBox(x0, y0, w, h, T * 0.14);
      // 上面の明るい縁と、板の継ぎ目
      ctx.fillStyle = 'rgba(240,246,255,0.55)';
      ctx.fillRect(x0 + T * 0.14, y0 + T * 0.05, w - T * 0.28, T * 0.07);
      ctx.strokeStyle = 'rgba(40,50,72,0.35)'; ctx.lineWidth = Math.max(1, T * 0.025);
      ctx.beginPath();
      for (var cx = sb.minx + 1; cx <= sb.maxx; cx++) { ctx.moveTo(this.X(cx), y0 + T * 0.2); ctx.lineTo(this.X(cx), y0 + h - T * 0.12); }
      ctx.stroke();
      // ねじ
      ctx.fillStyle = C.steelDark;
      var bys = [y0 + T * 0.35, y0 + h - T * 0.3];
      for (var bi = 0; bi < bys.length; bi++) {
        ctx.beginPath(); ctx.arc(x0 + T * 0.25, bys[bi], T * 0.06, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x0 + w - T * 0.25, bys[bi], T * 0.06, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 軸
    var hx = px + T * 0.5, hy = py + T * 0.5;
    ctx.fillStyle = C.steelDark; ctx.beginPath(); ctx.arc(hx, hy, T * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.steelHi; ctx.beginPath(); ctx.arc(hx, hy, T * 0.21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.steelLo; ctx.beginPath(); ctx.arc(hx, hy, T * 0.08, 0, Math.PI * 2); ctx.fill();
  };

  Renderer.prototype.thumb = function (def, cw) {
    var key = def.id + ':' + cw;
    if (this.thumbs[key]) return this.thumbs[key];
    var L = root.BP.Engine.parseLevel(def);
    // カードは 22×16 の形。横に長い面（第18面は 24×16）は、はみ出さないよう縮めて真ん中に置く
    var chh = cw * 16 / 22;
    var tt = Math.min(cw / L.W, chh / L.H);
    var dpr = this.dpr;
    var cv = makeCanvas(cw * dpr, chh * dpr);
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.tileB; g.fillRect(0, 0, cw, chh);
    g.translate((cw - L.W * tt) / 2, (chh - L.H * tt) / 2);
    g.fillStyle = C.cavity; g.fillRect(0, 0, L.W * tt, L.H * tt);
    for (var r = 0; r < L.H; r++) for (var c = 0; c < L.W; c++) {
      if (L.grid[r * L.W + c] === 1 || L.grid[r * L.W + c] === 5) { g.fillStyle = C.tileB; g.fillRect(c * tt, r * tt, tt + 0.5, tt + 0.5); }
    }
    // 第5拡張：泉（床のくぼみの絵の具）
    (L.fountains || []).forEach(function (f) {
      g.fillStyle = palette(f.color).base[0];
      g.fillRect((f.x + 0.1) * tt, (f.y + 0.12) * tt, tt * 0.8, tt * 0.74);
    });
    // 第6拡張：色のカーテン（うすい色の縦の帯と、上の棒）
    (L.curtains || []).forEach(function (K) {
      var kp = palette(K.color);
      g.fillStyle = 'rgba(' + kp.rgb + ',0.45)';
      g.fillRect((K.x + 0.15) * tt, K.y0 * tt, tt * 0.7, (K.y1 - K.y0 + 1) * tt);
      g.fillStyle = kp.hi;
      g.fillRect((K.x + 0.05) * tt, K.y0 * tt, tt * 0.9, Math.max(1, tt * 0.18));
    });
    // 第4拡張：風（うすい帯と線）、シーソーの座席と支点、スイッチの板、扉
    (def.wind || []).forEach(function (z) {
      g.fillStyle = 'rgba(' + C.wind.join(',') + ',0.16)';
      g.fillRect(z.x0 * tt, z.y0 * tt, (z.x1 - z.x0 + 1) * tt, (z.y1 - z.y0 + 1) * tt);
      g.strokeStyle = 'rgba(' + C.wind.join(',') + ',0.7)'; g.lineWidth = Math.max(1, tt * 0.12);
      g.beginPath();
      for (var zy = z.y0; zy <= z.y1; zy++) {
        var off = (zy % 2) * 0.35 * (z.x1 - z.x0 + 1);
        g.moveTo((z.x0 + 0.3 + off * 0.5) * tt, (zy + 0.5) * tt); g.lineTo((z.x0 + 0.3 + off * 0.5 + 1.6) * tt, (zy + 0.5) * tt);
      }
      g.stroke();
    });
    g.fillStyle = C.steel;
    if (L.seesaw) L.seesaw.left.concat(L.seesaw.right).forEach(function (q) { g.fillRect(q[0] * tt, q[1] * tt, tt + 0.5, tt + 0.5); });
    if (L.plate) L.plate.forEach(function (q) { g.fillRect(q[0] * tt, (q[1] + 0.2) * tt, tt + 0.5, tt * 0.8); });
    if (L.seesaw) {
      g.fillStyle = C.steelHi;
      g.beginPath(); g.arc((L.seesaw.pivot.x + 0.5) * tt, (L.seesaw.pivot.y + 0.5) * tt, tt * 0.42, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(' + C.sw.join(',') + ')';
    (L.gates || []).forEach(function (q) { g.fillRect((q[0] + 0.2) * tt, q[1] * tt, tt * 0.6, tt + 0.5); });
    if (L.plate) L.plate.forEach(function (q) { g.fillRect(q[0] * tt, (q[1] + 0.2) * tt, tt + 0.5, tt * 0.18); });
    // 第3拡張：型（うすい灰色）と壁パネル（赤茶）
    (L.panels || []).forEach(function (P) {
      g.fillStyle = 'rgba(200,210,230,0.35)';
      P.mold.cells.forEach(function (q) { g.fillRect(q[0] * tt + 0.5, q[1] * tt + 0.5, tt - 1, tt - 1); });
      g.fillStyle = 'rgb(' + C.panel.join(',') + ')';
      P.cells.forEach(function (q) { g.fillRect(q[0] * tt, q[1] * tt, tt + 0.5, tt + 0.5); });
    });
    L.blocks.forEach(function (B) {
      g.fillStyle = palette(B.color).base[0];
      B.cells.forEach(function (q) { g.fillRect((B.x + q[0]) * tt + 0.5, (B.y + q[1]) * tt + 0.5, tt - 1, tt - 1); });
    });
    g.fillStyle = C.green; g.fillRect(L.goal.x * tt + 0.5, L.goal.y * tt + 0.5, tt - 1, tt - 1);
    // 第5拡張：ゴールの色の決まり（輪）
    if (L.exit && L.exit.color) {
      g.strokeStyle = palette(L.exit.color).base[0]; g.lineWidth = Math.max(1, tt * 0.3);
      g.strokeRect((L.goal.x - 0.1) * tt, (L.goal.y - 0.1) * tt, tt * 1.2, tt * 1.2);
    }
    g.fillStyle = C.hero; g.fillRect(L.spawn.x * tt + 0.5, L.spawn.y * tt + 0.5, tt - 1, tt - 1);
    g.fillStyle = C.eye;
    g.fillRect(L.spawn.x * tt + tt * 0.28, L.spawn.y * tt + tt * 0.4, tt * 0.14, tt * 0.25);
    g.fillRect(L.spawn.x * tt + tt * 0.58, L.spawn.y * tt + tt * 0.4, tt * 0.14, tt * 0.25);
    this.thumbs[key] = cv;
    return cv;
  };

  // 第5拡張：面えらびはページに分ける。1ページ目＝第1〜18面（今までと同じ並び）、2ページ目＝絵の具の泉の面
  // 第6拡張：3ページ目＝色のカーテンの面（第35〜50面）
  Renderer.prototype.menuPages = function () {
    var pages = [[], [], []];
    root.BP.LEVELS.forEach(function (d, i) { pages[d.curtains ? 2 : d.paints ? 1 : 0].push(i); });
    return pages.filter(function (pg) { return pg.length; });
  };
  Renderer.prototype.pageOf = function (index) {
    var pages = this.menuPages();
    for (var p = 0; p < pages.length; p++) if (pages[p].indexOf(index) >= 0) return p;
    return 0;
  };
  // ページ page のカード（i＝全体の面の番号、k＝ページの中の番号）
  Renderer.prototype.menuCards = function (page) {
    var pages = this.menuPages(), pg = pages[clamp(page | 0, 0, pages.length - 1)];
    return this.menuLayout(pg.length).map(function (cd) { cd.k = cd.i; cd.i = pg[cd.k]; return cd; });
  };
  // ページをめくる矢印（左右のまん中）。ないほうの向きは出さない
  Renderer.prototype.menuArrows = function (page) {
    var n = this.menuPages().length, out = [];
    var r = Math.max(24, Math.min(this.w * 0.04, this.h * 0.055)), y = this.h / 2 + Math.min(30, this.h * 0.03);
    var m = Math.max(r * 1.2, this.w * 0.055);
    if (page > 0) out.push({ dir: -1, x: m, y: y, r: r });
    if (page < n - 1) out.push({ dir: 1, x: this.w - m, y: y, r: r });
    return out;
  };

  Renderer.prototype.menuLayout = function (n) {
    var cols = n <= 6 ? 3 : (n <= 16 && n % 4 === 0) ? 4 : 5, rows = Math.ceil(n / cols);
    // 3段のときは、点（面の番号）の段がふえるので間を広く。横にも縦にも収まる大きさにする
    var gk = rows >= 3 ? 0.24 : 0.17;
    // ページが2つ以上あるときは、左右にページをめくる矢印の場所をあける
    var side = this.menuPages().length > 1 ? 0.78 : 0.92;
    var cw = Math.min(this.w * (cols === 3 ? 0.26 : cols === 4 ? 0.19 : 0.165), (this.h * 0.74 / rows) * (22 / 16) - 20,
      this.w * side / (cols + (cols - 1) * gk), (this.h * 0.8 - 30) / (rows * 16 / 22 + (rows - 1) * gk + 0.3));
    var ch = cw * 16 / 22;
    var gap = cw * gk;
    var totalW = cols * cw + (cols - 1) * gap, totalH = rows * ch + (rows - 1) * gap;
    var x0 = (this.w - totalW) / 2, y0 = (this.h - totalH) / 2 + Math.min(30, this.h * 0.03);
    var cards = [];
    for (var i = 0; i < n; i++) {
      cards.push({ i: i, x: x0 + (i % cols) * (cw + gap), y: y0 + Math.floor(i / cols) * (ch + gap), w: cw, h: ch });
    }
    return cards;
  };

  Renderer.prototype.drawMenu = function (ui, time) {
    var ctx = this.ctx;
    var a = clamp(ui.menuOpen, 0, 1);
    ctx.fillStyle = 'rgba(6,11,20,' + (0.82 * a).toFixed(3) + ')';
    ctx.fillRect(0, 0, this.w, this.h);
    var levels = root.BP.LEVELS;
    var page = ui.menuPage || 0;
    var cards = this.menuCards(page);
    ctx.globalAlpha = a;
    for (var ci = 0; ci < cards.length; ci++) {
      var cd = cards[ci], i = cd.i;
      var cleared = ui.cleared.indexOf(levels[i].id) >= 0;
      var current = ui.current === i;
      var lift = ui.pressedCard === i ? 0.95 : 1;
      var bounce = current ? Math.sin(time * 4) * 3 : 0;
      ctx.save();
      ctx.translate(cd.x + cd.w / 2, cd.y + cd.h / 2 + bounce);
      ctx.scale(lift, lift);
      ctx.translate(-cd.w / 2, -cd.h / 2);
      var rad = cd.w * 0.06;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); rrect(ctx, 4, 6, cd.w, cd.h, rad, rad, rad, rad); ctx.fill();
      ctx.save();
      ctx.beginPath(); rrect(ctx, 0, 0, cd.w, cd.h, rad, rad, rad, rad); ctx.clip();
      ctx.drawImage(this.thumb(levels[i], Math.round(cd.w)), 0, 0, cd.w, cd.h);
      ctx.restore();
      ctx.lineWidth = current ? 6 : 4;
      ctx.strokeStyle = cleared ? '#62e02a' : current ? '#ffd23a' : 'rgba(150,176,214,0.65)';
      ctx.beginPath(); rrect(ctx, 0, 0, cd.w, cd.h, rad, rad, rad, rad); ctx.stroke();
      // 面の番号は文字でなく「点の数」で表す（カードの下）
      // 5つずつのまとまりにして数えやすくする。1段に10まで（5つと5つの間を少しあける）。11面からは2段
      // 第5拡張：2ページ目は、ページの中で1から数える（どのページかは、下のページの丸と泉の色の点で分かる）
      var dots = cd.k + 1, dr = Math.min(cd.w * 0.03, 9), dg = dr * 2.9, gg = dg * 0.7;
      for (var k = 0; k < dots; k++) {
        var row = Math.floor(k / 10), inRow = Math.min(10, dots - row * 10), kk = k - row * 10;
        var rowW = (inRow - 1) * dg + (inRow > 5 ? gg : 0), xk = kk * dg + (kk >= 5 ? gg : 0);
        ctx.fillStyle = current ? '#ffd23a' : page > 0 ? ['#ffe27a', '#8cc8ff', '#ff9aa3'][Math.floor(k / 5) % 3] : '#ffffff';
        ctx.beginPath(); ctx.arc(cd.w / 2 - rowW / 2 + xk, cd.h + dr * 2.1 + row * dg, dr, 0, Math.PI * 2); ctx.fill();
      }
      if (cleared) {
        var cr = cd.w * 0.11;
        ctx.fillStyle = '#4fc214';
        ctx.beginPath(); ctx.arc(cd.w - cr * 1.2, cr * 1.2, cr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = cr * 0.28; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cd.w - cr * 1.7, cr * 1.2); ctx.lineTo(cd.w - cr * 1.3, cr * 1.6); ctx.lineTo(cd.w - cr * 0.7, cr * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    }
    // ページをめくる矢印と、いまのページの丸（2ページ目の丸は 黄・青・赤 の3色）
    var arrows = this.menuArrows(page);
    for (var ai = 0; ai < arrows.length; ai++) {
      var ar = arrows[ai], pr = ui.pressedArrow === ar.dir ? 0.92 : 1, nudge = Math.sin(time * 4) * ar.r * 0.06 * ar.dir;
      ctx.save();
      ctx.translate(ar.x + nudge, ar.y); ctx.scale(pr, pr);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(3, 5, ar.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(150,176,214,0.9)';
      ctx.beginPath(); ctx.arc(0, 0, ar.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0c1925';
      ctx.beginPath();
      ctx.moveTo(ar.dir * ar.r * 0.45, 0); ctx.lineTo(-ar.dir * ar.r * 0.25, -ar.r * 0.45); ctx.lineTo(-ar.dir * ar.r * 0.25, ar.r * 0.45);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    var np = this.menuPages().length;
    if (np > 1) {
      var pr0 = Math.max(6, Math.min(this.w, this.h) * 0.012), py0 = this.h - pr0 * 3.2;
      for (var pi = 0; pi < np; pi++) {
        var px0 = this.w / 2 + (pi - (np - 1) / 2) * pr0 * 4;
        if (pi === 0) {
          ctx.fillStyle = pi === page ? '#ffd23a' : 'rgba(255,255,255,0.35)';
          ctx.beginPath(); ctx.arc(px0, py0, pr0, 0, Math.PI * 2); ctx.fill();
        } else {
          var cols3 = ['#f4c51b', '#2f8df5', '#ec4d5a'];
          ctx.globalAlpha = a * (pi === page ? 1 : 0.45);
          for (var q = 0; q < 3; q++) {
            ctx.fillStyle = cols3[q];
            ctx.beginPath(); ctx.moveTo(px0, py0); ctx.arc(px0, py0, pr0, -Math.PI / 2 + q * Math.PI * 2 / 3, -Math.PI / 2 + (q + 1) * Math.PI * 2 / 3); ctx.closePath(); ctx.fill();
          }
          ctx.globalAlpha = a;
        }
        if (pi === page) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(px0, py0, pr0 + 3, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  };

  root.BP = root.BP || {};
  root.BP.Renderer = Renderer;
  root.BP.outlineEdges = outlineEdges;
  root.BP.palette = palette;
})(typeof window !== 'undefined' ? window : globalThis);
