/*
 * 全面の検証：模範解答の台本でクリアできること、近道（ズル）ではクリアできないことを確かめる。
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
    script: [R(5)] }
];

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
  var res = sim.run(def, c.script);
  var ok = res.cleared === c.expect;
  if (!ok) failures++;
  console.log((ok ? 'PASS' : 'FAIL') + '  L' + c.level + '  ' + c.name + '  (cleared=' + res.cleared + ', t=' + res.time.toFixed(1) + 's, merges=' + res.world.stats.merges + ', detaches=' + res.world.stats.detaches + ', respawns=' + res.world.stats.respawns + ')');
  if (res.log.length) console.log('      ' + res.log.join('; '));
  if (!ok || process.env.VERBOSE) console.log('      ' + sim.snapshot(res.world).split('\n').join('\n      '));
});
console.log(failures === 0 ? '\nALL OK' : '\n' + failures + ' FAILED');
process.exit(failures === 0 ? 0 : 1);
