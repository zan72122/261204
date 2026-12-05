// 場面 9〜12：きょうりゅう × プリン、ねこ × たかいところ、くじら × ボール、おとこのひと × くるま
import { K, gait, underwater, ripples, drawItem, ptOf, V, clamp, lerp, E, TAU, polyOf, camK, fr, spot } from './kit.js';
import { dims } from './view.js';
import { FX, rand } from './fx.js';
import { Snd } from './audio.js';
import { P, hop, wob } from './util.js';

const shiftCam = (c, dx, dy = 0, k) => Object.assign({}, c, { x: c.x + dx, y: c.y + dy }, k ? { k } : {});
// 乗り物の x0..x1 の床 yCut より下は描かない
function hideBelow(g, x0, x1, yCut, draw) {
  g.save(); g.beginPath();
  g.rect(-10, -10, V.W + 20, V.H + 20);
  g.rect(V.sx(x0), V.sy(yCut), (x1 - x0) * V.ppm, V.H + 20);
  g.clip('evenodd'); draw(); g.restore();
}

// ====================================================================================
// 9. きょうりゅう × プリン（ほんとう／大きい／山のよう）
// ====================================================================================
const DP = 0.47;                       // 後ろ足（外わく基準）を中心に体をまげる
const DPX = (DP - 0.5) * 10.83;
const MOUTH_D = [0.97, 0.24];
// θ>0 で前にかがむ（頭が下がる）
const dino = (th, dx = 0, o = {}) => Object.assign({ x: DPX + dx, y: 0, ax: DP, ay: 1, rot: -th }, o);
function chew(t) { return t > 0 ? 1 + 0.02 * Math.abs(Math.sin(t * 9)) : 1; }
// かじったあと：プリンの中身（体の形の内側だけ）を見せる
const PUD_BODY = [[0.27, 0.02], [0.74, 0.02], [0.8, 0.74], [0.215, 0.74]];
function bites(g, o, holes, a = 1) {
  if (!holes.length) return;
  const sp = dims('pudding', o.s);
  g.save(); g.globalAlpha = a; g.beginPath();
  PUD_BODY.forEach(([u, v], i) => { const [x, y] = ptOf('pudding', o, u, v); i ? g.lineTo(V.sx(x), V.sy(y)) : g.moveTo(V.sx(x), V.sy(y)); });
  g.closePath(); g.clip();
  for (const [u, v, r] of holes) {
    const [x, y] = ptOf('pudding', o, u, v), R = r * sp.w * V.ppm, X = V.sx(x), Y = V.sy(y);
    const gr = g.createRadialGradient(X - R * 0.2, Y - R * 0.2, R * 0.1, X, Y, R);
    gr.addColorStop(0, '#fbeab8'); gr.addColorStop(0.8, '#f2d690'); gr.addColorStop(1, '#d9b066');
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
  }
  g.restore();
}
export const DINO = {
  id: 'dino-pudding', who: 'dino', wish: 'eat', bg: 'prehistoric', view: [-6.2, 7.8, 7.4],
  cands: [
    {
      item: 'pudding', role: 'small',
      play: {
        dur: 4.8, place: { x: 6.55, y: 0 },
        cam: (t, S) => { const c = fr(-6.2, 8.6, -0.3, 7.4); return camK(t, [[0, c]]); },
        draw(g, t, S) {
          const th = K(t, [[0.5, 0], [1.0, 0.15], [1.3, 0.15], [1.65, 0.65, E.i], [1.9, 0.65], [2.4, 0, E.io], [3.0, 0], [3.4, 0.25], [3.9, 0.25], [4.4, 0]]);
          const gone = t > 1.7;
          if (!gone) S.item(g, { x: 6.55, y: 0 });
          S.who(g, dino(th, 0, { sy: t > 2.4 && t < 2.9 ? chew(t) : 1 }));
          if (t > 0.4 && t < 1.7) spot(g, 6.55, 0.05, t, clamp(Math.min(P(t, 0.4, 0.7), 1 - P(t, 1.4, 1.7))));
        },
        ev: [
          [0.9, S => { FX.mark('!', S.headX(), S.headY() + 0.9, 0.5, 1); }],
          [1.7, S => { Snd.munch(); FX.sparkle(6.55, 0.1, 0.3, 6); }],
          [2.6, S => { FX.mark('?', S.headX(), S.headY() + 1.0, 0.6, 1.6); Snd.oops(); }],
          [3.3, S => { FX.mark('growl', S.whoX() + 1.2, 2.4, 0.5, 1.5); Snd.growl(); }],
          [4.0, S => FX.mark('sweat', S.headX() - 0.3, S.headY() + 0.4, 0.3, 1.2)],
        ],
      },
    },
    {
      item: 'pudding', s: 40, role: 'right',
      play: {
        dur: 4.6, win: 3.9, place: { x: 7.7, y: 0 },
        cam: (t, S) => camK(t, [[0, fr(-6.2, 11.4, -0.3, 7.2)]]),
        draw(g, t, S) {
          const BITES = [[1.0, 0.25, [0.247, 0.19, 0.075]], [2.0, 0.18, [0.22, 0.07, 0.08]], [3.0, 0.33, [0.279, 0.34, 0.08]]];
          let th = 0, holes = [], jig = 0;
          for (const [a, b, h] of BITES) {
            if (t > a - 0.35 && t < a + 0.45) th = t < a ? lerp(0, b, E.i(P(t, a - 0.35, a))) : lerp(b, 0, E.io(P(t, a, a + 0.45)));
            if (t > a) { holes.push(h); jig = wob(t - a, 2.5, 3); }
          }
          // ちょうどよくなってからも、もぐもぐ
          if (t > 4.6) { const u = (t - 4.6) % 3.2; if (u < 0.7) th = 0.12 * Math.sin(u / 0.7 * Math.PI); }
          const po = { x: 7.7, y: 0, holes, sx: 1 + jig * 0.04, sy: 1 - jig * 0.05 };
          S.item(g, po);
          bites(g, Object.assign({ s: 40 }, po), holes, S.fade);
          S.who(g, dino(th, 0, { sy: chew(t > 1.1 ? t : 0) }));
        },
        tick(S, t, dt) {
          if (t > 4.6 && ((t - 4.6) % 3.2) < dt) { Snd.munch(); }
          if (t > 5 && (t % 3.6) < dt) FX.hearts(S.headX(), S.headY() + 0.8, 1.2, 3);
        },
        ev: [
          [1.0, S => { Snd.munch(); Snd.jelly(); }], [2.0, S => { Snd.munch(); Snd.jelly(); }], [3.0, S => { Snd.munch(); Snd.jelly(); }],
          [3.9, S => { FX.hearts(S.headX(), S.headY() + 0.8, 1.4, 6); Snd.roar(); }],
        ],
      },
    },
    {
      item: 'pudding', s: 250, role: 'big',
      play: {
        dur: 8.4, place: { x: 17.6, y: -0.21 * 21.65 * 0 },
        cam(t, S) {
          const base = fr(-7, 13, -0.3, 8.2), wide = fr(-8, 44, -1, 24);
          return camK(t, [[0, base], [0.4, wide], [1.8, wide], [2.6, base], [7.0, base], [8.3, S.home]]);
        },
        draw(g, t, S) {
          const BOT = 0.73; // 皿を切って、プリンだけを地面に
          const jig = t > 3.2 ? wob(t - 3.2, 1.1, 0.9) : 0;
          const holes = t > 3.2 ? [[0.225, 0.68, 0.012]] : [];
          const po = { x: 17.6, y: -(1 - BOT) * dims('pudding', 250).h * (1 - jig * 0.06), crop: [0, 0, 1, BOT], sx: 1 + jig * 0.05, sy: 1 - jig * 0.06, holes, shadow: false };
          S.item(g, po);
          bites(g, Object.assign({ s: 250 }, po), holes, S.fade);
          let x = 0, th = 0, y = 0;
          if (t < 2.0) th = -0.12 * E.o(P(t, 0.6, 1.0));
          else if (t < 2.9) { const xs = [[2.0, 0], [2.9, 0.6]]; x = K(t, xs); y = gait(t, xs, 0.05, 1.4); th = -0.12 * (1 - P(t, 2.0, 2.4)); }
          else if (t < 3.25) { const p = P(t, 2.9, 3.2); x = 0.6 + 0.3 * E.i(p); th = 0.06 * E.i(p); }
          else if (t < 3.95) { const p = P(t, 3.25, 3.95); x = lerp(0.9, -2.6, E.o(p)); th = lerp(0.06, -0.5, E.o(p)); y = hop(p, 1.4); }
          else if (t < 5.4) { x = -2.6; th = -0.5 + wob(t - 3.95, 2, 4) * 0.06; }
          else if (t < 6.0) { x = -2.6; th = lerp(-0.5, 0, E.io(P(t, 5.4, 6.0))); }
          else { const xs = [[6.2, -2.6], [7.8, 0]]; x = K(t, xs); y = gait(t, xs, 0.05, 1.4); }
          S.who(g, dino(th, x, { y }));
          if (t > 0.4 && t < 1.9) spot(g, S.headX() - 1.5, S.headY() - 1.2, t, clamp(Math.min(P(t, 0.4, 0.7), 1 - P(t, 1.6, 1.9))));
        },
        ev: [
          [0.9, S => { FX.mark('!', S.headX(), S.headY() + 1.1, 0.7, 1.4); Snd.surprise(); }],
          [3.2, S => { Snd.jelly(); Snd.boing(0.5); }],
          [3.95, S => { Snd.thud(3, 0.5); FX.dust(-3, 0.05, 2.5, 14); }],
          [4.1, S => FX.mark('stars', S.headX(), S.headY() + 0.9, 0.6, 1.8)],
          [4.8, S => { FX.mark('?', S.headX(), S.headY() + 1.0, 0.6, 1.4); Snd.oops(); }],
        ],
      },
    },
  ],
};

