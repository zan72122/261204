// 現実パート：まほうがとけたら、ほんとうはどうなる？
// 材質・組み合わせ・選んだ順番（先に選んだ方が動く）・観点・くり返し回数で帰結が変わる。
import { BY_ID } from './catalog.js';
import { rng } from './textures.js';
import { Snd } from './audio.js';
import { itemTile, rgb } from './assets.js';

const M = window.Matter;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ものの「現実でのふるまい」の種類
function kindOf(it) {
  if (it.mat === 'floaty') return 'float';
  if (it.mat === 'liquid') return 'liquid';
  if (it.mat === 'melty') return 'melt';
  if (it.flies) return 'launch';
  if (it.kind === 'person') return 'person';
  if (it.mat === 'living' && !it.heavy) return 'flee';
  if (it.mat === 'living') return 'beast';
  if (it.kind === 'vehicle') return 'vehicle';
  if (it.kind === 'building' || it.kind === 'nature') return 'building';
  if (it.mat === 'round') return 'round';
  if (it.mat === 'soft') return 'soft';
  return 'rigid';
}
// 大きいほうがすること
function bActOf(B, S) {
  if (B.mat === 'floaty') return 'drift';
  if (B.flies) return 'blast';
  if (B.kind === 'vehicle') return 'bump';
  if (B.mat === 'liquid') return 'wave';
  if (B.kind === 'person') return S.food ? 'eat' : 'push';
  if (B.mat === 'living' && S.food && B.kind === 'animal') return 'eat';
  if (B.mat === 'living') return 'push';
  if (B.mat === 'soft') return 'flop';
  return 'quake';
}

export class Real {
  constructor(sh) {
    this.sh = sh; this.S = sh.S; this.B = sh.B;
    this.t = 0; this.done = false; this.minT = 4.5; this.maxT = 11;
    sh.realCount = (sh.realCount || 0) + 1;
    this.rnd = rng((sh.seed * 31 + sh.realCount * 7919) >>> 0);
    this.fx = sh.fx;
    this.extra = []; this.puddles = []; this.heaps = []; this.agents = [];
    this.kS = kindOf(this.S); this.kB = kindOf(this.B);
    this.dir = this.rnd() < 0.5 ? -1 : 1; // たおれる向き（左右）
    // 時間の進み：小さいものは見えるくらいゆっくり、大きいものは長すぎないように
    const S = this.S, Hs = Math.max(sh.final.y1 - sh.final.y0, S.vis.h);
    this.g = Math.min(9.8 * 1.5, Math.max(2 * S.vis.h / (0.45 * 0.45), 2 * Hs / 49));
    this.sz = S.vis.h; // 小さい方の大きさ（m）
    this.lastSnd = 0; this.sndCount = 0; this.voiceT = -9;
    // 動き・重さの語彙（重み・慣性・予備動作・二次運動・フォロースルー）を物理に反映
    this.A = sh.style.params.anim;
    this.sh.shake = 0;
    // B の行動（先に B を選んだとき）
    this.bAct = sh.actor === 'B' ? bActOf(this.B, this.S) : null;
    // 品物を物理につなぐ準備
    for (const e of sh.items) { e.vx = 0; e.vy = 0; e.vr = 0; e.homeFlip = e.homeFlip ?? !!e.flip; }
    sh.bEnt.homeFlip = sh.bEnt.homeFlip ?? !!sh.bEnt.flip;
    this.plan();
    Snd.whoosh(0.25);
    if (['col', 'top', 'ground', 'same'].includes(sh.place)) this.frameAgent();
  }
  // くずれて広がったら、カメラも引く
  frameAgent() {
    const sh = this.sh, f0 = sh.final, W0 = f0.x1 - f0.x0, B = this.B;
    let bx0 = f0.x0, bx1 = f0.x1, by1 = f0.y1;
    const a = { busy: false, update: dt => {
      let x0 = f0.x0, x1 = f0.x1, y1 = f0.y1;
      for (const e of sh.items) {
        if (e.hidden || e.walking || e.eaten) continue;
        x0 = Math.min(x0, e.x - e.it.vis.w); x1 = Math.max(x1, e.x + e.it.vis.w); y1 = Math.max(y1 * 0, y1, 0);
      }
      if (this.chunks) for (const c of this.chunks) { if (c.alpha === 0) continue; const r = c.n * this.S.vis.uh / 2; x0 = Math.min(x0, c.x - r); x1 = Math.max(x1, c.x + r); }
      for (const p of this.puddles) { x0 = Math.min(x0, p.x - p.r); x1 = Math.max(x1, p.x + p.r); }
      x0 = Math.max(x0, f0.x0 - W0 * 1.2); x1 = Math.min(x1, f0.x1 + W0 * 1.2);
      const k = Math.min(1, dt * 1.5);
      bx0 += (x0 - bx0) * k; bx1 += (x1 - bx1) * k; by1 += (y1 - by1) * k;
      if (bx1 - bx0 > W0 * 1.03) sh.finalOverride = sh.fit(bx0, bx1, -(by1) * 0.02, Math.max(by1 * (W0 / (bx1 - bx0)) ** 0.3, B.vis.h * 1.05));
    } };
    this.agents.push(a);
  }

  // ---------- 計画 ----------
  plan() {
    const sh = this.sh;
    const place = sh.place;
    if (place === 'same') return this.planSame();
    if (place === 'grid') return this.planGrid();
    if (place === 'mass') return this.planMass();
    // たかさ・よこ
    this.timeline = [];
    if (this.bAct && this.bAct !== 'quake') this.planBAct(this.bAct);
    else this.at(0.5, () => this.startS(null));
    if (sh.lod) this.at(0.1, () => this.lodToChunks());
  }
  at(t, fn) { this.timeline.push({ t, fn }); this.timeline.sort((a, b) => a.t - b.t); }

  // ---------- 毎フレーム ----------
  update(dt) {
    this.t += dt;
    const sh = this.sh;
    while (this.timeline && this.timeline.length && this.timeline[0].t <= this.t) this.timeline.shift().fn();
    if (this.ph) this.ph.step(dt);
    for (const a of this.agents) a.update(dt);
    for (const e of this.extra) if (e.update) e.update(dt);
    for (const p of this.puddles) p.r += (p.rMax - p.r) * Math.min(1, dt * p.speed);
    for (const h of this.heaps) h.k += (h.kMax - h.k) * Math.min(1, dt * (h.speed || 1.5));
    if (this.tick) this.tick(dt);
    sh.shake = (sh.shake || 0) * Math.exp(-dt * 3);
    if (sh.shake < 0.2) sh.shake = 0;
    // 終わり：落ちついたら
    if (!this.done && this.t > this.minT) {
      const moving = this.ph ? this.ph.moving() : 0;
      if ((moving < 0.02 && !this.busy()) || this.t > this.maxT) this.done = true;
    }
    this.sndCount = Math.max(0, this.sndCount - dt * 14);
  }
  busy() { return this.timeline.length > 0 || this.agents.some(a => a.busy); }

  // ---------- 物理 ----------
  physics() {
    if (this.ph) return this.ph;
    this.ph = new Phys(this, this.g);
    return this.ph;
  }
  // B を物理の壁にする（上の輪郭で）
  bBody(dynamic = false) {
    const ph = this.physics(), B = this.B, e = this.sh.bEnt;
    if (this.bb) return this.bb;
    const tp = B.spr.top, bt = B.spr.bot, n = tp.length, G = 32, parts = [];
    for (let k = 0; k < G; k++) {
      let top = 0, bot = 1;
      for (let j = Math.floor(k * n / G); j < Math.floor((k + 1) * n / G); j++) { top = Math.max(top, tp[j]); bot = Math.min(bot, bt[j]); }
      if (top <= 0.02) continue;
      top *= 0.965;
      bot = Math.min(bot, top * 0.9);
      const x0 = e.x - B.vis.w / 2 + k * B.vis.w / G;
      const y0 = (e.y - B.vis.h / 2) + bot * B.vis.h, y1 = (e.y - B.vis.h / 2) + top * B.vis.h;
      parts.push(M.Bodies.rectangle((x0 + B.vis.w / G / 2) * ph.u, -(y0 + y1) / 2 * ph.u, B.vis.w / G * ph.u, (y1 - y0) * ph.u, { friction: 0.8 }));
    }
    const body = M.Body.create({ parts, isStatic: !dynamic, friction: 0.8 });
    body.plugin = { ent: e, isB: true };
    M.Composite.add(ph.world, body);
    this.bb = body;
    return body;
  }
  // 品物 e を物理の体にする
  bodyOf(e, opt = {}) {
    if (e.body) return e.body;
    const ph = this.physics(), it = e.it, u = ph.u;
    const w = it.vis.w * (opt.wk || 0.96), h = it.vis.uh * (opt.hk || 1);
    const off = (it.vis.h - h) / 2;
    const bx = e.x, by = e.y - off;
    let b;
    const A = this.A, inert = A.inertia > 0.5 ? 1 : 0;
    const o = { friction: (opt.friction ?? 0.7) * (1 - 0.5 * inert), frictionStatic: 0.9 - 0.4 * inert, restitution: (opt.rest ?? 0.05) + (A.follow > 0.5 ? 0.12 : 0), density: 0.001, frictionAir: (opt.air ?? 0.004) * (1 - 0.6 * inert), slop: 0.02 };
    if (it.mat === 'round') b = M.Bodies.circle(bx * u, -by * u, Math.min(w, h) / 2 * u, Object.assign(o, { restitution: it.bouncy ? 0.72 : 0.18, friction: 0.3 }));
    else b = M.Bodies.rectangle(bx * u, -by * u, w * u, h * u, Object.assign(o, { chamfer: { radius: Math.min(w, h) * u * (it.mat === 'soft' ? 0.25 : 0.06) } }));
    M.Body.setAngle(b, e.rot || 0);
    b.plugin = { ent: e, off };
    e.body = b;
    M.Composite.add(ph.world, b);
    return b;
  }
  unbody(e) {
    if (!e.body) return;
    M.Composite.remove(this.ph.world, e.body);
    e.body = null;
  }
  // ぶつかったとき（音・ほこり・つぶれ）
  impact(e, speed, other) {
    if (!e || !e.it) return;
    const it = e.it, kind = kindOf(it);
    const rel = speed / Math.sqrt(2 * this.g * it.vis.h);
    if (rel < 0.25) return;
    e.hits = (e.hits || 0) + 1;
    const loud = clamp(rel, 0, 1.5);
    // つぶれ・ゆれ（二次運動の語彙なら、かたいものも少しぷるんと）
    if (kind === 'soft' || it.jelly) { e.wob = Math.min(1, (e.wob || 0) + loud * 0.6); }
    else if (this.A.secondary > 0.5) { e.wob = Math.min(0.5, (e.wob || 0) + loud * 0.25); }
    if (kind === 'vehicle' && rel > 0.8 && (e.crumple || 0) < 0.25) { e.crumple = (e.crumple || 0) + 0.08; e.sq = 1 - e.crumple; if (this.rnd() < 0.3) this.later(0.2, () => Snd.honk()); }
    if (it.mat === 'liquid' && !e.spilled) this.spill(e);
    // ほこり
    if (it.heavy || kind === 'building') {
      if (e.y < it.vis.h * 1.2 || other === 'ground') {
        this.fx.dust(e.x, 0, e.z || 0, it.vis.w * 0.5 * loud, 6, it.kind === 'building' ? '190,180,165' : '170,150,120');
        this.sh.shake = Math.min(18, (this.sh.shake || 0) + 4 * loud * (this.A.weight > 0.5 ? 1.6 : 1));
      }
    } else if (rel > 0.7 && other === 'ground' && this.rnd() < 0.35) this.fx.dust(e.x, 0, e.z || 0, it.vis.w * 0.4, 3);
    // 音（多すぎないように）
    if (this.sndCount > 10) return;
    this.sndCount++;
    const vol = 0.15 + 0.4 * Math.min(1, loud);
    switch (it.sound) {
      case 'wood': Snd.wood(0.8 + this.rnd() * 0.5); break;
      case 'jelly': case 'soft': Snd.squish(vol * 0.8); break;
      case 'ball': Snd.boing(0.8 + this.rnd() * 0.4); break;
      case 'apple': Snd.thud(0.15, vol * 0.6); break;
      case 'glass': Snd.tick(2.2); break;
      default: Snd.thud(Math.max(0.2, it.vis.h), vol); break;
    }
  }
  later(dt, fn) { this.at(this.t + dt, fn); }

