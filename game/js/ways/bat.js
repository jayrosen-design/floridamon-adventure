// Bats that live with people. By day they hang between the boards of the houses that were built for them (place.houses), by night they hunt insects on the wing, high over grass and water. Rain keeps them in.
import { around, clamp, damp, turnTo } from '../util.js';

const APART = 0.21; // metres from board to board. In truth there is hardly room for a thumb between them
const awake = ([from, to], hour) => hour >= from || hour <= to;
/** Where the boards of a house hang, side by side across it. */
export const boards = (h) => { const n = Math.floor((h.w - 0.3) / APART); return Array.from({ length: n }, (_, i) => h.x + (i - (n - 1) / 2) * APART); };
const near = (life, p) => life.place.houses?.map((h) => ({ h, d: Math.hypot(h.x - p.x, h.z - p.z) })).sort((a, b) => a.d - b.d)[0];
const resting = (life, s, player) => !awake(s.day, life.hour) || player.rain > 0.5;

/** A free place on one of the boards, head down at its lower edge. */
function bed(life, c) {
  const { rnd, land } = life;
  const { h } = near(life, c);
  const side = rnd() < 0.5 ? 1 : -1;
  return { x: rnd.pick(boards(h)) + side * 0.03, y: land.height(h.x, h.z) + h.floor - 0.015, z: h.z + rnd.range(-0.46, 0.46) * h.d, yaw: (side * Math.PI) / 2 };
}

/** Flies through no wall: whoever comes against a house is put beside it. The way in is from below. */
export function outside(p, houses, land) {
  houses?.forEach((h) => {
    const [dx, dz, up] = [p.x - h.x, p.z - h.z, p.y - land.height(h.x, h.z)];
    const [ox, oz] = [h.w / 2 + 0.4 - Math.abs(dx), h.d / 2 + 0.4 - Math.abs(dz)];
    if (up < h.floor - 0.3 || up > h.ridge + 0.3 || ox < 0 || oz < 0) return;
    if (ox < oz) p.x += Math.sign(dx || 1) * ox; else p.z += Math.sign(dz || 1) * oz; // eslint-disable-line no-param-reassign
  });
}

/** What it flies to next: a midge from a cloud, a moth, or just another corner of the night. */
function choose(life, c, player) {
  const { rnd, land } = life;
  const moth = c.food < 0.8 && life.all.find((p) => c.s.eats.has(p.s.id) && p.alive && !p.keep && !(p.rest > 0) && Math.hypot(p.x - c.x, p.z - c.z) < c.s.sight);
  const cloud = !moth && rnd() < 0.5 && life.swarms?.near(c.x, c.z, 26);
  const prey = moth || (cloud && rnd.pick(cloud.flies));
  if (prey?.alive) { Object.assign(c, { prey, t: 4 }); return; }
  const [x, z] = [player.x + rnd.range(-34, 34), player.z + rnd.range(-34, 34)];
  Object.assign(c, { t: rnd.range(1.5, 5), goal: { x, z, y: Math.max(land.height(x, z), 0) + land.vegAt(x, z) + rnd.range(2.5, 10) } });
}

export default {
  /** By day there are none but in the houses. */
  away: (life, player, s) => resting(life, s, player) && !(near(life, player)?.d < s.far * 1.2),

  begin(life, c) {
    const inside = near(life, c) && !awake(c.s.day, life.hour);
    Object.assign(c, { air: true, home: null, spot: inside ? bed(life, c) : null, state: inside ? 'sleep' : 'go' });
    if (inside) Object.assign(c, c.spot); else c.y = Math.max(c.h, 0) + life.land.vegAt(c.x, c.z) + life.rnd.range(3, 9);
  },

  think(life, c, player) {
    if (resting(life, c.s, player) && near(life, c)) { if (!c.spot) Object.assign(c, { spot: bed(life, c), prey: null, state: 'home' }); return true; }
    if (c.spot) { if (life.rnd() < 0.2) Object.assign(c, { spot: null, state: 'go', v: 1.5, vy: -3, t: 1, goal: { x: c.x, y: c.y - 2.4, z: c.z + (life.rnd() < 0.5 ? 9 : -9) } }); return true; } // it lets go, falls and flies
    if (c.prey && (!c.prey.alive || c.t <= 0)) c.prey = null;
    c.food = Math.max(0, c.food - 0.004);
    if (!c.prey && (c.t <= 0 || !c.goal)) choose(life, c, player);
    return true;
  },

  step(life, c, dt) {
    const { s, spot, prey } = c;
    if (c.state === 'sleep') { Object.assign(c, spot, { v: 0, pitch: 0, roll: 0 }); life.play(c, 'idle'); life.advance(c, dt / life.length(c, 'idle')); return; }
    const under = spot && Math.hypot(spot.x - c.x, spot.z - c.z) > 1.6; // home from below: first under the house, then up between the boards
    const g = under ? { x: spot.x, y: spot.y - 2.2, z: spot.z } : spot ?? prey ?? c.goal ?? c; // eslint-disable-line no-nested-ternary
    const [dx, dy, dz] = [g.x - c.x, g.y - c.y, g.z - c.z];
    const d = Math.hypot(dx, dz);
    const before = c.yaw;
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz) + 0.35 * Math.sin(life.time * 4.1 + c.seed), (prey ? 4.6 : 3.1) * dt);
    c.v = damp(c.v, spot && !under ? clamp(d * 2, 0.3, 2) : prey ? s.run : s.walk, 2.4, dt); // eslint-disable-line no-nested-ternary
    c.vy = damp(c.vy, clamp((dy / Math.max(d, 1)) * Math.max(c.v, 2.5), -6, 5), 5, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.h = life.land.height(c.x, c.z);
    const wood = life.land.vegAt(c.x, c.z);
    c.y = Math.max(Math.max(c.h, 0) + 0.3, c.y + (c.vy + (!spot && wood > 2 && c.y < c.h + wood ? 5 : 0)) * dt); // up over the crowns
    if (!spot) outside(c, life.place.houses, life.land);
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.1, -0.7, 0.7), 6, dt);
    c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.3, -1.1, 1.1), 7, dt);
    life.play(c, 'move');
    life.advance(c, dt / life.length(c, 'move'));
    if (spot && !under && d < 0.35 && Math.abs(dy) < 0.4) Object.assign(c, spot, { state: 'sleep', goal: null });
    if (!spot && prey && Math.hypot(dx, dy, dz) < 0.55) {
      if (prey.swarm) life.swarms.eat(prey); else { life.eaten(prey, c); life.on('catch', c, prey); }
      Object.assign(c, { prey: null, t: 0, food: Math.min(1, c.food + (prey.swarm ? 0.05 : 0.4)) });
    }
  },
};
