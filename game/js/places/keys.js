// Pine rockland on Big Pine Key: slash pines and palms on the bare rock of an old reef, a freshwater marsh, a piece of tropical forest and the Blue Hole.
import { smooth } from '../util.js';
import { choose } from './trees.js';

/** The tropical forest south and east of the Blue Hole. */
const hammock = (x, z) => z > 214 + 6 * Math.sin(x * 0.07) || (x > 208 && z > 148);
/** West of the road fire and the salt water of Hurricane Irma killed many pines. */
const west = (x, z) => x < 17 + (z + 256) * 0.6;
/** How likely a low plant is where the laser met plants of this height: seldom on open rock, less under high crowns. */
const low = (veg) => (veg < 0.3 ? 0.10 : 1 - 0.5 * smooth(2.5, 5, veg));
const near = (x, z) => Math.hypot(x - 184, z - 180); // how far from the middle of the Blue Hole

export default {
  id: 'keys',
  name: 'Big Pine Key',
  site: 'The Blue Hole, National Key Deer Refuge',
  line: 'Little deer in a forest on bare rock',
  at: [24.707, -81.383],
  animals: ['great_blue_heron', 'marsh_rabbit', 'american_alligator', 'osprey', 'common_green_darner', 'key_deer'],
  start: { great_blue_heron: [-196, -196], marsh_rabbit: [-146, -118], american_alligator: [220, 182], osprey: [140, 126], common_green_darner: [176, 146], key_deer: [60, 90] },
  notes: 'The marsh rabbits here are Lower Keys marsh rabbits, which live on these few islands only. Some of the great blue herons here are all white, and people call those great white herons. White mangroves stand in for the buttonwoods at the edge of the marsh, gumbo limbos also for the Jamaican dogwoods of the forest, and muhly grass for all the grasses between the rocks. The power line and the houses beside the road are left out.',
  seed: 61,
  yaw: 2.4,
  events: ['road', 'fire', 'helper'],
  road: [[22, -256], [44.5, -216], [68, -176], [90.5, -136], [114, -96], [139, -56], [164.5, -16], [187.5, 24], [211.5, 64], [234, 104], [255, 142]], // Key Deer Boulevard
  post: [126, -54], // beside the road, where the deer are counted
  north: 0,
  city: [-0.93, 0.36], // towards Key West
  glow: 0.12,
  night: 'Moonlight, frogs and land crabs',
  water: { deep: [0.030, 0.056, 0.020], absorb: [0.95, 0.42, 0.90], waves: 0, scum: 0.03, clear: 3 },
  ground: { dry: [1.08, 1.10, 1.09], sand: 0, moss: [0.36, 0.40, 0.22], soil: 'caprock', litter: 'needles' },
  grass: { tall: 0.8, short: 0.26, low: [0.080, 0.108, 0.036], high: [0.240, 0.262, 0.112], turf: [0.150, 0.165, 0.075] },
  weather: { clear: 6, cloudy: 5, mist: 0, rain: 2, storm: 2 },
  tree(h, t, x, z, r) {
    if (hammock(x, z)) return choose(r, t > 3.4 ? [['gumbo_limbo', 0.46], ['poisonwood', 0.34], ['strangler_fig', 0.10], ['key_thatch_palm', 0.10]] : [['poisonwood', 0.4], ['key_thatch_palm', 0.6]]);
    if (h < 0.10 || (h < 0.35 && t < 4)) return choose(r, [['white_mangrove', 0.70], ['red_mangrove', 0.30]]);
    if (t > 5) return choose(r, [['rockland_pine', west(x, z) ? 0.78 : 0.96], ['pine_snag', 0.22]]);
    return choose(r, [['key_thatch_palm', 0.34], ['silver_palm', 0.28], ['poisonwood', 0.18], ['rockland_pine', 0.12], ['locustberry', 0.08]]);
  },
  plants: [
    { id: 'rockland_pine', plant: 'slash_pine' },
    // below the tops that the laser saw, young trees fill the forest
    { id: 'gumbo_limbo', gap: 6.5, size: [0.3, 0.62], at: (x, z, h) => (h > 0.4 && hammock(x, z) ? 0.42 : 0) },
    { id: 'poisonwood', gap: 4.6, size: [0.3, 0.6], at: (x, z, h) => (h > 0.4 && hammock(x, z) ? 0.5 : 0) },
    ...['pine_snag', 'strangler_fig', 'white_mangrove', 'red_mangrove'].map((id) => ({ id })),
    { id: 'young_palm', plant: 'silver_palm', gap: 2.5, size: [0.6, 1.25], far: true, at: (x, z, h, n, veg) => (h > 0.36 && !hammock(x, z) ? 0.62 * low(veg) * smooth(-0.35, 0.25, n(x * 0.05, z * 0.05, 2)) : 0) },
    { id: 'silver_palm', gap: 4.6, size: [0.5, 0.95], far: true, at: (x, z, h, n, veg) => (h > 0.38 && !hammock(x, z) && veg > 1.4 && veg < 5 ? 0.42 * smooth(-0.3, 0.3, n(x * 0.03, z * 0.03, 2)) : 0) },
    { id: 'key_thatch_palm', gap: 4.4, size: [0.3, 0.7], far: true, at: (x, z, h, n, veg) => (h > 0.38 && veg > 1 ? 0.42 * smooth(-0.3, 0.3, n(x * 0.03 + 40, z * 0.03, 2)) : 0) },
    { id: 'saw_palmetto', gap: 3.1, size: [0.5, 0.9], far: true, at: (x, z, h, n) => (h > 0.5 && !hammock(x, z) ? 0.6 * smooth(0.12, 0.35, n(x * 0.025 + 80, z * 0.025, 2)) : 0) },
    { id: 'locustberry', gap: 3.0, size: [0.5, 1.15], at: (x, z, h, n, veg) => (h > 0.45 && !hammock(x, z) ? 0.5 * low(veg) * smooth(-0.15, 0.3, n(x * 0.05 + 11, z * 0.05, 2)) : 0) },
    { id: 'pineland_croton', gap: 2.6, size: [0.6, 1.1], at: (x, z, h, n, veg) => (h > 0.5 && !hammock(x, z) ? 0.4 * low(veg) * smooth(0, 0.35, n(x * 0.05 + 70, z * 0.05, 2)) : 0) },
    { id: 'caprock', gap: 3.2, size: [0.5, 1.25], stiff: true, at: (x, z, h, n, veg) => (h > 0.12 ? (veg > 0.3 ? 0.14 : 0.4) + 0.3 * smooth(0, 0.3, n(x * 0.06 + 20, z * 0.06, 2)) : 0) },
    { id: 'partridge_pea', gap: 1.9, size: [0.7, 1.3], at: (x, z, h, n) => (h > 0.4 && !hammock(x, z) ? 0.35 * smooth(0, 0.35, n(x * 0.07 + 33, z * 0.07, 2)) : 0) },
    { id: 'muhly_grass', gap: 1.6, size: [0.45, 0.85], at: (x, z, h, n, veg) => (h > 0.26 && !hammock(x, z) ? 0.62 * low(veg) * smooth(-0.3, 0.2, n(x * 0.05, z * 0.05 + 40, 2)) : 0) },
    { id: 'sawgrass', gap: 1.25, size: [0.55, 0.95], at: (x, z, h, n) => (h > -0.42 && h < 0.16 && near(x, z) > 60 ? 0.12 + 0.6 * smooth(-0.1, 0.25, n(x * 0.05 + 9, z * 0.05, 2)) : 0) },
    { id: 'southern_cattail', gap: 1.2, size: [0.6, 0.95], at: (x, z, h, n) => (h > -0.62 && h < -0.04 ? 0.6 * smooth(0.02, 0.25, n(x * 0.06 + 50, z * 0.06, 2)) : 0) },
    { id: 'giant_leather_fern', gap: 2.2, size: [0.5, 0.85], at: (x, z, h, n) => (h > -0.12 && h < 0.9 && near(x, z) < 54 ? 0.55 * smooth(-0.2, 0.1, n(x * 0.06, z * 0.06 + 7, 2)) : 0) },
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 14, bluegill: 6, atlantic_tarpon: 2, american_alligator: 1, florida_red_bellied_cooter: 3, florida_softshell_turtle: 1, southern_leopard_frog: 4, american_green_treefrog: 3, brown_anole: 6, green_anole: 2, green_iguana: 1, blue_land_crab: 3, florida_tree_snail: 2, key_deer: 2, marsh_rabbit: 2, raccoon: 1, white_crowned_pigeon: 2, red_bellied_woodpecker: 1, great_blue_heron: 1, great_egret: 1, green_heron: 1, anhinga: 1, osprey: 1, bald_eagle: 1, magnificent_frigatebird: 1, turkey_vulture: 1, common_green_darner: 3, blue_dasher: 5, eastern_pondhawk: 2, halloween_pennant: 5, zebra_longwing: 2, gulf_fritillary: 3 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'magnificent_frigatebird', way: 'fleet', n: 2, circles: true, away: [30, 75], every: [60, 150] },
    { id: 'white_crowned_pigeon', way: 'fleet', n: 3, away: [13, 45], pace: 14, every: [90, 240] },
    { id: 'turkey_vulture', way: 'fleet', n: 1, circles: true, away: [30, 75], every: [120, 300] },
    { id: 'halloween_pennant', way: 'bugs', n: 10, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'eastern_pondhawk', way: 'bugs', n: 3, over: 'grass', darts: true, sits: [3, 12], high: [0.15, 0.8] },
    { id: 'gulf_fritillary', way: 'bugs', n: 4, over: 'flowers', flutters: 0.9 },
    { id: 'zebra_longwing', way: 'bugs', n: 3, over: 'grass', flutters: 0.9, high: [0.4, 1.8] },
    { id: 'eastern_mosquitofish', way: 'school', n: 22, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
    { id: 'bluegill', way: 'school', n: 5, apart: 2.4, hover: [0.2, 0.9] },
  ],
  chorus: { day: ['white_crowned_pigeon', 'red_bellied_woodpecker', 'osprey', 'northern_cardinal', 'white_crowned_pigeon'], night: ['american_green_treefrog', 'southern_leopard_frog', 'common_nighthawk', 'great_blue_heron'] },
  lesson: ['The deer that need rain', 'Key deer live on a few low islands and nowhere else. About 700 to 800 are left. They drink rain that gathers in holes in the rock, and the rising sea makes this water salty. Cars kill more of them than anything else does. So drive slowly there, and never feed them. Deer that people feed come to the road.', 'key_deer'],
};
