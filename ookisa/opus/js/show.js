// ひとつの「くらべっこ」：並べ方（4観点）・数え上げ・カメラ・現実への切りかえ
import { BY_ID, sizeOf, sayNumber } from './catalog.js';
import { litSprite, pickMip, rgb, mkCanvas, ctx2 } from './assets.js';
import { chooseStyle, spriteLight } from './style.js';
import { Snd, KANA } from './audio.js';
import { Real } from './real.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOutBack = t => { const c = 1.9; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };

export function ratioIn(a, b, m) { const x = sizeOf(a, m), y = sizeOf(b, m); return Math.max(x, y) / Math.min(x, y); }

// 観点のおまかせ選び
export function autoMode(first, second, seed) {
  let best = 'h', bs = -1e9;
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 233280 + 12345) % 1000003; return s / 1000003; };
  for (const m of ['h', 'w', 'a', 'v']) {
    const r = ratioIn(first, second, m);
    let sc = 0;
    if (first.pref === m) sc += 2.2;
    if (second.pref === m) sc += 1.1;
    if (r < 1.25) sc -= 3;
    if (r > 1e7) sc -= 1.2;
    if (m === 'v' && (first.mat === 'liquid' || second.mat === 'liquid')) sc += 1.2;
    if (m === 'a' && (first.flatTop || second.flatTop || first.id === 'futon' || second.id === 'futon')) sc += 0.8;
    if (m === 'h' && (first.kind === 'person' || second.kind === 'person')) sc += 0.6;
    sc += rnd() * 1.6;
    if (sc > bs) { bs = sc; best = m; }
  }
  return best;
}

export class Show {
  constructor(app, firstId, secondId, mode, opts = {}) {
    this.app = app;
    const A = BY_ID[firstId], Bb = BY_ID[secondId];
    this.first = A; this.second = Bb;
    this.mode = mode;
    this.same = A.id === Bb.id;
    const sa = sizeOf(A, mode), sb = sizeOf(Bb, mode);
    if (sa <= sb) { this.S = A; this.B = Bb; this.actor = 'S'; } else { this.S = Bb; this.B = A; this.actor = 'B'; }
    if (this.same) this.actor = 'both';
    this.r = Math.max(sa, sb) / Math.min(sa, sb);
    this.nearSame = this.r < 1.12;
    this.seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e6);
    this.demo = !!opts.demo;
    this.style = chooseStyle(this.S, this.B, mode, this.seed, opts.force);
    if (opts.set) this.style.set = opts.set;
    const R = app.R;
    R.setStyle(this.style);
    this.LS = spriteLight(this.style, this.S);
    this.LB = spriteLight(this.style, this.B);
    R.style.L = this.LS;
    this.litS = litSprite(this.S, this.LS);
    this.litB = litSprite(this.B, this.LB);
    this.ents = [];
    this.t = 0; this.phase = 'build'; this.phaseT = 0;
    this.fx = app.fx; this.fx.clear();
    this.cam = { cx: 0, cy: 1, s: 100 };
    this.lastCount = 0; this.sndT = 0;
    this.lineA = 0;
    this.layout();
    this.setupEye();
    // はじめのカメラ
    const c0 = this.camAt(0);
    this.cam = c0;
    if (this.style.params.tex.powder || this.style.words.light === '体積光') {
      const f = this.final;
      this.fx.motes((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, f.x1 - f.x0, f.y1 - f.y0, 50);
    }
    if (this.style.set === 'underwater') {
      const f = this.final;
      for (let i = 0; i < 6; i++) this.fx.bubbles(f.x0 + Math.random() * (f.x1 - f.x0), 0, 0, (f.y1 - f.y0) * 0.1, 3);
    }
  }

