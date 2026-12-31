// The burrow of the gopher tortoise: a tunnel that runs down into the sand. Whoever is inside sees it from the side, as if somebody had cut the ground open.
import * as THREE from 'three';
import { surface, U } from '../light.js';
import { clamp, damp, lerp, random, smooth, TAU } from '../util.js';
import { CHUNK, HALF } from '../land.js';

export const LONG = 4.6; // m: an average burrow is 15 feet long
const DEEP = 2; // m: and 6.5 feet deep, less where the ground is low, because below lies water
const FALL = 0.5; // m down for every metre along
const [WIDE, HIGH] = [0.21, 0.28]; // half its width, and its height: a little roomier than a real one, so that the guests can be seen
const CUT = 0.1; // m from its middle to where the ground is cut open
const FAR = 15; // m to each side that the cut goes on
const FOV = 46;

/** The opened ground. part: 0 the cut, 1 the wall of the tunnel, 2 a small guest, 3 an egg; how deep it lies, how far round the wall, or how light it is; how far down the tunnel it is. */
const VERTEX = /* glsl */`
  attribute vec3 part;
  varying vec3 vP, vN, vPart;
  void main() {
    vPart = part; vN = normal; vP = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
  }`;
const FRAGMENT = /* glsl */`
  uniform vec3 uSoil, uSand;
  uniform vec4 uMe; // where the eye rests, and how wide the light round it is
  varying vec3 vP, vN, vPart;
  void main() {
  #ifdef CAST
    gl_FragColor = vec4(1.0);
  #else
    vec3 n = normalize(gl_FrontFacing ? vN : -vN);
    if (vPart.x > 2.5) { gl_FragColor = vec4(veil(shade(vec3(0.72, 0.68, 0.60), n, vP, 0.6, 0.2, 1.0, 0.0, shadowAt(vP, n) * cloudShade(vP.xz)), vP), 1.0); return; }
    vec2 q = vec2(vPart.z, vPart.x > 0.5 ? vPart.y : vP.y);
    float broad = texture(uNoise, q * 0.21).g - 0.5, mid = texture(uNoise, q * 0.9 + 0.3).g - 0.5, fine = texture(uNoise, q * 5.3).g - 0.5;
    float deep = vPart.x > 0.5 ? 0.9 : vPart.y + broad * 0.22 + mid * 0.08;
    vec3 c = mix(uSoil * 0.42, uSoil, smoothstep(0.03, 0.16, deep)); // litter and roots stain the top
    c = mix(c, uSand, smoothstep(0.35, 1.05, deep + mid * 0.5));
    c *= 1.0 + 0.55 * fine + 0.35 * mid;
    float root = abs(texture(uNoise, vec2(q.x * 0.62 + mid * 0.05, q.y * 0.09 + 0.4)).r - 0.5);
    if (vPart.x < 0.5) c = mix(c, vec3(0.085, 0.052, 0.030), smoothstep(0.011, 0.003, root) * smoothstep(1.25, 0.10, vPart.y) * 0.8);
    float day = exp(-max(vPart.z, 0.0) * 1.15); // daylight from the mouth
    float near = exp(-pow(distance(vP, uMe.xyz) / uMe.w, 2.0));
    vec3 light = vec3(0.075, 0.068, 0.062) + vec3(0.62, 0.54, 0.44) * near;
    if (vPart.x < 0.5) light = light * 0.33 + (uUp * 0.55 + uSunCol * 0.04) * exp(-max(vPart.y, 0.0) * 1.7);
    else light = light * (0.42 + 0.58 * clamp(n.y * 0.5 + 0.5, 0.0, 1.0)) + (uUp * 1.1 + uSunCol * 0.10) * day;
    if (vPart.x > 1.5) c = mix(vec3(0.20, 0.115, 0.055), vec3(0.012, 0.011, 0.012), vPart.y) + (vPart.y > 0.5 ? 0.10 * pow(max(n.y, 0.0), 12.0) : 0.0);
    gl_FragColor = vec4(c * light, 1.0);
  #endif
  }`;

/** Sand of each place: near the top and further down. */
const SOIL = { scrub: [[0.52, 0.49, 0.44], [0.50, 0.34, 0.16]], pineland: [[0.34, 0.29, 0.22], [0.50, 0.35, 0.19]], canaveral: [[0.56, 0.49, 0.37], [0.58, 0.47, 0.31]] };

