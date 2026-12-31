// The neighbours of a barred owl: the hollow it lives in, the young that sit in the branches round it, the mate, a raccoon, the small birds that scold it by day, and the great horned owl.
import { BRANCH, girth } from '../places/trees.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, smooth, turnTo } from '../util.js';
import { limbs, trees } from '../ways/trees.js';
import { wing } from './osprey_family.js';

const NONE = new Set();
const HOLLOWS = { old_cypress: 1, bald_cypress: 1 }; // trees that grow old and thick enough for a hollow
const LIP = 0.43; // m from the bark to the edge of the hollow, see tools/sculpt/hollow.py
const mine = { think: () => true, step() {} };
/** Things that belong to the player's own story. They are drawn with the body named as wings, and carry the name of the owl, so nobody meets a "hollow" as an animal. */
const part = (wings, way = mine) => ({ ...SPECIES.barred_owl, kind: 'walk', wings, eats: NONE, way });
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const seconds = (life, c, body) => life.herd.kinds[body]?.head.clips[c.clip]?.seconds ?? 1;
const gone = (life, c) => { c.alive = false; const i = life.all.indexOf(c); if (i >= 0) life.all.splice(i, 1); }; // eslint-disable-line no-param-reassign
const sun = (hour) => hour > 6.5 && hour < 19.6;
export const dark = (hour) => hour > 20.4 || hour < 5.4;

/** How far one can fly from a tree in one direction before the next trunk. */
function open(land, tree, a) {
  for (let far = 2.4; far < 15; far += 0.5) if (land.clearOf({ x: tree.x + Math.sin(a) * far, z: tree.z + Math.cos(a) * far }, 0.4)) return far;
  return 15;
}

/** The hollow is in the nearest great cypress, on the side with the most room to fly. The young sit in the branches near it. */
export function home(p) {
  const { life } = p;
  const [x, z] = life.place.start.barred_owl ?? [p.x, p.z];
  const from = near(p, { x, z }) < 30 ? { x, z } : p;
  const by = (o) => (a, b) => near(a, o) - near(b, o);
  const [tree] = trees(life, from.x, from.z, 150, HOLLOWS).filter((t) => t.s > 0.78).sort(by(from));
  if (!tree) { p.home = { x: p.x, y: p.y, z: p.z, nests: [], lip: null }; return; }
  let [side, most] = [0, -1];
  for (let i = 0; i < 16; i += 1) { const a = (i / 16) * 6.283; const far = open(p.land, tree, a) + Math.min(open(p.land, tree, a - 0.4), open(p.land, tree, a + 0.4)); if (far > most) { most = far; side = a; } }
  const up = 5.6;
  const r = girth(tree.id, up / tree.s) * tree.s;
  const at = (far, high) => ({ x: tree.x + Math.sin(side) * far, y: Math.max(tree.y, 0) + up + high, z: tree.z + Math.cos(side) * far });
  const lip = { ...at(r + LIP, 0.05), hollow: true, face: side };
  const free = (s) => { const h = Math.max(p.land.height(s.x, s.z), 0); return s.tree.s > 0.55 && s.y - h > 1.7 && s.y - h < 8 && near(s, lip) > 4; };
  const list = limbs(life, tree.x, tree.z, 34).filter(free).sort((a, b) => Math.abs(near(a, lip) - 10) - Math.abs(near(b, lip) - 10));
  const nests = list.length ? [list[0], list.find((s) => near(s, list[0]) > 4)].filter(Boolean) : [];
  p.home = { ...at(r - 0.05, 0), side, tree, lip, nests: nests.map((s) => { const a = Math.atan2(s.tree.x - s.x, s.tree.z - s.z); return { seat: s, tree: s.tree, spot: { x: s.x + Math.sin(a) * 0.42, y: s.y + 0.01, z: s.z + Math.cos(a) * 0.42 }, in: a }; }) };
}

