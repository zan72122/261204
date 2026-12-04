// 描写スタイル：「目の前にあるような存在感は必須。その上で…」の「…」を、
// 比べる2つの性質から6軸の語彙で毎回えらび、描画のパラメータに変える。
import { rng } from './textures.js';

export const AXES = {
  light: ['自然光', '拡散光', '逆光', '側光', '木漏れ日', '黄金時間帯', 'ブルーアワー', '体積光', '反射光・コースティクス', 'ハードライト', 'ソフトライト', '色温度'],
  camera: ['一人称視点', '虫の視点', '俯瞰', '肩越し', '広角', '望遠圧縮', 'マクロ撮影', '被写界深度', '水中カメラ', '手持ち感', 'ドローン空撮'],
  color: ['低彩度', '高彩度', '高コントラスト', '低コントラスト', 'アースカラー', 'パステル', '補色', '同系色', '空気遠近法', 'シネマティック', 'ドキュメンタリー調'],
  texture: ['透光性・サブサーフェススキャタリング', '濡れ感', '粗さ・ざらつき', '繊維感', '屈折', '粉っぽさ', '金属光沢', '経年変化'],
  motion: ['二次運動', '慣性', '重み', '予備動作', 'フォロースルー', 'アイドルモーション'],
  real: ['フォトリアル', 'ハイパーリアル', 'シネマティックリアル', '図鑑的・博物画的', '顕微鏡的', 'ジオラマ・ミニチュア感', 'ストップモーション風'],
};

export const SET_NAMES = {
  table: 'テーブルの上', room: 'へや（木の床）', park: '公園の芝生', street: 'まちの道', seaside: '砂浜と海',
  plain: '広い平野（遠くに山）', studio: '撮影スタジオの背景紙', underwater: '海の底', citynight: '夕暮れのまち',
};

// ものの性質
export function nature(it) {
  const h = Math.max(it.vis ? it.vis.h : it.h, it.vis ? it.vis.w : it.w);
  const scale = h < 0.02 ? 'tiny' : h < 0.35 ? 'small' : h < 2.5 ? 'human' : h < 15 ? 'large' : h < 500 ? 'huge' : 'giant';
  return {
    scale, size: h,
    liquid: it.mat === 'liquid', living: it.mat === 'living', soft: it.mat === 'soft' || it.mat === 'melty',
    shiny: ['cup', 'bucket', 'car', 'bus', 'shinkansen', 'rocket', 'tower', 'bathtub', 'pool', 'apple', 'balloon'].includes(it.id),
    furry: ['cat', 'dog', 'teddy'].includes(it.id),
    fabric: ['futon', 'teddy', 'girl', 'man'].includes(it.id),
    translucent: ['pudding', 'icecream', 'balloon', 'apple', 'cup', 'ant', 'girl'].includes(it.id),
    rough: ['elephant', 'dino', 'block', 'house', 'whale', 'fuji', 'giraffe'].includes(it.id),
    metal: ['bucket', 'car', 'bus', 'shinkansen', 'rocket', 'tower'].includes(it.id),
    old: ['block', 'teddy', 'house', 'dino', 'fuji', 'elephant'].includes(it.id),
    powder: ['dino', 'fuji', 'house', 'dome', 'elephant'].includes(it.id),
    sea: ['whale', 'pool', 'bathtub', 'bucket', 'cup'].includes(it.id),
    city: ['car', 'bus', 'house', 'tower', 'dome', 'shinkansen', 'rocket', 'man'].includes(it.id),
    indoor: ['ant', 'block', 'pudding', 'apple', 'cup', 'icecream', 'ball', 'cat', 'bucket', 'teddy', 'balloon', 'dog', 'futon', 'girl', 'bathtub', 'man'].includes(it.id),
  };
}

function wpick(R, table) {
  let tot = 0;
  for (const k in table) tot += Math.max(0, table[k]);
  let r = R() * tot;
  for (const k in table) { r -= Math.max(0, table[k]); if (r <= 0) return k; }
  return Object.keys(table)[0];
}

