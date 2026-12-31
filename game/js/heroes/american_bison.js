// The American bison is a cow of the prairie: heavy, slow to start and hard to stop, never far from her herd, and always with an ear for her calf.
// p.mob: her herd, p.calf: her young, both in ways/bison.js. p.wallow: the hollow she makes. p.mud, p.dust, p.damp: what sticks to her coat. p.itch: how much the flies bother her. p.lone: seconds without the herd.
import { SPECIES } from '../species.js';
import { U } from '../light.js';
import { around, clamp, smooth, turnTo } from '../util.js';
import { CALF, apart, calve, fresh, gather, lie, pasture, stand } from '../ways/bison.js';
import { bed, eat } from './goals.js';
import { browse, pasture as feed, shine } from './graze.js';
import { DEEP, coat, crop, dig, redraw, regrow, wear } from './wallow.js';

const TOP = 15.6; // m/s: 35 miles an hour, and only for a few seconds
const NEAR = 30; // m from another bison: nobody is alone there
const FAR = 45; // seconds alone that are too long
const SHALLOW = -0.3; // m of water in which a calf can stand and drink
const DIGS = 3; // times she paws the ground, and then rolls
const ROLLS = 2;
const WORK = { paw: 2.5, shake: 1.5, hook: 0.8, drink: 3 }; // seconds
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ahead = (p, d) => ({ x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d });
const above = (at, up, land) => ({ x: at.x, y: Math.max(land.height(at.x, at.z), 0) + up, z: at.z });
const company = (p) => Math.min(...p.mob.list.map((c) => flat(c, p)), 99);

// ---- moving ----
/** What the main button does here and now, if it is not a bite. */
function job(p) {
  const { wallow: w, h, thirst } = p;
  if (w && w.rolls < ROLLS && flat(w, p) < 1.7) return w.digs < DIGS ? 'paw' : 'roll';
  return thirst && h < -0.05 && h > -0.8 ? 'drink' : null;
}

/** The ground shakes under a charge: what is small gets out of the way, an alligator too. */
function clear(p) {
  const { life } = p;
  life.all.forEach((c) => {
    if (c === p.calf || c.mob || !c.alive || c.keep || c.air || c.state === 'flee' || !/walk|bird/.test(c.s.kind)) return;
    const d = flat(c, p);
    if (d < 5 || (d < 13 && Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z))) < 0.8)) life.flee(c, p);
    if (/alligator/.test(c.s.id) && d < 3.4) { Object.assign(p, { state: 'hook', t: 0 }); life.play(p, 'hook', 0, true); p.on('hook', c); }
  });
}

function press(p, input) {
  const { life } = p;
  const second = input.took('second');
  const main = input.took('main');
  const what = job(p);
  if (main || second) p.wakes = life.time + 5; // whoever is busy does not lie down again at once
  if (p.low > 0 && (second || (main && what !== 'roll'))) { p.down = false; return true; } // up first
  if (second) { if (p.rest > 0.2 && !p.floats) { p.run = 1; p.on('run'); } else p.on('spent'); return true; }
  if (!main || p.run > 0) return true;
  if (what) {
    Object.assign(p, { state: what, t: 0 });
    if (what === 'paw' || what === 'drink') life.play(p, what === 'paw' ? 'paw' : 'eat', what === 'paw' ? 0 : 0.14);
    p.on(what);
    return true;
  }
  const f = p.target;
  Object.assign(p, { state: 'attack', t: 0, done: false, prey: f, dash: f ? clamp((flat(f, p) - p.hero.reach) / p.hero.hit, 0, p.hero.lunge / p.hero.hit) : 0 });
  if (p.clip !== 'eat' || p.phase < 0.12 || p.phase > 0.55) life.play(p, 'eat', 0.13); // the head stays down from bite to bite
  p.on('attack');
  return true;
}

/** The end of what she was busy with. */
function finish(p) {
  const { wallow: w, state, land } = p;
  p.state = 'free';
  if (state === 'paw') { w.digs += 1; dig(land, w, DEEP / 5); } else if (state === 'roll') {
    w.rolls += 1;
    dig(land, w, DEEP / 5);
    const wet = land.height(w.x, w.z) < 0.02;
    Object.assign(p, wet ? { mud: 0.5 * w.rolls, damp: 1, dust: p.dust * 0.4 } : { dust: 0.5 * w.rolls }, { itch: 0 });
    if (w.rolls >= ROLLS) p.state = 'rise';
    p.on('rolled', w);
  } else if (state === 'drink') p.drunk += 1;
}

