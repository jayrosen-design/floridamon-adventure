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
