// The climate: does the weather of a place follow what was measured there, and do bodies follow the weather in a way that is fair?
import assert from 'node:assert/strict';
import test from 'node:test';
import Climate, { BODIES, HARM, feels } from '../game/js/climate.js';
import { HEROES } from '../game/js/heroes.js';
import { hides } from '../game/js/moods.js';
import PLACES from '../game/js/places.js';
import { random } from '../game/js/util.js';
import { struggle } from './players/common.js';
import { begin, open } from './stage.mjs';

// Mean low and high of May in degrees Fahrenheit (normals of 1991 to 2020, between two stations where the place lies between them), afternoon humidity in percent, and the mean water temperature in Celsius where there is a gauge.
// Air: NCEI normals, Royal Palm also nps.gov/ever. Humidity: climatecenter.fsu.edu, for the Keys the hourly dew point of Key West (NCEI) in the warmth of Big Pine Key. Water: USGS 255200080405001, 02248380, 255449081221800, 02290928, NDBC MLRF1, Silver River SR-3.
const MEASURED = {
  everglades: { low: 66.5, high: 88.5, damp: 54, water: 28.3 },
  paynes: { low: 62, high: 88, damp: 48 },
  canaveral: { low: 66.5, high: 85.5, damp: 57, water: 26.6 },
  reef: { low: 75.5, high: 85, damp: 66, water: 27.4 },
  spring: { low: 64, high: 89, damp: 49, water: 23.4 },
  cypress: { low: 66, high: 91, damp: 49, water: 27.4 },
  scrub: { low: 66, high: 89, damp: 49 },
  pineland: { low: 64.5, high: 85.5, damp: 57 },
  keys: { low: 76, high: 86.5, damp: 60 },
  mangrove: { low: 69, high: 87.5, damp: 55, water: 28.2 },
  campus: { low: 62.6, high: 87.4, damp: 48 },
  marsh: { low: 66, high: 84, damp: 60, water: 26.6 }, // between the normals of Panacea 1 S and the sensor at Shell Point (NDBC SHPF1); dew point there and at Keaton Beach (KTNF1), water at Apalachicola (APCF1)
};
const views = {};
const view = async (id) => { views[id] ??= await open(id); return views[id]; };

/** Lets the hours pass under a sky that stays the same. */
function pass(w, from, to, weather = {}, look = () => {}) {
  Object.assign(w.weather, { cloud: 0.2, wind: 0.28, rain: 0, wet: 0, mist: 0 }, weather);
  for (let h = from; h < to; h += 0.02) { w.sky.set(h % 24, w.weather.cloud); w.climate.update(0.5, h % 24, w.sky); look(h, w.climate); }
  return w.climate;
}

/** Holds an animal at one spot and lets its body follow the climate. Returns how long it took until it was hurt. */
function hold(w, spot, seconds, more = {}) {
  const { p, land, climate } = w;
  const h = land.height(spot.x, spot.z);
  Object.assign(p, { ...spot, h, y: h, still: 0, v: 0, run: 0, air: false, perch: null, grace: 0, hearts: 3, ...more });
  for (let t = 0; t < seconds; t += 0.1) { climate.body(p, 0.1); if (p.hearts < 3) return t; }
  return Infinity;
}

const spot = (w, fits) => { const at = w.land.find(random(3), w.p.x, w.p.z, 0, 230, (h, x, z) => fits(h, w.climate.at(x, h, z, w.p.hero.look)), 4000); assert.ok(at, 'no such spot'); return { x: at.x, z: at.z }; };
const sunny = (w) => spot(w, (h, at) => h > 0.05 && at.shade < 0.1);
const shady = (w) => spot(w, (h, at) => h > 0.05 && at.shade > 0.7);
const wet = (w) => spot(w, (h, at) => h < -0.4 && h > -1.2 && at.shade < 0.1);

test('the heat index follows the table of the National Weather Service', () => {
  [[90, 65, 103], [90, 40, 91], [100, 50, 118], [86, 90, 105], [80, 40, 80]].forEach(([air, rh, want]) => {
    const got = feels((air - 32) / 1.8, rh) * 1.8 + 32;
    assert.ok(Math.abs(got - want) < 1.5, `${air} °F at ${rh} % feels like ${got.toFixed(1)}, the table says ${want}`);
  });
});

