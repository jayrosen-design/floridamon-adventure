// Boats that find their own way over the water. They look ahead for the depth they need, slow down at a sign, and matter to what lives below and beside them.
import { around, clamp, damp, turnTo } from '../util.js';
import { called, the } from './who.js';

export const MOST = 3; // boats at a time
const ZONE = 60; // metres round a slow-speed sign
const SLOW = 1.3; // metres a second: no wake
const HITS = ['florida_manatee', 'loggerhead_sea_turtle', 'green_sea_turtle'];
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/* eslint-disable no-param-reassign */

export default class Boats {
  constructor(w) { this.w = w; this.list = []; }

  fits(k, x, z) {
    const { land } = this.w;
    if (this.list.length >= MOST) return 'Three boats are enough for this water.';
    if (land.height(x, z) > -0.05) return 'A boat needs water.';
    if (this.w.path(x, z) < k.wide + 0.8) return 'The boardwalk is in the way.';
    const free = [0, 1, 2, 3, 4, 5].filter((i) => land.height(x + Math.sin(i * 1.047) * k.long, z + Math.cos(i * 1.047) * k.long) < -k.deep).length;
    if (land.height(x, z) > -k.deep || free < 4 || land.clearOf({ x, z }, k.wide + 0.3)) return 'The water is too shallow or too narrow for this boat.';
    return true;
  }

  put(t) {
    Object.assign(t, { v: 0, goal: null, wait: 1, clock: 0, fish: this.w.rnd.range(20, 45), pitch: 0, roll: 0 });
    this.list.push(t);
  }

  take(t) { this.list = this.list.filter((b) => b !== t); }

  update(dt) { this.list.forEach((t) => this.sail(t, dt)); }

