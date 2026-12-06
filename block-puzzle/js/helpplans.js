/*
 * ブロック合体パズル — お助け（BRIEF-HELP）：面ごとに前もって用意した「最初からクリアまでの手の列」。
 * tests/help-plans.js --build で作る（幅優先の探索。重い面は模範解答の流れを道しるべにした探索。第6・34面は手で作った列）。
 * お助けはこれをそのまま再生するのではなく、今の状態から「この列のどこに合流すればクリアまで届くか」を
 * 実際に流して確かめるのに使う（js/helper.js の Search）。手の名前は js/helper.js の parseAct を見る。
 */
(function (root) {
  'use strict';
  var HELP_PLANS = {
    1: 'walkR jumpL climbL leapR leapR',
    2: 'jumpR leapR',
    3: 'climbR jumpR detach jumpR leapR',
    4: 'climbR jumpR jumpL detach detach jumpL leapL',
    5: 'climbR jumpL jumpR leapR detach detach jumpR leapR',
    6: 'walkL walkL goto15 detach detach jumpR leapR jumpL detach detach goto1',
    7: 'leapR tap0 hopL jumpR',
    8: 'walkR tap0 jumpR leapR jumpUp',
    9: 'leapR jumpR walkR tap0 hopL jumpR',
    10: 'walkL tap1 hopR leapR leapR walkR',
    11: 'walkL walkL jumpR leapR',
    12: 'tap0 jumpR leapR detach jumpR jumpR',
    13: 'walkR walkR jumpR tap1 jumpR jumpL leapR',
    14: 'leapR jumpR jumpR leapR jumpUp jumpR detach',
    15: 'walkR leapL leapR detach jumpR',
    16: 'jumpR leapR walkR',
    17: 'climbR tap2 jumpR jumpR climbL leapR',
    18: 'jumpL walkR climbR detach jumpUp wait jumpR jumpR jumpR leapR climbL',
    19: 'walkR climbL leapR',
    20: 'jumpL climbR leapR',
    21: 'jumpR jumpR leapL walkL jumpR leapL',
    22: 'hopL hopL jumpL jumpR leapR',
    23: 'jumpL leapR tap0 jumpR',
    24: 'jumpR leapL jumpR leapR',
    25: 'walkR walkR jumpR leapL leapR jumpR',
    26: 'walkR jumpR leapR leapR',
    27: 'jumpL leapR hopR leapR',
    28: 'jumpR leapL jumpR leapR',
    29: 'leapR leapL jumpL jumpL',
    30: 'leapR tap1 jumpR leapR',
    31: 'leapR leapL leapR jumpR leapR',
    32: 'leapR climbL leapR detach jumpR',
    33: 'climbL jumpR jumpR jumpR tap1 leapR jumpR detach',
    34: 'walkL walkL walkR walkR walkR flyR0 climbR hopR wait jumpR leapR',
    35: 'jumpL jumpL jumpR leapR',
    36: 'jumpL leapR jumpR',
    37: 'leapR jumpR jumpL leapL jumpL jumpR leapR',
    38: 'jumpR detach jumpR detach jumpL leapL',
    39: 'walkR climbR tap0 climbL leapR jumpR',
    40: 'walkR leapL jumpL leapR leapR',
    41: 'walkL leapR jumpR jumpR jumpR',
    42: 'climbL jumpR leapR',
    43: 'leapR tap0 tap2 jumpL leapR leapL',
    44: 'jumpR jumpL jumpR jumpR leapR',
    45: 'walkR climbL leapR',
    46: 'climbR jumpR jumpL jumpL detach jumpL',
    47: 'climbR jumpL leapL',
    48: 'jumpL leapR leapR',
    49: 'walkR jumpL tap1 jumpR leapR leapR',
    50: 'walkR leapL tap1 jumpR leapR leapR'
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HELP_PLANS;
  root.BP = root.BP || {};
  root.BP.HELP_PLANS = HELP_PLANS;
})(typeof window !== 'undefined' ? window : globalThis);