/** Four hoofs on the ground, and her weight on them. */
function steer(p, dt, way, push, input) {
  const { hero, life, mob, land } = p;
  const { clips } = life.herd.kinds[p.id].head;
  const quick = p.run > 0 && p.state === 'free';
  if (way !== null || quick) p.down = false;
  // lying down, rolling, getting up again
  if (p.state === 'roll' && p.low >= 1) {
    if (p.clip !== 'roll') { p.t = 0; life.play(p, 'roll', 0, true); p.on('rolls'); }
    p.phase = clamp(p.t / clips.roll.seconds, 0, 0.999);
    if (p.phase > 0.99) { p.down = p.wallow.rolls < ROLLS - 1; life.play(p, 'sleep'); finish(p); }
    p.v = 0;
    stand(life, p, dt);
    return;
  }
  if (lie(life, p, dt, p.down || p.state === 'sleep' || p.state === 'roll')) { p.v = 0; stand(life, p, dt); return; }
  if (p.state === 'rise') { Object.assign(p, { state: 'shake', t: 0 }); life.play(p, 'shake', 0, true); p.on('shake'); }
  let want = 0;
  let turn = hero.turn * (1 - 0.6 * smooth(2, 14, p.v)); // at full speed she cannot turn sharply
  if (p.state === 'attack') {
    if (!p.done && p.prey) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 1.6 * dt);
    want = p.t < hero.hit ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) { p.strike(); if (p.held) { const { p: f } = p.held; p.held = null; crop(land, f, 1.5, 0.45); } p.chew = 2.4; }
    if (p.t > hero.over) p.state = 'free';
  } else if (WORK[p.state]) { if (p.t > WORK[p.state]) finish(p); } else if (p.state === 'free' && (way !== null || quick)) {
    if (quick && input?.held.second && p.rest > 0.06) p.run = Math.max(p.run, 0.3);
    if (p.v < 0.5) turn *= 0.8;
    const to = way ?? p.yaw;
    p.yaw = turnTo(p.yaw, to, turn * dt * (0.5 + 0.5 * Math.max(push, quick ? 1 : 0)));
    want = (quick ? TOP : push * hero.land * (p.rest < 0.08 ? 0.7 : 1)) * clamp(1.25 - Math.abs(around(p.yaw, to)) * 0.55, 0.2, 1) * (1 - 0.5 * smooth(0, -0.9, p.h));
  }
  if (p.floats) want = Math.min(want, hero.water);
  const slows = p.state === 'free' ? -3.6 : -6;
  p.v = Math.max(0, p.v + clamp(want - p.v, slows * dt, ({ attack: 9 }[p.state] ?? (quick ? 5.2 : 1.7)) * dt)); // half a ton does not start or stop at once
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (p.v > 4 && land.clearOf(p, 0.5)) { Object.assign(p, { v: p.v * 0.1, run: 0, rest: Math.max(0, p.rest - 0.12) }); p.on('bump'); }
  mob.list.forEach((c) => apart(p, c, 1.7));
  stand(life, p, dt);
  // what her body does
  if (p.state === 'paw' || p.state === 'shake' || p.state === 'hook' || p.state === 'call') { life.advance(p, dt / clips[p.clip].seconds); return; }
  p.chew = Math.max(0, (p.chew ?? 0) - dt * (p.v > 0.1 ? 9 : 1));
  if (p.state === 'attack' || p.state === 'drink' || p.chew > 0) { life.play(p, 'eat', p.clip === 'eat' ? null : 0.13); life.advance(p, dt / clips.eat.seconds); if (p.phase > 0.6) p.phase = 0.26; return; }
  const clip = p.floats ? 'swim' : p.v > 3.4 ? 'run' : p.v > 0.08 ? 'move' : 'idle'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  const k = clips[clip];
  life.advance(p, (dt / k.seconds) * (k.speed && p.v > 0.08 ? clamp(p.v / (k.speed * p.size), 0.45, 2.4) : 1));
}

