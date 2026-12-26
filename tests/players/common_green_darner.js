// Shivers, hunts flies on the wing, wins a shore, lays eggs with a mate, and hangs on a stem for the night.
import { STILL, goals, hungry } from './common.js';

/** The stick towards a spot: it flies backwards when pulled back, so it turns with a dash first when the spot lies behind. */
function fly(w, x, z, speed = 1) {
  const { p } = w;
  const off = Math.atan2(x - p.x, z - p.z) - p.yaw;
  const behind = Math.cos(off) < -0.55;
  if (behind && w.away({ x, z }) > 1) { if (p.rest > 0.4 && w.n % 20 === 0) w.press('second'); else { const a = p.yaw + Math.sign(Math.sin(off)) * 1.4; return { y: Math.cos(a) * speed, x: -Math.sin(a) * speed }; } }
  return w.to(x, z, speed);
}

/** Up to the nearest cloud, a turn towards one fly, and a grab when the ring has closed. */
function hunt(w) {
  const { p, life } = w;
  if (p.perch) return { x: 0, y: 1 };
  if (p.hot) { if (w.n % 6 === 0) w.press('main'); return w.to(p.target.x, p.target.z, 0.3); }
  if (p.target) return fly(w, p.target.x, p.target.z, 0.6);
  const s = life.swarms.near(p.x, p.z, 60);
  return s ? fly(w, s.x, s.z, w.away(s) < 0.6 ? 0.4 : 1) : { x: 0.2, y: 1 };
}

const hang = (w) => {
  const { p, story } = w;
  if (p.perch) return STILL;
  if (p.stem) { w.press('extra'); return STILL; }
  const m = story.goal.kind === 'bed' ? story.mark() : null;
  return m ? fly(w, m.x, m.z, Math.min(1, 0.35 + w.away(m))) : { x: 0.3, y: 0.8 };
};

export default (w) => {
  const { p, story, life } = w;
  w.hold('second', false);
  w.hold('main', false);
  if (p.warm < 1) { w.hold('main'); return STILL; }
  // a shadow, a ring on the water: away, and at the last moment aside
  const hunter = life.all.find((c) => c.prey === p && c.state === 'hunt');
  if (hunter && p.air) { const d = w.away(hunter); if (d < 1.5 && p.rest > 0.15 && w.n % 12 === 0) w.press('second'); if (d < 6) { const a = Math.atan2(p.x - hunter.x, p.z - hunter.z) + 1; return { y: Math.cos(a), x: -Math.sin(a) }; } }
  if (p.fish && w.away(p.fish) < 1.5) { if (p.air && p.rest > 0.15 && w.n % 12 === 0) w.press('second'); return w.to(p.x * 2 - p.fish.x + 0.01, p.z * 2 - p.fish.z); }
  if (p.rain > 0.6 || (p.rest < 0.12 && p.air)) return hang(w);
  if (p.perch && p.rest < 0.6 && story.goal.kind !== 'bed') return STILL;
  if (hungry(w, 0.3) && !p.mate) return hunt(w);
  return goals(w, {
    bed: () => { if (story.bed) { w.press('extra'); return STILL; } return hang(w); },
    eggs: () => {
      if (p.perch) return STILL;
      if (p.mate && p.host) { if (w.n % 5 === 0) w.press('main'); return STILL; }
      if (p.close) { if (w.n % 5 === 0) w.press('main'); return w.to(p.her.x, p.her.z, 0.4); }
      const m = story.mark();
      if (!m) return STILL;
      if (story.goal.phase === 0 && w.away(m) < 0.8 && p.rest > 0.1 && w.n % 15 === 0) w.press('second');
      return fly(w, m.x, m.z, p.mate ? Math.min(1, 0.4 + w.away(m) * 0.5) : 1);
    },
  });
};
