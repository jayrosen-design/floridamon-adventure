// The Florida panther creeps up on deer, springs from close by, hides what it cannot finish under leaves and brings its kittens to the food.
// p.low: it crouches while the second button is held. p.kill: the deer it caught, how often it ate from it and raked leaves over it. p.den, p.kittens: its young wait there.
import { U } from '../light.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, smooth, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import Heap from './leaves.js';

const SPRING = 4.6; // the longest leap at prey: 15 feet
const RUSH = 11.5; // m/s, for a moment
const DEEP = -0.46; // here it has to swim
const FULL = 3; // meals from a deer in one night, and rakes to cover the rest
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- the young ----
const KITTEN = {
  id: 'florida_panther_kitten', kind: 'walk', wet: true, fearless: true, zone: [-9, 9], like: [0, 2], walk: 1.25, run: 3.4, swim: 1.1, sight: 4, far: 26, feed: 0, reach: 0.4, eats: new Set(), size: [0.94, 1.06],
  way: {
    /** Sleeps in the den until it is called, then stays with its mother. c.at: a place at the food. */
    think(life, c) {
      const to = c.at ?? c.follow;
      const near = to && flat(c, to) < (c.at ? 0.4 : c.gap + 0.6);
      const lies = c.asleep || (near && c.follow?.state === 'sleep');
      if (lies || (c.at && near)) { Object.assign(c, { state: 'eat', t: 9, goal: null }); life.play(c, lies ? 'sleep' : 'eat'); if (!lies) c.yaw = Math.atan2(c.food.x - c.x, c.food.z - c.z); return true; }
      if (c.state === 'eat') c.state = 'idle';
      if (c.at) { c.goal = c.at; c.state = 'go'; c.hurry = 0.6; } else life.follow(c);
      return true;
    },
    step(life, c, dt) {
      const swims = life.swims(c);
      life.walk(c, dt, Math.min(KITTEN.run, (swims ? KITTEN.swim : KITTEN.walk) * (1 + (c.hurry ?? 0) * 1.3)));
      life.land.clearOf(c, 0.08);
      c.y = damp(c.y, life.level(c), swims ? 3 : 14, dt);
      life.lean(c, dt);
      life.step(c, dt, c.v > 1.3);
    },
  },
};

/** A place for each kitten in the den. */
const nests = ({ land, den }) => [2.2, 4.0].map((a) => { const at = { x: den.x + Math.cos(a) * 0.55, z: den.z + Math.sin(a) * 0.55, yaw: a + 2.2 }; land.clearOf(at, 0.3); at.h = land.height(at.x, at.z); at.y = at.h; return at; });

/** The kittens lie in the thicket where the night begins. Their body is loaded only for a panther. */
function litter(p) {
  const { life } = p;
  const lay = () => { p.kittens = nests(p).map((at) => life.add(KITTEN, at.x, at.z, { keep: true, young: true, asleep: true, gap: 1.5, yaw: at.yaw })); p.on('kittens'); };
  if (life.herd.open) life.herd.open([KITTEN.id]).then(lay, () => {}); else lay(); // without a screen there is nothing to load
}

// ---- hiding ----
/** How well plants hide it here, 0 to 1: tall grass, palmetto, ferns. */
function cover({ x, z, life, land }) {
  const { kinds } = life.flora;
  const wide = Object.fromEntries(kinds.map((k) => [k.id, k.wide]));
  const plants = life.tops(x, z, 2.4, (k) => !k.float && k.top > 0.6 && k.top < 3.2 && k.wide > 0.6);
  return clamp(Math.max(land.coverAt(x, z, 0), plants.reduce((sum, t) => sum + (t.y - t.h > 0.4 ? clamp(1.5 - t.d / wide[t.id]) : 0), 0)));
}

