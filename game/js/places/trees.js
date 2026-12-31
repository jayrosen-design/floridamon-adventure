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
  old_cypress: 29.8,
  pond_cypress: 23.3,
  sand_pine: 8.9,
  longleaf_pine: 25.0,
  cavity_pine: 25.0,
  titi: 3.6,
  shore_mangrove: 5.7,
  black_mangrove: 6.8,
  white_mangrove: 6.0,
  southern_red_cedar: 6.6,
  rockland_pine: 11.4,
  pine_snag: 7.6,
  silver_palm: 3.1,
  key_thatch_palm: 5.0,
  poisonwood: 6.9,
  locustberry: 1.5,
};
/** Trunks so wide at the foot that they stop walkers further out than the usual 0.32 m. */
export const STOUT = { old_cypress: 1.1 };
/** How thick a trunk is at some heights (m, from the middle to the bark), where airplants sit and woodpeckers and tree frogs climb. */
export const GIRTH = {
  old_cypress: [[0, 1.4], [1, 1.12], [2, 0.92], [3, 0.84], [5, 0.74], [8, 0.62]],
  bald_cypress: [[0, 1.2], [1, 0.88], [2, 0.68], [3, 0.56], [5, 0.50], [8, 0.42]],
  poisonwood: [[0, 0.22], [0.3, 0.23], [0.6, 0.24]],
  gumbo_limbo: [[0, 0.60], [0.3, 0.47], [0.6, 0.40], [1, 0.37], [1.7, 0.34]],
  pond_cypress: [[0, 0.34], [1, 0.26], [2, 0.20], [4, 0.18], [9, 0.15]],
};
/** Bare spots on the limbs where an owl or a hawk can stand: [x, height, z] in the model, found with tools/branches.mjs. */
export const BRANCH = {
  old_cypress: [[-1.04, 16.37, -1.02], [-4, 18.33, -2.8], [1.1, 20.24, -0.43]],
  bald_cypress: [[-2.04, 10.65, -1.21], [-0.61, 10.06, 0.5], [1.7, 10.4, 0.5]],
  pond_cypress: [[-0.45, 11.37, 0.91], [-0.47, 13.92, 0.69], [1.06, 14.24, -0.37]],
  red_maple: [[-0.93, 7.02, 0], [-0.87, 8.19, 2.39], [0.04, 5.68, 1.11], [2.7, 7.02, 0.77]],
  pond_apple: [[1.45, 3.05, -1.16], [-0.52, 2.95, 0.24], [-1.53, 3.48, 1.22], [0.64, 3.23, 0.72]],
  slash_pine: [[1, 15.26, 0.13], [-0.73, 16.68, 0.27], [1.3, 16.77, 2.07]],
  live_oak: [[0.91, 2.94, 0.97], [-1.55, 3.7, -2.31], [2.82, 4.68, -1.61], [-0.97, 5.71, 3.88]],
  gumbo_limbo: [[-1.34, 2.49, 0.31], [0.05, 5.38, 0.81], [-0.25, 5.76, -1.89]],
  poisonwood: [[-0.98, 3.65, -0.65], [-0.64, 3.71, 1.11]],
  pine_snag: [[0.61, 4.08, -0.03], [-0.63, 5.43, -0.18], [0.8, 5.99, 0.75]],
  rockland_pine: [[0.49, 6.49, -0.21], [-0.6, 8.89, -0.42]],
  coastal_plain_willow: [[0.12, 4.04, 1.75], [0.5, 3.76, -0.88], [-1.4, 3.47, -1.56]],
  strangler_fig: [[0.1, 5.66, 1.75], [-3.85, 7.36, 2.86], [3.1, 7.84, 0.8], [0.6, 5.51, -1.19]],
};
/** The trunk of a tree at a height, both in the measures of its model. */
export const girth = (id, y) => { const list = GIRTH[id]; const i = Math.max(1, list.findIndex(([h], k) => h >= y || k === list.length - 1)); const [[a, r], [b, q]] = [list[i - 1], list[i]]; return r + (q - r) * Math.min(1, Math.max(0, (y - a) / (b - a))); };
/** Picks a kind by its share: r from 0 to 1, list of [kind, share]. */
export const choose = (r, list) => { let k = r; return (list.find(([, share]) => { k -= share; return k <= 0; }) ?? list[0])[0]; };
