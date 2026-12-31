// The eastern indigo snake has no legs, no venom and no fear of rattlesnakes. It follows trails with its tongue, hunts in the open and down in the burrows of tortoises, and sleeps there too.
// You play a female: late in May she lays her eggs deep in a burrow.
// p.coils: its body (snake_body.js). p.hole: a burrow close by. p.den: the burrow it is in, p.down: how many metres in. p.trails, p.lick, p.scent: snake_trails.js. p.rival, p.grip, p.guard: snake_duel.js. p.nest: its eggs, p.goal: what the day asks for, where that matters. p.curled: metres of the ring it rolls itself up in. p.hissing: seconds left of a hiss.
import { SPECIES } from '../species.js';
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import Body from './snake_body.js';
import { climb, nearest, start } from './snake_climb.js';
import { challenge, duck, faces, grip, loose, meet, open, RATTLER, seize, VENOM } from './snake_duel.js';
import { coat } from './snake_skin.js';
import { Arrows, follow as track, lick, SMELLS } from './snake_trails.js';
import Inside, { Burrow, burrows, LONG } from './tortoise_burrow.js';
import { host } from './tortoise_guests.js';

const TIGHT = 0.13; // m: no turn is narrower than this
const NEAR = 6; // m to a burrow that it takes notice of
const DRAW = 0.15; // seconds in which it gathers itself for a strike
const DEEP = 1.4; // m from the end of a tunnel: here it is quiet enough for eggs
const [CURL, EACH] = [3, 0.8]; // seconds: until it lies round its nest, and for each egg
const CREEP = 0.3; // m/s: nobody notices it at that speed
const DART = 4; // times as fast, for a moment
const LATE = 12; // m from a diving hawk: now
const DEEPEST = -1; // m: it swims across a pond, but not out to sea
const HAWK = 'red_tailed_hawk';
const OWNER = 'gopher_tortoise';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- in and out ----
/** One burrow is one thing, however often it is looked up. */
function burrow(p, at) { const { key } = at; if (!p.known.has(key)) p.known.set(key, new Burrow(p.land, at)); return p.known.get(key); }

/** What it lies on: the ground, the heap before a burrow, the floor of the tunnel, or the water. */
function floor(p, x, z) {
  const b = p.den ?? p.hole;
  const h = p.land.height(x, z);
  if (b) { const [s, side] = b.from({ x, z }); if (p.den && s > 0 && s < b.long && Math.abs(side) < 0.32) return b.floor(s); if (s > -2 && s < 0.6) return h + b.heap({ x, z }); }
  return h < 0.02 ? Math.max(h, p.life.sea(x, z) - 0.012) : h;
}
const under = (p) => (x, z) => floor(p, x, z);

function enter(p, b) {
  Object.assign(p, { den: b, straight: true, angle: null, still: 0 });
  p.life.all.forEach((c) => { if (c.lies && c.den && flat(c.den, b) < 0.5) { host(p.life, c, 0, b); Object.assign(c, { seat: c.lies, down: c.lies, yaw: b.turn, lies: 0 }); } });
  p.on('enter', b);
}

function leave(p) { const b = p.den; Object.assign(p, { den: null, straight: true, angle: null, down: 0 }); p.on('leave', b); }

/** Puts somebody to bed in a burrow, seat metres in. */
function tuck(p, b, id, seat) {
  const at = { fx: b.x, fz: b.z, x: b.x, z: b.z };
  const c = p.life.add(SPECIES[id], b.x, b.z, { den: at, air: true, settled: true, state: 'den', out: p.life.time + 400, food: 0.9, lies: seat });
  c.y = -5; // out of sight until the snake comes in
}
const hosts = (p, b, id = OWNER) => p.life.all.some((c) => c.s.id === id && c.den && flat({ x: c.den.fx ?? c.den.x, z: c.den.fz ?? c.den.z }, b) < 0.5);

/** Who sleeps in a burrow by day: often its owner, and mostly a mouse or a frog that hunts at night. */
function lodge(p, b) {
  const { rnd, herd, place } = p.life;
  p.been.add(b.key);
  const small = SLEEPERS[place.id].filter((id) => herd.kinds[id]);
  if (b !== p.home && !hosts(p, b) && rnd() < 0.5) tuck(p, b, OWNER, b.long - 0.5);
  if (small.length && !small.some((id) => hosts(p, b, id)) && rnd() < 0.7) tuck(p, b, rnd.pick(small), b.long - rnd.range(1.1, 1.8));
}

/** The stick as metres along the tunnel, from -1 (out) to 1 (in). p.side: which way the eye looks from the side, when there is one. */
function along(p, b, way, push) {
  if (way === null) { Object.assign(p, { straight: false, angle: null }); return 0; }
  const angle = p.side === undefined ? null : around(p.look ?? 0, way);
  // whoever went in goes on until the stick moves, though the picture has turned
  if (p.straight && angle !== null) { p.angle ??= angle; if (Math.abs(around(p.angle, angle)) < 0.5) return push; }
  p.straight = false;
  return clamp(push * (Math.cos(way - b.in) - (angle === null ? 0 : 0.7 * Math.cos(angle))), -1, 1);
}

