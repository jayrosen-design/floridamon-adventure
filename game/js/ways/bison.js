// Bison near each other: a herd that has a mind of its own, a calf that keeps to its mother, and how a heavy body lies down and gets up.
// mob: a herd round the bison you play. who: that bison, x and z: the middle of the herd, to: where it moves, ring: the calf it stands round, rush: seconds it still runs.
import { around, clamp, damp, smooth, TAU, turnTo } from '../util.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const LONE = 13; // m from the middle of the herd: whoever walks on from here is followed after a while
const LOST = 24; // m between mother and calf at which it stops and cries
const FOOT = 23; // m, 75 feet: so far people should stay away
const late = ({ hour }) => hour > 19.4 || hour < 5.8;
const noon = ({ hour }) => hour > 11 && hour < 15.5; // they lie and chew the cud

/** How deep a body sinks in before it swims. */
export const draught = (life, c) => 0.72 * life.herd.kinds[c.s.id].head.high * c.size;

/** Lies down, rests with its cud, or gets up again. c.low: how far down it is. rest: how it lies. True while it does not stand. */
export function lie(life, c, dt, down, rest = 'sleep') {
  c.low = clamp((c.low ?? 0) + dt / (down ? 2.2 : -1.6));
  if (!c.low) return false;
  if (c.low < 1) { if (c.clip !== 'down') life.play(c, 'down', c.low, true); c.phase = Math.min(c.low, 0.999); } else { life.play(c, rest); life.advance(c, dt / life.length(c, rest)); }
  return true;
}

/** Follows the ground, or floats where it cannot stand. */
export function stand(life, c, dt) {
  const { land } = life;
  land.clearOf(c, 0.45 * c.size);
  c.h = land.height(c.x, c.z);
  const deep = draught(life, c);
  c.floats = c.h < -deep;
  c.y = damp(c.y, Math.max(c.h, -deep), c.floats ? 4 : 15, dt);
  if (c.floats) { c.pitch = damp(c.pitch, 0, 4, dt); c.roll = damp(c.roll, 0, 4, dt); } else life.lean(c, dt);
}

/** Two bodies cannot stand in one place. */
export function apart(a, b, room) {
  const d = flat(a, b);
  if (d > room || d < 0.01) return;
  const k = (room - d) * 0.5 / d;
  a.x += (a.x - b.x) * k;
  a.z += (a.z - b.z) * k;
}

/** Weight: it gathers way slowly, turns in an arc, and goes round deep water when it can. A young or a light one is nimble. */
export function go(life, c, dt, to, speed) {
  const { land } = life;
  const nimble = c.young || c.light;
  let want = 0;
  if (to) {
    let a = Math.atan2(to.x - c.x, to.z - c.z);
    const far = Math.min(3 + c.v, flat(to, c));
    const wet = (b) => land.height(c.x + Math.sin(b) * far, c.z + Math.cos(b) * far) < -draught(life, c);
    if (wet(a)) a += [0.6, -0.6, 1.2, -1.2].find((k) => !wet(a + k)) ?? 0;
    c.yaw = turnTo(c.yaw, a, (nimble ? 3.4 : 1.6) * dt);
    want = speed * clamp(1.25 - Math.abs(around(c.yaw, a)) * 0.6, 0.15, 1) * (1 - 0.4 * smooth(0, -0.9, c.h));
  }
  c.v += clamp(want - c.v, -4 * dt, (nimble ? 6 : 1.4 + want * 0.5) * dt);
  c.x += Math.sin(c.yaw) * c.v * dt;
  c.z += Math.cos(c.yaw) * c.v * dt;
  stand(life, c, dt);
}

/** Legs keep time with the ground covered. still: what it does while it stands. */
export function gait(life, c, dt, still) {
  const { clips } = life.herd.kinds[c.s.id].head;
  const clip = c.floats ? (clips.swim ? 'swim' : 'move') : c.v > 2.6 ? 'run' : c.v > 0.08 ? 'move' : still; // eslint-disable-line no-nested-ternary
  life.play(c, clip);
  const k = clips[clip];
  life.advance(c, (dt / k.seconds) * (c.v > 0.08 && k.speed ? clamp(c.v / (k.speed * c.size), 0.4, 2.6) : 1));
}

