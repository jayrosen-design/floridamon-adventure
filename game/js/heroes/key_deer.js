// The Key deer is a doe with a fawn on an island where fresh water decides everything: she hides her young, browses, tastes the water of every hole, and raises her white tail when danger comes.
// p.fawn: her young, p.dog: a dog off its leash, both in ways/deer.js. p.holes: the water of the island, in deer_water.js. p.hears: what her ears have found. p.tried: the plants she ate today. p.foe: the alligator at the Blue Hole. p.sips: the goal of now is to drink.
import { SPECIES } from '../species.js';
import { U } from '../light.js';
import { around, clamp, smooth, turnTo } from '../util.js';
import { apart, lie, stand } from '../ways/bison.js';
import { FAWN, bed as pick, drop, fawn, heel, hide, unleash } from '../ways/deer.js';
import { BLUE, crust, fill, hole, holes, next, shore, sweep, sweet } from './deer_water.js';
import { bed } from './goals.js';
import { patches, shine } from './graze.js';
import { cover, seek } from './marsh_rabbit.js';

const TOP = 9.5; // m/s in long bounds, for a few seconds
const THICK = 0.45; // leaves that hide a fawn
const NIGHTFALL = 19.8;
const WORK = { taste: ['drink', 2.4], drink: ['drink', 3], spit: ['spit', 1.5], nurse: ['tend', 7] }; // what she is busy with: clip and seconds
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ahead = (p, d) => ({ x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d });
const above = (at, up, land) => ({ x: at.x, y: Math.max(land.height(at.x, at.z), 0) + up, z: at.z });

// ---- food ----
/** What she eats of a plant: how many mouthfuls it has, how much each fills, how high it hangs, and what the player learns. */
const MENU = {
  red_mangrove: { n: 3, feed: 0.12, high: 0.95, say: 'Red mangrove. Its leaves are one of your main foods, and the salt in them makes you thirsty.' },
  white_mangrove: { n: 3, feed: 0.1, high: 0.9, say: 'White mangrove. You nip off the fresh leaves.' },
  gumbo_limbo: { n: 3, feed: 0.12, high: 1.0, say: 'Gumbo limbo. You like it so much that only few young ones grow up on this island.' },
  key_thatch_palm: { n: 1, feed: 0.12, high: 0.1, say: 'Thatch palm. You pick up the small white berries that fell down.' },
  silver_palm: { n: 1, feed: 0.1, high: 0.1, say: 'Silver palm. You look for the dark berries under it.' },
  locustberry: { n: 2, feed: 0.1, high: 0.5, say: 'Locustberry. You take its small fruit.' },
};
const GRASS = 'muhly_grass'; // it stands for all the grasses between the rocks
const SEEDS = 'Grass. It is mostly the seeds you want.';
const meadow = (land, x, z, h) => (h < 0.2 ? 0 : clamp(land.coverAt(x, z, 1) * 0.9 + land.coverAt(x, z, 0) * 0.3 - land.coverAt(x, z, 2)) * 0.9);

/** Everything to eat round a spot, nearest first. Trees with bare trunks are out of reach. */
function food(p, far) {
  const { life, x, z } = p;
  const plants = life.tops(x, z, far + 1, (k) => MENU[k.id]).flatMap((t) => {
    const { n, high } = MENU[t.id];
    if (t.id === 'gumbo_limbo' && t.y - t.h > 6) return [];
    return Array.from({ length: n }, (_, i) => {
      const a = t.fx * 3 + i * 2.1;
      const out = high > 0.3 ? 0.35 + 0.1 * i : 0.3;
      const at = { x: t.fx + Math.sin(a) * out, z: t.fz + Math.cos(a) * out };
      return { ...at, key: `${t.key} ${i}`, id: t.id, y: t.h + Math.min(high, (t.y - t.h) * 0.7), high, d: flat(at, p) };
    });
  }).filter((f) => f.d < far && life.full(f));
  const seeds = patches(life, meadow, x, z, Math.min(far, 6)).map((f) => ({ ...f, id: GRASS, high: 0.1, y: f.y + 0.05 }));
  return [...plants, ...seeds].sort((a, b) => a.d - b.d);
}

function sense(p) {
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff <= 0) { p.sniff = 8; p.around = food(p, 6); }
  const { reach, lunge, cone } = p.hero;
  const near = p.around.filter((q) => p.life.full(q) && flat(q, p) < reach + lunge && Math.abs(around(p.yaw, Math.atan2(q.x - p.x, q.z - p.z))) < cone);
  const f = near.find((q) => !p.tried.has(q.id)) ?? near[0];
  if (f) p.target = { ...f, s: { id: f.id, feed: MENU[f.id]?.feed ?? 0.06, far: 0 }, size: 0, alive: true, leaves: true, again: 240, glow: 1 };
}

