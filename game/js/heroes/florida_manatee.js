// The Florida manatee grazes, hangs, rolls and rests. It rises like a cork to breathe, its calf stays beside it, and what it has to fear most is a boat.
import { SPECIES } from '../species.js';
import { around, clamp, damp, smooth, TAU, turnTo } from '../util.js';
import { calf, offshore, touch } from '../ways/manatee.js';
import { bed, eat, mate } from './goals.js';
import { shine } from './graze.js';

const FOOD = ['tape_grass', 'turtle_grass', 'manatee_grass'];
const leafy = (k) => FOOD.includes(k.id);
const CALF = { ...SPECIES.florida_manatee, way: calf };
const TOP = 0.34; // how far its middle is below the surface when the nostrils are out
const FLOOR = 0.42; // and above the ground when it lies there

/** The plant itself, in the land. */
function plantOf(land, key) { const [i, j, n] = key.split(',').map(Number); return land.chunks[land.chunkAt(i, j).index][n]; }

function born(p) {
  const { life, land } = p;
  Object.assign(p, { breath: 0.9, low: false, spin: 0, chew: 0, puffed: 0, afraid: 0, around: [] });
  // what it ate the day before has grown again
  land.cropped?.forEach((s, plant) => { plant.s = s; }); // eslint-disable-line no-param-reassign
  land.cropped = new Map();
  p.y = life.sea(p.x, p.z) - TOP; // one meets it at the surface, also in dark water
  p.calf = life.add(CALF, p.x + Math.cos(p.yaw), p.z - Math.sin(p.yaw), { keep: true, young: true, size: 0.42, yaw: p.yaw, side: 1, mother: p, clip: 'float' });
}

/** The nearest full plant before the mouth is what the next mouthful comes from. p.deeper: it grows below, out of reach. */
function sense(p) {
  const { life } = p;
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff <= 0) { p.sniff = 8; p.around = life.tops(p.x, p.z, 5, leafy).filter(life.full); }
  const [mx, mz] = [p.x + Math.sin(p.yaw) * 1.2, p.z + Math.cos(p.yaw) * 1.2];
  let best = 1.1;
  let f = null;
  p.around.forEach((q) => { const d = Math.hypot(q.x - mx, q.z - mz); if (d < best && life.full(q)) { best = d; f = q; } });
  p.deeper = Boolean(f) && p.y - f.y > 0.95;
  if (f && !p.deeper) p.target = { ...f, s: { id: f.id, feed: 0.14, far: 0 }, size: 0, alive: true, leaves: true, again: 1e9, glow: 1 };
}

/** Another manatee within reach of its nose, a guest before the calf. Only once it has stopped: on the way the button is for rolling. */
function friend(p) {
  if (p.v > 0.5) return null;
  let best = null;
  let near = 3.2;
  p.life.all.forEach((c) => { if (c.s.id !== p.id || Math.abs(c.y - p.y) > 1.2) return; const d = Math.hypot(c.x - p.x, c.z - p.z) - c.size + (c === p.calf ? 1.2 : 0); if (d < near && Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z))) < 2.2) { near = d; best = c; } });
  return best;
}

/** What the main button does here: a guest is greeted before anything else, then come plants, then the calf. */
function choice(p) {
  const c = friend(p);
  if (c && c !== p.calf) return ['nuzzle', c];
  if (p.target || p.deeper) return ['graze'];
  return c ? ['nuzzle', c] : ['roll'];
}

