// Playalinda Beach at Cape Canaveral: ocean, dunes and the salt marsh behind them.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'canaveral',
  name: 'Cape Canaveral',
  site: 'Playalinda Beach, Canaveral National Seashore',
  line: 'Wild shore beside the rockets',
  at: [28.690, -80.658],
  animals: ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter', 'bottlenose_dolphin', 'loggerhead_sea_turtle', 'florida_manatee', 'osprey', 'gopher_tortoise', 'eastern_indigo_snake'],
  start: { american_alligator: [-127, 163], great_blue_heron: [64, 20], pig_frog: [-127, 161], palamedes_swallowtail: [46, -40], north_american_river_otter: [-127, 158], bottlenose_dolphin: [170, 20], loggerhead_sea_turtle: [154, -30], florida_manatee: [-205, -60], osprey: [-80, -12], gopher_tortoise: [24.1, -11.2], eastern_indigo_snake: [16.0, 78.7] },
  night: 'Moonlight on the surf, frogs in the marsh',
  notes: 'NOAA measured the sea floor here. Alligators, frogs and pond fish use the lagoon shore in the game. In truth that water is salty, and they live in the fresh marshes near it.', // what is special about the model of this place, for the page "How real is it?"
  seed: 37,
  yaw: 2.6, // which way an animal looks at first
  boats: true, // motor boats on the open water
  launch: true, // rockets rise from pad 39B
  events: ['road', 'helper', 'skiff'],
  road: [[10, -256], [6, -196], [0, -126], [-9, -56], [-16, 14], [-21, 84], [-22, 164], [-22, 255]], // Playalinda Beach Road, behind the dune
  gate: 20, // the park closes in the evening
  post: [57, -14], // a marked turtle nest on the upper beach
  lane: [[-250, 40], [-206, 66], [-176, 30], [-158, -30], [-150, -110], [-168, -180], [-190, -250]], // through the lagoon
  traps: [[-148, 60], [-139, 40], [-132, 18]], // floats of crab traps
  north: -0.612, // the map is turned by 35 degrees so that the beach runs straight
  city: [-0.96, 0.28], // towards Titusville
  shore: 240, // east of this the sea floor stays the same for ever
  dune: 20, // the marsh and lagoon lie west of this line, the ocean beach east of it
  marsh: ['eastern_mosquitofish', 'bluegill', 'southern_leopard_frog', 'pig_frog', 'american_alligator', 'north_american_river_otter', 'roseate_spoonbill', 'sand_fiddler_crab'],
  beach: ['atlantic_ghost_crab', 'sanderling', 'loggerhead_sea_turtle', 'spotted_eagle_ray', 'spotted_seatrout', 'bull_shark', 'blue_crab', 'moon_jelly'],
  water: { deep: [0.020, 0.075, 0.075], absorb: [0.52, 0.20, 0.17], clear: 6, waves: 1, scum: 0 },
  ground: { dry: [1.0, 0.93, 0.76], sand: 1, moss: [0.40, 0.44, 0.22] },
  grass: { tall: 0.80, short: 0.30, low: [0.070, 0.085, 0.030], high: [0.290, 0.280, 0.130], turf: [0.130, 0.155, 0.065] },
  weather: { clear: 6, cloudy: 3, mist: 1, rain: 2, storm: 2 },
  tree(h, t, x, z, r) {
    if (h < 0.35 && x < 0) return 'red_mangrove';
    if (t > 4.2) return choose(r, [['cabbage_palm', 0.6], ['sea_grape', 0.4]]);
    return x > 6 ? choose(r, [['sea_grape', 0.5], ['saw_palmetto', 0.5]]) : choose(r, [['myrtle_oak', 0.4], ['cabbage_palm', 0.2], ['sea_grape', 0.2], ['saw_palmetto', 0.2]]);
  },
  plants: [
    ...['red_mangrove', 'cabbage_palm', 'sea_grape', 'myrtle_oak'].map((id) => ({ id })),
    { id: 'saw_palmetto', gap: 2.8, size: [0.6, 1.05], at: (x, z, h, n, veg) => (h > 0.4 && x < 50 && veg > 0.5 && veg < 2.4 ? 0.45 : 0) },
    { id: 'sea_oats', gap: 1.3, size: [0.75, 1.1], at: (x, z, h, n) => (h > 1.4 && x > 8 && x < 66 ? 0.22 + smooth(-0.2, 0.3, n(x * 0.06, z * 0.06, 2)) * 0.55 : 0) },
    { id: 'railroad_vine', gap: 2.6, size: [0.8, 1.3], at: (x, z, h, n) => (h > 1.0 && x > 40 && x < 68 ? 0.2 + 0.5 * smooth(-0.1, 0.3, n(x * 0.05 + 50, z * 0.05, 2)) : 0) },
    { id: 'beach_sunflower', gap: 2.4, size: [0.8, 1.3], at: (x, z, h, n) => (h > 0.9 && x > 4 && x < 60 ? smooth(-0.1, 0.35, n(x * 0.06 + 19, z * 0.06, 2)) * 0.6 : 0) },
    { id: 'prickly_pear', gap: 3.4, size: [0.9, 1.4], at: (x, z, h) => (h > 0.8 && x > -20 && x < 55 ? 0.2 : 0) },
    { id: 'smooth_cordgrass', gap: 1.2, size: [0.7, 1.1], at: (x, z, h) => (h > -0.34 && h < 0.10 && x < 0 ? 0.55 : 0) },
    { id: 'manatee_grass', gap: 1.1, reach: 1.7, size: [0.75, 1.25], at: (x, z, h, n) => (h < -0.75 && x < 0 ? smooth(-0.14, 0.12, n(x * 0.035 + 70, z * 0.035, 3)) * 0.85 : 0) }, // the seagrass of Mosquito Lagoon, which came back sooner than in the lagoons next to it
    { id: 'gopher_burrow', gap: 25, size: [0.85, 1.05], stiff: true, at: (x, z, h, n, veg) => (h > 1.4 && x > -30 && x < 48 && veg < 1.5 ? 0.6 : 0) }, // NASA: many live along the dunes here
  ],
  /** How many of each live round the player. */
  fauna: { striped_mullet: 12, pinfish: 8, bay_anchovy: 12, spotted_seatrout: 8, eastern_mosquitofish: 14, bluegill: 5, spotted_eagle_ray: 1, bull_shark: 1, bottlenose_dolphin: 3, florida_manatee: 2, loggerhead_sea_turtle: 1, blue_crab: 5, moon_jelly: 4, atlantic_ghost_crab: 6, sand_fiddler_crab: 12, common_green_darner: 6, palamedes_swallowtail: 3, gulf_fritillary: 4, eastern_lubber: 2, green_anole: 4, big_dipper_firefly: 8, southern_leopard_frog: 6, pig_frog: 3, american_alligator: 2, great_blue_heron: 1, great_egret: 1, roseate_spoonbill: 2, brown_pelican: 2, laughing_gull: 3, sanderling: 4, eastern_kingbird: 2, osprey: 1, turkey_vulture: 2, gopher_tortoise: 2, raccoon: 1, north_american_river_otter: 2, marsh_rabbit: 2, halloween_pennant: 4, monarch: 1, southern_carpenter_bee: 1, lovebug: 3, white_ibis: 2, boat_tailed_grackle: 1, snowy_egret: 1, red_winged_blackbird: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    // pelicans in a line over the surf
    { id: 'brown_pelican', way: 'fleet', n: 6, line: true, glides: true, away: [10, 38], pace: 9, every: [60, 150] },
    { id: 'laughing_gull', way: 'fleet', n: 3, loose: true, glides: true, away: [8, 30], pace: 6, every: [60, 150] },
    { id: 'white_ibis', way: 'fleet', n: 7, away: [13, 45], every: [90, 240] },
    { id: 'turkey_vulture', way: 'fleet', n: 3, circles: true, away: [30, 75], every: [30, 90] },
    { id: 'laughing_gull', way: 'flock', n: 9, apart: 1.1, away: [7, 31], shy: 0.7 },
    { id: 'sanderling', way: 'flock', n: 8, apart: 0.7, away: [7, 25], ground: [0.0, 0.3] },
    { id: 'boat_tailed_grackle', way: 'flock', n: 4, away: [7, 22], ground: [0.2, 2], every: [60, 150] },
    { id: 'snowy_egret', way: 'flock', n: 2, away: [8, 31], every: [60, 150] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 3, tall: 0.9 },
    { id: 'halloween_pennant', way: 'bugs', n: 8, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'common_green_darner', way: 'bugs', n: 5, over: 'grass', darts: true, high: [0.5, 1.9], roam: 5 },
    { id: 'gulf_fritillary', way: 'bugs', n: 6, over: 'flowers', flutters: 0.9 },
    { id: 'monarch', way: 'bugs', n: 2, over: 'flowers', flutters: 0.7 },
    { id: 'lovebug', way: 'bugs', n: 10, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 26, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'sand_fiddler_crab', way: 'crabs', n: 60 },
    { id: 'striped_mullet', way: 'school', n: 24, of: 2, apart: 1.8, hang: [0.15, 0.9] },
    { id: 'pinfish', way: 'school', n: 16, of: 2, apart: 2.2, hover: [0.2, 0.8] },
    { id: 'bay_anchovy', way: 'school', n: 160, apart: 2.1, hang: [0.15, 1] },
    { id: 'spotted_seatrout', way: 'school', n: 3, apart: 2.4, hover: [0.2, 0.9] },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['laughing_gull', 'osprey', 'sanderling', 'laughing_gull', 'great_egret'], night: ['southern_leopard_frog', 'chuck_wills_widow', 'southern_cricket_frog'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Wild because it was left alone', 'The shore next to the launch pads stayed free of hotels, so sea turtles still find a dark beach. Bright lights on other beaches lead hatchlings away from the sea.', null],
};