// ---- needs ----
function needs(p, dt) {
  const { life, calf, mob, land } = p;
  // strength: a charge takes it all in a few seconds, and lying with her cud brings it back
  if (p.run > 0 && p.v > 2) p.rest = Math.max(0, p.rest - dt * 0.17); else if (p.low >= 1) p.rest = Math.min(1, p.rest + dt * 0.03); else if (p.v < 0.2) p.rest = Math.min(1, p.rest + dt * 0.008);
  p.beat = (p.beat ?? 0) - dt;
  if (p.v > 4 && p.beat <= 0) { p.beat = 0.2; clear(p); crop(land, p, 0.8, 0.8); }
  // dust and mud keep flies and sun off, until they have fallen or washed off
  const washed = p.h < -0.75 || p.rain > 0.5 ? 0.12 : 0;
  p.mud = Math.max(0, p.mud - dt * (1 / 260 + washed));
  p.dust = Math.max(0, p.dust - dt * (1 / 200 + washed));
  p.damp = Math.max(0, p.damp - dt / 70);
  p.body.wet = Math.max(p.body.wet, 0.85 * p.mud);
  p.itch = clamp(p.itch + (Math.max(p.mud, p.dust) > 0.15 || life.hour > 20 ? -dt / 30 : dt / 170));
  // the herd
  const d = company(p);
  const lone = p.lone;
  p.lone = d > NEAR && p.state !== 'sleep' ? p.lone + dt : Math.max(0, p.lone - 4 * dt);
  if (lone <= 7 && p.lone > 7) p.on('alone');
  if (lone > 7 && d < NEAR) { p.lone = 0; p.on('back'); }
  if (p.lone > FAR) { p.lone = 8; p.lose('herd'); }
  // her voice: the calf answers and comes, and the herd turns to her
  if (p.state === 'call' && !p.spoke && p.t > 0.7) {
    p.spoke = true;
    if (calf && flat(calf, p) < 60) { calf.called = 16; if (calf.mode === 'off' || calf.away > 4) p.on('answer', calf); }
    if (flat(mob, p) < 60) mob.pull = 1;
  } else if (p.state !== 'call') p.spoke = false;
}

// ---- the day ----
/** What cannot wait comes before the goal: a calf that is off by itself, or the herd that is out of reach. */
const worry = ({ calf, lone, mob, land }) => {
  if (calf?.mode === 'off' && calf.alone > 4) return above(calf, 1.1, land);
  if (lone > 7) return above(mob.list.reduce((a, c) => (flat(c, mob) < flat(a, mob) ? c : a), mob.list[0]), 1.9, land);
  return null;
};
const first = (own) => (story) => worry(story.player) ?? own(story);

/** A place for the hollow: open, low ground where the water is close below, near the herd. She goes back to an old one if there is one. */
function hollow({ life, land, x, z, mob }) {
  const old = land.wallows.find((w) => flat(w, { x, z }) < 70 && w.h < 0.4);
  if (old) return Object.assign(old, { digs: 1, rolls: 0 });
  const open = (h, px, pz) => !land.clearOf({ x: px, z: pz }, 5) && [0, 1, 2, 3].every((i) => Math.abs(land.height(px + Math.sin(i * 1.57) * 3, pz + Math.cos(i * 1.57) * 3) - h) < 0.12);
  const at = [[8, 40, 0.05, 0.17], [8, 70, 0.05, 0.2], [6, 60, 0.05, 0.6]].reduce((a, [near, far, low, high]) => a ?? land.find(life.rnd, mob.x, mob.z, near, far, (h, px, pz) => h > low && h < high && open(h, px, pz), 300), null) ?? { x, z, h: land.height(x, z) };
  const w = { x: at.x, z: at.z, h: at.h, deep: 0, digs: 0, rolls: 0 };
  land.wallows.push(w);
  return w;
}

/** Frogs find the new pond by themselves. Here two are on the way already. */
function settle({ life }, w) {
  [0.6, 3.4].forEach((a) => life.add(SPECIES.southern_leopard_frog, w.x + Math.sin(a) * 2.4, w.z + Math.cos(a) * 2.4, { goal: { x: w.x + Math.sin(a) * 0.7, z: w.z + Math.cos(a) * 0.7 }, state: 'go', t: 14 }));
}

