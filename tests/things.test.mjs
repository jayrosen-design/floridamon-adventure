// What a caretaker can put into the world: every thing in every place, honest effects, and animals that are never forced.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import PLACES from '../game/js/places.js';
import { SPECIES } from '../game/js/species.js';
import Things from '../game/js/things.js';
import { CATALOGUE } from '../game/js/things/catalogue.js';
import { NEAR } from '../game/js/things/react.js';
import { unknown } from '../game/js/things/who.js';
import { begin, open } from './stage.mjs';

const DT = 1 / 30;
const away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const opened = {};
/** A day in a place with things. Every place is read once. */
async function day(id, seed = 3, hour = 10) {
  opened[id] ??= await open(id);
  const view = opened[id];
  const w = begin(view, view.place.animals[0], { seed });
  Object.assign(w, { hour, clock: hour, heard: [], things: new Things(view, view.place, seed) });
  w.things.on = (what, d) => { if (d.say) w.heard.push({ what, id: d.animal?.s.id, thing: d.thing?.id, say: d.say, at: w.time }); };
  Object.assign(w.p, { lose() {}, hurt() {}, grace: 1e9 });
  Object.defineProperty(w.p, 'seen', { get: () => -1, set() {} }); // nobody plays here: the visitor cannot be seen, and nothing pushes it
  const at = { x: w.p.x, z: w.p.z };
  w.run = (s, each) => { for (let i = 0; i < s * 30; i += 1) { w.p.food = 1; w.step(DT); Object.assign(w.p, at); w.hour = w.clock; w.things.update(DT, w.time, w.hour, w.life); if (each?.() === true) return true; } return false; };
  w.told = (what) => w.heard.filter((h) => h.what === what);
  w.place = (thing, x, z, r = 60, low = -99) => { for (let i = 0; i < 4000; i += 1) { const [px, pz] = [x + Math.sin(i * 2.4) * r * Math.sqrt(i / 4000), z + Math.cos(i * 2.4) * r * Math.sqrt(i / 4000)]; const t = w.land.height(px, pz) > low && w.things.put(thing, px, pz, i); if (t) return t; } return null; };
  /** An animal of a kind that stands somewhere with nothing on its mind. */
  w.bring = (kind, x, z, more = {}) => w.life.add(SPECIES[kind], x, z, { food: 0.9, state: 'idle', t: 0, ...more });
  /** Nobody else is around. */
  w.alone = () => { w.life.all.length = 0; w.life.stock = () => {}; w.life.crowd.near = () => null; };
  w.sure = () => { w.things.rnd.chance = () => true; }; // whoever may do something does it
  w.run(0.1);
  return w;
}
const marks = (land) => JSON.stringify([land.solids, land.chunks.map((c) => c.map((p) => [p.kind, p.s]))]);

