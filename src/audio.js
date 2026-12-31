// The cabinet stays silent until a player gesture unlocks Web Audio.
export class ArcadeAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }

  unlock() {
    if (this.muted) return;
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        const ctx = new Audio();
        this.master = ctx.createGain();
        this.master.gain.value = 0.43;
        this.master.connect(ctx.destination);
        this.ctx = ctx;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.43;
    if (!this.muted) {
      this.unlock();
      this.play({ type: 'relay', combo: 1 });
    }
  }

  tone(hz, length, volume, wave = 'sine', offset = 0, end = hz) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    const at = ctx.currentTime + offset;
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(end, at + length);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(env).connect(this.master);
    osc.start(at);
    osc.stop(at + length + 0.01);
  }

  whoosh() {
    const c = this.ctx;
    if (!this.noise) {
      this.noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.2), c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    }
    const src = c.createBufferSource(), filter = c.createBiquadFilter();
    src.buffer = this.noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(4200, c.currentTime);
    filter.frequency.exponentialRampToValueAtTime(330, c.currentTime + 0.19);
    src.connect(filter).connect(this.master);
    src.start();
  }

  play({ type, combo, seconds }) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const note = (...args) => this.tone(...args);
    switch (type) {
      case 'relay': {
        const pitch = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][combo - 1] / 12);
        note(pitch, 0.16, 0.31, 'triangle');
        note(pitch * 1.5, 0.14, 0.17, 'sine', 0.055);
        break;
      }
      case 'dash': this.whoosh(); note(480, 0.15, 0.16, 'sine', 0, 88); break;
      case 'surge':
        [220, 330, 440, 554, 660, 880].forEach((hz, i) => note(hz, 0.75, 0.23, 'triangle', i * 0.032));
        break;
      case 'beacon': case 'gate': case 'start': case 'phase':
        [523, 784, 1047].forEach((hz, i) => note(hz, 0.18, 0.2, 'sine', i * 0.058));
        break;
      case 'hit':
        note(145, 0.27, 0.28, 'sawtooth', 0, 42);
        note(103, 0.18, 0.18, 'square', 0.075, 35);
        break;
      case 'countdown': note(seconds === 1 ? 1320 : 880, 0.14, 0.25, 'square'); break;
      case 'end': [392, 494, 587, 784].forEach((hz, i) => note(hz, 0.44, 0.33, 'triangle', i * 0.1)); break;
    }
  }
}
