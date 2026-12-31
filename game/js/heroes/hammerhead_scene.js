// What a great hammerhead feels, smells and has to fear: rings in the sand over a hidden ray, the thread of a smell, a boat with its line, and the hook with a dead fish on it.
import * as THREE from 'three';
import { surface } from '../light.js';
import { Build, at, solid } from '../props.js';
import { clamp, damp } from '../util.js';

const MOST = 6; // rings at one time
const HEAD = 1.55;

/** A flat patch that lies on the ground. Faint rings run outwards over it, and light up where the head points. */
const RING_VERTEX = /* glsl */`
  attribute vec4 spot; // x, z, how strong, seed
  varying vec2 vQ;
  varying vec3 vP;
  varying float vK, vSeed;
  void main() {
    vQ = position.xz; vK = spot.z; vSeed = spot.w;
    vec2 p = spot.xy + vQ * 1.25;
    vP = vec3(p.x, landAt(p) + 0.03, p.y);
    gl_Position = seenAt(vP);
  }`;
const RING = /* glsl */`
  uniform vec4 uHead; // x, z, and which way it points
  varying vec2 vQ;
  varying vec3 vP;
  varying float vK, vSeed;
  void main() {
    float r = length(vQ);
    vec4 grain = texture(uNoise, vP.xz * 1.3), rough = texture(uNoise, vP.xz * 0.35 + vSeed);
    float wave = 0.5 + 0.5 * sin((r + (rough.g - 0.5) * 0.12) * 24.0 - uTime * 3.6 + vSeed * 9.0);
    float a = pow(wave, 5.0) * smoothstep(1.0, 0.25, r) + 0.35 * exp(-r * r * 9.0);
    vec2 way = normalize(vP.xz - uHead.xy + 0.0001);
    float sweep = smoothstep(0.80, 0.99, way.x * uHead.z + way.y * uHead.w);
    a *= vK * (0.30 + 0.70 * sweep) * (0.45 + 0.9 * grain.g) * (0.30 + 0.70 * uDay) * smoothstep(17.0, 6.0, distance(vP, cameraPosition));
    gl_FragColor = vec4(vec3(0.42, 0.66, 0.86) * a * 0.62, 0.0);
  }`;

