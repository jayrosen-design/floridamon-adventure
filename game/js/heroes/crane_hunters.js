// Who comes for the young of a sandhill crane: on foot, out of the water or out of the air. Each lets itself be seen in time, goes for a colt it can see, and loses its nerve before open wings.
import { SPECIES } from '../species.js';
import { around, clamp, damp, turnTo } from '../util.js';
import { flat, lose, nearest, played, way } from './crane_family.js';

/** creep, rush: m/s. nerve: how long it holds out. grown: it takes grown cranes as well. */
const WAYS = {
  bobcat: { creep: 1.25, rush: 6, nerve: 1, grown: true },
  raccoon: { creep: 1.05, rush: 3.4, nerve: 0.7 },
  american_alligator: { creep: 0.8, rush: 3.2, nerve: 1.1, grown: true, wet: true },
  bald_eagle: { rush: 13, nerve: 1, air: true },
  red_tailed_hawk: { rush: 12, nerve: 0.7, air: true },
  great_horned_owl: { rush: 10, nerve: 0.8, air: true, night: true },
};
const HIGH = { bald_eagle: 'bald_eagle', red_tailed_hawk: 'red_tailed_hawk_flying', great_horned_owl: 'great_horned_owl_flying' };
const LOW = -0.4; // water deep enough for an alligator to lie in
export const comes = (place) => (place === 'paynes' ? ['bobcat', 'raccoon', 'american_alligator', 'bald_eagle'] : ['bobcat', 'raccoon', 'red_tailed_hawk']);
const all = (place) => [...comes(place), 'great_horned_owl']; // the owl lives nowhere in the game by itself
export const bodies = (place) => all(place).map((id) => HIGH[id] ?? id);
const flies = (c) => Boolean(WAYS[c.s.id]?.air);

const mood = (c, name) => Object.assign(c, { mood: name, since: 0 });
const seen = (f) => f.colts.filter((k) => !k.down);
/** Whom it goes for: the nearest colt it can see, or, when there are none left, one of the parents. */
const aim = (f, c) => nearest(seen(f), c) ?? (!f.colts.length && WAYS[c.s.id].grown && !f.p.air ? f.p : null);
/** You with open wings, if you are close enough to matter. */
const guard = (f, c, far) => (f.p.brave && flat(f.p, c) < far ? f.p : null);

function alarm(f, c) { if (f.raid?.seen || f.raid?.c !== c) return; f.raid.seen = true; f.p.on('warn', c); }

/** It has had enough. */
function flee(f, c, why) {
  if (c.mood === 'leave') return;
  mood(c, 'leave');
  Object.assign(c, { prey: null, state: 'flee' });
  c.goal = WAYS[c.s.id].wet ? f.p.life.land.find(f.p.life.rnd, c.x, c.z, 2, 30, (h) => h < LOW - 0.2, 80) : null; // back into the water, or just away
  if (f.raid?.c === c) { if (f.raid.seen && !c.took) f.safe = true; f.raid = null; } // the colts are still there
  f.wait = f.p.life.rnd.range(52, 85) / f.p.life.hunt.level.often;
  if (why) f.p.on(why, c);
}

function take(f, c, prey) {
  if (prey === f.p) { if (f.p.grace <= 0) f.p.wound(c); mood(c, 'face'); Object.assign(c, { back: 0.7, calm: 0 }); return; } // and again, until it stands or flies
  c.took = true;
  lose(f, prey, c);
  flee(f, c);
}

function off(life, c) { const i = life.all.indexOf(c); if (i >= 0) life.all.splice(i, 1); }

