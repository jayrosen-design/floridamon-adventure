// The Mexican free-tailed bat lives by night: it leaves its house in a river of bats, sees with its ears, scoops insects out of the air, and is back between the boards before it gets light.
// bat_ears.js: the calls and what they show. bat_flight.js: every movement. bat_night.js: insects, the river, the houses, and who waits for a bat.
import { around, clamp, damp } from '../util.js';
import { callOut, hush, picture } from './bat_ears.js';
import { beat, fly, hear, open } from './bat_flight.js';
import { clear, crowd, dangers, flat, gap, house, insects, places, WIND } from './bat_night.js';
import { bed, eat } from './goals.js';

const SIPS = 3;
const height = (p) => p.y - Math.max(p.h, 0);
/** Down is the better way now: after a moth that drops, or from high up. */
const dives = (p) => !p.lifts && (p.last?.fall > 0 || height(p) > 15) && height(p) > 2.5;

function press(p, input) {
  if (p.perch) { if (input.took('main') && !p.climb) { p.life.play(p, 'wake', 0, true); p.on('stretch'); } return true; }
  if (!p.air) { if (input.took('main') && !p.up) beat(p); input.took('second'); return true; }
  if (p.stun > 0) return true;
  if (input.took('second')) {
    if (dives(p)) { Object.assign(p, { stoop: true, stoopFor: 0.5, high: 3.4 }); p.on('stoop'); } else { p.lifts = true; if (p.rest < 0.05) p.on('spent'); }
  }
  if (!input.took('main')) return true;
  if (p.nook) { Object.assign(p, { state: 'land', t: 0, perch0: p.nook }); p.on('flap'); } else if (p.hot) { Object.assign(p, { state: 'scoop', t: 0, prey: p.last, hot: false, stoop: false }); p.life.play(p, 'scoop', 0, true); p.on('attack'); } else if (open(p) && height(p) < 14) { Object.assign(p, { sip: 2.6, sipped: false, stoop: false, high: 3.4 }); } else p.on('no');
  return true;
}

// ---- its goals ----
/** A stretch of open water for a sip. */
function lake(p) {
  if (p.lake && flat(p.lake, p) < 170) return p.lake;
  const { land } = p.life;
  let best = null;
  for (let i = 0; i < 40; i += 1) {
    const at = land.find(p.life.rnd, p.x, p.z, 10, 150, (h, x, z) => h < -0.3 && [[8, 0], [-8, 0], [0, 8], [0, -8]].every(([a, b]) => land.height(x + a, z + b) < -0.2), 30);
    if (at && (!best || flat(at, p) < flat(best, p))) best = at;
  }
  p.lake = best;
  return best;
}

const OUT = [
  ['Fly out with the crowd', 'Hang on until the others drop out of the house. Then let go, fall, and open your wings.'],
  ['Stay in the river of bats', 'Fly in the middle of the others. A hawk picks out a bat that flies alone.'],
  [`Drink from the lake ${SIPS} times`, 'Fly low over open water and tap Drink. You sip in flight, with your mouth open.'],
];
function leave(story, dt) {
  const { goal, player: p } = story;
  if (p.flow?.in) p.rode += dt;
  goal.phase = p.perch ? 0 : p.flow && p.rode < 6 && !p.sips ? 1 : 2; // eslint-disable-line no-nested-ternary
  goal.have = p.sips;
  if (p.sips >= goal.need) story.done();
}

const nearest = (p, test) => p.bugs.filter(test).sort((a, b) => gap(a, p) - gap(b, p))[0] ?? null;
const spot = (c, up = 0.25) => c && { x: c.x, y: c.y + up, z: c.z };
const goals = {
  out: { step: leave, mark({ player: p, goal }) { if (p.perch) return null; if (goal.phase === 1) return p.flow && !p.flow.in ? { x: p.flow.x, y: p.flow.high, z: p.flow.z } : null; const at = lake(p); return at && !open(p) ? { x: at.x, y: 0.4, z: at.z } : null; } },
  eat: { mark: ({ player: p }) => (p.perch || p.last ? null : spot(nearest(p, () => true))) },
  wind: {
    step(story) { const { goal, player: p } = story; goal.from ??= p.windy; goal.have = p.windy - goal.from; if (goal.have >= goal.need) story.done(); },
    mark({ player: p }) { if (p.perch || p.last) return null; const b = nearest(p, (o) => o.high); return height(p) > WIND - 4 && b ? spot(b) : { x: p.x + Math.sin(p.yaw) * 14, y: Math.max(p.h, 0) + WIND + 8, z: p.z + Math.cos(p.yaw) * 14 }; },
  },
  bed: { mark({ player: p }) { if (p.perch) return null; if (p.nook) return spot(p.nook, 0); const h = house(p); return h && { x: h.x, y: p.land.height(h.x, h.z) + h.floor - 1.2, z: h.z }; } },
};

