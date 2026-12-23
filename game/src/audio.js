// audio.js — every sound is synthesised with WebAudio; no audio files.
//
// A little two-stroke engine whose pitch follows your speed, drift hiss,
// item jingles, countdown beeps, a finish fanfare and a breezy pentatonic
// loop under it all. Everything is created lazily on the first user
// gesture so the browser's autoplay rules are respected, and M mutes.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    // Engine: sawtooth + sub sine through a lowpass, pitch set per frame.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter);
    this.engineSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineSub.start();

    // Drift hiss: looped filtered noise, gain follows the slide.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = this.ctx.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;
    this.noiseFilter = this.ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 1400;
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0;
    this.noise.connect(this.noiseFilter);
    this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.master);
    this.noise.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** Per-frame: engine pitch from speed, hiss while drifting, music clock. */
  update(dt, speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const pitch = 62 + speedRatio * 210;
    this.engineOsc.frequency.setTargetAtTime(pitch, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(pitch * 0.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 + speedRatio * 0.05 : 0, t, 0.1);
    this.noiseGain.gain.setTargetAtTime(drifting ? 0.11 : 0, t, 0.06);

    if (racing && !this.muted) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 0.24;
        // Sunny pentatonic loop, two bars, triangle pluck over a soft bass.
        const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];
        const bass = [130.81, 98.0, 110.0, 98.0];
        const step = this.musicStep++;
        if (step % 2 === 0) this.tone(scale[(step / 2) % scale.length], 0.22, 'triangle', 0.05);
        if (step % 8 === 0) this.tone(bass[(step / 8) % bass.length], 0.9, 'sine', 0.09);
      }
    }
  }

  tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  countdown(final) {
    this.ensure();
    this.tone(final ? 1046.5 : 523.25, final ? 0.55 : 0.22, 'square', 0.1);
  }

  pickup() {
    this.tone(880, 0.09, 'triangle', 0.1);
    this.tone(1174.7, 0.12, 'triangle', 0.1, null, 0.07);
    this.tone(1568, 0.16, 'triangle', 0.1, null, 0.14);
  }

  itemReady() { this.tone(1318.5, 0.14, 'triangle', 0.09); }

  boost(tier) {
    this.tone(tier >= 2 ? 300 : 380, 0.42, 'sawtooth', 0.07, tier >= 2 ? 1400 : 980);
  }

  pad() { this.tone(520, 0.3, 'sawtooth', 0.06, 1180); }

  rocketLaunch() { this.tone(900, 0.5, 'sawtooth', 0.06, 240); }

  spin() { this.tone(700, 0.55, 'square', 0.08, 140); }

  shieldPop() {
    this.tone(1568, 0.18, 'sine', 0.12, 2093);
    this.tone(2093, 0.22, 'sine', 0.08, null, 0.06);
  }

  bump() { this.tone(110, 0.12, 'sine', 0.14, 60); }

  lap(finalLap) {
    this.tone(783.99, 0.16, 'triangle', 0.11);
    this.tone(finalLap ? 1568 : 1046.5, 0.3, 'triangle', 0.11, null, 0.13);
  }

  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.34, 'triangle', 0.13, null, i * 0.16));
  }
}
