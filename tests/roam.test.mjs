// Run with: npm test. Free roam: nobody notices the visitor, every animal can be led or lived, and each keeps what it had.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import Follow from '../game/js/camera.js';
import { leads } from '../game/js/drive.js';
import { burrows } from '../game/js/heroes/tortoise_burrow.js';
import Life from '../game/js/life.js';
import People from '../game/js/people.js';
import PLACES from '../game/js/places.js';
import Roam, { ghost } from '../game/js/roam.js';
import Sky from '../game/js/sky.js';
import { SPECIES } from '../game/js/species.js';
import { random } from '../game/js/util.js';
import Weather from '../game/js/weather.js';
import { open } from './stage.mjs';

const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
const DT = 1 / 30;

/** A visitor in a place, stepped as main.js does it. */
function visit(view, { seed = 5, hour = 10 } = {}) {
  const { place, land } = view;
  const life = new Life(view, place, place.fauna, seed);
  Object.assign(life, { time: 0, hour });
  const [x, z] = place.start[place.animals[0]];
  const camera = new THREE.PerspectiveCamera(58, 1.6, 0.05, 900);
  const sky = new Sky();
  sky.settle(place);
  const g = { place, life, player: ghost({ x, z, yaw: place.yaw ?? 0.6 }), seed, hour, mode: 'roam', time: 0, weather: new Weather(place, seed) };
  life.stock(g.player, true);
  const said = [];
  const game = { g, guide, view: { land, camera }, follow: new Follow(camera), ui: { hint: (t) => said.push(t), find() {} }, sound: { chime() {} }, meet: () => false };
  const roam = new Roam(game, () => {}, () => {});
  g.roam = roam;
  const fled = [];
  life.on = (what, c, other) => { roam.saw(what, c, other); if (what === 'flee') fled.push([c, other]); };
  const people = new People(view, place, 1, seed);
  const taps = {};
  const input = { held: {}, took(k) { const v = taps[k]; taps[k] = false; return Boolean(v); } };
  const look = { x: 0, y: 0, turn: 0, tilt: 0, zoom: 0 };
  roam.begin();
  const w = { g, life, roam, input, look, taps, said, fled, people, view };
  w.step = (n = 1) => {
    for (let i = 0; i < n; i += 1) {
      g.time += DT;
      view.frame += 1; // eslint-disable-line no-param-reassign
      const { player: p } = g;
      g.hour = (g.hour + DT * roam.hours(g.story?.pace(g.hour, sky.rise, sky.fall))) % 24;
      g.weather.update(DT, g.hour, sky.sun.y);
      sky.set(g.hour, g.weather.cloud);
      if (g.mode === 'roam') roam.steer(look, input);
      life.update(DT, g.time, g.hour, p);
      p.update(DT, look, input, game.follow.view, 1 - sky.day);
      people.update(DT, g.time, g.hour, p, life);
      if (g.mode === 'roam') roam.update(DT, look, input); else { game.follow.update(DT, p, look, life); g.story.update(DT, sky.sun.y); if (!p.alive) roam.lost(); }
      camera.updateMatrixWorld();
    }
  };
  /** Puts an animal of a kind near the visitor. */
  w.put = (id, far = 12) => {
    const s = SPECIES[id];
    const { x: px, z: pz } = g.player;
    const fits = (h, a, b) => h >= s.like[0] && h <= s.like[1] && life.belongs(id, a, b);
    const at = land.find(life.rnd, px, pz, 0, far, fits, 200) ?? land.find(life.rnd, px, pz, 0, 200, fits, 3000);
    return at && life.add(s, at.x, at.z);
  };
  return w;
}

const sound = (c) => ['x', 'y', 'z', 'yaw', 'v', 'food', 'phase', 'pitch', 'roll'].every((k) => Number.isFinite(c[k]));

