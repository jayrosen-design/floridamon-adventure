// The sand fiddler crab: a male, an inch wide, with one great claw. His world is a square metre round his hole, and the tide is his clock.
// p.home: his burrow. p.den: the burrow he is in, p.down: how many metres in. p.claw: 1 with the great claw, 0 without it, in between while it grows again. p.arm: how fresh the claw is for another wave.
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import Tide, { level } from '../tide.js';
import { bed, eat } from './goals.js';
import Inside, { coat, DEEP, Den, FALLEN, WIDE } from './crab_burrow.js';
import Colony, { SHUT } from './crab_colony.js';
import { female, REACH, rival } from './crab_court.js';
import Flat from './crab_flat.js';
import { rise } from './crab_relief.js';

const [WALK, RUN, INSIDE] = [0.14, 0.72, 0.17]; // m/s: on the sand, for his life, and in the hole
const STRIDE = 0.015; // m: one step
const FAR = 1.5; // m from home: as far as he can run before a bird is there
const [WAVE, SCOOP, PUSH, DIG, PLUG] = [1.4, 0.9, 0.5, 0.9, 2.4]; // seconds
const BALL = 3; // scoops of sand until a ball falls
const BEAT = [0.12, 0.75]; // seconds after a wave in which the next one comes at the right moment
const PATCH = 0.045; // m: how much sand one mouthful needs
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** How far a spot is, counted the way he counts it. */
const paces = (p, at) => (p.den ? '' : `${Math.round(flat(p, at) / STRIDE)} steps`);
const dry = (life, hour) => { const t = life.place.water.tides; return t ? level(t, hour) : 0; };

// ---- the ground ----
/** How much the fine ground rises above the map at a spot. It lies only round the crab. */
function lifted(p) {
  return (x, z) => { if (p.shown) return 0; const d = Math.hypot(x - p.x, z - p.z); return d > 2 ? 0 : rise(x, z, p.doors) * smooth(2.05, 1.54, d); };
}

/** The holes round him: his own first. */
const holes = (p) => p.life.colony?.doors(p, [[p.home.x, p.home.z, p.home.r, p.home.plug]]).slice(0, 28) ?? [];

/** A hole of his own close to a spot, and neighbors round it: free of stems, and as high as the tide leaves dry for most of the day. */
function settle(p, x0, z0) {
  const { land, life: { rnd } } = p;
  let [x, z, best] = [x0, z0, 1e9];
  for (let i = 0; i < 60 && best > 0.01; i += 1) {
    const [a, d] = [rnd() * 6.28, i ? 0.02 + 0.03 * i : 0];
    const at = { x: x0 + Math.sin(a) * d, z: z0 + Math.cos(a) * d };
    const off = Math.abs(land.height(at.x, at.z) + land.tide - 0.1) + d * 0.03 + (land.clearOf({ ...at }, 0.05) ? 1 : 0);
    if (off < best) [x, z, best] = [at.x, at.z, off];
  }
  p.home = new Den(p.land, { x, z, turn: p.yaw + 1.2 });
  Object.assign(p, { doors: [[x, z, p.home.r, 0]], lift: lifted(p) });
  p.life.colony = new Colony(p.life, p.home, p.lift);
  p.life.colonist = p.id;
}

/** From now on the sea rises and falls, if it does so in this place. */
function flows(life) { if (life.place.water.tides && (!life.tide || life.tide.ends)) life.tide = new Tide(life); }

function born(p) {
  const { life, hero } = p;
  const guest = life.all.length > 0; // in free roam he wakes up in the body of a wild one
  Object.assign(p, { claw: 1, arm: 1, den: null, down: 0, waves: 0, good: 0, last: -9, eaten: new Map(), scoops: 0, sifted: 0, load: null, hauled: 0, homing: false, doors: [] });
  flows(life);
  if (!guest) life.tide?.step(0, hero.begin, true);
  settle(p, p.x + Math.sin(p.yaw - 0.7) * 0.09, p.z + Math.cos(p.yaw - 0.7) * 0.09);
  if (!guest) Object.assign(p, { x: p.home.x - Math.sin(p.yaw - 0.7) * 0.09, z: p.home.z - Math.cos(p.yaw - 0.7) * 0.09 });
  p.h = p.land.height(p.x, p.z);
  p.y = p.h + p.lift(p.x, p.z);
}

/** In free roam he wakes up somewhere else than he was, so he gets a new hole there. */
function wake(p) { flows(p.life); p.air = false; settle(p, p.x + 0.05, p.z + 0.04); }

// ---- in and out ----
function enter(p, way = null) {
  Object.assign(p, { den: p.home, down: 0.012, homing: false, state: 'free', v: 0, course: null, straight: way });
  p.on('enter', p.home);
}

