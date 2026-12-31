// What only the great hammerhead can do: swim on or sink, save strength on its side, feel a ray under the sand, hold it down, and tear loose from a hook.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feel } from '../game/js/heroes/great_hammerhead.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const ID = 'great_hammerhead';
const reef = await open('reef');

/** A quiet sea: no other animals, and a list of what the shark reports. */
function alone(options) {
  const w = begin(reef, ID, options);
  const { p, life } = w;
  life.all.length = 0;
  life.stock = () => {};
  p.wait = 1e9; // no hooks
  w.told = [];
  const { on } = p;
  p.on = (what, d) => { w.told.push(what); on(what, d); };
  w.run = (seconds, stick) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof stick === 'function' ? stick() : stick); };
  w.put = (x, z, up = 1, yaw = 0) => { p.x = x; p.z = z; p.h = w.land.height(x, z); p.y = p.h + up; p.yaw = yaw; p.v = 0; };
  w.put(134, 0);
  return w;
}

/** A ray under the sand, some way in front of the shark. */
function ray(w, far) {
  const { p, life } = w;
  const c = life.add(SPECIES.southern_stingray, p.x + Math.sin(p.yaw) * far, p.z + Math.cos(p.yaw) * far, { size: 0.7 });
  Object.assign(c, { state: 'idle', t: 1e9, brain: 0, goal: null, buried: true, food: 1 });
  return c;
}

const AHEAD = { x: 0, y: 1 };

test('without swimming it sinks and gets weak, and in the end that costs a heart', () => {
  const w = alone();
  const { p } = w;
  w.put(134, 0, 4);
  w.run(4, AHEAD);
  const high = p.y - p.h;
  w.run(20);
  assert.ok(p.y - p.h < high - 0.5, `from ${high} to ${p.y - p.h} m above the ground`);
  assert.ok(p.breath < 0.75, `strength ${p.breath}`);
  w.run(30);
  assert.equal(p.hearts, 2);
  assert.equal(p.end.why, 'still');
});

test('on its side strength comes back faster, and it turns wider', () => {
  const [side, level] = [true, false].map((leans) => {
    const w = alone();
    const { p } = w;
    w.put(134, 0, 2);
    if (leans) w.press('extra');
    w.run(4, AHEAD);
    p.breath = 0.3;
    p.food = 0.5;
    w.run(5, AHEAD);
    const { yaw, breath, food, roll } = p;
    w.run(1, { x: 1, y: 0 });
    return { breath, food, roll: Math.abs(roll), turned: Math.abs(p.yaw - yaw) };
  });
  assert.ok(side.roll > 0.87 && side.roll < 1.31, `leans ${side.roll}, in nature 50 to 75 degrees`);
  assert.ok(level.roll < 0.2);
  assert.ok(side.breath > level.breath + 0.15);
  assert.ok(side.food > level.food);
  assert.ok(side.turned < level.turned);
});

test('it feels a buried ray only low, slowly and ahead of its head', () => {
  const w = alone();
  const { p } = w;
  w.put(134, 0, 0.4);
  const c = ray(w, 3);
  c.y = c.h;
  p.v = 1;
  const best = feel(p, c);
  assert.ok(best > 0.4, `felt ${best}`);
  p.y = p.h + 2.2;
  assert.equal(feel(p, c), 0, 'not from high up');
  p.y = p.h + 0.4;
  p.v = 2.4;
  assert.ok(feel(p, c) < best * 0.5, 'less when it is quick');
  p.v = 1;
  p.yaw = Math.PI;
  assert.equal(feel(p, c), 0, 'not behind it');
});

test('a hidden ray is found by a slow search, held down and bitten, and one that is bitten too early gets away', () => {
  for (const early of [false, true]) {
    const w = alone();
    const { p } = w;
    w.put(134, 0, 1.5);
    const c = ray(w, 9);
    p.food = 0.4;
    w.run(0.2);
    assert.equal(p.target, null, 'nothing to see');
    w.hold('main');
    for (let t = 0; t < 12 && p.target !== c; t += 1 / 30) w.step(1 / 30, w.to(c.x, c.z));
    assert.equal(p.target, c, 'found');
    assert.ok(c.buried, 'it trusts its hiding place');
    w.hold('main', false);
    w.press('main');
    w.run(0.8);
    assert.equal(p.state, 'pin');
    if (!early) w.run(1.6);
    w.press('main');
    w.run(1.2);
    assert.equal(c.alive, early);
    assert.ok(w.told.includes(early ? 'slip' : 'eat'));
    if (early) assert.equal(c.state, 'flee'); else assert.ok(p.food > 0.6);
    assert.ok(!c.drive, 'nobody holds it any more');
  }
});

