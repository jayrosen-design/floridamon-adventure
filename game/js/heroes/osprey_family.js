// The neighbours of an osprey: its nest with the mate and the young, the bald eagle that robs it, and the great horned owl of the night.
import { U } from '../light.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, smooth, turnTo } from '../util.js';

/** Where the nest stands in each place, what it stands on, and how high. post: the perch beside it. water: where fish are likely. young: how many are at home. */
export const HOMES = {
  mangrove: { id: 'osprey_nest_marker', x: 43, z: -58, high: 5.2, post: [0.92, 0.26, 0], water: [62, -84], young: 2 },
  keys: { id: 'osprey_nest_tree', x: 135, z: 125, high: 9.6, post: [1.44, 0.04, 0.5], water: [180, 178], young: 2 },
  spring: { id: 'osprey_nest_tree', x: -155, z: -70, high: 9.6, post: [1.44, 0.04, 0.5], water: [-172, -112], young: 2 },
  marsh: { id: 'osprey_nest_tree', x: 156, z: 44, high: 9.6, post: [1.44, 0.04, 0.5], water: [236, 60], young: 2 },
  canaveral: { id: 'osprey_nest_platform', x: -80, z: -12, high: 6.4, post: [0.95, 0.33, 0], water: [-112, -30], young: 3 },
  campus: { id: 'osprey_nest_platform', x: -108, z: -32, high: 6.4, post: [0.95, 0.33, 0], water: [-160, 15], young: 2 },
};

const NONE = new Set();
const mine = { think: () => true, step() {} };
/** Things that belong to the player's own story. They are drawn with the body named as wings, and carry the name of the osprey, so nobody meets a "nest" as an animal. */
const part = (wings, way = mine) => ({ ...SPECIES.osprey, kind: 'walk', wings, eats: NONE, way });

const seconds = (life, c, body = c.s.wings) => life.herd.kinds[body]?.head.clips[c.clip]?.seconds ?? 1;
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** A big bird on the wing: turns towards a spot, climbs or sinks to it, and leans into the turn. */
export function wing(life, c, to, speed, turn, dt) {
  const before = c.yaw;
  const far = near(c, to);
  c.yaw = turnTo(c.yaw, Math.atan2(to.x - c.x, to.z - c.z), turn * dt);
  c.v = damp(c.v, speed, 1.6, dt);
  c.vy = damp(c.vy, clamp((to.y - c.y) * Math.max(0.6, c.v / Math.max(far, 1)), -7, 4), 3, dt);
  c.x += Math.sin(c.yaw) * c.v * dt;
  c.z += Math.cos(c.yaw) * c.v * dt;
  c.h = life.land.height(c.x, c.z);
  c.y = Math.max(Math.max(c.h, 0) + 0.8, c.y + c.vy * dt);
  c.roll = damp(c.roll, clamp((-around(before, c.yaw) / Math.max(dt, 0.001)) * 0.6, -0.8, 0.8), 4, dt);
  c.pitch = damp(c.pitch, clamp(-c.vy * 0.1, -0.4, 0.5), 4, dt);
  life.play(c, c.vy < -1.5 ? 'idle' : 'move');
  life.advance(c, dt / seconds(life, c));
}

// ---- the mate and the young ----
const MATE = {
  think: () => true,
  step(life, c, dt, p) {
    const { post, y } = p.home;
    const at = { x: p.home.x + post[0], y: y + post[1], z: p.home.z + post[2] };
    if (c.chase) { // drives an eagle off
      c.chase.t -= dt;
      const e = c.chase.eagle;
      wing(life, c, c.chase.t > 0 ? e : at, c.chase.t > 0 ? 13 : 8.5, 2.6, dt);
      if (c.chase.t <= 0 && near(c, at) < 1.6 && Math.abs(c.y - at.y) < 2) Object.assign(c, { chase: null, air: false, v: 0, vy: 0, clip: 'idle', mix: 0 });
      return;
    }
    const k = 1 - Math.exp(-8 * dt);
    c.x += (at.x - c.x) * k; c.y += (at.y - c.y) * k; c.z += (at.z - c.z) * k;
    c.pitch = damp(c.pitch, 0, 6, dt); c.roll = damp(c.roll, 0, 6, dt);
    const night = life.hour > 20.3 || life.hour < 6;
    c.busy = (c.busy ?? 0) - dt;
    const home = near(c, p) < 60 && p.alive;
    if (c.busy <= 0) {
      c.busy = life.rnd.range(4, 9);
      if (night) life.play(c, 'doze'); else if (home && p.fish && !c.greeted) { c.greeted = true; c.busy = seconds(life, c, 'osprey'); life.play(c, 'call', 0, true); p.on('greet', c); } else if (life.rnd() < 0.3) { life.play(c, 'shake', 0, true); c.busy = 1.1; } else life.play(c, 'idle');
    } else if (c.once && c.phase > 0.99) life.play(c, 'idle');
    if (!p.fish) c.greeted = false;
    c.yaw = turnTo(c.yaw, home ? Math.atan2(p.x - c.x, p.z - c.z) : p.home.face, 1.4 * dt);
    life.advance(c, dt / seconds(life, c, 'osprey'));
  },
};

