// 場面 5〜8：きりん × のりもの、あり × はこぶ、くま × おふとん、おとこのひと × おそら
import { K, gait, headOf, drawItem, ptOf, V, clamp, lerp, E, TAU, polyOf, camK, fr, spot } from './kit.js';
import { dims, clipAbove } from './view.js';
import { FX, rand } from './fx.js';
import { Snd } from './audio.js';
import { P, hop, wob } from './util.js';

// カメラを横にずらす（乗り物についていく）
const shiftCam = (c, dx, dy = 0, k) => Object.assign({}, c, { x: c.x + dx, y: c.y + dy }, k ? { k } : {});
// 乗り物の中：乗り物の x0..x1 の床 yCut より下は描かない（外にはみ出た部分はそのまま）
function hideBelow(g, x0, x1, yCut, draw) {
  g.save(); g.beginPath();
  g.rect(-10, -10, V.W + 20, V.H + 20);
  g.rect(V.sx(x0), V.sy(yCut), (x1 - x0) * V.ppm, V.H + 20);
  g.clip('evenodd'); draw(); g.restore();
}
// 速さの線（画面に横の白い線）
function speedLines(g, t, k, dir = 1) {
  if (k <= 0.02) return;
  g.save();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    let h = Math.sin(i * 91.7) * 43758.5; h -= Math.floor(h);
    const y = V.H * (0.08 + 0.62 * h);
    const L = (80 + 160 * h) * k;
    const x = ((-(t * 2600 * k + i * 397) * dir) % (V.W + 400) + V.W + 400) % (V.W + 400) - 200;
    g.globalAlpha = 0.25 + 0.4 * k * h; g.lineWidth = 2 + 3 * h;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + L * dir, y); g.stroke();
  }
  g.restore();
}
const speed = (t, keys) => (K(t + 0.02, keys) - K(t - 0.02, keys)) / 0.04;

