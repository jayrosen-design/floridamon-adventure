// What stands, drifts and lies round a loggerhead: rock shelves, a plastic bag and a lost net in the water; its track, its nest and the lights on the beach.
import * as THREE from 'three';
import { surface, U } from '../light.js';
import { clamp, smooth } from '../util.js';
import { beam, glow } from './nesting.js';

const TRACKS = 240;
const EGGS = 30; // as many as can be seen at the top of the hole
const v3 = (...a) => new THREE.Vector3(...a);

const PLACED = /* glsl */`
  varying vec3 vP, vN, vL;
  void main() { vL = position; vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; vP = p; gl_Position = seenAt(p); }`;

/** One rock shelf at the foot of a slope: flat, rounded, thick at the back. */
function rock({ x, z, yaw, y }, seed) {
  const g = new THREE.SphereGeometry(1, 44, 26);
  const p = g.attributes.position;
  const box = (v) => Math.sign(v) * Math.abs(v) ** 0.5;
  for (let i = 0; i < p.count; i += 1) {
    const [a, b, c] = [box(p.getX(i)), p.getY(i), box(p.getZ(i))];
    const edge = 1 + 0.14 * Math.sin(a * 4.1 + c * 3.3 + seed * 2) + 0.08 * Math.sin(a * 9.7 - c * 7.1 + seed);
    const lump = 0.10 * Math.sin(a * 5.3 + seed) * Math.cos(c * 6.1 + seed * 3) + 0.04 * Math.sin(a * 17 + c * 13);
    p.setXYZ(i, a * 1.95 * edge, box(b) * (0.24 + 0.16 * c) + (b > 0 ? lump : lump * 0.35), c * 1.45 * edge); // +z is uphill
  }
  g.computeVertexNormals();
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x + Math.sin(yaw) * 0.25, y + 0.22, z + Math.cos(yaw) * 0.25));
  return g.toNonIndexed();
}

function join(list) {
  const g = new THREE.BufferGeometry();
  ['position', 'normal'].forEach((k) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list.flatMap((q) => [...q.attributes[k].array])), 3)));
  return g;
}

const ROCK = /* glsl */`
  varying vec3 vP, vN, vL;
  void main() {
    #ifdef CAST
    gl_FragColor = vec4(1.0 - gl_FragCoord.z);
    #else
    vec3 n = normalize(vN);
    vec4 a = texture(uNoise, vP.xz * 0.31 + vP.y * 0.23), b = texture(uNoise, vP.zy * 0.9 + vP.x * 0.4);
    float up = n.y * 0.5 + 0.5;
    float bump = a.r * 0.6 + b.g * 0.5 + texture(uNoise, vP.xz * 2.3 + vP.y).a * 0.25;
    n = normalize(n + vec3(a.g - 0.5, 0.0, b.r - 0.5) * 1.1);
    vec3 c = mix(vec3(0.20, 0.155, 0.10), vec3(0.34, 0.29, 0.20), b.g) * (0.35 + bump * 0.7);
    c = mix(c, vec3(0.15, 0.17, 0.06), smoothstep(0.52, 0.66, a.g) * up); // weeds on top
    c = mix(c, vec3(0.42, 0.17, 0.05), smoothstep(0.60, 0.68, b.r) * (1.0 - up)); // sponges underneath
    c = mix(c, vec3(0.30, 0.13, 0.20), smoothstep(0.62, 0.70, a.b) * 0.7);
    c = shade(c, n, vP, 0.85, 0.2, mix(0.35, 1.0, up), 0.0, shadowAt(vP, n) * cloudShade(vP.xz));
    gl_FragColor = vec4(veil(c, vP), 1.0);
    #endif
  }`;

