// The fawn of a Key deer, and the dog that nobody has on a leash.
// Fawn: mode heel: it follows. bed: it walks to the bed it has picked. hide: it lies flat and does not move. nurse: it drinks. bolt: it runs off and hides again. until: when it gets up by itself after an alarm. left: it could not keep up.
// Dog: mode nose: it follows a scent in wide turns. look: it has seen you. chase: it runs after you. home: somebody whistles.
import { clamp, turnTo } from '../util.js';
import { cover, seek } from '../heroes/marsh_rabbit.js';
import { apart, gait, go, lie, stand } from './bison.js';

const FAR = 26; // m from its mother at which a fawn gives up and lies down
const NOSE = 26; // seconds until the nose of a dog has found a bed
export const LURED = 36; // m from the fawn: so far a dog has to run after you
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const late = ({ hour }) => hour > 20.2 || hour < 5.2;

/** The doe, whether you are her or somebody has let her go in free roam. */
export function doe(life, c) {
  const p = c.kin;
  if (life.time - (p.now ?? 0) < 0.5) return p;
  if (!c.wild || !life.all.includes(c.wild)) c.wild = life.all.find((q) => q.mind?.p === p);
  return c.wild ?? p;
}

/** Where a fawn lies down: it picks the spot itself, in the thickest leaves near its mother. */
export function bed(life, from, far = 4) {
  let best = null;
  seek(life, from, 0.4, far, ({ x, z, h }) => {
    if (h < 0.12 || life.land.clearOf({ x, z }, 0.25)) return false;
    const thick = cover(life, x, z);
    if (!best || thick > best.thick) best = { x, z, h, thick };
    return thick > 0.95;
  });
  return best;
}

export const FAWN = {
  id: 'key_deer_fawn', kind: 'walk', fearless: true, zone: [-9, 9], like: [0.1, 9], walk: 1.1, run: 6, sight: 6, far: 40, feed: 0, reach: 0.2, eats: new Set(), size: [0.96, 1.04],
  way: {
    think: () => true,
    step(life, c, dt) {
      const m = doe(life, c);
      const { side } = c;
      const alone = m !== c.kin; // you are somebody else now: nobody calls it, so it goes back to her by itself
      if (alone && c.mode === 'nurse') heel(c);
      if (alone && c.mode === 'hide') c.until = Math.min(c.until, life.time + 20);
      const d = flat(c, m);
      const [s, k] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      let [to, speed, down, rest] = [null, 0, false, 'hide'];
      c.away = d;
      c.milk = Math.max(0, c.milk - dt / 330);
      if (c.mode === 'bed' || c.mode === 'bolt') {
        to = c.bed;
        speed = c.mode === 'bolt' ? 6 : 1.2;
        c.tries += dt;
        if (flat(c, c.bed) < 0.3 || c.tries > 12) { c.mode = 'hide'; to = null; }
      }
      if (c.mode === 'hide') {
        down = true;
        if (c.low >= 1 && !c.lies) { c.lies = true; m.on?.('hidden', c); }
        if (c.until < life.time) heel(c);
      } else if (c.mode === 'nurse') {
        to = { x: m.x + k * 0.27 * side - s * 0.12, z: m.z - s * 0.27 * side - k * 0.12 }; // at her flank, nose under her belly
        if (flat(c, to) < 0.12) { to = null; c.yaw = turnTo(c.yaw, m.yaw + Math.PI + 0.5 * side, 4 * dt); c.drinks = true; }
        speed = 1.3;
      } else if (c.mode === 'heel') {
        const at = { x: m.x + k * 0.75 * side - s * 0.6, z: m.z - s * 0.75 * side - k * 0.6 };
        const off = flat(c, at);
        if (off > (m.v > 0.3 ? 0.3 : 1.6)) to = at;
        speed = clamp(m.v + off * 0.9, 0.5, 7.5);
        if (m.low > 0.9 && !to) { down = true; rest = late(life) ? 'sleep' : 'rest'; }
        if (d > FAR && !alone) { Object.assign(c, { mode: 'hide', until: 1e9, lies: true, left: true }); m.on?.('behind', c); }
      }
      if (lie(life, c, dt, down && !to, rest)) { c.v = 0; stand(life, c, dt); return; }
      go(life, c, dt, to, speed * (c.floats ? 0.35 : 1));
      if (c.mode !== 'nurse') apart(c, m, 0.5);
      gait(life, c, dt, c.mode === 'nurse' && !to ? 'nurse' : 'idle');
    },
  },
};
/** Up, and to her side. */
export const heel = (c) => Object.assign(c, { mode: 'heel', until: 1e9, lies: false, left: false, drinks: false });
/** To a bed that it knows. */
export const hide = (c, at, mode = 'bed') => Object.assign(c, { mode, bed: at, tries: 0, until: 1e9, lies: false, drinks: false });
/** Flat on the ground where it stands, until the danger is gone. */
export const drop = (life, c, long = 9) => Object.assign(c, { mode: 'hide', until: life.time + long, lies: true, low: Math.max(c.low ?? 0, 0.5) });

