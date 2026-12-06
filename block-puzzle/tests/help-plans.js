/*
 * お助け（BRIEF-HELP）の事前計算：面ごとの「最初からクリアまでの手の列」（js/helpplans.js）を作る・確かめる。
 *   確かめる（ふだん）: node block-puzzle/tests/help-plans.js [面の番号 ...]
 *       js/helpplans.js の手の列を面の最初から流して、全部の面でクリアまで届くか（数秒）
 *   作りなおす: node block-puzzle/tests/help-plans.js --build [面の番号 ...] [b=5000] [g=5000]
 *       ① 幅優先（手の種類は js/helper.js の actionsFor と同じ。調べる状態の数に上限 b）
 *       ② だめなら、模範解答（tests/browser.js の台本）を流したときの目じるしの列を道しるべにした最良優先（上限 g）
 *       ③ それでもだめな面は、下の HAND（模範解答の流れを手でなぞって作った手の列）
 *       作った手の列は、流して確かめてから js/helpplans.js に書く（指定しなかった面は今のまま）。重い面は数分かかる
 */
'use strict';
var fs = require('fs');
var path = require('path');
var Engine = require('../js/engine.js');
var LEVELS = require('../js/levels.js');
var H = require('../js/helper.js');
var DT = H.DT;
var OUT = path.resolve(__dirname, '../js/helpplans.js');

// 探索では見つからなかった面の手の列（模範解答の流れを手でなぞった）
var HAND = {
  // 2つ拾って右の壁まで→2つ落として身軽に→跳んで右の縦穴の2つを拾う→左へ跳んで2つ落とす→ゴールへ
  6: 'walkL walkL goto15 detach detach jumpR leapR jumpL detach detach goto1',
  // 赤くなって赤を拾う→跳んで、風に流される前に空中で青へ乗り移る（flyR0）→あとは探索の続き
  34: 'walkL walkL walkR walkR walkR flyR0 climbR hopR wait jumpR leapR'
};

var args = process.argv.slice(2);
var build = args.indexOf('--build') >= 0;
var only = args.filter(function (a) { return /^\d+$/.test(a); }).map(Number);
var num = function (k, d) { var a = args.find(function (s) { return s.indexOf(k + '=') === 0; }); return a ? +a.slice(k.length + 1) : d; };
var ids = only.length ? only : LEVELS.map(function (d) { return d.id; });

function start(id) { var w = new Engine.World(LEVELS[id - 1]); while (w.state === 'intro') w.step(DT, { skip: true }); w.events.length = 0; return w; }
function clears(id, plan) { var w = start(id); for (var i = 0; i < plan.length; i++) if (H.runAction(w, plan[i]).cleared) return i === plan.length - 1; return false; }

function bfs(id, cap) {
  var w = start(id), seen = new Set([H.stateKey(w)]), q = [{ w: w, path: [] }], qi = 0;
  while (qi < q.length && qi < cap) {
    var n = q[qi++], acts = H.actionsFor(n.w);
    for (var a = 0; a < acts.length; a++) {
      var c = H.cloneWorld(n.w), r = H.runAction(c, acts[a]), p = n.path.concat([acts[a]]);
      if (r.cleared) return p;
      var k = H.stateKey(c); if (seen.has(k)) continue; seen.add(k);
      q.push({ w: c, path: p });
    }
  }
  return null;
}

