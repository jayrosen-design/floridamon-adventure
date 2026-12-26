// The skin of the octopus you play: every arm takes on the color, the pattern and the lumps of the ground it lies on, patch by patch, within half a second.
import * as THREE from 'three';
import { clamp, damp, smooth } from '../util.js';

/** Dark and light of the corals, and how much of a maze their pattern is. */
const CORAL = {
  elkhorn_coral: [[0.23, 0.15, 0.04], [0.46, 0.36, 0.18], 0],
  staghorn_coral: [[0.20, 0.14, 0.05], [0.50, 0.38, 0.21], 0],
  boulder_brain_coral: [[0.11, 0.155, 0.06], [0.44, 0.27, 0.09], 1],
  pillar_coral: [[0.07, 0.055, 0.03], [0.20, 0.16, 0.10], 0],
};
const DEAD = [[0.055, 0.05, 0.025], [0.20, 0.175, 0.10], 0];
const v3 = () => ({ value: new THREE.Vector3() });

const uniforms = {
  uLies: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) }, // for each arm and for the body: on sand, among seagrass, on coral, how far the skin has followed
  uBedSand: v3(), uBedRock: v3(), uBedWeed: v3(), uCoral0: v3(), uCoral1: v3(),
  uMaze: { value: 0 }, uShine: { value: 0 }, uLumps: { value: 0 },
};

const both = /* glsl */`
  uniform float uMaze, uShine, uLumps;
  varying vec3 vRest;
  varying vec4 vLies;
  // cells and clouds that stay with the skin, however it stretches
  vec4 specks(float fine) { return texture(uNoise, vRest.xz * fine + vRest.y * fine * vec2(0.7, 0.4)); }
`;

export const coat = {
  uniforms,
  /** Which ground each piece of skin lies on, and small cones of skin that rise where the ground is rough. */
  vertex: /* glsl */`
  uniform vec4 uLies[9];
  ${both}
  void coatShape(inout vec3 q, vec3 n, vec3 rest) {
    vRest = rest;
    vLies = vec4(0.0);
    for (int i = 0; i < 4; i += 1) { int k = int(joint[i] + 0.5); vLies += uLies[k < 4 ? 8 : (k - 4) / 8] * weight[i]; }
    float cone = smoothstep(0.56, 0.80, textureLod(uNoise, rest.xz * 3.1 + rest.y * 2.0, 0.0).g) + 0.7 * smoothstep(0.6, 0.85, textureLod(uNoise, rest.zx * 7.3 + rest.y * 3.0, 0.0).g);
    q += n * cone * 0.0075 * uLumps * vLies.w * (1.0 - vLies.x) * smoothstep(-0.2, 0.4, nrm4.y);
  }`,
  fragment: /* glsl */`
  uniform vec3 uBedSand, uBedRock, uBedWeed, uCoral0, uCoral1;
  ${both}
  float coatOn = 0.0;
  void coatSkin(inout vec3 c, inout vec3 n, vec3 p) {
    vec4 soft = specks(2.3), fine = specks(9.0);
    float own = dot(c, vec3(0.3, 0.6, 0.1)) / 0.27; // light and dark of its own skin: folds, suckers and the eye stay
    float m = clamp(0.5 + (soft.g - 0.5) * 1.7 + (fine.g - 0.5) * 1.1, 0.0, 1.2);
    vec4 mid = texture(uNoise, p.xz * 0.071);
    vec3 rock = uBedRock * (0.25 + m * 1.6) * mix(vec3(1.0), vec3(1.25, 0.86, 0.98), smoothstep(0.50, 0.66, mid.g)) * mix(vec3(1.0), vec3(0.62, 0.72, 0.42), smoothstep(0.44, 0.62, texture(uNoise, p.xz * 0.19).r));
    vec3 sand = uBedSand * (0.80 + 0.14 * fine.a + 0.22 * (fine.g - 0.5) + 0.10 * soft.g);
    vec3 weed = uBedWeed * (0.45 + 1.1 * smoothstep(0.3, 0.7, specks(5.0).g));
    vec2 bent = vRest.xz * 62.0 + (specks(0.8).rg - 0.5) * 16.0; // the winding valleys of a brain coral
    float way = smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(bent.x + 1.9 * sin(bent.y * 0.8)));
    vec3 coral = mix(uCoral0, uCoral1, mix(smoothstep(0.25, 0.8, m), way, uMaze));
    vec3 like = mix(mix(rock, sand, smoothstep(0.38, 0.62, vLies.x + (m - 0.5) * 0.7)), weed, smoothstep(0.3, 0.7, vLies.y + (m - 0.5) * 0.4)) * tintAt(p.xz, 0.7);
    like = mix(like, coral, smoothstep(0.3, 0.7, vLies.z + (m - 0.5) * 0.4)) * (0.55 + 0.45 * min(own, 1.6));
    // not all at once: one patch after the other opens or closes its cells of color
    float turn = texture(uNoise, vRest.xz * 4.7 + vRest.y * 3.0).r * 0.62 + fine.a * 0.08;
    coatOn = smoothstep(turn, turn + 0.3, vLies.w);
    c = mix(c, like, coatOn);
    float lump = (fine.g * 0.6 + soft.g) * uLumps * coatOn * (1.0 - vLies.x);
    vec3 sx = dFdx(p), sy = dFdy(p);
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float d = dot(sx, r1);
    n = normalize(abs(d) * n - sign(d) * (dFdx(lump) * r1 + dFdy(lump) * r2) * 0.016);
  }
  // blue-green cells that mirror the moon while it moves over sand or spreads its web, and a faint rim by which you find yourself
  vec3 coatGlow(vec3 n, vec3 e) {
    float rim = 1.0 - max(dot(n, e), 0.0);
    float cells = 0.35 + 1.3 * smoothstep(0.4, 0.75, specks(6.0).g);
    vec3 moon = (uUp + uSunCol * 0.3) * exp(vP.y * uAbsorb);
    float form = 0.35 + 0.65 * max(n.y * 0.6 + 0.4, 0.0);
    return uShine * (1.0 - coatOn * 0.8) * cells * form * (vec3(0.01, 0.10, 0.095) + rim * rim * vec3(0.06, 0.42, 0.40)) * 0.6 + rim * rim * rim * moon * vec3(0.5, 0.75, 0.8) * (1.0 - uDay) * mix(0.55, 0.16, coatOn);
  }`,
};

