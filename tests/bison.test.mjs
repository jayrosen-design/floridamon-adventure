// Run with: npm test. The bison: weight, a herd with a mind of its own, a calf that needs its mother, and a hollow that stays.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import Follow from '../game/js/camera.js';
import Life from '../game/js/life.js';
import Roam, { ghost } from '../game/js/roam.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const DT = 1 / 30;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const view = await open('paynes');
const run = (w, seconds, stick) => { for (let t = 0; t < seconds; t += DT) w.step(DT, typeof stick === 'function' ? stick() : stick); };
/** A day on which the calf does not wander and the herd has no plans, so that one thing at a time can be looked at. */
function calm(day = 1, seed = 5) {
  const w = begin(view, 'american_bison', { day, seed });
  const old = w.p.on;
  w.said = [];
  w.p.on = (what, d) => { w.said.push(what); old(what, d); };
  w.p.calf.roams = 1e9;
  w.p.mob.t = 1e9;
  return w;
}
const goal = (w, kind) => { const { story } = w; while (story.goal.kind !== kind) { story.at += 1; story.begin(); } return story.goal; };

test('half a ton does not start or stop at once, and a charge reaches about 35 miles an hour for a few seconds', () => {
  const w = calm();
  const { p, land } = w;
  // a run of 120 m without a tree
  const open = land.find(w.life.rnd, 0, 0, 0, 110, (h, x, z) => { for (let d = -2; d < 120; d += 2) { const g = land.height(x, z + d); if (g < 0.05 || g > 3 || land.clearOf({ x, z: z + d }, 2)) return false; } return true; }, 3000);
  Object.assign(p, { x: open.x, z: open.z });
  Object.assign(p.calf, { x: open.x + 2, z: open.z });
  const from = { x: p.x, z: p.z };
  run(w, 0.5, { x: 0, y: 1 });
  assert.ok(p.v > 0.3 && p.v < 1, `after half a second ${p.v.toFixed(2)} m/s`);
  run(w, 2, { x: 0, y: 1 });
  assert.ok(p.v > 1.5 && p.v < 2);
  w.press('second');
  w.hold('second');
  let top = 0;
  const { rest } = p;
  run(w, 3.8, () => { top = Math.max(top, p.v); return { x: 0, y: 1 }; });
  assert.ok(top > 13 && top < 16, `${top.toFixed(1)} m/s`);
  w.hold('second', false);
  const at = { x: p.x, z: p.z };
  run(w, 8);
  assert.ok(flat(at, p) > 14, `stopped after ${flat(at, p).toFixed(0)} m`);
  assert.ok(p.v < 0.05);
  assert.ok(p.rest < rest - 0.4, 'it costs strength');
  assert.ok(flat(from, p) > 35);
});

test('small animals get out of the way of a charge', () => {
  const w = calm();
  const { p, life } = w;
  const a = life.add(SPECIES.raccoon, p.x, p.z + 9, { state: 'idle', t: 99, brain: 99 });
  const gone = [];
  life.on = (what, c, by) => { if (what === 'flee' && by === p) gone.push(c); };
  w.press('second');
  w.hold('second');
  run(w, 1.4, { x: 0, y: 1 });
  assert.ok(gone.includes(a));
});

test('the herd comes along with a cow that walks away, but not at once', () => {
  const w = calm();
  const { p } = w;
  const { mob } = p;
  assert.equal(mob.list.length, 5);
  const from = { x: mob.x, z: mob.z };
  run(w, 8, { x: 1, y: 0 });
  assert.ok(flat(mob, from) < 4, 'they are in no hurry');
  run(w, 30, { x: 1, y: 0.2 });
  assert.ok(flat(mob, from) > 12, `they have moved ${flat(mob, from).toFixed(0)} m`);
  run(w, 25);
  assert.ok(mob.list.every((c) => flat(c, p) < 28), mob.list.map((c) => flat(c, p).toFixed(0)).join(' '));
});

test('the herd also moves by itself, away from paths and over ground it can walk on', () => {
  const w = calm(1, 8);
  const { p } = w;
  p.mob.t = 0;
  const from = { x: p.mob.x, z: p.mob.z };
  run(w, 45);
  assert.ok(flat(p.mob, from) > 8);
  assert.ok(p.mob.list.every((c) => c.h > -0.7 && Number.isFinite(c.x)));
});

