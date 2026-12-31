// Life of the reef that Floridamon has no models of, for tools/plants.mjs: sponges, soft corals and stony corals, each grown from a few rules and painted with its own picture.
// Every grower returns the same as corals.mjs: { top, wide, rgba, bodies: [near, mid] }. A picture is 512 x 512, with holes where alpha is 0.
const TILE = 512;
const TAU = Math.PI * 2;

const dice = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => a.map((v, k) => mix(v, b[k], t));

/** Smooth noise from 0 to 1 that repeats after `every` cells. */
function noise(seed, every) {
  const rnd = dice(seed);
  const grid = Float32Array.from({ length: every * every }, rnd);
  const at = (i, j) => grid[(((j % every) + every) % every) * every + (((i % every) + every) % every)];
  return (x, y) => { const [i, j] = [Math.floor(x), Math.floor(y)]; const [u, v] = [step(0, 1, x - i), step(0, 1, y - j)]; return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v); };
}

/** One picture from a rule for each of its points: (u, v) from 0 to 1 gives [r, g, b, a = 255]. */
function picture(rule) {
  const rgba = Buffer.alloc(TILE * TILE * 4);
  for (let y = 0; y < TILE; y += 1) for (let x = 0; x < TILE; x += 1) rule((x + 0.5) / TILE, (y + 0.5) / TILE, x, y).forEach((c, k) => { rgba[(y * TILE + x) * 4 + k] = Math.max(0, Math.min(255, c)); });
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] === 0) rgba[i] = 0;
  return rgba;
}

/** A body that grows corner by corner. */
class Body {
  constructor() { Object.assign(this, { p: [], n: [], uv: [], shade: [], leaf: [], i: [] }); }

  add(p, uv, shade, leaf = 0, n = [0, 0, 0]) { this.p.push(...p); this.n.push(...n); this.uv.push(...uv); this.shade.push(Math.min(1, shade)); this.leaf.push(leaf); return this.shade.length - 1; }

  /** Joins two rows of corners. */
  sew(a, b) { for (let k = 0; k + 1 < a.length; k += 1) this.i.push(a[k], a[k + 1], b[k], b[k], a[k + 1], b[k + 1]); }

  /** Normals from the triangles. Corners in the same place share theirs, unless they are leaves. */
  smooth() {
    const sum = new Map();
    const key = (v) => [0, 1, 2].map((k) => Math.round(this.p[v * 3 + k] * 5000)).join();
    for (let t = 0; t < this.i.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => this.p.slice(this.i[t + k] * 3, this.i[t + k] * 3 + 3));
      const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      [0, 1, 2].forEach((k) => { const at = key(this.i[t + k]); const s = sum.get(at) ?? [0, 0, 0]; n.forEach((x, j) => { s[j] += x; }); sum.set(at, s); });
    }
    this.leaf.forEach((leaf, v) => { if (leaf) return; const s = sum.get(key(v)) ?? [0, 1, 0]; const l = Math.hypot(...s) || 1; s.forEach((x, k) => { this.n[v * 3 + k] = x / l; }); });
    return this;
  }
}

/** The size of a body. Its picture and both forms of it go on together. */
function done(rgba, bodies) {
  let [top, wide] = [0, 0];
  const { p } = bodies[0];
  for (let i = 0; i < p.length; i += 3) { top = Math.max(top, p[i + 1]); wide = Math.max(wide, Math.hypot(p[i], p[i + 2])); }
  return { top, wide, rgba, bodies: bodies.map((b) => b.smooth()) };
}

/** A round branch along points, thick(t) wide. uv: u once round, v from v0 to v1. */
function branch(body, path, thick, sides, [v0, v1], shade = (t) => 0.4 + 0.6 * t) {
  let old = null;
  let side = [1, 0, 0];
  path.forEach((c, k) => {
    const [a, b] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const d = b.map((x, j) => (x - a[j]) / l);
    const dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
    side = side.map((x, j) => x - d[j] * dot);
    const s = Math.hypot(...side) || 1;
    side = side.map((x) => x / s);
    const up = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
    const t = k / (path.length - 1);
    const row = Array.from({ length: sides + 1 }, (_, i) => { const g = (i / sides) * TAU; const r = thick(t); return body.add(c.map((x, j) => x + (side[j] * Math.cos(g) + up[j] * Math.sin(g)) * r), [i / sides, mix(v0, v1, t)], shade(t)); });
    if (old) body.sew(old, row);
    old = row;
  });
  return body;
}

