// Bites what swims near, and lies in the sun.
import { alert, goals, hungry, hunt } from './common.js';

/** Bellows at a bigger male while it is still far off, dives and swims away when it comes. */
const giveWay = (w, by, d) => { const { p } = w; if (d > 7 && w.n % 90 === 0) w.press('extra'); if (p.swims && !p.under && d < 7 && w.n % 30 === 0) w.press('second'); return w.to(2 * p.x - by.x, 2 * p.z - by.z); };

export default (w) => alert(w, giveWay) ?? (hungry(w, 0.3) ? hunt(w) : goals(w));