// ---- the young ----
const thick = (tree) => 0.17 * tree.s + (BRANCH[tree.id] && tree.id === 'strangler_fig' ? 0.25 : 0);
/** One that lost its hold flutters down, and climbs back up with bill and claws. */
const YOUNG = {
  think: () => true,
  step(life, c, dt, p) {
    const { nest } = c;
    const d = near(c, p);
    const night = dark(life.hour) || !sun(life.hour);
    const low = Math.max(life.land.height(c.x, c.z), -0.04);
    const side = Math.atan2(c.x - nest.tree.x, c.z - nest.tree.z);
    c.full = Math.max(0, c.full - dt);
    c.meal = Math.max(0, c.meal - dt);
    c.cry -= dt;
    const begs = c.full <= 0 && night && p.alive;
    let clip = 'idle';
    let pace = 1;
    if (c.state === 'fall') {
      clip = 'beg';
      c.vy = Math.max(-3.4, c.vy - 7 * dt); // half spread wings slow it down
      c.y += c.vy * dt;
      c.x += Math.sin(side) * 0.5 * dt; c.z += Math.cos(side) * 0.5 * dt;
      if (c.y <= low) { Object.assign(c, { y: low, state: 'ground', t: 4.5 }); p.on('down', c); }
    } else if (c.state === 'ground') {
      clip = 'beg';
      c.y = low;
      const foe = p.coon?.alive && ['sneak', 'climb'].includes(p.coon.state);
      if (c.t <= 0 && !foe) { // to the foot of its tree
        const gap = near(c, nest.tree) - thick(nest.tree) - 0.12;
        clip = 'move';
        c.yaw = turnTo(c.yaw, side + Math.PI, 4 * dt);
        c.x -= Math.sin(side) * 0.4 * dt; c.z -= Math.cos(side) * 0.4 * dt;
        if (gap < 0.05) Object.assign(c, { state: 'climb', yaw: side + Math.PI });
      }
    } else if (c.state === 'climb') {
      clip = 'climb';
      c.y += 0.42 * dt;
      const to = nest.spot.y - c.y;
      if (to < 0.02) { const k = 1 - Math.exp(-3 * dt); c.x += (nest.spot.x - c.x) * k; c.z += (nest.spot.z - c.z) * k; c.y = nest.spot.y; clip = 'move'; if (near(c, nest.spot) < 0.05) { Object.assign(c, { ...nest.spot, state: 'idle', cry: 1 }); p.on('back', c); } }
    } else {
      const look = d < 45 && p.alive ? Math.atan2(p.x - c.x, p.z - c.z) : nest.in + Math.PI + 0.6 * Math.sin(life.time * 0.23 + c.seed);
      c.yaw = turnTo(c.yaw, look, 1.6 * dt);
      if (c.meal > 0) { clip = 'eat'; pace = 1.6; } else if (begs && p.fish && d < 40) clip = 'beg'; else if (!night) clip = 'sleep'; else if (c.cry > -0.1 && c.cry < 1.2 && begs) clip = 'beg';
    }
    if (c.cry <= 0) { c.cry = p.fish && d < 45 ? life.rnd.range(1.7, 3.2) : life.rnd.range(4.5, 9); if (begs && c.meal <= 0 && d < 62 && c.state !== 'climb') p.on('beg', c); }
    life.play(c, clip);
    life.advance(c, (dt * pace) / seconds(life, c, 'barred_owl_young'));
  },
};

/** Lets one of the young slip off its branch. */
export function slip(p, c) { Object.assign(c, { state: 'fall', vy: 0.6, full: Math.max(c.full, 6) }); p.fell = (p.fell ?? 0) + 1; p.on('slip', c); }

// ---- the mate ----
const MATE = {
  think: () => true,
  step(life, c, dt, p) {
    if (c.goal) {
      const far = Math.hypot(near(c, c.goal), c.y - c.goal.y);
      c.air = true;
      wing(life, c, c.goal, clamp(1.2 + far * 0.7, 1.5, 7.2), far < 5 ? 5 : 2.6, dt);
      if (far > 3 && c.y < 12) life.land.clearOf(c, 0.4);
      c.t -= dt;
      if (far < 0.6 || c.t < -20) Object.assign(c, { ...c.goal, tree: null, goal: null, air: false, v: 0, vy: 0, clip: 'idle', mix: 0 });
      return;
    }
    c.pitch = damp(c.pitch, 0, 6, dt); c.roll = damp(c.roll, 0, 6, dt);
    if (c.sing > 0) { c.sing -= dt; life.play(c, 'call'); } else if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0) { c.sing = 3; life.play(c, 'call', 0, true); p.on('answer', c); } } else life.play(c, dark(life.hour) || !sun(life.hour) ? 'idle' : 'sleep');
    if (near(c, p) < 32) c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 1.5 * dt);
    life.advance(c, dt / seconds(life, c, 'barred_owl'));
  },
};

