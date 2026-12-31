// Grazes, keeps by the herd, calls a calf that strays, stands between it and an alligator, and makes a wallow.
import { STILL, goals, hungry, rest } from './common.js';

const far = (w, o) => w.away(o);
const walk = (w, at, near = 1) => (at && far(w, at) > near ? w.to(at.x, at.z) : null);

function graze(w) {
  const { p, story } = w;
  if (p.target) { if (w.n % 20 === 0) w.press('main'); return STILL; }
  const f = p.around?.find((q) => p.life.full(q));
  if (f) return w.to(f.x, f.z, far(w, f) < 2.5 ? 0.4 : 1);
  const m = story.mark();
  return m ? w.to(m.x, m.z) : { x: 0.2, y: 0.8 };
}

/** What cannot wait: the calf in danger or out of sight, and the herd out of reach. A careless player does none of it. */
function care(w) {
  const { p } = w;
  const { calf, mob } = p;
  if (w.careless) return null;
  if (calf?.foe) return w.to(calf.foe.x, calf.foe.z);
  if (calf?.mode === 'off' && !calf.spot && calf.alone > 1) { if (w.n % 60 === 0) w.press('extra'); return calf.alone > 8 ? walk(w, calf, 3) : STILL; }
  if (Math.min(...mob.list.map((c) => far(w, c))) > 24) return walk(w, mob, 5);
  return null;
}

export default (w) => {
  const { p, story } = w;
  const busy = care(w);
  if (busy) return busy;
  if (hungry(w, 0.25)) return graze(w);
  const press = (k, every = 15) => { if (w.n % every === 0) w.press(k); return STILL; };
  return goals(w, {
    wallow: () => walk(w, p.wallow, 1.2) ?? press('main'),
    nurse: () => walk(w, story.mark(), 2) ?? (story.goal.called ? STILL : press('extra', 60)),
    water: () => { const m = story.mark(); return m ? w.to(m.x, m.z) : p.thirst ? press('main') : STILL; }, // eslint-disable-line no-nested-ternary
    lead: () => { const m = story.mark(); return m && far(w, p.mob) < 17 ? w.to(m.x, m.z, 0.9) : STILL; },
    bed: () => rest(w, () => walk(w, story.mark(), 2) ?? STILL),
  });
};
