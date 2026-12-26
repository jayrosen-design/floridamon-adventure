// The marsh rabbit listens, freezes in cover and bolts for the water, where only its nose and eyes show. By night it builds a nest of grass and fur.
// p.cover: how well plants hide it, 0 to 1. p.sunk: how deep it hangs in the water, 0 to 1. p.heard: the hunter that its ears or its nose have found. p.foe: the one that is after it.
// p.nest: where its young lie, and how far it is built. p.load: grass in its mouth. p.wanted: it has to shake off a hunter, so they come at once.
import { U } from '../light.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import { bed, eat, mate } from './goals.js';
import { browse, pasture, shine } from './graze.js';
import Nest from './rabbit_nest.js';

const BOLT = [4.4, 1.8]; // m/s on land and in the water
const DEEP = -0.28; // enough water to vanish in
const SINK = 0.055; // m that it lets itself down in the water
const HIDDEN = 0.24; // from here on a hunter loses it, see chase() in life.js
const LOADS = 3; // mouthfuls of grass in a nest
const NEAR = 4; // m from the nest that are too near to sleep
const SNAKE = /cottonmouth|rattlesnake|python/;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const awake = ({ day }, hour) => !day || (day[0] < day[1] ? hour >= day[0] && hour <= day[1] : hour >= day[0] || hour <= day[1]);

// ---- the ground ----
/** What it eats in each place: [at the edge of the water, on dry ground]. Of the plants there, these are the ones that sources name: cattails, duck potato and grasses. */
const TENDER = { everglades: ['duck_potato', 'southern_cattail'], paynes: ['southern_cattail', 'muhly_grass'], cypress: ['muhly_grass', 'muhly_grass'], pineland: ['wiregrass', 'wiregrass'] };
/** The best leaves grow low and moist, at the edge of cover: never quite in it. */
export const fresh = (land, x, z, h) => (h < -0.12 || h > 1.6 ? 0 : clamp(1.15 - Math.abs(land.coverAt(x, z, 0) - 0.28) * 2.6 + land.coverAt(x, z, 1) * 0.25 - land.coverAt(x, z, 2)) * 0.8 * (1 - 0.5 * smooth(0.4, 1.4, h)));

/** How well plants hide a rabbit at a spot: tall grass, sawgrass, cattails, ferns, palmetto. */
function cover(life, x, z) {
  const { kinds } = life.flora;
  const wide = (id) => kinds.find((k) => k.id === id).wide;
  const plants = life.tops(x, z, 1.3, (k) => !k.float && k.top > 0.35 && k.top < 3.5 && k.wide > 0.3);
  return clamp(Math.max(life.land.coverAt(x, z, 0) * 1.15, plants.reduce((sum, t) => sum + (t.y - t.h > 0.3 ? 0.7 * clamp(1.6 - t.d / Math.min(1, wide(t.id))) : 0), 0)));
}

/** The nearest spot round a place that fits, from near to far. */
function seek({ land }, { x, z }, near, far, fits) {
  for (let r = near, a = 0; r < far; r += 0.03, a += 2.4) {
    const at = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r };
    at.h = land.height(at.x, at.z);
    if (fits(at)) return at;
  }
  return null;
}
const water = (p, far = 60) => seek(p.life, p, 0.5, far, ({ x, z, h }) => h < DEEP - 0.04 && h > -1.6 && !p.land.clearOf({ x, z }, 0.3));
/** She comes to the nest only to nurse, a few times a day, and rests somewhere else. */
const apart = ({ nest, x, z }) => !nest || flat(nest, { x, z }) > NEAR;
const thicket = (life, from, near, far, fits = () => true) => seek(life, from, near, far, ({ x, z, h }) => fits({ x, z }) && h > 0.09 && h < 1.4 && life.land.coverAt(x, z, 0) > 0.45 && cover(life, x, z) > 0.6 && !life.land.clearOf({ x, z }, 0.3));