// ---- what the buttons do here and now ----
/** The main button, if it is not a bite. */
function job(p) {
  const { h, holes: list, fawn: c, target } = p;
  if (list && h < -0.02 && !p.floats) {
    const w = hole(p);
    if (!w.known) return 'taste';
    if (sweet(w) ? p.sips || p.body.dry > 0.1 || !target : !target) return sweet(w) ? 'drink' : 'salty';
    return null; // mangroves stand in the water: who is not thirsty eats their leaves
  }
  return c && c.away < 5 && c.mode !== 'nurse' && !p.foe && !p.dog && (p.asks || (!target && c.milk < 0.55)) ? 'nurse' : null;
}

/** What her tail and her voice say. */
function word({ fawn: c, dog, foe, asks, hides, leaves }) {
  if (dog || foe) return 'alarm';
  if (!c) return 'call';
  if (c.mode === 'bed' || (c.mode === 'hide' && !c.lies)) return 'hush'; // it is just lying down
  return c.mode === 'heel' && !asks && (hides || leaves > THICK) ? 'hide' : 'call';
}

function press(p, input) {
  const { life } = p;
  const second = input.took('second');
  const main = input.took('main');
  if (main || second) p.wakes = life.time + 5; // whoever is busy does not lie down again at once
  if (p.low > 0 && (main || second)) { p.down = false; return true; } // up first
  if (second) { if (p.rest > 0.15 && !p.floats) { p.run = 1.1; p.on('run'); } else p.on('spent'); return true; }
  if (!main || p.run > 0) return true;
  const what = job(p);
  if (what === 'salty') { p.on('salty'); return true; }
  if (what) {
    Object.assign(p, { state: what, t: 0 });
    life.play(p, WORK[what][0], 0, true);
    if (what === 'nurse') Object.assign(p.fawn, { mode: 'nurse', drinks: false, side: Math.sin(p.yaw) * (p.fawn.z - p.z) - Math.cos(p.yaw) * (p.fawn.x - p.x) < 0 ? 1 : -1 });
    p.on(what);
    return true;
  }
  const f = p.target;
  Object.assign(p, { state: 'attack', t: 0, done: false, prey: f, dash: f ? clamp((flat(f, p) - p.hero.reach) / p.hero.hit, 0, p.hero.lunge / p.hero.hit) : 0, bites: f?.high > 0.6 ? 'reach' : 'eat' });
  life.play(p, p.bites, p.bites === 'eat' ? 0.12 : 0, true);
  p.on('attack');
  return true;
}

/** The end of what she was busy with. */
function finish(p) {
  const { state, fawn: c } = p;
  const w = hole(p);
  p.state = 'free';
  if (state === 'taste') {
    w.known = true;
    p.on('tasted', w);
    if (!sweet(w)) { p.salts = (p.salts ?? 0) + 1; Object.assign(p, { state: 'spit', t: 0 }); p.life.play(p, 'spit', 0, true); p.on('spit', w); return; }
  }
  if (state === 'taste' || state === 'drink') { p.drunk += 1; p.body.dry = Math.max(0, p.body.dry - (state === 'taste' ? 0.15 : 0.35)); if (w.i === 0) p.gulps += 1; } else if (state === 'nurse') { c.milk = 1; p.nursed = true; heel(c); p.on('nursed', c); }
}

function steer(p, dt, way, push, input) {
  const { hero, life } = p;
  const { clips } = life.herd.kinds[p.id].head;
  const quick = p.run > 0 && p.state === 'free';
  p.now = life.time;
  if (way !== null || quick) p.down = false;
  const night = p.state === 'sleep' || life.hour > 20.5 || life.hour < 5;
  if (lie(life, p, dt, p.down || p.state === 'sleep', night ? 'sleep' : 'rest')) { p.v = 0; stand(life, p, dt); return; }
  let want = 0;
  let turn = hero.turn * (1 - 0.5 * smooth(3, 9, p.v));
  if (p.state === 'nurse' && way !== null && p.t > 0.6) { p.state = 'free'; heel(p.fawn); } // she walks off, and that is that
  if (p.state === 'attack') {
    if (!p.done && p.prey) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 5 * dt);
    want = p.t < hero.hit ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) { p.strike(); if (p.held) { p.tried.add(p.held.p.s.id); p.held = null; } }
    if (p.t > hero.over) p.state = 'free';
  } else if (WORK[p.state]) { if (p.t > WORK[p.state][1]) finish(p); } else if (p.state === 'free' && (way !== null || quick)) {
    if (quick && input?.held.second && p.rest > 0.05) p.run = Math.max(p.run, 0.3);
    if (p.v < 0.4) turn *= 1.2;
    const to = way ?? p.yaw;
    p.yaw = turnTo(p.yaw, to, turn * dt * (0.5 + 0.5 * Math.max(push, quick ? 1 : 0)));
    want = (quick ? TOP : push * hero.land * (p.rest < 0.08 ? 0.7 : 1)) * clamp(1.25 - Math.abs(around(p.yaw, to)) * 0.55, 0.2, 1) * (1 - 0.6 * smooth(0, -0.6, p.h));
  }
  if (p.floats) want = Math.min(want, hero.water);
  p.v = Math.max(0, p.v + clamp(want - p.v, (p.state === 'free' ? -9 : -14) * dt, (quick ? 16 : 6) * dt));
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (p.fawn && p.state !== 'nurse') apart(p, p.fawn, 0.45);
  stand(life, p, dt);
  // what her body does
  if (p.state === 'attack' || p.state === 'call' || WORK[p.state]) {
    if (p.state === 'call' && p.clip === 'flag' && p.says !== 'alarm') life.play(p, 'listen', 0); // only an alarm raises the tail
    if (p.state === 'nurse') life.play(p, p.fawn.drinks ? 'tend' : 'idle');
    life.advance(p, dt / clips[p.clip].seconds);
    return;
  }
  const clip = p.floats ? 'swim' : p.v > 3.4 ? 'run' : p.v > 0.08 ? 'move' : p.still > 0.7 && p.hears ? 'listen' : 'idle'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  const k = clips[clip];
  life.advance(p, (dt / k.seconds) * (k.speed && p.v > 0.08 ? clamp(p.v / (k.speed * p.size), 0.45, 2.4) : 1));
}

