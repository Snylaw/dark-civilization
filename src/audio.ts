import type { GameEvent, Owner } from './game/sim';

// Fully procedural audio — no files.
class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  music!: GainNode;
  private noise!: AudioBuffer;
  private drone: { oscs: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode } | null = null;
  muted = localStorage.getItem('dc-muted') === '1';
  private last: Record<string, number> = {};

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.55; this.sfx.connect(this.master);
    this.music = ctx.createGain(); this.music.gain.value = 0.35; this.music.connect(this.master);
    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('dc-muted', this.muted ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  private throttle(key: string, ms: number) {
    const now = performance.now();
    if ((this.last[key] ?? 0) + ms > now) return false;
    this.last[key] = now;
    return true;
  }

  private burst(freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', pan = 0) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.sfx);
    src.start(t, Math.random() * 1.2, dur + 0.05);
  }

  private tone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine', slide = 0, delay = 0, dest?: AudioNode) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    const t = ctx.currentTime + delay;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  ui(kind: 'click' | 'hover' | 'deny' | 'buy') {
    if (!this.ctx) return;
    if (kind === 'hover') { if (this.throttle('hover', 40)) this.tone(1800, 0.05, 0.03, 'sine'); return; }
    if (kind === 'click') { this.tone(520, 0.09, 0.12, 'triangle', 1.6); this.burst(3000, 2, 0.04, 0.05); }
    if (kind === 'buy') { this.tone(660, 0.12, 0.1, 'triangle'); this.tone(990, 0.18, 0.08, 'triangle', 1, 0.06); }
    if (kind === 'deny') { this.tone(140, 0.18, 0.15, 'square', 0.7); }
  }

  handle(events: GameEvent[], local: Owner, panOf: (x: number) => number) {
    if (!this.ctx) return;
    for (const e of events) {
      switch (e.k) {
        case 'swing':
          if (this.throttle('swing', 45)) this.burst(1400 + Math.random() * 800, 1.5, 0.1, 0.12, 'bandpass', panOf(e.x));
          break;
        case 'hit':
          if (this.throttle('hit', 35)) {
            this.burst(e.big ? 260 : 700, 1.2, e.big ? 0.25 : 0.09, e.big ? 0.4 : 0.18, 'lowpass', panOf(e.x));
            if (e.big) this.tone(70, 0.25, 0.3, 'sine', 0.5);
          }
          break;
        case 'shoot':
          if (this.throttle('shoot' + e.p, 70)) {
            if (e.p === 'fire') this.burst(500, 0.6, 0.5, 0.25, 'lowpass', panOf(e.x));
            else if (e.p === 'blood' || e.p === 'soul') this.tone(e.p === 'soul' ? 880 : 330, 0.25, 0.06, 'sine', 0.5);
            else this.burst(2400, 3, 0.07, 0.08, 'highpass', panOf(e.x));
          }
          break;
        case 'death':
          if (this.throttle('death', 60)) this.tone(e.o === local ? 220 : 330, 0.3, 0.05, 'triangle', 0.5);
          break;
        case 'boom':
          if (this.throttle('boom', 50)) {
            this.burst(180, 0.8, 0.6, 0.45, 'lowpass', panOf(e.x));
            this.tone(55, 0.5, 0.35, 'sine', 0.5);
          }
          break;
        case 'spawn':
          if (e.o === local) this.tone(196, 0.25, 0.06, 'triangle', 1.5);
          break;
        case 'ritual':
          if (e.o === local) { this.tone(110, 1.4, 0.18, 'triangle', 1.5); this.tone(165, 1.4, 0.1, 'sine', 1.5, 0.1); }
          break;
        case 'special':
          this.tone(55, 2.0, 0.3, 'sawtooth', 0.5);
          this.burst(400, 0.5, 1.8, 0.2, 'lowpass');
          break;
        case 'evolve':
          if (e.o === local) {
            const base = [130.8, 164.8, 196, 261.6];
            base.forEach((f, i) => {
              this.tone(f, 3.2, 0.08, 'sawtooth', 1, i * 0.08);
              this.tone(f * 2, 3.2, 0.04, 'sine', 1, i * 0.08 + 0.02);
            });
            this.setDrone(e.age);
          } else this.tone(98, 1.5, 0.15, 'triangle', 0.8);
          break;
        case 'end':
          [0, 0.25, 0.5].forEach((d, i) => this.tone(e.winner === local ? [262, 330, 392][i] : [220, 185, 147][i], 1.8, 0.1, 'triangle', 1, d));
          break;
      }
    }
  }

  setDrone(age: number) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (this.drone) {
      const old = this.drone;
      old.gain.gain.setTargetAtTime(0, t, 1.2);
      setTimeout(() => old.oscs.forEach((o) => o.stop()), 5000);
    }
    const roots = [55, 49, 61.7, 46.2, 41.2];
    const root = roots[age] ?? 55;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.5, t, 2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380 + age * 60;
    filter.Q.value = 4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 180;
    lfo.connect(lfoG).connect(filter.frequency);
    const ratios = age === 3 ? [1, 1.189, 1.498, 2] : [1, 1.498, 2, 2.997];
    const oscs = ratios.map((r, i) => {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = root * r;
      o.detune.value = (Math.random() - 0.5) * 12;
      const g = ctx.createGain(); g.gain.value = i === 0 ? 0.22 : 0.09;
      o.connect(g).connect(filter);
      o.start();
      return o;
    });
    lfo.start();
    oscs.push(lfo);
    filter.connect(gain).connect(this.music);
    this.drone = { oscs, gain, filter };
  }

  stopDrone() {
    if (!this.drone || !this.ctx) return;
    const d = this.drone;
    d.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.6);
    setTimeout(() => d.oscs.forEach((o) => o.stop()), 3000);
    this.drone = null;
  }
}

export const audio = new AudioEngine();
