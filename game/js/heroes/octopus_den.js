// The den of the octopus: a hole under a heap of rock with empty shells in front of it, and the stones that close it for the day.
import * as THREE from 'three';
import { surface } from '../light.js';
import { clamp, damp, random, smooth, TAU } from '../util.js';

const WIDE = 0.62; // how far the heap reaches (m)
const STONES = 3;

const vertex = /* glsl */`
  attribute vec4 tint; // a color, and 0 for bare rock
  varying vec3 vP, vN;
  varying vec4 vC;
  void main() {
    vC = tint;
    vN = mat3(modelMatrix) * normal;
    vP = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
const fragment = /* glsl */`
  uniform vec3 uBedRock;
  varying vec3 vP, vN;
  varying vec4 vC;
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec2 q = vP.xz * 1.6 + vP.y * vec2(1.1, 0.8);
    float rough = clamp(0.5 + (texture(uNoise, q).g - 0.5) * 1.6 + (texture(uNoise, q * 4.1).g - 0.5) * 1.2, 0.0, 1.2);
    vec3 rock = uBedRock * (0.35 + rough * 1.7) * tintAt(vP.xz + vP.y, 0.7) * vC.rgb;
    vec3 c = mix(rock, vC.rgb * (0.7 + 0.4 * rough), vC.a);
    gl_FragColor = vec4(veil(shade(c, n, vP, 0.8, 0.3, 1.0, 0.0, 1.0), vP), 1.0);
  }`;

/** One body out of many lumps: rocks with dents, and shells. */
class Heap {
  constructor(seed, hollow) { Object.assign(this, { rnd: random(seed), hollow, p: [], n: [], c: [] }); }

  add(g, colour, [x, y, z], [w, h, d], turn = [0, 0, 0]) {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(w, h, d)));
    const [p, n] = [g.attributes.position.array, g.attributes.normal.array];
    for (let i = 0; i < p.length; i += 3) {
      // the light does not reach into the hole
      const deep = smooth(0.26, 0.12, Math.abs(p[i])) * smooth(0.36, 0.26, p[i + 1]) * smooth(0.34, 0.16, p[i + 2]) * (this.hollow && !colour[3] ? 1 : 0);
      this.p.push(p[i], p[i + 1], p[i + 2]);
      this.n.push(n[i], n[i + 1], n[i + 2]);
      this.c.push(...colour.slice(0, 3).map((v) => v * (1 - 0.94 * deep)), colour[3] ?? 0);
    }
    g.dispose();
  }

  rock(at, size, tone = 1) {
    const { rnd } = this;
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position;
    const s = [rnd() * 9, rnd() * 9, rnd() * 9];
    for (let i = 0; i < p.count; i += 1) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const k = 1 + 0.13 * Math.sin(x * 3.1 + s[0] + 1.3 * Math.sin(y * 2.7 + s[1])) + 0.09 * Math.sin(z * 5.3 + s[2] + y * 3) + 0.05 * Math.sin(x * 9 + z * 8 + s[0]) * Math.sin(y * 10 + s[1]);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    // corners in the same place share one normal, so that the rock is round
    g.computeVertexNormals();
    const sum = new Map();
    const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 1) { const v = sum.get(key(i)) ?? new THREE.Vector3(); sum.set(key(i), v.add(new THREE.Vector3().fromBufferAttribute(n, i))); }
    for (let i = 0; i < p.count; i += 1) { const v = sum.get(key(i)); n.setXYZ(i, ...v.clone().normalize().toArray()); }
    this.add(g, [tone, tone, tone], at, size, [0, rnd() * TAU, 0]);
  }

  shell(x, z) {
    const { rnd } = this;
    const s = rnd.range(0.022, 0.05);
    const colour = rnd.pick([[0.62, 0.56, 0.47], [0.70, 0.60, 0.50], [0.66, 0.40, 0.30], [0.50, 0.30, 0.20], [0.74, 0.70, 0.62]]);
    if (rnd.chance(0.3)) this.add(new THREE.ConeGeometry(0.8, 2.2, 7).toNonIndexed(), [...colour, 1], [x, s * 0.6, z], [s, s, s], [1.35, rnd() * TAU, 0]); // a snail
    else this.add(new THREE.SphereGeometry(1, 9, 4, 0, TAU, 0, 1.35).toNonIndexed(), [...colour, 1], [x, s * (rnd.chance(0.4) ? 0.45 : 0.05), z], [s, s * 0.5, s * rnd.range(0.7, 1)], [rnd.chance(0.4) ? Math.PI + 0.3 : 0.15, rnd() * TAU, 0]); // half a clam, or the back of a crab
  }

  done() {
    const g = new THREE.BufferGeometry();
    [['position', this.p, 3], ['normal', this.n, 3], ['tint', this.c, 4]].forEach(([k, list, n]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list), n)));
    return g;
  }
}

export default class Den {
  /** free(x, z): how far the nearest coral is. near: where the night begins. rnd: other stones every night, the same hole. */
  constructor(land, free, near, rnd) {
    Object.assign(this, { land, shut: 0, shape: [WIDE, [0.42, 0.42, 0.42, 0.41, 0.39, 0.35, 0.25, 0.08]] });
    let most = -1e9;
    for (let a = 0; a < 24; a += 1) {
      for (let d = 6; d <= 11; d += 0.5) {
        const [x, z] = [near[0] + Math.sin(a / 24 * TAU) * d, near[1] + Math.cos(a / 24 * TAU) * d];
        const room = Math.min(free(x, z), 1.5) - d * 0.02;
        if (room > most) { most = room; Object.assign(this, { x, z }); }
      }
    }
    this.y = land.height(this.x, this.z);
    this.yaw = Math.atan2(near[0] - this.x, near[1] - this.z); // the hole looks to where it hunts
    this.mouth = this.at(0, 0.66);
    this.stones = [];
    for (let i = 0; i < 400 && this.stones.length < STONES; i += 1) {
      const [a, d] = [rnd() * TAU, rnd.range(2.5, 3 + i * 0.02)];
      const [x, z] = [this.x + Math.sin(a) * d, this.z + Math.cos(a) * d];
      if (free(x, z) > 0.2 && this.stones.every((s) => Math.hypot(s.x - x, s.z - z) > 2)) this.stones.push({ x, z, y: land.height(x, z) + 0.05, turn: rnd() * TAU, is: 'lost' });
    }
  }

  /** From the den's own view to the world: to its left, and out of the hole. */
  at(side, out) { const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)]; return { x: this.x + c * side + s * out, z: this.z - s * side + c * out }; }

  /** Carries stones along and sets them down at the door. In the end they close it. */
  update(dt, p) {
    this.shut = p.state === 'sleep' ? this.shut + dt : 0;
    this.stones.forEach((s, n) => {
      const k = n - 1;
      let to = null;
      let up = 0.055;
      if (s.is === 'held') { const a = p.yaw + k * 0.75; to = { x: p.x + Math.sin(a) * 0.14, z: p.z + Math.cos(a) * 0.14 }; up = null; }
      if (s.is === 'home') { const closed = smooth(0.5 + n * 0.25, 1.1 + n * 0.25, this.shut); to = this.at((k === 0 ? 0.36 : k * 0.27) * (1 - closed) + k * 0.10 * closed, 0.62 - 0.22 * closed + (k === 0 ? 0.12 * (1 - closed) : 0)); up = 0.055 + (k === 0 ? 0.09 * closed : 0); }
      if (!to) return;
      const rate = s.is === 'held' ? 14 : 5;
      Object.assign(s, { x: damp(s.x, to.x, rate, dt), z: damp(s.z, to.z, rate, dt), y: damp(s.y, up === null ? p.y + 0.035 : this.land.height(to.x, to.z) + up, rate, dt) });
    });
  }

  /** Builds what is seen. It goes with the group when the place is left. */
  build(group, rock) {
    const material = () => surface({ vertex, fragment, uniforms: { uBedRock: { value: new THREE.Vector3(...rock) } }, side: THREE.DoubleSide });
    const h = new Heap(31, true);
    h.rock([0, 0.13, -0.30], [0.50, 0.34, 0.27]);
    h.rock([-0.36, 0.10, 0.02], [0.20, 0.28, 0.32], 0.9);
    h.rock([0.37, 0.09, 0.0], [0.21, 0.25, 0.33], 1.1);
    h.rock([0.02, 0.37, 0.03], [0.44, 0.11, 0.33], 1.05);
    h.rock([0, 0.12, -0.06], [0.22, 0.18, 0.05]); // the dark behind the door
    h.rock([-0.52, 0.02, 0.22], [0.15, 0.11, 0.14]);
    h.rock([0.55, 0.02, 0.20], [0.13, 0.10, 0.16], 0.9);
    h.rock([-0.24, 0.45, -0.12], [0.17, 0.10, 0.15], 0.85);
    h.rock([0.50, 0.03, -0.32], [0.20, 0.13, 0.17]);
    for (let i = 0; i < 30; i += 1) { const [a, d] = [h.rnd.range(-0.85, 0.85), 0.42 + 0.5 * h.rnd() ** 0.8]; h.shell(Math.sin(a) * d, Math.cos(a) * d); }
    const heap = new THREE.Mesh(h.done(), material());
    heap.position.set(this.x, this.y - 0.02, this.z);
    heap.rotation.y = this.yaw;
    const lump = new Heap(8);
    lump.rock([0, 0, 0], [0.085, 0.066, 0.075], 1.35);
    const stone = lump.done();
    this.pictures = this.stones.map(() => new THREE.Mesh(stone, material()));
    group.add(heap, ...this.pictures);
  }

  draw() {
    this.stones.forEach((s, n) => { const m = this.pictures[n]; m.position.set(s.x, s.y, s.z); m.rotation.y = s.turn; m.scale.setScalar(clamp(0.8 + n * 0.12)); });
  }
}
