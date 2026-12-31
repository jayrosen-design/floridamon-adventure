// The shaders that WebGPU draws with are translations. They have to be made again when the GLSL changes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { mark } from '../tools/shaders.mjs';

const data = JSON.parse(readFileSync(new URL('../game/data/shaders.json', import.meta.url)));

test('the shaders for WebGPU are translated from the GLSL of today', () => {
  assert.equal(data.mark, mark(), 'A file with shaders changed. Run node tools/shaders.mjs, then npm run gpu.');
});

test('no shader needs more than every card can do', () => {
  Object.values(data.shaders).forEach((s) => {
    assert.ok(s.attributes.length <= 8, 'more than 8 vertex buffers');
    assert.ok(data.shared.textures.length + s.textures.length <= 16, 'more than 16 pictures');
  });
});
