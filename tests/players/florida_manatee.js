// Grazes from plant to plant, feeds its calf, greets another manatee, and gets away from motor boats: down where it is deep, aside where it is shallow.
import { STILL, call, goals, hungry, rest } from './common.js';

const low = (w, on) => { if (w.p.low !== on && w.n % 30 === 0) w.press('second'); };

function graze(w) {
  const { p, life } = w;
  if (p.around.length) { w.hold('main', true); return STILL; }
  if (!w.bed || w.n % 60 === 0) w.bed = life.tops(p.x, p.z, 70, (k) => /^(tape|turtle|manatee)_grass$/.test(k.id)).find((f) => life.full(f) && f.h < -0.95);
  return w.bed ? w.to(w.bed.x, w.bed.z) : { x: 0.2, y: 1 };
}

export default (w) => {
  const { p, story, people: { trip: b } } = w;
  if (story.goal.kind !== 'eat' && p.food >= 0.3) w.hold('main', false);
  if (b && Math.hypot(b.x - p.x, b.z - p.z) < 70) {
    w.hold('main', false);
    if (p.h < -1.6) { low(w, true); return STILL; }
    const side = Math.sign((p.x - b.x) * Math.cos(b.a) - (p.z - b.z) * Math.sin(b.a)) || 1; // on which side of its way it already is
    return w.to(p.x + Math.cos(b.a) * side * 9, p.z - Math.sin(b.a) * side * 9);
  }
  if (hungry(w, 0.3)) return graze(w);
  return goals(w, {
    nurse: () => { if (!story.goal.called && p.state === 'free') w.press('extra'); return STILL; },
    mate: call,
    bed: () => rest(w, () => { const m = story.mark(); if (m) return w.to(m.x, m.z); low(w, true); return STILL; }),
  });
};