// ====================================================================================
// 10. ねこ × たかいところ（つみき／くるまの屋根／おうちの屋根）
// ====================================================================================
export const CAT_HIGH = {
  id: 'cat-high', who: 'cat', wish: 'high', bg: 'town', view: [-0.5, 1.25, 0.8],
  cands: [
    {
      item: 'block', role: 'small',
      play: {
        dur: 5.2, place: { x: 0.45, y: 0 },
        cam: (t, S) => { const c = fr(-0.45, 1.15, -0.03, 0.72); return camK(t, [[0, c], [4.6, c], [5.2, S.home]]); },
        draw(g, t, S) {
          // つみき：たおれる（右下のかどを中心に）
          const bw = dims('block').w;
          const tip = t > 2.55 ? -Math.PI / 2 * E.i(P(t, 2.55, 2.85)) + (t > 2.85 ? wob(t - 2.85, 3, 6) * 0.1 : 0) : (t > 1.6 ? Math.sin((t - 1.6) * 14) * 0.08 * P(t, 1.6, 2.5) : 0);
          S.item(g, { x: 0.45 + bw / 2, y: 0, ax: 1, ay: 1, rot: tip, shadow: Math.abs(tip) < 0.3 });
          let x, y = 0, rot = 0, sx = 1, face = 1;
          if (t < 1.0) { const xs = [[0, 0], [0.3, 0], [1.0, 0.2]]; x = K(t, xs); y = gait(t, xs, 0.008, 4); }
          else if (t < 1.25) { x = 0.2; }
          else if (t < 1.6) { const p = P(t, 1.25, 1.6); x = lerp(0.2, 0.45, E.io(p)); y = lerp(0, 0.05, p) + hop(p, 0.12); sx = lerp(1, 0.86, p); }
          else if (t < 2.55) { x = 0.45 + Math.sin((t - 1.6) * 14) * 0.012 * P(t, 1.6, 2.5); y = 0.05; sx = 0.86; rot = Math.sin((t - 1.6) * 14) * 0.08 * P(t, 1.6, 2.5); }
          else if (t < 2.95) { const p = P(t, 2.55, 2.95); x = lerp(0.45, 0.78, E.o(p)); y = lerp(0.05, 0, p) + hop(p, 0.12); sx = lerp(0.86, 1, p); }
          else if (t < 3.8) { x = 0.78; }
          else { const xs = [[3.8, 0.78], [5.0, 0]]; x = K(t, xs); y = gait(t, xs, 0.008, 4); face = t < 5.0 ? -1 : 1; }
          S.who(g, { x, y, rot, sx, face });
        },
        ev: [
          [1.6, S => Snd.wood(1.6)],
          [2.0, S => FX.mark('sweat', S.headX(), S.headY() + 0.08, 0.04, 1.2)],
          [2.6, S => { Snd.meow(); FX.mark('!', S.headX(), S.headY() + 0.12, 0.06, 1); }],
          [2.85, S => { Snd.wood(1.3); }],
          [3.2, S => { FX.mark('?', S.headX(), S.headY() + 0.12, 0.07, 1.4); Snd.oops(); }],
        ],
      },
    },
    {
      item: 'car', role: 'right',
      play: {
        dur: 3.4, win: 2.8, place: { x: 2.75, y: 0 },
        cam: (t, S) => { const a = fr(-0.6, 5.2, -0.1, 2.6), b = fr(1.1, 4.9, -0.05, 2.45); return camK(t, [[0, a], [2.1, a], [3.2, b]]); },
        draw(g, t, S) {
          S.item(g, { x: 2.75, y: 0 });
          let x, y = 0, rot = 0, sx = 1, sy = 1, gy = 0;
          if (t < 1.2) { const xs = [[0, 0], [0.3, 0], [1.2, 0.4]]; x = K(t, xs); y = gait(t, xs, 0.008, 4); }
          else if (t < 1.5) { x = 0.4; sy = 1 - 0.12 * Math.sin(P(t, 1.2, 1.5) * Math.PI); }
          else if (t < 2.1) { const p = P(t, 1.5, 2.1); x = lerp(0.4, 3.0, E.io(p)); y = lerp(0, 1.655, p) + hop(p, 0.7); rot = 0.35 * Math.sin(p * Math.PI) * (1 - p); gy = p > 0.5 ? 1.655 : 0; }
          else { x = 3.0; y = 1.655; gy = 1.655; const k = E.io(P(t, 2.3, 2.7)); sy = lerp(1, 0.86, k); sx = lerp(1, 1.05, k); }
          S.who(g, { x, y, rot, sx, sy, gy, blink: t > 3.4 ? 0.7 + 0.3 * Math.sin(t) : 0 });
        },
        tick(S, t, dt) {
          if (t > 3.4 && ((t - 3.4) % 3.4) < dt) Snd.purr();
          if (t > 3.8 && (t % 4) < dt) FX.hearts(S.headX(), S.headY() + 0.08, 0.25, 3);
          if (t > 2.8 && Math.random() < dt * 1.5) FX.sparkle(3.0 + rand(-0.4, 0.4), 2.1, 0.2, 1);
        },
        ev: [
          [2.1, S => { Snd.pop(1.2, 0.2); FX.dust(3.0, 1.66, 0.2, 5); }],
          [2.8, S => { FX.hearts(S.headX(), S.headY() + 0.08, 0.3, 6); Snd.purr(); }],
        ],
      },
    },
    {
      item: 'house', role: 'big',
      play: {
        dur: 7.0, place: { x: 5.0, y: 0 },
        cam(t, S) {
          const near = fr(-0.7, 3.4, -0.1, 2.6), tall = fr(-1.2, 10.5, -0.2, 8.0);
          return camK(t, [[0, near], [1.2, near], [2.2, tall], [2.9, tall], [3.6, near], [6.2, near], [7.0, S.home]]);
        },
        draw(g, t, S) {
          S.item(g, { x: 5.0, y: 0 });
          const WALL = 0.9;
          let x, y = 0, rot = 0, sy = 1, face = 1;
          if (t < 1.0) { const xs = [[0, 0], [0.3, 0], [1.0, 0.25]]; x = K(t, xs); y = gait(t, xs, 0.008, 4); }
          else if (t < 3.3) { x = 0.25; rot = 0.3 * E.o(P(t, 1.0, 1.4)) * (1 - E.io(P(t, 2.9, 3.2))); }
          else if (t < 3.6) { x = 0.25; sy = 1 - 0.14 * Math.sin(P(t, 3.3, 3.6) * Math.PI); }
          else if (t < 4.0) { const p = P(t, 3.6, 4.0); x = lerp(0.25, WALL - 0.15, E.o(p)); y = lerp(0, 1.25, E.o(p)); rot = Math.PI / 2 * E.o(p); }
          else if (t < 5.0) { const p = P(t, 4.0, 5.0); x = WALL - 0.15 + Math.sin(t * 40) * 0.004; y = lerp(1.25, 0.3, E.i(p)); rot = Math.PI / 2; }
          else if (t < 5.3) { const p = P(t, 5.0, 5.3); x = lerp(WALL - 0.15, 0.3, p); y = lerp(0.3, 0, E.i(p)); rot = lerp(Math.PI / 2, 0, E.o(p)); }
          else if (t < 5.7) { x = 0.3; }
          else { const xs = [[5.7, 0.3], [6.8, 0]]; x = K(t, xs); y = gait(t, xs, 0.008, 4); face = t < 6.8 ? -1 : 1; }
          S.who(g, { x, y, rot, sy, face, shadow: y < 0.5 });
        },
        tick(S, t, dt) { if (t > 4.0 && t < 5.0 && Math.random() < dt * 14) FX.dust(0.5, S.whoY() + 0.1, 0.06, 1, 0); },
        ev: [
          [1.2, S => { FX.mark('!', S.headX(), S.headY() + 0.12, 0.07, 1.2); Snd.meow(); }],
          [2.3, S => FX.mark('?', 0.5, 7.4, 0.5, 1.2)],
          [3.6, S => Snd.whoosh(0.15)],
          [4.0, S => { Snd.climb(); setTimeout(() => Snd.climb(), 500); }],
          [5.3, S => { Snd.land(0.3); FX.dust(0.3, 0, 0.2, 6); }],
          [5.35, S => FX.mark('stars', S.headX(), S.headY() + 0.1, 0.07, 1.4)],
          [5.9, S => FX.mark('sweat', S.headX() - 0.04, S.headY() + 0.06, 0.04, 1.2)],
        ],
      },
    },
  ],
};

