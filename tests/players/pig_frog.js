// Creeps up on food and hides.
import { goals, hungry, hunt } from './common.js';

export default (w) => (hungry(w, 0.3) ? hunt(w) : goals(w));
