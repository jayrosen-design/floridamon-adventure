// Biologists, rangers and volunteers at work: they count, mark, tag and plant. Seeing them is good news.
import * as THREE from 'three';
import { at, Build, Many, solid, swimmer } from '../props.js';
import { turnTo } from '../util.js';

const PALE = [0.80, 0.79, 0.72];
const DARK = [0.06, 0.07, 0.08];

/** A spotting scope on three legs. */
function scope(b, x, y, z) {
  [0, 2.1, 4.2].forEach((a) => b.rod([x, y + 1.25, z], [x + Math.sin(a) * 0.34, y, z + Math.cos(a) * 0.34], 0.014, DARK));
  b.rod([x, y + 1.33, z - 0.2], [x, y + 1.35, z + 0.22], 0.045, [0.16, 0.20, 0.13]);
}

/** A steel arm on a rod that stands deep in the ground, with nine thin pins let down to the mud, and planks to stand on. */
function pins(b, x, y, z) {
  b.rod([x, y - 0.1, z], [x, y + 0.75, z], 0.02, [0.45, 0.46, 0.47]);
  b.box(x + 0.32, y + 0.74, z, 0.7, 0.035, 0.07, [0.62, 0.64, 0.66]);
  for (let i = 0; i < 9; i += 1) b.rod([x + 0.2 + i * 0.05, y + 0.02, z], [x + 0.2 + i * 0.05, y + 0.98 + (i % 3) * 0.02, z], 0.004, PALE);
  [-0.45, 0.6].forEach((k) => b.box(x - 0.2, y + 0.10, z + k, 2.6, 0.05, 0.26, [0.34, 0.29, 0.22]));
}

/** A stick with a hook, and a cloth sack: this is how a snake is caught unhurt. */
function sack(b, x, y, z) {
  b.rod([x - 0.35, y, z + 0.2], [x - 0.2, y + 1.35, z + 0.1], 0.013, [0.45, 0.46, 0.47]);
  b.rod([x - 0.35, y + 0.02, z + 0.2], [x - 0.25, y + 0.03, z + 0.36], 0.013, [0.45, 0.46, 0.47]);
  b.add(new THREE.SphereGeometry(0.24, 10, 8), PALE, at(x + 0.2, y + 0.16, z + 0.1));
  b.add(new THREE.ConeGeometry(0.12, 0.3, 8), PALE, at(x + 0.2, y + 0.46, z + 0.1));
}

/** A net with its floats, heaped up beside a tub of water. */
function net(b, x, y, z) {
  b.add(new THREE.CylinderGeometry(0.5, 0.42, 0.34, 18), [0.10, 0.26, 0.42], at(x + 0.1, y + 0.17, z));
  b.add(new THREE.CylinderGeometry(0.46, 0.46, 0.02, 18), [0.20, 0.34, 0.34], at(x + 0.1, y + 0.31, z));
  for (let i = 0; i < 11; i += 1) { const a = i * 0.9; b.add(new THREE.SphereGeometry(0.055, 8, 6), [0.75, 0.38, 0.06], at(x + 1.1 + Math.sin(a) * 0.3, y + 0.1 + i * 0.012, z + Math.cos(a) * 0.26)); }
  b.add(new THREE.SphereGeometry(0.42, 12, 6), [0.10, 0.18, 0.14], new THREE.Matrix4().makeScale(1, 0.3, 0.9).setPosition(x + 1.1, y + 0.03, z));
}

/** Four stakes with a band round a turtle nest, a flat screen on the sand against raccoons, and a small sign. */
function nest(b, x, y, z) {
  const c = [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]];
  c.forEach(([a, d], i) => { const [e, f] = c[(i + 1) % 4]; b.box(x + a, y + 0.42, z + d, 0.045, 1.0, 0.045, [0.55, 0.42, 0.26]); b.rod([x + a, y + 0.78, z + d], [x + e, y + 0.78, z + f], 0.013, [0.85, 0.36, 0.04]); });
  for (let i = -4; i <= 4; i += 1) { b.box(x + i * 0.11, y + 0.03, z, 0.01, 0.01, 0.9, [0.45, 0.46, 0.45]); b.box(x, y + 0.035, z + i * 0.11, 0.9, 0.01, 0.01, [0.45, 0.46, 0.45]); }
  b.box(x, y + 0.62, z + 0.62, 0.34, 0.26, 0.02, [0.86, 0.74, 0.12]);
}

/** Young corals on their numbered tiles, set out in rows. */
function garden(b, x, y, z, land) {
  for (let i = 0; i < 12; i += 1) {
    const [px, pz] = [x - 1.5 + (i % 4) * 0.95, z - 0.9 + Math.floor(i / 4) * 0.9];
    const h = land.height(px, pz);
    b.box(px, h + 0.03, pz, 0.12, 0.05, 0.12, PALE);
    b.box(px + 0.12, h + 0.05, pz, 0.05, 0.03, 0.04, [0.88, 0.70, 0.05]);
    for (let k = 0; k < 4; k += 1) b.rod([px, h + 0.05, pz], [px + Math.sin(k * 1.7 + i) * 0.13, h + 0.2 + (k % 2) * 0.05, pz + Math.cos(k * 1.7 + i) * 0.13], 0.016, [0.62, 0.42, 0.16]);
  }
  b.box(x + 2.2, y + 0.12, z, 0.5, 0.24, 0.35, [0.20, 0.36, 0.52]);
}

