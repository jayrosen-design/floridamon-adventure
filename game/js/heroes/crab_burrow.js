// The burrow of a fiddler crab: a narrow hole that runs down steeply and ends in a small room. Whoever is inside sees it from the side, as if somebody had cut the ground open.
import * as THREE from 'three';
import { surface } from '../light.js';
import { clamp, damp, lerp, smooth } from '../util.js';

export const DEEP = 0.40; // m along the hole when all sand is out: then its floor lies about a foot down
export const FALLEN = 0.25; // m that are open in the morning, after a tide has washed sand in
const STEP = 0.02; // m between two points of its shape
const POINTS = 22;
export const WIDE = 0.018; // m from its middle to its wall
const FOV = 46;
const TALL = [0.155, 0.215]; // m of ground, up and down from the middle of the picture: near the crab, and with the sea above a closed door
const SIDE = 1.4; // m to each side that the cut goes on
const BACK = 0.014; // m that the cut lies behind the crab

/** How steep it is, s metres in: nearly upright at first, nearly level at its end. */
const steep = (s) => lerp(1.25, 0.16, smooth(0.14, 0.38, s));

export class Den {
  /** x, z: where the door is. turn: which way it leads. r: half the width of the door. */
  constructor(land, { x, z, turn, r = 0.013 }, long = FALLEN) {
    Object.assign(this, { land, x, z, turn, r, long, plug: 0, shape: [[0, 0]] });
    for (let i = 1; i < POINTS; i += 1) { const [a, d] = this.shape[i - 1]; const t = steep((i - 0.5) * STEP); this.shape.push([a + Math.cos(t) * STEP, d + Math.sin(t) * STEP]); }
    this.view = Math.atan2(Math.cos(turn), -Math.sin(turn)); // seen from the side, the way in always leads to the right
  }

  /** The height of the ground at its door, which lies lower when the tide is high. */
  get h() { return this.land.height(this.x, this.z); }

  /** [how far along, how far down] at s metres in. */
  spot(s) { const k = clamp(s / STEP, 0, POINTS - 1.001); const i = Math.floor(k); const [a, b] = [this.shape[i], this.shape[i + 1]]; return [lerp(a[0], b[0], k - i), lerp(a[1], b[1], k - i)]; }

  /** Where that is in the world. side: metres towards the eye. */
  at(s, side = 0) {
    const [a] = this.spot(Math.max(s, 0));
    const out = Math.min(s, 0);
    const [c, n] = [Math.sin(this.turn), Math.cos(this.turn)];
    return { x: this.x + c * (a + out) - n * side, z: this.z + n * (a + out) + c * side };
  }

  steep(s) { return steep(s); }
}