// ---- needs ----
/** Her ears turn to whatever makes a sound. When she stands still they find more, and her fawn too. */
function listen(p) {
  const { life, fawn: c, dog, still } = p;
  const far = still > 0.8 ? 1 : 0.4;
  const near = (list, m) => list.filter((q) => flat(q, p) < m * far).sort((a, b) => flat(a, p) - flat(b, p))[0];
  const was = p.hears;
  p.hears = (dog && flat(dog, p) < 60 * far && dog) || p.foe || near(life.people ?? [], 45) || near(life.all.filter((q) => q.s.id === 'american_alligator' && q.alive && q.v > 0.1), 20) || (c && c.mode === 'hide' && c.away > 5 && still > 0.8 ? c : null);
  if (p.hears && p.hears !== was) p.on('hears', p.hears);
}

/** The alligator of the Blue Hole comes closer while she drinks there. */
function lurk(p) {
  const { life, land } = p;
  const { foe } = p;
  if (!foe) {
    if (p.gulps < 2 || p.met || p.h > -0.02) return;
    const near = life.all.filter((q) => q.s.id === 'american_alligator' && q.alive && !q.young && !q.keep && flat(q, p) < 16).sort((a, b) => flat(a, p) - flat(b, p))[0];
    const at = near ?? land.find(life.rnd, p.x, p.z, 9, 13, (h) => h < -0.35, 80);
    if (!at) return;
    p.met = true;
    p.foe = near ?? life.add(SPECIES.american_alligator, at.x, at.z, { size: 1 });
    Object.assign(p.foe, { state: 'hunt', prey: p, t: 14, aims: life.time + 2.2, food: 0.4 });
    p.on('gator', p.foe);
    return;
  }
  p.seen = Math.max(p.seen, 0.35); // it watches her, however still she stands
  if (foe.prey && foe.alive && p.h < 0.08 && flat(foe, p) < 20) { if (foe.state === 'hunt') foe.t = Math.max(foe.t, 1); return; }
  if (foe.prey) p.on('safe', foe);
  Object.assign(foe, { prey: null, state: 'idle', t: 3, food: 0.95 });
  p.foe = null;
}

/** The flag, or a soft grunt. The fawn knows both. */
function speak(p) {
  const { life, fawn: c, dog, says } = p;
  if (dog && says === 'alarm' && flat(dog, p) < 34 && dog.mode === 'nose') Object.assign(dog, { mode: 'look', since: 0 });
  if (!c || says === 'hush') return;
  if (says === 'alarm') { if (c.mode === 'heel' || c.mode === 'nurse') { drop(life, c, 14); p.on('drops', c); } } else if (says === 'hide') {
    const at = p.leaves > THICK && pick(life, p);
    if (at) { hide(c, at); p.on('goes', c); } else p.on('open');
  } else if (c.away > 60) p.on('far'); else {
    if (c.mode === 'hide' && c.away < 16) heel(c);
    p.on('answer', c);
  }
}

