// Hunters and crowds: who comes for the player, what helps against them, and whether every place is full of life.
import assert from 'node:assert/strict';
import test from 'node:test';
import PLACES, { FAUNA } from '../game/js/places.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

test('whoever lives in a crowd is known, and belongs to the place', () => {
  Object.values(PLACES).forEach((place) => place.crowd.forEach(({ id }) => {
    assert.ok(SPECIES[id], `${id} is no species`);
    assert.ok(FAUNA[place.id][id], `${id} is missing in the fauna of ${place.id}`);
  }));
});

const marsh = await open('everglades');

/** A rabbit that never looks out for itself, for some seconds. */
function careless(seed, seconds, stick) {
  const w = begin(marsh, 'marsh_rabbit', { seed });
  const [seen, grabs, near] = [new Set(), [], []];
  const { on } = w.p;
  w.p.on = (what, d) => { if (what === 'grab') grabs.push(d.s.id); on(what, d); };
  for (let i = 0; i < seconds * 20 && w.p.alive; i += 1) {
    w.step(0.05, stick(w.time));
    if (w.life.hunt.by) seen.add(w.life.hunt.by.s.id);
    near.push(w.life.hunt.danger);
  }
  return { w, seen, grabs, most: Math.max(...near) };
}

test('a careless rabbit is hunted by those who eat rabbits, and is caught', () => {
  const runs = [1, 2, 3].map((seed) => careless(seed, 80, (t) => ({ x: Math.sin(t * 0.4) * 0.6, y: 0.8 })));
  runs.forEach(({ seen }) => seen.forEach((id) => assert.ok(SPECIES[id].eats.has('marsh_rabbit'), `${id} does not eat rabbits`)));
  assert.ok(runs.every(({ seen }) => seen.size > 0), 'nobody came');
  assert.ok(runs.some(({ grabs }) => grabs.length > 0), 'nobody was ever caught');
  assert.ok(runs.some(({ most }) => most > 0.6), 'no danger was felt');
});

test('two hunters never hunt the player at once', () => {
  const w = begin(marsh, 'marsh_rabbit', { seed: 4 });
  for (let i = 0; i < 1200 && w.p.alive; i += 1) { w.step(0.05, { x: 0.2, y: 0.9 }); assert.ok(w.life.all.filter((c) => c.hunts).length <= 1); }
});

test('every place is full of life round the player', async () => {
  const least = { everglades: 150, paynes: 150, canaveral: 110, reef: 300, spring: 130, cypress: 130, scrub: 80, pineland: 90, mangrove: 130 };
  for (const [id, n] of Object.entries(least)) {
    const view = id === 'everglades' ? marsh : await open(id); // eslint-disable-line no-await-in-loop
    const w = begin(view, view.place.animals[0], { seed: 2 });
    for (let i = 0; i < 40; i += 1) w.step(0.05);
    const many = w.life.all.length + w.life.crowd.bands.reduce((a, b) => a + b.list.filter((m) => m.show > 0.5).length, 0);
    assert.ok(many >= n, `${id}: only ${many}`);
  }
});
