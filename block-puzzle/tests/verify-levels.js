/*
 * 全面の検証：模範解答の台本でクリアできること、近道（ズル）ではクリアできないことを確かめる。
 * 拡張の新面（第7〜10面）は、乗り移り（タップ）を使う模範解答と、乗り移りなしの近道のでたらめ探索も行う。
 * 第4拡張（重さ）の新面（第14〜18面）は、模範解答・重さが足りないと進めない台本に加えて、重りを抜いた面では
 * でたらめ操作で一度もクリアできないこと、クリアしたときは必ず重さが足りていたことを確かめる。
 * 第5拡張（絵の具の泉）の新面（第19〜34面）は、模範解答・近道の台本に加えて、泉を床に変えた面（＝色を塗れない）では
 * でたらめ操作で一度もクリアできないこと、脳死テスト（届くブロック全部と合体しながら一方向に進むだけ）では必ず詰まること、
 * 各面に、出てくる色すべての泉があること、ちょうど判定のゴールには条件どおりの体しか入れないことを確かめる。
 * 実行: node block-puzzle/tests/verify-levels.js
 */
'use strict';
var sim = require('./sim.js');
var LEVELS = require('../js/levels.js');

var R = function (t) { return { dir: 1, t: t }; };
var L = function (t) { return { dir: -1, t: t }; };
var W = function (t) { return { wait: t }; };
var J = function (dir) { return { jump: true, dir: dir || 0 }; };
var D = { detach: true };
var until = function (dir, fn, label, max) { return { dir: dir, until: fn, label: label, max: max || 12 }; };
var pieces = function (n) { return function (w) { return w.body.pieces.length >= n; }; };
// 拡張：乗り移り（X＝キーボードの乗り移り、T＝その位置をタップ）
var X = { transfer: true };
var T = function (x, y) { return { tap: [x, y] }; };
var canTransferTo = function (letter) { return function (w) { return w.transferTargets().some(function (B) { return B.letter === letter; }); }; };
var onLedge10 = function (w) { return w.body.y <= 9.01 && w.body.grounded; };
// 第4拡張：その位置に立っているか
var at = function (x0, x1, y) { return function (w) { return w.body.grounded && w.body.x >= x0 && w.body.x <= x1 && Math.abs(w.body.y - y) < 0.05; }; };