const goals = {
  eat: { mark: first(feed(fresh)) },
  wallow: {
    step(story) {
      const { player: p, goal } = story;
      p.wallow ??= hollow(p);
      const { digs, rolls } = p.wallow;
      goal.have = digs + rolls;
      if (goal.have >= goal.need && p.state === 'free') { if (p.wallow.h - DEEP < 0) settle(p, p.wallow); p.wallow = null; story.done(); }
    },
    mark: first(({ player: p }) => (p.wallow && flat(p.wallow, p) > 1.5 ? above(p.wallow, 1, p.land) : null)),
  },
  nurse: {
    /** The call brings it, then she stands still, and it drinks. */
    step(story, dt) {
      const { player: p, goal, life } = story;
      const { calf: c } = p;
      if (p.state === 'call') goal.called = true;
      if (!c) return;
      c.nurse = Boolean(goal.called) && c.mode === 'heel' && p.still > 0.6 && p.h > SHALLOW && !(p.low > 0) && c.away < 6;
      if (c.nurse && c.clip === 'nurse') goal.have = Math.min(goal.need, goal.have + dt);
      if (goal.have >= goal.need) { Object.assign(c, { nurse: false, roams: life.time + 60, t: 3 }); story.done(); }
    },
    mark: first(({ player: p, life }) => {
      if (p.h > SHALLOW) { p.bank = null; return null; } // in deep water it could not stand
      p.bank ??= pasture(life, p, 2, 25) ?? p.mob;
      return above(p.bank, 1, p.land);
    }),
  },
  water: {
    /** They drink together, and this is where an alligator can wait. */
    step(story) {
      const { player: p, goal, life, rnd } = story;
      const { land } = p;
      p.thirst = p.drunk < 2;
      goal.have = p.drunk + (p.saved ? 1 : 0);
      const { calf: c, mob } = p;
      if (goal.have >= goal.need) { p.thirst = false; story.done(); return; }
      if (p.h < -0.03) { mob.stays = true; if (flat(mob, p) > 9) { const at = pasture(life, p, 3, 12); if (at) mob.to = at; } }
      if (!c || p.saved || p.drunk < 1 || c.foe || p.h > -0.03) return;
      if (c.h > 0 && c.mode === 'heel' && !p.led) { p.led = true; const q = land.find(rnd, c.x, c.z, 2, 9, (h) => h < -0.08 && h > -0.35, 60); if (q) Object.assign(c, { mode: 'off', spot: q, alone: 0 }); } // it goes to drink as well, a little too far off
      c.safe = 0;
      const near = life.all.some((q) => q.s.id === 'american_alligator' && q.alive && !q.keep && flat(q, c) < 24);
      const q = !near && c.h < 0.06 && land.find(rnd, c.x, c.z, 8, 10.5, (h) => h < -0.1, 60);
      if (q) life.add(SPECIES.american_alligator, q.x, q.z, { size: 1, state: 'idle', t: 1 }); // the marsh is full of them
    },
    mark: first(({ player: p, life }) => {
      if (p.h < -0.05) return null;
      p.shore ??= [40, 90, 160].reduce((a, far) => a ?? life.land.find(life.rnd, p.x, p.z, 4, far, (h, x, z) => h < -0.09 && h > SHALLOW && [0, 1, 2, 3].every((i) => life.land.height(x + Math.sin(i * 1.57) * 5, z + Math.cos(i * 1.57) * 5) > -0.6) && !life.land.clearOf({ x, z }, 1) && (life.people ?? []).every((w) => flat(w, { x, z }) > 25), 300), null);
      return p.shore && above(p.shore, 1, p.land);
    }),
  },
  lead: {
    /** She walks ahead, the others make up their minds and follow. */
    step(story, dt) {
      const { player: p, goal, life } = story;
      p.green ??= pasture(life, p.mob, 45, 75, (h, x, z) => fresh(p.land, x, z, h) > 0.55) ?? pasture(life, p.mob, 25, 45) ?? { x: p.x, z: p.z };
      const { mob, green } = p;
      mob.t = Math.max(mob.t, 20); // for now it has no other plans
      if (flat(mob, p) > 9 && flat(mob, p) < 45) mob.pull = Math.min(1, mob.pull + dt / 3); // where she stands and waits, they come
      if (flat(green, p) < 9) mob.to = green; // there she stops, and the herd catches up
      const come = mob.list.filter((c) => flat(c, green) < 14).length;
      goal.have = clamp(come / Math.max(1, mob.list.length - 1)) * (flat(green, p) < 14 ? 1 : 0.9);
      if (goal.have >= 1 && p.calf?.mode !== 'off') { p.green = null; story.done(); }
    },
    mark: first(({ player: p }) => (p.green && flat(p.green, p) > 5 ? above(p.green, 1.2, p.land) : null)),
  },
  bed: {
    step({ player: p, life }) {
      const { mob, land } = p;
      const wet = land.height(mob.x, mob.z) < 0.15;
      if (wet && !mob.to && !(mob.seeks > life.time)) { // nobody lies down in the wet: they go up to dry ground first
        const dry = (h) => h > 0.22;
        Object.assign(mob, { seeks: life.time + 4, after: true, to: pasture(life, mob, 6, 40, dry) ?? pasture(life, mob, 30, 90, dry) });
      }
      mob.stays = !wet && life.hour > 18.6; // no more moving on tonight
      p.down = p.still > 2.5 && !(p.wakes > life.time) && p.h > 0.06 && company(p) < 12 && (life.hour > 17 || life.hour < 6 || p.low > 0);
    },
    mark: first(({ player: p }) => (company(p) < 11 && p.h > 0.06 ? null : above(p.mob, 1.6, p.land))),
  },
};

