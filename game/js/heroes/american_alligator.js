// The American alligator drifts close and bites.
import { bed, eat, mate } from './goals.js';

export default {
  name: 'American alligator', size: 0.92, main: ['bite', 'Bite'], back: 4.3, up: 1.35, look: 0.22, gap: 0.22,
  land: 1.05, water: 1.75, turn: 1.9, reach: 1.55, lunge: 1.9, cone: 0.95, width: 0.3,
  clip: 'bite', hit: 0.29, over: 0.72, meal: 0.42, hunger: 1 / 700, near: { all: 1, soar: 1 },
  front: 1.3, thick: 0.3, wide: 0.9, push: 0.62, wake: 1.25, mouth: () => [1.28, 0.16, 0.8], call: 'bellow', low: true,
  lives: 'Warms up in the sun, drifts close and bites.',
  fears: 'People, plastic and dry years', flight: 'Get away!',
  rival: 'american_alligator', // a bigger male
  hunted: 2.6, // nobody else dares, and he does not come all day long
  begin: 8.2, bed: [19.6, 6], mate: { far: [22, 34], gap: 3.1, size: 0.86 },
  plan: (n) => [
    { kind: 'bask', need: 8, text: 'Warm up in the sun', hint: 'Alligators cannot make their own heat. Climb out on a bank and lie still.', nice: 'Warm and awake' },
    eat(n, `Catch ${n} meals`, 'Drift close, then bite. Slow is quiet.'),
    mate('Bellow for a mate', 'Lie in the water and call. The deeper the bellow, the bigger the gator.'),
    bed('Rest among the plants', 'When it is dark, lie still by the bank.'),
  ],
};