/** He climbs out on the side he wants to go to, or he would come up where he went in and fall in again. */
function leave(p, way = null) {
  const { home } = p;
  const { x, z } = way === null ? home.at(-0.022) : { x: home.x + Math.sin(way) * 0.022, z: home.z + Math.cos(way) * 0.022 };
  Object.assign(p, { den: null, x, z, pitch: 0, roll: 0, clear: 0, state: 'free' });
  p.h = p.land.height(x, z);
  p.y = p.h + p.lift(x, z);
  p.on('leave', p.home);
}

/** The stick as metres along the hole: down or away from the door is in. */
function along(p, way, push) {
  if (way === null) { p.straight = null; return 0; }
  const { den } = p;
  if (p.straight !== null && Math.abs(around(p.straight, way)) < 0.6) return push * 0.8; // whoever walked in goes on until the stick moves, though the picture has turned
  p.straight = null;
  return clamp(push * (0.6 * Math.cos(around(way, den.turn)) - Math.cos(around(den.view, way))), -1, 1);
}

/** Where he sits, s metres in: sideways, small claw first, the great claw towards the door. */
function sit(p, dt) {
  const { den, down } = p;
  const [, d] = den.spot(down);
  const s = den.steep(down);
  Object.assign(p, den.at(down), { h: den.h, under: false, yaw: Math.atan2(-Math.cos(den.turn), Math.sin(den.turn)), pitch: 0 });
  p.y = den.h - d - WIDE * 0.7 * Math.cos(s);
  p.roll = damp(p.roll, -s, 14, dt);
}

function below(p, dt, way, push) {
  const { den, life } = p;
  const end = den.long - 0.028;
  let want = 0;
  if (p.state === 'dig') {
    if (p.t > DIG) { p.state = 'free'; p.load = { r: 0.0055 }; p.on('dug', den); } else den.long = Math.min(DEEP, den.long + (dt / DIG) * den.each);
    want = 0.1;
  } else if (p.state === 'plug' || p.state === 'open') {
    const door = p.state === 'plug' ? 0.052 : 0.046;
    if (Math.abs(p.down - door) > 0.012 && p.t < 9) { want = Math.sign(door - p.down); if (den.plug <= 0 || p.state === 'open') p.t = 0; } else {
      den.plug = clamp(den.plug + (p.state === 'plug' ? 1 : -1.6) * (dt / PLUG) * (p.gush ? 3 : 1));
      if (den.plug >= 1 && p.state === 'plug') { p.state = 'free'; p.gush = false; p.on('plugged', den); } else if (den.plug <= 0 && p.state === 'open') { p.state = 'free'; p.on('opened', den); }
    }
  } else if (p.state === 'free') want = along(p, way, push);
  if (den.plug > 0 && want < 0 && p.down < 0.052) want = 0;
  if (den.h < 0 && den.plug < 1 && p.state !== 'plug') { Object.assign(p, { state: 'plug', t: 0, gush: true }); p.on('gush'); } // the tide does not wait
  p.v = damp(p.v, want * INSIDE, 9, dt);
  p.down = Math.min(p.down + p.v * dt, Math.max(end, 0.02));
  if (p.down <= 0.004) { p.v = 0; leave(p, way); return; }
  sit(p, dt);
  p.grace = Math.max(p.grace, 0.4);
  p.seen = 0;
  const { clips } = life.herd.kinds[p.id].head;
  const shut = den.plug >= 1 && Math.abs(p.v) < 0.01;
  let clip = 'idle';
  if (p.state === 'dig' || p.state === 'plug' || p.state === 'open') clip = 'dig'; else if (Math.abs(p.v) > 0.01) clip = 'move'; else if (p.state === 'sleep' || shut) clip = 'tuck';
  life.play(p, clip);
  roll(p, (dt / clips[clip].seconds) * (clip === 'move' ? p.v / 0.15 : 1));
}

/** Legs can also go backwards. */
const roll = (p, by) => { p.phase = (((p.phase + by) % 1) + 1) % 1; };

