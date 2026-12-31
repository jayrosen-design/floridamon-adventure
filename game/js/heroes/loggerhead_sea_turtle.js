// The loggerhead sea turtle: long dives, slow wings, jaws that crush shells. On the reef it spends a day at sea, at the Cape it comes ashore for one night to lay its eggs (see nesting.js).
import { around, clamp, damp, turnTo } from '../util.js';
import { bed, eat, mate } from './goals.js';
import { ashore, buttons, crawl, goals, light, said, work } from './nesting.js';
import draw from './turtle_scene.js';

const DEEP = -0.42; // where the water carries it, m
/** Shelves of rock at the foot of the fore reef: x, z, and the way uphill. */
const SHELVES = { reef: [[114, 0, -1.56], [104, 28, -2.26], [101, -18, -2.09]] };
const ROOF = 0.64; // how high a shelf hangs over its floor

const near = (p, o) => Math.hypot(o.x - p.x, o.z - p.z);

/** The shelf that is close, or the nearest one with far = 1e9. */
function shelf(p, far = 1.3) { return p.shelves.filter((s) => near(p, s) < far).sort((a, b) => near(p, a) - near(p, b))[0] ?? null; }

const under = (p) => p.y < (shelf(p)?.y ?? -99);
/** The open side of the nearest shelf, or null for a turtle that is already below it. */
const opening = ({ player: p }) => { const s = shelf(p, 1e9); return s && !under(p) ? { x: s.x - Math.sin(s.yaw), y: s.y - 0.4, z: s.z - Math.cos(s.yaw) } : null; };

