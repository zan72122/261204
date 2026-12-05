// 写真素材の「切り抜き残り」（白い床・白い背景のかけら）をその場で取りのぞく。
// 素材ファイルは ../opus-assets/ のものをそのまま読み、ここでピクセルを直す。
//  1. 透明な外側から、白っぽい（彩度が低く明るい）ピクセルへ塗りつぶしで広がる
//  2. 床のあたり（floor より下）は、うすい灰色（もとの影）まで広げる
//  3. 広がった所は「明るさ→透明度」に変えて、本物の接地影として残す
//  4. 境目の白いにじみ（フリンジ）を消す
//  5. ガラス（glass）は「白→透明」にして、うしろが透けるようにする

const DEF = {
  t: 222,      // 白とみなす最小の明るさ（min(r,g,b)）
  s: 0.07,     // 白とみなす最大の彩度
  y0: 0,       // これより上（割合）は塗りつぶさない
  floor: 1.1,  // これより下（割合）は影（うすい灰色）まで広げる
  ts: 150,     // 影とみなす最小の明るさ
  ss: 0.10,    // 影とみなす最大の彩度
  white: 246,  // この明るさ以上は完全に透明
  dark: 150,   // この明るさで影が最も濃い
  sh: 0.55,    // 影の最大の濃さ
  fringe: 2,   // にじみを消す幅(px, 1024基準)
  box: null,   // [x0,y0,x1,y1] 割合。この中だけ塗りつぶす
  keep: null,  // [[x0,y0,x1,y1],...] この中は塗りつぶさない
  glass: null, // [x0,y0,x1,y1, 強さ] ガラスの範囲
};