function needs(p, dt) {
  const { life } = p;
  if (p.run > 0 && p.v > 2) p.rest = Math.max(0, p.rest - dt * 0.13); else if (p.v < 0.2) p.rest = Math.min(1, p.rest + dt * (p.low >= 1 ? 0.06 : 0.03)); else if (p.v < 3) p.rest = Math.min(1, p.rest + dt * 0.012);
  // she can live for a while without water, not long
  p.body.dry = clamp(p.body.dry + (dt / 430) * (1 + p.body.hot + (p.run > 0 ? 1 : 0)));
  p.look0 = (p.look0 ?? 0) - dt;
  if (p.look0 <= 0) { p.look0 = 0.3; listen(p); p.leaves = cover(life, p.x, p.z); }
  if (p.holes) lurk(p);
  if (p.state === 'call') { if (!p.spoke && p.t > 0.4) { p.spoke = true; speak(p); } } else { p.spoke = false; p.says = word(p); }
  // rain that falls long enough fills the shallow holes
  const { rain = 0 } = life.climate?.weather ?? {};
  p.poured = rain > 0.45 ? (p.poured ?? 0) + dt : 0;
  if (p.holes && p.poured > 5 && !p.filled) { p.filled = true; fill(p); p.on('filled'); }
}

// ---- the day ----
const thicket = (p, from, near, far) => seek(p.life, from, near, far, ({ x, z, h }) => h > 0.2 && cover(p.life, x, z) > 0.7 && !p.land.clearOf({ x, z }, 0.3) && (!p.holes || hole(p, x, z).r + 2 < flat(hole(p, x, z), { x, z })));
/** How far beyond the road, seen from the west: metres. */
function beyond({ life: { place: { road } } }, { x, z }) {
  let best = { off: 1e9, d: 1e9 };
  for (let i = 1; i < road.length; i += 1) {
    const [[ax, az], [bx, bz]] = [road[i - 1], road[i]];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (d < best.d) best = { d, off: Math.sign((x - ax) * dz - (z - az) * dx) * d };
  }
  return best.off;
}

/** To water: the nearest hole that she has not tasted yet, or one that was good. */
const toWater = ({ player: p }) => { if (!p.holes || job(p) === 'taste' || job(p) === 'drink') return null; const h = next(p); return h ? above(shore(p, h), 0.8, p.land) : null; };
/** Her ears tell her where it lies. Who has searched for long is told as well. */
const toFawn = ({ player: p, idle }) => { const c = p.fawn; return c && c.mode !== 'heel' && c.away > 4 && (p.hears === c || p.still > 1.2 || idle > 30) ? above(c, 0.8, p.land) : null; };

const goals = {
  eat: { mark: ({ player: p }) => { if (p.around?.length) return null; const [f] = food(p, 30); return f ? { x: f.x, y: f.y + 0.3, z: f.z } : null; } }, // for whoever is hungry
  kinds: {
    step(story) { const { goal, player: p } = story; goal.have = p.tried.size; if (goal.have >= goal.need && p.state === 'free') story.done(); },
    mark: ({ player: p, idle }) => { const fits = (f) => !p.tried.has(f.id); if (p.around?.some(fits) && idle < 12) return null; const f = food(p, 45).find(fits); return f ? { x: f.x, y: f.y + 0.3, z: f.z } : null; },
  },
  hide: {
    step(story) {
      const { player: p } = story;
      const c = p.fawn;
      p.hides = c?.mode === 'heel';
      if (c?.mode === 'hide' && c.lies && c.until > 1e8 && !c.left) { p.hides = false; story.done(); }
    },
    mark: (story) => { const { player: p } = story; if (!p.hides) return toFawn(story); if (p.leaves > THICK) return null; if (!p.spot || flat(p.spot, p) > 30) p.spot = thicket(p, p, 9, 40); return p.spot ? above(p.spot, 0.8, p.land) : null; },
  },
  water: {
    step(story) {
      const { player: p, goal, life } = story;
      goal.drunk ??= p.drunk;
      goal.have = p.drunk - goal.drunk;
      if (goal.storm && !p.storm && (p.salts > 1 || story.life.time > (goal.dark ??= life.time + 45))) { p.storm = true; life.climate?.weather.set('storm', 70); p.on('storm'); }
      if (goal.have >= goal.need && p.state === 'free') story.done();
    },
    mark: toWater,
  },
  cross: {
    /** The only sweet hole is on the other side of the road. */
    step(story) {
      const { player: p, goal } = story;
      const off = beyond(p, p);
      goal.drunk ??= p.drunk;
      p.crosses = Math.abs(off) < 40;
      if (Math.abs(off) < 14 && off < 0 && !goal.edge) { goal.edge = true; p.on('edge'); }
      if (off > 5 && !goal.over) { goal.over = true; p.on('over'); }
      goal.have = (goal.over ? 1 : 0) + (goal.over ? p.drunk - goal.drunk : 0);
      if (goal.have >= goal.need && p.state === 'free') { p.crosses = false; story.done(); }
    },
    mark: ({ player: p }) => { const h = p.holes?.[18]; return !h || (job(p) && hole(p).i >= 18) ? null : above(shore(p, h), 0.8, p.land); },
  },
  lead: {
    /** The way to the water that never dries out. A fawn learns it by walking behind her. */
    step(story) {
      const { player: p, goal } = story;
      const [h] = p.holes;
      const c = p.fawn;
      p.way ??= flat(h, p);
      const there = hole(p).i === BLUE && Boolean(job(p)); // she stands at the edge, wherever that is
      const come = there ? 1 : clamp(1 - (flat(h, p) - h.r) / Math.max(1, p.way - h.r));
      if (goal.have < 0.59) goal.drunk = p.drunk;
      goal.have = Math.max(goal.have, c?.mode === 'heel' ? come * 0.6 : 0);
      if (goal.have > 0.59) goal.have = Math.min(1, 0.6 + 0.2 * (p.drunk - goal.drunk));
      if (goal.have >= 1 && p.state === 'free' && !p.foe) story.done();
    },
    mark: (story) => { const { player: p } = story; if (p.fawn && p.fawn.mode !== 'heel' && p.fawn.away > 12) return toFawn(story); return job(p) && hole(p).i === BLUE ? null : above(shore(p, p.holes[BLUE]), 0.8, p.land); },
  },
  guard: {
    step(story) {
      const { player: p, goal } = story;
      if (!goal.sent && p.fawn) { goal.sent = true; unleash(p); }
      goal.have = p.dog?.mode === 'chase' ? 0.5 : 0;
      if (goal.sent && (!p.dog || p.dog.mode === 'home')) story.done();
    },
    mark: ({ player: p }) => (p.dog?.mode === 'nose' ? above(p.dog, 0.9, p.land) : null),
  },
  nurse: {
    step(story) {
      const { player: p } = story;
      p.asks = p.state !== 'nurse';
      if (p.nursed) { p.nursed = false; p.asks = false; story.done(); }
    },
    mark: toFawn,
  },
  bed: {
    step({ player: p, life }) {
      p.down = p.still > 2.5 && !(p.wakes > life.time) && p.h > 0.2 && p.leaves > 0.25 && p.fawn?.mode === 'heel' && (life.hour > 17 || life.hour < 6 || p.low > 0);
    },
    mark(story) {
      const { player: p } = story;
      if (p.fawn && p.fawn.mode !== 'heel') return toFawn(story);
      if (p.leaves > 0.3 && p.h > 0.2) return null;
      if (!p.nest || flat(p.nest, p) > 40) p.nest = thicket(p, p, 1, 40);
      return p.nest ? above(p.nest, 0.8, p.land) : null;
    },
  },
};

