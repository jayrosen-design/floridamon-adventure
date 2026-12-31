// Flying has to be easy: whoever steers at a tree top must be able to land on it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, open } from './stage.mjs';

test('a heron that steers at a tree top lands on it, from any side', async () => {
  const lost = [];
  for (const id of ['everglades', 'spring', 'cypress']) {
    const view = await open(id); // eslint-disable-line no-await-in-loop
    for (let n = 0; n < 12; n += 1) {
      const w = begin(view, 'great_blue_heron', { seed: 3 });
      const { p, place } = w;
      const [sx, sz] = place.start.great_blue_heron;
      const tree = view.flora.perch(() => 0.5, sx + Math.sin(n * 2.4) * 60, sz + Math.cos(n * 2.4) * 60, 60);
      const side = n * 1.3; // it passes the tree 4 to 9 m away, across its own way
      Object.assign(p, { x: tree.x + Math.sin(side) * (4 + (n % 6)), z: tree.z + Math.cos(side) * (4 + (n % 6)), y: tree.y + 1, yaw: side + 1.57, v: 8, air: true, clip: 'move', grace: 60 });
      for (let i = 0; i < 25 * 30 && p.air; i += 1) { w.hold('second', p.y < tree.y + 0.3); w.step(1 / 30, w.to(tree.x, tree.z)); }
      if (!p.perch) lost.push(`${id} ${n}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('Strike and Fly pressed together do not leave a heron stuck in the air', async () => {
  const w = begin(await open('everglades'), 'great_blue_heron', { seed: 3 });
  w.press('main');
  w.press('second');
  for (let i = 0; i < 90; i += 1) w.step(1 / 30);
  assert.equal(w.p.state, 'free');
});

test('a flying bird sees the trees round it, whichever way the camera looks', async () => {
  const w = begin(await open('spring'), 'great_blue_heron', { seed: 2 });
  const { p } = w;
  [-2, 2].forEach((way) => {
    Object.assign(p, { air: true, y: p.h + 9, tree: 'old' });
    for (let i = 0; i < 20; i += 1) { p.look = way; w.step(1 / 30, { x: 0, y: 1 }); }
    assert.notEqual(p.tree, 'old', `looking to ${way} it never looked for a tree`);
  });
});
