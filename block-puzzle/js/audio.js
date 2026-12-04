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
    land: function (v) { var k = Math.min(1, Math.max(0.2, (v || 4) / 8)); tone('sine', 150, 70, 0.1, 0.22 * k); },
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
      var base = color === 'blue' ? 587.33 : 523.25;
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
    fanfare: function () {
      var seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < seq.length; i++) tone('triangle', seq[i], seq[i], 0.3, 0.22, i * 0.13);
    }
  };

  root.BP = root.BP || {};
  root.BP.Sfx = Sfx;
})(typeof window !== 'undefined' ? window : globalThis);