/** Down in the tunnel: in along one wall, out along the other. */
function below(p, dt, way, push) {
  const { den: b, hero } = p;
  const [s, side] = b.from(p);
  const go = p.state === 'free' ? along(p, b, way, push) : 0;
  if (go) {
    const e = clamp(((go > 0 ? -0.05 : 0.06) - side) * 4, -0.6, 0.6);
    let off = around(p.yaw, go > 0 ? b.in - e : b.turn + e);
    if (Math.abs(off) > 1.9) { p.spin ||= (side < 0 ? -1 : 1) * (Math.sign(Math.cos(around(b.in, p.yaw))) || 1); off = Math.abs(off) * p.spin; } else p.spin = 0; // it turns round where there is room, always the same way
    p.v = damp(p.v, Math.abs(go) * hero.land * 0.8 * clamp(1.3 - Math.abs(off) * 0.4, 0.3, 1), 4, dt);
    p.yaw += clamp(off, -1, 1) * Math.min(1, (p.v / 0.1) * dt);
  } else if (p.state !== 'attack') p.v = damp(p.v, 0, 7, dt);
  slide(p, dt, 0.4);
  p.grace = Math.max(p.grace, 0.4); // nobody gets at it down there
  if (p.down < -0.12 && s >= p.down) leave(p);
}

// ---- on the ground ----
/** The heap of a burrow stops others, but not whoever goes in; nor does a trunk that it has just come down from. */
const byHole = (p, at) => (p.hole && flat(at, p.hole) < 0.6) || (p.left?.until > p.life.time && flat(at, p.left) < 0.6);

/** Moves the head on; the body comes after it. calm: how much of its bends is left where there is no room. */
function slide(p, dt, calm = 1) {
  const { land, den: b } = p;
  const ds = p.v * dt;
  p.x += Math.sin(p.yaw) * ds;
  p.z += Math.cos(p.yaw) * ds;
  if (b) {
    const [s, side] = b.from(p);
    p.down = Math.min(s, b.long - 0.1);
    const wide = b.room(clamp(s, 0, b.long - 0.12))[0] - 0.05;
    if (s > 0.05) Object.assign(p, b.at(p.down, clamp(side, -wide, wide)));
  } else if (!byHole(p, p)) {
    const [x, z] = [p.x, p.z];
    // round a trunk, not against it
    if (land.clearOf(p, p.hero.width) && ds > 0) { const off = around(Math.atan2(p.x - x, p.z - z), p.yaw + Math.PI); if (Math.abs(off) < 1.4) p.yaw += (Math.sign(off) || 1) * Math.min(6 * dt, 1.5 - Math.abs(off)); }
  }
  p.coils.go({ x: p.x, z: p.z, yaw: p.yaw, ds, waves: (0.012 + 0.045 * clamp(p.v / 0.6)) * calm * (p.curled > 0 ? 0 : 1), floor: under(p), fix: b ? null : (at) => { if (!byHole(p, at)) land.clearOf(at, 0.09); } });
  p.h = b ? b.ground(p.down) : land.height(p.x, p.z);
  if (p.h < DEEPEST && ds > 0) { const [sx, sz] = land.slope(p.x, p.z, 0.4); const g = Math.hypot(sx, sz) || 1; p.x += (sx / g) * ds * 1.2; p.z += (sz / g) * ds * 1.2; p.on('deep'); }
  p.y = floor(p, p.x, p.z);
}

/** In free roam it wakes up in the body of a wild one: in the burrow where that one sat, or wherever it was. */
function wake(p) {
  const [near] = p.y < p.h - 0.6 ? burrows(p.life, p.x, p.z, 3) : [];
  Object.assign(p, { air: false, den: null, grip: null, trunk: null, down: 0, curled: 0 });
  if (near) { const b = burrow(p, near); Object.assign(p, { den: b, hole: b, yaw: b.turn, down: 1.6, ...b.at(1.6) }); }
  p.coils.settle(p.x, p.z, p.yaw, under(p));
}

/** Whoever lies still for a while rolls up in a ring, loop on loop. */
function curl(p, dt) {
  const long = p.coils.long * 0.85;
  if (p.curled >= long) return;
  p.curled += 0.1 * dt;
  p.v = 0.1;
  p.yaw += (0.1 / (p.den ? 0.115 : 0.15)) * dt * (p.den ? 1 : p.coils.side);
  slide(p, dt);
  p.v = 0; // it does not go anywhere
}

/** A lane leads into the hole, trodden by its owner; the heap over the tunnel is no way. */
function mouth(p, b, dt) {
  const [s, side] = b.from(p);
  const inward = Math.cos(around(p.yaw, b.in));
  if (inward > 0.3 && s > -0.9 && s < 0.1 && Math.abs(side) < 0.5) { const k = side * (1 - Math.exp(-dt * 7 * p.v)); p.x += b.dz * k; p.z -= b.dx * k; p.yaw = turnTo(p.yaw, b.in, 2 * p.v * dt); }
  if (s > 0.03 && s < 0.4 && Math.abs(side) < 0.2 && inward > 0.2) { enter(p, b); return; }
  const [a, c] = [(s - 0.24) / 0.36, side / 0.46];
  const k = Math.hypot(a, c);
  if (k < 1 && k > 0.001 && !(Math.abs(side) < 0.2 && s < 0.1)) Object.assign(p, b.at(0.24 + (a / k) * 0.36, (c / k) * 0.46));
}

