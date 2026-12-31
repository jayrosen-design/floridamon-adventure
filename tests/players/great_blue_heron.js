// Wades for fish and flies to the tree tops.
import { STILL, alert, call, goals, hungry, hunt } from './common.js';

export default (w) => {
  const { p, story } = w;
  const quick = alert(w, (o, by) => { if (p.perch) return STILL; if (!p.air) w.press('second'); w.hold('second', p.air && p.y < 7); return w.to(2 * p.x - by.x, 2 * p.z - by.z); });
  if (quick) return quick;
  if (!p.air && w.held.second && w.n % 10 === 0) w.hold('second', false);
  const up = () => { if (!p.air) w.press('second'); const t = story.mark(); if (!t || !p.air) return STILL; w.hold('second', p.y < t.y + 0.3); return w.to(t.x, t.z); };
  if (hungry(w, 0.3)) { const far = (w.far ?? 0) > 18; w.hold('second', far && p.air && p.y < 6); if (p.perch || (far && !p.air)) w.press('second'); return hunt(w, { fits: (c) => c.h >= -0.45 && c.h < 0.1 }); }
  return goals(w, {
    high: up,
    bed: () => { if (!p.perch) return up(); if (story.bed) w.press('extra'); return STILL; },
    mate: () => {
      const { mate } = story;
      if (!mate || mate.follow) { w.hold('second', false); return STILL; }
      const d = w.away(mate);
      if (d > 10) { if (!p.air && (d > 20 || p.perch)) w.press('second'); w.hold('second', p.air && p.y < 6 && d > 20); return w.to(mate.x, mate.z); }
      if (p.air) { w.hold('second', false); return w.to(mate.x, mate.z); }
      return call(w);
    },
  });
};