// ---- the herd ----
/** Short, moist, green grass is best. Old tall grass is not, and what was bitten off has to grow first. */
export const fresh = (land, x, z, h) => (h < -0.12 || h > 1.4 ? 0 : clamp(1.4 * land.coverAt(x, z, 1) + 0.25 * land.coverAt(x, z, 0) - 0.35 - 0.6 * land.coverAt(x, z, 2)) * (1 - 0.4 * smooth(0.35, 1.1, h)));

/** Somewhere dry with grass, away from the paths of people, and without deep water on the way. */
export function pasture(life, from, near, far, fits = () => true) {
  const { land, people = [] } = life;
  const dry = (x, z) => [0.3, 0.6, 0.9].every((k) => land.height(from.x + (x - from.x) * k, from.z + (z - from.z) * k) > -0.7);
  return land.find(life.rnd, from.x, from.z, near, far, (h, x, z) => h > 0.14 && h < 1.1 && fresh(land, x, z, h) > 0.35 && dry(x, z) && !land.clearOf({ x, z }, 3) && people.every((w) => flat(w, { x, z }) > FOOT + 6) && fits(h, x, z), 160);
}

function mind(life, mob, dt) {
  const { who } = mob;
  const { rnd, climate } = life;
  mob.list = mob.list.filter((c) => c.alive && c.mob === mob);
  const d = flat(who, mob);
  mob.t -= dt;
  mob.rush = Math.max(0, mob.rush - dt);
  if (mob.ring && !(mob.ring.t > life.time)) mob.ring = null;
  // whoever gallops off among them takes them along
  if (who.v > 5 && d < 15) Object.assign(mob, { rush: 1.6, to: { x: who.x + Math.sin(who.yaw) * 12, z: who.z + Math.cos(who.yaw) * 12 }, pull: 0 });
  // one of them walks away: they lift their heads, and in the end they come along
  mob.pull = clamp(mob.pull + (d > LONE && d < 70 && who.v > 0.4 ? dt / 4 : -dt / 9));
  if (mob.pull >= 1 && !mob.rush) Object.assign(mob, { to: { x: who.x + Math.sin(who.yaw) * 5, z: who.z + Math.cos(who.yaw) * 5 }, t: rnd.range(40, 60), after: true, pull: 0.6 });
  // or it goes where it wants: to other grass, in the heat to shade, for the night to dry ground
  if (mob.t <= 0 && who.state !== 'sleep') {
    const hot = climate?.mood(mob.s).way === 'shade';
    const at = !late(life) && !mob.stays && (hot ? pasture(life, mob, 6, 45, (h, x, z) => climate.at(x, h, z).shade > 0.5) : null) || (!late(life) && !mob.stays && pasture(life, mob, 14, 30)); // eslint-disable-line no-mixed-operators
    if (at && flat(at, who) < 60) { mob.to = at; mob.after = false; if (flat(at, who) > LONE) who.on?.('moves', at); }
    mob.t = rnd.range(50, 80);
  }
  if (!mob.to) return;
  const far = flat(mob.to, mob);
  const step = Math.min(far, (mob.rush ? 6 : mob.after ? 1.25 : 0.8) * dt); // eslint-disable-line no-nested-ternary
  mob.x += ((mob.to.x - mob.x) / Math.max(far, 0.01)) * step;
  mob.z += ((mob.to.z - mob.z) / Math.max(far, 0.01)) * step;
  if (far < 1) mob.to = null;
}

