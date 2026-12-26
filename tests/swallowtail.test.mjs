// What only the butterfly does: it sips, dances and settles on plants, also on those that stand in water.
import assert from 'node:assert/strict';
import test from 'node:test';
import { begin, open } from './stage.mjs';

test('let go beside a flower in the water, it settles there and can sleep', async () => {
  const view = await open('pineland');
  const w = begin(view, 'palamedes_swallowtail', { seed: 1 });
  const { p, story, life, land } = w;
  story.at = story.plan.findIndex((g) => g.kind === 'bed'); story.begin(); w.hour = 21;
  const f = life.blooms(-160.5, 72.3, 30).find((k) => land.height(k.x, k.z) < -0.15 && life.leafAt(k.x + 0.35, k.z) < 0.1);
  assert.ok(f, 'a flower in the water');
  Object.assign(p, { x: f.x + 0.35, z: f.z, y: 1, perch: null, air: true, state: 'free', v: 0, vy: 0 });
  for (let i = 0; i < 6 * 30; i += 1) { p.food = 1; w.step(1 / 30, { x: 0, y: 0 }); }
  assert.ok(p.perch?.id && story.bed, `still ${p.air ? 'in the air' : 'awake'} at ${p.y.toFixed(2)} m`);
});
