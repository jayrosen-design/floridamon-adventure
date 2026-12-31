// The tide of the salt marsh: the land sinks and rises as NOAA says, everything rooted goes with it, and the wild animals keep up.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPECIES } from '../game/js/species.js';
import Tide, { level, passes } from '../game/js/tide.js';
import { begin, open } from './stage.mjs';

const view = await open('marsh');
const { land, place } = view;
const { tides } = place.water;

test('the water passes the high and the low marks that NOAA gives, and nothing else', () => {
  tides.forEach(([h, m]) => { if (h >= 0 && h < 24) assert.ok(Math.abs(level(tides, h) - m) < 1e-6, `${h} h`); });
  // NOAA's own hourly heights for that day, minus 0.562 m from its chart datum to half tide
  [[6, 0.064], [12, 0.305], [18, -0.022], [21, -0.613]].forEach(([h, m]) => assert.ok(Math.abs(level(tides, h) - m) < 0.03, `${h} h: ${level(tides, h).toFixed(3)} and not ${m}`));
  const flood = passes(tides, 0.15, 9, true);
  assert.ok(flood > 10.5 && flood < 12, `the flood passes 15 cm at ${flood}`);
  assert.ok(passes(tides, 0.15, 15, false) > 16.5);
});

test('land, plants and shader offset move together and come back exactly', () => {
  const plants = land.chunks.flat();
  const [y, h] = [plants.map((p) => p.y), land.height(-89, -189)];
  for (let t = 0; t < 0.6; t += 0.007) { land.sink(t); assert.ok(Math.abs(land.tide - land.rooted) < 0.0201); }
  assert.ok(Math.abs(land.height(-89, -189) - (h - land.tide)) < 1e-6);
  plants.forEach((p, i) => { if (!p.float) assert.ok(Math.abs(p.y - (y[i] - land.rooted)) < 1e-4); else assert.equal(p.y, y[i]); });
  land.sink(0);
  plants.forEach((p, i) => assert.ok(Math.abs(p.y - y[i]) < 1e-4));
});

test('through one day of tides the wild animals stay where they can live, and the marsh does not empty', () => {
  const w = begin(view, 'marsh_rabbit', { seed: 3 });
  const { life, p } = w;
  assert.equal(land.tide, 0, 'without an animal that lives by it there is no tide');
  life.tide = new Tide(life);
  life.tide.step(0, 6.5, true);
  let [lost, all] = [0, 0];
  for (let hour = 6.5; hour < 21; hour += 0.05 / 40) {
    life.update(0.05, w.time += 0.05, hour, { ...p, alive: false, seen: 0, id: '' });
    if (Math.floor(w.time) !== Math.floor(w.time - 0.05) && w.time > 20) life.all.forEach((c) => {
      assert.ok([c.x, c.y, c.z].every(Number.isFinite), c.s.id);
      if (c.air || ['soar', 'flit', 'hawk'].includes(c.s.kind)) return;
      all += 1;
      const h = c.s.digs ? c.h + land.tide : c.h;
      if (h < c.s.zone[0] - 0.25 || h > c.s.zone[1] + 0.25) lost += 1;
      if (c.s.kind === 'fish' && !c.leap) assert.ok(c.y < 0.15, `a ${c.s.id} hangs in the air at ${c.y}`);
    });
  }
  assert.ok(lost / all < 0.05, `${lost} of ${all} looks found an animal far outside its zone`);
  const kinds = new Set(life.all.map((c) => c.s.id));
  assert.ok(kinds.size > 18, `${kinds.size} kinds`);
  assert.ok(SPECIES.blue_crab && kinds.has('blue_crab'));
  land.sink(0);
});
