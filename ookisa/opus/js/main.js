// おおきさくらべ M1「ちょうどいいを探せ」：進行・入力・毎フレームの描画
import { loadAll, SPR, ready, mkCanvas } from './assets.js';
import { V, frame, drawItem, dims, shadow, ptOf } from './view.js';
import { initBg, drawBg, vignette } from './bg.js';
import { FX } from './fx.js';
import { Snd } from './audio.js';
import { UI, drawCards, hitCard, cardItemRect, drawBubble, drawButtons, hitZukanBtn, hitNextBtn, ZB, layoutZukan, drawZukan, hitZukan, drawLoading, drawMini, star } from './ui.js';
import { Zukan } from './zukan.js';
import { SCENES } from './scenes.js';
import { life, headOf, cross } from './kit.js';
import { clamp, lerp, E, TAU, rng, hop } from './util.js';

const cv = document.getElementById('cv');
const g = cv.getContext('2d');
const Q = new URLSearchParams(location.search);

const app = {
  T: 0, loaded: 0, loading: true, sceneIdx: 0, sc: null,
  st: null, sticker: null, trans: 0, transTo: -1, dprCap: Math.min(2, window.devicePixelRatio || 1), dpr: 1,
  thumbs: {}, perf: { acc: 0, n: 0, slow: 0 }, errors: [],
};
window.app = app;
Zukan.load();
if (Q.has('reset')) Zukan.clear();

// ---------- 画面の大きさ ----------
function resize() {
  V.W = Math.max(320, window.innerWidth); V.H = Math.max(240, window.innerHeight);
  app.dpr = app.dprOver || app.dprCap;
  V.dpr = app.dpr;
  cv.width = Math.round(V.W * app.dpr); cv.height = Math.round(V.H * app.dpr);
  UI.layout();
  layoutZukan(SCENES.length);
  if (app.sc && app.st) V.jump(camFor(app.st, true));
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));
resize();

// ---------- 場面の文脈（演出のスクリプトが使う） ----------
const S = {
  sc: null, cand: null, it: null, s: 1, H: 1, itemW: 1, home: null, fade: 1, last: null,
  who(gg, o = {}) {
    const sc = this.sc;
    const L = o.still ? { sx: 1, sy: 1, rot: 0, blink: 0 } : life(sc.who, app.T, sc.seed || 0, o.lifeK ?? 1);
    const q = Object.assign({ face: 1, x: 0, y: 0 }, o);
    q.sx = (o.sx ?? 1) * L.sx; q.sy = (o.sy ?? 1) * L.sy; q.rot = (o.rot ?? 0) + L.rot;
    q.blink = Math.max(o.blink ?? 0, L.blink);
    q.s = o.s ?? 1;
    this.last = q;
    if (o.shadow !== false) {
      const gy = o.gy ?? 0, d = dims(sc.who, q.s);
      const up = Math.max(0, (q.y ?? 0) - gy);
      shadow(gg, q.x, gy, d.w * 0.85 / (1 + up / d.h * 2), 0.38 / (1 + up / d.h * 3));
    }
    drawItem(gg, sc.who, q);
  },
  item(gg, o = {}) {
    const q = Object.assign({ x: 0, y: 0 }, o);
    q.s = (o.s ?? 1) * this.s;
    q.alpha = (o.alpha ?? 1) * this.fade;
    if (o.shadow !== false && !o.rot) {
      const d = dims(this.it, q.s);
      shadow(gg, q.x + (0.5 - (q.ax ?? 0.5)) * d.w, o.gy ?? 0, d.w * 0.9, 0.3 * this.fade);
    }
    drawItem(gg, this.it, q);
  },
  headPt() { return this.last ? headOf(this.sc.who, this.last) : [0, this.H]; },
  headX() { return this.headPt()[0]; },
  headY() { return this.headPt()[1]; },
  whoX() { return this.last ? this.last.x : 0; },
  whoY() { return this.last ? this.last.y : 0; },
};

