// The Florida sandhill crane, a parent on foot: it digs up food for its colts, calls and dances with its mate, warns the young, and stands up to hunters with open wings.
// p.family: mate, colts and the hunter that is after them (crane_family.js, crane_hunters.js). p.load: what the bill holds. p.brave: it stands with open wings. p.task: the goal of this moment.
import { SPECIES } from '../species.js';
import { around, clamp, damp, inText, turnTo } from '../util.js';
import { COLT, CRANE, HUNGRY, OPEN, act, bare, bill, carry, drop, facing, family, feed, flat, fold, gather, hide, hold, hungriest, keep, move, nearest, thing, way } from './crane_family.js';
import { bodies, comes, kicked, send } from './crane_hunters.js';
import { bed } from './goals.js';
import { patches, shine } from './graze.js';

const REACH = 0.46; // m from its feet to where the bill meets the ground
const GIVES = 1.9; // m: so near a colt can be fed
const MOVES = ['bow', 'leap', 'toss']; // of the dance
const ROOST = [-0.25, -0.05]; // the depth of the water it sleeps in: over a colt's feet and under its belly
const CRICKET = { id: 'tawny_mole_cricket', feed: 0.2, far: 0 };
const open = (land, x, z, h) => (h > -0.24 && h < 0.85 && land.coverAt(x, z, 0) < 0.85 && land.vegAt(x, z) < 1.6 ? 0.6 : 0); // soft ground without trees

// ---- food ----
/** What the next peck goes for: an animal within reach, or a soft spot in the ground. With a full bill nothing. */
function sense(p) {
  const { life, load, family: f } = p;
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff <= 0) { p.sniff = 8; p.around = patches(life, open, p.x, p.z, 6); }
  if (load || p.air || f.dance) return;
  let best = 1e9;
  life.all.forEach((c) => {
    if (!p.can(c) || (c.air && c.y - p.y > 1)) return;
    const [d, a] = [flat(c, p), facing(p, c)];
    if (d < 1.5 && a < (d < 0.6 ? 2.4 : 1.1) && d + a * 0.4 < best) { best = d + a * 0.4; p.target = c; }
  });
  if (!p.target) { const q = p.around.find((s) => life.full(s) && flat(s, p) < 1.15 && facing(p, s) < 1.2); if (q) p.target = { ...q, s: CRICKET, size: 0, alive: true, leaves: true, again: 110 }; }
  if (p.target) p.target.glow = 1;
}

/** The bill has gone into the ground: what was there? */
function dig(p, q) {
  const { life } = p;
  life.empty.set(q.key, life.time + q.again);
  p.food = Math.min(1, p.food + 0.03); // seeds, roots and very small things go down at once
  const roll = life.rnd();
  if (roll < 0.22) { p.on('roots', q); return; }
  if (q.y < -0.03 && life.place.id === 'paynes' && roll < 0.8) hold(life, p, SPECIES.everglades_crayfish, null, 0.75); else hold(life, p, CRICKET, 'tawny_mole_cricket');
  p.on('find', { ...p.load.c, s: p.load.s, h: q.y });
}

function swallow(p) {
  const { load, life } = p;
  p.food = Math.min(1, p.food + load.s.feed * p.hero.meal);
  p.on('eat', { ...load.c, s: load.s, h: p.h });
  drop(life, p);
}

/** What is in the bill is for itself: it is starving, or too hungry to sleep, or no colt wants it. */
const own = (p) => p.food < 0.2 || (p.task === 'bed' && p.food < 0.5) || !hungriest(p.family);
/** The hungry colt that is near enough to be fed. */
const near = (p) => { const c = p.family.colts.filter((k) => !k.hid && k.fill < HUNGRY + 0.1 && flat(k, p) < GIVES); return nearest(c, p); };

// ---- what the buttons do ----
/** A hunter that everybody has seen. */
const threat = (p) => { const { raid } = p.family; return raid?.seen && flat(raid.c, p) < 40 ? raid.c : null; };

function start(p, state, clip) { Object.assign(p, { state, t: 0, done: false }); act(p.life, p, clip); }

function main(p) {
  const { load, target } = p;
  if (p.air) { p.on('no'); return; }
  if (load) {
    p.child = own(p) ? null : near(p);
    if (p.child) start(p, 'give', 'give'); else if (own(p)) { swallow(p); start(p, 'gulp', 'watch'); } else p.on('wait');
    return;
  }
  p.prey = target;
  if (target?.leaves) start(p, 'probe', 'probe'); else { start(p, 'peck', 'peck'); p.on('peck'); }
}

/** One word for the third button, by what matters now. */
function job(p) {
  const { family: f, task } = p;
  if (f.dance) return 'toss';
  if (threat(p) && f.colts.some((c) => !c.hid)) return 'warn';
  if (!f.raid && (task === 'dance' || f.asks > 0) && flat(f.mate, p) < 12) return 'dance';
  return 'call';
}