// ---- on the sand ----
function steer(p, dt, way, push, input) {
  if (!p.life.colony || flat(p, p.home) > 6 || (p.den && flat(p, p.den.at(p.down)) > 0.3)) wake(p);
  p.next = (p.next ?? 0) - dt;
  if (p.next <= 0) { p.next = 0.25; p.doors = holes(p); }
  if (p.den) { below(p, dt, way, push); return; }
  const { life, land, home } = p;
  const { clips } = life.herd.kinds[p.id].head;
  let [want, to] = [0, null];
  const door = flat(p, home);
  p.clear = (p.clear ?? 1) + dt;
  if (p.state === 'wave') { if (p.t > WAVE) { p.state = 'free'; p.last = life.time; } } else if (p.state === 'scoop') {
    if (!p.done && p.t > SCOOP * 0.55) { p.done = true; mouthful(p); }
    if (p.t > SCOOP) p.state = 'free';
  } else if (p.state === 'push') {
    if (p.foe?.alive) { p.yaw = turnTo(p.yaw, Math.atan2(p.foe.x - p.x, p.foe.z - p.z), 12 * dt); const d = flat(p, p.foe); to = Math.atan2(p.foe.x - p.x, p.foe.z - p.z); want = clamp((d - REACH) * 8, -0.2, 0.2); }
    if (p.t > PUSH) p.state = 'free';
  } else if (p.state === 'free') {
    if (p.homing) { to = Math.atan2(home.x - p.x, home.z - p.z); want = RUN * (p.rest < 0.05 ? 0.5 : 1); if (home.plug >= 1) home.plug = 0; } else if (way !== null) { to = way; want = push * WALK * (p.rest < 0.08 || p.sick > 0 ? 0.6 : 1); }
  }
  p.v = damp(p.v, Math.abs(want), 12, dt);
  if (to !== null && want < 0) to += Math.PI;
  if (to !== null) p.course = to;
  if (p.v > 0.004 && p.course !== null && p.course !== undefined) {
    const v = p.v * (p.h < -0.02 ? 0.7 : 1); // water slows him down
    const [x, z] = [p.x + Math.sin(p.course) * v * dt, p.z + Math.cos(p.course) * v * dt];
    if (land.height(x, z) > -0.75 || land.height(x, z) > p.h) Object.assign(p, { x, z }); else p.on('deep');
    if (p.state === 'free') { // he runs sideways, with the side ahead that needs the smaller turn
      if (Math.abs(around(p.yaw, p.course + 1.57 * (p.first ?? 1))) > 1.9) p.first = -(p.first ?? 1);
      p.first ??= 1;
      p.yaw = turnTo(p.yaw, p.course + 1.57 * p.first, (p.homing ? 16 : 7) * dt);
    }
  }
  land.clearOf(p, 0.012);
  const fight = p.foe && flat(p.foe, home) < 0.12; // with a rival at the door he steps over the hole and does not fall in
  if (door < 0.016 && home.plug < 0.5 && (p.homing || (p.v > 0.02 && p.clear > 0.35 && !fight))) { enter(p, way); return; }
  if (door > 0.05) p.clear = 1;
  if (p.load && door > 0.075) { p.on('ball', { x: p.x + Math.sin(p.yaw) * 0.018, z: p.z + Math.cos(p.yaw) * 0.018, r: p.load.r }); p.load = null; p.hauled += 1; }
  p.h = land.height(p.x, p.z);
  p.under = p.h < -0.035;
  p.y = damp(p.y, p.h + p.lift(p.x, p.z), 30, dt);
  const [s, k, e] = [Math.sin(p.yaw), Math.cos(p.yaw), 0.017];
  const high = (a, b) => p.lift(p.x + s * a + k * b, p.z + k * a - s * b);
  p.pitch = damp(p.pitch, -Math.atan((high(e, 0) - high(-e, 0)) / (2 * e)) * 0.8, 14, dt);
  p.roll = damp(p.roll, Math.atan((high(0, e) - high(0, -e)) / (2 * e)) * 0.8, 14, dt);
  if (p.state === 'wave' || p.state === 'scoop') { life.advance(p, dt / clips[p.clip].seconds); return; }
  const clip = { push: 'push', sleep: 'tuck' }[p.state] ?? (p.v > 0.012 ? 'move' : 'idle');
  life.play(p, clip);
  roll(p, (dt / clips[clip].seconds) * (clip === 'move' ? (p.first * p.v) / 0.15 : 1));
}

// ---- eating ----
const cell = (p) => { const a = p.yaw; return `${Math.round((p.x + Math.sin(a) * 0.02) / PATCH)},${Math.round((p.z + Math.cos(a) * 0.02) / PATCH)}`; };
/** How much algae and other food lies in the sand of a spot: most where the water has just been, none where he cannot reach it or where no tide ever comes. Where the game has no tide, the shore counts as wet up to a foot. */
function film(land, x, z) {
  const h = land.height(x, z);
  const high = Math.max(...(land.place.water.tides ?? [[0, 0.3]]).map(([, top]) => top));
  return h < -0.03 || h + land.tide > high ? 0 : lerp(1.25, 0.7, smooth(0.03, 0.2, h));
}
/** The same for the sand before him: nothing where he has eaten since the last tide. */
const worth = (p) => ((p.eaten.get(cell(p)) ?? 0) >= BALL ? 0 : film(p.land, p.x, p.z));

function mouthful(p) {
  const k = worth(p);
  if (!k) { p.on('sifted'); return; }
  const key = cell(p);
  p.eaten.set(key, (p.eaten.get(key) ?? 0) + 1);
  p.food = Math.min(1, p.food + 0.034 * k);
  p.scoops += 1;
  p.on('scoop', { ball: p.scoops % BALL === 0 });
  if (p.scoops % BALL) return;
  p.sifted += 1;
  p.on('ball', { x: p.x + Math.sin(p.yaw) * 0.021, z: p.z + Math.cos(p.yaw) * 0.021, r: 0.0021 });
}

