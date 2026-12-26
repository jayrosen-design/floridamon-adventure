// A real road at the edge of the wild. Cars come seldom by day and more often in the evening; you hear them long before they are there.
import * as THREE from 'three';
import { U } from '../light.js';
import { at, Build, LAMPS, Many, onward, paint, Ride, track } from '../props.js';
import { clamp, smooth } from '../util.js';

const HALF = 3; // metres from the middle of the road to its edge
const FAST = 11; // metres a second, 25 miles an hour

function car() {
  const b = new Build();
  const [glass, black, chrome] = [[0.05, 0.07, 0.09], [0.03, 0.03, 0.03], [0.45, 0.46, 0.47]];
  b.box(0, 0.62, 0, 1.8, 0.56, 4.4, [1, 1, 1]);
  b.add(new THREE.CylinderGeometry(0.93, 1.32, 0.62, 4, 1), glass, new THREE.Matrix4().makeScale(0.9, 1, 1.5).multiply(at(0, 1.2, -0.12, 0, Math.PI / 4)));
  b.box(0, 1.52, -0.18, 1.24, 0.06, 1.9, [1, 1, 1]);
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([x, z]) => { b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), black, at(x * 0.82, 0.34, z * 1.38, 0, 0, Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 10), chrome, at(x * 0.83, 0.34, z * 1.38, 0, 0, Math.PI / 2)); });
  [-0.64, 0.64].forEach((x) => { b.box(x, 0.70, 2.2, 0.32, 0.16, 0.06, [3.6, 3.3, 2.7]); b.box(x, 0.74, -2.2, 0.30, 0.13, 0.05, [1.9, 0.10, 0.06]); });
  b.box(0, 0.42, 2.2, 1.7, 0.14, 0.1, black);
  b.box(0, 0.42, -2.2, 1.7, 0.14, 0.1, black);
  return b.done(THREE.InstancedBufferGeometry);
}

/** Old asphalt with a yellow line, laid on the ground. */
function lay(points, land) {
  const line = track(onward(points)).filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < 420);
  const b = new Build();
  const across = [-HALF, -1.2, -0.06, 0.06, 1.2, HALF];
  const rows = [];
  for (let i = 1; i < line.length; i += 1) {
    const [p, q] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.round((q.d - p.d) / 2));
    for (let k = i === 1 ? 0 : 1; k <= n; k += 1) rows.push([p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n]);
  }
  const spots = rows.map(([x, z], i) => {
    const [a, c] = [rows[Math.max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]];
    const d = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return across.map((s) => { const [px, pz] = [x + ((c[1] - a[1]) / d) * -s, z + ((c[0] - a[0]) / d) * s]; return [px, land.height(px, pz) + (Math.abs(s) === HALF ? 0.01 : 0.07), pz]; });
  });
  for (let i = 1; i < spots.length; i += 1) {
    for (let k = 1; k < across.length; k += 1) {
      const [a, c, e, f] = [spots[i - 1][k - 1], spots[i - 1][k], spots[i][k], spots[i][k - 1]];
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...c, ...e, ...a, ...e, ...f]), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array.from({ length: 18 }, (_, v) => (v % 3 === 1 ? 1 : 0))), 3));
      b.add(g, k === 3 && i % 6 < 4 ? [0.50, 0.36, 0.05] : [0.115, 0.112, 0.105]);
    }
  }
  return b.done();
}

export default class Road {
  constructor(people) {
    this.people = people;
    const { place, land, rnd } = people;
    const mesh = new THREE.Mesh(lay(place.road, land), paint({ ROAD: 1 }, { extra: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 } }));
    people.group.add(mesh);
    this.bodies = new Many(car(), 2, people);
    this.cars = [new Ride(place.road), new Ride(place.road)];
    this.wait = 30 + rnd() * 40;
    this.gate = place.gate ?? 24;
  }

  update(dt, time, hour, player, life) {
    const { people, cars, bodies } = this;
    const dark = smooth(0.55, 0.15, U.uDay.value);
    LAMPS.value = 0.12 + dark * 1.4;
    this.wait -= dt;
    if (this.wait <= 0) {
      const dusk = hour > 17.5 && hour < this.gate + 0.4;
      this.wait = (dusk ? 22 : 60) + people.rnd() * (dusk ? 25 : 70);
      const free = cars.find((c) => !c.on);
      if (free && hour > 6 && hour < this.gate + 0.4 && free.nearest(player).off < 130) Object.assign(free, { tone: people.rnd(), hit: false, told: false, kind: false }).call(player, 170, FAST, hour > this.gate ? 1 : null);
    }
    cars.forEach((c) => { if (c.on) this.drive(c, dt, dark, player, life); });
    bodies.done();
  }

  drive(c, dt, dark, player, life) {
    const { people } = this;
    // drivers brake for whoever is on the road; in the dark they see it late
    const slow = life.all.some((a) => a.s.kind === 'walk' && !a.air && Math.abs(a.x - c.x) < 24 && c.blocked(a, 1.6, 20));
    const me = player.alive && player.y - player.h < 1.4 && c.blocked(player, 1.9, 26 - dark * 17);
    c.step(dt, slow || me ? 0 : FAST, slow || me ? 1.3 : 0.5);
    const right = 1.5; // cars keep to the right
    const [x, z] = [c.x - Math.cos(c.yaw) * right, c.z + Math.sin(c.yaw) * right];
    this.bodies.put(x, people.land.height(x, z) + 0.05, z, 1, c.yaw, 0, 0, c.tone);
    people.crew.push({ x, y: 1, z });
    const d = Math.hypot(player.x - x, player.z - z);
    c.hum = (c.hum ?? 0) - dt; // eslint-disable-line no-param-reassign
    if (c.hum <= 0) { c.hum = 0.16; people.on('hear', { x, z, reach: 120, type: 'lowpass', from: 330 + c.v * 26, to: 260 + c.v * 22, q: 0.8, long: 0.5, loud: 0.05 + 0.42 * clamp(c.v / FAST), attack: 0.12 }); } // eslint-disable-line no-param-reassign
    if (!player.alive) return;
    const [side, ahead] = c.from(player);
    if (ahead > -3 && ahead < 95 && Math.abs(side) < 11 && player.y - player.h < 3) {
      people.threat = { x, y: 1.2, z };
      if (!c.told) { c.told = true; people.on('road', { say: 'A car is coming! Get off the road.', bad: true, long: 4500 }); } // eslint-disable-line no-param-reassign
    }
    const off = Math.hypot(player.x - x, player.z - z) < 3.2 && Math.abs(side + right) < 1.2;
    if (off && c.v > 3 && !c.hit && player.y - player.h < 1.2 && player.grace <= 0) { c.hit = true; people.on('harm', 'road'); } // eslint-disable-line no-param-reassign
    if (slow && c.v < 1 && d < 60 && !c.kind) { c.kind = true; people.on('road', { say: 'The driver stops and lets an animal cross. That saves lives on every road.', good: true, long: 6000 }); } // eslint-disable-line no-param-reassign
    if (ahead < -12 && d < 70) people.on('road', { say: 'Cars kill more Florida panthers than anything else does. Fences and tunnels under a road let animals cross alive.', long: 7500 });
  }

  close() { LAMPS.value = 0; }
}
