// 本物のクリック（pointerdown）で通しの操作を確かめる
//   node tools/taps.mjs [出力フォルダ]
// カードを押す → ちがう／ちょうどいい → 次へボタン → 図鑑ボタン → 図鑑のマス → 場面へ → とじる
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'taps-out';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1366, height: 1024 }, hasTouch: true });
const errs = [];
pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
await pg.goto('http://127.0.0.1:8765/ookisa/opus/index.html?reset');
await pg.waitForFunction(() => document.title === 'ready:all', null, { timeout: 120000 });

// 画面の座標（canvas 内部）→ ページの座標
const toPage = async (x, y) => pg.evaluate(([x, y]) => {
  const r = document.querySelector('canvas').getBoundingClientRect();
  return [r.left + x * r.width / app.V.W, r.top + y * r.height / app.V.H];
}, [x, y]);
const click = async (x, y) => { const [px, py] = await toPage(x, y); await pg.mouse.click(px, py); };
const st = () => pg.evaluate(() => app.state());
const wait = ms => pg.waitForTimeout(ms);
const waitMode = (m, ms = 20000) => pg.waitForFunction(m => app.st.mode === m && app.transTo < 0, m, { timeout: ms });
let bad = 0;
const ok = (c, msg) => { console.log((c ? 'OK ' : 'NG ') + msg); if (!c) bad++; };

// 場面 0 の 3 枚をそれぞれ押してみる（ちがう2枚 → ちょうどいい）
await waitMode('idle');
const sc0 = await pg.evaluate(() => ({ order: app.st.order, roles: app.sc.cands.map(c => c.role) }));
const slotOf = role => sc0.order.findIndex(ci => sc0.roles[ci] === role);
for (const role of ['small', 'big', 'right']) {
  const slot = slotOf(role);
  const c = await pg.evaluate(i => app.UI.cards[i], slot);
  await click(c.x + c.w / 2, c.y + c.h / 2);
  await wait(300);
  const s1 = await st();
  ok(s1.mode === 'play' || s1.mode === 'fly', `カード(${role}) を押すと動き出す: ${s1.mode}`);
  if (role === 'right') await waitMode('happy');
  else await waitMode('idle');
  const s2 = await st();
  ok(role === 'right' ? (s2.won && s2.zukan.includes(s2.scene)) : !s2.won, `${role} のあと: mode=${s2.mode} won=${s2.won}`);
}
await wait(600);
await pg.screenshot({ path: `${out}/1-happy.png` });

// 次へボタン
const nb = await pg.evaluate(() => app.UI.nb);
ok(nb.on > 0.5, `次へボタンが出ている (on=${nb.on.toFixed(2)})`);
await click(nb.x, nb.y);
await pg.waitForFunction(() => app.transTo < 0 && app.sceneIdx === 1, null, { timeout: 20000 });
ok(true, `次の場面へ: ${(await st()).scene}`);
await wait(800);
await pg.screenshot({ path: `${out}/2-next.png` });

// 図鑑ボタン → マス(場面 5) → その場面へ
const zb = await pg.evaluate(() => app.UI.zb);
await click(zb.x, zb.y);
await pg.waitForFunction(() => app.ZB.open > 0.95, null, { timeout: 5000 });
await pg.screenshot({ path: `${out}/3-zukan.png` });
const cell = await pg.evaluate(() => app.ZB.cells[5]);
await click(cell.x + cell.w / 2, cell.y + cell.h / 2);
await pg.waitForFunction(() => app.transTo < 0 && app.sceneIdx === 5 && app.ZB.open < 0.05, null, { timeout: 20000 });
ok(true, `図鑑のマスから場面へ: ${(await st()).scene}`);
await wait(800);
await pg.screenshot({ path: `${out}/4-jump.png` });

// 図鑑を開いて とじるボタン
await click(zb.x, zb.y);
await pg.waitForFunction(() => app.ZB.open > 0.95, null, { timeout: 5000 });
const cb = await pg.evaluate(() => app.ZB.close);
await click(cb.x, cb.y);
await pg.waitForFunction(() => app.ZB.open < 0.05, null, { timeout: 5000 });
ok((await st()).scene === (await pg.evaluate(() => app.scenes[5].id)), 'とじるボタンで元の場面のまま');

// 遊んでいる途中に連打しても壊れない
const c0 = await pg.evaluate(() => app.UI.cards[0]);
for (let k = 0; k < 8; k++) { await click(c0.x + c0.w / 2, c0.y + c0.h / 2); await wait(60); }
for (let k = 0; k < 4; k++) { await click(683, 400); await wait(40); }
await wait(9000);
const s3 = await st();
ok(['idle', 'happy'].includes(s3.mode), `連打のあと落ちつく: ${s3.mode}`);

// 依頼者をつつく
await waitMode(s3.mode);
const errsApp = await pg.evaluate(() => app.errors.slice());
ok(!errsApp.length && !errs.length, 'エラーなし' + (errsApp.length || errs.length ? ': ' + [...errsApp, ...errs].join(' | ').slice(0, 400) : ''));
console.log(bad ? `NG ${bad} 件` : 'すべて OK');
await b.close();
