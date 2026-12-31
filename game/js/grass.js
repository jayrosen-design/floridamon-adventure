// Grass blade by blade, lit at the corners of each blade so that thousands of overlapping pixels stay cheap. Each square of 8 m holds the same blades; far away fewer are drawn, and wider, so nothing pops.
import * as THREE from 'three';
import { LIGHT, PUSH, surface, U } from './light.js';
import Meadow from './meadow.js';
import { random } from './util.js';

export const CELL = 8;
const LEVELS = [[0, 1, 3, 40], [0, 0.78, 2, 40], [0, 0.25, 2, 220], [0, 0.0625, 1, 900]]; // from and to which rank the blades are drawn, bends in a blade, most squares

/** What grows from one seed: used for every corner of a blade, or by the card for every seed, see meadow.js. */
export const SPROUT = /* glsl */`
uniform vec3 uReach, uCrowd; // uCrowd: how many times as many blades stand near the eye, up to where, and where the last of these end
uniform vec2 uSize;
#ifdef CUT
uniform float uThin; // the share of all blades that is drawn
#endif
struct Blade { vec2 root; float ground, tall, wide, turn, id, id2, high, tone, ash; };
float hash1(float n) { return fract(sin(n) * 43758.5453); }
// cell: the corner of a square. seed: where in the square, turn, rank
Blade sprout(vec2 cell, vec4 seed) {
  Blade b;
  vec2 f = vec2(hash1(cell.x * 0.37 + cell.y * 1.71), hash1(cell.x * 2.13 - cell.y * 0.53));
  vec2 q = seed.xy;
  if (f.x > 0.5) q.x = ${CELL}.0 - q.x;
  if (f.y > 0.5) q = q.yx;
  vec2 root = cell + q;
  float rank = seed.w;
  float id = hash1(rank * 91.7 + f.x * 7.0);
  float id2 = hash1(rank * 47.1 + f.y * 13.0);
  vec4 cover = textureLod(uCover, mapAt(root), 0.0);
  float ground = landAt(root);
  float d = distance(vec3(root.x, ground, root.y), uEye);
  float keep = uClip > -1.0 ? 0.0625 : d < uReach.x ? mix(1.0, 0.25, smoothstep(uReach.x * 0.45, uReach.x, d)) : d < uReach.y ? mix(0.25, 0.0625, smoothstep(uReach.x, uReach.y, d)) : 0.0625;
  float few = keep * mix(uCrowd.x, 1.0, smoothstep(uCrowd.y, uCrowd.z, d));
  #ifdef CUT
  few *= uThin; // fewer while the picture comes too slowly
  #endif
  float on = smoothstep(few, few * 0.8, rank) * smoothstep(uReach.z, uReach.z * 0.8, d);
  float isTall = step(id, cover.r * 1.05 - 0.04);
  float isShort = (1.0 - isTall) * step(id2, cover.g * 1.1 - 0.05);
  float tone = textureLod(uNoise, root * 0.07, 0.0).r;
  float tall = isTall * uSize.x * (0.45 + 0.75 * id2) * (0.75 + tone * 0.5) + isShort * uSize.y * (0.35 + 0.95 * id) * (0.6 + tone * 0.8);
  tall *= on * (1.0 - cover.a * 0.45);
  // a fire leaves short black stubble, and fresh green comes back
  float ash = burntAt(root);
  tall *= mix(1.0, 0.14 + 0.24 * smoothstep(40.0, 120.0, ash + (id2 - 0.5) * 40.0), smoothstep(0.0, 1.6, ash));
  tall *= 1.0 - 0.9 * inWay(vec3(root.x, max(ground, uGap.y) + min(tall, 0.3) * 0.5, root.y));
  float wide = (isTall > 0.5 ? 0.0058 : 0.0040) / sqrt(keep) * (1.0 + 0.6 * id) * (d > uReach.x ? 1.35 : 1.0);
  b.root = root; b.ground = ground; b.tall = tall; b.id = id; b.id2 = id2; b.high = isTall; b.tone = tone; b.ash = ash;
  // a blade right before the eye would look like a pole and hide the animal
  b.wide = max(wide, d * 0.00085) * smoothstep(0.15, 0.8, distance(vec3(root.x, clamp(cameraPosition.y, ground, ground + tall), root.y), cameraPosition) / uSmall);
  b.turn = seed.z + f.x * 6.28;
  return b;
}
`;

