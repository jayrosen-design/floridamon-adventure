// What stands in a black bear's day: berry bushes, rotten logs, a wasp nest, wild bees in a hollow tree, a rubbing tree, a bed of needles, an open trash can and a truck on the forest road.
import * as THREE from 'three';
import { U } from '../light.js';
import { at, Build, Many, solid } from '../props.js';
import { clamp, random, smooth, TAU } from '../util.js';
import { bark } from './bear_climb.js';
import { Threads } from './bear_nose.js';

const Instanced = THREE.InstancedBufferGeometry;
const lump = (b, colour, [x, y, z], [w, h, d], turn = 0, fine = 0) => b.add(new THREE.IcosahedronGeometry(1, fine), colour, at(x, y, z, 0, turn).multiply(new THREE.Matrix4().makeScale(w, h, d)));

/** Low twigs with small leaves; the berries are a body of their own, because they are eaten. */
export function bush({ seed, high, wide, leaf, green, berry, size, cluster }) {
  const rnd = random(seed);
  const [twigs, fruit] = [new Build(), new Build()];
  for (let i = 0; i < 13; i += 1) {
    const [a, out] = [i * 2.4 + rnd() * 0.5, wide * Math.sqrt((i + 0.4) / 13)];
    const top = [Math.sin(a) * out, high * (1.05 - 0.4 * (out / wide) ** 2) * rnd.range(0.8, 1.1), Math.cos(a) * out];
    const foot = [top[0] * 0.25, 0, top[2] * 0.25];
    twigs.rod(foot, top, 0.004, [0.20, 0.13, 0.07]);
    for (let k = 0; k < 24; k += 1) {
      const t = 0.22 + 0.8 * ((k + rnd()) / 24);
      const twig = foot.map((v, n) => v + (top[n] - v) * t);
      const spot = twig.map((v, n) => v + (rnd() - 0.5) * (n === 1 ? 0.05 : 0.10) * (wide / 0.4));
      const tone = rnd.range(0.7, 1.25);
      twigs.add(new THREE.CircleGeometry(leaf * rnd.range(0.75, 1.2), 4).scale(0.62, 1, 1), green.map((v) => v * tone), at(...spot, rnd.range(-1.9, -0.9), rnd() * TAU, rnd.range(-0.5, 0.5)));
      if (k > 9 && k % 3 === 0) for (let n = 0; n < cluster; n += 1) lump(fruit, (rnd() < 0.2 ? berry[1] : berry[0]).map((v) => v * rnd.range(0.8, 1.2)), [twig[0] + (rnd() - 0.5) * size * 4, twig[1] - size * (0.6 + rnd()), twig[2] + (rnd() - 0.5) * size * 4], [size, size * 1.05, size]);
    }
  }
  return [twigs, fruit];
}
/** Larger than in nature by a third, so that they can be made out from her height. */
export const BUSH = {
  blueberry: { seed: 4, high: 0.42, wide: 0.42, leaf: 0.028, green: [0.075, 0.150, 0.045], berry: [[0.030, 0.045, 0.170], [0.22, 0.045, 0.085]], size: 0.0085, cluster: 4 },
  blackberry: { seed: 9, high: 0.66, wide: 0.62, leaf: 0.050, green: [0.095, 0.190, 0.050], berry: [[0.028, 0.008, 0.030], [0.33, 0.025, 0.030]], size: 0.0125, cluster: 2 },
};

