// 小さな道具（数・ゆるみ・乱数）
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
// t が a→b のあいだを 0→1 で進む
export const P = (t, a, b) => clamp((t - a) / (b - a));
export const TAU = Math.PI * 2;

export const E = {
  i: p => p * p,
  o: p => 1 - (1 - p) * (1 - p),
  io: p => p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2,
  o3: p => 1 - Math.pow(1 - p, 3),
  i3: p => p * p * p,
  ob: p => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); },
  el: p => p === 0 || p === 1 ? p : Math.pow(2, -9 * p) * Math.sin((p * 10 - 0.75) * TAU / 3) + 1,
  sine: p => 0.5 - 0.5 * Math.cos(Math.PI * p),
};
// 放物線のジャンプ（0→h→0）
export const hop = (p, h) => 4 * h * p * (1 - p);
// 減衰する揺れ
export const wob = (t, f, k) => t < 0 ? 0 : Math.exp(-k * t) * Math.sin(TAU * f * t);
// a→b を p で、途中を放物線で持ち上げる
export function arc(p, x0, y0, x1, y1, h) {
  return [lerp(x0, x1, p), lerp(y0, y1, p) + hop(p, h)];
}

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
// なめらかな1次元ノイズ（-1..1）
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const h = n => { let v = Math.sin((n + seed * 101.3) * 127.1) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  return lerp(h(i), h(i + 1), u);
}
// 歩く上下動（足音の数ぶん）
export const stepBob = (p, steps, h) => Math.abs(Math.sin(p * steps * Math.PI)) * h;
