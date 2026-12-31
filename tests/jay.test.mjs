// What only the Florida scrub-jay does: it lands on twigs, digs up acorns, feeds the young, stands guard and dives for cover.
import assert from 'node:assert/strict';
import test from 'node:test';
import { caches } from '../game/js/heroes/jay_nest.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const view = await open('scrub');
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const day = (seed = 5) => { const w = begin(view, 'florida_scrub_jay', { seed }); w.heard = []; const { on } = w.p; w.p.on = (what, d) => { w.heard.push([what, w.time, d]); on(what, d); }; w.p.risk = 1e9; return w; };
const run = (w, seconds, stick) => { for (let i = 0; i < seconds * 30; i += 1) w.step(1 / 30, stick); };
const tap = (w, k, stick) => { w.press(k); w.step(1 / 30, stick); w.hold(k, false); };
const heard = (w, what) => w.heard.filter(([a]) => a === what);
const sit = (p, q) => Object.assign(p, { air: false, state: 'free', goal: null, perch: { ...q }, x: q.x, y: q.y, z: q.z });
/** On to a goal further on in the day. */
const skip = (w, kind) => { while (w.story.goal.kind !== kind) w.story.did(w.story.goal.kind); };

test('a tap flies to a twig in the direction of the stick and lands right on it', () => {
  const w = day();
  const { p, land } = w;
  let [bush, n] = [0, 0];
  for (let i = 0; i < 40; i += 1) {
    const at = land.find(w.life.rnd, -90, 40, 0, 40, (h) => h > 0.8);
    const a = w.life.rnd() * 6.28;
    Object.assign(p, { x: at.x, z: at.z, y: at.h, perch: null, air: false, state: 'free', v: 0, rest: 1, food: 1 });
    const stick = { x: -Math.sin(a), y: Math.cos(a) };
    tap(w, 'second', stick);
    for (let k = 0; k < 180 && p.air; k += 1) w.step(1 / 30);
    assert.ok(!p.air, 'down again within six seconds');
    n += 1;
    if (!p.perch) continue; // eslint-disable-line no-continue
    bush += 1;
    run(w, 0.5);
    assert.ok(far(p, p.perch) < 0.02 && Math.abs(p.y - p.perch.y) < 0.02, 'sits exactly on its twig');
    assert.ok(p.y - p.h > 0.5, 'and not on the ground');
    const turned = Math.atan2(p.x - at.x, p.z - at.z) - a;
    assert.ok(Math.cos(turned) > 0.45, `flew where the stick pointed, ${(turned * 57).toFixed(0)} degrees off`);
  }
  assert.ok(bush / n > 0.85, `${bush} of ${n} landed on a bush`);
});

test('a held button keeps flying low, and letting go lands', () => {
  const w = day();
  const { p } = w;
  const from = { x: p.x, z: p.z };
  w.hold('second');
  let top = 0;
  for (let i = 0; i < 120; i += 1) { w.step(1 / 30, { x: 0.5, y: 0.8 }); if (i > 30) top = Math.max(top, p.y - p.over); }
  assert.ok(p.air && far(p, from) > 18, `${far(p, from).toFixed(0)} m in four seconds`);
  assert.ok(top < 3, `never more than ${top.toFixed(1)} m above the bushes`);
  w.hold('second', false);
  run(w, 5);
  assert.ok(!p.air, 'landed');
});

test('acorns lie only in open sand, and a dug up one is gone', () => {
  const w = day();
  const { p, land, life } = w;
  const list = caches(p, -90, 40, 30);
  assert.ok(list.length > 20, `${list.length} acorns`);
  list.forEach((c) => { assert.ok(land.matAt(c.x, c.z) < 0.6 && land.coverAt(c.x, c.z, 0) < 0.2, 'open sand'); assert.ok(!life.tops(c.x, c.z, 0.7, (k) => k.top > 0.9).length, 'no bush above it'); });
  assert.equal(caches(p, 60, 60, 12).filter((c) => c.y < 0.8).length, 0, 'none in wet ground');
  const [c] = list;
  p.known.push(c);
  Object.assign(p, { x: c.x - 0.2, z: c.z, y: c.y, yaw: Math.PI / 2, food: 0.5 });
  run(w, 0.1);
  assert.ok(p.target?.sand, 'it knows the spot');
  tap(w, 'main');
  run(w, 5);
  assert.equal(w.story.eaten.myrtle_oak, 1);
  assert.ok(p.food > 0.7 && !p.load && !caches(p, -90, 40, 30).some((q) => q.key === c.key));
});

