// 12の場面：だれが・なにをしたい・候補3つ（小さすぎ／ちょうどいい／大きすぎ）と、それぞれの結果
import { K, gait, life, underwater, ripples, puddle, clipInMouth, headOf, drawItem, ptOf, shadow, V, clamp, lerp, E, TAU, waterShimmer, polyOf, POOL_WATER } from './kit.js';
import { frame, mixCam, dims, clipAbove, clipRect } from './view.js';
import { FX, rand } from './fx.js';
import { Snd } from './audio.js';
import { P, hop, wob, arc } from './util.js';
import { SPR } from './assets.js';

// 家のカメラから別のカメラへ（a〜b秒で）
const camK = (t, keys) => {
  // keys: [[t, cam], ...]
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const p = E.io((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
      const a = keys[i - 1][1], b = keys[i][1];
      const c = mixCam(a, b, p); c.hz = lerp(a.hz ?? 0.42, b.hz ?? 0.42, p);
      return c;
    }
  }
  return keys[keys.length - 1][1];
};
const withHz = (c, hz) => Object.assign(c, { hz });

// ====================================================================================
// 1. ねこ × おふろ（コップ／バケツ／プール）
// ====================================================================================
const catHome = { x: 0, y: 0 };
const CAT = {
  id: 'cat-bath', who: 'cat', wish: 'bath', bg: 'garden', view: [-0.42, 1.25, 0.8],
  cands: [
    {
      item: 'cup', role: 'small',
      play: {
        dur: 4.8, place: { x: 0.62, y: 0 },
        draw(g, t, S) {
          const xs = [[0, 0], [0.3, 0], [1.4, 0.35], [1.9, 0.4, E.o], [2.5, 0.12, E.o], [3.6, 0.12], [4.5, 0]];
          const x = K(t, xs);
          const jump = t > 1.95 && t < 2.5 ? hop(P(t, 1.95, 2.5), 0.1) : 0;
          const shake = t > 2.6 && t < 3.5 ? Math.sin(t * 50) * 0.006 : 0;
          const lean = K(t, [[1.4, 0], [1.7, 0.09], [1.95, -0.06], [2.2, 0], [4.5, 0]]);
          // コップ：たおれる（右下のかどを中心に）
          const fall = E.i(P(t, 1.95, 2.3));
          const rb = wob(t - 2.3, 3, 6) * 0.05;
          const cr = -(Math.PI / 2) * fall + (t > 2.3 ? rb : 0);
          const cw = dims('cup').w;
          const pw = K(t, [[2.05, 0], [3.1, 0.34, E.o]]);
          puddle(g, 0.78, 0.0, pw, S.fade);
          S.item(g, { x: 0.62 + cw / 2, y: 0, ax: 1, ay: 1, rot: cr, shadow: fall < 0.5 });
          S.who(g, { x: x + shake, y: jump, rot: lean, flip: t > 2.6 && t < 3.6 && Math.sin(t * 9) > 0.7 ? false : undefined });
        },
        ev: [
          [1.95, S => { Snd.tink(); }],
          [2.15, S => { Snd.splash(0.5, 0.35); FX.splash(0.7, 0.03, 0.15, 16, { spread: 0.6, vx: 0.5 }); FX.mark('!', S.headX(), S.headY() + 0.1, 0.06, 1.2); Snd.surprise(); }],
          [2.7, S => { FX.drops(0.24, 0.05, 0.08, 10, 0.4, 0.6); FX.mark('sweat', S.headX() - 0.03, S.headY() + 0.06, 0.03, 1.4); }],
          [3.1, S => { FX.drops(0.2, 0.05, 0.08, 8, -0.3, 0.6); }],
        ],
      },
    },
    {
      item: 'bucket', role: 'right',
      play: {
        dur: 3.3, win: 2.9, place: { x: 0.55, y: 0 },
        draw(g, t, S) {
          const B = dims('bucket');
          // 口の楕円（写真から：u 0.14..0.98 → 外わく基準）
          const mx0 = 0.55 + (-0.5 + 0.03) * B.w, mx1 = 0.55 + (-0.5 + 0.995) * B.w;
          const mc = (mx0 + mx1) / 2, mrx = (mx1 - mx0) / 2, my = B.h * 0.887, mry = B.h * 0.112;
          const xk = [[0, 0], [0.2, 0], [1.3, 0.2], [1.5, 0.2]];
          const p = P(t, 1.5, 2.15);
          let x, y, rot = 0, sy = 1;
          const inX = mc - 0.1, inY = 0.025;
          if (t < 1.5) { x = K(t, xk); y = gait(t, xk, 0.008); sy = 1 - 0.08 * Math.sin(P(t, 1.3, 1.5) * Math.PI); }
          else if (t < 2.15) { const e = E.io(p);[x, y] = [lerp(0.2, inX, e), lerp(0, inY, e) + hop(e, 0.36)]; rot = 0.25 * Math.sin(p * Math.PI); }
          else { x = inX; y = inY + wob(t - 2.15, 2.2, 3.5) * 0.02 + Math.sin(t * 1.6) * 0.004; rot = 0.12 + Math.sin(t * 0.9) * 0.03; }
          S.item(g, { x: 0.55, y: 0 });
          const inside = t > 1.5 + 0.65 * 0.55;
          if (inside) {
            clipInMouth(g, mc, my, mrx, mry, 2);
            S.who(g, { x, y, rot, sy, shadow: false });
            g.restore();
            ripples(g, mc + 0.03, my - 0.005, 0.12, t, 3, 0.5);
          } else S.who(g, { x, y, rot, sy });
        },
        tick(S, t, dt) {
          if (t > 2.2 && Math.random() < dt * 5) FX.steam(0.52 + rand(-0.1, 0.1), 0.3, 0.15);
          if (t > 2.2 && Math.random() < dt * 2) FX.bubble(0.55 + rand(-0.1, 0.1), 0.27, 0.12);
          if (t > 4 && (t % 3.5) < dt) FX.hearts(S.headX(), S.headY() + 0.08, 0.2, 3);
        },
        ev: [
          [2.15, S => { Snd.splash(0.4, 0.3); FX.splash(0.5, 0.27, 0.12, 14, { floor: 0, spread: 0.7 }); }],
          [2.9, S => { FX.hearts(S.headX(), S.headY() + 0.06, 0.22, 5); Snd.purr(); }],
        ],
      },
    },
    {
      item: 'pool', role: 'big',
      play: {
        dur: 8.4, place: { x: 0.3, y: -0.55, ax: 0, ay: 1 },
        cam(t, S) {
          const pv = withHz(frame(-0.7, 4.0, -0.7, 2.7), 0.05);
          const wide = withHz(frame(-1, 7.5, -0.7, 4.2), 0.04);
          return camK(t, [[0, pv], [2.8, pv], [3.8, wide], [4.6, wide], [5.6, pv], [7.6, pv], [8.4, S.home]]);
        },
        draw(g, t, S) {
          const po = { x: 0.3, y: -0.55, ax: 0, ay: 1, shadow: false };
          S.item(g, po);
          waterShimmer(g, polyOf('pool', Object.assign({ s: 1 }, po), POOL_WATER), t, S.fade);
          // 道すじ（奥行きは上）
          const xs = [[0, 0], [0.9, 0], [1.7, 0.45], [2.0, 0.45], [2.6, 1.5, E.o], [3.6, 2.4], [4.2, 2.55], [5.6, 0.85], [6.3, 0.35, E.o], [7.4, 0.35], [8.2, 0]];
          const ys = [[0, 0], [0.9, 0], [1.7, 0.55], [2.0, 0.55], [2.6, 1.35, E.o], [3.6, 1.65], [4.2, 1.55], [5.6, 1.15], [6.3, 0.5, E.o], [7.4, 0.5], [8.2, 0]];
          let x = K(t, xs), y = K(t, ys);
          const swim = t > 2.6 && t < 5.7;
          const face = t > 3.9 && t < 6.3 ? -1 : 1;
          if (t > 2.0 && t < 2.6) y += hop(P(t, 2.0, 2.6), 0.35);
          if (t > 5.6 && t < 6.3) y += hop(P(t, 5.6, 6.3), 0.18);
          const shake = t > 6.4 && t < 7.3 ? Math.sin(t * 55) * 0.01 : 0;
          if (swim) {
            const bob = Math.sin(t * 9) * 0.012;
            const wl = y + bob;
            const o = { x: x + Math.sin(t * 7) * 0.01, y: wl - 0.22, rot: Math.sin(t * 9) * 0.06 + 0.12 * face, face, shadow: false };
            underwater(g, wl, () => S.who(g, o), undefined, 0.16);
            ripples(g, x, wl, 0.14, t, 3, 1.2);
          } else {
            S.who(g, { x: x + shake, y: t > 2.0 && t < 2.6 ? y : y, gy: y, face, sy: t > 1.7 && t < 2.0 ? 0.93 : 1 });
          }
        },
        tick(S, t, dt) {
          if (t > 2.6 && t < 5.6 && Math.random() < dt * 14) {
            const [hx, hy] = [S.headX(), S.headY()];
            FX.drops(hx, hy - 0.08, 0.05, 1, rand(-0.5, 0.5), 0.8, { floor: hy - 0.12 });
          }
          if (t > 6.4 && t < 7.3 && Math.random() < dt * 40) FX.drops(S.whoX(), 0.12 + rand(0, 0.15) + 0.5, 0.06, 1, rand(-1.4, 1.4), rand(0.2, 1), { floor: 0.45 });
        },
        ev: [
          [2.6, S => { Snd.splash(1, 0.5); FX.splash(1.5, 1.35, 0.35, 30, { floor: 1.0 }); FX.mark('!', 1.55, 1.75, 0.09, 1.2); Snd.surprise(); }],
          [3.2, S => { FX.mark('sweat', S.headX() + 0.05, S.headY() + 0.08, 0.05, 2.4); Snd.paddle(); }],
          [4.4, S => Snd.paddle()],
          [6.4, S => { Snd.shake(); FX.mark('cold', S.headX() + 0.12, S.headY() + 0.05, 0.05, 1.5); }],
        ],
      },
    },
  ],
};