function sing(p) {
  const { family: f, life } = p;
  start(p, 'call', 'answer');
  if (!f.raid && flat(f.mate, p) < 30) { f.mate.sings = 1.5; bare(life, f.mate); life.play(f.mate, 'call', 0, true); }
  if (!f.raid) gather(f);
  f.sung = true;
  p.on('call', f.mate);
}

/** The third button. */
function speak(p) {
  const { family: f } = p;
  if (p.state !== 'free' || p.air) return false;
  const what = job(p);
  if (what === 'toss') turn(p, 'toss');
  else if (what === 'dance') invite(p);
  else if (what === 'warn') { f.colts.forEach((c) => hide(p.life, c)); start(p, 'cry', 'watch'); p.on('warned'); } else sing(p);
  return true;
}

function press(p, input) {
  const { family: f } = p;
  if (f.dance) { if (input.took('main')) turn(p, 'bow'); else if (input.took('second')) turn(p, 'leap'); return true; }
  if (input.took('main')) { main(p); return true; }
  if (!p.air && threat(p)) { if (input.took('second')) { drop(p.life, p); start(p, 'stand', 'stand'); p.on('stand', f.raid.c); } return true; }
  p.second(input);
  return true;
}

// ---- the dance ----
/** You ask, or your mate has asked. */
function invite(p) {
  const { family: f, life } = p;
  drop(life, p); drop(life, f.mate);
  Object.assign(f.mate, { gives: null, digs: 0, sings: 0 });
  bare(life, f.mate);
  f.asks = 0;
  f.dance = { t: 0, step: 0, need: f.steps ?? 5, show: null, own: null, away: 0, rest: 0 };
  p.on('dance');
}

/** Your turn: the mate joins in, and so do the colts. */
function turn(p, name) {
  const { family: f, life } = p;
  const { dance: d } = f;
  if (d.own || d.end || d.rest > 0.25 || !d.show) return;
  const same = d.show === name;
  d.own = name;
  start(p, 'dance', name);
  act(life, f.mate, name);
  f.colts.forEach((c) => { c.hid = null; c.hop = life.rnd.range(0.05, 0.6); });
  if (name === 'toss') [p, f.mate].forEach((c) => { c.tuft = 'none'; });
  p.on('step', { name, same, step: d.step });
}

/** What the mate shows next: never the same twice. */
function next(p) {
  const { family: f, life } = p;
  const { dance: d } = f;
  d.show = life.rnd.pick(MOVES.filter((m) => m !== d.show));
  d.t = 0;
  act(life, f.mate, d.show);
  if (d.show === 'toss') f.mate.tuft = 'none';
}

/** Grass in the bill, then in the air. */
function grass(p, c) {
  const { life } = p;
  const t = c.clip === 'toss' ? c.phase : 1;
  if (c.tuft === 'none' && t > 0.24 && t < 0.56) c.tuft = thing(life, 'grass_tuft', bill(c));
  if (!c.tuft?.s) return;
  if (t < 0.56) { Object.assign(c.tuft, bill(c), { yaw: c.yaw + 1.57 }); return; }
  life.all.splice(life.all.indexOf(c.tuft), 1);
  c.tuft = null;
  for (let i = 0; i < 9; i += 1) { const a = c.yaw + life.rnd.range(-1.6, 1.6); const k = life.rnd.range(0.3, 1.1); thing(life, 'grass_tuft', bill(c), { size: life.rnd.range(1.1, 2.1), tone: 1.5, yaw: life.rnd() * 6.28, vx: Math.sin(a) * k, vy: life.rnd.range(2.2, 3.4), vz: Math.cos(a) * k, spin: life.rnd.range(-7, 7), left: 2.4, clip: 'idle' }, FALL); }
  p.on('toss', c);
}
/** Dry grass is light: it rises, turns and sails down. */
const FALL = {
  think: () => true,
  step(life, c, dt) {
    c.vy = damp(c.vy, -1.5, 1.6, dt);
    const down = c.y <= Math.max(c.h, 0) + 0.02;
    if (!down) { c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.pitch += c.spin * dt; c.yaw += c.spin * 0.4 * dt; c.h = life.land.height(c.x, c.z); }
    c.left -= dt;
    if (c.left <= 0) { const i = life.all.indexOf(c); if (i >= 0) life.all.splice(i, 1); }
  },
};

