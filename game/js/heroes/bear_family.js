// A mother bear's two cubs, four months old, and the big male they climb away from.
// p.cubs: they follow her, up a trunk too. p.sent: the tree she sent them up. p.male: he walks to the cubs, looks up at them and leaves again.
import { SPECIES } from '../species.js';
import { around, clamp, damp, turnTo } from '../util.js';
import { cling, crawl, leave, mount, same, trunks } from './bear_climb.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const SAFE = 2.6; // m up a trunk: here a big bear lets a cub be
const DEEP = -0.24; // a cub swims from here on

/** Where a cub belongs: up a tree (how high), or null for the ground beside its mother. */
function perch(c) {
  const m = c.follow;
  if (flat(c, m) > 45) return null; // she has gone on
  if (m.sent) return { tree: m.sent, up: Math.min(m.sent.top, 5 + c.nth * 1.3) };
  if (m.perch && m.tree && m.up - 1.3 - c.nth > 0.4) return { tree: m.tree, up: m.up - 1.3 - c.nth * 0.95 };
  return null;
}

const CUB = {
  id: 'florida_black_bear_cub', kind: 'walk', wet: true, fearless: true, zone: [-9, 9], like: [0, 2], walk: 1.1, run: 4.4, swim: 0.9, sight: 5, far: 34, feed: 0, reach: 0.4, eats: new Set(), size: [0.42, 0.46],
  way: {
    think(life, c) {
      if (c.grip > 0) return true; // on the bark
      const m = c.follow;
      const to = perch(c);
      if (to) { Object.assign(c, { goal: { x: to.tree.x, z: to.tree.z }, state: 'go', hurry: 2 }); if (flat(c, to.tree) < to.tree.r + 0.75) mount(c, to.tree); return true; }
      const at = c.lure ?? c.at; // c.lure: what smells better than its mother. c.at: a place at her belly
      const near = at ? flat(c, at) < 0.35 : flat(c, m) < c.gap + 0.7;
      const does = !near ? null : { sleep: 'sleep', nurse: 'eat', meal: 'eat', stand: 'sit' }[c.lure ? 'meal' : m.state] ?? (m.perch ? 'sit' : null); // she is up there, too low to follow
      if (does) { Object.assign(c, { state: 'eat', t: 9, goal: null }); life.play(c, does); if (c.at || c.lure) c.yaw = turnTo(c.yaw, Math.atan2((c.lure ?? m).x - c.x, (c.lure ?? m).z - c.z), 0.15); return true; }
      if (c.state === 'eat') c.state = 'idle';
      if (at) Object.assign(c, { goal: at, state: 'go', hurry: 0.7 }); else life.follow(c);
      return true;
    },
    step(life, c, dt) {
      if (c.grip > 0 || c.tree) {
        const to = perch(c);
        const want = to && same(to.tree, c.tree) ? to.up : 0;
        const speed = clamp((want - c.up) * 2, -1.1, 1.3);
        c.up = Math.max(0.1, c.up + speed * dt);
        if (c.follow.perch && same(c.follow.tree, c.tree)) c.side += around(c.side, c.follow.side + (c.nth ? 0.8 : -0.8)) * Math.min(1, dt * 1.5); // out from under her feet
        cling(c, dt);
        crawl(life, c, speed, dt);
        if (want < 0.2 && c.up < 0.25) leave(c);
        return;
      }
      c.h = life.land.height(c.x, c.z);
      const swims = c.h < DEEP;
      life.walk(c, dt, swims ? CUB.swim : Math.min(CUB.run, CUB.walk * (1 + (c.hurry ?? 0) * 1.3)));
      life.land.clearOf(c, 0.08);
      c.y = damp(c.y, Math.max(c.h, DEEP), swims ? 4 : 14, dt);
      life.lean(c, dt);
      life.step(c, dt, c.v > 1.5);
    },
  },
};

/** Two cubs beside her. Their body is loaded only for a bear. */
export function litter(p) {
  const { life } = p;
  const come = () => {
    p.cubs = [0, 1].map((nth) => { const a = p.yaw + Math.PI + (nth ? 0.6 : -0.6); return life.add(CUB, p.x + Math.sin(a) * 1.5, p.z + Math.cos(a) * 1.5, { keep: true, young: true, follow: p, nth, gap: 1.1 + nth * 0.5, grip: 0, yaw: p.yaw }); });
    p.on('cubs');
  };
  if (life.herd.open) life.herd.open([CUB.id]).then(come, () => {}); else come(); // without a screen there is nothing to load
}

