// The tide: the sea climbs and falls for whoever lives at its edge.
// Everything in this game measures from the surface of the water, which lies at height 0. So it is the land that moves: when the tide has risen by half a metre, all land lies half a metre lower. land.height() and landAt() in the shaders take the tide off, and what stands on the land goes with it.
import { clamp } from './util.js';

const [SLOW, FAST] = [0.02, 0.08]; // m/s at most. Where the water stood still before it comes to its tide gently, and goes back as gently: nobody is flooded at once

/** Metres above half tide at an hour of the day. turns: the high and the low waters, [hour, metres], from the last one of the day before to the first one of the day after. */
export function level(turns, hour) {
  const i = clamp(turns.findIndex(([h]) => h > hour), 1, turns.length - 1);
  const [[h0, a], [h1, b]] = [turns[i - 1], turns[i]];
  return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * clamp((hour - h0) / (h1 - h0)))); // between them the water moves like a swing: slowly, quickly, slowly
}

/** The next hour at which the water passes a height. up: on its way up, or down. */
export function passes(turns, high, hour, up) {
  for (let h = hour; h < hour + 24; h += 0.02) { const [a, b] = [level(turns, h % 24), level(turns, (h + 0.02) % 24)]; if (up ? a < high && b >= high : a > high && b <= high) return h % 24; }
  return null;
}

export default class Tide {
  constructor(life) { Object.assign(this, { life, turns: life.place.water.tides }); }

  /** The land goes to where it belongs at this hour. at once: when a day begins. */
  step(dt, hour, once = false) {
    const { land } = this.life;
    const to = this.ends ? 0 : level(this.turns, hour);
    const most = (this.met && !this.ends ? FAST : SLOW) * dt;
    land.sink(once ? to : land.tide + clamp(to - land.tide, -most, most));
    this.met ||= land.tide === to;
    if (this.ends && land.tide === 0) this.life.tide = null;
  }

  /** Nobody needs it any more: the water goes back to where it stands for all others. */
  end() { this.ends = true; }
}