function homeCam(sc) {
  const [x0, x1, yT] = sc.view;
  const c = frame(x0, x1, sc.y0 ?? -yT * 0.06, yT, { ground: true });
  c.hz = sc.hz ?? 0.42;
  return c;
}
function playOf(st) { return st.cand >= 0 ? app.sc.cands[st.cand].play : null; }
function camFor(st, now) {
  const pl = playOf(st);
  if (pl && pl.cam && st.mode !== 'idle') {
    const t = st.mode === 'fly' ? 0 : st.mode === 'back' ? pl.dur : st.t;
    return pl.cam(t, S) || S.home;
  }
  return S.home;
}

// ---------- 場面の切りかえ ----------
function sceneAssets(sc) { return [sc.who, ...sc.cands.map(c => c.item)]; }
function setScene(i) {
  app.sceneIdx = (i + SCENES.length) % SCENES.length;
  const sc = app.sc = SCENES[app.sceneIdx];
  sc.seed = sc.seed ?? app.sceneIdx * 1.37;
  // カードの並び（場面ごとに決まった並べかた）
  const orders = [[1, 0, 2], [0, 2, 1], [2, 1, 0], [0, 1, 2], [2, 0, 1], [1, 2, 0]];
  app.st = { mode: 'idle', cand: -1, t: 0, fly: 0, bt: 0, order: sc.order || orders[app.sceneIdx % orders.length], out: -1, tried: new Set(), press: -1, won: false, bubble: 0, pokeT: -9 };
  S.sc = sc; S.cand = null; S.fade = 1; S.last = null;
  S.H = dims(sc.who).h;
  S.home = homeCam(sc);
  V.jump(S.home); V.hz = V.thz = S.home.hz;
  FX.clear();
  UI.nb.on = 0; UI.trayT = 1;
  S.last = Object.assign({ x: 0, y: 0, face: 1, s: 1 });
}
function goScene(i) {
  if (app.transTo >= 0) return;
  app.transTo = (i + SCENES.length) % SCENES.length; app.trans = 0.0001;
}

// ---------- 候補をえらぶ ----------
function pick(ci) {
  const st = app.st, sc = app.sc;
  if (!(st.mode === 'idle' || st.mode === 'happy')) return;
  const cand = sc.cands[ci];
  st.cand = ci; st.mode = 'fly'; st.fly = 0; st.t = 0; st.out = ci; st.tried.add(ci);
  st.lastT = 0;
  S.cand = cand; S.it = cand.item; S.s = cand.s ?? 1; S.fade = 1;
  S.itemW = dims(cand.item, S.s).w;
  FX.clear();
  UI.nb.on = 0;
  const slot = st.order.indexOf(ci);
  st.from = cardItemRect(sc, slot, ci);
  Snd.whoosh(0.22);
}
function placeOf(pl) { return typeof pl.place === 'function' ? pl.place(S) : pl.place; }

function celebrate() {
  const st = app.st, sc = app.sc;
  st.won = true;
  const isNew = Zukan.add(sc.id);
  delete app.thumbs[sc.id];
  const [hx, hy] = S.headPt();
  FX.confetti(hx, hy + S.H * 0.3, S.H * 0.9, 34);
  Snd.win();
  app.sticker = { t: 0, x0: V.sx(hx), y0: V.sy(hy) - 40, isNew };
}

