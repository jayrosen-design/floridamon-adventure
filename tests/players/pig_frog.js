// Creeps up on food and hides.
import { STILL, alert, goals, hungry, hunt } from './common.js';

/** Leaps for the water and stays under, or presses itself into the plants. */
const vanish = (w, by, d) => {
  const { p } = w;
  if (p.swims) { if (!p.under && w.n % 12 === 0) w.press('second'); return d > 1.2 && p.under ? STILL : w.to(2 * p.x - by.x, 2 * p.z - by.z); }
  if (w.held.second && w.n % 18 === 0) w.hold('second', false); else if (!w.held.second && p.state === 'free') w.hold('second');
  const wet = w.land.find(w.life.rnd, p.x, p.z, 0.3, 5, (h) => h < -0.12, 8);
  return wet ? w.to(wet.x, wet.z) : w.to(2 * p.x - by.x, 2 * p.z - by.z);
};

export default (w) => { const quick = alert(w, vanish); if (!quick && w.held.second) w.hold('second', false); return quick ?? (hungry(w, 0.3) ? hunt(w) : goals(w)); };