export class Burrow {
  /** x, z, turn: where the mouth is and where it looks to. plant: the heap of sand, one of the plants of the land. long: how far it is dug. */
  constructor(land, { x, z, turn, key, plant }, long = LONG) {
    Object.assign(this, { land, x, z, turn, key, plant, long, h: land.height(x, z) });
    this.deep = clamp(this.h - 0.2, 0.5, DEEP);
    [this.dx, this.dz] = [-Math.sin(turn), -Math.cos(turn)]; // the way in
    this.in = Math.atan2(this.dx, this.dz);
    this.view = Math.atan2(this.dz, -this.dx); // seen from the side, the way in always leads to the right
  }

  get heaped() { return this.plant.s; }

  /** A spot of the tunnel: s metres in, and side metres towards the eye. */
  at(s, side = 0) { return { x: this.x + this.dx * s - this.dz * side, z: this.z + this.dz * s + this.dx * side }; }

  ground(s, side = 0) { const { x, z } = this.at(s, side); return this.land.height(x, z); }

  /** The height of its floor: down at first, then flat, and always with enough sand on top. */
  floor(s) {
    if (s <= 0) return this.h;
    const way = FALL * s;
    const k = clamp(0.5 + (this.deep - way) / 0.7);
    return Math.min(this.h - lerp(this.deep, way, k) + 0.35 * k * (1 - k), this.ground(s) - smooth(0.2, 1.1, s) * (HIGH + 0.28));
  }

  /** How it leans there, for a body that walks in. */
  slope(s) { return (this.floor(s + 0.12) - this.floor(s - 0.12)) / 0.24; }

  /** From a place in the world: how far in it is, and how far to the side. */
  from({ x, z }) { const [a, b] = [x - this.x, z - this.z]; return [a * this.dx + b * this.dz, b * this.dx - a * this.dz]; }

  /** How far the dug sand in front of it rises above the ground at a spot; the same shape as in tools/sculpt/sand.py. The heap is level, the ground is not. */
  heap(p) {
    const [s, side] = this.from(p).map((v) => v / Math.max(this.heaped, 0.05));
    const [x, z] = [side, -s];
    if (Math.abs(x) > 1.4 || z < 0 || z > 1.6) return 0;
    const lane = Math.exp(-((x / 0.17) ** 2)) * smooth(0, 0.1, z) * smooth(1.35, 0.5, z);
    const sand = this.heaped * (0.10 * Math.exp(-(((Math.abs(x) - 0.36) / 0.16) ** 2 + ((z - 0.22) / 0.34) ** 2)) + 0.035 * Math.exp(-((x / 0.75) ** 4 + ((z - 0.5) / 0.8) ** 4)) + 0.17 * Math.exp(-((x / 0.62) ** 2 + ((z - 0.78) / 0.42) ** 2)) * (1 - 0.45 * lane));
    return Math.max(0, this.plant.y + sand - this.land.height(p.x, p.z));
  }

  /** How wide and how high it is at a spot. The end is a small room, just big enough to turn round in. */
  room(s) {
    const left = this.long - s;
    const end = smooth(0.95, 0.4, left);
    const round = Math.sqrt(clamp(1 - (1 - clamp(left / 0.3)) ** 2));
    const rough = 1 + 0.05 * Math.sin(s * 7.3 + this.x) + 0.035 * Math.sin(s * 17 + this.z);
    return [lerp(WIDE, 0.30, end) * rough * round, lerp(HIGH, 0.33, end) * rough * round];
  }
}

