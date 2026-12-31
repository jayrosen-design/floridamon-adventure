// The great hammerhead: it can never stop swimming, saves strength on its side, feels hidden rays through the sand, and holds them down with its wide head. Its only enemies are people.
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import { LEAN } from '../ways/hammerhead.js';
import { bed, eat, mate } from './goals.js';
import draw, { hide } from './hammerhead_scene.js';

const HEAD = 1.55; // from its middle to its head, at size 1
const FEEL = 4.4; // how far ahead of its head it feels something in the sand, m. In nature less than half a metre
const SLOW = 1.15; // its pace while it searches, m/s
const RUSH = 7; // and in a burst
const EDGE = [-7.5, -4]; // how deep the ground is along the outer edge of the reef
const LINE = 13; // the length of a fishing line, m
const RAYS = ['southern_stingray', 'spotted_eagle_ray'];
/** What else gives off a little electricity on the bottom. */
const FAINT = { queen_conch: 0.3, caribbean_spiny_lobster: 0.4, caribbean_reef_octopus: 0.4, green_moray: 0.5, nurse_shark: 0.7 };

const near = (p, o) => Math.hypot(o.x - p.x, o.z - p.z);
const head = (p) => ({ x: p.x + Math.sin(p.yaw) * HEAD * p.size, z: p.z + Math.cos(p.yaw) * HEAD * p.size });
const low = (c) => c.y - c.h < 0.55;
const leaning = (p) => Math.abs(p.roll) > 0.6;

// ---- its senses ----
/** How well it feels an animal in the sand, from 0 to 1: only low over the ground, only ahead of its head, and best when it is slow and upright. */
export function feel(p, c) {
  const at = head(p);
  const off = Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z)));
  return (RAYS.includes(c.s.id) ? 1 : FAINT[c.s.id] ?? 0) * smooth(1.8, 0.6, p.y - p.h) * lerp(0.3, 1, smooth(2.4, SLOW, p.v)) * smooth(FEEL, 0.6, near(at, c)) * smooth(1.25, 0.6, off) * (1 - 0.7 * clamp(Math.abs(p.roll) / LEAN));
}

/** Everything that it could bite now. A ray under the sand has to be felt first. */
function sense(p) {
  const { hero } = p;
  let best = 1e9;
  p.ahead = null; // whom it chases
  let close = 14;
  p.life.all.forEach((c) => {
    if (!p.can(c) || (c.buried && !(c.felt > 0.25))) return;
    const d = near(p, c) - c.size * 0.3;
    const off = Math.abs(around(p.yaw, Math.atan2(c.x - p.x, c.z - p.z)));
    if (!c.buried && off < 0.8 && d < close) { close = d; p.ahead = c; }
    const far = hero.reach + hero.lunge;
    const k = d + off * far * 0.35;
    if (d < far && off < hero.cone * (d < hero.reach ? 1.5 : 1) && Math.abs(c.y - p.y) < 2.4 && k < best) { best = k; p.target = c; }
  });
  const b = p.bait;
  if (b && near(p, b) < 3.6 && Math.abs(around(p.yaw, Math.atan2(b.x - p.x, b.z - p.z))) < hero.cone && !(p.target && near(p, p.target) < near(p, b))) p.target = b;
  if (p.target) p.target.glow = 1;
}

/** Everything that swims leaves a trail in the water, and the current carries it on. What it smells best: where it comes from, and how strong. */
function smell(p) {
  const [fx, fz] = p.life.place.water.flow ?? [0.02, 0.01];
  const f = Math.hypot(fx, fz) || 1;
  p.scent = null;
  const trail = (c, long, strong) => {
    const [dx, dz] = [p.x - c.x, p.z - c.z];
    const along = (dx * fx + dz * fz) / f;
    const across = Math.abs(dx * fz - dz * fx) / f;
    const wide = 4 + 0.3 * along;
    if (along < -3 || along > long || across > wide || Math.hypot(dx, dz) < 3) return;
    const k = strong * (1 - along / long) * smooth(wide, wide * 0.4, across);
    if (k > (p.scent?.k ?? 0.06)) p.scent = { x: c.x, y: c.y, z: c.z, k, bait: Boolean(c.bait) };
  };
  p.life.all.forEach((c) => { if (RAYS.includes(c.s.id) && c.alive) trail(c, 95, 0.8); });
  if (p.bait) trail(p.bait, 95, 1.6);
  if (p.scent) p.on('smell', p.scent);
}

