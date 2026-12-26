// Wades for fish and flies to the tree tops.
import { around } from '../../game/js/util.js';
import { STILL, call, goals, hungry, hunt } from './common.js';

const AHEAD = { x: 0, y: 1 };

export default (w) => {
  const { p, story } = w;
  if (!p.air && w.held.second && w.n % 10 === 0) w.hold('second', false);
  const up = () => { if (!p.air) w.press('second'); const t = story.mark(); if (!t || !p.air) return STILL; w.hold('second', p.y < t.y + 0.3); const side = Math.abs(around(p.yaw, Math.atan2(t.x - p.x, t.z - p.z))); return w.away(t) < 14 && side > 0.8 ? AHEAD : w.to(t.x, t.z); }; // a tree top inside the turning circle: fly past it first, then come back
  if (hungry(w, 0.3)) { w.hold('second', false); if (p.perch) w.press('second'); return hunt(w, { fits: (c) => c.h >= -0.45 }); }
  return goals(w, {
    high: up,
    bed: () => { if (!p.perch) return up(); if (story.bed) w.press('extra'); return STILL; },
    mate: () => {
      const { mate } = story;
      if (!mate || mate.follow) return STILL;
      const d = w.away(mate);
      if (d > 10) { if (!p.air && (d > 20 || p.perch)) w.press('second'); w.hold('second', p.air && p.y < 6 && d > 20); return w.to(mate.x, mate.z); }
      if (p.air) { w.hold('second', false); return w.to(mate.x, mate.z); }
      return call(w);
    },
  });
};