// ---- the nest ----
const STILL = { think: () => true, step(life, c, dt) { life.play(c, 'flat'); life.advance(c, dt / 2); } };
/** Three young, born with fur and with closed eyes. No hunter in the game finds them. */
function litter(p) {
  const { life, nest } = p;
  nest.young = [0, 1, 2].map((i) => {
    const a = i * 2.1;
    const c = life.add({ ...SPECIES.marsh_rabbit, way: STILL }, nest.x + Math.sin(a) * 0.055, nest.z + Math.cos(a) * 0.055, { keep: true, size: 0.3 + i * 0.012, tone: 0.9, yaw: a + 1.9, phase: i * 0.3 });
    c.y = nest.h + 0.022;
    return c;
  });
}

/** Whom it meets in every marsh, whether the place lists them or not: the owl and the bobcat of the night, and in the Everglades a snake from Asia. */
const comes = (place) => ['barred_owl', 'bobcat', ...(place === 'everglades' ? ['burmese_python'] : [])];
function neighbours({ life }) {
  comes(life.place.id).filter((id) => !life.byId[id]).forEach((id) => {
    const come = () => { const f = { id, count: 1, plenty: 1 }; life.fauna.push(f); life.byId[id] = f; };
    if (life.herd.open) life.herd.open([id, SPECIES[id].wings].filter(Boolean)).then(come, () => {}); else come(); // without a screen there is nothing to load
  });
}

// ---- hunters ----
/** How far off it notices a hunter. Snakes make no sound but have a smell; an owl has neither, only a shadow. Standing still helps most. */
function sharp(p, c) {
  if (c.s.kind === 'soar' || c.air || c.s.wings === 'barred_owl_flying') return 0;
  const calm = p.still > 0.4 ? 1 : 0.6 - 0.3 * clamp(p.v / p.hero.land);
  return (SNAKE.test(c.s.id) ? 7 : 24) * calm;
}

function listen(p) {
  const { life } = p;
  const hunters = life.all.filter((c) => c.alive && !c.keep && c.state !== 'sleep' && c.s.eats.has(p.id) && awake(c.s, life.hour));
  const near = hunters.map((c) => ({ c, d: flat(c, p) })).filter(({ c, d }) => d < sharp(p, c)).sort((a, b) => a.d - b.d)[0] ?? null;
  if (near && near.c !== p.heard?.c) p.on('hear', near.c);
  p.heard = near;
  // the one that is after it now
  const foe = hunters.find((c) => c.prey === p) ?? null;
  if (p.foe && !foe && p.hearts >= p.foeHearts && life.time - p.foeSince > 0.9) { p.slips += 1; p.on('slip', p.foe); }
  if (foe && !p.foe) Object.assign(p, { foeHearts: p.hearts, foeSince: life.time });
  p.foe = foe;
}

/** Hunters in the air lose a rabbit that has vanished. Those on the ground see to it themselves. */
function lose({ life, seen, foe }) {
  if (!foe?.air || seen > HIDDEN || foe.t > 5.2) return;
  if (foe.s.kind === 'soar') Object.assign(foe, { state: 'up', prey: null, food: 0.8 }); else Object.assign(foe, { state: 'fly', prey: null, food: 0.7, t: 14 });
}

