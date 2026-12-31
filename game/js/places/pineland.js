// Longleaf Pines: open old pines over wiregrass, a cypress dome, and wet savannas full of pitcher plants.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'pineland',
  name: 'Longleaf Pines',
  site: 'Wet savannas near Post Office Bay, Apalachicola National Forest',
  line: 'Tall pines, waves of grass and plants that eat insects',
  at: [30.115, -85.024],
  animals: ['palamedes_swallowtail', 'pig_frog', 'great_blue_heron', 'common_green_darner', 'marsh_rabbit', 'florida_black_bear', 'gopher_tortoise', 'eastern_indigo_snake'],
  start: { palamedes_swallowtail: [-172, 60], pig_frog: [60, 150], great_blue_heron: [64, 146], common_green_darner: [100, 180], marsh_rabbit: [-120, 80], florida_black_bear: [170, -126], gopher_tortoise: [152.2, -208.6], eastern_indigo_snake: [178.2, -196.3] },
  seed: 61,
  north: -0.035,
  city: [0.89, -0.45], // towards Tallahassee, 80 km away
  water: { deep: [0.040, 0.026, 0.011], absorb: [0.55, 0.95, 1.7], waves: 0, scum: 0.25, clear: 1.6 },
  ground: { dry: [0.86, 0.70, 0.50], sand: 0.20, moss: [0.40, 0.44, 0.19], litter: 'needles', strewn: 0.34 },
  grass: { tall: 0.64, short: 0.30, low: [0.066, 0.088, 0.026], high: [0.320, 0.315, 0.125], turf: [0.150, 0.170, 0.058] },
  weather: { clear: 5, cloudy: 3, mist: 3, rain: 2, storm: 2 },
  tree(h, t, x, z, r) {
    if (t > 21 && r < 0.55 && Math.hypot(x - 168, z + 48) < 17) return 'cavity_pine'; // the home of one woodpecker family
    if (h > 0.39) return choose(r, [['longleaf_pine', 0.96], ['slash_pine', 0.04]]);
    if (h > 0.1) return t > 9 ? choose(r, [['longleaf_pine', 0.6], ['slash_pine', 0.25], ['bald_cypress', 0.15]]) : choose(r, [['titi', 0.55], ['bald_cypress', 0.45]]);
    return t > 5 ? choose(r, [['bald_cypress', 0.95], ['slash_pine', 0.05]]) : choose(r, [['titi', 0.5], ['bald_cypress', 0.5]]);
  },
  plants: [
    ...['longleaf_pine', 'cavity_pine', 'slash_pine', 'bald_cypress', 'titi'].map((id) => ({ id })),
    { id: 'longleaf_seedling', gap: 2.6, size: [0.6, 1.2], at: (x, z, h, n, veg) => (h > 0.45 && veg < 4 ? smooth(0.0, 0.4, n(x * 0.03 + 12, z * 0.03, 2)) * 0.5 : 0) },
    { id: 'saw_palmetto', gap: 3.4, size: [0.45, 0.75], at: (x, z, h, n) => (h > 0.6 ? smooth(0.15, 0.5, n(x * 0.022 - 40, z * 0.022, 2)) * 0.45 : 0) },
    { id: 'wiregrass', gap: 1.5, size: [0.7, 1.05], at: (x, z, h, n) => (h > 0.1 ? smooth(-0.35, 0.25, n(x * 0.05 + 5, z * 0.05, 2)) * 0.6 : 0) },
    { id: 'yellow_pitcher_plant', gap: 1.0, size: [0.75, 1.15], at: (x, z, h, n, veg) => (h > -0.02 && h < 0.38 && veg < 2 ? smooth(0.05, 0.42, n(x * 0.035 + 31, z * 0.035, 2)) * 0.6 : 0) },
    { id: 'white_topped_pitcher_plant', gap: 1.0, size: [0.8, 1.15], at: (x, z, h, n, veg) => (h > 0 && h < 0.38 && veg < 2 ? smooth(0.42, 0.56, n(x * 0.021 - 77, z * 0.021 + 5, 2)) * 0.6 : 0) },
    { id: 'hatpins', gap: 1.1, size: [0.8, 1.15], at: (x, z, h, n, veg) => (h > -0.06 && h < 0.45 && veg < 2 ? smooth(-0.1, 0.35, n(x * 0.05 - 9, z * 0.05, 2)) * 0.5 : 0) },
    { id: 'meadow_beauty', gap: 1.4, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > 0.02 && h < 0.5 && veg < 2 ? smooth(0.12, 0.45, n(x * 0.045 + 90, z * 0.045, 2)) * 0.55 : 0) },
    { id: 'orange_milkwort', gap: 1.5, size: [0.9, 1.3], at: (x, z, h, n, veg) => (h > 0.02 && h < 0.7 && veg < 2 ? smooth(0, 0.4, n(x * 0.06 - 33, z * 0.06, 2)) * 0.3 : 0) },
    { id: 'tickseed', gap: 2.0, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > 0.15 && veg < 1.5 ? smooth(0.15, 0.5, n(x * 0.04 + 22, z * 0.04, 2)) * 0.4 : 0) },
    { id: 'purple_thistle', gap: 4.5, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > 0.15 && veg < 1 ? 0.10 : 0) },
    { id: 'pickerelweed', gap: 1.6, size: [0.8, 1.1], at: (x, z, h, n) => (h > -0.4 && h < -0.03 ? smooth(0, 0.35, n(x * 0.05 - 14, z * 0.05, 2)) * 0.5 : 0) },
    { id: 'white_water_lily', gap: 1.4, size: [0.6, 1.0], float: true, at: (x, z, h, n) => (h < -0.25 ? smooth(0.2, 0.45, n(x * 0.045 - 50, z * 0.045 + 8, 2)) * 0.45 : 0) },
    { id: 'gopher_burrow', gap: 22, size: [0.85, 1.05], stiff: true, at: (x, z, h, n, veg) => (h > 1.1 && veg < 3 ? 0.7 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 14, eastern_lubber: 2, blue_dasher: 6, common_green_darner: 4, palamedes_swallowtail: 3, gulf_fritillary: 3, big_dipper_firefly: 10, southern_leopard_frog: 6, pig_frog: 3, green_anole: 5, american_alligator: 1, florida_cottonmouth: 1, gopher_tortoise: 2, great_blue_heron: 1, eastern_kingbird: 1, turkey_vulture: 2, swallow_tailed_kite: 1, white_tailed_deer: 2, marsh_rabbit: 2, raccoon: 1, red_cockaded_woodpecker: 3, red_headed_woodpecker: 1, pine_warbler: 3, northern_bobwhite: 6, florida_black_bear: 1, gray_fox: 1, shermans_fox_squirrel: 1, eastern_diamondback_rattlesnake: 1, halloween_pennant: 4, southern_carpenter_bee: 1, lovebug: 2, water_strider: 4, white_ibis: 2, northern_mockingbird: 1, american_bird_grasshopper: 4 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'turkey_vulture', way: 'fleet', n: 4, circles: true, away: [30, 75], every: [30, 90] },
    { id: 'white_ibis', way: 'fleet', n: 7, away: [13, 45], every: [90, 240] },
    { id: 'swallow_tailed_kite', way: 'fleet', n: 2, circles: true, away: [16, 45], every: [40, 100] },
    { id: 'eastern_kingbird', way: 'sitters', n: 1, tall: 0.7 },
    { id: 'northern_mockingbird', way: 'sitters', n: 1, tall: 0.7 },
    { id: 'white_ibis', way: 'flock', n: 4, away: [8, 26], ground: [-0.1, 9], every: [90, 240] },
    { id: 'american_bird_grasshopper', way: 'hoppers', n: 12 },
    { id: 'gulf_fritillary', way: 'bugs', n: 5, over: 'flowers', flutters: 0.9 },
    { id: 'palamedes_swallowtail', way: 'bugs', n: 3, over: 'flowers', flutters: 0.7 },
    { id: 'halloween_pennant', way: 'bugs', n: 7, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'southern_carpenter_bee', way: 'bugs', n: 2, over: 'flowers', high: [0.3, 1.3] },
    { id: 'lovebug', way: 'bugs', n: 8, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 40, over: 'grass', high: [0.1, 1.8], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 8 },
    { id: 'eastern_mosquitofish', way: 'school', n: 22, of: 2, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['northern_bobwhite', 'bachmans_sparrow', 'pine_warbler', 'red_cockaded_woodpecker', 'red_headed_woodpecker'], night: ['chuck_wills_widow', 'southern_cricket_frog', 'pine_woods_treefrog', 'southern_leopard_frog', 'barred_owl'] },
  events: ['fire', 'helper'],
  post: [172, -40], // under the nest trees, where biologists watch the woodpeckers
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['A forest that needs fire', 'Longleaf pine, wiregrass and the red-cockaded woodpecker need a low, quick fire every few years. Fire keeps the brush away and lets light reach the ground. Longleaf forest once covered about 90 million acres of the South. By the 1990s only three percent was left. Planting and careful fires, like the ones lit here, have brought it back to almost six.', null],
};