/** The strike at small prey: it gathers itself, shoots forward, and holds down what it got. */
function strike(p, dt) {
  const { hero, coils: c, prey, t } = p;
  if (!p.done && prey?.alive) p.yaw = turnTo(p.yaw, Math.atan2(prey.x - p.x, prey.z - p.z), 5 * dt);
  p.v = t > DRAW && t < hero.hit ? (p.dash * hero.hit) / (hero.hit - DRAW) : damp(p.v, 0, 12, dt);
  if (!p.done && t >= hero.hit) p.strike();
  c.gather = t < DRAW ? damp(c.gather, 0.9, 22, dt) : damp(c.gather, p.held ? 0.25 : 0, 30, dt);
  c.jaw = t > DRAW && t < hero.hit + 0.06 ? 1 : damp(c.jaw, p.held ? 0.4 : 0, 12, dt);
  c.ease(dt, { nod: p.held ? 0.45 : 0.1, lift: 0.05 }, 14);
  if (t > hero.over) p.state = 'free';
}

function steer(p, dt, way, push, input) {
  const { coils: c, hero, life } = p;
  if (p.air || flat(p, p.was) > 0.5) wake(p);
  const duel = faces(p);
  const calm = way === null && p.state !== 'attack' && !duel && !p.jaws;
  if (p.grip) { p.v = 0; grip(p, dt, input); } else if (p.trunk) climb(p, dt, way === null ? 0 : push * Math.cos(around(p.look ?? p.yaw, way)), under(p)); else if (p.state === 'attack') { strike(p, dt); slide(p, dt); } else if ((p.den && p.still > 2.5 && calm) || (!p.den && p.still > 4 && calm && life.climate?.beam > 0.3) || p.state === 'sleep' || p.state === 'lay') { curl(p, dt); if (p.state === 'lay') lay(p); } else {
    if (way !== null) p.curled = 0;
    if (p.den) below(p, dt, way, push);
    else {
      let want = 0;
      if (way !== null && p.state === 'free') {
        // whoever has just come out goes on, though the picture has turned
        const angle = around(p.look ?? 0, way);
        let to = way;
        if (p.straight) { p.angle ??= angle; if (Math.abs(around(p.angle, angle)) < 0.5) to = p.yaw; else p.straight = false; }
        const off = around(p.yaw, to);
        want = push * (p.h < -0.05 ? hero.water : hero.land) * (p.run > 0 ? DART : 1) * clamp(1.25 - Math.abs(off) * 0.35, 0.35, 1) * (p.sick > 0 ? 0.6 : 1);
        p.yaw = turnTo(p.yaw, to, Math.min(hero.turn, p.v / TIGHT) * dt);
      } else Object.assign(p, { straight: false, angle: null });
      if (p.close && p.run <= 0) want = Math.min(want, CREEP); // close to its prey it glides without a sound
      if (p.run > 0 && !want) want = hero.land * DART; // straight on, if nobody says where to
      p.v = damp(p.v, want, want > p.v ? (p.run > 0 ? 12 : 3.5) : 7, dt); // eslint-disable-line no-nested-ternary
      if (p.hole) mouth(p, p.hole, dt);
      slide(p, dt);
    }
  }
  Object.assign(p, { pitch: 0, roll: 0, bend: 0, was: { x: p.x, z: p.z } });
  life.play(p, 'idle');
  // the head by itself: raised to look about, drawn back before a rival, turned to where it goes
  p.hissing = Math.max(0, p.hissing - dt);
  p.ducked = Math.max(0, (p.ducked ?? 0) - dt);
  if (duel && !p.ducked) p.guard = damp(p.guard, 0.45, 5, dt); else if (!duel) p.guard = damp(p.guard, 0, 4, dt);
  c.digest(dt);
  taste(p, dt);
  const hiss = p.hissing > 0 ? 1 : 0;
  c.ease(dt, { flat: hiss, shake: hiss }, 9);
  if (p.grip || p.state === 'attack') return;
  c.ease(dt, { gather: Math.max(p.guard, hiss * 0.8) }, p.ducked ? 26 : 8);
  const rests = p.curled > 0.4;
  let aim = 0;
  if (duel) aim = around(p.yaw, Math.atan2(p.rival.x - p.x, p.rival.z - p.z)); else if (way !== null && !p.den) aim = around(p.yaw, way) * (p.v > 0.1 ? 0.2 : 0.7); else if (!rests && p.still > 0.5) aim = 0.5 * Math.sin(p.t * 0.6) * Math.sin(p.t * 0.23);
  c.ease(dt, { lift: rests ? 0.05 : duel || hiss ? 0.5 : p.v > 0.05 ? 0.14 : 0.36, aim: clamp(aim, -1.2, 1.2), jaw: hiss * 0.5, nod: 0 }, duel ? 8 : 3); // eslint-disable-line no-nested-ternary
}

/** The tongue: a few quick flicks, more of them on a trail. */
function taste(p, dt) {
  p.flick = (p.flick ?? 1) - dt;
  if (p.flick < 0) p.flick = p.state === 'sleep' ? 99 : p.scent || p.v > 0.1 ? 1.1 : 2.6;
  const out = (p.flick < 0.42 || (p.lick && p.life.time - p.lick.t < 1.2)) && !p.held && !p.grip && p.state !== 'attack';
  p.coils.tongue = damp(p.coils.tongue, out ? 1 : 0, out ? 30 : 22, dt);
}

// ---- buttons ----
/** Who is after it now. */
const after = (p) => p.life.all.find((c) => c.prey === p && c.state !== 'up');

/** Does it dive so close that it cannot turn any more? */
const late = (p) => { const c = after(p); return c?.state === 'dive' && flat(c, p) < LATE; };