/** Both face each other a few steps apart. The mate shows a move, you take a turn, and in the end you leap and call together. */
function dancing(p, dt, dir, push) {
  const { family: f, life } = p;
  const { dance: d, mate: m } = f;
  d.t += dt;
  p.v = damp(p.v, 0, 9, dt);
  p.yaw = turnTo(p.yaw, way(p, m), 5 * dt);
  m.yaw = turnTo(m.yaw, way(m, p), 5 * dt);
  m.goal = null;
  [p, m].forEach((c) => grass(p, c));
  d.away = push > 0.5 && !d.own ? d.away + dt : 0;
  if (d.away > 0.6 || (f.raid?.seen && !d.own)) { f.dance = null; bare(life, m); m.busy = 1; return; } // it walks off
  // the mate takes its place
  const gap = flat(m, p);
  const off = 2.5 - gap;
  if (!d.set) {
    if (Math.abs(off) < 0.2 || d.t > 4) { d.set = true; d.t = 0; d.rest = 0.3; } else {
      Object.assign(m, { goal: { x: p.x + Math.sin(way(p, m)) * 2.5, z: p.z + Math.cos(way(p, m)) * 2.5 }, state: 'go' });
      life.walk(m, dt, 1.6); life.step(m, dt, false); m.y = life.land.height(m.x, m.z);
    }
    free(p, dt);
    return;
  }
  move(life, m, dt);
  if (m.phase > 0.99 && m.once) { bare(life, m); life.play(m, 'idle'); }
  if (d.own) { // you are in the air, or bent down to the ground
    move(life, p, dt);
    if (p.phase < 0.99) return;
    bare(life, p);
    p.state = 'free';
    if (d.end) { f.dance = null; f.party = true; f.asks = 0; f.idle = -60; p.rest = Math.min(1, p.rest + 0.2); sing(p); p.on('danced', { steps: d.step }); return; }
    d.step += 1;
    Object.assign(d, { own: null, rest: 0.35, t: 0 });
    if (d.step >= d.need) { d.end = true; d.rest = 0.2; }
    return;
  }
  free(p, dt);
  d.rest = Math.max(0, d.rest - dt);
  if (d.end) { if (d.rest <= 0) { d.own = 'leap'; start(p, 'dance', 'leap'); act(life, m, 'leap'); f.colts.forEach((c) => { c.hop = life.rnd.range(0.05, 0.4); }); p.on('step', { name: 'leap', same: true, step: d.step }); } return; }
  if (d.rest <= 0 && (!d.show || d.t > 5.5 || d.step !== d.shown)) { d.shown = d.step; next(p); }
}

// ---- moving ----
/** On its feet, without a step. */
function free(p, dt) { bare(p.life, p); p.life.play(p, 'idle'); move(p.life, p, dt); }

const done = (p) => { bare(p.life, p); p.state = 'free'; };

const DO = {
  peck(p, dt) {
    const { prey, life } = p;
    const d = prey?.alive ? flat(prey, p) : 0;
    if (!p.done && prey?.alive) { p.yaw = turnTo(p.yaw, way(p, prey), 11 * dt); p.v = clamp((d - REACH) / Math.max(0.21 - p.t, dt), 0, 5.5); } else p.v = damp(p.v, 0, 12, dt);
    if (!p.done && p.t >= 0.21) {
      p.done = true;
      if (!prey?.alive || d > REACH + 0.42) { p.on('miss', prey); if (prey?.alive) life.flee(prey, p); } else { const { s, size } = prey; life.eaten(prey, p); hold(life, p, s, null, size); p.on('find', { ...prey, s }); }
    }
    if (p.t > 0.62) done(p);
  },
  probe(p, dt) {
    const { prey } = p;
    if (p.t < 0.3) { p.yaw = turnTo(p.yaw, way(p, prey), 8 * dt); p.v = clamp((flat(prey, p) - REACH) / Math.max(0.3 - p.t, dt), 0, 3); } else p.v = 0;
    if (p.t > 0.32 && !p.stab) { p.stab = true; p.on('stab', prey); }
    if (!p.done && p.t > 1.2) { p.done = true; dig(p, prey); }
    if (p.t > 1.5) { p.stab = false; done(p); }
  },
  give(p, dt) {
    const { child: c, family: f, life } = p;
    p.v = 0;
    if (f.colts.includes(c)) { p.yaw = turnTo(p.yaw, way(p, c), 6 * dt); if (p.t < 0.5) c.comes = 1; }
    if (!p.done && p.t > 0.75) { p.done = true; if (f.colts.includes(c) && p.load) { drop(life, p); feed(f, c, p); } }
    if (p.t > 1.45) done(p);
  },
  gulp(p) { p.v = 0; if (p.t > 0.5) done(p); },
  cry(p) { p.v = 0; if (p.t > 0.7) done(p); },
  call(p) { p.v = 0; if (p.t > 1.5) done(p); },
  dance(p, dt, dir, push) { p.v = 0; if (p.family.dance) dancing(p, dt, dir, push); else done(p); },
  /** Wings open, bill down, step by step towards the hunter. Let go, and it folds them again. */
  stand(p, dt, dir, push, input) {
    const c = p.family.raid?.c;
    if (c) p.yaw = turnTo(p.yaw, way(p, c), 5 * dt); else if (dir !== null) p.yaw = turnTo(p.yaw, dir, 3 * dt);
    if (input.took('main')) { start(p, 'kick', 'kick'); p.on('kick'); return; }
    if ((!input.held.second && p.t > 1.6) || (!c && p.t > 0.8)) { fold(p); Object.assign(p, { state: 'fold', t: 0 }); return; }
    const back = dir !== null && Math.abs(around(p.yaw, dir)) > 1.9;
    p.v = damp(p.v, back ? 0 : push * 1.1, 6, dt);
    act(p.life, p, p.v > 0.12 ? 'march' : 'stand', false);
    p.huff = (p.huff ?? 0) - dt;
    if (p.huff <= 0) { p.huff = 1.5; p.on('hiss'); }
  },
  kick(p, dt, dir, push, input) {
    p.v = damp(p.v, p.t < 0.45 ? 1.2 : 0, 8, dt);
    if (!p.done && p.t > 0.42) { p.done = true; if (kicked(p.family)) p.on('hit', p.family.raid?.c); }
    if (p.t > 0.94) { if (input.held.second && p.family.raid) { Object.assign(p, { state: 'stand', t: 0 }); act(p.life, p, 'stand', false); } else { fold(p); Object.assign(p, { state: 'fold', t: 0 }); } }
  },
  fold(p) { p.v = 0; if (p.t > 0.2) done(p); },
  sleep(p, dt) { if (!p.family.kept) { p.family.kept = true; keep(p.family, p.life.hunt.day ?? 1); } p.v = 0; act(p.life, p, 'sleep', false); move(p.life, p, dt); },
};