/** Where one of them wants to stand: in its own spot of the herd, or between a calf and the danger. */
function place(life, mob, c) {
  const { ring } = mob;
  const [mid, r, a] = ring ? [ring.c, 3.1, ring.way + (c.spot.a / TAU - 0.5) * 3.6] : [mob, c.spot.r, c.spot.a];
  const at = { x: mid.x + Math.sin(a) * r, z: mid.z + Math.cos(a) * r, a };
  if (!ring && life.land.height(at.x, at.z) < -0.15) { at.x = mid.x + Math.sin(a) * r * 0.4; at.z = mid.z + Math.cos(a) * r * 0.4; }
  return at;
}

/** Every bison of a place. Alone they live like other grazers, in a herd that has you in it they follow its mind. */
export const herds = {
  think(life, c) {
    const { mob } = c;
    if (!mob) return false;
    if (!mob.who.alive) { c.mob = null; return false; }
    const fire = life.things?.scare(c) ?? life.fire?.(c);
    if (fire) { life.flee(c, fire); return true; }
    if (c.state === 'flee' && c.t > 0) return true;
    const at = place(life, mob, c);
    c.far = flat(at, c);
    if (c.far > (c.goal ? 0.9 : 2.6)) { Object.assign(c, { state: 'go', goal: at, t: 1, down: false }); return true; }
    c.goal = null;
    if (mob.ring) { c.state = 'idle'; c.yaw = turnTo(c.yaw, at.a, 0.5); return true; } // horns outward
    if (c.t > 0) return true;
    const { rnd } = life;
    const lazy = late(life) || mob.who.state === 'sleep' || (noon(life) && rnd() < 0.6);
    c.down = lazy && c.h > 0.02;
    if (c.down) { c.state = 'idle'; c.t = rnd.range(14, 30); return true; }
    if (rnd() < 0.7) { c.state = 'graze'; c.t = life.length(c, 'eat'); return true; }
    Object.assign(c, { state: 'idle', t: rnd.range(2, 6) });
    c.spot.a += rnd.range(-0.5, 0.5); // a few steps on
    return true;
  },
  step(life, c, dt) {
    const { mob } = c;
    if (!mob) { life.walker(c, dt); return; }
    if (mob.now !== life.time) { mind(life, mob, clamp(life.time - (mob.now ?? life.time), 0, 0.1)); mob.now = life.time; }
    if (lie(life, c, dt, Boolean(c.down) && !c.goal)) { c.v = 0; stand(life, c, dt); return; }
    go(life, c, dt, c.goal, mob.rush || c.state === 'flee' ? 6.5 : mob.ring ? 4 : clamp(0.4 * (c.far ?? 0), 0.5, c.far > 22 ? 3.4 : 1.4)); // eslint-disable-line no-nested-ternary
    [mob.who, ...mob.list].forEach((o) => { if (o !== c) apart(c, o, 1.7); });
    gait(life, c, dt, c.state === 'graze' ? 'eat' : 'idle');
  },
};

/** Makes one herd of all bison near this one, and brings some when there are too few. */
export function gather(p, most) {
  const { life, s } = p;
  const { rnd, land } = life;
  const list = life.all.filter((c) => c.s === s && c.alive && flat(c, p) < 90);
  const at = pasture(life, p, 5, 11) ?? p;
  while (list.length < most) { const q = land.find(rnd, at.x, at.z, 1, 8, (h, x, z) => h > 0.05 && flat({ x, z }, p) > 4 && list.every((o) => flat(o, { x, z }) > 2.4) && !land.clearOf({ x, z }, 0.8), 60) ?? at; list.push(life.add(s, q.x, q.z, { size: rnd.range(0.82, 0.94) })); }
  p.mob = { who: p, s, x: at.x, z: at.z, to: null, t: rnd.range(45, 65), rush: 0, pull: 0, ring: null, list };
  list.forEach((c, i) => { Object.assign(c, { mob: p.mob, own: true, lead: null, goal: null, state: 'idle', t: rnd() * 3, spot: { a: (i / list.length) * TAU + rnd() * 0.5, r: rnd.range(3.4, 7.5) } }); });
}

// ---- the calf ----
const home = (c) => Object.assign(c, { mode: 'heel', spot: null, alone: 0 });