function feels(p, dt) {
  p.life.all.forEach((c) => {
    if (!(c.felt > 0.01) && near(p, c) > 8) return;
    const k = low(c) ? feel(p, c) : 0;
    c.felt = damp(c.felt ?? 0, k, k > (c.felt ?? 0) ? 3 : 1.6, dt); // eslint-disable-line no-param-reassign
    if (c.felt > 0.3 && c.buried) p.on('felt', c);
  });
}

// ---- a hook with bait on it ----
/** Somebody lets a dead fish hang from a boat. It smells better than any ray. */
function baits(p, dt) {
  const { life } = p;
  const b = p.bait;
  if (b) {
    b.t += dt;
    if (p.hook) return;
    b.x = b.boat.x + Math.sin(b.t * 0.31 + b.seed) * 0.5;
    b.z = b.boat.z + Math.cos(b.t * 0.23) * 0.5;
    b.y = b.deep + Math.sin(b.t * 0.7) * 0.08;
    if (near(p, b) > 85 || (b.t > 75 && near(p, b) > 32)) p.bait = null;
    return;
  }
  p.wait -= dt;
  if (p.wait > 0 || p.h > -2.5) return;
  p.wait = 75;
  const at = p.land.find(life.rnd, p.x, p.z, 30, 48, (h) => h < -3.6, 40);
  if (at) p.bait = { bait: true, alive: true, ...at, y: at.h * 0.62, deep: at.h * 0.62, boat: { x: at.x, z: at.z, yaw: life.rnd() * 6 }, t: 0, seed: life.rnd() * 6, size: 0.4, glow: 0, s: { feed: 0, far: 0 } };
}

function hooked(p) {
  p.hook = { x: p.bait.boat.x, z: p.bait.boat.z, holds: 1 };
  p.lean = false;
  p.on('hook');
}

/** The line goes, broken or cut. A long fight leaves a hammerhead weak for a long time. */
function loose(p, what) {
  p.hook = null;
  p.bait = null;
  p.wait = 100;
  p.sick = what === 'loose' ? 12 : 20;
  p.grace = Math.max(p.grace, 2);
  p.on(what);
}

function fight(p, dt, push) {
  const { hook } = p;
  const d = near(p, hook);
  if (d > LINE * 2) { p.hook = null; p.bait = null; return; }
  const [dx, dz] = [(hook.x - p.x) / (d || 1), (hook.z - p.z) / (d || 1)];
  const pull = 0.5 + Math.max(0, d - LINE) * 3;
  p.x += dx * pull * dt;
  p.z += dz * pull * dt;
  hook.holds -= dt * 0.02 * push;
  if (hook.holds <= 0) loose(p, 'loose');
  else if (p.breath < 0.05) { // to the end of its strength: it does not get over that today, and a second time is too much
    loose(p, 'cut');
    p.breath = 0.35;
    if (p.spent) p.hearts = 1;
    p.spent = true;
    p.lose('hook');
  }
}

// ---- holding a ray down ----
/** From now on the ray moves only as the head lets it. */
function hold(p, c) {
  Object.assign(p, { state: 'pin', t: 0, pressed: 0, burst: 0 });
  p.life.play(p, 'pin', 0, true);
  Object.assign(c, { buried: false, prey: null });
  c.drive = (dt) => { // eslint-disable-line no-param-reassign
    if (p.prey !== c || !['pin', 'attack'].includes(p.state) || !p.alive) { c.drive = null; return; } // eslint-disable-line no-param-reassign
    const wild = 1 - p.pressed;
    c.yaw += Math.sin(p.t * 21) * 5 * wild * dt; // eslint-disable-line no-param-reassign
    Object.assign(c, { v: 0, y: c.h + 0.03 * c.size, roll: Math.sin(p.t * 17) * 0.3 * wild, pitch: 0, state: 'idle' });
    p.life.play(c, 'move');
    p.life.advance(c, dt * (0.3 + 1.4 * wild));
  };
  p.on('pin', c);
}

