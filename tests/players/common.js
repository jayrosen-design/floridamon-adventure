// What a simple player does towards the goals that most animals share. Each function gives the stick, and presses buttons on the way.
const STILL = { x: 0, y: 0 };
const spot = (w, far, fits) => w.land.find(w.life.rnd, w.p.x, w.p.z, 0, far, fits, 80);

/** Goes to the nearest food it can reach and bites when it is close enough. */
export function hunt(w, { fits = () => true, creep = 0.3 } = {}) {
  const { p, life } = w;
  let best = null;
  let near = 1e9;
  life.all.forEach((c) => { if (p.can(c) && (!c.air || c.y - p.y < 0.6) && fits(c)) { const d = w.away(c); if (d < near) { near = d; best = c; } } });
  if (p.target?.glow === 1) w.press('main');
  if (!best) return { x: 0.2, y: 1 };
  return w.to(best.x, best.z, near < 3 * p.hero.reach + 1.2 ? creep : 1);
}

/** Lies in the sun on the bank. */
export function bask(w) {
  if (w.p.h >= -0.1) { w.bank = null; return STILL; }
  w.bank ??= spot(w, 25, (h) => h > 0.02 && h < 0.4);
  return w.bank ? w.to(w.bank.x, w.bank.z) : STILL;
}

/** Sits still among plants. */
export function hide(w) {
  const { p, story } = w;
  if (story.covered || (p.id === 'american_alligator' && p.h > -0.9)) { w.den = null; return STILL; }
  w.den = story.mark() ?? w.den ?? spot(w, 14, (h) => h > -0.8 && h < 0.3);
  return w.den ? w.to(w.den.x, w.den.z) : STILL;
}

/** Waits for the night in its bed. */
export function rest(w, where = hide) { if (w.story.bed) { w.press('extra'); return STILL; } return where(w); }

/** Calls, and lets the mate come. */
export function call(w) { if (w.story.mate && !w.story.mate.follow && w.p.state === 'free') w.press('extra'); return STILL; }

/** Is it time to eat? */
export const hungry = (w, limit) => w.story.goal.kind === 'eat' || w.p.food < limit;

/** The usual answer to each goal; more: answers of its own. */
export const goals = (w, more = {}) => ({ bask, cover: hide, mate: call, bed: rest, ...more })[w.story.goal.kind]?.(w) ?? STILL;

export { STILL };
