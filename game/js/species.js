// Who lives here and how: where each animal goes, how fast, what it eats and when it wakes.
// way: a way of living of its own, from ways/: { think(life, c, player), step(life, c, dt, player) }. think returns true when it has decided; step moves the animal and replaces the usual walk, swim or flight.
// bed: a fish that keeps close to the bottom.
// scares: who flees from it although it does not eat them. seldom: how often one is there at all, as a share of days. buries: hides under sand when it rests.
// zone: lowest and highest land it stands on or swims over (metres, water at 0). far: how far from the player it is kept. feed: how much of a meal it is.
import { DRIFT, REEF } from './ways/reef.js';
import bask from './ways/bask.js';
import { climber, sitter } from './ways/trees.js';
import burrow from './ways/burrow.js';
import lookout from './ways/lookout.js';
import leans from './ways/hammerhead.js';
import { greets } from './ways/manatee.js';
import { herds } from './ways/bison.js';
import sandswim from './ways/sandswim.js';
import treetop from './ways/treetop.js';
import covey from './ways/covey.js';
import pecker from './ways/pecker.js';
import treeCrab from './ways/tree_crab.js';
import bat from './ways/bat.js';

const fish = (o) => ({ kind: 'fish', zone: [-9, -0.22], walk: 0.35, run: 2.4, sight: 2.2, far: 26, feed: 0.2, ...o });
const wader = (o) => ({ kind: 'bird', zone: [-0.42, 0.7], like: [-0.36, 0.02], walk: 0.4, run: 1.1, sight: 11, far: 62, feed: 0.5, reach: 0.75, bite: [0.28, 0.45], day: [6, 19.7], ...o });
const beast = (o) => ({ kind: 'walk', zone: [0.05, 9], walk: 0.9, run: 5.5, sight: 15, far: 80, feed: 0.9, reach: 0.9, day: [5.5, 20.5], ...o });
const bug = (o) => ({ kind: 'flit', zone: [-0.5, 9], walk: 0.8, run: 2.6, sight: 0.9, far: 20, feed: 0.12, day: [6.6, 19.3], ...o });
const soarer = (o) => ({ kind: 'soar', zone: [-9, 99], walk: 7, run: 13, sight: 60, far: 130, feed: 0.6, alt: [16, 34], day: [7, 19], ...o });
/** Plants that feed butterflies. */
export const FLOWERS = [
  'pickerelweed',
  'tickseed',
  'purple_thistle',
  'swamp_milkweed',
  'beach_sunflower',
  'duck_potato',
  'railroad_vine',
  'water_hyacinth',
  'spanish_needles',
  'locustberry',
  'pineland_croton',
  'partridge_pea',
];
/** Fish of the coral reef. hover: how far above the bottom, hang: how far below the surface, apart: how loose the school is (metres). grazes: picks at corals, sponges or seagrass. */
const reef = (o) => fish({ way: REEF, zone: [-9, -0.9], hover: [0.4, 1.6], day: [6, 19.6], ...o });
const SMALL_FISH = ['eastern_mosquitofish', 'bluegill', 'striped_mullet'];
const BUGS = ['blue_dasher', 'common_green_darner', 'palamedes_swallowtail', 'zebra_longwing', 'monarch', 'gulf_fritillary', 'big_dipper_firefly', 'halloween_pennant', 'eastern_pondhawk'];
// The eastern lubber is nobody's prey: it is poisonous, and birds and lizards learn to leave it alone.
const FROGS = ['pig_frog', 'southern_leopard_frog'];
const WADERS = ['great_blue_heron', 'great_egret', 'white_ibis', 'roseate_spoonbill', 'wood_stork'];

