// What people do for animals, and what comes of it after a while: homes that get used, a camera, a small fire, a helper with a bag.
import * as THREE from 'three';
import Fire from '../events/fire.js';
import { U } from '../light.js';
import { Build, Many, person } from '../props.js';
import { clamp, damp, lerp, smooth, TAU } from '../util.js';
import { look, near } from './react.js';
import { FLOWERS } from '../species.js';
import { an, led, the, warm } from './who.js';

const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const FAR = { x: 1e9, z: 1e9, y: 0, yaw: 0, v: 0, alive: false, hero: {}, grace: 9 }; // the fire asks for a player; here nobody has to be warned
/* eslint-disable no-param-reassign */

/** A bat of 25 cm, belly down and head to +z. Its wings turn about the height that a person's legs do. */
function bat() {
  const b = new Build();
  const fur = [0.055, 0.035, 0.022];
  const y = 0.86;
  b.add(new THREE.SphereGeometry(0.022, 8, 6), fur, new THREE.Matrix4().makeScale(0.85, 0.8, 1.7).setPosition(0, y, 0));
  b.add(new THREE.SphereGeometry(0.013, 7, 5), fur, new THREE.Matrix4().setPosition(0, y + 0.004, 0.042));
  [1, -1].forEach((s) => {
    b.add(new THREE.ConeGeometry(0.006, 0.016, 4), fur, new THREE.Matrix4().setPosition(s * 0.008, y + 0.018, 0.042));
    const wing = new THREE.BufferGeometry();
    const rim = [[0.012, 0.022], [0.03, 0.04], [0.145, 0.004], [0.108, -0.012], [0.092, -0.038], [0.068, -0.024], [0.05, -0.05], [0.03, -0.034], [0.012, -0.04]].map(([x, z]) => [z, y, s * x]); // turned by a quarter, so that the swing of a leg is the beat of a wing
    const wrist = [0.052, y + 0.004, s * 0.055];
    wing.setAttribute('position', new THREE.Float32BufferAttribute(rim.slice(1).flatMap((r, i) => [...wrist, ...rim[i], ...r]), 3));
    wing.computeVertexNormals();
    b.add(wing, [0.03, 0.02, 0.016], null, s);
  });
  return b.done(THREE.InstancedBufferGeometry);
}

/** Up to the box, in, and back to the water after a while. */
function* moveIn(w, c, t) {
  yield* look(c, t, 0.8);
  if (!(yield* near(w, c, t, 0.4, 1.2))) { t.t = 0; return; } // no way to it: another try later
  c.tucked = true;
  const [x, y, z] = [c.x, c.y, c.z];
  const roof = { x: t.x, y: t.y + 2.52, z: t.z };
  const hop = function* hop(a, b, s) { for (let u = 0; u < 1;) { const dt = yield; u += dt / s; const k = clamp(u); Object.assign(c, { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) + 0.5 * Math.sin(Math.PI * k), z: lerp(a.z, b.z, k), v: 0, goal: null, state: 'idle', t: 9, pitch: -0.5 * Math.sin(Math.PI * k) }); } };
  yield* hop({ x, y, z }, roof, 1.1);
  for (let s = 0; s < 4;) { s += yield; Object.assign(c, { ...roof, v: 0, goal: null, state: 'idle', t: 9 }); }
  t.used = true; w.stale = true;
  w.count('nests', c.s.id);
  w.tell('nest', t, c, 'A wood duck has moved into the nest box. High up behind its metal cone, the eggs are safe from raccoons.');
  c.air = true;
  for (let s = 0; s < 25;) { s += yield; Object.assign(c, { x: t.x, y: t.y - 6, z: t.z, v: 0, goal: null, state: 'idle', t: 9 }); } // on the eggs
  c.air = false;
  yield* hop(roof, { x, y, z }, 1.2);
}

export default class Helps {
  constructor(w) {
    this.w = w;
    this.staff = new Many(person(), 6, w);
    this.bats = new Many(bat(), 30, w);
    [this.staff, this.bats].forEach((m) => m.done());
    this.fire = null;
  }

