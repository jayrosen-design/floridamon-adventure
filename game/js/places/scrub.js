// Archbold Biological Station on the Lake Wales Ridge: white sand, rosemary, dwarf oaks and a seasonal pond on what was once an island.
import { smooth } from '../util.js';
import { choose } from './trees.js';

export default {
  id: 'scrub',
  name: 'Florida Scrub',
  site: 'Archbold Biological Station, Lake Wales Ridge',
  line: 'An ancient island of white sand',
  at: [27.170, -81.359],
  animals: ['florida_scrub_jay', 'palamedes_swallowtail', 'pig_frog', 'common_green_darner'],
  start: { florida_scrub_jay: [-90, 40], palamedes_swallowtail: [-30, 40], pig_frog: [-21, 70], common_green_darner: [-40, 0] },
  notes: 'The trees of the wet hollows are bays, such as loblolly bay and sweetbay. The game shows southern magnolias in their place, close relatives of the sweetbay.',
  seed: 53,
  yaw: -1.9, // from the shore towards the white sand
  north: 0,
  city: [0.0, -1.0], // towards Lake Placid
  glow: 0.25,
  water: { deep: [0.050, 0.026, 0.008], absorb: [0.55, 0.85, 1.55], waves: 0, scum: 0.12, clear: 2 },
  ground: { dry: [0.80, 0.74, 0.62], sand: 1, white: [0.385, 0.368, 0.338], moss: [0.40, 0.42, 0.28] },
  grass: { tall: 0.85, short: 0.24, low: [0.072, 0.096, 0.034], high: [0.250, 0.262, 0.112], turf: [0.135, 0.146, 0.076] },
  weather: { clear: 5, cloudy: 4, mist: 1, rain: 2, storm: 3 },
  // On dry land the survey's mat (floating plants elsewhere) tells how thick the shrubs stand, 0 on the tracks.
  tree(h, t, x, z, r) {
    if (t > 4.2) return h < 0.75 ? choose(r, [['southern_magnolia', x < 0 && z < 40 ? 0.7 : 0.1], ['slash_pine', 0.9]]) : choose(r, [['sand_pine', 0.8], ['slash_pine', 0.2]]);
    return h < 0.4 ? 'saw_palmetto' : choose(r, [['myrtle_oak', 0.8], ['sand_pine', 0.2]]);
  },
  plants: [
    ...['sand_pine', 'slash_pine', 'southern_magnolia'].map((id) => ({ id })),
    { id: 'gopher_burrow', gap: 23, size: [0.85, 1.05], stiff: true, at: (x, z, h, n, veg, mat) => (mat > 0 && mat < 0.5 && h > 0.8 ? 0.9 : 0) },
    { id: 'florida_rosemary', gap: 1.6, size: [0.45, 1.0], far: true, at: (x, z, h, n, veg, mat) => (mat > 0.35 ? smooth(0.7, 1.4, h) * mat * (0.15 + smooth(-0.3, 0.05, n(x * 0.03, z * 0.03, 2))) : 0) },
    { id: 'myrtle_oak', gap: 2.1, size: [0.25, 0.56], far: true, tint: [0.50, 0.46, 0.56], at: (x, z, h, n, veg, mat) => (mat > 0.35 ? smooth(0.35, 0.9, h) * mat * (0.1 + smooth(0.12, -0.2, n(x * 0.03, z * 0.03, 2)) * 0.8) : 0) },
    { id: 'saw_palmetto', gap: 2.0, size: [0.45, 0.85], far: true, tint: [0.72, 0.76, 0.86], at: (x, z, h, n, veg, mat) => (mat > 0.3 && h > 0.35 ? mat * (0.08 + smooth(1.5, 0.6, h) * smooth(-0.1, 0.25, n(x * 0.05 + 30, z * 0.05, 2)) * 0.8) : 0) },
    { id: 'powderpuff_lichen', gap: 1.15, size: [0.7, 1.25], stiff: true, at: (x, z, h, n, veg, mat) => (mat > 0 && mat < 0.55 && h > 0.9 ? smooth(0, 0.3, n(x * 0.09, z * 0.09 + 60, 2)) * 0.8 : 0) },
    { id: 'prickly_pear', gap: 4.5, size: [0.5, 0.9], at: (x, z, h, n, veg, mat) => (mat > 0 && mat < 0.6 && h > 0.9 ? 0.10 : 0) },
    { id: 'wiregrass', gap: 1.6, size: [0.45, 0.8], at: (x, z, h, n, veg, mat) => (mat > 0 && h > 0.3 ? smooth(1.9, 0.6, h) * smooth(-0.15, 0.3, n(x * 0.05, z * 0.05 + 40, 2)) * 0.6 : 0) },
    { id: 'pickerelweed', gap: 1.5, size: [0.7, 1.1], at: (x, z, h, n) => (h > -0.42 && h < -0.03 ? smooth(0.05, 0.3, n(x * 0.05 + 70, z * 0.05, 2)) * 0.6 : 0) },
    { id: 'tickseed', gap: 1.7, size: [0.8, 1.2], at: (x, z, h, n) => (h > 0.02 && h < 0.45 ? smooth(0.05, 0.35, n(x * 0.05, z * 0.05 + 90, 2)) * 0.55 : 0) },
    { id: 'purple_thistle', gap: 4, size: [0.8, 1.15], at: (x, z, h, n, veg, mat) => (h > 0.12 && h < 0.7 ? smooth(0, 0.35, n(x * 0.04 + 12, z * 0.04, 2)) * 0.25 : mat > 0 && mat < 0.6 && h > 0.7 ? 0.05 : 0) }, // a few out in the sand, or a butterfly that strays there would starve
  ],
  /** How many of each live round the player. */
  fauna: { eastern_mosquitofish: 10, blue_dasher: 6, common_green_darner: 5, palamedes_swallowtail: 3, gulf_fritillary: 5, big_dipper_firefly: 10, eastern_lubber: 3, green_anole: 3, florida_scrub_lizard: 5, florida_sand_skink: 5, southern_leopard_frog: 5, pig_frog: 3, gopher_frog: 2, gopher_tortoise: 4, eastern_indigo_snake: 1, florida_mouse: 4, eastern_cottontail: 3, florida_scrub_jay: 6, northern_mockingbird: 2, eastern_kingbird: 2, great_blue_heron: 1, great_egret: 2, sandhill_crane: 2, swallow_tailed_kite: 1, red_tailed_hawk: 1, turkey_vulture: 2, white_tailed_deer: 3, raccoon: 2, bobcat: 1, halloween_pennant: 5, southern_carpenter_bee: 3, lovebug: 6, water_strider: 4, american_bird_grasshopper: 4, boat_tailed_grackle: 1 },
  /** The many: schools, flocks and insects, see crowd.js. */
  crowd: [
    { id: 'turkey_vulture', way: 'fleet', n: 9, circles: true, away: [30, 75] },
    { id: 'sandhill_crane', way: 'fleet', n: 6, away: [13, 45], pace: 11 },
    { id: 'eastern_kingbird', way: 'fleet', n: 6, loose: true, away: [8, 30], pace: 6 },
    { id: 'northern_mockingbird', way: 'sitters', n: 8, tall: 0.7 },
    { id: 'eastern_kingbird', way: 'sitters', n: 6, tall: 1 },
    { id: 'boat_tailed_grackle', way: 'flock', n: 9, away: [7, 22], ground: [0.1, 9] },
    { id: 'sandhill_crane', way: 'flock', n: 5, apart: 2.6, away: [15, 43] },
    { id: 'american_bird_grasshopper', way: 'hoppers', n: 26 },
    { id: 'gulf_fritillary', way: 'bugs', n: 20, over: 'flowers', flutters: 0.9 },
    { id: 'palamedes_swallowtail', way: 'bugs', n: 10, over: 'grass', flutters: 0.7, high: [0.4, 1.6] },
    { id: 'halloween_pennant', way: 'bugs', n: 20, over: 'grass', darts: true, sits: [3, 12] },
    { id: 'southern_carpenter_bee', way: 'bugs', n: 16, over: 'grass', high: [0.3, 1.3] },
    { id: 'lovebug', way: 'bugs', n: 40, over: 'grass', drifts: true, pairs: true, hangs: -0.4, high: [0.1, 1.2] },
    { id: 'big_dipper_firefly', way: 'bugs', n: 52, over: 'grass', high: [0.1, 1.6], roam: 4 },
    { id: 'water_strider', way: 'skaters', n: 14 },
    { id: 'eastern_mosquitofish', way: 'school', n: 34, of: 2, apart: 2.6, hang: [0.04, 0.2], thin: 0.4 },
  ],
  /** Who is heard by day and by night, near or far. */
  chorus: { day: ['florida_scrub_jay', 'eastern_towhee', 'northern_mockingbird', 'northern_bobwhite', 'red_tailed_hawk', 'eastern_towhee', 'florida_scrub_jay'], night: ['chuck_wills_widow', 'southern_cricket_frog', 'common_nighthawk', 'chuck_wills_widow', 'southern_leopard_frog'] },
  events: ['fire', 'helper'], // land managers burn the scrub in turns; biologists have followed its jay families for decades
  post: [156, -160], // where the biologists stand, beside the sand track
  /** What the place teaches at the end of a day: title, text, animal in the guide whose source is shown. */
  lesson: ['Scrub needs fire', 'When the sea was higher, this ridge was a chain of islands, and some of its plants and animals still live nowhere else. The oak scrub needs a fire about every 5 to 20 years, or the bushes close over the white sand. About 85 percent of the scrub on this ridge is gone, most of it turned into citrus groves and homes.', 'florida_scrub_jay'],
};