export const SPECIES = {
  american_alligator: { kind: 'walk', wet: true, zone: [-9, 0.8], like: [-2.4, 0.15], walk: 0.45, run: 2.6, swim: 0.7, dart: 3.2, sight: 11, far: 75, feed: 1, reach: 1.7, eats: ['florida_softshell_turtle', 'florida_cottonmouth', 'raccoon', 'marsh_rabbit', 'white_tailed_deer', 'north_american_river_otter', 'florida_gar', 'florida_bass', 'anhinga', 'purple_gallinule', 'blue_crab', 'striped_mullet', ...WADERS, ...FROGS], strike: 'bite', size: [0.62, 0.95], fearless: true },
  great_blue_heron: wader({ wings: 'great_blue_heron_flying', eats: [...SMALL_FISH, 'florida_bass', 'florida_gar', 'everglades_crayfish', 'florida_cottonmouth', 'marsh_rabbit', ...FROGS, 'american_alligator_young'], strike: 'strike', bite: [0, 0.2], reach: 0.95 }),
  pig_frog: { kind: 'walk', wet: true, zone: [-1.1, 0.4], like: [-0.35, 0.15], walk: 0.3, run: 1.4, swim: 0.35, dart: 1.3, sight: 2.4, far: 24, feed: 0.34, reach: 0.3, eats: [...BUGS, 'eastern_mosquitofish', 'everglades_crayfish'], strike: 'tongue', bite: [0, 0.25], day: [16, 9.5], size: [0.8, 1.05] },
  southern_leopard_frog: { kind: 'walk', wet: true, zone: [-1.0, 0.8], like: [-0.3, 0.3], walk: 0.24, run: 1.5, swim: 0.3, dart: 1.3, sight: 2.4, far: 22, feed: 0.3, reach: 0.25, eats: BUGS, bite: [0.2, 0.4], day: [16, 9.5] },
  great_egret: wader({ wings: 'great_egret_flying', eats: [...SMALL_FISH, 'everglades_crayfish', 'green_anole', ...FROGS] }),
  white_ibis: wader({ wings: 'white_ibis_flying', group: 5, eats: ['everglades_crayfish', 'sand_fiddler_crab'], reach: 0.5 }),
  snowy_egret: wader({ wings: 'snowy_egret_flying', group: 2, walk: 0.55, run: 1.3, sight: 9, far: 50, feed: 0.4, reach: 0.4, eats: ['eastern_mosquitofish', 'bay_anchovy'] }),
  boat_tailed_grackle: wader({ wings: 'boat_tailed_grackle_flying', group: 3, zone: [-0.08, 9], like: [0.02, 0.8], walk: 0.5, run: 1.4, sight: 9, far: 46, feed: 0.35, reach: 0.25, grazes: true, eats: ['florida_apple_snail', 'sand_fiddler_crab', 'american_bird_grasshopper'] }),
  roseate_spoonbill: wader({ wings: 'roseate_spoonbill_flying', group: 3, eats: ['eastern_mosquitofish', 'everglades_crayfish'], reach: 0.6 }),
  wood_stork: wader({ wings: 'wood_stork_flying', group: 2, eats: [...SMALL_FISH, 'everglades_crayfish'] }),
  sandhill_crane: wader({ wings: 'sandhill_crane_flying', group: 2, zone: [-0.2, 1.4], like: [0.05, 0.9], eats: ['southern_leopard_frog', 'green_anole'], sight: 13 }),
  brown_pelican: wader({ wings: 'brown_pelican_flying', group: 4, zone: [-0.15, 1.2], like: [0.1, 0.8], eats: ['striped_mullet'], sight: 12, flyer: 0.65 }),
  laughing_gull: wader({ wings: 'laughing_gull_flying', group: 5, zone: [-0.1, 1.6], like: [0.05, 0.9], eats: ['atlantic_ghost_crab', 'sand_fiddler_crab', 'eastern_mosquitofish'], sight: 6, flyer: 0.45, reach: 0.3 }),
  anhinga: { kind: 'walk', wet: true, zone: [-1.8, 0.5], like: [-0.3, 0.3], walk: 0.3, run: 0.9, swim: 0.6, dart: 2.2, sight: 8, far: 50, feed: 0.5, reach: 0.6, eats: ['bluegill', 'eastern_mosquitofish'], bite: [0.3, 0.5], day: [6, 19.7] },
  purple_gallinule: { kind: 'walk', wet: true, afloat: true, zone: [-1.5, 0.4], like: [-0.4, 0.05], walk: 0.3, run: 1.6, swim: 0.35, dart: 1.6, sight: 7, far: 45, feed: 0.4, reach: 0.4, eats: ['florida_apple_snail'], grazes: true, day: [6, 19.7] },
  sanderling: { kind: 'walk', group: 6, zone: [-0.06, 0.5], like: [0.0, 0.18], walk: 1.0, run: 3.4, sight: 5, far: 50, feed: 0.25, reach: 0.2, eats: [], grazes: true, day: [5.8, 20.2] },
  bald_eagle: soarer({ eats: ['florida_bass', 'bluegill', 'striped_mullet', 'marsh_rabbit', 'purple_gallinule'] }),
  osprey: soarer({ wings: 'osprey_flying', eats: ['florida_bass', 'bluegill', 'striped_mullet', 'florida_gar'], alt: [11, 24] }),
  turkey_vulture: soarer({ eats: [], alt: [22, 45] }),
  swallow_tailed_kite: soarer({ eats: ['blue_dasher', 'common_green_darner', 'green_anole', 'southern_leopard_frog'], alt: [12, 26] }),
  // waits on a high twig and darts out at insects in the air; butterflies that taste bad are left alone
  purple_martin: { kind: 'hawk', zone: [-9, 9], walk: 6.5, run: 8, sight: 14, far: 60, feed: 0.3, eats: ['blue_dasher', 'common_green_darner', 'halloween_pennant', 'eastern_pondhawk'], day: [6, 19.8] },
  eastern_kingbird: { kind: 'hawk', zone: [-9, 9], walk: 4.5, run: 5.5, sight: 13, far: 46, feed: 0.4, eats: ['palamedes_swallowtail', 'blue_dasher', 'common_green_darner', 'halloween_pennant', 'eastern_pondhawk', 'southern_carpenter_bee'], day: [6.2, 19.6] },
  white_tailed_deer: beast({ zone: [-0.24, 9], like: [0.1, 1.4], group: 3, eats: [], grazes: true, run: 9, sight: 19, size: [0.75, 0.95] }),
  florida_panther: beast({ like: [0.2, 2], walk: 1.0, run: 9.5, sight: 26, eats: ['white_tailed_deer', 'raccoon', 'marsh_rabbit', 'american_alligator_young'], day: [17, 9], reach: 1.4, far: 110 }),
  raccoon: beast({ zone: [-0.14, 9], like: [0.0, 1.2], walk: 0.55, run: 4, eats: ['everglades_crayfish', 'atlantic_ghost_crab', 'sand_fiddler_crab', 'florida_apple_snail', ...FROGS], day: [16, 9], far: 60, sight: 11, feed: 0.7, reach: 0.6 }),
  marsh_rabbit: beast({ wet: true, zone: [-1.8, 3], like: [0.02, 0.8], walk: 0.5, run: 5, swim: 0.6, dart: 1.6, eats: [], grazes: true, far: 46, sight: 9, feed: 0.55 }),
  north_american_river_otter: beast({ wet: true, zone: [-3, 0.7], like: [-1.6, 0.1], walk: 0.8, run: 3.5, swim: 1.3, dart: 3.2, eats: ['bluegill', 'florida_bass', 'everglades_crayfish', 'striped_mullet', 'florida_softshell_turtle', ...FROGS], strike: 'bite', bite: [0.1, 0.4], group: 2, far: 60, sight: 10, feed: 0.7, reach: 0.6 }),
  american_bison: beast({ way: herds, zone: [-0.1, 9], like: [0.15, 1.2], group: 6, walk: 0.55, run: 5, eats: [], grazes: true, sight: 12, far: 130, feed: 1, fearless: true }),
  florida_cracker_horse: beast({ zone: [-0.1, 9], like: [0.15, 1.2], group: 4, walk: 0.8, run: 7, eats: [], grazes: true, sight: 18, far: 130, feed: 1, fearless: true }),
  florida_gar: fish({ zone: [-9, -0.45], walk: 0.3, run: 3, far: 34, feed: 0.55, eats: ['eastern_mosquitofish', 'bluegill', 'everglades_crayfish'], reach: 0.4, size: [0.7, 1.05] }),
  florida_bass: fish({ zone: [-9, -0.5], run: 3.2, far: 32, feed: 0.55, eats: ['eastern_mosquitofish', 'bluegill', 'everglades_crayfish', 'pig_frog', 'southern_leopard_frog'], reach: 0.3, size: [0.6, 1.05] }),
  bluegill: fish({ group: 4, zone: [-9, -0.3], feed: 0.3, eats: ['blue_dasher'], reach: 0.12 }),
  eastern_mosquitofish: fish({ group: 8, zone: [-9, -0.1], walk: 0.16, run: 1.3, sight: 0.9, far: 16, feed: 0.1, top: true, size: [0.8, 1.3] }),
  striped_mullet: fish({ group: 6, zone: [-9, -0.17], like: [-0.75, -0.19], walk: 0.5, run: 3.4, far: 40, feed: 0.4, leaps: true }),
  spotted_seatrout: fish({ group: 4, zone: [-9, -0.7], walk: 0.5, run: 3.2, far: 40, feed: 0.42, eats: ['eastern_mosquitofish'], reach: 0.2 }),
  bull_shark: fish({ zone: [-9, -1.15], walk: 1.4, run: 5.6, rush: 6, far: 110, sight: 15, feed: 1, eats: ['striped_mullet', 'spotted_seatrout', 'spotted_eagle_ray', 'bottlenose_dolphin'], strike: 'bite', bite: [0.1, 0.45], reach: 1.05, fearless: true, size: [0.8, 0.95] }),
  // hunts alone, and on most days none is about. It swims leaning to one side: ways/hammerhead.js
  great_hammerhead: fish({ way: leans, seldom: 0.35, zone: [-9, -1.3], like: [-9, -2.6], walk: 1.0, run: 6.2, rush: 6, far: 120, sight: 14, feed: 1, eats: ['southern_stingray', 'spotted_eagle_ray', 'nurse_shark', 'nassau_grouper', 'atlantic_tarpon'], scares: ['great_barracuda', 'gray_snapper', 'yellowtail_snapper', 'french_grunt', 'atlantic_blue_tang', 'stoplight_parrotfish', 'reef_silverside', 'striped_mullet', 'green_sea_turtle', 'hawksbill_sea_turtle', 'loggerhead_sea_turtle'], strike: 'bite', bite: [0.1, 0.5], reach: 1.5, fearless: true, size: [0.75, 0.95] }),
  atlantic_tarpon: fish({ group: 2, zone: [-9, -0.9], like: [-9, -1.3], walk: 0.8, run: 6, far: 75, sight: 6, feed: 1, eats: ['striped_mullet', 'gray_snapper', 'bluegill', 'eastern_mosquitofish'], reach: 0.4, breathes: true, size: [0.55, 0.9] }), // it also gulps air at the surface. Hurricanes carried some into the Blue Hole
  spotted_eagle_ray: fish({ zone: [-9, -1.6], walk: 0.9, run: 5.4, far: 80, sight: 7, feed: 1, size: [0.7, 0.9] }),
  bottlenose_dolphin: fish({ group: 3, zone: [-9, -1.9], walk: 1.8, run: 6, far: 130, sight: 6, feed: 1, eats: ['striped_mullet', 'spotted_seatrout'], strike: 'bite', reach: 0.8, breathes: true, fearless: true }),
  florida_manatee: fish({ way: greets, group: 2, zone: [-9, -0.98], walk: 0.4, run: 1.6, far: 80, sight: 3, feed: 1, breathes: true, fearless: true, size: [0.8, 1] }),
  loggerhead_sea_turtle: fish({ zone: [-9, -1.3], walk: 0.5, run: 2, far: 90, sight: 4, feed: 1, breathes: true, size: [0.62, 0.72] }),
  green_sea_turtle: reef({ zone: [-9, -1.2], hover: [0.5, 2.4], walk: 0.6, run: 2.2, far: 80, sight: 4.5, feed: 1, roam: 16, grazes: true, breathes: true, size: [0.5, 0.75] }),
  hawksbill_sea_turtle: reef({ zone: [-9, -1.2], hover: [0.5, 2], walk: 0.5, run: 2, far: 70, sight: 4.5, feed: 1, roam: 14, grazes: true, breathes: true, size: [0.45, 0.6] }),
  nurse_shark: reef({ zone: [-9, -1.4], hover: [0.05, 0.7], walk: 0.55, run: 2.4, far: 70, sight: 4, feed: 1, roam: 20, eats: ['caribbean_spiny_lobster', 'queen_conch'], reach: 0.9, day: [18.6, 7.5], fearless: true, size: [0.7, 0.95] }),
  great_barracuda: reef({ zone: [-9, -1.6], hang: [0.8, 2.6], walk: 0.5, run: 6, far: 60, sight: 7, feed: 0.8, roam: 16, eats: ['atlantic_blue_tang', 'stoplight_parrotfish', 'striped_mullet'], reach: 0.5, nosy: true, size: [0.65, 0.95] }),
  stoplight_parrotfish: reef({ group: 3, zone: [-9, -0.7], hover: [0.4, 1.7], walk: 0.42, run: 3, sight: 2.6, far: 25, feed: 0.4, apart: 1.6, grazes: true, size: [0.7, 1.05] }),
  queen_angelfish: reef({ hover: [0.4, 1.3], walk: 0.28, sight: 2.2, far: 25, feed: 0.35, grazes: true, size: [0.8, 1] }),
  french_angelfish: reef({ group: 2, hover: [0.6, 2.2], walk: 0.28, sight: 2, far: 26, feed: 0.4, apart: 0.7, grazes: true, size: [0.8, 1] }),
  foureye_butterflyfish: reef({ group: 2, hover: [0.3, 1.0], walk: 0.26, run: 1.8, sight: 1.6, far: 22, feed: 0.16, apart: 0.35, roam: 5, grazes: true }),
  atlantic_blue_tang: reef({ group: 12, zone: [-9, -0.6], hover: [0.7, 3.2], walk: 0.6, run: 3.2, sight: 2.4, far: 26, feed: 0.28, apart: 2.2, roam: 14, grazes: true, size: [0.75, 1.05] }),
  // small fish of shoals: most of them are members of the crowd (crowd.js)
  yellowtail_snapper: reef({ group: 4, zone: [-9, -1], hang: [0.8, 3], walk: 0.55, run: 3.8, sight: 2.4, far: 28, feed: 0.35, apart: 1.6, roam: 12, eats: ['reef_silverside'], reach: 0.15, size: [0.6, 1] }),
  french_grunt: reef({ group: 6, hover: [0.25, 1], walk: 0.15, run: 2.8, sight: 2, far: 24, feed: 0.25, apart: 0.5, roam: 3, grazes: true, size: [0.75, 1.05] }),
  sergeant_major: reef({ group: 5, zone: [-9, -0.6], hover: [0.5, 2.4], walk: 0.28, run: 2.4, sight: 1.6, far: 22, feed: 0.18, apart: 0.7, roam: 5, grazes: true, size: [0.7, 1.05] }),
  blue_chromis: reef({ group: 6, hover: [0.7, 2.4], walk: 0.25, run: 2.2, sight: 1.4, far: 20, feed: 0.12, apart: 0.6, roam: 4, size: [0.7, 1.05] }),
  bluehead: reef({ group: 6, hover: [0.15, 0.9], walk: 0.3, run: 2.2, sight: 1.3, far: 20, feed: 0.12, apart: 0.6, roam: 5, grazes: true, size: [0.65, 1.05] }),
  reef_silverside: reef({ group: 10, zone: [-9, -0.4], hover: [0.4, 1.8], walk: 0.2, run: 2, sight: 1.2, far: 18, feed: 0.06, apart: 0.25, roam: 5, size: [0.75, 1.1] }),
  gray_snapper: fish({ group: 4, zone: [-9, -0.45], like: [-9, -0.6], bed: true, walk: 0.25, run: 3.4, sight: 2.6, far: 28, feed: 0.38, eats: ['pinfish'], reach: 0.15, size: [0.6, 1] }),
  pinfish: fish({ group: 6, zone: [-9, -0.3], like: [-2, -0.35], bed: true, walk: 0.3, run: 2.6, sight: 1.6, far: 24, feed: 0.2, size: [0.7, 1.1] }),
  bay_anchovy: fish({ group: 12, zone: [-9, -0.3], walk: 0.2, run: 1.8, sight: 1, far: 18, feed: 0.05, top: true, size: [0.75, 1.1] }),
  nassau_grouper: reef({ hover: [0.6, 1.2], walk: 0.3, run: 3.4, sight: 3.5, far: 36, feed: 0.6, roam: 6, eats: ['atlantic_blue_tang', 'foureye_butterflyfish', 'caribbean_spiny_lobster'], reach: 0.35, size: [0.8, 1.05] }),
  goliath_grouper: reef({ zone: [-9, -2.6], hover: [1.0, 1.7], walk: 0.4, run: 2.6, sight: 3, far: 60, feed: 1, roam: 7, eats: ['caribbean_spiny_lobster', 'stoplight_parrotfish'], reach: 0.7, fearless: true, size: [0.8, 1] }),
  green_moray: reef({ hover: [0.1, 0.4], den: true, walk: 0.4, run: 2, sight: 2.5, far: 30, feed: 0.6, eats: ['caribbean_reef_octopus', 'caribbean_spiny_lobster', 'stoplight_parrotfish'], reach: 0.5, day: [18.8, 6], fearless: true, size: [0.65, 0.9] }),
  southern_stingray: reef({ zone: [-9, -1.4], hover: [0.05, 0.5], flat: true, buries: true, walk: 0.6, run: 4.6, sight: 6.5, far: 55, feed: 0.8, roam: 14, eats: ['queen_conch'], grazes: true, reach: 0.4, size: [0.55, 0.85] }),
  moon_jelly: fish({ way: DRIFT, zone: [-9, -1.6], walk: 0.05, run: 0.05, far: 26, feed: 0.05, fearless: true, size: [0.7, 1.2] }),
  caribbean_reef_octopus: { kind: 'walk', deep: true, zone: [-9, -0.8], walk: 0.1, run: 1.6, sight: 3, far: 30, feed: 0.4, reach: 0.4, eats: ['caribbean_spiny_lobster', 'foureye_butterflyfish'], day: [19, 6], size: [0.8, 1.1] },
  caribbean_spiny_lobster: { kind: 'walk', deep: true, group: 2, zone: [-9, -0.8], walk: 0.09, run: 2, sight: 1.8, far: 26, feed: 0.4, reach: 0.15, eats: ['long_spined_urchin'], grazes: true, day: [18.8, 6.2], size: [0.8, 1.1] },
  queen_conch: { kind: 'walk', deep: true, zone: [-9, -0.9], walk: 0.02, run: 0.03, sight: 0.4, far: 28, feed: 0.4, eats: [], grazes: true, fearless: true, size: [0.8, 1.15] },
  long_spined_urchin: { kind: 'walk', deep: true, group: 3, zone: [-9, -0.6], walk: 0.016, run: 0.03, sight: 0.6, far: 22, feed: 0.2, eats: [], day: [18.5, 6.5], fearless: true, size: [0.75, 1.1] },
  magnificent_frigatebird: soarer({ walk: 8, alt: [20, 45], eats: [] }),
  florida_softshell_turtle: { kind: 'walk', wet: true, zone: [-3, 0.5], like: [-1.2, 0.1], walk: 0.15, run: 0.9, swim: 0.3, dart: 1.3, sight: 7, far: 44, feed: 0.65, reach: 0.4, eats: ['florida_apple_snail', 'everglades_crayfish', 'eastern_mosquitofish'], day: [6.5, 20], size: [0.6, 0.85] },
  gopher_tortoise: { kind: 'walk', zone: [0.4, 9], walk: 0.08, run: 0.2, sight: 5, far: 55, feed: 0.8, reach: 0.4, eats: [], grazes: true, day: [7.5, 19], fearless: true },
  florida_cottonmouth: { kind: 'walk', wet: true, zone: [-1, 0.6], like: [-0.2, 0.25], walk: 0.12, run: 1.3, swim: 0.35, dart: 1.4, sight: 4, far: 40, feed: 0.55, reach: 0.4, eats: [...FROGS, 'bluegill', 'eastern_mosquitofish', 'green_anole', 'marsh_rabbit'], day: [8, 23], size: [1.2, 1.7] },
  green_anole: { kind: 'walk', zone: [0.05, 9], walk: 0.2, run: 1.7, sight: 1.6, far: 20, feed: 0.16, reach: 0.12, eats: BUGS, day: [7.5, 19] },
  everglades_crayfish: { kind: 'walk', deep: true, zone: [-1.2, 0.04], like: [-0.7, -0.04], walk: 0.05, run: 0.9, sight: 1.1, far: 24, feed: 0.24, reach: 0.1, eats: [], grazes: true },
  florida_apple_snail: { kind: 'walk', deep: true, zone: [-1.0, -0.02], like: [-0.6, -0.05], walk: 0.008, run: 0.012, sight: 0.4, far: 26, feed: 0.2, eats: [], grazes: true, fearless: true, size: [0.6, 0.9] },
  atlantic_ghost_crab: { kind: 'walk', zone: [0.05, 2.2], like: [0.1, 0.8], walk: 0.3, run: 2, sight: 3.5, far: 30, feed: 0.25, reach: 0.1, eats: [], grazes: true, day: [15.5, 10] },
  sand_fiddler_crab: { kind: 'walk', digs: true, group: 6, zone: [-0.08, 0.25], like: [-0.04, 0.14], walk: 0.12, run: 0.9, sight: 2.2, far: 18, feed: 0.12, eats: [], grazes: true, day: [6.5, 20] },
  eastern_lubber: { kind: 'walk', zone: [0.0, 3], like: [0.02, 0.9], walk: 0.03, run: 0.35, sight: 0.6, far: 18, feed: 0.26, eats: [], grazes: true, day: [6, 20.5], size: [0.5, 0.8] },
  blue_dasher: bug({ over: 'water', walk: 1.4, run: 5, sight: 1.0, high: [0.25, 1.1] }),
  common_green_darner: bug({ over: 'water', walk: 1.8, run: 6, sight: 1.2, high: [0.4, 1.8], feed: 0.16 }),
  palamedes_swallowtail: bug({ over: 'flowers', walk: 1.2, run: 3 }),
  zebra_longwing: bug({ over: 'flowers' }),
  halloween_pennant: bug({ over: 'grass', walk: 1.4, run: 5, sight: 1.0, high: [0.4, 1.3] }),
  eastern_pondhawk: bug({ over: 'grass', walk: 1.3, run: 5, sight: 1.0, high: [0.15, 0.8] }),
  southern_carpenter_bee: bug({ over: 'flowers', walk: 1.6, run: 4 }),
  lovebug: bug({ over: 'grass', walk: 0.3, run: 0.5, feed: 0.05 }),
  water_strider: { kind: 'walk', wet: true, afloat: true, zone: [-1.4, 0], like: [-0.8, -0.03], walk: 0.1, run: 0.7, swim: 0.1, dart: 0.8, sight: 0.5, far: 14, feed: 0.05 },
  whirligig_beetle: { kind: 'walk', wet: true, afloat: true, zone: [-1.4, 0], like: [-0.8, -0.05], walk: 0.15, run: 0.5, swim: 0.15, dart: 0.6, sight: 0.5, far: 14, feed: 0.05 },
  monarch: bug({ over: 'flowers', walk: 1.0 }),
  gulf_fritillary: bug({ over: 'flowers', walk: 1.0 }),
  big_dipper_firefly: bug({ over: 'grass', walk: 0.35, run: 0.9, high: [0.15, 1.4], day: [19.4, 5.2], feed: 0.08, glows: true, far: 24 }),
  peninsula_cooter: { kind: 'walk', way: bask, wet: true, zone: [-5, 0.4], like: [-2.2, -0.3], walk: 0.1, run: 0.5, swim: 0.32, dart: 1.6, sight: 6, far: 50, feed: 0.65, reach: 0.3, eats: [], grazes: true, day: [6.5, 20], size: [0.75, 1.05] },
  florida_red_bellied_cooter: { kind: 'walk', way: bask, wet: true, zone: [-5, 0.4], like: [-2.2, -0.3], walk: 0.1, run: 0.5, swim: 0.32, dart: 1.6, sight: 6, far: 50, feed: 0.65, reach: 0.3, eats: [], grazes: true, day: [6.5, 20], size: [0.75, 1.05] },
  loggerhead_musk_turtle: { kind: 'walk', deep: true, zone: [-3, -0.1], like: [-1.6, -0.3], walk: 0.05, run: 0.5, sight: 2.5, far: 30, feed: 0.35, reach: 0.15, eats: ['florida_apple_snail', 'everglades_crayfish'], day: [5, 23] },
  redear_sunfish: fish({ group: 3, zone: [-9, -0.4], feed: 0.32, eats: ['florida_apple_snail'], reach: 0.12 }),
  double_crested_cormorant: { kind: 'walk', way: bask, wet: true, zone: [-6, 0.5], like: [-3, -0.4], walk: 0.25, run: 0.9, swim: 0.6, dart: 2.4, sight: 8, far: 60, feed: 0.5, reach: 0.6, eats: ['bluegill', 'redear_sunfish', 'striped_mullet'], bite: [0.3, 0.5], day: [6, 19.7] },
  wood_duck: { kind: 'walk', wet: true, afloat: true, group: 3, zone: [-3, 0.6], like: [-1, 0.1], walk: 0.3, run: 1.4, swim: 0.4, dart: 1.9, sight: 9, far: 55, feed: 0.45, reach: 0.3, eats: [], grazes: true, day: [5.8, 20.2] },
  limpkin: wader({ eats: ['florida_apple_snail'], run: 1.6, sight: 7, far: 50, day: [5, 21.5] }),
  // the swamp forest: hunters on branches, climbers on trunks, and who walks below
  barred_owl: { kind: 'bird', way: sitter, wings: 'barred_owl_flying', zone: [-9, 9], perch: [2, 14], walk: 6, run: 8.5, sight: 15, far: 75, feed: 0.5, eats: [...FROGS, 'american_green_treefrog', 'everglades_crayfish'], fearless: true, day: [17.5, 8.5] },
  red_shouldered_hawk: { kind: 'bird', way: sitter, wings: 'red_shouldered_hawk_flying', zone: [-9, 9], perch: [2, 16], walk: 7, run: 10, sight: 18, far: 80, feed: 0.5, eats: [...FROGS, 'american_green_treefrog', 'everglades_crayfish', 'green_anole', 'florida_cottonmouth'], fearless: true, day: [6.3, 19.4] },
  pileated_woodpecker: { kind: 'bird', way: climber, wings: 'pileated_woodpecker_flying', zone: [-9, 9], climb: [1.2, 8], drums: true, walk: 0.5, fly: 7.5, sight: 7, far: 70, feed: 0.4, eats: [], day: [6.2, 19.6] },
  american_green_treefrog: { kind: 'walk', way: climber, flat: true, zone: [-9, 9], like: [-0.7, 0.3], climb: [0.25, 1.9], walk: 0.12, run: 1, sight: 1.2, far: 20, feed: 0.22, reach: 0.35, eats: BUGS, day: [18.5, 7.5], size: [0.9, 1.2] },
  florida_black_bear: beast({ zone: [-0.4, 9], like: [0.02, 9], walk: 0.8, run: 8, sight: 14, eats: [], grazes: true, day: [5, 21.5], far: 110, feed: 1 }),
  florida_box_turtle: { kind: 'walk', zone: [0.02, 9], like: [0.08, 9], walk: 0.05, run: 0.12, sight: 3, far: 36, feed: 0.4, reach: 0.15, eats: [], grazes: true, day: [7, 19] },
  six_spotted_fishing_spider: { kind: 'walk', wet: true, afloat: true, zone: [-1.4, 0.12], like: [-0.7, -0.03], walk: 0.05, run: 0.9, swim: 0.05, dart: 1.1, sight: 1, far: 14, feed: 0.12, reach: 0.09, eats: ['eastern_mosquitofish', 'blue_dasher'], bite: [0.1, 0.3] },
  american_bird_grasshopper: { kind: 'walk', zone: [0.05, 9], like: [0.3, 9], walk: 0.12, run: 1.9, sight: 0.8, far: 24, feed: 0.2, eats: [], grazes: true, day: [6, 20] },
  florida_scrub_jay: { kind: 'bird', way: lookout, wings: 'florida_scrub_jay_flying', group: 6, zone: [0.1, 9], like: [0.6, 9], walk: 0.4, run: 1.3, sight: 15, far: 50, feed: 0.4, reach: 0.25, eats: ['florida_scrub_lizard', 'green_anole'], grazes: true, bite: [0.1, 0.25], day: [6, 20] },
  northern_mockingbird: { kind: 'bird', way: lookout, wings: 'northern_mockingbird_flying', zone: [0.05, 9], like: [0.3, 9], walk: 0.4, run: 1.3, sight: 12, far: 50, feed: 0.35, reach: 0.2, grazes: true, day: [5.6, 20] },
  red_winged_blackbird: { kind: 'bird', way: lookout, wings: 'red_winged_blackbird_flying', zone: [-0.4, 9], like: [-0.2, 1.2], walk: 0.4, run: 1.2, sight: 10, far: 46, feed: 0.3, reach: 0.2, grazes: true, day: [5.8, 19.8] },
  red_tailed_hawk: soarer({ way: treetop, wings: 'red_tailed_hawk_flying', eats: ['eastern_cottontail', 'marsh_rabbit', 'florida_mouse', 'eastern_indigo_snake', 'florida_cottonmouth', 'florida_scrub_jay', 'northern_mockingbird'], alt: [14, 28] }),
  great_horned_owl: { kind: 'bird', way: sitter, wings: 'great_horned_owl_flying', zone: [-9, 9], perch: [2, 14], walk: 6, run: 9, sight: 16, far: 80, feed: 0.5, eats: ['marsh_rabbit'], fearless: true, day: [19.5, 6.2] },
  bobcat: beast({ like: [0.2, 9], walk: 0.8, run: 8, sight: 20, eats: ['eastern_cottontail', 'marsh_rabbit', 'florida_mouse', 'florida_scrub_jay', 'northern_mockingbird'], day: [17, 9.5], reach: 0.9, far: 90 }),
  eastern_cottontail: beast({ way: burrow, like: [0.3, 9], walk: 0.5, run: 6, eats: [], grazes: true, far: 46, sight: 9, feed: 0.55 }),
  florida_mouse: beast({ way: burrow, like: [0.5, 9], walk: 0.3, run: 2.4, eats: [], grazes: true, far: 30, sight: 5, feed: 0.25, reach: 0.15, day: [19, 6.4] }),
  eastern_indigo_snake: { kind: 'walk', way: burrow, zone: [0.0, 9], walk: 0.2, run: 1.1, sight: 6, far: 46, feed: 0.6, reach: 0.45, eats: [...FROGS, 'gopher_frog', 'florida_mouse', 'florida_cottonmouth'], day: [7.5, 18.6] },
  florida_scrub_lizard: { kind: 'walk', way: burrow, zone: [0.3, 9], like: [0.6, 9], walk: 0.2, run: 2, sight: 2.2, far: 20, feed: 0.16, reach: 0.12, eats: [], grazes: true, day: [7.5, 19] },
  florida_sand_skink: { kind: 'walk', way: sandswim, zone: [0.5, 9], like: [0.8, 9], walk: 0.05, run: 0.4, sight: 0.7, far: 14, feed: 0.12, eats: [], grazes: true },
  gopher_frog: { kind: 'walk', way: burrow, wet: true, zone: [-0.6, 9], like: [0.4, 9], walk: 0.24, run: 1.5, swim: 0.3, dart: 1.2, sight: 2.4, far: 24, feed: 0.3, reach: 0.25, eats: BUGS, bite: [0.2, 0.4], day: [18.8, 7] },
  // the longleaf forest: woodpeckers and warblers that live on trunks, quail that burst into the air, and who hunts there
  red_cockaded_woodpecker: { kind: 'bird', way: pecker, zone: [-9, 9], like: [0.3, 9], group: 4, sight: 6, far: 60, feed: 0.3, trunks: ['longleaf_pine', 'cavity_pine'], roost: 'cavity_pine', eats: [], day: [6.3, 20] },
  red_headed_woodpecker: { kind: 'bird', way: pecker, zone: [-9, 9], like: [0.3, 9], group: 2, sight: 6, far: 60, feed: 0.35, trunks: ['longleaf_pine', 'slash_pine'], eats: [], day: [6.2, 19.9] },
  pine_warbler: { kind: 'bird', way: pecker, zone: [-9, 9], like: [0.2, 9], sight: 4, far: 40, feed: 0.2, trunks: ['longleaf_pine', 'slash_pine'], eats: [], day: [6, 19.8] },
  northern_bobwhite: { kind: 'walk', way: covey, zone: [0.1, 9], like: [0.2, 9], group: 2, walk: 0.35, run: 2.2, sight: 7, far: 44, feed: 0.4, eats: [], grazes: true, day: [5.8, 19.8] },
  gray_fox: beast({ zone: [0.02, 9], like: [0.3, 9], walk: 0.8, run: 7.5, sight: 14, far: 80, eats: ['marsh_rabbit', 'northern_bobwhite'], day: [18, 8.5], reach: 0.6, bite: [0.1, 0.4], feed: 0.7 }),
  shermans_fox_squirrel: beast({ zone: [0.12, 9], like: [0.4, 9], walk: 0.6, run: 5, sight: 8, far: 50, feed: 0.45, eats: [], grazes: true, day: [6.5, 19.3] }),
  eastern_diamondback_rattlesnake: { kind: 'walk', zone: [0.1, 9], like: [0.3, 9], walk: 0.1, run: 0.9, sight: 5, far: 50, feed: 0.6, reach: 0.5, eats: ['marsh_rabbit', 'shermans_fox_squirrel'], fearless: true, day: [7, 21] },
  virginia_opossum: beast({ like: [0.3, 9], walk: 0.35, run: 1.9, eats: [], grazes: true, far: 50, sight: 6, feed: 0.5, reach: 0.4, day: [19, 6.3] }), // this one and the next two come with the tortoise you play (heroes/gopher_tortoise.js)
  beach_mouse: beast({ way: burrow, like: [0.5, 9], walk: 0.3, run: 2.4, eats: [], grazes: true, far: 30, sight: 5, feed: 0.25, reach: 0.15, day: [19, 6.4] }),
  coyote: beast({ zone: [0.02, 9], like: [0.3, 9], walk: 1.0, run: 9, sight: 20, far: 100, eats: ['eastern_cottontail', 'marsh_rabbit', 'florida_mouse', 'gopher_tortoise'], day: [16, 11], reach: 0.7, bite: [0.1, 0.4], feed: 0.8 }),
  // from Asia, let loose by people; the marsh rabbit you play in the Everglades brings it in (heroes/marsh_rabbit.js)
  burmese_python: { kind: 'walk', wet: true, zone: [-1.2, 2], like: [-0.2, 0.4], walk: 0.1, run: 1.7, swim: 0.35, dart: 1.6, sight: 5, far: 44, feed: 1, reach: 0.7, eats: ['marsh_rabbit', 'raccoon', 'white_ibis', 'great_egret'], fearless: true, day: [17, 9] },
  // the Ten Thousand Islands
  american_crocodile: { kind: 'walk', wet: true, zone: [-9, 0.9], like: [-1.7, 0.3], walk: 0.4, run: 2.4, swim: 0.7, dart: 3.1, sight: 11, far: 90, feed: 1, reach: 1.5, eats: ['striped_mullet', 'common_snook', 'sheepshead', 'blue_crab', 'raccoon', 'north_american_river_otter', 'double_crested_cormorant', 'brown_pelican', 'green_heron', ...WADERS], strike: 'bite', size: [0.62, 0.95], fearless: true },
  smalltooth_sawfish: fish({ bed: true, zone: [-9, -0.5], like: [-1.3, -0.5], walk: 0.4, run: 3, sight: 3.5, far: 60, feed: 0.9, eats: ['eastern_mosquitofish', 'striped_mullet'], reach: 0.4, size: [0.3, 0.5] }), // young ones: the mangroves are their nursery
  common_snook: fish({ group: 2, zone: [-9, -0.45], like: [-1.7, -0.45], walk: 0.4, run: 3.8, sight: 2.8, far: 38, feed: 0.5, eats: ['eastern_mosquitofish'], reach: 0.25, size: [0.55, 0.95] }),
  sheepshead: fish({ group: 3, zone: [-9, -0.4], like: [-1.6, -0.4], walk: 0.3, run: 2.8, far: 30, feed: 0.4, eats: ['blue_crab'], reach: 0.12, size: [0.65, 1] }),
  blue_crab: { kind: 'walk', zone: [-2.6, -0.06], like: [-0.9, -0.1], walk: 0.12, run: 1.3, sight: 1.6, far: 28, feed: 0.3, reach: 0.12, eats: [], grazes: true, size: [0.85, 1.1] },
  mangrove_tree_crab: { kind: 'walk', way: treeCrab, zone: [-0.5, 1.2], like: [-0.35, 0.7], walk: 0.05, run: 0.5, sight: 2.2, far: 20, feed: 0.1, eats: [], size: [0.9, 1.15] },
  upside_down_jelly: { kind: 'walk', group: 5, zone: [-1.5, -0.3], like: [-1.1, -0.4], walk: 0.004, run: 0.006, sight: 0.1, far: 26, feed: 0.1, eats: [], fearless: true, size: [0.8, 1.35] },
  // the pine rockland of the Lower Keys
  key_deer: beast({ zone: [-0.24, 9], like: [0.1, 9], group: 2, walk: 0.7, eats: [], grazes: true, run: 8, sight: 13, size: [0.88, 1.02] }), // used to people, so it lets you come closer than other deer
  white_crowned_pigeon: { kind: 'bird', way: lookout, wings: 'white_crowned_pigeon_flying', group: 2, zone: [0.05, 9], like: [0.4, 9], walk: 0.3, run: 1.1, sight: 14, far: 60, feed: 0.4, reach: 0.2, eats: [], grazes: true, day: [5.8, 19.8] },
  red_bellied_woodpecker: { kind: 'bird', way: pecker, zone: [-9, 9], like: [0.3, 9], sight: 6, far: 60, feed: 0.35, trunks: ['rockland_pine', 'pine_snag'], eats: [], day: [6.2, 19.9] },
  brown_anole: { kind: 'walk', zone: [0.05, 9], walk: 0.2, run: 1.8, sight: 1.5, far: 20, feed: 0.16, reach: 0.12, eats: BUGS, day: [7.5, 19] },
  green_iguana: { kind: 'walk', wet: true, zone: [-1.2, 9], like: [0.05, 1.2], walk: 0.2, run: 3.2, swim: 0.4, dart: 1.4, sight: 8, far: 50, feed: 0.6, eats: [], grazes: true, day: [7.5, 19], size: [0.7, 1] },
  blue_land_crab: { kind: 'walk', way: burrow, zone: [0.04, 9], like: [0.08, 0.7], walk: 0.12, run: 1.1, sight: 2.8, far: 26, feed: 0.3, reach: 0.12, eats: [], grazes: true, day: [18, 8.5], size: [0.8, 1.1] },
  florida_tree_snail: { kind: 'walk', way: climber, zone: [-9, 9], like: [0.3, 9], climb: [0.12, 1.7], walk: 0.004, run: 0.005, sight: 0.1, far: 30, feed: 0.1, reach: 0.05, eats: [], fearless: true, day: [18, 9.5], size: [0.5, 0.65] },
  green_heron: wader({ wings: 'green_heron_flying', zone: [-0.24, 0.8], like: [-0.18, 0.3], walk: 0.25, run: 0.9, sight: 8, far: 44, feed: 0.35, reach: 0.4, eats: ['eastern_mosquitofish', 'sand_fiddler_crab', 'mangrove_tree_crab'] }),
  florida_stone_crab: { kind: 'walk', deep: true, zone: [-9, -0.1], walk: 0.07, run: 0.8, sight: 1, far: 26, feed: 0.4, reach: 0.12, eats: [], grazes: true, day: [18.5, 7], size: [0.5, 0.75] },
  // Lake Alice: who lives next door to people
  mexican_free_tailed_bat: { kind: 'hawk', way: bat, zone: [-9, 9], walk: 7, run: 9, sight: 16, far: 60, feed: 0.3, eats: ['giant_leopard_moth'], day: [20.5, 6], size: [0.94, 1.06] },
  giant_leopard_moth: bug({ over: 'grass', walk: 1.1, run: 2.8, high: [0.5, 2.6], day: [20.4, 5.6], feed: 0.2, far: 24 }),
  mississippi_kite: soarer({ eats: ['common_green_darner', 'blue_dasher', 'eastern_pondhawk', 'american_bird_grasshopper', 'brown_anole'], alt: [16, 32], day: [6.8, 20.4] }),
  eastern_gray_squirrel: beast({ zone: [0.12, 9], like: [0.4, 9], walk: 0.6, run: 5, sight: 7, far: 46, feed: 0.4, eats: [], grazes: true, day: [6.2, 19.6] }),
  nine_banded_armadillo: beast({ zone: [0.05, 9], like: [0.3, 9], walk: 0.4, run: 4, sight: 4, far: 50, feed: 0.7, eats: [], grazes: true, day: [18.5, 7.5] }),
  pond_slider: { kind: 'walk', way: bask, wet: true, zone: [-5, 0.4], like: [-2.2, -0.3], walk: 0.1, run: 0.5, swim: 0.32, dart: 1.6, sight: 6, far: 50, feed: 0.6, reach: 0.3, eats: ['eastern_mosquitofish'], grazes: true, day: [6.5, 20], size: [0.75, 1.05] },
  // the salt marsh
  diamondback_terrapin: { kind: 'walk', wet: true, zone: [-1.8, 0.7], like: [-0.8, 0.05], walk: 0.1, run: 0.4, swim: 0.3, dart: 1.3, sight: 5, far: 40, feed: 0.45, reach: 0.15, eats: ['sand_fiddler_crab', 'blue_crab'], grazes: true, day: [6.5, 20], size: [0.8, 1.05] },
  red_drum: fish({ group: 3, zone: [-9, -0.42], like: [-1.6, -0.5], bed: true, walk: 0.4, run: 3.4, sight: 2.6, far: 38, feed: 0.55, eats: ['blue_crab', 'pinfish', 'sand_fiddler_crab'], reach: 0.2, size: [0.45, 0.8] }), // young ones: the old ones live farther out
  bonnethead: fish({ zone: [-9, -0.5], like: [-1.6, -0.55], bed: true, walk: 0.7, run: 4, sight: 4, far: 70, feed: 0.9, eats: ['blue_crab', 'pinfish'], reach: 0.3, size: [0.7, 0.95] }),
  clapper_rail: { kind: 'walk', zone: [-0.1, 0.8], like: [0.0, 0.6], walk: 0.3, run: 2.2, sight: 7, far: 42, feed: 0.4, reach: 0.25, eats: ['sand_fiddler_crab'], grazes: true, day: [5.5, 20.3] },
  seaside_sparrow: { kind: 'walk', zone: [0.05, 1], like: [0.2, 0.8], walk: 0.25, run: 1.6, sight: 5, far: 34, feed: 0.2, reach: 0.12, eats: [], grazes: true, day: [5.8, 20] }, // it would rather run through the rushes than fly
  willet: { kind: 'walk', zone: [-0.1, 1.2], like: [-0.02, 0.35], walk: 0.45, run: 1.8, sight: 9, far: 50, feed: 0.35, reach: 0.25, eats: ['sand_fiddler_crab'], grazes: true, day: [5.6, 20.3] },
  royal_tern: { kind: 'walk', group: 3, zone: [-0.05, 1], like: [0.05, 0.5], walk: 0.3, run: 1.4, sight: 9, far: 55, feed: 0.35, eats: [], day: [6, 20] },
  // the barred owl you play brings them in (heroes/barred_owl.js)
  marsh_rice_rat: beast({ zone: [-0.12, 9], like: [0.0, 1.4], walk: 0.4, run: 2.5, eats: [], grazes: true, far: 34, sight: 4, feed: 0.42, reach: 0.15, day: [18.4, 6.6] }),
};
/** New prey for hunters named above: [hunter, prey, …]. One line for each addition. */
const ALSO = [
  ['florida_scrub_jay', 'american_bird_grasshopper'], // the jay you play brings them in
  ['bull_shark', 'southern_stingray', 'great_barracuda', 'stoplight_parrotfish'], // on the reef
  ['bottlenose_dolphin', 'atlantic_blue_tang', 'stoplight_parrotfish'], // on the reef
  ['american_alligator', 'peninsula_cooter', 'florida_red_bellied_cooter', 'loggerhead_musk_turtle', 'redear_sunfish', 'double_crested_cormorant', 'wood_duck', 'limpkin'],
  ['north_american_river_otter', 'redear_sunfish', 'loggerhead_musk_turtle'],
  ['great_blue_heron', 'redear_sunfish'],
  ['great_egret', 'redear_sunfish'],
  ['florida_bass', 'redear_sunfish'],
  ['florida_gar', 'redear_sunfish'],
  ['anhinga', 'redear_sunfish'],
  ['osprey', 'redear_sunfish'],
  ['american_alligator', 'florida_box_turtle'],
  ['great_blue_heron', 'american_green_treefrog'],
  ['great_egret', 'american_green_treefrog', 'six_spotted_fishing_spider'],
  ['swallow_tailed_kite', 'american_green_treefrog'],
  ['florida_cottonmouth', 'american_green_treefrog'],
  ['raccoon', 'american_green_treefrog'],
  ['pig_frog', 'american_green_treefrog', 'six_spotted_fishing_spider'],
  ['american_alligator', 'eastern_cottontail'],
  ['florida_panther', 'eastern_cottontail'],
  ['raccoon', 'gopher_frog'],
  ['great_egret', 'gopher_frog', 'florida_scrub_lizard'],
  ['swallow_tailed_kite', 'florida_scrub_lizard'],
  ['raccoon', 'blue_crab', 'mangrove_tree_crab'],
  ['white_ibis', 'mangrove_tree_crab'],
  ['great_blue_heron', 'blue_crab', 'mangrove_tree_crab', 'sheepshead'],
  ['north_american_river_otter', 'blue_crab', 'sheepshead'],
  ['osprey', 'sheepshead', 'common_snook'],
  ['bull_shark', 'common_snook', 'smalltooth_sawfish'],
  ['loggerhead_sea_turtle', 'queen_conch', 'caribbean_spiny_lobster', 'long_spined_urchin', 'moon_jelly', 'blue_crab'],
  ['bull_shark', 'loggerhead_sea_turtle'],
  ['common_green_darner', 'blue_dasher', 'gulf_fritillary'],
  ['six_spotted_fishing_spider', 'common_green_darner'],
  ['caribbean_reef_octopus', 'florida_stone_crab', 'queen_conch'],
  ['nurse_shark', 'caribbean_reef_octopus', 'florida_stone_crab'],
  ['nassau_grouper', 'caribbean_reef_octopus', 'florida_stone_crab'],
  ['goliath_grouper', 'caribbean_reef_octopus', 'florida_stone_crab'],
  ['great_barracuda', 'caribbean_reef_octopus'],
  ['bottlenose_dolphin', 'caribbean_reef_octopus'],
  ['green_moray', 'florida_stone_crab'],
  ['barred_owl', 'marsh_rabbit'],
  ['osprey', 'spotted_seatrout', 'pinfish'],
  ['barred_owl', 'marsh_rice_rat', 'green_anole', 'bluegill'],
  ['barred_owl', 'red_winged_blackbird', 'snowy_egret'],
  ['red_shouldered_hawk', 'red_winged_blackbird'],
  ['red_tailed_hawk', 'red_winged_blackbird'],
  ['american_alligator', 'snowy_egret', 'boat_tailed_grackle'],
  ['pig_frog', 'halloween_pennant', 'eastern_pondhawk', 'whirligig_beetle'],
  ['sandhill_crane', 'american_bird_grasshopper', 'everglades_crayfish'],
  ['bobcat', 'sandhill_crane', 'sandhill_crane_young'],
  ['american_alligator', 'sandhill_crane', 'sandhill_crane_young'],
  ['raccoon', 'sandhill_crane_young'],
  ['bald_eagle', 'sandhill_crane_young'],
  ['red_tailed_hawk', 'sandhill_crane_young'],
  // the small fish feed everyone else
  ['great_barracuda', 'yellowtail_snapper', 'french_grunt', 'reef_silverside', 'sergeant_major'],
  ['nassau_grouper', 'french_grunt', 'bluehead', 'blue_chromis'],
  ['green_moray', 'french_grunt'],
  ['bottlenose_dolphin', 'pinfish', 'french_grunt', 'yellowtail_snapper', 'gray_snapper'],
  ['spotted_seatrout', 'pinfish', 'bay_anchovy'],
  ['common_snook', 'pinfish', 'bay_anchovy'],
  ['smalltooth_sawfish', 'pinfish'],
  ['bull_shark', 'gray_snapper'],
  ['american_crocodile', 'gray_snapper', 'pinfish'],
  ['brown_pelican', 'pinfish', 'bay_anchovy', 'reef_silverside'],
  ['laughing_gull', 'bay_anchovy', 'reef_silverside'],
  ['great_blue_heron', 'pinfish', 'gray_snapper'],
  ['great_egret', 'pinfish', 'bay_anchovy'],
  ['green_heron', 'bay_anchovy'],
  ['roseate_spoonbill', 'bay_anchovy'],
  ['double_crested_cormorant', 'pinfish'],
  ['north_american_river_otter', 'pinfish', 'gray_snapper'],
  ['american_alligator', 'pond_slider', 'nine_banded_armadillo'],
  ['north_american_river_otter', 'pond_slider'],
  ['red_shouldered_hawk', 'brown_anole', 'eastern_gray_squirrel', 'mexican_free_tailed_bat'],
  ['red_tailed_hawk', 'eastern_gray_squirrel'],
  ['barred_owl', 'eastern_gray_squirrel', 'mexican_free_tailed_bat'],
  ['great_blue_heron', 'brown_anole'],
  ['great_egret', 'brown_anole'],
  ['green_heron', 'brown_anole'],
  ['american_green_treefrog', 'giant_leopard_moth'],
  // the salt marsh
  ['american_alligator', 'diamondback_terrapin', 'clapper_rail'],
  ['great_blue_heron', 'sand_fiddler_crab', 'clapper_rail'],
  ['north_american_river_otter', 'sand_fiddler_crab', 'red_drum'],
  ['osprey', 'red_drum'],
  ['bald_eagle', 'red_drum'],
  ['raccoon', 'diamondback_terrapin', 'clapper_rail'],
  ['snowy_egret', 'sand_fiddler_crab'],
  ['blue_crab', 'sand_fiddler_crab'],
  ['spotted_seatrout', 'striped_mullet'],
  ['raccoon', 'blue_land_crab', 'brown_anole'],
  ['great_egret', 'brown_anole'],
  ['green_heron', 'brown_anole'],
  ['great_blue_heron', 'brown_anole', 'blue_land_crab'],
  ['american_alligator', 'green_iguana'],
  ['eastern_indigo_snake', 'eastern_diamondback_rattlesnake', 'florida_scrub_lizard', 'green_anole', 'beach_mouse'],
];
/** Kinds named above that live by a way of their own as well. */
SPECIES.gopher_tortoise.way = burrow;
Object.assign(SPECIES.loggerhead_sea_turtle, { reach: 0.5, strike: 'crush', bite: [0, 0.3] });
ALSO.forEach(([id, ...prey]) => { SPECIES[id].eats = [...(SPECIES[id].eats ?? []), ...prey]; });
Object.values(SPECIES).forEach((s) => { if (s.zone[0] === -9) s.zone = [-12, s.zone[1]]; }); // -9 stands for as deep as it gets
Object.entries(SPECIES).forEach(([id, s]) => { Object.assign(s, { id, eats: new Set(s.eats ?? []), size: s.size ?? [0.88, 1.06], like: s.like ?? s.zone, bite: s.bite ?? [0, 0.3], group: s.group ?? 1 }); });
export default SPECIES;
