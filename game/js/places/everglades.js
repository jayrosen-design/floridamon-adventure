// Royal Palm in the Everglades: sloughs, cypress domes and hardwood hammocks.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'everglades',
  name: 'Everglades',
  site: 'Royal Palm and the Anhinga Trail, Everglades National Park',
  line: 'A slow river of grass',
  at: [25.383, -80.607],
  animals: ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter', 'florida_panther', 'common_green_darner', 'marsh_rabbit'],
  start: { american_alligator: [-55, 111], great_blue_heron: [-41, 13], pig_frog: [-39, 33], palamedes_swallowtail: [-48, 14], north_american_river_otter: [-49, 100], florida_panther: [-229, 113], common_green_darner: [-41, 13], marsh_rabbit: [-60, 100] },
  notes: 'Raccoons and marsh rabbits are now rare in this park, and scientists put that down to the Burmese python. The game shows more of them than you would meet.',
  seed: 11,
  north: 0,
  city: [0.72, -0.69], // towards Homestead and Miami
  events: ['helper'],
  post: [-8, 115], // on the old road, where teams look for pythons
  water: { deep: [0.030, 0.040, 0.018], absorb: [0.62, 0.50, 0.86], clear: 3, waves: 0, scum: 1 },
  ground: { dry: [0.62, 0.62, 0.50], sand: 0, moss: [0.36, 0.43, 0.17] },
  grass: { tall: 1.35, short: 0.34, low: [0.050, 0.064, 0.022], high: [0.185, 0.215, 0.088], turf: [0.110, 0.155, 0.046] },
  weather: { clear: 4, cloudy: 3, mist: 2, rain: 2, storm: 2 },
  /** Which tree stands here: h ground, t height of the tree, r a random number. */
  tree(h, t, x, z, r) {
    if (h > 0.42) return t > 7 ? choose(r, [['gumbo_limbo', 0.38], ['live_oak', 0.24], ['strangler_fig', 0.16], ['cabbage_palm', 0.22]]) : choose(r, [['cabbage_palm', 0.4], ['gumbo_limbo', 0.45], ['saw_palmetto', 0.15]]);
    if (t > 7.5) return 'bald_cypress';
    return choose(r, [['pond_apple', 0.46], ['coastal_plain_willow', 0.46], ['red_mangrove', 0.08]]);
  },
  plants: [
    // the thicket between the tree tops that the survey picked out
    { id: 'pond_apple', gap: 4.6, size: [0.5, 0.85], at: (x, z, h, n, veg) => (h < 0.3 && veg > 2.4 ? 0.4 : 0) },
    { id: 'coastal_plain_willow', gap: 3.3, size: [0.42, 0.72], at: (x, z, h, n, veg) => (h < 0.3 && veg > 1.7 ? 0.42 : 0) },
    ...['bald_cypress', 'gumbo_limbo', 'live_oak', 'strangler_fig', 'cabbage_palm', 'red_mangrove', 'saw_palmetto'].map((id) => ({ id })),
    { id: 'giant_leather_fern', gap: 3.2, size: [0.5, 0.95], at: (x, z, h, n, veg) => (h > -0.06 && veg > 2.5 ? 0.30 : 0) },
    { id: 'southern_cattail', gap: 1.8, size: [0.75, 1.1], at: (x, z, h, n, veg) => (h > -0.5 && h < 0.0 && veg > 1 && veg < 3 ? smooth(0.05, 0.4, n(x * 0.045 + 31, z * 0.045, 2)) * 0.6 : 0) },
    { id: 'pickerelweed', gap: 1.4, size: [0.8, 1.25], at: (x, z, h, n, veg) => (h > -0.5 && h < -0.06 && veg < 1.6 ? 0.03 + smooth(0.0, 0.35, n(x * 0.06 - 14, z * 0.06, 2)) * 0.6 : 0) },
    { id: 'duck_potato', gap: 1.7, size: [0.7, 1.0], at: (x, z, h, n, veg) => (h > -0.35 && h < -0.03 && veg < 1.4 ? smooth(0.0, 0.4, n(x * 0.05 + 70, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'white_water_lily', gap: 1.15, size: [0.6, 1.0], float: true, at: (x, z, h, n, veg, mat) => (h < -0.35 ? 0.05 + mat * 0.75 * smooth(-0.3, 0.3, n(x * 0.045 - 50, z * 0.045 + 8, 2)) : 0) },
    { id: 'tickseed', gap: 2.2, size: [0.7, 1.05], at: (x, z, h, n, veg) => (h > 0.04 && h < 0.9 && veg < 1 ? smooth(0.1, 0.5, n(x * 0.05 + 22, z * 0.05, 2)) * 0.4 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 24, bluegill: 12, florida_bass: 4, florida_gar: 4, everglades_crayfish: 9, florida_apple_snail: 5, blue_dasher: 11, eastern_lubber: 8, palamedes_swallowtail: 4, zebra_longwing: 6, big_dipper_firefly: 16, pig_frog: 6, american_alligator: 3, florida_softshell_turtle: 2, florida_cottonmouth: 2, great_blue_heron: 2, great_egret: 4, white_ibis: 5, roseate_spoonbill: 3, wood_stork: 2, anhinga: 2, purple_gallinule: 3, eastern_kingbird: 2, swallow_tailed_kite: 2, turkey_vulture: 2, bald_eagle: 1, white_tailed_deer: 3, florida_panther: 1, marsh_rabbit: 3, raccoon: 2, north_american_river_otter: 2, halloween_pennant: 5, eastern_pondhawk: 5, lovebug: 6, water_strider: 4, whirligig_beetle: 5, purple_martin: 2, snowy_egret: 2, boat_tailed_grackle: 2, red_winged_blackbird: 3 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    // the sky
    { id: 'white_ibis', way: 'fleet', n: 15, of: 2, away: [13, 45] },
    { id: 'great_egret', way: 'fleet', n: 5, loose: true, away: [8, 30], pace: 8 },
    { id: 'turkey_vulture', way: 'fleet', n: 8, circles: true, away: [30, 75] },
    { id: 'purple_martin', way: 'fleet', n: 9, loose: true, glides: true, away: [8, 30], pace: 7 },
    // the marsh
    { id: 'white_ibis', way: 'flock', n: 16, of: 2, away: [8, 34] },
    { id: 'great_egret', way: 'flock', n: 7, apart: 2.4, away: [13, 37] },
    { id: 'snowy_egret', way: 'flock', n: 9, away: [8, 31] },
    { id: 'wood_stork', way: 'flock', n: 6, away: [18, 43] },
    { id: 'boat_tailed_grackle', way: 'flock', n: 8, away: [7, 22] },
    { id: 'great_egret', way: 'sitters', trees: true, n: 7, away: [10, 37], stay: [15, 60] },
    { id: 'anhinga', way: 'sitters', trees: true, n: 4, away: [7, 28], stay: [15, 60] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 14, tall: 1.1 },
    // insects
    { id: 'blue_dasher', way: 'bugs', n: 20, over: 'water', darts: true, high: [0.1, 0.8] },
    { id: 'halloween_pennant', way: 'bugs', n: 20, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'eastern_pondhawk', way: 'bugs', n: 16, over: 'grass', darts: true, sits: [3, 10] },
    { id: 'zebra_longwing', way: 'bugs', n: 14, over: 'flowers', flutters: 0.9 },
    { id: 'lovebug', way: 'bugs', n: 44, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 78, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 16 },
    { id: 'whirligig_beetle', way: 'skaters', n: 24, whirls: true, group: 12 },
    // under water
    { id: 'eastern_mosquitofish', way: 'school', n: 34, of: 4, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
    { id: 'bluegill', way: 'school', n: 14, of: 2, apart: 2.2, hang: [0.2, 0.7] },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['red_winged_blackbird', 'anhinga', 'purple_gallinule', 'great_egret', 'white_ibis', 'osprey'], night: ['pig_frog', 'southern_cricket_frog', 'southern_leopard_frog', 'barred_owl', 'limpkin'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Why the Everglades need water', 'About half of the old Everglades has been drained for farms and towns. Water that once crept south for months now runs through canals. Every animal you met depends on that slow flow, and Florida is working to bring it back.', null],
};
