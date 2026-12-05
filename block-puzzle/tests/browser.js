/*
 * ブラウザでの通しプレイ確認（Playwright）。iPad Pro 横向き（1366×1024・タッチあり）。
 *   第1面：指のドラッグだけでクリア → 第2面へ自動で進む
 *   第3面：本物のタッチで ドラッグ／上フリック／ダブルタップ を使ってクリア
 *   面えらび・最初からボタン
 *   第2・4・5面：キーボード（PC補助操作）でクリア
 *   難易度改修（第6〜18面）：
 *         第7面 本物のタッチ：はなれたブロックのタップは何も起きない（揺れるだけ）／となりでタップして乗り移り／ダブルタップは1回だけ乗り移る
 *         第11面 本物のタッチ：横2でパネルへ→跳ね返される→左のヒントが出る／模範解答の「┐」でパネルが割れる→最初からボタンで元に戻る
 *         第14面 キーボード：青を左の座席へ押すとゆっくり傾く→ヒント
 *         第15面 本物のタッチ：1つ拾って板に乗ると扉が開く→ヒントは「左へ」／重い体の着地で画面が揺れる（重さのない第1面は揺れない）
 *         第16面 本物のタッチの斜めフリック（ヒントも斜め）でみぞを跳びこえる→キーボードで崖から跳ぶ→追い風→重さ3で向かい風→クリア
 *         第17面 本物のタッチ：黄色3つで板に乗る→青をタップ→黄色が重りとして残る→残りは模範解答でクリア
 *         第6〜18面 すべて：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流して、クリアできる／面えらびの18枚目
 *   第5拡張：第19面 キーボード：左の青い泉で青くなる（下から色がのぼる演出）→青と合体→パネルを割ってクリア
 *            第23面 本物のタッチ：青い泉で青→となりの黄色3つをタップで乗り移り→クリア
 *            第32面 キーボード：赤5つのままゴールへ行くと跳ね返される（ゴールの絵がふるえる）→2つはずして赤3つでクリア
 *            第19〜34面 すべて：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流して、クリアできる
 *            面えらび：1ページ目に18枚、矢印で2ページ目へ→16枚。2ページ目の1枚目で第19面が開く
 *   第6拡張：第35面 本物のタッチ：黄色の体は青いカーテンに当たって押し返される（カーテンが揺れる）／黄色いカーテンには入れる（波紋）
 *            第36面 キーボード：青い泉で青→青いカーテンを通りぬけ→黄色い泉で黄色→黄色いカーテンを通りぬけてクリア
 *            第35〜50面 すべて：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流して、カーテンを通りぬけてクリアできる
 *            面えらび：矢印2回で3ページ目へ→16枚。3ページ目の1枚目で第35面が開く／第35面以降で開くと3ページ目から
 * 実行: node block-puzzle/tests/browser.js   （playwright が require できる環境で）
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.resolve(__dirname, '../index.html');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 1, hasTouch: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const wait = ms => page.waitForTimeout(ms);
  const st = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, transfers: w.stats.transfers, tgt: w.transferTargets().map(b => b.letter).join(''), wiggle: Object.keys(g.fx.wiggle).length }; });
  // ブロックの画面上の位置（タップ用）
  const blockPx = l => page.evaluate(l => { const g = BP.game, w = g.world, r = g.renderer; const B = w.blocks.find(b => b.letter === l); const c = w.blockAbs(B);
    return { x: r.X(c.reduce((a, q) => a + q[0] + 0.5, 0) / c.length), y: r.Y(c.reduce((a, q) => a + q[1] + 0.5, 0) / c.length) }; }, l);
  const tapAt = async (x, y) => { await touch('touchStart', x, y); await wait(60); await touch('touchEnd'); };
  const tapBlock = async l => { const p = await blockPx(l); await tapAt(p.x, p.y); };
  async function until(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st())); }
  let fails = 0;
  const report = (name, ok) => { if (!ok) fails++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name); };
  const open = async lvl => { await page.goto(URL + '?level=' + lvl); await wait(400); };

  // ---- 模範解答の操作を、本物のゲームループ（描画・演出・ヒントこみ）に流す道具（第6〜18面と第19〜34面で使う） ----
  // ゲームの update を 1/120 秒ずつ回し（＝エンジンの1歩ずつ）、入力だけを台本から差しこむ。描画は数歩ごとに行う
  const SOL = `
  (function () {
    var R = function (t) { return { dir: 1, t: t }; }, Lf = function (t) { return { dir: -1, t: t }; }, J = function (d) { return { jump: true, dir: d || 0 }; }, W = function (t) { return { wait: t }; };
    var D = { detach: true }, X = { transfer: true };
    var until = function (dir, fn, max) { return { dir: dir, until: fn, max: max || 10 }; };
    var bx = function (x) { return function (w) { return w.body.x >= x; }; };
    var pcs = function (n) { return function (w) { return w.body.pieces.length >= n; }; };
    var canT = function (w) { return w.transferTargets().length > 0; };
    var isRed = function (w) { return w.body.color === 'red'; };
    // 難易度改修：ブロックがそこまで押されたか／となりに乗り移れるか
    var blk = function (l, x) { return function (w) { return w.blocks.some(function (B) { return B.letter === l && B.x >= x - 0.01; }); }; };
    var canTo = function (l) { return function (w) { return w.transferTargets().some(function (B) { return B.letter === l; }); }; };
    // 第6拡張：台本の until（ラベルつき）・体が x より左・体の色
    var until6 = function (dir, fn, label, max) { return { dir: dir, until: fn, max: max || 12 }; };
    var bxl = function (x) { return function (w) { return w.body.x <= x; }; };
    var col = function (c) { return function (w) { return w.body.color === c; }; };
    window.__SOL = {
      // 難易度改修：第6〜18面（tests/verify-levels.js の模範解答と同じ）
      6: [until(-1, pcs(2)), Lf(0.3), until(1, bx(10.5), 6), R(3), D, W(0.25), D, W(0.25), J(1), R(0.3), W(0.8), J(1), R(0.5), W(1.2), until(-1, pcs(2), 4), Lf(3), D, W(0.3), D, W(0.3), Lf(5)],
      7: [R(3), until(1, blk('b', 13), 4), W(0.2), X, W(0.2), J(-1), Lf(0.2), { still: 0.8 }, J(1), R(1.5), R(2)],
      8: [until(1, canTo('b'), 3), X, W(0.2), R(5), D, W(0.5), R(5), J(1), R(0.6), W(1)],
      9: [until(1, blk('c', 15), 6), W(0.2), Lf(0.25), W(0.3), J(1), R(0.4), W(0.6), J(1), R(0.5), W(0.6), until(1, blk('b', 18), 3), W(0.2), X, W(0.2), J(-1), Lf(0.2), { still: 0.8 }, J(1), R(0.6), W(1)],
      10: [until(-1, canTo('c'), 3), X, W(0.2), R(5), W(0.2), J(1), R(1), W(0.5), R(10)],
      11: [until(-1, pcs(1), 3), W(0.2), until(1, bx(7), 3), J(1), R(0.2), { still: 0.8 }, R(6)],
      12: [X, W(0.2), J(1), R(0.4), W(0.5), R(6), D, W(0.4), J(1), R(0.6), W(0.5), R(4)],
      13: [until(1, canTo('b'), 5), W(0.2), X, W(0.2), J(1), R(0.35), W(0.6), until(1, pcs(1), 3), R(0.3), W(0.2), Lf(4), R(6)],
      14: [R(3), W(2.2), J(1), R(0.6), W(0.3), J(1), R(2), J(1), R(1.5), D, W(0.4), J(1), R(1.2), W(0.6)],
      15: [until(1, pcs(1), 3), W(0.2), until(-1, pcs(2), 4), W(0.2), until(1, bx(10), 4), W(0.4), D, W(0.3), R(6)],
      16: [R(0.1), J(1), R(0.4), W(0.6), until(1, bx(8.2), 3), J(1), R(2), W(0.5), R(5)],
      17: [R(2), W(1.0), X, W(0.2), J(1), R(0.5), W(0.4), until(1, bx(12.9), 3), W(0.1), J(1), R(0.3), W(0.6), R(1), W(0.3), until(-1, pcs(1), 3), W(0.2), R(6)],
      // 第17面の後半（本物のタッチで青に乗り移ったところから）
      '17b': [J(1), R(0.5), W(0.4), until(1, bx(12.9), 3), W(0.1), J(1), R(0.3), W(0.6), R(1), W(0.3), until(-1, pcs(1), 3), W(0.2), R(6)],
      18: [Lf(2.5), until(1, bx(7.2), 3), W(0.3), D, W(1.2), R(0.15), J(1), R(0.6), until(1, bx(15.9), 4), J(1), R(0.6), until(1, bx(21.99), 3),
        { until: function (w) { return w.seesaw.d > 1.99; }, max: 10 }, J(0), W(0.3), Lf(2)],
      19: [Lf(1.0), R(5)],
      20: [Lf(1.0), R(8)],
      21: [R(1.0), J(1), R(1.0), until(-1, pcs(1)), W(0.2), J(-1), Lf(3)],
      22: [until(-1, pcs(1)), Lf(0.8), D, W(0.1), J(-1), Lf(0.3), W(0.25), J(-1), Lf(0.6), W(0.3), R(0.6), W(0.4), R(5)],
      23: [Lf(0.6), R(1.2), until(1, canT), X, W(0.2), R(4)],
      24: [R(0.1), J(1), R(0.3), W(0.6), until(1, pcs(1)), W(0.2), Lf(3.5), R(5)],
      25: [R(1.2), W(0.3), R(2.5), W(0.3), Lf(4), R(5)],
      26: [until(1, bx(4.0)), J(1), R(1.2), until(1, bx(12.5)), R(0.6), W(0.3), R(1.0), W(0.4), R(5)],
      27: [until(1, pcs(1)), Lf(0.6), W(0.4), R(0.3), until(1, pcs(3)), until(1, bx(9.6)), D, W(0.3), J(1), R(4)],
      28: [until(1, bx(10.0)), J(1), R(0.5), W(0.6), until(1, bx(17.3)), J(1), R(2)],
      29: [until(1, pcs(2)), W(0.2), Lf(4), W(0.3), J(-1), Lf(0.4), W(0.5), J(-1), Lf(1.5)],
      30: [until(1, pcs(1)), until(1, function (w) { return w.sw.active; }), W(0.3), X, W(0.2), J(1), R(0.4), W(0.3), R(4)],
      31: [until(1, pcs(1)), until(1, function (w) { return w.blocks.some(function (B) { return B.letter === 's' && B.x >= 14.99; }); }), Lf(3), W(0.3), R(1.2), until(1, bx(12.6)), J(1), R(4)],
      32: [until(1, pcs(3)), W(0.2), J(1), R(1), R(1), until(1, pcs(4)), W(0.2), D, W(0.3), D, W(0.3), R(2)],
      33: [W(0.3), until(-1, isRed), until(1, pcs(2)), R(0.2), J(1), R(1.5), { until: function (w) { return w.seesaw.d < -0.99; }, max: 6 }, W(0.2), X, W(0.2),
        until(1, bx(22)), J(1), R(0.7), { still: 0.4 }, R(2)],
      34: [W(0.3), until(-1, isRed), until(1, pcs(2)), R(0.2), J(1), R(0.4), { dir: 0, until: canT, max: 4 }, X, W(0.2),
        R(0.5), W(0.6), { until: function (w) { return w.sw.active; }, max: 6 }, until(1, pcs(1), 6), until(1, bx(19.3)), J(1), R(0.85), { still: 0.4 },
        until(1, pcs(2), 3), W(0.2), J(1), R(0.5), { still: 0.4 }, until(1, function (w) { return w.stats.breaks > 0; }, 3), W(0.3),
        until(1, bx(28.2), 2), J(1), R(0.4), { still: 0.5 }, R(1)],
      // 第6拡張：第35〜50面（tests/verify-levels.js の模範解答と同じ）
      35: [Lf(1.2), J(-1), Lf(0.4), W(0.5), J(-1), Lf(0.4), W(0.5), Lf(0.3), J(1), R(0.6), W(0.6), R(4)],
      36: [Lf(1.2), R(6), R(3)],
      37: [R(4.5), J(1), R(0.3), W(0.5), J(-1), Lf(0.4), W(0.4), Lf(3), J(-1), Lf(0.4), W(0.4), Lf(0.5), J(1), R(0.5), W(0.4), R(4)],
      38: [R(2.5), W(0.2), D, W(0.3), Lf(6)],
      39: [until6(1, blk('b', 13), 'blue to the ledge', 6), W(0.2), X, W(0.3), J(-1), Lf(0.15), W(0.5), J(1), R(0.5), W(0.5), R(4)],
      40: [R(0.6), Lf(3), W(0.2), J(-1), Lf(0.5), W(0.6), R(0.3), J(1), R(1.2), W(0.4), R(4)],
      41: [Lf(0.8), until6(1, blk('b', 9), 'blocks onto the left seat', 4), W(1.2), J(1), R(0.5), W(0.5), J(1), R(0.6), W(0.5), R(4)],
      42: [Lf(1), W(0.2), R(0.4), W(0.3), D, W(0.3), until6(1, bx(9.5), 'edge', 4), J(1), R(1), R(1), R(2)],
      43: [R(4), until6(-1, col('red'), 'red', 4), W(0.2), until6(1, bx(15.3), 'near b', 4), J(1), R(0.2), W(0.6), R(0.4), W(0.4), J(-1), Lf(0.5), W(0.6), R(2), W(0.5), Lf(3)],
      44: [Lf(1.2), until6(1, bx(9.5), 'before s', 4), J(0), R(0.25), W(0.6), R(3)],
      45: [until6(1, pcs(1), 'a', 3), W(0.2), Lf(1.5), W(0.2), R(5)],
      46: [until6(1, bx(9.3), 'past K', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), until6(-1, bxl(14), 'before R', 3), J(-1), Lf(0.3), W(0.6), Lf(3), W(0.2), D, W(0.3), J(-1), Lf(0.5), W(0.5), Lf(1)],
      47: [R(2), W(0.3), Lf(4), W(0.5), Lf(3)],
      48: [Lf(1.5), W(0.2), R(0.6), until6(1, bx(8.5), 'past groove', 3), J(1), R(0.3), W(0.5), R(2), W(0.3), R(3), W(0.3), R(3)],
      49: [R(1), W(0.2), Lf(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), until6(1, bx(14.6), 'edge', 4), J(1), R(1), R(1), R(2)],
      50: [R(1), W(0.2), Lf(3), W(0.3), X, W(0.3), J(1), R(0.5), W(0.4), R(0.5), until6(1, bx(15.5), 'past groove', 3), J(1), R(0.3), W(0.5), R(3), W(0.3), R(3), W(0.3), R(3)]
    };
    // 台本の1歩ぶんの入力を返す（tests/sim.js と同じ意味）。一度きりの操作（跳ぶ・はずす・乗り移る）は1歩だけ
    // opts.level：面の番号（台本の名前が '17b' のように面の番号でないとき）／opts.stopOnBreak：パネルが割れたらそこで止める
    window.__drive = function (id, opts) {
      opts = opts || {};
      var g = BP.game, script = window.__SOL[id], up = Object.getPrototypeOf(g).update, k = 0, t0 = null, log = [], hints = [], lvl = opts.level || id;
      var seen = { paintWipe: false, ripples: false, shards: false, curtainRipples: false, curtainBump: false };
      g.update = function () {};   // 画面の毎フレームの更新を止め、ここから1歩ずつ回す
      g.input.consume = (function (orig) {
        return function () {
          var base = orig(), w = g.world;
          var out = { dir: 0, held: false, jump: false, detach: false, skip: false, transfer: false, flickDir: 0 };
          if (w.state !== 'play') return out;
          while (k < script.length) {
            var st = script[k];
            if (st.jump || st.detach || st.transfer) {
              out.dir = st.dir || 0; out.held = !!st.dir; out.jump = !!st.jump; out.detach = !!st.detach; out.transfer = !!st.transfer;
              k++; t0 = null; return out;
            }
            if (t0 === null) t0 = w.time;
            if (st.until) {
              if (st.until(w)) { k++; t0 = null; continue; }
              if (w.time - t0 >= (st.max || 10)) { log.push('timeout at ' + k); k++; t0 = null; continue; }
              out.dir = st.dir || 0; out.held = !!st.dir || !!st.held; return out;
            }
            if (w.time - t0 >= (st.t || st.wait || st.still || 0) - 1e-9) { k++; t0 = null; continue; }
            out.dir = st.dir || 0; out.held = !!st.dir || !!st.still; return out;
          }
          void base;
          return out;
        };
      })(g.input.consume.bind(g.input));
      var steps = 0;
      try {
        while (steps < 120 * 60 && g.world.state !== 'clear') {
          up.call(g, 1 / 120); steps++;
          if (g.fx.paintWipe) seen.paintWipe = true;
          if (g.fx.ripples.length) seen.ripples = true;
          if (g.fx.particles.some(function (q) { return q.kind === 'shard'; })) seen.shards = true;
          if (g.fx.curtainRipples && g.fx.curtainRipples.length) seen.curtainRipples = true;
          if (g.fx.curtainBump && Object.keys(g.fx.curtainBump).length) seen.curtainBump = true;
          var h = g.fx.hint;
          if (h && h.alpha > 0.5 && hints[hints.length - 1] !== h.gesture) hints.push(h.gesture);
          if (steps % 3 === 0) g.draw();
          if (opts.stopOnBreak && g.world.stats.breaks > 0) break;
          // 第6拡張：台本の k 手目まで進んだら止める（とちゅうの画面を撮るため）
          if (opts.stopK !== undefined && k >= opts.stopK) break;
        }
        if (opts.stopK === undefined) for (var i = 0; i < 30; i++) { up.call(g, 1 / 120); if (i % 3 === 0) g.draw(); }
      } finally { delete g.update; }
      var w = g.world;
      return { cleared: w.state === 'clear' || g.levelIndex + 1 !== lvl, color: w.body.color, size: w.bodyRel().length, paints: w.stats.paints,
        matched: !!w.exitMatched, log: log, seen: seen, steps: steps, hints: hints, breaks: w.stats.breaks, panels: w.panels.length,
        wl: w.seesaw ? w.seesaw.wl : null, on: w.sw ? w.sw.active : null, passes: w.stats.curtainPasses, cbumps: w.stats.curtainBumps };
    };
  })();`;
  const runSol = async lvl => { await open(lvl); await page.evaluate(SOL); return page.evaluate(id => window.__drive(id), lvl); };

  // ---- 第1面：ドラッグだけ ----
  await open(1);
  await wait(1500); // オープニング
  let cx = 700, cy = 600;
  async function moveTo(x, y, steps = 4, dt = 16) { for (let i = 1; i <= steps; i++) { await touch('touchMove', cx + (x - cx) * i / steps, cy + (y - cy) * i / steps); await wait(dt); } cx = x; cy = y; }
  await touch('touchStart', cx, cy); await moveTo(640, 600);
  await until(s => s.n >= 4).catch(() => null); await wait(1500);
  await moveTo(760, 600);
  report('L1 drag only -> clear -> L2', !!await until(s => s.lvl === 2, 12000).catch(() => null));
  await touch('touchEnd');

  // ---- 第3面：フリックとダブルタップ ----
  await open(3);
  cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(760, 700);
  await until(s => s.n >= 1);
  await wait(150);
  await moveTo(cx, cy - 100, 4, 12); // 上フリック
  await until(s => s.x > 8.99).catch(() => null);
  await wait(200); await touch('touchEnd'); await wait(300);
  for (let i = 0; i < 2; i++) { await touch('touchStart', 500, 500); await wait(50); await touch('touchEnd'); await wait(90); } // ダブルタップ
  await wait(250);
  const det = await st();
  cx = 700; cy = 700; await touch('touchStart', cx, cy);
  await moveTo(cx, cy - 100, 4, 12); await moveTo(cx + 60, cy);
  report('L3 detach by double-tap', det.n === 0);
  report('L3 flick + double-tap -> clear', !!await until(s => s.state === 'clear' || s.lvl === 4, 6000).catch(() => null));
  await touch('touchEnd');

  // ---- 面えらび・最初から ----
  await wait(2500);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(500);
  const cards = await page.evaluate(() => BP.game.renderer.menuCards(0));
  await touch('touchStart', cards[5].x + cards[5].w / 2, cards[5].y + cards[5].h / 2); await wait(80); await touch('touchEnd');
  await wait(900);
  report('menu -> pick level 6', (await st()).lvl === 6);
  cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(640, 700); await wait(800); await touch('touchEnd');
  const moved = await st();
  await touch('touchStart', 167, 64); await wait(60); await touch('touchEnd'); await wait(300);
  const back = await st();
  report('rewind button resets the level', moved.n > 0 && back.n === 0 && back.x === 7);

  // ---- 第2・4・5面：キーボード（第6面は難易度改修で配置が変わったので、下の模範解答の通しで確かめる） ----
  const kb = page.keyboard;
  let held = null;
  async function hold(k) { if (held === k) return; if (held) await kb.up(held); held = k; if (k) await kb.down(k); }
  const R = async ms => { await hold('ArrowRight'); await wait(ms); };
  const L = async ms => { await hold('ArrowLeft'); await wait(ms); };
  const W = async ms => { await hold(null); await wait(ms); };
  const J = () => kb.press('Space');
  const D = () => kb.press('ArrowDown');
  const holdUntil = async (k, fn) => { await hold(k); return until(fn); };
  const plays = {
    2: async () => { await R(300); await J(); },
    4: async () => { await holdUntil('ArrowRight', s => s.n >= 3); await R(300); await L(4000); await W(0); await D(); await wait(300); await D(); await wait(300); await D(); await wait(300); await L(0); },
    5: async () => { await holdUntil('ArrowRight', s => s.n >= 1); await J(); await holdUntil('ArrowRight', s => s.n >= 2); await J(); await R(2000); await W(0); await D(); await wait(200); await D(); await wait(200); await J(); await R(0); }
  };
  for (const lvl of [2, 4, 5]) {
    await open(lvl); held = null;
    let ok = false;
    try { await plays[lvl](); ok = !!await until(s => s.state === 'clear' || s.lvl !== lvl, 8000); } catch (e) { ok = false; }
    await hold(null);
    report('L' + lvl + ' keyboard -> clear', ok);
  }

  // ===== 難易度改修：第6〜18面 =====
  // 本物のタッチ・キーで要所（乗り移りのタップ、パネルの跳ね返りとヒント、シーソー、扉、着地の揺れ、斜めフリック）を確かめ、
  // クリアは各面の模範解答を本物のゲームループ（描画・演出・ヒントこみ）に流して確かめる
  const E = () => kb.press('KeyE');
  const st3 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, br: w.stats.breaks, bo: w.stats.bounces, broken: w.panels.filter(P => P.broken).map(P => P.id).join(''),
    grounded: w.body.grounded, resp: w.stats.respawns, hint: g.fx.hint && g.fx.hint.alpha > 0.5 ? g.fx.hint.gesture : null,
    shards: g.fx.particles.filter(p => p.kind === 'shard').length, glow: Object.keys(g.fx.moldGlow).length }; });
  async function until3(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st3(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st3())); }
  const st4 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, grounded: w.body.grounded, resp: w.stats.respawns, d: w.seesaw ? w.seesaw.d : null, wl: w.seesaw ? w.seesaw.wl : null,
    sw: w.sw ? w.sw.weight : null, on: w.sw ? w.sw.active : null, gate: w.gates.length ? !w.gates[0].solid : null, gateK: g.fx.gateK,
    blown: w.body.blown, weight: w.bodyRel().length, shake: g.fx.shake, tgt: w.transferTargets().map(b => b.letter).join(''),
    hint: g.fx.hint && g.fx.hint.alpha > 0.5 ? g.fx.hint.gesture : null }; });
  async function until4(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st4(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st4())); }

  // ---- 第7面：はなれたブロックをタップしても何も起きない → となりでタップして乗り移り ----
  await open(7); held = null;
  await wait(1200);
  await tapBlock('b'); await wait(250);
  const far = await st();
  report('L7 tap on a far block: no transfer, only a small wiggle', far.color === 'yellow' && far.transfers === 0 && far.wiggle > 0);
  await wait(400);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  await until(s => s.tgt.includes('b')).catch(() => null);
  await touch('touchEnd'); await wait(500);
  await tapBlock('b'); await wait(500);
  const t7 = await st();
  report('L7 real touch tap on the adjacent blue -> becomes blue', t7.color === 'blue' && t7.transfers === 1);

  // ---- 第7面：乗り移れるブロックをダブルタップしても、行ったり来たりしない ----
  await open(7); held = null;
  await wait(1200);
  await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(300);
  { const p = await blockPx('b'); await tapAt(p.x, p.y); await wait(110); await tapAt(p.x, p.y); }
  await wait(400);
  const dbl = await st();
  report('L7 double-tap on a transferable block transfers once (no ping-pong)', dbl.color === 'blue' && dbl.transfers === 1);

  // ---- 第11面：本物のタッチ。右の1つと横から合体（横2）→パネルに跳ね返される→左のヒント ----
  await open(11); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const b11 = await until3(s => s.bo >= 1).catch(() => null);
  await wait(2500); // 押し続けても、跳ね返りは間をおいて小さく続くだけ
  const b11b = await st3();
  report('L11 real touch: 1x2 bounces off the ┐ panel, panel stays, no fall', !!b11 && b11b.br === 0 && b11b.broken === '' && b11b.resp === 0 && b11b.n === 1 && b11b.x > 11 && b11b.bo <= 8);
  await touch('touchEnd');
  const h11 = await until3(s => s.hint === 'drag-left', 6000).catch(() => null);
  report('L11 after the bounce, the hint shows "drag left"', !!h11);

  // ---- 第11面：模範解答で「┐」がパネルを割る（かけらが飛ぶ）→最初からボタンで、割れたパネルも元に戻る ----
  await open(11); held = null;
  await wait(1200);
  await page.evaluate(SOL);
  const k11 = await page.evaluate(() => window.__drive(11, { stopOnBreak: true }));
  const before = await st3();
  await touch('touchStart', 167, 64); await wait(60); await touch('touchEnd'); await wait(400);
  const after = await st3();
  report('L11 the ┐ breaks the panel into shards; the rewind button restores it', k11.breaks === 1 && k11.seen.shards && before.broken === '1' && after.broken === '' && after.br === 0 && after.n === 0);

  // ---- 第14面：キーボード。青（重さ2）を左の座席へ押す→ゆっくり傾く→ヒント（上フリック） ----
  await open(14); held = null;
  await wait(1200);
  let mid14 = null, tilt14 = null, hint14 = null;
  try {
    await hold('ArrowRight');
    mid14 = await until4(s => s.d > 0.3 && s.d < 1.6, 6000); // 傾いている途中（ゆっくり）
    tilt14 = await until4(s => s.d > 1.99, 6000);
    await W(0);
    hint14 = await until4(s => s.hint === 'flick', 6000).catch(() => null);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L14 pushing blue (2) onto the left seat tilts the seesaw slowly, all the way', !!mid14 && !!tilt14 && tilt14.wl >= 2);
  report('L14 when tilted, the hint shows "flick"', !!hint14);

  // ---- 第15面：本物のタッチ。右の1つと合体して板に乗る（重さ2）→扉が開く→ヒントは「左へ」（残りを取りに行く） ----
  await open(15); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const p15 = await until4(s => s.x >= 8.3 && s.n === 1, 6000).catch(() => null);
  await touch('touchEnd');
  const o15 = await until4(s => s.on && s.gateK > 0.99, 4000).catch(() => null);
  const h15 = await until4(s => s.hint === 'drag-left', 6000).catch(() => null);
  report('L15 real touch: hero + 1 (weight 2) on the plate opens the door (slides open)', !!p15 && !!o15 && o15.sw === 2);
  report('L15 with only one picked up, the hint says "drag left" (fetch the other two first)', !!h15);

  // ---- 第15面：重い体（4つ）の着地は画面が揺れる（重さのない第1面は揺れない） ----
  await open(15); held = null;
  await wait(1200);
  await holdUntil('ArrowRight', s => s.n >= 1); await holdUntil('ArrowLeft', s => s.n >= 2); await W(400);
  await J(); const s15 = await until4(s => s.shake > 0.05, 3000).catch(() => null);
  report('L15 heavy landing (4) shakes the screen', !!s15);
  await open(1); await wait(1200);
  await J(); await wait(900);
  const s1 = await st4();
  report('L1 (no weight rules) landing does not shake', s1.shake === 0);

  // ---- 第16面：本物のタッチで斜めのフリック（ヒントも斜め）→みぞを跳びこえて軽いまま→キーボードで崖から跳ぶ→追い風→重さ3で向かい風→クリア ----
  await open(16); held = null;
  await wait(400);
  const h16 = await until4(s => s.hint === 'flick-right', 4000).catch(() => null);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(cx + 70, cy - 110, 4, 12); await touch('touchEnd');
  const hop16 = await until4(s => s.grounded && s.x > 5, 3000).catch(() => null);
  report('L16 the start hint is a diagonal flick; a real diagonal flick hops over the trench yellows (stays light)', !!h16 && !!hop16 && hop16.weight === 1);
  let blown16 = null, ok16 = false;
  try {
    await holdUntil('ArrowRight', s => s.x >= 8.3); await J();
    blown16 = await until4(s => s.blown === 1, 2000);
    ok16 = !!await until4(s => s.state === 'clear' || s.lvl !== 16, 8000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L16 light hero jumps from the cliff and the tailwind carries it', !!blown16);
  report('L16 merge 2 over the valley, weight 3 walks the headwind -> clear', ok16);

  // ---- 第17面：本物のタッチ。黄色3つで板に乗る（扉が開く）→青をタップ（黄色が重りとして残る）→残りは模範解答 ----
  await open(17); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const o17 = await until4(s => s.on && s.tgt.includes('c'), 6000).catch(() => null);
  await touch('touchEnd'); await wait(200);
  await tapBlock('c'); await wait(400);
  const t17 = await st4();
  report('L17 yellow 3 on the plate opens the door; tap blue -> yellow stays as the weight', !!o17 && t17.color === 'blue' && t17.sw === 3 && t17.on);
  await page.evaluate(SOL);
  const r17 = await page.evaluate(() => window.__drive('17b', { level: 17 }));
  report('L17 then: hop the bump, jump over d, break the panel as 1x2, come back for d, 3 cells into the goal -> clear', r17.cleared && r17.matched && r17.breaks === 1 && r17.log.length === 0);

  // ---- 第6〜18面 すべて：本物のゲームループに模範解答の操作を流して、クリアできる ----
  for (let lvl = 6; lvl <= 18; lvl++) {
    let r = null;
    try { r = await runSol(lvl); } catch (e) { console.log('   L' + lvl + ' ' + e.message); }
    const def = await page.evaluate(id => { const d = BP.LEVELS[id - 1]; return { exit: d.exit || null }; }, lvl);
    const okExit = !def.exit || (r && r.matched);
    report('L' + lvl + ' (difficulty retrofit) model solution clears in the real game loop (' + (r ? r.color + ' ' + r.size : '-') + (def.exit ? ', goal condition met' : '') +
      (r && r.panels ? ', panels ' + r.breaks + '/' + r.panels : '') + ')', !!r && r.cleared && okExit && r.log.length === 0 && r.breaks === r.panels);
    if (r && r.log.length) console.log('    ' + r.log.join('; '));
    if (r && r.hints.length) console.log('    hints seen: ' + r.hints.join(' > '));
  }

  // ---- 面えらび：18面ぶんのカード。第18面（横24）のカードをタップすると開く ----
  await open(1); await wait(800);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(700);
  const cards18 = await page.evaluate(() => BP.game.renderer.menuCards(0));
  const c18 = cards18[17];
  await touch('touchStart', c18.x + c18.w / 2, c18.y + c18.h / 2); await wait(60); await touch('touchEnd'); await wait(1200);
  const m = await st4();
  report('menu has 18 cards; tapping card 18 opens L18', cards18.length === 18 && m.lvl === 18);


  // ===== 第5拡張：絵の具の泉 =====
  const st5 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, size: w.bodyRel().length, paints: w.stats.paints, breaks: w.stats.breaks, transfers: w.stats.transfers, bounces: w.stats.bounces,
    wipe: !!g.fx.paintWipe, goalShake: g.fx.goalShake, refusing: !!w._refusing, matched: !!w.exitMatched, tgt: w.transferTargets().map(b => b.letter).join('') }; });
  async function until5(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st5(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st5())); }

  // ---- 第19面：キーボード。左の青い泉で青くなり（下から色がのぼる）、青2つと合体してパネルを割る ----
  await open(19); held = null;
  await wait(1200);
  let p19 = null, ok19 = false;
  try {
    await hold('ArrowLeft');
    p19 = await until5(s => s.color === 'blue' && s.wipe, 4000);
    await wait(500);
    await hold('ArrowRight');
    ok19 = !!await until5(s => s.state === 'clear' || s.lvl !== 19, 8000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L19 standing on the blue fountain paints the body blue (the new colour rises from below)', !!p19 && p19.paints >= 1);
  report('L19 blue merges with blue, breaks the panel -> clear', ok19);

  // ---- 第23面：本物のタッチ。青い泉で青→となりの黄色3つをタップして乗り移る→そのままゴールへ ----
  await open(23); held = null;
  await wait(1200);
  let t23 = null, ok23 = false;
  try {
    await L(600); await R(1200);
    await holdUntil('ArrowRight', s => true);
    const near = await until5(s => s.tgt.length > 0, 5000);
    await hold(null); await wait(150);
    await tapBlock(near.tgt[0]); await wait(400);
    t23 = await st5();
    await R(4000);
    ok23 = !!await until5(s => s.state === 'clear' || s.lvl !== 23, 6000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L23 tap the yellow 3 next to the blue body: the will moves over', !!t23 && t23.transfers === 1 && t23.color === 'yellow' && t23.size === 3);
  report('L23 the yellow 3 breaks the panel -> clear', ok23);

  // ---- 第32面：キーボード。赤5つのままゴールに行くと入れない（跳ね返され、ゴールの絵がふるえる）→少しもどって2つはずすとクリア ----
  await open(32); held = null;
  await wait(1200);
  let r32 = null, ok32 = false;
  try {
    await holdUntil('ArrowRight', s => s.n >= 3); await W(200); await J(); await R(1000); await R(1000);
    await holdUntil('ArrowRight', s => s.n >= 4);
    r32 = await until5(s => s.refusing || s.goalShake > 0, 5000);
    // 少しもどって（ゴールの上ではずすと、はずれたブロックがゴールの上に乗ってしまう）、2つはずす
    await L(350); await W(400);
    const before = await st5();
    await D(); await W(400); await D(); await W(400);
    const after = await st5();
    await R(2500);
    ok32 = !!await until5(s => s.state === 'clear' || s.lvl !== 32, 5000) && before.size === 5 && after.size === 3 && after.color === 'red';
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L32 red 5 at the red-3 goal is refused (the goal sign shakes)', !!r32 && r32.size === 5 && r32.state === 'play');
  report('L32 drop two -> red 3 exactly -> clear', ok32);

  for (let lvl = 19; lvl <= 34; lvl++) {
    let r = null;
    try { r = await runSol(lvl); } catch (e) { console.log('   L' + lvl + ' ' + e.message); }
    const def = await page.evaluate(id => { const d = BP.LEVELS[id - 1]; return { exit: d.exit || null }; }, lvl);
    const okExit = !def.exit || (r && r.matched);
    report('L' + lvl + ' model solution clears in the real game loop (painted ' + (r ? r.paints : '-') + 'x, ' + (r ? r.color + ' ' + r.size : '-') + (def.exit ? ', goal condition met' : '') + ')',
      !!r && r.cleared && r.paints >= 1 && r.seen.paintWipe && r.seen.ripples && okExit && r.log.length === 0);
    if (r && r.log.length) console.log('    ' + r.log.join('; '));
  }

  // ---- 面えらび：1ページ目に18枚、右の矢印で2ページ目（16枚）。2ページ目の1枚目で第19面が開く ----
  await open(1); await wait(800);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(700);
  const pg1 = await page.evaluate(() => ({ n: BP.game.renderer.menuCards(0).length, page: BP.game.ui.menuPage, ar: BP.game.renderer.menuArrows(0) }));
  const arR = pg1.ar.find(a => a.dir === 1);
  await touch('touchStart', arR.x, arR.y); await wait(60); await touch('touchEnd'); await wait(500);
  const pg2 = await page.evaluate(() => ({ page: BP.game.ui.menuPage, cards: BP.game.renderer.menuCards(1) }));
  const c19 = pg2.cards[0];
  await touch('touchStart', c19.x + c19.w / 2, c19.y + c19.h / 2); await wait(60); await touch('touchEnd'); await wait(1200);
  const m19 = await st5();
  report('menu page 1 has 18 cards; the arrow turns to page 2 with 16 cards; its first card opens L19',
    pg1.n === 18 && pg1.page === 0 && pg2.page === 1 && pg2.cards.length === 16 && c19.i === 18 && m19.lvl === 19);
  // 第19面以降で面えらびを開くと、2ページ目から始まる
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(500);
  const pg3 = await page.evaluate(() => BP.game.ui.menuPage);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(300);
  report('opening the menu on L19 starts at page 2', pg3 === 1);

  // ===== 第6拡張：色のカーテン =====
  const st6 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2),
    color: w.body.color, size: w.bodyRel().length, passes: w.stats.curtainPasses, bumps: w.stats.curtainBumps, inC: Object.keys(w.inCurtain).length,
    bump: Object.keys(g.fx.curtainBump).length, ripples: g.fx.curtainRipples.length, paints: w.stats.paints }; });
  async function until6(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st6(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st6())); }

  // ---- 第35面：本物のタッチ。右へドラッグ→黄色の体は青いカーテンに当たって少し押し返される（カーテンが揺れる）→左へドラッグ→黄色いカーテンには入れる（波紋） ----
  await open(35); held = null;
  await wait(1200);
  let b35 = null, b35b = null, p35 = null;
  try {
    cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(790, 700);
    b35 = await until6(s => s.bumps >= 1 && s.bump >= 1, 5000).catch(() => null);
    await wait(1500);           // 押し続けても、通りぬけない
    b35b = await st6();
    await touch('touchEnd'); await wait(400);
    cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(600, 700);
    p35 = await until6(s => s.inC >= 1 && s.ripples >= 1, 6000).catch(e => { console.log('   ', e.message); return null; });
    await wait(600);
    await touch('touchEnd');
  } catch (e) { console.log('   ', e.message); }
  report('L35 real touch: the yellow body bumps the blue curtain (the veil sways), and stays on this side',
    !!b35 && !!b35b && b35b.x <= 13.01 && b35b.passes === 0 && b35b.state === 'play' && b35b.color === 'yellow');
  report('L35 real touch: the yellow body goes into the yellow curtain (ripples)', !!p35 && p35.passes >= 1 && p35.x < 6);

  // ---- 第36面：キーボード。左の青い泉で青→青いカーテンを通りぬける→黄色い泉で黄色→黄色いカーテンを通りぬけてクリア ----
  await open(36); held = null;
  await wait(1200);
  let ok36 = false, s36 = null;
  try {
    await hold('ArrowLeft');
    await until6(s => s.color === 'blue', 4000);
    await wait(300);
    await hold('ArrowRight');
    s36 = await until6(s => s.state === 'clear' || s.lvl !== 36, 10000);
    ok36 = true;
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L36 keyboard: blue through the blue curtain, yellow through the yellow curtain -> clear', ok36 && !!s36 && s36.passes >= 2 && s36.bumps === 0);

  // ---- 第35〜50面 すべて：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流して、クリアできる ----
  for (let lvl = 35; lvl <= 50; lvl++) {
    let r = null;
    try { r = await runSol(lvl); } catch (e) { console.log('   L' + lvl + ' ' + e.message); }
    const def = await page.evaluate(id => { const d = BP.LEVELS[id - 1]; return { exit: d.exit || null }; }, lvl);
    const okExit = !def.exit || (r && r.matched);
    report('L' + lvl + ' model solution clears in the real game loop (through curtains ' + (r ? r.passes : '-') + 'x, painted ' + (r ? r.paints : '-') + 'x, ' + (r ? r.color + ' ' + r.size : '-') + (def.exit ? ', goal condition met' : '') + ')',
      !!r && r.cleared && r.passes >= 1 && r.seen.curtainRipples && okExit && r.log.length === 0);
    if (r && r.log.length) console.log('    ' + r.log.join('; '));
  }

  // ---- 面えらび：右の矢印を2回で3ページ目（16枚）。3ページ目の1枚目で第35面が開く。第35面以降で面えらびを開くと3ページ目から ----
  await open(1); await wait(800);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(700);
  for (let i = 0; i < 2; i++) {
    const ar = (await page.evaluate(() => BP.game.renderer.menuArrows(BP.game.ui.menuPage))).find(a => a.dir === 1);
    await touch('touchStart', ar.x, ar.y); await wait(60); await touch('touchEnd'); await wait(500);
  }
  const pg6 = await page.evaluate(() => ({ page: BP.game.ui.menuPage, n: BP.game.renderer.menuPages().length, cards: BP.game.renderer.menuCards(2), arR: BP.game.renderer.menuArrows(2).some(a => a.dir === 1) }));
  const c35 = pg6.cards[0];
  await touch('touchStart', c35.x + c35.w / 2, c35.y + c35.h / 2); await wait(60); await touch('touchEnd'); await wait(1200);
  const m35 = await st6();
  report('menu: 3 pages; the arrow twice turns to page 3 with 16 cards (no arrow further right); its first card opens L35',
    pg6.n === 3 && pg6.page === 2 && pg6.cards.length === 16 && !pg6.arR && c35.i === 34 && m35.lvl === 35);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(500);
  const pg7 = await page.evaluate(() => BP.game.ui.menuPage);
  await touch('touchStart', 64, 64); await wait(60); await touch('touchEnd'); await wait(300);
  report('opening the menu on L35 starts at page 3', pg7 === 2);

  report('no console errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  console.log(fails === 0 ? '\nBROWSER OK' : '\n' + fails + ' FAILED');
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})();