test('a usual day is as warm and as damp as measured at each place', async () => {
  for (const [id, m] of Object.entries(MEASURED)) {
    const v = await view(id); // eslint-disable-line no-await-in-loop
    const w = begin(v, Object.keys(v.place.start)[0]);
    let [low, high, damp, sum, n] = [99, -99, 0, 0, 0];
    pass(w, 0, 24, {}, (h, c) => {
      low = Math.min(low, c.air); high = Math.max(high, c.air);
      if (Math.abs(h - 14) < 0.011) damp = c.rh;
      sum += c.water(0); n += 1;
    });
    const f = (c) => c * 1.8 + 32;
    // the end of May is about 1 °F warmer than its mean
    assert.ok(Math.abs(f(low) - m.low - 1) < 1.5, `${id}: low ${f(low).toFixed(1)}, measured ${m.low}`);
    assert.ok(Math.abs(f(high) - m.high - 1) < 1.5, `${id}: high ${f(high).toFixed(1)}, measured ${m.high}`);
    assert.ok(Math.abs(damp - m.damp) < 7, `${id}: humidity ${damp.toFixed(0)} %, measured ${m.damp}`);
    if (m.water) assert.ok(Math.abs(sum / n - m.water) < 0.6, `${id}: water ${(sum / n).toFixed(1)}, measured ${m.water}`);
  }
});

test('every place has a climate', () => { assert.deepEqual(Object.keys(MEASURED).sort(), Object.keys(PLACES).sort()); });

test('it is coolest before sunrise, and the marsh runs short of oxygen then', async () => {
  const w = begin(await view('everglades'), 'great_blue_heron');
  let [cold, warm, least] = [null, null, null];
  pass(w, 0, 24, {}, (h, c) => {
    if (!cold || c.air < cold.air) cold = { h, air: c.air };
    if (!warm || c.air > warm.air) warm = { h, air: c.air };
    if (!least || c.oxygen(0) < least.o) least = { h, o: c.oxygen(0) };
  });
  assert.ok(cold.h > 5.5 && cold.h < 7.2, `coolest at ${cold.h.toFixed(1)}`);
  assert.ok(warm.h > 13 && warm.h < 16.5, `warmest at ${warm.h.toFixed(1)}`);
  assert.ok(least.h > 5.5 && least.h < 8 && least.o < 2.3, `least oxygen ${least.o.toFixed(1)} at ${least.h.toFixed(1)}`);
  assert.ok(pass(w, 6, 6.8).gasps && !pass(w, 14, 15).gasps, 'fish gasp at dawn and not at noon');
});

test('the spring stays the same whatever the weather', async () => {
  const w = begin(await view('spring'), 'florida_manatee');
  w.climate.force({ heat: 6, kind: 'hot' });
  pass(w, 0, 24, {}, (h, c) => assert.equal(c.water(0), 23.4));
});

test('a storm cools and moistens the air, and it warms up again after it', async () => {
  const w = begin(await view('everglades'), 'great_blue_heron');
  const before = { ...pass(w, 6, 14.5) };
  const storm = { ...pass(w, 14.5, 15.5, { cloud: 1, rain: 1, wet: 1, wind: 1.05 }) };
  const after = pass(w, 15.5, 17.5, { wet: 0.2 });
  const drop = before.air - storm.air;
  assert.ok(drop > 6 && drop < 11, `the storm took ${drop.toFixed(1)} degrees, 8 to 10 were described`);
  assert.ok(storm.rh > before.rh + 25, `humidity ${before.rh.toFixed(0)} to ${storm.rh.toFixed(0)}`);
  assert.ok(storm.sand < before.sand - 20, 'wet sand is cool');
  assert.ok(after.air > storm.air + 3, `two hours later ${after.air.toFixed(1)}`);
});

test('dry sand burns at noon, shade and rain cool it', async () => {
  const w = begin(await view('canaveral'), 'great_blue_heron');
  const c = pass(w, 6, 12.8);
  assert.ok(c.sand > 50 && c.sand < 60, `sand ${c.sand.toFixed(0)}, measured 54 to 58`);
  assert.ok(c.ground(c.air, 1, 1) < c.air + 5, 'in the shade');
  const noon = c.sand;
  assert.ok(pass(w, 20, 21).sand < noon - 20, 'at night');
});

