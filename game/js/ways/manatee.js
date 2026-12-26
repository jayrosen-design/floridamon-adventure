// Manatees near each other: how a calf keeps to its mother, and how a grown one holds still for a greeting.
import { clamp, damp, smooth, TAU, turnTo } from '../util.js';

/** Slides whoever comes too close to the bank back to where there is water under the belly. deep: how high the ground may be. */
export function offshore(land, c, deep, most) {
  const h = land.height(c.x, c.z);
  if (h <= deep) return h;
  const [sx, sz] = land.slope(c.x, c.z, 1.5);
  const steep = Math.hypot(sx, sz) || 1;
  const k = clamp((h - deep) / steep, 0, most);
  c.x -= (sx / steep) * k;
  c.z -= (sz / steep) * k;
  return land.height(c.x, c.z);
}

/** From the middle of one to the middle of the other when their noses touch. */
export const touch = (a, b) => 1.42 * (a.size + b.size);

/** Holds still, nose to nose with the one who came. */
function nosing(life, c, dt) {
  c.nuzzle -= dt;
  c.v = damp(c.v, 0, 3, dt);
  const [dx, dz] = [c.x - c.friend.x, c.z - c.friend.z];
  const d = Math.hypot(dx, dz) || 1;
  const back = clamp(touch(c, c.friend) - d, 0, 1.1 * dt) / d; // makes room for the heads
  c.x += dx * back;
  c.z += dz * back;
  c.h = offshore(life.land, c, -0.5, 2 * dt);
  c.yaw = turnTo(c.yaw, Math.atan2(c.friend.x - c.x, c.friend.z - c.z), 1.4 * dt);
  c.y = damp(c.y, clamp(c.friend.y, c.h + 0.3 * c.size, -0.2 * c.size), 2, dt);
  c.pitch = damp(c.pitch, 0, 3, dt);
  life.play(c, 'nuzzle');
  life.advance(c, dt / life.length(c, 'nuzzle'));
}

/** For every wild manatee: lives like other big swimmers, but takes time for a greeting. */
export const greets = { step(life, c, dt) { if (c.nuzzle > 0) nosing(life, c, dt); else life.fish(c, dt); } };

/** A calf swims beside its mother, just behind her flipper. It drinks there, breathes when she breathes and copies what she does. */
export const calf = {
  think: () => true,
  step(life, c, dt) {
    const { mother: m } = c;
    const { land } = life;
    const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
    const spot = (side, out, on) => ({ x: m.x + k * out * side + s * on, z: m.z - s * out * side + k * on });
    if (land.height(spot(c.side, 1, 0).x, spot(c.side, 1, 0).z) > -0.6) c.side = -c.side; // never between her and the bank
    const at = c.nurse ? spot(-1, 0.72, -0.02) : spot(c.side, 0.95, -0.35);
    const [dx, dz] = [at.x - c.x, at.z - c.z];
    const d = Math.hypot(dx, dz);
    c.away = d;
    if (c.nuzzle > 0 && d < 3) { nosing(life, c, dt); return; }
    // it keeps up with a mother in no hurry, and falls behind one that rushes off
    const pull = clamp(d * 0.9, 0, 1.5) / Math.max(d, 0.01);
    let [vx, vz] = [s * m.v + dx * pull, k * m.v + dz * pull];
    const fast = Math.hypot(vx, vz);
    if (fast > 2.3) { vx *= 2.3 / fast; vz *= 2.3 / fast; }
    c.vx = damp(c.vx ?? 0, vx, 1.8, dt);
    c.vz = damp(c.vz ?? 0, vz, 1.8, dt);
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.h = offshore(land, c, -0.5, 3 * dt);
    c.v = Math.hypot(c.vx, c.vz);
    c.yaw = turnTo(c.yaw, c.v > 0.4 ? Math.atan2(c.vx, c.vz) : m.yaw + (c.nurse ? 0.3 : 0), 1.8 * dt);
    // up for air by itself, and also when she goes
    const top = life.sea(c.x, c.z) - 0.13;
    c.air = false;
    c.wind = (c.wind ?? 20) - dt;
    if (m.gulp && c.wind < 24 && !c.nurse) c.wind = 0;
    let y = clamp(m.y + (c.nurse ? -0.12 : 0.1), c.h + 0.2, top - 0.1);
    if (c.wind <= 0) { y = top; if (c.y > top - 0.05) { c.wind = 34; m.on('puff', c); } }
    const rise = clamp((y - c.y) * 1.6, -0.6, 0.8);
    c.y += rise * dt;
    c.pitch = damp(c.pitch, clamp(-rise * 0.5, -0.4, 0.4), 4, dt);
    // follow the leader: it rolls a little after she does
    if (m.spin > 0 && !(c.spin > 0) && !c.rolled) { c.spin = 1.25; c.rolled = true; }
    if (!(m.spin > 0)) c.rolled = false;
    if (c.spin > 0) { c.spin = Math.max(0, c.spin - dt / 2.4); c.roll = c.spin < 1 ? TAU * smooth(0, 1, 1 - c.spin) : 0; if (c.spin === 0) c.roll = 0; }
    // it answers her call, and it calls by itself when she is far off
    c.cry = (c.cry ?? 6) - dt;
    if (c.cry <= 0) { c.cry = d > 5 ? 3.2 : 16 + life.rnd() * 12; m.on('squeak', c); }
    const clip = c.nurse && d < 0.4 ? 'nurse' : c.v > 0.2 ? 'move' : c.y < c.h + 0.3 ? 'rest' : 'float'; // eslint-disable-line no-nested-ternary
    life.play(c, clip);
    life.advance(c, (dt / life.length(c, clip)) * (clip === 'move' ? clamp(c.v * 1.3, 0.6, 2.4) : 1));
  },
};