// ---- what is heard and said ----
const SAY = {
  drops: ['It heard you! It folds its wings and drops. Tap Dive and follow it down.', { long: 5200 }],
  no: ['Nothing in reach. Fly towards an insect until the ring round it turns gold.'],
  spent: ['Too tired to climb. Glide for a while, or drink.'],
  hold: ['Your feet lock onto the wood. Bats can hang on in their sleep.', { long: 5200 }],
  down: ['You are on the ground. Taking off from flat ground is hard for a free-tailed bat. Crawl to a tree and climb, or flap hard three times.', { bad: true, long: 8000 }],
};

function heard(what, data, p, { sound, effects, ring, tell, ui, fed, buzz, guide }) {
  const side = (at) => clamp(-(Math.cos(p.yaw) * (at.x - p.x) - Math.sin(p.yaw) * (at.z - p.z)) / 20, -1, 1);
  const does = {
    chirp() { const { k } = data; sound.tone(2500 + 900 * k, 1500 + 500 * k, 0.05 - 0.025 * k, 0.016 + 0.02 * k, 0, 'sine'); if (k > 0.75) buzz(8); }, // a real call is far too high for us
    eat() { sound.burst({ from: 2200, to: 700, long: 0.06, loud: 0.3 }); [0.1, 0.2, 0.29, 0.4].forEach((wait) => sound.burst({ from: 2000, to: 1200, long: 0.03, loud: 0.13, wait })); effects.signs('spark', p.x, p.y + 0.08, p.z, 0.03, 4); buzz(25); if (data.fell) ui.cheer('Caught in the fall!'); fed(data); },
    attack() { sound.burst({ type: 'highpass', from: 700, to: 1900, long: 0.14, loud: 0.2 }); },
    miss() { tell('miss', 'Missed! Scoop when the ring is gold and close.'); },
    drops() { sound.tone(1700, 500, 0.3, 0.05, 0, 'sine'); tell('drops', ...SAY.drops); },
    stoop() { sound.burst({ type: 'bandpass', from: 300, to: 1500, q: 0.8, long: 0.9, loud: 0.4, attack: 0.1 }); },
    sip() { ring(p.x, p.z, 0.12, -0.03); effects.splash(p.x, 0, p.z, 0.12, 5); sound.splash(0.12); buzz(20); effects.signs('spark', p.x, p.y + 0.1, p.z, 0.03, 3); },
    hold() { sound.burst({ from: 1300, to: 500, long: 0.07, loud: 0.25 }); tell('hold', ...SAY.hold); },
    down() { sound.burst({ type: 'lowpass', from: 300, to: 90, long: 0.12, loud: 0.3 }); ui.hint(...SAY.down); },
    climb() { sound.burst({ from: 1500, to: 900, long: 0.4, loud: 0.12 }); },
    stretch() { sound.flap(0.12); },
    flap() { sound.flap(0.2); },
    no() { tell('no', ...SAY.no); },
    spent() { tell('spent', ...SAY.spent); },
    fled() { ui.hint('Safe in the grass. That moth has ears.', { long: 2600 }); },
    owl() { sound.voice('barred_owl', 0.3, side(data), { most: 3.4 }); ui.hint('An owl calls! It hunts in the dark. Listen for it, then dive or turn sharply.', { bad: true, long: 4200 }); },
    dodge() { sound.flap(0.6); ui.hint(`Too quick for the ${guide[data.s.id].name.toLowerCase()}!`, { long: 2200 }); },
    call() { callOut(p); sound.voice(p.id, 0, 0, { most: 1.5, loud: 1 }); tell('call', 'A loud call carries far. In truth your calls are too high for people to hear.', { long: 5200 }); },
  };
  if (!does[what]) return false;
  does[what]();
  return true;
}

