// The plants of the game. near and mid: triangles of the two bodies; anything over 4 m also becomes a flat picture far away.
// solid: a coral, one hard body, pictured from the top, all round (dome) or the front; press: a lattice that becomes a picture on a card (see corals.mjs).
// grown: made from rules, without a model (see reef.mjs).
// wood: the share of the triangles for bark, trunk and roots, where the usual quarter is not enough. In a list: only for the near body.
// from: another model than its own name. deep: how far its prop roots go on below the ground (m). heap: so many copies of a thing without leaves, thrown together, each of this size.
// stems: the share of the triangles kept for stems and blades (the rest are flat leaves).
// The game always plays on May 21. drop: boxes of the leaf picture (px) whose pieces are left out, because this plant has no such flowers or fruit then.
// dye: boxes that get another colour [x0, y0, x1, y1, [r, g, b], red]; with red only what is that much redder than green.
export const GARDEN = {
  bald_cypress: { near: 8600, mid: 1900 },
  slash_pine: { near: 8000, mid: 1700 },
  cabbage_palm: { near: 5200, mid: 4400 },
  pond_apple: { near: 4200, mid: 1100 },
  coastal_plain_willow: { near: 3400, mid: 950 },
  strangler_fig: { near: 7600, mid: 1700 },
  southern_magnolia: { near: 7600, mid: 1700, dye: [[264, 268, 312, 324, [116, 140, 84]]] }, // the cones are green until fall
  red_maple: { near: 6800, mid: 1500, drop: [[280, 0, 380, 84]], dye: [[0, 0, 280, 288, [66, 104, 48], 1.35]] }, // the red seeds are gone by April, the leaves are green
  gumbo_limbo: { near: 7600, mid: 1700 },
  live_oak: { near: 9000, mid: 2100 },
  red_mangrove: { near: 7600, mid: 1700 },
  sea_grape: { near: 6200, mid: 1500, dye: [[226, 388, 300, 420, [142, 168, 82]], [352, 0, 440, 180, [142, 168, 82]]] }, // young green grapes, purple only in late summer
  myrtle_oak: { near: 5200, mid: 1300, dye: [[88, 354, 124, 396, [104, 132, 66]]] }, // green acorns, ripe in fall
  saw_palmetto: { near: 1500, mid: 380, bare: false },
  giant_leather_fern: { near: 1900, mid: 420 },
  southern_cattail: { near: 900, mid: 220, dye: [[127, 0, 206, 232, [84, 54, 34]]] },
  pickerelweed: { near: 1100, mid: 260 },
  duck_potato: { near: 1100, mid: 260 },
  white_water_lily: { near: 900, mid: 200 },
  water_hyacinth: { near: 1100, mid: 240 },
  muhly_grass: { near: 1300, mid: 312, stems: 0.6, drop: [[0, 0, 320, 356], [387, 0, 424, 96]] }, // blooms in fall
  swamp_milkweed: { near: 1170, mid: 260, stems: 0.6 },
  tickseed: { near: 1300, mid: 286, stems: 0.6 },
  purple_thistle: { near: 1300, mid: 286, stems: 0.6 },
  sea_oats: { near: 1170, mid: 312, stems: 0.9 },
  railroad_vine: { near: 1950, mid: 416, stems: 0.6 },
  beach_sunflower: { near: 1690, mid: 390, stems: 0.6 },
  prickly_pear: { near: 2470, mid: 2470, stems: 0.93 }, // few stand in view, and with fewer triangles the pads fall apart
  smooth_cordgrass: { near: 800, mid: 200, drop: [[0, 0, 58, 430]] }, // blooms in summer and fall
  elkhorn_coral: { near: 1700, mid: 420, solid: 'top' },
  staghorn_coral: { near: 2000, mid: 520, solid: 'top' },
  pillar_coral: { near: 1000, mid: 260, solid: 'dome' },
  boulder_brain_coral: { grown: true },
  star_coral: { grown: true },
  mustard_hill_coral: { grown: true },
  fire_coral: { grown: true },
  barrel_sponge: { grown: true },
  tube_sponge: { grown: true },
  sea_rod: { grown: true },
  sea_plume: { grown: true },
  common_sea_fan: { press: true },
  giant_anemone: { near: 1500, mid: 380, solid: 'top' },
  halimeda: { near: 700, mid: 180, solid: 'front' },
  turtle_grass: { near: 1000, mid: 260, stems: 1 },
  sargassum: { near: 1300, mid: 320 },
  tape_grass: { near: 1500, mid: 300 },
  cypress_log: { near: 1100, mid: 320 },
  old_cypress: { near: 11000, mid: 2100, wood: 0.32 },
  pond_cypress: { near: 3400, mid: 850 },
  cypress_knees: { near: 1500, mid: 380, wood: 0.92 },
  water_lettuce: { near: 800, mid: 200 },
  fire_flag: { near: 1000, mid: 300, stems: 0.6 },
  sawgrass: { near: 900, mid: 220, stems: 0.6 },
  beautyberry: { near: 1500, mid: 340, stems: 0.6, drop: [[122, 356, 180, 396]], dye: [[0, 356, 122, 476, [214, 186, 212]]] }, // in flower; purple berries only from late summer
  cardinal_airplant: { near: 1000, mid: 200, stems: 0.6, bare: false },
  ghost_orchid: { near: 900, mid: 180, stems: 0.6, bare: false, drop: [[20, 0, 200, 400]] }, // only roots until it blooms, mostly in June and July
  sand_pine: { near: 7000, mid: 1500 },
  florida_rosemary: { near: 2600, mid: 560 },
  wiregrass: { near: 900, mid: 220, stems: 0.6 },
  powderpuff_lichen: { near: 1100, mid: 240, stems: 1, drop: [[0, 0, 204, 204]] }, // these two are no plants with stems: 1 keeps the shape that tools/sculpt/sand.py gave them
  gopher_burrow: { near: 2800, mid: 620, stems: 1 },
  longleaf_pine: { near: 8000, mid: 1700 },
  cavity_pine: { near: 8000, mid: 3600, stems: 0.6 },
  longleaf_seedling: { near: 590, mid: 200 },
  titi: { near: 3400, mid: 900 },
  yellow_pitcher_plant: { near: 2400, mid: 420 },
  white_topped_pitcher_plant: { near: 2400, mid: 420 },
  hatpins: { near: 900, mid: 240, stems: 0.6 },
  meadow_beauty: { near: 1300, mid: 260, stems: 0.6 },
  orange_milkwort: { near: 900, mid: 200, stems: 0.6 },
  black_mangrove: { near: 5000, mid: 900 },
  white_mangrove: { near: 4600, mid: 800 },
  shore_mangrove: { from: 'red_mangrove', deep: 1.1, near: 3700, mid: 720, wood: [0.54] }, // a red mangrove with roots long enough for a sloping bank
  mangrove_seedling: { near: 480, mid: 260, stems: 0.45 },
  manatee_grass: { near: 1000, mid: 250, stems: 1 },
  silver_palm: { near: 1900, mid: 420, stems: 0.9 }, // each leaf has two sheets, green above and silver below
  young_palm: { near: 900, mid: 300, stems: 0.9 },
  key_thatch_palm: { near: 2000, mid: 460, stems: 0.9 },
  rockland_pine: { near: 3000, mid: 760 },
  pine_snag: { near: 420, mid: 150, wood: 0.95 },
  locustberry: { near: 1400, mid: 320 },
  pineland_croton: { near: 900, mid: 220 },
  partridge_pea: { near: 700, mid: 180, stems: 0.6 },
  caprock: { near: 2200, mid: 420, stems: 1 },
  poisonwood: { near: 4200, mid: 950 },
  oyster_clump: { from: 'eastern_oyster', heap: 7, size: 0.075, near: 3000, mid: 500 },
  black_needlerush: { near: 1000, mid: 260, stems: 0.9 },
  glasswort: { near: 1200, mid: 260, stems: 0.9 },
  southern_red_cedar: { near: 3600, mid: 760 },
  saltbush: { near: 2200, mid: 420 },
  periwinkle_rush: { near: 600, mid: 160, stems: 1 },
  spanish_needles: { near: 900, mid: 200, stems: 0.6 },
};
export default GARDEN;
