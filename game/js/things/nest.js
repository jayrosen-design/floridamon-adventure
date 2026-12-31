// Turtle nests on the beach: what digs them up, what a cage keeps out, and how lights lead the young the wrong way.
import { SPECIES } from '../species.js';
import { damp, smooth, turnTo } from '../util.js';
import { dip, look, near } from './react.js';
import { the } from './who.js';

const TURTLE = 'loggerhead_sea_turtle';
const YOUNG = 24; // so many of the hundred are shown
const LONG = 0.062; // metres
const WAITS = 60; // seconds that stand for two months
const REACH = { white_light: 60, amber_lamp: 5 }; // how far a lamp draws them
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/* eslint-disable no-param-reassign */

/** Up to the nest and down to the eggs, unless there is wire in between. */
function* dig(w, c, t) {
  yield* look(c, t, 0.6);
  if (!(yield* near(w, c, t))) return;
  yield* dip(w, c, 2);
  if (t.dug || !w.all.includes(t)) return;
  if (w.nests.cage(t)) {
    w.count('helped', TURTLE);
    w.tell('saved', t, c, `${the(c)} smells the eggs but cannot get through the cage.`);
    c.known.set(t, Infinity);
    yield* look(c, t, 1.5);
    return;
  }
  yield* dip(w, c, 4);
  if (!w.all.includes(t)) return;
  t.dug = true; w.stale = true; c.food = 1;
  w.count('hurt', TURTLE);
  w.tell('dig', t, c, `${the(c)} digs up the nest and eats the eggs. A cage over it would have stopped that.`);
}

export default class Nests {
  constructor(w) {
    this.w = w;
    this.young = [];
    const s = SPECIES[TURTLE];
    this.kind = { ...s, kind: 'walk', eats: new Set(), way: { think: () => true, step: (life, c, dt) => this.crawl(c, dt) } };
  }

  cage(t) { return this.w.all.some((o) => o.id === 'nest_cage' && away(o, t) < 0.8); }

  /** Asked for each calm animal: does it smell eggs? */
  tempt(c) {
    const { w } = this;
    if (c.s.id !== 'raccoon' && c.s.id !== 'atlantic_ghost_crab') return false;
    const crab = c.s.id !== 'raccoon';
    const t = w.all.find((n) => n.id === 'turtle_nest' && !n.dug && !n.hatched && n.t > 12 && away(c, n) < (crab ? 3 : 14) && !((c.known?.get(n) ?? -1) > w.time));
    if (!t || (crab && this.cage(t)) || !w.rnd.chance(0.12)) return false;
    c.known ??= new Map();
    c.known.set(t, w.time + 60);
    return w.react.begin(c, t, dig);
  }

  update(dt, hour) {
    const { w } = this;
    const night = hour > 20.2 || hour < 5;
    w.all.forEach((t) => { if (t.id === 'turtle_nest' && !t.dug && !t.hatched && t.t > WAITS && night) this.hatch(t); });
    if (!this.young.length) return;
    this.young = this.young.filter((c) => c.alive);
    if (hour > 6.3 && hour < 19) this.sunrise();
    if (!this.young.length) this.sum();
  }

  hatch(t) {
    const { w } = this;
    t.hatched = true; t.s = 0;
    const { head } = w.life.herd.kinds[TURTLE];
    for (let i = 0; i < YOUNG; i += 1) {
      const [a, r] = [w.rnd() * 6.28, w.rnd() * 0.25];
      const c = w.life.add(this.kind, t.x + Math.sin(a) * r, t.z + Math.cos(a) * r, { keep: true, kin: t, size: (LONG / head.size[2]) * w.rnd.range(0.92, 1.08), tone: 0.5, yaw: w.rnd() * 6.28, waits: 1 + i * 0.9 + w.rnd() * 2, pull: w.rnd() });
      this.young.push(c);
    }
    this.score = { t, sea: 0, lost: 0 };
    w.count('nests', TURTLE);
    w.tell('hatch', t, this.young[0], 'The sand moves! Baby turtles climb out and look for the brightest horizon, the sea.');
  }

  /** The lamp that leads this one astray, if any. Amber light bothers only a few, and only close by. */
  lamp(c) {
    let best = null;
    let far = 1e9;
    this.w.all.forEach((t) => { const d = away(c, t); if (d < (REACH[t.id] ?? 0) && d < far && (t.id === 'white_light' || c.pull < 0.1)) { best = t; far = d; } });
    return best;
  }

  crawl(c, dt) {
    const { w } = this;
    const { life } = w;
    c.waits -= dt;
    const { h } = c;
    c.h = w.land.height(c.x, c.z);
    if (c.waits > 0) { c.y = c.h - 0.03; c.v = 0; return; }
    const lamp = h > -0.05 ? this.lamp(c) : null;
    if (lamp && !this.score.led) { this.score.led = true; w.tell('astray', lamp, c, `The ${lamp.name} looks brighter than the sea, and the hatchlings crawl the wrong way. Take it away to help them.`); }
    if (c.astray && !lamp) { c.astray = false; this.score.back = true; }
    if (lamp) c.astray = true;
    const d = lamp ? away(c, lamp) : 9;
    const wish = lamp ? Math.atan2(lamp.x - c.x, lamp.z - c.z) + (d < 0.9 ? 1.45 : 0) : Math.PI / 2; // round and round below the lamp; the sea is in the east
    c.yaw = turnTo(c.yaw, wish + 0.5 * Math.sin(w.time * 0.7 + c.seed), 1.6 * dt);
    const swims = c.h < -0.04;
    c.v = damp(c.v, swims ? 0.6 : 0.34 + 0.1 * Math.sin(w.time * 3 + c.seed), 4, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.y = swims ? damp(c.y, Math.max(c.h + 0.02, life.sea(c.x, c.z) - 0.04), 4, dt) : c.h;
    life.lean(c, dt);
    life.play(c, !swims && life.has(c, 'crawl') ? 'crawl' : 'move');
    life.advance(c, (dt / life.length(c, c.clip)) * 3);
    if (c.h < -1) { this.gone(c); this.score.sea += 1; w.count('young', TURTLE); }
  }

  gone(c) { c.alive = false; const i = this.w.life.all.indexOf(c); if (i >= 0) this.w.life.all.splice(i, 1); }

  /** Whoever is still on land when the sun comes up dries out or is eaten. */
  sunrise() { this.young.forEach((c) => { this.gone(c); if (c.h > -0.05) { this.score.lost += 1; this.w.count('hurt', TURTLE); } else { this.score.sea += 1; this.w.count('young', TURTLE); } }); this.young = []; }

  sum() {
    const { w, score } = this;
    if (!score) return;
    const { t, sea, lost } = score;
    this.score = null;
    if (lost) w.tell('hurt', t, null, `${sea} hatchlings of this nest reached the sea. ${lost} followed the light and did not live to see the morning.`);
    else w.tell('saved', t, null, `All ${sea} hatchlings reached the sea.${score.back ? ' Without the light they found the way.' : ''} About one in a thousand grows up.`);
  }

  close() { this.young.forEach((c) => this.gone(c)); this.young = []; }
}

/** How much a lamp shows: only when it is dark. */
export const dusk = (day) => smooth(0.9, 0.4, day);
