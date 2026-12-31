// Animals that sit in the sun: by day they climb onto a log, stay there for minutes, and drop into the water when something comes close.
import { CHUNK, HALF } from '../land.js';
import { damp, turnTo } from '../util.js';

const SEATS = [0.2, -0.5, 0.85, -1.05, 1.4]; // along the log, in metres

/** The nearest free seat on a log, and which way one looks from it. */
function seat(life, c, reach) {
  const { land, flora } = life;
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  let best = null;
  for (let j = cell(c.z - reach); j <= cell(c.z + reach); j += 1) {
    for (let i = cell(c.x - reach); i <= cell(c.x + reach); i += 1) {
      const q = land.chunkAt(i, j);
      if (q) {
        land.chunks[q.index].forEach((p, n) => {
          if (flora.kinds[p.kind].id !== 'cypress_log') return;
          SEATS.forEach((along, k) => {
            const [x, z] = [p.x * q.fx + q.ox + Math.cos(p.turn) * along * p.s, p.z * q.fz + q.oz - Math.sin(p.turn) * along * p.s];
            const d = Math.hypot(x - c.x, z - c.z) + k * 0.3;
            const key = `${i},${j},${n},${k}`;
            if (d < (best?.d ?? reach) && !life.all.some((o) => o.seat?.key === key)) best = { key, d, x, z, y: p.y + (0.245 + 0.06 * along) * p.s, yaw: p.turn + (c.seed % 1 < 0.5 ? 0 : Math.PI) + (c.seed % 0.7) - 0.35 };
          });
        });
      }
    }
  }
  return best;
}

const sit = (life, c) => { c.state = 'bask'; c.goal = null; c.t = life.rnd.range(50, 200); }; // eslint-disable-line no-param-reassign

export default {
  think(life, c, player) {
    const warm = life.hour > 8.2 && life.hour < 18.4 && (life.climate?.basks ?? true);
    if (c.state === 'bask' || c.state === 'climb') {
      const danger = life.scared(c, player);
      if (warm && c.t > 0 && !danger) return true;
      if (c.state === 'bask') life.on('splash', c);
      Object.assign(c, { seat: null, goal: null, state: 'idle', t: life.rnd.range(4, 20) });
      if (danger) life.flee(c, danger);
      return true;
    }
    if (!warm || c.lead?.state === 'flee') return false;
    const first = !c.come; // one that was here before you came may already lie in the sun
    c.come = true; // eslint-disable-line no-param-reassign
    if (!(first ? life.rnd() < 0.7 : c.t <= 0 && (c.state === 'idle' || c.state === 'go') && life.rnd() < 0.3)) return false;
    const s = seat(life, c, 26);
    if (!s) return false;
    Object.assign(c, { seat: s, goal: { x: s.x, z: s.z }, state: 'climb', t: 40, under: false });
    if (first && Math.hypot(s.x - player.x, s.z - player.z) > 9) { Object.assign(c, { x: s.x, y: s.y, z: s.z, yaw: s.yaw }); sit(life, c); }
    return true;
  },
  step(life, c, dt) {
    if (c.state === 'climb' && Math.hypot(c.seat.x - c.x, c.seat.z - c.z) < 0.5) sit(life, c);
    if (c.state !== 'bask') { life.walker(c, dt); return; }
    const { seat: s } = c;
    Object.assign(c, { v: 0, h: life.land.height(c.x, c.z), x: damp(c.x, s.x, 3, dt), y: damp(c.y, s.y, 3, dt), z: damp(c.z, s.z, 3, dt), yaw: turnTo(c.yaw, s.yaw, 1.2 * dt), pitch: damp(c.pitch, 0, 5, dt), roll: damp(c.roll, 0, 5, dt), bend: damp(c.bend, 0, 5, dt) });
    life.play(c, 'idle');
    life.advance(c, dt / life.length(c, 'idle'));
  },
};