/** Off to the side, for a moment. When a hawk is almost there, it strikes the empty ground. */
function dart(p) {
  if (late(p)) { p.grace = Math.max(p.grace, 1.3); p.on('swerve'); }
  p.run = 1.2;
  p.rest -= 0.08;
  p.on('dart');
}

/** What it could grab now. In a burrow whoever sits before its nose, outside whoever is close enough. */
function sense(p) {
  p.close = false;
  if (p.grip || p.trunk || faces(p)) return;
  const { reach, lunge, cone } = p.hero;
  const far = (reach + lunge) * 1.02;
  let best = 1e9;
  p.life.all.forEach((c) => {
    if (!p.can(c) || VENOM.includes(c.s.id) || (p.den ? c.b !== p.den : c.b || (c.air && c.y - p.y > 0.4))) return;
    const d = flat(c, p);
    const off = Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z)));
    if (d < 2 && off < 0.9) p.close = true;
    if (d < far * 1.5 && off < cone * (d < 0.25 ? 1.6 : 1) && d + off * 0.2 < best) { best = d + off * 0.2; p.target = c; }
  });
  if (p.target) p.target.glow = flat(p.target, p) < far ? 1 : 0.35;
}

function press(p, input) {
  if (p.trunk) { if (input.took('second')) lick(p); input.took('main'); return true; }
  if (p.grip) { input.took('second'); return true; } // grip() takes the other one
  if (faces(p)) {
    if (input.took('second')) duck(p);
    if (input.took('main')) seize(p);
    return true;
  }
  if (input.took('second')) { if (!after(p)) lick(p); else if (!p.den && p.run <= 0 && p.rest > 0.12) dart(p); }
  return false;
}

/** Neck flat, tail in the dry leaves, and a loud hiss. */
function hiss(p) {
  const { life } = p;
  if (p.grip || p.state !== 'free') return true;
  p.hissing = 1.6;
  p.on('hiss');
  if (faces(p)) p.rival.duel.wait = Math.min(p.rival.duel.wait, 0.2); // now it loses its patience
  life.all.forEach((c) => { if (c.s.kind === 'walk' && c.alive && !c.keep && !c.air && !c.hunts && flat(c, p) < 2.5) life.flee(c, p); });
  return true;
}

/** Deep in a burrow, where the story asks for it, the third button lays eggs. */
const nests = (p) => p.goal === 'eggs' && p.den && p.state === 'free' && !p.nest && p.down > p.den.long - DEEP;

function call(p) {
  if (p.trunk) { p.trunk.down = true; return true; }
  if (p.tree && p.state === 'free' && !faces(p) && !after(p)) { start(p); return true; }
  if (!nests(p)) return hiss(p);
  const { x, z } = p.den.at(p.den.long - 0.32, -0.06);
  Object.assign(p, { state: 'lay', t: 0, v: 0, curled: 0, nest: { x, y: p.den.floor(p.den.long - 0.32) + 0.012, z, eggs: 0, shut: 0, all: 5 + Math.floor(p.life.rnd() * 5) } });
  p.on('nest');
  return true;
}

function lay(p) {
  const { nest: n } = p;
  const laid = clamp(Math.floor((p.t - CURL) / EACH), 0, n.all);
  if (laid > n.eggs) { n.eggs = laid; p.on('egg', n); }
  if (p.t > CURL + n.all * EACH + 1) { p.state = 'free'; n.done = true; p.on('laid', n); }
}

// ---- wants ----
function needs(p, dt) {
  const { life } = p;
  track(p, dt);
  p.peekAt = (p.peekAt ?? 0) - dt;
  if (p.peekAt <= 0) {
    p.peekAt = 0.25;
    const all = burrows(life, p.x, p.z, 28);
    all.forEach((b) => { if (!p.been.has(b.key)) lodge(p, burrow(p, b)); });
    p.hole = all[0] && flat(all[0], p) < NEAR ? burrow(p, all[0]) : null;
    meet(p);
    p.tree = p.den || p.trunk || p.h < 0 || (p.hole && flat(p.hole, p) < 1.5) ? null : nearest(p);
    if (p.den) p.on('lodgers', life.all.filter((c) => c.b === p.den && Math.abs(c.down - p.down) < 0.8));
  }
  // a sleeper that hears it come too fast is off
  if (p.den) life.all.forEach((c) => { if (c.b === p.den && p.can(c) && !c.off && p.v > 0.36 && c.down - p.down < 0.9 && c.down > p.down && life.rnd() < dt * 0.9) Object.assign(c, { off: true, quick: 1.1 }); });
  if (p.den) p.seen = 0; else if (p.v <= CREEP * 1.1) p.seen = Math.min(p.seen, 0.12);
  // a hawk loses it in a burrow and under a bush
  const hawk = after(p);
  if (hawk?.state === 'dive' && !hawk.aim && (p.den || p.land.coverAt(p.x, p.z, 0) > 0.75)) { Object.assign(hawk, { state: 'up', prey: null, food: 0.8 }); p.on('unseen', hawk); }
}

/** Cars roll over whatever lies on the road, and a snake is long. cars: the ones of events/road.js. */
export function crossed(p, cars) {
  if (p.den || p.grace > 0) return false;
  return cars.some((c) => c.on && c.v > 3 && [-0.8, 0.8].some((w) => { const right = 1.55 + w; const [r, d] = p.coils.near(c.x - Math.cos(c.yaw) * right, c.z + Math.sin(c.yaw) * right); return r < 0.45 && d > 0.2; }));
}

