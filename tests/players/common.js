// What a simple player does towards the goals that most animals share. Each function gives the stick, and presses buttons on the way.
import { FULL } from '../../game/js/story.js';

const STILL = { x: 0, y: 0 };
const spot = (w, far, fits) => w.land.find(w.life.rnd, w.p.x, w.p.z, 0, far, fits, 80);

/** Goes to the nearest food it can reach and bites when it is close enough. */
export function hunt(w, { fits = () => true, creep = 0.3 } = {}) {
  const { p, life } = w;
  let best = null;
  let near = 1e9;
  life.all.forEach((c) => { if (p.can(c) && (!c.air || c.y - p.y < 0.6) && fits(c)) { const d = w.away(c); if (d < near) { near = d; best = c; } } });
  if (near > 4) { const many = life.crowd.near(p, near, p.s.eats, (b, m) => p.can({ alive: true, s: b.s, size: m.size }) && fits({ h: w.land.height(m.x, m.z) })); if (many) { best = many.m; near = w.away(best); } }
  if (p.target?.glow === 1) w.press('main');
  w.far = near;
  if (!best) { w.shore = w.shore && w.away(w.shore) > 3 ? w.shore : w.story.prey(); if (w.shore) w.far = w.away(w.shore); return w.shore ? w.to(w.shore.x, w.shore.z) : { x: 0.2, y: 1 }; }
  return w.to(best.x, best.z, near < 3 * p.hero.reach + 1.2 ? creep : 1);
}

/** In somebody's jaws: a press, a pause, a press. */
export function struggle(w) { if (!w.p.jaws || w.careless) return null; if (w.n % 7 === 0) w.press('main'); else w.hold('main', false); return STILL; }

/** What a player who reads the sign does when it is too hot or too dry: into the water, or into the shade, until the sign is gone. Not while a hunter is about, and not where a tortoise has its burrow close by. */
export function cool(w) {
  const { p, land, climate } = w;
  const { sign } = p.body;
  if (!sign || sign.kind === 'cold' || (sign.kind === 'dry' && p.holes) || p.air || p.perch || p.hole || p.life.hunt.by || p.life.all.some((c) => c.prey === p)) { w.cooler = null; return null; }
  if (sign.level < 2 && !w.cooler) return null;
  const helps = (h, x, z) => h >= p.s.zone[0] && (h < -0.12 || (sign.kind === 'hot' && h <= p.s.zone[1] && climate.at(x, h, z, p.hero.look).shade > 0.7));
  if (helps(p.h, p.x, p.z)) return STILL;
  if (!w.cooler || w.away(w.cooler) < 0.5) w.cooler = [6, 15, 40, 90].reduce((a, far) => a ?? spot(w, far, helps), null);
  return w.cooler ? w.to(w.cooler.x, w.cooler.z) : null;
}

/** What a player with open eyes does when a hunter is about: runs when it has been seen, keeps still while somebody only looks round. Gives nothing when there is no danger. A careless one (w.careless) does none of it. */
export function alert(w, away = null) {
  const { p, life } = w;
  if (w.careless) return null;
  const by = life.hunt.by ?? life.all.find((c) => c.prey === p);
  if (!by) return null;
  const d = w.away(by);
  if (['search', 'lost'].includes(by.hunts)) return !p.hero.sea && !p.air && d < by.s.sight * 1.1 && by.eye > 0.25 && p.food > 0.2 ? STILL : null;
  if (away) return away(w, by, d);
  // off to where it is not, over ground that suits us
  const a = Math.atan2(p.x - by.x, p.z - by.z);
  if (!w.exit || w.time > w.exit.until || w.away(w.exit) < 1) {
    let most = -1e9;
    for (let i = -4; i <= 4; i += 1) {
      const [x, z] = [p.x + Math.sin(a + i * 0.35) * 9, p.z + Math.cos(a + i * 0.35) * 9];
      const h = w.land.height(x, z);
      const k = -Math.abs(i) * 0.3 - (h < p.s.zone[0] || h > p.s.zone[1] ? 5 : 0) - (p.hero.sea ? Math.max(0, h + 1.8) * 2 : 0) + (p.hero.sea ? 0 : w.land.coverAt(x, z, 0));
      if (k > most) { most = k; w.exit = { x, z, until: w.time + 1.2 }; }
    }
  }
  if (by.hunts === 'rush' && w.n % 24 === 0) w.press('second');
  return w.to(w.exit.x, w.exit.z);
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
export const hungry = (w, limit) => w.story.goal.kind === 'eat' || w.p.food < (w.story.goal.kind === 'bed' ? FULL + 0.1 : limit);

/** The usual answer to each goal; more: answers of its own. */
export const goals = (w, more = {}) => ({ bask, cover: hide, mate: call, bed: rest, ...more })[w.story.goal.kind]?.(w) ?? STILL;

export { STILL };
