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
    MAX_SNAP: 0.8
  };
  CFG.JUMP_V = Math.sqrt(2 * CFG.G_UP * CFG.JUMP_HEIGHT);

  function approach(v, target, delta) {
    if (v < target) return Math.min(v + delta, target);
    if (v > target) return Math.max(v - delta, target);
    return v;
  }

  /* ---------- レベル解析 ---------- */
  // 記号: '#' 壁 / '.' 空 / 'P' 主人公 / 'G' 緑ゴール / 英小文字 ブロック（同じ文字は同じブロック）
  function parseLevel(def) {
    var rows = def.map;
    var H = rows.length, W = rows[0].length;
    var grid = new Uint8Array(W * H);
    var pieceCells = {};
    var spawn = null, goal = null;
    for (var y = 0; y < H; y++) {
      if (rows[y].length !== W) throw new Error('level ' + def.id + ': row ' + y + ' has width ' + rows[y].length + ' (expected ' + W + ')');
      for (var x = 0; x < W; x++) {
        var ch = rows[y][x];
        if (ch === '#') grid[y * W + x] = 1;
        else if (ch === 'P') spawn = { x: x, y: y };
        else if (ch === 'G') goal = { x: x, y: y };
        else if (ch >= 'a' && ch <= 'z') (pieceCells[ch] = pieceCells[ch] || []).push([x, y]);
        else if (ch !== '.') throw new Error('level ' + def.id + ': unknown char ' + ch);
      }
    }
    if (!spawn || !goal) throw new Error('level ' + def.id + ': needs P and G');
    var blocks = [];
    var id = 0;
    Object.keys(pieceCells).sort().forEach(function (k) {
      var cs = pieceCells[k];
      var minx = Infinity, miny = Infinity;
      cs.forEach(function (c) { minx = Math.min(minx, c[0]); miny = Math.min(miny, c[1]); });
      blocks.push({
        id: id++, letter: k,
        cells: cs.map(function (c) { return [c[0] - minx, c[1] - miny]; }),
        x: minx, y: miny
      });
    });
    return { W: W, H: H, grid: grid, blocks: blocks, spawn: spawn, goal: goal };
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

  function edgeConnected(relA, relB) {
    for (var i = 0; i < relA.length; i++) {
      for (var j = 0; j < relB.length; j++) {
        var d = Math.abs(relA[i][0] - relB[j][0]) + Math.abs(relA[i][1] - relB[j][1]);
        if (d === 1) return true;
      }
    }
    return false;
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
    this.blocks = L.blocks.map(function (b) {
      return {
        id: b.id, letter: b.letter, cells: b.cells, x: b.x, y: b.y, vy: 0,
        locked: false, armed: true, cooldownUntil: 0,
        home: { x: b.x, y: b.y }, off: { x: 0, y: 0 }, bornAt: -1
      };
    });
    this.body = {
      x: L.spawn.x, y: L.spawn.y, vx: 0, vy: 0,
      pieces: [], grounded: false, coyote: 0, jumpBuf: 0, airDir: 0,
      off: { x: 0, y: 0 }, facing: 1, lastLand: 0
    };
    this.time = 0;
    this.events = [];
    this.state = this.def.intro ? 'intro' : 'play';
    this.introT = 0;
    this.clearT = 0;
    this.finished = false;
    this._relCache = null;
    this.stats = { merges: 0, detaches: 0, respawns: 0, jumps: 0 };
    this.updateGrounded();
  };

  World.prototype.emit = function (type, data) {
    var e = data || {};
    e.type = type;
    e.t = this.time;
    this.events.push(e);
  };

  World.prototype.solid = function (c, r) {
    if (c < 0 || c >= this.W || r < 0) return true;
    if (r >= this.H) return false; // 下は奈落
    return this.grid[r * this.W + c] === 1;
  };

  World.prototype.bodyRel = function () {
    if (this._relCache) return this._relCache;
    var rel = [[0, 0]];
    var ps = this.body.pieces;
    for (var i = 0; i < ps.length; i++) for (var j = 0; j < ps[i].cells.length; j++) rel.push(ps[i].cells[j]);
    this._relCache = rel;
    return rel;
  };

  World.prototype.bodyAbs = function (x, y) {
    var b = this.body;
    return absCells(this.bodyRel(), x === undefined ? b.x : x, y === undefined ? b.y : y);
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
    return absCells(B.cells, x === undefined ? B.x : x, y === undefined ? B.y : y);
  };

  // 体から見た障害物（ブロックとゴール）
  World.prototype.rectsForBody = function (excludeBlock) {
    var out = [];
    for (var i = 0; i < this.blocks.length; i++) {
      var B = this.blocks[i];
      if (B === excludeBlock) continue;
      for (var j = 0; j < B.cells.length; j++) out.push([B.x + B.cells[j][0], B.y + B.cells[j][1], B]);
    }
    out.push([this.goal.x, this.goal.y, null]);
    return out;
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
    out.push([this.goal.x, this.goal.y, null]);
    return out;
  };

  // 軸方向の掃引：どこまで動けるか（符号付き）を返す
  World.prototype.sweep = function (cells, axis, d, rects, info) {
    if (d === 0) return 0;
    var s = d > 0 ? 1 : -1;
    var limit = Math.abs(d);
    var tileLimit = limit;
    var hit = null;
    var i, c, r, l, t;
    for (i = 0; i < cells.length; i++) {
      l = cells[i][0]; t = cells[i][1];
      if (axis === 0) {
        var r0 = Math.floor(t + E), r1 = Math.floor(t + 1 - E);
        if (s > 0) {
          var R = l + 1;
          c = Math.floor(R - E) + 1;
          while (c - R < tileLimit) {
            if (this.solidCol(c, r0, r1)) { tileLimit = Math.max(0, c - R); break; }
            c++;
          }
        } else {
          c = Math.floor(l + E) - 1;
          while (l - (c + 1) < tileLimit) {
            if (this.solidCol(c, r0, r1)) { tileLimit = Math.max(0, l - (c + 1)); break; }
            c--;
          }
        }
      } else {
        var c0 = Math.floor(l + E), c1 = Math.floor(l + 1 - E);
        if (s > 0) {
          var Bt = t + 1;
          r = Math.floor(Bt - E) + 1;
          while (r - Bt < tileLimit) {
            if (this.solidRow(r, c0, c1)) { tileLimit = Math.max(0, r - Bt); break; }
            r++;
          }
        } else {
          r = Math.floor(t + E) - 1;
          while (t - (r + 1) < tileLimit) {
            if (this.solidRow(r, c0, c1)) { tileLimit = Math.max(0, t - (r + 1)); break; }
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

  World.prototype.solidCol = function (c, r0, r1) {
    for (var r = r0; r <= r1; r++) if (this.solid(c, r)) return true;
    return false;
  };
  World.prototype.solidRow = function (r, c0, c1) {
    for (var c = c0; c <= c1; c++) if (this.solid(c, r)) return true;
    return false;
  };

  World.prototype.overlaps = function (cells, rects) {
    for (var i = 0; i < cells.length; i++) {
      var l = cells[i][0], t = cells[i][1];
      var c0 = Math.floor(l + E), c1 = Math.floor(l + 1 - E);
      var r0 = Math.floor(t + E), r1 = Math.floor(t + 1 - E);
      for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) if (this.solid(c, r)) return true;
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

    // 横移動の意図（指を離した空中では向きを保つ）
    var dir = input.dir || 0;
    if (input.held) { if (dir !== 0) b.airDir = dir; else b.airDir = 0; }
    else if (!b.grounded) dir = b.airDir;
    else { dir = 0; b.airDir = 0; }
    if (dir !== 0) b.facing = dir;

    var target = dir * CFG.MOVE_SPEED;
    var acc = b.grounded ? (dir !== 0 ? CFG.ACCEL_GROUND : CFG.DECEL_GROUND) : CFG.ACCEL_AIR;
    b.vx = approach(b.vx, target, acc * dt);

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

    this.moveBodyX(b.vx * dt, dir);
    this.moveBodyY(b.vy * dt);

    var was = b.grounded;
    var impact = b.vy;
    this.updateGrounded();
    if (b.grounded) {
      b.coyote = CFG.COYOTE;
      if (b.vy > 0) b.vy = 0;
      if (!was) { b.lastLand = this.time; this.emit('land', { x: b.x, y: b.y, v: impact }); }
    } else {
      b.coyote = Math.max(0, b.coyote - dt);
    }

    this.stepBlocks(dt);
    this.updateArming();
    this.checkMerges();
    this.checkGoal();
    this.checkPit();
    this.decayOffsets(dt);
  };

  World.prototype.moveBodyX = function (dx, dir) {
    if (dx === 0) return;
    var b = this.body;
    var s = dx > 0 ? 1 : -1;
    var rects = this.rectsForBody();
    var cells = this.bodyAbs();
    var allowed = this.sweep(cells, 0, dx, rects);

    // 段差の自動よじのぼり（高さ2以上の体・接地中・進行方向に入力あり）
    if (b.grounded && dir === s && this.bodyBounds().h >= 2) {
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
      if (dy < 0) this.emit('bonk', { x: b.x, y: b.y });
      b.vy = 0;
    }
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
      var sup = this.sweep(cells, 1, 0.02, rects);
      var supported = sup < 0.02 - E;
      if (supported && B.vy >= 0) { B.vy = 0; continue; }
      B.vy = Math.min(B.vy + CFG.BLOCK_G * dt, CFG.BLOCK_MAX_FALL);
      var dy = B.vy * dt;
      var a = this.sweep(cells, 1, dy, rects);
      B.y += a;
      if (Math.abs(a) < Math.abs(dy) - E) {
        if (dy > 0 && B.vy > 2.5) this.emit('blockLand', { x: B.x, y: B.y, v: B.vy, id: B.id });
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
        if (!B.armed || failed.indexOf(B) >= 0) continue;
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
      if (this.overlaps(absCells(union, px, py), rects)) continue;
      // 確定
      var off = { x: 0, y: 0 };
      if (c.mode === 'move') {
        b.off.x -= c.ex; b.off.y -= c.ey;
        b.x = px; b.y = py;
      } else {
        off = { x: c.ex, y: c.ey };
      }
      this.blocks.splice(this.blocks.indexOf(B), 1);
      b.pieces.push({ id: B.id, letter: B.letter, cells: c.nrel, off: off, home: B.home, at: this.time });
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
      x: b.x + minx, y: b.y + miny, vy: 0,
      locked: true, armed: false, cooldownUntil: this.time + CFG.DETACH_COOLDOWN,
      home: p.home, off: { x: p.off.x, y: p.off.y }, bornAt: -1
    };
    this.blocks.push(B);
    this.stats.detaches++;
    this.emit('detach', { x: B.x + 0.5, y: B.y + 0.5, id: B.id });
    this.updateGrounded();
    return true;
  };

  World.prototype.checkGoal = function () {
    var ov = contactOverlap(this.bodyAbs(), [[this.goal.x, this.goal.y]]);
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
    contactOverlap: contactOverlap
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  root.BP = root.BP || {};
  root.BP.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
