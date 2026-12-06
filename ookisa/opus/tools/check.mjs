// 全場面 × 3分岐を 1366×1024 で通しで動かして確かめる
//   node tools/check.mjs [出力フォルダ]
// ・描画・更新でエラーが出ないこと
// ・ちょうどいい → happy になり図鑑に入る／ちがう → 元の場所（x≈0,y≈0）に戻って idle になる
// ・最後に図鑑を開いた絵も保存する
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'check-out';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1366, height: 1024 } });
const errs = [];
pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
await pg.goto('http://127.0.0.1:8765/ookisa/opus/index.html?reset');
await pg.waitForFunction(() => document.title === 'ready:all', null, { timeout: 120000 });
const res = await pg.evaluate(async () => {
  const rows = [];
  for (let i = 0; i < app.scenes.length; i++) {
    const sc = app.scenes[i];
    for (let c = 0; c < 3; c++) {
      app.go(i); app.errors.length = 0;
      app.step(0.2);
      const home = app.who();
      const role = sc.cands[c].role, pl = sc.cands[c].play;
      app.pick(c);
      app.step(0.9);
      app.step(pl.dur - 0.05);
      const atEnd = app.who();
      app.step(1.2);
      const st = app.state();
      const ok = role === 'right' ? (st.mode === 'happy' && st.won && st.zukan.includes(sc.id))
        : (st.mode === 'idle' && Math.abs(atEnd.x - home.x) < 0.02 * (sc.view[1] - sc.view[0]) && Math.abs(atEnd.y - home.y) < 0.05 * sc.view[2] && atEnd.face === home.face && Math.abs(atEnd.rot) < 0.1);
      rows.push({ scene: sc.id, cand: c, role, mode: st.mode, end: atEnd, ok, errors: app.errors.slice(0, 3) });
    }
  }
  return rows;
});
let bad = 0;
for (const r of res) {
  const e = r.errors.length ? '  ERR ' + r.errors.join(' | ').slice(0, 300) : '';
  if (!r.ok || r.errors.length) bad++;
  console.log(`${r.ok && !r.errors.length ? 'OK ' : 'NG '} ${r.scene.padEnd(15)} ${r.role.padEnd(6)} ${r.mode.padEnd(6)} end=(${r.end.x.toFixed(3)},${r.end.y.toFixed(3)},f${r.end.face},r${r.end.rot.toFixed(2)})${e}`);
}
// 図鑑
const z = await pg.evaluate(() => { app.openZukan(); app.step(0.6); return { saved: JSON.parse(localStorage.getItem('ookisa-opus-m1-zukan') || '[]').length, errors: app.errors.slice() }; });
await pg.screenshot({ path: `${out}/zukan.png` });
console.log(`図鑑: localStorage に ${z.saved} 件`, z.errors.length ? z.errors.join(' | ') : '');
// 読みこみ直しても残るか
await pg.goto('http://127.0.0.1:8765/ookisa/opus/index.html');
await pg.waitForFunction(() => document.title === 'ready:all', null, { timeout: 120000 });
const kept = await pg.evaluate(() => app.state().zukan.length);
console.log(`読みこみ直し後の図鑑: ${kept} 件`);
if (errs.length) console.log(errs.join('\n'));
console.log(bad ? `NG ${bad} 件` : 'すべて OK');
await b.close();
