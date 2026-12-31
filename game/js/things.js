// Things a caretaker puts into the world: plants, food, help, boats and what does not belong there. What there is stands in things/catalogue.js, how it looks in things/bodies.js, how animals react in things/react.js.
import * as THREE from 'three';
import { U } from './light.js';
import { LAMPS, paint, solid } from './props.js';
import { SPECIES } from './species.js';
import { damp, inText, offLine, random } from './util.js';
import { BODIES } from './things/bodies.js';
import Boats from './things/boats.js';
import { BY_ID, offered } from './things/catalogue.js';
import Helps, { fed } from './things/helps.js';
import Nests, { dusk } from './things/nest.js';
import Plants from './things/plants.js';
import React from './things/react.js';
import { the } from './things/who.js';

const MOST = 60; // things at a time
const KEEP = ['grown', 's', 'left', 'open', 'used', 'dug', 'hatched', 'wide']; // what is remembered of a thing besides its place
const FLOATS = ['bread', 'gator_food'];
const none = () => ({ visits: {}, nests: {}, young: {}, fed: {}, caught: {}, hurt: {}, helped: {}, grown: {}, photos: {}, freed: 0 });
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const bodies = new Map(); // each body is made once

const body = (id, more) => {
  const key = id + JSON.stringify(more);
  if (!bodies.has(key)) { if (bodies.size > 90) bodies.clear(); bodies.set(key, BODIES[id](more).lists()); }
  return bodies.get(key);
};

export default class Things {
  constructor(view, place, seed = 1) {
    Object.assign(this, { view, place, land: view.land, flora: view.flora, rnd: random(seed * 31 + place.seed), time: 0, hour: 12, life: null });
    this.group = new THREE.Group();
    this.casters = new THREE.Group();
    this.on = () => {};
    this.all = [];
    this.tally = none();
    this.waiting = []; // what happens later
    this.stale = false; // whether something still has to be put together again
    this.plants = new Plants(this);
    this.react = new React(this);
    this.boats = new Boats(this);
    this.nests = new Nests(this);
    this.helps = null; // made when the first help is put down
    this.lamps = false;
  }

  /** What can be put into a place. */
  static list(place) { return offered(place).map(({ id, name, group, where, about, does, sources }) => ({ id, name, group, where: where ?? 'any', about, does, sources })); }

  // ---- putting and taking ----
  /** True, or in plain words why this cannot stand here. */
  fits(id, x, z) {
    const { land, place } = this;
    const k = BY_ID[id];
    if (!k || !offered(place).includes(k)) return 'This does not make sense in this place.';
    if (!k.boat && !land.chunkAt(Math.floor((x + 256) / 32), Math.floor((z + 256) / 32))) return 'That is too far out.';
    if (this.all.length >= MOST) return 'There are enough things here. Take one away first.';
    const h = land.height(x, z);
    if (k.boat) return this.boats.fits(k, x, z);
    if (k.where === 'land' && h < 0.03) return 'This needs dry ground.';
    if (k.where === 'water' && h > -0.05) return 'This needs water.';
    if (k.where === 'bottom' && h > -0.12) return 'This has to stand on the ground under water.';
    const [lo, hi] = k.high ?? [-14, 14];
    if (h < lo) return h < 0 ? 'The water is too deep here.' : 'The ground is too low here.';
    if (h > hi) return h > 0 ? 'This has to be closer to the water.' : 'The water is too shallow here.';
    if (k.beach && (x < place.dune + 25 || h < 0.35)) return 'Turtles nest on the open beach, above the high-tide line.';
    if (this.path(x, z) < 1.1) return 'People walk here. Put it beside the path.';
    if (place.road && offLine(place.road, x, z) < 3.4) return 'Cars drive here.';
    if (id === 'nest_cage') { if (!this.all.some((t) => t.id === 'turtle_nest' && Math.hypot(t.x - x, t.z - z) < 1.5)) return 'Put the cage over a turtle nest.'; } else if (this.all.some((t) => !t.k.boat && Math.hypot(t.x - x, t.z - z) < Math.max(0.25, k.r ?? 0.2) + (t.k.r ?? 0.1))) return 'Something is standing here already.';
    if ((k.r ?? 0) > 0 && land.clearOf({ x, z }, k.r)) return 'A tree is in the way.';
    if (id === 'burn') return this.help().burnFits(x, z);
    return k.native ? this.plants.fits(k, x, z) : true;
  }

