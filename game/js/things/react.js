// How animals that happen to pass react to a thing. Nothing calls them from afar but food, and what they take for food. Each reaction is a small play: look, come closer, do something, go on.
import { clamp, damp, turnTo } from '../util.js';
import { an, called, hides, led, plan, the } from './who.js';

export const NEAR = 4; // metres: beyond this no strange thing changes what an animal does
const LAND = ['idle', 'go', 'graze'];
const awake = ([from, to], hour) => (from < to ? hour >= from && hour <= to : hour >= from || hour <= to);
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

// ---- the steps of a play; every yield is one moment and gives its length ----
/* eslint-disable no-param-reassign */
export function* wait(s) { for (let t = s; t > 0;) t -= yield; }

/** Stands still and turns to it. */
export function* look(c, t, s) {
  c.state = 'idle'; c.goal = null;
  for (let left = s; left > 0;) { const dt = yield; left -= dt; c.yaw = turnTo(c.yaw, towards(c, t), 2 * dt); }
}

/** Walks up slowly until the nose is there. Gives up after a while. */
export function* near(w, c, t, reach = 0, pace = 0.6) {
  const { s } = c;
  const long = w.long(c);
  c.state = 'go';
  c.pace = (w.life.swims(c) ? s.swim ?? s.walk : s.walk) * pace;
  const past = 0.15 + s.far * 0.004; // life.js stops this far from a goal, too far for a small beak: the goal lies behind the thing
  for (let left = 6 + away(c, t) / c.pace; left > 0;) {
    const a = towards(c, t);
    c.goal = { x: t.x + Math.sin(a) * past, z: t.z + Math.cos(a) * past }; c.state = 'go'; c.t = 9;
    left -= yield;
    if (away(c, t) < (t.k?.r ?? 0) + long * 0.45 + 0.08 + reach) { c.pace = undefined; c.goal = null; c.state = 'idle'; c.v *= 0.3; return true; }
  }
  c.pace = undefined;
  return false;
}

/** Dips the head, with the movement for eating if the animal has one. */
export function* dip(w, c, s) {
  const eats = w.life.has(c, 'eat');
  if (eats) { c.state = 'graze'; w.life.play(c, 'eat', 0); }
  for (let t = 0; t < s;) { t += yield; c.t = 9; if (!eats) c.pitch = 0.3 * Math.sin(Math.PI * clamp(t / s)); }
  c.state = 'idle';
}

/** A short step back. */
function* back(c, far = 0.3) { for (let t = 0; t < 0.45;) { const dt = yield; t += dt; c.x -= Math.sin(c.yaw) * (far / 0.45) * dt; c.z -= Math.cos(c.yaw) * (far / 0.45) * dt; } }

/** Holds still at one spot, whatever the ground does. */
function* hold(c, s, x, y, z, more = {}) { for (let t = 0; t < s;) { t += yield; Object.assign(c, { x, z, v: 0, goal: null, state: 'idle', t: 9 }, more); if (y !== null) c.y = y; } }

