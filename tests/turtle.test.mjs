// What only the loggerhead sea turtle can do: breathe, tear loose from a net, tell a bag from a jelly, sleep under a ledge, and nest on a dark beach.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { against } from '../game/js/heroes/nesting.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const ID = 'loggerhead_sea_turtle';
const [reef, cape] = [await open('reef'), await open('canaveral')];

/** A quiet world: no other animals, and a list of what the turtle reports. */
function alone(view, options) {
  const w = begin(view, ID, options);
  const { p, life } = w;
  life.all.length = 0;
  life.stock = () => {};
  life.hunt.wait = 1e9; // nobody hunts us
  w.told = [];
  const { on } = p;
  p.on = (what, d) => { w.told.push(typeof d === 'string' ? `${what} ${d}` : what); on(what, d); };
  w.run = (seconds, stick) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof stick === 'function' ? stick() : stick); };
  w.put = (x, z, up = 0.3) => { p.x = x; p.z = z; p.h = w.land.height(x, z); p.y = p.h + up; p.v = 0; };
  return w;
}

/** The turtle on the beach at eleven at night, with nothing but the nest in mind. */
function ashore(x = 66, z = -36) {
  const w = alone(cape);
  w.hour = 23;
  w.story.at = w.story.plan.findIndex((g) => g.kind === 'nest');
  w.put(x, z, 0.13);
  w.run(0.2);
  w.p.walks = 0;
  return w;
}

test('the turtle rises to breathe when asked, and one breath lasts for a long dive', () => {
  const w = alone(reef);
  const { p } = w;
  p.breath = 0.5;
  w.press('extra');
  w.run(12);
  assert.ok(w.told.includes('blow'));
  assert.ok(p.breath > 0.85, `breath ${p.breath}`);
  w.run(70, { x: 0, y: 0.6 });
  assert.equal(p.hearts, 3);
});

test('hard strokes tear it loose from a net, and without them its air runs out', () => {
  for (const fights of [true, false]) {
    const w = alone(reef);
    const { p } = w;
    w.put(p.net.x, p.net.z, 0.8);
    w.run(0.2);
    assert.ok(p.net.holds > 0, 'the net holds');
    const [x, z] = [p.x, p.z];
    if (fights) for (let i = 0; i < 4; i += 1) { w.press('second'); w.run(1.8, { x: 0, y: 1 }); } else w.run(60, { x: 0, y: 1 });
    assert.equal(w.told.includes('loose'), fights);
    assert.equal(p.hearts, fights ? 3 : 2);
    if (fights) assert.ok(Math.hypot(p.x - x, p.z - z) > 1, 'it swims on');
  }
});

test('a plastic bag is no meal and makes it ill, a moon jelly feeds it', () => {
  const w = alone(reef);
  const { p, life } = w;
  p.food = 0.5;
  const at = () => [p.x + Math.sin(p.yaw), p.z + Math.cos(p.yaw)];
  let [x, z] = at();
  p.bag = { bag: true, alive: true, x, y: p.y, z, h: p.h, t: 0, seed: 1, size: 0.4, glow: 0, s: { feed: 0, far: 0 } };
  w.run(0.1);
  w.press('main');
  w.run(1.3);
  assert.ok(w.told.includes('bag'));
  assert.ok(p.food < 0.45 && p.sick > 0);
  [x, z] = at();
  const before = p.food;
  const jelly = life.add(SPECIES.moon_jelly, x, z);
  jelly.y = p.y;
  w.run(0.1);
  w.press('main');
  w.run(1.3);
  assert.ok(w.told.includes('eat'), 'the jelly is eaten');
  assert.ok(p.food > before);
});

test('a bite during a strong stroke lands on the shell, any other bite hurts', () => {
  for (const [stroke, hearts] of [[true, 3], [false, 2]]) {
    const w = alone(reef);
    w.run(0.1);
    w.p.grace = 0;
    if (stroke) { w.press('second'); w.run(0.2); }
    w.p.hurt({ x: w.p.x + 1, z: w.p.z });
    assert.equal(w.p.hearts, hearts);
  }
});

test('it scrubs its shell and sleeps only under a ledge', () => {
  const w = alone(reef);
  const { p } = w;
  const [s] = p.shelves;
  w.story.at = w.story.plan.findIndex((g) => g.kind === 'bed');
  w.hour = 21;
  w.put(s.x + 12, s.z);
  w.run(3);
  assert.ok(!w.story.bed, 'open sand is no bed');
  w.put(s.x, s.z, 0.2);
  w.run(3);
  assert.ok(w.story.bed, 'the ledge is one');
  w.press('main');
  w.run(1.5);
  assert.ok(w.told.includes('scrub'));
  w.press('main');
  w.run(0.2);
  w.put(s.x + 12, s.z); // a current carried it out from under the rock
  w.run(1);
});