/** It is the one that everybody eats, so sooner or later somebody comes by. Who comes was far off before, and walks through without knowing where the rabbit is. keen: one that hunts on foot comes from behind and straight here. */
function prowl(p, dt, keen) {
  const { life } = p;
  const { rnd } = life;
  p.calm = (p.calm ?? 16) - dt;
  if (p.calm > 0 || p.grace > 0 || p.foe || p.state === 'sleep') return;
  p.calm = keen ? 9 : rnd.range(17, 28);
  const fits = (c) => (h) => h >= c.s.zone[0] && h <= c.s.zone[1];
  const list = life.all.filter((c) => c.s.eats.has(p.id) && c.s.kind !== 'soar' && !c.air && !c.keep && (keen ? !c.s.wet && !c.spot && c.state !== 'sleep' : ['idle', 'go'].includes(c.state)) && awake(c.s, life.hour) && life.canReach(c, p));
  if (!list.length) return;
  const c = rnd.pick(list);
  const [near, far] = keen ? [15, 22] : [24, 32];
  if (!c.spot && flat(c, p) > far + 2) { const at = life.land.find(rnd, p.x, p.z, near, far, (h, x, z) => fits(c)(h) && (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw) < 0, 60); if (at) Object.assign(c, at, { y: at.h }); }
  const goal = life.land.find(rnd, p.x, p.z, keen ? 0.3 : 1.5, keen ? 2 : c.s.sight * 0.35, fits(c), 40);
  if (goal) Object.assign(c, { goal, food: 0.3, lead: null, prey: null, state: 'go', t: 30, hurry: 1 });
}

/** While there is light an eagle may come down on a rabbit in the open. */
function stoop(p, dt) {
  const { life } = p;
  p.sky = (p.sky ?? 14) - dt;
  if (p.sky > 0 || p.grace > 0 || p.foe) return;
  p.sky = life.rnd.range(18, 30);
  const c = life.all.find((q) => q.s.kind === 'soar' && !q.tree && q.air && q.state !== 'dive' && q.s.eats.has(p.id) && awake(q.s, life.hour));
  if (!c || p.seen < 0.5 || flat(c, p) < 14) return;
  Object.assign(c, { state: 'dive', prey: p, t: 2 });
  p.warn(c);
}

/** How easily it is seen. In the open even a frozen rabbit is only quiet; plants and water make it vanish. */
function hide(p, dt) {
  const { hero } = p;
  const pace = clamp(p.v / (p.swims ? hero.water : hero.land));
  const plain = p.swims ? 0.3 + 0.3 * pace : 0.36 + 0.5 * pace;
  let seen = lerp(plain, 0.12, p.sunk) * (1 - 0.62 * p.cover) * (1 - 0.2 * (1 - U.uDay.value));
  if (p.run > 0) seen = Math.max(seen, 1.1 - 0.4 * p.cover);
  p.sight = damp(p.sight ?? 0.4, seen, seen > (p.sight ?? 0) ? 6 : 3, dt);
  p.seen = p.sight;
}

// ---- moving ----
/** The jump aside: for a moment nobody can catch it. Without a direction it runs for the water, or away. */
function bolt(p) {
  p.run = p.swims ? 1.6 : 2.2;
  p.rest = Math.max(0, p.rest - 0.09);
  p.grace = Math.max(p.grace, 0.45);
  p.side = p.life.rnd() < 0.5 ? 1 : -1;
  p.haven = p.swims ? null : water(p, 14);
  const from = p.foe ?? p.heard?.c;
  p.away = from ? Math.atan2(p.x - from.x, p.z - from.z) : p.yaw;
  if (p.haven) { const a = Math.atan2(p.haven.x - p.x, p.haven.z - p.z); if (from && Math.abs(around(a, p.away)) > 2) p.haven = null; else p.away = a; }
  p.on('run');
}

const WORK = { gather: ['nibble', 0.9], lay: ['nibble', 0.9], fur: ['pluck', 2.4] }; // what it does with its mouth, and for how long

