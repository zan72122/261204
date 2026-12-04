// 手続きで作る背景用のテクスチャ（床・砂・芝・アスファルト・紙・粒子・雲）。すべてタイル状につながる。
import { mkCanvas, ctx2 } from './assets.js';

// 乱数（シードつき）
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// 周期つき値ノイズ（fbm）。size×size の Float32Array（0..1）
function fbm(size, period, oct, seed, gain = 0.5, stretch = [1, 1]) {
  const out = new Float32Array(size * size);
  const R = rng(seed);
  let amp = 1, tot = 0, p = period;
  for (let o = 0; o < oct; o++) {
    const px = Math.max(1, Math.round(p * stretch[0])), py = Math.max(1, Math.round(p * stretch[1]));
    const lat = new Float32Array(px * py);
    for (let i = 0; i < lat.length; i++) lat[i] = R();
    for (let y = 0; y < size; y++) {
      const fy = y / size * py, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      const y0 = iy % py, y1 = (iy + 1) % py;
      for (let x = 0; x < size; x++) {
        const fx = x / size * px, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
        const x0 = ix % px, x1 = (ix + 1) % px;
        const a = lat[y0 * px + x0], b = lat[y0 * px + x1], c = lat[y1 * px + x0], d = lat[y1 * px + x1];
        out[y * size + x] += amp * ((a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy);
      }
    }
    tot += amp; amp *= gain; p *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function paint(size, fn) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  const id = g.createImageData(size, size), d = id.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, gg, b, a = 255] = fn(x, y, y * size + x);
    const j = (y * size + x) * 4;
    d[j] = r; d[j + 1] = gg; d[j + 2] = b; d[j + 3] = a;
  }
  g.putImageData(id, 0, 0);
  return c;
}
const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const TEX = {};

export function buildTextures() {
  const S = 256;
  // 粒子（フィルムの粒）
  {
    const R = rng(7);
    TEX.grain = paint(S, () => { const v = 128 + (R() - 0.5) * 90; return [v, v, v, 255]; });
  }
  // 木の床（板は横方向）
  {
    const n1 = fbm(S, 4, 4, 11, 0.55, [4, 0.25]);
    const n2 = fbm(S, 8, 3, 12);
    const R = rng(5);
    const planks = 5, ends = [], tones = [];
    for (let i = 0; i < planks; i++) { ends.push(R()); tones.push(0.82 + R() * 0.3); }
    TEX.wood = paint(S, (x, y, i) => {
      const pi = Math.floor(y / S * planks), fy = (y / S * planks) % 1;
      const seam = fy < 0.04 ? 0.5 : fy > 0.97 ? 0.8 : 1;
      const ev = (x / S + ends[pi]) % 1;
      const endSeam = ev < 0.006 ? 0.6 : 1;
      const grain = 0.8 + 0.4 * n1[i] + 0.08 * Math.sin((y * 1.3 + n1[i] * 40) * 0.9);
      const base = mixc([138, 92, 56], [188, 136, 90], n2[i]);
      const k = grain * tones[pi] * seam * endSeam;
      return [cl(base[0] * k), cl(base[1] * k), cl(base[2] * k)];
    });
  }
  // テーブルの木目（細かい）
  {
    const n1 = fbm(S, 2, 5, 21, 0.6, [6, 0.5]);
    const n2 = fbm(S, 4, 3, 22);
    TEX.table = paint(S, (x, y, i) => {
      const ring = 0.5 + 0.5 * Math.sin((y / S * 18 + n1[i] * 6) * Math.PI);
      const base = mixc([132, 84, 48], [176, 120, 74], n2[i] * 0.6 + ring * 0.4);
      const k = 0.85 + 0.25 * n1[i];
      return [cl(base[0] * k), cl(base[1] * k), cl(base[2] * k)];
    });
  }
  // 芝生
  {
    const n1 = fbm(S, 8, 5, 31, 0.6);
    const n2 = fbm(S, 3, 3, 32);
    const R = rng(33);
    TEX.grass = paint(S, (x, y, i) => {
      const base = mixc([58, 92, 34], [118, 148, 58], n2[i] * 0.7 + n1[i] * 0.3);
      const k = 0.7 + 0.6 * n1[i] + (R() - 0.5) * 0.35;
      return [cl(base[0] * k), cl(base[1] * k), cl(base[2] * k)];
    });
  }
  // アスファルト
  {
    const n1 = fbm(S, 6, 5, 41, 0.6);
    const R = rng(42);
    TEX.asphalt = paint(S, (x, y, i) => {
      let v = 78 + n1[i] * 40 + (R() - 0.5) * 34;
      if (R() < 0.012) v += 70;
      return [cl(v * 0.98), cl(v), cl(v * 1.04)];
    });
  }
  // 砂
  {
    const n1 = fbm(S, 5, 5, 51, 0.55);
    const n2 = fbm(S, 2, 3, 52);
    const R = rng(53);
    TEX.sand = paint(S, (x, y, i) => {
      const rip = 0.5 + 0.5 * Math.sin((y / S * 10 + n2[i] * 3 + x / S * 1) * Math.PI * 2);
      const base = mixc([196, 170, 128], [228, 206, 166], n1[i] * 0.7 + rip * 0.3);
      const k = 0.92 + (R() - 0.5) * 0.18;
      return [cl(base[0] * k), cl(base[1] * k), cl(base[2] * k)];
    });
  }
  // 石だたみ（広場）
  {
    const n1 = fbm(S, 6, 4, 61, 0.55);
    const R = rng(62);
    const tiles = 4, tone = [];
    for (let i = 0; i < tiles * tiles; i++) tone.push(0.88 + R() * 0.2);
    TEX.plaza = paint(S, (x, y, i) => {
      const tx = x / S * tiles, ty = y / S * tiles;
      const fx = tx % 1, fy = ty % 1;
      const grout = (fx < 0.03 || fy < 0.03) ? 0.62 : 1;
      const t = tone[Math.floor(ty) * tiles + Math.floor(tx)];
      const v = (150 + n1[i] * 50) * t * grout;
      return [cl(v * 1.02), cl(v * 0.99), cl(v * 0.94)];
    });
  }
  // 紙（スタジオの背景紙）
  {
    const n1 = fbm(S, 16, 3, 71, 0.5);
    TEX.paper = paint(S, (x, y, i) => { const v = 200 + n1[i] * 30; return [v, v, v]; });
  }
  // 遠くから見た草原（色むら・木立）
  {
    const n1 = fbm(S, 3, 5, 81, 0.55);
    const n2 = fbm(S, 6, 4, 82, 0.6);
    const n3 = fbm(S, 12, 3, 84, 0.5);
    TEX.fields = paint(S, (x, y, i) => {
      let base = mixc([84, 112, 50], [146, 150, 78], n1[i]);
      base = mixc(base, [120, 104, 70], Math.max(0, n2[i] - 0.55) * 1.6);
      const tree = n3[i] > 0.62 ? Math.min(1, (n3[i] - 0.62) * 8) : 0;
      base = mixc(base, [44, 66, 34], tree * 0.8);
      const k = 0.88 + n2[i] * 0.24;
      return [cl(base[0] * k), cl(base[1] * k), cl(base[2] * k)];
    });
  }
  // 水面
  {
    const n1 = fbm(S, 4, 5, 91, 0.6, [2, 0.5]);
    TEX.water = paint(S, (x, y, i) => {
      const v = n1[i];
      const base = mixc([22, 70, 104], [70, 140, 170], v);
      return [cl(base[0]), cl(base[1]), cl(base[2])];
    });
  }
  // 雲（横長、左右がつながる）
  TEX.clouds = makeClouds(1024, 256, 101);
  // 木もれ日の模様
  {
    const n1 = fbm(S, 10, 3, 111, 0.5);
    TEX.dapple = paint(S, (x, y, i) => {
      const v = n1[i];
      const a = v > 0.6 ? Math.min(1, (v - 0.6) * 8) : 0;
      return [255, 236, 190, Math.round(a * 255)];
    });
  }
  // 街灯の光だまり（タイル1枚に1つ、ふちはなめらかに）
  {
    const RL = rng(131), L = [];
    for (let i = 0; i < 4; i++) L.push([RL(), RL(), 0.12 + RL() * 0.14, 0.5 + RL() * 0.5]);
    TEX.lamps = paint(S, (x, y) => {
      let a = 0;
      for (const [lx, ly, lr, la] of L) {
        let dx = Math.abs(x / S - lx), dy = Math.abs(y / S - ly);
        dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
        const r = Math.sqrt(dx * dx + dy * dy * 1.6) / lr;
        if (r < 1) a = Math.max(a, (1 - r) * (1 - r) * la);
      }
      return [255, 190, 120, Math.round(a * 255)];
    });
  }
  // こうせん（コースティクス）
  {
    const n1 = fbm(S, 5, 3, 121, 0.5);
    const n2 = fbm(S, 7, 3, 122, 0.5);
    TEX.caustic = paint(S, (x, y, i) => {
      const v = Math.abs(n1[i] - n2[i]);
      const a = v < 0.05 ? (1 - v / 0.05) : 0;
      return [210, 245, 255, Math.round(a * 200)];
    });
  }
}

