// The land: one square of 512 m surveyed at a real place, repeated mirrored so that the world has no edge.
import * as THREE from 'three';
import { girth, STOUT, TALL } from './places/trees.js';
import { clamp, noise, random } from './util.js';

export const SIZE = 512;
export const CHUNK = 32;
const ACROSS = SIZE / CHUNK;
export const HALF = SIZE / 2;

export default class Land {
  constructor(place, survey) {
    const { head, bytes } = survey;
    const part = (name, Type = Uint8Array) => { const [at, n] = head.views[name]; return new Type(bytes.slice(at, at + n).buffer); };
    this.place = place;
    this.tide = 0; // how far the water stands above half tide, see tide.js: so much lower lies all land
    this.rooted = 0; // the tide that the heights of the plants were set for
    this.walks = head.walks;
    this.decks = head.decks;
    this.noise = noise(place.seed);
    const n = SIZE * SIZE;
    this.heights = new Float32Array(n);
    const steps = part('land', Int16Array); // centimetres, each as the step from its neighbour
    for (let i = 0, h = 0; i < n; i += 1) { h = i % SIZE ? h + steps[i] : steps[i]; this.heights[i] = h / 100; }
    const cover = part('cover');
    this.cover = new Uint8Array(n * 4);
    for (let i = 0; i < n; i += 1) for (let c = 0; c < 4; c += 1) this.cover[i * 4 + c] = cover[c * n + i];
    this.veg = part('veg'); // height of the plants in decimetres
    this.mat = part('mat'); // floating plants
    this.trees = part('trees', Uint16Array);
    this.plant();
    const half = new Uint16Array(n);
    this.heights.forEach((h, i) => { half[i] = THREE.DataUtils.toHalfFloat(h); });
    this.map = new THREE.DataTexture(half, SIZE, SIZE, THREE.RedFormat, THREE.HalfFloatType);
    this.coverMap = new THREE.DataTexture(this.cover, SIZE, SIZE);
    [this.map, this.coverMap].forEach((t) => { Object.assign(t, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); });
  }

  /** Mirrors a coordinate back into the one real square. */
  fold(v, east) {
    let u = east ? Math.min(v, this.place.shore ?? Infinity) : v;
    u = (((u + HALF) % (SIZE * 2)) + SIZE * 2) % (SIZE * 2);
    return u < SIZE ? u : SIZE * 2 - u;
  }

