// The osprey lives from the air: it soars over the water, hovers, drops on fish feet first, and carries them home to its nest.
import { U } from '../light.js';
import { around, clamp, damp, inText, smooth, TAU, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import { eagle, HOMES, hold, owl, release, settle, take, warm } from './osprey_family.js';
import { visible, watch } from './osprey_view.js';

const FALL = 10.2; // m/s² of a bird with its wings drawn back
const MOST = 1.2; // kg it can lift, about two thirds of its own weight
const span = (p) => p.life.herd.kinds.osprey_flying.head.clips;
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The weight of a fish from its length: a gar is a stick, the others are deeper. */
export const weight = (life, c) => (c.s.id === 'florida_gar' ? 4 : 10.5) * (Math.max(...life.herd.kinds[c.s.id].head.size) * c.size) ** 3;

// ---- finding ----
/** The fish it would drop on: near the spot it looks at, close to the surface, not too heavy, and over water deep enough to plunge into. */
function sense(p) {
  if (!p.air || p.fish || p.y < 3) { p.last = null; return; }
  const ahead = clamp(p.y * 0.5, 3, 14) * (1 - 0.45 * (p.steady ?? 0));
  const eye = { x: p.x + Math.sin(p.yaw) * ahead, z: p.z + Math.cos(p.yaw) * ahead };
  const far = 5 + p.y * 0.55;
  let best = 1e9;
  p.life.all.forEach((c) => {
    if (!p.can(c)) return;
    const d = near(c, eye);
    if (d > far || c.y < -1.15 || p.land.height(c.x, c.z) > -0.4) return;
    const v = visible(p, c);
    if (v > 0.2) p.blind = 0;
    if (v < 0.2 || weight(p.life, c) > MOST) return;
    const k = d / far - v * 0.5 - (c === p.last ? 0.4 : 0);
    if (k < best) { best = k; p.target = c; }
  });
  if (p.target !== p.last) p.focus = (p.focus ?? 0) * 0.35;
  p.last = p.target;
  if (p.target) p.target.glow = 0.5;
}

// ---- the dive ----
function drop(p) {
  const c = p.target;
  if (p.y < 3.5) { p.on('low'); return; }
  const { life: { rnd } } = p;
  const ahead = p.y * 0.4;
  const off = c ? (1 - p.focus) * (1.2 + p.y * 0.09) * rnd() : 0; // a hasty aim needs luck
  const a = rnd() * TAU;
  const at = c ?? { x: p.x + Math.sin(p.yaw) * ahead, z: p.z + Math.cos(p.yaw) * ahead };
  Object.assign(p, { state: 'dive', t: 0, prey: c, from: p.y, aimAt: { x: at.x + Math.sin(a) * off, z: at.z + Math.cos(a) * off }, vy: Math.min(p.vy, -1), wary: rnd(), keen: p.focus, landing: null, down: null });
  p.on('stoop');
}

function pullOut(p) { Object.assign(p, { state: 'free', up: 0.9, vy: p.vy * 0.35, v: Math.max(p.v, 8), prey: null, focus: 0 }); }

function stoop(p, dt, way, push, input) {
  const { life, aimAt } = p;
  const sea = life.sea(p.x, p.z);
  const c = p.prey?.alive && !p.prey.keep ? p.prey : null;
  if (input.took('second')) { pullOut(p); p.on('pull'); return; }
  // its eyes stay on the fish, and the stick helps
  if (c) { const k = 1 - Math.exp(-(0.15 + 2.6 * p.keen ** 2) * dt); aimAt.x += (c.x - aimAt.x) * k; aimAt.z += (c.z - aimAt.z) * k; }
  if (way !== null) { aimAt.x += Math.sin(way) * push * 3 * dt; aimAt.z += Math.cos(way) * push * 3 * dt; }
  p.vy = Math.max(-24, p.vy - FALL * dt);
  const fall = Math.max(0.01, p.y - sea);
  const left = (p.vy + Math.sqrt(p.vy * p.vy + 2 * FALL * fall)) / FALL; // seconds to the water
  if (left < 0.75 && p.land.height(aimAt.x, aimAt.z) > -0.32) { pullOut(p); p.on('shallow'); return; }
  // some fish see it come: the slower the dive, the more of them
  if (c && left < 0.5 && !p.seenAt) { p.seenAt = true; if (p.wary < 0.76 - 0.027 * -p.vy) life.flee(c, p); }
  const [dx, dz] = [aimAt.x - p.x, aimAt.z - p.z];
  const d = Math.hypot(dx, dz);
  p.v = damp(p.v, clamp(d / Math.max(left, 0.1), 0, 16), 9, dt);
  const k = Math.min(1, (p.v * dt) / Math.max(d, 0.01));
  p.x += dx * k;
  p.z += dz * k;
  p.y += p.vy * dt;
  if (d > 0.4) p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), 5 * dt);
  p.left = left;
  const reach = left < 0.42;
  if (reach) life.play(p, 'strike', p.clip === 'strike' ? null : 0, true); else life.play(p, 'stoop');
  life.advance(p, dt / span(p)[p.clip].seconds);
  p.pitch = damp(p.pitch, reach ? 0.1 : clamp(Math.atan2(-p.vy, Math.max(p.v, 1)) - 0.9, -0.5, 0.6), 7, dt); // the pose itself is already tipped forward
  p.roll = damp(p.roll, 0, 6, dt);
  if (p.y <= life.sea(p.x, p.z) + 0.05) hit(p, c);
}