function slip(p) {
  const c = p.prey;
  c.drive = null;
  p.state = 'free';
  p.life.flee(c, p);
  p.on('slip', c);
}

function bite(p, c) {
  Object.assign(p, { state: 'attack', t: 0, done: false, prey: c, dash: 0 });
  p.life.play(p, 'bite', 0, true);
  p.on('attack');
}

/** The body swings round its own head until the ray lies still. Then it bites, at once when the player asks for it. */
function pin(p, dt, way, input) {
  const c = p.prey;
  if (!c?.alive || !c.drive || near(p, c) > 5) { p.state = 'free'; return; }
  p.pressed = Math.min(1, p.pressed + dt / 1.8);
  p.v = 0;
  p.yaw += (way === null ? 0.35 : clamp(around(p.yaw, way), -1, 1)) * 0.9 * dt;
  const back = HEAD * p.size;
  p.x = damp(p.x, c.x - Math.sin(p.yaw) * back, 9, dt);
  p.z = damp(p.z, c.z - Math.cos(p.yaw) * back, 9, dt);
  p.h = p.land.height(p.x, p.z);
  p.y = damp(p.y, Math.max(c.h + 0.42 * p.size, p.h + 0.36 * p.size), 7, dt);
  p.pitch = damp(p.pitch, 0.06, 5, dt);
  p.roll = damp(p.roll, 0, 7, dt);
  p.bend = damp(p.bend, 0, 5, dt);
  p.life.advance(p, dt / p.life.length(p, 'pin'));
  if (Math.floor(p.t * 4) !== Math.floor((p.t - dt) * 4)) p.on('press', c);
  const asked = input.took('main');
  if (asked && p.pressed < 0.6) slip(p);
  else if (asked || p.t > 3.4) bite(p, c);
}

/** A ray on the ground is held down first, everything else is bitten as it swims past. */
function grab(p) {
  const c = p.target;
  const d = near(p, c);
  Object.assign(p, { state: 'attack', t: 0, done: false, prey: c, lays: RAYS.includes(c.s?.id) && low(c) });
  p.dash = clamp((d - HEAD * p.size) / p.hero.hit, 0, p.hero.lunge / p.hero.hit) + (p.burst > 0 ? 3 : 0);
  p.life.play(p, p.lays ? 'search' : 'bite', 0, true);
  p.on('attack');
}

/** The end of a lunge: the head comes down on a ray, or the jaws close. */
function reach(p) {
  const c = p.prey;
  if (c?.bait) { p.done = true; hooked(p); return; }
  if (!p.lays) {
    p.strike();
    if (c) c.drive = null;
    if (c?.s.id === 'atlantic_tarpon' && !c.alive) p.caught = (p.caught ?? 0) + 1;
    return;
  }
  p.done = true;
  p.lays = false;
  if (c.alive && near(head(p), c) < 1.5) hold(p, c); else { p.on('miss', c); if (c.alive) { c.buried = false; p.life.flee(c, p); } }
}

// ---- swimming ----
/** The way along the edge of the reef, where the ground stays as deep as it is here. */
function along(p) {
  const [sx, sz] = p.land.slope(p.x, p.z, 4);
  const side = Math.sin(p.yaw) * sz - Math.cos(p.yaw) * sx < 0 ? -1 : 1; // on the way it goes already
  const out = clamp((p.h - (EDGE[0] + EDGE[1]) / 2) * 0.5, -0.8, 0.8); // too shallow: a little outwards
  return Math.atan2(sz * side - sx * out, -sx * side - sz * out);
}

