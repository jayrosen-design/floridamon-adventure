// The eastern indigo snake has no legs, no venom and no fear of rattlesnakes. It follows trails with its tongue, hunts in the open and down in the burrows of tortoises, and sleeps there too.
// p.coils: its body (snake_body.js). p.hole: a burrow close by. p.den: the burrow it is in, p.down: how many metres in.
import { around, clamp, damp, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import Body from './snake_body.js';
import Inside, { Burrow, burrows } from './tortoise_burrow.js';
import { host } from './tortoise_guests.js';

const TIGHT = 0.13; // m: no turn is narrower than this
const NEAR = 6; // m to a burrow that it takes notice of
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- in and out ----
/** One burrow is one thing, however often it is looked up. */
function burrow(p, at) { const { key } = at; if (!p.known.has(key)) p.known.set(key, new Burrow(p.land, at)); return p.known.get(key); }

/** What it lies on: the ground, the heap before a burrow, the floor of the tunnel, or the water. */
function floor(p, x, z) {
  const b = p.den ?? p.hole;
  if (b) { const [s, side] = b.from({ x, z }); if (s > 0 && p.den && Math.abs(side) < 0.32 && s < b.long) return b.floor(s); if (s > -2 && s < 0.6) return p.land.height(x, z) + b.heap({ x, z }); }
  const h = p.land.height(x, z);
  return h < 0.02 ? Math.max(h, p.life.sea(x, z) - 0.012) : h;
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

/** Down in the tunnel: along it in one lane, back in the other. */
function below(p, dt, way, push) {
  const { den: b, hero } = p;
  const [s, side] = b.from(p);
  const go = p.state === 'free' ? along(p, b, way, push) : 0;
  let want = 0;
  if (go) {
    const e = clamp(((go > 0 ? -0.05 : 0.06) - side) * 4, -0.6, 0.6);
    const to = go > 0 ? b.in - e : b.turn + e;
    let off = around(p.yaw, to);
    if (Math.abs(off) > 1.9) off = Math.abs(off) * (side < 0 ? -1 : 1) * Math.sign(Math.cos(around(b.in, p.yaw)) || 1); // it turns round where there is room
    want = Math.abs(go) * hero.land * 0.8 * clamp(1.3 - Math.abs(off) * 0.4, 0.3, 1);
    p.yaw += clamp(off, -1, 1) * Math.min(1, (p.v / 0.1) * dt);
  }
  p.v = damp(p.v, want, want > p.v ? 4 : 7, dt);
  slide(p, dt, 0.4);
  const [now, off] = b.from(p);
  const [wide] = b.room(clamp(now, 0, b.long - 0.12));
  const at = b.at(Math.min(now, b.long - 0.1), clamp(off, -wide + 0.05, wide - 0.05));
  if (now > 0.05) Object.assign(p, { x: at.x, z: at.z });
  p.down = Math.min(now, b.long - 0.1);
  Object.assign(p, { h: b.ground(p.down), y: b.floor(Math.max(0, p.down)) });
  p.grace = Math.max(p.grace, 0.4); // nobody gets at it down there
  if (p.down < -0.12 && s >= p.down) leave(p);
}

function enter(p, b) { Object.assign(p, { den: b, straight: true, angle: null, homing: null }); p.on('enter', b); }
function leave(p) { const b = p.den; Object.assign(p, { den: null, straight: true, angle: null }); p.on('leave', b); }

// ---- on the ground ----
/** Moves the head on; the body comes after it. calm: how much of its bends is left where there is no room. */
function slide(p, dt, calm = 1) {
  const ds = p.v * dt;
  p.x += Math.sin(p.yaw) * ds;
  p.z += Math.cos(p.yaw) * ds;
  if (!p.den) p.land.clearOf(p, p.hero.width);
  p.coils.go({ x: p.x, z: p.z, yaw: p.yaw, ds, waves: (0.012 + 0.045 * clamp(p.v / 0.6)) * calm, floor: (x, z) => floor(p, x, z), fix: p.den ? null : (at) => p.land.clearOf(at, 0.035) });
}

function wake(p) {
  const [near] = p.y < p.h - 0.6 ? burrows(p.life, p.x, p.z, 3) : [];
  Object.assign(p, { air: false, den: null });
  if (near) { const b = burrow(p, near); Object.assign(p, { den: b, hole: b, yaw: b.turn, ...b.at(1.6) }); }
  p.coils.settle(p.x, p.z, p.yaw, (x, z) => floor(p, x, z));
}

function steer(p, dt, way, push) {
  if (p.air || !p.was || flat(p, p.was) > 0.5) wake(p);
  if (p.den) below(p, dt, way, push);
  else {
    const { hero, land } = p;
    let want = 0;
    if (way !== null && p.state === 'free') {
      // whoever has just come out goes on, though the picture has turned
      const angle = around(p.look ?? 0, way);
      let to = way;
      if (p.straight) { p.angle ??= angle; if (Math.abs(around(p.angle, angle)) < 0.5) to = p.yaw; else p.straight = false; }
      const off = around(p.yaw, to);
      want = push * hero.land * clamp(1.25 - Math.abs(off) * 0.35, 0.35, 1) * (p.sick > 0 ? 0.6 : 1);
      p.yaw = turnTo(p.yaw, to, Math.min(hero.turn, p.v / TIGHT) * dt);
    } else { p.straight = false; p.angle = null; }
    p.v = damp(p.v, want, want > p.v ? 3.5 : 7, dt);
    if (p.hole) mouth(p, p.hole, dt);
    slide(p, dt);
    p.h = land.height(p.x, p.z);
    p.y = floor(p, p.x, p.z);
    if (p.hole && !p.den) { const [s, side] = p.hole.from(p); if (s > 0.03 && s < 0.4 && Math.abs(side) < 0.2 && Math.cos(around(p.yaw, p.hole.in)) > 0.2) enter(p, p.hole); }
  }
  Object.assign(p, { pitch: 0, roll: 0, bend: 0, was: { x: p.x, z: p.z } });
  p.life.play(p, 'idle');
  p.coils.ease(dt, { lift: p.v > 0.05 ? 0.16 : 0.42, aim: way === null || p.den ? 0 : clamp(around(p.yaw, way), -1.2, 1.2) * (p.v > 0.1 ? 0.2 : 0.7) }, 3);
}

/** A lane leads into the hole, trodden by its owner; the heap over the tunnel is no way. */
function mouth(p, b, dt) {
  const [s, side] = b.from(p);
  if (Math.cos(around(p.yaw, b.in)) > 0.3 && s > -0.9 && s < 0.1 && Math.abs(side) < 0.5) { const k = side * (1 - Math.exp(-dt * 7 * p.v)); p.x += b.dz * k; p.z -= b.dx * k; p.yaw = turnTo(p.yaw, b.in, 2 * p.v * dt); }
  const [a, c] = [(s - 0.24) / 0.36, side / 0.46];
  const k = Math.hypot(a, c);
  if (k < 1 && k > 0.001 && !(Math.abs(side) < 0.2 && s < 0.4)) { const at = b.at(0.24 + (a / k) * 0.36, (c / k) * 0.46); p.x = at.x; p.z = at.z; }
}

function needs(p, dt) {
  p.peekAt = (p.peekAt ?? 0) - dt;
  if (p.peekAt > 0) return;
  p.peekAt = 0.25;
  const [near] = burrows(p.life, p.x, p.z, NEAR);
  p.hole = near ? burrow(p, near) : null;
  if (p.den) p.seen = 0;
}

const plan = (n) => [
  eat(n, `Eat ${n} animals`, 'Tap Tongue to smell.'),
  bed('Sleep in a burrow', 'Before it gets dark, go down into a burrow.'),
];

function show(dt, p, { g, view, follow }) {
  const { people } = g;
  people.burrow ??= new Inside(view, people, g.place.id);
  const eyes = people.burrow;
  eyes.open(p.den && !view.xr ? p.den : null);
  p.eyes = eyes;
  if (p.den && !view.xr) { follow.view = eyes.look(dt, p.down, 0); follow.free = 0; p.side = follow.view; p.tone = eyes.light(p.down, p.x, p.y, p.z); } else { p.tone = 1; p.side = undefined; }
}

export default {
  name: 'Eastern indigo snake', lives: 'Follows trails with its tongue and is not afraid of rattlesnakes.',
  size: 1.1, main: ['bite', 'Grab'], back: 1.7, up: 0.75, look: 0.08, gap: 0.12,
  land: 0.6, water: 0.5, turn: 4.2, reach: 0.32, lunge: 0.3, cone: 0.9, width: 0.05, deepest: -3,
  clip: 'idle', hit: 0.3, over: 1.0, meal: 1, hunger: 1 / 420, near: { all: 0.7, soar: 0.9 },
  front: 0.06, thick: 0.1, wide: 0.12, push: 0.1, wake: 0, mouth: () => [0.08, 0.03, 1.2], home: 'burrow',
  fears: 'Hawks, cars and people who are afraid of snakes', flight: 'Slip into a burrow.',
  begin: 7.7, bed: [18.7, 6],
  plan, steer, needs, show,
  gone(p, { g }) { p.tone = 1; g.people?.burrow?.open(null); },
  rests: ({ player: p }) => p.still > 0.6 && Boolean(p.den) && p.down > 1,
  pose(p, herd, first) { const c = p.coils; c.write(herd.data, (n) => herd.spot(first + n), p, clamp(p.life.time - (p.drawn ?? 0), 0, 0.1)); p.drawn = p.life.time; },
  born(p) {
    const { life } = p;
    Object.assign(p, { known: new Map(), den: null, down: 0, coils: new Body(life.herd.kinds[p.id].head, p.size) });
    p.throwClear = () => {}; // whoever holds the head cannot throw the rest
    const [first] = burrows(life, p.x, p.z, 60);
    p.home = first ? burrow(p, first) : null;
    if (p.home) { Object.assign(p, { den: p.home, hole: p.home, yaw: p.home.turn, down: 1.9, ...p.home.at(1.9) }); }
    p.coils.settle(p.x, p.z, p.yaw, (x, z) => floor(p, x, z));
    Object.assign(p, { was: { x: p.x, z: p.z }, y: floor(p, p.x, p.z), h: p.land.height(p.x, p.z) });
    life.house = (c, dt) => { const b = p.den; if (!b || flat({ x: c.den.fx ?? c.den.x, z: c.den.fz ?? c.den.z }, b) > 0.5) return false; host(life, c, dt, b); return true; };
  },
};