// ---- the day ----
/** No trunk stands in the lane before the hole. */
const clear = (p, b) => ![-0.7, -0.95].some((s) => p.land.clearOf(b.at(s), 0.08));
const door = (b) => { const at = b.at(-0.15); return { ...at, y: b.h + 0.45 }; };
const inside = (p) => Boolean(p.den) && p.down > 1;
/** The nearest burrow that is good for something. */
const shelter = (p, fits = () => true) => { p.lookAt = p.lookAt && p.lookAt.until > p.life.time && fits(p.lookAt.b) ? p.lookAt : { until: p.life.time + 5, b: burrows(p.life, p.x, p.z, 90).map((b) => burrow(p, b)).find((b) => fits(b) && b.h > 0.8 && clear(p, b)) ?? p.home }; return p.lookAt.b; };
const owned = (p) => p.den && p.life.all.some((c) => c.s.id === OWNER && c.b === p.den);

const goals = {
  duel: {
    step(story) {
      const { player: p, goal } = story;
      p.wins0 ??= p.wins;
      if (!p.grip && !(p.foe?.alive && p.life.all.includes(p.foe) && flat(p.foe, p) < 60)) p.foe = challenge(p);
      goal.have = Math.min(goal.need, p.wins - p.wins0);
      if (goal.have >= goal.need) { p.wins0 = undefined; story.done(); }
    },
    mark: ({ player: p, idle }) => (p.foe && !p.grip && flat(p.foe, p) > 2.6 && (p.den || idle > 14) ? { x: p.foe.x, y: p.foe.y + 0.35, z: p.foe.z } : null), // its own tongue first
  },
  eggs: {
    step(story) { const { player: p } = story; p.goal = 'eggs'; if (p.nest?.done) story.done(); },
    mark({ player: p }) { if (p.den) return p.nest || p.down > p.den.long - DEEP ? null : { ...p.den.at(p.den.long - 0.6), y: p.den.floor(p.den.long - 0.6) + 0.2 }; const b = shelter(p); return b && door(b); },
  },
  refuge: {
    /** With the owner of the burrow in the cool. */
    step(story, dt) {
      const { player: p, goal } = story;
      if (!p.friend || !hosts(p, p.friend)) { // somebody is always at home not too far away
        const [b] = burrows(p.life, p.x, p.z, 120).map((q) => burrow(p, q)).filter((q) => q !== p.home && q.h > 0.8 && clear(p, q)).sort((a, q) => hosts(p, q) - hosts(p, a) || flat(a, p) - flat(q, p));
        p.friend = b ?? p.home;
        p.been.add(p.friend.key);
        if (!hosts(p, p.friend)) tuck(p, p.friend, OWNER, p.friend.long - 0.5);
      }
      if (inside(p) && owned(p)) goal.have = Math.min(goal.need, goal.have + dt / 9);
      if (goal.have >= goal.need) { p.on('shared'); story.done(); }
    },
    mark({ player: p }) { if (p.den) return owned(p) ? null : { ...p.den.at(0), y: p.den.h + 0.3 }; return p.friend && door(p.friend); },
  },
  bed: { mark: ({ player: p }) => { if (inside(p)) return null; const b = p.den ?? shelter(p); return b && (p.den ? { ...b.at(2), y: b.floor(2) + 0.2 } : door(b)); } },
};

const plan = (n) => {
  const many = Math.min(n - 1, 3);
  const food = eat(many, `Catch ${many} animals`, 'Tap Tongue and look at the ground. Arrows show which way your prey went. Follow the bright end.');
  const duel = { kind: 'duel', need: 1, text: 'Beat a rattlesnake', hint: 'Red arrows lead to a rattlesnake. Go close, wait until it draws back, and tap Dodge. When its strike hits nothing, tap Grab.', nice: 'Ruler of the forest' };
  const eggs = { kind: 'eggs', need: 1, text: 'Lay your eggs', hint: 'Go down to the end of a tortoise burrow. It is dark, damp and warm there, just right for your eggs.', nice: 'Safe in the dark' };
  const refuge = { kind: 'refuge', need: 1, text: 'Share a burrow in the heat', hint: 'When the sun gets strong, slip into a burrow with somebody at home, and lie down beside its owner, the gopher tortoise.', nice: 'Good neighbors' };
  const night = bed('Sleep in a burrow', 'Before it gets dark, go down into a tortoise burrow and curl up.');
  if (n === 3) return [food, duel, eggs, night]; // once a year, so only on the first day
  return n === 4 ? [food, refuge, duel, night] : [food, duel, refuge, night];
};

/** Small animals that sleep in burrows by day, in each place. */
const SLEEPERS = { scrub: ['florida_mouse', 'gopher_frog'], pineland: ['gopher_frog'], canaveral: ['beach_mouse'] };
/** In these places nobody would hunt it, though hawks live there: she brings one in. */
const BARE = ['pineland', 'canaveral'];
function neighbor({ life }) {
  if (!BARE.includes(life.place.id) || life.byId[HAWK]) return;
  const come = () => { const f = { id: HAWK, count: 1, plenty: 1 }; life.fauna.push(f); life.byId[HAWK] = f; };
  if (life.herd.open) life.herd.open([HAWK, SPECIES[HAWK].wings]).then(come, () => {}); else come(); // without a screen there is nothing to load
}

// ---- what is seen and heard ----
const MET = {
  gopher_tortoise: 'The owner is at home. She lets you in, as she does with hundreds of other animals. Neither of you minds the other.',
  florida_mouse: 'A Florida mouse, fast asleep. Come closer slowly, or it runs past you.',
  beach_mouse: 'A beach mouse, fast asleep. Come closer slowly, or it runs past you.',
  gopher_frog: 'A gopher frog waits here for the night. Come closer slowly.',
};