/** The mate hunts in another part of the forest: near enough to hear a call. */
export function pair(p) {
  const { life } = p;
  const at = limbs(life, p.home.x, p.home.z, 62).filter((s) => { const h = Math.max(p.land.height(s.x, s.z), 0); return s.y - h > 2 && s.y - h < 12 && near(s, p.home) > 26 && near(s, p) > 24; });
  const s = at.length ? life.rnd.pick(at) : { x: p.home.x + 8, y: p.home.y + 2, z: p.home.z + 8 };
  p.mate = Object.assign(life.add({ ...SPECIES.barred_owl, kind: 'walk', eats: NONE, way: MATE }, s.x, s.z, { keep: true, hiss: true, state: 'idle', size: 1.06, tone: 1.03 }), { y: s.y, seat: { x: s.x, y: s.y, z: s.z } }); // the female is the bigger one
}

/** Puts the hollow and the young into the world, as soon as their bodies are loaded. */
export function settle(p) {
  const { life, home: at } = p;
  const { kinds } = life.herd;
  if (p.nest || !at.lip || !kinds.owl_hollow || !kinds.barred_owl_young) return;
  const put = (s, spot, more) => Object.assign(life.add(s, spot.x, spot.z, { keep: true, hiss: true, state: 'idle', tone: 1, size: 1, ...more }), { y: spot.y });
  p.nest = put(part('owl_hollow'), at, { air: true, yaw: at.side });
  p.young = at.nests.map((nest, i) => put(part('barred_owl_young', YOUNG), nest.spot, { nest, air: true, yaw: nest.in + Math.PI, size: 0.97 + i * 0.05, full: i * 6, meal: 0, cry: 2 + i * 3, vy: 0 }));
}

// ---- the raccoon ----
/** It comes over the ground and climbs well. An owl that swoops at it drives it away. */
const PROWLER = {
  think: () => true,
  step(life, c, dt, p) {
    const { young } = c;
    const { tree, spot } = young.nest;
    c.age += dt;
    c.noise -= dt;
    if (c.state === 'flee') {
      c.pitch = damp(c.pitch, 0, 8, dt);
      life.walk(c, dt, c.s.run);
      c.y = damp(c.y, Math.max(c.h, -0.1), 6, dt);
      life.step(c, dt, true);
      if (c.t <= 0 || near(c, p) > 60) gone(life, c);
      return;
    }
    if (c.noise <= 0) { c.noise = life.rnd.range(1.4, 2.2); p.on('prowl', c); }
    const foot = thick(tree) + 0.2;
    if (c.state === 'sneak') {
      c.goal = { x: tree.x, z: tree.z };
      life.walk(c, dt, 0.85);
      c.y = Math.max(c.h, -0.12);
      life.step(c, dt);
      if (near(c, tree) < foot + 0.45 || c.age > 60) { c.state = 'climb'; c.side = Math.atan2(c.x - tree.x, c.z - tree.z); }
      return;
    }
    // up the trunk
    c.y += 0.34 * dt;
    Object.assign(c, { x: damp(c.x, tree.x + Math.sin(c.side) * foot, 5, dt), z: damp(c.z, tree.z + Math.cos(c.side) * foot, 5, dt), yaw: turnTo(c.yaw, c.side + Math.PI, 5 * dt), pitch: damp(c.pitch, -1.45, 4, dt), v: 0 });
    life.play(c, 'move');
    life.advance(c, dt / 0.8);
    if (young.state === 'ground') { c.state = 'sneak'; c.y = Math.max(c.h, 0); c.pitch = 0; return; }
    if (c.y > spot.y - 0.5) { c.tries -= 1; if (young.state === 'idle') { slip(p, young); p.on('close', c); } repel(p, c); }
  },
};

/** The raccoon has had enough. */
export function repel(p, c) {
  const { life } = p;
  const a = Math.atan2(c.x - p.x, c.z - p.z);
  Object.assign(c, { state: 'flee', t: 12, prey: null, goal: life.land.find(life.rnd, c.x + Math.sin(a) * 45, c.z + Math.cos(a) * 45, 0, 25, (h) => h > -0.1) ?? { x: c.x + Math.sin(a) * 50, z: c.z + Math.cos(a) * 50 } });
}