// ---- the claw ----
/** A wave at the right moment: neither while the claw is still coming down, nor long after. */
function wave(p) {
  const { life } = p;
  if (p.claw < 0.6) { p.on('clawless'); return; }
  if (p.arm < 0.12) { p.on('weary'); return; }
  const since = life.time - p.last;
  const good = since > BEAT[0] && since < BEAT[1];
  p.good = good ? p.good + 1 : 0;
  p.arm = Math.max(0, p.arm - (since < BEAT[0] ? 0.2 : 0.075));
  Object.assign(p, { state: 'wave', t: 0, homing: false, waves: p.waves + 1 });
  life.play(p, 'wave', 0, true);
  life.colony?.answer(p.x, p.z);
  const c = p.she;
  const own = flat(p, p.home) < 0.3;
  if (c && !p.foe && own) c.k = Math.min(1, c.k + (good ? 0.13 : since < BEAT[0] ? 0.02 : 0.06)); // eslint-disable-line no-nested-ternary
  p.on('wave', { good, row: p.good, away: c && !own });
}

function shove(p) {
  Object.assign(p, { state: 'push', t: 0, homing: false });
  p.foe.k += 0.17 * p.claw;
  p.on('shove', p.foe);
  if (p.foe.k >= 1) { p.on('won', p.foe); p.foe = null; }
}

/** In the grip of a hunter he can let go of the claw and run. Whoever was still pressing Eat when the beak came does not lose it by that. */
function sheds(p) {
  if (p.claw < 0.6 || (p.jaws && p.life.hunt.level.hold - p.jaws.left < 0.25)) return false;
  Object.assign(p, { claw: 0, good: 0 });
  p.on('shed');
  return true;
}

/** The bones of the great claw shrink towards its shoulder: gone, or still small. */
const ARM = ['bigarm0', 'bigarm1', 'bigarm2', 'bigfinger'];
function pose(p, herd, first) {
  if (p.claw >= 1) return;
  const { head: { bones } } = herd.kinds[p.id];
  const k = Math.max(p.claw, 0.001);
  const [x, y, z] = [-0.008, 0.0098, 0.0052]; // the shoulder at rest
  const { data } = herd;
  const o = herd.spot(first + bones.indexOf(ARM[0]));
  const at = [0, 1, 2].map((r) => data[o + r * 4] * x + data[o + r * 4 + 1] * y + data[o + r * 4 + 2] * z + data[o + r * 4 + 3]);
  ARM.forEach((name) => { const n = herd.spot(first + bones.indexOf(name)); for (let r = 0; r < 3; r += 1) { for (let c = 0; c < 4; c += 1) data[n + r * 4 + c] *= k; data[n + r * 4 + 3] += (1 - k) * at[r]; } });
}

// ---- buttons ----
function press(p, input) {
  const { story } = p;
  if (p.den) {
    if (input.took('main')) { if (p.den.plug > 0) p.on('listen'); else if (p.load) p.on('loaded'); else if (p.den.long >= DEEP) p.on('deepest'); else if (p.down < p.den.long - 0.06) p.on('deeper'); else { Object.assign(p, { state: 'dig', t: 0 }); p.on('dig'); } }
    if (input.took('second')) { if (p.den.plug >= 1) { if (p.den.h < 0) p.on('flooded'); else Object.assign(p, { state: 'open', t: 0 }); } else { Object.assign(p, { state: 'plug', t: 0 }); p.on('plug'); } }
    return true;
  }
  if (input.took('main')) { if (p.foe && flat(p, p.foe) < REACH * 2.2) shove(p); else wave(p); return true; }
  if (input.took('second') || (input.held.second && !p.homing)) { if (p.h > -0.03) { Object.assign(p, { state: 'scoop', t: 0, done: false, homing: false }); p.life.play(p, 'scoop', 0, true); } else p.on('wet'); return true; }
  if (!story?.bed && input.took('extra')) { p.homing = !p.homing; if (p.homing) p.on('dash'); }
  return true;
}

function sense(p) { p.target = null; }

function buttons(p, story) {
  p.story = story;
  const icon = p.jaws ? ['claw', 'Drop claw', { hidden: p.claw < 0.6 }] : null;
  if (p.den) {
    const { den } = p;
    const digs = !p.load && den.long < DEEP && den.plug <= 0;
    return { main: ['dig', 'Dig', { off: !digs || p.state !== 'free', want: digs && p.down > den.long - 0.06 }], second: icon ?? (den.plug >= 1 ? ['hole', 'Open', { off: den.h < 0 }] : ['plug', 'Close', { want: story.goal?.kind === 'shut' || story.goal?.kind === 'bed' || den.h < 0.05 }]), extra: ['hole', 'Home', { hidden: true }], ready: 0 };
  }
  const since = p.life.time - p.last;
  const push = p.foe && flat(p, p.foe) < REACH * 2.2;
  return {
    main: push ? ['push', 'Push', { want: true }] : ['claw', 'Wave', { off: p.claw < 0.6 || p.arm < 0.12, want: story.goal?.kind === 'court' && p.state === 'free' && since < BEAT[1] }],
    second: icon ?? ['sand', 'Eat', { off: p.h < -0.03, want: story.goal?.kind === 'eat' && worth(p) > 0 && p.state === 'free' }],
    extra: ['hole', 'Home', { want: Boolean(p.homing) }],
  };
}

