// node tests/days.mjs [place|all] [animal|all] [seeds]   A simple player lives through a whole day as every animal in every place, without a screen. Fails when a day cannot be finished.
// Add --log to read what happened, --day=3 for a later day.
import PLACES from '../game/js/places.js';
import { cool, struggle } from './players/common.js';
import { begin, open } from './stage.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}`));
const [where = 'all', who = 'all', seeds = '1'] = args;
const LONG = 700; // seconds after which a day counts as not finished

async function live(view, animal, options) {
  const { default: play } = await import(`./players/${animal}.js`);
  const w = begin(view, animal, options);
  const { p } = w;
  for (w.n = 0; w.time < LONG && p.alive && !w.asleep; w.n += 1) {
    const free = ['free', 'shell', 'back'].includes(p.state) && w.story.goal; // in its shell, or on its back, a tortoise still has a choice
    w.step(1 / 30, struggle(w) ?? (free ? cool(w) ?? play(w) : undefined));
    if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`${animal} got lost in ${view.place.id}`);
  }
  return w;
}

let bad = 0;
for (const id of where === 'all' ? Object.keys(PLACES) : [where]) {
  const view = await open(id); // eslint-disable-line no-await-in-loop
  for (const animal of PLACES[id].animals.filter((a) => who === 'all' || a === who)) {
    for (let seed = 1; seed <= Number(seeds); seed += 1) {
      const t = performance.now();
      const w = await live(view, animal, { seed: seed * 5, day: Number(flag('day')?.split('=')[1] ?? 1) }); // eslint-disable-line no-await-in-loop
      const { p, story, life } = w;
      const ok = w.asleep;
      if (!ok) bad += 1;
      console.log(ok ? 'done ' : 'FAIL ', id.padEnd(11), animal.padEnd(28), `${w.time.toFixed(0)} s`.padStart(6), `hearts ${p.hearts}`, `food ${p.food.toFixed(2)}`, `ate ${Object.entries(story.eaten).map(([k, n]) => `${n} ${k}`).join(', ') || 'nothing'};`, `${life.stats.eaten} eaten by others${ok ? '' : `; stuck at ${story.goal?.kind} ${story.goal?.have}/${story.goal?.need}, ${p.alive ? 'alive' : `died: ${p.end.why} ${p.end.by?.s.id ?? ''}`}`}`, `${((performance.now() - t) / w.n).toFixed(2)} ms a step`);
      if (flag('log')) console.log(w.log.join('\n'));
    }
  }
}
process.exitCode = bad ? 1 : 0;
