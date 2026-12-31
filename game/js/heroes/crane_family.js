// The family of the sandhill crane you play: a mate that walks along and helps, and one or two young, called colts, that cannot fly yet and are fed from the bill.
import { SPECIES } from '../species.js';
import { around, clamp, damp, turnTo } from '../util.js';

export const CRANE = 'sandhill_crane';
export const OPEN = `${CRANE}_open`; // the body with open wings: for the dance, and for standing up to a hunter
export const COLT = `${CRANE}_young`;
export const HUNGRY = 0.6; // below this a colt begs
const LAST = 175; // seconds that a full belly lasts
const FAR = 34; // m: beyond this the young keep to the other parent
/** Is somebody playing this crane right now? In free roam a visitor may let it go, and the family lives on by itself. */
export const played = (f) => f.p.life.time - f.seen < 1;
const WINGS = ['bow', 'leap', 'toss', 'stand', 'march', 'kick'];

export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const way = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const nearest = (list, p) => list.reduce((a, b) => (!a || flat(b, p) < flat(a, p) ? b : a), null);

// ---- movements ----
/** Starts a movement of a grown crane. Those with open wings are made by the other body. */
export function act(life, c, clip, once = true, phase = 0) {
  const skin = WINGS.includes(clip) && life.herd.kinds[OPEN] ? OPEN : null;
  if (!once && c.clip === clip && (c.skin ?? null) === skin) return;
  const same = (c.skin ?? null) === skin;
  Object.assign(c, { old: same ? c.clip : 'idle', oldPhase: same ? c.phase : 0, oldAir: false, mix: 1, clip, phase, once, skin });
}
/** Closes the wings: the open body folds them, then the usual one takes over. */
export function fold(c) { if (c.skin) Object.assign(c, { old: c.clip, oldPhase: c.phase, oldAir: false, mix: 1, clip: 'idle', phase: 0, once: false }); }
/** Back to the usual body. */
export function bare(life, c) { if (c.skin) Object.assign(c, { skin: null, mix: 0, clip: 'idle', phase: 0, once: false }); else if (c.once) life.play(c, 'idle'); }
export const lasts = (life, c) => life.herd.kinds[c.skin ?? c.s.id]?.head.clips[c.clip]?.seconds ?? 1.5;
export const move = (life, c, dt) => life.advance(c, dt / lasts(life, c));

/** Where the tip of the bill is (side, up, ahead, in cm) at 13 moments of a movement. From the bones of the model. */
const BILL = {
  move: [[-1, 101, 33], [0, 101, 27], [1, 101, 24], [1, 101, 32], [1, 101, 40], [1, 101, 39], [1, 101, 33], [0, 101, 27], [-1, 101, 24], [-1, 101, 32], [-1, 101, 40], [-1, 101, 39], [-1, 101, 33]],
  peck: [[0, 110, 33], [0, 107, 41], [1, 70, 66], [2, 23, 51], [2, 16, 43], [2, 16, 43], [2, 16, 43], [2, 18, 46], [2, 31, 57], [1, 68, 66], [0, 100, 50], [0, 109, 37], [0, 110, 33]],
  probe: [[0, 110, 33], [2, 37, 61], [2, 14, 41], [2, 16, 40], [2, 8, 42], [2, 15, 41], [-3, 8, 45], [-3, 11, 45], [0, 13, 43], [3, 11, 40], [0, 14, 53], [0, 71, 47], [0, 110, 33]],
  give: [[0, 110, 33], [0, 107, 40], [0, 84, 61], [1, 50, 65], [1, 47, 65], [1, 43, 63], [1, 47, 65], [1, 52, 66], [1, 47, 65], [1, 48, 65], [0, 78, 64], [0, 107, 41], [0, 110, 33]],
  toss: [[0, 110, 33], [0, 108, 38], [1, 48, 65], [2, 16, 43], [2, 16, 43], [2, 20, 47], [0, 109, 47], [0, 123, 21], [0, 122, 24], [0, 120, 26], [0, 114, 32], [0, 110, 33], [0, 110, 33]],
};
/** The tip of the bill in the world. */
export function bill(c) {
  const list = BILL[c.clip] ?? [[-1, 111, 31]];
  const t = clamp(c.phase) * (list.length - 1);
  const [a, b] = [list[Math.floor(t)], list[Math.ceil(t)]];
  const [side, up, ahead] = a.map((v, i) => ((v + (b[i] - v) * (t % 1)) / 100) * c.size);
  const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
  return { x: c.x + s * ahead + k * side, y: c.y + up, z: c.z + k * ahead - s * side };
}

