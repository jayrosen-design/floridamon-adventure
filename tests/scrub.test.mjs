// The ways of the scrub animals: jay families with a guard, burrows as a refuge, skinks that stay in the sand.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, open } from './stage.mjs';

const view = await open('scrub');

/** Watches the wild animals at one spot while nobody plays. */
function watch(x, z, hour, seconds, look, seed = 7) {
  const w = begin(view, 'palamedes_swallowtail', { seed });
  const nobody = { ...w.p, x, z, y: 40, alive: false, seen: 0, id: '', grace: 9 };
  w.life.all.length = 0;
  w.life.hour = hour;
  w.life.stock(nobody, true);
  for (let i = 0; i < seconds * 30; i += 1) { view.frame += 1; w.life.update(1 / 30, i / 30, hour, nobody); look(w.life, i / 30, nobody); }
  return w.life;
}

test('a jay family has one guard on a bush while the others feed on the ground', () => {
  let [guarded, fed, n] = [0, 0, 0];
  // three mornings, because on some of them the family soon wanders out of sight
  [7, 1, 3].forEach((seed) => watch(-100, 30, 9, 120, (life, t) => {
    const jays = life.all.filter((c) => c.s.id === 'florida_scrub_jay');
    const home = jays.find((c) => !c.lead);
    if (t < 20 || !home || home.hidden > life.time) return;
    n += 1;
    if (home.guard?.perch && home.guard.y > home.guard.h + 0.4) guarded += 1;
    if (jays.filter((c) => !c.perch && !c.air).length >= 2) fed += 1;
  }, seed));
  assert.ok(n > 1800, `the family was in the open for ${n} steps`);
  assert.ok(guarded / n > 0.6, `guarded ${guarded} of ${n}`);
  assert.ok(fed / n > 0.4, `fed ${fed} of ${n}`);
});

test('a hawk above sends the whole jay family into the bushes', () => {
  let sent = null;
  let hidden = 0;
  watch(-100, 30, 9, 40, (life, t) => {
    const jays = life.all.filter((c) => c.s.id === 'florida_scrub_jay');
    if (t > 15 && !sent) { const hawk = life.all.find((c) => c.s.id === 'red_tailed_hawk'); jays.forEach((c) => { (c.lead ?? c).calm = 0; }); Object.assign(hawk, { x: jays[0].x, z: jays[0].z, y: 18, air: true, tree: null, state: 'up' }); sent = t; }
    if (sent && t < sent + 8) hidden = Math.max(hidden, jays.filter((c) => c.perch?.deep).length / jays.length);
  });
  assert.ok(hidden >= 0.8, `${(hidden * 100).toFixed(0)} percent of the jays were hidden`);
});

test('small animals flee into a burrow, stay out of reach and come out again', () => {
  const [ins, outs] = [new Set(), new Set()];
  watch(-100, 30, 10, 200, (life, t) => life.all.forEach((c) => {
    if (!['florida_scrub_lizard', 'eastern_cottontail'].includes(c.s.id)) return;
    if (Math.floor(t) % 40 === 39 && !c.den) life.alarm = { x: c.x + 6, z: c.z, r: 30, t: 1 };
    if (c.den) { ins.add(c); assert.ok(c.y < -1 && c.air, 'out of reach in the burrow'); } else if (ins.has(c)) { outs.add(c); assert.ok(c.y > c.h - 0.2, 'back above the ground'); }
  }));
  assert.ok(ins.size >= 2 && outs.size >= 1, `${ins.size} went in, ${outs.size} came out`);
});

test('sand skinks stay in open sand', () => {
  let [bare, n] = [0, 0];
  watch(-100, 30, 9, 60, (life, t) => { if (t > 1) life.all.filter((c) => c.s.id === 'florida_sand_skink').forEach((c) => { n += 1; if (view.land.vegAt(c.x, c.z) < 0.05) bare += 1; }); });
  assert.ok(n > 0 && bare / n > 0.8, `${bare} of ${n}`);
});