const plan = (n) => {
  const food = eat(n * 2, `Graze ${n * 2} fresh patches`, 'Short, green grass shines a little. Walk up to it and lower your head.');
  const wallow = { kind: 'wallow', need: DIGS + ROLLS, text: 'Make a wallow', hint: 'Flies bite, and your coat is hot. Go to the low ground at the mark, tear up the soil, then lie down and roll.', nice: 'A coat against flies and sun' };
  const nurse = { kind: 'nurse', need: 7, text: 'Nurse your calf', hint: 'Call it with a deep grunt. Then stand still while it drinks.', nice: 'Fed and close to you' };
  const water = { kind: 'water', need: 3, text: 'Drink, and guard your calf', hint: 'Lead your calf to the edge of the marsh and drink. Alligators live here. If one comes, go and stand between them.', nice: 'Nobody touches your calf' };
  const lead = { kind: 'lead', need: 1, text: 'Lead the herd to fresh grass', hint: 'Walk ahead to the mark, slowly. They need a while to make up their minds, so wait for them on the way.', nice: 'The herd grazes here now' };
  const night = bed('Lie down with the herd', 'When it gets dark, stand still among the others on dry ground, with your calf beside you.');
  return { 3: [food, wallow, nurse, night], 4: [food, water, nurse, night], 5: [food, lead, wallow, night] }[n] ?? [food, water, wallow, night];
};

// ---- what is seen and heard ----
const WORDS = {
  strays: ['Your calf has wandered off into the grass. Call it.', { long: 5200 }],
  behind: ['Your calf cannot keep up. Go back, or call it.', { bad: true, long: 5200 }],
  tired: ['Your calf is swimming, and it is getting tired. Lead it to the bank.', { bad: true, long: 4600 }],
  intruders: ['People are too close, and your calf runs. Lead it away from the path. They should stay 75 feet away.', { bad: true, long: 6500 }],
  gator: ['An alligator swims toward your calf! Get between them, or charge.', { bad: true, long: 5200 }],
  alone: ['You are far from the herd. Go back to the others. A bison alone has only its own eyes and nose.', { bad: true, long: 6000 }],
  spent: ['Out of breath. Stand still for a while, or lie down.', {}],
};
const LOST = {
  calf: 'It was alone for too long. Another cow has brought it back. Keep it close.',
  herd: 'Too long alone. You are worn out from looking for the others.',
  gator: 'The alligator caught your calf by the leg! It tore itself free.',
};

