// How a free-tailed bat moves: long narrow wings that must keep going, a dive with folded wings, a sip in passing, a hold between two boards, and a crawl when it has come down on the ground.
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import { outside } from '../ways/bat.js';
import { listen } from './bat_ears.js';
import { aside, flat, gap, house, places, river, topOf, under, WIND } from './bat_night.js';

const [CRUISE, HUNT, DIVE, TOP] = [8.6, 5.2, 19, 44]; // m/s, and how high it climbs (m)
export const REACH = 2.5; // from here wings and tail can get an insect
const UP = 1.9; // how far it climbs up a trunk or a post before it lets go (m)

/** Leaves the boards, or the bark: it falls, and the wings open in the fall. */
export function letGo(p) { Object.assign(p, { perch: null, air: true, down: 0, state: 'free', v: 2.4, vy: -2.6, high: 3.4, t: 0 }); p.on('flap'); }

/** Down on the ground: wings folded. */
function fallen(p) { Object.assign(p, { air: false, perch: null, state: 'free', v: 0, vy: 0, y: p.h, down: 0.01, beats: 0, grace: Math.max(p.grace, 2.5) }); p.on('down'); }

/** Head down between the boards: it stretches, waits, sleeps. */
function hang(p, dt, push, input) {
  const { life, perch: q } = p;
  p.grip = Math.max(0, p.grip - dt);
  if (p.climb > 0) p.climb = Math.max(0, p.climb - dt * 0.75);
  Object.assign(p, { x: damp(p.x, q.x, 8, dt), y: damp(p.y, q.y - p.climb * 0.3, 8, dt), z: damp(p.z, q.z, 8, dt), yaw: turnTo(p.yaw, q.yaw, 5 * dt), v: 0, vy: 0, swerve: 0, pitch: damp(p.pitch, 0, 8, dt), roll: damp(p.roll, 0, 8, dt) });
  if (p.state === 'sleep') life.play(p, 'sleep'); else if (p.climb > 0) life.play(p, 'squeeze'); else if (p.clip === 'wake' && p.phase < 0.99) life.play(p, 'wake'); else life.play(p, 'idle');
  life.advance(p, dt / life.length(p, p.clip));
  if (p.grip > 0 || p.state !== 'free') return;
  if (push > 0.35 || input.took('second')) letGo(p);
}

