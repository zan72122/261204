// なかよし図鑑：できた組み合わせを端末に保存（閉じても残る）
const KEY = 'ookisa-opus-m1-zukan';
export const Zukan = {
  got: new Set(),
  load() {
    try {
      const a = JSON.parse(localStorage.getItem(KEY) || '[]');
      if (Array.isArray(a)) this.got = new Set(a.filter(x => typeof x === 'string'));
    } catch (e) { this.got = new Set(); }
    return this;
  },
  add(id) {
    const isNew = !this.got.has(id);
    this.got.add(id);
    try { localStorage.setItem(KEY, JSON.stringify([...this.got])); } catch (e) { /* 保存できない端末でも遊べる */ }
    return isNew;
  },
  has(id) { return this.got.has(id); },
  clear() { this.got.clear(); try { localStorage.removeItem(KEY); } catch (e) { /* */ } },
};
