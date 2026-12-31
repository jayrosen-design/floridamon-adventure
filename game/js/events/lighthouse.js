// The St. Marks lighthouse with its keeper's house, the lookout beside it and the parking lot. Where the walls stand, how high they are and how the tower narrows comes from the laser survey (tools/survey/sites/marsh.py).
// The light is real: the Coast Guard's Light List (2025, no. 1527) gives one white flash every 2.5 seconds, and a rest from March 1 to May 1 and from August 15 to October 31, when most birds migrate.
import * as THREE from 'three';
import { COMMON, U } from '../light.js';
import { at, Build, paint, solid } from '../props.js';
import { HALF, CHUNK } from '../land.js';
import { smooth } from '../util.js';

const [TX, TZ] = [195, 179.7]; // the middle of the tower
const LAMP = 25; // 82 feet over the sea
const TURN = 0.227; // the house stands a little askew to the map
const [HX, HZ] = [181.3, 183.1]; // the middle of the house
const [LONG, WIDE, EAVES, RIDGE] = [19.6, 9.3, 6.35, 9.05];
const FLASH = 2.5; // seconds from one flash to the next
const [WHITE, BLACK, ROOF, STONE, GREEN, WOOD] = [[0.40, 0.40, 0.385], [0.022, 0.023, 0.025], [0.150, 0.040, 0.032], [0.34, 0.33, 0.30], [0.045, 0.115, 0.085], [0.23, 0.205, 0.17]];

const round = (points, sides = 48) => new THREE.LatheGeometry(points.map(([y, r]) => new THREE.Vector2(r, y)), sides);
const ring = (r, thick) => new THREE.TorusGeometry(r, thick, 5, 40).rotateX(Math.PI / 2);

/** The tower: a round foot of limestone, whitewashed brick that narrows to the top, a black gallery and the lantern. */
function tower(b) {
  const here = at(TX, 0, TZ);
  b.add(round([[0.6, 4.4], [3.75, 4.35], [3.95, 4.2], [4.0, 3.3]]), WHITE, here);
  b.add(round([[3.9, 3.42], [4.5, 3.34], [7.5, 3.02], [10.5, 2.73], [13.5, 2.45], [16.5, 2.13], [19.5, 1.84], [21.6, 1.66], [21.65, 1.88], [21.85, 1.94], [22.0, 1.88], [22.05, 1.68], [22.9, 1.72], [23.1, 2.0], [23.2, 2.25]]), WHITE, here);
  b.add(round([[23.2, 0], [23.2, 2.3], [23.38, 2.3], [23.38, 0]]), BLACK, here);
  b.add(round([[23.38, 1.22], [24.25, 1.22], [24.3, 1.3], [24.35, 1.12]], 10), BLACK, here);
  b.add(round([[24.3, 1.08], [25.75, 1.08]], 10), [0.16, 0.19, 0.20], here); // the panes
  b.add(round([[25.7, 1.12], [25.72, 1.36], [25.85, 1.32], [26.45, 0.42], [26.6, 0.16], [26.72, 0.2], [26.86, 0.17], [26.95, 0]], 10), BLACK, here);
  b.rod([TX, 26.9, TZ], [TX, 27.7, TZ], 0.018, BLACK);
  for (let i = 0; i < 10; i += 1) { const a = (i * Math.PI) / 5; b.rod([TX + Math.sin(a) * 1.1, 24.3, TZ + Math.cos(a) * 1.1], [TX + Math.sin(a) * 1.1, 25.75, TZ + Math.cos(a) * 1.1], 0.035, BLACK); }
  [23.85, 24.35].forEach((y) => b.add(ring(2.2, 0.022), BLACK, at(TX, y, TZ)));
  for (let i = 0; i < 16; i += 1) { const a = (i * Math.PI) / 8; b.rod([TX + Math.sin(a) * 2.2, 23.3, TZ + Math.cos(a) * 2.2], [TX + Math.sin(a) * 2.2, 24.36, TZ + Math.cos(a) * 2.2], 0.02, BLACK); }
  [[-2.35, 12.6], [0.9, 12.6], [-2.35, 18.6]].forEach(([a, y]) => { // windows with open shutters
    const r = 3.02 - ((y - 7.5) * 1.18) / 12;
    const m = new THREE.Matrix4().makeRotationY(a).setPosition(TX + Math.sin(a) * r, y, TZ + Math.cos(a) * r);
    const box = (x, w, h, d, colour, z = 0) => b.add(new THREE.BoxGeometry(w, h, d), colour, m.clone().multiply(at(x, 0, z)));
    box(0, 0.62, 1.05, 0.1, [0.05, 0.06, 0.07]); box(0, 0.05, 1.05, 0.13, WHITE); box(0, 0.62, 0.05, 0.13, WHITE); [-0.5, 0.5].forEach((x) => box(x, 0.32, 1.1, 0.06, WHITE, 0.04));
  });
}

