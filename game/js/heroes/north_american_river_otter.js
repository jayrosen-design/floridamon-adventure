// The river otter chases fish under water and slides down the bank.
import { bed, eat, mate } from './goals.js';

export default {
  name: 'North American river otter', size: 1, main: ['bite', 'Bite'], back: 2.1, up: 0.66, look: 0.18, gap: 0.14,
  land: 1.35, water: 2.0, turn: 4.6, reach: 0.62, lunge: 0.95, cone: 1.1, width: 0.12,
  clip: 'bite', hit: 0.18, over: 0.5, meal: 0.62, hunger: 1 / 260, near: { all: 0.8, soar: 1 },
  front: 0.42, thick: 0.14, wide: 0.4, push: 0.24, wake: 0.36, mouth: () => [0.40, 0.17, 0.5], low: true, home: 'plants',
  lives: 'Chases fish under water and slides down the bank.',
  fears: 'Alligators, roads and dirty water', flight: 'Swim! You are quicker than it is.',
  begin: 7.4, bed: [19.8, 6.5], mate: { far: [16, 28], gap: 1.1, size: 0.92 },
  plan: (n) => [
    eat(n, `Catch ${n} meals`, 'Dive, then chase fish and crayfish. Few swimmers are as quick as you.'),
    { kind: 'slide', need: 1, text: 'Slide into the water', hint: 'Climb the bank at the mark, tap Run and dash back in. Otters slide to travel fast.', nice: 'What a slide' },
    mate('Call your family', 'Otters chirp and whistle to keep in touch.', 'Together again'),
    bed('Curl up in thick plants', 'When it is dark, lie still among tall plants on the bank.'),
  ],
  buttons: (p, { goal }) => (goal?.kind === 'slide' && !p.swims ? { second: ['run', 'Run', { want: true }] } : {}),
};
