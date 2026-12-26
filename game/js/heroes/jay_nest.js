// The home of the jay you play: a nest with three young low in an oak, the family round it, acorns in the sand, and the hunters that come by.
import { SPECIES } from '../species.js';
import { around } from '../util.js';

export const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const tall = (q) => q.y - q.h;
export const TWIG = (k) => k.top > 1.2 && !k.float; // strong enough to carry a bird, as for the wild jays
const JAY = 'florida_scrub_jay';
const HAWK = 'red_tailed_hawk';
const SNAKE = 'eastern_indigo_snake';
const WIDE = 2.4; // m from one buried acorn to the next

// ---- things that only lie or sit there ----
const STILL = { think: () => true, step() {} };
/** The young doze until somebody with food may be near. */
const CHICK = {
  think: () => true,
  step(life, c, dt, player) {
    const near = far(player, c) < 3 || life.all.some((p) => p.s.id === JAY && !p.keep && !p.air && far(p, c) < 0.4);
    const wants = near && player.state !== 'sleep' && !(c.full > life.time);
    life.play(c, wants ? 'eat' : 'idle');
    life.advance(c, dt / (wants ? 1.2 : 2.4));
  },
};
/** Puts a thing with a body of its own into the world. It counts as a jay in the guide, and nobody hunts it. */
export function thing(life, body, at, more = {}, way = STILL) {
  const c = life.add({ ...SPECIES[JAY], wings: body, way }, at.x, at.z, { air: true, keep: true, size: 1, tone: 1, yaw: life.rnd() * 6.28, ...more });
  c.y = at.y;
  return c;
}

/** A place on the edge of the nest, looking in. */
const rim = (nest, a) => ({ x: nest.x + Math.sin(a) * 0.085, y: nest.y + 0.066, z: nest.z + Math.cos(a) * 0.085, h: nest.h, nest: true, yaw: a + Math.PI });

/** Nest, young, brothers, sisters and parents, and the oaks where all of them sleep. */
export function settle(p) {
  const { life, land } = p;
  const oaks = life.tops(p.x, p.z, 60, (k) => k.id === 'myrtle_oak');
  const oak = oaks.find((q) => q.d > 9 && tall(q) > 1.9 && tall(q) < 3.4) ?? oaks.reduce((a, b) => (tall(a) > tall(b) ? a : b));
  const a = Math.atan2(p.x - oak.x, p.z - oak.z);
  const at = { x: oak.x + Math.sin(a) * 0.6, y: oak.h + Math.min(1.3, tall(oak) * 0.58), z: oak.z + Math.cos(a) * 0.6 }; // on the side that is open to the sand
  const nest = thing(life, `${JAY}_nest`, at, { h: oak.h, calm: 0, hidden: 0, watch: 0, perch: { x: oak.x, z: oak.z } }); // taken: no other bird sits on this oak
  nest.young = [0, 1, 2].map((i) => { const b = a + (i - 1) * 1.5; return thing(life, `${JAY}_young`, { x: at.x + Math.sin(b) * 0.018, y: at.y + 0.022, z: at.z + Math.cos(b) * 0.018 }, { yaw: b, phase: i * 0.31, size: 0.92 + i * 0.05, lead: nest }, CHICK); });
  nest.rim = rim(nest, a);
  // the thickest group of oaks near the nest is where the family sleeps
  const near = oaks.filter((q) => q !== oak && far(q, at) < 26 && far(q, at) > 5 && tall(q) > 1);
  const thick = (q) => near.reduce((n, o) => n + (far(o, q) < 3.5 ? tall(o) : 0), 0);
  const bed = near.reduce((b, q) => (thick(q) > thick(b) ? q : b), near[0] ?? oak);
  nest.roost = { x: bed.x, y: bed.h + tall(bed) * 0.45, z: bed.z, h: bed.h, deep: true, bed: true };
  // the post: a high twig with a wide view, near the nest
  const posts = life.tops(at.x, at.z, 15, TWIG).filter((q) => far(q, at) > 3 && tall(q) < 3);
  const high = posts.reduce((b, q) => (q.y > b.y ? q : b), posts[0] ?? oak);
  nest.post = { ...high, y: high.h + tall(high) * 0.88 };
  const f = life.byId[JAY];
  if (f) f.count = 4; // two parents and two more helpers: with you a family of five
  for (let i = 0; i < 4; i += 1) { const s = land.find(life.rnd, at.x, at.z, 2, 9, (h) => h > 0.6) ?? at; life.add(SPECIES[JAY], s.x, s.z, { lead: nest }); }
  // grasshoppers are what jays bring to their young most of all, and only this animal needs them here
  const HOPPER = 'american_bird_grasshopper';
  const come = () => { if (life.byId[HOPPER]) return; const q = { id: HOPPER, count: 6, plenty: 1 }; life.fauna.push(q); life.byId[HOPPER] = q; };
  if (life.herd.open) life.herd.open([HOPPER, `${JAY}_nest`, `${JAY}_young`, 'acorn', 'peanut']).then(() => { life.herd.dress(`${JAY}_flying`); come(); }); else come();
  return nest;
}

