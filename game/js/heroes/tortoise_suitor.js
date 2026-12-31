// The male that courts the tortoise you play: he comes over the sand, walks round her in a circle and bobs his head.
import { SPECIES } from '../species.js';
import { around, damp, turnTo } from '../util.js';

const ROUND = 0.62; // m between the two while he circles
const BOB = 1.9; // seconds
const FULL = 6.28;

const SUITOR = {
  think: () => true,
  step(life, c, dt) {
    const { lady: p } = c;
    const from = p.den ? p.den.at(-0.9) : p; // he waits at the door for her
    const d = Math.hypot(from.x - c.x, from.z - c.z);
    const to = Math.atan2(from.x - c.x, from.z - c.z);
    let [want, yaw] = [0, c.yaw];
    c.bob -= dt;
    if (c.bob > 0) yaw = to;
    else if (d > ROUND + 0.5) { yaw = to; want = 0.34; } else if (p.den) { yaw = to; if (c.bob < -4) bow(life, c); } else {
      yaw = to + 1.57 - (d - ROUND) * 1.6; // round her, and never too close
      want = 0.24;
      c.round += (c.v * dt) / Math.max(d, 0.3);
      if (c.round > (c.bows * FULL) / 4) bow(life, c);
    }
    c.yaw = turnTo(c.yaw, yaw, 3 * dt);
    c.v = damp(c.v, want * (Math.abs(around(c.yaw, yaw)) > 1 ? 0.3 : 1), 6, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    life.land.clearOf(c, 0.15);
    c.h = life.land.height(c.x, c.z);
    c.y = c.h;
    life.lean(c, dt);
    if (c.bob > 0) { life.play(c, 'bob'); life.advance(c, dt / BOB); } else life.step(c, dt, false);
  },
};

function bow(life, c) { Object.assign(c, { bob: BOB, bows: c.bows + 1 }); life.play(c, 'bob', 0); life.on('call', c); }

/** He sets out for her. When c.round has come to a full circle, they are a pair. */
export function court(p) {
  const { life } = p;
  const at = life.land.find(life.rnd, p.x, p.z, 7, 11, (h) => h > 0.2, 60) ?? { x: p.x + 7, z: p.z };
  const c = life.add({ ...SPECIES.gopher_tortoise, way: SUITOR, eats: new Set() }, at.x, at.z, { keep: true, size: 0.96 });
  return Object.assign(c, { lady: p, round: 0, bows: 0, bob: 0, state: 'go' });
}

/** Then he goes his own way, as one of the wild ones. */
export function part(c) { Object.assign(c, { s: SPECIES.gopher_tortoise, keep: false, lady: null, state: 'go', goal: null, t: 0 }); }
