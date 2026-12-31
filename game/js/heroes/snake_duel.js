// The duel of an indigo snake with a venomous one. The rattler lies coiled, warns, draws back and strikes. Whoever pulls its head away in time finds it stretched out on the ground, seizes its head, presses it down and swallows it head first.
// c.duel: { stage, t (seconds in it), wait (until it strikes), miss (strikes that hit nothing) }. p.rival: the snake it is up against. p.grip: what it holds down: { c, k (0 to 1), left (seconds), down (m swallowed) }.
import { SPECIES } from '../species.js';
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import Body from './snake_body.js';

export const RATTLER = 'eastern_diamondback_rattlesnake';
export const VENOM = [RATTLER, 'florida_cottonmouth'];
const [TELL, DART, SPENT] = [0.85, 0.15, 1.2]; // seconds: it draws back, it strikes, it lies there stretched out
const NOTICE = 2.3; // m at which it begins to warn
const CLOSE = 0.8; // m at which it dares to strike
const HIT = 0.14; // m round the end of its strike where it hits
const GULP = 5.5; // seconds until a snake is swallowed
const { sin, cos } = Math;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- the other one ----
/** How it lies: in a ring on the ground, with its neck across to the front. */
function coil(c, land) {
  const { coils: b, yaw } = c;
  const step = 0.012;
  const ring = Math.max(0.085, (b.long - b.front) / 5.2);
  const side = [cos(yaw), -sin(yaw)];
  const [ax, az] = [c.x + side[0] * ring, c.z + side[1] * ring];
  const points = [];
  for (let d = b.front; d > 0; d -= step) points.push([ax + sin(yaw) * d, az + cos(yaw) * d]);
  let [a, r] = [0, ring];
  for (let d = 0; d < b.long - b.front + 0.1; d += step) { points.push([c.x + side[0] * cos(a) * r - sin(yaw) * sin(a) * r, c.z + side[1] * cos(a) * r - cos(yaw) * sin(a) * r]); a += step / r; r += step * 0.012; }
  b.lay(points.map(([x, z]) => [x, land.height(x, z), z]));
}

/** Where the head of a snake that gathers itself is, seen from above. */
const spot = ({ coils: b }) => { b.shape(); const [x, , z] = b.skull.p; return { x, z }; };
const snout = (c) => { const [x, , z] = c.coils.mouth(); return { x, z }; };

function turnStage(c, stage) { Object.assign(c.duel, { stage, t: 0 }); }

const RIVAL = {
  think: () => true,
  step(life, c, dt, player) {
    const { duel: q, coils: b } = c;
    const p = player.rival === c ? player : null;
    q.t += dt;
    q.alone = p || player.foe === c ? 0 : (q.alone ?? 0) + dt;
    if (q.alone > 8) { Object.assign(c, { s: SPECIES[c.s.id], keep: false, hero: null, coils: null, duel: null, from: null, glow: 0, flash: 0, t: 3 }); return; } // nobody wants anything from it any more: it goes its way
    c.t = 5;
    life.play(c, 'idle');
    if (['held', 'gulp'].includes(q.stage)) return; // it is in the hands of grip()
    const at = p && spot(p);
    const d = p ? flat(p, c) : 1e9;
    const to = { shake: 0, gather: 0.75, lift: 0.18, jaw: 0, aim: 0 };
    if (q.stage === 'calm') {
      if (d < NOTICE && !p.den) { turnStage(c, 'wary'); q.wait = life.rnd.range(1.6, 2.6); p.on('rattle', c); }
      Object.assign(to, { gather: 0.6, lift: 0.05 });
    } else {
      to.shake = c.s.id === RATTLER ? 1 : 0.5;
      if (d > NOTICE * 1.6) turnStage(c, 'calm');
    }
    if (q.stage === 'wary') {
      const way = Math.atan2(at?.x - c.x, at?.z - c.z);
      if (p) c.yaw = turnTo(c.yaw, way, 1.7 * dt);
      Object.assign(to, { gather: 0.95, lift: 0.5 });
      if (d < CLOSE + 0.35) q.wait -= dt * (d < CLOSE ? 1 : 0.4);
      if (q.wait < 0 && d < CLOSE + 0.35 && Math.abs(around(c.yaw, way)) < 0.35) { turnStage(c, 'tell'); q.goal = at; p.on('tell', c); } // from now on it aims at this spot
    } else if (q.stage === 'tell') {
      Object.assign(to, { gather: 1.25, lift: 0.75, jaw: 0.5 * smooth(0.3, 0.8, q.t / TELL) });
      c.flash = 0.35 + 0.35 * sin(q.t * 22);
      if (q.t > TELL) dart(c, q.goal);
    } else if (q.stage === 'strike') {
      const k = smooth(0, 1, q.t / DART);
      Object.assign(b, { gather: lerp(1.25, 0, k), lift: lerp(0.75, 0.12, k), jaw: 1, aim: q.aim * k });
      Object.assign(to, { gather: b.gather, lift: b.lift, jaw: 1, aim: b.aim });
      if (q.t >= DART) landed(c, p);
    } else if (q.stage === 'spent') {
      Object.assign(to, { gather: 0, lift: 0, aim: q.aim, jaw: 0.3 * smooth(0.4, 0, q.t) });
      c.glow = p && flat(p, snout(c)) < 1 ? 1 : 0.3;
      if (q.t > SPENT + Math.min(1.2, q.miss * 0.3)) { c.glow = 0; turnStage(c, 'back'); }
    } else if (q.stage === 'back' && q.t > 0.5) { turnStage(c, 'wary'); q.wait = life.rnd.range(1.1, 2.2); }
    if (!['strike', 'spent'].includes(q.stage)) { c.glow = q.stage === 'calm' ? 0 : c.glow * 0.9; coil(c, life.land); }
    if (q.stage !== 'tell') c.flash = 0;
    b.ease(dt, to, q.stage === 'tell' ? 9 : 5);
    Object.assign(c, { h: life.land.height(c.x, c.z), pitch: 0, roll: 0, bend: 0, v: 0 });
    c.y = c.h;
  },
};