  // ---------- 並べ方 ----------
  layout() {
    const S = this.S, B = this.B, m = this.mode;
    this.bEnt = { it: B, x: 0, y: B.vis.h / 2, z: 0, lit: this.litB, order: 0, role: 'B', flip: false };
    this.bEnt.home = { x: 0, y: B.vis.h / 2, z: 0, rot: 0 };
    this.ents.push(this.bEnt);
    this.items = [];
    this.lod = null;
    if (this.nearSame) return this.layoutSame();
    if (m === 'h') this.layoutH();
    else if (m === 'w') this.layoutW();
    else if (m === 'a') this.layoutA();
    else this.layoutV();
  }
  mkItem(x, y, z, i) {
    const e = { it: this.S, x, y, z, lit: this.litS, order: 10 + i, role: 'S', idx: i, hidden: true, pop: -1, home: { x, y, z, rot: 0 } };
    this.items.push(e); this.ents.push(e);
    return e;
  }
  sched(n) {
    // 数えるペース：はじめはゆっくり（声で数える）、あとは一気に
    const N = Math.max(1, Math.ceil(n - 0.03));
    const t0 = 0.6;
    if (N <= 10) {
      const per = N <= 4 ? 0.7 : 0.55;
      return { N, T: t0 + N * per, count: t => clamp((t - t0) / per + 1, 0, N), slowN: N };
    }
    const slowN = 5, per = 0.5, ts = t0 + slowN * per;
    const T2 = Math.min(8.5, 1.8 + 1.8 * Math.log10(n / slowN));
    const L = Math.log1p(N - slowN);
    return { N, T: ts + T2, slowN, count: t => t < ts ? clamp((t - t0) / per + 1, 0, slowN) : clamp(slowN + Math.expm1(Math.pow((t - ts) / T2, 0.85) * L), 0, N) };
  }
  layoutSame() {
    const S = this.S, B = this.B;
    const gap = Math.max(S.vis.w, B.vis.w) * 0.12;
    const x = -B.vis.w / 2 - gap - S.vis.w / 2;
    const e = this.mkItem(x, S.vis.h / 2, 0, 0);
    e.flip = S.face === 1 && S.mat === 'living' ? false : false;
    this.bEnt.flip = B.mat === 'living' && B.face === 1;
    this.sch = { N: 1, T: 1.4, slowN: 1, count: t => clamp((t - 0.6) / 0.5 + 1, 0, 1) };
    this.n = 1;
    this.final = { x0: x - S.vis.w / 2, x1: B.vis.w / 2, y0: 0, y1: Math.max(S.vis.h, B.vis.h) };
    this.place = 'same';
  }
  layoutH() {
    const S = this.S, B = this.B;
    const n = B.vis.uh / S.vis.uh;
    this.n = n;
    this.sch = this.sched(n);
    const N = this.sch.N;
    const gap = Math.max(S.vis.w * 0.25, B.vis.w * 0.03);
    this.colX = -B.vis.w / 2 - gap - S.vis.w / 2;
    if (N <= 240) {
      for (let i = 0; i < N; i++) this.mkItem(this.colX, i * S.vis.uh + S.vis.h / 2, 0, i);
    } else {
      this.lod = { type: 'column', it: S, x: this.colX, y0: 0, n: 0, z: 0, lit: this.litS, order: 10, role: 'S' };
      this.ents.push(this.lod);
    }
    const top = Math.max(B.vis.h, N * S.vis.uh - (S.vis.uh - S.vis.h) * 0);
    this.final = { x0: this.colX - S.vis.w * 0.8, x1: B.vis.w / 2, y0: 0, y1: Math.max(top, n * S.vis.uh) };
    // B のいちばん高い所
    const tp = B.spr.top; let k = 0;
    for (let i = 0; i < tp.length; i++) if (tp[i] > tp[k]) k = i;
    this.peakX = -B.vis.w / 2 + (k + 0.5) / tp.length * B.vis.w;
    this.place = 'col';
  }
  topAt(x) {
    // B の上の輪郭（世界座標の x での高さ）
    const B = this.B, tp = B.spr.top, n = tp.length;
    const u = (x - (this.bEnt.home.x - B.vis.w / 2)) / B.vis.w;
    if (u < 0 || u > 1) return 0;
    return tp[Math.min(n - 1, Math.floor(u * n))] * B.vis.h;
  }
  layoutW() {
    const S = this.S, B = this.B;
    const n = B.vis.w / S.vis.w;
    this.n = n;
    this.sch = this.sched(n);
    const N = this.sch.N;
    const tp = B.spr.top;
    const maxT = Math.max(...tp);
    let flat = 0; for (const v of tp) if (v > maxT * 0.62) flat++;
    flat /= tp.length;
    const container = B.container;
    let onTop = (flat > 0.42 || container) && N <= 260 && !B.tall && B.id !== 'tower' && B.id !== 'rocket' && B.kind !== 'person';
    if (B.id === 'fuji' || B.id === 'dome') onTop = N <= 260;
    this.place = onTop ? 'top' : 'ground';
    const x0 = -B.vis.w / 2;
    if (N <= 260) {
      for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) * S.vis.w;
        let yb = 0;
        if (onTop) {
          if (container) yb = B.vis.uh * 0.93;
          else {
            const lo = -B.vis.w / 2 + B.vis.w * 0.01, hi = B.vis.w / 2 - B.vis.w * 0.01;
            for (let f = -0.4; f <= 0.4; f += 0.2) yb = Math.max(yb, this.topAt(clamp(x + f * S.vis.w, lo, hi)));
            yb *= 0.985;
          }
        }
        const e = this.mkItem(x, yb + S.vis.h / 2, 0, i);
        e.base = yb;
      }
    } else {
      this.lod = { type: 'row', it: S, x0, y: 0, n: 0, z: 0, lit: this.litS, order: 10, role: 'S' };
      this.ents.push(this.lod);
    }
    let yTop = B.vis.h;
    if (onTop) for (const e of this.items) yTop = Math.max(yTop, e.y + S.vis.h / 2);
    this.final = { x0: x0 - S.vis.w * 0.5, x1: B.vis.w / 2 + S.vis.w * 0.5, y0: 0, y1: yTop };
  }
  layoutA() {
    const S = this.S, B = this.B;
    const nx = B.vis.w / S.vis.w, nz = B.d / S.d;
    this.n = nx * nz;
    const Nx = Math.max(1, Math.ceil(nx - 0.03)), Nz = Math.max(1, Math.ceil(nz - 0.03));
    this.grid = { Nx, Nz };
    this.sch = this.sched(this.n);
    this.lift = B.vis.h * 0.3 + S.vis.h * 1.6;
    this.bEnt.home.y = B.vis.h / 2 + this.lift;
    const x0 = -B.vis.w / 2, z0 = -B.d / 2;
    this.foot = { x0, x1: B.vis.w / 2, z0, z1: B.d / 2 };
    if (Nx * Nz <= 420) {
      let i = 0;
      // 奥の列から
      for (let j = Nz - 1; j >= 0; j--) for (let k = 0; k < Nx; k++) {
        const e = this.mkItem(x0 + (k + 0.5) * S.vis.w, S.vis.h / 2, z0 + (j + 0.5) * S.d, i++);
        e.order = 10 + (Nz - j);
      }
    } else {
      const rows = Math.min(Nz, 140);
      this.rows = [];
      for (let r = 0; r < rows; r++) {
        const j = rows === Nz ? (Nz - 1 - r) : Math.round((Nz - 1) * (1 - r / (rows - 1)));
        const e = { type: 'row', it: S, x0, y: 0, n: 0, nMax: nx, z: z0 + (j + 0.5) * S.d, lit: this.litS, order: 10 + r, role: 'S', hidden: true };
        this.rows.push(e); this.ents.push(e);
      }
    }
    this.final = { x0, x1: B.vis.w / 2, y0: 0, y1: B.vis.h + this.lift, zFront: z0 };
    this.place = 'grid';
  }
  layoutV() {
    const S = this.S, B = this.B;
    this.n = B.vol / S.vol;
    this.sch = this.sched(Math.min(this.n, 1e9));
    this.mass = { type: 'mass', it: S, host: B, x: 0, y: B.vis.h / 2, z: 0, fill: 0, lit: this.litS, order: 5, role: 'S' };
    this.ents.push(this.mass);
    this.bEnt.ghost = 1;
    const self = this;
    this.bEnt.draw = (g, R) => self.drawGhost(g, R);
    this.bEnt.order = 6;
    this.final = { x0: -B.vis.w / 2, x1: B.vis.w / 2, y0: 0, y1: B.vis.h };
    this.place = 'mass';
    this.drops = [];
  }

  // ---------- カメラ ----------
  setupEye() {
    const p = this.style.params, S = this.S, B = this.B;
    this.eye = { eyeK: p.cam.eyeK, persp: p.cam.persp, eyeAbs: null, eyeMin: Math.max(0.0004, S.vis.h * 0.18) };
    if (p.cam.fpEye) {
      if (B.vis.h > 1.4) this.eye.eyeAbs = 1.25;
      else this.eye.eyeK = 0.35;
    }
    if (this.mode === 'a') { this.eye.eyeK = Math.max(this.eye.eyeK, 0.5); this.eye.eyeAbs = null; this.eye.persp = Math.max(1.2, Math.min(this.eye.persp, 3)); }
    if (this.mode === 'w' && this.place === 'top') this.eye.eyeK = Math.max(this.eye.eyeK, 0.05);
    // 上から撮った写真の物が大きく写るときは、見下ろす目線にそろえる
    const hv = Math.max(B.highView || 0, this.nearSame ? (S.highView || 0) : 0);
    if (hv && !p.cam.under) { this.eye.eyeK = Math.max(this.eye.eyeK, hv); this.eye.eyeAbs = null; }
  }
  safe() {
    const W = this.app.W, H = this.app.H, lb = (this.style.params.post.letterbox || 0) * H;
    return { x0: 50, x1: W - 140, y0: Math.max(140, lb + 40), y1: H - Math.max(50, lb + 24) };
  }
  fit(x0, x1, y0, y1) {
    const sf = this.safe(), W = this.app.W, H = this.app.H;
    const s = Math.min((sf.x1 - sf.x0) / Math.max(1e-6, x1 - x0), (sf.y1 - sf.y0) / Math.max(1e-6, y1 - y0));
    // 安全な枠の中心が、(x0+x1)/2, (y0+y1)/2 に来るように
    const scx = (sf.x0 + sf.x1) / 2, scy = (sf.y0 + sf.y1) / 2;
    const cx = (x0 + x1) / 2 - (scx - W / 2) / s;
    const cy = (y0 + y1) / 2 + (scy - H / 2) / s;
    return { cx, cy, s };
  }
  finalCam() {
    if (this.finalOverride) return this.finalOverride;
    const f = this.final;
    let { x0, x1, y0, y1 } = f;
    const pad = (y1 - y0) * 0.06;
    if (this.mode === 'a') {
      // 手前の列が大きく写るぶん下を広く
      return this.fit(x0 - (x1 - x0) * 0.05, x1 + (x1 - x0) * 0.05, -(f.y1 - f.y0) * 0.35, y1 + pad);
    }
    return this.fit(x0, x1, y0 - pad * 0.3, y1 + pad);
  }
  // 世界の点 (wx, wy) を画面の (X, Y) に置くカメラ（z=0 の面で）
  camPut(wx, wy, X, Y, s) {
    const W = this.app.W, H = this.app.H;
    return { cx: wx - (X - W / 2) / s, cy: wy + (Y - H / 2) / s, s };
  }
  blendCam(a, b, k) {
    return { cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k, s: Math.exp(Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * k) };
  }
  camAt(t) {
    const S = this.S, fc = this.finalCam(), sf = this.safe();
    const Hs = sf.y1 - sf.y0, Ws = sf.x1 - sf.x0;
    if (this.place === 'col' || this.place === 'same') {
      const c = this.sch.count(t);
      const top = Math.max(S.vis.h, c * S.vis.uh);
      const s0 = Hs / (S.vis.h * 2.4);
      const s = Math.max(fc.s, Math.min(s0, Hs / (top * 1.3)));
      const lr = Math.log(s0 / s) / Math.max(1e-6, Math.log(s0 / fc.s));
      const k = s0 <= fc.s * 1.0001 ? 1 : smooth((lr - 0.55) / 0.45);
      const colX = this.colX != null ? this.colX : 0;
      const a = this.camPut(colX, 0, sf.x0 + Ws * 0.3, sf.y1 - 6, s);
      // てっぺんが上にはみ出さないように
      const yTopScr = sf.y1 - 6 - top * s;
      if (yTopScr < sf.y0 + Hs * 0.12) a.cy += (sf.y0 + Hs * 0.12 - yTopScr) / s;
      return this.blendCam(a, fc, k);
    }
    if (this.place === 'top' || this.place === 'ground') {
      const c = this.sch.count(t);
      const x0 = -this.B.vis.w / 2;
      const head = x0 + Math.max(1, c) * S.vis.w;
      const baseY = this.place === 'top' ? (this.items[0] ? this.items[0].base : 0) : 0;
      const s0 = Math.min(Hs / (S.vis.h * 3), Ws / (S.vis.w * 6));
      const s = Math.max(fc.s, Math.min(s0, Ws * 0.75 / Math.max(1e-6, (head - x0) * 1.05)));
      const lr = Math.log(s0 / s) / Math.max(1e-6, Math.log(s0 / fc.s));
      const k = s0 <= fc.s * 1.0001 ? 1 : smooth((lr - 0.55) / 0.45);
      const a = this.camPut(head, baseY, sf.x0 + Ws * 0.78, sf.y0 + Hs * 0.72, s);
      return this.blendCam(a, fc, k);
    }
    if (this.place === 'grid') {
      const prog = smooth(t / Math.max(1, this.sch.T));
      const s0 = Math.max(fc.s, Hs / (S.vis.h * 5));
      const a = this.camPut(this.foot.x0 + S.vis.w * 1.5, 0, sf.x0 + Ws * 0.3, sf.y0 + Hs * 0.7, s0);
      return this.blendCam(a, fc, Math.pow(prog, 0.7));
    }
    if (this.place === 'mass') {
      const fill = this.mass ? this.mass.fill : 1;
      const zoomIn = Math.min(1, 0.5 + fill * 0.5);
      return { cx: fc.cx, cy: fc.cy, s: fc.s * (1.4 - 0.4 * zoomIn) };
    }
    return fc;
  }

  // ---------- 進行 ----------
  update(dt) {
    this.t += dt; this.phaseT += dt;
    const p = this.style.params;
    if (this.phase === 'build') this.updateBuild(dt);
    else if (this.phase === 'hold') this.updateHold(dt);
    else if (this.phase === 'real' || this.phase === 'after') { this.real.update(dt); if (this.phase === 'real' && this.real.done) { this.phase = 'after'; this.phaseT = 0; } }
    else if (this.phase === 'rewind') this.updateRewind(dt);
    if (this.phase === 'hold' || this.phase === 'after') this.updatePokes(dt);
    // まほうの線
    const lineOn = (this.phase === 'hold' || (this.phase === 'build' && this.sch && this.t > this.sch.T * 0.6)) ? 1 : 0;
    this.lineA += (lineOn - this.lineA) * Math.min(1, dt * 4);
    // アイドル（待っている間の小さな動き）
    if (this.phase !== 'real' && this.phase !== 'after') {
      const idle = p.anim.idle;
      for (const e of this.ents) {
        if (!e.it || e.type || e.hidden) continue;
        if (e.it.mat === 'living' && e.pop < 0 && e !== this.dragged) e.sq = 1 + Math.sin(this.t * 2.2 + (e.idx || 0) * 1.7) * 0.012 * (0.4 + idle);
        if (e.it.mat === 'floaty' && e.pop < 0) e.rot = Math.sin(this.t * 1.3 + (e.idx || 0)) * 0.05 * (0.5 + idle);
      }
    }
  }
  updateBuild(dt) {
    const t = this.t, sch = this.sch, S = this.S;
    const c = sch.count(t);
    // 品物を出す
    for (const e of this.items) {
      if (e.hidden && c > e.idx) {
        e.hidden = false; e.pop = 0;
      }
      if (e.pop >= 0) {
        e.pop += dt;
        const k = e.pop / (this.style.params.anim.antic > 0.5 ? 0.42 : 0.3);
        if (k >= 1) { e.pop = -1; e.scale = 1; e.sq = 1; e.y = e.home.y; }
        else {
          const ant = this.style.params.anim.antic;
          e.scale = 0.2 + 0.8 * easeOutBack(k);
          e.sq = 1 + Math.sin(k * Math.PI) * (0.18 + 0.1 * ant) * (k < 0.3 && ant > 0.5 ? -1 : 1);
          const dropH = this.mode === 'a' || this.place === 'ground' ? S.vis.h * 0.4 : S.vis.uh * 0.5;
          e.y = e.home.y + dropH * (1 - smooth(k * 1.6));
        }
      }
    }
    if (this.lod) {
      if (this.lod.type === 'column') this.lod.n = c;
      else if (this.lod.type === 'row') this.lod.n = c;
    }
    if (this.rows) {
      // 列ごとに出す
      const per = this.n / this.rows.length;
      this.rows.forEach((r, i) => {
        const have = clamp((c - i * per) / per, 0, 1);
        r.hidden = have <= 0; r.n = have * r.nMax;
      });
    }
    if (this.mode === 'a') {
      const k = smooth(t / 0.8);
      this.bEnt.y = this.B.vis.h / 2 + this.lift * k;
    }
    if (this.mass) {
      const f = this.sch.N > 1 ? Math.log1p(c) / Math.log1p(this.sch.N) : smooth(t / this.sch.T);
      this.mass.fill = clamp(c < 1 ? 0 : 0.04 + 0.96 * f, 0, 1);
      this.updateDrops(dt);
    }
    // 音と声
    const ci = Math.floor(c);
    if (ci > this.lastCount) {
      const slow = this.sch.slowN;
      if (ci <= slow) {
        const pitch = 0.9 + ci * 0.08;
        Snd.pop(pitch);
        if (ci <= 10 && !this.quietCount) Snd.say(KANA[ci - 1], { rate: 1.1, pitch: 1.25 });
      } else if (this.t - this.sndT > 0.07) {
        this.sndT = this.t;
        const prog = Math.log1p(ci) / Math.log1p(this.sch.N);
        Snd.tick(0.8 + prog * 1.2);
        if (Math.random() < 0.3) Snd.pop(1 + prog, 0.15);
      }
      this.lastCount = ci;
    }
    // カメラ
    this.camGoal = this.camAt(t);
    if (t >= sch.T + 0.5) {
      this.phase = 'hold'; this.phaseT = 0;
      this.sayResult();
      this.fx.sparkle(this.final.x0 + (this.final.x1 - this.final.x0) * 0.5, this.final.y1 * 0.9, 0, (this.final.y1 - this.final.y0) * 0.3, 14);
      Snd.sparkle(8);
      this.app.onBuilt && this.app.onBuilt(this);
    }
  }
  sayResult() {
    const S = this.S, n = this.n, cnt = S.counter;
    let txt;
    if (this.nearSame) txt = this.same ? 'おなじ！' : 'おなじくらい！';
    else if (n < 10) {
      const k = Math.floor(n), f = n - k;
      if (f < 0.2) txt = `${k}${cnt}！`;
      else if (f > 0.8) txt = `${k + 1}${cnt}！`;
      else if (f > 0.38 && f < 0.62) txt = `${k}${cnt}と、はんぶん！`;
      else txt = `${k}${cnt}と、ちょっと！`;
    } else txt = `${sayNumber(n)}${cnt}！`;
    this.resultText = txt;
    setTimeout(() => Snd.say(txt, { rate: 1.0, pitch: 1.2 }), 250);
  }
  updateHold(dt) {
    this.camGoal = this.finalCam();
    if (this.mode === 'a') this.bEnt.y = this.B.vis.h / 2 + this.lift + Math.sin(this.t * 1.5) * this.lift * 0.04;
  }
  updateDrops(dt) {
    // かさ：上からぽとぽと入っていく品物（飾り）
    const S = this.S, B = this.B;
    if (this.mass.fill < 0.98 && this.drops.length < 6 && Math.random() < dt * 6) {
      const x = (Math.random() - 0.5) * B.vis.w * 0.4;
      const e = { it: S, x, y: B.vis.h * 1.05 + S.vis.h, z: 0, vy: 0, lit: this.litS, order: 7, role: 'drop', rot: (Math.random() - 0.5) * 0.6, scale: 1, noShadow: true };
      this.drops.push(e); this.ents.push(e);
    }
    const lvl = this.mass.fill * B.vis.h;
    const gS = Math.max(9.8 * 0.3, B.vis.h * 2.2);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const e = this.drops[i];
      e.vy -= gS * dt; e.y += e.vy * dt;
      if (e.y < Math.max(lvl, B.vis.h * 0.1)) {
        this.drops.splice(i, 1); this.ents.splice(this.ents.indexOf(e), 1);
      }
    }
  }

  // 星を数えている途中で押したら、一気に最後まで
  skipBuild() {
    if (this.phase !== 'build' || !this.sch) return;
    if (this.t < this.sch.T - 0.6) { this.quietCount = true; this.lastCount = this.sch.N; this.t = this.sch.T - 0.5; }
  }
  // 場面の中の品物をつつく：ぴょんとはねて、名前を言う
  poke(X, Y) {
    const R = this.app.R, cam = R.cam;
    let best = null, bd = 1e9;
    for (const e of this.ents) {
      if (!e.it || e.type || e.hidden || e.draw) continue;
      const G = R.entGeom(e), k = cam.s * cam.k(e.z || 0);
      const ex = cam.X(e.x, e.z || 0), ey = cam.Y(e.y, e.z || 0);
      const hw = Math.max(22, G.bw * k / 2), hh = Math.max(22, G.bh * k / 2);
      const dx = (X - ex) / hw, dy = (Y - ey) / hh, d = dx * dx + dy * dy;
      if (d < 1.2 && d < bd) { bd = d; best = e; }
    }
    if (!best) return false;
    if (this.phase === 'build' || this.phase === 'rewind') return true;
    const e = best, it = e.it;
    if (e.pokeT != null && e.pokeT < 0.4) return true;
    e.pokeT = 0; e.pokeY = e.y;
    Snd.boing(it.vis.h > 2 ? 0.6 : it.vis.h > 0.5 ? 0.9 : 1.3);
    const now = performance.now();
    if (!this.lastPokeSay || now - this.lastPokeSay > 1400) { this.lastPokeSay = now; Snd.say(it.voice && Math.random() < 0.5 ? it.voice : it.name, { rate: 1.05, pitch: 1.2 }); }
    this.fx.sparkle(e.x, e.y + it.vis.h * 0.4, e.z || 0, Math.max(it.vis.w, it.vis.h) * 0.5, 4);
    return true;
  }
  updatePokes(dt) {
    for (const e of this.ents) {
      if (e.pokeT == null) continue;
      e.pokeT += dt;
      const k = e.pokeT / 0.55;
      if (k >= 1) { e.y = e.pokeY; e.pokeT = null; e.sq = 1; continue; }
      const h = e.it.vis.h * 0.25;
      e.y = e.pokeY + Math.sin(k * Math.PI) * h;
      e.sq = k < 0.15 ? 1 - Math.sin(k / 0.15 * Math.PI) * 0.12 : 1 + Math.sin(k * Math.PI) * 0.05;
    }
  }

  // ---------- まほう → 現実 ----------
  canReal() { return this.phase === 'hold'; }
  goReal() {
    if (this.phase !== 'hold') return false;
    for (const e of this.ents) if (e.pokeT != null) { e.y = e.pokeY; e.pokeT = null; e.sq = 1; }
    if (this.drops) { for (const e of this.drops) this.ents.splice(this.ents.indexOf(e), 1); this.drops.length = 0; }
    this.phase = 'real'; this.phaseT = 0; this.lensFx = null;
    this.real = new Real(this);
    return true;
  }
  goMagic() {
    if (this.phase !== 'real' && this.phase !== 'after') return false;
    if (this.real) this.real.cleanup();
    this.phase = 'rewind'; this.phaseT = 0;
    this.rew = [];
    for (const e of this.ents) {
      if (!e.home) continue;
      e.hidden = false;
      this.rew.push({ e, from: { x: e.x, y: e.y, z: e.z || 0, rot: e.rot || 0, sq: e.sq || 1, alpha: e.alpha == null ? 1 : e.alpha, flip: e.flip } });
    }
    Snd.chime(true); Snd.sparkle(10);
    return true;
  }
  updateRewind(dt) {
    const k = smooth(this.phaseT / 1.3);
    for (const r of this.rew) {
      const e = r.e, h = e.home;
      e.x = r.from.x + (h.x - r.from.x) * k;
      e.y = r.from.y + (h.y - r.from.y) * k + Math.sin(k * Math.PI) * (this.final.y1 - this.final.y0) * 0.08;
      e.z = r.from.z + (h.z - r.from.z) * k;
      e.rot = r.from.rot * (1 - k);
      e.sq = r.from.sq + (1 - r.from.sq) * k;
      e.alpha = r.from.alpha + (1 - r.from.alpha) * k;
      e.tintA = (e.tintA || 0) * (1 - k);
      if (k > 0.5) e.flip = e.homeFlip != null ? e.homeFlip : false;
      if (e.sx2) e.sx2 = 1 + (e.sx2 - 1) * (1 - k);
      if (Math.random() < dt * 3 && e.it) this.fx.sparkle(e.x, e.y, e.z || 0, Math.max(e.it.vis.h, e.it.vis.w) * 0.6, 1);
    }
    if (this.lod) { this.lod.hidden = false; this.lod.alpha = k; }
    if (this.rows) for (const r of this.rows) { r.hidden = false; r.alpha = k; }
    if (this.mass) { this.mass.hidden = false; this.mass.alpha = Math.max(k, this.mass.alpha ?? 0); this.mass.fill = Math.max(this.mass.fill, k); this.bEnt.ghost = k; }
    this.camGoal = this.finalCam();
    if (this.phaseT > 1.4) {
      for (const r of this.rew) { const e = r.e; e.x = e.home.x; e.y = e.home.y; e.z = e.home.z; e.rot = 0; e.sq = 1; e.sx2 = 1; e.alpha = 1; e.tint = null; e.tintA = 0; e.vx = e.vy = e.vr = 0; e.hidden = false; }
      if (this.mass) { this.mass.fill = 1; this.mass.alpha = 1; }
      this.phase = 'hold'; this.phaseT = 0;
      this.real = null;
    }
  }

  // ---------- 描画のフック ----------
  scene() {
    const self = this;
    return {
      ents: this.ents,
      under: (g, R) => self.drawUnder(g, R),
      over: (g, R) => self.drawOver(g, R),
      shoulder: (g, R) => self.drawShoulder(g, R),
      ruler: (g, R) => self.drawRuler(g, R),
      extraShadows: (sg, R, dx, dz) => self.real && self.real.shadows && self.real.shadows(sg, R, dx, dz),
    };
  }
  drawUnder(g, R) {
    if (this.real && this.real.drawUnder) this.real.drawUnder(g, R);
    this.app.fx.draw(g, R, true);
    // ひろさ：足もとの光るわく
    if (this.mode === 'a' && this.foot && (this.phase === 'build' || this.phase === 'hold' || this.phase === 'rewind')) {
      const cam = R.cam, f = this.foot;
      const P = (x, z) => [cam.X(x, z), cam.Y(0, z)];
      const pts = [P(f.x0, f.z0), P(f.x1, f.z0), P(f.x1, f.z1), P(f.x0, f.z1)];
      const a = this.phase === 'rewind' ? this.phaseT / 1.4 : Math.min(1, this.t / 0.8);
      g.save();
      g.globalAlpha = 0.22 * a; g.fillStyle = 'rgb(255,230,150)';
      g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill();
      g.globalAlpha = 0.9 * a; g.strokeStyle = 'rgba(255,226,120,1)'; g.lineWidth = 3; g.shadowColor = 'rgba(255,200,80,1)'; g.shadowBlur = 12;
      g.stroke();
      g.restore();
    }
  }
  // 小さすぎるときの虫めがね
  lensInfo(R) {
    const S = this.S, B = this.B, cam = R.cam;
    if (this.nearSame) return null;
    const px = Math.min(S.vis.h, S.vis.w) * cam.s;
    const realOK = (this.phase === 'real' || this.phase === 'after') && this.place === 'col' && this.real && !this.lod;
    const want = px < 14 && (realOK || this.phase === 'hold' || this.phase === 'rewind' || (this.phase === 'build' && this.t > this.sch.T * 0.85));
    if (!want) return null;
    const H = this.app.H, W = this.app.W, sf = this.safe();
    const r = Math.min(150, H * 0.15);
    let f, ax, ay;
    if (realOK) {
      // 地面ちかくに落ちてきた小さい方のまんなかを、ゆっくり追いかけて見せる
      const low = this.ents.filter(e => e.it === S && !e.hidden && e.y < S.vis.h * 4).map(e => e.x).sort((a, b) => a - b);
      const tx = low.length ? low[Math.floor(low.length / 2)] : this.colX + this.real.dir * S.vis.h * 1.2;
      this.lensFx = this.lensFx == null ? tx : this.lensFx + (tx - this.lensFx) * 0.06;
      f = { x: this.lensFx, y: S.vis.h * 1.6, z: 0, Vh: S.vis.h * 5.5 };
      ax = cam.X(f.x); ay = cam.Y(S.vis.h * 0.3);
    } else if (this.place === 'col') {
      f = { x: this.colX + S.vis.w * 0.35, y: S.vis.h * 1.5, z: 0, Vh: S.vis.h * 3.4 };
      ax = cam.X(this.colX); ay = cam.Y(S.vis.h * 0.5);
    } else if (this.place === 'top' || this.place === 'ground') {
      const x0 = -B.vis.w / 2, base = this.place === 'top' && this.items[0] ? this.items[0].base : 0;
      f = { x: x0 + S.vis.w * 2.6, y: base + S.vis.h * 0.9, z: 0, Vh: S.vis.h * 3.6 };
      ax = cam.X(x0 + S.vis.w); ay = cam.Y(base + S.vis.h * 0.5);
    } else if (this.place === 'grid') {
      const z = this.foot.z0 + S.d * 0.5;
      f = { x: this.foot.x0 + S.vis.w * 2.2, y: S.vis.h * 0.7, z, Vh: S.vis.h * 3.4 };
      ax = cam.X(this.foot.x0 + S.vis.w, z); ay = cam.Y(0, z);
    } else if (this.place === 'mass') {
      f = { x: 0, y: B.vis.h * 0.25, z: 0, Vh: S.vis.h * 5 };
      ax = cam.X(0); ay = cam.Y(B.vis.h * 0.25);
    } else return null;
    let LX = ax - r * 1.7, LY = ay - r * 1.6;
    if (LX < sf.x0 + r) LX = ax + r * 1.7;
    LX = clamp(LX, sf.x0 + r - 30, sf.x1 - r);
    LY = clamp(LY, sf.y0 + r - 40, sf.y1 - r);
    return { f, ax, ay, LX, LY, r };
  }
  drawLens(g, R) {
    const L = this.lensInfo(R);
    const on = L ? 1 : 0;
    this.lensA = (this.lensA || 0) + (on - (this.lensA || 0)) * 0.12;
    if (L) this.lastLens = L;
    const l = this.lastLens;
    if (!l || this.lensA < 0.02) return;
    const cam = R.cam;
    const f = l.f;
    // 引き出し線
    g.save();
    g.globalAlpha = this.lensA * 0.9;
    g.strokeStyle = 'rgba(255,230,150,0.95)'; g.lineWidth = 2; g.shadowColor = 'rgba(255,200,80,1)'; g.shadowBlur = 8;
    const dx = l.ax - l.LX, dy = l.ay - l.LY, d = Math.hypot(dx, dy) || 1;
    g.beginPath(); g.moveTo(l.LX + dx / d * l.r, l.LY + dy / d * l.r); g.lineTo(l.ax, l.ay); g.stroke();
    g.fillStyle = 'rgba(255,240,190,1)'; g.beginPath(); g.arc(l.ax, l.ay, 5, 0, Math.PI * 2); g.fill();
    g.restore();
    R.lens(g, this.scene(), l.LX, l.LY, l.r, f, this.lensA);
  }
  drawAura(g, R) {
    // 小さすぎる列を光の糸で見せる
    const S = this.S, cam = R.cam;
    if (this.nearSame || this.phase === 'real' || this.phase === 'after') return;
    const px = S.vis.w * cam.s;
    if (px > 5) return;
    const a = Math.min(1, (5 - px) / 3) * 0.8;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const c = this.sch.count(this.phase === 'build' ? this.t : 1e9);
    let x0, y0, x1, y1;
    if (this.place === 'col') { x0 = x1 = cam.X(this.colX); y0 = cam.Y(0); y1 = cam.Y(Math.min(c, this.n) * S.vis.uh); }
    else if (this.place === 'top' || this.place === 'ground') {
      const xa = -this.B.vis.w / 2, base = (this.place === 'top' && this.items[0] ? this.items[0].base : 0) + S.vis.h / 2;
      x0 = cam.X(xa); x1 = cam.X(xa + Math.min(c, this.n) * S.vis.w); y0 = y1 = cam.Y(base);
    } else { g.restore(); return; }
    for (const [w, al] of [[10, 0.12], [5, 0.25], [2, 0.6]]) {
      g.strokeStyle = `rgba(255,214,120,${al * a})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.restore();
  }
  drawOver(g, R) {
    if (this.real && this.real.drawOver) this.real.drawOver(g, R);
    this.app.fx.draw(g, R, false);
    this.drawAura(g, R);
    this.drawLens(g, R);
    // たかさ：B のてっぺんから柱へ、まほうの線
    if (this.mode === 'h' && this.lineA > 0.02 && !this.nearSame) {
      const cam = R.cam, B = this.B, S = this.S;
      const y = B.vis.uh;
      const xa = cam.X(this.peakX), xb = cam.X(this.colX - S.vis.w * 0.6), Y = cam.Y(y);
      g.save();
      g.globalAlpha = this.lineA;
      g.strokeStyle = 'rgba(255,236,160,0.95)'; g.lineWidth = 2.5; g.shadowColor = 'rgba(255,200,60,1)'; g.shadowBlur = 10;
      g.setLineDash([10, 8]); g.lineDashOffset = -this.t * 30;
      g.beginPath(); g.moveTo(xa, Y); g.lineTo(xb, Y); g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(255,245,200,1)';
      for (const x of [xa, xb]) { g.beginPath(); g.arc(x, Y, 4, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
  }
  drawGhost(g, R) {
    // かさ：B の形のガラス
    const e = this.bEnt, cam = R.cam, B = this.B;
    const G = R.entGeom(e);
    const pxs = cam.s * cam.k(e.z || 0);
    const X = cam.X(e.x, e.z || 0), Y = cam.Y(e.y, e.z || 0);
    const lv = pickMip(this.litB.levels, G.iw * pxs * R.dpr);
    const gh = e.ghost == null ? 1 : e.ghost;
    g.save();
    g.translate(X, Y); if (e.rot) g.rotate(-e.rot);
    if (e.flip) g.scale(-1, 1);
    g.globalAlpha = 1 - 0.72 * gh;
    g.drawImage(lv, -G.ox * pxs, -G.oy * pxs, G.iw * pxs, G.ih * pxs);
    if (gh > 0.05) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.35 * gh * (0.8 + 0.2 * Math.sin(this.t * 3));
      const sil = B.spr.silSoft;
      g.filter = 'none';
      g.drawImage(sil, -G.ox * pxs, -G.oy * pxs, G.iw * pxs, G.ih * pxs);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    if (gh > 0.05) {
      // ふちの光
      g.save();
      g.globalAlpha = 0.5 * gh;
      g.globalCompositeOperation = 'lighter';
      const s2 = 1.02;
      g.translate(X, Y); if (e.flip) g.scale(-1, 1);
      g.drawImage(this.glowSil(), -G.ox * pxs * s2, -G.oy * pxs * s2, G.iw * pxs * s2, G.ih * pxs * s2);
      g.restore();
    }
  }
  glowSil() {
    if (this._glow) return this._glow;
    const sil = this.B.spr.silSoft;
    const c = document.createElement('canvas'); c.width = sil.width; c.height = sil.height;
    const g = c.getContext('2d');
    g.drawImage(sil, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(255,214,120)'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-out'; g.drawImage(this.B.spr.sil, 0, 0);
    this._glow = c; return c;
  }
  drawShoulder(g, R) {
    // 肩ごし：手前に大きくぼけた人のかげ（小さく描いて広げる＝ピンぼけ）
    const H = this.app.H, W = this.app.W;
    if (!this.shC || this.shC.W !== W || this.shC.H !== H) {
      const who = this.B.id === 'girl' || this.S.id === 'girl' ? 'man' : 'girl';
      const sp = BY_ID[who].spr, f = 0.08;
      const c = mkCanvas(Math.round(W * f), Math.round(H * f)), cg = ctx2(c);
      const k = sp.sil.width / sp.w, bx = sp.box;
      // 人の高さ = 画面の1.7倍。頭のてっぺんが画面の半分より少し上
      const h = H * 1.7 * f, s = h / ((bx.y1 - bx.y0) * k);
      const dir = this.dirShoulder = this.place === 'col' ? 1 : (this.seed % 2) ? 1 : -1; // 小さい方の列にかぶらない側
      cg.save();
      if (dir > 0) { cg.translate(c.width, 0); cg.scale(-1, 1); }
      cg.translate(W * 0.07 * f, H * 0.42 * f);
      cg.drawImage(sp.sil, -(bx.x0 + (bx.x1 - bx.x0) * 0.5) * k * s, -bx.y0 * k * s, sp.sil.width * s, sp.sil.height * s);
      cg.restore();
      cg.globalCompositeOperation = 'source-atop';
      const lc = this.style.params.L.mul;
      cg.fillStyle = rgb(lc.map(v => 0.05 * v));
      cg.fillRect(0, 0, c.width, c.height);
      cg.globalCompositeOperation = 'source-over';
      this.shC = { c, W, H };
    }
    g.save();
    g.globalAlpha = 0.93;
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.shC.c, 0, 0, W, H);
    g.restore();
  }
  drawRuler(g, R) {
    // 図鑑：小さい方の大きさのものさし
    const cam = R.cam, S = this.S;
    const u = (this.mode === 'w' ? S.vis.w : S.vis.uh) * cam.s;
    if (u < 3) return;
    const n = Math.max(1, Math.min(10, Math.floor(260 / u)));
    const x0 = 60, y0 = this.app.H - 70;
    g.save();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x0 - 8, y0 - 26, n * u + 16, 42);
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? '#fff' : '#222'; g.fillRect(x0 + i * u, y0, u, 8); }
    g.strokeStyle = '#222'; g.lineWidth = 1; g.strokeRect(x0, y0, n * u, 8);
    const sp = S.spr, b = sp.box, th = 18, sc = th / (b.y1 - b.y0);
    g.drawImage(pickMip(sp.base, sp.w * sc * R.dpr), x0 - b.x0 * sc, y0 - 6 - b.y1 * sc, sp.w * sc, sp.h * sc);
    g.restore();
  }
}