var cases = [
  // ---- 第1面 ----
  { level: 1, name: 'solution: hold left, then hold right', expect: true,
    script: [until(-1, pieces(4), 'collect 4'), L(0.5), R(6)] },
  { level: 1, name: 'only 3 blocks is not enough', expect: false,
    script: [until(-1, pieces(3), 'collect 3'), D, W(0.1), R(0.2), until(1, function (w) { return w.body.x > 13.9; }, 'reach right'), J(1), R(1.5), J(1), R(1.5)] },

  // ---- 第2面 ----
  { level: 2, name: 'solution: jump the step, get both, cross', expect: true,
    script: [R(0.3), J(1), R(8)] },
  { level: 2, name: 'hero alone falls into the gap (no shortcut)', expect: false,
    script: [R(0.3), J(1), R(8)], blockMerge: true, fill: '.' },
  { level: 2, name: 'only one block is not enough', expect: false,
    script: [R(0.3), J(1), until(1, pieces(1), 'get a'), D, W(0.05), L(0.25), J(-1), L(0.6), W(1.5), R(8)] },

  // ---- 第3面 ----
  { level: 3, name: 'solution: pull block, carry, detach as step, jump', expect: true,
    script: [until(1, pieces(1), 'pull'), J(1), until(1, function (w) { return w.body.x > 8.99; }, 'to wall'), W(0.2), D, W(0.15), J(1), R(3)] },
  { level: 3, name: 'cannot enter tunnel while carrying the block', expect: false,
    script: [until(1, pieces(1), 'pull'), J(1), until(1, function (w) { return w.body.x > 8.99; }, 'to wall'), J(1), R(1.5), J(1), R(1.5)] },
  { level: 3, name: 'hero alone cannot reach', expect: false,
    script: [L(0.5), R(0.2), J(1), R(2), J(1), R(2)], blockMerge: true },
  { level: 3, name: 'recover: detach far away, re-merge, retry', expect: true,
    script: [until(1, pieces(1), 'pull'), J(1), R(0.3), W(0.4), D, W(0.2), R(1.2),
      // 落ちたあとブロックに戻って横から合体し、壁際で外してからもう一度乗る
      L(0.1), W(1.2), until(-1, pieces(1), 're-merge'), until(1, function (w) { return w.body.x > 7.9; }, 'to wall'), W(0.3), D,
      W(0.3), L(0.4), W(1.2), J(1), R(0.5), W(1.0),
      until(0, function (w) { return w.body.grounded; }, 'land'), D, W(0.2), J(1), R(3)] },

  // ---- 第4面 ----
  { level: 4, name: 'solution: grow with left arm, hook, shed all', expect: true,
    script: [until(1, pieces(3), 'collect 3'), R(0.3), L(4), D, W(0.3), D, W(0.3), D, W(0.3), L(4)] },
  { level: 4, name: 'cannot enter tunnel without shedding', expect: false,
    script: [until(1, pieces(3), 'collect 3'), R(0.3), L(4), J(-1), L(2)] },

  // ---- 第5面 ----
  { level: 5, name: 'solution: pull two, tower under hole, jump through', expect: true,
    script: [until(1, pieces(1), 'pull a'), J(1), until(1, pieces(2), 'pull b'), J(1), R(2), D, W(0.2), D, W(0.2), J(1), R(4)] },
  { level: 5, name: 'one pedestal is not enough', expect: false,
    script: [until(1, pieces(1), 'pull a'), J(1), R(2.5), D, W(0.2), J(1), R(1.5), J(1), R(1.5)] },
  { level: 5, name: 'whole body cannot slip out of hole', expect: false,
    script: [until(1, pieces(1), 'pull a'), J(1), until(1, pieces(2), 'pull b'), J(1), R(2), J(1), R(2), J(-1), L(2)] },

  // ---- 第6面 ----
  { level: 6, name: 'solution: bridge, shed at bump, hop onto b, collect a, tower onto roof', expect: true,
    script: [until(-1, pieces(2), 'collect c,d'), L(0.3), R(4), D, W(0.25), D, W(0.25), J(1), R(0.25), W(1.2),
      until(-1, pieces(2), 'collect a'), L(3), D, W(0.3), D, W(0.3), L(5)] },
  { level: 6, name: 'alt path: one block as pedestal, jump onto roof', expect: true,
    script: [until(-1, pieces(2), 'collect c,d'), L(0.3), R(4), D, W(0.25), D, W(0.25), J(1), R(0.25), W(1.2),
      L(0.1), J(-1), L(1.5), W(0.5), D, W(0.3), J(-1), L(4)] },
  { level: 6, name: 'alt path: left-arm hook (land between bump and a)', expect: true,
    script: [until(-1, pieces(2), 'collect c,d'), L(0.3), R(4), D, W(0.25), D, W(0.25), J(0), W(0.32), R(0.14), { still: 1.0 },
      until(1, pieces(2), 'collect a,b'), R(0.4), L(4), D, W(0.3), D, W(0.3), L(5)] },
  { level: 6, name: 'wide body cannot pass the bump (no merge with a)', expect: false,
    script: [until(-1, pieces(2), 'collect c,d'), L(0.3), R(4), J(1), R(2)] },
  { level: 6, name: 'hero alone falls in tunnel gap', expect: false,
    script: [R(5)] },

  // ===== 拡張（BRIEF2）の新面 =====
  // ---- 第7面 ----
  { level: 7, name: 'solution: walk to blue, TAP it, walk right, jump onto the ledge', expect: true,
    script: [until(1, canTransferTo('b'), 'adjacent to b'), W(0.1), T(6.5, 11), W(0.2), R(1.5), J(1), W(1)],
    check: function (w) { return w.body.color === 'blue' && w.stats.transfers === 1; } },
  { level: 7, name: 'solution (PC key): transfer key instead of tap', expect: true,
    script: [R(0.5), W(0.2), X, R(2), J(1), W(1)] },
  { level: 7, name: 'tap on a far (not adjacent) block does nothing', expect: false,
    script: [T(6.5, 11), W(0.5), T(6.5, 12), W(0.5)],
    check: function (w) { return w.body.color === 'yellow' && w.stats.transfers === 0; } },
  { level: 7, name: 'tap on the wall / empty space does nothing', expect: false,
    script: [until(1, canTransferTo('b'), 'adjacent to b'), T(3, 14), W(0.2), T(10, 8), W(0.2)],
    check: function (w) { return w.body.color === 'yellow' && w.stats.transfers === 0; } },
  { level: 7, name: 'yellow alone cannot jump onto the ledge', expect: false,
    script: [R(0.3), J(1), R(1.5), W(0.5), J(1), R(2), J(1), R(2)] },
  { level: 7, name: 'yellow pushes blue to the ledge but cannot climb it', expect: false,
    script: [R(3), J(1), W(1), L(0.15), J(1), R(1)],
    check: function (w) { return w.stats.pushes > 0 && w.stats.merges === 0; } },
  { level: 7, name: 'transfer back: tap the yellow again and the eyes return', expect: false,
    script: [until(1, canTransferTo('b'), 'adjacent to b'), T(6.5, 11), W(0.3), T(5.5, 12.5), W(0.3)],
    check: function (w) { return w.body.color === 'yellow' && w.stats.transfers === 2 && w.blocks.length === 1 && w.blocks[0].letter === 'b'; } },

  // ---- 第8面 ----
  { level: 8, name: 'solution: tap blue, walk over the 3 blue in the trenches, jump the wall', expect: true,
    script: [R(0.2), W(0.1), X, R(5), W(0.3), J(1), R(1), W(1)],
    check: function (w) { return w.stats.merges === 3; } },
  { level: 8, name: 'alt order: push blue to the wall first, then transfer, collect, jump', expect: true,
    script: [R(6), W(0.2), X, until(-1, pieces(3), 'merge 3', 8), R(5), J(1), R(1), W(1)] },
  { level: 8, name: 'yellow never merges blue; will-less blues never merge each other', expect: false,
    script: [R(8), W(0.5)],
    check: function (w) { return w.stats.merges === 0 && w.blocks.length === 4 && w.body.pieces.length === 0; } },
  { level: 8, name: 'yellow pushes blue to the wall, stands on it, still too low', expect: false,
    script: [R(6), L(0.3), J(1), R(0.5), W(0.5), J(1), R(1)] },

  // ---- 第9面 ----
  { level: 9, name: 'solution: tap blue in the alcove, push yellow out, tap back, climb blue, jump to ledge', expect: true,
    script: [R(4), W(0.2), X, L(0.5), W(0.3), X, W(0.2), J(1), R(0.4), W(0.6), J(1), R(3)],
    check: function (w) { return w.body.color === 'yellow' && w.stats.transfers === 2; } },
  { level: 9, name: 'yellow cannot use the blue while it sits in the alcove', expect: false,
    script: [R(4), J(1), R(1), W(0.5), J(1), R(2)] },
  { level: 9, name: 'blue body climbing on the yellow is not enough (must return)', expect: false,
    script: [R(4), W(0.2), X, L(0.5), W(0.3), J(-1), L(0.2), W(0.8), J(1), R(2), J(1), R(3)] },

  // ---- 第10面 ----
  { level: 10, name: 'solution: push blue to the step, climb, tap blue, merge 2, jump the wall', expect: true,
    script: [R(2.5), L(0.15), J(1), W(0.5), J(1), until(1, onLedge10, 'on ledge', 3), until(1, canTransferTo('b'), 'adjacent to b', 4), X,
      until(-1, pieces(2), 'merge d,e', 4), R(4), J(1), W(1)],
    check: function (w) { return w.stats.merges === 2 && w.stats.pushes > 0; } },
  { level: 10, name: 'solution by touch taps (tap b on the ledge)', expect: true,
    script: [R(2.5), L(0.15), J(1), W(0.5), J(1), until(1, onLedge10, 'on ledge', 3), until(1, canTransferTo('b'), 'adjacent to b', 4), W(0.1),
      function (w) { var B = w.blocks.filter(function (q) { return q.letter === 'b'; })[0]; return T(B.x + 0.5, B.y + 0.5); },
      until(-1, pieces(2), 'merge d,e', 4), R(4), J(1), W(1)] },
  { level: 10, name: 'yellow alone cannot reach the ledge', expect: false,
    script: [R(3), J(1), R(1), J(1), R(1)] },
  { level: 10, name: 'yellow pushes the blue b to the wall and jumps from it: too low', expect: false,
    script: [R(2.5), L(0.15), J(1), W(0.5), J(1), until(1, onLedge10, 'on ledge', 3), R(4), L(0.15), J(1), R(0.5), W(0.4), J(1), R(1)] },

  // ===== 第3拡張（BRIEF3）：型が合うと壁パネルが壊れる =====
  // ---- 第11面 かたち（型＝横3） ----
  { level: 11, name: 'solution: right (bounced as 1x2), back left for b, right as 1x3 -> panel breaks', expect: true,
    script: [R(3), W(0.3), until(-1, pieces(2), 'get b'), R(4), W(0.5)],
    check: function (w) { return w.stats.breaks === 1 && w.stats.bounces >= 1 && broken(w, '1'); } },
  { level: 11, name: 'alt order: left first for b, then right (no bounce needed)', expect: true,
    script: [L(1.5), R(5), W(0.5)],
    check: function (w) { return w.stats.breaks === 1 && w.stats.bounces === 0; } },
  { level: 11, name: 'wrong shape (1x2) only bounces: panel stays, no progress', expect: false,
    script: [R(6), W(0.5)],
    check: function (w) { return w.stats.breaks === 0 && w.stats.bounces >= 2 && !broken(w, '1') && w.body.x < 15; } },
  { level: 11, name: '1x3 then detach one (1x2): bounces again, panel stays', expect: false,
    script: [until(1, pieces(1), 'get a'), until(-1, pieces(2), 'get b'), D, W(0.2), R(6), W(0.8)],
    check: function (w) { return w.stats.breaks === 0 && w.stats.bounces >= 1 && !broken(w, '1'); } },
  { level: 11, name: 'holding into the panel 15s: bounces stay bounded, never fall or lose shape', expect: false,
    script: [R(15), W(0.8)],
    check: function (w) {
      return w.stats.breaks === 0 && w.stats.respawns === 0 && w.stats.detaches === 0 && w.body.pieces.length === 1 &&
        w.body.grounded && w.stats.bounces >= 10 && w.stats.bounces <= 15 / 0.6 + 2 && w.body.x > 11;
    } },
  { level: 11, name: 'jumping into the panel again and again: still nothing breaks', expect: false,
    script: [R(2.2), J(1), R(0.6), J(1), R(0.6), J(1), R(0.6), J(1), R(0.6), W(0.5)],
    check: function (w) { return w.stats.breaks === 0 && w.stats.respawns === 0 && w.body.pieces.length === 1 && w.body.grounded; } },
  { level: 11, name: 'a broken panel stays broken; restarting the level restores it', expect: false,
    script: [L(1.5), until(1, function (w) { return w.stats.breaks > 0; }, 'break', 6), L(1.5), W(0.5)],
    check: function (w) {
      var stays = broken(w, '1') && w.grid[12 * w.W + 15] === 0;
      w.reset();
      return stays && !broken(w, '1') && w.grid[12 * w.W + 15] === 2 && w.stats.breaks === 0;
    } },

  // ---- 第12面 つくる（型＝縦3） ----
  { level: 12, name: 'solution: walk to blue, tap it, walk right over the 2 blue in the trenches -> 3 tall -> break', expect: true,
    script: [until(1, canTransferTo('b'), 'adjacent to b', 3), W(0.1),
      function (w) { var B = w.blocks.filter(function (q) { return q.letter === 'b'; })[0]; return T(B.x + 0.5, B.y + 0.5); },
      W(0.2), R(5), W(0.5)],
    check: function (w) { return w.body.color === 'blue' && w.stats.merges === 2 && w.stats.breaks === 1; } },
  { level: 12, name: 'alt: yellow pushes blue to the panel, transfer, go back for the blues, right', expect: true,
    script: [R(5), W(0.2), X, until(-1, pieces(2), 'c,d', 8), R(5), W(0.5)],
    check: function (w) { return w.stats.pushes > 0 && w.stats.breaks === 1; } },
  { level: 12, name: 'yellow alone (1x1): pushes blue to the panel, climbs it, only bounces', expect: false,
    script: [R(6), L(0.15), J(1), R(1), W(0.3), R(2), W(0.8)],
    check: function (w) { return w.stats.breaks === 0 && w.stats.bounces >= 1 && !broken(w, '1'); } },
  { level: 12, name: 'blue with only one trench block (1x2 tall) only bounces', expect: false,
    script: [until(1, canTransferTo('b'), 'adjacent to b', 3), X, until(1, pieces(1), 'c', 3), W(0.3), J(1), R(0.5), W(0.6), R(4)],
    check: function (w) { return w.stats.breaks === 0 && w.stats.bounces >= 1 && w.body.pieces.length === 1; } },

  // ---- 第13面 ふたつ（型＝横2 と 縦3。それぞれのパネルは自分の型でしか壊れない） ----
  { level: 13, name: 'solution: yellow 1x2 breaks panel 1, push blue to panel 2, tap, collect 2 blue, 3 tall breaks panel 2', expect: true,
    script: [R(4), until(1, canTransferTo('b'), 'adjacent to b', 6), W(0.2), X, until(-1, pieces(2), 'd,c', 8), R(5), W(0.5)],
    check: function (w) { return w.stats.breaks === 2 && broken(w, '1') && broken(w, '2') && w.body.color === 'blue'; } },
  { level: 13, name: 'yellow 1x2 breaks only panel 1; panel 2 bounces it', expect: false,
    script: [R(10), L(0.15), J(1), R(1), W(0.3), R(2), W(0.8)],
    check: function (w) { return w.stats.breaks === 1 && broken(w, '1') && !broken(w, '2') && w.stats.bounces >= 1; } },
  { level: 13, name: 'yellow 1x1 (a detached) only bounces at panel 1', expect: false,
    script: [until(1, pieces(1), 'get a', 3), D, W(0.2), J(1), R(0.4), W(0.6), R(3)],
    check: function (w) { return w.stats.breaks === 0 && !broken(w, '1') && w.stats.bounces >= 1; } },

  // ---- 第14面 シーソー（重さ＝マス数。重い側が下がる。右の座席は地面についている） ----
  { level: 14, name: 'solution: push blue (2) onto the left seat, hop to the fulcrum, hop onto the raised right seat, chimney', expect: true,
    script: [R(3), W(2.2), J(1), until(1, at(9.6, 10.4, 10), 'on fulcrum', 2), W(0.1), J(1), until(1, at(10.5, 16, 8), 'on raised seat', 2),
      until(1, function (w) { return w.body.x >= 15.99; }, 'chimney', 3), J(1), R(1.5)],
    check: function (w) { return w.seesaw.d > 1.99 && w.seesaw.wl === 2; } },
  { level: 14, name: 'simple taps: right, jump, right, jump, right, jump', expect: true,
    script: [R(3), W(2.2), J(1), R(0.6), W(0.3), J(1), R(2), J(1), R(1.5)] },
  { level: 14, name: 'hero alone on the right seat: it stays on the ground (right is heavier), chimney too high', expect: false,
    script: [J(1), R(0.4), W(0.5), R(4), W(2), J(0), W(0.3), R(1), J(1), R(1)],
    check: function (w) { return Math.abs(w.seesaw.d) < 1e-6; } },
  { level: 14, name: 'pushing blue onto the left seat tilts it down, slowly (still moving 1s after it starts), then all the way (2)', expect: false,
    script: [until(1, function (w) { return w.seesaw.d > 0.001; }, 'starts tilting', 4), W(1.0),
      function (w) { w._mid = w.seesaw.d; return W(2.5); }],
    check: function (w) { return w._mid > 0.1 && w._mid < 1.9 && w.seesaw.d > 1.999 && w.seesaw.wl >= 2; } },

  // ---- 第15面 おもり（重さスイッチ：重さ2で扉が開く） ----
  { level: 15, name: 'solution: stand on the plate, detach 2 (weights stay), hero walks through the open door', expect: true,
    script: [until(1, function (w) { return w.body.x >= 8.3; }, 'on plate', 3), W(0.5), D, W(0.2), D, W(0.2), R(4)],
    check: function (w) { return w.sw.active && w.sw.weight === 2 && w.stats.gates === 1; } },
  { level: 15, name: 'whole body opens the door, but it closes when the body steps off', expect: false,
    script: [until(1, function (w) { return w.body.x >= 8.3; }, 'on plate', 3), W(0.8), R(4)],
    check: function (w) { return w.stats.gates === 1 && w.gates[0].solid && !w.sw.active; } },
  { level: 15, name: 'leaving only 1 is not enough (plate half down, door stays shut)', expect: false,
    script: [until(1, function (w) { return w.body.x >= 8.3; }, 'on plate', 3), W(0.5), D, W(0.2), R(4)],
    check: function (w) { return w.sw.weight === 1 && w.gates[0].solid && Math.abs(w.sw.plate.off - w.sw.depth / 2) < 1e-6; } },
  { level: 15, name: 'hero alone on the plate (1 of 2): sinks halfway, door shut', expect: false,
    script: [W(0.1), D, W(0.1), D, W(0.1), R(1.0), W(1.0), function (w) { w._half = w.sw.plate.off; return R(4); }],
    check: function (w) { return w.stats.gates === 0 && Math.abs(w._half - w.sw.depth / 2) < 1e-6; } },

  // ---- 第16面 かぜ（重さ3より軽いと流される） ----
  { level: 16, name: 'solution: walk right; the wind blows b to us; with 3 we walk through', expect: true,
    script: [R(1), W(0.2), R(12)], check: function (w) { return w.bodyRel().length === 3; } },
  { level: 16, name: 'without b (weight 2) the wind pushes us back', expect: false, mapEdit: { b: '.' },
    script: [R(14)], check: function (w) { return w.body.x < 7.5; } },

  // ---- 第17面 のこす（重さスイッチ3＋乗り移り＋型） ----
  { level: 17, name: 'solution: yellow 3 stops on the plate (blue blocks), tap blue, blue hops the bump, door, panel', expect: true,
    script: [R(2), W(1.0), X, W(0.2), J(1), R(0.5), W(0.4), R(6)],
    check: function (w) { return w.body.color === 'blue' && w.sw.weight === 3 && w.stats.breaks === 1; } },
  { level: 17, name: 'yellow 3 jumps over blue: nothing on the plate, door stays shut', expect: false,
    script: [R(2), W(0.3), J(1), R(0.6), W(0.5), R(4)], check: function (w) { return w.body.x > 9 && w.gates[0].solid && !w.sw.active && w.sw.weight === 0; } },

  // ---- 第18面 ぜんぶ（風・重さスイッチ・シーソー） ----
  { level: 18, name: 'solution A (lift): wind blows us to yellow 2, leave it on the plate, wait on the right seat, blue drops on the left, ride up', expect: true,
    script: [L(2.5), until(1, function (w) { return w.body.x >= 7.2; }, 'to plate', 3), W(0.3), D, W(0.3),
      until(1, function (w) { return w.body.x >= 15.9; }, 'left seat end', 4), J(1), R(0.6), until(1, function (w) { return w.body.x >= 21.99; }, 'chimney', 3),
      until(0, function (w) { return w.seesaw.d > 1.99; }, 'lifted', 10), J(0), W(0.3), L(2)],
    check: function (w) { return w.seesaw.wl === 2 && w.sw.active; } },
  { level: 18, name: 'solution B (late): wait for blue to drop first, then hop onto the raised right seat', expect: true,
    script: [L(2.5), until(1, function (w) { return w.body.x >= 7.2; }, 'to plate', 3), W(0.3), D, W(0.3), R(0.4),
      until(0, function (w) { return w.seesaw.d > 1.99; }, 'blue dropped', 12), R(0.9), J(1), R(0.3), until(1, at(16.6, 17.4, 9), 'on fulcrum', 3),
      W(0.1), J(1), until(1, at(17.5, 22, 7), 'on raised seat', 2), until(1, function (w) { return w.body.x >= 21.99; }, 'chimney', 3), J(0), W(0.3), L(2)] },
  { level: 18, name: 'hero alone cannot cross the wind to the plate', expect: false,
    script: [L(3), D, L(3)], mapEdit: { a: '.' }, check: function (w) { return !w.sw.active && w.gates[0].solid; } },

  // ===== 第5拡張（絵の具の泉）：第19〜34面 =====
  // ---- 第19面 いずみ（はじめての泉） ----
  { level: 19, name: 'solution: left onto the blue fountain, then right: blue 3 breaks the panel', expect: true,
    script: [L(1.0), R(5)], check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3 && w.stats.paints >= 1; } },
  { level: 19, name: 'yellow walks right: pushes the blue blocks, the panel stays', expect: false,
    script: [R(8)], check: function (w) { return w.body.color === 'yellow' && w.stats.breaks === 0; } },
  // ---- 第20面 いったりきたり（塗り戻し） ----
  { level: 20, name: 'solution: blue 2 breaks panel 1, the yellow fountain paints back, yellow 4 breaks panel 2', expect: true,
    script: [L(1.0), R(8)], check: function (w) { return w.body.color === 'yellow' && w.bodyRel().length === 4 && w.stats.breaks === 2; } },
  // ---- 第21面 あか（赤の泉） ----
  { level: 21, name: 'solution: up to the red fountain, back for the red 2 in the groove, red 3 breaks the panel', expect: true,
    script: [R(1.0), J(1), R(1.0), until(-1, pieces(1), 'red 2'), W(0.2), J(-1), L(3)], check: function (w) { return w.body.color === 'red' && w.bodyRel().length === 3; } },
  { level: 21, name: 'yellow walks left over the red groove: no merge', expect: false,
    script: [L(6)], check: function (w) { return w.body.color === 'yellow' && w.body.pieces.length === 0; } },
  // ---- 第22面 あしば（はずす＋色） ----
  { level: 22, name: 'solution: merge yellow, detach it as a step, up to the blue fountain, blue 3', expect: true,
    script: [until(-1, pieces(1), 'yellow 2'), L(0.8), D, W(0.1), J(-1), L(0.3), W(0.25), J(-1), L(0.6), W(0.3), R(0.6), W(0.4), R(5)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3; } },
  // ---- 第23面 のりかえ（乗り移り＋色・貪欲の罠） ----
  { level: 23, name: 'solution: paint blue, then tap the yellow 3 next to us and take it over', expect: true,
    script: [L(0.6), R(1.2), until(1, canTransferTo('a'), 'next to a'), X, W(0.2), R(4)], check: function (w) { return w.body.color === 'yellow' && w.bodyRel().length === 3 && w.stats.transfers === 1; } },
  { level: 23, name: 'greedy: yellow touches the yellow 3 and grows to 4: the panel refuses', expect: false,
    script: [R(8)], check: function (w) { return w.bodyRel().length === 4 && w.stats.breaks === 0 && w.stats.bounces > 0; } },
  // ---- 第24面 かりる（スイッチ＋色・資源ぴったり） ----
  { level: 24, name: 'solution: push red 1 onto the plate, paint red past the door, red 3', expect: true,
    script: [R(0.1), J(1), R(0.3), W(0.6), until(1, pieces(1), 'yellow 2'), W(0.2), L(3.5), R(5)], check: function (w) { return w.body.color === 'red' && w.sw.active && w.bodyRel().length === 3; } },
  // ---- 第25面 てのかたち（型＋色・T字） ----
  { level: 25, name: 'solution: collect yellow and blues, repaint, the T breaks the panel', expect: true,
    script: [R(1.2), W(0.3), R(2.5), W(0.3), L(4), R(5)], check: function (w) { return w.bodyRel().length === 4 && w.stats.breaks === 1; } },
  // ---- 第26面 ほそみち（風＋色・細い通路） ----
  { level: 26, name: 'solution: stay small through the gap, then blue 3 walks against the wind', expect: true,
    script: [until(1, function (w) { return w.body.x >= 4.0; }, 'x4'), J(1), R(1.2), until(1, function (w) { return w.body.x >= 12.5; }, 'through the gap'), R(0.6), W(0.3), R(1.0), W(0.4), R(5)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3; } },
  { level: 26, name: 'merging the yellow before the gap: yellow 2 cannot get through', expect: false,
    script: [R(2), J(1), R(1.5), J(1), R(3)], check: function (w) { return w.bodyRel().length === 2 && w.body.x < 12; } },
  // ---- 第27面 ちょうど（重さ＋色・ちょうど判定） ----
  { level: 27, name: 'solution: red 4, drop the front one on the plate, red 3 exactly at the goal', expect: true,
    script: [until(1, pieces(1), 'yellow 2'), L(0.6), W(0.4), R(0.3), until(1, pieces(3), 'red 4'), until(1, function (w) { return w.body.x >= 9.6; }, 'on plate'), D, W(0.3), J(1), R(4)],
    check: function (w) { return w.body.color === 'red' && w.bodyRel().length === 3 && w.sw.active; } },
  { level: 27, name: 'red 4 on the plate cannot pass: too big for the goal', expect: false,
    script: [until(1, pieces(1), 'yellow 2'), L(0.6), W(0.4), R(0.3), until(1, pieces(3), 'red 4'), R(6)], check: function (w) { return w.bodyRel().length === 4; } },
  // ---- 第28面 かぜのたに（風＋色・貪欲の罠） ----
  { level: 28, name: 'solution: blue 2 against the headwind, jump over blue, the tailwind carries 2 across', expect: true,
    script: [until(1, function (w) { return w.body.x >= 10.0; }, 'x10'), J(1), R(0.5), W(0.6), until(1, function (w) { return w.body.x >= 17.3; }, 'edge'), J(1), R(2)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 2; } },
  { level: 28, name: 'greedy: blue grabs the one in the dip (3, still 2 wide): too heavy for the tailwind, falls into the valley', expect: false,
    script: [R(3), J(1), R(3)], check: function (w) { return w.bodyRel().length === 3 && w.stats.respawns >= 1; } },
  { level: 28, name: 'greedy blue 3 jumping from the edge also falls (the dip one hangs below: 2 wide, no reach from width)', expect: false,
    script: [until(1, pieces(2), 'blue 3'), R(0.4), J(1), until(1, function (w) { return w.body.x >= 17.6; }, 'edge'), J(1), R(3)],
    check: function (w) { return w.bodyRel().length === 3 && w.stats.respawns >= 1; } },
  // ---- 第29面 おしこむ（押して塗る＋色・順序） ----
  { level: 29, name: 'solution: push blue into the yellow fountain, merge, push the other blue as a step, blue 3', expect: true,
    script: [until(1, pieces(2), 'yellow 3'), W(0.2), L(4), W(0.3), J(-1), L(0.4), W(0.5), J(-1), L(1.5)], check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3; } },
  // ---- 第30面 ふたり（スイッチ＋乗り移り＋色・資源ぴったり） ----
  { level: 30, name: 'solution: yellow 2 on the plate, take over red 2, up the step, blue fountain, blue 3', expect: true,
    script: [until(1, pieces(1), 'yellow 2'), until(1, function (w) { return w.sw.active; }, 'plate'), W(0.3), X, W(0.2), J(1), R(0.4), W(0.3), R(4)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3 && w.sw.active; } },
  // ---- 第31面 はこぶ（足場＋色・順序） ----
  { level: 31, name: 'solution: push blue onto the red fountain (a red step), paint blue, climb, blue 4', expect: true,
    script: [until(1, pieces(1), 'yellow 2'), until(1, function (w) { return w.blocks.some(function (B) { return B.letter === 's' && B.x >= 14.99; }); }, 'step on R'), L(3), W(0.3), R(1.2),
      until(1, function (w) { return w.body.x >= 12.6; }, 'x12.6'), J(1), R(4)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 4; } },
  // ---- 第32面 あかの３つ（総合：複合ゴール＝赤・3つ） ----
  { level: 32, name: 'solution: blue 4 breaks the panel and walks the wind, paint red, take red, drop 2, red 3 exactly', expect: true,
    script: [until(1, pieces(3), 'blue 4'), W(0.2), J(1), R(1), R(1), until(1, pieces(4), 'red 5'), W(0.2), D, W(0.3), D, W(0.3), R(2)],
    check: function (w) { return w.body.color === 'red' && w.bodyRel().length === 3; } },
  { level: 32, name: 'red 5 at the goal is refused (bounced back)', expect: false,
    script: [until(1, pieces(3), 'blue 4'), W(0.2), J(1), R(1), R(1), until(1, pieces(4), 'red 5'), R(4)],
    check: function (w) { return w.bodyRel().length === 5 && w._refusing; } },
  // ---- 第33面 あおの２つ（総合：はかり＝シーソー、複合ゴール＝青・2つ） ----
  { level: 33, name: 'solution: red 3 rides the wind onto the scale (3+2>4, it sinks), take over blue 2, jump the extra blue', expect: true,
    script: [W(0.3), until(-1, function (w) { return w.body.color === 'red'; }, 'red'), until(1, pieces(2), 'red 3'), R(0.2), J(1), R(1.5),
      until(0, function (w) { return w.seesaw.d < -0.99; }, 'sunk', 6), W(0.2), X, W(0.2), until(1, function (w) { return w.body.x >= 22; }, 'tunnel'), J(1), R(0.7), { still: 0.4 }, R(2)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 2 && w.seesaw.wr >= 3; } },
  { level: 33, name: 'no paint: yellow 2 + blue 2 = 4 only balances the red 4; the scale stays at the middle', expect: false,
    script: [R(0.4), J(1), R(1.5), W(2.5), X, W(0.3), R(3)],
    check: function (w) { return Math.abs(w.seesaw.d) < 0.01 && w.body.color === 'blue'; } },
  // ---- 第34面 さいごのかたち（総合：5つ全部、複合ゴール＝青・3つ・形） ----
  { level: 34, name: 'solution: red 3 to the plate by the wind, blue drops through the hole, blue 2, jump the extra, groove makes the shape', expect: true,
    script: [W(0.3), until(-1, function (w) { return w.body.color === 'red'; }, 'red'), until(1, pieces(2), 'red 3'), R(0.2), J(1), R(0.4), until(0, function (w) { return w.transferTargets().length > 0; }, 'over blue', 4), X, W(0.2),
      R(0.5), W(0.6), until(0, function (w) { return w.sw.active; }, 'plate', 6), until(1, pieces(1), 'blue 2', 6), until(1, function (w) { return w.body.x >= 19.3; }, 'x19.3'), J(1), R(0.85), { still: 0.4 },
      until(1, pieces(2), 'shape', 3), W(0.2), J(1), R(0.5), { still: 0.4 }, until(1, function (w) { return w.stats.breaks > 0; }, 'panel', 3), W(0.3),
      until(1, function (w) { return w.body.x >= 28.2; }, 'x28.2', 2), J(1), R(0.4), { still: 0.5 }, R(1)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3 && w.sw.active && w.stats.breaks === 1; } },
  { level: 34, name: 'greedy: blue grabs the extra one (straight 3) and then 4: the panel refuses', expect: false,
    script: [W(0.3), until(-1, function (w) { return w.body.color === 'red'; }, 'red'), until(1, pieces(2), 'red 3'), R(0.2), J(1), R(0.4), until(0, function (w) { return w.transferTargets().length > 0; }, 'over blue', 4), X, W(0.2),
      R(0.5), W(0.6), until(0, function (w) { return w.sw.active; }, 'plate', 6), R(8)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length >= 3 && w.stats.breaks === 0; } }
];
function broken(w, id) { return w.panels.some(function (P) { return P.id === id && P.broken; }); }