// ---- what he needs ----
function needs(p, dt) {
  const { life, body, home } = p;
  const wet = p.den ? p.down > 0.1 : p.h < 0.035;
  if (wet || p.rain > 0.3) body.dry = Math.max(0, body.dry - dt * 0.12); // damp sand is enough for the gills
  if (p.state !== 'wave') p.arm = Math.min(1, p.arm + dt * (p.still > 1 ? 0.075 : 0.045));
  if (p.claw < 1 && p.den?.plug >= 1 && p.claw < 0.8) { const was = p.claw; p.claw = Math.min(0.8, p.claw + dt / 11); if (p.claw >= 0.8 && was < 0.8) p.on('grown'); } // he sheds his shell in there, and the new claw comes with the new shell
  const day = smooth(5.6, 7.4, life.hour) * smooth(21.4, 19.6, life.hour);
  p.tone = lerp(1.28, 0.94, day) + 0.12 * body.hot; // dark by day, pale at night, and paler when it is hot
  p.reachable = p.den ? 0.01 : p.size * p.hero.thick;
  p.course ??= null;
  // everybody watches for everybody
  p.watch = (p.watch ?? 0) - dt;
  if (p.watch <= 0) {
    p.watch = 0.2;
    const { by } = life.hunt;
    const bird = life.all.find((c) => c.air && !c.keep && c.y < 7 && c.y > 0.4 && c.s.eats.has?.(p.id) && flat(c, p) < 3.2);
    const near = by && ['stalk', 'set', 'rush'].includes(by.hunts) && flat(by, p) < 11 ? by : bird;
    if (near && life.time > (p.quiet ?? 0)) { p.quiet = life.time + 7; life.colony?.alarm(near.x, near.z, 16, 5); p.on('shadow', near); }
  }
  if (life.colony) life.colony.season = life.hour > 15 && life.hour < 20.2 ? 0.75 : 0.22; // they wave most at the low tide of the afternoon
  // the first water of the flood brings new food, and takes the balls away
  if (home.h < 0 && p.eaten.size) p.eaten.clear();
  p.say = (p.say ?? 0) - dt;
  if (!p.den && p.say <= 0) {
    const from = flat(p, home);
    if (from > FAR) { p.say = 9; p.on('lost', { way: paces(p, home) }); } else if (home.h < 0.10 && home.h > -0.05 && dry(life, life.hour + 0.25) > dry(life, life.hour) + 0.004) { p.say = 14; p.on('flood'); }
  }
}

// ---- the day ----
const above = (at, up) => ({ x: at.x, y: at.y + up, z: at.z });
const door = (p) => (p.den ? null : { x: p.home.x, y: p.home.h + 0.035, z: p.home.z });
const goals = {
  eat: {
    step(story) { const { player: p, goal } = story; goal.from ??= p.sifted; goal.have = p.sifted - goal.from; if (goal.have >= goal.need) story.done(); },
    mark({ player: p, idle, life }) {
      if (p.den) return { x: p.home.x, y: p.home.h + 0.035, z: p.home.z };
      if (idle < 14) return null;
      const at = life.land.find(life.rnd, p.home.x, p.home.z, 0.1, 1, (h) => h > 0 && h < 0.12, 30);
      return at && above({ ...at, y: at.h }, 0.05);
    },
  },
  haul: {
    step(story) { const { player: p, goal } = story; goal.from ??= p.hauled; p.home.each = (DEEP - FALLEN) / goal.need; goal.have = p.hauled - goal.from; if (goal.have >= goal.need) story.done(); },
    mark: ({ player: p }) => (p.load ? null : door(p)),
  },
  guard: {
    step(story) { const { player: p, goal } = story; if (goal.won) { story.done(); return; } if (!p.foe && !goal.came) { goal.came = true; p.foe = rival(p); p.on('rival', p.foe); } goal.have = p.foe ? Math.min(0.99, p.foe.k) : 0; if (goal.came && !p.foe) goal.won = true; },
    mark: ({ player: p }) => (p.foe && !p.den && flat(p, p.foe) > REACH * 2 ? above(p.foe, 0.05) : null),
  },
  shut: {
    /** The water comes over the door and goes again. Whoever stays out there and lives has come through it too. */
    step(story) {
      const { player: p, goal, life: { hour } } = story;
      if (p.den?.plug >= 1 && p.den.h < 0) p.through = true;
      goal.have = p.through ? 0.5 + 0.5 * smooth(11, 17.4, hour) : 0;
      if ((p.through && p.home.h > 0.02 && hour > 15) || (hour > 17.8 && p.home.h > 0.02)) { p.on('ebb'); story.done(); }
    },
    mark: ({ player: p }) => door(p),
  },
  court: {
    step(story, dt) {
      const { player: p, goal } = story;
      if (p.home.h < 0.03) return;
      p.she ??= female(p);
      const c = p.she;
      if (!goal.came && c.k > 0.55 && goal.rival) { goal.came = true; p.foe = rival(p); p.on('rival', p.foe); }
      if (!p.foe && c.k < 1) c.k = Math.max(0, c.k - dt * 0.006);
      if (c.k >= 1 && !goal.told) { goal.told = true; goal.hint = 'She likes your wave. Go down into your hole, and she comes after you.'; story.on('goal', goal); }
      goal.have = Math.min(0.95, c.k * 0.7 + (c.down > 0 ? 0.25 : 0));
      goal.near = c.down > 0.15 && p.den ? (goal.near ?? 0) + dt : 0;
      if (goal.near > 2.5) { story.life.stats.pairs = (story.life.stats.pairs ?? 0) + 1; p.on('pair', c); story.done(); }
    },
    mark: ({ player: p }) => { if (p.foe) return p.den || flat(p, p.foe) > REACH * 2 ? above(p.foe, 0.05) : null; if (p.she?.k >= 1 || p.claw < 0.6 || flat(p, p.home) > 0.3) return door(p); return p.den ? { x: p.home.x, y: p.home.h + 0.035, z: p.home.z } : null; },
  },
  bed: { mark: ({ player: p }) => door(p) },
};

