// Creeps from spark to spark and throws its web, vanishes on every kind of ground, carries stones home and waits there for the morning. Flees from a hunter that sees it.
import { STILL, goals, hungry } from './common.js';

const walk = (w) => { const m = w.story.mark(); return m ? w.to(m.x, m.z) : STILL; };

export default (w) => {
  const { p, life, story } = w;
  const by = life.all.find((c) => (c.prey === p || c === p.by) && w.away(c) < 5);
  if (by) {
    if (by.prey === p && w.away(by) < 1.2) { w.press('second'); return w.to(2 * p.x - by.x, 2 * p.z - by.z); }
    return STILL; // vanishes
  }
  if (hungry(w, 0.3)) {
    if (p.target || p.nook) { w.press('main'); return STILL; }
    const nook = p.nooks.reduce((a, b) => (!a || w.away(b) < w.away(a) ? b : a), null);
    return nook ? w.to(nook.x, nook.z) : { x: 0.3, y: 1 };
  }
  return goals(w, { vanish: walk, stones: walk, bed: () => { if (story.bed) { w.press('extra'); return STILL; } return walk(w); } });
};
