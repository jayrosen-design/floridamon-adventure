// A heap of dry leaves that grows with every rake: how a panther hides what it cannot finish.
import * as THREE from 'three';
import { surface } from '../light.js';
import { clamp, damp, random, smooth, TAU } from '../util.js';

const LEAVES = 1100;
const [LONG, WIDE, HIGH] = [1.3, 0.8, 0.62]; // half its length and width, and its height (m)

const VERTEX = /* glsl */`
  attribute vec3 tint;
  uniform float uHigh;
  varying vec3 vP, vN, vC;
  void main() {
    vec3 p = position; p.y *= uHigh;
    vP = (modelMatrix * vec4(p, 1.0)).xyz; vN = mat3(modelMatrix) * normal; vC = tint;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
const FRAGMENT = /* glsl */`
  varying vec3 vP, vN, vC;
  void main() {
    #ifdef CAST
    gl_FragColor = vec4(1.0 - gl_FragCoord.z);
    #else
    if (vP.y < uClip) discard;
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    gl_FragColor = vec4(veil(shade(vC, n, vP, 0.9, 0.0, 1.0, 0.25, shadowAt(vP, n) * cloudShade(vP.xz)), vP), 1.0);
    #endif
  }`;

/** Curled leaves, the lowest and widest ones first, so that a part of them already looks like a low heap. */
function shape(rnd) {
  const [position, normal, tint] = [[], [], []];
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const turn = new THREE.Matrix4();
  for (let i = 0; i < LEAVES; i += 1) {
    const t = i / LEAVES;
    const [round, far] = [rnd() * TAU, Math.sqrt(rnd()) * (1.12 - 0.3 * t)];
    const [x, z] = [Math.cos(round) * far * WIDE, Math.sin(round) * far * LONG];
    const y = HIGH * smooth(1.1, 0.1, far) * (0.35 + 0.65 * t) + 0.01;
    const s = rnd.range(0.045, 0.095);
    turn.makeRotationFromEuler(new THREE.Euler(rnd.range(-0.5, 0.5) + z * 0.4, rnd() * TAU, rnd.range(-0.5, 0.5) - x * 0.6)).setPosition(x, y, z);
    const colour = rnd.pick([[0.27, 0.17, 0.085], [0.34, 0.225, 0.11], [0.20, 0.13, 0.075], [0.38, 0.28, 0.14], [0.24, 0.20, 0.09]]).map((v) => v * rnd.range(0.8, 1.15));
    [1, -1].forEach((side) => {
      a.set(0, 0, -s).applyMatrix4(turn);
      b.set(side * s * 0.62, s * 0.28, 0).applyMatrix4(turn);
      c.set(0, 0, s).applyMatrix4(turn);
      const face = side > 0 ? [a, c, b] : [a, b, c];
      n.subVectors(face[1], face[0]).cross(new THREE.Vector3().subVectors(face[2], face[0])).normalize();
      face.forEach((p) => { position.push(...p); normal.push(...n); tint.push(...colour); });
    });
  }
  const g = new THREE.BufferGeometry();
  Object.entries({ position, normal, tint }).forEach(([k, list]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list), 3)));
  return g;
}

export default class Heap {
  constructor(group, { x, h, z, yaw }) {
    this.high = { value: 0 };
    this.share = 0;
    this.mesh = new THREE.Mesh(shape(random(23)), surface({ vertex: VERTEX, fragment: FRAGMENT, uniforms: { uHigh: this.high }, side: THREE.DoubleSide }));
    this.mesh.position.set(x + Math.sin(yaw) * 0.25, h, z + Math.cos(yaw) * 0.25); // the head lies further out than the tail
    this.mesh.rotation.y = yaw;
    this.mesh.frustumCulled = false; // it is drawn only while it is near, see update
    group.add(this.mesh);
  }

  /** share: how much of the heap is there, 0 to 1. far: how far away we are. */
  update(dt, share, far) {
    this.share = damp(this.share, share, 3, dt);
    this.high.value = 0.55 + 0.45 * this.share;
    this.mesh.geometry.setDrawRange(0, Math.round(LEAVES * clamp(this.share)) * 6);
    this.mesh.visible = this.share > 0.01 && far < 60;
  }
}