// ---------- 毎フレームの更新 ----------
function update(dt) {
  app.T += dt;
  const st = app.st;
  UI.update(dt);
  ZB.open = lerp(ZB.open, ZB.target, 1 - Math.exp(-9 * dt));
  if (app.transTo >= 0) {
    app.trans += dt / 0.35;
    if (app.trans >= 1 && app.trans < 1.5) {
      if (sceneAssets(SCENES[app.transTo]).every(ready)) { setScene(app.transTo); app.trans = 1.5; }
      else app.trans = 1.0;
    }
    if (app.trans >= 2.5) { app.transTo = -1; app.trans = 0; }
  }
  if (!st) return;
  const sc = app.sc, pl = playOf(st);
  st.bubble = lerp(st.bubble, st.mode === 'idle' && ZB.open < 0.5 ? 1 : 0, 1 - Math.exp(-6 * dt));
  if (st.mode === 'fly') {
    st.fly += dt / 0.85;
    if (st.fly >= 1) {
      st.mode = 'play'; st.t = 0; st.lastT = 0; UI.trayT = 0;
      const d = dims(S.it, S.s);
      Snd.land(Math.max(d.w, d.h));
    }
  } else if (st.mode === 'play' || st.mode === 'happy') {
    const t0 = st.t; st.t += dt;
    for (const [at, fn] of pl.ev || []) if (cross(t0, st.t, at)) fn(S);
    if (pl.tick) pl.tick(S, st.t, dt);
    const winAt = pl.win ?? pl.dur;
    if (sc.cands[st.cand].role === 'right' && cross(t0, st.t, winAt)) celebrate();
    if (st.mode === 'play' && st.t >= pl.dur) {
      if (sc.cands[st.cand].role === 'right') { st.mode = 'happy'; UI.trayT = 1; }
      else { st.mode = 'back'; st.bt = 0; UI.trayT = 1; }
    }
  } else if (st.mode === 'back') {
    st.bt += dt;
    S.fade = clamp(1 - st.bt / 0.5);
    if (st.bt >= 0.55) { st.mode = st.won ? 'idle' : 'idle'; st.out = -1; st.cand = -1; S.fade = 1; }
  }
  if (st.mode === 'idle' && sc.idleTick) sc.idleTick(S, app.T, dt);
  if (st.mode === 'idle' && st.won) UI.nb.on = Math.min(1, UI.nb.on + dt * 3);
  if (st.mode === 'happy' && st.t > (pl.win ?? pl.dur) + 0.8) UI.nb.on = Math.min(1, UI.nb.on + dt * 3);
  if (st.press >= 0) { st.pressT = (st.pressT || 0) + dt; if (st.pressT > 0.15) { st.press = -1; st.pressT = 0; } }
  // カメラ
  const c = camFor(st);
  V.set(c); V.thz = c.hz ?? S.home.hz ?? 0.42;
  V.update(dt, c.k ?? (st.mode === 'idle' ? 3 : 3.2));
  V.hz = lerp(V.hz ?? V.thz, V.thz, 1 - Math.exp(-3.2 * dt));
  FX.update(dt);
  if (app.sticker) {
    app.sticker.t += dt;
    if (app.sticker.t > 1.1 && !app.sticker.hit) { app.sticker.hit = true; UI.zb.bump = 1; Snd.sticker(); }
    if (app.sticker.t > 1.4) app.sticker = null;
  }
}