export default class Grass {
  constructor(place, land, quality) {
    this.land = land;
    this.reach = quality.grass.reach;
    const { grass } = place;
    const [d0, d1, d2] = this.reach;
    // from here on a square is drawn at the next level. The shader has dropped just as many blades by then, so nothing changes to the eye
    this.from = [0, quality.name === 'high' ? d0 * 0.65 : d0, d0, d1];
    (U.uGrassFar ??= { value: 0 }).value = d2;
    const count = Math.round((CELL * CELL * quality.grass.dense * (grass.thick ?? 1)) / 16) * 16;
    // small animals look through the grass from below, so round the eye there is more of it: blades of a rank above 1
    const [near, , end] = quality.grass.near;
    this.near = near > 1 ? end : 0;
    const shapes = near > 1 ? [...LEVELS, [1, near, 3, 40]] : LEVELS;
    const looks = {
      side: THREE.DoubleSide,
      uniforms: { uReach: { value: new THREE.Vector3(d0, d1, d2) }, uCrowd: { value: new THREE.Vector3(...quality.grass.near) }, uLowG: { value: new THREE.Vector3(...grass.low) }, uHighG: { value: new THREE.Vector3(...grass.high) }, uTurf: { value: new THREE.Vector3(...grass.turf) }, uSize: { value: new THREE.Vector2(grass.tall, grass.short) } },
      vertex: /* glsl */`
        ${PUSH}
        attribute vec4 blade; // where in the square, turn, rank
        attribute vec2 cell;
        uniform vec3 uLowG, uHighG, uTurf;
        centroid varying vec3 vC;
        varying vec3 vRoot;
        ${SPROUT}
        ${LIGHT}
        #ifdef CUT
        readonly buffer Chosen { vec4 chosen[]; };
        uniform int uFrom;
        #endif
        void main() {
          #ifdef CUT
          int k = (uFrom + gl_InstanceIndex) * 3;
          vec4 c0 = chosen[k], c1 = chosen[k + 1], c2 = chosen[k + 2];
          Blade b = Blade(c0.xy, c0.z, c0.w, c1.x, c1.y, c1.z, c1.w, c2.x, c2.y, c2.z);
          #else
          Blade b = sprout(cell, blade);
          #endif
          float tall = b.tall;
          if (tall < 0.02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 root = b.root;
          float ground = b.ground, wide = b.wide, id = b.id, id2 = b.id2, isTall = b.high, tone = b.tone, a = b.turn;
          float burnt = smoothstep(0.0, 1.6, b.ash);
          float fresh = smoothstep(40.0, 120.0, b.ash + (id2 - 0.5) * 40.0);
          float t = position.y;
          vec2 side = vec2(cos(a), sin(a));
          vec2 lean = vec2(-side.y, side.x) * (isTall > 0.5 ? 0.20 : 0.42) * (0.4 + id);
          vec3 p = vec3(root.x, ground - 0.02, root.y);
          p.xz += side * position.x * wide * (1.0 - t * t * 0.92) + lean * t * t * tall;
          p.y += t * tall * (1.0 - 0.16 * dot(lean, lean) * t);
          p += windAt(vec3(root.x, ground + t * tall, root.y), t * t * tall * 0.62);
          p += pushAt(vec3(root.x, ground, root.y), tall) * t;
          p.y = max(p.y, ground + 0.004 * t);
          vec3 n = normalize(vec3(lean.x * 0.7 - side.y * position.x * 0.5, 1.0, lean.y * 0.7 + side.x * position.x * 0.5));
          vec3 top = isTall > 0.5 ? mix(uHighG, uHighG * vec3(0.72, 0.92, 0.62), id) : uTurf * (0.8 + 0.5 * id2);
          top = mix(top, vec3(0.52, 0.42, 0.22), step(0.86, id2) * 0.75 * isTall);
          top = mix(top, vec3(0.30, 0.17, 0.07), isTall * step(0.72, id) * smoothstep(0.80, 0.94, t));
          vec3 c = mix(isTall > 0.5 ? uLowG : uTurf * 0.45, top, smoothstep(0.0, 0.85, t)) * (0.72 + tone * 0.55) * tintAt(root, 0.7);
          c = mix(c, mix(vec3(0.018, 0.016, 0.014), vec3(0.120, 0.230, 0.045) * (0.4 + t), fresh), burnt);
          vec3 at = vec3(root.x, ground + tall * 0.6, root.y);
          float bright = shadowAt(at, vec3(0.0, 1.0, 0.0)) * cloudShade(root);
          float ao = mix(0.30, 1.0, smoothstep(0.0, 0.8, t));
          c = shade(c, n, p, 0.55, 0.35 * t, ao, 0.5 * t, bright * mix(0.45, 1.0, t));
          vC = veil(c, p);
          vRoot = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragment: 'centroid varying vec3 vC; varying vec3 vRoot; void main() { if (vRoot.y < uClip) discard; gl_FragColor = vec4(vC, 1.0); }',
    };
    this.material = surface(looks);
    this.group = new THREE.Group();
    const rnd = random(77);
    const seeds = new Float32Array(Math.round(count * near) * 4); // where in the square, turn, rank
    for (let i = 0; i < seeds.length / 4; i += 1) seeds.set([rnd() * CELL, rnd() * CELL, rnd() * 6.2832, (i + 0.5) / count], i * 4);
    const parts = shapes.map(([first, last, bends, most]) => [Math.round(count * first), Math.round(count * last), bends, most]);
    const shape = ([first, last, bends]) => {
      const n = Math.max(1, last - first);
      const per = bends * 2 + 1;
      const pos = new Float32Array(n * per * 3);
      const blade = new Float32Array(n * per * 4);
      const index = [];
      for (let i = 0, k = 0; i < n; i += 1) {
        const b = seeds.subarray((first + i) * 4, (first + i) * 4 + 4);
        for (let s = 0; s < per; s += 1, k += 1) {
          const row = Math.floor(s / 2);
          pos[k * 3] = s === per - 1 ? 0 : (s % 2) * 2 - 1;
          pos[k * 3 + 1] = row / bends;
          blade.set(b, k * 4);
        }
        const o = i * per;
        for (let r = 0; r < bends - 1; r += 1) index.push(o + r * 2, o + r * 2 + 1, o + r * 2 + 2, o + r * 2 + 1, o + r * 2 + 3, o + r * 2 + 2);
        index.push(o + per - 3, o + per - 2, o + per - 1);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('blade', new THREE.BufferAttribute(blade, 4));
      g.setIndex(index);
      return g;
    };
    // with WebGPU the card can choose the blades itself, and then draw several times as many
    this.meadow = quality.grass.cut ? new Meadow(looks, parts, seeds, [...this.from.slice(1), d2, end]) : null;
    this.levels = this.meadow?.levels ?? parts.map((p) => this.squares(shape(p), p[3]));
    if (this.meadow) this.group.add(...this.levels.map((l) => l.mesh));
    this.mirror = quality.mirrorGrass ? this.squares(shape(parts[3]), 1200) : null; // a few wide blades are enough for all grass in the water
    this.box = new THREE.Box3();
    this.grow = place.grass.tall;
    this.known = new Map();
  }

  /** A list of squares that hold the blades of a shape. */
  squares(shape, most) {
    const g = new THREE.InstancedBufferGeometry().setIndex(shape.index);
    ['position', 'blade'].forEach((k) => g.setAttribute(k, shape.attributes[k]));
    const cells = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('cell', cells);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, cells, most, n: 0 };
  }

  /** Does any grass grow in this square? */
  grows(x, z) {
    const key = `${x},${z}`;
    let v = this.known.get(key);
    if (v === undefined) {
      v = 0;
      for (let b = 0.5; b < CELL; b += 1.75) for (let a = 0.5; a < CELL; a += 1.75) if (this.land.coverAt(x + a, z + b, 0) > 0.05 || this.land.coverAt(x + a, z + b, 1) > 0.06) v = 1;
      const h = this.land.height(x + CELL / 2, z + CELL / 2) + this.land.tide;
      v = v ? h + 10 : 0;
      if (this.known.size > 9000) this.known.clear();
      this.known.set(key, v);
    }
    return v;
  }

  /** wet: from which distance on the water mirrors grass. */
  fill(eye, frustum, wet) {
    const d2 = this.reach[2];
    const { levels, from, mirror } = this;
    const lists = mirror ? [...levels, mirror] : levels;
    lists.forEach((l) => { l.n = 0; }); // eslint-disable-line no-param-reassign
    const add = (l, x, z) => { if (l.n < l.most) { l.cells.array[l.n * 2] = x; l.cells.array[l.n * 2 + 1] = z; l.n += 1; } }; // eslint-disable-line no-param-reassign
    const r = Math.ceil(d2 / CELL);
    const [cx, cz] = [Math.floor(eye.x / CELL), Math.floor(eye.z / CELL)];
    for (let j = -r; j <= r; j += 1) {
      for (let i = -r; i <= r; i += 1) {
        const [x, z] = [(cx + i) * CELL, (cz + j) * CELL];
        const [dx, dz] = [Math.max(x - eye.x, 0, eye.x - x - CELL), Math.max(z - eye.z, 0, eye.z - z - CELL)];
        const flat = dx * dx + dz * dz;
        if (flat < d2 * d2) {
          const g = this.grows(x, z);
          if (g) {
            const h = g - 10 - this.land.tide;
            this.box.min.set(x - 0.5, h - 0.8, z - 0.5);
            this.box.max.set(x + CELL + 0.5, h + this.grow * 1.6 + 0.6, z + CELL + 0.5);
            if (frustum.intersectsBox(this.box)) {
              const up = Math.max(0, eye.y - h - 1);
              const d = Math.sqrt(flat + up * up);
              let level = 3;
              while (d < from[level]) level -= 1;
              if (d < d2) { add(levels[level], x, z); if (d < this.near) add(levels[4], x, z); if (mirror && Math.sqrt(flat) + CELL * 1.5 > wet) add(mirror, x, z); }
            }
          }
        }
      }
    }
    lists.forEach(({ mesh, cells, n }) => { if (!mesh.geometry.indirect) mesh.geometry.instanceCount = n; mesh.visible = n > 0; cells.clearUpdateRanges(); cells.addUpdateRange(0, n * 2); cells.needsUpdate = true; }); // eslint-disable-line no-param-reassign
    this.reflect(false);
  }

  /** Shows what belongs into the mirror of the water (on), or what stands in the world. */
  reflect(on) { this.levels.forEach((l) => { l.mesh.visible = !on && l.n > 0; }); if (this.mirror) this.mirror.mesh.visible = on && this.mirror.n > 0; } // eslint-disable-line no-param-reassign
}
