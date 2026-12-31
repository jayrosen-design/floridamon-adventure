// Sits on a branch, turns its head to what it hears, strikes when it is sure, brings food to the young, sings with the mate, and keeps still when the great horned owl hoots.
import { around } from '../../game/js/util.js';
import { STILL } from './common.js';

const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export default (w) => {
  const { p, life, story } = w;
  const { goal } = story;
  const { task } = p;
  const { foe, coon } = p;
  const calm = w.careless || !foe || foe.state === 'leave';
  /** On the wing towards a spot, and down on the branch there. */
  const go = (s) => {
    const d = near(s, p);
    w.hold('second', p.y < s.y - 0.8 && d > 4 && !p.down);
    if (d < 13 && p.seat && near(p.seat, s) < 5 && !p.down && !p.target) w.press('main');
    return p.down ? STILL : w.to(s.x, s.z);
  };
  const away = () => { w.sat = w.time; w.next = null; w.press('second'); return STILL; };
  if (!p.perch && !p.air) { w.hold('second', false); if (p.fish) { if (p.fish.c.ill) w.press('extra'); else if (p.fish.heavy || (task !== 'feed' && !p.fish.t)) w.press('main'); else if (calm) return away(); return STILL; } return calm ? away() : STILL; }
  const nest = p.fish && !p.fish.c.ill && !p.fish.heavy && task === 'feed' && p.food > 0.3 ? p.young.filter((c) => c.state === 'idle').sort((a, b) => a.full - b.full)[0]?.nest.seat : null;
  if (p.perch) {
    w.hold('second', false);
    w.sat ??= w.time;
    if (!calm) { if (foe.state === 'hunt' && !p.perch.hollow && near(foe, p) < 14) return away(); return STILL; } // it listens: not a sound
    if (p.fish) {
      if (p.fish.c.ill) { w.press('extra'); return STILL; }
      if (!nest || p.perch.young?.state === 'idle') { w.press('main'); return STILL; }
      return away();
    }
    if (goal.kind === 'bed' && !story.empty) { if (story.bed) w.press('extra'); else if (!p.hero.rests(story)) return away(); return STILL; }
    if (goal.kind === 'duet' && p.food > 0.3) { if (near(p.mate ?? p, p) < 12 || !p.mate?.answered) { if (!(p.mate?.wait > 0) && !(p.mate?.sing > 0)) w.press('extra'); return STILL; } return away(); }
    if (coon?.alive && coon.state !== 'flee') { if (near(coon, p) > 24) return away(); if (p.target === coon) w.press('main'); return w.to(coon.x, coon.z); }
    // listening: the best sound, and the head towards it
    const best = life.all.filter((c) => c.sure > 0 && p.can(c) && !c.air && near(c, p) < 32 && c.y > -0.34).sort((a, b) => b.sure - a.sure || near(a, p) - near(b, p))[0];
    if (p.target && p.focus > 0.8 && w.n % 4 === 0) { w.press('main'); return STILL; }
    if (best) { if (w.time - w.sat > 26) return away(); return Math.abs(around(p.face, Math.atan2(best.x - p.x, best.z - p.z))) > 0.15 ? w.to(best.x, best.z, 0.8) : STILL; }
    if (w.time - w.sat > 7) return away();
    return STILL;
  }
  // in the air
  w.sat = null;
  if (foe?.state === 'hunt' && !w.careless) { if (near(foe, p) < 7) { w.side ??= life.rnd() < 0.5 ? 1 : -1; w.hold('second', false); return w.to(p.x + Math.cos(p.yaw) * 6 * w.side, p.z - Math.sin(p.yaw) * 6 * w.side); } return go(p.home.lip); }
  w.side = null;
  if (!calm) { w.hold('second', false); if (p.seat && !p.down) w.press('main'); return STILL; }
  if (nest) return go(nest);
  if (p.fish) { w.hold('second', false); return STILL; }
  if (goal.kind === 'bed' && !story.empty) return go(p.home.lip);
  if (goal.kind === 'duet' && p.food > 0.3) return go(p.mate?.answered ? p.mate.seat : p.home.lip);
  if (coon?.alive && coon.state !== 'flee') return go(coon.young.nest.seat);
  if (p.down) return STILL; // it is about to land
  w.next ??= (() => { const s = story.mark() ?? { x: p.x + Math.sin(w.n) * 14, z: p.z + Math.cos(w.n) * 14 }; const d = near(s, p.home); return d > 55 ? { x: p.home.x + Math.sin(w.n) * 12, y: 4, z: p.home.z + Math.cos(w.n) * 12 } : { y: 4, ...s, ...(s.y < 2 ? { y: 3 } : {}) }; })();
  w.hold('second', p.y < 3);
  if (near(w.next, p) < 9 || w.time - (w.left ?? w.time) > 6) { w.left = null; return STILL; }
  w.left ??= w.time;
  return w.to(w.next.x, w.next.z);
};
