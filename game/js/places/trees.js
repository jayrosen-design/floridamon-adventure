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
};
/** Trunks so wide at the foot that they stop walkers further out than the usual 0.32 m. */
export const STOUT = { old_cypress: 1.1 };
/** How thick a trunk is at some heights (m, from the middle to the bark), where airplants sit on it. */
export const GIRTH = {
  old_cypress: [[0, 1.4], [1, 1.12], [2, 0.92], [3, 0.84], [5, 0.74], [8, 0.62]],
  bald_cypress: [[0, 1.2], [1, 0.88], [2, 0.68], [3, 0.56], [5, 0.50], [8, 0.42]],
  pond_cypress: [[0, 0.34], [1, 0.26], [2, 0.20], [4, 0.18], [9, 0.15]],
};
/** The trunk of a tree at a height, both in the measures of its model. */
export const girth = (id, y) => { const list = GIRTH[id]; const i = Math.max(1, list.findIndex(([h], k) => h >= y || k === list.length - 1)); const [[a, r], [b, q]] = [list[i - 1], list[i]]; return r + (q - r) * Math.min(1, Math.max(0, (y - a) / (b - a))); };
/** Picks a kind by its share: r from 0 to 1, list of [kind, share]. */
export const choose = (r, list) => { let k = r; return (list.find(([, share]) => { k -= share; return k <= 0; }) ?? list[0])[0]; };
