// The Florida black bear: its nose, the trunks, the honey, the male and the cubs, the trash and the road.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bark, trunks } from '../game/js/heroes/bear_climb.js';
import { SAFE } from '../game/js/heroes/bear_family.js';
import { SCENTS, sniff } from '../game/js/heroes/bear_nose.js';
import { HEROES } from '../game/js/heroes.js';
import { U } from '../game/js/light.js';
import PLACES from '../game/js/places.js';
import play from './players/florida_black_bear.js';
import { begin, open } from './stage.mjs';

const view = await open('pineland');
const DT = 1 / 30;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const run = (w, seconds, stick) => { for (let i = 0; i < seconds / DT; i += 1) w.step(DT, typeof stick === 'function' ? stick(i) : stick); };
const until = (w, done, seconds, stick) => { for (let i = 0; i < seconds / DT && !done(); i += 1) w.step(DT, typeof stick === 'function' ? stick(i) : stick); return done(); };

/** A bear whose day holds one goal only. */
function only(kind, seed = 5) {
  const w = begin(view, 'florida_black_bear', { seed });
  const { story, p } = w;
  const hero = HEROES.florida_black_bear;
  story.plan = [6, 5].flatMap((n) => hero.plan(n, view.place)).filter((g) => g.kind === kind).slice(0, 1).concat(hero.plan(3, view.place).at(-1));
  story.at = 0;
  story.begin();
  w.events = [];
  const { on } = p;
  p.on = (what, d) => { w.events.push(what); on(what, d); };
  run(w, 0.2);
  return { w, p, story };
}
const put = (p, x, z, yaw) => { Object.assign(p, { x, z, yaw, h: p.land.height(x, z) }); p.y = p.h; p.cubs.forEach((c, i) => Object.assign(c, { x: x - Math.sin(yaw + i - 0.5) * 1.6, z: z - Math.cos(yaw + i - 0.5) * 1.6, h: p.h })); };
/** In front of a trunk and up. */
function mount({ w, p }, tree) {
  put(p, tree.x - Math.sin(0.6) * (tree.r + 0.6), tree.z - Math.cos(0.6) * (tree.r + 0.6), 0.6);
  run(w, 0.3);
  w.press('second');
  run(w, 0.3);
  assert.ok(p.perch, 'it did not take hold of the trunk');
}
const up = (p) => ({ x: -Math.sin(p.yaw), y: Math.cos(p.yaw) });

test('every scent it can eat has an entry in the guide and a color of its own', () => {
  const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
  const foods = Object.values(SCENTS).filter((s) => s.id);
  foods.forEach((s) => assert.ok(guide[s.id]?.name && guide[s.id].about && guide[s.id].help, `${s.id} is missing`));
  Object.values(SCENTS).forEach((a, i, all) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(...a.tint.map((v, n) => v - b.tint[n])) > 0.2, `${a.id} and ${b.id} look alike`)));
});

test('it smells farther downwind, on its hind legs and up in a tree, and less far in the rain', () => {
  const { x, y } = U.uWind.value;
  U.uWind.value.set(1, 0);
  const far = (more = {}, side = 1) => { let d = 5; for (; d < 200; d += 1) { const p = { x: d * side, z: 0, nose: 0, rain: 0, known: { blueberry: true }, larder: [{ kind: 'blueberry', x: 0, z: 0, left: 1 }], on() {}, ...more }; sniff(p, 10); if (p.larder[0].k < 0.5) break; } return d; };
  const [plain, against, tall, high, wet] = [far(), far({}, -1), far({ nose: 1 }), far({ perch: {} }), far({ rain: 1 })];
  U.uWind.value.set(x, y);
  assert.ok(plain > against * 1.8, `with the wind ${plain}, against it ${against}`);
  assert.ok(tall > plain * 1.8 && high > plain * 1.4 && wet < plain * 0.8, `${plain} ${tall} ${high} ${wet}`);
});

test('it climbs a real trunk of the place, holds on to the bark, brings its cubs and comes down tail first', () => {
  const s = only('eat');
  const { w, p } = s;
  const [tree] = trunks(p.life, p.x, p.z, 60).filter((t) => t.top > 6);
  mount(s, tree);
  let low = p.up;
  run(w, 8, () => { const at = bark(tree, p.up, p.side); assert.ok(Math.hypot(p.x - at.x, p.z - at.z) < 0.45, 'it hangs in the air'); assert.ok(p.up >= low - 0.02); low = p.up; return up(p); });
  assert.ok(p.up > 4, `only ${p.up.toFixed(1)} m up`);
  assert.ok(p.cubs.every((c) => c.up > 1), `the cubs stayed down: ${p.cubs.map((c) => c.up)}`);
  run(w, 20, () => up(p));
  assert.ok(p.up <= tree.top, 'it climbed into the needles');
  w.press('second');
  let turned = false;
  const { pitch } = p;
  assert.ok(until(w, () => { turned ||= p.perch && Math.abs(p.pitch - pitch) > 0.5; return !p.perch; }, 20), 'it never came down');
  assert.ok(!turned, 'it came down head first');
  assert.ok(Math.abs(p.y - p.h) < 0.4 && !p.tree);
  assert.ok(until(w, () => p.cubs.every((c) => !c.tree), 12), 'the cubs are still up there');
});