// ---- what a bill holds ----
const HELD = { think: () => true, step() {} };
/** A thing with a body of its own. It counts as a crane, so nobody meets a "tuft of grass" as an animal. */
export function thing(life, body, at, more = {}, how = HELD) {
  const c = life.add({ ...SPECIES[CRANE], wings: body, way: how }, at.x, at.z, { air: true, keep: true, size: 1, tone: 1, state: 'held', ...more });
  c.y = at.y;
  return c;
}
/** Takes something into the bill. s: what it is, body: what it looks like where that is not its own body. */
export function hold(life, c, s, body, size = 1) {
  const at = bill(c);
  const q = thing(life, body ?? s.id, at, { size });
  if (!body) Object.assign(q, { s: { ...s, way: HELD }, air: Boolean(s.wings) });
  c.load = { c: q, s, t: 0 }; // eslint-disable-line no-param-reassign
}
export function drop(life, c) { if (!c.load) return; const i = life.all.indexOf(c.load.c); if (i >= 0) life.all.splice(i, 1); c.load = null; } // eslint-disable-line no-param-reassign
export function carry(life, c, dt) {
  const { load } = c;
  if (!load) return;
  load.t += dt;
  if (c.clip === 'idle') c.phase = 0; // the head keeps still, or the bill would leave its load behind
  Object.assign(load.c, bill(c), { yaw: c.yaw + 1.57, pitch: 0, roll: 0 });
  load.c.phase = (load.c.phase + dt) % 1;
}

// ---- walking ----
function tread(life, c, dt, speed) {
  life.walk(c, dt, speed);
  life.land.clearOf(c, 0.14 * c.size);
  c.h = life.land.height(c.x, c.z);
  c.y = damp(c.y, c.h, 14, dt);
  life.lean(c, dt);
}
/** Goes to a spot and says whether it is there. */
function go(life, c, dt, to, speed, near) {
  const there = flat(c, to) < near;
  if (there && c.v < 0.12) return true;
  Object.assign(c, { goal: there ? null : to, state: there ? 'idle' : 'go' });
  tread(life, c, dt, speed);
  life.step(c, dt, false);
  return false;
}
/** Stands and does something on the spot. */
function stay(life, c, dt, clip, face = null) {
  c.goal = null;
  c.v = damp(c.v, 0, 9, dt);
  c.y = damp(c.y, life.land.height(c.x, c.z), 14, dt);
  if (face !== null) c.yaw = turnTo(c.yaw, face, 4 * dt);
  life.play(c, clip);
  move(life, c, dt);
}
const beside = (p, a, far) => ({ x: p.x + Math.sin(p.yaw + a) * far, z: p.z + Math.cos(p.yaw + a) * far });

// ---- the young ----
/** The parent a colt walks with: you, unless you are in the air or far away. */
const lead = (f, c) => (f.p.alive && !f.p.air && flat(f.p, c) < FAR ? f.p : f.mate);

/** Down into the grass, flat, until a parent calls. */
export function hide(life, c) {
  if (c.hid) return;
  const at = [1.2, 2.2, 3.4].flatMap((r) => [0, 1, 2, 3, 4, 5].map((i) => ({ x: c.x + Math.sin(i * 1.05 + r) * r, z: c.z + Math.cos(i * 1.05 + r) * r }))).filter((q) => { const h = life.land.height(q.x, q.z); return h > 0.01 && h < 2 && life.land.coverAt(q.x, q.z, 0) > 0.35; })[0];
  Object.assign(c, { hid: at ?? { x: c.x, z: c.z }, down: false, lies: 0, meal: 0 });
}

