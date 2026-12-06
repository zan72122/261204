// 場面 2〜4：いぬ × おうち、ぞう × みずあび、おんなのこ × アイス
import { K, gait, underwater, ripples, puddle, clipBelowMouth, headOf, drawItem, ptOf, shadow, V, clamp, lerp, E, TAU, waterShimmer, polyOf, POOL_WATER, camK, withHz, fr, spot, bu } from './kit.js';
import { frame, dims, clipRect } from './view.js';
import { FX, rand } from './fx.js';
import { Snd } from './audio.js';
import { P, hop, wob } from './util.js';

// ====================================================================================
// 2. いぬ × おうち（小さい家／いぬ小屋の大きさ／ほんとうの家）
// ====================================================================================
const DOOR = [0.156, 0.664, 0.25, 0.958]; // 家の写真のドア（外わく基準）
function doorRect(o) {
  const [a, b] = [ptOf('house', o, DOOR[0], DOOR[3]), ptOf('house', o, DOOR[2], DOOR[1])];
  return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] };
}
function dark(g, r, k = 1) {
  if (k <= 0) return;
  const X0 = V.sx(r.x0), X1 = V.sx(r.x1), Y0 = V.sy(r.y1), Y1 = V.sy(r.y0);
  const w = (X1 - X0) * k;
  const gr = g.createLinearGradient(0, Y0, 0, Y1);
  gr.addColorStop(0, '#1d1510'); gr.addColorStop(1, '#3a2a1e');
  g.fillStyle = gr; g.fillRect(X1 - w, Y0, w, Y1 - Y0);
}
export const DOG = {
  id: 'dog-house', who: 'dog', wish: 'house', bg: 'yard', view: [-0.62, 1.9, 1.25],
  cands: [
    {
      item: 'house', s: 0.04, role: 'small',
      play: {
        dur: 6, place: { x: 0.85, y: 0 },
        draw(g, t, S) {
          const xs = [[0, 0], [0.3, 0], [1.3, 0.25], [2.0, 0.25], [2.2, 0.3, E.o], [2.6, 0.3], [3.2, -0.05], [3.4, -0.02, E.o], [3.9, 0.2], [4.6, 0.14], [5.8, 0]];
          const x = K(t, xs);
          const face = (t > 2.6 && t < 3.3) || (t > 4.8 && t < 5.8) ? -1 : 1;
          let rot = 0, sy = 1, y = 0;
          if (t > 1.3 && t < 1.7) rot = 0.05 * Math.sin((t - 1.3) * 25);
          if (t > 1.7 && t < 2.0) sy = 1 - 0.1 * Math.sin(P(t, 1.7, 2.0) * Math.PI);
          if (t > 2.0 && t < 2.3) y = hop(P(t, 2.0, 2.3), 0.06);
          if (t > 3.2 && t < 3.5) rot = wob(t - 3.2, 5, 6) * 0.12;
          if (t > 4.0 && t < 4.45) rot = Math.sin((t - 4.0) * 40) * 0.12;
          y += gait(t, xs, 0.01, 5);
          const dogO = { x, y, rot, sy, face };
          // 家：頭にかぶる → ふり落とす → 地面
          const hw = dims('house', 0.04);
          let ho;
          if (t < 2.05) ho = { x: 0.85, y: 0 };
          S.who(g, dogO);
          const [hx, hy] = headOf('dog', S.last);
          const onHead = { x: hx - 0.02 * face, y: hy - 0.12, rot: S.last.rot };
          if (t >= 2.05 && t < 2.45) {
            const p = E.io(P(t, 2.05, 2.45));
            ho = { x: lerp(0.85, onHead.x, p), y: lerp(0, onHead.y, p) + hop(p, 0.25), rot: -TAU * p };
          } else if (t >= 2.45 && t < 4.3) ho = onHead;
          else if (t >= 4.3) {
            const p = P(t, 4.3, 4.65);
            const st = { x: 0.2, y: 0.42 };
            ho = { x: lerp(st.x, 0.78, p), y: Math.max(0, lerp(st.y, 0, p) + hop(p, 0.2)), rot: TAU * E.o(p) + (t > 4.65 ? wob(t - 4.65, 4, 5) * 0.15 : 0) };
          }
          S.item(g, Object.assign({ shadow: !(t >= 2.05 && t < 4.3) }, ho, ho.rot ? { ax: 0.5, ay: 0.5, y: ho.y + hw.h / 2 } : {}));
        },
        ev: [
          [1.4, S => Snd.woof()],
          [2.25, S => { Snd.wood(1.2); FX.mark('!', S.headX(), S.headY() + 0.35, 0.06, 1); }],
          [3.2, S => { Snd.thud(0.3, 0.3); FX.mark('stars', S.headX(), S.headY() + 0.32, 0.07, 1.4); }],
          [4.3, S => Snd.whoosh(0.15)],
          [4.65, S => { Snd.wood(0.8); FX.dust(0.78, 0, 0.15, 5); }],
          [4.9, S => FX.mark('sweat', S.headX() - 0.04, S.headY() + 0.08, 0.04, 1.4)],
        ],
      },
    },
    {
      item: 'house', s: 0.27, role: 'right',
      play: {
        dur: 3.6, win: 2.8, place: { x: 1.55, y: 0 },
        cam: (t, S) => camK(t, [[0, fr(-0.7, 3.0, -0.1, 2.3)]]),
        draw(g, t, S) {
          const ho = { x: 1.55, y: 0 };
          S.item(g, ho);
          const d = doorRect(Object.assign({ s: 0.27 }, ho));
          dark(g, d, E.io(P(t, 1.1, 1.4)) * S.fade);
          const xs = [[0, 0], [0.3, 0], [1.4, 0.48]];
          if (t < 1.4) { S.who(g, { x: K(t, xs), y: gait(t, xs, 0.01, 5) }); return; }
          const p = E.io(P(t, 1.4, 2.2));
          const inX = d.x1 - 0.31, inO = { x: lerp(0.48, inX, p), y: lerp(0, d.y0 + 0.01, p), s: lerp(1, 0.88, p) };
          if (t > 2.6) { inO.sy = 0.9 + 0.02 * Math.sin(t * 2); inO.y = d.y0 + 0.01; }
          if (p < 1) { const o = Object.assign({}, inO, { alpha: 1 - p }); S.who(g, o); }
          clipRect(g, d.x0, d.y0, d.x1, d.y1);
          S.who(g, Object.assign({}, inO, { alpha: p, shadow: false }));
          g.restore();
        },
        tick(S, t, dt) {
          if (t > 3.2 && (t % 3) < dt) FX.hearts(S.headX(), S.headY() + 0.15, 0.25, 3);
        },
        ev: [
          [1.15, S => Snd.creak(0.1)],
          [2.3, S => Snd.woof()],
          [2.8, S => { FX.hearts(S.headX(), S.headY() + 0.15, 0.3, 5); Snd.bloop(1.3); }],
        ],
      },
    },
    {
      item: 'house', s: 1, role: 'big',
      play: {
        dur: 7.6, place: { x: 5.3, y: 0 },
        cam(t, S) {
          const wide = fr(-1, 10.6, -0.2, 8.6), door = fr(-0.5, 4.2, -0.1, 2.6);
          return camK(t, [[0, wide], [1.4, wide], [2.6, door], [6.0, door], [7.4, S.home]]);
        },
        draw(g, t, S) {
          S.item(g, { x: 5.3, y: 0 });
          const xs = [[0, 0], [1.4, 0], [2.6, 1.72], [5.6, 1.72], [7.2, 0]];
          let x = K(t, xs), y = gait(t, xs, 0.012, 5), rot = 0, sy = 1;
          const jumps = [[2.8, 3.3, 0.22], [3.4, 3.95, 0.32], [4.05, 4.7, 0.42]];
          for (const [a, b, h] of jumps) if (t > a && t < b) { const p = P(t, a, b); y = hop(p, h); rot = 0.3 * Math.sin(p * Math.PI); }
          if (t > 4.7 && t < 5.6) sy = 0.94;
          const face = t > 5.6 && t < 7.2 ? -1 : 1;
          S.who(g, { x, y, rot, sy, face });
          if (t < 2.2) spot(g, S.headX(), S.headY() - 0.15, t, clamp(1 - P(t, 1.6, 2.2)));
        },
        ev: [
          [0.7, S => { FX.mark('!', S.headX(), S.headY() + 0.35, 0.18, 1.4); Snd.surprise(); }],
          [2.85, S => Snd.woof()], [3.45, S => Snd.woof()], [4.1, S => Snd.woof()],
          [4.8, S => { FX.mark('?', S.headX(), S.headY() + 0.3, 0.1, 1.5); FX.mark('sweat', S.headX() - 0.05, S.headY() + 0.06, 0.04, 1.6); }],
          [5.2, S => { Snd.bark3(); FX.mark('echo', 2.6, 1.4, 0.12, 1.6); }],
        ],
      },
    },
  ],
};