/** Slow turns, long glides. It keeps close to the bottom, follows its prey, and lies down when it is left alone. */
function swim(p, dt, way, push) {
  const { hero, life, land } = p;
  const sea = life.sea(p.x, p.z);
  const caught = p.net?.holds;
  p.beat = Math.max(0, (p.beat ?? 0) - dt);
  p.sigh = Math.max(0, (p.sigh ?? 0) - dt);
  let want = push * hero.water * (p.sick > 0 ? 0.6 : 1);
  if (p.beat > 0.7) want = Math.max(want, 4.6);
  if (p.state === 'attack') {
    if (!p.done && p.prey?.alive) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 6 * dt);
    want = p.t < hero.hit ? p.dash : 0;
    if (!p.done && p.t >= hero.hit) { if (p.prey?.bag) swallow(p); else p.strike(); }
    if (p.t > hero.over) p.state = 'free';
  }
  if (p.state === 'scrub') { want = 0.35 * Math.sin(p.t * 9); if (p.t > 1.2) { p.state = 'free'; p.rubs = (p.rubs ?? 0) + 1; } }
  if (caught) want = 0;
  if (way !== null && p.state !== 'scrub') {
    const before = p.yaw;
    p.yaw = turnTo(p.yaw, way, hero.turn * dt * (0.45 + 0.55 * push));
    const spin = around(before, p.yaw) / Math.max(dt, 0.001);
    p.roll = damp(p.roll, clamp(-spin * 0.32, -0.42, 0.42), 2.6, dt);
    if (p.state === 'free' && !(p.beat > 0.7)) want *= clamp(1.35 - Math.abs(around(p.yaw, way)) * 0.45, 0.3, 1);
  } else p.roll = damp(p.roll, 0, 1.8, dt);
  // it gathers speed slowly and loses it even more slowly
  p.v = damp(p.v, want, p.state !== 'free' ? 12 : want > p.v ? 1.7 : push < 0.05 ? (under(p) ? 4 : 0.42) : 0.9, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  let h = land.height(p.x, p.z);
  const over = h - (p.ready ? DEEP : hero.shallow);
  if (over > 0 && !p.ready) { // back to where there is water under the belly
    const [sx, sz] = land.slope(p.x, p.z, 1.5);
    const steep = Math.hypot(sx, sz) || 1;
    const k = clamp(over / steep, 0, 4 * dt + p.v * dt);
    p.x -= (sx / steep) * k;
    p.z -= (sz / steep) * k;
    h = land.height(p.x, p.z);
    p.on('shallow');
  }
  p.h = h;
  const [top, floor] = [sea - 0.12, h + 0.16];
  let y = h + Math.max(0.3, Math.min(1.05, (sea - h) * 0.4));
  const chased = p.state === 'attack' ? p.prey : p.target;
  if (push < 0.05 && p.v < 0.5) y = floor;
  if (chased?.alive) y = clamp(chased.y, floor, sea - 0.3);
  if (p.itch && h < (shelf(p, 5)?.y ?? -99) - 0.5) y = Math.min(y, h + 0.3); // low, so that it comes in below the rock
  if (p.up || p.sigh > 0 || p.breath < 0.12) y = top; // also in the middle of a bite: the body decides
  // under a shelf there is a roof, and above it a floor
  const s = shelf(p, 1.7);
  if (s && p.y < s.y + 0.2 && !caught) {
    if (y === top) { p.x -= Math.sin(s.yaw) * 2.6 * dt; p.z -= Math.cos(s.yaw) * 2.6 * dt; } // out from under it first
    y = Math.min(y, s.y - 0.24);
  } else if (s) y = Math.max(y, s.y + 0.7);
  if (p.state === 'scrub' && s) y = s.y - 0.2;
  if (caught) y = clamp(p.y, floor, sea - 0.6);
  const quick = p.beat > 0 ? 1.7 : 1;
  p.vy = damp(p.vy, clamp((y - p.y) * 2, -1.05 * quick, 1.35 * quick), 3, dt);
  p.y = Math.max(floor, Math.min(p.y + p.vy * dt, sea - 0.05));
  p.under = p.y < sea - 0.42;
  p.pitch = damp(p.pitch, clamp(-Math.atan2(p.vy, Math.max(p.v, 1.1)), -0.75, 0.75) * clamp(0.2 + p.v * 0.7), 3, dt); // without speed it sinks flat
  const { clips } = life.herd.kinds[p.id].head;
  let pace = 1;
  if (p.state === 'free') {
    if (p.sigh > 0) life.play(p, 'breath');
    else if (p.beat > 0) life.play(p, 'stroke');
    else if (p.v < 0.12 && p.y < floor + 0.12) life.play(p, 'rest');
    else if (push > 0.05 || p.vy > 0.3) { life.play(p, 'move'); pace = clamp(p.v / 1.1, 0.7, 2); } else life.play(p, 'glide');
  } else if (p.state === 'sleep') life.play(p, 'rest'); else if (p.state === 'scrub') { life.play(p, 'move'); pace = 1.6; }
  life.advance(p, (dt / clips[p.clip].seconds) * pace);
}

/** A plastic bag went down instead of a jelly. */
function swallow(p) {
  p.done = true;
  if (!p.bag || Math.hypot(p.bag.x - p.x, p.bag.z - p.z, p.bag.y - p.y) > 1.7) { p.on('miss'); return; }
  p.bag = null;
  p.sick = 9;
  p.food = Math.max(0.05, p.food - 0.08);
  p.on('bag');
}

/** One deep sigh at the surface lasts for a long dive. */
function breathe(p, dt) {
  if (p.h > DEEP) { p.breath = 1; p.up = false; return; }
  if (p.y > p.life.sea(p.x, p.z) - 0.3) {
    if ((p.breath < 0.9 || p.up) && !(p.sigh > 0)) { p.sigh = 2.4; p.up = false; p.on('blow'); }
    p.breath = Math.min(1, p.breath + dt * 0.8);
    return;
  }
  p.breath -= (dt / p.hero.breath) * (p.net?.holds ? 2.2 : p.still > 1 ? 0.35 : 1); // eslint-disable-line no-nested-ternary
  if (p.breath <= 0) { p.breath = 0.35; if (p.net?.holds) { p.net.holds = 0; p.net.free = 6; p.lose('net'); } else { p.up = true; p.lose('air'); } }
}

