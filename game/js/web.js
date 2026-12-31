// The food web of a place: who eats whom, step by step from the plants up to the top hunters. Everything here follows from the place, SPECIES and the guide.
import { HEROES } from './heroes.js';
import { FLOWERS, SPECIES } from './species.js';
import { dance, DRAGONFLIES, SMALL } from './swarms.js';

/** The steps of the web, from the bottom up: name, and what they have in common. */
export const STEPS = [
  ['Plants', 'They make their own food from sunlight, air and water.'],
  ['Plant eaters', 'They turn plants into food for others.'],
  ['Eaters of small animals', 'They live on plant eaters, on insects and shellfish, or on a mix of plants and animals.'],
  ['Hunters', 'They catch bigger prey, and others hunt them.'],
  ['Top hunters', 'Nobody here hunts them once they are grown.'],
];
const GREEN = /plant|grass|sedge|rush|weed|leaf|leaves|alga|nectar|pollen|seed|fruit|berr|acorn|root|cactus|flower|twig|dead matter/i;
const grown = (id) => id.replace(/_young$/, '');
const sum = (list) => list.reduce((a, b) => a + b, 0);

/** eats and eaten hold ids for each id, step the row of each. young holds the links "hunter>prey" that are only true for the young of the prey. */
export default function foodWeb(place, guide) {
  const rooted = [...new Set(place.plants.map((p) => p.plant ?? p.id))].filter((id) => guide[id]); // plant: the name in the guide, where a place has its own model of it
  const plants = rooted.filter((id) => !guide[id].eats);
  const flies = dance(place) ? Object.keys(SMALL) : [];
  const animals = [...new Set([...Object.keys(place.fauna), ...place.animals, ...place.animals.flatMap((id) => [...(HEROES[id].brings ?? []), ...(HEROES[id].comes?.(place.id) ?? [])]), ...flies, ...rooted.filter((id) => guide[id].eats)])]; // corals grow like plants, but they are animals
  const heard = [...new Set([...place.chorus.day, ...place.chorus.night])].filter((id) => guide[id] && !animals.includes(id));
  const eats = Object.fromEntries(plants.map((id) => [id, []]));
  const young = new Set();
  animals.forEach((id) => {
    const s = SPECIES[id];
    const prey = [...(s?.eats ?? []), ...(DRAGONFLIES.includes(id) ? flies : [])].filter((p) => animals.includes(grown(p)));
    prey.filter((p) => p !== grown(p) && !prey.includes(grown(p))).forEach((p) => young.add(`${id}>${grown(p)}`));
    const sips = s?.over === 'flowers';
    eats[id] = [...new Set([...prey.map(grown), ...plants.filter((p) => guide[p].feeds?.[id] || HEROES[id]?.leaves?.[place.id]?.includes(p) || (sips && FLOWERS.includes(p)))])];
  });
  const eaten = Object.fromEntries([...animals, ...plants].map((id) => [id, animals.filter((a) => eats[a].includes(id))]));
  // An animal stands one step above the average of what it eats. Food that is not in the web counts as a plant or as a small animal, by its words in the guide.
  const high = Object.fromEntries([...animals.map((id) => [id, 1]), ...plants.map((id) => [id, 0])]);
  const food = Object.fromEntries(animals.map((id) => {
    const words = guide[id].eats.split(/,|\.| and /).filter((w) => w.trim()).map((w) => (GREEN.test(w) ? 0 : 1));
    const prey = eats[id].filter((p) => animals.includes(p) && !young.has(`${id}>${p}`));
    return [id, () => (prey.length ? [...prey.map((p) => high[p]), ...(words.includes(0) ? [0] : [])] : words)];
  }));
  for (let i = 0; i < 40; i += 1) animals.forEach((id) => { const f = food[id](); high[id] = 1 + sum(f) / f.length; });
  const hunters = (id) => eaten[id].filter((h) => !young.has(`${h}>${id}`));
  const step = Object.fromEntries([...animals, ...plants].map((id) => {
    const h = high[id];
    if (h < 1) return [id, 0];
    if (h < 1.5) return [id, 1];
    if (h < 2.3) return [id, 2];
    return [id, hunters(id).length ? 3 : 4];
  }));
  return { plants, animals, heard, eats, eaten, young, high, step, hunters };
}

/** How hard life is for an animal you can play here: 1 to 3, and why. */
export function hardship(id, place, web) {
  const hunters = web.hunters(id).filter((h) => place.fauna[h] || HEROES[id].comes?.(place.id).includes(h));
  const prey = web.eats[id].filter((p) => place.fauna[p]);
  const many = (list) => sum(list.map((a) => place.fauna[a] ?? 1));
  const rare = Boolean(prey.length) && many(prey) < 10 && !web.eats[id].some((p) => SMALL[p]); // flies come in hundreds
  const level = Math.min(3, 1 + (hunters.length ? 1 : 0) + (many(hunters) > 6 ? 1 : 0) + (rare ? 1 : 0));
  const n = hunters.length;
  return { level, word: ['Easy', 'Medium', 'Hard'][level - 1], why: `${n ? `${n} kind${n > 1 ? 's' : ''} of animal${n > 1 ? 's' : ''} hunt${n > 1 ? '' : 's'} it here` : HEROES[id]?.rival ? 'Only a bigger one of its own kind attacks it' : 'Nobody here hunts it'}${rare ? ', and prey is rare' : ''}.` };
}