/** A mother moves her young when she hunts far away: they wait in the best thicket near the kill, not at the other end of the forest. */
function settle(p, rnd) {
  const { life, land, kill, kittens = [] } = p;
  if (flat(p.den, kill) < 60) return;
  const spots = Array.from({ length: 24 }, () => land.find(rnd, kill.x, kill.z, 35, 55, (h) => h > 0.15, 40) ?? land.find(rnd, kill.x, kill.z, 55, 110, (h) => h > 0.15, 40)).filter(Boolean).map((at) => ({ ...at, cover: cover({ ...at, life, land }) }));
  if (!spots.length) return;
  p.den = spots.reduce((a, b) => (b.cover > a.cover ? b : a));
  nests(p).forEach((at, i) => { if (kittens[i]) Object.assign(kittens[i], at); });
}

/** Whoever might be eaten grows wary: first it lifts its head and stares, then it runs. A panther that freezes in time is forgotten. */
function watch(p, dt) {
  const { life } = p;
  p.watched = null;
  life.all.forEach((c) => {
    if (!c.alive || c.keep || c.s.kind !== 'walk' || c.s.sight < 8 || !p.s.eats.has(c.s.id)) return;
    const d = flat(c, p);
    if (c.state === 'flee') {
      if (!c.gone && d < c.s.sight * 2) { // it runs far and is lost for a while, and the others run with it
        const a = Math.atan2(c.x - p.x, c.z - p.z) + life.rnd.range(-0.4, 0.4);
        Object.assign(c, { gone: { x: c.x + Math.sin(a) * 55, z: c.z + Math.cos(a) * 55, t: life.rnd.range(4, 6) }, stare: false, wary: 0.4 });
        life.all.forEach((o) => { if (o !== c && o.alive && !o.keep && o.s === c.s && o.state !== 'flee' && flat(o, c) < 14) life.flee(o, p); });
      }
      if (c.gone?.t > 0) { c.gone.t -= dt; c.goal = c.gone; c.t = Math.max(c.t, c.gone.t); } // a new fright would send it only a short way
      return;
    }
    c.gone = null;
    const far = c.s.sight * p.seen * 1.8;
    c.wary = clamp((c.wary ?? 0) + dt * (d < far ? 0.15 + 0.9 * (1 - d / far) : -0.35));
    if (c.wary >= 1) { life.flee(c, p); return; }
    if (!c.stare && c.wary > 0.5) { c.stare = true; p.on('stare', c); } else if (c.stare && c.wary < 0.2) c.stare = false;
    if (c.stare) {
      Object.assign(c, { state: 'idle', goal: null, t: 0.6 });
      c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 2 * dt);
      if (!p.watched || d < flat(p.watched, p)) p.watched = c;
    } else if (c.state === 'sleep' && c.s.grazes) { c.state = 'graze'; life.play(c, 'eat'); c.t = life.length(c, 'eat'); } // deer feed by night as well
  });
}

/** Low, slow and among leaves it is hard to see; standing still is best. */
function hide(p, dt) {
  p.look = (p.look ?? 0) - dt;
  if (p.look <= 0) { p.look = 0.2; p.cover = cover(p); }
  const pace = clamp(p.v / (p.low ? p.hero.creep : p.hero.land));
  let seen = p.low ? 0.17 + 0.27 * pace : 0.34 + 0.62 * pace;
  if (p.run > 0 || p.state === 'leap') seen = 1.25;
  if (p.h < -0.06) seen *= 1 + 0.35 * pace; // splashes
  seen *= (1 - (p.low ? 0.6 : 0.3) * p.cover) * (1 - 0.25 * (1 - U.uDay.value));
  p.sight = damp(p.sight ?? 0.4, seen, seen > (p.sight ?? 0) ? 6 : 3, dt);
  p.seen = p.sight;
}

// ---- hunting ----
/** Prey within reach of a bite, or of a leap from the crouch. With a deer in store it leaves the others alone. */
function sense(p) {
  const { hero } = p;
  const far = p.low ? SPRING + 1.2 : hero.reach + hero.lunge;
  let best = far * 1.4;
  p.life.all.forEach((c) => {
    if (!p.can(c) || c.air || (p.kill && c.s.feed > 0.8)) return;
    const d = flat(c, p) - c.size * 0.2;
    const off = Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z)));
    if (d < best && off < (d < 1.4 ? 1.7 : hero.cone)) { best = d; p.target = c; }
  });
  if (p.target) p.target.glow = best < far && !p.target.stare ? 1 : 0.35; // bright means now: not while it looks this way
}