/** Holding the main button grazes from plant to plant. */
function press(p, input) {
  if (input.took('second')) { p.low = !p.low; p.on(p.low ? 'sink' : 'cork'); }
  if (p.chew > 0) return true; // the next mouthful waits, but it may swim on or call
  const fresh = input.took('main');
  p.eager = Boolean(input.held.main) && !(p.spin > 0);
  const [does, c] = fresh ? choice(p) : [p.eager && p.target ? 'graze' : ''];
  if (does === 'graze' && p.target) {
    Object.assign(p, { state: 'attack', t: 0, done: false, prey: p.target, dash: clamp((Math.hypot(p.target.x - p.x, p.target.z - p.z) - 1.3) / p.hero.hit, 0, 1.2) });
    p.life.play(p, p.hero.clip, 0, true);
    p.on('attack');
  } else if (does === 'graze') { p.low = true; p.on('sink'); } else if (does === 'nuzzle' && !(p.spin > 0)) {
    Object.assign(p, { state: 'nuzzle', t: 0, prey: c });
    Object.assign(c, { nuzzle: 2.6, friend: p });
    p.life.play(p, 'nuzzle', 0, true);
    p.on('nuzzle', c);
  } else if (does === 'roll' && !(p.spin > 0)) { p.spin = 1; p.on('roll'); }
  return true;
}

/** Bites the plant off, so that everybody can see where it has eaten. */
function graze(p, dt) {
  const { hero, land, life } = p;
  if (!p.done) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 1.6 * dt);
  if (!p.done && p.t >= hero.hit) {
    p.strike();
    if (!p.prey.alive) {
      const plant = plantOf(land, p.prey.key);
      if (!land.cropped.has(plant)) land.cropped.set(plant, plant.s);
      p.cut = { plant, to: land.cropped.get(plant) * 0.4 };
    }
  }
  if (p.t > hero.over) Object.assign(p, { state: 'free', chew: 0.9 });
  life.advance(p, dt / life.length(p, p.clip));
}

/** How it wants to be moved up or down: to the plant, to the bottom, to the air, or just hanging below the surface. */
function level(p, sea, floor, still) {
  const top = sea - TOP;
  if (p.gulp || p.puffed > 0) return top;
  if (p.state === 'attack') return clamp(p.prey.y + 0.25, floor, Math.max(floor, Math.min(top - 0.2, p.y + 0.4)));
  if (p.state === 'nuzzle') return clamp(p.prey.y, floor, top);
  if (p.low || p.state === 'sleep') return floor;
  return still ? top : Math.max(floor, sea - 0.66);
}

