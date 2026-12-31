// The living world: every animal round the player looks out for danger, gets hungry, hunts, grazes, sleeps and breeds.
import * as THREE from 'three';
import Crowd from './crowd.js';
import Hunt from './hunt.js';
import { CHUNK, HALF } from './land.js';
import { weathers } from './moods.js';
import { FLOWERS, SPECIES } from './species.js';
import Swarms, { dance } from './swarms.js';
import { around, clamp, damp, lerp, random, smooth, TAU, turnTo } from './util.js';
import { seaHeight } from './water.js';

const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const quat = new THREE.Quaternion();
const point = new THREE.Vector3();
const awake = ([from, to], hour) => (from < to ? hour >= from && hour <= to : hour >= from || hour <= to);

export default class Life {
  constructor(view, place, fauna, seed = 1) {
    Object.assign(this, { view, place, land: view.land, flora: view.flora, herd: view.herd });
    this.rnd = random(seed * 7 + place.seed);
    this.all = [];
    this.fauna = Object.entries(fauna).map(([id, count]) => ({ id, count: SPECIES[id]?.seldom && !this.rnd.chance(SPECIES[id].seldom) ? 0 : count, plenty: 1 }));
    this.byId = Object.fromEntries(this.fauna.map((f) => [f.id, f]));
    this.fears = {}; // who each animal runs from
    Object.values(SPECIES).forEach((s) => [...s.eats, ...(s.scares ?? [])].forEach((id) => { (this.fears[id] ??= new Set()).add(s.id); }));
    this.alarm = null; // {x, z, r, t}: people or thunder nearby
    this.spill = null;
    this.on = () => {}; // what happened, for sounds and splashes
    this.stats = { eaten: 0, born: 0 };
    this.meals = {}; // how often each kind fed another
    this.hour = 8;
    this.empty = new Map(); // flowers the player drank from and leaves it ate, and when they are full again
    this.full = (f) => !(this.empty.get(f.key) > this.time);
    this.swarms = dance(place) ? new Swarms(this, seed) : null;
    this.crowd = new Crowd(this, place, seed, view.quality?.crowd); // schools, flocks and insects by the hundred
    this.hunt = new Hunt(this); // who comes for the player
    this.tide = null; // tide.js, for an animal that lives by it
    this.land.sink(0);
  }

  // ---- who is here ----
  /** Keeps the right number of every kind round the player, coming in beyond what the eye can see. */
  stock(player, fresh = false) {
    const { rnd } = this;
    if (fresh) this.crowd.begin(player);
    this.crowd.keep(player);
    this.fauna.forEach((f) => {
      const s = SPECIES[f.id];
      if (!s) return;
      const near = player.near[f.id] ?? player.near[s.kind === 'soar' ? 'soar' : 'all'];
      const far = s.far * (s.far > 60 ? Math.max(near, 0.75) : near);
      let n = 0;
      for (let i = this.all.length - 1; i >= 0; i -= 1) {
        const c = this.all[i];
        if (c.s === s && !c.keep && !c.many) {
          if (!c.own && Math.hypot(c.x - player.x, c.z - player.z) > far * 1.5) this.all.splice(i, 1); else n += 1; // own: a visitor follows it, protects it or was it
        }
      }
      if (s.day && s.kind === 'flit' && !awake(s.day, this.hour)) return;
      if (s.way?.away?.(this, player, s)) return; // bats by day
      const want = Math.round(f.count * clamp(f.plenty, 0.25, 1.3));
      let guard = 0;
      while (n < want && guard < 4) { guard += 1; n += this.arrive(s, player, fresh ? Math.max(2.5, far * 0.12) : far * 0.72, far, Math.min(s.group, want - n)); }
    });
    if (this.tide && !fresh) this.all = this.all.filter((c) => this.follows(c, player));
    if (!fresh && rnd() < 0.3) this.fauna.forEach((f) => { f.plenty = Math.min(1.1, f.plenty + 0.006); }); // eslint-disable-line no-param-reassign
  }

  /** The tide has left a fish on the mud, or put a rail into deep water: it goes where it can live. False: it has gone, unseen. */
  follows(c, player) {
    const { s } = c;
    const [lo, hi] = s.zone;
    if (c.air || c.keep || c.own) return true;
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (s.kind === 'fish' && c.h > -0.05 && d > 2) return false; // no water is left to hide in
    if (s.digs && c.h < -0.02) return false; // it sits in its hole under the water
    if (c.many || c.hunts || s.digs || s.kind === 'soar' || s.kind === 'flit' || s.kind === 'hawk' || c.spot || (c.h >= lo - 0.02 && c.h <= hi + 0.02)) return true;
    if (c.lost && this.time < c.lost) return true;
    c.lost = this.time + 5;
    const at = this.land.find(this.rnd, c.x, c.z, 0.3, 25, (h) => h >= lo && h <= hi, 40);
    if (!at) return d < 12;
    Object.assign(c, { goal: at, t: 14, state: 'go' });
    if (s.wings) this.takeOff(c);
    return true;
  }

  /** Pond animals stay behind the dunes, beach animals in front of them. */
  belongs(id, x, z) {
    if (this.tide && SPECIES[id].digs && this.land.height(x, z) < 0) return false;
    const { dune, marsh, beach, homes, pool } = this.place;
    if (homes) { // corals, seagrass or sand
      if (homes.coral.includes(id)) return this.land.matAt(x, z) > 0.45;
      if (homes.weed.includes(id)) return this.land.coverAt(x, z, 0) > 0.4;
      return !homes.sand.includes(id) || this.land.coverAt(x, z, 2) > 0.6;
    }
    if (pool && x < dune) { // a dike with a road on it keeps the sea out of the pool
      const [px, pz] = [this.land.fold(x, true), this.land.fold(z)].map((v) => v - HALF);
      const { road } = this.place;
      const k = road.findIndex(([a], i) => i > 0 && (a > px || i === road.length - 1));
      const [[ax, az], [bx, bz]] = [road[k - 1], road[k]];
      if ((pz > az + ((bz - az) * (px - ax)) / (bx - ax) ? pool.salt : pool.fresh).includes(id)) return false;
    }
    return dune === undefined || (x < dune ? !beach.includes(id) : !marsh.includes(id));
  }

  /** The heights where an animal can be, or likes to be. Whoever digs keeps to the same ground, wherever the tide stands. */
  range(s, want = s.zone) { return s.digs ? want.map((h) => h - this.land.tide) : want; }