// ---- on foot and in the water ----
function walk(life, c, dt, speed, fast) {
  life.walk(c, dt, speed);
  life.land.clearOf(c, 0.12 * c.size);
  const swims = life.swims(c);
  c.y = damp(c.y, life.level(c), swims ? 3 : 14, dt);
  if (swims) { c.pitch = damp(c.pitch, 0, 5, dt); c.roll = damp(c.roll, 0, 5, dt); } else life.lean(c, dt);
  life.step(c, dt, fast);
}
/** Stands and looks at somebody. */
function face(life, c, dt, at) { c.goal = null; c.yaw = turnTo(c.yaw, way(c, at), 3.5 * dt); walk(life, c, dt, 0, false); }

const RAID = {
  think: () => true,
  step(life, c, dt) {
    const { f } = c;
    const { p, mate } = f;
    const how = WAYS[c.s.id];
    const fast = life.hunt.level.fast;
    c.since += dt;
    if (c.mood !== 'leave' && (!played(f) || !p.alive)) flee(f, c); // you are somebody else now
    const target = aim(f, c);
    const near = flat(c, p);
    if (c.mood !== 'leave') c.state = f.raid?.seen ? 'hunt' : 'go'; // the sign of danger only shows when somebody has seen it
    if (!f.raid?.seen && f.raid?.c === c && (near < 19 || flat(c, mate) < 17 || c.since > 14)) alarm(f, c);
    const say = {
      creep() {
        if (guard(f, c, 6.5)) { mood(c, 'face'); return; }
        if (!target) { mood(c, 'search'); return; }
        c.goal = { x: target.x, z: target.z };
        walk(life, c, dt, how.creep * fast, false);
        if (flat(c, target) < 6.5) { mood(c, 'set'); p.on('set', c); } else if (c.since > 45) flee(f, c, 'quiet');
      },
      set() { // it gathers itself: the last moment to do something
        if (guard(f, c, 6.5)) { mood(c, 'face'); return; }
        face(life, c, dt, target ?? p);
        if (c.since > 1.7) { mood(c, target ? 'rush' : 'search'); if (target) p.on('rush', c); }
      },
      rush() {
        const by = guard(f, c, 3.4) ?? (mate.brave && c.turned < 1 && flat(mate, c) < 1.7 ? mate : null);
        if (by) { if (by === mate) c.turned += 1; mood(c, 'face'); return; }
        if (!target) { mood(c, 'search'); return; }
        c.goal = { x: target.x, z: target.z };
        walk(life, c, dt, how.rush * fast, true);
        if (flat(c, target) < 0.35 + c.s.reach * 0.35) take(f, c, target); else if (c.since > 4) mood(c, 'creep');
      },
      face() { // wings, hissing, a long bill: that costs nerve
        const by = guard(f, c, 7.5) ?? mate;
        const d = flat(by, c);
        c.nerve -= dt * (by === p ? 0.34 + 0.16 * clamp(p.v) : 0) + dt * (mate.brave && flat(mate, c) < 5 ? 0.05 : 0);
        if (c.nerve <= 0) { flee(f, c, 'drove'); return; }
        c.back = Math.max(0, (c.back ?? 0) - dt);
        if (d < 2.3 || c.back > 0) { const a = way(by, c); const q = { x: c.x + Math.sin(a) * dt * (c.back > 0 ? 3.4 : 0.9), z: c.z + Math.cos(a) * dt * (c.back > 0 ? 3.4 : 0.9) }; const h = life.land.height(q.x, q.z); if (h > c.s.zone[0] && h < c.s.zone[1]) Object.assign(c, q, { h }); }
        face(life, c, dt, by);
        c.calm = by === p ? 0 : (c.calm ?? 0) + dt;
        if (how.grown && near < 1 && !p.brave && !p.air && p.grace <= 0 && !c.bit) { c.bit = true; p.wound(c); } // somebody walks right up to it with closed wings
        if (c.calm > 2.6) { c.calm = 0; mood(c, target ? 'rush' : 'search'); if (target) p.on('rush', c); }
      },
      search() { // the young lie flat: it follows its nose
        if (guard(f, c, 6.5)) { mood(c, 'face'); return; }
        if (target && c.since > 1) { mood(c, 'creep'); return; }
        const at = nearest(f.colts, c) ?? p;
        const far = flat(at, c) > 7; // it trots up to where it saw them
        if (!far) c.nose = (c.nose ?? 0) + dt;
        c.sniff = (c.sniff ?? 0) - dt;
        if (!c.goal && c.sniff <= 0) { const r = Math.max(0.3, 4.5 - (c.nose ?? 0) * 0.42); c.goal = { x: at.x + life.rnd.range(-r, r), z: at.z + life.rnd.range(-r, r) }; c.sniff = 1.2; } // closer and closer
        const found = f.colts.find((k) => k.down && flat(k, c) < 0.75);
        if (found && c.nose > 3) { take(f, c, found); return; }
        if (c.goal && flat(c, c.goal) < 0.5) c.goal = null;
        walk(life, c, dt, how.creep * (far ? 1.7 : 0.8) * fast, far);
        if (c.nose > 16 || c.since > 45) flee(f, c, 'gone');
      },
      leave() {
        c.state = 'flee';
        if (!c.goal || (!how.wet && c.since % 3 < dt)) { const a = way(p, c); c.goal = { x: c.x + Math.sin(a) * 40, z: c.z + Math.cos(a) * 40 }; }
        walk(life, c, dt, how.wet ? c.s.run * 0.7 : c.s.run * 0.62, true);
        if (how.wet && life.swims(c)) c.under = true;
        if (near > 42 || c.since > 16 || (c.under && c.since > 6)) off(life, c);
      },
    };
    say[c.mood]();
  },
};