test('too long alone costs a heart, and a cow among the others is safe', () => {
  const w = calm();
  const { p } = w;
  run(w, 60);
  assert.equal(p.hearts, 3);
  Object.assign(p, { x: p.x - 70, z: p.z - 10 });
  Object.assign(p.calf, { x: p.x + 2, z: p.z });
  run(w, 12);
  assert.ok(w.said.includes('alone'));
  assert.equal(p.hearts, 3, 'first a word, long before the harm');
  run(w, 40);
  assert.equal(p.hearts, 2);
  assert.equal(p.end.why, 'herd');
});

test('the calf keeps to her side, wanders off now and then, and comes when she calls', () => {
  const w = calm();
  const { p } = w;
  const { calf } = p;
  let most = 0;
  run(w, 25, () => { most = Math.max(most, flat(calf, p)); return { x: 0.7, y: 0.7 }; });
  assert.ok(most < 4, `seldom more than ten feet apart: ${most.toFixed(1)} m`);
  run(w, 3);
  calf.roams = 0;
  Object.assign(calf, { t: 0, down: false });
  run(w, 14);
  assert.equal(calf.mode, 'off');
  assert.ok(flat(calf, p) > 8);
  assert.ok(w.said.includes('strays') && w.said.includes('bleat'));
  calf.roams = 1e9;
  w.press('extra');
  run(w, 9);
  assert.equal(calf.mode, 'heel');
  assert.ok(flat(calf, p) < 4);
  assert.equal(p.hearts, 3);
});

test('it drinks with its nose under her belly, in front of the hind legs', () => {
  const w = calm();
  const { p } = w;
  const { calf } = p;
  goal(w, 'nurse');
  run(w, 1);
  w.press('extra');
  run(w, 5);
  assert.equal(calf.clip, 'nurse');
  const nose = { x: calf.x + Math.sin(calf.yaw) * 0.55, z: calf.z + Math.cos(calf.yaw) * 0.55 };
  const [dx, dz] = [nose.x - p.x, nose.z - p.z];
  const [side, along] = [dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw), dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)];
  assert.ok(Math.abs(side) < 0.3 && along > -0.85 && along < -0.35, `${side.toFixed(2)} m aside, ${along.toFixed(2)} m along`);
  run(w, 6);
  assert.notEqual(w.story.goal.kind, 'nurse');
});

test('a calf that nobody calls is lost for a heart, and another cow brings it back', () => {
  const w = calm();
  const { p } = w;
  p.calf.roams = 0;
  p.calf.t = 0;
  run(w, 75);
  assert.equal(p.hearts, 2);
  assert.equal(p.end.why, 'calf');
  run(w, 10);
  assert.equal(p.calf.mode, 'heel');
});

test('a calf gets tired in deep water', () => {
  const w = calm();
  const { p, land } = w;
  const at = land.find(w.life.rnd, 100, -60, 0, 60, (h) => h < -1.6, 500);
  Object.assign(p, { x: at.x, z: at.z });
  Object.assign(p.calf, { x: at.x + 1.5, z: at.z });
  run(w, 9);
  assert.ok(p.floats && p.calf.floats && p.y > p.h + 0.3, 'both swim');
  assert.ok(w.said.includes('tired'));
  assert.equal(p.hearts, 3);
  run(w, 10);
  assert.equal(p.end.why, 'calf');
});

/** Cow and calf at the edge of the marsh, and an alligator some way out. */
function shore() {
  const w = calm(2);
  const { p, life } = w;
  Object.assign(p, { x: -78, z: 4, still: 0 });
  Object.assign(p.mob, { x: -66, z: 4 });
  p.mob.list.forEach((c, i) => Object.assign(c, { x: -66 + i * 2, z: 4 + (i % 2) * 3 }));
  life.all = life.all.filter((c) => c.s.id !== 'american_alligator');
  life.byId.american_alligator.count = 0;
  w.foe = life.add(SPECIES.american_alligator, -92, 4, { size: 1, state: 'idle', t: 99 });
  return w;
}

test('an alligator that comes for the calf turns away from its mother', () => {
  const w = shore();
  const { p, foe } = w;
  Object.assign(p.calf, { x: -84, z: 4, mode: 'off', spot: null });
  run(w, 1);
  assert.equal(p.calf.foe, foe);
  assert.ok(w.said.includes('gator'));
  assert.ok(p.mob.ring, 'the herd comes to stand round it');
  run(w, 8, () => (w.said.includes('saved') ? undefined : w.to(foe.x, foe.z)));
  assert.ok(w.said.includes('saved'));
  assert.equal(p.hearts, 3);
});

