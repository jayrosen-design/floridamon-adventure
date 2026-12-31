// What only the gopher tortoise can do: live in its burrow, let guests in, dig, lay eggs, sit out heat and fire down there, and close its shell.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Burrow, burrows, LONG } from '../game/js/heroes/tortoise_burrow.js';
import { GUESTS, LODGERS, TOLD } from '../game/js/heroes/tortoise_guests.js';
import { U } from '../game/js/light.js';
import PLACES from '../game/js/places.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const views = Object.fromEntries(await Promise.all(['scrub', 'pineland', 'canaveral'].map(async (id) => [id, await open(id)])));
const wait = (w, seconds, stick) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof stick === 'function' ? stick() : stick); };
const along = (w, s) => { const at = w.p.home.at(s); return w.to(at.x, at.z); };
/** A tortoise on its own. */
function tortoise(place = 'scrub', options = {}) {
  const w = begin(views[place], 'gopher_tortoise', options);
  w.life.all = [];
  w.life.stock = () => {};
  w.life.hunt.wait = 1e9;
  w.seen = [];
  const { on } = w.p;
  w.p.on = (what, d) => { w.seen.push(what); on(what, d); };
  return w;
}
const goal = (w, kind) => { w.story.at = w.story.plan.findIndex((g) => g.kind === kind); w.story.begin(); };

test('the day begins in the burrow; one way of the stick leads out, the other in', () => {
  Object.keys(views).forEach((id) => {
    const w = tortoise(id);
    const { p } = w;
    assert.ok(p.den === p.home);
    assert.ok(p.y < p.h - 0.5, `${id}: not under the ground`);
    wait(w, 1);
    assert.ok(Math.abs(p.down - 2.1) < 0.05, 'it moves by itself');
    wait(w, 9, () => (p.den ? along(w, -3) : { x: 0, y: 0 }));
    assert.ok(p.den === null, `${id}: did not get out`);
    assert.ok(Math.abs(p.y - p.h) < 0.25);
    wait(w, 2, () => along(w, -2));
    wait(w, 12, () => (p.den && p.down > 2 ? { x: 0, y: 0 } : along(w, p.den ? 9 : 0.5)));
    assert.ok(p.den === p.home, `${id}: did not get in again`);
    assert.ok(p.y < p.h - 0.5);
  });
});

test('every tunnel lies in the sand: a roof over it, no water in it, and never steeper than a tortoise can climb', () => {
  Object.values(views).forEach(({ land, flora }) => {
    const all = burrows({ land, flora }, 0, 0, 400);
    assert.ok(all.length > 5);
    all.forEach((at) => {
      const b = new Burrow(land, at);
      for (let s = 0.05; s < LONG; s += 0.1) {
        assert.ok(b.floor(s) > -0.05, `under water at ${at.key}`);
        assert.ok(Math.abs(b.slope(s)) < 1.3, `too steep at ${at.key}, ${s.toFixed(1)}: ${b.slope(s).toFixed(2)}`);
        if (s > 1.2) assert.ok(b.ground(s) - b.floor(s) > b.room(s)[1], `no roof at ${at.key}`);
      }
    });
  });
});

test('guests come in one after another, find room, are met nose to nose, and each has something to tell', () => {
  const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
  Object.entries(GUESTS).forEach(([id, list]) => {
    const w = tortoise(id);
    const { p } = w;
    [...list, ...LODGERS.map(([k]) => k)].forEach((k) => assert.ok(TOLD[k], k));
    list.forEach((k) => assert.ok(SPECIES[k] && guide[k], k));
    p.been = true;
    p.met.clear();
    goal(w, 'guests');
    w.story.goal.need = 99;
    wait(w, 75, () => (Math.abs(p.down - 0.6) < 0.1 ? { x: 0, y: 0 } : along(w, p.down < 0.6 ? 9 : -9)));
    const inside = p.guests.filter((c) => c.down > 0.5);
    assert.equal(inside.length, list.length, `${id}: ${p.guests.map((c) => `${c.s.id} ${c.down}`)}`);
    inside.forEach((c) => assert.ok(c.y < c.h - 0.2 && c.seat > 0.8 && c.seat < p.home.long, `${c.s.id} sits at ${c.seat}`));
    assert.ok(p.met.size < list.length + LODGERS.length, 'met them from the door');
    wait(w, 25, () => along(w, 9));
    assert.deepEqual([...p.met].sort(), [...list, ...LODGERS.map(([k]) => k)].sort());
  });
});

