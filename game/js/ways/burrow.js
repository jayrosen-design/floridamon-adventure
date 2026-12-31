// The burrow of a gopher tortoise is a refuge for hundreds of other kinds. Small animals run into the nearest one when a hunter comes, and most of them sleep in it. Where a place has no burrows they live like everybody else.
import { hides } from '../moods.js';

const awake = ({ day }, hour) => !day || (day[0] < day[1] ? hour >= day[0] && hour <= day[1] : hour >= day[0] || hour <= day[1]);
const DEEP = -5; // out of sight and out of reach

/** The nearest burrow, looked up once in a while. */
function hole(life, c) {
  if (!(c.looked > life.time)) { c.looked = life.time + 4 + life.rnd() * 3; [c.hole] = life.tops(c.x, c.z, 24, (k) => k.id === 'gopher_burrow'); }
  return c.hole;
}

/** Whoever has just come lives near a burrow, if there is one where the player does not see it appear. */
function settle(life, c, player) {
  c.settled = true;
  const b = hole(life, c);
  if (!b || (life.time > 1 && Math.hypot(b.x - player.x, b.z - player.z) < c.s.far * 0.6)) return;
  const at = life.land.find(life.rnd, b.x, b.z, 0.9, 5, (h) => h >= c.s.like[0] && h <= c.s.like[1]);
  if (at) Object.assign(c, { x: at.x, z: at.z, h: at.h, y: at.h });
}

function think(life, c, player) {
  if (!c.settled) settle(life, c, player);
  const up = awake(c.s, life.hour) && !(life.climate && hides(life.climate, c.s)); // or too hot, or too cold
  if (c.den) {
    if (life.time < c.out || !up) return true;
    const a = life.rnd() * 6.28;
    if (c.b) Object.assign(c, { x: c.den.fx, z: c.den.fz, h: life.land.height(c.den.fx, c.den.fz), b: null, pitch: 0, tone: 1 }); // it sat in the tunnel of a tortoise that somebody plays
    Object.assign(c, { den: null, air: false, y: c.h, v: 0, state: 'go', goal: { x: c.x + Math.sin(a) * 3, z: c.z + Math.cos(a) * 3 }, t: 8, food: Math.max(c.food, 0.5) });
    return true;
  }
  const b = hole(life, c);
  if (!b || c.state === 'eat') return false;
  const from = life.scared(c, player);
  const d = Math.hypot(b.x - c.x, b.z - c.z);
  const free = !from || d < Math.hypot(b.x - from.x, b.z - from.z); // not past the hunter
  if ((from && d < 12 && free) || !up) {
    if (from && c.state !== 'flee') life.on('flee', c, from);
    Object.assign(c, { bound: true, goal: { x: b.x, z: b.z }, state: from ? 'flee' : 'go', prey: null, t: 3 });
    return true;
  }
  c.bound = false;
  return false;
}

function step(life, c, dt) {
  if (c.den) { if (!life.house?.(c, dt)) c.y = DEEP; return; } // house: the player is at home in the same burrow, and sees who comes in
  life.walker(c, dt);
  if (c.bound && c.hole && Math.hypot(c.hole.x - c.x, c.hole.z - c.z) < 0.55) Object.assign(c, { den: c.hole, bound: false, air: true, y: DEEP, v: 0, goal: null, state: 'den', out: life.time + life.rnd.range(12, 30) });
}

export default { think, step };