/** A thin shopping bag, open below, with its two handles. */
function bag() {
  const g = new THREE.SphereGeometry(1, 34, 22, 0, Math.PI * 2, 0, 2.35);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(x, z);
    const k = 1 + 0.10 * Math.sin(a * 7 + y * 5) + 0.07 * Math.sin(a * 13 - y * 9) + 0.05 * Math.cos(y * 15 + a * 3);
    p.setXYZ(i, x * k * 0.80, y * 1.05 + 0.10 * Math.sin(a * 3), z * k * 0.52);
  }
  g.computeVertexNormals();
  const loop = (s) => new THREE.TorusGeometry(0.26, 0.045, 5, 16, Math.PI).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI + s * 0.4).setPosition(s * 0.1, -0.68, s * 0.34)).toNonIndexed();
  return join([g.toNonIndexed(), loop(1), loop(-1)]);
}

const BAG = /* glsl */`
  uniform float uMarked;
  varying vec3 vP, vN, vL;
  void main() {
    vec3 e = normalize(cameraPosition - vP);
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    float crease = texture(uNoise, vL.xy * 0.9 + vL.z).g;
    float rim = pow(1.0 - abs(dot(n, e)), 1.6);
    vec3 c = vec3(0.74, 0.77, 0.78) * (0.75 + 0.5 * crease);
    float print1 = smoothstep(0.30, 0.26, abs(vL.y - 0.05)) * step(0.0, vL.z) * smoothstep(0.42, 0.36, abs(fract(vL.x * 2.6) - 0.5)) * smoothstep(0.62, 0.55, abs(vL.x));
    c = mix(c, vec3(0.62, 0.08, 0.06), print1 * 0.8); // faded letters
    c = shade(c, n, vP, 0.35, 0.8, 1.0, 0.8, 1.0) * (1.0 + uMarked * 0.5);
    gl_FragColor = vec4(veil(c, vP), clamp(0.30 + rim * 0.55 + print1 * 0.35 + (crease - 0.5) * 0.3, 0.0, 0.95));
  }`;

/** A torn piece of net that hangs from a few floats. */
function net() {
  const g = new THREE.PlaneGeometry(3.6, 2.3, 30, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const [x, y] = [p.getX(i), p.getY(i) + 1.15]; const t = y / 2.3; p.setXYZ(i, x * (0.82 + 0.18 * (1 - t)), y - (0.32 * t) * (0.5 - 0.5 * Math.cos(x * 5.2)), 0.24 * Math.sin(x * 2.2 + t * 2) * t + 0.4 * (1 - t) ** 3 * Math.sin(x * 4)); }
  g.computeVertexNormals();
  const uv = [...g.toNonIndexed().attributes.uv.array];
  const floats = [-1.42, -0.6, 0.6, 1.42].map((x) => new THREE.SphereGeometry(0.075, 10, 8).applyMatrix4(new THREE.Matrix4().makeScale(1.5, 1, 1).setPosition(x, 2.3 - 0.32 * (0.5 - 0.5 * Math.cos((x / 0.82) * 5.2)), 0.2 * Math.sin(x * 2.2 + 2))).toNonIndexed());
  const all = join([g.toNonIndexed(), ...floats]);
  while (uv.length < all.attributes.position.count * 2) uv.push(-1, -1);
  all.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  return all;
}

const NET_VERTEX = /* glsl */`
  varying vec3 vP, vN;
  varying vec2 vUv;
  uniform float uTug;
  void main() {
    vUv = uv;
    vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
    p += windAt(p, 0.0) + vec3(0.10, 0.0, 0.05) * position.y * sin(uTime * 0.8 + position.x * 1.7 + position.y) * (0.5 + 2.0 * uTug);
    vP = p; vN = mat3(modelMatrix) * normal; gl_Position = seenAt(p);
  }`;