  // ---------- 小さい方がはじめる ----------
  startS(push) {
    const sh = this.sh, k = this.kS;
    if (sh.lod) return this.lodReact(push);
    if (sh.place === 'col') return this.colReact(k, push);
    return this.rowReact(k, push);
  }
  // 縦に積んだもの
  colReact(k, push) {
    const sh = this.sh, items = sh.items.filter(e => !e.hidden), S = this.S;
    const lean = (push ? push.dir : this.dir);
    const N = items.length;
    switch (k) {
      case 'float': return this.floatAway(items);
      case 'launch': return this.launchAll(items);
      case 'melt': return this.meltStack(items);
      case 'flee': return this.fleeStack(items, lean);
      case 'person': {
        // いちばん下の人がおこる → ゆれて → たおれる → 起きて歩いていく
        const bot = items[0];
        this.say(S.voice || 'もう！', 0.1);
        this.angryPuff(bot, 0.2, 4);
        this.swayStack(items, lean, 1.5, () => this.collapse(items, lean, push ? push.v : 0.35, { getUp: true, walk: true, angry: true }));
        return;
      }
      case 'beast':
        if (S.voice) this.say(S.voice, 0.3);
        this.swayStack(items, lean, 1.2, () => this.collapse(items, lean, push ? push.v : 0.3, { getUp: !S.spout, walk: !S.spout, spout: S.spout }));
        return;
      case 'vehicle':
        this.squeezeStack(items, 0.9);
        this.later(0.5, () => Snd.creak(0.2));
        this.swayStack(items, lean, 0.9, () => this.collapse(items, lean, push ? push.v : 0.3, { getUp: true, drive: true }));
        return;
      case 'liquid':
        this.swayStack(items, lean, 0.5, () => this.collapse(items, lean, push ? push.v : 0.4, {}));
        return;
      case 'soft':
        // やわらかいもの：下からつぶれて、ぐにゃっとたおれる
        this.squeezeStack(items, S.jelly ? 0.72 : 0.85);
        this.swayStack(items, lean, S.jelly ? 0.8 : 1.0, () => this.collapse(items, lean, push ? push.v : 0.25, {}));
        return;
      case 'round':
        // 丸いものは積めない：すぐに転がりおちる
        return this.collapse(items, lean, push ? push.v : 0.15, { jitter: 0.25 });
      case 'building':
        Snd.rumble(2.5, 0.35);
        this.swayStack(items, lean, 1.4, () => this.collapse(items, lean, push ? push.v : 0.2, {}));
        return;
      default: {
        // かたいもの：低ければ立ったまま。高いとぐらぐらしてたおれる
        const stable = S.stable && N <= 6 && !push;
        if (stable) {
          this.swayStack(items, lean, 1.6, null, 0.4);
          this.later(1.8, () => { Snd.chime(true); this.fx.sparkle(items[N - 1].x, items[N - 1].y, 0, S.vis.h * 2, 6); });
          return;
        }
        this.swayStack(items, lean, Math.min(1.6, 0.5 + N * 0.05), () => this.collapse(items, lean, push ? push.v : 0.25, {}));
      }
    }
  }
  // 並べたもの（上に・前に）
  rowReact(k, push) {
    const sh = this.sh, items = sh.items.filter(e => !e.hidden), S = this.S, B = this.B;
    const onTop = sh.place === 'top';
    const water = onTop && B.container;
    if (water) return this.intoWater(items, k);
    switch (k) {
      case 'float': return this.floatAway(items);
      case 'launch': return this.launchAll(items);
      case 'melt': return this.meltRow(items);
      case 'flee': return this.fleeRow(items, push);
      case 'person':
        if (onTop) return this.jumpDown(items, { walk: true, cheer: false });
        return this.cheer(items);
      case 'liquid':
        return this.collapse(items, push ? push.dir : this.dir, 0.25, { jitter: 0.3 });
      case 'round':
        return this.collapse(items, push ? push.dir : this.dir, 0.35, { jitter: 0.4 });
      case 'beast':
        if (onTop) return this.jumpDown(items, { walk: true });
        if (S.voice) this.say(S.voice, 0.2);
        return this.wander(items);
      case 'vehicle':
        if (onTop) return this.collapse(items, push ? push.dir : this.dir, 0.3, { getUp: true, drive: true, jitter: 0.2 });
        return this.driveOff(items);
      default:
        if (onTop) return this.collapse(items, push ? push.dir : this.dir, push ? push.v : 0.3, { jitter: 0.3 });
        return this.collapse(items, push ? push.dir : this.dir, push ? push.v : 0.15, { jitter: 0.25 });
    }
  }

