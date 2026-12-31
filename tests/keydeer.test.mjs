// The Key deer: a fawn that hides and is found again, water that is sweet or salty, the storm, the white flag and the dog, the road, and the alligator of the Blue Hole.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fill, hole, next, sweet } from '../game/js/heroes/deer_water.js';
import { LURED, drop } from '../game/js/ways/deer.js';
import { begin, open } from './stage.mjs';

const keys = await open('keys');
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const deer = (options) => { const w = begin(keys, 'key_deer', options); w.said = []; const { on } = w.p; w.p.on = (what, d) => { w.said.push(what); on(what, d); }; w.run = (s, stick) => { for (let i = 0; i < s * 30; i += 1) w.step(1 / 30, typeof stick === 'function' ? stick() : stick); }; w.run(0.1); return w; };
const put = ({ p, land }, x, z) => { Object.assign(p, { x, z, h: land.height(x, z), v: 0 }); Object.assign(p.fawn, { x: x + 0.8, z, h: land.height(x + 0.8, z) }); };
const jump = (w, kind) => { w.story.at = w.story.plan.findIndex((g) => g.kind === kind); w.story.begin(); };
const button = (w) => w.story.hero.buttons(w.p, w.story);
/** Leads both into thick leaves and hides the fawn. */
const tuck = (w) => { const m = w.story.mark(); put(w, m.x, m.z); w.run(1); w.press('extra'); w.run(7); };
/** To the edge of a hole, with her nose over the water. */
const wade = (w, h) => { const at = Array.from({ length: 400 }, () => w.land.find(w.life.rnd, h.x, h.z, 0, h.r * 1.5 + 3, (y, x, z) => y < -0.05 && y > -0.16 && hole(w.p, x, z) === h, 40)).find(Boolean); put(w, at.x, at.z); w.run(0.5); };

test('a fawn stays only where leaves hide it, picks its own bed and does not move there', () => {
  const w = deer();
  const { p } = w;
  const bare = w.land.find(w.life.rnd, p.x, p.z, 0, 60, (h, x, z) => { if (h < 0.3) return false; put(w, x, z); w.run(0.5); return p.leaves < 0.1; }, 60);
  assert.ok(bare, 'no open rock');
  assert.ok(button(w).extra[2].off, 'it can be hidden in the open');
  w.press('extra'); w.run(3);
  assert.equal(p.fawn.mode, 'heel');
  Object.assign(p, { x: p.x + 40 }); // much too fast for it
  w.run(1);
  assert.ok(p.fawn.left && w.said.includes('behind') && w.story.goal.kind === 'hide', 'a fawn left behind counts as hidden');
  Object.assign(p, { x: p.x - 40 });
  w.press('extra'); w.run(2);
  assert.ok(p.fawn.mode === 'heel' && !p.fawn.left);
  drop(w.life, p.fawn);
  w.run(1);
  assert.equal(w.story.goal.kind, 'hide', 'a fawn that only ducks counts as hidden');
  w.run(9);
  tuck(w);
  assert.equal(p.fawn.mode, 'hide');
  assert.ok(w.said.includes('hidden') && w.story.goal.kind === 'kinds', w.said.join());
  const { x, z } = p.fawn;
  w.run(20, { x: 0, y: 1 });
  assert.ok(flat(p.fawn, { x, z }) < 0.05 && p.fawn.clip === 'hide' && flat(p, p.fawn) > 25);
});

test('her ears find the fawn when she stands still, and it is fed', () => {
  const w = deer();
  const { p } = w;
  tuck(w);
  w.run(8, { x: 0, y: 1 });
  jump(w, 'nurse');
  assert.equal(w.story.mark(), null, 'the mark gives it away while she walks');
  w.run(2.5);
  assert.ok(flat(w.story.mark(), p.fawn) < 0.1);
  p.fawn.milk = 0.2;
  Object.assign(p, { x: p.fawn.x + 1.5, z: p.fawn.z });
  w.run(0.5);
  assert.equal(button(w).main[1], 'Nurse');
  w.press('main'); w.run(3);
  w.run(5);
  assert.ok(p.fawn.milk > 0.9 && p.fawn.mode === 'heel', `${p.fawn.mode} ${p.fawn.milk}`);
  w.run(12, { x: 0, y: 1 });
  assert.ok(flat(p.fawn, p) < 4, 'it does not follow');
});

