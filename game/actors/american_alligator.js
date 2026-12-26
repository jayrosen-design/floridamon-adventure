// Bites what swims near, and lies in the sun.
import { goals, hungry, hunt } from './common.js';

export default (w) => (hungry(w, 0.3) ? hunt(w) : goals(w));