const NET = /* glsl */`
  varying vec3 vP, vN;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 c = vec3(0.70, 0.22, 0.04);
    float a = 1.0;
    if (vUv.x >= 0.0) {
      vec2 q = vUv * vec2(26.0, 17.0);
      q = vec2(q.x + q.y, q.x - q.y) * 0.5; // diamonds
      vec2 w = fwidth(q);
      vec2 d = abs(fract(q) - 0.5);
      float line = max(smoothstep(0.42 - w.x, 0.46, d.x), smoothstep(0.42 - w.y, 0.46, d.y));
      line = max(line, smoothstep(0.975, 0.985, vUv.y));
      float torn = texture(uNoise, vUv * vec2(0.8, 0.5) + 0.31).g;
      a = line * step(torn, 0.60) * 0.95;
      c = mix(vec3(0.05, 0.20, 0.17), vec3(0.16, 0.17, 0.08), texture(uNoise, vUv * 3.0).r);
      if (a < 0.08) discard;
    }
    c = shade(c, n, vP, 0.7, 0.2, 1.0, 0.0, 1.0);
    gl_FragColor = vec4(veil(c, vP), a);
  }`;

/** Marks pressed into the sand. They follow the ground, and light and shade are laid over its own colour. */
const TRACK_VERTEX = /* glsl */`
  attribute vec4 mark; // x, z, turn, side
  varying vec2 vQ;
  varying float vSide, vTurn, vFar;
  void main() {
    float s = sin(mark.z), c = cos(mark.z);
    vQ = position.xz * vec2(0.62, 0.30); vSide = mark.w; vTurn = mark.z;
    vec2 at = mark.xy + vec2(vQ.x * c + vQ.y * s, -vQ.x * s + vQ.y * c);
    vec3 p = vec3(at.x, landAt(at) + 0.02, at.y);
    vFar = distance(p, cameraPosition);
    gl_Position = seenAt(p);
  }`;
const TRACK = /* glsl */`
  varying vec2 vQ;
  varying float vSide, vTurn, vFar;
  // depth of one pull: a comma to the side, and the smooth way of the belly
  float dent(vec2 q) {
    float a = q.x * vSide;
    float mid = 0.09 - 1.5 * (a - 0.30) * (a - 0.30) - 0.35 * max(a - 0.3, 0.0);
    float d = abs(q.y - mid) / (0.105 - 0.16 * max(a - 0.26, 0.0));
    float comma = smoothstep(1.0, 0.2, d) * smoothstep(0.16, 0.24, a) * smoothstep(0.58, 0.46, a);
    float ridge = smoothstep(1.0, 0.0, abs(q.y - mid + 0.10) / 0.06) * smoothstep(0.18, 0.26, a) * smoothstep(0.56, 0.44, a);
    float belly = smoothstep(0.31, 0.08, abs(q.x)) * 0.30 * smoothstep(0.30, 0.22, abs(q.y));
    return -comma + ridge * 0.55 - belly;
  }
  void main() {
    float e = 0.012, h = dent(vQ);
    vec2 g = vec2(dent(vQ + vec2(e, 0.0)) - h, dent(vQ + vec2(0.0, e)) - h) * 0.045 / e;
    float s = sin(vTurn), c = cos(vTurn);
    vec3 n = normalize(vec3(-(g.x * c + g.y * s), 1.0, g.x * s - g.y * c));
    float lit = dot(n, uSun) - uSun.y;
    float grain = texture(uNoise, vQ * 2.3 + vTurn).g;
    float dark = clamp(max(-lit, 0.0) * 1.1 + max(-h, 0.0) * 0.40, 0.0, 0.7) * (0.8 + 0.4 * grain) * smoothstep(60.0, 30.0, vFar);
    vec3 c1 = vec3(0.40, 0.355, 0.285) * uSunCol * max(lit, 0.0) * smoothstep(40.0, 15.0, vFar);
    gl_FragColor = vec4(c1, dark);
  }`;