  arrive(s, player, from, to, group) {
    const { rnd, land } = this;
    const [lo, hi] = this.range(s, s.like);
    const [low, top] = this.range(s);
    const spot = s.kind === 'soar' || (s.wings && this.place.open) ? { x: player.x + rnd.range(-to, to), z: player.z + rnd.range(-to, to), h: 0 } : land.find(rnd, player.x, player.z, from, to, (h, x, z) => h >= lo && h <= hi && this.belongs(s.id, x, z), 30)
      ?? (s.kind === 'fish' ? land.find(rnd, player.x, player.z, from, to, (h, x, z) => h >= s.zone[0] && h <= s.zone[1] && this.belongs(s.id, x, z), 12) : null); // no shallows near: deep water will do
    if (!spot) return 0;
    let lead = null;
    let n = 0;
    for (let i = 0; i < group; i += 1) {
      const at = i ? land.find(rnd, spot.x, spot.z, 0.2, 0.6 + s.far * 0.05 * Math.sqrt(group), (h) => (h >= low && h <= top) || (s.wings && this.place.open), 10) : spot;
      if (at) { const c = this.add(s, at.x, at.z); c.lead = lead; lead ??= c; n += 1; }
    }
    return n;
  }

  add(s, x, z, more = {}) {
    const { rnd, land } = this;
    const c = { s, x, z, y: 0, h: land.height(x, z), yaw: rnd() * TAU, pitch: 0, roll: 0, bend: 0, v: 0, vy: 0, size: rnd.range(...s.size), state: 'idle', t: rnd() * 4, brain: rnd() * 0.5, food: rnd.range(0.3, 1), clip: 'idle', phase: rnd(), old: null, oldPhase: 0, mix: 0, tone: rnd.range(0.92, 1.08), glow: 0, flash: 0, air: false, alive: true, seed: rnd() * 100, goal: null, prey: null, ...more };
    c.y = this.level(c);
    if (s.kind === 'soar') { c.alt = rnd.range(...s.alt); c.y = c.alt; c.air = true; c.centre = { x: x + rnd.range(-20, 20), z: z + rnd.range(-20, 20) }; c.round = rnd() * TAU; c.wide = rnd.range(14, 34); c.spin = rnd() < 0.5 ? 1 : -1; }
    if (s.wings && this.place.open) { c.air = true; this.takeOff(c); c.y = c.alt; } // nowhere to land: always on the wing
    if (s.kind === 'hawk') Object.assign(c, this.twig(x, z), { food: rnd.range(0.5, 1), v: 0 });
    if (s.kind === 'flit') { c.air = true; c.y = Math.max(c.h, 0) + rnd.range(0.2, 1); }
    s.way?.begin?.(this, c);
    this.all.push(c);
    return c;
  }

  /** A high twig near a spot, or the tip of a tall weed where no tree stands: c.home is where the bird returns to. */
  twig(x, z) {
    // a tree, or where there are none a cattail or sea oats, or else the ground
    const t = this.flora.perch(this.rnd, x, z, 40) ?? this.tops(x, z, 40, (k) => k.tip[1] > 1.2)[0] ?? { x, z, y: Math.max(this.land.height(x, z), 0) };
    return { x: t.x, y: t.y, z: t.z, home: t };
  }

  /** The height an animal rests at: on the ground, at the surface, or half way down the water. */
  level(c) {
    const { s, h } = c;
    const top = this.view.place.water.waves ? seaHeight(c.x, c.z, -h) : 0;
    const { head } = this.herd.kinds[s.id] ?? {};
    const tall = (head ? head.high - head.low : 0.1) * c.size;
    if (s.kind === 'fish') { const up = top - (s.top ? 0.05 : 0.12) - tall * 0.6; const down = h + tall * 0.6 + 0.02; return Math.max(down, lerp(up, down, c.deep ?? (s.top ? 0.12 : s.bed ? 0.94 : this.climate?.gasps ? 0.03 : 0.35 + 0.3 * Math.sin(c.seed + this.time * 0.13)))); } // eslint-disable-line no-nested-ternary
    if (s.wet && h < -this.wade(c)) return c.under ? Math.max(h + 0.04, -0.5 - tall) : top - this.draught(c, tall);
    return h;
  }

  wade(c) { return (/alligator|crocodile/.test(c.s.id) ? 0.30 : c.s.id === 'anhinga' || c.s.id === 'purple_gallinule' ? 0.1 : 0.11) * c.size; } // eslint-disable-line no-nested-ternary

  draught(c, tall) { return tall * (c.s.afloat ? 0.38 : 0.66); }

  swims(c) { return c.s.wet && c.h < -this.wade(c) - 0.02; }

  // ---- thinking ----
  scared(c, player) {
    const { s } = c;
    const thing = this.things?.scare(c) ?? this.fire?.(c); // a boat, a fire or a helper of the caretaker, or the planned fire of the place
    if (thing) return thing;
    if (this.alarm && !s.fearless) { const a = this.alarm; if (Math.hypot(c.x - a.x, c.z - a.z) < a.r) return a; }
    // people on the boardwalk are kept at a distance, but animals there are used to them
    if (this.people && !s.fearless && s.sight > 4) { const p = this.people.find((w) => Math.hypot(c.x - w.x, c.z - w.z) < s.sight * 0.3); if (p) return p; }
    const fears = this.fears[c.young ? `${s.id}_young` : s.id];
    if (!fears) return null;
    if (fears.has(player.id) && player.alive && !c.keep) {
      const d = Math.hypot(c.x - player.x, c.z - player.z, (c.y - player.y) * 0.7);
      if (d < s.sight * player.seen + 0.15) return player;
    }
    for (let i = 0; i < this.all.length; i += 1) {
      const p = this.all[i];
      if (p !== c && fears.has(p.s.id) && !p.young && p.state !== 'sleep') {
        const d = Math.hypot(c.x - p.x, c.z - p.z, (c.y - p.y) * 0.5);
        if (d < s.sight * (p.prey === c ? 0.62 : p.state === 'hunt' ? 0.4 : 0.16)) return p; // eslint-disable-line no-nested-ternary
      }
    }
    return null;
  }

