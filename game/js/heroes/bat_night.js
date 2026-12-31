// The night round a free-tailed bat: the insects it hunts, the river of bats at dusk, the free places between the boards, and who waits for a bat.
import { HOME, LEAVE } from '../events/bats.js';
import { U } from '../light.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, offLine, turnTo } from '../util.js';
import { boards } from '../ways/bat.js';

export const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const drop = (life, c) => { const i = life.all.indexOf(c); if (i >= 0) life.all.splice(i, 1); };
const [LOW, UP] = [12, 9]; // insects over the grass and the water, and up in the wind
export const WIND = 24; // metres above the ground: from here on the wind carries moths along

/** id: its entry in the guide. feed: how much one fills a bat. fast: m/s. ears: the share that hears a bat. */
export const BUGS = {
  moth: { id: 'corn_earworm', feed: 0.12, fast: 1.7, ears: 0.7 },
  beetle: { id: 'june_beetle', feed: 0.1, fast: 2.4, ears: 0 },
};

// ---- the insects ----
/** The top of whatever stands at a spot, or the water. */
export const topOf = (life, x, z) => Math.max(life.land.height(x, z), 0) + Math.max(life.leafAt(x, z), life.land.vegAt(x, z));

function hatch(p, high) {
  const { life, life: { rnd } } = p;
  const lamp = !high && p.lamps.length && rnd() < 0.4 ? rnd.pick(p.lamps) : null;
  const a = p.yaw + rnd.range(-1.9, 1.9);
  const far = rnd.range(p.bugs.length ? 22 : 12, 44);
  const [x, z] = lamp ? [lamp.x + rnd.range(-2, 2), lamp.z + rnd.range(-2, 2)] : [p.x + Math.sin(a) * far, p.z + Math.cos(a) * far];
  const kind = high || lamp || rnd() < 0.55 ? 'moth' : 'beetle';
  const y = high ? Math.max(life.land.height(x, z), 0) + rnd.range(WIND + 4, WIND + 15) : lamp?.y ?? topOf(life, x, z) + rnd.range(1.6, 6);
  const s = BUGS[kind];
  return { bug: true, kind, s, high, lamp, x, y, z, home: y, vx: 0, vy: 0, vz: 0, yaw: rnd() * 6.28, seed: rnd() * 9, alive: true, lit: 0, glow: 0, back: 0, ears: rnd() < s.ears ? rnd.range(2.8, 4.6) : 0, fall: 0 };
}

/** Moths flutter, beetles hum along, and a moth with ears lets itself drop when a call is loud and near. */
function flutter(p, b, dt) {
  const { life } = p;
  const t = life.time + b.seed * 7;
  if (b.fall > 0) {
    b.fall += dt;
    b.vy = damp(b.vy, -6.2, 3.4, dt);
    b.yaw += dt * 9;
    b.x += Math.sin(b.yaw) * 1.1 * dt;
    b.z += Math.cos(b.yaw) * 1.1 * dt;
    b.y += b.vy * dt;
    if (b.y < topOf(life, b.x, b.z) + 0.12) { b.alive = false; if (p.last === b) p.on('fled', b); } else if (b.high && b.fall > 2.4) Object.assign(b, { fall: 0, home: b.y, ears: 0 }); // caught itself again far below
    return;
  }
  const s = b.s.fast * (b.kind === 'moth' ? 0.7 + 0.5 * Math.sin(t * 3.1) : 1);
  b.yaw += (Math.sin(t * 0.9) + (b.kind === 'moth' ? 1.6 * Math.sin(t * 2.7) : 0)) * dt;
  if (b.lamp && flat(b, b.lamp) > 1.6) b.yaw = turnTo(b.yaw, Math.atan2(b.lamp.x - b.x, b.lamp.z - b.z), 5 * dt);
  const { x: wx, y: wz } = U.uWind.value;
  b.vx = Math.sin(b.yaw) * s + (b.high ? wx * 1.6 : 0);
  b.vz = Math.cos(b.yaw) * s + (b.high ? wz * 1.6 : 0);
  b.vy = clamp((b.home + 0.35 * Math.sin(t * 1.7) - b.y) * 2, -1.5, 1.5);
  if (!b.high && !b.lamp) b.home = Math.max(b.home, topOf(life, b.x, b.z) + 1.2);
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
}

