// What the different animals make of something new: most walk past, a few are curious, and each in its own way.
import { SPECIES } from '../species.js';

/** Short names for a sentence. */
const SHORT = {
  great_hammerhead: 'hammerhead', atlantic_tarpon: 'tarpon',
  white_tailed_deer: 'deer', north_american_river_otter: 'otter', bottlenose_dolphin: 'dolphin', florida_manatee: 'manatee', loggerhead_sea_turtle: 'loggerhead turtle', green_sea_turtle: 'green turtle', hawksbill_sea_turtle: 'hawksbill turtle',
  florida_black_bear: 'black bear', american_alligator: 'alligator', american_crocodile: 'crocodile', florida_panther: 'panther', american_bison: 'bison', florida_cracker_horse: 'wild horse', eastern_cottontail: 'cottontail', shermans_fox_squirrel: 'fox squirrel',
  atlantic_ghost_crab: 'ghost crab', sand_fiddler_crab: 'fiddler crab', southern_leopard_frog: 'leopard frog', florida_scrub_jay: 'scrub-jay', northern_mockingbird: 'mockingbird', eastern_indigo_snake: 'indigo snake', eastern_diamondback_rattlesnake: 'rattlesnake',
  florida_cottonmouth: 'cottonmouth', american_green_treefrog: 'green treefrog', caribbean_reef_octopus: 'octopus', caribbean_spiny_lobster: 'spiny lobster', florida_softshell_turtle: 'softshell turtle', florida_box_turtle: 'box turtle', northern_bobwhite: 'bobwhite', everglades_crayfish: 'crayfish', white_crowned_pigeon: 'pigeon', florida_tree_snail: 'tree snail', blue_land_crab: 'land crab', atlantic_tarpon: 'tarpon', florida_scrub_lizard: 'scrub lizard', diamondback_terrapin: 'terrapin',
  mexican_free_tailed_bat: 'free-tailed bat', mississippi_kite: 'Mississippi kite', eastern_gray_squirrel: 'gray squirrel', nine_banded_armadillo: 'armadillo', giant_leopard_moth: 'leopard moth',
};
export const called = (id) => SHORT[id] ?? id.replace(/_/g, ' ').replace(/^florida/, 'Florida');
export const an = (id) => `${/^[aeiou]/i.test(called(id)) ? 'an' : 'a'} ${called(id)}`;
/** Moved by the story, by a hunt or by a visitor who leads it. Free roam marks an animal that is only protected with keep and safe. */
export const led = (c) => Boolean(c.hunts || c.drive || (c.keep && !c.safe));
export const the = (c) => `The ${called(c.s.id)}`;