const plan = (n) => {
  const hideIt = { kind: 'hide', need: 1, text: 'Hide your fawn', hint: 'Lead it into thick leaves and tap Hide. You choose the thicket, and your fawn picks its own bed in it. Remember the place!', nice: 'Flat and still' };
  const many = Math.min(n + 2, 6);
  const kinds = { kind: 'kinds', need: many, text: `Eat ${many} kinds of plants`, hint: 'What you like shines a little: grass seeds, leaves of mangroves, berries under the palms. Try something new.', nice: 'A bit of everything' };
  const water = { kind: 'water', need: 3, text: 'Find sweet water', hint: 'Step into a hole in the rock and taste it. A white rim means salt.', nice: 'Sweet water' };
  const storm = { ...water, storm: true, text: 'Wait for the rain', hint: 'After the long dry season the holes have turned salty. Taste one, and watch the sky.', nice: 'Rain for the whole island' };
  const cross = { kind: 'cross', need: 3, text: 'Cross the road to water', hint: 'All holes on this side are salty today. Stop at the edge of the road and listen. Cross when it is quiet.', nice: 'Sweet water' };
  const guard = { kind: 'guard', need: 1, text: 'Lead the dog away', hint: 'A dog without a leash follows the scent of your fawn. Go to it, raise your white tail, then run far away from your fawn.', nice: 'It never found your fawn' };
  const lead = { kind: 'lead', need: 1, text: 'Lead your fawn to the Blue Hole', hint: 'This deep hole never dries out. Walk there with your fawn behind you, and drink. An alligator lives in it, so look up often.', nice: 'Now it knows the way' };
  const nurse = { kind: 'nurse', need: 1, text: 'Find and nurse your fawn', hint: 'Go back to where it lies. Stand still, and your ears find it. Close to it, tap Nurse and keep still.', nice: 'Full and warm' };
  const night = bed('Rest with your fawn', 'It follows you now. When it gets dark, stand still among leaves on dry ground, with your fawn beside you.');
  // each day has something of its own: salt and sweet, the road, the storm, and then the dog and the Blue Hole
  return { 3: [hideIt, kinds, water, nurse, night], 4: [hideIt, kinds, cross, nurse, night], 5: [hideIt, kinds, storm, nurse, night] }[n] ?? [kinds, lead, guard, nurse, night];
};