// 模範解答の台本（tests/browser.js の SOL）を流して、目じるしの列を作る
function loadSols() {
  var src = fs.readFileSync(path.resolve(__dirname, 'browser.js'), 'utf8');
  var at = src.indexOf('const SOL = `');
  var solSrc = src.slice(at + 13, src.indexOf('`;', at));
  var saved = global.window; global.window = {};
  (0, eval)(solSrc);
  var sols = global.window.__SOL; global.window = saved;
  return sols;
}
function milestones(id, script) {
  var w = start(id), out = [];
  function rec() { var m = H.sigFine(w); if (out[out.length - 1] !== m) out.push(m); }
  rec();
  for (var s = 0; s < script.length && w.state === 'play'; s++) {
    var st = script[s];
    if (st.jump || st.detach || st.transfer) { w.step(DT, { dir: st.dir || 0, held: !!st.dir, jump: !!st.jump, detach: !!st.detach, flickDir: st.flickDir || 0, transfer: !!st.transfer }); rec(); continue; }
    if (st.until) { var n = 0; while (!st.until(w) && n * DT < (st.max || 10) && w.state === 'play') { w.step(DT, { dir: st.dir || 0, held: !!st.dir || !!st.held }); rec(); n++; } continue; }
    var k = Math.round((st.t || st.wait || st.still || 0) / DT);
    for (var j = 0; j < k && w.state === 'play'; j++) { w.step(DT, { dir: st.dir || 0, held: !!st.dir || !!st.still }); rec(); }
  }
  return out;
}
// f の小さい順に取り出す入れ物
function Heap() { this.a = []; }
Heap.prototype.push = function (x) { var a = this.a; a.push(x); var i = a.length - 1; while (i > 0) { var q = (i - 1) >> 1; if (a[q].f <= a[i].f) break; var t = a[q]; a[q] = a[i]; a[i] = t; i = q; } };
Heap.prototype.pop = function () {
  var a = this.a, top = a[0], last = a.pop();
  if (a.length) { a[0] = last; for (var i = 0; ;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l].f < a[m].f) m = l; if (r < a.length && a[r].f < a[m].f) m = r; if (m === i) break; var t = a[m]; a[m] = a[i]; a[i] = t; i = m; } }
  return top;
};
function guided(id, script, cap) {
  var M = milestones(id, script), idx = {};
  M.forEach(function (m, i) { idx[m] = i; });
  var w = start(id), seen = new Set([H.stateKey(w)]), heap = new Heap(), nodes = 0, seq = 0;
  heap.push({ w: w, path: [], lv: 0, f: 0 });
  while (heap.a.length && nodes < cap) {
    var n = heap.pop(); nodes++;
    var acts = H.actionsFor(n.w);
    for (var a = 0; a < acts.length; a++) {
      var c = H.cloneWorld(n.w), r = H.runAction(c, acts[a]), p = n.path.concat([acts[a]]);
      if (r.cleared) return p;
      var k = H.stateKey(c); if (seen.has(k)) continue; seen.add(k);
      var lv = idx[H.sigFine(c)]; lv = lv === undefined ? n.lv : Math.max(n.lv, lv);
      heap.push({ w: c, path: p, lv: lv, f: p.length - 0.5 * lv + (seq++) * 1e-9 });
    }
  }
  return null;
}

function write(plans) {
  var keys = Object.keys(plans).map(Number).sort(function (a, b) { return a - b; });
  var body = keys.map(function (i) { return '    ' + i + ": '" + plans[i] + "'"; }).join(',\n');
  var src = '/*\n' +
    ' * ブロック合体パズル — お助け（BRIEF-HELP）：面ごとに前もって用意した「最初からクリアまでの手の列」。\n' +
    ' * tests/help-plans.js --build で作る（幅優先の探索。重い面は模範解答の流れを道しるべにした探索。第6・34面は手で作った列）。\n' +
    ' * お助けはこれをそのまま再生するのではなく、今の状態から「この列のどこに合流すればクリアまで届くか」を\n' +
    ' * 実際に流して確かめるのに使う（js/helper.js の Search）。手の名前は js/helper.js の parseAct を見る。\n' +
    ' */\n' +
    '(function (root) {\n' +
    "  'use strict';\n" +
    '  var HELP_PLANS = {\n' + body + '\n  };\n' +
    "  if (typeof module !== 'undefined' && module.exports) module.exports = HELP_PLANS;\n" +
    '  root.BP = root.BP || {};\n' +
    '  root.BP.HELP_PLANS = HELP_PLANS;\n' +
    "})(typeof window !== 'undefined' ? window : globalThis);\n";
  fs.writeFileSync(OUT, src);
}

var PLANS = {};
try { PLANS = Object.assign({}, require('../js/helpplans.js')); } catch (e) { /* まだない */ }
var fails = 0, t00 = Date.now();

if (build) {
  var sols = loadSols(), capB = num('b', 5000), capG = num('g', 5000);
  ids.forEach(function (id) {
    var t0 = Date.now(), p = null, how = '';
    if (HAND[id]) { p = H.parsePlan(HAND[id]); how = 'hand'; }
    if (!p) { p = bfs(id, capB); how = 'bfs'; }
    if (!p && sols[id]) { p = guided(id, sols[id], capG); how = 'guided'; }
    var ok = !!p && clears(id, p);
    if (ok) PLANS[id] = p.map(H.actName).join(' ');
    else fails++;
    console.log((ok ? 'L' + id + ' ' + how + ' len=' + p.length : 'L' + id + ' FAIL') + ' ' + (Date.now() - t0) + 'ms' + (ok ? '  ' + PLANS[id] : ''));
    write(PLANS); // 1面ごとに書く（とちゅうで止めても、できた所までは残る）
  });
} else {
  ids.forEach(function (id) {
    var p = PLANS[id] ? H.parsePlan(PLANS[id]) : null, ok = !!p && clears(id, p);
    if (!ok) fails++;
    console.log((ok ? 'PASS  ' : 'FAIL  ') + 'L' + id + ' prepared plan clears from the start' + (p ? '  (' + p.length + ' acts' + (HAND[id] ? ', hand-made' : '') + ')' : '  (none)'));
  });
}
console.log('time ' + ((Date.now() - t00) / 1000).toFixed(1) + 's');
console.log(fails === 0 ? '\nHELP PLANS OK' : '\n' + fails + ' FAILED');
process.exit(fails === 0 ? 0 : 1);
