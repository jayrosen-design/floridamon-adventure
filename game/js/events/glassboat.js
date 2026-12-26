// A boat with a glass floor: slow, quiet, with visitors under a roof. It waits for animals and never hurts one.
import { Build, guest, hull, Ride, solid } from '../props.js';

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

export default class GlassBoat {
  constructor(people) {
    this.people = people;
    Object.assign(this, { wide: 1.6, long: 5.6, far: 62, fast: 1.9, say: 'A glass-bottom boat glides over the spring. It runs on electricity, and through its floor people see your world.' });
    this.boat = solid(spring(), people);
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
    const d = Math.hypot(player.x - x, player.z - z);
    boat.show(ride.on, d < 45);
    boat.mesh.position.set(x, 0, z);
    boat.mesh.rotation.set(Math.sin(time * 1.1) * 0.006, yaw, Math.sin(time * 0.8) * 0.012, 'YXZ');
    people.crew.push({ x, y: 1, z });
    this.lap -= dt;
    if (this.lap <= 0) {
      this.lap = 0.5;
      people.on('hear', { x, z, reach: 45, from: 420, to: 260, q: 0.7, long: 0.7, loud: 0.14, attack: 0.25 }); // water along the hull
      if (ride.v > 0.6) [-1, 1].forEach((s) => people.on('wake', { x: x + Math.cos(yaw) * s * this.wide * 0.8 - Math.sin(yaw) * this.long * 0.8, z: z - Math.sin(yaw) * s * this.wide * 0.8 - Math.cos(yaw) * this.long * 0.8, soft: true }));
    }
    if (d < 32) people.on('glassboat', { say: held ? 'The captain sees you and stops. Take your time.' : this.say, good: true, long: 6500 });
    if (!ride.on) this.wait = 130 + people.rnd() * 90;
  }
}