/** On the ground it crawls on its wrists. It needs something to climb, or a few hard beats that cost much strength. */
function crawl(p, dt, way, push) {
  const { life, land } = p;
  p.down += dt;
  if (p.up > 0) { // up the bark
    p.up += dt * 1.5;
    p.y = p.h + p.up;
    Object.assign(p, { v: 0, pitch: damp(p.pitch, -1.45, 8, dt) });
    life.play(p, 'crawl');
    life.advance(p, dt / life.length(p, 'crawl'));
    if (p.up > UP) { p.yaw += Math.PI; p.pitch = 0; p.up = 0; letGo(p); }
    return;
  }
  p.beats = Math.max(0, p.beats - dt * 0.55);
  if (way !== null) p.yaw = turnTo(p.yaw, way, 3 * dt);
  p.v = damp(p.v, push * 0.55, 6, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.look2 = (p.look2 ?? 0) - dt;
  if (p.look2 <= 0) { p.look2 = 0.2; const at = { x: p.x + Math.sin(p.yaw) * 0.12, z: p.z + Math.cos(p.yaw) * 0.12 }; p.bark = land.clearOf(at, 0.16); }
  land.clearOf(p, 0.06);
  p.h = land.height(p.x, p.z);
  if (p.h < -0.02) { p.y = damp(p.y, 0, 6, dt); p.v *= 0.98; } else p.y = p.h; // it can swim a little, with its wings
  Object.assign(p, { swerve: 0, pitch: damp(p.pitch, 0, 8, dt), roll: damp(p.roll, 0, 8, dt) });
  life.play(p, p.beats > 0.2 ? 'move' : 'crawl');
  life.advance(p, p.beats > 0.2 ? dt * 5 : (dt * Math.max(p.v, 0.02)) / 0.26);
}

/** Three quick beats against the ground lift it off, if it has the strength. */
export function beat(p) {
  if (p.bark) { p.up = 0.01; p.on('climb'); return; }
  p.beats += 1;
  p.rest = Math.max(0, p.rest - 0.05);
  p.on('flap');
  if (p.beats < 2.4) return;
  letGo(p);
  Object.assign(p, { vy: 3.4, v: 3 });
}

/** Wings and tail close round an insect. */
function scoop(p, dt) {
  const { prey: f, life } = p;
  const d = gap(p, f);
  const soon = Math.min(0.25, d / 9);
  const lead = [['x', 'vx'], ['y', 'vy'], ['z', 'vz']].map(([a, v]) => f[a] + (f[v] ?? 0) * soon - p[a]);
  const long = Math.hypot(...lead) || 1;
  const v = 10.5;
  const k = Math.min(1, (v * dt) / long);
  p.x += lead[0] * k; p.y += lead[1] * k; p.z += lead[2] * k;
  p.yaw = turnTo(p.yaw, Math.atan2(lead[0], lead[2]), 12 * dt);
  Object.assign(p, { v: 6.5, vy: clamp((lead[1] / long) * 6, -5, 5), swerve: 1.5, pitch: damp(p.pitch, clamp((-lead[1] / long) * 0.8, -0.9, 0.9), 12, dt) });
  if (!f.alive || p.t > 0.42) { p.state = 'free'; if (f.alive) p.on('miss', f); return; }
  if (d > 0.16) return;
  p.state = 'free';
  const { s } = f;
  p.food = Math.min(1, p.food + (f.swarm ? 0.03 : s.feed * (f.bug ? 1 : 1.2)));
  if (f.swarm) life.swarms.eat(f); else if (f.bug) f.alive = false; else life.eaten(f, p);
  p.chew = 0.5;
  p.prize = { s, high: Boolean(f.high) || p.y - Math.max(p.h, 0) > WIND - 4, fell: f.fall > 0 };
  if (p.prize.high) p.windy += 1;
  p.on('eat', p.prize);
}

/** Always on: the wings carry it only while it moves. */
export function fly(p, dt, way, push, input) {
  const { life, land } = p;
  river(p);
  if (p.hearts < p.had && p.alive) p.stun = 1.6; // struck: it tumbles
  p.had = p.hearts;
  listen(p, dt);
  p.chew = Math.max(0, p.chew - dt);
  if (p.fresh) { p.fresh = false; if (p.air && !p.perch) { const h = under(p) ?? (house(p) && flat(house(p), p) < 5 && p.y < land.height(p.x, p.z) + 6 ? house(p) : null); if (h && p.v < 1.2) Object.assign(p, { perch: places(p, h)[0], air: false, climb: 0 }); } } // taken over while it slept
  if (p.perch) { p.h = land.height(p.x, p.z); hang(p, dt, push, input); return; }
  p.h = land.height(p.x, p.z);
  if (!p.air) { crawl(p, dt, way, push); return; }
  if (p.stun > 0) {
    p.stun -= dt;
    p.vy = Math.max(p.vy - 9.8 * dt, -7);
    p.y += p.vy * dt;
    p.roll += dt * 9;
    life.play(p, 'move');
    life.advance(p, dt * 3);
    if (p.y <= Math.max(p.h, 0) + 0.05) { p.stun = 0; p.roll = 0; fallen(p); } else if (p.stun <= 0) { p.roll = 0; if (p.y - Math.max(p.h, 0) < 1.4) p.stun = 0.4; } // near the ground there is no room to catch itself
    return;
  }
  if (p.state === 'scoop') { scoop(p, dt); land.clearOf(p, 0.1); life.play(p, 'scoop'); life.advance(p, dt / life.length(p, 'scoop')); return; }

  const h = under(p);
  p.nook = h && life.hour !== undefined ? places(p, h, { x: p.x + Math.sin(p.yaw) * 1.2, z: p.z + Math.cos(p.yaw) * 1.2 })[0] : null;
  if (p.state === 'land') { // turns over and hooks its feet into the wood
    const q = p.perch0;
    Object.assign(p, { x: damp(p.x, q.x, 7, dt), y: damp(p.y, q.y - 0.32, 7, dt), z: damp(p.z, q.z, 7, dt), yaw: turnTo(p.yaw, q.yaw, 9 * dt), v: 0.8, vy: 0, roll: damp(p.roll, 0, 7, dt) });
    life.play(p, 'move');
    life.advance(p, dt * 5);
    if (p.t > 0.55) { Object.assign(p, { perch: q, air: false, state: 'free', climb: 1, grip: 1.2 }); life.play(p, 'squeeze', 0, true); p.on('hold'); }
    return;
  }

  const f = p.last;
  const floor = Math.max(p.h, 0);
  const tall = p.y - floor;
  const weak = (1 - 0.35 * p.rain) * (p.rest < 0.06 ? 0.7 : 1) * (p.food <= 0 ? 0.8 : 1);
  // it closes in by itself on what it hears, unless the stick says something else
  let to = way;
  const off = f ? around(p.yaw, Math.atan2(f.x - p.x, f.z - p.z)) : 0;
  if (f && Math.abs(off) < 1.1 && (way === null || Math.abs(around(way, Math.atan2(f.x - p.x, f.z - p.z))) < 0.75)) to = p.yaw + off;
  const rides = !f && way === null && p.flow?.in; // the river carries it along
  if (rides) to = Math.atan2(p.flow.x - p.x, p.flow.z - p.z);
  p.stoop = p.stoop && (input.held.second || p.stoopFor > 0) && tall > 1.7 && !(f && f.y > p.y - 0.4);
  p.stoopFor = Math.max(0, p.stoopFor - dt);
  const homes = house(p) && flat(house(p), p) < 34; // round its house it comes down by itself
  const climbs = input.held.second && !p.stoop && p.lifts && p.rest > 0.04 && tall < TOP;
  if (!input.held.second) p.lifts = false;
  const near = f ? smooth(9, 2.5, gap(p, f)) : 0;
  let speed = lerp(CRUISE * (0.8 + 0.25 * push), HUNT, near) * weak;
  if (rides || (p.flow?.in && push > 0)) speed = 10.6;
  if (h) speed = Math.min(speed, 3.6);
  if (p.sip > 0) speed = Math.min(speed, 7);
  if (p.stoop) speed = DIVE;
  p.v = damp(p.v, speed, p.stoop ? 1.6 : 1.9, dt);
  const before = p.yaw;
  if (to !== null) p.yaw = turnTo(p.yaw, to, (p.stoop ? 1.5 : lerp(2.5, 4.2, Math.max(near, h ? 1 : 0))) * dt * (way === null ? 1 : 0.35 + 0.65 * push));
  const spin = around(before, p.yaw) / Math.max(dt, 0.001);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (tall < 9) land.clearOf(p, 0.14);
  const [ox, oz] = [p.x, p.z];
  outside(p, life.place.houses, land);
  if (Math.hypot(p.x - ox, p.z - oz) > 0.01) p.v = Math.min(p.v, 4); // brakes before a wall
  p.swerve = p.stoop ? 3 : damp(p.swerve, Math.abs(spin) * 0.45, 5, dt);

  // height: over leaves, water and roofs by itself, level with its prey, as high as it was led
  const [sx, sz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const top = (d) => topOf(life, p.x + sx * d, p.z + sz * d);
  const low = Math.max(topOf(life, p.x, p.z), h ? 0 : Math.max(top(p.v * 0.5), top(p.v * 1.1) - 1.5, top(p.v * 1.9) - 4));
  if (climbs) p.high = Math.min(TOP, Math.max(p.high, p.y - low) + 6.5 * dt); else if (p.high > 3.4 && (p.high < 15 || homes)) p.high -= dt * (homes ? 4 : 0.8);
  let wish = low + p.high;
  if (rides || (p.flow?.d < 45 && p.rode < 6 && !f && !p.sips)) wish = Math.max(p.flow.high, low + 1); // until it has joined the others it rises to them by itself
  if (p.nook) wish = p.nook.y - 0.55; else if (h) wish = Math.min(wish, p.y);
  if (f) wish = clamp(f.y, floor + 0.25, TOP + 8);
  if (p.sip > 0) wish = 0.05;
  let rise = clamp((wish - p.y) * 2.6, -3.4, 5.6) * weak;
  if (p.stoop) rise = -DIVE * 0.8;
  p.vy = damp(p.vy, rise, p.stoop ? 3.2 : 4.5, dt);
  const pull = p.stoop && tall < 6 ? smooth(1.4, 6, tall) : 1; // opens its wings in time
  p.y = Math.max(floor + 0.04, p.y + p.vy * pull * dt);
  if (p.sip > 0) sip(p, dt);
  p.rest = Math.max(0, p.rest - (climbs ? 0.011 : 0) * dt);
  p.pitch = damp(p.pitch, clamp(-p.vy * (p.stoop ? 0.085 : 0.075), -0.55, 1.25), 7, dt);
  p.roll = damp(p.roll, clamp(-spin * 0.32, -1.15, 1.15), 7, dt);
  if (!(p.clip === 'scoop' && p.phase < 0.95)) life.play(p, p.sip > 0 ? 'drink' : p.stoop ? 'dive' : p.vy < -1.2 || (!climbs && !f && Math.sin(life.time * 0.7) > 0.72) ? 'glide' : 'move'); // eslint-disable-line no-nested-ternary
  life.advance(p, (dt / life.length(p, p.clip)) * (p.clip === 'move' ? 0.55 + 0.05 * p.v + (climbs ? 0.25 : 0) : 1));
}

/** Low over the lake it opens its mouth and dips its chin in. */
function sip(p, dt) {
  p.sip -= dt;
  const wet = p.h < -0.06 && p.life.leafAt(p.x, p.z) < 0.25;
  if (!wet && p.y < 0.3) { p.sip = 0; return; }
  if (p.y < 0.11 && !p.sipped) { p.sipped = true; p.sips += 1; p.rest = Math.min(1, p.rest + 0.12); p.sip = Math.min(p.sip, 0.35); p.on('sip'); }
}

/** Is there open water here, and far enough ahead for a sip? */
export const open = (p) => [0, 3, 6, 9].every((d) => { const [x, z] = [p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d]; return p.land.height(x, z) < -0.12 && p.life.leafAt(x, z) < 0.2 && p.life.land.vegAt(x, z) < 1; });

/** What it goes for: loud enough to be heard, ahead, and the same one as before unless another is much better. */
export function hear(p) {
  const { life } = p;
  if (p.last) p.last.glow = 0;
  const was = p.last;
  p.last = null;
  p.hot = false;
  if (!p.air || p.stun > 0 || under(p) || p.sip > 0 || p.lifts) return; // on its way up it minds nothing else
  let best = 24;
  const weigh = (f, more) => {
    const d = gap(p, f);
    if (d > 17 || !f.alive) return;
    const a = aside(p, f);
    const k = d + a * 5 + more - (f === was ? 5 : 0);
    if (k < best && (a < 1.15 || (f === was && d < 2)) && f.y - p.y < 7) { best = k; p.last = f; }
  };
  p.bugs.forEach((b) => { if (b.lit > 0.04 && !(b.fall > 0 && b !== was)) weigh(b, 0); });
  life.all.forEach((c) => { if (c.s.kind === 'flit' && p.can(c)) weigh(c, 1); });
  if (!p.last) life.swarms?.all.forEach((w) => { if (w.age > 0.5 && flat(w, p) < 9) w.flies.forEach((f) => weigh(f, 6)); });
  const f = p.last;
  if (!f) return;
  const d = gap(p, f);
  p.hot = d < REACH && p.state === 'free';
  f.glow = p.hot ? 1 : 0.35;
  // a moth with ears hears the feeding buzz, folds its wings and drops
  if (f.ears && !f.fall && d < f.ears) { f.fall = 0.01; p.on('drops', f); }
}