  think(c, player) {
    const { rnd } = this;
    const { s } = c;
    if (c.state === 'strike' || c.hunts || c.drive) return; // hunt.js leads the one that is after the player, drive.js the one that a visitor leads
    if (this.things?.think(c, player)) return; // busy with something that a caretaker put there
    if (s.kind === 'hawk' && !s.way) { this.watch(c, player); return; }
    if (s.way?.think?.(this, c, player)) return;
    const danger = this.scared(c, player);
    if (danger) { this.flee(c, danger); return; }
    if (c.state === 'flee' && c.t > 0) return;
    if (c.follow) { this.follow(c); return; }
    if (c.mate) { if (c.t <= 0) { c.state = 'idle'; c.t = rnd.range(3, 6); } return; }
    if ((c.state === 'eat' || c.state === 'graze') && c.t > 0) return;
    if (s.kind === 'soar') return;
    const up = !s.day || awake(s.day, this.hour);
    if (!up) { if (c.state !== 'sleep' && !c.air) { c.state = 'sleep'; c.goal = null; this.play(c, 'idle'); } if (c.air && s.kind === 'bird' && !c.goal) this.settle(c); return; }
    if (c.state === 'sleep') { c.state = 'idle'; c.t = rnd.range(0, 4); }
    c.food = Math.max(0, c.food - 0.0016);
    if (c.state === 'hunt') { this.chase(c, player); return; }
    if (c.food < 0.62 && s.eats.size && !c.air) { const prey = this.seek(c, player); if (prey?.hurt && !s.way && !player.hero?.alone) { this.hunt.take(c, 'stalk', player); return; } if (prey) { c.state = 'hunt'; c.prey = prey; c.t = rnd.range(7, 14); c.aims = this.time + (prey.hurt ? 1.3 : 0); return; } }
    if (c.t > 0) return;
    if (this.climate && weathers(this, c)) return; // too hot, too cold or too dry: moods.js
    this.choose(c);
  }

  /** Nothing pressing: rest, eat plants, move on, or follow the group. */
  choose(c) {
    const { rnd, land } = this;
    const { s } = c;
    const roll = rnd();
    if (c.lead && !c.lead.alive) c.lead = null;
    const { lead } = c;
    const [lo, hi] = this.range(s, s.like);
    const [low, top] = this.range(s);
    if (s.kind === 'flit') { c.goal = this.flower(c); c.state = 'go'; c.t = 6; return; }
    if (lead && Math.hypot(lead.x - c.x, lead.z - c.z) > 1.4 + s.far * 0.05) {
      const g = lead.goal ?? lead;
      const r = 0.5 + s.far * 0.025;
      c.goal = land.find(rnd, g.x, g.z, 0.1, r, (h) => h >= low && h <= top, 8);
      if (c.goal && s.wings && Math.hypot(lead.x - c.x, lead.z - c.z) > 14) { this.takeOff(c); return; }
      c.state = 'go'; c.t = 8; return;
    }
    if (s.wings && roll < 0.05 + 0.12 * (s.flyer ?? 0) && !lead) { c.goal = land.find(rnd, c.x, c.z, 18, s.far * 0.8, (h) => h >= lo && h <= hi); if (c.goal) { this.takeOff(c); return; } }
    if (s.grazes && roll < 0.5) { c.state = 'graze'; this.play(c, 'eat'); c.t = this.length(c, 'eat'); c.food = 1; return; }
    if (roll < (s.kind === 'fish' ? 0.15 : 0.55)) { c.state = 'idle'; c.goal = null; c.t = rnd.range(2, 7); return; }
    const far = 2 + s.far * 0.14;
    c.goal = land.find(rnd, c.x, c.z, far * 0.3, far, (h) => h >= lo && h <= hi, 12) ?? land.find(rnd, c.x, c.z, 1, far * 3, (h) => h >= lo && h <= hi, 12);
    c.state = 'go';
    c.t = c.goal ? 12 : 1;
  }

  /** A follower stays loosely behind the one it belongs to. */
  follow(c) {
    const p = c.follow;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    const r = c.gap ?? 1;
    if (c.s.kind === 'flit') { const a = this.time * 2.2; c.goal = { x: p.x + Math.cos(a) * r, y: p.y + 0.06 * Math.sin(a * 1.7), z: p.z + Math.sin(a) * r }; c.state = 'go'; c.t = 1; return; } // two butterflies circle each other
    if (d > r) { const a = c.seed; c.goal = { x: p.x + Math.cos(a) * r * 0.55, z: p.z + Math.sin(a) * r * 0.55 }; c.state = 'go'; c.hurry = clamp(d / r - 1, 0, 1.4); c.t = 1; } else if (c.t <= 0) { c.state = 'idle'; c.goal = null; c.t = 1 + this.rnd() * 2; }
  }

  seek(c, player) {
    const { s } = c;
    let best = null;
    let near = s.kind === 'bird' ? 9 : Math.min(26, 3 + s.sight * 1.1);
    const look = (p, d) => { if (d < near) { near = d; best = p; } };
    if (s.eats.has(player.id) && player.alive && player.grace <= 0) { const d = Math.hypot(player.x - c.x, player.z - c.z); if (d < s.sight * player.seen * 1.1 && this.canReach(c, player)) look(player, d * 0.8); }
    this.all.forEach((p) => { if (p !== c && p.alive && !p.keep && !p.air === !(p.s.kind === 'flit') && s.eats.has(p.young ? `${p.s.id}_young` : p.s.id)) { const d = Math.hypot(p.x - c.x, p.z - c.z); if (d < near && this.canReach(c, p)) look(p, d); } });
    const one = s.kind !== 'bird' || !c.air ? this.crowd.near(c, near, s.eats) : null; // or one of the many
    return one && this.canReach(c, one.m) ? this.crowd.free(one) : best;
  }

  canReach(c, p) {
    const h = p.h ?? this.land.height(p.x, p.z);
    if (p.air && c.s.kind !== 'soar' && p.y > this.land.height(p.x, p.z) + 1.2) return false;
    if (c.s.kind === 'bird' || c.s.kind === 'soar') return p.y > -0.75;
    return h >= c.s.zone[0] - 0.15 && h <= c.s.zone[1] + 0.2;
  }

  /** Closing in on prey: slowly while unseen, then with a rush. */
  chase(c, player) {
    const { prey, s } = c;
    if (!prey?.alive || c.t <= 0 || (prey === player && player.seen < 0.22) || !this.canReach(c, prey)) { c.state = 'idle'; c.prey = null; c.t = 1 + this.rnd() * 2; return; }
    const reach = s.reach * c.size + (prey.reachable ?? prey.size * 0.12);
    const d = Math.hypot(prey.x - c.x, prey.z - c.z);
    c.goal = this.time < c.aims ? null : { x: prey.x, z: prey.z }; // first it fixes its eyes on the player: time to see it, and to move
    if (c.goal && d < reach && Math.abs(prey.y - c.y) < this.tall(c)) this.strike(c, prey);
  }

