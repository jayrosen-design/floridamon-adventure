// The neighbors of the fiddler crab you play: each one by its own hole. They eat, the males wave, and when a shadow comes all of them are gone in a blink.
import { clamp, damp, TAU, turnTo } from '../util.js';

const WIDE = 2.6; // m round your own hole
const APART = 0.17; // m between two holes
const WAVE = 1.4; // seconds
const RUN = 1.1; // m/s: home is never far
export const SHUT = 0.035; // m above the water: a hole on lower ground is closed by now

export default class Colony {
  /** home: your own hole. lift(x, z): how much the fine ground rises above the map. */
  constructor(life, home, lift) {
    Object.assign(this, { life, home, lift, time: 0, scared: null, waves: 0, male: [], list: null, out: 0 });
  }

  /** Every neighbor gets its hole once, and keeps it all day. */
  settle(list, rnd) {
    const { life: { land }, home } = this;
    this.list = list;
    const taken = [home];
    const plants = this.life.tops(home.x, home.z, WIDE + 0.5, () => true);
    list.forEach((m, i) => {
      m.at = null; // eslint-disable-line no-param-reassign
      for (let k = 0; k < 60 && !m.at; k += 1) {
        const [a, d] = [rnd() * TAU, APART + rnd() ** 1.2 * (WIDE - APART)];
        const [x, z] = [home.x + Math.sin(a) * d, home.z + Math.cos(a) * d];
        const h = land.height(x, z) + land.tide;
        if (h > -0.02 && h < 0.24 && !taken.some((t) => Math.hypot(t.x - x, t.z - z) < APART) && !plants.some((t) => Math.hypot((t.fx ?? t.x) - x, (t.fz ?? t.z) - z) < 0.04)) m.at = { x, z, r: rnd.range(0.0075, 0.0115), h }; // eslint-disable-line no-param-reassign
      }
      const she = i % 5 > 2; // two of five are females
      Object.assign(m, { she, show: 0, hid: rnd() * 3, deep: 1, wait: rnd() * 4, wave: 0, t: rnd() * 3, tone: rnd.range(0.85, 1.12), clip: 'idle', size: rnd.range(0.62, 0.98) });
      if (m.at) { taken.push(m.at); Object.assign(m, { x: m.at.x, z: m.at.z }); }
    });
  }

  /** All holes as [x, z, half its width, how far it is closed], the nearest first. */
  doors({ x, z }, more = []) {
    const out = (this.list ?? []).filter((m) => m.at).map((m) => [m.at.x, m.at.z, m.at.r, m.plug ?? 0]).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
    return [...more, ...out];
  }

  /** Something frightens everybody round a spot. */
  alarm(x, z, r = 9, long = 6) { this.scared = { x, z, r, long, at: this.time }; }

  /** One male waves, and the males close by lift their claws too. */
  answer(x, z) { (this.list ?? []).forEach((m) => { if (m.at && !m.she && m.deep <= 0 && m.wave <= 0 && Math.hypot(m.x - x, m.z - z) < 1.6 && this.life.rnd() < 0.5) Object.assign(m, { again: Math.max(m.again ?? 0, 2), t: 0.1 + this.life.rnd() * 0.5 }); }); }

