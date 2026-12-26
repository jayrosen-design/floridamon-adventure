// Small shared helpers.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Eases a towards b at a rate that does not depend on the frame rate. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
/** The shortest way round from angle a to angle b. */
export const around = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const turnTo = (a, b, most) => { const d = around(a, b); return a + clamp(d, -most, most); };

export function random(seed) {
  let s = (Math.floor(seed) % 2147483646) + 1;
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 5; i += 1) next(); // neighbouring seeds start alike
  next.range = (a, b) => a + (b - a) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  next.chance = (p) => next() < p;
  return next;
}

/** Smooth noise over the plane, about -1 to 1. */
export function noise(seed) {
  const rnd = random(seed);
  const table = Float32Array.from({ length: 4096 }, () => rnd() * 2 - 1);
  const at = (x, y) => table[(((x * 73) ^ (y * 179)) + x * 31 + y * 57) & 4095]; // eslint-disable-line no-bitwise
  const one = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j];
    const [a, b] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
    return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
  };
  return (x, y, octaves = 1) => { let s = 0; let k = 1; let all = 0; let f = 1; for (let o = 0; o < octaves; o += 1) { s += one(x * f + o * 17.3, y * f - o * 9.1) * k; all += k; k *= 0.5; f *= 2.03; } return s / all; };
}

/** How far a point lies from a line through several points. */
export function offLine(line, x, z) {
  let best = 1e9;
  for (let i = 1; i < line.length; i += 1) {
    const [ax, az] = line[i - 1];
    const [bx, bz] = line[i];
    const [dx, dz] = [bx - ax, bz - az];
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** An animal's name inside a sentence: only names of places and people keep their capital. */
export const inText = (name) => (/^(American|Atlantic|Bachman|Baltimore|Barbour|Bartram|Brazilian|Burmese|Caribbean|Carolina|Cooper|Cuban|Eurasian|European|Everglades|Florida|Forster|Gulf|Horace|Kemp|Key|Leavenworth|Lewton|Mediterranean|Mexican|Miami|Mississippi|Nassau|North|Palamedes|Portuguese|Rambur|Rice|Savannah|Schaus|Seminole|Sherman|Spanish|Suwannee|Virginia|Wilson)\b/.test(name) ? name : name[0].toLowerCase() + name.slice(1));