/** She has one fawn, a few weeks old. */
export const fawn = (p) => p.life.add(FAWN, p.x - Math.sin(p.yaw) * 0.6 + Math.cos(p.yaw) * 0.8, p.z - Math.cos(p.yaw) * 0.6 - Math.sin(p.yaw) * 0.8, { keep: true, young: true, kin: p, side: 1, yaw: p.yaw, mode: 'heel', milk: 0.85, until: 1e9, low: 0 });

// ---- a dog off its leash ----
const DOG = {
  id: 'dog', kind: 'walk', fearless: true, zone: [-9, 9], like: [0.2, 9], walk: 1.4, run: 6.8, sight: 14, far: 60, feed: 0, reach: 0.4, eats: new Set(), size: [0.98, 1.02],
  way: {
    think: () => true,
    step(life, c, dt) {
      const { young, kin: p } = c;
      const m = doe(life, young);
      const d = flat(c, m);
      const near = flat(c, young);
      let [to, speed] = [null, 0];
      c.since += dt;
      if (m !== p && c.mode !== 'home') Object.assign(c, { mode: 'home', since: 0 }); // you are somebody else now
      if (c.mode === 'nose') { // in wide turns, closer with each
        const r = Math.max(0, 15 * (1 - c.since / NOSE));
        const a = c.turn + c.since * 0.42;
        to = near < 1.6 ? null : { x: young.x + Math.sin(a) * r, z: young.z + Math.cos(a) * r };
        speed = clamp(flat(c, to ?? c) * 0.7, 1.1, 3.4);
        if (near < 2) { c.found += dt; if (c.found > 1.6) { Object.assign(c, { mode: 'home', since: 0 }); const k = 14 / Math.max(0.1, flat(young, c)); hide(young, bed(life, { x: young.x + (young.x - c.x) * k, z: young.z + (young.z - c.z) * k }, 8) ?? m, 'bolt'); m.on?.('found out', young); m.lose?.('found', c); } }
        if (d < 5) Object.assign(c, { mode: 'look', since: 0 });
      } else if (c.mode === 'look') {
        c.yaw = turnTo(c.yaw, Math.atan2(m.x - c.x, m.z - c.z), 6 * dt);
        if (c.since > 0.7) { Object.assign(c, { mode: 'chase', since: 0 }); m.on?.('chase', c); }
      } else if (c.mode === 'chase') {
        to = m;
        speed = c.s.run;
        if (d < 0.9 && p.grace <= 0) { Object.assign(c, { mode: 'home', since: 0 }); p.lose('dog', c); } else if (near > LURED || c.since > 24) { Object.assign(c, { mode: 'home', since: 0 }); m.on?.('whistle', c); }
      } else {
        to = c.from;
        speed = 5;
        if (flat(c, c.from) < 2 || c.since > 30 || (c.since > 4 && d > 60)) { life.all.splice(life.all.indexOf(c), 1); p.dog = null; }
      }
      go(life, c, dt, to, speed * (c.floats ? 0.3 : 1));
      gait(life, c, dt, 'idle');
    },
  },
};

/** It comes from where nobody looks. */
export function unleash(p) {
  const { life, land, fawn: young } = p;
  const back = (x, z) => (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw) < 5;
  const at = land.find(life.rnd, young.x, young.z, 30, 42, (h, x, z) => h > 0.2 && !land.clearOf({ x, z }, 0.6) && back(x, z), 200) ?? { x: young.x + 32, z: young.z };
  p.dog = life.add(DOG, at.x, at.z, { keep: true, light: true, kin: p, young, from: { x: at.x, z: at.z }, mode: 'nose', since: 0, found: 0, turn: Math.atan2(at.x - young.x, at.z - young.z) });
  p.on('dog', p.dog);
}
