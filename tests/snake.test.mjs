// What only the eastern indigo snake can do: a body that goes where its head went, a tongue that reads trails, the duel with a rattlesnake, the dart that saves it from a hawk, and eggs deep in a burrow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { crossed } from '../game/js/heroes/eastern_indigo_snake.js';
import { challenge, faces, open as bare } from '../game/js/heroes/snake_duel.js';
import { coat } from '../game/js/heroes/snake_skin.js';
import { shine } from '../game/js/heroes/snake_trails.js';
import { SPECIES } from '../game/js/species.js';
import HEROES from '../game/js/heroes.js';
import { trees } from '../game/js/ways/trees.js';
import { begin, open } from './stage.mjs';

const views = Object.fromEntries(await Promise.all(['scrub', 'pineland', 'canaveral'].map(async (id) => [id, await open(id)])));
const wait = (w, seconds, stick) => { for (let t = 0; t < seconds; t += 1 / 30) w.step(1 / 30, typeof stick === 'function' ? stick(t) : stick); };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** A snake on its own, with nobody about. */
function snake(place = 'scrub', options = {}) {
  const w = begin(views[place], 'eastern_indigo_snake', options);
  w.life.all = [];
  w.life.stock = () => {};
  w.life.hunt.wait = 1e9;
  w.seen = [];
  const { on } = w.p;
  w.p.on = (what, d) => { w.seen.push(what); on(what, d); };
  return w;
}
const along = (w, s) => { const at = w.p.home.at(s); return w.to(at.x, at.z); };
const out = (w) => wait(w, 9, () => (w.p.den || flat(w.p, w.p.home) < 2 ? along(w, -4) : { x: 0, y: 0 }));
const goal = (w, kind) => { w.story.at = w.story.plan.findIndex((g) => g.kind === kind); w.story.begin(); };

test('every part of the body goes where the head went', () => {
  const w = snake();
  const { p } = w;
  const track = [];
  const curve = (t) => { track.push([p.coils.x, p.coils.z]); return { x: Math.sin(t * 1.1), y: Math.cos(t * 1.1) * 0.4 + 0.6 }; };
  wait(w, 9, () => along(w, -4));
  wait(w, 9, curve);
  p.coils.shape();
  let far = 0;
  for (let d = p.coils.front; d < p.coils.long; d += 0.05) { const [[x, , z]] = p.coils.at(d); far = Math.max(far, Math.min(...track.map(([a, b]) => Math.hypot(a - x, b - z)))); }
  assert.ok(far < 0.02, `a part is ${far.toFixed(3)} m off the way of the head`);
  // and it keeps its length: no two bones come apart or together
  const parts = p.coils.shape();
  parts.slice(1).forEach(({ p: a }, i) => { const d = Math.hypot(...a.map((v, k) => v - parts[i].p[k])); const want = p.coils.rest[i + 1].far - p.coils.rest[i].far; assert.ok(d < want * 1.15 && d > want * 0.6, `bone ${i}: ${d.toFixed(3)} instead of ${want.toFixed(3)}`); });
});

test('it goes into a burrow head first, and the rest comes after it', () => {
  Object.keys(views).forEach((id) => {
    const w = snake(id);
    const { p } = w;
    assert.ok(p.den === p.home && p.y < p.h - 0.4, `${id}: it does not begin in its burrow`);
    out(w);
    assert.ok(!p.den, `${id}: did not get out`);
    wait(w, 3, () => along(w, -5));
    let both = false;
    wait(w, 14, () => {
      if (p.den && p.down > 0.6 && p.down < 0.9) { both = true; const [[, y]] = p.coils.at(p.coils.long * 0.95); const [[x, , z]] = p.coils.at(p.coils.long * 0.95); assert.ok(y > w.land.height(x, z) - 0.03, 'its tail is in the ground'); }
      return p.den && p.down > 2.2 ? { x: 0, y: 0 } : along(w, p.den ? 9 : 0.5);
    });
    assert.ok(both && p.den, `${id}: did not get in again`);
    for (let d = 0; d < 1.2; d += 0.1) { const [[x, y, z]] = p.coils.at(d); assert.ok(y < w.land.height(x, z) - 0.1, `${id}: a part sticks out of the ground`); }
  });
});

