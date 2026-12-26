// Chases fish and slides down the bank.
import { STILL, goals, hungry, hunt } from './common.js';

export default (w) => {
  if (hungry(w, 0.3)) return hunt(w);
  return goals(w, { slide: () => { const at = w.story.mark(); if (w.p.h > 0.04 && w.p.run <= 0) w.press('second'); return at ? w.to(at.x, at.z) : STILL; } });
};
