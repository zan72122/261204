/*
 * ランダム操作のファズテスト：めちゃくちゃに操作しても
 *  - 体やブロックが壁・互いにめり込まない
 *  - 座標が NaN/Infinity にならない
 *  - 体の形がつながっている
 * ことを確かめる。拡張の新面では、でたらめなタップ（乗り移り）と乗り移りキーも混ぜて
 *  - ブロックの総マス数が変わらない（乗り移り・合体・はずしで増えたり減ったりしない）
 *  - 体にくっついているブロックは、すべて体と同じ色（違う色とは合体しない）
 *  - 意志（目）はいつもちょうど1つ（主人公の黄色は、体かブロックのどちらか1つだけ）
 * も確かめる。第4拡張（重さ）の面では、さらに
 *  - シーソーの傾きが範囲内（左右の座席は同じだけ逆に動く）で、座席が壁にめり込まない
 *  - スイッチの板は 0〜沈む深さの間、扉は「閉＝固いマス」と食い違わない
 *  - シーソー・風・扉だけで体の形が変わらない（形が変わるのは合体・はずし・乗り移り・やり直しのときだけ）
 *  - ブロックの総マス数が変わらない
 * も確かめる。第5拡張（絵の具の泉）の面では、さらに
 *  - 体・ブロックの色はいつも 黄・青・赤 のどれか。体にくっついているブロック、ブロックの部品も、みな同じ色（いつも単色）
 *  - 塗り替えだけで体の形やマス数が変わらない（形が変わるのは合体・はずし・乗り移り・やり直しのときだけ）
 *  - 意志（目）はいつもちょうど1つ
 * も確かめる。第6拡張（色のカーテン）の面では、さらに
 *  - 体もブロックも、自分と違う色のカーテンには決して重ならない（カーテンの中に挟まって動けなくならない。
 *    塗り替えはカーテンから出てから起きる）
 *  - カーテンに当たって跳ね返っても、体がくずれたり落ちてやり直しになったりしない
 *  - 色はいつも 黄・青・赤 のどれか、マス数・意志の数は変わらない（第5拡張と同じ）
 * も確かめる。実行: node block-puzzle/tests/fuzz.js [秒数] [シード数]
 */
'use strict';
var Engine = require('../js/engine.js');
var LEVELS = require('../js/levels.js');

var SECONDS = +process.argv[2] || 90;
var SEEDS = +process.argv[3] || 6;
var DT = 1 / 120;

function rng(seed) {
  var s = seed >>> 0;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function connected(rel) {
  var key = function (c) { return c[0] + ',' + c[1]; };
  var set = {};
  rel.forEach(function (c) { set[key(c)] = 1; });
  var seen = {}, stack = [rel[0]];
  seen[key(rel[0])] = 1;
  while (stack.length) {
    var c = stack.pop();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var k = (c[0] + d[0]) + ',' + (c[1] + d[1]);
      if (set[k] && !seen[k]) { seen[k] = 1; stack.push([c[0] + d[0], c[1] + d[1]]); }
    });
  }
  return Object.keys(seen).length === rel.length;
}

function totalCells(w) {
  var n = w.bodyRel().length;
  w.blocks.forEach(function (B) { n += B.cells.length; });
  return n;
}

