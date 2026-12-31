// The weather drifts from one kind to the next; storms build in the afternoon, mist lies at dawn, as in a Florida May.
import { U } from './light.js';
import { clamp, damp, random, smooth } from './util.js';

const KINDS = {
  clear: { name: 'Clear', cloud: 0.2, wind: 0.28, mist: 0, rain: 0 },
  cloudy: { name: 'Cloudy', cloud: 0.6, wind: 0.42, mist: 0, rain: 0 },
  mist: { name: 'Mist', cloud: 0.32, wind: 0.1, mist: 0.013, rain: 0 },
  rain: { name: 'Rain', cloud: 0.84, wind: 0.5, mist: 0.003, rain: 0.55 },
  storm: { name: 'Storm', cloud: 1, wind: 1.05, mist: 0.004, rain: 1 },
};

export default class Weather {
  constructor(place, seed) {
    this.place = place;
    this.rnd = random(seed * 31 + place.seed);
    this.kind = 'clear';
    this.left = 55;
    this.cloud = 0.25;
    this.wind = 0.28;
    this.rain = 0;
    this.mist = 0;
    this.wet = 0;
    this.bow = 0;
    this.flash = 0;
    this.gust = 0;
    this.way = this.rnd() * 6.28;
    this.on = () => {};
    this.odds = null; // climate.js: what the kind of day makes likelier, how much more wind there is, dew and haze
    Object.assign(this, { more: 0, dewy: 0, haze: 0 });
  }

  get name() { return KINDS[this.kind].name; }

  set(kind, left = 60) { this.kind = kind; this.left = left; this.bolt = 5; this.on('change', kind); }

  next(hour) {
    const { rnd, place, kind } = this;
    const w = { ...place.weather };
    const late = hour > 13 && hour < 20;
    w.rain *= late ? 1.7 : 0.4;
    w.storm *= late ? 1.9 : 0.12;
    w.mist *= hour > 4.5 && hour < 8.6 ? 2.6 : 0;
    Object.entries(this.odds ?? {}).forEach(([k, v]) => { w[k] *= v; });
    w[kind] = 0;
    if (kind === 'storm') w.clear *= 3;
    let r = rnd() * Object.values(w).reduce((a, b) => a + b, 0);
    this.set(Object.keys(w).find((k) => { r -= w[k]; return r <= 0; }) ?? 'clear', rnd.range(45, 80));
  }

  /** Moves the weather on and hands its values to the light. sun: height of the sun, -1 to 1. */
  update(dt, hour, sun) {
    this.left -= dt;
    if (this.left <= 0 || (this.kind === 'mist' && hour > 9.2 && hour < 20)) this.next(hour);
    const k = KINDS[this.kind];
    const go = (name, rate) => { this[name] = damp(this[name], k[name], rate, dt); };
    go('cloud', 0.14);
    this.wind = damp(this.wind, k.wind + this.more, 0.2, dt);
    go('mist', 0.12);
    this.rain = damp(this.rain, k.rain * smooth(0.62, 0.8, this.cloud), 0.35, dt); // clouds first, then rain
    if (this.rain < 0.004) this.rain = 0;
    this.wet = clamp(this.wet + dt * (this.rain > 0.1 ? this.rain * 0.09 : -0.02));
    // a low sun behind the last of the shower
    const bow = this.wet > 0.3 && sun > 0.03 && sun < 0.66 && this.rain < 0.42 && this.cloud < 0.72 ? 1 : 0;
    this.bow = damp(this.bow, bow * (1 - smooth(0.3, 0.7, this.cloud) * 0.5), 0.25, dt);
    if (this.kind === 'storm' && this.rain > 0.5) {
      this.bolt -= dt;
      if (this.bolt <= 0) { this.bolt = this.rnd.range(5, 14); this.flash = 1; const far = this.rnd.range(0.3, 3.2); this.on('bolt', far); }
    }
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.gust += dt * this.wind * 9;
    this.way += Math.sin(this.gust * 0.01) * dt * 0.01;
    U.uWind.value.set(Math.cos(this.way), Math.sin(this.way), this.wind * (this.place.wind ?? 1), this.gust); // wind: the share of it that reaches the ground in a forest
    U.uMist.value = this.mist + this.haze;
    U.uRain.value = this.rain;
    U.uWet.value = Math.max(this.wet, this.dewy);
    U.uBow.value = this.bow;
    U.uFlash.value = this.flash * (0.55 + 0.45 * Math.sin(this.flash * 40));
    U.uSwell.value = this.place.water.waves * (0.8 + this.wind * 0.55);
    U.uGlowCity.value = this.place.glow ?? 0.5;
  }
}
