/*
 * ブラウザでの通しプレイ確認（Playwright）。iPad Pro 横向き（1366×1024・タッチあり）。
 *   第1面：指のドラッグだけでクリア → 第2面へ自動で進む
 *   第3面：本物のタッチで ドラッグ／上フリック／ダブルタップ を使ってクリア
 *   面えらび・最初からボタン
 *   第2・4・5・6面：キーボード（PC補助操作）でクリア
 *   拡張：第7面 本物のタッチで「タップで乗り移り」→ドラッグ＋上フリックでクリア
 *         はなれたブロックのタップは何も起きない（揺れるだけ）／乗り移れるブロックのダブルタップは1回だけ乗り移る
 *         第9面 タップで乗り移り→押して出す→タップで黄色に戻る→足場にしてクリア
 *         第8・10面 キーボード（E キーで乗り移り）でクリア
 *   第3拡張：第11面 本物のタッチ：横2でパネルへ→跳ね返される→左のヒントが出る→横3でパネルが割れる→クリア
 *            最初からボタンで、割れたパネルが元に戻る
 *            第12面 本物のタッチ：となりの青をタップ→右へドラッグ→縦3でパネルが割れる→クリア
 *            第13面 キーボード：横2で1枚目→青に乗り移り→縦3で2枚目→クリア（1枚目は2枚目の型では割れない）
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
  const cards = await page.evaluate(() => BP.game.renderer.menuLayout(BP.LEVELS.length));
  await touch('touchStart', cards[5].x + cards[5].w / 2, cards[5].y + cards[5].h / 2); await wait(80); await touch('touchEnd');
  await wait(900);
  report('menu -> pick level 6', (await st()).lvl === 6);
  cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(640, 700); await wait(800); await touch('touchEnd');
  const moved = await st();
  await touch('touchStart', 167, 64); await wait(60); await touch('touchEnd'); await wait(300);
  const back = await st();
  report('rewind button resets the level', moved.n > 0 && back.n === 0 && back.x === 7);

  // ---- 第2・4・5・6面：キーボード ----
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
    5: async () => { await holdUntil('ArrowRight', s => s.n >= 1); await J(); await holdUntil('ArrowRight', s => s.n >= 2); await J(); await R(2000); await W(0); await D(); await wait(200); await D(); await wait(200); await J(); await R(0); },
    6: async () => { await holdUntil('ArrowLeft', s => s.n >= 2); await L(300); await R(4000); await W(0); await D(); await wait(250); await D(); await wait(250); await hold('ArrowRight'); await J(); await wait(250); await W(1200);
      await holdUntil('ArrowLeft', s => s.n >= 2); await L(3000); await W(0); await D(); await wait(300); await D(); await wait(300); await L(0); }
  };
  for (const lvl of [2, 4, 5, 6]) {
    await open(lvl); held = null;
    let ok = false;
    try { await plays[lvl](); ok = !!await until(s => s.state === 'clear' || s.lvl !== lvl, 8000); } catch (e) { ok = false; }
    await hold(null);
    report('L' + lvl + ' keyboard -> clear', ok);
  }

  // ===== 拡張（BRIEF2）の新面 =====
  // ---- 第7面：はなれたブロックをタップしても何も起きない → となりでタップして乗り移り → ドラッグと上フリックでクリア ----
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
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  await until(s => s.x > 13.9).catch(() => null);
  await moveTo(cx, cy - 100, 4, 12); // 上フリック
  report('L7 drag + flick as blue -> clear', !!await until(s => s.state === 'clear' || s.lvl === 8, 6000).catch(() => null));
  await touch('touchEnd');

  // ---- 第7面：乗り移れるブロックをダブルタップしても、行ったり来たりしない ----
  await open(7); held = null;
  await wait(1200);
  await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(300);
  { const p = await blockPx('b'); await tapAt(p.x, p.y); await wait(110); await tapAt(p.x, p.y); }
  await wait(400);
  const dbl = await st();
  report('L7 double-tap on a transferable block transfers once (no ping-pong)', dbl.color === 'blue' && dbl.transfers === 1);

  // ---- 第9面：タップで乗り移り→押して出す→タップで黄色に戻る→足場にしてクリア ----
  await open(9); held = null;
  await wait(1200);
  await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(300);
  await tapBlock('b'); await wait(500);
  const n9a = await st();
  await L(520); await W(400);
  await tapBlock('P'); await wait(500);
  const n9b = await st();
  report('L9 tap blue, push out, tap yellow back', n9a.color === 'blue' && n9b.color === 'yellow' && n9b.transfers === 2);
  let ok9 = false;
  try { await J(); await R(400); await W(500); await J(); await R(2500); ok9 = !!await until(s => s.state === 'clear' || s.lvl !== 9, 6000); } catch (e) { ok9 = false; }
  await hold(null);
  report('L9 climb the pushed-out blue -> clear', ok9);

  // ---- 第8・10面：キーボード（E キーで乗り移り） ----
  const E = () => kb.press('KeyE');
  const plays2 = {
    8: async () => { await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(150); await E(); await wait(200); await holdUntil('ArrowRight', s => s.n >= 3 && s.x > 18.9); await J(); await R(1500); },
    10: async () => { await R(2600); await L(150); await W(0); await J(); await wait(450); await J(); await R(400);
      await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(150); await E(); await wait(200);
      await holdUntil('ArrowLeft', s => s.n >= 2); await holdUntil('ArrowRight', s => s.x > 18.9); await J(); await R(1500); }
  };
  for (const lvl of [8, 10]) {
    await open(lvl); held = null;
    await wait(1200);
    let ok = false;
    try { await plays2[lvl](); ok = !!await until(s => s.state === 'clear' || s.lvl !== lvl, 8000); } catch (e) { ok = false; console.log('   ', e.message); }
    await hold(null);
    report('L' + lvl + ' keyboard (E = transfer) -> clear', ok);
  }

  // ===== 第3拡張（BRIEF3）の新面：型が合うと壁パネルが壊れる =====
  const st3 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, br: w.stats.breaks, bo: w.stats.bounces, broken: w.panels.filter(P => P.broken).map(P => P.id).join(''),
    grounded: w.body.grounded, resp: w.stats.respawns, hint: g.fx.hint && g.fx.hint.alpha > 0.5 ? g.fx.hint.gesture : null,
    shards: g.fx.particles.filter(p => p.kind === 'shard').length, glow: Object.keys(g.fx.moldGlow).length }; });
  async function until3(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st3(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st3())); }

  // ---- 第11面：本物のタッチ。横2で右へ→跳ね返される→左のヒント→左で横3→右で割れる→クリア ----
  await open(11); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const b11 = await until3(s => s.bo >= 1).catch(() => null);
  await wait(2500); // 押し続けても、跳ね返りは間をおいて小さく続くだけ
  const b11b = await st3();
  report('L11 real touch: 1x2 bounces off the panel, panel stays, no fall', !!b11 && b11b.br === 0 && b11b.broken === '' && b11b.resp === 0 && b11b.n === 1 && b11b.x > 11 && b11b.bo <= 8);
  await touch('touchEnd');
  const h11 = await until3(s => s.hint === 'drag-left', 6000).catch(() => null);
  report('L11 after the bounce, the hint shows "drag left"', !!h11);
  cx = 700; cy = 700; await touch('touchStart', cx, cy); await moveTo(620, 700);
  await until3(s => s.n >= 2).catch(() => null);
  await touch('touchEnd'); await wait(200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const k11 = await until3(s => s.br >= 1, 8000).catch(() => null);
  await wait(120);
  const k11b = await st3();
  report('L11 1x3 touches the panel -> it shatters into shards', !!k11 && k11.broken === '1' && k11b.shards > 0);
  report('L11 walk through the opening -> clear', !!await until3(s => s.state === 'clear' || s.lvl === 12, 6000).catch(() => null));
  await touch('touchEnd');

  // ---- 第11面：最初からボタンで、割れたパネルも元に戻る ----
  await open(11); held = null;
  await wait(1200);
  await holdUntil('ArrowLeft', s => s.n >= 1); await hold('ArrowRight');
  await until3(s => s.br >= 1, 8000).catch(() => null);
  await W(200);
  const before = await st3();
  await touch('touchStart', 167, 64); await wait(60); await touch('touchEnd'); await wait(400);
  const after = await st3();
  report('L11 rewind button restores the broken panel', before.broken === '1' && after.broken === '' && after.br === 0 && after.n === 0);

  // ---- 第12面：本物のタッチ。となりの青をタップ→右へ→縦3で割れる→クリア ----
  await open(12); held = null;
  await wait(1200);
  await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(300);
  await tapBlock('b'); await wait(400);
  const c12 = await st3();
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const m12 = await until3(s => s.n >= 2, 6000).catch(() => null);
  const k12 = await until3(s => s.br >= 1, 6000).catch(() => null);
  report('L12 tap blue, collect 2 blue (3 tall: the mold glows) -> panel breaks', c12.color === 'blue' && !!m12 && !!k12 && k12.broken === '1');
  report('L12 -> clear', !!await until3(s => s.state === 'clear' || s.lvl === 13, 6000).catch(() => null));
  await touch('touchEnd');

  // ---- 第13面：キーボード。横2で1枚目→押して乗り移り→縦3で2枚目 ----
  await open(13); held = null;
  await wait(1200);
  let ok13 = false, mid13 = null;
  try {
    await holdUntil('ArrowRight', s => s.tgt.includes('b')); await W(200);
    mid13 = await st3();
    await E(); await wait(200);
    await holdUntil('ArrowLeft', s => s.n >= 2); await hold('ArrowRight');
    ok13 = !!await until3(s => s.state === 'clear' || s.lvl !== 13, 8000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L13 yellow 1x2 broke only panel 1 (panel 2 still there)', !!mid13 && mid13.broken === '1');
  report('L13 keyboard: transfer, 3 tall blue breaks panel 2 -> clear', ok13);

  report('no console errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  console.log(fails === 0 ? '\nBROWSER OK' : '\n' + fails + ' FAILED');
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})();