function heard(what, data, p, { sound, effects, follow, ring, ui, tell, meet, buzz, g }) {
  if (what === 'calf') { meet(CALF.id); return true; } // it is hers, not a find
  const grunt = (deep, loud, wait = 0, pan = 0) => { sound.tone(deep, deep * 0.72, 0.34, loud * 0.5, wait, 'sawtooth'); sound.burst({ type: 'lowpass', from: deep * 5, to: deep * 2, long: 0.38, loud, wait, attack: 0.04, pan }); };
  const pan = data?.x === undefined ? 0 : -Math.sin(Math.atan2(data.x - p.x, data.z - p.z) - follow.view);
  const rip = (wait, loud) => sound.burst({ type: 'highpass', from: 2300, to: 1300, long: 0.16, loud, wait, attack: 0.02 });
  const head = ahead(p, 1.25);
  if (WORDS[what]) { const [text, opts] = WORDS[what]; if (what === 'spent' || what === 'gator') ui.hint(text, opts); else if (!(p.told?.[what] > g.time)) { (p.told ??= {})[what] = g.time + 25; ui.hint(text, opts); } if (what === 'gator') sound.sting(); return true; }
  if (what === 'moves') tell('moves', 'The herd moves on to other grass. Stay with it.', { long: 5200 });
  else if (what === 'attack') rip(0.1, 0.12);
  else if (what === 'call') { [0.2, 0.7].forEach((wait) => grunt(74, 0.7, wait)); effects.signs('note', head.x, p.y + 1.3, head.z, 0.14, 3); g.story?.called(); buzz(30); } else if (what === 'bleat' || what === 'answer') { // a calf grunts higher than its mother, and answers at once
    [0, 0.26].forEach((wait) => grunt(190, 0.4 * clamp(1.2 - flat(data, p) / 60, 0.2, 1), wait + (what === 'answer' ? 0.6 : 0), pan));
    effects.signs('note', data.x, data.y + 1, data.z, 0.1, 2);
  } else if (what === 'found') { effects.signs('heart', data.x, data.y + 0.9, data.z, 0.1, 2); ui.hint(null); } else if (what === 'back') { grunt(66, 0.4, 0.2); ui.cheer('With the herd again'); } else if (what === 'saved') { sound.chime(2); ui.cheer('It turned away'); } else if (what === 'run') { grunt(60, 0.5); buzz(30); } else if (what === 'hook') { grunt(80, 0.8); follow.shake = 0.7; } else if (what === 'bump') { sound.burst({ type: 'lowpass', from: 300, to: 60, long: 0.3, loud: 0.9 }); follow.shake = 1.2; buzz(90); } else if (what === 'paw') [0.45, 1.05, 1.7, 2.3].forEach((wait) => { sound.burst({ type: 'lowpass', from: 700, to: 130, long: 0.24, loud: 0.5, wait }); rip(wait, 0.16); });
  else if (what === 'rolls') [0.6, 1.5, 2.4, 3.3, 4.2].forEach((wait) => sound.burst({ type: 'lowpass', from: 480, to: 90, long: 0.5, loud: 0.45, wait, attack: 0.08 }));
  else if (what === 'rolled') { if (data.rolls >= ROLLS) ui.hint(p.mud > 0 ? 'Mud all over. It keeps flies off and cools you. The hollow fills with water now, and frogs will find it.' : 'Dust all over. It keeps flies off. In the next rain this hollow turns into a pond.', { long: 7500 }); } else if (what === 'shake') { grunt(70, 0.3, 0.2); [0.3, 0.5, 0.7, 0.9].forEach((wait) => sound.flap(0.4, 0.1 + wait * 0.4)); } else if (what === 'drink') [0.4, 1, 1.6, 2.2].forEach((wait) => sound.burst({ from: 420, to: 900, q: 3, long: 0.14, loud: 0.2, wait }));
  else if (what === 'hurt' && LOST[data.why]) { sound.hurt(); follow.shake = 1; buzz(120); ui.hint(LOST[data.why], { bad: true, long: 6000 }); } else return false;
  if (what === 'drink') ring(head.x, head.z, 0.2, -0.03);
  return true;
}

