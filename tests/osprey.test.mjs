// The osprey's day hangs on its hunt and its nest: a dive has to depend on height, aim and depth, an eagle must be a danger one can escape, and home must be easy to land on.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, open } from './stage.mjs';

const PLACES = ['mangrove', 'spring', 'canaveral', 'marsh', 'keys'];
const views = {};
const view = async (id) => { views[id] ??= await open(id); return views[id]; };

/** Lets it fall on a fish that is held in one place. How deep the fish is, how high the bird starts, how well it has aimed. */
async function dive({ deep, high, aim = 1, seed = 5, id = 'mangrove', kind }) {
  const w = begin(await view(id), 'osprey', { seed });
  const { p, life } = w;
  const [x, z] = p.home.water;
  const fish = life.all.find((c) => p.can(c) && (!kind || c.s.id === kind));
  if (kind) fish.size = 1;
  const stay = () => Object.assign(fish, { x, z, y: -deep, v: 0, h: -3, state: 'idle', goal: null, t: 9 });
  stay();
  Object.assign(p, { perch: null, air: true, x, z, y: high, v: 0, vy: 0, clip: 'hover', target: fish, focus: aim });
  p.hero.press(p, { took: (k) => k === 'main' });
  const seen = [];
  const { on } = p;
  let why = null;
  p.on = (what, d) => { seen.push(what); if (what === 'miss') why = d; on(what, d); };
  for (let i = 0; i < 150 && p.state === 'dive'; i += 1) { p.wary = 1; w.step(1 / 60); if (!p.fish) stay(); }
  return { w, p, seen, why };
}

test('a dive from high up reaches a meter down, one from low over the water does not', async () => {
  assert.ok((await dive({ deep: 0.8, high: 18 })).p.fish, 'from 18 m');
  assert.ok(!(await dive({ deep: 0.8, high: 5 })).p.fish, 'from 5 m');
  assert.ok((await dive({ deep: 0.3, high: 5 })).p.fish, 'from 5 m on a fish at the top');
  assert.ok(!(await dive({ deep: 1.4, high: 30 })).p.fish, 'nothing reaches 1.4 m');
});

test('patience pays: a careful aim hits more often than a hasty one', async () => {
  const hits = { 1: 0, 0: 0 };
  let miss = 0;
  for (const aim of [1, 0]) for (let seed = 1; seed <= 12; seed += 1) if ((await dive({ deep: 0.4, high: 16, aim, seed })).p.fish) hits[aim] += 1; else miss = seed; // eslint-disable-line no-await-in-loop
  assert.equal(hits[1], 12);
  assert.ok(hits[0] < 9, `${hits[0]} of 12 hasty dives`);
  // the words after a miss name the real reason: not every fish that a splash scares had seen the bird come
  const missed = await dive({ deep: 0.4, high: 16, aim: 0, seed: miss });
  assert.ok(missed.why && !missed.why.fled && !missed.why.deep, JSON.stringify(missed.why));
});

test('it never dives into the shallows, and a fish that is too heavy pulls free', async () => {
  const w = begin(await view('mangrove'), 'osprey');
  const { p } = w;
  const at = w.land.find(w.life.rnd, p.x, p.z, 0, 120, (h) => h > -0.25 && h < -0.1, 4000);
  Object.assign(p, { perch: null, air: true, ...at, y: 15, v: 0, vy: 0, clip: 'glide', yaw: 0 });
  Object.assign(p, { state: 'dive', t: 0, prey: null, aimAt: { ...at }, keen: 0, wary: 1 });
  for (let i = 0; i < 90 && p.state === 'dive'; i += 1) w.step(1 / 30);
  assert.equal(p.state, 'free');
  assert.ok(p.y > 0.5);
  const big = await dive({ deep: 0.4, high: 14, kind: 'common_snook' });
  assert.ok(big.seen.includes('big') && !big.p.fish);
});

test('a second tap does not cost the catch or the stick, and with an eagle behind it the fish can be let go', async () => {
  const { p } = await dive({ deep: 0.3, high: 16 });
  Object.assign(p, { state: 'free', air: true, y: 12 });
  const tap = () => p.hero.press(p, { took: (k) => k === 'main' });
  tap();
  assert.ok(p.fish);
  p.thief = { alive: true };
  tap();
  assert.ok(!p.fish && p.thief.loot);
  Object.assign(p, { thief: null, stick: true, target: null });
  tap();
  assert.ok(p.stick && p.state === 'free');
});

