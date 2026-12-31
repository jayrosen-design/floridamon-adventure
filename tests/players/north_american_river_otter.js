// Chases fish and slides down the bank.
import { STILL, alert, goals, hungry, hunt } from './common.js';

export default (w) => {
  const quick = alert(w);
  if (quick) return quick;
  if (hungry(w, 0.3)) return hunt(w);
  return goals(w, { slide: () => { const at = w.story.mark(); if (w.p.h > 0.04 && w.p.run <= 0) w.press('second'); return at ? w.to(at.x, at.z) : STILL; } });
};
