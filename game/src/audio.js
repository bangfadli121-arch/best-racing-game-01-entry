// Tiny WebAudio sound: an engine hum that follows the player's speed, a
// skid hiss while drifting, a whoosh on boost pads and a thud on impacts.
// Everything is lazy (built on the first user gesture) and guarded, so a
// browser without audio — or with it blocked — plays the game silently
// instead of erroring.

export function createAudio() {
  let context = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let skidGain = null;
  let skidSource = null;
  let muted = false;
  let lastBoostAt = -10;
  let lastThudAt = -10;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);

      // Engine: two detuned saws through a lowpass, pitched by speed.
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 110;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 620;
      engineGain = context.createGain();
      engineGain.gain.value = 0.0;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();

      // Skid: looped filtered noise, silent until a drift starts.
      const length = context.sampleRate;
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = context.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = context.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 0.8;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSource.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  function resume() {
    if (context !== null && context.state === 'suspended') {
      context.resume().catch(() => {});
    }
  }

  /** Short filtered noise burst: the whoosh (rising) and the thud (falling). */
  function burst(when, duration, fromFreq, toFreq, peak) {
    if (context === null || muted) return;
    try {
      const length = Math.floor(context.sampleRate * duration);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(fromFreq, when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), when + duration);
      const gain = context.createGain();
      gain.gain.setValueAtTime(peak, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start(when);
      source.stop(when + duration);
    } catch {
      // A burst that cannot play is a silent one; the race goes on.
    }
  }

  return {
    /** Call from any user gesture: builds the graph and resumes it. */
    unlock() {
      if (ensure()) resume();
    },
    /** Engine pitch and skid level follow the player's speed and drift. */
    update(speed, maxSpeed, isDrifting, racing) {
      if (context === null || muted) return;
      try {
        const now = context.currentTime;
        const ratio = Math.max(0, Math.min(1, speed / maxSpeed));
        const target = racing ? 0.05 + ratio * 0.1 : 0.0;
        engineGain.gain.setTargetAtTime(target, now, 0.08);
        engineOsc.frequency.setTargetAtTime(52 + ratio * 165, now, 0.06);
        engineOsc2.frequency.setTargetAtTime(104 + ratio * 330, now, 0.06);
        engineFilter.frequency.setTargetAtTime(420 + ratio * 1500, now, 0.1);
        skidGain.gain.setTargetAtTime(isDrifting && racing ? 0.12 : 0, now, 0.05);
      } catch {
        // Audio updates never stop the game.
      }
    },
    boost(nowSeconds) {
      if (context === null || muted) return;
      if (nowSeconds - lastBoostAt < 0.5) return;
      lastBoostAt = nowSeconds;
      burst(context.currentTime, 0.45, 500, 3200, 0.35);
    },
    thud(nowSeconds, strength) {
      if (context === null || muted) return;
      if (nowSeconds - lastThudAt < 0.15) return;
      lastThudAt = nowSeconds;
      burst(context.currentTime, 0.16, 300, 70, Math.min(0.5, 0.15 + strength * 0.3));
    },
    toggleMute() {
      muted = !muted;
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