// 語彙を選ぶ（S=小さい方, B=大きい方, mode, seed）
function hash(n) {
  let h = (n | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) || 1;
}
export function chooseStyle(S, B, mode, seed, force) {
  const R = rng(hash(Math.floor(seed) + hash(S.id.length * 131 + B.id.length * 7 + mode.charCodeAt(0))));
  R(); R(); R();
  const ns = nature(S), nb = nature(B);
  const anyLiquid = ns.liquid || nb.liquid;
  const anyLiving = ns.living || nb.living;
  const big = nb.scale, small = ns.scale;
  const ratio = B.vis.h / S.vis.h;
  const tinyScene = big === 'tiny' || big === 'small';
  const hugeScene = big === 'huge' || big === 'giant';
  // 写実の種類
  const real = force?.real || wpick(R, {
    'フォトリアル': 3,
    'ハイパーリアル': 2 + (ns.shiny || nb.shiny ? 1 : 0),
    'シネマティックリアル': 2 + (hugeScene ? 1.5 : 0),
    '図鑑的・博物画的': 1.0 + (ns.living && nb.living ? 1 : 0) + (B.kind === 'animal' ? 0.5 : 0),
    '顕微鏡的': small === 'tiny' && !hugeScene ? 4 : 0,
    'ジオラマ・ミニチュア感': (hugeScene || big === 'large') && ratio > 3 ? 3 : 0.3,
    'ストップモーション風': (ns.soft || ns.furry || S.kind === 'food' ? 2 : 0.6) * (hugeScene ? 0.3 : 1),
  });
  // カメラ
  const camera = force?.camera || wpick(R, {
    '一人称視点': 1.5 + (big === 'human' || big === 'large' ? 1 : 0),
    '虫の視点': 1 + (small === 'tiny' ? 3 : 0) + (hugeScene ? 1.5 : 0),
    '俯瞰': 1 + (mode === 'a' ? 3 : 0),
    '肩越し': 1 + (anyLiving ? 0.5 : 0),
    '広角': 1.5 + (mode === 'h' && ratio > 5 ? 1 : 0),
    '望遠圧縮': 1 + (hugeScene ? 2 : 0) + (mode === 'w' ? 1 : 0),
    'マクロ撮影': tinyScene ? 4 : small === 'tiny' ? 1.5 : 0,
    '被写界深度': 2,
    '水中カメラ': (S.id === 'whale' || B.id === 'whale' || anyLiquid) && real !== '顕微鏡的' && B.id !== 'fuji' ? 2.2 : 0,
    '手持ち感': 1 + (anyLiving ? 1 : 0),
    'ドローン空撮': hugeScene ? 3.5 : big === 'large' ? 1 : 0,
  });
  // 場所（セット）
  let set;
  if (real === '図鑑的・博物画的') set = 'studio';
  else if (camera === '水中カメラ') set = 'underwater';
  else if ((ns.city || nb.city || hugeScene) && R() < 0.16) set = 'citynight';
  else if (tinyScene) set = R() < 0.75 ? 'table' : 'studio';
  else if (big === 'human') set = (S.vis.h < 0.4 && nb.indoor && R() < 0.65) ? 'room' : wpick(R, { room: nb.indoor ? 2 : 0.2, park: 2, street: nb.city ? 1.5 : 0.3, seaside: nb.sea || ns.sea ? 2 : 0.4 });
  else if (big === 'large') set = wpick(R, { park: B.kind === 'animal' ? 3 : 1, street: B.kind === 'vehicle' || B.kind === 'building' ? 3 : 0.5, seaside: nb.sea || ns.sea || B.id === 'dino' ? 2 : 0.6, plain: 0.6 });
  else set = wpick(R, { plain: 3, street: nb.city ? 2 : 0.3, seaside: B.id === 'whale' || B.id === 'pool' ? 3 : 0.6 });
  if (B.id === 'whale' && set !== 'underwater' && set !== 'studio' && R() < 0.6) set = 'seaside';
  if (B.id === 'fuji' && set !== 'studio') set = 'plain';
  // 光
  const OK_LIGHT = {
    underwater: ['拡散光', '逆光', '体積光', '反射光・コースティクス', 'ソフトライト'],
    studio: ['自然光', '拡散光', '逆光', '側光', 'ハードライト', 'ソフトライト', '色温度'],
    citynight: ['ブルーアワー', '色温度', '逆光'],
  }[set];
  const lightW = {
    '自然光': 3,
    '拡散光': 2 + (real === '図鑑的・博物画的' ? 3 : 0),
    '逆光': 2 + (ns.translucent || nb.translucent ? 1.5 : 0) + (ns.furry || nb.furry ? 1 : 0),
    '側光': 2 + (ns.rough || nb.rough ? 1.5 : 0),
    '木漏れ日': (big === 'human' || tinyScene) && camera !== '水中カメラ' ? 2 : 0.3,
    '黄金時間帯': 2.5 + (hugeScene ? 1 : 0),
    'ブルーアワー': 1 + (ns.city || nb.city ? 2 : 0),
    '体積光': 1.5 + (ns.powder || nb.powder || camera === '水中カメラ' ? 2 : 0),
    '反射光・コースティクス': anyLiquid || ns.shiny || nb.shiny ? 3 : 0.5,
    'ハードライト': 1.5 + (ns.metal || nb.metal ? 1 : 0),
    'ソフトライト': 1.5 + (ns.soft || nb.soft ? 1.5 : 0),
    '色温度': 1.5,
  };
  if (OK_LIGHT) for (const k in lightW) if (!OK_LIGHT.includes(k)) lightW[k] = 0;
  if (set === 'citynight') lightW['ブルーアワー'] = 6;
  const light = force?.light || wpick(R, lightW);
  // 色調
  const color = force?.color || wpick(R, {
    '低彩度': 1, '高彩度': 1 + (S.kind === 'food' || B.kind === 'food' ? 2 : 0),
    '高コントラスト': 1 + (light === 'ハードライト' || light === '逆光' ? 1.5 : 0),
    '低コントラスト': 1 + (light === '拡散光' ? 1.5 : 0),
    'アースカラー': 1 + (ns.rough || nb.rough || B.kind === 'animal' ? 1.5 : 0),
    'パステル': 1 + (ns.soft || nb.soft ? 1.5 : 0),
    '補色': 1.5, '同系色': 1.5,
    '空気遠近法': hugeScene ? 3.5 : 0.5,
    'シネマティック': real === 'シネマティックリアル' ? 4 : 0.8,
    'ドキュメンタリー調': 1 + (camera === '手持ち感' ? 2 : 0),
  });
  // 質感
  const texture = force?.texture || wpick(R, {
    '透光性・サブサーフェススキャタリング': (ns.translucent || nb.translucent ? 3 : 0.3) + (light === '逆光' ? 1 : 0),
    '濡れ感': anyLiquid ? 3.5 : 0.6,
    '粗さ・ざらつき': ns.rough || nb.rough ? 3 : 0.6,
    '繊維感': ns.fabric || nb.fabric || ns.furry || nb.furry ? 3 : 0.3,
    '屈折': S.id === 'cup' || B.id === 'cup' || anyLiquid ? 2.5 : 0.2,
    '粉っぽさ': ns.powder || nb.powder ? 2.5 : 0.5,
    '金属光沢': ns.metal || nb.metal ? 3 : 0.2,
    '経年変化': ns.old || nb.old ? 2 : 0.4,
  });
  // 動き・重さ
  const motion = force?.motion || wpick(R, {
    '二次運動': 1.5 + (ns.soft || ns.living ? 1.5 : 0),
    '慣性': 1.5 + (S.kind === 'vehicle' || B.kind === 'vehicle' ? 1.5 : 0),
    '重み': 1 + (S.heavy || B.heavy ? 2 : 0),
    '予備動作': 1.5 + (ns.living ? 1 : 0),
    'フォロースルー': 1.5 + (S.mat === 'round' || anyLiquid ? 1.5 : 0),
    'アイドルモーション': 1.2 + (ns.living || nb.living || S.mat === 'floaty' ? 1.2 : 0),
  });
  const words = { light, camera, color, texture, motion, real };
  return { words, set, seed, params: decode(words, set, S, B, mode, R) };
}