/** The strike goes to a spot, and nothing can turn it any more. */
function dart(c, at) {
  const b = c.coils;
  const ring = Math.max(0.085, (b.long - b.front) / 5.2);
  const root = { x: c.x + cos(c.yaw) * ring, z: c.z - sin(c.yaw) * ring };
  const d = flat(at, root);
  c.duel.goal = { x: at.x, z: at.z };
  c.duel.aim = clamp(around(c.yaw, Math.atan2(at.x - root.x, at.z - root.z)) * 1.3, -0.7, 0.7);
  c.duel.far = d;
  turnStage(c, 'strike');
}

/** The end of a strike: did it meet a head? */
function landed(c, p) {
  const { duel: q } = c;
  turnStage(c, 'spent');
  if (!p || p.grip) return;
  const head = spot(p);
  const k = Math.max(0, 1 - 0.12 / Math.max(q.far, 0.12)); // whoever comes closer meanwhile runs into it
  const mid = { x: lerp(c.x, q.goal.x, k), z: lerp(c.z, q.goal.z, k) };
  const near = Math.min(flat(head, q.goal), flat(head, mid), flat(head, c) < q.far * 0.8 ? 0 : 1);
  if (near < HIT && q.far < c.coils.front + 0.22 && !p.den) { q.miss = 0; q.t = SPENT * 0.7; bitten(p, c); } else { q.miss += 1; p.on('dodged', c); }
}

/** Its venom does little to an indigo snake: a bite hurts, but it never kills. */
function bitten(p, c) {
  p.bites = (p.bites ?? 0) + 1;
  p.hearts = Math.max(1, p.hearts - 1);
  Object.assign(p, { flash: 1, grace: Math.max(p.grace, 1.5), guard: 0.5 });
  p.on('bitten', c);
}

/** A venomous snake that lies coiled from now on. at: { x, z, yaw }. */
function coiled(life, c) {
  const { head } = life.herd.kinds[c.s.id];
  const s = { ...c.s, way: RIVAL, eats: new Set() };
  Object.assign(c, { s, keep: true, goal: null, prey: null, state: 'idle', coils: new Body(head, c.size, 0.6), duel: { stage: 'calm', t: 0, wait: 2, miss: 0 } });
  c.hero = { pose: (own, herd, first) => { own.coils.write(herd.data, (n) => herd.spot(first + n), own, clamp(life.time - (own.drawn ?? 0), 0, 0.1)); own.drawn = life.time; } }; // eslint-disable-line no-param-reassign
  coil(c, life.land);
  return c;
}

/** Brings a rattlesnake into the neighborhood, with a trail that leads from the player to it. */
export function challenge(p, [from, to] = [13, 20]) {
  const { life, land } = p;
  const { rnd } = life;
  const good = (h, x, z) => h > 0.4 && !land.clearOf({ x, z }, 0.6) && land.coverAt(x, z, 0) < 0.95 && life.tops(x, z, 0.8, (k) => k.top > 0.3).length === 0;
  const at = land.find(rnd, p.x, p.z, from, to, good, 200) ?? land.find(rnd, p.x, p.z, 6, 30, (h) => h > 0.2, 100);
  const a = Math.atan2(at.x - p.x, at.z - p.z);
  const c = life.add(SPECIES[RATTLER], at.x, at.z, { size: 0.95, yaw: a + 2.5 });
  c.from = { x: p.x + sin(a) * 2.2, z: p.z + cos(a) * 2.2 };
  return coiled(life, c);
}

