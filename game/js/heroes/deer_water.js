// The water of Big Pine Key. Rain that sank into the rock floats there on the salt water below it. Deep holes reach it and stay sweet, shallow ones fill with rain, dry up and turn salty.
// A hole: x, z: its middle, r: how wide it is, salt: parts in a thousand (sea water has 35), rain: only rain fills it, known: she has tasted it.
import * as THREE from 'three';
import { Build, Many } from '../props.js';

/** The holes and ponds that the laser saw: x, z, square metres. */
const HOLES = [
  [183, 182, 5106], [-234, -193, 3012], [24, 84, 626], [-122, -90, 448], [3, 146, 389], [25, 160, 324], [-150, -235, 257], [-170, -117, 249], [-152, -140, 235], [83, -32, 188], [-84, -118, 176], [-195, 206, 169],
  [41, 121, 167], [25, 193, 88], [-63, -70, 83], [-78, -78, 80], [-47, 186, 77], [-61, -28, 72], [243, 13, 72], [126, 107, 62], [-41, 170, 47], [-76, -57, 44], [202, 19, 31], [79, 231, 28], [76, 57, 27], [-14, -12, 26], [32, -88, 25],
];
export const BLUE = 0; // the Blue Hole, an old quarry: always sweet, and an alligator lives there
const EAST = [18, 22]; // on the other side of the road
export const GOOD = 9; // up to here deer drank, see Svejkovsky and others 2025
const RIM = 46; // m: from here on one sees the white rim of a salty hole
const FLAKES = 700;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** What the holes are like today. day: how long the game has gone on, 3 for the first. */
export function holes(p, day) {
  const { rnd } = p.life;
  const list = HOLES.map(([x, z, m2], i) => ({ i, x, z, r: Math.sqrt(m2 / Math.PI), rain: i !== BLUE, salt: 3, known: false }));
  const near = list.filter((h) => h.rain).sort((a, b) => flat(a, p) - a.r - (flat(b, p) - b.r));
  near.forEach((h, k) => {
    const sweet = { 3: k !== 0 && (k === 1 || rnd() < 0.5), 4: EAST.includes(h.i), 5: false }[day] ?? (k === 2 || rnd() < 0.35);
    h.salt = sweet ? rnd.range(1, 6) : rnd.range(13, 30); // eslint-disable-line no-param-reassign
  });
  return list;
}

/** The hole whose water is here. */
export const hole = (p, x = p.x, z = p.z) => p.holes.reduce((a, h) => (flat(h, { x, z }) - h.r < flat(a, { x, z }) - a.r ? h : a));
export const sweet = (h) => h.salt < GOOD;
/** Where she can stand and drink, on her side of the water. */
export function shore(p, h) {
  if (!h.shore || flat(h.shore, p) > h.r * 2 + 8) {
    const fits = (y, x, z) => y < -0.05 && y > -0.16 && hole(p, x, z) === h && !p.land.clearOf({ x, z }, 0.4);
    h.shore = Array.from({ length: 8 }, () => p.land.find(p.life.rnd, h.x, h.z, 0, h.r * 1.5 + 3, fits, 60)).filter(Boolean).sort((a, b) => flat(a, p) - flat(b, p))[0] ?? h; // eslint-disable-line no-param-reassign
  }
  return h.shore;
}

/** The nearest one that may be good. After two salty ones she remembers where it was sweet. */
export const next = (p) => p.holes.filter((h) => sweet(h) || (!h.known && !(p.salts > 1))).sort((a, b) => flat(a, p) - a.r - (flat(b, p) - b.r))[0];

/** Rain sweetens a shallow hole at once. */
export function fill(p) { p.holes.forEach((h) => { if (h.rain) Object.assign(h, { salt: Math.min(h.salt, 2), known: false, fresh: true }); }); }

// ---- the white rim ----
function flake() {
  const b = new Build();
  const g = new THREE.CircleGeometry(1, 7).toNonIndexed().rotateX(-Math.PI / 2);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i += 1) { const a = Math.atan2(at.getZ(i), at.getX(i)); const k = 0.78 + 0.22 * Math.sin(a * 3 + 1.3) * Math.cos(a * 2); at.setX(i, at.getX(i) * k); at.setZ(i, at.getZ(i) * k); }
  b.add(g, [0.86, 0.85, 0.80]);
  return b.done(THREE.InstancedBufferGeometry);
}

/** Dry salt on the edge of the water: from the middle outward to the first dry ground, all the way round. */
function rim(p, h) {
  if (h.rim) return h.rim;
  const { land, life: { rnd } } = p;
  const n = Math.min(FLAKES / 2, Math.round(h.r * 48));
  h.rim = Array.from({ length: n }, (_, i) => { // eslint-disable-line no-param-reassign
    const a = ((i + rnd()) / n) * Math.PI * 2;
    const up = 0.006 + 0.04 * rnd() ** 2; // most of it close to the water
    for (let d = 0.5; d < h.r * 1.6 + 3; d += 0.12) {
      const [x, z] = [h.x + Math.sin(a) * d, h.z + Math.cos(a) * d];
      const y = land.height(x, z);
      if (y > up) return y < 0.12 && hole(p, x, z) === h ? { x, z, h: y, size: 0.13 + 0.24 * rnd(), turn: rnd() * 6 } : null;
    }
    return null;
  }).filter(Boolean);
  return h.rim;
}

/** Lays the rims round the salty holes that are near. Once rain has fallen they are gone. */
export function crust(p, { g, view }) {
  const s = (p.salt ??= { at: -9, many: new Many(flake(), FLAKES, { group: g.people.group, casters: { add() {} } }) });
  if (p.life.time - s.at < 0.8 || !view) return;
  s.at = p.life.time;
  p.holes.filter((h) => !sweet(h) && flat(h, p) < h.r + RIM).sort((a, b) => flat(a, p) - flat(b, p)).slice(0, 2).flatMap((h) => rim(p, h)).forEach((q) => s.many.put(q.x, q.h + 0.012, q.z, q.size, q.turn, 0, 0, 1));
  s.many.done();
}

/** Takes the rims out of the scene. */
export function sweep(p) { if (p.salt) { p.salt.many.mesh.removeFromParent(); p.salt.many.g.dispose(); p.salt = null; } }
