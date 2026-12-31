// Nibbles, listens, freezes in cover, and bolts for the water when a hunter comes. A careless one (w.careless) feeds on and looks at nothing.
import { STILL } from './common.js';

const near = (w, list) => list.filter(w.life.full).sort((a, b) => w.away(a) - w.away(b))[0];

/** From leaf to leaf. */
function graze(w) {
  const { p, story } = w;
  if (p.target?.glow === 1) { w.press('main'); return STILL; }
  const f = near(w, p.around ?? []) ?? story.mark();
  return f ? w.to(f.x, f.z, w.away(f) < 0.5 ? 0.45 : 1) : { x: 0.3, y: 1 };
}

/** Out of sight: in the water unless the hunter swims, or among plants. */
function escape(w) {
  const { p } = w;
  const { foe } = p;
  const swimmer = foe.s.wet && !foe.air;
  if (p.swims && !swimmer && p.h < -0.28) return STILL;
  if (!p.swims && p.cover > 0.6 && w.away(foe) > 1.6) return STILL;
  if (p.run <= 0 && p.rest > 0.2 && w.away(foe) < (foe.air ? 7 : 4)) { w.press('second'); return STILL; }
  if (!swimmer && p.haven) return w.to(p.haven.x, p.haven.z);
  return w.to(2 * p.x - foe.x, 2 * p.z - foe.z);
}

export default (w) => {
  const { p, story } = w;
  const { kind } = story.goal;
  if (p.foe && !w.careless) return escape(w);
  if (w.people.shots && !w.careless && (p.swims ? p.h < -0.28 : p.cover > 0.4)) return STILL;
  if (w.careless || kind === 'eat' || kind === 'slip' || p.food < (kind === 'bed' ? 0.55 : 0.3)) return graze(w);
  if (kind === 'mate') return story.mate.follow ? STILL : w.to(story.mate.x, story.mate.z);
  if (story.bed || (kind === 'nest' && p.nest?.open && story.mark() === null)) w.press('extra');
  const at = story.mark();
  return at ? w.to(at.x, at.z, w.away(at) < 0.8 ? 0.5 : 1) : STILL;
};