function steer(p, dt, way, push) {
  const { hero, life, land } = p;
  const { clips } = life.herd.kinds[p.id].head;
  const wet = p.swims;
  const quick = p.run > 0 && p.state === 'free';
  let want = 0;
  if (p.state === 'attack') {
    if (!p.done && p.prey) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 9 * dt);
    want = p.t < hero.hit ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) { p.strike(); p.chew = 1.6; }
    if (p.t > hero.over) p.state = 'free';
  } else if (WORK[p.state]) { if (p.t > WORK[p.state][1]) finish(p); } else if (p.state === 'free' && (way !== null || quick)) {
    const zig = quick && !wet ? 0.62 * p.side * Math.sign(Math.sin(p.run * 9)) : 0;
    const to = (way ?? p.away) + zig;
    p.yaw = turnTo(p.yaw, to, hero.turn * (quick ? 2.2 : 0.5 + 0.5 * push) * dt);
    want = (quick ? BOLT[wet ? 1 : 0] : push * (wet ? hero.water : hero.land)) * clamp(1.25 - Math.abs(around(p.yaw, to)) * 0.5, 0.25, 1) * (p.sick > 0 ? 0.6 : 1) * (p.rest < 0.08 && !quick ? 0.6 : 1);
  }
  p.chew = Math.max(0, (p.chew ?? 0) - dt * (want > 0.05 ? 9 : 1));
  p.v = damp(p.v, want, want > p.v ? 7 : wet ? 2.4 : 10, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  land.clearOf(p, hero.width);
  p.h = land.height(p.x, p.z);
  const { sunk } = p;
  p.sunk = damp(p.sunk, p.swims && p.v < 0.12 && want < 0.05 ? clamp((-0.18 - p.h) * 10) : 0, // too shallow, and its back stays dry
    want > 0.05 ? 7 : 2.6, dt);
  if (sunk < 0.7 && p.sunk >= 0.7) p.on('sink');
  if (p.swims && !wet) p.on(p.v > 1 ? 'plunge' : 'wade');
  if (p.swims && !p.bathed) { p.bathed = true; p.on('swim'); }
  p.y = damp(p.y, life.level(p) - SINK * p.sunk, p.swims ? 5 : 18, dt);
  if (p.swims) { p.pitch = damp(p.pitch, 0, 6, dt); p.roll = damp(p.roll, 0, 6, dt); } else life.lean(p, dt);
  // what its body does
  if (p.state === 'attack') { life.advance(p, dt / clips.nibble.seconds); return; }
  if (WORK[p.state]) { life.advance(p, dt / clips[p.clip].seconds); return; }
  let clip = 'idle';
  if (p.state === 'sleep' || !p.alive) clip = p.swims ? 'float' : 'flat'; else if (p.swims) clip = p.v > 0.12 ? 'swim' : 'float'; else if (p.v > 0.07) clip = quick ? 'run' : p.v > 0.58 ? 'move' : 'walk'; else if (p.chew > 0) clip = 'eat'; else if (p.still > 0.35 && (p.foe || p.heard)) clip = p.foe || p.heard.d < 6 ? 'flat' : 'listen'; // eslint-disable-line no-nested-ternary
  if (clip === 'listen') { // its ears point at the sound
    const { c } = p.heard;
    const dial = (Math.PI - around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z))) / (2 * Math.PI);
    life.play(p, clip, p.clip === clip ? null : dial);
    p.phase = clamp(damp(p.phase, dial, 7, dt), 0, 0.999);
    return;
  }
  life.play(p, clip);
  const k = clips[clip];
  life.advance(p, (dt / k.seconds) * (k.speed ? clamp(p.v / (k.speed * p.size), 0.4, 2.4) : 1));
}

function press(p, input) {
  if (input.took('second')) { if (p.rest > 0.12) bolt(p); else p.on('spent'); return true; }
  return false;
}

// ---- building ----
/** What the third button does here and now. */
function job({ nest, load, cover: thick, state, swims, x, z }) {
  if (!nest?.open || state !== 'free' || swims) return null;
  const d = flat(nest, { x, z });
  if (load) return d < 0.55 ? 'lay' : null;
  if (nest.grass < LOADS) return d > 3 && thick > 0.3 ? 'gather' : null;
  return !nest.fur && d < 0.55 ? 'fur' : null;
}

function work(p) {
  const what = job(p);
  if (!what) return false;
  Object.assign(p, { state: what, t: 0, v: 0 });
  if (what !== 'gather') p.yaw = Math.atan2(p.nest.x - p.x, p.nest.z - p.z);
  p.life.play(p, WORK[what][0], 0, true);
  p.on(what);
  return true;
}

