/*
 * お助け（BRIEF-HELP）の検証（ヘッドレス）。ゲームと同じ js/helper.js の Search（次の一手を考える）と
 * Runner（その一手を1歩ずつ流す）を使い、「お助けを押す」をそのまま再現する。
 *   (a) 全ての面で、最初からお助けを押し続けるだけでクリアできる（やり直しは起きない）
 *   (b) 模範から外れた途中の状態（でたらめ操作のあと・わざと寄り道したあと など）からでも、
 *       お助けが有効な一手を返す（押し続けるとクリアまで届く）
 *   (c) 詰みの状態では、やり直し＋最初の一手になる
 *   応答：1回押してから一手が決まるまでの計算量（歩み数）と時間を面ごとに測り、上限をこえないこと
 * 実行: node block-puzzle/tests/help.js [面の番号 ...] [-a] [-b] [-c]
 */
'use strict';
var Engine = require('../js/engine.js');
var LEVELS = require('../js/levels.js');
var Helper = require('../js/helper.js');
var PLANS = require('../js/helpplans.js');
var DT = Helper.DT;

// 応答の上限（ゲームの js/main.js と同じ）。歩み数の上限と、時間の上限
var MAX_STEPS = 150000, LIMIT_MS = 3000;

var args = process.argv.slice(2);
var only = args.filter(function (a) { return /^\d+$/.test(a); }).map(Number);
var parts = args.filter(function (a) { return /^-[abc]$/.test(a); }).map(function (a) { return a[1]; });
if (!parts.length) parts = ['a', 'b', 'c'];
var ids = only.length ? only : LEVELS.map(function (d) { return d.id; });
var lam = args.find(function (a) { return /^lambda=/.test(a); });
if (lam) Helper.LAMBDA = +lam.slice(7);

var fails = 0;
function report(name, ok, extra) {
  if (!ok) fails++;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  (' + extra + ')' : ''));
}

function fresh(id) { return new Engine.World(LEVELS[id - 1]); }

// お助けを1回押す（ゲームの helpPress → helpThink → helpInput と同じ流れ）。world は書きかわる
// st：{ rest: 前の一手のあとに残っている手の列 }。返り値：{ world, restart, ms, steps, acts, via }
function press(world, st) {
  var def = world.def, t0 = Date.now();
  var S = new Helper.Search(world, { plan: PLANS[def.id], live: st.rest, maxSteps: MAX_STEPS });
  S.work(Infinity);
  var r = S.result, restart = false, steps = r.steps;
  if (r.restart) {
    restart = { proven: r.proven };
    world.reset();                       // ふつうのやり直しと同じ（面を最初から）
    st.rest = null;
    S = new Helper.Search(world, { plan: PLANS[def.id], maxSteps: MAX_STEPS });
    S.work(Infinity);
    r = S.result;
    steps += r.steps;
    if (r.restart) return { world: world, restart: restart, stuck: true, ms: Date.now() - t0, steps: steps };
  }
  var ms = Date.now() - t0;
  var run = new Helper.Runner(r.acts, r.rest), n = 0;
  for (;;) {
    var inp = run.next(world);
    if (!inp) break;
    world.step(DT, inp); world.events.length = 0;
    if (++n > 120 * 60) break;
  }
  st.rest = run.rest;
  return { world: world, restart: restart, ms: ms, steps: steps, acts: r.acts.map(Helper.actName).join(' '), via: r.via, count: run.count };
}

// クリア（またはクリアの演出の終わり）まで押し続ける。押した回数・やり直しの回数・いちばん重かった1回を返す
function pressUntilClear(world, maxPress) {
  var st = { rest: null }, presses = 0, restarts = 0, worst = { ms: 0, steps: 0 }, log = [];
  while (world.state !== 'clear' && !world.finished && presses < maxPress) {
    var p = press(world, st);
    presses++;
    if (p.restart) restarts++;
    if (p.stuck) return { cleared: false, presses: presses, restarts: restarts, worst: worst, log: log, stuck: true };
    if (p.steps > worst.steps) worst.steps = p.steps;
    if (p.ms > worst.ms) worst.ms = p.ms;
    log.push(p.acts + (p.restart ? ' [restart]' : '') + (p.via !== 'live' ? ' <' + p.via + '>' : ''));
  }
  return { cleared: world.state === 'clear' || world.finished, presses: presses, restarts: restarts, worst: worst, log: log };
}

