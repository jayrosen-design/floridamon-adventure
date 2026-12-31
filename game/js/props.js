// What people bring along: bodies put together from simple shapes, many copies of one body, and the lines that boats and cars follow.
import * as THREE from 'three';
import { surface } from './light.js';
import { clamp, damp } from './util.js';

const PROP_VERTEX = /* glsl */`
  attribute vec3 tint;
  attribute float part; // 0 fixed, 1 and -1 legs, 2 and -2 arms
  #ifdef MANY
  attribute vec4 spot; // place and size
  attribute vec4 pose; // turn, step, swing, tone
  #endif
  varying vec3 vP, vN, vC;
  #ifdef PLANKS
  varying float vAlong;
  #endif
  void main() {
    #ifdef PLANKS
    vAlong = part;
    #endif
    vec3 p = position; vec3 n = normal; vC = tint;
    #ifdef MANY
    if (abs(part) > 0.5) { float a = sin(pose.y) * pose.z * sign(part) * (abs(part) > 1.5 ? -0.8 : 1.0); float top = abs(part) > 1.5 ? 1.38 : 0.86; float s = sin(a), c = cos(a); p.y -= top; p.yz = mat2(c, s, -s, c) * p.yz; p.y += top; }
    #ifdef SWIMS
    p = vec3(p.x, -p.z, p.y - 0.95); n = vec3(n.x, -n.z, n.y); // face down, head first
    #endif
    float s = sin(pose.x), c = cos(pose.x);
    p.xz = mat2(c, -s, s, c) * p.xz * spot.w; p.y *= spot.w; n.xz = mat2(c, -s, s, c) * n.xz;
    p += spot.xyz;
    // shirts and cars come in several colours; a tone of 2 is a fire crew in yellow, 3 a ranger
    if (tint.r > 0.98 && tint.r < 1.02) vC = pose.w > 2.5 ? vec3(0.25, 0.27, 0.17) : pose.w > 1.5 ? vec3(0.66, 0.47, 0.05) : mix(vec3(0.62, 0.16, 0.12), vec3(0.12, 0.28, 0.40), step(0.33, pose.w)) * (0.7 + pose.w * 0.6) + step(0.66, pose.w) * vec3(0.35, 0.28, 0.05);
    #endif
    #ifdef MOVES
    p = (modelMatrix * vec4(p, 1.0)).xyz; n = mat3(modelMatrix) * n;
    #endif
    vP = p; vN = n;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const PROP_FRAGMENT = /* glsl */`
  varying vec3 vP, vN, vC;
  #ifdef PLANKS
  varying float vAlong;
  #endif
  uniform float uLamps;
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    #ifdef CAST
    gl_FragColor = vec4(1.0 - gl_FragCoord.z);
    #else
    if (vP.y < uClip || inWay(vP) > dither(gl_FragCoord.xy + 3.0)) discard;
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 c = vC * min(1.0, 0.40 / max(max(vC.r, vC.g), max(vC.b, 0.01))); // white paint in full sun would glow
    #ifdef PLANKS
    // weathered boards, 14 cm wide, with dark gaps
    float board = vAlong / 0.145;
    float soft = fwidth(board);
    float gap = smoothstep(0.03 + soft, 0.03, abs(fract(board) - 0.5) * -1.0 + 0.5) * step(0.001, vAlong) * smoothstep(0.9, 0.3, soft);
    float grain = texture(uNoise, vP.xz * vec2(0.9, 0.9) + vP.y).g;
    c *= (0.72 + 0.5 * grain) * (0.88 + 0.24 * step(0.001, vAlong) * fract(sin(floor(board) * 12.9) * 43758.5));
    c *= 1.0 - 0.8 * gap;
    #endif
    #ifdef ROAD
    c *= 0.72 + 0.5 * texture(uNoise, vP.xz * 0.9).g + 0.3 * (texture(uNoise, vP.xz * 0.06).r - 0.5);
    #endif
    c = shade(c * (1.0 - 0.3 * uWet), n, vP, mix(0.8, 0.35, uWet), 0.4, 1.0, 0.0, shadowAt(vP, n) * cloudShade(vP.xz));
    if (vC.r > 1.5) c += (vC - 1.5) * uLamps; // a lamp
    gl_FragColor = vec4(veil(c, vP), 1.0);
    #endif
  }`;

/** How brightly the lamps of cars shine, 0 to 1. */
export const LAMPS = { value: 0 };
export const paint = (defines, more = {}) => surface({ vertex: PROP_VERTEX, fragment: PROP_FRAGMENT, side: THREE.DoubleSide, uniforms: { uLamps: LAMPS }, defines, ...more });

/** Collects coloured boxes and other shapes into one body. */
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; }

  add(shape, colour, matrix, part = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (matrix) g.applyMatrix4(matrix);
    this.p.push(...g.attributes.position.array);
    this.n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i += 1) { this.c.push(...colour); this.t.push(typeof part === 'function' ? part(i) : part); }
  }

  box(x, y, z, w, h, d, colour, turn = 0, part = 0) { this.add(new THREE.BoxGeometry(w, h, d), colour, new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z), part); }

  /** A round post from one point to another. */
  rod([ax, ay, az], [bx, by, bz], r, colour) {
    const [a, b] = [new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)];
    const way = b.clone().sub(a);
    this.add(new THREE.CylinderGeometry(r, r, way.length(), 6), colour, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).setPosition(a.add(b).multiplyScalar(0.5)));
  }

  done(Type = THREE.BufferGeometry) {
    const g = new Type();
    [['position', this.p, 3], ['normal', this.n, 3], ['tint', this.c, 3], ['part', this.t, 1]].forEach(([k, list, n]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list), n)));
    return g;
  }
}

export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);

const SKIN = [0.36, 0.23, 0.16];
const HAT = [0.52, 0.47, 0.34];

/** One grown-up, 1.7 m tall: hat, shirt, shorts and a small pack. Pure white is replaced by a shirt colour. */
export function person() {
  const b = new Build();
  [1, -1].forEach((s) => {
    b.add(new THREE.CapsuleGeometry(0.065, 0.36, 2, 7), [0.16, 0.15, 0.12], at(s * 0.095, 0.66, 0), s);
    b.add(new THREE.CapsuleGeometry(0.047, 0.36, 2, 7), SKIN, at(s * 0.095, 0.28, 0), s);
    b.box(s * 0.095, 0.045, 0.045, 0.085, 0.09, 0.25, [0.08, 0.07, 0.06], 0, s);
    b.add(new THREE.CapsuleGeometry(0.045, 0.44, 2, 6), SKIN, at(s * 0.235, 1.13, 0.01, 0, 0, s * 0.1), s * 2);
  });
  b.add(new THREE.CapsuleGeometry(0.155, 0.36, 3, 9), [1, 1, 1], new THREE.Matrix4().makeScale(1.05, 1, 0.72).setPosition(0, 1.18, 0));
  b.add(new THREE.SphereGeometry(0.105, 10, 8), SKIN, at(0, 1.6, 0.01));
  b.add(new THREE.CylinderGeometry(0.095, 0.115, 0.09, 10), HAT, at(0, 1.70, 0));
  b.add(new THREE.CylinderGeometry(0.2, 0.21, 0.015, 12), HAT, at(0, 1.66, 0));
  b.box(0, 1.22, -0.17, 0.25, 0.36, 0.13, [0.07, 0.10, 0.08]);
  return b.done(THREE.InstancedBufferGeometry);
}

/** Someone in the water, face down: mask, snorkel and fins; with air on the back for a diver. */
export function swimmer(air) {
  const b = new Build();
  [1, -1].forEach((s) => {
    b.add(new THREE.CapsuleGeometry(0.062, 0.36, 2, 7), air ? [0.05, 0.06, 0.08] : SKIN, at(s * 0.095, 0.66, 0), s);
    b.add(new THREE.CapsuleGeometry(0.047, 0.36, 2, 7), air ? [0.05, 0.06, 0.08] : SKIN, at(s * 0.095, 0.28, 0), s);
    b.box(s * 0.105, -0.16, 0.03, 0.16, 0.46, 0.025, [0.75, 0.62, 0.05], 0, s);
    b.add(new THREE.CapsuleGeometry(0.043, 0.44, 2, 6), air ? [0.05, 0.06, 0.08] : SKIN, at(s * 0.25, 1.42, 0.16, 0.9, 0, s * 0.2)); // hands in front
  });
  b.add(new THREE.CapsuleGeometry(0.15, 0.38, 3, 9), air ? [0.05, 0.06, 0.08] : [1, 1, 1], new THREE.Matrix4().makeScale(1.05, 1, 0.72).setPosition(0, 1.18, 0));
  b.add(new THREE.SphereGeometry(0.105, 10, 8), [0.10, 0.07, 0.05], at(0, 1.6, 0));
  b.box(0, 1.6, 0.085, 0.15, 0.09, 0.06, [0.05, 0.22, 0.45]);
  if (air) b.add(new THREE.CapsuleGeometry(0.09, 0.46, 3, 9), [0.80, 0.78, 0.30], at(0, 1.16, -0.2)); else b.rod([0.11, 1.56, 0.04], [0.11, 1.72, -0.26], 0.014, [0.85, 0.30, 0.05]);
  return b.done(THREE.InstancedBufferGeometry);
}

/** Someone who sits or stands in a boat, as part of the boat. */
export function guest(b, x, y, z, turn, shirt, stands = false) {
  const m = (shape, colour, px, py, pz, rx = 0, rz = 0) => b.add(shape, colour, new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).multiply(at(px, py, pz, rx, 0, rz)));
  const up = stands ? 0.86 : 0.05;
  [0.1, -0.1].forEach((s) => { if (stands) m(new THREE.CylinderGeometry(0.06, 0.05, 0.86, 6), [0.35, 0.32, 0.25], s, 0.43, 0); else m(new THREE.CylinderGeometry(0.07, 0.06, 0.42, 6), [0.12, 0.14, 0.20], s, 0.07, 0.2, 1.57); m(new THREE.CapsuleGeometry(0.042, 0.40, 1, 5), SKIN, s * 2.3, up + 0.27, 0.06, -0.35, s * 1.2); });
  m(new THREE.CapsuleGeometry(0.15, 0.30, 2, 7), shirt, 0, up + 0.30, 0);
  m(new THREE.SphereGeometry(0.105, 8, 6), SKIN, 0, up + 0.72, 0.01);
  m(new THREE.CylinderGeometry(0.1, 0.17, 0.09, 8), shirt[0] > 0.4 ? HAT : [0.8, 0.8, 0.76], 0, up + 0.81, 0.01);
}

/** An oval hull, cut off at the stern: half its width, how far it reaches back and ahead, its height, and its middle. */
export function hull(b, half, back, ahead, high, colour, y = 0.1, x = 0) {
  const g = new THREE.CylinderGeometry(1, 0.7, 1, 20, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const z = p.getZ(i); p.setXYZ(i, x + Math.sign(p.getX(i)) * Math.min(1, Math.abs(p.getX(i)) * 1.25) * half, y + p.getY(i) * high + Math.max(0, z - 0.5) * (p.getY(i) > 0 ? high * 0.5 : high * 0.9), Math.max(-0.75, z) * (z < 0 ? back / 0.75 : ahead)); }
  g.computeVertexNormals();
  b.add(g, colour);
}

/** Many copies of one body. */
export class Many {
  constructor(geometry, most, { group, casters }, defines = {}) {
    this.most = most;
    this.n = 0;
    geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('pose', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.g = geometry;
    const material = paint({ MANY: 1, ...defines });
    this.mesh = new THREE.Mesh(geometry, material);
    this.shade = new THREE.Mesh(geometry, material.cast());
    [this.mesh, this.shade].forEach((m) => { m.frustumCulled = false; }); // eslint-disable-line no-param-reassign
    group.add(this.mesh);
    if (!defines.SWIMS) casters.add(this.shade); // in the water a shadow is not worth its cost
  }

  put(x, y, z, size, turn, step, swing, tone) { if (this.n >= this.most) return; this.g.attributes.spot.array.set([x, y, z, size], this.n * 4); this.g.attributes.pose.array.set([turn, step, swing, tone], this.n * 4); this.n += 1; }

  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.shade.visible = this.n > 0; this.g.attributes.spot.needsUpdate = true; this.g.attributes.pose.needsUpdate = true; this.n = 0; }
}

/** One body with its shadow, for what stands still or moves as a whole. */
export function solid(geometry, { group, casters, view }, defines = { MOVES: 1 }) {
  const material = paint(defines);
  const [mesh, shade] = [new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material.cast())];
  Object.assign(shade, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, matrixWorld: mesh.matrixWorld }); // the shadow stands where the body stands
  group.add(mesh);
  casters.add(shade);
  const small = view.quality?.name === 'low'; // small machines save the shadow
  const show = (on, near = on) => { mesh.visible = on; shade.visible = near && !small; };
  show(false);
  return { mesh, show };
}

/** A line through points: each with its distance from the first. */
export function track(points) {
  let d = 0;
  return points.map(([x, z], i) => { if (i) d += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]); return { x, z, d }; });
}

/** Beyond the square the land repeats as a mirror image, and so do its roads and rivers. */
export function onward(points) {
  const mirror = (list, [ex, ez]) => list.map(([x, z]) => [Math.abs(ex) > 240 ? Math.sign(ex) * 512 - x : x, Math.abs(ez) > 240 ? Math.sign(ez) * 512 - z : z]);
  const ends = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > 240;
  const [a, z] = [points[0], points.at(-1)];
  return [...(ends(a) ? mirror(points.slice(1), a).reverse() : []), ...points, ...(ends(z) ? mirror(points.slice(0, -1), z).reverse() : [])];
}

/** A boat or a car on its line. It comes from far off, passes the player and leaves. */
export class Ride {
  constructor(points) { Object.assign(this, { line: track(onward(points)), on: false, way: 1, d: 0, v: 0, x: 0, z: 0, yaw: 0 }); this.long = this.line.at(-1).d; }

  spot(d) {
    const { line } = this;
    let k = 0;
    while (k < line.length - 2 && line[k + 1].d < d) k += 1;
    const [a, b] = [line[k], line[k + 1]];
    const t = clamp((d - a.d) / (b.d - a.d));
    return [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
  }

  /** The place on the line that is nearest to somebody: how far along, and how far off. */
  nearest(p) {
    let best = { d: 0, off: 1e9 };
    for (let d = 0; d <= this.long; d += 4) { const [x, z] = this.spot(d); const off = Math.hypot(x - p.x, z - p.z); if (off < best.off) best = { d, off }; }
    return best;
  }

  /** Sets out so far away from the player that nobody sees it appear, from behind if it can. */
  call(player, far, v, way = null) {
    const { d } = this.nearest(player);
    const behind = (k) => { const [x, z] = this.spot(clamp(d - k * far, 0, this.long)); return (x - player.x) * Math.sin(player.yaw) + (z - player.z) * Math.cos(player.yaw); };
    this.way = way ?? (behind(1) < behind(-1) ? 1 : -1);
    Object.assign(this, { on: true, d: clamp(d - this.way * far, 0, this.long), end: clamp(d + this.way * far, 0, this.long), v });
    this.place();
  }

  place() {
    const [[ax, az], [mx, mz], [bx, bz]] = [-4, 0, 4].map((k) => this.spot(clamp(this.d + k * this.way, 0, this.long)));
    Object.assign(this, { x: (ax + mx * 2 + bx) / 4, z: (az + mz * 2 + bz) / 4 }); // round the corners
    if (ax !== bx || az !== bz) this.yaw = Math.atan2(bx - ax, bz - az);
  }

  step(dt, speed, rate = 0.8) {
    this.v = damp(this.v, speed, rate, dt);
    this.d += this.v * this.way * dt;
    this.place();
    if ((this.end - this.d) * this.way <= 0) this.on = false;
  }

  /** Somebody as seen from here: how far to the right, and how far ahead. */
  from(p) { const [dx, dz] = [p.x - this.x, p.z - this.z]; const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)]; return [dx * c - dz * s, dx * s + dz * c]; }

  /** Is somebody in the way? */
  blocked(p, wide, far) { const [side, ahead] = this.from(p); return Math.abs(side) < wide && ahead > 0 && ahead < far; }

  /** Moves an animal gently out of a hull. */
  aside(p, wide, long) {
    const [side, ahead] = this.from(p);
    if (Math.abs(side) >= wide || Math.abs(ahead) >= long) return;
    const k = Math.sign(side || 1) * wide - side;
    p.x += Math.cos(this.yaw) * k; p.z -= Math.sin(this.yaw) * k; // eslint-disable-line no-param-reassign
  }
}