test('in every place its family waits at the nest, and home can be reached from any side', async () => {
  for (const id of PLACES) {
    for (let n = 0; n < 8; n += 1) {
      const w = begin(await view(id), 'osprey', { seed: 3 }); // eslint-disable-line no-await-in-loop
      const { p } = w;
      assert.ok(p.nest && p.mate && p.young.length >= 2, `${id} has no family`);
      assert.ok(w.land.height(p.home.x, p.home.z) > -2 && w.land.height(p.home.x, p.home.z) < 0.6, `${id}: the nest stands badly`);
      const a = n * 0.785;
      Object.assign(p, { perch: null, air: true, x: p.rim.x + Math.sin(a) * 40, z: p.rim.z + Math.cos(a) * 40, y: p.rim.y + (n % 3) * 4, v: 9, yaw: n * 2, clip: 'carry', grace: 60, stick: true });
      for (let i = 0; i < 30 * 30 && !p.perch?.nest; i += 1) { w.hold('second', p.y < p.rim.y - 1.5); w.step(1 / 30, w.to(p.rim.x, p.rim.z)); }
      assert.ok(p.perch?.nest, `${id}, from side ${n}`);
    }
  }
});

test('from high over the trees the main button brings it down on a tree top, also in rising air', async () => {
  for (const id of PLACES) {
    const w = begin(await view(id), 'osprey', { seed: 4 }); // eslint-disable-line no-await-in-loop
    const { p, life } = w;
    const tree = life.flora.perch(() => 0.5, p.home.x, p.home.z, 200);
    Object.assign(p, { perch: null, air: true, x: tree.x + 5, z: tree.z, y: tree.y + 18, v: 11, clip: 'glide', grace: 60 });
    if (id === 'marsh') p.yaw = -Math.PI / 2; // these trees stand on the beach. Over the bay the button would go for a fish, so it flies towards the land
    life.hour = 12;
    for (let i = 0; i < 20 * 30 && !p.perch; i += 1) { if (p.seat && !p.down) p.hero.press(p, { took: (k) => k === 'main' }); w.step(1 / 30, { x: 0, y: 0 }); }
    assert.ok(p.perch, id);
    Object.assign(p, { perch: null, air: true, x: p.rim.x + 12, z: p.rim.z, y: p.rim.y + 9, v: 11, clip: 'glide', target: null, down: null, state: 'free' });
    for (let i = 0; i < 20 * 30 && !p.perch; i += 1) { if (p.seat && !p.down) p.hero.press(p, { took: (k) => k === 'main' }); w.step(1 / 30, { x: 0, y: 0 }); }
    assert.ok(p.perch?.nest, `${id}: near the nest it means the nest`);
  }
});

test('a meal ends when an eagle takes the fish away', async () => {
  const { w, p } = await dive({ deep: 0.3, high: 16 });
  const tree = p.life.flora.perch(() => 0.5, p.x, p.z, 200);
  Object.assign(p, { state: 'eat', t: 0, bites: 0, air: false, perch: tree, x: tree.x, y: tree.y, z: tree.z });
  w.step(1 / 30);
  p.fish = null;
  w.step(1 / 30);
  assert.equal(p.state, 'free');
});

test('an eagle takes the fish of a bird that flies straight on, and a sharp turn shakes it off', async () => {
  const flee = async (turns) => {
    const { w, p } = await dive({ deep: 0.3, high: 16 });
    p.due = 0.01;
    p.caught = 1;
    const seen = {};
    const { on } = p;
    p.on = (what, d) => { seen[what] = (seen[what] ?? 0) + 1; on(what, d); };
    const { x, z } = p;
    for (let i = 0; i < 40 * 30 && !(seen.eagle && !p.thief) && !seen.robbed; i += 1) {
      p.life.hour = 12;
      w.hold('second', p.y < 12);
      const e = p.thief;
      w.step(1 / 30, turns && e && Math.hypot(e.x - p.x, e.z - p.z) < 11 ? w.to(p.x + Math.cos(p.yaw), p.z - Math.sin(p.yaw)) : w.to(p.x + x - p.home.x, p.z + z - p.home.z));
    }
    return seen;
  };
  const straight = await flee(false);
  assert.ok(straight.robbed && !straight.dodge, JSON.stringify(straight));
  const sharp = await flee(true);
  assert.ok(sharp.gaveup && !sharp.robbed, JSON.stringify(sharp));
});

test('while it looks for a stick, the button brings it down on a tree and not into the nest', async () => {
  const w = begin(await open('canaveral'), 'osprey', { seed: 2 });
  const { p, story } = w;
  story.at = story.plan.findIndex((g) => g.kind === 'stick'); story.begin();
  Object.assign(p, { perch: null, air: true, x: p.rim.x + 4, z: p.rim.z + 4, y: p.rim.y + 3, v: 6 });
  w.step(1 / 30);
  let nest = 0;
  for (let i = 0; i < 60; i += 1) { w.step(1 / 30, { x: 0.4, y: 0.4 }); if (p.seat?.nest) nest += 1; }
  assert.equal(nest, 0);
});

test('low over the water without a fish, the button says climb, because a dive from there fails', async () => {
  const { p, story } = begin(await view('mangrove'), 'osprey', { seed: 2 });
  Object.assign(p, { air: true, perch: null, state: 'free', fish: null, stick: null, task: 'eat', y: 3, push: 1 });
  const want = () => Boolean(p.hero.buttons(p, story).second[2]?.want);
  assert.ok(want(), 'low'); p.y = 14; assert.ok(!want(), 'high enough');
});