const ACTS = {
  * sniff(w, c, t) {
    yield* look(c, t, 0.9);
    if (!(yield* near(w, c, t))) return;
    yield* dip(w, c, 1.6);
    yield* back(c);
    yield* look(c, t, 0.7);
    if (w.rnd.chance(0.5)) { yield* near(w, c, t); yield* dip(w, c, 1.3); }
    w.tell('sniff', t, c, `${the(c)} ${c.s.kind === 'fish' ? 'takes a close look at' : 'sniffs at'} the ${t.name} and goes on.`);
  },

  * peck(w, c, t) {
    yield* look(c, t, 0.7);
    if (!(yield* near(w, c, t))) return;
    for (let i = 0; i < 3; i += 1) { yield* dip(w, c, 0.7); yield* look(c, t, 0.4); }
    w.tell('peck', t, c, `${the(c)} pecks at the ${t.name}. It is not food.`);
  },

  /** Deer do not trust what was not there yesterday. */
  * stare(w, c, t) {
    yield* look(c, t, 1.8);
    yield* back(c, 0.45);
    yield* look(c, t, 1.2);
    w.tell('look', t, c, `${the(c)} stops and stares at the ${t.name}. Then it walks around it.`);
  },

  /** Pushes a ball along, runs after it and pushes again. */
  * play(w, c, t) {
    yield* look(c, t, 0.6);
    const n = 3 + Math.floor(w.rnd() * 4);
    for (let i = 0; i < n; i += 1) {
      if (!(yield* near(w, c, t, 0.12, i ? 1.7 : 1))) break;
      const [a, v] = [towards(c, t) + w.rnd.range(-0.5, 0.5), w.rnd.range(1.1, 2)];
      t.vx = Math.sin(a) * v; t.vz = Math.cos(a) * v;
      if (i === 1) w.tell('play', t, c, `${the(c)} has found a toy and pushes the ball around.`);
      yield* look(c, t, 0.5);
    }
  },

  * open(w, c, t) {
    yield* look(c, t, 0.8);
    if (!(yield* near(w, c, t))) return;
    yield* dip(w, c, t.open ? 1 : 3);
    const first = !t.open;
    if (first) { t.open = true; w.stale = true; }
    yield* dip(w, c, first ? 5 : 1.5);
    if (first) { c.food = 1; w.tell('eat', t, c, `${the(c)} opens the cooler and eats the lunch. Now it will look for food where people are.`); } else w.tell('sniff', t, c, `${the(c)} checks the cooler again. It is empty now.`);
  },

  /** A crane at its own mirror image: the rival never gives up. */
  * fight(w, c, t) {
    yield* look(c, t, 1);
    const n = 4 + Math.floor(w.rnd() * 5);
    for (let i = 0; i < n; i += 1) {
      if (!(yield* near(w, c, t, 0.1, 1.2))) return;
      if (w.life.has(c, 'strike')) { c.state = 'graze'; w.life.play(c, 'strike', 0, true); yield* wait(w.life.length(c, 'strike') * 0.8); c.state = 'idle'; } else yield* dip(w, c, 0.6);
      if (i === 1) w.tell('fight', t, c, `${the(c)} attacks the bird in the mirror. It takes its own picture for a rival.`);
      yield* back(c, 0.35);
      yield* look(c, t, w.rnd.range(0.3, 1.2));
    }
  },

  /** As beside a log: side by side, and no hurry. */
  * beside(w, c, t) {
    const side = towards(t, c);
    const gap = t.k.r + 0.12 + (w.life.herd.kinds[c.s.id]?.head.size[0] ?? 0.4) * c.size * 0.4;
    const at = { x: t.x + Math.sin(side) * gap, z: t.z + Math.cos(side) * gap };
    if (!(yield* near(w, c, { ...at, k: { r: -w.long(c) * 0.3 } }))) return;
    const lie = side + Math.PI / 2;
    for (let s = 0; s < 2.5;) { const dt = yield; s += dt; c.yaw = turnTo(c.yaw, lie, 0.9 * dt); c.x = damp(c.x, at.x, 1.4, dt); c.z = damp(c.z, at.z, 1.4, dt); }
    w.tell('rest', t, c, `${the(c)} lies down beside the ${t.name} as if it were a log.`);
    yield* wait(w.rnd.range(20, 55));
  },

  /** Sits below or inside it, where it is cool and damp. */
  * under(w, c, t) {
    yield* look(c, t, 0.6);
    if (!(yield* near(w, c, t))) return;
    for (let s = 0; s < 1;) { const dt = yield; s += dt; c.x = damp(c.x, t.x, 4, dt); c.z = damp(c.z, t.z, 4, dt); }
    w.tell('hide', t, c, `${the(c)} has found a dark, damp hiding place: the ${t.name}.`);
    yield* hold(c, w.rnd.range(30, 70), t.x, null, t.z);
  },

  /** Up the side, a while in the sun, and down again. */
  * climb(w, c, t) {
    yield* look(c, t, 0.5);
    if (!(yield* near(w, c, t))) return;
    const a = towards(t, c);
    const [x, z] = [t.x + Math.sin(a) * t.k.r * 0.9, t.z + Math.cos(a) * t.k.r * 0.9];
    const top = t.k.top * w.rnd.range(0.5, 0.8);
    let y = 0;
    const climb = function* climb(to, s) { const from = y; for (let u = 0; u < 1;) { const dt = yield; u += dt / s; y = from + (to - from) * clamp(u); Object.assign(c, { x, z, y: t.y + y, yaw: a + Math.PI, pitch: -1.3, v: 0, goal: null, state: 'idle', t: 9 }); } };
    yield* climb(top, 1 + top * 1.5);
    w.tell('climb', t, c, `${the(c)} climbs the ${t.name} to look around.`);
    yield* climb(top, w.rnd.range(9, 22));
    yield* climb(0, 1 + top);
  },

  /** Small fish stay close to anything that gives cover. */
  * shelter(w, c, t) {
    const n = 5 + Math.floor(w.rnd() * 9);
    c.pace = c.s.walk * 0.7;
    for (let i = 0; i < n; i += 1) {
      const [a, r] = [w.rnd() * 6.28, (t.k.r || 0.2) + w.rnd() * 0.5];
      c.goal = { x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r }; c.state = 'go'; c.t = 9;
      if (i === 2 && !t.told) { t.told = true; w.tell('hide', t, c, `Small fish have moved in: ${an(c.s.id)} hides at the ${t.name}.`); }
      yield* wait(w.rnd.range(1.5, 4));
    }
  },

  * swallow(w, c, t) {
    if (!(yield* near(w, c, t, 0.1, 1)) || !w.all.includes(t)) return;
    yield* dip(w, c, 1.4);
    w.count('hurt', c.s.id);
    w.tell('hurt', t, c, `${the(c)} took the ${t.name} for a jellyfish and swallowed it. Plastic fills a turtle's stomach, and it can starve.`);
    w.remove(t);
  },

  /** Caught: it stays until somebody takes the thing away. */
  * tangle(w, c, t) {
    if (!(yield* near(w, c, t)) || t.held.length) return;
    t.held.push(c); c.snag = t;
    w.count('caught', c.s.id);
    w.tell('caught', t, c, `${the(c)} is caught in old fishing line. Take the line away to free it.`);
    const { x, z, yaw } = c;
    for (let u = 0; ; u += yield) { const pull = Math.max(0, Math.sin(u * 0.9)) ** 3; Object.assign(c, { x: x + Math.sin(u * 13) * 0.02 * pull, z: z + Math.cos(u * 11) * 0.02 * pull, yaw: yaw + 0.35 * Math.sin(u * 5) * pull, bend: 0.3 * Math.sin(u * 7) * pull, v: 0, goal: null, state: 'idle', t: 9 }); }
  },

  * enter(w, c, t) {
    if (!(yield* near(w, c, t)) || t.held.length >= 4) return;
    t.held.push(c); c.snag = t;
    w.count('caught', c.s.id);
    w.tell('caught', t, c, `The lost trap has caught ${an(c.s.id)}. It cannot get out again.`);
    let turn = c.yaw;
    for (;;) { const dt = yield; turn += 0.4 * dt; Object.assign(c, { x: t.x + Math.sin(turn) * 0.1, z: t.z + Math.cos(turn) * 0.1, y: c.s.kind === 'fish' ? t.y + 0.25 : t.y + 0.02, yaw: turn + 1.57, v: 0, goal: null, state: 'idle', t: 9 }); }
  },

  * eat(w, c, t) {
    if (c.s.wings && away(c, t) > 7) { c.goal = { x: t.x, z: t.z }; w.life.takeOff(c); return; } // it lands close by and walks the rest
    if (!(yield* near(w, c, t, 0.05, 1.1))) return;
    let first = true;
    while (t.left > 0 && w.all.includes(t) && c.food < 0.95) {
      yield* dip(w, c, Math.max(1.6, w.life.length(c, 'eat')));
      t.left -= 1; c.food = Math.min(1, c.food + 0.34);
      if (first) { first = false; w.fed(t, c); }
    }
    if (t.left <= 0) w.remove(t);
  },

  /** Runs for cover and stays there until the hunter has lost interest. */
  * hide(w, c, t) {
    const { life } = w;
    for (let left = 7; ;) {
      c.goal = { x: t.x, z: t.z }; c.state = 'flee'; c.t = 1;
      left -= yield;
      if (away(c, t) < t.k.r + 0.4) break;
      if (left <= 0) return;
    }
    const after = life.all.filter((h) => h.prey === c);
    after.forEach((h) => { h.prey = null; h.state = 'idle'; h.t = 3; });
    c.tucked = true;
    c.air = !c.s.wings; // out of reach for hunters
    if (after.length) { w.count('helped', c.s.id); w.tell('saved', t, c, `${the(c)} hides in the ${t.name}, and the ${called(after[0].s.id)} gives up.`); }
    const [a, r] = [w.rnd() * 6.28, t.k.r * 0.4];
    yield* hold(c, w.rnd.range(8, 15), t.x + Math.sin(a) * r, c.s.kind === 'fish' ? null : t.y, t.z + Math.cos(a) * r);
  },
};

