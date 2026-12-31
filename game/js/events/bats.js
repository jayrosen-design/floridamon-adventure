// The bat houses of Gainesville: barns on tall posts with no floor, the field round them, and the street next door with its lamps. After sunset the bats stream out over the heads of the people who wait at the fence, before dawn they come home.
// A place gives houses: [{ x, z, w, d, floor, eaves, knee, inset, ridge, vents, band }], in metres and measured up from the ground; ways: how the bats leave each of them (x, height over the water, z); pen, fence: lines of wire and wood; seats, flats, street: { lamps: [from, to] along the road }.
import * as THREE from 'three';
import { CHUNK, HALF } from '../land.js';
import { at, Build, LAMPS, Ride, solid } from '../props.js';
import { SPECIES } from '../species.js';
import { clamp, damp, turnTo } from '../util.js';
import { boards, outside } from '../ways/bat.js';
import { lamplight, Stream } from './stream.js';

const WHITE = [0.66, 0.65, 0.60];
const TIN = [0.52, 0.54, 0.55];
const BLACK = [0.025, 0.025, 0.028];
const POLE = [0.185, 0.165, 0.115];
const PLY = [0.105, 0.075, 0.048];
const FUR = [0.060, 0.042, 0.030];
const BROWN = [0.105, 0.062, 0.036];
const STEEL = [0.30, 0.31, 0.31];
export const LEAVE = [0.2, 0.75, 1.4]; // hours after sunset: the first bats, the end of the crowd, the last ones. The day of the game runs faster than a real one, so the stream takes a little longer by its clock
export const HOME = [-1.6, -0.75, -0.5]; // hours before sunrise: the same on the way back

/** A flat piece with corners in order. */
function face(b, points, colour) {
  const p = points.slice(2).flatMap((c, i) => [...points[0], ...points[i + 1], ...c]);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  g.computeVertexNormals();
  b.add(g, colour);
}

