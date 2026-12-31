// What bats.js shows with shaders of its own: the river of bats in the evening sky, and the light under the street lamps.
import * as THREE from 'three';
import { COMMON, LIGHT, U } from '../light.js';
import { LAMPS } from '../props.js';
import { random } from '../util.js';

const STEPS = 16; // points on each of the two ways
export const SPEED = 11; // metres a second, 25 miles an hour

/** Points at equal distances along a line in the air. */
function even(points) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return { long: curve.getLength(), list: curve.getSpacedPoints(STEPS - 1) };
}

/**
 * Hundreds of bats, all in one go. Each has its own place in the river, and the graphics card works out where it is from the time alone.
 * ways: two lines in the air, the first point of each under a house. wide: half the width and length of that house.
 */
export class Stream {
  constructor(ways, wide, count) {
    const rnd = random(1991);
    const g = new THREE.InstancedBufferGeometry();
    // nose, tail and sides of the body, then the wrists and tips of the wings; the third value of "wing" tells how far out a corner is
    const p = [[0, 0, 0.055], [0, 0, -0.075], [0.018, 0.012, 0], [-0.018, 0.012, 0], [0.018, 0, -0.02], [0.075, 0, 0.035], [0.15, 0, -0.012], [0.06, 0, -0.035], [-0.018, 0, -0.02], [-0.075, 0, 0.035], [-0.15, 0, -0.012], [-0.06, 0, -0.035]];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flat()), 3));
    g.setIndex([0, 2, 3, 2, 1, 3, 2, 5, 4, 5, 6, 7, 5, 7, 4, 3, 8, 9, 9, 11, 10, 9, 8, 11]);
    const who = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) { const a = rnd() * 6.283; const r = Math.sqrt(rnd()); who.set([rnd(), Math.sin(a) * r, Math.cos(a) * r, rnd()], i * 4); }
    g.setAttribute('who', new THREE.InstancedBufferAttribute(who, 4));
    g.instanceCount = count;
    const lines = ways.map(even);
    this.way = lines.flatMap(({ long, list }, k) => list.map((v, i) => new THREE.Vector4(v.x, v.y, v.z, [long, wide[k][0], wide[k][1]][i] ?? 0)));
    this.uniforms = { ...U, uWay: { value: this.way }, uWhen: { value: new THREE.Vector4(-1, 0, 0, 0) }, uClock: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      vertexShader: `${COMMON}
        attribute vec4 who; // when it leaves, its place across the river, and what is its own
        uniform vec4 uWay[${STEPS * 2}]; // the two ways; w of the first three points: length, and half the width and length of the house
        uniform vec4 uWhen; // seconds since the first left, since the most had left and since the last left; 1 when they come home
        uniform float uClock;
        varying vec3 vP;
        void main() {
          int lane = who.w < 0.58 ? 0 : ${STEPS};
          float full = uWay[lane].w;
          float gone = fract(who.x + uClock * ${SPEED.toFixed(1)} / full) * full; // metres since it set out
          float age = gone / ${SPEED.toFixed(1)};
          float few = fract(who.w * 37.0);
          float here = step(age, uWhen.x) * step(uWhen.y - (few < 0.14 ? 999.0 : 0.0), age) * step(uWhen.z, age);
          float s = mix(gone, full - gone, uWhen.w);
          float at = min(s / full, 0.9999) * ${(STEPS - 1).toFixed(1)};
          int k = int(at); float t = at - float(k);
          vec3 a = uWay[lane + max(k - 1, 0)].xyz, b = uWay[lane + k].xyz, c = uWay[lane + k + 1].xyz, d = uWay[lane + min(k + 2, ${STEPS - 1})].xyz;
          vec3 p = 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
          vec3 on = normalize((c - a) + (4.0 * a - 10.0 * b + 8.0 * c - 2.0 * d) * t + 3.0 * (3.0 * b - a - 3.0 * c + d) * t * t);
          vec3 side = normalize(vec3(on.z, 0.0, -on.x) + vec3(0.0001, 0.0, 0.0)), up = cross(on, side);
          // out of the whole width of the house, together into a ribbon, and apart again far out
          float r = 1.1 + s * 0.022 + s * s * 0.00004;
          vec3 out_ = vec3(who.y * uWay[lane + 1].w, 0.0, who.z * uWay[lane + 2].w);
          vec3 off = side * who.y * r * 1.5 + up * who.z * r * 0.8;
          off += side * sin(s * 0.045 - uTime * 0.55) * min(s * 0.03, 5.0) + up * sin(s * 0.06 - uTime * 0.7 + 1.0) * min(s * 0.012, 2.2); // the river sways
          off += (side * sin(uTime * 2.1 + who.w * 90.0) + up * sin(uTime * 2.7 + who.w * 60.0)) * 0.3;
          p += mix(out_, off, smoothstep(0.0, 15.0, s));
          p.y -= 2.3 * smoothstep(0.0, 3.5, s) * (1.0 - smoothstep(7.0, 20.0, s)); // they let themselves fall out of the house first
          on *= 1.0 - 2.0 * uWhen.w; side *= 1.0 - 2.0 * uWhen.w;
          float dist = length(p - cameraPosition);
          float size = max(1.15, dist * 0.026) * smoothstep(0.5, 1.7, dist) * here * (1.0 - smoothstep(full * 0.86, full, s)); // the far ones stay large enough to be seen as a trail of smoke
          float beat = sin(uTime * 56.0 + who.w * 300.0);
          vec3 q = position;
          float wing = max(abs(q.x) - 0.018, 0.0);
          q.y += wing * beat * 0.85; q.x *= 1.0 - 0.18 * abs(beat);
          q.y += q.z * 0.9 * smoothstep(25.0, 80.0, dist); // flat wings seen from the side would be too thin for the screen
          vP = p + (side * q.x + up * q.y + on * q.z) * size;
          gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
        }`,
      fragmentShader: `${COMMON}${LIGHT}
        varying vec3 vP;
        void main() {
          if (vP.y < uClip) discard;
          vec3 n = cross(dFdx(vP), dFdy(vP));
          vec3 c = vec3(0.042, 0.031, 0.022) * (uUp + uSunCol * 0.35) * (1.0 + (4.0 + 11.0 * abs(n.y) / max(length(n), 1e-9)) * uEars.x); // to the ears of another bat they are not dark at all
          gl_FragColor = vec4(veil(c, vP), 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.long = Math.max(...lines.map((l) => l.long));
  }

  /** first, most, last: seconds since the first bat set out, since the crowd was through, and since the last one left. home: they come back. */
  show(time, first, most, last, home) {
    this.uniforms.uClock.value = time;
    this.uniforms.uWhen.value.set(first, most, last, home ? 1 : 0);
    this.mesh.visible = first > 0 && last * SPEED < this.long;
  }
}

/** Soft pools of light on the ground, and a shine round each lamp. */
export function lamplight(lamps) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2, 8, 8));
  const spots = lamps.flatMap(([x, y, z]) => [[x, y, z, 14], [x, y, z, -1.7]]);
  g.setAttribute('lamp', new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4)); // place, and how wide: below 0 the shine round the lamp itself
  g.instanceCount = spots.length;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...U, uLamps: LAMPS },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `${COMMON}
      attribute vec4 lamp;
      varying vec2 vUv; varying float vPool;
      void main() {
        vUv = position.xy; vPool = step(0.0, lamp.w);
        vec4 p = viewMatrix * vec4(lamp.xyz, 1.0);
        if (lamp.w > 0.0) { vec2 at = lamp.xz + position.xy * lamp.w; p = viewMatrix * vec4(at.x, max(landAt(at), 0.0) + 0.13, at.y, 1.0); } else p.xy -= position.xy * lamp.w * (1.0 + uMist * 40.0);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `${COMMON}
      uniform float uLamps;
      varying vec2 vUv; varying float vPool;
      void main() {
        float r = length(vUv);
        float a = (vPool > 0.5 ? pow(max(1.0 - r * r, 0.0), 2.2) * 0.55 * (0.75 + 0.5 * texture(uNoise, vUv * 0.9).g) : pow(max(1.0 - r, 0.0), 3.0) * 1.1) * uLamps * (1.0 - uDay);
        if (a < 0.003) discard;
        gl_FragColor = vec4(vec3(1.0, 0.70, 0.40) * a, a);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
