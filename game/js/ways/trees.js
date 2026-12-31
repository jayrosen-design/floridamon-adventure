// Life in the trees, for any forest. sitter: owls and hawks that wait on a branch, drop on what moves below and glide on to the next tree. climber: woodpeckers and tree frogs that hang on the bark.
// A species says how high it lives, in metres above the ground: perch: [lowest, highest] or climb: [lowest, highest]. BRANCH and GIRTH in places/trees.js know the trees.
import { CHUNK, HALF } from '../land.js';
import { BRANCH, GIRTH, girth } from '../places/trees.js';
import { around, clamp, damp, turnTo } from '../util.js';

const awake = ([from, to], hour) => (from < to ? hour >= from && hour <= to : hour >= from || hour <= to);

/** The trees round a spot that a table knows. */
export function trees(life, x, z, reach, table) {
  const { land, flora } = life;
  const out = [];
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  for (let j = cell(z - reach); j <= cell(z + reach); j += 1) {
    for (let i = cell(x - reach); i <= cell(x + reach); i += 1) {
      const c = land.chunkAt(i, j);
      if (c) land.chunks[c.index].forEach((p) => { const { id } = flora.kinds[p.kind]; const t = { id, x: p.x * c.fx + c.ox, y: p.y, z: p.z * c.fz + c.oz, s: p.s, turn: p.turn, tone: p.tone }; if (table[id] && Math.hypot(t.x - x, t.z - z) < reach) out.push(t); });
    }
  }
  return out;
}

/** The bare spots on the limbs of the trees round a spot, where an owl or a hawk can stand. */
export const limbs = (life, x, z, reach) => trees(life, x, z, reach, BRANCH).flatMap((t) => { const [s, k] = [Math.sin(t.turn) * t.s, Math.cos(t.turn) * t.s]; return BRANCH[t.id].map(([bx, by, bz]) => ({ x: t.x + bx * k + bz * s, y: t.y + by * t.s, z: t.z + bz * k - bx * s, tree: t })); });

/** One step through the air towards a spot: a few beats, then a glide that sinks a little and swings up at the end. */
function fly(life, c, dt, g, speed) {
  const [dx, dz] = [g.x - c.x, g.z - c.z];
  const flat = Math.hypot(dx, dz);
  const before = c.yaw;
  c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), (flat < 4 ? 5 : 2.4) * dt);
  c.v = damp(c.v, Math.min(speed, 1 + flat * 1.3), 2.2, dt);
  const aim = g.y - (c.prey ? 0 : Math.min(2.4, flat * 0.13));
  c.vy = damp(c.vy, clamp(((aim - c.y) / Math.max(flat, 0.8)) * Math.max(c.v, 1.5), -6, 3.6), 4, dt);
  c.x += Math.sin(c.yaw) * c.v * dt;
  c.z += Math.cos(c.yaw) * c.v * dt;
  if (flat > 3 && c.y < 12) life.land.clearOf(c, 0.4);
  c.h = life.land.height(c.x, c.z);
  c.y = Math.max(Math.max(c.h, 0) + 0.12, c.y + c.vy * dt);
  c.pitch = damp(c.pitch, clamp(-c.vy * 0.12, -0.6, 0.6), 5, dt);
  c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.35, -0.9, 0.9), 5, dt);
  const beats = c.vy > 0.2 || c.v < speed * 0.5 || Math.sin(life.time * 1.3 + c.seed) > 0.1;
  life.play(c, beats ? 'move' : 'idle');
  const k = life.herd.kinds[c.s.wings]?.head.clips[c.clip];
  if (k) life.advance(c, dt / k.seconds);
  return Math.hypot(dx, g.y - c.y, dz);
}

function rest(life, c, dt, clip) { Object.assign(c, { v: 0, vy: 0, bend: 0, roll: 0 }); life.play(c, clip); life.advance(c, dt / life.length(c, clip)); }

// ---- on a branch ----
const crowded = (life, p) => Boolean(life.people?.some((w) => Math.hypot(w.x - p.x, w.z - p.z) < 5));

/** A free branch or a post of the boardwalk near a spot, or the top of a tree where no branch is known. */
function branch(life, c, x, z, reach) {
  const { rnd } = life;
  const [lo, hi] = c.s.perch;
  const free = (p) => { const d = Math.hypot(p.x - c.x, p.z - c.z); return d > 3 && !life.all.some((o) => o.spot && Math.hypot(o.spot.x - p.x, o.spot.z - p.z) < 1); };
  const rails = awake(c.s.day, life.hour) && rnd() < 0.4 ? (life.land.rails ?? []).filter((p) => Math.hypot(p.x - x, p.z - z) < reach && !crowded(life, p) && free(p)) : [];
  if (rails.length) return rnd.pick(rails);
  const list = limbs(life, x, z, reach).filter((p) => p.y > lo && p.y < hi && free(p));
  if (list.length) { const { x: px, y, z: pz } = rnd.pick(list); return { x: px, y, z: pz }; }
  const t = life.twig(x, z);
  return { x: t.x, y: t.y, z: t.z };
}

