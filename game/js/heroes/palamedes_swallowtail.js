// The Palamedes swallowtail drifts from flower to flower, always in the air or on a plant.
import { SPECIES } from '../species.js';
import { around, clamp, damp, turnTo } from '../util.js';
import { bed, eat, mate } from './goals.js';

/** A butterfly drifts just above the plants, climbs while the button is held, and settles when it is left alone. */
function flutter(p, dt, way, push, input) {
  const { hero, life, land } = p;
  p.h = land.height(p.x, p.z);
  const climb = input.held.second && p.alive && p.state === 'free';
  const [ground, leaf] = [Math.max(p.h, 0), life.leafAt(p.x, p.z)];
  if (p.perch) {
    const f = p.perch;
    if (p.state === 'sip') {
      if (!p.done && p.t > 0.7) { p.done = true; life.empty.set(f.key, life.time + 80); p.food = Math.min(1, p.food + 0.2); p.on('eat', { s: SPECIES[f.id] ?? { id: f.id }, x: f.x, y: f.y, z: f.z, h: f.h, flower: true }); }
      if (p.t > hero.over) p.state = 'free';
    }
    if (p.state !== 'free' || (push < 0.2 && !climb)) {
      p.x = damp(p.x, f.x, 7, dt);
      p.z = damp(p.z, f.z, 7, dt);
      p.y = damp(p.y, f.y, 7, dt);
      p.v = 0;
      p.pitch = damp(p.pitch, 0, 6, dt);
      p.roll = damp(p.roll, 0, 6, dt);
      life.play(p, p.state === 'sip' ? 'eat' : 'idle');
      life.advance(p, dt / life.length(p, p.clip));
      return;
    }
    Object.assign(p, { perch: null, air: true, vy: 0.8, idle: 0 });
    p.on('flap');
  }
  p.idle = push > 0.05 || climb ? 0 : p.idle + dt;
  const weak = (1 - 0.5 * p.rain) * (p.rest < 0.06 ? 0.45 : 1) * (p.food <= 0 ? 0.6 : 1);
  const still = p.idle > 0.8 && p.state === 'free';
  const reed = still && p.h <= -0.03 && leaf <= 0.12 ? life.blooms(p.x, p.z, 0.5)[0] : null; // over water only a flower holds it
  const rests = still && (p.h > -0.03 || leaf > 0.12 || Boolean(reed));
  const low = reed ? reed.y : ground + leaf;
  const wish = rests ? low : low + 0.34 + 0.07 * Math.sin(life.time * 1.9);
  let rise = clamp((wish - p.y) * 1.7, -1.0, 1.4);
  if (climb) rise = p.y > ground + 14 ? 0 : 1.7 * weak;
  p.vy = damp(p.vy, rise, 4.5, dt);
  p.v = damp(p.v, push * hero.land * weak * (climb ? 1.25 : 1), way === null ? 2.6 : 4, dt);
  const before = p.yaw;
  if (way !== null) p.yaw = turnTo(p.yaw, way, hero.turn * dt * (0.4 + 0.6 * push));
  const spin = around(before, p.yaw) / Math.max(dt, 0.001);
  p.swerve = damp(p.swerve ?? 0, Math.abs(spin), 5, dt);
  // no butterfly flies in a straight line
  const sway = Math.sin(life.time * 5.1) * 0.22 * clamp(p.v);
  p.x += (Math.sin(p.yaw) * p.v + Math.cos(p.yaw) * sway) * dt;
  p.z += (Math.cos(p.yaw) * p.v - Math.sin(p.yaw) * sway) * dt;
  p.y = Math.max(ground + 0.03, p.y + (p.vy + Math.sin(life.time * 9.3) * 0.16) * dt);
  p.roll = damp(p.roll, clamp(-spin * 0.1 - sway * 0.8, -0.6, 0.6), 6, dt);
  p.pitch = damp(p.pitch, clamp(-p.vy * 0.22, -0.4, 0.3), 5, dt);
  land.clearOf(p, hero.width);
  const quick = climb || p.vy > 0.4 || p.v > 1.4;
  life.play(p, quick ? 'flutter' : 'move');
  life.advance(p, dt / life.length(p, p.clip));
  if (rests && p.y < low + 0.05) {
    const f = life.blooms(p.x, p.z, 0.5)[0];
    Object.assign(p, { air: false, perch: f ?? { x: p.x, y: low, z: p.z }, vy: 0, v: 0 });
    p.on('settle');
  }
}

/** The nearest fresh flower that a butterfly could drop onto. */
function scent(p) {
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff > 0) return;
  p.sniff = 6; // steps until it looks again
  p.around = p.life.blooms(p.x, p.z, 7);
  p.bloom = p.around.find((f) => f.d < p.hero.reach && Math.abs(f.y - p.y) < 1.1 && p.life.full(f)) ?? null;
}

