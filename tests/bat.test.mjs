// What only the free-tailed bat does: it lives by night, sees with its ears, scoops insects out of the air, drinks in flight, and sleeps between boards that it can only reach from below.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { HEROES } from '../game/js/heroes.js';
import { crowd, WIND } from '../game/js/heroes/bat_night.js';
import { U } from '../game/js/light.js';
import play from './players/mexican_free_tailed_bat.js';
import { begin, open } from './stage.mjs';

const ID = 'mexican_free_tailed_bat';
const DT = 1 / 30;
const STILL = { x: 0, y: 0 };
const view = await open('campus');
const [, EAST] = view.place.houses;
const floorOf = (h) => view.land.height(h.x, h.z) + h.floor;
/** A bat on the wing at a spot, with nobody after it. */
function up(w, at) {
  Object.assign(w.p, { perch: null, air: true, down: 0, state: 'free', v: 8, vy: 0, yaw: 0, high: 3.4, owlIn: 1e9, lone: -1e9, grace: 0, fresh: false, bugs: [], ...at });
  return w.p;
}
const OPEN = { x: -130, y: 5, z: -26 }; // over the lake, with room all round
const moth = (p, more) => { const b = { bug: true, kind: 'moth', s: { id: 'corn_earworm', feed: 0.12, fast: 0 }, high: false, lamp: null, home: p.y, vx: 0, vy: 0, vz: 0, yaw: 0, seed: 0, alive: true, lit: 1, glow: 0, ears: 0, fall: 0, x: p.x, y: p.y, z: p.z, ...more }; b.home = b.y; p.bugs.push(b); return b; };
/** Notes what the bat reports. */
const hears = (p) => { const got = []; const { on } = p; p.on = (what, d) => { got.push([what, d]); on(what, d); }; return got; };

test('its day is a night: it wakes before dark between the boards, and only the morning is time for bed', () => {
  const w = begin(view, ID, { seed: 5 });
  const { p, story } = w;
  assert.ok(w.hour > 20 && w.hour < 20.6, `it wakes at ${w.hour}`);
  assert.ok(p.perch?.board && !p.air && Math.hypot(p.x - EAST.x, p.z - EAST.z) < 6, 'it hangs in the east barn');
  for (let i = 0; i < 90; i += 1) w.step(DT);
  assert.ok(p.perch, 'it holds on as long as nobody pushes the stick');
  assert.ok(!story.bed);
  Object.assign(p, { food: 1 });
  story.plan.forEach((g, i) => { if (g.kind === 'bed') { story.at = i; story.begin(); } });
  for (const [hour, sleeps] of [[21, false], [23.5, false], [2, false], [5.2, true], [6.3, true]]) { w.hour = hour; w.life.hour = hour; w.step(DT); w.step(DT); assert.equal(Boolean(story.bed), sleeps, `at ${hour}`); }
});

test('a night takes it past midnight and ends in sleep before the sun is up', () => {
  const w = begin(view, ID, { seed: 5 });
  let midnight = false;
  for (w.n = 0; w.time < 400 && w.p.alive && !w.asleep; w.n += 1) { const { hour } = w; w.step(DT, w.p.state === 'free' && w.story.goal ? play(w) : undefined); if (w.hour < hour) midnight = true; }
  assert.ok(w.asleep && midnight && w.hour > 4.9 && w.hour < 7, `asleep ${w.asleep} at ${w.hour.toFixed(1)}`);
  assert.ok(w.p.perch?.board);
});

test('its hours and guide entries fit what else the game knows', () => {
  const guide = JSON.parse(readFileSync(new URL('../game/data/guide.json', import.meta.url)));
  HEROES[ID].meets.forEach((id) => assert.ok(guide[id]?.about, id));
  const w = begin(view, ID, { seed: 1 });
  Object.entries({ 20: false, 20.7: true, 21.2: true, 22.5: false, 5.3: true, 12: false }).forEach(([h, out]) => { w.life.hour = Number(h); assert.equal(Boolean(crowd(w.p)), out, `the crowd at ${h}`); });
});

test('a call runs out as a wave: near insects answer first, and none is known before its echo', () => {
  const w = begin(view, ID, { seed: 2 });
  const p = up(w, OPEN);
  const near = moth(p, { z: p.z + 9, x: p.x + 14, lit: 0 });
  const far = moth(p, { z: p.z + 32, x: p.x + 14, lit: 0 });
  Object.assign(p, { waves: [], callIn: 0, waveIn: 0, hatch: 9 });
  const seen = {};
  for (let i = 0; i < 45; i += 1) { w.step(DT); p.hatch = 9; if (near.lit > 0) seen.near ??= i; if (far.lit > 0) seen.far ??= i; }
  assert.ok(seen.near > 2 && seen.far > seen.near + 4, JSON.stringify(seen));
});

