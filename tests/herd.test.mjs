// Drawing the animals: everything that can be dressed in sharp pictures really can.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import Herd from '../game/js/herd.js';
import { HEROES } from '../game/js/heroes.js';
import { SPECIES } from '../game/js/species.js';

globalThis.fetch = async (url) => ({ ok: existsSync(new URL(`../game/${url}`, import.meta.url)), blob: async () => url });
globalThis.createImageBitmap = async (url) => url;

test('every animal you can play gets its sharp pictures, also with its wings open', async () => {
  const bodies = Object.keys(HEROES).flatMap((id) => [id, SPECIES[id].wings].filter(Boolean));
  await Promise.all(bodies.map(async (id) => {
    const kinds = { [id]: { hero: true, pictures: [], glass: [], lods: [{ mesh: {} }], uniforms: {}, defines: {} } };
    await Herd.prototype.dress.call({ kinds }, id); // a place does not open when this fails
    assert.equal(kinds[id].pictures.length, 2, id);
  }));
});

test('nothing that stands in the picture, or throws its shadow into it, is left out', async () => {
  const { aside, join } = await import('../game/js/util.js');
  const planes = [{ normal: { x: 1, y: 0, z: 0 }, constant: 10 }, { normal: { x: -1, y: 0, z: 0 }, constant: 10 }]; // the picture reaches from -10 to 10
  assert.equal(aside(planes, 0, 0, 5, 1), false);
  assert.equal(aside(planes, 10.5, 0, 5, 1), false, 'half of it is in the picture');
  assert.equal(aside(planes, 13, 0, 5, 1), true);
  assert.equal(aside(planes, 13, 0, 5, 1, -4, 0), false, 'its shadow falls into the picture');
  assert.equal(aside(planes, 13, 0, 5, 1, 4, 0), true, 'its shadow falls away');
  const list = (n, most, v) => ({ n, most, data: { array: new Float32Array(most * 4).fill(v) } });
  const [a, b, full] = [list(2, 4, 1), list(1, 4, 2), list(3, 4, 3)];
  join(a, full, [[a.data, full.data]]);
  assert.deepEqual([a.n, full.n], [2, 3], 'a full list takes nobody, and nobody gets lost');
  join(a, b, [[a.data, b.data]]);
  assert.deepEqual([a.n, b.n, ...b.data.array], [0, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
});

test('a body that was cut off on its way is fetched anew for the next place, and never twice at once', async () => {
  const herd = Object.assign(Object.create(Herd.prototype), { kinds: {}, coming: {} });
  let asked = 0;
  herd.kind = () => { asked += 1; const n = asked; return new Promise((done, fail) => { setTimeout(() => (n === 1 ? fail(new Error('cut off')) : done({ n })), 10); }); };
  const first = herd.open(['key_deer']);
  const [one, two] = [herd.open(['key_deer']), herd.open(['key_deer'])];
  await assert.rejects(first);
  await Promise.all([one, two]);
  assert.equal(herd.kinds.key_deer.n, 2);
  assert.equal(asked, 2);
  assert.deepEqual(herd.coming, {});
});
