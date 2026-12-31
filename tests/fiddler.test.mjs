// What only the sand fiddler crab can do: live by the tide behind a door of sand, wave in rhythm, push a rival away, let go of its claw, and vanish with all its neighbors.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import Inside, { Den, DEEP, FALLEN } from '../game/js/heroes/crab_burrow.js';
import { SHUT } from '../game/js/heroes/crab_colony.js';
import { rise, TOP } from '../game/js/heroes/crab_relief.js';
import crab from '../game/js/heroes/sand_fiddler_crab.js';
import { level } from '../game/js/tide.js';
import { begin, open } from './stage.mjs';

const view = await open('marsh');
const STILL = { x: 0, y: 0 };
const wait = (w, seconds, stick = STILL) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof stick === 'function' ? stick() : stick); };
/** A crab on its own, without birds: only its neighbors are there. */
function alone(options = {}) {
  const w = begin(view, 'sand_fiddler_crab', { seed: 4, ...options });
  w.life.all = [];
  w.life.stock = () => {};
  w.life.hunt.wait = 1e9;
  w.seen = [];
  const { on } = w.p;
  w.p.on = (what, d) => { w.seen.push([what, d]); on(what, d); };
  return w;
}
const tap = (w, k) => { w.press(k); w.step(1 / 30, STILL); };
const told = (w, what) => w.seen.filter(([k]) => k === what).length;
const goal = (w, kind) => { w.story.at = w.story.plan.findIndex((g) => g.kind === kind); w.story.begin(); };
/** Runs home and down. */
function home(w, s = 0.16) {
  if (!w.p.den) w.press('extra');
  for (let i = 0; i < 300 && !w.p.den; i += 1) w.step(1 / 30, STILL);
  assert.ok(w.p.den === w.p.home, 'he did not find his hole');
  const a = w.p.den.view + Math.PI;
  for (let i = 0; i < 200 && w.p.down < s; i += 1) w.step(1 / 30, { x: -Math.sin(a), y: Math.cos(a) });
}

test('the day begins on dry sand beside his hole, and neighbors have theirs around him', () => {
  for (let seed = 1; seed < 13; seed += 1) {
    const w = alone({ seed });
    wait(w, 0.5);
    const { p, life } = w;
    assert.ok(p.home.h > 0.03, `seed ${seed}: his hole lies too low`);
    assert.ok(Math.abs(p.home.h + life.land.tide - 0.1) < 0.04, `seed ${seed}: ${(p.home.h + life.land.tide).toFixed(3)} m`);
    assert.ok(w.away(p.home) < 0.2 && !p.den);
    const holes = life.colony.doors(p);
    assert.ok(holes.length > 40, `only ${holes.length} neighbors`);
    holes.forEach(([x, z], i) => { assert.ok(Math.hypot(x - p.home.x, z - p.home.z) > 0.15); holes.slice(0, i).forEach(([a, b]) => assert.ok(Math.hypot(x - a, z - b) > 0.15, 'two holes in one')); });
  }
});

test('there is food on wet sand, also in a place without a tide, and none high up or under water', () => {
  const ground = (h, tides, tide = 0) => ({ height: () => h - tide, tide, place: { water: { tides } } });
  const { tides } = view.place.water;
  assert.ok(crab.film(ground(0.1, tides), 0, 0) > 0 && crab.film(ground(0.1), 0, 0) > 0);
  assert.ok(crab.film(ground(0.02, tides), 0, 0) > crab.film(ground(0.2, tides), 0, 0));
  assert.equal(crab.film(ground(0.1, tides, 0.3), 0, 0), 0);
  assert.equal(crab.film(ground(0.9, tides), 0, 0), 0);
  assert.equal(crab.film(ground(0.9), 0, 0), 0);
});

test('every other animal has a place in his world, the birds high above him too', () => {
  const w = begin(view, 'sand_fiddler_crab', { seed: 6 });
  wait(w, 20);
  w.life.all.forEach((c) => assert.ok(Number.isFinite(c.x + c.y + c.z), `${c.s.id} is nowhere`));
  assert.ok(w.life.all.some((c) => c.s.kind === 'soar'), 'no bird circles over the marsh');
});