const VERTEX = /* glsl */`
  attribute vec2 cut; // metres along from the door, and up
  varying vec2 vCut;
  void main() { vCut = cut; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const FRAGMENT = /* glsl */`
  uniform vec4 uPath[HALF]; // two points of its shape in each
  uniform vec4 uDen; // how far it is dug, how far the plug closes it, how high the tide stands above the door, daylight
  uniform vec4 uNext[4]; // holes of neighbors: how far along, which way they lead, how long they are, and whether they are closed
  uniform vec2 uMe; // where the crab is
  varying vec2 vCut;
  vec2 point(int i) { vec4 p = uPath[i / 2]; return i % 2 == 0 ? p.xy : p.zw; }
  /** How far a spot is from the middle of a hole, and how far in. */
  vec2 hole(vec2 q, float dug) {
    vec2 best = vec2(9.0, 0.0);
    for (int i = 0; i < POINTS - 1; i += 1) {
      float s = float(i) * STEP;
      if (s > dug) break;
      vec2 a = point(i), b = point(i + 1) - a;
      float k = clamp(dot(q - a, b) / dot(b, b), 0.0, min(1.0, (dug - s) / STEP));
      float d = distance(q, a + b * k);
      if (d < best.x) best = vec2(d, s + k * STEP);
    }
    return best;
  }
  void main() {
    #ifdef CAST
    gl_FragColor = vec4(1.0);
    #else
    vec2 q = vCut;
    float broad = texture(uNoise, q * 1.9).g - 0.5, mid = texture(uNoise, q * 9.0 + 0.3).g - 0.5;
    vec4 grain = texture(uFine, q * 9.0), finer = texture(uFine, q * 31.0);
    float deep = -q.y + mid * 0.022 + broad * 0.05;
    vec2 mine = hole(q, uDen.x);
    float room = smoothstep(0.075, 0.03, uDen.x - mine.y);
    float r = WIDE * (1.0 + 0.10 * sin(mine.y * 70.0) + 0.45 * room) + (grain.b - 0.5) * 0.0022;
    vec2 other = vec2(9.0, 0.0);
    float shut = 0.0;
    for (int i = 0; i < 4; i += 1) { vec2 o = hole(vec2((q.x - uNext[i].x) * uNext[i].y, q.y), uNext[i].z); if (o.x < other.x) { other = o; shut = uNext[i].w; } }
    // pale sand on top, brown mud with roots, and further down black mud, where no air gets in. Along every hole the air has turned it brown again
    vec3 c = mix(vec3(0.215, 0.185, 0.135), vec3(0.100, 0.082, 0.056), smoothstep(0.006, 0.030, deep));
    float air = max(smoothstep(0.045, 0.004, mine.x - r), smoothstep(0.04, 0.004, other.x - WIDE * 0.8));
    c = mix(c, vec3(0.036, 0.036, 0.034), smoothstep(0.07, 0.17, deep) * (1.0 - air * 0.9));
    c = mix(c, vec3(0.150, 0.098, 0.050), air * 0.55 * smoothstep(0.02, 0.06, deep));
    float root = abs(texture(uNoise, vec2(q.x * 3.1 + mid * 0.12, q.y * 0.8 + 0.4)).r - 0.5);
    c = mix(c, vec3(0.215, 0.165, 0.095), smoothstep(0.012, 0.004, root) * smoothstep(0.22, 0.03, deep) * 0.75);
    c *= 0.55 + 0.75 * grain.b * (0.6 + 0.6 * finer.b);
    c = mix(c, vec3(0.45, 0.43, 0.38), smoothstep(0.90, 0.97, finer.a) * 0.35);
    float glow = exp(-dot(q - uMe, q - uMe) / 0.016);
    vec3 sky = uUp * 0.55 + uSunCol * 0.05;
    vec3 light = vec3(0.30, 0.28, 0.26) + vec3(1.05, 0.90, 0.72) * glow + sky * exp(-max(deep, 0.0) * 26.0) * uDen.w;
    // inside: a round wall behind the crab, damp and shining
    vec2 at = mine;
    float wide = r, closed = uDen.y;
    if (other.x < WIDE * 0.8 && mine.x > r) { at = other; wide = WIDE * 0.8; closed = shut; }
    if (at.x < wide) {
      float k = at.x / wide;
      float bulge = sqrt(max(1.0 - k * k, 0.0));
      float day = exp(-at.y * 13.0) * (1.0 - closed);
      vec3 wall = vec3(0.128, 0.092, 0.056) * (0.6 + 0.8 * grain.b);
      light = vec3(0.17, 0.155, 0.14) + vec3(1.70, 1.42, 1.12) * glow * (0.45 + 0.55 * k) + sky * 2.0 * day;
      c = mix(wall, wall * 0.45, bulge * 0.7) + 0.05 * pow(grain.b, 6.0);
      // at its deepest point it always stays wet
      c = mix(c, vec3(0.030, 0.042, 0.040), smoothstep(0.0, 0.0012, POOL - q.y) * 0.7);
      light += vec3(0.80) * smoothstep(0.0022, 0.0, abs(q.y - POOL)) * glow;
      // the plug of damp sand in the door
      float plug = smoothstep(0.040, 0.034, at.y + (grain.b - 0.5) * 0.006) * closed;
      c = mix(c, vec3(0.205, 0.170, 0.115) * (0.5 + 0.8 * grain.b), plug);
      light = mix(light, vec3(0.45) + vec3(0.80, 0.70, 0.58) * glow + sky * exp(q.y * 26.0) * uDen.w, plug);
    }
    gl_FragColor = vec4(c * light, 1.0);
    #endif
  }`;

/** Below the ground the crab has the light of its hole, whatever sky or water is above. x: how much of it, y: the height of the ground. */
const cave = { value: new THREE.Vector4() };
export const coat = {
  uniforms: { uCave: cave },
  vertex: 'void coatShape(inout vec3 q, vec3 n, vec3 rest) {}',
  fragment: /* glsl */`
  uniform vec4 uCave;
  vec3 lamp = vec3(0.0);
  void coatSkin(inout vec3 c, inout vec3 n, vec3 p) { float k = uCave.x * step(p.y, uCave.y); lamp = c * k * (1.05 + 0.55 * n.y) * vec3(1.0, 0.93, 0.82); c *= 1.0 - k; }
  vec3 coatGlow(vec3 n, vec3 e) { return lamp; }`,
};

/** What is seen of a burrow from the side, and the eye that looks at it. */
export default class Inside {
  constructor({ camera, ground, water }, { group, casters }) {
    Object.assign(this, { camera, sea: water.mesh, hem: ground.mesh.geometry.attributes.position, den: null });
    group.addEventListener('removed', () => this.open(null));
    const deepest = new Den({ height: () => 0 }, { x: 0, z: 0, turn: 0 }).spot(DEEP)[1];
    this.values = { uPath: { value: Array.from({ length: POINTS / 2 }, () => new THREE.Vector4()) }, uDen: { value: new THREE.Vector4() }, uNext: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uMe: { value: new THREE.Vector2() } };
    const material = surface({ vertex: VERTEX, fragment: FRAGMENT, side: THREE.DoubleSide, defines: { POINTS, HALF: POINTS / 2, STEP: STEP.toFixed(3), WIDE: WIDE.toFixed(4), POOL: (-deepest - WIDE * 0.75).toFixed(4) }, uniforms: this.values });
    const add = (to, g, m) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; to.add(mesh); return mesh; };
    this.face = add(group, new THREE.BufferGeometry(), material);
    const lid = new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2); // keeps the sun out
    lid.setAttribute('cut', new THREE.BufferAttribute(new Float32Array(8), 2));
    this.lid = add(casters, lid, material.cast());
  }

  /** Opens the ground at a burrow, or closes it again (null). lift: how far the fine ground rises above the map. next: holes of neighbors as { x, z, plug }. */
  open(den, lift, next = []) {
    if (den && den !== this.den) this.cut(den, lift, next);
    if (Boolean(den) !== Boolean(this.den)) this.skirts(!den);
    this.new = den && den !== this.den;
    this.den = den;
    if (!den) { cave.value.x = 0; if (this.den) this.sea.visible = true; }
    this.face.visible = Boolean(den);
    this.lid.visible = Boolean(den);
  }

  /** The face of the cut: its upper edge follows the ground. */
  cut(den, lift, next) {
    const [position, cut, index] = [[], [], []];
    const n = 160;
    const base = den.h;
    for (let i = 0; i <= n; i += 1) {
      const u = SIDE * (2 * (i / n) - 1) * Math.abs(2 * (i / n) - 1) ** 0.6;
      const [x, z] = [den.x + Math.sin(den.turn) * u + Math.cos(den.turn) * BACK, den.z + Math.cos(den.turn) * u - Math.sin(den.turn) * BACK];
      const top = den.land.height(x, z) + lift(x, z) - base;
      [top, -1.2].forEach((v) => { position.push(x - den.x, v, z - den.z); cut.push(u, v); });
      if (i) { const a = i * 2; index.push(a - 2, a - 1, a, a, a - 1, a + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('cut', new THREE.Float32BufferAttribute(cut, 2));
    g.setIndex(index);
    this.face.geometry.dispose();
    this.face.geometry = g;
    this.values.uPath.value.forEach((v, i) => { const [a, b] = [den.shape[i * 2], den.shape[i * 2 + 1]]; v.set(a[0], -a[1], b[0], -b[1]); });
    // only holes that do not cross in the picture
    const [c, k] = [Math.sin(den.turn), Math.cos(den.turn)];
    this.next = [];
    next.forEach((m) => { const a = (m.x - den.x) * c + (m.z - den.z) * k; if (this.next.length < 4 && Math.abs(a) > 0.075 && this.next.every((o) => Math.abs(o.a - a) > 0.075)) this.next.push({ ...m, a }); });
  }

  /** Every square of land has a hem that hangs down and hides gaps. From below it would stand in the picture like a wall. */
  skirts(on) {
    const { hem } = this;
    this.hems ??= Array.from({ length: hem.count }, (_, i) => i).filter((i) => hem.getY(i) > 0);
    this.hems.forEach((i) => hem.setY(i, on ? 1 : 0));
    hem.needsUpdate = true;
  }

  /** Puts the eye beside the hole. s: how far in the crab is. */
  look(dt, s) {
    const { den, camera, values } = this;
    const { uDen, uMe, uNext } = values;
    const quick = this.new ? 1e4 : 1;
    this.new = false;
    const [a, d] = den.spot(s);
    const tall = camera.aspect < 0.8;
    this.wide = damp(this.wide ?? 0, smooth(0.6, 1, den.plug), 2.5 * quick, dt);
    const far = (lerp(...TALL, this.wide) * (tall ? 1.12 : 1)) / Math.tan((FOV * Math.PI) / 360);
    this.along = damp(this.along ?? a, clamp(a, 0.03, 0.2) + (tall ? 0 : 0.03), 5 * quick, dt);
    this.high = damp(this.high ?? 0, lerp(clamp(-d, -0.2, -0.075), tall ? -0.10 : -0.115, this.wide), 5 * quick, dt);
    const h = den.h;
    [this.face, this.lid].forEach((o) => o.position.set(den.x, h, den.z));
    this.lid.position.y = h - 0.003;
    this.sea.visible = h < -0.015; // lower than this hole it would be a line across the cut
    const [c, n] = [Math.sin(den.turn), Math.cos(den.turn)];
    const [x, z] = [den.x + c * this.along, den.z + n * this.along];
    camera.fov = FOV;
    camera.position.set(x - n * far, h + this.high, z + c * far);
    camera.lookAt(x, h + this.high, z);
    camera.near = far - 0.035; // whatever is between the eye and the cut is not there
    cave.value.set(smooth(0.01, 0.07, s), h - 0.006, 0, 0);
    uMe.value.set(a, -d);
    uDen.value.set(den.long, den.plug, -h, 1);
    uNext.value.forEach((v, i) => { const m = this.next[i]; if (m) v.set(m.a, 1, 0.21 + 0.03 * i, m.plug ?? 0); else v.set(9, 1, 0, 1); });
    return den.view;
  }
}