function spring(p) {
  const c = p.target;
  const d = Math.min(SPRING, Math.max(1.2, flat(c, p) - 0.7));
  const time = 0.36 + 0.055 * d;
  Object.assign(p, { state: 'leap', t: 0, prey: c, span: time, v: d / time, vy: 4.9 * time + 0.5, yaw: Math.atan2(c.x - p.x, c.z - p.z), rest: Math.max(0, p.rest - 0.1) });
  if (c.stare) p.life.flee(c, p); else if (c.state !== 'flee') c.brain = Math.max(c.brain, time * 0.8); // one that saw it coming runs at once, a surprised one needs a moment
  p.life.play(p, 'leap', 0, true);
  p.on('leap');
}

/** The deer falls over its feet, so that its body comes to lie at x, z. It is too much to swallow and stays there. */
function lay(p, c, x, z, yaw, t = 0) {
  const high = 0.75 * c.size;
  Object.assign(c, { keep: true, alive: false, yaw, pitch: 0, glow: 0, v: 0, bend: 0 });
  p.kill = { c, x, z, h: p.land.height(x, z), yaw, t, from: { x: c.x, z: c.z }, to: { x: x - Math.cos(yaw) * high, z: z + Math.sin(yaw) * high }, meals: 0, rakes: 0 };
}

function fell(p) {
  const { p: c } = p.held;
  p.held = null;
  lay(p, c, p.x + Math.sin(p.yaw) * 1.05, p.z + Math.cos(p.yaw) * 1.05, p.yaw + 1.35);
  p.life.play(c, 'run', 0.3);
  p.life.all.push(c);
}

function grab(p) {
  p.strike();
  if (p.held?.p.s.feed > 0.8) fell(p);
}

/** Through the air at the prey. It can steer only a little. */
function fly(p, dt) {
  const { prey } = p;
  if (prey?.alive) p.yaw = turnTo(p.yaw, Math.atan2(prey.x - p.x, prey.z - p.z), 2.5 * dt);
  p.vy -= 9.8 * dt;
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.y += p.vy * dt;
  p.land.clearOf(p, 0.15);
  p.h = p.land.height(p.x, p.z);
  p.phase = clamp(p.t / p.span);
  p.pitch = damp(p.pitch, clamp(-p.vy * 0.11, -0.4, 0.4), 9, dt);
  const near = prey?.alive && flat(prey, p) < 1.15;
  const down = p.vy < 0 && p.y <= Math.max(p.h, DEEP);
  if (!near && !down) return;
  Object.assign(p, { state: 'attack', t: 0, done: true, vy: 0, v: p.v * 0.3 });
  p.life.play(p, 'bite', 0.2, true);
  grab(p); // or it lands beside it
}