test('the picture has a steady beat: it is never dark for longer than a second in the air, and never flickers', () => {
  const w = begin(view, ID, { seed: 5 });
  const p = up(w, OPEN);
  const at = [];
  let last = null;
  for (let i = 0; i < 300; i += 1) {
    if (i === 100) p.bugs.push(moth(p, { x: p.x, z: p.z + 9 })); // with an insect ahead it calls faster, but the waves keep their time
    w.step(DT, STILL);
    p.hatch = 9;
    if (p.waves[0] !== last) { [last] = p.waves; at.push(i * DT); }
  }
  const gaps = at.slice(1).map((t, i) => t - at[i]);
  assert.ok(Math.max(...gaps) < 1.05 && Math.min(...gaps) > 0.8, gaps.map((t) => t.toFixed(2)).join(' '));
});

test('the calls come faster and faster on the way to an insect, up to a buzz', () => {
  const w = begin(view, ID, { seed: 2 });
  const p = up(w, OPEN);
  const got = hears(p);
  const rate = (gap) => {
    p.bugs = [];
    const b = moth(p);
    got.length = 0;
    for (let i = 0; i < 60; i += 1) { Object.assign(b, { x: p.x + Math.sin(p.yaw) * gap, y: p.y, z: p.z + Math.cos(p.yaw) * gap, home: p.y, lit: 1 }); p.hatch = 9; w.step(DT); }
    return got.filter(([what]) => what === 'chirp').length / 2;
  };
  const [far, mid, close] = [15, 7, 2.6].map(rate);
  p.bugs = [];
  assert.ok(far < 3.5 && mid > far && close > mid * 1.5 && close > 9, [far, mid, close].join(' '));
});

test('most scoops at the gold ring work, and what it eats fills it', () => {
  let [tries, hits] = [0, 0];
  for (let seed = 1; seed <= 6; seed += 1) {
    const w = begin(view, ID, { seed });
    const p = up(w, OPEN);
    w.hour = 22; w.life.hour = 22;
    const got = hears(p);
    for (let i = 0; i < 30 * 25; i += 1) { Object.assign(p, { grace: 9, food: 0.5, lone: -1e9, owlIn: 1e9 }); if (p.hot) w.press('main'); const m = p.last ?? p.bugs[0]; w.step(DT, m ? w.to(m.x, m.z) : { x: 0.3, y: 1 }); }
    tries += got.filter(([what]) => what === 'attack').length;
    hits += got.filter(([what]) => what === 'eat').length;
  }
  assert.ok(tries > 40, `only ${tries} tries`);
  assert.ok(hits / tries > 0.7, `${hits} of ${tries}`);
});

test('a moth with ears drops out of the way, and a dive gets it', () => {
  const run = (dive) => {
    const w = begin(view, ID, { seed: 3 });
    const p = up(w, { ...OPEN, x: -150, z: -84, y: 22 });
    const got = hears(p);
    moth(p, { z: p.z + 9, ears: 4 });
    for (let i = 0; i < 120 && !got.some(([what]) => what === 'eat'); i += 1) { p.hatch = 9; if (dive && p.last?.fall > 0 && !p.stoop) w.press('second'); if (p.hot && (dive || !p.last.fall)) w.press('main'); w.step(DT, p.last ? w.to(p.last.x, p.last.z) : { x: 0, y: 1 }); w.hold('second', dive && p.last?.fall > 0); }
    return got.map(([what, d]) => (what === 'eat' && d.fell ? 'fell' : what));
  };
  const caught = run(true);
  assert.ok(caught.includes('drops') && caught.includes('stoop') && caught.includes('fell'), caught.join(' '));
  assert.ok(run(false).includes('drops'));
});

test('it drinks in flight, over open water only', () => {
  const w = begin(view, ID, { seed: 4 });
  const p = up(w, { ...OPEN, y: 3 });
  for (let i = 0; i < 90 && !p.sips; i += 1) { p.hatch = 9; if (i % 10 === 0) w.press('main'); w.step(DT, STILL); }
  assert.equal(p.sips, 1);
  assert.ok(p.air && p.y < 1.2, `y ${p.y}`);
  const q = up(begin(view, ID, { seed: 4 }), { x: EAST.x, z: EAST.z + 40, y: 9 });
  assert.equal(HEROES[ID].buttons(q, {}).main[1], 'Scoop');
});

test('insects ride the wind high up, and only a bat that climbs meets them', () => {
  const w = begin(view, ID, { seed: 6 });
  const p = up(w, OPEN);
  for (let i = 0; i < 240; i += 1) { p.lone = -1e9; w.step(DT, { x: 0.4, y: 0.6 }); }
  assert.ok(p.bugs.length > 4 && !p.bugs.some((b) => b.high), 'none for a bat low over the grass');
  w.hold('second');
  for (let i = 0; i < 240; i += 1) { p.lone = -1e9; w.step(DT, { x: 0.4, y: 0.6 }); }
  assert.ok(p.y - Math.max(p.h, 0) > WIND, `only ${(p.y - p.h).toFixed(0)} m up`);
  assert.ok(p.bugs.filter((b) => b.high).length > 3);
});