function swim(p, dt, way, push) {
  const { hero, life, land } = p;
  const sea = life.sea(p.x, p.z);
  const asleep = p.state === 'sleep';
  p.afraid = Math.max(0, p.afraid - dt);
  p.chew = Math.max(0, p.chew - dt);
  if (p.cut) p.cut.plant.s = damp(p.cut.plant.s, p.cut.to, 3, dt);
  let [a, want] = [way, push * (p.afraid > 0 ? 3 : hero.water) * (p.sick > 0 ? 0.6 : 1)];
  if (p.state === 'attack') { graze(p, dt); a = null; want = p.t < hero.hit ? p.dash : 0; } else if (p.state === 'nuzzle') {
    const c = p.prey;
    a = Math.atan2(c.x - p.x, c.z - p.z);
    want = clamp((Math.hypot(c.x - p.x, c.z - p.z) - touch(p, c)) * 1.2, 0, 0.8);
    if (p.t > 2.4) p.state = 'free';
  } else if (p.eager && a === null && p.state === 'free') { // to the next plant, on its flippers along the bottom
    const f = p.around.find((q) => life.full(q) && Math.abs(around(p.yaw, Math.atan2(q.x - p.x, q.z - p.z))) < 1.5) ?? p.around.find(life.full);
    if (f) { p.low = true; a = Math.atan2(f.x - p.x, f.z - p.z); want = Math.abs(around(p.yaw, a)) < 0.8 ? 0.6 : 0.15; }
  }
  // it is heavy: it turns wide, gathers way slowly and glides for a long time
  if (a !== null) {
    const before = p.yaw;
    p.yaw = turnTo(p.yaw, a, hero.turn * dt * (p.afraid > 0 ? 1.5 : 1) * (0.5 + 0.5 * Math.min(1, want)));
    const spin = around(before, p.yaw) / Math.max(dt, 0.001);
    p.bend = damp(p.bend, clamp(spin * 0.16, -0.2, 0.2), 2.5, dt);
    if (!(p.spin > 0)) p.roll = damp(p.roll, clamp(-spin * 0.2, -0.25, 0.25), 2.5, dt);
    want *= clamp(1.3 - Math.abs(around(p.yaw, a)) * 0.4, 0.4, 1);
  } else { p.bend = damp(p.bend, 0, 2, dt); if (!(p.spin > 0)) p.roll = damp(p.roll, 0, 2, dt); }
  p.v = damp(p.v, want, p.state === 'attack' ? 5 : want > p.v ? 1.5 : 0.7, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  // two big bodies do not pass through each other
  life.all.forEach((c) => { if (c.s.id !== p.id || c === p.calf || Math.abs(c.y - p.y) > 0.9) return; const [dx, dz] = [p.x - c.x, p.z - c.z]; const d = Math.hypot(dx, dz) || 1; const k = clamp(1.25 - d, 0, 1.6 * dt) / d; p.x += dx * k; p.z += dz * k; });
  if (land.height(p.x, p.z) > hero.shallow) p.on('shallow');
  p.h = offshore(land, p, hero.shallow, 2 * dt + p.v * dt);
  // up and down it needs no stroke: air in the long lungs lifts it, heavy bones sink it
  const still = push < 0.05 && p.v < 0.35;
  const floor = Math.min(p.h + FLOOR, sea - TOP);
  const y = level(p, sea, floor, still);
  p.vy = damp(p.vy, clamp((y - p.y) * 1.8, -0.7, 1), 2.6, dt);
  p.y = clamp(p.y + p.vy * dt, floor, sea - TOP + 0.06);
  if (p.y === floor && p.vy < 0) p.vy = 0;
  if (p.spin > 0) { p.spin = Math.max(0, p.spin - dt / 3); p.roll = p.spin > 0 ? TAU * smooth(0, 1, 1 - p.spin) : 0; }
  // the breath: at the surface often, on the way along the bottom about once a minute, at rest half as often
  p.puffed = Math.max(0, p.puffed - dt);
  p.breath = Math.max(0, p.breath - (dt / hero.breath) * (p.low && still ? 0.5 : 1));
  if (p.breath < (p.low || asleep ? 0.3 : 0.84) && p.state !== 'attack') p.gulp = true;
  if (p.y > sea - TOP - 0.07 && p.breath < 0.9 && (p.gulp || !p.low)) { Object.assign(p, { breath: 1, gulp: false, puffed: 1.9 }); life.play(p, 'breathe', 0, true); p.on('blow'); }
  if (p.low && still && p.still > 7 && !p.dozed && !p.calf.nurse) { p.dozed = true; p.on('doze'); }
  p.under = p.y < sea - TOP - 0.1;
  p.pitch = damp(p.pitch, p.spin > 0 ? 0 : clamp(-p.vy * 0.42, -0.42, 0.34), 2.6, dt);
  if (p.state === 'call' && p.t <= dt) p.calf.cry = 1.1; // the calf answers
  if (p.state === 'attack') return;
  const chews = p.chew > 0 && p.v < 0.7 && p.clip === hero.clip;
  if (p.state !== 'nuzzle' && !chews && !(p.puffed > 0)) life.play(p, stroke(p, a !== null && want > 0.1)); // eslint-disable-line no-use-before-define
  life.advance(p, (dt / life.length(p, p.clip)) * (p.clip === 'move' ? clamp(p.v / 1.15, 0.5, 2.3) : 1));
}

/** What the body does meanwhile. */
function stroke(p, driven) {
  if (p.spin > 0) return 'glide';
  if (driven && p.v > 0.12) return 'move';
  if (p.v > 0.3 || p.vy > 0.2 || p.gulp) return 'glide';
  return p.low || p.state === 'sleep' ? 'rest' : 'float';
}

/** The deepest quiet water that it can swim to from here. Four metres are enough: further down it is dark, and a long way up. */
function den({ player: p, life: { land } }) {
  const WIDE = 5;
  const [i0, j0] = [Math.round(p.x / WIDE), Math.round(p.z / WIDE)];
  const todo = [[i0, j0]];
  const seen = new Set([`${i0} ${j0}`]);
  let best = null;
  for (let n = 0; n < todo.length; n += 1) {
    const [i, j] = todo[n];
    const [x, z] = [i * WIDE, j * WIDE];
    const h = land.height(x, z);
    if (n === 0 || h < p.hero.shallow - 0.06) {
      const d = Math.hypot(x - p.x, z - p.z);
      const score = Math.max(h, -4) + d * 0.012;
      if (!best || score < best.score) best = { x, y: h + 0.8, z, h: Math.max(h, -4), score };
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([u, v]) => { const key = `${i + u} ${j + v}`; if (!seen.has(key) && Math.hypot(i + u - i0, j + v - j0) * WIDE < 110) { seen.add(key); todo.push([i + u, j + v]); } });
    }
  }
  return best;
}
const deep = (story) => { story.den ??= den(story); return story.player.h < Math.min(-0.95, story.den.h * 0.7); };