/** Runs or strolls off and stays there: only its mother's voice, or she herself, brings it back. */
function leave(life, c, from, near, far, away) {
  const { land, rnd } = life;
  const good = (h, x, z) => h > -0.3 && h < 1.3 && !land.clearOf({ x, z }, 0.6) && (away === undefined || Math.abs(around(away, Math.atan2(x - from.x, z - from.z))) < 1);
  const at = land.find(rnd, from.x, from.z, near, far, (h, x, z) => good(h, x, z) && land.coverAt(x, z, 0) > 0.35, 50) ?? land.find(rnd, from.x, from.z, near, far, good, 50);
  if (at) Object.assign(c, { mode: 'off', spot: at, gone: false, alone: 0, nurse: false, game: 0 });
  return Boolean(at);
}

/** What comes too close: people on a path, and an alligator that finds it at the water without her. */
function watch(life, c, m) {
  const { rnd, people = [] } = life;
  const w = people.find((q) => flat(q, c) < 9);
  if (w && !(c.shy > life.time)) { c.shy = life.time + 25; if (leave(life, c, c, 13, 20, Math.atan2(c.x - w.x, c.z - w.z))) { c.fright = true; m.on?.('intruders', w); } }
  const foe = c.foe ?? (c.h < 0.06 && !(c.safe > life.time) ? life.all.find((q) => q.s.id === 'american_alligator' && q.alive && !q.young && !q.air && q.state !== 'flee' && !q.hunts && flat(q, c) < 11) : null);
  if (!foe) return;
  if (!c.foe) {
    c.foe = foe;
    Object.assign(foe, { state: 'hunt', prey: c, t: 12, aims: life.time + 1.6 });
    m.on?.('gator', foe);
    if (m.mob && flat(m.mob, c) < 26) m.mob.ring = { c, t: life.time + 9, way: Math.atan2(foe.x - c.x, foe.z - c.z) };
  } else if (flat(m, foe) < 2.9 || (m.v > 3 && flat(m, foe) < 6)) {
    life.flee(foe, m);
    Object.assign(c, { foe: null, safe: life.time + 30 });
    m.saved = true;
    m.on?.('saved', foe);
  } else if (foe.prey !== c || !foe.alive || flat(foe, c) > 16) Object.assign(c, { foe: null, safe: life.time + 14 + rnd() * 10 });
}

