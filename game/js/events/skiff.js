// A flats boat in shallow water. It obeys the manatee sign. In places where people fish for crabs there are floats of traps, and pale scars where propellers cut the seagrass. place.traps: where the floats are, if any.
import * as THREE from 'three';
import { at, Build, guest, hull, Ride, solid, track } from '../props.js';
import { seaHeight } from '../water.js';

const LETTERS = { S: '111100111001111', L: '100100100100111', O: '111101101101111', W: '101101101111101' };

/** The boat: flat and open, one stands at the wheel, one fishes in the bow. */
function skiff() {
  const b = new Build();
  hull(b, 1.0, 2.7, 3.0, 0.62, [0.62, 0.74, 0.72], 0.12);
  b.box(0, 0.40, -0.1, 1.7, 0.06, 4.6, [0.78, 0.78, 0.72]);
  b.box(0, 0.80, -0.7, 0.55, 0.8, 0.45, [0.80, 0.81, 0.78]);
  b.box(0, 0.62, -2.65, 0.4, 0.85, 0.42, [0.10, 0.10, 0.11]);
  [-0.55, 0.55].forEach((x) => [-2.4, -1.5].forEach((z) => b.rod([x, 0.4, z], [x * 0.85, 1.35, z], 0.022, [0.6, 0.6, 0.6])));
  b.box(0, 1.37, -1.95, 1.1, 0.05, 1.0, [0.70, 0.72, 0.68]); // a stand to look over the flats
  guest(b, 0, 0.43, -1.15, 0, [0.70, 0.76, 0.80], true);
  guest(b, 0.1, 0.43, 1.6, 0.5, [0.80, 0.72, 0.45], true);
  b.rod([0.3, 1.5, 1.9], [1.7, 2.5, 3.9], 0.012, [0.12, 0.12, 0.12]);
  return b.done();
}

export default class Skiff {
  constructor(people) {
    this.people = people;
    const { place, land } = people;
    this.ride = new Ride(place.lane);
    this.boat = solid(skiff(), people);
    this.wait = 30 + people.rnd() * 50;
    this.lap = 0;
    // the sign stands beside the lane, halfway along
    const line = track(place.lane);
    const k = line.findIndex((p) => p.d > line.at(-1).d * 0.45);
    const [a, c] = [line[k - 1], line[k]];
    const d = Math.hypot(c.x - a.x, c.z - a.z);
    this.sign = { x: c.x - ((c.z - a.z) / d) * 9, z: c.z + ((c.x - a.x) / d) * 9 };
    const b = new Build();
    this.post(b, this.sign, land, Math.atan2(c.x - this.sign.x, c.z - this.sign.z));
    this.traps = place.traps ?? [];
    this.traps.forEach(([x, z], i) => {
      const h = land.height(x, z);
      b.add(new THREE.SphereGeometry(0.13, 12, 8), i % 2 ? [0.80, 0.28, 0.05] : [0.80, 0.80, 0.74], at(x, 0.04, z));
      b.rod([x, 0, z], [x + 0.5, h + 0.45, z + 0.3], 0.008, [0.5, 0.5, 0.45]);
      for (let e = 0; e < 4; e += 1) [0, 0.4].forEach((y) => { const [s, t] = [e & 1 ? 1 : -1, e & 2 ? 1 : -1]; b.box(x + 0.5 + (e < 2 ? 0 : s * 0.3), h + 0.04 + y, z + 0.3 + (e < 2 ? s * 0.3 : 0), e < 2 ? 0.62 : 0.03, 0.03, e < 2 ? 0.03 : 0.62, [0.12, 0.13, 0.10]); b.box(x + 0.5 + s * 0.3, h + 0.24, z + 0.3 + t * 0.3, 0.03, 0.42, 0.03, [0.12, 0.13, 0.10]); }); // eslint-disable-line no-bitwise
      if (i % 2 === 0) this.scar(b, x + 6, z + 4, i, land);
    });
    this.set = solid(b.done(), people, {});
  }