test('trees, burrows and water have a climate of their own', async () => {
  const w = begin(await view('everglades'), 'great_blue_heron');
  const c = pass(w, 6, 15);
  const [sun, shade] = [sunny(w), shady(w)].map(({ x, z }) => c.at(x, w.land.height(x, z), z));
  assert.ok(shade.air < sun.air - 1.5 && shade.sun < 0.3 * sun.sun, 'trees');
  const { x, z } = sunny(w);
  const below = c.at(x, -5, z);
  assert.ok(below.air < sun.air - 4 && below.rh > 80 && below.sun === 0, 'burrow');
  assert.ok(c.water(0, 2) < c.water(0, 0) - 1.5, 'deep water is cooler by day');
});

test('days differ after the first, and the same seed gives the same day', async () => {
  const w = begin(await view('everglades'), 'great_blue_heron');
  const make = (seed, day) => new Climate(w.place, w.land, w.weather, seed, day).kind;
  const kinds = new Set();
  for (let seed = 1; seed < 40; seed += 1) { assert.equal(make(seed, 1), 'usual'); kinds.add(make(seed, 2)); assert.equal(make(seed, 3), make(seed, 3)); }
  assert.deepEqual([...kinds].sort(), ['breezy', 'dry', 'hot', 'usual']);
});

test('the caretaker can make it hotter, colder and drier', async () => {
  const w = begin(await view('everglades'), 'great_blue_heron');
  const read = () => { const c = pass(w, 6, 14); return { air: c.air, rh: c.rh, water: c.water(0) }; };
  const plain = read();
  w.climate.force({ heat: 5 });
  const hot = read();
  assert.ok(Math.abs(hot.air - plain.air - 5) < 0.5 && hot.water > plain.water + 1, 'hotter');
  w.climate.force({ heat: 0, damp: -8 });
  assert.ok(read().rh < plain.rh - 15, 'drier');
  w.climate.force({ damp: 0, kind: 'breezy' });
  assert.ok(read().air < plain.air - 2, 'a cooler day');
});

test('a body finds its balance: bad in the sun of a hot spell, better in the shade, best in the water', async () => {
  for (const id of ['north_american_river_otter', 'great_blue_heron', 'florida_panther', 'marsh_rabbit', 'florida_black_bear']) {
    const w = begin(await view(PLACES.everglades.animals.includes(id) ? 'everglades' : 'cypress'), id); // eslint-disable-line no-await-in-loop
    w.climate.turn('hot');
    pass(w, 6, 15);
    const { body } = w.p;
    w.p.lose = () => {};
    const end = (at, more) => { Object.assign(body, { hot: 0, wet: 0 }); hold(w, at, 200, more); const first = body.hot; hold(w, at, 30, more); assert.ok(Math.abs(first - body.hot) < 0.03, `${id} settles`); return first; };
    const [sun, shade, water] = [end(sunny(w), { v: 3 }), end(shady(w), { still: 9 }), end(wet(w), { still: 9 })];
    assert.ok(sun > 0.9, `${id} in the sun ${sun.toFixed(2)}`);
    assert.ok(shade < 0.45, `${id} resting in the shade ${shade.toFixed(2)}`);
    assert.ok(water < shade, `${id} in the water ${water.toFixed(2)}`);
  }
});

test('the same heat is worse when the air is damp', async () => {
  const w = begin(await view('everglades'), 'florida_panther');
  const at = (damp) => { w.climate.force({ damp }); pass(w, 6, 15); w.p.body.hot = 0; hold(w, shady(w), 200, { v: 2 }); return w.p.body.hot; };
  const [dry, moist] = [at(-8), at(4)];
  assert.ok(moist > dry + 0.1, `dry ${dry.toFixed(2)}, damp ${moist.toFixed(2)}`);
});

