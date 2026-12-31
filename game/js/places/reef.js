// Grecian Rocks off Key Largo: a coral reef, white sand and turtle grass, all of it under water.
import { smooth } from '../util.js';

const POST = [64, -22]; // where the reef is planted again
const plot = (x, z) => smooth(15, 9, Math.hypot(x - POST[0], z - POST[1]));

export default {
  id: 'reef',
  name: 'Coral Reef',
  site: 'Grecian Rocks, John Pennekamp Coral Reef State Park, Key Largo',
  line: 'A city built by tiny animals',
  at: [25.108, -80.306],
  animals: ['bottlenose_dolphin', 'loggerhead_sea_turtle', 'caribbean_reef_octopus', 'great_hammerhead'],
  start: { bottlenose_dolphin: [106, 14], loggerhead_sea_turtle: [96, 8], caribbean_reef_octopus: [79, -15], great_hammerhead: [122, 26] },
  seed: 53,
  yaw: -1.5, // towards the reef
  boats: true,
  open: true, // no land anywhere: birds stay on the wing, nothing chirps at night
  dive: 0.7, // how far down a dolphin swims, as a share of the depth: the reef is at the bottom
  night: 'Moonlight on the sand, lobsters and octopuses on their way',
  hum: 'elkhorn_coral', // heard under water: snapping shrimp, recorded on a Florida reef
  events: ['divers', 'helper'],
  moor: [-62, 83], // a mooring buoy; a snorkel boat lies here in the aerial photograph
  post: POST,
  north: 0.628, // the map is turned by 36 degrees so that the reef crest runs straight
  city: [-0.99, -0.1], // towards Key Largo
  homes: {
    coral: ['stoplight_parrotfish', 'queen_angelfish', 'french_angelfish', 'foureye_butterflyfish', 'atlantic_blue_tang', 'french_grunt', 'sergeant_major', 'blue_chromis', 'bluehead', 'reef_silverside', 'nassau_grouper', 'goliath_grouper', 'green_moray', 'hawksbill_sea_turtle', 'caribbean_spiny_lobster', 'long_spined_urchin', 'caribbean_reef_octopus'],
    weed: ['green_sea_turtle', 'queen_conch'],
    sand: ['southern_stingray', 'nurse_shark'],
  },
  water: { deep: [0.010, 0.105, 0.165], absorb: [0.22, 0.066, 0.052], waves: 0.5, scum: 0, clear: 25, open: -999 },
  ground: { dry: [1.0, 0.95, 0.82], sand: 1, moss: [0.40, 0.44, 0.22], bed: { sand: [0.60, 0.565, 0.47], rock: [0.255, 0.190, 0.115], weed: [0.165, 0.185, 0.085] } },
  grass: { thick: 2.4, tall: 0.27, short: 0.10, low: [0.045, 0.070, 0.022], high: [0.150, 0.225, 0.070], turf: [0.150, 0.125, 0.050] },
  weather: { clear: 7, cloudy: 3, mist: 0, rain: 1, storm: 2 },
  tree: () => null, // nothing stands above the water
  // Zones as Eugene Shinn drew them in 1980: head corals on the spurs, elkhorn on the shallow front, a flat of dead branches, staghorn and heads behind it, then sand and turtle grass.
  plants: [
    { id: 'elkhorn_coral', stiff: true, reach: 2.2, gap: 1.7, size: [1.0, 3.1], dead: (x, z) => 0.92 * (1 - plot(x, z)), at: (x, z, h, n, veg, mat) => (h < -0.75 && h > -4.6 && x > -14 && mat > 0.5 ? Math.max(0.85 * plot(x, z), smooth(74, 40, x) * smooth(-0.05, 0.4, n(x * 0.05, z * 0.05, 2)) * 0.75) : 0) },
    { id: 'staghorn_coral', stiff: true, reach: 2, gap: 1.2, size: [1.3, 2.9], dead: (x, z) => 0.6 * (1 - plot(x, z)), at: (x, z, h, n, veg, mat) => (h < -0.8 && h > -5 && mat > 0.4 ? Math.max(0.6 * plot(x, z), (x < 0 ? 0.55 : 0.12) * smooth(0.12, 0.4, n(x * 0.06 + 40, z * 0.06, 2))) : 0) },
    { id: 'boulder_brain_coral', stiff: true, reach: 2.6, gap: 1.6, size: [0.6, 2.8], dead: () => 0.2, at: (x, z, h, n, veg, mat) => (h < -1.7 && mat > 0.3 ? 0.16 + 0.40 * smooth(-0.1, 0.35, n(x * 0.07 + 9, z * 0.07, 2)) : 0) },
    { id: 'pillar_coral', stiff: true, reach: 2.2, gap: 3.9, size: [1.3, 2.3], at: (x, z, h, n, veg, mat) => (h < -2.5 && h > -7 && x > 40 && mat > 0.7 ? 0.004 : 0) },
    { id: 'common_sea_fan', tint: [1.45, 0.95, 0.80], reach: 2.6, gap: 1.2, size: [0.9, 2.3], turn: [1.2, 1.95], at: (x, z, h, n, veg, mat) => (h < -1.1 && mat > 0.4 ? (0.24 + 0.55 * smooth(-0.15, 0.3, n(x * 0.055 + 70, z * 0.055, 2))) * smooth(10, 34, x + (z > 90 ? 60 : 0)) : 0) }, // they stand square to the swell and sift the water
    { id: 'star_coral', stiff: true, reach: 2.4, gap: 2.3, size: [0.8, 2.6], dead: () => 0.35, at: (x, z, h, n, veg, mat) => (h < -2 && mat > 0.4 ? 0.10 + 0.30 * smooth(-0.05, 0.35, n(x * 0.06 + 55, z * 0.06, 2)) : 0) },
    { id: 'mustard_hill_coral', stiff: true, reach: 2.2, gap: 0.95, size: [0.7, 2.1], at: (x, z, h, n, veg, mat) => (h < -0.9 && mat > 0.35 ? 0.16 + 0.26 * smooth(-0.1, 0.3, n(x * 0.11 + 13, z * 0.11, 2)) : 0) },
    { id: 'fire_coral', stiff: true, reach: 2.4, gap: 1.5, size: [0.7, 1.5], at: (x, z, h, n, veg, mat) => (h < -0.7 && h > -5 && mat > 0.45 ? 0.05 + 0.40 * smooth(0.05, 0.4, n(x * 0.07 + 31, z * 0.07, 2)) : 0) },
    { id: 'sea_plume', reach: 2.6, gap: 1.5, size: [0.6, 1.35], at: (x, z, h, n, veg, mat) => (h < -1.5 && mat > 0.3 ? 0.16 + 0.34 * smooth(-0.15, 0.3, n(x * 0.05 + 85, z * 0.05, 2)) : 0) },
    { id: 'sea_rod', reach: 2.6, gap: 1.0, size: [0.7, 1.8], at: (x, z, h, n, veg, mat) => (h < -1.1 && mat > 0.3 ? 0.26 + 0.36 * smooth(-0.15, 0.3, n(x * 0.08 + 45, z * 0.08, 2)) : 0) },
    { id: 'barrel_sponge', stiff: true, reach: 2.6, gap: 3.4, size: [0.7, 1.9], at: (x, z, h, n, veg, mat) => (h < -2.8 && mat > 0.4 ? 0.20 : 0) },
    { id: 'tube_sponge', stiff: true, reach: 2.4, gap: 2.4, size: [0.8, 1.5], at: (x, z, h, n, veg, mat) => (h < -1.8 && mat > 0.45 ? 0.17 : 0) },
    { id: 'giant_anemone', stiff: true, reach: 1.6, gap: 3, size: [0.9, 1.5], at: (x, z, h, n, veg, mat) => (h < -1.6 && mat > 0.5 ? 0.09 : 0) },
    { id: 'halimeda', stiff: true, reach: 1.5, gap: 1.15, size: [0.8, 1.9], at: (x, z, h, n, veg, mat) => (h < -0.9 ? 0.08 + 0.4 * smooth(0, 0.4, n(x * 0.08 + 21, z * 0.08, 2)) : 0) },
    { id: 'turtle_grass', reach: 1.6, gap: 1.15, size: [0.8, 1.2], at: (x, z, h, n, veg, mat) => (mat < 0.12 ? 0.12 : 0) },
    { id: 'sargassum', float: true, reach: 2.4, gap: 3.9, size: [0.7, 1.7], at: (x, z, h, n) => 0.30 * smooth(0.28, 0.5, n(x * 0.045 + 5, z * 0.012, 2)) }, // in lines along the wind
  ],
  /** How many of each live round the player. */
  fauna: { striped_mullet: 7, atlantic_blue_tang: 8, yellowtail_snapper: 5, french_grunt: 6, sergeant_major: 5, blue_chromis: 6, bluehead: 6, reef_silverside: 10, gray_snapper: 4, stoplight_parrotfish: 5, foureye_butterflyfish: 4, french_angelfish: 2, queen_angelfish: 2, nassau_grouper: 1, goliath_grouper: 1, green_moray: 2, great_barracuda: 2, nurse_shark: 1, bull_shark: 1, great_hammerhead: 1, southern_stingray: 1, spotted_eagle_ray: 1, green_sea_turtle: 1, hawksbill_sea_turtle: 1, loggerhead_sea_turtle: 1, bottlenose_dolphin: 3, caribbean_spiny_lobster: 5, queen_conch: 4, long_spined_urchin: 8, caribbean_reef_octopus: 2, moon_jelly: 5, brown_pelican: 1, laughing_gull: 2, magnificent_frigatebird: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'brown_pelican', way: 'fleet', n: 4, line: true, glides: true, away: [10, 38], pace: 9, every: [60, 150] },
    { id: 'laughing_gull', way: 'fleet', n: 3, loose: true, glides: true, away: [8, 30], pace: 6, every: [60, 150] },
    { id: 'magnificent_frigatebird', way: 'fleet', n: 2, circles: true, away: [30, 75], every: [60, 150] },
    // small fish that feed on the drifting plankton hang over the corals in clouds
    { id: 'blue_chromis', way: 'school', n: 14, of: 4, cloud: true, apart: 8, far: 14, hover: [0.7, 2.6], mat: 0.35 },
    { id: 'sergeant_major', way: 'school', n: 10, of: 4, cloud: true, apart: 5, far: 14, hover: [0.5, 2.4], mat: 0.3 },
    { id: 'bluehead', way: 'school', n: 20, of: 5, cloud: true, apart: 14, far: 13, hover: [0.15, 0.9], mat: 0.35 },
    { id: 'reef_silverside', way: 'school', n: 160, apart: 2, hover: [0.4, 1.8] },
    { id: 'french_grunt', way: 'school', n: 16, of: 4, apart: 1.9, far: 15, hover: [0.25, 1.1], pace: 0.12, mat: 0.3 },
    { id: 'atlantic_blue_tang', way: 'school', n: 10, of: 2, apart: 2.3, far: 18, hover: [0.5, 2] },
    { id: 'yellowtail_snapper', way: 'school', n: 8, of: 3, apart: 5, far: 16, hang: [0.8, 3.2] },
    { id: 'gray_snapper', way: 'school', n: 8, of: 2, apart: 1.8, hover: [0.3, 1], pace: 0.12 },
    { id: 'stoplight_parrotfish', way: 'school', n: 3, of: 2, apart: 4, far: 13, hover: [0.3, 1.2] },
    { id: 'foureye_butterflyfish', way: 'school', n: 2, of: 4, cloud: true, apart: 5, far: 12, hover: [0.2, 1.2], mat: 0.35 },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['laughing_gull', 'laughing_gull', 'royal_tern'], night: ['laughing_gull'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['A reef that people plant again', 'Elkhorn coral once covered this reef. Disease took most of it in the 1970s and 1980s, and the hot sea of 2023 killed nearly all that was left in the Keys. Divers now grow young corals in nurseries and plant them back by hand.', 'elkhorn_coral'],
};
