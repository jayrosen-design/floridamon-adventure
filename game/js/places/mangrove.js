// Red mangrove islands on a tidal channel in the Ten Thousand Islands, at low tide.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'mangrove',
  name: 'Ten Thousand Islands',
  site: 'Chokoloskee Bay, Everglades National Park',
  line: 'A forest that walks into the sea',
  at: [25.807, -81.389],
  animals: ['great_blue_heron', 'north_american_river_otter', 'bottlenose_dolphin', 'florida_manatee', 'osprey'],
  start: { great_blue_heron: [-8, -52], north_american_river_otter: [88, 36], bottlenose_dolphin: [110, 60], florida_manatee: [118, 84], osprey: [26, -44] },
  seed: 53,
  yaw: 2.2,
  events: ['skiff', 'helper'], // flats boats fish along the roots, and biologists count and tag young sawfish. Traps left alone on a line are not allowed in this park
  lane: [[-250, -238], [-190, -214], [-120, -200], [-60, -190], [-4, -164], [24, -146], [48, -125], [66, -106], [84, -82], [96, -50], [110, -22], [122, 30], [128, 90], [126, 150], [126, 205], [128, 250]], // the middle of the channel
  post: [18, -52], // on the oyster bar
  north: 0,
  city: [1, 0.03], // towards Miami, beyond the whole width of the Everglades
  glow: 0.12,
  // The tide is out. High water comes 0.86 m higher and leaves its dark line on roots and trunks.
  water: { deep: [0.060, 0.062, 0.036], absorb: [1.05, 0.88, 1.35], waves: 0, scum: 0, clear: 2.5, mark: 0.86 },
  ground: { dry: [0.50, 0.50, 0.48], mud: [0.76, 0.80, 0.98], sand: 0, shell: 1.25, moss: [0.36, 0.38, 0.20] },
  grass: { tall: 0.2, short: 0.1, low: [0.070, 0.060, 0.042], high: [0.150, 0.130, 0.100], turf: [0.100, 0.092, 0.062] }, // not grass but the breathing roots of the black mangroves
  night: 'Moonlight, herons and raccoons',
  weather: { clear: 5, cloudy: 3, mist: 1, rain: 2, storm: 3 },
  /** Red mangroves stand where every tide comes in, black ones behind them, white ones on the highest ground. */
  tree(h, t, x, z, r) {
    if (h < 0.55) return 'shore_mangrove';
    return choose(r, h > 0.82 ? [['black_mangrove', 0.44], ['white_mangrove', 0.28], ['shore_mangrove', 0.28]] : [['shore_mangrove', 0.72], ['black_mangrove', 0.2], ['white_mangrove', 0.08]]);
  },
  plants: [
    // the wall along the water: low crowns whose leaves end where the highest tide reaches, taller ones behind them
    { id: 'shore_mangrove', plant: 'red_mangrove', gap: 2.75, size: (h) => (h < 0.6 ? [0.42, 0.74] : [0.7, 1.2]), at: (x, z, h, n, veg) => (veg > 1.2 && h > -0.5 && h < 0.6 ? 0.8 : veg > 2.5 && h >= 0.6 ? 0.21 : 0) }, // eslint-disable-line no-nested-ternary
    ...['black_mangrove', 'white_mangrove'].map((id) => ({ id })),
    { id: 'mangrove_seedling', gap: 1.5, size: [0.7, 1.25], at: (x, z, h, n) => (h > 0.12 && h < 0.95 ? smooth(-0.15, 0.35, n(x * 0.05 + 9, z * 0.05, 2)) * 0.5 : 0) },
    { id: 'oyster_clump', gap: 0.85, size: [0.7, 1.5], stiff: true, at: (x, z, h, n, veg) => (h > -0.32 && h < 0.3 && veg < 1.2 ? 0.16 + smooth(-0.1, 0.3, n(x * 0.07, z * 0.07, 2)) * 0.6 : 0) },
    { id: 'turtle_grass', reach: 1.6, gap: 1.15, size: [0.75, 1.15], at: (x, z, h, n, veg) => (h < -0.75 && h > -2.0 && veg < 1 ? smooth(0.1, 0.24, n(x * 0.05 + 31, z * 0.05 + 8, 3)) * 0.7 : 0) }, // thin and in patches: the water is too dark for more
  ],
  /** How many of each live round the player. */
  fauna: { striped_mullet: 18, pinfish: 8, bay_anchovy: 12, gray_snapper: 5, eastern_mosquitofish: 14, spotted_seatrout: 5, common_snook: 5, sheepshead: 6, smalltooth_sawfish: 1, blue_crab: 5, mangrove_tree_crab: 9, sand_fiddler_crab: 12, upside_down_jelly: 8, american_crocodile: 1, bull_shark: 1, spotted_eagle_ray: 1, bottlenose_dolphin: 3, florida_manatee: 2, loggerhead_sea_turtle: 1, great_blue_heron: 1, great_egret: 2, white_ibis: 3, roseate_spoonbill: 2, green_heron: 1, brown_pelican: 2, double_crested_cormorant: 2, laughing_gull: 2, osprey: 1, magnificent_frigatebird: 1, turkey_vulture: 1, raccoon: 1, north_american_river_otter: 2, halloween_pennant: 4, zebra_longwing: 3, snowy_egret: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'brown_pelican', way: 'fleet', n: 5, line: true, glides: true, away: [10, 38], pace: 9, every: [60, 150] },
    { id: 'white_ibis', way: 'fleet', n: 9, away: [13, 45], every: [90, 240] },
    { id: 'laughing_gull', way: 'fleet', n: 3, loose: true, glides: true, away: [8, 30], pace: 6, every: [60, 150] },
    { id: 'magnificent_frigatebird', way: 'fleet', n: 2, circles: true, away: [30, 75], every: [60, 150] },
    { id: 'white_ibis', way: 'flock', n: 7, away: [7, 28], ground: [-0.4, 0.3], every: [60, 150] },
    { id: 'snowy_egret', way: 'flock', n: 3, away: [7, 28], ground: [-0.3, 0.3], every: [60, 150] },
    { id: 'roseate_spoonbill', way: 'flock', n: 3, away: [10, 34], ground: [-0.4, 0.3], every: [90, 240] },
    { id: 'white_ibis', way: 'sitters', trees: true, n: 3, away: [7, 37], stay: [15, 60] },
    { id: 'brown_pelican', way: 'sitters', trees: true, n: 2, away: [10, 37], stay: [15, 60] },
    { id: 'snowy_egret', way: 'sitters', trees: true, n: 1, away: [7, 31], stay: [15, 60] },
    { id: 'halloween_pennant', way: 'bugs', n: 10, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'zebra_longwing', way: 'bugs', n: 6, over: 'grass', flutters: 0.9, high: [0.4, 1.8] },
    { id: 'sand_fiddler_crab', way: 'crabs', n: 70 },
    { id: 'striped_mullet', way: 'school', n: 22, of: 2, apart: 1.8, hang: [0.15, 0.8] },
    { id: 'pinfish', way: 'school', n: 16, of: 2, apart: 2.2, hover: [0.15, 0.7] },
    { id: 'bay_anchovy', way: 'school', n: 170, apart: 2.1, hang: [0.1, 0.8] },
    { id: 'gray_snapper', way: 'school', n: 8, of: 2, apart: 1.8, hover: [0.15, 0.7], pace: 0.12 },
    { id: 'sheepshead', way: 'school', n: 3, of: 2, apart: 2, hover: [0.15, 0.7], pace: 0.15 },
  ],
  chorus: { day: ['osprey', 'great_egret', 'white_ibis', 'laughing_gull', 'green_heron'], night: ['great_blue_heron', 'green_heron', 'raccoon'] },
  lesson: ['Roots that guard and feed the sea', 'Mangroves break the waves of storms, and their fallen leaves feed crabs and small fish. Young snook, mullet and sawfish hide between the roots. The smalltooth sawfish almost vanished, and most of those that are left grow up along this coast.', 'smalltooth_sawfish'],
};