test('the fine ground has no steps, also where its picture begins again, and the feet have trodden it flat round a door', () => {
  const spots = Array.from({ length: 800 }, (_, i) => [(i % 40) * 0.0411 - 0.02, Math.floor(i / 40) * 0.0823 - 204]);
  spots.forEach(([x, z]) => { assert.ok(rise(x, z) >= 0 && rise(x, z) < TOP * 1.55); assert.ok(Math.abs(rise(x, z) - rise(x + 0.002, z)) < 0.004, `a step at ${x}, ${z}`); });
  const rough = (holes) => { const h = Array.from({ length: 40 }, (_, i) => rise(3 + Math.sin(i) * 0.008, 4 + Math.cos(i) * 0.008, holes)); return Math.max(...h) - Math.min(...h); };
  assert.ok(rough([[3, 4, 0.01, 0]]) < rough([]) * 0.5);
});

test('he always knows the way home, and Home brings him there and in', () => {
  const w = alone();
  wait(w, 3, { x: 0.4, y: 1 });
  const { p } = w;
  const from = w.away(p.home);
  assert.ok(from > 0.15, `only ${from.toFixed(2)} m away`);
  assert.equal(crab.paces(p, p.home), `${Math.round(from / 0.015)} steps`);
  w.press('extra');
  wait(w, 0.3 + from / 0.4);
  assert.ok(p.den === p.home && p.y < p.h);
  assert.equal(crab.paces(p, p.home), '');
});

test('he runs sideways', () => {
  const w = alone();
  wait(w, 1.5, { x: 0, y: 1 });
  assert.ok(w.p.v > 0.1);
  assert.ok(Math.abs(Math.cos(w.p.yaw - w.p.course)) < 0.2);
});

test('eating leaves a ball after three scoops, and sand that was sifted gives nothing until the tide has been there', () => {
  const w = alone();
  const { p } = w;
  p.food = 0.3;
  const scoops = (n) => { for (let i = 0; i < n; i += 1) { w.press('second'); wait(w, 1); } };
  scoops(3);
  assert.equal(p.sifted, 1);
  assert.equal(told(w, 'ball'), 1);
  assert.ok(p.food > 0.33);
  const { food } = p;
  scoops(3);
  assert.equal(p.sifted, 1);
  assert.ok(told(w, 'sifted') >= 3 && p.food < food);
  p.eaten.clear(); // what the first water of the flood does, see the next test
  scoops(3);
  assert.equal(p.sifted, 2);
});

test('the sea comes over his door and goes again: behind the plug he is safe, and the flood brings new food', () => {
  const w = alone();
  const { p, life } = w;
  home(w);
  w.press('second');
  wait(w, 6);
  assert.equal(p.den.plug, 1);
  p.eaten.set('1,1', 3);
  goal(w, 'shut');
  let deepest = 1;
  const from = w.time;
  while (w.hour < 17.9 && w.time - from < 200) { wait(w, 1); deepest = Math.min(deepest, p.home.h); }
  assert.ok(deepest < -0.35, `the water stood only ${(-deepest).toFixed(2)} m over his door`);
  assert.ok(Math.abs(level(life.tide.turns, w.hour) - life.land.tide) < 0.02, 'the land is not where the tide is');
  assert.ok(p.hearts === 3 && p.den && p.home.h > 0 && p.eaten.size === 0);
  assert.ok(told(w, 'ebb') === 1 && w.story.goal.kind === 'court');
  assert.ok(w.time - from < 90, 'the hours do not fly behind the door');
});

test('the door cannot be opened under water, and an open one is closed when water runs in', () => {
  const w = alone();
  const { p } = w;
  home(w);
  w.hour = 13;
  w.life.tide.step(0, 13, true);
  wait(w, 3);
  assert.ok(told(w, 'gush') === 1 && p.den.plug === 1 && p.home.h < SHUT);
  tap(w, 'second');
  assert.ok(told(w, 'flooded') === 1 && p.den.plug === 1);
});