/** Each hoof that comes down: a thud, dust or mud, and a little of it reaches the eye. */
function tread(p, { effects, sound, follow, ring }) {
  const n = p.clip === 'run' ? 2 : 4; // a gallop is heard as two heavy beats, a walk as four light ones
  const foot = Math.floor(p.phase * n);
  if (foot === p.foot || p.v < 0.15 || !/run|move|swim/.test(p.clip)) return;
  p.foot = foot;
  const k = clamp(p.v / 12, 0.1, 1);
  const side = foot % 2 ? 0.22 : -0.22;
  const [x, z] = [p.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * 0.5, p.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * 0.5];
  if (p.h < -0.03) {
    effects.splash(x, 0, z, 0.25 + 0.8 * k, 5 + Math.round(16 * k));
    effects.silt(x, Math.min(p.h, -0.06), z, 0.5 + k, 2);
    ring(x, z, 0.3 + 0.5 * k, -0.03 - 0.05 * k);
    sound.splash(0.14 + 0.7 * k);
    return;
  }
  sound.burst({ type: 'lowpass', from: 170, to: 45, long: 0.13 + 0.1 * k, loud: 0.16 + 0.75 * k });
  if (p.v > 3 || p.land.coverAt(x, z, 2) > 0.4) effects.puff(x, p.h, z, 0.25 + 0.7 * k, 2 + Math.round(4 * k));
  follow.shake = Math.max(follow.shake, 0.12 + 0.42 * k);
}

/** Flies round her head and back, more of them the more they bother her. */
function flies(dt, p, { effects }) {
  p.buzz = (p.buzz ?? 0) - dt * p.itch * p.itch * (p.v < 2 ? 14 : 0);
  if (p.buzz > 0 || p.itch < 0.25) return;
  p.buzz = 1;
  const a = Math.random() * 6.3;
  const at = ahead(p, Math.random() * 1.7 - 0.7);
  effects.add('dust', at.x + Math.sin(a) * 0.55, p.y + 1.0 + Math.random() * 0.7, at.z + Math.cos(a) * 0.55, { size: 0.014, vx: Math.cos(a) * 0.9, vy: (Math.random() - 0.5) * 0.6, vz: -Math.sin(a) * 0.9, fall: 0, life: 0.5, tone: -0.8, strong: 3 });
}

function show(dt, p, game) {
  const { effects, tell, g } = game;
  shine(dt, p, game);
  tread(p, game);
  flies(dt, p, game);
  wear(p);
  redraw(p.land, g.time);
  if (p.itch > 0.75) tell('flies', 'Flies bite you, and your tail does not reach them all. Dust or mud on your coat would help.', { long: 5600 });
  if (p.calf && p.calf.floats && !p.waded) { p.waded = true; tell('swims', 'Your calf has to swim here. It can, but not for long.', { long: 5000 }); }
  const w = p.wallow;
  if (w && (p.state === 'paw' || (p.state === 'roll' && p.clip === 'roll')) && Math.random() < dt * 20) { // soil flies
    const wet = p.land.height(w.x, w.z) < 0.02;
    const at = p.state === 'paw' ? ahead(p, 0.9) : { x: p.x + (Math.random() - 0.5) * 1.6, z: p.z + (Math.random() - 0.5) * 1.6 };
    if (wet) effects.add('silt', at.x, p.h + 0.12, at.z, { size: 0.05, vx: (Math.random() - 0.5) * 2, vy: 1.6 + Math.random(), vz: (Math.random() - 0.5) * 2, life: 0.7, strong: 1.3 }); else effects.puff(at.x, p.h, at.z, 0.7, 2);
  }
  if (p.state === 'shake' && Math.random() < dt * 40) effects.puff(p.x + (Math.random() - 0.5), p.y + 1.1, p.z + (Math.random() - 0.5), 0.5, 2);
  if (U.uDay.value < 0.1) tell('night', 'It is dark. The herd lies close together, and somebody always listens.');
}