/** A bag that drifts with the current, now and then. */
function drift(p, dt) {
  const { life, land } = p;
  if (p.bag) {
    const b = p.bag;
    b.t += dt;
    b.x += Math.sin(b.t * 0.13 + b.seed) * 0.09 * dt;
    b.z += 0.07 * dt;
    b.y += Math.sin(b.t * 0.5) * 0.03 * dt;
    if (near(p, b) > 45 || land.height(b.x, b.z) > b.y - 0.3) p.bag = null;
    return;
  }
  p.bagged = (p.bagged ?? 14) - dt;
  if (p.bagged > 0 || p.h > -1.5) return;
  p.bagged = 40;
  const at = land.find(life.rnd, p.x, p.z, 13, 24, (h) => h < -1.7, 12);
  if (at) p.bag = { bag: true, alive: true, x: at.x, y: Math.max(at.h * 0.75, at.h + 0.6), z: at.z, h: at.h, t: 0, seed: life.rnd() * 6, size: 0.4, glow: 0, s: { feed: 0, far: 0 } };
}

/** A piece of lost net stands on the reef. Four strong strokes tear a turtle loose. */
function tangle(p, dt) {
  const n = p.net;
  if (!n) return;
  n.free = Math.max(0, (n.free ?? 0) - dt);
  if (n.holds || n.free > 0) return;
  const [dx, dz] = [p.x - n.x, p.z - n.z];
  const [along, across] = [dx * Math.cos(n.yaw) - dz * Math.sin(n.yaw), dx * Math.sin(n.yaw) + dz * Math.cos(n.yaw)];
  if (Math.abs(along) < 1.7 && Math.abs(across) < 0.4 && p.y < n.h + 2.2) { n.holds = 4; p.v = 0; p.up = false; p.on('net'); }
}

function press(p, input) {
  if (p.h > DEEP) { ashore(p, input); return true; }
  const b = p.bag;
  if (b && near(p, b) < 2.4 && Math.abs(around(p.yaw, Math.atan2(b.x - p.x, b.z - p.z))) < p.hero.cone && Math.abs(b.y - p.y) < 1.5 && !(p.target && near(p, p.target) < near(p, b))) { p.target = b; b.glow = 1; } else if (b) b.glow = 0;
  if (input.took('second') && p.beat < 0.75) {
    p.beat = 1.7;
    p.life.play(p, 'stroke', 0, true);
    p.breath -= 0.045;
    if (p.net?.holds) { p.net.holds -= 1; if (p.net.holds === 0) { p.net.free = 8; p.grace = Math.max(p.grace, 2); } p.on(p.net.holds ? 'tug' : 'loose'); } else p.on('stroke');
  }
  if (p.net?.holds) { input.took('main'); return true; }
  if (p.itch && !p.target && under(p) && input.took('main')) { p.state = 'scrub'; p.t = 0; p.on('scrub'); return true; }
  return false;
}

/** Everything in the water that is close by, but not alive. */
function needs(p, dt) { breathe(p, dt); drift(p, dt); tangle(p, dt); light(p, dt); }

function born(p) {
  Object.assign(p, { breath: 1, wind: 1, trail: [], nest: null, ready: false });
  const { life, land } = p;
  p.shelves = (SHELVES[life.place.id] ?? []).map(([x, z, yaw]) => ({ x, z, yaw, y: land.height(x, z) + ROOF }));
  if (p.shelves.length) { const at = land.find(life.rnd, p.x, p.z, 24, 60, (h, x, z) => h < -5 && h > -7.6 && x < 128 && !p.shelves.some((s) => Math.hypot(s.x - x, s.z - z) < 9), 200); if (at) p.net = { ...at, yaw: life.rnd() * 3, holds: 0 }; }
  // it has no call: the third button brings it up for air
  p.call = () => { if (p.h > DEEP || p.net?.holds || p.state !== 'free') return false; p.up = true; return true; };
  // a bite that lands on the shell during a strong stroke does no harm
  const { hurt } = p;
  p.hurt = (by) => { if (p.beat > 0.4 && p.grace <= 0 && p.alive) { p.grace = 2.6; p.on('shell', by); return; } hurt.call(p, by); };
}