var problems = 0;
LEVELS.forEach(function (def) {
  for (var seed = 1; seed <= SEEDS; seed++) {
    var r = rng(seed * 7919 + def.id);
    var w = new Engine.World(def);
    var dir = 0, held = false, hold = 0;
    var stats = { clears: 0 };
    var colorful = !!def.colors || !!def.paints;
    var painty = !!def.paints || !!def.curtains;
    var curtainy = !!def.curtains;
    var weighty = w.weightMode;
    var cells0 = totalCells(w);
    for (var i = 0; i < SECONDS / DT; i++) {
      if (hold <= 0) {
        var p = r();
        dir = p < 0.4 ? -1 : p < 0.8 ? 1 : 0;
        held = r() < 0.85;
        hold = 0.1 + r() * 1.2;
      }
      hold -= DT;
      var input = { dir: dir, held: held, jump: r() < 0.012, detach: r() < 0.004 };
      if (colorful) {
        // でたらめなタップ：半分は体のまわり、半分は画面のどこか
        if (r() < 0.01) {
          var near = r() < 0.5;
          input.tap = near ? { x: w.body.x + (r() * 6 - 2.5), y: w.body.y + (r() * 6 - 2.5) } : { x: r() * w.W, y: r() * w.H };
        }
        if (r() < 0.004) input.transfer = true;
      }
      var unbroken0 = w.panels.filter(function (P) { return !P.broken; }).length;
      var shape0 = (weighty || painty) ? Engine.shapeKey(w.bodyRel()) : null;
      var det0 = w.stats.detaches, resp0 = w.stats.respawns;
      w.step(DT, input);
      var evs = w.drainEvents();
      if (w.panels.length) {
        // 第3拡張の不変条件：パネルは型と同じ形のときだけ壊れる／壊れたパネルは面をやり直すまで戻らない／
        // 跳ね返りで体がくずれたり、落ちたりしない
        var key = Engine.shapeKey(w.bodyRel()), pmsg = null;
        evs.forEach(function (e) {
          if (e.type === 'panelBreak') {
            var P = w.panels.filter(function (q) { return q.id === e.id; })[0];
            if (!P || P.mold.key !== key) pmsg = 'WRONG-SHAPE BREAK panel ' + e.id + ' body ' + key;
          }
          // 跳ね返りだけで、ブロックがはずれたり（はずす操作なしに）、落ちてやり直しになったりしない
          if (e.type === 'panelBounce' && ((w.stats.detaches !== det0 && !input.detach) || w.stats.respawns !== resp0)) pmsg = 'BOUNCE BROKE THE BODY';
        });
        if (!w.finished && w.panels.filter(function (P) { return !P.broken; }).length > unbroken0) pmsg = 'PANEL RESTORED DURING PLAY';
        w.panels.forEach(function (P) {
          P.cells.forEach(function (c) { if ((w.grid[c[1] * w.W + c[0]] === 2) === P.broken) pmsg = 'PANEL GRID MISMATCH ' + P.id; });
        });
        if (pmsg) { console.log(pmsg + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2)); problems++; break; }
      }
      if (weighty && !w.finished) {
        var wmsg = null, Q = w.seesaw;
        if (Q) {
          if (!(Math.abs(Q.d) <= Q.range + 1e-9)) wmsg = 'SEESAW OUT OF RANGE d=' + Q.d;
          if (Q.left.off !== Q.d || Q.right.off !== -Q.d) wmsg = 'SEESAW SEATS NOT OPPOSITE ' + Q.left.off + ' ' + Q.right.off + ' d=' + Q.d;
        }
        w.platforms.forEach(function (P) {
          if (P.ignoreGrid) return;
          w.platAbs(P).forEach(function (c) {
            for (var gy = Math.floor(c[1] + 1e-6); gy < c[1] + 1 - 1e-6; gy++) {
              for (var gx = Math.floor(c[0] + 1e-6); gx < c[0] + 1 - 1e-6; gx++) if (w.solid(gx, gy)) wmsg = 'SEAT IN WALL ' + gx + ',' + gy;
            }
          });
        });
        if (w.sw && !(w.sw.plate.off >= -1e-9 && w.sw.plate.off <= w.sw.depth + 1e-9)) wmsg = 'PLATE OFF ' + w.sw.plate.off;
        w.gates.forEach(function (G) {
          G.cells.forEach(function (c) { if ((w.grid[c[1] * w.W + c[0]] === 3) !== G.solid) wmsg = 'GATE GRID MISMATCH'; });
        });
        if (totalCells(w) !== cells0) wmsg = 'CELL COUNT ' + totalCells(w) + ' != ' + cells0;
        var reshaped = evs.some(function (e) { return e.type === 'merge' || e.type === 'detach' || e.type === 'transfer' || e.type === 'respawn'; });
        if (!reshaped && Engine.shapeKey(w.bodyRel()) !== shape0) wmsg = 'SHAPE CHANGED WITHOUT MERGE/DETACH/TRANSFER';
        if (wmsg) { console.log(wmsg + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2)); problems++; break; }
      }
      if (painty && !w.finished) {
        var cmsg = null, OK = { yellow: 1, blue: 1, red: 1 };
        if (!OK[w.body.color]) cmsg = 'BAD BODY COLOR ' + w.body.color;
        w.blocks.forEach(function (B) {
          if (!OK[B.color]) cmsg = 'BAD BLOCK COLOR ' + B.color;
          (B.parts || []).forEach(function (pc) { if (pc.color !== B.color) cmsg = 'PART COLOR ' + pc.color + ' on ' + B.color + ' block'; });
        });
        var painted = evs.some(function (e) { return e.type === 'paint'; });
        var reshaped5 = evs.some(function (e) { return e.type === 'merge' || e.type === 'detach' || e.type === 'transfer' || e.type === 'respawn'; });
        if (painted && !reshaped5 && Engine.shapeKey(w.bodyRel()) !== shape0) cmsg = 'PAINT CHANGED THE SHAPE';
        if (totalCells(w) !== cells0) cmsg = 'CELL COUNT ' + totalCells(w) + ' != ' + cells0;
        if (cmsg) { console.log(cmsg + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2)); problems++; break; }
      }
      if (curtainy && !w.finished) {
        var kmsg = null;
        if (w.curtainConflict(w.bodyAbs(), w.body.color)) kmsg = 'BODY STUCK IN A ' + w.body.color + '-BLOCKING CURTAIN at ' + w.body.x.toFixed(2) + ',' + w.body.y.toFixed(2);
        w.blocks.forEach(function (B) { if (w.curtainConflict(w.blockAbs(B), B.color)) kmsg = 'BLOCK ' + B.letter + ' STUCK IN CURTAIN'; });
        evs.forEach(function (e) {
          if (e.type === 'curtainBump' && ((w.stats.detaches !== det0 && !input.detach) || w.stats.respawns !== resp0)) kmsg = 'CURTAIN BUMP BROKE THE BODY';
        });
        if (kmsg) { console.log(kmsg + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2)); problems++; break; }
      }
      if (w.finished) { stats.clears++; w.reset(); continue; }

      var b = w.body;
      if (!isFinite(b.x) || !isFinite(b.y)) { console.log('NaN body', def.id, seed, i); problems++; break; }
      var ba = w.bodyAbs();
      if (w.overlaps(ba, w.rectsForBody())) {
        console.log('OVERLAP body L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2), b.x, b.y);
        problems++; break;
      }
      if (!connected(w.bodyRel())) { console.log('DISCONNECTED L' + def.id); problems++; break; }
      var bad = false;
      for (var k = 0; k < w.blocks.length; k++) {
        var B = w.blocks[k];
        if (!isFinite(B.x) || !isFinite(B.y)) { bad = true; break; }
        if (w.overlaps(w.blockAbs(B), w.rectsForBlock(B, true))) {
          console.log('OVERLAP block ' + B.letter + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2), B.x, B.y, 'body', b.x, b.y);
          bad = true; break;
        }
      }
      if (bad) { problems++; break; }
      if (colorful) {
        var msg = null;
        if (totalCells(w) !== cells0) msg = 'CELL COUNT ' + totalCells(w) + ' != ' + cells0;
        b.pieces.forEach(function (pc) { if (pc.color !== b.color) msg = 'PIECE COLOR ' + pc.color + ' on ' + b.color + ' body'; });
        var heroes = (b.hero ? 1 : 0) + w.blocks.filter(function (B) { return B.hero; }).length +
          b.pieces.filter(function (pc) { return pc.hero; }).length +
          w.blocks.reduce(function (n, B) { return n + (B.parts || []).filter(function (pc) { return pc.hero; }).length; }, 0);
        if (heroes !== 1) msg = 'HERO COUNT ' + heroes;
        if (msg) { console.log(msg + ' L' + def.id + ' seed' + seed + ' t=' + w.time.toFixed(2)); problems++; break; }
      }
    }
    console.log('L' + def.id + ' seed' + seed + ': ok  (merges=' + w.stats.merges + ' detaches=' + w.stats.detaches + ' respawns=' + w.stats.respawns +
      (colorful ? ' transfers=' + w.stats.transfers + ' pushes=' + w.stats.pushes : '') +
      (w.panels.length ? ' breaks=' + w.stats.breaks + ' bounces=' + w.stats.bounces : '') +
      (weighty ? ' gates=' + w.stats.gates + (w.seesaw ? ' d=' + w.seesaw.d.toFixed(2) : '') : '') +
      (painty ? ' paints=' + w.stats.paints : '') +
      (curtainy ? ' passes=' + w.stats.curtainPasses + ' bumps=' + w.stats.curtainBumps + ' holds=' + w.stats.paintHolds : '') + ' clears=' + stats.clears + ')');
  }
});
console.log(problems === 0 ? '\nFUZZ OK' : '\n' + problems + ' PROBLEMS');
process.exit(problems === 0 ? 0 : 1);
