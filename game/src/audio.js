// Tiny WebAudio sound: an engine hum that follows speed, a skid hiss while
// drifting, countdown beeps and a finish jingle. No audio files, everything
// is synthesised, and it only starts after the first user gesture.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let enabled = true;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return false;
    }
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engine.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engine.start();

    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    skid = ctx.createBufferSource();
    skid.buffer = noiseBuf;
    skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skid.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skid.start();
    return true;
  }

  function beep(freq, dur, vol, when = 0) {
    if (!ctx || !enabled) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    setEnabled(v) {
      enabled = v;
      if (!v && engineGain) engineGain.gain.value = 0;
      if (!v && skidGain) skidGain.gain.value = 0;
    },
    isEnabled() {
      return enabled;
    },
    engine(speedFrac, drifting) {
      if (!ctx || !enabled) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(52 + speedFrac * 165, t, 0.06);
      engineGain.gain.setTargetAtTime(0.05 + speedFrac * 0.05, t, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.08);
    },
    countBeep(final) {
      beep(final ? 880 : 440, 0.16, 0.12);
    },
    lapBeep() {
      beep(660, 0.1, 0.1);
      beep(880, 0.14, 0.1, 0.1);
    },
    finishJingle() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 0.12, i * 0.14));
    },
  };
}
