// The salt marsh at the St. Marks lighthouse: rushes, creeks and salt flats at half tide, the bay on one side and a pool behind a dike on the other.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'marsh',
  name: 'St. Marks',
  site: 'Lighthouse marsh, St. Marks National Wildlife Refuge, Apalachee Bay',
  line: 'Where the grass drinks salt water',
  at: [30.074, -84.177],
  notes: 'NOAA measured the floor of the bay here. The tide moves only for the fiddler crab, with the times and heights NOAA gives for a full moon in May, and it is the same every day. For all other animals the water stands halfway between low and high. An average high tide comes 17 inches higher, up to the dark line on the banks. The pool behind the road lies a foot higher in truth, and how deep it is was estimated.',
  animals: ['great_blue_heron', 'american_alligator', 'north_american_river_otter', 'marsh_rabbit', 'osprey', 'sand_fiddler_crab'],
  start: { american_alligator: [-40, 246], great_blue_heron: [-160, -196], north_american_river_otter: [-160, -196], marsh_rabbit: [-144, 182], osprey: [150, 120], sand_fiddler_crab: [-204, -178] },
  night: 'The lighthouse flashes over the dark rushes',
  seed: 71,
  yaw: 2.2,
  events: ['lighthouse', 'road', 'skiff', 'helper'],
  road: [[-256, 198], [-196, 209], [-136, 224], [-56, 231], [24, 229], [84, 226], [142, 222]], // Lighthouse Road on its dike, to the parking lot
  gate: 20, // the refuge is open from six in the morning until dusk
  lane: [[256, -250], [258, -120], [262, 0], [264, 90], [260, 180], [256, 250]], // it ends at the edge of the map, where the bay is mirrored
  traps: [[226, 38], [231, -62], [229, 112], [227, -142]], // crabbing is allowed in the bay at the lighthouse, not in the pools
  words: {
    boat: 'A flats boat. The driver tilts the motor up over the shallow parts, so that the propeller does not cut the seagrass.',
    trap: 'A crab trap lies under this float. Terrapins swim in after the bait and drown. In Florida, home crabbers must use a small frame or a narrow entrance that keeps them out.',
  },
  post: [104, 128],
  north: 2.164, // the map is turned by 124 degrees, so that the bay lies in the east of the game
  city: [-0.67, 0.74], // towards Tallahassee, 40 km away
  glow: 0.2,
  warms: 1.5, // warm air that carries an osprey rises only from ground above this: the tide soaks the marsh, and the breeze from the bay cools the narrow beach
  shore: 240, // beyond this the floor of the bay stays the same for ever
  dune: 172, // the marsh lies west of this line, the beach and the bay east of it
  marsh: ['sand_fiddler_crab', 'eastern_mosquitofish', 'american_alligator', 'florida_cottonmouth', 'north_american_river_otter', 'marsh_rabbit', 'peninsula_cooter', 'clapper_rail', 'seaside_sparrow', 'diamondback_terrapin', 'red_winged_blackbird', 'white_tailed_deer', 'florida_black_bear'],
  beach: ['atlantic_ghost_crab', 'spotted_seatrout', 'bay_anchovy', 'bonnethead', 'royal_tern'],
  pool: { fresh: ['american_alligator', 'peninsula_cooter', 'florida_cottonmouth', 'florida_black_bear'], salt: ['sand_fiddler_crab', 'pinfish', 'red_drum', 'diamondback_terrapin', 'clapper_rail', 'seaside_sparrow'] }, // who stays beyond the road, and who stays on this side
  // The water stands still at half tide, but for an animal that lives by the tide it rises and falls, see tide.js. High water comes 0.43 m higher, and the banks are dark and wet up to about there. (The wet line lies some 0.2 m below mark.)
  // tides: the high and low waters that NOAA predicted for the full moon of 21 May 2016 at the mouth of the St. Marks River (station 8728130), as [hour, metres above half tide]
  water: { deep: [0.046, 0.050, 0.026], absorb: [0.95, 0.72, 1.20], waves: 0.18, open: 186, scum: 0, clear: 2.2, mark: 0.62, tides: [[-3.15, -0.587], [3.07, 0.428], [8.38, -0.178], [14.47, 0.585], [21.38, -0.623], [27.63, 0.45]] },
  ground: { dry: [0.62, 0.66, 0.66], mud: [0.78, 0.78, 0.88], sand: 0.85, flats: 1, white: [0.40, 0.375, 0.32], moss: [0.40, 0.42, 0.22] },
  grass: { tall: 0.95, short: 0.24, low: [0.058, 0.062, 0.038], high: [0.180, 0.182, 0.118], turf: [0.120, 0.150, 0.062] },
  weather: { clear: 6, cloudy: 3, mist: 1, rain: 1, storm: 2 },
  tree(h, t, x, z, r) {
    if (t > 9.5) return x > 120 && z > 150 ? 'live_oak' : 'slash_pine'; // old oaks shade the keeper's house, pines stand on the islands
    return choose(r, t > 4 ? [['cabbage_palm', 0.72], ['southern_red_cedar', 0.24], ['live_oak', 0.04]] : [['cabbage_palm', 0.45], ['southern_red_cedar', 0.55]]);
  },
  plants: [
    ...['cabbage_palm', 'slash_pine', 'live_oak', 'southern_red_cedar'].map((id) => ({ id })),
    { id: 'black_needlerush', gap: 1.25, size: [0.6, 1.0], at: (x, z, h, n, veg) => (h > 0.3 && veg > 0.1 && veg < 0.9 && x < 160 && z < 192 ? 0.42 + smooth(-0.2, 0.3, n(x * 0.05, z * 0.05, 2)) * 0.35 : 0) },
    { id: 'smooth_cordgrass', gap: 0.8, size: (h) => (h < 0.22 ? [0.8, 1.15] : [0.55, 0.9]), at: (x, z, h, n) => (x < 172 && z < 214 ? smooth(-0.30, -0.12, h) * smooth(0.48, 0.38, h) * smooth(-0.16, 0.12, n(x * 0.05 + 9, z * 0.05, 2)) : x > 196 ? smooth(-0.26, -0.12, h) * smooth(0.20, 0.08, h) * smooth(-0.02, 0.18, n(x * 0.02 + 9, z * 0.045, 2)) * 0.9 : 0) }, // along the creeks, and in patches before the beach
    { id: 'periwinkle_rush', gap: 1.5, size: [0.8, 1.05], reach: 0.4, at: (x, z, h, n, veg) => (h > 0.1 && h < 0.7 && x < 160 && z < 192 && (h < 0.4 || veg > 0.1) ? smooth(0.0, 0.3, n(x * 0.04 + 77, z * 0.04, 2)) * 0.5 : 0) },
    { id: 'glasswort', gap: 0.95, size: [0.7, 1.3], at: (x, z, h, n, veg) => (h > 0.36 && h < 0.85 && veg < 0.1 && x < 166 && z < 190 ? 0.05 + smooth(-0.1, 0.3, n(x * 0.07 - 31, z * 0.07, 3)) * 0.6 : 0) },
    { id: 'oyster_clump', gap: 0.85, size: [0.7, 1.4], stiff: true, at: (x, z, h, n) => (h > -0.34 && h < -0.02 && x < -60 && z < 60 ? smooth(0.12, 0.36, n(x * 0.06 + 3, z * 0.06, 2)) * 0.6 : 0) },
    { id: 'turtle_grass', reach: 1.5, gap: 0.95, size: [0.7, 1.05], at: (x, z, h, n, veg) => (h < -0.34 && x > 190 && veg > 0.1 ? 0.75 : 0) },
    { id: 'saltbush', gap: 1.9, size: [0.55, 1.05], at: (x, z, h, n, veg) => (h > 0.5 && (x > 150 || z > 190) ? (veg > 0.5 && veg < 3 ? 0.6 : smooth(0.12, 0.34, n(x * 0.05 + 21, z * 0.05, 2)) * 0.45) : 0) },
    { id: 'spanish_needles', gap: 1.1, size: [0.6, 1.0], at: (x, z, h, n) => (h > 0.7 && (x > 150 || z > 190) ? smooth(0.05, 0.35, n(x * 0.08 - 60, z * 0.08, 2)) * 0.5 : 0) },
    { id: 'southern_cattail', gap: 0.95, size: [0.6, 0.85], at: (x, z, h, n) => (z > 232 && h > -0.35 && h < 0.12 ? smooth(0.05, 0.3, n(x * 0.05 + 5, z * 0.09, 2)) * 0.7 : 0) },
    { id: 'saw_palmetto', gap: 2.8, size: [0.6, 1.0], at: (x, z, h, n, veg) => (h > 0.6 && veg > 0.8 && veg < 2.6 && x < 160 && z < 192 ? 0.4 : 0) },
    { id: 'prickly_pear', gap: 3.4, size: [0.7, 1.1], at: (x, z, h) => (h > 0.9 && (x > 164 || z > 192) ? 0.06 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { striped_mullet: 8, pinfish: 8, bay_anchovy: 10, eastern_mosquitofish: 14, spotted_seatrout: 3, red_drum: 3, bonnethead: 1, blue_crab: 5, sand_fiddler_crab: 14, atlantic_ghost_crab: 3, diamondback_terrapin: 1, american_alligator: 3, peninsula_cooter: 2, florida_cottonmouth: 1, clapper_rail: 2, seaside_sparrow: 3, willet: 2, royal_tern: 3, great_blue_heron: 1, great_egret: 2, snowy_egret: 1, white_ibis: 3, brown_pelican: 2, laughing_gull: 2, osprey: 1, bald_eagle: 1, swallow_tailed_kite: 1, turkey_vulture: 1, red_winged_blackbird: 2, boat_tailed_grackle: 2, raccoon: 1, north_american_river_otter: 1, marsh_rabbit: 2, white_tailed_deer: 1, florida_black_bear: 1, blue_dasher: 4, common_green_darner: 2, halloween_pennant: 2, gulf_fritillary: 3 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'brown_pelican', way: 'fleet', n: 4, line: true, glides: true, away: [10, 38], pace: 9, every: [60, 150] },
    { id: 'white_ibis', way: 'fleet', n: 7, away: [13, 45], every: [90, 240] },
    { id: 'laughing_gull', way: 'fleet', n: 3, loose: true, glides: true, away: [8, 30], pace: 6, every: [60, 150] },
    { id: 'white_ibis', way: 'flock', n: 5, away: [8, 28], ground: [-0.2, 0.3], every: [90, 240] },
    { id: 'snowy_egret', way: 'flock', n: 2, away: [8, 31], every: [60, 150] },
    { id: 'laughing_gull', way: 'flock', n: 5, apart: 1.1, away: [8, 31], shy: 0.7 },
    { id: 'boat_tailed_grackle', way: 'flock', n: 4, away: [7, 22], ground: [0.1, 1.5], every: [60, 150] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 2, tall: 0.9 },
    { id: 'halloween_pennant', way: 'bugs', n: 5, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'gulf_fritillary', way: 'bugs', n: 4, over: 'flowers', flutters: 0.9 },
    { id: 'sand_fiddler_crab', way: 'crabs', n: 90 },
    { id: 'striped_mullet', way: 'school', n: 20, of: 2, apart: 1.8, hang: [0.15, 0.6] },
    { id: 'pinfish', way: 'school', n: 16, of: 2, apart: 2.2, hover: [0.12, 0.4] },
    { id: 'bay_anchovy', way: 'school', n: 140, apart: 2.1, hang: [0.1, 0.5] },
  ],
  chorus: { day: ['osprey', 'laughing_gull', 'willet', 'royal_tern', 'red_winged_blackbird'], night: ['great_blue_heron', 'raccoon', 'common_nighthawk'] },
  lesson: ['A nursery and a wall', 'Young crabs, shrimp and fish grow up here, hidden among the stems. The thick grass also takes the force out of storm waves. The sea is rising, and along this coast the marsh has been moving inland, into the woods. It can only do that where no road or wall stands in its way.', 'blue_crab'],
};
