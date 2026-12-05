/*
 * ブロック合体パズル — ゲームエンジン（描画・入力に依存しない）
 * 座標の単位は「マス」。y は下向き。各セルは 1×1 の正方形。
 * ブラウザでは window.BP.Engine、Node では module.exports で使える。
 */
(function (root) {
  'use strict';

  var E = 1e-6;

  var CFG = {
    MOVE_SPEED: 5.5,      // マス/秒
    ACCEL_GROUND: 60,
    DECEL_GROUND: 80,
    ACCEL_AIR: 45,
    JUMP_HEIGHT: 2.3,     // マス（高め）
    G_UP: 20,             // 上昇中の重力
    G_DOWN: 11,           // 落下中の重力（遅め）
    MAX_FALL: 8.5,
    COYOTE: 0.15,         // 足場を離れた後もジャンプできる猶予
    JUMP_BUFFER: 0.25,    // 着地前のジャンプ先行受付
    TOUCH: 0.02,          // 「触れている」とみなす距離
    MERGE_OVERLAP: 0.3,   // 合体に必要な接触の重なり幅
    GOAL_OVERLAP: 0.1,
    DETACH_COOLDOWN: 1.0, // 外した直後に再合体しない時間
    STEP_LOOKAHEAD: 0.06,
    CORNER: 0.45,         // 角補正の最大量
    BLOCK_G: 20,
    BLOCK_MAX_FALL: 10,
    CLEAR_TIME: 2.0,
    MAX_SNAP: 0.8,
    // 拡張（BRIEF2）
    TRANSFER_GAP: 0.3,    // 乗り移り：これくらい離れていても「隣り合っている」とみなす（5歳向けにゆるめ）
    TRANSFER_OVERLAP: 0.3,// 乗り移り：隣り合う辺の重なり幅
    PUSH_SPEED: 3.6,      // 違う色のブロックを押しているときの速さ
    // 第3拡張（BRIEF3）：型とパネル
    PANEL_OVERLAP: 0.3,   // パネルに「触れている」とみなす辺の重なり幅
    KNOCK_DIST: 0.5,      // 形が違うときの跳ね返り（マス）
    KNOCK_SPEED: 4.5,     // 跳ね返りの速さ（マス/秒）
    KNOCK_HOP: 3.2,       // 跳ね返りの小さな跳ね（上向きの速さ）。高さ約0.25マス
    BOUNCE_COOL: 0.6,     // 跳ね返りのあと、次の跳ね返りまでの間（暴走しないように）
    // 第4拡張（BRIEF4）：重さ（重さ＝マス数）
    SEESAW_RANGE: 1,      // シーソーの座席が上下に動く幅（つり合うと床と同じ高さ、重い側は1マス下がり、軽い側は1マス上がる）
    SEESAW_SPEED: 1.1,    // 座席が動く最高の速さ（マス/秒）。ゆっくり
    SEESAW_ACC: 3.5,      // 動き始め・止まり際のなめらかさ（マス/秒²）
    PLATE_DEPTH: 0.25,    // 重さスイッチが沈む深さ（重さに比例して沈み、決まった重さで底まで）
    PLATE_SPEED: 1.2,     // スイッチが沈む・戻る速さ（マス/秒）
    WIND_SPEED: 2.2,      // 風で流される速さ（マス/秒）。速すぎない
    WIND_AGAINST: 1.2,    // 軽い体が風に向かって歩くときの最高の速さ（風より遅いので、少しずつ流される）
    STEP_SMALL: 0.4,      // 重さの面だけ：この高さまでの小さな段差は歩いて乗りこえる（沈んだスイッチ・動く座席のふち）
    // 第5拡張（BRIEF5）：絵の具の泉
    PAINT_OVERLAP: 0.3,   // 泉に「乗っている」とみなす重なり幅（1マスでも乗れば身体まるごと塗り替わる）
    // 第6拡張（BRIEF6）：色のカーテン
    CURTAIN_OVERLAP: 0.3  // 違う色のカーテンに「押し当たっている」とみなす辺の重なり幅（型パネルと同じ）
  };
  CFG.JUMP_V = Math.sqrt(2 * CFG.G_UP * CFG.JUMP_HEIGHT);

  function approach(v, target, delta) {
    if (v < target) return Math.min(v + delta, target);
    if (v > target) return Math.max(v - delta, target);
    return v;
  }

  // 形の見分け用の文字列（いちばん左上を 0,0 にそろえ、向きはそのまま＝回転はしない）
  function shapeKey(cells) {
    var minx = Infinity, miny = Infinity;
    for (var i = 0; i < cells.length; i++) { minx = Math.min(minx, cells[i][0]); miny = Math.min(miny, cells[i][1]); }
    var ks = [];
    for (var j = 0; j < cells.length; j++) ks.push(Math.round(cells[j][0] - minx) + ',' + Math.round(cells[j][1] - miny));
    ks.sort();
    return ks.join(';');
  }

  /* ---------- レベル解析 ---------- */
  // 記号: '#' 壁 / '.' 空 / 'P' 主人公 / 'G' 緑ゴール / 英小文字 ブロック（同じ文字は同じブロック）
  // 第3拡張： 数字 '1'〜'9' 壁パネル（同じ数字は同じ1枚） / 英大文字（P・G 以外）型のマス（空きマスとして扱う）
  //           def.molds = { 型の文字: 'パネルの数字' } で、型とパネルを対にする
  // 第4拡張： '<' シーソーの左の座席 / '>' 右の座席（つり合ったときの位置。def.seesaw.start があれば、はじめの位置） / '^' シーソーの支点（固い）
  //           '_' 重さスイッチの板 / '|' 扉（スイッチが押されている間だけ開く）
  //           def.seesaw = { range, start }、def.switch = { need: 必要な重さ }、def.wind = [{ x0, y0, x1, y1, dir, min }]
  // 第5拡張： def.paints = { 英大文字: '色' } の文字は「絵の具の泉」（床の一部で固い。上に乗ると、その色に塗り替わる）
  //           def.exit = { size: マス数, color: '色', shape: '型の文字' }（ちょうど判定のゴール。書いた条件をすべて満たす体だけが入れる）
  //           shape の型の文字は、その形の体がゴールに触れるときにいる場所に置く（絵だけ。パネルは要らない）
  // 第6拡張： def.curtains = { 英大文字: '色' } の文字は「色のカーテン」（grid 値 6。縦向き）。
  //           体・ブロックは、自分と同じ色のカーテンを素通りし、違う色のカーテンは壁・床として固い。
  //           シーソーの座席・スイッチの板（色がない）にとっては壁。泉はカーテンの真下・ななめ下に置かない
  function parseLevel(def) {
    var rows = def.map;
    var H = rows.length, W = rows[0].length;
    var grid = new Uint8Array(W * H);
    var pieceCells = {};
    var panelCells = {}, moldCells = {};
    var panL = [], panR = [], pivot = null, plate = [], gates = [], fountains = [], curtainCells = [];
    var spawn = null, goal = null;
    for (var y = 0; y < H; y++) {
      if (rows[y].length !== W) throw new Error('level ' + def.id + ': row ' + y + ' has width ' + rows[y].length + ' (expected ' + W + ')');
      for (var x = 0; x < W; x++) {
        var ch = rows[y][x];
        if (ch === '#') grid[y * W + x] = 1;
        else if (ch === 'P') spawn = { x: x, y: y };
        else if (ch === 'G') goal = { x: x, y: y };
        else if (ch >= 'a' && ch <= 'z') (pieceCells[ch] = pieceCells[ch] || []).push([x, y]);
        else if (ch >= '1' && ch <= '9') { grid[y * W + x] = 2; (panelCells[ch] = panelCells[ch] || []).push([x, y]); }
        else if (def.paints && def.paints[ch]) { grid[y * W + x] = 5; fountains.push({ x: x, y: y, color: def.paints[ch] }); }
        else if (def.curtains && def.curtains[ch]) { grid[y * W + x] = 6; curtainCells.push({ x: x, y: y, color: def.curtains[ch] }); }
        else if (ch >= 'A' && ch <= 'Z') (moldCells[ch] = moldCells[ch] || []).push([x, y]);
        else if (ch === '<') panL.push([x, y]);
        else if (ch === '>') panR.push([x, y]);
        else if (ch === '^') { grid[y * W + x] = 4; pivot = { x: x, y: y }; }
        else if (ch === '_') plate.push([x, y]);
        else if (ch === '|') { grid[y * W + x] = 3; gates.push([x, y]); }
        else if (ch !== '.') throw new Error('level ' + def.id + ': unknown char ' + ch);
      }
    }
    if (!spawn || !goal) throw new Error('level ' + def.id + ': needs P and G');
    // 第6拡張：カーテンの色と、泉との位置（カーテンに重なったまま塗り替わる配置を作らない）
    Object.keys(def.curtains || {}).forEach(function (k) {
      if (['yellow', 'blue', 'red'].indexOf(def.curtains[k]) < 0) throw new Error('level ' + def.id + ': curtain ' + k + ' has bad color');
      if (def.paints && def.paints[k]) throw new Error('level ' + def.id + ': ' + k + ' is both fountain and curtain');
    });
    curtainCells.forEach(function (q) {
      for (var dx = -1; dx <= 1; dx++) {
        var cx = q.x + dx, cy = q.y + 1;
        if (cy < H && cx >= 0 && cx < W && grid[cy * W + cx] === 5) throw new Error('level ' + def.id + ': fountain under curtain at ' + cx + ',' + cy);
      }
    });
    // 縦にならんだ同じ色のマスを1枚のカーテンにまとめる（描画用）
    var curtains = [];
    curtainCells.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; }).forEach(function (q) {
      var last = curtains[curtains.length - 1];
      if (last && last.x === q.x && last.color === q.color && last.y1 === q.y - 1) last.y1 = q.y;
      else curtains.push({ id: curtains.length, x: q.x, y0: q.y, y1: q.y, color: q.color });
    });
    var blocks = [];
    var id = 0;
    Object.keys(pieceCells).sort().forEach(function (k) {
      var cs = pieceCells[k];
      var minx = Infinity, miny = Infinity;
      cs.forEach(function (c) { minx = Math.min(minx, c[0]); miny = Math.min(miny, c[1]); });
      blocks.push({
        id: id++, letter: k,
        color: (def.colors && def.colors[k]) || 'yellow',
        cells: cs.map(function (c) { return [c[0] - minx, c[1] - miny]; }),
        x: minx, y: miny
      });
    });
    // 壁パネルと、対になる型
    var panels = [];
    Object.keys(panelCells).sort().forEach(function (k) {
      var mold = null;
      Object.keys(def.molds || {}).forEach(function (m) {
        if (def.molds[m] === k) {
          if (!moldCells[m]) throw new Error('level ' + def.id + ': mold ' + m + ' has no cells');
          mold = { letter: m, cells: moldCells[m], key: shapeKey(moldCells[m]) };
        }
      });
      if (!mold) throw new Error('level ' + def.id + ': panel ' + k + ' has no mold');
      panels.push({ id: k, cells: panelCells[k], mold: mold });
    });
    if ((panL.length || panR.length) && (!panL.length || !panR.length || !pivot)) throw new Error('level ' + def.id + ': seesaw needs < > ^');
    if (plate.length && !(def.switch && def.switch.need > 0)) throw new Error('level ' + def.id + ': switch needs def.switch.need');
    if (gates.length && !plate.length) throw new Error('level ' + def.id + ': door needs a switch');
    // ちょうど判定のゴール
    var exit = null;
    if (def.exit) {
      exit = { size: def.exit.size || 0, color: def.exit.color || null, shape: null };
      if (def.exit.shape) {
        var sc = moldCells[def.exit.shape];
        if (!sc) throw new Error('level ' + def.id + ': exit shape ' + def.exit.shape + ' has no cells');
        exit.shape = { letter: def.exit.shape, cells: sc, key: shapeKey(sc) };
        if (exit.size && exit.size !== sc.length) throw new Error('level ' + def.id + ': exit size and shape disagree');
      }
    }
    return {
      W: W, H: H, grid: grid, blocks: blocks, spawn: spawn, goal: goal, heroColor: def.heroColor || 'yellow', panels: panels,
      seesaw: panL.length ? { left: panL, right: panR, pivot: pivot } : null, plate: plate.length ? plate : null, gates: gates,
      fountains: fountains, exit: exit, curtains: curtains, curtainCells: curtainCells
    };
  }

  /* ---------- 幾何ユーティリティ ---------- */
  function absCells(rel, x, y) {
    var out = new Array(rel.length);
    for (var i = 0; i < rel.length; i++) out[i] = [x + rel[i][0], y + rel[i][1]];
    return out;
  }

  // 2つのセル集合の「接触の重なり幅」の最大値（接していなければ 0）
  function contactOverlap(a, b) {
    var best = 0;
    for (var i = 0; i < a.length; i++) {
      var al = a[i][0], at = a[i][1];
      for (var j = 0; j < b.length; j++) {
        var bl = b[j][0], bt = b[j][1];
        var gx = Math.max(bl - (al + 1), al - (bl + 1));
        var gy = Math.max(bt - (at + 1), at - (bt + 1));
        if (Math.abs(gx) <= CFG.TOUCH) {
          var ov = Math.min(at + 1, bt + 1) - Math.max(at, bt);
          if (ov > best) best = ov;
        }
        if (Math.abs(gy) <= CFG.TOUCH) {
          var ov2 = Math.min(al + 1, bl + 1) - Math.max(al, bl);
          if (ov2 > best) best = ov2;
        }
      }
    }
    return best;
  }

  // 隣り合っているか（少し離れていてもよい）：辺の重なり幅の最大値を返す
  function nearContact(a, b, maxGap) {
    var best = 0;
    for (var i = 0; i < a.length; i++) {
      var al = a[i][0], at = a[i][1];
      for (var j = 0; j < b.length; j++) {
        var bl = b[j][0], bt = b[j][1];
        var gx = Math.max(bl - (al + 1), al - (bl + 1));
        var gy = Math.max(bt - (at + 1), at - (bt + 1));
        var ovy = Math.min(at + 1, bt + 1) - Math.max(at, bt);
        var ovx = Math.min(al + 1, bl + 1) - Math.max(al, bl);
        if (gx >= -CFG.TOUCH && gx <= maxGap && ovy > best) best = ovy;
        if (gy >= -CFG.TOUCH && gy <= maxGap && ovx > best) best = ovx;
      }
    }
    return best;
  }

  function edgeConnected(relA, relB) {
    for (var i = 0; i < relA.length; i++) {
      for (var j = 0; j < relB.length; j++) {
        var d = Math.abs(relA[i][0] - relB[j][0]) + Math.abs(relA[i][1] - relB[j][1]);
        if (d === 1) return true;
      }
    }
    return false;
  }

  // もと体だったブロック B を、体に取りこむ順（どれも、それまでのかたまりに辺でつながる順）の部品に分ける
  function splitFormerBody(B, ix, iy, rel) {
    var sh = function (cs) { return cs.map(function (c) { return [c[0] + ix, c[1] + iy]; }); };
    var rest = [{ id: B.id, letter: B.letter, color: B.color, cells: sh(B.core), home: B.home, hero: !!B.hero }];
    (B.parts || []).forEach(function (p) {
      rest.push({ id: p.id, letter: p.letter, color: p.color, cells: sh(p.cells), home: p.home, hero: !!p.hero });
    });
    var acc = rel.slice(), out = [];
    while (rest.length) {
      var k = 0;
      while (k < rest.length && !edgeConnected(rest[k].cells, acc)) k++;
      if (k === rest.length) k = 0;
      var p = rest.splice(k, 1)[0];
      out.push(p);
      acc = acc.concat(p.cells);
    }
    return out;
  }

  function cellsIntersect(relA, relB) {
    for (var i = 0; i < relA.length; i++)
      for (var j = 0; j < relB.length; j++)
        if (relA[i][0] === relB[j][0] && relA[i][1] === relB[j][1]) return true;
    return false;
  }

  /* ---------- ワールド ---------- */
  function World(def) {
    this.def = def;
    this.reset();
  }

  World.prototype.reset = function () {
    var L = parseLevel(this.def);
    this.W = L.W; this.H = L.H; this.grid = L.grid;
    this.goal = L.goal;
    this.spawn = L.spawn;
    // 壁パネル：壊れるまでは壁と同じ（grid=2）。面を最初からやり直すと戻る（reset で作り直す）
    this.panels = L.panels.map(function (P) {
      return { id: P.id, cells: P.cells, mold: P.mold, broken: false, matched: false };
    });
    this.blocks = L.blocks.map(function (b) {
      return {
        id: b.id, letter: b.letter, color: b.color, cells: b.cells, x: b.x, y: b.y, vy: 0,
        locked: false, armed: true, cooldownUntil: 0,
        home: { x: b.x, y: b.y }, off: { x: 0, y: 0 }, bornAt: -1
      };
    });
    // 体＝意志のあるブロック。core はもとの形（主人公は1×1）、pieces はあとからくっついた順
    this.body = {
      x: L.spawn.x, y: L.spawn.y, vx: 0, vy: 0,
      color: L.heroColor, core: [[0, 0]], coreId: 100, coreLetter: 'P', coreHome: { x: L.spawn.x, y: L.spawn.y }, hero: true,
      pieces: [], grounded: false, coyote: 0, jumpBuf: 0, airDir: 0,
      off: { x: 0, y: 0 }, facing: 1, lastLand: 0, pushing: 0,
      knock: null, bounceCool: 0
    };
    this.time = 0;
    this.events = [];
    this.state = this.def.intro ? 'intro' : 'play';
    this.introT = 0;
    this.clearT = 0;
    this.finished = false;
    this._relCache = null;
    this.stats = { merges: 0, detaches: 0, respawns: 0, jumps: 0, transfers: 0, pushes: 0, breaks: 0, bounces: 0, gates: 0, paints: 0,
      curtainPasses: 0, curtainBumps: 0, paintHolds: 0 };
    this._refusing = false;
    // 第5拡張：絵の具の泉（マスの番号 → 色）
    this.fountains = L.fountains;
    this.exit = L.exit;
    this.exitMatched = false;
    this.paintAt = {};
    for (var fi = 0; fi < L.fountains.length; fi++) this.paintAt[L.fountains[fi].y * L.W + L.fountains[fi].x] = L.fountains[fi].color;
    // 第6拡張：色のカーテン（マスの番号 → 色）。inCurtain は、今カーテンの中にいるもの（id → カーテンの色）
    this.curtains = L.curtains;
    this.curtainAt = {};
    for (var ci = 0; ci < L.curtainCells.length; ci++) this.curtainAt[L.curtainCells[ci].y * L.W + L.curtainCells[ci].x] = L.curtainCells[ci].color;
    this.inCurtain = {};
    // 第4拡張：動く床（シーソーの座席・スイッチの板）、扉、風
    this.platforms = [];
    this.seesaw = null;
    if (L.seesaw) {
      var pl = { kind: 'pan', side: -1, cells: L.seesaw.left, off: 0, ignoreGrid: false };
      var pr = { kind: 'pan', side: 1, cells: L.seesaw.right, off: 0, ignoreGrid: false };
      this.seesaw = { left: pl, right: pr, pivot: L.seesaw.pivot, d: 0, v: 0, wl: 0, wr: 0,
        range: (this.def.seesaw && this.def.seesaw.range) || CFG.SEESAW_RANGE };
      // 第5拡張：はじめの傾き（def.seesaw.start。正なら左の座席が下がった形から始まる）。決まりは変わらない。
      // このときの地図の '<' '>' は、はじめの位置に描く（つり合ったときの位置は、そこから start だけずれたところ）
      var s0 = (this.def.seesaw && this.def.seesaw.start) || 0;
      if (s0) {
        pl.cells = pl.cells.map(function (c) { return [c[0], c[1] - s0]; }); pl.off = s0;
        pr.cells = pr.cells.map(function (c) { return [c[0], c[1] + s0]; }); pr.off = -s0;
        this.seesaw.d = s0;
      }
      this.platforms.push(pl, pr);
    }
    this.sw = null;
    if (L.plate) {
      var pp = { kind: 'plate', cells: L.plate, off: 0, ignoreGrid: true };
      this.sw = { plate: pp, need: this.def.switch.need, depth: CFG.PLATE_DEPTH, weight: 0, active: false };
      this.platforms.push(pp);
    }
    this.gates = L.gates.length ? [{ cells: L.gates, solid: true }] : [];
    this.winds = (this.def.wind || []).map(function (z) {
      return { x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1, dir: z.dir || 1, min: z.min || 2 };
    });
    this.weightMode = !!(this.seesaw || this.sw || this.winds.length);
    this.body.blown = 0;
    this.updateGrounded();
  };

  World.prototype.emit = function (type, data) {
    var e = data || {};
    e.type = type;
    e.t = this.time;
    this.events.push(e);
  };

  // pass：動いているものの色。その色のカーテン（grid=6）だけは固くない（第6拡張）。色のないもの（動く床など）には壁
  World.prototype.solid = function (c, r, pass) {
    if (c < 0 || c >= this.W || r < 0) return true;
    if (r >= this.H) return false; // 下は奈落
    var v = this.grid[r * this.W + c];
    if (v === 6) return this.curtainAt[r * this.W + c] !== pass;
    return v !== 0; // 1＝壁、2＝まだ壊れていない壁パネル、3＝閉じた扉、4＝支点、5＝泉
  };

  World.prototype.bodyRel = function () {
    if (this._relCache) return this._relCache;
    var core = this.body.core;
    var rel = [];
    for (var c = 0; c < core.length; c++) rel.push(core[c]);
    var ps = this.body.pieces;
    for (var i = 0; i < ps.length; i++) for (var j = 0; j < ps[i].cells.length; j++) rel.push(ps[i].cells[j]);
    this._relCache = rel;
    return rel;
  };

  // 体のマス（絶対座標）。pass に体の色をつける（カーテンを通れるかどうかを、当たり判定がこの色で決める）
  World.prototype.bodyAbs = function (x, y) {
    var b = this.body;
    var out = absCells(this.bodyRel(), x === undefined ? b.x : x, y === undefined ? b.y : y);
    out.pass = b.color;
    return out;
  };

  World.prototype.bodyBounds = function () {
    var rel = this.bodyRel();
    var minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (var i = 0; i < rel.length; i++) {
      minx = Math.min(minx, rel[i][0]); maxx = Math.max(maxx, rel[i][0]);
      miny = Math.min(miny, rel[i][1]); maxy = Math.max(maxy, rel[i][1]);
    }
    return { minx: minx, maxx: maxx, miny: miny, maxy: maxy, w: maxx - minx + 1, h: maxy - miny + 1 };
  };

  World.prototype.blockAbs = function (B, x, y) {
    var out = absCells(B.cells, x === undefined ? B.x : x, y === undefined ? B.y : y);
    out.pass = B.color;
    return out;
  };

  // 体から見た障害物（ブロックとゴール）
  World.prototype.rectsForBody = function (excludeBlock) {
    var out = [];
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (B === excludeBlock) continue;
      for (var j = 0; j < B.cells.length; j++) out.push([B.x + B.cells[j][0], B.y + B.cells[j][1], B]);
    }
    this.pushPlatformRects(out, null);
    out.push([this.goal.x, this.goal.y, null]);
    return out;
  };

  // 動く床のマス（第4拡張）
  World.prototype.platAbs = function (P) {
    var off = P.off;
    return P.cells.map(function (c) { return [c[0], c[1] + off]; });
  };
  World.prototype.pushPlatformRects = function (out, except) {
    for (var i = 0; i < this.platforms.length; i++) {
      var P = this.platforms[i];
      if (except && except.indexOf(P) >= 0) continue;
      for (var j = 0; j < P.cells.length; j++) out.push([P.cells[j][0], P.cells[j][1] + P.off, P]);
    }
  };

  // ブロックから見た障害物（他のブロック・体・ゴール）
  World.prototype.rectsForBlock = function (self, includeBody) {
    var out = [];
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (B === self) continue;
      for (var j = 0; j < B.cells.length; j++) out.push([B.x + B.cells[j][0], B.y + B.cells[j][1], B]);
    }
    if (includeBody !== false) {
      var ba = this.bodyAbs();
      for (var k = 0; k < ba.length; k++) out.push([ba[k][0], ba[k][1], 'body']);
    }
    this.pushPlatformRects(out, null);
    out.push([this.goal.x, this.goal.y, null]);
    return out;
  };

  // 軸方向の掃引：どこまで動けるか（符号付き）を返す
  World.prototype.sweep = function (cells, axis, d, rects, info, noTiles) {
    if (d === 0) return 0;
    var s = d > 0 ? 1 : -1;
    var limit = Math.abs(d);
    var tileLimit = limit;
    var hit = null;
    var i, c, r, l, t, pass = cells.pass;
    for (i = 0; i < cells.length && !noTiles; i++) {
      l = cells[i][0]; t = cells[i][1];
      if (axis === 0) {
        var r0 = Math.floor(t + E), r1 = Math.floor(t + 1 - E);
        if (s > 0) {
          var R = l + 1;
          c = Math.floor(R - E) + 1;
          while (c - R < tileLimit) {
            if (this.solidCol(c, r0, r1, pass)) { tileLimit = Math.max(0, c - R); break; }
            c++;
          }
        } else {
          c = Math.floor(l + E) - 1;
          while (l - (c + 1) < tileLimit) {
            if (this.solidCol(c, r0, r1, pass)) { tileLimit = Math.max(0, l - (c + 1)); break; }
            c--;
          }
        }
      } else {
        var c0 = Math.floor(l + E), c1 = Math.floor(l + 1 - E);
        if (s > 0) {
          var Bt = t + 1;
          r = Math.floor(Bt - E) + 1;
          while (r - Bt < tileLimit) {
            if (this.solidRow(r, c0, c1, pass)) { tileLimit = Math.max(0, r - Bt); break; }
            r++;
          }
        } else {
          r = Math.floor(t + E) - 1;
          while (t - (r + 1) < tileLimit) {
            if (this.solidRow(r, c0, c1, pass)) { tileLimit = Math.max(0, t - (r + 1)); break; }
            r--;
          }
        }
      }
    }
    limit = tileLimit;
    var rectLimit = Infinity;
    for (i = 0; i < cells.length; i++) {
      l = cells[i][0]; t = cells[i][1];
      for (var k = 0; k < rects.length; k++) {
        var ol = rects[k][0], ot = rects[k][1];
        var gap;
        if (axis === 0) {
          if (!(t < ot + 1 - E && t + 1 > ot + E)) continue;
          gap = s > 0 ? ol - (l + 1) : l - (ol + 1);
        } else {
          if (!(l < ol + 1 - E && l + 1 > ol + E)) continue;
          gap = s > 0 ? ot - (t + 1) : t - (ot + 1);
        }
        if (gap > -E && gap < rectLimit) {
          rectLimit = Math.max(0, gap);
          hit = rects[k][2];
        }
      }
    }
    if (info) { info.tileLimit = tileLimit; info.rectLimit = rectLimit; info.hit = hit; }
    if (rectLimit < limit) limit = rectLimit;
    return s * limit;
  };

  World.prototype.solidCol = function (c, r0, r1, pass) {
    for (var r = r0; r <= r1; r++) if (this.solid(c, r, pass)) return true;
    return false;
  };
  World.prototype.solidRow = function (r, c0, c1, pass) {
    for (var c = c0; c <= c1; c++) if (this.solid(c, r, pass)) return true;
    return false;
  };

  World.prototype.overlaps = function (cells, rects) {
    var pass = cells.pass;
    for (var i = 0; i < cells.length; i++) {
      var l = cells[i][0], t = cells[i][1];
      var c0 = Math.floor(l + E), c1 = Math.floor(l + 1 - E);
      var r0 = Math.floor(t + E), r1 = Math.floor(t + 1 - E);
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) if (this.solid(c, r, pass)) return true;
      for (var k = 0; k < rects.length; k++) {
        var ol = rects[k][0], ot = rects[k][1];
        if (l < ol + 1 - E && l + 1 > ol + E && t < ot + 1 - E && t + 1 > ot + E) return true;
      }
    }
    return false;
  };

  World.prototype.updateGrounded = function () {
    var b = this.body;
    var d = this.sweep(this.bodyAbs(), 1, 0.02, this.rectsForBody());
    b.grounded = d < 0.02 - E;
    return b.grounded;
  };

  /* ---------- 入力付きの1ステップ ---------- */
  // input: { dir: -1|0|1, held: bool, jump: bool(押した瞬間), detach: bool(押した瞬間), skip: bool }
  World.prototype.step = function (dt, input) {
    input = input || {};
    this.time += dt;
    if (this.state === 'intro') { this.stepIntro(dt, input); this.decayOffsets(dt); return; }
    if (this.state === 'clear') {
      this.clearT += dt;
      this.stepBlocks(dt);
      if (this.clearT >= CFG.CLEAR_TIME) this.finished = true;
      this.decayOffsets(dt);
      return;
    }
    var b = this.body;

    if (input.detach) this.detach();
    if (input.tap) this.tapAt(input.tap.x, input.tap.y);
    if (input.transfer) this.transferNext();

    // 横移動の意図（指を離した空中では向きを保つ）
    var dir = input.dir || 0;
    if (input.held) { if (dir !== 0) b.airDir = dir; else b.airDir = 0; }
    else if (!b.grounded) dir = b.airDir;
    else { dir = 0; b.airDir = 0; }
    if (dir !== 0) b.facing = dir;

    var target = dir * (b.pushing > 0 ? CFG.PUSH_SPEED : CFG.MOVE_SPEED);
    var acc = b.grounded ? (dir !== 0 ? CFG.ACCEL_GROUND : CFG.DECEL_GROUND) : CFG.ACCEL_AIR;
    b.vx = approach(b.vx, target, acc * dt);
    if (b.knock) { b.vx = 0; dir = 0; } // 跳ね返り中は横の入力を受けない（短い時間だけ）
    b.bounceCool = Math.max(0, b.bounceCool - dt);

    // 第4拡張：シーソー・スイッチ（乗っているものの重さで動く）と扉
    if (this.platforms.length) this.stepPlatforms(dt);
    // 第4拡張：風。決まった重さより軽い体は流される（風に向かって歩いても、風より遅い）
    var wdx = 0;
    var wz = this.winds.length ? this.windFor(this.bodyAbs(), this.bodyRel().length) : null;
    if (wz) {
      if (b.vx * wz.dir < 0 && Math.abs(b.vx) > CFG.WIND_AGAINST) b.vx = -wz.dir * CFG.WIND_AGAINST;
      wdx = wz.dir * CFG.WIND_SPEED * dt;
    }
    if (!!wz !== !!b.blown) this.emit(wz ? 'windIn' : 'windOut', { x: b.x, y: b.y, dir: wz ? wz.dir : 0 });
    b.blown = wz ? wz.dir : 0;

    // ジャンプ（先行入力＋コヨーテタイム）
    if (input.jump) {
      b.jumpBuf = CFG.JUMP_BUFFER;
      if (input.flickDir) b.airDir = input.flickDir; // 斜めフリックはその向きへ跳ぶ
    } else b.jumpBuf = Math.max(0, b.jumpBuf - dt);
    if (b.jumpBuf > 0 && (b.grounded || b.coyote > 0)) {
      b.vy = -CFG.JUMP_V;
      b.jumpBuf = 0; b.coyote = 0; b.grounded = false;
      this.stats.jumps++;
      this.emit('jump', { x: b.x, y: b.y });
    }

    var g = b.vy < 0 ? CFG.G_UP : CFG.G_DOWN;
    b.vy = Math.min(b.vy + g * dt, CFG.MAX_FALL);

    if (b.knock) this.stepKnock(dt);
    else this.moveBodyX(b.vx * dt + wdx, dir);
    this._bonked = false;
    // 着地の強さは、床に当たって速さが0になる前の落ちる速さで測る（音・つぶれ・揺れに使う）
    var impact = b.vy;
    this.moveBodyY(b.vy * dt);

    var was = b.grounded;
    this.updateGrounded();
    if (b.grounded) {
      b.coyote = CFG.COYOTE;
      if (b.vy > 0) b.vy = 0;
      if (!was) { b.lastLand = this.time; this.emit('land', { x: b.x, y: b.y, v: impact, n: this.bodyRel().length }); }
    } else {
      b.coyote = Math.max(0, b.coyote - dt);
    }

    this.stepBlocks(dt);
    this.updateArming();
    if (this.fountains.length) this.checkPaint();
    this.checkMerges();
    this.checkPanels(input.dir && input.held ? input.dir : dir);
    if (this.curtains.length) this.checkCurtains(input.dir && input.held ? input.dir : dir);
    this.checkGoal(input.dir && input.held ? input.dir : dir);
    this.checkPit();
    this.decayOffsets(dt);
  };

  World.prototype.moveBodyX = function (dx, dir) {
    if (dx === 0) return;
    var b = this.body;
    var s = dx > 0 ? 1 : -1;
    var rects = this.rectsForBody();
    var cells = this.bodyAbs();
    var info = {};
    var allowed = this.sweep(cells, 0, dx, rects, info);
    var pushed = false;

    // 違う色のブロックは押して動かせる（押している向きに入力があるとき）
    if (Math.abs(allowed) < Math.abs(dx) - E && dir === s && info.hit && typeof info.hit === 'object' &&
        info.rectLimit <= info.tileLimit && this.pushable(info.hit)) {
      var moved = this.pushBlockX(info.hit, s, Math.abs(dx) - Math.abs(allowed), 0);
      if (moved > E) {
        rects = this.rectsForBody();
        allowed = this.sweep(cells, 0, dx, rects);
        b.pushing = 0.12; // 押している間は少しゆっくり歩く（step で速さを抑える）
        this.stats.pushes++;
        pushed = true;
      }
    }

    // 段差の自動よじのぼり（高さ2以上の体・接地中・進行方向に入力あり）
    if (!pushed && b.grounded && dir === s && this.bodyBounds().h >= 2) {
      var look = Math.abs(dx) + CFG.STEP_LOOKAHEAD;
      var cur = Math.abs(this.sweep(cells, 0, s * look, rects));
      if (cur < look - E) {
        var up = this.bodyAbs(b.x, b.y - 1);
        if (!this.overlaps(up, rects)) {
          var lookUp = Math.abs(this.sweep(up, 0, s * look, rects));
          if (lookUp > cur + E) {
            b.y -= 1;
            b.off.y += 1;
            cells = up;
            allowed = this.sweep(cells, 0, dx, rects);
            this.emit('step', { x: b.x, y: b.y });
          }
        }
      }
    }

    // 第4拡張：小さな段差（沈んだスイッチ・動く座席のふち）は歩いて乗りこえる（重さの面だけ）
    if (this.weightMode && !pushed && b.grounded && Math.abs(allowed) < Math.abs(dx) - E) {
      var hs = CFG.STEP_SMALL;
      var upc = this.bodyAbs(b.x, b.y - hs);
      if (!this.overlaps(upc, rects)) {
        var a4 = this.sweep(upc, 0, dx, rects);
        if (Math.abs(a4) > Math.abs(allowed) + E) {
          var settle = this.sweep(this.bodyAbs(b.x + a4, b.y - hs), 1, hs, rects);
          if (settle < hs - E) { // 段の上に乗れるときだけ
            b.off.y += hs - settle;
            b.y = b.y - hs + settle;
            allowed = a4;
            cells = this.bodyAbs();
          }
        }
      }
    }

    // 角補正：あと少しで通れる隙間に滑り込む
    if (Math.abs(allowed) < Math.abs(dx) - E) {
      var ty = Math.round(b.y);
      if (ty !== b.y && Math.abs(ty - b.y) <= CFG.CORNER) {
        var cc = this.bodyAbs(b.x, ty);
        if (!this.overlaps(cc, rects)) {
          var a3 = this.sweep(cc, 0, dx, rects);
          if (Math.abs(a3) > Math.abs(allowed) + E) {
            b.off.y += b.y - ty;
            b.y = ty;
            allowed = a3;
          }
        }
      }
    }

    b.x += allowed;
    if (Math.abs(allowed) < Math.abs(dx) - E) b.vx = 0;
  };

  World.prototype.moveBodyY = function (dy) {
    if (dy === 0) return;
    var b = this.body;
    var rects = this.rectsForBody();
    var cells = this.bodyAbs();
    var info = {};
    var allowed = this.sweep(cells, 1, dy, rects, info);

    if (dy < 0 && Math.abs(allowed) < Math.abs(dy) - E) {
      // 頭の上のブロックを押し上げる
      if (info.rectLimit <= info.tileLimit && info.hit && info.hit !== 'body' && typeof info.hit === 'object') {
        if (this.pushBlocksAbove(cells, Math.abs(dy), 0)) {
          rects = this.rectsForBody();
          allowed = this.sweep(cells, 1, dy, rects);
        }
      }
      // 角補正（上方向）：天井の穴に吸い込む
      if (Math.abs(allowed) < Math.abs(dy) - E) {
        var tx = Math.round(b.x);
        if (tx !== b.x && Math.abs(tx - b.x) <= CFG.CORNER) {
          var cc = this.bodyAbs(tx, b.y);
          if (!this.overlaps(cc, rects)) {
            var a3 = this.sweep(cc, 1, dy, rects);
            if (Math.abs(a3) > Math.abs(allowed) + E) {
              b.off.x += b.x - tx;
              b.x = tx;
              allowed = a3;
            }
          }
        }
      }
    }

    b.y += allowed;
    if (Math.abs(allowed) < Math.abs(dy) - E) {
      if (dy < 0) { this.emit('bonk', { x: b.x, y: b.y }); this._bonked = true; }
      b.vy = 0;
    }
  };

  /* ---------- 第4拡張：重さ（重さ＝マス数。色も意志の有無も関係ない） ---------- */
  World.prototype.objCells = function (o) { return o === this.body ? this.bodyAbs() : this.blockAbs(o); };
  World.prototype.objWeight = function (o) { return o === this.body ? this.bodyRel().length : o.cells.length; };

  // a のどれかのマスが、s のどれかのマスの上に乗っている（すき間なく接し、横に重なっている）
  function restsOn(a, s) {
    for (var i = 0; i < a.length; i++) {
      for (var j = 0; j < s.length; j++) {
        if (Math.abs(a[i][1] + 1 - s[j][1]) <= CFG.TOUCH && Math.min(a[i][0] + 1, s[j][0] + 1) - Math.max(a[i][0], s[j][0]) > E) return true;
      }
    }
    return false;
  }

  // 動く床 P に乗っているもの（直接乗っているもの、その上に積み重なっているもの）
  World.prototype.ridersOf = function (P) {
    var objs = [this.body].concat(this.blocks);
    var cells = objs.map(this.objCells, this);
    var support = this.platAbs(P), out = [], used = objs.map(function () { return false; });
    for (var added = true; added;) {
      added = false;
      for (var i = 0; i < objs.length; i++) {
        if (used[i] || !restsOn(cells[i], support)) continue;
        used[i] = true; out.push(objs[i]); support = support.concat(cells[i]); added = true;
      }
    }
    return out;
  };
  World.prototype.weightOf = function (list) {
    var w = 0;
    for (var i = 0; i < list.length; i++) w += this.objWeight(list[i]);
    return w;
  };

  // except（体・ブロック・動く床）以外の障害物
  World.prototype.rectsExcept = function (except) {
    var out = [];
    if (except.indexOf(this.body) < 0) {
      var ba = this.bodyAbs();
      for (var k = 0; k < ba.length; k++) out.push([ba[k][0], ba[k][1], 'body']);
    }
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (except.indexOf(B) >= 0) continue;
      for (var j = 0; j < B.cells.length; j++) out.push([B.x + B.cells[j][0], B.y + B.cells[j][1], B]);
    }
    this.pushPlatformRects(out, except);
    out.push([this.goal.x, this.goal.y, null]);
    return out;
  };

  // 動く床 P（と乗っているもの）を dy だけ動かせる量。押しつぶさない：上がるときは乗っているものの頭の上、
  // 下がるときは乗っているものが全部ついて来られるところまで（床の外にはみ出して別の所にも乗っていれば、下がれない）
  World.prototype.platformFreedom = function (P, riders, dy) {
    var amt = Math.abs(dy), s = dy > 0 ? 1 : -1;
    var rects = this.rectsExcept(riders.concat([P]));
    amt = Math.min(amt, Math.abs(this.sweep(this.platAbs(P), 1, s * amt, rects, null, P.ignoreGrid)));
    for (var i = 0; i < riders.length && amt > E; i++) amt = Math.min(amt, Math.abs(this.sweep(this.objCells(riders[i]), 1, s * amt, rects)));
    return amt;
  };
  World.prototype.applyPlatformMove = function (P, riders, dy) {
    P.off += dy;
    for (var i = 0; i < riders.length; i++) {
      if (riders[i] === this.body) this.body.y += dy;
      else riders[i].y += dy;
    }
  };

  World.prototype.stepPlatforms = function (dt) {
    // 重さスイッチ：乗っている重さに比例して沈み、決まった重さで底まで沈むと「入」
    var S = this.sw;
    if (S) {
      var rs = this.ridersOf(S.plate), w = this.weightOf(rs);
      S.weight = w;
      var target = S.depth * Math.min(1, w / S.need), diff = target - S.plate.off;
      if (Math.abs(diff) > E) {
        var dy = (diff > 0 ? 1 : -1) * Math.min(Math.abs(diff), CFG.PLATE_SPEED * dt);
        var free = this.platformFreedom(S.plate, rs, dy);
        if (free > E) this.applyPlatformMove(S.plate, rs, (dy > 0 ? 1 : -1) * free);
      }
      var active = w >= S.need && S.plate.off >= S.depth - 1e-4;
      if (active !== S.active) {
        S.active = active;
        this.emit(active ? 'switchOn' : 'switchOff', { weight: w, need: S.need });
      }
      this.updateGates();
    }
    // シーソー：左右の座席に乗っている重さの合計で、重い側が下がる。つり合えば平ら。ゆっくり動く
    var Q = this.seesaw;
    if (Q) {
      var rl = this.ridersOf(Q.left), rr = this.ridersOf(Q.right);
      Q.wl = this.weightOf(rl); Q.wr = this.weightOf(rr);
      var tgt = Q.wl > Q.wr ? Q.range : Q.wl < Q.wr ? -Q.range : 0;
      var dd = tgt - Q.d;
      var want = dd === 0 ? 0 : (dd > 0 ? 1 : -1) * Math.min(CFG.SEESAW_SPEED, Math.sqrt(2 * CFG.SEESAW_ACC * Math.abs(dd)));
      Q.v = approach(Q.v, want, CFG.SEESAW_ACC * dt);
      var st = Q.v * dt;
      if (Math.abs(st) > Math.abs(dd) || (dd !== 0 && st * dd <= 0 && Math.abs(dd) < 1e-3)) st = dd;
      if (Math.abs(st) > 1e-9) {
        var got = this.moveSeesaw(Q, rl, rr, st);
        if (Math.abs(got) < Math.abs(st) - 1e-9) Q.v = 0; // 何かにつかえたら、そこで止まる（押しつぶさない）
        Q.d += got;
        if (Math.abs(tgt - Q.d) < 1e-6 && Math.abs(got) > 0) { Q.v = 0; }
      }
      if (tgt !== Q.target) {
        if (Q.target !== undefined) this.emit('seesaw', { dir: tgt === 0 ? 0 : tgt > 0 ? -1 : 1, wl: Q.wl, wr: Q.wr });
        Q.target = tgt;
      }
    }
  };

  // シーソーを st だけ動かす（左の座席が st 下がり、右の座席が st 上がる）。両方の座席に乗っているものがあれば動かない
  World.prototype.moveSeesaw = function (Q, rl, rr, st) {
    for (var i = 0; i < rl.length; i++) if (rr.indexOf(rl[i]) >= 0) return 0;
    var down = st > 0 ? Q.left : Q.right, up = st > 0 ? Q.right : Q.left;
    var rDown = st > 0 ? rl : rr, rUp = st > 0 ? rr : rl;
    var amt = Math.abs(st);
    amt = Math.min(amt, this.platformFreedom(down, rDown, amt), this.platformFreedom(up, rUp, -amt));
    if (amt <= 1e-9) return 0;
    this.applyPlatformMove(down, rDown, amt);
    this.applyPlatformMove(up, rUp, -amt);
    return st > 0 ? amt : -amt;
  };

  // 扉：スイッチが「入」の間は開く。「切」になったら、扉のマスに何もないのを待って閉まる（はさまない）
  World.prototype.updateGates = function () {
    var open = !!(this.sw && this.sw.active);
    for (var i = 0; i < this.gates.length; i++) {
      var G = this.gates[i];
      if (open && G.solid) {
        G.solid = false;
        this.setGateGrid(G, 0);
        this.stats.gates++;
        this.emit('gateOpen', { cells: G.cells });
      } else if (!open && !G.solid && this.gateClear(G)) {
        G.solid = true;
        this.setGateGrid(G, 3);
        this.emit('gateClose', { cells: G.cells });
        this.updateGrounded();
      }
    }
  };
  World.prototype.setGateGrid = function (G, v) {
    for (var i = 0; i < G.cells.length; i++) this.grid[G.cells[i][1] * this.W + G.cells[i][0]] = v;
  };
  World.prototype.gateClear = function (G) {
    var rects = [];
    var ba = this.bodyAbs();
    for (var k = 0; k < ba.length; k++) rects.push(ba[k]);
    for (var i = 0; i < this.blocks.length; i++) {
      var bc = this.blockAbs(this.blocks[i]);
      for (var j = 0; j < bc.length; j++) rects.push(bc[j]);
    }
    for (var p = 0; p < this.platforms.length; p++) rects = rects.concat(this.platAbs(this.platforms[p]));
    for (var g = 0; g < G.cells.length; g++) {
      var gx = G.cells[g][0], gy = G.cells[g][1];
      for (var q = 0; q < rects.length; q++) {
        var ox = rects[q][0], oy = rects[q][1];
        if (ox < gx + 1 - E && ox + 1 > gx + E && oy < gy + 1 - E && oy + 1 > gy + E) return false;
      }
    }
    return true;
  };

  // 風：このマスたち（重さ weight）が流される風の場所。決まった重さ以上なら流されない（null）
  World.prototype.windFor = function (cells, weight) {
    for (var i = 0; i < this.winds.length; i++) {
      var Z = this.winds[i];
      if (weight >= Z.min) continue;
      if (this.inZone(cells, Z)) return Z;
    }
    return null;
  };
  World.prototype.inZone = function (cells, Z) {
    for (var k = 0; k < cells.length; k++) {
      var cx = cells[k][0] + 0.5, cy = cells[k][1] + 0.5;
      if (cx >= Z.x0 && cx < Z.x1 + 1 && cy >= Z.y0 && cy < Z.y1 + 1) return true;
    }
    return false;
  };

  /* ---------- 第3拡張：型と壁パネル ---------- */
  // 今の体の形が、その型と同じか（向きもそのまま。回転した形は別の形）
  World.prototype.matchesMold = function (P) {
    return shapeKey(this.bodyRel()) === P.mold.key;
  };

  // 体とパネルの接し方：side＝横で接している向き（右に接していれば 1、左なら -1）、up＝頭の上、down＝足の下
  World.prototype.panelContact = function (P) {
    var a = this.bodyAbs(), res = { side: 0, up: false, down: false, any: false };
    var sideOv = { '1': 0, '-1': 0 }, upOv = 0, downOv = 0;
    for (var i = 0; i < a.length; i++) {
      var al = a[i][0], at = a[i][1];
      for (var j = 0; j < P.cells.length; j++) {
        var bl = P.cells[j][0], bt = P.cells[j][1];
        var ovy = Math.min(at + 1, bt + 1) - Math.max(at, bt);
        var ovx = Math.min(al + 1, bl + 1) - Math.max(al, bl);
        if (Math.abs(bl - (al + 1)) <= CFG.TOUCH && ovy > 0) sideOv['1'] += ovy;
        if (Math.abs(al - (bl + 1)) <= CFG.TOUCH && ovy > 0) sideOv['-1'] += ovy;
        if (Math.abs(at - (bt + 1)) <= CFG.TOUCH && ovx > 0) upOv += ovx;
        if (Math.abs(bt - (at + 1)) <= CFG.TOUCH && ovx > 0) downOv += ovx;
      }
    }
    if (sideOv['1'] >= CFG.PANEL_OVERLAP) res.side = 1;
    else if (sideOv['-1'] >= CFG.PANEL_OVERLAP) res.side = -1;
    res.up = upOv >= CFG.PANEL_OVERLAP;
    res.down = downOv >= CFG.PANEL_OVERLAP;
    res.any = res.side !== 0 || res.up || res.down;
    return res;
  };

  World.prototype.checkPanels = function (dir) {
    var b = this.body;
    for (var i = 0; i < this.panels.length; i++) {
      var P = this.panels[i];
      if (P.broken) continue;
      var match = this.matchesMold(P);
      if (match && !P.matched) this.emit('moldMatch', { id: P.id });
      P.matched = match;
      var c = this.panelContact(P);
      if (!c.any) continue;
      if (match) { this.breakPanel(P, c); continue; }
      // 形が違う：横から押し当たったら、少し跳ね返す。下から頭をぶつけたら、少し押し戻す
      if (c.side !== 0 && dir === c.side && !b.knock && b.bounceCool <= 0) this.bounceFrom(P, c.side);
      else if (c.up && this._bonked && b.bounceCool <= 0) {
        b.vy = Math.max(b.vy, 2);
        b.bounceCool = CFG.BOUNCE_COOL;
        this.stats.bounces++;
        this.emit('panelBounce', { id: P.id, side: 0, x: b.x, y: b.y });
      }
    }
  };

  // 跳ね返り：パネルと反対へ半マスほど。接地していたら、足場から落ちない所までにとどめる
  World.prototype.bounceFrom = function (P, side) {
    var b = this.body;
    b.knock = { dir: -side, left: CFG.KNOCK_DIST, ground: b.grounded ? b.y : null };
    b.vx = 0;
    if (b.grounded) { b.vy = -CFG.KNOCK_HOP; b.grounded = false; b.coyote = 0; }
    b.bounceCool = CFG.BOUNCE_COOL;
    this.stats.bounces++;
    this.emit('panelBounce', { id: P.id, side: side, x: b.x, y: b.y });
  };

  // 体の位置 (x, y) の真下に足場があるか
  World.prototype.supportedAt = function (x, y) {
    var d = this.sweep(this.bodyAbs(x, y), 1, 0.05, this.rectsForBody());
    return d < 0.05 - E;
  };

  World.prototype.stepKnock = function (dt) {
    var b = this.body, k = b.knock;
    var dx = k.dir * Math.min(k.left, CFG.KNOCK_SPEED * dt);
    if (k.ground !== null && !this.supportedAt(b.x + dx, k.ground)) { b.knock = null; return; }
    var x0 = b.x;
    this.moveBodyX(dx, 0);
    k.left -= Math.abs(dx);
    if (Math.abs(b.x - x0) < Math.abs(dx) - E || k.left <= E) b.knock = null;
  };

  World.prototype.breakPanel = function (P, contact) {
    P.broken = true;
    for (var i = 0; i < P.cells.length; i++) this.grid[P.cells[i][1] * this.W + P.cells[i][0]] = 0;
    this.stats.breaks++;
    var b = this.body;
    b.knock = null;
    this.emit('panelBreak', {
      id: P.id, cells: P.cells.map(function (q) { return [q[0], q[1]]; }), color: b.color,
      side: contact.side, up: contact.up, down: contact.down
    });
    // 上に乗っていたブロックは、そのまま落ちる（stepBlocks の重力）
    this.updateGrounded();
  };

  // 押せるブロック：体と違う色のもの（同じ色は触れると合体する／外した直後は押せない）
  World.prototype.pushable = function (B) {
    return !!B && this.blocks.indexOf(B) >= 0 && B.color !== this.body.color;
  };

  // ブロックを横に押す（押した先に別のブロックがあれば、それも押す）。動いた量を返す
  World.prototype.pushBlockX = function (B, s, amount, depth) {
    if (depth > 4 || amount <= E) return 0;
    var bc = this.blockAbs(B);
    var info = {};
    var rects = this.rectsForBlock(B, true);
    var got = Math.abs(this.sweep(bc, 0, s * amount, rects, info));
    if (got < amount - E && info.hit && typeof info.hit === 'object' && this.blocks.indexOf(info.hit) >= 0 && info.rectLimit <= info.tileLimit) {
      this.pushBlockX(info.hit, s, amount - got, depth + 1);
      rects = this.rectsForBlock(B, true);
      got = Math.abs(this.sweep(bc, 0, s * amount, rects));
    }
    if (got > E) B.x += s * got;
    return got;
  };

  /* ---------- 意志の移動（乗り移り） ---------- */
  // 乗り移れる相手：違う色で、今の体と隣り合っているブロック
  World.prototype.canTransferTo = function (B) {
    if (this.state !== 'play' || !B || B.color === this.body.color) return false;
    return nearContact(this.bodyAbs(), this.blockAbs(B), CFG.TRANSFER_GAP) >= CFG.TRANSFER_OVERLAP;
  };

  World.prototype.transferTargets = function () {
    var out = [];
    for (var i = 0; i < this.blocks.length; i++) if (this.canTransferTo(this.blocks[i])) out.push(this.blocks[i]);
    return out;
  };

  // (x, y)［マス単位］をタップしたとき、いちばん近いブロック（少し外側も拾う）
  World.prototype.blockAt = function (x, y, pad) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.blocks.length; i++) {
      var bc = this.blockAbs(this.blocks[i]);
      for (var k = 0; k < bc.length; k++) {
        var dx = Math.max(bc[k][0] - x, 0, x - (bc[k][0] + 1));
        var dy = Math.max(bc[k][1] - y, 0, y - (bc[k][1] + 1));
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= pad && d < bestD) { bestD = d; best = this.blocks[i]; }
      }
    }
    return best;
  };

  // タップの位置から乗り移り先を選ぶ。乗り移れる相手を少しひいきする
  World.prototype.tapTarget = function (x, y) {
    var pad = 0.6;
    var ts = this.transferTargets();
    var best = null, bestD = Infinity;
    for (var i = 0; i < ts.length; i++) {
      var bc = this.blockAbs(ts[i]);
      for (var k = 0; k < bc.length; k++) {
        var dx = Math.max(bc[k][0] - x, 0, x - (bc[k][0] + 1));
        var dy = Math.max(bc[k][1] - y, 0, y - (bc[k][1] + 1));
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= pad && d < bestD) { bestD = d; best = ts[i]; }
      }
    }
    return best;
  };

  World.prototype.tapAt = function (x, y) {
    if (this.state !== 'play') return false;
    var T = this.tapTarget(x, y);
    if (T) return this.transfer(T);
    var B = this.blockAt(x, y, 0.3);
    if (B) this.emit('notransfer', { id: B.id, x: B.x, y: B.y, same: B.color === this.body.color });
    return false;
  };

  // キーボード補助：向いている側を優先して、乗り移れる相手に移る（何度も押すと順に回る）
  World.prototype.transferNext = function () {
    var ts = this.transferTargets();
    if (!ts.length) { this.emit('notransfer', { id: -1, x: this.body.x, y: this.body.y }); return false; }
    var b = this.body, bb = this.bodyBounds();
    var cx = b.x + (bb.minx + bb.maxx + 1) / 2, f = b.facing;
    ts.sort(function (p, q) {
      var px = (p.x + 0.5 - cx) * f, qx = (q.x + 0.5 - cx) * f;
      return (px >= 0 ? 0 : 1) - (qx >= 0 ? 0 : 1) || Math.abs(px) - Math.abs(qx);
    });
    return this.transfer(ts[0]);
  };

  World.prototype.transfer = function (T) {
    if (!this.canTransferTo(T)) return false;
    var b = this.body;
    var rel = this.bodyRel();
    var minx = Infinity, miny = Infinity;
    for (var i = 0; i < rel.length; i++) { minx = Math.min(minx, rel[i][0]); miny = Math.min(miny, rel[i][1]); }
    var sh = function (cs) { return cs.map(function (c) { return [c[0] - minx, c[1] - miny]; }); };
    // 今の体は、目なしのブロックとして残る（形とくっついた順番を覚えておく）
    var O = {
      id: b.coreId, letter: b.coreLetter, color: b.color,
      cells: sh(rel), x: b.x + minx, y: b.y + miny, vy: Math.max(0, b.vy),
      locked: false, armed: true, cooldownUntil: 0,
      home: b.coreHome, off: { x: b.off.x, y: b.off.y }, bornAt: -1,
      core: sh(b.core), hero: b.hero,
      parts: b.pieces.map(function (p) {
        return { id: p.id, letter: p.letter, color: p.color, cells: sh(p.cells), off: { x: 0, y: 0 }, home: p.home, at: p.at, hero: !!p.hero };
      })
    };
    var fromX = b.x, fromY = b.y, fromColor = b.color;
    // 乗り移り先が新しい体になる
    this.blocks.splice(this.blocks.indexOf(T), 1);
    this.blocks.push(O);
    b.x = T.x; b.y = T.y;
    b.vx = 0; b.vy = T.vy || 0;
    b.color = T.color;
    b.core = T.core || T.cells;
    b.coreId = T.id; b.coreLetter = T.letter; b.coreHome = T.home; b.hero = !!T.hero;
    b.pieces = (T.parts || []).map(function (p) {
      return { id: p.id, letter: p.letter, color: p.color, cells: p.cells, off: { x: 0, y: 0 }, home: p.home, at: p.at, hero: !!p.hero };
    });
    b.off = { x: T.off.x, y: T.off.y };
    b.airDir = 0; b.jumpBuf = 0; b.coyote = 0; b.pushing = 0;
    this._relCache = null;
    this.stats.transfers++;
    this.updateGrounded();
    var bb = this.bodyBounds();
    this.emit('transfer', {
      id: T.id, oldId: O.id, color: b.color, fromColor: fromColor,
      x: b.x + (bb.minx + bb.maxx + 1) / 2, y: b.y + (bb.miny + bb.maxy + 1) / 2, fromX: fromX, fromY: fromY
    });
    return true;
  };

  // 目の位置：もとの形（core）のいちばん下の段の、まん中に近いマス
  World.prototype.eyeCell = function () {
    var core = this.body.core;
    if (core.length === 1) return core[0];
    var maxy = -Infinity, minx = Infinity, maxx = -Infinity;
    for (var i = 0; i < core.length; i++) { maxy = Math.max(maxy, core[i][1]); minx = Math.min(minx, core[i][0]); maxx = Math.max(maxx, core[i][0]); }
    var mid = (minx + maxx) / 2, best = null;
    for (var j = 0; j < core.length; j++) {
      if (core[j][1] !== maxy) continue;
      if (!best || Math.abs(core[j][0] - mid) < Math.abs(best[0] - mid) - 1e-9) best = core[j];
    }
    return best;
  };

  // 体（または下のブロック）の真上にあるブロックを押し上げる
  World.prototype.pushBlocksAbove = function (cells, amount, depth, pusher) {
    if (depth > 3) return false;
    var moved = false;
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (B === pusher) continue; // 自分自身は押さない
      var bc = this.blockAbs(B);
      var gap = Infinity;
      for (var a = 0; a < cells.length; a++) {
        for (var k = 0; k < bc.length; k++) {
          var l = cells[a][0], t = cells[a][1];
          if (l < bc[k][0] + 1 - E && l + 1 > bc[k][0] + E) {
            var gg = t - (bc[k][1] + 1);
            if (gg > -E && gg < gap) gap = gg;
          }
        }
      }
      if (gap === Infinity || gap >= amount) continue;
      var need = amount - Math.max(0, gap);
      var rects = this.rectsForBlock(B, false);
      var got = Math.abs(this.sweep(bc, 1, -need, rects));
      if (got < need - E) {
        this.pushBlocksAbove(bc, need, depth + 1, B);
        rects = this.rectsForBlock(B, false);
        got = Math.abs(this.sweep(bc, 1, -need, rects));
      }
      if (got > E) {
        B.y -= got;
        B.vy = Math.min(B.vy, this.body.vy);
        moved = true;
      }
    }
    return moved;
  };

  World.prototype.stepBlocks = function (dt) {
    var order = this.blocks.slice().sort(function (p, q) { return q.y - p.y; });
    for (var i = 0; i < order.length; i++) {
      var B = order[i];
      var rects = this.rectsForBlock(B, true);
      var cells = this.blockAbs(B);
      // 第4拡張：風は、決まった重さより軽いブロックも流す（重さの決まりは体と同じ）
      if (this.winds.length) {
        var wzb = this.windFor(cells, B.cells.length);
        B.blown = wzb ? wzb.dir : 0;
        if (wzb) {
          var ax = this.sweep(cells, 0, wzb.dir * CFG.WIND_SPEED * dt, rects);
          if (ax !== 0) { B.x += ax; cells = this.blockAbs(B); }
        }
      }
      var sup = this.sweep(cells, 1, 0.02, rects);
      var supported = sup < 0.02 - E;
      if (supported && B.vy >= 0) { B.vy = 0; continue; }
      B.vy = Math.min(B.vy + CFG.BLOCK_G * dt, CFG.BLOCK_MAX_FALL);
      var dy = B.vy * dt;
      var a = this.sweep(cells, 1, dy, rects);
      B.y += a;
      if (Math.abs(a) < Math.abs(dy) - E) {
        if (dy > 0 && B.vy > 2.5) this.emit('blockLand', { x: B.x, y: B.y, v: B.vy, id: B.id, n: B.cells.length });
        B.vy = 0;
      }
      if (B.y > this.H + 2) this.respawnBlock(B);
    }
  };

  World.prototype.respawnBlock = function (B) {
    var hx = B.home.x, hy = B.home.y;
    var rects = this.rectsForBlock(B, true);
    for (var k = 0; k < this.H; k++) {
      if (!this.overlaps(this.blockAbs(B, hx, hy - k), rects)) { B.x = hx; B.y = hy - k; break; }
    }
    B.vy = 0; B.locked = false; B.armed = true; B.bornAt = this.time;
    this.emit('blockRespawn', { x: B.x, y: B.y, id: B.id });
  };

  World.prototype.updateArming = function () {
    var ba = null;
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (!B.locked) continue;
      if (this.time < B.cooldownUntil) continue;
      ba = ba || this.bodyAbs();
      if (contactOverlap(ba, this.blockAbs(B)) <= 0) {
        B.locked = false; B.armed = true;
        this.emit('armed', { id: B.id, x: B.x, y: B.y });
      }
    }
  };

  World.prototype.checkMerges = function () {
    var failed = [];
    for (var guard = 0; guard < 16; guard++) {
      var ba = this.bodyAbs();
      var best = null, bestOv = 0;
      for (var i = 0; i < this.blocks.length; i++) {
        var B = this.blocks[i];
        if (!B.armed || failed.indexOf(B) >= 0 || B.color !== this.body.color) continue;
        var ov = contactOverlap(ba, this.blockAbs(B));
        if (ov >= CFG.MERGE_OVERLAP && ov > bestOv) { bestOv = ov; best = B; }
      }
      if (!best) return;
      // くっつけられない形のときは、このフレームはあきらめて次で再挑戦
      if (!this.tryMerge(best)) failed.push(best);
    }
  };

  World.prototype.tryMerge = function (B) {
    var b = this.body;
    var rel = this.bodyRel();
    var dx = B.x - b.x, dy = B.y - b.y;
    var xs = [Math.floor(dx + E), Math.ceil(dx - E)];
    var ys = [Math.floor(dy + E), Math.ceil(dy - E)];
    var cands = [];
    var seen = {};
    for (var i = 0; i < xs.length; i++) for (var j = 0; j < ys.length; j++) {
      var ix = xs[i], iy = ys[j];
      var key = ix + ',' + iy;
      if (seen[key]) continue; seen[key] = 1;
      var nrel = B.cells.map(function (c) { return [c[0] + ix, c[1] + iy]; });
      if (cellsIntersect(nrel, rel)) continue;
      if (!edgeConnected(nrel, rel)) continue;
      var ex = dx - ix, ey = dy - iy;
      var dist = Math.sqrt(ex * ex + ey * ey);
      if (dist > CFG.MAX_SNAP) continue;
      cands.push({ ix: ix, iy: iy, nrel: nrel, ex: ex, ey: ey, dist: dist, mode: b.grounded ? 'stay' : 'move' });
      cands.push({ ix: ix, iy: iy, nrel: nrel, ex: ex, ey: ey, dist: dist + 1e-4, mode: b.grounded ? 'move' : 'stay' });
    }
    cands.sort(function (p, q) { return p.dist - q.dist; });
    var rects = this.rectsForBody(B);
    for (var k = 0; k < cands.length; k++) {
      var c = cands[k];
      var union = rel.concat(c.nrel);
      var px = c.mode === 'move' ? b.x + c.ex : b.x;
      var py = c.mode === 'move' ? b.y + c.ey : b.y;
      var uc = absCells(union, px, py);
      uc.pass = b.color; // 合体は同じ色どうしだけ
      if (this.overlaps(uc, rects)) continue;
      // 確定
      var off = { x: 0, y: 0 };
      if (c.mode === 'move') {
        b.off.x -= c.ex; b.off.y -= c.ey;
        b.x = px; b.y = py;
      } else {
        off = { x: c.ex, y: c.ey };
      }
      this.blocks.splice(this.blocks.indexOf(B), 1);
      // もと体だったブロック（目を持っていたかたまり）は、くっついた順の1つずつに戻して取りこむ。
      // こうすると、はずすときも1つずつはずれ、主人公のブロックも主人公のまま戻ってくる。
      var parts = B.core ? splitFormerBody(B, c.ix, c.iy, rel)
        : [{ id: B.id, letter: B.letter, color: B.color, cells: c.nrel, home: B.home, hero: !!B.hero }];
      for (var pi = 0; pi < parts.length; pi++) {
        var pp = parts[pi];
        b.pieces.push({ id: pp.id, letter: pp.letter, color: pp.color, cells: pp.cells, off: { x: off.x, y: off.y }, home: pp.home, at: this.time, hero: pp.hero });
      }
      this._relCache = null;
      this.stats.merges++;
      var cx = 0, cy = 0;
      c.nrel.forEach(function (q) { cx += q[0] + 0.5; cy += q[1] + 0.5; });
      this.emit('merge', { x: b.x + cx / c.nrel.length, y: b.y + cy / c.nrel.length, size: rel.length + c.nrel.length, id: B.id });
      this.updateGrounded();
      return true;
    }
    return false;
  };

  World.prototype.detach = function () {
    var b = this.body;
    if (this.state !== 'play') return false;
    if (b.pieces.length === 0) { this.emit('nodetach', { x: b.x, y: b.y }); return false; }
    var p = b.pieces.pop();
    this._relCache = null;
    var minx = Infinity, miny = Infinity;
    p.cells.forEach(function (c) { minx = Math.min(minx, c[0]); miny = Math.min(miny, c[1]); });
    var B = {
      id: p.id, letter: p.letter,
      cells: p.cells.map(function (c) { return [c[0] - minx, c[1] - miny]; }),
      color: p.color || b.color,
      x: b.x + minx, y: b.y + miny, vy: 0,
      locked: true, armed: false, cooldownUntil: this.time + CFG.DETACH_COOLDOWN,
      home: p.home, off: { x: p.off.x, y: p.off.y }, bornAt: -1, hero: !!p.hero
    };
    this.blocks.push(B);
    this.stats.detaches++;
    this.emit('detach', { x: B.x + 0.5, y: B.y + 0.5, id: B.id });
    this.updateGrounded();
    return true;
  };

  /* ---------- 第5拡張：絵の具の泉（身体の色ぬりかえ） ---------- */
  // このマスたちが乗っている泉の色（いちばん広く乗っている泉。乗っていなければ null）
  World.prototype.paintUnder = function (cells) {
    var best = null, bestOv = 0;
    for (var i = 0; i < cells.length; i++) {
      var bx = cells[i][0], by = cells[i][1] + 1, r = Math.round(by);
      if (Math.abs(by - r) > CFG.TOUCH || r < 0 || r >= this.H) continue;
      for (var c = Math.floor(bx); c <= Math.floor(bx) + 1; c++) {
        var col = this.paintAt[r * this.W + c];
        if (!col) continue;
        var ov = Math.min(bx + 1, c + 1) - Math.max(bx, c);
        if (ov >= CFG.PAINT_OVERLAP && ov > bestOv) { bestOv = ov; best = col; }
      }
    }
    return best;
  };

  // 泉に乗っている身体・ブロックを塗り替える。身体はつながっているマスまるごと（いつも単色）
  World.prototype.checkPaint = function () {
    var b = this.body;
    var c = this.paintUnder(this.bodyAbs());
    // 第6拡張：塗ったあとの色では通れないカーテンに重なっている間は、塗らない（カーテンから出たところで塗る）
    if (c && c !== b.color && this.curtainConflict(this.bodyAbs(), c)) {
      if (!this._paintHold) { this._paintHold = true; this.stats.paintHolds++; this.emit('paintHold', { color: c, x: b.x, y: b.y }); }
      c = null;
    } else this._paintHold = false;
    if (c && c !== b.color) {
      var from = b.color;
      b.color = c;
      for (var i = 0; i < b.pieces.length; i++) b.pieces[i].color = c;
      this.stats.paints++;
      var bb = this.bodyBounds();
      this.emit('paint', { target: 'body', color: c, from: from, x: b.x + (bb.minx + bb.maxx + 1) / 2, y: b.y + bb.maxy + 1, cells: this.bodyAbs() });
      // 違う色になったので、くっついていた「外した直後」のブロックとも、はなれれば合体できるようになる（決まりは今までどおり）
    }
    for (var k = 0; k < this.blocks.length; k++) {
      var B = this.blocks[k];
      var cb = this.paintUnder(this.blockAbs(B));
      if (!cb || cb === B.color) continue;
      if (this.curtainConflict(this.blockAbs(B), cb)) continue;
      var fromB = B.color;
      B.color = cb;
      (B.parts || []).forEach(function (p) { p.color = cb; });
      this.stats.paints++;
      var minx = Infinity, maxx = -Infinity, maxy = -Infinity;
      B.cells.forEach(function (q) { minx = Math.min(minx, q[0]); maxx = Math.max(maxx, q[0]); maxy = Math.max(maxy, q[1]); });
      this.emit('paint', { target: 'block', id: B.id, color: cb, from: fromB, x: B.x + (minx + maxx + 1) / 2, y: B.y + maxy + 1, cells: this.blockAbs(B) });
    }
  };

  /* ---------- 第6拡張：色のカーテン ---------- */
  // このマスたちが、color の色では通れないカーテンに少しでも重なっているか
  World.prototype.curtainConflict = function (cells, color) {
    for (var i = 0; i < cells.length; i++) {
      var l = cells[i][0], t = cells[i][1];
      for (var r = Math.floor(t + E); r <= Math.floor(t + 1 - E); r++) {
        for (var c = Math.floor(l + E); c <= Math.floor(l + 1 - E); c++) {
          if (c < 0 || c >= this.W || r < 0 || r >= this.H) continue;
          var cc = this.curtainAt[r * this.W + c];
          if (cc && cc !== color) return true;
        }
      }
    }
    return false;
  };

  // このマスたちが重なっているカーテン（重なりのいちばん大きいもの）。{ x, y, color, ov } か null
  World.prototype.curtainOverlap = function (cells) {
    var best = null;
    for (var i = 0; i < cells.length; i++) {
      var l = cells[i][0], t = cells[i][1];
      for (var r = Math.floor(t + E); r <= Math.floor(t + 1 - E); r++) {
        for (var c = Math.floor(l + E); c <= Math.floor(l + 1 - E); c++) {
          if (c < 0 || c >= this.W || r < 0 || r >= this.H) continue;
          var cc = this.curtainAt[r * this.W + c];
          if (!cc) continue;
          var ov = (Math.min(l + 1, c + 1) - Math.max(l, c)) * (Math.min(t + 1, r + 1) - Math.max(t, r));
          if (!best || ov > best.ov) best = { x: c, y: r, color: cc, ov: ov };
        }
      }
    }
    return best;
  };

  // 体と、通れないカーテンとの接し方（横で押し当たっている向き・頭の上）
  World.prototype.curtainContact = function () {
    var a = this.bodyAbs(), color = this.body.color, res = { side: 0, up: false, color: null, cx: 0, cy: 0 };
    var sideOv = { '1': 0, '-1': 0 }, upOv = 0, col = { '1': null, '-1': null, up: null }, at0 = { '1': null, '-1': null, up: null };
    for (var i = 0; i < a.length; i++) {
      var al = a[i][0], at = a[i][1];
      var rr = [Math.floor(at + E), Math.floor(at + 1 - E)];
      for (var s = -1; s <= 1; s += 2) {
        var c = s > 0 ? Math.round(al + 1) : Math.round(al) - 1;
        if (Math.abs(s > 0 ? c - (al + 1) : al - (c + 1)) > CFG.TOUCH) continue;
        for (var r = rr[0]; r <= rr[1]; r++) {
          if (c < 0 || c >= this.W || r < 0 || r >= this.H) continue;
          var cc = this.curtainAt[r * this.W + c];
          if (!cc || cc === color) continue;
          var ovy = Math.min(at + 1, r + 1) - Math.max(at, r);
          if (ovy > 0) { sideOv[s] += ovy; col[s] = cc; at0[s] = [c, r]; }
        }
      }
      var ru = Math.round(at) - 1;
      if (Math.abs(at - (ru + 1)) <= CFG.TOUCH && ru >= 0) {
        for (var cu = Math.floor(al + E); cu <= Math.floor(al + 1 - E); cu++) {
          if (cu < 0 || cu >= this.W) continue;
          var cu2 = this.curtainAt[ru * this.W + cu];
          if (!cu2 || cu2 === color) continue;
          upOv += Math.min(al + 1, cu + 1) - Math.max(al, cu);
          col.up = cu2; at0.up = [cu, ru];
        }
      }
    }
    if (sideOv['1'] >= CFG.CURTAIN_OVERLAP) { res.side = 1; res.color = col['1']; res.cx = at0['1'][0]; res.cy = at0['1'][1]; }
    else if (sideOv['-1'] >= CFG.CURTAIN_OVERLAP) { res.side = -1; res.color = col['-1']; res.cx = at0['-1'][0]; res.cy = at0['-1'][1]; }
    if (upOv >= CFG.CURTAIN_OVERLAP) {
      res.up = true;
      if (!res.color) { res.color = col.up; res.cx = at0.up[0]; res.cy = at0.up[1]; }
    }
    return res;
  };

  // 毎フレーム：通れないカーテンに押し当たったら少し跳ね返す（型パネルと同じ）。
  // 同じ色のカーテンに入った・出たときに知らせる（波紋と音）
  World.prototype.checkCurtains = function (dir) {
    var b = this.body;
    var c = this.curtainContact();
    if (c.side !== 0 && dir === c.side && !b.knock && b.bounceCool <= 0) {
      b.knock = { dir: -c.side, left: CFG.KNOCK_DIST, ground: b.grounded ? b.y : null };
      b.vx = 0;
      if (b.grounded) { b.vy = -CFG.KNOCK_HOP; b.grounded = false; b.coyote = 0; }
      b.bounceCool = CFG.BOUNCE_COOL;
      this.stats.curtainBumps++;
      this.emit('curtainBump', { side: c.side, color: c.color, x: b.x, y: b.y, bodyColor: b.color, cx: c.cx, cy: c.cy });
    } else if (c.up && this._bonked && b.bounceCool <= 0) {
      b.vy = Math.max(b.vy, 2);
      b.bounceCool = CFG.BOUNCE_COOL;
      this.stats.curtainBumps++;
      this.emit('curtainBump', { side: 0, color: c.color, x: b.x, y: b.y, bodyColor: b.color, cx: c.cx, cy: c.cy });
    }
    // 入った・出た（体はキー 'body'、ブロックは id）
    var now = {};
    var ob = this.curtainOverlap(this.bodyAbs());
    if (ob && ob.ov > 0.05) now.body = ob;
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      var o = this.curtainOverlap(this.blockAbs(B));
      if (o && o.ov > 0.05) now[B.id] = o;
    }
    var k;
    for (k in now) {
      if (!this.inCurtain[k]) {
        this.stats.curtainPasses++;
        this.emit('curtainIn', { who: k === 'body' ? 'body' : 'block', id: k === 'body' ? -1 : +k, color: now[k].color, x: now[k].x, y: now[k].y });
      }
    }
    for (k in this.inCurtain) {
      if (!now[k]) this.emit('curtainOut', { who: k === 'body' ? 'body' : 'block', id: k === 'body' ? -1 : +k, color: this.inCurtain[k].color, x: this.inCurtain[k].x, y: this.inCurtain[k].y });
    }
    this.inCurtain = now;
  };

  // ちょうど判定：ゴールの条件（大きさ・色・形）を今の体がすべて満たしているか。条件のないゴールはいつでも入れる
  World.prototype.exitOk = function () {
    var X = this.exit;
    if (!X) return true;
    var rel = this.bodyRel();
    if (X.size && rel.length !== X.size) return false;
    if (X.color && this.body.color !== X.color) return false;
    if (X.shape && shapeKey(rel) !== X.shape.key) return false;
    return true;
  };

  World.prototype.checkGoal = function (dir) {
    var ov = contactOverlap(this.bodyAbs(), [[this.goal.x, this.goal.y]]);
    if (this.exit) {
      var okNow = this.exitOk();
      if (okNow !== this.exitMatched) { this.exitMatched = okNow; this.emit(okNow ? 'exitMatch' : 'exitUnmatch', {}); }
      if (ov >= CFG.GOAL_OVERLAP && !okNow) {
        // 条件に合わない体は入れない：ゴールは固いまま。横から押し当たったら、パネルと同じように少し跳ね返す
        var b = this.body, gx = this.goal.x, side = 0;
        var ba = this.bodyAbs();
        for (var i = 0; i < ba.length; i++) {
          var ovy = Math.min(ba[i][1] + 1, this.goal.y + 1) - Math.max(ba[i][1], this.goal.y);
          if (ovy < CFG.PANEL_OVERLAP) continue;
          if (Math.abs(gx - (ba[i][0] + 1)) <= CFG.TOUCH) side = 1;
          else if (Math.abs(ba[i][0] - (gx + 1)) <= CFG.TOUCH) side = -1;
        }
        if (side !== 0 && dir === side && !b.knock && b.bounceCool <= 0) {
          b.knock = { dir: -side, left: CFG.KNOCK_DIST, ground: b.grounded ? b.y : null };
          b.vx = 0;
          if (b.grounded) { b.vy = -CFG.KNOCK_HOP; b.grounded = false; b.coyote = 0; }
          b.bounceCool = CFG.BOUNCE_COOL;
          this.stats.bounces++;
          this.emit('goalRefuse', { side: side, x: b.x, y: b.y, size: this.bodyRel().length, color: b.color });
        } else if (!this._refusing) {
          this.emit('goalRefuse', { side: 0, x: b.x, y: b.y, size: this.bodyRel().length, color: b.color });
        }
        this._refusing = true;
        return;
      }
      this._refusing = ov >= CFG.GOAL_OVERLAP && !okNow;
    }
    if (ov >= CFG.GOAL_OVERLAP) {
      this.state = 'clear';
      this.clearT = 0;
      this.body.vx = 0;
      this.emit('clear', { x: this.goal.x + 0.5, y: this.goal.y + 0.5 });
    }
  };

  World.prototype.checkPit = function () {
    var b = this.body;
    var bb = this.bodyBounds();
    if (b.y + bb.miny > this.H + 1) this.respawnBody();
  };

  World.prototype.respawnBody = function () {
    var b = this.body;
    var sp = this.def.respawn || this.spawn;
    var bb = this.bodyBounds();
    var rects = this.rectsForBody();
    var found = null;
    // 主人公の位置を入口に合わせ、入らなければ上・左右を探す
    var baseY = sp.y;
    for (var up = 0; up <= this.H && !found; up++) {
      for (var k = 0; k <= 12 && !found; k++) {
        var sx = sp.x + (k % 2 === 0 ? k / 2 : -(k + 1) / 2);
        var y = baseY - up;
        if (y + bb.miny < 0) continue;
        if (!this.overlaps(this.bodyAbs(sx, y), rects)) found = { x: sx, y: y };
      }
    }
    var fromX = b.x, fromY = b.y;
    if (!found) { // 体が大きすぎて入らないときは全部はずして戻る
      while (b.pieces.length) this.detach();
      found = { x: sp.x, y: sp.y };
    }
    b.x = found.x; b.y = found.y; b.vx = 0; b.vy = 0; b.airDir = 0; b.off.x = 0; b.off.y = 0;
    this.stats.respawns++;
    this.updateGrounded();
    this.emit('respawn', { x: b.x, y: b.y, fromX: fromX, fromY: fromY });
  };

  World.prototype.stepIntro = function (dt, input) {
    var I = this.def.intro;
    var b = this.body;
    this.introT += dt;
    var total = I.runTime + I.airTime;
    if (input.skip || input.jump || input.detach || (input.held && this.introT > 0.15)) this.introT = Math.max(this.introT, total);
    var t = this.introT;
    var px = b.x, py = b.y;
    if (t < I.runTime) {
      var u = t / I.runTime;
      b.x = this.spawn.x + (I.takeoffX - this.spawn.x) * (u * u);
      b.y = this.spawn.y;
    } else if (t < total) {
      var v = (t - I.runTime) / I.airTime;
      b.x = I.takeoffX + (I.landX - I.takeoffX) * v;
      b.y = this.spawn.y - 4 * I.apex * v * (1 - v);
      if (!this._introJumped) { this._introJumped = true; this.emit('jump', { x: b.x, y: b.y }); }
    } else {
      b.x = I.landX; b.y = this.spawn.y;
      this.state = 'play';
      b.vx = 0; b.vy = 0;
      this.updateGrounded();
      b.lastLand = this.time;
      this.emit('land', { x: b.x, y: b.y, v: 6 });
      this.emit('introEnd', {});
      return;
    }
    b.vx = (b.x - px) / dt; b.vy = (b.y - py) / dt;
    b.facing = 1;
  };

  World.prototype.decayOffsets = function (dt) {
    var k = Math.exp(-dt * 18);
    var b = this.body;
    if (b.pushing > 0) b.pushing = Math.max(0, b.pushing - dt);
    b.off.x *= k; b.off.y *= k;
    if (Math.abs(b.off.x) < 1e-3) b.off.x = 0;
    if (Math.abs(b.off.y) < 1e-3) b.off.y = 0;
    var ps = b.pieces;
    for (var i = 0; i < ps.length; i++) {
      ps[i].off.x *= k; ps[i].off.y *= k;
      if (Math.abs(ps[i].off.x) < 1e-3) ps[i].off.x = 0;
      if (Math.abs(ps[i].off.y) < 1e-3) ps[i].off.y = 0;
    }
    for (var j = 0; j < this.blocks.length; j++) {
      var B = this.blocks[j];
      B.off.x *= k; B.off.y *= k;
      if (Math.abs(B.off.x) < 1e-3) B.off.x = 0;
      if (Math.abs(B.off.y) < 1e-3) B.off.y = 0;
    }
  };

  World.prototype.drainEvents = function () {
    var e = this.events;
    this.events = [];
    return e;
  };

  var Engine = {
    CFG: CFG,
    World: World,
    parseLevel: parseLevel,
    contactOverlap: contactOverlap,
    nearContact: nearContact,
    shapeKey: shapeKey
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  root.BP = root.BP || {};
  root.BP.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