  // ---- once in a while ----
  tick(t) {
    const { w } = this;
    const { life } = w;
    if (t.id === 'nest_box' && !t.used && t.t > 40 && !w.react.has(t)) { const c = life.all.find((d) => d.s.id === 'wood_duck' && away(d, t) < 45 && w.react.calm(d) && !w.react.busy.has(d)); if (c) w.react.begin(c, t, moveIn); }
    if (t.id === 'bat_house' && !t.used && t.t > 60 && U.uDay.value < 0.5) { t.used = true; w.count('nests', 'bats'); w.tell('nest', t, null, 'Bats have moved into the bat house. Now they fly out for the night and hunt insects.'); }
    if (t.id === 'osprey_platform' && !t.bird && t.t > 30 && life.hour > 7 && life.hour < 19) { t.bird = life.all.find((c) => c.s.id === 'osprey' && !led(c) && c.state !== 'dive' && away(c, t) < 150 && !w.all.some((o) => o.bird === c)) ?? null; }
    if (t.id === 'camera') life.all.forEach((c) => { if (warm(c.s) && !c.air && away(c, t) < 7 && !w.tally.photos[c.s.id]) { w.count('photos', c.s.id); w.tell('photo', t, c, `Click! The camera has a picture of ${an(c.s.id)}.`); } });
    if (t.k.grows && t.s < 1) {
      const before = Math.round(t.s * 5);
      t.s = Math.min(1, 0.3 + (t.t / 60) * 0.7);
      if (Math.round(t.s * 5) !== before) w.stale = true; // its body has five sizes
      if (t.s >= 1) { w.count('grown', t.id); w.tell('grown', t, null, t.id === 'coral_tree' ? 'The coral pieces have grown. Divers can plant them on the reef now.' : 'Young oysters have settled on the shells, and the reef has grown.'); }
    }
  }

  // ---- the osprey builds and sits ----
  osprey(t, dt) {
    const { w } = this;
    const c = t.bird;
    if (!c.alive || !w.life.all.includes(c)) { t.bird = null; return; }
    if (c.state === 'dive' || led(c)) { t.sits = 0; return; }
    const top = t.y + 6.42;
    Object.assign(c.centre, { x: t.x, z: t.z }); // it circles over its nest
    c.wide = damp(c.wide, 13, 0.3, dt);
    if (t.s < 1) {
      const before = Math.floor(t.s * 10);
      if (away(c, t) < 30) t.s = Math.min(1, t.s + dt / 45); // stick by stick
      if (Math.floor(t.s * 10) !== before) w.stale = true;
      if (t.s >= 1) { w.count('nests', 'osprey'); w.tell('nest', t, c, 'An osprey has built its nest of sticks on the platform. The pair may use it again for years.'); }
      return;
    }
    t.sits = (t.sits ?? 0) - dt;
    if (t.sits < -25) t.sits = w.rnd.range(40, 90); // off to fish for a while, then back
    if (t.sits > 0) {
      const d = Math.hypot(t.x - c.x, top - c.y, t.z - c.z);
      if (c.air && d > 0.6) { const k = Math.min(1, (6 * dt) / d); c.x += (t.x - c.x) * k; c.y += (top - c.y) * k; c.z += (t.z - c.z) * k; c.yaw = Math.atan2(t.x - c.x, t.z - c.z); c.pitch = 0; return; }
      Object.assign(c, { air: false, x: t.x, y: top, z: t.z, pitch: 0, roll: 0, v: 0, yaw: t.yaw + 0.6 * Math.sin(w.time * 0.11) }); w.life.play(c, 'idle');
    } else if (!c.air) Object.assign(c, { air: true, state: 'idle' });
  }

  // ---- fire ----
  /** Dry ground, dry weather and daylight, as for a real crew. */
  burnFits(x, z) {
    const { w } = this;
    const { hour = 12 } = w;
    if ((this.fire && !this.fire.over) || w.life?.fire) return 'One burn at a time is enough.';
    if (hour < 9 || hour > 17) return 'A crew burns only by day.';
    if (U.uWet.value > 0.35 || U.uRain.value > 0.05) return 'It is too wet to burn today.';
    this.oven ??= this.make();
    let [share, line] = [0, 0];
    for (let k = 0; k < 49; k += 1) if (this.oven.burns(x + ((k % 7) - 3) * 7, z + (Math.floor(k / 7) - 3) * 7)) share += 1 / 49;
    const { x: wx, y: wz } = U.uWind.value;
    for (let s = -23; s < 24; s += 2) if (this.oven.burns(x - wx * 34 - wz * s, z - wz * 34 + wx * s)) line += 1 / 24; // where fire.js lets the crew light it
    return (share > 0.35 && line > 0.25) || 'There is not enough dry grass and brush here to burn.';
  }

