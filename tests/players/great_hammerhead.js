// Searches low and slowly, holds rays down until they lie still, chases tarpon with bursts, swims on its side when it is tired, and leaves bait alone. A careless one (w.careless) goes for the best smell and does not fight.
import { STILL, goals, hungry, rest } from './common.js';

const AHEAD = { x: 0, y: 1 };

export default (w) => {
  const { p, life, land, careless } = w;
  const goal = w.story.goal.kind;
  if (p.hook) { if (!careless && w.n % 8 === 0) w.press('second'); return { x: -p.hook.x + p.x > 0 ? -1 : 1, y: 0 }; }
  // on its side whenever nothing is to be done, upright for the hunt
  const eats = hungry(w, 0.3) || goal === 'chase';
  const tired = p.breath < 0.4;
  if (p.lean !== (tired || (!eats && goal === 'bed')) && !w.story.bed && w.n % 15 === 0) w.press('extra');
  if (p.h > -1.8) { const deep = land.find(life.rnd, p.x, p.z, 5, 40, (h) => h < -4, 60); if (deep) w.out = { ...deep, until: w.time + 6 }; }
  if (w.out && w.time < w.out.until) { w.hold('main', false); return w.to(w.out.x, w.out.z); }
  if (careless && p.bait) { if (p.target?.bait) { w.hold('main', false); w.press('main'); } return w.to(p.bait.x, p.bait.z); }
  if (eats) {
    if (p.target && !p.target.bait && w.n % 6 === 0) { w.hold('main', false); w.press('main'); }
    let best = null;
    let close = 1e9;
    life.all.forEach((c) => {
      if (!p.can(c) || c.h > -1.8) return;
      if ((goal === 'chase' && !hungry(w, 0.3)) !== (c.s.id === 'atlantic_tarpon')) return; // a tarpon only leads a hungry shark far away
      const d = w.away(c) * (c.s.id === 'southern_stingray' || goal === 'chase' ? 1 : 2.5);
      if (d < close) { close = d; best = c; }
    });
    if (best) {
      const ray = best.s.id === 'southern_stingray';
      if (!p.target) w.hold('main', ray && close < 14);
      if (!ray && close < 13 && p.breath > 0.45 && p.burst <= 0 && w.n % 20 === 0) w.press('second');
      return w.to(best.x, best.z);
    }
    w.hold('main', false);
    const m = w.story.prey();
    return m ? w.to(m.x, m.z) : AHEAD;
  }
  w.hold('main', false);
  const along = () => { const m = w.story.mark(); if (m) return w.to(m.x, m.z, 0.8); const [sx, sz] = land.slope(p.x, p.z, 4); const k = (p.h + 5.75) * 0.5; const a = Math.atan2(sz - sx * k, -sx - sz * k); return { x: -Math.sin(a) * 0.6, y: Math.cos(a) * 0.6 }; };
  return goals(w, { mate: () => { const m = w.story.mark() ?? w.story.mate; return m ? w.to(m.x, m.z, 0.8) : STILL; }, bed: (o) => rest(o, along) });
};