  /** How far the nearest boardwalk or path is. */
  path(x, z) { const s = this.plants.square(x, z); return s ? Math.min(...this.land.walks.map((w) => offLine(w, s.x, s.z)), 99) : 99; }

  help() { this.helps ??= new Helps(this); return this.helps; }

  /** Puts something down and gives it back, or null where it does not fit. */
  put(id, x, z, yaw = 0) { return this.fits(id, x, z) === true ? this.set({ id, x, z, yaw }) : null; }

  set({ id, x, z, yaw, t = 0, ...more }) {
    const { land } = this;
    const k = BY_ID[id];
    const one = { id, x, z, y: 0, yaw, t }; // eslint-disable-line no-shadow
    const nest = id === 'nest_cage' && this.all.find((o) => o.id === 'turtle_nest' && Math.hypot(o.x - x, o.z - z) < 1.5);
    if (nest) Object.assign(one, { x: nest.x, z: nest.z, yaw: nest.yaw });
    Object.defineProperty(one, 'k', { value: k }); // the entry in the catalogue
    Object.assign(one, { name: inText(k.name), grown: 0, s: k.weed ? 0.35 : k.grows ? 0.3 : 0, left: k.bites ?? 0, vx: 0, vz: 0, held: [], home: { x, z } }, more); // eslint-disable-line no-nested-ternary
    const h = land.height(one.x, one.z);
    one.y = k.boat || (h < 0 && FLOATS.includes(id)) ? 0 : h;
    if (k.moves) { one.turn = new THREE.Quaternion(); one.y = Math.max(h, 0) + (id === 'beach_ball' ? 0.2 : id === 'balloon' ? 0.9 : 0.1); } // eslint-disable-line no-nested-ternary
    if (id === 'cleanup') one.out = { x: x + Math.sin(yaw) * 14, z: z + Math.cos(yaw) * 14 };
    this.all.push(one);
    if (k.r > 0 && !k.boat) { const s = this.plants.square(one.x, one.z); one.solid = { index: s.index, at: [s.x, s.z, k.r] }; land.solids[s.index].push(one.solid.at); }
    if (k.native || k.weed) this.plants.put(one);
    if (k.boat) { this.boats.put(one); this.launch(one); }
    if (k.group === 'helps') this.help();
    if (id === 'burn' && !one.used) { one.used = true; this.later(0, () => { if (this.all.includes(one)) this.helps.light(one); }); }
    if (id === 'mullet') this.later(0, () => this.release(one));
    this.stale = true;
    return one;
  }

  /** Takes a thing out of the world again, and tells what that changed. */
  take(t) {
    if (!this.all.includes(t)) return;
    const { k } = t;
    const held = t.held.filter((c) => c.alive && this.life?.all.includes(c));
    const led = t.id === 'white_light' && this.nests.young.some((c) => c.astray);
    const freed = this.remove(t);
    held.forEach((c) => { this.react.end(c); this.life.flee(c, { x: t.x + 0.01, z: t.z }); this.count('helped', c.s.id); });
    if (held.length) this.tell('saved', t, held[0], held.length > 1 ? `${held.length} animals are free again.` : `${the(held[0])} is free again.`);
    if (k.weed && freed) { this.tally.freed += freed; this.tell('saved', t, null, `The ${t.name} is gone, and ${freed} ${freed > 1 ? 'plants get' : 'plant gets'} light again.`); }
    if (led) this.tell('saved', t, null, 'It is dark again, and the hatchlings turn round to the sea.');
  }

  /** The same without a word. Gives the number of plants that can grow back. */
  remove(t) {
    this.all.splice(this.all.indexOf(t), 1);
    if (t.solid) { const list = this.land.solids[t.solid.index]; list.splice(list.indexOf(t.solid.at), 1); }
    this.boats.take(t);
    if (t.ship) { this.group.remove(t.ship.mesh); this.casters.remove(t.ship.shade); t.ship.mesh.geometry.dispose(); }
    this.helps?.take(t);
    this.stale = true;
    return this.plants.take(t);
  }