test('without her it is bitten, tears itself free and runs to her', () => {
  const w = shore();
  const { p } = w;
  Object.assign(p, { x: -40, z: -12 });
  Object.assign(p.calf, { x: -86, z: 4, mode: 'off', spot: null });
  run(w, 14);
  assert.equal(p.hearts, 2);
  assert.equal(p.end.why, 'gator');
  assert.ok(p.calf.alive && p.calf.mode === 'heel');
});

test('people who come too close make the calf run', () => {
  const w = calm();
  const { p } = w;
  run(w, 1);
  const { update } = w.people;
  w.people.update = function also(...a) { update.apply(this, a); w.life.people.push({ x: p.calf.x + 5, z: p.calf.z }); };
  run(w, 1.5);
  w.people.update = update;
  assert.ok(w.said.includes('intruders'));
  run(w, 4);
  assert.ok(flat(p.calf, p) > 8);
});

test('a wallow is torn up and rolled out, gives a coat of mud, and stays as a pond', () => {
  const w = calm();
  const { p, land, life } = w;
  goal(w, 'wallow');
  run(w, 0.1);
  const { x, z } = p.wallow;
  const before = land.height(x, z);
  assert.ok(before > 0, 'dry ground');
  Object.assign(p, { x: x + 0.4, z });
  for (let i = 0; i < 40 && w.story.goal.kind === 'wallow'; i += 1) { w.press('main'); run(w, 1); }
  assert.notEqual(w.story.goal.kind, 'wallow');
  assert.ok(land.height(x, z) < before - 0.2, `${before.toFixed(2)} to ${land.height(x, z).toFixed(2)} m`);
  assert.ok(land.height(x, z) < 0, 'below the water of the marsh');
  assert.ok(p.mud > 0.8 && p.itch < 0.1);
  assert.ok(p.body.wet > 0.6, 'mud cools');
  assert.ok(life.all.some((c) => c.s.id === 'southern_leopard_frog' && Math.hypot(c.x - x, c.z - z) < 4));
  const next = calm(2);
  assert.ok(next.land.height(x, z) < 0, 'it is still there on the next day');
});

test('grass that was grazed is short for the rest of the day, and has grown again on the next', () => {
  const w = calm();
  const { p, land } = w;
  const at = land.find(w.life.rnd, -60, -60, 0, 12, (h, x, z) => land.coverAt(x, z, 1) > 0.8 && !land.wallows.some((q) => flat(q, { x, z }) < 5), 500);
  const was = land.coverAt(at.x, at.z, 1);
  Object.assign(p, { x: at.x, z: at.z - 1.3, yaw: 0 });
  p.sniff = 0;
  let ate = false;
  for (let i = 0; i < 30 && !ate; i += 1) { w.press('main'); run(w, 1); ate = w.said.includes('eat'); }
  assert.ok(ate);
  const { x, z } = [...land.grazed.keys()].map((i) => ({ x: (i % 512) - 255.5, z: Math.floor(i / 512) - 255.5 }))[0];
  assert.ok(land.coverAt(x, z, 1) < was * 0.7);
  calm(2);
  assert.ok(land.coverAt(x, z, 1) > 0.6);
});

test('a lying cow gets up when she wants to graze', () => {
  const w = calm();
  const { p } = w;
  goal(w, 'bed');
  w.hour = 18;
  Object.assign(p.mob, { x: p.x + 3, z: p.z });
  run(w, 20);
  assert.ok(p.low >= 1, 'she lies with the herd');
  w.press('main');
  run(w, 2.5);
  assert.equal(p.low, 0);
  w.press('main');
  run(w, 0.2);
  assert.equal(p.state, 'attack');
});

test('in the evening the herd leaves the wet edge and lies down on dry ground', () => {
  const w = shore();
  const { p } = w;
  w.life.all = w.life.all.filter((c) => c !== w.foe);
  goal(w, 'bed');
  w.hour = 17;
  Object.assign(p.mob, { x: -78, z: 4, to: null });
  p.mob.list.forEach((c, i) => Object.assign(c, { x: -78 + i, z: 5 + (i % 2) * 3 }));
  assert.ok(p.land.height(p.mob.x, p.mob.z) < 0.1);
  run(w, 70, () => { const m = w.story.mark(); return m && flat(m, p) > 2 ? w.to(m.x, m.z) : undefined; });
  assert.ok(p.land.height(p.mob.x, p.mob.z) > 0.15);
  assert.ok(p.h > 0.06 && p.low >= 1, `she lies at ${p.h.toFixed(2)} m`);
  assert.ok(w.life.all.filter((c) => c.mob === p.mob).every((c) => c.h > 0), 'and so do the others');
});