test('its tongue shows where an animal went, and the fresh end is the brightest', () => {
  const w = snake();
  const { p, life } = w;
  out(w);
  const at = w.land.find(life.rnd, p.x, p.z, 4, 6, (h) => h > 0.3, 60);
  const c = life.add(SPECIES.gopher_frog, at.x, at.z);
  wait(w, 0.2, { x: 0, y: 0 });
  const t = p.trails.find((q) => q.c === c || q.id === c || q.points.length);
  assert.ok(t, 'it left no trail');
  const first = t.points[0];
  const last = t.points.at(-1);
  assert.ok(flat(last, c) < flat(first, c), 'the trail does not lead to it');
  const spot = t.points.find((q) => flat(q, p) < 8 && flat(q, p) > 2);
  assert.ok(shine(p, spot) < 0.05, 'it shows without the tongue');
  w.press('second');
  wait(w, 0.8, { x: 0, y: 0 });
  assert.ok(shine(p, spot) > 0.1, 'the tongue shows nothing');
  const [old, fresh] = [{ ...spot, t: life.time - 60 }, { ...spot, t: life.time - 1 }];
  assert.ok(shine(p, fresh) > shine(p, old) * 1.2, 'fresh and old look the same');
  t.points.slice(1).forEach((q, i) => assert.ok(Math.abs(Math.sin(t.points[i].turn - Math.atan2(q.x - t.points[i].x, q.z - t.points[i].z))) < 0.5 || flat(q, t.points[i]) < 0.02, 'an arrow points the wrong way'));
});

test('prey does not notice it while it glides, but it does when it hurries', () => {
  const w = snake();
  const { p, life } = w;
  out(w);
  wait(w, 2, { x: 0, y: 1 });
  assert.ok(p.seen > 0.6);
  const c = life.add(SPECIES.gopher_frog, p.x + Math.sin(p.yaw) * 1.5, p.z + Math.cos(p.yaw) * 1.5);
  c.think = 1e9;
  wait(w, 1.2, () => { p.seen = Math.min(p.seen, 0.3); return w.to(c.x, c.z); });
  assert.ok(p.v < 0.36, `${p.v.toFixed(2)} m/s next to its prey`);
  assert.ok(p.seen < 0.2);
});

/** Up to a rattlesnake that lies ready. */
function fight(options) {
  const w = snake('scrub', options);
  const { p } = w;
  out(w);
  const c = challenge(p, [2, 3]);
  p.foe = c;
  const near = () => (flat(p, c) > 0.8 ? w.to(c.x, c.z) : { x: 0, y: 0 });
  return { w, p, c, near };
}

test('on a slow connection the duel waits until the body of the rattlesnake has loaded', () => {
  const w = snake();
  const { kinds } = views.scrub.herd;
  const { eastern_diamondback_rattlesnake: body, ...others } = kinds;
  w.life.herd = { ...w.life.herd, kinds: others };
  out(w);
  goal(w, 'duel');
  wait(w, 2);
  assert.ok(!w.p.foe, 'a rattlesnake without a body');
  others.eastern_diamondback_rattlesnake = body;
  wait(w, 0.5);
  assert.ok(w.p.foe?.alive, 'nobody came');
});

test('who dodges the strike of a rattlesnake can take it by the head and swallow it', () => {
  const { w, p, c, near } = fight();
  wait(w, 60, () => {
    if (p.grip) { w.hold('main'); return { x: 0, y: 0 }; }
    if (c.duel?.stage === 'tell' && c.duel.t > 0.3 && !p.ducked) w.press('second');
    if (c.alive && bare(p)) w.press('main');
    return c.duel?.stage === 'spent' && flat(p, c) > 0.45 ? w.to(c.x, c.z) : near();
  });
  assert.ok(!c.alive, 'the rattlesnake is still there');
  assert.equal(p.hearts, 3, 'it was bitten');
  assert.ok(w.seen.includes('dodged') && w.seen.includes('seized') && w.seen.includes('pinned'));
  assert.ok(!p.grip && !p.rival && p.wins === 1);
  assert.ok(p.food > 0.75);
});