for (const id of Object.keys(PLACES)) {
  test(`every animal of ${id} can be led by a visitor and let go`, async () => {
    const view = await open(id);
    const ids = [...new Set([...Object.keys(PLACES[id].fauna), ...(PLACES[id].crowd ?? []).map((c) => c.id)])];
    const rnd = random(7);
    ids.forEach((kind) => {
      const w = visit(view);
      const { roam, look, input, taps, life } = w;
      const c = w.put(kind);
      if (!c) return;
      roam.choose({ c });
      w.step(20);
      if (!life.all.includes(c)) return; // it was eaten while the visitor came nearer
      const how = roam.can(c);
      if (!how) { assert.ok(!leads(c.s), `${kind} moves but cannot be led`); return; }
      const [low, high] = c.s.zone;
      roam.be();
      const me = () => (how === 'full' ? w.g.player : c);
      let gone = 0;
      let far = 0;
      let fed = 0; // steps with a catch in the bill, when it stands still
      for (let i = 0; i < 420 && c.alive; i += 1) {
        if (i % 45 === 0) { const a = rnd() * 6.283; Object.assign(look, { x: Math.sin(a), y: Math.cos(a) }); }
        if (i % 40 === 20) taps[['main', 'second', 'main', 'extra'][Math.floor(rnd() * 4)]] = true;
        input.held.second = i % 100 > 60;
        const { x, z } = me();
        w.step();
        if (w.g.mode === 'roam' && !roam.lead) { gone = 1; break; } // caught
        const m = me();
        assert.ok(sound(m), `${kind}: no number after ${i} steps`);
        far += Math.hypot(m.x - x, m.z - z);
        if (['strike', 'eat'].includes(m.state)) fed += 1;
        if (how === 'lead' && !m.air) { const h = view.land.height(m.x, m.z); assert.ok(h > low - 0.6 && h < high + 0.6, `${kind} stands at ${h.toFixed(2)} m, its home is ${low} to ${high}`); }
      }
      if (gone) return;
      if (how === 'lead') assert.ok(far > Math.min(c.s.walk ?? 1, c.s.swim ?? 9) * ((420 - fed) / 30) * 0.12, `${kind} went only ${far.toFixed(2)} m`);
      Object.assign(look, { x: 0, y: 0 });
      input.held.second = false;
      roam.release();
      if (how === 'full') assert.equal(w.g.player, roam.ghost);
      assert.ok(life.all.includes(c), `${kind} is gone after it was let go`);
      assert.equal(roam.chosen, c);
      for (let i = 0; i < 150 && life.all.includes(c); i += 1) { w.step(); assert.ok(sound(c), `${kind}: no number after it was let go`); }
    });
  });
}

test('no animal notices the visitor', async () => {
  const view = await open('everglades');
  const w = visit(view);
  w.step(30 * 40);
  assert.ok(w.fled.length > 0, 'nothing fled from anything: the check would prove nothing');
  assert.equal(w.fled.filter(([, from]) => from === w.roam.ghost || from?.ghost).length, 0);
  assert.ok(w.life.all.every((c) => c.prey !== w.roam.ghost && !c.hunts));
});

test('a playable animal goes on with its hunger, its size and its day', async () => {
  const view = await open('everglades');
  const w = visit(view);
  const { roam, g, life } = w;
  const c = w.put('marsh_rabbit');
  Object.assign(c, { food: 0.41, size: 1.04 });
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  const p = g.player;
  assert.equal(p.id, 'marsh_rabbit');
  assert.ok(Math.abs(p.food - 0.41) < 0.02 && Math.hypot(p.x - c.x, p.z - c.z) < 0.01);
  const { story } = g;
  roam.protect(c, true); // so that nothing ends the test
  story.plan[0].have = 2;
  w.step(90);
  p.food = 0.33;
  roam.release();
  assert.equal(g.player, roam.ghost);
  assert.ok(Math.abs(c.food - 0.33) < 0.01 && life.all.includes(c));
  w.step(60);
  roam.be();
  assert.equal(g.player, p);
  assert.equal(g.story, story);
  assert.equal(story.plan[0].have, 2);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 0.01);
  roam.morning();
  assert.equal(g.day, 2);
  assert.notEqual(g.story, story);
  assert.equal(g.life, life, 'the world is the same one');
});