function burst(p) {
  if (p.breath < 0.22) { p.on('weak'); return; }
  p.burst = 1.6;
  p.breath -= 0.15;
  p.on('burst');
}

function press(p, input) {
  if (p.hook) {
    input.took('main');
    if (input.took('second')) { p.hook.holds -= 0.13; p.breath -= 0.03; p.on('tug'); }
    return true;
  }
  if (input.took('second') && !(p.burst > 0.8)) burst(p);
  if (input.took('main') && p.target) grab(p);
  return true;
}

function steer(p, dt, stick, pushed, input) {
  const { hero, life, land } = p;
  let [way, push] = [stick, pushed];
  p.burst = Math.max(0, (p.burst ?? 0) - dt);
  if (p.state === 'pin') { pin(p, dt, way, input); return; }
  if (p.state === 'sleep') [way, push] = [along(p), 0.42]; // nobody has seen it lie down: it glides on
  const free = p.state === 'free' || p.state === 'sleep';
  const sea = life.sea(p.x, p.z);
  const seeks = p.state === 'free' && !p.hook && !(p.burst > 0) && Boolean(input.held.main);
  const weak = p.breath < 0.18 || p.sick > 0;
  // on its side while nothing else is to be done, and after a while over to the other side
  p.over = (p.over ?? 0) + dt;
  if (p.over > 38) { p.over = 0; p.side *= -1; }
  const leans = free && !seeks && !p.hook && !(p.burst > 0) && (p.lean || p.state === 'sleep') && p.h < -1.9;
  let want = push * (seeks ? SLOW : hero.water) * (weak ? 0.62 : 1) * lerp(1, 0.55, smooth(-2, -1.3, p.h));
  if (p.burst > 0 && way !== null) want = RUSH * (weak ? 0.75 : 1);
  if (p.state === 'attack') {
    if (!p.done && p.prey?.alive && !p.prey.drive) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 4.5 * dt);
    want = p.t < hero.hit ? p.dash : p.v * 0.6;
    if (!p.done && p.t >= hero.hit) reach(p);
    if (p.state === 'pin') return;
    if (p.t > (p.done && !p.held ? hero.hit + 0.15 : hero.over)) p.state = 'free';
  }
  let bank = 0;
  if (way !== null && free) { // wide, smooth turns; without speed it hardly turns
    const before = p.yaw;
    p.yaw = turnTo(p.yaw, way, hero.turn * dt * (0.4 + 0.6 * push) * clamp(0.45 + p.v * 0.4, 0.45, 1) * (leans ? 0.7 : 1) * (p.burst > 0 ? 0.75 : 1));
    const spin = around(before, p.yaw) / Math.max(dt, 0.001);
    p.bend = damp(p.bend, clamp(spin * 0.2, -0.26, 0.26), 2.6, dt);
    bank = clamp(-spin * 0.3, -0.35, 0.35);
    want *= clamp(1.35 - Math.abs(around(p.yaw, way)) * 0.35, 0.55, 1);
  } else p.bend = damp(p.bend, 0, 2, dt);
  p.roll = damp(p.roll, leans ? LEAN * p.side : bank, p.state === 'attack' || p.burst > 0 ? 6 : 1.7, dt);
  p.v = damp(p.v, want, p.state === 'attack' ? 13 : want > p.v ? (p.burst > 0 ? 4.5 : 1.6) : push < 0.05 ? 0.3 : 1, dt); // eslint-disable-line no-nested-ternary
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (p.hook) fight(p, dt, push);
  let h = land.height(p.x, p.z);
  if (h > hero.shallow) { // back to where there is water under the belly
    const [sx, sz] = land.slope(p.x, p.z, 1.5);
    const steep = Math.hypot(sx, sz) || 1;
    const k = clamp((h - hero.shallow) / steep, 0, 4 * dt + p.v * dt);
    p.x -= (sx / steep) * k;
    p.z -= (sz / steep) * k;
    h = land.height(p.x, p.z);
  }
  p.h = h;
  // how deep: down over the sand while it searches, level with its prey, or some way above the ground. Without speed it sinks: it has no bladder full of gas
  const tilt = clamp(Math.abs(p.roll) / LEAN);
  const floor = Math.min(h + lerp(0.4, 0.75, tilt) * p.size, sea - 0.2);
  const top = Math.max(floor, sea - 0.55);
  const chased = p.state === 'attack' ? p.prey : p.target ?? (p.burst > 0 ? p.ahead : null);
  let y = h + clamp((sea - h) * 0.4, 0.9, 2.6);
  if (seeks || p.v < 0.45) y = floor;
  if (chased?.alive) y = p.lays || (chased.buried && !(p.y - h < 1.2)) ? floor : chased.y;
  y = clamp(y, floor, top);
  const quick = p.state === 'attack' || p.burst > 0 ? 3.4 : 1.1;
  p.vy = damp(p.vy, clamp((y - p.y) * 2, -quick, p.v < 0.45 ? 0 : quick), 3, dt);
  p.y = clamp(p.y + p.vy * dt, floor - 0.02, Math.max(top, p.y));
  p.under = p.y < sea - 0.42;
  p.pitch = damp(p.pitch, clamp(-Math.atan2(p.vy, Math.max(p.v, 1.4)), -0.6, 0.6), 3, dt);
  if (p.state === 'attack') { life.advance(p, dt / life.length(p, p.clip)); return; }
  life.play(p, p.hook ? 'fight' : p.burst > 0 ? 'rush' : seeks && p.v > 0.2 ? 'search' : 'move'); // eslint-disable-line no-nested-ternary
  const { speed, seconds } = life.herd.kinds[p.id].head.clips[p.clip];
  life.advance(p, (dt / seconds) * (speed ? clamp(p.v / (speed * p.size), 0.35, 1.7) : 1));
}