  /** How far up a hunter can bite: a frog cannot pull a butterfly from the tree tops. */
  tall(c) { return Math.min(1.3, 0.35 + c.s.reach); }

  /** A flycatcher on its twig looks round for insects in the air. */
  watch(c, player) {
    const { s } = c;
    if (c.air || !awake(s.day, this.hour)) return;
    c.food -= 0.004;
    if (c.t > 0 || c.food > 0.8) return;
    let near = s.sight;
    let prey = null;
    const look = (p, far) => { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) * far; if (d < near && !this.tucked(p)) { near = d; prey = p; } };
    if (s.eats.has(player.id) && player.alive && player.grace <= 0) look(player, 0.8 / Math.max(player.seen, 0.2));
    this.all.forEach((p) => { if (p.s.kind === 'flit' && !p.keep && s.eats.has(p.s.id)) look(p, 1); });
    c.t = 1;
    if (!prey) { if (this.rnd() < 0.04) { c.home = this.twig(player.x + this.rnd.range(-20, 20), player.z + this.rnd.range(-20, 20)).home; c.air = true; c.state = 'go'; } return; }
    Object.assign(c, { air: true, state: 'hunt', prey, t: 6, tries: 2, past: false });
    if (prey.warn) prey.warn(c);
  }

  /** An insect that sits still is hard to find. */
  tucked(p) { return p.hurt ? Boolean(p.perch) && p.seen < 0.24 : p.rest > 0; } // only the player can be hurt

  strike(c, prey) {
    const { s } = c;
    c.state = 'strike';
    const clip = this.has(c, s.strike) ? s.strike : 'eat';
    this.play(c, clip, s.bite[0], true);
    c.t = this.length(c, clip) * (s.bite[1] - s.bite[0]);
    c.hit = prey;
    c.goal = null;
    if (prey.warn) prey.warn(c);
  }

  /** The moment the jaws close. */
  bite(c) {
    const { s, hit } = c;
    const p = hit;
    c.hit = null;
    c.state = 'eat';
    c.t = this.has(c, 'eat') ? this.length(c, 'eat') * 0.55 : 1.5;
    if (!p?.alive || p.safe) return;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    const reach = s.reach * c.size * 1.25 + (p.reachable ?? p.size * 0.15);
    if (p.hurt) { const caught = d < reach && Math.abs(p.y - c.y) < this.tall(c); if (caught) p.hurt(c); else this.on('miss', c); c.food = Math.max(c.food, caught ? 0.72 : 0.5); c.prey = null; return; }
    if (d < reach && this.rnd() < 0.62) { this.eaten(p, c); c.food = Math.min(1, c.food + 0.5); this.on('catch', c, p); } else { this.flee(p, c); this.on('miss', c, p); }
    c.prey = null;
  }

  /** One animal becomes another's meal. */
  eaten(p, by) {
    p.alive = false;
    if (p.leaves) { this.empty.set(p.key, this.time + p.again); return; } // plants grow again
    const i = this.all.indexOf(p);
    if (i >= 0) this.all.splice(i, 1);
    const f = this.byId[p.s.id];
    if (f) f.plenty = Math.max(0.3, f.plenty - 0.05);
    this.stats.eaten += 1;
    const key = `${by.s?.id ?? by.id}>${p.s.id}`;
    this.meals[key] = (this.meals[key] ?? 0) + 1;
  }

  flee(c, from) {
    const { s } = c;
    const { rnd } = this;
    if (c.state !== 'flee') this.on('flee', c, from);
    c.state = 'flee';
    c.prey = null;
    c.t = rnd.range(1.6, 3.4) * (s.kind === 'fish' ? 0.6 : 1);
    let a = Math.atan2(c.x - from.x, c.z - from.z) + rnd.range(-0.7, 0.7);
    if (s.wings && !c.air) {
      const g = this.land.find(rnd, c.x + Math.sin(a) * 30, c.z + Math.cos(a) * 30, 0, 26, (h) => h >= s.like[0] && h <= s.like[1]) ?? { x: c.x + Math.sin(a) * 40, z: c.z + Math.cos(a) * 40 };
      c.goal = g;
      this.takeOff(c);
      return;
    }
    if (s.kind === 'soar') { c.centre.x += Math.sin(a) * 30; c.centre.z += Math.cos(a) * 30; return; }
    // frogs, turtles and alligators make for the water
    if (s.wet && c.h > -0.15) { const w = this.land.find(rnd, c.x, c.z, 0.5, 9, (h, x, z) => h < -0.25 && Math.abs(around(a, Math.atan2(x - c.x, z - c.z))) < 1.5, 14); if (w) a = Math.atan2(w.x - c.x, w.z - c.z); }
    if (s.wet) { c.under = true; c.rise = 3 + rnd() * 5; }
    const d = s.run * 3;
    c.goal = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
  }

  takeOff(c) {
    if (!c.air) { c.vy = 2.6; this.on('fly', c); }
    c.air = true;
    c.state = c.state === 'flee' ? 'flee' : 'fly';
    c.t = 30;
    c.alt = Math.max(0, this.land.height(c.x, c.z)) + this.rnd.range(4, 9);
    if (!c.goal) this.settle(c);
  }

  /** Somewhere to land, or a tree for the night. */
  settle(c) {
    const { s } = c;
    c.goal = this.land.find(this.rnd, c.x, c.z, 4, 40, (h) => h >= s.like[0] && h <= s.like[1], 30) ?? { x: c.x + this.rnd.range(-40, 40), z: c.z + this.rnd.range(-40, 40) };
  }

  flower(c) {
    const { rnd, land, flora } = this;
    const { s } = c;
    if (s.over !== 'flowers') {
      const w = s.over === 'water' && this.swarms?.near(c.x, c.z, 9);
      if (w && rnd() < 0.5) return { ...w.flies[Math.floor(rnd() * w.flies.length)], h: c.h }; // off to a cloud of flies
      const g = land.find(rnd, c.x, c.z, 0.5, 6, (h) => (s.over === 'water' ? h < 0.05 : h > -0.3 && h < 1.2), 8) ?? { x: c.x + rnd.range(-3, 3), z: c.z + rnd.range(-3, 3), h: c.h };
      return { ...g, y: Math.max(0, g.h) + rnd.range(...(s.high ?? [0.2, 1])) };
    }
    const chunk = land.chunkAt(Math.floor((c.x + HALF) / CHUNK), Math.floor((c.z + HALF) / CHUNK));
    const list = chunk ? land.chunks[chunk.index] : [];
    for (let i = 0; i < 40 && list.length; i += 1) {
      const p = list[Math.floor(rnd() * list.length)];
      const k = flora.kinds[p.kind];
      const [x, z] = [p.x * chunk.fx + chunk.ox, p.z * chunk.fz + chunk.oz];
      if (FLOWERS.includes(k.id) && Math.hypot(x - c.x, z - c.z) < 14) return { x, z, h: p.y, y: p.y + k.top * p.s * 0.95, bloom: true };
    }
    return { x: c.x + rnd.range(-4, 4), z: c.z + rnd.range(-4, 4), y: Math.max(0, c.h) + rnd.range(0.3, 1.2) };
  }

  /** The flowering plants round a spot, nearest first, each with the height of its blooms. */
  blooms(x, z, far) { return this.tops(x, z, far, (k) => FLOWERS.includes(k.id)); }

  /** The highest points of the plants round a spot, nearest first, with their foot (fx, fz, and h: the ground there). */
  tops(x, z, far, fits) {
    const { land, flora } = this;
    const out = [];
    const cell = (v) => Math.floor((v + HALF) / CHUNK);
    for (let j = cell(z - far); j <= cell(z + far); j += 1) {
      for (let i = cell(x - far); i <= cell(x + far); i += 1) {
        const c = land.chunkAt(i, j);
        if (c) land.chunks[c.index].forEach((p, n) => { const k = flora.kinds[p.kind]; if (!fits(k)) return; const [s, co] = [Math.sin(p.turn), Math.cos(p.turn)]; const [tx, ty, tz] = k.tip; const [fx, fz] = [p.x * c.fx + c.ox, p.z * c.fz + c.oz]; const [px, pz] = [fx + (tx * co + tz * s) * p.s, fz + (tz * co - tx * s) * p.s]; const d = Math.hypot(px - x, pz - z); if (d < far) out.push({ key: `${i},${j},${n}`, id: k.id, x: px, y: p.y + ty * p.s, z: pz, h: p.y, fx, fz, d }); });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }

  /** The top of the grass and leaves at a spot, where something light can sit. */
  leafAt(x, z) { const { land, place: { grass } } = this; return Math.max(land.coverAt(x, z, 0) * grass.tall * 0.62, land.coverAt(x, z, 1) * grass.short * 0.6); }

  /** Where the surface of the water is at a spot. */
  sea(x, z) { return this.place.water.waves ? seaHeight(x, z, -this.land.height(x, z)) : 0; }

  /** Clicks travel out and come back: fish in reach light up, the nearest first. */
  ping(player, far) {
    const list = this.all.filter((c) => player.can(c) && Math.hypot(c.x - player.x, c.z - player.z) < far);
    const away = (c) => Math.hypot(c.x - player.x, c.z - player.z);
    list.sort((a, b) => away(a) - away(b)).forEach((c, i) => { c.echo = 6; c.first = i === 0; }); // eslint-disable-line no-param-reassign
    return list.length;
  }

  // ---- moving ----
  has(c, clip) { return Boolean(this.herd.kinds[c.s.id]?.head.clips[clip]); }

  length(c, clip) { return this.herd.kinds[c.s.id]?.head.clips[clip]?.seconds ?? 1; }

  play(c, wanted, phase = null, once = false) {
    const clip = c.air || this.has(c, wanted) ? wanted : 'idle'; // some fish have no eating or biting of their own
    if (c.clip === clip && phase === null) return;
    c.old = c.clip; c.oldPhase = c.phase; c.oldAir = c.shownAir; c.mix = 1;
    c.clip = clip; c.phase = phase ?? (clip === 'idle' ? this.rnd() : 0); c.once = once;
  }

  /** Turns and walks an animal towards its goal without leaving the ground it can live on. */
  walk(c, dt, speed) {
    const { s } = c;
    const { land } = this;
    let want = 0;
    if (c.goal) {
      const [dx, dz] = [c.goal.x - c.x, c.goal.z - c.z];
      const d = Math.hypot(dx, dz);
      const near = c.state === 'hunt' ? 0.05 : 0.15 + s.far * 0.004;
      if (d > near) {
        want = speed;
        let a = Math.atan2(dx, dz);
        const look = Math.max(0.25, c.v * 0.55 + s.far * 0.008);
        const ahead = land.height(c.x + Math.sin(c.yaw) * look, c.z + Math.cos(c.yaw) * look);
        const [low, top] = this.range(s);
        // whoever the tide left outside its zone may go on as long as it gets better
        if (this.tide && c.h < low ? ahead < c.h : this.tide && c.h > top ? ahead > c.h : ahead < low || ahead > top) { // eslint-disable-line no-nested-ternary
          // feel for the side that stays inside
          const l = land.height(c.x + Math.sin(c.yaw + 0.9) * look, c.z + Math.cos(c.yaw + 0.9) * look);
          const mid = clamp(l, low, top) === l ? 1 : -1;
          a = c.yaw + mid * 1.6;
          want *= 0.45;
          c.stuck = (c.stuck ?? 0) + dt;
          if (c.stuck > 1.6) { c.goal = null; c.t = 0; c.stuck = 0; if (c.state === 'flee') c.state = 'idle'; }
        } else c.stuck = 0;
        const rate = c.hunts === 'rush' ? 2.7 : (s.kind === 'fish' ? 5 : 3.4) * (c.state === 'flee' || c.state === 'hunt' ? 2.2 : 1) * (s.far > 100 ? 0.5 : 1); // at full speed it cannot turn sharply
        const before = c.yaw;
        c.yaw = turnTo(c.yaw, a, rate * dt);
        c.bend = damp(c.bend, clamp((around(before, c.yaw) / Math.max(dt, 0.001)) * 0.12, -0.5, 0.5), 6, dt);
        want *= clamp(1.25 - Math.abs(around(c.yaw, a)) * 0.7, 0.15, 1);
      } else if (c.state === 'go' || c.state === 'flee') { c.goal = null; if (c.state === 'go') { c.state = 'idle'; c.t = this.rnd.range(1, 5); } }
    }
    if (!c.goal) c.bend = damp(c.bend, 0, 3, dt);
    c.v = damp(c.v, want, want > c.v ? 6 : 8, dt);
    if (c.v > 0.001) { c.x += Math.sin(c.yaw) * c.v * dt; c.z += Math.cos(c.yaw) * c.v * dt; }
    c.h = land.height(c.x, c.z);
  }

  /** Legs, fins and wings keep time with the ground covered. */
  step(c, dt, hurried) {
    const clips = this.herd.kinds[c.s.id]?.head.clips;
    if (!clips) return;
    if (c.state === 'strike' || ((c.state === 'eat' || c.state === 'graze') && c.clip !== 'move')) { this.advance(c, dt / clips[c.clip].seconds); return; }
    const swim = this.swims(c);
    let clip = 'idle';
    if (c.v > 0.02 * (c.s.far > 40 ? 3 : 1)) { clip = 'move'; if (hurried && clips.run) clip = 'run'; if (swim && clips.swim) clip = 'swim'; } else if (swim && clips.float) clip = 'float';
    this.play(c, clip);
    const k = clips[clip];
    const pace = clip === 'idle' || clip === 'float' ? 1 : clamp(c.v / ((k.speed ?? (clip === 'swim' ? 0.9 : c.s.walk)) * c.size), 0.35, clip === 'run' ? 1.5 : 3.2); // eslint-disable-line no-nested-ternary
    this.advance(c, (dt / k.seconds) * pace);
  }

  advance(c, by) {
    c.phase += by;
    if (c.phase >= 1) c.phase = c.once ? 0.9999 : c.phase % 1;
  }

  fish(c, dt) {
    const { s } = c;
    const fast = c.pace !== undefined ? c.pace > s.walk * 2 : c.state === 'flee' || (c.state === 'hunt' && c.prey && Math.hypot(c.prey.x - c.x, c.prey.z - c.z) < (s.rush ?? 1.6));
    const [x, z] = [c.x, c.z];
    this.walk(c, dt, c.pace ?? (fast ? s.run : s.walk * (1 + (c.hurry ?? 0))) * c.size);
    if (this.tide && c.h > -0.06) Object.assign(c, { x, z, h: this.land.height(x, z), v: 0 }); // the tide makes its water smaller and smaller
    let y = this.level(c);
    if (c.state === 'hunt' && c.prey) y = clamp(c.prey.y, c.h + 0.05, -0.06);
    if (s.breathes) { c.breath = (c.breath ?? c.seed) + dt; const k = Math.sin(c.breath * 0.55); if (k > 0.55) { y = lerp(y, 0.02 * c.size, smooth(0.55, 0.9, k)); if (!c.blew && k > 0.9) { c.blew = true; this.on('blow', c); } } else c.blew = false; }
    if (s.leaps && c.leap > 0) { c.vy -= 9.8 * dt; c.y += c.vy * dt; if (c.y < -0.1 && c.vy < 0) { c.leap = 0; this.on('splash', c); } } else {
      c.y = damp(c.y, Math.max(y, c.h + 0.03), 1.8, dt);
      if (s.leaps && this.rnd() < dt * 0.02 && c.h < -0.6) { c.leap = 1; c.vy = 3.4; c.y = -0.02; this.on('splash', c); }
    }
    const climb = c.leap ? Math.atan2(c.vy, 2.2) : clamp((y - c.y) * 0.8, -0.35, 0.35);
    c.pitch = damp(c.pitch, -climb, 8, dt);
    this.step(c, dt * (fast ? 1.5 : 1), fast);
  }

  walker(c, dt) {
    const { s } = c;
    const swim = this.swims(c);
    const fast = c.pace !== undefined ? c.pace > Math.max(s.walk, swim ? s.swim ?? 0 : 0) * 2 : c.state === 'flee' || (c.state === 'hunt' && c.prey && Math.hypot(c.prey.x - c.x, c.prey.z - c.z) < s.reach * 3 + 1.5);
    const slow = swim ? s.swim ?? s.walk : s.walk;
    const quick = swim ? s.dart ?? s.run : s.run;
    this.walk(c, dt, c.pace ?? (fast ? quick : slow * (1 + (c.hurry ?? 0))) * (c.young ? 1.1 : 1));
    if (s.far > 25) this.land.clearOf(c, 0.12 * c.size);
    if (c.rise !== undefined) { c.rise -= dt; if (c.rise <= 0 && c.state !== 'flee') { c.under = false; c.rise = undefined; } }
    c.y = damp(c.y, this.level(c), swim ? 3 : 14, dt);
    if (swim && c.v > 0.25 && this.view.frame % 9 === Math.floor(c.seed) % 9) this.on('wake', c);
    if (swim) { c.pitch = damp(c.pitch, 0, 5, dt); c.roll = damp(c.roll, 0, 5, dt); } else this.lean(c, dt);
    this.step(c, dt, fast);
  }

  /** Tilts a body to the slope it stands on. */
  lean(c, dt) {
    const r = clamp((this.herd.kinds[c.s.id]?.head.size[2] ?? 0.3) * c.size * 0.4, 0.15, 1.2);
    const [sx, sz] = this.land.slope(c.x, c.z, r);
    const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const tall = (this.herd.kinds[c.s.id]?.head.size[1] ?? 0.1) > 0.45 ? 0.35 : 1;
    c.pitch = damp(c.pitch, -Math.atan(sx * s + sz * k) * tall, 8, dt);
    c.roll = damp(c.roll, Math.atan(sx * k - sz * s) * tall, 8, dt);
  }

  bird(c, dt) {
    if (!c.air) { const fast = c.state === 'flee'; const near = c.state === 'hunt' && c.prey && Math.hypot(c.prey.x - c.x, c.prey.z - c.z) < 1.6; this.walk(c, dt, c.pace ?? (fast ? c.s.run : c.s.walk * (near ? 0.55 : 1))); this.land.clearOf(c, 0.15); c.y = damp(c.y, c.h, 14, dt); c.pitch = damp(c.pitch, 0, 6, dt); c.roll = damp(c.roll, 0, 6, dt); this.step(c, dt, false); return; }
    const g = c.goal ?? c;
    const [dx, dz] = [g.x - c.x, g.z - c.z];
    const d = Math.hypot(dx, dz);
    const before = c.yaw;
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 1.5 * dt);
    const rate = around(before, c.yaw) / Math.max(dt, 0.001);
    const land = d < 16;
    const floor = Math.max(this.land.height(c.x, c.z), 0);
    const high = land ? floor + d * 0.3 : Math.max(c.alt, floor + 3);
    c.v = damp(c.v, land ? clamp(d * 0.7, 1.8, 7.5) : 8.5, 1.6, dt);
    c.vy = damp(c.vy, clamp((high - c.y) * 0.9, -3.2, 2.6), 2.5, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.y = Math.max(floor * 0.98, c.y + c.vy * dt);
    c.roll = damp(c.roll, clamp(-rate * 0.8, -0.8, 0.8), 4, dt);
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.12, -0.4, 0.4) - (land ? 0.35 : 0), 4, dt);
    const flap = c.vy > -0.4 || land || Math.sin(this.time * 0.7 + c.seed) > 0.2;
    this.play(c, flap ? 'move' : 'idle');
    const k = this.herd.kinds[c.s.wings]?.head.clips[c.clip];
    if (k) this.advance(c, dt / k.seconds);
    if ((d < 0.9 && c.y < floor + 0.5) || c.t <= 0) {
      c.h = this.land.height(c.x, c.z);
      if (c.h >= c.s.zone[0] - 0.1 || c.t <= -20) { c.air = false; c.state = 'idle'; c.t = this.rnd.range(1, 5); c.goal = null; c.v = 0.4; c.y = c.h; c.clip = 'idle'; c.mix = 0; if (c.h < 0) this.on('splash', c); } else { this.settle(c); c.t = 20; }
    }
  }

  /** A flycatcher in the air: quick, but wide in its turns, so a sharp dodge can throw it off. */
  hawk(c, dt) {
    const { s, prey } = c;
    c.h = this.land.height(c.x, c.z);
    if (!c.air) { c.v = 0; c.pitch = damp(c.pitch, 0, 6, dt); c.roll = damp(c.roll, 0, 6, dt); this.play(c, 'idle'); this.advance(c, dt / this.length(c, 'idle')); return; }
    if (prey && (!prey.alive || c.t <= 0 || c.tries <= 0 || this.tucked(prey))) { c.prey = null; c.state = 'go'; }
    const g = c.prey ?? c.home;
    const [dx, dy, dz] = [g.x - c.x, g.y - c.y, g.z - c.z];
    const flat = Math.hypot(dx, dz);
    const off = Math.abs(around(c.yaw, Math.atan2(dx, dz)));
    const before = c.yaw;
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), (c.prey ? 2.4 : 3) * dt);
    c.v = damp(c.v, c.prey ? s.run : Math.min(s.walk, 0.7 + flat * 1.3), 2.6, dt);
    c.vy = damp(c.vy, clamp((dy / Math.max(flat, 0.7)) * Math.max(c.v, 1.5), -5, 3.6), 5, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.y = Math.max(Math.max(c.h, 0) + 0.12, c.y + c.vy * dt);
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.12, -0.6, 0.6), 6, dt);
    c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.35, -0.9, 0.9), 6, dt);
    this.play(c, 'move');
    this.advance(c, dt / this.length(c, 'move'));
    if (!c.prey) { if (flat < 0.3 && Math.abs(dy) < 0.3) Object.assign(c, { air: false, state: 'idle', t: this.rnd.range(3, 8), x: g.x, y: g.y, z: g.z }); return; }
    const close = Math.hypot(dx, dy, dz) < 0.2 + (prey.reachable ?? 0.05);
    if (close && prey.swerve > 1.1) { // a sharp turn at the last moment: it shoots past
      if (!c.past) { c.past = true; c.tries -= 1; c.v = s.run; c.yaw += this.rnd() < 0.5 ? 0.7 : -0.7; prey.on('dodge', c); }
    } else if (close && !c.past) {
      const got = Boolean(prey.hurt) || this.rnd() < 0.75;
      if (prey.hurt) prey.hurt(c); else if (got) { this.eaten(prey, c); this.on('catch', c, prey); }
      c.food = got ? 1.6 : c.food; // enough for a while
      c.tries = 0;
    } else if (flat < 2.4 && off > 1.5 && !c.past) { c.past = true; c.tries -= 1; if (prey.hurt) prey.on('dodge', c); } else if (off < 0.6) c.past = false;
  }

  soar(c, dt, player) {
    const { rnd } = this;
    const { s } = c;
    let glide = true;
    if (c.state === 'dive') {
      const p = c.prey;
      if (!p?.alive || c.t < -6) { c.state = 'up'; c.prey = null; } else {
        if (p.hurt && !c.aim && Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < 7) { const k = 0.3 * p.v; c.aim = { x: p.x + Math.sin(p.yaw) * k, y: p.y, z: p.z + Math.cos(p.yaw) * k }; } // the last moment: it cannot turn any more, whoever swerves now gets away
        const to = p.hurt && c.aim ? c.aim : p;
        const [dx, dy, dz] = [to.x - c.x, to.y + 0.15 - c.y, to.z - c.z];
        const d = Math.hypot(dx, dy, dz);
        c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 3 * dt);
        c.pitch = damp(c.pitch, clamp(-dy / Math.max(1, Math.hypot(dx, dz)), 0, 1.1), 3, dt);
        const k = (s.run * dt) / Math.max(d, 0.01);
        c.x += dx * Math.min(1, k); c.y += dy * Math.min(1, k); c.z += dz * Math.min(1, k);
        if (d < 0.7) { c.state = 'up'; c.prey = null; c.aim = null; this.on('splash', c); if (p.hurt) { if (Math.hypot(p.x - c.x, p.z - c.z) < 1 + p.reachable) p.hurt(c); else p.on('dodge', c); } else if (rnd() < 0.7) { this.eaten(p, c); this.on('catch', c, p); c.food = 1; } }
      }
    } else {
      c.round += (c.spin * 7 * dt) / c.wide;
      const [gx, gz] = [c.centre.x + Math.sin(c.round) * c.wide, c.centre.z + Math.cos(c.round) * c.wide];
      const a = Math.atan2(gx - c.x, gz - c.z);
      c.yaw = turnTo(c.yaw, a, 1.2 * dt);
      c.x += Math.sin(c.yaw) * s.walk * dt;
      c.z += Math.cos(c.yaw) * s.walk * dt;
      c.y += clamp(c.alt - c.y, -1.6, 2.4) * dt;
      c.pitch = damp(c.pitch, c.y < c.alt - 1 ? -0.25 : 0, 2, dt);
      c.roll = damp(c.roll, -c.spin * 0.32, 1.5, dt);
      glide = c.y > c.alt - 1.5;
      c.centre.x += (player.x - c.centre.x) * dt * 0.008;
      c.centre.z += (player.z - c.centre.z) * dt * 0.008;
      c.food -= dt * 0.012;
      if (c.food < 0.35 && c.state !== 'dive' && s.eats.size && awake(s.day, this.hour)) {
        c.food = 0.6;
        const list = this.all.filter((p) => s.eats.has(p.s.id) && !p.keep && p.y > -0.45 && Math.hypot(p.x - c.x, p.z - c.z) < 60);
        const one = this.crowd.near(c.centre, 45, s.eats);
        if (one && one.m.y > -0.45 && rnd() < 0.7) { c.prey = this.crowd.free(one); c.state = 'dive'; c.t = 0; } else if (list.length) { c.prey = rnd.pick(list); c.state = 'dive'; c.t = 0; }
      }
    }
    this.play(c, glide ? 'idle' : 'move');
    const k = this.herd.kinds[s.wings ?? s.id]?.head.clips[c.clip];
    if (k) this.advance(c, dt / k.seconds);
  }

  flit(c, dt) {
    const { s } = c;
    const g = c.goal;
    const fast = c.state === 'flee';
    if (c.rest > 0) { c.rest -= dt; c.v = 0; this.play(c, 'idle'); const k = this.herd.kinds[s.id]?.head.clips.idle; if (k) this.advance(c, dt / k.seconds); if (c.rest <= 0 || fast) { c.rest = 0; c.t = 0; } return; }
    const [dx, dz] = g ? [g.x - c.x, g.z - c.z] : [0, 0];
    const d = Math.hypot(dx, dz);
    const w = this.time * (s.over === 'flowers' ? 3 : 1.4) + c.seed;
    if (g) c.yaw = turnTo(c.yaw, Math.atan2(dx, dz) + Math.sin(w * 1.3) * (s.over === 'flowers' ? 0.9 : 0.2), 6 * dt);
    c.v = damp(c.v, g ? Math.min(fast ? s.run : s.walk, 0.15 + d * 1.6) : 0.1, 4, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.h = this.land.height(c.x, c.z);
    const floor = Math.max(c.h, 0) + 0.08;
    const aim = Math.max(floor, (g?.y ?? c.y) + (d > 0.4 ? 0.16 + Math.sin(w * 2.1) * 0.14 : 0));
    c.y = Math.max(floor * 0.99, damp(c.y, aim + (fast ? 0.9 : 0), 2.4, dt));
    c.pitch = damp(c.pitch, 0, 4, dt);
    this.play(c, 'move');
    const k = this.herd.kinds[s.id]?.head.clips.move;
    if (k) this.advance(c, dt / k.seconds);
    if (g && d < 0.07 && Math.abs(c.y - g.y) < 0.12) { c.goal = null; c.t = 0; c.rest = g.bloom ? this.rnd.range(2, 6) : this.rnd.range(0, 1.6); if (g.bloom) c.y = g.y; }
  }

  update(dt, time, hour, player) {
    this.time = time;
    this.hour = hour;
    this.tide?.step(dt, hour);
    if (this.alarm) { this.alarm.t -= dt; if (this.alarm.t <= 0) this.alarm = null; }
    this.hunt.update(dt, player);
    this.clock = (this.clock ?? 0) - dt;
    if (this.clock <= 0) { this.clock = 0.7; this.stock(player); }
    this.swarms?.update(dt, player, hour);
    this.crowd.update(dt, time, player);
    const list = [...this.all];
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (c.alive) {
        const near = c.kin ?? player; // the family of an animal that was let go keeps to its own
        c.t -= dt;
        c.brain -= dt;
        c.mix = Math.max(0, c.mix - dt * 5);
        if (c.echo > 0) c.echo -= dt;
        if (c.brain <= 0) { c.brain = 0.22 + this.rnd() * 0.2; this.think(c, near); }
        if (c.state === 'strike' && c.t <= 0) this.bite(c);
        else if (c.state === 'eat' && c.t <= 0) { c.state = 'idle'; c.t = 1 + this.rnd() * 3; }
        const { kind } = c.s;
        if (c.prey?.safe) c.prey = null; // somebody protects it
        if (c.drive) c.drive(dt);
        else if (c.s.way?.step) c.s.way.step(this, c, dt, near);
        else if (kind === 'fish') this.fish(c, dt);
        else if (kind === 'bird') this.bird(c, dt);
        else if (kind === 'soar') this.soar(c, dt, player);
        else if (kind === 'hawk') this.hawk(c, dt);
        else if (kind === 'flit') this.flit(c, dt);
        else this.walker(c, dt);
      }
    }
  }

  // ---- drawing ----
  draw(eye, frustum, focus, shade) {
    for (let i = 0; i < this.all.length; i += 1) { const c = this.all[i]; this.show(c, eye, frustum, focus, shade); }
    this.crowd.draw(this.herd, eye, frustum, this.view.under, focus, shade);
  }

  show(c, eye, frustum, focus, shade, level = null) {
    const k = this.herd.kinds[c.skin ?? (c.air && c.s.wings ? c.s.wings : c.s.id)];
    if (!k) return;
    const { head } = k;
    const long = Math.max(head.size[0], head.size[1], head.size[2]) * c.size;
    const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
    const look = (long / d) * this.herd.zoom;
    if (look < 0.0035) return;
    point.set(c.x, c.y + head.high * 0.5 * c.size, c.z);
    const seen = frustum.planes.every((p) => p.distanceToPoint(point) > -long);
    const cast = Math.hypot(c.x - focus.x, c.z - focus.z) < shade && !(c.y < -0.3) && long > (this.colony ? 0.02 : 0.05) && look > 0.02; // further off the shadow of a small animal is a speck
    if (!seen && !cast) return;
    const clip = head.clips[c.clip] ?? head.clips.idle;
    const same = c.mix > 0 && c.old && c.oldAir === (c.air && Boolean(c.s.wings));
    const pose = (t) => this.herd.pose(k, clip, t, same ? head.clips[c.old] ?? clip : clip, same ? c.oldPhase : 0, same ? c.mix : 0);
    const first = pose(c.phase);
    c.shownAir = c.air && Boolean(c.s.wings);
    if (first < 0) return;
    c.hero?.pose?.(c, this.herd, first);
    euler.set(c.pitch, c.yaw, c.roll);
    quat.setFromEuler(euler);
    const mid = c.s.kind === 'fish' ? ((head.high + head.low) / 2) * c.size : 0;
    this.herd.add(k, first, { x: c.x, y: c.y - mid, z: c.z, size: c.size, q: quat, bend: c.bend, tone: c.tone, glow: c.flash > 0 ? -c.flash : Math.max(c.glow, clamp(c.echo ?? 0)), level: level ?? (look > 0.05 ? 1 : 2), seen, cast, blur: clip.beats && seen && look > 0.03 ? [0.25, 0.5, 0.75].map((t) => pose((c.phase + t / clip.beats) % 1)).filter((f) => f >= 0) : [] });
  }
}