// ---- moving ----
function steer(p, dt, way, push) {
  const { hero, life, land } = p;
  // the eye comes down with it
  [['up', 1.22, 0.86], ['back', 3.5, 3.0], ['look', 0.66, 0.42]].forEach(([k, high, low]) => { hero[k] = damp(hero[k], p.low ? low : high, 4, dt); });
  if (p.state === 'leap') { fly(p, dt); return; }
  const { clips } = life.herd.kinds[p.id].head;
  p.h = land.height(p.x, p.z);
  const swims = p.h < DEEP;
  if (swims || p.state === 'sleep') p.low = false;
  p.lowFor = (p.lowFor ?? 0) + dt;
  let want = push * (p.low ? hero.creep : p.run > 0 ? RUSH : hero.land) * (1 - 0.5 * smooth(0, DEEP, p.h)) * (p.sick > 0 ? 0.6 : 1) * (p.rest < 0.08 ? 0.6 : 1); // eslint-disable-line no-nested-ternary
  if (p.state === 'attack') {
    if (!p.done && p.prey?.alive) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 9 * dt);
    want = p.t < hero.hit && !p.done ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) grab(p);
    if (p.t > hero.over) p.state = 'free';
  } else if (p.state !== 'free') want = 0;
  else if (way === null) want = 0;
  else {
    p.yaw = turnTo(p.yaw, way, hero.turn * (p.low ? 0.6 : 1) * dt * (0.45 + 0.55 * push));
    want *= clamp(1.25 - Math.abs(around(p.yaw, way)) * 0.55, 0.2, 1);
  }
  p.v = damp(p.v, want, p.state === 'attack' ? 14 : want > p.v ? 5 : 8, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  land.clearOf(p, hero.width);
  p.h = land.height(p.x, p.z);
  p.y = damp(p.y, Math.max(p.h, DEEP), swims ? 4 : 16, dt);
  life.lean(p, dt);
  // what its body does
  if (p.state === 'attack' || p.state === 'call') { life.advance(p, dt / clips[p.clip].seconds); return; }
  if (p.state === 'meal' || p.state === 'rake') {
    life.advance(p, dt / clips[p.clip].seconds);
    if (p.t > (p.state === 'meal' ? 2.6 : 1.95)) { const { state } = p; p.state = 'free'; if (state === 'meal') { p.kill.meals += 1; p.food = Math.min(1, p.food + 0.24); } else p.kill.rakes += 1; }
    return;
  }
  const moves = p.v > 0.09 || swims;
  let clip = p.low ? 'crouch' : 'idle';
  if (p.state === 'sleep') clip = 'sleep'; else if (moves) clip = p.low ? 'stalk' : p.v > 4.2 ? 'run' : 'move'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  const k = clips[clip];
  life.advance(p, (dt / k.seconds) * (moves && k.speed ? clamp(p.v / (k.speed * p.size), 0.5, 2.8) : 1));
}

/** Second button: down to crouch, up to leap at prey, and a short tap to sprint. Main button at the deer: eat, then rake leaves over it. */
function press(p, input) {
  const { kill, life } = p;
  if (input.took('second')) { p.low = true; p.lowFor = 0; }
  if (p.low && !input.held.second) {
    p.low = false;
    if (p.target) { spring(p); return true; }
    if (p.lowFor < 0.3 && p.rest > 0.25) { p.run = 1.6; p.on('run'); }
  }
  if (!kill || flat(kill, p) > 2 || (p.target?.glow === 1)) return false;
  const next = kill.meals < FULL ? 'meal' : kill.rakes < FULL && 'rake';
  if (!next) return false;
  if (!input.took('main')) return true;
  if (next === 'meal') kill.rakes = 0; // what lay under leaves is laid open again
  Object.assign(p, { state: next, t: 0, low: false, yaw: Math.atan2(kill.x - p.x, kill.z - p.z) });
  life.play(p, next === 'meal' ? 'eat' : 'rake', next === 'meal' ? 0.16 : 0);
  p.on(next, kill.c);
  return true;
}

function needs(p, dt) {
  const { kill } = p;
  hide(p, dt);
  watch(p, dt);
  if (p.run > 0) p.rest = Math.max(0, p.rest - dt * 0.2); else if (p.v < 1) p.rest = Math.min(1, p.rest + dt * 0.02); // a sprinter is out of breath at once
  if (!kill) return;
  if (kill.meals) p.food = Math.min(1, p.food + dt * p.hero.hunger * 0.6); // a big kill lasts for days
  kill.t += dt;
  const { c, from, to } = kill;
  const down = smooth(0, 0.45, kill.t);
  c.roll = -1.5 * down;
  c.x = from.x + (to.x - from.x) * down;
  c.z = from.z + (to.z - from.z) * down;
  c.h = kill.h;
  c.y = c.h + 0.13 * c.size * down;
}

