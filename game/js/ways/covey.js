// The life of quail: they walk and feed in the grass in twos, sit tight when something comes near, and at the last moment all burst into the air together.
import { around, clamp, damp, turnTo } from '../util.js';

function burst(life, c, from) {
  const { rnd } = life;
  Object.assign(c, { air: true, state: 'flee', goal: null, t: rnd.range(1.7, 3), vy: 4.6, v: 4, course: Math.atan2(c.x - from.x, c.z - from.z) + rnd.range(-0.7, 0.7) });
  c.yaw = c.course;
  life.on('fly', c);
}

export default {
  back(life, c) { if (c.air) Object.assign(c, { course: c.yaw, t: 1, state: 'flee' }); },

  think(life, c, player) {
    if (c.air) return true;
    const big = player.alive && player.s.far > 60 && Math.hypot(player.x - c.x, player.y - c.y, player.z - c.z) < 1 + 2.4 * player.seen ? player : null;
    const danger = life.scared(c, player) ?? big;
    if (!danger) return false;
    life.all.filter((o) => o.s === c.s && !o.air && Math.hypot(o.x - c.x, o.z - c.z) < 9).forEach((o) => burst(life, o, danger));
    return true;
  },

  step(life, c, dt) {
    if (!c.air) { life.walker(c, dt); return; }
    c.h = life.land.height(c.x, c.z);
    const wet = life.land.height(c.x + Math.sin(c.yaw) * 14, c.z + Math.cos(c.yaw) * 14) < c.s.like[0];
    if (wet) c.course += dt * 1.6; // not down into the water
    const before = c.yaw;
    c.yaw = turnTo(c.yaw, c.course, 2.5 * dt);
    c.v = damp(c.v, c.t > 0 ? 12.5 : 7, 2.5, dt);
    const high = c.t > 0 || c.h < c.s.like[0] ? 2.2 : 0;
    c.vy = damp(c.vy, clamp((Math.max(c.h, 0) + high - c.y) * 1.6, -2.2, 4.6), 4, dt);
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.y += c.vy * dt;
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.1, -0.6, 0.3), 6, dt);
    c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.3, -0.8, 0.8), 5, dt);
    life.play(c, 'fly');
    if (c.t > 0 || Math.sin(life.time * 5 + c.seed) > 0.3) life.advance(c, dt / life.length(c, 'fly')); // whirring first, then long glides on stiff wings
    if (!high && c.y < c.h + 0.12) { Object.assign(c, { air: false, state: 'idle', t: life.rnd.range(4, 9), y: c.h, v: 1.2 }); life.play(c, 'idle'); }
  },
};
