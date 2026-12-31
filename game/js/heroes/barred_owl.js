// The barred owl hunts by ear, in the dark, without a sound: it sits, turns its head until it knows where the rustling comes from, and drops on it.
import { U } from '../light.js';
import { around, clamp, damp, inText, smooth, turnTo } from '../util.js';
import { limbs } from '../ways/trees.js';
import { bed, eat } from './goals.js';
import { hold } from './osprey_family.js';
import { guess, listen, mark, quiet, see } from './owl_ears.js';
import { face, home, look, pair, repel, settle, world } from './owl_family.js';

const RAT = 'marsh_rice_rat';
const DEEP = -0.2; // m of water it can stand in
const wings = (p) => p.life.herd.kinds.barred_owl_flying.head.clips;
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const held = { think: () => true, step() {} };
const still = (p) => !p.air && p.state !== 'swoop';

// ---- hearing ----
/** What it could strike at: only what lies near the top of the water, and on the ground or low plants. */
const fits = (p, c) => p.can(c) && c.y > -0.34 && !c.air && c.y - Math.max(c.h, 0) < 0.8;

function sense(p) {
  if (p.fish) { p.last = null; return; }
  const way = p.air ? p.yaw : p.face;
  let best = -1e9;
  const weigh = (c, k) => { const d = near(c, p); if (d > 34) return; const v = k - (Math.abs(around(way, Math.atan2(c.x - p.x, c.z - p.z))) / Math.PI) * 1.1 - d * 0.012 + (c === p.last ? 0.12 : 0); if (v > best) { best = v; p.target = c; } };
  p.life.all.forEach((c) => { if (c.sure > 0.3 && fits(p, c)) weigh(c, c.sure); });
  if (p.coon?.alive && p.coon.state !== 'flee') { p.coon.said = p.coon; weigh(p.coon, 1.3); }
  p.last = p.target;
  if (p.target) p.target.glow = smooth(0.5, 0.95, p.target.sure);
}

// ---- the strike ----
function strike(p) {
  const c = p.target;
  if (!c) { p.on('deaf'); return; }
  p.gap = near(c.said, p);
  Object.assign(p, { state: 'swoop', t: 0, prey: c, aimAt: guess(p, c), lean: { x: 0, z: 0 }, yaw: p.air ? p.yaw : p.face, twist: 0, v: Math.max(p.v, 2.6), vy: p.air ? p.vy : 0.5, air: true, perch: null, down: null, bold: c.sure, clip: 'move', mix: 0, phase: 0 });
  p.on('swoop', c);
}

function take(p, c) {
  const heavy = c.s.id === 'marsh_rabbit';
  Object.assign(c, { s: { ...c.s, way: held }, keep: true, state: 'held', glow: 0, goal: null, prey: null, sure: 0 });
  p.life.play(c, 'idle');
  p.fish = { c, kg: heavy ? 1 : 0.1, heavy, t: 0 };
}

const stand = (p) => { Object.assign(p, { air: false, perch: null, y: Math.max(p.h, DEEP - 0.1), v: 0, vy: 0, pitch: 0, roll: 0, face: p.yaw, twist: 0, clip: 'idle', mix: 0, phase: 0 }); };
const rise = (p, up = 0.9) => { Object.assign(p, { state: 'free', air: true, up, vy: 2, v: Math.max(3, p.v * 0.6), clip: 'move', mix: 0, idle: 0, scan: 0 }); };

/** Its feet come down where the sound was. */
function touch(p) {
  const { life, prey } = p;
  p.h = p.land.height(p.x, p.z);
  p.prey = null;
  if (prey === p.coon && p.coon) {
    if (near(prey, p) < 1.5 && Math.abs(prey.y - p.y) < 1.6) { repel(p, prey); p.on('drove', prey); } else p.on('miss', { bold: 1 });
    rise(p, 1.2);
    return;
  }
  const wide = (c) => near(c, p) - Math.max(...(life.herd.kinds[c.s.id]?.head.size ?? [0.1])) * c.size * 0.3;
  const wet = p.h < DEEP;
  const got = life.all.filter((c) => fits(p, c) && !(wet && c.s.id === 'marsh_rabbit') && wide(c) < 0.42 && Math.abs(c.y - p.y) < 0.8).sort((a, b) => (b === prey) - (a === prey) || wide(a) - wide(b))[0];
  if (wet || p.h < -0.03) p.on('wet', p);
  if (got) take(p, got);
  life.all.forEach((c) => { if (c !== got && p.can(c) && near(c, p) < 3.5) life.flee(c, p); });
  if (wet) rise(p); else { stand(p); p.state = 'free'; }
  if (got) p.on('catch', got); else p.on('miss', { bold: p.bold, fled: prey?.alive && near(prey, p) < 2.5 });
}