/** Keeps insects round the bat and moves them. In the rain most of them sit in the leaves. */
export function insects(p, dt) {
  const { life, life: { land } } = p;
  p.lampIn -= dt;
  if (p.lampIn <= 0) { p.lampIn = 2; p.lamps = life.hour > 20.4 || life.hour < 6 ? land.rails.filter((r) => flat(r, p) < 48 && r.y - land.height(r.x, r.z) > 5) : []; }
  p.bugs.forEach((b) => flutter(p, b, dt));
  p.bugs = p.bugs.filter((b) => b.alive && flat(b, p) < 62);
  p.hatch -= dt;
  if (p.hatch > 0) return;
  p.hatch = 0.35;
  const up = p.bugs.filter((b) => b.high).length;
  const dark = life.hour > 19.5 || life.hour < 6.8 ? 1 : 0.2; // by day most of them hide
  if (p.bugs.length - up < LOW * dark * (1 - 0.8 * p.rain)) p.bugs.push(hatch(p, false));
  if (up < UP * dark * (1 - p.rain) && p.y - topOf(life, p.x, p.z) > 8) p.bugs.push(hatch(p, true));
}

// ---- the crowd ----
/** Hours since the first bats left, if the crowd is in the air now: { home, t from 0 to 1 }. The same hours as in events/bats.js. */
export function crowd(p) {
  const { life } = p;
  if (p.rain > 0.5 || !life.place.houses) return null;
  const { rise = 6.55, fall = 20.28 } = life.view.sky ?? {};
  const home = life.hour < 12;
  const [from, , to] = home ? HOME : LEAVE;
  const t = (life.hour - (home ? rise : fall) - from) / (to - from);
  return t > 0 && t < 1 ? { home, t } : null;
}

/** The two ways of the river, as lines in the air. */
export const rivers = (life) => (life.place.ways ?? []).map((way, i) => { const h = life.place.houses[i]; return [[h.x, life.land.height(h.x, h.z) + h.floor - 1, h.z], ...way]; });

/** Is the bat in the river? Finds the nearest of the two, and the spot some way ahead on it. */
export function river(p) {
  const now = crowd(p);
  if (!now || now.home) { p.flow = null; return; }
  let best = null;
  rivers(p.life).forEach((line) => {
    const d = offLine(line.map(([x, , z]) => [x, z]), p.x, p.z);
    if (best && best.d < d) return;
    let [k, near] = [1, 1e9];
    for (let i = 1; i < line.length; i += 1) { const e = offLine([[line[i - 1][0], line[i - 1][2]], [line[i][0], line[i][2]]], p.x, p.z); if (e < near - 0.01) [k, near] = [i, e]; }
    const [x, y, z] = line[k];
    const more = line[Math.min(k + 1, line.length - 1)];
    const by = Math.hypot(x - p.x, z - p.z) < 7 ? more : [x, y, z];
    const [ax, ay, az] = line[k - 1];
    const t = clamp(Math.hypot(p.x - ax, p.z - az) / Math.max(Math.hypot(x - ax, z - az), 1));
    best = { d, x: by[0], y: by[1], z: by[2], high: ay + (y - ay) * t, end: k > line.length - 3 };
  });
  best.in = best.d < 6.5 && Math.abs(p.y - best.high) < 5;
  p.flow = best;
}

const near = (life, p) => life.place.houses?.map((h) => ({ h, d: flat(h, p) })).sort((a, b) => a.d - b.d)[0];
/** The house it is under, or null. */
export function under(p) { const n = near(p.life, p); return n && n.d < 5.5 && p.y < p.life.land.height(n.h.x, n.h.z) + n.h.floor + 0.2 ? n.h : null; }
export const house = (p) => near(p.life, p)?.h ?? null;

/** Free places at the lower edge of the boards, the nearest first: nobody else hangs there. */
export function places(p, h, at = p) {
  const { life } = p;
  const y = life.land.height(h.x, h.z) + h.floor - 0.015;
  const taken = life.all.filter((o) => o.spot && o.state === 'sleep');
  return boards(h).flatMap((x) => [-0.4, -0.27, -0.13, 0.02, 0.14, 0.28, 0.41].flatMap((k) => [1, -1].map((side) => ({ x: x + side * 0.03, y, z: h.z + k * h.d, yaw: (side * Math.PI) / 2, board: true }))))
    .filter((q) => !taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.16)).sort((a, b) => flat(a, at) - flat(b, at));
}

// ---- who waits for a bat ----
const wing = (id, run) => ({ ...SPECIES[id], id, kind: 'hawk', way: undefined, walk: 8, run });
const HUNTERS = { hawk: wing('red_shouldered_hawk', 10.4), owl: wing('barred_owl', 9.6) };