/** The burrows round a spot, nearest first, as { x, z, turn, plant, key, d }. */
export function burrows({ land, flora }, x, z, far) {
  const out = [];
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  for (let j = cell(z - far); j <= cell(z + far); j += 1) {
    for (let i = cell(x - far); i <= cell(x + far); i += 1) {
      const c = land.chunkAt(i, j);
      if (c) land.chunks[c.index].forEach((p) => { if (flora.kinds[p.kind].id !== 'gopher_burrow') return; const at = { x: p.x * c.fx + c.ox, z: p.z * c.fz + c.oz }; const d = Math.hypot(at.x - x, at.z - z); if (d < far) out.push({ ...at, turn: p.turn, plant: p, key: `${at.x.toFixed(1)},${at.z.toFixed(1)}`, d }); });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

// ---- the opened ground ----
/** Collects triangles. */
class Body {
  constructor() { Object.assign(this, { position: [], normal: [], part: [], index: [] }); }

  point(p, n, part) { this.position.push(...p); this.normal.push(...n); this.part.push(...part); return this.position.length / 3 - 1; }

  /** Rows of points, joined to a sheet. */
  sheet(rows) { for (let i = 1; i < rows.length; i += 1) for (let j = 1; j < rows[i].length; j += 1) { const [a, b, c, d] = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]]; this.index.push(a, b, c, a, c, d); } }

  /** A small egg-shaped thing: m carries it to its place. */
  ball(m, part, [across, down] = [7, 5]) {
    const v = new THREE.Vector3();
    const turned = new THREE.Matrix3().getNormalMatrix(m);
    this.sheet(Array.from({ length: across + 1 }, (_, i) => Array.from({ length: down + 1 }, (__, j) => {
      const [a, b] = [(i / across) * TAU, (j / down) * Math.PI];
      v.set(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b));
      const n = v.clone().applyMatrix3(turned).normalize();
      return this.point(v.clone().applyMatrix4(m).toArray(), n.toArray(), part);
    })).reverse()); // reversed, so that the front of each face looks out
  }

  /** A thin leg or feeler from a to b. */
  hair(a, b, wide, part) {
    const n = [0, 1, 0];
    const [i, j, k] = [this.point(a, n, part), this.point([a[0], a[1] - wide, a[2]], n, part), this.point(b, n, part)];
    this.index.push(i, j, k);
  }

  done(g = new THREE.BufferGeometry()) {
    ['position', 'normal', 'part'].forEach((k) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this[k]), 3)));
    g.setIndex(this.index);
    return g;
  }
}

/** The cut through the ground and the far wall of the tunnel. */
function section(b) {
  const body = new Body();
  const spot = (s, side, y) => { const { x, z } = b.at(s, side); return [x - b.x, y, z - b.z]; };
  const steps = Math.ceil(b.long / 0.06);
  const inside = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * b.long);
  const coarse = [0.08, 0.25, 0.5, 0.9, 1.5, 2.4, 3.8, 6, 9.5, FAR];
  const face = [-b.dz, 0, b.dx];
  const [above, below, wall] = [[], [], []];
  [...coarse.map((v) => -v).reverse(), ...inside, b.long + 0.001, ...coarse.map((v) => b.long + v)].forEach((s) => {
    const open = s >= 0 && s <= b.long;
    const top = Math.max(b.ground(s, CUT), s > 0 ? b.plant.y + b.heaped * 0.225 * Math.exp(-(((s - 0.14) / 0.44) ** 2)) : -9);
    const floor = open ? b.floor(s) : s < 0 ? top - 0.02 : b.floor(b.long); // eslint-disable-line no-nested-ternary
    const [wide, high] = open ? b.room(s).map((v) => Math.max(v, CUT * 1.05)) : [0, 0]; // the last bit is closed by the lid below
    const share = open ? Math.sqrt(1 - (CUT / wide) ** 2) : 0;
    const roof = Math.min(floor + high * share, Math.max(top - 0.015, floor));
    const column = (list, from, to, n, bend) => list.push(Array.from({ length: n + 1 }, (_, i) => { const y = lerp(from, to, (i / n) ** bend); return body.point(spot(s, CUT, y), face, [0, top - y, s]); }));
    column(above, top, roof, 6, 1);
    column(below, floor, floor - 9, 6, 2.4);
    if (!open) return;
    const tall = Math.min(high, (top - 0.015 - floor) / Math.max(share, 0.3)); // near the mouth there is only a thin roof
    const last = Math.PI - Math.acos(CUT / wide);
    const row = [CUT, (CUT - wide) / 2, -wide].map((w) => body.point(spot(s, w, floor), [0, 1, 0], [1, CUT - w, s]));
    for (let i = 0; i <= 9; i += 1) {
      const a = (i / 9) * last;
      const n = [Math.cos(a), -Math.sin(a)]; // away from the wall: towards the eye, and down
      row.push(body.point(spot(s, -wide * Math.cos(a), floor + Math.max(tall, 0) * Math.sin(a)), [-b.dz * n[0], n[1], b.dx * n[0]], [1, CUT + wide + a * high, s]));
    }
    wall.push(row);
  });
  [above, below, wall].forEach((rows) => body.sheet(rows));
  const end = wall.at(-1);
  for (let i = 2; i < end.length; i += 1) body.index.push(end[0], end[i - 1], end[i]);
  return body;
}