function finish(p) {
  const { nest, state } = p;
  if (state === 'gather') p.load = true; else if (state === 'lay') { p.load = false; nest.grass += 1; } else { nest.fur = true; litter(p); p.on('born'); }
  p.state = 'free';
}

const above = (at, up) => ({ x: at.x, y: Math.max(at.h, 0) + up, z: at.z });
/** A mark that stays where it is until we are there or far from it. */
function keep(p, key, find) {
  const m = p.marks[key];
  if (!m || flat(m.from, p) > 26) p.marks[key] = { from: { x: p.x, z: p.z }, at: find() }; // eslint-disable-line no-param-reassign
  return p.marks[key].at;
}

const goals = {
  eat: {
    /** From the second day on her young lie hidden not far away. */
    step({ player: p, life, day }) { if (day > 1 && !p.nest) { p.nest = { ...(thicket(life, p, 8, 70) ?? { x: p.x, z: p.z, h: p.h }), open: false, grass: LOADS, fur: true, shut: true }; litter(p); } },
    mark: pasture(fresh),
  },
  sink: {
    step(story, dt) { const { player: p, goal } = story; if (p.sunk > 0.7) { goal.have = Math.min(goal.need, goal.have + dt); if (goal.have >= goal.need) story.done(); } },
    mark({ player: p }) { if (p.h < DEEP) return null; const at = keep(p, 'water', () => water(p)); return at && above(at, 0.25); },
  },
  nest: {
    step(story) {
      const { player: p, goal } = story;
      if (!p.nest) { const at = thicket(story.life, p, 9, 70) ?? { x: p.x, z: p.z, h: p.h }; p.nest = { ...at, open: true, grass: 0, fur: false, shut: false }; }
      goal.have = p.nest.grass + (p.nest.fur ? 1 : 0);
      if (goal.have >= goal.need) { p.nest.open = false; story.done(); }
    },
    mark({ player: p, life }) {
      const { nest, load } = p;
      if (!nest) return null;
      if (load || nest.grass >= LOADS) return flat(nest, p) > 0.45 ? above(nest, 0.3) : null;
      if (job(p)) return null;
      const at = keep(p, `grass${nest.grass}`, () => seek(life, p, 0.5, 40, (q) => q.h > -0.05 && flat(q, nest) > 4 && flat(q, nest) < 16 && life.land.coverAt(q.x, q.z, 0) > 0.4 && !life.land.clearOf({ x: q.x, z: q.z }, 0.3)));
      return at && above(at, 0.3);
    },
  },
  young: {
    /** She comes only when nobody watches, stands over them to nurse, and covers them again. */
    step(story, dt) {
      const { player: p, goal } = story;
      if (flat(p.nest, p) > 0.6) return;
      const watched = p.foe || (p.heard && p.heard.d < 5);
      if (watched) { if (!p.hushed) { p.hushed = true; p.on('hush', p.heard?.c ?? p.foe); } return; }
      p.hushed = false;
      p.nest.shut = false;
      if (p.still > 0.4) goal.have = Math.min(1, goal.have + dt / 6);
      if (goal.have >= 1) { p.nest.shut = true; story.done(); }
    },
    mark: ({ player: p }) => (flat(p.nest, p) > 0.45 ? above(p.nest, 0.3) : null),
  },
  mate: {
    /** No call is needed: they meet where both feed. */
    step({ player: p, mate: other, hero }) { if (other && !other.follow && flat(other, p) < 2.6) { Object.assign(other, { follow: p, gap: hero.mate.gap }); p.on('met', other); } },
  },
  slip: {
    /** Now the hunters come one after the other, straight to the rabbit. */
    step(story) {
      const { player: p, goal } = story;
      if (goal.from === undefined) { goal.from = p.slips; p.wanted = true; p.calm = Math.min(p.calm ?? 4, 4); }
      if (p.slips > goal.from) { p.wanted = false; story.done(); }
    },
  },
  bed: { mark({ player: p, life }) { if (p.cover > 0.55 && !p.swims && apart(p)) return null; const at = keep(p, 'form', () => thicket(life, p, 0.5, 70, (q) => !p.nest || flat(q, p.nest) > NEAR)); return at && above(at, 0.3); } },
};

