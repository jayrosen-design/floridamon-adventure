// The rules of the world: who lives where, who eats whom, and that the land is the measured one.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { HEROES } from '../game/js/heroes.js';
import Land from '../game/js/land.js';
import { readSurvey } from '../game/js/load.js';
import { FAUNA, PLACES } from '../game/js/places.js';
import { FLOWERS, SPECIES } from '../game/js/species.js';
import { inText } from '../game/js/util.js';

const data = (f) => new URL(`../game/data/${f}`, import.meta.url);
const guide = JSON.parse(readFileSync(data('guide.json'), 'utf8'));
const lands = {};
const land = async (id) => { lands[id] ??= new Land(PLACES[id], await readSurvey(readFileSync(data(`places/${id}.txt`)))); return lands[id]; };
const plain = (id) => id.replace(/_young$/, '');

test('every animal has a body, a skin, a picture and an entry with its source', () => {
  Object.entries(FAUNA).forEach(([place, fauna]) => Object.keys(fauna).forEach((id) => {
    assert.ok(SPECIES[id], `${place}: ${id} has no rules`);
    assert.ok(existsSync(data(`animals/${id}.txt`)) && existsSync(data(`animals/${id}.webp`)), `${id} has no model`);
    assert.ok(existsSync(data(`pictures/${id}.webp`)), `${id} has no picture`);
    assert.match(guide[id].source, /^https:/, `${id} has no source`);
  }));
});

test('every playable animal has its settings and a sharp skin', () => {
  Object.values(PLACES).forEach(({ animals, start }) => animals.forEach((id) => {
    assert.ok(HEROES[id] && start[id], `${id} has no settings or no start`);
    ['_hero', '_bumps'].forEach((f) => assert.ok(existsSync(data(`animals/${id}${f}.webp`)), `${id} has no ${f}`));
  }));
});

test('every flower that a butterfly drinks from has a picture and an entry with its source', () => {
  FLOWERS.forEach((id) => {
    assert.ok(existsSync(data(`pictures/${id}.webp`)), `${id} has no picture`);
    assert.match(guide[id].source, /^https:/, `${id} has no source`);
  });
});

test('the food web names only real kinds, and none eats itself', () => {
  Object.entries(SPECIES).forEach(([id, s]) => s.eats.forEach((p) => {
    assert.ok(SPECIES[plain(p)], `${id} eats ${p}, which does not exist`);
    assert.notEqual(p, id);
  }));
});

test('in every place each playable animal finds food, and the frog, the butterfly and the dolphin have hunters', async () => {
  const lands = Object.fromEntries(await Promise.all(Object.keys(PLACES).map(async (id) => [id, await land(id)])));
  /** Some eat what lies in the sand: there must be enough of it round the start. */
  const sifts = (hero, place) => { const [x, z] = PLACES[place].start[hero]; const { film } = HEROES[hero]; return Boolean(film) && Array.from({ length: 60 }, (_, i) => film(lands[place], x + Math.sin(i) * i * 0.025, z + Math.cos(i) * i * 0.025)).filter((n) => n > 0).length > 40; };
  Object.entries(FAUNA).forEach(([place, fauna]) => {
    const { marsh = [], dune } = PLACES[place];
    PLACES[place].animals.forEach((hero) => {
      const [x] = PLACES[place].start[hero];
      const here = Object.keys(fauna).filter((id) => dune === undefined || x < dune || !marsh.includes(id));
      const food = HEROES[hero].flits ? PLACES[place].plants.some((p) => FLOWERS.includes(p.id)) : sifts(hero, place) || here.some((id) => SPECIES[hero].eats.has(id)) || PLACES[place].plants.some(({ id, plant = id }) => guide[plant]?.feeds?.[hero] || HEROES[hero].leaves?.[place]?.includes(plant));
      assert.ok(food, `${hero} starves in ${place}`);
      if (['pig_frog', 'palamedes_swallowtail', 'bottlenose_dolphin'].includes(hero)) assert.ok(here.some((id) => SPECIES[id].eats.has(hero)), `nothing hunts ${hero} in ${place}`);
    });
  });
});

test('pond animals stay out of the sea at the Cape', () => {
  const { marsh, beach } = PLACES.canaveral;
  [...marsh, ...beach].forEach((id) => assert.ok(FAUNA.canaveral[id], `${id} is not at the Cape`));
  assert.equal(marsh.filter((id) => beach.includes(id)).length, 0);
});

test('every playable animal starts where it can stand, and the dolphin where it can swim', async () => {
  for (const id of Object.keys(PLACES)) {
    const l = await land(id); // eslint-disable-line no-await-in-loop
    PLACES[id].animals.forEach((hero) => {
      const [x, z] = PLACES[id].start[hero];
      const { sea, shallow, deepest = -1 } = HEROES[hero];
      if (sea) assert.ok(l.height(x, z) < shallow, `${hero} in ${id} is stranded`); else assert.ok(l.height(x, z) > deepest, `${hero} in ${id} starts in deep water`);
      assert.ok(!l.clearOf({ x, z }, HEROES[hero].width), `${hero} in ${id} starts inside a tree`);
    });
  }
});

test('the land has no step where it is mirrored', async () => {
  for (const id of Object.keys(PLACES)) {
    const l = await land(id); // eslint-disable-line no-await-in-loop
    for (let v = -250; v < 250; v += 25) assert.ok(Math.abs(l.height(v, 255.99) - l.height(v, 256.01)) < 0.02, `${id} breaks at ${v}`);
  }
});

test('the Cape has dunes, a beach and a sea that gets deeper', async () => {
  const l = await land('canaveral');
  const mean = (x) => { let s = 0; for (let z = -200; z <= 200; z += 10) s += l.height(x, z); return s / 41; };
  assert.ok(mean(50) > 2, 'no dune');
  assert.ok(mean(72) > -0.3 && mean(72) < 1, 'no beach');
  assert.ok(mean(120) < -0.8 && mean(220) < mean(120), 'the sea floor does not fall');
});

test('names keep the capital of a place inside a sentence', () => {
  assert.deepEqual(['American alligator', 'Great blue heron', 'North American river otter', 'Raccoon'].map(inText), ['American alligator', 'great blue heron', 'North American river otter', 'raccoon']);
});
