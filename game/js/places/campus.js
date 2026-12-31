// Lake Alice: a lake with alligators in the middle of a university town, and the houses that people built for up to half a million bats.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'campus',
  name: 'Lake Alice',
  site: 'Lake Alice and the bat houses, University of Florida, Gainesville',
  line: 'Where a town built houses for bats',
  at: [29.643, -82.362],
  animals: ['american_alligator', 'great_blue_heron', 'osprey', 'palamedes_swallowtail', 'common_green_darner', 'north_american_river_otter', 'mexican_free_tailed_bat'],
  start: { american_alligator: [-128, -34], great_blue_heron: [-92, -34], osprey: [-104, -44], palamedes_swallowtail: [-120, -62], common_green_darner: [-92, -34], north_american_river_otter: [-160, -44], mexican_free_tailed_bat: [-153.6, -137.4] },
  notes: 'Water hyacinths from South America once covered this lake. The barns for the bats stand on tall posts and are open below. The first bat house, put up in 1991, was taken down in 2022. In the fall of 2024 far fewer bats were found here, and nobody is sure why.',
  seed: 91,
  north: 0,
  city: [0.95, -0.31], // the town lies all round, brightest towards its middle
  water: { deep: [0.052, 0.056, 0.018], absorb: [1.7, 1.35, 2.6], clear: 1.1, waves: 0, scum: 0.55 },
  ground: { dry: [0.50, 0.46, 0.37], sand: 0.05, moss: [0.36, 0.43, 0.17] },
  grass: { tall: 0.9, short: 0.09, low: [0.060, 0.084, 0.024], high: [0.210, 0.250, 0.090], turf: [0.105, 0.175, 0.040] },
  weather: { clear: 6, cloudy: 3, mist: 2, rain: 2, storm: 2 },
  events: ['bats', 'road', 'helper'],
  road: [[-256, 26], [-248, 12.8], [-239.9, 0.5], [-227.2, -15.1], [-209.1, -33.8], [-194.6, -45.9], [-181.7, -55.1], [-156.6, -72.1], [-138.2, -84.7], [-107.3, -105.5], [-53.6, -143.1], [-6.8, -174.9], [14.5, -188.4], [39.9, -201.5], [60.7, -209.2], [87.9, -214.6], [125.3, -215.4], [187.2, -213.9], [256, -213]], // Museum Road
  street: { half: 4.2, fast: 9, solid: true, lamps: 38, say: 'A street right next to wild animals. Cars may drive only 20 miles an hour here. A slow driver can stop for a turtle.' },
  // the two bat houses that stand today: the new one of 2017 in the west, and the barn of 2010. Height of the lowest boards, eaves, bend of the roof and ridge above the ground
  houses: [
    { x: -166.7, z: -146.4, w: 5.7, d: 5.7, floor: 4.6, eaves: 5.7, knee: 8.85, inset: 1.5, ridge: 9.3, vents: true },
    { x: -153.6, z: -137.4, w: 6, d: 7, floor: 4.8, eaves: 6.2, knee: 8.7, inset: 1.5, ridge: 9.05, band: true },
  ],
  ways: [
    [[-168, 10, -128], [-182, 16, -110], [-212, 24, -98], [-262, 32, -92], [-330, 38, -96], [-420, 44, -110], [-540, 48, -130]],
    [[-152, 10, -122], [-146, 15, -100], [-140, 20, -72], [-142, 25, -36], [-158, 30, 10], [-190, 35, 70], [-240, 40, 150], [-300, 44, 240]],
  ],
  pen: [[[-172, -152.5], [-159.2, -153.2], [-158.5, -143.7], [-171.4, -142.7], [-172, -152.5]], [[-158.5, -143.7], [-136.1, -144.6], [-135.4, -134.4], [-157.8, -133.5], [-158.5, -143.7]]],
  fence: [[-215, -50], [-186, -71], [-143, -96.5], [-122, -107], [-96.5, -124], [-56, -151.5], [-35, -166]],
  seats: [[-180, -73.2], [-170, -79.1], [-160, -85], [-150, -91], [-138, -97.5], [-126, -103.4], [-141, -68.6], [-160, -56.5]],
  flats: [[-72, -273, 28, 11], [-36, -271, 26, 11], [128, -297, 28, 11]],
  lookout: [-146, 9, -118], // where a hawk waits for the bats
  post: [-184, -80],
  /** Which tree stands here: h ground, t height of the tree, r a random number. */
  tree(h, t, x, z, r) {
    if (h < 0.12) return t > 8 ? choose(r, [['bald_cypress', x < 130 && z < 60 ? 0.62 : 0.2], ['red_maple', 0.8]]) : choose(r, [['coastal_plain_willow', 0.8], ['red_maple', 0.2]]);
    if (t < 4.5) return choose(r, h < 0.8 ? [['coastal_plain_willow', 0.7], ['cabbage_palm', 0.3]] : [['cabbage_palm', 0.35], ['saw_palmetto', 0.65]]);
    if (h < 1.2) return choose(r, [['red_maple', 0.42], ['bald_cypress', 0.22], ['live_oak', 0.26], ['cabbage_palm', 0.1]]);
    return choose(r, t > 20 ? [['slash_pine', 0.55], ['live_oak', 0.3], ['southern_magnolia', 0.15]] : [['live_oak', 0.62], ['southern_magnolia', 0.14], ['slash_pine', 0.14], ['cabbage_palm', 0.1]]);
  },
  plants: [
    ...['bald_cypress', 'live_oak', 'red_maple', 'southern_magnolia', 'slash_pine', 'cabbage_palm', 'coastal_plain_willow'].map((id) => ({ id })),
    { id: 'saw_palmetto', gap: 3.4, size: [0.7, 1.1], at: (x, z, h, n, veg) => (h > 0.8 && veg > 4 ? 0.3 * smooth(0, 0.35, n(x * 0.03 + 9, z * 0.03, 2)) : 0) },
    { id: 'cypress_knees', gap: 2.6, size: [0.6, 1.1], at: (x, z, h, n, veg) => (h > -0.5 && h < 0.2 && veg > 6 && x < 130 && z < 60 ? 0.3 : 0) },
    { id: 'southern_cattail', gap: 1.8, size: [0.75, 1.1], at: (x, z, h, n, veg) => (h > -0.6 && h < 0.03 && veg < 4 ? smooth(0, 0.35, n(x * 0.04 + 31, z * 0.04, 2)) * 0.6 : 0) },
    { id: 'pickerelweed', gap: 1.6, size: [0.8, 1.2], at: (x, z, h, n, veg) => (h > -0.5 && h < -0.03 && veg < 3 ? smooth(-0.05, 0.3, n(x * 0.06 - 14, z * 0.06, 2)) * 0.6 : 0) },
    { id: 'duck_potato', gap: 1.9, size: [0.7, 1.0], at: (x, z, h, n, veg) => (h > -0.35 && h < 0 && veg < 3 ? smooth(0, 0.4, n(x * 0.05 + 70, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'fire_flag', gap: 2.4, size: [0.7, 1.0], at: (x, z, h, n, veg) => (h > -0.4 && h < 0.02 && veg < 6 ? smooth(0.15, 0.45, n(x * 0.04 - 33, z * 0.04, 2)) * 0.35 : 0) },
    { id: 'water_hyacinth', gap: 1.0, size: [0.8, 1.2], float: true, at: (x, z, h, n, veg, mat) => (h < -0.12 ? mat * 0.7 : 0) },
    { id: 'white_water_lily', gap: 1.3, size: [0.6, 1.0], float: true, at: (x, z, h, n, veg, mat) => (h < -0.3 && h > -0.95 && veg < 2 ? (1 - mat) * smooth(0.2, 0.5, n(x * 0.045 - 50, z * 0.045 + 8, 2)) * 0.45 : 0) },
    { id: 'cypress_log', gap: 5, size: [0.8, 1.2], float: true, stiff: true, at: (x, z, h, n, veg) => (h < -0.25 && h > -0.7 && veg < 3 ? 0.05 : 0) },
    { id: 'beautyberry', gap: 3.2, size: [0.8, 1.2], at: (x, z, h, n, veg) => (h > 0.6 && veg > 3 ? 0.14 : 0) },
    { id: 'swamp_milkweed', gap: 2.6, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > -0.02 && h < 0.6 && veg < 4 ? smooth(0, 0.4, n(x * 0.05 - 80, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'tickseed', gap: 1.9, size: [0.75, 1.05], at: (x, z, h, n, veg) => (h > 0.15 && h < 2.6 && veg < 1.5 ? smooth(0.12, 0.45, n(x * 0.05 + 22, z * 0.05, 2)) * 0.4 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { mexican_free_tailed_bat: 7, giant_leopard_moth: 2, mississippi_kite: 1, swallow_tailed_kite: 1, brown_anole: 3, eastern_gray_squirrel: 2, nine_banded_armadillo: 1, pond_slider: 2, bluegill: 10, eastern_mosquitofish: 16, florida_bass: 4, florida_gar: 3, florida_softshell_turtle: 3, peninsula_cooter: 2, florida_apple_snail: 5, everglades_crayfish: 5, blue_dasher: 6, eastern_pondhawk: 4, common_green_darner: 3, palamedes_swallowtail: 2, zebra_longwing: 2, gulf_fritillary: 3, monarch: 1, southern_carpenter_bee: 1, big_dipper_firefly: 6, southern_leopard_frog: 4, american_green_treefrog: 3, pig_frog: 1, american_alligator: 3, great_blue_heron: 1, great_egret: 1, snowy_egret: 1, green_heron: 1, white_ibis: 3, limpkin: 1, anhinga: 2, double_crested_cormorant: 1, wood_duck: 2, osprey: 1, red_shouldered_hawk: 1, red_tailed_hawk: 1, barred_owl: 1, pileated_woodpecker: 1, northern_mockingbird: 1, raccoon: 1, marsh_rabbit: 1, white_tailed_deer: 1, north_american_river_otter: 1, green_anole: 1, water_strider: 4, whirligig_beetle: 5, lovebug: 3, turkey_vulture: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'white_ibis', way: 'fleet', n: 7, away: [13, 45], every: [90, 240] },
    { id: 'turkey_vulture', way: 'fleet', n: 3, circles: true, away: [30, 75], every: [40, 120] },
    { id: 'swallow_tailed_kite', way: 'fleet', n: 1, circles: true, away: [16, 45], every: [60, 160] },
    { id: 'white_ibis', way: 'flock', n: 6, away: [8, 32], every: [60, 150] },
    { id: 'white_ibis', way: 'sitters', trees: true, n: 3, away: [10, 40], stay: [15, 60] },
    { id: 'anhinga', way: 'sitters', trees: true, n: 2, away: [8, 32], stay: [15, 60] },
    { id: 'blue_dasher', way: 'bugs', n: 8, over: 'water', darts: true, high: [0.1, 0.8] },
    { id: 'eastern_pondhawk', way: 'bugs', n: 7, over: 'grass', darts: true, sits: [3, 10] },
    { id: 'gulf_fritillary', way: 'bugs', n: 3, over: 'flowers', flutters: 0.9 },
    { id: 'lovebug', way: 'bugs', n: 10, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 14, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 8 },
    { id: 'whirligig_beetle', way: 'skaters', n: 16, whirls: true, group: 10 },
    { id: 'eastern_mosquitofish', way: 'school', n: 26, of: 2, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
    { id: 'bluegill', way: 'school', n: 8, of: 2, apart: 2.2, hang: [0.2, 0.7] },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['red_shouldered_hawk', 'limpkin', 'northern_mockingbird', 'carolina_wren', 'northern_cardinal', 'osprey'], night: ['barred_owl', 'limpkin', 'american_green_treefrog', 'southern_cricket_frog', 'pig_frog'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Good neighbors after dark', 'When the bats lost their homes in old buildings, people here built them houses. Up to half a million bats have lived in them. The Florida Museum reckons that they eat 2.5 billion insects a night, more than 2,500 pounds. A bat house can hang in your town too.', null],
};
