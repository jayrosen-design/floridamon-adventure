// The three worlds. The land itself comes from surveys of the real places (data/places, made by tools/survey); here stand the colours, the weather and which plant grows where. x runs east, z runs south, the water lies at height 0.
import { smooth } from './util.js';

/** How tall each tree model is (m), so that a tree in the world gets the height that was measured there. */
export const TALL = { bald_cypress: 20.9, cabbage_palm: 10.6, gumbo_limbo: 10.5, live_oak: 12.8, red_mangrove: 5.7, sea_grape: 3.95, slash_pine: 26.4, myrtle_oak: 2.8, saw_palmetto: 1.6, pond_apple: 5.2, coastal_plain_willow: 5.2, strangler_fig: 12.7, southern_magnolia: 14.8, red_maple: 16.1 };
const choose = (r, list) => { let k = r; return (list.find(([, share]) => { k -= share; return k <= 0; }) ?? list[0])[0]; };

const everglades = {
  id: 'everglades',
  name: 'Everglades',
  site: 'Royal Palm and the Anhinga Trail, Everglades National Park',
  line: 'A slow river of grass',
  at: [25.383, -80.607],
  animals: ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter'],
  start: { american_alligator: [-55, 111], great_blue_heron: [-41, 13], pig_frog: [-39, 33], palamedes_swallowtail: [-48, 14], north_american_river_otter: [-49, 100] },
  seed: 11,
  north: 0,
  city: [0.72, -0.69], // towards Homestead and Miami
  water: { deep: [0.030, 0.040, 0.018], absorb: [0.62, 0.50, 0.86], waves: 0, scum: 1 },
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
};

const paynes = {
  id: 'paynes',
  name: 'Paynes Prairie',
  site: 'Alachua Sink and the La Chua Trail, Paynes Prairie Preserve State Park',
  line: 'Wild horses and bison in a sea of grass',
  at: [29.604, -82.302],
  animals: everglades.animals,
  start: { american_alligator: [59, -23], great_blue_heron: [61, -25], pig_frog: [57, -11], palamedes_swallowtail: [-144, 140], north_american_river_otter: [59, -20] },
  seed: 23,
  north: 0,
  city: [-0.25, -0.97], // towards Gainesville
  water: { deep: [0.034, 0.046, 0.026], absorb: [0.66, 0.50, 0.78], waves: 0, scum: 0.8 },
  ground: { dry: [0.74, 0.70, 0.56], sand: 0.45, moss: [0.36, 0.42, 0.17] },
  grass: { tall: 0.98, short: 0.40, low: [0.070, 0.080, 0.025], high: [0.300, 0.270, 0.110], turf: [0.120, 0.150, 0.050] },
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
};

const canaveral = {
  id: 'canaveral',
  name: 'Cape Canaveral',
  site: 'Playalinda Beach, Canaveral National Seashore',
  line: 'Wild shore beside the rockets',
  at: [28.690, -80.658],
  animals: [...everglades.animals, 'bottlenose_dolphin'],
  start: { american_alligator: [-127, 163], great_blue_heron: [64, 20], pig_frog: [-127, 161], palamedes_swallowtail: [46, -40], north_american_river_otter: [-127, 158], bottlenose_dolphin: [170, 20] },
  seed: 37,
  north: -0.612, // the map is turned by 35 degrees so that the beach runs straight
  city: [-0.96, 0.28], // towards Titusville
  shore: 240, // east of this the sea floor stays the same for ever
  dune: 20, // the marsh and lagoon lie west of this line, the ocean beach east of it
  marsh: ['eastern_mosquitofish', 'bluegill', 'southern_leopard_frog', 'pig_frog', 'american_alligator', 'north_american_river_otter', 'roseate_spoonbill', 'sand_fiddler_crab'],
  beach: ['atlantic_ghost_crab', 'sanderling', 'loggerhead_sea_turtle', 'spotted_eagle_ray', 'spotted_seatrout', 'bull_shark'],
  water: { deep: [0.020, 0.075, 0.075], absorb: [0.52, 0.20, 0.17], waves: 1, scum: 0 },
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
  ],
};

export const PLACES = { everglades, paynes, canaveral };
export default PLACES;
