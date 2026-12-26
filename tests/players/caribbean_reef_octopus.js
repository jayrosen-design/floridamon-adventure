// Creeps from spark to spark, throws its web, and pushes to where the prey tries to get out. Holds still when a hunter is near.
import { STILL, goals, hungry } from './common.js';

export default (w) => {
  const { p } = w;
  if (hungry(w, 0.3)) {
    if (p.target || p.nook) { w.press('main'); return STILL; }
    const near = p.nooks.reduce((a, b) => (!a || w.away(b) < w.away(a) ? b : a), null);
    return near ? w.to(near.x, near.z, 0.9) : { x: 0.3, y: 1 };
  }
  return goals(w);
};
