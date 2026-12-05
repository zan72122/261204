// 使い方: node tools/shot.mjs <out-prefix> <spec;spec;...> [w] [h]
//   spec = scene,cand,seconds  （cand=-1 は何もえらばない）  例: 0,-1,1;0,1,3.5
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, specs, w = 1366, h = 1024] = process.argv.slice(2);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
pg.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text()); });
await pg.goto('http://127.0.0.1:8765/ookisa/opus/index.html?reset');
await pg.waitForFunction(() => document.title === 'ready:all', null, { timeout: 120000 });
const shots = await pg.evaluate(async (specs) => {
  const res = [];
  for (const sp of specs.split(';')) {
    const [s, c, sec] = sp.split(',').map(Number);
    app.go(s);
    if (c >= 0) { const slot = app.st.order.indexOf(c); app.pick(c); }
    app.ff(sec || 0.5);
    app.renderNow();
    res.push({ sp, st: app.state(), url: document.getElementById('cv').toDataURL('image/jpeg', 0.85), errors: app.errors.slice() });
  }
  return res;
}, specs);
shots.forEach((s, i) => { fs.writeFileSync(`${out}-${i}.jpg`, Buffer.from(s.url.split(',')[1], 'base64')); console.log(i, s.sp, JSON.stringify(s.st), s.errors.length ? s.errors.join(' | ') : ''); });
if (errs.length) console.log(errs.join('\n'));
await b.close();
