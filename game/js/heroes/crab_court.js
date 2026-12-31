// The two crabs that matter most to a male fiddler crab: the female who watches his wave, and the rival who wants his hole.
import { SPECIES } from '../species.js';
import { around, clamp, damp, turnTo } from '../util.js';
import { WIDE } from './crab_burrow.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const REACH = 0.055; // m between two males whose claws meet

/** Sideways to a spot, as crabs walk. Returns how far it still is. */
function go(life, c, to, v, dt, clips = ['move', 'idle']) {
  const [dx, dz] = [to.x - c.x, to.z - c.z];
  const d = Math.hypot(dx, dz);
  const step = Math.min(d, v * dt);
  if (d > 0.004) { c.x += (dx / d) * step; c.z += (dz / d) * step; c.yaw = turnTo(c.yaw, Math.atan2(dx, dz) + 1.57, 6 * dt); }
  c.v = d > 0.004 ? v : 0;
  life.play(c, c.v ? clips[0] : clips[1]);
  return d;
}
const stand = (life, c, lift) => { c.h = life.land.height(c.x, c.z); c.y = c.h + lift(c.x, c.z); };
const run = (life, c, dt) => { const { seconds } = life.herd.kinds.sand_fiddler_crab.head.clips[c.clip]; life.advance(c, (dt / seconds) * (/move/i.test(c.clip) ? clamp(c.v / 0.15, 0.4, 4) : 1)); };

/** c.k: how much she likes the wave, from 0 to 1. The more, the nearer she comes. */
const SHE = {
  think: () => true,
  step(life, c, dt) {
    const { lad: p } = c;
    const den = p.home;
    if (c.down > 0) { // in the burrow, in the room at its end
      c.down = Math.min(den.long - 0.012, c.down + dt * 0.09);
      const [a, d] = den.spot(c.down);
      const s = den.steep(c.down);
      const at = den.at(c.down, -0.004);
      Object.assign(c, { x: at.x, z: at.z, h: den.h, y: den.h - d - (WIDE * 0.7) * Math.cos(s), along: a, yaw: Math.atan2(-Math.cos(den.turn), Math.sin(den.turn)), roll: -s, pitch: 0, v: 0 });
      life.play(c, 'sheIdle');
      run(life, c, dt);
      return;
    }
    const far = 0.95 - 0.83 * c.k;
    const from = Math.atan2(c.x - den.x, c.z - den.z);
    const at = c.k >= 1 && p.den ? den : { x: den.x + Math.sin(from) * far, z: den.z + Math.cos(from) * far };
    const d = go(life, c, at, c.k >= 1 && p.den ? 0.13 : 0.07, dt, ['sheMove', c.t % 9 < 4 ? 'sheEat' : 'sheIdle']);
    if (at === den && d < 0.012 && p.down > 0.08) { c.down = 0.01; p.on('follows', c); return; }
    if (!c.v) c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 3 * dt); // she looks at him
    c.pitch = 0; c.roll = 0;
    stand(life, c, p.lift);
    run(life, c, dt);
  },
};

/** c.k: how far he has been pushed back, from 0 (he sits on the door) to 1 (he gives up). */
const HE = {
  think: () => true,
  step(life, c, dt) {
    const { lad: p } = c;
    const den = p.home;
    c.pitch = 0; c.roll = 0;
    if (c.k >= 1) {
      const a = c.from;
      go(life, c, { x: den.x + Math.sin(a) * 3, z: den.z + Math.cos(a) * 3 }, 0.32, dt);
      c.gone += dt;
      if (c.gone > 5) { c.alive = false; life.all.splice(life.all.indexOf(c), 1); return; }
    } else {
      const near = !p.den && flat(c, p) < REACH * 1.9;
      c.k = Math.max(0, c.k - dt * 0.05);
      const far = 0.03 + 0.11 * c.k;
      go(life, c, { x: den.x + Math.sin(c.from) * far, z: den.z + Math.cos(c.from) * far }, flat(c, den) > 0.2 ? 0.12 : 0.06, dt);
      if (near) { c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 12 * dt); life.play(c, 'push'); } else if (!c.v) { c.yaw = turnTo(c.yaw, Math.atan2(p.x - c.x, p.z - c.z), 4 * dt); life.play(c, Math.abs(around(c.yaw, Math.atan2(p.x - c.x, p.z - c.z))) < 0.3 && !p.den ? 'wave' : 'idle'); }
    }
    stand(life, c, p.lift);
    c.tone = damp(c.tone, 1, 1, dt);
    run(life, c, dt);
  },
};

const enter = (p, way, far, more) => {
  const { life, home } = p;
  const a = life.rnd() * 6.28;
  const c = life.add({ ...SPECIES.sand_fiddler_crab, way, eats: new Set() }, home.x + Math.sin(a) * far, home.z + Math.cos(a) * far, { keep: true, ...more });
  return Object.assign(c, { lad: p, k: 0, from: a, gone: 0, down: 0, state: 'go' });
};
/** A female out on the flat. She looks at many males before she follows one. */
export const female = (p) => enter(p, SHE, 1.05, { size: 0.82, mate: true });
/** Another male, a little smaller: he has lost his own hole and wants yours. */
export const rival = (p) => enter(p, HE, 0.9, { size: 0.93 });
