// 使い方: node tools/shot.mjs <url> <out.png> [w] [h] [waitTitlePrefix] [dpr]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [url, out, w = 1366, h = 1024, wait = '', dpr = 1] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
pg.on('console', m => console.log('[console]', m.type(), m.text()));
pg.on('pageerror', e => console.log('[pageerror]', e.message));
await pg.goto(url);
if (wait) await pg.waitForFunction(p => document.title.startsWith(p), wait, { timeout: 60000 });
else await pg.waitForTimeout(1500);
console.log('title:', await pg.title());
await pg.screenshot({ path: out });
await b.close();