/** The family stays one family: whoever comes in from beyond belongs to it. Now and then one of them brings something to the nest. */
export function gather(p) {
  const { life, nest } = p;
  const family = life.all.filter((c) => c.s === SPECIES[JAY] && !c.keep);
  family.forEach((c) => { c.lead = nest; }); // eslint-disable-line no-param-reassign
  if (life.time < (nest.next ?? 8) || nest.hidden > life.time || nest.scold?.until > life.time || life.hour > 18.8 || p.perch?.nest) return;
  nest.next = life.time + life.rnd.range(16, 30);
  const c = family.find((q) => !q.air && !q.perch && q !== nest.guard && far(q, nest) < 45);
  if (c) Object.assign(c, { air: true, prey: null, state: 'fly', t: 12, brain: far(c, nest) / 6 + 5, v: 1.5, goal: rim(nest, Math.atan2(c.x - nest.x, c.z - nest.z)) }); // stays for some seconds before it thinks of something else
}

// ---- acorns ----
/** Last autumn's acorns round a spot. They lie only in open sand: under bushes and litter a jay cannot bury or find them. */
export function caches({ life }, x, z, r) {
  const { land } = life;
  const list = [];
  const bushes = life.tops(x, z, r + 2, (k) => k.top > 0.9);
  const [i, j, n] = [Math.round(x / WIDE), Math.round(z / WIDE), Math.ceil(r / WIDE)];
  for (let a = i - n; a <= i + n; a += 1) {
    for (let b = j - n; b <= j + n; b += 1) {
      const k = Math.abs(Math.sin(a * 127.1 + b * 311.7) * 43758.5) % 1; // the same places every day
      const [px, pz] = [(a + (k * 7 % 1) - 0.5) * WIDE, (b + (k * 13 % 1) - 0.5) * WIDE];
      const q = { key: `sand ${a} ${b}`, x: px, y: land.height(px, pz), z: pz, d: Math.hypot(px - x, pz - z) };
      if (k < 0.34 && q.d < r && q.y > 0.8 && land.matAt(px, pz) < 0.6 && land.coverAt(px, pz, 0) < 0.2 && life.full(q) && !bushes.some((o) => far(o, q) < 0.75)) list.push(q);
    }
  }
  return list.sort((p, q) => p.d - q.d);
}

// ---- hunters ----
const find = (life, id) => life.all.find((c) => c.s.id === id && !c.keep && !c.den);

/** A hawk that has seen you in the open comes down in a long slant. It is always announced: the bird on watch calls first. */
export function stoop(p) {
  const { life, nest } = p;
  const { rnd } = life;
  const hawk = find(life, HAWK) ?? life.add(SPECIES[HAWK], p.x + 90, p.z);
  const d = far(hawk, p);
  if (d < 36) return false; // too close to be seen in time: another moment
  if (d > 75) { const a = p.yaw + rnd.range(-0.9, 0.9); Object.assign(hawk, { x: p.x + Math.sin(a) * 75, z: p.z + Math.cos(a) * 75, y: p.y + 20 }); }
  Object.assign(hawk, { air: true, tree: null, state: 'dive', prey: p, t: 3, food: 0.7 });
  nest.hidden = life.time + 9;
  const guard = nest.guard?.s && nest.guard !== p ? nest.guard : life.all.find((c) => c.lead === nest && !c.keep);
  if (guard) life.on('call', guard, hawk);
  return hawk;
}