// 語彙 → 描画パラメータ
function decode(w, set, S, B, mode, R) {
  const p = {
    // 空と太陽
    sky: [[0.42, 0.62, 0.88], [0.78, 0.86, 0.94]], // 天頂・地平
    sunElev: 0.55, sunDir: -0.55, sunCol: [1, 0.97, 0.9], sunVisible: false,
    // 品物の光
    L: { mul: [1, 1, 1], dir: -0.6, side: 0.35, up: 0.2, rim: 0, rimCol: '#fff6dc', haze: null, sat: 1, lightCol: null },
    // 影
    shadow: { alpha: 0.45, soft: 3, len: 0.5, dirx: 0.45, dirz: 0.35, contact: 0.55 },
    // 霧
    haze: { col: [0.8, 0.86, 0.92], amt: 0.35 },
    // カメラ
    cam: { eyeK: 0.1, persp: 1.6, dof: 0, shake: 0, under: false, fpEye: 0, drone: false, shoulder: false, macro: false },
    // 後処理
    post: { tint: null, tintA: 0, shadowTint: null, fade: 0, vignette: 0.25, grain: 0.04, letterbox: 0, tilt: 0, scope: 0, contrast: 0, sat: 1, bloom: 0, warmCool: 0, scratches: 0 },
    // 床
    floor: { gloss: 0, dapple: 0, caustic: 0, beams: 0, wet: 0 },
    // 動き
    anim: { secondary: 0.4, inertia: 0.3, weight: 0.4, antic: 0.3, follow: 0.4, idle: 0.3, stepFps: 0, slow: 1 },
    // 質感
    tex: { sss: 0, wet: 0, rough: 0, fiber: 0, refract: 0, powder: 0, metal: 0, aged: 0 },
  };
  // ---- 光 ----
  switch (w.light) {
    case '自然光': p.sunElev = 0.6; p.sunDir = (R() < 0.5 ? -1 : 1) * 0.5; break;
    case '拡散光':
      p.sky = [[0.62, 0.66, 0.72], [0.84, 0.85, 0.86]]; p.shadow.alpha = 0.28; p.shadow.soft = 9; p.shadow.len = 0.15;
      p.L.side = 0.15; p.L.up = 0.3; p.haze.amt = 0.5; p.post.contrast = -0.1; break;
    case '逆光':
      p.sunElev = 0.22; p.sunDir = (R() < 0.5 ? -1 : 1) * 0.25; p.sunVisible = true;
      p.sky = [[0.48, 0.62, 0.84], [1, 0.9, 0.72]]; p.sunCol = [1, 0.9, 0.7];
      p.L.mul = [0.78, 0.8, 0.86]; p.L.rim = 1; p.L.side = 0.2; p.shadow.dirz = -0.9; p.shadow.dirx = 0.1; p.shadow.len = 1.1;
      p.post.bloom = 0.35; break;
    case '側光':
      p.sunElev = 0.25; p.sunDir = R() < 0.5 ? -1 : 1; p.L.side = 0.9; p.L.lightCol = 'rgba(255,240,215,1)';
      p.shadow.dirx = 1.6; p.shadow.dirz = 0.25; p.shadow.len = 1; p.shadow.alpha = 0.55; break;
    case '木漏れ日':
      p.floor.dapple = 1; p.L.mul = [0.95, 0.97, 0.9]; p.sky = [[0.5, 0.68, 0.56], [0.86, 0.9, 0.78]];
      p.shadow.alpha = 0.4; p.sunCol = [1, 0.95, 0.8]; break;
    case '黄金時間帯':
      p.sunElev = 0.12; p.sunDir = (R() < 0.5 ? -1 : 1) * 0.8; p.sunVisible = true;
      p.sky = [[0.36, 0.42, 0.62], [1, 0.72, 0.46]]; p.sunCol = [1, 0.75, 0.45];
      p.L.mul = [1, 0.86, 0.7]; p.L.side = 0.6; p.L.lightCol = 'rgba(255,190,110,1)'; p.L.rim = 0.4; p.L.rimCol = '#ffc070';
      p.shadow.len = 1.8; p.shadow.dirx = 1.4; p.shadow.dirz = 0.5; p.haze.col = [1, 0.78, 0.56]; p.post.warmCool = 0.3; break;
    case 'ブルーアワー':
      p.sunElev = -0.05; p.sky = [[0.1, 0.14, 0.32], [0.44, 0.5, 0.72]];
      p.L.mul = [0.62, 0.68, 0.9]; p.L.side = 0.25; p.L.rim = 0.35; p.L.rimCol = '#9fb6ff';
      p.shadow.alpha = 0.3; p.shadow.soft = 8; p.haze.col = [0.36, 0.42, 0.62]; p.post.vignette = 0.4; break;
    case '体積光':
      p.floor.beams = 1; p.sunElev = 0.35; p.sunDir = (R() < 0.5 ? -1 : 1) * 0.45; p.haze.amt = 0.55;
      p.L.mul = [0.9, 0.9, 0.92]; p.sunVisible = true; break;
    case '反射光・コースティクス':
      p.floor.gloss = 0.35; p.floor.caustic = (S.mat === 'liquid' || B.mat === 'liquid' || S.id === 'cup') ? 1 : 0.4; break;
    case 'ハードライト':
      p.shadow.alpha = 0.65; p.shadow.soft = 1.2; p.L.side = 0.6; p.sunElev = 0.5; p.post.contrast = 0.15; break;
    case 'ソフトライト':
      p.shadow.alpha = 0.32; p.shadow.soft = 7; p.L.side = 0.25; p.L.up = 0.15; p.post.contrast = -0.05; break;
    case '色温度':
      p.L.mul = [1, 0.9, 0.78]; p.post.shadowTint = [0.2, 0.35, 0.6]; p.post.warmCool = 0.5; p.L.lightCol = 'rgba(255,200,140,1)'; break;
  }
  p.L.dir = p.sunDir || -0.5;
  if (p.shadow.dirx > 0) p.shadow.dirx *= -Math.sign(p.sunDir || -1);
  // ---- カメラ ----
  switch (w.camera) {
    case '一人称視点': p.cam.fpEye = 1; p.cam.persp = 1.1; break;
    case '虫の視点': p.cam.eyeK = -0.44; p.cam.persp = 0.8; break;
    case '俯瞰': p.cam.eyeK = 0.75; p.cam.persp = 1.4; break;
    case '肩越し': p.cam.shoulder = true; p.cam.eyeK = 0.05; p.cam.dof = 2; break;
    case '広角': p.cam.persp = 0.6; p.cam.eyeK = 0.0; break;
    case '望遠圧縮': p.cam.persp = 6; p.cam.eyeK = 0.12; p.haze.amt += 0.15; break;
    case 'マクロ撮影': p.cam.macro = true; p.cam.dof = 9; p.cam.eyeK = -0.15; p.cam.persp = 1.0; p.post.vignette = 0.35; break;
    case '被写界深度': p.cam.dof = 5; break;
    case '水中カメラ': p.cam.under = true; p.cam.dof = 2; p.cam.eyeK = -0.1; p.floor.caustic = 1; break;
    case '手持ち感': p.cam.shake = 1; break;
    case 'ドローン空撮': p.cam.drone = true; p.cam.eyeK = 0.95; p.cam.persp = 2.2; p.haze.amt += 0.1; break;
  }
  // ---- 色調 ----
  switch (w.color) {
    case '低彩度': p.post.sat = 0.62; p.L.sat = 0.7; break;
    case '高彩度': p.post.sat = 1.25; p.L.boost = 0.35; break;
    case '高コントラスト': p.post.contrast += 0.25; p.L.boost = 0.25; p.shadow.alpha += 0.1; break;
    case '低コントラスト': p.post.contrast -= 0.2; p.post.fade = 0.12; break;
    case 'アースカラー': p.post.tint = [0.75, 0.62, 0.42]; p.post.tintA = 0.18; p.L.sat = 0.8; break;
    case 'パステル': p.post.fade = 0.18; p.post.tint = [1, 0.85, 0.9]; p.post.tintA = 0.12; p.L.sat = 0.8; p.post.contrast -= 0.12; break;
    case '補色': p.post.shadowTint = [0.1, 0.45, 0.55]; p.post.tint = [1, 0.7, 0.4]; p.post.tintA = 0.1; break;
    case '同系色': p.post.tint = (B.spr ? B.spr.avg.map(v => v / 255) : [0.6, 0.6, 0.6]); p.post.tintA = 0.22; break;
    case '空気遠近法': p.haze.amt += 0.35; break;
    case 'シネマティック': p.post.letterbox = 0.1; p.post.shadowTint = [0.05, 0.3, 0.36]; p.post.tint = [1, 0.72, 0.45]; p.post.tintA = 0.1; p.post.vignette = 0.4; p.post.grain = 0.07; break;
    case 'ドキュメンタリー調': p.post.grain = 0.08; p.post.sat = 0.88; p.cam.shake = Math.max(p.cam.shake, 0.5); break;
  }
  // ---- 質感 ----
  switch (w.texture) {
    case '透光性・サブサーフェススキャタリング': p.tex.sss = 1; p.L.rim = Math.max(p.L.rim, 0.55); p.L.rimCol = '#ffb48a'; break;
    case '濡れ感': p.tex.wet = 1; p.floor.gloss = Math.max(p.floor.gloss, 0.4); p.floor.wet = 1; break;
    case '粗さ・ざらつき': p.tex.rough = 1; break;
    case '繊維感': p.tex.fiber = 1; break;
    case '屈折': p.tex.refract = 1; p.floor.caustic = Math.max(p.floor.caustic, 0.6); break;
    case '粉っぽさ': p.tex.powder = 1; p.haze.amt += 0.1; break;
    case '金属光沢': p.tex.metal = 1; break;
    case '経年変化': p.tex.aged = 1; p.post.scratches = 1; p.post.tint = [0.95, 0.8, 0.6]; p.post.tintA = Math.max(p.post.tintA, 0.14); p.L.sat = Math.min(p.L.sat, 0.8); break;
  }
  // ---- 動き ----
  switch (w.motion) {
    case '二次運動': p.anim.secondary = 1; break;
    case '慣性': p.anim.inertia = 1; break;
    case '重み': p.anim.weight = 1; break;
    case '予備動作': p.anim.antic = 1; break;
    case 'フォロースルー': p.anim.follow = 1; break;
    case 'アイドルモーション': p.anim.idle = 1; break;
  }
  // ---- 写実 ----
  switch (w.real) {
    case 'フォトリアル': break;
    case 'ハイパーリアル': p.L.boost = Math.max(p.L.boost || 0, 0.3); p.post.contrast += 0.08; p.post.grain *= 0.4; p.post.bloom = Math.max(p.post.bloom, 0.15); break;
    case 'シネマティックリアル': p.post.letterbox = Math.max(p.post.letterbox, 0.11); p.cam.dof = Math.max(p.cam.dof, 3); p.post.vignette = Math.max(p.post.vignette, 0.4); break;
    case '図鑑的・博物画的': p.post.ruler = 1; p.shadow.alpha = Math.min(p.shadow.alpha, 0.35); p.post.grain = 0.02; break;
    case '顕微鏡的': p.post.scope = 1; p.cam.dof = Math.max(p.cam.dof, 7); p.post.sat = Math.min(p.post.sat, 0.85); break;
    case 'ジオラマ・ミニチュア感': p.post.tilt = 1; p.cam.eyeK = Math.max(p.cam.eyeK, 0.55); p.post.sat = Math.max(p.post.sat, 1.2); p.L.boost = Math.max(p.L.boost || 0, 0.3); p.anim.slow = 1.25; break;
    case 'ストップモーション風': p.anim.stepFps = 12; p.post.grain = Math.max(p.post.grain, 0.05); p.shadow.soft = Math.max(p.shadow.soft, 4); break;
  }
  // セットごとの調整
  if (set === 'underwater') {
    p.sky = [[0.02, 0.18, 0.3], [0.1, 0.42, 0.55]]; p.haze.col = [0.1, 0.38, 0.5]; p.haze.amt = Math.max(p.haze.amt, 0.75);
    p.L.mul = [0.62, 0.86, 0.92]; p.shadow.alpha = 0.3; p.shadow.soft = 8; p.floor.caustic = 1; p.floor.beams = 1; p.cam.under = true;
  }
  if (set === 'studio') {
    p.shadow.dirz = 0.6; p.shadow.dirx = -0.3; p.shadow.len = 0.35;
  }
  if (set === 'citynight' && w.light !== 'ブルーアワー') {
    p.sky = [[0.12, 0.16, 0.34], [0.56, 0.48, 0.6]]; p.L.mul = [0.7, 0.72, 0.9]; p.haze.col = [0.4, 0.4, 0.56];
  }
  if (set === 'room' || set === 'table') p.haze.amt *= 0.4;
  return p;
}