test('who does not dodge is bitten, but the venom never kills it; too early is no good either', () => {
  const { w, p, c, near } = fight();
  wait(w, 60, () => near());
  assert.ok(p.bites > 2, `bitten ${p.bites} times`);
  assert.equal(p.hearts, 1);
  assert.ok(p.alive && c.alive);
  const b = fight({ seed: 9 });
  wait(b.w, 40, () => { if (faces(b.p) && b.c.duel.stage === 'wary' && flat(b.p, b.c) < 0.85 && !b.w.seen.includes('early')) b.w.press('main'); return b.near(); });
  assert.ok(b.w.seen.includes('early') && b.w.seen.includes('bitten'));
  assert.ok(!b.w.seen.includes('seized'));
});

test('a rattlesnake that nobody wants anything from goes its way again', () => {
  const { w, p, c } = fight();
  p.foe = null;
  wait(w, 2, () => w.away(c) < 9 ? w.to(2 * p.x - c.x, 2 * p.z - c.z) : { x: 0, y: 0 });
  wait(w, 40, () => w.to(2 * p.x - c.x, 2 * p.z - c.z));
  assert.ok(!c.duel && !c.keep && !c.hero && c.s === SPECIES.eastern_diamondback_rattlesnake);
  wait(w, 2, { x: 0, y: 0 });
  assert.ok(Number.isFinite(c.x + c.y + c.z));
});

test('a hawk misses whoever darts away when it is almost there, and not whoever darts too soon', () => {
  const dive = (when) => {
    const w = snake();
    const { p, life } = w;
    out(w);
    w.land.coverAt = () => 0;
    const c = life.add(SPECIES.red_tailed_hawk, p.x + 26, p.z);
    Object.assign(c, { y: p.y + 14, air: true, state: 'dive', prey: p, t: 2, aim: null });
    p.grace = 0;
    wait(w, 6, () => { if (c.state === 'dive' && when(flat(c, p)) && !w.seen.includes('dart')) w.press('second'); return { x: 0, y: 1 }; });
    delete w.land.coverAt;
    return { w, p };
  };
  const good = dive((d) => d < 9);
  assert.ok(good.w.seen.includes('swerve'));
  assert.equal(good.p.hearts, 3);
  const soon = dive((d) => d > 18);
  assert.ok(soon.w.seen.includes('dart') && !soon.w.seen.includes('swerve'));
  assert.equal(soon.p.hearts, 2);
});

test('it lays its eggs at the end of a burrow and nowhere else', () => {
  const w = snake();
  const { p } = w;
  goal(w, 'eggs');
  wait(w, 0.5, () => along(w, p.down < 1.9 ? 9 : -9));
  w.press('extra');
  wait(w, 0.5, { x: 0, y: 0 });
  assert.ok(!p.nest, 'eggs near the door');
  wait(w, 9, () => (p.down < p.den.long - 1.1 ? along(w, 9) : { x: 0, y: 0 }));
  w.press('extra');
  wait(w, 16, { x: 0, y: 0 });
  assert.ok(p.nest.done && p.nest.eggs >= 4 && p.nest.eggs <= 12, `${p.nest?.eggs} eggs`);
  assert.notEqual(w.story.goal.kind, 'eggs');
  assert.equal(p.state, 'free');
});