// ====================================================================================
// 5. きりん × のりもの（くるま／バス／しんかんせん）※首のはみ出し方で段階
// ====================================================================================
const CAR_ROOF = 1.656;   // 車の屋根の高さ（m）
const GI_BELLY = 2.17;    // きりんのおなかの高さ
const BUS_ROOF = 3.3;
export const GIRAFFE = {
  id: 'giraffe-ride', who: 'giraffe', wish: 'ride', bg: 'road', view: [-3.2, 7.6, 6.1],
  cands: [
    {
      item: 'car', role: 'small',
      play: {
        dur: 7, place: { x: 5.4, y: 0, face: 1 },
        cam: (t, S) => { const c = fr(-3.4, 8.4, -0.3, 6.3); return camK(t, [[0, c], [6.0, c], [7, S.home]]); },
        draw(g, t, S) {
          const CX = 5.4;
          const sq = t < 2.35 ? 1 : t < 4.6 ? K(t, [[2.35, 1], [2.55, 0.8, E.o]]) + (t > 2.55 ? wob(t - 2.55, 3, 5) * 0.03 : 0) : 0.8 + 0.2 * E.el(P(t, 4.6, 5.6));
          const jit = t > 2.9 && t < 4.3 ? Math.sin(t * 55) * 0.02 : 0;
          const yIn = CAR_ROOF * sq + 0.25 - GI_BELLY;
          let gx, gy, rot = 0, sy = 1, face = 1, inCar = false;
          if (t < 1.4) { const xs = [[0, 0], [0.3, 0], [1.4, 1.6]]; gx = K(t, xs); gy = gait(t, xs, 0.05, 1.6); }
          else if (t < 1.7) { gx = 1.6; gy = 0; sy = 1 - 0.06 * Math.sin(P(t, 1.4, 1.7) * Math.PI); }
          else if (t < 2.4) { const p = P(t, 1.7, 2.4), e = E.io(p); gx = lerp(1.6, CX + 1.0, e); gy = lerp(0, yIn, e) + hop(p, 2.6); rot = 0.1 * Math.sin(p * Math.PI); inCar = p > 0.55; }
          else if (t < 4.6) { gx = CX + 1.0 + jit; gy = yIn; inCar = true; rot = t > 3.4 && t < 4.2 ? 0.04 * Math.sin((t - 3.4) * 8) : 0; }
          else if (t < 5.2) { const p = P(t, 4.6, 5.2); gx = lerp(CX + 1, 2.0, E.io(p)); gy = lerp(yIn, 0, p) + hop(p, 2.0); inCar = p < 0.4; }
          else { const xs = [[5.3, 2.0], [6.7, 0]]; gx = K(t, xs); gy = gait(t, xs, 0.05, 1.6); face = t < 6.7 ? -1 : 1; }
          if (inCar) { clipAbove(g, 0.02); S.who(g, { x: gx, y: gy, rot, sy, face, shadow: false }); g.restore(); }
          else S.who(g, { x: gx, y: gy, rot, sy, face });
          S.item(g, { x: CX + jit, y: 0, face: 1, sy: sq });
        },
        tick(S, t, dt) {
          if (t > 2.9 && t < 4.3 && Math.random() < dt * 8) FX.smoke(5.4 - 2.25, 0.3, 0.22, 1, 0.2, [150, 150, 150]);
        },
        ev: [
          [2.4, S => { Snd.thud(2, 0.5); Snd.pfft(0.4); FX.dust(5.4, 0.05, 1.4, 12); FX.mark('!', S.headX(), S.headY() + 0.7, 0.4, 1.2); }],
          [2.9, S => Snd.engine(1.4, 0.1)],
          [3.6, S => { FX.mark('?', S.headX(), S.headY() + 0.7, 0.4, 1.6); Snd.oops(); }],
          [4.1, S => FX.mark('sweat', S.headX() - 0.3, S.headY() + 0.3, 0.25, 1.4)],
          [4.65, S => Snd.boing(0.6)],
          [5.2, S => Snd.land(2)],
        ],
      },
    },
    {
      item: 'bus', role: 'right',
      play: {
        dur: 6, win: 5.0, place: { x: 9, y: 0 },
        cam(t, S) {
          const c = fr(-3.4, 15.4, -0.3, 6.1);
          return shiftCam(c, busD(t), 0, t > 4.2 ? 14 : 0);
        },
        draw(g, t, S) {
          const BX = 9 + busD(t);
          const moving = t > 4.2;
          const bob = moving ? Math.abs(Math.sin(t * 9)) * 0.02 : 0;
          let gx, gy = 0, rot = 0, face = 1;
          if (t < 1.5) { const xs = [[0, 0], [0.3, 0], [1.5, 1.6]]; gx = K(t, xs); gy = gait(t, xs, 0.05, 1.6); }
          else if (t < 3.3) {
            const xs = [[1.8, 1.6], [3.3, 10.2]];
            gx = K(t, xs); rot = -0.3 * E.io(P(t, 1.5, 1.8)); gy = -0.3 * E.io(P(t, 1.5, 1.8)) + gait(t, xs, 0.04, 1.6);
          } else {
            gx = 10.2 + busD(t); face = t < 3.4 ? 1 : -1;
            const p = E.io(P(t, 3.5, 3.8));
            rot = lerp(-0.3, 0, p) + (moving ? -0.04 + 0.03 * Math.sin(t * 2.4) : 0);
            gy = lerp(-0.3, -0.6, p) + bob;
          }
          const G = { x: gx, y: gy, rot, face, shadow: t < 1.6 };
          hideBelow(g, BX - 5.4, BX + 5.2, 0.62, () => S.who(g, G));
          const bo = { x: BX, y: bob };
          S.item(g, bo);
          const Gs = Object.assign({}, S.last);
          // 屋根の窓（首の出口）
          const hk = E.o(P(t, 3.45, 3.75));
          if (hk > 0) {
            const hx = gx - 1.15;
            g.save(); g.fillStyle = `rgba(28,32,42,${0.9 * S.fade})`;
            g.beginPath(); g.ellipse(V.sx(hx), V.sy(BUS_ROOF + bob), 0.6 * V.ppm * hk, 0.09 * V.ppm, 0, 0, TAU); g.fill(); g.restore();
            clipAbove(g, BUS_ROOF + bob - 0.01, hx - 0.9, hx + 0.9); drawItem(g, 'giraffe', Gs); g.restore();
          }
          // 窓ごしに見える（ガラスの向こう）
          const win = polyOf('bus', Object.assign({ s: 1 }, bo), [[0.18, 0.2], [0.9, 0.2], [0.9, 0.57], [0.18, 0.57]]);
          const door = polyOf('bus', Object.assign({ s: 1 }, bo), [[0.05, 0.23], [0.155, 0.23], [0.155, 0.85], [0.05, 0.85]]);
          g.save(); g.beginPath();
          for (const pg of [win, door]) pg.forEach(([x, y], i) => i ? g.lineTo(V.sx(x), V.sy(y)) : g.moveTo(V.sx(x), V.sy(y)));
          g.clip();
          drawItem(g, 'giraffe', Object.assign({}, Gs, { alpha: 0.5 * S.fade }));
          g.restore();
        },
        tick(S, t, dt) {
          if (t > 4.2 && Math.random() < dt * 6) FX.dust(9 + busD(t) + 5.2, 0.05, 0.5, 1, 0.6);
          if (t > 5.6 && (t % 3.2) < dt) FX.hearts(S.headX(), S.headY() + 0.4, 0.9, 3);
          if (t > 5.6 && (t % 2.3) < dt) { FX.notes(S.headX() + 0.6, S.headY() + 0.3, 0.9, 2); }
          if (t > 6 && (t % 4) < dt) Snd.engine(1.2, 0.05);
        },
        ev: [
          [1.9, S => Snd.creak(0.08)],
          [3.75, S => { Snd.pop(0.8); FX.sparkle(S.headX(), S.headY(), 0.5, 6); }],
          [4.0, S => Snd.honk()],
          [4.2, S => Snd.engine(1.6, 0.09)],
          [5.0, S => { FX.hearts(S.headX(), S.headY() + 0.4, 1.0, 6); Snd.whee(); }],
        ],
      },
    },
    {
      item: 'shinkansen', role: 'big',
      play: {
        dur: 12, place: { x: 4, y: 0, face: 1 },
        cam(t, S) {
          const c = fr(-3.4, 17.5, -0.3, 6.6);
          const c2 = camK(t, [[0, c], [11, c], [12, S.home]]);
          return shiftCam(c2, K(t, TRAIN), 0, t > 3.2 && t < 9 ? 30 : 0);
        },
        draw(g, t, S) {
          const D = K(t, TRAIN), v = speed(t, TRAIN);
          const TX = 4 + D;
          let gx, gy = 0, rot = 0, face = 1, inside = false;
          if (t < 1.6) { const xs = [[0, 0], [0.3, 0], [1.6, 3.2]]; gx = K(t, xs); gy = gait(t, xs, 0.05, 1.6); }
          else if (t < 1.9) { gx = 3.2; }
          else if (t < 2.6) { const p = P(t, 1.9, 2.6); gx = lerp(3.2, 6.0, E.io(p)); gy = lerp(0, 0.4, p) + hop(p, 2.0); inside = p > 0.5; }
          else if (t < 9.0) {
            gx = 6.0 + D; gy = 0.4; inside = true;
            rot = clamp(v / 260, -0.1, 0.3) + Math.sin(t * 30) * Math.min(0.03, Math.abs(v) / 2000);
            if ((t > 6.0 && t < 6.6) || (t > 8.6)) rot += 0.08 * Math.sin(t * 9);
          } else if (t < 9.7) { const p = P(t, 9.0, 9.7); gx = lerp(6.0, 3.4, E.io(p)); gy = lerp(0.4, 0, p) + hop(p, 1.8); inside = p < 0.5; }
          else if (t < 10.3) { gx = 3.4; rot = 0.06 * Math.sin((t - 9.7) * 14); }
          else { const xs = [[10.3, 3.4], [11.8, 0]]; gx = K(t, xs); gy = gait(t, xs, 0.05, 1.6); face = t < 11.8 ? -1 : 1; }
          const G = { x: gx, y: gy, rot, face };
          const to = { x: TX, y: 0, face: 1, shadow: Math.abs(v) < 5 };
          if (inside) {
            clipAbove(g, 1.0); S.who(g, Object.assign(G, { shadow: false })); g.restore();
            S.item(g, to);
          } else {
            S.item(g, to);
            S.who(g, G);
          }
          speedLines(g, t, clamp(Math.abs(v) / 50), Math.sign(v) || 1);
        },
        tick(S, t, dt) {
          const v = speed(t, TRAIN);
          if (Math.abs(v) > 20 && Math.random() < dt * 5) FX.mark('wind', S.headX() + (v > 0 ? 0.8 : -0.8), S.headY(), 0.35, 0.6);
        },
        ev: [
          [2.8, S => { Snd.tink(); setTimeout(() => Snd.tink(), 180); }],
          [3.2, S => { Snd.whoosh(0.4); Snd.rumble(2.4, 0.3); }],
          [3.9, S => { FX.mark('!', S.headX(), S.headY() + 0.6, 0.4, 1.2); Snd.surprise(); Snd.wind(2); }],
          [4.7, S => FX.mark('sweat', S.headX() - 0.3, S.headY() + 0.3, 0.3, 1.5)],
          [6.1, S => { FX.mark('stars', S.headX(), S.headY() + 0.5, 0.45, 1.4); Snd.boing(0.7); }],
          [6.7, S => { Snd.whoosh(0.4, false); Snd.rumble(2, 0.3); Snd.wind(2); }],
          [8.7, S => { FX.mark('stars', S.headX(), S.headY() + 0.5, 0.45, 1.6); Snd.boing(0.6); }],
          [9.7, S => Snd.land(2)],
        ],
      },
    },
  ],
};
function busD(t) { return t < 4.2 ? 0 : t < 5.7 ? -1.5 * (t - 4.2) ** 2 : -(3.375 + 4.5 * (t - 5.7)); }
const TRAIN = [[3.2, 0], [5.2, 70, E.i], [6.0, 85, E.o], [6.6, 85], [8.6, 0, E.io]];

