// What only the marsh rabbit can do: vanish in plants and water, hear its hunters, run for the water, build a nest and keep it secret.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const view = await open('paynes');
const wait = (w, seconds, stick) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, stick); };
/** A rabbit on a spot that fits, with nobody else about. */
function rabbit(fits, options) {
  const w = begin(view, 'marsh_rabbit', options);
  const { p, life, land } = w;
  const at = land.find(life.rnd, p.x, p.z, 0, 60, (h, x, z) => !land.clearOf({ x, z }, 0.4) && fits(h, x, z), 4000);
  assert.ok(at, 'no such spot');
  Object.assign(p, at, { y: Math.max(at.h, -0.15), h: at.h });
  life.all = life.all.filter((c) => c.keep);
  life.stock = () => {};
  return w;
}
const bare = (h, x, z) => h > 0.1 && h < 0.5 && view.land.coverAt(x, z, 0) < 0.05 && !view.flora.kinds.some((k) => k.near?.(x, z));
const thick = (h, x, z) => h > 0.1 && h < 1 && view.land.coverAt(x, z, 0) > 0.8;
const deep = (h) => h < -0.4 && h > -0.8;
const come = (w, id, dx, dz, more) => { const c = w.life.add(SPECIES[id], w.p.x + dx, w.p.z + dz, { keep: false }); return Object.assign(c, { food: 1, state: 'idle', t: 99, ...more }); };

test('holding still hides a rabbit among plants, but not in the open', () => {
  const seen = (fits, stick) => { const w = rabbit(fits); wait(w, 2, stick); return w.p.seen; };
  assert.ok(seen(thick) < 0.2, 'found among thick plants');
  assert.ok(seen(bare) > 0.24, 'hidden without any cover');
  assert.ok(seen(bare, { x: 0, y: 1 }) > seen(bare) + 0.2, 'hopping shows no more than freezing');
});

test('in deep water it lets itself down until only nose and eyes show; in a puddle it cannot', () => {
  const w = rabbit(deep);
  wait(w, 4);
  assert.ok(w.p.sunk > 0.9 && w.p.seen < 0.2);
  assert.ok(w.p.y < -0.15 && w.p.y > -0.24, `floats at ${w.p.y}`);
  assert.equal(w.p.clip, 'float');
  wait(w, 1, { x: 0, y: 1 });
  assert.ok(w.p.sunk < 0.2, 'swims away under water');
  const puddle = rabbit((h) => h < -0.14 && h > -0.17);
  wait(puddle, 2);
  assert.ok(puddle.p.sunk < 0.1);
});

test('a bolt without the stick leads to the water', () => {
  const w = rabbit((h, x, z) => h > 0.02 && h < 0.3 && view.land.height(x + 6, z) < -0.4);
  w.press('second');
  wait(w, 0.1);
  assert.ok(w.p.run > 0 && w.p.haven, 'knows no water');
  assert.ok(w.p.grace > 0, 'the first jump does not save it');
  const { haven } = w.p;
  let near = 99;
  for (let i = 0; i < 60; i += 1) { w.step(1 / 30); near = Math.min(near, w.away(haven)); }
  assert.ok(near < 0.8 && w.p.swims, `came no nearer to the water than ${near} m`);
});

test('it hears a bobcat behind its back and smells a snake, but an owl makes no sound', () => {
  const w = rabbit(thick);
  w.hour = 22; w.life.hour = 22;
  wait(w, 1);
  assert.equal(w.p.heard, null);
  const owl = come(w, 'barred_owl', 5, 0);
  wait(w, 0.3);
  assert.equal(w.p.heard, null, 'hears an owl');
  owl.alive = false;
  const cat = come(w, 'bobcat', 12, 0);
  wait(w, 0.3);
  assert.equal(w.p.heard?.c, cat);
  assert.equal(w.p.clip, 'listen');
  cat.alive = false;
  come(w, 'florida_cottonmouth', 12, 0);
  wait(w, 0.3);
  assert.equal(w.p.heard, null, 'smells a snake too far away');
  come(w, 'florida_cottonmouth', 3, 0);
  wait(w, 0.3);
  assert.equal(w.p.heard?.c.s.id, 'florida_cottonmouth');
});