var failures = 0;
cases.forEach(function (c) {
  var def = LEVELS[c.level - 1];
  if (c.blockMerge) {
    // 合体させない比較実験用：ブロックを取り除く
    def = JSON.parse(JSON.stringify(def));
    def.map = def.map.map(function (row) { return row.replace(/[a-z]/g, function (ch) { return '.'; }); });
    // 溝・穴が空にならないよう、元ブロックの位置は壁で埋める
    var orig = LEVELS[c.level - 1].map;
    def.map = def.map.map(function (row, y) {
      return row.split('').map(function (ch, x) {
        var o = orig[y][x];
        return (o >= 'a' && o <= 'z') ? (c.fill || '#') : ch;
      }).join('');
    });
  }
  if (c.mapEdit) {
    // 比較実験用：指定の文字を置きかえる（例：おもりのブロックを取り除く）
    def = JSON.parse(JSON.stringify(def));
    def.map = def.map.map(function (row) { return row.split('').map(function (ch) { return c.mapEdit[ch] !== undefined ? c.mapEdit[ch] : ch; }).join(''); });
  }
  var res = sim.run(def, c.script);
  var ok = res.cleared === c.expect && (!c.check || !!c.check(res.world));
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + '  L' + c.level + '  ' + c.name + '  (cleared=' + res.cleared + ', t=' + res.time.toFixed(1) + 's, merges=' + res.world.stats.merges + ', detaches=' + res.world.stats.detaches + ', respawns=' + res.world.stats.respawns + ')');
  if (res.log.length) console.log('      ' + res.log.join('; '));
  if (!ok || process.env.VERBOSE) console.log('      ' + sim.snapshot(res.world).split('\n').join('\n      '));
});
// ===== 拡張の新面：でたらめ操作で近道がないか（乗り移りなし／回数制限） =====
// 乗り移りを使わなければ、どの新面もクリアできない。第9面は乗り移り1回（戻らない）でもクリアできない。
(function () {
  var Engine = require('../js/engine.js');
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function search(level, maxTransfers, seeds) {
    var def = LEVELS[level - 1], clears = 0, DT = 1 / 120;
    for (var seed = 1; seed <= seeds; seed++) {
      var r = rng(seed * 104729 + level), w = new Engine.World(def);
      var dir = 0, held = false, hold = 0;
      for (var i = 0; i < 40 / DT; i++) {
        if (hold <= 0) { var p = r(); dir = p < 0.4 ? -1 : p < 0.85 ? 1 : 0; held = r() < 0.9; hold = 0.1 + r() * 1.5; }
        hold -= DT;
        var canT = w.stats.transfers < maxTransfers;
        w.step(DT, { dir: dir, held: held, jump: r() < 0.02, detach: r() < 0.003, transfer: canT && r() < 0.01 });
        w.drainEvents();
        if (w.state === 'clear') { clears++; break; }
      }
    }
    return clears;
  }
  [[7, 0], [8, 0], [9, 0], [9, 1], [10, 0], [12, 0], [13, 0]].forEach(function (q) {
    var n = search(q[0], q[1], 200);
    var ok = n === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + q[0] + '  random play with at most ' + q[1] + ' transfer(s) never clears  (200 runs x 40s, clears=' + n + ')');
  });
})();