// ---- the night's work ----
const goals = {
  deer: {
    step(story) {
      const { player: p, life } = story;
      const ran = life.all.some((c) => c.s.id === 'white_tailed_deer' && c.state === 'flee' && flat(c, p) < 28);
      if (ran && !p.ran && !p.kill) p.on('spooked');
      p.ran = ran;
      if (p.kill) { story.goal.have = 1; story.done(); }
    },
    /** Ears and nose tell where the deer are, until they can be seen. */
    mark({ player: p, life }) {
      const near = life.all.filter((c) => c.alive && !c.keep && c.s.id === 'white_tailed_deer').sort((a, b) => flat(a, p) - flat(b, p))[0];
      return near && flat(near, p) > 14 ? { x: near.x, y: near.y + 1.2, z: near.z } : null;
    },
  },
  cache: {
    step(story) {
      const { player: p, life, goal, rnd } = story;
      if (!p.kill) { // what was left last night
        const at = life.land.find(rnd, p.x, p.z, 30, 50, (h) => h > 0.1, 200) ?? p;
        lay(p, life.add(SPECIES.white_tailed_deer, at.x, at.z, { clip: 'run', phase: 0.3 }), at.x, at.z, rnd() * 6, 9);
        p.kill.rakes = FULL;
      }
      const { meals, rakes } = p.kill;
      goal.have = meals + (meals < FULL ? 0 : rakes);
      if (goal.have >= goal.need) story.done();
    },
    mark: ({ player: p, player: { kill } }) => (kill && flat(kill, p) > 1.8 ? { x: kill.x, y: kill.h + 0.9, z: kill.z } : null),
  },
  family: {
    step(story, dt) {
      const { player: p, goal, rnd } = story;
      const { kill, kittens = [] } = p;
      if (!goal.near) { goal.near = true; settle(p, rnd); }
      if (!p.led) { if (p.state === 'call' && flat(p, p.den) < 12) { p.led = true; goal.have = 0.4; kittens.forEach((c) => { c.asleep = false; c.follow = p; }); } return; } // eslint-disable-line no-param-reassign
      kittens.forEach((c, i) => {
        c.lost = flat(c, p) > 16 ? (c.lost ?? 0) + dt : 0; // eslint-disable-line no-param-reassign
        if (c.lost > 8) { const a = p.yaw + Math.PI + rnd.range(-0.5, 0.5); Object.assign(c, { x: p.x + Math.sin(a) * 9, z: p.z + Math.cos(a) * 9, lost: 0 }); } // it catches up from behind
        if (flat(c, kill) < 5 && flat(p, kill) < 5) { const a = kill.yaw + (i ? 1.1 : -1.1); c.food = kill; c.at = { x: kill.x + Math.sin(a) * 0.85, z: kill.z + Math.cos(a) * 0.85 }; } // eslint-disable-line no-param-reassign
      });
      const fed = kittens.every((c) => c.at && c.state === 'eat');
      if (fed) goal.have = Math.min(1, goal.have + dt * 0.12);
      if (goal.have >= 1) { kittens.forEach((c) => { c.at = null; }); story.done(); } // eslint-disable-line no-param-reassign
    },
    mark({ player: p }) { const at = p.led ? p.kill : p.den; return flat(at, p) > 3 ? { x: at.x, y: p.land.height(at.x, at.z) + 0.9, z: at.z } : null; },
  },
  bed: { mark: ({ player: p }) => (p.cover > 0.5 ? null : { x: p.den.x, y: p.land.height(p.den.x, p.den.z) + 0.9, z: p.den.z }) },
};