test('a wild crane has a family when a visitor lives it, and the family lives on when it is let go', async () => {
  const view = await open('paynes');
  const w = visit(view);
  const { roam, g, life, input, look } = w;
  const c = w.put('sandhill_crane');
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  const p = g.player;
  const f = p.family;
  assert.equal(f.colts.length, 2);
  w.step(60);
  f.asks = 5;
  p.call(); // it dances, and it is let go in the middle of a step
  look.y = 0;
  w.step(200);
  assert.ok(f.dance);
  roam.release();
  assert.ok(life.all.includes(c));
  w.step(900);
  assert.ok(!f.dance && !f.raid, 'no dance and no hunter without a player');
  [f.mate, ...f.colts].forEach((k) => assert.ok(life.all.includes(k) && Math.hypot(k.x - c.x, k.z - c.z) < 30, `${k.s.id} is ${Math.hypot(k.x - c.x, k.z - c.z).toFixed(0)} m away`));
  roam.choose({ c });
  roam.be();
  assert.equal(g.player, p);
  input.held.second = false;
  w.step(60);
  roam.morning();
  assert.equal(life.all.filter((k) => k.s.id === 'sandhill_crane_young').length, 2, 'the colts of yesterday are not there twice');
});

test('a hunter takes an animal that is led, but not one that is protected', async () => {
  const view = await open('cypress');
  const caught = [false, true].map((safe) => {
    let n = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const w = visit(view, { seed });
      const c = w.put('southern_leopard_frog');
      w.life.fauna.length = 0; // only these two
      w.life.all = [c];
      w.roam.choose({ c });
      w.roam.be();
      w.roam.protect(c, safe);
      const heron = w.life.add(SPECIES.great_blue_heron, c.x + 1.2, c.z);
      for (let i = 0; i < 30 * 40 && c.alive; i += 1) { heron.food = 0.2; w.step(); }
      if (!c.alive) { n += 1; assert.equal(w.roam.lead, null); assert.match(w.said.at(-1), /great blue heron caught the southern leopard frog/i); }
    }
    return n;
  });
  assert.ok(caught[0] >= 4, `only ${caught[0]} of 6 were caught`);
  assert.equal(caught[1], 0);
});

test('a mother bear that is let go keeps her cubs, and the male does no harm behind her back', async () => {
  const w = visit(await open('pineland'), { hour: 8 });
  const { roam, g, life } = w;
  const c = w.put('florida_black_bear', 60);
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  const p = g.player;
  w.step(60);
  assert.equal(p.cubs.length, 2);
  g.story.plan = [{ kind: 'refuge', need: 1, text: '', hint: '' }, ...g.story.plan];
  g.story.begin();
  w.step(10);
  assert.ok(p.male, 'nobody came');
  roam.release();
  for (let i = 0; i < 30 * 90; i += 1) { w.step(); if (i % 30 === 0) p.cubs.forEach((k) => assert.ok(sound(k))); }
  assert.equal(p.hearts, 3);
  assert.ok(!p.male, 'he still walks about');
  assert.ok(life.all.includes(c));
  p.cubs.forEach((k) => assert.ok(life.all.includes(k) && Math.hypot(k.x - c.x, k.z - c.z) < 30, 'a cub is lost'));
  roam.be();
  assert.equal(g.player, p);
  w.step(30);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 3 && !p.perch);
});

test('a hammerhead that is let go frees the ray under its head and the line of its hook', async () => {
  const view = await open('reef');
  const w = visit(view);
  const { roam, life, taps } = w;
  roam.choose({ c: w.put('great_hammerhead') });
  w.step(20);
  roam.be();
  const { player: p } = w.g;
  assert.equal(p.id, 'great_hammerhead');
  const ray = life.add(SPECIES.southern_stingray, p.x + Math.sin(p.yaw) * 2.4, p.z + Math.cos(p.yaw) * 2.4, { size: 0.7 });
  Object.assign(ray, { state: 'idle', t: 99, brain: 9, buried: true, felt: 1, y: ray.h });
  p.y = p.h + 0.4;
  for (let i = 0; i < 90 && p.state !== 'pin'; i += 1) { if (p.state === 'free') { ray.felt = 1; taps.main = true; } w.step(); }
  assert.equal(p.state, 'pin', 'it holds the ray');
  p.bait = { boat: { x: p.x, z: p.z } };
  p.hook = { x: p.x, z: p.z, holds: 1 };
  roam.release();
  w.step(2);
  assert.ok(!ray.drive, 'the ray is free');
  assert.equal(p.hook, null);
  assert.equal(p.bait, null);
});