const same = (ids, what) => Object.fromEntries(ids.map((id) => [id, what]));
/** For each kind: what it does with a thing of some nature, and how often. "any" is for all the rest. Herons, egrets and storks are not here: they hardly look up. */
const WAYS = {
  raccoon: { any: ['sniff', 0.6], box: ['open', 0.9], ball: ['play', 0.6] },
  north_american_river_otter: { any: ['sniff', 0.5], ball: ['play', 0.9] },
  bottlenose_dolphin: { any: ['sniff', 0.3], ball: ['play', 0.85] },
  florida_black_bear: { any: ['sniff', 0.5], box: ['open', 0.8] },
  florida_manatee: { any: ['sniff', 0.3] },
  gray_fox: { any: ['sniff', 0.5] },
  bobcat: { any: ['sniff', 0.35] },
  florida_panther: { any: ['sniff', 0.25] },
  shermans_fox_squirrel: { any: ['sniff', 0.45] },
  ...same(['eastern_gray_squirrel', 'nine_banded_armadillo'], { any: ['sniff', 0.45] }),
  american_bison: { any: ['sniff', 0.3] },
  sandhill_crane: { any: ['peck', 0.15], mirror: ['fight', 0.9] },
  florida_scrub_jay: { any: ['peck', 0.5] },
  ...same(['white_tailed_deer', 'key_deer', 'florida_cracker_horse'], { any: ['stare', 0.7] }),
  ...same(['marsh_rabbit', 'eastern_cottontail'], { any: ['stare', 0.3] }),
  ...same(['gopher_tortoise', 'florida_box_turtle'], { any: ['sniff', 0.3] }),
  ...same(['northern_mockingbird', 'laughing_gull', 'purple_gallinule'], { any: ['peck', 0.3] }),
  ...same(['white_ibis', 'limpkin', 'northern_bobwhite'], { any: ['peck', 0.1] }),
  ...same(['american_alligator', 'american_crocodile'], { log: ['beside', 0.5], cage: ['beside', 0.25] }),
  ...same(['pig_frog', 'southern_leopard_frog', 'gopher_frog', 'american_green_treefrog', 'everglades_crayfish', 'florida_mouse', 'marsh_rice_rat', 'eastern_indigo_snake'], { hollow: ['under', 0.4] }),
  ...same(['caribbean_reef_octopus', 'caribbean_spiny_lobster'], { hollow: ['under', 0.7], cage: ['under', 0.4] }),
  ...same(['green_anole', 'brown_anole', 'florida_scrub_lizard', 'mangrove_tree_crab'], { any: ['climb', 0.35], ball: null }),
  ...same(['atlantic_ghost_crab', 'sand_fiddler_crab', 'blue_land_crab'], { any: ['sniff', 0.35] }),
  ...same(['willet', 'clapper_rail'], { any: ['peck', 0.15] }),
};
const TURTLES = ['loggerhead_sea_turtle', 'green_sea_turtle', 'hawksbill_sea_turtle'];
/** Who gets caught in old line, and what walks into a trap. */
const TANGLED = [...TURTLES, 'great_blue_heron', 'great_egret', 'white_ibis', 'roseate_spoonbill', 'wood_stork', 'sandhill_crane', 'brown_pelican', 'laughing_gull', 'limpkin', 'green_heron', 'purple_gallinule', 'anhinga', 'double_crested_cormorant', 'north_american_river_otter', 'florida_manatee', 'raccoon', 'florida_softshell_turtle', 'diamondback_terrapin'];
const TRAPPED = ['diamondback_terrapin', 'blue_crab', 'pinfish', 'sheepshead', 'gray_snapper', 'caribbean_spiny_lobster', 'french_grunt', 'caribbean_reef_octopus'];
/** Small ones that slip into a pile of brush when a hunter comes. */
const HIDES = ['marsh_rabbit', 'eastern_cottontail', 'florida_mouse', 'marsh_rice_rat', 'green_anole', 'brown_anole', 'florida_scrub_lizard', 'florida_sand_skink', 'florida_box_turtle', 'northern_bobwhite', 'southern_leopard_frog', 'gopher_frog', 'pig_frog'];
/** Warm animals: the camera feels their heat. */
const WARM = ['raccoon', 'north_american_river_otter', 'florida_black_bear', 'gray_fox', 'bobcat', 'florida_panther', 'shermans_fox_squirrel', 'american_bison', 'florida_cracker_horse', 'white_tailed_deer', 'key_deer', 'marsh_rabbit', 'eastern_cottontail', 'sandhill_crane', 'northern_bobwhite', 'wood_stork', 'great_blue_heron', 'great_egret', 'white_ibis', 'roseate_spoonbill', 'eastern_gray_squirrel', 'nine_banded_armadillo', 'mexican_free_tailed_bat'];

export const smallFish = (s) => s.kind === 'fish' && s.far <= 30 && s.id !== 'moon_jelly';
export const seaTurtle = (s) => TURTLES.includes(s.id);
export const hides = (s, wet) => (wet ? smallFish(s) : HIDES.includes(s.id));
export const warm = (s) => WARM.includes(s.id);

/** What an animal may do with a thing it comes past: [what, how often], or nothing. old: whether the thing has been there for a while. */
export function plan(s, k, h, old) {
  if (k.nature === 'jelly') { if (seaTurtle(s) && h < -0.4) return ['swallow', 0.6]; } else if (k.nature === 'line') return TANGLED.includes(s.id) ? ['tangle', 0.35] : null;
  else if (k.nature === 'trap') return TRAPPED.includes(s.id) ? ['enter', 0.6] : null;
  if (smallFish(s)) return old && k.nature !== 'jelly' && k.nature !== 'ball' ? ['shelter', 0.5] : null; // fish take their time to trust something new
  const ways = WAYS[s.id];
  if (!ways) return null;
  return k.nature in ways ? ways[k.nature] : ways.any ?? null;
}

/** Every animal named here must exist. */
export const unknown = () => [...Object.keys(SHORT), ...Object.keys(WAYS), ...TANGLED, ...TRAPPED, ...HIDES, ...WARM].filter((id) => !SPECIES[id]);