export default class React {
  constructor(w) { this.w = w; this.busy = new Map(); }

  /** Free to look at something new: no hunger, no danger, no sleep. */
  calm(c) {
    const { s } = c;
    return LAND.includes(c.state) && ['walk', 'bird', 'fish'].includes(s.kind) && !led(c) && !c.air && !c.den && !c.perch && !c.mate && !c.follow && !c.prey && !(c.leap > 0) && (!s.day || awake(s.day, this.w.life.hour));
  }

  /** Asked by life.think. True: this animal is busy with a thing. */
  think(c, player) {
    const { w } = this;
    if (c.tucked || c.snag) return true;
    if (this.busy.has(c)) { // a hunter comes first
      if (c.state === 'flee' || !w.life.scared(c, player)) return true;
      this.end(c);
      return false;
    }
    if (led(c)) return false;
    if (c.state === 'flee' && !c.air) return this.cover(c);
    if (!this.calm(c)) return false;
    return this.lure(c) || this.meet(c);
  }

  begin(c, t, act) {
    const { w } = this;
    const play = typeof act === 'function' ? act(w, c, t) : ACTS[act](w, c, t);
    this.busy.set(c, { t, play, hides: act === 'hide' });
    c.goal = null;
    play.next();
    return true;
  }

  /** Food in reach of the nose or the eye of a hungry one. Who was fed before comes from further off. */
  lure(c) {
    const { w } = this;
    if (c.food > 0.8) return false;
    const t = w.all.find((f) => f.left > 0 && !(c.safe && f.k.bad) && away(c, f) < (f.k.food[c.s.id] ?? 0) * (c.meals && f.k.bad ? 2 : 1) && this.reaches(c, f));
    return Boolean(t) && w.rnd.chance(0.3) && this.begin(c, t, 'eat');
  }