const goals = {
  eat: {
    mark({ life, player: p }) {
      if (p.around.length) { p.far = null; return null; }
      if (!p.far || life.time > p.far.until) p.far = { until: life.time + 2, plant: life.tops(p.x, p.z, 60, leafy).find((f) => life.full(f) && f.h < p.hero.shallow) };
      return p.far.plant ? { x: p.far.plant.x, y: p.far.plant.y + 0.3, z: p.far.plant.z } : null;
    },
  },
  nurse: {
    step(story, dt) {
      const { player: p, goal } = story;
      if (p.state === 'call') goal.called = true;
      const was = p.calf.nurse;
      p.calf.nurse = goal.called && p.v < 0.3 && p.still > 0.4 && p.state !== 'attack';
      if (p.calf.nurse && p.calf.away < 0.4) { if (!goal.told) { goal.told = true; p.on('drink'); } goal.have += dt; }
      if (goal.have >= goal.need) { p.calf.nurse = false; story.done(); } else if (was && !p.calf.nurse) goal.told = false;
    },
    mark: () => null,
  },
  bed: { mark(story) { return deep(story) ? null : story.den; } },
};

function heard(what, data, p, game) {
  const { g: { place, story }, sound, effects, follow, ring, tell, fed, buzz, ui } = game;
  const [s, k] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const nose = [p.x + s * 1.35, p.y, p.z + k * 1.35];
  if (what === 'attack') sound.burst({ type: 'lowpass', from: 420, to: 160, long: 0.25, loud: 0.2, attack: 0.05 }); else if (what === 'eat') {
    [0, 0.26, 0.52].forEach((wait) => sound.burst({ from: 620, to: 260, q: 0.6, long: 0.14, loud: 0.26, wait, attack: 0.03 })); // it chews all the time
    if (p.y - p.h < 1) effects.silt(nose[0], p.h, nose[2], 0.5, 4);
    effects.bubbles(nose[0], nose[1] - 0.2, nose[2], 0.2, 3);
    effects.signs('spark', nose[0], data.y, nose[2], 0.12, 3);
    buzz(20);
    fed(data);
    tell('graze', 'Each half of your split lip grabs plants by itself. Hold the button to go on grazing.');
  } else if (what === 'blow') {
    effects.puff(nose[0], p.y + TOP + 0.02, nose[2], 0.22, 4, 1);
    ring(nose[0], nose[2], 0.35, -0.03);
    sound.burst({ type: 'highpass', from: 1500, to: 800, long: 0.55, loud: 0.3 });
    if (p.low) tell('cork', 'Up like a cork, one breath, and down again. Your body does it by itself.');
  } else if (what === 'sink') { effects.bubbles(nose[0], p.y, nose[2], 0.25, 8); sound.splash(0.25); } else if (what === 'cork') tell('rise', 'No stroke is needed. The air in your long lungs lifts you.'); else if (what === 'roll') {
    effects.bubbles(p.x, p.y, p.z, 0.8, 12);
    if (!p.under || p.y > -1) { ring(p.x, p.z, 1.1, -0.05); effects.splash(p.x, 0, p.z, 0.8, 8); }
    sound.splash(0.5);
    tell('roll', 'Manatees roll and play follow the leader. Watch your calf.');
  } else if (what === 'nuzzle') {
    sound.voice(p.id, 0, 0, { most: 1.4, loud: 1 });
    effects.signs('heart', (p.x + data.x) / 2, Math.max(p.y, data.y) + 0.4, (p.z + data.z) / 2, 0.16, 3);
    if (data === p.calf) data.cry = 1.2; else if (data === story?.mate) Object.assign(data, { follow: p, gap: p.hero.mate.gap, near: 9 }); // that was the greeting
    tell('nuzzle', 'Manatees often touch noses and squeak to each other.');
  } else if (what === 'puff') { effects.puff(data.x + Math.sin(data.yaw) * 0.6, 0.02, data.z + Math.cos(data.yaw) * 0.6, 0.16, 4, 1); sound.burst({ type: 'highpass', from: 1900, to: 1100, long: 0.3, loud: 0.12 }); } else if (what === 'squeak') {
    const d = Math.hypot(data.x - p.x, data.z - p.z);
    const pan = (-Math.cos(follow.view) * (data.x - p.x) + Math.sin(follow.view) * (data.z - p.z)) / Math.max(d, 1);
    sound.voice(p.id, clamp(d / 45, 0.05, 0.8), pan, { most: 1.3, rate: 1.35 });
    effects.signs('note', data.x, data.y + 0.3, data.z, 0.1, 2);
    if (d > 6) tell('wait', 'Your calf squeaks for you. Slow down, so that it can keep up.', { long: 5000 });
  } else if (what === 'drink') tell('drink', 'Your calf drinks behind your flipper. It will stay with you for one or two years.', { long: 5000 }); else if (what === 'hurt' && data.why === 'boat') {
    sound.hurt();
    follow.shake = 1.4;
    buzz(120);
    if (p.alive) ui.hint('A boat hit you! Swim aside or sink as soon as you hear the motor.', { bad: true });
  } else if (what === 'doze') tell('doze', 'You doze on the bottom. Now you need air only half as often.'); else if (what === 'shallow') tell('shallow', place.id === 'canaveral' ? 'The lagoon is only waist deep here. Closer to the bank there is not enough water for you.' : 'Too shallow here for a belly as round as yours.'); else return what === 'miss';
  return true;
}

