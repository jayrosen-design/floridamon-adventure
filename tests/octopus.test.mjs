// What only the octopus can do: vanish, squirt ink, feel for prey under its web, close its den, and grow an arm again.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const view = await open('reef');
const STILL = { x: 0, y: 0 };
const SPOT = { rock: [79, -15], sand: [43.5, -47.5] };

/** An octopus at a spot, left in peace. */
function octopus(where = 'rock', seed = 5) {
  const w = begin(view, 'caribbean_reef_octopus', { seed });
  const { p } = w;
  const run = (seconds, stick = STILL) => { for (let i = 0; i < seconds * 30; i += 1) w.step(1 / 30, stick); };
  const [x, z] = SPOT[where];
  Object.assign(p, { x, z, y: p.land.height(x, z), heads: null, calm: 1e9 });
  w.life.all.length = 0;
  w.life.crowd.bands.length = 0;
  w.life.stock = () => {};
  p.arms.settle(p.x, p.y, p.z, p.yaw);
  run(3.5);
  return { w, p, run };
}

/** A hunter close by that is hungry. */
function hunter(w, id, x, z, more = {}) {
  const c = w.life.add(SPECIES[id], x, z, { food: 0.3, state: 'idle', t: 0, ...more });
  c.y = w.p.y + 0.2;
  return c;
}

test('holding still hides it, on rock sooner than on sand', () => {
  const after = (where, seconds) => { const { p, run } = octopus(where); run(1, { x: 0, y: 0.8 }); const moving = p.seen; run(seconds); return [moving, p.seen]; };
  const [rock, sand] = [after('rock', 1), after('sand', 1)];
  assert.ok(rock[0] > 0.45 && rock[1] < 0.22, `rock ${rock}`);
  assert.ok(sand[0] > rock[0] + 0.2 && sand[1] > 0.3, `sand ${sand}`);
  assert.ok(after('sand', 4)[1] < 0.22);
});

test('a hunter finds an octopus that crawls and swims past one that holds still', () => {
  const visit = (stick, seed) => {
    const { w, p, run } = octopus('rock', seed);
    const c = hunter(w, seed % 2 ? 'green_moray' : 'nurse_shark', p.x + 4, p.z + 3, { side: 0.7, told: false, past: false });
    Object.assign(p, { by: c, calm: 30, grace: 0 });
    let hunted = false;
    for (let i = 0; i < 30 && !hunted; i += 1) { run(0.5, stick); hunted = (c.prey === p || p.hearts < 3) && Math.hypot(c.x - p.x, c.z - p.z) > 0.4; if (c.prey === p) break; } // one that swims right into it is not fooled
    return hunted;
  };
  const seeds = [1, 2, 3, 4, 5, 6];
  assert.equal(seeds.filter((s) => visit(STILL, s)).length, 0);
  assert.ok(seeds.filter((s) => visit({ x: 0.1, y: 0.7 }, s)).length >= 5);
});

test('a hunter right beside it is not fooled any more, but loses it in the ink', () => {
  const chased = (press) => {
    const { w, p, run } = octopus();
    const c = hunter(w, 'green_moray', p.x + 0.9, p.z, { state: 'hunt', prey: p, t: 10 });
    p.grace = 0;
    if (press) w.press('second');
    run(0.4);
    return { lost: c.prey !== p, p, run };
  };
  assert.equal(chased(false).lost && chased(false).p.hearts === 3, false);
  const { lost, p, run } = chased(true);
  assert.ok(lost && p.ink < 0.1 && p.v > 1);
  run(3);
  assert.equal(p.hearts, 3);
});

test('prey under a coral is caught by pushing to where it pushes, and slips out on the other side', () => {
  const feel = (turn) => {
    const { w, p, run } = octopus();
    const nook = p.nooks.sort((a, b) => w.away(a) - w.away(b))[0];
    Object.assign(p, { x: nook.x + 0.5, z: nook.z, heads: null, fedOnce: true });
    run(0.2);
    p.nooks = [nook];
    w.press('main');
    for (let i = 0; i < 40 && p.web?.stage !== 'feel'; i += 1) run(1 / 30);
    assert.equal(p.web?.stage, 'feel');
    for (let i = 0; i < 40 && p.web?.stage === 'feel'; i += 1) { const a = p.web.side + turn; run(1 / 30, { x: -Math.sin(a), y: Math.cos(a) }); }
    return { ate: Object.keys(w.story.eaten), fled: w.life.all.filter((c) => c.state === 'flee').length, id: nook.id };
  };
  const right = feel(0);
  assert.deepEqual(right.ate, [right.id]);
  const wrong = feel(Math.PI);
  assert.deepEqual([wrong.ate, wrong.fled], [[], 1]);
});

test('its arms stay whole and out of the ground, whatever it does', () => {
  const { w, p, run } = octopus();
  let worst = 0;
  for (let i = 0; i < 90; i += 1) {
    if (i % 9 === 3) { p.rest = 1; w.press('second'); }
    if (i % 9 === 6) w.press('main');
    run(0.5, { x: Math.sin(i * 1.7), y: Math.cos(i * 1.1) });
    p.arms.arms.forEach((a) => {
      for (let j = 1; j < 9; j += 1) worst = Math.max(worst, Math.hypot(a.p[j * 3] - a.p[j * 3 - 3], a.p[j * 3 + 1] - a.p[j * 3 - 2], a.p[j * 3 + 2] - a.p[j * 3 - 1]) / a.long[j - 1]);
      assert.ok(a.p[25] > p.land.height(a.p[24], a.p[26]) - 0.05, 'a tip is under the ground');
    });
  }
  assert.ok(worst < 2.2, `an arm was pulled to ${worst.toFixed(2)} times its length`);
});

test('a torn off arm makes ink, costs a heart and grows again', () => {
  const { w, p, run } = octopus();
  const c = hunter(w, 'nurse_shark', p.x + 0.8, p.z);
  p.grace = 0;
  p.hurt(c);
  run(0.2);
  const stub = p.arms.arms.filter((a) => a.whole < 0.5);
  assert.deepEqual([p.hearts, stub.length], [2, 1]);
  assert.ok(p.ink < 0.1);
  w.life.all.length = 0;
  p.food = 1;
  run(80);
  assert.ok(stub[0].whole > 0.95 && p.hearts === 3);
});

test('it can sleep only in its own den, in the morning, and three stones close the door', () => {
  const { w, p, run } = octopus();
  while (w.story.goal.kind !== 'stones') w.story.done();
  const { den } = p;
  const go = (at) => { Object.assign(p, { x: at.x, z: at.z, heads: null }); run(0.4); };
  den.stones.forEach((s) => { go(s); go(den.mouth); });
  assert.equal(w.story.goal.kind, 'bed');
  w.hour = 5;
  run(1);
  assert.ok(w.story.bed);
  go({ x: den.x + 3, z: den.z });
  run(1);
  assert.equal(w.story.bed, false);
  go(den.mouth);
  run(1);
  w.press('extra');
  run(3);
  assert.ok(w.asleep && w.away(den) < 0.3);
  den.stones.forEach((s) => assert.ok(Math.hypot(s.x - den.mouth.x, s.z - den.mouth.z) < 0.4, 'a stone is not at the door'));
});
