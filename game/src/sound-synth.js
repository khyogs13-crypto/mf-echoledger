// ECHOLEDGER procedural WebAudio: no audio files, every sound synthesized.
// Pitch is randomized +-10% per play so repeats never sound mechanical, and a
// combo counter steps pitch up on rapid repeats. M toggles mute.

export class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.combo = 0;
    this.lastPlay = 0;
  }

  ensure() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      try { this.ctx = new AudioContext(); } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggleMute() { this.muted = !this.muted; return this.muted; }

  tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    if (now - this.lastPlay < 0.35) this.combo = Math.min(8, this.combo + 1);
    else this.combo = 0;
    this.lastPlay = now;
    const jitter = 0.9 + Math.random() * 0.2;              // +-10% pitch
    const step = Math.pow(2, this.combo / 24);             // combo climbs
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * jitter * step, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo * jitter), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur, gain = 0.12, lowpass = 1200) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(now);
  }

  select() { this.tone(660, 0.07, 'triangle', 0.08); }
  move() { this.noise(0.12, 0.05, 700); this.tone(220, 0.1, 'sine', 0.05, 180); }
  strike() { this.noise(0.16, 0.16, 2400); this.tone(180, 0.18, 'square', 0.1, 70); }
  crit() { this.tone(1180, 0.22, 'sawtooth', 0.12, 240); this.noise(0.2, 0.14, 3200); }
  heal() { this.tone(523, 0.25, 'sine', 0.1); setTimeout(() => this.tone(784, 0.3, 'sine', 0.1), 90); }
  death() { this.tone(392, 0.7, 'triangle', 0.16, 98); this.noise(0.5, 0.08, 500); }
  echoBorn() { this.tone(1046, 0.5, 'sine', 0.1, 1568); this.tone(523, 0.6, 'sine', 0.07, 784); }
  echoStrike() { this.tone(880, 0.35, 'sine', 0.12, 440); this.noise(0.25, 0.07, 1800); }
  turnBell() { this.tone(784, 0.4, 'triangle', 0.12); this.tone(1175, 0.5, 'triangle', 0.06); }
  victory() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.45, 'triangle', 0.14), i * 140)); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.5, 'triangle', 0.13), i * 170)); }
  uiClick() { this.tone(880, 0.05, 'triangle', 0.06); }
}