const [CRICKETS, BEETLES] = [16, 5];
/** Gopher crickets that hang from the ceiling, and small black beetles on the floor. */
function lodgers(body, b) {
  const rnd = random(77);
  const m = new THREE.Matrix4();
  const place = (s, side, y, turn, roll) => m.makeRotationFromEuler(new THREE.Euler(roll, turn, 0, 'YXZ')).setPosition(...(({ x, z }) => [x - b.x, y, z - b.z])(b.at(s, side)));
  for (let i = 0; i < CRICKETS; i += 1) {
    const s = 1.1 + ((i + rnd()) / CRICKETS) * (b.long - 1.5);
    const [wide, high] = b.room(s);
    const a = rnd.range(0.9, 1.75); // on the upper part of the wall
    const [side, y] = [-wide * Math.cos(a) * 0.96, b.floor(s) + high * Math.sin(a) - 0.008];
    place(s, side, y, rnd() * TAU, 0);
    const at = m.clone();
    const local = (x, h, z) => new THREE.Vector3(x, h, z).applyMatrix4(at).toArray();
    body.ball(m.multiply(new THREE.Matrix4().makeScale(0.0045, 0.0055, 0.011)), [2, 0, s]);
    [-1, 1].forEach((k) => {
      body.hair(local(k * 0.003, 0, -0.004), local(k * 0.012, -0.011, -0.013), 0.003, [2, 0, s]); // the long hind legs, bent
      body.hair(local(k * 0.012, -0.011, -0.013), local(k * 0.014, 0.006, -0.024), 0.0018, [2, 0, s]);
      body.hair(local(k * 0.003, 0, 0.003), local(k * 0.012, 0.006, 0.010), 0.0016, [2, 0, s]);
      body.hair(local(k * 0.002, 0, 0.010), local(k * 0.014, -0.006, 0.040), 0.0011, [2, 0, s]); // feelers
    });
  }
  for (let i = 0; i < BEETLES; i += 1) {
    const s = b.long - 0.25 - rnd() * 0.9;
    place(s, rnd.range(-0.08, 0.07), b.floor(s) + 0.003, rnd() * TAU, 0);
    body.ball(m.multiply(new THREE.Matrix4().makeScale(0.0035, 0.0034, 0.0052)), [2, 1, s]);
  }
}

/** Eggs in the sand, round and white like table tennis balls. */
function clutch() {
  const body = new Body();
  const rnd = random(5);
  for (let i = 0; i < 9; i += 1) { const [a, r] = [i * 2.4, 0.019 * Math.sqrt(i) + 0.004]; body.ball(new THREE.Matrix4().makeScale(0.0205, 0.0205, 0.0205).setPosition(Math.cos(a) * r, rnd() * 0.006 + (i < 3 ? 0.012 : 0), Math.sin(a) * r), [3, 0, 0], [12, 9]); }
  return body;
}

/** Sand under the grass that keeps the sun out of the tunnel. */
function lid(b) {
  const g = new THREE.PlaneGeometry(28, 28, 14, 14).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setY(i, b.land.height(b.x + p.getX(i), b.z + p.getZ(i)) - 0.09);
  g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
  return g;
}