/** Follows the ground, arm by arm. */
export function wear(p, dt, height) {
  const { life: { place }, land, arms, heads } = p;
  const { bed } = place.ground;
  uniforms.uBedSand.value.fromArray(bed.sand);
  uniforms.uBedRock.value.fromArray(bed.rock);
  uniforms.uBedWeed.value.fromArray(bed.weed);
  const near = heads.reduce((a, c) => { const d = Math.hypot(c.x - p.x, c.z - p.z) - c.r; return d < a.d ? { d, c } : a; }, { d: 0.5, c: null }).c;
  const own = near?.id === 'den'; // bare rock
  if (near && !own) {
    const [a, b, maze] = near.dead ? DEAD : CORAL[near.id];
    uniforms.uCoral0.value.lerp(new THREE.Vector3(...a), 1 - Math.exp(-5 * dt));
    uniforms.uCoral1.value.lerp(new THREE.Vector3(...b), 1 - Math.exp(-5 * dt));
    uniforms.uMaze.value = damp(uniforms.uMaze.value, maze, 5, dt);
  }
  const down = arms.mode === 'crawl' || arms.mode === 'sleep' || (arms.mode === 'ring' && p.web?.t > 0.8);
  uniforms.uLies.value.forEach((u, n) => {
    const a = arms.arms[n];
    const [x, y, z] = a ? [a.p[15], a.p[16], a.p[17]] : [p.x, p.y + 0.02, p.z];
    const rate = 5 + 2.5 * Math.sin(n * 2.4); // no two arms change at the same pace
    const to = (v, goal, k = rate) => damp(v, goal, k, dt);
    u.set(to(u.x, land.coverAt(x, z, 2)), to(u.y, smooth(0.15, 0.6, land.coverAt(x, z, 0))), to(u.z, down && !own && height(x, z) - land.height(x, z) > 0.05 && y - land.height(x, z) > 0.05 ? 1 : 0), to(u.w, p.camo ** 1.8, rate + 3));
  });
  uniforms.uShine.value = damp(uniforms.uShine.value, p.shine, 4, dt);
  uniforms.uLumps.value = damp(uniforms.uLumps.value, clamp(p.camo * 1.2), 5, dt);
}