// ===== 第3拡張：でたらめ操作（乗り移り・はずしも込み）で、型と違う形のままパネルが壊れることは一度もない =====
(function () {
  var Engine = require('../js/engine.js');
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  [11, 12, 13].forEach(function (level) {
    var def = LEVELS[level - 1], DT = 1 / 120, breaks = 0, wrong = 0, bounces = 0, clears = 0, bad = [];
    for (var seed = 1; seed <= 150; seed++) {
      var r = rng(seed * 15485863 + level), w = new Engine.World(def);
      var dir = 0, held = false, hold = 0;
      for (var i = 0; i < 40 / DT; i++) {
        if (hold <= 0) { var p = r(); dir = p < 0.4 ? -1 : p < 0.85 ? 1 : 0; held = r() < 0.9; hold = 0.1 + r() * 1.5; }
        hold -= DT;
        var before = w.panels.filter(function (P) { return !P.broken; }).length;
        w.step(DT, { dir: dir, held: held, jump: r() < 0.02, detach: r() < 0.004, transfer: r() < 0.01 });
        var key = Engine.shapeKey(w.bodyRel());
        w.drainEvents().forEach(function (e) {
          if (e.type === 'panelBounce') bounces++;
          if (e.type !== 'panelBreak') return;
          breaks++;
          var P = w.panels.filter(function (q) { return q.id === e.id; })[0];
          if (P.mold.key !== key) { wrong++; bad.push('seed' + seed); }
        });
        if (w.panels.filter(function (P) { return !P.broken; }).length > before) { wrong++; bad.push('restored?' + seed); }
        if (w.state === 'clear') { clears++; break; }
      }
    }
    var ok = wrong === 0 && breaks > 0 && bounces > 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + level + '  random play: every panel break had the matching shape  (150 runs x 40s, breaks=' + breaks +
      ', wrong-shape breaks=' + wrong + ', bounces=' + bounces + ', clears=' + clears + ')' + (bad.length ? ' ' + bad.slice(0, 5).join(',') : ''));
  });
})();