test('at noon the open sand kills, and the burrow cools it down again', () => {
  const noon = (stay) => {
    const w = tortoise('scrub');
    const { p } = w;
    w.weather.set('clear', 999);
    wait(w, 9, () => (p.den ? along(w, -3) : { x: 0, y: 0 }));
    w.hour = 12.5;
    p.food = 1;
    let [hot, t] = [0, 0];
    for (; t < 200 && p.alive; t += 1 / 30) { if (p.body.hot > 0.5) hot = Math.max(hot, t); const home = !stay && p.body.hot > 0.4; if (home || p.den) w.goes = true; w.step(1 / 30, w.goes && !(p.den && p.down > 2) ? along(w, p.den ? 9 : 0.5) : undefined); w.hour = 12.5; }
    return { w, t, hot };
  };
  const out = noon(true);
  assert.ok(!out.w.p.alive, `still alive with ${out.w.p.body.core.toFixed(1)} degrees`);
  assert.ok(out.t > 40, `dead after ${out.t.toFixed(0)} s, too quick to do anything`);
  const down = noon(false);
  assert.ok(down.w.p.alive && down.w.p.den && down.w.p.body.core < 32, `${down.w.p.body.core}`);
});

test('in its shell a tortoise takes no harm from teeth, but may land on its back, and rocks itself round again', () => {
  const w = tortoise('pineland', { seed: 3 });
  const { p, life } = w;
  wait(w, 9, () => (p.den ? along(w, -3) : { x: 0, y: 0 }));
  const at = w.land.find(life.rnd, p.x, p.z, 12, 30, (h, x, z) => h > 0.5 && !burrows(life, x, z, 9).length, 400);
  Object.assign(p, { x: at.x, z: at.z, h: at.h, y: at.h, grace: 0, hole: null, peekAt: 0 });
  wait(w, 0.5);
  const dog = life.add(SPECIES.coyote, p.x + 1, p.z);
  w.hold('second');
  wait(w, 1);
  assert.equal(p.state, 'shell');
  for (let i = 0; i < 12 && p.state !== 'back'; i += 1) { p.grace = 0; p.hurt(dog); }
  assert.equal(p.hearts, 3);
  assert.equal(p.state, 'back');
  w.hold('second', false);
  life.all = [];
  wait(w, 3);
  assert.equal(p.state, 'back', 'it falls back on its feet by itself');
  assert.ok(Math.abs(Math.cos(p.roll)) > 0.7 && Math.cos(p.roll) < 0);
  for (let i = 0; i < 300 && p.state === 'back'; i += 1) { if (i % 9 === 0) w.press('main'); w.step(1 / 30); }
  assert.equal(p.state, 'free');
  p.grace = 0;
  p.hurt(dog);
  assert.ok(p.hearts < 3 || p.jaws, 'without its shell it is not safe');
});

/** Out of the door, to the heap of sand, and down with the hind feet. */
const laying = (w) => { const { p } = w; const at = p.home.at(-0.95); if (p.den) return along(w, -3); if (w.away(at) > 0.2) return w.to(at.x, at.z); if (p.state === 'free') w.press('extra'); return { x: 0, y: 0 }; };
test('she lays five to nine eggs in the sand before the door, once, and only there', () => {
  const counts = [1, 2, 3, 4].map((seed) => {
    const w = tortoise('scrub', { seed });
    const { p } = w;
    goal(w, 'eggs');
    w.press('extra');
    wait(w, 0.2);
    assert.ok(!p.nest, 'eggs in the tunnel');
    wait(w, 30, () => laying(w));
    assert.ok(p.nest?.shut >= 1 && p.state === 'free');
    assert.equal(p.nest.eggs, p.nest.all);
    assert.notEqual(w.story.goal.kind, 'eggs');
    return p.nest.eggs;
  });
  assert.ok(Math.min(...counts) >= 5 && Math.max(...counts) <= 9, `${counts}`);
});

test('from a nest she can run into her burrow, and lay when it is quiet again', () => {
  const w = tortoise('scrub', { seed: 2 });
  const { p } = w;
  goal(w, 'eggs');
  for (let i = 0; i < 900 && !(p.nest?.eggs > 1); i += 1) w.step(1 / 30, laying(w));
  assert.equal(p.state, 'nest');
  w.press('second');
  wait(w, 4);
  assert.ok(p.den === p.home);
  assert.equal(w.story.goal.kind, 'eggs');
  wait(w, 40, () => laying(w));
  assert.ok(p.nest.shut >= 1 && p.nest.eggs >= 5);
  assert.notEqual(w.story.goal.kind, 'eggs');
});

