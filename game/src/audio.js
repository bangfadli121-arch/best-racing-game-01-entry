// Engine and drift sound, synthesised with WebAudio — no audio files. Everything is guarded:
// audio only starts after a user gesture, and any failure leaves the game silent, never broken.

export function createAudio() {
  let ctx = null;
  let oscA = null;
  let oscB = null;
  let filter = null;
  let engineGain = null;
  let noiseGain = null;
  let muted = false;
  let started = false;

  function start() {
    if (started) return;
    started = true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.Q.value = 2;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 60;
      oscA.connect(filter);
      oscB = ctx.createOscillator();
      oscB.type = 'square';
      oscB.frequency.value = 90;
      const oscBGain = ctx.createGain();
      oscBGain.gain.value = 0.4;
      oscB.connect(oscBGain);
      oscBGain.connect(filter);
      oscA.start();
      oscB.start();
      // Looped noise for tyre drift.
      const length = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 1100;
      noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  /** speedRatio 0..1, drifting true while the handbrake is held, active while racing. */
  function update(speedRatio, drifting, active) {
    if (!ctx || muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const t = ctx.currentTime;
      const freq = 55 + speedRatio * 175;
      oscA.frequency.setTargetAtTime(freq, t, 0.06);
      oscB.frequency.setTargetAtTime(freq * 1.5, t, 0.06);
      filter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
      engineGain.gain.setTargetAtTime(active ? 0.045 + speedRatio * 0.05 : 0, t, 0.1);
      noiseGain.gain.setTargetAtTime(drifting && active ? 0.05 : 0, t, 0.08);
    } catch {
      // Silence is always an acceptable fallback.
    }
  }

  function toggleMute() {
    muted = !muted;
    if (ctx && engineGain) {
      try {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        noiseGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } catch {
        // Ignore.
      }
    }
    return muted;
  }

  return { start, update, toggleMute, isMuted: () => muted };
}