test('by day the beach is closed to it, at night it can crawl up', () => {
  const w = alone(cape);
  w.put(118, -36);
  w.run(40, () => w.to(60, -36));
  assert.ok(w.p.h < -0.3, `by day it got up to ${w.p.h.toFixed(2)} m`);
  const n = ashore(74);
  n.run(40, () => n.to(60, -36));
  assert.ok(n.p.h > 1, `at night it got up to ${n.p.h.toFixed(2)} m`);
  assert.ok(n.p.trail.length > 12, 'and left a track');
  assert.ok(n.told.includes('pant'), 'and had to rest');
});

test('a nest needs a dry and dark place, and holds about a hundred eggs', () => {
  const wet = ashore(71);
  assert.equal(against(wet.p), 'damp');
  wet.press('main');
  wet.run(0.1);
  assert.equal(wet.p.nest, null);
  const w = ashore();
  const { p } = w;
  assert.equal(against(p), null);
  for (const step of ['pit', 'dig', 'lay', 'cover']) {
    if (step !== 'dig') w.press('main');
    w.run(0.1);
    assert.equal(p.nest.step, step);
    w.run({ pit: 7.3, dig: 14, lay: 23, cover: 9.6 }[step]);
  }
  assert.equal(p.nest.step, 'done');
  assert.ok(p.nest.eggs === p.nest.all && p.nest.eggs >= 98 && p.nest.eggs <= 130, `${p.nest.eggs} eggs`);
});

test('a flashlight turns it back to the sea, unless it lies still while the light passes', () => {
  const w = ashore();
  const { p } = w;
  p.lamp = { x: p.x + 1, z: p.z - 5, way: 1, yaw: 0, sweep: 0, t: 0, step: 0 };
  p.lit = 0;
  w.run(5, { x: 0.3, y: 0.4 });
  assert.ok(p.shy, 'a false crawl');
  assert.equal(against(p), 'shy');
  w.run(60, () => w.to(110, -36));
  assert.ok(!p.shy, 'from the sea it can try again');
  const s = ashore();
  s.p.lamp = { x: s.p.x + 6, z: s.p.z - 12, way: 1, yaw: 0, sweep: 0, t: 0, step: 0 };
  s.p.lit = 0;
  s.run(18);
  assert.ok(!s.p.shy, 'the light has passed');
});

test('at bedtime no button calls for scrubbing, and on the beach the words say what to do there', () => {
  const w = alone(reef);
  const [s] = w.p.shelves;
  w.story.at = w.story.plan.findIndex((g) => g.kind === 'bed'); w.story.begin();
  w.hour = 21;
  w.put(s.x, s.z, 0.2);
  w.run(3);
  assert.ok(!w.p.hero.buttons(w.p, w.story).main[2]?.want);
  const n = ashore(70); // still damp from the tide
  n.story.at = n.story.plan.findIndex((g) => g.kind === 'nest'); n.story.begin();
  n.run(1);
  assert.match(n.story.goal.hint, /crawl up/i);
  n.run(17);
  assert.ok(n.p.nest || against(n.p) === null || n.story.mark(), 'nobody shows a good place');
});

test('a turtle that bites on and on still comes up for air by itself', () => {
  const w = alone(reef);
  const { p, life, land } = w;
  const at = land.find(life.rnd, p.x, p.z, 0, 120, (h, x, z) => h < -7 && !p.shelves.some((s) => Math.hypot(s.x - x, s.z - z) < 12), 2000);
  assert.ok(at, 'no deep water');
  w.put(at.x, at.z, 0.2);
  p.breath = 0.3;
  life.add(SPECIES.moon_jelly ?? SPECIES.queen_conch, p.x + 0.6, p.z + 0.6, { keep: true });
  for (let i = 0; i < 60 * 30; i += 1) { if (i % 8 === 0) w.press('main'); w.step(1 / 30, { x: 0.2, y: 0.3 }); }
  assert.ok(!w.told.some((s) => /^hurt|^die/.test(s)) && p.hearts === 3, w.told.join(' ').slice(-200));
  assert.ok(w.told.includes('blow'));
});

test('after a scare the words and the mark lead back into the water', () => {
  const w = ashore();
  w.run(0.5); w.p.shy = true; w.run(0.5);
  assert.match(w.story.goal.hint, /back into the water/);
  const m = w.story.mark();
  assert.ok(m && w.land.height(m.x, m.z) < -0.3, `mark at ${m && w.land.height(m.x, m.z).toFixed(2)} m`);
});

test('back in the sea after the nest, a mark leads out to where it can rest', () => {
  const w = alone(cape); const { p, story } = w; w.hour = 5;
  story.at = story.plan.findIndex((g) => g.kind === 'bed'); story.begin();
  w.put(107, -9.5, 0.1); w.run(3);
  assert.ok(p.h > -1.2 && !story.bed, 'too shallow to rest');
  for (let t = 0; t < 40 && !story.bed; t += 1 / 30) { const m = story.mark(); assert.ok(m || story.bed || p.still < 1, 'no mark'); w.step(1 / 30, m && Math.hypot(m.x - p.x, m.z - p.z) > 2 ? w.to(m.x, m.z) : { x: 0, y: 0 }); }
  assert.ok(story.bed, `no bed at ${p.h.toFixed(2)} m`);
});
