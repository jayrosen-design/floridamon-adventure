// The life of small birds that live on pine trunks: they hitch upwards, peck, and fly low to the next tree. At dusk the red-cockaded family goes home, each bird into a hole of its own.
import { CHUNK, HALF } from '../land.js';
import { around, clamp, damp, lerp, TAU, turnTo } from '../util.js';

// where the middle of the trunk lies and how thick it is, in the models of the two pines: [height, x, z, radius]
const LONGLEAF = [[0, 0, 0, 0.37], [2, 0.02, 0.02, 0.35], [5, 0.085, 0.035, 0.335], [8, 0.121, 0.055, 0.33], [11, 0.037, 0.093, 0.33], [14, -0.054, 0.126, 0.33]];
const TRUNK = { longleaf_pine: LONGLEAF, cavity_pine: LONGLEAF, rockland_pine: [[0, 0, 0, 0.186], [1.5, 0.096, -0.042, 0.135], [3, 0.152, -0.052, 0.135], [4, 0.143, 0, 0.127], [5, 0.094, 0.091, 0.127], [6, 0.026, 0.143, 0.124]], pine_snag: [[0, 0, 0, 0.186], [1.5, 0.073, 0.018, 0.122], [3, 0.095, 0.05, 0.12], [4, 0.07, 0.09, 0.105], [5, 0.03, 0.14, 0.08]], slash_pine: [[0, 0, 0, 0.38], [2, 0.04, -0.02, 0.345], [5, 0.088, -0.04, 0.34], [8, 0.043, -0.017, 0.34], [11, -0.058, 0.075, 0.34], [14, -0.048, 0.071, 0.325]] };
const TOP = 13.5; // the crown begins above
const high = (tree) => Math.min(TOP, TRUNK[tree.id].at(-1)[0]);
const HOLE = 11.2; // the hole of a cavity_pine, on the side its model calls east

/** A spot on the bark: up metres above the foot (for a tree as tall as its model), a = the side it looks to, out = how far from the middle, as a share of the radius. */
function bark(tree, up, a, out = 1) {
  const list = TRUNK[tree.id];
  const i = clamp(list.findIndex(([h]) => h > up), 1, list.length - 1);
  const [p, q] = [list[i - 1], list[i]];
  const t = clamp((up - p[0]) / (q[0] - p[0]));
  const [mx, mz, r] = [1, 2, 3].map((k) => lerp(p[k], q[k], t));
  const [s, c] = [Math.sin(tree.turn), Math.cos(tree.turn)];
  return { x: tree.x + (mx * c + mz * s + Math.sin(a) * r * out) * tree.s, y: tree.y + up * tree.s, z: tree.z + (mz * c - mx * s + Math.cos(a) * r * out) * tree.s };
}

/** The pines of some kinds round a spot. */
function pines(life, x, z, reach, kinds) {
  const { land, flora } = life;
  const out = [];
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  for (let j = cell(z - reach); j <= cell(z + reach); j += 1) {
    for (let i = cell(x - reach); i <= cell(x + reach); i += 1) {
      const c = land.chunkAt(i, j);
      if (c) land.chunks[c.index].forEach((p) => { const { id } = flora.kinds[p.kind]; if (p.s < 0.5 || !kinds.includes(id)) return; const t = { id, x: p.x * c.fx + c.ox, y: p.y, z: p.z * c.fz + c.oz, s: p.s, turn: p.turn }; t.d = Math.hypot(t.x - x, t.z - z); if (t.d < reach) out.push(t); });
    }
  }
  return out;
}

function hold(c, tree, up, a, out = 1) { Object.assign(c, { tree, up, aim: up, side: a, air: false, v: 0, vy: 0, pitch: 0, roll: 0, yaw: a }, bark(tree, up, a, out)); }

/** Off to another tree: goal = { tree, up, a, out }. */
function leave(life, c, goal) { Object.assign(c, { goal, air: true, state: 'fly', t: 25, vy: 0 }); life.on('fly', c); }

function next(life, c, away = null) {
  const { rnd } = life;
  const near = c.lead?.alive && c.lead.tree ? c.lead.goal?.tree ?? c.lead.tree : null; // the family keeps together
  let list = pines(life, near?.x ?? c.x, near?.z ?? c.z, near ? 14 : 34, c.s.trunks).filter((t) => Math.hypot(t.x - c.x, t.z - c.z) > 3);
  if (away) list = list.filter((t) => Math.hypot(t.x - away.x, t.z - away.z) > 12);
  if (!list.length) return;
  const tree = rnd.pick(list);
  leave(life, c, { tree, up: rnd.range(2.5, Math.min(7, high(tree))), a: Math.atan2(c.x - tree.x, c.z - tree.z) + rnd.range(-0.9, 0.9) });
}