const plan = (n) => {
  const food1 = eat(n + 4, `Leave ${n + 4} little balls of sand`, 'Eat: your small claw brings sand to your mouth. You sift out the food and drop the rest as a ball. Then move on to fresh sand.');
  const haul = { kind: 'haul', need: Math.min(n, 5), text: `Carry ${Math.min(n, 5)} loads of sand out of your hole`, hint: 'The last tide washed sand into your hole. Go down to its end, dig, and carry the sand out.', nice: 'Deep enough' };
  const shut = { kind: 'shut', need: 1, text: 'Shut your door before the tide comes', hint: 'The water rises until it covers your hole. Go in and close the door with a plug of sand.', nice: 'The tide has gone' };
  const court = { kind: 'court', need: 1, rival: n > 3, text: 'Wave until a female follows you', hint: 'Stand at your hole and wave. Wait until the claw is down, then wave again at once: that is the beat she likes.', nice: 'She likes your hole' };
  const guard = { kind: 'guard', need: 1, text: 'Keep your hole', hint: 'Another male wants your hole. Go to him, and push claw against claw.', nice: 'Still yours' };
  const night = bed('Shut your door for the night', 'Go down into your hole when the sun sets, and close the door.');
  return n % 2 ? [food1, haul, shut, court, night] : [food1, guard, shut, court, night];
};

/** Hours for each second. A tide is long and a crab is small: outside the day goes slowly, behind the plug it flies. */
function pace(story, hour) {
  const { player: p, goal } = story;
  if (p.den?.plug >= 1) {
    if (p.den.h < SHUT) return 1 / 4.5;
    if (goal?.kind === 'shut') return 1 / 3;
    if (goal?.kind === 'bed' && !story.empty) return hour < 20.1 && hour > 12 ? 1 / 4 : 1 / 30;
  }
  if (goal?.kind === 'shut') return 1 / 24;
  return 1 / 42;
}