/** The keeper's house: white walls, a red roof between two raised gables, two chimneys. */
function house(b, land) {
  const m = new THREE.Matrix4().makeRotationY(TURN).setPosition(HX, 0, HZ);
  const box = (x, y, z, w, h, d, colour, rx = 0) => b.add(new THREE.BoxGeometry(w, h, d), colour, m.clone().multiply(at(x, y, z, rx)));
  const foot = Math.min(...[-1, 1].flatMap((s) => [-1, 1].map((k) => land.height(HX + s * 9, HZ + k * 5)))) - 0.4;
  const [half, rise] = [WIDE / 2, RIDGE - EAVES];
  box(0, (foot + EAVES) / 2, 0, LONG, EAVES - foot, WIDE, WHITE);
  const slope = Math.atan2(rise, half + 0.35);
  const board = Math.hypot(rise, half + 0.35);
  [-1, 1].forEach((s) => box(0, (EAVES + RIDGE) / 2 + 0.06, s * (half + 0.35) / 2, LONG - 0.3, 0.12, board, ROOF, s * slope));
  box(0, RIDGE + 0.1, 0, LONG - 0.3, 0.1, 0.35, ROOF);
  const gable = new THREE.Shape([[-half - 0.12, foot], [half + 0.12, foot], [half + 0.12, EAVES + 0.45], [0, RIDGE + 0.5], [-half - 0.12, EAVES + 0.45]].map(([x, y]) => new THREE.Vector2(x, y)));
  [-1, 1].forEach((s) => b.add(new THREE.ExtrudeGeometry(gable, { depth: 0.4, bevelEnabled: false }), WHITE, m.clone().multiply(at(s * (LONG / 2) - 0.2, 0, 0, 0, Math.PI / 2))));
  [-4.3, 6.2].forEach((x) => { box(x, RIDGE + 0.3, 0, 0.62, 1.1, 0.62, [0.24, 0.11, 0.075]); box(x, RIDGE + 0.88, 0, 0.74, 0.1, 0.74, STONE); });
  [-1, 1].forEach((s) => [-7.4, -4, -0.4, 3.2, 6.8].forEach((x, i) => { // windows, and a door in the middle
    const door = i === 2;
    const [y, w, h] = door ? [foot + 1.95, 1.1, 2.3] : [4.1, 1.0, 1.55];
    box(x, y, s * half, w, h, 0.1, door ? GREEN : [0.05, 0.06, 0.07]);
    if (door) return;
    box(x, y, s * half, 0.06, h, 0.14, WHITE); box(x, y, s * half, w, 0.06, 0.14, WHITE); [-0.8, 0.8].forEach((k) => box(x + k, y, s * half, 0.46, h + 0.1, 0.13, GREEN)); box(x, y - h / 2 - 0.08, s * half, w + 0.2, 0.1, 0.24, STONE);
  }));
}

/** A lookout on posts, from where visitors see the marsh on one side and the pool on the other. */
function lookout(b, land) {
  const [x, z, w, d, floor, roof] = [152.5, 202.5, 6.4, 4.6, 5.2, 8.1];
  const y = land.height(x, z);
  [-1, 0, 1].forEach((i) => [-1, 1].forEach((k) => { const [px, pz] = [x + (i * w) / 2.1, z + (k * d) / 2.15]; b.box(px, (y + roof) / 2 - 0.2, pz, 0.16, roof - y + 0.4, 0.16, WOOD); }));
  b.box(x, floor, z, w, 0.12, d, WOOD);
  [0.55, 1.05].forEach((h) => { [-1, 1].forEach((k) => { b.box(x, floor + h, z + (k * d) / 2, w, 0.09, 0.06, WOOD); b.box(x + (k * w) / 2, floor + h, z, 0.06, 0.09, d, WOOD); }); });
  b.add(new THREE.ConeGeometry(1, 0.75, 4, 1).rotateY(Math.PI / 4), [0.12, 0.125, 0.12], new THREE.Matrix4().makeScale((w + 0.9) * 0.707, 1, (d + 0.9) * 0.707).setPosition(x, roof + 0.25, z));
  const n = 14; // the stairs
  for (let i = 0; i < n; i += 1) b.box(x - 0.5, y + 0.2 + ((floor - y - 0.2) * i) / n, z + d / 2 + 4.1 - i * 0.29, 1.3, 0.05, 0.3, WOOD);
  [-0.68, 0.68].forEach((k) => { b.rod([x - 0.5 + k, y, z + d / 2 + 4.2], [x - 0.5 + k, floor, z + d / 2], 0.07, WOOD); b.rod([x - 0.5 + k, y + 1, z + d / 2 + 4.2], [x - 0.5 + k, floor + 1, z + d / 2], 0.05, WOOD); });
}