/** The sand of the nest: a wall round the body, the dark hole behind it, and at the end a low heap. */
const SAND_VERTEX = /* glsl */`
  uniform vec4 uNest; // x, z, turn
  uniform vec4 uDone; // pit, hole, heap
  varying vec3 vP, vN;
  varying vec2 vQ;
  float high(vec2 q) {
    float r = length(q * vec2(1.0, 0.86));
    float a = atan(q.x, q.y);
    float lump = texture(uNoise, q * 0.35 + 0.2).g - 0.5;
    float wall = exp(-pow((r - 1.02 - 0.10 * sin(a * 3.0)) / 0.26, 2.0)) * (0.17 + 0.16 * lump) * uDone.x * (1.0 - 0.55 * uDone.z);
    float heaps = (exp(-dot(q - vec2(0.42, -0.72), q - vec2(0.42, -0.72)) * 18.0) + exp(-dot(q - vec2(-0.42, -0.72), q - vec2(-0.42, -0.72)) * 18.0)) * 0.15 * uDone.y * (1.0 - uDone.z);
    float heap = exp(-dot(q - vec2(0.0, -0.45), q - vec2(0.0, -0.45)) * 1.5) * (0.24 + 0.22 * lump) * uDone.z;
    return (wall + heaps + heap) * smoothstep(1.75, 1.35, r);
  }
  void main() {
    float s = sin(uNest.z), c = cos(uNest.z);
    vQ = position.xz * 1.75;
    vec2 at = uNest.xy + vec2(vQ.x * c + vQ.y * s, -vQ.x * s + vQ.y * c);
    float h = high(vQ), e = 0.05;
    vec2 g = vec2(high(vQ + vec2(e, 0.0)) - h, high(vQ + vec2(0.0, e)) - h) / e;
    vN = normalize(vec3(-(g.x * c + g.y * s), 1.0, g.x * s - g.y * c));
    vP = vec3(at.x, landAt(at) + 0.012 + h, at.y);
    gl_Position = seenAt(vP);
  }`;
const SAND = /* glsl */`
  uniform vec4 uDone;
  uniform vec3 uSandy;
  varying vec3 vP, vN;
  varying vec2 vQ;
  void main() {
    float r = length(vQ * vec2(1.0, 0.86));
    vec4 grain = texture(uNoise, vP.xz * 1.7), fine = texture(uNoise, vP.xz * 5.3);
    vec3 n = normalize(vN + vec3(grain.g - 0.5, 0.0, fine.r - 0.5) * 0.7);
    vec3 c = uSandy * (0.62 + 0.24 * grain.a + 0.16 * fine.g) * tintAt(vP.xz, 0.7); // fresh sand is still moist
    float hole = smoothstep(0.155, 0.125, length((vQ - vec2(0.0, -0.66)) * vec2(1.0, 0.92))) * uDone.y * (1.0 - smoothstep(0.1, 0.35, uDone.z));
    c = shade(c, n, vP, 0.85, 0.2, 1.0, 0.0, shadowAt(vP, n) * cloudShade(vP.xz)) * (1.0 - 0.94 * hole);
    float a = max(max(uDone.x, uDone.z) * smoothstep(1.70, 1.15, r + (grain.g - 0.5) * 0.5) * 0.95, hole);
    gl_FragColor = vec4(veil(c, vP), a);
  }`;

const EGG_VERTEX = /* glsl */`
  attribute vec4 spot; // place, and how much light reaches it
  varying vec3 vP, vN;
  varying float vLit;
  void main() { vP = spot.xyz + position * 0.028; vN = position; vLit = spot.w; gl_Position = seenAt(vP); }`;
const EGG = /* glsl */`
  varying vec3 vP, vN;
  varying float vLit;
  void main() {
    vec3 n = normalize(vN);
    vec3 c = shade(vec3(0.74, 0.70, 0.62), n, vP, 0.5, 0.5, 1.0, 0.3, shadowAt(vP, n)) + vec3(0.05, 0.05, 0.055);
    gl_FragColor = vec4(veil(c * vLit, vP), 1.0);
  }`;

/** Lights: far floodlights and the bulb of a flashlight, always turned to the eye. */
const GLARE_VERTEX = /* glsl */`
  attribute vec4 spot; // place and size
  attribute vec4 tone;
  varying vec2 vQ;
  varying vec4 vC;
  void main() { vQ = position.xz; vC = tone; vec4 v = viewMatrix * vec4(spot.xyz, 1.0); v.xy += position.xz * spot.w; gl_Position = projectionMatrix * v; }`;
