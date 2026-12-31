// Follows its nose from meal to meal, sends its cubs up a tree when the male comes, climbs to the honey, keeps away from the trash and makes a bed.
import { SCENTS } from '../../game/js/heroes/bear_nose.js';
import { STILL, goals } from './common.js';

const go = (w, at, far) => (w.away(at) > far ? w.to(at.x, at.z) : null);

/** To the strongest scent, and eats. A careless one does not wait for the wasps to calm down. */
function eat(w) {
  const { p } = w;
  const good = (f) => f.left > 0 && SCENTS[f.kind].act && f.kind !== 'trash';
  if (p.find && good(p.find)) { if (p.sting < 0.5 || w.careless) w.press('main'); return STILL; }
  const f = p.larder.filter(good).sort((a, b) => w.away(a) - w.away(b))[0];
  return (f && go(w, f, 1.1)) ?? { x: 0.2, y: 1 };
}
/** Off to the mark, or whatever stands there. */
const mark = (w, far = 0.4) => { const at = w.story.mark(); return (at && go(w, at, far)) ?? STILL; };
/** Up a trunk to a height, down again when the bees are angry. */
function climb(w) {
  const { p } = w;
  const { hive: h } = p;
  if (!h) return STILL;
  if (!p.perch) { if (p.trunk?.x === h.tree.x && p.trunk.z === h.tree.z) { if (w.n % 10 === 0) w.press('second'); return STILL; } return w.to(h.tree.x, h.tree.z); }
  if (p.sting > 0.65 && !w.careless) w.calm = true; else if (p.sting < 0.2) w.calm = false;
  const off = h.up - 0.75 - (w.calm ? 1.6 : 0) - p.up;
  if (Math.abs(off) < 0.2) { if (!w.calm && p.state === 'free') w.press('main'); return STILL; }
  return { x: Math.sin(p.yaw) * -Math.sign(off), y: Math.cos(p.yaw) * Math.sign(off) }; // the camera of the tests always looks along z
}

export default (w) => {
  const { p, story } = w;
  const { goal } = story;
  w.hold('main', false);
  w.hold('second', false);
  p.wants = goal.kind; // the game says this every frame
  if (p.perch && goal.kind !== 'honey') { w.press('second'); return STILL; }
  if (goal.kind === 'eat' || p.food < (goal.kind === 'bed' ? 0.55 : 0.25)) return eat(w);
  return goals(w, {
    refuge: () => {
      if (p.male) { if (p.sent) return STILL; if (p.shelter?.d < 6 && w.away(p.male) < 34 && !w.careless) { w.press('extra'); return STILL; } return p.shelter?.d < 3 ? STILL : mark(w, 2); }
      if (p.sent && w.away(p.sent) < 9) { w.press('extra'); return STILL; }
      return mark(w);
    },
    nurse: () => { const at = mark(w); if (at === STILL && w.p.v < 0.1) w.press('main'); return at; },
    honey: () => climb(w),
    rub: () => { if (p.rub && w.away(p.rub) < 1.3) { w.press('main'); return STILL; } return mark(w); },
    resist: () => {
      const [cub] = p.cubs;
      if (cub.lure) { if (w.away(cub) < 12) { w.press('extra'); return STILL; } return w.to(cub.x, cub.z); }
      return p.trash ? w.to(2 * p.x - p.trash.x, 2 * p.z - p.trash.z) : STILL;
    },
    cross: () => { const car = p.truck; const at = mark(w); return car?.on && w.away(car) < 60 && !w.careless && goal.have < 0.5 && w.away(goal) < 19 && w.away(goal) > 14 ? STILL : at; },
    bed: () => { if (story.bed) { w.press('extra'); return STILL; } const at = mark(w, 0.8); if (at === STILL && (p.bedding?.k ?? 0) < 1) w.press('main'); return at; },
  });
};