// ---- out of the air ----
const SWOOP = {
  think: () => true,
  step(life, c, dt) {
    const { f } = c;
    const { p, mate } = f;
    const how = WAYS[c.s.id];
    const fast = life.hunt.level.fast;
    c.since += dt;
    if (c.mood !== 'leave' && (!played(f) || !p.alive)) flee(f, c);
    if (c.mood !== 'leave' && c.since > 1.2) alarm(f, c);
    const target = aim(f, c);
    const mid = nearest(f.colts, c) ?? p;
    const to = { x: 0, y: 0, z: 0 };
    let speed = 8.5;
    if (c.mood === 'circle') {
      const a = way(mid, c) + 0.55;
      Object.assign(to, { x: mid.x + Math.sin(a) * 13, y: Math.max(mid.h, 0) + 13, z: mid.z + Math.cos(a) * 13 });
      if (c.since > c.waits) { if (target) { mood(c, 'dive'); p.on('rush', c); } else if (c.since > c.waits + 7) { flee(f, c, 'gone'); } }
    } else if (c.mood === 'dive') {
      if (!target) { mood(c, 'circle'); c.waits = 5; return; } // they lie flat: it has lost them
      speed = how.rush * fast;
      Object.assign(to, { x: target.x, y: target.y + 0.25, z: target.z });
      const by = [p, mate].find((q) => q.brave && !q.air && flat(q, target) < (q === p ? 3.2 : 1.1));
      const d = Math.hypot(c.x - target.x, c.y - to.y, c.z - target.z);
      if (by && d < 3) { c.nerve -= by === p ? 0.55 : 0.3; if (c.nerve <= 0) flee(f, c, 'drove'); else { mood(c, 'circle'); c.waits = 4.5; p.on('shied', c); } return; }
      if (d < 0.7) { take(f, c, target); return; }
      if (c.since > 7) { mood(c, 'circle'); c.waits = 4; }
    } else {
      const a = way(p, c);
      Object.assign(to, { x: c.x + Math.sin(a) * 30, y: 24, z: c.z + Math.cos(a) * 30 });
      if (flat(c, p) > 60 || c.since > 14) { off(life, c); return; }
    }
    // a big bird on the wing
    const before = c.yaw;
    const far = Math.max(flat(c, to), 0.5);
    c.yaw = turnTo(c.yaw, way(c, to), (c.mood === 'dive' ? 3.4 : 1.5) * dt);
    c.v = damp(c.v, speed, 1.8, dt);
    c.vy = damp(c.vy, clamp((to.y - c.y) * Math.max(0.6, c.v / far), -9, 4.5), 3.5, dt);
    c.x += Math.sin(c.yaw) * c.v * dt; c.z += Math.cos(c.yaw) * c.v * dt;
    c.h = life.land.height(c.x, c.z);
    c.y = Math.max(Math.max(c.h, 0) + 0.35, c.y + c.vy * dt);
    c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.6, -0.8, 0.8), 4, dt);
    c.pitch = damp(c.pitch, clamp(-c.vy * 0.1, -0.4, 0.7), 4, dt);
    life.play(c, c.vy < -1.5 || c.mood === 'circle' ? 'idle' : 'move');
    life.advance(c, dt / (life.herd.kinds[c.s.wings ?? c.s.id]?.head.clips[c.clip]?.seconds ?? 1));
  },
};