  reaches({ s }, t) { const h = this.w.land.height(t.x, t.z); return h >= s.zone[0] - 0.05 && h <= s.zone[1] + 0.05; }

  /** Something strange right beside the way. Who is protected comes to no harm by it. Most of those who have seen it once never care again. */
  meet(c) {
    const { w } = this;
    const { time } = w;
    const reach = 1.2 + w.long(c) * 2.5;
    for (let i = 0; i < w.all.length; i += 1) {
      const t = w.all[i];
      if (t.k.nature && !(c.safe && t.k.bad) && away(c, t) < Math.min(NEAR, reach + t.k.r) && !((c.known?.get(t) ?? -1) > time)) {
        const p = plan(c.s, t.k, c.h, t.t > 40);
        c.known ??= new Map();
        c.known.set(t, time + (p?.[0] !== 'fight' && w.rnd.chance(0.7) ? 1e9 : w.rnd.range(45, 100)));
        if (p && this.reaches(c, t) && w.rnd.chance(p[1])) return this.begin(c, t, p[0]);
      }
    }
    return false;
  }

  /** Somebody small runs for its life, and there is a pile of brush or a reef close by. */
  cover(c) {
    const { w } = this;
    const wet = c.s.kind === 'fish';
    const t = w.all.find((r) => r.k.refuge && away(c, r) < (wet ? 7 : 12) && this.reaches(c, r) && hides(c.s, wet));
    return Boolean(t) && this.begin(c, t, 'hide');
  }

  /** Whether somebody is busy with this thing. */
  has(t) { return [...this.busy.values()].some((b) => b.t === t); }

  /** Every frame, after the animals have moved. */
  step(dt) {
    const { w } = this;
    this.busy.forEach((b, c) => {
      const lost = !c.alive || !w.life.all.includes(c) || !w.all.includes(b.t) || led(c) || c.state === 'strike' || (c.state === 'flee' && !b.hides);
      if (lost || b.play.next(dt).done) this.end(c, !lost);
    });
  }

  /** Back to its own life. calm: it goes on its way, away from the thing. */
  end(c, calm = false) {
    const { w } = this;
    const { t } = this.busy.get(c);
    this.busy.delete(c);
    Object.assign(c, { pace: undefined, snag: null, tucked: false });
    if (!c.s.wings) c.air = false;
    if (!calm || c.state === 'fly') return;
    const a = towards(t, c) + w.rnd.range(-1, 1);
    const far = 2 + Math.min(5, w.long(c) * 2);
    const at = { x: c.x + Math.sin(a) * far, z: c.z + Math.cos(a) * far };
    const h = w.land.height(at.x, at.z);
    const free = h >= c.s.zone[0] && h <= c.s.zone[1];
    Object.assign(c, { state: free ? 'go' : 'idle', goal: free ? at : null, t: free ? 8 : 2 });
  }

  close() { [...this.busy.keys()].forEach((c) => this.end(c)); }
}
