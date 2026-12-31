// Now and then an indigo snake climbs a trunk, not very high. It winds its way up the bark and comes down head first.
// p.tree: a trunk right before its nose. p.trunk: the one it is on: { t, at (the side it started on), a (the side it is on), up (m above the foot), way (0: straight up, pi: straight down), gap (m to the bark), down (it was told to come down), beat }.
import { around, clamp, damp, smooth } from '../util.js';
import { trees } from '../ways/trees.js';

/** How thick the trunks are: [height, m from the middle to the bark]. */
const BARK = {
  slash_pine: [[0, 0.455], [0.6, 0.345], [2, 0.31]],
  longleaf_pine: [[0, 0.43], [0.3, 0.385], [2, 0.37]],
  cavity_pine: [[0, 0.43], [0.3, 0.385], [2, 0.37]],
  southern_magnolia: [[0, 0.415], [0.6, 0.285], [2, 0.235]],
  cabbage_palm: [[0, 0.32], [0.6, 0.24], [1.2, 0.22], [2, 0.19]],
};
const HIGH = 1.5; // m
const PACE = 0.26; // m/s
const TURN = 0.12; // m: no turn is narrower than this
const { sin, cos, hypot } = Math;

function thick(t, up) { const list = BARK[t.id]; const y = clamp(up / t.s, 0, 1.99); const i = list.findIndex(([h]) => h > y); const [[a, r], [b, q]] = [list[i - 1], list[i]]; return (r + ((q - r) * (y - a)) / (b - a)) * t.s; }

/** A trunk right before its nose. */
export function nearest(p) {
  return trees(p.life, p.x, p.z, 1, BARK).find((t) => t.s > 0.5 && t.y > -0.3 && hypot(t.x - p.x, t.z - p.z) - thick(t, 0.1) < 0.35 && Math.abs(around(p.yaw, Math.atan2(t.x - p.x, t.z - p.z))) < 2) ?? null;
}

export function start(p) {
  const { tree: t } = p;
  const a = Math.atan2(p.x - t.x, p.z - t.z);
  p.trunk = { t, at: a, a, up: Math.max(0.03, p.y - t.y), way: 0, gap: Math.max(0, hypot(p.x - t.x, p.z - t.z) - thick(t, p.y - t.y)), beat: 0, down: false };
  Object.assign(p, { yaw: a + Math.PI, curled: 0 });
  p.on('climb', t);
}

/** Its own body lies on the bark as well: this much further out it goes over it. */
function over({ coils: b }, [x, y, z]) {
  let most = 0;
  for (let i = 0; i < b.line.length; i += 3) { const { s, p } = b.line[i]; if (s > b.s - 0.22) break; if (s > b.s - b.long) most = Math.max(most, smooth(0.075, 0.03, hypot(p[0] - x, p[1] - y, p[2] - z))); }
  return most * 0.04 * b.size;
}

/** push: up the trunk with the stick, or down, -1 to 1. floor(x, z): the ground at its foot. */
export function climb(p, dt, push, floor) {
  const { trunk: k, coils: b } = p;
  const { t } = k;
  const go = k.down ? -1 : push;
  p.v = damp(p.v, Math.abs(go) * PACE, 5, dt);
  const ds = p.v * dt;
  if (k.gap > 0) { // still on the ground, up to the bark
    k.gap = go < 0 ? -1 : Math.max(0, k.gap - ds);
    if (k.gap < 0) { p.trunk = null; return; }
  } else {
    if (go) {
      k.beat += (ds * 6.283) / 0.62;
      // from side to side, but always on the side it started on; at the top along the bark, and down again
      const weave = clamp(0.95 * sin(k.beat) - 1.3 * around(k.at, k.a), -1.3, 1.3);
      const want = go > 0 ? weave + (k.up > HIGH - 0.12 ? (Math.sign(weave) || 1) * 0.9 * smooth(HIGH - 0.12, HIGH, k.up) : 0) : Math.PI - weave;
      k.way += clamp(go > 0 ? around(k.way, want) : want - k.way, -1, 1) * Math.min(1, (ds / TURN) * 1.4);
    }
    k.up = Math.min(HIGH, k.up + cos(k.way) * ds);
    k.a += (sin(k.way) * ds) / thick(t, k.up);
    if (k.up < 0.03 && cos(k.way) < 0) { // back on the ground, and away from the trunk
      Object.assign(p, { trunk: null, yaw: k.a, left: { x: t.x, z: t.z, until: p.life.time + 3 } });
      p.on('down');
      return;
    }
  }
  const r = thick(t, k.up) + k.gap;
  const [s, c] = [sin(k.a), cos(k.a)];
  const ground = k.gap > 0 ? floor(t.x + s * r, t.z + c * r) : -9;
  let at = [t.x + s * r, Math.max(t.y + k.up, ground), t.z + c * r];
  const flat = k.gap > 0 ? 1 : smooth(0.2, 0.02, k.up); // the bend from the ground to the bark is a soft one
  const up = [s * (1 - flat), flat + 0.0001, c * (1 - flat)];
  k.over = damp(k.over ?? 0, k.gap > 0 ? 0 : over(p, at), 14 * Math.min(1, p.v / 0.1), dt);
  at = [at[0] + s * k.over, at[1], at[2] + c * k.over];
  if (ds > 0) { b.put(at, up); [b.x, b.y, b.z] = at; }
  Object.assign(p, { x: at[0], y: at[1], z: at[2], h: p.land.height(at[0], at[2]) });
}
