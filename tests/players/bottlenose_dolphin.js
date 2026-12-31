// Clicks, chases fish, leaps, and floats up when its breath runs low.
import { STILL, alert, goals, hungry, hunt, rest } from './common.js';

export default (w) => {
  const { p } = w;
  if (p.breath < 0.3) return STILL; // let go: floats up
  const quick = alert(w);
  if (quick) return quick;
  if (hungry(w, 0.25)) { if (!p.target && w.n % 300 === 0) w.press('main'); return hunt(w, { creep: 1 }); }
  return goals(w, { leap: () => { if (w.n % 120 === 0) w.press('second'); return { x: 0.2, y: 1 }; }, bed: (o) => rest(o, () => STILL) });
};