const GLARE = /* glsl */`
  varying vec2 vQ;
  varying vec4 vC;
  void main() { float r = length(vQ); float a = smoothstep(1.0, 0.0, r); gl_FragColor = vec4(vC.rgb * vC.a * (a * a * a * 0.6 + exp(-r * r * 90.0) * 5.0), 0.0); }`;

/** The bright patch that the flashlight throws on the sand. */
const PATCH_VERTEX = /* glsl */`
  uniform vec4 uBeamAt; // x, z, turn, strength
  varying vec2 vQ;
  varying vec3 vP;
  void main() {
    vQ = position.xz;
    vec2 q = position.xz * vec2(2.0, 3.6);
    float s = sin(uBeamAt.z), c = cos(uBeamAt.z);
    vec2 at = uBeamAt.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
    vP = vec3(at.x, max(landAt(at), 0.0) + 0.03, at.y);
    gl_Position = seenAt(vP);
  }`;
const PATCH = /* glsl */`
  uniform vec4 uBeamAt;
  uniform vec3 uSandy;
  varying vec2 vQ;
  varying vec3 vP;
  void main() { float r = length(vQ); float a = smoothstep(1.0, 0.25, r) * (0.8 + 0.4 * texture(uNoise, vP.xz * 1.7).g); gl_FragColor = vec4(uSandy * vec3(1.5, 1.42, 1.25) * a * uBeamAt.w, 0.0); }`;

/** Somebody in the dark: a body, a head, legs, and an arm that holds the light. */
function walker() {
  const cap = (r, l, x, y, z, rx = 0) => new THREE.CapsuleGeometry(r, l, 3, 9).applyMatrix4(new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z)).toNonIndexed();
  return join([cap(0.17, 0.4, 0, 1.18, 0), cap(0.10, 0.06, 0, 1.6, 0.01), cap(0.075, 0.72, 0.1, 0.45, 0.10, -0.22), cap(0.075, 0.72, -0.1, 0.45, -0.10, 0.22), cap(0.05, 0.42, 0.24, 1.12, 0.17, 1.1), cap(0.05, 0.42, -0.24, 1.12, 0)]);
}
const SOMEBODY = /* glsl */`
  varying vec3 vP, vN, vL;
  void main() { vec3 n = normalize(vN); vec3 c = mix(vec3(0.09, 0.10, 0.14), vec3(0.20, 0.13, 0.09), step(1.46, vL.y)); gl_FragColor = vec4(veil(shade(c, n, vP, 0.8, 0.2, 1.0, 0.0, 1.0), vP), 1.0); }`;

/** A flat patch from -1 to 1. */
function flat(cells, Type = THREE.BufferGeometry) { const q = new THREE.PlaneGeometry(2, 2, cells, cells).rotateX(-Math.PI / 2); const g = new Type(); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); return g; }

function many(g, name, most, size = 4) { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }

const OVER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }; // adds light, and takes some away where alpha is over 0

