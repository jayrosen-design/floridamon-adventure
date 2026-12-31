// The guests in the burrow of a gopher tortoise: who comes in each place, how they get in and out, and what is worth knowing about them.
import { SPECIES } from '../species.js';
import { damp, turnTo } from '../util.js';

/** Who comes in, in this order: the first ones go deepest. */
export const GUESTS = {
  scrub: ['florida_mouse', 'gopher_frog', 'eastern_indigo_snake', 'eastern_cottontail', 'florida_scrub_lizard'],
  pineland: ['gopher_frog', 'eastern_diamondback_rattlesnake', 'virginia_opossum', 'eastern_cottontail'],
  canaveral: ['beach_mouse', 'eastern_indigo_snake', 'virginia_opossum', 'eastern_cottontail'],
};
/** Two that nobody has to wait for: they live in there. */
export const LODGERS = [['crickets', 1.4], ['beetles', 3.1]];
export const TOLD = {
  crickets: 'Gopher crickets hang from the ceiling. They live in burrows like yours. Gopher frogs like to eat crickets.',
  beetles: 'Tiny black beetles. Some kinds live only in tortoise burrows. They clear away your dung.',
  florida_mouse: 'A Florida mouse. It digs a small side tunnel off yours and builds its nest there.',
  gopher_frog: 'A gopher frog. It spends most of the year in tortoise burrows, and comes out at night to hunt insects.',
  eastern_indigo_snake: 'An indigo snake, the longest native snake in the country. It has no venom, and often lays its eggs in a tortoise burrow.',
  eastern_cottontail: 'A rabbit. It feeds outside and borrows your tunnel to hide.',
  florida_scrub_lizard: 'A scrub lizard. It lives in Florida and nowhere else.',
  eastern_diamondback_rattlesnake: 'A diamondback rattlesnake. It has venom, but it would rather hide than bite, and it eats rabbits and rats, not you.',
  virginia_opossum: 'An opossum. It roams at night, and finds shelter in tortoise burrows.',
  beach_mouse: 'A beach mouse from the dunes. Its kind is rare, and shelters in tortoise burrows near the launch pads.',
};
const SPOT = 0.095; // m behind the middle of the tunnel, so that the tortoise can pass in front

/** Along the tunnel to where a guest wants to be. */
function crawl(life, c, dt) {
  const { b } = c;
  if (c.goes) { c.late += dt; if (c.late > 3) c.off = true; } // one after the other
  const to = c.off ? -0.4 : c.seat;
  const d = to - c.down;
  const v = Math.abs(d) > 0.02 ? Math.min(c.quick, Math.abs(d) * 4 + 0.05) : 0;
  c.v = damp(c.v, v, 8, dt);
  c.down += Math.sign(d) * Math.min(Math.abs(d), c.v * dt);
  const { x, z } = b.at(c.down, -SPOT);
  const inward = v > 0 ? !c.off : c.snake;
  c.yaw = turnTo(c.yaw, inward ? b.in : b.turn, 7 * dt);
  c.pitch = damp(c.pitch, Math.atan(b.slope(c.down)) * (inward ? -1 : 1), 9, dt);
  Object.assign(c, { x, z, h: b.ground(c.down), y: b.floor(Math.max(c.down, 0)), roll: 0, state: v > 0 ? 'go' : 'idle' });
  life.step(c, dt, c.quick > c.s.walk * 2);
  if (c.off && c.down < -0.3) Object.assign(c, { s: SPECIES[c.s.id], keep: false, guest: false, goes: false, b: null, state: 'go', y: c.h, t: 8, tone: 1, goal: { x: c.x - b.dx * 6, z: c.z - b.dz * 6 } }); // from here on it is one of the wild ones
}

/** Over the ground to the mouth, down the tunnel, and out again when it is time. */
const GUEST = {
  think: () => true,
  step(life, c, dt) {
    const { b } = c;
    if (c.down !== null) { crawl(life, c, dt); return; }
    c.late += dt;
    const [s, side] = b.from(c);
    if (s > -0.45 && Math.abs(side) < 0.3) { c.down = Math.max(s, -0.4); return; }
    const front = b.at(s > -0.9 || Math.abs(side) > 0.5 ? -1 : -0.3);
    if (c.late > 14) Object.assign(c, { x: front.x, z: front.z }); // held up by a bush
    Object.assign(c, { goal: front, state: 'go', t: 5, pace: c.quick });
    life.walker(c, dt);
  },
};

/** A young rabbit comes: a grown one would sit with its ears in the ceiling. */
const big = (id) => { const { size: [a, b] } = SPECIES[id]; return ((a + b) / 2) * (id === 'eastern_cottontail' ? 0.78 : 1); };

/** Sends for a guest: it comes from away metres off, quick or slow. seat: how far down it stays. */
export function invite(life, b, id, seat, { away = [6, 9], hurry = false } = {}) {
  const s = SPECIES[id];
  const at = life.land.find(life.rnd, b.x, b.z, ...away, (h, x, z) => h > 0.1 && b.from({ x, z })[0] < 1, 40) ?? b.at(-away[0]);
  const c = life.add({ ...s, way: GUEST, eats: new Set() }, at.x, at.z, { keep: true, size: big(id), guest: true });
  return Object.assign(c, { b, seat, down: null, late: 0, off: false, snake: /snake/.test(id), quick: hurry ? Math.max(s.run * 0.6, 0.9) : Math.max(s.walk * 1.4, 0.35) });
}

/** How much of the tunnel it takes. */
export const long = (life, id) => { const { head: { size } } = life.herd.kinds[id]; return Math.max(size[0] * 0.4, size[2]) * big(id); };

/** A wild animal that ran into the burrow of the player is not out of the world: it sits there and waits. */
export function host(life, c, dt, b) {
  if (c.down === undefined || c.b !== b) Object.assign(c, { b, down: 0, off: false, snake: /snake/.test(c.s.id), quick: Math.max(c.s.walk, 0.5), seat: Math.min(b.long - 0.4, 1.3 + (c.seed % 1) * (b.long - 2)) });
  crawl(life, c, dt);
}