function heard(what, data, p, game) {
  const { sound, effects, ui, tell, follow, g, buzz, guide } = game;
  const head = () => { const [x, y, z] = p.coils.mouth(); return [x, y, z]; };
  const rustle = (loud = 0.12, wait = 0) => sound.burst({ type: 'bandpass', from: 2300, to: 1200, q: 0.5, long: 0.4, loud, wait, attack: 0.08 });
  const blink = () => { g.wake = true; g.blink = 1; }; // the eyes need a moment for the dark, and for the light
  if (what === 'enter') { blink(); rustle(); tell('enter', 'A tortoise dug this burrow. It is cool by day, mild at night, and somebody may be at home.', { long: 6000 }); } else if (what === 'leave') { blink(); follow.reset(p); rustle(); } else if (what === 'lick') {
    sound.burst({ type: 'highpass', from: 5200, to: 3800, long: 0.06, loud: 0.07 });
    const found = p.trails.filter((t) => t.points.some((q) => flat(q, p) < 8)).length;
    tell(found ? 'lick' : 'lick0', found ? 'Your tongue picks up tiny bits of scent. Its two tips feel on which side a trail is stronger.' : 'No trail here. Go on a little and try again.', { long: 6000 });
  } else if (what === 'trail') { sound.chime(1); ui.hint(SMELLS[data.kind].say, { long: 6500 }); } else if (what === 'hiss') {
    sound.voice(p.id, 0.05, 0, { most: 1.6 });
    rustle(0.25, 0.1);
    buzz(60);
    tell('hiss', 'You flatten your neck, hiss and shake your tail in the leaves. It is all show: you hardly ever bite people.', { long: 6500 });
  } else if (what === 'rattle') { sound.sting(); ui.hint(data.s.id === RATTLER ? 'A diamondback rattlesnake! It warns you with its rattle. Its venom does little to you, but the bite hurts.' : 'A cottonmouth! It opens its white mouth to warn you. Its venom does little to you, but the bite hurts.', { long: 5200 }); } else if (what === 'tell') { sound.burst({ from: 900, to: 1500, q: 2, long: 0.25, loud: 0.35 }); buzz(30); if ((p.told ?? 0) < 3) { p.told = (p.told ?? 0) + 1; ui.hint('It draws back! Tap Dodge.', { bad: true, long: 1500 }); } } else if (what === 'duck' || what === 'dart') rustle(0.2);
  else if (what === 'dodged') { sound.burst({ from: 1500, to: 400, long: 0.09, loud: 0.4 }); effects.puff(data.duel.goal.x, data.h, data.duel.goal.z, 0.12); if ((p.told ?? 0) < 6) { p.told += 1; ui.hint('It missed! Now tap Grab.', { long: 1600 }); } } else if (what === 'bitten') {
    sound.hurt();
    follow.shake = 0.9; // eslint-disable-line no-param-reassign
    buzz(120);
    ui.hint(p.bites > 1 ? 'It hit you again. Dodge when it draws back its head, not before.' : 'It bit you. The venom of a rattlesnake does little to an indigo snake, but it hurts.', { bad: true, long: 4500 });
  } else if (what === 'early') ui.hint('Too early! Wait until its strike has missed.', { bad: true, long: 2600 }); else if (what === 'seized') { sound.snap(); follow.shake = 0.7; buzz(50); ui.hint('You have its head! Hold the button and press it to the ground.', { long: 3600 }); } else if (what === 'press') { buzz(15); rustle(0.16); } else if (what === 'slip') ui.hint('It has slipped away. Get ready again.', { long: 3000 }); // eslint-disable-line no-param-reassign
  else if (what === 'pinned') { sound.chime(2); ui.hint('Got it. You swallow a snake head first, in one piece. That takes a while.', { long: 5000 }); } else if (what === 'eat') {
    sound.eat();
    buzz(35);
    effects.signs('spark', ...head(), 0.03, 4);
    game.fed(data);
    if (VENOM.includes(data.s.id)) { ui.cheer(`${guide[data.s.id].name} eaten`); tell('ruler', 'Indigo snakes hunt every kind of snake, even venomous ones. That is why scientists named them after a Greek word for the ruler of the forest.', { long: 7500 }); }
  } else if (what === 'lodgers') data.forEach((c) => { if (!MET[c.s.id] || p.met.has(c.s.id)) return; p.met.add(c.s.id); effects.signs(c.s.id === OWNER ? 'heart' : 'spark', c.x, c.y + 0.16, c.z, 0.03, 2); ui.hint(MET[c.s.id], { long: 6000 }); });
  else if (what === 'nest') rustle(); else if (what === 'swerve') { sound.flap(0.7); ui.hint('It missed you!', { long: 2200 }); } else if (what === 'climb') { rustle(0.2); tell('climb', 'Indigo snakes mostly stay on the ground. Now and then one climbs a shrub or a tree to look for food.', { long: 6000 }); } else if (what === 'down') rustle(); else if (what === 'deep') tell('deep', 'Too far out. Your trails are on land.'); else if (what === 'egg') { sound.chime(1); effects.signs('spark', data.x, data.y + 0.08, data.z, 0.03, 2); } else if (what === 'laid') { effects.signs('heart', p.x, p.y + 0.15, p.z, 0.05, 3); ui.hint(`${data.eggs} long white eggs. In about three months the young hatch, and nobody has to show them how to be a snake.`, { long: 8000 }); } else if (what === 'shared') { sound.chime(3); ui.hint('Outside the sand burns, down here it stays cool. Many indigo snakes depend on the burrows that tortoises dig.', { long: 7000 }); } else if (what === 'attack') rustle(0.2); else return false;
  return true;
}

