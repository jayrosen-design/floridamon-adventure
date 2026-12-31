// The Florida scrub-jay, a helper in its family: it digs up acorns, carries insects to the young, stands guard for the others, and sleeps in the oaks.
import { U } from '../light.js';
import { around, clamp, damp, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import { TWIG, caches, far, gather, late, leave, missed, sees, send, settle, stoop, tall, thing, warned } from './jay_nest.js';

const WING = 7.5; // metres a second: a little faster than the wild jays, so that you can catch up with them
const way = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
const ACORN = { id: 'myrtle_oak', feed: 0.5, far: 0 };

// ---- where to land ----
/** The best twig in a direction: a hop or two away, high, and sooner than others the one that matters now. */
function twig(p, dir, from = 2.2, to = 18, ideal = 7) {
  let best = null;
  let least = 1e9;
  const look = (q, more) => {
    const d = far(q, p);
    const off = Math.abs(around(dir, way(p, q)));
    const k = off * 7 + Math.abs(d - ideal) * 0.45 - Math.min(tall(q), 2.5) * 1.3 - more;
    if (d > from && d < to && off < (more ? 0.75 : 1) && k < least) { least = k; best = q; }
  };
  p.life.tops(p.x, p.z, to, TWIG).forEach((q) => { if (tall(q) > 0.6 && tall(q) < 7) look(q, 0); });
  if (best) best = { ...best, y: best.h + tall(best) * 0.88 }; // the highest leaf of all is too thin
  p.wish?.forEach((q) => look(q, 5.5));
  return best;
}

/** A spot on open sand ahead. */
function sand(p, d = 3) {
  const { land } = p.life;
  for (let i = 0; i < 9; i += 1) { const a = p.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35; const q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; if (land.height(q.x, q.z) > 0.1 && !p.life.tops(q.x, q.z, 0.6, (k) => k.top > 0.9).length) return q; }
  return { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d };
}

function off(p, goal, hold = false) {
  Object.assign(p, { air: true, perch: null, state: 'free', goal, hold, up: 0, turn: 0, look: 0, vy: 1.8, v: Math.max(p.v, 2.2), clip: 'move', mix: 0 });
  p.on('fly');
}

/** Deep between the leaves of the nearest bush. */
function cover(p) {
  const [q] = p.life.tops(p.x, p.z, 25, TWIG).filter((b) => tall(b) > 0.7);
  if (q) off(p, { x: q.x, y: q.h + clamp(tall(q) * 0.45, 0.25, 1.4), z: q.z, h: q.h, deep: true }); else off(p, null);
}

/** Is it time to hide: from a hunter, or from shots? */
export const danger = (p) => p.shy > p.life.time || p.life.all.some((c) => c.prey === p && (c.state === 'dive' || c.state === 'hunt'));

// ---- the buttons ----
/** What lies or runs within reach of the bill, or, from a twig, close enough to drop down on. */
function sense(p) {
  const { life, perch, load } = p;
  if (load && !load.own) return; // the bill is full
  const reach = perch ? 6 : 0.95;
  let best = 1e9;
  life.all.forEach((c) => {
    if (!p.can(c) && c !== p.nut) return;
    const d = far(c, p);
    const a = Math.abs(around(p.yaw, way(p, c)));
    if (d < reach && a < (d < 0.35 ? 3.2 : 1.1) && d + a * 0.3 < best) { best = d + a * 0.3; p.target = c; }
  });
  // an acorn in the sand: dug up when you stand by it, flown to when you sit above it
  if (!p.target) { const q = p.known.filter((c) => life.full(c) && far(c, p) < (perch ? 6 : 0.9) && (!perch || Math.abs(around(p.yaw, way(p, c))) < 0.6)).sort((a, b) => far(a, p) - far(b, p))[0]; if (q) p.target = { ...q, s: ACORN, size: 0, alive: true, sand: true }; }
  if (p.target) p.target.glow = perch ? 0.5 : 1;
}

function press(p, input) {
  const { target, perch } = p;
  p.push2 = input.held.second;
  if (input.took('main')) {
    if (p.air) Object.assign(p, { goal: sand(p, 2.5), hold: false });
    else if (perch?.nest && p.load) { Object.assign(p, { state: 'give', t: 0, done: false }); p.life.play(p, 'give', 0, true); } else if (perch) off(p, target ? { x: target.x, z: target.z, prey: target.sand ? null : target } : sand(p));
    else if (target?.sand) { Object.assign(p, { state: 'dig', t: 0, done: false, prey: target }); p.life.play(p, 'dig', 0, true); p.on('dig'); } else if (p.load) p.on('full');
    else { Object.assign(p, { state: 'attack', t: 0, done: false, prey: target }); p.life.play(p, 'peck', 0, true); p.on('attack'); }
  }
  if (input.took('second')) {
    if (danger(p) && !perch?.deep && !p.goal?.deep) cover(p);
    else if (p.air) { p.hold = true; p.up = 0.3; } else off(p, null, true); // where to is chosen with the stick of this very moment
  }
  return true;
}

// ---- the bill ----
/** What the bill holds is a thing of its own, so that everybody can see it. */
function take(p, c, own) {
  const { life } = p;
  const q = thing(life, 'acorn', { x: p.x, y: p.y, z: p.z }, { size: c.size || 1 });
  if (!c.sand) { q.s = { ...c.s, way: q.s.way }; q.air = c.s.wings !== undefined; } // a grasshopper stays a grasshopper
  if (c === p.nut) { q.s = c.s; life.all.splice(life.all.indexOf(c), 1); } else if (!c.sand) life.eaten(c, p);
  p.load = { c: q, s: c.s, own, t: 0 };
}

function drop(p) { if (!p.load) return; const i = p.life.all.indexOf(p.load.c); if (i >= 0) p.life.all.splice(i, 1); p.load = null; }

function carry(p, dt) {
  const { load } = p;
  if (!load) return;
  load.t += dt;
  const [s, k] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  // under the toes while it is hammered open, or else at the tip of the bill, which goes down for each of these movements
  const dip = { peck: 1 - clamp((p.t - 0.2) / 0.2), dig: 1, give: clamp(p.t / 0.3) }[p.clip] ?? 0;
  let [ahead, up] = [0.092 - 0.022 * dip, 0.148 - 0.1 * dip];
  if (p.clip === 'hammer') [ahead, up] = [0.05, 0.012]; else if (p.air) [ahead, up] = [0.112 * Math.cos(p.pitch), 0.004 - 0.112 * Math.sin(p.pitch)];
  Object.assign(load.c, { x: p.x + s * ahead, y: p.y + up, z: p.z + k * ahead, yaw: p.yaw + 1.57, pitch: 0, phase: 0 });
  if (p.clip === 'idle' && !p.air) p.phase = 0; // the head stays still, or the bill would leave its load behind
  if (load.own && load.t > load.own) drop(p);
}

function swallow(p, c, s) {
  p.food = Math.min(1, p.food + s.feed * p.hero.meal);
  p.on(c === p.nut ? 'peanut' : 'eat', { ...c, s, h: p.h });
}

/** Peck, dig, hammer, feed: each a short movement in which one moment counts. */
function busy(p, dt) {
  const { life, state, prey } = p;
  const { t } = p;
  life.advance(p, dt / life.length(p, p.clip));
  if (state === 'attack') {
    const d = prey?.alive ? far(prey, p) : 0;
    if (!p.done && prey?.alive) p.yaw = turnTo(p.yaw, way(p, prey), 14 * dt);
    p.v = t < 0.17 ? clamp((d - 0.1) / Math.max(0.17 - t, dt), 0, 6) : 0;
    if (!p.done && t >= 0.17) {
      p.done = true;
      if (!prey?.alive || d > 0.32) { p.on('miss', prey); if (prey?.alive) life.flee(prey, p); } else if (prey === p.nut) { take(p, prey, 2.4); swallow(p, prey, { ...prey.s, feed: 0.6 }); Object.assign(p, { state: 'hammer', t: 0 }); life.play(p, 'hammer', 0, true); } else { const keep = p.helps; take(p, prey, keep ? 0 : 0.7); if (keep) p.on('take', prey); else swallow(p, prey, prey.s); }
    }
    if (t > 0.46 && p.state === 'attack') p.state = 'free';
  } else if (state === 'dig') {
    p.yaw = turnTo(p.yaw, way(p, prey), 14 * dt);
    p.v = t < 0.6 && far(prey, p) > 0.2 ? 1.6 : 0; // hops up to it first
    if (!p.done && t > 1) { p.done = true; life.empty.set(prey.key, 1e9); take(p, prey, 9); }
    if (t > 1.3) { Object.assign(p, { state: 'hammer', t: 0 }); life.play(p, 'hammer', 0, true); }
  } else if (state === 'hammer') {
    p.v = 0;
    if (t > 2.4) { p.state = 'free'; if (p.load?.own === 9) { drop(p); swallow(p, prey, ACORN); } }
  } else if (state === 'give') {
    if (!p.done && t > 0.45 && p.load) {
      p.done = true;
      const c = p.nest.young.reduce((a, b) => ((a.full ?? 0) <= (b.full ?? 0) ? a : b));
      c.full = life.time + 45;
      p.gave = (p.gave ?? 0) + 1;
      p.on('fed', c);
      drop(p);
    }
    if (t > 1.4) p.state = 'free';
  }
}

// ---- moving ----
/** Hops on both feet, small ones when the push is light. */
function hop(p, dt, dir, push) {
  const { life, land } = p;
  const free = p.state === 'free';
  if (free) p.v = damp(p.v, push * p.hero.land * (p.rest < 0.08 ? 0.6 : 1) * (dir === null ? 1 : clamp(1.25 - Math.abs(around(p.yaw, dir)) * 0.55, 0.2, 1)), 9, dt);
  else if (p.state !== 'attack') p.v = 0;
  if (free && dir !== null) p.yaw = turnTo(p.yaw, dir, p.hero.turn * dt * (0.45 + 0.55 * push));
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (land.height(p.x, p.z) < 0.04) { const [sx, sz] = land.slope(p.x, p.z, 0.5); const g = Math.hypot(sx, sz) || 1; p.x += (sx / g) * 0.05; p.z += (sz / g) * 0.05; } // a jay does not wade
  land.clearOf(p, p.hero.width);
  p.h = land.height(p.x, p.z);
  let lift = 0;
  if (free) {
    const goes = p.v > 0.08;
    life.play(p, goes ? 'move' : 'idle');
    life.advance(p, (dt / life.length(p, p.clip)) * (goes ? clamp(p.v / 0.62, 0.6, 1.9) : 1));
    if (goes) lift = Math.max(0, Math.sin(((((p.phase * 3) % 1) - 0.4) / 0.6) * Math.PI)) * 0.06 * clamp(p.v / 1.2); // three hops in one round of the movement
  }
  p.y = damp(p.y, p.h + lift, lift || p.v > 0.08 ? 40 : 16, dt);
  p.pitch = damp(p.pitch, 0, 8, dt);
  p.roll = damp(p.roll, 0, 8, dt);
}

function sit(p, dt, dir, push) {
  const { life, perch, state } = p;
  p.x = damp(p.x, perch.x, 12, dt);
  p.y = damp(p.y, perch.y, 12, dt);
  p.z = damp(p.z, perch.z, 12, dt);
  p.v = 0;
  p.h = life.land.height(p.x, p.z);
  p.pitch = damp(p.pitch, 0, 9, dt);
  p.roll = damp(p.roll, 0, 9, dt);
  if (perch.nest) p.yaw = turnTo(p.yaw, perch.yaw, 8 * dt); else if (dir !== null && state === 'free') p.yaw = turnTo(p.yaw, dir, 3 * dt * push);
  if (state === 'free') life.play(p, p.guard && push < 0.1 ? 'watch' : 'idle');
  if (state === 'free' || state === 'call' || state === 'sleep') life.advance(p, dt / life.length(p, p.clip));
  // up here the bushes round about tell it where its acorns are
  if (!perch.nest && !perch.deep && !perch.told && p.still > 0.5) { perch.told = true; const old = new Set(p.known.map((c) => c.key)); const list = caches(p, p.x, p.z, 20).filter((c) => !old.has(c.key)); p.known.push(...list); p.on('recall', list.length); }
}

/** Short flights from bush to bush. A tap flies to the marked twig, a held button keeps low over the bushes, and letting go lands on the next twig ahead. Whoever steers aside chooses another one. */
function fly(p, dt, dir, push) {
  const { life, land } = p;
  p.up += dt;
  p.look = (p.look ?? 0) - dt;
  const on = p.push2 && p.hold && p.up > 0.3 && p.rest > 0.05;
  if (p.hold && p.up > 0.3 && !p.push2) p.hold = false;
  if (on) p.up = 0.31; // the time to come down counts from when it lets go
  if (p.look <= 0) {
    p.look = 0.12;
    const a = { x: p.x + Math.sin(p.yaw) * 2.2, z: p.z + Math.cos(p.yaw) * 2.2 };
    p.over = life.tops(a.x, a.z, 2, (k) => k.top > 0.9).reduce((m, q) => Math.max(m, tall(q) < 6 ? q.y : 0), land.height(a.x, a.z));
    if (on) p.goal = twig(p, p.yaw, 3, 16, 8);
    else if (!p.goal) p.goal = twig(p, dir ?? (p.up < 0.3 ? p.view : null) ?? p.yaw) ?? sand(p, 6);
    else if (dir !== null && push > 0.5 && p.up > 0.3 && !p.goal.deep && Math.abs(around(dir, way(p, p.goal))) > 0.9 && far(p, p.goal) > 1) { p.turn += 1; if (p.turn > 1) { const other = twig(p, dir); p.turn = 0; if (other) Object.assign(p, { up: 0.31, goal: other }); } } else p.turn = 0;
  }
  if (p.goal?.prey?.alive) Object.assign(p.goal, { x: p.goal.prey.x, z: p.goal.prey.z });
  const g = p.goal;
  const flat = g ? far(p, g) : 9;
  const y = g ? g.y ?? land.height(g.x, g.z) : 0;
  const before = p.yaw;
  let aim;
  if (on || !g) {
    if (dir !== null) p.yaw = turnTo(p.yaw, dir, 3 * dt * push);
    p.v = damp(p.v, WING, 3, dt);
    aim = (p.over ?? p.y) + 0.9 + 0.22 * Math.sin(life.time * 4.4); // up with a few beats, down with a glide
    p.rest = Math.max(0, p.rest - dt * 0.055);
  } else {
    p.yaw = turnTo(p.yaw, way(p, g), (flat < 3 ? 10 : 5) * dt);
    p.v = damp(p.v, clamp(flat * 2, 1.4, WING), 5, dt);
    aim = Math.max(y + Math.min(1.5, flat * 0.2), flat > 2.6 ? (p.over ?? 0) + 0.3 : 0);
  }
  const go = on || !g ? p.v * dt : Math.min(p.v * dt, flat);
  p.x += Math.sin(p.yaw) * go;
  p.z += Math.cos(p.yaw) * go;
  const trunk = land.clearOf(p, 0.15);
  p.h = land.height(p.x, p.z);
  p.vy = damp(p.vy, clamp((aim - p.y) * 3.4, -4, 4), 8, dt);
  p.y = Math.max(Math.max(p.h, 0) + 0.03, p.y + p.vy * dt);
  const slow = !on && flat < 1.3;
  p.pitch = damp(p.pitch, clamp(-p.vy * 0.13, -0.45, 0.45) - (slow ? 0.6 : 0), 8, dt);
  p.roll = damp(p.roll, clamp((-around(before, p.yaw) / Math.max(dt, 0.001)) * 0.22, -0.8, 0.8), 6, dt);
  const beat = p.vy > -0.5 || slow;
  life.play(p, slow ? 'brake' : beat ? 'move' : 'idle'); // eslint-disable-line no-nested-ternary
  const clip = life.herd.kinds[p.s.wings]?.head.clips[p.clip];
  life.advance(p, dt / (clip?.seconds ?? 0.2));
  if (beat && p.phase < (p.beat ?? 0)) p.on('flap');
  p.beat = p.phase;
  if (on || !g || ((flat > (trunk ? 0.9 : 0.16) || Math.abs(y - p.y) > 0.2) && p.up < 9)) return; // a thick trunk keeps it off the middle of the crown
  const perch = g.y === undefined ? null : g;
  Object.assign(p, { x: g.x, y, z: g.z, h: land.height(g.x, g.z), air: false, perch, goal: null, vy: 0, v: perch ? 0 : 0.5, clip: 'idle', phase: 0, mix: 0, still: 0 });
  p.on(perch ? 'perch' : 'land', perch);
  if (g.prey?.alive) { Object.assign(p, { state: 'attack', t: 0, done: false, prey: g.prey }); life.play(p, 'peck', 0, true); }
}

function steer(p, dt, dir, push, input) {
  p.dir = push > 0.2 ? dir : null;
  if ((p.state === 'dig' || p.state === 'hammer') && ((push > 0.6 && danger(p)) || input.held.second)) { p.state = 'free'; drop(p); } // danger comes first, but a stick that is still held is no reason
  if (['attack', 'dig', 'hammer', 'give'].includes(p.state)) busy(p, dt);
  else if (p.state === 'call' && !p.perch) p.life.advance(p, dt / p.life.length(p, p.clip));
  if (p.air) fly(p, dt, dir, push); else if (p.perch) sit(p, dt, dir, push); else hop(p, dt, dir, push);
  carry(p, dt);
}

/** Hidden or seen, and now and then a hawk that has seen us. */
function needs(p, dt) {
  const { life, nest, perch } = p;
  const { hour, time } = life;
  p.seen = perch?.deep ? Math.min(p.seen, 0.14) : Math.max(p.seen, 0.32); // only leaves hide a blue bird on white sand
  if (life.alarm?.r > 100 && far(life.alarm, p) < life.alarm.r) p.shy = time + 4; // shots: wait in the leaves until it is quiet
  gather(p);
  const foe = p.hunter ?? life.all.find((c) => c.prey === p && c.state === 'dive'); // its own hawk, or one that hunt.js sent
  if (foe) { // it comes round again for a bird that still sits in the open
    if (foe.prey !== p) { p.hunter = null; if (!perch?.deep) p.risk = 12; } else if (perch?.deep) { p.hunter = null; leave(life, foe, p); p.on('safe', foe); }
    return;
  }
  p.risk -= dt * (perch?.deep || p.guard ? 0 : 1);
  if (p.risk > 0 || p.grace > 0 || hour < 7.5 || hour > 18.8 || nest.hidden > time) return;
  const hawk = stoop(p);
  if (!hawk) return;
  p.hunter = hawk;
  p.risk = life.rnd.range(65, 100) / life.hunt.level.often;
  p.on('hawk', hawk);
}

// ---- the day ----
/** The watch: sit on a high twig near the nest, find what comes, and call before it is too late. */
function guard(story, dt) {
  const { player: p, life } = story;
  const { nest, perch } = p;
  const on = Boolean(perch) && !perch.deep && !perch.nest && far(p, nest) < 24 && p.y - p.h > 0.7;
  if (on !== Boolean(p.guard)) { p.guard = on; if (on) p.on('guard'); else { nest.guard = null; nest.watch = 0; } }
  p.wish = [nest.post];
  p.duty ??= { n: 0, wait: 5 };
  const d = p.duty;
  if (d.foe && (!life.all.includes(d.foe) || life.time - d.since > 50)) Object.assign(d, { foe: null, wait: 3 }); // something else got it first, or it went after other prey
  if (on) { nest.guard = p; nest.watch = life.time + 3; } // the others feed round whoever keeps watch
  if (d.foe) {
    if (d.foe.s.id === 'red_tailed_hawk' && !d.cried && far(d.foe, nest) < 58) { d.cried = true; p.on('cry', d.foe); }
    if (late(p, d.foe)) { const lost = missed(p, d.foe); p.on('late', { foe: d.foe, lost }); Object.assign(d, { foe: null, wait: 14, n: d.n + 1 }); } // what was missed comes again in another shape
  } else if (on) { d.wait -= dt; if (d.wait <= 0) Object.assign(d, { foe: send(p, d.n), cried: false, since: life.time }); }
  if (p.state !== 'call') p.told = false;
  else if (!p.told) {
    p.told = true;
    if (!on) return;
    if (d.foe && sees(p, d.foe)) { warned(p, d.foe); p.on('warned', d.foe); Object.assign(d, { foe: null, wait: 11, n: d.n + 1 }); story.did('guard'); if (story.goal?.kind !== 'guard') { p.guard = false; nest.watch = 0; nest.guard = null; } } else if (d.foe) p.on('where'); else { nest.hidden = life.time + 5; p.on('false'); }
  }
}

/** Insects and lizards go to the young, one at a time. */
function help(story) {
  const { player: p } = story;
  p.helps = p.food > 0.2; // whoever starves eats first, or it could not feed anyone
  p.wish = p.load ? [p.nest.rim] : null;
  if (p.gave) { p.gave = 0; story.did('feed'); p.helps = story.goal?.kind === 'feed' && p.food > 0.2; }
}

/** The nearest of the animals a jay would catch. */
function prey(p) { let best = null; let near = 45; p.life.all.forEach((c) => { const d = p.can(c) ? far(c, p) : 99; if (d < near) { near = d; best = c; } }); return near > 1.5 ? best : null; }
/** The last moment to call. Until then whoever keeps watch has to find the hunter alone. */
const close = ({ nest }, foe) => far(foe, nest) < (foe.s.id === 'red_tailed_hawk' ? 36 : 9);
const over = (q, up) => q && { x: q.x, y: q.y + up, z: q.z };

const goals = {
  eat: { mark: ({ player: p, life }) => { const q = p.known.filter(life.full).sort((a, b) => far(a, p) - far(b, p))[0]; return q ? (far(q, p) > 0.8 ? over(q, 0.2) : null) : p.air ? null : over(p.next ?? p.nest.post, 0.25); } }, // eslint-disable-line no-nested-ternary
  feed: { step: help, mark: ({ player: p }) => (p.load ? over(p.nest, 0.3) : over(prey(p), 0.2)) },
  guard: { step: guard, mark: ({ player: p }) => { const { foe } = p.duty ?? {}; if (!p.guard) return over(p.nest.post, 0.3); return foe && close(p, foe) ? over(foe, 0.3) : null; } },
  bed: { step: ({ player: p }) => { p.wish = [p.nest.roost]; }, mark: ({ player: p }) => (p.perch?.bed ? null : over(p.nest.roost, 0.6)) },
};

// ---- what the player hears, sees and reads ----
const CALL = 'florida_scrub_jay';
function heard(what, data, p, { g, view, sound, effects, follow, ui, tell, buzz }) {
  const [fx, fz] = [p.x + Math.sin(p.yaw) * 0.1, p.z + Math.cos(p.yaw) * 0.1];
  const loud = (c) => { const d = far(c, p); return [clamp(d / 80, 0.1, 0.7), (-Math.cos(follow.view) * (c.x - p.x) + Math.sin(follow.view) * (c.z - p.z)) / Math.max(d, 1)]; };
  const cry = (c) => { sound.spoke[c.s.id] = 0; sound.speak(c, view.camera.position, follow.view); };
  if (what === 'fly') sound.flap(0.4); else if (what === 'flap') sound.flap(0.13); else if (what === 'land') sound.burst({ type: 'lowpass', from: 300, to: 110, long: 0.07, loud: 0.12 }); else if (what === 'attack') sound.burst({ from: 1500, to: 700, long: 0.05, loud: 0.16 });
  else if (what === 'perch') { sound.flap(0.25); if (data.deep && !danger(p)) tell(data.bed ? 'bed' : 'deep', data.bed ? 'Deep in the oaks. A good place for the night.' : 'Deep among the leaves nobody sees you.'); else if (data.nest && !p.load) tell('nest', 'The nest. Bring an insect for the young.'); } else if (what === 'recall') { if (data) { sound.chime(1); tell('recall', 'You know these bushes. They tell you where you buried acorns last fall. Look for the sparkles in the sand.', { long: 6500 }); } else tell('none', 'No acorns near here. They lie only in bare, open sand.'); } else if (what === 'dig') { sound.burst({ type: 'lowpass', from: 900, to: 300, long: 0.5, loud: 0.3 }); effects.puff(fx, p.h, fz, 0.06, 4); tell('sand', 'Bare sand hides acorns well. Where no fire comes, leaves and bushes cover it, and the jays leave.', { long: 6500 }); } else if (what === 'take') { sound.eat(); buzz(25); ui.hint('Now to the nest with it. The young need insects.', { long: 3000 }); } else if (what === 'full') ui.hint('Your bill is full. Fly to the nest first.', { long: 2500 }); else if (what === 'fed') { sound.eat(); sound.chime(2); effects.signs('heart', data.x, data.y + 0.12, data.z, 0.03, 3); tell('fed', 'Parents and helpers all feed the young. With helpers, more of them grow up.', { long: 5500 }); } else if (what === 'peanut') { sound.eat(); ui.hint('A peanut from a visitor. It fills you, but young jays need insects. Feeding scrub-jays is against the law.', { long: 7000 }); } else if (what === 'hawk') { sound.voice(CALL, 0.2, 0, { most: 1.6, rate: 1.12, loud: 1.3 }); sound.hurt(); cry(data); buzz(60); ui.hint('Hawk! The bird on watch calls. Dive for cover!', { bad: true, long: 3500 }); } else if (what === 'safe') ui.hint('Hidden. The hawk gives up.', { long: 2600 }); else if (what === 'guard') { sound.chime(1); tell(`guard${g.day}`, 'You are on watch. Turn slowly. Look at the sky and at the sand, and call when you see a hunter.', { long: 6500 }); } else if (what === 'cry') sound.voice(data.s.id, ...loud(data), { most: 2.6 }); else if (what === 'warned') { sound.voice(CALL, 0.3, 0.3, { most: 2, rate: 1.06 }); effects.signs('spark', p.x, p.y + 0.2, p.z, 0.03, 4); ui.hint(data.s.id === 'red_tailed_hawk' ? 'In time! Everyone dives into the leaves.' : 'In time! The family scolds the snake until it turns back.', { long: 4200 }); } else if (what === 'where') ui.hint('Something is coming. Turn until you see it, then call.', { bad: true, long: 3000 }); else if (what === 'false') ui.hint('Nothing there. All dive for cover and lose time to eat.', { long: 3500 }); else if (what === 'late') { cry(data.foe); const snake = data.foe.s.id !== 'red_tailed_hawk'; ui.hint(snake ? (data.lost ? 'Too late. The snake took one of the young.' : 'Too late. The parents drove the snake away at the last moment.') : 'Too late. The hawk dives at your family!', { bad: true, long: 4500 }); } else return false; // eslint-disable-line no-nested-ternary
  return true;
}

/** Sparkles over remembered acorns and on the twig that a tap would fly to. On a twig the view turns with the bird. */
function show(dt, p, { effects, follow }) {
  const { life, perch } = p;
  p.view = follow.view;
  if (perch && !perch.nest && p.state !== 'sleep') { if (follow.free === 0) p.yaw = turnTo(p.yaw, follow.view, 8 * dt); else follow.view += around(follow.view, p.yaw) * (1 - Math.exp(-3.2 * dt)); } else if (perch) follow.view += around(follow.view, p.yaw + 0.8) * (1 - Math.exp(-1.6 * dt));
  if (perch?.nest) { // from close by, and with the leaves in front held aside
    follow.near = damp(follow.near, 0.42, 9, dt); // eslint-disable-line no-param-reassign
    U.uGap.value.set(p.nest.x, p.nest.y + 0.06, p.nest.z, 0.34);
  }
  if (p.guard && follow.free > 0.5) follow.tilt = damp(follow.tilt, -0.2, 1.5, dt); // eyes on the sky
  p.glint = (p.glint ?? 0) - dt;
  if (p.glint > 0 || p.state === 'sleep') return;
  p.glint = 0.09;
  p.next = p.air ? p.goal : twig(p, p.dir ?? p.view);
  const n = p.next;
  if (n && n.y !== undefined) effects.add('spark', n.x + (Math.random() - 0.5) * 0.12, n.y + 0.1 + Math.random() * 0.08, n.z + (Math.random() - 0.5) * 0.12, { size: 0.045, vy: 0.12, fall: 0, life: 0.5, spin: 1 });
  const list = p.known.filter((c) => life.full(c) && far(c, p) < 16 && (far(c, p) < 1.5 || Math.abs(around(follow.view, way(p, c))) < 0.7)); // where the player looks
  const c = list[Math.floor(Math.random() * list.length)];
  if (!c) return;
  const [x, z, size] = [c.x + (Math.random() - 0.5) * 0.1, c.z + (Math.random() - 0.5) * 0.1, 0.06 + far(c, p) * 0.013];
  effects.add('spark', x, c.y + size * 0.6, z, { size, fall: 0, life: 1.1, spin: 1.2 });
  effects.add('dust', x, c.y + size * 0.6, z, { size: size * 0.8, fall: 0, life: 1.1, tone: -0.7, strong: 2.4 }); // a dark spot behind it, or nobody would see it on white sand
}

function buttons(p, story) {
  const { perch, target } = p;
  const kind = story.goal?.kind;
  const gives = Boolean(perch?.nest && p.load);
  const main = gives ? ['give', 'Feed', { want: true }] : perch ? ['down', target && !target.sand ? 'Pounce' : 'Down', { want: Boolean(target) && kind !== 'guard' }] : p.air ? ['down', 'Land'] : target?.sand ? ['dig', 'Dig', { want: true }] : ['peck', 'Peck', { off: !target }]; // eslint-disable-line no-nested-ternary
  const flee = danger(p) && !perch?.deep;
  const up = { bed: !perch?.bed, eat: !target && (perch ? perch.told || perch.deep : !p.known.some(p.life.full)), feed: p.state === 'free' && p.load && !perch?.nest, guard: !perch && !p.guard }[kind] || (perch && !target && !p.guard && typeof p.dir === 'number'); // from the ground the way there leads through the air, and on a twig the stick alone does nothing
  const { foe } = p.duty ?? {};
  return { main, second: flee ? ['cover', 'Cover', { want: true }] : ['fly', 'Fly', { want: Boolean(up) }], extra: ['call', kind === 'guard' && p.guard ? 'Warn' : 'Call', { want: Boolean(p.guard && foe && close(p, foe) && sees(p, foe)), hidden: p.air }] };
}

export default {
  name: 'Florida scrub-jay', size: 1, main: ['peck', 'Peck'], back: 1.05, up: 0.3, look: 0.13, far: 1.9, high: 0.62, gap: 0.1,
  land: 2.1, water: 2.1, turn: 8, reach: 0.3, lunge: 0.6, cone: 1.1, width: 0.08,
  clip: 'peck', hit: 0.17, over: 0.46, meal: 0.55, hunger: 1 / 300, near: { all: 0.8, soar: 0.8 }, air: WING,
  front: 0.1, thick: 0.12, wide: 0.12, push: 0.06, wake: 0, mouth: () => [0, 0, 0], home: 'oaks', call: 'call',
  lives: 'Digs up acorns, feeds the young, keeps watch and defends the family land.',
  fears: 'Hawks, snakes at the nest and house cats', flight: 'Dive into a bush!',
  begin: 7.2, bed: [19.2, 6],
  plan: (n) => [
    eat(n, `Find ${n} meals`, 'Fly up to a high twig and look around. From there you remember where your acorns lie.'),
    { kind: 'feed', need: n, text: `Feed the young ${n} times`, hint: 'Catch grasshoppers and lizards, and carry each one to the nest.', nice: 'Good helper' },
    { kind: 'guard', need: Math.min(n - 1, 4), text: 'Keep watch for your family', hint: 'Fly to the marked twig. Look for hawks and snakes, and warn the others in time.', nice: 'All safe' },
    bed('Sleep in the oaks', 'When the sun goes down, fly to your family in the thick oaks.'),
  ],
  icons: {
    peck: '<path d="M4 7c3-4 9-4 11 0l1 2 5 7-8-4c-4 0-8-1-9-5zM8 7.300v.1M6 20h12"/>',
    dig: '<path d="M3 16c3-1 5 3 9 3s6-4 9-3M8 4l4 9 4-9M12 13v2"/>',
    down: '<path d="M4 20h16M12 4v11M7 10.500L12 15.500l5-5"/>',
    give: '<path d="M3 15c2 5 16 5 18 0M6 15l3-5 3 5 3-5 3 5M12 3v4M9.500 5h5"/>',
    cover: '<path d="M12 21v-5M12 16c-6 0-9-2-9-5 0-2 2-3 3-3 0-3 3-5 6-5s6 2 6 5c1 0 3 1 3 3 0 3-3 5-9 5z"/>',
  },
  ends: {
    eaten: (by) => (by.s.id === 'red_tailed_hawk' ? ['The hawk was faster', 'Hawks hunt the jays that sit in the open. That is why one of the family always keeps watch.'] : ['A bobcat caught you', 'On the ground a jay is slow. House cats that roam outside catch scrub-jays too. Indoors they do no harm.']),
    hunger: () => ['You ran out of food', 'Scrub-jays need bare sand for their acorns and open scrub full of insects. Planned fires bring both back.'],
  },
  born(p) {
    p.known = []; p.risk = p.life.rnd.range(35, 55); p.nest = settle(p);
    // a visitor left a peanut on the sand
    const q = p.life.land.find(p.life.rnd, p.nest.x, p.nest.z, 13, 26, (h, x, z) => h > 0.8 && p.life.land.matAt(x, z) < 0.1); if (q) p.nut = thing(p.life, 'peanut', { x: q.x, y: q.h + 0.008, z: q.z });
  },
  sense, press, steer, needs, goals, buttons, heard, show,
  rests: ({ player: p }) => Boolean(p.perch?.bed),
};