// what they do at each place: the sentence, and what stands there
const WORK = {
  campus: { say: 'The university checks how many bats live in these houses. If there are fewer, people look for the reason.', tools: scope, hours: [18.6, 21.4] },
  canaveral: { say: 'Rangers marked this sea turtle nest. A screen keeps raccoons out, and the hatchlings still get through.', tools: nest },
  cypress: { say: 'Biologists count the birds of the swamp year after year. That is how we know that wood storks nest here less often than they once did.', tools: scope },
  everglades: { say: 'This team looks for Burmese pythons. Since these giant snakes came here from Asia, rabbits and raccoons have become rare.', tools: sack },
  keys: { say: 'Biologists drive the same road again and again and count the Key deer. That is how we know how many are left.', tools: scope },
  mangrove: { say: 'Biologists catch young sawfish with a net, put a small tag on them and let them go. So they learn where sawfish grow up.', tools: net },
  marsh: { say: 'This team measures how high the marsh stands, to a fraction of an inch. Mud and roots pile up year after year, and the sea is rising too. Who is faster?', tools: pins },
  pineland: { say: 'Biologists watch over the red-cockaded woodpeckers here. Five pairs from this forest were moved to Alabama, to help the birds there.', tools: scope },
  reef: { say: 'Divers plant young corals by hand. Each one has a number, so that they can see how it grows.', tools: garden, under: true },
  scrub: { say: 'Biologists know every scrub-jay family here. They have followed them since 1969, bird by bird.', tools: scope },
  spring: { say: 'Volunteers count the turtles of the river. Only those who count notice when there are fewer.', tools: scope },
};

export default class Helper {
  constructor(people) {
    this.people = people;
    const { place, land } = people;
    const [x, z] = place.post;
    const deck = people.lines.flatMap((l) => l.list).find((p) => Math.hypot(p.x - x, p.z - z) < 1.5); // on a boardwalk they stand on its boards
    Object.assign(this, WORK[place.id], { x, z, y: deck?.y ?? land.height(x, z), deck });
    const b = new Build();
    this.tools(b, x, this.y, z, land);
    // a clipboard lies ready, or hangs from the diver's hand
    if (!this.under) { b.box(x - 1.05, this.y + 1.18, z - 0.55, 0.22, 0.02, 0.3, PALE); b.box(x - 1.05, this.y + 1.165, z - 0.55, 0.24, 0.015, 0.32, [0.30, 0.20, 0.12]); }
    this.set = solid(b.done(), people, {});
    people.fixed.push(this.set.mesh);
    if (this.under) this.divers = new Many(swimmer(true), 2, people, { SWIMS: 1 });
    this.team = [{ x: x - 1.05, z: z - 0.9, yaw: 0, tone: 3 }, { x: x + 0.1, z: z - 0.75, yaw: 0, tone: 0.5 }];
  }

  update(dt, time, hour, player) {
    const { people, x, z, y } = this;
    const far = Math.hypot(player.x - x, player.z - z);
    const [from, to] = this.hours ?? [8, 17.5];
    const here = hour > from && hour < to;
    this.set.show(far < (this.under ? 50 : 100), far < 40 && !this.under);
    if (this.divers) {
      if (here && far < 50) [0, 1].forEach((i) => { const a = time * 0.05 + i * 2.6; const [px, pz] = [x + Math.sin(a) * 1.7, z + Math.cos(a) * 1.5]; this.divers.put(px, people.land.height(px, pz) + 0.75 + Math.sin(time * 0.9 + i) * 0.06, pz, 1, a + Math.PI, time * 1.6 + i, 0.22, 3); });
      this.divers.done();
      this.air = (this.air ?? 0) - dt;
      if (here && far < 45 && this.air <= 0) { this.air = 1.2 + Math.random() * 1.6; people.on('bubbles', { x: x + (Math.random() - 0.5) * 3, y: y + 1, z: z + (Math.random() - 0.5) * 3 }); }
    } else if (here && far < 200) {
      this.team.forEach((p, i) => { // now and then one of them looks up at the animal
        const looks = far < 24 && Math.sin(time * 0.35 + i * 2) > 0.1;
        p.yaw = turnTo(p.yaw, looks ? Math.atan2(player.x - p.x, player.z - p.z) : Math.sin(time * 0.13 + i) * 0.35, 1.6 * dt); // eslint-disable-line no-param-reassign
        people.stand(p.x, p.z, p.yaw, { y: this.deck?.y, tone: p.tone });
      });
    }
    if (here && player.alive && far < (this.under ? 18 : 26)) people.on('helper', { say: this.say, good: true, long: 7000 });
  }
}