test('nobody dies suddenly: the sign comes long before the harm, even on the hottest day', async () => {
  for (const id of ['american_alligator', 'great_blue_heron', 'pig_frog', 'palamedes_swallowtail', 'north_american_river_otter', 'florida_panther', 'common_green_darner', 'marsh_rabbit', 'florida_black_bear']) {
    const w = begin(await view(PLACES.everglades.animals.includes(id) ? 'everglades' : 'cypress'), id); // eslint-disable-line no-await-in-loop
    w.climate.turn('hot');
    pass(w, 6, 15);
    let sign = null;
    let t = 0;
    const { body } = w.climate;
    w.climate.body = function count(p, dt) { t += dt; body.call(this, p, dt); if (p.body.sign && sign === null) sign = t; };
    const hurt = hold(w, sunny(w), 400, { v: 1 });
    assert.ok(hurt - (sign ?? 0) > 24, `${id}: sign at ${sign?.toFixed(0)} s, hurt at ${hurt.toFixed(0)} s`);
  }
});

test('too hot costs strength and food, and water brings it back', async () => {
  const w = begin(await view('everglades'), 'north_american_river_otter');
  w.climate.turn('hot');
  pass(w, 6, 15);
  const { p } = w;
  hold(w, sunny(w), 90, { v: 1 });
  assert.ok(p.body.sign.kind === 'hot' && p.body.vigor < 0.75, `vigor ${p.body.vigor}`);
  const eaten = () => { p.food = 0.5; p.state = 'free'; p.live(1); return 0.5 - p.food; };
  const hungry = eaten();
  hold(w, wet(w), 40);
  assert.equal(p.body.sign, null);
  assert.ok(p.body.vigor === 1 && eaten() < hungry * 0.75);
});

test('a frog dries out on land by day, not on a damp night, and drinks in the water', async () => {
  const w = begin(await view('everglades'), 'pig_frog');
  pass(w, 6, 17);
  hold(w, sunny(w), 60);
  assert.ok(w.p.body.dry > 0.5, `after a minute ${w.p.body.dry.toFixed(2)}`);
  hold(w, wet(w), 8);
  assert.equal(w.p.body.dry, 0);
  pass(w, 17, 27);
  hold(w, sunny(w), 60);
  assert.ok(w.p.body.dry < 0.15, `at night ${w.p.body.dry.toFixed(2)}`);
});

test('a butterfly is weak in the cool of the morning until it sits in the sun', async () => {
  const w = begin(await view('everglades'), 'palamedes_swallowtail');
  pass(w, 5, 8.4, { cloud: 0.95 });
  hold(w, sunny(w), 20, { still: 5 });
  assert.ok(w.p.body.vigor < 0.9 && w.p.body.sign?.kind === 'cold', `clouds: ${w.p.body.core.toFixed(1)} degrees`);
  assert.equal(hold(w, sunny(w), 90, { still: 5 }), Infinity, 'cold only slows it down');
  pass(w, 8.4, 8.6);
  hold(w, sunny(w), 12, { still: 5 });
  assert.ok(w.p.body.core > 28 && w.p.body.vigor === 1, `sun: ${w.p.body.core.toFixed(1)} degrees`);
});

test('every animal has a tip for whatever can go wrong, and at night it does not speak of the sun', async () => {
  const w = begin(await view('everglades'), 'american_alligator');
  const tip = (id, kind, hour) => { const p = { id, body: { ...w.p.body, hot: 0, cold: 0, dry: 0, sign: null, [kind]: 0.9 }, on() {}, lose() {} }; w.climate.hour = hour; w.climate.tell(p, BODIES[id], 0.1); return p.body.sign.tip; };
  Object.keys(HEROES).forEach((id) => {
    const b = BODIES[id];
    const kinds = ['hot', ...(b.best || b.cold ? ['cold'] : []), ...(b.dries || b.thirst ? ['dry'] : [])];
    kinds.forEach((kind) => [9, 21].forEach((hour) => { const t = tip(id, kind, hour); assert.ok(!t.includes('undefined') && !(hour === 21 && /in the sun/.test(t)), `${id}, ${kind} at ${hour}: ${t}`); }));
  });
});

test('cold water weakens a manatee, and the spring does not', async () => {
  const w = begin(await view('canaveral'), 'florida_manatee');
  w.climate.force({ heat: -20 });
  pass(w, 0, 8);
  hold(w, { x: w.p.x, z: w.p.z }, 200);
  assert.equal(w.p.body.sign?.kind, 'cold');
  const s = begin(await view('spring'), 'florida_manatee');
  s.climate.force({ heat: -20 });
  pass(s, 0, 8);
  hold(s, { x: s.p.x, z: s.p.z }, 200);
  assert.equal(s.p.body.sign, null);
});

