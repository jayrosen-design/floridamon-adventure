// Voices are real recordings from Floridamon. Wind, rain, insects, water and thunder are made on the spot.
import { get } from './load.js';
import { clamp, smooth } from './util.js';

export default class Sound {
  constructor(on, guide) {
    this.on = on;
    this.guide = guide;
    this.clips = {};
    this.wait = 4;
    this.spoke = {};
  }

  /** Browsers only allow sound after a tap or a key. */
  wake() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    try { this.ctx = new Ctx(); } catch { return; }
    const { ctx } = this;
    this.out = ctx.createGain();
    this.out.gain.value = this.on ? 0.9 : 0;
    const squeeze = ctx.createDynamicsCompressor();
    squeeze.threshold.value = -16;
    this.muffle = ctx.createBiquadFilter(); // under water everything is dull
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 18000;
    this.muffle.connect(this.out);
    this.out.connect(squeeze).connect(ctx.destination);
    const n = ctx.sampleRate * 3;
    this.hiss = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = this.hiss.getChannelData(0);
    for (let i = 0; i < n; i += 1) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = this.hiss; s.loop = true; const t = ctx.createBiquadFilter(); t.type = type; t.frequency.value = f; t.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(t).connect(g).connect(this.muffle); s.start(0, Math.random() * 2); return { tone: t.frequency, gain: g.gain }; };
    this.wind = loop('bandpass', 340, 0.5);
    this.rain = loop('highpass', 1900, 0.3);
    this.surf = loop('lowpass', 620, 0.4);
    // insects at night: a high band of noise that pulses
    this.bugs = loop('bandpass', 4600, 14);
    this.bugs2 = loop('bandpass', 3300, 22);
    // a low hum when something is after us
    this.dread = ctx.createGain();
    this.dread.gain.value = 0;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 260;
    [55, 58.2, 82.6].forEach((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(low); o.start(); });
    low.connect(this.dread).connect(this.out);
    ctx.resume().catch(() => {});
  }

  set(on) {
    this.on = on;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
    if (this.tune) this.tune.volume = on ? this.loud : 0;
  }

  /** Music: a quiet recording from Floridamon. */
  music(name, loud = 0.3) {
    this.loud = loud;
    if (this.name === name) { if (this.tune) { this.tune.volume = this.on ? loud : 0; if (this.tune.paused) this.tune.play().catch(() => {}); } return; }
    this.name = name;
    this.tune?.pause();
    this.tune = null;
    if (!name) return;
    this.tune = new Audio(`data/music/${name}.mp3`);
    this.tune.loop = true;
    this.tune.volume = this.on ? loud : 0;
    this.tune.play().catch(() => {});
  }

  async clip(id) {
    if (this.clips[id] === undefined) {
      this.clips[id] = null;
      if (this.guide[id]?.sound) try { this.clips[id] = await this.ctx.decodeAudioData(await get(`data/sounds/${id}.mp3`, 'arrayBuffer', new AbortController())); } catch { this.clips[id] = false; }
    }
    return this.clips[id];
  }

  /** A recording that goes on and on: what a place sounds like under water. */
  async hear(id) {
    const g = this.ctx.createGain();
    g.gain.value = 0;
    this.hum = Object.assign(g.gain, { id });
    const buffer = await this.clip(id);
    if (!buffer || this.hum !== g.gain) return;
    const s = Object.assign(this.ctx.createBufferSource(), { buffer, loop: true });
    s.connect(g).connect(this.out);
    s.start();
  }

  /** An animal's voice. far 0 (here) to 1 (hardly heard), pan -1 to 1. */
  async voice(id, far = 0.3, pan = 0, { most = 4.5, rate = 1, loud = 1 } = {}) {
    if (!this.ctx || !this.on) return;
    const buffer = await this.clip(id);
    if (!buffer) return;
    const { ctx } = this;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    const long = Math.min(most, buffer.duration / rate);
    const v = loud * 0.85 * (1 - far) ** 1.7;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.05);
    g.gain.setValueAtTime(v, t + long * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + long);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900 + (1 - far) ** 2 * 15000;
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -0.8, 0.8);
    s.connect(f).connect(g).connect(p).connect(this.muffle);
    s.start(t);
    s.stop(t + long + 0.05);
  }

  /** A burst of filtered noise: splashes, wings, steps, shots, thunder. */
  burst({ type = 'bandpass', from = 900, to = 400, q = 0.8, long = 0.3, loud = 0.4, wait = 0, pan = 0, attack = 0.005 }) {
    if (!this.ctx || !this.on || !(loud > 0.002)) return; // too far away to hear
    const { ctx } = this;
    const t = ctx.currentTime + wait;
    const s = ctx.createBufferSource();
    s.buffer = this.hiss;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + long);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -0.8, 0.8);
    s.connect(f).connect(g).connect(p).connect(this.muffle);
    s.start(t, Math.random() * 2);
    s.stop(t + long + 0.05);
  }

  tone(f0, f1, long, loud, wait = 0, type = 'sine') {
    if (!this.ctx || !this.on) return;
    const { ctx } = this;
    const t = ctx.currentTime + wait;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + long);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + long + 0.05);
  }

  splash(size, far = 0, pan = 0) { const k = clamp(size, 0.05, 1.4); this.burst({ from: 1500 - k * 600, to: 380 - k * 120, long: 0.22 + k * 0.4, loud: (0.12 + k * 0.4) * (1 - far) ** 1.5, pan }); this.burst({ type: 'highpass', from: 2600, to: 1600, long: 0.4 + k * 0.4, loud: 0.07 * (1 - far), wait: 0.05, pan, attack: 0.04 }); }

  snap() { this.burst({ from: 1400, to: 160, long: 0.1, loud: 0.9, q: 0.6 }); this.tone(130, 60, 0.12, 0.5); }

  flap(k = 1, far = 0, pan = 0) { this.burst({ type: 'lowpass', from: 700, to: 160, long: 0.2, loud: 0.34 * k * (1 - far) ** 1.5, attack: 0.05, pan }); }

  eat() { [0, 0.12, 0.23].forEach((w, i) => this.burst({ from: 700 + i * 160, to: 260, long: 0.09, loud: 0.34, wait: 0.16 + w })); }

  shot(far) { this.burst({ type: 'lowpass', from: 2400 * (1 - far) + 500, to: 90, long: 1.5, loud: 0.8 * (1 - far * 0.6), attack: 0.003 }); this.burst({ type: 'lowpass', from: 420, to: 70, long: 2.4, loud: 0.25, wait: 0.32, attack: 0.1 }); }

  thunder(km) { this.burst({ type: 'lowpass', from: 1000 / (0.5 + km), to: 45, long: 3.4 + km, loud: 0.95 / (0.8 + km * 0.5), wait: km * 1.2, attack: 0.06 + km * 0.1 }); this.burst({ type: 'lowpass', from: 220, to: 38, long: 4, loud: 0.5, wait: km * 1.2 + 0.7, attack: 0.5 }); }

  rumble() { this.burst({ type: 'lowpass', from: 90, to: 160, long: 17, loud: 0.95, attack: 5 }); this.burst({ type: 'bandpass', from: 300, to: 700, q: 0.4, long: 14, loud: 0.2, attack: 5 }); }

  /** One beat of the heart, two thuds. The noise in it is there for small speakers, which cannot play the low tone. */
  heart(danger) { [0, 0.17].forEach((wait, i) => { const k = danger * (i ? 0.7 : 1); this.tone(74, 40, 0.16, 0.55 * k, wait); this.burst({ type: 'lowpass', from: 260, to: 90, long: 0.11, loud: 0.5 * k, wait }); }); }

  /** It has seen us. */
  sting() { [146.8, 155.6, 220].forEach((f) => this.tone(f, f * 0.97, 0.9, 0.09, 0, 'sawtooth')); this.burst({ type: 'lowpass', from: 900, to: 80, long: 0.7, loud: 0.5 }); }

  hurt() { this.tone(300, 90, 0.4, 0.3, 0, 'triangle'); this.burst({ from: 500, to: 120, long: 0.3, loud: 0.5 }); }

  /** Good news, a few warm notes. */
  chime(n = 3) { [392, 523.25, 659.25, 783.99].slice(0, n).forEach((f, i) => { this.tone(f, f, 0.55, 0.13, i * 0.11, 'triangle'); this.tone(f * 2, f * 2, 0.4, 0.04, i * 0.11); }); }

  /** The background: called every frame. */
  update(dt, { hour, weather, climate, under, place, night, coast = 0, still = false, danger = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    set(this.muffle.frequency, under ? 480 : 18000);
    set(this.wind.gain, 0.025 + weather.wind * 0.10);
    set(this.wind.tone, 260 + weather.wind * 260 + Math.sin(t * 0.7) * 60);
    set(this.rain.gain, weather.rain * 0.13);
    set(this.surf.gain, coast * (0.12 + 0.09 * Math.sin(t * 0.55)));
    set(this.dread.gain, danger ** 2 * 0.13);
    this.chirp = ((this.chirp ?? 0) + dt * 26 * (climate?.quick ?? 1)) % (Math.PI * 2); // crickets are faster on a warm night
    const hush = 1 - 0.85 * danger; // insects and birds fall silent when a hunter is about
    const dark = place.open ? 0 : night * (1 - weather.rain * 0.8) * hush; // no insects out at sea
    this.bugs.gain.setTargetAtTime(dark * (0.03 + 0.03 * Math.max(0, Math.sin(this.chirp))) * (0.6 + 0.4 * Math.sin(t * 0.4)), t, 0.012);
    this.bugs2.gain.setTargetAtTime((0.018 + dark * 0.03) * smooth(-0.2, 0.6, Math.sin(t * 0.9)) * Math.max(0, Math.sin(t * 17)) * (place.open ? 0 : hush), t, 0.015);
    if (place.hum && this.hum?.id !== place.hum) { if (this.hum) set(this.hum, 0); this.hear(place.hum); }
    if (this.hum) set(this.hum, under && place.hum ? 0.3 : 0);
    this.wait -= dt;
    if (this.wait <= 0 && !under && !still && danger < 0.3) {
      this.wait = 4 + Math.random() * 9;
      const list = place.chorus[hour > 6 && hour < 19.8 ? 'day' : 'night'];
      this.voice(list[Math.floor(Math.random() * list.length)], 0.55 + Math.random() * 0.3, Math.random() * 1.6 - 0.8, { most: 4 });
    }
  }

  /** Something nearby speaks, now and then. */
  speak(c, eye, view) {
    const { id } = c.s;
    const now = performance.now();
    if (now < (this.spoke[id] ?? 0)) return;
    this.spoke[id] = now + 9000 + Math.random() * 9000;
    const [dx, dz] = [c.x - eye.x, c.z - eye.z];
    const d = Math.hypot(dx, dz);
    this.voice(id, clamp(d / 60, 0.05, 0.9), (-Math.cos(view) * dx + Math.sin(view) * dz) / Math.max(d, 1), { most: 2.6 });
  }
}