function steer(p, dt, dir, push, input) {
  const { family: f, life, land } = p;
  p.brave = p.state === 'stand' || p.state === 'kick';
  if (p.air) { p.treeIn = 1; p.tree = null; p.fly(dt, dir, push, input); carry(life, p, dt); return; } // it never looks for a tree: a crane cannot hold on to a branch
  const what = f.dance && p.state === 'free' ? dancing : DO[p.state];
  if (!what) { p.hero.land = threat(p) ? 1.6 : 1.15; p.walk(dt, dir, push); carry(life, p, dt); return; }
  what(p, dt, dir, push, input);
  if (!['dance', 'sleep'].includes(p.state) && p.state !== 'free' && what !== dancing) { const k = p.clip === 'march' ? clamp(p.v / 0.55, 0.5, 2) : 1; move(life, p, dt * k); }
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  land.clearOf(p, p.hero.width);
  p.h = land.height(p.x, p.z);
  p.y = damp(p.y, p.h, 16, dt);
  life.lean(p, dt);
  carry(life, p, dt);
}

/** Every step while it is awake: the hunters, the wishes of the mate. */
function needs(p, dt) {
  const { family: f, life, task } = p;
  f.seen = life.time;
  life.all.forEach((c) => { if (c.prey === p && c.hunts !== 'raid') Object.assign(c, { prey: null, state: 'idle', t: 3 }); }); // who comes for this family comes by its own rules
  f.roost = task === 'bed' && p.h < ROOST[1] && p.h > ROOST[0] - 0.05 && life.hour > 19;
  const safe = f.dance || f.roost || p.air || (task === 'dance' && life.hour < 19.5);
  if (!f.raid && !safe) { f.wait -= dt; if (f.wait <= 0) send(f); }
  f.idle = p.still > 0.5 && !p.load && !f.raid && !hungriest(f) ? (f.idle ?? 0) + dt : Math.min(f.idle ?? 0, 0);
  f.asks = Math.max(0, (f.asks ?? 0) - dt);
  if (f.idle > 7 && !f.dance && life.hour < 19.5 && p.state === 'free') { f.idle = -70; f.asks = 12; f.mate.bows = 1.7; act(life, f.mate, 'bow'); p.on('asks', f.mate); }
}

// ---- the day ----
const over = (at, high) => at && { x: at.x, y: Math.max(at.y ?? 0, 0) + high, z: at.z };
/** For every goal: what it is, and the way back to the family. */
function mark(story, then) {
  const { player: { family: f, load, air }, player: p } = story;
  if (f.dance) return null;
  if (flat(f.mate, p) > (air ? 14 : 24)) return over(f.mate, 1.4);
  if (load) { const c = hungriest(f); return c && flat(c, p) > 5 ? over(c, 0.7) : null; }
  return then?.(story) ?? null;
}
const soil = ({ idle, life, player: p }) => { if (p.around?.length && idle < 18) return null; const [q] = patches(life, open, p.x, p.z, 26); return q ? { x: q.x, y: Math.max(q.y, 0) + 0.3, z: q.z } : null; };
/** Nobody is left to feed or to guard. The day goes on. */
function alone(story) {
  const { goal, player: { family: f } } = story;
  if (f.colts.length || !f.lost || goal.kind === 'eat') return false;
  Object.assign(goal, { kind: 'eat', have: 0, need: 3, text: 'Eat 3 times', nice: 'Life goes on', hint: 'You still have your mate. Eat, and keep each other company. Cranes can nest again.' });
  story.own = goal.hint;
  story.on('goal', goal);
  return true;
}
const step = (story) => { story.player.task = story.goal.kind; };