/** What is seen of a burrow from the side, the eye that looks at it, and the eggs in front of it. */
export default class Inside {
  constructor({ camera, ground }, { group, casters }, place) {
    Object.assign(this, { camera, hem: ground.mesh.geometry.attributes.position });
    group.addEventListener('removed', () => this.open(null)); // the day is over, and the next one may belong to another animal
    const [soil, under] = SOIL[place];
    this.me = { value: new THREE.Vector4(0, 0, 0, 1.5) };
    const material = surface({ vertex: VERTEX, fragment: FRAGMENT, side: THREE.DoubleSide, uniforms: { uSoil: { value: new THREE.Vector3(...soil) }, uSand: { value: new THREE.Vector3(...under) }, uMe: this.me } });
    const add = (to, g, m) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; to.add(mesh); return mesh; };
    this.ground = add(group, new THREE.BufferGeometry(), material);
    this.eggs = add(group, clutch().done(), material);
    this.lid = add(casters, new THREE.BufferGeometry(), material.cast());
    this.each = this.eggs.geometry.index.count / 9;
    Object.assign(this, { b: null, long: 0, wide: 0, s: 0 });
  }

  /** Opens the ground at a burrow, or closes it again (null). */
  open(b) {
    if (b && (b !== this.b || b.long !== this.long)) {
      const body = section(b);
      lodgers(body, b);
      this.ground.geometry.dispose();
      this.ground.geometry = body.done();
      if (b !== this.b) { this.lid.geometry.dispose(); this.lid.geometry = lid(b); }
      [this.ground, this.lid].forEach((o) => o.position.set(b.x, 0, b.z));
      this.long = b.long;
    }
    this.new = b && b !== this.b;
    if (Boolean(b) !== Boolean(this.b)) this.skirts(!b);
    if (!b && this.b) this.camera.near = 0.05;
    this.b = b;
    this.ground.visible = Boolean(b);
    this.lid.visible = Boolean(b);
  }

  /** Every square of land has a hem that hangs down and hides gaps. From below it would stand in the picture like a wall. */
  skirts(on) {
    const { hem } = this;
    this.hems ??= Array.from({ length: hem.count }, (_, i) => i).filter((i) => hem.getY(i) > 0);
    this.hems.forEach((i) => hem.setY(i, on ? 1 : 0));
    hem.needsUpdate = true;
  }

  /** How bright a body is down there, s metres in, against one in the open. */
  light(s, x, y, z) {
    const { me } = this;
    const near = Math.exp(-(((x - me.value.x) ** 2 + (y - me.value.y) ** 2 + (z - me.value.z) ** 2) / me.value.w ** 2));
    const up = U.uUp.value.y;
    return clamp((0.12 + 0.66 * near + up * 1.1 * Math.exp(-Math.max(s, 0) * 1.15)) / Math.max(up, 0.02), 0, 5);
  }

  /** Puts the eye beside the tunnel. s: where the tortoise is. wide: 0 close to it, 1 far enough to see everybody, and what goes on above. */
  look(dt, s, wide) {
    const { b, camera } = this;
    const quick = this.new ? 1e4 : 1;
    this.wide = damp(this.wide, wide, 1.4 * quick, dt);
    const half = Math.tan((FOV * Math.PI) / 360);
    const tall = camera.aspect < 0.8;
    const all = tall ? 1.6 : 2.3; // m to each side when everybody should be seen
    this.s = damp(this.s, lerp(s, Math.min(b.long - all + 0.1, s + all - 0.3), this.wide), 5 * quick, dt);
    const [y, top] = [b.floor(this.s), b.ground(this.s)];
    const [low, high] = [b.floor(b.long) - 0.25, b.h + 0.75];
    const far = Math.max(lerp(tall ? 0.5 : 0.8, all, this.wide) / (half * camera.aspect), lerp(0.5, (high - low) / 2, this.wide) / half);
    const mid = lerp(y + 0.22 - 0.16 * smooth(0, 0.9, top - y), (low + high) / 2, this.wide); // a little sky at the door, the tunnel in the middle further down
    const eye = b.at(this.s, CUT + far);
    const at = b.at(this.s);
    this.high = damp(this.high ?? mid, mid, 4 * quick, dt);
    this.new = false;
    camera.fov = FOV;
    camera.position.set(eye.x, this.high, eye.z);
    camera.lookAt(at.x, this.high, at.z);
    this.me.value.set(at.x, y + 0.12, at.z, lerp(1.05, 2.4, this.wide));
    camera.near = far - 0.15; // whatever is between the eye and the cut is not there: ground, grass, bushes
    return b.view;
  }

  /** nest: { x, y, z, eggs, shut: 0 open to 1 covered } or null. */
  lay(nest) {
    this.eggs.visible = Boolean(nest?.eggs) && nest.shut < 1;
    if (!this.eggs.visible) return;
    this.eggs.geometry.setDrawRange(0, nest.eggs * this.each);
    this.eggs.position.set(nest.x, nest.y - 0.055 * nest.shut, nest.z);
  }
}