/** Every frame: boats are heard before they are seen, and people may look but not touch. */
function show(dt, p, game) {
  const { g: { people, place, time }, tell, ui } = game;
  shine(dt, p, game);
  const { trip } = people;
  if (people.threat) p.afraid = 1.2;
  if (trip && trip.t > 1.4 && !trip.told && p.state !== 'sleep') {
    trip.told = true;
    ui.hint(p.h < -1.5 ? 'You hear a motor long before you see it. Sink to the bottom and let the boat pass over you.' : 'You hear a motor long before you see it. It is too shallow to dive here: swim aside, out of its line.', { bad: true, long: 6000 });
  }
  if (people.crew.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 14)) tell('watched', 'People are watching you. They may look, but the law in Florida forbids them to disturb a manatee.', { long: 6000 });
  p.since ??= time;
  if (time - p.since > 24) tell(`here ${place.id}`, { spring: 'In winter dozens of manatees warm up in this spring. In May only a few are left.', mangrove: 'The water is dark here, so seagrass grows only in thin patches on the shallow flats.', canaveral: 'Seagrass came back here sooner than in the lagoons next door, and the manatees came with it.' }[place.id], { long: 6500 });
}

export default {
  name: 'Florida manatee', size: 0.95, main: ['graze', 'Graze'], back: 4.9, up: 1.2, look: 0.08, gap: 0.3, sea: true, shallow: -0.9,
  land: 1.5, water: 1.5, turn: 0.95, reach: 1.9, lunge: 0.8, cone: 0.9, width: 0.45, breath: 80,
  clip: 'graze', hit: 0.55, over: 0.8, meal: 1, hunger: 1 / 280, near: { all: 1, soar: 1 },
  front: 1.35, thick: 0.6, wide: 0.9, push: 0.8, wake: 0, mouth: () => [1.3, -0.25, 0.5],
  lives: 'Grazes for hours, rises like a cork for air and keeps its calf close.',
  changed: 'The manatee needs air about once a minute here, in truth every three to five minutes. What it has eaten grows back overnight. In water as shallow as the lagoon at the Cape, shoal grass is more common than manatee grass. Only a few manatees stay at Silver Springs in summer. Every manatee in the game has a calf, in nature a mother has one only every few years.',
  fears: 'Motor boats, cold water and water without seagrass', flight: 'Sink to the bottom!',
  icons: {
    graze: '<path d="M6 21c0-5-1-8-3-11M10 21c0-6 .5-9-1-14M14 21c0-4 1-6 3-8M3 21h18"/><path d="M13 4c3-2 7-.5 8 3-1 2.500-3.500 3.500-5.500 2.500"/>',
    nuzzle: '<path d="M2 9c4-1.500 8 0 8.500 3S7 17 2 15.500M22 9c-4-1.500-8 0-8.500 3s3.500 5 8.500 3.500M6 11.500v.1M18 11.500v.1"/>',
    roll: '<path d="M20 12a8 8 0 1 1-2.500-5.800M20.500 3v4.500H16"/><path d="M8.500 13.500c1.500 1.800 5.500 1.800 7 0"/>',
  },
  boats: true, // nothing hunts it: motor boats are its danger, and they come often
  begin: 8, bed: [20, 6], mate: { far: [22, 38], gap: 3, size: 0.98 },
  plan: (n) => [
    eat(n + 5, `Graze ${n + 5} mouthfuls`, 'Go to the plants on the bottom and hold Graze. Manatees eat for up to eight hours a day.'),
    { kind: 'nurse', need: 7, text: 'Give your calf milk', hint: 'Call your calf, then let go and stay still while it drinks.', nice: 'Warm and full' },
    mate('Greet another manatee', 'Call, and wait for the squeaks. Then go nose to nose.', 'Good company'),
    bed('Sleep in deep, quiet water', 'When it is dark, sink to the bottom of deep water and stay still. You rise for air without waking.'),
  ],
  ends: {
    boat: () => ['A motor boat hit you', 'Almost every grown manatee in Florida carries scars from boats. A boat that goes slowly gives you time to get away.'],
    hunger: () => ['You found too little to eat', 'In 2021 many manatees starved in the Indian River Lagoon, because dirty water had killed the seagrass. Clean water brings it back.'],
  },
  born,
  sense,
  press,
  steer: swim,
  rests: (story) => { const { player: p } = story; return p.low && p.still > 1.5 && p.y < p.h + 0.8 && deep(story); },
  goals,
  buttons(p, story) {
    const main = p.state === 'attack' ? 'graze' : choice(p)[0];
    return { main: [main, { graze: 'Graze', nuzzle: 'Nuzzle', roll: 'Roll' }[main]], second: p.low ? ['rise', 'Rise'] : ['dive', 'Sink', { want: story.goal?.kind === 'bed' && deep(story) }], ...(story.goal?.kind === 'nurse' ? { extra: ['call', 'Call', { want: !story.goal.called }] } : {}) };
  },
  heard,
  show,
};
