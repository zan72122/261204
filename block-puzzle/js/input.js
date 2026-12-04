/*
 * 一本指の操作（本命）＋キーボード（PC確認用の補助）。
 *   左右ドラッグ＝移動 / 上フリック＝ジャンプ / ダブルタップ＝最後のブロックを外す
 *   となりの違う色のブロックをタップ＝乗り移り（拡張）
 *   ←→ 移動 / ↑・スペース ジャンプ / ↓・X 外す / E・Enter 乗り移り / R 最初から / M・Esc 面えらび
 */
(function (root) {
  'use strict';

  var DEAD = 14;        // 左右ドラッグの遊び（px）
  var LEASH = 30;       // 基準点が指についてくる距離（向きをすぐ変えられる）
  var FLICK_DIST = 22;  // 上フリックに必要な移動量（px）
  var FLICK_V = 0.25;   // 上フリックに必要な速さ（px/ms）
  var SLOW_UP = 48;     // ゆっくりでも、指をこれだけ上へ動かしたらジャンプ（5歳児向け）
  var FLICK_WIN = 160;  // フリック判定の時間窓（ms）
  var TAP_MS = 300, TAP_MOVE = 22, DOUBLE_MS = 450, DOUBLE_DIST = 100;

  function now() { return (root.performance && performance.now) ? performance.now() : Date.now(); }

  function Input(el, opts) {
    this.el = el;
    this.opts = opts || {};
    this.pid = null;
    this.ui = null;
    this.samples = [];
    this.touchDir = 0;
    this.touchHeld = false;
    this.flickDrift = 0;
    this.flickArmed = true;
    this.keys = {};
    this.edges = { jump: false, detach: false, skip: false, flickDir: 0, transfer: false };
    this.lastTap = null;
    this.transferTapT = -1e9; // 乗り移ったタップの時刻（直後のタップはダブルタップにも乗り移りにもしない）
    this.lastPoint = null;
    this.lastDirReported = 0;
    this.other = null;
    this.bind();
  }

  Input.prototype.pos = function (e) {
    var r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  Input.prototype.bind = function () {
    var self = this, el = this.el;
    el.addEventListener('pointerdown', function (e) { self.down(e); e.preventDefault(); }, { passive: false });
    el.addEventListener('pointermove', function (e) { self.move(e); e.preventDefault(); }, { passive: false });
    el.addEventListener('pointerup', function (e) { self.up(e, false); e.preventDefault(); }, { passive: false });
    el.addEventListener('pointercancel', function (e) { self.up(e, true); }, { passive: false });
    el.addEventListener('lostpointercapture', function (e) { if (e.pointerId === self.pid) self.up(e, true); });
    // iOS のピンチ・長押しメニュー・ダブルタップ拡大を止める
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
    });
    document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    // iOS は指を離したとき（touchend）でないと音を起こせないことがある
    ['touchend', 'pointerup', 'click'].forEach(function (n) {
      document.addEventListener(n, function () { if (self.opts.onAny) self.opts.onAny(); }, true);
    });
    root.addEventListener('keydown', function (e) { self.keydown(e); });
    root.addEventListener('keyup', function (e) { self.keys[e.code] = false; });
    root.addEventListener('blur', function () { self.keys = {}; self.reset(); });
  };

  Input.prototype.reset = function () {
    this.pid = null; this.touchHeld = false; this.touchDir = 0; this.samples = []; this.flickDrift = 0;
    this.other = null; this.ui = null; this.lastTap = null;
    this.edges.jump = false; this.edges.detach = false; this.edges.skip = false; this.edges.flickDir = 0; this.edges.transfer = false;
  };

  Input.prototype.down = function (e) {
    if (this.opts.onAny) this.opts.onAny();
    var p = this.pos(e);
    this.lastPoint = { x: p.x, y: p.y, t: now() };
    if (this.pid !== null || this.ui || this.other != null) return; // 指は1本だけ
    var hit = this.opts.uiHit ? this.opts.uiHit(p.x, p.y) : null;
    if (hit) {
      this.ui = { id: hit, pid: e.pointerId };
      if (this.opts.onUIPress) this.opts.onUIPress(hit, true);
      return;
    }
    if (this.opts.onPointer && this.opts.onPointer('down', p.x, p.y)) {
      this.other = e.pointerId; // 面えらび画面など、ゲーム以外の操作
      return;
    }
    this.pid = e.pointerId;
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    var t = now();
    this.anchorX = p.x;
    this.start = { x: p.x, y: p.y, t: t };
    this.maxMove = 0;
    this.samples = [{ x: p.x, y: p.y, t: t }];
    this.flickArmed = true;
    this.low = { x: p.x, y: p.y };
    this.touchHeld = true;
    this.touchDir = 0;
    this.flickDrift = 0;
    this.edges.skip = true;
  };

  Input.prototype.move = function (e) {
    var p = this.pos(e);
    if (this.other === e.pointerId) { if (this.opts.onPointer) this.opts.onPointer('move', p.x, p.y); return; }
    if (this.ui && e.pointerId === this.ui.pid) {
      var still = this.opts.uiHit ? this.opts.uiHit(p.x, p.y) === this.ui.id : false;
      if (this.opts.onUIPress) this.opts.onUIPress(this.ui.id, still);
      return;
    }
    if (e.pointerId !== this.pid) return;
    var t = now();
    this.lastPoint = { x: p.x, y: p.y, t: t };
    this.samples.push({ x: p.x, y: p.y, t: t });
    while (this.samples.length > 2 && t - this.samples[0].t > FLICK_WIN) this.samples.shift();
    var md = Math.hypot(p.x - this.start.x, p.y - this.start.y);
    if (md > this.maxMove) this.maxMove = md;

    this.checkFlick(t);

    // 左右：指から LEASH 以上離れないように基準点がついてくる
    var dx = p.x - this.anchorX;
    if (dx > LEASH) this.anchorX = p.x - LEASH;
    if (dx < -LEASH) this.anchorX = p.x + LEASH;
    dx = p.x - this.anchorX;
    var d = dx > DEAD ? 1 : dx < -DEAD ? -1 : 0;
    if (d !== 0) this.flickDrift = 0;
    this.touchDir = d;
  };

  Input.prototype.checkFlick = function (t) {
    var s = this.samples;
    if (s.length < 2) return;
    var cur = s[s.length - 1];
    if (!this.flickArmed) {
      // 指が上へ動くのをやめたら、次のフリックを受け付ける
      var prev = s[Math.max(0, s.length - 4)];
      var vy = (cur.y - prev.y) / Math.max(1, cur.t - prev.t);
      if (vy > -0.08) { this.flickArmed = true; this.low = { x: cur.x, y: cur.y }; }
      return;
    }
    // いちばん下の点（ゆっくりスワイプ用）
    if (!this.low || cur.y > this.low.y || Math.abs(cur.x - this.low.x) > SLOW_UP * 1.5) this.low = { x: cur.x, y: cur.y };
    var base = s[0];
    for (var i = 1; i < s.length - 1; i++) if (s[i].y > base.y) base = s[i];
    var dy = cur.y - base.y, dxx = cur.x - base.x, dt = Math.max(1, cur.t - base.t);
    var fast = -dy >= FLICK_DIST && (-dy / dt) >= FLICK_V && -dy > 0.55 * Math.abs(dxx);
    var slowUp = this.low.y - cur.y, slowDx = cur.x - this.low.x;
    var slow = slowUp >= SLOW_UP && slowUp > 0.9 * Math.abs(slowDx);
    if (slow && !fast) { dy = -slowUp; dxx = slowDx; }
    if (fast || slow) {
      this.flickArmed = false;
      var fd = Math.abs(dxx) > 0.45 * (-dy) ? (dxx > 0 ? 1 : -1) : 0;
      this.edges.jump = true;
      this.edges.flickDir = fd;
      if (fd !== 0 && this.touchDir === 0) this.flickDrift = fd;
      this.gesture('flick');
      // 難易度改修：斜めのフリック（ななめ上へ跳ぶ）は、斜めのヒントにも数える
      if (fd !== 0) this.gesture(fd > 0 ? 'flick-right' : 'flick-left');
    }
  };

  Input.prototype.up = function (e, cancelled) {
    if (this.other === e.pointerId) {
      this.other = null;
      var po = this.pos(e);
      if (this.opts.onPointer) this.opts.onPointer(cancelled ? 'cancel' : 'up', po.x, po.y);
      return;
    }
    if (this.ui && e.pointerId === this.ui.pid) {
      var p0 = this.pos(e);
      var id = this.ui.id;
      var hit = this.opts.uiHit ? this.opts.uiHit(p0.x, p0.y) : null;
      this.ui = null;
      if (this.opts.onUIPress) this.opts.onUIPress(id, false);
      if (!cancelled && hit === id && this.opts.onUI) this.opts.onUI(id);
      return;
    }
    if (e.pointerId !== this.pid) return;
    var t = now();
    if (!cancelled) {
      var p = this.pos(e);
      this.samples.push({ x: p.x, y: p.y, t: t });
      this.checkFlick(t);
      var dur = t - this.start.t;
      if (dur < TAP_MS && this.maxMove < TAP_MOVE) {
        var lt = this.lastTap;
        if (t - this.transferTapT < DOUBLE_MS) {
          // 乗り移った直後のもう一回のタップ（ダブルタップのつもり）は何もしない：行ったり来たりや、うっかり外すのを防ぐ
          this.lastTap = null;
        } else if (this.opts.onTap && this.opts.onTap(p.x, p.y)) {
          // となりの違う色のブロックをタップ → 乗り移り
          this.lastTap = null;
          this.transferTapT = t;
          this.gesture('tap');
        } else if (lt && t - lt.t < DOUBLE_MS && Math.hypot(p.x - lt.x, p.y - lt.y) < DOUBLE_DIST) {
          this.edges.detach = true;
          this.lastTap = null;
          this.gesture('doubletap');
        } else {
          this.lastTap = { t: t, x: p.x, y: p.y };
        }
      } else {
        this.lastTap = null;
      }
    }
    this.pid = null;
    this.touchHeld = false;
    this.touchDir = 0;
    this.samples = [];
  };

  Input.prototype.keydown = function (e) {
    if (this.opts.onAny) this.opts.onAny();
    var c = e.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Backspace'].indexOf(c) >= 0) e.preventDefault();
    if (e.repeat) { this.keys[c] = true; return; }
    this.keys[c] = true;
    this.edges.skip = true;
    if (c === 'ArrowUp' || c === 'KeyW' || c === 'Space') {
      this.edges.jump = true; this.edges.flickDir = 0; this.gesture('flick');
      var kd = (this.keys.ArrowRight || this.keys.KeyD ? 1 : 0) - (this.keys.ArrowLeft || this.keys.KeyA ? 1 : 0);
      if (kd !== 0) this.gesture(kd > 0 ? 'flick-right' : 'flick-left');
    }
    if (c === 'ArrowDown' || c === 'KeyS' || c === 'KeyX' || c === 'Backspace') { this.edges.detach = true; this.gesture('doubletap'); }
    if (c === 'KeyE' || c === 'Enter' || c === 'KeyT') { this.edges.transfer = true; this.gesture('tap'); }
    if (c === 'KeyR' && this.opts.onUI) this.opts.onUI('rewind');
    if ((c === 'KeyM' || c === 'Escape') && this.opts.onUI) this.opts.onUI('menu');
  };

  Input.prototype.gesture = function (g) { if (this.opts.onGesture) this.opts.onGesture(g); };

  // 1フレームぶんの入力を取り出す（押した瞬間系はここで消費）
  Input.prototype.consume = function () {
    var k = this.keys;
    var kl = k.ArrowLeft || k.KeyA, kr = k.ArrowRight || k.KeyD;
    var kbDir = (kr ? 1 : 0) - (kl ? 1 : 0);
    var kbHeld = !!(kl || kr);
    var dir = kbHeld ? kbDir : (this.touchDir || this.flickDrift);
    var held = kbHeld || this.touchHeld;
    if (dir !== this.lastDirReported) {
      if (dir < 0) this.gesture('drag-left');
      if (dir > 0) this.gesture('drag-right');
      this.lastDirReported = dir;
    }
    var out = {
      dir: dir, held: held,
      jump: this.edges.jump, detach: this.edges.detach, skip: this.edges.skip,
      flickDir: this.edges.flickDir, transfer: this.edges.transfer
    };
    this.edges.jump = false; this.edges.detach = false; this.edges.skip = false; this.edges.flickDir = 0; this.edges.transfer = false;
    return out;
  };

  root.BP = root.BP || {};
  root.BP.Input = Input;
})(typeof window !== 'undefined' ? window : globalThis);
