// The owl's night hangs on its ears: a sound must become clearer the longer it sits still and faces it, a hasty strike must miss, and silence must save it from the great horned owl.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import Follow from '../game/js/camera.js';
import { quiet } from '../game/js/heroes/owl_ears.js';
import { slip } from '../game/js/heroes/owl_family.js';
import { U } from '../game/js/light.js';
import { girth } from '../game/js/places/trees.js';
import { SPECIES } from '../game/js/species.js';
import { around } from '../game/js/util.js';
import { begin, open } from './stage.mjs';

const views = {};
const view = async (id) => { views[id] ??= await open(id); return views[id]; };
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tap = (p, key = 'main') => p.hero.press(p, { took: (k) => k === key });

/** An owl on the edge of its hollow, and one rat that rustles in front of it. Nobody else is near. */
async function listening({ far = 9, turn = 0, seed = 5, id = 'cypress' } = {}) {
  const w = begin(await view(id), 'barred_owl', { seed });
  const { p, life } = w;
  life.all = life.all.filter((c) => c.hiss || near(c, p) > 60);
  const a = p.face + turn;
  const spot = { x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
  const c = life.add(SPECIES.marsh_rice_rat, spot.x, spot.z, { own: true });
  const stay = () => Object.assign(c, { ...spot, h: Math.max(0.05, w.land.height(spot.x, spot.z)), y: Math.max(0.02, w.land.height(spot.x, spot.z)), v: 0.2, state: 'idle', goal: null, t: 9 });
  Object.assign(p, { dread: 1e9, bare: -1e9, prowl: 1e9 });
  const run = (s, each = () => {}) => { for (let i = 0; i < s * 30; i += 1) { if (c.alive && c.state !== 'held') stay(); w.step(1 / 30); each(); } };
  stay();
  return { w, p, c, run };
}

test('facing a sound makes it clear, and the back of the head hears less', async () => {
  const front = await listening({ turn: 0 });
  const back = await listening({ turn: Math.PI });
  front.run(4); back.run(4);
  assert.ok(front.c.sure > 0.85, `in front ${front.c.sure}`);
  assert.ok((back.c.sure ?? 0) < front.c.sure - 0.3, `behind ${back.c.sure}`);
  assert.equal(front.p.target, front.c);
});

test('wind and rain cover small noises', async () => {
  const { p } = await listening();
  const [wind, rain] = [U.uWind.value.z, p.rain];
  U.uWind.value.z = 0.2; p.rain = 0;
  const calm = quiet(p);
  U.uWind.value.z = 1.3; p.rain = 1;
  const storm = quiet(p);
  Object.assign(p, { rain }); U.uWind.value.z = wind;
  assert.ok(calm > 0.95 && storm < 0.3, `${calm} against ${storm}`);
});

test('a patient strike hits, and a hasty one often misses', async () => {
  const hits = { sure: 0, hasty: 0 };
  for (const how of ['sure', 'hasty']) {
    for (let seed = 1; seed <= 6; seed += 1) {
      const { p, c, run, w } = await listening({ seed, far: 9 }); // eslint-disable-line no-await-in-loop
      run(how === 'sure' ? 5 : 0.1);
      if (how === 'hasty') Object.assign(c, { sure: 0.32, said: { x: c.x, y: c.y, z: c.z }, heard: w.life.time, hush: 9 });
      w.step(1 / 30);
      tap(p);
      assert.equal(p.state, 'swoop');
      for (let i = 0; i < 200 && p.state === 'swoop'; i += 1) { if (how === 'hasty') c.hush = 9; run(1 / 30); }
      if (p.fish) hits[how] += 1;
    }
  }
  assert.equal(hits.sure, 6);
  assert.ok(hits.hasty < 5, `${hits.hasty} of 6 hasty strikes`);
});

test('the prey does not hear it come', async () => {
  const { p, c, run, w } = await listening({ far: 11 });
  run(5);
  tap(p);
  let fled = false;
  for (let i = 0; i < 200 && p.state === 'swoop'; i += 1) { w.step(1 / 30); fled ||= c.state === 'flee' && p.state === 'swoop'; }
  assert.ok(!fled);
});

test('the head turns three quarters of the way round, and then the feet have to move', async () => {
  const { p, w } = await listening();
  const body = p.yaw;
  let most = 0;
  for (let i = 0; i < 200; i += 1) { p.hero.steer(p, 1 / 30, p.face + 0.5, 1, { took: () => false, held: {} }); most = Math.max(most, Math.abs(p.twist)); }
  assert.ok(most > 4.6 && most <= 4.72, `${most}`);
  assert.ok(Math.abs(around(p.face, p.yaw + p.twist)) < 1e-6);
  assert.ok(Number.isFinite(body) && w.p.perch);
});

test('who keeps still is not found by the great horned owl, and who flies about is', async () => {
  const visit = async (moves) => {
    const { p, w, run } = await listening({ seed: 7 });
    w.hour = 23;
    Object.assign(p, { dread: 0 });
    const seen = [];
    const { on } = p;
    p.on = (what, d) => { seen.push(what); on(what, d); };
    if (moves) { p.food = 1; tap(p, 'second'); }
    for (let t = 0; t < 45 && !seen.includes('owl') && !seen.includes('gone'); t += 0.2) { if (moves && p.perch) tap(p, 'second'); w.hour = 23; run(0.2); }
    return seen;
  };
  const still = await visit(false);
  assert.ok(still.includes('hoot') && still.includes('gone') && !still.includes('owl') && !still.includes('hurt'), still.filter((k) => k !== 'noise' && k !== 'beg').join(' '));
  const loud = await visit(true);
  assert.ok(loud.indexOf('hoot') >= 0 && loud.indexOf('hoot') < loud.indexOf('owl'), 'it is heard before it comes');
});

test('the hollow keeps it out', async () => {
  const { p, w, run } = await listening({ seed: 8 });
  w.hour = 23;
  p.dread = 0;
  run(1);
  assert.ok(p.foe && p.perch.hollow);
  Object.assign(p.foe, { state: 'hunt', prey: p, age: 0, air: true, v: 7 });
  run(12);
  assert.equal(p.hearts, 3);
});

test('a young one that falls climbs back onto its branch', async () => {
  const { p, run } = await listening();
  const [c] = p.young;
  const high = c.y;
  slip(p, c);
  run(3);
  assert.ok(c.y < high - 1.5, 'it fell');
  run(45);
  assert.equal(c.state, 'idle');
  assert.ok(Math.abs(c.y - high) < 0.05 && near(c, c.nest.spot) < 0.1);
});

test('food for the young counts, and a poisoned rat makes the owl weak', async () => {
  const { p, c, run, w } = await listening();
  run(5); tap(p); run(3);
  assert.ok(p.fish, 'it holds the rat');
  const [young] = p.young;
  Object.assign(p, { air: false, perch: { ...young.nest.seat, young }, ...young.nest.seat, state: 'free', task: 'feed', food: 0.9 });
  tap(p); run(2);
  assert.equal(p.given, 1);
  assert.ok(young.full > 20 && !c.alive);
  assert.equal(p.fish, null);
  const bad = await listening({ seed: 6 });
  bad.run(5); bad.c.ill = true; tap(bad.p); bad.run(3);
  assert.ok(bad.p.fish);
  bad.p.food = 0.4;
  tap(bad.p); bad.run(4);
  assert.ok(bad.p.sick > 5);
  assert.ok(w.p.hearts === 3);
});

test('the night begins at dusk and ends with a sleep by day', async () => {
  for (const id of ['cypress', 'spring', 'everglades']) {
    const w = begin(await view(id), 'barred_owl', { seed: 5 }); // eslint-disable-line no-await-in-loop
    assert.ok(w.life.hour > 19 && w.life.hour < 20.5);
    assert.ok(w.p.perch?.hollow, `${id} has a hollow to start from`);
    assert.equal(w.p.young.length, 2, id);
    const { hero } = w.p;
    assert.ok(hero.rests({ player: w.p }));
    assert.ok(hero.bed[0] < 7 && hero.bed[1] > 16);
  }
});

test('at the hollow the eye stays outside the trunk, wherever the owl looks', async () => {
  for (const id of ['cypress', 'spring', 'everglades']) {
    const { p, life } = begin(await view(id), 'barred_owl', { seed: 5 }); // eslint-disable-line no-await-in-loop
    const follow = new Follow(new THREE.PerspectiveCamera(56, 1.6, 0.05, 2600));
    const game = { g: { people: { group: new THREE.Group() }, day: 1, player: p }, view: { extras: [] }, follow, tell() {} };
    const { tree, side } = p.home;
    const thick = girth(tree.id, 5.6 / tree.s) * tree.s;
    follow.reset(p);
    for (let i = 0; i < 16; i += 1) {
      if (i) { p.twist = (i / 16) * 6.283 - Math.PI; p.yaw = side; p.face = p.yaw + p.twist; }
      for (let k = 0; k < 90; k += 1) { follow.update(1 / 30, p, { x: 0, y: 0, turn: 0, tilt: 0, manual: false }, life); p.hero.show(1 / 30, p, game); }
      const d = near(follow.camera.position, tree);
      assert.ok(d > thick + 0.05, `${id}: ${d.toFixed(2)} m from the middle of a trunk of ${thick.toFixed(2)} m, view ${i}`);
    }
  }
});