test('in free roam a wild tortoise can be taken over, outside and in its burrow, and is let go again', async () => {
  const w = visit(await open('scrub'));
  const { roam, g, life } = w;
  const c = w.put('gopher_tortoise');
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  let { player: p } = g;
  w.step(3);
  assert.ok(p.den === null);
  assert.ok(Math.hypot(p.x - c.x, p.z - c.z) < 1.5 && Math.abs(p.y - p.h) < 0.3, 'it was moved');
  assert.ok(Math.hypot(p.home.x - p.x, p.home.z - p.z) < 61);
  roam.release();
  assert.ok(life.all.includes(c));
  w.step(2);
  assert.ok(Math.abs(c.y - c.h) < 0.3 || c.den);
  const [hole] = burrows(life, c.x, c.z, 60);
  const d = w.put('gopher_tortoise');
  Object.assign(d, { x: hole.x, z: hole.z, h: life.land.height(hole.x, hole.z), y: -5, air: true, den: { x: hole.x, z: hole.z, fx: hole.x, fz: hole.z }, out: life.time + 99 });
  roam.choose({ c: d });
  roam.be();
  p = g.player;
  w.step(2);
  assert.ok(p.den && !p.air && p.y < p.h - 0.4 && p.y > p.h - 2.6, `y ${p.y}, ground ${p.h}`);
  roam.release();
  w.step(2);
  assert.ok(p.den === null);
  assert.ok(Math.abs(d.y - d.h) < 0.3 || d.den, `left at ${d.y}`);
});

test('a wild fiddler crab gets a hole, neighbors and the tide when a visitor lives it, and the sea stands still again when it is let go', async () => {
  const view = await open('marsh');
  const w = visit(view, { hour: 14 });
  const { roam, g, life, input, look } = w;
  const c = w.put('sand_fiddler_crab');
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  const p = g.player;
  w.step(2);
  assert.ok(life.colony && life.tide && Math.hypot(p.home.x - p.x, p.home.z - p.z) < 2.5);
  assert.ok(Math.abs(view.land.tide) < 0.02, 'the water jumps when a visitor wakes up in a crab');
  look.y = 1;
  w.step(90);
  look.y = 0;
  w.taps.extra = true;
  w.step(150);
  assert.ok(p.den, 'he does not find his new hole');
  w.taps.second = true;
  let high = 0;
  for (let i = 0; i < 900; i += 1) { w.step(1); high = Math.max(high, view.land.tide); }
  assert.ok(high > 0.2, `the tide rises only ${high.toFixed(2)} m`);
  assert.ok(p.alive && p.hearts === 3 && p.den.plug === 1);
  roam.release();
  assert.ok(life.all.includes(c) && sound(c));
  assert.ok(!life.colony);
  w.step(1200);
  assert.equal(view.land.tide, 0);
  assert.equal(life.tide, null);
  roam.choose({ c });
  roam.be();
  w.step(5);
  assert.equal(g.player, p);
  assert.ok(life.colony && life.tide && Math.hypot(p.home.x - p.x, p.home.z - p.z) < 2.5, 'he has no home the second time');
  assert.ok(!input.held.main);
  roam.release();
  view.land.sink(0);
});

