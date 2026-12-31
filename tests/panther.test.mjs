// The Florida panther: hiding, the stare, the leap, the big kill under leaves, the kittens and the day bed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const view = await open('cypress');
const DT = 1 / 30;
const run = (w, seconds, stick) => { for (let i = 0; i < seconds / DT; i += 1) w.step(DT, typeof stick === 'function' ? stick() : stick); };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** A night with a single animal, d metres straight ahead of a panther that already lies low (the deer would run from one that stands there). */
function meet(d, seed = 3, more = {}, id = 'white_tailed_deer') {
  const w = begin(view, 'florida_panther', { seed });
  const { p, life } = w;
  life.all = life.all.filter((c) => c.keep);
  life.stock = () => {};
  w.hold('second'); run(w, 1.5);
  const c = life.add(SPECIES[id], p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d, { state: 'graze', t: 30, yaw: p.yaw + 2, ...more });
  return { w, p, life, c };
}
const stand = ({ w, p }) => { p.target = null; w.hold('second', false); run(w, 1); };
function leap({ w, p }) { run(w, 0.2); w.hold('second', false); run(w, 1.4); return p.kill; }

test('it is hardest to see low, still and among leaves', () => {
  const { w, p } = meet(200);
  stand({ w, p });
  const seen = {};
  run(w, 2, { x: 0, y: 1 }); seen.trot = p.seen;
  w.hold('second'); run(w, 2, { x: 0, y: 1 }); seen.creep = p.seen;
  run(w, 2); seen.frozen = p.seen;
  assert.ok(seen.frozen < seen.creep && seen.creep < seen.trot * 0.7, JSON.stringify(seen));
  assert.ok(p.low);
  p.target = null; w.hold('second', false); run(w, 1);
  assert.ok(!p.low, 'still low after the button was let go');
  p.scan = 1e9; // no new look at the plants: the same place with and without cover
  p.cover = 0; run(w, 2); const bare = p.seen;
  p.cover = 1; run(w, 2);
  assert.ok(p.seen < bare * 0.8);
});

test('it knows how well it is hidden, whichever way the camera looks', () => {
  const { w, p } = meet(200);
  [-2, 2].forEach((way) => { p.cover = 9; run(w, 0.5, () => { p.look = way; return { x: 0, y: 0 }; }); assert.ok(p.cover <= 1, `looking to ${way} it kept the cover ${p.cover}`); });
});

test('a deer that looks up forgets a panther that freezes, and runs from one that comes on', () => {
  const freeze = meet(9, 3, { wary: 0.55 });
  run(freeze.w, 5);
  assert.notEqual(freeze.c.state, 'flee');
  assert.ok(!freeze.c.stare && freeze.c.wary < 0.2, `still wary ${freeze.c.wary}`);
  // in open country it is far away afterwards, in deep marsh a deer gets less far
  const gone = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const go = meet(9, seed, { wary: 0.55 });
    go.w.hold('second', false);
    let fled = false;
    run(go.w, 4, () => { fled ||= go.c.state === 'flee'; return go.w.to(go.c.x, go.c.z); });
    assert.ok(fled, 'it stood there while a panther trotted up');
    run(go.w, 4);
    return Math.round(flat(go.p, go.c));
  }).sort((a, b) => a - b);
  assert.ok(gone[0] > 18 && gone[4] > 36, `${gone} m away`);
});

test('the leap from the crouch is long and high, takes an unaware deer and misses one that stares', () => {
  const far = meet(5);
  let [high, from] = [0, null];
  run(far.w, 0.2);
  assert.ok(far.p.target === far.c && far.c.glow === 1);
  far.c.stare = true; far.c.wary = 0.8; run(far.w, 0.1);
  assert.ok(far.c.glow < 1, 'a deer that stares lights up as if it were time to leap');
  far.c.stare = false; far.c.wary = 0; run(far.w, 0.1);
  from = { x: far.p.x, z: far.p.z };
  far.w.hold('second', false); run(far.w, 1.4, () => { high = Math.max(high, far.p.y - far.p.h); return { x: 0, y: 0 }; });
  assert.ok(far.p.kill?.c === far.c);
  assert.ok(high > 0.4 && flat(far.p, from) > 3 && flat(far.p, from) < 5.2, `${high.toFixed(2)} m high, ${flat(far.p, from).toFixed(1)} m far`);
  const count = (more) => [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => leap(meet(4.5, seed, more))).length;
  assert.equal(count({}), 8);
  assert.ok(count({ wary: 0.8, stare: true }) <= 1);
});

