// 写真素材の読み込み・下ごしらえ・光のなじませ
import { ITEMS } from './catalog.js';
import { cleanImage } from './matte.js';
import { MATTE } from './matte_params.js';

// index.html から見て ../opus-assets/<id>.webp（モジュールの位置から解決するので、どのページから読んでも同じ）
const ASSET_DIR = new URL('../../opus-assets/', import.meta.url).href;

export function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
export function ctx2(c) {
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  return g;
}

// 縮小コピー（半分ずつ縮めて画質を保つ）
export function scaled(src, w, h) {
  let cur = src, cw = src.width, ch = src.height;
  while (cw / 2 > w * 1.01 && ch / 2 > h * 1.01) {
    const nw = Math.max(1, Math.round(cw / 2)), nh = Math.max(1, Math.round(ch / 2));
    const c = mkCanvas(nw, nh); ctx2(c).drawImage(cur, 0, 0, nw, nh);
    cur = c; cw = nw; ch = nh;
  }
  const c = mkCanvas(w, h); ctx2(c).drawImage(cur, 0, 0, w, h);
  return c;
}

// ぼかし（縮めて広げる）
export function blurred(src, f) {
  const sw = Math.max(1, Math.round(src.width / f)), sh = Math.max(1, Math.round(src.height / f));
  const s = scaled(src, sw, sh);
  const c = mkCanvas(src.width, src.height); ctx2(c).drawImage(s, 0, 0, src.width, src.height);
  return c;
}

function mips(src, minSide = 12) {
  const out = [src];
  let cur = src;
  while (Math.max(cur.width, cur.height) > minSide) {
    const c = mkCanvas(Math.max(1, Math.round(cur.width / 2)), Math.max(1, Math.round(cur.height / 2)));
    ctx2(c).drawImage(cur, 0, 0, c.width, c.height);
    out.push(c); cur = c;
  }
  return out;
}

// 画面上の幅 px にちょうどよい段を選ぶ
export function pickMip(levels, px) {
  let best = levels[0];
  for (const l of levels) { if (l.width >= px * 0.9) best = l; else break; }
  return best;
}

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('load ' + src));
    im.src = src;
  });
}

// 1品ぶんの下ごしらえ
function prepare(it, img) {
  const r = cleanImage(img, MATTE[it.id] || {});
  const { canvas, box } = r;
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const [rk, rv] = it.ref;
  const mpp = rk === 'w' ? rv / bw : rv / bh;
  const vis = { w: bw * mpp, h: bh * mpp };
  vis.uh = it.unitH < 1 ? vis.h * it.unitH : vis.h;
  // 上の輪郭（よこモードで上に並べるとき・物理の形）
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const d = g.getImageData(box.x0, box.y0, bw, bh).data;
  const N = 48, top = new Float32Array(N), bot = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const x = Math.min(bw - 1, Math.floor((k + 0.5) * bw / N));
    let t = -1, b = -1;
    for (let y = 0; y < bh; y++) if (d[(y * bw + x) * 4 + 3] > 150) { t = y; break; }
    for (let y = bh - 1; y >= 0; y--) if (d[(y * bw + x) * 4 + 3] > 150) { b = y; break; }
    top[k] = t < 0 ? 0 : 1 - t / bh;   // 底からの高さ（割合）
    bot[k] = b < 0 ? 0 : 1 - b / bh;
  }
  // 平均の色
  let sr = 0, sg = 0, sb = 0, sa = 0;
  for (let i = 0; i < d.length; i += 4 * 7) {
    const a = d[i + 3] / 255; sr += d[i] * a; sg += d[i + 1] * a; sb += d[i + 2] * a; sa += a;
  }
  const avg = [sr / sa, sg / sa, sb / sa].map(Math.round);
  // 影用のシルエット（黒）
  const ss = 160 / Math.max(canvas.width, canvas.height);
  const sil = mkCanvas(canvas.width * ss, canvas.height * ss);
  const sg2 = ctx2(sil); sg2.drawImage(canvas, 0, 0, sil.width, sil.height);
  sg2.globalCompositeOperation = 'source-in'; sg2.fillStyle = '#000'; sg2.fillRect(0, 0, sil.width, sil.height);
  const silSoft = blurred(sil, 6);
  it.spr = {
    img: canvas, w: canvas.width, h: canvas.height, box, mpp, top, bot, avg,
    sil, silSoft, base: mips(canvas), lit: new Map(),
  };
  it.vis = vis;
}