const YOUNG = {
  think: () => true,
  step(life, c, dt, p) {
    const night = life.hour > 20.3 || life.hour < 6;
    c.busy = (c.busy ?? c.seed * 0.05) - dt;
    if (c.meal > 0) { c.meal -= dt; life.play(c, 'eat'); } else if (p.fish && near(c, p) < 75 && p.alive) { // the food beg: they see the catch from far off
      life.play(c, 'beg');
      c.cry = (c.cry ?? life.rnd() * 2) - dt;
      if (c.cry <= 0) { c.cry = life.rnd.range(1.8, 3.4); p.on('beg', c); }
    } else if (c.busy <= 0 || c.clip === 'eat' || c.clip === 'beg') {
      c.busy = life.rnd.range(4, 10);
      const r = life.rnd();
      if (night || r < 0.2) life.play(c, 'doze'); else if (r < 0.35) { c.busy = 1.1; life.play(c, 'shake', 0, true); } else life.play(c, 'idle');
    } else if (c.once && c.phase > 0.99) life.play(c, 'idle');
    if (p.perch?.nest || (p.fish && near(c, p) < 75)) c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 2 * dt);
    life.advance(c, dt / seconds(life, c));
  },
};

/** Puts the nest and the family into the world, as soon as their bodies are loaded. */
export function settle(p) {
  const { life, home } = p;
  const { kinds } = life.herd;
  if (p.nest || !home || !kinds[home.id] || !kinds.osprey_young) return;
  const put = (s, x, y, z, more) => Object.assign(life.add(s, x, z, { keep: true, state: 'idle', tone: 1, size: 1, ...more }), { y });
  p.nest = put(part(home.id), home.x, 0, home.z, { air: true, yaw: 0 });
  p.young = Array.from({ length: home.young }, (_, i) => { const a = 0.9 + (i / home.young) * 6.283; return put(part('osprey_young', YOUNG), home.x + Math.sin(a) * 0.24, home.y, home.z + Math.cos(a) * 0.24, { air: true, yaw: home.face + (i - 0.5) * 0.7, size: 0.93 + i * 0.02 }); });
  p.mate = put({ ...SPECIES.osprey, kind: 'walk', way: MATE }, home.x + home.post[0], home.y + home.post[1], home.z + home.post[2], { yaw: home.face, size: 1.06 }); // the female is a little bigger
}

// ---- fish in the claws ----
/** Keeps a catch under the claws, head first. */
export function hold(c, by, drop = 0.15, ahead = -0.13) {
  const [s, k] = [Math.sin(by.yaw), Math.cos(by.yaw)];
  const low = drop + (c.wide ?? 0);
  const side = low * Math.sin(by.roll);
  c.x = by.x + s * (ahead - Math.sin(by.pitch) * low) + k * side;
  c.z = by.z + k * (ahead - Math.sin(by.pitch) * low) - s * side;
  c.y = by.y - low * Math.cos(by.pitch) * Math.cos(by.roll);
  c.yaw = by.yaw;
  c.pitch = by.pitch * 0.7;
  c.roll = by.roll;
}

