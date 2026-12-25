// The rules of the world: who lives where, who eats whom, and that the land is the measured one.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import Land from '../game/js/land.js';
import { readSurvey } from '../game/js/load.js';
import { HEROES } from '../game/js/player.js';
import { PLACES } from '../game/js/places.js';
import { FAUNA, SPECIES } from '../game/js/species.js';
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

test('the food web names only real kinds, and none eats itself', () => {
  Object.entries(SPECIES).forEach(([id, s]) => s.eats.forEach((p) => {
    assert.ok(SPECIES[plain(p)], `${id} eats ${p}, which does not exist`);
    assert.notEqual(p, id);
  }));
});

test('in every place each playable animal finds prey, and the frog has hunters', () => {
  Object.entries(FAUNA).forEach(([place, fauna]) => {
    const { marsh = [], dune } = PLACES[place];
    PLACES[place].animals.forEach((hero) => {
      const [x] = PLACES[place].start[hero];
      const here = Object.keys(fauna).filter((id) => dune === undefined || x < dune || !marsh.includes(id));
      assert.ok(here.some((id) => SPECIES[hero].eats.has(id)), `${hero} starves in ${place}`);
      if (hero === 'pig_frog') assert.ok(here.some((id) => SPECIES[id].eats.has(hero)), `nothing hunts the frog in ${place}`);
    });
  });
});

test('pond animals stay out of the sea at the Cape', () => {
  const { marsh, beach } = PLACES.canaveral;
  [...marsh, ...beach].forEach((id) => assert.ok(FAUNA.canaveral[id], `${id} is not at the Cape`));
  assert.equal(marsh.filter((id) => beach.includes(id)).length, 0);
});

test('every playable animal starts where it can stand', async () => {
  for (const id of Object.keys(PLACES)) {
    const l = await land(id); // eslint-disable-line no-await-in-loop
    PLACES[id].animals.forEach((hero) => {
      const [x, z] = PLACES[id].start[hero];
      assert.ok(l.height(x, z) > (HEROES[hero].deepest ?? -1), `${hero} in ${id} starts in deep water`);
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