// ====================================================================================
// 6. あり × はこぶ（りんご：小さすぎ／ちょうど／ほんとうの大きさ）
// ====================================================================================
const HILL = -0.03; // ありの巣の入り口
export const ANT = {
  id: 'ant-carry', who: 'ant', wish: 'carry', bg: 'soil', view: [-0.042, 0.03, 0.026],
  cands: [
    {
      item: 'apple', s: 0.02, role: 'small',
      play: {
        dur: 4.4, place: { x: 0.0125, y: 0 },
        draw(g, t, S) {
          const xs = [[0, 0], [0.3, 0], [1.0, 0.0035], [1.75, 0.0035], [1.85, 0.0012, E.o], [3.0, 0.0012], [3.9, 0]];
          let x = K(t, xs), rot = 0, face = 1;
          if (t > 1.0 && t < 1.7) rot = 0.06 * Math.sin((t - 1.0) * 18);
          if (t > 1.7 && t < 1.85) rot = 0.15;
          if (t > 2.3 && t < 3.0) face = Math.sin((t - 2.3) * 9) > 0 ? -1 : 1;
          S.who(g, { x, y: gait(t, xs, 0.0003, 6), rot, face: t > 3.0 && t < 3.9 ? -1 : face });
          // ふわっと飛んでいく
          let ax = 0.0125, ay = 0, ar = 0;
          if (t > 1.75) { const u = t - 1.75; ax += 0.012 * u + 0.004 * Math.sin(u * 3); ay = 0.006 * u + 0.0035 * Math.sin(u * 2.3) + 0.003; ar = u * 3; }
          S.item(g, { x: ax, y: ay, rot: ar, ax: 0.5, ay: 0.5, shadow: false });
          if (t <= 1.75) S.item(g, { x: 0.0125, y: 0 });
        },
        ev: [
          [1.1, S => Snd.pop(2.2, 0.15)],
          [1.75, S => { Snd.sneeze(); FX.dust(0.0115, 0.002, 0.004, 6, 0.6); }],
          [2.3, S => { FX.mark('?', S.headX(), S.headY() + 0.003, 0.003, 1.6); Snd.oops(); }],
          [3.0, S => FX.mark('sweat', S.headX() - 0.002, S.headY() + 0.001, 0.0015, 1.2)],
        ],
      },
    },
    {
      item: 'apple', s: 0.07, role: 'right',
      play: {
        dur: 4.4, win: 3.8, place: { x: 0.0155, y: 0 },
        thumbCam: S => fr(-0.045, 0.012, -0.002, 0.016, 0.42, { l: 10, r: 10, t: 10, b: 10 }),
        cam: (t, S) => camK(t, [[0, fr(-0.046, 0.03, -0.002, 0.024)]]),
        draw(g, t, S) {
          let x, rot = 0, face = 1, y = 0;
          const xs = [[0, 0], [0.3, 0], [1.0, 0.0085]], xs2 = [[1.75, 0.0085], [3.6, HILL + 0.0075]];
          if (t < 1.0) { x = K(t, xs); y = gait(t, xs, 0.0002, 6); }
          else if (t < 1.75) { x = 0.0085; rot = t < 1.5 ? 0.12 * E.o(P(t, 1.0, 1.4)) : 0.12; face = t > 1.6 ? -1 : 1; }
          else { x = K(t, xs2); y = gait(t, xs2, 0.0002, 6); face = -1; rot = 0.1; }
          if (t > 3.8) y += Math.abs(Math.sin((t - 3.8) * 3.2)) * 0.0012;
          S.who(g, { x, y, rot, face });
          // りんご：はさんで持ちあげる
          const lift = E.o(P(t, 1.0, 1.5));
          const hx = x + 0.0062 * face, hy = y + 0.0035;
          const ax = t < 1.0 ? 0.0155 : lerp(0.0155, hx, lift), ay = t < 1.0 ? 0 : lerp(0, hy, lift);
          S.item(g, { x: ax, y: ay, rot: t > 1.0 ? Math.sin(t * 7) * 0.05 * lift : 0, shadow: lift < 0.3 });
          // 巣から なかまが出てくる
          if (t > 3.9) {
            const k = P(t, 3.9, 4.6);
            const fx = HILL - 0.004 - 0.006 * E.o(k), fy = Math.abs(Math.sin(t * 3.2 + 1)) * 0.001 * k;
            g.save(); g.beginPath(); g.rect(-10, -10, V.W + 20, V.sy(-0.0005) + 10); g.clip();
            drawItem(g, 'ant', { x: fx, y: fy - 0.005 * (1 - E.o(k)), face: -1, rot: 0.05 * Math.sin(t * 4), alpha: S.fade });
            g.restore();
          }
        },
        tick(S, t, dt) { if (t > 4.4 && (t % 2.6) < dt) FX.hearts(S.headX(), S.headY() + 0.003, 0.008, 3); },
        ev: [
          [1.2, S => Snd.pop(1.6, 0.18)],
          [1.9, S => Snd.climb()], [2.9, S => Snd.climb()],
          [3.8, S => { FX.hearts(S.headX(), S.headY() + 0.003, 0.01, 6); Snd.giggle(); }],
          [4.2, S => Snd.pop(2, 0.12)],
        ],
      },
    },
    {
      item: 'apple', s: 1, role: 'big',
      play: {
        dur: 7.8, place: { x: 0.07, y: 0 },
        cam: (t, S) => { const c = fr(-0.008, 0.105, -0.003, 0.088); return camK(t, [[0, c], [6.6, c], [7.7, S.home]]); },
        draw(g, t, S) {
          const C = [0.07 - 0.0078, 0.038], R = 0.039 + 0.0024;
          const at = a => [C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)];
          const A0 = 4.17, A1 = 2.3, PX = 0.037;
          const wig = t > 1.4 && t < 2.7 ? Math.sin(t * 40) * 0.0003 : 0;
          S.item(g, { x: 0.07, y: -0.0024, crop: [0, 0, 1, 0.975], rot: t > 1.4 && t < 2.7 ? Math.sin(t * 6) * 0.003 : 0, ax: 0.5, ay: 1 });
          let x, y = 0, rot = 0, face = 1;
          if (t < 1.4) { const xs = [[0, 0], [0.3, 0], [1.4, PX]]; x = K(t, xs); y = gait(t, xs, 0.0002, 6); }
          else if (t < 2.7) { x = PX + wig; rot = -0.08; }
          else if (t < 4.5) {
            const a = lerp(A0, A1, E.o(P(t, 2.7, 4.5)));
            const [cx, cy] = at(a);
            const b = E.io(P(t, 2.7, 2.95));
            x = lerp(PX, cx, b); y = lerp(0, cy, b); rot = lerp(-0.08, a - Math.PI / 2, b);
          } else if (t < 5.0) {
            const a = lerp(A1, 4.0, E.i(P(t, 4.5, 5.0)));
            [x, y] = at(a); rot = a - Math.PI / 2 + P(t, 4.7, 5.0) * 0.6;
          } else if (t < 5.7) {
            const p = P(t, 5.0, 5.25);
            const [sx0, sy0] = at(4.0);
            x = lerp(sx0, 0.033, p); y = lerp(sy0, 0.0042, E.i(p)); rot = lerp(4.0 - Math.PI / 2 + 0.6, Math.PI, p) + (t > 5.25 ? Math.sin(t * 30) * 0.05 : 0);
          } else if (t < 6.1) {
            const p = P(t, 5.7, 6.1); x = 0.033; y = hop(p, 0.006) + 0.0042 * (1 - p); rot = lerp(Math.PI, TAU, E.io(p));
          } else { const xs = [[6.1, 0.033], [7.5, 0]]; x = K(t, xs); y = gait(t, xs, 0.0002, 6); face = t < 7.5 ? -1 : 1; }
          S.who(g, { x, y, rot, face, shadow: y < 0.004 });
        },
        ev: [
          [1.5, S => Snd.squish(0.15)],
          [2.1, S => { FX.mark('sweat', S.headX() - 0.002, S.headY() + 0.002, 0.003, 1.4); }],
          [2.8, S => Snd.climb()], [3.6, S => Snd.climb()],
          [4.5, S => { Snd.whoosh(0.15, false); FX.mark('!', S.headX(), S.headY() + 0.006, 0.004, 1); }],
          [5.22, S => { Snd.thud(0.02, 0.25); FX.dust(0.033, 0, 0.008, 6); }],
          [5.3, S => FX.mark('stars', S.headX(), S.headY() + 0.003, 0.004, 1.5)],
          [5.8, S => Snd.boing(1.6)],
        ],
      },
    },
  ],
};