const YOUNG = {
  id: COLT, kind: 'walk', fearless: true, zone: [-0.24, 9], like: [0.02, 1], walk: 0.55, run: 2.3, sight: 5, far: 24, feed: 0, reach: 0.2, eats: new Set(), size: [0.95, 1.04], bite: [0, 0.3], group: 1,
  way: {
    think: () => true,
    step(life, c, dt) {
      const { f } = c;
      const { p, mate } = f;
      const one = lead(f, c);
      if (played(f)) c.fill = Math.max(0, c.fill - dt / LAST);
      if (c.hop > 0) { c.hop -= dt; if (c.hop <= 0) { c.hop = 0; c.dances = 1.5; life.play(c, 'hop', 0, true); } }
      if (c.dances > 0) { c.dances -= dt; stay(life, c, dt, 'hop', way(c, one)); return; }
      if (c.hid) {
        if (!c.down) { c.down = go(life, c, dt, c.hid, YOUNG.run, 0.25) || (c.lies += dt) > 2.5; return; }
        c.lies += dt;
        stay(life, c, dt, 'hide');
        if (!f.raid && c.lies > 16) c.hid = null; // nobody called: it gets up by itself
        return;
      }
      if (c.meal > 0) { c.meal -= dt; stay(life, c, dt, 'eat'); return; }
      const d = flat(c, one);
      if (d > 26) { c.lost = (c.lost ?? 0) + dt; if (c.lost > 9) { c.lost = 0; const at = life.land.find(life.rnd, one.x, one.z, 7, 13, (h) => h > -0.2 && h < 2, 40); if (at) Object.assign(c, { x: at.x, z: at.z }); } } else c.lost = 0; // it found no way round and comes from another side
      if (p.state === 'sleep' || (f.roost && d < 3 && one.v < 0.1)) { if (go(life, c, dt, beside(one, 2.2 + c.side * 0.5, 0.8), 0.6, 0.35)) stay(life, c, dt, 'doze'); return; }
      const { raid } = f;
      if (raid?.seen && flat(raid.c, c) < 14) { // it runs to its parents, away from the hunter
        const safe = nearest(p.air ? [mate] : [p, mate], c);
        const a = way(raid.c, safe);
        go(life, c, dt, { x: safe.x + Math.sin(a) * 1.1, z: safe.z + Math.cos(a) * 1.1 }, YOUNG.run, 0.3);
        return;
      }
      const giver = [played(f) ? p : mate, mate].find((q) => q.load && !q.air && flat(q, c) < 16);
      if (c.fill < HUNGRY && giver) { // food in a bill: it comes running, and begs
        const a = way(giver, c);
        if (go(life, c, dt, { x: giver.x + Math.sin(a) * 0.8, z: giver.z + Math.cos(a) * 0.8 }, YOUNG.run, 0.22)) stay(life, c, dt, 'beg', way(c, giver));
        else if (c.v < 0.1) c.yaw = turnTo(c.yaw, way(c, giver), 4 * dt);
        c.cry = (c.cry ?? 0) - dt;
        if (c.cry <= 0) { c.cry = life.rnd.range(0.7, 1.5); p.on('peep', c); }
        return;
      }
      const slow = c.fill < 0.15 ? 0.75 : 1; // weak with hunger
      if (one.v > 0.25 || d > 2.6 || c.comes > 0) {
        c.comes = Math.max(0, (c.comes ?? 0) - dt);
        c.spot = null;
        go(life, c, dt, beside(one, Math.PI + c.side * 0.55, 1.15 + 0.35 * (c.side > 0)), Math.min(YOUNG.run, 0.35 + d * 0.62) * slow, 0.3);
        return;
      }
      // the parents stand: it looks for something to peck at itself
      c.busy = (c.busy ?? 0) - dt;
      if (c.busy <= 0) { c.busy = life.rnd.range(2.6, 5.5); c.spot = beside(one, life.rnd() * 6.28, life.rnd.range(0.9, 2)); if (life.rnd() < 0.25 && c.fill < HUNGRY) p.on('peep', c); }
      if (c.spot && go(life, c, dt, c.spot, 0.4, 0.2)) stay(life, c, dt, c.busy < 2.4 ? 'eat' : 'idle');
    },
  },
};