function swoop(p, dt, way, push, input) {
  const { life, prey, aimAt, lean } = p;
  if (input.took('second')) { rise(p); p.on('pull'); return; }
  const c = prey?.alive && !prey.keep ? prey : p.coon?.alive && prey === p.coon ? prey : null; // eslint-disable-line no-nested-ternary
  if (c) { // it still listens on the way, and corrects itself
    const g = c === p.coon ? c : guess(p, c);
    const k = 1 - Math.exp(-5 * dt);
    aimAt.x += (g.x + lean.x - aimAt.x) * k; aimAt.y += (g.y - aimAt.y) * k; aimAt.z += (g.z + lean.z - aimAt.z) * k;
  }
  if (way !== null) { lean.x += Math.sin(way) * push * 1.6 * dt; lean.z += Math.cos(way) * push * 1.6 * dt; if (!c) { aimAt.x += Math.sin(way) * push * 1.6 * dt; aimAt.z += Math.cos(way) * push * 1.6 * dt; } }
  const d = near(aimAt, p);
  const before = p.yaw;
  if (d > 0.25) p.yaw = turnTo(p.yaw, Math.atan2(aimAt.x - p.x, aimAt.z - p.z), 5.5 * dt);
  const off = Math.abs(around(p.yaw, Math.atan2(aimAt.x - p.x, aimAt.z - p.z)));
  p.v = damp(p.v, Math.min(8.4, 1 + d * 2.4) * (d > 0.3 ? clamp(1.3 - off, 0.15, 1) : 1), d < 2 ? 7 : 2.4, dt);
  const over = aimAt.y + 0.02 + 0.9 * smooth(1.2, 5, d);
  p.vy = damp(p.vy, clamp((over - p.y) / Math.max(d / Math.max(p.v, 1.4), 0.12), -7.5, 2.5), 7, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.y += p.vy * dt;
  if (d > 1.2 && p.y < 14) p.land.clearOf(p, 0.26);
  p.h = p.land.height(p.x, p.z);
  const floor = Math.max(p.h, 0) + 0.02;
  p.swerve = damp(p.swerve ?? 0, Math.abs(around(before, p.yaw)) / Math.max(dt, 0.001), 5, dt);
  p.roll = damp(p.roll, clamp((-around(before, p.yaw) / Math.max(dt, 0.001)) * 0.3, -0.7, 0.7), 5, dt);
  p.pitch = damp(p.pitch, d < 1.8 ? -0.25 : clamp(-p.vy * 0.11, -0.3, 0.7), 6, dt);
  const clip = d < 2 ? 'strike' : p.t < 0.75 ? 'move' : 'idle'; // eslint-disable-line no-nested-ternary
  life.play(p, clip, clip === 'strike' && p.clip !== 'strike' ? 0 : null, clip === 'strike');
  life.advance(p, dt / wings(p)[p.clip].seconds);
  if ((d < 0.28 && p.y < aimAt.y + 0.3) || p.y <= floor || p.t > 7) { p.y = Math.max(p.y, floor); touch(p); }
}

// ---- on the wing ----
/** Everything it can land on: bare limbs, the posts of a boardwalk, the hollow, and the branches of its young. */
function seats(p, reach) {
  const { life, home: { lip, nests } } = p;
  const list = [...limbs(life, p.x, p.z, reach), ...(life.land.rails ?? []).filter((s) => near(s, p) < reach && !life.people?.some((w) => near(w, s) < 6))].filter((s) => s.y - Math.max(p.land.height(s.x, s.z), 0) > 0.6);
  if (lip && near(lip, p) < reach + 8) list.push(lip);
  nests.forEach((n, i) => { const at = list.findIndex((s) => near(s, n.seat) < 0.1); const seat = { ...n.seat, young: p.young?.[i] ?? null }; if (at >= 0) list[at] = seat; else if (near(seat, p) < reach + 8) list.push(seat); });
  return list;
}

/** The best of them ahead of it: with food the young come first, in the morning the hollow. */
function roost(p, way) {
  const dir = way ?? p.yaw;
  let best = null;
  let most = 1e9;
  seats(p, 17).forEach((s) => {
    const gap = near(s, p);
    const up = s.y - p.y;
    if (gap < 0.8 || up > 1.4 + gap * 0.55 || -up > 2.5 + gap * 0.9) return;
    const off = Math.abs(around(dir, Math.atan2(s.x - p.x, s.z - p.z)));
    if (off > (way === null ? 1.5 : 0.8)) return;
    const wanted = (s.young && p.fish && p.task === 'feed') || (s.hollow && p.task === 'bed') || (p.task === 'duet' && p.mate && near(s, p.mate) < 9);
    const k = gap + off * 7 + Math.abs(up) * 0.5 - (wanted ? 14 : 0) + (p.left && near(s, p.left) < 0.1 ? 5 : 0);
    if (k < most) { most = k; best = s; }
  });
  return best;
}

function land(p, spot) {
  Object.assign(p, { air: false, perch: spot, left: spot, down: null, seat: null, clip: 'idle', mix: 0, phase: 0, v: 0, vy: 0, swerve: 0, face: p.yaw, twist: 0 });
  p.on('perch', spot);
}

function fly(p, dt, way, push, input) {
  const { life, land: ground } = p;
  const load = p.fish?.kg ?? 0;
  p.up = Math.max(0, (p.up ?? 0) - dt);
  const beat = input.held.second || p.up > 0;
  p.scan = (p.scan ?? 0) - dt;
  if (p.scan <= 0) { p.scan = 0.2; p.seat = roost(p, way); }
  p.idle = way === null ? (p.idle ?? 0) + dt : 0;
  if (beat && p.up <= 0) p.down = null;
  if (p.down) {
    p.late += dt;
    const wrong = way !== null && push > 0.5 && near(p.down, p) > 2.5 && Math.abs(around(way, Math.atan2(p.down.x - p.x, p.down.z - p.z))) > 1.2;
    p.off = wrong ? p.off + dt : 0;
    if (p.off > 0.35 || p.late > 8) p.down = null;
  } else if (p.idle > 0.8 && !beat && p.seat) Object.assign(p, { down: p.seat, late: 0, off: 0 }); // whoever lets go of the stick lands on the next branch
  const spot = p.down;
  const floor = Math.max(p.h, 0);
  let [want, climb, turn, to] = [(beat ? 6.6 : 7.4) * (way === null ? 0.74 : 0.8 + 0.2 * push) - load, beat ? 3 - load : -0.45 - load * 0.3, 2.7, way];
  if (p.sick > 0) { want *= 0.75; climb -= 0.5; }
  if (beat && p.rest < 0.05) climb = Math.min(climb, 0.6);
  if (spot) {
    const gap = near(spot, p);
    want = Math.min(7, 1.2 + gap * 0.75);
    climb = clamp((spot.y + 0.12 - p.y) * Math.max(1.3, p.v / Math.max(gap, 0.7)), -5.5, 3.6);
    turn = 4.8;
    to = Math.atan2(spot.x - p.x, spot.z - p.z);
    want *= clamp(1.35 - Math.abs(around(p.yaw, to)) * 0.6, 0.3, 1);
    if (gap < 0.6 && Math.abs(spot.y - p.y) < 0.7) { land(p, spot); return; }
  } else {
    const settles = p.idle > 1.4 && !p.seat && p.h > DEEP && !beat; // nothing to sit on: down to the ground
    const ahead = Math.max(floor, ground.height(p.x + Math.sin(p.yaw) * p.v * 0.6, p.z + Math.cos(p.yaw) * p.v * 0.6));
    const low = ahead + 1.5;
    if (settles) { want = 3; climb = -1.4; if (p.y < floor + 0.12) { stand(p); p.on('land'); return; } } else if (p.y < low + 0.6) climb = Math.max(climb, (low + 0.6 - p.y) * 1.8);
    if (p.y > 25) climb = Math.min(climb, 0);
  }
  p.vy = damp(p.vy, climb, spot ? 5 : 2.4, dt);
  p.v = damp(p.v, want, spot ? 3.4 : 1.7, dt);
  const before = p.yaw;
  if (to !== null) p.yaw = turnTo(p.yaw, to, turn * dt * (spot ? 1 : 0.4 + 0.6 * push));
  const spin = around(before, p.yaw) / Math.max(dt, 0.001);
  p.swerve = damp(p.swerve ?? 0, Math.abs(spin), 5, dt);
  p.roll = damp(p.roll, clamp(-spin * 0.34, -0.8, 0.8), 4, dt);
  p.pitch = damp(p.pitch, clamp(-p.vy * 0.08, -0.35, 0.4) - (spot && near(spot, p) < 3 ? 0.35 : 0), 4, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.y = Math.max(p.y + p.vy * dt, floor + 0.1);
  if (p.y < 15 && !(spot && near(spot, p) < 2.6)) ground.clearOf(p, 0.3);
  const beats = beat || climb > 0.6 || Math.sin(life.time * 1.3) > (load ? -0.2 : 0.35);
  const clip = spot && near(spot, p) < 2.6 ? 'brake' : beats ? (p.fish ? 'haul' : 'move') : p.fish ? 'carry' : 'idle'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  const was = p.phase;
  life.advance(p, dt / wings(p)[clip].seconds);
  if (p.phase < was && (clip === 'move' || clip === 'haul')) p.on('flap', clip);
}

function takeOff(p) {
  if (p.state !== 'free') return;
  if (p.fish?.heavy) { p.on('heavy', p.fish.c); return; }
  Object.assign(p, { yaw: p.face, twist: 0, left: p.perch, air: true, perch: null, vy: 2, v: 3.2, up: 0.55, clip: 'move', mix: 0, phase: 0, scan: 0, idle: 0, down: null, seat: null });
  p.on('fly');
}

// ---- on a branch and on the ground ----
/** Swallows a small animal whole, or tears up a big one; or gives it to the young. */
function meal(p) {
  const { life, fish: { c } } = p;
  const eats = p.state === 'eat';
  const long = eats ? 2.8 : 1.5;
  c.whole ??= c.size;
  const { young } = p.perch ?? {};
  const up = smooth(0.35, 0.9, p.t / long);
  const s = eats || !young ? { x: p.x + Math.sin(p.face) * 0.1, y: p.y + 0.06 + 0.26 * up, z: p.z + Math.cos(p.face) * 0.1 } : { x: young.x, y: young.y + 0.24, z: young.z };
  const k = eats ? 1 : smooth(0.1, 0.7, p.t / long);
  Object.assign(c, { x: p.x + (s.x - p.x) * k, y: p.y + 0.03 + (s.y - p.y - 0.03) * k, z: p.z + (s.z - p.z) * k, yaw: p.face + 1.3, pitch: eats ? -0.9 * up : 0, roll: 0, size: c.whole * (1 - smooth(0.62, 1, p.t / long)) });
  if (p.t < long) return;
  life.eaten(c, p);
  Object.assign(p, { fish: null, state: 'free' });
  if (c.ill) { if (eats) p.sick = 16; p.on(eats ? 'poison' : 'badgift', c); }
  if (eats) { p.food = Math.min(1, p.food + c.s.feed * 0.75); p.on('eat', c); return; }
  Object.assign(young, { meal: 2.4, full: 45 });
  if (c.ill) return;
  Object.assign(p, { given: (p.given ?? 0) + 1, brought: (p.brought ?? 0) + 1, food: Math.min(1, p.food + 0.1) });
  if (p.given === 1) p.fed = 3.5; // the first one of the night makes a young one so lively that it slips
  p.on('fed', c);
}

function calm(p, dt) {
  const { life, state } = p;
  if (p.fish && (state === 'eat' || state === 'feed')) meal(p); else if (state === 'eat' || state === 'feed') p.state = 'free'; else if (p.fish) Object.assign(p.fish.c, { x: p.x + Math.sin(p.yaw) * 0.05, y: p.y + 0.015, z: p.z + Math.cos(p.yaw) * 0.05, yaw: p.yaw + 1.2, pitch: 0, roll: 0.3 }); // it stands on its catch
  const clip = { sleep: 'sleep', call: 'call', eat: 'eat', feed: 'eat' }[p.state] ?? 'idle';
  if (clip === 'eat' && p.clip !== 'eat') life.play(p, 'eat', 0.17, true); // from the moment when it lifts its foot
  else life.play(p, clip);
  life.advance(p, (dt * (clip === 'eat' ? 1.45 : 1)) / life.length(p, clip));
}

function sit(p, dt, way, push) {
  const { perch } = p;
  const k = 1 - Math.exp(-9 * dt);
  p.x += (perch.x - p.x) * k; p.y += (perch.y - p.y) * k; p.z += (perch.z - p.z) * k;
  Object.assign(p, { v: 0, vy: 0, swerve: 0, bend: 0, pitch: damp(p.pitch, 0, 7, dt), roll: damp(p.roll, 0, 7, dt) });
  if (perch.hollow) { const d = clamp(around(p.yaw, perch.face), -2 * dt, 2 * dt); p.yaw += d; p.twist -= d; } // its back to the hole
  if (p.state === 'sleep' || p.state === 'eat') { const d = clamp(p.twist, -3 * dt, 3 * dt); p.twist -= d; p.face = p.yaw + p.twist; } else if (way !== null && push > 0.15 && p.state === 'free') look(p, way, 2.5 * push * dt);
  if (perch.young && (p.fish || p.state === 'feed')) look(p, Math.atan2(perch.young.x - p.x, perch.young.z - p.z), 3 * dt);
  calm(p, dt);
}

function steer(p, dt, way, push, input) {
  p.h = p.land.height(p.x, p.z);
  if (p.state === 'swoop') swoop(p, dt, way, push, input); else if (p.perch) sit(p, dt, way, push); else if (p.air) fly(p, dt, way, push, input); else if (p.y > Math.max(p.h, 0) + 0.6) p.perch = { x: p.x, y: p.y, z: p.z }; else if (p.fish || ['eat', 'sleep'].includes(p.state)) { Object.assign(p, { v: 0, y: p.h }); calm(p, dt); } else { p.walk(dt, way, push); face(p, -p.twist); }
  if (p.state !== 'free') input.took('main');
  if (p.fish && p.air) { p.fish.t += dt; hold(p.fish.c, p, 0.09, -0.03); }
}

function main(p) {
  if (p.air) {
    if (p.target && p.focus > 0.45 && !p.down) strike(p); else if (p.seat && !p.down) Object.assign(p, { down: p.seat, late: 0, off: 0 }); else p.down = null;
  } else if (p.fish) { Object.assign(p, { state: feeds(p) ? 'feed' : 'eat', t: 0 }); p.on('meal'); } else strike(p); // eslint-disable-line no-use-before-define
}
const feeds = (p) => Boolean(p.perch?.young) && p.perch.young.state === 'idle' && !(p.task === 'eat' && p.food < 0.5);

/** Leaves a sick rat where it is. */
function leave(p) { const { c } = p.fish; p.fish = null; c.s = { ...c.s, way: { think: () => true, step(life, k, dt) { k.lies = (k.lies ?? 0) + dt; if (k.lies > 12) { k.alive = false; life.all.splice(life.all.indexOf(k), 1); } } } }; c.state = 'left'; p.wise = true; p.on('left', c); }

// ---- the night ----
/** The voice: it marks the forest, the mate answers, and side by side the two sing together. */
function sing(p) {
  const { mate } = p;
  if (!mate?.alive || mate.goal) return;
  if (near(mate, p) < 13 && !p.dueted) {
    Object.assign(p, { callFor: 6.6, dueted: 1 });
    Object.assign(mate, { sing: 6.4, wait: 0 });
    p.on('duet', mate);
  } else if (mate.sing <= 0 || !mate.sing) { mate.wait = p.callFor + 0.4; mate.answered = true; }
}

function needs(p, dt) {
  // nobody hears it come, and few see it
  p.seen = { swoop: 0.13 }[p.state] ?? (p.air ? 0.3 : p.perch ? 0.1 : 0.16 + 0.25 * clamp(p.v / 0.4)); // eslint-disable-line no-nested-ternary
  if (p.state !== 'eat' && p.state !== 'feed') listen(p, dt);
  p.focus = p.target ? clamp(p.target.sure ?? 0) : 0;
  if (p.state === 'call') { if (!p.sings) { p.sings = true; sing(p); } } else p.sings = false;
  world(p, dt);
}

const spotOf = (s, up = 0.7) => ({ x: s.x, y: s.y + up, z: s.z });
const count = (story, key, kind) => { const { player: p } = story; if (p[key] > 0) { p[key] -= 1; story.did(kind); } };
/** The hungrier of the young that sits on its branch. */
const beggar = (p) => (p.young ?? []).filter((c) => c.state === 'idle').sort((a, b) => a.full - b.full)[0];
const start = (story, kind) => { const { player: p } = story; p.task = kind; p.night = story.day; };
/** After a long search it is told where to listen. */
const hunch = (story) => { const { player: p } = story; if (p.fish || p.target || (story.idle < 24 && p.food > 0.2)) return null; const c = p.life.all.filter((k) => fits(p, k) && k.state !== 'sleep' && near(k, p) < 70).sort((a, b) => near(a, p) - near(b, p))[0]; return c && near(c, p) > 9 ? spotOf(c, 0.4) : null; };

const goals = {
  eat: { step(story) { start(story, 'eat'); }, mark: hunch },
  feed: { step(story) { start(story, 'feed'); count(story, 'brought', 'feed'); }, mark(story) { const { player: p } = story; if (!p.fish || p.fish.heavy) return hunch(story); const c = beggar(p); return p.perch?.young || !c ? null : spotOf(c); } },
  duet: { step(story) { start(story, 'duet'); const { player: p } = story; if (!p.mate) pair(p); if (p.dueted && p.state !== 'call') { p.dueted = 0; story.did('duet'); const s = limbs(p.life, p.home.x, p.home.z, 24).filter((k) => k.y > 2 && k.y < 12 && !p.home.nests.some((n) => near(n.seat, k) < 2)).sort((a, b) => near(a, p.home) - near(b, p.home))[0]; if (s) Object.assign(p.mate, { goal: s, t: 14, v: 2, vy: 1 }); } }, mark({ player: p, idle }) { return p.mate?.answered && near(p.mate, p) > 11 && idle > 4 ? spotOf(p.mate) : null; } },
  bed: { step(story) { start(story, 'bed'); }, mark({ player: p }) { return p.perch && near(p, p.home) < 30 ? null : p.home.lip && spotOf(p.home.lip); } },
};

// ---- sounds and words ----
function heard(what, data, p, game) {
  const { g, guide, sound, effects, follow, ui, ring, tell, fed, buzz } = game;
  const side = (c, reach = 70) => { const d = Math.max(1, near(c, p)); return [clamp(d / reach, 0.05, 0.93), (-Math.cos(follow.view) * (c.x - p.x) + Math.sin(follow.view) * (c.z - p.z)) / d]; };
  const leaves = (loud, pan, n = 3) => { for (let i = 0; i < n; i += 1) sound.burst({ from: 2300 + Math.random() * 1500, to: 1300 + Math.random() * 500, q: 0.9, long: 0.05 + Math.random() * 0.05, loud: loud * (0.6 + 0.4 * Math.random()), wait: i * 0.075 + Math.random() * 0.04, pan }); };
  const say = {
    noise() {
      const [far, pan] = side(data.c, 38);
      const loud = 0.05 + 0.22 * data.loud;
      if (data.kind === 'rustle') leaves(loud, pan); else if (data.kind === 'splash') { sound.burst({ from: 760, to: 380, q: 2, long: 0.09, loud: loud * 1.2, pan }); sound.burst({ type: 'highpass', from: 2600, to: 1700, long: 0.12, loud: loud * 0.4, wait: 0.03, pan }); ring(data.c.x, data.c.z, 0.1, -0.012); } else sound.voice(data.c.s.id, clamp(far * 0.8 + 0.1), pan, { most: 1.7 });
      mark(p, 'wave', data.c, data.loud, data.d);
      if (data.c.sure > 0.72 && !data.c.named) { data.c.named = true; sound.tone(880, 1180, 0.1, 0.05, 0, 'sine'); }
      if (p.perch) tell('ears', 'You hear something move! The rings show where. Turn your head towards it, and keep still.', { long: 6000 });
    },
    deaf() { ui.hint(quiet(p) < 0.6 ? 'Wind and rain drown out the small noises. Sit still and be patient.' : p.perch ? 'You do not know yet where it is. Sit still, turn your head and listen.' : 'Nothing close by. Fly up to a branch and listen from there.', { long: 3600 }); }, // eslint-disable-line no-nested-ternary
    swoop() { tell('silent', 'The front edge of your wings is like a comb. It makes you silent.', { long: 4500 }); },
    wet() { sound.splash(0.4); effects.splash(p.x, 0, p.z, 0.4, 10); ring(p.x, p.z, 0.35, -0.05); },
    catch() {
      leaves(0.3, 0, 2); buzz([30, 40, 30]); sound.chime(2); game.meet(data.s.id);
      const word = data.ill ? 'It hardly ran. Something is wrong with it.' : p.fish.heavy ? 'Too heavy to carry. Eat it here.' : p.task === 'feed' ? 'Caught! Take it to your young.' : 'Caught! Tap Eat.'; // eslint-disable-line no-nested-ternary
      ui.find(data.s.id, word);
      if (data.ill) ui.hint('This rat is slow and weak. It may have eaten rat poison. Tap Drop to leave it.', { bad: true, long: 6500 });
    },
    miss() { sound.burst({ from: 900, to: 300, long: 0.1, loud: 0.2 }); if (!data) return; ui.hint(data.bold < 0.7 ? 'You struck too soon. Listen until the ring turns gold.' : data.fled ? 'It moved at the last moment. Even good owls miss.' : 'Just missed. Fly up and listen again.', { long: 3800 }); }, // eslint-disable-line no-nested-ternary
    drove() { sound.voice('raccoon', 0.2, 0, { most: 2 }); follow.shake = 0.5; buzz(60); effects.puff(data.x, data.y + 0.2, data.z, 0.5, 6); ui.hint('You drove the raccoon away!', { long: 3500 }); },
    pull() {},
    flap() {},
    fly() { if (p.fish && p.task === 'eat') tell('fish', 'You can carry it to a branch and eat there.', { long: 3500 }); },
    heavy() { ui.hint(`The ${inText(guide[data.s.id].name)} is too heavy to lift. Eat it here.`, { long: 3500 }); },
    land() { if (!p.fish) tell('ground', 'On the ground you can walk, and wade for crayfish. You hear more from a branch.', { long: 5000 }); },
    perch() {
      sound.burst({ from: 700, to: 300, long: 0.05, loud: 0.07 });
      if (data.young) { if (p.fish) ui.hint('Tap Feed.', { long: 2500 }); } else if (data.hollow) tell(`hollow${g.place.id}`, 'Your nest was in this hollow. A storm broke off a great limb long ago, and the wood inside rotted away.', { long: 6500 }); else tell('sit', 'Sit still. Every small noise becomes a ring.', { long: 4000 });
    },
    meal() { sound.burst({ from: 1700, to: 300, long: 0.08, loud: 0.2 }); },
    eat() { sound.eat(); effects.signs('spark', p.x, p.y + 0.45, p.z, 0.05, 4); fed(data); if (!data.ill) tell('whole', 'Small animals go down whole. Later you cough up the bones and fur as a pellet.', { long: 5500 }); },
    fed() { const c = p.perch?.young ?? p; sound.voice('barred_owl_young', 0.1, 0, { most: 1.4 }); effects.signs('heart', c.x, c.y + 0.55, c.z, 0.06, 4); ui.find(data.s.id, 'Shared with your young'); },
    beg() { const [far, pan] = side(data, 80); sound.voice('barred_owl_young', clamp(far + 0.12), pan, { most: 1.4 }); mark(p, 'kin', data, 1 - far); if (near(data, p) < 40) tell('beg', 'That hiss is one of your young. It left the hollow weeks ago, but it cannot hunt yet.', { long: 6000 }); },
    slip() { const [far, pan] = side(data); leaves(0.4 * (1 - far), pan, 6); sound.voice('barred_owl_young', far, pan, { most: 1.4, rate: 1.1 }); ui.hint('A young one slips off its branch! It flutters down.', { long: 4000 }); },
    down() { const [far, pan] = side(data); leaves(0.3 * (1 - far), pan, 3); setTimeout(() => { if (g.player === p && data.state !== 'idle') ui.hint('It is not hurt. Now it climbs back up the trunk with its bill and its claws.', { long: 5500 }); }, 3000); },
    back() { effects.signs('heart', data.x, data.y + 0.5, data.z, 0.05, 3); tell('climb', 'Back on its branch. If you find a young owl on the ground, watch from far away. Its parents are near.', { long: 6500 }); },
    coon() { sound.voice('raccoon', 0.5, side(data)[1], { most: 2.5 }); ui.hint('A raccoon is coming for your young! Listen for it, and swoop at it.', { bad: true, long: 6000 }); },
    prowl() { const [far, pan] = side(data, 50); leaves(0.34 * (1 - far), pan, 4); mark(p, 'fear', data, 1 - far); },
    close() { sound.voice('raccoon', side(data)[0], side(data)[1], { most: 2 }); ui.hint('That was close. The young one dropped to the ground, and the raccoon gave up.', { bad: true, long: 5500 }); },
    hoot() { const [far, pan] = side(data, 90); sound.voice('great_horned_owl', far * 0.7, pan, { most: 4.2 }); mark(p, 'fear', data, 1); const words = [p.air ? 'A great horned owl! It hunts other owls. Land now, and keep still.' : 'A great horned owl! It hunts other owls. Do not fly and do not call.', { bad: true, long: 5500 }]; tell('hunthorned', ...words); if (data.hoots < 2) ui.hint(...words); },
    owl() { sound.sting(); ui.hint('It has found you! Turn sharply when it is close, or fly to your hollow.', { bad: true, long: 4500 }); },
    dodge() { follow.shake = 0.5; ui.hint('A sharp turn. It shoots past!', { long: 2200 }); },
    gaveup() { ui.hint('It gives up. Stay in the trees for a while.', { long: 3000 }); },
    gone() { ui.hint('It flies on. You kept still, and it never found you.', { long: 4200 }); },
    answer() { const [far, pan] = side(data, 110); sound.voice('barred_owl', far, pan, { most: 3.4, rate: 1.06 }); mark(p, 'kin', data, 1); ui.hint(near(data, p) < 13 ? 'Your mate is here. Call once more, together!' : 'Your mate answers! Fly there and land close by.', { long: 4500 }); },
    duet() { sound.voice('barred_owl_duet', 0.05, 0, { most: 7 }); [0, 1.6, 3.4, 5].forEach((wait, i) => setTimeout(() => { if (g.player === p && p.alive) effects.signs('note', i % 2 ? data.x : p.x, (i % 2 ? data.y : p.y) + 0.5, i % 2 ? data.z : p.z, 0.08, 3); }, wait * 1000)); ui.hint('You cackle and hoot together. Now every owl knows whose forest this is.', { long: 6000 }); },
    mob() { sound.voice('northern_mockingbird', 0.2, 0, { most: 2.5, rate: 1.1 }); ui.hint('Small birds have found you! They scold and dive at you until you hide. Go to your hollow.', { bad: true, long: 6000 }); },
    scold() { sound.voice('northern_mockingbird', 0.25, side(data)[1], { most: 0.6, rate: 1.25 }); },
    calm() { ui.hint('The small birds have calmed down.', { long: 2800 }); },
    poison() { ui.hint('You feel weak. The rat had eaten rat poison, and now it is in you. Traps are safer for owls.', { bad: true, long: 7000 }); },
    badgift() { ui.hint('That rat was poisoned. The young one gets a stomach ache. Leave slow, weak rats alone.', { bad: true, long: 6500 }); },
    left() { ui.hint('You leave it. That was wise: poison in rats kills many owls.', { long: 5000 }); },
  }[what];
  if (!say) return false;
  say();
  return true;
}

const icons = {
  talons: '<path d="M12 3v7M12 10c-1 4-3.500 6-7 7.500 1.500-3.500 2-6 3.500-8M12 10c1 4 3.500 6 7 7.500-1.500-3.500-2-6-3.500-8M12 10c-.8 4-.8 7.500 0 11 .8-3.500.8-7 0-11"/>',
  feed: '<path d="M3 13c2 5 5 7 9 7s7-2 9-7zM8 13c0-4 3-6 7-9 .5 4 .5 6-1 9"/>',
  open: '<path d="M4 5c4 0 6 2 8 5 2-3 4-5 8-5M12 13v7M8.500 16.500L12 20l3.500-3.500"/>',
  perch: '<path d="M12 3v10M7.500 9L12 13.500 16.500 9M3 19c5-1.500 12-1.500 18-.5M17 18.500l2-3"/>',
};

function buttons(p) {
  const sure = p.focus > 0.72;
  let word = ['talons', 'Strike', { off: !p.target || p.state !== 'free', want: sure }];
  if (p.fish && !p.air) word = feeds(p) ? ['feed', 'Feed', { want: p.state === 'free' }] : ['bite', 'Eat', { want: p.state === 'free' && !p.fish.c.ill }]; else if (p.air && p.state !== 'swoop' && !(p.target && p.focus > 0.45 && !p.down)) word = ['perch', 'Land', { off: !p.seat || Boolean(p.down) }];
  const busy = p.state === 'free' || p.state === 'swoop';
  const rat = p.fish?.c.ill && !p.air;
  return {
    main: word,
    second: ['fly', p.air ? 'Climb' : 'Fly', { off: !busy || Boolean(p.fish?.heavy), want: still(p) && Boolean(p.fish) && p.task === 'feed' && !feeds(p) && !rat }],
    extra: rat ? ['open', 'Drop', { want: true }] : ['call', 'Call', { want: p.task === 'duet' && !p.mate?.goal && (!p.mate?.answered || (p.mate && near(p, p.mate) < 13)), hidden: p.air }],
    ready: p.target && !p.fish ? p.focus : 0,
  };
}

const PAST = 0.9; // from the hollow the view goes past the trunk, because an eye right behind the owl would hang inside the tree
const beside = ({ perch, face: way }, view) => (perch.hollow && Math.abs(around(perch.face, way)) < PAST ? perch.face + PAST * (around(perch.face, view) < 0 ? -1 : 1) : way);

/** Every frame: eyes that gather light, a view that follows the face, and the sounds made visible. */
function show(dt, p, game) {
  const { follow, tell } = game;
  const night = 1 - U.uDay.value;
  [U.uUp, U.uDown].forEach((u) => u.value.multiplyScalar(1 + 1.6 * night));
  U.uSunCol.value.multiplyScalar(1 + 0.6 * night);
  if (p.perch && p.state !== 'sleep') { // who turns the view turns the head
    if (follow.free < 0.25) look(p, follow.view, 6 * dt); else follow.view += around(follow.view, beside(p, follow.view)) * (1 - Math.exp(-(p.fish ? 2 : 5) * dt));
  } else if (p.state === 'swoop') follow.view += around(follow.view, p.yaw) * (1 - Math.exp(-3.5 * dt));
  const { young } = p.perch ?? {};
  if (young) { const a = Math.atan2(young.x - p.x, young.z - p.z); U.uGap.value.set(young.x + Math.sin(a) * 0.2, young.y + 0.24, young.z + Math.cos(a) * 0.2, 0.55); } else if (p.perch?.hollow) U.uGap.value.w = 0.4; // leaves make way for the young one too, and airplants at the hollow
  if (Math.abs(p.twist) > 3.3) tell('neck', 'An owl can turn its head three quarters of the way round. Its neck has twice as many bones as yours.', { long: 6000 });
  if (night > 0.9) tell('night', 'It is night. Your big eyes gather light, but your ears find the food.');
  if (p.perch && quiet(p) < 0.62) tell(`wind${game.g.day}`, 'Wind and rain cover the small noises. You must be closer to hear them.', { long: 5000 });
  see(dt, p, game);
}

/** Turns the bones of the neck and the head by the way it looks: the neck takes a part, the head the rest. */
function pose(p, herd, first) {
  if (p.air || !p.twist) return;
  const { data } = herd;
  const { bones } = herd.kinds.barred_owl.head;
  const n = herd.spot(first + bones.indexOf('neck'));
  const at = [0, 4, 8].map((r) => data[n + r + 1] * 0.292 - data[n + r + 2] * 0.054 + data[n + r + 3]); // where the neck begins in this pose
  ['neck', 'head', 'lidL', 'lidR'].forEach((name, i) => {
    const a = p.twist * (i ? 1 : 0.4);
    const [s, k] = [Math.sin(a), Math.cos(a)];
    const o = herd.spot(first + bones.indexOf(name));
    for (let c = 0; c < 4; c += 1) {
      const [x, z] = [data[o + c] - (c > 2 ? at[0] : 0), data[o + 8 + c] - (c > 2 ? at[2] : 0)];
      data[o + c] = k * x + s * z + (c > 2 ? at[0] : 0);
      data[o + 8 + c] = k * z - s * x + (c > 2 ? at[2] : 0);
    }
  });
}

export default {
  name: 'Barred owl', lives: 'Hunts by ear in the dark, without a sound, and feeds its fluffy young.', size: 1, main: ['talons', 'Strike'], back: 1.7, up: 0.55, look: 0.34, far: 2.5, high: 0.72, gap: 0.2,
  land: 0.5, water: 0.4, turn: 3, reach: 0.46, lunge: 0, cone: 1, width: 0.16, meal: 1, hunger: 1 / 560, near: { all: 1.05, soar: 1 }, air: 7.4, call: 'call', deepest: DEEP,
  front: 0.16, thick: 0.3, wide: 0.4, push: 0, wake: 0, home: 'tree', flies: true, icons, brings: [RAT],
  fears: 'Great horned owls, cars and rat poison', flight: 'Turn sharply, or hide in your hollow!',
  begin: 19.7, bed: [5.7, 17], meets: ['great_horned_owl', 'northern_mockingbird', 'raccoon'],
  bodies: () => ['owl_hollow', 'barred_owl_young', 'great_horned_owl', 'great_horned_owl_flying', 'northern_mockingbird', 'northern_mockingbird_flying', 'raccoon'],
  changed: 'It hears its prey as rings of light, because a phone has no owl ears. One night takes a few minutes. The young that fell climbs back in seconds; a real one may need an hour.',
  plan(n) {
    const [own, given] = [n > 4 ? 3 : 2, Math.min(n - 1, 4) - (n > 4 ? 1 : 0)];
    return [
      eat(own, `Catch ${own} meals by ear`, 'The sun goes down, and your day begins. Sit still, turn your head and listen. When the ring turns gold, tap Strike.'),
      { kind: 'feed', need: given, text: given > 1 ? `Bring ${given} meals to your young` : 'Bring a meal to your young', hint: 'They sit in the branches near your hollow and hiss for food. Catch something and follow the mark.', nice: 'Full bellies' },
      { kind: 'duet', need: 1, text: 'Sing with your mate', hint: 'Land on a branch and tap Call. Listen where your mate answers, and fly there.', nice: 'Your forest' },
      bed('Sleep through the day', 'When the sky turns light, go to your hollow or sit close by. By day the small birds would find you.'),
    ];
  },
  goals,
  rests: ({ player: p }) => Boolean(p.perch) && !p.perch.rail && !p.mob && near(p, p.home) < 30,
  lessons: {
    everglades: ['Pink feathers', 'Some barred owls eat so many crayfish that the feathers under their wings turn pink. Crayfish need wet swamps and marshes. Where the water is kept, the owls find food.', 'barred_owl'],
    cypress: ['Old trees with holes', 'Barred owls nest in the hollows of big old trees. Most of the old cypress forests of Florida were cut down for their wood. Corkscrew was saved, so here the owls still find hollows.', 'barred_owl'],
    spring: ['Owls and cars', 'Food thrown out of a car window brings mice to the road, and the mice bring owls. Many owls are hit by cars there. Take every scrap home, even an apple core.', 'barred_owl'],
  },
  ends: {
    eaten: () => ['A great horned owl took you', 'It is bigger and stronger, and the one animal that hunts grown barred owls. When it hoots, they fall silent.'],
    hunger: () => ['You ran out of food', 'An owl that hears nothing goes hungry. Sit still for longer, and turn your head to every rustle. Noisy roads make it hard for real owls too.'],
  },
  /** The day starts in the evening, on the edge of the hollow. */
  born(p) {
    const { life } = p;
    if (!life.byId[RAT]) { const f = { id: RAT, count: 4, plenty: 1 }; life.fauna.push(f); life.byId[RAT] = f; }
    Object.assign(p, { twist: 0, face: p.yaw, focus: 0, night: 1, task: 'eat' });
    home(p);
    const { lip } = p.home;
    if (lip && near(p, lip) < 34) Object.assign(p, { perch: lip, x: lip.x, y: lip.y, z: lip.z, yaw: lip.face + PAST, face: lip.face + PAST, h: p.land.height(lip.x, lip.z) });
    settle(p);
  },
  sense,
  press(p, input) { if (p.fish?.c.ill && !p.air && input.took('extra')) leave(p); const up = input.took('second'); if (input.took('main')) main(p); if (up && !p.air) takeOff(p); return true; },
  steer, needs, buttons, heard, show, pose,
};
