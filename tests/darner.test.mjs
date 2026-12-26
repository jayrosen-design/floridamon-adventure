// What only the green darner does: it warms up before it can fly, takes flies out of the air, outruns birds with a dash, and lays eggs with a mate.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const ID = 'common_green_darner';
const view = await open('everglades');
const awake = (seed) => { const w = begin(view, ID, { seed }); w.p.warm = 1; w.p.grace = 0; return w; };
/** Up into the air and next to a cloud of flies. */
function among(w) {
  const { p, life } = w;
  for (let i = 0; i < 40; i += 1) w.step(1 / 30, { x: 0, y: 1 });
  const s = life.swarms.near(p.x, p.z, 60);
  Object.assign(p, { x: s.x, y: s.y, z: s.z - 0.8, yaw: 0, vx: 0, vz: 0 });
  return s;
}

test('a cold darner stays on its stem, and shivers itself warm in a few seconds', () => {
  const w = begin(view, ID);
  for (let i = 0; i < 90; i += 1) w.step(1 / 30, { x: 0, y: 1 });
  assert.ok(w.p.perch && !w.p.air, 'it flew off cold');
  w.hold('main');
  let n = 0;
  while (w.p.warm < 1 && n < 900) { w.step(1 / 30); n += 1; }
  assert.ok(n > 60 && n < 300, `${(n / 30).toFixed(1)} s`);
  for (let i = 0; i < 10; i += 1) w.step(1 / 30, { x: 0, y: 1 });
  assert.ok(w.p.air);
});

test('nearly every good grab at a fly works, and the cloud grows thin', () => {
  let [tries, hits] = [0, 0];
  for (let seed = 1; seed <= 12; seed += 1) {
    const w = awake(seed);
    const { p } = w;
    const cloud = among(w);
    const before = cloud.left;
    const { on } = p;
    let mine = 0;
    p.on = (what, d) => { if (what === 'attack' && p.prey.swarm) tries += 1; if (what === 'eat' && d.swarm) { hits += 1; if (d.swarm === cloud) mine += 1; } on(what, d); };
    for (let i = 0; i < 30 * 12; i += 1) { Object.assign(p, { food: 0.5, grace: 9 }); if (p.hot) w.press('main'); w.step(1 / 30, p.target ? w.to(p.target.x, p.target.z, 0.3) : w.to(cloud.x, cloud.z, 0.5)); }
    assert.ok(mine > 2 && cloud.left <= before - mine + 1, `${mine} eaten, ${before} before, ${cloud.left} left`);
  }
  assert.ok(tries > 60, `only ${tries} tries`);
  assert.ok(hits / tries > 0.88 && hits < tries, `${hits} of ${tries}`);
});

test('flies dance above all in the first and the last light, and not in the rain', () => {
  const { swarms } = awake(1).life;
  const [dawn, noon, dusk, night] = [6.6, 12.5, 18.7, 0].map((h) => swarms.want(h, 0));
  assert.ok(dawn >= 2 * noon && dusk >= 2 * noon && night <= noon && noon > 0, [dawn, noon, dusk, night].join(' '));
  assert.equal(swarms.want(18.7, 1), 0);
});

test('a dash at the last moment saves it from a kite, hovering on does not', () => {
  const caught = (dash) => {
    let n = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      const w = awake(seed);
      const { p, life } = w;
      for (let i = 0; i < 40; i += 1) w.step(1 / 30, { x: 0, y: 1 });
      const c = life.add({ ...SPECIES.swallow_tailed_kite, kind: 'hawk', walk: 7, run: 7.2 }, p.x, p.z, { keep: true });
      Object.assign(c, { x: p.x + 14 * Math.sin(seed), y: p.y + 7, z: p.z + 14 * Math.cos(seed), yaw: seed + Math.PI, v: 7, air: true, state: 'hunt', prey: p, t: 11, tries: 1, home: { x: p.x - 60, y: 30, z: p.z } });
      for (let i = 0; i < 30 * 9 && p.hearts === 3; i += 1) { if (dash && w.away(c) < 0.8 && !(p.dash > 0)) w.press('second'); w.step(1 / 30); }
      if (p.hearts < 3) n += 1;
    }
    return n;
  };
  const [still, quick] = [caught(false), caught(true)];
  assert.ok(still >= 18 && quick === 0, `caught ${still} of 20 hovering, ${quick} of 20 dashing`);
});

test('the pair stays joined, and the eggs go into three different plants in the water', async () => {
  const { default: play } = await import(`./players/${ID}.js`);
  const w = awake(5);
  const { p, story } = w;
  among(w);
  story.done(); if (story.goal.kind === 'eat') story.done();
  assert.equal(story.goal.kind, 'eggs');
  const plants = [];
  const { on } = p;
  p.on = (what, d) => { if (what === 'laid') plants.push(d); on(what, d); };
  let apart = 0;
  for (w.n = 0; w.n < 30 * 240 && story.goal.kind === 'eggs' && p.alive; w.n += 1) {
    p.food = 0.9;
    w.step(1 / 30, p.state === 'free' ? play(w) : undefined);
    if (p.mate) apart = Math.max(apart, Math.hypot(p.mate.x - p.x, p.mate.y - p.y, p.mate.z - p.z));
  }
  assert.equal(new Set(plants.map((f) => f.key)).size, 3);
  assert.ok(plants.every((f) => view.land.height(f.x, f.z) < 0), 'a plant on dry land');
  assert.ok(apart < 0.08, `${apart.toFixed(3)} m apart`);
});

test('a tap on Hold on works with the stick still down', () => {
  const w = awake(3);
  const { p } = w;
  p.life.all.length = 0; p.life.stock = () => {};
  p.air = true; p.perch = null;
  for (let i = 0; i < 900 && !p.stem; i += 1) w.step(1 / 30, { x: 0.3, y: 1 });
  assert.ok(p.stem, 'no stem on the way');
  w.press('extra');
  for (let i = 0; i < 20; i += 1) w.step(1 / 30, { x: 0.3, y: 1 });
  assert.ok(p.perch, 'it let go at once');
  for (let i = 0; i < 60; i += 1) w.step(1 / 30, { x: 0.3, y: 1 });
  assert.ok(p.air, 'it can not leave');
});

test('Dash calls for a tap while the rival is close, and not when he is far', () => {
  const { p } = awake(3);
  Object.assign(p, { air: true, perch: null, rest: 1, rival: { x: p.x + 1, y: p.y, z: p.z } });
  const want = () => Boolean(p.hero.buttons(p, { goal: { kind: 'eggs', phase: 0 } }).second[2].want);
  assert.ok(want(), 'close'); p.rival.x += 9; assert.ok(!want(), 'far');
});