export default {
  back(life, c) { next(life, c); if (c.air) c.tree = c.goal.tree; },

  think(life, c, player) {
    const { rnd, hour } = life;
    const { s } = c;
    if (!c.tree || c.air) return true;
    const night = hour < s.day[0] || hour > s.day[1];
    const low = c.y - Math.max(c.h, 0) < 4;
    const big = player.alive && player.s.far > 60 && low && Math.hypot(player.x - c.x, player.z - c.z) < 5 * player.seen ? player : null;
    const danger = c.state === 'sleep' ? null : life.scared(c, player) ?? big;
    if (danger) { next(life, c, danger); return true; }
    if (night) {
      if (c.state === 'sleep' || c.state === 'fly') return true;
      if (s.roost) {
        const taken = life.all.filter((o) => o !== c && o.s === s).map((o) => (o.goal?.tree ?? o.tree)).filter((t) => t?.id === s.roost).map((t) => `${t.x},${t.z}`);
        const home = pines(life, c.x, c.z, 130, [s.roost]).filter((t) => !taken.includes(`${t.x},${t.z}`)).sort((p, q) => p.d - q.d)[0];
        if (home) { leave(life, c, { tree: home, up: HOLE, a: home.turn + TAU / 4, home: true }); return true; }
      }
      c.state = 'sleep'; life.play(c, 'idle');
      return true;
    }
    if (c.state === 'sleep') { hold(c, c.tree, c.up, c.side); c.state = 'idle'; c.t = rnd.range(1, 6); }
    if (c.t > 0) return true;
    const roll = rnd();
    if (roll < 0.45) { c.state = 'graze'; life.play(c, 'eat'); c.t = rnd.range(4, 9); } else if (roll < 0.85 && c.up < high(c.tree)) { c.state = 'go'; c.aim = Math.min(high(c.tree), c.up + rnd.range(0.4, 1.8)); c.turnBy = rnd.range(-0.5, 0.5); c.t = 3; life.play(c, 'idle'); } else next(life, c);
    return true;
  },

  step(life, c, dt) {
    const { rnd } = life;
    c.h = life.land.height(c.x, c.z);
    if (!c.tree) { // just arrived in the world: on the nearest trunk
      const tree = pines(life, c.x, c.z, 40, c.s.trunks).sort((p, q) => p.d - q.d)[0];
      if (tree) hold(c, tree, rnd.range(2, Math.min(9, high(tree))), rnd() * TAU); else c.y = c.h;
      return;
    }
    if (!c.air) {
      if (c.up < c.aim - 0.01) { // up in short hops
        c.hop = (c.hop ?? 0) + dt * 3.2;
        const k = c.hop % 1;
        if (k < 0.45) { c.up = Math.min(c.aim, c.up + dt * 0.62); c.side += c.turnBy * dt; }
        Object.assign(c, bark(c.tree, c.up, c.side), { yaw: c.side });
      } else if (c.state === 'go') { c.state = 'idle'; c.t = rnd.range(0.5, 3); }
      life.advance(c, dt / life.length(c, c.clip));
      return;
    }
    const g = c.goal;
    const to = bark(g.tree, g.up, g.a, 1);
    const [dx, dy, dz] = [to.x - c.x, to.y - c.y, to.z - c.z];
    const flat = Math.hypot(dx, dz);
    const before = c.yaw;
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), (flat < 4 ? 9 : 5) * dt);
    c.v = damp(c.v, clamp(flat * 1.6, 1.6, 8.5), 3, dt);
    // bursts of beats with the wings shut between them: the path rises and falls
    const wave = flat > 4 ? Math.sin(life.time * 7 + c.seed) : 0;
    c.vy = damp(c.vy, clamp((dy / Math.max(flat, 1)) * c.v * 1.6 + wave * 1.5, -5, 4.5), 6, dt);
    const k = Math.min(1, (c.v * dt) / Math.max(flat, 0.01));
    if (flat > 3) { c.x += Math.sin(c.yaw) * c.v * dt; c.z += Math.cos(c.yaw) * c.v * dt; } else { c.x += dx * k; c.z += dz * k; }
    c.y = Math.max(c.y + c.vy * dt, Math.max(c.h, 0) + 0.6);
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.13, -0.7, 0.5) - (flat < 1.5 ? 0.6 : 0), 7, dt);
    c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.2, -0.9, 0.9), 6, dt);
    life.play(c, 'fly');
    if (wave > -0.5) life.advance(c, dt / life.length(c, 'fly'));
    if ((flat < 0.25 && Math.abs(dy) < 0.3) || c.t < 0) {
      hold(c, g.tree, g.up, g.a, g.home ? 0 : 1);
      Object.assign(c, { goal: null, state: g.home ? 'sleep' : 'idle', t: rnd.range(1, 4) });
      life.play(c, 'idle');
    }
  },
};