/** A smell: a thin, wavy band in the water from the head towards where it comes from. It rises a little on the way, so that it can be seen past the body from behind. */
const THREAD_VERTEX = /* glsl */`
  uniform vec3 uFrom, uTo;
  varying vec2 vQ;
  void main() {
    vQ = vec2(position.x, position.z * 0.5 + 0.5); // across, along
    vec3 way = uTo - uFrom;
    vec3 side = normalize(vec3(way.z, 0.0, -way.x) + 0.0001);
    float far = vQ.y * length(way), t = uTime * 0.7;
    vec3 p = uFrom + way * vQ.y + side * (sin(far * 0.42 + t * 0.7) * 0.34 + sin(far * 1.3 - t) * 0.06) * smoothstep(0.0, 0.25, vQ.y);
    p.y += sin(far * 0.9 + t * 1.2) * 0.08 * smoothstep(0.0, 0.25, vQ.y) + 1.7 * vQ.y;
    vec3 eye = normalize(p - cameraPosition);
    p += normalize(cross(eye, normalize(way + 0.0001))) * vQ.x * (0.05 + 0.12 * vQ.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const THREAD = /* glsl */`
  uniform vec3 uTone;
  uniform float uStrong;
  varying vec2 vQ;
  void main() {
    float wisp = texture(uNoise, vec2(vQ.y * 1.1 + uTime * 0.05, vQ.x * 0.10 + 0.3)).g;
    float a = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.12, vQ.y) * smoothstep(1.0, 0.55, vQ.y) * smoothstep(0.30, 0.70, wisp);
    a *= uStrong;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uTone * (uUp * 1.2 + uSunCol * uSun.y * 0.12 + 0.05), a);
  }`;

function flat(x, z, Type = THREE.BufferGeometry) { const q = new THREE.PlaneGeometry(2, 2, x, z).rotateX(-Math.PI / 2); const g = new Type(); g.setIndex(q.index); g.setAttribute('position', q.attributes.position); return g; }

const LIGHT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }; // only adds light

/** A dead fish that hangs by its back on a round hook. */
function bait() {
  const b = new Build();
  const silver = [0.62, 0.66, 0.66];
  b.add(new THREE.SphereGeometry(1, 14, 10), silver, new THREE.Matrix4().makeScale(0.035, 0.065, 0.17));
  b.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, 1.3), [0.20, 0.27, 0.30], new THREE.Matrix4().makeScale(0.037, 0.068, 0.172));
  [0.5, -0.5].forEach((s) => b.box(0, s * 0.055, -0.21, 0.008, 0.10, 0.05, [0.42, 0.45, 0.44]));
  b.add(new THREE.TorusGeometry(0.05, 0.006, 6, 18, 4.9), [0.30, 0.30, 0.32], at(0, 0.10, 0.05, 0, Math.PI / 2, 0.6));
  b.rod([0, 0.14, 0.05], [0, 0.34, 0.05], 0.005, [0.30, 0.30, 0.32]);
  return b.done();
}

function line() { const b = new Build(); b.rod([0, 0, 0], [0, 0, 1], 0.008, [0.55, 0.62, 0.60]); return b.done(); }

function build(game) {
  const { people } = game.g; // it is taken down with everything else of this day
  const put = (geometry, material, order) => { const m = new THREE.Mesh(geometry, material); m.frustumCulled = false; m.visible = false; m.renderOrder = order; people.group.add(m); return m; };
  const rings = flat(12, 12, THREE.InstancedBufferGeometry);
  const spot = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  rings.setAttribute('spot', spot);
  return {
    spot,
    strong: 0,
    rings: put(rings, surface({ vertex: RING_VERTEX, fragment: RING, uniforms: { uHead: { value: new THREE.Vector4() } }, extra: LIGHT }), 2),
    thread: put(flat(1, 40), surface({ vertex: THREAD_VERTEX, fragment: THREAD, side: THREE.DoubleSide, uniforms: { uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3(0, 0, 1) }, uTone: { value: new THREE.Vector3() }, uStrong: { value: 0 } }, extra: { transparent: true, depthWrite: false } }), 5),
    boat: solid(people.boat.mesh.geometry, people),
    bait: solid(bait(), people),
    line: solid(line(), people),
  };
}

function rings(s, p) {
  const list = p.life.all.filter((c) => c.felt > 0.03 && c.y - c.h < 0.55).sort((a, b) => b.felt - a.felt).slice(0, MOST);
  list.forEach((c, i) => s.spot.array.set([c.x, c.z, Math.min(1, c.felt * 1.4), c.seed % 1], i * 4));
  s.spot.needsUpdate = true; // eslint-disable-line no-param-reassign
  s.rings.geometry.instanceCount = list.length;
  s.rings.visible = list.length > 0;
  const way = p.yaw + (p.clip === 'search' ? 0.45 * Math.sin(p.phase * Math.PI * 2) : 0); // the head swings while it searches
  s.rings.material.uniforms.uHead.value.set(p.x + Math.sin(p.yaw) * HEAD * p.size, p.z + Math.cos(p.yaw) * HEAD * p.size, Math.sin(way), Math.cos(way));
}

function thread(s, p, dt) {
  const { scent } = p;
  s.strong = damp(s.strong, scent && !p.hook && p.state === 'free' ? clamp(0.22 + scent.k * 0.5, 0, 0.6) : 0, 1.5, dt); // eslint-disable-line no-param-reassign
  s.thread.visible = s.strong > 0.02;
  if (!s.thread.visible) return;
  const { uFrom, uTo, uTone, uStrong } = s.thread.material.uniforms;
  uStrong.value = s.strong;
  uFrom.value.set(p.x + Math.sin(p.yaw) * HEAD * p.size, p.y, p.z + Math.cos(p.yaw) * HEAD * p.size);
  if (!scent) return;
  const [dx, dz] = [scent.x - uFrom.value.x, scent.z - uFrom.value.z];
  const d = Math.hypot(dx, dz) || 1;
  const k = Math.min(d, 10) / d;
  const to = [uFrom.value.x + dx * k, uFrom.value.y + clamp(scent.y - p.y, -2, 2) * k, uFrom.value.z + dz * k];
  if (s.strong < 0.05) uTo.value.set(...to); else uTo.value.lerp(new THREE.Vector3(...to), 1 - Math.exp(-dt * 2.5));
  uTone.value.set(...(scent.bait ? [0.86, 0.50, 0.36] : [0.66, 0.74, 0.46]));
}

/** Nothing of it stays in the picture when the shark is no longer led. */
export function hide(p) {
  if (!p.scene) return;
  const { boat, line: cord, bait: fish, rings: circles, thread: smell } = p.scene;
  [boat, cord, fish].forEach((o) => o.show(false));
  circles.visible = false;
  smell.visible = false;
}

export default function draw(dt, p, game) {
  const s = p.scene ??= build(game);
  rings(s, p);
  thread(s, p, dt);
  const b = p.bait;
  [s.boat, s.line].forEach((o) => o.show(Boolean(b)));
  s.bait.show(Boolean(b) && !p.hook);
  if (!b) return;
  const { time } = p.life;
  const sea = p.life.sea(b.boat.x, b.boat.z);
  s.boat.mesh.position.set(b.boat.x + Math.sin(b.boat.yaw) * 1.6, sea + 0.05, b.boat.z + Math.cos(b.boat.yaw) * 1.6);
  s.boat.mesh.rotation.set(Math.sin(time * 0.9) * 0.02, b.boat.yaw, Math.sin(time * 1.1) * 0.04, 'YXZ');
  const from = p.hook ? new THREE.Vector3(p.x + Math.sin(p.yaw) * 1.45 * p.size, p.y - 0.12, p.z + Math.cos(p.yaw) * 1.45 * p.size) : new THREE.Vector3(b.x, b.y + 0.33, b.z);
  const to = new THREE.Vector3(b.boat.x, sea + 0.6, b.boat.z);
  if (!p.hook) { s.bait.mesh.position.set(b.x, b.y, b.z); s.bait.mesh.rotation.set(0.25, b.seed + Math.sin(b.t * 0.4) * 0.8, Math.sin(b.t * 0.9) * 0.12); }
  s.line.mesh.position.copy(from);
  s.line.mesh.scale.set(1, 1, from.distanceTo(to));
  s.line.mesh.lookAt(to);
}