export async function loadAll(onProgress) {
  let done = 0;
  const imgs = await Promise.all(ITEMS.map(it => loadImg(ASSET_DIR + it.id + '.webp').then(im => {
    onProgress && onProgress(++done / ITEMS.length * 0.5);
    return im;
  })));
  for (let i = 0; i < ITEMS.length; i++) {
    prepare(ITEMS[i], imgs[i]);
    onProgress && onProgress(0.5 + (i + 1) / ITEMS.length * 0.5);
    await new Promise(r => setTimeout(r, 0));
  }
}

// ---- 光のなじませ ----
// L = { key, mul:[r,g,b](0..1), dir:-1..1（光が来る横向き）, up:0..1（上からの強さ）,
//       side:0..1（陰の濃さ）, rim:0..1, rimCol:'#fff', haze:[r,g,b,a], sat:0..2 }
export function litSprite(it, L) {
  const sp = it.spr;
  const key = L.key;
  if (sp.lit.has(key)) return sp.lit.get(key);
  const src = sp.img;
  const w = src.width, h = src.height;
  const c = mkCanvas(w, h), g = ctx2(c);
  g.drawImage(src, 0, 0);
  // いったん不透明にして（すき間は平均の色）色の処理をし、最後に一度だけ元の透明度にもどす
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = `rgb(${sp.avg.join(',')})`; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  // 彩度
  if (L.sat != null && L.sat < 1) {
    g.globalCompositeOperation = 'saturation';
    g.globalAlpha = 1 - L.sat; g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
  }
  // 光の色
  if (L.mul) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgb(L.mul); g.fillRect(0, 0, w, h);
  }
  // 横からの光：陰の側を暗く、光の側をほんのり明るく
  const b = sp.box;
  if (L.side > 0) {
    const lx = L.dir >= 0 ? b.x1 : b.x0, dx = L.dir >= 0 ? b.x0 : b.x1;
    const gr = g.createLinearGradient(lx, b.y0, dx, b.y1 * 0.6 + b.y0 * 0.4);
    const k = L.side * Math.min(1, Math.abs(L.dir) + 0.25);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.45, `rgba(0,0,0,${0.18 * k})`);
    gr.addColorStop(1, `rgba(0,0,0,${0.55 * k})`);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, w, h);
    if (L.lightCol) {
      const gl = g.createLinearGradient(lx, b.y0, dx, b.y1);
      gl.addColorStop(0, L.lightCol); gl.addColorStop(0.5, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 * k;
      g.fillStyle = gl; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    }
  }
  // 上からの光（下側の陰）
  if (L.up > 0) {
    const gr = g.createLinearGradient(0, b.y0, 0, b.y1);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)');
    gr.addColorStop(1, `rgba(0,0,0,${0.45 * L.up})`);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  // ふち光（逆光）
  if (L.rim > 0) {
    const r = mkCanvas(w, h), rg = ctx2(r);
    rg.drawImage(src, 0, 0);
    rg.globalCompositeOperation = 'source-in'; rg.fillStyle = L.rimCol || '#fff8e0'; rg.fillRect(0, 0, w, h);
    rg.globalCompositeOperation = 'destination-out';
    const d = Math.max(2, Math.round(Math.max(w, h) * 0.012));
    const ox = -Math.sign(L.dir || 0.0001) * d * Math.min(1, Math.abs(L.dir) + 0.3), oy = d * 0.8;
    rg.drawImage(src, ox, oy);
    rg.drawImage(src, ox * 0.5, oy * 1.4);
    const rb = blurred(r, 4);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(0.8, L.rim * 0.7);
    g.drawImage(rb, 0, 0);
    g.globalAlpha = 1;
  }
  // 質感
  const T = L.tex || {};
  const restore = () => { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
  if (L.boost > 0) {
    const cp = mkCanvas(w, h); ctx2(cp).drawImage(c, 0, 0);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = Math.min(0.8, L.boost); g.drawImage(cp, 0, 0);
    restore();
  }
  if (T.rough > 0 && FX.grain) {
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.45 * T.rough;
    g.save(); g.scale(Math.max(1, w / 700), Math.max(1, w / 700));
    g.fillStyle = g.createPattern(FX.grain, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
    restore();
  }
  if (T.fiber > 0) {
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55 * T.fiber;
    g.fillStyle = g.createPattern(fiberTile(), 'repeat'); g.fillRect(0, 0, w, h);
    restore();
  }
  if (T.metal > 0) {
    // 斜めの映りこみ（空の明るさ）をうすく
    const sgn = L.dir >= 0 ? 1 : -1;
    const cxm = (b.x0 + b.x1) / 2, cym = (b.y0 + b.y1) / 2, rr = Math.max(b.x1 - b.x0, b.y1 - b.y0);
    const gr = g.createLinearGradient(cxm - rr * 0.5 * sgn, cym - rr * 0.5, cxm + rr * 0.5 * sgn, cym + rr * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.05)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.9 * T.metal; g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 * T.metal; g.fillRect(0, 0, w, h);
    restore();
  }
  if (T.wet > 0) {
    const cp = mkCanvas(w, h); ctx2(cp).drawImage(c, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.25 * T.wet; g.drawImage(cp, 0, 0);
    restore();
    // しずく
    let seed = (it.id.charCodeAt(0) * 131 + it.id.length * 17) >>> 0;
    const R = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
    g.globalCompositeOperation = 'source-atop';
    const n = Math.round(30 * T.wet);
    for (let i = 0; i < n; i++) {
      const x = b.x0 + R() * (b.x1 - b.x0), y = b.y0 + R() * (b.y1 - b.y0);
      const r = (b.x1 - b.x0) * (0.004 + R() * 0.01);
      const gd = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
      gd.addColorStop(0, 'rgba(255,255,255,0.95)'); gd.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gd.addColorStop(1, 'rgba(0,0,0,0.12)');
      g.globalAlpha = 0.9; g.fillStyle = gd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
  }
  if (T.sss > 0) {
    const bl = blurred(c, 10);
    const bg = ctx2(bl); bg.globalCompositeOperation = 'multiply'; bg.fillStyle = '#ff9a6a'; bg.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35 * T.sss; g.drawImage(bl, 0, 0);
    restore();
  }
  if (T.powder > 0) {
    g.globalCompositeOperation = 'lighten'; g.globalAlpha = 0.5 * T.powder; g.fillStyle = 'rgb(70,66,60)'; g.fillRect(0, 0, w, h);
    restore();
  }
  if (T.aged > 0) {
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.35 * T.aged; g.fillStyle = '#e8c89a'; g.fillRect(0, 0, w, h);
    restore();
  }
  g.globalAlpha = 1;
  // 空気（遠くのものほど空の色に）
  if (L.haze && L.haze[3] > 0) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(${L.haze[0]},${L.haze[1]},${L.haze[2]},${L.haze[3]})`;
    g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-over';
  const lv = mips(c);
  const res = { levels: lv, key };
  sp.lit.set(key, res);
  // 使わなくなった光は捨てる（メモリ）
  if (sp.lit.size > 4) { const k0 = sp.lit.keys().next().value; sp.lit.delete(k0); }
  return res;
}

// 質感用の模様
export const FX = { grain: null };
let _fiber = null;
function fiberTile() {
  if (_fiber) return _fiber;
  const c = mkCanvas(128, 128), g = ctx2(c);
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, 128, 128);
  let s = 12345;
  const R = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 900; i++) {
    const x = R() * 128, y = R() * 128, a = R() * Math.PI, l = 2 + R() * 6;
    g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  _fiber = c; return c;
}

export function rgb(a, al = 1) {
  const f = v => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return al >= 1 ? `rgb(${f(a[0])},${f(a[1])},${f(a[2])})` : `rgba(${f(a[0])},${f(a[1])},${f(a[2])},${al})`;
}

// たくさん並ぶときの模様（パターン）用のタイル
// layout: 'col'（縦に積む） 'row'（横に並べる） 'grid'
const tileCache = new Map();
function rngT(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
export function itemTile(it, lit, itemPx, layout) {
  const pxs = Math.max(1, Math.pow(2, Math.round(Math.log2(Math.max(1, itemPx)))));
  const key = it.id + '|' + lit.key + '|' + pxs + '|' + layout;
  if (tileCache.has(key)) return tileCache.get(key);
  const sp = it.spr, b = sp.box;
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  // 1つぶんの大きさ（px）: 横幅 = vis.w, 縦 = uh
  const uw = pxs, uhpx = pxs * (it.vis.uh / it.vis.w);
  const n = layout === 'col' ? [1, 8] : layout === 'row' ? [8, 1] : layout === 'pile' ? [5, 5] : [4, 4];
  const pk = layout === 'pile' ? 0.8 : 1; // 山はぎっしり重なる
  const tw = Math.max(1, Math.round(uw * n[0] * pk)), th = Math.max(1, Math.round(uhpx * n[1] * pk));
  const c = mkCanvas(tw, th), g = ctx2(c);
  const s = uw / bw;
  const lv = pickMip(lit.levels, sp.w * s);
  const ls = lv.width / sp.w;
  if (layout === 'pile') {
    // ばらばらの向き・大きさで重なりあう山の模様（はしはつなぎ目なし）
    const R = rngT(it.id.length * 97 + pxs);
    const dk = sp.avg.map(v => Math.round(v * 0.45));
    g.fillStyle = `rgb(${dk.join(',')})`; g.fillRect(0, 0, tw, th);
    if (pxs < 3) {
      const id = g.getImageData(0, 0, tw, th), d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = 0.55 + R() * 0.7;
        d[i] = Math.min(255, sp.avg[0] * v); d[i + 1] = Math.min(255, sp.avg[1] * v); d[i + 2] = Math.min(255, sp.avg[2] * v);
      }
      g.putImageData(id, 0, 0);
    } else {
      const m = n[0] * n[1] * 2.2, w = sp.w * s, h = sp.h * s;
      for (let k = 0; k < m; k++) {
        const x = R() * tw, y = R() * th, sc = 0.85 + R() * 0.3, rot = (R() - 0.5) * (it.mat === 'round' ? 6 : 1.2);
        for (const ox of [-tw, 0, tw]) for (const oy of [-th, 0, th]) {
          const cx = x + ox, cy = y + oy;
          if (cx < -uw * 1.5 || cx > tw + uw * 1.5 || cy < -uhpx * 1.5 || cy > th + uhpx * 1.5) continue;
          g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(sc, sc);
          g.drawImage(lv, 0, 0, lv.width, lv.height, -(b.x0 + bw / 2) * s, -(b.y0 + bh / 2) * s, w, h);
          g.restore();
        }
      }
    }
  } else if (pxs < 3) {
    g.fillStyle = `rgb(${sp.avg.join(',')})`; g.globalAlpha = 0.9; g.fillRect(0, 0, tw, th);
  } else {
    for (let j = n[1] - 1; j >= 0; j--) for (let i = 0; i < n[0]; i++) {
      const ox = i * uw - b.x0 * s, oy = th - j * uhpx - b.y1 * s;
      g.drawImage(lv, 0, 0, lv.width, lv.height, ox, oy, sp.w * s, sp.h * s);
      // 上下にはみ出した分を反対側にも描く（つなぎ目をなくす）
      if (oy < 0) g.drawImage(lv, 0, 0, lv.width, lv.height, ox, oy + th, sp.w * s, sp.h * s);
    }
    void ls;
  }
  const res = { canvas: c, uw, uh: uhpx, n, pxs };
  tileCache.set(key, res);
  if (tileCache.size > 40) tileCache.delete(tileCache.keys().next().value);
  return res;
}