/** A caught fish is taken out of the shoals: another one comes in for it, and it hangs in the claws. */
export function take(p, c, kg) {
  const { head } = p.life.herd.kinds[c.s.id];
  Object.assign(c, { s: { ...c.s, way: mine }, keep: true, state: 'held', glow: 0, goal: null, wide: (head.high - head.low) * c.size * 0.5 });
  p.life.play(c, 'move');
  p.fish = { c, kg, t: 0 };
}

const FALL = {
  think: () => true,
  step(life, c, dt) {
    if (c.taken) return;
    c.vy -= 9.8 * dt;
    c.y += c.vy * dt;
    c.x += Math.sin(c.yaw) * c.v * dt;
    c.z += Math.cos(c.yaw) * c.v * dt;
    c.pitch += dt * 2;
    c.h = life.land.height(c.x, c.z);
    if (c.y > Math.max(c.h, life.sea(c.x, c.z) - 0.1)) return;
    if (c.h < -0.3) { life.on('splash', c); Object.assign(c, { s: SPECIES[c.s.id], keep: false, state: 'idle', pitch: 0, t: 0 }); } else { c.y = c.h; c.v = 0; c.vy = 0; c.pitch = 0; c.dry = (c.dry ?? 0) + dt; if (c.dry > 8) { c.alive = false; life.all.splice(life.all.indexOf(c), 1); } } // in the water it swims away, on land something finds it
  },
};

/** Opens the claws. */
export function release(p) {
  const { c } = p.fish;
  Object.assign(c, { s: { ...c.s, way: FALL }, vy: p.vy, v: p.v * 0.8 });
  p.fish = null;
  return c;
}

// ---- the eagle ----
/** It comes for a fish that someone else has caught: faster than an osprey with a load, but wide in its turns. */
const ROB = {
  think: () => true,
  step(life, c, dt, p) {
    c.age += dt;
    c.past = Math.max(0, c.past - dt);
    if (c.state === 'hunt') {
      if (!p.fish || !p.alive) { c.state = c.loot?.alive ? 'take' : 'leave'; c.prey = null; return; }
      const far = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
      const straight = { x: c.x + Math.sin(c.yaw) * 20, y: c.y, z: c.z + Math.cos(c.yaw) * 20 };
      wing(life, c, c.past > 0 ? straight : { x: p.x, y: p.y + 0.4, z: p.z }, c.v0, 1.5, dt);
      if (far < 1.8 && c.past <= 0) {
        c.past = 1.9;
        if (p.swerve > 1.15 && c.tries > 0) { c.tries -= 1; p.on('dodge', c); if (c.tries <= 0) { c.state = 'leave'; p.on('gaveup', c); } } else { c.loot = release(p); c.loot.vy = -1; c.state = 'take'; c.prey = null; p.stolen = (p.stolen ?? 0) + 1; p.on('robbed', c); }
      }
      if (c.age > 30 && c.state === 'hunt') { c.state = 'leave'; p.on('gaveup', c); }
      if (near(p, p.home) < 7 && p.mate && c.state === 'hunt' && near(c, p.home) < 26) { c.state = 'leave'; Object.assign(p.mate, { air: true, chase: { eagle: c, t: 5 }, v: 6, vy: 2, clip: 'move', mix: 0 }); p.on('guarded', c); }
      if (c.state !== 'hunt') c.prey = null;
      return;
    }
    const { loot } = c;
    if (c.state === 'take') {
      if (!loot?.alive || !loot.keep || c.age > 45) { c.state = 'leave'; c.loot = null; return; } // it fell into the water and got away
      if (!loot.taken) {
        const [dx, dy, dz] = [loot.x - c.x, loot.y + 0.2 - c.y, loot.z - c.z];
        const d = Math.hypot(dx, dy, dz);
        const k = Math.min(1, (15 * dt) / Math.max(d, 0.01));
        c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 4 * dt);
        c.x += dx * k; c.y += dy * k; c.z += dz * k;
        c.pitch = damp(c.pitch, 0.7, 4, dt);
        life.play(c, 'idle');
        life.advance(c, dt / seconds(life, c, 'bald_eagle'));
        if (d < 0.6) { loot.taken = true; c.state = 'leave'; }
        return;
      }
    }
    // away with it, up and over the trees
    wing(life, c, { x: c.x + Math.sin(c.yaw) * 30, y: 30, z: c.z + Math.cos(c.yaw) * 30 }, 11, 1, dt);
    if (loot?.taken) hold(loot, c, 0.18, -0.1);
    if (near(c, p) > 130) { life.all.splice(life.all.indexOf(c), 1); if (loot?.taken) life.eaten(loot, c); c.alive = false; }
  },
};