test('three mouthfuls of grass and its own fur make a nest, and it does not sleep beside it', () => {
  const w = rabbit(thick);
  const { p, story, life } = w;
  Object.assign(story, { at: 2 }); story.begin();
  wait(w, 0.1);
  const go = (at) => { Object.assign(p, { x: at.x, z: at.z, h: view.land.height(at.x, at.z) }); wait(w, 0.4); };
  assert.equal(p.hero.buttons(p, story).extra[3]?.want, undefined);
  for (let i = 0; i < 3; i += 1) {
    const grass = story.mark();
    if (grass) go(grass);
    w.press('extra'); wait(w, 1.2);
    assert.ok(p.load, `no grass the ${i + 1}. time`);
    go(p.nest);
    w.press('extra'); wait(w, 1.2);
    assert.equal(p.nest.grass, i + 1);
  }
  assert.equal(story.goal.kind, 'nest', 'born before the fur is in');
  w.press('extra'); wait(w, 2.8);
  assert.equal(p.nest.young.length, 3);
  assert.equal(story.goal.kind, 'bed');
  p.still = 5; w.hour = 5; life.hour = 5;
  assert.equal(p.hero.rests(story), false, 'sleeps beside the nest');
});

test('it nurses its young only while no hunter is near', () => {
  const w = rabbit(thick, { day: 2 });
  const { p, story } = w;
  wait(w, 0.1);
  assert.equal(p.nest.young.length, 3);
  assert.ok(p.nest.young.every((c) => c.keep));
  story.at = 2; story.begin();
  assert.equal(story.goal.kind, 'young');
  Object.assign(p, { x: p.nest.x + 0.3, z: p.nest.z, h: view.land.height(p.nest.x + 0.3, p.nest.z), heard: null });
  const snake = come(w, 'florida_cottonmouth', 2, 0);
  wait(w, 3);
  assert.equal(story.goal.have, 0, 'shows the nest to a snake');
  snake.alive = false;
  wait(w, 7.5);
  assert.equal(story.goal.kind, 'bed');
  assert.ok(p.nest.shut);
});

test('what it eats grows in each of its places', async () => {
  const { PLACES } = await import('../game/js/places.js');
  for (const [id, place] of Object.entries(PLACES).filter(([, { animals }]) => animals.includes('marsh_rabbit'))) {
    const w = begin(await open(id), 'marsh_rabbit'); // eslint-disable-line no-await-in-loop
    wait(w, 1);
    const spots = w.p.around ?? [];
    assert.ok(spots.length > 3, `nothing to eat at its start in ${id}`);
    const eaten = new Set(spots.map((f) => { Object.assign(w.p, { x: f.x, z: f.z - 0.2, yaw: 0, sniff: 9, target: null }); w.p.graze(w.p); return w.p.target.s.id; }));
    eaten.forEach((plant) => assert.ok(place.plants.some((k) => k.id === plant), `${plant} does not grow in ${id}`));
  }
});

test('whoever finds no leaves is shown the nearest ones, and not before', () => {
  const w = rabbit((h) => h > 0 && h < 0.3, { seed: 5 });
  const { p, story } = w;
  p.life.hour = 20;
  wait(w, 1);
  assert.ok(p.around.length, 'no leaves near');
  assert.equal(story.mark(), null);
  for (let i = 0; i < 16 * 30; i += 1) w.step(1 / 30);
  assert.ok(story.mark(), 'still no help');
});

test('the food web and the card of the rabbit name the hunters that come for it', async () => {
  const { default: foodWeb, hardship } = await import('../game/js/web.js');
  const { default: PLACES } = await import('../game/js/places.js');
  const { readFileSync } = await import('node:fs');
  const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
  ['everglades', 'paynes', 'cypress', 'pineland'].forEach((id) => {
    const web = foodWeb(PLACES[id], guide);
    ['barred_owl', 'bobcat'].forEach((h) => assert.ok(web.eaten.marsh_rabbit.includes(h), `${h} in ${id}`));
    assert.equal(web.animals.includes('burmese_python'), id === 'everglades');
    assert.ok(Number(/^\d+/.exec(hardship('marsh_rabbit', PLACES[id], web).why)) >= 3, `${id}: ${hardship('marsh_rabbit', PLACES[id], web).why}`);
  });
  const keys = foodWeb(PLACES.keys, guide).eaten.marsh_rabbit; // no bobcat ever lived on these islands
  ['great_horned_owl', 'eastern_diamondback_rattlesnake', 'bald_eagle'].forEach((h) => assert.ok(keys.includes(h), `${h} in keys`));
  ['barred_owl', 'bobcat', 'burmese_python'].forEach((h) => assert.ok(!keys.includes(h), `${h} in keys`));
});