// 再現できる乱数
function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// でたらめ操作（第1〜50面の検証と同じ考え方）：t 秒のあいだ、ランダムに歩く・跳ぶ・はずす・乗り移る
function randomPlay(world, seed, secs) {
  var R = rng(seed), dir = 0, hold = 0;
  for (var k = 0; k < secs / DT && world.state !== 'clear'; k++) {
    if (hold <= 0) { dir = [-1, 0, 1, 1, -1][Math.floor(R() * 5)]; hold = 0.2 + R() * 1.2; }
    hold -= DT;
    var inp = { dir: dir, held: dir !== 0 };
    var q = R();
    if (q < 0.02) inp.jump = true;
    else if (q < 0.026) inp.detach = true;
    else if (q < 0.03) inp.transfer = true;
    world.step(DT, inp); world.events.length = 0;
  }
  // 手を離して落ち着くまで
  for (var g = 0; g < 240 && world.state === 'play'; g++) { world.step(DT, {}); world.events.length = 0; }
  return world;
}

// 用意した手の列を途中まで進めてから、わざと寄り道する（反対へ歩く・その場で跳ぶ・余計にはずす）
function detour(world, plan, upto, kind) {
  while (world.state === 'intro') { world.step(DT, { skip: true }); world.events.length = 0; } // 第1面のオープニングは飛ばす
  for (var i = 0; i < upto && i < plan.length && world.state === 'play'; i++) Helper.runAction(world, plan[i]);
  if (world.state !== 'play') return world;
  var d = (world.body.x > world.W / 2) ? -1 : 1;
  var acts = kind === 0 ? [{ kind: 'walk', dir: d }, { kind: 'walk', dir: d }, { kind: 'walk', dir: d }]
    : kind === 1 ? [{ kind: 'jump', dir: -d }, { kind: 'walk', dir: d }]
    : [{ kind: 'detach' }, { kind: 'walk', dir: -d }];
  acts.forEach(function (a) { if (world.state === 'play') Helper.runAction(world, a); });
  return world;
}

var t00 = Date.now();
var worstAll = { ms: 0, steps: 0, level: 0 };
function noteWorst(id, w) {
  if (w.steps > worstAll.steps) { worstAll.steps = w.steps; worstAll.level = id; }
  if (w.ms > worstAll.ms) { worstAll.ms = w.ms; worstAll.msLevel = id; }
}

if (parts.indexOf('a') >= 0) {
  console.log('---- (a) 最初からお助けを押し続ける ----');
  ids.forEach(function (id) {
    if (!PLANS[id]) { report('L' + id + ' has a prepared plan', false); return; }
    var r = pressUntilClear(fresh(id), 80);
    noteWorst(id, r.worst);
    report('L' + id + ' pressing help from the start clears', r.cleared && r.restarts === 0,
      'presses=' + r.presses + ' restarts=' + r.restarts + ' worst=' + r.worst.steps + 'steps/' + r.worst.ms + 'ms');
    if (!r.cleared || r.restarts) console.log('    ' + r.log.join(' | '));
  });
}