const plan = (n) => [
  ...(n > 3 ? [eat(n - 2, `Catch ${n - 2} snacks`, 'Raccoons and rabbits are only a bite, and they run early. Hold Crouch, creep close, then let go to leap.')] : []),
  n === 4
    ? { kind: 'cache', need: FULL * 2, text: 'Go back to your deer', hint: 'It still lies under the leaves. Eat, then cover the rest again.', nice: 'Hidden again' }
    : { kind: 'deer', need: 1, text: 'Stalk a deer', hint: 'Hold Crouch and stay in the grass. When the deer looks up, freeze. Let go to leap.', nice: 'Caught' },
  ...(n === 4 ? [] : [{ kind: 'cache', need: FULL * 2, text: 'Eat, then cover the rest', hint: 'Eat your fill beside the deer. Then rake leaves over it and come back later.', nice: 'Hidden under leaves' }]),
  { kind: 'family', need: 1, text: 'Fetch your kittens', hint: 'They wait hidden in the den. Go there and call.', nice: 'Everyone is fed' },
  bed('Sleep in a thicket', 'Day is for sleeping. When the sky turns light, lie still in palmetto, ferns or tall grass.'),
];

// ---- what is seen and heard ----
/** Bits of dry leaves and grass fly up. */
const crumbs = (effects, x, y, z, n) => { for (let i = 0; i < n; i += 1) effects.add('dust', x + (Math.random() - 0.5) * 0.6, y + 0.05, z + (Math.random() - 0.5) * 0.6, { size: 0.02 + Math.random() * 0.025, vx: (Math.random() - 0.5) * 1.4, vy: 1 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 1.4, fall: 5, life: 0.4 + Math.random() * 0.4, tone: -0.6, strong: 2.6 }); };

function heard(what, data, p, game) {
  const { sound, effects, follow, ui, tell, meet, buzz } = game;
  const [x, z] = [p.x + Math.sin(p.yaw) * 0.7, p.z + Math.cos(p.yaw) * 0.7];
  const rustle = (wait, loud) => sound.burst({ type: 'highpass', from: 2600, to: 1500, long: 0.24, loud, wait, attack: 0.03 });
  if (what === 'kittens') meet(KITTEN.id); // they are its own, not a find
  else if (what === 'attack') sound.burst({ from: 700, to: 240, long: 0.14, loud: 0.3 }); else if (what === 'spooked') ui.hint(p.low ? 'It ran. Stop moving as soon as it looks up.' : 'It ran. Hold Crouch from farther away, and creep.', { long: 4500 });
  else if (what === 'leap') { sound.burst({ type: 'lowpass', from: 500, to: 160, long: 0.3, loud: 0.45 }); crumbs(effects, p.x, p.h, p.z, 8); } else if (what === 'stare') {
    sound.tone(140, 90, 0.12, 0.12);
    tell('stare', `The ${data.s.id === 'white_tailed_deer' ? 'deer' : 'animal'} looks up. Freeze until it looks away!`, { long: 4200 });
  } else if (what === 'miss') { crumbs(effects, p.x, p.h, p.z, 10); if (data) ui.hint(p.rest < 0.4 ? 'Missed, and out of breath. Lie low for a while.' : 'Missed. Now it is gone. Creep closer next time.'); } else if (what === 'meal') { [0.2, 0.32, 0.9, 1.02, 1.6, 1.74].forEach((wait) => sound.burst({ from: 760, to: 260, long: 0.1, loud: 0.3, wait })); buzz(20); } else if (what === 'rake') {
    [0.1, 0.72, 1.36].forEach((wait) => rustle(wait, 0.3));
    crumbs(effects, x, p.h, z, 24);
  } else if (what === 'call') { sound.voice(p.id, 0.15, 0, { most: 3 }); effects.signs('note', x, p.y + 0.8, z, 0.1, 3); } else return false;
  if (what === 'leap') follow.shake = 0.2;
  return true;
}

