// Procedural Web Audio API Synthesizer for "おおきさくらべ"
// Gentle, playful, tactile Foley & musical cues with zero external audio files.

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
  }

  buildNoiseBuffer() {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  canPlay() {
    return !this.muted && this.ctx && this.ctx.state === 'running';
  }

  playSelect(slotIndex = 0) {
    this.unlock();
    if (!this.canPlay()) return;
    const t = this.ctx.currentTime;
    const freqs = slotIndex === 0 ? [523.25, 659.25] : [659.25, 783.99, 1046.5];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.055);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + i * 0.055 + 0.14);
      gain.gain.setValueAtTime(0.001, t + i * 0.055);
      gain.gain.linearRampToValueAtTime(0.14, t + i * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.055 + 0.22);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.24);
    });
  }

  playPerspectiveSwitch(index = 0) {
    this.unlock();
    if (!this.canPlay()) return;
    const t = this.ctx.currentTime;
    const base = [440, 493.88, 587.33, 659.25][index % 4];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base * 0.85, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.12);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  playStackStep(step, total) {
    if (!this.canPlay()) return;
    const t = this.ctx.currentTime;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const ratio = Math.min(1, step / Math.max(1, total - 1));
    const note = scale[Math.min(scale.length - 1, Math.floor(ratio * (scale.length - 1)))];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note * 0.96, t);
    osc.frequency.exponentialRampToValueAtTime(note * 1.02, t + 0.08);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.13);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playMagicStar(toReality) {
    this.unlock();
    if (!this.canPlay()) return;
    const t = this.ctx.currentTime;
    const notes = toReality
      ? [1046.5, 880, 783.99, 659.25, 523.25, 392.0]
      : [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const start = t + idx * 0.045;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.28);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  playRealityReaction(soundType = 'boing') {
    this.unlock();
    if (!this.canPlay()) return;
    const t = this.ctx.currentTime;

    if (soundType === 'splash' || soundType === 'whale') {
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, t);
        filter.frequency.exponentialRampToValueAtTime(280, t + 0.65);
        filter.Q.value = 1.6;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.24, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
        src.connect(filter).connect(gain).connect(this.ctx.destination);
        src.start(t);
        src.stop(t + 0.75);
      }
      // Water droplets
      for (let i = 0; i < 4; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const st = t + 0.08 + i * 0.09;
        osc.frequency.setValueAtTime(420 + i * 110, st);
        osc.frequency.exponentialRampToValueAtTime(920 + i * 90, st + 0.09);
        gain.gain.setValueAtTime(0.08, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(st);
        osc.stop(st + 0.12);
      }
      if (soundType === 'whale') {
        const call = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        call.type = 'sine';
        call.frequency.setValueAtTime(220, t + 0.12);
        call.frequency.exponentialRampToValueAtTime(135, t + 0.85);
        cg.gain.setValueAtTime(0.14, t + 0.12);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        call.connect(cg).connect(this.ctx.destination);
        call.start(t + 0.12);
        call.stop(t + 0.92);
      }
    } else if (soundType === 'jiggle' || soundType === 'squish') {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(soundType === 'jiggle' ? 270 : 190, t);
      lfo.frequency.setValueAtTime(18, t);
      lfoGain.gain.setValueAtTime(55, t);
      lfo.connect(lfoGain).connect(osc.frequency);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      lfo.start(t);
      osc.stop(t + 0.56);
      lfo.stop(t + 0.56);
    } else if (soundType === 'grumpy_puff' || soundType === 'giggle') {
      // Comical puff-puff or cheerful bounce
      const notes = soundType === 'grumpy_puff' ? [165, 147, 196] : [587, 698, 880];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = soundType === 'grumpy_puff' ? 'sawtooth' : 'triangle';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = soundType === 'grumpy_puff' ? 520 : 2200;
        const st = t + i * 0.13;
        osc.frequency.setValueAtTime(f, st);
        osc.frequency.linearRampToValueAtTime(f * 0.88, st + 0.11);
        gain.gain.setValueAtTime(0.11, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
        osc.connect(filter).connect(gain).connect(this.ctx.destination);
        osc.start(st);
        osc.stop(st + 0.15);
      });
    } else if (soundType === 'meow' || soundType === 'bark') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      if (soundType === 'meow') {
        osc.frequency.setValueAtTime(540, t);
        osc.frequency.exponentialRampToValueAtTime(760, t + 0.12);
        osc.frequency.exponentialRampToValueAtTime(430, t + 0.36);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        osc.start(t);
        osc.stop(t + 0.4);
      } else {
        osc.frequency.setValueAtTime(340, t);
        osc.frequency.exponentialRampToValueAtTime(175, t + 0.14);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.start(t);
        osc.stop(t + 0.18);
      }
      osc.connect(gain).connect(this.ctx.destination);
    } else if (soundType === 'horn' || soundType === 'bell' || soundType === 'clink') {
      const freqs = soundType === 'horn' ? [349.23, 440.0] : [1318.5, 1760.0, 2093.0];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = soundType === 'horn' ? 'sawtooth' : 'sine';
        const st = t + (soundType === 'horn' ? (i === 0 ? 0 : 0.15) : i * 0.05);
        osc.frequency.setValueAtTime(f, st);
        gain.gain.setValueAtTime(0.09, st);
        gain.gain.exponentialRampToValueAtTime(0.001, st + 0.22);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(st);
        osc.stop(st + 0.24);
      });
    } else if (soundType === 'trumpet' || soundType === 'heavy_thud' || soundType === 'dino') {
      // Deep ground thud + brassy call
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(115, t);
      sub.frequency.exponentialRampToValueAtTime(36, t + 0.45);
      sg.gain.setValueAtTime(0.28, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      sub.connect(sg).connect(this.ctx.destination);
      sub.start(t);
      sub.stop(t + 0.52);

      if (soundType === 'trumpet' || soundType === 'dino') {
        const call = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        call.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = soundType === 'trumpet' ? 780 : 420;
        call.frequency.setValueAtTime(soundType === 'trumpet' ? 330 : 210, t + 0.05);
        call.frequency.exponentialRampToValueAtTime(soundType === 'trumpet' ? 520 : 140, t + 0.35);
        cg.gain.setValueAtTime(0.11, t + 0.05);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        call.connect(filter).connect(cg).connect(this.ctx.destination);
        call.start(t + 0.05);
        call.stop(t + 0.44);
      }
    } else {
      // Playful elastic boing / poof / bubble
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(510, t + 0.16);
      osc.frequency.exponentialRampToValueAtTime(280, t + 0.34);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    }
  }
}

export const sound = new SoundEngine();
