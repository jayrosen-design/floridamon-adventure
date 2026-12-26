// The trees of the places: how tall their models are, and how one is chosen by chance.
/** How tall each tree model is (m), so that a tree in the world gets the height that was measured there. */
export const TALL = {
  bald_cypress: 20.9,
  cabbage_palm: 10.6,
  gumbo_limbo: 10.5,
  live_oak: 12.8,
  red_mangrove: 5.7,
  sea_grape: 3.95,
  slash_pine: 26.4,
  myrtle_oak: 2.8,
  saw_palmetto: 1.6,
  pond_apple: 5.2,
  coastal_plain_willow: 5.2,
  strangler_fig: 12.7,
  southern_magnolia: 14.8,
  red_maple: 16.1,
  shore_mangrove: 5.7,
  black_mangrove: 6.8,
  white_mangrove: 6.0,
};
/** Picks a kind by its share: r from 0 to 1, list of [kind, share]. */
export const choose = (r, list) => { let k = r; return (list.find(([, share]) => { k -= share; return k <= 0; }) ?? list[0])[0]; };