// ====================================================================================
// 3. ぞう × みずあび（おふろ／プール／とても大きいプール）
// ====================================================================================
const EL_REAR = 0.2; // 後ろ足（外わく基準）
function elO(X, rot = 0, y = 0, face = 1) {
  // 後ろ足を中心に回す
  const px = X + (EL_REAR - 0.5) * dims('elephant').w * face;
  return { x: px, y, ax: face === 1 ? EL_REAR : 1 - EL_REAR, ay: 1, rot, face };
}
// 鼻から水をふく（背中ごしに弧をえがく）
function spray(S, n = 18) {
  const [hx, hy] = S.headPt();
  for (let i = 0; i < n; i++) FX.add({ k: 'drop', x: hx + 0.4 + rand(-0.2, 0.2), y: hy + 0.2, vx: rand(-3.2, -1.8), vy: rand(4.5, 6.5), g: 9.8, r: rand(0.04, 0.08), life: 1.6, floor: -5, delay: i * 0.02 });
}
export const ELEPHANT = {
  id: 'elephant-bath', who: 'elephant', wish: 'bath', bg: 'zoo', view: [-3, 6.6, 5.2],
  cands: [
    {
      item: 'bathtub', role: 'small',
      play: {
        dur: 6, place: { x: 3.4, y: 0 },
        draw(g, t, S) {
          const B = dims('bathtub');
          const tub = { x: 3.4, y: 0 };
          const cx = 3.4, cy = B.h * (1 - 0.152), rx = B.w * 0.48, ry = B.h * 0.134;
          // こぼれた水
          puddle(g, 3.4, 0.02, K(t, [[2.3, 0], [3.6, 7.5, E.o]]), S.fade * 0.9);
          S.item(g, tub);
          // からっぽになった湯船（白い内側）
          const em = E.io(P(t, 2.35, 3.0)) * S.fade;
          if (em > 0) {
            g.save(); g.globalAlpha = em;
            const X = V.sx(cx), Y = V.sy(cy), RX = rx * V.ppm, RY = ry * V.ppm;
            const gr = g.createLinearGradient(0, Y - RY, 0, Y + RY);
            gr.addColorStop(0, '#d9dcdf'); gr.addColorStop(1, '#f4f4f2');
            g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, RX * 0.94, RY * 0.8, 0, 0, TAU); g.fill();
            g.restore();
          }
          const X = 3.4 - (0.72 - 0.5) * dims('elephant').w;
          const xs = [[0, 0], [0.3, 0], [1.8, X], [4.0, X], [4.3, X - 0.3], [5.6, 0]];
          const x = K(t, xs);
          const rot = K(t, [[1.8, 0], [2.05, 0.06, E.o], [2.35, -0.07, E.i], [3.8, -0.07], [4.1, 0.03], [4.3, 0]]);
          const face = t > 4.3 && t < 5.65 ? -1 : 1;
          const o = elO(x, rot + (t > 2.35 && t < 2.9 ? wob(t - 2.35, 4, 5) * 0.015 : 0), gait(t, xs, 0.03, 2.4), face);
          S.who(g, o);
          // 湯船の手前のかべ（足がかくれる）
          if (t > 2.1 && t < 4.2) {
            clipBelowMouth(g, cx, cy, rx, ry);
            S.item(g, Object.assign({ shadow: false }, tub));
            g.restore();
          }
        },
        ev: [
          [2.35, S => { Snd.splash(2, 0.6); FX.splash(3.4, 0.6, 1.4, 50, { pow: 1.2, spread: 1.3 }); FX.splash(2.6, 0.5, 0.9, 20, { vx: -2 }); FX.splash(4.2, 0.5, 0.9, 20, { vx: 2 }); }],
          [3.0, S => { FX.mark('?', S.headX() + 0.2, S.headY() + 0.9, 0.45, 1.6); Snd.oops(); }],
          [3.4, S => FX.mark('sweat', S.headX() - 0.2, S.headY() + 0.3, 0.25, 1.6)],
        ],
      },
    },
    {
      item: 'pool', role: 'right',
      play: {
        dur: 4.2, win: 3.6, place: { x: 2.0, y: -1.2, ax: 0, ay: 1 },
        cam: (t, S) => camK(t, [[0, fr(-1.5, 12.5, -2.3, 6.2, 0.05)]]),
        draw(g, t, S) {
          const po = { x: 2.0, y: -1.2, ax: 0, ay: 1, shadow: false };
          S.item(g, po);
          waterShimmer(g, polyOf('pool', Object.assign({ s: 1 }, po), POOL_WATER), t, S.fade);
          const xs = [[0, 0], [0.8, 0], [2.2, 3.4], [3.0, 6.2, E.o]];
          const ys = [[0, 0], [0.8, 0], [2.2, -0.3], [3.0, 1.3, E.o]];
          const x = K(t, xs), yy = K(t, ys);
          if (t < 2.55) { S.who(g, { x, y: yy + gait(t, xs, 0.03, 2.4) + (t > 2.2 ? hop(P(t, 2.2, 3.0), 0.5) : 0), gy: yy }); return; }
          const sink = E.io(P(t, 2.55, 3.1)) * 1.3;
          const wl = yy + (t > 3 ? Math.sin(t * 1.5) * 0.04 : 0);
          const o = { x, y: wl - sink + (t < 3 ? hop(P(t, 2.2, 3.0), 0.5) : 0), rot: t > 3 ? Math.sin(t * 1.2) * 0.02 : 0, shadow: false };
          underwater(g, wl, () => S.who(g, o), undefined, 0.2);
          ripples(g, x, wl, 1.5, t, 3, 0.6);
        },
        tick(S, t, dt) {
          if (t > 3.2 && (t % 2.4) < dt) { spray(S, 22); Snd.splash(0.6, 0.2); }
          if (t > 5 && (t % 4.8) < dt) FX.hearts(S.headX(), S.headY() + 0.6, 1.2, 4);
        },
        ev: [
          [2.9, S => { Snd.splash(2, 0.55); FX.splash(6.2, 1.3, 1.6, 40, { floor: 0.9 }); }],
          [3.6, S => { FX.hearts(S.headX(), S.headY() + 0.6, 1.4, 6); Snd.pao(); }],
        ],
      },
    },
    {
      item: 'pool', s: 6, role: 'big',
      play: {
        dur: 11.4, place: { x: 2.0, y: -6, ax: 0, ay: 1 },
        cam(t, S) {
          const a = fr(-5, 19, -1.5, 11, 0.05), wide = fr(-12, 80, -6, 45, 0.03);
          return camK(t, [[0, a], [3.5, a], [5.2, wide], [6.6, wide], [8.4, a], [10.2, a], [11.3, S.home]]);
        },
        draw(g, t, S) {
          const po = { x: 2.0, y: -6, ax: 0, ay: 1, shadow: false };
          S.item(g, po);
          waterShimmer(g, polyOf('pool', Object.assign({ s: 6 }, po), POOL_WATER), t, S.fade, 3);
          const xs = [[0, 0], [1.0, 0], [2.2, 1.6], [2.9, 4.5, E.o], [6.0, 24], [8.6, 4.5], [9.3, 1.6, E.o], [10.1, 1.6], [11.2, 0]];
          const ys = [[0, 0], [1.0, 0], [2.2, 3.0], [2.9, 5.5, E.o], [6.0, 16], [8.6, 5.5], [9.3, 3.0, E.o], [10.1, 3.0], [11.2, 0]];
          const x = K(t, xs), yy = K(t, ys);
          const face = t > 6.0 && t < 9.3 ? -1 : t > 10.1 && t < 11.2 ? -1 : 1;
          const inW = t > 2.6 && t < 9.0;
          const shake = t > 9.3 && t < 10.1 ? Math.sin(t * 40) * 0.06 : 0;
          if (!inW) {
            let y = yy + gait(t, xs, 0.03, 2.4);
            if (t > 2.2 && t < 2.6) y += hop(P(t, 2.2, 2.9), 1.2);
            if (t > 9.0 && t < 9.3) y += hop(P(t, 8.6, 9.3), 1.2);
            S.who(g, { x: x + shake, y, gy: yy, face });
          } else {
            const sink = t < 3.4 ? lerp(0.6, 2.45, E.io(P(t, 2.6, 3.4))) : t > 8.4 ? lerp(2.45, 0.6, P(t, 8.4, 9.0)) : 2.45;
            const wl = yy + Math.sin(t * 3) * 0.06;
            const o = { x, y: wl - sink + (t < 2.9 ? hop(P(t, 2.2, 2.9), 1.2) : 0), face, rot: Math.sin(t * 4) * 0.03, shadow: false };
            underwater(g, wl, () => S.who(g, o), undefined, 0.3);
            ripples(g, x, wl, 1.6, t, 3, 1);
            if (t > 4.4 && t < 7.8) spot(g, x, wl + 0.6, t, clamp(Math.min(P(t, 4.4, 4.9), 1 - P(t, 7.3, 7.8))));
          }
        },
        tick(S, t, dt) {
          if (t > 3.0 && t < 8.6 && Math.random() < dt * 6) FX.bubble(S.whoX() + rand(-1, 1), S.headY() - 0.3, 0.8);
        },
        ev: [
          [2.9, S => { Snd.splash(2.5, 0.6); FX.splash(4.5, 5.5, 2.2, 50, { floor: 3 }); }],
          [3.3, S => { FX.mark('!', S.headX(), S.headY() + 1.2, 0.6, 1.4); Snd.surprise(); Snd.bubbles(8); }],
          [4.2, S => { FX.mark('sweat', S.headX() - 0.4, S.headY() + 0.7, 0.4, 3); Snd.paddle(); }],
          [5.5, S => Snd.paddle()], [7.0, S => Snd.paddle()],
          [9.4, S => { Snd.shake(); for (let i = 0; i < 4; i++) FX.drops(S.whoX(), 4.6, 1.2, 12, rand(-2, 2), 1.5, { floor: 2.6 }); }],
          [10.0, S => { Snd.pao(); FX.mark('sweat', S.headX() - 0.3, S.headY() + 0.4, 0.3, 1.2); }],
        ],
      },
    },
  ],
};

