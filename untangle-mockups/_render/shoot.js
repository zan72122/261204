// usage: node shoot.js <scene-id> <outfile> [w h]
const { chromium } = require('playwright');
const fs=require('fs');
(async()=>{
  const [,,id,out,W='2388',H='1668',extra='']=process.argv;
  const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:600,height:400}});
  page.on('console',m=>console.log('[page]',m.text()));
  page.on('pageerror',e=>console.log('[pageerror]',e.message));
  const t0=Date.now();
  await page.goto(`http://localhost:8765/index.html?scene=${id}&w=${W}&h=${H}${extra}`);
  await page.waitForFunction(()=>window.__done===true||window.__err,null,{timeout:300000});
  const err=await page.evaluate(()=>window.__err);
  if(err){console.log('ERR',err);process.exit(1);}
  const b64=await page.evaluate(()=>window.__png.split(',')[1]);
  fs.writeFileSync(out,Buffer.from(b64,'base64'));
  console.log('wrote',out,((Date.now()-t0)/1000).toFixed(1)+'s');
  await browser.close();
})();
