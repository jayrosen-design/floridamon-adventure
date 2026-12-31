// The ground as a fiddler crab knows it: ripples as high as hills, lumps, crumbs and the rims of holes. The map of a place knows one height for every metre, so this lies on top of it, the same for the feet and for the picture.
import { clamp, random, smooth, TAU } from '../util.js';

export const TILE = 1.6; // m after which the picture of heights begins again
export const TOP = 0.022; // m: the highest it gets
export const STEEP = 1.6; // slopes from -STEEP to STEEP go into the picture
const SIZE = 512;
/** The same picture again, larger and turned, so that nobody sees it begin again. */
export const AGAIN = { scale: 0.21, much: 0.55, turn: [0.6, 0.8] };

/** Soft noise that fits onto itself at the edges. n: spots across. */
function cloud(rnd, n) {
  const v = Float32Array.from({ length: n * n }, () => rnd());
  return (x, y) => {
    const [i, j] = [Math.floor(x * n), Math.floor(y * n)];
    const [a, b] = [x * n - i, y * n - j].map((t) => t * t * (3 - 2 * t));
    const at = (p, q) => v[((q + n) % n) * n + ((p + n) % n)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

let made = null;
/** Heights in metres, row after row. */
export function heights() {
  if (made) return made;
  const rnd = random(415);
  const [where, bend, twist, lump, clod, crumb, grit] = [3, 4, 11, 9, 24, 80, 190].map((n) => cloud(rnd, n));
  made = new Float32Array(SIZE * SIZE);
  for (let j = 0, i = 0; j < SIZE; j += 1) {
    for (let k = 0; k < SIZE; k += 1, i += 1) {
      const [x, y] = [k / SIZE, j / SIZE];
      const wave = 0.5 + 0.5 * Math.sin(TAU * (19 * y + 5 * x + bend(x, y) * 2.4 + twist(x, y) * 0.5)); // the last water combed the sand into ripples
      made[i] = 0.0085 * wave ** 1.4 * smooth(0.25, 0.6, where(x, y)) + 0.0055 * lump(x, y) + 0.0035 * clod(x, y) + 0.0028 * crumb(x, y) ** 2 + 0.0013 * grit(x, y);
    }
  }
  return made;
}

function read(x, z) {
  const h = heights();
  const [u, v] = [(x / TILE) * SIZE - 0.5, (z / TILE) * SIZE - 0.5];
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [a, b] = [u - i, v - j];
  const at = (p, q) => h[(q & (SIZE - 1)) * SIZE + (p & (SIZE - 1))]; // eslint-disable-line no-bitwise
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

/** How far the ground rises above the map at a spot. holes: [x, z, half its width, how far its plug closes it]: round a door the feet have trodden it flat, and what was dug out lies as a rim. */
export function rise(x, z, holes = []) {
  const { scale, much, turn: [c, s] } = AGAIN;
  let h = read(x, z) + much * read((c * x + s * z) * scale, (c * z - s * x) * scale);
  holes.forEach(([hx, hz, r]) => { if (r <= 0) return; const d = Math.hypot(x - hx, z - hz) / r; if (d < 6) h = h * (0.35 + 0.65 * smooth(1.6, 6, d)) + 0.16 * r * Math.exp(-(((d - 1.7) / 0.6) ** 2)); });
  return h;
}

/** The picture for the card: two slopes and the height. */
export function pixels() {
  const h = heights();
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = (p, q) => h[(q & (SIZE - 1)) * SIZE + (p & (SIZE - 1))]; // eslint-disable-line no-bitwise
  const slope = (d) => clamp(127.5 + (d / ((2 * TILE) / SIZE) / STEEP) * 127.5, 0, 255);
  for (let j = 0, i = 0; j < SIZE; j += 1) for (let k = 0; k < SIZE; k += 1, i += 4) { data[i] = slope(at(k + 1, j) - at(k - 1, j)); data[i + 1] = slope(at(k, j + 1) - at(k, j - 1)); data[i + 2] = clamp(at(k, j) / TOP) * 255; data[i + 3] = 255; }
  return { data, size: SIZE };
}