/** A fallen piece of trunk, soft with rot. */
function log() {
  const b = new Build();
  const rnd = random(12);
  const g = new THREE.CylinderGeometry(0.17, 0.20, 1.5, 14, 9);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) { const k = 0.86 + 0.20 * Math.abs(Math.sin(p.getY(i) * 7 + Math.atan2(p.getX(i), p.getZ(i)) * 5)) + 0.06 * Math.sin(p.getY(i) * 23); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals();
  b.add(g, [0.19, 0.135, 0.085], at(0, 0.15, 0, 0, 0, Math.PI / 2));
  [-0.755, 0.755].forEach((x) => b.add(new THREE.CircleGeometry(0.15, 12), [0.085, 0.05, 0.03], at(x, 0.15, 0, 0, Math.sign(x) * (Math.PI / 2))));
  for (let i = 0; i < 9; i += 1) lump(b, i % 3 ? [0.10, 0.15, 0.05] : [0.34, 0.22, 0.12], [rnd.range(-0.65, 0.65), 0.28 + rnd() * 0.04, rnd.range(-0.09, 0.09)], [rnd.range(0.05, 0.12), 0.025, rnd.range(0.04, 0.08)]);
  return b.done(Instanced);
}
/** The damp hollow where it lay, with what lived under it. */
function under(colour, long) {
  const b = new Build();
  const rnd = random(21);
  lump(b, [0.050, 0.034, 0.022], [0, 0.004, 0], [0.72, 0.014, 0.20], 0, 2);
  for (let i = 0; i < 16; i += 1) { const [x, z, a] = [rnd.range(-0.55, 0.55), rnd.range(-0.13, 0.13), rnd() * TAU]; lump(b, colour, [x, 0.022, z], [long * 0.42, long * 0.3, long], a); lump(b, colour, [x + Math.sin(a) * long * 1.3, 0.022, z + Math.cos(a) * long * 1.3], [long * 0.36, long * 0.28, long * 0.45], a); }
  return b.done(Instanced);
}
/** A hole in the ground with loose earth round it, and gray paper combs once it is dug up. */
function nest(open) {
  const b = new Build();
  const rnd = random(33);
  lump(b, [0.17, 0.125, 0.08], [0, 0, 0], [0.34, 0.07, 0.32], 0, 2);
  lump(b, [0.018, 0.013, 0.010], [0, 0.05, 0.03], open ? [0.21, 0.035, 0.19] : [0.055, 0.03, 0.05], 0, 2);
  if (open) for (let i = 0; i < 6; i += 1) b.add(new THREE.CylinderGeometry(0.07 + rnd() * 0.05, 0.06 + rnd() * 0.05, 0.022, 9), [0.44, 0.40, 0.33], at(rnd.range(-0.3, 0.3), 0.075 + rnd() * 0.02, rnd.range(-0.28, 0.32), rnd.range(-0.4, 0.4), 0, rnd.range(-0.4, 0.4)));
  return b.done(Instanced);
}
/** One wild bee or wasp, bigger than in nature so that a swarm can be seen. */
function bee() {
  const b = new Build();
  lump(b, [0.42, 0.24, 0.05], [0, 0, 0.35], [0.30, 0.30, 0.36]);
  lump(b, [0.34, 0.20, 0.035], [0, -0.05, -0.35], [0.28, 0.26, 0.55]);
  [1, -1].forEach((s) => b.add(new THREE.CircleGeometry(0.5, 6).scale(1, 0.5, 1), [0.62, 0.64, 0.66], at(s * 0.45, 0.25, 0, -1.4, 0, s * 0.3)));
  return b.done(Instanced);
}
/** Golden combs that hang out of a dark cleft in the trunk; z points away from the bark. */
function hive() {
  const b = new Build();
  const rnd = random(5);
  lump(b, [0.020, 0.013, 0.009], [0, 0, -0.02], [0.115, 0.42, 0.05], 0, 2);
  [[-0.045, 0.10, 0.17], [0.0, 0.0, 0.24], [0.05, -0.12, 0.16], [0.01, 0.24, 0.12]].forEach(([x, y, r]) => {
    lump(b, [0.50, 0.30, 0.055], [x, y, 0.035], [0.030, r, 0.085], rnd.range(-0.25, 0.25), 2);
    lump(b, [0.60, 0.42, 0.11], [x, y + r * 0.72, 0.045], [0.032, r * 0.4, 0.075], 0, 1);
  });
  [[-0.03, -0.42], [0.04, -0.50], [0.0, -0.36]].forEach(([x, y], i) => lump(b, [0.55, 0.27, 0.02], [x, y, 0.004], [0.012, 0.10 + i * 0.03, 0.010]));
  return b.done();
}
/** Bark rubbed smooth by many backs, with dark hair caught in it. */
function rubbed() {
  const b = new Build();
  const rnd = random(8);
  for (let i = 0; i < 26; i += 1) { // strips of worn bark, which sink into the trunk at the edges
    const a = -0.8 + (1.6 * (i + 0.5)) / 26;
    const edge = (a / 0.8) ** 2;
    const [low, high] = [0.72 + 0.16 * edge + rnd() * 0.12, 1.76 - 0.18 * edge - rnd() * 0.12];
    b.add(new THREE.CylinderGeometry(0.985 - 0.05 * edge, 1.0 - 0.05 * edge, high - low, 1, 1, true, a - 0.034, 0.068), [0.36, 0.235, 0.135].map((v) => v * rnd.range(0.7, 1.15) * (1 - 0.35 * edge)), at(0, (low + high) / 2, 0));
  }
  for (let i = 0; i < 70; i += 1) { const [a, y] = [rnd.range(-0.8, 0.8), rnd.range(0.85, 1.68)]; const s = [Math.sin(a) * 1.02, y, Math.cos(a) * 1.02]; b.rod(s, [s[0] * rnd.range(1.03, 1.12) + rnd.range(-0.1, 0.1), y + rnd.range(-0.09, 0.03), s[2] * rnd.range(1.03, 1.12)], 0.0035, [0.02, 0.017, 0.015]); }
  return b.done();
}
/** Needles, leaves and twigs raked into a ring. */
function bed() {
  const b = new Build();
  const rnd = random(17);
  lump(b, [0.17, 0.11, 0.06], [0, 0, 0], [0.74, 0.05, 0.74], 0, 2);
  for (let i = 0; i < 330; i += 1) {
    const [a, out] = [rnd() * TAU, 0.88 - 0.55 * rnd() ** 2];
    const y = 0.03 + 0.13 * smooth(0.45, 0.8, out) * rnd();
    const w = rnd.range(0.12, 0.34);
    b.add(new THREE.PlaneGeometry(w, 0.014 + rnd() * 0.022), [0.36, 0.235, 0.115].map((v) => v * rnd.range(0.55, 1.2)), at(Math.sin(a) * out, y, Math.cos(a) * out, -Math.PI / 2 + rnd.range(-0.5, 0.5), 0, a + rnd.range(-0.9, 0.9)));
  }
  return b.done();
}
/** An open can on its side, and what spilled from it. */
function can() {
  const b = new Build();
  b.add(new THREE.CylinderGeometry(0.31, 0.25, 0.85, 16, 1, true), [0.075, 0.12, 0.085], at(0, 0.29, 0, Math.PI / 2));
  b.add(new THREE.CircleGeometry(0.25, 16), [0.05, 0.08, 0.06], at(0, 0.29, -0.42));
  b.add(new THREE.TorusGeometry(0.31, 0.022, 6, 18), [0.10, 0.16, 0.11], at(0, 0.29, 0.425));
  b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.035, 16), [0.09, 0.14, 0.10], at(0.62, 0.03, 0.55, 0.08));
  lump(b, [0.42, 0.42, 0.40], [0.05, 0.17, 0.42], [0.21, 0.16, 0.28]);
  b.box(-0.42, 0.045, 0.75, 0.36, 0.05, 0.36, [0.46, 0.34, 0.20], 0.5);
  b.add(new THREE.CircleGeometry(0.13, 12), [0.50, 0.24, 0.06], at(-0.42, 0.075, 0.75, -Math.PI / 2));
  b.add(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 9), [0.55, 0.07, 0.05], at(0.24, 0.035, 0.86, Math.PI / 2, 0, 0.7));
  b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 9), [0.10, 0.32, 0.42], at(-0.05, 0.045, 1.02, 0, 0, Math.PI / 2 + 0.3));
  lump(b, [0.46, 0.34, 0.12], [0.36, 0.03, 0.40], [0.05, 0.035, 0.08], 0.6);
  return b.done();
}
/** A dusty pickup truck, 5 m long. */
function truck() {
  const b = new Build();
  const [paint, glass, black, chrome] = [[0.34, 0.33, 0.29], [0.04, 0.055, 0.07], [0.025, 0.025, 0.025], [0.40, 0.40, 0.39]];
  const cab = (low, high, y, tall, wide, long, z, colour) => b.add(new THREE.CylinderGeometry(high, low, tall, 4, 1), colour, new THREE.Matrix4().makeTranslation(0, 0, z).multiply(new THREE.Matrix4().makeScale(wide, 1, long)).multiply(at(0, y, 0, 0, Math.PI / 4))); // a box that narrows upwards
  b.box(0, 0.74, 0, 1.84, 0.44, 4.9, paint); // body, hood, roof
  cab(1.30, 1.22, 1.05, 0.20, 0.98, 0.86, 1.62, paint);
  cab(1.28, 1.00, 1.42, 0.56, 0.96, 1.10, 0.22, glass);
  cab(1.02, 0.94, 1.74, 0.09, 0.98, 1.12, 0.20, paint);
  [-0.86, 0.86].forEach((x) => { b.box(x, 1.10, -1.60, 0.08, 0.30, 1.70, paint); b.rod([x * 0.97, 1.14, 0.18], [x * 0.80, 1.72, 0.16], 0.045, paint); b.box(x * 1.19, 1.24, 0.92, 0.18, 0.15, 0.08, black); });
  b.box(0, 1.10, -2.41, 1.76, 0.30, 0.08, paint);
  b.box(0, 0.97, -1.60, 1.66, 0.03, 1.60, black);
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, z]) => {
    b.add(new THREE.CylinderGeometry(0.47, 0.47, 0.10, 18), black, at(x * 0.885, 0.47, z * 1.55, 0, 0, Math.PI / 2)); // the dark arch
    b.add(new THREE.CylinderGeometry(0.39, 0.39, 0.26, 18), black, at(x * 0.83, 0.39, z * 1.55, 0, 0, Math.PI / 2));
    b.add(new THREE.CylinderGeometry(0.20, 0.20, 0.28, 12), chrome, at(x * 0.84, 0.39, z * 1.55, 0, 0, Math.PI / 2));
  });
  b.box(0, 0.86, 2.46, 0.95, 0.20, 0.05, black);
  [-0.68, 0.68].forEach((x) => { b.box(x, 0.87, 2.46, 0.32, 0.18, 0.06, [2.2, 2.0, 1.6]); b.box(x * 1.2, 0.92, -2.46, 0.13, 0.26, 0.05, [0.55, 0.03, 0.02]); });
  [2.50, -2.50].forEach((z) => b.box(0, 0.55, z, 1.82, 0.16, 0.12, chrome));
  return b.done();
}