  /** The thing nearest to a spot, within r. */
  at(x, z, r = 1) {
    let [best, far] = [null, 1e9];
    this.all.forEach((t) => { const d = Math.hypot(t.x - x, t.z - z) - (t.k.boat ? t.k.long * 0.6 : t.k.r ?? 0); if (d < r && d < far) { best = t; far = d; } });
    return best;
  }

  // ---- what others ask and hear ----
  tell(what, thing, animal, say) {
    if (animal && !['hurt', 'caught', 'gone', 'hatch', 'astray', 'follow', 'photo'].includes(what)) this.count('visits', animal.s.id);
    this.on(what, { thing, animal, say });
  }

  count(list, id) { const l = this.tally[list]; l[id] = (l[id] ?? 0) + 1; return l[id]; }

  later(s, run) { this.waiting.push({ s, run }); }

  long(c) { return (this.life.herd.kinds[c.s.id]?.head.size[2] ?? 0.3) * c.size; }

  fed(t, c) { fed(this, t, c); }

  /** From life.think: is this animal busy with a thing? */
  think(c, player) { return this.all.length + this.react.busy.size > 0 && (this.react.think(c, player) || (this.react.calm(c) && !c.keep && this.nests.tempt(c))); }

  /** From life.scared: a boat, a fire or a helper that this animal keeps away from. */
  scare(c) { return this.boats.scare(c) ?? this.helps?.scare(c) ?? null; }

  /** A school of fish, set free. */
  release(t) {
    const { life, rnd } = this;
    const s = SPECIES.striped_mullet;
    let lead = null;
    for (let i = 0; i < 12; i += 1) { const c = life.add(s, t.x + rnd.range(-0.8, 0.8), t.z + rnd.range(-0.8, 0.8), { yaw: t.yaw, lead }); lead ??= c; }
    this.count('grown', 'mullet');
    this.tell('free', t, lead, 'Twelve mullet swim off together. Many hunters live on them.');
    this.remove(t);
  }

  // ---- every frame ----
  update(dt, time, hour, life) {
    Object.assign(this, { time, hour, life });
    life.things = this; // eslint-disable-line no-param-reassign
    if (this.waiting.length) { const due = this.waiting.filter((w) => { w.s -= dt; return w.s <= 0; }); this.waiting = this.waiting.filter((w) => w.s > 0); due.forEach((w) => w.run()); } // eslint-disable-line no-param-reassign
    this.clock = (this.clock ?? 0) - dt;
    const tick = this.clock <= 0;
    if (tick) this.clock = 1;
    [...this.all].forEach((t) => {
      t.t += dt; // eslint-disable-line no-param-reassign
      if ((t.k.native || t.k.weed) && (t.grown < 1 || t.k.spreads)) this.plants.update(t, dt);
      if (t.k.moves) this.drift(t, dt);
      if (tick) this.helps?.tick(t);
    });
    this.plants.heal(dt);
    this.boats.update(dt);
    this.nests.update(dt, hour);
    this.react.step(dt);
    this.helps?.update(dt, time, hour);
    this.draw();
  }