// 場面の光 → 品物ごとの光（質感の効き方は品物の性質で変える）
export function spriteLight(st, it, extra = {}) {
  const p = st.params, n = nature(it), t = p.tex;
  const tex = {
    rough: t.rough * (n.rough ? 1 : 0.35),
    fiber: t.fiber * (n.fabric || n.furry ? 1 : 0.15),
    metal: t.metal * (n.metal ? 1 : n.shiny ? 0.5 : 0.1),
    wet: (t.wet * (it.mat === 'liquid' || it.id === 'whale' ? 1 : 0.55)) + (extra.wet || 0),
    sss: t.sss * (n.translucent || n.furry ? 1 : 0.3),
    powder: t.powder * 0.8,
    aged: t.aged * (n.old ? 1 : 0.6),
  };
  let haze = null;
  // 大きいものほど空気の色をまとう
  const size = Math.max(it.vis.h, it.vis.w);
  const ha = Math.min(0.45, p.haze.amt * Math.max(0, Math.log10(Math.max(1, size / 8))) * 0.22 + (st.set === 'underwater' ? 0.18 : 0));
  if (ha > 0.01) haze = [...p.haze.col.map(v => Math.round(v * 255)), ha];
  const L = Object.assign({}, p.L, { tex, haze });
  if (extra.mul) L.mul = L.mul.map((v, i) => v * extra.mul[i]);
  L.key = st.seed + '|' + st.set + '|' + Object.values(st.words).join(',') + '|' + (extra.key || '');
  return L;
}