/** Every frame: the picture made of echoes, the view, and what the hour asks for. */
function show(dt, p, game) {
  const { g, follow, ui, tell } = game;
  picture(p, dt, game);
  // between the boards the eye looks up from below; in a dive it looks down
  const tilt = p.perch ? -0.42 : p.stoop ? 0.42 : p.lifts ? -0.16 : null; // eslint-disable-line no-nested-ternary
  if (tilt !== null && follow.free > 0.8) follow.tilt = damp(follow.tilt, tilt, 2.6, dt);
  Object.assign(p.hero, { far: damp(p.hero.far, p.perch ? 0.72 : 1.25, 2, dt), high: damp(p.hero.high, p.perch ? -0.02 : 0.3, 2, dt) }); // and it comes close to a bat that hangs, from below the boards
  if (p.last && follow.free > 0.6) follow.view += around(follow.view, Math.atan2(p.last.x - p.x, p.last.z - p.z)) * (1 - Math.exp(-dt * 1.6 * clamp(gap(p, p.last) / 3)));
  const { goal } = g.story ?? {};
  if (goal?.kind === 'out' && goal.phase !== goal.told) {
    const first = goal.told === undefined;
    goal.told = goal.phase;
    [goal.text, goal.hint] = OUT[goal.phase];
    ui.goal(goal);
    if (!first) ui.hint(goal.hint, { long: 5200 });
  }
  if (goal?.kind === 'out' && p.perch && crowd(p)) tell('go', 'They are leaving! Push, or tap Let go.', { long: 5000 });
  if (p.lone > 4 && !p.hunter) tell('lone', `You are alone in the open sky, and a hawk can see you in this light. ${g.hour < 12 ? 'Fly home, in between the boards.' : 'Get back into the river of bats.'}`, { bad: true, long: 5200 });
  if (p.air && crowd(p)?.home === false && g.place.seats.some(([x, z]) => flat({ x, z }, p) < 45)) tell('people', 'People stand at the fence and look up. They came to see you. Nobody has to fear a bat that is left alone.', { long: 6500 });
  if (p.rain > 0.5) tell('rain', 'Heavy rain! It drowns your echoes and makes your wings heavy. Free-tailed bats wait for it to end at home.', { long: 6500 });
  if (p.lamps.some((l) => flat(l, p) < 12)) tell('lamp', 'Lamps draw moths out of the dark. The food is easy, but an owl can see you here too.', { long: 6000 });
  if (goal?.kind === 'bed' && g.hour < 12 && g.hour > 4.6 && !p.perch) tell('home', 'It will be light soon. Dive home as the others do, before the hawk can see.', { long: 5000 });
}