  make() {
    const { w } = this;
    return new Fire({ view: w.view, group: w.group, casters: w.casters, lines: [], land: w.land, rnd: w.rnd, threat: null, on: (what, d) => { if (what === 'hear') w.on(what, d); }, stand: (x, z, yaw, { step, swing, tone }) => this.staff.put(x, w.land.height(x, z), z, 1, yaw, step, swing, tone) });
  }

  light(t) {
    const { x, y } = U.uWind.value;
    this.fire = this.oven ??= this.make();
    this.fire.close();
    this.fire.light({ x: t.x, z: t.z }, x, y);
    Object.assign(this.fire, { told: {}, near: false, over: false, thing: t });
    if (this.fire.cells.length < 250) { this.put(); this.w.tell('burn', t, null, 'The ground is too damp here, and the fire goes out by itself.'); return; }
    this.w.tell('burn', t, null, 'The crew lights a small fire. Animals smell the smoke and step aside.');
  }

  /** Puts the fire out. */
  put() { if (this.fire) { this.fire.close(); this.fire.now = null; this.fire.over = true; this.fire.flames.done(); this.fire.smoke.done(); } }

  burn(dt, time, hour) {
    const { w, fire } = this;
    if (!fire || fire.now === null) return;
    fire.update(dt, time, hour, FAR, w.life);
    const { thing: t } = fire;
    if (fire.over || fire.now < fire.last + 14) return;
    fire.over = true;
    // fresh green from the ash
    const small = w.place.plants.filter((p) => p.gap && p.gap < 2.6 && !p.float && !p.flow);
    const fresh = small.filter((p) => FLOWERS.includes(p.id) || /grass/.test(p.id));
    t.fresh = [];
    for (let i = 0; i < 26 && fresh.length; i += 1) {
      const at = w.land.find(w.rnd, t.x, t.z, 0, 26, (h, x, z) => fire.since(x, z) > 0, 12);
      const p = w.rnd.pick(fresh);
      if (at && w.plants.fits({ native: p.id }, at.x, at.z) === true) t.fresh.push({ e: w.plants.add(p.id, at.x, at.z, w.rnd() * TAU, 1, 0), k: 0 });
    }
    w.count('grown', 'burn');
    w.tell('grown', t, null, 'The fire is out. Fresh green shoots come up from the ash, good food for many animals.');
  }

  // ---- the helper with the bag ----
  clean(t, dt) {
    const { w } = this;
    t.job = t.job && w.all.includes(t.job) ? t.job : w.all.filter((o) => (o.k.group === 'strange' || o.k.bad) && Math.hypot(o.x - t.home.x, o.z - t.home.z) < 30 && w.land.height(o.x, o.z) > -0.9).sort((a, b) => away(a, t) - away(b, t))[0];
    const goal = t.job ?? t.out;
    const d = away(t, goal);
    const goes = d > (t.job ? 0.55 + t.job.k.r : 0.3);
    t.v = damp(t.v ?? 0, goes ? 1.15 : 0, 5, dt);
    if (goes) { t.yaw = Math.atan2(goal.x - t.x, goal.z - t.z); t.x += Math.sin(t.yaw) * t.v * dt; t.z += Math.cos(t.yaw) * t.v * dt; w.land.clearOf(t, 0.25); t.bends = 0; t.walks = (t.walks ?? 0) + dt; } else if (t.job) {
      t.bends = (t.bends ?? 0) + dt;
      if (t.bends > 2.2) { w.take(t.job); w.tell('clean', t, null, `The volunteer puts the ${t.job.name} into the pack.`); t.job = null; t.bends = 0; t.walks = 0; }
    } else { w.remove(t); return; }
    if (t.walks > 45) { if (t.job) { t.walks = 0; t.job = null; t.home = { x: 1e9, z: 1e9 }; } else { w.remove(t); return; } } // no way through
    t.y = Math.max(w.land.height(t.x, t.z), -0.9);
    this.staff.put(t.x, t.y, t.z, 1, t.yaw, w.time * 7, 0.55 * smooth(0, 0.8, t.v), 0.5);
  }

