// The gopher tortoise is slow and at home. It grazes near its burrow, digs with its front legs, lays its eggs in the sand before the door, and lets everybody in.
// You play a female: she lays in the sand before the door, and a male comes to court her.
// p.home: its burrow. p.den: the burrow it is in, p.down: how many metres in. p.hole: a burrow close by. p.guests: who is in or on the way. p.met: whom it met today. p.nest: its eggs.
import { around, clamp, damp, smooth, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import { patches } from './graze.js';
import Inside, { Burrow, burrows, LONG } from './tortoise_burrow.js';
import { GUESTS, host, invite, LODGERS, long, TOLD } from './tortoise_guests.js';
import { court, part } from './tortoise_suitor.js';

const DASH = 0.85; // m/s, for the last few steps to the hole
const NEAR = 8; // m from a hole at which it runs for it
const BACK = 0.24; // m that stay free between its middle and the end of the tunnel
const SCRAPE = 2.6; // seconds of digging
const START = 0.9; // m that the first scrapes open
const LOADS = 6; // of sand, for a new burrow
const [SCOOP, LAY, COVER] = [6, 0.9, 3.5]; // seconds: the nest, each egg, the sand on top
const HOT = 50; // sand of so many degrees Celsius drives everybody underground
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- food ----
/** What it eats in each place: grasses, and the plants of its list that grow there. The first one stands for the grass between the plants. */
const MENU = { scrub: ['wiregrass', 'prickly_pear'], pineland: ['wiregrass', 'tickseed', 'orange_milkwort'], canaveral: ['beach_sunflower', 'prickly_pear', 'railroad_vine'] };
const CLUMP = ['beach_sunflower']; // wide enough for a bite here, a bite there and one more
/** Low plants with some light, not the bare sand and not the deep shade. */
const low = (land, x, z, h) => (h < 0.15 ? 0 : clamp(0.45 + land.coverAt(x, z, 1) * 0.8 + land.coverAt(x, z, 0) * 0.35 - land.coverAt(x, z, 2) * 0.5 - land.coverAt(x, z, 3) * 0.3));

/** Everything to eat round a spot, nearest first. */
function food(life, x, z, far) {
  const [grass, ...more] = MENU[life.place.id];
  const bite = (t, i, out = 0) => { const [bx, bz] = [t.fx + Math.sin(t.fx + i * 2.09) * out, t.fz + Math.cos(t.fx + i * 2.09) * out]; return { key: `${t.key} ${i}`, id: t.id, x: bx, y: t.h, z: bz, d: Math.hypot(bx - x, bz - z) }; };
  const plants = life.tops(x, z, far, (k) => more.includes(k.id) || k.id === grass).flatMap((t) => (CLUMP.includes(t.id) ? [0, 1, 2].map((i) => bite(t, i, 0.4)) : [bite(t, 0)])).filter(life.full);
  const leaves = grass === 'wiregrass' ? patches(life, low, x, z, far).map((f) => ({ ...f, id: grass })) : [];
  return [...plants, ...leaves].sort((a, b) => a.d - b.d);
}

function sense(p) {
  p.sniff = (p.sniff ?? 0) - 1;
  if (p.sniff <= 0) { p.sniff = 8; p.around = food(p.life, p.x, p.z, 6); }
  if (p.den) return;
  const { reach, lunge, cone } = p.hero;
  const f = p.around.find((q) => p.life.full(q) && flat(q, p) < reach + lunge && (flat(q, p) < 0.14 || Math.abs(around(p.yaw, Math.atan2(q.x - p.x, q.z - p.z))) < cone));
  if (f) p.target = { ...f, s: { id: f.id, feed: f.id === 'prickly_pear' ? 0.16 : 0.1, far: 0 }, size: 0, alive: true, leaves: true, again: 120, glow: 1 };
}

// ---- in and out ----
/** One burrow is one thing, however often it is looked up. */
function burrow(p, at) { const { key } = at; if (!p.known.has(key)) p.known.set(key, new Burrow(p.land, at)); return p.known.get(key); }

function enter(p, b) {
  const [s] = b.from(p);
  Object.assign(p, { den: b, down: clamp(s, 0.02, 0.4), homing: null, state: 'free', held0: null, still: 0 });
  p.straight = true; // the stick still points the way it did outside
  p.on('enter', b);
}

function leave(p) {
  const b = p.den;
  const { x, z } = b.at(-0.36);
  Object.assign(p, { den: null, x, z, yaw: b.turn, pitch: 0, straight: true, outward: false, been: true });
  p.on('leave', b);
}

/** The stick as metres along the tunnel, from -1 (out) to 1 (in). side: which way the eye looks, or null. */
function along(p, b, way, push) {
  if (way === null) { p.straight = false; p.angle = null; return 0; }
  const side = p.side ?? null;
  const angle = side === null ? null : around(p.look ?? 0, way);
  // whoever walked in goes on until the stick moves, though the picture has turned
  if (p.straight && angle !== null) { p.angle ??= angle; if (Math.abs(around(p.angle, angle)) < 0.5) return push * (p.outward ? -1 : 1); }
  p.straight = false;
  return clamp(push * (Math.cos(way - b.in) - (angle === null ? 0 : 0.7 * Math.cos(angle))), -1, 1);
}

/** Underground: along the tunnel, and at its end the sand. */
function below(p, dt, way, push) {
  const { life, den: b, hero } = p;
  const { clips } = life.herd.kinds[p.id].head;
  const end = b.long - BACK;
  let want = 0;
  if (p.state === 'dig') {
    if (p.t > SCRAPE) { p.state = 'free'; p.on('dug', b); } else b.long += (dt / SCRAPE) * b.each;
    p.down = Math.min(b.long - BACK, p.down + (dt / SCRAPE) * b.each);
  } else if (p.state === 'free') {
    const go = along(p, b, way, push);
    want = go * hero.land * 1.15;
    if (p.run > 0) want = (p.outward ? -1 : 1) * DASH;
    if (want > 0 && p.down >= end) want = 0;
  }
  const inward = want === 0 ? Math.abs(around(p.yaw, b.in)) < 1.57 : want > 0;
  p.yaw = turnTo(p.yaw, inward ? b.in : b.turn, 4.5 * dt);
  const ready = Math.cos(around(p.yaw, inward ? b.in : b.turn)); // it turns round before it walks
  p.v = damp(p.v, Math.abs(want) * clamp(ready), 6, dt);
  p.down = Math.min(p.down + (inward ? 1 : -1) * p.v * dt, Math.max(end, 0.05));
  if (p.down < -0.02) { leave(p); return; }
  const { x, z } = b.at(p.down, 0.035); // the guests keep to the other wall
  Object.assign(p, { x, z, h: b.ground(p.down), roll: damp(p.roll, 0, 6, dt) });
  p.y = damp(p.y, b.floor(p.down), 20, dt);
  p.pitch = damp(p.pitch, Math.atan(b.slope(p.down)) * -Math.cos(around(p.yaw, b.in)), 9, dt);
  p.grace = Math.max(p.grace, 0.4); // nobody can get at it, and no fire
  if (p.state === 'dig') { life.advance(p, dt / clips.dig.seconds); return; }
  const clip = p.v > 0.04 ? (p.run > 0 ? 'run' : 'walk') : p.state === 'sleep' ? 'bask' : 'idle'; // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  life.advance(p, (dt / clips[clip].seconds) * (clips[clip].speed ? clamp(p.v / clips[clip].speed, 0.4, 2.6) : 1));
}

// ---- on the ground ----
/** The next step towards the hole: first in front of it, then in. */
function homeward(p) {
  const b = p.homing;
  const [s, side] = b.from(p);
  const at = s < 0.2 && Math.abs(side) < 0.18 ? b.at(0.4) : b.at(-0.75);
  return Math.atan2(at.x - p.x, at.z - p.z);
}

const dash = (p) => { Object.assign(p, { homing: p.hole, run: 9, state: 'free' }); p.on('dash'); };

/** In free roam it wakes up in the body of a wild one: in the burrow where that one sat, or wherever it stood. */
function wake(p) {
  const [near] = p.y < p.h - 1 ? burrows(p.life, p.x, p.z, 3) : [];
  Object.assign(p, { air: false, den: near ? burrow(p, near) : null, down: 1.4, pitch: 0, been: !near });
  if (!near) p.y = p.h;
}

function steer(p, dt, way, push, input) {
  if (p.air || (p.den && flat(p, p.den.at(p.down)) > 0.4)) wake(p);
  if (p.den) { below(p, dt, way, push); return; }
  const { hero, life, land } = p;
  const { clips } = life.herd.kinds[p.id].head;
  let want = 0;
  let to = way;
  if (p.homing && (p.run <= 0 || p.state !== 'free')) p.homing = null;
  if (!p.hole || flat(p, p.hole) > 1.8) p.straight = false; // far enough from the door
  if (p.state === 'attack') {
    if (!p.done && p.prey) p.yaw = turnTo(p.yaw, Math.atan2(p.prey.x - p.x, p.prey.z - p.z), 2.4 * dt);
    want = p.t < hero.hit ? Math.min(p.dash, 0.3) : 0;
    if (!p.done && p.t >= hero.hit) p.strike();
    if (p.t > hero.over) p.state = 'free';
  } else if (p.state === 'shell') {
    if (!input.held.second && p.t > 0.7) { p.state = 'free'; p.on('peek'); }
  } else if (p.state === 'back') rock(p, dt, way, input);
  else if (p.state === 'nest') { if (input.took('second')) dash(p); else nest(p); } // she can leave it and begin again
  else if (p.state === 'dig') { if (p.t > SCRAPE) opened(p); } else if (p.state === 'free') {
    if (p.homing) to = homeward(p);
    // whoever has just come out walks on, though the picture has turned
    else if (way !== null && p.straight && p.side === undefined) { p.angle ??= around(p.look ?? 0, way); if (Math.abs(around(p.angle, around(p.look ?? 0, way))) < 0.5) to = p.yaw; else p.straight = false; } else if (way === null) { p.straight = false; p.angle = null; }
    if (to !== null) {
      p.yaw = turnTo(p.yaw, to, hero.turn * (p.homing ? 2.4 : 0.4 + 0.6 * push) * dt);
      want = (p.homing ? DASH : push * hero.land) * clamp(1.2 - Math.abs(around(p.yaw, to)) * 0.7, 0.12, 1) * (p.sick > 0 ? 0.6 : 1);
    }
  }
  p.v = damp(p.v, want, want > p.v ? 4 : 8, dt);
  p.x += Math.sin(p.yaw) * p.v * dt;
  p.z += Math.cos(p.yaw) * p.v * dt;
  if (!p.hole || flat(p, p.hole) > 0.6) land.clearOf(p, hero.width); // the heap of a burrow stops everybody but a tortoise
  if (p.hole) mouth(p, p.hole, dt);
  if (p.den) return;
  const h = land.height(p.x, p.z);
  if (h < hero.deepest && h < p.h) { const [sx, sz] = land.slope(p.x, p.z, 0.4); const g = Math.hypot(sx, sz) || 1; p.x += (sx / g) * p.v * dt * 1.2; p.z += (sz / g) * p.v * dt * 1.2; p.on('wet'); } // it never swims
  p.h = land.height(p.x, p.z);
  p.y = damp(p.y, p.h + (p.hole?.heap(p) ?? 0) + (p.over ?? 0) * 0.15 - (p.state === 'nest' ? 0.02 : 0), 14, dt);
  p.over = damp(p.over ?? 0, p.state === 'back' ? 1 : 0, 5, dt); // 1: it lies on its back
  const { pitch } = p;
  life.lean(p, dt);
  if (p.hole) { const [a, b] = [0.12, -0.12].map((d) => { const at = { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d }; return land.height(at.x, at.z) + p.hole.heap(at); }); p.pitch = damp(pitch, -Math.atan((a - b) / 0.24), 8, dt); } // up and down over the heap
  if (p.over > 0.01) p.roll = Math.PI * smooth(0, 1, p.over) + (p.state === 'back' ? p.sway * 0.5 : 0);
  if (['attack', 'dig', 'nest'].includes(p.state)) { life.advance(p, dt / clips[p.clip].seconds); return; }
  const quick = Boolean(p.homing);
  const clip = { shell: 'shell', back: 'back', sleep: 'shell' }[p.state] ?? (p.v > 0.03 ? (quick ? 'run' : 'walk') : p.still > 6 && life.climate?.beam > 0.3 && p.body.hot < 0.2 ? 'bask' : 'idle'); // eslint-disable-line no-nested-ternary
  life.play(p, clip);
  life.advance(p, (dt / clips[clip].seconds) * (clips[clip].speed ? clamp(p.v / clips[clip].speed, 0.4, 2.6) : 1));
}

/** At the hole: the heap over the tunnel is no way, the lane before it is. */
function mouth(p, b, dt) {
  const [s, side] = b.from(p);
  const inward = Math.cos(around(p.yaw, b.in));
  if (inward > 0.5 && s > -0.8 && s < 0.1 && Math.abs(side) < 0.5) { const k = side * (1 - Math.exp(-dt * 9 * p.v)); p.x += b.dz * k; p.z -= b.dx * k; } // its own feet have trodden a lane that leads in
  if (s > -0.17 && s < 0.2 && Math.abs(side) < 0.2 && p.state === 'free' && p.v > 0.02 && inward > 0.35) { enter(p, b); return; }
  const [a, c] = [(s - 0.24) / 0.36, side / 0.46];
  const k = Math.hypot(a, c);
  if (k < 1 && k > 0.001) { const [ns, nd] = [0.24 + (a / k) * 0.36, (c / k) * 0.46]; const at = b.at(ns, nd); p.x = at.x; p.z = at.z; }
}

/** On its back: rocking to and fro turns it over again. */
function rock(p, dt, way, input) {
  const side = way === null ? 0 : Math.sign(Math.round(Math.sin(way - (p.look ?? 0)) * 1.4));
  if (side && side !== p.lean) { p.lean = side; p.rock += 0.13; p.on('rock'); }
  if (input.took('main') || input.took('second')) { p.lean = -(p.lean || 1); p.rock += 0.11; p.on('rock'); }
  p.sway = damp(p.sway ?? 0, p.lean * p.rock, 5, dt);
  p.rock = Math.max(0, p.rock - dt * 0.045);
  if (p.rock >= 1) { p.state = 'free'; p.grace = 2; p.on('righted'); }
}

export function flip(p) { Object.assign(p, { state: 'back', t: 0, v: 0, rock: 0, lean: 0, sway: 0, homing: null }); p.on('flipped'); }

// ---- digging ----
/** The first scrapes open the ground. Then it goes in and digs on from inside. */
function opened(p) {
  const { site, life } = p;
  p.state = 'free';
  if (!site || site.b) return;
  sprout(p, site);
  const [at] = burrows(life, site.x, site.z, 1);
  site.b = Object.assign(new Burrow(p.land, at, START), { each: (LONG - START) / (LOADS - 1) });
  p.known.set(at.key, site.b);
  p.hole = site.b;
  life.home = site.b;
  p.on('opened', site.b);
}

/** A burrow like the others of the land. It grows with every load of sand. */
function sprout({ land, life: { flora } }, { x, z, turn }, s = 0.3) {
  const c = land.chunkAt(Math.floor((x + 256) / 32), Math.floor((z + 256) / 32));
  const kind = flora.kinds.findIndex((k) => k.id === 'gopher_burrow');
  const plant = { kind, x: (x - c.ox) * c.fx, y: land.sit(x, z, s), z: (z - c.oz) * c.fz, s, turn, tone: 0.5, float: false, set: true, dug: true };
  land.chunks[c.index].push(plant);
}

/** What the third button does here and now. */
function job(p, story) {
  if (p.state !== 'free' || p.v > 0.2) return null;
  const { kind } = story?.goal ?? {};
  if (kind === 'eggs' && !p.den && !(p.nest?.shut >= 1) && flat(p.home.at(-0.95), p) < 0.5) return 'nest';
  if (kind === 'dig' && !p.den && p.site && !p.site.b && flat(p.site, p) < 0.5) return 'dig';
  return null;
}

function work(p) {
  const what = p.den ? null : job(p, p.story);
  if (!what) return false;
  Object.assign(p, { state: what, t: 0, v: 0 });
  if (what === 'nest') { const at = p.home.at(-0.95); Object.assign(p, { yaw: p.home.turn, nest: { ...at, x: p.x - Math.sin(p.home.turn) * 0.2, z: p.z - Math.cos(p.home.turn) * 0.2, eggs: 0, shut: 0, all: 5 + Math.floor(p.life.rnd() * 5) } }); p.nest.y = p.land.height(p.nest.x, p.nest.z) + p.home.heap(p.nest) - 0.004; p.life.play(p, 'scoop', 0); } else { p.yaw = p.site.turn + Math.PI; p.life.play(p, 'dig', 0); }
  p.on(what);
  return true;
}

/** With its hind feet it digs a small hole, lays one egg after the other, and covers them with sand. */
function nest(p) {
  const { nest: n, life, t } = p;
  const laid = clamp(Math.floor((t - SCOOP) / LAY), 0, n.all);
  if (laid > n.eggs) { n.eggs = laid; p.on('egg', n); }
  const done = SCOOP + n.all * LAY + 0.8;
  life.play(p, t < SCOOP || t > done ? 'scoop' : 'lay');
  n.shut = smooth(done, done + COVER, t);
  if (t > done + COVER) { p.state = 'free'; p.on('covered', n); }
}

// ---- guests ----
/** The next guest, or everybody who is still missing. */
function call(p, all = false) {
  const { life, home } = p;
  const missing = GUESTS[life.place.id].filter((id) => life.herd.kinds[id] && !p.guests.some((c) => c.s.id === id));
  (all ? missing : missing.slice(0, 1)).forEach((id, i) => {
    const size = long(life, id);
    p.room = (p.room ?? home.long - 0.12) - size / 2;
    p.guests.push(invite(life, home, id, p.room, { hurry: all, away: all ? [5 + i, 8 + i * 1.5] : [5, 8] }));
    p.room -= size / 2 + 0.05;
  });
  return missing.length;
}

/** The one hunter that now and then tries a grown tortoise. It is in no list of these places, so she brings it in. */
function neighbour({ life }) {
  const id = 'coyote';
  if (life.byId[id]) return;
  const come = () => { const f = { id, count: 1, plenty: 1 }; life.fauna.push(f); life.byId[id] = f; };
  if (life.herd.open) life.herd.open([id]).then(come, () => {}); else come(); // without a screen there is nothing to load
}

/** Nose to nose in the tunnel: that is a meeting. */
function meet(p) {
  const { den: b, life } = p;
  LODGERS.forEach(([id, s]) => { if (p.down > s && !p.met.has(id)) { p.met.add(id); p.on('guest', { id }); } });
  life.all.forEach((c) => { if (c.b === b && c.down > 0 && TOLD[c.s.id] && !p.met.has(c.s.id) && Math.abs(c.down - p.down) < 0.75) { p.met.add(c.s.id); p.on('guest', { id: c.s.id, c }); } });
}

function needs(p, dt) {
  const { life } = p;
  p.peekAt = (p.peekAt ?? 0) - dt;
  if (p.peekAt <= 0) {
    p.peekAt = 0.25;
    const [near] = burrows(life, p.x, p.z, NEAR);
    p.hole = near ? burrow(p, near) : null;
    if (p.den && p.been) meet(p);
    life.all.forEach((c) => { if (c.s.id === p.id) c.safe = true; }); // the wild ones close their shells too
    // the hottest hours send everybody down, and so does a fire
    if (!p.crowd && (life.climate?.sand > HOT || p.smoke?.lit)) { p.crowd = true; if (call(p, true)) p.on(p.smoke?.lit ? 'flames' : 'noon'); }
  }
  p.reachable = p.state === 'shell' ? 0.1 : p.size * p.hero.thick;
  if (p.den) p.seen = 0; else if (p.state === 'shell') p.seen *= 0.5;
}

// ---- the day ----
const above = (at, up) => ({ x: at.x, y: at.y + up, z: at.z });
/** The door of its home, for whoever is not in there. */
const door = (p, b = p.home) => { if (p.den === b) return null; const at = b.at(-0.1); return { ...at, y: b.h + 0.55 }; };
const inside = (p) => p.den && p.down > Math.min(1.2, p.den.long - 0.5);

const goals = {
  eat: { mark({ player: p, life, idle }) { if (p.den) return { ...p.den.at(0), y: p.den.h + 0.3 }; if (p.around?.length && (idle < 15 || p.target)) return null; const [f] = food(life, p.x, p.z, 26); return f ? above(f, 0.3) : null; } },
  guests: {
    step(story, dt) {
      const { player: p, goal } = story;
      p.knock = (p.knock ?? 1) - dt;
      if (p.knock <= 0) { p.knock = 11; call(p); }
      goal.have = p.met.size;
      if (goal.have >= goal.need) story.done();
    },
    mark: ({ player: p }) => door(p),
  },
  eggs: {
    step(story) { const { player: p } = story; p.story = story; if (p.nest?.shut >= 1 && p.state === 'free') story.done(); },
    mark({ player: p }) { if (p.state === 'nest' || job(p, p.story)) return null; const at = p.home.at(-0.95); return { ...at, y: p.home.h + 0.4 }; },
  },
  refuge: {
    /** Fire or heat drives everybody into her hole. fire: seconds since the torch. */
    step(story, dt) {
      const { player: p, goal, life } = story;
      const home = flat(p, p.home) < 10;
      p.fired ??= fires(life.place);
      if (p.smoke === null) p.fired = false; // too wet to burn
      if (!p.fired) goal.hint = life.hour < 16.5 ? HEAT : DUSK;
      if (p.fired && !p.smoke && home) p.smoke = { x: p.home.x, z: p.home.z, lit: false }; // events/fire.js lights it, or sets it to null
      if (p.smoke?.lit) p.smoke.t = (p.smoke.t ?? 0) + dt;
      if (!p.crowd && !p.fired && home) { p.crowd = true; call(p, true); }
      goal.have = Math.min(goal.need, p.guests.filter((c) => c.down > 0.5).length);
      const all = goal.have >= goal.need && p.den === p.home && p.down > 0.8;
      p.among = all ? (p.among ?? 0) + dt : 0; // a while for everybody to be together
      if (p.among > 9 && (!p.smoke || p.smoke.t > 52)) { p.guests.forEach((c, i) => { c.late = -i * 2.5; c.goes = true; }); p.on('saved', { fire: Boolean(p.smoke) }); story.done(); }
    },
    mark: ({ player: p }) => door(p),
  },
  court: {
    step(story) {
      const { player: p, goal } = story;
      p.suitor ??= court(p);
      goal.have = Math.min(0.99, p.suitor.round / 6.28);
      if (p.suitor.round >= 6.28) { part(p.suitor); p.on('courted', p.suitor); story.done(); }
    },
    mark: ({ player: p }) => { const c = p.suitor; return c && flat(c, p) > 2 ? above(c, 0.45) : null; },
  },
  dig: {
    step(story) {
      const { player: p, goal } = story;
      p.story = story;
      p.site ??= lot(p);
      const { b } = p.site;
      goal.have = b ? 1 + Math.round((b.long - START) / b.each) : 0;
      if (b) { b.plant.s = 0.3 + 0.65 * smooth(START, LONG, b.long); b.plant.y = p.land.sit(b.x, b.z, b.plant.s); }
      if (goal.have >= goal.need && p.state === 'free') { p.guests.forEach((c, i) => Object.assign(c, { late: -i, goes: true })); Object.assign(p, { home: b, room: undefined, guests: [], crowd: false }); story.done(); } // whoever sits in the old burrow does not count for the new one
    },
    mark: ({ player: p }) => { if (!p.site || p.state !== 'free' || job(p, p.story)) return null; return p.site.b ? door(p, p.site.b) : { x: p.site.x, y: p.site.h + 0.3, z: p.site.z }; },
  },
  bed: { mark: ({ player: p }) => (inside(p) ? null : door(p)) },
};

/** Open sand for a second burrow, not far from the first, with ground over the tunnel. Not behind its door either: whoever turns round there walks in again. */
function lot(p) {
  const { land, home, life } = p;
  const front = (x, z) => { const [s, side] = home.from({ x, z }); return s < Math.abs(side); };
  const good = (h, x, z) => front(x, z) && h > home.h - 0.6 && h > 1 && land.coverAt(x, z, 3) < 0.5 && burrows(life, x, z, 7).length === 0 && !land.clearOf({ x, z }, 1.2) && !life.tops(x, z, 1.1, (k) => k.top > 0.5).length;
  const at = land.find(life.rnd, home.x, home.z, 7.5, 13, good, 300) ?? land.find(life.rnd, home.x, home.z, 9, 40, (h, x, z) => front(x, z) && h > 0.9, 200) ?? { ...home.at(-9), h: home.h };
  let best = [-1e9, 0];
  for (let a = 0; a < 6.28; a += 0.4) { let k = 1e9; for (let s = 1; s < LONG + 1; s += 0.6) k = Math.min(k, land.height(at.x - Math.sin(a) * s, at.z - Math.cos(a) * s)); if (k > best[0]) best = [k, a]; } // into the slope, never out of it
  return { ...at, turn: best[1], b: null };
}

const HEAT = 'The sand gets too hot to walk on. Go home, and let your neighbors in too.';
const DUSK = 'Evening comes, and your neighbors look for shelter. Go home, and let them in.';
/** The pine woods burn right over the burrow. In the scrub and on the dunes there is too much bare sand for that. */
const fires = (place) => place.id === 'pineland';
const plan = (n, place) => {
  const much = Math.min(n, 4) + 5; // the other goals grow, and grazing takes its time
  const food1 = eat(much, `Graze on ${much} low plants`, 'Your food shines a little. Eat in the cool of the morning, and never go far from your burrow.');
  const night = bed('Sleep in your burrow', 'Before it gets dark, go down into your burrow. It is warm there all night.');
  const guests = { kind: 'guests', need: Math.min(n + 1, GUESTS[place.id].length + LODGERS.length), text: `Meet ${Math.min(n + 1, GUESTS[place.id].length + LODGERS.length)} guests in your burrow`, hint: 'More than 350 kinds of animals use burrows like yours. Go down and see who has come in.', nice: 'Everybody is welcome' };
  const dig = { kind: 'dig', need: LOADS, text: 'Dig another burrow', hint: 'Go to the open sand at the mark. A tortoise often has more than one burrow.', nice: 'A new home' };
  const refuge = { kind: 'refuge', need: GUESTS[place.id].length, text: 'Give everybody shelter', hint: fires(place) ? 'It smells of smoke. Go home: fire passes over a burrow, and your neighbors know that too.' : HEAT, nice: 'Room for everybody' };
  const suitor = { kind: 'court', need: 1, text: 'Let a male court you', hint: 'A male has found you. Stay where you are, and let him walk round you.', nice: 'A pair' };
  if (n === 4) return [food1, refuge, suitor, night];
  if (n > 5) return [food1, refuge, dig, night]; // the heat comes at noon
  if (n === 3) return [food1, guests, { kind: 'eggs', need: 1, text: 'Lay your eggs', hint: 'Go to the heap of sand in front of your burrow. The sun will keep the eggs warm there.', nice: 'Safe in the warm sand' }, night];
  return [food1, dig, guests, night];
};

export default {
  name: 'Gopher tortoise', lives: 'Grazes near its burrow and shares it with everybody.',
  size: 1, main: ['bite', 'Eat'], back: 1.05, up: 0.40, look: 0.10, gap: 0.09,
  land: 0.27, water: 0.1, turn: 2.6, reach: 0.30, lunge: 0.10, cone: 1.2, width: 0.13, deepest: 0.05,
  clip: 'bite', hit: 0.5, over: 1.0, meal: 1, hunger: 1 / 540, near: { all: 0.7, soar: 0.9 },
  front: 0.17, thick: 0.13, wide: 0.12, push: 0.17, wake: 0, mouth: () => [0.2, 0.05, 0.3], home: 'burrow',
  fears: 'Heat, cars, dogs and people who build on its land', flight: 'Run for your burrow, or pull into your shell.',
  begin: 7.7, bed: [18.7, 6],
  plan, goals, press, steer, needs, sense, heard, show,
  gone(p, { g }) { if (p.den) { leave(p); p.h = p.land.height(p.x, p.z); p.y = p.h; } p.tone = 1; g.people?.burrow?.open(null); },
  leaves: MENU,
  rests: ({ player: p }) => p.still > 0.6 && Boolean(inside(p)),
  bodies: (place) => GUESTS[place], comes: () => ['coyote'], meets: ['virginia_opossum', 'beach_mouse', 'coyote'], hunted: 11,
  icons: {
    shell: '<path d="M3 16c0-6 4-9.500 9-9.500S21 10 21 16zM3 16h18M8 7.500l2 4.500h4l2-4.500M10 12l-2.500 4M14 12l2.500 4"/>',
    burrow: '<path d="M2 18h3c0-6 3-9 7-9s7 3 7 9h3M7.500 18c0-4 2-6 4.500-6s4.500 2 4.500 6M4 21h16"/>',
    dig: '<path d="M4 20c2-4 5-5 8-5s6 1 8 5zM7 4c0 3 1 5 3 7M10 3.500c0 3 .5 5 1.500 7M13.500 3.500c.5 3 0 5-.5 7.500"/>',
    egg: '<path d="M8 8.500a3.500 3.500 0 1 0 .01 0M16 8.500a3.500 3.500 0 1 0 .01 0M12 14a3.500 3.500 0 1 0 .01 0"/>',
  },
  born(p) {
    const { life } = p;
    Object.assign(p, { known: new Map(), guests: [], met: new Set(), around: [], down: 0, den: null, straight: false });
    p.land.chunks.forEach((c, i) => { p.land.chunks[i] = c.filter((q) => !q.dug); }); // the holes of earlier days have fallen in, or there would soon be no room for a new one
    const [first] = burrows(life, p.x, p.z, 60).filter((b) => roomy(p, b));
    if (!first) sprout(p, { x: p.x, z: p.z, turn: p.yaw }, 0.95);
    p.home = burrow(p, first ?? burrows(life, p.x, p.z, 1)[0]);
    life.all = life.all.filter((c) => !c.guest); // in free roam yesterday's guests are still there
    // the day begins at home, a few steps from the light
    Object.assign(p, { den: p.home, down: 2.1, yaw: p.home.turn, y: p.home.floor(2.1), outward: true });
    Object.assign(p, p.home.at(2.1));
    p.h = p.land.height(p.x, p.z);
    p.body.core = 25; // the night down there was mild
    neighbour(p);
    life.house = (c, dt) => { const b = p.den; if (!b || flat({ x: c.den.fx ?? c.den.x, z: c.den.fz ?? c.den.z }, b) > 0.5) return false; host(life, c, dt, b); return true; };
    p.call = () => work(p); // a female has no call that anybody has described
    const { hurt } = p;
    p.hurt = (by) => { if (p.state === 'shell' && p.grace <= 0) { p.grace = 1.5; p.on('knock', by); if (life.rnd() < 0.4) flip(p); return; } hurt.call(p, by); };
  },
  buttons(p, story) {
    const what = job(p, story);
    const end = p.den && p.down > p.den.long - BACK - 0.12 && p.den.each;
    const main = p.den ? ['dig', 'Dig', { off: !end, want: Boolean(end) && p.state === 'free', hidden: !p.den.each }] : ['bite', 'Eat', { off: p.state === 'back' }];
    const second = p.den ? ['burrow', 'Out', {}] : p.hole && p.state !== 'shell' ? ['burrow', 'Home', { want: Boolean(p.life.hunt.by) }] : ['shell', 'Shell', { want: Boolean(p.life.hunt.by) }]; // eslint-disable-line no-nested-ternary
    const extra = { nest: ['egg', 'Nest', { want: true }], dig: ['dig', 'Dig', { want: true }] }[what] ?? ['egg', 'Nest', { hidden: true }];
    return p.state === 'back' ? { main: ['shell', 'Rock', { want: true }], second: ['shell', 'Rock', {}], extra, ready: p.rock } : { main, second, extra, ready: 0 };
  },
  ends: {
    eaten: () => ['The coyote was stronger', 'A grown tortoise in its shell is hard to open. Still, coyotes and dogs sometimes kill one. Keep a dog on its leash where tortoises live.'],
    heat: () => ['The sun was too hot', 'A tortoise cannot sweat. In the open sand its body heats up fast, so it spends the hottest hours in its cool burrow.'],
    road: () => ['A car was faster', 'When a tortoise feels a car coming, it pulls into its shell and waits. If you see one on a road, stop where it is safe and carry it across, the way it was going.'],
    hunger: () => ['You ran out of strength', 'Leaves and grass hold little energy. A tortoise grazes on many low plants, most of them close to its burrow.'],
    fire: () => ['The fire was quicker', 'A tortoise cannot run from a fire. It does not have to: a few steps down in its burrow, the flames pass over it.'],
  },
  lessons: {
    scrub: ['One burrow, hundreds of guests', 'More than 350 kinds of animals have been found in tortoise burrows, and some can hardly live without them. When a burrow is closed or built over, all of them lose their home. In Florida the tortoise and its burrow are both protected by law.', 'gopher_tortoise'],
    pineland: ['Why a tortoise needs fire', 'Small fires, lit on purpose, keep pine woods open. Then the sun reaches the ground, and grass and flowers can grow there. Where it never burns, shrubs take the light, and a tortoise finds less and less to eat.', 'gopher_tortoise'],
    canaveral: ['A tortoise on the road', 'Many gopher tortoises are killed by cars. If you see one on a road, stop where it is safe and carry it across, the way it was going. Never put it into water: it lives on land.', 'gopher_tortoise'],
  },
  changed: 'A real tortoise walks more slowly, and its tunnel is a little tighter. It stays inside for most of the day, often for days. The guests come one after another here so that you can meet them. Real ones come and go at night, and not all of them live in every burrow.',
};

/** A home needs room for guests: ground that does not fall away over the tunnel, and nothing big in front of the door. */
function roomy(p, at) {
  const b = new Burrow(p.land, at);
  for (let s = 1; s <= LONG; s += 0.6) if (b.ground(s) < b.h - 0.25) return false;
  return b.h > 0.9 && !p.land.clearOf(b.at(-0.9), 0.5);
}

function press(p, input) {
  if (p.den) {
    if (input.took('second')) Object.assign(p, { run: 6, outward: true, straight: false });
    if (input.took('main') && p.den.each && p.down > p.den.long - BACK - 0.12) { Object.assign(p, { state: 'dig', t: 0, v: 0, yaw: p.den.in }); p.life.play(p, 'dig', 0); p.on('dig'); }
    return true;
  }
  if (!input.took('second')) return false;
  if (p.hole) dash(p); else { Object.assign(p, { state: 'shell', t: 0 }); p.on('shell'); }
  return true;
}

// ---- what is seen and heard ----
function heard(what, data, p, game) {
  const { sound, effects, ui, tell, follow, g } = game;
  const sand = (loud = 0.2, wait = 0) => sound.burst({ type: 'bandpass', from: 1500, to: 600, q: 0.5, long: 0.35, loud, wait, attack: 0.05 });
  if (what === 'eat') { tell('seeds', 'You plant as you go: many seeds pass through you and grow where you leave them.', { long: 6000 }); return false; }
  const blink = () => { g.wake = true; g.blink = 1; }; // the eyes need a moment for the dark, and for the light
  if (what === 'enter') { blink(); sand(0.14); } else if (what === 'leave') { blink(); follow.reset(p); } else if (what === 'dash') sand(0.2); // eslint-disable-line no-param-reassign
  else if (what === 'shell') { sound.burst({ type: 'highpass', from: 1700, to: 900, long: 0.5, loud: 0.2, attack: 0.04 }); tell('shell', 'You let out your breath and pull in your head and legs. Hold the button to stay. It does not help against cars.', { long: 6500 }); } else if (what === 'egg') { sound.chime(1); effects.signs('spark', data.x, data.y + 0.08, data.z, 0.03, 2); } else if (what === 'covered') {
    effects.signs('heart', p.x, p.y + 0.2, p.z, 0.05, 3);
    ui.hint(`${data.eggs} eggs, round and white. The warm sand hatches them in 80 to 110 days. You will not guard them, and raccoons, armadillos and snakes find most nests.`, { long: 9000 });
  } else if (what === 'guest') { sound.chime(2); if (data.c) effects.signs('heart', data.c.x, data.c.y + 0.16, data.c.z, 0.03, 2); ui.hint(TOLD[data.id], { long: 6500 }); } else if (what === 'noon') tell('noon', `The sand is ${Math.round(g.climate.sand * 1.8 + 32)}°F now. Everybody goes into your burrow, where it is cool. Go down too.`, { long: 7500 });
  else if (what === 'flames') ui.hint('Smoke! Everybody runs for your burrow. Go down and make room.', { long: 6000 }); else if (what === 'saved') { sound.chime(3); ui.hint(data.fire ? 'The fire has passed over you. Down here the air stayed cool, and everybody is alive.' : g.hour < 17.5 ? 'Outside the sand burns, down here it stays cool. Everybody has come through the heat.' : 'Nobody has to stay outside tonight. Down here it is never very hot and never very cold.', { long: 7000 }); } else if (what === 'courted') { effects.signs('heart', p.x, p.y + 0.25, p.z, 0.06, 6); sound.chime(2); ui.hint('He bobbed his head and walked round you. That is how gopher tortoises court. Now he goes his own way.', { long: 7000 }); } else if (what === 'knock') { sound.burst({ from: 700, to: 300, q: 2, long: 0.08, loud: 0.5 }); follow.shake = 0.5; tell('knock', 'Its teeth slip off your shell. Stay inside.'); } else if (what === 'flipped') { sound.thud?.(0.4); ui.hint('You are on your back. Rock from side to side to turn over.', { long: 5000 }); } else if (what === 'righted') { sand(0.25); ui.hint('Back on your feet.'); }
  else if (what === 'opened') ui.hint('The hole is open. Go in and dig on from inside.'); else if (what === 'wet') tell('wet', 'Too wet. A gopher tortoise is a land animal.'); else if (what === 'nest' || what === 'dig' || what === 'peek' || what === 'dug' || what === 'rock') sand(0.12); else return false;
  return true;
}

/** Sand that flies from its feet. back: the hind feet do it. */
function fling(p, { effects, view }, hind) {
  if (view.frame % 3) return;
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const [far, k] = hind ? [-0.12, 0.5] : [0.12, 1];
  for (let i = 0; i < 2; i += 1) {
    const side = Math.random() < 0.5 ? 0.1 : -0.1;
    effects.add('dust', p.x + s * far + c * side, p.y + 0.04, p.z + c * far - s * side, { size: 0.012 + Math.random() * 0.02, vx: (-s * (0.9 + Math.random()) + c * side * 3) * k, vy: (0.5 + Math.random() * 0.5) * k, vz: (-c * (0.9 + Math.random()) - s * side * 3) * k, fall: 3.4, life: 0.7, grow: 0.05 });
  }
}

function show(dt, p, game) {
  const { g, follow, view } = game;
  g.people.burrow ??= new Inside(view, g.people, g.place.id);
  const { burrow: eyes } = g.people;
  eyes.lay(p.nest);
  if (p.state === 'dig' || (p.state === 'nest' && p.clip === 'scoop')) fling(p, game, p.state === 'nest');
  if (p.state === 'shell') { g.wake = true; g.blink = damp(g.blink ?? 0, 0.93, 7, dt); } // it sees nothing in there
  // tender plants shine
  g.glint = (g.glint ?? 0) - dt;
  if (g.glint <= 0 && !p.den && p.around.length && p.state !== 'sleep') { g.glint = 0.12; const f = p.around[Math.floor(Math.random() ** 1.6 * p.around.length)]; if (p.life.full(f)) game.effects.add('spark', f.x + (Math.random() - 0.5) * 0.25, f.y + 0.05 + Math.random() * 0.12, f.z + (Math.random() - 0.5) * 0.25, { size: 0.02, vy: 0.05, fall: 0, life: 0.8, spin: 1.2 }); }
  const flatView = !view.xr; // with a headset the head decides where the eye is
  eyes.open(p.den && flatView ? p.den : null);
  if (!p.den || !flatView) { p.side = undefined; p.tone = 1; return; }
  const full = p.crowd && (p.smoke?.t < 60 || p.guests.some((c) => c.down === null || Math.abs(c.down - c.seat) > 0.1)); // room for everybody in the picture
  follow.view = eyes.look(dt, p.down, full ? 1 : 0);
  follow.free = 0;
  p.side = follow.view;
  p.tone = eyes.light(p.down, p.x, p.y, p.z);
  p.life.all.forEach((c) => { if (c.b === p.den) c.tone = c.down > -0.3 ? eyes.light(c.down, c.x, c.y, c.z) : 1; });
}
