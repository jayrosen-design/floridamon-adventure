// Dives for shells, breathes in time, stays away from nets and bags, and at the Cape waits for a dark beach.
import { STILL, goals, hungry } from './common.js';

const SOUTH = 40; // beyond this the launch site shines on the beach

export default (w) => {
  const { p, story, life } = w;
  if (p.net?.holds) { w.press('second'); return STILL; }
  if (p.h > -0.42) return ashore(w);
  if (p.breath < 0.3 && !p.up && !(p.sigh > 0)) w.press('extra');
  if (p.up || p.sigh > 0) return STILL;
  const shark = !w.careless && life.all.find((c) => c.s.id === 'bull_shark' && w.away(c) < (c.prey === p ? 9 : 4));
  if (shark) { w.press('second'); return w.to(p.x * 2 - shark.x, p.z * 2 - shark.z); }
  let way = STILL;
  if (hungry(w, 0.3)) way = feed(w);
  else {
    way = goals(w, {
      scrub: () => { const m = story.mark(); if (m) return shelter(w, m); w.press('main'); return STILL; },
      mate: () => (story.mate && !story.mate.follow ? w.to(story.mate.x, story.mate.z) : STILL),
      bed: () => { if (story.bed) { w.press('extra'); return STILL; } const m = story.mark(); if (m) return shelter(w, m); return p.h > -1.5 ? w.to(p.x + 20, p.z) : STILL; },
      nest: () => { const lamp = p.lamp && !p.lamp.off; if (life.hour < 20.6 && life.hour > 7) return STILL; return lamp ? w.to(105, p.z, p.h > -0.8 ? 1 : 0) : w.to(70, Math.min(p.z, SOUTH - 10)); },
      sea: () => w.to(p.x + 20, p.z),
    });
  }
  const n = p.net;
  if (n && way !== STILL && w.away(n) < 4 && Math.cos(Math.atan2(-way.x, way.y) - Math.atan2(n.x - p.x, n.z - p.z)) > 0.4) return { x: way.y, y: -way.x }; // round the net
  return way;
};

/** Below a shelf of rock: first in front of it, where the floor is lower, then in. */
function shelter(w, m) {
  const { p } = w;
  if (!p.shelves.length) return w.to(m.x, m.z); // off the Cape it rests on open sand
  const s = p.shelves.reduce((a, b) => (w.away(a) < w.away(b) ? a : b));
  const front = { x: s.x - Math.sin(s.yaw) * 4, z: s.z - Math.cos(s.yaw) * 4 };
  if (p.y > s.y - 0.1) { return w.to(front.x, front.z, w.away(front) < 1 ? 0 : 0.8); }
  return w.to(s.x, s.z, Math.min(0.7, w.away(m) + 0.2));
}

function feed(w) {
  const { p, life } = w;
  if (p.target?.glow === 1 && !p.target.bag) w.press('main');
  let [best, near] = [null, 1e9];
  life.all.forEach((c) => { if (p.can(c)) { const d = w.away(c) + (c.h > -0.8 ? 40 : 0); if (d < near) { near = d; best = c; } } });
  if (!best) return { x: 1, y: 0.1 };
  return w.to(best.x, best.z, near < 2.2 ? 0.25 : 1);
}

/** On the sand: up to a good place, one step of the nest after the other, and home. */
function ashore(w) {
  const { p, story } = w;
  if (story.goal.kind !== 'nest') return w.to(p.x + 20, p.z);
  if (p.shy) return w.to(p.x + 20, p.z);
  if (p.nest) { w.press('main'); return STILL; }
  if (p.lamp && !p.lamp.off && w.away(p.lamp) < 20 && (p.h > 0.95 || w.away(p.lamp) < 9)) return STILL; // the light has to pass
  if (p.h > 1.15) { w.press('main'); return { x: 0, y: 0 }; }
  return w.to(p.x - 20, p.z);
}
