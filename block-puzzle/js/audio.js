/*
 * 効果音（WebAudio で合成。音声ファイルなし）。
 * iOS は最初のタッチで AudioContext を起こす必要がある → unlock() を入力時に呼ぶ。
 */
(function (root) {
  'use strict';

  var ctx = null, master = null, noiseBuf = null, unlocked = false;
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];

  function unlock() {
    if (unlocked && ctx && ctx.state === 'running') return;
    try {
      if (!ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      // iOS 対策：無音を一瞬鳴らす
      var o = ctx.createOscillator(), g = ctx.createGain();
      g.gain.value = 0; o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + 0.01);
      unlocked = ctx.state === 'running';
    } catch (e) { /* 音が出なくても遊べる */ }
  }

  function ready() { return ctx && ctx.state === 'running'; }

  function tone(type, f0, f1, dur, vol, delay) {
    if (!ready()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, fromHz, toHz, delay) {
    if (!ready()) return;
    var t = ctx.currentTime + (delay || 0);
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(fromHz, t);
    f.frequency.exponentialRampToValueAtTime(toHz, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.02);
  }

  var Sfx = {
    unlock: unlock,
    jump: function () { tone('sine', 330, 700, 0.16, 0.22); },
    // 着地。第4拡張の面では n＝重さ（マス数）を渡す：重いほど低く、長く、どしんと響く（n が 0 なら今までどおり）
    land: function (v, n) {
      var k = Math.min(1, Math.max(0.2, (v || 4) / 8));
      if (!n) { tone('sine', 150, 70, 0.1, 0.22 * k); return; }
      var p = 1 / (1 + 0.16 * (n - 1));
      tone('sine', 165 * p, 75 * p, 0.1 + 0.025 * Math.min(n, 8), 0.22 * k * Math.min(1.5, 1 + 0.07 * (n - 1)));
      if (n >= 3) { tone('sine', 70 * p, 38, 0.22, 0.2 * k); noise(0.14, 0.05 * k, 320, 120); }
    },
    step: function () { tone('sine', 220, 180, 0.05, 0.06); },
    bonk: function () { tone('square', 140, 110, 0.06, 0.05); },
    merge: function (size) {
      // 大きくなるほど音が高くなる
      var i = Math.min(PENTA.length - 2, Math.max(0, Math.floor((size || 2) / 2)));
      tone('triangle', PENTA[i], PENTA[i], 0.18, 0.28);
      tone('triangle', PENTA[i + 1] * 1.5, PENTA[i + 1] * 1.5, 0.28, 0.2, 0.07);
      tone('sine', PENTA[i] * 2, PENTA[i] * 2, 0.35, 0.08, 0.07);
    },
    detach: function () { tone('sine', 620, 240, 0.14, 0.25); noise(0.08, 0.05, 2000, 600); },
    nodetach: function () { tone('sine', 200, 180, 0.08, 0.1); },
    armed: function () { tone('sine', 1400, 1400, 0.05, 0.03); },
    // 乗り移り：ふわっと上がる音（色ごとに少し高さを変える）。黄色に戻るときは温かい和音
    transfer: function (color, home) {
      var base = color === 'blue' ? 587.33 : color === 'red' ? 659.25 : 523.25;
      noise(0.22, 0.05, 900, 4200);
      tone('sine', base * 0.5, base * 1.5, 0.2, 0.16);
      tone('triangle', base * 1.5, base * 1.5, 0.22, 0.18, 0.12);
      tone('triangle', base * 2, base * 2, 0.3, 0.14, 0.18);
      if (home) tone('sine', base * 2.5, base * 2.5, 0.45, 0.08, 0.24);
    },
    // 第3拡張：パネルが割れる（くだける音＋明るい上がり音）／跳ね返る（ぼよん）／型と同じ形になった（そっと）
    shatter: function () {
      noise(0.32, 0.16, 5200, 700);
      noise(0.12, 0.08, 1800, 300, 0.03);
      tone('triangle', 1250, 520, 0.18, 0.08);
      tone('sine', 523, 1047, 0.2, 0.12, 0.06);
      tone('sine', 784, 1568, 0.22, 0.09, 0.12);
    },
    boing: function () { tone('sine', 300, 140, 0.16, 0.2); tone('triangle', 520, 380, 0.09, 0.05, 0.02); },
    ping: function () { tone('sine', 1320, 1320, 0.12, 0.05); tone('sine', 1980, 1980, 0.16, 0.035, 0.07); },
    notransfer: function () { tone('sine', 260, 230, 0.07, 0.08); tone('sine', 230, 260, 0.07, 0.06, 0.07); },
    // 第5拡張：泉で塗り替わる（とぷん＋泡が2つ3つのぼる音。色ごとに少し高さを変える。ブロックは小さく）
    splash: function (color, small) {
      var base = color === 'blue' ? 587.33 : color === 'red' ? 659.25 : 523.25, v = small ? 0.5 : 1;
      noise(0.18, 0.07 * v, 1600, 300);
      tone('sine', base * 0.35, base * 0.9, 0.12, 0.2 * v);
      tone('sine', base * 1.2, base * 1.9, 0.06, 0.09 * v, 0.09);
      tone('sine', base * 1.5, base * 2.3, 0.05, 0.07 * v, 0.16);
      if (!small) tone('sine', base * 1.8, base * 2.8, 0.05, 0.06, 0.23);
    },
    // 第6拡張：同じ色のカーテンをすり抜ける（さらさら＋色ごとの小さな鈴）／ちがう色にぶつかる（やわらかい、ぽよん）
    veil: function (color, small) {
      var base = color === 'blue' ? 587.33 : color === 'red' ? 659.25 : 523.25, v = small ? 0.5 : 1;
      noise(0.28, 0.035 * v, 4200, 1500);
      tone('sine', base * 2, base * 2, 0.16, 0.05 * v, 0.03);
      tone('sine', base * 3, base * 3, 0.12, 0.03 * v, 0.1);
    },
    veilBump: function (color) {
      var base = color === 'blue' ? 587.33 : color === 'red' ? 659.25 : 523.25;
      tone('sine', 260, 150, 0.15, 0.18);
      tone('triangle', base * 0.75, base * 0.6, 0.1, 0.05, 0.02);
      noise(0.14, 0.03, 2400, 700);
    },
    // 第4拡張：シーソーがきしむ（傾く向きで少し高さを変える）／止まって、ごとん
    creak: function (dir) {
      var f = dir === 0 ? 120 : dir < 0 ? 105 : 135;
      tone('sawtooth', f, f * 0.8, 0.45, 0.035);
      tone('triangle', f * 2, f * 1.7, 0.35, 0.04, 0.05);
      noise(0.4, 0.03, 500, 260);
    },
    thunk: function () { tone('sine', 95, 50, 0.16, 0.2); noise(0.1, 0.05, 400, 150); },
    // 重さスイッチ：重さが増えるたびに小さく（あと少しほど高く）／入る（かちっ＋上がる2音）／切れる（かちっ＋下がる）
    tick: function (f) { var h = 520 + 520 * Math.min(1, f || 0); tone('sine', h, h, 0.07, 0.07); tone('square', 2400, 2000, 0.02, 0.015); },
    switchOn: function () {
      tone('square', 2600, 1800, 0.025, 0.03); noise(0.04, 0.06, 3000, 1500);
      tone('triangle', 784, 784, 0.16, 0.16, 0.05); tone('triangle', 1175, 1175, 0.28, 0.14, 0.14);
    },
    switchOff: function () { tone('square', 1800, 1300, 0.025, 0.025); tone('triangle', 660, 440, 0.16, 0.1, 0.03); },
    // 扉：すべって開く（ごろごろ上がる）／閉まる（下がって、ごとん）
    doorOpen: function () { noise(0.45, 0.07, 250, 900); tone('sine', 110, 180, 0.4, 0.08); },
    doorClose: function () { noise(0.3, 0.06, 800, 200); tone('sine', 120, 55, 0.18, 0.16, 0.22); },
    // 風に入った：ひゅう
    whoosh: function () { noise(0.5, 0.06, 700, 2600); noise(0.4, 0.03, 2600, 900, 0.18); },
    clear: function () {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) tone('triangle', notes[i], notes[i], 0.32, 0.25, i * 0.09);
      tone('sine', 1046.5, 1046.5, 0.9, 0.12, 0.36);
      tone('sine', 1318.5, 1318.5, 0.9, 0.09, 0.36);
      tone('sine', 1568.0, 1568.0, 0.9, 0.08, 0.36);
    },
    respawn: function () { noise(0.35, 0.08, 400, 2400); tone('sine', 300, 600, 0.25, 0.1, 0.1); },
    rewind: function () { tone('sine', 900, 300, 0.22, 0.15); noise(0.2, 0.04, 3000, 500); },
    ui: function () { tone('sine', 700, 900, 0.07, 0.12); },
    // お助け：きらっと小さな鈴（押したとき）
    help: function () { tone('sine', 1318.5, 1568.0, 0.18, 0.07); tone('sine', 1975.5, 2093.0, 0.22, 0.05, 0.07); },
    fanfare: function () {
      var seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < seq.length; i++) tone('triangle', seq[i], seq[i], 0.3, 0.22, i * 0.13);
    }
  };

  root.BP = root.BP || {};
  root.BP.Sfx = Sfx;
})(typeof window !== 'undefined' ? window : globalThis);