function raccoon(p, dt) {
  const { life } = p;
  if (p.coon || p.night < 2 || !p.given || !p.young?.length || !life.herd.kinds.raccoon) return;
  p.prowl = (p.prowl ?? 16) - dt;
  if (p.prowl > 0) return;
  const young = p.young.find((c) => c.state === 'idle');
  if (!young) return;
  const at = life.land.find(life.rnd, young.x, young.z, 17, 24, (h) => h > -0.1, 80) ?? { x: young.x + 18, z: young.z };
  p.coon = Object.assign(life.add({ ...SPECIES.raccoon, eats: NONE, way: PROWLER, zone: [-0.7, 9] }, at.x, at.z, { keep: true, hiss: true }), { state: 'sneak', young, age: 0, noise: 0, tries: 1, sure: 1 });
  p.on('coon', p.coon);
}

// ---- the great horned owl ----
/** It hoots first. Then it sits and listens: whoever flies, walks or calls now is found. Whoever keeps still is not. */
const HUNTER = {
  think: () => true,
  step(life, c, dt, p) {
    c.age += dt;
    c.here += dt;
    c.past = Math.max(0, c.past - dt);
    if (p.state === 'sleep' || !p.alive || !dark(life.hour)) { if (c.state !== 'leave') { c.state = 'leave'; c.prey = null; } }
    const d = near(c, p);
    if (c.state === 'hunt') {
      c.air = true;
      const straight = { x: c.x + Math.sin(c.yaw) * 20, y: c.y + 1, z: c.z + Math.cos(c.yaw) * 20 };
      wing(life, c, c.past > 0 ? straight : { x: p.x, y: p.y + 0.2, z: p.z }, 10, 1.7, dt);
      if (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < 1.25 && c.past <= 0) {
        c.past = 3;
        c.tries -= 1;
        if (p.perch?.hollow) c.tries = 0; else if (p.swerve > 1.15) p.on('dodge', c); else p.hurt(c);
      }
      if (c.tries <= 0 || c.age > 26) { Object.assign(c, { state: 'leave', prey: null }); p.on('gaveup', c); }
      return;
    }
    if (c.state === 'leave') {
      c.air = true;
      wing(life, c, { x: c.x + Math.sin(c.yaw) * 30, y: 15, z: c.z + Math.cos(c.yaw) * 30 }, 9.5, 1, dt);
      if (d > 85) gone(life, c);
      return;
    }
    // it listens
    const loud = p.state === 'call' ? 0.9 : p.air ? 0.4 : clamp(p.v / 0.4) * 0.3; // eslint-disable-line no-nested-ternary
    c.eye = clamp(c.eye + dt * (loud > 0.05 ? loud * smooth(75, 25, d) * smooth(3.5, 6, c.here) : -0.14));
    if (c.eye >= 1 && p.grace <= 0) { Object.assign(c, { state: 'hunt', prey: p, age: 0, air: true, v: 7, vy: 1.2, clip: 'move', mix: 0 }); p.on('owl', c); return; }
    if (c.goal) {
      const far = Math.hypot(near(c, c.goal), c.y - c.goal.y);
      c.air = true;
      wing(life, c, c.goal, clamp(1.4 + far * 0.7, 1.6, 9), far < 6 ? 4.5 : 2.2, dt);
      if (far < 0.8 || c.age > 24) { Object.assign(c, { ...c.goal, tree: null, goal: null, air: false, v: 0, vy: 0, clip: 'idle', mix: 0, pitch: 0, roll: 0, hoot: 1.2 }); }
      return;
    }
    life.play(c, 'idle');
    life.advance(c, dt / seconds(life, c, 'great_horned_owl'));
    c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 0.8 * dt);
    c.hoot -= dt;
    if (c.hoot <= 0) { c.hoot = 7.5; c.hoots += 1; if (c.hoots < 4) p.on('hoot', c); }
    if (c.hoots === 1 && c.hoot < 2.5) { c.hoots = 2; const s = roost(p, c, 17, 27); if (s) { c.goal = s; c.age = 0; } } // closer
    if (c.hoots >= 4) { c.state = 'leave'; p.on('gone', c); }
  },
};

/** A free branch some way from the player. */
function roost(p, c, from, to) {
  const list = limbs(p.life, p.x, p.z, to).filter((s) => near(s, p) > from && s.y > 3 && s.y < 15 && near(s, c) > 3);
  return list.length ? list.sort((a, b) => near(a, c) - near(b, c))[Math.floor(p.life.rnd() * Math.min(3, list.length))] : null;
}