// ====================================================================================
// 7. くま × おふとん（小さすぎ／ちょうど／大きすぎ）
// ====================================================================================
const TED_T = 0.155; // くまの厚み
export const TEDDY = {
  id: 'teddy-futon', who: 'teddy', wish: 'sleep', bg: 'bedroom', view: [-0.42, 0.95, 0.82],
  cands: [
    {
      item: 'futon', s: 0.12, role: 'small',
      play: {
        dur: 5.0, place: { x: 0.36, y: 0 },
        cam: (t, S) => { const c = fr(-0.32, 0.72, -0.03, 0.62); return camK(t, [[0, c], [4.2, c], [5, S.home]]); },
        draw(g, t, S) {
          S.item(g, { x: 0.36, y: 0 });
          const xs = [[0, 0], [0.3, 0], [0.9, 0.04]], xs2 = [[4.0, 0.04], [4.8, 0]];
          let x = t < 2 ? K(t, xs) : K(t, xs2), y = 0, rot = 0, face = 1;
          if (t < 0.9) { y = gait(t, xs, 0.006, 4); rot = 0.05 * Math.sin(t * 12) * (t > 0.3 ? 1 : 0); }
          else if (t < 3.9) {
            face = -1;
            const down = E.i(P(t, 1.1, 1.55)) - E.io(P(t, 3.3, 3.8));
            rot = -1.22 * down + (t > 1.55 && t < 1.8 ? wob(t - 1.55, 4, 6) * 0.05 : 0);
            y = 0.03 * down;
            if (t > 2.0 && t < 3.2) rot += Math.sin(t * 50) * 0.015;
          } else { y = gait(t, xs2, 0.006, 4); face = t < 4.8 ? -1 : 1; }
          S.who(g, { x, y, rot, face, shadow: true });
        },
        ev: [
          [1.55, S => Snd.squish(0.2)],
          [2.0, S => { FX.mark('cold', S.whoX() + 0.12, 0.2, 0.06, 1.8); Snd.shake(); }],
          [2.7, S => { Snd.sneeze(); FX.mark('!', 0.3, 0.3, 0.05, 0.9); }],
          [3.1, S => { FX.mark('?', 0.1, 0.48, 0.06, 1.5); Snd.oops(); }],
        ],
      },
    },
    {
      item: 'futon', s: 0.45, role: 'right',
      play: {
        dur: 3.8, win: 3.1, place: { x: 0.42, y: 0 },
        cam: (t, S) => camK(t, [[0, fr(-0.34, 0.95, -0.03, 0.86)]]),
        draw(g, t, S) {
          S.item(g, { x: 0.42, y: 0 });
          const TOP = 0.443;
          const xs = [[0, 0], [0.3, 0], [1.0, 0.05]];
          let x, y = 0, rot = 0, face = 1, sy = 1;
          if (t < 1.0) { x = K(t, xs); y = gait(t, xs, 0.006, 4); }
          else if (t < 1.3) { x = 0.05; sy = 1 - 0.1 * Math.sin(P(t, 1.0, 1.3) * Math.PI); }
          else if (t < 1.85) { const p = P(t, 1.3, 1.85); x = lerp(0.05, 0.235, E.io(p)); y = lerp(0, TOP, p) + hop(p, 0.18); rot = 0.2 * Math.sin(p * Math.PI); }
          else {
            x = 0.235; face = t < 2.0 ? 1 : -1;
            const d = E.io(P(t, 2.1, 2.6));
            rot = -Math.PI / 2 * d; y = TOP + TED_T * 0.42 * d;
          }
          S.who(g, { x, y, rot, face, sy, gy: t > 1.6 ? TOP : 0, lifeK: t > 2.6 ? 2.2 : 1, blink: t > 2.6 ? 1 : 0 });
        },
        tick(S, t, dt) { if (t > 3.1 && ((t - 3.1) % 2.4) < dt) { FX.mark('zz', 0.5, 0.62, 0.07, 2.2); } },
        ev: [
          [1.85, S => Snd.squish(0.25)],
          [2.6, S => Snd.yawn()],
          [3.1, S => { FX.hearts(0.45, 0.6, 0.18, 5); }],
        ],
      },
    },
    {
      item: 'futon', s: 1.15, role: 'big',
      play: {
        dur: 6.8, place: { x: 0.85, y: 0 },
        cam: (t, S) => { const c = fr(-0.5, 1.6, -0.03, 1.4); return camK(t, [[0, c], [5.8, c], [6.8, S.home]]); },
        draw(g, t, S) {
          const FX0 = 0.85, Fs = 1.15, H = dims('futon', Fs).h;
          const CUT = 0.135; // いちばん上の一枚
          const falling = t > 2.55;
          // 下の段
          S.item(g, falling ? { x: FX0, y: 0, crop: [0, CUT, 1, 1] } : { x: FX0, y: 0 });
          // くま
          let x = 0.12, y = 0, rot = 0, face = 1, sy = 1, alpha = 1;
          const xs = [[0, 0], [0.3, 0], [1.0, 0.12]];
          if (t < 1.0) { x = K(t, xs); y = gait(t, xs, 0.006, 4); }
          else if (t < 1.4) { rot = 0.18 * E.o(P(t, 1.0, 1.3)); }
          else if (t < 2.6) {
            const j = [[1.5, 1.85, 0.12], [1.95, 2.35, 0.17]];
            for (const [a, b, h] of j) if (t > a && t < b) y = hop(P(t, a, b), h);
            rot = 0.12;
          } else if (t < 4.6) { sy = lerp(1, 0.45, E.o(P(t, 2.95, 3.15))); rot = 0; }
          else if (t < 5.3) { const p = E.o(P(t, 4.6, 5.2)); x = lerp(0.12, -0.18, p); sy = lerp(0.45, 1, p); face = -1; }
          else { const xs2 = [[5.6, -0.18], [6.6, 0]]; x = K(t, xs2); y = gait(t, xs2, 0.006, 4); face = 1; }
          S.who(g, { x, y, rot, face, sy, alpha });
          // 上の一枚：すべって、くまの上に落ちる
          if (falling) {
            const p = P(t, 2.55, 3.15), e = E.i(p);
            const top0 = [FX0, H * (1 - CUT / 2)];
            const land = [0.2, 0.16 * Fs * 0.5 + 0.04];
            let cx = lerp(top0[0], land[0], E.io(p)), cy = lerp(top0[1], land[1], e) + hop(p, 0.15);
            let r = 0.5 * Math.sin(p * Math.PI) * 0.6;
            let ssx = 1, ssy = 1;
            if (t > 3.15 && t < 4.6) { const w = wob(t - 3.15, 3, 4); ssy = 1 - 0.08 * w; cx += Math.sin(t * 24) * 0.004 * (t > 3.6 ? 1 : 0); }
            if (t >= 4.6) { cy = land[1] - 0.06 * E.io(P(t, 4.6, 5.1)); ssy = lerp(1, 0.75, E.io(P(t, 4.6, 5.1))); }
            S.item(g, { x: cx, y: cy, ax: 0.5, ay: CUT / 2, crop: [0, 0, 1, CUT], rot: r, sx: ssx, sy: ssy, shadow: false });
          }
        },
        ev: [
          [1.1, S => { FX.mark('!', S.headX(), S.headY() + 0.15, 0.07, 1.2); Snd.surprise(); }],
          [1.5, S => Snd.pop(1.2, 0.15)], [1.95, S => Snd.pop(1.3, 0.15)],
          [2.55, S => Snd.whoosh(0.2, false)],
          [3.15, S => { Snd.thud(0.6, 0.35); FX.dust(0.2, 0.02, 0.4, 10); }],
          [3.7, S => Snd.squish(0.2)], [4.1, S => Snd.squish(0.2)],
          [5.0, S => { Snd.pop(1, 0.2); FX.mark('!', -0.15, 0.5, 0.07, 1); }],
          [5.3, S => FX.mark('sweat', S.headX() - 0.03, S.headY() + 0.05, 0.04, 1.4)],
        ],
      },
    },
  ],
};

