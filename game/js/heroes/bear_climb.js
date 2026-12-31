// Trunks that a black bear can climb, and how a body holds on to the bark.
import { trees } from '../ways/trees.js';
import { clamp, lerp, smooth } from '../util.js';

/** The trunk of each model, measured in it: height, x and z of its middle, radius. Pines bend a little on their way up, so a round post would leave a gap under the paws. */
const TRUNK = {
  longleaf_pine: [[0, 0, 0, 0.40], [0.5, 0, 0.01, 0.36], [2, 0.02, 0.02, 0.35], [5, 0.09, 0.03, 0.34], [8, 0.12, 0.05, 0.32], [11, 0.03, 0.10, 0.32], [14, -0.05, 0.13, 0.32]],
  slash_pine: [[0, 0, 0, 0.42], [0.5, 0.01, -0.01, 0.37], [2, 0.04, -0.02, 0.34], [5, 0.09, -0.04, 0.33], [8, 0.04, -0.02, 0.33], [11, -0.06, 0.07, 0.33], [14, -0.05, 0.07, 0.32]],
  bald_cypress: [[0, 0.05, 0.05, 1.15], [0.5, 0.04, 0.04, 1.01], [1, 0.04, 0.04, 0.88], [2, 0.04, 0.05, 0.69], [3, 0.04, 0.07, 0.59], [5, -0.03, 0.07, 0.49], [8, -0.09, 0.08, 0.42], [11, 0.01, 0, 0.36], [14, 0.11, -0.06, 0.29]],
  pond_cypress: [[0, 0.02, 0.02, 0.46], [0.5, 0.02, 0.02, 0.38], [1, 0.02, 0, 0.30], [2, 0.03, -0.01, 0.23], [4, 0.03, -0.03, 0.19], [8, -0.07, 0.05, 0.19], [12, 0.01, 0, 0.18], [14, 0.07, -0.03, 0.16]],
  southern_magnolia: [[0, 0, 0, 0.38], [0.5, 0.01, 0.01, 0.28], [2, 0.03, 0.05, 0.26], [5, -0.03, 0.04, 0.21], [8, 0, -0.03, 0.16]],
};
const HIGH = 12; // m: no need to go higher

/** The middle of a trunk and its radius, up metres above its foot. */
function core(tree, up) {
  const list = TRUNK[tree.id];
  const y = up / tree.s;
  const i = clamp(list.findIndex(([h]) => h > y), 1, list.length - 1);
  const [a, b] = [list[i - 1], list[i]];
  const [mx, mz, r] = [1, 2, 3].map((k) => lerp(a[k], b[k], clamp((y - a[0]) / (b[0] - a[0]))) * tree.s);
  const [s, c] = [Math.sin(tree.turn), Math.cos(tree.turn)];
  return { x: tree.x + mx * c + mz * s, z: tree.z + mz * c - mx * s, r };
}

/** A spot on the bark, on the side that looks to an angle. */
export function bark(tree, up, side) { const { x, z, r } = core(tree, up); return { x: x + Math.sin(side) * r, y: tree.y + up, z: z + Math.cos(side) * r, r }; }

/** The trunks round a spot that carry a bear, nearest first. d: how far their bark is. wide: how thick they are at least, in metres. top: how far up it goes. */
export function trunks(life, x, z, far, wide = 0.28) {
  return trees(life, x, z, far, TRUNK)
    .map((t) => ({ ...t, r: core(t, 1.2).r, top: Math.min(HIGH, TRUNK[t.id].at(-1)[0] * t.s), d: Math.hypot(t.x - x, t.z - z) - core(t, 0.3).r }))
    .filter((t) => t.r * 2 >= wide && t.top > 4)
    .sort((a, b) => a.d - b.d);
}
export const same = (a, b) => Boolean(a && b) && a.x === b.x && a.z === b.z;

/** From the ground to the bark: the body turns upright while it takes hold. */
export function mount(c, tree) {
  const side = Math.atan2(c.x - tree.x, c.z - tree.z);
  Object.assign(c, { tree, side, up: Math.max(0.12, -tree.y), grip: 0, from: { x: c.x, y: c.y, z: c.z }, v: 0, goal: null, bend: 0 });
}
/** Holds a body to its trunk. */
export function cling(c, dt) {
  c.grip = Math.min(1, c.grip + dt * 2.6);
  const k = smooth(0, 1, c.grip);
  const at = bark(c.tree, c.up, c.side);
  Object.assign(c, { x: lerp(c.from.x, at.x, k), y: lerp(c.from.y, at.y, k), z: lerp(c.from.z, at.z, k), yaw: c.side + Math.PI, pitch: (-Math.PI / 2) * k, roll: 0, v: 0 });
}
/** The feet of the trunk are reached: back on four legs, a step away from it. */
export function leave(c) {
  const at = bark(c.tree, 0.3, c.side);
  Object.assign(c, { x: at.x + Math.sin(c.side) * 0.45, z: at.z + Math.cos(c.side) * 0.45, tree: null, grip: 0, climbs: 0 });
}
/** Legs keep time with the way up, and with the way down, where it goes backward. */
export function crawl(life, c, speed, dt) {
  const { clips } = life.herd.kinds[c.s.id].head;
  if (Math.abs(speed) < 0.06) { life.play(c, 'cling'); life.advance(c, dt / clips.cling.seconds); return; }
  life.play(c, 'climb');
  c.phase = (c.phase + 1 + (dt * clamp(speed / (clips.climb.speed * c.size), -3, 3)) / clips.climb.seconds) % 1;
}
