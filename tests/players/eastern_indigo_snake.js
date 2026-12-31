// Goes from burrow to burrow and from trail to trail, dodges a rattlesnake and takes it by the head, lays its eggs in a burrow and sleeps in one. A careless one (w.careless) stays in the midday sun, on the road, and does not look out for hawks.
import { faces, open } from '../../game/js/heroes/snake_duel.js';
import { STILL } from './common.js';

const out = ({ p, to }) => { const at = p.den.at(-3); return to(at.x, at.z); };

/** To the lane before a hole, then in, and down to a spot. */
function down(w, b, deep = 2.4) {
  const { p } = w;
  if (p.den) { if (p.den !== b) return out(w); if (Math.abs(p.down - deep) < 0.15) return STILL; const at = b.at(p.down < deep ? 9 : -9); return w.to(at.x, at.z, 0.8); }
  const [s, side] = b.from(p);
  const at = s < 0.2 && Math.abs(side) < 0.17 ? b.at(0.5) : b.at(-1.3, s > -0.7 ? (Math.sign(side) || 1) * 1.0 : 0);
  return w.to(at.x, at.z);
}

/** The nearest burrow that the story or its own memory knows. */
function hole(w) { const { p, story } = w; if (p.den) return p.den; if (p.hole) return p.hole; const m = story.mark(); return m && [...p.known.values()].find((b) => Math.hypot(b.x - m.x, b.z - m.z) < 1); }

/** Close, but not too close; back when the other one draws back; forward when it has missed. */
function duel(w) {
  const { p } = w;
  const c = p.rival;
  if (c.duel.stage === 'tell') { if (c.duel.t > 0.35 && !w.careless && !p.ducked) w.press('second'); return STILL; }
  if (open(p)) { if (w.n % 4 === 0) w.press('main'); return STILL; }
  return w.away(c) > (c.duel.stage === 'spent' ? 0.45 : 0.85) ? w.to(c.x, c.z, 0.5) : STILL;
}

/** Along a fresh trail, or to whatever it can see, slowly for the last steps. */
function hunt(w) {
  const { p, life, story } = w;
  if (p.target?.glow === 1) { w.press('main'); return STILL; }
  if (p.den) {
    const c = !w.careless && life.all.find((q) => q.b === p.den && p.can(q));
    if (!c) return out(w);
    const at = p.den.at(c.down > p.down ? 9 : -9);
    return w.to(at.x, at.z, 0.5);
  }
  if (w.n % 150 === 0) w.press('second');
  let [best, far] = [null, 40];
  life.all.forEach((c) => { const d = w.away(c); if (p.can(c) && !c.keep && d < far && (!c.air || c.den) && !(w.careless && c.den) && c.h > -0.05) { far = d; best = c; } });
  if (best?.den) { const b = p.hole && Math.hypot(p.hole.x - (best.den.fx ?? best.den.x), p.hole.z - (best.den.fz ?? best.den.z)) < 0.6 ? p.hole : null; return b ? down(w, b) : w.to(best.den.fx ?? best.den.x, best.den.fz ?? best.den.z); }
  if (best) return w.to(best.x, best.z);
  const m = story.prey();
  return m ? w.to(m.x, m.z) : { x: 0.3, y: 1 };
}

export default (w) => {
  const { p, story, life } = w;
  const { kind } = story.goal;
  if (p.grip) { if (w.n % 8 === 0) w.press('main'); return STILL; }
  if (faces(p)) return duel(w);
  const hawk = life.all.find((c) => c.prey === p && c.air && w.away(c) < 45);
  const close = hawk?.state === 'dive' && w.away(hawk) < 10;
  if (!close) w.swerve = null;
  if (hawk && !w.careless && !p.den) { if (close) { w.swerve ??= p.yaw + 1.2; w.press('second'); } if (p.hole && w.away(p.hole) < 2) return down(w, p.hole); const a = w.swerve ?? p.yaw; return { x: -Math.sin(a), y: Math.cos(a) }; } // away from there when it cannot turn any more
  const home = p.den ?? p.hole ?? [...p.known.values()].sort((a, c) => w.away(a) - w.away(c))[0];
  if (!w.careless) { if (p.body.hot > (home && w.away(home) < 9 ? 0.55 : 0.25) || w.people.threat) w.cooling = true; else if (p.body.hot < 0.01 && !w.people.threat) w.cooling = false; } // the further from a burrow, the sooner it goes back
  if (p.food < (kind === 'bed' ? 0.5 : 0.3)) w.hungry = true; else if (p.food > 0.7) w.hungry = false;
  if (w.careless) return kind === 'duel' ? w.to(p.foe?.x ?? p.x, p.foe?.z ?? p.z) : hunt(w);
  if (story.bed) { w.press('extra'); return STILL; }
  if (w.cooling && home && w.away(home) < 40) return down(w, home);
  if (w.hungry || kind === 'eat') return hunt(w);
  if (kind === 'duel') { if (p.den) return out(w); return p.foe ? w.to(p.foe.x, p.foe.z) : STILL; }
  const b = hole(w);
  const m = story.mark();
  if (kind === 'eggs') { if (p.den && p.down > p.den.long - 1.2) { w.press('extra'); return STILL; } return b ? down(w, b, b.long - 0.9) : m ? w.to(m.x, m.z) : STILL; } // eslint-disable-line no-nested-ternary
  if (kind === 'refuge' && p.den && m) return out(w);
  if (kind === 'refuge' && m && !p.den) { const near = [...p.known.values()].find((q) => Math.hypot(q.x - m.x, q.z - m.z) < 1); return near && w.away(near) < 5 ? down(w, near, 3) : w.to(m.x, m.z); }
  if (['bed', 'refuge'].includes(kind)) return b ? down(w, b, kind === 'refuge' ? 3 : 2.4) : m ? w.to(m.x, m.z) : STILL; // eslint-disable-line no-nested-ternary
  return STILL;
};