const plan = (n) => {
  const food = eat(n * 3, `Nibble ${n * 3} tender plants`, 'Fresh leaves shine at the edge of the tall grass. Eat, stop, listen, then eat again.');
  const young = { kind: 'young', need: 1, text: 'Nurse your young', hint: 'They lie hidden in the nest. Go there when nobody is near, and stand still over them.', nice: 'Fed and covered again' };
  const form = bed('Sleep in your form', 'Before the sun is up, lie still in thick plants on dry ground, away from the nest. The hollow you press there is called a form.');
  if (n === 3) {
    return [food,
      { kind: 'sink', need: 4, text: 'Vanish in the water', hint: 'Swim out and let go. Only your nose and eyes stay above the water.', nice: 'Only nose and eyes' },
      { kind: 'nest', need: LOADS + 1, text: 'Build a nest', hint: `Bring ${LOADS} mouthfuls of dry grass to the mark, then line the nest with your own fur.`, nice: 'Three young are born' },
      form];
  }
  return [food, n % 2 ? { kind: 'slip', need: 1, text: 'Shake off a hunter', hint: 'Hunters come by themselves. When one is after you, bolt for the water or freeze in thick plants.', nice: 'It has lost you' } : mate('Find a mate', 'Another marsh rabbit is feeding at the mark. Go there and stay close together.'), young, form];
};

function needs(p, dt) {
  p.peek = (p.peek ?? 0) - dt;
  if (p.peek <= 0) { p.peek = 0.2; p.cover = p.state === 'sleep' ? 1 : cover(p.life, p.x, p.z); listen(p); if (p.nest?.young && flat(p.nest, p) > 0.6) p.nest.shut = true; }
  hide(p, dt);
  lose(p);
  prowl(p, dt, p.wanted);
  stoop(p, dt);
  if (p.run > 0) p.rest = Math.max(0, p.rest - dt * 0.03); else if (p.v < 0.1) p.rest = Math.min(1, p.rest + dt * 0.02);
  p.hero.push = p.still > 1 ? 0.24 : 0.17; // lying still it presses a hollow
}

// ---- what is seen and heard ----
const HEARS = [
  [/alligator|crocodile/, 'Your ears turn. Something heavy moves the water. Look before you swim.'],
  [SNAKE, 'Your nose twitches. You smell a snake close by. It lies still and waits.'],
  [/heron/, 'Your ears turn. Slow steps in the water: a heron.'],
  [/./, 'Your ears turn. Soft steps in the grass. Freeze in cover, or slip away.'],
];