const goals = {
  eat: { step, mark: (story) => mark(story, soil) },
  feed: { step(story) { step(story); const { family: f } = story.player; if (!alone(story) && f.given > 0) { f.given -= 1; story.did('feed'); } }, mark: (story) => mark(story, soil) },
  answer: {
    step(story, dt) {
      step(story);
      const { player: p, life, player: { family: f } } = story;
      if (f.raid) return;
      f.far ??= life.rnd() * 6.28;
      f.asked = Math.max(0, (f.asked ?? 0) - dt);
      f.quiet = (f.quiet ?? 2.5) - dt;
      if (f.quiet <= 0) { f.quiet = 11; f.asked = 8; f.sung = false; p.on('neighbors', { x: p.x + Math.sin(f.far) * 120, z: p.z + Math.cos(f.far) * 120 }); }
      if (f.sung) { f.sung = false; if (f.asked > 0) { f.asked = 0; f.quiet = 8; story.did('answer'); } }
    },
    mark: (story) => mark(story),
  },
  guard: {
    step(story) {
      step(story);
      if (alone(story)) return;
      const { family: f } = story.player;
      if (!f.raid) f.wait = Math.min(f.wait, 9);
      if (f.safe) { f.safe = false; story.did('guard'); }
    },
    mark: (story) => mark(story),
  },
  dance: {
    step(story) { step(story); const { family: f } = story.player; f.steps = story.goal.need; story.goal.have = Math.min(story.goal.need - 0.01, f.dance ? f.dance.step : 0); if (f.party) { f.party = false; story.done(); } },
    mark: (story) => mark(story, ({ player: p }) => (flat(p.family.mate, p) > 8 ? over(p.family.mate, 1.4) : null)),
  },
  bed: {
    step,
    mark: (story) => mark(story, ({ player: p, life, rnd, empty }) => {
      if (empty) return soil({ idle: 99, life, player: p });
      if (p.h < ROOST[1] && p.h > ROOST[0]) return null;
      if (!story.spot || flat(story.spot, p) > 60) story.spot = [12, 30, 70, 160].reduce((a, far) => a ?? life.land.find(rnd, p.x, p.z, 0, far, (h, x, z) => h > ROOST[0] + 0.03 && h < ROOST[1] - 0.03 && life.land.vegAt(x, z) < 2 && [0, 1.57, 3.14, 4.71].every((b) => { const g = life.land.height(x + Math.sin(b) * 1.6, z + Math.cos(b) * 1.6); return g < 0.02 && g > -0.6; }), 160), null);
      return over(story.spot, 0.4);
    }),
  },
};

function plan(n) {
  const steps = Math.min(n + 1, 6);
  return [
    { kind: 'feed', need: n, text: `Feed your colts ${n} times`, hint: 'Young cranes are called colts. Yours need food from your bill. Walk to a glint in the grass and tap Probe, then feed the colt that begs.', nice: 'Full bellies' },
    n % 2 ? { kind: 'answer', need: 3, text: 'Answer the neighbors 3 times', hint: 'Far away another pair is calling. When you hear them, tap Call. You call twice, your mate once.', nice: 'This marsh is yours' }
      : { kind: 'guard', need: 1, text: 'Keep your colts safe from a hunter', hint: 'Stay with your colts and watch your mate. When a hunter comes, tap Warn. Then hold Stand and walk at it.', nice: 'Brave parents' },
    { kind: 'dance', need: steps, text: `Dance ${steps} steps with your mate`, hint: 'Go to your mate and tap Dance. Your mate shows a step, and the button for it glows.', nice: 'Bow, leap, throw grass' },
    bed('Sleep in shallow water', 'At dusk lead your family into shallow water, over your feet but not deep, and stand still. There you hear every splash of a hunter.'),
  ];
}

/** Here it can sleep: in shallow water, with all of its young, and with no hunter about. */
const rests = ({ player: p }) => p.still > 0.8 && p.h <= ROOST[1] && p.h >= ROOST[0] && !p.family.raid && !p.family.dance && !p.load && p.family.colts.every((c) => !c.hid && flat(c, p) < 5);

// ---- sounds and words ----
/** Her two short notes, or his long one. The voice is a recording, a little higher for her. */
function bugle(sound, far, pan, her) { if (her) [150, 700].forEach((ms) => setTimeout(() => sound.voice(CRANE, far, pan, { most: 0.75, rate: 1.28 }), ms)); else sound.voice(CRANE, far, pan, { most: 1.35 }); }
const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99, 880];