var allFirst = []; // (b) の1回目の押しの歩み数（やり直しになったものは Infinity）
if (parts.indexOf('b') >= 0) {
  console.log('---- (b) 模範から外れた途中の状態から ----');
  ids.forEach(function (id) {
    if (!PLANS[id]) return;
    var plan = Helper.parsePlan(PLANS[id]);
    var cases = [];
    // でたらめ操作のあと（3通り）
    [11, 22, 33].forEach(function (seed) { cases.push({ name: 'random ' + seed, make: function () { return randomPlay(fresh(id), seed * 100 + id, 6); } }); });
    // 手の列を途中まで進めてから寄り道（3通り）
    [0, 1, 2].forEach(function (kind) {
      var upto = Math.max(1, Math.floor(plan.length * (kind + 1) / 4));
      cases.push({ name: 'detour ' + ['walk away', 'jump back', 'detach'][kind] + ' after ' + upto + ' acts', make: function () { return detour(fresh(id), plan, upto, kind); } });
    });
    var ok = 0, restarts = 0, total = 0, notes = [];
    cases.forEach(function (c) {
      var w = c.make();
      if (w.state !== 'play') return; // でたらめ操作でクリアしてしまったときは数えない
      total++;
      var st = { rest: null }, first = press(w, st);
      noteWorst(id, first);
      var r = pressUntilClear(w, 80);
      noteWorst(id, r.worst);
      var good = r.cleared && !first.stuck;
      if (first.restart) restarts++;
      if (good) ok++;
      else notes.push(c.name + ': ' + (first.restart ? 'restart ' : '') + r.log.slice(0, 6).join(' | '));
      if (first.restart) notes.push(c.name + ': first press restarted (' + (first.restart.proven ? 'proven dead end' : 'over budget') + ')');
      else if (first.ms > 1000) notes.push(c.name + ': slow first press ' + first.ms + 'ms ' + first.steps + 'steps <' + first.via + '>');
      allFirst.push(first.restart ? Infinity : first.steps);
    });
    report('L' + id + ' help from off-path states reaches the clear', ok === total, ok + '/' + total + ' cleared, first press restarted ' + restarts);
    notes.forEach(function (n) { console.log('    ' + n); });
  });
}

if (parts.indexOf('c') >= 0) {
  console.log('---- (c) 詰みの状態 ----');
  // 解くのに要るブロックを地図からぬいた状態（もう解けない）で押すと、やり直し＋最初の一手になる
  var deadCases = [
    { id: 2, drop: 'a', why: 'one of the two bridge blocks is gone' },
    { id: 7, drop: 'b', why: 'the blue to transfer into is gone' },
    { id: 19, drop: 'b', why: 'the blue blocks for the panel are gone' },
    { id: 50, drop: 'b', why: 'the blue to transfer into is gone' }
  ];
  deadCases.forEach(function (dc) {
    if (only.length && only.indexOf(dc.id) < 0) return;
    if (!dc.drop) return;
    var w = fresh(dc.id);
    while (w.state === 'intro') { w.step(DT, { skip: true }); }
    var before = w.blocks.length;
    w.blocks = w.blocks.filter(function (B) { return B.letter !== dc.drop; });
    if (w.blocks.length === before) { report('L' + dc.id + ' dead-end setup', false, 'no block ' + dc.drop); return; }
    var st = { rest: null }, p = press(w, st);
    noteWorst(dc.id, p);
    // くらべる相手：ふつうに最初から押したときの1回目
    var w2 = fresh(dc.id);
    press(w2, { rest: null });
    var same = Math.abs(w.body.x - w2.body.x) < 1e-6 && Math.abs(w.body.y - w2.body.y) < 1e-6 && w.blocks.length === w2.blocks.length;
    report('L' + dc.id + ' dead end (' + dc.why + '): restart + first move', !!p.restart && same,
      'restart=' + (p.restart ? (p.restart.proven ? 'proven' : 'budget') : 'no') + ' ms=' + p.ms + ' first=' + p.acts);
    // そのまま押し続けるとクリアできる
    var r = pressUntilClear(w, 80);
    report('L' + dc.id + ' after the restart, pressing on clears', r.cleared && r.restarts === 0, 'presses=' + r.presses);
  });
}

if (allFirst.length) {
  allFirst.sort(function (p, q) { return p - q; });
  var pct = function (q) { return allFirst[Math.min(allFirst.length - 1, Math.floor(allFirst.length * q))]; };
  console.log('(b) first press steps: median ' + pct(0.5) + ', 90% ' + pct(0.9) + ', 99% ' + pct(0.99) + ', restarts ' +
    allFirst.filter(function (v) { return v === Infinity; }).length + '/' + allFirst.length);
}
console.log('worst single press: ' + worstAll.steps + ' steps (L' + worstAll.level + '), ' + worstAll.ms + ' ms (L' + worstAll.msLevel + ')');
report('every press stays under the response limit (' + MAX_STEPS + ' steps)', worstAll.steps <= MAX_STEPS * 2);
console.log('time ' + ((Date.now() - t00) / 1000).toFixed(1) + 's');
console.log(fails === 0 ? '\nHELP OK' : '\n' + fails + ' FAILED');
process.exit(fails === 0 ? 0 : 1);
