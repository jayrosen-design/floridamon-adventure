// The great blue heron wades, spears fish and flies to its roost.
import { lerp, smooth } from '../util.js';
import { bed, eat, mate } from './goals.js';

export default {
  name: 'Great blue heron', size: 1, main: ['strike', 'Strike'], back: 3.1, up: 0.62, look: 0.75, far: 5.4, high: 1.7, gap: 0.22,
  land: 1.0, water: 0.8, turn: 3.2, reach: 0.95, lunge: 0.55, cone: 1.1, width: 0.18, deepest: -0.5,
  clip: 'strike', hit: 0.3, over: 0.95, meal: 0.62, hunger: 1 / 300, near: { all: 0.92, soar: 1 }, air: 8.6,
  front: 0.6, thick: 0.3, wide: 0.3, push: 0.26, wake: 0.1, mouth: (t) => [lerp(0.62, 0.34, smooth(0.1, 0.5, t)), lerp(0.1, 0.98, smooth(0.08, 0.55, t)), 0.85], home: 'tree', flies: true,
  lives: 'Wades and spears fish, flies, roosts in a tree.',
  fears: 'Alligators, fishing line and oil', flight: 'Get away!',
  begin: 7.7, bed: [19.3, 6], mate: { far: [40, 70], gap: 1.5, size: 0.86, heard: 14 },
  plan: (n) => [
    eat(n, `Spear ${n} meals`, 'Wade slowly and stand still. Fish forget you.'),
    { kind: 'high', need: 1, text: 'Fly up to a tree top', hint: 'Tap Fly, hold it to climb, let go to glide. Come close to a tree top to land.', nice: 'What a view' },
    mate('Find your mate and call', 'Fly to the mark. Pairs greet each other near the nest.'),
    bed('Roost in a tree', 'When it gets dark, land on a tree top.'),
  ],
  buttons: (p, { goal, spot, mate: m }) => ({ second: ['fly', p.air ? 'Climb' : 'Fly', { want: (['high', 'bed'].includes(goal?.kind) && !p.perch && (!p.air || p.y < (spot?.y ?? 0) + 0.5)) || (Boolean(m) && !m.follow && !p.air && Math.hypot(m.x - p.x, m.z - p.z) > 14) }] }),
};