function heard(what, data, p, game) {
  const { g, guide, sound, effects, follow, ui, ring, tell, meet, fed, buzz } = game;
  const f = p.family;
  const side = (c) => { const d = Math.max(1, flat(c, p)); return [clamp(d / 60, 0.03, 0.92), (-Math.cos(follow.view) * (c.x - p.x) + Math.sin(follow.view) * (c.z - p.z)) / d]; };
  const word = (c) => inText(guide[c.s.id].name);
  const tip = () => bill(p);
  const say = {
    family() { meet(COLT); if (data.again) ui.hint('A year has passed. Two new colts walk behind you.', { long: 5500 }); },
    peep() { const [far, pan] = side(data); [0, 0.13].forEach((wait) => sound.burst({ from: 2500, to: 3300, q: 14, long: 0.1, loud: 0.32 * (1 - far), wait, pan, attack: 0.02 })); effects.signs('note', data.x, data.y + 0.62, data.z, 0.045, 1); },
    peck() { sound.burst({ from: 1500, to: 600, long: 0.07, loud: 0.22 }); },
    stab() { const at = tip(); if (data.y < -0.02) { if (g.time > 60) tell('paint', 'Before they nest, some cranes rub wet mud into their feathers. Brown birds are hard to see in a marsh.', { long: 6000 }); sound.splash(0.25); ring(at.x, at.z, 0.25, -0.04); effects.splash(at.x, 0, at.z, 0.22, 5); } else [0, 0.33, 0.62].forEach((wait) => sound.burst({ from: 620, to: 240, long: 0.09, loud: 0.3, wait })); effects.puff(at.x, Math.max(data.y, 0) + 0.04, at.z, 0.16, 3); },
    roots() { sound.eat(); tell('roots', 'Seeds and roots. You swallow them yourself. Try the next glint.', { long: 4200 }); },
    find() { sound.chime(1); buzz(20); meet(data.s.id); ui.find(data.s.id, hungriest(f) ? 'Caught! Take it to a hungry colt.' : 'Caught! Swallow it.'); if (data.s.id === 'tawny_mole_cricket') tell('cricket', 'A mole cricket. They came from South America, and they tunnel under lawns and eat the grass. Cranes dig them up.', { long: 6000 }); },
    wait() { ui.hint('Wait for a hungry colt to run to you.', { long: 2600 }); },
    eat() { sound.eat(); fed(data); },
    miss() { if (data) tell('miss', 'Missed! Walk slowly, and get closer first.'); else tell('dry', 'Nothing here. Look for a glint in the grass.'); },
    fed() { sound.eat(); effects.signs('heart', data.x, data.y + 0.6, data.z, 0.07, 3); buzz(20); tell('fed', 'A colt walks and swims soon after it hatches, but it takes more than two months until it can fly.', { long: 6000 }); },
    helped() { effects.signs('heart', data.x, data.y + 0.6, data.z, 0.05, 1); tell('helped', 'Your mate feeds them too. Cranes raise their young together.', { long: 5000 }); },
    // ---- hunters ----
    warn() {
      const [far, pan] = side(f.mate);
      sound.voice(CRANE, far, pan, { most: 0.55, rate: 0.92, loud: 1.2 });
      setTimeout(() => sound.sting(), 350);
      buzz([60, 40, 60]);
      ui.hint(f.colts.length ? `Your mate sees a ${word(data)}! Tap Warn, then hold Stand.` : `Your mate sees a ${word(data)}! Hold Stand and face it.`, { bad: true, long: 4800 });
    },
    warned() { sound.voice(CRANE, 0, 0, { most: 0.42, rate: 0.84, loud: 1.1 }); tell('warned', 'Your colts drop into the grass and keep still. They are hard to see now.', { long: 4200 }); },
    set() { sound.burst({ type: 'lowpass', from: 300, to: 120, long: 0.4, loud: 0.35 }); if (!p.brave) ui.hint('It gets ready. Hold Stand now!', { bad: true, long: 2000 }); },
    rush() { const [far, pan] = side(data); follow.shake = Math.max(follow.shake, 0.6); buzz(60); sound.burst({ from: 1500, to: 300, long: 0.45, loud: 0.5 * (1 - far), pan }); if (data.air) { sound.voice(data.s.id, far * 0.5, pan, { most: 1.6 }); if (!p.brave) ui.hint('It dives! Hold Stand next to your colts.', { bad: true, long: 2200 }); } },
    stand() { sound.flap(1); tell('stand', 'Open wings make you look huge: more than six feet from tip to tip. Walk at it, and tap Kick when it is close.', { long: 5000 }); },
    hiss() { sound.burst({ type: 'highpass', from: 2300, to: 3400, long: 0.8, loud: 0.13, attack: 0.12 }); },
    kick() { sound.flap(1); },
    hit() { sound.burst({ type: 'lowpass', from: 420, to: 90, long: 0.18, loud: 0.8 }); follow.shake = 0.8; buzz(50); effects.puff(p.x + Math.sin(p.yaw) * 0.7, Math.max(p.h, 0) + 0.3, p.z + Math.cos(p.yaw) * 0.7, 0.5, 6); },
    shied() { sound.flap(0.8); ui.hint('It turns away. Keep your wings open, it comes back.', { bad: true, long: 3000 }); },
    drove() { sound.chime(3); ui.hint(f.colts.some((c) => c.hid) ? `The ${word(data)} has had enough. Tap Call to bring your colts back.` : `The ${word(data)} has had enough.`, { long: 4200 }); },
    gone() { ui.hint(f.colts.length ? 'It found nobody and goes away. Tap Call to bring your colts back.' : 'It goes away.', { long: 4200 }); },
    quiet() {},
    lost() {
      sound.tone(220, 165, 1.6, 0.12, 0, 'triangle');
      buzz(120);
      ui.hint(f.colts.length ? `The ${word(data.by)} took one of your colts. Many young cranes die before they can fly. Stay close to the other one.` : `The ${word(data.by)} took your last colt. That happens to many crane families. You two can nest again.`, { long: 8000 });
    },
    // ---- calls and the dance ----
    call() {
      const [far, pan] = side(f.mate);
      bugle(sound, 0, 0, true);
      if (f.mate.sings > 0) bugle(sound, far, pan, false);
      [p, f.mate].forEach((c, i) => { if (!i || c.sings > 0) effects.signs('note', c.x, c.y + 1.5, c.z, 0.08, i ? 1 : 2); });
      if (f.asked > 0) sound.chime(1);
      tell('unison', 'She calls twice, he calls once. Pairs call together like this, and it carries for up to two miles.', { long: 6000 });
    },
    neighbors() { const [, pan] = side(data); bugle(sound, 0.62, pan, false); setTimeout(() => bugle(sound, 0.66, pan, true), 1500); ui.hint('Another pair calls from far away. Tap Answer!', { long: 3600 }); },
    asks() { sound.voice(CRANE, 0.35, 0, { most: 0.4, rate: 1.1 }); ui.hint('Your mate bows to you. Tap Dance!', { long: 4200 }); },
    dance() { sound.chime(2); ui.hint('Your mate shows a step. Tap the button that glows.', { long: 4200 }); },
    step() {
      const k = NOTES[Math.min(data.step, NOTES.length - 1)];
      sound.tone(k, k, 0.7, 0.13, 0, 'triangle'); sound.tone(k * 1.5, k * 1.5, 0.6, 0.05, 0.12, 'triangle');
      if (data.name === 'leap') { sound.flap(1); setTimeout(() => sound.flap(0.7), 420); }
      buzz(20);
      if (data.same) [p, f.mate].forEach((c) => effects.signs('spark', c.x, c.y + 1.3, c.z, 0.07, 4)); else tell('own', 'Your own step, and your mate joins in. No two dances are the same.', { long: 3500 });
    },
    toss() { sound.burst({ type: 'highpass', from: 2800, to: 1700, long: 0.3, loud: 0.2, attack: 0.04 }); },
    danced() { sound.chime(4); [p, f.mate, ...f.colts].forEach((c) => effects.signs('heart', c.x, c.y + (c.young ? 0.6 : 1.4), c.z, 0.08, 2)); tell('danced', 'Cranes of all ages dance, not only pairs in spring. Colts join in too.', { long: 6000 }); },
  }[what];
  if (!say) return false;
  say();
  return true;
}