function horned(p, dt) {
  const { life } = p;
  if (p.foe) { if (!p.foe.alive) p.foe = null; return; }
  if (!dark(life.hour) || p.state === 'sleep' || !life.herd.kinds.great_horned_owl_flying) return;
  p.dread = (p.dread ?? life.rnd.range(9, 22)) - dt;
  if (p.dread > 0 || p.coon?.alive) return;
  p.dread = life.rnd.range(75, 120) - Math.min(p.night, 5) * 6;
  const s = roost(p, p, 34, 50) ?? { x: p.x + 40, y: 9, z: p.z };
  p.foe = Object.assign(life.add({ ...SPECIES.barred_owl, id: 'great_horned_owl', kind: 'walk', wings: 'great_horned_owl_flying', eats: NONE, way: HUNTER }, s.x, s.z, { keep: true, hiss: true, size: 1 }), { y: s.y, state: 'idle', age: 0, here: 0, past: 0, tries: 3, eye: 0, hoots: 0, hoot: 0 });
}

// ---- the small birds of the day ----
/** By day an owl in the open is found by small birds. They scold and dive at it until it hides. */
const SCOLD = {
  think: () => true,
  step(life, c, dt, p) {
    c.age += dt;
    const on = p.mob && p.alive;
    const a = c.age * (1.3 + c.n * 0.17) + c.n * 2.1;
    const wide = 1.3 + 0.9 * Math.sin(c.age * 1.9 + c.n);
    wing(life, c, on ? { x: p.x + Math.sin(a) * wide, y: p.y + 0.5 + 0.35 * Math.sin(c.age * 2.6 + c.n), z: p.z + Math.cos(a) * wide } : { x: c.x + Math.sin(c.yaw) * 30, y: 9, z: c.z + Math.cos(c.yaw) * 30 }, 5.4, on ? 7 : 1.4, dt);
    c.cry -= dt;
    if (on && c.cry <= 0) { c.cry = life.rnd.range(0.9, 2); p.on('scold', c); }
    if (!on && near(c, p) > 40) gone(life, c);
  },
};

function birds(p, dt) {
  const { life } = p;
  const hid = p.perch?.hollow || p.state === 'sleep';
  if (p.mob) {
    p.mob -= dt * (hid ? 12 : 1);
    p.rest = Math.max(0, p.rest - 0.02 * dt);
    if (p.mob <= 0) { p.mob = 0; p.bare = -20; p.on('calm'); }
    return;
  }
  p.bare = sun(life.hour) && !hid ? (p.bare ?? 0) + dt : Math.min(p.bare ?? 0, 0);
  if (p.bare < 9 || !life.herd.kinds.northern_mockingbird_flying) return;
  p.mob = 40;
  for (let n = 0; n < 3; n += 1) { const a = n * 2.1; Object.assign(life.add({ ...SPECIES.northern_mockingbird, kind: 'walk', eats: NONE, way: SCOLD }, p.x + Math.sin(a) * 14, p.z + Math.cos(a) * 14, { keep: true, hiss: true, air: true }), { y: p.y + 2, yaw: a + Math.PI, v: 5, age: 0, n, cry: n * 0.4 }); }
  p.on('mob');
}

/** From the second night on one of the rats has eaten poison that people put out. It is slow and easy to catch. */
function poison(p) {
  if (p.bad || p.night < 2) return;
  const c = p.life.all.find((k) => k.s === SPECIES.marsh_rice_rat && !k.keep && near(k, p) < 32);
  if (c) { p.bad = c; Object.assign(c, { ill: true, own: true, s: { ...c.s, walk: 0.1, run: 0.25, sight: 0.6 } }); }
}

/** Everything that happens round the owl, whatever it is doing. */
export function world(p, dt) {
  settle(p);
  if (p.fed > 0) { p.fed -= dt; if (p.fed <= 0 && !p.fell) { const c = p.young?.find((y) => y.state === 'idle' && y.full > 20); if (c) slip(p, c); } }
  raccoon(p, dt);
  horned(p, dt);
  birds(p, dt);
  poison(p);
}

/** How far the head can turn from where the body points: about three quarters of a circle to each side. */
export const NECK = 4.71;
/** Turns the face by an angle, and the body only when the neck can do no more. */
export function face(p, by) {
  const want = p.twist + by;
  p.twist = clamp(want, -NECK, NECK);
  p.yaw += want - p.twist;
  p.face = p.yaw + p.twist;
}
export const look = (p, to, most) => { const d = around(p.face, to); face(p, clamp(d, -most, most)); };
