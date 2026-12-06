/*
 * お助け（BRIEF-HELP）のブラウザ確認（Playwright）。iPad Pro 横向き（1366×1024・タッチあり）。
 *   ・お助けの星は右上の隅にあり、既存の固定UI（面えらび・最初から）と重ならない（縦向きでも）
 *   ・本物のタッチで星を押す → 考える → 一手だけ、ふつうの速さで動く → 止まる。実行中に星を連打しても、指で動かしても何も起きない
 *   ・オープニング中（第1面）に押しても、オープニングを飛ばして最初の一手をする
 *   ・詰み（第2面で橋のブロックを1つぬいた状態）で押すと、やり直し＋最初の一手
 *   ・面えらびを開いている間は星は出ず、そこを押してもお助けは動かない（外側をさわったときと同じく面えらびが閉じるだけ）
 *   ・第1〜50面 すべて：本物のゲームループ（描画・演出こみ）で、星を押し続けるだけでクリアできる（1回の考える時間も測る）
 *   ・でたらめ操作のあとの状態で押す：考えるのが上限（3秒）の中で終わり、必ず一手をする（見つからなければ、やり直し＋最初の一手）
 *   ・コンソールのエラーがない
 * 実行: node block-puzzle/tests/browser-help.js   （playwright が require できる環境で）
 *       SHOT=ファイル名.png を付けると、星のまわりの画面を保存する（高精細）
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
  const tapAt = async (x, y) => { await touch('touchStart', x, y); await wait(50); await touch('touchEnd'); };
  const open = async lvl => { await page.goto(URL + '?level=' + lvl); await wait(400); };
  let fails = 0;
  const report = (name, ok, extra) => { if (!ok) fails++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  (' + extra + ')' : '')); };
  const st = () => page.evaluate(() => {
    const g = BP.game, w = g.world, h = g.help;
    return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(3), y: +w.body.y.toFixed(3), n: w.body.pieces.length, blocks: w.blocks.length,
      help: h.state, log: h.log.length, last: h.log[h.log.length - 1] || null, menu: g.ui.menuTarget, t: +w.time.toFixed(3) };
  });
  async function until(fn, max = 10000) { const t0 = Date.now(); while (Date.now() - t0 < max) { const s = await st(); if (fn(s)) return s; await wait(15); } throw new Error('timeout ' + JSON.stringify(await st())); }
  const helpBtn = () => page.evaluate(() => BP.game.renderer.uiButtons().find(b => b.id === 'help'));

  // ---- 置き場所：右上の隅。ほかの固定UIのタップ範囲と重ならない（横向き・縦向き・小さめの画面） ----
  const layouts = [];
  for (const vp of [{ width: 1366, height: 1024 }, { width: 1024, height: 1366 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(vp);
    await open(2);
    layouts.push(await page.evaluate(() => {
      const r = BP.game.renderer, bs = r.uiButtons(), h = bs.find(b => b.id === 'help');
      const others = bs.filter(b => b.id !== 'help');
      const clear = others.every(b => Math.hypot(b.x - h.x, b.y - h.y) > (b.r + h.r) * 1.25);
      const corner = h.x + h.r * 1.25 <= r.w + 1 && h.y - h.r * 1.25 >= -1 && h.x > r.w * 0.8 && h.y < r.h * 0.2;
      return { w: r.w, h: r.h, clear, corner, r: h.r };
    }));
  }
  await page.setViewportSize({ width: 1366, height: 1024 });
  report('the help star sits in the top-right corner, clear of the menu / rewind buttons (landscape, portrait, small)',
    layouts.every(l => l.clear && l.corner), layouts.map(l => l.w + 'x' + l.h + ' r=' + Math.round(l.r)).join(', '));
  const fixedUI = await page.evaluate(() => BP.game.renderer.uiButtons().map(b => b.id).join(','));
  report('exactly one new fixed UI (menu, rewind, help)', fixedUI === 'menu,rewind,help', fixedUI);

  // ---- 本物のタッチで1回押す：一手だけ動いて止まる。実行中の連打・指の操作は効かない ----
  await open(2); await wait(600);
  let s0 = await st(), hb = await helpBtn();
  await tapAt(hb.x, hb.y);
  let sRun = null, sDone = null, spam = 0;
  try {
    sRun = await until(s => s.help === 'run', 4000);
    // 実行中：星を連打し、画面をドラッグしても何も起きない
    for (let i = 0; i < 4; i++) { await tapAt(hb.x, hb.y); spam++; }
    await touch('touchStart', 600, 600); await touch('touchMove', 400, 600); await wait(40); await touch('touchEnd');
    sDone = await until(s => s.help === 'idle', 8000);
  } catch (e) { console.log('   ', e.message); }
  await wait(500);
  const sAfter = await st();
  const acts1 = sDone && sDone.last ? sDone.last.acts.split(' ') : [];
  const oneAct = acts1.length >= 1 && acts1.every(a => a === acts1[0] && /^walk/.test(a) || acts1.length === 1);
  report('real touch on the star: think -> one action at normal speed -> stops', !!sRun && !!sDone && sDone.log === 1 && oneAct && sDone.x !== s0.x,
    sDone ? 'acts=' + (sDone.last && sDone.last.acts) + ' x ' + s0.x + ' -> ' + sDone.x + ' in ' + (sDone.t - s0.t).toFixed(2) + 's game time' : '');
  report('taps on the star / drags while it runs do nothing (no extra presses, no drift after)', !!sDone && sAfter.log === 1 && Math.abs(sAfter.x - sDone.x) < 0.05, 'spam=' + spam);

  // 押し続けると第2面をクリアする（本物のタッチ）
  let c2 = null;
  try {
    for (let i = 0; i < 12; i++) {
      const s = await st();
      if (s.state === 'clear' || s.lvl !== 2) break;
      if (s.help === 'idle') await tapAt(hb.x, hb.y);
      await until(t => t.help === 'idle' || t.state === 'clear' || t.lvl !== 2, 8000);
    }
    c2 = await until(s => s.state === 'clear' || s.lvl !== 2, 4000);
  } catch (e) { console.log('   ', e.message); }
  report('real touch: pressing the star again and again clears L2', !!c2);

  // ---- オープニング中に押す（第1面）：飛ばして最初の一手 ----
  await open(1); await wait(300);
  const i0 = await st();
  hb = await helpBtn();
  await tapAt(hb.x, hb.y);
  let i1 = null;
  try { i1 = await until(s => s.help === 'idle' && s.log === 1, 8000); } catch (e) { console.log('   ', e.message); }
  report('pressing during the L1 opening skips it and does the first move', i0.state === 'intro' && !!i1 && i1.state === 'play' && i1.last.via !== 'restart',
    i1 ? 'acts=' + i1.last.acts : '');

  // ---- 詰み：第2面で橋のブロック a をぬく → 押すと、やり直し（ふつうのやり直しと同じ）＋最初の一手 ----
  await open(2); await wait(500);
  // くらべる相手：ふつうに最初から押したときの1回目のあと
  hb = await helpBtn();
  await tapAt(hb.x, hb.y);
  const ref2 = await until(s => s.help === 'idle' && s.log === 1, 8000).catch(() => null);
  await open(2); await wait(500);
  await page.evaluate(() => { const w = BP.game.world; w.blocks = w.blocks.filter(B => B.letter !== 'a'); });
  const d0 = await st();
  await tapAt(hb.x, hb.y);
  let d1 = null, dlog = null;
  try {
    d1 = await until(s => s.help === 'idle' && s.log >= 2, 10000);
    dlog = await page.evaluate(() => BP.game.help.log.map(e => e.via + ':' + e.acts));
  } catch (e) { console.log('   ', e.message); }
  report('dead end (L2 without bridge block a): the star restarts the level and does the first move',
    !!d1 && !!ref2 && dlog[0].indexOf('restart') === 0 && d1.blocks === d0.blocks + 1 && Math.abs(d1.x - ref2.x) < 1e-6 && Math.abs(d1.y - ref2.y) < 1e-6,
    dlog ? dlog.join(' / ') : '');

  // ---- 面えらびを開いている間：星は出ない。そこを押しても何も起きない ----
  await open(3); await wait(500);
  await tapAt(64, 64); await wait(600);
  const m0 = await st();
  hb = await helpBtn();
  await tapAt(hb.x, hb.y); await wait(400);
  const m1 = await st();
  // （面えらびの外側をさわったときと同じく、面えらびが閉じるだけ）
  report('while the menu is open the star is hidden; tapping there does no help (the menu just closes, like any outside tap)',
    m0.menu === 1 && m1.help === 'idle' && m1.log === 0 && m1.menu === 0, JSON.stringify([m0.menu, m1.menu, m1.help, m1.log]));

  // ---- 星のまわりを撮る（見た目の確認用） ----
  if (process.env.SHOT) {
    const c2x = await browser.newContext({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true });
    const p2 = await c2x.newPage();
    await p2.goto(URL + '?level=7'); await p2.waitForTimeout(1500);
    await p2.screenshot({ path: process.env.SHOT });
    await c2x.close();
  }

  // ---- 第1〜50面 すべて：本物のゲームループで、星を押し続けるだけでクリアできる ----
  // ゲームの update を 1/120 秒ずつ回し（考える処理も、本番と同じく1回の update で 10ms ずつ）、止まっていたら星を押す
  const DRIVE = `
  window.__helpDrive = function (id) {
    var g = BP.game, up = Object.getPrototypeOf(g).update, presses = 0, steps = 0, frames = 0;
    g.update = function () {};
    try {
      while (steps < 120 * 240 && g.world.state !== 'clear' && g.levelIndex + 1 === id) {
        if (g.help.state === 'idle' && !g.transition && (g.world.state === 'play' || g.world.state === 'intro')) { g.onUI('help'); presses++; }
        up.call(g, 1 / 120); steps++;
        if (steps % 4 === 0) { g.draw(); frames++; }
      }
    } finally { delete g.update; }
    var log = g.help.log.filter(function (e) { return e.level === id; });
    return { cleared: g.world.state === 'clear' || g.levelIndex + 1 !== id, presses: presses, restarts: log.filter(function (e) { return e.via === 'restart'; }).length,
      worstMs: Math.max.apply(null, log.map(function (e) { return e.ms; }).concat([0])), secs: steps / 120 };
  };`;
  let worst = { ms: 0, lvl: 0 }, allOk = true, totalPress = 0;
  for (let lvl = 1; lvl <= 50; lvl++) {
    await open(lvl); await wait(150);
    await page.evaluate(DRIVE);
    let r = null;
    try { r = await page.evaluate(id => window.__helpDrive(id), lvl); } catch (e) { console.log('   L' + lvl + ' ' + e.message); }
    const ok = !!r && r.cleared && r.restarts === 0;
    if (!ok) { allOk = false; report('L' + lvl + ' pressing the star clears in the real game loop', false, JSON.stringify(r)); }
    if (r) { totalPress += r.presses; if (r.worstMs > worst.ms) worst = { ms: r.worstMs, lvl }; }
  }
  report('L1-L50: pressing the star again and again clears every level in the real game loop (no restarts)', allOk,
    totalPress + ' presses in all, slowest think ' + worst.ms + 'ms (L' + worst.lvl + ')');
  report('every think from the start stays well under the response limit (3000ms)', worst.ms < 1000);

  // ---- 模範から外れた状態（でたらめ操作のあと）で押す：本物のゲームで、考えるのが上限（3秒）の中で終わり、必ず何かの一手をする ----
  const SCRAMBLE = `
  window.__scramble = function (seed) {
    var g = BP.game, w = g.world, s = seed >>> 0, R = function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }, dir = 0, hold = 0;
    while (w.state === 'intro') w.step(1 / 120, { skip: true });
    for (var k = 0; k < 720 && w.state === 'play'; k++) {
      if (hold <= 0) { dir = [-1, 0, 1, 1, -1][Math.floor(R() * 5)]; hold = 0.2 + R() * 1.2; }
      hold -= 1 / 120;
      var inp = { dir: dir, held: dir !== 0 }, q = R();
      if (q < 0.02) inp.jump = true; else if (q < 0.026) inp.detach = true; else if (q < 0.03) inp.transfer = true;
      w.step(1 / 120, inp); w.events.length = 0;
    }
    for (var j = 0; j < 240 && w.state === 'play'; j++) { w.step(1 / 120, {}); w.events.length = 0; }
    return w.state;
  };
  window.__pressOnce = function () {
    var g = BP.game, up = Object.getPrototypeOf(g).update, n = 0, t0 = performance.now(), before = g.help.log.length;
    g.update = function () {};
    try {
      g.onUI('help');
      while (g.help.state !== 'idle' && n < 120 * 30) { up.call(g, 1 / 120); n++; if (n % 4 === 0) g.draw(); }
    } finally { delete g.update; }
    var log = g.help.log.slice(before);
    return { ms: Math.round(performance.now() - t0), think: log.map(function (e) { return e.via + ' ' + e.ms + 'ms ' + e.acts; }), idle: g.help.state === 'idle', moves: log.filter(function (e) { return e.via !== 'restart'; }).length };
  };`;
  const offs = [];
  for (const [lvl, seed] of [[4, 2204], [14, 1114], [18, 3318], [33, 1133], [45, 2245]]) {
    await open(lvl); await wait(150);
    await page.evaluate(SCRAMBLE);
    const stt = await page.evaluate(sd => window.__scramble(sd), seed);
    if (stt !== 'play') continue;
    const r = await page.evaluate(() => window.__pressOnce());
    offs.push({ lvl, r });
  }
  const offOk = offs.length >= 3 && offs.every(o => o.r.idle && o.r.moves === 1 && o.r.think.every(t => +t.split(' ')[1].replace('ms', '') <= 3100));
  report('off-path states in the real game (after random play): thinking ends within the limit (3s) and one move is made', offOk,
    offs.map(o => 'L' + o.lvl + ': ' + o.r.think.join(' + ')).join(' | '));

  report('no console errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  console.log(fails === 0 ? '\nBROWSER HELP OK' : '\n' + fails + ' FAILED');
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})();
