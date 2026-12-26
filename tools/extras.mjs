// node tools/extras.mjs   Copies facts, voices, pictures and music from Floridamon, fetches the two fonts, and draws the map of Florida.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAUNA, PLACES } from '../game/js/places.js';
import { FLOWERS } from '../game/js/species.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.join(process.env.FLORIDAMON ?? path.join(here, '../../floridamon'), 'public');
const to = path.join(here, '../game/data');
['sounds', 'pictures', 'music', 'fonts'].forEach((d) => mkdirSync(path.join(to, d), { recursive: true }));

const all = Object.fromEntries(['animals', 'flora'].flatMap((f) => JSON.parse(readFileSync(path.join(from, `data/${f}.json`), 'utf8'))).map((a) => [a.id, a]));
const HEARD = Object.values(PLACES).flatMap(({ chorus: { day, night } }) => [...day, ...night]); // some are heard but not seen
const FOUND = ['american_bird_grasshopper', 'myrtle_oak']; // eaten by the jay you play, and no part of a place's list of animals
const ids = [...new Set([...Object.values(FAUNA).flatMap((f) => Object.keys(f)), ...Object.values(PLACES).flatMap((p) => [...p.animals, p.lesson[2]].filter(Boolean)), ...HEARD, ...FLOWERS, ...FOUND])].sort();
const guide = {};
let bytes = 0;
ids.forEach((id) => {
  const a = all[id];
  if (!a) throw new Error(`Floridamon has no ${id}`);
  const { name, sci, group, size, eats, about, status, risk, help, source, sourceName, sound } = a;
  const voice = path.join(from, 'sounds', `${id}.mp3`);
  const heard = existsSync(voice);
  guide[id] = { name, sci, group, size, eats, about, status, risk, help, source, sourceName, ...(heard ? { sound: { what: sound.what, by: sound.by, license: sound.license, source: sound.source } } : {}) };
  if (heard) { copyFileSync(voice, path.join(to, 'sounds', `${id}.mp3`)); bytes += statSync(voice).size; }
  const picture = path.join(from, 'pictures', `${id}.webp`);
  if (existsSync(picture)) { copyFileSync(picture, path.join(to, 'pictures', `${id}.webp`)); bytes += statSync(picture).size; } else console.log('no picture', id);
});
writeFileSync(path.join(to, 'guide.json'), JSON.stringify(guide));
copyFileSync(path.join(from, 'music/home.mp3'), path.join(to, 'music/home.mp3'));

// the outline of Florida (US Census Bureau, through us-atlas), as one SVG path 1000 units wide
const states = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { scale, translate } = states.transform;
const arcs = states.arcs.map((a) => { let [x, y] = [0, 0]; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const florida = states.objects.states.geometries.find((g) => g.properties.name === 'Florida');
const rings = (florida.type === 'Polygon' ? [florida.arcs] : florida.arcs).map(([ring]) => ring.flatMap((i) => (i < 0 ? [...arcs[~i]].reverse() : arcs[i]))); // eslint-disable-line no-bitwise
const [west, north, wide] = [-87.75, 31.1, 1000 / 7.95];
const place = (lon, lat) => [(lon - west) * wide, (north - lat) * wide * 1.135];
const line = rings.map((r) => `M${r.map(([x, y]) => place(x, y).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`).join('');
writeFileSync(path.join(to, 'map.json'), JSON.stringify({ size: [1000, place(0, 24.4)[1]].map(Math.round), line, places: Object.fromEntries(Object.values(PLACES).map(({ id, at: [lat, lon] }) => [id, place(lon, lat)])) }));

await Promise.all([['national-park', 'NationalPark'], ['atkinson-hyperlegible-next', 'Atkinson']].map(async ([font, name]) => {
  const r = await fetch(`https://cdn.jsdelivr.net/npm/@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`);
  if (!r.ok) throw new Error(`${font}: ${r.status}`);
  writeFileSync(path.join(to, 'fonts', `${name}.woff2`), Buffer.from(await r.arrayBuffer()));
}));
console.log(ids.length, 'animals and flowers,', Object.values(guide).filter((g) => g.sound).length, 'voices,', Math.round(bytes / 1024), 'KB; map', line.length, 'characters');