  /** SLOW, for the manatees. */
  post(b, { x, z }, land, yaw) {
    const turn = at(x, 0, z, 0, yaw);
    const box = (px, py, pz, w, h, d, colour) => b.add(new THREE.BoxGeometry(w, h, d), colour, turn.clone().multiply(at(px, py, pz)));
    const h = land.height(x, z);
    box(0, (h + 2.4) / 2, 0, 0.2, 2.4 - h, 0.2, [0.28, 0.23, 0.17]);
    box(0, 2.1, 0.13, 1.5, 1.1, 0.05, [0.85, 0.85, 0.82]);
    [[0, 2.62, 1.5, 0.06], [0, 1.58, 1.5, 0.06]].forEach(([px, py, w, t]) => box(px, py, 0.16, w, t, 0.02, [0.80, 0.30, 0.04]));
    [...'SLOW'].forEach((l, i) => [...LETTERS[l]].forEach((on, k) => { if (on === '1') box(-0.54 + i * 0.32 + (k % 3) * 0.075, 2.44 - Math.floor(k / 3) * 0.075, 0.165, 0.072, 0.072, 0.02, [0.05, 0.05, 0.05]); }));
    // below, the round back and the flat tail of a manatee
    b.add(new THREE.SphereGeometry(0.2, 14, 8), [0.05, 0.05, 0.05], turn.clone().multiply(at(0.05, 1.82, 0.16)).multiply(new THREE.Matrix4().makeScale(1.6, 0.6, 0.06)));
    b.add(new THREE.SphereGeometry(0.1, 10, 8), [0.05, 0.05, 0.05], turn.clone().multiply(at(-0.38, 1.79, 0.16)).multiply(new THREE.Matrix4().makeScale(1.2, 0.8, 0.1)));
  }

  /** A long bare line in the seagrass, cut by a propeller. */
  scar(b, x, z, seed, land) {
    const dots = Array.from({ length: 16 }, (_, k) => { const a = seed * 1.3 + k * 0.03; return [x + Math.sin(a) * k * 1.6, z + Math.cos(a) * k * 1.6]; });
    dots.slice(1).forEach(([px, pz], i) => { const [ax, az] = dots[i]; const y = land.height((ax + px) / 2, (az + pz) / 2); if (y < -0.4) b.add(new THREE.BoxGeometry(0.34, 0.03, 1.68), [0.58, 0.52, 0.40], at((ax + px) / 2, y + 0.03, (az + pz) / 2, 0, Math.atan2(px - ax, pz - az))); });
  }

  update(dt, time, hour, player) {
    const { people, ride, boat, sign } = this;
    const off = Math.hypot(player.x - sign.x, player.z - sign.z);
    const trap = player.alive && this.traps.find(([x, z]) => Math.hypot(player.x - x, player.z - z) < 9);
    this.set.show(off < 260, false);
    if (trap) people.on('skiff', player.under ? { say: 'The pale lines in the seagrass are cuts from propellers. They take years to grow over.', long: 7000 } : { say: 'A crab trap lies under this float. Lost traps go on catching animals, so volunteers haul them out every year.', long: 7000 });
    if (!ride.on) {
      this.wait -= dt;
      if (this.wait > 0 || hour < 7 || hour > 18.5) return;
      this.wait = 20;
      if (ride.nearest(player).off < 110) ride.call(player, 120, 5);
      return;
    }
    const zone = Math.hypot(ride.x - sign.x, ride.z - sign.z) < 55;
    const held = player.alive && !player.under && ride.blocked(player, 2.2, 18);
    ride.step(dt, held ? 0 : zone ? 1.8 : 5, held ? 2 : 0.6); // eslint-disable-line no-nested-ternary
    if (player.alive && player.y > -0.8 && player.y < 1.5) ride.aside(player, 1.3, 3);
    const { x, z, yaw } = ride;
    const d = Math.hypot(player.x - x, player.z - z);
    const y = people.place.water.waves ? seaHeight(x, z, -people.land.height(x, z)) * 0.7 : 0;
    boat.show(ride.on, d < 40);
    boat.mesh.position.set(x, y, z);
    boat.mesh.rotation.set(-0.01 * ride.v + Math.sin(time * 1.7) * 0.01, yaw, Math.sin(time * 1.1) * 0.02, 'YXZ');
    people.crew.push({ x, y: 1, z });
    this.lap -= dt;
    if (this.lap <= 0) {
      this.lap = 0.3;
      people.on('hear', { x, z, reach: 80, type: 'lowpass', from: 150 + ride.v * 14, to: 130 + ride.v * 12, q: 1.3, long: 0.55, loud: 0.12 + ride.v * 0.05, attack: 0.15 });
      if (ride.v > 1) people.on('wake', { x: x - Math.sin(yaw) * 3, z: z - Math.cos(yaw) * 3, soft: ride.v < 3 });
    }
    if (d < 34) people.on('skiff', { say: zone ? 'This boat obeys the sign and goes slowly here. So manatees have time to dive.' : 'A flats boat. Over there it has to slow down for manatees.', good: zone, long: 6500 });
    if (!ride.on) this.wait = 120 + people.rnd() * 90;
  }
}