export default {
  name: 'American bison', lives: 'Grazes with her herd, rolls in dust and mud, keeps her calf close.',
  size: 0.88, main: ['bite', 'Graze'], back: 5.4, up: 1.95, look: 1.12, gap: 0.4,
  land: 1.7, water: 1.1, turn: 1.7, reach: 1.45, lunge: 0.7, cone: 0.9, width: 0.45,
  clip: 'eat', hit: 0.8, over: 1.7, meal: 1, hunger: 1 / 520, near: { all: 1, soar: 1 },
  front: 1.3, thick: 0.4, wide: 0.7, push: 0.75, mouth: () => [1.2, 0.2, 0.3], call: 'call',
  fears: 'Heat, deep water for her calf, and being alone', flight: 'Stay between it and your calf.', alone: true,
  changed: 'The park took its bulls out in 2012, so there are probably no small calves there now. A new wallow fills with water at once here. A real one waits for rain.',
  begin: 6.9, bed: [19.8, 5], plan, goals, press, steer, needs, heard, show, coat,
  sense: (p) => p.graze(p), leaves: { paynes: ['muhly_grass'] },
  rests: ({ player: p }) => p.still > 2 && p.h > 0.06 && company(p) < 12 && p.calf?.mode !== 'off',
  bodies: () => [CALF.id],
  icons: {
    charge: '<path d="M3 15c0-4 2.500-7 6.500-7 3 0 4 1.500 6.500 2l3.500-.5M4 15v4M8 15.500v3.500M14 14.500l1.500 4.500M18.500 14l1.500 4.500M19.500 9.500c1.800-.3 2.300-1.800 2-3.500M3 15c4 1 9 .5 13-1l3.500-1.500"/>',
    hoof: '<path d="M7 4h4v8l-1 6H5l1-6zM13 4h4v8l1 6h-5l-1-6M3 21h18"/>',
    roll: '<path d="M3 17c3 3 15 3 18 0M7 15c0-4 2-6 5-6s5 2 5 6M9 9 7.500 5M12 8.500V4.500M15 9l1.500-4"/>',
    drop: '<path d="M12 3.500c3 4 5.500 7 5.500 10.500a5.500 5.500 0 0 1-11 0C6.500 10.500 9 7.500 12 3.500z"/>',
  },
  born(p) {
    const { life, land } = p;
    regrow(land);
    Object.assign(p, { graze: browse({ good: fresh, plant: 'muhly_grass', feed: 0.1, again: 200 }), mud: 0, dust: 0, damp: 0, itch: 0.35, lone: 0, drunk: 0, low: 0 });
    gather(p, 5);
    const bear = () => { p.calf = calve(p); p.on('calf'); };
    if (life.herd.open) life.herd.open([CALF.id]).then(bear, () => {}); else bear(); // without a screen there is nothing to load
  },
  buttons(p, story) {
    const what = job(p);
    const { calf } = p;
    const main = { paw: ['hoof', 'Paw', { want: true }], roll: ['roll', 'Roll', { want: true }], drink: ['drop', 'Drink', { want: true }] }[what] ?? ['bite', 'Graze'];
    return { main, second: ['charge', 'Charge', { want: Boolean(calf?.foe), off: p.rest < 0.2 }], extra: ['call', 'Call', { want: calf?.mode === 'off' || (story.goal?.kind === 'nurse' && !story.goal.called) }], ready: 0 };
  },
  ends: {
    calf: () => ['Your calf is gone', 'It was out of sight for too long. In its first two weeks a calf is seldom more than ten feet from its mother, and the whole herd looks out for it.'],
    herd: () => ['You lost the herd', 'Bison live together, because many ears and noses notice danger sooner than two. A cow with a small calf needs the others.'],
    gator: () => ['Your calf is hurt', 'Large alligators sometimes catch calves of cattle at the water. Nobody has shown that they take bison here, but every mother keeps between her calf and the marsh.'],
    hunger: () => ['You ran out of strength', 'So big a body needs grass all day long. On a large open prairie there is always fresh grass somewhere else.'],
    heat: () => ['It got too hot', 'A big dark body warms up fast and cools down slowly. Bison rest at noon, in the wind, in the shade or in a muddy wallow.'],
  },
  lessons: { paynes: ['Ponds made by rolling', 'Where bison roll, the soil gets packed hard, and rain stays in the hollow for days or weeks. Frogs and insects use these small ponds. By grazing, bison also keep a prairie open and full of different plants.', 'american_bison'] },
};
