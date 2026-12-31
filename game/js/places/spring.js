// Silver Springs: a deep blue spring, the clear river that runs out of it, and the cypress swamp along its banks.
import { smooth } from '../util.js';
import { choose } from './trees.js';

// the middle of the river and of the back channel, downstream: the long leaves on the bottom all point that way
const RUN = [[[-172, -170], [-192, -112], [-163, -103], [-125, -67], [-66, -52], [-10, -68], [49, -96], [100, -102], [161, -115], [256, -122]], [[-206, -92], [-252, 20], [-180, 78], [-46, 69], [60, 20], [164, -41], [256, -51]]];
const parts = RUN.flatMap((line) => line.slice(1).map((b, i) => [...line[i], ...b]));
const flow = (x, z) => {
  const far = ([ax, az, bx, bz]) => { const [dx, dz] = [bx - ax, bz - az]; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
  const [ax, az, bx, bz] = parts.reduce((a, b) => (far(b) < far(a) ? b : a));
  return Math.atan2(az - bz, bx - ax);
};

export default {
  id: 'spring',
  name: 'Silver Springs',
  site: 'Mammoth Spring and the Silver River, Silver Springs State Park',
  line: 'Water as clear as air',
  at: [29.216, -82.053],
  animals: ['north_american_river_otter', 'american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'florida_manatee', 'common_green_darner', 'osprey'],
  start: { american_alligator: [59, -82], great_blue_heron: [-208, -103], pig_frog: [-206, -98], palamedes_swallowtail: [-219, -94], north_american_river_otter: [-151, -124], florida_manatee: [-105, -61], common_green_darner: [-219, -94], osprey: [-127, -102] },
  notes: 'A count in 2021 found that most of the fish here, by weight, were blue tilapia. They come from Africa and the Middle East, and people let them loose. The game shows only native fish.',
  seed: 41,
  north: 0,
  city: [-0.93, 0.36], // towards Ocala
  water: { deep: [0.010, 0.050, 0.082], absorb: [0.30, 0.066, 0.034], waves: 0, scum: 0, clear: 60, flow: [0.2, 0.05] },
  ground: { dry: [0.50, 0.53, 0.45], sand: 0, moss: [0.36, 0.43, 0.17], spring: 1 }, // spring: white sand and limestone lie bare under the water where the survey says so
  grass: { tall: 0.85, short: 0.16, low: [0.052, 0.072, 0.022], high: [0.180, 0.220, 0.080], turf: [0.115, 0.165, 0.045] },
  weather: { clear: 5, cloudy: 3, mist: 2, rain: 2, storm: 2 },
  events: ['glassboat', 'helper'],
  lane: [[-191, -147], [-181, -137], [-181, -129], [-163, -103], [-125, -67], [-105, -61], [-25, -61], [1, -75], [27, -83], [49, -99], [89, -103], [111, -111], [161, -115], [249, -113]], // where the glass-bottom boats go
  post: [-127, -102], // on the sea wall, where helpers count turtles
  /** Which tree stands here: h ground, t height of the tree, r a random number. */
  tree(h, t, x, z, r) {
    if (h < 0.75) return t > 9 ? choose(r, [['bald_cypress', 0.68], ['red_maple', 0.14], ['cabbage_palm', 0.18]]) : choose(r, [['cabbage_palm', 0.7], ['red_maple', 0.3]]);
    if (t < 5) return choose(r, [['cabbage_palm', 0.4], ['saw_palmetto', 0.6]]);
    return z < -20 ? choose(r, [['live_oak', 0.44], ['cabbage_palm', 0.24], ['southern_magnolia', 0.16], ['slash_pine', 0.16]]) : choose(r, [['live_oak', 0.46], ['slash_pine', 0.2], ['southern_magnolia', 0.14], ['cabbage_palm', 0.2]]);
  },
  plants: [
    ...['bald_cypress', 'live_oak', 'red_maple', 'southern_magnolia', 'slash_pine', 'cabbage_palm'].map((id) => ({ id })),
    { id: 'saw_palmetto', gap: 3.4, size: [0.7, 1.1], at: (x, z, h, n, veg) => (h > 0.12 && veg > 3 ? (h > 1 && z > -20 ? 0.05 + 0.4 * smooth(-0.1, 0.35, n(x * 0.03 + 9, z * 0.03, 2)) : 0.08) : 0) },
    { id: 'tape_grass', gap: 0.8, size: [1.0, 1.75], flow, at: (x, z, h, n, veg, mat) => (h < -0.4 && h > -4.6 && veg < 4 ? (0.3 + 0.6 * smooth(-0.9, -1.9, h)) * Math.max(mat, smooth(-0.32, 0.06, n(x * 0.05 + 3, z * 0.05 - 40, 3))) : 0) },
    { id: 'pickerelweed', gap: 1.4, size: [0.8, 1.2], at: (x, z, h, n, veg) => (h > -0.5 && h < -0.03 && veg < 3 ? 0.06 + smooth(-0.1, 0.3, n(x * 0.05 - 14, z * 0.05, 2)) * 0.6 : 0) },
    { id: 'southern_cattail', gap: 1.8, size: [0.75, 1.1], at: (x, z, h, n, veg) => (h > -0.4 && h < 0.1 && veg < 3 ? smooth(0.15, 0.45, n(x * 0.045 + 31, z * 0.045, 2)) * 0.5 : 0) },
    { id: 'white_water_lily', gap: 1.25, size: [0.6, 1.0], float: true, at: (x, z, h, n, veg, mat) => (h < -0.35 && h > -1.7 ? 0.7 * mat * smooth(0.05, 0.4, n(x * 0.045 - 50, z * 0.045 + 8, 2)) + 0.4 * smooth(0.25, 0.5, n(x * 0.03 + 5, z * 0.03 + 8, 2)) : 0) },
    { id: 'swamp_milkweed', gap: 2.4, size: [0.8, 1.1], at: (x, z, h, n, veg) => (h > -0.04 && h < 0.7 && veg < 4 ? 0.04 + smooth(0, 0.4, n(x * 0.05 - 80, z * 0.05, 2)) * 0.4 : 0) },
    { id: 'tickseed', gap: 1.9, size: [0.75, 1.05], at: (x, z, h, n, veg) => (h > 0.15 && h < 2.6 && veg < 1.5 ? smooth(0.12, 0.45, n(x * 0.05 + 22, z * 0.05, 2)) * 0.5 : 0) },
    { id: 'cypress_log', gap: 4, size: [0.85, 1.35], float: true, stiff: true, at: (x, z, h) => (h < -0.35 && h > -1.7 ? 0.06 : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { bluegill: 14, redear_sunfish: 8, eastern_mosquitofish: 14, striped_mullet: 5, florida_bass: 6, florida_gar: 4, florida_manatee: 1, peninsula_cooter: 7, florida_red_bellied_cooter: 3, loggerhead_musk_turtle: 4, florida_softshell_turtle: 2, everglades_crayfish: 6, florida_apple_snail: 5, blue_dasher: 9, common_green_darner: 3, palamedes_swallowtail: 4, big_dipper_firefly: 14, pig_frog: 5, green_anole: 4, american_alligator: 3, florida_cottonmouth: 1, great_blue_heron: 2, great_egret: 3, white_ibis: 4, limpkin: 2, anhinga: 2, double_crested_cormorant: 3, wood_duck: 4, eastern_kingbird: 2, swallow_tailed_kite: 2, osprey: 1, white_tailed_deer: 3, raccoon: 2, marsh_rabbit: 3, north_american_river_otter: 2, eastern_pondhawk: 5, southern_carpenter_bee: 3, lovebug: 6, water_strider: 4, whirligig_beetle: 5, turkey_vulture: 2 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'white_ibis', way: 'fleet', n: 13, away: [13, 45] },
    { id: 'turkey_vulture', way: 'fleet', n: 9, circles: true, away: [30, 75] },
    { id: 'purple_martin', way: 'fleet', n: 10, loose: true, glides: true, away: [8, 30], pace: 7 },
    { id: 'white_ibis', way: 'flock', n: 12, of: 2, away: [7, 28] },
    { id: 'great_egret', way: 'flock', n: 5, apart: 2.4, away: [10, 31] },
    { id: 'snowy_egret', way: 'flock', n: 7, away: [8, 28] },
    { id: 'boat_tailed_grackle', way: 'flock', n: 9, away: [7, 22] },
    { id: 'great_egret', way: 'sitters', trees: true, n: 5, away: [10, 37], stay: [15, 60] },
    { id: 'white_ibis', way: 'sitters', trees: true, n: 7, away: [10, 37], stay: [15, 60] },
    { id: 'red_winged_blackbird', way: 'sitters', n: 10, tall: 0.8 },
    { id: 'blue_dasher', way: 'bugs', n: 24, over: 'water', darts: true, high: [0.1, 0.8] },
    { id: 'eastern_pondhawk', way: 'bugs', n: 24, over: 'grass', darts: true, sits: [3, 10] },
    { id: 'palamedes_swallowtail', way: 'bugs', n: 14, over: 'flowers', flutters: 0.7 },
    { id: 'southern_carpenter_bee', way: 'bugs', n: 10, over: 'flowers', high: [0.3, 1.3] },
    { id: 'lovebug', way: 'bugs', n: 40, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 68, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 18 },
    { id: 'whirligig_beetle', way: 'skaters', n: 30, whirls: true, group: 15 },
    { id: 'striped_mullet', way: 'school', n: 45, of: 3, apart: 1.9, hover: [0.4, 1.8] },
    { id: 'bluegill', way: 'school', n: 26, of: 5, apart: 2.6, hover: [0.25, 1.4] },
    { id: 'redear_sunfish', way: 'school', n: 14, of: 3, apart: 2.4, hover: [0.15, 0.8] },
    { id: 'eastern_mosquitofish', way: 'school', n: 45, of: 4, apart: 2.8, hang: [0.05, 0.3], thin: 0.4 },
    { id: 'florida_gar', way: 'school', n: 6, of: 2, apart: 1.8, hang: [0.4, 1.6], pace: 0.12 },
    { id: 'florida_bass', way: 'school', n: 5, of: 2, apart: 2.4, hover: [0.3, 1.2], pace: 0.15 },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['red_shouldered_hawk', 'limpkin', 'wood_duck', 'carolina_wren', 'northern_cardinal', 'osprey'], night: ['barred_owl', 'limpkin', 'american_green_treefrog', 'southern_cricket_frog', 'pig_frog'] },
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Where the water comes from', 'All this water fell as rain, sank into the limestone and came back up, always 72 degrees. Today the spring gives less than it did, and nitrate from lawns, farms and septic tanks feeds algae that cover the leaves. Glass-bottom boats have shown people this world since the 1870s. Wild monkeys live along the river too: rhesus macaques from Asia, let loose in the 1930s.', null],
};
