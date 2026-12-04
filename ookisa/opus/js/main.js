// おおきさくらべ：はじまり・入力・場面の切りかえ・毎フレームの描画
import { ITEMS, BY_ID } from './catalog.js';
import { loadAll, FX as AFX } from './assets.js';
import { buildTextures, TEX } from './textures.js';
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { FX } from './fx.js';
import { Snd } from './audio.js';
import { Show, autoMode, ratioIn } from './show.js';

const cv = document.getElementById('cv');
const Q = new URLSearchParams(location.search);
const app = {
  W: 0, H: 0, dpr: 1, dprMax: Math.min(2, window.devicePixelRatio || 1),
  R: new Renderer(cv), ui: new UI(), fx: new FX(),
  state: 'loading', load: 0, show: null, t: 0, flash: 0,
  first: null, demoDone: false, history: [], idle: 0,
};
window.app = app;

// ---------- 画面の大きさ ----------
function resize() {
  app.W = Math.max(320, window.innerWidth); app.H = Math.max(240, window.innerHeight);
  const d = app.dprOverride || app.dprMax;
  app.dpr = d;
  app.R.resize(app.W, app.H, d);
  app.ui.layout(app.W, app.H);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));
resize();

// ---------- 読みこみ ----------
async function boot() {
  buildTextures(); AFX.grain = TEX.grain;
  await loadAll(p => { app.load = p; });
  app.state = 'title';
  // はじめの場面：とうきょうタワーと おとこのひと（高さ）
  const s = Q.get('s'), b = Q.get('b');
  if (s && b) {
    startShow(s, b, Q.get('m') || autoMode(BY_ID[s], BY_ID[b], 1), { seed: +(Q.get('seed') || 0) || undefined, set: Q.get('set') || undefined, wait: !Q.has('go') });
  } else {
    startShow('man', 'tower', 'h', { demo: true, seed: 20261204, wait: true, force: { light: '黄金時間帯', camera: '広角', real: 'シネマティックリアル' }, set: 'street' });
  }
  if (Q.has('go')) begin();
  if (Q.has('t')) fastForward(+Q.get('t'));
  if (Q.has('real')) { fastForward(app.show.sch.T + 1); app.starTap(); fastForward(+Q.get('real')); }
  if (Q.has('tray')) { app.ui.trayTarget = app.ui.trayOpen = 1; }
  document.title = 'ready';
}
boot();

function startShow(a, b, mode, opts = {}) {
  const sh = new Show(app, a, b, mode, opts);
  app.show = sh;
  if (opts.wait) { sh.waiting = true; if (sh.items[0]) { sh.items[0].hidden = false; sh.items[0].pop = -1; } }
  const c = app.R.cam;
  Object.assign(c, sh.cam);
  applyEye(sh, 1);
  app.ui.mode = mode;
  app.ui.modesOn = !opts.demo;
  app.ui.star.show = !opts.wait || true;
  app.ui.star.on = true;
  app.flash = opts.demo ? 0 : 0.7;
  app.history.push({ a, b, mode, words: sh.style.words, set: sh.style.set });
  if (app.history.length > 40) app.history.shift();
  return sh;
}
function applyEye(sh, k) {
  const c = app.R.cam, e = sh.eye;
  c.eyeK += (e.eyeK - c.eyeK) * k;
  c.persp += (e.persp - c.persp) * k;
  c.eyeAbs = e.eyeAbs; c.eyeMin = e.eyeMin;
}

// はじめのタップ（音を出せるようにする）
function begin() {
  Snd.unlock();
  if (app.state === 'title') {
    app.state = 'play';
    app.show.waiting = false;
    if (app.show.items[0]) app.show.items[0].hidden = true;
    app.ui.star.spin = 6;
    Snd.chime(true);
  }
}

// ---------- 入力 ----------
function pt(ev) { const r = cv.getBoundingClientRect(); return { x: (ev.clientX - r.left) * app.W / r.width, y: (ev.clientY - r.top) * app.H / r.height }; }
cv.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  const p = pt(ev);
  app.idle = 0;
  if (app.state === 'loading') return;
  if (app.state === 'title') { begin(); return; }
  Snd.unlock();
  tap(p.x, p.y);
}, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('gesturestart', e => e.preventDefault());

