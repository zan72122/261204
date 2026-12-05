/*
 * 全面の検証：模範解答の台本でクリアできること、近道（ズル）ではクリアできないことを確かめる。
 * 拡張の新面（第7〜10面）は、乗り移り（タップ）を使う模範解答と、乗り移りなしの近道のでたらめ探索も行う。
 * 第4拡張（重さ）の新面（第14〜18面）は、模範解答・重さが足りないと進めない台本に加えて、重りを抜いた面では
 * でたらめ操作で一度もクリアできないこと、クリアしたときは必ず重さが足りていたことを確かめる。
 * 第5拡張（絵の具の泉）の新面（第19〜34面）は、模範解答・近道の台本に加えて、泉を床に変えた面（＝色を塗れない）では
 * でたらめ操作で一度もクリアできないこと、脳死テスト（届くブロック全部と合体しながら一方向に進むだけ）では必ず詰まること、
 * 各面に、出てくる色すべての泉があること、ちょうど判定のゴールには条件どおりの体しか入れないことを確かめる。
 * 難易度改修（第6〜18面）：模範解答・近道（貪欲に合体する等）・やり直しの台本を新しい面に合わせて更新し、
 * 第6〜18面にも脳死テストを当てる。第1〜5面と第19〜34面のデータが改修前と同じことも確かめる。
 * 第6拡張（色のカーテン、第35〜50面）：模範解答・近道・やり直しの台本、泉の色、カーテンを壁にすると解けないこと、
 * 脳死テスト、複合ゴールの条件を確かめる。第1〜34面のデータが第6拡張の前と同じことも確かめる。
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
// 難易度改修：体の x がそこまで来たか／ブロックがそこまで押されたか／その場で手を離さずに止まる
var bx = function (x) { return function (w) { return w.body.x >= x; }; };
var blockAt = function (letter, x) { return function (w) { return w.blocks.some(function (B) { return B.letter === letter && B.x >= x - 0.01; }); }; };
var S = function (t) { return { still: t }; };
// 第6拡張の台本で使う：体が x より左／体の色
var bxl = function (x) { return function (w) { return w.body.x <= x; }; };
var col = function (c) { return function (w) { return w.body.color === c; }; };
// 難易度改修：第6〜18面の模範解答の部品（近道・やり直しの台本でも使う）
var sol6pre = [until(-1, pieces(2), 'collect cc and dd'), L(0.3), until(1, bx(10.5), 'to the tunnel', 6), R(3), D, W(0.25), D, W(0.25), J(1), R(0.3), W(0.8)];
var sol6 = sol6pre.concat([J(1), R(0.5), W(1.2), until(-1, pieces(2), 'tall', 4), L(3), D, W(0.3), D, W(0.3), L(5)]);
var sol7 = [R(3), until(1, blockAt('b', 13), 'blue to the wall', 4), W(0.2), X, W(0.2), J(-1), L(0.2), S(0.8), J(1), R(1.5), R(2)];
var sol8pre = [until(1, canTransferTo('b'), 'next to blue', 3), X, W(0.2)];
var sol9a = [until(1, blockAt('c', 15), 'c to the step', 6), W(0.2), L(0.25), W(0.3), J(1), R(0.4), W(0.6), J(1), R(0.5), W(0.6)];
var sol9 = sol9a.concat([until(1, blockAt('b', 18), 'b to the wall', 3), W(0.2), X, W(0.2), J(-1), L(0.2), S(0.8), J(1), R(0.6), W(1)]);
var sol10pre = [until(-1, canTransferTo('c'), 'next to cc', 3), X, W(0.2), R(5), W(0.2)];
var sol12pre = [X, W(0.2), J(1), R(0.4), W(0.5), R(6)];
var sol13pre = [until(1, canTransferTo('b'), 'yellow 3 next to blue', 5), W(0.2)];
var sol14base = [R(3), W(2.2), J(1), R(0.6), W(0.3), J(1), R(2), J(1), R(1.5)];
var sol15 = [until(1, pieces(1), 'b first', 3), W(0.2), until(-1, pieces(2), 'then aa', 4), W(0.2), until(1, bx(10), 'on the plate', 4), W(0.4), D, W(0.3), R(6)];
var wrong15 = [until(-1, pieces(1), 'aa first', 3), W(0.2), until(1, bx(10), 'on the plate', 4), W(0.4), D, W(0.3)];
var sol16 = [R(0.1), J(1), R(0.4), W(0.6), until(1, bx(8.2), 'cliff edge', 3), J(1), R(2), W(0.5), R(5)];
var sol17pre = [R(2), W(1.0), X, W(0.2), J(1), R(0.5), W(0.4)];
var sol18pre = [L(2.5), until(1, bx(7.2), 'to plate', 3), W(0.3), D, W(1.2)];
var to18seat = [until(1, bx(15.9), 'left seat end', 4), J(1), R(0.6), until(1, bx(21.99), 'chimney', 3)];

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

  // ===== 難易度改修：第6〜18面（各面の主題と大枠の地形はそのまま、難易度の軸を後付け。BRIEF-DIFF） =====
  // 6 細い通路 / 7 順序（軽い形） / 8 貪欲の罠 / 9 順序 / 10 資源ぴったり / 11 形の複雑化（軽い形） / 12 資源ぴったり /
  // 13 形の複雑化＋順序 / 14 ちょうど判定（軽い形） / 15 順序＋資源ぴったり / 16 貪欲の罠 / 17 順序＋ちょうど判定 / 18 複合ゴール＋貪欲の罠
  // ---- 第6面 ぜんぶ（難易度改修：細い通路） ----
  { level: 6, name: 'solution: wide bridge, shed to 1 for the keyhole, grow tall beyond, step onto the roof, shed, walk home', expect: true,
    script: sol6, check: function (w) { return w.bodyRel().length === 1; } },
  { level: 6, name: 'keep everything (5 wide): cannot get into the 1-cell keyhole', expect: false,
    script: [until(-1, pieces(2), 'collect'), L(0.3), until(1, bx(10.5), 'to the tunnel', 6), R(3), J(1), R(1), W(1), J(1), R(1), W(1), L(2), J(-1), L(3)] },
  { level: 6, name: 'shed only one (3 wide): still too wide for the keyhole', expect: false,
    script: [until(-1, pieces(2), 'collect'), L(0.3), until(1, bx(10.5), 'to the tunnel', 6), R(3), D, W(0.25), J(1), R(0.3), W(0.8), J(1), R(1), W(1)] },
  { level: 6, name: 'hero alone falls in the tunnel gap (no bridge)', expect: false,
    script: [R(2), J(1), R(1), W(1), R(3), J(1), R(1)] },
  { level: 6, name: 'small beyond the keyhole: cannot climb to the roof without growing tall', expect: false,
    script: sol6pre.concat([R(0.4), W(0.5), J(-1), L(1), W(1), J(-1), L(2), J(1), L(1)]), mapEdit: { a: '.', b: '.' } },

  // ---- 第7面 のりうつり（難易度改修：順序の依存・軽い形） ----
  { level: 7, name: 'solution: push blue to the wall first, transfer, hop on the yellow, jump to the ledge', expect: true, script: sol7 },
  { level: 7, name: 'solution by touch: tap the blue after pushing it', expect: true,
    script: [R(3), until(1, blockAt('b', 13), 'blue to the wall', 4), W(0.2), T(13, 11), W(0.2), J(-1), L(0.2), S(0.8), J(1), R(1.5), R(2)] },
  { level: 7, name: 'transfer first (blue stays far): blue alone cannot reach the ledge', expect: false,
    script: [R(0.3), W(0.2), X, W(0.2), R(3), J(1), R(1), W(1), L(3), J(-1), L(2)] },
  { level: 7, name: 'yellow alone pushes blue and jumps: too low', expect: false,
    script: [R(8), J(1), R(1), W(0.5), J(1), R(2)] },
  { level: 7, name: 'recover: transfer first, tap back to yellow, then push and transfer', expect: true,
    script: [R(0.3), W(0.2), X, W(0.3), X, W(0.3)].concat(sol7) },

  // ---- 第8面 つながる（難易度改修：貪欲の罠） ----
  { level: 8, name: 'solution: tap blue, walk over the trench blues, detach one at the low ceiling, 3 tall jumps to the goal', expect: true,
    script: sol8pre.concat([R(5), D, W(0.5), R(5), J(1), R(0.6), W(1)]), check: function (w) { return w.bodyRel().length === 3; } },
  { level: 8, name: 'greedy: all 3 trench blues make 4 tall, stuck under the low ceiling', expect: false,
    script: sol8pre.concat([R(8), J(1), R(1), W(1), R(3), J(1), R(1)]), check: function (w) { return w.body.x < 13; } },
  { level: 8, name: 'shed too much (2 tall): the goal is too high', expect: false,
    script: sol8pre.concat([R(5), D, W(0.5), D, W(0.5), R(5), J(1), R(0.6), W(1), J(1), R(1)]) },
  { level: 8, name: 'yellow alone cannot reach', expect: false, script: [R(10), J(1), R(1), W(1)] },

  // ---- 第9面 くぼみ（難易度改修：順序の依存） ----
  { level: 9, name: 'solution: push c to the step, hop up to the shelf, push b to the wall, tap b, hop on yellow, jump to the goal', expect: true, script: sol9 },
  { level: 9, name: 'transfer to blue right away and walk: cannot climb', expect: false,
    script: [R(1), X, W(0.2), R(8), J(1), R(1), W(1)] },
  { level: 9, name: 'transfer before pushing b to the wall: yellow is not where the step should be', expect: false,
    script: sol9a.concat([X, W(0.2), R(1), J(1), W(1), J(-1), L(0.2), S(0.8), J(0), W(1), J(1), R(1)]) },
  { level: 9, name: 'yellow alone pushes b to the wall and jumps from it: too low', expect: false,
    script: sol9a.concat([until(1, blockAt('b', 18), 'b to the wall', 3), W(0.2), L(0.3), J(1), R(0.5), W(0.8), J(1), R(1), W(1)]) },

  // ---- 第10面 いろいろ（難易度改修：資源ぴったり） ----
  { level: 10, name: 'solution: tap blue 2, push yellow to the wall as a step, jump up, merge blue 2 (4 wide), cross the hole', expect: true,
    script: sol10pre.concat([J(1), R(1), W(0.5), R(10)]), check: function (w) { return w.bodyRel().length === 4; } },
  { level: 10, name: 'trap: yellow uses blue cc as the step, then only blue 2 is left (falls into the hole)', expect: false,
    script: [J(-1), L(0.7), W(0.6), until(1, blockAt('c', 7), 'cc to the wall', 5), W(0.2), L(0.3), W(0.2), J(1), R(0.3), W(0.6), J(1), R(0.6), W(0.6),
      until(1, canTransferTo('b'), 'next to b', 4), X, W(0.2), R(10)] },
  { level: 10, name: 'blue cc without bb, jumping again and again: too narrow to cross the hole', expect: false, mapEdit: { b: '.' },
    script: sol10pre.concat([J(1), R(1), W(0.5), R(1), J(1), R(0.3), J(1), R(0.3), J(1), R(0.3), J(1), R(3)]) },
  { level: 10, name: 'yellow alone cannot reach', expect: false, script: [R(3), J(1), R(1), W(1), R(10)] },

  // ---- 第11面 かたち（難易度改修：形の複雑化。型＝┐） ----
  { level: 11, name: 'solution: merge b on the left (1x2), hop onto a so it sticks below -> the ┐ breaks the panel', expect: true,
    script: [until(-1, pieces(1), 'b'), W(0.2), until(1, bx(7), 'run-up', 3), J(1), R(0.2), S(0.8), R(6)], check: function (w) { return w.stats.breaks === 1; } },
  { level: 11, name: 'greedy: walk into a from the side (1x3): bounces, panel stays', expect: false,
    script: [until(-1, pieces(1), 'b'), R(8), L(1), R(3)], check: function (w) { return w.stats.bounces > 0 && w.stats.breaks === 0; } },
  { level: 11, name: 'other order: hop onto a first, then b: wrong shape', expect: false,
    script: [R(1.2), J(1), R(0.3), W(0.8), L(4), R(8)], check: function (w) { return w.stats.breaks === 0; } },

  // ---- 第12面 つくる（難易度改修：資源ぴったり。型＝7の形・4マス） ----
  { level: 12, name: 'solution: tap blue, out of the well, merge e, walk over 3 trench blues (5), detach one as a step, 4 cells jump up and break', expect: true,
    script: sol12pre.concat([D, W(0.4), J(1), R(0.6), W(0.5), R(4)]), check: function (w) { return w.stats.breaks === 1 && w.bodyRel().length === 4; } },
  { level: 12, name: 'greedy: keep all 5: cannot get up onto the step', expect: false,
    script: sol12pre.concat([J(1), R(1), W(1), J(1), R(1), W(1)]) },
  { level: 12, name: 'shed two (3 cells): no 7 shape, panel stays', expect: false,
    script: sol12pre.concat([D, W(0.4), D, W(0.4), J(1), R(0.6), W(0.5), R(4), J(1), R(2)]), check: function (w) { return w.stats.breaks === 0; } },
  { level: 12, name: 'yellow stays in the well', expect: false, script: [R(1), J(1), W(1), J(1), R(3)] },

  // ---- 第13面 ふたつ（難易度改修：形の複雑化＋順序の依存。型＝┘ と ┌） ----
  { level: 13, name: 'solution: yellow ┘ breaks panel 1, tap blue, jump the trenches, merge e first, back over the trenches -> ┌ breaks panel 2', expect: true,
    script: sol13pre.concat([X, W(0.2), J(1), R(0.35), W(0.6), until(1, pieces(1), 'e', 3), R(0.3), W(0.2), L(4), R(6)]),
    check: function (w) { return broken(w, '1') && broken(w, '2'); } },
  { level: 13, name: 'greedy: blue walks over the trenches first: wrong shape, panel 2 stays', expect: false,
    script: sol13pre.concat([X, W(0.2), R(6), L(1), R(3)]), check: function (w) { return broken(w, '1') && !broken(w, '2'); } },
  { level: 13, name: 'yellow 1x1 (a left behind) only bounces at panel 1', expect: false,
    script: [until(1, pieces(1), 'a'), W(0.2), D, W(0.3), J(1), R(0.6), W(0.6), R(4)], check: function (w) { return !broken(w, '1'); } },

  // ---- 第14面 シーソー（難易度改修：ちょうど判定。ゴールは2マス） ----
  { level: 14, name: 'solution: blue weight on the left seat, ride the raised right seat, chimney, 3 in the room -> detach one -> 2 enter the goal', expect: true,
    script: sol14base.concat([D, W(0.4), J(1), R(1.2), W(0.6)]), check: function (w) { return w.bodyRel().length === 2 && w.seesaw.wl === 2; } },
  { level: 14, name: '3 cells do not fit the goal of 2', expect: false, script: sol14base.concat([R(2), J(1), R(1), W(1)]),
    check: function (w) { return w.bodyRel().length === 3; } },
  { level: 14, name: 'hero alone on the right seat: it stays on the ground (right is heavier), chimney too high', expect: false,
    script: [J(1), R(0.4), W(0.5), R(4), W(2), J(0), W(0.3), R(1), J(1), R(1)],
    check: function (w) { return Math.abs(w.seesaw.d) < 1e-6; } },
  { level: 14, name: 'pushing blue onto the left seat tilts it down, slowly (still moving 1s after it starts), then all the way (2)', expect: false,
    script: [until(1, function (w) { return w.seesaw.d > 0.001; }, 'starts tilting', 4), W(1.0),
      function (w) { w._mid = w.seesaw.d; return W(2.5); }],
    check: function (w) { return w._mid > 0.1 && w._mid < 1.9 && w.seesaw.d > 1.999 && w.seesaw.wl >= 2; } },

  // ---- 第15面 おもり（難易度改修：順序の依存＋資源ぴったり。板は重さ2、ゴールは2マス） ----
  { level: 15, name: 'solution: b first, aa last, detach once on the plate (aa stays), 2 cells pass the door', expect: true,
    script: sol15, check: function (w) { return w.sw.active && w.sw.weight === 2 && w.bodyRel().length === 2; } },
  { level: 15, name: 'wrong order (aa first): detaching drops b (the last one), not aa; 3 cells do not fit the goal of 2', expect: false,
    script: wrong15.concat([R(6)]), check: function (w) { return w.bodyRel().length !== 2; } },
  { level: 15, name: 'wrong order, detach twice: door opens but the hero alone (1) does not fit the goal', expect: false,
    script: wrong15.concat([D, W(0.3), R(6)]) },
  { level: 15, name: 'recover: detach twice, pick b up again from the plate (aa stays), 2 cells pass', expect: true,
    script: wrong15.concat([D, W(1), J(1), R(0.3), W(0.8), L(0.8), W(0.3), R(6)]) },
  { level: 15, name: 'whole body (4) opens the door, but it closes when the body steps off', expect: false,
    script: [until(1, pieces(1), 'b', 3), W(0.2), until(-1, pieces(2), 'aa', 4), W(0.2), until(1, bx(10), 'on the plate', 4), W(0.8), R(4)],
    check: function (w) { return w.stats.gates === 1 && w.gates[0].solid && !w.sw.active; } },

  // ---- 第16面 かぜ（難易度改修：貪欲の罠。追い風は軽いときだけ） ----
  { level: 16, name: 'solution: hop over the trench yellows, jump from the cliff edge, the tailwind carries us, merge 2, walk the headwind', expect: true,
    script: sol16, check: function (w) { return w.bodyRel().length === 3; } },
  { level: 16, name: 'greedy: walk over the trench yellows (weight 3): the tailwind does not carry us', expect: false,
    script: [R(1), until(1, bx(8.2), 'cliff edge', 3), J(1), R(2), W(1), R(5)], check: function (w) { return w.stats.respawns >= 1; } },
  { level: 16, name: 'recover: greedy, then detach both and jump light', expect: true,
    script: [R(1), W(0.3), D, W(0.3), D, W(0.5), until(1, bx(8.2), 'cliff edge', 4), J(1), R(2), W(0.5), R(5)] },
  { level: 16, name: 'across, but only one yellow over there (weight 2): the headwind pushes us back', expect: false, mapEdit: { c: '.' },
    script: sol16.concat([R(4)]), check: function (w) { return w.body.x < 21; } },
  { level: 16, name: 'no yellows over there (weight 1): the headwind pushes us back', expect: false, mapEdit: { b: '.', c: '.' },
    script: sol16.concat([R(4)]), check: function (w) { return w.body.x < 21; } },

  // ---- 第17面 のこす（難易度改修：順序の依存＋ちょうど判定。ゴールは3マス） ----
  { level: 17, name: 'solution: yellow 3 on the plate, tap blue, hop the bump, door, jump over d, break the panel as 1x2, back for d, 3 to the goal', expect: true,
    script: sol17pre.concat([until(1, bx(12.9), 'past the door', 3), W(0.1), J(1), R(0.3), W(0.6), R(1), W(0.3), until(-1, pieces(1), 'd', 3), W(0.2), R(6)]),
    check: function (w) { return w.body.color === 'blue' && w.sw.weight === 3 && w.stats.breaks === 1 && w.bodyRel().length === 3; } },
  { level: 17, name: 'greedy: blue walks into d first (wrong shape): the panel bounces it', expect: false,
    script: sol17pre.concat([R(6), J(1), R(1), W(1)]), check: function (w) { return w.stats.breaks === 0; } },
  { level: 17, name: 'panel broken but d left behind: 2 cells do not fit the goal of 3', expect: false,
    script: sol17pre.concat([until(1, bx(12.9), 'past the door', 3), W(0.1), J(1), R(0.3), W(0.6), R(6)]), check: function (w) { return w.stats.breaks === 1; } },
  { level: 17, name: 'yellow 3 jumps over blue: nothing on the plate, door stays shut', expect: false,
    script: [R(2), W(0.3), J(1), R(0.6), W(0.5), R(4)], check: function (w) { return w.body.x > 9 && w.gates[0].solid && !w.sw.active && w.sw.weight === 0; } },

  // ---- 第18面 ぜんぶ（難易度改修：複合ゴール（3マス×└）＋貪欲の罠） ----
  { level: 18, name: 'solution: yellow 2 on the plate, jump over c, wait on the right seat, ride up, merge d sideways -> └ of 3 enters the goal', expect: true,
    script: sol18pre.concat([R(0.15), J(1), R(0.6)], to18seat, [until(0, function (w) { return w.seesaw.d > 1.99; }, 'lifted', 10), J(0), W(0.3), L(2)]),
    check: function (w) { return w.seesaw.wl === 2 && w.sw.active && w.bodyRel().length === 3; } },
  { level: 18, name: 'greedy: merge c (weight 2) on the right seat: balances blue 2, never lifted', expect: false,
    script: sol18pre.concat([until(1, bx(15.9), 'left seat end', 4), J(1), R(0.6), R(3), W(10)]),
    check: function (w) { return w.bodyRel().length === 2 && Math.abs(w.seesaw.d) < 0.5 && w.body.y > 8.5; } },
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
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length >= 3 && w.stats.breaks === 0; } },
  // ---- 第35面 カーテン（第6拡張：導入） ----,
  { level: 35, name: 'solution: left through yellow, up the steps, along the walkway over blue', expect: true,
    script: [L(1.2), J(-1), L(0.4), W(0.5), J(-1), L(0.4), W(0.5), L(0.3), J(1), R(0.6), W(0.6), R(4)] },
  { level: 35, name: 'right only: blue curtain stops yellow', expect: false, script: [R(5), J(1), R(1), W(1), R(3)],
    check: function (w) { return w.stats.curtainBumps > 0; } },
  // ---- 第36面 ぬってとおる（第6拡張：導入） ----,
  { level: 36, name: 'solution: left to blue fountain, right through blue, yellow fountain, through yellow', expect: true,
    script: [L(1.2), R(6), R(3)], check: function (w) { return w.stats.paints === 2; } },
  { level: 36, name: 'right without painting: blocked', expect: false, script: [R(6)] },
  { level: 36, name: 'blue but skip the yellow fountain: blocked by yellow curtain', expect: false,
    script: [L(1.2), until(1, bx(12.5), 'before yellow fountain', 4), J(1), R(0.6), W(0.6), R(3)], check: function (w) { return w.body.color === 'blue'; } },
  // ---- 第37面 さんしょく（第6拡張：導入） ----,
  { level: 37, name: 'solution: yellow, blue, red', expect: true,
    script: [R(4.5), J(1), R(0.3), W(0.5), J(-1), L(0.4), W(0.4), L(3), J(-1), L(0.4), W(0.4), L(0.5), J(1), R(0.5), W(0.4), R(4)] },
  { level: 37, name: 'without the blue fountain (map edit): the blue curtain is a wall', expect: false, mapEdit: { B: '#' }, script: [R(4.5), J(1), R(0.3), W(0.5), J(-1), L(0.4), W(0.4), L(3), J(-1), L(0.4), W(0.4), L(0.5), J(1), R(0.5), W(0.4), R(4)],
    check: function (w) { return w.stats.curtainBumps > 0; } },
  { level: 37, name: 'without the red fountain (map edit): the red curtain is a wall', expect: false, mapEdit: { R: '#' }, script: [R(4.5), J(1), R(0.3), W(0.5), J(-1), L(0.4), W(0.4), L(3), J(-1), L(0.4), W(0.4), L(0.5), J(1), R(0.5), W(0.4), R(4)],
    check: function (w) { return w.stats.curtainBumps > 0; } },
  // ---- 第38面 のこしていく（第6拡張：はずす・順序の依存） ----,
  { level: 38, name: 'solution: carry a into the yellow pocket, leave it on the plate, go blue, through the gate and the blue curtain', expect: true,
    script: [R(2.5), W(0.2), D, W(0.3), L(6)], check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 1; } },
  { level: 38, name: 'detach at once, go blue, push yellow a: the yellow fountain on the way turns you yellow again', expect: false,
    script: [D, W(0.3), L(1.0), W(0.2), R(6), W(0.3), L(6)] },
  { level: 38, name: 'hero alone on the plate: the gate shuts when it leaves', expect: false,
    script: [D, W(0.3), J(1), R(0.6), W(0.5), R(4), W(0.3), L(6)] },
  { level: 38, name: 'never detach: the gate shuts when a leaves the plate', expect: false, script: [R(2.5), W(0.3), L(6)] },
  // ---- 第39面 かいだん（第6拡張：乗り移り・順序の依存） ----,
  { level: 39, name: 'solution: merge the tall yellow, push blue to the wall, transfer, climb the yellow stairs', expect: true,
    script: [until(1, blockAt('b', 13), 'blue to the ledge', 6), W(0.2), X, W(0.3), J(-1), L(0.15), W(0.5), J(1), R(0.5), W(0.5), R(4)] },
  { level: 39, name: 'without the tall yellow (map edit) the yellow step is too low', expect: false, mapEdit: { y: '.' },
    script: [until(1, blockAt('b', 13), 'blue to the ledge', 6), W(0.2), X, W(0.3), J(-1), L(0.15), W(0.5), J(1), R(0.5), W(0.5), R(4)] },
  // ---- 第40面 かたちのいろ（第6拡張：型・資源ぴったり） ----,
  { level: 40, name: 'solution: merge cc, push blue to the shelf, climb on blue, red fountain, over the well, through red, break', expect: true,
    script: [R(0.6), L(3), W(0.2), J(-1), L(0.5), W(0.6), R(0.3), J(1), R(1.2), W(0.4), R(4)],
    check: function (w) { return w.stats.breaks === 1 && w.bodyRel().length === 3 && w.body.color === 'red'; } },
  { level: 40, name: 'without c (map edit): the hero alone does not fit the mold', expect: false, mapEdit: { c: '.' }, script: [R(0.6), L(3), W(0.2), J(-1), L(0.5), W(0.6), R(0.3), J(1), R(1.2), W(0.4), R(4)] },
  { level: 40, name: 'without the red fountain (map edit): the red curtain is a wall', expect: false, mapEdit: { R: '#' }, script: [R(0.6), L(3), W(0.2), J(-1), L(0.5), W(0.6), R(0.3), J(1), R(1.2), W(0.4), R(4)],
    check: function (w) { return w.stats.curtainBumps > 0; } },
  // ---- 第41面 つりあい（第6拡張：シーソー・貪欲の罠） ----,
  { level: 41, name: 'solution: red first, push yellow a and b onto the left seat, ride the right seat up, through red, ledge', expect: true,
    script: [L(0.8), until(1, blockAt('b', 9), 'blocks onto the left seat', 4), W(1.2), J(1), R(0.5), W(0.5), J(1), R(0.6), W(0.5), R(4)],
    check: function (w) { return w.body.color === 'red' && w.bodyRel().length === 1; } },
  { level: 41, name: 'greedy: merge a and b first (yellow), then red: nothing left to weigh the seat', expect: false,
    script: [R(1.5), W(0.3), L(3), W(0.3), R(2.5), W(1), J(1), R(0.5), W(0.5), J(1), R(0.6), W(0.5), R(4)] },
  { level: 41, name: 'stay yellow: straight right merges a and b, and the red curtain is a wall', expect: false,
    script: [R(4), J(1), R(1), W(0.5), J(1), R(2), W(0.5), R(2)] },
  // ---- 第42面 かぜのカーテン（第6拡張：風・細い通路の変形） ----,
  { level: 42, name: 'solution: blue, merge d in the groove, detach it, run and jump into the wind, through blue, bc = 3', expect: true,
    script: [L(1), W(0.2), R(0.4), W(0.3), D, W(0.3), until(1, bx(9.5), 'edge', 4), J(1), R(1), R(1), R(2)],
    check: function (w) { return w.body.color === 'blue' && w.bodyRel().length === 3; } },
  { level: 42, name: 'stay yellow: the wind carries you into the blue curtain, you fall', expect: false,
    script: [until(1, bx(9.5), 'edge', 4), J(1), R(1), R(1), R(2)], check: function (w) { return w.stats.curtainBumps > 0 && w.stats.respawns > 0; } },
  { level: 42, name: 'greedy: keep d (weight 2), the wind does not carry you', expect: false,
    script: [L(1), W(0.2), until(1, bx(9.5), 'edge', 4), J(1), R(1), R(1), R(2)], check: function (w) { return w.stats.respawns > 0; } },
  // ---- 第43面 しわけ（第6拡張：押す・順序の依存） ----,
  { level: 43, name: 'solution: push the row (c falls), go red, merge r from above, jump back over b, push b down the blue chute, gate', expect: true,
    script: [R(4), until(-1, col('red'), 'red', 4), W(0.2), until(1, bx(15.3), 'near b', 4), J(1), R(0.2), W(0.6), R(0.4), W(0.4), J(-1), L(0.5), W(0.6), R(2), W(0.5), L(3)],
    check: function (w) { return w.stats.gates > 0; } },
  { level: 43, name: 'just push: red stops at the blue curtain, only c falls, the gate stays shut', expect: false, script: [R(4), W(0.3), L(3)] },
  { level: 43, name: 'red first and push: the same jam', expect: false, script: [L(0.6), W(0.2), R(4), W(0.3), L(4)] },
  { level: 43, name: 'stay yellow and jump over the jam: the curtain is a wall', expect: false,
    script: [R(4), J(1), R(0.4), W(0.6), R(1), W(0.3), L(4)] },
  // ---- 第44面 ちょうど（第6拡張：ちょうど判定） ----,
  { level: 44, name: 'solution: red, hop over s, merge the red pair = 3', expect: true,
    script: [L(1.2), until(1, bx(9.5), 'before s', 4), J(0), R(0.25), W(0.6), R(3)],
    check: function (w) { return w.bodyRel().length === 3; } },
  { level: 44, name: 'retry: merge s then the pair (4), detach twice, hop, merge the pair = 3', expect: true,
    script: [L(1.2), until(1, pieces(2)), W(0.3), D, W(0.3), D, W(0.3), L(0.5), W(0.3), J(0), R(0.25), W(0.6), R(3)] },
  { level: 44, name: 'greedy: s then the pair = 4: the goal does not open', expect: false, script: [L(1.2), R(3), W(0.3), R(2)] },
  { level: 44, name: 'greedy then one detach: the pair comes off = 2', expect: false,
    script: [L(1.2), until(1, pieces(2)), W(0.3), D, W(0.3), R(4)] },
  { level: 44, name: 'stay yellow: the red curtain stops you', expect: false, script: [R(5), J(1), R(2)], check: function (w) { return w.stats.curtainBumps > 0; } },
  // ---- 第45面 にまい（第6拡張：カーテン2枚・資源ぴったり） ----,
  { level: 45, name: 'solution: merge yellow a, then red, merge red c, through red, blue fountain, merge b, through blue = 4', expect: true,
    script: [until(1, pieces(1), 'a', 3), W(0.2), L(1.5), W(0.2), R(5)],
    check: function (w) { return w.bodyRel().length === 4 && w.body.color === 'blue'; } },
  { level: 45, name: 'red first: a is pushed into the red curtain and left behind = 3, the goal stays shut', expect: false,
    script: [L(1), W(0.2), R(6), W(0.3), R(3)] },
  { level: 45, name: 'retry: red first jams a; back to yellow, merge a, red again', expect: true,
    script: [L(1), W(0.2), R(1.2), W(0.3), L(1.5), J(-1), L(0.4), W(0.6), R(0.3), W(0.2), R(6), W(0.3), L(3), W(0.3), R(6)],
    check: function (w) { return w.bodyRel().length === 4; } },
  // ---- 第46面 もどりみち（第6拡張：泉の往復・貪欲の罠） ----,
  { level: 46, name: 'solution: through yellow, hop the red fountain, pick up a from the groove, hop back, through yellow, a as a step', expect: true,
    script: [until(1, bx(9.3), 'past K', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), until(-1, bxl(14), 'before R', 3), J(-1), L(0.3), W(0.6), L(3), W(0.2), D, W(0.3), J(-1), L(0.5), W(0.5), L(1)],
    check: function (w) { return w.body.color === 'yellow' && w.stats.paints === 0; } },
  { level: 46, name: 'walk over the red fountain: red, and the yellow curtain is a wall on the way back', expect: false,
    script: [R(5), W(0.3), L(5), W(0.3), L(2)], check: function (w) { return w.stats.curtainBumps > 0 && w.body.color === 'red'; } },
  { level: 46, name: 'retry: red at the curtain, back to the yellow fountain, hop the red fountain this time', expect: true,
    script: [R(5), W(0.3), L(5), W(0.3), R(5), W(0.3), until(-1, bxl(14), 'before R', 3), J(-1), L(0.3), W(0.6), L(3), W(0.2), D, W(0.3), J(-1), L(0.5), W(0.5), L(1)] },
  { level: 46, name: 'without a (map edit) the ledge is too high', expect: false, mapEdit: { a: '#' },
    script: [until(1, bx(9.3), 'past K', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), until(-1, bxl(14), 'before R', 3), J(-1), L(0.3), W(0.6), L(3), W(0.2), D, W(0.3), J(-1), L(0.5), W(0.5), L(1)] },
  // ---- 第47面 くねくね（第6拡張：型＋重さ・形の複雑化） ----,
  { level: 47, name: 'solution: through yellow, fetch e (yellow pair), back: yellow, blue, the pair takes the blue 2 from the groove = S, weight 4 through the headwind and blue, the S mold breaks the panel', expect: true,
    script: [R(2), W(0.3), L(4), W(0.5), L(3)],
    check: function (w) { return w.stats.breaks === 1 && w.bodyRel().length === 4 && w.body.color === 'blue'; } },
  { level: 47, name: 'left first: alone over the groove = 3 cells, the headwind blows it back', expect: false, script: [L(4), W(0.5), L(3)] },
  { level: 47, name: 'fetch e but hop over the blue fountain: yellow does not take the blue 2', expect: false,
    script: [R(2), W(0.3), until(-1, bxl(16.2), 'before B', 3), J(-1), L(0.3), W(0.6), L(4), W(0.3), L(3)],
    check: function (w) { return w.stats.merges === 1; } },
  // ---- 第48面 あかのかぎ（第6拡張：総合：複合ゴール＝赤・3・┌） ----,
  { level: 48, name: 'solution: blue, take g from the groove (vertical 2), hop over b, mold, red, through red, r from the side = red 3 corner', expect: true,
    script: [L(1.5), W(0.2), R(0.6), until(1, bx(8.5), 'past groove', 3), J(1), R(0.3), W(0.5), R(2), W(0.3), R(3), W(0.3), R(3)],
    check: function (w) { return w.stats.breaks === 1 && w.bodyRel().length === 3 && w.body.color === 'red'; } },
  { level: 48, name: 'greedy: walk into b (it climbs on and joins: 3 tall), the mold does not fit', expect: false,
    script: [L(1.5), W(0.2), R(4), W(0.3), R(3), W(0.3), R(3)], check: function (w) { return w.stats.breaks === 0; } },
  { level: 48, name: 'stay yellow: g does not join, b gets pushed into the mold', expect: false, script: [R(6), W(0.3), R(3)] },
  // ---- 第49面 のこしてとぶ（第6拡張：総合：複合ゴール＝青・2） ----,
  { level: 49, name: 'solution: take both yellows (3), onto the plate (door opens), hop into blue b, jump the yellow 3, wind through blue, c = blue 2', expect: true,
    script: [R(1), W(0.2), L(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), until(1, bx(14.6), 'edge', 4), J(1), R(1), R(1), R(2)],
    check: function (w) { return w.stats.transfers === 1 && w.bodyRel().length === 2 && w.body.color === 'blue'; } },
  { level: 49, name: 'yellow 3 on the plate, detach instead of hopping: the door shuts when you leave', expect: false,
    script: [R(1), W(0.2), L(3), W(0.3), D, W(0.3), D, W(0.3), J(1), R(0.5), W(0.4), until(1, bx(14.6), 'edge', 4), J(1), R(1), R(1), R(2)] },
  { level: 49, name: 'yellow alone into the wind (map without a, e): the blue curtain is a wall', expect: false, mapEdit: { a: '.', e: '.' },
    script: [until(1, bx(14.6), 'edge', 4), J(1), R(1), R(1), R(2)],
    check: function (w) { return w.stats.curtainBumps > 0; } },
  { level: 49, name: 'heavy yellow 3 off the cliff: the wind does not carry it', expect: false, script: [R(1), W(0.2), R(3), J(1), R(2)] },
  // ---- 第50面 ぜんぶのかぎ（第6拡張：総合：6つ全部、複合ゴール＝赤・3・┌） ----,
  { level: 50, name: 'solution: yellow 3 onto the plate (door), hop into blue b, take g (vertical 2), hop d, blue curtain, door, mold, red, red curtain, r from the side = red 3 corner', expect: true,
    script: [R(1), W(0.2), L(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), R(0.5), until(1, bx(15.5), 'past groove', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), R(3), W(0.3), R(3)],
    check: function (w) { return w.stats.transfers === 1 && w.stats.breaks === 1 && w.bodyRel().length === 3 && w.body.color === 'red'; } },
  { level: 50, name: 'no transfer: the yellow 3 cannot take blue g and the blue curtain is a wall', expect: false,
    script: [R(1), W(0.2), R(4), W(0.3), J(1), R(2)], check: function (w) { return w.stats.curtainBumps > 0; } },
  { level: 50, name: 'only two on the plate (map without e, weight 2): the door stays shut', expect: false, mapEdit: { e: '.' },
    script: [R(1), W(0.2), L(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), R(0.5), until(1, bx(15.5), 'past groove', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), R(3), W(0.3), R(3)] },
  { level: 50, name: 'greedy: walk into d (3 tall), the mold does not fit', expect: false,
    script: [R(1), W(0.2), L(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), R(4), W(0.3), R(3), W(0.3), R(3)], check: function (w) { return w.stats.breaks === 0; } },
  { level: 50, name: 'skip the groove (hop over g): alone, the mold does not fit', expect: false,
    script: [R(1), W(0.2), L(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), until(1, bx(13.2), 'before g', 3), J(1), R(1), W(0.3), R(3), W(0.3), R(3)], check: function (w) { return w.stats.breaks === 0; } }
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
// 乗り移りを使わなければ、どの新面もクリアできない。
// （難易度改修で第9面は「乗り移り1回で戻らない」解き方になったので、旧来の「乗り移り1回ではクリアできない」は外した）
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
  [[7, 0], [8, 0], [9, 0], [10, 0], [12, 0], [13, 0], [17, 0]].forEach(function (q) {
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
    [15, 'a', 'without aa only 2 cells in all: cannot leave 2 on the plate and still be 2', null],
    [15, '', 'every clear had weight 2 on the plate', function (w) { return w.sw.weight >= 2 && w.sw.active; }],
    // （みぞの黄色を背負ったまま空中ではずして跳ぶ「外し技」で、1つ持って谷を越える別解がある。なので、みぞの黄色も抜く）
    [16, 'abe', 'weight 2 over the valley never walks through the headwind', null],
    [16, 'ae', 'no trench yellows: every clear had weight 3 at the goal', function (w) { return w.bodyRel().length === 3; }],
    [17, 'c', 'no blue: nobody is left to walk through', null],
    [17, '', 'every clear had weight 3 on the plate', function (w) { return w.sw.weight >= 3 && w.sw.active; }],
    [18, 'a', 'no yellow 2: the hero never crosses the wind to the plate', null],
    // （扉の前の黄色1つを左の座席に置いて重りにする別解がある。なので、それも抜く）
    [18, 'bc', 'no blue weight and no spare yellow: the seesaw never lifts the hero', null],
    [18, '', 'every clear had weight on the left seat and the plate pressed', function (w) { return w.seesaw.wl >= 1 && w.sw.active; }]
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
  [[0, 3], [14, 1], [15, 1]].forEach(function (q) {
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

  // (c2) 難易度改修：第6〜18面にも同じ脳死テスト（右だけ／左だけ × 跳び方3通り × 60秒）
  var pingpongOld = [];
  LEVELS.filter(function (d) { return d.id >= 6 && d.id <= 18; }).forEach(function (def) {
    var stuck = [];
    [1, -1].forEach(function (d) {
      ['stuck', 'often', 'never'].forEach(function (mode) {
        if (brainDead(def, d, mode).state === 'clear') stuck.push((d > 0 ? 'right' : 'left') + '/' + mode);
      });
      if (brainDead(def, d, 'pingpong').state === 'clear') pingpongOld.push('L' + def.id + (d > 0 ? ' right' : ' left'));
    });
    var ok = stuck.length === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  brain-dead test (difficulty retrofit): walking one way for 60s never clears  (6 modes' +
      (ok ? '' : ', cleared by ' + stuck.join(' ')) + ')');
  });
  console.log('INFO  brain-dead ping-pong on L6-18 (for reference only) cleared: ' + (pingpongOld.join(', ') || 'none'));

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
    // 難易度改修：第14・15・17・18面のゴールの条件（大きさ・形）も同じく確かめる
    [14, 'every clear was exactly 2 cells', null],
    [15, 'every clear was exactly 2 cells', null],
    [17, 'every clear was exactly 3 cells', null],
    [18, 'every clear was exactly 3 cells in the └ shape', null],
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

// ===== 第6拡張：色のカーテンの面（第35〜50面）=====
// (a) 泉のある面には、出てくる色（主人公の黄色・ブロックの色・泉の色・ゴールの色）すべての泉がある（いつでも塗り直して戻れる）。
//     泉のない面（第35面）は、色が変わらないので、出てくる色は主人公の色だけ
// (b) カーテンを壁に変えた面は、でたらめ操作（乗り移り・はずしも込み）で一度もクリアできない（カーテンをすり抜けないと解けない）
// (c) 脳死テスト（右だけ／左だけ × 跳び方3通り × 60秒）では、16面すべて必ず詰まる
// (d) ちょうど判定・複合ゴールの面では、でたらめ操作でクリアできたとき、体は必ず条件どおり
(function () {
  var Engine = require('../js/engine.js');
  var DT = 1 / 120;
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function clone(d) { return JSON.parse(JSON.stringify(d)); }
  function wallCurtains(def) {
    var d = clone(def), K = d.curtains || {};
    d.map = d.map.map(function (r) { return r.split('').map(function (ch) { return K[ch] ? '#' : ch; }).join(''); });
    delete d.curtains;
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
  var NEW = LEVELS.filter(function (d) { return d.id >= 35 && d.id <= 50; });
  var ok0 = NEW.length === 16 && NEW.every(function (d) { return d.curtains && Object.keys(d.curtains).length > 0; });
  if (!ok0) failures++;
  console.log((ok0 ? 'PASS' : 'FAIL') + '  L35-50  16 new levels, each with colour curtains');

  // (a) 泉の色
  NEW.forEach(function (def) {
    var colors = {}, fount = {}, P = def.paints || {}, C = def.colors || {};
    colors[def.heroColor || 'yellow'] = 1;
    def.map.forEach(function (row) {
      row.split('').forEach(function (ch) {
        if (P[ch]) { fount[P[ch]] = 1; colors[P[ch]] = 1; }
        else if (ch >= 'a' && ch <= 'z') colors[C[ch] || 'yellow'] = 1;
      });
    });
    if (def.exit && def.exit.color) colors[def.exit.color] = 1;
    var missing = Object.keys(colors).filter(function (c) { return !fount[c]; });
    var noFountains = Object.keys(fount).length === 0 && Object.keys(colors).length === 1;
    var ok = missing.length === 0 || noFountains;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  fountains for every colour in the level  (colours=' + Object.keys(colors).join('/') +
      ', fountains=' + (Object.keys(fount).join('/') || 'none: colours never change') + (ok ? '' : ', missing=' + missing.join('/')) + ')');
  });

  // (b) カーテンが壁なら解けない
  NEW.forEach(function (def) {
    var res = randomPlay(wallCurtains(def), 100, def.id, null);
    var ok = res.clears === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  random play with the curtains turned into walls never clears  (100 runs x 40s, clears=' + res.clears + ')');
  });

  // (c) 脳死テスト
  var pp = [];
  NEW.forEach(function (def) {
    var stuck = [];
    [1, -1].forEach(function (d) {
      ['stuck', 'often', 'never'].forEach(function (mode) {
        if (brainDead(def, d, mode).state === 'clear') stuck.push((d > 0 ? 'right' : 'left') + '/' + mode);
      });
      if (brainDead(def, d, 'pingpong').state === 'clear') pp.push('L' + def.id + (d > 0 ? ' right' : ' left'));
    });
    var ok = stuck.length === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  brain-dead test (colour curtains): walking one way for 60s never clears  (6 modes' +
      (ok ? '' : ', cleared by ' + stuck.join(' ')) + ')');
  });
  console.log('INFO  brain-dead ping-pong on L35-50 (for reference only) cleared: ' + (pp.join(', ') || 'none'));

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
  [
    [42, 'every clear was exactly 3 cells (and crossed the wind light)'],
    [44, 'every clear was exactly 3 cells'],
    [45, 'every clear was exactly 4 cells'],
    [48, 'every clear was exactly red 3 in the ┌ shape'],
    [49, 'every clear was exactly blue 2'],
    [50, 'every clear was exactly red 3 in the ┌ shape']
  ].forEach(function (q) {
    var def = LEVELS[q[0] - 1];
    var res = randomPlay(def, 120, 200 + def.id, exitCheck(def));
    var ok = res.bad === 0;
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  L' + def.id + '  random play: ' + q[1] + '  (120 runs x 40s, clears=' + res.clears + ', bad=' + res.bad + ')');
  });
})();

// ===== 難易度改修：第1〜5面と第19〜34面のデータは変えていない（改修前の面データの指紋と同じ） =====
(function () {
  var crypto = require('crypto');
  function h(a) { return crypto.createHash('sha256').update(JSON.stringify(a)).digest('hex'); }
  [[0, 5, '296a7dca96da34f3ab16db2bfd83f90aae25c8256e43828b63315ba7556772af', 'L1-5'],
   [18, 34, 'eba2ce2bc59f7c58723abc5a5df77e6bf330d11b92e09cf60b977f7b93472bee', 'L19-34']].forEach(function (q) {
    var got = h(LEVELS.slice(q[0], q[1]));
    var ok = got === q[2];
    if (!ok) failures++;
    console.log((ok ? 'PASS' : 'FAIL') + '  ' + q[3] + '  level data unchanged by the difficulty retrofit  (sha256 ' + got.slice(0, 12) + '…)');
  });
  // 第6拡張：第1〜34面は1文字も変えず、第35〜50面を足しただけ（第6拡張の前の第1〜34面の指紋と同じ）
  var all = h(LEVELS.slice(0, 34));
  var ok6 = all === 'f02fad158506f05ba33691c281f4bddeeca3207938d7e33e94ba025514540820' && LEVELS.length === 50 &&
    LEVELS.every(function (d, i) { return d.id === i + 1; });
  if (!ok6) failures++;
  console.log((ok6 ? 'PASS' : 'FAIL') + '  L1-34  level data unchanged by the 6th extension; 50 levels in order  (sha256 ' + all.slice(0, 12) + '…, levels=' + LEVELS.length + ')');
})();

console.log(failures === 0 ? '\nALL OK' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