export function cleanImage(img, params = {}, maxSide = 1024) {
  const p = Object.assign({}, DEF, params);
  const sc = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * sc));
  const h = Math.max(1, Math.round(img.height * sc));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);
  if (params.feather) {
    // 写真のふち（切りっぱなしの左右・下）をなじませる
    const [fl, fr, fb, ft] = params.feather;
    cx.globalCompositeOperation = 'destination-out';
    const grad = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = cx.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); cx.fillStyle = gr; cx.fillRect(rx, ry, rw, rh); };
    if (fl) grad(0, 0, w * fl, 0, 0, 0, w * fl, h);
    if (fr) grad(w, 0, w * (1 - fr), 0, w * (1 - fr), 0, w * fr, h);
    if (fb) grad(0, h, 0, h * (1 - fb), 0, h * (1 - fb), w, h * fb);
    if (ft) grad(0, 0, 0, h * ft, 0, 0, w, h * ft);
    cx.globalCompositeOperation = 'source-over';
  }
  if (params.none) return finish(cv, cx, w, h, null, params.rowFrac ?? 0.03);
  const id = cx.getImageData(0, 0, w, h);
  const d = id.data;
  const N = w * h;
  const mn = new Uint8Array(N), sat = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const r = d[j], g = d[j + 1], b = d[j + 2];
    const lo = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const hi = r > g ? (r > b ? r : b) : (g > b ? g : b);
    mn[i] = lo; sat[i] = (hi - lo) / (hi + 1);
  }
  const fy0 = p.y0 * h, ffl = p.floor * h;
  // zones: [{box:[x0,y0,x1,y1], t, s, white, dark, ell:[cx,cy,rx,ry](この楕円の中は除外)}]
  const zones = (p.zones || []).map(z => Object.assign({}, p, z));
  const zoneOf = (x, y) => {
    const fx = x / w, fy = y / h;
    for (let k = 0; k < zones.length; k++) {
      const z = zones[k], b = z.box;
      if (fx < b[0] || fx > b[2] || fy < b[1] || fy > b[3]) continue;
      if (z.ell) { const ex = (fx - z.ell[0]) / z.ell[2], ey = (fy - z.ell[1]) / z.ell[3]; if (ex * ex + ey * ey < 1) continue; }
      if (z.edge) { const [ax, ay, bx, by] = z.edge; const xl = ax + (bx - ax) * (fy - ay) / (by - ay); if (fx > xl) continue; }
      return k;
    }
    return -1;
  };
  const inBox = (x, y) => {
    if (p.box && (x < p.box[0] * w || x > p.box[2] * w || y < p.box[1] * h || y > p.box[3] * h)) return false;
    if (p.keep) for (const k of p.keep) if (x >= k[0] * w && x <= k[2] * w && y >= k[1] * h && y <= k[3] * h) return false;
    return true;
  };
  const can = new Uint8Array(N); // 1=白, 2=影
  const zid = new Int8Array(N).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (d[i * 4 + 3] < 8) continue;
      const k = zones.length ? zoneOf(x, y) : -1;
      if (k >= 0) {
        const z = zones[k];
        if (mn[i] >= z.t && sat[i] <= z.s) { can[i] = 1; zid[i] = k; }
        continue;
      }
      if (zones.length && p.zonesOnly !== false) continue;
      if (y < fy0 || !inBox(x, y)) continue;
      if (mn[i] >= p.t && sat[i] <= p.s) can[i] = 1;
      else if (y >= ffl && mn[i] >= p.ts && sat[i] <= p.ss) can[i] = 2;
    }
  }
  // 外側（透明）から塗りつぶし
  const reg = new Uint8Array(N);
  const q = new Int32Array(N);
  let qh = 0, qt = 0;
  for (let i = 0; i < N; i++) {
    if (d[i * 4 + 3] < 8) { reg[i] = 3; q[qt++] = i; }
  }
  // 画像のふちに接している床のなごりからも始める
  const seedEdge = i => { if (!reg[i] && can[i]) { reg[i] = can[i]; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { seedEdge(x); seedEdge((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seedEdge(y * w); seedEdge(y * w + w - 1); }
  while (qh < qt) {
    const i = q[qh++];
    const x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const k of nb) {
      if (k < 0 || reg[k]) continue;
      if (can[k]) { reg[k] = can[k]; q[qt++] = k; }
    }
  }
  // 囲まれた穴（鉄骨のすきまの白など）：つながりに関係なく、範囲の中の白を消す
  if (p.holes) {
    const [hx0, hy0, hx1, hy1, ht, hs] = p.holes;
    for (let y = Math.floor(hy0 * h); y < Math.min(h, Math.ceil(hy1 * h)); y++) {
      for (let x = Math.floor(hx0 * w); x < Math.min(w, Math.ceil(hx1 * w)); x++) {
        const i = y * w + x;
        if (reg[i] || d[i * 4 + 3] < 8) continue;
        if (mn[i] >= ht && sat[i] <= hs) reg[i] = 4;
      }
    }
  }
  // 塗りつぶした所 → 影に変える
  for (let i = 0; i < N; i++) {
    if (reg[i] === 4) {
      const ht = p.holes[4];
      const k = Math.min(1, Math.max(0, (mn[i] - ht) / 18));
      d[i * 4 + 3] = d[i * 4 + 3] * (1 - k);
      continue;
    }
    const r = reg[i];
    if (r === 1 || r === 2) {
      const j = i * 4;
      const lum = (d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11);
      const zz = zid[i] >= 0 ? zones[zid[i]] : p;
      let k = (zz.white - lum) / Math.max(1, zz.white - zz.dark);
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      const a = d[j + 3] * Math.pow(k, 1.3) * p.sh;
      d[j] = 22; d[j + 1] = 20; d[j + 2] = 26; d[j + 3] = a;
    }
  }
  // にじみ取り：塗りつぶした所のとなり（fringe px 以内）の明るいピクセル
  const fr = Math.max(1, Math.round(p.fringe * Math.max(w, h) / 1024));
  if (fr > 0) {
    const dist = new Uint8Array(N).fill(255);
    let cur = [];
    for (let i = 0; i < N; i++) if (reg[i] === 1 || reg[i] === 2) { dist[i] = 0; cur.push(i); }
    for (let s = 1; s <= fr; s++) {
      const nxt = [];
      for (const i of cur) {
        const x = i % w, y = (i / w) | 0;
        const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
        for (const k of nb) {
          if (k < 0 || dist[k] <= s || reg[k]) continue;
          dist[k] = s; nxt.push(k);
        }
      }
      cur = nxt;
    }
    for (let i = 0; i < N; i++) {
      if (reg[i] || dist[i] === 255 || dist[i] === 0) continue;
      const j = i * 4;
      let wv = (mn[i] - 150) / (p.white - 150);
      if (zones.length && zoneOf(i % w, (i / w) | 0) < 0 && p.zonesOnly !== false) wv *= 0.6;
      wv = wv < 0 ? 0 : wv > 1 ? 1 : wv;
      wv *= sat[i] < 0.12 ? 1 : 0.5;
      wv *= 1 - (dist[i] - 1) / (fr + 1) * 0.5;
      if (wv <= 0) continue;
      const keepA = 1 - wv * 0.85;
      d[j + 3] = d[j + 3] * keepA;
      for (let c = 0; c < 3; c++) {
        const v = (d[j + c] - 255 * wv * 0.85) / keepA;
        d[j + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
  }
  // ガラス：白→透明
  if (p.glass) {
    const [gx0, gy0, gx1, gy1, k] = p.glass;
    for (let y = Math.floor(gy0 * h); y < Math.min(h, gy1 * h); y++) {
      for (let x = Math.floor(gx0 * w); x < Math.min(w, gx1 * w); x++) {
        const i = y * w + x, j = i * 4;
        if (reg[i] === 1 || reg[i] === 2 || d[j + 3] < 8) continue;
        const r = d[j], g = d[j + 1], b = d[j + 2];
        const al = Math.max(255 - r, 255 - g, 255 - b) / 255; // 白からの離れ
        const na = 1 - k * (1 - Math.min(1, al * 1.6 + 0.04));
        if (na >= 1) continue;
        for (let c = 0; c < 3; c++) {
          const v = 255 - (255 - d[j + c]) / Math.max(na, 0.05);
          d[j + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
        d[j + 3] = d[j + 3] * na;
      }
    }
  }
  cx.putImageData(id, 0, 0);
  return finish(cv, cx, w, h, d, p.rowFrac ?? 0.03);
}

// 実体（ほぼ不透明）の外わく・接地線を求める
// rowFrac: いちばん太い行の何割より細い行は「かけら」として外わくに入れない
function finish(cv, cx, w, h, d, rowFrac = 0.03) {
  if (!d) d = cx.getImageData(0, 0, w, h).data;
  const rc = new Int32Array(h);
  let maxC = 0;
  for (let y = 0; y < h; y++) {
    let cnt = 0;
    for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 170) cnt++;
    rc[y] = cnt; if (cnt > maxC) maxC = cnt;
  }
  const minRun = Math.max(2, Math.round(w * 0.004), Math.round(maxC * rowFrac));
  // すき間で区切られた「行のかたまり」のうち、いちばん重いものだけを実体とする
  const best = (cnt, n, thr, gap) => {
    let bs = -1, be = -1, bw = -1, s0 = -1, last = -1, wsum = 0;
    for (let i = 0; i <= n; i++) {
      const ok = i < n && cnt[i] >= thr;
      if (ok) {
        if (s0 < 0 || i - last > gap) { if (s0 >= 0 && wsum > bw) { bw = wsum; bs = s0; be = last; } s0 = i; wsum = 0; }
        last = i; wsum += cnt[i];
      }
    }
    if (s0 >= 0 && wsum > bw) { bw = wsum; bs = s0; be = last; }
    return [bs, be];
  };
  let [y0, y1] = best(rc, h, minRun, Math.max(2, Math.round(h * 0.015)));
  const cc = new Int32Array(w);
  let maxCC = 0;
  for (let y = Math.max(0, y0); y <= y1; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 170) cc[x]++;
  for (let x = 0; x < w; x++) if (cc[x] > maxCC) maxCC = cc[x];
  let [x0, x1] = best(cc, w, Math.max(1, Math.round(maxCC * rowFrac * 0.5)), Math.max(2, Math.round(w * 0.015)));
  if (x1 < 0 || y1 < 0) { x0 = 0; x1 = w - 1; y0 = 0; y1 = h - 1; }
  return { canvas: cv, w, h, box: { x0, y0, x1: x1 + 1, y1: y1 + 1 } };
}