  // ---------- ふるまい部品 ----------
  // 塔がゆれる（物理の前）
  swayStack(items, dir, T, then, amp = 1) {
    const S = this.S, N = items.length, t0 = this.t;
    T *= 1 + 0.45 * (this.A.antic > 0.5 ? 1 : 0);
    const H = N * S.vis.uh;
    const a = { busy: true, update: dt => {
      const k = (this.t - t0) / T;
      if (k >= 1) { a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); if (then) then(); else items.forEach(e => { e.x = e.home.x; e.rot = 0; }); return; }
      const sw = Math.sin(k * Math.PI * 3) * (0.3 + 0.7 * k) * amp;
      items.forEach((e, i) => {
        const f = Math.pow((i + 0.5) / N, 1.6);
        e.x = e.home.x + sw * f * Math.min(H * 0.04, S.vis.w * 0.8) + dir * k * k * f * S.vis.w * 0.3 * amp;
        e.rot = -sw * f * 0.06 * amp - dir * k * k * f * 0.05 * amp;
      });
      if (this.t - this.lastSnd > 0.5) { this.lastSnd = this.t; Snd.creak(0.08); }
    } };
    this.agents.push(a);
  }
  // 下の方ほどつぶれる（重み）
  squeezeStack(items, minSq) {
    const S = this.S, N = items.length, t0 = this.t;
    const base0 = items[0] ? items[0].y - S.vis.h / 2 : 0;
    const a = { busy: false, update: dt => {
      const k = smooth((this.t - t0) / 0.6);
      let base = base0;
      items.forEach((e, i) => {
        if (e.body) return;
        const load = (N - 1 - i) / Math.max(1, N - 1);
        e.sq = 1 - (1 - minSq) * load * k;
        e.y = base + S.vis.h / 2;
        base += S.vis.uh * e.sq;
      });
      if (k >= 1) this.agents.splice(this.agents.indexOf(a), 1);
    } };
    this.agents.push(a);
  }
  // 物理でくずれる
  collapse(items, dir, v, opt = {}) {
    const ph = this.physics();
    if (this.sh.place === 'col' || this.sh.place === 'top') this.bBody();
    const S = this.S;
    const N = items.length;
    const kS = kindOf(S);
    for (let i = 0; i < N; i++) {
      const e = items[i];
      if (e.hidden || e.gone) continue;
      const b = this.bodyOf(e, { rest: S.bouncy ? 0.7 : 0.05, air: kS === 'soft' ? 0.02 : 0.004 });
      const h = (e.y - (this.sh.place === 'col' ? 0 : (e.base || 0)));
      const vx = dir * v * Math.sqrt(this.g * Math.max(S.vis.h, h)) * (0.3 + 0.7 * (i + 1) / N) * (1 + (this.rnd() - 0.5) * (opt.jitter || 0.1));
      M.Body.setVelocity(b, { x: vx * ph.u / 60, y: 0 });
      M.Body.setAngularVelocity(b, -dir * (0.02 + this.rnd() * 0.03) * (opt.jitter ? 2 : 1));
    }
    this.collapseOpt = opt;
    if (opt.getUp || opt.drive || opt.spout) {
      // 落ちついたら起きあがる
      const watch = { busy: true, update: dt => {
        for (const e of items) {
          if (!e.body || e.up) continue;
          const b = e.body;
          if (b.speed < 0.08 * ph.u / 60 * Math.max(1, S.vis.h) && (this.t > (e.t0 || 0)) && e.y < S.vis.h * 1.6 && (e.restT = (e.restT || 0) + dt) > 0.6) {
            e.up = true;
            this.getUp(e, opt, items.indexOf(e));
          } else if (b.speed > 0.2 * ph.u / 60) e.restT = 0;
        }
        if (this.t > this.maxT - 2) { watch.busy = false; }
        if (items.every(e => e.up || !e.body)) { watch.busy = false; this.agents.splice(this.agents.indexOf(watch), 1); }
      } };
      this.agents.push(watch);
    }
  }
  // 起きあがって歩く・走る・はしる
  getUp(e, opt, i) {
    const S = this.S, t0 = this.t + 0.15 + this.rnd() * 0.6;
    const r0 = e.rot, y0 = e.y, x0 = e.x;
    this.unbody(e);
    const dir = e.x >= (this.sh.colX ?? 0) ? 1 : -1;
    const a = { busy: true, update: dt => {
      const k = smooth((this.t - t0) / 0.5);
      if (this.t < t0) return;
      e.rot = r0 * (1 - k); e.y = y0 + (S.vis.h / 2 - y0) * k; e.sq = 1 - (e.crumple || 0);
      if (k >= 1) {
        this.agents.splice(this.agents.indexOf(a), 1);
        if (opt.spout) { this.spout(e); return; }
        if (opt.angry && this.rnd() < 0.5) this.angryPuff(e, 0, 2);
        if (opt.walk || opt.drive) this.walk(e, dir * (opt.drive ? 1 : (this.rnd() < 0.8 ? 1 : -1)), opt.drive ? 3.2 : 0.9 + this.rnd() * 0.5, opt.drive);
      }
    } };
    this.agents.push(a);
  }
  walk(e, dir, speed, drive = false) {
    const S = e.it;
    e.walking = true;
    e.flip = (dir > 0) !== (S.face === 1) ? true : false;
    let ph = this.rnd() * TAU;
    const vx = dir * speed * Math.max(S.vis.w, S.vis.h * 0.6);
    let acc = drive ? 0 : 1;
    if (drive && this.rnd() < 0.5) Snd.engine(1.2);
    const fin = Math.abs(this.sh.final.x1 - this.sh.final.x0) * 1.2 + S.vis.w * 4;
    const x0 = e.x;
    const a = { busy: false, update: dt => {
      if (drive) acc = Math.min(1, acc + dt * 0.8);
      e.x += vx * acc * dt;
      ph += dt * (drive ? 0 : 9 * speed);
      e.y = S.vis.h / 2 * (e.sq || 1) + (drive ? 0 : Math.abs(Math.sin(ph)) * S.vis.h * 0.03);
      e.rot = drive ? 0 : Math.sin(ph) * 0.03;
      if (Math.abs(e.x - x0) > fin) { e.hidden = true; this.agents.splice(this.agents.indexOf(a), 1); }
    } };
    this.agents.push(a);
  }
  // おこりの湯気
  angryPuff(e, delay, n) {
    for (let i = 0; i < n; i++) this.later(delay + i * 0.45, () => { if (!e.hidden) this.fx.angry(e.x, e.y + e.it.vis.h * 0.45, e.z || 0, e.it.vis.h * 0.5); });
  }
  say(text, delay = 0) {
    if (!text) return;
    if (this.t + delay - this.voiceT < 1.2) delay = this.voiceT + 1.2 - this.t;
    this.voiceT = this.t + delay;
    this.later(delay, () => Snd.say(text, { rate: 1.1, pitch: 1.1 }));
  }
  // ふうせん：ふわふわ飛んでいく（ときどき われる）
  floatAway(items) {
    const S = this.S;
    items.forEach((e, i) => {
      const t0 = this.t + (items.length - 1 - i) * 0.04 * this.rnd() + this.rnd() * 0.5;
      const vy = S.vis.h * (0.5 + this.rnd() * 0.6), ph0 = this.rnd() * TAU, x0 = e.x;
      const pop = items.length > 2 && this.rnd() < 0.12;
      const a = { busy: true, update: dt => {
        if (this.t < t0) return;
        const t = this.t - t0;
        e.y += vy * Math.min(1, t) * dt;
        e.x = x0 + Math.sin(t * 1.3 + ph0) * S.vis.w * 0.6 + t * S.vis.w * 0.15;
        e.rot = Math.sin(t * 1.3 + ph0 + 1) * 0.12;
        if (pop && t > 1.2) { e.hidden = true; Snd.balloonPop(); this.fx.chips(e.x, e.y, 0, S.vis.w * 0.5, 'rgb(220,40,50)', 10, this.g); this.agents.splice(this.agents.indexOf(a), 1); return; }
        if (t > 6) { a.busy = false; }
      } };
      this.agents.push(a);
    });
    this.later(0.4, () => Snd.whoosh(0.15));
    this.minT = 5;
  }
  // ロケット：ひとつずつ発射
  launchAll(items) {
    const S = this.S;
    Snd.rumble(3, 0.45);
    items.forEach((e, i) => {
      const t0 = this.t + 0.4 + (this.rnd() * 1.2) + i * 0.05;
      let vy = 0;
      const a = { busy: true, update: dt => {
        if (this.t < t0) { e.x = e.home.x + (this.rnd() - 0.5) * S.vis.w * 0.02; return; }
        vy += this.g * 0.6 * dt;
        e.y += vy * dt;
        if (this.rnd() < dt * 30) this.fx.dust(e.x, e.y - S.vis.h * 0.5, 0, S.vis.w * 0.8, 2, '230,225,220');
        if (this.rnd() < dt * 20) this.fx.add({ k: 'dust', x: e.x, y: e.y - S.vis.h * 0.5, z: 0, vy: -S.vis.h * 0.5, r0: S.vis.w * 0.2, r1: S.vis.w * 0.5, life: 0.3, col: '255,180,80', a0: 0.9, drag: 1 });
        if (this.t - t0 > 6) { e.hidden = true; a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
      } };
      this.agents.push(a);
    });
    this.sh.shake = 6;
    this.later(0.5, () => Snd.whoosh(0.4));
  }
  // アイス：とけて、くずれて、水たまり
  meltStack(items) {
    const S = this.S, N = items.length, t0 = this.t;
    const pud = this.puddle(items[0].x, 0, S.vis.w * 0.4, S.vis.w * (0.8 + Math.sqrt(N) * 0.6), [250, 238, 215], 0.35);
    const lean = this.dir;
    const a = { busy: true, update: dt => {
      const k = clamp((this.t - t0) / 4.5, 0, 1);
      let base = 0;
      items.forEach((e, i) => {
        const ki = clamp(k * 1.4 - (i / N) * 0.3, 0, 1);
        e.sq = 1 - 0.68 * smooth(ki);
        e.sx2 = 1 + 0.5 * smooth(ki);
        e.y = base + S.vis.h / 2;
        base += S.vis.uh * e.sq * 0.92;
        e.x = e.home.x + lean * Math.pow(i / N, 1.4) * smooth(k) * S.vis.w * 0.6 * Math.min(4, N);
        e.rot = -lean * smooth(k) * 0.15 * (i / N);
        e.tint = 'rgb(255,246,230)'; e.tintA = 0.25 * k; e.tintOp = 'soft-light';
      });
      if (this.rnd() < dt * 3) Snd.squish(0.12);
      if (k >= 1) { a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
    } };
    this.agents.push(a);
    this.later(0.3, () => this.fx.steam(items[N - 1].x, items[N - 1].y, 0, S.vis.h, 3));
    this.minT = 5;
    void pud;
  }
  meltRow(items) {
    const S = this.S, t0 = this.t;
    for (const e of items) this.puddle(e.x, (e.base || 0), S.vis.w * 0.2, S.vis.w * 0.7, [250, 238, 215], 0.25);
    const a = { busy: true, update: dt => {
      const k = smooth((this.t - t0) / 4);
      for (const e of items) {
        e.sq = 1 - 0.6 * k; e.sx2 = 1 + 0.35 * k;
        e.y = (e.base || 0) + S.vis.h / 2;
        e.tint = 'rgb(255,246,230)'; e.tintA = 0.25 * k; e.tintOp = 'soft-light';
      }
      if (k >= 1) { a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
    } };
    this.agents.push(a);
    this.minT = 4.5;
  }
  // ねこ・いぬ・あり：上からとびおりて逃げる
  fleeStack(items, dir) {
    const S = this.S, N = items.length;
    if (S.voice) this.say(S.voice, 0.2);
    for (let i = N - 1; i >= 0; i--) {
      const e = items[i];
      const delay = 0.3 + (N - 1 - i) * Math.max(0.05, 0.35 / Math.sqrt(N)) + this.rnd() * 0.15;
      this.later(delay, () => this.hop(e, (this.rnd() < 0.75 ? dir : -dir), true));
    }
    this.minT = 5;
  }
  fleeRow(items, push) {
    const S = this.S;
    if (S.voice) this.say(S.voice, 0.2);
    items.forEach((e, i) => this.later(0.2 + this.rnd() * 1.0, () => {
      const d = push ? push.dir : (this.rnd() < 0.5 ? -1 : 1);
      if ((e.base || 0) > S.vis.h * 0.2) this.hop(e, d, true);
      else this.walk(e, d, 2.2 + this.rnd(), false);
    }));
    this.minT = 4;
  }
  jumpDown(items, opt) {
    const S = this.S;
    if (S.voice) this.say(S.voice, 0.2);
    items.forEach((e, i) => this.later(0.2 + i * 0.12 + this.rnd() * 0.4, () => this.hop(e, e.x < 0 ? -1 : 1, opt.walk)));
    this.minT = 5;
  }
  // ぴょんととびおりる（放物線）→ 走っていく
  hop(e, dir, run) {
    const S = e.it;
    const y0 = e.y, x0 = e.x;
    const land = S.vis.h / 2;
    const vy0 = Math.sqrt(2 * this.g * S.vis.h * 0.6);
    const dist = S.vis.w * (0.8 + this.rnd() * 1.5) + (y0 - land) * 0.15;
    const T = (vy0 + Math.sqrt(vy0 * vy0 + 2 * this.g * Math.max(0, y0 - land))) / this.g;
    const t0 = this.t;
    e.flip = (dir > 0) !== (S.face === 1);
    const a = { busy: true, update: dt => {
      const t = this.t - t0;
      if (t >= T) {
        e.x = x0 + dir * dist; e.y = land; e.rot = 0;
        this.agents.splice(this.agents.indexOf(a), 1);
        if (this.rnd() < 0.4) this.fx.dust(e.x, 0, e.z || 0, S.vis.w * 0.5, 3);
        if (this.sndCount < 8) { this.sndCount++; Snd.pop(0.6 + this.rnd() * 0.3, 0.12); }
        if (run) this.walk(e, dir, 2 + this.rnd() * 1.5, false);
        return;
      }
      e.x = x0 + dir * dist * (t / T);
      e.y = y0 + vy0 * t - this.g * t * t / 2;
      e.rot = -dir * Math.sin(t / T * Math.PI) * 0.25;
    } };
    this.agents.push(a);
  }
  // 人：その場でぴょんぴょん（よろこぶ）
  cheer(items) {
    const S = this.S;
    items.forEach((e, i) => {
      const t0 = this.t + this.rnd() * 0.5, f = 2.4 + this.rnd();
      const a = { busy: false, update: dt => {
        const t = this.t - t0; if (t < 0) return;
        e.y = (e.base || 0) + S.vis.h / 2 + Math.abs(Math.sin(t * f)) * S.vis.h * 0.15 * Math.max(0, 1 - t / 4);
      } };
      this.agents.push(a);
      if (i % 4 === 0) this.later(0.6 + this.rnd(), () => this.fx.hearts(e.x, e.y + S.vis.h * 0.5, 0, S.vis.h * 0.3, 2));
    });
    this.say(S.voice === 'こらー！' ? 'わーい！' : 'わーい！', 0.3);
    this.minT = 4;
  }
  wander(items) {
    items.forEach(e => this.later(this.rnd() * 1.2, () => this.walk(e, this.rnd() < 0.5 ? -1 : 1, 0.5 + this.rnd() * 0.4, false)));
    this.minT = 5;
  }
  driveOff(items) {
    items.forEach((e, i) => this.later(0.3 + this.rnd() * 0.8, () => { if (i % 3 === 0) Snd.honk(); this.walk(e, this.rnd() < 0.5 ? -1 : 1, 3, true); }));
    this.minT = 4.5;
  }
  // くじらの潮ふき
  spout(e) {
    const S = e.it;
    const a = { busy: false, t0: this.t, update: dt => {
      const t = this.t - a.t0;
      if (t > 2.5) { this.agents.splice(this.agents.indexOf(a), 1); return; }
      if (this.rnd() < dt * 40) this.fx.add({ k: 'drop', x: e.x + S.vis.w * 0.2 * (S.face === 1 ? 1 : -1) * (e.flip ? -1 : 1), y: e.y + S.vis.h * 0.4, z: 0, vx: (this.rnd() - 0.5) * S.vis.h * 0.6, vy: S.vis.h * (2.5 + this.rnd()), g: this.g, r0: S.vis.h * 0.03, life: 3, hitFloor: true });
    } };
    this.agents.push(a);
    Snd.pfft(0.4);
  }
  // 水に入る（上に並べたとき、入れ物の水面）
  intoWater(items, k) {
    const S = this.S, B = this.B;
    const surf = B.vis.uh * 0.93;
    const sink = S.heavy || S.kind === 'vehicle' || S.kind === 'building' || S.id === 'block' && false || S.id === 'pudding' || S.id === 'cup' || S.id === 'bucket';
    const floats = !sink && (S.mat === 'round' || S.mat === 'floaty' || S.mat === 'soft' || S.id === 'block' || S.id === 'futon');
    items.forEach((e, i) => {
      const t0 = this.t + 0.2 + this.rnd() * 0.6;
      let splashed = false;
      const a = { busy: true, update: dt => {
        const t = this.t - t0; if (t < 0) return;
        if (!splashed && t > 0.05) { splashed = true; if (this.sndCount < 8) { this.sndCount++; Snd.splash(0.3, 0.25); } this.fx.splash(e.x, surf, 0, S.vis.w * 0.5, 8, this.g); }
        if (k === 'liquid') { e.alpha = Math.max(0, 1 - t / 1.5); if (t > 1.6) { e.hidden = true; a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); } return; }
        if (k === 'flee' || k === 'person' || k === 'beast') {
          // ばしゃばしゃ泳いで、外へ出る
          e.y = surf + Math.sin(t * 6) * S.vis.h * 0.05 - S.vis.h * 0.15;
          if (this.rnd() < dt * 4) this.fx.splash(e.x, surf, 0, S.vis.w * 0.3, 3, this.g);
          e.tint = 'rgb(70,100,140)'; e.tintA = 0.25; e.tintOp = 'multiply';
          if (t > 1.5 + i * 0.1) { a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); this.hop(e, e.x < 0 ? -1 : 1, true); }
          return;
        }
        if (floats) { e.y = surf - S.vis.h * 0.25 + Math.sin(t * 2 + i) * S.vis.h * 0.04; e.rot = Math.sin(t * 1.5 + i) * 0.08; if (t > 3) a.busy = false; return; }
        // しずむ
        e.y = surf + S.vis.h * 0.3 - t * S.vis.h * 0.6;
        e.alpha = clamp(1 - t / 1.8, 0, 1);
        if (this.rnd() < dt * 8) this.fx.bubbles(e.x, surf, 0, S.vis.w * 0.4, 1);
        if (t > 2) { e.hidden = true; a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
      } };
      this.agents.push(a);
    });
    if (k === 'liquid') this.later(1.2, () => Snd.say('まざっちゃった', { }));
    this.minT = 4.5;
  }
  // こぼれる（水）
  spill(e) {
    e.spilled = true;
    const S = e.it;
    const big = S.vis.w;
    this.fx.splash(e.x, Math.max(0.01, e.y - S.vis.h * 0.3), e.z || 0, big * 0.6, 14, this.g);
    if (this.sndCount < 10) { this.sndCount++; Snd.splash(Math.min(2, big * 2), 0.3); }
    const p = this.mainPuddle || (this.mainPuddle = this.puddle(this.sh.colX ?? e.x, 0, big * 0.5, big, [120, 170, 205], 0.5));
    p.rMax += big * 0.6 / Math.sqrt(1 + p.rMax / big);
    e.tint = 'rgb(80,120,160)'; e.tintA = 0.2; e.tintOp = 'multiply';
  }
  puddle(x, z, r0, rMax, col, a) {
    const p = { x, z, r: r0, rMax, col, a, speed: 1.2 };
    this.puddles.push(p);
    return p;
  }

  // ---------- 大きい方が動く（先に大きい方を選んだとき）----------
  planBAct(act) {
    const sh = this.sh, B = this.B, S = this.S, e = sh.bEnt;
    const toward = (sh.colX ?? (sh.items[0] ? sh.items[0].x : -1)) < e.x ? -1 : 1; // S は B のどちら側
    const push = { dir: toward, v: 0.6 };
    switch (act) {
      case 'push': {
        // 歩いていって、どん
        if (B.voice) this.say(B.voice, 0.1);
        if (sh.place === 'top') {
          // 背中のものを ぶるぶるっと ふりおとす
          const t0 = this.t + 0.3;
          const a = { busy: true, update: dt => {
            const t = this.t - t0; if (t < 0) return;
            e.rot = Math.sin(t * 28) * 0.03 * Math.max(0, 1 - t / 1.2);
            e.x = e.home.x + Math.sin(t * 31) * B.vis.w * 0.01 * Math.max(0, 1 - t / 1.2);
            if (t > 1.2) { e.rot = 0; e.x = e.home.x; a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
          } };
          this.agents.push(a);
          this.at(0.6, () => this.startS({ dir: toward, v: 0.5 }));
          return;
        }
        const dist = sh.place === 'col' ? Math.max(0, Math.abs(sh.colX - e.x) - B.vis.w / 2 - S.vis.w * 0.4) : B.vis.w * 0.15;
        this.moveB(toward, dist, 1.0, 0.2, () => { this.startS(push); Snd.thud(B.vis.h * 0.5, 0.4); });
        return;
      }
      case 'eat': {
        // たべもの：となりまで行って、ぱくっ
        const dist = sh.place === 'col' ? Math.max(0, Math.abs(sh.colX - e.x) - B.vis.w / 2 + S.vis.w * 0.3) : 0;
        this.moveB(toward, dist, 1.0, 0.2, () => this.eatSome(toward));
        return;
      }
      case 'bump': {
        // くるま：走ってきて、どーん
        Snd.honk();
        if (sh.place === 'top') { this.moveB(-toward || 1, B.vis.w * 2.5, 3, 0.3, null, true); this.later(0.8, () => this.startS({ dir: toward, v: 0.2 })); return; }
        if (sh.place === 'col') {
          const contact = Math.max(0, Math.abs(sh.colX - e.x) - B.vis.w / 2 - S.vis.w / 2);
          this.moveB(toward, contact + Math.min(B.vis.w * 0.3, S.vis.w * 3), 2.6, 0.2, null, true, () => { this.startS({ dir: toward, v: 1.2 }); Snd.thud(B.vis.h * 0.6, 0.6); this.sh.shake = 10; }, contact);
          return;
        }
        // 前に並んだもの：ボウリングのように はねとばす
        this.moveB(toward, B.vis.w * 1.6, 2.6, 0.2, null, true);
        const kick = { busy: true, update: dt => {
          const front = e.x + toward * B.vis.w / 2;
          let left = 0;
          for (const it of sh.items) {
            if (it.hidden || it.kicked) continue;
            left++;
            if ((front - it.x) * toward >= -S.vis.w / 2) {
              it.kicked = true;
              const b = this.bodyOf(it, { rest: 0.3 });
              const v = Math.sqrt(this.g * Math.max(B.vis.h, S.vis.h)) * (0.8 + this.rnd() * 0.6);
              M.Body.setVelocity(b, { x: toward * v * this.ph.u / 60, y: -v * 0.7 * this.ph.u / 60 });
              M.Body.setAngularVelocity(b, (this.rnd() - 0.5) * 0.4);
              if (this.sndCount < 8) { this.sndCount++; Snd.thud(S.vis.h, 0.3); }
            }
          }
          if (!left || this.t > 6) { kick.busy = false; this.agents.splice(this.agents.indexOf(kick), 1); }
        } };
        this.agents.push(kick);
        return;
      }
      case 'blast': {
        // ロケット：発射のいきおいで ふきとぶ
        Snd.rumble(3, 0.5);
        const t0 = this.t + 0.8; let vy = 0;
        const a = { busy: true, update: dt => {
          if (this.t < t0) { e.x = e.home.x + (this.rnd() - 0.5) * B.vis.w * 0.01; return; }
          vy += this.g * 0.3 * dt; e.y += vy * dt;
          if (this.rnd() < dt * 40) this.fx.dust(e.x + (this.rnd() - 0.5) * B.vis.w * 0.3, Math.max(0, e.y - B.vis.h * 0.5), 0, B.vis.w * 1.2, 2, '235,230,225');
          if (this.t - t0 > 5) { a.busy = false; e.hidden = true; this.agents.splice(this.agents.indexOf(a), 1); }
        } };
        this.agents.push(a);
        this.at(t0 + 0.4, () => { this.sh.shake = 12; this.startS({ dir: toward, v: 0.9 }); });
        return;
      }
      case 'wave': {
        // 水の入れ物：ざぶーんと波
        this.later(0.5, () => {
          Snd.splash(2, 0.6);
          this.fx.splash(e.x + toward * B.vis.w * 0.3, B.vis.uh, 0, B.vis.w * 0.4, 30, this.g);
          this.puddle(e.x + toward * B.vis.w * 0.7, 0, B.vis.w * 0.2, B.vis.w * 1.4, [120, 170, 205], 0.5).speed = 0.8;
          for (const it of sh.items) { it.tint = 'rgb(80,120,160)'; it.tintA = 0.22; it.tintOp = 'multiply'; }
        });
        this.at(1.0, () => this.startS({ dir: toward, v: 0.5 }));
        return;
      }
      case 'drift': {
        // ふうせん：ふわっと飛んでいく
        const t0 = this.t;
        const a = { busy: false, update: dt => { const t = this.t - t0; e.y += B.vis.h * 0.6 * Math.min(1, t) * dt; e.x = e.home.x + Math.sin(t * 1.2) * B.vis.w * 0.4; e.rot = Math.sin(t * 1.2 + 1) * 0.1; } };
        this.agents.push(a);
        this.later(1.2, () => this.startS(null));
        return;
      }
      case 'flop': {
        // やわらかい B：ぱたんと たおれかかる
        const t0 = this.t + 0.3, r1 = -toward * 1.2;
        const a = { busy: false, update: dt => {
          const k = clamp((this.t - t0) / 0.8, 0, 1), kk = k * k;
          e.rot = r1 * kk;
          // 底のはしを支点に
          const piv = e.home.x + toward * B.vis.w / 2;
          const cx = e.home.x - piv, cy = B.vis.h / 2;
          const c = Math.cos(e.rot), s = Math.sin(e.rot);
          e.x = piv + cx * c - cy * s; e.y = cx * s + cy * c;
          if (k >= 1) this.agents.splice(this.agents.indexOf(a), 1);
        } };
        this.agents.push(a);
        this.at(1.0, () => { Snd.squish(0.5); this.startS({ dir: toward, v: 0.6 }); });
        return;
      }
      default:
        this.at(0.5, () => this.startS(null));
    }
  }
  // B を横に動かす（歩く・走る）
  moveB(dir, dist, speedK, delay, onArrive, drive = false, onHit, hitAt) {
    const e = this.sh.bEnt, B = this.B;
    const t0 = this.t + delay, x0 = e.x;
    const v = speedK * Math.max(B.vis.w * 0.5, B.vis.h * 0.4);
    e.flip = (dir > 0) !== (B.face === 1);
    let hit = false, ph = 0;
    const a = { busy: true, update: dt => {
      if (this.t < t0) return;
      const t = this.t - t0;
      const d = Math.min(dist, v * t * Math.min(1, t * 2));
      e.x = x0 + dir * d;
      ph += dt * 8;
      if (!drive && B.mat === 'living') { e.y = e.home.y + Math.abs(Math.sin(ph)) * B.vis.h * 0.015; e.rot = Math.sin(ph) * 0.02; }
      if (this.bb) M.Body.setPosition(this.bb, { x: this.bb.position.x + (e.x - (this.lastBx ?? x0)) * this.ph.u, y: this.bb.position.y });
      this.lastBx = e.x;
      if (onHit && !hit && d >= (hitAt ?? dist * 0.55)) { hit = true; onHit(); }
      if (d >= dist) {
        a.busy = false; this.agents.splice(this.agents.indexOf(a), 1);
        e.y = e.home.y; e.rot = 0;
        if (onArrive) onArrive();
      }
    } };
    this.agents.push(a);
  }
  // B が 小さい方を食べる
  eatSome(toward) {
    const sh = this.sh, S = this.S, B = this.B, e = sh.bEnt;
    const items = sh.items.filter(x => !x.hidden);
    const n = Math.min(items.length, 1 + Math.floor(this.rnd() * 3));
    if (sh.place === 'col') {
      // だるま落とし：下から食べると、上がすとんと落ちる
      for (let k = 0; k < n; k++) {
        this.later(0.2 + k * 0.9, () => {
          const alive = sh.items.filter(x => !x.hidden && !x.eaten);
          if (!alive.length) return;
          const it = alive[0];
          it.eaten = true; it.hidden = true;
          Snd.munch(); this.fx.chips(it.x, it.y, 0, S.vis.w * 0.6, rgb(S.spr.avg), 8, this.g);
          e.sq = 0.97;
          this.later(0.15, () => { e.sq = 1; });
          // 上が落ちる
          const rest = sh.items.filter(x => !x.hidden);
          const drop = { busy: true, t0: this.t, from: rest.map(r => r.y), update: dt => {
            const t = this.t - drop.t0;
            const d = Math.min(S.vis.uh, this.g * t * t / 2);
            rest.forEach((r, i) => { r.y = drop.from[i] - d; });
            if (d >= S.vis.uh) { drop.busy = false; this.agents.splice(this.agents.indexOf(drop), 1); Snd.thud(S.vis.h, 0.2); }
          } };
          this.agents.push(drop);
        });
      }
      this.later(0.4 + n * 0.9, () => this.fx.hearts(e.x, e.y + B.vis.h * 0.4, 0, B.vis.h * 0.2, 3));
      this.later(0.8 + n * 0.9, () => { const rest = sh.items.filter(x => !x.hidden); rest.forEach(r => { r.home2 = r.y; }); this.startS({ dir: -toward, v: 0.2 }); });
      return;
    }
    // ならべたもの：近いものから食べる
    const near = items.slice().sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x)).slice(0, n + 2);
    near.forEach((it, k) => this.later(0.2 + k * 0.6, () => { it.hidden = true; it.eaten = true; Snd.munch(); this.fx.chips(it.x, it.y, 0, S.vis.w * 0.6, rgb(S.spr.avg), 8, this.g); }));
    this.later(0.6 + near.length * 0.6, () => this.fx.hearts(e.x, e.y + B.vis.h * 0.4, 0, B.vis.h * 0.2, 3));
    this.minT = 3 + near.length * 0.6;
  }

  // ---------- ひろさ：持ち上げた B がおりてくる ----------
  planGrid() {
    const sh = this.sh, B = this.B, S = this.S, e = sh.bEnt;
    this.timeline = [];
    const k = this.kS;
    const all = this.gridEnts();
    if (B.mat === 'floaty') {
      // ふうせんは おりてこない：とんでいく
      const a = { busy: false, update: dt => { e.y += B.vis.h * 0.7 * dt; e.x += Math.sin(this.t) * B.vis.w * 0.2 * dt; } };
      this.agents.push(a);
      this.minT = 3.5;
      if (S.mat === 'living') this.later(1.2, () => this.fx.hearts(0, S.vis.h, 0, S.vis.h, 4));
      return;
    }
    // にげる子は、おりてくる前に にげる
    if (k === 'flee' || k === 'person' || k === 'beast') {
      if (S.voice) this.say(k === 'person' ? 'わー！' : S.voice, 0.1);
      this.later(0.1, () => this.scatter(all, 2.2));
    }
    if (k === 'float') this.later(0.1, () => this.popAll(all, 1.2));
    const t0 = 0.6 + (k === 'flee' || k === 'person' || k === 'beast' ? 0.8 : 0);
    const y0 = e.y, rest = B.vis.h / 2;
    const soft = k === 'soft';
    const land = rest + (soft ? S.vis.h * 0.35 : k === 'rigid' || k === 'vehicle' || k === 'building' ? S.vis.h * 0.9 : 0);
    let vy = 0, landed = false, bounce = 0;
    const a = { busy: true, update: dt => {
      if (this.t < t0) return;
      if (!landed) {
        vy += this.g * dt; e.y -= vy * dt;
        if (e.y <= land) {
          e.y = land; landed = true;
          this.gridImpact(all, k, vy);
          bounce = soft ? vy * 0.35 : 0;
          if (bounce) Snd.boing(0.7);
          vy = 0;
        }
      } else if (bounce > 0) {
        e.y += bounce * dt; bounce -= this.g * dt;
        if (e.y <= land) { e.y = land; bounce = 0; }
      } else { a.busy = false; }
      // つぶれ（B の着地）
      e.sq = landed ? 1 - 0.04 * Math.exp(-(this.t - t0) * 4) * Math.sin((this.t - t0) * 20) : 1;
    } };
    this.agents.push(a);
    void y0;
  }
  gridEnts() {
    const sh = this.sh;
    if (sh.rows) return sh.rows;
    return sh.items;
  }
  gridImpact(all, k, vy) {
    const sh = this.sh, B = this.B, S = this.S, e = sh.bEnt;
    const big = B.vis.w;
    this.sh.shake = Math.min(20, 4 + B.vis.h * 2);
    switch (k) {
      case 'soft':
        Snd.squish(0.6);
        for (const x of all) { x.sq = 0.5; x.y = (x.type ? 0 : S.vis.h * 0.25); }
        this.fx.dust(e.x, 0, 0, big * 0.4, 6, '240,240,240');
        break;
      case 'liquid':
        Snd.splash(3, 0.7);
        this.fx.splash(e.x, 0.01, 0, big * 0.4, 40, this.g);
        this.puddle(e.x, 0, big * 0.6, big * 1.4, [120, 170, 205], 0.5);
        for (const x of all) { x.alpha = 0; x.hidden = true; }
        e.tint = 'rgb(80,120,160)'; e.tintA = 0.2; e.tintOp = 'multiply';
        break;
      case 'melt':
        Snd.squish(0.6);
        this.puddle(e.x, 0, big * 0.6, big * 1.1, [250, 238, 215], 0.5);
        for (const x of all) { x.hidden = true; }
        break;
      case 'round':
        Snd.thud(B.vis.h, 0.6);
        this.scatter(all, 3.5, true);
        break;
      case 'float':
        Snd.thud(B.vis.h, 0.5);
        break;
      case 'flee': case 'person': case 'beast':
        Snd.thud(B.vis.h, 0.7);
        this.fx.dust(e.x, 0, 0, big * 0.5, 10);
        break;
      default:
        // かたいものの上：のっかって かたむく
        Snd.thud(B.vis.h, 0.7);
        if (S.kind === 'vehicle') { for (const x of all) { x.sq = 0.75; x.y = (x.type ? 0 : S.vis.h * 0.375); } Snd.honk(); }
        e.rot = (this.rnd() - 0.5) * 0.12;
        this.fx.dust(e.x, 0, 0, big * 0.5, 8);
        if (S.kind === 'building') this.fx.chips(e.x, S.vis.h, 0, big * 0.3, 'rgb(180,170,160)', 20, this.g);
    }
    if (B.voice && B.mat === 'living' && (k === 'rigid' || k === 'vehicle')) this.say(B.voice, 0.3);
  }
  // ちらばる（にげる・ころがる）
  scatter(all, speed, roll) {
    const S = this.S, sh = this.sh;
    for (const x of all) {
      if (x.type === 'row') {
        // 列ごと：うすれて、かわりに何匹か走る
        const r = x;
        const fade = { busy: false, t0: this.t, update: dt => { r.alpha = Math.max(0, 1 - (this.t - fade.t0) / 0.8); if (r.alpha <= 0) { r.hidden = true; this.agents.splice(this.agents.indexOf(fade), 1); } } };
        this.agents.push(fade);
        continue;
      }
      const cx = sh.bEnt.x, dx = x.x - cx, dz = (x.z || 0);
      const d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d;
      const v = speed * Math.max(S.vis.w, S.vis.h * 0.5) * (0.7 + this.rnd() * 0.6);
      if (S.mat === 'living' || S.kind === 'person') x.flip = (ux > 0) !== (S.face === 1);
      let ph = this.rnd() * TAU;
      const a = { busy: false, t0: this.t + this.rnd() * 0.3, update: dt => {
        if (this.t < a.t0) return;
        x.x += ux * v * dt; x.z = (x.z || 0) + uz * v * dt * 0.6;
        ph += dt * 10;
        if (roll) x.rot = (x.rot || 0) - ux * v * dt / Math.max(1e-6, S.vis.w / 2);
        else x.y = S.vis.h / 2 + Math.abs(Math.sin(ph)) * S.vis.h * 0.05;
        if (this.t - a.t0 > 5) { x.hidden = true; this.agents.splice(this.agents.indexOf(a), 1); }
      } };
      this.agents.push(a);
    }
    if (sh.rows) this.spawnRunners(sh.foot, 40, speed, roll);
    this.minT = 4;
  }
  // 代わりに走る子（多すぎて1つずつ描けないとき）
  spawnRunners(foot, n, speed, roll) {
    const S = this.S, sh = this.sh;
    for (let i = 0; i < n; i++) {
      const x0 = foot.x0 + this.rnd() * (foot.x1 - foot.x0), z0 = foot.z0 + this.rnd() * (foot.z1 - foot.z0);
      const e = { it: S, x: x0, y: S.vis.h / 2, z: z0, lit: sh.litS, order: 50, role: 'runner' };
      const dx = x0 - sh.bEnt.x, d = Math.hypot(dx, z0) || 1;
      const ux = dx / d, uz = z0 / d;
      const v = speed * Math.max(S.vis.w, S.vis.h * 0.5) * (0.7 + this.rnd() * 0.6);
      e.flip = (ux > 0) !== (S.face === 1);
      e.update = dt => {
        e.x += ux * v * dt; e.z += uz * v * dt * 0.6;
        if (roll) e.rot = (e.rot || 0) - ux * v * dt / (S.vis.w / 2);
      };
      this.addEnt(e);
    }
  }
  popAll(all, dur) {
    const S = this.S;
    let k = 0;
    for (const x of all) {
      if (x.type) { this.later(0.2 + this.rnd() * dur, () => { x.hidden = true; Snd.balloonPop(); }); continue; }
      this.later(0.2 + this.rnd() * dur, () => { x.hidden = true; if (k++ < 12) Snd.balloonPop(); this.fx.chips(x.x, x.y, x.z || 0, S.vis.w * 0.5, 'rgb(220,40,50)', 8, this.g); });
    }
  }

  // ---------- かさ：形の中のものが、ほんとうは こぼれる ----------
  planMass() {
    const sh = this.sh, B = this.B, S = this.S, e = sh.bEnt, mass = sh.mass;
    this.timeline = [];
    const k = this.kS;
    const t0 = this.t;
    // B はほんものに（すけるのをやめる）
    const solid = { busy: false, update: dt => { e.ghost = Math.max(0, 1 - (this.t - t0) / 0.6); } };
    this.agents.push(solid);
    const V = B.vis.w * B.vis.h; // 見かけの面積
    if (k === 'liquid') {
      this.later(0.3, () => { Snd.splash(3, 0.8); this.fx.splash(0, B.vis.h * 0.3, 0, B.vis.w * 0.5, 50, this.g); this.puddle(0, 0, B.vis.w * 0.4, B.vis.w * 1.8, [120, 170, 205], 0.55).speed = 0.7; });
      this.drainMass(0.3, 1.0);
      e.tint = 'rgb(80,120,160)'; e.tintA = 0.18; e.tintOp = 'multiply';
      return;
    }
    if (k === 'float') {
      this.drainMass(0.2, 2.0);
      this.later(0.2, () => this.spawnFloaters(30));
      return;
    }
    if (k === 'melt') {
      this.drainMass(0.2, 2.5);
      this.later(0.4, () => this.puddle(0, 0, B.vis.w * 0.3, B.vis.w * 1.2, [250, 238, 215], 0.6));
      return;
    }
    if (k === 'flee' || k === 'person' || k === 'beast') {
      this.drainMass(0.2, 1.2);
      if (S.voice) this.say(k === 'person' ? 'わー！' : S.voice, 0.2);
      this.later(0.2, () => this.spawnRunners({ x0: -B.vis.w / 2, x1: B.vis.w / 2, z0: -B.d / 2, z1: B.d / 2 }, 50, 2.5, false));
      return;
    }
    // こぼれて山になる
    this.drainMass(0.2, 1.4);
    // 安息角くらいの円すいの山（高さは大きい方の6わりまで）
    const hp = Math.min(B.vis.h * 0.6, Math.cbrt(3 * V * 0.36 / Math.PI)), R = Math.max(B.vis.w * 0.3, Math.sqrt(3 * V / (Math.PI * hp)));
    const heap = this.heap(0, -B.d * 0.25 - S.d, R, hp);
    void heap;
    this.later(0.2, () => { Snd.rumble(1.5, 0.3); this.fx.dust(0, 0, -B.d * 0.3, R * 0.6, 10); });
    this.later(0.5, () => this.spawnRollers(R, hp, k === 'round' ? 26 : 12));
    if (B.mat === 'living' && S.food) {
      this.later(2.4, () => { Snd.munch(); this.fx.hearts(e.x, e.y + B.vis.h * 0.4, 0, B.vis.h * 0.2, 3); });
      this.later(3.2, () => { Snd.munch(); heap.kMax = 0.85; });
    } else if (B.mat === 'living' && B.voice) this.say(B.voice, 1.6);
    else if (B.kind === 'person') this.say(B.voice || 'もう！', 1.6);
  }
  drainMass(delay, dur) {
    const mass = this.sh.mass, t0 = this.t + delay;
    const a = { busy: true, update: dt => {
      const k = clamp((this.t - t0) / dur, 0, 1);
      mass.fill = 1 - smooth(k);
      if (k >= 1) { mass.hidden = true; a.busy = false; this.agents.splice(this.agents.indexOf(a), 1); }
    } };
    this.agents.push(a);
  }
  heap(x, z, R, hp) {
    const sh = this.sh, S = this.S, self = this;
    const h = { x, z, R, hp, k: 0, kMax: 1, speed: 1.4 };
    this.heaps.push(h);
    const ent = { type: 'heap', it: S, x, y: 0, z, order: 60, role: 'heap', noShadow: true,
      draw: (g, Rr) => self.drawHeap(g, Rr, h) };
    this.addEnt(ent);
    return h;
  }
  drawHeap(g, R, h) {
    const cam = R.cam, S = this.S;
    const k = h.k;
    if (k < 0.01) return;
    const hp = h.hp * k, Rr = h.R * Math.sqrt(k);
    const X0 = cam.X(h.x - Rr, h.z), X1 = cam.X(h.x + Rr, h.z), Yb = cam.Y(0, h.z), Yt = cam.Y(hp, h.z);
    if (X1 - X0 < 2) return;
    g.save();
    g.beginPath();
    g.moveTo(X0, Yb);
    for (let i = 0; i <= 32; i++) {
      const u = i / 32 * 2 - 1;
      const y = hp * Math.pow(Math.max(0, 1 - u * u), 0.75) * (1 + 0.04 * Math.sin(i * 2.3));
      g.lineTo(cam.X(h.x + u * Rr, h.z), cam.Y(y, h.z));
    }
    g.closePath();
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
    g.fillStyle = rgb(S.spr.avg.map(v => v / 255 * 0.8)); g.fill();
    g.restore();
    g.clip();
    const px = cam.s * cam.k(h.z);
    const uw = S.vis.w * px, uh = S.vis.uh * px;
    const tile = itemTile(S, this.sh.litS, uw * R.dpr, 'pile');
    const pat = g.createPattern(tile.canvas, 'repeat');
    g.translate(X0, Yt);
    g.scale(uw / tile.uw, uh / tile.uh);
    g.fillStyle = pat;
    g.fillRect(0, 0, (X1 - X0) / (uw / tile.uw), (Yb - Yt) / (uh / tile.uh) + 2);
    g.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    const sh2 = g.createLinearGradient(0, Yt, 0, Yb);
    sh2.addColorStop(0, 'rgba(255,255,255,0.12)'); sh2.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = sh2; g.fillRect(X0, Yt, X1 - X0, Yb - Yt);
    g.restore();
  }
  spawnRollers(R, hp, n) {
    const S = this.S, sh = this.sh;
    const z = -this.B.d * 0.25 - S.d;
    for (let i = 0; i < n; i++) {
      const dir = this.rnd() < 0.5 ? -1 : 1;
      const x0 = dir * R * (0.3 + this.rnd() * 0.6);
      const e = { it: S, x: x0, y: S.vis.h / 2 + hp * 0.3 * this.rnd(), z: z - this.rnd() * R * 0.3, lit: sh.litS, order: 61, role: 'roller', rot: 0 };
      const v = (0.5 + this.rnd()) * Math.max(S.vis.w, R * 0.12) * (S.mat === 'round' ? 2 : 0.8);
      let vx = dir * v, vy = 0;
      e.update = dt => {
        vy -= this.g * dt; e.y += vy * dt;
        if (e.y < S.vis.h / 2) { e.y = S.vis.h / 2; vy = -vy * (S.bouncy ? 0.6 : 0.1); }
        e.x += vx * dt; vx *= Math.exp(-dt * (S.mat === 'round' ? 0.3 : 2.5));
        if (S.mat === 'round') e.rot -= vx * dt / (S.vis.w / 2);
        else e.rot = clamp((e.rot || 0) - dir * dt * 2, -0.6, 0.6) * Math.exp(-dt);
      };
      this.addEnt(e);
    }
  }
  spawnFloaters(n) {
    const S = this.S, B = this.B, sh = this.sh;
    for (let i = 0; i < n; i++) {
      const e = { it: S, x: (this.rnd() - 0.5) * B.vis.w * 0.8, y: this.rnd() * B.vis.h, z: (this.rnd() - 0.5) * B.d, lit: sh.litS, order: 62, role: 'floater', alpha: 0 };
      const vy = S.vis.h * (0.6 + this.rnd()), ph0 = this.rnd() * TAU, x0 = e.x, t0 = this.t;
      e.update = dt => { const t = this.t - t0; e.alpha = Math.min(1, t * 2); e.y += vy * dt; e.x = x0 + Math.sin(t * 1.3 + ph0) * S.vis.w; e.rot = Math.sin(t + ph0) * 0.1; };
      this.addEnt(e);
    }
    Snd.whoosh(0.3);
  }
  addEnt(e) { this.extra.push(e); this.sh.ents.push(e); }

  // ---------- 同じくらい：ふたりのやりとり ----------
  planSame() {
    const sh = this.sh, a = sh.items[0], b = sh.bEnt;
    this.timeline = [];
    const A = a.it, Bi = b.it;
    if (A.mat === 'living' && Bi.mat === 'living') {
      // なかよし：ぴょん、ハート
      for (const [e, d] of [[a, 1], [b, -1]]) {
        e.flip = (d > 0) !== (e.it.face === 1);
        const t0 = this.t + 0.3 + (d > 0 ? 0 : 0.25);
        const ag = { busy: false, update: dt => { const t = this.t - t0; if (t < 0 || t > 2) return; e.y = e.home.y + Math.abs(Math.sin(t * 5)) * e.it.vis.h * 0.12; } };
        this.agents.push(ag);
      }
      this.later(0.8, () => this.fx.hearts((a.x + b.x) / 2, Math.max(A.vis.h, Bi.vis.h) * 1.1, 0, Math.max(A.vis.h, Bi.vis.h) * 0.3, 5));
      this.later(0.6, () => Snd.sparkle(5));
      if (A.voice) this.say(A.voice, 0.3);
      this.minT = 3;
      return;
    }
    if (A.kind === 'vehicle' && Bi.kind === 'vehicle') {
      Snd.honk();
      this.later(0.4, () => Snd.honk());
      this.later(0.8, () => { this.walk(a, -1, 3, true); this.walk(b, 1, 3, true); });
      this.minT = 3.5;
      return;
    }
    if (A.mat === 'liquid' && Bi.mat === 'liquid') {
      this.later(0.4, () => { Snd.splash(1, 0.5); this.fx.splash((a.x + b.x) / 2, Math.min(A.vis.h, Bi.vis.h) * 0.8, 0, A.vis.w * 0.5, 20, this.g); this.puddle((a.x + b.x) / 2, 0, A.vis.w * 0.3, (A.vis.w + Bi.vis.w), [120, 170, 205], 0.45); });
      this.minT = 3;
      return;
    }
    if (A.food && Bi.mat === 'living' || Bi.food && A.mat === 'living') {
      const eater = A.food ? b : a, food = A.food ? a : b;
      this.later(0.5, () => { Snd.munch(); food.hidden = true; this.fx.chips(food.x, food.y, 0, food.it.vis.w * 0.5, rgb(food.it.spr.avg), 10, this.g); });
      this.later(1.2, () => this.fx.hearts(eater.x, eater.y + eater.it.vis.h * 0.5, 0, eater.it.vis.h * 0.3, 3));
      this.minT = 3;
      return;
    }
    // ぶつかりっこ：物理で
    this.later(0.3, () => {
      const ph = this.physics();
      for (const [e, d] of [[a, 1], [b, -1]]) {
        const bd = this.bodyOf(e, { rest: e.it.bouncy ? 0.7 : 0.2 });
        M.Body.setVelocity(bd, { x: d * Math.sqrt(this.g * e.it.vis.h) * 0.8 * ph.u / 60, y: 0 });
      }
    });
  }

  // ---------- たくさんすぎるとき（模様で描いた柱・列）----------
  lodToChunks() {
    // 柱を いくつかのかたまりにして物理でたおす
    const sh = this.sh, L = sh.lod, S = this.S;
    if (L.type !== 'column') return;
    const n = L.n, K = clamp(Math.round(Math.sqrt(n) * 0.8), 8, 28);
    const per = n / K;
    L.hidden = true;
    this.chunks = [];
    for (let i = 0; i < K; i++) {
      const e = { it: S, x: L.x, y: (i + 0.5) * per * S.vis.uh, z: 0, rot: 0, role: 'chunk', order: 12, n: per, noShadow: true };
      const self = this;
      e.draw = (g, R) => self.drawChunk(g, R, e);
      this.chunks.push(e); this.addEnt(e);
    }
  }
  lodReact(push) {
    const sh = this.sh, S = this.S, k = this.kS;
    if (sh.lod.type === 'row') {
      // 列：模様のまま反応
      const r = sh.lod;
      const t0 = this.t;
      if (k === 'float') { const a = { busy: false, update: dt => { r.y += S.vis.h * 0.8 * dt; r.alpha = Math.max(0, 1 - (this.t - t0) / 5); } }; this.agents.push(a); return; }
      if (k === 'liquid' || k === 'melt') {
        const xc = r.x0 + r.n * S.vis.w / 2, len = r.n * S.vis.w;
        this.puddle(xc, 0, len * 0.3, len * 0.6, k === 'liquid' ? [120, 170, 205] : [250, 238, 215], 0.5);
        Snd.splash(2, 0.5);
        const a = { busy: false, update: dt => { r.alpha = Math.max(0, 1 - (this.t - t0) / 1.5); } }; this.agents.push(a);
        return;
      }
      if (k === 'flee' || k === 'person' || k === 'beast' || k === 'vehicle' || k === 'round') {
        const a = { busy: false, update: dt => { r.alpha = Math.max(0, 1 - (this.t - t0) / 1.2); } }; this.agents.push(a);
        this.spawnRunners({ x0: r.x0, x1: r.x0 + r.n * S.vis.w, z0: -S.d, z1: S.d }, 40, 2.5, k === 'round');
        if (S.voice) this.say(S.voice, 0.2);
        return;
      }
      // かたいもの：B がゆれて、すこしくずれる
      this.sh.shake = 4;
      return;
    }
    // 柱：かたまりを物理でたおす
    const ph = this.physics();
    this.bBody();
    const dir = push ? push.dir : this.dir;
    const u = ph.u;
    if (k === 'float') { this.chunks.forEach((c, i) => { const vy = S.vis.h * (0.5 + this.rnd()); this.agents.push({ busy: false, update: dt => { c.y += vy * dt; c.x += Math.sin(this.t + i) * S.vis.w * dt; } }); }); return; }
    if (k === 'launch') { this.chunks.forEach((c, i) => { let vy = 0; const t0 = this.t + this.rnd(); this.agents.push({ busy: false, update: dt => { if (this.t < t0) return; vy += this.g * 0.5 * dt; c.y += vy * dt; if (this.rnd() < dt * 20) this.fx.dust(c.x, c.y - c.n * S.vis.uh / 2, 0, S.vis.w * 3, 1, '230,225,220'); } }); }); Snd.rumble(3, 0.5); return; }
    for (const c of this.chunks) {
      const hgt = c.n * S.vis.uh, w = S.vis.w * 0.95;
      const b = M.Bodies.rectangle(c.x * u, -c.y * u, w * u, hgt * u * 0.999, { friction: 0.6, restitution: 0.02, density: 0.001, frictionAir: 0.003 });
      b.plugin = { ent: c, off: 0, chunk: true };
      c.body = b;
      M.Composite.add(ph.world, b);
      M.Body.setVelocity(b, { x: dir * 0.25 * Math.sqrt(this.g * Math.max(hgt, c.y)) * (c.y / (this.chunks.length * hgt)) * u / 60, y: 0 });
    }
    // 地面についたら くだけて ちらばる
    this.tick = dt => {
      for (const c of this.chunks) {
        if (!c.body || c.broken) continue;
        const ang = Math.abs(((c.rot % TAU) + TAU) % TAU);
        const lying = Math.min(Math.abs(ang - Math.PI / 2), Math.abs(ang - 3 * Math.PI / 2)) < 0.5;
        if (lying && c.y < c.n * S.vis.uh * 0.5) {
          c.broken = true;
          const hgt = c.n * S.vis.uh;
          this.fx.dust(c.x, 0, 0, hgt * 0.3, 4, S.spr.avg.join(','));
          const hp = this.heaps.length < 30 ? this.heap(c.x, 0.001 * this.heaps.length, hgt * 0.55, Math.max(S.vis.h, hgt * 0.08)) : null;
          void hp;
          const fade = { busy: false, t0: this.t, update: dt2 => { c.alpha = Math.max(0, 1 - (this.t - fade.t0) / 0.6); } };
          this.agents.push(fade);
          if (this.sndCount < 10) { this.sndCount++; Snd.thud(Math.max(0.3, hgt * 0.2), 0.35); }
        }
      }
    };
    if (k === 'person' || k === 'beast' || k === 'flee') { if (S.voice) this.say(S.voice, 0.3); }
    if (k === 'liquid') this.later(1.5, () => { this.puddle(sh.colX, 0, S.vis.w * 10, this.chunks.length * S.vis.uh * 4, [120, 170, 205], 0.5); Snd.splash(3, 0.7); });
    Snd.creak(0.2);
  }
  drawChunk(g, R, c) {
    if (c.alpha === 0) return;
    const cam = R.cam, S = this.S;
    const px = cam.s * cam.k(c.z || 0);
    const uw = S.vis.w * px, uh = S.vis.uh * px, hh = c.n * uh;
    if (hh < 0.5) return;
    const X = cam.X(c.x, c.z || 0), Y = cam.Y(c.y, c.z || 0);
    const tile = itemTile(S, this.sh.litS, uw * R.dpr, 'col');
    const pat = g.createPattern(tile.canvas, 'repeat');
    g.save();
    g.globalAlpha = c.alpha == null ? 1 : c.alpha;
    g.translate(X, Y); g.rotate(-(c.rot || 0));
    g.beginPath(); g.rect(-uw / 2, -hh / 2, uw, hh); g.clip();
    g.translate(-uw / 2, hh / 2);
    g.scale(uw / tile.uw, uh / tile.uh);
    g.translate(0, -tile.canvas.height * 1000);
    g.fillStyle = pat;
    g.fillRect(0, tile.canvas.height * 1000 - hh / (uh / tile.uh) - 2, tile.canvas.width, hh / (uh / tile.uh) + 4);
    g.restore();
    // 細すぎて見えないときは、つみあげのときと同じ光の糸で見せる
    if (uw < 5) {
      const a = Math.min(1, (5 - uw) / 3) * 0.8 * (c.alpha == null ? 1 : c.alpha);
      const dx = Math.sin(c.rot || 0) * hh / 2, dy = Math.cos(c.rot || 0) * hh / 2;
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const [w, al] of [[10, 0.12], [5, 0.25], [2, 0.6]]) {
        g.strokeStyle = `rgba(255,214,120,${al * a})`; g.lineWidth = w;
        g.beginPath(); g.moveTo(X - dx, Y - dy); g.lineTo(X + dx, Y + dy); g.stroke();
      }
      g.restore();
    }
  }

  // ---------- 描画フック ----------
  drawUnder(g, R) {
    const cam = R.cam;
    for (const p of this.puddles) {
      const X = cam.X(p.x, p.z), Y = cam.Y(0, p.z);
      const rx = p.r * cam.s * cam.k(p.z);
      const ry = Math.max(1, Math.abs(cam.Y(0, p.z - p.r) - cam.Y(0, p.z + p.r)) / 2);
      if (rx < 1) continue;
      g.save();
      g.translate(X, Y); g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
      gr.addColorStop(0, rgb(p.col.map(v => v / 255), p.a));
      gr.addColorStop(0.85, rgb(p.col.map(v => v / 255), p.a * 0.85));
      gr.addColorStop(1, rgb(p.col.map(v => v / 255), 0));
      g.fillStyle = gr;
      g.beginPath();
      for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, w = 1 + 0.06 * Math.sin(a * 3 + p.x) + 0.04 * Math.sin(a * 5); g.lineTo(Math.cos(a) * rx * w, Math.sin(a) * rx * w); }
      g.fill();
      // 空のうつりこみ
      g.globalCompositeOperation = 'screen';
      const hl = g.createLinearGradient(0, -rx, 0, rx);
      hl.addColorStop(0, 'rgba(255,255,255,0.35)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.05)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl; g.beginPath(); g.ellipse(0, 0, rx * 0.9, rx * 0.9, 0, 0, TAU); g.fill();
      g.restore();
    }
  }
  shadows(sg, R, dx, dz) {
    // 山・かたまりの影（かんたんに）
    const cam = R.cam;
    for (const h of this.heaps) {
      const k = h.k; if (k < 0.05) continue;
      const Rr = h.R * Math.sqrt(k);
      const X = cam.X(h.x, h.z), Y = cam.Y(0, h.z), rx = Rr * cam.s * cam.k(h.z) * 1.1;
      sg.globalAlpha = 0.6; sg.fillStyle = '#000';
      sg.beginPath(); sg.ellipse(X, Y, Math.max(1, rx), Math.max(1, rx * 0.12), 0, 0, TAU); sg.fill();
    }
    sg.globalAlpha = 1;
  }

  // ---------- 後かたづけ（まほうにもどるとき）----------
  cleanup() {
    if (this.ph) { for (const e of this.sh.items) e.body = null; M.Engine.clear(this.ph.eng); this.ph = null; }
    for (const e of this.extra) { const i = this.sh.ents.indexOf(e); if (i >= 0) this.sh.ents.splice(i, 1); }
    this.extra = []; this.puddles = []; this.heaps = []; this.agents = []; this.timeline = [];
    if (this.sh.lod) { this.sh.lod.hidden = false; }
    for (const e of this.sh.items) { e.up = false; e.restT = 0; e.spilled = false; e.eaten = false; e.crumple = 0; e.wob = 0; e.gone = false; }
    this.sh.shake = 0;
    this.sh.finalOverride = null;
    for (const e of this.sh.items) { e.walking = false; e.kicked = false; }
  }
}

