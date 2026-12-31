// Mangrove tree crabs live on the trunks and roots of red mangroves, just out of the water. When something comes close they run round to the far side.
import { HALF, CHUNK } from '../land.js';
import { around, clamp, turnTo } from '../util.js';

const TRUNK = [[0, 0.72, 0], [0.03, 1.3, 0.03], [-0.05, 1.9, 0.06], [0.02, 2.5, 0]]; // the middle of the trunk in the model. Crabs keep to its even part, from 1.2 to 2.05
const THICK = 0.076; // and how far its bark lies from there
const REDS = ['shore_mangrove', 'red_mangrove'];

/** The nearest red mangrove, or null. */
function trunk({ land, flora }, x, z) {
  let best = null;
  let far = 12;
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  for (let j = cell(z - far); j <= cell(z + far); j += 1) {
    for (let i = cell(x - far); i <= cell(x + far); i += 1) {
      const c = land.chunkAt(i, j);
      if (c) land.chunks[c.index].forEach((p) => { if (!REDS.includes(flora.kinds[p.kind].id)) return; const [px, pz] = [p.x * c.fx + c.ox, p.z * c.fz + c.oz]; const d = Math.hypot(px - x, pz - z); if (d < far) { far = d; best = { x: px, y: p.y, z: pz, s: p.s, sin: Math.sin(p.turn), cos: Math.cos(p.turn) }; } });
    }
  }
  return best;
}

/** Puts a crab on the bark: legs on the wood, back outwards, and the way it runs ahead. */
function hold(c) {
  const { tree: t } = c;
  let i = 0;
  while (i < TRUNK.length - 2 && c.up > TRUNK[i + 1][1]) i += 1;
  const k = (c.up - TRUNK[i][1]) / (TRUNK[i + 1][1] - TRUNK[i][1]);
  const [a, b] = [0, 2].map((n) => TRUNK[i][n] + (TRUNK[i + 1][n] - TRUNK[i][n]) * k);
  const [s, o] = [Math.sin(c.round), Math.cos(c.round)];
  c.x = t.x + (a * t.cos + b * t.sin + s * THICK) * t.s;
  c.z = t.z + (b * t.cos - a * t.sin + o * THICK) * t.s;
  c.y = t.y + c.up * t.s;
  // straight up or down has no compass direction, so it always leans a little to one side
  const side = Math.sin(c.head);
  const flat = Math.abs(side) < 0.03 ? 0.03 : side;
  const up = Math.sign(Math.cos(c.head)) * Math.sqrt(1 - flat * flat);
  c.pitch = -Math.asin(clamp(up, -1, 1));
  c.yaw = Math.atan2(o * flat, -s * flat);
  // which way its back points once it is turned like that
  c.roll = (Math.sign(flat) * Math.PI) / 2;
}

function settle(life, c) {
  c.tree = trunk(life, c.x, c.z);
  if (!c.tree) { c.alive = false; life.all.splice(life.all.indexOf(c), 1); return false; }
  Object.assign(c, { up: life.rnd.range(1.2, 2.05), round: life.rnd() * 6.283, head: life.rnd() * 6.283 });
  Object.assign(c, { toUp: c.up, toRound: c.round });
  hold(c);
  return true;
}

export default {
  /** After a visitor led it: on foot to the nearest trunk. */
  back(life, c) { const t = trunk(life, c.x, c.z); return t && { x: t.x, z: t.z, near: THICK * t.s + 0.3, done() { settle(life, c); } }; },

  think(life, c, player) {
    if (!c.tree) return true;
    const { rnd } = life;
    const danger = life.scared(c, player);
    if (danger) {
      if (c.state !== 'flee') life.on('flee', c, danger);
      Object.assign(c, { state: 'flee', t: 3, toUp: clamp(c.up + 0.2, 1.2, 2.05), toRound: Math.atan2(c.tree.x - danger.x, c.tree.z - danger.z) });
    } else if (c.t <= 0) {
      const roll = rnd();
      if (roll < 0.4) Object.assign(c, { state: 'graze', t: life.length(c, 'eat') });
      else if (roll < 0.65) Object.assign(c, { state: 'idle', t: rnd.range(2, 7) });
      else Object.assign(c, { state: 'go', t: 9, toUp: rnd.range(1.2, 2.05), toRound: c.round + rnd.range(-1.6, 1.6) });
    }
    return true;
  },
  step(life, c, dt) {
    if (!c.tree && !settle(life, c)) return;
    const { tree: t, s } = c;
    const [up, side] = [(c.toUp - c.up) * t.s, around(c.round, c.toRound) * THICK * t.s];
    const far = Math.hypot(up, side);
    c.v = far > 0.01 && ['go', 'flee'].includes(c.state) ? (c.state === 'flee' ? s.run : s.walk) : 0;
    if (c.v) {
      const k = Math.min(1, (c.v * dt) / far);
      c.up += (up / t.s) * k;
      c.round += around(c.round, c.toRound) * k;
      c.head = turnTo(c.head, Math.atan2(side, up), 9 * dt);
    } else if (c.state === 'go') Object.assign(c, { state: 'idle', t: life.rnd.range(1, 5) });
    hold(c);
    c.h = life.land.height(c.x, c.z);
    life.play(c, c.v ? 'move' : c.state === 'graze' ? 'eat' : 'idle'); // eslint-disable-line no-nested-ternary
    life.advance(c, (dt / life.length(c, c.clip)) * (c.v ? clamp(c.v / 0.09, 0.5, 3) : 1));
  },
};