// ---- when, and who ----
/** Who could come now: by the hour, and an alligator only near deep water. */
function choice(f, id) {
  const { p, p: { life } } = f;
  const how = WAYS[id];
  const { hour } = life;
  if (how.night) return hour > 19.7 || hour < 6;
  if (how.air) return hour > 8 && hour < 19 && f.colts.length > 0;
  if (!f.colts.length && !how.grown) return false;
  if (how.wet) return Boolean(life.land.find(life.rnd, p.x, p.z, 5, 17, (h) => h < LOW, 60));
  return true;
}

export function send(f, only = null) {
  const { p, p: { life } } = f;
  const list = all(life.place.id).filter((id) => (!only || id === only) && choice(f, id) && id !== f.before);
  if (!list.length) { f.before = null; f.wait = 12; return null; }
  const id = life.rnd.pick(list);
  const how = WAYS[id];
  let at;
  if (how.air) { const a = life.rnd() * 6.28; at = { x: p.x + Math.sin(a) * 45, z: p.z + Math.cos(a) * 45 }; } else {
    const fits = how.wet ? (h) => h < LOW : (h) => h > SPECIES[id].zone[0] + 0.02 && h < 3;
    const [from, to] = how.wet ? [8, 17] : [24, 31];
    at = life.land.find(life.rnd, p.x, p.z, from, to, (h, x, z) => fits(h) && life.hunt.unseen(p, x, z), 60) ?? life.land.find(life.rnd, p.x, p.z, from, to, fits, 60);
  }
  if (!at) { f.wait = 10; return null; }
  const s = { ...(SPECIES[id] ?? SPECIES.osprey), id, wings: how.air ? HIGH[id] : undefined, kind: 'walk', way: how.air ? SWOOP : RAID };
  if (how.air) s.zone = [-9, 99];
  const c = life.add(s, at.x, at.z, { keep: true, kin: p, air: Boolean(how.air), f, prey: p, hunts: 'raid', state: 'hunt', mood: how.air ? 'circle' : 'creep', since: 0, turned: 0, nerve: how.nerve, waits: 6.5 });
  if (how.air) Object.assign(c, { y: 18, yaw: way(c, p), v: 8, vy: 0 });
  f.raid = { c, seen: false };
  f.before = id;
  return c;
}

/** Your feet have hit it, or nearly. */
export function kicked(f) {
  const c = f.raid?.c;
  if (!c) return false;
  const { p } = f;
  const d = flat(p, c);
  if (Math.abs(around(p.yaw, way(p, c))) > 1.2 || (flies(c) ? d > 4 || c.y - p.y > 3.2 : d > 2.7)) return false;
  c.nerve -= 0.55;
  if (c.nerve <= 0) flee(f, c, 'drove'); else if (flies(c)) { mood(c, 'circle'); c.waits = 4.5; } else { mood(c, 'face'); c.back = 0.45; }
  return true;
}
