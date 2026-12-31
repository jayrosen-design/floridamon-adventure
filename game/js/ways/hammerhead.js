// A great hammerhead swims on its side most of the time: its tall fin carries it better than its short front fins. After some minutes it leans over to the other side.
import { damp } from '../util.js';

/** How far it leans, in radians. Tagged sharks leaned 50 to 75 degrees. */
export const LEAN = 1.08;

export default {
  step(life, c, dt) {
    life.fish(c, dt);
    const upright = c.state === 'hunt' || c.state === 'strike' || c.state === 'eat' || c.mate;
    c.roll = damp(c.roll, upright ? 0 : LEAN * (Math.sin(life.time * 0.012 + c.seed) < 0 ? -1 : 1), 0.9, dt);
  },
};
