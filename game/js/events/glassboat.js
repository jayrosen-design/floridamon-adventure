// A boat with a glass floor: slow, quiet, with visitors under a roof. It waits for animals and never hurts one.
import { Build, guest, hull, Ride, solid } from '../props.js';
import { seaHeight } from '../water.js';

const SHIRTS = [[0.62, 0.16, 0.12], [0.12, 0.30, 0.46], [0.80, 0.72, 0.30], [0.75, 0.75, 0.70], [0.18, 0.40, 0.22], [0.70, 0.38, 0.12]];
const WHITE = [0.84, 0.85, 0.82];
const GLASS = [0.10, 0.20, 0.24];

/** Silver Springs: long and low, benches along both sides, the captain in front. */
function spring() {
  const b = new Build();
  hull(b, 1.4, 5, 5.4, 0.8, WHITE, 0.12);
  b.box(0, 0.40, -0.6, 2.72, 0.07, 8.8, [0.10, 0.30, 0.22]);
  b.box(0, 0.47, -0.8, 0.9, 0.08, 6.4, GLASS); // the window in the floor
  [-1.28, 1.28].forEach((x) => { b.box(x, 0.68, -0.8, 0.07, 0.5, 7.8, WHITE); [-4.4, -2.2, 0, 2.2].forEach((z) => b.box(x, 1.45, z, 0.06, 1.6, 0.06, WHITE)); });
  b.box(0, 2.26, -1.0, 3.0, 0.09, 8.2, WHITE);
  b.box(0, 2.18, -1.0, 3.04, 0.10, 8.24, [0.10, 0.34, 0.24]);
  for (let i = 0; i < 9; i += 1) if (i % 4 !== 2) guest(b, i % 2 ? 0.92 : -0.92, 0.72, -4.1 + i * 0.75, i % 2 ? -1.4 : 1.4, SHIRTS[i % 6]);
  guest(b, 0, 0.62, 3.1, 0, [0.80, 0.80, 0.76]);
  return b.done();
}

/** Key Largo: a wide boat with two hulls and a sun deck, for deep water. */
function reef() {
  const b = new Build();
  [-1.9, 1.9].forEach((x) => hull(b, 0.62, 7, 7.6, 1.5, WHITE, 0.35, x));
  b.box(0, 1.15, -0.8, 5.0, 0.14, 12.2, WHITE);
  b.box(0, 1.85, -1.4, 4.4, 1.3, 9, WHITE);
  b.box(0, 2.02, -1.4, 4.46, 0.62, 8.2, GLASS);
  b.box(0, 2.55, -1.2, 5.0, 0.1, 11, WHITE);
  b.box(0, 3.1, 3.0, 2.2, 1.0, 1.6, WHITE);
  b.box(0, 3.24, 3.06, 2.26, 0.42, 1.62, GLASS);
  [-2.4, 2.4].forEach((x) => { b.box(x, 3.3, -1.8, 0.04, 0.04, 8.6, [0.6, 0.62, 0.62]); [-6, -4, -2, 0, 2.4].forEach((z) => b.box(x, 2.95, z, 0.04, 0.8, 0.04, [0.6, 0.62, 0.62])); });
  for (let i = 0; i < 8; i += 1) guest(b, i % 2 ? 1.9 : -1.9, 2.62, -5.2 + i * 0.95, i % 2 ? 1.5 : -1.5, SHIRTS[(i * 5) % 6], i % 3 === 0);
  return b.done();
}

export default class GlassBoat {
  constructor(people) {
    this.people = people;
    this.sea = Boolean(people.place.open);
    Object.assign(this, this.sea ? { wide: 2.8, long: 8, far: 105, fast: 3, say: 'A glass-bottom boat. The people look down at the reef and leave everything where it is.' } : { wide: 1.6, long: 5.6, far: 62, fast: 1.9, say: 'A glass-bottom boat glides over the spring. It runs on electricity, and through its floor people see your world.' });
    this.boat = solid(this.sea ? reef() : spring(), people);
    this.ride = new Ride(people.place.lane);
    this.wait = 25 + people.rnd() * 45;
    this.lap = 0;
  }

  update(dt, time, hour, player) {
    const { ride, people, boat } = this;
    if (!ride.on) {
      this.wait -= dt;
      if (this.wait > 0 || hour < 9 || hour > 16.8) return;
      this.wait = 20;
      if (ride.nearest(player).off < 90) ride.call(player, this.far, this.fast);
      return;
    }
    // it stops for an animal at the surface in front of it, and waits
    const held = player.alive && !player.under && ride.blocked(player, this.wide + 0.6, this.long + 7);
    ride.step(dt, held ? 0 : this.fast, held ? 2 : 0.7);
    if (player.alive && player.y > -1 && player.y < 2) ride.aside(player, this.wide, this.long);
    const { x, z, yaw } = ride;
    const y = people.place.water.waves ? seaHeight(x, z, -people.land.height(x, z)) * 0.6 : 0;
    const d = Math.hypot(player.x - x, player.z - z);
    boat.show(ride.on, d < 45);
    boat.mesh.position.set(x, y, z);
    boat.mesh.rotation.set(Math.sin(time * 1.1) * 0.006, yaw, Math.sin(time * 0.8) * 0.012, 'YXZ');
    people.crew.push({ x, y: 1, z });
    this.lap -= dt;
    if (this.lap <= 0) {
      this.lap = 0.5;
      people.on('hear', { x, z, reach: 45, from: 420, to: 260, q: 0.7, long: 0.7, loud: 0.14, attack: 0.25 }); // water along the hull
      if (this.sea) people.on('hear', { x, z, reach: 70, type: 'lowpass', from: 120, to: 110, q: 1.2, long: 0.8, loud: 0.3, attack: 0.3 });
      if (ride.v > 0.6) [-1, 1].forEach((s) => people.on('wake', { x: x + Math.cos(yaw) * s * this.wide * 0.8 - Math.sin(yaw) * this.long * 0.8, z: z - Math.sin(yaw) * s * this.wide * 0.8 - Math.cos(yaw) * this.long * 0.8, soft: true }));
    }
    if (d < 32) people.on('glassboat', { say: held ? 'The captain sees you and stops. Take your time.' : this.say, good: true, long: 6500 });
    if (!ride.on) this.wait = 130 + people.rnd() * 90;
  }
}
