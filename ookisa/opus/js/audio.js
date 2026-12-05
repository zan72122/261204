// 効果音（WebAudio で合成。音声ファイルは使わない）
export const Snd = {
  ac: null, out: null, muted: false,
  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      this.out = this.ac.createGain(); this.out.gain.value = 0.55;
      const comp = this.ac.createDynamicsCompressor();
      this.out.connect(comp); comp.connect(this.ac.destination);
      this.noiseBuf = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ac.state !== 'running') this.ac.resume();
  },
  get t() { return this.ac ? this.ac.currentTime : 0; },
  ok() { return this.ac && !this.muted && this.ac.state === 'running'; },
  env(g, t0, a, peak, d, end = 0.0001) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(end, t0 + a + d);
  },
  osc(type, f0, f1, dur, vol, t0 = this.t, a = 0.005) {
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    this.env(g, t0, a, vol, dur);
    o.connect(g); g.connect(this.out); o.start(t0); o.stop(t0 + a + dur + 0.05);
    return o;
  },
  noise(dur, vol, type, f0, f1, q = 1, t0 = this.t, a = 0.005) {
    const s = this.ac.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ac.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = this.ac.createGain(); this.env(g, t0, a, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.out);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + a + dur + 0.05);
  },
  // ビブラートつきの声っぽい音
  voice(f0, f1, dur, vol = 0.12, type = 'triangle', vib = 6, t0 = this.t) {
    const o = this.ac.createOscillator(), g = this.ac.createGain(), l = this.ac.createOscillator(), lg = this.ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    l.frequency.value = vib; lg.gain.value = f0 * 0.03; l.connect(lg); lg.connect(o.frequency);
    const f = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    this.env(g, t0, 0.04, vol, dur);
    o.connect(f); f.connect(g); g.connect(this.out); o.start(t0); l.start(t0); o.stop(t0 + dur + 0.1); l.stop(t0 + dur + 0.1);
  },
  // ---- 音 ----
  pop(p = 1, vol = 0.3) { if (!this.ok()) return; this.osc('sine', 420 * p, 900 * p, 0.09, vol); this.osc('triangle', 840 * p, 1300 * p, 0.05, vol * 0.3); },
  tap() { if (!this.ok()) return; this.osc('sine', 660, 990, 0.07, 0.18); },
  tink() { if (!this.ok()) return; this.osc('sine', 2400, 2300, 0.25, 0.12); this.osc('sine', 3600, 3500, 0.15, 0.05); },
  wood(p = 1) { if (!this.ok()) return; this.osc('triangle', 700 * p, 500 * p, 0.06, 0.3); this.noise(0.04, 0.2, 'bandpass', 2500 * p, 1800 * p, 3); },
  thud(size = 1, vol = 0.5) {
    if (!this.ok()) return;
    const f = Math.max(30, 110 / Math.pow(Math.max(0.01, size), 0.25));
    this.osc('sine', f * 1.6, f * 0.6, 0.35, vol);
    this.noise(0.3, vol * 0.5, 'lowpass', 900, 120, 0.7);
  },
  land(size = 1) { if (!this.ok()) return; this.thud(size, 0.25); },
  whoosh(vol = 0.28, up = true) { if (!this.ok()) return; this.noise(0.5, vol, 'bandpass', up ? 400 : 2400, up ? 2400 : 400, 1.2, this.t, 0.15); },
  rumble(dur = 1.5, vol = 0.4) { if (!this.ok()) return; this.noise(dur, vol, 'lowpass', 200, 60, 0.8, this.t, 0.2); },
  splash(size = 1, vol = 0.45) {
    if (!this.ok()) return;
    this.noise(0.4 + size * 0.4, vol, 'bandpass', 2400, 400, 0.8);
    this.noise(0.25, vol * 0.6, 'highpass', 3000, 1500, 0.5);
    for (let i = 0; i < 5; i++) this.osc('sine', 500 + Math.random() * 900, 1400 + Math.random() * 600, 0.05, 0.07, this.t + 0.1 + Math.random() * 0.4);
  },
  paddle() { if (!this.ok()) return; for (let i = 0; i < 4; i++) this.noise(0.09, 0.18, 'bandpass', 1800, 900, 1.5, this.t + i * 0.16); },
  shake() { if (!this.ok()) return; for (let i = 0; i < 8; i++) this.noise(0.05, 0.12, 'highpass', 3000, 2500, 0.7, this.t + i * 0.07); },
  bloop(p = 1) { if (!this.ok()) return; this.osc('sine', 300 * p, 900 * p, 0.12, 0.2); },
  bubbles(n = 5) { if (!this.ok()) return; for (let i = 0; i < n; i++) this.osc('sine', 300 + Math.random() * 300, 800 + Math.random() * 500, 0.07, 0.08, this.t + i * 0.09 + Math.random() * 0.05); },
  sparkle(n = 6, vol = 0.1) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) this.osc('sine', 1800 + Math.random() * 2200, 2400 + Math.random() * 2000, 0.18, vol, this.t + i * 0.05, 0.003);
  },
  // ちょうどいい！
  win() {
    if (!this.ok()) return;
    const ns = [523, 659, 784, 1046, 1318];
    ns.forEach((f, i) => { this.osc('sine', f, f, 0.5, 0.16, this.t + i * 0.08, 0.01); this.osc('triangle', f * 2, f * 2, 0.3, 0.04, this.t + i * 0.08, 0.01); });
    this.sparkle(8, 0.06);
  },
  sticker() { if (!this.ok()) return; this.osc('sine', 880, 1760, 0.12, 0.15); this.osc('sine', 1320, 2640, 0.1, 0.08, this.t + 0.1); },
  // ちがったとき（ばつではなく、ゆかいな音）
  boing(p = 1) {
    if (!this.ok()) return;
    const t0 = this.t;
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(180 * p, t0);
    o.frequency.exponentialRampToValueAtTime(520 * p, t0 + 0.08);
    o.frequency.exponentialRampToValueAtTime(260 * p, t0 + 0.4);
    this.env(g, t0, 0.005, 0.3, 0.45);
    o.connect(g); g.connect(this.out); o.start(t0); o.stop(t0 + 0.5);
  },
  surprise() { if (!this.ok()) return; this.osc('triangle', 500, 1100, 0.12, 0.14); this.osc('sine', 1100, 900, 0.1, 0.08, this.t + 0.12); },
  oops() { if (!this.ok()) return; this.osc('triangle', 520, 380, 0.22, 0.12); this.osc('triangle', 400, 300, 0.3, 0.12, this.t + 0.22); },
  purr() { if (!this.ok()) return; for (let i = 0; i < 2; i++) this.noise(0.6, 0.12, 'lowpass', 140, 110, 6, this.t + i * 0.75, 0.2); },
  meow() { if (!this.ok()) return; this.voice(520, 760, 0.18, 0.1); this.voice(760, 420, 0.35, 0.1, 'triangle', 6, this.t + 0.18); },
  woof() { if (!this.ok()) return; this.noise(0.12, 0.25, 'bandpass', 700, 400, 2); this.osc('sawtooth', 260, 170, 0.12, 0.08); },
  pao() { if (!this.ok()) return; this.voice(500, 900, 0.5, 0.12, 'sawtooth', 9); },
  roar() { if (!this.ok()) return; this.noise(0.8, 0.3, 'lowpass', 500, 150, 3); this.osc('sawtooth', 90, 60, 0.8, 0.1); },
  giggle() { if (!this.ok()) return; for (let i = 0; i < 4; i++) this.voice(700 + i * 30, 620, 0.09, 0.07, 'sine', 12, this.t + i * 0.11); },
  yawn() { if (!this.ok()) return; this.osc('sine', 500, 260, 0.9, 0.1, this.t, 0.15); },
  squish(vol = 0.3) { if (!this.ok()) return; this.noise(0.18, vol, 'bandpass', 600, 250, 2.5); this.osc('sine', 220, 140, 0.15, vol * 0.4); },
  jelly() { if (!this.ok()) return; this.voice(180, 260, 0.35, 0.15, 'sine', 14); },
  honk() { if (!this.ok()) return; for (const f of [370, 466]) this.osc('square', f, f, 0.3, 0.06, this.t, 0.02); },
  engine(dur = 1.2, vol = 0.08) { if (!this.ok()) return; this.osc('sawtooth', 60, 140, dur, vol, this.t, 0.1); this.noise(dur, vol * 1.2, 'lowpass', 300, 900, 1); },
  pfft(vol = 0.3) { if (!this.ok()) return; this.noise(0.15, vol, 'highpass', 1500, 4000, 0.7); },
  creak(vol = 0.14) { if (!this.ok()) return; this.osc('sawtooth', 90, 70, 0.6, vol, this.t, 0.1); },
  munch() { if (!this.ok()) return; for (let i = 0; i < 3; i++) this.noise(0.06, 0.22, 'bandpass', 1200, 800, 2, this.t + i * 0.13); },
  slurp() { if (!this.ok()) return; this.noise(0.35, 0.18, 'bandpass', 500, 1600, 4); },
  growl() { if (!this.ok()) return; this.noise(0.7, 0.2, 'lowpass', 160, 90, 5); },
  sneeze() { if (!this.ok()) return; this.osc('triangle', 600, 900, 0.15, 0.08); this.noise(0.15, 0.25, 'highpass', 1500, 3000, 0.7, this.t + 0.18); },
  rocket(dur = 3) { if (!this.ok()) return; this.noise(dur, 0.5, 'lowpass', 800, 200, 0.7, this.t, 0.3); this.noise(dur * 0.8, 0.25, 'bandpass', 300, 120, 0.8, this.t, 0.3); },
  wind(dur = 2) { if (!this.ok()) return; this.noise(dur, 0.12, 'bandpass', 500, 900, 2, this.t, 0.5); },
  bark3() { if (!this.ok()) return; for (let i = 0; i < 3; i++) { const t0 = this.t + i * 0.55; this.noise(0.12, 0.22 * (1 - i * 0.3), 'bandpass', 700, 400, 2, t0); } },
  climb() { if (!this.ok()) return; for (let i = 0; i < 6; i++) this.noise(0.04, 0.1, 'bandpass', 2500, 2000, 3, this.t + i * 0.12); },
  whee() { if (!this.ok()) return; this.voice(500, 1200, 0.6, 0.09, 'sine', 5); },
  spout() { if (!this.ok()) return; this.noise(1.0, 0.3, 'bandpass', 900, 1800, 0.7, this.t, 0.1); },
};
