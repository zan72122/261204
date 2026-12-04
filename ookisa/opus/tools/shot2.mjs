// 使い方: node tools/shot2.mjs <url> <outPrefix> [w] [h] [dpr] [delays(ms, comma)]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, w = 1366, h = 1024, dpr = 1, delays = '300'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
pg.on('console', m => { if (m.type() !== 'log' || /err/i.test(m.text())) console.log('[console]', m.type(), m.text()); });
pg.on('pageerror', e => console.log('[pageerror]', e.message, e.stack));
await pg.goto(url);
await pg.waitForFunction(() => document.title.startsWith('ready') || document.title.startsWith('done'), null, { timeout: 90000 });
if (process.env.CLICK) await pg.mouse.click(+w / 2, +h / 2);
let i = 0;
for (const d of delays.split(',')) {
  await pg.waitForTimeout(+d);
  const f = `${out}${delays.includes(',') ? '_' + (i++) : ''}.png`;
  await pg.screenshot({ path: f });
  console.log('saved', f, await pg.evaluate(() => { const s = window.app && app.show; return s ? JSON.stringify({ ph: s.phase, n: s.n, mode: s.mode, words: s.style.words, set: s.style.set, dpr: app.dpr, state: app.state }) : ''; }));
}
await b.close();
