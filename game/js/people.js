// The human side: the boardwalks that stand at the real places, a few visitors, litter, an oil slick, shots far off, motor boats and rocket launches.
import * as THREE from 'three';
import { surface, U } from './light.js';
import { seaHeight } from './water.js';
import { clamp, damp, random, smooth, turnTo } from './util.js';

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
    float s = sin(pose.x), c = cos(pose.x);
    p.xz = mat2(c, -s, s, c) * p.xz * spot.w; p.y *= spot.w; n.xz = mat2(c, -s, s, c) * n.xz;
    p += spot.xyz;
    if (part > -5.0 && tint.r > 0.98 && tint.g > 0.98) vC = mix(vec3(0.62, 0.16, 0.12), vec3(0.12, 0.28, 0.40), step(0.33, pose.w)) * (0.7 + pose.w * 0.6) + step(0.66, pose.w) * vec3(0.35, 0.28, 0.05);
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
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    #ifdef CAST
    gl_FragColor = vec4(1.0);
    #else
    if (vP.y < uClip || inWay(vP) > dither(gl_FragCoord.xy + 3.0)) discard;
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    vec3 c = vC;
    #ifdef PLANKS
    // weathered boards, 14 cm wide, with dark gaps
    float board = vAlong / 0.145;
    float soft = fwidth(board);
    float gap = smoothstep(0.03 + soft, 0.03, abs(fract(board) - 0.5) * -1.0 + 0.5) * step(0.001, vAlong) * smoothstep(0.9, 0.3, soft);
    float grain = texture(uNoise, vP.xz * vec2(0.9, 0.9) + vP.y).g;
    c *= (0.72 + 0.5 * grain) * (0.88 + 0.24 * step(0.001, vAlong) * fract(sin(floor(board) * 12.9) * 43758.5));
    c *= 1.0 - 0.8 * gap;
    #endif
    c = shade(c * (1.0 - 0.3 * uWet), n, vP, mix(0.8, 0.35, uWet), 0.4, 1.0, 0.0, shadowAt(vP, n) * cloudShade(vP.xz));
    gl_FragColor = vec4(veil(c, vP), 1.0);
    #endif
  }`;

/** Collects coloured boxes and other shapes into one body. */
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; }

  add(shape, colour, matrix, part = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (matrix) g.applyMatrix4(matrix);
    this.p.push(...g.attributes.position.array);
    this.n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i += 1) { this.c.push(...colour); this.t.push(typeof part === 'function' ? part(i) : part); }
  }

  box(x, y, z, w, h, d, colour, turn = 0, part = 0) { this.add(new THREE.BoxGeometry(w, h, d), colour, new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z), part); }

  done(Type = THREE.BufferGeometry) {
    const g = new Type();
    [['position', this.p, 3], ['normal', this.n, 3], ['tint', this.c, 3], ['part', this.t, 1]].forEach(([k, list, n]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(list), n)));
    return g;
  }
}

const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
const WOOD = [0.30, 0.255, 0.20];
const RAIL = [0.34, 0.29, 0.23];

/** One grown-up visitor, 1.7 m tall: hat, shirt, shorts and a small pack. Pure white is replaced by a shirt colour. */
function person() {
  const b = new Build();
  const skin = [0.36, 0.23, 0.16];
  [1, -1].forEach((s) => {
    b.add(new THREE.CapsuleGeometry(0.065, 0.36, 2, 7), [0.16, 0.15, 0.12], at(s * 0.095, 0.66, 0), s);
    b.add(new THREE.CapsuleGeometry(0.047, 0.36, 2, 7), skin, at(s * 0.095, 0.28, 0), s);
    b.box(s * 0.095, 0.045, 0.045, 0.085, 0.09, 0.25, [0.08, 0.07, 0.06], 0, s);
    b.add(new THREE.CapsuleGeometry(0.045, 0.44, 2, 6), skin, at(s * 0.235, 1.13, 0.01, 0, 0, s * 0.1), s * 2);
  });
  b.add(new THREE.CapsuleGeometry(0.155, 0.36, 3, 9), [1, 1, 1], new THREE.Matrix4().makeScale(1.05, 1, 0.72).setPosition(0, 1.18, 0));
  b.add(new THREE.SphereGeometry(0.105, 10, 8), skin, at(0, 1.6, 0.01));
  b.add(new THREE.CylinderGeometry(0.095, 0.115, 0.09, 10), [0.52, 0.47, 0.34], at(0, 1.70, 0));
  b.add(new THREE.CylinderGeometry(0.2, 0.21, 0.015, 12), [0.52, 0.47, 0.34], at(0, 1.66, 0));
  b.box(0, 1.22, -0.17, 0.25, 0.36, 0.13, [0.07, 0.10, 0.08]);
  return b.done(THREE.InstancedBufferGeometry);
}

const LITTER = {
  bottle: { name: 'Plastic bottle', size: 0.2, make: (b) => { b.add(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 9), [0.62, 0.74, 0.78], at(0, 0.12, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.07, 0.16, 0.2, 9), [0.62, 0.74, 0.78], at(0, 0.12, 0.41, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), [0.05, 0.20, 0.55], at(0, 0.12, 0.54, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.175, 0.175, 0.22, 9), [0.62, 0.10, 0.07], at(0, 0.12, 0, Math.PI / 2)); } },
  can: { name: 'Drink can', size: 0.12, make: (b) => { b.add(new THREE.CylinderGeometry(0.27, 0.27, 0.95, 10), [0.10, 0.36, 0.55], at(0, 0.2, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.22, 0.27, 0.06, 10), [0.55, 0.57, 0.58], at(0, 0.2, 0.5, Math.PI / 2)); } },
  bag: { name: 'Plastic bag', size: 0.34, make: (b) => { const g = new THREE.IcosahedronGeometry(0.5, 2); const p = g.attributes.position; const r = random(9); for (let i = 0; i < p.count; i += 1) { const k = 0.75 + 0.35 * Math.abs(Math.sin(p.getX(i) * 9 + p.getZ(i) * 7) * Math.cos(p.getY(i) * 8)) + r() * 0.05; p.setXYZ(i, p.getX(i) * k, Math.max(-0.06, p.getY(i) * k * 0.45), p.getZ(i) * k * 0.8); } g.computeVertexNormals(); b.add(g, [0.86, 0.87, 0.85]); } },
  line: { name: 'Old fishing line', size: 0.3, make: (b) => { for (let i = 0; i < 4; i += 1) b.add(new THREE.TorusGeometry(0.34 + i * 0.05, 0.007, 4, 22), [0.55, 0.72, 0.70], at(i * 0.05 - 0.08, 0.05 + i * 0.03, i * 0.04 - 0.05, 1.35 + i * 0.12, i * 0.2)); b.add(new THREE.SphereGeometry(0.06, 8, 6), [0.75, 0.12, 0.06], at(0.36, 0.06, 0)); } },
};

/** A small motor boat, 6 m long, with its bow towards z. */
function motorboat() {
  const b = new Build();
  const white = [0.86, 0.87, 0.85];
  const hull = new THREE.CylinderGeometry(1.06, 0.62, 0.95, 20, 1); // an oval hull, cut off at the stern
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const z = p.getZ(i); p.setZ(i, z < 0 ? z * 2.1 : z * 3.6); if (z > 0.5 && p.getY(i) > 0) p.setY(i, p.getY(i) + (z - 0.5) * 0.35); }
  hull.computeVertexNormals();
  b.add(hull, white, at(0, 0.28, 0));
  b.box(0, 0.72, -0.35, 1.5, 0.1, 2.6, [0.30, 0.42, 0.50]);
  b.box(0, 1.05, 0.15, 0.62, 0.75, 0.5, white);
  b.box(0, 1.55, 0.34, 0.66, 0.42, 0.05, [0.35, 0.45, 0.50]);
  b.box(0, 0.98, -0.85, 1.2, 0.42, 0.42, [0.72, 0.68, 0.58]);
  b.box(0, 0.75, -2.35, 0.42, 0.75, 0.5, [0.10, 0.10, 0.11]);
  [-0.55, 0.55].forEach((x) => b.box(x, 1.55, -0.3, 0.05, 1.7, 0.05, [0.5, 0.5, 0.5]));
  b.box(0, 2.42, -0.3, 1.5, 0.06, 1.7, [0.16, 0.33, 0.45]);
  return b.done();
}

/** Many copies of one body. */
class Many {
  constructor(geometry, most, group, casters) {
    this.most = most;
    this.n = 0;
    geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('pose', new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.g = geometry;
    const material = surface({ vertex: PROP_VERTEX, fragment: PROP_FRAGMENT, side: THREE.DoubleSide, defines: { MANY: 1 } });
    this.mesh = new THREE.Mesh(geometry, material);
    this.shade = new THREE.Mesh(geometry, material.cast());
    [this.mesh, this.shade].forEach((m) => { m.frustumCulled = false; }); // eslint-disable-line no-param-reassign
    group.add(this.mesh);
    casters.add(this.shade);
  }

  put(x, y, z, size, turn, step, swing, tone) { if (this.n >= this.most) return; this.g.attributes.spot.array.set([x, y, z, size], this.n * 4); this.g.attributes.pose.array.set([turn, step, swing, tone], this.n * 4); this.n += 1; }

  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.shade.visible = this.n > 0; this.g.attributes.spot.needsUpdate = true; this.g.attributes.pose.needsUpdate = true; this.n = 0; }
}

export default class People {
  constructor(view, place, day, seed) {
    Object.assign(this, { view, place, day, land: view.land });
    this.rnd = random(seed * 13 + place.seed);
    this.group = new THREE.Group();
    this.casters = new THREE.Group();
    this.on = () => {};
    this.lines = this.land.walks.map((w) => this.survey(w));
    this.build();
    this.crowd = new Many(person(), 12, this.group, this.casters);
    this.rubbish = Object.fromEntries(Object.entries(LITTER).map(([id, l]) => { const b = new Build(); l.make(b); return [id, new Many(b.done(THREE.InstancedBufferGeometry), 24, this.group, this.casters)]; }));
    this.walkers = [];
    this.lines.forEach((line, i) => { const n = Math.max(1, Math.round(line.long / 130)); for (let k = 0; k < n; k += 1) this.walkers.push({ line, d: (line.long * (k + this.rnd())) / n, way: this.rnd() < 0.5 ? 1 : -1, v: 0, wait: 0, step: 0, yaw: 0, tone: this.rnd(), size: this.rnd.range(0.88, 1.06), i }); });
    this.litter = [];
    this.next = 100 + this.rnd() * 60; // seconds to the next disturbance
    this.launch = null;
    this.turn = 0; // which disturbance comes next
    this.trail();
    if (place.boats) { this.boat = new THREE.Mesh(motorboat(), surface({ vertex: PROP_VERTEX, fragment: PROP_FRAGMENT, side: THREE.DoubleSide, defines: { MOVES: 1 } })); this.boat.visible = false; this.group.add(this.boat); }
  }

  /** Follows a mapped path over the land and gives each step of it a height. */
  survey(points) {
    const list = [];
    let long = 0;
    for (let i = 1; i < points.length; i += 1) {
      const [[ax, az], [bx, bz]] = [points[i - 1], points[i]];
      const d = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(d / 2));
      for (let k = i === 1 ? 0 : 1; k <= n; k += 1) { const t = k / n; list.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, d: long + d * t }); }
      long += d;
    }
    // over water a boardwalk 0.9 m up, on dry ground a path
    list.forEach((p) => { p.h = this.land.height(p.x, p.z); p.y = p.h > 0.38 && !this.place.boardwalk ? p.h + 0.05 : Math.max(p.h, 0) + 0.85; }); // eslint-disable-line no-param-reassign
    const raw = list.map((p) => p.y);
    list.forEach((p, i) => { let [s, n] = [0, 0]; for (let k = -4; k <= 4; k += 1) { const v = raw[i + k]; if (v !== undefined) { s += v; n += 1; } } p.y = Math.max(s / n, p.h + 0.04); }); // eslint-disable-line no-param-reassign
    return { list, long };
  }

  build() {
    const b = new Build();
    const { land } = this;
    land.rails = []; // the tops of the posts, where owls and hawks like to sit
    this.bits = []; // each stretch of the walks: its first and last corner, and where it is
    this.lines.forEach(({ list }) => {
      for (let i = 1; i < list.length; i += 1) {
        const [p, q] = [list[i - 1], list[i]];
        const [dx, dz] = [q.x - p.x, q.z - p.z];
        const d = Math.hypot(dx, dz);
        const turn = Math.atan2(dx, dz);
        const [mx, my, mz] = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2];
        const lean = -Math.atan2(q.y - p.y, d);
        const raised = my - Math.max(land.height(mx, mz), 0) > 0.4;
        const m = (x, y, z, w, h, l, colour) => b.add(new THREE.BoxGeometry(w, h, l), colour, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, 0, 'YXZ')).setPosition(mx + Math.cos(turn) * x, my + y, mz - Math.sin(turn) * x));
        if (raised) { const shape = new THREE.BoxGeometry(1.7, 0.05, d + 0.1).toNonIndexed(); const along = [...shape.attributes.position.array].filter((_, k) => k % 3 === 2).map((v) => 1 + (p.d + q.d) / 2 + v); b.add(shape, WOOD, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, 0, 'YXZ')).setPosition(mx, my - 0.03, mz), (k) => along[k]); } else m(0, -0.02, 0, 1.9, 0.05, d + 0.12, [0.40, 0.385, 0.36]);
        if (raised) {
          [0.82, -0.82].forEach((s) => {
            m(s, 1.0, 0, 0.09, 0.05, d + 0.04, RAIL);
            m(s, 0.55, 0, 0.04, 0.09, d + 0.04, RAIL);
            const base = Math.min(land.height(p.x, p.z), 0) - 0.3;
            b.box(p.x + Math.cos(turn) * s, (p.y + 1 + base) / 2, p.z - Math.sin(turn) * s, 0.09, p.y + 1 - base, 0.09, WOOD, turn);
            land.rails.push({ x: p.x + Math.cos(turn) * s, y: p.y + 1.03, z: p.z - Math.sin(turn) * s, rail: true });
          });
        }
        this.bits.push([this.bits.at(-1)?.[1] ?? 0, b.p.length / 3, mx, mz]);
      }
    });
    land.decks.forEach(([x, z, w, d]) => {
      const y = Math.max(land.height(x, z), 0) + 0.85;
      const from = b.p.length / 3;
      const shape = new THREE.BoxGeometry(w, 0.05, d).toNonIndexed();
      const along = [...shape.attributes.position.array].filter((_, k) => k % 3 === 0).map((v) => 100 + v);
      b.add(shape, WOOD, at(x, y - 0.035, z), (k) => along[k]);
      const open = (px, pz) => this.lines.some(({ list }) => list.some((p) => Math.hypot(p.x - px, p.z - pz) < 1.3));
      const side = (x0, z0, x1, z1) => {
        const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.8);
        for (let i = 0; i <= n; i += 1) {
          const [px, pz] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
          const base = Math.min(land.height(px, pz), 0) - 0.3;
          b.box(px, (y + 1 + base) / 2, pz, 0.11, y + 1 - base, 0.11, WOOD);
          if (i < n) { const [qx, qz] = [px + (x1 - x0) / n / 2, pz + (z1 - z0) / n / 2]; if (!open(qx, qz)) { const turn = Math.atan2(x1 - x0, z1 - z0); const l = Math.hypot(x1 - x0, z1 - z0) / n; b.box(qx, y + 1.0, qz, 0.1, 0.05, l, RAIL, turn); b.box(qx, y + 0.55, qz, 0.04, 0.09, l, RAIL, turn); } }
        }
      };
      const [a, c] = [w / 2, d / 2];
      side(x - a, z - c, x + a, z - c); side(x - a, z + c, x + a, z + c); side(x - a, z - c, x - a, z + c); side(x + a, z - c, x + a, z + c);
      this.bits.push([from, b.p.length / 3, x, z]);
    });
    const material = surface({ vertex: PROP_VERTEX, fragment: PROP_FRAGMENT, defines: { PLANKS: 1 } });
    const g = b.done();
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.p.length / 3), 1).setUsage(THREE.DynamicDrawUsage));
    const shade = new THREE.BufferGeometry().setIndex(g.index); // the same planks, but fewer of them cast a shadow
    Object.entries(g.attributes).forEach(([k, a]) => shade.setAttribute(k, a));
    this.walk = [g, shade];
    [material, material.cast()].forEach((m, i) => { const mesh = new THREE.Mesh(this.walk[i], m); mesh.frustumCulled = false; (i ? this.casters : this.group).add(mesh); });
  }

  /** Two kilometres of railings are too much to draw: only what stands within 130 m, with shadows within 70 m. */
  nearby(player) {
    const { index } = this.walk[0];
    let n = 0;
    const add = (from, to) => this.bits.forEach(([a, b, x, z]) => { const d = Math.hypot(x - player.x, z - player.z); if (d >= from && d < to) for (let i = a; i < b; i += 1) { index.array[n] = i; n += 1; } });
    add(0, 70);
    this.walk[1].setDrawRange(0, n);
    add(70, 130);
    this.walk[0].setDrawRange(0, n);
    index.needsUpdate = true;
    this.seenFrom = { x: player.x, z: player.z };
  }

  /** Smoke and fire of a rocket, far beyond the haze. */
  trail() {
    const n = 90;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('rank', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i / (n - 1)), 1));
    g.instanceCount = n;
    this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uSunCol: U.uSunCol, uUp: U.uUp, uDay: U.uDay, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uAge: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float rank; uniform vec3 uFrom, uTo; uniform float uAge; varying vec2 vUv; varying float vR, vHead;
        vec3 way(float t) { return uFrom + vec3(0.0, 1.0, 0.0) * (uTo.y * t * t) + vec3(uTo.x, 0.0, uTo.z) * pow(t, 4.0); }
        void main() {
          float head = min(uAge / 44.0, 1.0);
          float t = rank * head;
          vR = rank; vUv = position.xy; vHead = step(0.995, rank) * step(uAge, 44.0);
          vec3 p = way(t);
          float old = (head - t) * 44.0;
          float size = vHead > 0.5 ? 34.0 : 4.5 + min(old, 60.0) * 0.55;
          p.x += sin(t * 21.0) * min(old, 60.0) * 0.30;
          vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += position.xy * size;
          gl_Position = projectionMatrix * v; gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: `uniform vec3 uSunCol, uUp; uniform float uDay, uAge; varying vec2 vUv; varying float vR, vHead;
        void main() { float r = length(vUv);
          if (vHead > 0.5) { float a = exp(-r * r * 9.0); if (a < 0.02) discard; gl_FragColor = vec4(vec3(9.0, 5.2, 2.0) * a * 2.0, a); return; }
          float a = smoothstep(1.0, 0.1, r) * 0.30 * smoothstep(140.0, 60.0, uAge); if (a < 0.01) discard;
          gl_FragColor = vec4(uUp * 1.4 + uSunCol * 0.24 + vec3(1.6, 0.7, 0.2) * smoothstep(0.93, 1.0, vR) * step(uAge, 44.0), a); }`,
    }));
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 6;
    this.smoke.visible = false;
    this.group.add(this.smoke);
  }

  /** Scatters rubbish round the player: more of it every day. */
  spread(player) {
    const { rnd, land } = this;
    const want = Math.min(4 + this.day * 3, 18);
    this.litter = this.litter.filter((l) => Math.hypot(l.x - player.x, l.z - player.z) < 60);
    let guard = 0;
    while (this.litter.length < want && guard < 30) {
      guard += 1;
      const s = land.find(rnd, player.x, player.z, 7, 46, (h) => h > (player.hero?.sea ? -4 : -1.6) && h < 0.7, 8);
      if (s) { const kind = rnd.pick(['bottle', 'can', 'bag', 'line']); this.litter.push({ ...s, kind, yaw: rnd() * 6.28, size: LITTER[kind].size * rnd.range(0.85, 1.15), used: 0 }); }
    }
  }

  /** Shots, or a launch at the Cape: everything takes flight. */
  disturb(player, life, hour) {
    this.turn += 1;
    if (this.boat && player.hero?.sea && (this.turn % 2 || this.place.open) && hour > 7 && hour < 20) { // it comes from the side and passes close by
      const a = player.yaw + (this.rnd() < 0.5 ? 1 : -1) * this.rnd.range(1.2, 1.9);
      this.trip = { x: player.x - Math.sin(a) * 85, z: Math.cos(a) * -85 + player.z, a, t: 0, sound: 0 };
      this.on('boat');
      return;
    }
    if (this.place.open) return; // nobody hunts out here
    if (this.place.launch) {
      this.launch = { t: 0 };
      const d = 1700;
      const [dx, dz] = [-0.17, 0.985]; // towards pad 39B, 7.7 km down the beach
      const u = this.smoke.material.uniforms;
      u.uFrom.value.set(player.x + dx * d, 0, player.z + dz * d);
      u.uTo.value.set(620, 1150, 260);
      this.smoke.visible = true;
      this.on('launch');
      this.boom = 6;
      this.life = life;
      this.hour = hour;
      return;
    }
    if (player.hero?.sea) return; // nobody hunts dolphins, and in open water there is nothing to hide behind
    const a = this.rnd() * 6.28;
    this.shots = { x: player.x + Math.sin(a) * 85, z: player.z + Math.cos(a) * 85, n: 3, wait: 0, t: 0, hit: 9 };
    this.on('people', this.shots);
  }

  update(dt, time, hour, player, life) {
    const day = hour > 7.5 && hour < 19.2;
    if (!this.seenFrom || Math.hypot(player.x - this.seenFrom.x, player.z - this.seenFrom.z) > 12) this.nearby(player);
    this.tidy = (this.tidy ?? 0) - dt;
    if (this.tidy <= 0) { this.tidy = 2; this.spread(player); }
    this.walkers.forEach((w) => {
      const p = w;
      if (!day) { p.away = true; return; }
      if (p.away) { p.away = false; p.d = p.way > 0 ? 0 : p.line.long; }
      p.wait -= dt;
      p.v = damp(p.v, p.wait > 0 ? 0 : 0.95, 3, dt);
      p.d += p.v * p.way * dt;
      if (p.d > p.line.long || p.d < 0) { p.d = clamp(p.d, 0, p.line.long); p.way *= -1; p.wait = 3; }
      if (p.wait < -14 && this.rnd() < dt * 0.09) p.wait = this.rnd.range(4, 11);
      const i = clamp(Math.floor(p.d / 2), 0, p.line.list.length - 2);
      const { list } = p.line;
      let k = i;
      while (k < list.length - 2 && list[k + 1].d < p.d) k += 1;
      while (k > 0 && list[k].d > p.d) k -= 1;
      const [q, r] = [list[k], list[k + 1]];
      const t = clamp((p.d - q.d) / Math.max(0.01, r.d - q.d));
      p.x = q.x + (r.x - q.x) * t; p.y = q.y + (r.y - q.y) * t; p.z = q.z + (r.z - q.z) * t;
      const near = Math.hypot(p.x - player.x, p.z - player.z);
      // people stop and look at an animal close by
      if (near < 13 && p.wait < 1 && player.seen > 0.3) p.wait = 5;
      const face = p.wait > 0 && near < 16 ? Math.atan2(player.x - p.x, player.z - p.z) : Math.atan2(r.x - q.x, r.z - q.z) + (p.way < 0 ? Math.PI : 0);
      p.yaw = turnTo(p.yaw, face, 3 * dt);
      p.step += p.v * dt * 4.3;
      this.crowd.put(p.x + Math.cos(p.yaw) * 0.3 * p.way, p.y, p.z - Math.sin(p.yaw) * 0.3 * p.way, p.size, p.yaw, p.step, clamp(p.v) * 0.5, p.tone);
    });
    this.crowd.done();
    life.people = this.walkers.filter((w) => !w.away && w.x !== undefined); // eslint-disable-line no-param-reassign
    this.litter.forEach((l) => {
      const wet = l.h < -0.02;
      const y = wet ? -0.02 + Math.sin(time * 1.3 + l.yaw * 5) * 0.008 : l.h;
      this.rubbish[l.kind].put(l.x, y, l.z, l.size, l.yaw + (wet ? Math.sin(time * 0.4 + l.yaw) * 0.2 : 0), 0, 0, 0);
      l.used = Math.max(0, l.used - dt); // eslint-disable-line no-param-reassign
      if (player.alive && !player.air && !player.hero?.flits && l.used <= 0 && Math.abs(player.y - y) < 0.8 && Math.hypot(l.x - player.x, l.z - player.z) < l.size * 0.6 + player.reachable) { l.used = 30; this.on('litter', { ...l, name: LITTER[l.kind].name }); } // eslint-disable-line no-param-reassign
    });
    Object.values(this.rubbish).forEach((r) => r.done());
    this.next -= dt;
    if (this.next <= 0 && player.alive && player.state !== 'sleep') { this.next = Math.max(70, 170 - this.day * 15) + this.rnd() * 60; this.disturb(player, life, hour); }
    if (this.trip) this.pass(dt, time, player);
    if (this.launch) {
      this.launch.t += dt;
      this.smoke.material.uniforms.uAge.value = this.launch.t;
      if (this.boom > 0) { this.boom -= dt; if (this.boom <= 0) { life.alarm = { x: player.x - 20, z: player.z + 90, r: 190, t: 5 }; this.on('rumble'); } } // eslint-disable-line no-param-reassign
      if (this.launch.t > 140) { this.launch = null; this.smoke.visible = false; }
    }
    if (this.shots) {
      const s = this.shots;
      s.t += dt;
      s.wait -= dt;
      if (s.n > 0 && s.wait <= 0) { s.n -= 1; s.wait = this.rnd.range(1.2, 3.4); life.alarm = { x: s.x, z: s.z, r: 125, t: 4 }; this.on('shot', s); } // eslint-disable-line no-param-reassign
      const far = Math.hypot(player.x - s.x, player.z - s.z);
      const safe = player.seen < 0.3 || far > 122;
      s.calm = safe ? (s.calm ?? 0) + dt : 0;
      if (!safe) { s.hit -= dt; if (s.hit <= 0) { s.hit = 8; this.on('near', s); } }
      if ((s.calm > 3.5 && s.t > 8) || s.t > 40) { this.shots = null; this.on('safe'); }
    }
  }

  /** The motor boat on its way. It turns from the beach, and hits whatever swims close under the surface. */
  pass(dt, time, player) {
    const { trip: b, land, boat } = this;
    b.t += dt;
    if (land.height(b.x + Math.sin(b.a) * 14, b.z + Math.cos(b.a) * 14) > -1.1) b.a = turnTo(b.a, Math.PI / 2, 0.7 * dt);
    b.x += Math.sin(b.a) * 8.5 * dt;
    b.z += Math.cos(b.a) * 8.5 * dt;
    const sea = seaHeight(b.x, b.z, -land.height(b.x, b.z));
    boat.visible = true;
    boat.position.set(b.x, sea + 0.05, b.z);
    boat.rotation.set(-0.07 + Math.sin(time * 2.1) * 0.02, b.a, Math.sin(time * 1.3) * 0.03, 'YXZ');
    const d = Math.hypot(b.x - player.x, b.z - player.z);
    b.sound -= dt;
    if (b.sound <= 0) { b.sound = 0.12; this.on('motor', d); this.on('wake', { x: b.x - Math.sin(b.a) * 2.6, z: b.z - Math.cos(b.a) * 2.6 }); }
    if (player.alive && d < 1.9 && player.y > sea - 0.85 && player.y < sea + 0.9) this.on('ram');
    if (b.t > 24) { this.trip = null; boat.visible = false; }
  }

  /** An oil slick on the water near the player, from the third day on. */
  spill(player) {
    const s = this.land.find(this.rnd, player.x, player.z, 14, 40, (h) => h < -0.4, 40);
    if (!s) return;
    this.slick = { x: s.x, z: s.z, r: 9 };
    U.uSpill.value.set(s.x, s.z, 9, 1);
  }

  oiled(player) { const s = this.slick; return Boolean(s && player.swims && smooth(s.r, s.r * 0.7, Math.hypot(player.x - s.x, player.z - s.z)) > 0.2); }

  close() { U.uSpill.value.w = 0; this.group.removeFromParent(); this.casters.removeFromParent(); [this.group, this.casters].forEach((g) => g.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); })); }
}
