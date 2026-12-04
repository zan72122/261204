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
 *   第4拡張：第14面 キーボード：青を左の座席へ押すとゆっくり傾く→ヒント→支点→上がった右の座席→クリア
 *            第15面 本物のタッチ：体ごと板に乗ると扉が開く→ダブルタップ2回で重さ2を置く→扉を通ってクリア
 *                   主人公1つでは扉は開かない／重い体の着地で画面が揺れる（重さのない第1面は揺れない）
 *            第16面 キーボード：重さ2は風に押し戻される→流れてきた黄色と合体して重さ3で渡る→クリア
 *            第17面 本物のタッチ：黄色3つで板に乗る→青をタップ→黄色が重りとして残る→パネルを割ってクリア
 *            第18面 キーボード：風・重さスイッチ・シーソーの順に使ってクリア／面えらびの18枚目
 *   第5拡張：第19面 キーボード：左の青い泉で青くなる（下から色がのぼる演出）→青と合体→パネルを割ってクリア
 *            第23面 本物のタッチ：青い泉で青→となりの黄色3つをタップで乗り移り→クリア
 *            第32面 キーボード：赤5つのままゴールへ行くと跳ね返される（ゴールの絵がふるえる）→2つはずして赤3つでクリア
 *            第19〜34面 すべて：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流して、クリアできる
 *            面えらび：1ページ目に18枚、矢印で2ページ目へ→16枚。2ページ目の1枚目で第19面が開く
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
  const cards = await page.evaluate(() => BP.game.renderer.menuCards(0));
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

  // ===== 第4拡張（BRIEF4）の新面：重さ（シーソー・重さスイッチ・風） =====
  const st4 = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length,
    color: w.body.color, grounded: w.body.grounded, resp: w.stats.respawns, d: w.seesaw ? w.seesaw.d : null, wl: w.seesaw ? w.seesaw.wl : null,
    sw: w.sw ? w.sw.weight : null, on: w.sw ? w.sw.active : null, gate: w.gates.length ? !w.gates[0].solid : null, gateK: g.fx.gateK,
    blown: w.body.blown, weight: w.bodyRel().length, shake: g.fx.shake, tgt: w.transferTargets().map(b => b.letter).join(''),
    hint: g.fx.hint && g.fx.hint.alpha > 0.5 ? g.fx.hint.gesture : null }; });
  async function until4(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st4(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st4())); }

  // ---- 第14面：キーボード。青（重さ2）を左の座席へ押す→ゆっくり傾く→ヒント（上フリック）→支点→上がった右の座席→縦穴→クリア ----
  await open(14); held = null;
  await wait(1200);
  let ok14 = false, mid14 = null, tilt14 = null, hint14 = null;
  try {
    await hold('ArrowRight');
    mid14 = await until4(s => s.d > 0.3 && s.d < 1.6, 6000); // 傾いている途中（ゆっくり）
    tilt14 = await until4(s => s.d > 1.99, 6000);
    await W(0);
    hint14 = await until4(s => s.hint === 'flick', 6000).catch(() => null);
    await J(); await R(600); await W(300); await J(); await R(2000); await J(); await R(1500);
    ok14 = !!await until4(s => s.state === 'clear' || s.lvl !== 14, 6000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L14 pushing blue (2) onto the left seat tilts the seesaw slowly, all the way', !!mid14 && !!tilt14 && tilt14.wl >= 2);
  report('L14 when tilted, the hint shows "flick"', !!hint14);
  report('L14 fulcrum -> raised right seat -> chimney -> clear', ok14);

  // ---- 第15面：本物のタッチ。体ごと板に乗る→扉が開く→ダブルタップで2つ置く→ドラッグで扉を通ってクリア ----
  await open(15); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const p15 = await until4(s => s.x >= 8.3, 6000).catch(() => null);
  await touch('touchEnd');
  const o15 = await until4(s => s.on && s.gateK > 0.99, 4000).catch(() => null);
  const h15 = await until4(s => s.hint === 'doubletap', 6000).catch(() => null);
  const dtap = async () => { for (let i = 0; i < 2; i++) { await touch('touchStart', 700, 500); await wait(50); await touch('touchEnd'); await wait(90); } await wait(400); };
  await dtap(); await dtap();
  const l15 = await st4();
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const w15 = await until4(s => s.x >= 11, 6000).catch(() => null); // 主人公が板を降りたあと、板には重さ2が残っている
  const c15 = await until4(s => s.state === 'clear' || s.lvl === 16, 8000).catch(() => null);
  await touch('touchEnd');
  report('L15 real touch: the whole body (3) on the plate opens the door (slides open)', !!p15 && !!o15 && o15.sw === 3);
  report('L15 on the plate, the hint shows "double tap"', !!h15);
  report('L15 double tap x2 leaves weight 2 on the plate, door stays open', l15.n === 0 && l15.on && l15.gate && !!w15 && w15.sw === 2 && w15.on && w15.gate);
  report('L15 hero walks through the door -> clear', !!c15);

  // ---- 第15面：主人公1つでは板が半分しか沈まず、扉は開かない／重い体の着地は画面が揺れる ----
  await open(15); held = null;
  await wait(1200);
  await J(); const s15 = await until4(s => s.shake > 0.05, 3000).catch(() => null);
  await D(); await wait(250); await D(); await wait(250);
  await holdUntil('ArrowRight', s => s.x >= 8); await W(1200);
  const a15 = await st4();
  report('L15 heavy landing (3) shakes the screen', !!s15);
  report('L15 hero alone (1 of 2) on the plate: door stays shut', a15.sw === 1 && !a15.on && a15.gate === false && a15.gateK < 0.01);
  await open(1); await wait(1200);
  await J(); await wait(900);
  const s1 = await st4();
  report('L1 (no weight rules) landing does not shake', s1.shake === 0);

  // ---- 第16面：キーボード。重さ2では風に押し戻される→風上の黄色が流れてきて合体→重さ3で渡る→クリア ----
  await open(16); held = null;
  await wait(1200);
  let b16 = null, ok16 = false;
  try {
    await hold('ArrowRight');
    b16 = await until4(s => s.blown !== 0 && s.weight === 2, 6000);
    ok16 = !!await until4(s => s.state === 'clear' || s.lvl !== 16, 12000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L16 weight 2 is blown back by the wind', !!b16 && b16.blown === -1);
  report('L16 the blown yellow joins us; weight 3 walks through the wind -> clear', ok16);

  // ---- 第17面：本物のタッチ。黄色3つで板に乗る（扉が開く）→青をタップ→段差を跳んで扉を通り、型どおりにパネルを割る→クリア ----
  await open(17); held = null;
  await wait(1200);
  cx = 600; cy = 700; await touch('touchStart', cx, cy); await moveTo(680, 700);
  const o17 = await until4(s => s.on && s.tgt.includes('c'), 6000).catch(() => null);
  await touch('touchEnd'); await wait(200);
  await tapBlock('c'); await wait(400);
  const t17 = await st4();
  let ok17 = false;
  try { await J(); await R(500); await W(400); await R(6000); ok17 = !!await until4(s => s.state === 'clear' || s.lvl !== 17, 6000); } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L17 yellow 3 on the plate opens the door; tap blue -> yellow stays as the weight', !!o17 && t17.color === 'blue' && t17.sw === 3 && t17.on);
  report('L17 blue hops the bump, through the door, breaks the panel -> clear', ok17);

  // ---- 第18面：キーボード。風で黄色2へ→板に置く（扉2つ開く）→右の座席で待つ→青が風で運ばれて左に落ちる→持ち上がる→クリア ----
  await open(18); held = null;
  await wait(1200);
  let ok18 = false, m18 = null, lift18 = null;
  try {
    await L(2500);
    await holdUntil('ArrowRight', s => s.x >= 7.2); m18 = await st4();
    await W(300); await D(); await W(300);
    await holdUntil('ArrowRight', s => s.x >= 15.9); await J(); await R(600);
    await holdUntil('ArrowRight', s => s.x >= 21.99);
    lift18 = await until4(s => s.d > 1.99, 12000);
    await W(0); await J(); await W(300); await L(2000);
    ok18 = !!await until4(s => s.state === 'clear' || s.lvl !== 18, 6000);
  } catch (e) { console.log('   ', e.message); }
  await hold(null);
  report('L18 the wind carries the hero to yellow 2 (weight 3), it is left on the plate', !!m18 && m18.weight === 3);
  report('L18 blue rides the upper wind onto the left seat and lifts the hero', !!lift18 && lift18.wl === 2 && lift18.on);
  report('L18 chimney -> clear', ok18);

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

  // ---- 第19〜34面：本物のゲームループ（描画・演出・ヒントこみ）に模範解答の操作を流す ----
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
    window.__SOL = {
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
        until(1, bx(28.2), 2), J(1), R(0.4), { still: 0.5 }, R(1)]
    };
    // 台本の1歩ぶんの入力を返す（tests/sim.js と同じ意味）。一度きりの操作（跳ぶ・はずす・乗り移る）は1歩だけ
    window.__drive = function (id) {
      var g = BP.game, script = window.__SOL[id], up = Object.getPrototypeOf(g).update, k = 0, t0 = null, log = [];
      var seen = { paintWipe: false, ripples: false };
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
          if (steps % 3 === 0) g.draw();
        }
        for (var i = 0; i < 30; i++) { up.call(g, 1 / 120); if (i % 3 === 0) g.draw(); }
      } finally { delete g.update; }
      var w = g.world;
      return { cleared: w.state === 'clear' || g.levelIndex + 1 !== id, color: w.body.color, size: w.bodyRel().length, paints: w.stats.paints,
        matched: !!w.exitMatched, log: log, seen: seen, steps: steps };
    };
  })();`;
  const runSol = async lvl => { await open(lvl); await page.evaluate(SOL); return page.evaluate(id => window.__drive(id), lvl); };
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

  report('no console errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  console.log(fails === 0 ? '\nBROWSER OK' : '\n' + fails + ' FAILED');
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})();