// ====================================================================================
// 仮の演出（まだ作っていない場面用）
// ====================================================================================
function tmp(role) {
  return {
    dur: 3, win: role === 'right' ? 2 : undefined,
    place: S => ({ x: S.H * 1.1 + S.itemW / 2, y: 0 }),
    draw(g, t, S) {
      S.item(g, { x: S.H * 1.1 + S.itemW / 2, y: 0 });
      S.who(g, { x: 0, y: hop(P(t, 1, 1.5), S.H * 0.15) });
    },
    ev: [[1.2, S => { if (role === 'right') FX.hearts(S.headX(), S.headY(), S.H * 0.4, 5); else FX.mark('?', S.headX(), S.headY() + S.H * 0.2, S.H * 0.2, 1.5); }]],
  };
}
function tmpScene(id, who, wish, bg, items, view) {
  return { id, who, wish, bg, view, cands: items.map(([item, s, role]) => ({ item, s, role, play: tmp(role) })) };
}

export const SCENES = [
  CAT,
  tmpScene('dog-house', 'dog', 'house', 'yard', [['house', 0.04, 'small'], ['house', 0.13, 'right'], ['house', 1, 'big']], [-1, 2.4, 1.7]),
  tmpScene('elephant-bath', 'elephant', 'bath', 'zoo', [['bathtub', 1, 'small'], ['pool', 1, 'right'], ['pool', 6, 'big']], [-4, 9, 7]),
  tmpScene('girl-icecream', 'girl', 'icecream', 'park', [['icecream', 0.25, 'small'], ['icecream', 1, 'right'], ['icecream', 14, 'big']], [-0.8, 2.4, 2.4]),
  tmpScene('giraffe-ride', 'giraffe', 'ride', 'road', [['car', 1, 'small'], ['bus', 1, 'right'], ['shinkansen', 1, 'big']], [-4, 10, 9]),
  tmpScene('ant-carry', 'ant', 'carry', 'soil', [['apple', 0.02, 'small'], ['apple', 0.07, 'right'], ['apple', 1, 'big']], [-0.012, 0.04, 0.025]),
  tmpScene('teddy-futon', 'teddy', 'sleep', 'bedroom', [['futon', 0.12, 'small'], ['futon', 0.45, 'right'], ['futon', 1.15, 'big']], [-0.5, 1.3, 1.0]),
  tmpScene('man-fly', 'man', 'fly', 'meadow', [['balloon', 1, 'small'], ['balloon', 14, 'right'], ['rocket', 1, 'big']], [-1.2, 3.5, 3.6]),
  tmpScene('dino-pudding', 'dino', 'eat', 'prehistoric', [['pudding', 1, 'small'], ['pudding', 30, 'right'], ['pudding', 250, 'big']], [-8, 14, 11]),
  tmpScene('cat-high', 'cat', 'high', 'town', [['block', 1, 'small'], ['car', 1, 'right'], ['tower', 1, 'big']], [-0.5, 1.4, 0.9]),
  tmpScene('whale-ball', 'whale', 'spout', 'sea', [['ball', 1, 'small'], ['ball', 18, 'right'], ['ball', 160, 'big']], [-16, 22, 18]),
  tmpScene('man-car', 'man', 'drive', 'street', [['car', 0.13, 'small'], ['car', 1, 'right'], ['car', 3.2, 'big']], [-1.2, 5, 3.6]),
];