test('a sprint leaves it out of breath', () => {
  const { w, p } = meet(200);
  stand({ w, p });
  let top = 0;
  const tap = () => { w.hold('second'); run(w, 0.1, { x: 0, y: 1 }); w.hold('second', false); run(w, 2, () => { top = Math.max(top, p.v); return { x: 0, y: 1 }; }); };
  tap();
  assert.ok(top > 9 && p.rest < 0.75, `${top.toFixed(1)} m/s, ${p.rest.toFixed(2)} left`);
  tap(); tap(); top = 0; tap(); tap();
  assert.ok(top < 9, 'it sprints for ever');
});

test('a deer is eaten in several meals and covered with leaves, a rabbit is gone in one bite', () => {
  const night = meet(4);
  const { w, p, life } = night;
  leap(night);
  assert.equal(w.story.goal.kind, 'cache');
  assert.ok(life.all.includes(p.kill.c) && !p.can(p.kill.c));
  p.food = 0.1;
  for (let i = 0; i < 6; i += 1) { w.press('main'); run(w, 3); if (i === 2) assert.ok(p.food > 0.7 && p.kill.rakes === 0); }
  assert.deepEqual([p.kill.meals, p.kill.rakes], [3, 3]);
  assert.equal(w.story.goal.kind, 'family');
  const small = meet(3, 3, {}, 'marsh_rabbit');
  assert.ok(!leap(small) && !small.life.all.includes(small.c) && small.w.story.eaten.marsh_rabbit === 1);
});

test('the kittens sleep until their mother calls at the den, then follow her to the food', () => {
  const night = meet(4);
  const { w, p } = night;
  leap(night);
  for (let i = 0; i < 6; i += 1) { w.press('main'); run(w, 3); }
  assert.equal(p.kittens.length, 2);
  const home = { ...p.den };
  p.den = { x: p.x + 40, z: p.z }; w.press('extra'); run(w, 4);
  assert.ok(p.kittens.every((c) => c.asleep), 'they came to a call 40 m from the den');
  p.den = home; run(w, 14, () => (flat(p, home) > 2 ? w.to(home.x, home.z) : { x: 0, y: 0 }));
  w.press('extra'); run(w, 4);
  assert.ok(p.kittens.every((c) => !c.asleep && c.follow === p));
  const [x, z] = [p.x + 14, p.z + 3];
  run(w, 12, () => (Math.hypot(p.x - x, p.z - z) > 1 ? w.to(x, z) : { x: 0, y: 0 }));
  assert.ok(p.kittens.every((c) => flat(c, p) < 6), p.kittens.map((c) => flat(c, p).toFixed(1)).join(' '));
  run(w, 25, () => (flat(p, p.kill) > 1.8 ? w.to(p.kill.x, p.kill.z) : { x: 0, y: 0 }));
  assert.equal(w.story.goal.kind, 'bed');
});

test('after a hunt far from the den the kittens wait in a thicket near the kill', () => {
  const night = meet(4);
  const { w, p } = night;
  leap(night);
  p.den = { x: p.x + 200, z: p.z };
  for (let i = 0; i < 6; i += 1) { w.press('main'); run(w, 3); }
  assert.equal(w.story.goal.kind, 'family');
  assert.ok(flat(p.den, p.kill) > 30 && flat(p.den, p.kill) < 60, `${flat(p.den, p.kill).toFixed(0)} m`);
  assert.ok(p.kittens.every((c) => c.asleep && flat(c, p.den) < 1.5 && Math.abs(c.y - c.h) < 0.1));
  assert.ok(p.den.cover > 0.4, `cover ${p.den.cover}`);
});

test('it sleeps by day and only where plants hide it', () => {
  const { w, p } = meet(200);
  stand({ w, p });
  w.story.at = w.story.plan.length - 1; w.story.begin();
  run(w, 3);
  assert.ok(!w.story.bed, 'a panther went to bed at dusk');
  w.hour = 8; w.life.hour = 8; p.scan = 1e9; p.cover = 0.1; run(w, 2);
  assert.ok(!w.story.bed, 'it lay down in the open');
  p.cover = 0.8; run(w, 2);
  assert.ok(w.story.bed);
});

test('on the second night the deer still lies under its leaves', () => {
  const w = begin(view, 'florida_panther', { day: 2 });
  while (w.story.goal.kind === 'eat') w.story.ate({ s: SPECIES.raccoon });
  run(w, 0.2);
  assert.equal(w.story.goal.kind, 'cache');
  assert.equal(w.p.kill.rakes, 3);
  assert.ok(flat(w.p, w.p.kill) > 20 && w.p.kill.h > 0);
});

test('small prey calls for creeping too, and the words say so', () => {
  const { p, w } = meet(9, 3, {}, 'marsh_rabbit'); w.hold('second', false); p.low = false;
  const snacks = p.hero.plan(5).find((g) => g.kind === 'eat');
  assert.match(snacks.hint, /Crouch/);
  assert.ok(p.hero.buttons(p, { goal: snacks }).second[2].want);
});