/** Feet first into the water. The faster it comes, the deeper it reaches, but never more than about a metre. */
function hit(p, wanted) {
  const { life } = p;
  const fast = -p.vy;
  const deep = clamp(0.16 + fast * 0.048, 0, 1.05);
  const sea = life.sea(p.x, p.z);
  const lies = (c) => near(c, p) - Math.max(...life.herd.kinds[c.s.id].head.size) * c.size * 0.22;
  const under = life.all.filter((c) => p.can(c) && lies(c) < 0.46).sort((a, b) => lies(a) - lies(b));
  const got = under.find((c) => sea - c.y < deep + 0.06);
  const kg = got ? weight(life, got) : 0;
  Object.assign(p, { state: 'wet', t: 0, out: 0, seenAt: false, fast, clip: 'row', phase: 0.2, mix: 0, y: sea - 0.3, needed: 0.75, prey: null, focus: 0, damp: 7, sunk: 0.5 + fast * 0.03 });
  p.on('hit', { fast, got });
  const fled = wanted?.state === 'flee'; // before the splash scares them all
  life.all.forEach((c) => { if (c !== got && p.can(c) && near(c, p) < 5) life.flee(c, p); });
  if (got && kg <= MOST) { take(p, got, kg); p.needed = 1 + kg * 1.3; p.caught = (p.caught ?? 0) + 1; p.on('catch', got); } else if (got) { life.flee(got, p); p.needed = 1.5; p.on('big', got); } else p.on('miss', { deep: under.length > 0, fled, slow: fast < 11, aim: wanted });
}

