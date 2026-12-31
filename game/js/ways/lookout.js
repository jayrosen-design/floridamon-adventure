// Jays and mockingbirds: one bird of the family always sits on the top of a bush and keeps watch while the others look for food on the ground. When it calls, all of them dive into the leaves and stay there until the danger has passed.
import { around, clamp, damp, turnTo } from '../util.js';

const WING = 6.5; // metres a second
const awake = ({ day: [from, to] }, hour) => hour >= from && hour <= to;
const bush = (k) => k.top > 1.2 && !k.float; // strong enough to carry a bird
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Off to a twig (with a height) or to a spot on the ground. */
function fly(life, c, goal) {
  if (!goal) return;
  if (!c.air) life.on('fly', c);
  Object.assign(c, { air: true, perch: null, goal, prey: null, state: 'fly', t: 12, v: Math.max(c.v, 1.5) });
}

/** Deep between the leaves of the nearest bush. */
function hide(life, c, from, near = c) {
  const list = life.tops(near.x, near.z, near === c ? 16 : 3.5, bush);
  const b = list.find((q) => !from || far(q, from) > 3) ?? list[0];
  if (b) fly(life, c, { x: b.x + life.rnd.range(-0.4, 0.4), y: b.h + clamp((b.y - b.h) * life.rnd.range(0.3, 0.6), 0.25, 1.6), z: b.z + life.rnd.range(-0.4, 0.4), deep: true });
}

/** The highest twig round the family. Now and then it is one further away, and so the family moves on. */
function high(life, home) {
  const list = life.tops(home.x, home.z, life.rnd() < 0.3 ? 40 : 15, bush).filter((q) => q.y < q.h + 9 && !life.all.some((p) => p.perch && far(p.perch, q) < 1)); // one bird to a twig
  const q = list.sort((a, b) => b.y - a.y)[Math.floor(life.rnd() * Math.min(3, list.length))];
  return q && { ...q, y: q.h + (q.y - q.h) * 0.88 }; // the highest leaf of all is too thin to carry a bird
}

/** From its twig the guard sees hunters long before the others do. A hawk that only circles is reported once and then left alone for a while. */
function spots(life, c) {
  const fears = life.fears[c.s.id];
  const calm = life.time < (c.lead?.alive ? c.lead : c).calm;
  return life.all.find((p) => fears?.has(p.s.id) && p.state !== 'sleep' && p.y > -1 && far(p, c) < (p.air ? 32 : 13) && (!calm || p.state === 'dive' || far(p, c) < 7));
}

/** A bird that is left alone joins the nearest family. */
function join(life, c) {
  if (life.all.includes(c.lead) || c.s.group < 2 || life.all.some((p) => p.lead === c)) return;
  const list = life.all.filter((p) => p !== c && p.s === c.s && !life.all.includes(p.lead) && far(p, c) < 60);
  c.lead = list.sort((a, b) => far(a, c) - far(b, c))[0] ?? null; // eslint-disable-line no-param-reassign
}