  /** Light things go where the wind and the water take them. */
  drift(t, dt) {
    const { land, life } = this;
    const wind = U.uWind.value;
    const h = land.height(t.x, t.z);
    const wet = h < -0.05;
    const gust = Math.max(0, Math.sin(this.time * 0.37 + t.home.x) + 0.6 * Math.sin(this.time * 0.9)) * wind.z;
    const push = { beach_ball: wet ? 0.35 : 0.5, balloon: wet ? 0.3 : 0.55, plastic_bag: wet ? 0.12 : 0.4 }[t.id] * (wet ? 0.5 + gust : gust);
    const slow = wet ? 0.9 : 1.5;
    const [sx, sz] = wet || t.id !== 'beach_ball' ? [0, 0] : land.slope(t.x, t.z, 0.4);
    t.vx = damp(t.vx - sx * 2 * dt, wind.x * push, slow, dt); // eslint-disable-line no-param-reassign
    t.vz = damp(t.vz - sz * 2 * dt, wind.y * push, slow, dt); // eslint-disable-line no-param-reassign
    t.x += t.vx * dt; t.z += t.vz * dt; // eslint-disable-line no-param-reassign
    land.clearOf(t, 0.2);
    const top = Math.max(land.height(t.x, t.z), wet ? life.sea(t.x, t.z) : -9);
    if (t.id === 'beach_ball') {
      t.y = damp(t.y, top + (wet ? 0.13 : 0.2), 14, dt); // eslint-disable-line no-param-reassign
      const speed = Math.hypot(t.vx, t.vz);
      if (speed > 0.01) t.turn.premultiply(q.setFromAxisAngle(v.set(t.vz / speed, 0, -t.vx / speed), ((speed * dt) / 0.2) * (wet ? 0.4 : 1)));
    } else if (t.id === 'balloon') { // nearly out of gas: its ribbon still touches the ground
      t.y = damp(t.y, wet ? top + 0.05 : top + 0.86 + 0.05 * Math.sin(this.time * 1.1), 4, dt); // eslint-disable-line no-param-reassign
      t.turn.setFromEuler(e.set(wet ? 1.35 : 0.25 * gust, t.yaw + this.time * 0.1, 0.12 * Math.sin(this.time * 0.8)));
    } else {
      t.y = damp(t.y, wet ? Math.max(h + 0.25, -0.32) : top + 0.1 + 0.25 * gust * wind.z, 3, dt); // eslint-disable-line no-param-reassign
      t.turn.setFromEuler(e.set(wet ? 0.15 * Math.sin(this.time * 0.9) : 1.25 - 0.5 * gust, t.yaw + this.time * (wet ? 0.15 : 0.3 * gust), 0.2 * Math.sin(this.time * 0.7)));
    }
  }

  // ---- drawing: all that stands still is one body, all that drifts another, and every boat has its own ----
  /** Two meshes, one for the eye and one for the shadow. */
  heap() {
    const material = paint({});
    const [mesh, shade] = [new THREE.Mesh(new THREE.BufferGeometry(), material), new THREE.Mesh(new THREE.BufferGeometry(), material.cast())];
    this.group.add(mesh);
    this.casters.add(shade);
    return { mesh, shade };
  }