test('a wild Key deer has a fawn when a visitor lives it, and the fawn finds her again when she is let go', async () => {
  const w = visit(await open('keys'));
  const { roam, g, life } = w;
  const c = w.put('key_deer');
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  let { player: p } = g;
  w.step(30);
  const young = p.fawn;
  const far = () => Math.hypot(young.x - c.x, young.z - c.z);
  assert.ok(young && life.all.includes(young) && young.mode === 'heel');
  const at = life.land.find(life.rnd, p.x, p.z, 30, 60, (h) => h > 0.3, 200);
  Object.assign(young, { x: at.x, z: at.z, h: at.h, mode: 'hide', until: 1e9, lies: true, low: 1 });
  roam.release();
  assert.ok(life.all.includes(c) && far() > 25);
  w.step(900);
  assert.ok(young.mode === 'heel' && far() < 12, `${young.mode}, ${far().toFixed(0)} m away`);
  roam.choose({ c });
  roam.be();
  assert.equal(g.player, p);
  Object.assign(p, { state: 'nurse', t: 0 });
  Object.assign(young, { mode: 'nurse', drinks: false });
  roam.release();
  w.step(120);
  assert.equal(young.mode, 'heel', 'it drinks from nobody');
  roam.choose({ c });
  roam.be();
  roam.morning();
  ({ player: p } = g);
  w.step(30);
  assert.equal(life.all.filter((k) => k.s.id === 'key_deer_fawn').length, 1, 'the fawn of yesterday is there twice');
  assert.ok(p.fawn !== young && p.alive);
});

test('in free roam a wild indigo snake can be taken over, on the ground and in a burrow, and is let go again', async () => {
  const w = visit(await open('scrub'));
  const { roam, g, life } = w;
  const c = w.put('eastern_indigo_snake');
  roam.choose({ c });
  assert.equal(roam.be(), 'full');
  let { player: p } = g;
  const at = { x: c.x, z: c.z };
  w.step(3);
  assert.ok(p.den === null && !p.air);
  assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < 1 && Math.abs(p.y - p.h) < 0.3, 'it was moved');
  assert.ok(p.coils.near(p.x, p.z)[0] < 0.2, 'its body lies somewhere else');
  w.look.y = 1;
  w.step(90);
  assert.ok(Math.hypot(p.x - at.x, p.z - at.z) > 0.8, 'it does not move');
  roam.release();
  assert.ok(life.all.includes(c));
  w.step(60);
  assert.ok(Number.isFinite(c.x + c.y + c.z) && (Math.abs(c.y - c.h) < 0.3 || c.den));
  const [hole] = burrows(life, c.x, c.z, 60);
  const d = w.put('eastern_indigo_snake');
  Object.assign(d, { x: hole.x, z: hole.z, h: life.land.height(hole.x, hole.z), y: -5, air: true, den: { x: hole.x, z: hole.z, fx: hole.x, fz: hole.z }, out: life.time + 99 });
  roam.choose({ c: d });
  roam.be();
  p = g.player;
  w.step(2);
  assert.ok(p.den && !p.air && p.y < p.h - 0.4, `y ${p.y}, ground ${p.h}`);
  roam.release();
  w.step(2);
  assert.ok(p.den === null);
  assert.ok(Math.abs(d.y - d.h) < 0.3 || d.den, `left at ${d.y}`);
});

test('in free roam a wild bat can be taken over while it sleeps between the boards and while it hunts, and goes on living', async () => {
  const view = await open('campus');
  const [, h] = view.place.houses;
  const bed = view.land.height(h.x, h.z) + h.floor;
  for (const hour of [11, 22.5]) {
    const w = visit(view, { hour });
    const { roam, g, life } = w;
    Object.assign(g.player, { x: h.x, z: h.z + 12 });
    w.step(20);
    const c = life.all.find((o) => o.s.id === 'mexican_free_tailed_bat' && (hour > 20 || o.state === 'sleep')) ?? w.put('mexican_free_tailed_bat');
    const was = c.state;
    roam.choose({ c });
    assert.equal(roam.be(), 'full');
    const { player: p } = g;
    w.step(10);
    assert.ok(sound(p) && p.alive);
    if (hour === 11) assert.ok(was === 'sleep' && p.perch?.board && p.y > bed - 0.6 && p.y < bed + 0.6, `${was}, ${(p.y - bed).toFixed(1)} m from the boards`); else assert.ok(p.air && !p.perch && p.v > 3, 'it flies on');
    w.look.y = 1;
    w.step(60);
    w.look.y = 0;
    assert.ok(p.air && !p.perch, 'it lets go when the stick is pushed');
    roam.release();
    assert.ok(life.all.includes(c));
    w.step(60);
    assert.ok(sound(c) && !p.hunter && !p.seeker);
    roam.choose({ c });
    roam.be();
    w.step(5);
    assert.ok(sound(g.player) && g.player.alive);
  }
});
