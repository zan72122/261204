/*
 * ヘッドレス検証用ドライバ：台本どおりの入力をエンジンに流す。
 * 使い方: node block-puzzle/tests/verify-levels.js
 */
'use strict';
var Engine = require('../js/engine.js');

var DT = 1 / 120;

// script: [{dir, t} | fn(world)→step | {jump:true} | {detach:true} | {tap:[x,y]} | {transfer:true} | {wait:t} | {until:fn, dir, max} ...]
function run(levelDef, script, opts) {
  opts = opts || {};
  var w = new Engine.World(levelDef);
  var log = [];
  var eventsAll = [];
  function tick(input) {
    w.step(DT, input);
    var ev = w.drainEvents();
    for (var i = 0; i < ev.length; i++) eventsAll.push(ev[i]);
  }
  // イントロを飛ばさずに流す（実プレイと同じ）
  var guard = 0;
  while (w.state === 'intro' && guard++ < 1000) tick({});
  for (var s = 0; s < script.length && w.state === 'play'; s++) {
    var st = script[s];
    if (typeof st === 'function') st = st(w); // その時の状態から入力を決める（例：ブロックの今の位置をタップ）
    if (st.jump || st.detach || st.tap || st.transfer) {
      tick({
        dir: st.dir || 0, held: !!st.dir, jump: !!st.jump, detach: !!st.detach, flickDir: st.flickDir || 0,
        tap: st.tap ? { x: st.tap[0], y: st.tap[1] } : null, transfer: !!st.transfer
      });
      continue;
    }
    if (st.until) {
      var max = st.max || 10;
      var n = 0;
      while (!st.until(w) && n * DT < max && w.state === 'play') { tick({ dir: st.dir || 0, held: !!st.dir || !!st.held }); n++; }
      if (!st.until(w) && w.state === 'play') log.push('until-timeout at step ' + s + (st.label ? ' (' + st.label + ')' : ''));
      continue;
    }
    var steps = Math.round((st.t || st.wait || st.still || 0) / DT);
    for (var k = 0; k < steps && w.state === 'play'; k++) tick({ dir: st.dir || 0, held: !!st.dir || !!st.still });
  }
  // クリア演出の終わりまで
  var g2 = 0;
  while (w.state === 'clear' && !w.finished && g2++ < 1000) tick({});
  return { world: w, cleared: w.finished || w.state === 'clear', time: w.time, log: log, events: eventsAll };
}

function shapeString(w) {
  var rel = w.bodyRel();
  var bb = w.bodyBounds();
  var lines = [];
  for (var y = bb.miny; y <= bb.maxy; y++) {
    var s = '';
    for (var x = bb.minx; x <= bb.maxx; x++) {
      var ec = w.eyeCell ? w.eyeCell() : [0, 0];
      var isH = x === ec[0] && y === ec[1];
      var has = rel.some(function (c) { return c[0] === x && c[1] === y; });
      s += isH ? 'H' : has ? '#' : '.';
    }
    lines.push(s);
  }
  return lines.join('\n');
}

function snapshot(w) {
  var b = w.body;
  return 'body@(' + b.x.toFixed(3) + ',' + b.y.toFixed(3) + ') ' + (b.color || '') + ' grounded=' + b.grounded + ' pieces=' + b.pieces.length +
    '\n' + shapeString(w) + '\nblocks: ' + w.blocks.map(function (B) {
      return B.letter + (B.color && B.color !== 'yellow' ? ':' + B.color : '') + '@(' + B.x.toFixed(2) + ',' + B.y.toFixed(2) + ')' + (B.locked ? 'L' : '');
    }).join(' ');
}

module.exports = { run: run, DT: DT, shapeString: shapeString, snapshot: snapshot };