test('greed at the hive costs a heart, patience does not', () => {
  const rob = (patient) => {
    const s = only('honey');
    const { w, p } = s;
    mount(s, p.hive.tree);
    let rest = false;
    until(w, () => !p.hive.left, 120, () => {
      if (patient) { if (p.sting > 0.65) rest = true; else if (p.sting < 0.15) rest = false; }
      const off = p.hive.up - 0.75 - (rest ? 1.6 : 0) - p.up;
      if (Math.abs(off) > 0.2) return { x: up(p).x * Math.sign(off), y: up(p).y * Math.sign(off) };
      if (!rest && p.state === 'free') w.press('main');
      return undefined;
    });
    assert.equal(p.hive.left, 0, 'the honey is still there');
    return p.hearts;
  };
  assert.equal(rob(true), 3);
  assert.ok(rob(false) < 3);
});

test('a male reaches cubs on the ground, and lets them be up a tree', () => {
  const lazy = only('refuge');
  assert.ok(lazy.p.male, 'nobody came');
  assert.ok(flat(lazy.p.male, lazy.p) > 40, 'he stood there at once');
  assert.ok(until(lazy.w, () => lazy.p.hearts < 3, 90), 'he never came');
  assert.ok(lazy.p.sent, 'the cubs did not save themselves');
  for (const seed of [5, 6, 7]) {
    const { w, p, story } = only('refuge', seed);
    const [tree] = trunks(p.life, p.x, p.z, 60, 0.26);
    put(p, tree.x - 1.6, tree.z - 1.2, 0.6);
    until(w, () => flat(p.male, p) < 28, 60);
    w.press('extra');
    until(w, () => p.cubs.every((c) => c.up > SAFE), 20);
    assert.ok(p.cubs.every((c) => c.up > SAFE), 'the cubs are not up');
    assert.ok(until(w, () => !p.male, 120), 'he is still here');
    assert.equal(p.hearts, 3);
    w.press('extra');
    assert.ok(until(w, () => story.at > 0, 20), 'the day does not go on');
  }
});

test('trash is a trap: every bite costs a heart, and the cub comes back when she calls', () => {
  const { w, p, story } = only('resist');
  const [cub] = p.cubs;
  run(w, 22);
  assert.ok(flat(cub, p.trash) < 1.5, 'the cub did not run to it');
  put(p, p.trash.x + 1, p.trash.z, -Math.PI / 2);
  run(w, 0.3);
  w.press('main'); run(w, 2.5);
  assert.equal(p.hearts, 2);
  w.press('extra'); run(w, 3);
  assert.ok(!cub.lure, 'it did not listen');
  assert.ok(until(w, () => story.at > 0, 60, () => w.to(p.x + 9, p.z)), 'they never got away');
  assert.ok(flat(cub, p) < 12);
});

test('a truck hits whoever runs out in front of it, and brakes for whoever is on the road in good time', () => {
  const cross = (gap) => {
    const { w, p, story } = only('cross');
    run(w, 0.2);
    const { goal } = story;
    const a = Math.atan2(goal.x - p.x, goal.z - p.z);
    put(p, goal.x - Math.sin(a) * 17.5, goal.z - Math.cos(a) * 17.5, a);
    p.truck.wait = 0;
    until(w, () => p.truck.on && flat(p.truck, p) < gap, 40);
    until(w, () => story.at > 0 || p.hearts < 3, 25, () => w.to(goal.x, goal.z));
    return [p.hearts, story.at];
  };
  assert.deepEqual(cross(60), [3, 1]);
  assert.ok([15, 17, 20].some((gap) => cross(gap)[0] === 2), 'nothing happens to a bear that does not look');
});

test('a careless bear gets hurt but can live through the day, and one that eats well never does', () => {
  for (const place of Object.keys(PLACES).filter((id) => PLACES[id].animals.includes('florida_black_bear'))) assert.ok(PLACES[place].start.florida_black_bear, `${place} has no start`);
  const live = (day, careless) => { const w = Object.assign(begin(view, 'florida_black_bear', { day, seed: 10 }), { careless }); for (w.n = 0; w.time < 600 && w.p.alive && !w.asleep; w.n += 1) w.step(DT, w.p.state === 'free' && w.story.goal ? play(w) : undefined); return w; };
  assert.deepEqual([live(3, false)].map((w) => [w.asleep, w.p.hearts]), [[true, 3]]);
  assert.ok(live(3, true).log.some((l) => l.includes('hurt')));
});