  /** Writes the bodies of some things into a heap, each at its place. */
  pour(heap, list) {
    const parts = list.map((t) => ({ t, b: body(t.id, this.looks(t)) }));
    const n = parts.reduce((sum, { b }) => sum + b.p.length, 0);
    [heap.mesh, heap.shade].forEach((h) => { h.visible = n > 0; }); // eslint-disable-line no-param-reassign
    if (!n) return;
    let g = heap.mesh.geometry;
    if (g.attributes.position?.array.length !== n) {
      g.dispose();
      g = new THREE.BufferGeometry();
      ['position', 'normal', 'tint'].forEach((name) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n), 3)));
      g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(n / 3), 1));
      heap.mesh.geometry = g; heap.shade.geometry = g; // eslint-disable-line no-param-reassign
    }
    const [p, no, c] = ['position', 'normal', 'tint'].map((name) => g.attributes[name].array);
    let o = 0;
    parts.forEach(({ t, b }) => {
      this.stand(t);
      const a = m.elements;
      for (let i = 0; i < b.p.length; i += 3) {
        const [x, y, z, nx, ny, nz] = [b.p[i], b.p[i + 1], b.p[i + 2], b.n[i], b.n[i + 1], b.n[i + 2]];
        for (let k = 0; k < 3; k += 1) { p[o + i + k] = a[k] * x + a[4 + k] * y + a[8 + k] * z + a[12 + k]; no[o + i + k] = a[k] * nx + a[4 + k] * ny + a[8 + k] * nz; }
      }
      c.set(b.c, o);
      o += b.p.length;
    });
    ['position', 'normal', 'tint'].forEach((name) => { g.attributes[name].needsUpdate = true; });
    g.computeBoundingSphere();
  }

  /** What the body of a thing depends on. */
  looks(t) {
    const deep = Math.max(0.5, Math.round(-this.land.height(t.x, t.z) * 20) / 20);
    return { slow_sign: { deep }, crab_trap: { deep }, cooler: { open: Boolean(t.open) }, nest_box: { used: Boolean(t.used) }, turtle_nest: { dug: Boolean(t.dug || t.hatched) }, osprey_platform: { s: Math.round(t.s * 10) / 10 }, oyster_reef: { s: Math.round(t.s * 5) / 5 }, coral_tree: { s: Math.round(t.s * 5) / 5 } }[t.id] ?? {};
  }

  /** Where a thing stands, into m. Low things lie as the ground does; poles stay upright. */
  stand(t) {
    const size = t.id === 'brazilian_pepper' || t.id === 'air_potato' ? t.s : 1;
    if (t.k.moves) { m.compose(v.set(t.x, t.y, t.z), t.turn, one); return; }
    const flat = (t.k.group === 'food' || t.k.group === 'strange') && !['mirror', 'white_light', 'crab_trap'].includes(t.id) && !(FLOATS.includes(t.id) && t.y === 0);
    const [sx, sz] = flat ? this.land.slope(t.x, t.z, 0.35) : [0, 0];
    q.setFromUnitVectors(v.set(0, 1, 0), new THREE.Vector3(-sx, 1, -sz).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(v.set(0, 1, 0), t.yaw));
    m.compose(v.set(t.x, t.y, t.z), q, new THREE.Vector3(size, size, size));
  }

  /** A boat gets a mesh of its own, because it rolls and pitches as a whole. */
  launch(t) {
    const b = body(t.id, {});
    const g = new THREE.BufferGeometry();
    [['position', b.p], ['normal', b.n], ['tint', b.c]].forEach(([name, list]) => g.setAttribute(name, new THREE.BufferAttribute(list, 3)));
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(b.p.length / 3), 1));
    Object.defineProperty(t, 'ship', { value: solid(g, this) });
    t.ship.shade = this.casters.children.at(-1); // eslint-disable-line no-param-reassign
    if (b.cast < b.p.length / 3) { const less = new THREE.BufferGeometry(); Object.entries(g.attributes).forEach(([name, list]) => less.setAttribute(name, list)); less.setDrawRange(0, b.cast); t.ship.shade.geometry = less; } // eslint-disable-line no-param-reassign
    t.ship.mesh.rotation.order = 'YXZ'; // eslint-disable-line no-param-reassign
    t.ship.show(true);
  }

  draw() {
    const bare = (t) => BODIES[t.id] && !t.k.boat;
    if (this.stale) {
      this.stale = false;
      const list = this.all.filter((t) => bare(t) && !t.k.moves);
      if (list.length || this.still) { this.still ??= this.heap(); this.pour(this.still, list); }
      this.lamps = this.all.some((t) => t.k.lamp);
      if (!this.lamps && this.lit) { this.lit = false; LAMPS.value = 0; }
    }
    const light = this.all.filter((t) => t.k.moves);
    if (light.length || this.loose) { this.loose ??= this.heap(); this.pour(this.loose, light); }
    this.boats.list.forEach((t) => { t.ship.mesh.position.set(t.x, t.y, t.z); t.ship.mesh.rotation.set(t.pitch, t.yaw, t.roll); }); // eslint-disable-line no-param-reassign
    if (this.lamps) { this.lit = true; LAMPS.value = 0.02 + dusk(U.uDay.value); }
  }

  // ---- saving ----
  /** Everything worth keeping, as plain data. */
  state() {
    return { things: this.all.filter((t) => t.id !== 'mullet' && t.id !== 'cleanup').map((t) => ({ id: t.id, x: t.x, z: t.z, yaw: t.yaw, t: t.t, ...Object.fromEntries(KEEP.filter((k) => t[k]).map((k) => [k, t[k]])) })), tally: structuredClone(this.tally) };
  }

  /** Puts back what state() gave. */
  restore({ things, tally }) {
    this.close();
    things.filter((t) => BY_ID[t.id] && offered(this.place).includes(BY_ID[t.id])).forEach((t) => this.set({ ...t }));
    this.tally = { ...none(), ...structuredClone(tally) };
  }

  /** Leaves the land as it was found. */
  close() {
    this.waiting = [];
    this.react.close();
    [...this.all].forEach((t) => this.remove(t));
    this.plants.close();
    this.nests.close();
    this.helps?.close();
    this.tally = none();
    if (this.life?.things === this) this.draw();
  }
}