// ===== 第4拡張：でたらめ操作で、重さが足りないのに先へ進めることはない =====
// おもりを取り除いた面は一度もクリアできない。そのままの面でクリアできたときは、必ず重さが足りている。
(function () {
  var Engine = require('../js/engine.js');
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function edit(def, del) {
    if (!del) return def;
    def = JSON.parse(JSON.stringify(def));
    def.map = def.map.map(function (row) { return row.split('').map(function (ch) { return del.indexOf(ch) >= 0 ? '.' : ch; }).join(''); });
    return def;
  }
  function search(level, del, seeds, okAtClear) {
    var def = edit(LEVELS[level - 1], del), clears = 0, bad = 0, DT = 1 / 120;
    for (var seed = 1; seed <= seeds; seed++) {
      var r = rng(seed * 32452843 + level), w = new Engine.World(def);
      var dir = 0, held = false, hold = 0;
      for (var i = 0; i < 40 / DT; i++) {
        if (hold <= 0) { var p = r(); dir = p < 0.4 ? -1 : p < 0.85 ? 1 : 0; held = r() < 0.9; hold = 0.1 + r() * 1.5; }
        hold -= DT;
        w.step(DT, { dir: dir, held: held, jump: r() < 0.03, detach: r() < 0.004, transfer: r() < 0.01 });
        w.drainEvents();
        if (w.state === 'clear') { clears++; if (okAtClear && !okAtClear(w)) bad++; break; }
      }
    }
    return { clears: clears, bad: bad };
  }
  var checks = [
    [14, 'b', 'no blue weight: the right seat never rises', null],
    [14, '', 'every clear had the blue weight (2) on the left seat', function (w) { return w.seesaw.wl >= 2 && w.seesaw.d > 1.9; }],
    [15, 'a', 'only 2 yellow in all: cannot leave 2 and still pass', null],
    [15, '', 'every clear had weight 2 on the plate', function (w) { return w.sw.weight >= 2 && w.sw.active; }],
    [16, 'b', 'weight 2 never crosses the wind', null],
    [17, 'c', 'no blue: nobody is left to walk through', null],
    [17, '', 'every clear had weight 3 on the plate', function (w) { return w.sw.weight >= 3 && w.sw.active; }],
    [18, 'a', 'no yellow 2: the hero never crosses the wind to the plate', null],
    [18, 'b', 'no blue weight: the seesaw never lifts the hero', null],
    [18, '', 'every clear had the blue weight on the left seat and the plate pressed', function (w) { return w.seesaw.wl >= 2 && w.sw.active; }]
  ];
  checks.forEach(function (q) {
    var res = search(q[0], q[1], 150, q[3]);
    var ok = q[3] ? res.bad === 0 : res.clears === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + q[0] + '  random play: ' + q[2] + '  (150 runs x 40s, clears=' + res.clears + (q[3] ? ', bad=' + res.bad : '') + ')');
  });
})();

