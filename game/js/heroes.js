// The animals you can play and all that differs between them: body, camera, moves, words, and the goals of their day.
// back, up, look: how far behind and above the animal the camera stands, and how high on it it looks (m). far, high: the same in the air. gap: how close the camera may come to the ground.
// front: from its middle to its mouth. thick: how easily it is touched. wide: how big its splashes are. push: how far it bends the grass. mouth: where a catch hangs (ahead, up, for how long).
// flits: a butterfly, always in the air or on a plant. sea: free in deep water. home: where its bed is.
import { lerp, smooth } from './util.js';

const eat = (n, text, hint) => ({ kind: 'eat', need: n, text, hint, nice: 'Well fed' });
const mate = (text, hint, nice = 'A pair') => ({ kind: 'mate', need: 1, text, hint, nice });
const bed = (text, hint) => ({ kind: 'bed', need: 1, text, hint });

export const HEROES = {
  american_alligator: {
    name: 'American alligator', size: 0.92, main: ['bite', 'Bite'], back: 4.3, up: 1.35, look: 0.22, gap: 0.22,
    land: 1.05, water: 1.75, turn: 1.9, reach: 1.55, lunge: 1.9, cone: 0.95, width: 0.3,
    clip: 'bite', hit: 0.29, over: 0.72, meal: 0.42, hunger: 1 / 330, near: { all: 1, soar: 1 },
    front: 1.3, thick: 0.3, wide: 0.9, push: 0.62, wake: 1.25, mouth: () => [1.28, 0.16, 0.8], call: 'bellow', low: true,
    fears: 'People, plastic and dry years', flight: 'Get away!',
    begin: 8.2, bed: [19.6, 6], mate: { far: [22, 34], gap: 3.1, size: 0.86 },
    plan: (n) => [
      { kind: 'bask', need: 8, text: 'Warm up in the sun', hint: 'Alligators cannot make their own heat. Climb out on a bank and lie still.', nice: 'Warm and awake' },
      eat(n, `Catch ${n} meals`, 'Drift close, then bite. Slow is quiet.'),
      mate('Bellow for a mate', 'Lie in the water and call. The deeper the bellow, the bigger the gator.'),
      bed('Rest among the plants', 'When it is dark, lie still by the bank.'),
    ],
  },
  great_blue_heron: {
    name: 'Great blue heron', size: 1, main: ['strike', 'Strike'], back: 3.1, up: 0.62, look: 0.75, far: 5.4, high: 1.7, gap: 0.22,
    land: 1.0, water: 0.8, turn: 3.2, reach: 0.95, lunge: 0.55, cone: 1.1, width: 0.18, deepest: -0.5,
    clip: 'strike', hit: 0.3, over: 0.95, meal: 0.62, hunger: 1 / 300, near: { all: 0.92, soar: 1 }, air: 8.6,
    front: 0.6, thick: 0.3, wide: 0.3, push: 0.26, wake: 0.1, mouth: (t) => [lerp(0.62, 0.34, smooth(0.1, 0.5, t)), lerp(0.1, 0.98, smooth(0.08, 0.55, t)), 0.85], home: 'tree',
    fears: 'Alligators, fishing line and oil', flight: 'Get away!',
    begin: 7.7, bed: [19.3, 6], mate: { far: [40, 70], gap: 1.5, size: 0.86, heard: 14 },
    plan: (n) => [
      eat(n, `Spear ${n} meals`, 'Wade slowly and stand still. Fish forget you.'),
      { kind: 'high', need: 1, text: 'Fly up to a tree top', hint: 'Tap Fly, hold it to climb, let go to glide. Come close to a tree top to land.', nice: 'What a view' },
      mate('Find your mate and call', 'Fly to the mark. Pairs greet each other near the nest.'),
      bed('Roost in a tree', 'When it gets dark, land on a tree top.'),
    ],
  },
  pig_frog: {
    name: 'Pig frog', size: 1, main: ['tongue', 'Tongue'], back: 0.60, up: 0.20, look: 0.05, gap: 0.07,
    land: 0.62, water: 0.62, turn: 7, reach: 0.30, lunge: 0.42, cone: 1.3, width: 0.05,
    clip: 'tongue', hit: 0.13, over: 0.5, meal: 1.1, hunger: 1 / 300, near: { all: 0.55, soar: 0.7 },
    front: 0.08, thick: 0.08, wide: 0.1, push: 0.075, wake: 0.06, mouth: () => [0.05, 0.035, 0.16], call: 'call', home: 'plants',
    fears: 'Herons, snakes, alligators and otters', flight: 'Leap for the water or sit still in the plants.',
    begin: 17.2, bed: [4.6, 12], mate: { far: [4, 8], gap: 0.2, size: 1.08 },
    plan: (n) => [
      eat(n, `Snap up ${n} insects or crayfish`, 'Creep up on a grasshopper or dragonfly, then use your tongue.'),
      { kind: 'cover', need: 7, text: 'Hide in the plants', hint: 'Herons, snakes and gators hunt frogs. Sit still in tall plants.', nice: 'Well hidden' },
      mate('Sing for a mate', 'Sit in the shallows and grunt like a pig.'),
      bed('Hide in thick plants and sleep', 'Before the sun is up, sit still among tall plants.'),
    ],
  },
  palamedes_swallowtail: {
    name: 'Palamedes swallowtail', size: 1, main: ['sip', 'Sip'], back: 0.46, up: 0.13, look: 0.02, gap: 0.07, flits: true,
    land: 2.1, water: 2.1, turn: 6.5, reach: 0.95, lunge: 0, cone: 2, width: 0.05,
    clip: 'eat', hit: 0, over: 1.9, meal: 1, hunger: 1 / 190, near: { all: 0.55, soar: 0.7 },
    front: 0.02, thick: 0.05, wide: 0.05, push: 0, wake: 0, mouth: () => [0, 0, 0], home: 'plants',
    fears: 'Kingbirds, frogs and lizards', flight: 'Turn sharply, or rest among the plants.',
    begin: 8.4, bed: [18.9, 6], mate: { far: [9, 16], gap: 0.28, size: 1.04, heard: 2.6 },
    plan: (n) => [
      { kind: 'bask', need: 6, text: 'Warm your wings', hint: 'A cold butterfly cannot fly well. Let go to settle on a leaf in the sun.', nice: 'Warm and awake' },
      eat(n + 2, `Sip nectar from ${n + 2} flowers`, 'Fresh flowers sparkle. Fly close, then sip. An empty one fills up again later.'),
      mate('Dance with a partner', 'Fly to the mark and dance. Pairs fly slowly side by side.'),
      bed('Roost among the leaves', 'When the sun is low, settle deep among tall plants and keep still.'),
    ],
  },
  north_american_river_otter: {
    name: 'North American river otter', size: 1, main: ['bite', 'Bite'], back: 2.1, up: 0.66, look: 0.18, gap: 0.14,
    land: 1.35, water: 2.0, turn: 4.6, reach: 0.62, lunge: 0.95, cone: 1.1, width: 0.12,
    clip: 'bite', hit: 0.18, over: 0.5, meal: 0.62, hunger: 1 / 260, near: { all: 0.8, soar: 1 },
    front: 0.42, thick: 0.14, wide: 0.4, push: 0.24, wake: 0.36, mouth: () => [0.40, 0.17, 0.5], low: true, home: 'plants',
    fears: 'Alligators, roads and dirty water', flight: 'Swim! You are quicker than it is.',
    begin: 7.4, bed: [19.8, 6.5], mate: { far: [16, 28], gap: 1.1, size: 0.92 },
    plan: (n) => [
      eat(n, `Catch ${n} meals`, 'Dive, then chase fish and crayfish. Few swimmers are as quick as you.'),
      { kind: 'slide', need: 1, text: 'Slide into the water', hint: 'Climb the bank at the mark, tap Run and dash back in. Otters slide to travel fast.', nice: 'What a slide' },
      mate('Call your family', 'Otters chirp and whistle to keep in touch.', 'Together again'),
      bed('Curl up in thick plants', 'When it is dark, lie still among tall plants on the bank.'),
    ],
  },
  bottlenose_dolphin: {
    name: 'Bottlenose dolphin', size: 0.92, main: ['bite', 'Snap'], back: 5.0, up: 1.15, look: 0.05, gap: 0.3, sea: true, shallow: -1.05,
    land: 3.6, water: 3.6, turn: 2.4, reach: 1.2, lunge: 2.2, cone: 0.9, width: 0.3, breath: 70,
    clip: 'bite', hit: 0.24, over: 0.6, meal: 0.55, hunger: 1 / 280, near: { all: 1, soar: 1 },
    front: 1.15, thick: 0.5, wide: 1.2, push: 0, wake: 0, mouth: () => [1.22, -0.02, 0.34],
    fears: 'Sharks, motor boats and fishing line', flight: 'Leap and race away!',
    begin: 8, bed: [20, 6], mate: { far: [24, 40], gap: 2.6, size: 0.92 },
    plan: (n) => [
      eat(n + 2, `Catch ${n + 2} fish`, 'Click to find fish by their echo. Then chase one and snap.'),
      { kind: 'leap', need: 3, text: 'Leap out of the sea', hint: 'Leap to breathe, and to see far. Swim fast first to go higher.', nice: 'Splash!' },
      mate('Whistle to your pod', 'Every dolphin has its own whistle. It works like a name.', 'Together again'),
      bed('Rest at the surface', 'When it is dark, let yourself float. Half of your brain sleeps while the other half breathes.'),
    ],
  },
};
export default HEROES;