// ---------- 描画 ----------
function drawScene(gg, st, T) {
  const sc = app.sc, pl = playOf(st);
  drawBg(gg, sc.bg, T);
  if (st.mode === 'play' || st.mode === 'happy' || st.mode === 'back') {
    pl.draw(gg, st.mode === 'back' ? pl.dur : st.t, S);
  } else {
    const pk = T - st.pokeT;
    const y = pk < 0.5 ? hop(pk / 0.5, S.H * 0.08) : 0;
    if (sc.idleWho) sc.idleWho(gg, T, S, y);
    else S.who(gg, { x: 0, y });
    if (sc.idleDraw) sc.idleDraw(gg, T, S);
  }
}
function render() {
  g.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  const st = app.st;
  if (app.loading || !st) { drawLoading(g, app.loaded, app.T); return; }
  drawScene(g, st, app.T);
  FX.draw(g, 0);
  vignette(g);
  // 思い浮かべ
  if (st.bubble > 0.01 && S.last) {
    const hp = headOf(app.sc.who, S.last);
    drawBubble(g, app.sc, [V.sx(hp[0]), V.sy(hp[1])], app.T, st.bubble);
  }
  drawCards(g, app.sc, st, app.T);
  // 飛んでいく候補
  if (st.mode === 'fly') {
    const pl = playOf(st), pc = placeOf(pl);
    const d = dims(S.it, S.s);
    const e = E.io(clamp(st.fly));
    const flip = pc.face ? (SPR[S.it].meta.face || 1) !== pc.face : !!pc.flip;
    if (pc.rot) {
      // 横だおしで置くもの：中心をあわせて回して飛ばす
      const [bx, by] = ptOf(S.it, Object.assign({ s: S.s }, pc), 0.5, 0.5);
      const x = lerp(st.from.cx, V.sx(bx), e), y = lerp(st.from.by - st.from.hpx / 2, V.sy(by), e) - hop(e, V.H * 0.18);
      const h = Math.exp(lerp(Math.log(st.from.hpx), Math.log(Math.max(1, d.w * V.ppm)), E.i(e)));
      drawMini(g, S.it, x, y, h * d.h / d.w, { flip, rot: -pc.rot, ax: 0.5, ay: 0.5 });
    } else {
      const [bx, by] = ptOf(S.it, Object.assign({ s: S.s }, pc), 0.5, 1);
      const x = lerp(st.from.cx, V.sx(bx), e), y = lerp(st.from.by, V.sy(by), e) - hop(e, V.H * 0.18);
      const h = Math.exp(lerp(Math.log(st.from.hpx), Math.log(Math.max(1, d.h * V.ppm)), E.i(e)));
      drawMini(g, S.it, x, y, h, { flip });
    }
  }
  drawButtons(g, st, app.T, SCENES.filter(s => Zukan.has(s.id)).length, SCENES.length);
  // シール（図鑑へ飛ぶ）
  if (app.sticker) {
    const k = E.io(clamp(app.sticker.t / 1.1));
    const x = lerp(app.sticker.x0, UI.zb.x, k), y = lerp(app.sticker.y0, UI.zb.y, k) - hop(k, 120 * UI.u);
    const r = (34 - 14 * k) * UI.u;
    g.save(); g.translate(x, y); g.rotate(app.T * 3);
    g.fillStyle = '#ffc93a'; g.strokeStyle = '#fff'; g.lineWidth = 4 * UI.u; star(g, r); g.stroke(); g.fill();
    g.restore();
  }
  drawZukan(g, SCENES, Zukan.got, app.thumbs, app.T);
  if (app.trans > 0) {
    const a = app.trans < 1 ? app.trans : app.trans < 1.5 ? 1 : clamp(2.5 - app.trans);
    g.fillStyle = `rgba(255,250,240,${a})`; g.fillRect(0, 0, V.W, V.H);
  }
}

// 図鑑の小さな絵：ちょうどいいの場面を、その時の様子で描く
function renderThumb(sc) {
  const ci = sc.cands.findIndex(c => c.role === 'right');
  const cand = sc.cands[ci], pl = cand.play;
  const save = { W: V.W, H: V.H, dpr: V.dpr, x: V.x, y: V.y, ppm: V.ppm, hz: V.hz, trayH: V.trayH, tx: V.tx, ty: V.ty, tppm: V.tppm };
  const sv = { sc: S.sc, cand: S.cand, it: S.it, s: S.s, H: S.H, itemW: S.itemW, home: S.home, fade: S.fade, last: S.last };
  const W = 480, H = 360;
  const c = mkCanvas(W, H), gg = c.getContext('2d');
  try {
    V.W = W; V.H = H; V.dpr = 1; V.trayH = 0;
    S.sc = sc; S.cand = cand; S.it = cand.item; S.s = cand.s ?? 1; S.H = dims(sc.who).h; S.fade = 1; S.itemW = dims(cand.item, S.s).w;
    const [x0, x1, yT] = sc.view;
    S.home = frame(x0, x1, -yT * 0.06, yT, { ground: true, l: 10, r: 10, t: 10, b: 20 }); S.home.hz = sc.hz ?? 0.42;
    const tt = pl.snap ?? (pl.win ?? pl.dur) + 0.6;
    const cam = (pl.thumbCam && pl.thumbCam(S)) || (pl.cam && pl.cam(tt, S)) || S.home;
    V.x = cam.x; V.y = cam.y; V.ppm = cam.ppm; V.hz = cam.hz ?? S.home.hz;
    drawBg(gg, sc.bg, 3);
    pl.draw(gg, tt, S);
  } catch (e) { app.errors.push(String(e)); }
  Object.assign(V, save);
  Object.assign(S, sv);
  return c;
}
function openZukan() {
  for (const sc of SCENES) if (Zukan.has(sc.id) && !app.thumbs[sc.id] && sceneAssets(sc).every(ready)) app.thumbs[sc.id] = renderThumb(sc);
  ZB.target = 1;
  Snd.pop(1.2);
}