// ====================================================================================
// 8. おとこのひと × おそら（ふうせん／大きなふうせん／ロケット）
// ====================================================================================
const HAND = [0.465, 0.6];          // 手（外わく基準）
function stringLine(g, x0, y0, x1, y1, a = 1, w = 0.006) {
  g.save(); g.globalAlpha = a; g.strokeStyle = 'rgba(70,60,60,0.85)'; g.lineWidth = Math.max(1, w * V.ppm);
  g.beginPath(); g.moveTo(V.sx(x0), V.sy(y0)); g.quadraticCurveTo(V.sx((x0 + x1) / 2 + 0.05), V.sy((y0 + y1) / 2), V.sx(x1), V.sy(y1)); g.stroke();
  g.restore();
}
export const MAN_FLY = {
  id: 'man-fly', who: 'man', wish: 'fly', bg: 'meadow', view: [-1.3, 2.4, 2.7],
  cands: [
    {
      item: 'balloon', role: 'small',
      play: {
        dur: 5.4, place: { x: 0.3, y: 1.25, ax: 0.48, ay: 1 },
        draw(g, t, S) {
          let y = 0, rot = 0;
          if (t > 1.0 && t < 1.4) rot = 0.06 * E.o(P(t, 1.0, 1.3));
          if (t > 1.4 && t < 1.95) y = hop(P(t, 1.4, 1.95), 0.28);
          if (t > 2.05 && t < 2.45) y = hop(P(t, 2.05, 2.45), 0.14);
          if (t > 2.9) rot = 0.1 * E.o(P(t, 2.9, 3.3)) * (1 - E.io(P(t, 4.6, 5.1)));
          S.who(g, { x: 0, y, rot });
          const [hx, hy] = ptOf('man', S.last, HAND[0], HAND[1]);
          let bx = 0.3 + Math.sin(t * 1.3) * 0.03, by = 1.25 + y + Math.sin(t * 1.7) * 0.02;
          if (t > 2.9) { const u = t - 2.9; bx += 0.25 * u + 0.05 * Math.sin(u * 2); by += 0.35 * u * u + 0.2 * u; }
          S.item(g, { x: bx, y: by, ax: 0.48, ay: 1, rot: Math.sin(t * 1.1) * 0.06, shadow: false });
          if (t < 2.9) stringLine(g, hx, hy, bx, by, S.fade);
        },
        ev: [
          [1.45, S => Snd.pop(0.8, 0.15)],
          [1.95, S => Snd.land(0.5)],
          [2.5, S => { FX.mark('?', S.headX(), S.headY() + 0.3, 0.13, 1.4); Snd.oops(); }],
          [2.9, S => { Snd.whoosh(0.12); FX.mark('!', S.headX() + 0.05, S.headY() + 0.3, 0.13, 1); }],
          [3.8, S => FX.mark('sweat', S.headX() - 0.05, S.headY() + 0.08, 0.06, 1.4)],
        ],
      },
    },
    {
      item: 'balloon', s: 14, role: 'right',
      play: {
        dur: 4.4, win: 3.5, place: { x: -0.013, y: 0.69, ax: 0.48, ay: 1 },
        cam(t, S) {
          const a = fr(-4.2, 5.2, -0.3, 10.2), b = fr(-2.8, 3.9, 6.3, 13.8);
          b.hz = 0.62;
          return camK(t, [[0, a], [1.4, a], [4.0, b]]);
        },
        draw(g, t, S) {
          const up = K(t, [[1.2, 0], [4.0, 7, E.io]]) + (t > 4 ? Math.sin((t - 4) * 0.9) * 0.25 : 0);
          const tip = t > 0.9 && t < 1.2 ? hop(P(t, 0.9, 1.2), 0.04) : 0;
          const sw = Math.sin(t * 0.8) * 0.12;
          const hx = -0.013 + sw * (t > 1.2 ? 1 : 0.2), hy = 0.69 + up + tip;
          S.who(g, { x: hx, y: hy, ax: HAND[0], ay: HAND[1], rot: t > 1.2 ? Math.sin(t * 1.6) * 0.07 : 0, gy: 0 });
          S.item(g, { x: hx, y: hy, ax: 0.48, ay: 1, rot: Math.sin(t * 0.8 + 0.6) * 0.03, shadow: false });
        },
        tick(S, t, dt) {
          if (t > 4 && (t % 2.8) < dt) FX.notes(S.headX() + 0.2, S.headY() + 0.2, 0.6, 2);
          if (t > 4.5 && (t % 4.2) < dt) FX.hearts(S.headX(), S.headY() + 0.3, 0.5, 3);
        },
        ev: [
          [1.0, S => Snd.creak(0.06)],
          [1.3, S => { Snd.whee(); FX.dust(0, 0.02, 0.6, 8); }],
          [3.5, S => { FX.hearts(S.headX(), S.headY() + 0.3, 0.6, 6); Snd.giggle(); }],
        ],
      },
    },
    {
      item: 'rocket', role: 'big',
      play: {
        dur: 9.8, place: { x: 7.5, y: 0 },
        cam(t, S) {
          const base = fr(-2.2, 13, -0.3, 8.5), wide = fr(-16, 30, -1, 58), man = fr(-2.4, 4.2, -0.2, 3.2);
          return camK(t, [[0, base], [1.0, base], [2.2, wide], [5.4, wide], [6.2, man], [8.6, man], [9.7, S.home]]);
        },
        draw(g, t, S) {
          const ry = t > 3.2 ? 12.5 * (t - 3.2) ** 2 : 0;
          const shake = t > 2.4 && t < 3.6 ? Math.sin(t * 60) * 0.03 : 0;
          S.item(g, { x: 7.5 + shake, y: ry, shadow: ry < 1 });
          let x, y = 0, rot = 0;
          if (t < 1.2) { const xs = [[0, 0], [0.3, 0], [1.2, 1.2]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); }
          else if (t < 3.0) { x = 1.2; rot = 0.12 * E.o(P(t, 1.2, 1.6)); }
          else if (t < 6.8) { const p = P(t, 3.0, 3.5); x = lerp(1.2, -0.6, E.o(p)); rot = lerp(0.12, Math.PI / 2, E.o(p)) + (t > 3.5 ? wob(t - 3.5, 3, 4) * 0.05 : 0); y = hop(p, 0.5); }
          else if (t < 7.4) { x = -0.6; rot = lerp(Math.PI / 2, 0, E.io(P(t, 6.8, 7.3))); }
          else { const xs = [[7.9, -0.6], [9.3, 0]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); rot = t < 7.9 ? Math.sin((t - 7.4) * 16) * 0.04 : 0; }
          S.who(g, { x, y, rot, blink: t > 3.5 && t < 6.8 ? 1 : 0 });
          if (t > 2.0 && t < 5.6) spot(g, S.headX(), S.headY() - 0.6, t, clamp(Math.min(P(t, 2.0, 2.4), 1 - P(t, 5.2, 5.6))));
        },
        tick(S, t, dt) {
          const ry = t > 3.2 ? 12.5 * (t - 3.2) ** 2 : 0;
          if (t > 2.4 && t < 6.5 && Math.random() < dt * 30) FX.flame(7.5 + rand(-1.2, 1.2), ry + 0.3, 2.2, 1);
          if (t > 2.4 && t < 4.6 && Math.random() < dt * 40) FX.smoke(7.5 + rand(-6, 6), 0.8 + rand(0, 2), 3.2, 1, 0.6);
          if (t > 3.2 && t < 5.4 && Math.random() < dt * 30) FX.smoke(7.5 + rand(-1.5, 1.5), ry - 2, 2.6, 1, -2);
          if (t > 3.0 && t < 3.4 && Math.random() < dt * 25) FX.smoke(rand(-1, 3), 0.5, 0.6, 1, 0.2);
        },
        ev: [
          [1.4, S => { FX.mark('!', S.headX(), S.headY() + 0.3, 0.14, 1.2); Snd.surprise(); }],
          [2.4, S => { Snd.rocket(4); FX.smoke(7.5, 1, 3, 10, 0.5); }],
          [3.0, S => { Snd.whoosh(0.45); Snd.thud(0.8, 0.35); }],
          [6.3, S => { FX.smoke(-0.4, 0.3, 0.5, 6, 0.15); FX.mark('stars', -0.9, 0.55, 0.12, 1.6); }],
          [7.0, S => Snd.oops()],
          [7.5, S => FX.mark('sweat', S.headX() - 0.05, S.headY() + 0.08, 0.06, 1.4)],
        ],
      },
    },
  ],
};
