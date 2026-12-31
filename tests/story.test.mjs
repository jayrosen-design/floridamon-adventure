// The day of each animal: goals come in order, and only the right thing at the right time counts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { browse, patches } from '../game/js/heroes/graze.js';
import { NERVE } from '../game/js/hunt.js';
import Life from '../game/js/life.js';
import Player from '../game/js/player.js';
import Story, { FULL } from '../game/js/story.js';

function day(id, number = 1, nerve = 'calm') {
  const all = [];
  const life = {
    hour: 9,
    stats: {},
    hunt: { level: NERVE[nerve] },
    crowd: { near: () => null },
    land: { find: () => ({ x: 9, z: 9, h: 0 }), coverAt: () => life.cover, vegAt: () => 0 },
    cover: 0,
    flora: { perch: () => ({ x: 5, y: 8, z: 0 }) },
    all,
    full: (f) => !f.empty,
    blooms: () => [{ id: 'tickseed', x: 2, y: 0.5, z: 0, d: 2, empty: true }, { id: 'tickseed', x: 4, y: 0.5, z: 0, d: 4 }],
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

test('a butterfly warms up, sips, dances and roosts, and is shown only fresh flowers', () => {
  const { life, player, story } = day('palamedes_swallowtail');
  Object.assign(player, { h: -0.5, still: 1, air: true });
  wait(story, 10);
  assert.equal(story.goal.kind, 'bask', 'warm while flying over water');
  Object.assign(player, { perch: { x: 0, z: 0 }, air: false }); wait(story, 10);
  assert.equal(story.goal.kind, 'eat');
  Object.assign(player, { perch: null, air: true });
  assert.equal(story.mark().x, 4, 'the mark is on an empty flower');
  for (let i = 0; i < 5; i += 1) story.ate({ s: { id: 'tickseed' } });
  assert.equal(story.goal.kind, 'mate');
  Object.assign(story.mate, { x: 8, z: 0 }); story.called(); wait(story, 5);
  assert.equal(story.goal.kind, 'mate', 'danced alone');
  Object.assign(story.mate, { x: 0.2, z: 0 }); story.called(); wait(story, 5);
  assert.equal(story.goal.kind, 'bed');
  life.hour = 19.5;
  assert.equal(story.bed, false, 'slept in the air');
  Object.assign(player, { perch: { id: 'tickseed' }, air: false });
  assert.equal(story.bed, true);
});

test('an otter slides and a dolphin leaps, and nothing else counts for it', () => {
  [['north_american_river_otter', 'slide', 1], ['bottlenose_dolphin', 'leap', 3]].forEach(([id, kind, need]) => {
    const { story } = day(id);
    story.did(kind);
    assert.equal(story.goal.kind, 'eat', `${id} was done before it ate`);
    for (let i = 0; i < (id === 'bottlenose_dolphin' ? 5 : 3); i += 1) story.ate(meal);
    assert.equal(story.goal.kind, kind);
    story.ate(meal);
    assert.equal(story.goal.kind, kind);
    for (let i = 0; i < need; i += 1) story.did(kind);
    assert.equal(story.goal.kind, 'mate');
  });
});

test('the slide leads up the nearest bank, and from there to the nearest water', () => {
  const { life, player, story } = day('north_american_river_otter');
  life.land.height = (x) => (x > 6 ? 0.2 : x < -3 ? -1 : -0.1); // eslint-disable-line no-nested-ternary
  for (let i = 0; i < 3; i += 1) story.ate(meal);
  player.h = -0.1;
  assert.ok(story.mark().x > 6 && story.mark().x < 8);
  Object.assign(player, { h: 0.2, x: 7 });
  assert.ok(story.mark().x < -3 && story.mark().x > -6);
  Object.assign(player, { h: -0.05, x: 0, run: 1 });
  assert.ok(story.mark().x < -3, 'the mark jumps back to the bank during the dash');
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

test('braver players need more meals, and the number in the words goes along', () => {
  const meals = (nerve) => day('pig_frog', 1, nerve).story.plan[0];
  assert.ok(meals('wild').need > meals('calm').need && meals('fierce').need > meals('wild').need);
  assert.match(meals('fierce').text, new RegExp(`\\b${meals('fierce').need}\\b`));
});

test('nobody sleeps on an empty stomach', () => {
  const { life, player, story } = day('great_blue_heron');
  story.at = 3; story.begin();
  life.hour = 20;
  player.perch = {};
  wait(story, 1);
  assert.equal(story.bed, true);
  player.food = FULL - 0.1;
  assert.equal(story.bed, false);
});

test('a butterfly can drink from the fresh flower it wakes up on, but only once', () => {
  const flower = { id: 'tickseed', key: 'a', x: 0, y: 0.5, z: 0, d: 0 };
  const life = { empty: new Map(), time: 0, all: [], land: { height: () => 0.2 }, level: () => 0.2, swims: () => false, blooms: () => [flower], full: (f) => !life.empty.has(f.key), play() {} };
  const wings = new Player('palamedes_swallowtail', life, { x: 0, z: 0 });
  assert.equal(wings.perch, flower);
  const sip = () => { wings.state = 'free'; wings.sniff = 0; wings.aim(0); wings.act({ held: {}, took: (b) => b === 'main' }); return wings.state; };
  assert.equal(sip(), 'sip', 'cannot drink where it sits');
  life.empty.set('a', 80);
  assert.equal(sip(), 'free', 'drinks from an empty flower');
});

test('a call from a treetop ends, so the heron can fly on or sleep there', () => {
  const clips = { idle: { seconds: 1 } };
  const life = {
    all: [],
    land: { height: () => 0.2, clearOf() {}, coverAt: () => 0, vegAt: () => 0 },
    flora: { perch: () => null },
    hunt: { level: NERVE.calm },
    herd: { kinds: { great_blue_heron: { head: { clips } } } },
    level: () => 0.2,
    swims: () => false,
    length: () => 1,
    play() {},
    advance() {},
  };
  const heron = new Player('great_blue_heron', life, { x: 0, z: 0 });
  const input = { held: {}, took: () => false };
  heron.perch = { x: 0, y: 6, z: 0 };
  assert.ok(heron.call());
  assert.equal(heron.state, 'call');
  for (let i = 0; i < 90; i += 1) heron.update(1 / 30, { x: 0, y: 0 }, input, 0, 0);
  assert.equal(heron.state, 'free', 'stuck in its call');
  heron.act({ held: {}, took: (b) => b === 'second' });
  assert.ok(heron.air, 'cannot leave the tree');
});

test('a grazer finds leaves before its mouth, and a patch it ate is empty until it has grown again', () => {
  const life = Object.assign(Object.create(Life.prototype), { time: 0, empty: new Map(), land: { height: () => 0.2 } });
  life.full = (f) => !(life.empty.get(f.key) > life.time);
  const meadow = (land, x) => (x > 0 ? 1 : 0);
  assert.ok(patches(life, meadow, 0, 0, 6).every((f) => f.x > 0), 'leaves on bare ground');
  const p = { x: 0, z: 0, yaw: Math.PI / 2, life, hero: { reach: 1.5, lunge: 0.5, cone: 1.2 } };
  const sense = browse({ good: meadow, plant: 'muhly_grass', again: 60 });
  sense(p);
  const first = p.target;
  assert.equal(first.s.id, 'muhly_grass');
  life.eaten(first, p);
  p.target = null; sense(p);
  assert.notEqual(p.target?.key, first.key, 'the same leaves twice');
  life.time = 61; p.target = null; p.sniff = 0; sense(p);
  assert.equal(p.target.key, first.key, 'nothing grew again');
  p.yaw = -Math.PI / 2; p.target = null; sense(p);
  assert.equal(p.target, null, 'ate behind its back');
});

test('whoever gets no further is told again what to do, and shown where', () => {
  const { life, player, story } = day('american_alligator');
  const said = [];
  story.on = (what, d) => said.push([what, d.kind]);
  wait(story, 20);
  assert.deepEqual(said, [], 'nagged too early');
  wait(story, 10);
  assert.deepEqual(said, [['goal', 'bask']]);
  // in the water the bank is the place to go to
  player.h = -1;
  life.land.height = (x) => (x > 5 ? 0.3 : -1);
  assert.ok(story.mark().x > 5);
  // food that nobody found by themselves gets a mark, and so does food for the very hungry
  story.at = 1; story.begin();
  player.can = (c) => c.s.id === 'bluegill';
  life.all.push({ s: { id: 'bluegill' }, x: 12, y: -0.3, z: 0 }, { s: { id: 'bluegill' }, x: 7, y: -0.3, z: 0 }, { s: { id: 'raccoon' }, x: 1, y: 0, z: 0 });
  assert.equal(story.mark(), null, 'help came before the eyes had a chance');
  wait(story, 16);
  assert.equal(story.mark().x, 7);
  story.at = 3; story.begin();
  player.h = 0.1;
  assert.equal(story.mark(), null);
  player.food = 0.1;
  assert.equal(story.mark().x, 7);
});

test('a good place to sleep is recognized before the time has come, and the wait there is short', () => {
  const { life, player, story } = day('great_blue_heron');
  story.at = 3; story.begin();
  const said = [];
  story.on = (what, d) => said.push(d.hint);
  life.hour = 12;
  wait(story, 1);
  const slow = story.pace(12, 6, 19);
  player.perch = {};
  wait(story, 1);
  assert.match(said[0] ?? '', /good place/i);
  assert.ok(story.goal.have > 0 && story.goal.have < 0.5, 'the ring shows how long it still takes');
  assert.ok(story.pace(12, 6, 19) > slow * 1.25);
  assert.equal(story.bed, false);
  player.perch = null;
  wait(story, 1);
  assert.equal(story.pace(12, 6, 19), slow);
  assert.doesNotMatch(story.goal.hint, /good place/i);
});

test('from deep water the way to bed leads an alligator to the bank, and the words say to go there now', () => {
  const { life, player, story } = day('american_alligator');
  story.at = 3; story.begin();
  Object.assign(player, { h: -2, still: 5 });
  life.land.height = (x) => (x > 5 ? 0.3 : -2);
  assert.ok(story.mark().x > 5);
  wait(story, 26);
  assert.match(story.goal.hint, /go to the mark/i);
});

test('after the answer the mate stays marked until the two have met', () => {
  const { player, story } = day('pig_frog');
  story.at = 2; story.begin();
  Object.assign(story.mate, { x: 30, z: 0 });
  story.called();
  wait(story, 1);
  assert.equal(story.mark().x, 30);
  assert.match(story.goal.hint, /wait/i);
  Object.assign(story.mate, { x: 0.2, z: 0 });
  assert.equal(story.mark(), null, 'a mark on top of the two');
  assert.ok(player.alive);
});

test('a hunter fixes its eyes on the player before it rushes, even from close by', async () => {
  const { begin, open } = await import('./stage.mjs');
  const w = begin(await open('everglades'), 'pig_frog', { seed: 4 });
  const { p, life } = w;
  life.all.length = 0; life.stock = () => {};
  p.grace = 0; p.seen = 1;
  const c = life.add(life.byId.american_alligator?.s ?? (await import('../game/js/species.js')).SPECIES.american_alligator, p.x + 1.4, p.z, {});
  Object.assign(c, { food: 0.2, state: 'idle', t: 9 });
  let [spotted, bitten] = [null, null];
  const { on } = p;
  p.on = (what, d) => { if (what === 'hurt') bitten ??= w.time; on(what, d); };
  for (let i = 0; i < 30 * 12 && bitten === null; i += 1) { p.seen = 1; c.food = 0.2; w.step(1 / 30, { x: Math.sin(i / 9) * 0.3, y: 0.2 }); if (c.prey === p && c.state === 'hunt') spotted ??= w.time; }
  assert.ok(spotted !== null && bitten !== null, `${spotted} ${bitten}`);
  assert.ok(bitten - spotted > 1.6, `only ${(bitten - spotted).toFixed(2)} s`);
});

test('a mate that stops just short of the player stays marked, and comes in the end', () => {
  const { player, story } = day('bottlenose_dolphin');
  while (story.goal.kind !== 'mate') story.did(story.goal.kind);
  story.called(); const { mate } = story; Object.assign(mate, { follow: player, x: mate.gap * 1.75, z: 0 });
  story.life.land.find = () => null;
  const mark = story.mark();
  wait(story, 40); // it swims no nearer by itself
  assert.notEqual(story.goal.kind, 'mate', 'never met');
  assert.ok(mark, 'the words say go to the mark, so there is one');
});

test('a butterfly that sits where it cannot sleep is shown a better place, and none once it sits well', () => {
  const { player, life, story } = day('palamedes_swallowtail');
  while (story.goal.kind !== 'bed') story.did(story.goal.kind);
  life.hour = 20; player.still = 2;
  player.perch = {}; assert.ok(!story.bed && story.mark(), 'on a bare leaf it waits all night for nothing');
  player.perch = { id: 'tickseed' }; assert.ok(story.bed && !story.mark(), 'a flower is a bed');
});