/** Everything together, built when it is first needed and shared by all bears of a day. */
export default class Scene {
  constructor(people) {
    Object.assign(this, { people, plain: { group: people.group, casters: new THREE.Group() }, made: {}, time: 0 }); // plain: too small for a shadow
    this.threads = new Threads(people.group);
    this.gone(this.many('bees', bee, 60, this.plain).mesh);
  }

  /** What moves would hang still in the air when free roam lets the bear go and nobody calls draw any more: then it is no longer shown. */
  gone(mesh) { mesh.onBeforeRender = () => { if (U.uTime.value - this.last > 0.4) mesh.visible = false; }; } // eslint-disable-line no-param-reassign

  /** Many of one kind, or a single thing: what() builds it. */
  many(name, what, most, world = this.people) { this.made[name] ??= new Many(what(), most, world); return this.made[name]; }

  one(name, what) { this.made[name] ??= solid(what(), this.people); return this.made[name]; }

  place(name, what, spot, turn = 0, size = 1) {
    if (!spot && !this.made[name]) return;
    const { mesh, show } = this.one(name, what);
    show(Boolean(spot));
    if (!spot) return;
    mesh.position.set(spot.x, spot.y ?? spot.h, spot.z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.updateMatrixWorld();
  }

  swarm(spot, n, wide, wild) {
    const bees = this.many('bees', bee, 60, this.plain);
    for (let i = 0; i < n; i += 1) {
      const [t, s] = [this.time * (2.2 + wild * 3) * (0.7 + (i % 5) * 0.13) + i * 7.3, wide * (0.45 + 0.55 * ((i * 0.37) % 1))];
      bees.put(spot.x + Math.sin(t) * s + Math.sin(t * 2.7 + i) * s * 0.3, spot.y + Math.sin(t * 1.7 + i * 2) * s * 0.6, spot.z + Math.cos(t * 0.9 + i) * s, 0.017, t * 1.3, 0, 0, 0.5);
    }
  }

  draw(dt, p, at) {
    this.time += dt;
    this.last = U.uTime.value;
    const { larder } = p;
    ['blueberry', 'blackberry'].forEach((kind) => {
      const list = larder.filter((f) => f.kind === kind);
      if (!list.length && !this.made[kind]) return;
      if (!this.made[kind]) { const parts = bush(BUSH[kind]); this.many(kind, () => parts[0].done(Instanced), 16); this.many(`${kind}s`, () => parts[1].done(Instanced), 16, this.plain); }
      list.forEach((f) => [0, 1, 2].forEach((i) => { // three bushes stand together, and each bite empties one
        const a = f.turn + i * 2.1;
        const [x, z] = [f.x + Math.sin(a) * 0.42, f.z + Math.cos(a) * 0.42];
        const y = p.land.height(x, z);
        const size = 0.9 + 0.12 * i;
        this.made[kind].put(x, y, z, size, a, 0, 0, 0.5);
        if (i < f.left) this.made[`${kind}s`].put(x, y, z, size, a, 0, 0, 0.5);
      }));
      this.made[kind].done(); this.made[`${kind}s`].done();
    });
    const [logs, beetles, ants] = [this.many('log', log, 6), this.many('beetles', () => under([0.018, 0.015, 0.016], 0.030), 3, this.plain), this.many('ants', () => under([0.115, 0.035, 0.014], 0.011), 3, this.plain)];
    larder.forEach((f) => {
      if (f.kind !== 'beetles' && f.kind !== 'ants') return;
      const away = 0.42 * smooth(0, 1, f.rolled ?? 0);
      logs.put(f.x + Math.sin(f.turn) * away, f.h - 0.03, f.z + Math.cos(f.turn) * away, 1, f.turn, 0, 0, 0.5);
      if (f.rolled) (f.kind === 'ants' ? ants : beetles).put(f.x, f.h + 0.02, f.z, f.left > 0 ? 1 : 0.8, f.turn, 0, 0, 0.5);
    });
    [logs, beetles, ants].forEach((m) => m.done());
    const [shut, open] = [this.many('nest', () => nest(false), 2, this.plain), this.many('dug', () => nest(true), 2, this.plain)];
    larder.forEach((f) => { if (f.kind !== 'wasps') return; (f.left < 3 ? open : shut).put(f.x, f.h, f.z, 1, f.turn, 0, 0, 0.5); if (f.left > 0) this.swarm({ x: f.x, y: f.h + 0.35, z: f.z }, 7, 0.4, 0); });
    shut.done(); open.done();
    const { hive: h, rub, bedding, trash, truck: car } = p;
    this.place('hive', hive, h && bark(h.tree, h.up, h.side), h?.side);
    if (h?.left > 0) this.swarm({ ...bark(h.tree, h.up, h.side), y: h.y + 0.1 }, 12, 0.45, p.sting);
    if (p.sting > 0.1) this.swarm(at, Math.round(26 * clamp(p.sting)), 0.5, p.sting);
    this.many('bees', bee, 60, this.plain).done();
    if (rub || this.made.rub) {
      const spot = rub && bark(rub.tree, 1.25, rub.side);
      this.place('rub', rubbed, spot && { x: spot.x - Math.sin(rub.side) * spot.r, y: rub.tree.y, z: spot.z - Math.cos(rub.side) * spot.r }, rub?.side);
      if (spot) { this.made.rub.mesh.scale.set(spot.r, 1, spot.r); this.made.rub.mesh.updateMatrixWorld(); }
    }
    this.place('bed', bed, bedding, 0, 0.55 + 0.45 * (bedding?.k ?? 0));
    this.place('can', can, trash, trash?.turn);
    this.place('truck', truck, car?.on && { x: car.x, y: p.land.height(car.x, car.z) + 0.04, z: car.z }, car?.yaw);
    if (this.made.truck) this.gone(this.made.truck.mesh);
    this.threads.draw(p, at);
    this.threads.mesh.visible &&= U.uUnder.value < 0.5;
  }
}