// 第4拡張：着地のイベントは、落ちてきた速さ（床で0になる前）と重さ（マス数）を伝える（重いほど低い音・大きな揺れ）
(function () {
  var Engine = require('../js/engine.js');
  [[0, 3], [14, 3], [15, 1]].forEach(function (q) {
    var w = new Engine.World(LEVELS[q[0]]), lands = [];
    for (var i = 0; i < 600; i++) {
      w.step(1 / 120, { dir: 0, held: false, jump: i === 240 });
      w.drainEvents().forEach(function (e) { if (e.type === 'land' && w.time > 1.5) lands.push(e); });
    }
    var ok = lands.length === 1 && lands[0].v > 5 && lands[0].n === q[1];
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + (q[0] + 1) + '  a jump lands with its falling speed and weight  (v=' + (lands[0] ? lands[0].v.toFixed(2) : '-') + ', n=' + (lands[0] ? lands[0].n : '-') + ')');
  });
})();

// ===== 第5拡張：絵の具の泉の面（第19〜34面）=====
// (a) どの面にも、出てくる色（主人公の黄色と、ブロックの色）すべての泉がある（いつでも塗り直して戻れる）
// (b) 泉を床に変えた面（＝色を塗れない）は、でたらめ操作（乗り移り・はずしも込み）で一度もクリアできない
// (c) 脳死テスト：届くブロック全部と合体しながら一方向に進むだけ（跳ぶのは「詰まったら」「いつも」「跳ばない」の3通り×左右）では、必ず詰まる
//     （行き止まりで向きを変える「行ったり来たり」は参考として記録だけする）
// (d) ちょうど判定・重さのある面では、でたらめ操作でクリアできたとき、体は必ず条件どおり
(function () {
  var Engine = require('../js/engine.js');
  var DT = 1 / 120;
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function clone(d) { return JSON.parse(JSON.stringify(d)); }
  function noPaint(def) {
    var d = clone(def), P = d.paints || {};
    d.map = d.map.map(function (r) { return r.split('').map(function (ch) { return P[ch] ? '#' : ch; }).join(''); });
    delete d.paints;
    return d;
  }
  function randomPlay(def, seeds, salt, okAtClear) {
    var clears = 0, bad = 0;
    for (var seed = 1; seed <= seeds; seed++) {
      var r = rng(seed * 15485863 + salt), w = new Engine.World(def);
      var dir = 0, held = false, hold = 0;
      for (var i = 0; i < 40 / DT; i++) {
        if (hold <= 0) { var p = r(); dir = p < 0.4 ? -1 : p < 0.85 ? 1 : 0; held = r() < 0.9; hold = 0.1 + r() * 1.5; }
        hold -= DT;
        w.step(DT, { dir: dir, held: held, jump: r() < 0.03, detach: r() < 0.004, transfer: r() < 0.01 });
        w.drainEvents();
        if (w.state === 'clear') { clears++; if (okAtClear && !okAtClear(w)) bad++; break; }
      }
    }
    return { clears: clears, bad: bad };
  }
  // 脳死テスト：向き dir を押しつづけるだけ。合体はぶつかれば自動で起きる。はずす・乗り移りはしない
  function brainDead(def, dir, mode) {
    var w = new Engine.World(def), stuckT = 0, lastX = null, noMove = 0;
    for (var i = 0; i < 60 / DT && w.state !== 'clear'; i++) {
      var jump = false;
      if (w.body.grounded && Math.abs(w.body.vx) < 0.3) stuckT += DT; else stuckT = 0;
      if (mode === 'stuck' && stuckT > 0.15) { jump = true; stuckT = 0; }
      if (mode === 'often' && i % 72 === 0) jump = true;
      if (mode === 'pingpong') {
        if (stuckT > 0.15) { jump = true; stuckT = 0; }
        if (lastX === null || Math.abs(w.body.x - lastX) > 0.5) { lastX = w.body.x; noMove = 0; }
        noMove += DT;
        if (noMove > 2.5) { dir = -dir; noMove = 0; lastX = w.body.x; }
      }
      w.step(DT, { dir: dir, held: true, jump: jump });
      w.drainEvents();
    }
    return w;
  }
  var NEW = LEVELS.filter(function (d) { return d.id >= 19 && d.id <= 34; });

  // (a) 泉の色
  NEW.forEach(function (def) {
    var colors = { yellow: 1 }, fount = {}, P = def.paints || {}, C = def.colors || {};
    def.map.forEach(function (row) {
      row.split('').forEach(function (ch) {
        if (P[ch]) fount[P[ch]] = 1;
        else if (ch >= 'a' && ch <= 'z') colors[C[ch] || 'yellow'] = 1;
      });
    });
    if (def.exit && def.exit.color) colors[def.exit.color] = 1;
    var missing = Object.keys(colors).filter(function (c) { return !fount[c]; });
    var ok = missing.length === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  fountains for every colour in the level  (colours=' + Object.keys(colors).join('/') +
      ', fountains=' + Object.keys(fount).join('/') + (ok ? '' : ', missing=' + missing.join('/')) + ')');
  });

  // (b) 泉なしでは解けない
  NEW.forEach(function (def) {
    var res = randomPlay(noPaint(def), 100, def.id, null);
    var ok = res.clears === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  random play with the fountains turned into floor never clears  (100 runs x 40s, clears=' + res.clears + ')');
  });

  // (c) 脳死テスト
  var pingpongClears = [];
  NEW.forEach(function (def) {
    var stuck = [];
    [1, -1].forEach(function (d) {
      ['stuck', 'often', 'never'].forEach(function (mode) {
        var w = brainDead(def, d, mode);
        if (w.state === 'clear') stuck.push((d > 0 ? 'right' : 'left') + '/' + mode);
      });
      if (brainDead(def, d, 'pingpong').state === 'clear') pingpongClears.push('L' + def.id + (d > 0 ? ' right' : ' left'));
    });
    var ok = stuck.length === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  brain-dead test: merging everything while walking one way always gets stuck  (6 modes' +
      (ok ? '' : ', cleared by ' + stuck.join(' ')) + ')');
  });
  console.log('INFO  brain-dead ping-pong (turn back at dead ends; for reference only) cleared: ' + (pingpongClears.join(', ') || 'none'));

  // (d) クリアしたときの体は条件どおり
  function exitCheck(def) {
    var X = def.exit, key = null;
    if (X.shape) {
      var cells = [];
      def.map.forEach(function (row, y) { row.split('').forEach(function (ch, x) { if (ch === X.shape) cells.push([x, y]); }); });
      key = Engine.shapeKey(cells);
    }
    return function (w) {
      var rel = w.bodyRel();
      return (!X.size || rel.length === X.size) && (!X.color || w.body.color === X.color) && (!key || Engine.shapeKey(rel) === key);
    };
  }
  var atClear = [
    [27, 'every clear was exactly 3 cells', null],
    [28, 'every clear crossed the tailwind valley at weight 2 or less', function (w) { return w.bodyRel().length <= 2; }],
    [32, 'every clear was exactly red 3', null],
    [33, 'every clear was exactly blue 2', null],
    [34, 'every clear was exactly blue 3 in the goal shape', null]
  ];
  atClear.forEach(function (q) {
    var def = LEVELS[q[0] - 1], fn = q[2] || exitCheck(def);
    var res = randomPlay(def, 120, 100 + def.id, fn);
    var ok = res.bad === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  random play: ' + q[1] + '  (120 runs x 40s, clears=' + res.clears + ', bad=' + res.bad + ')');
  });
})();

console.log(failures === 0 ? '\nALL OK' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
