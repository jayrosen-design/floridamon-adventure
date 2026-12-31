// Hides her fawn in thick leaves, browses, tastes one hole after the other until the water is sweet, stops at the road, leads a dog away and goes back to nurse.
import { STILL, goals, hungry, rest } from './common.js';

const walk = (w, at, near = 1, speed = 1) => (at && w.away(at) > near ? w.to(at.x, at.z, speed) : null);
const tap = (w, k = 'main', every = 20) => { if (w.n % every === 0) w.press(k); return STILL; };

function browse(w) {
  const { p, story } = w;
  const fresh = (q) => story.goal.kind !== 'kinds' || !p.tried.has(q.id);
  if (p.target && fresh(p.target)) return tap(w);
  const f = p.around?.find((q) => p.life.full(q) && w.away(q) > 0.3 && fresh(q));
  if (f) return w.to(f.x, f.z, w.away(f) < 2 ? 0.4 : 1);
  const m = story.mark();
  return m && ['eat', 'kinds'].includes(story.goal.kind) ? w.to(m.x, m.z) : { x: 0.2, y: 0.8 };
}

/** From hole to hole, and up again when an alligator comes. */
function drink(w) {
  const { p, story } = w;
  const what = story.hero.buttons(p, story).main[1];
  if (['Taste', 'Drink'].includes(what)) return tap(w);
  const { kind } = story.goal;
  return walk(w, story.hero.goals[['cross', 'lead'].includes(kind) && p.body.dry < 0.6 ? kind : 'water'].mark(story), 0.3) ?? STILL; // its own mark: story.mark() shows food to whoever is hungry
}

/** A car comes: she waits at the edge. */
const cars = (w) => (w.life.people ?? []).some((q) => q.y === 1 && w.away(q) < 60);

export default (w) => {
  const { p, story } = w;
  const { fawn: c, dog, foe } = p;
  const { kind } = story.goal;
  if (w.careless) return kind === 'bed' ? STILL : { x: Math.sin(w.time * 0.05), y: Math.cos(w.time * 0.05) };
  if (foe) return w.to(2 * p.x - foe.x, 2 * p.z - foe.z);
  if (dog?.mode === 'chase') { if (p.run <= 0 && w.n % 10 === 0) w.press('second'); return w.to(2 * p.x - c.x, 2 * p.z - c.z); }
  if (dog?.mode === 'nose') return walk(w, dog, 18) ?? tap(w, 'extra', 60);
  if (w.lost) { if (c.mode === 'heel') w.lost = false; else return walk(w, c, 8) ?? tap(w, 'extra', 60); }
  if (p.body.dry > 0.6 && kind !== 'hide') return drink(w);
  if (hungry(w, 0.25)) return browse(w);
  return goals(w, {
    hide: () => (p.leaves > 0.45 && p.hides ? tap(w, 'extra', 60) : walk(w, story.mark(), 0.4) ?? STILL),
    kinds: () => browse(w),
    water: () => drink(w),
    lead: () => (c.mode === 'hide' && c.until > 1e8 ? walk(w, c, 8) ?? tap(w, 'extra', 60) : drink(w)),
    cross: () => (Math.abs(p.x - 200) < 60 && p.crosses && cars(w) && !p.waited ? STILL : drink(w)),
    nurse: () => (c.mode !== 'heel' && c.away > 3.5 ? walk(w, c, 3) : tap(w)),
    bed: () => rest(w, () => (c.mode !== 'heel' ? walk(w, c, 8) ?? tap(w, 'extra', 60) : walk(w, story.mark(), 0.5) ?? STILL)),
  });
};
