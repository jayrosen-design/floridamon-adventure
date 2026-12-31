// node tools/extras.mjs   Copies facts, voices, pictures and music from Floridamon, fetches the two fonts, and draws the map of Florida.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { toMap } from '../game/js/chart.js';
import { HEROES } from '../game/js/heroes.js';
import { FAUNA, PLACES } from '../game/js/places.js';
import { FLOWERS } from '../game/js/species.js';
import FLIES from './flies.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(process.env.FLORIDAMON ?? path.join(here, '../../floridamon'), 'public');
const to = path.join(here, '../game/data');
['sounds', 'pictures', 'music', 'fonts'].forEach((d) => mkdirSync(path.join(to, d), { recursive: true }));

const all = Object.fromEntries([...['animals', 'flora'].map((f) => path.join(from, `data/${f}.json`)), path.join(here, 'own.json')].flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))).map((a) => [a.id, a])); // own.json: kinds that Floridamon does not have, with their pictures in sculpt/out
Object.assign(all, FLIES);
const MORE = JSON.parse(readFileSync(path.join(here, 'voices.json'), 'utf8')); // further calls of an animal, recorded like its first one: sculpt/out/<id>.mp3
const HEARD = Object.values(PLACES).flatMap(({ chorus: { day, night } }) => [...day, ...night]); // some are heard but not seen
const FOUND = ['american_bird_grasshopper', 'burmese_python']; // the jay you play eats one, the other hunts the rabbit you play, and neither is part of a place's list of animals
const ids = [...new Set([...Object.values(FAUNA).flatMap((f) => Object.keys(f)), ...Object.values(PLACES).flatMap((p) => [...p.animals, ...p.animals.flatMap((id) => HEROES[id].brings ?? []), p.lesson[2]].filter(Boolean)), ...HEARD, ...FLOWERS, ...FOUND, ...Object.keys(FLIES), ...Object.values(HEROES).flatMap((h) => h.meets ?? [])])].sort();
const grown = Object.values(PLACES).flatMap((p) => p.plants.map((q) => q.plant ?? q.id)); // trees and grasses, at the foot of the food web. Those that Floridamon does not know have no entry.
ids.push(...new Set(grown.filter((id) => all[id] && !ids.includes(id))));
ids.sort();
const FOOD = /^(Eats|Feeds|Feasts|Grazes|Drinks|Browses|Nibbles|Chews|Takes both nectar|Bites off|Buries the acorns|Looks for its acorns)|(caterpillars|mostly|to|beds and) (eat|feeds?) (on )?(the|its)|get the seeds/; // sentences in Floridamon that tell of a meal, not of a nest or a hiding place
const guide = {};
let bytes = 0;
await Promise.all(ids.map(async (id) => {
  const a = all[id];
  if (!a) throw new Error(`Floridamon has no ${id}`);
  const { name, sci, group, size, eats, about, status, risk, help, source, sourceName, sound } = a;
  // for a plant: who eats it and who needs it, among those that are in the game
  const using = (food) => { const list = a.animals?.filter((b) => ids.includes(b.id) && FOOD.test(b.how) === food) ?? []; return list.length ? Object.fromEntries(list.map((b) => [b.id, b.how])) : undefined; };
  const voice = path.join(from, 'sounds', `${id}.mp3`);
  const heard = existsSync(voice);
  guide[id] = { name, sci, group, size, eats, about, status, risk, help, source, sourceName, feeds: using(true), hosts: using(false), ...(heard ? { sound: { what: sound.what, by: sound.by, license: sound.license, source: sound.source, more: MORE[id] } } : {}) };
  if (heard) { copyFileSync(voice, path.join(to, 'sounds', `${id}.mp3`)); bytes += statSync(voice).size; }
  MORE[id]?.forEach((v) => copyFileSync(path.join(here, 'sculpt/out', `${v.id}.mp3`), path.join(to, 'sounds', `${v.id}.mp3`)));
  const picture = [path.join(here, 'sculpt/out', `${id}.webp`), path.join(from, 'pictures', `${id}.webp`)].find(existsSync); // our own first: the Key deer you play has no antlers
  const copy = path.join(to, 'pictures', `${id}.webp`);
  if (!picture) { console.log('no picture', id); return; }
  if (eats || FLOWERS.includes(id)) copyFileSync(picture, copy); else await sharp(picture).resize(300).webp({ quality: 74 }).toFile(copy); // a tree is only shown small
  bytes += statSync(copy).size;
}));
writeFileSync(path.join(to, 'guide.json'), JSON.stringify(Object.fromEntries(ids.map((id) => [id, guide[id]]))));
copyFileSync(path.join(from, 'music/home.mp3'), path.join(to, 'music/home.mp3'));

// the outline of Florida and of what the map shows of its neighbors (US Census Bureau, through us-atlas), as SVG paths. The map is 1000 units wide.
const states = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { scale, translate } = states.transform;
const arcs = states.arcs.map((a) => { let [x, y] = [0, 0]; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const outline = (name) => {
  const state = states.objects.states.geometries.find((g) => g.properties.name === name);
  const rings = (state.type === 'Polygon' ? [state.arcs] : state.arcs).map(([ring]) => ring.flatMap((i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]))); // eslint-disable-line no-bitwise
  return rings.filter((r) => r.some(([, lat]) => lat < 31.4)).map((r) => `M${r.map(([lon, lat]) => toMap(lon, Math.min(lat, 31.4)).map((v) => v.toFixed(1)).join(' ')).filter((v, i, all) => v !== all[i - 1]).join('L')}Z`).join('');
};
const line = outline('Florida');
writeFileSync(path.join(to, 'map.json'), JSON.stringify({ line, other: ['Mississippi', 'Alabama', 'Georgia'].map(outline).join('') }));

await Promise.all([['national-park', 'NationalPark'], ['atkinson-hyperlegible-next', 'Atkinson']].map(async ([font, name]) => {
  const r = await fetch(`https://cdn.jsdelivr.net/npm/@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`);
  if (!r.ok) throw new Error(`${font}: ${r.status}`);
  writeFileSync(path.join(to, 'fonts', `${name}.woff2`), Buffer.from(await r.arrayBuffer()));
}));
console.log(ids.length, 'animals and plants,', Object.values(guide).filter((g) => g.sound).length, 'voices,', Math.round(bytes / 1024), 'KB; map', line.length, 'characters');
