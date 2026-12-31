// Shapes for the things people leave or build: everything is put together from round, bent and rounded pieces with a colour for every corner, so that dirt, rust and stripes need no pictures.
import * as THREE from 'three';
import { at, Build } from '../props.js';
import { clamp, lerp, random, smooth } from '../util.js';

const v3 = (p) => new THREE.Vector3(...p);
export const scaled = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => at(x, y, z, rx, ry, rz).multiply(new THREE.Matrix4().makeScale(sx, sy, sz));

/** Cheap spots, 0 to 1, for dirt and wear. */
export const spots = (x, y, z, k = 9) => clamp(0.5 + 0.25 * Math.sin(x * k + 2.1 * Math.sin(z * k * 0.7)) + 0.25 * Math.sin(z * k * 1.3 + y * k * 0.9 + 1.7 * Math.sin(x * k * 0.6 + 1)));
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export class Body extends Build {
  constructor(seed = 7) { super(); this.rnd = random(seed); }

  /** colour: three numbers, or a rule that gives them for a corner (x, y, z). */
  add(shape, colour, matrix, part = 0) {
    const from = this.p.length;
    super.add(shape, typeof colour === 'function' ? [0, 0, 0] : colour, matrix, part);
    if (typeof colour === 'function') for (let i = from; i < this.p.length; i += 3) { const c = colour(this.p[i], this.p[i + 1], this.p[i + 2]); this.c[i] = c[0]; this.c[i + 1] = c[1]; this.c[i + 2] = c[2]; } // eslint-disable-line prefer-destructuring
  }

  /** A box with rounded edges. */
  soft([x, y, z], [w, h, d], r, colour, turn = [0, 0, 0]) {
    const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
    const [p, n] = [g.attributes.position, g.attributes.normal];
    const half = [w / 2, h / 2, d / 2];
    const edge = (v, a) => { const k = Math.round((Math.abs(v) - 0.1) * 5); return Math.sign(v) * [a - r, a - r * 0.35, a][k]; }; // the corners sit close to the edges
    for (let i = 0; i < p.count; i += 1) {
      const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) => edge(v, half[k]));
      const inner = q.map((v, k) => clamp(v, r - half[k], half[k] - r));
      const out = q.map((v, k) => v - inner[k]);
      const l = Math.hypot(...out) || 1;
      p.setXYZ(i, ...inner.map((v, k) => v + (out[k] / l) * r));
      n.setXYZ(i, ...out.map((v) => v / l));
    }
    this.add(g, colour, at(x, y, z, ...turn));
  }

  /** A dry leaf, pointed at both ends and a little folded: as few corners as possible. */
  leaf([x, y, z], [w, d], colour, turn = [0, 0, 0]) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, d / 2, w / 2, w * 0.2, 0, 0, 0, -d / 2, 0, 0, d / 2, 0, 0, -d / 2, -w / 2, w * 0.2, 0], 3));
    g.computeVertexNormals();
    this.add(g, colour, at(x, y, z, ...turn));
  }

  chip([x, y, z], size, colour, turn = [0, 0, 0]) { this.add(new THREE.BoxGeometry(...size), colour, at(x, y, z, ...turn)); }

  /** Turned on a wheel: [radius, height] from the bottom up. Two points close together make a sharp edge. */
  turned(profile, colour, matrix = null, round = 24) { this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), round), colour, matrix); }

  /** A pipe or a rope through some points. */
  pipe(points, r, colour, round = 6, steps = points.length * 4) { this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v3)), steps, r, round), colour); }

  /** A straight pipe with bends only at its corners. */
  frame(points, r, colour, round = 6) {
    for (let i = 1; i < points.length; i += 1) { this.stick(points[i - 1], points[i], r, r, colour, round); if (i < points.length - 1) this.ball(points[i], r, colour, 6); }
  }

  /** A post that may get thinner. */
  stick(a, b, ra, rb, colour, round = 7) {
    const [p, q] = [v3(a), v3(b)];
    const way = q.clone().sub(p);
    this.add(new THREE.CylinderGeometry(rb, ra, way.length(), round), colour, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).setPosition(p.add(q).multiplyScalar(0.5)));
  }

  /** A thin wire: four sides are enough. */
  wire(a, b, r, colour) { this.stick(a, b, r, r, colour, 3); }

  ball([x, y, z], r, colour, round = 10) { this.add(new THREE.SphereGeometry(r, round, Math.max(4, round * 0.7)), colour, at(x, y, z)); }

  /** Loose corners: a list of triangles, with normals of their own or flat ones. Each triangle is turned to the side its normals point to. */
  sheet(points, colour, normals = null) {
    const g = new THREE.BufferGeometry();
    for (let i = 0; normals && i < points.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3().fromArray(points, i + k));
      if (b.clone().sub(a).cross(c.clone().sub(a)).dot(new THREE.Vector3().fromArray(normals, i)) < 0) [points, normals].forEach((l) => { const [q, r] = [l.slice(i + 3, i + 6), l.slice(i + 6, i + 9)]; l.splice(i + 3, 6, ...r, ...q); });
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    if (normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); else g.computeVertexNormals();
    this.add(g, colour);
  }

  /** A skin over ribs: ribs[i] is a row of points, all rows equally long. Round along the ribs, with an edge at every rib when crisp. */
  skin(ribs, colour, crisp = false) {
    const m = ribs[0].length;
    const strips = crisp ? Array.from({ length: m - 1 }, (_, k) => ribs.map((r) => [r[k], r[k + 1]])) : [ribs];
    strips.forEach((rows) => {
      const n = rows[0].length;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
      const index = [];
      for (let i = 0; i < rows.length - 1; i += 1) for (let k = 0; k < n - 1; k += 1) { const a = i * n + k; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
      g.setIndex(index);
      g.computeVertexNormals();
      this.add(g, colour);
    });
  }

  /** A boat's hull with the bow at +z. rows: [z, half width, keel, chine height, deck height]. The deck lies a little below the rim. */
  hull(rows, side, bottom, deck, low = 0.06) {
    const n = 26;
    const curve = new THREE.CatmullRomCurve3(rows.map(([z, w, keel]) => new THREE.Vector3(z, w, keel)), false, 'centripetal');
    const other = new THREE.CatmullRomCurve3(rows.map(([z, , , chine, top]) => new THREE.Vector3(z, chine, top)), false, 'centripetal');
    const ribs = Array.from({ length: n + 1 }, (_, i) => { const [a, b] = [curve.getPoint(i / n), other.getPoint(i / n)]; return { z: a.x, w: Math.max(a.y, 0.005), keel: a.z, chine: b.y, top: b.z }; });
    const half = (s) => ribs.map((r) => [[0, r.keel, r.z], [s * r.w * 0.80, r.chine, r.z], [s * r.w * 0.97, lerp(r.chine, r.top, 0.55), r.z], [s * r.w, r.top, r.z]]);
    [1, -1].forEach((s) => {
      const h = half(s);
      this.skin(h.map((r) => r.slice(0, 2)), bottom);
      this.skin(h.map((r) => r.slice(1)), side);
      this.skin(ribs.map((r) => [[s * r.w, r.top, r.z], [s * r.w * 0.94, r.top + 0.015, r.z], [s * r.w * 0.93, r.top - low, r.z]]), side, true);
      this.skin(ribs.map((r) => [[s * r.w * 0.93, r.top - low, r.z], [0, r.top - low, r.z]]), deck);
    });
    const [e] = ribs; // the flat stern
    this.sheet([[0, e.keel], [e.w * 0.8, e.chine], [e.w, e.top], [-e.w, e.top], [-e.w * 0.8, e.chine]].flatMap((_, i, l) => (i > 0 && i < 4 ? [...l[0], e.z, ...l[i], e.z, ...l[i + 1], e.z] : [])), side);
  }

  /** Dirt that rises from the ground and stains all over. low: how high it reaches. */
  dirty(low = 0.2, much = 0.5, dirt = [0.12, 0.09, 0.055]) {
    for (let i = 0; i < this.p.length; i += 3) {
      if (this.c[i] <= 1.5) { // not the lamps
        const [x, y, z] = [this.p[i], this.p[i + 1], this.p[i + 2]];
        const k = much * clamp(smooth(low, 0, y) * (0.35 + spots(x, y, z, 14)) + 0.35 * smooth(0.55, 0.95, spots(z, x, y, 5)));
        for (let j = 0; j < 3; j += 1) this.c[i + j] = lerp(this.c[i + j], dirt[j], clamp(k));
      }
    }
    return this;
  }

  /** The bare lists, for the heap that draws all things at once. cast: how many corners throw a shadow. */
  lists() { return { p: Float32Array.from(this.p), n: Float32Array.from(this.n), c: Float32Array.from(this.c), cast: this.cast ?? this.p.length / 3 }; }
}

const LETTERS = { S: '111100111001111', L: '100100100100111', O: '111101101101111', W: '101101111111101', P: '111101111100100', E: '111100110100111', D: '110101101101110', N: '110101101101101', A: '010101111101101', K: '101110100110101', M: '101111111101101', I: '111010010010111', U: '101101101101111', B: '110101110101110', R: '110101110101101', F: '111100110100100', T: '111010010010010', G: '111100101101111', H: '101101111101101', X: '101101010101101', C: '111100100100111', Y: '101101010010010', Z: '111001010100111' };
/** A line of block letters on a flat sign, its middle at (x, y, z), looking to +z. */
export function write(b, words, [x, y, z], size, colour) {
  const step = size / 5;
  const wide = words.length * step * 4 - step;
  [...words].forEach((l, i) => [...(LETTERS[l] ?? '')].forEach((on, k) => { if (on === '1') b.add(new THREE.BoxGeometry(step * 1.04, step * 1.04, 0.006), colour, at(x - wide / 2 + step / 2 + i * step * 4 + (k % 3) * step, y + size / 2 - step / 2 - Math.floor(k / 3) * step, z)); }));
}