/** Water has to stream over its gills. Swimming gives strength, most of all on its side; standing still, a fight or shallow water takes it. */
function needs(p, dt) {
  const { hero, life } = p;
  const strands = p.h > -1.45;
  const stops = p.v < 0.5 && p.state !== 'pin' && p.state !== 'attack';
  const flow = leaning(p) ? 1 / 15 : 1 / 150;
  p.breath = Math.min(1, p.breath + dt * (p.hook ? -1 / 21 : strands ? -1 / 26 : stops ? -1 / 34 : p.state === 'pin' ? 0 : flow)); // eslint-disable-line no-nested-ternary
  if (leaning(p) && !p.hook) { p.food = Math.min(1, p.food + dt * hero.hunger * life.hunt.level.need * 0.4); p.leaned = (p.leaned ?? 0) + dt; }
  if (strands) p.on('shallow');
  if (p.breath <= 0) { p.breath = 0.4; p.lose(strands ? 'strand' : 'still'); }
  if (p.spent) p.heal = 0;
  feels(p, dt);
  baits(p, dt);
  p.sniff = (p.sniff ?? 0) - dt;
  if (p.sniff <= 0) { p.sniff = 0.25; smell(p); }
}

function born(p) {
  Object.assign(p, { breath: 1, lean: false, side: 1, stings: 0, wait: 34, bait: null, hook: null });
  const { life } = p;
  // rays are what it looks for: one more of them lives round it, and tarpon pass by
  [['southern_stingray', 2], ['atlantic_tarpon', 3]].forEach(([id, count]) => {
    const f = life.byId[id];
    if (f) f.count = Math.max(f.count, count); else { life.byId[id] = { id, count, plenty: 1 }; life.fauna.push(life.byId[id]); }
  });
  // it has no voice: the third button lays it on its side and back again
  p.call = () => {
    if (p.state !== 'free' || p.hook) return false;
    p.lean = !p.lean;
    if (p.lean) { p.side *= -1; p.over = 0; }
    p.on(p.lean ? 'lean' : 'level');
    return true;
  };
}

/** A visitor lets it go: the ray under its head comes free, and the line goes with the boat. */
function quit(p) {
  Object.assign(p, { state: 'free', hook: null, bait: null });
  hide(p);
}

