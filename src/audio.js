// Tiny synthesized sound kit. Nothing is created until unlock() is called from a
// user gesture, so the browser never starts audio on its own.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.8 : 0;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.02);
  }

  get ready() {
    return this.enabled && this.ctx && this.ctx.state === 'running';
  }

  _tone(type, f0, f1, t0, dur, vol) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  _noise(t0, dur, vol, filterType, f0, f1 = f0, q = 1) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filterType;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t0, Math.random() * 0.5);
    s.stop(t0 + dur + 0.02);
  }

  drop() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone('square', 1400, 700, t, 0.04, 0.06); // clamp release click
    this._noise(t + 0.02, 0.22, 0.08, 'bandpass', 1800, 500, 1.5); // whoosh
  }

  /** Cardboard thud. */
  thud(strength = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._tone('sine', 170, 48, t, 0.18, 0.7 * strength);
    this._tone('triangle', 95, 60, t, 0.1, 0.25 * strength);
    this._noise(t, 0.09, 0.35 * strength, 'lowpass', 900, 250);
  }

  /** Perfect landing: thud plus a bright chime that climbs with the streak. */
  perfect(streak) {
    if (!this.ready) return;
    this.thud(0.8);
    const t = this.ctx.currentTime + 0.03;
    const step = Math.min(streak - 1, 10);
    const base = 523.25 * Math.pow(2, (step * 2) / 12);
    this._tone('triangle', base, base, t, 0.16, 0.22);
    this._tone('triangle', base * 1.5, base * 1.5, t + 0.07, 0.22, 0.2);
    this._tone('sine', base * 2, base * 2, t + 0.14, 0.35, 0.16);
    this._noise(t + 0.05, 0.25, 0.05, 'highpass', 6000);
  }

  speedUp() {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.12;
    this._tone('square', 392, 392, t, 0.09, 0.07);
    this._tone('square', 587.33, 587.33, t + 0.09, 0.14, 0.07);
  }

  collapse() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.9, 0.3, 'lowpass', 400, 80);
    for (let i = 0; i < 4; i++) {
      const tt = t + 0.12 + i * 0.13 + Math.random() * 0.05;
      this._tone('sine', 140 - i * 10, 45, tt, 0.16, 0.45);
      this._noise(tt, 0.08, 0.2, 'lowpass', 700, 200);
    }
  }

  gameOver() {
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.1;
    [392, 349.23, 293.66].forEach((f, i) => this._tone('triangle', f, f * 0.97, t + i * 0.18, 0.22, 0.14));
  }

  click() {
    if (!this.ready) return;
    this._tone('square', 900, 900, this.ctx.currentTime, 0.035, 0.05);
  }
}