/** One bat house: poles, white boards, a bent tin roof, and dark boards inside, side by side, with the sleepers at their lower edge. */
function barn(b, h, y, rnd) {
  const { x, z, w, d, floor, eaves, knee, inset, ridge } = h;
  const [a, c] = [w / 2, d / 2];
  // eight poles, with a frame of beams on them
  [-1, 1].forEach((i) => [-1, 0, 1].forEach((k) => b.rod([x + i * (a - 0.16), y - 0.3, z + k * (c - 0.16)], [x + i * (a - 0.16), y + eaves, z + k * (c - 0.16)], 0.165, POLE)));
  [-1, 1].forEach((k) => b.rod([x, y - 0.3, z + k * (c - 0.16)], [x, y + eaves, z + k * (c - 0.16)], 0.165, POLE));
  [-1, 1].forEach((i) => { b.box(x + i * (a - 0.02), y + floor + 0.12, z, 0.09, 0.28, d + 0.1, h.band ? BROWN : WHITE); b.box(x, y + floor + 0.12, z + i * (c - 0.02), w + 0.1, 0.28, 0.09, h.band ? BROWN : WHITE); });
  // walls
  const out = [[-a, floor + 0.2], [a, floor + 0.2], [a, eaves], [a - inset, knee], [0, ridge], [inset - a, knee], [-a, eaves]];
  [1, -1].forEach((k) => {
    face(b, (k > 0 ? out : [...out].reverse()).map(([px, py]) => [x + px, y + py, z + k * c]), WHITE);
    face(b, [[k * a, floor + 0.2, k * c], [k * a, floor + 0.2, -k * c], [k * a, eaves, -k * c], [k * a, eaves, k * c]].map(([px, py, pz]) => [x + px, y + py, z + pz]), WHITE);
    // the joints of the upright boards
    const top = (px) => { const s = a - Math.abs(px); return s < inset ? eaves + ((knee - eaves) * s) / inset : knee + ((ridge - knee) * (s - inset)) / (a - inset); };
    for (let px = -a + 0.41; px < a - 0.1; px += 0.41) b.box(x + px, y + (floor + 0.2 + top(px)) / 2, z + k * (c + 0.012), 0.03, top(px) - floor - 0.24, 0.025, [0.50, 0.49, 0.45]);
    // black edges, a bat in black, two vents
    out.slice(2).forEach(([px, py], i, l) => { if (!l[i + 1]) return; const [qx, qy] = l[i + 1]; b.rod([x + px, y + py + 0.03, z + k * (c + 0.2)], [x + qx, y + qy + 0.03, z + k * (c + 0.2)], 0.06, BLACK); });
    const [by, bz, s] = [y + eaves + (h.vents ? 0.85 : 1.2), z + k * (c + 0.05), 0.8];
    const sign = (points) => [1, -1].forEach((m) => face(b, points.map(([px, py]) => [x + px * s * m, by + py * s, bz]), BLACK));
    sign([[0.62, 0.40], [1.32, 0.02], [0.96, 0.08], [0.80, -0.18], [0.56, 0.0], [0.36, -0.24], [0.06, -0.16], [0.06, 0.14]]);
    sign([[0, 0.24], [0.11, 0.12], [0.08, -0.2], [0, -0.42]]);
    sign([[0.01, 0.2], [0.11, 0.38], [0.12, 0.1]]);
    if (h.vents) [-1, 1].forEach((m) => { b.box(x + m * a * 0.52, y + eaves + 1.25, z + k * (c + 0.03), 0.62, 0.9, 0.07, BLACK); for (let i = 0; i < 6; i += 1) b.box(x + m * a * 0.52, y + eaves + 0.9 + i * 0.14, z + k * (c + 0.07), 0.48, 0.05, 0.04, [0.42, 0.42, 0.40]); });
  });
  // the roof, with a seam every half a metre
  const over = c + 0.24;
  const slope = [[-a - 0.14, eaves - 0.14], [inset - a, knee + 0.05], [0, ridge + 0.05], [a - inset, knee + 0.05], [a + 0.14, eaves - 0.14]];
  for (let i = 1; i < slope.length; i += 1) {
    const [[px, py], [qx, qy]] = [slope[i - 1], slope[i]];
    face(b, [[px, py, over], [qx, qy, over], [qx, qy, -over], [px, py, -over]].map(([u, v, t]) => [x + u, y + v, z + t]), TIN);
    const long = Math.hypot(qx - px, qy - py);
    for (let t = -over; t <= over + 0.01; t += over / 7) b.add(new THREE.BoxGeometry(long, 0.045, 0.03), [0.45, 0.47, 0.48], at(x + (px + qx) / 2, y + (py + qy) / 2 + 0.02, z + t, 0, 0, Math.atan2(qy - py, qx - px)));
  }
  // inside
  boards(h).forEach((px) => {
    b.box(px, y + floor + 0.42, z, 0.022, 0.84, d - 0.24, PLY);
    for (let k = 0; k < 7; k += 1) { const side = rnd() < 0.5 ? 1 : -1; b.add(new THREE.OctahedronGeometry(1, 0), FUR, new THREE.Matrix4().makeScale(0.022, 0.055, 0.024).setPosition(px + side * 0.03, y + floor + 0.012, z + rnd.range(-0.45, 0.45) * d)); }
  });
  face(b, [[-a, floor + 0.85, -c], [a, floor + 0.85, -c], [a, floor + 0.85, c], [-a, floor + 0.85, c]].map(([px, py, pz]) => [x + px, y + py, z + pz]), BLACK);
}

/** Posts at equal distances along a line, each with the way to the next one. */
function posts(points, gap) {
  const out = [];
  points.slice(1).forEach(([bx, bz], i) => { const [ax, az] = points[i]; const long = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.round(long / gap)); for (let k = 0; k < n; k += 1) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]); });
  return [...out, points.at(-1)];
}

/** A park bench of brown boards that looks to the bats. */
function bench(b, x, y, z, turn) {
  const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  const part = (px, py, pz, w, h, d, colour, lean = 0) => b.add(new THREE.BoxGeometry(w, h, d), colour, m.clone().multiply(at(px, py, pz, lean)));
  [-0.7, 0.7].forEach((px) => { part(px, 0.22, 0.16, 0.06, 0.44, 0.06, BLACK); part(px, 0.42, -0.22, 0.06, 0.88, 0.06, BLACK, -0.16); part(px, 0.42, 0, 0.06, 0.05, 0.46, BLACK); });
  [0.16, 0.02, -0.12].forEach((pz) => part(0, 0.46, pz, 1.75, 0.035, 0.115, BROWN));
  [0.62, 0.78].forEach((py) => part(0, py, -0.21 - (py - 0.46) * 0.16, 1.75, 0.115, 0.035, BROWN, -0.16));
}

