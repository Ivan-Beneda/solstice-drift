// Original two-bar motifs and chord paths. All audio is synthesized locally.
const roots = [
  [50, 53, 48, 55],
  [45, 48, 52, 43],
  [42, 45, 38, 40],
];
const scale = [
  [0, 2, 3, 7, 9, 12, 15, 19],
  [0, 2, 5, 7, 10, 12, 14, 17],
  [0, 3, 5, 7, 10, 12, 15, 17],
];
const arp = [
  [2, 3, 5, 4, 2, 0, 3, 5],
  [0, 3, 6, 5, 3, 2, 4, 3],
  [0, 2, 3, 5, 6, 5, 3, 2],
];
const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);

export class Soundscape {
  constructor() {
    this.ctx = null;
    this.running = false;
    this.enabled = true;
    this.step = 0;
    this.sector = 0;
  }
  configure(options) {
    this.enabled = options.sound;
    this.musicVolume = options.music;
    this.fxVolume = options.effects;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.enabled ? 0.59 : 0, t, 0.022);
    this.music.gain.setTargetAtTime(this.musicVolume / 100, t, 0.018);
    this.fx.gain.setTargetAtTime(this.fxVolume / 100, t, 0.018);
  }
  activate() {
    if (!this.enabled || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.master = ctx.createGain();
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -16;
      limit.ratio.value = 5;
      this.master.connect(limit).connect(ctx.destination);
      this.fx = ctx.createGain();
      this.music = ctx.createGain();
      this.fx.connect(this.master);
      this.music.connect(this.master);
      const echo = ctx.createDelay(0.8),
        feedback = ctx.createGain();
      echo.delayTime.value = 0.21;
      feedback.gain.value = 0.18;
      this.music.connect(echo).connect(feedback).connect(echo);
      feedback.connect(this.master);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      let seed = 11911;
      for (let i = 0; i < data.length; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = seed / 1073741824 - 1;
      }
      this.master.gain.value = 0.59;
      this.music.gain.value = this.musicVolume / 100;
      this.fx.gain.value = this.fxVolume / 100;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  note(bus, from, to, volume, length, delay = 0, wave = 'sine', pan = 0, attack = 0.006) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const start = ctx.currentTime + Math.max(0, delay);
    const stop = start + length;
    const envelope = ctx.createGain();
    let source;
    if (wave === 'air') {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      const shaper = ctx.createBiquadFilter();
      shaper.type = 'bandpass';
      shaper.Q.value = 0.72;
      shaper.frequency.setValueAtTime(from, start);
      shaper.frequency.exponentialRampToValueAtTime(to, stop);
      source.connect(shaper).connect(envelope);
    } else {
      source = ctx.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, stop);
      source.connect(envelope);
    }
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, stop);
    if (pan && ctx.createStereoPanner) {
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = Math.min(0.91, Math.max(-0.91, pan));
      envelope.connect(stereo).connect(bus);
    } else envelope.connect(bus);
    source.start(start);
    source.stop(stop + 0.015);
  }
  start(sector, restart = true) {
    this.activate();
    this.running = true;
    this.sector = sector;
    if (restart) this.step = 0;
    this.next = (this.ctx?.currentTime || 0) + 0.03;
  }
  pause() {
    this.running = false;
    if (this.ctx) this.ctx.suspend().catch(() => {});
  }
  beat(boss) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || !this.running || !this.musicVolume || ctx.state !== 'running')
      return;
    if (this.next < ctx.currentTime - 0.15) this.next = ctx.currentTime;
    const n = this.sector;
    const dt = 15 / [108, 116, boss ? 134 : 121][n];
    while (this.next < ctx.currentTime + 0.095) {
      const i = this.step++;
      const offset = this.next - ctx.currentTime;
      const root = roots[n][Math.floor(i / 16) % 4];
      const tone = (midi, volume, length, type = 'sine', pan = 0, attack = 0.006) => {
        const pitch = frequency(midi);
        this.note(this.music, pitch, pitch * 0.9993, volume, length, offset, type, pan, attack);
      };
      if (i % 16 === 0) {
        tone(root, 0.08, dt * 22, 'triangle', -0.34, 0.28);
        tone(root + 7, 0.067, dt * 21, 'sine', 0.42, 0.25);
        tone(root + 12, 0.054, dt * 17, 'triangle', 0.2, 0.25);
      }
      if (i % 4 === 0) {
        this.note(this.music, 112, 39, 0.304, 0.265, offset);
        tone(root - 12, 0.245, dt * 4.3);
      }
      if (i % 4 === 2 || (boss && i % 2 === 1))
        this.note(this.music, 8600, 4900, 0.049, 0.107, offset, 'air', 0.28);
      if (i % 8 === 4) this.note(this.music, 2700, 960, 0.094, 0.233, offset, 'air', -0.24);
      if (i % 2 === 0 && (i % 32 !== 30 || boss)) {
        const degree = arp[n][(i / 2) % 8];
        const high = i % 16 < 8 ? 12 : 0;
        tone(root + scale[n][degree] + high, 0.088, dt * 4.7, 'triangle', i % 4 ? 0.34 : -0.34);
      }
      this.next += dt;
    }
  }
  effect(e) {
    if (!this.ctx || !this.enabled || !this.fxVolume) return;
    const pan = (e.x || 0) / 1380;
    const play = (a, b, v, len, delay = 0, type = 'sine', balance = pan, attack = 0.006) =>
      this.note(this.fx, a, b, v, len, delay, type, balance, attack);
    switch (e.kind) {
      case 'direction': {
        // Pitch contour survives mono output. Left descends and right rises.
        const first = e.value < 0 ? 880 : 587;
        const second = e.value < 0 ? 587 : 880;
        play(first, first, 0.089, 0.15, 0, 'triangle', e.value * 0.72);
        play(second, second, 0.102, 0.18, 0.095, 'triangle', e.value * 0.72);
        break;
      }
      case 'ui':
        play(576, 884, 0.134, 0.102);
        break;
      case 'launch':
        play(120, 638, 0.156, 0.84, 0, 'triangle');
        play(239, 2800, 0.31, 0.89, 0, 'air', 0, 0.32);
        break;
      case 'pulse':
        play(e.value > 0 ? 659 : 739, 338, 0.115, 0.107);
        play(1380, 650, 0.041, 0.092);
        break;
      case 'hit':
        play(940, 556, 0.053, 0.108);
        break;
      case 'burst':
        play(260, 138, 0.169, 0.261, 0, 'triangle');
        play(412, 830, 0.115, 0.36, 0.038);
        play(1210, 1331, 0.074, 0.365, 0.095);
        play(2210, 340, 0.115, 0.272, 0, 'air');
        break;
      case 'damage':
        play(138, 43, 0.32, 0.685, 0, 'triangle');
        play(440, 67, 0.29, 0.512, 0, 'air');
        break;
      case 'roll':
        play(240, 4821, 0.25, 0.68, 0, 'air', pan, 0.174);
        play(175, 720, 0.078, 0.75);
        break;
      case 'sun':
      case 'leaf':
      case 'evade':
      case 'pass':
        [0, 7, 12].forEach((m, i) =>
          play(frequency(69 + m), frequency(69 + m), 0.113, 0.42, i * 0.054)
        );
        break;
      case 'open':
      case 'finish':
        [0, 4, 7, 12, 16, 19].forEach((m, i) =>
          play(frequency(62 + m), frequency(62 + m), 0.186, 0.97, i * 0.102)
        );
        break;
      case 'fail':
        [0, -5, -9].forEach((m, i) =>
          play(frequency(60 + m), frequency(60 + m), 0.157, 0.97, i * 0.174)
        );
        break;
      case 'ember':
        play(940, 386, 0.055, 0.254, 0, 'triangle');
        break;
      case 'gap':
      case 'crown':
        play(175, 227, 0.124, 0.58, 0, 'triangle');
        play(135, 166, 0.103, 0.63, 0.227, 'triangle');
        break;
    }
  }
}