function think(life, c, player) {
  const { rnd, time } = life;
  join(life, c);
  const home = c.lead?.alive ? c.lead : c; // the family keeps its plans in one bird
  if (c.air) return true;
  const { roost } = home; // only the family of a jay that is played has its own place to sleep and goes there at dusk
  if (!awake(c.s, life.hour) || (roost && life.hour > 19.1)) { if (c.perch?.deep && (!roost || far(c, roost) < 6)) c.state = 'sleep'; else hide(life, c, null, roost); return true; }
  const from = life.scared(c, player) ?? (home.guard === c ? spots(life, c) : null);
  if (from && !(home.hidden > time)) { home.hidden = time + rnd.range(7, 13); home.calm = home.hidden + rnd.range(35, 70); life.on('call', c, from); }
  if (home.hidden > time) { if (!c.perch?.deep) hide(life, c, from); return true; }
  if (home.scold?.until > time) { // a snake near the nest is scolded from close by until it turns away
    const { foe } = home.scold;
    if (!c.perch || c.perch.deep || far(c, foe) > 7) { const q = rnd.pick(life.tops(foe.x, foe.z, 5, bush)); fly(life, c, q && { ...q, y: q.h + (q.y - q.h) * 0.88 }); return true; }
    c.look = Math.atan2(foe.x - c.x, foe.z - c.z);
    if (rnd() < 0.3) life.on('call', c, foe);
    return true;
  }
  if ((home.guard !== player && !life.all.includes(home.guard)) || home.watch < time) { // the watch changes
    const others = life.all.filter((p) => p.s === c.s && (p === home || p.lead === home) && p !== home.guard);
    home.guard = others.length ? rnd.pick(others) : null;
    home.watch = time + rnd.range(20, 45);
  }
  if (home.guard === c) {
    if (!c.perch || c.perch.deep) { const q = high(life, home); fly(life, c, q); return Boolean(q); }
    c.state = 'guard';
    if (rnd() < 0.12) c.look = c.yaw + rnd.range(-1.8, 1.8);
    if (rnd() < 0.02) life.on('call', c);
    return true;
  }
  const post = home.guard?.perch ?? home;
  if (c.perch || far(c, post) > 13) { fly(life, c, life.land.find(rnd, post.x, post.z, 0.8, 6, (h) => h >= c.s.zone[0] && h <= c.s.zone[1], 20)); return true; }
  return false; // on the ground it looks for food like any other animal
}

function step(life, c, dt) {
  if (!c.air && !c.perch) { life.bird(c, dt); return; }
  if (!c.air) {
    if (c.look !== undefined) c.yaw = turnTo(c.yaw, c.look, 5 * dt);
    c.v = 0;
    c.pitch = damp(c.pitch, 0, 8, dt);
    c.roll = damp(c.roll, 0, 8, dt);
    life.play(c, 'idle');
    life.advance(c, dt / life.length(c, 'idle'));
    return;
  }
  const g = c.goal;
  const y = g.y ?? Math.max(life.land.height(g.x, g.z), 0);
  const flat = far(c, g);
  const before = c.yaw;
  c.yaw = turnTo(c.yaw, Math.atan2(g.x - c.x, g.z - c.z), (flat < 3 ? 9 : 4) * dt);
  c.v = damp(c.v, clamp(flat * 1.8, 1.2, WING), 4, dt);
  c.x += Math.sin(c.yaw) * Math.min(c.v * dt, flat);
  c.z += Math.cos(c.yaw) * Math.min(c.v * dt, flat);
  c.h = life.land.height(c.x, c.z);
  const aim = y + Math.min(1.6, flat * 0.16); // low over the bushes and down to the twig
  c.vy = damp(c.vy, clamp((aim - c.y) * 3, -3.5, 3.5), 7, dt);
  c.y = Math.max(Math.max(c.h, 0) + 0.02, c.y + c.vy * dt);
  c.pitch = damp(c.pitch, clamp(-c.vy * 0.14, -0.5, 0.5) - (flat < 1.2 ? 0.5 : 0), 7, dt);
  c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.25, -0.8, 0.8), 6, dt);
  life.play(c, 'move');
  life.advance(c, dt / (life.herd.kinds[c.s.wings]?.head.clips.move.seconds ?? 0.2));
  if ((flat < 0.18 && Math.abs(y - c.y) < 0.2) || c.t <= 0) Object.assign(c, { x: g.x, z: g.z, y, h: life.land.height(g.x, g.z), air: false, perch: g.y === undefined ? null : g, goal: null, look: undefined, state: 'idle', t: life.rnd.range(0, 1.5), v: 0, vy: 0, clip: 'idle', mix: 0 });
}

/** After a visitor led it: from the air to a high twig. On the ground it simply goes on. */
function back(life, c) { if (c.air) fly(life, c, high(life, c) ?? { x: c.x, z: c.z }); }

export default { think, step, back };
