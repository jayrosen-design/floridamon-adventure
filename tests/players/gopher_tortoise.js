// Grazes near its burrow, goes down when it is hot, meets its guests, lays its eggs before the door and sleeps at home. A careless one (w.careless) stays out in the midday sun.
import { STILL } from './common.js';

const near = (w, list) => list.filter(w.life.full).sort((a, b) => w.away(a) - w.away(b))[0];

/** From plant to plant. */
function graze(w) {
  const { p } = w;
  if (p.den) return out(w); // eslint-disable-line no-use-before-define
  if (p.target?.glow === 1) { w.press('main'); return STILL; }
  // not over its own door
  const hidden = (f) => { const b = p.hole; if (!b) return false; const [s] = b.from(p); const [t, side] = b.from(f); return s < 0 && t > -0.2 && Math.abs(side) < t * 0.8 + 0.8; };
  const f = near(w, p.around.filter((q) => !hidden(q))) ?? p.hero.goals.eat.mark({ player: p, life: w.life, idle: 99 }); // where it would be shown
  if (f && hidden(f)) { const at = p.hole.at(0.4, (Math.sign(p.hole.from(p)[1]) || 1) * 1.3); return w.to(at.x, at.z); } // round it
  return f ? w.to(f.x, f.z, w.away(f) < 0.4 ? 0.6 : 1) : { x: 0.3, y: 1 };
}

const out = ({ p, to }) => { const at = p.den.at(-3); return to(at.x, at.z); };
/** To the lane before the hole, then in, and down to a spot. */
function home(w, b = w.p.home, deep = 2.2) {
  const { p } = w;
  if (p.den) { if (p.den !== b) return out(w); if (Math.abs(p.down - deep) < 0.15) return STILL; const at = b.at(p.down < deep ? 9 : -9); return w.to(at.x, at.z, 0.8); }
  const [s, side] = b.from(p);
  const at = s < 0.2 && Math.abs(side) < 0.17 ? b.at(0.5) : b.at(-1.2, s > -0.6 ? Math.sign(side) * 0.9 : 0);
  return w.to(at.x, at.z);
}

/** A hunter: into the hole if one is near, else into the shell until it has gone. On its back it rocks itself round. */
function danger(w) {
  const { p, life: { hunt: { by } } } = w;
  if (p.state === 'back') { if (w.n % 9 === 0) w.press('main'); return STILL; }
  const seen = !w.careless && by && ['stalk', 'set', 'rush'].includes(by.hunts);
  if (p.state === 'shell') { if (!seen) w.hold('second', false); return STILL; }
  if (!seen || p.den) return null;
  if (!p.homing && p.run <= 0) w.hold('second', false);
  if (p.hole || w.away(by) < 9) w.hold('second');
  return STILL;
}

export default (w) => {
  const { p, story } = w;
  const { kind } = story.goal;
  const { hot } = p.body;
  const flees = danger(w);
  if (flees) return flees;
  const { sand } = w.climate; // everybody says so when it gets too hot out there
  if (!w.careless) { if (hot > 0.45 || sand > 50 || w.people.threat) w.cooling = true; else if (hot < 0.08 && sand < 48 && !w.people.threat) w.cooling = false; }
  if (w.cooling && !(kind === 'dig' && p.site?.b)) { // half dug it is out of the sun already
    if (p.hole && !p.den && !p.homing && w.n % 20 === 0) w.press('second');
    return home(w, p.hole ?? p.home);
  }
  if (p.food < (kind === 'bed' ? 0.5 : 0.3)) w.hungry = true; else if (p.food > 0.7) w.hungry = false;
  if (w.hungry || w.careless) return graze(w);
  if (story.bed) { w.press('extra'); return STILL; }
  if (kind === 'eat') return graze(w);
  if (kind === 'refuge') return home(w);
  if (kind === 'court') return p.den ? out(w) : STILL;
  if (kind === 'guests') { const c = p.guests.find((g) => g.down > 0 && !p.met.has(g.s.id)); return home(w, p.home, c ? c.seat - 0.3 : 3.6); }
  if (kind === 'bed') return home(w);
  if (kind === 'eggs') { if (p.den) return out(w); const at = p.home.at(-0.95); if (w.away(at) < 0.3) { w.press('extra'); return STILL; } return w.to(at.x, at.z, w.away(at) < 0.6 ? 0.5 : 1); }
  if (kind === 'dig' && p.site) {
    const { b } = p.site;
    if (!b) { if (p.den) return out(w); if (w.away(p.site) < 0.3) { w.press('extra'); return STILL; } return w.to(p.site.x, p.site.z, w.away(p.site) < 0.6 ? 0.5 : 1); }
    if (p.den === b && p.down > b.long - 0.3) { w.press('main'); return STILL; }
    return home(w, b, b.long);
  }
  return STILL;
};
