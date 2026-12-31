// The sandhill crane lives as a family on foot: colts must be fed from the bill, a warning and open wings must save them, a careless parent must lose them, and the dance and the calls must do what their buttons say.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hold } from '../game/js/heroes/crane_family.js';
import { send } from '../game/js/heroes/crane_hunters.js';
import { SPECIES } from '../game/js/species.js';
import { begin, open } from './stage.mjs';

const views = {};
const view = async (id) => { views[id] ??= await open(id); return views[id]; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** A family at a quiet moment, with a list of all that is reported. */
async function start(place = 'paynes', options = {}) {
  const w = begin(await view(place), 'sandhill_crane', options);
  const { p } = w;
  const seen = [];
  const { on } = p;
  p.on = (what, d) => { seen.push(what); on(what, d); };
  p.family.wait = 1e9; // hunters come when the test sends them
  w.hour = 10;
  const run = (seconds, each = () => {}) => { for (let i = 0; i < seconds * 30; i += 1) w.step(1 / 30, each(i)); };
  const until = (fits, seconds = 20, each = () => {}) => { for (let i = 0; i < seconds * 30 && !fits(); i += 1) w.step(1 / 30, each(i)); return fits(); };
  run(1);
  return { w, p, f: p.family, seen, run, until };
}

/** One attack from about 16 m. what: what the player does. */
async function raid(id, what, seed = 5, place = 'paynes') {
  const s = await start(place, { seed });
  const { w, p, f, until } = s;
  const c = send(f, id);
  assert.ok(c, `${id} comes`);
  const each = () => {
    if (!f.raid?.seen) return undefined;
    if (what.warn && f.colts.some((k) => !k.hid)) { if (p.state === 'free') w.press('extra'); return undefined; }
    w.hold('second', Boolean(what.stand));
    return undefined;
  };
  until(() => c.mood === 'leave', 75, each);
  return { ...s, c };
}

test('a hungry colt runs to a full bill and is fed, a full one leaves the food to its parent', async () => {
  const { w, p, f, seen, until } = await start();
  f.colts.forEach((c) => { c.fill = 0.2; });
  hold(w.life, p, SPECIES.southern_leopard_frog, null, 1);
  assert.ok(until(() => f.colts.some((c) => c.clip === 'beg'), 12), 'it comes and begs');
  const have = w.story.goal.have;
  w.press('main');
  assert.ok(until(() => seen.includes('fed'), 3));
  assert.ok(!p.load);
  assert.ok(Math.max(...f.colts.map((c) => c.fill)) > 0.6);
  assert.equal(w.story.goal.have, have + 1);
  // nobody is hungry now
  f.colts.forEach((c) => { c.fill = 1; });
  until(() => p.state === 'free', 3);
  p.food = 0.5;
  hold(w.life, p, SPECIES.southern_leopard_frog, null, 1);
  w.press('main');
  until(() => !p.load, 2);
  assert.ok(p.food > 0.55, 'it swallows the frog itself');
});

test('the ground gives food: probing at a glint fills the bill or the stomach, and the spot is empty then', async () => {
  const { w, p, until } = await start();
  let found = 0;
  let roots = 0;
  for (let i = 0; i < 14; i += 1) {
    p.load = null;
    assert.ok(until(() => p.target, 20, () => { const q = p.around?.find((s) => w.life.full(s)); return q ? w.to(q.x, q.z) : { x: 0, y: 1 }; }));
    const { key, leaves } = p.target;
    const food = p.food;
    w.press('main');
    until(() => p.state !== 'free', 1);
    until(() => p.state === 'free', 4);
    if (leaves) { assert.ok(!w.life.full({ key })); if (p.load) found += 1; else if (p.food > food) roots += 1; }
  }
  assert.ok(found > 5 && roots > 0, `${found} finds, ${roots} times only roots`);
});

test('a parent that does nothing loses a colt, one that warns and stands up to the hunter does not', async () => {
  const lost = { idle: 0, stand: 0 };
  let drove = 0;
  for (const id of ['bobcat', 'raccoon', 'bald_eagle']) {
    for (let seed = 1; seed <= 3; seed += 1) {
      const idle = await raid(id, {}, seed); // eslint-disable-line no-await-in-loop
      if (idle.f.colts.length < 2) lost.idle += 1;
      const brave = await raid(id, { warn: true, stand: true }, seed); // eslint-disable-line no-await-in-loop
      if (brave.f.colts.length < 2) lost.stand += 1;
      if (brave.seen.includes('drove')) drove += 1;
    }
  }
  assert.ok(lost.idle >= 6, `${lost.idle} of 9 attacks take a colt from an idle parent`);
  assert.equal(lost.stand, 0);
  assert.ok(drove >= 5, `${drove} of 9 driven off`);
});

test('hiding alone fools a bird of prey, but not a nose', async () => {
  let air = 0;
  let nose = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    if ((await raid('bald_eagle', { warn: true }, seed)).f.lost) air += 1; // eslint-disable-line no-await-in-loop
    if ((await raid('bobcat', { warn: true }, seed)).f.lost) nose += 1; // eslint-disable-line no-await-in-loop
  }
  assert.equal(air, 0);
  assert.ok(nose >= 2, `${nose} of 4 found by a bobcat`);
});

