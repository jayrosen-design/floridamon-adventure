// The plants of the game. near and mid: triangles of the two bodies; anything over 4 m also becomes a flat picture far away.
// wood: the share of the near body's triangles that goes to trunk, branches and roots (a quarter if not given).
// from: another model than its own name. deep: how far its prop roots go on below the ground (m). heap: so many copies of a thing without leaves, thrown together, each of this size.
// stems: the share of the triangles kept for stems and blades (the rest are flat leaves).
export const GARDEN = {
  bald_cypress: { near: 8600, mid: 1900 },
  slash_pine: { near: 8000, mid: 1700 },
  cabbage_palm: { near: 5200, mid: 1300 },
  pond_apple: { near: 4200, mid: 1100 },
  coastal_plain_willow: { near: 3400, mid: 950 },
  strangler_fig: { near: 7600, mid: 1700 },
  southern_magnolia: { near: 7600, mid: 1700 },
  red_maple: { near: 6800, mid: 1500 },
  gumbo_limbo: { near: 7600, mid: 1700 },
  live_oak: { near: 9000, mid: 2100 },
  red_mangrove: { near: 7600, mid: 1700 },
  sea_grape: { near: 6200, mid: 1500 },
  myrtle_oak: { near: 5200, mid: 1300 },
  saw_palmetto: { near: 1500, mid: 380, bare: false },
  giant_leather_fern: { near: 1900, mid: 420 },
  southern_cattail: { near: 900, mid: 220 },
  pickerelweed: { near: 1100, mid: 260 },
  duck_potato: { near: 1100, mid: 260 },
  white_water_lily: { near: 900, mid: 200 },
  water_hyacinth: { near: 1100, mid: 240 },
  muhly_grass: { near: 1300, mid: 312, stems: 0.6 },
  swamp_milkweed: { near: 1170, mid: 260, stems: 0.6 },
  tickseed: { near: 1300, mid: 286, stems: 0.6 },
  purple_thistle: { near: 1300, mid: 286, stems: 0.6 },
  sea_oats: { near: 1170, mid: 312, stems: 0.9 },
  railroad_vine: { near: 1950, mid: 416, stems: 0.6 },
  beach_sunflower: { near: 1690, mid: 390, stems: 0.6 },
  prickly_pear: { near: 2470, mid: 546, stems: 0.6 },
  smooth_cordgrass: { near: 800, mid: 200 },
  black_mangrove: { near: 5000, mid: 900 },
  white_mangrove: { near: 4600, mid: 800 },
  shore_mangrove: { from: 'red_mangrove', deep: 1.1, near: 3700, mid: 720, wood: 0.54 }, // a red mangrove with roots long enough for a sloping bank
  mangrove_seedling: { near: 480, mid: 260, stems: 0.45 },
  oyster_clump: { from: 'eastern_oyster', heap: 7, size: 0.075, near: 3000, mid: 500 },
};
export default GARDEN;