function show(dt, p, game) {
  const { g, view, follow, sound, tell } = game;
  const { people } = g;
  const { life } = p;
  people.arrows ??= new Arrows(people.group);
  people.arrows.draw(p);
  people.burrow ??= new Inside(view, people, g.place.id);
  const eyes = people.burrow;
  if (!eyes.long1) { eyes.long1 = true; eyes.eggs.scale.set(0.62, 0.62, 2.1); } // the eggs of a snake are long
  eyes.lay(p.den ? p.nest : null);
  eyes.open(p.den && !view.xr ? p.den : null);
  if (p.den && !view.xr) {
    follow.view = eyes.look(dt, p.down, 0);
    follow.free = 0;
    p.side = follow.view;
    p.tone = eyes.light(p.down, p.x, p.y, p.z);
    life.all.forEach((c) => { if (c.b === p.den) c.tone = c.down > -0.3 ? eyes.light(c.down, c.x, c.y, c.z) : 1; });
  } else Object.assign(p, { tone: 1, side: undefined });
  // what it caught goes down head first
  if (p.held) {
    const { p: c, t } = p.held;
    const [x, y, z] = p.coils.mouth();
    const k = smooth(0.5, 1.5, t);
    const out = view.herd.kinds[c.s.id].head.size[2] * (p.held.size ?? c.size) * 0.42 * (1 - k);
    Object.assign(c, { x: x + Math.sin(p.yaw + p.coils.aim) * out, y: lerp(y, floor(p, x, z), 0.8), z: z + Math.cos(p.yaw + p.coils.aim) * out, yaw: p.yaw + p.coils.aim + Math.PI });
    p.coils.jaw = 0.35 + 0.25 * Math.sin(t * 14);
    if (t > 0.9 && !p.held.gone) { p.held.gone = true; p.coils.lumps.push({ d: 0.07, r: 0.3, full: 0.3, w: 0.055 }); }
  }
  // the rattle of a rattlesnake that has seen us
  const c = p.rival;
  if (c?.alive && c.s.id === RATTLER && (c.coils?.shake ?? 0) > 0.4) {
    p.buzzing = (p.buzzing ?? 0) - dt;
    if (p.buzzing <= 0) { p.buzzing = 1.5; sound.voice(RATTLER, clamp(flat(c, p) / 7, 0.05, 0.9), 0, { most: 1.7 }); }
  }
  const road = people.events.find((e) => e.cars);
  if (road && crossed(p, road.cars)) people.on('harm', 'road');
  if (road && p.v < 0.1 && !p.den && p.h > 0 && road.cars[0].nearest(p).off < road.kind.half) tell('warm', 'The road is warm, and that feels good. It is also a trap: cars come fast here. Lie in the sun somewhere else.', { bad: true, long: 6500 });
}

