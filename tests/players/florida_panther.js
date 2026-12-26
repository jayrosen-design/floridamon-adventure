// Creeps up on a deer, freezes when it looks up, leaps from close by, hides the rest and fetches its kittens.
import { STILL, goals } from './common.js';

const nearest = (w, fits) => w.life.all.filter((c) => c.alive && !c.keep && w.p.can(c) && fits(c)).sort((a, b) => w.away(a) - w.away(b))[0];

/** The crouch, the pause and the leap. */
function stalk(w, fits) {
  const { p } = w;
  const c = nearest(w, fits);
  if (p.held) return STILL;
  if (!c || w.away(c) > c.s.sight * 1.4 || c.state === 'flee' || p.rest < 0.15) { if (p.low) { p.target = null; w.hold('second', false); } return c && p.rest > 0.3 ? w.to(c.x, c.z) : STILL; }
  if (!p.low) { w.hold('second', false); w.hold('second'); }
  if (p.target?.glow === 1) { w.hold('second', false); return STILL; }
  return p.watched && w.away(p.watched) > 6.5 ? STILL : w.to(c.x, c.z);
}
const deer = (c) => c.s.id === 'white_tailed_deer';
const go = (w) => { const at = w.story.mark(); return at ? w.to(at.x, at.z) : STILL; };

export default (w) => {
  const { p } = w;
  if (w.people.shots) { w.hold('second'); p.target = null; return STILL; } // down into the grass until it is quiet
  if (p.low && !['deer', 'eat'].includes(w.story.goal.kind)) { p.target = null; w.hold('second', false); }
  if (w.story.goal.kind === 'eat' || (p.food < 0.25 && p.kill?.meals === 3)) return stalk(w, (c) => !deer(c));
  return goals(w, {
    deer: () => stalk(w, deer),
    cache: () => { const at = go(w); if (at === STILL) w.press('main'); return at; },
    family: () => { if (!p.led && w.away(p.den) < 6) { w.press('extra'); return STILL; } return go(w); },
    bed: () => { if (w.story.bed) { w.press('extra'); return STILL; } return go(w); },
  });
};
