// The screens round the game: the food web, the map with its names, the tasks for a class and the report of a day. All of it has to follow from the lists of places and animals.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { arrange, toMap } from '../game/js/chart.js';
import { HEROES } from '../game/js/heroes.js';
import { PLACES } from '../game/js/places.js';
import { dayText, SIGNS, tasks } from '../game/js/school.js';
import { SPECIES } from '../game/js/species.js';
import foodWeb, { hardship } from '../game/js/web.js';

const read = (file) => readFileSync(new URL(`../game/${file}`, import.meta.url), 'utf8');
const guide = JSON.parse(read('data/guide.json'));
const places = Object.values(PLACES);

test('the food web of every place has plants at the foot and unhunted hunters at the top', () => {
  places.forEach((place) => {
    const web = foodWeb(place, guide);
    assert.ok(web.plants.length > 1, `${place.id} has only ${web.plants.length} plants in the guide`);
    web.plants.forEach((id) => assert.equal(web.step[id], 0, id));
    web.animals.forEach((id) => {
      assert.ok(guide[id], `${id} is not in the guide`);
      assert.ok(web.step[id] >= 1 && web.high[id] < 7, `${id} stands at ${web.high[id]}`);
      if (web.step[id] === 4) assert.deepEqual(web.hunters(id), [], `${id} is a top hunter, but somebody hunts it`);
      web.eats[id].forEach((prey) => assert.ok(web.eaten[prey].includes(id), `${id} eats ${prey}, but ${prey} does not know`));
    });
    Object.keys(place.fauna).forEach((id) => [...SPECIES[id].eats].filter((p) => place.fauna[p]).forEach((p) => assert.ok(web.eats[id].includes(p), `${id} eats ${p} in the game, but not in the guide`)));
  });
});

test('everything in the guide has a name, a group, a size, a text and a picture', () => {
  Object.entries(guide).forEach(([id, a]) => {
    ['name', 'sci', 'group', 'size', 'about'].forEach((field) => assert.ok(a[field], `${id} has no ${field}`));
    assert.ok(existsSync(new URL(`../game/data/pictures/${id}.webp`, import.meta.url)), `${id} has no picture`);
  });
});

test('an animal nobody hunts has an easy life, and more hunters never make it easier', () => {
  const web = (hunters, prey) => ({ hunters: () => hunters, eats: { me: prey } });
  const place = { fauna: { hawk: 2, fox: 9, bug: 50, rare: 3 } };
  assert.equal(hardship('me', place, web([], ['bug'])).word, 'Easy');
  assert.equal(hardship('me', place, web(['hawk'], ['bug'])).word, 'Medium');
  assert.equal(hardship('me', place, web(['hawk', 'fox'], ['bug'])).word, 'Hard');
  assert.equal(hardship('me', place, web(['hawk'], ['rare'])).why, '1 kind of animal hunts it here, and prey is rare.');
});

test('names on the map never touch or cover a dot, stay on the chart and leave room for a finger', () => {
  // the places, four of them close together in the south, two next door to each other in the north
  const spots = [[25.386, -80.6], [29.607, -82.3], [28.7, -80.67], [25.108, -80.306], [29.216, -82.053], [26.375, -81.608], [27.17, -81.359], [25.807, -81.389], [30.115, -85.024], [29.643, -82.362]].map(([lat, lon]) => toMap(lon, lat));
  [[332, 0], [362, 0], [740, 0], [488, 300], [600, 330], [560, 700], [680, 800], [1000, 840], [1010, 970]].forEach(([wide, tall]) => {
    const [w, h] = [Math.min(185, wide / 2), 44];
    const { spots: at, high } = arrange(spots, wide, tall, w, h);
    const boxes = at.map((s) => [s.east ? s.nx : s.nx - w, s.ny - h / 2]);
    boxes.forEach(([x, y], i) => {
      assert.ok(x >= 0 && x + w <= wide && y >= 0 && y + h <= high, `name ${i} leaves a chart of ${wide} by ${tall}: ${x}, ${y} of ${high}`);
      boxes.slice(i + 1).forEach(([a, b]) => assert.ok(Math.abs(a - x) >= w || Math.abs(b - y) >= h, `two names touch on ${wide} by ${tall}`));
      at.forEach((s, k) => assert.ok(s.x < x || s.x > x + w || s.y < y || s.y > y + h, `name ${i} covers dot ${k} on ${wide} by ${tall}`));
      assert.ok(at[i].x > 0 && at[i].x < wide && at[i].y > 0 && at[i].y < high, `dot ${i} leaves the chart`);
    });
    if (tall) assert.equal(high, tall, `the chart of ${wide} by ${tall} grew`);
  });
});

test('every place has three tasks, and every animal a few words about its life', () => {
  places.forEach((place) => {
    const list = tasks(place, guide);
    assert.equal(list.length, 3);
    list.flat().forEach((text) => assert.doesNotMatch(text, /undefined|null|NaN/, place.id));
    place.animals.forEach((id) => assert.ok(HEROES[id].lives?.endsWith('.'), `${id} has no lives`));
  });
});

test('the report of a day counts and names everything', () => {
  const [place] = places;
  const [animal] = place.animals;
  const text = dayText({ place: place.id, animal, day: 2, ate: { [animal]: 2 }, hunted: {}, people: { bag: 1 }, hearts: 0, end: 'hunger' }, guide);
  [`Animal: ${guide[animal].name}`, `Place: ${place.name}`, 'Meals: 2', 'Times hunted: 0', 'End: Starved', 'Hunted by: none', 'People: Plastic bag × 1'].forEach((line) => assert.ok(text.split('\n').includes(line), `${line} is missing in\n${text}`));
});

test('the screens name no place and no animal of their own', () => {
  // "keys" is also what a keyboard has, and what Object.keys lists: this id counts only in quotes
  const words = [...places.flatMap((p) => [p.id === 'keys' ? "'keys'" : p.id, p.name]), ...Object.keys(HEROES), ...Object.keys(HEROES).map((id) => guide[id].name)];
  ['index.html', 'style.css', 'js/ui.js', 'js/web.js', 'js/chart.js', 'js/book.js', 'js/school.js', 'js/dom.js'].forEach((file) => { const text = read(file).toLowerCase(); words.forEach((word) => assert.ok(!text.includes(word.toLowerCase()), `${file} names ${word}`)); });
});

test('everything people do at a place has a name in the report of the day', () => {
  places.flatMap((p) => p.events ?? []).concat('fireHit', 'roadHit', 'balloon').forEach((id) => assert.ok(SIGNS[id], `no words for ${id}`));
});
