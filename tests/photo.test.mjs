// Run with: npm test. The photographer: lenses and light as they really are, fair marks, and throws that never hit anyone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import Follow from '../game/js/camera.js';
import Life from '../game/js/life.js';
import Camera, { LENSES, TASKS, blur, brightness, depth, expose, judge, judgeLand, starsOf } from '../game/js/photo.js';
import PLACES from '../game/js/places.js';
import Roam, { ghost } from '../game/js/roam.js';
import Sky from '../game/js/sky.js';
import { SPECIES } from '../game/js/species.js';
import Things from '../game/js/things.js';
import Throws from '../game/js/throws.js';
import Weather from '../game/js/weather.js';
import { open } from './stage.mjs';

const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
const DT = 1 / 30;
const near = (a, b, off = 0.03) => Math.abs(a / b - 1) < off;

/** A photographer in a place, stepped as main.js does it. */
async function walk(id, { seed = 5, hour = 10 } = {}) {
  const view = await open(id);
  const { place, land } = view;
  const camera = new THREE.PerspectiveCamera(58, 1.6, 0.05, 900);
  const sky = new Sky();
  sky.settle(place);
  Object.assign(view, { camera, sky, zoom: 1, dark: new THREE.Scene(), scene: new THREE.Scene(), quality: { name: 'low' } });
  const life = new Life(view, place, place.fauna, seed);
  Object.assign(life, { time: 0, hour });
  const [x, z] = place.start[place.animals[0]];
  const g = { place, life, player: ghost({ x, z, yaw: 0.6 }), seed, hour, day: 1, mode: 'roam', time: 0, weather: new Weather(place, seed) };
  life.stock(g.player, true);
  const game = { g, guide, view, follow: new Follow(camera), ui: { hint() {}, find() {} }, sound: { chime() {}, splash() {}, burst() {} }, effects: { splash() {} }, meet: () => false };
  const roam = new Roam(game, () => {}, () => {});
  g.roam = roam;
  const things = new Things(view, place, seed);
  things.life = life;
  life.things = things;
  const cam = new Camera(game, roam);
  const throws = new Throws(game, roam, { things, save() {} });
  roam.begin();
  cam.put(true);
  const look = { x: 0, y: 0, turn: 0, tilt: 0, zoom: 0 };
  const w = { g, game, view, land, life, roam, cam, throws, things, look };
  w.step = (n = 1) => { for (let i = 0; i < n; i += 1) { g.time += DT; view.frame += 1; sky.set(g.hour, g.weather.cloud); life.update(DT, g.time, g.hour, g.player); things.update(DT, g.time, g.hour, life); roam.update(DT, look, { held: {} }); cam.update(DT); throws.update(DT); } };
  /** Looks at an animal from a distance, seen from the side a of its front. */
  w.stand = (c, d, up = 1, a = 0.6) => {
    const way = c.yaw + a;
    const [ex, ez] = [c.x + Math.sin(way) * d, c.z + Math.cos(way) * d];
    roam.eye.set(ex, Math.max(land.height(ex, ez), 0) + up, ez);
    roam.go.set(0, 0, 0);
    roam.below = false;
    roam.way = Math.atan2(c.x - ex, c.z - ez);
    roam.tilt = Math.atan2(roam.eye.y - c.y - roam.long(c) * 0.3, d);
  };
  /** Only these animals are there. */
  w.only = (...list) => { life.all = list; life.stock = () => {}; life.crowd.bands.forEach((b) => { b.on = false; }); }; // eslint-disable-line no-param-reassign
  return w;
}

test('light and lenses follow the rules photographers know', () => {
  // full sun: f/16 at one part of a second as long as the film speed
  const sun = expose(50, 16, 15);
  assert.equal(sun.iso, 100);
  assert.ok(near(sun.time, 1 / 125));
  // a 50 mm lens at f/1.8 on something 3 m away: sharp from 2.82 to 3.20 m
  const [a, b] = depth(50, 1.8, 3);
  assert.ok(near(a, 2.82, 0.01) && near(b, 3.2, 0.01), `${a} ${b}`);
  assert.equal(depth(16, 11, 5)[1], Infinity, 'a wide lens sees the horizon sharp');
  assert.ok(blur(400, 5.6, 10, 12) > 10 * blur(50, 5.6, 10, 12), 'a long lens melts the background');
  assert.equal(blur(400, 5.6, 10, 10), 0);
  assert.ok(brightness(1) > 14.5 && brightness(0) < 10 && brightness(-0.5) < 1);
  // at night even the best film is not fast enough
  assert.ok(expose(400, 5.6, 0).dark > 4 && expose(50, 1.8, 15).dark < 1.5);
  assert.ok(expose(600, 6.3, 12).time <= 1 / 800, 'a long lens needs a short time');
  LENSES.forEach((l) => assert.ok(l.open[0] <= l.open[1] && l.from <= l.to && l.about.length > 15, l.id));
});

test('the finder shows as much as the lens does, and an animal is as large as it would be', async () => {
  const w = await walk('paynes');
  const { cam, life, view } = w;
  [[50, 26.99], [16, 73.74], [400, 3.436]].forEach(([mm, wide]) => {
    cam.take(LENSES.find((l) => l.from <= mm && l.to >= mm));
    cam.focal = mm;
    cam.film = {};
    cam.update(DT);
    assert.ok(near(view.camera.fov, wide, 0.001), `${mm} mm: ${view.camera.fov}`);
    cam.film = null;
    cam.update(DT);
    const inside = (Math.atan(Math.tan((view.camera.fov * Math.PI) / 360) * cam.box.h) * 360) / Math.PI;
    assert.ok(near(inside, wide, 0.001), `finder at ${mm} mm`);
  });
  const c = life.add(SPECIES.american_bison ?? SPECIES.sandhill_crane, w.g.player.x, w.g.player.z, { state: 'idle', t: 99 });
  w.only(c);
  cam.focal = 200;
  w.stand(c, 20);
  w.step(20);
  w.stand(c, 20);
  w.step(1);
  const [one] = cam.within();
  assert.equal(one.id, c.s.id);
  assert.ok(near(one.size, ((w.roam.long(c) / 20) * 200) / 24, 0.12), `${one.size}`);
  assert.ok(one.sharp > 0.8 && one.head, 'in focus');
  cam.far = 5;
  assert.ok(cam.within()[0].sharp < 0.2, 'out of focus');
});

