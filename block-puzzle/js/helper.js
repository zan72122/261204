/*
 * ブロック合体パズル — お助け（BRIEF-HELP）：今の状態から「最善の次の一手」を計算する
 * 描画・入力に依存しない。ブラウザでは window.BP.Helper、Node では module.exports で使える。
 *
 * 一手（アクション）＝ 指の操作1回分のまとまり。どれも「入力を1歩ずつ返す小さなプログラム」で、
 * 探索（世界の写しの上で試す）と本番（本物のゲームループに流す）で同じものを使う。だから探索で
 * 見つけた手は、本番でも同じ結果になる（エンジンは 1/120 秒の固定の歩みで、決まった入力には決まった結果）。
 *   walk  ：右／左へ歩く（となりのマスの位置まで。押す・合体も歩くことで起きる）        名前 walkR / walkL
 *   jump  ：その場で跳ぶ／右・左へ跳ぶ（着地まで向きを保つ）                            jumpUp / jumpR / jumpL
 *           少しだけ寄る短い跳び（hopR / hopL）、まっすぐ上に跳んでから寄る跳び（climbR / climbL：縦穴から出るとき）
 *           跳んでいるとちゅうで、乗り移れるようになったらすぐ乗り移る跳び（flyR3 など。用意した手の列だけで使う）
 *   leap  ：右／左へ走っていって、足場のはしで跳ぶ                                      leapR / leapL
 *   detach：はずす（最後にくっついたものから）                                          detach
 *   tap   ：となりの違う色のブロックに乗り移る                                          tap3（3 はブロックの番号）
 *   wait  ：世界ぜんぶ（ブロック・シーソー・板）が落ち着くまで待つ                      wait
 *   goto  ：決まった位置まで歩く（手の列のとちゅうから続けるとき）                      goto12
 * どの手も、最後は体が止まるまで待つ。世界がまだ動いていれば、お助けの1回の中で手の列の続きもする（Runner）。
 */
