// Snorkelers and their boat. It hangs on a mooring buoy instead of an anchor, and the people in the water keep still when an animal comes close.
import * as THREE from 'three';
import { U } from '../light.js';
import { at, Build, guest, hull, Many, solid, swimmer } from '../props.js';
import { damp } from '../util.js';
import { seaHeight } from '../water.js';

const WHITE = [0.86, 0.87, 0.85];
const LINE = 5; // metres from the buoy to the bow
const LONG = 4.6; // from the middle of the boat to its bow

function boat() {
  const b = new Build();
  hull(b, 1.5, 4.2, LONG, 1.1, WHITE, 0.3);
  b.box(0, 0.78, -0.8, 2.6, 0.08, 6.2, [0.55, 0.58, 0.58]);
  [-0.95, 0.95].forEach((x) => { b.box(x, 1.05, -2.0, 0.42, 0.42, 3.2, [0.16, 0.34, 0.50]); b.box(x * 1.1, 1.75, -0.6, 0.06, 2.0, 0.06, WHITE); b.box(x * 1.1, 1.75, -3.4, 0.06, 2.0, 0.06, WHITE); });
  b.box(0, 1.3, 1.0, 0.8, 1.0, 0.6, WHITE);
  b.box(0, 2.78, -1.8, 2.6, 0.08, 4.4, [0.16, 0.34, 0.50]);
  [-0.35, 0.35].forEach((x) => b.box(x, 0.75, -4.1, 0.36, 0.9, 0.5, [0.10, 0.10, 0.11]));
  for (let i = 0; i < 4; i += 1) b.box(0.95, 0.75 - i * 0.32, -4.3, 0.42, 0.04, 0.1, [0.5, 0.5, 0.5]); // the ladder
  // the flag that says: people in the water, keep away
  b.rod([0, 2.8, -1.4], [0, 4.5, -1.4], 0.02, [0.6, 0.6, 0.6]);
  b.box(0, 4.1, -1.85, 0.02, 0.64, 0.86, [0.75, 0.05, 0.04]);
  b.add(new THREE.BoxGeometry(0.03, 0.15, 1.05), WHITE, at(0, 4.1, -1.85, 0.62));
  guest(b, 0.25, 0.84, 0.3, 0.6, [0.80, 0.72, 0.30], true);
  // the rope to the buoy, and the white buoy with its blue band
  b.rod([0, 0.75, LONG - 0.4], [0, 0.12, LONG + LINE - 0.2], 0.018, [0.75, 0.74, 0.68]);
  b.add(new THREE.SphereGeometry(0.24, 14, 10), WHITE, at(0, 0.1, LONG + LINE));
  b.add(new THREE.CylinderGeometry(0.247, 0.247, 0.09, 14), [0.03, 0.14, 0.52], at(0, 0.12, LONG + LINE));
  return b.done();
}

export default class Divers {
  constructor(people) {
    this.people = people;
    this.boat = solid(boat(), people);
    this.swimmers = new Many(swimmer(false), 4, people, { SWIMS: 1 });
    this.group = [0, 1, 2, 3].map((i) => ({ a: i * 1.7, r: 11 + i * 3.5, v: 0.35, step: i * 2, x: 0, z: 0 }));
    this.yaw = null;
    this.here = null;
  }

  update(dt, time, hour, player) {
    const { people, group, swimmers } = this;
    const [mx, mz] = people.place.moor;
    const far = Math.hypot(player.x - mx, player.z - mz);
    if (this.here === null || far > 90) this.here = hour > 8 && hour < 16.5; // it comes and goes while nobody looks
    const on = this.here && far < 170;
    this.boat.show(on, far < 45);
    if (!on) { swimmers.done(); return; }
    // the boat swings on its rope until the wind comes from ahead
    const { x: wx, y: wz } = U.uWind.value;
    const into = Math.atan2(-wx, -wz);
    if (this.yaw === null) this.yaw = into;
    this.yaw += Math.sin(into - this.yaw) * 0.05 * dt;
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [x, z] = [mx - s * (LONG + LINE), mz - c * (LONG + LINE)];
    const deep = (px, pz) => -people.land.height(px, pz);
    this.boat.mesh.position.set(x, seaHeight(x, z, deep(x, z)) * 0.7, z);
    this.boat.mesh.rotation.set(Math.sin(time * 1.2) * 0.02, this.yaw, Math.sin(time * 0.9) * 0.03, 'YXZ');
    let close = 99;
    group.forEach((g, i) => {
      const d = Math.hypot(player.x - g.x, player.z - g.z);
      close = Math.min(close, d);
      g.v = damp(g.v, d < 8 && player.alive ? 0 : 0.35, 1.5, dt); // eslint-disable-line no-param-reassign
      g.a += (g.v / g.r) * dt * (i % 2 ? 1 : -1); // eslint-disable-line no-param-reassign
      g.step += g.v * dt * 9; // eslint-disable-line no-param-reassign
      g.x = x + Math.sin(g.a) * g.r; g.z = z + Math.cos(g.a) * g.r; // eslint-disable-line no-param-reassign
      swimmers.put(g.x, seaHeight(g.x, g.z, deep(g.x, g.z)) - 0.05, g.z, 1, g.a + (i % 2 ? 1.57 : -1.57), g.step, 0.12 + g.v * 0.7, (i * 0.37) % 1);
      people.crew.push({ x: g.x, y: 0, z: g.z });
    });
    swimmers.done();
    if (!player.alive) return;
    if (Math.min(far, Math.hypot(player.x - x, player.z - z)) < 22) people.on('divers', { say: 'This boat hangs on a buoy. An anchor would crush corals that took a hundred years to grow.', good: true, long: 7000 });
    else if (close < 7) people.on('divers', { say: 'The snorkelers float still and wait. They look, but they touch nothing.', good: true, long: 6000 });
  }
}