// ---- what is seen and heard ----
function heard(what, data, p, game) {
  const { sound, effects, ui, tell, follow, g } = game;
  const sand = (loud = 0.12, long = 0.16) => sound.burst({ type: 'bandpass', from: 2600, to: 1300, q: 0.6, long, loud, attack: 0.02 });
  const says = {
    sifted: 'You have eaten here already. Go on to fresh sand.', wet: 'Too deep to eat here. Go where the sand looks out of the water.', weary: 'Your claw is tired. Rest a little, or eat.', clawless: 'Without your great claw you cannot wave. It grows again in your hole, behind the closed door.',
    listen: 'You sit behind your plug. Out there the fish swim over your door.', loaded: 'You carry sand. Bring it out and leave it on the flat.', deepest: 'Your hole is deep enough. About a foot of sand lies over you.', deeper: 'Go down to the end of your hole and dig there.', flooded: 'The water still stands over your door. Wait until it has gone.',
  };
  if (says[what]) { ui.hint(says[what], { long: 3600 }); return true; }
  if (what === 'scoop') { sand(0.07, 0.08); return true; }
  if (what === 'ball') { g.people.crab?.flat.drop(data.x, data.z, data.r, p.doors); sound.burst({ from: 900, to: 500, long: 0.05, loud: 0.08 }); return true; }
  if (what === 'wave') { sound.burst({ type: 'lowpass', from: 500, to: 260, long: 0.35, loud: 0.09, attack: 0.12 }); if (data.good) { sound.tone(430 + 45 * Math.min(data.row, 7), 440 + 45 * Math.min(data.row, 7), 0.16, 0.07, 0.05, 'triangle'); if (p.she && !p.foe) effects.signs('heart', p.she.x, p.she.y + 0.03, p.she.z, 0.006, 1); } if (data.away) tell('away', 'Wave at your own hole. She wants to see where you live.'); return true; }
  if (what === 'shove') { sound.burst({ from: 2100, to: 1100, long: 0.06, loud: 0.3 }); follow.shake = 0.4; return true; }
  if (what === 'won') { sound.chime(2); ui.hint('He gives up and looks for another hole. Claw against claw, you were the stronger one.', { long: 6000 }); return true; }
  if (what === 'rival') { sound.sting(); ui.hint('Another male comes for your hole. Go up to him and push him away.', { bad: true, long: 5000 }); return true; }
  if (what === 'follows') { sound.chime(1); return true; }
  if (what === 'pair') { sound.chime(3); effects.signs('heart', data.x, data.y + 0.03, data.z, 0.008, 4); ui.hint('She stays. Fiddler crab eggs need about two weeks. Then the young swim off at night, with a high tide.', { long: 7500 }); return true; }
  if (what === 'shadow') { sand(0.3, 0.3); tell('shadow', 'Look, everybody is gone! When your neighbors vanish, run home too.', { bad: true, long: 5000 }); return true; }
  if (what === 'shed') { sound.snap(); ui.hint('You let go of your claw, and the hunter is left with it. Run home! It grows again when you shed your shell.', { bad: true, long: 7000 }); return true; }
  if (what === 'grown') { sound.chime(2); ui.hint('Your new claw is out, on the same side as the old one. It is a little smaller and lighter.', { long: 6500 }); return true; }
  if (what === 'lost') { ui.hint(`${data.way} from home. That is too far to run when a bird comes.`, { bad: true, long: 4200 }); return true; }
  if (what === 'flood') { ui.hint('The tide is coming in. Go home and close your door.', { bad: true, long: 4200 }); return true; }
  if (what === 'gush') { sound.splash(0.2); ui.hint('Water runs into your hole! You push sand into the door as fast as you can.', { bad: true, long: 4500 }); return true; }
  if (what === 'plugged') { sand(0.2, 0.4); tell('plugged', 'A plug of wet sand closes the door. Now the sea may come.', { long: 5500 }); return true; }
  if (what === 'ebb') { ui.hint('The flat lies free again, and the tide has brought new food. Open your door.', { long: 5500 }); return true; }
  if (what === 'enter' || what === 'leave') { sand(0.14, 0.2); if (what === 'leave') follow.free = 9; return true; }
  if (what === 'dash') { sand(0.16, 0.12); return true; }
  return ['dig', 'dug', 'plug', 'opened', 'deep'].includes(what);
}

/** Something as tall as a tower close in front of him: how high he has to look to see its top, as an angle. */
function tower(p, view, people) {
  let most = 0;
  const see = (x, z, top) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 4 && top > 0.25 && Math.abs(around(view, Math.atan2(x - p.x, z - p.z))) < 0.7) most = Math.max(most, Math.atan2(top, d)); };
  p.life.all.forEach((c) => see(c.x, c.z, c.under ? 0 : c.y - p.y + (p.life.herd.kinds[c.s.id]?.head.high ?? 0) * c.size));
  people.walkers.forEach((c) => { if (!c.away) see(c.x, c.z, 1.7); });
  return clamp(most * 0.6, 0, 0.36);
}

function show(dt, p, game) {
  const { g, follow, view, ui, onScreen } = game;
  if (!g.people.crab) {
    g.people.crab = { flat: new Flat(view, g.people), side: new Inside(view, g.people), strewn: false };
    g.people.group.addEventListener('removed', () => ui.mark('home', null));
  }
  const { flat: fine, side } = g.people.crab;
  const { colony } = p.life;
  if (!g.people.crab.strewn && colony?.list && p.home.h > 0) { g.people.crab.strewn = true; fine.strew(p.doors, g.seed); }
  if (p.home.h < 0.05) fine.wash();
  p.doors[0] = [p.home.x, p.home.z, p.home.r, p.home.plug];
  const from = flat(p, p.home);
  fine.show(p, p.doors, !p.den && from > 0.06 ? { x: p.home.x, z: p.home.z, show: smooth(0.06, 0.14, from) } : null, smooth(FAR * 0.6, FAR, from));
  view.small?.(true);
  ui.mark('home', p.den ? null : onScreen({ x: p.home.x, y: p.home.h + 0.02, z: p.home.z }, 0), paces(p, p.home));
  const cut = !view.xr;
  side.open(p.den && cut ? p.den : null, p.lift, p.doors.slice(1).map(([x, z,, plug]) => ({ x, z, plug })));
  if (p.den && cut) {
    follow.view = side.look(dt, p.down);
    Object.assign(follow, { free: 0, heed: 0 });
    view.under = p.den.h < -0.02; // eslint-disable-line no-param-reassign
    return;
  }
  view.camera.near = 0.014; // eslint-disable-line no-param-reassign
  if (view.frame % 6 === 0) p.high = tower(p, follow.view, g.people);
  follow.heed = damp(follow.heed ?? 0, p.high ?? 0, 1.4, dt);
  // the eye turns slowly to where he goes, for he himself walks sideways
  if (follow.free > 1.2 && p.v > 0.03 && p.course !== null) { const d = around(follow.view, p.course); follow.view += d * (1 - Math.exp(-dt * 0.8 * clamp(1.7 - Math.abs(d) * 0.6))); }
}

