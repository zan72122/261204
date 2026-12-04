// 現実パート（仮）：あとで本実装に置きかえる
export class Real {
  constructor(show) { this.show = show; this.t = 0; this.done = false; }
  update(dt) { this.t += dt; if (this.t > 3) this.done = true; }
  cleanup() {}
}