/** A mound: far(a, h) says how far it reaches in a direction (a round the axis, h from 0 at the foot to 1 on top). Its picture lies on it from the top down, `often` times side by side. */
function mound(far, around, up, flat = 0.75, often = 1) {
  const body = new Body();
  const ring = Array.from({ length: up + 1 }, (_, j) => {
    const g = (j / up) * 1.95; // from the top down to a little under the widest part
    return Array.from({ length: around }, (_u, i) => {
      const a = (i / around) * TAU;
      const r = far(a, Math.cos(g));
      const [f, h] = [Math.sin(g) * r, Math.cos(g) * r * flat];
      return body.add([Math.cos(a) * f, h + 0.02, Math.sin(a) * f], [(Math.cos(a) * g * often) / 3.95, (Math.sin(a) * g * often) / 3.95], 0.30 + 0.70 * step(-0.35, 0.8, Math.cos(g)));
    });
  });
  ring.forEach((row, j) => { if (j) body.sew([...row, row[0]], [...ring[j - 1], ring[j - 1][0]]); });
  return body;
}

/** Winding walls and valleys, as brain corals lay them: two substances that spread and eat each other (Gray and Scott). 0 in a valley, 1 on a wall. */
function maze(steps) {
  const N = TILE;
  let [a, b] = [new Float32Array(N * N).fill(1), new Float32Array(N * N)];
  let [c, d] = [new Float32Array(N * N), new Float32Array(N * N)];
  const rnd = dice(77);
  for (let k = 0; k < 900; k += 1) { const [x, y] = [Math.floor(rnd() * N), Math.floor(rnd() * N)]; for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) { const o = ((y + j + N) % N) * N + ((x + i + N) % N); b[o] = 0.5; a[o] = 0.5; } }
  for (let s = 0; s < steps; s += 1) {
    for (let y = 0; y < N; y += 1) {
      const [up, me, dn] = [((y + N - 1) % N) * N, y * N, ((y + 1) % N) * N];
      for (let x = 0; x < N; x += 1) {
        const [l, r, o] = [(x + N - 1) % N, (x + 1) % N, me + x];
        const [A, B] = [a[o], b[o]];
        const near = (q, v) => 0.2 * (q[me + l] + q[me + r] + q[up + x] + q[dn + x]) + 0.05 * (q[up + l] + q[up + r] + q[dn + l] + q[dn + r]) - v;
        const eat = A * B * B;
        c[o] = A + near(a, A) - eat + 0.029 * (1 - A);
        d[o] = B + 0.5 * near(b, B) + eat - 0.086 * B;
      }
    }
    [a, b, c, d] = [c, d, a, b];
  }
  return (x, y) => step(0.08, 0.30, b[y * N + x]);
}

/** Small stars or cups in rows: how far a point is from the next one (0 in its middle, 1 between them). */
function stars(seed, many) {
  const rnd = dice(seed);
  const at = Array.from({ length: many * many }, () => [rnd() * 0.7 + 0.15, rnd() * 0.7 + 0.15]);
  return (u, v) => {
    const [x, y] = [u * many, v * many];
    let best = 9;
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const [m, n] = [Math.floor(x) + i, Math.floor(y) + j]; const [p, q] = at[(((n % many) + many) % many) * many + (((m % many) + many) % many)]; best = Math.min(best, Math.hypot(x - m - p, y - n - q)); }
    return Math.min(1, best / 0.62);
  };
}