export default {
  name: 'Eastern indigo snake', lives: 'Follows trails with its tongue and fears no rattlesnake.',
  size: 1.1, main: ['bite', 'Grab'], back: 1.7, up: 0.75, look: 0.08, gap: 0.12,
  land: 0.6, water: 0.5, turn: 4.2, reach: 0.32, lunge: 0.32, cone: 1, width: 0.1,
  clip: 'idle', hit: 0.32, over: 1.1, meal: 1, hunger: 1 / 420, near: { all: 0.7, soar: 0.9 },
  front: 0.06, thick: 0.1, wide: 0.12, push: 0.1, wake: 0, mouth: () => [0.08, 0.02, 1.6], home: 'burrow',
  fears: 'Hawks, cars, and people who are afraid of snakes', flight: 'Slip into a burrow or under a bush. If it dives at you, tap Dart when the button lights up.',
  hunted: 2.2, begin: 7.7, bed: [18.7, 6],
  plan, goals, press, steer, needs, sense, heard, show, coat,
  gone(p, { g }) { p.trunk = null; p.tone = 1; g.people?.burrow?.open(null); g.people?.arrows?.hide(); if (p.grip) loose(p); Object.assign(p, { rival: null, foe: null }); if (p.den) { const at = p.den.at(-0.4); Object.assign(p, { ...at, den: null, h: p.land.height(at.x, at.z) }); p.y = p.h; } },
  rests: ({ player: p }) => p.still > 0.6 && inside(p),
  bodies: (place) => [RATTLER, OWNER, ...SLEEPERS[place]], comes: (place) => (BARE.includes(place) ? [HAWK] : []), meets: [RATTLER, HAWK, 'gopher_frog', 'beach_mouse'],
  icons: {
    tongue: '<path d="M4 14c0-3 3-5.500 6.500-5.500 3 0 5.500 1.500 5.500 3.500M4 14c1.500 2 4 3 6.500 3 3 0 5.500-1.500 5.500-3.500M16 12.500h3M19 12.500l2.500-2M19 12.500l2.500 2M9 11.500h.01"/>',
    climb: '<path d="M9 3v18M15 3v18M7 17c4-1 10-2 10-4s-10-2-10-4 5-3 9-3.500M16 5.500h.01"/>',
    hiss: '<path d="M4 9c4-3 9-3 12 0M4 15c4 3 9 3 12 0M4 9v6M18.500 9.500l3-1.500M19 12h3M18.500 14.500l3 1.500M8 11h.01"/>',
    dodge: '<path d="M20 12H8M12 7l-5 5 5 5M4 6v12"/>',
    egg: '<path d="M8 8.500a3.500 3.500 0 1 0 .01 0M16 8.500a3.500 3.500 0 1 0 .01 0M12 14a3.500 3.500 0 1 0 .01 0"/>',
  },
  pose(p, herd, first) { p.coils.write(herd.data, (n) => herd.spot(first + n), p, clamp(p.life.time - (p.drawn ?? 0), 0, 0.1)); p.drawn = p.life.time; },
  born(p) {
    const { life } = p;
    Object.assign(p, { known: new Map(), been: new Set(), met: new Set(), smelled: new Set(), trails: [], den: null, down: 0, curled: 0, hissing: 0, guard: 0, wins: 0, coils: new Body(life.herd.kinds[p.id].head, p.size) });
    p.throwClear = () => {}; // whoever holds the head does not throw the rest
    const first = burrows(life, p.x, p.z, 60).find((b) => roomy(p, b));
    // the day begins in a burrow, with the light before its nose
    if (first) { const b = burrow(p, first); p.been.add(b.key); Object.assign(p, { home: b, den: b, hole: b, yaw: b.turn, down: 1.9, ...b.at(1.9) }); }
    p.coils.settle(p.x, p.z, p.yaw, under(p));
    Object.assign(p, { was: { x: p.x, z: p.z }, y: floor(p, p.x, p.z), h: p.land.height(p.x, p.z) });
    p.body.core = 25; // the night down there was mild
    neighbor(p);
    life.house = (c, dt) => { const b = p.den; if (!b || flat({ x: c.den.fx ?? c.den.x, z: c.den.fz ?? c.den.z }, b) > 0.5) return false; host(life, c, dt, b); return true; };
    p.call = () => call(p);
  },
  buttons(p) {
    if (p.grip) { const held = p.grip.c.duel.stage === 'held'; return { main: ['bite', 'Hold', { want: held, off: !held }], second: ['dodge', 'Dodge', { off: true }], extra: ['hiss', 'Hiss', { hidden: true }], ready: held ? p.grip.k : 0 }; }
    if (faces(p)) return { main: ['bite', 'Grab', { want: open(p) }], second: ['dodge', 'Dodge', { want: p.rival.duel.stage === 'tell' }], extra: ['hiss', 'Hiss', {}], ready: 0 };
    return { main: ['bite', 'Grab', {}], second: after(p) && !p.den ? ['run', 'Dart', { want: late(p), off: p.rest <= 0.12 }] : ['tongue', 'Tongue', { want: !p.lick }], extra: nests(p) ? ['egg', 'Nest', { want: true }] : p.trunk ? ['climb', 'Down', { off: p.trunk.down }] : p.tree && !after(p) ? ['climb', 'Climb', {}] : ['hiss', 'Hiss', { hidden: p.state !== 'free' }], ready: 0 };
  },
  ends: {
    eaten: () => ['The hawk was faster', 'Big hawks hunt young indigo snakes. A grown one has few enemies, apart from people and their cars. Bushes and burrows keep it safe.'],
    road: () => ['A car did not stop', 'A long snake needs time to cross a road, and many indigo snakes die that way. If you see a snake cross, slow down and let it pass.'],
    heat: () => ['The sun was too hot', 'A snake cannot sweat. When the sand gets hot, an indigo snake needs the shade of a bush or a cool burrow.'],
    cold: () => ['It got too cold', 'A cold snake can hardly move. A tortoise burrow stays mild when the night is cold, and in the morning the sun helps.'],
    hunger: () => ['You ran out of strength', 'An indigo snake is always on the move and needs a lot of land to find enough to eat. Where houses and roads cut it up, it goes hungry.'],
  },
  lessons: {
    scrub: ['A burrow is no place for gas', 'Some people used to pour gasoline into tortoise burrows to drive out rattlesnakes. It killed everybody inside, and indigo snakes too. Today the indigo snake is protected by law, and so are the burrows. Without a permit nobody may catch, keep or kill one.', 'eastern_indigo_snake'],
    pineland: ['The snake that came home', 'Indigo snakes were gone from this part of Florida for more than thirty years. Since 2017 people have set young ones free every year in a preserve north of here. In 2023 they found two that had hatched in the wild.', 'eastern_indigo_snake'],
    canaveral: ['Long snake, wide road', 'An indigo snake needs more land than any other snake in North America, and sooner or later it meets a road. If you see a snake there, drive slowly and let it cross. It is not after you: it is on its way home.', 'eastern_indigo_snake'],
  },
  changed: 'Nobody can see a scent. The arrows show what a snake may learn with its tongue. That indigo snakes smell other snakes is proven. How well they can tell which way one went is not. A real duel is over in moments, and mostly the indigo snake wins without a scratch. A meal like that lasts it for days. A female lays once a year, and indigo snakes are rare: you would look for a long time to meet one.',
};

/** Ground that does not fall away over the tunnel, and nothing big in front of the door. */
function roomy(p, at) {
  const b = new Burrow(p.land, at);
  for (let s = 1; s <= LONG; s += 0.6) if (b.ground(s) < b.h - 0.25) return false;
  return b.h > 0.9 && !p.land.clearOf(b.at(-0.9), 0.5);
}