  height(x, z) {
    const u = this.fold(x, true) - 0.5;
    const v = this.fold(z) - 0.5;
    const i = clamp(Math.floor(u), 0, SIZE - 2);
    const j = clamp(Math.floor(v), 0, SIZE - 2);
    const a = clamp(u - i);
    const b = clamp(v - j);
    const h = this.heights;
    const k = j * SIZE + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + SIZE] * (1 - a) + h[k + SIZE + 1] * a) * b - this.tide;
  }

  /** The tide stands at a new height. What is rooted follows in steps of two centimetres, and the shaders make up for the rest. */
  sink(tide) {
    this.tide = tide;
    const d = tide - this.rooted;
    if (Math.abs(d) < 0.02 && (tide || !d)) return;
    this.rooted = tide;
    this.chunks.forEach((list) => { for (let i = 0; i < list.length; i += 1) if (!list[i].float) list[i].y -= d; });
  }

  slope(x, z, r = 0.7) { return [(this.height(x + r, z) - this.height(x - r, z)) / (2 * r), (this.height(x, z + r) - this.height(x, z - r)) / (2 * r)]; }

  /** Height of the plants (m) and floating plants (0 to 1) at a spot. */
  cell(x, z) { return Math.min(SIZE - 1, Math.floor(this.fold(z))) * SIZE + Math.min(SIZE - 1, Math.floor(this.fold(x, true))); }

  vegAt(x, z) { return this.veg[this.cell(x, z)] / 10; }

  matAt(x, z) { return this.mat[this.cell(x, z)] / 255; }

  /** Tall grass, short grass, bare ground or shade at a spot, 0 to 1. */
  coverAt(x, z, channel) {
    const k = Math.min(SIZE - 1, Math.floor(this.fold(x, true)));
    const j = Math.min(SIZE - 1, Math.floor(this.fold(z)));
    return this.cover[(j * SIZE + k) * 4 + channel] / 255;
  }

  /** How high a burrow lies: on the lowest ground round it, so that its heap of sand never hangs in the air. */
  sit(x, z, s) {
    let low = this.height(x, z);
    for (let a = 0; a < 6.28; a += 0.785) low = Math.min(low, this.height(x + Math.sin(a) * 1.2 * s, z + Math.cos(a) * 1.2 * s));
    return low - 0.02;
  }

  /** One plant into its square; big ones also stop walkers. */
  put(kind, x, z, s, turn, tone, float, gap) {
    const c = Math.floor((z + HALF) / CHUNK) * ACROSS + Math.floor((x + HALF) / CHUNK);
    const big = gap > 4;
    const y = this.place.plants[kind].id === 'gopher_burrow' ? this.sit(x, z, s) : this.height(x, z) - (big ? 0.12 : 0.03) * s;
    this.chunks[c].push({ kind, x, y: float ? 0.004 : y, z, s, turn, tone, float });
    if (big) this.solids[c].push([x, z, (STOUT[this.place.plants[kind].id] ?? 0.32) * Math.min(s, 1.2)]);
  }

  plant() {
    const { place } = this;
    const rnd = random(place.seed * 97);
    this.chunks = Array.from({ length: ACROSS * ACROSS }, () => []);
    this.solids = Array.from({ length: ACROSS * ACROSS }, () => []); // trunks that stop walkers
    const taken = new Uint8Array(SIZE * SIZE);
    // a tree for every tree top that the survey found, as tall as it was measured
    const kinds = Object.fromEntries(place.plants.map((p, i) => [p.id, i]));
    for (let i = 0; i < this.trees.length; i += 3) {
      const [x, z, t] = [this.trees[i] + 0.2 + rnd() * 0.6 - HALF, this.trees[i + 1] + 0.2 + rnd() * 0.6 - HALF, this.trees[i + 2] / 10];
      const id = place.tree(this.height(x, z), t, x, z, rnd());
      this.put(kinds[id], x, z, clamp(t / TALL[id], 0.3, 1.5), rnd() * 6.2832, rnd(), false, TALL[id] > 3 ? 5 : 2);
      const cell = Math.floor(z + HALF) * SIZE + Math.floor(x + HALF);
      for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const q = cell + b * SIZE + a; if (q >= 0 && q < taken.length) taken[q] = 1; }
    }
    place.plants.forEach((p, kind) => {
      if (!p.gap) return;
      const n = Math.floor(SIZE / p.gap);
      for (let j = 0; j < n; j += 1) {
        for (let i = 0; i < n; i += 1) {
          const x = (i + 0.1 + rnd() * 0.8) * p.gap - HALF;
          const z = (j + 0.1 + rnd() * 0.8) * p.gap - HALF;
          const roll = rnd();
          const [grown, any, t] = [rnd(), p.turn ? rnd.range(...p.turn) : rnd() * 6.2832, rnd()];
          const turn = p.flow ? p.flow(x, z) + (any - 3.1416) * 0.12 : any; // leaves in a river lie with the current and end at the surface
          const tone = p.dead?.(x, z) > t ? 2 + t : t; // over 2: a dead coral, overgrown
          if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1) {
            const h = this.height(x, z);
            const cell = Math.floor(z + HALF) * SIZE + Math.floor(x + HALF);
            const [lo, hi] = Array.isArray(p.size) ? p.size : p.size(h); // some grow taller on higher ground
            const s = lo + (hi - lo) * grown;
            const bare = this.cover[cell * 4 + 2] > 200 && h < 0.9 && !p.float; // paths stay clear
            if (!bare && roll < p.at(x, z, h, this.noise, this.veg[cell] / 10, this.mat[cell] / 255) && !(taken[cell] && !p.float)) { this.put(kind, x, z, p.flow ? Math.min(s, 0.12 - h * 1.1) : s, turn, tone, Boolean(p.float), p.gap); taken[cell] = 1; }
          }
        }
      }
    });
    // on: airplants and orchids that sit on trunks, { tree: how many on each }. high: between these heights. grip: where the model holds the bark (up, out).
    place.plants.forEach((p, kind) => {
      if (!p.on) return;
      this.chunks.forEach((list) => list.filter((t) => p.on[place.plants[t.kind].id]).forEach((t) => {
        const { id } = place.plants[t.kind];
        for (let n = Math.floor(p.on[id] + rnd()); n > 0; n -= 1) {
          const [a, s, y] = [rnd() * 6.2832, rnd.range(...p.size), rnd.range(...p.high)];
          const out = girth(id, y / t.s) * t.s - p.grip[1] * s;
          list.push({ kind, x: t.x + Math.sin(a) * out, y: t.y + y - p.grip[0] * s, z: t.z + Math.cos(a) * out, s, turn: a, tone: rnd(), float: false, faces: true });
        }
      }));
    });
  }

  /** Any chunk of the endless world: its real chunk and whether it is mirrored. Null east of the open sea. */
  chunkAt(cx, cz) {
    const wrap = (c) => { const m = ((c % (ACROSS * 2)) + ACROSS * 2) % (ACROSS * 2); return m < ACROSS ? [m, false] : [ACROSS * 2 - 1 - m, true]; };
    if (this.place.shore && cx * CHUNK - HALF >= this.place.shore - 30) return null;
    const [i, fx] = wrap(cx);
    const [j, fz] = wrap(cz);
    // where the real square's middle lies for this copy
    const ox = fx ? (Math.floor(cx / ACROSS) * SIZE) : (Math.floor(cx / ACROSS) * SIZE);
    const oz = Math.floor(cz / ACROSS) * SIZE;
    return { index: j * ACROSS + i, fx: fx ? -1 : 1, fz: fz ? -1 : 1, ox, oz };
  }

  /** Pushes a walker out of tree trunks. */
  clearOf(p, r) {
    const c = this.chunkAt(Math.floor((p.x + HALF) / CHUNK), Math.floor((p.z + HALF) / CHUNK));
    if (!c) return false;
    let hit = false;
    this.solids[c.index].forEach(([x, z, t]) => {
      const [dx, dz] = [p.x - (x * c.fx + c.ox), p.z - (z * c.fz + c.oz)];
      const d = Math.hypot(dx, dz);
      if (d < t + r && d > 1e-4) { const k = (t + r) / d; p.x += dx * (k - 1); p.z += dz * (k - 1); hit = true; } // eslint-disable-line no-param-reassign
    });
    return hit;
  }

  /** Looks for a spot round a point that passes a test. */
  find(rnd, x, z, from, to, test, tries = 24) {
    for (let i = 0; i < tries; i += 1) {
      const a = rnd() * 6.2832;
      const d = from + (to - from) * Math.sqrt(rnd());
      const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      const h = this.height(px, pz);
      if (test(h, px, pz)) return { x: px, z: pz, h };
    }
    return null;
  }
}
