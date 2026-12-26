// The pig frog snaps up insects and hides from almost everyone.
import { bed, eat, mate } from './goals.js';

export default {
  name: 'Pig frog', size: 1, main: ['tongue', 'Tongue'], back: 0.60, up: 0.20, look: 0.05, gap: 0.07,
  land: 0.62, water: 0.62, turn: 7, reach: 0.30, lunge: 0.42, cone: 1.3, width: 0.05,
  clip: 'tongue', hit: 0.13, over: 0.5, meal: 1.1, hunger: 1 / 300, near: { all: 0.55, soar: 0.7 },
  front: 0.08, thick: 0.08, wide: 0.1, push: 0.075, wake: 0.06, mouth: () => [0.05, 0.035, 0.16], call: 'call', home: 'plants',
  lives: 'Snaps up insects and hides from almost everyone.',
  changed: 'A frog sees prey from further off than a real one.',
  fears: 'Herons, snakes, alligators and otters', flight: 'Leap for the water or sit still in the plants.',
  begin: 17.2, bed: [4.6, 12], mate: { far: [4, 8], gap: 0.2, size: 1.08 },
  plan: (n) => [
    eat(n, `Snap up ${n} insects or crayfish`, 'Creep up on a grasshopper or dragonfly, then use your tongue.'),
    { kind: 'cover', need: 7, text: 'Hide in the plants', hint: 'Herons, snakes and gators hunt frogs. Sit still in tall plants.', nice: 'Well hidden' },
    mate('Sing for a mate', 'Sit in the shallows and grunt like a pig.'),
    bed('Hide in thick plants and sleep', 'Before the sun is up, sit still among tall plants.'),
  ],
};