  sail(t, dt) {
    const { w } = this;
    const { land, rnd } = w;
    const { k } = t;
    const over = (x, z) => land.height(x, z) < -k.deep && w.path(x, z) > k.wide + 0.8;
    const deep = (a, d) => over(t.x + Math.sin(a) * d, t.z + Math.cos(a) * d);
    t.wait -= dt;
    t.fish -= dt;
    if (t.id === 'skiff' && t.fish <= 0) this.cast(t);
    if (!t.goal && t.wait <= 0) { t.goal = land.find(rnd, t.x, t.z, 14, 75, (h, px, pz) => h < -k.deep - 0.1 && over(px, pz), 30); t.until = 45; if (!t.goal) t.wait = 4; }
    let want = 0;
    if (t.goal) {
      t.until -= dt;
      if (away(t, t.goal) < k.long * 1.5 || t.until <= 0) { t.goal = null; t.wait = rnd.range(0, k.fast > 3 ? 2 : 6); } else {
        const wish = Math.atan2(t.goal.x - t.x, t.goal.z - t.z);
        const look = k.long + 1 + t.v * 1.6;
        // the way closest to the wish that stays over deep water
        const free = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, 3.14].map((o) => wish + o).filter((a) => deep(a, k.long * 0.9) && deep(a, look) && deep(a, look * 0.5)).sort((a, b) => Math.abs(around(wish, a)) + 0.35 * Math.abs(around(t.yaw, a)) - Math.abs(around(wish, b)) - 0.35 * Math.abs(around(t.yaw, b)))[0];
        if (free === undefined) { t.goal = null; t.wait = 0.5; } else {
          const off = Math.abs(around(t.yaw, free));
          t.yaw = turnTo(t.yaw, free, (0.35 + 0.25 * Math.min(t.v, 2)) * dt);
          const near = w.all.find((s) => s.id === 'slow_sign' && away(s, t) < ZONE);
          if (near && k.fast > SLOW && !t.slow) w.tell('slow', near, null, `The ${t.name.toLowerCase()} slows down at the sign. Now a manatee has time to move away.`);
          t.slow = Boolean(near);
          want = Math.min(k.fast, near ? SLOW : 99) * clamp(1.15 - off * 0.8, 0.12, 1) * clamp(away(t, t.goal) / 12, 0.3, 1);
          if (!deep(t.yaw, look)) want = Math.min(want, 0.25);
        }
      }
    }
    t.v = damp(t.v, want, want > t.v ? 0.5 : 1.1, dt);
    if (!deep(t.yaw, k.long * 0.9)) t.v = Math.min(t.v, 0.15);
    const [x, z] = [t.x, t.z];
    t.x += Math.sin(t.yaw) * t.v * dt;
    t.z += Math.cos(t.yaw) * t.v * dt;
    land.clearOf(t, k.wide);
    if (land.height(t.x, t.z) > -k.deep * 0.8 || w.path(t.x, t.z) < k.wide) Object.assign(t, { x, z, v: 0, goal: null });
    this.float(t, dt);
    this.sound(t, dt);
    if (k.prop && t.v > 2.2) this.strike(t);
    if (t.id === 'shrimp_boat') this.lead(t);
  }

  /** The hull follows the waves, and lifts its bow when it goes fast. */
  float(t, dt) {
    const { life } = this.w;
    const { long, wide } = t.k;
    const [s, c] = [Math.sin(t.yaw), Math.cos(t.yaw)];
    const [bow, stern, left, right] = [[s, c, long * 0.6], [-s, -c, long * 0.6], [c, -s, wide], [-c, s, wide]].map(([a, b, r]) => life.sea(t.x + a * r, t.z + b * r));
    const lift = (t.k.fast > 3 ? 0.02 : 0) * t.v;
    t.y = damp(t.y, (bow + stern + left + right) / 4, 5, dt);
    t.pitch = damp(t.pitch, -Math.atan2(bow - stern, long * 1.2) - lift, 4, dt);
    t.roll = damp(t.roll, Math.atan2(left - right, wide * 2) + (t.id === 'sailboat' ? 0.13 : 0) + 0.01 * Math.sin(this.w.time * 1.3), 4, dt);
  }

  sound(t, dt) {
    const { w } = this;
    const { k } = t;
    t.clock -= dt;
    if (t.clock > 0 || t.v < 0.3) return;
    t.clock = 0.3;
    if (t.v > 0.7) w.on('wake', { x: t.x - Math.sin(t.yaw) * k.long, z: t.z - Math.cos(t.yaw) * k.long, soft: t.v < 2.5 });
    if (t.id === 'airboat') {
      w.on('hear', { x: t.x, z: t.z, reach: 160, type: 'bandpass', from: 210 + t.v * 22, to: 190 + t.v * 20, q: 0.8, long: 0.5, loud: 0.25 + t.v * 0.09, attack: 0.1 });
      if (t.v > 3) w.life.alarm ??= { x: t.x, z: t.z, r: 21, t: 0.5 }; // whole flocks rise
    } else if (k.prop) w.on('hear', { x: t.x, z: t.z, reach: k.fast > 3 ? 80 : 60, type: 'lowpass', from: 120 + t.v * 16, to: 105 + t.v * 13, q: 1.3, long: 0.5, loud: 0.1 + t.v * 0.05, attack: 0.15 });
  }

  /** What an animal hears or sees coming. Under water a fast boat is noticed too late. */
  scare(c) {
    const { s } = c;
    return this.list.find((t) => {
      const d = away(c, t) - t.k.long * 0.5;
      if (HITS.includes(s.id)) return t.v > 0.2 && d < (t.v < 2.2 ? 5 : 0.6);
      if (s.fearless) return false;
      if (s.kind === 'fish') return s.id !== 'bottlenose_dolphin' && t.v > 0.2 && d < Math.min(2.5, s.sight ?? 2);
      return t.v > 0.2 && d < Math.min(t.k.loud, (s.sight ?? 4) * (0.35 + 0.012 * t.k.loud + 0.06 * t.v));
    });
  }

  strike(t) {
    const { w } = this;
    w.life.all.forEach((c) => {
      if (!HITS.includes(c.s.id) || c.keep || c.y < -1.4 || (c.struck ?? -1) > w.time || away(c, t) > t.k.wide + 0.6) return;
      c.struck = w.time + 60;
      w.count('hurt', c.s.id);
      w.life.flee(c, t);
      w.tell('hurt', t, c, `The ${t.name.toLowerCase()} hits a ${called(c.s.id)}. A slow boat would have given it time to get away.`);
    });
  }

  /** The fisher stops for a while. Now and then a line snaps, and then it matters whether there is a tube for it. */
  cast(t) {
    const { w } = this;
    t.goal = null;
    t.wait = w.rnd.range(12, 22);
    t.fish = t.wait + w.rnd.range(30, 60);
    if (!w.rnd.chance(0.4)) return;
    if (w.all.some((o) => o.id === 'line_tube' && away(o, t) < 70)) { w.count('helped', 'line'); w.tell('saved', t, null, 'The line snaps, and the fisher takes the loose end to the tube. Nobody will get caught in it.'); return; }
    if (w.all.filter((o) => o.id === 'fishing_line').length > 2) return;
    const a = t.yaw + w.rnd.range(-0.6, 0.6);
    const line = w.put('fishing_line', t.x + Math.sin(a) * 4, t.z + Math.cos(a) * 4, w.rnd() * 6.28);
    if (line) w.tell('lost', line, null, 'The line snaps and sinks. A tube for old fishing line on the shore would have helped.');
  }

  /** Dolphins that are already near swim behind a shrimp boat for what falls off. */
  lead(t) {
    const { w } = this;
    w.life.all.forEach((c) => {
      if (c.s.id !== 'bottlenose_dolphin' || !w.react.calm(c) || w.react.busy.has(c) || away(c, t) > 28) return;
      c.goal = { x: t.x - Math.sin(t.yaw) * (9 + (c.seed % 4)), z: t.z - Math.cos(t.yaw) * (9 + (c.seed % 4)) + (c.seed % 3) - 1.5 };
      c.state = 'go'; c.t = 3;
      if (!t.led) { t.led = true; w.tell('follow', t, c, `${the(c)} swims behind the shrimp boat and waits for scraps.`); }
    });
  }
}