/** It lost sight of us and climbs away. */
export function leave(life, c, from) {
  const a = Math.atan2(c.x - from.x, c.z - from.z) + 0.4;
  Object.assign(c, { state: 'up', brain: 1, prey: null, alt: 26, food: 0.8, centre: { x: from.x + Math.sin(a) * 75, z: from.z + Math.cos(a) * 75 } });
}

/** While you keep watch: by turns a hawk glides in and a snake comes over the sand. Returns what the watch is about to see. */
export function send({ life, nest }, n) {
  const { rnd } = life;
  if (n % 2 === 0) {
    const hawk = find(life, HAWK) ?? life.add(SPECIES[HAWK], nest.x + 90, nest.z);
    const a = rnd() * 6.28;
    Object.assign(hawk, { x: nest.x + Math.sin(a) * 78, z: nest.z + Math.cos(a) * 78, y: nest.y + 9, yaw: a + Math.PI, air: true, tree: null, state: 'glide', brain: 40, prey: null, food: 0.9, alt: nest.y + 6, centre: { x: nest.x, z: nest.z }, wide: 5 });
    return hawk;
  }
  const snake = find(life, SNAKE) ?? life.add(SPECIES[SNAKE], nest.x + 30, nest.z);
  const at = life.land.find(rnd, nest.x, nest.z, 14, 18, (h, x, z) => h > 0.5 && life.land.matAt(x, z) < 0.5) ?? { x: nest.x + 15, z: nest.z };
  Object.assign(snake, { x: at.x, z: at.z, h: life.land.height(at.x, at.z), state: 'go', goal: { x: nest.x, z: nest.z }, t: 90, brain: 90, hurry: 2.2, prey: null, bound: false, clip: 'move' });
  snake.y = snake.h;
  return snake;
}

/** How near a hunter has to be before a call helps, and how near is too late. */
const REACH = { [HAWK]: [62, 16], [SNAKE]: [22, 1.7] };

/** Can the bird on watch see it, and is it time to call? */
export const sees = (p, foe) => far(foe, p.nest) < REACH[foe.s.id][0] && Math.abs(around(p.yaw, Math.atan2(foe.x - p.x, foe.z - p.z))) < 1.05;
export const late = ({ nest }, foe) => far(foe, nest) < REACH[foe.s.id][1];

/** Called in time: from a hawk all dive for cover, a snake is scolded until it turns away. */
export function warned({ life, nest }, foe) {
  if (foe.s.id === HAWK) { nest.hidden = life.time + 8; nest.calm = nest.hidden + 40; leave(life, foe, nest); return; }
  nest.scold = { foe, until: life.time + 9 };
  const a = Math.atan2(foe.x - nest.x, foe.z - nest.z);
  Object.assign(foe, { goal: { x: nest.x + Math.sin(a) * 34, z: nest.z + Math.cos(a) * 34 }, t: 30, brain: 25, hurry: 3 });
}

/** Not called in time: the hawk goes for one of the family, the snake for the young. Returns who was lost, if anybody was yet. */
export function missed({ life, nest }, foe) {
  if (foe.s.id === HAWK) {
    const list = life.all.filter((c) => c.lead === nest && !c.keep && !c.perch?.deep);
    if (list.length) Object.assign(foe, { state: 'dive', brain: 1, prey: life.rnd.pick(list), t: 2 }); else leave(life, foe, nest);
    return foe.prey;
  }
  Object.assign(foe, { goal: { x: nest.x + 34, z: nest.z }, t: 30, brain: 25, hurry: 2 });
  if (nest.young.length < 2) return null; // the last one is defended by the whole family
  const c = nest.young.pop();
  life.eaten(c, foe);
  return c;
}
