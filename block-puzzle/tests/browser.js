/*
 * ブラウザでの通しプレイ確認（Playwright）。iPad Pro 横向き（1366×1024・タッチあり）。
 *   第1面：指のドラッグだけでクリア → 第2面へ自動で進む
 *   第3面：本物のタッチで ドラッグ／上フリック／ダブルタップ を使ってクリア
 *   面えらび・最初からボタン
 *   第2・4・5・6面：キーボード（PC補助操作）でクリア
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
  const st = () => page.evaluate(() => { const g = BP.game, w = g.world; return { lvl: g.levelIndex + 1, state: w.state, x: +w.body.x.toFixed(2), y: +w.body.y.toFixed(2), n: w.body.pieces.length }; });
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

  report('no console errors', errs.length === 0);
  if (errs.length) console.log(errs.join('\n'));
  console.log(fails === 0 ? '\nBROWSER OK' : '\n' + fails + ' FAILED');
  await browser.close();
  process.exit(fails === 0 ? 0 : 1);
})();