// ---------- Matter.js のつつみ ----------
class Phys {
  constructor(real, g) {
    this.real = real;
    const S = real.S;
    this.u = 40 / S.vis.h; // 小さい方の高さが 40 単位になるように
    const u = this.u;
    this.eng = M.Engine.create({ enableSleeping: false });
    this.eng.gravity.y = g * u / 1000;
    this.eng.positionIterations = 10; this.eng.velocityIterations = 8;
    this.world = this.eng.world;
    const span = Math.max(real.sh.final.x1 - real.sh.final.x0, S.vis.w * 50) * 20;
    const ground = M.Bodies.rectangle(0, 50 * 40 / 2 * 0 + 1000, span * u, 2000, { isStatic: true, friction: 0.9 });
    M.Body.setPosition(ground, { x: 0, y: 1000 });
    ground.plugin = { ground: true };
    M.Composite.add(this.world, ground);
    this.acc = 0;
    M.Events.on(this.eng, 'collisionStart', ev => {
      for (const p of ev.pairs) {
        const a = p.bodyA.parent || p.bodyA, b = p.bodyB.parent || p.bodyB;
        const rv = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y) * 60 / u;
        const ea = a.plugin && a.plugin.ent, eb = b.plugin && b.plugin.ent;
        const ga = a.plugin && a.plugin.ground, gb = b.plugin && b.plugin.ground;
        if (ea && !a.plugin.isB) real.impact(ea, rv, gb ? 'ground' : 'item');
        if (eb && !b.plugin.isB) real.impact(eb, rv, ga ? 'ground' : 'item');
      }
    });
  }
  step(dt) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= 1 / 60 && n < 3) { M.Engine.update(this.eng, 1000 / 60); this.acc -= 1 / 60; n++; }
    if (n === 3) this.acc = 0;
    // 体 → 絵
    const u = this.u;
    for (const b of M.Composite.allBodies(this.world)) {
      const pl = b.plugin; if (!pl || !pl.ent || pl.isB) continue;
      const e = pl.ent;
      const ang = b.angle;
      e.rot = ang;
      const off = pl.off || 0;
      e.x = b.position.x / u - Math.sin(ang) * off;
      e.y = -b.position.y / u + Math.cos(ang) * off;
      if (e.wob) { e.wob *= 0.92; e.sq = 1 - (e.crumple || 0) - Math.sin(this.real.t * 30) * e.wob * 0.12; }
    }
  }
  moving() {
    let m = 0;
    for (const b of M.Composite.allBodies(this.world)) if (!b.isStatic) m = Math.max(m, b.speed / this.u * 60 / Math.sqrt(this.real.g * this.real.S.vis.h));
    return m;
  }
}