test('marks are fair: each fault costs, and nothing perfect is needed for a good photo', () => {
  const good = { size: 0.4, state: 'hunt', does: false, company: false, face: 0.8, x: 0.35, y: 0.6, looks: 0.7, sharp: 1, light: 0.95, seen: 1 };
  const { points } = judge(good);
  assert.ok(starsOf(points) === 5, `${points}`);
  Object.entries({ size: 0.05, state: 'sleep', face: -0.9, x: 0.97, looks: -0.9, sharp: 0.2, light: 0.4, seen: 0.2, head: false }).forEach(([k, v]) => assert.ok(judge({ ...good, [k]: v }).points < points, `${k} costs`));
  assert.ok(starsOf(judge({ ...good, sharp: 0 }).points) <= 2, 'a blurred picture is no good');
  assert.match(judge({ ...good, seen: 0.2 }).advice, /in front/);
  assert.match(judge({ ...good, head: false }).advice, /head/);
  const land = { light: 1, cloud: 0.45, line: 0.36, water: true, bow: false, near: true };
  assert.ok(judgeLand(land).points > judgeLand({ ...land, line: 0.5 }).points && judgeLand(land).points > judgeLand({ ...land, light: 0.4 }).points);
  assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
});

test('what stands behind a hill or a trunk is not seen', async () => {
  const w = await walk('everglades');
  const { cam, land, view } = w;
  const [x, z] = [w.g.player.x, w.g.player.z];
  view.camera.position.set(x, 1.5, z);
  assert.equal(cam.free({ x: x + 20, y: land.height(x + 20, z) - 2, z }, 0), 0, 'below the ground');
  assert.ok(cam.free({ x: x + 0.5, y: 3, z }, 0) > 0.9, 'right before the eye');
  const solid = land.solids.flat().find(([sx, sz, r]) => r > 0.2 && land.height(sx, sz) > -0.5);
  const h = Math.max(land.height(solid[0], solid[1]), 0);
  view.camera.position.set(solid[0] - 3, h + 1, solid[1]);
  assert.ok(cam.free({ x: solid[0] + 3, y: h + 1, z: solid[1] }, 0) < 0.6, 'behind a trunk');
});

Object.keys(PLACES).forEach((id) => test(`${id}: throws land beside animals and never on them, and nobody is hurt`, async () => {
  const w = await walk(id, { seed: 3 });
  const { life, roam, throws, land, things, g } = w;
  life.fears = {}; // no hunters in this test: only the throws count
  life.all.forEach((c) => { c.food = 1; }); // eslint-disable-line no-param-reassign
  const list = Throws.list(g.place);
  assert.equal(list[0].food, false);
  assert.ok(list.length >= 2 && !list.some((k) => k.id === 'mullet'));
  let some = 0;
  const targets = life.all.filter((c) => c.alive && !c.air && roam.known(c)).slice(0, 14);
  targets.forEach((c, i) => {
    w.stand(c, 5 + (i % 3) * 4, 1.4, i);
    w.step(1);
    const item = list[i % list.length];
    const how = throws.toss(item);
    if (how !== true) { assert.equal(typeof how, 'string'); return; }
    const before = life.all.filter((a) => a.alive).map((a) => a);
    const { to } = throws.flying;
    before.forEach((a) => { if (!a.air) assert.ok(Math.hypot(a.x - to.x, a.z - to.z) > roam.long(a) * 0.55, `${a.s.id} is not hit`); });
    assert.equal(throws.toss(item), 'Wait until it has landed.');
    for (let k = 0; k < 90 && throws.flying; k += 1) throws.update(DT);
    assert.equal(throws.flying, null);
    before.forEach((a) => assert.ok(a.alive, `${a.s.id} lives`));
    if (!item.food) some += throws.stirred;
    if (item.food) assert.ok(things.all.some((t) => t.id === item.id && Math.hypot(t.x - to.x, t.z - to.z) < 0.6), 'the food lies there');
    w.step(8);
  });
  assert.ok(targets.length > 3, 'somebody was there');
  assert.ok(some > 0, 'some looked up or went away');
  assert.ok(land);
}));

test('a pine cone moves the small one away, and the large one looks up and stays', async () => {
  const w = await walk('paynes');
  const { life, throws, g } = w;
  life.fears = {};
  const { x, z } = g.player;
  const big = life.add(SPECIES.american_bison ?? SPECIES.white_tailed_deer, x, z, { state: 'idle', t: 9, food: 1 });
  const small = life.add(SPECIES.sandhill_crane, x + 6, z + 1.5, { state: 'idle', t: 9, food: 1 });
  w.only(big, small);
  throws.lands({ item: Throws.list(g.place)[0], to: { x: x + 5.2, z, y: 0 } });
  assert.equal(small.state, 'flee');
  assert.equal(big.state, 'idle');
  assert.match(big.does, /fell beside it/);
  const { yaw } = big;
  w.step(20);
  assert.notEqual(big.yaw, yaw, 'it turns to look');
  w.step(100);
  assert.ok(!big.does, 'and goes on with its day');
  assert.ok(big.alive && small.alive);
});