  step(crowd, band, dt) {
    const { life, lift } = this;
    const { land } = life;
    const { rnd, list, near } = band;
    const { player: p } = crowd;
    if (this.list !== list) this.settle(list, rnd);
    this.time += dt;
    const night = life.hour < 6 || life.hour > 20.6;
    const evening = this.season ?? 0; // how much the males wave now
    let out = 0;
    let there = 0;
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      if (!m.at) continue; // eslint-disable-line no-continue
      const { at } = m;
      const h = at.h - land.tide;
      const wet = h < SHUT;
      m.plug = damp(m.plug ?? 0, wet || night ? 1 : 0, 2, dt);
      m.out = Math.max(0, m.out - dt);
      there += 1;
      // whoever is near the danger goes first, the others follow it like a ring on water
      const { scared } = this;
      const away = scared ? Math.hypot(m.x - scared.x, m.z - scared.z) : 9;
      if (scared && this.time - scared.at > away * 0.045 && this.time - scared.at < 0.8 && away < scared.r) m.hid = Math.max(m.hid, scared.long * (0.55 + 0.9 * m.k));
      if (near.some((q) => q.hunts && Math.hypot(q.x - m.x, q.z - m.z) < q.r * 0.8 + 0.5)) m.hid = Math.max(m.hid, 3 + 3 * m.k);
      if (wet || night) m.hid = Math.max(m.hid, 1 + 2.5 * m.k);
      const crowded = p.id === life.colonist && !p.den && Math.hypot(p.x - at.x, p.z - at.z) < 0.035; // you stand on its door
      if (crowded) m.hid = Math.max(m.hid, 1.5);
      const hides = m.hid > 0 || m.out > 0;
      m.hid -= dt;
      const [dx, dz] = hides ? [at.x - m.x, at.z - m.z] : [(m.gx ?? at.x) - m.x, (m.gz ?? at.z) - m.z];
      const d = Math.hypot(dx, dz);
      let v = 0;
      if (hides) {
        v = d > 0.004 ? RUN : 0;
        if (d < 0.02) m.deep = Math.min(1, m.deep + dt * 9);
      } else {
        out += 1;
        // first it looks out, then it comes
        if (m.deep > 0) { m.deep = m.deep > 0.62 ? Math.max(0.6, m.deep - dt * 0.8) : m.deep; m.peek = (m.peek ?? 0) + dt; if (m.peek > 0.7 + m.k) m.deep = Math.max(0, m.deep - dt * 2); if (m.deep <= 0) { m.peek = 0; m.gx = null; m.t = 0; } } else {
          m.t -= dt;
          if (m.wave > 0) { m.wave += dt / WAVE; if (m.wave >= 1) { m.wave = 0; m.t = rnd.range(0.35, 1.2); m.again -= 1; if (m.again <= 0) m.t = 0; } } else if (m.t <= 0) {
            if (m.again > 0) { m.wave = 0.001; this.waves += 1; } else if (!m.she && rnd() < evening) { m.again = 2 + Math.floor(rnd() * 5); m.wave = 0.001; m.gx = m.x; m.gz = m.z; m.face = Math.atan2(p.x - m.x, p.z - m.z) + rnd.range(-0.9, 0.9); } else {
              m.t = rnd.range(1.5, 6);
              const [a, far] = [rnd() * TAU, rnd() * 0.13];
              m.gx = at.x + Math.sin(a) * far; m.gz = at.z + Math.cos(a) * far;
            }
          }
          if (d > 0.006 && m.wave <= 0) v = 0.07;
        }
      }
      if (v > 0) {
        const go = Math.min(d, v * dt);
        m.x += (dx / d) * go; m.z += (dz / d) * go;
        m.yaw = turnTo(m.yaw, Math.atan2(dx, dz) + 1.57, (hides ? 25 : 7) * dt); // sideways, as crabs do
      } else if (m.wave > 0) m.yaw = turnTo(m.yaw, m.face, 4 * dt);
      const goes = v > 0 && d > 0.004;
      m.phase = m.wave > 0 ? Math.min(0.999, m.wave) : undefined;
      m.clip = m.wave > 0 ? 'wave' : `${m.she ? 'she' : ''}${goes ? (m.she ? 'Move' : 'move') : m.deep > 0 ? (m.she ? 'Idle' : 'idle') : (m.she ? 'Eat' : 'eat')}`; // eslint-disable-line no-nested-ternary
      m.quick = hides && goes;
      m.y = land.height(m.x, m.z) + lift(m.x, m.z) - m.deep * 0.03;
      m.h = h;
      m.show = clamp(m.deep < 0.97 ? 1 : 0);
    }
    this.out = there ? out / there : 0;
    this.scares = Boolean(this.scared && this.time - this.scared.at < 2);
  }
}