export const CALF = {
  id: 'american_bison_calf', kind: 'walk', fearless: true, zone: [-9, 9], like: [0.1, 1.2], walk: 1.5, run: 7.5, sight: 6, far: 40, feed: 0, reach: 0.4, eats: new Set(), size: [0.96, 1.04],
  way: {
    /** mode: at her heel, or off by itself. nurse: it drinks. game: it gallops round her for fun. tire: how tired it is from swimming. */
    think(life, c) {
      const { rnd } = life;
      if (!c.mother.alive) { const o = life.all.find((q) => q.mob && q.alive); if (o) c.mother = o; }
      const m = c.mother;
      const fire = life.fire?.(c);
      if (fire && !(c.shy > life.time)) { c.shy = life.time + 12; leave(life, c, c, 12, 20, Math.atan2(c.x - fire.x, c.z - fire.z)); }
      watch(life, c, m);
      if (c.mode !== 'heel' || c.nurse || c.t > 0) return true;
      const calm = m.v < 0.3 && flat(c, m) < 5 && !(m.low > 0);
      if (calm && life.time > c.roams) { c.roams = life.time + rnd.range(70, 110); if (leave(life, c, m, 11, 18)) m.on?.('strays', c); return true; }
      c.down = c.h > 0.02 && (m.low > 0.9 || (calm && rnd() < 0.2));
      c.game = calm && !c.down && !late(life) && rnd() < 0.25 ? rnd.range(3, 5) : 0;
      c.t = c.down ? rnd.range(6, 14) : rnd.range(3, 7);
      return true;
    },
    step(life, c, dt) {
      const { mother: m, side } = c;
      const { land } = life;
      const d = flat(c, m);
      const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      c.away = d;
      c.called = Math.max(0, c.called - dt);
      c.game = Math.max(0, c.game - dt);
      let to = null;
      let speed = 0;
      if (c.mode === 'off') {
        if (d > 6 || !c.spot) c.gone = true; // on its way out it may walk round her
        if (c.called > 0 || (d < 4.2 && c.gone)) { home(c); c.t = 5; if (d < 4.2) m.on?.('found', c); } else {
          if (c.spot && flat(c, c.spot) < 0.7) c.spot = null;
          to = c.spot;
          speed = c.fright ? 6 : 1.7;
          if (!to) c.fright = false;
          c.alone += dt;
          c.cry = (c.cry ?? 1) - dt;
          if (c.cry <= 0) { c.cry = 5.5; m.on?.('bleat', c); }
          if (c.alone > 55) { c.called = 30; m.lose?.('calf'); } // another cow brings it back
        }
      } else if (c.nurse) {
        to = { x: m.x + k * 0.62 * side - s * 0.32, z: m.z - s * 0.62 * side - k * 0.32 }; // at her flank, nose under her belly
        if (flat(c, to) < 0.22) { to = null; c.yaw = turnTo(c.yaw, m.yaw + Math.PI + side, 3 * dt); }
        speed = 1.4;
      } else {
        if (d > LOST && !c.called) { c.mode = 'off'; c.alone = 0; m.on?.('behind', c); }
        if (c.game > 0) { const a = Math.atan2(c.x - m.x, c.z - m.z) + 0.7 * side; to = { x: m.x + Math.sin(a) * 4.4, z: m.z + Math.cos(a) * 4.4 }; speed = 4.4; } else {
          const at = { x: m.x + k * 1.5 * side - s * 0.7, z: m.z - s * 1.5 * side - k * 0.7 };
          if (flat(c, at) > (m.v > 0.3 || c.called ? 0.35 : 1.7)) to = at;
          speed = clamp(m.v + flat(c, at) * 0.9, 0.6, 7.5);
        }
        if (d < 3) c.called = 0;
      }
      if (lie(life, c, dt, Boolean(c.down) && !to && !c.nurse)) { c.v = 0; stand(life, c, dt); return; }
      go(life, c, dt, to, speed * (c.floats ? 0.4 : 1));
      if (!c.nurse) apart(c, m, 0.95);
      // it can swim, but not for long
      c.tire = clamp(c.tire + dt / (c.floats ? 16 : -7));
      if (c.tire > 0.5 && !c.warned) { c.warned = true; m.on?.('tired', c); } else if (c.tire < 0.1) c.warned = false;
      if (c.tire >= 1) { // the last strength takes it to the nearest bank
        m.lose?.('calf');
        const bank = [8, 20, 50].reduce((a, far) => a ?? land.find(life.rnd, c.x, c.z, 0, far, (h) => h > -0.3, 80), null);
        Object.assign(c, { tire: 0.3, mode: 'off', spot: bank, fright: false, alone: 0 });
      }
      gait(life, c, dt, c.nurse && !to ? 'nurse' : 'idle');
    },
  },
};

/** She has one calf, born a few weeks ago. */
export function calve(p) {
  const { life } = p;
  const c = life.add(CALF, p.x - Math.sin(p.yaw) * 1.2 + Math.cos(p.yaw) * 1.5, p.z - Math.cos(p.yaw) * 1.2 - Math.sin(p.yaw) * 1.5, { keep: true, young: true, kin: p, mother: p, mode: 'heel', side: 1, yaw: p.yaw, called: 0, game: 0, tire: 0, alone: 0, roams: life.time + life.rnd.range(35, 55), t: 4 });
  /** Jaws have closed on it: it tears itself free and runs to her. */
  c.hurt = (by) => { if (c.safe > life.time) return; Object.assign(home(c), { safe: life.time + 25, called: 9, foe: null }); by.state = 'eat'; p.lose('gator', by); }; // eslint-disable-line no-param-reassign
  return c;
}