/** Down onto a flower: the tongue uncoils and drinks. */
function sip(p, f) {
  Object.assign(p, { state: 'sip', t: 0, done: false, perch: f, air: false, v: 0 });
  p.life.play(p, 'eat', 0);
  p.on('attack');
}

/** We cannot see the ultraviolet patterns that guide a butterfly: here fresh flowers sparkle instead. */
function sparkle(dt, p, { g, effects }) {
  g.glint = (g.glint ?? 0) - dt; // eslint-disable-line no-param-reassign
  if (g.glint > 0 || !p.around) return;
  g.glint = 0.09; // eslint-disable-line no-param-reassign
  const fresh = p.around.filter((f) => p.life.full(f));
  if (!fresh.length) return;
  const f = fresh[Math.floor(Math.random() ** 1.6 * fresh.length)];
  effects.add('spark', f.x + (Math.random() - 0.5) * 0.1, f.y + 0.03 + Math.random() * 0.05, f.z + (Math.random() - 0.5) * 0.1, { size: f === p.bloom ? 0.05 : 0.03, vy: 0.05, fall: 0, life: 0.7, spin: 1.2 });
}

/** A butterfly makes hardly a sound. */
function heard(what, data, p, { g: { story }, sound, effects, ui, tell, fed }) {
  if (what === 'eat') {
    sound.burst({ from: 900, to: 500, long: 0.14, loud: 0.12 });
    sound.chime(1);
    effects.signs('spark', p.x, p.y + 0.05, p.z, 0.011, 4);
    fed(data);
  } else if (what === 'no') { if (!p.perch) tell('sip', 'No fresh flower in reach. Look for the ones that sparkle.'); } else if (what === 'settle') { if (story?.goal?.kind !== 'bask') tell('settle', 'You are hard to see now. Push to fly on.'); } else if (what === 'flap') sound.flap(0.12); else if (what === 'call') {
    sound.flap(0.15);
    effects.signs('heart', p.x, p.y + 0.09, p.z, 0.022, 2);
    story?.called();
  } else if (what === 'dodge') { sound.flap(0.5); ui.hint('Dodged! It is wide in its turns.', { long: 2200 }); } else return what === 'attack';
  return true;
}

export default {
  name: 'Palamedes swallowtail', size: 1, main: ['sip', 'Sip'], back: 0.46, up: 0.13, look: 0.02, gap: 0.07, flits: true,
  land: 2.1, water: 2.1, turn: 6.5, reach: 0.95, lunge: 0, cone: 2, width: 0.05,
  clip: 'eat', hit: 0, over: 1.9, meal: 1, hunger: 1 / 190, near: { all: 0.55, soar: 0.7 },
  front: 0.02, thick: 0.05, wide: 0.05, push: 0, wake: 0, mouth: () => [0, 0, 0], home: 'plants',
  lives: 'Drinks from flowers and shakes off kingbirds with sharp turns.',
  changed: 'Fresh flowers sparkle for a butterfly. Real butterflies see ultraviolet patterns there that we cannot.',
  fears: 'Kingbirds, frogs and lizards', flight: 'Turn sharply, or rest among the plants.',
  begin: 8.4, bed: [18.9, 6], mate: { far: [9, 16], gap: 0.28, size: 1.04, heard: 2.6 },
  plan: (n) => [
    { kind: 'bask', need: 6, text: 'Warm your wings', hint: 'A cold butterfly cannot fly well. Let go to settle on a leaf in the sun.', nice: 'Warm and awake' },
    eat(n + 2, `Sip nectar from ${n + 2} flowers`, 'Fresh flowers sparkle. Fly close, then sip. An empty one fills up again later.'),
    mate('Dance with a partner', 'Fly to the mark and dance. Pairs fly slowly side by side.'),
    bed('Roost among the leaves', 'When the sun is low, settle deep among tall plants and keep still.'),
  ],
  /** The day begins on a flower. */
  born(p) {
    const [f] = p.life.blooms(p.x, p.z, 12);
    Object.assign(p, f ? { x: f.x, y: f.y, z: f.z, perch: f } : { air: true, y: Math.max(p.h, 0) + 0.6 }, { idle: 0 });
  },
  sense: scent,
  press(p, input) { if (input.took('main')) { if (p.bloom) sip(p, p.bloom); else p.on('no'); } return true; },
  steer: flutter,
  buttons: (p, story) => {
    const wants = story.goal?.kind === 'mate' && Boolean(story.mate) && !story.mate.follow;
    return { main: ['sip', 'Sip', { off: !p.bloom || p.state === 'sip', want: Boolean(p.bloom) && p.state !== 'sip' && (story.goal?.kind === 'eat' || p.food < 0.4) }], second: ['fly', p.perch ? 'Fly' : 'Climb'], extra: ['dance', 'Dance', { want: wants, hidden: !wants || !p.air }] };
  },
  heard,
  show: sparkle,
};