// ---- what is seen and heard ----
const WORDS = {
  spent: ['Out of breath. Stand still for a moment.', {}],
  open: ['Too open here. Your fawn needs thick leaves over it.', { long: 4600 }],
  behind: ['Your fawn cannot keep up. It lies down and waits. Go back to it.', { bad: true, long: 5600 }],
  far: ['Your fawn is too far away to hear you.', { bad: true, long: 3600 }],
  salty: ['Too salty. Look for another hole.', { long: 3600 }],
  gator: ['An alligator! Step back from the edge.', { bad: true, long: 4600 }],
  dog: ['A dog without a leash! It follows the scent of your fawn. Go there and raise your white tail.', { bad: true, long: 6500 }],
  chase: ['It has seen you. Run, away from your fawn!', { bad: true, long: 4600 }],
  storm: ['Dark clouds. In late May the dry season ends, and storms bring the rain back.', { long: 6500 }],
  edge: ['Key Deer Boulevard. Stop and listen first. In the dark cars see you late.', { long: 6500 }],
  over: ['Across! Taste the hole at the mark. Your fawn waits on the other side.', { long: 5600 }],
  goes: ['Your fawn walks into the leaves and picks its own bed.', { long: 4600 }],
  drops: ['Your tail goes up, and your fawn drops flat.', { long: 4200 }],
};
const LOST = {
  dog: 'The dog was too fast! It is gone now. Next time run sooner.',
  found: 'The dog found your fawn! It ran and hid again. Next time go to the dog sooner, and raise your tail.',
  road: 'A car hit you! Most Key deer that are found dead were hit by cars. Listen before you step on a road.',
  eaten: 'The alligator snapped at you! Drink at the edge, and look up often.',
};

function heard(what, data, p, { sound, effects, follow, ring, ui, tell, meet, buzz }) {
  if (what === 'fawn') { meet(FAWN.id); return true; } // it is hers, not a find
  const pan = data?.x === undefined ? 0 : -Math.sin(Math.atan2(data.x - p.x, data.z - p.z) - follow.view);
  const nose = ahead(p, 0.62);
  const bleat = (c, wait = 0) => { const loud = 0.22 * clamp(1.15 - flat(c, p) / 60, 0.15, 1); [0, 0.32].forEach((w) => sound.tone(690, 520, 0.2, loud, wait + w, 'sawtooth')); effects.signs('note', c.x, c.y + 0.5, c.z, 0.07, 2); };
  const grunt = (wait = 0) => { sound.tone(150, 105, 0.22, 0.24, wait, 'sawtooth'); sound.burst({ type: 'lowpass', from: 700, to: 300, long: 0.2, loud: 0.2, wait }); };
  const stamp = (wait) => sound.burst({ type: 'lowpass', from: 240, to: 60, long: 0.13, loud: 0.65, wait });
  if (WORDS[what]) {
    const [text, opts] = WORDS[what];
    ui.hint(text, opts);
    if (what === 'gator' || what === 'dog') sound.sting();
    if (what === 'dog') meet(data.s.id); // it is somebody's dog, not a find
    if (what === 'dog' || what === 'chase') [0.1, 0.42, 1.0].forEach((w) => sound.burst({ from: 760, to: 420, q: 2.4, long: 0.13, loud: 0.5 * clamp(1.3 - flat(data, p) / 60), wait: w, pan }));
    return true;
  }
  if (what === 'call') {
    if (p.says === 'alarm') { stamp(0.55); stamp(1.02); sound.voice('key_deer', 0.12, 0, { most: 2.2 }); const at = ahead(p, -0.45); effects.signs('spark', at.x, p.y + 0.85, at.z, 0.1, 3); } else { grunt(0.1); grunt(0.5); effects.signs('note', nose.x, p.y + 0.95, nose.z, 0.1, 2); }
    buzz(20);
  } else if (what === 'answer') bleat(data, 0.7); else if (what === 'hears') {
    if (data === p.fawn) { bleat(data, 0.3); tell('ears', 'Your ears turn. Your fawn lies over there, at the mark.', { long: 5200 }); }
  } else if (what === 'taste' || what === 'drink') { [0.5, 1.0, 1.5, 2.0].forEach((w) => sound.splash(0.05, w)); ring(nose.x, nose.z, 0.14, -0.02); } else if (what === 'tasted') {
    const good = sweet(data);
    effects.signs(good ? 'heart' : 'spark', nose.x, 0.5, nose.z, 0.09, 3);
    if (good) { sound.chime(2); ui.hint(data.fresh ? 'Fresh rain. Drink until you are full.' : 'Sweet! Drink until you are full.', { long: 4200 }); }
  } else if (what === 'spit') { sound.burst({ from: 1500, to: 500, long: 0.2, loud: 0.3, wait: 0.35 }); effects.splash(nose.x, 0, nose.z, 0.12, 8); ui.hint(p.salts > 1 ? 'Salty as well. The white rim shows it from far away.' : 'Too salty! You spit it out. Look for a hole without a white rim.', { long: 5200 }); } else if (what === 'filled') { sound.chime(3); ui.hint('Rain fills the holes in the rock, and the white rims wash away. The water is sweet again.', { long: 7500 }); } else if (what === 'hidden') { sound.chime(2); effects.signs('heart', data.x, data.y + 0.4, data.z, 0.08, 2); tell('hidden', 'It lies still for hours, and its spots look like patches of sun. Now leave it alone and feed.', { long: 6500 }); } else if (what === 'nurse') grunt(0.1); else if (what === 'nursed') { effects.signs('heart', data.x, data.y + 0.5, data.z, 0.1, 3); tell('nursed', 'From now on it follows you. If danger comes, raise your tail.', { long: 5600 }); } else if (what === 'whistle') { [0, 0.35].forEach((w) => sound.tone(1500, 2300, 0.26, 0.16, w)); ui.hint('Somebody whistles, and the dog turns back. On these islands dogs belong on a leash.', { long: 6500 }); } else if (what === 'found out') { bleat(data); } else if (what === 'safe') { sound.chime(2); ui.hint('Safe. An alligator can wait for a long time, so choose another spot to drink.', { long: 5200 }); } else if (what === 'run') { stamp(0); buzz(20); } else if (what === 'eat') {
    if (!p.tried.has(data.s.id)) { ui.hint(MENU[data.s.id]?.say ?? SEEDS, { long: 5200 }); }
    return false;
  } else if (what === 'hurt' && LOST[data.why]) { sound.hurt(); follow.shake = 0.9; buzz(120); ui.hint(LOST[data.why], { bad: true, long: 6500 }); } else return false;
  return true;
}