/** A block of flats among the trees: two floors, a low roof, and windows that shine at night. */
function flat(b, [x, z, w, d], y, rnd) {
  b.box(x, y + 2.6, z, w, 6, d, [0.27, 0.15, 0.10]);
  b.add(new THREE.CylinderGeometry(0.42, 0.74, 1.7, 4, 1), [0.16, 0.15, 0.14], new THREE.Matrix4().makeScale(w * 0.99, 1, d * 1.06).multiply(at(0, 0, 0, 0, Math.PI / 4)).setPosition(x, y + 6.4, z));
  for (let k = 0; k < 2; k += 1) for (let i = -w / 2 + 2; i < w / 2 - 1; i += 2.6) [1, -1].forEach((s) => b.box(x + i, y + 1.6 + k * 2.8, z + (s * d) / 2, 1.1, 1.25, 0.06, rnd() < 0.55 ? [2.5, 2.05, 1.62] : [0.06, 0.08, 0.10]));
}

export default class Bats {
  constructor(people) {
    this.people = people;
    const { place, land, view, rnd } = people;
    const { houses, ways, pen, fence, seats, flats, street } = place;
    const low = view.quality?.name === 'low';
    this.ground = houses.map((h) => land.height(h.x, h.z));
    this.mid = { x: houses.reduce((s, h) => s + h.x, 0) / houses.length, z: houses.reduce((s, h) => s + h.z, 0) / houses.length };
    // the houses in their pen of wire
    const b = new Build();
    houses.forEach((h, i) => barn(b, h, this.ground[i], rnd));
    pen.forEach((line) => { const list = posts(line, 3); list.forEach(([x, z], i) => { const y = land.height(x, z); b.rod([x, y - 0.1, z], [x, y + 1.55, z], 0.03, STEEL); if (!i) return; const [px, pz] = list[i - 1]; const py = land.height(px, pz); [0.08, 0.55, 1.02, 1.5].forEach((up) => b.rod([px, py + up, pz], [x, y + up, z], up > 1.4 ? 0.02 : 0.006, STEEL)); }); });
    this.barns = solid(b.done(), people, {});
    // a brown fence of three rails along the sidewalk, benches, lamps
    const f = new Build();
    const list = posts(fence, 2.4);
    list.forEach(([x, z], i) => {
      const y = land.height(x, z);
      const turn = Math.atan2(...((q, p) => [q[0] - p[0], q[1] - p[1]])(list[Math.min(i + 1, list.length - 1)], list[Math.max(i - 1, 0)]));
      f.box(x, y + 0.55, z, 0.13, 1.25, 0.13, BROWN, turn);
      land.rails.push({ x, y: y + 1.22, z, rail: true });
      if (!i) return;
      const [px, pz] = list[i - 1];
      const py = land.height(px, pz);
      const [mx, mz, long] = [(x + px) / 2, (z + pz) / 2, Math.hypot(x - px, z - pz)];
      const m = (up, w, h) => f.add(new THREE.BoxGeometry(w, h, long + 0.02), BROWN, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-Math.atan2(y - py, long), Math.atan2(x - px, z - pz), 0, 'YXZ')).setPosition(mx, (y + py) / 2 + up, mz));
      [0.36, 0.70, 1.02].forEach((up) => m(up, 0.045, 0.14));
      m(1.19, 0.19, 0.04);
    });
    this.seats = seats.map(([x, z]) => ({ x, z, yaw: Math.atan2(this.mid.x - x, this.mid.z - z) }));
    this.seats.forEach(({ x, z, yaw }) => bench(f, x, land.height(x, z), z, yaw));
    this.wood = solid(f.done(), people, {});
    const s = new Build();
    const lamps = [];
    const line = new Ride(place.road);
    for (let d = 0; d < line.long; d += street.lamps) {
      const [x, z] = line.spot(d);
      if (Math.max(Math.abs(x), Math.abs(z)) < 330) {
        const [[ax, az], [bx, bz]] = [line.spot(Math.max(0, d - 2)), line.spot(d + 2)];
        const long = Math.hypot(bx - ax, bz - az);
        const [nx, nz] = [-(bz - az) / long, (bx - ax) / long]; // to the side of the lake
        const off = street.half + 1.2;
        const [px, pz] = [x + nx * off, z + nz * off];
        const y = land.height(px, pz);
        s.rod([px, y - 0.2, pz], [px, y + 6.4, pz], 0.065, BLACK);
        s.rod([px, y + 6.35, pz], [px - nx * 1.7, y + 6.6, pz - nz * 1.7], 0.035, BLACK);
        s.box(px - nx * 1.9, y + 6.6, pz - nz * 1.9, 0.26, 0.09, 0.62, BLACK, Math.atan2(nx, nz));
        s.box(px - nx * 1.9, y + 6.54, pz - nz * 1.9, 0.18, 0.05, 0.42, [4.2, 3.3, 2.5], Math.atan2(nx, nz));
        lamps.push([px - nx * 1.9, y + 6.5, pz - nz * 1.9]);
        if (Math.max(Math.abs(px), Math.abs(pz)) < HALF) land.rails.push({ x: px, y: y + 6.42, z: pz, rail: true });
      }
    }
    flats.forEach((v) => flat(s, v, land.height(v[0], v[1]), rnd));
    this.street = solid(s.done(), people, {});
    this.street.show(true, false);
    this.light = lamplight(lamps);
    // what a walker cannot pass
    if (!land.poles) { land.poles = true; houses.forEach((h) => [-1, 1].forEach((i) => [-1, 0, 1].forEach((k) => { const [x, z] = [h.x + i * (h.w / 2 - 0.16), h.z + k * (h.d / 2 - 0.16)]; const c = land.chunkAt(Math.floor((x + HALF) / CHUNK), Math.floor((z + HALF) / CHUNK)); if (c) land.solids[c.index].push([x, z, 0.2]); }))); }
    this.stream = new Stream(houses.map((h, i) => [[h.x, this.ground[i] + h.floor - 0.1, h.z], ...ways[i]]), houses.map((h) => [h.w / 2 - 0.3, h.d / 2 - 0.3]), low ? 3000 : 8000);
    people.group.add(this.light, this.stream.mesh);
    this.when = [-1, -1, -1]; // seconds since the first bat, the crowd and the last one left
    this.clock = 0;
    this.sigh = 0;
  }

  /** The crowd leaves in the evening and is back before the morning. Heavy rain and strong wind keep it in. */
  flow(dt, hour, player) {
    const { rise = 6.55, fall = 20.28 } = this.people.view.sky ?? {};
    const home = hour < 12;
    const h = hour - (home ? rise : fall);
    const jump = this.hour === undefined || Math.abs(hour - this.hour) > 0.12; // the day begins here, or somebody turned the clock
    this.hour = hour;
    if ((player.rain ?? 0) > 0.5 && this.when[0] <= 0) { this.stream.show(0, -1, -1, 0, false); return; }
    (home ? HOME : LEAVE).forEach((from, i) => {
      if (h < from) this.when[i] = -1; else this.when[i] = jump || this.home !== home ? (h - from) * 3600 : Math.max(0, this.when[i]) + dt;
    });
    this.home = home;
    this.clock += dt;
    this.stream.show(this.clock, ...this.when, home);
  }

  /** Is the river of bats in the air? */
  get full() { return this.when[0] > 2 && this.when[1] < 0; }

  update(dt, time, hour, player, life) {
    const { people } = this;
    this.flow(dt, hour, player);
    const far = Math.hypot(player.x - this.mid.x, player.z - this.mid.z);
    this.barns.show(true, far < 90);
    this.wood.show(far < 260, far < 90);
    this.light.visible = LAMPS.value > 0.05;
    if (player.air && !player.s?.way?.away) outside(player, people.place.houses, people.land);
    if (this.full) this.rush(dt, player, far);
    this.watchers(time, hour, player);
    this.hunter(dt, player, life);
    if (this.full && far < 120) people.on('bats', { say: 'The bats fly out! Hundreds of thousands can live in these two houses. They hunt insects all night.', good: true, long: 7500 });
    else if (hour > 8 && hour < 18 && far < 34) people.on('bats', { say: 'People built these houses for bats. The bats sleep between the boards, head down, until the evening.', good: true, long: 7000 });
  }

  /** Thousands of wings sound like leaves in the wind. */
  rush(dt, player, far) {
    this.sigh -= dt;
    if (this.sigh > 0 || far > 90) return;
    this.sigh = 0.22;
    this.people.on('hear', { ...this.mid, reach: 95, type: 'bandpass', from: 2600 + Math.random() * 900, to: 1900 + Math.random() * 600, q: 0.7, long: 0.42, loud: 0.13, attack: 0.16 });
  }

  /** Every evening people sit at the fence and look up. */
  watchers(time, hour, player) {
    const { fall = 20.28 } = this.people.view.sky ?? {};
    if (hour < fall - 0.5 || hour > fall + 1.1 || (player.rain ?? 0) > 0.5) return;
    this.seats.slice(0, 5).forEach(({ x, z, yaw }, i) => { const side = i % 2 ? 1.5 : -1.5; const turn = yaw + Math.sin(time * 0.2 + i * 2) * 0.3; if (Math.hypot(player.x - x, player.z - z) < 160) this.people.stand(x + Math.cos(yaw) * side, z - Math.sin(yaw) * side, turn, { tone: (i * 0.37) % 1 }); });
  }

  /** A hawk knows the hour as well. It waits on a high branch, flies through the crowd, and eats what it caught on its branch. */
  hunter(dt, player, life) {
    const { place, land } = this.people;
    const { hawk } = this;
    if (!this.full) { if (hawk) { this.hawk = null; if (life.all.includes(hawk)) { Object.assign(hawk, { drive: null, keep: false, spot: null, state: 'idle', t: 2 }); hawk.s.way.back(life, hawk); } } return; }
    if (hawk || Math.hypot(player.x - this.mid.x, player.z - this.mid.z) > 150 || player.id === 'red_shouldered_hawk') return;
    const [x, y, z] = place.lookout;
    const seat = { x, y: land.height(x, z) + y, z };
    const c = life.add(SPECIES.red_shouldered_hawk, x, z, { keep: true, clip: 'idle' });
    Object.assign(c, seat, { yaw: Math.atan2(this.mid.x - x, this.mid.z - z), wait: 3, to: null, got: false });
    c.drive = (step) => this.lead(step, life, c, seat);
    this.hawk = c;
  }

  lead(dt, life, c, seat) {
    if (!c.to) { // on its branch
      Object.assign(c, { air: false, v: 0, pitch: 0, roll: 0 });
      life.play(c, c.got && c.wait > 3 ? 'eat' : 'idle');
      life.advance(c, dt / life.length(c, c.clip));
      c.wait -= dt;
      if (c.wait <= 0) { const p = this.stream.way[2 + Math.floor(life.rnd() * 2)]; Object.assign(c, { to: { x: p.x, y: p.y, z: p.z }, air: true, back: false }); life.on('fly', c); }
      return;
    }
    const [dx, dy, dz] = [c.to.x - c.x, c.to.y - c.y, c.to.z - c.z];
    const level = Math.hypot(dx, dz);
    c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 2.8 * dt);
    c.v = damp(c.v, c.back ? clamp(level, 1.5, 7) : 11, 2.4, dt);
    c.x += Math.sin(c.yaw) * Math.min(c.v * dt, Math.max(level, 0.05));
    c.z += Math.cos(c.yaw) * Math.min(c.v * dt, Math.max(level, 0.05));
    c.y += clamp((dy / Math.max(level, 0.6)) * Math.max(c.v, 2), -5, 5) * dt;
    c.pitch = damp(c.pitch, clamp(-dy * 0.06, -0.5, 0.5), 5, dt);
    c.roll = damp(c.roll, 0, 3, dt);
    life.play(c, c.back && Math.sin(life.time * 1.2) > 0 ? 'idle' : 'move');
    life.advance(c, dt / (life.herd.kinds[c.s.wings]?.head.clips[c.clip].seconds ?? 1));
    if (level > (c.back ? 0.35 : 1.6) || Math.abs(dy) > 1.6) return;
    if (c.back) Object.assign(c, seat, { to: null, air: false, wait: c.got ? 9 : 5, clip: 'idle', mix: 0 }); else Object.assign(c, { back: true, got: life.rnd() < 0.5, to: seat }); // every second time it misses
  }
}