  update(dt, time, hour) {
    const { w } = this;
    w.all.forEach((t) => {
      if (t.bird) this.osprey(t, dt);
      if (t.id === 'cleanup') this.clean(t, dt);
      if (t.fresh) t.fresh.forEach((f) => { if (f.k < 1) { const k = Math.min(1, f.k + dt / 40); if (Math.floor(k * 40) !== Math.floor(f.k * 40)) w.plants.size(f.e, k); f.k = k; } });
      if (t.id === 'bat_house' && t.used && (hour > 18.6 || hour < 6)) this.fly(t, time);
    });
    this.burn(dt, time, hour);
    this.staff.done();
    this.bats.done();
  }

  /** Each bat on a wild round of its own, back past the house now and then. */
  fly(t, time) {
    for (let i = 0; i < 12; i += 1) {
      const u = time * (0.5 + 0.05 * i) + i * 2.4;
      const at = (v) => { const r = 5 + 4 * Math.sin(v * 0.73 + i); return [t.x + Math.sin(v) * r + 1.6 * Math.sin(v * 2.9), t.y + 4.6 + 2.2 * Math.sin(v * 1.31 + i * 1.7) + 0.5 * Math.sin(v * 4.1), t.z + Math.cos(v * 1.1) * r + 1.4 * Math.cos(v * 3.3)]; };
      const [[x, y, z], [x2, , z2]] = [at(u), at(u + 0.03)];
      this.bats.put(x, y - 0.86, z, 1, Math.atan2(x2 - x, z2 - z), time * 48 + i, 0.75, 0.5);
    }
  }

  /** People on foot keep animals at a distance, and the fire does. */
  scare(c) {
    const f = this.fire?.now >= 0 && !this.fire.over ? this.fire.flees(c) : null;
    if (f || c.s.fearless) return f;
    return this.w.all.find((t) => t.id === 'cleanup' && away(t, c) < (c.s.sight ?? 4) * 0.35) ?? null;
  }

  take(t) {
    if (this.fire?.thing === t) this.put();
    t.fresh?.forEach((f) => this.w.plants.drop(f.e));
    if (t.bird && !t.bird.air) Object.assign(t.bird, { air: true, state: 'idle' });
  }

  close() { this.put(); }
}

/** What the wrong food does, bite by bite. */
export function fed(w, t, c) {
  w.count('fed', t.id);
  if (t.id === 'gator_food' && /alligator|crocodile/.test(c.s.id)) {
    c.meals = (c.meals ?? 0) + 1;
    if (c.meals < 2) { w.tell('fed', t, c, `${the(c)} takes the chicken. Now it begins to link people with food.`); return; }
    w.tell('fed', t, c, `${the(c)} comes right up for more. It is not afraid of people any longer.`);
    w.later(20, () => {
      if (!c.alive || c.safe || c.drive || !w.life.all.includes(c)) return;
      w.count('hurt', c.s.id);
      w.tell('gone', t, c, `Somebody called for help: t${the(c).slice(1)} came too close to people. A trapper had to take it away, and it will not come back.`);
      c.alive = false;
      w.life.all.splice(w.life.all.indexOf(c), 1);
    });
    return;
  }
  if (t.id === 'bread') {
    const crowd = w.life.all.filter((o) => o !== c && o.s.kind !== 'fish' && !o.air && away(o, t) < 6).length;
    if (t.said && crowd >= 2 && !t.sick) { t.sick = true; w.count('hurt', c.s.id); w.tell('sick', t, c, 'The bread has brought many animals close together. That is how they make each other sick.'); return; }
    if (!t.said) { t.said = true; w.tell('eat', t, c, `${the(c)} fills up on bread. There is almost nothing in it that it needs.`); }
    return;
  }
  if (!t.said) { t.said = true; w.tell('eat', t, c, `${the(c)} found the ${t.name}.`); }
}