// ---- the mate ----
const MATE = {
  think: () => true,
  step(life, c, dt) {
    const { f } = c;
    const { p, raid, colts } = f;
    c.t2 = Math.max(0, (c.t2 ?? 0) - dt);
    c.brave = false;
    carry(life, c, dt);
    if (f.dance && !played(f)) { f.dance = null; bare(life, c); } // the visitor has let your crane go
    if (c.sings > 0) { c.sings -= dt; stay(life, c, dt, 'call'); if (c.sings <= 0) bare(life, c); return; }
    if (f.dance) return; // it moves with you: sandhill_crane.js
    if (c.bows > 0) { c.bows -= dt; c.goal = null; c.v = 0; c.yaw = turnTo(c.yaw, way(c, p), 4 * dt); move(life, c, dt); if (c.bows > 0 && !raid) return; c.bows = 0; bare(life, c); }
    if (raid?.seen && raid.c.mood !== 'leave') { // between the hunter and the young
      if (c.gives || c.digs) { Object.assign(c, { gives: null, digs: 0 }); drop(life, c); bare(life, c); }
      const child = nearest(colts, raid.c) ?? p;
      const d = flat(child, raid.c) || 1;
      const k = Math.min(1.7, d * 0.45);
      const at = { x: child.x + ((raid.c.x - child.x) / d) * k, z: child.z + ((raid.c.z - child.z) / d) * k };
      if (flat(c, at) > 1.6 && c.t2 <= 0) { bare(life, c); go(life, c, dt, at, 2.4, 0.4); return; }
      c.brave = d < 9;
      if (c.brave && c.clip !== 'stand') act(life, c, 'stand', false);
      c.goal = null; c.v = 0;
      c.yaw = turnTo(c.yaw, way(c, raid.c), 4 * dt);
      if (c.brave) move(life, c, dt); else stay(life, c, dt, 'watch');
      return;
    }
    if (c.skin) { if (c.clip !== 'idle') { fold(c); c.t2 = 0.2; } if (c.t2 > 0) { move(life, c, dt); return; } bare(life, c); }
    if (p.state === 'sleep') { if (go(life, c, dt, beside(p, 1.2 * c.side, 1.15), 0.7, 0.4)) stay(life, c, dt, 'sleep'); return; }
    if (c.gives) { // food for a colt
      c.gives.t += dt;
      const { child, t } = c.gives;
      if (!colts.includes(child) || child.hid) { c.gives = null; drop(life, c); bare(life, c); return; }
      if (!c.gives.near) { c.gives.near = go(life, c, dt, child, 1.3, 1) || t > 9; if (c.gives.near) { c.gives.t = 0; life.play(c, 'give', 0, true); } return; }
      c.goal = null; c.v = 0; c.yaw = turnTo(c.yaw, way(c, child), 5 * dt); move(life, c, dt);
      if (t > 0.8 && c.load) { drop(life, c); feed(f, child, c); }
      if (t > 1.45) { c.gives = null; bare(life, c); }
      return;
    }
    if (c.digs > 0) { c.digs -= dt; c.goal = null; c.v = 0; move(life, c, dt); if (c.digs <= 0) { bare(life, c); const child = colts.filter((k) => !k.hid).sort((a, b) => a.fill - b.fill)[0]; if (child && child.fill < HUNGRY && life.time - (c.gave ?? -30) > 38) { c.gave = life.time; hold(life, c, SPECIES.american_bird_grasshopper, 'tawny_mole_cricket'); c.gives = { child, t: 0 }; } } return; }
    const away = p.air || flat(p, c) > FAR;
    const one = away ? colts[0] ?? c : p;
    const d = flat(c, one);
    if (!away && d > 26) { c.lost = (c.lost ?? 0) + dt; if (c.lost > 9) { c.lost = 0; const at = life.land.find(life.rnd, one.x, one.z, 7, 13, (h) => h > -0.3 && h < 2, 40); if (at) Object.assign(c, { x: at.x, z: at.z }); } } else c.lost = 0;
    if (d > (away ? 5 : 3.6) || one.v > 0.3) { go(life, c, dt, beside(one, 0.95 * c.side, 2.5), clamp(0.3 + d * 0.32, 0.5, 2.4), 0.5); return; }
    c.busy = (c.busy ?? 2) - dt;
    if (c.busy > 0) { stay(life, c, dt, c.watch ? 'watch' : 'idle'); return; }
    // it stands guard, or looks for food itself
    c.busy = life.rnd.range(2.5, 6);
    c.watch = life.rnd() < 0.55;
    if (!c.watch) { c.digs = 1.5; life.play(c, 'probe', 0, true); }
  },
};

