// Gentle synthesized sounds (no audio files). Everything is soft: slow attacks, low volume, no sudden loud noises.
// A quiet music box loop gains one instrument per machine that wakes up, so the room literally gets livelier.
const PENTA = [0, 2, 4, 7, 9]; // C major pentatonic
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const note = (i, base = 72) => base + PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);

export class Sound {
  constructor() { this.ctx = null; this.layers = new Set(); this.on = false; this.step = 0; this.nextT = 0; this.muted = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0.55; this.master.connect(comp);
    this.music = c.createGain(); this.music.gain.value = 0.0; this.music.connect(this.master); this.music.gain.setTargetAtTime(0.5, c.currentTime, 1.5);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    // soft reverb (generated impulse)
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.28; this.rev.connect(rg); rg.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // proximity hum (only while dragging)
    this.hum = c.createOscillator(); this.hum.type = 'sine'; this.humG = c.createGain(); this.humG.gain.value = 0; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1200; this.hum.connect(hf); hf.connect(this.humG); this.humG.connect(this.sfx); this.hum.start();
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 5; const lg = c.createGain(); lg.gain.value = 6; this.lfo.connect(lg); lg.connect(this.hum.frequency); this.lfo.start();
    this.on = true; this.nextT = c.currentTime + 0.2;
  }
  suspend(s) { if (!this.ctx) return; if (s) this.ctx.suspend(); else this.ctx.resume(); }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }
  // ---- voices ----
  bell(m, { t = 0, dur = 1.6, gain = 0.18, bus, wet = 0.6, type = 'sine' } = {}) {
    if (!this.on) return; const c = this.ctx; const t0 = c.currentTime + t; const f = mtof(m);
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    for (const [mul, a] of [[1, 1], [2.0, 0.28], [3.01, 0.1]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f * mul; const og = c.createGain(); og.gain.value = a; o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + dur + 0.05); }
    g.connect(bus || this.sfx); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); }
  }
  pluck(m, { t = 0, gain = 0.12, dur = 0.5, bus } = {}) {
    if (!this.on) return; const c = this.ctx; const t0 = c.currentTime + t; const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t0); f.frequency.exponentialRampToValueAtTime(300, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(f); f.connect(g); g.connect(bus || this.sfx); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  pad(ms, { t = 0, dur = 3, gain = 0.05, bus } = {}) {
    if (!this.on) return; const c = this.ctx; const t0 = c.currentTime + t; const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.35); g.gain.linearRampToValueAtTime(0, t0 + dur);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(g); g.connect(bus || this.sfx); const w = c.createGain(); w.gain.value = 0.7; g.connect(w); w.connect(this.rev);
    for (const m of ms) for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t0); o.stop(t0 + dur + 0.1); }
  }
  noise({ t = 0, dur = 0.3, gain = 0.05, freq = 1200, q = 1, type = 'bandpass', sweep = 0, bus } = {}) {
    if (!this.on) return; const c = this.ctx; const t0 = c.currentTime + t; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * sweep), t0 + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.3); g.gain.linearRampToValueAtTime(0, t0 + dur);
    s.connect(f); f.connect(g); g.connect(bus || this.sfx); s.start(t0); s.stop(t0 + dur + 0.05);
  }
  glide(f0, f1, { t = 0, dur = 0.25, gain = 0.1, type = 'sine', bus } = {}) {
    if (!this.on) return; const c = this.ctx; const t0 = c.currentTime + t; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur); o.connect(g); g.connect(bus || this.sfx); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  // ---- game sounds ----
  pick() { this.glide(380, 620, { dur: 0.16, gain: 0.08 }); }
  drop() { this.glide(300, 180, { dur: 0.14, gain: 0.07 }); }
  bounce() { this.glide(330, 220, { dur: 0.22, gain: 0.08, type: 'triangle' }); this.glide(260, 330, { t: 0.12, dur: 0.18, gain: 0.05, type: 'triangle' }); }
  near(level) { this.bell(note(level, 76), { dur: 0.7, gain: 0.06, wet: 0.5 }); }
  humSet(on, prox = 0) { if (!this.on) return; const c = this.ctx; this.humG.gain.setTargetAtTime(on ? 0.012 + 0.03 * prox : 0, c.currentTime, 0.08); this.hum.frequency.setTargetAtTime(mtof(60 + prox * 19), c.currentTime, 0.08); this.lfo.frequency.setTargetAtTime(4 + prox * 5, c.currentTime, 0.1); }
  plugIn() { this.glide(200, 90, { dur: 0.09, gain: 0.16, type: 'triangle' }); this.noise({ dur: 0.08, gain: 0.05, freq: 2000 }); [0, 2, 4, 7].forEach((s, i) => this.bell(note(5 + s, 72), { t: 0.12 + i * 0.09, dur: 1.4, gain: 0.1 })); }
  powerOn() { this.pad([48, 55, 60, 64, 67], { dur: 4.5, gain: 0.06 }); for (let i = 0; i < 8; i++) this.bell(note(i * 2, 72), { t: 0.3 + i * 0.12, dur: 2, gain: 0.05 }); }
  wake(kind) {
    if (kind === 'lamp') { this.bell(84, { dur: 2.5, gain: 0.12 }); this.bell(91, { t: 0.15, dur: 2.5, gain: 0.08 }); }
    if (kind === 'tv') { [72, 76, 79, 84].forEach((m, i) => this.pluck(m, { t: i * 0.1, gain: 0.1 })); }
    if (kind === 'aqua') { for (let i = 0; i < 6; i++) this.glide(500 + i * 90, 900 + i * 120, { t: i * 0.11, dur: 0.12, gain: 0.05 }); }
    if (kind === 'fan') { this.noise({ dur: 1.6, gain: 0.04, freq: 600, sweep: 2.5, q: 0.7 }); this.bell(79, { t: 0.3, dur: 1.5, gain: 0.07 }); }
    if (kind === 'kotatsu') { this.pad([60, 64, 67, 72], { dur: 2.5, gain: 0.05 }); this.bell(88, { t: 0.4, dur: 2, gain: 0.06 }); }
    if (kind === 'tree') { this.pad([48, 55, 60, 64, 67, 71, 74], { dur: 6, gain: 0.08 }); for (let i = 0; i < 16; i++) this.bell(note(i, 72), { t: 0.05 + i * 0.07, dur: 2.5, gain: 0.07 }); }
  }
  tap(kind) {
    const m = { lamp: 84, tv: 79, aqua: 88, fan: 76, kotatsu: 72, tree: 91 }[kind] ?? 81;
    if (kind === 'aqua') { this.glide(600, 1100, { dur: 0.12, gain: 0.06 }); this.glide(700, 1300, { t: 0.1, dur: 0.12, gain: 0.05 }); return; }
    this.bell(m, { dur: 1.2, gain: 0.08 }); this.bell(m + 7, { t: 0.08, dur: 1, gain: 0.05 });
  }
  sparkle() { for (let i = 0; i < 5; i++) this.bell(note(10 + Math.floor(Math.random() * 6), 72), { t: i * 0.06, dur: 1.2, gain: 0.05 }); }
  meow() { this.glide(560, 820, { dur: 0.12, gain: 0.05, type: 'triangle' }); this.glide(820, 520, { t: 0.11, dur: 0.22, gain: 0.05, type: 'triangle' }); }
  purr(dur = 1.4) { this.noise({ dur, gain: 0.035, freq: 140, q: 2, type: 'lowpass' }); }
  yawn() { this.glide(420, 260, { dur: 0.9, gain: 0.025, type: 'sine' }); }
  chirp(t = 0) { const f = 2400 + Math.random() * 1200; this.glide(f, f * 1.4, { t, dur: 0.07, gain: 0.025 }); this.glide(f * 1.1, f * 0.9, { t: t + 0.09, dur: 0.08, gain: 0.02 }); }
  door() { [0, 3, 5, 7, 10].forEach((s, i) => this.bell(note(s, 72), { t: i * 0.14, dur: 2, gain: 0.08 })); }
  whoosh() { this.noise({ dur: 1.0, gain: 0.04, freq: 400, sweep: 4, q: 0.6 }); }
  // ---- background music box: one layer per awake machine ----
  setLayer(name, on) { if (on) this.layers.add(name); else this.layers.delete(name); }
  tick() {
    if (!this.on || this.muted) return; const c = this.ctx; const spb = 60 / 76 / 2; // eighth notes at 76 bpm
    while (this.nextT < c.currentTime + 0.25) {
      const s = this.step, t = this.nextT - c.currentTime; const bar = Math.floor(s / 8) % 4; const beat = s % 8; const L = this.layers;
      const chords = [[48, 52, 55, 60], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]]; const ch = chords[bar];
      if (L.has('power') && beat === 0 && s % 16 === 0) this.pad(ch.map(x => x + 12), { t, dur: spb * 16, gain: 0.03, bus: this.music });
      if (L.has('tv') && (beat === 0 || beat === 4)) this.pluck(ch[0] + 12, { t, gain: 0.07, dur: 0.45, bus: this.music });
      if (L.has('lamp') && [0, 3, 5].includes(beat)) this.bell(ch[(beat + bar) % 4] + 24, { t, dur: 1.4, gain: 0.035, bus: this.music, wet: 0.8 });
      if (L.has('fan') && beat % 2 === 1) this.noise({ t, dur: 0.06, gain: 0.012, freq: 6000, q: 0.8, bus: this.music });
      if (L.has('aqua') && Math.random() < 0.18) this.glide(700 + Math.random() * 600, 1200 + Math.random() * 700, { t, dur: 0.08, gain: 0.02, bus: this.music });
      if (L.has('kotatsu') && beat === 6 && bar % 2 === 1) { const mel = [76, 79, 81, 79]; this.bell(mel[bar], { t, dur: 2, gain: 0.04, bus: this.music, type: 'triangle' }); }
      if (L.has('tree') && Math.random() < 0.3) this.bell(note(10 + Math.floor(Math.random() * 7), 72), { t, dur: 1.6, gain: 0.025, bus: this.music, wet: 0.9 });
      if (L.has('birds') && Math.random() < 0.03) { this.chirp(t); this.chirp(t + 0.25); }
      this.step++; this.nextT += spb;
    }
  }
}