test('it winds its way up a trunk and comes down head first, without a jump', () => {
  const w = snake('pineland');
  const { p, life } = w;
  out(w);
  const [t] = trees(life, p.x, p.z, 60, { longleaf_pine: 1, slash_pine: 1 }).filter((q) => q.y > 0.3 && q.s > 0.6).sort((a, b) => flat(a, p) - flat(b, p));
  for (let i = 0; i < 3000 && !p.tree; i += 1) w.step(1 / 30, w.to(t.x, t.z));
  assert.ok(p.tree, 'it did not find the trunk');
  w.press('extra');
  let [top, jump, last] = [0, 0, null];
  const go = (seconds, stick) => wait(w, seconds, () => { const q = [p.x, p.y, p.z]; if (last) jump = Math.max(jump, Math.hypot(...q.map((v, k) => v - last[k]))); last = q; top = Math.max(top, p.y - p.h); return stick(); });
  go(9, () => ({ x: -Math.sin(p.look ?? p.yaw), y: Math.cos(p.look ?? p.yaw) }));
  assert.ok(p.trunk && top > 1.1 && top < 1.8, `${top.toFixed(2)} m up`);
  p.coils.shape();
  for (let d = 0; d < 1; d += 0.1) { const [[x, , z]] = p.coils.at(d); const far = Math.hypot(x - t.x, z - t.z); assert.ok(far > 0.25 * t.s && far < 0.55 * t.s, `a part hangs ${far.toFixed(2)} m from the middle of the trunk`); }
  w.press('extra');
  go(12, () => ({ x: 0, y: 0 }));
  assert.ok(!p.trunk && Math.abs(p.y - p.h) < 0.15, 'it is still up there');
  assert.ok(jump < 0.08, `it jumped ${jump.toFixed(2)} m`);
});

test('a hawk that has given up and sits far away does not take the tongue from it', () => {
  const w = snake();
  const { p, life } = w;
  out(w);
  const hawk = life.add(SPECIES.red_tailed_hawk, p.x + 150, p.z, { air: false, state: 'idle', t: 30 });
  hawk.prey = p;
  assert.equal(p.hero.buttons(p).second[1], 'Tongue');
  p.lick = null;
  w.press('second');
  w.step(1 / 30, { x: 0, y: 0 });
  assert.ok(p.lick, 'it did not flick its tongue');
  Object.assign(hawk, { air: true, state: 'dive', x: p.x + 20, z: p.z, y: 12 });
  assert.equal(p.hero.buttons(p).second[1], 'Dart');
});

test('its button icons replace nobody else\'s', () => {
  const shared = [...readFileSync('game/js/ui.js', 'utf8').matchAll(/^ {2}([a-z]+): '</gm)].map(([, name]) => name);
  assert.ok(shared.length > 10);
  Object.keys(HEROES.eastern_indigo_snake.icons).forEach((name) => {
    assert.ok(!shared.includes(name), `${name} is an icon of ui.js`);
    Object.entries(HEROES).forEach(([id, h]) => assert.ok(id === 'eastern_indigo_snake' || !h.icons?.[name], `${name} belongs to ${id}`));
  });
});

test('the gleam of its scales is among the shaders for WebGPU', () => {
  // tools/shaders.mjs can miss the skin of the last animal of a place, and says nothing
  const { code } = JSON.parse(readFileSync('game/data/shaders.json', 'utf8'));
  const [violet] = coat.fragment.match(/vec3\(0\.62, 0\.30, 1\.0\)/);
  assert.ok(violet && code.some((text) => /vec3<f32>\(0\.62f, 0\.3f, 1f\)/.test(text)), 'Run node tools/shaders.mjs again.');
});

test('a car hits it wherever its body lies on the lane', () => {
  const w = snake('canaveral');
  const { p } = w;
  out(w);
  wait(w, 6, { x: 0, y: 1 });
  const [[x, , z]] = p.coils.at(1.2);
  // a car that heads north with its right wheels over that spot
  const car = { x: x + 1.55 + 0.8, z, yaw: 0, v: 14, on: true };
  p.grace = 0;
  assert.ok(crossed(p, [car]) || crossed(p, [{ ...car, x: x - 1.55 - 0.8 }]), 'it drove through its body');
  assert.ok(!crossed(p, [{ ...car, x: x + 9 }]));
  assert.ok(!crossed(p, [{ ...car, v: 0 }]));
});