// ---- what is heard and said ----
function heard(what, data, p, game) {
  const { sound, effects, follow, ui, ring, tell, buzz, fed, g } = game;
  const { x, z } = head(p);
  const cloud = (size, n) => { effects.silt(x, p.h, z, size, n); };
  const swish = (loud) => sound.burst({ type: 'lowpass', from: 320, to: 90, long: 0.7, loud, attack: 0.08 });
  if (what === 'burst') { swish(0.6); effects.bubbles(p.x, p.y, p.z, 0.6, 6); if (p.y - p.h < 1) cloud(1.1, 4); } else if (what === 'attack') swish(0.35); else if (what === 'pin') {
    sound.burst({ type: 'lowpass', from: 260, to: 60, long: 0.4, loud: 0.8 });
    cloud(1.7, 9);
    follow.shake = 0.7;
    buzz(50);
    tell('pin', 'Your wide head holds the ray down. Wait until it lies still, then bite.', { long: 5500 });
  } else if (what === 'press') { cloud(0.9 * (1.2 - p.pressed), 1); sound.burst({ type: 'lowpass', from: 300, to: 140, long: 0.12, loud: 0.3 * (1.2 - p.pressed) }); } else if (what === 'slip') {
    cloud(1.4, 6);
    swish(0.5);
    ui.hint('Too early! The ray twisted free. Hold it until it lies still.', { long: 4200 });
  } else if (what === 'eat') {
    sound.snap();
    sound.eat();
    buzz(35);
    if (data.y - p.h < 1.4) cloud(2, 10); else effects.bubbles(x, p.y, z, 0.4, 8);
    follow.shake = 0.8;
    if (data.s.id === 'southern_stingray' && Math.random() < 0.6) { p.stings += 1; if (p.stings === 1) setTimeout(() => ui.hint('A sting stuck in your mouth. It does not seem to bother you. People found a great hammerhead with about fifty of them.', { long: 7000 }), 2600); }
    fed(data);
  } else if (what === 'miss') { swish(0.25); if (p.y - p.h < 1) cloud(1.2, 5); } else if (what === 'weak') tell(`weak${g.day}`, 'No strength for a burst. Swim calmly, best on your side.'); else if (what === 'lean') { swish(0.2); tell('lean', 'On your side you glide with less effort. Your strength comes back faster, and you get hungry more slowly. But you turn wider and feel less.', { long: 7500 }); } else if (what === 'level') swish(0.15); else if (what === 'smell') {
    if (data.bait) tell(`bait${g.day}`, 'Something smells wonderful, better than any ray. Look up before you bite.', { long: 6000 }); else tell('smell', 'A smell in the water! It drifts with the current. Follow the thread to where it comes from.', { long: 6000 });
  } else if (what === 'felt') { tell('felt', 'Faint rings in the sand: a ray hides there. It cannot hide its electricity from you.', { long: 5500 }); if (!(data.told > 0)) { data.told = 1; sound.tone(96, 88, 0.5, 0.12); buzz(15); } } else if (what === 'shallow') tell(`shallow${g.day}`, 'Too shallow! You could strand here. Turn to deeper water.', { bad: true }); else if (what === 'hook') { // eslint-disable-line no-param-reassign
    sound.hurt();
    follow.shake = 1.2;
    buzz([60, 40, 60]);
    ui.hint('A hook! Tap Pull again and again to break the line before your strength is gone.', { bad: true, long: 6500 });
  } else if (what === 'tug') { follow.shake = 0.6; swish(0.5); buzz(20); effects.bubbles(x, p.y, z, 0.3, 4); if (p.y > -1.2) ring(x, z, 0.8, -0.05); } else if (what === 'loose') { sound.chime(1); ui.hint('The line broke! You are free, but tired. A fight on a hook weakens a hammerhead for a long time. Eat and swim on your side.', { long: 7500 }); } else if (what === 'cut') ui.hint('They saw your tall fin and cut the line close to the hook, as they should. Great hammerheads are protected in Florida. But you are worn out today. A second long fight would kill you.', { long: 9000 }); else if (what === 'hurt' && ['hook', 'still', 'strand'].includes(data.why)) {
    sound.hurt();
    follow.shake = 1;
    buzz(120);
    if (p.alive && data.why !== 'hook') ui.hint({ still: 'You stood still for too long. Water must stream over your gills. Swim!', strand: 'You nearly stranded. Swim to deep water!' }[data.why], { bad: true });
  } else return false;
  return true;
}

