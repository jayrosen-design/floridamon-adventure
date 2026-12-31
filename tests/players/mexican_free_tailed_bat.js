// Waits between the boards, flies out in the crowd, drinks from the lake, scoops insects by ear, climbs into the wind, and is home before the sun.
import { goals, hungry, STILL } from './common.js';

const tap = (w, k, every = 6) => { if (w.n % every === 0) w.press(k); };

/** Towards what it hears, and a scoop when the ring is gold. A moth that drops is followed down. */
function hunt(w) {
  const { p, story } = w;
  if (p.perch) return { x: 0, y: 1 };
  const f = p.last;
  if (p.hot) { tap(w, 'main', 5); return STILL; }
  if (f) { if (f.fall > 0 && !p.stoop) tap(w, 'second', 4); return w.to(f.x, f.z, 1); }
  const m = story.goal.kind === 'eat' || p.food < 0.2 ? story.mark() : p.bugs[0];
  return m ? w.to(m.x, m.z) : { x: 0.4, y: 0.9 };
}

/** In under the house from below, and up between the boards. */
function home(w) {
  const { p, story } = w;
  if (p.perch) { if (story.bed) w.press('extra'); return STILL; }
  if (p.nook) { tap(w, 'main', 5); return STILL; }
  const h = w.place.houses[1];
  if (p.y - Math.max(p.h, 0) > 16 && w.away(h) < 60) tap(w, 'second', 8); // down in a dive, as the others do
  if (Math.hypot(p.x - h.x, p.z - h.z) < 14 && p.y - p.h > 4) return w.to(h.x, h.z + 30, 1); // too high: round again
  return w.to(h.x, h.z, 1);
}

export default (w) => {
  const { p, story, life } = w;
  const { goal } = story;
  w.hold('second', false);
  w.hold('main', false);
  if (!p.air && !p.perch) { // on the ground: to the nearest trunk, or three hard beats
    if (p.up) return STILL;
    if (p.bark || p.rest > 0.2) tap(w, 'main', 8);
    return p.bark ? STILL : { x: 0.3, y: 0.9 };
  }
  const hunter = !w.careless && life.all.find((c) => c.prey === p && c.state === 'hunt');
  if (hunter && p.air) { const d = Math.hypot(hunter.x - p.x, hunter.y - p.y, hunter.z - p.z); if (d < 4 && p.y - p.h > 3) { w.hold('second'); return STILL; } if (d < 5) { const a = Math.atan2(p.x - hunter.x, p.z - hunter.z) + 1.4; return { y: Math.cos(a), x: -Math.sin(a) }; } }
  if (p.rain > 0.5 && !w.careless) return home(w);
  if (hungry(w, 0.3) && goal.kind !== 'out') return hunt(w);
  return goals(w, {
    out: () => {
      if (p.perch) return goal.phase === 0 && p.flow ? { x: 0, y: 1 } : STILL;
      if (goal.phase === 1) return p.flow.in ? STILL : w.to(p.flow.x, p.flow.z);
      const m = story.mark();
      if (!m) { if (p.sip <= 0) tap(w, 'main', 5); return STILL; }
      return w.to(m.x, m.z);
    },
    wind: () => { if (p.y - Math.max(p.h, 0) < 27 && !p.last) { w.hold('second'); return { x: 0.1, y: 0.9 }; } return p.last ? hunt(w) : (() => { const m = story.mark(); return m ? w.to(m.x, m.z) : STILL; })(); },
    bed: () => home(w),
  });
};