test('a second burrow grows with every load of sand, and the others can use it', () => {
  const w = tortoise('pineland', { day: 3 });
  const { p, life } = w;
  goal(w, 'dig');
  const { x, z } = p;
  const before = burrows(life, x, z, 60).length;
  let last = 0;
  for (let i = 0; i < 30 * 150 && w.story.goal.kind === 'dig'; i += 1) {
    const { site } = p;
    let stick = { x: 0, y: 0 };
    if (p.state === 'free' && site) {
      const b = site.b ?? p.den;
      if (!site.b) { if (p.den) stick = along(w, -3); else if (w.away(site) > 0.25) stick = w.to(site.x, site.z); else w.press('extra'); } else if (p.den) { if (p.down > b.long - 0.3) w.press('main'); else { const at = b.at(9); stick = w.to(at.x, at.z); } } else { const [s, side] = b.from(p); const at = s < 0.2 && Math.abs(side) < 0.17 ? b.at(0.5) : b.at(-1.2, s > -0.6 ? Math.sign(side) * 0.9 : 0); stick = w.to(at.x, at.z); }
    }
    w.step(1 / 30, stick);
    if (site?.b) { assert.ok(site.b.long >= last); last = site.b.long; }
  }
  assert.notEqual(w.story.goal.kind, 'dig', `only ${last.toFixed(1)} m`);
  assert.ok(Math.abs(p.home.long - LONG) < 0.01 && p.home === p.site.b);
  assert.equal(burrows(life, x, z, 60).length, before + 1);
  assert.ok(p.home.plant.s > 0.9);
  assert.equal(burrows(tortoise('pineland').life, x, z, 60).length, before, 'the hole is still there on the next day');
});

test('a planned fire drives everybody into the burrow and passes over it', () => {
  const w = tortoise('pineland', { day: 2 });
  const { p, people } = w;
  w.weather.set('clear', 999);
  w.hour = 10;
  goal(w, 'refuge');
  const fire = people.events.find((e) => e.since);
  Object.assign(U.uWet, { value: 0 });
  let over = false;
  wait(w, 75, () => { over ||= fire.now !== null && fire.since(p.home.x + 1, p.home.z) > 0; return p.down < 2 ? along(w, 9) : { x: 0, y: 0 }; });
  assert.ok(p.smoke?.lit && fire.cells.length > 250, 'nothing burns');
  assert.ok(p.guests.length === GUESTS.pineland.length);
  assert.ok(w.seen.includes('saved') && p.hearts === 3 && p.alive);
  assert.notEqual(w.story.goal.kind, 'refuge');
  fire.close();
  // the same fire over a tortoise that stays out
  const out = tortoise('pineland', { day: 2 });
  out.weather.set('clear', 999);
  goal(out, 'refuge');
  wait(out, 12, () => (out.p.den ? along(out, -3) : { x: 0, y: 0 }));
  wait(out, 90);
  assert.ok(out.p.hearts < 3, 'the flames did not touch it');
  assert.equal(out.story.goal.kind, 'refuge');
});

test('a male comes, walks round her with bobbing head, and leaves as one of the wild ones', () => {
  const w = tortoise('canaveral', { day: 2 });
  const { p, life } = w;
  wait(w, 9, () => (p.den ? along(w, -5) : { x: 0, y: 0 }));
  goal(w, 'court');
  wait(w, 0.1);
  const he = p.suitor;
  let bows = 0;
  let near = 9;
  life.on = (what, c) => { if (what === 'call' && c === he) bows += 1; };
  wait(w, 80, () => { near = Math.min(near, w.away(he)); return { x: 0, y: 0 }; });
  assert.ok(bows >= 3, `${bows} times`);
  assert.ok(near > 0.3, 'he walked through her');
  assert.notEqual(w.story.goal.kind, 'court');
  assert.ok(life.all.includes(he) && !he.keep && he.s === SPECIES.gopher_tortoise);
});

test('a wild animal that hides in the same burrow is seen there and gets out at the door', () => {
  const w = tortoise('scrub');
  const { p, life } = w;
  const c = life.add(SPECIES.eastern_indigo_snake, p.home.x, p.home.z);
  Object.assign(c, { den: { x: p.home.x, z: p.home.z, fx: p.home.x, fz: p.home.z }, air: true, out: life.time + 6 });
  wait(w, 3);
  assert.ok(c.down > 0.5 && c.y < c.h - 0.2 && c.y > c.h - 3, `at ${c.y}`);
  wait(w, 6);
  assert.ok(c.den === null);
  assert.ok(Math.hypot(c.x - p.home.x, c.z - p.home.z) < 5 && c.y > c.h - 0.2);
});

test('its food web and its places', async () => {
  const { default: foodWeb } = await import('../game/js/web.js');
  const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
  Object.keys(views).forEach((id) => {
    const web = foodWeb(PLACES[id], guide);
    assert.ok(web.eaten.gopher_tortoise.includes('coyote'), id);
  });
});