function show(dt, p, game) {
  draw(dt, p, game);
  const { ui, tell, g, follow } = game;
  if ((p.clip === 'search' || p.state === 'pin') && follow.free > 1.2) follow.tilt = damp(follow.tilt, 0.32, 1.2, dt); // from higher up, to see the sand before its head
  ui.free(p.state === 'pin' ? p.pressed : 0);
  if (p.hook) ui.ready(1 - p.hook.holds);
  if (p.breath < 0.3) tell(`air${g.day}`, p.v < 0.6 ? 'You are getting weak. You must keep swimming to breathe.' : 'Your strength is low. Swim calmly on your side to get it back.', { bad: true });
  if (g.day === 1 && p.v < 0.5 && p.state === 'free' && p.t > 5) tell('sink', 'You sink! A shark has no swim bladder. Only swimming keeps it up.');
  if (g.story?.goal?.kind === 'eat' && p.t > 60) tell('eyes', 'Your eyes sit at the two ends of your head. Hammerheads see almost all the way round.', { long: 5500 });
}

const edge = ({ player: p }) => p.h > EDGE[0] - 0.4 && p.h < EDGE[1] + 0.8;

export default {
  name: 'Great hammerhead', size: 0.9, main: ['bite', 'Bite'], back: 6.3, up: 1.5, look: 0.1, gap: 0.35, sea: true, shallow: -1.05,
  land: SLOW, water: 2.4, turn: 1.15, reach: 2.1, lunge: 2.4, cone: 0.85, width: 0.4,
  clip: 'bite', hit: 0.41, over: 0.95, meal: 0.62, hunger: 1 / 290, near: { all: 1, soar: 1, southern_stingray: 1.7, spotted_eagle_ray: 1.4, atlantic_tarpon: 1.5, nassau_grouper: 3.5, nurse_shark: 1.7 }, // what it hunts is far apart
  front: 1.7, thick: 0.45, wide: 1.3, push: 0.5, wake: 0, mouth: () => [1.5, -0.16, 0.4], brings: ['atlantic_tarpon'], alone: true, // nobody hunts a grown one, except people
  lives: 'Feels rays through the sand, holds them down with its head, never stops swimming.',
  changed: 'A great hammerhead feels electricity only from very close, and nobody can see it. In the game the sense reaches farther and shows as rings in the sand, and a smell shows as a thread.',
  fears: 'Fishing hooks, motor boats and shallow water', flight: 'Dive and swim away!',
  begin: 7.5, bed: [20, 6], keen: 3, mate: { far: [30, 55], gap: 3.6, size: 1.02 },
  plan: (n) => [
    eat(n, `Find ${n} meals`, 'Rays hide in the sand between the corals. Hold Search to swim low and slowly, and look for faint rings.'),
    { kind: 'chase', need: 1, text: 'Catch a tarpon', hint: 'Tarpon gather in the Keys in spring, and great hammerheads follow them. Come close, then use a burst. It costs strength.', nice: 'Fast as silver' },
    mate('Meet another great hammerhead', 'You swim alone most of the time. Most sharks mate close to the bottom, but great hammerheads were seen mating near the surface. Swim to the mark.', 'Two tall fins'),
    bed('Glide into the night', 'Nobody knows how a great hammerhead sleeps. When it is dark, lean on your side and glide slowly along the outer edge of the reef.'),
  ],
  ends: {
    hook: () => ['The fight on the hook was too long', 'Great hammerheads fight so hard that many die after they were let go. Whoever hooks one should cut the line at once and leave it in the water.'],
    still: () => ['You stopped swimming', 'Water must stream over the gills of a great hammerhead. It swims all its life, by day and by night.'],
    strand: () => ['You stranded in shallow water', 'Great hammerheads follow rays onto shallow flats. There they can strand or tire, so they need open, quiet water around them.'],
    boat: () => ['A motor boat hit you', 'Near the surface sharks, turtles and manatees cannot always get out of the way. Slow boats give them time to dive.'],
  },
  icons: {
    search: '<path d="M4 6c0-2 2-2.500 3-1.500 3 1 7 1 10 0C18 3.500 20 4 20 6s-2 2.500-3 2H7C6 8.500 4 8 4 6zM8 12.500c2.500 1.500 5.500 1.500 8 0M6 16c3.700 2.200 8.300 2.200 12 0M4 19.500c5 2.800 11 2.800 16 0"/>',
    pin: '<path d="M4 6c0-2 2-2.500 3-1.500 3 1 7 1 10 0C18 3.500 20 4 20 6s-2 2.500-3 2H7C6 8.500 4 8 4 6zM12 9.500v5M9 12l3 3 3-3M3 19c5-2.500 13-2.500 18 0"/>',
    lean: '<path d="M3 15c5-6 12-7 18-3-5 4-12 6-18 3zM10 9L7 3l7 5M19 17a8 8 0 0 1-7 4M12 21l2-2M12 21l2 1.500"/>',
  },
  born,
  press,
  steer,
  sense,
  needs,
  quit,
  heard,
  show,
  buttons(p) {
    const ray = RAYS.includes(p.target?.s?.id) && low(p.target);
    const set = { main: ['bite', 'Bite', { want: Boolean(p.target && !p.target.bait) }], second: ['run', 'Burst', { off: p.breath < 0.22 }], extra: ['lean', p.lean ? 'Level' : 'Lean', { want: !p.lean && p.breath < 0.4, off: p.state !== 'free' }] };
    if (p.hook) return { main: ['bite', 'Bite', { off: true }], second: ['run', 'Pull', { want: true }], extra: ['lean', 'Lean', { hidden: true }], ready: 1 - p.hook.holds };
    if (p.state === 'pin') set.main = ['bite', 'Bite', { want: p.pressed >= 0.6 }];
    else if (ray) set.main = ['pin', 'Pin', { want: true }];
    else if (!p.target) set.main = ['search', 'Search'];
    return set;
  },
  goals: {
    chase: {
      step(story) { const { player: p } = story; if (p.caught > 0) { p.caught = 0; story.did('chase'); } },
      mark({ player: p, life }) { const c = life.all.filter((o) => o.s.id === 'atlantic_tarpon').sort((a, b) => near(p, a) - near(p, b))[0]; return c && near(p, c) > 9 ? { x: c.x, y: c.y + 0.4, z: c.z } : null; },
    },
    // it joins without a call, and swims at the same depth until the two part
    mate: { step({ player, life, mate: m }) { if (m && near(player, m) < 9) Object.assign(m, { follow: player, gap: 3.6, deep: clamp(player.y / Math.min(life.land.height(m.x, m.z), -1), 0.1, 0.9) }); } },
    bed: { mark: (story) => { const { player: p, life } = story; if (edge(story)) { story.spot = null; return null; } story.spot ??= life.land.find(life.rnd, p.x, p.z, 0, 120, (h) => h > EDGE[0] && h < EDGE[1], 400); return story.spot && { x: story.spot.x, y: -3, z: story.spot.z }; } }, // eslint-disable-line no-param-reassign
  },
  rests: (story) => { const { player: p } = story; return edge(story) && leaning(p) && p.v > 0.4 && p.v < 2 && !p.hook; },
  lessons: { reef: ['Sharks change a reef without a bite', 'On protected reefs in Belize, where reef sharks are common, scientists saw fewer southern stingrays on the outer reef. The sharks had probably not eaten them: the rays stayed on shallow flats, where they are safer. When sharks come back, a whole reef can change.', 'southern_stingray'] },
};