function makeClouds(w, h, seed) {
  const c = mkCanvas(w, h), g = ctx2(c);
  const R = rng(seed);
  for (let i = 0; i < 90; i++) {
    const x = R() * w, y = h * (0.35 + R() * 0.5), r = 20 + R() * 70 * (y / h);
    for (const dx of [-w, 0, w]) {
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(0.6, 'rgba(255,255,255,0.22)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath(); g.ellipse(x + dx, y, r * 2.2, r * 0.8, 0, 0, Math.PI * 2); g.fill();
    }
  }
  return c;
}

// 遠くの山なみ・まち・木の シルエット（地平線からの高さの割合で）
export function ridge(seed, n, rough, base, amp) {
  const R = rng(seed);
  const pts = [];
  let v = 0.5;
  const oct = [];
  for (let k = 0; k < 5; k++) { const a = []; for (let i = 0; i <= (4 << k); i++) a.push(R()); oct.push(a); }
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let s = 0, am = 1, tot = 0;
    for (let k = 0; k < 5; k++) {
      const m = oct[k].length - 1, f = t * m, j = Math.floor(f), u = f - j;
      const a = oct[k][j % (m + 1)], b = oct[k][(j + 1) % (m + 1)];
      s += am * (a + (b - a) * (u * u * (3 - 2 * u))); tot += am; am *= rough;
    }
    v = s / tot;
    pts.push(base + amp * v);
  }
  return pts;
}

export function skyline(seed, n) {
  const R = rng(seed);
  const out = [];
  let x = 0;
  while (x < 1) {
    const w = 0.004 + R() * 0.018;
    const h = 0.15 + Math.pow(R(), 2.2) * 0.85;
    out.push({ x, w, h, lit: R(), cols: 2 + Math.floor(R() * 5) });
    x += w + (R() < 0.3 ? R() * 0.006 : 0);
  }
  return out;
}