/** A cub that lost sight of her comes out of the bushes behind her. */
export function gather(p, dt) {
  p.cubs.forEach((c) => {
    c.lost = !c.tree && !c.lure && flat(c, p) > 18 ? (c.lost ?? 0) + dt : 0; // eslint-disable-line no-param-reassign
    if (c.lost > 7) { const a = p.yaw + Math.PI + c.nth * 0.6 - 0.3; Object.assign(c, { x: p.x + Math.sin(a) * 9, z: p.z + Math.cos(a) * 9, lost: 0 }); }
  });
}

/** Her call: back from what is not good for them, down from the tree, or up the nearest one. */
export function call(p) {
  const lured = p.cubs.filter((c) => c.lure && flat(c, p) < 26);
  if (lured.length) { lured.forEach((c) => { c.lure = null; }); p.on('back'); return; } // eslint-disable-line no-param-reassign
  if (p.sent) { if (!p.male) { p.sent = null; p.on('down'); } else if (flat(p.male, p) < 16 && p.cubs.every((c) => c.up > SAFE)) { p.male.stage = 'leave'; p.on('told'); } return; }
  if (!p.male) return;
  const [tree] = trunks(p.life, p.x, p.z, 9, 0.26);
  if (tree) { p.sent = tree; p.on('up'); } else p.on('bare');
}

// ---- the male ----
const MALE = {
  ...SPECIES.florida_black_bear, fearless: true, day: null,
  way: {
    think: () => true, // step does it all
    step(life, c, dt) {
      const { p } = c;
      if (life.time - p.seenTo > 1) c.stage = 'leave'; // free roam let her go: no harm comes to her while nobody plays her
      const low = p.cubs.filter((k) => !(k.grip > 0 && k.up > 1.2)).sort((a, b) => flat(a, c) - flat(b, c))[0];
      const to = c.stage === 'leave' ? c.home : low ?? p.sent ?? p.cubs[0];
      const d = flat(to, c);
      const stop = c.stage !== 'leave' && !low && d < (to.r ?? 0.3) + 1.6;
      c.goal = stop ? null : { x: to.x, z: to.z };
      if (c.stage === 'come' && stop) { c.stage = 'look'; c.t = 6; p.on('looks', c); }
      if (c.stage === 'look') { c.t -= dt; if (c.t <= 0) c.stage = 'leave'; if (low) c.stage = 'come'; }
      if (c.stage === 'come' && low && d < 1.6 && p.grace <= 0) { // too late: the cubs save themselves, and she stood in his way
        [p.sent] = trunks(life, low.x, low.z, 30, 0.26);
        c.stage = 'leave';
        p.lose('male', c);
      }
      const near = low && d < 13;
      life.walk(c, dt, near && c.stage === 'come' ? 2.6 : 1.5);
      life.land.clearOf(c, 0.3);
      c.y = damp(c.y, Math.max(c.h, -0.6), 14, dt);
      life.lean(c, dt);
      if (c.stage === 'look') { c.yaw = turnTo(c.yaw, Math.atan2(to.x - c.x, to.z - c.z), 2 * dt); life.play(c, 'stand'); life.advance(c, dt / life.length(c, 'stand')); } else { c.state = 'go'; life.step(c, dt, c.v > 2.2); }
      c.scent.x = c.x; c.scent.z = c.z; c.scent.h = c.h; // his smell comes with him
      if (c.stage === 'leave') c.off = (c.off ?? 0) + dt;
      const gone = c.stage === 'leave' && ((flat(c, p) > 34 && flat(c, p.cubs[0]) > 30) || (c.off > 45 && flat(c, p) > 16)); // out of sight, or held up by a pond
      if (gone) { life.all.splice(life.all.indexOf(c), 1); p.larder.splice(p.larder.indexOf(c.scent), 1); p.male = null; p.on('gone'); }
    },
  },
};

/** He comes from far off, with the wind if he can, so that she smells him long before she sees him. */
export function visit(p) {
  const { life, land } = p;
  const at = land.find(life.rnd, p.x, p.z, 46, 58, (h, x, z) => h > -0.3 && !land.clearOf({ x, z }, 1), 200) ?? { x: p.x + 50, z: p.z, h: 0 };
  const scent = { kind: 'male', stays: true, x: at.x, z: at.z, h: at.h };
  p.larder.push(scent);
  p.male = life.add(MALE, at.x, at.z, { keep: true, own: true, size: 1.22, tone: 0.86, yaw: Math.atan2(p.x - at.x, p.z - at.z), stage: 'come', p, scent, kin: p, home: { x: at.x + (at.x - p.x) * 2, z: at.z + (at.z - p.z) * 2 } });
}