test('a held stick does not stop the digging, only danger or a wing beat does', () => {
  const start = () => {
    const w = day(); const { p, life } = w;
    const [c] = caches(p, -90, 40, 30);
    p.known.push(c);
    Object.assign(p, { x: c.x - 0.2, z: c.z, y: c.y, yaw: Math.PI / 2, food: 0.5, perch: null, air: false, state: 'free' });
    run(w, 0.1); tap(w, 'main'); assert.equal(p.state, 'dig');
    return { w, p, life, c };
  };
  const a = start(); run(a.w, 4.5, { x: 0, y: 1 });
  assert.ok(!a.life.full(a.c), 'eaten with the stick held');
  const b = start(); b.p.shy = b.life.time + 5; b.w.step(1 / 30, { x: 0, y: 1 });
  assert.equal(b.p.state, 'free', 'away at once when there is danger');
  const c = start(); c.w.hold('second', true); c.w.step(1 / 30); c.w.hold('second', false);
  assert.notEqual(c.p.state, 'dig', 'Fly always breaks it off');
});

test('insects go to the young, and the young get fed by turns', () => {
  const w = day();
  const { p, life } = w;
  skip(w, 'feed');
  run(w, 0.1);
  for (let i = 0; i < 2; i += 1) {
    const h = life.all.find((c) => c.s.id === 'american_bird_grasshopper');
    Object.assign(p, { perch: null, x: h.x - 0.25, z: h.z, y: h.h, yaw: Math.PI / 2 });
    run(w, 0.05);
    tap(w, 'main');
    run(w, 0.6);
    assert.equal(p.load?.s.id, 'american_bird_grasshopper', 'it carries the insect in its bill');
    assert.ok(!life.all.includes(h) && life.all.includes(p.load.c) && far(p.load.c, p) < 0.2, 'where everybody can see it');
    sit(p, p.nest.rim);
    run(w, 0.1);
    tap(w, 'main');
    run(w, 1.6);
    assert.ok(!p.load);
  }
  assert.equal(w.story.goal.have, 2);
  assert.equal(p.nest.young.filter((c) => c.full > life.time).length, 2, 'not the same one twice');
  assert.ok(!w.story.eaten.american_bird_grasshopper, 'the helper did not eat them');
});

/** On watch, with a hunter on its way: the bird looks at it and calls when it is a given distance from the nest. */
function watch(n, near, seed) {
  const w = day(seed);
  const { p } = w;
  skip(w, 'guard');
  sit(p, p.nest.post);
  p.duty = { n, wait: 1 };
  let foe = null;
  for (let i = 0; i < 30 * 60 && !heard(w, 'late').length && !heard(w, 'warned').length; i += 1) {
    w.step(1 / 30);
    foe = p.duty.foe ?? foe;
    if (foe) { p.yaw = Math.atan2(foe.x - p.x, foe.z - p.z); if (far(foe, p.nest) < near && p.state === 'free') p.call(); }
  }
  return { w, p, foe };
}

test('a call in time saves the family from the hawk and turns the snake away', () => {
  const a = watch(0, 45);
  assert.equal(a.foe.s.id, 'red_tailed_hawk');
  assert.ok(heard(a.w, 'warned').length === 1 && a.w.story.goal.have === 1);
  run(a.w, 6);
  const family = a.w.life.all.filter((c) => c.lead === a.p.nest && !c.keep);
  assert.ok(family.length >= 3 && family.filter((c) => c.perch?.deep).length >= family.length - 1, 'they are in the leaves');
  const b = watch(1, 12);
  assert.equal(b.foe.s.id, 'eastern_indigo_snake');
  assert.ok(heard(b.w, 'warned').length === 1);
  const before = far(b.foe, b.p.nest);
  run(b.w, 12);
  assert.ok(far(b.foe, b.p.nest) > before + 2 && b.p.nest.young.length === 3, 'the snake goes, the young are safe');
});

