// A red-tailed hawk soars for a while, then sits in the top of a tall pine and looks for something that moves on the open sand.
import { clamp, damp, turnTo } from '../util.js';

const awake = ({ day: [from, to] }, hour) => hour >= from && hour <= to;

function think(life, c, player) {
  const { rnd } = life;
  if (c.state === 'dive' || c.tree) return true;
  const up = awake(c.s, life.hour);
  if (c.air) { // time for a rest
    if (!up || rnd() < 0.012) { const t = rnd.pick(life.tops(c.x, c.z, 70, (k) => k.top > 4)); if (t) Object.assign(c, { tree: { x: t.x, y: t.h + (t.y - t.h) * 0.95, z: t.z }, t: 25 }); }
    return true;
  }
  if (!up) return true;
  if (rnd() < 0.15) c.look = c.yaw + rnd.range(-1.6, 1.6);
  const prey = c.food < 0.4 && life.all.find((p) => c.s.eats.has(p.s.id) && !p.keep && p.y > -0.45 && Math.hypot(p.x - c.x, p.z - c.z) < 45);
  if (prey) Object.assign(c, { air: true, state: 'dive', prey, t: 0, food: 0.6 });
  else if (c.t <= 0 || life.scared(c, player)) { life.on('fly', c); Object.assign(c, { air: true, state: 'up', centre: { x: c.x + rnd.range(-20, 20), z: c.z + rnd.range(-20, 20) } }); }
  return true;
}

function step(life, c, dt, player) {
  if (!c.air) { // sits
    c.food -= dt * 0.006;
    c.yaw = turnTo(c.yaw, c.look ?? c.yaw, 1.5 * dt);
    c.pitch = damp(c.pitch, 0, 5, dt);
    c.roll = damp(c.roll, 0, 5, dt);
    life.play(c, 'idle');
    life.advance(c, dt / life.length(c, 'idle'));
    return;
  }
  if (!c.tree) { life.soar(c, dt, player); return; }
  const [dx, dy, dz] = [c.tree.x - c.x, c.tree.y - c.y, c.tree.z - c.z];
  const flat = Math.hypot(dx, dz);
  c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), (flat < 9 ? 4 : 1.4) * dt);
  const v = clamp(flat * 0.8, 1.5, 9);
  c.x += Math.sin(c.yaw) * Math.min(v * dt, flat);
  c.z += Math.cos(c.yaw) * Math.min(v * dt, flat);
  c.y += clamp(dy + Math.min(0, 1.2 - flat * 0.1), -5, 3) * dt; // comes in low and swings up to the twig
  c.pitch = damp(c.pitch, flat < 5 ? -0.6 : 0.1, 4, dt);
  c.roll = damp(c.roll, 0, 3, dt);
  life.play(c, flat < 12 ? 'move' : 'idle');
  life.advance(c, dt / (life.herd.kinds[c.s.wings]?.head.clips[c.clip].seconds ?? 1));
  if ((flat < 0.3 && Math.abs(dy) < 0.4) || c.t <= 0) { const near = flat < 3; Object.assign(c, near ? { x: c.tree.x, y: c.tree.y, z: c.tree.z, air: false, state: 'idle', t: life.rnd.range(35, 80), clip: 'idle', mix: 0 } : { t: 30 }); c.tree = null; }
}

export default { think, step };