function show(dt, p, game) {
  const { g, ui, tell, ring, effects } = game;
  const night = 1 - U.uDay.value;
  // eyes that gather far more light than ours
  [U.uUp, U.uDown].forEach((u) => u.value.multiplyScalar(1 + 1.5 * night));
  U.uSunCol.value.multiplyScalar(1 + 0.5 * night);
  if (night > 0.9) tell('night', 'It is night. Your eyes gather light that people cannot see by.');
  if (p.kill) {
    const { kill } = p;
    kill.heap ??= new Heap(g.people.group, kill);
    kill.heap.update(dt, (kill.rakes + (p.state === 'rake' ? p.t / 1.95 : 0)) / FULL, flat(kill, p));
  }
  if (p.led && g.story.goal?.kind === 'family' && !p.told) {
    p.told = true;
    g.story.goal.text = 'Lead them to the deer';
    ui.goal(g.story.goal);
    ui.hint('Here they come! Lead them to the deer. They follow you, so do not hurry.', { long: 6000 });
    p.kittens?.forEach((c) => effects.signs('heart', c.x, c.y + 0.4, c.z, 0.08, 2));
  }
  if (p.h < -0.05 && p.v > 0.3 && g.life.view.frame % 8 === 0) ring(p.x + Math.sin(p.yaw) * 0.6, p.z + Math.cos(p.yaw) * 0.6, 0.22, -0.02);
}

export default {
  name: 'Florida panther', lives: 'Stalks deer at night, hides its food under leaves, raises spotted kittens.',
  size: 1.06, main: ['bite', 'Pounce'], back: 3.5, up: 1.22, look: 0.66, gap: 0.3,
  land: 2.4, water: 1.2, creep: 0.95, turn: 5, reach: 1.2, lunge: 1.5, cone: 1.0, width: 0.24,
  clip: 'bite', hit: 0.2, over: 0.62, meal: 0.3, hunger: 1 / 560, hunted: 3, // another panther is rare, even here
  near: { all: 1, soar: 1 },
  front: 0.7, thick: 0.18, wide: 0.5, push: 0.42, mouth: () => [0.72, 0.42, 1.5], call: 'call',
  fears: 'Cars, lost forest and hunger', flight: 'Leap away into the thicket.',
  rival: 'florida_panther', // a male
  begin: 19.3, bed: [6.5, 17], plan, goals, sense, press, steer, needs, heard, show,
  icons: {
    creep: '<path d="M2.500 15c2-4 5-5.500 9-5.200 3 .2 5.500-1.800 7.500-1.600 2 .2 2.700 2 2 3.300-.8 1.500-3 1.700-4.500 2.500M5.500 13v4.500M9.500 14v3.500M14 14v3.500M17 14v3.500M2.500 15c-.8 1.500-.6 2.800.5 3.500"/>',
    leaf: '<path d="M4 19c1-8 6-13.500 16-15 0 9.500-5 15-12.500 14.500M4 21c2-6 5.500-9.500 10-12"/>',
  },
  born(p) {
    p.hero = { ...p.hero }; // its own, because the eye moves with the crouch
    p.cover = 0;
    p.den = { x: p.x, z: p.z };
    litter(p);
  },
  buttons(p, story) {
    const near = p.kill && flat(p.kill, p) < 2;
    const done = near && p.kill.meals >= FULL;
    const main = !near || (done && p.kill.rakes >= FULL) ? ['bite', 'Pounce'] : done ? ['leaf', 'Cover', { want: true }] : ['bite', 'Eat', { want: true }]; // eslint-disable-line no-nested-ternary
    return { main, second: p.low && p.target ? ['leap', 'Leap', { want: p.target.glow === 1 }] : ['creep', 'Crouch', { want: !p.low && ((story.goal?.kind === 'deer' && p.life.all.some((c) => c.s.id === 'white_tailed_deer' && c.alive && !c.keep && flat(c, p) < 27)) || (story.goal?.kind === 'eat' && p.life.all.some((c) => c.alive && !c.keep && p.can(c) && flat(c, p) < 14))) }], extra: ['call', 'Call', { want: story.goal?.kind === 'family' && !p.led && flat(p, p.den) < 12 }], ready: 0 };
  },
  rests: ({ player: p }) => p.still > 1 && p.cover > 0.5,
  ends: {
    hunger: () => ['You ran out of strength', 'A mother with young needs a deer or a hog about twice a week. When forest is cut up by roads and houses, there are fewer to find.'],
    people: () => ['Someone shot you', 'Killing a Florida panther is a crime, and it still happens. Only about 120 to 230 grown ones are left. Whoever sees it can call Wildlife Alert, and that helps.'],
  },
};