test('a visitor in free roam, who has no kind and no body, can read the thermometer', async () => {
  const w = begin(await view('spring'), 'florida_manatee');
  const c = pass(w, 6, 14);
  const ghost = { ghost: true, id: '', s: null, alive: false, x: w.p.x, y: 1, z: w.p.z, h: w.p.h, hero: { back: 2.4 } };
  assert.match(c.words(ghost).join(' '), /^\d+°F.* Humidity \d+%$/);
  assert.match(c.words({ ...ghost, y: -1 }).join(' '), /^Water 74°F Air \d+°F$/);
  c.body(ghost, 0.1); // does nothing, and does not fail
});

test('tortoises stay in the burrow when it is too hot or too cool', async () => {
  const w = begin(await view('scrub'), 'florida_scrub_jay');
  const s = { id: 'gopher_tortoise' };
  assert.ok(hides(pass(w, 5, 6.5), s), 'at dawn');
  assert.ok(!hides(pass(w, 6.5, 10.5), s), 'in the morning');
  w.climate.turn('hot');
  assert.ok(hides(pass(w, 10.5, 14), s), 'in a hot spell');
});

/** What the wild animals do at an hour that stands still, once they have had two minutes to find a place. */
async function watch(kind, hour, ids, look) {
  const v = await view('everglades');
  let [yes, n] = [0, 0];
  for (const seed of [1, 2, 3]) {
    const w = begin(v, 'american_alligator', { seed });
    w.climate.turn(kind);
    pass(w, 5, hour);
    const nobody = { ...w.p, alive: false, seen: 0, id: '', grace: 9 };
    for (let i = 0; i < 180 * 30; i += 1) {
      v.frame += 1;
      w.climate.time += 1 / 30;
      w.life.update(1 / 30, i / 30, hour, nobody);
      if (i > 3600 && i % 30 === 0) w.life.all.forEach((c) => { if (ids.includes(c.s.id)) { n += 1; if (look(c, w)) yes += 1; } });
    }
  }
  assert.ok(n > 60, `${n} seen`);
  return yes / n;
}

test('at noon in a hot spell deer lie in the shade and butterflies sit, on a fresh morning they do not', async () => {
  const shade = (c, w) => w.climate.at(c.x, c.h, c.z).shade > 0.5 && c.v < 0.1;
  const deer = ['white_tailed_deer', 'marsh_rabbit'];
  const [hot, fresh] = [await watch('hot', 14, deer, shade), await watch('breezy', 10, deer, shade)];
  assert.ok(hot > 0.5 && hot > fresh + 0.3, `in the shade ${hot.toFixed(2)} at noon, ${fresh.toFixed(2)} in the morning`);
  const sits = (c) => c.rest > 0;
  const bugs = ['zebra_longwing', 'palamedes_swallowtail'];
  const [cold, warm] = [await watch('breezy', 7.3, bugs, sits), await watch('usual', 11, bugs, sits)];
  assert.ok(cold > warm + 0.3, `sitting ${cold.toFixed(2)} in the cold, ${warm.toFixed(2)} at eleven`);
});

test('a day in a hot spell can be finished by a player who does not care about the heat', async () => {
  for (const [place, animal] of [['everglades', 'great_blue_heron'], ['scrub', 'florida_scrub_jay'], ['spring', 'north_american_river_otter']]) {
    const { default: play } = await import(`./players/${animal}.js`); // eslint-disable-line no-await-in-loop
    let done = 0;
    let top = 0;
    for (const seed of [5, 10, 12, 20]) { // hunters may win some of the days, but never the heat
      if (done) break;
      const w = begin(await view(place), animal, { seed }); // eslint-disable-line no-await-in-loop
      w.climate.turn('hot');
      while (w.time < 700 && w.p.alive && !w.asleep) { w.step(1 / 30, struggle(w) ?? (w.p.state === 'free' && w.story.goal ? play(w) : undefined)); top = Math.max(top, w.p.body.hot); }
      if (w.asleep) done += 1;
      assert.notEqual(w.p.end?.why, HARM.hot, `${animal} lost a heart to the heat`);
    }
    assert.ok(done > 0, `${animal} never got to sleep`);
    assert.ok(top > 0.15, `${animal} felt nothing of the heat: ${top.toFixed(2)}`);
  }
});