export function eagle(p) {
  const { life } = p;
  if (!life.herd.kinds.bald_eagle) return;
  // it waits where the others have to pass on their way home
  const a = Math.atan2(p.home.x - p.x, p.home.z - p.z) + life.rnd.range(-1.1, 1.1);
  p.thief = life.add({ ...SPECIES.bald_eagle, way: ROB, wings: undefined }, p.x + Math.sin(a) * 42, p.z + Math.cos(a) * 42, { keep: true, size: 1 });
  Object.assign(p.thief, { state: 'hunt', prey: p, y: p.y + 15, yaw: a + Math.PI, v: 9, v0: 13.8, age: 0, past: 0, tries: 2, loot: null });
  p.on('eagle', p.thief);
}

// ---- the owl ----
const HAUNT = {
  think: () => true,
  step(life, c, dt, p) {
    c.age += dt;
    c.past = Math.max(0, c.past - dt);
    if (p.state === 'sleep' || !p.alive || (life.hour > 5.6 && life.hour < 20)) c.state = 'leave';
    if (c.state === 'hunt') {
      const straight = { x: c.x + Math.sin(c.yaw) * 20, y: c.y + 1, z: c.z + Math.cos(c.yaw) * 20 };
      wing(life, c, c.past > 0 ? straight : { x: p.x, y: p.y + 0.2, z: p.z }, 10.4, 1.7, dt);
      if (Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) < 1.3 && c.past <= 0) {
        c.past = 3;
        c.tries -= 1;
        if (p.swerve > 1.15) p.on('dodge', c); else p.hurt(c);
        if (c.tries <= 0) { c.state = 'leave'; c.prey = null; }
      }
      return;
    }
    c.prey = null;
    wing(life, c, { x: c.x + Math.sin(c.yaw) * 30, y: 14, z: c.z + Math.cos(c.yaw) * 30 }, 10, 1, dt);
    if (near(c, p) > 90) { c.alive = false; life.all.splice(life.all.indexOf(c), 1); }
  },
};

/** Those who are still about when it is dark hear the owl first, and then it comes. */
export function owl(p, dt) {
  const { life } = p;
  const late = life.hour > 21 || life.hour < 5;
  if (!late || p.state === 'sleep' || !life.herd.kinds.great_horned_owl_flying) return;
  p.dread = (p.dread ?? 13) - dt;
  if (!p.warned && p.dread < 12) { p.warned = true; p.on('hoot'); }
  if (p.dread > 0) return;
  p.dread = 32;
  p.warned = false;
  const a = life.rnd() * 6.283;
  const c = life.add({ ...SPECIES.osprey, id: 'great_horned_owl', wings: 'great_horned_owl_flying', eats: NONE, kind: 'walk', way: HAUNT }, p.x + Math.sin(a) * 36, p.z + Math.cos(a) * 36, { keep: true, size: 1 });
  Object.assign(c, { state: 'hunt', prey: p, air: true, y: p.y + 5, yaw: a + Math.PI, v: 8, age: 0, past: 0, tries: 2 });
}

/** Warm air that rises over sunlit land carries wide wings up, in some spots more than in others. Metres a second. */
export function warm(p) {
  const { land, life: { hour } } = p;
  const sun = smooth(8.4, 10.6, hour) * smooth(19, 16.8, hour) * (1 - 0.85 * smooth(0.5, 0.95, U.uCloud.value)) * (1 - clamp(p.rain * 2));
  if (sun < 0.02) return 0;
  let dry = 0;
  [[0, 0], [13, 0], [-13, 0], [0, 13], [0, -13]].forEach(([x, z]) => { if (land.height(p.x + x, p.z + z) > (land.place.warms ?? 0.04)) dry += 0.2; });
  const lump = 0.5 + 0.5 * Math.sin(p.x * 0.052 + 1.3) * Math.cos(p.z * 0.047);
  return sun * dry * (1.1 + 2.3 * lump) * clamp((p.y - 3) / 6);
}
