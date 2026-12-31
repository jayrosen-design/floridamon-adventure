// What people do: every danger is announced in good time, wounds once at most and has a way out, and boats, roads and helpers stand where the land allows it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { U } from '../game/js/light.js';
import PLACES from '../game/js/places.js';
import { Ride } from '../game/js/props.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const views = {};
const day = async (place, animal, seed = 5) => {
  views[place] ??= await open(place);
  const w = begin(views[place], animal, { seed });
  w.said = [];
  const { on } = w.people;
  w.people.on = (what, d) => { w.said.push({ t: w.time, what, d }); on(what, d); };
  w.people.next = 1e9;
  w.step(1 / 30);
  return w;
};
const event = (w, name) => w.people.events[w.place.events.indexOf(name)];
/** Lets time pass while the animal stays on one spot, by default its own. */
const stay = (w, seconds, { x, z } = w.p) => { for (let i = 0; i < seconds * 30; i += 1) { Object.assign(w.p, { x, z, grace: 0 }); w.step(1 / 30); } };
const first = (w, what, fits = () => true) => w.said.find((s) => s.what === what && fits(s.d))?.t;
const count = (w, what) => w.said.filter((s) => s.what === what).length;

test('lanes lie in deep water, roads and teams on firm ground', async () => {
  for (const place of Object.values(PLACES).filter((p) => p.events)) {
    const { land } = views[place.id] ??= await open(place.id); // eslint-disable-line no-await-in-loop
    const { events, lane, road, post, moor } = place;
    if (events.includes('glassboat') || events.includes('skiff')) { const ride = new Ride(lane); for (let d = 0; d < ride.long; d += 4) { const [x, z] = ride.spot(d); assert.ok(land.height(x, z) < (events.includes('skiff') ? -0.6 : -1), `${place.id}: the lane is too shallow at ${x.toFixed(0)}, ${z.toFixed(0)}`); } }
    if (events.includes('road')) { const ride = new Ride(road); for (let d = 0; d < ride.long; d += 4) { const [x, z] = ride.spot(d); assert.ok(land.height(x, z) > 0.4, `${place.id}: the road is wet at ${x.toFixed(0)}, ${z.toFixed(0)}`); } }
    if (events.includes('divers')) assert.ok(land.height(...moor) < -2, `${place.id}: the buoy needs deeper water`);
    if (events.includes('helper')) assert.ok(place.open || land.height(...post) > -0.35, `${place.id}: the team stands in deep water`);
  }
});

test('poachers wound an animal in the open once at most, and not before it could hide', async () => {
  const w = await day('paynes', 'great_blue_heron');
  w.people.place = { ...w.place, events: [] };
  w.people.turn = 1;
  w.people.disturb(w.p, w.life, 10);
  const { x, z } = w.p;
  for (let i = 0; i < 45 * 30; i += 1) { Object.assign(w.p, { x, z, grace: 0, seen: 1 }); w.step(1 / 30); w.p.seen = 1; }
  assert.equal(count(w, 'near'), 1);
  assert.ok(first(w, 'near') - first(w, 'people') > 8.5);
});

test('a planned fire warns early, burns once at most, and spares who is in water', async () => {
  for (const seed of [1, 2, 3]) {
    const w = await day('paynes', 'american_alligator', seed); // eslint-disable-line no-await-in-loop
    U.uWet.value = 0; U.uRain.value = 0;
    const fire = event(w, 'fire');
    w.hour = 11;
    assert.ok(fire.start(w.p, w.life, 11), 'nothing burns');
    fire.cells.forEach((c) => assert.ok(w.land.height(c.x, c.z) > -0.12, 'fire on the water'));
    const c = fire.cells.find((v) => v.t > 35);
    stay(w, 70, c);
    assert.equal(count(w, 'harm'), 1, 'the flames pass over without a wound, or wound twice');
    const warned = first(w, 'fire', (d) => d.bad);
    assert.ok(first(w, 'harm') - warned > 6, `only ${first(w, 'harm') - warned} s of warning`);
  }
  const w = await day('paynes', 'american_alligator', 1);
  event(w, 'fire').start(w.p, w.life, 11);
  const wet = w.land.find(w.life.rnd, w.p.x, w.p.z, 0, 60, (h) => h < -0.5, 200);
  stay(w, 90, wet);
  assert.equal(count(w, 'harm'), 0);
});

test('wild animals run from a planned fire', async () => {
  const w = await day('pineland', 'marsh_rabbit', 2);
  U.uWet.value = 0; U.uRain.value = 0;
  const fire = event(w, 'fire');
  w.hour = 11;
  assert.ok(fire.start(w.p, w.life, 11), 'nothing burns');
  const at = fire.cells.find((v) => v.t > 20);
  stay(w, at.t - 12);
  const c = w.life.add(SPECIES.gray_fox, at.x, at.z, { state: 'rest', t: 60, keep: true });
  let ran = false;
  for (let i = 0; i < 12 * 30 && !ran; i += 1) { stay(w, 1 / 30); ran = c.state === 'flee'; }
  assert.ok(ran, `the fox stayed in the flames (${c.state})`);
});

test('a car is announced long before it comes, brakes in daylight, and wounds once at most in the dark', async () => {
  for (const hour of [11, 20.3]) {
    const w = await day('canaveral', 'pig_frog'); // eslint-disable-line no-await-in-loop
    const road = event(w, 'road');
    const spot = { x: -20.4, z: 60 };
    stay(w, 1, spot);
    w.hour = hour;
    road.wait = 0;
    const began = w.time;
    // the driver also stops for wild animals, so none may stand on the road here
    for (let i = 0; i < 30 * 30; i += 1) { w.life.all.forEach((c) => { if (c.s.kind === 'walk' && Math.hypot(c.x - spot.x, c.z - spot.z) < 200) c.x = 120; }); Object.assign(w.p, spot, { grace: 0 }); w.hour = hour; w.step(1 / 30); if (i > 2) road.wait = 99; }
    const warned = first(w, 'road', (d) => d.bad);
    assert.ok(warned > began, 'no car, or no word about it');
    if (hour === 11) assert.equal(count(w, 'harm'), 0, 'hit in daylight');
    else { assert.equal(count(w, 'harm'), 1); assert.ok(first(w, 'harm') - warned > 4, `only ${first(w, 'harm') - warned} s to leave the road`); }
  }
});

test('shots are rare, and whoever keeps still is not hit', async () => {
  let [shots, all] = [0, 0];
  for (let seed = 1; seed <= 12; seed += 1) {
    const w = await day('everglades', 'marsh_rabbit', seed); // eslint-disable-line no-await-in-loop
    const { people, p, life } = w;
    for (let i = 0; i < 4; i += 1) { people.shots = null; people.disturb(p, life, 12); all += 1; if (people.shots) shots += 1; }
  }
  assert.equal(all, 48);
  assert.ok(shots >= 8 && shots <= 16, `${shots} of ${all}`);
  const w = await day('everglades', 'marsh_rabbit');
  w.people.turn = 1;
  w.people.disturb(w.p, w.life, 12);
  w.life.all.length = 0;
  w.life.stock = () => {};
  stay(w, 40);
  assert.equal(count(w, 'near'), 0);
});
