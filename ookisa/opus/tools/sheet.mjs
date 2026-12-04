// 使い方: node tools/sheet.mjs <baseUrl> <out.png> <spec;spec;...>  spec = first,second,mode,phase(hold|realT),seed,force(k=v|k=v),set
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [base, out, specs, cols = 3] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 1024, height: 768 } });
pg.on('pageerror', e => console.log('[pageerror]', e.message, (e.stack || '').split('\n')[1]));
await pg.goto(base + '?go');
await pg.waitForFunction(() => document.title.startsWith('ready'), null, { timeout: 90000 });
const shots = await pg.evaluate(async (specs) => {
  const out = [];
  for (const sp of specs.split(';')) {
    const [a, b, m, ph, seed, force, set] = sp.split(',');
    const o = seed ? { seed: +seed } : {};
    if (force) o.force = Object.fromEntries(force.split('|').map(kv => kv.split('=')));
    if (set) o.set = set;
    const sh = app.startShow(a, b, m || undefined, o);
    app.flash = 0;
    app.fastForward(sh.sch.T + 1.5);
    if (ph && ph !== 'hold') { app.starTap(); app.fastForward(+ph); }
    app.flash = 0;
    app.renderNow();
    out.push({ sp, w: JSON.stringify(sh.style.words), set: sh.style.set, url: document.getElementById('cv').toDataURL('image/jpeg', 0.8) });
  }
  return out;
}, specs);
const dir = out.replace(/\.png$/, '');
fs.mkdirSync(dir, { recursive: true });
shots.forEach((s, i) => { fs.writeFileSync(`${dir}/${i}.jpg`, Buffer.from(s.url.split(',')[1], 'base64')); console.log(i, s.sp, s.set, s.w); });
await b.close();
