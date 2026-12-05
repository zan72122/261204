// 素材（../opus-assets/<id>.webp）の読み込み・切り抜き残りの掃除・大きさの物差し
import { cleanImage } from './matte.js';
import { MATTE } from './matte_params.js';

const ASSET_DIR = new URL('../../opus-assets/', import.meta.url).href;

// ref: 写真の「実体の外わく」のどの辺を何 m にするか（実物の大きさ）
// face: 写真の中で前（顔）が向いている向き 1=右 -1=左
// eye: まばたき用 [u, v, 半径]（写真全体に対する割合）
export const ITEMS = {
  ant: { ref: ['w', 0.012], face: 1 },
  apple: { ref: ['h', 0.095] },
  ball: { ref: ['w', 0.25] },
  balloon: { ref: ['h', 0.62] },
  bathtub: { ref: ['w', 1.6] },
  block: { ref: ['h', 0.05] },
  bucket: { ref: ['h', 0.3] },
  bus: { ref: ['w', 11], face: -1 },
  car: { ref: ['w', 4.3], face: -1 },
  cat: { ref: ['h', 0.33], face: 1, eye: [0.745, 0.224, 0.016] },
  cup: { ref: ['h', 0.11] },
  dino: { ref: ['h', 5.6], face: 1, eye: [0.866, 0.108, 0.011] },
  dog: { ref: ['h', 0.6], face: 1, eye: [0.858, 0.165, 0.015] },
  elephant: { ref: ['h', 3.2], face: 1, eye: [0.849, 0.222, 0.011] },
  fuji: { ref: ['h', 3776] },
  futon: { ref: ['w', 1.0] },
  giraffe: { ref: ['h', 5.0], face: 1, eye: [0.913, 0.104, 0.009] },
  girl: { ref: ['h', 1.1], face: 1, eye: [0.766, 0.205, 0.022] },
  house: { ref: ['h', 7.5] },
  icecream: { ref: ['w', 0.17] },
  man: { ref: ['h', 1.72], face: 1, eye: [0.795, 0.086, 0.018] },
  pool: { ref: ['w', 25] },
  pudding: { ref: ['w', 0.17] },
  rocket: { ref: ['h', 53] },
  shinkansen: { ref: ['w', 25], face: 1 },
  teddy: { ref: ['h', 0.4], face: 1, eye: [0.738, 0.157, 0.022] },
  tower: { ref: ['h', 333] },
  whale: { ref: ['w', 24], face: -1, eye: [0.235, 0.31, 0.011] },
};

export const SPR = {};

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
function mips(src) {
  const out = [src];
  let cur = src;
  while (Math.max(cur.width, cur.height) > 24) {
    const c = mkCanvas(cur.width / 2, cur.height / 2);
    ctx2(c).drawImage(cur, 0, 0, c.width, c.height);
    out.push(c); cur = c;
  }
  return out;
}
export function pickMip(levels, px) {
  let best = levels[0];
  for (const l of levels) { if (l.width >= px * 0.95) best = l; else break; }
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

function prepare(id, img) {
  const meta = ITEMS[id];
  const r = cleanImage(img, MATTE[id] || {});
  const { canvas, box } = r;
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const [rk, rv] = meta.ref;
  const mpp = rk === 'w' ? rv / bw : rv / bh; // 1ピクセルあたり何 m
  const g = canvas.getContext('2d', { willReadFrequently: true });
  // まぶたの色（目の少し上の毛の色）
  let lid = null;
  if (meta.eye) {
    const [u, v, rr] = meta.eye;
    const R = rr * canvas.width;
    const x = Math.round(u * canvas.width - R), y = Math.round(v * canvas.height - R * 2.6);
    const d = g.getImageData(Math.max(0, x), Math.max(0, y), Math.max(1, Math.round(R * 2)), Math.max(1, Math.round(R * 1.2))).data;
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
    lid = n ? [sr / n, sg / n, sb / n].map(Math.round) : [120, 100, 80];
  }
  // 影用の黒いシルエット（小さめ）
  const ss = 200 / Math.max(canvas.width, canvas.height);
  const sil = mkCanvas(canvas.width * ss, canvas.height * ss);
  const sg = ctx2(sil); sg.drawImage(canvas, 0, 0, sil.width, sil.height);
  sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#000'; sg.fillRect(0, 0, sil.width, sil.height);
  SPR[id] = {
    id, img: canvas, W: canvas.width, H: canvas.height, box, bw, bh, mpp,
    wm: bw * mpp, hm: bh * mpp, // 実物の外わくの大きさ（m）
    levels: mips(canvas), sil, lid, meta,
  };
}

// 必要なものから順に読む（はじめの場面の分を先に）
export async function loadAll(first, onProgress, onFirst) {
  const ids = Object.keys(ITEMS);
  const order = [...first, ...ids.filter(i => !first.includes(i))];
  const jobs = order.map(id => loadImg(ASSET_DIR + id + '.webp').then(im => ({ id, im })));
  for (let k = 0; k < jobs.length; k++) {
    const { id, im } = await jobs[k];
    prepare(id, im);
    onProgress && onProgress((k + 1) / order.length, id);
    if (k === first.length - 1 && onFirst) onFirst();
    await new Promise(r => setTimeout(r, 0));
  }
}
export const ready = id => !!SPR[id];

// 写真の中の点（写真全体に対する割合 u,v）を、外わく基準（0..1）に
export function boxUV(id, u, v) {
  const s = SPR[id];
  return [(u * s.W - s.box.x0) / s.bw, (v * s.H - s.box.y0) / s.bh];
}