/** Every frame: glints over the soft ground, rings in the water, a view of both dancers, and what people have to do with cranes. */
function show(dt, p, game) {
  const { g, follow, ring, tell } = game;
  const { family: f, hero } = p;
  if (!p.load && !f.dance && !p.air) shine(dt, p, game);
  const slow = 1 - Math.exp(-2.2 * dt);
  const m = f.mate;
  hero.loose = Boolean(f.dance);
  if (f.dance) { // from the side, so that both are in the picture
    f.dance.eye ??= Math.sign(around(way(p, m), follow.view)) || 1;
    if (follow.free > 1) follow.view += around(follow.view, way(p, m) + f.dance.eye * (follow.camera.aspect < 0.8 ? 0.55 : 0.95)) * slow;
  }
  hero.back += ((f.dance ? 4.7 : 3.3) - hero.back) * slow;
  hero.up += ((f.dance ? 0.5 : 0.72) - hero.up) * slow;
  f.wet = (f.wet ?? 0) - dt;
  if (f.wet <= 0) { f.wet = 0.24; [p, m, ...f.colts].forEach((c) => { if (!c.air && c.h < -0.03 && c.v > 0.2) ring(c.x, c.z, c.young ? 0.09 : 0.14, -0.018); }); }
  if (g.people.crew?.some((c) => flat(c, p) < 16)) tell('people', 'People watch you. Feeding cranes is against the law in Florida: a crane that expects food walks up to cars, roads and dogs.', { long: 7000 });
}

const icons = {
  probe: '<path d="M14 3c-4 1-6 3-6 6 0 2 1.500 3 1.500 5M14 3c1.500 0 2.500.8 2.500 2S15.500 7 14 7M9.500 14L8 21M3 18.500c2-1 3-1 4.200-.5M10 18c3-1 7-1 11 .5"/>',
  wings: '<path d="M12 15V6c0-2.500 2.600-3 3.400-1l2.600.8M12 9.500C9 7.500 5 7.500 1.500 9.500L4 11.500l-.8 2.500 3-.5.3 2.500 2.500-1.500c1 1 2 1.500 3 1.500M12 9.500c3-2 7-2 10.500 0L20 11.500l.8 2.500-3-.5-.3 2.500-2.500-1.500c-1 1-2 1.500-3 1.500M10.800 16v5.500H9M13.200 16v5.500H15"/>',
  kick: '<path d="M4 4l5 7 8 1M17 12l4-3M17 12l4.500 0M17 12l4 3M9 11l-3 9"/>',
  warn: '<path d="M4 10v4h3l5 4V6l-5 4zM16 9c1 1 1.500 2 1.500 3S17 14 16 15M18.500 6c2 1.500 3 3.500 3 6s-1 4.500-3 6"/>',
  bow: '<path d="M15 13v8.500M18 12.500v9M21.500 9c-1.500 3-4 4-7 4-3 0-4.500-2-6-2-2.500 0-3.500 3-3.500 6.500l-2 2.500M14 12.500c0-4-1.500-7-5-10M17 12c1.500-3.500 1.500-6.500 0-9.500"/>',
  toss: '<path d="M12 21v-7M12 14c-1-2.500-3-4-5.500-4.500M12 14c1-2.500 3-4 5.500-4.500M5 5l2 2M12 3v3.500M19 5l-2 2M2.500 13l2.500-.5M21.500 13l-2.500-.5"/>',
};