/** A hunter out of the dark: it comes from far enough off to be heard, tries twice, and goes. */
function send(p, kind) {
  const { life } = p;
  const a = p.owlAt ?? p.yaw + life.rnd.range(-1.4, 1.4);
  const c = life.add(HUNTERS[kind], p.x, p.z, { keep: true });
  Object.assign(c, { x: p.x + Math.sin(a) * 34, y: Math.max(p.y + 5, topOf(life, p.x + Math.sin(a) * 34, p.z + Math.cos(a) * 34) + 1), z: p.z + Math.cos(a) * 34, yaw: a + Math.PI, v: 8, air: true, state: 'hunt', prey: p, t: 13, tries: 2, past: false, food: 1, home: { x: p.x - Math.sin(a) * 160, y: 26, z: p.z - Math.cos(a) * 160 } });
  p.owlAt = null;
  p.hunter = c;
  p.warn(c);
}

/** Smells a bat in the grass and comes up to it: a snake under the houses, a raccoon anywhere else. */
const SEEKER = { think: () => true,
  step(life, c, dt, p) {
    const d = flat(c, p);
    const off = !p.down || !p.alive;
    c.lost = off ? (c.lost ?? 0) + dt : 0;
    if (c.lost > 1.5) { c.state = 'go'; c.goal = { x: c.x + (c.x - p.x), z: c.z + (c.z - p.z) }; if (d > 30 || c.lost > 20) { drop(life, c); return; } } else c.goal = { x: p.x, z: p.z };
    const rush = !off && d < 3.2;
    life.walk(c, dt, (rush ? c.s.run : c.s.walk) * life.hunt.level.fast);
    c.y = damp(c.y, life.level(c), 14, dt);
    life.lean(c, dt);
    life.step(c, dt, rush);
    if (!off && d < 0.42) p.hurt(c);
  } };
const FOOT = { raccoon: { ...SPECIES.raccoon, id: 'raccoon', walk: 0.75, run: 1.9, way: SEEKER }, snake: { ...SPECIES.eastern_indigo_snake, id: 'yellow_rat_snake', walk: 0.45, run: 0.9, way: SEEKER } };

/** Whoever flies alone while there is light is seen by the hawk at the houses. At night an owl calls before it comes, and lamps show it the way. On the ground a snake or a raccoon follows its nose. */
export function dangers(p, dt) {
  const { life, life: { rnd, hour, hunt: { level } } } = p;
  if (p.hunter) { if (!life.all.includes(p.hunter)) p.hunter = null; else if (p.hunter.state !== 'hunt' && gap(p.hunter, p) > 45) { drop(life, p.hunter); p.hunter = null; } }
  const { rise = 6.55, fall = 20.28 } = life.view.sky ?? {};
  const dusk = hour > rise - 0.2 && hour < fall + 1.1; // it can see until the last light, and from the first on
  const h = house(p);
  if (h && dusk && p.air && !p.flow?.in && flat(h, p) < 120 && !under(p)) p.lone += dt; else p.lone = Math.max(0, p.lone - dt * 2);
  if (p.lone > 9 / level.often && !p.hunter && p.grace <= 0 && life.byId.red_shouldered_hawk) { p.lone = -40; send(p, 'hawk'); }
  if (life.byId.barred_owl && p.air && !dusk && !p.hunter && (hour > 20 || hour < 5.6)) {
    p.owlIn -= dt * (p.lamps.some((l) => flat(l, p) < 9) ? 2.4 : 1);
    if (p.owlIn < 3.2 && p.owlAt === null) { p.owlAt = p.yaw + rnd.range(-1.2, 1.2); p.on('owl', { x: p.x + Math.sin(p.owlAt) * 30, z: p.z + Math.cos(p.owlAt) * 30 }); }
    if (p.owlIn <= 0 && p.grace <= 0) { p.owlIn = rnd.range(60, 95) / level.often; send(p, 'owl'); }
  }
  if (p.down > 7 && !p.seeker) {
    const snake = h && flat(h, p) < 16 && life.herd.kinds.yellow_rat_snake; // its body may still be on its way
    const at = life.land.find(rnd, p.x, p.z, snake ? 6 : 11, snake ? 9 : 17, (g) => g > 0.02, 60);
    if (at) { p.seeker = life.add(snake ? FOOT.snake : FOOT.raccoon, at.x, at.z, { keep: true, state: 'hunt', prey: p }); p.warn(p.seeker); }
  }
  if (p.seeker && !life.all.includes(p.seeker)) p.seeker = null;
}

/** Nothing that came for it stays when it is wild again. */
export function clear(p) { ['hunter', 'seeker'].forEach((k) => { if (p[k]) drop(p.life, p[k]); p[k] = null; }); } // eslint-disable-line no-param-reassign

/** The way it looks at a spot: how far to the side. */
export const aside = (p, f) => Math.abs(around(p.yaw, Math.atan2(f.x - p.x, f.z - p.z)));