test('a call that comes too late costs one of the young, and a call for nothing does not count', () => {
  const { w, p } = watch(1, 0);
  assert.equal(heard(w, 'late').length, 1);
  assert.equal(p.nest.young.length, 2);
  assert.equal(w.story.goal.have, 0);
  p.duty.wait = 99;
  p.call();
  run(w, 0.2);
  assert.equal(heard(w, 'false').length, 1);
  assert.equal(w.story.goal.have, 0);
});

test('the hawk is announced seconds before it strikes, and cover shakes it off', () => {
  [true, false].forEach((dives) => {
    for (const seed of [5, 6, 7]) {
      const w = day(seed);
      const { p } = w;
      run(w, 4);
      p.risk = 0;
      for (let i = 0; i < 30 * 30 && !heard(w, 'hawk').length; i += 1) w.step(1 / 30);
      const [[, t]] = heard(w, 'hawk');
      run(w, 1.2); // a slow finger
      if (dives) tap(w, 'second');
      run(w, 9);
      const hits = heard(w, 'hurt');
      if (dives) assert.ok(!hits.length && p.hearts === 3 && p.perch?.deep, 'safe among the leaves');
      else assert.ok(p.hearts === 2 && hits[0][1] - t > 2.5, `struck ${(hits[0]?.[1] - t).toFixed(1)} s after the warning`);
    }
  });
});

test('whoever sits in the open all day is taken by the hawk', () => {
  const w = begin(view, 'florida_scrub_jay', { seed: 5 });
  for (let i = 0; i < 30 * 260 && w.p.alive; i += 1) w.step(1 / 30);
  assert.equal(w.p.end?.why, 'eaten');
  assert.equal(w.p.end.by.s.id, 'red_tailed_hawk');
});

test('at dusk the family sleeps in the same oaks as the player', () => {
  const w = day();
  const { p, life } = w;
  skip(w, 'bed');
  w.hour = 19.3;
  sit(p, p.nest.roost);
  run(w, 25);
  assert.ok(w.story.bed, 'the player can sleep here');
  const family = life.all.filter((c) => c.s === SPECIES.florida_scrub_jay && !c.keep);
  assert.ok(family.length >= 3 && family.every((c) => c.perch?.deep && far(c, p) < 7), family.map((c) => far(c, p).toFixed(1)).join(' '));
});

test('the others bring food to the nest as well', () => {
  const w = day();
  w.life.hunt.wait = 1e9; // nobody hunts us
  w.p.risk = 1e9;
  const { p, life } = w;
  let [visits, was, begged] = [0, false, false];
  for (let i = 0; i < 30 * 150; i += 1) {
    w.step(1 / 30);
    p.food = 1;
    const c = life.all.find((q) => q.s === SPECIES.florida_scrub_jay && !q.keep && q.perch?.nest);
    if (c && !was) visits += 1;
    if (c && p.nest.young.some((y) => y.clip === 'eat')) begged = true;
    was = Boolean(c);
  }
  assert.ok(visits >= 3 && visits <= 12, `${visits} visits in 150 s`);
  assert.ok(begged, 'and the young beg for it');
});

test('after a long flight the bird glides down to its twig without a jump', () => {
  const w = day();
  const { p } = w;
  w.hold('second');
  let most = 0;
  for (let i = 0; i < 30 * 20 && (i < 30 * 12 || p.air); i += 1) {
    if (i === 30 * 12) w.hold('second', false);
    const from = { x: p.x, z: p.z };
    w.step(1 / 30, { x: 0.1, y: i < 30 * 12 ? 1 : 0 });
    most = Math.max(most, far(p, from));
  }
  assert.ok(!p.air && most < 0.35, `at most ${most.toFixed(2)} m in one step`);
});

test('the watch goes on when a hunter disappears on its way', () => {
  const w = day();
  const { p, life } = w;
  skip(w, 'guard');
  sit(p, p.nest.post);
  p.duty = { n: 1, wait: 0 };
  run(w, 0.2);
  life.all.splice(life.all.indexOf(p.duty.foe), 1);
  run(w, 20);
  assert.ok(p.duty.foe && life.all.includes(p.duty.foe), 'another one comes');
});