function steer(p, dt, way, push) {
  if (p.state === 'work') work(p, dt);
  else if (p.h > DEEP) crawl(p, dt, way, push);
  else swim(p, dt, way, push);
}

/** Jaws on shell, and what is left sinks to the ground. */
function crunch(p, data, { sound, effects, follow, buzz, fed }) {
  const [x, z] = [p.x + Math.sin(p.yaw) * 0.72, p.z + Math.cos(p.yaw) * 0.72];
  if (data.s.id === 'moon_jelly') sound.burst({ type: 'lowpass', from: 520, to: 180, long: 0.22, loud: 0.3 });
  else {
    [0, 0.33, 0.66].forEach((wait, i) => { sound.burst({ from: 2900 - i * 500, to: 700, q: 1.6, long: 0.06, loud: 0.75 - i * 0.16, wait }); sound.burst({ type: 'lowpass', from: 420, to: 90, long: 0.1, loud: 0.5, wait }); });
    for (let i = 0; i < 9; i += 1) effects.add('silt', x + (Math.random() - 0.5) * 0.2, p.y - 0.02, z + (Math.random() - 0.5) * 0.2, { size: 0.012 + Math.random() * 0.02, vx: (Math.random() - 0.5) * 0.5, vy: 0.1, vz: (Math.random() - 0.5) * 0.5, fall: 0.5, life: 1.6 });
    follow.shake = 0.6; // eslint-disable-line no-param-reassign
  }
  effects.bubbles(x, p.y, z, 0.12, 4);
  buzz(30);
  fed(data);
}

function heard(what, data, p, game) {
  const { sound, effects, follow, ui, ring, tell, g } = game;
  const [x, z] = [p.x + Math.sin(p.yaw) * 0.7, p.z + Math.cos(p.yaw) * 0.7];
  const sigh = () => { sound.burst({ type: 'highpass', from: 1300, to: 420, long: 0.95, loud: 0.26, attack: 0.08 }); sound.burst({ type: 'highpass', from: 700, to: 1500, long: 0.7, loud: 0.12, wait: 1.1, attack: 0.2 }); };
  if (what === 'blow') { ring(x, z, 0.5, -0.05); effects.puff(x, p.y + 0.22, z, 0.32, 5, 1); sigh(); tell('blow', 'A deep breath. It lasts for a long dive.'); } else if (what === 'stroke') { sound.burst({ type: 'lowpass', from: 300, to: 110, long: 0.6, loud: 0.42, attack: 0.1 }); effects.bubbles(p.x, p.y, p.z, 0.5, 5); } else if (what === 'attack') sound.burst({ type: 'lowpass', from: 500, to: 200, long: 0.12, loud: 0.3 }); else if (what === 'eat') crunch(p, data, game); else if (what === 'bag') {
    sound.burst({ type: 'highpass', from: 2600, to: 1300, long: 0.3, loud: 0.3 });
    ui.hint('That was a plastic bag! A moon jelly beats like a heart and shows four rings. A bag has handles and hangs limp.', { bad: true, long: 7500 });
  } else if (what === 'net') { sound.hurt(); follow.shake = 0.8; ui.hint('Caught in a lost fishing net! Stroke hard to tear loose before your air runs out.', { bad: true, long: 6000 }); } else if (what === 'tug') { sound.burst({ from: 700, to: 260, long: 0.2, loud: 0.4 }); effects.silt(p.x, p.h, p.z, 0.8, 3); follow.shake = 0.5; } else if (what === 'loose') { sound.chime(1); ui.hint('Free again! Shrimp nets must have a way out for turtles, and divers take lost nets away.', { long: 6500 }); } else if (what === 'shell') { sound.burst({ from: 1500, to: 300, q: 1.4, long: 0.12, loud: 0.7 }); follow.shake = 1; ui.hint('Teeth on hard shell! Your strong stroke saved you.', { long: 3500 }); } else if (what === 'scrub') {
    sound.burst({ from: 900, to: 380, q: 0.9, long: 0.9, loud: 0.45, attack: 0.1 });
    effects.silt(p.x, p.y + 0.15, p.z, 0.5, 5);
    effects.bubbles(p.x, p.y + 0.2, p.z, 0.4, 3);
  } else if (what === 'shallow') tell('shallow', p.life.place.dune === undefined ? 'Too shallow here. Turn around.' : 'Too early for the beach. Turtles come ashore in the dark.'); else if (what === 'hurt' && data.why === 'net') { sound.hurt(); follow.shake = 1.4; if (p.alive) ui.hint('You tore loose at the last moment. Swim up and breathe!', { bad: true }); } else if (what === 'hurt' && data.why === 'sun') { sound.hurt(); if (p.alive) ui.hint('The sun is up and the sand gets hot. Crawl to the sea!', { bad: true }); } else return said(what, data, p, game, sigh);
  if (what === 'blow' && g.day === 1) tell('sink', 'Let go to sink and rest. A resting turtle needs little air.');
  return true;
}

