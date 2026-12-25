// The day of each animal: goals come in order, and only the right thing at the right time counts.
import assert from 'node:assert/strict';
import test from 'node:test';
import Story from '../game/js/story.js';

function day(id, number = 1) {
  const all = [];
  const life = {
    hour: 9,
    stats: {},
    land: { find: () => ({ x: 9, z: 9, h: 0 }), coverAt: () => life.cover, vegAt: () => 0 },
    cover: 0,
    flora: { perch: () => ({ x: 5, y: 8, z: 0 }) },
    add(s, x, z, more) { const c = { s, x, y: 0, z, ...more }; all.push(c); return c; },
  };
  const player = { id, x: 0, y: 0, z: 0, h: 0.1, still: 0, size: 1, alive: true, state: 'free', s: { id, like: [-1, 1], zone: [-1, 1] } };
  const story = new Story(player, life, number, 1);
  return { life, player, story };
}
const wait = (story, seconds, sun = 0.5) => { for (let i = 0; i < seconds * 10; i += 1) story.update(0.1, sun); };
const meal = { s: { id: 'bluegill' } };

test('an alligator warms up only on land, at rest and in the sun', () => {
  const { player, story } = day('american_alligator');
  assert.equal(story.goal.kind, 'bask');
  wait(story, 20);
  player.still = 1; player.h = -1; wait(story, 20);
  player.h = 0.1; wait(story, 20, 0);
  assert.equal(story.goal.kind, 'bask', 'warm without lying in the sun');
  wait(story, 9);
  assert.equal(story.goal.kind, 'eat');
});

test('a heron eats, climbs, mates and roosts, in that order', () => {
  const { life, player, story } = day('great_blue_heron');
  [1, 2, 3].forEach(() => { assert.equal(story.goal.kind, 'eat'); story.ate(meal); });
  assert.equal(story.goal.kind, 'high');
  assert.deepEqual([story.mark().x, story.mark().z], [5, 0]);
  player.perch = {}; wait(story, 0.1);
  assert.equal(story.goal.kind, 'mate');
  Object.assign(story.mate, { x: 60, z: 0 }); story.called(); wait(story, 5);
  assert.equal(story.goal.kind, 'mate', 'a call was heard 60 m away');
  Object.assign(story.mate, { x: 1, z: 0 }); story.called(); wait(story, 5);
  assert.equal(story.goal.kind, 'bed');
  assert.equal(story.bed, false, 'went to bed in the morning');
  life.hour = 20;
  assert.equal(story.bed, true);
  player.perch = null;
  assert.equal(story.bed, false, 'slept on the ground');
});

test('a mate that cannot find the way still arrives', () => {
  const { player, story } = day('pig_frog');
  story.at = 2; story.begin(); story.life.land.find = () => null;
  Object.assign(story.mate, { x: 40, z: 40 }); player.still = 1; story.called();
  wait(story, 40);
  assert.equal(story.goal.kind, 'bed');
});

test('later days ask for more meals, but never more than six', () => {
  assert.deepEqual([1, 2, 4, 9].map((n) => day('pig_frog', n).story.plan[0].need), [3, 4, 6, 6]);
});