/** The nearest animal below that it would eat, out in the open. */
function below(life, c, player) {
  const { s } = c;
  let best = null;
  let near = s.sight;
  const look = (p, far) => { const d = Math.hypot(p.x - c.x, p.z - c.z) * far; if (d < near && p.y > -0.2 && p.y < c.y - 0.4) { near = d; best = p; } };
  if (s.eats.has(player.id) && player.alive && player.grace <= 0) look(player, 0.5 / Math.max(player.seen, 0.1));
  life.all.forEach((p) => { if (p !== c && p.alive && !p.keep && !p.air && s.eats.has(p.s.id)) look(p, 1); });
  return best;
}

function leave(life, c, to) { Object.assign(c, { spot: to, air: true, state: 'fly', t: 14, goal: null }); life.on('fly', c); }

export const sitter = {
  back(life, c) { leave(life, c, branch(life, c, c.x, c.z, 30)); },

  think(life, c, player) {
    const { rnd } = life;
    if (!c.spot) { c.spot = branch(life, c, c.x, c.z, 30); Object.assign(c, c.spot, { state: 'idle', t: rnd.range(4, 30) }); return true; }
    if (c.air || (c.state === 'eat' && c.t > 0)) return true;
    if (c.spot.rail && (crowded(life, c) || !awake(c.s.day, life.hour))) { leave(life, c, branch(life, c, c.x, c.z, 34)); return true; }
    if (!awake(c.s.day, life.hour)) { c.state = 'sleep'; return true; }
    if (c.goal) { leave(life, c, branch(life, c, c.goal.x, c.goal.z, 16)); return true; } // sent closer to the player
    c.state = 'idle';
    c.food -= 0.003;
    const prey = c.food < 0.7 ? below(life, c, player) : null;
    if (prey) {
      Object.assign(c, { prey, air: true, state: 'hunt', t: 6 });
      if (prey.warn) prey.warn(c);
    } else if (c.t <= 0) leave(life, c, branch(life, c, c.x, c.z, 34));
    return true;
  },

  step(life, c, dt) {
    if (!c.air) { c.pitch = 0; rest(life, c, dt, c.state === 'eat' ? 'eat' : 'idle'); return; }
    const { prey, s } = c;
    if (prey && (!prey.alive || c.t <= 0 || prey.y < -0.2)) { Object.assign(c, { prey: null, food: 0.6, t: 14 }); return; } // it got away under water
    const off = Math.hypot((prey ?? c.spot).x - c.x, (prey ?? c.spot).z - c.z);
    const d = fly(life, c, dt, prey ?? c.spot, prey ? s.run : s.walk);
    if (prey && d < 0.35 + (prey.reachable ?? 0.05)) {
      if (prey.hurt) prey.hurt(c); else { life.eaten(prey, c); life.on('catch', c, prey); }
      Object.assign(c, { prey: null, full: true, food: 1.5, spot: branch(life, c, c.x, c.z, 24), state: 'fly', t: 14 });
    } else if (prey && off < 2 && Math.abs(around(c.yaw, Math.atan2(prey.x - c.x, prey.z - c.z))) > 1.4) { // shot past it
      Object.assign(c, { prey: null, food: 0.62, state: 'fly', t: 14 });
      if (prey.hurt) prey.on('dodge', c); else life.on('miss', c, prey);
    } else if (!prey && d < 0.45) {
      Object.assign(c, c.spot, { air: false, state: c.full ? 'eat' : 'idle', t: c.full ? life.length(c, 'eat') : life.rnd.range(14, 45), full: false });
    } else if (!prey && c.t <= 0) { c.spot = branch(life, c, c.x, c.z, 34); c.t = 14; }
  },
};

// ---- on the bark ----
const foot = (tree) => Math.max(0, -tree.y); // how deep the trunk stands in the water
/** A spot on a trunk: up metres above its foot, on the side that looks to a. */
function bark(tree, up, a) { const r = girth(tree.id, up / tree.s) * tree.s; return { x: tree.x + Math.sin(a) * r, y: tree.y + up, z: tree.z + Math.cos(a) * r, r }; }
/** The highest spot on a trunk that this animal climbs to: no further than the trunk is known. */
const top = (c, tree) => Math.min(c.s.climb[1], GIRTH[tree.id].at(-1)[0] * tree.s);

function trunk(life, c, x, z, reach, away = null) {
  const list = trees(life, x, z, reach, GIRTH).filter((t) => t.s > 0.4 && Math.hypot(t.x - c.x, t.z - c.z) > (c.tree ? 3 : 0) && (!away || Math.hypot(t.x - away.x, t.z - away.z) > 10));
  if (!list.length) return null;
  const tree = life.rnd.pick(list);
  const up = life.rnd.range(foot(tree) + c.s.climb[0], top(c, tree));
  const side = c.tree ? Math.atan2(c.x - tree.x, c.z - tree.z) + life.rnd.range(-1, 1) : life.rnd() * 6.28;
  return { tree, up, side, ...bark(tree, up, side) };
}

