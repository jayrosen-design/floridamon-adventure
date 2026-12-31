// Corkscrew Swamp: the largest stand of ancient bald cypress that was never cut.
import { smooth } from '../util.js';
import { choose } from './trees.js';

/** Where the giants stand: the belt round the lettuce lakes, between the marsh in the west and the slim pond cypresses in the east. */
const ancient = (x, z) => x < -8 - Math.max(0, z + 6) * 0.45;
/** The dry rim: pines and palms in the east and southeast. */
const rim = (x, z) => x > 134 - Math.min(0, z + 46) * 0.45 || z > 205 - x * 0.95;
/** The marsh in the west, once open and now grown over with willow. */
const marsh = (x, z) => x < -178 - z * 0.33 && z < 92;

export default {
  id: 'cypress',
  name: 'Corkscrew Swamp',
  site: 'Audubon Corkscrew Swamp Sanctuary, near Naples',
  line: 'Giants of the forest, 500 years old',
  at: [26.375, -81.608],
  animals: ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter', 'florida_panther', 'common_green_darner', 'marsh_rabbit'],
  start: { american_alligator: [-65, -49], great_blue_heron: [-68, -128], pig_frog: [-80, -170], palamedes_swallowtail: [128, 100], north_american_river_otter: [-74, -112], florida_panther: [185, -61], common_green_darner: [-75, -145], marsh_rabbit: [210, -70] },
  seed: 37,
  boardwalk: true, // its paths stand on posts everywhere
  north: 0,
  city: [-0.71, 0.71], // towards Bonita Springs and Naples
  // water the colour of tea, dyed by leaves; clear: how far one sees sideways under it (m)
  water: { deep: [0.020, 0.013, 0.005], absorb: [0.55, 1.0, 1.9], waves: 0, scum: 0.32, clear: 1.6 },
  wind: 0.3, // the giants keep it off the water
  ground: { dry: [0.40, 0.33, 0.24], sand: 0, moss: [0.30, 0.36, 0.15], litter: 'sprays', strewn: 0.1 },
  grass: { tall: 1.05, short: 0.34, low: [0.052, 0.066, 0.022], high: [0.200, 0.215, 0.085], turf: [0.105, 0.135, 0.044] },
  weather: { clear: 3, cloudy: 3, mist: 3, rain: 2, storm: 3 },
  // prescribed fire keeps pines and prairie open; biologists fly and walk to count the storks and look after the marsh
  events: ['fire', 'helper'],
  post: [204, -19],
  /** Which tree stands here: h ground, t height of the tree, r a random number. */
  tree(h, t, x, z, r) {
    if (rim(x, z)) {
      if (h < 0.02) return t > 7 ? choose(r, [['red_maple', 0.55], ['pond_cypress', 0.25], ['cabbage_palm', 0.2]]) : 'coastal_plain_willow';
      return t > 7 ? choose(r, [['slash_pine', 0.62], ['cabbage_palm', 0.20], ['live_oak', 0.18]]) : choose(r, [['saw_palmetto', 0.45], ['cabbage_palm', 0.4], ['live_oak', 0.15]]);
    }
    if (t > 17) return ancient(x, z) || t > 28 ? 'old_cypress' : 'pond_cypress';
    if (marsh(x, z)) return t > 9 ? 'bald_cypress' : 'coastal_plain_willow';
    if (t > 11) return ancient(x, z) ? 'bald_cypress' : 'pond_cypress';
    return h > 0.03 ? choose(r, [['strangler_fig', 0.3], ['cabbage_palm', 0.25], ['red_maple', 0.45]]) : choose(r, [['pond_apple', 0.5], ['red_maple', 0.35], ['coastal_plain_willow', 0.15]]);
  },
  plants: [
    { id: 'old_cypress' },
    // the survey sees the tops, but not every pole in a stand as thick as this
    { id: 'pond_cypress', gap: 4.2, size: [0.62, 1.0], at: (x, z, h, n, veg) => (veg > 13 && !ancient(x, z) && !rim(x, z) ? 0.62 : 0) },
    { id: 'bald_cypress' },
    // what grows in the shade of the giants
    { id: 'red_maple', gap: 6.5, size: [0.28, 0.6], at: (x, z, h, n, veg) => (veg > 4 && h > -0.25 && ancient(x, z) && !marsh(x, z) ? 0.22 : 0) },
    { id: 'pond_apple', gap: 4.6, size: [0.5, 0.95], at: (x, z, h, n, veg) => (veg > 2 && veg < 12 && h < 0.02 && h > -0.7 && ancient(x, z) && !marsh(x, z) ? 0.32 : 0) },
    { id: 'coastal_plain_willow', gap: 3.4, size: [0.42, 0.78], at: (x, z, h, n, veg) => (marsh(x, z) && veg > 1.7 ? 0.42 : 0) },
    { id: 'strangler_fig', gap: 11, size: [0.45, 0.9], at: (x, z, h, n, veg) => (veg > 8 && ancient(x, z) ? 0.2 : 0) },
    ...['slash_pine', 'cabbage_palm', 'live_oak'].map((id) => ({ id })),
    { id: 'saw_palmetto', gap: 2.6, size: [0.7, 1.15], at: (x, z, h, n, veg) => (rim(x, z) && h > 0.14 && veg > 0.6 ? 0.34 : 0) },
    { id: 'beautyberry', gap: 3.2, size: [0.7, 1.1], at: (x, z, h, n, veg) => (rim(x, z) && h > 0.1 && veg > 3 ? 0.22 : 0) },
    { id: 'cypress_knees', gap: 2.5, size: [0.6, 1.5], stiff: true, at: (x, z, h, n, veg) => (h > -0.5 && h < 0.12 && veg > 9 && !rim(x, z) && !marsh(x, z) ? 0.10 + (ancient(x, z) ? 0.5 : 0.34) * smooth(-0.35, 0.25, n(x * 0.07 + 9, z * 0.07, 2)) : 0) },
    { id: 'giant_leather_fern', gap: 2.4, size: [0.32, 0.72], at: (x, z, h, n, veg) => (h > -0.08 && h < 0.3 && veg > 3 && !marsh(x, z) ? 0.14 + 0.45 * smooth(-0.25, 0.25, n(x * 0.05 + 40, z * 0.05, 2)) : 0) },
    { id: 'fire_flag', gap: 1.5, size: [0.65, 1.1], at: (x, z, h, n, veg) => (h > -0.75 && h < -0.03 && veg < 5 && x < 40 ? smooth(0.0, 0.35, n(x * 0.05 + 81, z * 0.05, 2)) * 0.6 : 0) },
    { id: 'sawgrass', gap: 1.7, size: [0.55, 0.9], at: (x, z, h, n, veg) => (h > -0.45 && h < 0.08 && veg < 3 && (x > 60 || marsh(x, z)) ? smooth(0, 0.4, n(x * 0.04 + 31, z * 0.04, 2)) * 0.6 : 0) },
    { id: 'pickerelweed', gap: 1.4, size: [0.8, 1.2], at: (x, z, h, n, veg) => (h > -0.5 && h < -0.03 && veg < 2.4 ? smooth(0.05, 0.4, n(x * 0.06 - 14, z * 0.06, 2)) * 0.55 : 0) },
    { id: 'water_lettuce', gap: 0.8, size: [0.9, 1.3], float: true, reach: 1.7, tint: [0.74, 0.9, 0.72], at: (x, z, h, n, veg, mat) => (h < -0.12 ? mat * smooth(-0.3, -0.05, n(x * 0.06 - 50, z * 0.06 + 8, 2)) : 0) },
    { id: 'muhly_grass', gap: 1.8, size: [0.7, 1.05], at: (x, z, h, n, veg) => (h > 0.02 && veg < 1.3 && x > 60 ? smooth(-0.1, 0.4, n(x * 0.03 + 60, z * 0.03, 2)) * 0.6 : 0) },
    { id: 'tickseed', gap: 1.8, size: [0.75, 1.05], at: (x, z, h, n, veg) => (h > 0.0 && veg < 1.5 && x > 60 ? smooth(0.05, 0.45, n(x * 0.04 + 22, z * 0.04, 2)) * 0.5 : 0) },
    { id: 'swamp_milkweed', gap: 2.4, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > -0.12 && h < 0.2 && veg < 2 && x > 40 ? smooth(0, 0.4, n(x * 0.05 - 80, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'cardinal_airplant', tint: [0.46, 0.54, 0.78], size: [0.8, 1.5], stiff: true, on: { old_cypress: 2.6, bald_cypress: 1.2, pond_cypress: 0.22 }, high: [1.4, 6.5], grip: [1.24, 0] },
    { id: 'ghost_orchid', size: [1, 1.3], stiff: true, on: { old_cypress: 0.10 }, high: [1.7, 4], grip: [1.33, 0.05] },
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 24, bluegill: 10, florida_bass: 3, florida_gar: 4, everglades_crayfish: 10, florida_apple_snail: 4, blue_dasher: 9, eastern_lubber: 7, palamedes_swallowtail: 4, zebra_longwing: 5, big_dipper_firefly: 16, pig_frog: 4, southern_leopard_frog: 5, green_anole: 4, american_alligator: 4, florida_softshell_turtle: 2, florida_cottonmouth: 2, great_blue_heron: 1, great_egret: 4, white_ibis: 5, wood_stork: 4, anhinga: 2, purple_gallinule: 2, swallow_tailed_kite: 2, turkey_vulture: 1, white_tailed_deer: 3, florida_panther: 1, marsh_rabbit: 3, raccoon: 2, north_american_river_otter: 2, common_green_darner: 4, barred_owl: 2, red_shouldered_hawk: 1, pileated_woodpecker: 2, american_green_treefrog: 6, florida_black_bear: 1, florida_box_turtle: 1, six_spotted_fishing_spider: 3, eastern_pondhawk: 5, lovebug: 6, water_strider: 4, whirligig_beetle: 5, snowy_egret: 2, boat_tailed_grackle: 1, red_winged_blackbird: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'wood_stork', way: 'fleet', n: 9, circles: true, wide: 20, away: [30, 75] },
    { id: 'white_ibis', way: 'fleet', n: 13, away: [13, 45] },
    { id: 'great_egret', way: 'fleet', n: 4, loose: true, away: [8, 30], pace: 7 },
    { id: 'white_ibis', way: 'flock', n: 16, of: 2, away: [7, 25] },
    { id: 'wood_stork', way: 'flock', n: 7, away: [10, 31] },
    { id: 'great_egret', way: 'flock', n: 6, apart: 2.4, away: [8, 28] },
    { id: 'snowy_egret', way: 'flock', n: 8, away: [7, 25] },
    { id: 'boat_tailed_grackle', way: 'flock', n: 7, away: [7, 19] },
    { id: 'great_egret', way: 'sitters', trees: true, n: 6, away: [10, 34], stay: [15, 60] },
    { id: 'white_ibis', way: 'sitters', trees: true, n: 10, away: [8, 34], stay: [15, 60] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 8, tall: 0.8 },
    { id: 'eastern_pondhawk', way: 'bugs', n: 28, over: 'grass', darts: true, sits: [3, 10] },
    { id: 'blue_dasher', way: 'bugs', n: 20, over: 'water', darts: true, high: [0.1, 0.8] },
    { id: 'zebra_longwing', way: 'bugs', n: 16, over: 'grass', flutters: 0.9, high: [0.4, 1.8] },
    { id: 'palamedes_swallowtail', way: 'bugs', n: 12, over: 'flowers', flutters: 0.7 },
    { id: 'lovebug', way: 'bugs', n: 34, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 84, over: 'grass', high: [0.1, 1.8], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 22 },
    { id: 'whirligig_beetle', way: 'skaters', n: 30, whirls: true, group: 15 },
    { id: 'eastern_mosquitofish', way: 'school', n: 36, of: 4, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
    { id: 'bluegill', way: 'school', n: 12, of: 2, apart: 2.2, hang: [0.2, 0.7] },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['anhinga', 'purple_gallinule', 'great_egret', 'white_ibis', 'barred_owl'], night: ['barred_owl', 'pig_frog', 'southern_cricket_frog', 'southern_leopard_frog', 'limpkin'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Storks and drying pools', 'Wood storks feel for fish with an open bill. That works only when the dry season shrinks the pools and crowds the fish. Canals downstream now drain too much water, so the pools are gone too soon. In most recent years no stork has nested here at all.', 'wood_stork'],
};