function buttons(p) {
  const { family: f, load, target, air } = p;
  const free = p.state === 'free';
  if (f.dance) {
    const d = f.dance;
    const on = d.set && !d.own && !d.end ? d.show : null;
    return { main: ['bow', 'Bow', { want: on === 'bow', off: on !== 'bow' }], second: ['leap', 'Leap', { want: on === 'leap' }], extra: ['toss', 'Toss', { want: on === 'toss' }] };
  }
  const foe = !air && threat(p);
  let main = ['probe', 'Probe', { off: air || !target, want: Boolean(target) }];
  if (p.brave) main = ['kick', 'Kick', { want: Boolean(foe) && flat(foe, p) < 2.7 }];
  else if (load && own(p)) main = ['bite', 'Swallow', { off: air, want: true }];
  else if (load) main = ['feed', 'Feed', { off: air || (free && !near(p)), want: Boolean(near(p)) }];
  else if (target && !target.leaves) main = ['bite', 'Catch', { want: true }];
  const asked = f.asked > 0;
  const extra = { warn: ['warn', 'Warn', { want: true }], dance: ['dance', 'Dance', { want: true }], call: ['call', asked ? 'Answer' : 'Call', { want: asked || (!f.raid && f.colts.some((c) => c.hid)), hidden: air }] }[job(p)] ?? ['call', 'Call'];
  return { main, second: foe ? ['wings', 'Stand', { want: !p.brave && flat(foe, p) < 14 }] : ['fly', air ? 'Climb' : 'Fly'], extra };
}

export default {
  name: 'Sandhill crane', lives: 'Walks with its family, digs up food for the young, dances with its mate.', size: 1, main: ['probe', 'Probe'], back: 3.3, up: 0.72, look: 0.72, far: 5.6, high: 1.7, gap: 0.24,
  land: 1.15, water: 1.15, turn: 3.2, reach: 0.95, lunge: 0.5, cone: 1.1, width: 0.16, deepest: -0.36, clip: 'peck', hit: 0.21, over: 0.62, meal: 1, hunger: 1 / 430, near: { all: 1, soar: 1 }, air: 10.5, call: 'answer',
  front: 0.5, thick: 0.3, wide: 0.3, push: 0.24, wake: 0, home: 'marsh', flies: true, alone: true, mouth: () => [0.31, 1.1, 0.1],
  fears: 'Bobcats, alligators and eagles that come for its young', flight: 'Hold Stand and face it!',
  changed: 'Hunters come more often than on a real day, and the mate shows each step of the dance first.',
  begin: 7.4, bed: [19.5, 6], meets: ['tawny_mole_cricket', 'great_horned_owl'],
  bodies: (place) => [COLT, OPEN, 'tawny_mole_cricket', 'grass_tuft', ...bodies(place)], comes,
  plan, goals, press, steer, needs, sense, rests, heard, show, buttons, icons,
  born(p) {
    p.hero = { ...p.hero };
    p.call = () => speak(p);
    Object.assign(p, { load: null, brave: false, task: 'feed' });
    family(p);
  },
  lessons: {
    paynes: ['Two kinds of winter', 'Florida sandhill cranes stay all year and raise their young here. In winter about 25,000 cranes from the north join them, then fly home. The ones that stay are far fewer, only 4,000 to 5,000, and the state lists them as threatened. They need shallow marshes for the nest and open grass beside them for food.', CRANE],
    scrub: ['Cranes among houses', 'Where marshes were drained and prairies built over, cranes now walk on pastures, golf courses and lawns. Many die on roads. You can help: slow down for them, keep dogs on a leash, and never feed a crane. Fed cranes lose their fear of people and cars, and feeding them has been against the law since 2002.', CRANE],
  },
  ends: {
    eaten: (by) => [`The ${by.s.id === 'american_alligator' ? 'alligator' : 'bobcat'} caught you`, 'Few hunters can take a grown crane, but bobcats and alligators do. That is why cranes sleep standing in shallow water: they hear every step and every splash.'],
    hunger: () => ['You ran out of food', 'Crane parents give much of what they find to their young. They need wide wet meadows, where every step turns something up.'],
  },
};
