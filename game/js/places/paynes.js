// Paynes Prairie: a wet prairie with bison, wild horses and a sinkhole lake.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'paynes',
  name: 'Paynes Prairie',
  site: 'Alachua Sink and the La Chua Trail, Paynes Prairie Preserve State Park',
  line: 'Wild horses and bison in a sea of grass',
  at: [29.604, -82.302],
  animals: ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter', 'common_green_darner', 'marsh_rabbit'],
  start: { american_alligator: [59, -23], great_blue_heron: [61, -25], pig_frog: [57, -11], palamedes_swallowtail: [-144, 140], north_american_river_otter: [59, -20], common_green_darner: [61, -25], marsh_rabbit: [30, -150] },
  seed: 23,
  boardwalk: true, // its paths stand on posts everywhere
  north: 0,
  city: [-0.25, -0.97], // towards Gainesville
  events: ['fire'], // the park burns the prairie in turns, as lightning once did
  water: { deep: [0.034, 0.046, 0.026], absorb: [0.66, 0.50, 0.78], clear: 2, waves: 0, scum: 0.8 },
  ground: { dry: [0.46, 0.41, 0.30], sand: 0.08, moss: [0.36, 0.42, 0.17] },
  grass: { tall: 0.98, short: 0.40, low: [0.070, 0.080, 0.025], high: [0.300, 0.270, 0.110], turf: [0.092, 0.142, 0.036] },
  weather: { clear: 5, cloudy: 3, mist: 3, rain: 2, storm: 2 },
  tree(h, t, x, z, r) {
    if (h > 1.1) return t > 6 ? choose(r, [['live_oak', 0.55], ['southern_magnolia', 0.16], ['cabbage_palm', 0.14], ['slash_pine', 0.15]]) : choose(r, [['cabbage_palm', 0.5], ['saw_palmetto', 0.5]]);
    if (t > 7) return choose(r, [['red_maple', 0.6], ['live_oak', 0.4]]);
    return 'coastal_plain_willow';
  },
  plants: [
    ...['live_oak', 'southern_magnolia', 'red_maple', 'slash_pine', 'cabbage_palm', 'coastal_plain_willow', 'saw_palmetto'].map((id) => ({ id })),
    { id: 'muhly_grass', gap: 1.9, size: [0.75, 1.1], at: (x, z, h, n, veg) => (h > 0.15 && veg < 1.2 ? smooth(0.1, 0.45, n(x * 0.03 + 60, z * 0.03, 2)) * 0.7 : 0) },
    { id: 'southern_cattail', gap: 1.8, size: [0.75, 1.1], at: (x, z, h, n, veg) => (h > -0.5 && h < 0.03 && veg < 3 ? smooth(0.05, 0.4, n(x * 0.045 + 31, z * 0.045, 2)) * 0.6 : 0) },
    { id: 'pickerelweed', gap: 1.6, size: [0.8, 1.2], at: (x, z, h, n, veg) => (h > -0.5 && h < -0.03 && veg < 2 ? smooth(-0.1, 0.3, n(x * 0.06 - 14, z * 0.06, 2)) * 0.7 : 0) },
    { id: 'duck_potato', gap: 1.9, size: [0.7, 1.0], at: (x, z, h, n, veg) => (h > -0.35 && h < 0 && veg < 2 ? smooth(0, 0.4, n(x * 0.05 + 70, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'water_hyacinth', gap: 1.0, size: [0.8, 1.2], float: true, at: (x, z, h, n, veg, mat) => (h < -0.25 ? mat * 0.62 : 0) },
    { id: 'white_water_lily', gap: 1.3, size: [0.6, 1.0], float: true, at: (x, z, h, n, veg, mat) => (h < -0.3 && h > -1.7 ? (1 - mat) * smooth(0.15, 0.45, n(x * 0.045 - 50, z * 0.045 + 8, 2)) * 0.6 : 0) },
    { id: 'tickseed', gap: 1.7, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > 0.1 && veg < 1.5 ? smooth(0.12, 0.5, n(x * 0.04 + 22, z * 0.04, 2)) * 0.6 : 0) },
    { id: 'purple_thistle', gap: 3.5, size: [0.9, 1.3], at: (x, z, h, n, veg) => (h > 0.2 && veg < 1 ? 0.10 : 0) },
    { id: 'swamp_milkweed', gap: 2.6, size: [0.8, 1.1], at: (x, z, h, n) => (h > -0.02 && h < 0.35 ? smooth(0, 0.4, n(x * 0.05 - 80, z * 0.05, 2)) * 0.5 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 16, bluegill: 10, florida_bass: 4, florida_gar: 3, everglades_crayfish: 6, eastern_lubber: 3, blue_dasher: 9, palamedes_swallowtail: 4, monarch: 5, gulf_fritillary: 5, big_dipper_firefly: 16, southern_leopard_frog: 6, pig_frog: 3, american_alligator: 3, florida_softshell_turtle: 2, great_blue_heron: 2, great_egret: 3, white_ibis: 5, wood_stork: 2, purple_gallinule: 3, sandhill_crane: 4, eastern_kingbird: 2, bald_eagle: 1, turkey_vulture: 3, white_tailed_deer: 3, american_bison: 6, florida_cracker_horse: 4, marsh_rabbit: 4, raccoon: 2, north_american_river_otter: 2, green_anole: 3, halloween_pennant: 5, eastern_pondhawk: 5, southern_carpenter_bee: 3, lovebug: 6, water_strider: 4, whirligig_beetle: 5, purple_martin: 2, snowy_egret: 2, boat_tailed_grackle: 3, red_winged_blackbird: 3 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'sandhill_crane', way: 'fleet', n: 9, away: [13, 45], pace: 11 },
    { id: 'white_ibis', way: 'fleet', n: 14, away: [13, 45] },
    { id: 'turkey_vulture', way: 'fleet', n: 14, circles: true, away: [30, 75] },
    { id: 'purple_martin', way: 'fleet', n: 12, loose: true, glides: true, away: [8, 30], pace: 7 },
    { id: 'sandhill_crane', way: 'flock', n: 10, apart: 2.6, away: [15, 46] },
    { id: 'white_ibis', way: 'flock', n: 16, of: 2, away: [8, 37] },
    { id: 'great_egret', way: 'flock', n: 6, apart: 2.4, away: [13, 37] },
    { id: 'snowy_egret', way: 'flock', n: 8, away: [8, 31] },
    { id: 'boat_tailed_grackle', way: 'flock', n: 10, away: [7, 22] },
    { id: 'great_egret', way: 'sitters', trees: true, n: 5, away: [11, 40], stay: [15, 60] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 16, tall: 0.9 },
    { id: 'blue_dasher', way: 'bugs', n: 16, over: 'water', darts: true, high: [0.1, 0.8] },
    { id: 'halloween_pennant', way: 'bugs', n: 24, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'eastern_pondhawk', way: 'bugs', n: 16, over: 'grass', darts: true, sits: [3, 10] },
    { id: 'monarch', way: 'bugs', n: 10, over: 'flowers', flutters: 0.7 },
    { id: 'gulf_fritillary', way: 'bugs', n: 16, over: 'flowers', flutters: 0.9 },
    { id: 'southern_carpenter_bee', way: 'bugs', n: 10, over: 'flowers', high: [0.3, 1.3] },
    { id: 'lovebug', way: 'bugs', n: 52, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 78, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 16 },
    { id: 'whirligig_beetle', way: 'skaters', n: 24, whirls: true, group: 12 },
    { id: 'eastern_mosquitofish', way: 'school', n: 34, of: 3, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
    { id: 'bluegill', way: 'school', n: 14, of: 2, apart: 2.2, hang: [0.2, 0.7] },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['sandhill_crane', 'red_winged_blackbird', 'purple_gallinule', 'florida_cracker_horse', 'bald_eagle'], night: ['southern_cricket_frog', 'southern_leopard_frog', 'pig_frog', 'barred_owl'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['A prairie that came back', 'Paynes Prairie was drained for cattle. Since it became a state preserve in 1971, dikes and ditches have been opened and the water spreads again. With the water came the cranes, the frogs and the alligators.', null],
};