function build(p, game) {
  const { group, casters } = game.g.people; // it is taken down with everything else of this day
  const put = (geometry, material, order = 0) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.visible = false; m.renderOrder = order; group.add(m); return m; };
  const s = { marks: 0, eggs: [] };
  if (p.shelves.length) {
    const material = surface({ vertex: PLACED, fragment: ROCK });
    const g = join(p.shelves.map(rock));
    s.rock = put(g, material);
    s.rock.visible = true;
    const shade = new THREE.Mesh(g, material.cast());
    shade.frustumCulled = false;
    casters.add(shade);
  }
  if (p.net) {
    s.net = put(net(), surface({ vertex: NET_VERTEX, fragment: NET, side: THREE.DoubleSide, uniforms: { uTug: { value: 0 } }, extra: { transparent: true, depthWrite: false } }), 3);
    s.net.position.set(p.net.x, p.net.h, p.net.z);
    s.net.rotation.y = p.net.yaw;
  }
  s.bag = put(bag(), surface({ vertex: PLACED, fragment: BAG, side: THREE.DoubleSide, uniforms: { uMarked: { value: 0 } }, extra: { transparent: true, depthWrite: false } }), 4);
  s.bag.scale.setScalar(0.2);
  if (p.life.place.dune === undefined) return s;
  const sandy = { value: v3(...(p.life.place.ground.white ?? [0.40, 0.355, 0.285])) };
  const tracks = flat(6, THREE.InstancedBufferGeometry);
  s.mark = many(tracks, 'mark', TRACKS);
  s.tracks = put(tracks, surface({ vertex: TRACK_VERTEX, fragment: TRACK, extra: { ...OVER, ...ADD } }), 1);
  s.sand = put(flat(46), surface({ vertex: SAND_VERTEX, fragment: SAND, uniforms: { uNest: { value: new THREE.Vector4() }, uDone: { value: new THREE.Vector4() }, uSandy: sandy }, extra: OVER }), 2);
  const ball = new THREE.InstancedBufferGeometry();
  const round = new THREE.SphereGeometry(1, 10, 8);
  ball.setIndex(round.index);
  ball.setAttribute('position', round.attributes.position);
  s.spot = many(ball, 'spot', EGGS + 6);
  s.ball = put(ball, surface({ vertex: EGG_VERTEX, fragment: EGG }), 3);
  const glare = flat(1, THREE.InstancedBufferGeometry);
  s.at = many(glare, 'spot', 9);
  s.tone = many(glare, 'tone', 9);
  s.glare = put(glare, surface({ vertex: GLARE_VERTEX, fragment: GLARE, side: THREE.DoubleSide, extra: ADD }), 7);
  s.patch = put(flat(12), surface({ vertex: PATCH_VERTEX, fragment: PATCH, uniforms: { uBeamAt: { value: new THREE.Vector4() }, uSandy: sandy }, extra: { ...OVER, ...ADD } }), 2);
  s.somebody = put(walker(), surface({ vertex: PLACED, fragment: SOMEBODY }));
  return s;
}

/** Eggs drop two and three at a time and slowly fill the hole. */
function eggs(s, p, dt) {
  const n = p.nest;
  const shown = n && n.eggs > 0 && !(n.step === 'cover' && n.share > 0.3) && n.step !== 'done';
  s.ball.visible = Boolean(shown); // eslint-disable-line no-param-reassign
  if (!shown) return;
  const [a, c] = [Math.sin(n.yaw), Math.cos(n.yaw)];
  const y = p.land.height(n.x - a * 0.66, n.z - c * 0.66) + 0.02;
  if (n.eggs > (s.laid ?? 0)) { for (let i = 0; i < n.eggs - (s.laid ?? 0); i += 1) s.eggs.push({ t: -i * 0.12, x: (Math.random() - 0.5) * 0.07 }); s.laid = n.eggs; } // eslint-disable-line no-param-reassign
  let k = 0;
  const put = (side, back, up, lit) => { if (k < EGGS + 6) s.spot.array.set([n.x - a * back + c * side, y + up, n.z - c * back - a * side, lit], k * 4); k += 1; };
  const full = n.eggs / n.all;
  for (let i = 0; i < EGGS * smooth(0.12, 0.6, full); i += 1) { const [r, t] = [0.108 * Math.sqrt((i + 0.5) / EGGS), i * 2.4]; put(Math.cos(t) * r, 0.66 + Math.sin(t) * r, (i % 3) * 0.006 * full, 0.10 + 0.90 * full ** 2); }
  s.eggs = s.eggs.filter((e) => { e.t += dt; if (e.t > 0) put(e.x, 0.6 + e.t * 0.12, 0.13 - e.t * e.t * 1.6, 1); return e.t < 0.29; }); // eslint-disable-line no-param-reassign
  s.ball.geometry.instanceCount = Math.min(k, EGGS + 6); // eslint-disable-line no-param-reassign
  s.spot.needsUpdate = true; // eslint-disable-line no-param-reassign
}

