// Food for plant eaters: the ground is divided into patches of leaves. A patch that was bitten off is empty for a while, so a grazer has to move on, and to look up.
import { around } from '../util.js';

const WIDE = 1.1; // m from patch to patch

/** All patches round a spot, nearest first. good(land, x, z, h): how good the leaves are there, 0 to 1. */
export function patches(life, good, x, z, far) {
  const { land } = life;
  const list = [];
  const [i, j, n] = [Math.round(x / WIDE), Math.round(z / WIDE), Math.ceil(far / WIDE)];
  for (let a = i - n; a <= i + n; a += 1) {
    for (let b = j - n; b <= j + n; b += 1) {
      // not on a grid: every patch lies a little to the side
      const [px, pz] = [(a + Math.sin(a * 12.9 + b * 78.2) * 0.35) * WIDE, (b + Math.sin(a * 39.3 + b * 11.1) * 0.35) * WIDE];
      const d = Math.hypot(px - x, pz - z);
      const key = `leaves ${a} ${b}`;
      if (d <= far && life.full({ key })) {
        const h = land.height(px, pz);
        // only some patches are tender, the same ones every day
        if (good(land, px, pz, h) > 0.35 + 0.45 * Math.abs(Math.sin(a * 5.7 + b * 3.1))) list.push({ key, x: px, y: h, z: pz, d });
      }
    }
  }
  return list.sort((p, q) => p.d - q.d);
}

/** For sense(p): the nearest tender patch before the mouth is what the next bite goes for. plant: which entry of the guide it is, or a function (x, z, h) for it. feed: how much of a meal one patch is. */
export const browse = ({ good, plant, feed = 0.16, again = 90 }) => (p) => {
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff <= 0) { p.sniff = 6; p.around = patches(p.life, good, p.x, p.z, 6); } // steps until it looks again
  const { reach, lunge, cone } = p.hero;
  const f = p.around.find((q) => p.life.full(q) && Math.hypot(q.x - p.x, q.z - p.z) < reach + lunge && Math.abs(around(p.yaw, Math.atan2(q.x - p.x, q.z - p.z))) < cone);
  if (f) p.target = { ...f, s: { id: typeof plant === 'function' ? plant(f.x, f.z, f.y) : plant, feed, far: 0 }, size: 0, alive: true, leaves: true, again, glow: 1 };
};

/** For show(dt, p, game): tender leaves shine a little, so that the player can find them. */
export function shine(dt, p, { g, effects }) {
  g.glint = (g.glint ?? 0) - dt; // eslint-disable-line no-param-reassign
  if (g.glint > 0 || !p.around?.length || p.state === 'sleep') return;
  g.glint = 0.11; // eslint-disable-line no-param-reassign
  const f = p.around[Math.floor(Math.random() ** 1.6 * p.around.length)];
  if (p.life.full(f)) effects.add('spark', f.x + (Math.random() - 0.5) * 0.4, f.y + 0.06 + Math.random() * 0.1, f.z + (Math.random() - 0.5) * 0.4, { size: 0.035 * Math.max(0.6, p.hero.back / 3), vy: 0.06, fall: 0, life: 0.8, spin: 1.2 });
}

/** The mark for the goal to eat, when nothing tender grows close by, or when nobody has seen it for a while. */
export const pasture = (good) => ({ life, idle, player: { x, z, target, around: near } }) => {
  if (near?.length && (idle < 15 || target)) return null;
  const [f] = patches(life, good, x, z, 30);
  return f ? { x: f.x, y: Math.max(f.y, 0) + 0.3, z: f.z } : null;
};
