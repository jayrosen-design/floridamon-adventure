// Circles over the water, hovers over a fish, dives, and carries what it catches home.
import { visible } from '../../game/js/heroes/osprey_view.js';
import { STILL } from './common.js';

export default (w) => {
  const { p, life, story } = w;
  const { goal } = story;
  /** Flies towards a spot and beats its wings when it is lower than wanted. */
  const go = (s, high) => { w.climbs = p.y < high || (w.climbs && p.y < high + 5); w.hold('second', w.climbs); return w.to(s.x, s.z); };
  const land = (s) => (w.away(s) > 28 ? go(s, s.y + 3) : (w.hold('second', p.y < s.y - 1.5), w.to(s.x, s.z)));
  if (p.perch) {
    w.hold('second', false);
    if (p.fish) w.press('main'); else if (goal.kind !== 'bed' && p.rest > 0.3) w.press('second'); else if (story.bed) w.press('extra'); else if (goal.kind === 'bed' && !p.hero.rests(story)) w.press('second');
    return STILL;
  }
  const { thief } = p;
  if (thief?.state === 'hunt' && w.away(thief) < 7 && p.fish) { w.hold('second', false); w.side ??= life.rnd() < 0.5 ? 1 : -1; return w.to(p.x + Math.cos(p.yaw) * 9 * w.side, p.z - Math.sin(p.yaw) * 9 * w.side); } // a sharp turn
  w.side = null;
  if (p.fish || p.stick || (goal.kind === 'bed' && p.food > 0.35)) return land(p.rim);
  if (goal.kind === 'stick' && p.food > 0.35) { if (p.branch) { w.press('main'); return STILL; } const t = story.mark(); return t ? go(t, t.y + 0.5) : STILL; }
  if (p.target && p.y > 9) { w.hold('second'); if (p.focus > 0.9) w.press('main'); return STILL; }
  let best = null;
  let most = 0.24;
  life.all.forEach((c) => { if (c.s.kind === 'fish' && p.can(c) && c.y > -1) { const v = visible(p, c) - w.away(c) * 0.004; if (v > most) { most = v; best = c; } } });
  return go(best ?? { x: p.home.water[0], z: p.home.water[1] }, 14);
};