test('with food in the bill Fly calls for a tap until the nest is reached, also from a twig', () => {
  const w = day(); const { p } = w;
  skip(w, 'feed'); p.load = { s: SPECIES.american_bird_grasshopper, size: 1 };
  const want = () => Boolean(p.hero.buttons(p, w.story).second[2].want);
  p.air = false; p.perch = null; assert.ok(want(), 'from the ground');
  p.perch = { x: p.x, y: p.y + 2, z: p.z }; assert.ok(want(), 'from a twig: the stick alone does not leave it');
  p.perch.nest = true; assert.ok(!want(), 'at the nest it is time to feed');
});

test('whoever pushes the stick on a twig sees that only Fly leaves it, whatever the goal', () => {
  const w = day(); const { p } = w;
  p.air = false; p.goal = null; p.perch = { x: p.x, y: p.y + 2, z: p.z, told: true }; p.target = null; p.known.length = 0;
  const want = () => Boolean(p.hero.buttons(p, { goal: { kind: 'feed' } }).second[2].want);
  p.dir = null; assert.ok(!want(), 'sitting still is fine'); p.dir = 0; assert.ok(want());
});

test('it lands on a tree with a thick trunk at once, also while the stick is pushed the other way', () => {
  [null, { x: 1, y: 0 }].forEach((stick) => {
    const w = day(3); const { p, life } = w;
    const q = life.tops(-52.4, -63.6, 2, (k) => k.id === 'southern_magnolia')[0];
    Object.assign(p, { x: q.x + 2, z: q.z, y: q.y, perch: null, air: true, state: 'free', up: 0.4, v: 5, vy: 0, goal: { ...q, y: q.h + (q.y - q.h) * 0.88 } });
    let t = 0;
    while (p.air && t < 8) { w.step(1 / 30, stick ?? undefined); t += 1 / 30; }
    assert.ok(!p.air && t < 4, `${stick ? 'pushed away' : 'left alone'}: ${p.air ? 'still in the air' : 'landed'} after ${t.toFixed(1)} s`);
  });
});

test('a starving jay eats what it catches, also while it feeds the young', () => {
  const eats = (food) => {
    const w = day(); const { p, life } = w; skip(w, 'feed');
    const g = life.add(SPECIES.american_bird_grasshopper, p.x, p.z + 0.2, { keep: true });
    Object.assign(p, { perch: null, air: false, state: 'free', food, yaw: 0 }); w.step(1 / 30); // the goal sets what it does with a catch
    Object.assign(g, { x: p.x, z: p.z + 0.2 }); Object.assign(p, { state: 'attack', t: 0, done: false, prey: g });
    for (let i = 0; i < 12; i += 1) { Object.assign(g, { x: p.x + Math.sin(p.yaw) * 0.1, z: p.z + Math.cos(p.yaw) * 0.1 }); w.step(1 / 30); }
    return p;
  };
  const hungry = eats(0.1); assert.ok(!hungry.load || hungry.load.own !== 0, 'it carries its own meal away'); assert.ok(hungry.food > 0.2, `food ${hungry.food.toFixed(2)}`);
  const full = eats(0.8); assert.ok(full.load, 'otherwise the young get it');
});

test('while it digs, no button calls for a tap that would cost the acorn', () => {
  const w = day(); const { p } = w; skip(w, 'feed');
  const [c] = caches(p, -90, 40, 30); p.known.push(c);
  Object.assign(p, { x: c.x - 0.2, z: c.z, y: c.y, yaw: Math.PI / 2, food: 0.1, perch: null, air: false, state: 'free' });
  run(w, 0.1); tap(w, 'main'); assert.equal(p.state, 'dig');
  for (let i = 0; i < 30 * 5 && p.state !== 'free'; i += 1) { w.step(1 / 30); if (p.state !== 'free') assert.ok(!p.hero.buttons(p, w.story).second[2].want, `Fly pulses at ${p.t.toFixed(1)} s of ${p.state}`); }
  assert.ok(p.food > 0.2, 'eaten');
});