test('he digs his hole deeper and carries the sand out, load by load', () => {
  const w = alone();
  const { p } = w;
  goal(w, 'haul');
  const { need } = w.story.goal;
  assert.equal(p.home.long, FALLEN);
  for (let i = 0; i < need; i += 1) {
    home(w, p.home.long - 0.04);
    w.press('main');
    wait(w, 1.2);
    assert.ok(p.load, 'no sand');
    tap(w, 'main');
    assert.ok(told(w, 'loaded') === i + 1, 'he cannot dig with his arms full');
    for (let k = 0; k < 400 && p.den; k += 1) w.step(1 / 30, { x: -Math.sin(p.den.view), y: Math.cos(p.den.view) });
    wait(w, 1.2, () => w.to(p.home.x + 1, p.home.z));
    assert.ok(!p.load);
  }
  assert.ok(Math.abs(p.home.long - DEEP) < 1e-6);
  assert.notEqual(w.story.goal.kind, 'haul');
});

test('a wave on the beat pleases her more than a hasty one, and his claw gets tired', () => {
  const beats = (gap) => {
    const w = alone();
    goal(w, 'court');
    wait(w, 0.3);
    const { p } = w;
    let n = 0;
    while (p.she.k < 1 && n < 14 && p.arm > 0.12) { w.press('main'); wait(w, 1.45 + gap); n += 1; }
    return { k: p.she.k, n, arm: p.arm };
  };
  const [good, late] = [beats(0.3), beats(1.6)];
  assert.ok(good.k >= 1 && good.n < 10, `she wants ${good.n} waves on the beat`);
  assert.ok(late.n > good.n || late.k < 1, 'the beat does not matter');
  const w = alone();
  wait(w, 0.2);
  for (let i = 0; i < 30; i += 1) { w.press('main'); wait(w, 1.45); }
  assert.ok(told(w, 'weary') > 0 && w.p.arm < 0.3);
});

test('the female comes after him into the hole', () => {
  const w = alone();
  goal(w, 'court');
  wait(w, 0.3);
  const { p, story } = w;
  p.she.k = 1;
  wait(w, 12);
  assert.ok(!p.she.down, 'she goes in without him');
  home(w, 0.18);
  wait(w, 9);
  assert.ok(told(w, 'pair') === 1 && p.she.down > 0.15);
  assert.equal(story.goal.kind, 'bed');
  assert.equal(w.life.stats.pairs, 1);
});

test('he climbs out of his hole on the side he wants to go to', () => {
  const w = alone();
  home(w);
  const { p, p: { home: h } } = w;
  const [x, z] = [Math.sin(h.view), Math.cos(h.view)];
  for (let i = 0; i < 200 && p.den; i += 1) w.step(1 / 30, w.to(p.x + x, p.z + z));
  assert.ok(!p.den, 'he does not come out');
  assert.ok((p.x - h.x) * x + (p.z - h.z) * z > 0.015, 'he comes up on the wrong side');
  wait(w, 1, () => w.to(p.x + x, p.z + z));
  assert.ok(!p.den && w.away(h) > 0.06, 'he fell in again');
});

test('land and sea are hidden only as long as he is seen from the side', () => {
  const w = alone();
  const [land, sea] = [{ visible: true }, { visible: true }];
  const side = new Inside({ camera: new THREE.PerspectiveCamera(), ground: { mesh: land }, water: { mesh: sea } }, { group: new THREE.Group(), casters: new THREE.Group() });
  const { home: h } = w.p;
  const seen = (tide) => { w.land.sink(tide); side.open(h, () => 0); side.look(1 / 30, 0.1); const now = [land.visible, sea.visible]; side.open(null); return now; };
  const { tide } = w.land;
  assert.deepEqual(seen(tide), [false, false]);
  assert.deepEqual([land.visible, sea.visible], [true, true]);
  assert.deepEqual(seen(tide + h.h + 0.3), [false, true], 'the flood over his door is not there');
  assert.deepEqual([land.visible, sea.visible], [true, true]);
  w.land.sink(tide);
});

