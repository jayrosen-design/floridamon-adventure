// The nest of a marsh rabbit: a cup of dry grass lined with fur, and the mouthful of grass that is carried to it.
import * as THREE from 'three';
import { surface } from '../light.js';
import { clamp, damp, random, TAU } from '../util.js';

const RIM = 0.18; // m: a nest is about 36 cm wide
const [CUP, FUR, LID] = [420, 90, 130]; // blades of grass, tufts of fur, and blades drawn over the young

const VERTEX = /* glsl */`
  attribute vec3 tint;
  varying vec3 vP, vN, vC;
  void main() {
    vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; vC = tint;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
const FRAGMENT = /* glsl */`
  varying vec3 vP, vN, vC;
  void main() {
    if (vP.y < uClip) discard;
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    gl_FragColor = vec4(veil(shade(vC, n, vP, 0.9, 0.0, 1.0, 0.25, shadowAt(vP, n) * cloudShade(vP.xz)), vP), 1.0);
  }`;
const STRAW = [[0.36, 0.30, 0.15], [0.30, 0.25, 0.12], [0.42, 0.36, 0.20], [0.25, 0.24, 0.10]];
const DOWN = [[0.46, 0.41, 0.35], [0.36, 0.30, 0.24], [0.54, 0.50, 0.44]];

/** Collects thin bent blades: from a, over b, to c. */
class Blades {
  constructor(rnd) { Object.assign(this, { rnd, position: [], normal: [], tint: [] }); }

  add(a, b, c, wide, colours) {
    const { rnd } = this;
    const [p, q, r] = [a, b, c].map((v) => new THREE.Vector3(...v));
    const side = new THREE.Vector3().subVectors(r, p).cross(new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(wide / 2);
    const colour = rnd.pick(colours).map((v) => v * rnd.range(0.8, 1.2));
    [[p, 1], [q, 1], [r, 0.2]].reduce(([u, i], [v, j]) => {
      const [k, l, m, n] = [u.clone().addScaledVector(side, i), u.clone().addScaledVector(side, -i), v.clone().addScaledVector(side, j), v.clone().addScaledVector(side, -j)];
      const up = new THREE.Vector3().subVectors(m, k).cross(new THREE.Vector3().subVectors(l, k)).normalize();
      if (up.y < 0) up.negate();
      [k, l, m, m, l, n].forEach((w) => { this.position.push(...w); this.normal.push(...up); this.tint.push(...colour); });
      return [v, j];
    });
  }

  mesh() {
    const g = new THREE.BufferGeometry();
    ['position', 'normal', 'tint'].forEach((k) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this[k]), 3)));
    const mesh = new THREE.Mesh(g, surface({ vertex: VERTEX, fragment: FRAGMENT, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; // it is drawn only while it is near
    return mesh;
  }
}

/** Blades wound round a hollow, the lowest first, then fur in the middle, then a loose roof. */
function cup(rnd) {
  const b = new Blades(rnd);
  for (let i = 0; i < CUP; i += 1) {
    const t = i / CUP;
    const [round, far] = [rnd() * TAU, RIM * (0.35 + 0.75 * Math.sqrt(t)) * rnd.range(0.85, 1.12)];
    const [high, turn] = [0.004 + 0.075 * t ** 2 * rnd.range(0.5, 1.25), rnd.range(0.5, 1.1)];
    const at = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
    b.add(at(round, far, high), at(round + turn / 2, far * 1.1, high + rnd.range(0, 0.02)), at(round + turn, far * rnd.range(0.95, 1.35), high * rnd.range(0.3, 1.2) + 0.004), rnd.range(0.004, 0.008), STRAW);
  }
  for (let i = 0; i < FUR; i += 1) {
    const [round, far, turn] = [rnd() * TAU, RIM * 0.62 * Math.sqrt(rnd()), rnd() * TAU];
    const [x, z, y] = [Math.cos(round) * far, Math.sin(round) * far, 0.012 + 0.03 * (far / RIM)];
    b.add([x, y, z], [x + Math.cos(turn) * 0.018, y + 0.016, z + Math.sin(turn) * 0.018], [x + Math.cos(turn) * 0.036, y + 0.004, z + Math.sin(turn) * 0.036], 0.018, DOWN);
  }
  for (let i = 0; i < LID; i += 1) {
    const [round, y] = [rnd() * TAU, rnd.range(0.085, 0.115)];
    const [x, z] = [rnd.range(-0.08, 0.08), rnd.range(-0.08, 0.08)];
    const [dx, dz] = [Math.cos(round) * 0.16, Math.sin(round) * 0.16];
    b.add([x - dx, y - 0.03, z - dz], [x, y, z], [x + dx, y - 0.035, z + dz], rnd.range(0.005, 0.009), STRAW);
  }
  return b.mesh();
}

/** Grass held across the mouth. */
function mouthful(rnd) {
  const b = new Blades(rnd);
  for (let i = 0; i < 34; i += 1) {
    const [y, z, tilt] = [rnd.range(-0.008, 0.008), rnd.range(-0.008, 0.010), rnd.range(-0.03, 0.03)];
    const long = rnd.range(0.06, 0.13);
    b.add([-long, y - 0.02 + tilt, z + rnd.range(-0.03, 0.03)], [0, y, z], [long * rnd.range(0.7, 1.1), y - 0.03 - tilt, z + rnd.range(-0.03, 0.03)], 0.005, STRAW);
  }
  return b.mesh();
}

export default class Nest {
  constructor(group) {
    const rnd = random(31);
    this.share = 0;
    [this.cup, this.mouthful] = [cup(rnd), mouthful(rnd)];
    group.add(this.cup, this.mouthful);
  }

  /** nest: { x, h, z, grass: 0 to 3 mouthfuls, fur, shut: is the roof on? }. far: how far away we are. mouth: where grass is carried, or null. */
  update(dt, { x, h, z, grass, fur, shut }, far, mouth, yaw) {
    this.share = damp(this.share, grass / 3, 3, dt);
    const blades = shut ? CUP + FUR + LID : Math.round(CUP * clamp(this.share)) + (fur ? FUR : 0);
    this.cup.geometry.setDrawRange(0, blades * 12);
    this.cup.position.set(x, h, z);
    this.cup.visible = blades > 0 && far < 40;
    this.mouthful.visible = Boolean(mouth);
    if (mouth) { this.mouthful.position.set(...mouth); this.mouthful.rotation.y = yaw; }
  }
}
