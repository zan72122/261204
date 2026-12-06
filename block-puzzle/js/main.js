/*
 * ゲーム本体：ループ・演出・ヒント・面の切り替え・面えらび・進み具合の保存。
 */
(function (root) {
  'use strict';

  var BP = root.BP;
  var Engine = BP.Engine, LEVELS = BP.LEVELS, Sfx = BP.Sfx, Helper = BP.Helper;
  var DT = 1 / 120;
  var STORE = 'bp-progress-v1';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 保存 ---------- */
  function loadProgress() {
    try {
      var s = JSON.parse(root.localStorage.getItem(STORE) || '{}');
      return { cleared: Array.isArray(s.cleared) ? s.cleared : [], current: s.current | 0 };
    } catch (e) { return { cleared: [], current: 0 }; }
  }
  function saveProgress(p) {
    try { root.localStorage.setItem(STORE, JSON.stringify(p)); } catch (e) { /* 保存できなくても遊べる */ }
  }

  // 第3拡張：パネルの破片の色（暗い赤茶・ばら色・青灰色）
  var C3 = { shard: ['#7d3a3c', '#a2585a', '#8292b4', '#b6c3dd', '#5d2a2e'] };

  /* ---------- 演出の状態 ---------- */
  function makeFx() {
    var bubbles = [];
    for (var i = 0; i < 16; i++) bubbles.push({ x: rand(0, 22), y: rand(0, 16), r: rand(0.03, 0.08), v: rand(0.15, 0.4), ph: rand(0, 6.28) });
    return {
      bubbles: bubbles,
      blockFlash: {},
      trail: [], trailLife: 0.32, trailT: 0, trailKey: null, trailEdges: null,
      bodyFlash: 0,
      squashX: 1, squashY: 1, sqVX: 0, sqVY: 0,
      eyes: { lookX: 0.5, lookY: 0, mood: 'normal', blink: 0, nextBlink: 2, moodT: 0 },
      particles: [],
      hint: null,
      dim: 0, warm: 0,
      edge: { a: 0, rgb: '255,214,64', hold: false },
      wiggle: {},          // 乗り移れないブロックをタップしたときの小さな揺れ
      eyeMove: null,       // 乗り移りで目が飛んでいくアニメ
      eyePrev: null,       // 直前の目の位置（マス単位）
      hitstop: 0,
      shake: 0,
      // 第3拡張：パネルの揺れ・形が合ったときの明るさ・型の光・割れた瞬間の白い残像
      panelBump: {}, panelHot: {}, moldGlow: {}, panelGhosts: [],
      // 第4拡張：扉の開き具合（0＝閉・1＝開）、スイッチに乗っている重さ（増えたら小さく鳴らす）、シーソーが動いているか
      gateK: 0, swW: 0, ssMoving: false,
      // 第5拡張：塗り替えの途中（下から新しい色がのぼる）、泉の波紋、ゴールの絵のゆれ・光
      paintWipe: null, blockWipe: {}, ripples: [], goalShake: 0, goalGlow: 0,
      // 第6拡張：カーテンの波紋（すり抜けたとき）と、ちがう色がぶつかったときのゆれ（カーテンの id ごと）
      curtainRipples: [], curtainBump: {}, curtainBumpY: {}, curtainBumpSide: {}
    };
  }

  function Game(canvas) {
    var self = this;
    this.canvas = canvas;
    this.renderer = new BP.Renderer(canvas);
    this.progress = loadProgress();
    var q = /[?&]level=(\d+)/.exec(root.location ? root.location.search : '');
    var start = q ? clamp((q[1] | 0) - 1, 0, LEVELS.length - 1) : clamp(this.progress.current, 0, LEVELS.length - 1);
    this.ui = {
      fade: 1, fadeTarget: 0, menuOpen: 0, menuTarget: 0,
      pressed: null, pressedCard: -1, pressedArrow: 0, menuPage: 0, rewindPulse: 0,
      cleared: this.progress.cleared, current: start
    };
    this.fx = makeFx();
    this.time = 0;
    this.acc = 0;
    this.pending = { jump: false, detach: false, skip: false, flickDir: 0, tap: null, transfer: false };
    this.transition = null;
    this.celebrate = 0;
    // お助け（BRIEF-HELP）：idle＝待ち／think＝次の一手を考え中（世界は止めておく）／run＝一手を実行中（指の入力は受け付けない）
    this.help = { state: 'idle', search: null, runner: null, rest: null, t0: 0, restarted: false, log: [] };
    this.input = new BP.Input(canvas, {
      onAny: function () { Sfx.unlock(); },
      uiHit: function (x, y) { return self.uiHit(x, y); },
      onUIPress: function (id, on) { self.ui.pressed = on ? id : (self.ui.pressed === id ? null : self.ui.pressed); },
      onUI: function (id) { self.onUI(id); },
      onPointer: function (kind, x, y) { return self.onPointer(kind, x, y); },
      onTap: function (x, y) { return self.onTap(x, y); },
      onGesture: function (g) { self.onGesture(g); }
    });
    this.loadLevel(start, true);
    this.resize();
    root.addEventListener('resize', function () { self.resize(); });
    if (root.visualViewport) root.visualViewport.addEventListener('resize', function () { self.resize(); });
    root.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 250); });
    document.addEventListener('visibilitychange', function () { self.last = 0; });
    this.last = 0;
    this.frame = this.frame.bind(this);
    root.requestAnimationFrame(this.frame);
  }

  Game.prototype.resize = function () {
    var vv = root.visualViewport;
    var w = Math.round(vv ? vv.width : root.innerWidth);
    var h = Math.round(vv ? vv.height : root.innerHeight);
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    this.renderer.resize(w, h, dpr);
  };

  /* ---------- 面の読み込み ---------- */
  Game.prototype.loadLevel = function (i, first) {
    if (this.help) this.helpCancel();
    this.levelIndex = i;
    this.def = LEVELS[i];
    this.world = new Engine.World(this.def);
    this.ui.current = i;
    this.progress.current = i;
    saveProgress(this.progress);
    this.resetAttempt();
    if (!first) this.ui.fade = 1;
    this.ui.fadeTarget = 0;
  };

  Game.prototype.resetAttempt = function () {
    var fx = this.fx;
    fx.trail.length = 0; fx.particles.length = 0;
    fx.blockFlash = {}; fx.bodyFlash = 0; fx.dim = 0; fx.warm = 0;
    fx.edge.a = 0; fx.edge.hold = false; fx.hitstop = 0;
    fx.squashX = fx.squashY = 1; fx.sqVX = fx.sqVY = 0;
    fx.wiggle = {}; fx.eyeMove = null; fx.eyePrev = null;
    fx.panelBump = {}; fx.panelHot = {}; fx.moldGlow = {}; fx.panelGhosts.length = 0; fx.shake = 0;
    fx.gateK = 0; fx.swW = 0; fx.ssMoving = false;
    fx.paintWipe = null; fx.blockWipe = {}; fx.ripples.length = 0; fx.goalShake = 0; fx.goalGlow = 0;
    fx.curtainRipples.length = 0; fx.curtainBump = {}; fx.curtainBumpY = {}; fx.curtainBumpSide = {};
    fx.eyes.mood = 'normal'; fx.eyes.moodT = 0;
    fx.hint = null;
    this.hintState = (this.def.hints || []).map(function () { return { t: 0, done: false, seen: 0, wasTrue: false }; });
    this.gestureUsed = {};
    this.lastProgress = 0;
    this.lastJump = 0;
    this.lastAction = 0;
    this.ui.rewindPulse = 0;
    this.pending = { jump: false, detach: false, skip: false, flickDir: 0, tap: null, transfer: false };
    this.acc = 0;
  };

  Game.prototype.rewind = function () {
    Sfx.rewind();
    this.world.reset();
    this.resetAttempt();
    this.ui.fade = 0.7; this.ui.fadeTarget = 0;
  };

  Game.prototype.goTo = function (i) {
    var self = this;
    this.transition = { t: 0, dur: 0.35, then: function () { self.loadLevel(i); } };
    this.ui.fadeTarget = 1;
  };

  /* ---------- UI ---------- */
  Game.prototype.uiHit = function (x, y) {
    var btns = this.renderer.uiButtons();
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.id === 'help' && this.ui.menuTarget) continue; // 面えらびを開いている間は、お助けの星は出ていない
      if (Math.hypot(x - b.x, y - b.y) <= b.r * 1.25) return b.id;
    }
    return null;
  };

  Game.prototype.onUI = function (id) {
    if (this.transition) return;
    if (id === 'help') { this.helpPress(); return; }
    if (id === 'menu') {
      this.helpCancel();
      Sfx.ui();
      this.ui.menuTarget = this.ui.menuTarget ? 0 : 1;
      this.ui.pressedCard = -1;
      if (this.ui.menuTarget) this.ui.menuPage = this.renderer.pageOf(this.levelIndex);
      this.input.reset();
    } else if (id === 'rewind') {
      if (this.ui.menuTarget) { this.ui.menuTarget = 0; }
      if (this.celebrate > 0) return;
      this.helpCancel();
      this.rewind();
    }
  };

  Game.prototype.cardAt = function (x, y) {
    var cards = this.renderer.menuCards(this.ui.menuPage);
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (x >= c.x - 10 && x <= c.x + c.w + 10 && y >= c.y - 10 && y <= c.y + c.h + 10) return c.i;
    }
    return -1;
  };
  // 第5拡張：面えらびのページをめくる矢印
  Game.prototype.arrowAt = function (x, y) {
    var ar = this.renderer.menuArrows(this.ui.menuPage);
    for (var i = 0; i < ar.length; i++) if (Math.hypot(x - ar[i].x, y - ar[i].y) <= ar[i].r * 1.3) return ar[i].dir;
    return 0;
  };

  // 面えらびが開いているときは、指は面えらびの操作になる
  Game.prototype.onPointer = function (kind, x, y) {
    if (!this.ui.menuTarget) return false;
    var c = this.cardAt(x, y), ad = this.arrowAt(x, y);
    if (kind === 'down') { this.ui.pressedCard = c; this.menuDown = c; this.ui.pressedArrow = ad; this.arrowDown = ad; }
    else if (kind === 'move') { this.ui.pressedCard = c === this.menuDown ? c : -1; this.ui.pressedArrow = ad === this.arrowDown ? ad : 0; }
    else if (kind === 'up') {
      this.ui.pressedCard = -1; this.ui.pressedArrow = 0;
      if (ad && ad === this.arrowDown) {
        Sfx.ui();
        this.ui.menuPage = clamp(this.ui.menuPage + ad, 0, this.renderer.menuPages().length - 1);
        this.arrowDown = 0;
      } else if (c >= 0 && c === this.menuDown) {
        Sfx.ui();
        this.ui.menuTarget = 0;
        this.celebrate = 0;
        if (c === this.levelIndex) this.rewind();
        else this.goTo(c);
      } else if (c < 0 && this.menuDown < 0 && !this.arrowDown) {
        this.ui.menuTarget = 0; // 外側をさわると閉じる
      }
      this.arrowDown = 0;
    } else { this.ui.pressedCard = -1; this.ui.pressedArrow = 0; }
    return true;
  };

  // 画面のタップ（px）→ マス単位。となりの違う色のブロックなら乗り移りを予約して true を返す
  Game.prototype.onTap = function (px, py) {
    if (this.ui.menuTarget || this.transition || this.celebrate > 0) return false;
    if (this.help.state !== 'idle') return false; // お助けの最中は、指の操作を受け付けない
    var w = this.world, r = this.renderer;
    if (w.state !== 'play' || !r.T) return false;
    var tx = (px - r.ox) / r.T, ty = (py - r.oy) / r.T;
    this.pending.tap = { x: tx, y: ty }; // 乗り移れないブロックなら、エンジンが「揺れ」で知らせる
    return !!w.tapTarget(tx, ty);
  };

  Game.prototype.onGesture = function (g) {
    this.gestureUsed[g] = (this.gestureUsed[g] || 0) + 1;
    this.lastAction = this.world ? this.world.time : 0;
    var h = this.fx.hint;
    if (h && h.gesture === g && h.idx >= 0) {
      var st = this.hintState[h.idx];
      if (st) { st.done = true; st.seen++; }
      h.target = 0;
    }
  };

  /* ---------- ヒント（文字なし。指のアニメで次の操作を見せる） ---------- */
  Game.prototype.heroTile = function () {
    var b = this.world.body;
    return { x: Math.round(b.x), y: Math.round(b.y) };
  };

  Game.prototype.standingOnBlock = function () {
    var w = this.world, b = w.body;
    if (!b.grounded) return false;
    var cells = w.bodyAbs();
    for (var i = 0; i < w.blocks.length; i++) {
      var bc = w.blockAbs(w.blocks[i]);
      for (var j = 0; j < cells.length; j++) for (var k = 0; k < bc.length; k++) {
        var a = cells[j], c = bc[k];
        if (Math.abs(a[1] + 1 - c[1]) < 0.05 && Math.min(a[0] + 1, c[0] + 1) - Math.max(a[0], c[0]) > 0.1) return true;
      }
    }
    return false;
  };

  Game.prototype.blockByLetter = function (letter) {
    var bs = this.world.blocks;
    for (var i = 0; i < bs.length; i++) if (bs[i].letter === letter) return bs[i];
    return null;
  };

  Game.prototype.hintCond = function (h) {
    var w = this.world, n = w.body.pieces.length;
    if (h.pieces !== undefined) {
      if (h.pieces === 0 ? n !== 0 : n < h.pieces) return false;
    }
    // 拡張：体の色・体の位置・ブロックの位置でしぼる
    if (h.color && w.body.color !== h.color) return false;
    // 第3拡張：パネルに跳ね返されたあと／体のブロック数の上限
    if (h.bounced && !(w.stats.bounces > 0)) return false;
    if (h.maxPieces !== undefined && n > h.maxPieces) return false;
    // 第4拡張：スイッチが入っているとき／シーソーが左へいっぱいに傾いているとき
    if (h.switchOn !== undefined && !!(w.sw && w.sw.active) !== h.switchOn) return false;
    if (h.tilted && !(w.seesaw && w.seesaw.d > w.seesaw.range - 0.05)) return false;
    // 第5拡張：シーソーが右へいっぱいに傾いているとき（右の座席が沈んでいる）
    if (h.tiltRight && !(w.seesaw && w.seesaw.d < -w.seesaw.range + 0.05)) return false;
    if (h.minX !== undefined && w.body.x < h.minX) return false;
    if (h.when !== 'pieces' && h.maxX !== undefined && w.body.x > h.maxX) return false;
    if (h.block) {
      var hb = this.blockByLetter(h.block[0]);
      if (!hb || hb.x < h.block[1] || hb.y < h.block[2] || hb.x > h.block[3] || hb.y > h.block[4]) return false;
    }
    if (h.when === 'transfer') {
      // となりに乗り移れるブロックがあるとき（タップする指を、そのブロックの上に出す）
      return w.canTransferTo(this.blockByLetter(h.target));
    }
    if (h.when === 'start') {
      return !this.gestureUsed[h.gesture];
    }
    if (h.when === 'pieces') {
      if (n < (h.min || 1)) return false;
      if (h.maxX !== undefined && w.body.x > h.maxX) return false;
      return true;
    }
    if (h.when === 'zone') {
      var p = this.heroTile(), z = h.zone;
      if (p.x < z[0] || p.x > z[2] || p.y < z[1] || p.y > z[3]) return false;
      if (h.onBlock && !this.standingOnBlock()) return false;
      return true;
    }
    if (h.when === 'stuck') {
      return w.time - Math.max(this.lastProgress, this.lastJump || 0) > 3.5;
    }
    return false;
  };

  Game.prototype.updateHints = function (dt) {
    var fx = this.fx, w = this.world;
    var hints = this.def.hints || [];
    var want = -1;
    if (w.state === 'play' && !this.ui.menuTarget && !this.transition) {
      for (var i = 0; i < hints.length; i++) {
        var st = this.hintState[i];
        var c = this.hintCond(hints[i]);
        if (!c) { st.t = 0; if (st.wasTrue) st.done = false; st.wasTrue = false; continue; }
        st.wasTrue = true;
        if (st.done) continue;
        st.t += dt;
        // 一度できた操作は、出すまでの待ち時間を長くする
        var delay = (hints[i].when === 'start' ? 0.9 : hints[i].when === 'transfer' ? 1.0 : 1.4) + 2.5 * Math.min(st.seen, 2);
        if (hints[i].when === 'stuck') delay = 0;
        if (st.t >= delay) want = i;
      }
    }
    var h = fx.hint;
    if (want >= 0 && (!h || h.idx !== want)) {
      if (!h || h.alpha < 0.05) fx.hint = h = { idx: want, gesture: hints[want].gesture, tapOn: hints[want].target || null, alpha: 0, target: 1 };
      else h.target = 0;
    } else if (h && want < 0) h.target = 0;
    else if (h && want === h.idx) h.target = 1;
    if (h) {
      h.alpha += (h.target - h.alpha) * Math.min(1, dt * (h.target ? 5 : 9));
      if (h.target === 0 && h.alpha < 0.02) fx.hint = null;
    }
  };

  /* ---------- イベント → 音と演出 ---------- */
  Game.prototype.burst = function (x, y, n, opt) {
    var P = this.fx.particles;
    for (var i = 0; i < n; i++) {
      var a = opt.angle !== undefined ? opt.angle + rand(-opt.spread, opt.spread) : rand(0, Math.PI * 2);
      var sp = rand(opt.speed[0], opt.speed[1]);
      P.push({
        x: x + rand(-(opt.jx || 0), opt.jx || 0), y: y + rand(-(opt.jy || 0), opt.jy || 0),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: opt.g || 0, drag: opt.drag || 2,
        age: 0, life: rand(opt.life[0], opt.life[1]), size: rand(opt.size[0], opt.size[1]),
        color: opt.colors[(Math.random() * opt.colors.length) | 0], kind: opt.kind || 'sq', shrink: opt.shrink !== false,
        rot: rand(0, Math.PI * 2), vr: opt.spin ? rand(-opt.spin, opt.spin) : 0
      });
    }
    if (P.length > 400) P.splice(0, P.length - 400);
  };

  Game.prototype.feetDust = function (n, spread) {
    var w = this.world, b = w.body, bb = w.bodyBounds();
    var fy = b.y + bb.maxy + 1;
    this.burst(b.x + (bb.minx + bb.maxx + 1) / 2, fy - 0.05, n, {
      jx: bb.w * 0.4, jy: 0.02, speed: [0.6, 2.2], angle: -Math.PI / 2, spread: spread || 1.3,
      life: [0.25, 0.5], size: [0.06, 0.12], colors: ['rgba(200,215,240,0.8)', 'rgba(255,220,140,0.8)'], g: 2, drag: 4
    });
  };

  Game.prototype.handleEvents = function () {
    var ev = this.world.drainEvents();
    var fx = this.fx, w = this.world;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      switch (e.type) {
        case 'jump':
          Sfx.jump();
          fx.sqVX -= 3.5; fx.sqVY += 4.5;
          this.lastJump = w.time;
          this.feetDust(5, 0.9);
          break;
        case 'land':
          var k = clamp((e.v || 0) / 8, 0, 1);
          // 第4拡張：重さのある面では、重い体ほど低い音で着地し、画面が大きく揺れる（文字・数字を使わずに重さを伝える）
          var heavy = w.weightMode ? (e.n || 1) : 0;
          if (k > 0.2) Sfx.land(e.v, heavy);
          if (heavy > 1 && k > 0.2) fx.shake = Math.max(fx.shake, clamp(0.16 * (heavy - 1), 0, 0.9) * k);
          fx.sqVX += 5 * k; fx.sqVY -= 6 * k;
          if (k > 0.35) this.feetDust(Math.round(4 + 6 * k + (heavy > 1 ? heavy * 1.5 : 0)));
          break;
        case 'step':
          Sfx.step(); fx.sqVY += 1.5;
          break;
        case 'bonk':
          Sfx.bonk();
          break;
        case 'merge':
          Sfx.merge(e.size);
          fx.bodyFlash = 1;
          var mp = BP.palette(w.body.color);
          fx.edge.a = 1; fx.edge.rgb = mp.rgb; fx.edge.hold = false;
          fx.dim = 1;
          fx.hitstop = 0.08;
          fx.sqVX += 4; fx.sqVY += 4;
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.25;
          this.lastProgress = w.time;
          this.burst(e.x, e.y, 18, {
            speed: [2, 6], life: [0.35, 0.7], size: [0.1, 0.2],
            colors: w.body.color === 'yellow' ? ['#fff6c8', '#ffd54a', '#ffffff'] : [mp.hi, mp.base[0], '#ffffff'],
            kind: 'star', drag: 3
          });
          if (w.blocks.length === 0) fx.warm = 1; // 全部くっついた！
          break;
        case 'detach':
          Sfx.detach();
          fx.blockFlash[e.id] = 0.8;
          fx.sqVY += 3;
          fx.eyes.blink = 0.12;
          this.lastProgress = w.time;
          this.burst(e.x, e.y, 10, { speed: [1.5, 4], life: [0.25, 0.5], size: [0.07, 0.13], colors: ['#ffe38a', '#ffffff'], drag: 4 });
          break;
        case 'nodetach':
          Sfx.nodetach();
          fx.sqVX += 2.5; fx.sqVY -= 2.5;
          break;
        case 'transfer':
          // 乗り移り：新しい体の色で画面の縁が光り、新しい体が白く光り、目が飛んでいく
          var tp = BP.palette(e.color);
          var home = w.body.hero;
          Sfx.transfer(e.color, home);
          fx.edge.a = 1; fx.edge.rgb = tp.rgb; fx.edge.hold = false;
          fx.bodyFlash = 1;
          fx.dim = 1;
          fx.hitstop = 0.07;
          fx.sqVX += 3; fx.sqVY += 3;
          fx.trail.length = 0;
          fx.blockFlash[e.oldId] = 0.35;
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.3; fx.eyes.blink = 0;
          if (fx.eyePrev) {
            var ec = w.eyeCell();
            fx.eyeMove = { fx: fx.eyePrev.x, fy: fx.eyePrev.y, tx: w.body.x + ec[0], ty: w.body.y + ec[1], t: 0 };
          }
          if (home) fx.warm = 0.8; // 黄色に戻った：一瞬あたたかい色に（参照コマ11）
          this.lastProgress = w.time;
          this.burst(e.x, e.y, 16, {
            speed: [1.5, 5], life: [0.35, 0.7], size: [0.1, 0.2], colors: [tp.hi, tp.base[0], '#ffffff'],
            kind: 'star', drag: 3
          });
          break;
        case 'panelBreak':
          // 第3拡張：パネルが割れる。体が白く光り、画面の縁が体の色に光り、小さい四角の破片が四散する
          var bp = BP.palette(e.color);
          Sfx.shatter();
          fx.bodyFlash = 1;
          fx.edge.a = 1; fx.edge.rgb = bp.rgb; fx.edge.hold = false;
          fx.dim = 0.7;
          fx.hitstop = 0.09;
          fx.shake = 1;
          fx.sqVX += 4; fx.sqVY += 4;
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.25;
          this.lastProgress = w.time;
          fx.panelGhosts.push({ cells: e.cells, t: 0 });
          // 破片は、体から遠ざかる向きへ（横から当たれば横へ、頭の上なら上へ）
          var ang = e.side ? (e.side > 0 ? 0 : Math.PI) : e.up ? -Math.PI / 2 : e.down ? Math.PI / 2 : -Math.PI / 2;
          for (var ci = 0; ci < e.cells.length; ci++) {
            var cx = e.cells[ci][0] + 0.5, cy = e.cells[ci][1] + 0.5;
            this.burst(cx, cy, 8, { jx: 0.4, jy: 0.4, angle: ang - 0.3, spread: 1.2, speed: [3, 10], life: [0.45, 0.85], size: [0.22, 0.44], colors: C3.shard, kind: 'shard', spin: 9, drag: 2.2, g: 5, shrink: false });
            this.burst(cx, cy, 3, { jx: 0.4, jy: 0.4, angle: ang - 0.3, spread: 1.25, speed: [3.5, 10], life: [0.35, 0.65], size: [0.34, 0.56], colors: ['#ffffff'], kind: 'edge', spin: 8, drag: 2.4, g: 4, shrink: false });
          }
          if (w.panels.every(function (Pn) { return Pn.broken; })) fx.warm = 0.5;
          break;
        case 'panelBounce':
          // 形が違う：ぼよんと跳ね返る。パネルが小さく揺れる
          Sfx.boing();
          fx.panelBump[e.id] = 1;
          if (e.side) { fx.sqVX -= 6; fx.sqVY += 4; } else { fx.sqVX += 3; fx.sqVY -= 4; }
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.35;
          var pbb = w.bodyBounds();
          var hx = e.side > 0 ? w.body.x + pbb.maxx + 1 : e.side < 0 ? w.body.x + pbb.minx : w.body.x + (pbb.minx + pbb.maxx + 1) / 2;
          var hy = e.side ? w.body.y + (pbb.miny + pbb.maxy + 1) / 2 : w.body.y + pbb.miny;
          this.burst(hx, hy, 6, { jy: 0.3, angle: e.side ? (e.side > 0 ? Math.PI : 0) : Math.PI / 2, spread: 1, speed: [1, 3], life: [0.2, 0.4], size: [0.06, 0.11], colors: ['rgba(255,190,190,0.9)', '#ffffff'], drag: 5 });
          break;
        case 'moldMatch':
          // 形が型と同じになった：型がそっと光る（まだ壊れない）
          Sfx.ping();
          fx.moldGlow[e.id] = 1;
          break;
        case 'notransfer':
          // 乗り移れない（はなれている・同じ色）：そのブロックが小さく揺れる
          Sfx.notransfer();
          if (e.id >= 0) fx.wiggle[e.id] = 1;
          if (e.id === -1) { fx.sqVX += 2; fx.sqVY -= 2; }
          break;
        case 'armed':
          Sfx.armed();
          fx.blockFlash[e.id] = 0.35;
          break;
        case 'blockLand':
          Sfx.land(e.v * 0.6, w.weightMode ? (e.n || 1) : 0);
          if (w.weightMode && e.n > 1) fx.shake = Math.max(fx.shake, clamp(0.1 * (e.n - 1), 0, 0.6) * clamp(e.v / 8, 0, 1));
          this.burst(e.x + 0.5, e.y + 1, 4, { jx: 0.4, speed: [0.5, 1.6], angle: -Math.PI / 2, spread: 1.3, life: [0.2, 0.4], size: [0.05, 0.1], colors: ['rgba(200,215,240,0.8)'], g: 2, drag: 4 });
          break;
        case 'blockRespawn':
          this.burst(e.x + 0.5, e.y + 0.5, 12, { speed: [1, 3], life: [0.3, 0.6], size: [0.08, 0.14], colors: ['#ffe38a', '#ffffff'], kind: 'star' });
          break;
        case 'clear':
          Sfx.clear();
          fx.edge.a = 1; fx.edge.rgb = '110,240,80'; fx.edge.hold = true;
          fx.eyes.mood = 'happy'; fx.eyes.moodT = 99;
          fx.bodyFlash = 0.6;
          this.lastProgress = w.time;
          this.burst(e.x, e.y, 34, { speed: [2.5, 8], life: [0.6, 1.2], size: [0.12, 0.24], colors: ['#b8ff8a', '#ffffff', '#6be63a', '#ffe36a'], kind: 'star', drag: 2.2, g: 1.5 });
          this.markCleared();
          break;
        case 'respawn':
          Sfx.respawn();
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.6;
          fx.trail.length = 0;
          this.burst(e.x + 0.5, e.y + 0.5, 16, { speed: [1, 3.5], life: [0.35, 0.7], size: [0.08, 0.16], colors: ['#ffe38a', '#ffffff', '#9fd0ff'], kind: 'star' });
          this.lastProgress = w.time;
          break;
        case 'introEnd':
          this.lastProgress = w.time;
          break;
        // 第4拡張：シーソー・スイッチ・扉・風
        case 'seesaw':
          Sfx.creak(e.dir);
          this.lastProgress = w.time;
          break;
        case 'switchOn':
          Sfx.switchOn();
          this.lastProgress = w.time;
          var pl = w.sw.plate.cells;
          for (var si = 0; si < pl.length; si++) this.burst(pl[si][0] + 0.5, pl[si][1] + w.sw.plate.off, 2, { jx: 0.4, speed: [0.6, 1.8], angle: -Math.PI / 2, spread: 0.9, life: [0.3, 0.55], size: [0.06, 0.11], colors: ['rgba(140,255,230,0.9)', '#ffffff'], g: 1, drag: 3 });
          break;
        case 'switchOff':
          Sfx.switchOff();
          break;
        case 'gateOpen':
          Sfx.doorOpen();
          fx.shake = Math.max(fx.shake, 0.25);
          break;
        case 'gateClose':
          Sfx.doorClose();
          fx.shake = Math.max(fx.shake, 0.3);
          break;
        case 'windIn':
          Sfx.whoosh();
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.5;
          break;
        // 第5拡張：泉で塗り替わった（体は、下から新しい色がのぼる。しぶきと波紋。画面の縁が新しい色に光る）
        case 'paint':
          var npal = BP.palette(e.color);
          var drops = [npal.hi, npal.base[0], npal.base[1], '#ffffff'];
          ripples(fx, e.cells, w, e.color);
          if (e.target === 'body') {
            Sfx.splash(e.color, false);
            fx.paintWipe = { from: e.from, t: 0 };
            fx.edge.a = 0.85; fx.edge.rgb = npal.rgb; fx.edge.hold = false;
            fx.bodyFlash = Math.max(fx.bodyFlash, 0.35);
            fx.sqVX -= 2.5; fx.sqVY += 3;
            fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.3;
            this.lastProgress = w.time;
            this.burst(e.x, e.y - 0.05, 22, { jx: 0.5, speed: [2.5, 6.5], angle: -Math.PI / 2, spread: 1.1, life: [0.4, 0.75], size: [0.08, 0.17], colors: drops, g: 14, drag: 1.2 });
          } else {
            Sfx.splash(e.color, true);
            fx.blockWipe[e.id] = { from: e.from, t: 0 };
            fx.blockFlash[e.id] = 0.3;
            this.burst(e.x, e.y - 0.05, 10, { jx: 0.4, speed: [1.8, 4.5], angle: -Math.PI / 2, spread: 1.0, life: [0.35, 0.6], size: [0.06, 0.13], colors: drops, g: 14, drag: 1.2 });
          }
          break;
        // 第5拡張：ゴールの条件に合わない体は入れない（絵がふるえる・ぼよん）。合うと、絵がきらっと光る
        case 'goalRefuse':
          Sfx.boing();
          fx.goalShake = 1;
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.4;
          if (e.side) { fx.sqVX -= 6; fx.sqVY += 4; }
          this.burst(w.goal.x + 0.5 - (e.side || 0) * 0.5, w.goal.y + 0.5, 6, { jy: 0.3, angle: e.side > 0 ? Math.PI : 0, spread: 1, speed: [1, 3], life: [0.2, 0.4], size: [0.06, 0.11], colors: ['rgba(200,255,170,0.9)', '#ffffff'], drag: 5 });
          break;
        case 'exitMatch':
          Sfx.ping();
          fx.goalGlow = 1;
          break;
        // 第6拡張：同じ色のカーテンをすり抜けた（入る・出る）：幕に波紋。体は、さらさらと小さく鳴る
        case 'curtainIn':
        case 'curtainOut':
          fx.curtainRipples.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0, color: e.color });
          if (fx.curtainRipples.length > 10) fx.curtainRipples.splice(0, fx.curtainRipples.length - 10);
          if (e.type === 'curtainIn') {
            Sfx.veil(e.color, e.who !== 'body');
            if (e.who === 'body') this.lastProgress = w.time;
            var kpal = BP.palette(e.color);
            this.burst(e.x + 0.5, e.y + 0.5, e.who === 'body' ? 8 : 4, { jx: 0.2, jy: 0.4, speed: [0.5, 1.8], life: [0.3, 0.6], size: [0.05, 0.1], colors: [kpal.hi, '#ffffff'], kind: 'star', drag: 4 });
          }
          break;
        // 第6拡張：ちがう色のカーテンにぶつかった：ぼよんと少し跳ね返る（型のパネルと同じ）。幕が大きくゆれる
        case 'curtainBump':
          Sfx.veilBump(e.color);
          var kb = curtainAt(w, e.cx, e.cy);
          if (kb) { fx.curtainBump[kb.id] = 1; fx.curtainBumpY[kb.id] = e.cy + 0.5; fx.curtainBumpSide[kb.id] = e.side || 0; }
          if (e.side) { fx.sqVX -= 6; fx.sqVY += 4; } else { fx.sqVX += 3; fx.sqVY -= 4; }
          fx.eyes.mood = 'surprised'; fx.eyes.moodT = 0.35;
          var cbp = BP.palette(e.color);
          this.burst(e.cx + 0.5 - (e.side || 0) * 0.45, e.cy + 0.5, 6, { jy: 0.3, angle: e.side ? (e.side > 0 ? Math.PI : 0) : Math.PI / 2, spread: 1, speed: [1, 3], life: [0.2, 0.4], size: [0.06, 0.11], colors: [cbp.hi, '#ffffff'], drag: 5 });
          break;
      }
    }
  };

  // 第6拡張：マス (cx, cy) にかかっているカーテン（縦の1枚）
  function curtainAt(w, cx, cy) {
    var Ks = w.curtains || [];
    for (var i = 0; i < Ks.length; i++) if (Ks[i].x === cx && cy >= Ks[i].y0 && cy <= Ks[i].y1) return Ks[i];
    return null;
  }

  // 第5拡張：塗った泉（体やブロックの下にある泉のマス）に波紋を出す
  // （塗られるのは泉に 0.3 マス以上乗ったとき。泉の側から、その色の泉に乗っているマスがあるかを見る）
  function ripples(fx, cells, w, color) {
    (w.fountains || []).forEach(function (f) {
      if (f.color !== color) return;
      var on = (cells || []).some(function (c) {
        return Math.min(c[0] + 1, f.x + 1) - Math.max(c[0], f.x) >= 0.25 && Math.abs(c[1] + 1 - f.y) < 0.35;
      });
      if (on) fx.ripples.push({ x: f.x + 0.5, y: f.y, t: 0, color: color });
    });
    if (fx.ripples.length > 12) fx.ripples.splice(0, fx.ripples.length - 12);
  }

  Game.prototype.markCleared = function () {
    var id = this.def.id;
    if (this.progress.cleared.indexOf(id) < 0) this.progress.cleared.push(id);
    this.ui.cleared = this.progress.cleared;
    saveProgress(this.progress);
  };

  /* ---------- 演出の更新 ---------- */
  Game.prototype.updateFx = function (dt) {
    var fx = this.fx, w = this.world, b = w.body;
    var decay = function (v, rate) { return v * Math.exp(-dt * rate); };
    fx.bodyFlash = decay(fx.bodyFlash, 6);
    fx.dim = decay(fx.dim, 7);
    fx.warm = decay(fx.warm, 1.6);
    if (!fx.edge.hold) fx.edge.a = decay(fx.edge.a, 3.2);
    else fx.edge.a = 0.75 + 0.25 * Math.sin(this.time * 6);
    for (var id in fx.blockFlash) { fx.blockFlash[id] = decay(fx.blockFlash[id], 6); if (fx.blockFlash[id] < 0.01) delete fx.blockFlash[id]; }
    for (var wid in fx.wiggle) { fx.wiggle[wid] -= dt * 2.6; if (fx.wiggle[wid] <= 0) delete fx.wiggle[wid]; }
    if (fx.eyeMove) { fx.eyeMove.t += dt / 0.28; if (fx.eyeMove.t >= 1) fx.eyeMove = null; }
    // 第5拡張：塗り替え・波紋・ゴールの絵
    if (fx.paintWipe) { fx.paintWipe.t += dt / 0.32; if (fx.paintWipe.t >= 1) fx.paintWipe = null; }
    for (var bwid in fx.blockWipe) { fx.blockWipe[bwid].t += dt / 0.32; if (fx.blockWipe[bwid].t >= 1) delete fx.blockWipe[bwid]; }
    for (var ri = fx.ripples.length - 1; ri >= 0; ri--) { fx.ripples[ri].t += dt / 0.6; if (fx.ripples[ri].t >= 1) fx.ripples.splice(ri, 1); }
    fx.goalShake = Math.max(0, fx.goalShake - dt * 2.5);
    fx.goalGlow = decay(fx.goalGlow, 3);
    // 第6拡張：カーテンの波紋とゆれ
    for (var cri = fx.curtainRipples.length - 1; cri >= 0; cri--) { fx.curtainRipples[cri].t += dt / 0.7; if (fx.curtainRipples[cri].t >= 1) fx.curtainRipples.splice(cri, 1); }
    for (var cbk in fx.curtainBump) { fx.curtainBump[cbk] = decay(fx.curtainBump[cbk], 3.5); if (fx.curtainBump[cbk] < 0.01) delete fx.curtainBump[cbk]; }

    // つぶれ・のび（ばね）
    var kS = 260, dS = 18;
    fx.sqVX += (-(fx.squashX - 1) * kS - fx.sqVX * dS) * dt;
    fx.sqVY += (-(fx.squashY - 1) * kS - fx.sqVY * dS) * dt;
    fx.squashX = clamp(fx.squashX + fx.sqVX * dt, 0.75, 1.3);
    fx.squashY = clamp(fx.squashY + fx.sqVY * dt, 0.75, 1.3);

    // 目
    var E = fx.eyes;
    var lx = b.facing * 0.6, ly = 0;
    if (b.vy < -2) ly = -0.8; else if (b.vy > 3) ly = 0.7;
    E.lookX += (lx - E.lookX) * Math.min(1, dt * 10);
    E.lookY += (ly - E.lookY) * Math.min(1, dt * 10);
    E.nextBlink -= dt;
    if (E.nextBlink <= 0) { E.blink = 0.13; E.nextBlink = rand(2.2, 5); }
    E.blink = Math.max(0, E.blink - dt);
    E.moodT -= dt;
    if (E.moodT <= 0) {
      if (E.mood === 'surprised' && w.state === 'play' && w.time - this.lastProgress < 1.2) { E.mood = 'happy'; E.moodT = 0.6; }
      else E.mood = 'normal';
    }
    if (w.state === 'play' && b.vy > 6.5 && E.mood === 'normal') { E.mood = 'surprised'; E.moodT = 0.1; }
    // まだ何もしていない最初の1秒は「- -」の目（参照画像のコマ1）
    if (w.state === 'intro' && w.introT < 0.25) E.blink = Math.max(E.blink, 0.02);

    // 残像の枠（速く動いているとき）
    var rel = w.bodyRel();
    if (fx.trailKey !== rel) { fx.trailKey = rel; fx.trailEdges = BP.outlineEdges(rel); }
    var speed = Math.hypot(b.vx, b.vy);
    fx.trailT -= dt;
    if ((speed > 4.2 || w.state === 'intro') && fx.trailT <= 0 && w.state !== 'clear') {
      fx.trail.push({ x: b.x + b.off.x, y: b.y + b.off.y, edges: fx.trailEdges, age: 0 });
      fx.trailT = 0.045;
    }
    for (var i = fx.trail.length - 1; i >= 0; i--) {
      fx.trail[i].age += dt;
      if (fx.trail[i].age >= fx.trailLife) fx.trail.splice(i, 1);
    }

    // 粒
    var P = fx.particles;
    for (var j = P.length - 1; j >= 0; j--) {
      var p = P[j];
      p.age += dt;
      if (p.age >= p.life) { P.splice(j, 1); continue; }
      var dr = Math.exp(-dt * p.drag);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
      // 破片は壁や床に入ったら、すぐ消える（すり抜けて見えないように。当たり判定はない）
      if ((p.kind === 'shard' || p.kind === 'edge') && w.grid[Math.floor(p.y) * w.W + Math.floor(p.x)] === 1 && p.age < p.life - 0.06) p.age = p.life - 0.06;
    }

    // 第3拡張：パネルと型の演出
    fx.shake = decay(fx.shake, 9);
    for (var pb in fx.panelBump) { fx.panelBump[pb] = decay(fx.panelBump[pb], 7); if (fx.panelBump[pb] < 0.01) delete fx.panelBump[pb]; }
    for (var mg in fx.moldGlow) { fx.moldGlow[mg] = decay(fx.moldGlow[mg], 3.5); if (fx.moldGlow[mg] < 0.01) delete fx.moldGlow[mg]; }
    (w.panels || []).forEach(function (Pn) {
      var to = Pn.matched && !Pn.broken ? 1 : 0, cur = fx.panelHot[Pn.id] || 0;
      fx.panelHot[Pn.id] = cur + (to - cur) * Math.min(1, dt * 6);
    });
    for (var gi = fx.panelGhosts.length - 1; gi >= 0; gi--) {
      fx.panelGhosts[gi].t += dt;
      if (fx.panelGhosts[gi].t > 0.3) fx.panelGhosts.splice(gi, 1);
    }

    // 第4拡張：扉はすべるように開け閉めする。スイッチに重さが増えたら（まだ足りなくても）小さく鳴らす。
    // シーソーが止まったら、ごとんと鳴らす。風に流されている間は、体のまわりに風の粒
    var gateTo = w.gates && w.gates.length && !w.gates[0].solid ? 1 : 0;
    fx.gateK += clamp(gateTo - fx.gateK, -dt * 2.6, dt * 2.6);
    if (w.sw) {
      if (w.sw.weight > fx.swW && w.sw.weight < w.sw.need && w.state === 'play') Sfx.tick(w.sw.weight / w.sw.need);
      fx.swW = w.sw.weight;
    }
    if (w.seesaw) {
      var moving = Math.abs(w.seesaw.v) > 0.05;
      if (fx.ssMoving && !moving) { Sfx.thunk(); fx.shake = Math.max(fx.shake, 0.22); }
      fx.ssMoving = moving;
    }
    if (b.blown && w.state === 'play' && Math.random() < dt * 16) {
      var bbw = w.bodyBounds();
      this.burst(b.x + (b.blown < 0 ? bbw.maxx + 1.1 : bbw.minx - 0.1), b.y + rand(bbw.miny, bbw.maxy + 1), 1, {
        speed: [2.5, 4], angle: b.blown < 0 ? Math.PI : 0, spread: 0.15, life: [0.25, 0.45], size: [0.05, 0.08],
        colors: ['rgba(220,236,255,0.8)'], g: 0, drag: 1
      });
    }

    // 泡
    for (var q = 0; q < fx.bubbles.length; q++) {
      var bu = fx.bubbles[q];
      bu.y -= bu.v * dt;
      bu.x += Math.sin(this.time * 0.8 + bu.ph) * 0.08 * dt;
      if (bu.y < -0.5) { bu.y = w.H + 0.5; bu.x = rand(0, w.W); }
      var c = Math.floor(bu.x), r = Math.floor(bu.y);
      // （第6拡張：カーテンのマスは幕ごしに見える）
      bu.hidden = r >= w.H || (w.solid(c, r) && !(r >= 0 && c >= 0 && c < w.W && w.grid[r * w.W + c] === 6));
    }

    // 巻き戻しボタンをそっと光らせる（長いあいだ進まないとき）
    var stuck = w.state === 'play' && (w.time - this.lastProgress > 25);
    this.ui.rewindPulse += ((stuck ? 1 : 0) - this.ui.rewindPulse) * Math.min(1, dt * 3);
  };

  /* ---------- ループ ---------- */
  Game.prototype.frame = function (ts) {
    root.requestAnimationFrame(this.frame);
    var dt = this.last ? (ts - this.last) / 1000 : 1 / 60;
    this.last = ts;
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.1);
    this.update(dt);
    this.draw();
  };

  Game.prototype.update = function (dt) {
    var ui = this.ui, fx = this.fx;
    this.time += dt;
    ui.fade += (ui.fadeTarget - ui.fade) * Math.min(1, dt * 9);
    if (Math.abs(ui.fade - ui.fadeTarget) < 0.004) ui.fade = ui.fadeTarget;
    ui.menuOpen += (ui.menuTarget - ui.menuOpen) * Math.min(1, dt * 12);

    if (this.transition) {
      this.transition.t += dt;
      if (this.transition.t >= this.transition.dur) {
        var then = this.transition.then;
        this.transition = null;
        then();
      }
    }

    var inp = this.input.consume();
    var pend = this.pending;
    if (inp.jump) { pend.jump = true; pend.flickDir = inp.flickDir; }
    if (inp.detach) pend.detach = true;
    if (inp.skip) pend.skip = true;
    if (inp.transfer) pend.transfer = true;
    // お助け：考え中は世界を止めておく（考えた結果が、そのまま本物の世界で起きるように）。考え中・実行中は指の入力を捨てる
    var help = this.help;
    if (help.state === 'think') this.helpThink();
    if (help.state !== 'idle') { pend.jump = pend.detach = pend.skip = pend.transfer = false; pend.tap = null; pend.flickDir = 0; inp.dir = 0; inp.held = false; }
    var paused = ui.menuTarget > 0 || this.transition || help.state === 'think';
    if (paused) { pend.jump = pend.detach = pend.skip = pend.transfer = false; pend.tap = null; inp.dir = 0; inp.held = false; }

    if (fx.hitstop > 0) {
      fx.hitstop -= dt;
    } else if (!paused) {
      this.acc += dt;
      var n = 0;
      while (this.acc >= DT && n < 6) {
        var stepIn = help.state === 'run' ? this.helpInput() : { dir: inp.dir, held: inp.held, jump: pend.jump, detach: pend.detach, skip: pend.skip, flickDir: pend.flickDir,
          tap: pend.tap, transfer: pend.transfer };
        pend.jump = pend.detach = pend.skip = pend.transfer = false; pend.flickDir = 0; pend.tap = null;
        var wb = this.world.body, wec = this.world.eyeCell();
        fx.eyePrev = { x: wb.x + wb.off.x + wec[0], y: wb.y + wb.off.y + wec[1] };
        this.world.step(DT, stepIn);
        this.acc -= DT;
        n++;
        this.handleEvents();
        if (fx.hitstop > 0) { this.acc = 0; break; }
      }
      if (n >= 6) this.acc = 0;
    }

    this.updateHints(dt);
    this.updateFx(dt);
    // お助けの星：考え中・実行中は光る（考え中は回る）
    ui.helpGlow = (ui.helpGlow || 0) + ((help.state !== 'idle' ? 1 : 0) - (ui.helpGlow || 0)) * Math.min(1, dt * 8);
    if (help.state === 'think') ui.helpSpin = (ui.helpSpin || 0) + dt * 5;
    else ui.helpSpin = (ui.helpSpin || 0) * Math.max(0, 1 - dt * 6);

    // クリアしたら次の面へ
    if (this.world.finished && !this.transition && !this.celebrate) {
      if (this.levelIndex < LEVELS.length - 1) this.goTo(this.levelIndex + 1);
      else this.startCelebration();
    }
    if (this.celebrate > 0) this.updateCelebration(dt);
  };

  /* ---------- お助け（BRIEF-HELP） ---------- */
  // 押すと、今の状態から次の一手を考え（js/helper.js）、その一手だけをふつうの速さで実行する。
  // 考えるのは1フレームに少しずつ（画面は止めない）。上限の時間をこえたら詰みとして、最初からやり直して最初の一手をする
  var HELP_SLICE_MS = 10, HELP_LIMIT_MS = 3000, HELP_MAX_STEPS = 150000;
  function nowMs() { return root.performance && root.performance.now ? root.performance.now() : Date.now(); }

  Game.prototype.helpCancel = function () {
    var h = this.help;
    h.state = 'idle'; h.search = null; h.runner = null; h.rest = null; h.restarted = false;
  };

  Game.prototype.helpPress = function () {
    var h = this.help, w = this.world;
    if (h.state !== 'idle') return;            // 考え中・実行中にもう一度押しても重ねない
    if (this.transition || this.celebrate > 0 || this.ui.menuTarget) return;
    if (w.state !== 'play' && w.state !== 'intro') return;
    Sfx.help();
    this.input.reset();
    h.state = 'think'; h.t0 = nowMs(); h.restarted = false;
    h.search = new Helper.Search(w, { plan: (BP.HELP_PLANS || {})[this.def.id], live: h.rest, maxSteps: HELP_MAX_STEPS });
    this.lastAction = w.time;
  };

  Game.prototype.helpThink = function () {
    var h = this.help, t = nowMs();
    while (!h.search.done && nowMs() - t < HELP_SLICE_MS) h.search.work(2000);
    if (!h.search.done && nowMs() - h.t0 > HELP_LIMIT_MS) h.search.giveUp(false);
    if (!h.search.done) return;
    var r = h.search.result;
    h.log.push({ level: this.def.id, ms: Math.round(nowMs() - h.t0), via: r.restart ? 'restart' : r.via, steps: r.steps,
      acts: r.acts ? r.acts.map(Helper.actName).join(' ') : '' });
    if (h.log.length > 200) h.log.shift();
    if (r.restart) {
      // 詰み：面を最初からやり直し（ふつうのやり直しと同じ見た目）、その状態から最初の一手を考える
      if (h.restarted) { this.helpCancel(); return; }
      this.rewind();
      h.rest = null; h.restarted = true; h.t0 = nowMs();
      h.search = new Helper.Search(this.world, { plan: (BP.HELP_PLANS || {})[this.def.id], maxSteps: HELP_MAX_STEPS });
      return;
    }
    h.runner = new Helper.Runner(r.acts, r.rest); h.rest = null; h.search = null;
    h.state = 'run';
    var b = this.world.body, bb = this.world.bodyBounds();
    this.burst(b.x + (bb.minx + bb.maxx + 1) / 2, b.y + bb.miny, 7, { speed: [0.8, 2.2], life: [0.35, 0.7], size: [0.06, 0.12], colors: ['#ffe27a', '#ffffff'], kind: 'star', drag: 3 });
  };

  // 実行中：1歩ぶんの入力を、お助けの手からもらう（js/helper.js の Runner。テストと同じもの）
  Game.prototype.helpInput = function () {
    var h = this.help, inp = h.runner ? h.runner.next(this.world) : null;
    if (inp) return inp;
    if (h.runner) h.rest = h.runner.rest;
    h.runner = null; h.state = 'idle';
    return { dir: 0, held: false };
  };

  // 全部クリア：星がたくさん降って、そのあと面えらびを開く
  Game.prototype.startCelebration = function () {
    this.celebrate = 4.5;
    this.celebrateT = 0;
    Sfx.fanfare();
    this.fx.edge.hold = true; this.fx.edge.rgb = '255,222,90';
  };

  Game.prototype.updateCelebration = function (dt) {
    this.celebrate -= dt;
    this.celebrateT += dt;
    var w = this.world;
    if (Math.random() < dt * 40) {
      this.burst(rand(1, w.W - 1), -0.5, 1, {
        speed: [1.5, 3.5], angle: Math.PI / 2, spread: 0.5, life: [3.8, 5], size: [0.16, 0.3],
        colors: ['#ffe36a', '#b8ff8a', '#ffffff', '#ffb347', '#8fd3ff'], kind: 'star', g: 2.5, drag: 0.6, shrink: false
      });
    }
    if (Math.random() < dt * 2.5) Sfx.merge(2 + ((Math.random() * 14) | 0));
    if (this.celebrate <= 0) {
      // 面えらびを開き、うしろでは第1面を用意しておく（もう一回あそべる）
      this.celebrate = 0;
      this.ui.menuTarget = 1;
      this.ui.menuPage = 0;
      this.loadLevel(0);
    }
  };

  Game.prototype.draw = function () {
    var fx = this.fx;
    var sx = fx.squashX, sy = fx.squashY;
    // 体の大きさに応じてばねの強さを弱める
    var bb = this.world.bodyBounds();
    var k = 1 / Math.sqrt(Math.max(1, Math.max(bb.w, bb.h) * 0.7));
    fx.squashX = 1 + (sx - 1) * k; fx.squashY = 1 + (sy - 1) * k;
    this.renderer.draw(this.world, fx, this.ui, this.time);
    fx.squashX = sx; fx.squashY = sy;
  };

  BP.Game = Game;

  function boot() {
    var canvas = document.getElementById('game');
    BP.game = new Game(canvas);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