test('a rival is pushed away claw against claw, and without help he takes the door', () => {
  const w = alone({ day: 2 });
  assert.equal(w.story.plan[1].kind, 'guard');
  goal(w, 'guard');
  const { p } = w;
  wait(w, 9);
  assert.ok(p.foe && Math.hypot(p.foe.x - p.home.x, p.foe.z - p.home.z) < 0.08, 'he does not come');
  for (let i = 0; i < 90 && w.away(p.foe) > 0.07; i += 1) w.step(1 / 30, w.to(p.foe.x, p.foe.z));
  for (let i = 0; i < 40 && p.foe; i += 1) { w.press('main'); wait(w, 0.55); }
  assert.equal(told(w, 'won'), 1);
  wait(w, 7);
  assert.ok(!w.life.all.some((c) => c.lad), 'he is still there');
  assert.notEqual(w.story.goal.kind, 'guard');
});

test('in a beak he can leave his claw behind, once, and it grows again behind the closed door', () => {
  const w = alone();
  const { p } = w;
  p.jaws = { left: w.life.hunt.level.hold - 0.1 };
  assert.equal(crab.sheds(p), false, 'a press for the last bite cost him his claw');
  p.jaws.left -= 0.3;
  assert.equal(crab.sheds(p), true);
  p.jaws = null;
  assert.equal(p.claw, 0);
  assert.equal(crab.sheds(p), false);
  tap(w, 'main');
  assert.ok(told(w, 'clawless') === 1 && p.state !== 'wave');
  home(w);
  wait(w, 3);
  assert.equal(p.claw, 0, 'it grows only behind the closed door');
  w.press('second');
  wait(w, 16);
  assert.ok(told(w, 'grown') === 1 && p.claw === 0.8);
});

test('when a shadow comes, everybody is gone in a second, and they come back one by one', () => {
  const w = alone();
  const { colony } = w.life;
  wait(w, 9);
  const before = colony.out;
  assert.ok(before > 0.85, `only ${before.toFixed(2)} are out`);
  const waves = colony.waves;
  colony.alarm(w.p.x, w.p.z, 16, 5);
  wait(w, 0.7);
  assert.ok(colony.out < 0.03, `${colony.out.toFixed(2)} still stand there`);
  assert.ok(colony.list.filter((m) => m.at && m.show && m.deep < 0.9).length < 6, 'they are not in their holes yet');
  wait(w, 1);
  assert.ok(colony.list.every((m) => !m.at || m.deep > 0.95));
  wait(w, 12);
  assert.ok(colony.out > 0.8);
  assert.ok(waves > 5);
});

test('neighbors answer his wave', () => {
  const count = (calls) => { const w = alone(); const { colony } = w.life; wait(w, 6); const { waves } = colony; for (let i = 0; i < 6; i += 1) { if (calls) w.press('main'); wait(w, 1.6); } return colony.waves - waves; };
  const [alone1, with1] = [count(false), count(true)];
  assert.ok(with1 > alone1 * 1.2, `${alone1} waves without him, ${with1} with him`);
});

test('gills dry out in the noon heat, and damp sand is enough to wet them', () => {
  const w = alone();
  const { p } = w;
  p.body.dry = 0.6;
  home(w, 0.16);
  wait(w, 4);
  assert.ok(p.body.dry < 0.2, `still ${p.body.dry.toFixed(2)} dry`);
});

test('he is dark by day and pale at night', () => {
  const w = alone();
  wait(w, 0.2);
  w.life.hour = 12;
  crab.needs(w.p, 0.01);
  const noon = w.p.tone;
  w.life.hour = 23;
  crab.needs(w.p, 0.01);
  assert.ok(w.p.tone > noon + 0.2);
});

test('a hole seen from the side never comes up again and ends about a foot down', () => {
  const d = new Den({ height: () => 0.1 }, { x: 0, z: 0, turn: 1 }, DEEP);
  let last = -1;
  for (let s = 0; s <= DEEP; s += 0.01) { const [, down] = d.spot(s); assert.ok(down >= last); last = down; }
  assert.ok(last > 0.27 && last < 0.33, `${last.toFixed(2)} m`);
});