(function (root) {
  'use strict';

  var Engine = root.BP && root.BP.Engine;
  if (!Engine && typeof require === 'function') Engine = require('./engine.js');
  var CFG = Engine.CFG;
  var DT = 1 / 120;

  /* ---------- 世界の写し ---------- */
  // World の中身をまるごと写す（同じものを指している所は写しでも同じものを指す）。面の定義（def）だけは共有
  function cloneWorld(w) {
    var seen = new Map();
    function cp(v) {
      if (v === null || typeof v !== 'object') return v;
      var s = seen.get(v);
      if (s) return s;
      var out, i;
      if (ArrayBuffer.isView(v)) { out = v.slice(); seen.set(v, out); return out; }
      if (Array.isArray(v)) {
        out = new Array(v.length); seen.set(v, out);
        for (i = 0; i < v.length; i++) out[i] = cp(v[i]);
        return out;
      }
      out = Object.create(Object.getPrototypeOf(v)); seen.set(v, out);
      for (var k in v) {
        if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
        out[k] = (v === w && k === 'def') ? v[k] : cp(v[k]);
      }
      return out;
    }
    var c = cp(w);
    c.events = [];
    return c;
  }

  /* ---------- 一手のプログラム ---------- */
  var STILL = { dir: 0, held: true };
  var SETTLE_MAX = 4.0, ACT_MAX = 3.0, GOTO_MAX = 8.0, WAIT_MAX = 8.0;

  // 落ち着いたか。体：止まって地面にいる（3歩続けて）。世界：ブロック・シーソー・板も止まり、はずした直後の待ち時間も終わっている
  function Quiet() { this.pb = null; this.pw = null; this.nb = 0; this.nw = 0; }
  Quiet.prototype.check = function (w) {
    var b = w.body, i;
    var sb = [b.x, b.y], sw = [];
    for (i = 0; i < w.blocks.length; i++) sw.push(w.blocks[i].x, w.blocks[i].y);
    for (i = 0; i < w.platforms.length; i++) sw.push(w.platforms[i].off);
    var stillB = !!this.pb && Math.abs(sb[0] - this.pb[0]) < 1e-4 && Math.abs(sb[1] - this.pb[1]) < 1e-4;
    var stillW = !!this.pw && sw.length === this.pw.length;
    if (stillW) for (i = 0; i < sw.length; i++) if (Math.abs(sw[i] - this.pw[i]) > 1e-4) { stillW = false; break; }
    if (stillW) for (i = 0; i < w.blocks.length; i++) if (w.blocks[i].locked && w.time < w.blocks[i].cooldownUntil) { stillW = false; break; }
    this.pb = sb; this.pw = sw;
    this.nb = stillB && b.grounded && !b.knock && Math.abs(b.vx) < 1e-3 ? this.nb + 1 : 0;
    this.nw = stillW ? this.nw + 1 : 0;
    return this.nb >= 3;
  };
  Quiet.prototype.world = function () { return this.nw >= 3; };

  function blockCenter(w, B) {
    var c = w.blockAbs(B), sx = 0, sy = 0;
    for (var i = 0; i < c.length; i++) { sx += c[i][0] + 0.5; sy += c[i][1] + 0.5; }
    return { x: sx / c.length, y: sy / c.length };
  }

  // act → プログラム（next(w) が1歩ぶんの入力を返す。終わったら null）
  function Program(act) {
    this.act = act;
    this.phase = 'go';
    this.t = 0;
    this.q = new Quiet();
    this.started = false;
    this.air = false;
    this.done = false;
  }
  Program.prototype.settle = function () { this.phase = 'settle'; this.t = 0; };
  Program.prototype.next = function (w) {
    // 第1面のオープニング（主人公が跳んでくる）の間は、飛ばす入力だけを出す
    if (!this.done && w.state === 'intro') return { skip: true };
    if (this.done || w.state !== 'play') { this.done = true; return null; }
    if (!this.started) {
      this.started = true;
      this.x0 = w.body.x; this.lastX = w.body.x; this.stall = 0;
      if (this.act.kind === 'walk') this.target = Math.round(w.body.x + this.act.dir * 0.75);
    }
    var a = this.act, b = w.body, d = a.dir || 0, inp;
    this.t += DT;
    if (this.phase === 'settle') {
      var bq = this.q.check(w);
      // 待つ手は、体だけでなく世界ぜんぶが落ち着くまで待つ
      if ((bq && (this.act.kind !== 'wait' || this.q.world())) || this.t > (this.act.kind === 'wait' ? WAIT_MAX : SETTLE_MAX)) { this.done = true; this.worldQuiet = this.q.world(); return null; }
      return STILL;
    }
    // 進んでいるか（壁・重いものに当たって進めないときは早めにやめる）
    if (Math.abs(b.x - this.lastX) > 0.02) { this.lastX = b.x; this.stall = 0; } else this.stall += DT;
    if (this.t > (a.kind === 'goto' ? GOTO_MAX : ACT_MAX)) { this.settle(); return STILL; }
    switch (a.kind) {
      case 'walk': {
        var stop = b.grounded ? b.vx * b.vx / (2 * CFG.DECEL_GROUND) : 0;
        if ((b.x + d * stop - this.target) * d >= -0.01 || this.stall > 0.3) { this.settle(); return STILL; }
        return { dir: d, held: true };
      }
      case 'jump': {
        if (this.t <= DT + 1e-9) return a.late ? { dir: 0, held: true, jump: true } : { dir: d, held: true, jump: true, flickDir: d };
        if (!b.grounded) this.air = true;
        // 跳んでいるとちゅうで、乗り移れるようになったらすぐ乗り移る（風で流される面など。手の名前は flyR3 のように）
        if (a.fly !== undefined && this.air && !this.flew) {
          var F = null;
          for (var fi = 0; fi < w.blocks.length; fi++) if (w.blocks[fi].id === a.fly) F = w.blocks[fi];
          if (F && w.canTransferTo(F)) { this.flew = true; var fc = blockCenter(w, F); return { dir: d, held: !!d, tap: { x: fc.x, y: fc.y } }; }
        }
        if (this.air && b.grounded) { this.settle(); return STILL; }
        if (!this.air && this.t > 0.3) { this.settle(); return STILL; } // 跳べなかった
        if (a.short && this.t > a.short) return STILL;
        if (a.late && this.t < a.late) return STILL;   // まっすぐ上に跳んでから、横へ（縦穴から出るとき）
        return d ? { dir: d, held: true } : STILL;
      }
      case 'leap': {
        if (this.phase === 'go') {
          if (!b.grounded) { this.phase = 'fly'; this.flyT = 0; return { dir: d, held: true, jump: true, flickDir: d }; }
          if (this.stall > 0.3 || Math.abs(b.x - this.x0) > 14) { this.settle(); return STILL; }
          return { dir: d, held: true };
        }
        this.flyT += DT;
        if (!b.grounded) this.air = true;
        if ((this.air && b.grounded) || this.flyT > ACT_MAX) { this.settle(); return STILL; }
        return { dir: d, held: true };
      }
      case 'goto': {
        // 決まった位置（マス）まで歩く。手の列の続きを、その手を始めた位置から始めるために使う
        var gd = a.x > this.x0 ? 1 : -1;
        var gs = b.grounded ? b.vx * b.vx / (2 * CFG.DECEL_GROUND) : 0;
        if (Math.abs(a.x - this.x0) < 0.02 || (b.x + gd * gs - a.x) * gd >= -0.01 || this.stall > 0.3) { this.settle(); return STILL; }
        return { dir: gd, held: true };
      }
      case 'detach':
        this.settle();
        return { dir: 0, held: true, detach: true };
      case 'wait':
        this.settle();
        return STILL;
      case 'tap': {
        var T = null;
        for (var i = 0; i < w.blocks.length; i++) if (w.blocks[i].id === a.id) T = w.blocks[i];
        this.settle();
        if (!T) return STILL;
        var c = blockCenter(w, T);
        return { dir: 0, held: true, tap: { x: c.x, y: c.y } };
      }
    }
    this.settle();
    return STILL;
  };

  // 写しの上で一手を最後まで流す。クリアしたら true
  function runAction(w, act) {
    var p = new Program(act), n = 0;
    for (;;) {
      var inp = p.next(w);
      if (!inp) break;
      w.step(DT, inp);
      w.events.length = 0;
      n++;
      if (w.state === 'clear') return { cleared: true, steps: n, quiet: true };
    }
    return { cleared: w.state === 'clear', steps: n, quiet: !!p.worldQuiet };
  }

  /* ---------- 状態の見出し（同じ状態を2度調べないため） ---------- */
  function r2(v) { return Math.round(v * 2); }
  function stateKey(w) {
    var b = w.body, s = [r2(b.x), r2(b.y), b.color];
    for (var i = 0; i < b.pieces.length; i++) s.push(b.pieces[i].id);
    s.push('|');
    var bl = w.blocks.slice().sort(function (p, q) { return p.id - q.id; });
    for (var j = 0; j < bl.length; j++) {
      var B = bl[j];
      s.push(B.id + ':' + r2(B.x) + ',' + r2(B.y) + B.color[0] + (B.locked ? 'L' : '') + (B.armed ? '' : 'u') + (B.cells.length > 1 ? 'n' + B.cells.length : ''));
    }
    if (w.seesaw) s.push('s' + r2(w.seesaw.d));
    if (w.sw) s.push('w' + (w.sw.active ? 1 : 0));
    for (var k = 0; k < w.panels.length; k++) if (w.panels[k].broken) s.push('p' + k);
    return s.join(' ');
  }

  // その状態でできる手の一覧
  function actionsFor(w) {
    var out = [
      { kind: 'walk', dir: 1 }, { kind: 'walk', dir: -1 },
      { kind: 'jump', dir: 0 },
      { kind: 'jump', dir: 1 }, { kind: 'jump', dir: -1 },
      { kind: 'jump', dir: 1, short: 0.12 }, { kind: 'jump', dir: -1, short: 0.12 },
      { kind: 'jump', dir: 1, late: 0.3 }, { kind: 'jump', dir: -1, late: 0.3 },
      { kind: 'leap', dir: 1 }, { kind: 'leap', dir: -1 }
    ];
    out.push({ kind: 'wait' });
    if (w.body.pieces.length) out.push({ kind: 'detach' });
    var ts = w.transferTargets();
    for (var i = 0; i < ts.length; i++) out.push({ kind: 'tap', id: ts[i].id });
    return out;
  }

  function actName(a) {
    if (!a) return '-';
    var d = a.dir > 0 ? 'R' : a.dir < 0 ? 'L' : '';
    if (a.kind === 'walk') return 'walk' + d;
    if (a.kind === 'jump') return a.fly !== undefined ? 'fly' + (d || 'Up') + a.fly : (a.short ? 'hop' : a.late ? 'climb' : 'jump') + (d || 'Up');
    if (a.kind === 'leap') return 'leap' + d;
    if (a.kind === 'detach') return 'detach';
    if (a.kind === 'tap') return 'tap' + a.id;
    if (a.kind === 'goto') return 'goto' + (Math.round(a.x * 100) / 100);
    return a.kind;
  }

  // 手の名前 → 手（前もって用意した手の列は、名前の列で持っている）
  function parseAct(str) {
    var m;
    if (str === 'detach') return { kind: 'detach' };
    if (str === 'wait') return { kind: 'wait' };
    if ((m = /^tap(\d+)$/.exec(str))) return { kind: 'tap', id: +m[1] };
    if ((m = /^goto(-?[\d.]+)$/.exec(str))) return { kind: 'goto', x: +m[1] };
    if ((m = /^fly(R|L|Up)(\d+)$/.exec(str))) return { kind: 'jump', dir: m[1] === 'R' ? 1 : m[1] === 'L' ? -1 : 0, fly: +m[2] };
    if ((m = /^(walk|jump|hop|climb|leap)(R|L|Up)$/.exec(str))) {
      var d = m[2] === 'R' ? 1 : m[2] === 'L' ? -1 : 0;
      if (m[1] === 'hop') return { kind: 'jump', dir: d, short: 0.12 };
      if (m[1] === 'climb') return { kind: 'jump', dir: d, late: 0.3 };
      return { kind: m[1], dir: d };
    }
    throw new Error('bad action: ' + str);
  }
  function parsePlan(str) {
    str = (str || '').trim();
    return str ? str.split(/\s+/).map(parseAct) : [];
  }

  /* ---------- 次の一手の探索 ---------- */
  // 小さい順に取り出せる入れ物（f が同じなら先に入れたものから）
  function Heap() { this.a = []; }
  Heap.prototype.size = function () { return this.a.length; };
  Heap.prototype.less = function (p, q) { return p.f < q.f || (p.f === q.f && p.seq < q.seq); };
  Heap.prototype.push = function (x) {
    var a = this.a, i = a.length; a.push(x);
    while (i > 0) { var pi = (i - 1) >> 1; if (!this.less(a[i], a[pi])) break; var t = a[pi]; a[pi] = a[i]; a[i] = t; i = pi; }
  };
  Heap.prototype.pop = function () {
    var a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      for (var i = 0; ;) {
        var l = 2 * i + 1, r = l + 1, m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        var t = a[m]; a[m] = a[i]; a[i] = t; i = m;
      }
    }
    return top;
  };

  // 合流の目じるし：体の色・くっついているもの・割れたパネル・スイッチ（体の位置やバラのブロックの位置は入れない）
  // （くっついているものは順番を問わない。はずす順は、実際に流して確かめるときに効いてくる）
  function sig(w) {
    var b = w.body, s = b.color + ':' + b.coreId, ids = [];
    for (var i = 0; i < b.pieces.length; i++) ids.push(b.pieces[i].id);
    ids.sort(function (p, q) { return p - q; });
    s += ',' + ids.join(',') + '|';
    for (var k = 0; k < w.panels.length; k++) s += w.panels[k].broken ? '1' : '0';
    if (w.sw) s += w.sw.active ? 'w' : '-';
    return s;
  }
  // 形の目じるし：どのブロックかは問わず、体の色と形（芯から見たマスの並び）・割れたパネル・スイッチ。
  // 同じ形のブロックがいくつもある面で、手の列とちがうブロックを集めても合流できるように
  function sigShape(w) {
    var b = w.body, rel = w.bodyRel(), cs = [];
    for (var i = 0; i < rel.length; i++) cs.push(rel[i][0] + ',' + rel[i][1]);
    cs.sort();
    var s = b.color + ':' + cs.join(' ') + '|';
    for (var k = 0; k < w.panels.length; k++) s += w.panels[k].broken ? '1' : '0';
    if (w.sw) s += w.sw.active ? 'w' : '-';
    return s;
  }
  // 細かい目じるし：上に加えて、バラのブロックの位置（マス単位）とシーソーの傾き
  function sigFine(w) {
    var s = sig(w) + '|';
    var bl = w.blocks.slice().sort(function (p, q) { return p.id - q.id; });
    for (var i = 0; i < bl.length; i++) s += bl[i].id + ':' + Math.round(bl[i].x) + ',' + Math.round(bl[i].y) + bl[i].color[0] + ' ';
    if (w.seesaw) s += 's' + Math.round(w.seesaw.d);
    return s;
  }

  // 面の最初から手の列を流して、各手の前の目じるしと体の位置を覚える（面ごとに1回）
  var refCache = {};
  function refInfo(def, plan) {
    var key = def.id + '|' + plan.map(actName).join(' ');
    if (refCache[key]) return refCache[key];
    var w = new Engine.World(def), info = { plan: plan, sig: [], fine: [], shape: [], x: [], y: [], ok: false };
    for (var g = 0; g < 1000 && w.state === 'intro'; g++) { w.step(DT, { skip: true }); w.events.length = 0; }
    for (var i = 0; i < plan.length; i++) {
      info.sig.push(sig(w)); info.fine.push(sigFine(w)); info.shape.push(sigShape(w)); info.x.push(w.body.x); info.y.push(w.body.y);
      if (runAction(w, plan[i]).cleared) { info.ok = i === plan.length - 1; break; }
    }
    refCache[key] = info;
    return info;
  }

  // 写しの上で手の列を流す。クリアに届けば使った歩み数、届かなければ -歩み数
  function replay(w0, plan) {
    var w = cloneWorld(w0), n = 0;
    for (var i = 0; i < plan.length; i++) {
      var r = runAction(w, plan[i]);
      n += r.steps;
      if (r.cleared) return { ok: true, steps: n };
    }
    return { ok: false, steps: n };
  }

  // お助けを押したときの探索。work(歩み数) を少しずつ呼ぶ（画面を止めないため。1回の区切りは手1つぶん）。終わると result が入る
  //   world：今の世界（写しを取るだけで、さわらない）
  //   opts.plan：その面の手の列（名前の列）／opts.live：前の一手のあとに残っている手の列（あれば最初に確かめる）
  //   opts.maxSteps：探索の上限（歩み数）。こえたら詰みとして扱う
  // result：{ acts: 今する手（同じ向きに1マスずつ歩く手はまとめて1回）, rest: そのあとに残る手の列, via, steps }
  //       ／{ restart: true, proven: 道がないと調べきったか }
  function Search(world, opts) {
    opts = opts || {};
    this.S = cloneWorld(world);
    if (this.S.state === 'intro') { // オープニング中なら飛ばした状態から考える（本番でも、手の最初に飛ばす入力が出る）
      for (var g = 0; g < 1000 && this.S.state === 'intro'; g++) { this.S.step(DT, { skip: true }); this.S.events.length = 0; }
    }
    this.ref = refInfo(world.def, opts.planActs || parsePlan(opts.plan));
    this.live = opts.live && opts.live.length ? opts.live : null;
    this.maxSteps = opts.maxSteps || 400000;
    this.lambda = opts.lambda !== undefined ? opts.lambda : Helper.LAMBDA;
    this.steps = 0; this.verifies = 0; this.nodes = 0;
    this.result = null;
    this.done = false;
    this.gen = this.run();
  }

  // 手の列の i 番目の手から続ける道のり（体がその手を始めた位置にいなければ、まず歩いて行く）
  Search.prototype.suffixFrom = function (w, i) {
    var R = this.ref, rest = R.plan.slice(i);
    if (Math.abs(w.body.x - R.x[i]) > 0.05) rest = [{ kind: 'goto', x: R.x[i] }].concat(rest);
    return rest;
  };
  // w で合流できそうな手の番号（クリアに近いものから）。fine：細かい目じるしで／ふだん：同じブロックの所、つぎに同じ形の所
  Search.prototype.candidates = function (w, fine) {
    var R = this.ref, out = [], i;
    if (fine) {
      var f = sigFine(w);
      for (i = R.plan.length - 1; i >= 0; i--) if (R.fine[i] === f) out.push(i);
      return out;
    }
    var s = sig(w), h = sigShape(w);
    for (i = R.plan.length - 1; i >= 0; i--) if (R.sig[i] === s) out.push(i);
    for (i = R.plan.length - 1; i >= 0; i--) if (R.sig[i] !== s && R.shape[i] === h) out.push(i);
    return out;
  };
  // いちばん先で、形の目じるしが合う手の番号（なければ -1）
  Search.prototype.shapeAt = function (w) {
    var R = this.ref, h = sigShape(w);
    for (var i = R.plan.length - 1; i >= 0; i--) if (R.shape[i] === h) return i;
    return -1;
  };
  // のこりの手数の見つもり：同じ目じるし（同じブロック、なければ同じ形）の所から手の列の終わりまで（合う所がなければ、列ぜんぶ＋1）
  Search.prototype.estimate = function (w) {
    var R = this.ref, s = sig(w), n = R.plan.length;
    for (var i = n - 1; i >= 0; i--) if (R.sig[i] === s) return n - i;
    var j = this.shapeAt(w);
    return j >= 0 ? n - j : n + 1;
  };
  // w0 から手の列を流して、クリアまで届くか（手1つごとに区切る）
  Search.prototype.verify = function* (w0, plan) {
    this.verifies++;
    var w = cloneWorld(w0);
    for (var i = 0; i < plan.length; i++) {
      var r = runAction(w, plan[i]);
      this.steps += r.steps;
      if (r.cleared) return true;
      yield;
    }
    return false;
  };
  Search.prototype.run = function* () {
    // ① 前に見つけた手の列の続きが、今もクリアまで届くか
    if (this.live && (yield* this.verify(this.S, this.live))) return this.finish(this.live, 'live');
    // ② 用意した手の列のどこかに合流できるか（今の状態から実際に流して確かめる。クリアに近い所から）
    var cs = this.candidates(this.S);
    for (var c = 0; c < cs.length; c++) {
      var p = this.suffixFrom(this.S, cs[c]);
      if (yield* this.verify(this.S, p)) return this.finish(p, 'ref');
    }
    // ③ 今の状態から手を広げて、クリアそのもの・または手の列に合流できる所を探す。
    //    近い順（手数＋のこりの見つもりの小さい順。見つもりは「手の列のどの目じるしと同じか」）に調べる
    var heap = new Heap(), seen = new Set([stateKey(this.S)]), seq = 0;
    var tried = {}; // 形の目じるしで合流を確かめた所（同じ手の番号・同じ体の位置は1回だけ）
    heap.push({ w: this.S, path: [], f: this.lambda * this.estimate(this.S), seq: seq++, sh: this.shapeAt(this.S) });
    while (heap.size()) {
      var node = heap.pop();
      this.nodes++;
      var acts = actionsFor(node.w);
      for (var a = 0; a < acts.length; a++) {
        var cw = cloneWorld(node.w), r = runAction(cw, acts[a]);
        this.steps += r.steps;
        var path = node.path.concat([acts[a]]);
        if (r.cleared) return this.finish(path, 'search');
        yield;
        var k = stateKey(cw);
        if (seen.has(k)) continue;
        seen.add(k);
        var sh = this.shapeAt(cw);
        heap.push({ w: cw, path: path, f: path.length + this.lambda * this.estimate(cw), seq: seq++, sh: sh });
        var cc = this.candidates(cw, true);
        for (var j = 0; j < cc.length && j < 2; j++) {
          var p2 = this.suffixFrom(cw, cc[j]);
          if (yield* this.verify(cw, p2)) return this.finish(path.concat(p2), 'search+ref');
        }
        // 形が手の列のより先の所と同じになったら（ちがうブロックで同じ形を作れたら）、そこから続けられるか確かめる
        if (!cc.length && sh > node.sh) {
          var tk = sh + '@' + Math.round(cw.body.x) + ',' + Math.round(cw.body.y);
          if (!tried[tk]) {
            tried[tk] = true;
            var p3 = this.suffixFrom(cw, sh);
            if (yield* this.verify(cw, p3)) return this.finish(path.concat(p3), 'search+ref');
          }
        }
      }
    }
    return this.giveUp(true); // 行ける所をすべて調べても道がない＝詰み
  };
  Search.prototype.finish = function (path, via) {
    // 同じ向きに1マスずつ歩く手が続くときは、まとめて「そこまで歩く」1回にする
    var n = 1;
    if (path[0].kind === 'walk') while (n < path.length && path[n].kind === 'walk' && path[n].dir === path[0].dir) n++;
    this.result = { acts: path.slice(0, n), rest: path.slice(n), via: via, steps: this.steps, verifies: this.verifies, nodes: this.nodes };
    this.done = true;
  };
  Search.prototype.giveUp = function (proven) {
    this.result = { restart: true, proven: proven, steps: this.steps, verifies: this.verifies, nodes: this.nodes };
    this.done = true;
  };
  Search.prototype.work = function (budget) {
    var stop = this.steps + (budget || Infinity);
    while (!this.done && this.steps < stop) {
      if (this.steps >= this.maxSteps) { this.giveUp(false); break; }
      var it = this.gen.next();
      if (it.done && !this.done) this.giveUp(true);
    }
    return this.done;
  };

  // 見つけた一手を、本物の世界（または写し）に1歩ずつ流す道具。ゲームとテストで同じものを使う
  //   next(w)：その歩みの入力。この1回ぶんが終わったら null
  //   一手が終わっても世界がまだ動いている（ブロックが流れている・シーソーが動いている）ときは、
  //   手の列の続きもこの1回でする（待っている間に手の列が合わなくなるので）。rest は残りの手の列
  function Runner(acts, rest) {
    this.queue = acts.slice();
    this.rest = (rest || []).slice();
    this.prog = null;
    this.count = 0;
    this.done = false;
  }
  Runner.prototype.next = function (w) {
    for (var guard = 0; guard < 8 && !this.done; guard++) {
      if (!this.prog) {
        if (!this.queue.length || (w.state !== 'play' && w.state !== 'intro')) { this.done = true; return null; }
        this.prog = new Program(this.queue.shift());
        this.count++;
      }
      var inp = this.prog.next(w);
      if (inp) return inp;
      var quiet = this.prog.worldQuiet;
      this.prog = null;
      if (!this.queue.length && !quiet && this.rest.length && w.state === 'play') this.queue.push(this.rest.shift());
    }
    this.done = true;
    return null;
  };

  var Helper = {
    LAMBDA: 0,     // 探索で「のこりの見つもり」をどれだけ重く見るか（0 なら手数の少ない順＝幅優先。くらべて、これがいちばん早く見つかった）
    DT: DT,
    cloneWorld: cloneWorld,
    Program: Program,
    runAction: runAction,
    stateKey: stateKey,
    actionsFor: actionsFor,
    actName: actName,
    parseAct: parseAct,
    parsePlan: parsePlan,
    sig: sig,
    sigFine: sigFine,
    sigShape: sigShape,
    refInfo: refInfo,
    replay: replay,
    Search: Search,
    Runner: Runner
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Helper;
  root.BP = root.BP || {};
  root.BP.Helper = Helper;
})(typeof window !== 'undefined' ? window : globalThis);
