// アイテム表（ブリーフの表どおりの大きさ。写真の写り方に合わせた補正は ref / unitH などで行う）
// ref: 写真の「実体の外わく」のどちらの辺を、どの実寸(m)に合わせるか
// face: 写真のなかで顔（前）が向いている向き 1=右 -1=左
// mat: rigid / soft / round / liquid / melty / floaty / living
// kind: object / food / animal / person / vehicle / building / nature
// pref: その子が主役のときに選ばれやすい観点 h=たかさ w=よこ a=ひろさ v=かさ
// highView: 写真が上から撮られている物。これが大きく写る場面ではカメラの目の高さを最低これだけ上げる
// unitH: 積むときの1つぶんの高さ（写真の高さに対する割合）。上面が写っている物は小さくする
// voice: 読み上げで使うかぞえかた（漢字で書くと読み上げが正しく読む）
const I = (id, name, counter, w, h, d, vol, mat, kind, o = {}) =>
  Object.assign({ id, name, counter, w, h, d, vol, mat, kind, face: 1, unitH: 1, pref: 'h' }, o);

export const ITEMS = [
  I('ant', 'あり', '匹', 0.008, 0.0045, 0.004, 5e-8, 'living', 'animal', { ref: ['w', 0.0085], pref: 'w', swarm: 1, light: 1, sound: 'tiny' }),
  I('block', 'つみき', '個', 0.05, 0.05, 0.05, 1.25e-4, 'rigid', 'object', { ref: ['h', 0.05], unitH: 0.92, pref: 'h', stable: 1, sound: 'wood' }),
  I('pudding', 'プリン', '個', 0.09, 0.07, 0.09, 1.5e-4, 'soft', 'food', { ref: ['w', 0.17], unitH: 0.8, pref: 'h', jelly: 1, food: 1, sound: 'jelly' }),
  I('apple', 'りんご', '個', 0.085, 0.09, 0.085, 2.5e-4, 'round', 'food', { ref: ['w', 0.085], pref: 'v', food: 1, sound: 'apple' }),
  I('cup', 'コップの水', '杯', 0.07, 0.1, 0.07, 2e-4, 'liquid', 'object', { ref: ['h', 0.1], unitH: 0.95, pref: 'v', container: 1, glass: 1, sound: 'glass' }),
  I('icecream', 'アイス', '個', 0.16, 0.07, 0.07, 1.5e-4, 'melty', 'food', { ref: ['w', 0.16], pref: 'w', food: 1, sound: 'soft' }),
  I('ball', 'ボール', '個', 0.25, 0.25, 0.25, 8e-3, 'round', 'object', { ref: ['w', 0.25], pref: 'h', bouncy: 1, sound: 'ball' }),
  I('cat', 'ねこ', '匹', 0.45, 0.32, 0.18, 4e-3, 'living', 'animal', { ref: ['h', 0.32], pref: 'w', voice: 'にゃー', sound: 'cat' }),
  I('bucket', 'バケツの水', '杯', 0.32, 0.3, 0.3, 0.01, 'liquid', 'object', { ref: ['w', 0.34], unitH: 0.8, pref: 'v', container: 1, sound: 'metal' }),
  I('teddy', 'くまのぬいぐるみ', '個', 0.16, 0.4, 0.15, 0.01, 'soft', 'object', { ref: ['h', 0.4], pref: 'h', plush: 1, sound: 'soft' }),
  I('balloon', 'ふうせん', '個', 0.26, 0.5, 0.26, 0.012, 'floaty', 'object', { ref: ['h', 0.5], pref: 'v', sound: 'balloon' }),
  I('dog', 'いぬ', '匹', 0.65, 0.5, 0.25, 0.012, 'living', 'animal', { ref: ['w', 0.65], pref: 'w', voice: 'わんわん', sound: 'dog' }),
  I('futon', 'おふとん', '枚', 1.0, 0.45, 0.7, 0.3, 'soft', 'object', { ref: ['w', 1.0], unitH: 0.97, pref: 'a', sound: 'soft' }),
  I('girl', 'おんなのこ', '人', 0.38, 1.1, 0.2, 0.019, 'living', 'person', { ref: ['h', 1.1], pref: 'h', voice: 'もう！', sound: 'girl' }),
  I('bathtub', 'おふろ', '杯', 1.5, 0.6, 0.75, 0.25, 'liquid', 'object', { ref: ['w', 1.5], unitH: 0.8, pref: 'v', container: 1, highView: 0.25, sound: 'water' }),
  I('man', 'おとこのひと', '人', 0.5, 1.7, 0.3, 0.068, 'living', 'person', { ref: ['h', 1.7], pref: 'h', voice: 'こらー！', sound: 'man' }),
  I('car', 'くるま', '台', 4.4, 1.6, 1.8, 8, 'rigid', 'vehicle', { ref: ['w', 4.4], face: -1, pref: 'w', heavy: 1, drives: 1, sound: 'car' }),
  I('elephant', 'ぞう', '頭', 5.5, 3.2, 2.5, 5.5, 'living', 'animal', { ref: ['h', 3.2], pref: 'h', heavy: 1, voice: 'ぱおーん', sound: 'elephant' }),
  I('bus', 'バス', '台', 11, 3.1, 2.5, 70, 'rigid', 'vehicle', { ref: ['w', 11], face: -1, pref: 'w', heavy: 1, drives: 1, flatTop: 1, sound: 'bus' }),
  I('giraffe', 'きりん', '頭', 3.0, 5.0, 1.2, 1.2, 'living', 'animal', { ref: ['h', 5.0], pref: 'h', heavy: 1, tall: 1, sound: 'giraffe' }),
  I('dino', 'きょうりゅう', '頭', 10, 5.0, 2.5, 8, 'living', 'animal', { ref: ['w', 10], pref: 'w', heavy: 1, voice: 'がおー', sound: 'dino' }),
  I('house', 'おうち', '軒', 9, 7.5, 8, 400, 'rigid', 'building', { ref: ['h', 7.5], pref: 'a', heavy: 1, sound: 'house' }),
  I('whale', 'くじら', '頭', 24, 6, 5, 150, 'living', 'animal', { ref: ['w', 24], face: -1, pref: 'w', heavy: 1, spout: 1, sound: 'whale' }),
  I('shinkansen', 'しんかんせん', '両', 25, 3.7, 3.4, 280, 'rigid', 'vehicle', { ref: ['w', 25], pref: 'w', heavy: 1, drives: 1, fast: 1, flatTop: 1, sound: 'train' }),
  I('pool', 'プール', '杯', 25, 1.5, 13, 420, 'liquid', 'object', { ref: ['w', 25], unitH: 0.27, pref: 'a', container: 1, flatTop: 1, highView: 0.5, sound: 'water' }),
  I('rocket', 'ロケット', '機', 10, 53, 10, 550, 'rigid', 'vehicle', { ref: ['h', 53], pref: 'h', heavy: 1, flies: 1, sound: 'rocket' }),
  I('dome', 'とうきょうドーム', '個', 216, 56, 216, 1.24e6, 'rigid', 'building', { ref: ['w', 216], unitH: 0.85, pref: 'a', heavy: 1, sound: 'house' }),
  I('tower', 'とうきょうタワー', '本', 95, 333, 95, 1.0e6, 'rigid', 'building', { ref: ['h', 333], pref: 'h', heavy: 1, sound: 'house' }),
  I('fuji', 'ふじさん', '個', 38000, 3776, 38000, 1.4e12, 'rigid', 'nature', { ref: ['h', 3776], pref: 'h', heavy: 1, sound: 'house' }),
];

export const BY_ID = Object.fromEntries(ITEMS.map(it => [it.id, it]));

// 観点ごとの「大きさ」。見た目（写真の実体の外わく）と数が食いちがわないように、
// たかさ・よこは写真から求めた値（assets.js が vis を入れる）を使う。
export function sizeOf(it, mode) {
  const v = it.vis;
  if (mode === 'h') return v ? v.uh : it.h;
  if (mode === 'w') return v ? v.w : it.w;
  if (mode === 'a') return (v ? v.w : it.w) * it.d;
  return it.vol;
}

// 日本語の数の読み（大きい数は2けたに丸めて 万・億・兆・京 で読む）
export function sayNumber(n) {
  if (n < 1e4) return String(Math.round(n));
  const units = [[1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
  for (const [u, s] of units) {
    if (n >= u) {
      const v = n / u;
      const r = v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
      return (Number.isInteger(r) ? r : r.toFixed(1)) + s;
    }
  }
  return String(Math.round(n));
}