function heard(what, data, p, game) {
  const { sound, effects, ring, ui, tell, story } = { ...game, story: game.g.story };
  const rustle = (wait = 0, loud = 0.2) => sound.burst({ type: 'highpass', from: 2700, to: 1600, long: 0.2, loud, wait, attack: 0.03 });
  if (what === 'hear') tell(`hear${HEARS.findIndex(([test]) => test.test(data.s.id))}`, HEARS.find(([test]) => test.test(data.s.id))[1], { long: 5600 });
  else if (what === 'attack') rustle(0, 0.16);
  else if (what === 'run') { sound.burst({ type: 'lowpass', from: 320, to: 90, long: 0.16, loud: 0.5 }); rustle(0.08, 0.26); if (!p.swims) effects.puff(p.x, p.h, p.z, 0.16, 5); } else if (what === 'spent') ui.hint('Out of breath. Stay still for a moment.');
  else if (what === 'wade') { ring(p.x, p.z, 0.12, -0.03); sound.splash(0.1); } else if (what === 'swim') tell('swims', 'You are a strong swimmer. Let go of the stick, and only your nose and eyes stay above the water.', { long: 6000 });
  else if (what === 'sink') { ring(p.x, p.z, 0.14, 0.02); sound.burst({ type: 'lowpass', from: 500, to: 160, long: 0.4, loud: 0.18, attack: 0.08 }); } else if (what === 'slip') {
    sound.chime(1);
    if (story?.goal?.kind !== 'slip') ui.cheer('It has lost you');
  } else if (what === 'gather') { rustle(0.1); rustle(0.45); } else if (what === 'lay') { rustle(0.1, 0.14); rustle(0.5, 0.12); } else if (what === 'fur') [0.5, 1, 1.5].forEach((wait) => rustle(wait, 0.08));
  else if (what === 'born') { effects.signs('heart', p.nest.x, p.nest.h + 0.2, p.nest.z, 0.05, 4); ui.hint('Three young, born with soft fur and closed eyes. You cover them, and come back only to nurse.', { long: 8000 }); } else if (what === 'hush') ui.hint('Not now. Somebody is near, and must not find the nest. Lie still.', { bad: true });
  else if (what === 'met') { effects.signs('heart', data.x, data.y + 0.25, data.z, 0.05, 2); ui.hint('Nose to nose. Stay close together for a moment.'); } else return false;
  return true;
}

/** Small lights run from the side of a sound to the ears, for all who play without sound. */
function hears(dt, p, { sound, effects, follow }) {
  p.beat = (p.beat ?? 0) - dt;
  if (!p.heard || p.beat > 0 || p.state === 'sleep') return;
  const { c, d } = p.heard;
  p.beat = 0.7 + d * 0.05;
  const a = Math.atan2(c.x - p.x, c.z - p.z);
  for (let i = -3; i <= 3; i += 1) {
    const b = a + i * 0.13;
    const r = 0.62;
    effects.add('spark', p.x + Math.sin(b) * r, Math.max(p.y, 0) + 0.15, p.z + Math.cos(b) * r, { size: 0.022 - Math.abs(i) * 0.002, vx: -Math.sin(b) * 0.42, vz: -Math.cos(b) * 0.42, fall: 0, life: 0.75 });
  }
  const pan = -Math.sin(a - follow.view);
  if (SNAKE.test(c.s.id)) return; // a snake is smelled, not heard
  const wet = c.h < -0.05;
  if (c.v > 0.04) [0, 0.22].forEach((wait) => sound.burst(wet ? { type: 'lowpass', from: 420, to: 180, long: 0.3, loud: 0.3 * (1 - d / 26), wait, pan, attack: 0.08 } : { type: 'highpass', from: 2300, to: 1300, long: 0.13, loud: 0.26 * (1 - d / 26), wait, pan, attack: 0.02 }));
}

function show(dt, p, game) {
  const { g, tell, ring } = game;
  const night = 1 - U.uDay.value;
  // eyes that need little light: for them it never gets darker than early dusk
  const wide = Math.max(1, 0.34 / U.uUp.value.y);
  [U.uUp, U.uDown].forEach((u) => u.value.multiplyScalar(wide));
  if (night > 0.9) tell('night', 'It is night, your time to feed. Owls fly without a sound: watch for a shadow.');
  shine(dt, p, game);
  hears(dt, p, game);
  if (p.nest || p.load) {
    p.straw ??= new Nest(g.people.group);
    const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    p.straw.update(dt, p.nest, flat(p.nest, p), p.load ? [p.x + s * 0.175, p.y + 0.125, p.z + c * 0.175] : null, p.yaw);
  }
  if (p.sunk > 0.7 && g.life.view.frame % 70 === 0) ring(p.x + Math.sin(p.yaw) * 0.12, p.z + Math.cos(p.yaw) * 0.12, 0.05, 0.008); // it breathes
}

