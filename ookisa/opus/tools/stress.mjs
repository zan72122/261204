// 使い方: node tools/stress.mjs <baseUrl> [n] [seed]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [base, n = 60, seed = 1] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1366, height: 1024 } });
const errs = [];
pg.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n')[1]));
await pg.goto(base + '?go');
await pg.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 90000 });
const res = await pg.evaluate(async ([n, seed]) => {
  let s = seed;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const ids = (await import('./js/catalog.js')).ITEMS.map(i => i.id);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = ids[Math.floor(R() * ids.length)], bb = ids[Math.floor(R() * ids.length)], m = 'hwav'[Math.floor(R() * 4)];
    const t0 = performance.now();
    let info = `${a}>${bb}:${m}`;
    try {
      const sh = app.startShow(a, bb, m);
      app.fastForward(sh.sch.T + 1); app.renderNow();
      app.starTap(); app.fastForward(3); app.renderNow(); app.fastForward(6); app.renderNow();
      info += ` ph=${sh.phase} real=${sh.real && sh.real.kS}/${sh.real && sh.real.bAct} done=${sh.real && sh.real.done}`;
      app.starTap(); app.fastForward(2); app.renderNow();
      info += ` back=${sh.phase}`;
    } catch (e) { info += ' ERR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | '); }
    out.push(info + ` ${Math.round(performance.now() - t0)}ms`);
  }
  return out;
}, [+n, +seed]);
console.log(res.join('\n'));
console.log('pageerrors:', errs.length, errs.slice(0, 10).join('\n'));
await b.close();