/** A wild one that it meets is up for a duel as well. */
export function meet(p) {
  const { life } = p;
  if (p.rival && (!p.rival.alive || !life.all.includes(p.rival))) p.rival = null;
  if (p.rival && flat(p.rival, p) < 6) return;
  const c = life.all.find((q) => q.alive && !q.air && !q.b && VENOM.includes(q.s.id) && (q.duel || !q.keep) && q.h > -0.05 && flat(q, p) < NOTICE + 0.4);
  if (c && !c.duel) coiled(life, c);
  p.rival = c ?? null;
}

/** Is it time to look out? */
export const faces = (p) => Boolean(p.rival && !p.grip && !p.den && !p.trunk && p.rival.duel.stage !== 'calm' && flat(p.rival, p) < NOTICE * 1.6);
/** Lies the head of the other one there for the taking? */
export const open = (p) => faces(p) && ['spent', 'back'].includes(p.rival.duel.stage) && flat(p, snout(p.rival)) < 0.95;

// ---- the player's side ----
/** Its head shoots at the other one. Too early, and it runs into the strike. */
export function seize(p) {
  const c = p.rival;
  if (!open(p)) {
    if (['wary', 'tell'].includes(c.duel.stage) && flat(p, c) < CLOSE + 0.4) { p.guard = 0; dart(c, { x: p.x, z: p.z }); p.on('early', c); }
    return false;
  }
  c.coils.freeze();
  Object.assign(c, { glow: 0, flash: 0 });
  turnStage(c, 'held');
  const m = snout(c);
  Object.assign(p, { grip: { c, k: 0.15, left: 9, down: 0, t: 0, at: m }, guard: 0, v: 0 });
  p.on('seized', c);
  return true;
}

/** Back with the head. */
export function duck(p) { Object.assign(p, { guard: 1.25, ducked: 0.75 }); p.on('duck'); }

/** Holds it down, then swallows it. Each press counts, and so does holding on. */
export function grip(p, dt, input) {
  const { grip: g, coils, life } = p;
  const { c } = g;
  const { coils: b } = c;
  g.t += dt;
  p.grace = Math.max(p.grace, 0.5); // nobody else gets a chance now
  const m = coils.mouth();
  b.hold = b.hold ? b.hold.map((v, k) => damp(v, m[k], 14, dt)) : [g.at.x, c.h + 0.03, g.at.z];
  if (c.duel.stage === 'held') {
    if (input.took('main')) { g.k += 0.17; p.on('press', c); }
    g.k = clamp(g.k + dt * (input.held.main ? 0.30 : -0.07));
    g.left -= dt;
    b.ease(dt, { writhe: 1 - 0.75 * g.k, shake: 1, jaw: 0.2 }, 8);
    coils.ease(dt, { jaw: 0.55, nod: 0.25, lift: 0, gather: 0.12 }, 10);
    if (g.k >= 1) { turnStage(c, 'gulp'); Object.assign(coils, { full: 1, gut: 0 }); p.on('pinned', c); } else if (g.left <= 0) { loose(p); p.on('slip', c); }
    return;
  }
  // head first, and the rest slides after it
  const k = clamp(c.duel.t / GULP);
  g.down = b.long * smooth(0, 1, k) * 1.03;
  b.sunk = Math.max(0.001, g.down);
  coils.gut = Math.min(g.down * 0.8, coils.long * 0.55);
  b.ease(dt, { writhe: 0.10 * (1 - k), shake: 0.4 * (1 - k) }, 5);
  coils.ease(dt, { jaw: 0.62 + 0.2 * sin(c.duel.t * 5.5), nod: 0.10, lift: 0.05, gather: 0.12 + 0.05 * sin(c.duel.t * 2.7) }, 9);
  if (k < 1) return;
  Object.assign(p, { grip: null, rival: null, guard: 0, wins: p.wins + 1 });
  coils.jaw = 0.1;
  p.food = Math.min(1, p.food + 0.6);
  c.keep = false;
  life.eaten(c, p);
  p.on('eat', c);
}

/** It has got away, and coils up again. */
export function loose(p) {
  const { c } = p.grip;
  Object.assign(c.coils, { hold: null, writhe: 0, sunk: 0 });
  const [x, , z] = c.coils.at(c.coils.long * 0.6)[0];
  Object.assign(c, { x, z });
  p.grip = null;
  p.coils.full = 0;
  turnStage(c, 'back');
}