/** Small hoofs on rock, and splashes in the shallows. */
function tread(p, { effects, sound, ring }) {
  const foot = Math.floor(p.phase * (p.clip === 'run' ? 1 : 4));
  if (foot === p.foot || p.v < 0.15 || !/run|move|swim/.test(p.clip)) return;
  p.foot = foot;
  const k = clamp(p.v / 9, 0.1, 1);
  if (p.h < -0.03) { effects.splash(p.x, 0, p.z, 0.12 + 0.5 * k, 3 + Math.round(9 * k)); ring(p.x, p.z, 0.12 + 0.25 * k, -0.02 - 0.03 * k); sound.splash(0.05 + 0.3 * k); return; }
  sound.burst({ type: 'bandpass', from: 900, to: 420, q: 1.2, long: 0.05, loud: 0.05 + 0.3 * k });
  if (p.v > 4) effects.puff(p.x, p.h, p.z, 0.25, 2);
}

function show(dt, p, game) {
  const { effects, tell } = game;
  shine(dt, p, game);
  tread(p, game);
  if (!p.holes) return;
  crust(p, game);
  // good water that she knows glitters
  p.glitter = (p.glitter ?? 0) - dt;
  if (p.glitter <= 0) { p.glitter = 0.25; const h = hole(p); if (h.known && sweet(h) && flat(h, p) < h.r + 14) { const a = Math.random() * 6.3; const r = Math.sqrt(Math.random()) * h.r; const at = { x: h.x + Math.sin(a) * r, z: h.z + Math.cos(a) * r }; if (p.land.height(at.x, at.z) < 0) effects.add('spark', at.x, 0.03, at.z, { size: 0.06, fall: 0, vy: 0.08, life: 0.7, spin: 1 }); } }
  const w = (p.life.people ?? []).find((q) => flat(q, p) < 10 && !(q.v > 4));
  if (w && p.dog === null) tell('people', 'People are near. Food from their hands would teach you to wait at the road, where the cars are. Feeding you is against the law.', { long: 7000 });
  if (U.uDay.value < 0.1) tell('night', 'It is dark. Now drivers have to go slower here, because deer cross the road at night.');
}

/** The first hour of a day settles what the water is like. */
const day = (own, sips) => (story, dt, sun) => { const { player: p } = story; p.sips = sips; p.holes ??= holes(p, Math.min(2 + story.day, 6)); own?.(story, dt, sun); };
['kinds', 'hide', 'water', 'cross', 'lead', 'guard', 'nurse', 'bed'].forEach((k) => { goals[k].step = day(goals[k].step, ['water', 'cross', 'lead'].includes(k)); });

