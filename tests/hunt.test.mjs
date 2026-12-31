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
  const runs = [1, 2, 3, 4, 5].map((seed) => careless(seed, 80, (t) => ({ x: Math.sin(t * 0.4) * 0.6, y: 0.8 })));
  runs.forEach(({ seen }) => seen.forEach((id) => assert.ok(SPECIES[id].eats.has('marsh_rabbit'), `${id} does not eat rabbits`)));
  assert.ok(runs.every(({ seen }) => seen.size > 0), 'nobody came');
  assert.ok(runs.some(({ grabs }) => grabs.length > 0), 'nobody was ever caught');
  assert.ok(runs.some(({ most }) => most > 0.6), 'no danger was felt');
});

test('two hunters never hunt the player at once', () => {
  const w = begin(marsh, 'marsh_rabbit', { seed: 4 });
  for (let i = 0; i < 1200 && w.p.alive; i += 1) { w.step(0.05, { x: 0.2, y: 0.9 }); assert.ok(w.life.all.filter((c) => c.hunts).length <= 1); }
});

test('every place holds as many animals as one would meet there: never empty, never a zoo', async () => {
  // birds and bigger animals within 60 m on land; fish within 15 m on the reef, where surveys of the Florida Keys count 186 in a circle of 7.5 m (Bohnsack and others, 1999)
  const bird = (s) => Boolean(s.wings) || ['bird', 'soar', 'hawk'].includes(s.kind);
  for (const id of ['everglades', 'paynes', 'canaveral', 'spring', 'cypress', 'scrub', 'pineland', 'mangrove', 'marsh', 'keys', 'reef', 'campus']) {
    const view = id === 'everglades' ? marsh : await open(id); // eslint-disable-line no-await-in-loop
    const w = begin(view, view.place.animals[0], { seed: 2 });
    for (let i = 0; i < 40; i += 1) w.step(0.05);
    const long = (c) => Math.max(...view.herd.kinds[c.s.id].head.size) * c.size;
    const here = [...w.life.all, ...w.life.crowd.bands.filter((b) => b.on).flatMap((b) => b.list.filter((m) => m.show > 0.5 && !(m.out > 0)).map((m) => ({ ...m, s: b.s })))];
    const near = (far, fits) => here.filter((c) => Math.hypot(c.x - w.p.x, c.z - w.p.z) < far && fits(c)).length;
    const birds = near(60, (c) => bird(c.s));
    const big = near(60, (c) => !bird(c.s) && c.s.kind === 'walk' && long(c) > 0.7);
    const flies = near(20, (c) => c.s.kind === 'flit');
    const fish = near(15, (c) => c.s.kind === 'fish');
    if (id === 'reef') { assert.ok(fish >= 150 && fish <= 744, `reef: ${fish} fish within 15 m`); continue; } // eslint-disable-line no-continue
    assert.ok(birds >= 3 && birds <= 45, `${id}: ${birds} birds within 60 m`);
    assert.ok(big <= 14, `${id}: ${big} big animals within 60 m`);
    assert.ok(flies >= 8 && flies <= 100, `${id}: ${flies} insects within 20 m`);
  }
});