const GROW = {
  /** Brain coral: a boulder with winding valleys, brown walls and paler green ground. */
  boulder_brain_coral() {
    const [walls, patch, fine] = [maze(5200), noise(5, 6), noise(9, 128)];
    const rgba = picture((u, v, x, y) => { const w = walls((x * 2) % TILE, (y * 2) % TILE); const p = patch(u * 6, v * 6); return blend(blend([104, 104, 78], [122, 112, 80], p), blend([150, 118, 84], [168, 136, 98], p), w).map((c) => c * (0.66 + 0.36 * w) * (0.88 + 0.24 * fine(u * 128, v * 128))); });
    const lumps = noise(21, 8);
    const far = (a, h) => 0.52 * (1 + 0.16 * (lumps(4 + Math.cos(a) * 2 * (1 - h), 4 + Math.sin(a) * 2 * (1 - h)) - 0.5) + 0.05 * Math.sin(a * 2 + 1));
    return done(rgba, [mound(far, 26, 13, 0.75, 3), mound(far, 12, 6, 0.75, 3)]);
  },

  /** Mountainous star coral: knobs and skirts in dull green and gold, covered with small cups. */
  star_coral() {
    const [cup, patch, fine] = [stars(31, 58), noise(6, 7), noise(8, 128)];
    const rgba = picture((u, v) => { const c = cup(u, v); const p = patch(u * 7, v * 7); const lit = 0.62 + 0.42 * step(0.25, 0.62, c) - 0.2 * step(0.8, 1, c); return blend([110, 112, 74], [152, 124, 82], p).map((k) => k * lit * (0.88 + 0.24 * fine(u * 128, v * 128))); });
    const knob = stars(12, 7);
    const far = (a, h) => { const s = 0.27 * Math.sqrt(Math.max(0, 1 - h * h)) * (h < 0 ? 1.15 : 1) + 0.02; const k = knob(0.5 + Math.cos(a) * s * (1.4 - 0.5 * h), 0.5 + Math.sin(a) * s * (1.4 - 0.5 * h)); return 0.62 * (1.10 - 0.30 * k * k + 0.07 * Math.sin(a * 3)); };
    return done(rgba, [mound(far, 34, 16, 0.8, 2), mound(far, 15, 7, 0.8, 2)]);
  },

  /** Mustard hill coral: low yellow-green lumps, the kind that still does well. */
  mustard_hill_coral() {
    const [cup, patch] = [stars(41, 46), noise(16, 5)];
    const rgba = picture((u, v) => { const c = cup(u, v); return blend([142, 128, 70], [166, 138, 92], patch(u * 5, v * 5)).map((k) => k * (0.56 + 0.54 * c)); });
    const knob = stars(19, 5);
    const far = (a, h) => { const s = 0.26 * Math.sqrt(Math.max(0, 1 - h * h)) + 0.01; const k = knob(0.5 + Math.cos(a) * s, 0.5 + Math.sin(a) * s); return 0.17 * (1.16 - 0.42 * k * k); };
    return done(rgba, [mound(far, 20, 9, 0.62, 1), mound(far, 9, 4, 0.62, 1)]);
  },

  /** Bladed fire coral: thin mustard plates side by side, pale along the upper edge. */
  fire_coral() {
    const [edge, grain] = [noise(3, 14), noise(14, 160)];
    const rgba = picture((u, v) => {
      const high = 1 - v;
      const rim = 0.80 + 0.17 * (edge(u * 14, 0.5) - 0.5) + 0.06 * (edge(u * 42, 3.5) - 0.5) - 0.9 * Math.max(0, Math.abs(u - 0.5) - 0.36);
      if (high > rim) return [214, 196, 150, 0];
      return [...blend([132, 96, 40], [226, 208, 164], step(rim - 0.13, rim - 0.01, high)).map((c) => c * (0.78 + 0.30 * grain(u * 160, v * 160)) * (0.55 + 0.45 * step(0, 0.5, high))), 255];
    });
    const make = (plates, across, up) => {
      const rnd = dice(90);
      const body = new Body();
      for (let k = 0; k < plates; k += 1) {
        const [a, x, z] = [rnd() * 0.7 - 0.35 + (rnd() < 0.3 ? 1.5 : 0), (rnd() - 0.5) * 0.42, (rnd() - 0.5) * 0.42];
        const [w, h, lean, bend] = [0.20 + rnd() * 0.16, 0.22 + rnd() * 0.2, (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.12];
        const n = [Math.sin(a), 0.35, Math.cos(a)];
        let old = null;
        for (let j = 0; j <= up; j += 1) {
          const t = j / up;
          const row = Array.from({ length: across + 1 }, (_, i) => { const s = i / across - 0.5; const o = lean * t * h + bend * (0.25 - s * s) * 4 * t; return body.add([x + Math.cos(a) * s * w + Math.sin(a) * o, t * h - 0.03, z - Math.sin(a) * s * w + Math.cos(a) * o], [i / across, 1 - t], 0.35 + 0.65 * t, 1, n); });
          if (old) body.sew(old, row);
          old = row;
        }
      }
      return body;
    };
    return done(rgba, [make(17, 3, 3), make(12, 1, 1)]);
  },

  /** Giant barrel sponge: a rough vase, brown and gray, with a deep hole. */
  barrel_sponge() {
    const [rib, spot] = [noise(17, 24), noise(27, 96)];
    // the outside lies in the lower three quarters of the picture, the dark inside above it
    const rgba = picture((u, v) => { const inside = v < 0.25; const r = rib(u * 24, v * 5); const s = spot(u * 96, v * 96); return blend([112, 66, 48], [156, 112, 88], 0.55 * r + 0.45 * s).map((c) => c * (inside ? 0.62 : 0.70 + 0.38 * r) * (0.86 + 0.28 * s)); });
    const wave = noise(37, 12);
    const make = (around, up, down) => {
      const body = new Body();
      const row = (r, y, v, shade) => Array.from({ length: around + 1 }, (_, i) => { const u = i / around; const g = u * TAU; const ribs = 1 + 0.13 * (wave(u * 12, y * 1.6) - 0.5) + 0.05 * Math.cos(g * 2 + 1); return body.add([Math.cos(g) * r * ribs, y, Math.sin(g) * r * ribs], [u * 2, v], shade); });
      const out = (t) => 0.20 + 0.17 * Math.sin(Math.min(1, t * 1.15) * 2.1) - 0.05 * t * t;
      let old = null;
      const sew = (next) => { if (old) body.sew(next, old); old = next; };
      for (let j = 0; j <= up; j += 1) sew(row(out(j / up), -0.04 + (j / up) * 0.66, 1 - 0.74 * (j / up), 0.42 + 0.58 * (j / up)));
      for (let j = 1; j <= down; j += 1) sew(row(mix(out(1) - 0.05, 0.10, (j - 1) / Math.max(1, down - 1)), 0.62 - 0.44 * ((j - 1) / Math.max(1, down - 1)) + (j === 1 ? 0.015 : 0), 0.24 - 0.2 * (j / down), 0.75 - 0.62 * (j / down)));
      return body;
    };
    return done(rgba, [make(26, 9, 4), make(11, 4, 2)]);
  },

  /** Yellow tube sponge: a group of soft pipes, open at the top. */
  tube_sponge() {
    const [soft, pit] = [noise(23, 9), noise(33, 110)];
    const rgba = picture((u, v) => blend([176, 138, 34], [214, 178, 62], soft(u * 9, v * 9)).map((c) => c * (v < 0.2 ? 0.5 : 0.86) * (0.80 + 0.30 * pit(u * 110, v * 110))));
    const make = (pipes, sides, up) => {
      const rnd = dice(51);
      const body = new Body();
      for (let k = 0; k < pipes; k += 1) {
        const a = k * 2.4;
        const out = 0.035 + 0.05 * Math.sqrt(k);
        const [h, r, lean] = [0.24 + rnd() * 0.34 - 0.02 * k, 0.026 + rnd() * 0.014, 0.10 + rnd() * 0.18];
        const at = (t) => [Math.cos(a) * (out + lean * t * t * h), -0.03 + t * h, Math.sin(a) * (out + lean * t * t * h)];
        branch(body, Array.from({ length: up + 1 }, (_, j) => at(j / up)), (t) => r * (0.72 + 0.36 * t + 0.10 * Math.sin(t * 9 + k)), sides, [1, 0.22], (t) => 0.40 + 0.60 * t);
        branch(body, [at(1), at(0.97), at(0.62)].map((p, j) => [p[0], p[1] + (j === 0 ? 0.004 : 0), p[2]]), (t) => r * (t < 0.1 ? 1.08 : 0.80 - 0.2 * t), sides, [0.2, 0.02], (t) => 0.8 - 0.7 * t);
      }
      return body;
    };
    return done(rgba, [make(8, 9, 5), make(6, 5, 2)]);
  },

  /** Sea rods: finger-thick branches that all turn upwards, rough with polyps. They bend with the swell. */
  sea_rod() {
    const [dots, tone] = [stars(61, 44), noise(63, 4)];
    const rgba = picture((u, v) => { const d = dots(u, v); return blend([118, 82, 84], [150, 116, 92], tone(u * 4, v * 4)).map((c) => c * (1.42 - 0.72 * step(0.1, 0.75, d))); });
    const make = (arms, sides, parts) => {
      const rnd = dice(71);
      const body = new Body();
      for (let k = 0; k < arms; k += 1) {
        const s = (k + 0.5) / arms - 0.5;
        const [x, z, h] = [s * 0.62 + (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.22, 0.46 + rnd() * 0.30 - Math.abs(s) * 0.30];
        const fork = 0.06 + 0.16 * Math.abs(s) + rnd() * 0.05;
        const path = Array.from({ length: parts + 1 }, (_, j) => { const t = j / parts; const go = step(0, 0.42, t); return [x * go + Math.sin(t * 5 + k) * 0.012, -0.02 + (t < 0.42 ? fork * (t / 0.42) : fork + (h - fork) * ((t - 0.42) / 0.58)), z * go + Math.cos(t * 4 + k * 2) * 0.012]; });
        branch(body, path, (t) => (t > 0.98 ? 0.004 : 0.0125 - 0.003 * t), sides, [0, 1.6], (t) => 0.42 + 0.58 * t);
      }
      return body;
    };
    return done(rgba, [make(17, 5, 7), make(11, 3, 4)]);
  },

  /** Sea plumes: tall feathers of a soft coral, purple and gray, that sway like palms. */
  sea_plume() {
    const rnd = dice(81);
    const rgba = Buffer.alloc(TILE * TILE * 4);
    const dot = (x, y, r, colour) => { for (let j = Math.floor(y - r); j <= y + r; j += 1) for (let i = Math.floor(x - r); i <= x + r; i += 1) if (i >= 0 && j >= 0 && i < TILE && j < TILE && Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r) { const o = (j * TILE + i) * 4; colour.forEach((c, k) => { rgba[o + k] = c; }); rgba[o + 3] = 255; } };
    // two feathers side by side: a rib, and on both sides fine twigs that hang over
    [0, 1].forEach((half) => {
      const mid = TILE * (0.25 + half * 0.5);
      const base = half ? [168, 122, 150] : [158, 126, 122];
      for (let y = TILE - 6; y > 26; y -= 4.6) {
        const t = 1 - y / TILE;
        const long = TILE * 0.235 * step(0, 0.16, t) * (1 - 0.72 * step(0.55, 1, t)) * (0.86 + rnd() * 0.14);
        [-1, 1].forEach((way) => { const lit = 0.78 + rnd() * 0.42; const rise = 0.62 + rnd() * 0.25; for (let s = 0; s < 1; s += 0.9 / long) { const x = mid + way * long * s; const at = y - long * rise * (s - 0.42 * s * s); dot(x, at, 1.75 - 0.4 * s, base.map((c) => c * lit * (0.86 + 0.22 * s + 0.2 * (rnd() - 0.5)))); } });
      }
      for (let y = TILE - 1; y > 20; y -= 1) dot(mid + Math.sin(y * 0.02) * 1.5, y, 2.6 - 1.0 * (1 - y / TILE), [96, 74, 86]);
    });
    const make = (plumes, parts, planes) => {
      const roll = dice(83);
      const body = new Body();
      for (let k = 0; k < plumes; k += 1) {
        const a = k * 2.4 + roll() * 0.6;
        const [h, w, lean, from] = [0.66 + roll() * 0.62, 0.075 + roll() * 0.035, 0.18 + roll() * 0.50, k ? 0.04 + roll() * 0.20 : 0];
        const half = k % 2;
        for (let q = 0; q < planes; q += 1) {
          const turn = a + Math.PI / 2 + q * 1.35;
          let old = null;
          for (let j = 0; j <= parts; j += 1) {
            const t = j / parts;
            const o = 0.03 + lean * (0.35 * t + 0.65 * t * t) * h;
            const [x, y, z] = [Math.cos(a) * o, from + t * h * (1 - 0.34 * t * t * lean * 2), Math.sin(a) * o];
            const row = [-1, 0, 1].map((s) => body.add([x + Math.cos(turn) * s * w, y - Math.abs(s) * 0.035, z + Math.sin(turn) * s * w], [0.25 + half * 0.5 + s * 0.245, 1 - t], 0.45 + 0.55 * t, 1, [Math.cos(a) * 0.5, 0.75, Math.sin(a) * 0.5]));
            if (old) body.sew(old, row);
            old = row;
          }
        }
      }
      return body;
    };
    return done(rgba, [make(16, 6, 2), make(10, 2, 1)]);
  },
};

export default function grow(id) { return GROW[id](); }
