// 効果音（WebAudio で合成）と読み上げ（端末の日本語の声）
export const Snd = {
  ac: null, out: null, muted: false, voice: null, lastSay: 0,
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
    if (window.speechSynthesis && !this.voiceReady) {
      this.voiceReady = true;
      const pick = () => {
        const vs = speechSynthesis.getVoices().filter(v => /ja/i.test(v.lang));
        this.voice = vs.find(v => /Kyoko|O-ren|Otoya|Hattori|Google/.test(v.name)) || vs[0] || null;
      };
      pick(); speechSynthesis.onvoiceschanged = pick;
      const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'ja-JP';
      speechSynthesis.speak(u);
    }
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
  // ---- 音 ----
  pop(p = 1, vol = 0.35) { if (!this.ok()) return; this.osc('sine', 420 * p, 900 * p, 0.09, vol); this.osc('triangle', 840 * p, 1300 * p, 0.05, vol * 0.3); },
  tick(p = 1) { if (!this.ok()) return; this.osc('square', 1400 * p, 1200 * p, 0.025, 0.05); },
  wood(p = 1) { if (!this.ok()) return; this.osc('triangle', 700 * p, 500 * p, 0.06, 0.3); this.noise(0.04, 0.2, 'bandpass', 2500 * p, 1800 * p, 3); },
  thud(size = 1, vol = 0.6) {
    if (!this.ok()) return;
    const f = Math.max(30, 110 / Math.pow(size, 0.25));
    this.osc('sine', f * 1.6, f * 0.6, 0.35, vol);
    this.noise(0.3, vol * 0.5, 'lowpass', 900, 120, 0.7);
  },
  rumble(dur = 1.5, vol = 0.4) { if (!this.ok()) return; this.noise(dur, vol, 'lowpass', 200, 60, 0.8, this.t, 0.2); },
  splash(size = 1, vol = 0.5) {
    if (!this.ok()) return;
    this.noise(0.6 + size * 0.2, vol, 'bandpass', 2400, 400, 0.8);
    this.noise(0.25, vol * 0.6, 'highpass', 3000, 1500, 0.5);
    for (let i = 0; i < 5; i++) this.osc('sine', 500 + Math.random() * 900, 1400 + Math.random() * 600, 0.05, 0.08, this.t + 0.1 + Math.random() * 0.4);
  },
  bloop(p = 1) { if (!this.ok()) return; this.osc('sine', 300 * p, 900 * p, 0.12, 0.25); },
  sparkle(n = 6, vol = 0.12) {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) this.osc('sine', 1800 + Math.random() * 2200, 2400 + Math.random() * 2000, 0.18, vol, this.t + i * 0.05, 0.003);
  },
  chime(up = true) {
    if (!this.ok()) return;
    const ns = up ? [523, 659, 784, 1046] : [784, 659, 523, 392];
    ns.forEach((f, i) => { this.osc('sine', f, f, 0.5, 0.18, this.t + i * 0.09, 0.01); this.osc('triangle', f * 2, f * 2, 0.3, 0.05, this.t + i * 0.09, 0.01); });
  },
  yawn() { if (!this.ok()) return; this.osc('sine', 500, 260, 0.9, 0.12, this.t, 0.15); },
  whoosh(vol = 0.35) { if (!this.ok()) return; this.noise(0.5, vol, 'bandpass', 400, 2400, 1.2, this.t, 0.15); },
  creak(vol = 0.18) {
    if (!this.ok()) return;
    const o = this.osc('sawtooth', 90, 70, 0.7, vol, this.t, 0.1);
    void o;
  },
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
  squish(vol = 0.3) { if (!this.ok()) return; this.noise(0.18, vol, 'bandpass', 600, 250, 2.5); this.osc('sine', 220, 140, 0.15, vol * 0.4); },
  honk() { if (!this.ok()) return; for (const f of [370, 466]) this.osc('square', f, f, 0.35, 0.07, this.t, 0.02); },
  engine(dur = 1.2) { if (!this.ok()) return; this.osc('sawtooth', 60, 140, dur, 0.08, this.t, 0.1); this.noise(dur, 0.1, 'lowpass', 300, 900, 1); },
  pfft(vol = 0.3) { if (!this.ok()) return; this.noise(0.12, vol, 'highpass', 1500, 4000, 0.7); },
  balloonPop() { if (!this.ok()) return; this.noise(0.08, 0.6, 'highpass', 800, 3000, 0.5); this.osc('sine', 120, 60, 0.1, 0.3); },
  slurp() { if (!this.ok()) return; this.noise(0.35, 0.2, 'bandpass', 500, 1600, 4); },
  munch() { if (!this.ok()) return; for (let i = 0; i < 3; i++) this.noise(0.06, 0.25, 'bandpass', 1200, 800, 2, this.t + i * 0.13); },
  blub() { if (!this.ok()) return; this.osc('sine', 200, 600, 0.08, 0.15); },
  // ---- 声 ----
  say(text, { rate = 1.05, pitch = 1.15, vol = 1, interrupt = false } = {}) {
    if (this.muted || !window.speechSynthesis) return;
    try {
      if (interrupt) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ja-JP'; if (this.voice) u.voice = this.voice;
      u.rate = rate; u.pitch = pitch; u.volume = vol;
      speechSynthesis.speak(u);
      this.lastSay = performance.now();
    } catch (e) { /* 読み上げできない端末 */ }
  },
  hush() { if (window.speechSynthesis) speechSynthesis.cancel(); },
};

export const KANA = ['いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう', 'じゅう'];
