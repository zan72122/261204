// 背景：空・遠くの景色・地面（遠近つき）・場面ごとの小物。すべてコードで描く（新しい素材は作らない）
import { V } from './view.js';
import { SPR, mkCanvas, ctx2, pickMip } from './assets.js';
import { rng, noise1, TAU, clamp, lerp } from './util.js';

// ---- 地面の模様（つながるタイル） ----
const TEX = {};
function valueNoise(size, period, oct, seed) {
  const out = new Float32Array(size * size);
  const R = rng(seed);
  let amp = 1, tot = 0, p = period;
  for (let o = 0; o < oct; o++) {
    const lat = new Float32Array(p * p);
    for (let i = 0; i < lat.length; i++) lat[i] = R();
    for (let y = 0; y < size; y++) {
      const fy = y / size * p, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x / size * p, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
        const a = lat[(iy % p) * p + ix % p], b = lat[(iy % p) * p + (ix + 1) % p], c = lat[((iy + 1) % p) * p + ix % p], d = lat[((iy + 1) % p) * p + (ix + 1) % p];
        out[y * size + x] += amp * lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
      }
    }
    tot += amp; amp *= 0.5; p *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function paintTex(size, fn) {
  const c = mkCanvas(size, size), g = c.getContext('2d');
  const id = g.createImageData(size, size), d = id.data;
  for (let i = 0; i < size * size; i++) {
    const [r, gg, b] = fn(i % size, (i / size) | 0, i);
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}
function buildTex() {
  const S = 256;
  const n1 = valueNoise(S, 8, 5, 11), n2 = valueNoise(S, 32, 3, 12), n3 = valueNoise(S, 4, 4, 13);
  const R = rng(5);
  // 芝生
  TEX.grass = paintTex(S, (x, y, i) => { const v = n1[i] * 0.6 + n2[i] * 0.4, s = R() * 0.25; return [70 + v * 60 + s * 40, 130 + v * 70 + s * 50, 50 + v * 30]; });
  {
    const g = TEX.grass.getContext('2d');
    for (let k = 0; k < 2600; k++) {
      const x = R() * S, y = R() * S, l = 3 + R() * 7, a = -Math.PI / 2 + (R() - 0.5) * 0.9;
      g.strokeStyle = R() < 0.5 ? 'rgba(170,220,90,0.55)' : 'rgba(30,80,20,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  // 乾いた土
  TEX.dirt = paintTex(S, (x, y, i) => { const v = n1[i] * 0.7 + n2[i] * 0.3, s = R() * 0.18; return [168 + v * 50 + s * 30, 140 + v * 40 + s * 25, 104 + v * 30 + s * 20]; });
  // 黒い土（ありの場面・こまかい石）
  TEX.soil = paintTex(S, (x, y, i) => { const v = n1[i] * 0.5 + n2[i] * 0.5, s = R() * 0.3; return [96 + v * 50 + s * 40, 76 + v * 40 + s * 30, 56 + v * 30 + s * 20]; });
  {
    const g = TEX.soil.getContext('2d');
    for (let k = 0; k < 260; k++) {
      const x = R() * S, y = R() * S, r = 1 + R() * 4.5, c = 120 + R() * 100;
      g.fillStyle = `rgb(${c},${c * 0.92},${c * 0.82})`; g.beginPath(); g.ellipse(x, y, r * 1.3, r, R() * 3, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, TAU); g.fill();
    }
  }
  // 石だたみ（目地は別に線で描く）
  TEX.stone = paintTex(S, (x, y, i) => { const v = n1[i] * 0.5 + n3[i] * 0.5, s = R() * 0.08; return [200 + v * 34 + s * 20, 192 + v * 30 + s * 18, 178 + v * 26 + s * 16]; });
  // アスファルト
  TEX.asphalt = paintTex(S, (x, y, i) => { const s = R() * 0.5, v = n2[i]; const c = 78 + v * 26 + s * 28; return [c, c, c * 1.03]; });
  // 木の床（木目だけ。板の線は別に描く）
  TEX.wood = paintTex(S, (x, y, i) => {
    const grain = Math.sin(x * 0.05 + n2[i] * 10 + y * 0.002) * 0.5 + 0.5;
    return [170 + grain * 26 + n1[i] * 14, 118 + grain * 18 + n1[i] * 10, 74 + grain * 10];
  });
  // 砂（恐竜の場面）
  TEX.sand = paintTex(S, (x, y, i) => { const v = n1[i] * 0.6 + n2[i] * 0.4, s = R() * 0.2; return [190 + v * 40 + s * 20, 160 + v * 36 + s * 18, 112 + v * 26 + s * 12]; });
}

// ---- 場面ごとの設定 ----
// sky: [上, 下], ground: 模様, tile: 模様1枚の m, far: 遠景, props: 小物
export const BGS = {
  garden: { sky: ['#7fb6ea', '#e9f3fb'], ground: 'stone', tile: 1.6, grid: 0.45, groundTint: 'rgba(255,240,215,0.12)', far: 'trees', props: 'clothesline' },
  yard: { sky: ['#78b4ec', '#eef6fc'], ground: 'grass', tile: 1.2, far: 'houses', props: 'fence' },
  zoo: { sky: ['#89bfe8', '#f6efdf'], ground: 'dirt', tile: 6, far: 'savanna', props: 'rocks' },
  park: { sky: ['#6fb0ee', '#eaf5fc'], ground: 'grass', tile: 1.5, far: 'trees', props: 'flowers' },
  road: { sky: ['#78b2e6', '#f2f2ee'], ground: 'asphalt', tile: 5, far: 'fuji', props: 'busstop' },
  soil: { sky: ['#9cc6a0', '#e8f0d8'], ground: 'soil', tile: 0.05, far: 'bokeh', props: 'anthill' },
  bedroom: { indoor: 1, wall: ['#f3e6d0', '#e9d6b8'], ground: 'wood', tile: 1.4, planks: 0.18, far: 'room', props: 'room' },
  meadow: { sky: ['#5ea4ea', '#e4f1fb'], ground: 'grass', tile: 3, far: 'hills', props: 'flowers' },
  prehistoric: { sky: ['#e9a56b', '#fbe3b8'], ground: 'sand', tile: 8, far: 'volcano', props: 'ferns' },
  town: { sky: ['#6aa9e8', '#f4ecdc'], ground: 'stone', tile: 2, grid: 0.6, far: 'city', props: 'none' },
  sea: { sky: ['#4f97e0', '#dff0fb'], ground: 'sea', tile: 30, far: 'seahz', props: 'none' },
  street: { sky: ['#7cb3e5', '#f3efe6'], ground: 'asphalt', tile: 5, far: 'city', props: 'curb' },
};

let built = false;
export function initBg() { if (!built) { buildTex(); built = true; } }

// 地平線（画面の y）。カメラが下を向いた場面では上に上がる
export function horizonY() {
  const want = V.H * (V.hz ?? 0.42);
  return Math.min(want, V.sy(0) - 8);
}

export function drawBg(g, name, t) {
  const B = BGS[name] || BGS.park;
  const hy = horizonY();
  const gy = V.sy(0);
  if (B.indoor) return drawRoom(g, B, t, hy, gy);
  // 空
  const sky = g.createLinearGradient(0, 0, 0, Math.max(10, hy));
  sky.addColorStop(0, B.sky[0]); sky.addColorStop(1, B.sky[1]);
  g.fillStyle = sky; g.fillRect(0, 0, V.W, Math.max(0, hy) + 2);
  if (hy > 0) {
    drawSun(g, name, hy);
    drawClouds(g, t, hy, name);
    drawFar(g, B.far, t, hy);
  }
  // 地面
  if (B.ground === 'sea') drawSea(g, t, hy, gy);
  else drawGround(g, B, hy, gy);
  if (B.props && B.props !== 'none') drawProps(g, B.props, t, hy, gy);
}

function drawSun(g, name, hy) {
  const x = V.W * 0.82 - V.x * V.ppm * 0.004, y = Math.min(hy * 0.3, V.H * 0.16);
  const warm = name === 'prehistoric';
  const r = V.H * 0.32;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, warm ? 'rgba(255,236,190,0.95)' : 'rgba(255,255,245,0.95)');
  gr.addColorStop(0.08, warm ? 'rgba(255,220,160,0.6)' : 'rgba(255,253,235,0.55)');
  gr.addColorStop(1, 'rgba(255,250,230,0)');
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawClouds(g, t, hy, name) {
  const R = rng(name.length * 31 + 7);
  g.save();
  for (let i = 0; i < 7; i++) {
    const depth = 0.3 + R() * 0.7;
    const w = V.W * (0.12 + R() * 0.18) * depth;
    const span = V.W + w * 2;
    let x = (R() * span + t * 6 * depth - V.x * V.ppm * 0.01 * depth) % span;
    if (x < 0) x += span;
    x -= w;
    const y = hy * (0.12 + R() * 0.55) + (V.y * V.ppm * 0.004) * depth;
    if (y > hy - 10) continue;
    g.globalAlpha = 0.55 + 0.35 * depth;
    for (let k = 0; k < 5; k++) {
      const cx = x + (k - 2) * w * 0.2 + R() * w * 0.05, cy = y + Math.abs(k - 2) * w * 0.03;
      const r = w * (0.2 + R() * 0.12) * (k === 2 ? 1.25 : 1);
      const gr = g.createRadialGradient(cx, cy - r * 0.3, 0, cx, cy, r);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(250,252,255,0.85)'); gr.addColorStop(1, 'rgba(240,245,252,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    }
  }
  g.restore();
}

// 遠くの景色（地平線にそって、ゆっくり横に流れる）
function drawFar(g, kind, t, hy) {
  const par = V.x * V.ppm * 0.03;
  g.save();
  const ridge = (amp, freq, seed, col, off = 0, base = hy) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(-10, base + 2);
    for (let x = -10; x <= V.W + 10; x += 8) {
      const wx = (x + par * (1 + off)) / V.H;
      const h = (noise1(wx * freq, seed) * 0.5 + 0.5) * amp + (noise1(wx * freq * 3.1, seed + 3) * 0.5 + 0.5) * amp * 0.3;
      g.lineTo(x, base - h * V.H);
    }
    g.lineTo(V.W + 10, base + 2); g.closePath(); g.fill();
  };
  switch (kind) {
    case 'trees': case 'hills': case 'houses': {
      ridge(0.09, 2.2, 1, 'rgba(120,160,190,0.55)', -0.5);
      ridge(0.06, 3.5, 2, kind === 'hills' ? 'rgba(110,160,110,0.8)' : 'rgba(90,140,90,0.75)', 0);
      if (kind !== 'hills') treeLine(g, hy, par, kind === 'houses');
      break;
    }
    case 'savanna': {
      ridge(0.05, 1.6, 4, 'rgba(160,170,180,0.55)', -0.5);
      ridge(0.025, 3, 5, 'rgba(190,170,120,0.8)', 0);
      acacias(g, hy, par);
      break;
    }
    case 'fuji': {
      const sp = SPR.fuji;
      if (sp) {
        const w = V.H * 1.3, h = w * sp.H / sp.W;
        const x = V.W * 0.62 - w / 2 - par * 0.3;
        g.globalAlpha = 0.85;
        g.drawImage(pickMip(sp.levels, w), x, hy - h * 0.93, w, h);
        g.globalAlpha = 0.35; g.fillStyle = '#dfe9f2'; g.fillRect(x, hy - h, w, h);
        g.globalAlpha = 1;
      }
      ridge(0.03, 3, 6, 'rgba(110,150,110,0.85)', 0);
      treeLine(g, hy, par, false);
      break;
    }
    case 'city': {
      ridge(0.05, 2, 7, 'rgba(140,170,200,0.45)', -0.5);
      cityLine(g, hy, par);
      break;
    }
    case 'volcano': {
      const x = V.W * 0.3 - par * 0.4, b = hy + 2, h = V.H * 0.28;
      g.fillStyle = 'rgba(120,90,80,0.7)';
      g.beginPath(); g.moveTo(x - h * 1.6, b); g.lineTo(x - h * 0.22, b - h); g.lineTo(x + h * 0.22, b - h); g.lineTo(x + h * 1.6, b); g.closePath(); g.fill();
      for (let i = 0; i < 6; i++) {
        const k = ((t * 0.05 + i / 6) % 1), r = h * (0.12 + k * 0.4);
        g.fillStyle = `rgba(200,180,170,${0.35 * (1 - k)})`;
        g.beginPath(); g.arc(x + k * h * 0.6, b - h - k * h * 0.9, r, 0, TAU); g.fill();
      }
      ridge(0.04, 2.5, 8, 'rgba(150,120,80,0.75)', 0);
      ferns(g, hy, par, 0.55, 'rgba(70,95,50,0.75)');
      break;
    }
    case 'seahz': {
      ridge(0.025, 1.5, 9, 'rgba(120,150,170,0.5)', -0.6);
      break;
    }
    case 'bokeh': {
      // 草むらのボケ
      for (let i = 0; i < 26; i++) {
        const R = rng(100 + i);
        const x = ((R() * V.W * 1.4 - par * 3) % (V.W * 1.4) + V.W * 1.4) % (V.W * 1.4) - V.W * 0.2, y = hy * (0.2 + R() * 0.9), r = V.H * (0.03 + R() * 0.09);
        const c = R() < 0.3 ? '255,250,210' : R() < 0.6 ? '150,200,120' : '90,150,80';
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${c},0.55)`); gr.addColorStop(0.8, `rgba(${c},0.35)`); gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      // ぼけた草の葉
      g.strokeStyle = 'rgba(60,110,50,0.35)'; g.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const R = rng(300 + i);
        const x = R() * V.W - par * 2 % V.W, w = V.H * (0.02 + R() * 0.03);
        g.lineWidth = w;
        g.beginPath(); g.moveTo(x, hy + 4); g.quadraticCurveTo(x + w * 2, hy - V.H * 0.2, x + w * (3 + R() * 4), hy - V.H * (0.25 + R() * 0.25)); g.stroke();
      }
      break;
    }
  }
  // 空気のかすみ（地平線ぞい）
  const hz = g.createLinearGradient(0, hy - V.H * 0.12, 0, hy + 4);
  hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, 'rgba(240,244,248,0.5)');
  g.fillStyle = hz; g.fillRect(0, hy - V.H * 0.12, V.W, V.H * 0.12 + 4);
  g.restore();
}

function treeLine(g, hy, par, houses) {
  const R = rng(77);
  const span = V.W * 2;
  for (let i = 0; i < 26; i++) {
    let x = ((R() * span - par * 1.2) % span + span) % span - V.W * 0.3;
    const s = V.H * (0.035 + R() * 0.04);
    if (houses && i % 3 === 0) {
      g.fillStyle = 'rgba(200,190,175,0.9)'; g.fillRect(x - s, hy - s * 1.3, s * 2, s * 1.3);
      g.fillStyle = 'rgba(150,80,70,0.9)'; g.beginPath(); g.moveTo(x - s * 1.2, hy - s * 1.3); g.lineTo(x, hy - s * 2.1); g.lineTo(x + s * 1.2, hy - s * 1.3); g.fill();
      continue;
    }
    g.fillStyle = `rgba(${60 + R() * 30},${110 + R() * 30},${60 + R() * 20},0.9)`;
    g.beginPath(); g.ellipse(x, hy - s * 1.1, s * 0.9, s * 1.2, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(x + s * 0.5, hy - s * 0.8, s * 0.7, s * 0.8, 0, 0, TAU); g.fill();
  }
}
function acacias(g, hy, par) {
  const R = rng(88);
  for (let i = 0; i < 7; i++) {
    const x = ((R() * V.W * 1.6 - par) % (V.W * 1.6) + V.W * 1.6) % (V.W * 1.6) - V.W * 0.3, s = V.H * (0.03 + R() * 0.03);
    g.strokeStyle = 'rgba(90,80,60,0.8)'; g.lineWidth = s * 0.12;
    g.beginPath(); g.moveTo(x, hy); g.lineTo(x + s * 0.2, hy - s * 1.2); g.stroke();
    g.fillStyle = 'rgba(95,120,70,0.85)';
    g.beginPath(); g.ellipse(x + s * 0.2, hy - s * 1.3, s * 1.4, s * 0.32, 0, 0, TAU); g.fill();
  }
}
function cityLine(g, hy, par) {
  const R = rng(99);
  let x = -((par * 1.5) % 400) - 400;
  while (x < V.W + 50) {
    const w = V.H * (0.03 + R() * 0.05), h = V.H * (0.04 + R() * 0.16);
    const c = 150 + R() * 50;
    g.fillStyle = `rgba(${c * 0.9},${c * 0.95},${c},0.85)`; g.fillRect(x, hy - h, w, h + 2);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let wy = hy - h + 6; wy < hy - 6; wy += 9) for (let wx = x + 4; wx < x + w - 5; wx += 8) if (R() < 0.6) g.fillRect(wx, wy, 3, 4);
    x += w + R() * 10;
  }
}
function ferns(g, hy, par, k, col) {
  const R = rng(55);
  for (let i = 0; i < 14; i++) {
    const x = ((R() * V.W * 1.5 - par * 1.3) % (V.W * 1.5) + V.W * 1.5) % (V.W * 1.5) - V.W * 0.2, s = V.H * (0.04 + R() * 0.06) * k;
    g.strokeStyle = col; g.lineWidth = Math.max(1, s * 0.06);
    for (let j = -3; j <= 3; j++) {
      g.beginPath(); g.moveTo(x, hy); g.quadraticCurveTo(x + j * s * 0.15, hy - s, x + j * s * 0.45, hy - s * (1.2 - Math.abs(j) * 0.12)); g.stroke();
    }
  }
}

// 遠近のある地面（帯に分けて模様の大きさを変える）
function drawGround(g, B, hy, gy) {
  const tex = TEX[B.ground];
  const top = Math.max(0, hy);
  if (top >= V.H) return;
  const base = { grass: '#6a9a48', dirt: '#b39a74', soil: '#6e5a44', stone: '#c4baa8', asphalt: '#5d5f63', wood: '#a7774a', sand: '#c7aa78' }[B.ground] || '#888';
  g.fillStyle = base; g.fillRect(0, top, V.W, V.H - top);
  if (tex) {
    const pat = g.createPattern(tex, 'repeat');
    const span = Math.max(1, gy - hy);
    const N = 34;
    let y = top;
    for (let i = 0; i < N && y < V.H; i++) {
      // 地平線の近くほど細かく
      const y2 = Math.min(V.H, hy + (V.H - hy) * Math.pow((i + 1) / N, 1.7));
      if (y2 <= y + 0.5) continue;
      const ym = (y + y2) / 2;
      const q = Math.max(0.004, (ym - hy) / span); // 舞台の面で1
      const sc = V.ppm * q * B.tile / tex.width;
      const ox = V.W / 2 - V.x * V.ppm * q;
      pat.setTransform(new DOMMatrix([sc, 0, 0, sc * 0.5, ox, hy]));
      g.fillStyle = pat; g.fillRect(0, y, V.W, y2 - y + 0.6);
      y = y2;
    }
  }
  if (B.grid) gridLines(g, hy, gy, B.grid, 'rgba(120,105,85,0.35)', true);
  if (B.planks) gridLines(g, hy, gy, B.planks, 'rgba(90,55,25,0.45)', false);
  // 遠くはかすむ
  const fog = g.createLinearGradient(0, top, 0, Math.min(V.H, top + (gy - hy) * 0.6 + 40));
  fog.addColorStop(0, 'rgba(235,240,245,0.65)'); fog.addColorStop(1, 'rgba(235,240,245,0)');
  g.fillStyle = fog; g.fillRect(0, top, V.W, V.H - top);
  if (B.groundTint) { g.fillStyle = B.groundTint; g.fillRect(0, top, V.W, V.H - top); }
  // 手前は少し暗く（ビネット）
  const vg = g.createLinearGradient(0, V.H * 0.75, 0, V.H);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = vg; g.fillRect(0, V.H * 0.75, V.W, V.H * 0.25);
}

// 遠近の目地：奥行きの線（横）と、地平線の一点に集まる線（縦）
function gridLines(g, hy, gy, T, col, cols) {
  const span = gy - hy;
  if (span < 4) return;
  const D = (V.W / V.ppm) * 1.1; // 舞台までのきょり（m）
  // 線どうしが 10px より細かくならないように、目地の間かくを2倍ずつ
  let step = T;
  while (step * V.ppm < 22) step *= 2;
  g.save();
  g.strokeStyle = col; g.lineWidth = 1.2;
  g.beginPath();
  // 横の線（奥行き z = k*step）
  for (let k = -40; k < 400; k++) {
    const z = k * step;
    if (D + z <= 0.01) continue;
    const q = D / (D + z);
    const y = hy + span * q;
    if (y > V.H + 2) continue;
    if (y - hy < 3) break;
    g.moveTo(0, y); g.lineTo(V.W, y);
  }
  if (cols) {
    const qb = (V.H - hy) / span;
    const x0 = V.x - (V.W / 2) / (V.ppm * qb), x1 = V.x + (V.W / 2) / (V.ppm * qb);
    for (let j = Math.floor(x0 / step); j <= Math.ceil(x1 / step); j++) {
      const xb = V.W / 2 + (j * step - V.x) * V.ppm * qb;
      g.moveTo(V.W / 2 + (j * step - V.x) * V.ppm * 0.02, hy + span * 0.02); g.lineTo(xb, V.H);
    }
  }
  g.stroke();
  g.restore();
}

function drawSea(g, t, hy, gy) {
  const top = Math.max(0, hy);
  const gr = g.createLinearGradient(0, top, 0, V.H);
  gr.addColorStop(0, '#5f9fc9'); gr.addColorStop(0.3, '#2f78ad'); gr.addColorStop(1, '#13507f');
  g.fillStyle = gr; g.fillRect(0, top, V.W, V.H - top);
  // 波のきらめき（遠近つき）
  const span = Math.max(1, gy - hy);
  g.save();
  for (let i = 0; i < 90; i++) {
    const R = rng(i * 13 + 1);
    const q = Math.pow(R(), 1.6) * 1.8 + 0.02;
    const y = hy + q * span;
    if (y > V.H + 10) continue;
    const wxs = (R() * 200 - 100);
    const x = V.W / 2 + ((wxs - V.x) * V.ppm * q) % (V.W * 1.2);
    const w = (20 + R() * 40) * q * V.ppm / 40, ph = t * (1 + R()) + R() * 9;
    g.globalAlpha = (0.25 + 0.35 * Math.max(0, Math.sin(ph))) * Math.min(1, q * 3);
    g.strokeStyle = '#d8f0ff'; g.lineWidth = Math.max(1, q * 3);
    g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y - w * 0.12, x + w, y); g.stroke();
  }
  g.restore();
  const fog = g.createLinearGradient(0, top, 0, top + 60);
  fog.addColorStop(0, 'rgba(230,240,250,0.6)'); fog.addColorStop(1, 'rgba(230,240,250,0)');
  g.fillStyle = fog; g.fillRect(0, top, V.W, 60);
}

// 部屋（くまのおやすみ）：壁と床
function drawRoom(g, B, t, hy, gy) {
  // 壁と床のさかい（舞台の少し奥）
  const wb = lerp(hy, gy, 0.55);
  const wall = g.createLinearGradient(0, 0, 0, wb);
  wall.addColorStop(0, '#d9c7aa'); wall.addColorStop(1, '#f2e5cf');
  g.fillStyle = wall; g.fillRect(0, 0, V.W, wb + 1);
  // 壁紙の小さな模様（奥の面として）
  const k = (wb - hy) / Math.max(1, gy - hy);
  const step = Math.max(14, 0.35 * V.ppm * k);
  g.fillStyle = 'rgba(190,160,120,0.18)';
  const ox = (V.W / 2 - V.x * V.ppm * k) % step;
  for (let x = ox - step; x < V.W + step; x += step) {
    for (let y = wb - step * 0.5; y > -step; y -= step) {
      g.beginPath(); g.arc(x + ((Math.round(y / step) % 2) ? step / 2 : 0), y, step * 0.06, 0, TAU); g.fill();
    }
  }
  // 窓（夜空と月）
  const wx = V.W / 2 + (1.1 - V.x) * V.ppm * k, ww = 1.0 * V.ppm * k, wh = 0.9 * V.ppm * k, wy = wb - 1.6 * V.ppm * k;
  if (ww > 4) {
    g.fillStyle = '#f6efe2'; g.fillRect(wx - ww / 2 - ww * 0.06, wy - wh - ww * 0.06, ww * 1.12, wh + ww * 0.12);
    const sky = g.createLinearGradient(0, wy - wh, 0, wy);
    sky.addColorStop(0, '#1d2b55'); sky.addColorStop(1, '#3d4f86');
    g.fillStyle = sky; g.fillRect(wx - ww / 2, wy - wh, ww, wh);
    g.fillStyle = '#fff6cc'; g.beginPath(); g.arc(wx + ww * 0.22, wy - wh * 0.7, ww * 0.1, 0, TAU); g.fill();
    g.fillStyle = '#2b3a6a'; g.beginPath(); g.arc(wx + ww * 0.26, wy - wh * 0.73, ww * 0.09, 0, TAU); g.fill();
    const R = rng(4);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 9; i++) { const sx = wx - ww / 2 + R() * ww, sy = wy - wh + R() * wh; const tw = 0.5 + 0.5 * Math.sin(t * 2 + i); g.globalAlpha = tw; g.fillRect(sx, sy, 2, 2); }
    g.globalAlpha = 1;
    g.fillStyle = '#e9dcc6'; g.fillRect(wx - 1.5, wy - wh, 3, wh); g.fillRect(wx - ww / 2, wy - wh / 2 - 1.5, ww, 3);
    // カーテン
    g.fillStyle = 'rgba(120,150,200,0.85)';
    g.fillRect(wx - ww / 2 - ww * 0.28, wy - wh - ww * 0.1, ww * 0.22, wh + ww * 0.35);
    g.fillRect(wx + ww / 2 + ww * 0.06, wy - wh - ww * 0.1, ww * 0.22, wh + ww * 0.35);
  }
  // 幅木
  g.fillStyle = '#c9b08c'; g.fillRect(0, wb - Math.max(2, 0.08 * V.ppm * k), V.W, Math.max(2, 0.08 * V.ppm * k));
  // 床
  drawGround(g, B, wb, gy);
  // 夜のあかり（ランプの光だまり）
  const lx = V.sx(-1.2), ly = V.sy(1.0);
  const lr = 3 * V.ppm;
  const lg = g.createRadialGradient(lx, ly, 0, lx, ly, lr);
  lg.addColorStop(0, 'rgba(255,220,150,0.35)'); lg.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = lg; g.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
}

// 場面の小物（世界座標で置く）
function drawProps(g, kind, t, hy, gy) {
  const s = V.ppm;
  switch (kind) {
    case 'clothesline': {
      // 奥にある ものほしと、ゆれるタオル（おふろの気配）
      const q = 0.45, yb = lerp(hy, gy, q), sq = s * q;
      const px = wx => V.W / 2 + (wx - V.x) * sq;
      const x0 = px(-1.2), x1 = px(1.6), y = yb - 1.3 * sq;
      g.save(); g.globalAlpha = 0.9;
      g.strokeStyle = '#8b7a66'; g.lineWidth = Math.max(1, 0.03 * sq);
      g.beginPath(); g.moveTo(x0, yb); g.lineTo(x0, y); g.moveTo(x1, yb); g.lineTo(x1, y); g.stroke();
      g.strokeStyle = '#eee'; g.lineWidth = Math.max(1, 0.008 * sq);
      g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + 0.08 * sq, x1, y); g.stroke();
      const sway = Math.sin(t * 1.3) * 0.03 * sq;
      const tw = 0.34 * sq, th = 0.48 * sq, tx = (x0 + x1) / 2 - tw * 0.2;
      g.fillStyle = '#9fd3e8'; g.beginPath(); g.moveTo(tx - tw / 2, y + 0.05 * sq); g.lineTo(tx + tw / 2, y + 0.05 * sq); g.lineTo(tx + tw / 2 + sway, y + th); g.lineTo(tx - tw / 2 + sway, y + th); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(tx - tw / 2 + sway * 0.8, y + th * 0.8, tw, 0.04 * sq);
      const tx2 = tx + tw * 1.4;
      g.fillStyle = '#ffd1dc'; g.beginPath(); g.moveTo(tx2 - tw * 0.3, y + 0.05 * sq); g.lineTo(tx2 + tw * 0.3, y + 0.05 * sq); g.lineTo(tx2 + tw * 0.3 + sway, y + th * 0.75); g.lineTo(tx2 - tw * 0.3 + sway, y + th * 0.75); g.closePath(); g.fill();
      g.restore();
      // しゃぼん玉
      for (let i = 0; i < 6; i++) {
        const k = (t * 0.07 + i / 6) % 1;
        const bx = V.sx(-0.8 + i * 0.35 + Math.sin(t * 0.8 + i) * 0.08), by = V.sy(0.2 + k * 1.6);
        const r = (0.03 + (i % 3) * 0.012) * s;
        g.globalAlpha = Math.sin(k * Math.PI) * 0.8;
        const bg = g.createRadialGradient(bx - r * 0.3, by - r * 0.3, 0, bx, by, r);
        bg.addColorStop(0, 'rgba(255,255,255,0.7)'); bg.addColorStop(0.7, 'rgba(200,230,255,0.15)'); bg.addColorStop(0.9, 'rgba(255,200,240,0.5)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = bg; g.beginPath(); g.arc(bx, by, r, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'fence': {
      const q = 0.5, yb = lerp(hy, gy, q), ph = 1.0 * s * q, pw = 0.09 * s * q, gap = 0.16 * s * q;
      if (pw < 1) break;
      const ox = (V.W / 2 - V.x * s * q) % (pw + gap);
      g.fillStyle = '#e9e2d4';
      for (let x = ox - pw - gap; x < V.W + pw; x += pw + gap) {
        g.beginPath(); g.moveTo(x, yb); g.lineTo(x, yb - ph); g.lineTo(x + pw / 2, yb - ph - pw * 0.6); g.lineTo(x + pw, yb - ph); g.lineTo(x + pw, yb); g.fill();
      }
      g.fillStyle = '#d6cdbb'; g.fillRect(0, yb - ph * 0.8, V.W, pw * 0.7); g.fillRect(0, yb - ph * 0.3, V.W, pw * 0.7);
      flowersRow(g, t, lerp(hy, gy, 0.56), s * 0.56, 3);
      break;
    }
    case 'flowers': flowersRow(g, t, lerp(hy, gy, 0.6), s * 0.6, 1); break;
    case 'rocks': {
      const R = rng(21);
      for (let i = 0; i < 8; i++) {
        const q = 0.4 + R() * 0.5, wx = -15 + R() * 40, y = lerp(hy, gy, q), x = V.W / 2 + (wx - V.x) * s * q, r = (0.3 + R() * 0.6) * s * q;
        g.fillStyle = 'rgba(150,135,115,0.9)'; g.beginPath(); g.ellipse(x, y, r * 1.4, r * 0.8, 0, Math.PI, 0); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.4, r * 0.6, r * 0.25, 0, 0, TAU); g.fill();
      }
      break;
    }
    case 'busstop': {
      // バス停（丸い標識だけ。文字なし）
      const x = V.sx(-2.2), yb = gy, h = 2.3 * s;
      g.fillStyle = '#9aa3ab'; g.fillRect(x - 0.03 * s, yb - h, 0.06 * s, h);
      g.fillStyle = '#2f7de1'; g.beginPath(); g.arc(x, yb - h, 0.25 * s, 0, TAU); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 0.04 * s; g.beginPath(); g.arc(x, yb - h, 0.2 * s, 0, TAU); g.stroke();
      // 歩道のふち
      g.fillStyle = 'rgba(200,196,188,1)'; g.fillRect(0, gy + 0.05 * s, V.W, 0.18 * s);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, gy + 0.21 * s, V.W, 0.03 * s);
      // 白線
      g.fillStyle = 'rgba(255,255,255,0.8)';
      const yl = lerp(hy, gy, 0.7), dash = 3 * s * 0.7, ox = (V.W / 2 - V.x * s * 0.7) % (dash * 2);
      for (let xx = ox - dash * 2; xx < V.W; xx += dash * 2) g.fillRect(xx, yl, dash, Math.max(1, 0.12 * s * 0.7));
      break;
    }
    case 'curb': {
      g.fillStyle = 'rgba(200,196,188,1)'; g.fillRect(0, gy + 0.05 * s, V.W, 0.18 * s);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      const yl = lerp(hy, gy, 0.7), dash = 3 * s * 0.7, ox = (V.W / 2 - V.x * s * 0.7) % (dash * 2);
      for (let xx = ox - dash * 2; xx < V.W; xx += dash * 2) g.fillRect(xx, yl, dash, Math.max(1, 0.12 * s * 0.7));
      break;
    }
    case 'ferns': ferns(g, lerp(hy, gy, 0.5), V.x * s * 0.2, 1.2, 'rgba(60,100,45,0.9)'); break;
    case 'anthill': {
      // ありの巣の入り口（土の小山と穴）
      const x = V.sx(-0.03), y = gy, r = 0.012 * s;
      g.fillStyle = '#8a6c4e'; g.beginPath(); g.ellipse(x, y, r * 2.6, r * 1.1, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#2a1c12'; g.beginPath(); g.ellipse(x, y - r * 0.5, r * 0.8, r * 0.35, 0, 0, TAU); g.fill();
      break;
    }
  }
}
function flowersRow(g, t, y, s, seed) {
  const R = rng(seed * 17 + 3);
  const cols = ['#ff7aa2', '#ffd35a', '#ffffff', '#b98cff', '#ff9a5a'];
  for (let i = 0; i < 40; i++) {
    const wx = -20 + R() * 50;
    const x = V.W / 2 + (wx - V.x) * s;
    if (x < -20 || x > V.W + 20) { R(); R(); continue; }
    const h = (0.12 + R() * 0.15) * s, r = 0.035 * s, sw = Math.sin(t * 1.5 + i) * 0.015 * s;
    g.strokeStyle = '#4e8a3a'; g.lineWidth = Math.max(1, 0.01 * s);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * 0.5, x + sw, y - h); g.stroke();
    g.fillStyle = cols[i % cols.length];
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5; g.beginPath(); g.arc(x + sw + Math.cos(a) * r, y - h + Math.sin(a) * r, r * 0.7, 0, TAU); g.fill(); }
    g.fillStyle = '#ffcf3a'; g.beginPath(); g.arc(x + sw, y - h, r * 0.5, 0, TAU); g.fill();
  }
}

// 画面の仕上げ：周辺を少し暗く
export function vignette(g) {
  const gr = g.createRadialGradient(V.W / 2, V.H * 0.45, V.H * 0.45, V.W / 2, V.H * 0.45, V.H * 1.05);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,10,30,0.22)');
  g.fillStyle = gr; g.fillRect(0, 0, V.W, V.H);
}
export { clamp };