function show(dt, p, game) {
  draw(dt, p, game);
  p.tone = p.under ? 1 + 2.2 * (1 - game.view.sky.day) : 1; // a dark shell in dark water would be lost to the eye
  if (p.breath < 0.25 && p.h < DEEP) game.tell(`air${game.g.day}`, 'You need air. Tap Breathe to swim up.', { bad: true });
}

/** The day on the reef. */
const reef = (n) => [
  eat(n + 3, `Crush ${n + 3} meals`, 'Conchs, urchins and lobsters live on the bottom, jellies drift above it. Look twice before you bite a jelly.'),
  { kind: 'scrub', need: 4, text: 'Scrub your shell under a ledge', hint: 'Barnacles and weeds grow on your shell. Swim under the rock ledge and press your back against it.', nice: 'Clean shell' },
  mate('Meet another loggerhead', 'From late March to early June loggerheads pair up at sea. Swim to the mark.'),
  bed('Sleep under a ledge', 'After sunset, lie down under a rock ledge. A sleeping turtle can hold its breath for hours.'),
];

/** The night at the Cape. A loggerhead nests about four times in a summer, two weeks apart. */
const cape = (n) => [
  eat(3, 'Find a small meal', 'Jellies drift out here, crabs walk on the bottom closer to the beach. In nesting season a female eats little and lives on her fat.'),
  { kind: 'nest', need: 1, text: n > 3 ? 'Two weeks later: lay eggs again' : 'Lay your eggs after dark', hint: 'Wait in the water until it is dark. Then crawl ashore and find a dark, dry, quiet place above the high tide line.', nice: 'Safe in the sand' },
  { kind: 'sea', need: 1, text: 'Crawl back to the sea', hint: 'The open sky over the sea is the brightest place on a dark beach. Crawl toward it.', nice: 'Home in the sea' },
  bed('Rest on the bottom', 'Swim out to deeper water, let go and lie down on the sand. You did it.'),
];

