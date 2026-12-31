// Grass for strong machines, only with WebGPU: the card itself looks at every seed near the player, keeps the blades that stand in view, and draws just these.
// So a square metre holds several times as many blades as in grass.js, which still says where grass grows and how a blade looks.
import * as THREE from 'three';
import { CELL, SPROUT } from './grass.js';
import { COMMON, surface, U } from './light.js';

const choose = () => /* glsl */`
${COMMON}
layout(local_size_x = 64) in;
readonly buffer Cells { vec2 cells[]; };
readonly buffer Seeds { vec4 seeds[]; };
buffer Chosen { vec4 chosen[]; };
buffer Counts { uint counts[]; };
uniform int uFirst, uSeeds, uFrom, uMost, uLevel; // the first seed of this level and how many a square has, where its blades lie, for how many there is room
${SPROUT}
void main() {
  if (gl_GlobalInvocationID.x >= uint(uSeeds)) return;
  Blade b = sprout(cells[gl_GlobalInvocationID.y], seeds[uint(uFirst) + gl_GlobalInvocationID.x]);
  if (b.tall < 0.02) return;
  // is any of it in view? A blade bends, so there is some room round it
  vec4 at = projectionMatrix * viewMatrix * vec4(b.root.x, b.ground + b.tall * 0.5, b.root.y, 1.0);
  float r = b.tall * 0.8 + 0.3;
  if (at.w < -r || abs(at.x) > at.w + r * projectionMatrix[0][0] + r || abs(at.y) > at.w + r * projectionMatrix[1][1] + r) return;
  uint n = atomicAdd(counts[uLevel * 5 + 1], 1u);
  if (n >= uint(uMost)) { atomicAdd(counts[uLevel * 5 + 1], 0xffffffffu); return; } // full: take the number back
  int k = (uFrom + int(n)) * 3;
  chosen[k] = vec4(b.root, b.ground, b.tall);
  chosen[k + 1] = vec4(b.wide, b.turn, b.id, b.id2);
  chosen[k + 2] = vec4(b.high, b.tone, b.ash, 0.0);
}`;

/** One blade with so many bends. */
function body(bends) {
  const g = new THREE.InstancedBufferGeometry();
  const [pos, index] = [[], []];
  for (let r = 0; r < bends; r += 1) pos.push(-1, r / bends, 0, 1, r / bends, 0);
  pos.push(0, 1, 0);
  for (let r = 0; r < bends - 1; r += 1) index.push(r * 2, r * 2 + 1, r * 2 + 2, r * 2 + 1, r * 2 + 3, r * 2 + 2);
  index.push(bends * 2 - 2, bends * 2 - 1, bends * 2);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return g;
}

export default class Meadow {
  /** looks: how grass.js draws a blade. parts: first and last seed, bends and most squares of each level. ends: how far each level reaches. */
  constructor(looks, parts, list, ends) {
    const seeds = new THREE.BufferAttribute(list, 4);
    this.thin = { value: 1 };
    // room for the blades of each level: more than the part of its ring that one can see at once
    const starts = [0, ...ends.slice(0, 3), 0];
    const most = parts.map(([first, last], i) => Math.ceil(Math.PI * ((ends[i] + CELL) ** 2 - starts[i] ** 2) * ((last - first) / CELL / CELL) * 0.4));
    const chosen = { bytes: most.reduce((a, b) => a + b) * 48 }; // room that only the card itself fills
    this.counts = new THREE.BufferAttribute(new Uint32Array(parts.length * 5), 1); // for each level what drawIndexedIndirect wants to know
    this.levels = parts.map(([first, last, bends, squares], i) => {
      const own = { uFrom: { value: most.slice(0, i).reduce((a, b) => a + b, 0) }, chosen: { value: chosen } };
      const cells = new THREE.BufferAttribute(new Float32Array(squares * 2), 2);
      const { uReach, uCrowd, uSize } = looks.uniforms;
      const sieve = new THREE.ShaderMaterial({
        defines: { CUT: 1, COMPUTE: 1 }, fragmentShader: '', vertexShader: choose(), uniforms: { ...U, ...own, uReach, uCrowd, uSize, uThin: this.thin, uFirst: { value: first }, uSeeds: { value: last - first }, uMost: { value: most[i] }, uLevel: { value: i }, cells: { value: cells }, seeds: { value: seeds }, counts: { value: this.counts } },
      });
      const g = body(bends);
      g.indirect = { counts: this.counts, offset: i * 20 };
      g.owns = [cells, seeds, chosen, this.counts]; // goes with the body
      const mesh = new THREE.Mesh(g, surface({ ...looks, uniforms: { ...looks.uniforms, ...own, uThin: this.thin }, defines: { CUT: 1 } }));
      mesh.frustumCulled = false;
      return { mesh, cells, most: squares, n: 0, sieve, seeds: last - first };
    });
  }

  /** Lets the card choose the blades for this frame. */
  sow(renderer, camera) {
    this.counts.array.fill(0);
    this.levels.forEach((l, i) => { this.counts.array[i * 5] = l.mesh.geometry.index.count; });
    this.counts.needsUpdate = true;
    renderer.compute(this.levels.filter((l) => l.n).map((l) => ({ m: l.sieve, g: l.mesh.geometry, groups: [Math.ceil(l.seeds / 64), l.n] })), camera);
  }
}
