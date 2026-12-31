// The shaders that WebGPU draws with are translations. They have to be made again when the GLSL changes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HEROES } from '../game/js/heroes.js';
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

test('a skin that can change is among them, or its animal would not be drawn', () => {
  // known by its own values; that of the snake has none, and tests/snake.test.mjs looks for it
  const lists = Object.values(data.shaders).map((s) => s.fields.map(([name]) => name));
  Object.entries(HEROES).filter(([, h]) => h.coat?.uniforms).forEach(([id, { coat }]) => assert.ok(lists.some((l) => Object.keys(coat.uniforms).every((name) => l.includes(name))), `the coat of ${id} is missing`));
});