/** A colt gets something to eat. */
export function feed(f, c, from) {
  Object.assign(c, { fill: Math.min(1, c.fill + 0.55), meal: 1.7 });
  if (from === f.p) f.given = (f.given ?? 0) + 1; // eslint-disable-line no-param-reassign
  f.p.on(from === f.p ? 'fed' : 'helped', c);
}

// ---- the family ----
const left = {}; // how many colts lived through the day before, by day: a family stays what it is

export function family(p) {
  const { life } = p;
  const f = { p, colts: [], mate: null, raid: null, dance: null, wait: life.rnd.range(48, 62), seen: 0, lost: 0 };
  p.family = f; // eslint-disable-line no-param-reassign
  const at = (from, to) => life.land.find(life.rnd, p.x, p.z, from, to, (h) => h > -0.12 && h < 0.9, 60) ?? p;
  const [ax, az] = [p.x + Math.sin(p.yaw + 0.5) * 2.4, p.z + Math.cos(p.yaw + 0.5) * 2.4]; // ahead of you, so that it is in the first picture
  const m = life.land.find(life.rnd, ax, az, 0, 0.8, (h) => h > -0.12 && h < 0.9, 40) ?? at(1.4, 3);
  f.mate = life.add({ ...SPECIES[CRANE], way: MATE, zone: [-0.32, 9] }, m.x, m.z, { keep: true, kin: p, mate: true, size: 1.05, f, side: life.rnd() < 0.5 ? 1 : -1 });
  const lay = () => {
    const day = life.hunt.day ?? 1;
    const n = day > 1 ? left[day] ?? 2 : 2;
    f.colts = Array.from({ length: n || 2 }, (_, i) => { const c = at(0.9, 1.8); return life.add(YOUNG, c.x, c.z, { keep: true, kin: p, young: true, f, side: i ? 1 : -1, fill: 0.34 + 0.2 * i }); });
    p.on('family', { again: n === 0 });
  };
  if (life.herd.open) life.herd.open([COLT, OPEN, 'tawny_mole_cricket', 'grass_tuft']).then(lay, () => {}); else lay(); // without a screen there is nothing to load
  return f;
}

/** What the next day begins with. */
export function keep(f, day) { left[day + 1] = f.colts.length; }

/** Everyone within hearing comes, and whoever lay flat gets up. */
export function gather(f) { f.colts.forEach((c) => Object.assign(c, { hid: null, down: false, comes: 5, lies: 0 })); }

/** A colt is gone. */
export function lose(f, c, by) {
  const { life } = f.p;
  f.colts.splice(f.colts.indexOf(c), 1);
  const i = life.all.indexOf(c);
  if (i >= 0) life.all.splice(i, 1);
  f.lost += 1;
  f.p.on('lost', { by, x: c.x, y: c.y, z: c.z });
}

/** Is a colt hungry? The weakest one. */
export const hungriest = (f) => f.colts.filter((c) => !c.hid && c.fill < HUNGRY).sort((a, b) => a.fill - b.fill)[0] ?? null;
export const facing = (p, c) => Math.abs(around(p.yaw, way(p, c)));