export const climber = {
  /** After a visitor led it: by air to a trunk, or on foot to the nearest one and then up. */
  back(life, c) {
    if (c.s.wings) {
      const next = trunk(life, c, c.x, c.z, 34);
      if (next) { c.tree = next.tree; Object.assign(c, { next, air: true, state: 'fly', t: 14 }); life.on('fly', c); }
      return null;
    }
    const tree = trees(life, c.x, c.z, 26, GIRTH).filter((t) => t.s > 0.4).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
    if (!tree) return null;
    const up = foot(tree) + c.s.climb[0];
    return { x: tree.x, z: tree.z, near: girth(tree.id, up / tree.s) * tree.s + 0.25, done() { const side = Math.atan2(c.x - tree.x, c.z - tree.z); Object.assign(c, { tree, up, aim: up + 0.5, side, round: side, state: 'idle', t: 2 }); } };
  },

  think(life, c, player) {
    const { rnd } = life;
    const { s } = c;
    if (!c.tree) { const at = trunk(life, c, c.x, c.z, 26); if (at) Object.assign(c, at, { aim: at.up, round: at.side, state: 'idle', t: rnd.range(1, 8) }); return true; }
    if (c.air) return true;
    const danger = life.scared(c, player);
    if (danger) {
      const next = s.wings && trunk(life, c, c.x, c.z, 34, danger);
      if (next) { Object.assign(c, { next, air: true, state: 'fly', t: 14 }); life.on('fly', c); } else { c.state = 'flee'; c.t = 4; c.round = Math.atan2(c.tree.x - danger.x, c.tree.z - danger.z); c.aim = top(c, c.tree); } // round to the far side, and up
      return true;
    }
    if (!awake(s.day, life.hour)) { c.state = 'sleep'; c.aim = c.up; return true; }
    c.goal = null;
    c.food = Math.max(0, c.food - 0.0016);
    const prey = s.eats.size && c.food < 0.8 && life.all.find((p) => p.alive && !p.keep && s.eats.has(p.s.id) && Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < s.reach);
    if (prey) { life.eaten(prey, c); c.food = 1; c.state = 'eat'; c.t = life.length(c, 'eat'); return true; }
    if (c.t > 0) return true;
    const roll = rnd();
    const low = foot(c.tree) + s.climb[0];
    c.state = 'idle';
    c.t = rnd.range(2, 6);
    if (s.wings && (roll < 0.16 || c.up > top(c, c.tree) - 0.3)) {
      const next = trunk(life, c, c.x, c.z, 34);
      if (next) { Object.assign(c, { next, air: true, state: 'fly', t: 14 }); life.on('fly', c); }
    } else if (s.drums && roll < 0.6) { c.state = 'eat'; c.t = rnd.range(4, 9); } else if (roll < 0.9) {
      c.aim = clamp(c.up + (s.wings ? rnd.range(0.3, 1.5) : rnd.range(-0.7, 0.7)), low, top(c, c.tree));
      c.round = c.side + rnd.range(-0.7, 0.7);
    }
    return true;
  },

  step(life, c, dt) {
    const { s } = c;
    if (!c.tree) { rest(life, c, dt, 'idle'); return; }
    if (c.air) {
      const g = c.next;
      if (fly(life, c, dt, g, s.fly ?? 7) < 0.45 || c.t < -6) Object.assign(c, { tree: g.tree, up: g.up, aim: g.up, side: g.side, round: g.side, air: false, state: 'idle', t: life.rnd.range(1, 3), next: null });
      return;
    }
    // hitches up in short hops
    const pace = s.walk * (c.state === 'flee' ? 3 : 1) * (Math.sin(life.time * 9 + c.seed) > -0.1 ? 1 : 0) * dt;
    const still = c.state === 'eat' || (Math.abs(c.aim - c.up) < 0.01 && Math.abs(around(c.side, c.round)) < 0.02);
    if (!still) { c.up += clamp(c.aim - c.up, -pace, pace); c.side = turnTo(c.side, c.round, pace / 0.3); }
    const at = bark(c.tree, c.up, c.side);
    Object.assign(c, { x: at.x, y: at.y, z: at.z, h: c.tree.y });
    // some models were made on a trunk; others stand on their feet and are tilted onto it
    if (s.flat) { c.yaw = c.side + Math.PI; c.pitch = -Math.PI / 2; } else { c.yaw = c.side; c.pitch = 0; }
    rest(life, c, dt, c.state === 'eat' ? 'eat' : !still && life.has(c, 'move') ? 'move' : 'idle'); // eslint-disable-line no-nested-ternary
    if (s.drums && c.state === 'eat' && life.time > (c.knock ?? 0)) { c.knock = life.time + life.rnd.range(1.2, 2.4); life.on('knock', c); }
  },
};