test('a wild bison can be taken over and let go, and its herd stays one herd', () => {
  const { place, land } = view;
  const life = new Life(view, place, place.fauna, 9);
  Object.assign(life, { time: 0, hour: 9, people: [] });
  const [x, z] = place.start.american_bison;
  const g = { place, life, player: ghost({ x, z }), seed: 9, hour: 9, mode: 'roam', time: 0, weather: { left: 0, set() {} } };
  const camera = new THREE.PerspectiveCamera(58, 1.6, 0.05, 900);
  const game = { g, guide: { american_bison: { name: 'American bison' } }, view: { land, camera }, follow: new Follow(camera), ui: { hint() {}, find() {} }, sound: { chime() {} }, meet: () => false };
  const roam = new Roam(game, () => {}, () => {});
  g.roam = roam;
  const wild = [0, 1, 2, 3].map((i) => life.add(SPECIES.american_bison, x + 4 + i * 3, z + 6));
  wild.forEach((c) => { c.lead = c === wild[0] ? null : wild[0]; });
  const bison = () => life.all.filter((c) => c.s.id === 'american_bison');
  const calves = () => life.all.filter((c) => c.s.id === 'american_bison_calf');
  const pass = (seconds, stick = { x: 0, y: 0 }) => {
    const input = { held: {}, took: () => false };
    for (let t = 0; t < seconds; t += DT) {
      g.time += DT;
      view.frame += 1;
      life.update(DT, g.time, 9, g.player);
      g.player.update(DT, stick, input, 0, 0);
      if (g.mode === 'roam') roam.update(DT, { x: 0, y: 0, turn: 0, tilt: 0 }, input);
    }
  };
  pass(3);
  roam.begin();
  roam.choose({ c: wild[0] });
  assert.equal(roam.be(), 'full');
  const p = g.player;
  assert.equal(p.id, 'american_bison');
  assert.ok(wild.slice(1).every((c) => c.mob === p.mob), 'the others are her herd now');
  assert.equal(p.mob.list.length, 5);
  assert.equal(calves().length, 1);
  pass(30, { x: 0.3, y: 0.8 });
  roam.release();
  const n = bison().length;
  pass(90);
  assert.ok(wild[0].alive && life.all.includes(wild[0]));
  assert.ok(p.mob.list.every((c) => flat(c, wild[0]) < 45), `let go, they still keep together: ${p.mob.list.map((c) => flat(c, wild[0]).toFixed(0)).join(' ')}`);
  assert.ok(flat(calves()[0], wild[0]) < 25);
  assert.equal(bison().length, n, 'nobody came or went');
  roam.choose({ c: wild[0] });
  roam.be();
  assert.equal(g.player, p);
  assert.equal(p.mob.list.length, 5);
  roam.morning();
  assert.equal(calves().length, 1, 'one calf, not two');
  assert.equal(g.player.mob.list.length, 5);
  assert.ok(g.player.mob.list.every((c) => life.all.includes(c)));
  pass(5);
  // the one she was is dead: the others live on as wild bison
  g.player.alive = false;
  pass(2);
  assert.ok(bison().every((c) => !c.mob));
});

test('a careless cow who walks on and on loses her calf and does not see the evening', () => {
  [1, 3, 6].forEach((seed) => {
    const w = begin(view, 'american_bison', { seed });
    while (w.time < 330 && w.p.alive) w.step(DT, { x: Math.sin(w.time * 0.4) * 0.6, y: 0.8 });
    assert.ok(!w.p.alive, `seed ${seed} lives after ${w.time.toFixed(0)} s`);
    assert.ok(w.time > 90, 'but not at once');
  });
});

test('the guide does not take her calf for a find, because it has no page of its own', () => {
  const { p } = calm();
  const met = [];
  assert.equal(p.hero.heard('calf', p.calf, p, { follow: {}, meet: (id) => met.push(id) }), true);
  assert.deepEqual(met, ['american_bison_calf']);
});

test('for everybody else the bison are what they were: grazers that keep together', () => {
  const w = begin(view, 'marsh_rabbit', { seed: 7 });
  run(w, 60);
  const herd = w.life.all.filter((c) => c.s.id === 'american_bison');
  assert.equal(herd.length, 4);
  assert.ok(herd.every((c) => !c.mob && Number.isFinite(c.x)));
  assert.ok(!w.life.all.some((c) => c.s.id === 'american_bison_calf'));
});