// ====================================================================================
// 11. くじら × しおふき（ボール：小さすぎ／ちょうど／大きすぎ）
// ====================================================================================
const WY = -4.3;               // くじらの位置（海の中）
const HOLE = [0.199, 0.055];   // しおふき穴（外わく基準・右向きにしたとき）
const whaleAt = (S, g, o) => underwater(g, 0, () => S.who(g, Object.assign({ shadow: false }, o)), undefined, 0.22);
const holePt = o => ptOf('whale', Object.assign({ face: 1 }, o), HOLE[0], HOLE[1]);
// しおふきの水の柱
function column(g, x, y0, y1, w, a = 1, t = 0) {
  if (y1 <= y0 || a <= 0) return;
  g.save(); g.globalAlpha = a;
  const X = V.sx(x), Y0 = V.sy(y0), Y1 = V.sy(y1), W = w * V.ppm;
  const gr = g.createLinearGradient(0, Y1, 0, Y0);
  gr.addColorStop(0, 'rgba(235,248,255,0.65)'); gr.addColorStop(1, 'rgba(210,236,252,0.9)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(X - W * 0.35, Y0);
  for (let i = 0; i <= 8; i++) { const k = i / 8, yy = lerp(Y0, Y1, k); g.lineTo(X - W * (0.35 + 0.25 * k) + Math.sin(t * 20 + i) * W * 0.05, yy); }
  for (let i = 8; i >= 0; i--) { const k = i / 8, yy = lerp(Y0, Y1, k); g.lineTo(X + W * (0.35 + 0.25 * k) + Math.sin(t * 17 + i * 2) * W * 0.05, yy); }
  g.closePath(); g.fill();
  g.restore();
}
function spoutDrops(x, y, k, n = 4) {
  for (let i = 0; i < n; i++) FX.add({ k: 'drop', x: x + rand(-0.2, 0.2), y, vx: rand(-2.2, 2.2) * k, vy: rand(8, 13) * k, g: 9.8, r: rand(0.07, 0.14), life: 2.2, floor: -0.2 });
}
export const WHALE = {
  id: 'whale-ball', who: 'whale', wish: 'spout', bg: 'sea', view: [-13.5, 14, 8.4], y0: -3.2,
  idleWho(g, T, S, y) { whaleAt(S, g, { x: 0, y: WY + y + Math.sin(T * 0.8) * 0.12 }); },
  idleTick(S, T, dt) { if (T % 6 < dt) { const [hx, hy] = holePt({ x: 0, y: WY }); spoutDrops(hx, hy, 0.8, 26); Snd.spout(); } },
  cands: [
    {
      item: 'ball', role: 'small',
      play: {
        dur: 6, place: S => { const [hx, hy] = holePt({ x: 0, y: WY }); return { x: hx, y: hy - 0.05 }; },
        draw(g, t, S) {
          const wy = WY + Math.sin(t * 0.8) * 0.12 - (t > 0.5 && t < 1.0 ? 0.15 * Math.sin(P(t, 0.5, 1.0) * Math.PI) : 0);
          whaleAt(S, g, { x: 0, y: wy });
          const [hx, hy] = holePt({ x: 0, y: wy });
          let bx = hx, by = hy - 0.05;
          if (t > 1.0) { const u = t - 1.0; bx = hx + 1.6 * u; by = hy - 0.05 + 18 * u - 4.9 * u * u; }
          if (t < 4.7) S.item(g, { x: bx, y: by, rot: t > 1 ? -(t - 1) * 6 : 0, shadow: false });
          if (t > 1.0 && t < 1.8) column(g, hx, hy, hy + 6 * Math.sin(P(t, 1.0, 1.8) * Math.PI), 0.9, 1, t);
        },
        tick(S, t, dt) { if (t > 1.0 && t < 1.7 && Math.random() < dt * 30) { const [hx, hy] = holePt({ x: 0, y: WY }); spoutDrops(hx, hy, 1, 3); } },
        ev: [
          [1.0, S => { Snd.spout(); Snd.pop(1.6, 0.25); }],
          [2.0, S => FX.mark('!', S.headX(), S.headY() + 2.2, 0.8, 1.2)],
          [4.7, S => { const [hx] = holePt({ x: 0, y: WY }); FX.splash(hx + 1.6 * 3.7, 0, 0.6, 14); Snd.bloop(0.8); }],
          [5.1, S => { FX.mark('?', S.headX(), S.headY() + 2.2, 0.9, 1.4); Snd.oops(); }],
        ],
      },
    },
    {
      item: 'ball', s: 18, role: 'right',
      play: {
        dur: 3.0, win: 2.4, place: S => { const [hx, hy] = holePt({ x: 0, y: WY }); return { x: hx, y: hy - 0.1 }; },
        cam: (t, S) => camK(t, [[0, fr(-13.5, 14, -3.2, 12.5)]]),
        draw(g, t, S) {
          const wy = WY + Math.sin(t * 0.8) * 0.12;
          whaleAt(S, g, { x: 0, y: wy });
          const [hx, hy] = holePt({ x: 0, y: wy });
          const lift = K(t, [[0.8, 0], [1.6, 5.0, E.ob]]) + (t > 1.6 ? Math.sin(t * 2.2) * 0.25 : 0);
          if (t > 0.75) column(g, hx, hy, hy + lift + 0.3, 1.2 + lift * 0.1, S.fade, t);
          S.item(g, { x: hx + (t > 1.6 ? Math.sin(t * 1.3) * 0.15 : 0), y: hy - 0.1 + lift, rot: t > 0.8 ? (t - 0.8) * 1.2 : 0, ax: 0.5, ay: 1, shadow: false });
        },
        tick(S, t, dt) {
          if (t > 0.8 && Math.random() < dt * 22) { const [hx, hy] = holePt({ x: 0, y: WY }); const lift = Math.min(5, (t - 0.8) * 6); FX.drops(hx, hy + lift, 1.2, 1, rand(-2.5, 2.5), 1.5, { floor: -0.3 }); }
          if (t > 3.2 && (t % 3) < dt) FX.notes(S.headX() + 1, S.headY() + 2.4, 1.4, 2);
          if (t > 3.6 && (t % 4.4) < dt) FX.hearts(S.headX(), S.headY() + 2.4, 1.6, 3);
          if (t > 0.8 && ((t - 0.8) % 2.6) < dt) Snd.spout();
        },
        ev: [
          [2.4, S => { FX.hearts(S.headX(), S.headY() + 2.4, 1.8, 6); Snd.whee(); }],
        ],
      },
    },
    {
      item: 'ball', s: 160, role: 'big',
      play: {
        dur: 6.4, place: S => { const [hx, hy] = holePt({ x: 0, y: WY }); return { x: hx, y: hy - 0.1 }; },
        cam(t, S) { const w = fr(-28, 44, -12, 44); return camK(t, [[0, w], [5.2, w], [6.3, S.home]]); },
        draw(g, t, S) {
          const sink = K(t, [[0.2, 0], [1.0, 5.5, E.o], [2.6, 5.5], [3.6, 0, E.io]]);
          const wy = WY - sink + Math.sin(t * 0.8) * 0.12;
          whaleAt(S, g, { x: 0, y: wy });
          const [hx0, hy0] = holePt({ x: 0, y: WY });
          const roll = K(t, [[2.0, 0], [4.6, 34, E.i]]);
          const bo = { x: hx0 + roll, y: K(t, [[0.2, hy0 - 0.1], [1.0, -12, E.o], [5, -12]]) + Math.sin(t * 1.2) * 0.3, rot: -roll / 20, ax: 0.5, ay: 1, shadow: false };
          underwater(g, 0, () => S.item(g, bo), undefined, 0.25);
          if (t > 1.6 && t < 2.2) { const [hx, hy] = holePt({ x: 0, y: wy }); spot(g, hx, Math.max(hy, 0.2), t, 1 - P(t, 2.0, 2.2)); }
        },
        tick(S, t, dt) {
          if (t > 1.6 && t < 2.2 && Math.random() < dt * 12) FX.bubble(S.whoX() + 7, 0.1, 1.2);
          if (t > 3.8 && t < 4.4 && Math.random() < dt * 14) { const [hx, hy] = holePt({ x: 0, y: WY }); spoutDrops(hx, hy, 0.35, 1); }
        },
        ev: [
          [0.6, S => { Snd.splash(3, 0.6); FX.splash(7, 0, 4, 40, { floor: -1 }); Snd.thud(3, 0.4); }],
          [1.7, S => Snd.bubbles(8)],
          [2.2, S => { FX.mark('!', 0, 3, 2.4, 1.2); }],
          [3.9, S => { Snd.pfft(0.3); }],
          [4.4, S => { FX.mark('?', S.headX(), S.headY() + 3.5, 2.0, 1.6); Snd.oops(); }],
        ],
      },
    },
  ],
};

// ====================================================================================
// 12. おとこのひと × くるま（おもちゃ／ふつう／とても大きい）
// ====================================================================================
const CAR_WIN = [[0.33, 0.33], [0.4, 0.1], [0.59, 0.1], [0.59, 0.33]];
const CAR_WIN2 = [[0.62, 0.1], [0.8, 0.1], [0.84, 0.3], [0.62, 0.33]];
function driveD(t) { return t < 2.9 ? 0 : t < 4.5 ? 1.25 * (t - 2.9) ** 2 : 3.2 + 4 * (t - 4.5); }
export const MAN_CAR = {
  id: 'man-car', who: 'man', wish: 'drive', bg: 'street', view: [-1.3, 3.0, 2.7],
  cands: [
    {
      item: 'car', s: 0.13, role: 'small',
      play: {
        dur: 4.6, place: { x: 0.6, y: 0, face: 1 },
        cam: (t, S) => { const c = fr(-1.3, 4.0, -0.1, 2.5); return camK(t, [[0, c], [4.0, c], [4.6, S.home]]); },
        draw(g, t, S) {
          const cx = K(t, [[1.35, 0.6], [2.4, 3.4, E.o]]);
          S.item(g, { x: cx, y: t > 1.35 && t < 2.4 ? Math.abs(Math.sin(t * 30)) * 0.01 : 0, face: 1 });
          let x, y = 0, rot = 0, face = 1;
          if (t < 1.0) { const xs = [[0, 0], [0.3, 0], [1.0, 0.3]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); }
          else if (t < 1.35) { const p = P(t, 1.0, 1.35); x = lerp(0.3, 0.6, p); y = lerp(0, 0.2, E.o(p)) + hop(p, 0.06); }
          else if (t < 1.8) { const p = P(t, 1.35, 1.8); x = lerp(0.6, 0.25, p); y = lerp(0.2, 0.05, E.i(p)); rot = Math.PI / 2 * E.i(p); }
          else if (t < 2.8) { x = 0.25; y = 0.05; rot = Math.PI / 2 + wob(t - 1.8, 3, 5) * 0.05; }
          else if (t < 3.3) { x = 0.25; rot = lerp(Math.PI / 2, 0, E.io(P(t, 2.8, 3.3))); y = 0.05 * (1 - P(t, 2.8, 3.3)); }
          else { const xs = [[3.4, 0.25], [4.3, 0]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); face = t < 4.3 ? -1 : 1; }
          S.who(g, { x, y, rot, face, blink: t > 1.8 && t < 2.5 ? 1 : 0 });
        },
        ev: [
          [1.35, S => { Snd.whoosh(0.2); Snd.surprise(); }],
          [1.8, S => { Snd.thud(0.8, 0.4); FX.dust(0.1, 0.02, 0.4, 8); }],
          [1.9, S => FX.mark('stars', S.headX() - 0.1, S.headY() + 0.15, 0.12, 1.5)],
          [2.4, S => Snd.wood(1.4)],
          [3.0, S => { FX.mark('?', S.headX(), S.headY() + 0.25, 0.13, 1.3); Snd.oops(); }],
        ],
      },
    },
    {
      item: 'car', role: 'right',
      play: {
        dur: 4.4, win: 3.6, place: { x: 2.4, y: 0, face: 1 },
        cam: (t, S) => shiftCam(fr(-1.3, 5.4, -0.1, 2.7), driveD(t), 0, t > 2.9 ? 14 : 0),
        draw(g, t, S) {
          const D = driveD(t), CX = 2.4 + D;
          const bob = t > 2.9 ? Math.abs(Math.sin(t * 11)) * 0.012 : 0;
          const inK = E.io(P(t, 1.3, 1.9));
          const seat = { x: 2.41 + D, y: -0.17 + bob + (t > 2.9 ? Math.sin(t * 5) * 0.01 : 0) };
          // 外を歩く（乗る前）
          if (inK < 1) {
            const xs = [[0, 0], [0.3, 0], [1.3, 1.75]];
            const x = t < 1.3 ? K(t, xs) : lerp(1.75, seat.x, inK);
            const y = t < 1.3 ? gait(t, xs, 0.02, 3.2) : lerp(0, seat.y, inK);
            S.who(g, { x, y, alpha: 1 - inK });
          }
          const sit = Object.assign({ shadow: false, alpha: inK }, seat);
          if (inK > 0) hideBelow(g, CX - 2.2, CX + 2.2, 0.45, () => S.who(g, sit));
          const Ms = Object.assign({}, S.last);
          const co = { x: CX, y: bob, face: 1 };
          S.item(g, co);
          if (inK > 0) {
            g.save(); g.beginPath();
            for (const pts of [CAR_WIN, CAR_WIN2]) polyOf('car', Object.assign({ s: 1 }, co), pts).forEach(([x, y], i) => i ? g.lineTo(V.sx(x), V.sy(y)) : g.moveTo(V.sx(x), V.sy(y)));
            g.clip();
            drawItem(g, 'man', Object.assign({}, Ms, { alpha: 0.62 * inK * S.fade }));
            g.restore();
          }
        },
        tick(S, t, dt) {
          if (t > 2.9 && Math.random() < dt * 5) FX.smoke(2.4 + driveD(t) - 2.25, 0.25, 0.15, 1, 0.1, [170, 170, 170]);
          if (t > 4.2 && (t % 2.6) < dt) FX.notes(S.headX() + 0.2, S.headY() + 0.4, 0.5, 2);
          if (t > 5 && (t % 5) < dt) Snd.engine(1.2, 0.05);
        },
        ev: [
          [1.9, S => Snd.wood(0.8)],
          [2.3, S => Snd.engine(1.2, 0.08)],
          [2.6, S => Snd.honk()],
          [3.6, S => { FX.hearts(S.headX(), S.headY() + 0.4, 0.5, 6); Snd.whee(); }],
        ],
      },
    },
    {
      item: 'car', s: 3.2, role: 'big',
      play: {
        dur: 9.6, place: { x: 6.0, y: 0 },
        cam: (t, S) => { const c = fr(-1.6, 14, -0.2, 6.2); return camK(t, [[0, c], [8.6, c], [9.5, S.home]]); },
        draw(g, t, S) {
          const honk = t > 5.2 && t < 5.7;
          S.item(g, { x: 6.0, y: honk ? Math.abs(Math.sin(t * 50)) * 0.03 : 0 });
          let x, y = 0, rot = 0, face = 1;
          if (t < 2.6) { const xs = [[0, 0], [0.3, 0], [2.6, 5.9]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); }
          else if (t < 5.3) {
            x = 5.9; rot = 0.1 * E.o(P(t, 2.6, 2.9));
            for (const [a, b, h] of [[3.2, 3.7, 0.35], [3.9, 4.45, 0.45]]) if (t > a && t < b) y = hop(P(t, a, b), h);
          } else if (t < 6.0) { const p = P(t, 5.3, 5.7); x = lerp(5.9, 5.3, E.o(p)); y = hop(p, 0.35); rot = lerp(0.1, Math.PI / 2, E.o(P(t, 5.45, 5.75))); }
          else if (t < 6.8) { x = 5.3; rot = lerp(Math.PI / 2, 0, E.io(P(t, 6.3, 6.8))); }
          else { const xs = [[7.0, 5.3], [9.3, 0]]; x = K(t, xs); y = gait(t, xs, 0.02, 3.2); face = t < 9.3 ? -1 : 1; }
          S.who(g, { x, y, rot, face });
        },
        ev: [
          [2.8, S => { FX.mark('!', S.headX(), S.headY() + 0.3, 0.16, 1.2); Snd.surprise(); }],
          [3.25, S => Snd.pop(0.8, 0.15)], [3.95, S => Snd.pop(0.9, 0.15)],
          [4.6, S => { FX.mark('sweat', S.headX() - 0.05, S.headY() + 0.08, 0.07, 1.4); }],
          [5.2, S => { Snd.honk(); setTimeout(() => Snd.honk(), 160); FX.mark('echo', 1.6, 1.6, 0.4, 1.2); }],
          [5.75, S => { Snd.thud(0.8, 0.4); FX.dust(5.0, 0.02, 0.5, 8); }],
          [5.9, S => FX.mark('stars', S.headX() - 0.1, S.headY() + 0.15, 0.13, 1.4)],
          [6.9, S => { FX.mark('?', S.headX(), S.headY() + 0.25, 0.14, 1.3); Snd.oops(); }],
        ],
      },
    },
  ],
};