/** What is left of the keepers' boathouse: a few stumps in the shallow bay. Until the road was built, a boat was the only way to town. */
function boathouse(b, land) {
  for (let i = 0; i < 8; i += 1) {
    const [x, z] = [251 + (i % 2) * 3.6 + (i % 3) * 0.1, 133.6 + Math.floor(i / 2) * 1.9];
    const y = land.height(x, z) - 0.3;
    const top = [0.42, 0.28, 0.36, 0.12, 0.40, 0.22, 0.05, 0.34][i];
    b.rod([x, y, z], [x + 0.05 * Math.sin(i * 2), top, z + 0.05 * Math.cos(i * 3)], 0.11, [0.13, 0.115, 0.095]);
  }
}

/** The parking lot, old asphalt laid on the ground. */
function lot(land) {
  const b = new Build();
  const y = (x, z) => land.height(x, z) + 0.05;
  const inside = (x, z) => z > 217 && z < 236 + (x < 172 ? 0 : 19) && x < 189 && x > 142 + Math.max(0, z - 232) * 1.7;
  for (let x = 142; x < 190; x += 2) {
    for (let z = 216; z < 256; z += 2) {
      if (inside(x + 1, z + 1)) {
        const p = [[x, z], [x, z + 2], [x + 2, z + 2], [x, z], [x + 2, z + 2], [x + 2, z]].flatMap(([a, c]) => [a, y(a, c), c]);
        const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array.from({ length: 18 }, (_, i) => (i % 3 === 1 ? 1 : 0))), 3));
        b.add(g, [0.125, 0.122, 0.115]);
      }
    }
  }
  return b.done();
}

/** The flash: a small star with a wide, faint halo that always faces the eye. */
const star = () => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { ...U, uShine: { value: 0 } },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: `${COMMON} varying vec2 vUv; varying float vFar;
    void main() { vUv = position.xy; vec3 c = vec3(${TX.toFixed(1)}, ${LAMP.toFixed(1)}, ${TZ.toFixed(1)}); vec3 to = cameraPosition - c; vFar = length(to); c += to / vFar * 1.7; vec4 v = viewMatrix * vec4(c, 1.0); v.xy += position.xy * (9.0 + vFar * 0.05); gl_Position = projectionMatrix * v; }`,
  fragmentShader: `${COMMON} uniform float uShine; varying vec2 vUv; varying float vFar;
    void main() { float r = length(vUv) * (9.0 + vFar * 0.05); float core = exp(-pow(r / (0.55 + vFar * 0.004), 2.0)); float halo = pow(max(0.0, 1.0 - length(vUv)), 3.0) * (0.05 + uFog * 9.0);
      float a = (core * 6.0 + min(halo, 0.3)) * uShine; if (a < 0.002) discard; gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * a, a); }`,
}));

export default class Lighthouse {
  constructor(people) {
    this.people = people;
    const { land, group } = people;
    const b = new Build();
    tower(b);
    house(b, land);
    lookout(b, land);
    boathouse(b, land);
    this.body = solid(b.done(), people, {});
    this.body.show(true);
    const flat = new THREE.Mesh(lot(land), paint({ ROAD: 1 }, { extra: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } }));
    group.add(flat);
    people.fixed.push(this.body.mesh, flat);
    this.star = star();
    this.star.renderOrder = 7;
    this.star.frustumCulled = false;
    group.add(this.star);
    // walls stop whoever walks; the ridge and the rails are good seats for birds
    const wall = (x, z, r) => land.solids[Math.floor((z + HALF) / CHUNK) * 16 + Math.floor((x + HALF) / CHUNK)].push([x, z, r]);
    if (!land.walled) { land.walled = true; wall(TX, TZ, 4.4); [-7, -2.4, 2.4, 7].forEach((k) => wall(HX + Math.cos(TURN) * k, HZ - Math.sin(TURN) * k, 4.8)); }
    [-8, -3, 2, 8].forEach((k) => land.rails.push({ x: HX + Math.cos(TURN) * k, y: RIDGE + 0.15, z: HZ - Math.sin(TURN) * k, rail: true }));
  }

  update(dt, time, hour, player) {
    const { people, star: s } = this;
    const dark = smooth(0.45, 0.2, U.uDay.value);
    const t = time % FLASH;
    s.material.uniforms.uShine.value = dark * smooth(0, 0.05, t) * smooth(0.42, 0.26, t);
    s.visible = s.material.uniforms.uShine.value > 0.001;
    const far = Math.hypot(player.x - TX, player.z - TZ);
    this.body.show(true, far < 90);
    if (!player.alive) return;
    if (dark > 0.8 && far < 420) people.on('lighthouse', { say: 'The lighthouse flashes every two and a half seconds. In spring and fall, when most birds migrate, it stays dark for them.', good: true, long: 7500 });
    else if (far < 60) people.on('lighthouse', { say: 'The St. Marks lighthouse has stood here since 1842. The first one stood closer to the sea, and the waves ate the ground away.', good: true, long: 7500 });
  }
}