function lights(s, p, hour) {
  const strong = glow(hour);
  const l = p.lamp;
  const dim = clamp(1 - U.uDay.value * 1.4);
  let k = 0;
  const put = (x, y, z, size, r, g, b, a) => { s.at.array.set([x, y, z, size], k * 4); s.tone.array.set([r, g, b, a], k * 4); k += 1; };
  // launch pad 39B, almost five miles down the beach, drawn nearer and smaller
  if (strong * dim > 0.02) [[-6, 9, 1], [4, 15, 0.8], [16, 6, 0.9], [-22, 5, 0.6], [30, 4, 0.5]].forEach(([dx, y, a]) => put(p.x - 0.17 * 1100 + dx, y, p.z + 0.985 * 1100, 20, 1.0, 0.86, 0.62, a * strong * dim * 0.7));
  if (strong * dim > 0.02) put(p.x - 0.17 * 1100, 8, p.z + 0.985 * 1100, 260, 0.9, 0.62, 0.36, 0.13 * strong * dim);
  if (l && !l.off) put(l.x + Math.sin(l.yaw + 0.5) * 0.4, p.land.height(l.x, l.z) + 1.05, l.z + Math.cos(l.yaw + 0.5) * 0.4, 0.9, 1.0, 0.95, 0.82, 0.5 + 0.9 * Math.max(0, Math.cos(l.yaw + l.sweep - Math.atan2(p.x - l.x, p.z - l.z))) ** 6);
  s.glare.visible = k > 0; // eslint-disable-line no-param-reassign
  s.glare.geometry.instanceCount = k; // eslint-disable-line no-param-reassign
  s.at.needsUpdate = true; // eslint-disable-line no-param-reassign
  s.tone.needsUpdate = true; // eslint-disable-line no-param-reassign
  s.patch.visible = Boolean(l && !l.off); // eslint-disable-line no-param-reassign
  s.somebody.visible = Boolean(l); // eslint-disable-line no-param-reassign
  if (!l) return;
  const b = beam(l);
  s.patch.material.uniforms.uBeamAt.value.set(b.x, b.z, l.yaw + l.sweep, 0.55);
  s.somebody.position.set(l.x, p.land.height(l.x, l.z) + Math.abs(Math.sin(l.step)) * 0.03, l.z);
  s.somebody.rotation.y = l.yaw;
}

export default function draw(dt, p, game) {
  const s = p.scene ??= build(p, game);
  const b = p.bag;
  s.bag.visible = Boolean(b);
  if (b) { s.bag.position.set(b.x, b.y, b.z); s.bag.rotation.set(0.5 + Math.sin(b.t * 0.4) * 0.25, b.seed + b.t * 0.12, 0.25 * Math.sin(b.t * 0.31)); s.bag.material.uniforms.uMarked.value = b.glow; }
  if (s.net) { s.net.visible = true; s.net.material.uniforms.uTug.value = p.net.holds ? 1 : 0; }
  if (!s.tracks) return;
  if (p.trail.length !== s.marks || p.trail.at(-1) !== s.last) {
    p.trail.forEach((m, i) => s.mark.array.set([m.x, m.z, m.yaw, m.side], i * 4));
    s.mark.needsUpdate = true;
    s.marks = p.trail.length;
    s.last = p.trail.at(-1);
    s.tracks.geometry.instanceCount = s.marks;
  }
  s.tracks.visible = s.marks > 0;
  const n = p.nest;
  s.sand.visible = Boolean(n);
  if (n) {
    const at = { pit: [n.share, 0, 0], dig: [1, n.share, 0], lay: [1, 1, 0], cover: [1, 1, n.share], done: [1, 1, 1] }[n.step];
    s.sand.material.uniforms.uNest.value.set(n.x, n.z, n.yaw, 0);
    s.sand.material.uniforms.uDone.value.set(...at, 0);
    if (n.step === 'lay' && p.state === 'work') { game.follow.view += dt * 0.13; game.follow.free = 0; } // the eye walks slowly round her // eslint-disable-line no-param-reassign
  }
  eggs(s, p, dt);
  lights(s, p, game.g.hour);
}