test('every hunter shows itself at least two seconds before it can reach a colt', async () => {
  for (const [place, id] of [['paynes', 'bobcat'], ['paynes', 'bald_eagle'], ['scrub', 'red_tailed_hawk'], ['scrub', 'raccoon']]) {
    const s = await start(place, { seed: 3 }); // eslint-disable-line no-await-in-loop
    const c = send(s.f, id);
    assert.ok(s.until(() => s.f.raid?.seen, 40), `${id} is seen`);
    const from = s.w.time;
    s.until(() => s.f.lost || c.mood === 'leave', 60);
    assert.ok(s.w.time - from > 2, `${id}: ${(s.w.time - from).toFixed(1)} s`);
  }
});

test('a kick counts more than wings alone, and hits only what is close and ahead', async () => {
  const { w, p, f, run, until } = await start();
  const c = send(f, 'bobcat');
  f.colts.forEach((k) => { k.hid = { x: k.x, z: k.z }; });
  const put = (d) => Object.assign(c, { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d, mood: 'face', since: 0 });
  f.raid.seen = true;
  put(5);
  w.hold('second');
  run(0.3);
  assert.ok(p.brave);
  put(5);
  w.press('main');
  const far = c.nerve;
  run(0.6);
  assert.ok(far - c.nerve < 0.4, 'a kick into the air');
  until(() => p.state === 'stand', 2);
  c.nerve = 1;
  put(1.6);
  w.press('main');
  run(0.6);
  assert.ok(c.nerve < 0.45, `nerve ${c.nerve.toFixed(2)}`);
});

test('the call brings hidden colts back, and only an answer in time counts for the neighbors', async () => {
  const { w, p, f, run, until } = await start('paynes', { day: 1 });
  w.press('extra');
  run(2);
  const c = send(f, 'raccoon');
  f.raid.seen = true;
  w.press('extra');
  run(1.2);
  assert.ok(f.colts.every((k) => k.hid), 'they hide on the warning');
  w.life.all.splice(w.life.all.indexOf(c), 1);
  f.raid = null;
  until(() => p.state === 'free', 2);
  w.press('extra');
  run(4);
  assert.ok(f.colts.every((k) => !k.hid && flat(k, p) < 5), 'and come back when they are called');
  while (w.story.goal.kind !== 'answer') w.story.done();
  f.asked = 0; f.sung = false; f.quiet = 6;
  w.press('extra');
  run(2);
  assert.equal(w.story.goal.have, 0, 'nobody had called');
  assert.ok(until(() => f.asked > 0, 10));
  w.press('extra');
  run(2);
  assert.equal(w.story.goal.have, 1);
});

test('a dance follows the mate step by step, ends with a call together, and can be left at any time', async () => {
  const { w, p, f, seen, until, run } = await start();
  while (w.story.goal.kind !== 'dance') w.story.done();
  run(0.1);
  const steps = w.story.goal.need;
  w.press('extra');
  run(0.1);
  assert.ok(f.dance);
  let turns = 0;
  const each = () => { const d = f.dance; if (d?.show && d.set && !d.own && !d.end && d.rest <= 0.25 && p.state === 'free') { w.press({ bow: 'main', leap: 'second', toss: 'extra' }[d.show]); turns += 1; } return undefined; };
  assert.ok(until(() => seen.includes('danced'), 60, each));
  assert.ok(turns >= steps);
  assert.equal(w.story.goal.kind, 'bed');
  assert.ok(f.mate.sings > 0, 'the mate calls with you');
  run(5);
  assert.ok(!w.life.all.some((c) => c.s.wings === 'grass_tuft'), 'no grass hangs in the air');
  f.asks = 5;
  w.press('extra');
  run(0.5);
  assert.ok(f.dance);
  run(3, () => ({ x: 0, y: 1 }));
  assert.ok(!f.dance, 'it walks off');
  assert.equal(f.mate.skin ?? null, null, 'the mate has closed its wings');
});

test('it sleeps only in shallow water with its young beside it', async () => {
  for (const place of ['paynes', 'scrub']) {
    const { w, p, f, run } = await start(place); // eslint-disable-line no-await-in-loop
    while (w.story.goal.kind !== 'bed') w.story.done();
    p.food = 0.9;
    run(3);
    assert.ok(!w.story.cozy, 'not on dry land');
    const at = w.story.mark();
    assert.ok(at, `${place} has a roost`);
    const h = w.land.height(at.x, at.z);
    assert.ok(h < -0.05 && h > -0.25, `${h.toFixed(2)} m deep`);
    const put = (c, d) => Object.assign(c, { x: at.x + d, z: at.z, h });
    put(p, 0); put(f.mate, 1); f.colts.forEach((c, i) => put(c, 12 + i));
    p.still = 5;
    assert.ok(!w.story.cozy, 'not while the colts are far away');
    f.colts.forEach((c, i) => put(c, -0.6 - i * 0.5));
    p.h = h;
    assert.ok(w.story.cozy, 'here');
  }
});

test('when the last colt is gone the day goes on, and a year later there are two new ones', async () => {
  const s = await raid('bobcat', {}, 2);
  const { w, f, p, run } = s;
  while (f.colts.length) { const [c] = f.colts; w.life.all.splice(w.life.all.indexOf(c), 1); f.colts.shift(); f.lost += 1; }
  run(0.2);
  assert.equal(w.story.goal.kind, 'eat');
  assert.ok(p.alive);
  const next = await start('paynes', { day: 2 });
  assert.equal(next.f.colts.length, 2);
});