function tap(x, y) {
  const ui = app.ui, sh = app.show;
  // たな
  if (ui.trayOpen > 0.6) {
    const id = ui.hitTray(x, y);
    if (id) { pick(id); return; }
    if (y > ui.H - ui.trayH * ui.trayOpen) return;
    // たなの外をさわったら閉じる（何も選んでいないとき）
    if (!ui.sel.length && sh) { ui.trayTarget = 0; return; }
  }
  if (ui.hitStar(x, y)) { starTap(); return; }
  const m = ui.hitMode(x, y);
  if (m) { modeTap(m); return; }
  if (ui.hitHandle(x, y)) { openTray(); return; }
  // 場面の中の品物をつつく
  if (sh) poke(x, y);
}
function openTray() {
  const ui = app.ui;
  ui.trayTarget = 1; ui.handle.hint = 0; ui.sel = [];
  Snd.wood(1.2);
}
function pick(id) {
  const ui = app.ui;
  ui.bump[id] = 1;
  if (id === 'dice') { dice(); return; }
  const it = BY_ID[id];
  if (ui.sel.length >= 2) ui.sel = [];
  ui.sel.push(id);
  Snd.pop(1 + ui.sel.length * 0.15);
  Snd.say(it.name, { rate: 1.05, pitch: 1.2, interrupt: true });
  if (ui.sel.length === 2) {
    const [a, b] = ui.sel;
    setTimeout(() => {
      ui.trayTarget = 0;
      startShow(a, b, autoMode(BY_ID[a], BY_ID[b], Math.random() * 1000 | 0));
      setTimeout(() => { ui.sel = []; }, 400);
    }, 650);
  }
}
// おまかせ：ふたつを選ぶ（いたずらな組み合わせが出やすい）
const FUN = [['ant', 'fuji'], ['cup', 'pool'], ['man', 'tower'], ['apple', 'elephant'], ['balloon', 'whale'], ['pudding', 'dino'],
  ['cat', 'bus'], ['icecream', 'house'], ['girl', 'giraffe'], ['teddy', 'rocket'], ['block', 'dome'], ['bucket', 'bathtub'],
  ['dog', 'shinkansen'], ['ball', 'car'], ['futon', 'elephant'], ['car', 'whale'], ['ant', 'apple'], ['pudding', 'futon']];
function dice() {
  const ui = app.ui;
  let a, b;
  if (Math.random() < 0.45) { [a, b] = FUN[Math.floor(Math.random() * FUN.length)]; if (Math.random() < 0.5) [a, b] = [b, a]; }
  else {
    do { a = ITEMS[Math.floor(Math.random() * ITEMS.length)].id; b = ITEMS[Math.floor(Math.random() * ITEMS.length)].id; }
    while (a === b || ratioIn(BY_ID[a], BY_ID[b], 'h') < 1.5);
  }
  Snd.boing(1.2);
  ui.sel = [a];
  ui.bump[a] = 1;
  Snd.say(BY_ID[a].name, { interrupt: true });
  setTimeout(() => { ui.sel = [a, b]; ui.bump[b] = 1; Snd.pop(1.3); Snd.say(BY_ID[b].name); }, 600);
  setTimeout(() => {
    ui.trayTarget = 0;
    startShow(a, b, autoMode(BY_ID[a], BY_ID[b], Math.random() * 1000 | 0));
    setTimeout(() => { ui.sel = []; }, 400);
  }, 1300);
}
function starTap() {
  const sh = app.show, ui = app.ui;
  if (!sh) return;
  ui.star.spin = 5;
  if (sh.phase === 'hold') {
    if (sh.goReal()) { ui.star.on = false; ui.star.hint = 0; Snd.chime(false); }
  } else if (sh.phase === 'real' || sh.phase === 'after') {
    if (sh.goMagic()) { ui.star.on = true; }
  } else if (sh.phase === 'build') {
    // 数えている途中：一気に最後まで
    sh.skipBuild && sh.skipBuild();
  }
}
function modeTap(m) {
  const sh = app.show, ui = app.ui;
  if (!sh) return;
  Snd.bloop(1 + ['h', 'w', 'a', 'v'].indexOf(m) * 0.12);
  if (m === sh.mode && sh.phase !== 'real' && sh.phase !== 'after') return;
  startShow(sh.first.id, sh.second.id, m);
}
function poke(x, y) {
  const sh = app.show;
  if (sh.real && sh.real.poke && sh.real.poke(x, y)) return;
  sh.poke && sh.poke(x, y);
}

// テスト用：時間を早送り
function fastForward(sec) {
  const n = Math.round(sec * 30);
  if (app.state === 'title') { app.state = 'play'; app.show.waiting = false; if (app.show.items[0]) app.show.items[0].hidden = true; }
  for (let i = 0; i < n; i++) step(1 / 30);
}
app.fastForward = fastForward;
app.startShow = startShow;
app.starTap = starTap;
app.renderNow = () => render();