/** The eye is a person's again, and the sea stands still. */
function gone(p, { g, view, ui }) {
  if (p.den) leave(p);
  p.tone = 1;
  p.life.colony = null;
  p.life.tide?.end();
  [p.she, p.foe].forEach((c) => { if (c && p.life.all.includes(c)) p.life.all.splice(p.life.all.indexOf(c), 1); });
  if (!g.people?.crab) return;
  g.people.crab.flat.hide();
  g.people.crab.side.open(null);
  view.small?.(false);
  ui.mark('home', null);
}

export default {
  name: 'Sand fiddler crab', lives: 'Waves its giant claw and lives by the tide.',
  size: 1, main: ['claw', 'Wave'], back: 0.165, up: 0.052, look: 0.014, gap: 0.014, skin: 0.016, loose: true,
  land: WALK, water: 0.1, turn: 7, reach: 0.02, lunge: 0, cone: 1, width: 0.012, deepest: -0.75,
  clip: 'scoop', hit: 0.5, over: 0.9, meal: 1, hunger: 1 / 420, near: { all: 0.8, soar: 0.9 },
  front: 0.016, thick: 0.02, wide: 0.02, push: 0.02, wake: 0, mouth: () => [0.012, 0.006, 0.2], home: 'burrow',
  fears: 'Rails, ibises, herons, gulls, raccoons and blue crabs', flight: 'Run for your hole!',
  begin: 7, bed: [20.1, 6.4],
  plan, goals, pace, press, steer, needs, sense, heard, show, buttons, born, pose, coat, sheds, gone, floor: (p, x, z) => p.land.height(x, z) + p.lift(x, z),
  rests: ({ player: p }) => Boolean(p.den) && p.den.plug >= 1 && p.state === 'free',
  hunted: 2.8, paces, film, crumbs: (p) => (p.sifted ? [p.sifted, `Algae and tiny bits of food from ${p.sifted} balls of sand.`] : undefined),
  icons: {
    claw: '<path d="M8 21c-3-2-4-6-3-9 1-2 3-3 5-3 0-3 2-6 6-7-2 3-2 5-1 7 2-1 4-1 6 1-2 0-4 1-5 3-1 4-4 7-8 8z"/>',
    push: '<path d="M2 12h7M22 12h-7M6 8l4 4-4 4M18 8l-4 4 4 4"/>',
    sand: '<path d="M3 19h18M6 19c0-3 2-5 4-5s4 2 4 5M15 15a1.500 1.500 0 1 0 .01 0M18 17.500a1 1 0 1 0 .01 0M10 11V4M7 7l3-3 3 3"/>',
    hole: '<path d="M2 10h6c1 0 2 1 2 3 0 4 2 7 6 7s4-4 1-5c-2-1-3-2-3-4 0-1 1-1 2-1h6"/>',
    plug: '<path d="M2 9h6c1 0 2 1 2 3v8M22 9h-6c-1 0-2 1-2 3v8M8.500 7.500a3.500 3.500 0 1 1 7 0c0 2-1 4-3.500 4s-3.500-2-3.500-4z"/>',
    dig: '<path d="M4 20c2-4 5-5 8-5s6 1 8 5zM7 4c0 3 1 5 3 7M10 3.500c0 3 .5 5 1.500 7M13.500 3.500c.5 3 0 5-.5 7.500"/>',
  },
  lessons: { marsh: ['Oil in the mud', 'In 2010 an oil well in the Gulf broke open, and oil washed into marshes west of here. There, scientists counted only about six fiddler crab holes for every ten in clean marsh. The crabs can only come back fully when the marsh plants do.', 'sand_fiddler_crab'] },
  changed: 'Nobody can see the dots that lead the fiddler crab home. They stand for the steps it counts. In truth its hole is dark, a new claw takes far longer to grow, and neighbors stay down longer after a scare. The tide is the same every day here, and behind the closed door the hours fly.',
  ends: {
    dry: () => ['Your gills dried out', 'A fiddler crab breathes with gills, and they work only while they are wet. Damp sand near the water is enough, or the end of your hole.'],
  },
};