export default {
  name: 'Mexican free-tailed bat', lives: 'Flies out at dusk, sees with its ears, sleeps in a crowd by day.',
  size: 1, main: ['scoop', 'Scoop'], back: 1.05, up: 0.2, far: 1.25, high: 0.3, look: 0.02, gap: 0.16, hold: 4, flits: true, alone: true,
  land: 8.6, water: 8.6, turn: 2.5, reach: 2.5, lunge: 0, cone: 1.2, width: 0.14,
  clip: 'scoop', hit: 0, over: 0.4, meal: 1, hunger: 1 / 430, near: { all: 1, soar: 1 },
  front: 0.05, thick: 0.12, wide: 0.12, push: 0, wake: 0, mouth: () => [0.05, -0.01, 0.4],
  fears: 'Hawks at dusk, owls at night, and the ground', flight: 'Fold your wings and dive, or turn sharply!', fed: 'You ate',
  begin: 20.25, bed: [4.95, 17],
  bodies: () => ['yellow_rat_snake'], meets: ['corn_earworm', 'june_beetle', 'yellow_rat_snake'],
  changed: 'Real calls are far too high for us, and over long before you could blink. Here you hear them low, and see them run out slowly. Hawks and owls come more often than on a real night, a sip is one tap, and a bat on the ground gets up more easily than a real one.',
  icons: {
    scoop: '<path d="M2 8c3-3 6-3 8 0 0 0 1-2 2-2s2 2 2 2c2-3 5-3 8 0-3 1-4 3-5 6-2-1-3 0-5 3-2-3-3-4-5-3-1-3-2-5-5-6zM12 20h.01"/>',
    sip: '<path d="M4 7c4 0 6 2 8 5 2-3 4-5 8-5M12 12v3M2 19c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
    letgo: '<path d="M4 3h16M12 7v11M7 14l5 5 5-5"/>',
    lift: '<path d="M3 12c3-3 6-3 9 0 3-3 6-3 9 0M12 21v-6M9 17l3-3 3 3M8 5l4-3 4 3"/>',
    stoop: '<path d="M8 3l4 7 4-7M12 10v10M7 15l5 5 5-5"/>',
    hold: '<path d="M4 3h16M9 3v5M15 3v5M7 10c0-3 10-3 10 0v5c0 4-3 6-5 7-2-1-5-3-5-7z"/>',
    stretch: '<path d="M12 4v7M3 9c4-1 6 0 9 2 3-2 5-3 9-2M12 11c0 4-1 6-3 9M12 11c0 4 1 6 3 9"/>',
    beats: '<path d="M2 13c3-3 6-3 8 0 1-2 3-2 4 0 2-3 5-3 8 0M4 19h16M7 6l-1-3M12 6V2M17 6l1-3"/>',
    trunk: '<path d="M9 22V2M15 22V2M9 8c2 1 4 1 6 0M9 15c2 1 4 1 6 0M20 14V6M17.500 8.500L20 6l2.500 2.500"/>',
    echo: '<path d="M4 12h2M9 8c2 2 2 6 0 8M13 5c4 4 4 10 0 14M17 2.500c6 5 6 14 0 19"/>',
  },
  plan: (n) => [
    { kind: 'out', need: SIPS, text: OUT[0][0], hint: OUT[0][1], nice: 'Fresh water after a long, hot day' },
    eat(n + 5, `Scoop ${n + 5} insects out of the air`, 'Your calls light up the dark. Fly at a glint until its ring turns gold, then scoop.'),
    { kind: 'wind', need: 2, text: 'Hunt high up in the wind', hint: 'Hold Climb. High above the trees the wind carries moths along, and few hunters get up there.', nice: 'You ate for two' },
    bed('Sleep between the boards', 'Your pup will be born in a few weeks. Fly home before it gets light, come in from below, and find a free place in the crowd.'),
  ],
  goals,
  rests: ({ player: p }) => Boolean(p.perch?.board),
  born(p) {
    Object.assign(p, { bugs: [], waves: [], rings: [], lamps: [], callIn: 0, waveIn: 0, lampIn: 0, hatch: 0, quick: 0, high: 3.4, had: 3, sips: 0, rode: 0, windy: 0, lone: 0, owlIn: 26, owlAt: null, down: 0, beats: 0, up: 0, chew: 0, climb: 0, grip: 0, sip: 0, stun: 0, stoopFor: 0, swerve: 0, fresh: true });
    const h = house(p);
    const [q] = h && flat(h, p) < 6 ? places(p, h) : [null];
    if (q) Object.assign(p, q, { perch: q, yaw: q.yaw, clip: 'idle' }); else Object.assign(p, { air: true, clip: 'move', v: 6, y: Math.max(p.h, 0) + 4 });
  },
  sense: hear,
  press,
  steer: fly,
  needs(p, dt) {
    insects(p, dt);
    dangers(p, dt);
    if (p.air) p.rest = Math.min(1, p.rest + dt * (p.stoop || p.clip === 'glide' ? 0.012 : 0.0052)); // born to fly far: it hardly tires
  },
  buttons(p, { goal }) {
    const kind = goal?.kind;
    if (p.perch) return { main: ['stretch', 'Stretch'], second: ['letgo', 'Let go', { want: kind === 'out' && Boolean(crowd(p)) }], extra: ['echo', 'Call', { hidden: true }] };
    if (!p.air) return { main: p.bark ? ['trunk', 'Climb', { want: true }] : ['beats', 'Flap hard', { want: true, off: p.rest < 0.05 }], second: ['letgo', 'Let go', { hidden: true }], extra: ['echo', 'Call', { hidden: true }] };
    let main = ['scoop', 'Scoop', { off: !p.hot }];
    if (p.nook) main = ['hold', 'Hold on', { want: kind === 'bed' || p.rain > 0.5 }]; else if (!p.hot && open(p) && height(p) < 14) main = ['sip', 'Drink', { want: kind === 'out' }];
    return { main, second: dives(p) ? ['stoop', 'Dive', { want: p.last?.fall > 0 || kind === 'bed' }] : ['lift', 'Climb', { want: kind === 'wind' && height(p) < WIND, off: p.rest < 0.05 }], extra: ['echo', 'Call'] };
  },
  heard,
  show,
  quit(p) { hush(); clear(p); },
  lessons: { campus: ['Never shut a bat in', 'Bats also sleep in attics, under bridges and in old palms. From April 16 to August 14 nobody in Florida may close their way in, because pups that cannot fly yet would be shut inside. Leave dead leaves on a palm tree, and never touch a bat. One that is left alone harms nobody.', 'mexican_free_tailed_bat'] },
  ends: {
    hunger: () => ['You ran out of food', 'A free-tailed bat that expects a pup can eat more than half its own weight in one night. Dark skies and gardens without spray leave enough insects for it.'],
    eaten: (by) => (['raccoon', 'yellow_rat_snake'].includes(by.s.id) ? [`The ${by.s.id === 'raccoon' ? 'raccoon' : 'rat snake'} found you on the ground`, 'A bat on the ground can hardly get up again. Never touch one. A wildlife rescue knows what to do.'] : [`The ${by.s.id === 'barred_owl' ? 'barred owl' : 'red-shouldered hawk'} caught you`, 'Owls and hawks take a few bats. In a big crowd each one is safer.']),
  },
};