// ---------- 毎フレーム ----------
function step(dt) {
  app.t += dt;
  const ui = app.ui, sh = app.show;
  ui.update(dt);
  app.flash = Math.max(0, app.flash - dt * 2.2);
  if (sh) {
    if (!sh.waiting) sh.update(dt);
    else sh.camGoal = sh.camAt(0);
    app.fx.update(dt);
    // カメラ
    const c = app.R.cam, gl = sh.camGoal;
    if (gl) {
      const rate = sh.phase === 'build' ? 7 : (sh.camRate || 2.6);
      const a = 1 - Math.exp(-dt * rate);
      c.s = Math.exp(Math.log(c.s) + (Math.log(gl.s) - Math.log(c.s)) * a);
      c.cx += (gl.cx - c.cx) * a; c.cy += (gl.cy - c.cy) * a;
      applyEye(sh, a);
    }
    const p = sh.style.params;
    if (p.cam.shake) {
      const t = app.t, k = p.cam.shake * 3;
      c.sx = (Math.sin(t * 1.7) + Math.sin(t * 3.1 + 1) * 0.5) * k;
      c.sy = (Math.sin(t * 2.3 + 2) + Math.sin(t * 4.1) * 0.4) * k;
    } else { c.sx = 0; c.sy = 0; }
    if (sh.shake) { c.sx += (Math.random() - 0.5) * sh.shake; c.sy += (Math.random() - 0.5) * sh.shake; }
    // 星と たなのつまみ
    ui.star.show = true;
    ui.star.hint = (sh.phase === 'hold' && sh.phaseT > 1.5) ? Math.min(1, (sh.phaseT - 1.5) / 2) : (app.state === 'title' ? 1 : 0);
    if (sh.phase === 'build' || sh.phase === 'hold' || sh.phase === 'rewind') ui.star.on = true;
    // デモの流れ：星を押さなくても現実へ
    if (sh.demo && sh.phase === 'hold' && sh.phaseT > 6 && !sh.realDone) { sh.goReal(); ui.star.on = false; Snd.chime(false); }
    if (sh.demo && sh.phase === 'after' && sh.phaseT > 3 && !app.demoDone) {
      app.demoDone = true; ui.modesOn = true; ui.handle.show = true; openTray();
    }
    if (sh.phase === 'real') sh.realDone = true;
    ui.handle.hint = (!sh.demo && sh.phase === 'after' && sh.phaseT > 6 && ui.trayOpen < 0.1) ? 1 : 0;
  }
}

let last = performance.now(), slowT = 0, fastT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  // 重いときは解像度を下げる
  if (app.state === 'play') {
    if (dt > 0.034) { slowT += dt; fastT = 0; } else if (dt < 0.019) { fastT += dt; slowT = 0; }
    if (slowT > 1.2 && app.dpr > 1) { app.dprOverride = Math.max(1, app.dpr - 0.25); resize(); slowT = 0; }
    if (fastT > 6 && app.dpr < app.dprMax) { app.dprOverride = Math.min(app.dprMax, app.dpr + 0.25); resize(); fastT = 0; }
  }
  if (app.state === 'loading') { drawLoading(); return; }
  const sh = app.show;
  const slow = sh ? sh.style.params.anim.slow || 1 : 1;
  step(dt / slow);
  render();
}
requestAnimationFrame(loop);

function render() {
  const R = app.R, g = R.g, sh = app.show;
  const p = sh.style.params;
  // コマ撮り風：絵を間引く
  if (p.anim.stepFps && !app.ffwd) {
    const k = Math.floor(app.t * p.anim.stepFps);
    if (k === app.lastStep && sh.phase !== 'build') { drawUI(); return; }
    app.lastStep = k;
  }
  R.frame(sh.scene(), app.t);
  drawUI();
}
function drawUI() {
  const R = app.R, g = R.g;
  g.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  if (app.flash > 0) { g.fillStyle = `rgba(255,252,240,${app.flash * 0.7})`; g.fillRect(0, 0, app.W, app.H); }
  if (app.state === 'title') {
    // 星をまんなかに大きく
    const st = app.ui.star;
    st.x = app.W / 2; st.y = app.H * 0.42;
    app.ui.starR = Math.min(90, app.H * 0.09);
    g.fillStyle = 'rgba(10,14,22,0.25)'; g.fillRect(0, 0, app.W, app.H);
    app.ui.drawStar(g);
    return;
  }
  const ui = app.ui;
  ui.star.x = app.W / 2; ui.star.y = Math.max(58, app.H * 0.07); ui.starR = Math.min(46, app.H * 0.048);
  ui.draw(g, app.dpr);
}
function drawLoading() {
  const R = app.R, g = R.g, W = app.W, H = app.H;
  g.setTransform(app.dpr, 0, 0, app.dpr, 0, 0);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#1c2430'); gr.addColorStop(1, '#0c0f14');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // 星がだんだん光でみたされる
  const cx = W / 2, cy = H * 0.45, r = Math.min(90, H * 0.09);
  const path = () => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.46 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); };
  g.lineJoin = 'round';
  path(); g.fillStyle = '#2a3242'; g.fill();
  g.save(); path(); g.clip();
  const y = cy + r - app.load * r * 2;
  const fg = g.createLinearGradient(0, cy - r, 0, cy + r);
  fg.addColorStop(0, '#fff6c0'); fg.addColorStop(1, '#e09a10');
  g.fillStyle = fg; g.fillRect(cx - r, y, r * 2, cy + r - y);
  g.restore();
  path(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.stroke();
}
