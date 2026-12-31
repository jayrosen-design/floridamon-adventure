// The square metre of a fiddler crab, drawn much finer than the rest of the land: ripples, holes, the way home, and the little balls of sand that crabs leave behind.
import * as THREE from 'three';
import { surface } from '../light.js';
import { random, TAU } from '../util.js';
import { pixels, rise } from './crab_relief.js';

const HOLES = 28; // that can be drawn at once
const FINE = 0.004; // m: the smallest cells
const LEVELS = 5; // squares of 64 x 64 cells, each one twice as wide as the one inside it
const REACH = 2.05; // m: half of the largest
const STEP = 0.064; // m: the squares move on in such steps, so that no height slides under the feet
const BALLS = 420;
const WAY = 72; // lights on the way home, one for every second step
const GAP = 0.03; // m between two of them

let picture = null; // the heights as the card reads them, made once

/** Squares in squares, as [x, width of a cell, z] from the middle. */
function net() {
  const p = [];
  const index = [];
  for (let l = 0; l < LEVELS; l += 1) {
    const cell = FINE * 2 ** l;
    const first = p.length / 3;
    for (let j = -32; j <= 32; j += 1) for (let i = -32; i <= 32; i += 1) p.push(i * cell, cell, j * cell);
    for (let j = -32; j < 32; j += 1) {
      for (let i = -32; i < 32; i += 1) {
        if (l && i >= -16 && i < 16 && j >= -16 && j < 16) continue; // eslint-disable-line no-continue
        const a = first + (j + 32) * 65 + i + 32;
        index.push(a, a + 65, a + 1, a + 1, a + 65, a + 66);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(index);
  return g;
}

/** Balls of sand: small ones from eating, large ones from digging. */
function balls(most) {
  const round = new THREE.IcosahedronGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', round.attributes.position);
  const list = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('ball', list);
  g.instanceCount = 0;
  const material = surface({
    vertex: /* glsl */`
      attribute vec4 ball; // where, and how large
      varying vec3 vP, vN;
      void main() {
        vec3 lumpy = position * (1.0 + 0.22 * sin(position.x * 3.0 + ball.x * 900.0) * sin(position.y * 4.0 + ball.z * 700.0) * cos(position.z * 3.0));
        vN = position;
        vP = ball.xyz + vec3(0.0, uMap.y, 0.0) * -1.0 + lumpy * vec3(1.0, 0.86, 1.0) * ball.w;
        gl_Position = seenAt(vP);
      }`,
    fragment: /* glsl */`
      varying vec3 vP, vN;
      void main() {
        #ifdef CAST
        gl_FragColor = vec4(1.0 - gl_FragCoord.z);
        #else
        vec4 grain = texture(uFine, (vP.xz + vP.y * vec2(0.7, 0.4)) * 23.0);
        vec3 n = normalize(vN + vec3(grain.r - 0.5, 0.0, grain.g - 0.5) * 0.9);
        vec3 c = vec3(0.235, 0.205, 0.155) * (0.45 + 0.8 * grain.b);
        gl_FragColor = vec4(veil(shade(c, n, vP, 0.7, 0.3, 0.55 + 0.45 * n.y, 0.0, shadowAt(vP, n) * cloudShade(vP.xz)), vP), 1.0);
        #endif
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return { mesh, list };
}

/** Small lights over the sand that show the way home. */
function lights(most) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.PlaneGeometry(2, 2).attributes.position);
  g.setIndex([0, 2, 1, 2, 3, 1]);
  const list = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('light', list);
  g.instanceCount = 0;
  const color = { value: new THREE.Vector4(1, 0.8, 0.4, 1) };
  const mesh = new THREE.Mesh(g, surface({
    uniforms: { uLamp: color },
    extra: { transparent: true, depthWrite: false },
    vertex: /* glsl */`
      attribute vec4 light; // where, and how bright
      varying vec3 vSpot;
      void main() {
        vSpot = vec3(position.xy, light.w);
        vec4 at = viewMatrix * vec4(light.xyz, 1.0);
        at.xy += position.xy * (0.0011 + 0.0024 * -at.z);
        gl_Position = projectionMatrix * at;
      }`,
    fragment: /* glsl */`
      uniform vec4 uLamp;
      varying vec3 vSpot;
      void main() { gl_FragColor = vec4(uLamp.rgb * (0.35 + 1.5 * dot(uUp, vec3(0.33))), smoothstep(1.0, 0.2, length(vSpot.xy)) * vSpot.z * uLamp.a); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, list, color };
}

export default class Flat {
  constructor(view, { group }) {
    const { ground, land } = view;
    if (!picture) { const { data, size } = pixels(); picture = new THREE.DataTexture(data, size, size); }
    Object.assign(picture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    const { look } = ground;
    this.uniforms = { tRelief: { value: picture }, uHoles: { value: Array.from({ length: HOLES }, () => new THREE.Vector4()) } };
    Object.assign(this, { land, middle: look.uniforms.uFlat.value, list: [], next: 0 });
    this.mesh = new THREE.Mesh(net(), surface({ ...look, defines: { ...look.defines, FLAT: 1, HOLES }, uniforms: { ...look.uniforms, ...this.uniforms } }));
    this.mesh.frustumCulled = false;
    this.balls = balls(BALLS);
    this.way = lights(WAY);
    group.add(this.mesh, this.balls.mesh, this.way.mesh);
    group.addEventListener('removed', () => { this.hide(); view.small?.(false); });
  }

  hide() { this.middle.set(1e4, 1e4, 0.001, 0); [this.mesh, this.balls.mesh, this.way.mesh].forEach((m) => { m.visible = false; }); }

  /** p: the crab in the middle. doors: [x, z, half its width, how far it is closed]. */
  show(p, doors, way, worry) {
    const { uHoles } = this.uniforms;
    this.middle.set(Math.round(p.x / STEP) * STEP, Math.round(p.z / STEP) * STEP, REACH, 0);
    uHoles.value.forEach((v, i) => { const h = doors[i]; if (h) v.set(...h); else v.set(0, 0, 0, 0); });
    this.lead(p, doors, way, worry);
    this.mesh.visible = true;
    this.balls.mesh.visible = true;
  }

  /** The way home, straight as a crab runs it. worry: 0 to 1, when home is too far. */
  lead(p, doors, way, worry) {
    const { mesh, list, color } = this.way;
    mesh.visible = Boolean(way);
    if (!way) return;
    const d = Math.hypot(way.x - p.x, way.z - p.z);
    const n = Math.min(WAY, Math.floor((d - 0.035) / GAP));
    for (let i = 0; i < n; i += 1) {
      const k = (0.03 + i * GAP) / d; // the lights stay where they are while the crab walks: they are counted from the hole
      const [x, z] = [way.x + (p.x - way.x) * k, way.z + (p.z - way.z) * k];
      list.setXYZW(i, x, this.land.height(x, z) + rise(x, z, doors) + 0.004, z, way.show * Math.min(1, (d - 0.03 - i * GAP) / 0.05));
    }
    mesh.geometry.instanceCount = Math.max(n, 0);
    list.needsUpdate = true;
    color.value.set(1, 0.82 - 0.5 * worry, 0.42 - 0.3 * worry, 0.9);
  }

  /** Lays down a ball of sand. The oldest one makes room when there are too many. */
  drop(x, z, r, doors) {
    const { list } = this.balls;
    const i = this.next % BALLS;
    this.next += 1;
    list.setXYZW(i, x, this.land.height(x, z) + this.land.tide + rise(x, z, doors) + r * 0.6, z, r);
    this.write();
  }

  write() { this.balls.list.needsUpdate = true; this.balls.mesh.geometry.instanceCount = Math.min(this.next, BALLS); }

  /** What the neighbors have left round their doors since the last tide. */
  strew(doors, seed) {
    const rnd = random(seed);
    doors.forEach(([x, z, r], i) => { const n = i ? 9 : 5; for (let k = 0; k < n; k += 1) { const [a, d] = [rnd() * TAU, r * 2.4 + rnd() ** 0.7 * 0.11]; this.drop(x + Math.cos(a) * d, z + Math.sin(a) * d, rnd() < 0.3 ? rnd.range(0.0032, 0.0052) : rnd.range(0.0014, 0.0024), doors); } });
  }

  /** The water takes the balls away that it reaches. */
  wash() {
    const { list } = this.balls;
    const { array } = list;
    let some = false;
    for (let i = 0; i < Math.min(this.next, BALLS); i += 1) if (array[i * 4 + 3] > 0 && array[i * 4 + 1] < this.land.tide - 0.004) { array[i * 4 + 3] = 0; some = true; }
    if (some) this.write();
    return some;
  }
}
