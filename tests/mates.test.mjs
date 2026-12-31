// Run with: npm test. A mate always waits where its kind can stand or swim, in every place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import PLACES from '../game/js/places.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

for (const id of Object.keys(PLACES)) {
  test(`mates in ${id} wait where they can live`, async () => {
    const view = await open(id);
    PLACES[id].animals.forEach((animal) => [1, 2, 3, 4, 5, 6].forEach((seed) => {
      const { story, p, life } = begin(view, animal, { seed });
      const [from, to] = SPECIES[animal].zone;
      Object.assign(p, view.land.find(life.rnd, p.x, p.z, 30, 90, (g) => g >= from && g <= to, 200)); // it has walked a while
      story.at = story.plan.findIndex((g) => g.kind === 'mate');
      if (story.at < 0) return;
      story.begin();
      if (!story.mate) return;
      const h = view.land.height(story.mate.x, story.mate.z);
      const [low, high] = SPECIES[animal].zone;
      assert.ok(h >= low && h <= high, `${animal}, seed ${seed}: ground at ${h.toFixed(2)} m, not between ${low} and ${high}`);
    }));
  });
}