/** On the water with wet wings: beat them to get out. */
function struggle(p, dt, input) {
  const { life } = p;
  const sea = life.sea(p.x, p.z);
  input.took('second');
  const hard = input.held.second ? 1.7 : 1;
  p.out += dt * hard;
  p.v = damp(p.v, 0.7, 5, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  p.vy = 0;
  p.y = damp(p.y, sea - p.sunk * clamp(1 - p.t * 1.6) + 0.10 * clamp(p.out - 0.4), 10, dt);
  p.pitch = damp(p.pitch, -0.1, 6, dt);
  p.roll = Math.sin(p.t * 8) * 0.14;
  life.play(p, 'row');
  const before = p.phase;
  life.advance(p, (dt * 0.75 * hard) / span(p).row.seconds);
  if (p.phase < before) p.on('thrash');
  if (p.out < p.needed) return;
  Object.assign(p, { state: 'free', up: 1.4, rising: 1.5, vy: 1.6, v: 2.4 });
  p.on('lift');
  if (p.fish && !p.thief?.alive && p.home && life.hour > 7.4 && life.hour < 18.6 && (p.caught === 2 || (p.caught > 2 && life.rnd() < 0.35))) p.due = life.rnd.range(0.3, 1.2);
}

// ---- on the wing ----
/** What it could land on where it is steered: the nest first, else the nearest tree top. On the way home with a catch it passes the trees. */
function roost(p, way) {
  const fits = (s) => {
    const gap = near(s, p);
    if (gap > (s.nest ? 30 : 13) || s.y - p.y > 5 || p.y - s.y > (s.nest ? 3.5 + gap * 0.9 : 1.6 + gap * 0.45)) return false;
    return way === null ? p.landing === s && gap < 12 : Math.abs(around(way, Math.atan2(s.x - p.x, s.z - p.z))) < (gap < 3 ? 1.5 : s.nest ? 0.6 : 0.35); // eslint-disable-line no-nested-ternary
  };
  return p.down ?? [p.rim, p.stick || (p.fish && p.task !== 'eat') ? null : p.tree].find((s) => s && fits(s)) ?? null;
}

function land(p, spot) {
  Object.assign(p, { air: false, perch: spot, landing: null, down: null, clip: 'idle', mix: 0, phase: 0, v: 0, vy: 0, focus: 0, steady: 0, rising: 0, shaking: 0 });
  if (spot.nest && p.stick) { p.stick = false; p.built = (p.built ?? 0) + 1; p.on('built'); } else p.on('perch', spot);
}

function fly(p, dt, way, push, input) {
  const { life, land: ground } = p;
  const load = p.fish?.kg ?? 0;
  const sea = life.sea(p.x, p.z);
  p.up = Math.max(0, (p.up ?? 0) - dt);
  p.push = push;
  const beat = input.held.second || p.up > 0;
  p.scan = (p.scan ?? 0) - dt;
  if (p.scan <= 0) { p.scan = 0.35; p.lift = warm(p); p.tree = life.flora.perch(() => 0.5, p.x, p.z, 15); }
  if (beat || (p.down && near(p.down, p) > 22)) p.down = null;
  p.landing = beat ? null : roost(p, way);
  const spot = p.landing;
  const hover = input.held.second && push < 0.25 && p.up <= 0 && p.y - Math.max(p.h, sea) > 2.5;
  p.steady = damp(p.steady ?? 0, hover ? 1 : 0, 2.2, dt);
  let [want, rise, turn, to] = [(beat ? 10.4 : 11.6) * (way === null ? 0.78 : 0.8 + 0.2 * push) - load * 1.5, beat ? 3.3 - load : -0.8 - load * 0.35 + p.lift, 1.75, way];
  if (p.sick > 0) { want *= 0.75; rise -= 0.8; }
  if (beat && p.rest < 0.05) rise = Math.min(rise, 0.7);
  if (spot) { // brakes, and comes in from a little above
    const gap = near(spot, p);
    want = Math.min(10.4, 1.5 + gap * 0.6);
    rise = clamp((spot.y + 0.1 - p.y) * Math.max(1, p.v / Math.max(gap, 0.8)), -6.5, 3.6);
    turn = 3.4;
    to = Math.atan2(spot.x - p.x, spot.z - p.z);
    if (gap < 0.8 && Math.abs(spot.y - p.y) < 1) { land(p, spot); return; }
  } else {
    if (hover) { want = 0; rise = 0; if (way === null) to = p.target ? Math.atan2(p.target.x - p.x, p.target.z - p.z) : null; turn = 0.9; }
    // never into the water or the leaves by accident
    const [fx, fz] = [p.x + Math.sin(p.yaw) * p.v * 0.5, p.z + Math.cos(p.yaw) * p.v * 0.5];
    const low = Math.max(p.h > -0.2 ? p.h + ground.vegAt(p.x, p.z) : sea, ground.height(fx, fz) > -0.2 ? ground.height(fx, fz) + ground.vegAt(fx, fz) : sea) + 1.6;
    if (p.y < low + 1) rise = Math.max(rise, (low + 1 - p.y) * 1.7);
    if (p.y > 46) rise = Math.min(rise, 0);
  }
  p.vy = damp(p.vy, rise, spot ? 5 : 1.9, dt);
  p.v = damp(p.v, want, hover || spot ? 2.6 : 1.3, dt);
  const before = p.yaw;
  if (to !== null) p.yaw = turnTo(p.yaw, to, turn * dt * (spot || hover ? 1 : 0.4 + 0.6 * push));
  const spin = around(before, p.yaw) / Math.max(dt, 0.001);
  p.swerve = damp(p.swerve ?? 0, Math.abs(spin), 5, dt);
  p.roll = damp(p.roll, clamp(-spin * 0.5, -0.85, 0.85) * (1 - p.steady), 3.5, dt);
  p.pitch = damp(p.pitch, hover ? 0 : clamp(-p.vy * 0.06, -0.3, 0.3) - (spot && near(spot, p) < 5 ? 0.3 : 0), 3.5, dt);
  const wind = U.uWind.value;
  const drift = wind.z * (spot ? 0 : 1.6 - 1.3 * p.steady);
  p.x += (Math.sin(p.yaw) * p.v + wind.x * drift) * dt;
  p.z += (Math.cos(p.yaw) * p.v + wind.y * drift) * dt;
  p.y += p.vy * dt;
  // the aim sharpens while it holds still over a fish
  const best = 0.42 + 0.58 * p.steady;
  if (p.target) p.focus = p.focus > best ? damp(p.focus, best, 1.2, dt) : Math.min(best, (p.focus ?? 0) + dt * (0.12 + 0.55 * p.steady) * (0.5 + visible(p, p.target))); else p.focus = damp(p.focus ?? 0, 0, 3, dt);
  p.blind = (p.blind ?? 0) + dt;
  // wings
  if (p.rising > 0) { p.rising -= dt; if (p.rising <= 0) { p.shaking = span(p).shake.seconds; life.play(p, 'shake', 0, true); p.on('shake'); } }
  p.shaking = Math.max(0, (p.shaking ?? 0) - dt);
  let clip = p.fish || p.stick ? 'carry' : 'glide';
  if (p.rising > 0) clip = 'row'; else if (p.shaking > 0) clip = 'shake'; else if (p.steady > 0.4) clip = 'hover'; else if (beat || (spot && near(spot, p) < 8) || rise > 1.2 + p.lift) clip = p.fish || p.stick ? 'haul' : 'flap';
  life.play(p, clip, null, clip === 'shake');
  const was = p.phase;
  life.advance(p, dt / span(p)[clip].seconds);
  if (p.phase < was && ['flap', 'haul', 'hover', 'row'].includes(clip)) p.on('flap', clip);
}

function takeOff(p) {
  if (p.state !== 'free') return;
  Object.assign(p, { air: true, perch: null, vy: 2.4, v: 3.6, up: 0.7, clip: 'flap', mix: 0, phase: 0, scan: 0 });
  p.on('fly');
}

// ---- on a perch ----
/** Tears up a catch, or hands it to the young. */
function meal(p) {
  const { life, fish: { c, kg } } = p;
  const eats = p.state === 'eat';
  const long = eats ? 4.6 : 3.4;
  c.whole ??= c.size;
  const [s, k] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const spot = eats ? { x: p.x + s * 0.09, y: p.y + 0.03, z: p.z + k * 0.09 } : { x: p.home.x, y: p.home.y + 0.05, z: p.home.z };
  const move = smooth(0, 0.4, p.t);
  Object.assign(c, { x: p.x + (spot.x - p.x) * move, y: p.y + (spot.y - p.y) * move, z: p.z + (spot.z - p.z) * move, yaw: p.yaw + 1.2, pitch: 0, roll: 0.9, size: c.whole * (1 - 0.7 * smooth(0.8, long, p.t)), clip: 'idle' });
  if (Math.floor(p.t / 0.8) !== p.bites) { p.bites = Math.floor(p.t / 0.8); p.on('tear', c); }
  if (!eats) p.young?.forEach((y) => { y.meal = 1; }); // eslint-disable-line no-param-reassign
  if (p.t < long) return;
  life.eaten(c, p);
  Object.assign(p, { fish: null, state: 'free', bites: 0, food: Math.min(1, p.food + (eats ? clamp(0.34 + kg * 0.42, 0.36, 0.8) : 0.18)) }); // a parent often eats the head before it gives the rest away
  if (eats) p.on('eat', c); else { p.given = (p.given ?? 0) + 1; p.brought = (p.brought ?? 0) + 1; p.young?.forEach((y) => { y.meal = 3; }); p.on('fed', c); } // eslint-disable-line no-param-reassign
}

function sit(p, dt, way, push) {
  const { life, perch } = p;
  const k = 1 - Math.exp(-9 * dt);
  p.x += (perch.x - p.x) * k; p.y += (perch.y - p.y) * k; p.z += (perch.z - p.z) * k;
  Object.assign(p, { v: 0, vy: 0, pitch: damp(p.pitch, 0, 6, dt), roll: damp(p.roll, 0, 6, dt), focus: 0, steady: 0, swerve: 0, push: 0 });
  if (way !== null && push > 0.25 && p.state === 'free') p.yaw = turnTo(p.yaw, way, 2.6 * dt);
  if (!p.fish && (p.state === 'eat' || p.state === 'feed')) p.state = 'free'; // the eagle took it from under its feet
  if (p.fish && (p.state === 'eat' || p.state === 'feed')) meal(p); else if (p.fish) Object.assign(p.fish.c, { x: p.x + Math.sin(p.yaw) * 0.06, y: p.y + 0.02, z: p.z + Math.cos(p.yaw) * 0.06, yaw: p.yaw + 1.2, pitch: 0, roll: 0.9 }); // it stands on its catch
  const clip = { sleep: 'doze', call: 'call', eat: 'eat' }[p.state] ?? 'idle';
  life.play(p, clip, null, clip === 'call');
  life.advance(p, dt / life.length(p, clip));
}

function steer(p, dt, way, push, input) {
  p.h = p.land.height(p.x, p.z);
  p.wetness = Math.max(0, (p.wetness ?? 0) - dt * 0.4);
  if (p.state === 'dive') stoop(p, dt, way, push, input); else if (p.state === 'wet') struggle(p, dt, input); else if (p.perch) sit(p, dt, way, push); else { p.air = true; fly(p, dt, way, push, input); }
  if (p.state !== 'free') input.took('main');
  if (p.fish && !p.perch) { p.fish.t += dt; hold(p.fish.c, p); p.life.advance(p.fish.c, dt * (p.fish.t < 6 ? 2.2 : 0.5)); }
  // a branch within reach of the feet
  const top = p.perch && !p.perch.nest ? p.perch : p.tree;
  p.branch = p.task === 'stick' && !p.stick && !p.fish && top && Math.hypot(top.x - p.x, top.y - p.y, top.z - p.z) < 6 ? top : null;
  // with no fish below, the main button brings it down: on the nest if that is near, else on the tree top beneath it
  p.seat = p.air && p.state === 'free' && !p.target && !p.stick && (!p.fish || p.task === 'eat') && !p.thief ? [p.task === 'stick' ? null : p.rim, p.tree].find((s) => s && near(s, p) < 20) ?? null : null;
}

function main(p) {
  if (p.branch) { p.stick = true; p.branch = null; p.on('twig'); return; }
  if (p.seat) { p.down = p.seat; return; }
  if (p.air) {
    if (p.stick || (p.fish && !p.thief)) { p.on('full'); return; } // a second tap must not cost the catch
    if (p.fish) { const c = release(p); if (p.thief.alive) p.thief.loot = c; p.on('let', c); return; }
    drop(p);
  } else if (p.fish) { Object.assign(p, { state: p.perch?.nest && p.task !== 'eat' ? 'feed' : 'eat', t: 0, bites: 0 }); p.on('meal'); } else p.on('no');
}

/** What else goes on in its day: tired wings, the eagle and the owl. */
function needs(p, dt) {
  settle(p);
  // soaring costs next to nothing, hovering is the hardest work there is
  p.rest = clamp(p.rest + dt * (p.air ? 0.006 + (p.lift > 0.9 ? 0.012 : 0.004) - (p.steady > 0.4 ? 0.016 : 0) - (['flap', 'haul', 'row'].includes(p.clip) ? 0.011 : 0) : 0.02)); // eslint-disable-line no-nested-ternary
  if (p.due > 0) { p.due -= dt; if (p.due <= 0 && p.fish) eagle(p); }
  if (p.thief && !p.thief.alive) p.thief = null;
  if (p.home) owl(p, dt);
}

const spotOf = (s, up = 0.7) => ({ x: s.x, y: s.y + up, z: s.z });
const count = (story, key, kind) => { const { player: p } = story; if (p[key] > 0) { p[key] -= 1; story.did(kind); } };

// ---- sounds and words ----
const HOME = {
  mangrove: 'Your nest is on a channel marker. The young can fly by now, but they still come home to be fed.',
  marsh: 'Your nest is on a dead tree at the edge of the marsh. The young are nearly as big as you, and will soon fly.',
  keys: 'Your nest is on a dead tree. The young can fly by now, but they still come home to be fed.',
  spring: 'Your nest is on a dead cypress. The young are nearly as big as you, and will soon fly.',
  canaveral: 'People built this platform for ospreys. The young are nearly as big as you, and will soon fly.',
  campus: 'In this town ospreys nest on tall poles and fish in the lake. The young are nearly as big as you, and will soon fly.',
};

function heard(what, data, p, game) {
  const { g, guide, sound, effects, follow, ui, ring, tell, fed, buzz } = game;
  const side = (c) => { const d = Math.max(1, near(c, p)); return [clamp(d / 70, 0.05, 0.92), (-Math.cos(follow.view) * (c.x - p.x) + Math.sin(follow.view) * (c.z - p.z)) / d]; };
  const say = {
    stoop() { sound.burst({ type: 'highpass', from: 500, to: 2600, long: 0.5, loud: 0.2, attack: 0.2 }); p.gust = 0; tell('stick', 'Falling. Steer with the stick to stay on the fish.', { long: 2500 }); },
    hit() {
      const k = clamp(data.fast / 20, 0.35, 1.1);
      sound.splash(1.4);
      sound.burst({ type: 'lowpass', from: 260, to: 50, long: 0.5, loud: 0.9 * k, attack: 0.004 }); // the thump of the body
      sound.burst({ type: 'highpass', from: 3200, to: 1100, long: 0.9, loud: 0.3 * k, wait: 0.08, attack: 0.05 }); // spray coming down again
      for (let i = 0; i < 90; i += 1) { const a = Math.random() * TAU; const v = Math.random(); effects.add('drop', p.x + Math.cos(a) * 0.25, 0.05, p.z + Math.sin(a) * 0.25, { size: 0.007 + 0.017 * Math.random() ** 2, vx: Math.cos(a) * (0.6 + 1.9 * v) * k, vy: (2.2 + 4.6 * Math.random()) * k, vz: Math.sin(a) * (0.6 + 1.9 * v) * k, life: 1.7 }); }
      effects.puff(p.x, 0.2, p.z, 0.8 * k, 5, 1);
      ring(p.x, p.z, 0.9, -0.12); ring(p.x, p.z, 0.4, -0.1);
      follow.shake = 1.5 * k;
      buzz(60);
      p.wetness = 1;
      p.plunge = { x: p.x, z: p.z, big: 0.7 + 0.6 * k };
    },
    catch() { sound.chime(2); buzz([30, 40, 30]); ui.find(data.s.id, 'Caught! Beat your wings to rise.'); game.meet(data.s.id); },
    miss() { ui.hint(data.slow && data.deep ? 'Too low. A dive from higher up reaches deeper.' : data.deep ? 'It was too deep. Your feet reach only about three feet down.' : data.fled ? 'It saw you coming. A longer, faster fall gives it less time.' : data.aim ? 'Just missed. Hover longer over the fish before you drop.' : 'Nothing there. Look for dark shapes and rings on the water.', { long: 4200 }); }, // eslint-disable-line no-nested-ternary
    big() { ui.hint(`That ${inText(guide[data.s.id].name)} is too heavy to lift. It pulls free.`, { long: 4200 }); },
    thrash() { sound.flap(0.8); sound.splash(0.5); effects.splash(p.x, 0, p.z, 0.8, 9); ring(p.x, p.z, 0.6, -0.05); },
    lift() { sound.flap(1); sound.splash(0.35); effects.splash(p.x, 0, p.z, 0.7, 10); ring(p.x, p.z, 0.8, -0.06); },
    shake() { [0, 0.13, 0.26, 0.39, 0.52].forEach((wait) => sound.burst({ type: 'highpass', from: 2600, to: 1500, long: 0.12, loud: 0.13, wait })); for (let i = 0; i < 40; i += 1) { const a = (i / 40) * TAU; effects.add('drop', p.x + Math.sin(a) * 0.3, p.y + 0.05, p.z + Math.cos(a) * 0.3, { size: 0.008 + 0.014 * Math.random(), vx: Math.sin(p.yaw) * p.v + Math.sin(a) * 1.7, vy: 1.4 * Math.random(), vz: Math.cos(p.yaw) * p.v + Math.cos(a) * 1.7, life: 1.3 }); } p.wetness = 0.4; if (p.fish) tell('carry', 'You carry the fish head first, so it cuts through the wind.'); },
    flap() { sound.flap(data === 'hover' ? 0.34 : 0.42); },
    fly() { sound.flap(1); },
    pull() { sound.flap(0.9); },
    perch() { sound.flap(0.6); sound.burst({ from: 700, to: 300, long: 0.08, loud: 0.16 }); if (p.fish) ui.hint(data.nest && p.task !== 'eat' ? 'Home. Tap Feed to give them the fish.' : 'Hold it down with one foot and eat. Tap Eat.', { long: 4000 }); else if (data.nest) tell(`home${g.place.id}`, HOME[g.place.id], { long: 6500 }); else tell('tree', 'A good lookout. Tap Fly to leave.'); },
    meal() { sound.burst({ from: 1900, to: 300, long: 0.1, loud: 0.3 }); },
    tear() { sound.burst({ from: 900, to: 260, long: 0.12, loud: 0.26 }); },
    eat() { sound.eat(); effects.signs('spark', p.x, p.y + 0.5, p.z, 0.05, 4); fed(data); },
    fed() { sound.voice('osprey', 0.25, 0, { most: 2.4, rate: 1.3 }); effects.signs('heart', p.home.x, p.home.y + 0.6, p.home.z, 0.06, 4); ui.find(data.s.id, 'Shared with your young'); if (p.brought > 1) tell('ddt', 'In the 1950s and 1960s a poison called DDT made osprey eggs break. Other states lost many ospreys, but Florida was spared the worst. DDT was banned in 1972, and the ospreys came back.', { long: 7000 }); else tell(`home${g.place.id}`, HOME[g.place.id], { long: 6500 }); },
    beg() { const [far, pan] = side(data); sound.voice('osprey', clamp(far + 0.25), pan, { most: 1.3, rate: 1.36 }); },
    greet() { const [far, pan] = side(data); sound.voice('osprey', far, pan, { most: 2.6, rate: 0.96 }); },
    twig() { [0, 0.05].forEach((wait) => sound.burst({ from: 1500, to: 500, q: 2, long: 0.06, loud: 0.5, wait })); effects.puff(p.x, p.y - 0.2, p.z, 0.4, 5); ui.hint('Snapped off in flight. Carry it to the nest.', { long: 3500 }); },
    built() { sound.flap(0.5); sound.burst({ from: 900, to: 400, q: 1.6, long: 0.12, loud: 0.3 }); effects.signs('heart', p.home.x, p.home.y + 0.6, p.home.z, 0.06, 3); tell('line', 'A bit higher every year. Some nests hold old fishing line, and chicks get tangled in it. Taking line home saves them.', { long: 7500 }); },
    eagle() { const [far, pan] = side(data); sound.voice('bald_eagle', far * 0.6, pan, { most: 3.4 }); const words = ['A bald eagle wants your fish! Turn sharply when it is close, or race home.', { bad: true, long: 5200 }]; tell('huntbald_eagle', ...words); ui.hint(...words); },
    dodge() { sound.flap(1); follow.shake = 0.5; ui.hint('A sharp turn. It shoots past!', { long: 2200 }); },
    robbed() { sound.hurt(); buzz(90); follow.shake = 1; effects.feathers(p.x, p.y, p.z, 0.8, 0); ui.hint('The eagle made you drop your fish. Eagles are bigger, but ospreys fish better. Go again.', { long: 5500 }); },
    guarded() { const [far, pan] = side(p.mate); sound.voice('osprey', far, pan, { most: 3, rate: 1.05 }); ui.hint('Your mate drives the eagle away.', { long: 3500 }); },
    gaveup() { ui.hint('The eagle gives up. The fish is yours.', { long: 3000 }); },
    let() { sound.flap(0.4); },
    full() { const where = p.task === 'eat' ? 'Land on a tree top or at the nest and eat.' : 'Take the fish home to the nest.'; ui.hint(`Your feet are full. ${p.stick ? 'Take the stick to the nest.' : where}`, { long: 2800 }); },
    low() { ui.hint('Too low to dive. Climb to 35 feet or more.', { long: 2600 }); },
    shallow() { sound.flap(1); ui.hint('Too shallow there. You pull up just in time.', { long: 2800 }); },
    hoot() { sound.voice('great_horned_owl', 0.35, 0.4, { most: 5 }); ui.hint('A great horned owl hoots. It hunts ospreys in the dark. Get to your nest and sleep.', { bad: true, long: 6500 }); },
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
  twig: '<path d="M3 19L19 5M9 13.800L8 8M13 10.300l6 1.200"/>',
};

function buttons(p) {
  let word = ['talons', 'Dive', { off: !p.air || p.y < 3.5 || p.state !== 'free', want: Boolean(p.target) && p.focus > 0.85 }];
  if (p.branch) word = ['twig', 'Grab', { want: true }]; else if (p.seat) word = ['perch', 'Land', { off: Boolean(p.down) }]; else if ((p.fish || p.stick) && p.air) word = ['open', 'Drop', { off: !p.thief || p.stick || p.state !== 'free' }]; else if (p.fish) word = p.perch?.nest && p.task !== 'eat' ? ['feed', 'Feed', { want: p.state === 'free' }] : ['bite', 'Eat', { want: p.state === 'free' }]; // eslint-disable-line no-nested-ternary
  const second = { dive: ['rise', 'Pull up'], wet: ['fly', 'Beat'] }[p.state] ?? (p.air ? ['fly', p.push > 0.25 ? 'Climb' : 'Hover', { want: p.fish || p.stick ? near(p, p.home) < 45 && p.y < p.rim.y - 1 : p.y < 6 && ['eat', 'feed'].includes(p.task) }] : ['fly', 'Fly', { want: !p.fish && p.task !== 'bed' }]);
  return { main: word, second, ready: p.air && p.state === 'free' ? clamp(p.focus ?? 0) : 0 };
}

export default {
  name: 'Osprey', lives: 'Soars, hovers, dives for fish and feeds its young.', size: 1, main: ['talons', 'Dive'], back: 2.3, up: 0.75, look: 0.3, far: 4.6, high: 1.7, gap: 0.3,
  land: 0.5, water: 0.5, turn: 1.75, reach: 0.46, lunge: 0, cone: 1, width: 0.2, meal: 1, hunger: 1 / 520, near: { all: 1.35, soar: 1 }, air: 11.6, call: 'call',
  front: 0.2, thick: 0.4, wide: 0.5, push: 0, wake: 0, home: 'tree', flies: true, icons,
  fears: 'Bald eagles, great horned owls and fishing line', flight: 'Turn sharply, or race to your nest!',
  begin: 7.2, bed: [19.5, 6], meets: ['bald_eagle', 'great_horned_owl'],
  bodies: (place) => (HOMES[place] ? [HOMES[place].id, 'osprey_young', 'bald_eagle', 'great_horned_owl', 'great_horned_owl_flying'] : []),
  plan(n) {
    const [own, given, sticks] = [n > 4 ? 2 : 1, Math.min(n - 1, 4) - (n === 5 ? 1 : 0), n > 3 ? 2 : 1];
    return [
      eat(own, own > 1 ? `Catch ${own} fish for yourself` : 'Catch a fish and eat it', 'Tap Fly, glide over the water and look for dark shapes. Hold Hover over one to take aim, then tap Dive.'),
      { kind: 'feed', need: given, text: `Bring ${given} fish to your young`, hint: 'They are nearly grown and always hungry. Follow the mark home and land on the nest.', nice: 'Full bellies' },
      { kind: 'stick', need: sticks, text: sticks > 1 ? `Bring ${sticks} sticks to the nest` : 'Bring a stick to the nest', hint: 'Fly close to a tree top and tap Grab. Ospreys snap off dead branches in flight.', nice: 'A stronger nest' },
      bed('Sleep at the nest', 'When it gets dark, land on the nest or on a tree close by. Do not wait: owls hunt at night.'),
    ];
  },
  goals: {
    eat: { step(story) { story.player.task = 'eat'; }, mark({ player: p }) { if (p.fish) return p.perch ? null : spotOf(p.rim); return p.air && p.blind > 9 ? { x: p.home.water[0], y: 0.5, z: p.home.water[1] } : null; } },
    feed: { step(story) { story.player.task = 'feed'; count(story, 'given', 'feed'); }, mark({ player: p }) { if (p.fish) return p.perch?.nest ? null : spotOf(p.rim); return p.air && p.blind > 9 ? { x: p.home.water[0], y: 0.5, z: p.home.water[1] } : null; } },
    stick: { step(story) { story.player.task = 'stick'; count(story, 'built', 'stick'); }, mark({ player: p, life }) { if (p.stick) return spotOf(p.rim); if (p.branch) return null; const t = life.flora.perch(() => 0.5, p.x, p.z, 200); return t && spotOf(t, 0.4); } },
    bed: { step(story) { story.player.task = 'bed'; }, mark({ player: p }) { return p.perch && near(p, p.home) < 90 ? null : spotOf(p.rim); } },
  },
  rests: ({ player: p }) => Boolean(p.perch) && near(p, p.home) < 90,
  ends: { eaten: (by) => (by?.s.id === 'great_horned_owl' ? ['A great horned owl took you', 'Owls see well in the dark, and an osprey does not. They take young ospreys from the nest, and now and then a grown one.'] : ['You were caught', 'Nothing is wasted in the food web.']), people: () => ['You were shot', 'Ospreys are protected by law, and some are shot all the same. People who see it can report it to wildlife officers.'], hunger: () => ['You ran out of food', 'Many dives miss, for some ospreys three out of four. In murky water, in wind and in rain, fish are hard to see, and some days an osprey goes hungry.'] },
  /** The day starts on the nest. */
  born(p) {
    const { life } = p;
    const home = HOMES[life.place.id] ?? { id: null, x: p.x, z: p.z, high: 6, post: [0.9, 0, 0], water: [p.x, p.z], young: 0 };
    p.home = { ...home, y: home.high, face: Math.atan2(home.water[0] - home.x, home.water[1] - home.z) };
    p.rim = { x: home.x - 0.4, y: home.high + 0.07, z: home.z - 0.14, nest: true };
    Object.assign(p, { perch: p.rim, x: p.rim.x, y: p.rim.y, z: p.rim.z, yaw: p.home.face, h: p.land.height(p.rim.x, p.rim.z), focus: 0, steady: 0, lift: 0, blind: 0 });
    settle(p);
  },
  sense,
  press(p, input) { const up = input.took('second'); if (input.took('main')) main(p); if (up && p.perch) takeOff(p); return true; },
  steer,
  needs,
  buttons,
  heard,
  show: watch,
};