test('she tastes a hole before she knows it: sweet water stills her thirst, salt water does not', () => {
  const w = deer();
  const { p } = w;
  const [bad, good] = [p.holes.find((h) => !sweet(h)), p.holes.find((h) => h.rain && sweet(h))];
  p.body.dry = 0.8;
  wade(w, bad);
  assert.equal(button(w).main[1], 'Taste');
  w.press('main'); w.run(4.5);
  p.target = null; // nothing to eat within reach
  assert.ok(w.said.includes('spit') && p.body.dry > 0.79 && button(w).main[2].off);
  wade(w, good);
  w.press('main'); w.run(3);
  assert.equal(button(w).main[1], 'Drink');
  w.press('main'); w.run(3.5);
  assert.ok(p.body.dry < 0.4, `${p.body.dry}`);
});

test('on every day there is sweet water that she can reach, and the nearest hole of the first day is salty', () => {
  [1, 2, 3, 4, 5].forEach((day) => [1, 2, 3].forEach((seed) => {
    const { p } = deer({ day, seed });
    assert.ok(sweet(p.holes[0]), 'the Blue Hole is salty');
    const near = p.holes.filter(sweet).map((h) => flat(h, p) - h.r);
    assert.ok(Math.min(...near) < (day === 2 ? 150 : 115), `day ${day}: ${Math.min(...near)}`);
    if (day === 1) assert.ok(!sweet(next(p)));
    if (day === 3) assert.ok(p.holes.every((h) => !h.rain || !sweet(h)), 'rain before the storm');
  }));
});

test('the storm of late May fills the holes with sweet water', () => {
  const w = deer({ day: 3 });
  const { p } = w;
  jump(w, 'water');
  w.run(44);
  assert.ok(!w.said.includes('storm') && !w.said.includes('filled'), 'it rains too early');
  for (let i = 0; i < 90 && !w.said.includes('filled'); i += 1) w.run(1);
  assert.ok(w.said.indexOf('storm') < w.said.indexOf('filled') && p.holes.every(sweet), w.said.join());
  p.holes[3].salt = 20;
  fill(p);
  assert.ok(sweet(p.holes[3]) && !p.holes[3].known);
});

test('the white flag: a fawn beside her drops flat, the dog runs after her and leaves', () => {
  const w = deer({ day: 4, seed: 2 });
  const { p } = w;
  jump(w, 'guard');
  w.run(0.2);
  const { dog } = p;
  assert.ok(dog && flat(dog, p.fawn) > 25);
  Object.assign(dog, { x: p.x + 14, z: p.z });
  w.press('extra'); w.run(1);
  assert.equal(p.fawn.mode, 'hide');
  assert.equal(button(w).second[0], 'bound');
  const from = { x: p.fawn.x, z: p.fawn.z };
  const tired = p.rest;
  for (let i = 0; i < 20 * 30 && p.dog && p.dog.mode !== 'home'; i += 1) { if (i % 10 === 0 && p.run <= 0) w.press('second'); w.step(1 / 30, w.to(2 * p.x - dog.x, 2 * p.z - dog.z)); }
  assert.ok(w.said.includes('whistle') && p.hearts === 3, w.said.join());
  assert.ok(flat(dog, from) > LURED * 0.9 && p.rest < tired);
  assert.equal(w.story.goal.kind, 'nurse');
  const deep = w.land.find(w.life.rnd, p.x, p.z, 5, 200, (h) => h < -1.5, 400);
  Object.assign(dog, { x: deep.x, z: deep.z, h: deep.h, mode: 'home', since: 0 });
  w.run(1);
  assert.ok(dog.floats && dog.y > -0.8, 'it cannot swim');
});

