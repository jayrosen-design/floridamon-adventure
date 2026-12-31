// Looks for acorns from a high twig, carries grasshoppers to the nest, keeps watch, and dives for cover when a hawk comes.
import { danger } from '../../game/js/heroes/florida_scrub_jay.js';
import { STILL } from './common.js';

const face = (w, o) => Math.abs(Math.atan2(Math.sin(Math.atan2(o.x - w.p.x, o.z - w.p.z) - w.p.yaw), Math.cos(Math.atan2(o.x - w.p.x, o.z - w.p.z) - w.p.yaw)));

/** Flies to a spot, twig by twig: the stick says where to, a tap on the button starts. */
function go(w, o, near = 1) {
  if (w.p.air || w.away(o) < near) return STILL;
  w.press('second');
  return w.to(o.x, o.z);
}

/** Takes something on the ground: drops on it from a twig, or hops up to it. */
function pick(w, o) {
  const { p } = w;
  const d = w.away(o);
  if (p.air) return STILL;
  if (p.perch) { if (d > 6 || p.perch.nest) return go(w, o); if (p.target) { w.press('main'); return STILL; } return w.to(o.x, o.z); }
  if (p.target && (p.target === o || p.target.key === o.key)) { w.press('main'); return STILL; }
  if (d > 9 || (o.s && o.s.run > 1.95 && d > 1)) return go(w, o); // lizards are too quick on foot
  return w.to(o.x, o.z, d < 1.2 ? 0.35 : 1);
}

export default (w) => {
  const { p, story, life } = w;
  if (w.held.second) w.hold('second', false); // it only taps
  if (w.careless && danger(p)) return STILL; // looks at nothing and stays where it is
  if (danger(p)) { if (!p.perch?.deep && !p.goal?.deep) w.press('second'); return STILL; }
  const { kind } = story.goal;
  const acorn = () => p.known.filter(life.full).sort((a, b) => w.away(a) - w.away(b))[0];
  if (kind === 'eat' || (p.food < (kind === 'bed' ? 0.55 : 0.3) && !p.load)) { const q = acorn(); if (q) return pick(w, q); if (p.perch?.told) return go(w, p.nest); if (!p.perch && !p.air) w.press('second'); return STILL; }
  if (kind === 'feed') {
    if (p.load) { if (!p.perch?.nest) return go(w, p.nest.rim, 0.2); w.press('main'); return STILL; }
    let best = null;
    let near = 1e9;
    life.all.forEach((c) => { if (p.can(c) && w.away(c) < near) { near = w.away(c); best = c; } });
    return best ? pick(w, best) : go(w, p.nest);
  }
  if (kind === 'guard') {
    if (!p.guard) return go(w, p.nest.post, 0.2);
    const { foe } = p.duty;
    if (!foe || w.away(foe) > 50) return STILL;
    if (face(w, foe) > 0.4) return w.to(foe.x, foe.z);
    w.press('extra');
    return STILL;
  }
  if (!p.perch?.bed) return go(w, p.nest.roost, 0.2);
  if (story.bed) w.press('extra');
  return STILL;
};