// ====================================================================================
// 4. おんなのこ × アイス（小さい／ふつう／巨大）
// ====================================================================================
const MOUTH = [0.706, 0.155];
// たてにしたアイス（コーンが下）。lick: 上のクリームを何割なめたか
function cone(S, g, cx, cy, s, lick = 0, o = {}) {
  const crop = lick > 0 ? [lick * 0.45, 0, 1, 1] : null;
  drawItem(g, 'icecream', Object.assign({ x: cx, y: cy, s, ax: 0.5, ay: 0.5, rot: -Math.PI / 2 + (o.rot || 0), alpha: (o.alpha ?? 1) * S.fade, crop }));
}
// ソフトクリームのかたまり（頭にのる）
function creamBlob(g, x, y, r, a = 1) {
  if (a <= 0) return;
  g.save(); g.globalAlpha = a;
  const X = V.sx(x), Y = V.sy(y), R = r * V.ppm;
  for (let i = 0; i < 4; i++) {
    const w = R * (1 - i * 0.2), yy = Y - i * R * 0.42;
    const gr = g.createLinearGradient(0, yy - w * 0.4, 0, yy + w * 0.4);
    gr.addColorStop(0, '#fffdf4'); gr.addColorStop(1, '#efe3c6');
    g.fillStyle = gr; g.beginPath(); g.ellipse(X, yy, w, w * 0.42, 0, 0, TAU); g.fill();
  }
  g.fillStyle = '#fffdf4'; g.beginPath(); g.moveTo(X - R * 0.2, Y - R * 1.3); g.quadraticCurveTo(X + R * 0.1, Y - R * 1.9, X + R * 0.25, Y - R * 1.4); g.fill();
  g.restore();
}
export const GIRL = {
  id: 'girl-icecream', who: 'girl', wish: 'icecream', bg: 'park', view: [-0.55, 1.55, 1.62],
  cands: [
    {
      item: 'icecream', s: 0.22, role: 'small', cardRot: -Math.PI / 2,
      play: {
        dur: 4.0, place: { x: 0.12, y: 0.905, ax: 0.5, ay: 0.5, rot: -Math.PI / 2 },
        cam: (t, S) => { const c = fr(-0.2, 0.32, 0.62, 1.12); return camK(t, [[0, c], [3.2, c], [4.0, S.home]]); },
        draw(g, t, S) {
          const lean = K(t, [[0.4, 0], [0.7, 0.03], [1.3, 0.03], [1.6, -0.05], [1.9, 0]]);
          S.who(g, { x: 0, rot: lean, sy: t > 2.4 && t < 3.2 ? 1 - 0.02 * Math.sin((t - 2.4) * 12) : 1 });
          const gone = E.i(P(t, 1.6, 1.8));
          if (gone < 1) cone(S, g, 0.12 - 0.04 * P(t, 1.3, 1.6), 0.905 + Math.sin(t * 3) * 0.004, 0.22 * (1 - gone), gone);
        },
        ev: [
          [1.65, S => { Snd.slurp(); FX.sparkle(0.1, 0.92, 0.04, 6); }],
          [2.1, S => { FX.mark('?', S.headX() + 0.06, S.headY() + 0.16, 0.07, 1.5); Snd.oops(); }],
          [2.7, S => { FX.mark('growl', 0.06, 0.6, 0.06, 1.4); Snd.growl(); }],
        ],
      },
    },
    {
      item: 'icecream', s: 1, role: 'right', cardRot: -Math.PI / 2,
      play: {
        dur: 3.0, win: 2.3, place: { x: 0.155, y: 0.86, ax: 0.5, ay: 0.5, rot: -Math.PI / 2 },
        cam: (t, S) => camK(t, [[0, fr(-0.45, 0.62, -0.03, 1.25)]]),
        thumbCam: S => fr(-0.5, 0.65, -0.03, 1.2, 0.42, { l: 10, r: 10, t: 10, b: 10 }),
        draw(g, t, S) {
          const licks = [0.9, 1.7, 2.5];
          let lean = 0, lick = 0;
          const loopT = t > 3 ? (t - 3) % 2.2 : -1;
          for (const a of licks) { if (t > a - 0.25 && t < a + 0.25) lean = -0.05 * Math.sin(P(t, a - 0.25, a + 0.25) * Math.PI); if (t > a) lick += 0.09; }
          if (loopT >= 0) { if (loopT < 0.5) lean = -0.05 * Math.sin(loopT / 0.5 * Math.PI); lick = Math.min(0.6, lick + Math.floor((t - 3) / 2.2) * 0.04); }
          const bounce = t > 2.3 && t < 2.9 ? hop(P(t, 2.3, 2.9), 0.05) : 0;
          S.who(g, { x: 0, y: bounce, rot: lean });
          cone(S, g, 0.155 - lean * 0.6, 0.86 + bounce + Math.sin(t * 2.5) * 0.004, 1, lick);
        },
        tick(S, t, dt) {
          if (t > 3 && ((t - 3) % 2.2) < dt) Snd.slurp();
          if (t > 4 && (t % 4.4) < dt) FX.notes(S.headX() - 0.05, S.headY() + 0.15, 0.4, 2);
        },
        ev: [
          [0.9, S => Snd.slurp()], [1.7, S => Snd.slurp()], [2.5, S => Snd.slurp()],
          [2.3, S => { FX.hearts(S.headX(), S.headY() + 0.15, 0.45, 5); Snd.giggle(); }],
        ],
      },
    },
    {
      item: 'icecream', s: 14, role: 'big', cardRot: -Math.PI / 2,
      play: {
        dur: 5.6, place: { x: 0.85, y: 1.09, ax: 0.5, ay: 0.5, rot: -Math.PI / 2 },
        cam: (t, S) => camK(t, [[0, fr(-0.7, 1.9, -0.1, 2.75)], [4.6, fr(-0.7, 1.9, -0.1, 2.75)], [5.5, S.home]]),
        draw(g, t, S) {
          // とけたしずくの水たまり
          puddle(g, 0.7, 0.02, K(t, [[2.0, 0], [4.5, 0.9]]), S.fade, '250,244,225');
          cone(S, g, 0.85, 1.09, 14, 0, { rot: Math.sin(t * 1.3) * 0.004 });
          const xs = [[0, 0], [0.7, 0], [1.4, 0.22], [4.4, 0.22], [5.4, 0]];
          let x = K(t, xs), rot = 0;
          if (t > 1.5 && t < 1.9) rot = -0.05 * Math.sin(P(t, 1.5, 1.9) * Math.PI);
          let y = gait(t, xs, 0.012, 4);
          if (t > 3.15 && t < 3.55) y += hop(P(t, 3.15, 3.55), 0.08);
          if (t > 3.6 && t < 4.3) rot = Math.sin((t - 3.6) * 22) * 0.04;
          const face = t > 4.4 && t < 5.4 ? -1 : 1;
          S.who(g, { x, y, rot, face });
          // 落ちてくるクリーム
          const [hx, hy] = headOf('girl', S.last);
          const top = [hx - 0.03 * face, hy + 0.1];
          if (t > 2.6 && t < 3.15) { const p = E.i(P(t, 2.6, 3.15)); creamBlob(g, lerp(0.62, top[0], p), lerp(1.9, top[1], p), 0.09, S.fade); }
          if (t >= 3.15) creamBlob(g, top[0], top[1], 0.085, S.fade * (1 - P(t, 5.0, 5.4) * 0));
        },
        tick(S, t, dt) {
          if (t > 1.8 && t < 4.5 && Math.random() < dt * 6) FX.add({ k: 'drop', x: 0.85 + rand(-0.38, 0.38), y: 1.75, vx: 0, vy: -0.2, g: 9.8, r: rand(0.012, 0.025), life: 1.4, floor: 0, col: [255, 250, 235] });
        },
        ev: [
          [0.4, S => { FX.mark('!', S.headX(), S.headY() + 0.25, 0.1, 1.2); Snd.surprise(); }],
          [1.7, S => Snd.slurp()],
          [2.3, S => FX.sparkle(0.85, 1.85, 0.3, 6)],
          [3.15, S => { Snd.squish(0.4); FX.mark('!', S.headX() + 0.06, S.headY() + 0.3, 0.09, 1.2); }],
          [3.6, S => Snd.giggle()],
          [4.0, S => FX.mark('sweat', S.headX() - 0.05, S.headY() + 0.08, 0.05, 1.4)],
        ],
      },
    },
  ],
};