test('a dog that nobody leads away finds the fawn, which runs and hides again', () => {
  const w = deer();
  const { p } = w;
  tuck(w);
  w.story.plan.push(deer({ day: 4 }).story.plan.find((g) => g.kind === 'guard'));
  jump(w, 'guard');
  const at = { x: p.fawn.x, z: p.fawn.z };
  put(w, p.x + 25, p.z); Object.assign(p.fawn, { ...at, mode: 'hide', lies: true });
  w.run(45);
  assert.ok(w.said.includes('found out') && p.hearts === 2 && p.end.why === 'found', w.said.join());
  assert.ok(['bolt', 'hide'].includes(p.fawn.mode) && flat(p.fawn, at) > 5, `${p.fawn.mode} ${flat(p.fawn, at)}`);
  assert.ok(!w.life.all.some((c) => c.s.id === 'dog' && c.mode !== 'home'));
});

test('the alligator of the Blue Hole warns first: whoever steps back is safe, whoever stays is bitten', () => {
  const bitten = [true, false].map((back) => {
    const w = deer();
    const { p } = w;
    w.life.fauna.length = 0;
    wade(w, p.holes[0]);
    const edge = { x: 2 * p.x - p.holes[0].x, z: 2 * p.z - p.holes[0].z };
    let warned = 0;
    for (let i = 0; i < 30 * 40; i += 1) {
      if (p.foe) warned = warned || w.time; else if (p.state === 'free' && i % 15 === 0 && !p.met) w.press('main');
      w.step(1 / 30, warned && back && w.time - warned > 1.5 ? w.to(edge.x, edge.z) : undefined);
      if (p.hearts < 3) assert.ok(w.time - warned > 2.2, `bitten after ${w.time - warned} s`);
    }
    assert.ok(warned, 'it never came');
    return 3 - p.hearts;
  });
  assert.equal(bitten[0], 0);
  assert.ok(bitten[1] >= 1, 'it is harmless');
});

test('the sweet hole of the second day lies beyond the road, and the way over counts', () => {
  const w = deer({ day: 2 });
  const { p } = w;
  jump(w, 'cross');
  assert.ok(p.holes.filter((h) => h.rain && sweet(h)).every((h) => h.x > 200));
  put(w, 186, 45);
  w.run(0.5);
  assert.ok(w.said.includes('edge') && p.crosses && !w.said.includes('over'));
  put(w, 212, 30);
  w.run(0.5);
  assert.ok(w.said.includes('over') && w.story.goal.have === 1);
});

test('a player who does nothing dies of thirst or hunger', () => {
  const w = deer();
  w.run(700);
  assert.ok(!w.p.alive && ['dry', 'hunger', 'heat', 'people'].includes(w.p.end.why), JSON.stringify(w.p.end?.why));
});

test('the guide does not take her fawn or the dog for a find, because they have no page of their own', () => {
  const { p } = deer();
  const met = [];
  const nothing = () => {};
  p.hero.heard('fawn', p.fawn, p, { follow: {}, meet: (id) => met.push(id) });
  p.hero.heard('dog', { s: { id: 'dog' }, x: p.x + 9, z: p.z }, p, { follow: { view: 0 }, ui: { hint: nothing }, sound: { sting: nothing, burst: nothing }, meet: (id) => met.push(id) });
  assert.deepEqual(met, ['key_deer_fawn', 'dog']);
});

test('leaves over the water: whoever is thirsty drinks, whoever is not can eat', () => {
  const w = deer();
  const { p } = w;
  const good = p.holes.find((h) => h.rain && sweet(h));
  wade(w, good);
  good.known = true;
  const leaf = w.life.tops(p.x, p.z, 200, (k) => k.id === 'red_mangrove')[0];
  const main = () => { p.target = { x: leaf.fx, z: leaf.fz, id: 'red_mangrove' }; return button(w).main[1]; };
  p.body.dry = 0.6;
  assert.equal(main(), 'Drink');
  p.body.dry = 0;
  assert.equal(main(), 'Browse');
  good.salt = 20;
  assert.equal(main(), 'Browse');
  jump(w, 'water');
  w.run(0.1);
  good.salt = 3;
  assert.equal(main(), 'Drink', 'the goal cannot be reached');
});