// ---------- 入力 ----------
function pt(ev) { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * V.W / r.width, y: (ev.clientY - r.top) * V.H / r.height }; }
cv.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  Snd.unlock();
  const p = pt(ev);
  tap(p.x, p.y);
}, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

function tap(x, y) {
  if (app.loading || !app.st || app.transTo >= 0) return;
  const st = app.st;
  if (ZB.target > 0.5) {
    const h = hitZukan(x, y);
    if (h === 'close' || h === 'bg') { ZB.target = 0; Snd.pop(0.9); }
    else if (typeof h === 'number') { ZB.target = 0; Snd.tap(); if (h !== app.sceneIdx) goScene(h); }
    return;
  }
  if (hitZukanBtn(x, y)) { openZukan(); return; }
  if (hitNextBtn(x, y)) { Snd.tap(); goScene(app.sceneIdx + 1); return; }
  const ci = hitCard(x, y);
  if (ci >= 0) {
    if (st.mode === 'idle' || st.mode === 'happy') { st.press = ci; st.pressT = 0; Snd.tap(); pick(st.order[ci]); }
    return;
  }
  // 依頼者をつつく：ぴょん
  if (st.mode === 'idle' && S.last) {
    const [hx, hy] = headOf(app.sc.who, S.last);
    const d = Math.hypot(x - V.sx(hx), y - V.sy(hy + -S.H * 0.3));
    if (d < Math.max(120, S.H * V.ppm * 0.7)) { st.pokeT = app.T; Snd.boing(1.3); }
  }
}

// ---------- ループ ----------
let last = performance.now();
function frameLoop(now) {
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  try {
    update(dt);
    render();
  } catch (e) { app.errors.push(String(e && e.stack || e)); console.error(e); }
  // 重いときは解像度を少し下げる
  const P = app.perf;
  P.acc += dt; P.n++;
  if (P.acc > 2) {
    const avg = P.acc / P.n;
    if (avg > 0.024 && app.dpr > 1) { app.dprOver = Math.max(1, app.dpr - 0.25); resize(); }
    P.acc = 0; P.n = 0;
  }
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);

// ---------- 読みこみ ----------
async function boot() {
  initBg();
  const startIdx = Q.has('s') ? (+Q.get('s') || 0) : 0;
  const first = [...new Set(['fuji', ...sceneAssets(SCENES[startIdx])])];
  await loadAll(first, p => { app.loaded = p; }, () => {
    setScene(startIdx);
    app.loading = false;
    document.title = 'ready';
  });
  app.allLoaded = true;
  document.title = 'ready:all';
}
boot().catch(e => { app.errors.push(String(e)); console.error(e); });

// ---------- 確認用（tools/check.mjs から使う） ----------
app.go = i => { setScene(i); };
app.pick = ci => pick(ci);
app.ff = (sec, step = 1 / 30) => { for (let k = 0; k < sec / step; k++) update(step); };
app.renderNow = () => render();
// 1コマずつ（更新＋描画）進める。描画中のエラーも拾う
app.step = (sec, step = 1 / 30) => { for (let k = 0; k < sec / step; k++) { try { update(step); render(); } catch (e) { app.errors.push(String(e && e.stack || e)); return; } } };
app.who = () => { if (!S.last) return null; const [x, y] = ptOf(app.sc.who, S.last, 0.5, 1); return { x, y, face: S.last.face, rot: S.last.rot }; };
app.state = () => ({ scene: app.sc.id, mode: app.st.mode, t: app.st.t, won: app.st.won, zukan: [...Zukan.got] });
app.openZukan = openZukan;
app.closeZukan = () => { ZB.target = 0; ZB.open = 0; };
app.scenes = SCENES;
app.tapAt = (x, y) => tap(x, y);
app.UI = UI; app.ZB = ZB; app.V = V;
