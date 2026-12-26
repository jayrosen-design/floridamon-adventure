// What only the Florida manatee does: it shortens the plants it eats, rises for air by itself, feeds its calf and gets out of the way of boats.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, open } from './stage.mjs';

const lagoon = await open('canaveral');
const spring = await open('spring');
const run = (w, seconds, stick, each) => { for (let i = 0; i < seconds * 30; i += 1) { w.step(1 / 30, typeof stick === 'function' ? stick() : stick); each?.(); } };

/** A motor boat that comes straight at the animal. */
function motor(w, a) {
  const { p, people } = w;
  people.trip = { x: p.x - Math.sin(a) * 60, z: p.z - Math.cos(a) * 60, a, t: 0, sound: 0 };
  return people.trip;
}

test('what a manatee has eaten is shorter, is not eaten twice, and has grown again the next day', () => {
  const w = begin(lagoon, 'florida_manatee', { seed: 3 });
  w.hold('main');
  run(w, 24);
  const { cropped } = w.land;
  assert.ok(cropped.size >= 8, `only ${cropped.size} plants eaten`);
  assert.equal(cropped.size, w.story.eaten.manatee_grass, 'one plant eaten twice');
  const cut = [...cropped];
  assert.ok(cut.slice(0, -1).every(([plant, s]) => plant.s < s * 0.5), 'a plant is as long as before');
  begin(lagoon, 'florida_manatee', { seed: 4 });
  assert.ok(cut.every(([plant, s]) => plant.s === s), 'nothing grew again');
});

test('a manatee on the bottom rises for air by itself, awake or asleep, and never runs out of it', () => {
  const w = begin(spring, 'florida_manatee', { seed: 3 });
  const { p } = w;
  let [breaths, least] = [0, 1];
  const { on } = p;
  p.on = (what, d) => { if (what === 'blow') breaths += 1; on(what, d); };
  w.press('second');
  run(w, 8);
  assert.ok(p.low && p.y < p.h + 0.5, 'does not lie on the bottom');
  run(w, 220, undefined, () => { p.food = 0.7; least = Math.min(least, p.breath); });
  assert.ok(breaths >= 2 && breaths <= 4, `${breaths} breaths in 220 s at rest`);
  assert.ok(least > 0.1, 'too late for air');
  p.sleep();
  breaths = 0;
  run(w, 130, undefined, () => { assert.equal(p.state, 'sleep', 'woke up for air'); });
  assert.ok(breaths >= 1 && p.y < p.h + 0.8, 'no breath while asleep, or it did not sink again');
  assert.equal(p.hearts, 3);
});

test('the calf keeps to its mother, never lies on land, and drinks only while she is still and has called it', () => {
  const w = begin(spring, 'florida_manatee', { seed: 3 });
  const { p, story } = w;
  let far = 0;
  let n = 0;
  run(w, 60, () => { n += 1; return { x: Math.sin(n / 200), y: Math.cos(n / 200) }; }, () => { far = Math.max(far, p.calf.away); assert.ok(p.calf.h < -0.3, 'the calf is on land'); });
  assert.ok(far < 4, `the calf fell ${far.toFixed(1)} m behind`);
  story.at = 1;
  story.begin();
  run(w, 12);
  assert.equal(story.goal.have, 0, 'drank without a call');
  w.press('extra');
  run(w, 5);
  assert.ok(story.goal.have > 0.5, 'does not drink');
  const { have } = story.goal;
  run(w, 3, { x: 0, y: 1 });
  assert.ok(story.goal.have < have + 1, 'drinks from a mother who swims off');
  run(w, 16);
  assert.equal(story.goal.kind, 'mate', 'never full');
});

test('a motor boat in the lagoon hits a manatee that stays, misses one that swims aside, and keeps to the water', () => {
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const hits = [false, true].map((aside) => {
      const w = begin(lagoon, 'florida_manatee', { seed: 5 });
      const { p } = w;
      p.grace = 0;
      const b = motor(w, a);
      run(w, 20, () => (aside ? w.to(p.x + Math.cos(a) * 9, p.z - Math.sin(a) * 9) : undefined), () => { p.food = 0.5; assert.ok(!w.people.trip || lagoon.land.height(b.x, b.z) < -0.4, 'the boat drives over land'); });
      return 3 - p.hearts;
    });
    assert.deepEqual(hits, [1, 0], `boat from ${a.toFixed(1)}`);
  }
});

test('in deep water a motor boat passes over a manatee that has sunk', () => {
  const w = begin(lagoon, 'florida_manatee', { seed: 5 });
  const { p } = w;
  Object.assign(p, { x: 190, z: 20, grace: 0 });
  w.press('second');
  run(w, 9);
  assert.ok(p.h < -2 && p.y < -1.2, 'has not sunk');
  p.breath = 1;
  motor(w, 0);
  run(w, 14, undefined, () => { p.food = 0.5; });
  assert.equal(p.hearts, 3, 'hit on the bottom');
});

test('two manatees greet nose to nose, before anything else that the button could do, and never lie in each other', () => {
  const w = begin(lagoon, 'florida_manatee', { seed: 5 });
  const { p, story } = w;
  story.at = 2;
  story.begin();
  const { mate } = story;
  let near = 1e9;
  run(w, 40, () => (w.away(mate) > 2.6 ? w.to(mate.x, mate.z) : undefined), () => { near = Math.min(near, w.away(mate)); });
  assert.ok(near > 1, `${near.toFixed(2)} m from middle to middle`);
  assert.equal(p.hero.buttons(p, story).main[0], 'nuzzle');
  w.press('main');
  run(w, 2);
  assert.equal(p.state, 'nuzzle');
  assert.equal(p.prey, mate);
  assert.ok(Math.abs(w.away(mate) - 2.7) < 0.4, `noses ${(w.away(mate) - 2.7).toFixed(2)} m apart`);
});