test('the crowd is a shelter: the hawk comes for a bat that flies alone at dusk, not for one in the river', () => {
  const evening = (alone) => {
    const w = begin(view, ID, { seed: 7 });
    const { p } = w;
    const got = hears(p);
    let warned = 0;
    for (w.n = 0; w.time < 45; w.n += 1) {
      const river = p.flow && !alone;
      if (!alone && p.sips === 0) p.rode = 0; // stays in the river as long as it runs
      const was = p.hunter;
      w.step(DT, p.perch ? { x: 0, y: w.time > 14 ? 1 : 0 } : river ? (p.flow.in ? STILL : w.to(p.flow.x, p.flow.z)) : w.to(EAST.x + 30 * Math.sin(w.time * 0.3), EAST.z + 45 + 30 * Math.cos(w.time * 0.3))); // eslint-disable-line no-nested-ternary
      if (p.hunter && !was) warned = Math.hypot(p.hunter.x - p.x, p.hunter.z - p.z);
    }
    return [got.some(([what, d]) => what === 'warn' && d.s.id === 'red_shouldered_hawk'), warned];
  };
  const [came, far] = evening(true);
  assert.ok(came && far > 25, `hawk ${came} from ${far.toFixed(0)} m`);
  assert.equal(evening(false)[0], false);
});

test('an owl is heard before it comes', () => {
  const w = begin(view, ID, { seed: 8 });
  const p = up(w, OPEN);
  w.hour = 23; w.life.hour = 23;
  p.owlIn = 5;
  const at = {};
  const { on } = p;
  p.on = (what, d) => { if (what === 'owl' || what === 'warn') at[what] ??= w.time; on(what, d); };
  for (let i = 0; i < 30 * 8; i += 1) w.step(DT, { x: 0.3, y: 1 });
  assert.ok(at.warn - at.owl > 2, JSON.stringify(at));
});

test('from flat ground it needs three hard beats or a trunk, and somebody smells a bat that stays there: a snake under the houses, a raccoon elsewhere', () => {
  const down = (x = -140, z = -125) => { const w = begin(view, ID, { seed: 9 }); const p = up(w, { x, z }); Object.assign(p, { air: false, down: 0.01, v: 0, rest: 1, h: view.land.height(x, z) }); p.y = p.h; return [w, p]; };
  const [w, p] = down();
  for (let i = 0; i < 60; i += 1) w.step(DT, { x: 0, y: 1 });
  assert.ok(!p.air && Math.hypot(p.x + 140, p.z + 125) < 1.6, 'it only crawls');
  w.press('main'); for (let i = 0; i < 6; i += 1) w.step(DT);
  assert.ok(!p.air, 'one beat is not enough');
  for (let k = 0; k < 3; k += 1) { w.press('main'); for (let i = 0; i < 6; i += 1) w.step(DT); }
  assert.ok(p.air, 'three are');
  for (const [who, x, z] of [['raccoon', -128, -110], ['yellow_rat_snake', EAST.x, EAST.z]]) {
    const [v, q] = down(x, z);
    const got = hears(q);
    for (let i = 0; i < 30 * 45 && q.hearts === 3; i += 1) v.step(DT);
    assert.ok(got.some(([what, d]) => what === 'warn' && d.s.id === who) && q.hearts === 2, `no ${who} came`);
  }
});

test('a wall stops it, and it comes home from below, finds a free place and hangs there', () => {
  const w = begin(view, ID, { seed: 10 });
  const at = floorOf(EAST);
  const p = up(w, { x: EAST.x, z: EAST.z + 9, y: at + 1.5, yaw: Math.PI });
  for (let i = 0; i < 90; i += 1) { p.y = Math.min(p.y, at + 1.6); w.step(DT, { x: 0, y: -1 }); assert.ok(p.y < at || Math.abs(p.x - EAST.x) > EAST.w / 2 - 0.1 || Math.abs(p.z - EAST.z) > EAST.d / 2 - 0.1, 'it flew through the wall'); }
  up(w, { x: EAST.x, z: EAST.z + 9, y: at - 1.4, yaw: Math.PI });
  for (let i = 0; i < 300 && !p.perch; i += 1) { if (p.nook && p.state === 'free') w.press('main'); w.step(DT, w.to(EAST.x, EAST.z)); }
  assert.ok(p.perch?.board, 'it found no place');
  assert.ok(!w.life.all.some((c) => c.spot && c.state === 'sleep' && Math.hypot(c.x - p.perch.x, c.z - p.perch.z) < 0.16), 'the place was taken');
  assert.ok(HEROES[ID].rests(w.story));
});

test('what came for it is gone, and the ears are off, when it is let go', () => {
  const w = begin(view, ID, { seed: 11 });
  const p = up(w, OPEN);
  Object.assign(p, { owlIn: 0, grace: 0 });
  w.hour = 23; w.life.hour = 23;
  for (let i = 0; i < 5; i += 1) w.step(DT);
  const owl = p.hunter;
  assert.ok(owl && w.life.all.includes(owl));
  U.uEars.value.x = 1;
  HEROES[ID].quit(p);
  assert.ok(!w.life.all.includes(owl) && U.uEars.value.x === 0);
});