export default {
  name: 'Marsh rabbit', lives: 'Nibbles at night, vanishes in the water, lines its nest with fur.',
  size: 1, main: ['bite', 'Nibble'], back: 1.35, up: 0.46, look: 0.13, gap: 0.1,
  land: 1.05, water: 0.85, turn: 6, reach: 0.34, lunge: 0.4, cone: 1.3, width: 0.08,
  clip: 'nibble', hit: 0.28, over: 0.72, meal: 0.9, hunger: 1 / 280, near: { all: 0.75, soar: 0.9 },
  front: 0.18, thick: 0.1, wide: 0.16, push: 0.17, wake: 0.14, mouth: () => [0.17, 0.1, 0.3], home: 'plants',
  fears: 'Almost every hunter in the marsh', flight: 'Bolt for the water, or freeze in thick plants.',
  changed: 'Hunters come by more often than in a real night, and the young are born as soon as the nest is ready.',
  begin: 18.2, bed: [4.4, 17], mate: { far: [9, 18], gap: 0.5, size: 0.96 },
  plan, goals, press, steer, needs, heard, show, comes,
  sense: (p) => p.graze(p), leaves: TENDER,
  rests: ({ player: p }) => p.still > 1 && p.cover > 0.5 && !p.swims && apart(p),
  icons: {
    bolt: '<path d="M4 16c2.500-5 6-6.500 10-5.500l2-5M14 10.500l4.500-3.500M18.500 7c1.500 1 2 2.500 1.500 4-2 1.500-4 1.500-5 4l1.500 3M4 16l-1.500 2.500M7 14.500l-1 4"/>',
    grass: '<path d="M12 21c0-6-1-11-4-15M12 21c0-7 1-12 4.500-16M12 21c-1-4-3-7-7-9M12 21c1-4 3-6.500 7-8.500"/>',
    nest: '<path d="M3 13c2 5 5 7 9 7s7-2 9-7M4 13c5 2 11 2 16 0M7 16.500c3 1.200 7 1.200 10 0"/>',
  },
  born(p) {
    p.hero = { ...p.hero }; // its own, because it presses the grass more when it lies down
    Object.assign(p, { cover: 0, sunk: 0, slips: 0, marks: {}, graze: browse({ good: fresh, plant: (x, z, h) => TENDER[p.life.place.id][h < 0.03 ? 0 : 1], feed: 0.08, again: 120 }) });
    p.call = () => work(p); // it has no voice: the button builds the nest
    neighbours(p);
  },
  buttons(p, story) {
    const what = job(p);
    const building = story.goal?.kind === 'nest';
    const word = { gather: ['grass', 'Gather', { want: true }], lay: ['nest', 'Lay down', { want: true }], fur: ['nest', 'Add fur', { want: true }] }[what];
    return { second: ['bolt', 'Bolt', { want: Boolean(p.foe) && p.seen > HIDDEN }], extra: word ?? ['grass', 'Gather', { hidden: !building, off: true }], ready: 0 };
  },
  ends: {
    eaten: (by) => (by.s.id === 'burmese_python' ? ['The Burmese python caught you', 'Pythons do not belong here. Pets escaped or were let go, and their young spread. In a study in this park, they caused about three of every four rabbit deaths.'] : ['It was quicker this time', 'Almost every hunter in the marsh eats rabbits. A mother can have six or seven litters a year, so there are always new ones.']),
    hunger: () => ['You ran out of strength', 'Leaves hold little energy, so a rabbit has to eat again and again. The best ones grow where it can be seen.'],
  },
  lessons: { everglades: ['Why rabbits became rare here', 'Until the 1980s marsh rabbits were among the mammals people saw most in this park. Then pythons that were pets escaped or were let go, and spread. In 2012 scientists brought 31 rabbits back, and pythons caused about three of every four deaths. Never let a pet go in the wild.', 'burmese_python'] },
};
