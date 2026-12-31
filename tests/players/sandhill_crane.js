// Digs, feeds the colts, warns them and stands up to a hunter, answers the neighbors, dances what the mate shows, and leads the family into shallow water. A careless one (w.careless) only looks for food.
import { STILL } from './common.js';

const near = (w, list) => list.filter(w.life.full).sort((a, b) => w.away(a) - w.away(b))[0];

/** From glint to glint, and with a full bill to a hungry colt. */
function dig(w) {
  const { p, story } = w;
  if (p.load) {
    const c = p.family.colts.filter((k) => !k.hid && k.fill < 0.6).sort((a, b) => w.away(a) - w.away(b))[0];
    if (!c || w.away(c) < 1.8 || p.food < 0.2 || (p.task === 'bed' && p.food < 0.5)) { w.press('main'); return STILL; }
    return w.away(c) > 6 ? w.to(c.x, c.z) : STILL;
  }
  if (p.target?.glow) { w.press('main'); return STILL; }
  const f = near(w, p.around ?? []) ?? story.mark();
  return f ? w.to(f.x, f.z, w.away(f) < 0.7 ? 0.5 : 1) : { x: 0.3, y: 1 };
}

export default (w) => {
  const { p, story, p: { family: f } } = w;
  const { kind } = story.goal;
  w.hold('second', false);
  if (w.careless) return dig(w);
  if (f.dance) { const { show, own, set, end, rest } = f.dance; if (show && set && !own && !end && rest <= 0.25) w.press({ bow: 'main', leap: 'second', toss: 'extra' }[show]); return STILL; }
  if (f.raid?.seen) {
    if (f.colts.some((c) => !c.hid)) { w.press('extra'); return STILL; }
    if (w.away(f.raid.c) < 9) { w.hold('second'); return w.to(f.raid.c.x, f.raid.c.z); }
    return STILL;
  }
  if (f.colts.some((c) => c.hid)) { w.press('extra'); return STILL; }
  if (story.bed) { w.press('extra'); return STILL; }
  if (kind === 'answer' && f.asked > 0) { w.press('extra'); return STILL; }
  if (p.load || p.food < (kind === 'bed' ? 0.55 : 0.4) || ['feed', 'eat', 'answer', 'guard'].includes(kind)) return dig(w);
  if (kind === 'dance') { if (w.away(f.mate) < 8) { w.press('extra'); return STILL; } return w.to(f.mate.x, f.mate.z); }
  const at = story.mark();
  return at ? w.to(at.x, at.z, w.away(at) < 0.8 ? 0.5 : 1) : STILL;
};