export default {
  name: 'Key deer', lives: 'Hides her fawn, browses leaves and berries, and tastes every hole for sweet water.',
  size: 0.92, main: ['bite', 'Browse'], back: 3.5, up: 1.35, look: 0.72, gap: 0.3,
  land: 2.4, water: 1.0, turn: 3.6, reach: 0.72, lunge: 0.55, cone: 1.0, width: 0.24,
  clip: 'eat', hit: 0.55, over: 1.25, meal: 1, hunger: 1 / 480, near: { all: 1, soar: 1 },
  front: 0.62, thick: 0.22, wide: 0.4, push: 0.4, mouth: () => [0.6, 0.2, 0.2], call: 'flag',
  fears: 'Cars, dogs without a leash, and water that turns salty', flight: 'Raise your tail, then run.', alone: true,
  changed: 'Salty holes have a white rim here, so that you can see them from afar. A real Key deer has to taste. Nobody seems to have written down that an alligator took a Key deer at the Blue Hole, but alligators do catch other white-tailed deer. Mothers of white-tailed deer have been seen driving hunters off or leading them away, but not every mother does it.',
  begin: 6.7, bed: [NIGHTFALL, 5], plan, goals, press, steer, sense, needs, heard, show,
  leaves: { keys: ['red_mangrove', 'white_mangrove', 'gumbo_limbo', 'key_thatch_palm', 'silver_palm', 'locustberry', GRASS] },
  rests: ({ player: p }) => p.still > 2 && p.h > 0.2 && p.leaves > 0.25 && p.fawn?.mode === 'heel' && p.fawn.away < 8,
  bodies: () => [FAWN.id, 'dog'],
  frees: sweep, // the rims go with her, and a new day lays new ones
  icons: {
    flag: '<path d="M6 20c0-5 1-8 3-10M9 10c-2-3-1-6 2-7 3 1 5 4 3 8-1 2-3 2-5-1zM15 14l4-2M15.500 17.500h4.500"/>',
    drop: '<path d="M12 3.500c3 4 5.500 7 5.500 10.500a5.500 5.500 0 0 1-11 0C6.500 10.500 9 7.500 12 3.500z"/>',
    salt: '<path d="M12 3.500c3 4 5.500 7 5.500 10.500a5.500 5.500 0 0 1-11 0C6.500 10.500 9 7.500 12 3.500zM4 4l16 16"/>',
    leafy: '<path d="M4 20c0-8 5-14 16-16-1 11-7 16-16 16zM4 20c4-5 8-8 12-11"/>',
    milk: '<path d="M12 20s-7-4.500-7-10a4 4 0 0 1 7-2.500A4 4 0 0 1 19 10c0 5.500-7 10-7 10z"/>',
    bound: '<path d="M3 17c3-7 7-9 11-6l3-4 3 2-3 3c0 3-2 4-5 3M6 14l-2 5M14 14l3 5"/>',
  },
  born(p) {
    const { life } = p;
    Object.assign(p, { low: 0, drunk: 0, gulps: 0, tried: new Set(), dog: null, foe: null, leaves: 0, says: 'call' });
    p.body.dry = 0.3;
    const bear = () => { p.fawn = fawn(p); p.on('fawn'); };
    if (life.herd.open) life.herd.open([FAWN.id, 'dog']).then(bear, () => {}); else bear(); // without a screen there is nothing to load
  },
  buttons(p, story) {
    const what = job(p);
    const c = p.fawn;
    const main = { taste: ['drop', 'Taste', { want: true }], drink: ['drop', 'Drink', { want: p.body.dry > 0.1 }], salty: ['salt', 'Too salty', { off: true }], nurse: ['milk', 'Nurse', { want: true }] }[what] ?? ['bite', 'Browse'];
    const says = p.state === 'call' ? p.says : word(p);
    const extra = { alarm: ['flag', 'Alarm', { want: true }], hide: ['leafy', 'Hide', { want: Boolean(p.hides) && p.leaves > THICK, off: p.leaves <= THICK }], hush: ['leafy', 'Hide', { off: true }], call: ['call', 'Call', { want: story.goal?.kind === 'nurse' && c?.mode === 'hide' && c.away < 16 }] }[says];
    return { main, second: ['bound', 'Run', { want: p.dog?.mode === 'chase', off: p.rest < 0.15 }], extra, ready: 0 };
  },
  ends: {
    road: () => ['A car hit you', 'Cars kill more Key deer than anything else does. On Big Pine Key drivers must go slowly, and even slower at night.'],
    dog: () => ['The dog caught you', 'Dogs without a leash chase and sometimes kill Key deer. Walk a dog on a leash there, always.'],
    eaten: () => ['The alligator caught you', 'The Blue Hole is deep and sweet, and an alligator lives in it. Every deer that drinks there has to look up often.'],
    found: () => ['The dog found your fawn', 'Dogs without a leash chase and sometimes kill Key deer, most easily the young ones. Walk a dog on a leash there, always.'],
    dry: () => ['You found no sweet water', 'Key deer cannot live without fresh water. After Hurricane Irma in 2017, sea water stood in many holes of these islands for months.'],
    hunger: () => ['You ran out of strength', 'Key deer eat more than 160 kinds of plants. Each gives a little, so they walk and browse all day.'],
    heat: () => ['It got too hot', 'At noon Key deer rest in the shade. They feed most in the early morning and in the evening.'],
  },
  lessons: { keys: ['An island is the whole world', 'In the 1940s fewer than 50 Key deer were left. In 1957 people made this refuge for them, and in 2020 there were about 750, on a few low islands and nowhere else. In 2016 a fly called screwworm killed 135 of them before it was stopped. Now the sea is rising, and it turns their water holes salty.', 'key_deer'] },
};