export default {
  name: 'Loggerhead sea turtle', size: 0.96, main: ['crush', 'Crush'], back: 4.1, up: 1.15, look: 0.12, gap: 0.3, sea: true, shallow: -0.75,
  land: 0.4, water: 2.1, turn: 1.25, reach: 0.95, lunge: 1.4, cone: 0.95, width: 0.4, breath: 95,
  clip: 'crush', hit: 0.35, over: 1.15, meal: 0.6, hunger: 1 / 1100, near: { all: 1, soar: 1 },
  front: 0.75, thick: 0.45, wide: 0.7, push: 0.5, wake: 0, mouth: () => [0.72, -0.04, 1.05],
  lives: 'Crushes conchs and crabs, breathes air, digs its nest on a dark beach.',
  fears: 'Bull sharks, motor boats, lost nets and bright lights', flight: 'Stroke hard and turn your shell to it!',
  hunted: 1.7, // its day is long
  begin: 8, begins: { canaveral: 18 }, bed: [19.9, 8], mate: { far: [24, 40], gap: 2.6, size: 1 },
  plan: (n, place) => (place?.id === 'canaveral' ? cape(n) : reef(n)),
  ends: {
    air: () => ['You ran out of air', 'A sea turtle breathes with lungs, like you. It can dive for a long time, but it always has to come up again.'],
    net: () => ['A lost net held you', 'Turtles drown when a net holds them under water. Shrimp nets now need an opening that lets turtles out, and divers bring lost nets back to land.'],
    boat: () => ['A motor boat hit you', 'Boats kill many loggerheads in Florida. Drivers who go slowly near the beach and look out for turtles save lives.'],
    sun: () => ['Morning found you on the sand', 'Turtles nest at night and are gone before the sun is high. Bright lights can lead them the wrong way, and out of the water they are in danger. A dark beach shows them the way home.'],
  },
  icons: {
    crush: '<path d="M3 9c3-4.500 8-5.500 13-4l5 4.500-4 1.500-3.500-1-2.500 2-3-1.500L5 12zM5 15c4 4.500 9 5 15 1.500M11 14.500l2 1.500 2-1.500"/>',
    stroke: '<path d="M12 9c-2-4-6-6-10-5 1 5 4 8 8 8.500M12 9c2-4 6-6 10-5-1 5-4 8-8 8.500M12 8v11M9 16l3 4 3-4"/>',
    scrub: '<path d="M3 6h18M5 6l2 3 3-3M12 6l2 3 3-3M4 18c1-5 4-7 8-7s7 2 8 7z"/>',
    dig: '<path d="M3 11h5c0 5 1.500 8 4 8s4-3 4-8h5M9 5l-2 3M12 4v4M15 5l2 3"/>',
    egg: '<circle cx="8" cy="14" r="4"/><circle cx="16" cy="14" r="4"/><circle cx="12" cy="7.500" r="4"/>',
    heave: '<path d="M4 17h16M6 13c1-4 4-6 7-6 3 0 5 2 5 6zM3 9l4 2M3 13h2"/>',
  },
  born,
  press,
  steer,
  needs,
  heard,
  show,
  buttons(p, { goal }) {
    if (p.h > DEEP) return buttons(p);
    const main = p.itch && goal?.kind === 'scrub' && !p.target && under(p) ? ['scrub', 'Scrub', { want: true }] : ['crush', 'Crush'];
    return { main, second: ['stroke', p.net?.holds ? 'Pull' : 'Stroke', { want: Boolean(p.net?.holds) }], extra: ['rise', 'Breathe', { want: p.breath < 0.25, off: p.up || p.sigh > 0 }] };
  },
  goals: {
    scrub: {
      step(story) { const { player } = story; player.itch = true; if (player.rubs > 0) { player.rubs -= 1; story.did('scrub'); } },
      mark: opening,
    },
    // it joins without a call, and stays down at the same depth until the two are a pair
    mate: { step({ player, mate: m }, dt) { if (m && near(player, m) < 6) Object.assign(m, { follow: player, gap: 2.6, breath: 0, y: damp(m.y, player.y, 6, dt) }); } },
    bed: { step({ player }) { player.itch = player.shelves.length > 0; }, mark: (story) => { const p = story.player; return p.shelves.length || p.h < -1.3 ? opening(story) : { x: p.x + 12, y: -0.6, z: p.z }; } },
    ...goals,
  },
  rests: ({ player }) => player.still > 0.8 && player.y < player.h + 0.4 && player.h < -1.2 && (!player.shelves.length || under(player)),
};
