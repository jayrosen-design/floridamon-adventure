// Flies from flower to flower.
import { STILL, goals, hungry } from './common.js';

export default (w) => {
  const { p, story, life } = w;
  w.hold('second', false);
  if (hungry(w, 0.25)) {
    const f = life.blooms(p.x, p.z, 60).find(life.full);
    if (p.bloom && p.perch?.key !== p.bloom.key) { w.press('main'); return STILL; }
    if (p.perch) w.hold('second');
    return f ? w.to(f.x, f.z) : { x: 0.2, y: 1 };
  }
  return goals(w, {
    bask: () => STILL,
    bed: () => { if (story.bed) { w.press('extra'); return STILL; } if (p.perch?.id) return STILL; const [f] = life.blooms(p.x, p.z, 60); return f && f.d > 0.3 ? w.to(f.x, f.z, Math.min(1, f.d)) : STILL; },
    mate: () => {
      const { mate } = story;
      if (!mate) return STILL;
      if (p.perch) w.hold('second');
      if (w.away(mate) > 1.6) return w.to(mate.x, mate.z);
      if (!mate.follow) { w.press('extra'); return STILL; }
      return { x: 0.3, y: 0.3 };
    },
  });
};
