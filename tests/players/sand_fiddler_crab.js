// Eats beside its hole, carries sand out, closes the door before the tide, waves in rhythm and pushes its rival away. It runs home when a hunter comes. A careless one (w.careless) stays out.
import { STILL } from './common.js';

/** The stick in the hole: up in the picture is out. */
const way = (a) => ({ x: -Math.sin(a), y: Math.cos(a) });
const up = (w) => way(w.p.den.view);
const down = (w) => way(w.p.den.view + Math.PI);

/** In the hole: down to its end, or up and out. */
const deep = (w, s) => (Math.abs(w.p.down - s) < 0.012 ? STILL : w.p.down < s ? down(w) : up(w)); // eslint-disable-line no-nested-ternary
/** To a spot on the sand, but round his hole and not into it. */
function go(w, x, z) {
  const { p, p: { home: h } } = w;
  const [dx, dz] = [x - p.x, z - p.z];
  const far = Math.hypot(dx, dz);
  const [nx, nz] = [dz / far, -dx / far];
  const off = (h.x - p.x) * nx + (h.z - p.z) * nz;
  const on = ((h.x - p.x) * dx + (h.z - p.z) * dz) / far;
  if (on < 0 || on > far || Math.abs(off) > 0.035) return w.to(x, z);
  const side = off > 0 ? -0.06 : 0.06;
  return w.to(h.x + nx * side, h.z + nz * side);
}
const home = (w) => { if (!w.p.homing && w.n % 5 === 0) w.press('extra'); return STILL; };

/** Behind the door until it is safe out there. */
function close(w) {
  const { p } = w;
  if (!p.den) return home(w);
  if (p.den.plug < 1) { if (p.state === 'free') w.press('second'); return STILL; }
  return deep(w, 0.16);
}
const open = (w) => { if (w.p.state === 'free' && w.p.den.h > 0.02) w.press('second'); return STILL; };

/** Fresh sand round the hole, one spot after the other. */
function graze(w) {
  const { p } = w;
  if (p.den) return p.den.plug > 0 ? open(w) : up(w);
  if (p.state !== 'free') return STILL;
  const key = Math.round(p.sifted);
  if (w.ate !== key) { w.ate = key; w.spot = (w.spot ?? 0) + 1; }
  const a = w.spot * 2.4;
  const at = { x: p.home.x + Math.sin(a) * (0.1 + 0.012 * (w.spot % 25)), z: p.home.z + Math.cos(a) * (0.1 + 0.012 * (w.spot % 25)) };
  if (w.away(at) > 0.03 && !w.there) return go(w, at.x, at.z);
  w.there = w.ate === key;
  if (w.n % 8 === 0) w.press('second');
  if (w.sat === key) { w.tries += 1; if (w.tries > 120) { w.spot += 1; w.tries = 0; w.there = false; } } else { w.sat = key; w.tries = 0; w.there = false; }
  return STILL;
}

export default (w) => {
  const { p, story, life } = w;
  const { kind } = story.goal;
  const { by } = life.hunt;
  w.hold('second', false);
  if (p.jaws) { if (w.n % 7 === 0) w.press('main'); return STILL; }
  const seen = !w.careless && by && ['stalk', 'set', 'rush'].includes(by.hunts) && w.away(by) < 14;
  if (seen) w.fled = w.time + 4;
  const wet = p.home.h < 0.05;
  if (wet || (kind === 'shut' && !w.careless)) return close(w);
  if (story.bed) { w.press('extra'); return STILL; }
  if (w.fled > w.time) return p.den ? deep(w, 0.16) : home(w);
  if (p.food < (kind === 'bed' ? 0.55 : 0.35)) w.hungry = true; else if (p.food > (kind === 'bed' ? 0.62 : 0.75)) w.hungry = false;
  if (p.claw < 0.6 && !w.careless) return close(w);
  if (w.hungry || kind === 'eat') return graze(w);
  if (kind === 'haul') {
    if (p.den) { if (p.den.plug > 0) return open(w); if (p.load) return up(w); if (p.state !== 'free') return STILL; if (p.down < p.den.long - 0.045) return down(w); w.press('main'); return STILL; }
    if (p.load) { const a = p.hauled * 1.1; return w.to(p.home.x + Math.sin(a) * 0.2, p.home.z + Math.cos(a) * 0.2); }
    return home(w);
  }
  if (kind === 'guard' || (kind === 'court' && p.foe)) {
    if (p.den) return p.den.plug > 0 ? open(w) : up(w);
    if (!p.foe) return STILL;
    if (w.away(p.foe) < 0.1) { if (w.n % 8 === 0) w.press('main'); return STILL; }
    return go(w, p.foe.x, p.foe.z);
  }
  if (kind === 'court') {
    if (p.she?.k >= 1) return p.den ? deep(w, 0.2) : home(w);
    if (p.den) return p.den.plug > 0 ? open(w) : up(w);
    if (w.away(p.home) > 0.2) return w.to(p.home.x, p.home.z);
    if (p.state === 'free' && p.arm > 0.15 && life.time - p.last > 0.3) w.press('main');
    return STILL;
  }
  if (kind === 'bed') return close(w);
  return STILL;
};
