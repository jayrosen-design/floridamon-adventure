// Which Floridamon animals the game uses, and what each needs. near and far: triangles of its two bodies. pic: picture size.
// hero: also keeps the full model with all its pictures, for animals you can play as.
// clips: [name in the game, clip in the model or a movement from moves.mjs, from second, to second, frames per second]
const usual = (idle = 8, eat = 12, move = 20) => [['idle', 'idle', 0, null, idle], ['eat', 'eat', 0, null, eat], ['move', 'move', 0, null, move]];
const runner = (...more) => [...usual(6, 8), ['run', 'run'], ...more];
const flyer = [['idle', 'idle', 0, null, 8], ['move', 'move', 0, null, 40]];
const soarer = [['idle', 'idle', 0, 6, 6], ['eat', 'eat', 0, null, 8], ['move', 'move', 0, null, 20]];
const fish = [['idle', 'idle', 0, 4, 8], ['move', 'move', 0, null, 20]];

export const CAST = {
  american_alligator: { hero: true, near: 4200, far: 800, pic: 512, clips: [...usual(), ['swim', 'gatorSwim'], ['bite', 'gatorBite'], ['bellow', 'gatorBellow'], ['float', 'gatorFloat']] },
  great_blue_heron: { hero: true, near: 3800, far: 700, pic: 512, clips: [...usual(), ['strike', 'eat', 3.55, 5.1, 30]] },
  great_blue_heron_flying: { hero: true, made: true, near: 3000, far: 600, pic: 512, clips: flyer },
  palamedes_swallowtail: { hero: true, near: 1500, far: 260, pic: 512, clips: [['idle', 'idle', 0, null, 8], ['eat', 'eat', 1.6, 6.4, 10], ['move', 'move', 0, null, 30], ['flutter', 'move', 0.16, 0.48, 60]] },
  north_american_river_otter: { hero: true, near: 2800, far: 560, clips: runner(['swim', 'otterSwim'], ['dive', 'otterDive'], ['float', 'otterFloat'], ['bite', 'otterBite']) },
  bottlenose_dolphin: { hero: true, near: 2600, far: 520, clips: [...fish, ['bite', 'dolphinSnap']] },
  pig_frog: { hero: true, near: 2600, far: 420, pic: 512, clips: [...usual(), ['call', 'call', 0, null, 12], ['leap', 'frogLeap'], ['swim', 'frogSwim'], ['tongue', 'eat', 1.70, 2.6, 30]] },

  great_egret: { near: 3000, far: 600, clips: usual() },
  great_egret_flying: { made: true, near: 2400, far: 500, clips: flyer },
  white_ibis: { near: 2600, far: 500, clips: usual() },
  white_ibis_flying: { made: true, near: 2000, far: 420, clips: flyer },
  roseate_spoonbill: { near: 2800, far: 560, clips: usual() },
  roseate_spoonbill_flying: { made: true, near: 2200, far: 460, clips: flyer },
  wood_stork: { near: 2800, far: 560, clips: usual() },
  wood_stork_flying: { made: true, near: 2200, far: 460, clips: flyer },
  sandhill_crane: { near: 3000, far: 600, clips: usual() },
  sandhill_crane_flying: { made: true, near: 2400, far: 500, clips: flyer },
  brown_pelican: { near: 2800, far: 560, clips: usual() },
  brown_pelican_flying: { made: true, near: 2200, far: 480, clips: flyer },
  laughing_gull: { near: 1800, far: 380, pic: 256, clips: usual() },
  laughing_gull_flying: { made: true, near: 1600, far: 360, pic: 256, clips: flyer },
  anhinga: { near: 2800, far: 560, clips: usual() },
  purple_gallinule: { near: 2200, far: 420, pic: 256, clips: usual() },
  eastern_kingbird: { near: 1700, far: 320, pic: 256, open: ['eat', 1.39], clips: [['idle', 'idle', 0, null, 8], ['move', 'kingbirdFly']] },
  sanderling: { near: 1500, far: 300, pic: 256, clips: usual() },
  bald_eagle: { near: 2600, far: 520, clips: soarer },
  osprey: { near: 2600, far: 520, clips: soarer },
  turkey_vulture: { near: 2200, far: 460, clips: soarer },
  swallow_tailed_kite: { near: 2000, far: 420, clips: soarer },

  white_tailed_deer: { near: 3400, far: 700, clips: runner() },
  florida_panther: { near: 3400, far: 700, clips: runner() },
  raccoon: { near: 2800, far: 560, clips: runner() },
  marsh_rabbit: { near: 2200, far: 420, pic: 256, clips: runner() },
  american_bison: { near: 3600, far: 760, clips: usual(6, 8) },
  florida_cracker_horse: { near: 3600, far: 760, clips: usual(6, 8) },

  florida_gar: { near: 1800, far: 360, clips: fish },
  florida_bass: { near: 1800, far: 360, clips: fish },
  bluegill: { near: 1300, far: 240, pic: 256, clips: fish },
  eastern_mosquitofish: { near: 700, far: 140, pic: 256, clips: fish },
  striped_mullet: { near: 1400, far: 260, pic: 256, clips: [...fish, ['leap', 'leap', 0, null, 20]] },
  spotted_eagle_ray: { near: 2200, far: 420, clips: fish },
  spotted_seatrout: { near: 1500, far: 280, pic: 256, clips: fish },
  bull_shark: { near: 2600, far: 520, clips: [...fish, ['bite', 'sharkBite']] },
  florida_manatee: { near: 2600, far: 520, clips: fish },
  loggerhead_sea_turtle: { near: 2800, far: 560, clips: fish },

  florida_softshell_turtle: { near: 2200, far: 420, pic: 256, clips: usual(6, 8) },
  gopher_tortoise: { near: 2200, far: 420, pic: 256, clips: usual(6, 8) },
  florida_cottonmouth: { near: 2400, far: 500, clips: usual(6, 8) },
  green_anole: { near: 1500, far: 280, pic: 256, clips: usual(6, 10) },
  southern_leopard_frog: { near: 1900, far: 340, pic: 256, clips: usual(6, 10) },

  everglades_crayfish: { near: 2000, far: 360, pic: 256, clips: usual(6, 8) },
  florida_apple_snail: { near: 1400, far: 240, pic: 256, clips: usual(4, 4, 8) },
  atlantic_ghost_crab: { near: 2000, far: 360, pic: 256, clips: usual(6, 8) },
  sand_fiddler_crab: { near: 1600, far: 280, pic: 256, clips: usual(8, 8) },
  eastern_lubber: { near: 1700, far: 300, pic: 256, clips: usual(6, 8) },
  blue_dasher: { near: 1300, far: 240, pic: 256, clips: usual(6, 6, 48) },
  common_green_darner: { near: 1300, far: 240, pic: 256, clips: usual(6, 6, 48) },
  zebra_longwing: { near: 900, far: 200, pic: 256, clips: usual(8, 8) },
  monarch: { near: 1000, far: 220, pic: 256, clips: usual(8, 8) },
  gulf_fritillary: { near: 1000, far: 220, pic: 256, clips: usual(8, 8) },
  big_dipper_firefly: { near: 900, far: 180, pic: 256, clips: usual(8, 8, 40) },

  florida_scrub_jay: { near: 1900, far: 360, pic: 256, clips: usual(8, 14, 30) },
  florida_scrub_jay_flying: { made: true, near: 1500, far: 320, pic: 256, clips: flyer },
  northern_mockingbird: { near: 1700, far: 320, pic: 256, clips: usual(8, 14, 30) },
  northern_mockingbird_flying: { made: true, near: 1400, far: 300, pic: 256, clips: flyer },
  red_tailed_hawk: { near: 2400, far: 480, clips: usual() },
  red_tailed_hawk_flying: { made: true, near: 2200, far: 460, clips: flyer },
  bobcat: { near: 3200, far: 640, clips: runner() },
  florida_mouse: { near: 1500, far: 280, pic: 256, clips: runner() },
  eastern_cottontail: { near: 2200, far: 420, pic: 256, clips: runner() },
  eastern_indigo_snake: { near: 2600, far: 520, clips: usual(6, 8, 14) },
  florida_sand_skink: { near: 1300, far: 240, pic: 256, clips: usual(6, 8) },
  florida_scrub_lizard: { near: 1700, far: 300, pic: 256, clips: usual(6, 10, 24) },
  gopher_frog: { near: 1900, far: 340, pic: 256, clips: usual(6, 10) },
};
export default CAST;
