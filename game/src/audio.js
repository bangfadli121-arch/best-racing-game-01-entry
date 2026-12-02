// All sound is synthesised live with WebAudio: no audio files, no network.
// The context is created on the first real gesture, so browsers never block it.
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
  }

  /** Call from a click or key press; safe to call more than once. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.14;
    this.master.connect(this.ctx.destination);
    // The engine: a sawtooth whose pitch follows the speed, always on.
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 60;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engine.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.14;
    return this.muted;
  }

  /** The engine note follows the car's speed; silent on the title screen. */
  setEngine(speed, racing) {
    if (!this.ctx || !this.engine) return;
    const target = racing ? 0.05 + Math.min(0.16, Math.abs(speed) / 2400) : 0;
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : target, this.ctx.currentTime, 0.08);
    this.engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.55, this.ctx.currentTime, 0.06);
  }

  /** One short oscillator note with an exponential fade. */
  tone(freq, seconds, type, volume, when = 0, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** A burst of filtered noise: a scrape, a skid, a boost. */
  noise(seconds, volume, freq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  beep() { this.tone(880, 0.12, 'square', 0.18); }
  go() { this.tone(660, 0.1, 'square', 0.2); this.tone(990, 0.28, 'square', 0.2, 0.1); }
  lap() { this.tone(740, 0.09, 'sine', 0.2); this.tone(1108, 0.14, 'sine', 0.2, 0.09); }
  boost() { this.noise(0.25, 0.25, 1800); this.tone(220, 0.3, 'sawtooth', 0.12, 0, 880); }
  scrape() { this.noise(0.18, 0.3, 700); }
  finish() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.22, i * 0.13));
  }
}