test('a ray in the sand bursts out when it comes fast', () => {
  const w = alone();
  const { p } = w;
  w.put(134, 0, 1);
  const c = ray(w, 12);
  for (let t = 0; t < 6 && c.buried; t += 1 / 30) w.step(1 / 30, w.to(c.x, c.z));
  assert.equal(c.buried, false);
  assert.ok(w.away(c) > 2, `${w.away(c)} m away`);
  assert.ok(p.v > 1.9);
});

test('pulling breaks the line of a hook, without it the fight takes a heart, and both leave it weak', () => {
  for (const pulls of [true, false]) {
    const w = alone();
    const { p } = w;
    w.run(3, AHEAD);
    if (!pulls) p.breath = 0.6; // tired already
    p.wait = 0;
    w.run(0.1);
    assert.ok(p.bait, 'bait hangs in the water');
    const b = p.bait;
    w.put(b.x - 2.5, b.z, b.y - b.h, Math.PI / 2);
    w.run(0.1);
    assert.equal(p.target, b);
    w.press('main');
    w.run(0.6);
    assert.ok(p.hook, 'on the hook');
    for (let i = 0; i < 40 && p.hook; i += 1) { if (pulls) w.press('second'); w.run(0.6, { x: 1, y: 0 }); }
    assert.equal(p.hook, null);
    assert.ok(w.told.includes(pulls ? 'loose' : 'cut'));
    assert.equal(p.hearts, pulls ? 3 : 2);
    assert.ok(p.sick > 5);
    assert.ok(Math.hypot(p.x - b.boat.x, p.z - b.boat.z) < 15, 'the line held it');
  }
});

test('after a long fight no heart comes back that day, and a second one is the end', () => {
  const w = alone();
  const { p } = w;
  const fight = () => {
    Object.assign(p, { bait: { boat: { x: p.x + 5, z: p.z } }, hook: { x: p.x + 5, z: p.z, holds: 1 }, breath: 0.3 });
    w.run(9);
  };
  fight();
  assert.equal(p.hearts, 2);
  p.food = 1;
  w.run(40, () => w.to(w.p.x, w.p.z + 9));
  assert.equal(p.hearts, 2, 'it does not get over it today');
  fight();
  assert.equal(p.alive, false);
  assert.equal(p.end.why, 'hook');
});

test('shallow water drains it, and it cannot swim over the crest of the reef', () => {
  const w = alone();
  const { p } = w;
  w.put(36, -100, 0.6, -1.57);
  w.run(12, () => w.to(-10, -100));
  assert.ok(w.told.includes('shallow'));
  assert.ok(p.h < -0.95, `water ${p.h}`);
  assert.ok(p.breath < 0.7);
});

test('it glides on through the night along the edge of the reef', () => {
  const w = alone();
  const { p, story } = w;
  story.at = story.plan.findIndex((g) => g.kind === 'bed');
  story.begin();
  w.put(112, 0, 2);
  w.hour = 21;
  p.lean = true;
  w.run(3, () => w.to(p.x, p.z + 20, 0.6));
  assert.ok(story.bed, `ready to rest at ${p.h} m, ${p.v} m/s, leaning ${p.roll}`);
  w.press('extra');
  w.run(0.2);
  assert.equal(p.state, 'sleep');
  const [x, z] = [p.x, p.z];
  w.run(20);
  assert.ok(Math.hypot(p.x - x, p.z - z) > 8, 'it never stops');
  assert.ok(p.h < -3.4 && p.h > -8, `still at the edge: ${p.h}`);
});

test('the small animals of the reef fear it, the ones it does not eat are never its prey', () => {
  const w = begin(reef, ID);
  ['yellowtail_snapper', 'great_barracuda', 'southern_stingray'].forEach((id) => assert.ok(w.life.fears[id].has(ID), id));
  ['loggerhead_sea_turtle', 'bottlenose_dolphin', 'caribbean_reef_octopus'].forEach((id) => assert.ok(!SPECIES[ID].eats.has(id), id));
});