test('the list is honest: enough things, plain sentences, sources, real animals', () => {
  assert.ok(CATALOGUE.length >= 28, `${CATALOGUE.length} things`);
  assert.equal(new Set(CATALOGUE.map((c) => c.id)).size, CATALOGUE.length);
  CATALOGUE.forEach(({ id, about, does, sources, food }) => {
    assert.ok(about.length > 15 && does.length > 15 && about.length < 130 && does.length < 130, id);
    assert.ok(sources.length && sources.every((s) => /^https:\/\//.test(s)), id);
    Object.keys(food ?? {}).forEach((a) => assert.ok(SPECIES[a], `${id}: ${a}`));
  });
  assert.deepEqual(unknown(), []);
  Object.values(PLACES).forEach((p) => { const groups = new Set(Things.list(p).map((t) => t.group)); ['plants', 'food', 'helps', 'strange'].forEach((g) => assert.ok(groups.has(g), `${p.id} has ${g}`)); });
});

Object.keys(PLACES).forEach((id) => test(`${id}: every thing can be put down, drawn and taken away, and leaves nothing behind`, async () => {
  const w = await day(id, 5, 12);
  const { things, land } = w;
  const shown = () => things.group.children.filter((m) => m.visible).length + things.casters.children.filter((m) => m.visible).length;
  assert.equal(shown(), 0, 'nothing is drawn without things');
  const before = marks(land);
  Things.list(PLACES[id]).forEach(({ id: thing }) => {
    if (thing === 'nest_cage') assert.ok(w.place('turtle_nest', 55, 0));
    const boat = CATALOGUE.find((c) => c.id === thing).boat;
    const t = thing === 'nest_cage' ? things.put(thing, things.all[0].x + 0.5, things.all[0].z, 1) : w.place(thing, id === 'canaveral' && boat ? 190 : w.p.x, w.p.z, 200);
    assert.ok(t, `${thing} finds room`);
    w.run(0.2);
    things.group.children.filter((m) => m.visible && m.geometry.attributes.position).forEach((m) => Object.entries(m.geometry.attributes).forEach(([name, { array }]) => { for (let i = 0; i < array.length; i += 7) assert.ok(Number.isFinite(array[i]), `${thing}: ${name}`); }));
    [...things.all].forEach((o) => { assert.ok([o.x, o.y, o.z, o.yaw].every(Number.isFinite), thing); things.take(o); });
    w.run(0.1);
  });
  w.life.all.forEach((c) => assert.ok(Number.isFinite(c.x + c.y + c.z + c.yaw), c.s.id));
  things.close();
  assert.equal(marks(land), before, 'the land is as it was');
  w.things.update(DT, w.time, w.hour, w.life);
  assert.equal(shown(), 0, 'nothing is drawn afterwards');
}));

test('a strange thing changes nothing for animals that are not beside it', async () => {
  let [met, same] = [0, 0];
  for (const [id, seed] of [['paynes', 11], ['spring', 11], ['everglades', 4], ['spring', 7], ['paynes', 5], ['cypress', 4], ['mangrove', 5]]) { // eslint-disable-line no-restricted-syntax
    const plain = await day(id, seed); // eslint-disable-line no-await-in-loop
    const first = [];
    plain.run(70, () => { first.push(plain.life.all.map((c) => [c.x, c.y, c.z])); });
    const w = await day(id, seed); // eslint-disable-line no-await-in-loop
    const { things, life } = w;
    const spots = life.all.filter((c) => !c.air).slice(0, 60).filter((_, i) => i % 6 === 0);
    ['cone', 'tire', 'gnome', 'cooler', 'flamingo', 'barrel', 'mirror', 'lawn_chair'].forEach((t, i) => w.place(t, spots[i % spots.length].x, spots[i % spots.length].z, 40));
    assert.ok(things.all.length >= 6);
    const beside = (c) => things.all.some((t) => away(t, c) <= NEAR);
    let k = 0;
    w.run(70, () => {
      const other = life.all.filter((c, i) => !first[k][i] || c.x !== first[k][i][0] || c.z !== first[k][i][2]);
      // all animals share one row of dice: from the first visit on the two days are different days, so the look ends there
      const visit = [...things.react.busy.keys()];
      visit.forEach((c) => assert.ok(beside(c), `${id}: a ${c.s.id} was called from afar`));
      if (!visit.length) other.forEach((c) => assert.ok(beside(c), `${id}: a ${c.s.id} went another way far from everything, step ${k}`));
      met += visit.length;
      k += 1;
      return other.length > 0 || visit.length > 0;
    });
    same += k;
    things.close();
  }
  assert.ok(same > 3000, `the days were the same for ${same} steps in all`);
  assert.ok(met > 0, 'at least one animal did stop at a thing');
});

test('a raccoon that comes past a cone sometimes sniffs at it, and always goes on', async () => {
  const w = await day('spring', 3, 18);
  w.alone();
  const cone = w.place('cone', w.p.x, w.p.z, 80);
  let looked = 0;
  for (let i = 0; i < 24; i += 1) {
    const c = w.bring('raccoon', cone.x + 2.2, cone.z, { t: 3 });
    const n = w.heard.length;
    w.run(25);
    if (w.heard.slice(n).some((h) => h.what === 'sniff')) looked += 1;
    assert.ok(!w.things.react.busy.has(c), 'it is free again');
    w.life.all.length = 0;
  }
  w.things.close();
  assert.ok(looked >= 4 && looked <= 21, `${looked} of 24 sniffed at the cone`);
});

test('herons hardly look up, and nobody comes from afar', async () => {
  const w = await day('spring', 3, 18); // both are awake
  w.alone(); w.sure();
  const cone = w.place('cone', w.p.x, w.p.z, 80);
  w.bring('great_blue_heron', cone.x + 1.5, cone.z, { t: 5 });
  const far = w.bring('raccoon', cone.x + 7, cone.z, { t: 99 });
  w.run(20, () => { assert.notEqual(far.state, 'sleep'); });
  assert.equal(w.heard.length, 0);
  assert.ok(away(far, cone) > 5);
  w.things.close();
});

test('a crane fights the mirror, a deer walks round a cone, an alligator lies beside a barrel', async () => {
  const w = await day('paynes');
  w.alone(); w.sure();
  const show = (thing, kind, what, hour = 10) => {
    w.clock = hour;
    const t = w.place(thing, w.p.x, w.p.z, 120);
    const c = w.bring(kind, t.x + 1.8, t.z);
    w.run(45, () => w.told(what).length > 0);
    assert.ok(w.told(what).length, `${kind} and ${thing}: ${JSON.stringify(w.heard)}`);
    w.life.all.splice(w.life.all.indexOf(c), 1);
    w.things.take(t);
  };
  show('mirror', 'sandhill_crane', 'fight');
  show('cone', 'white_tailed_deer', 'look');
  show('barrel', 'american_alligator', 'rest');
  show('cooler', 'raccoon', 'eat', 22);
  w.things.close();
});

test('food is found by those who smell it, and a fed alligator is lost', async () => {
  const w = await day('paynes');
  w.alone(); w.sure();
  const c = w.bring('american_alligator', w.p.x, w.p.z);
  for (let i = 0; i < 2; i += 1) { const t = w.place('gator_food', c.x, c.z, 25); assert.ok(t); c.food = 0.3; w.run(80, () => w.told('fed').length > i); assert.equal(w.told('fed').length, i + 1, 'it comes and eats'); w.things.take(t); }
  w.run(25);
  assert.equal(w.told('gone').length, 1);
  assert.ok(!w.life.all.includes(c), 'it had to be taken away');
  assert.equal(w.things.tally.hurt.american_alligator, 1);
  w.things.close();
});

test('boats stay on deep water, and slow down at a sign', async () => {
  const w = await day('spring', 4);
  const { land } = w;
  const boat = w.place('pontoon', w.p.x, w.p.z, 120);
  const skiff = w.place('skiff', w.p.x, w.p.z, 120);
  let fast = 0;
  let far = 0;
  const from = { x: skiff.x, z: skiff.z };
  w.run(60, () => { [boat, skiff].forEach((t) => assert.ok(land.height(t.x, t.z) < -t.k.deep * 0.7, `${t.id} on ${land.height(t.x, t.z)}`)); fast = Math.max(fast, skiff.v); far = Math.max(far, away(skiff, from)); });
  assert.ok(fast > 2 && far > 12, `the skiff goes ${fast.toFixed(1)} m/s and ${far.toFixed(0)} m far`);
  assert.ok(w.place('slow_sign', skiff.x, skiff.z, 25));
  w.run(6);
  let slow = 0;
  w.run(20, () => { if (w.things.all.some((s) => s.id === 'slow_sign' && away(s, skiff) < 55)) slow = Math.max(slow, skiff.v); });
  assert.ok(slow < 1.5, `${slow.toFixed(1)} m/s beside the sign`);
  assert.ok(w.told('slow').length > 0);
  w.things.close();
});

test('a fast boat hits a manatee, a slow one leaves it time to move away', async () => {
  const hits = async (sign) => {
    const w = await day('spring', 4);
    w.alone();
    const boat = w.place('skiff', w.p.x, w.p.z, 120);
    if (sign) assert.ok(w.place('slow_sign', boat.x, boat.z, 30));
    let n = 0;
    for (let i = 0; i < 12; i += 1) {
      w.run(20, () => boat.v > (sign ? 1 : 3));
      const c = w.bring('florida_manatee', boat.x + Math.sin(boat.yaw) * 7, boat.z + Math.cos(boat.yaw) * 7, { y: -0.4 });
      w.run(8);
      n += c.struck ? 1 : 0;
      w.life.all.length = 0;
    }
    w.things.close();
    return n;
  };
  const [fast, slow] = [await hits(false), await hits(true)];
  assert.ok(fast >= 3, `${fast} of 12 hit without a sign`);
  assert.equal(slow, 0, 'none hit beside the sign');
});

test('a white light leads hatchlings the wrong way, until it is taken away', async () => {
  const w = await day('canaveral', 3, 22);
  w.alone();
  const { things } = w;
  const nest = w.place('turtle_nest', 56, 10, 8);
  nest.t = 70;
  const lamp = w.place('white_light', nest.x - 14, nest.z, 6);
  w.run(60);
  const { young } = things.nests;
  assert.equal(young.length, 24);
  const wrong = young.filter((c) => c.x < nest.x - 4).length;
  assert.ok(wrong > 18, `${wrong} of 24 crawled inland`);
  assert.equal(w.told('astray').length, 1);
  things.take(lamp);
  w.run(320, () => w.told('saved').some((h) => /reached the sea/.test(h.say)));
  assert.equal(things.tally.young.loggerhead_sea_turtle, 24);
  things.close();
});

test('a raccoon digs up a nest, but not through a cage', async () => {
  for (const cage of [false, true]) { // eslint-disable-line no-restricted-syntax
    const w = await day('canaveral', 3, 22); // eslint-disable-line no-await-in-loop
    w.alone(); w.sure();
    const nest = w.place('turtle_nest', 56, 10, 8);
    if (cage) assert.ok(w.things.put('nest_cage', nest.x + 0.4, nest.z));
    nest.t = 20;
    w.bring('raccoon', nest.x - 5, nest.z);
    w.run(35);
    assert.equal(Boolean(nest.dug), !cage);
    assert.equal(w.told(cage ? 'saved' : 'dig').length, 1);
    w.things.close();
  }
});

test('old line holds a bird until it is taken away', async () => {
  const w = await day('everglades');
  w.alone(); w.sure();
  const line = w.place('fishing_line', w.p.x, w.p.z, 80, -0.3); // where an ibis can wade
  const c = w.bring('white_ibis', line.x + 1.5, line.z);
  w.run(20, () => w.told('caught').length > 0);
  assert.equal(w.things.tally.caught.white_ibis, 1);
  w.run(20);
  assert.ok(away(c, line) < 1, 'it cannot leave');
  w.things.take(line);
  w.run(8);
  assert.equal(w.things.tally.helped.white_ibis, 1);
  assert.ok(away(c, line) > 2, 'it is free');
  w.things.close();
});

test('a visitor comes first: who is led leaves the thing, who is protected looks but comes to no harm', async () => {
  const w = await day('everglades', 3, 18);
  w.alone(); w.sure();
  const { react } = w.things;
  const cone = w.place('cone', w.p.x, w.p.z, 80, 0.05);
  const c = w.bring('raccoon', cone.x + 1.8, cone.z);
  assert.ok(w.run(5, () => react.busy.has(c)), 'it has seen the cone');
  c.drive = () => {};
  w.run(0.1);
  assert.ok(!react.busy.has(c), 'the visitor leads it now');
  c.known.clear();
  w.run(5);
  assert.ok(!react.busy.has(c), 'and it stays with the visitor');
  Object.assign(c, { drive: null, keep: true, safe: true, x: cone.x + 1.8, z: cone.z, state: 'idle', t: 0 });
  c.known.clear();
  assert.ok(w.run(5, () => react.busy.has(c)), 'a protected one is still curious');
  w.life.all.splice(w.life.all.indexOf(c), 1); // the visitor is this animal now
  w.run(0.1);
  assert.ok(!react.busy.has(c), 'nothing goes on with an animal that is not there');
  w.clock = 10;
  const line = w.place('fishing_line', w.p.x, w.p.z, 80, -0.3);
  const bird = w.bring('white_ibis', line.x + 1.5, line.z, { keep: true, safe: true });
  w.run(20);
  assert.equal(bird.snag, undefined);
  assert.equal(w.told('caught').length, 0);
  w.things.close();
});

test('a rabbit that runs from a hunter hides in the brush', async () => {
  const w = await day('spring');
  w.alone();
  const pile = w.place('brush_pile', w.p.x, w.p.z, 80);
  const rabbit = w.bring('marsh_rabbit', pile.x + 5, pile.z);
  const hunter = w.bring('american_alligator', pile.x + 8, pile.z, { state: 'hunt', prey: rabbit, t: 12, aims: 0, food: 0.2 });
  w.life.flee(rabbit, hunter);
  w.run(8, () => rabbit.tucked);
  assert.ok(rabbit.tucked && rabbit.alive);
  assert.equal(hunter.prey, null);
  assert.equal(w.things.tally.helped.marsh_rabbit, 1);
  w.run(20);
  assert.ok(!rabbit.tucked && !rabbit.air, 'it comes out again');
  w.things.close();
});

test('plants grow to full size; an unwelcome one shades the others until it is pulled out', async () => {
  const w = await day('paynes');
  const { things, land } = w;
  const before = marks(land);
  const flower = w.place('tickseed', w.p.x, w.p.z, 200);
  const small = flower.plants[0].p.s;
  const blooms = () => w.life.blooms(flower.x, flower.z, 1.5).length;
  assert.ok(blooms() > 0, 'butterflies can find it');
  let weed = null;
  for (let i = 0; i < 60 && !weed?.shade.length; i += 1) { if (weed) things.take(weed); weed = w.place('air_potato', w.p.x + i * 4, w.p.z, 30); }
  const sizes = () => weed.shade.reduce((n, q) => n + q.p.s / q.s, 0) / weed.shade.length;
  w.run(62);
  assert.ok(flower.plants[0].p.s > small * 4);
  assert.equal(things.tally.grown.tickseed, 1);
  assert.ok(sizes() < 0.4, 'the plants below are nearly gone');
  things.take(weed);
  assert.ok(things.tally.freed > 0);
  w.run(32);
  assert.ok(sizes() > 0.99);
  things.close();
  assert.equal(marks(land), before);
});

test('a planned burn needs dry ground and daylight, drives animals aside and leaves fresh green', async () => {
  const w = await day('pineland', 3, 12);
  const { things } = w;
  assert.match(String(things.fits('burn', w.p.x, w.p.z)), /ground|here|water|true|path|tree/i);
  const t = w.place('burn', w.p.x, w.p.z, 150);
  assert.ok(t, 'a dry spot');
  w.run(60);
  assert.ok(things.helps.fire.cells.length > 250);
  const c = w.bring('gray_fox', things.helps.fire.cells.find((q) => q.t > things.helps.fire.now + 3).x, things.helps.fire.cells.find((q) => q.t > things.helps.fire.now + 3).z);
  w.run(2, () => c.state === 'flee');
  assert.equal(c.state, 'flee');
  w.run(70);
  assert.equal(things.tally.grown.burn, 1);
  assert.ok(t.fresh.length > 5);
  things.close();
  const night = await day('pineland', 3, 22);
  assert.equal(night.things.fits('burn', t.x, t.z), 'A crew burns only by day.');
});

test('homes get used after a while: nest box, osprey platform, bat house', async () => {
  const w = await day('spring', 3, 10);
  w.alone();
  const box = w.place('nest_box', w.p.x, w.p.z, 60);
  const mast = w.place('osprey_platform', w.p.x, w.p.z, 60);
  const bats = w.place('bat_house', w.p.x, w.p.z, 60);
  const pond = w.land.find(w.things.rnd, box.x, box.z, 3, 12, (h) => h > -1 && h < 0, 200);
  w.bring('wood_duck', pond.x, pond.z);
  const osprey = w.bring('osprey', mast.x, mast.z);
  w.run(25);
  assert.equal(w.told('nest').length, 0, 'not at once');
  w.run(150);
  assert.equal(w.things.tally.nests.wood_duck, 1);
  assert.equal(w.things.tally.nests.osprey, 1);
  assert.ok(w.run(80, () => !osprey.air), 'the osprey sits on its nest');
  assert.ok(!bats.used, 'bats come at dusk');
  w.things.close();
});

test('the helper picks up what does not belong here', async () => {
  const w = await day('spring');
  const cone = w.place('cone', w.p.x, w.p.z, 80);
  const tree = w.place('tickseed', cone.x, cone.z, 80);
  assert.ok(w.place('cleanup', cone.x, cone.z, 12));
  w.run(70);
  assert.deepEqual(w.things.all.map((t) => t.id), [tree.id]);
  w.things.close();
});

test('saving and loading brings everything back', async () => {
  const w = await day('canaveral');
  const { things } = w;
  ['cone', 'sea_oats', 'brazilian_pepper', 'crab_trap', 'fishing_line', 'beach_ball', 'camera'].forEach((id) => assert.ok(w.place(id, w.p.x, w.p.z, 250), id));
  assert.ok(w.place('sailboat', 190, 0));
  w.run(20);
  const saved = JSON.parse(JSON.stringify(things.state()));
  const again = new Things(w.view, w.view.place, 9);
  things.close();
  again.restore(saved);
  assert.deepEqual(JSON.parse(JSON.stringify(again.state())), saved);
  assert.deepEqual(again.all.map((t) => [t.id, t.x, t.z]), saved.things.map((t) => [t.id, t.x, t.z]));
  again.update(DT, w.time, w.hour, w.life);
  assert.equal(again.at(saved.things[0].x, saved.things[0].z, 0.5).id, 'cone');
  again.close();
});
