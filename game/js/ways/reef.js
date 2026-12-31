// Life on a coral reef: fish that keep their own height over the corals, pick at them and dive in among them when a hunter comes; an eel in its hole; jellies that drift.
import { clamp, damp, lerp, smooth, turnTo } from '../util.js';

const up = ({ day }, hour) => !day || (day[0] < day[1] ? hour >= day[0] && hour <= day[1] : hour >= day[0] || hour <= day[1]);

/** In the sand a ray trusts its hiding place: whoever comes slowly may come close. */
const trusts = (c, danger) => c.buried && danger.v < 1.7 && Math.hypot(c.x - danger.x, c.z - danger.z) > 0.6;

/** A place of the right depth and the right ground (corals, seagrass or sand) for this animal. */
const spot = (life, c, x, z, from, to) => life.land.find(life.rnd, x, z, from, to, (h, a, b) => h >= c.s.zone[0] && h <= c.s.zone[1] && life.belongs(c.s.id, a, b), 14);

function think(life, c, player) {
  const { s } = c;
  const { rnd } = life;
  const danger = life.scared(c, player);
  if (danger && !trusts(c, danger)) {
    c.buried = false;
    life.flee(c, danger);
    if (s.sight < 4) { const a = Math.atan2(c.x - danger.x, c.z - danger.z); c.goal = spot(life, c, c.x + Math.sin(a) * 3, c.z + Math.cos(a) * 3, 0, 3) ?? c.goal; } // small fish hide, large ones leave
    return true;
  }
  if (c.state === 'flee' && c.t > 0) return true;
  if (['hunt', 'strike', 'eat'].includes(c.state) || c.follow || c.mate || !up(s, life.hour)) return false; // as every other animal
  c.food = Math.max(0, c.food - 0.0016);
  if (c.t > 0 && c.state !== 'sleep') return true;
  const prey = s.eats.size && c.food < 0.62 && life.seek(c, player);
  if (prey) { Object.assign(c, { state: 'hunt', prey, t: rnd.range(7, 14) }); return true; }
  if (c.lead && !c.lead.alive) c.lead = null;
  const roll = rnd();
  c.hurry = 0;
  c.buried = false;
  if (c.lead) { // each has its own place in the school
    const g = c.lead.goal ?? c.lead;
    const r = (0.35 + 0.65 * ((c.seed * 7.3) % 1)) * (s.apart ?? 1);
    c.goal = { x: g.x + Math.cos(c.seed) * r, z: g.z + Math.sin(c.seed) * r };
    c.hurry = clamp(Math.hypot(c.lead.x - c.x, c.lead.z - c.z) / 3 - 0.6, 0, 1.4);
    Object.assign(c, s.grazes && c.lead.state === 'graze' ? { state: 'graze', goal: null, t: 1 + rnd() * 3 } : { state: 'go', t: 1.2 + rnd() });
  } else if (s.grazes && roll < 0.34 && life.belongs(s.id, c.x, c.z)) Object.assign(c, { state: 'graze', goal: null, t: life.has(c, 'eat') ? life.length(c, 'eat') : rnd.range(3, 7), food: 1 });
  else if (s.buries && roll < 0.8 && life.belongs(s.id, c.x, c.z)) Object.assign(c, { state: 'idle', goal: null, t: rnd.range(25, 60), buried: true }); // under the sand, only its eyes look out
  else if (roll < 0.55) Object.assign(c, { state: 'idle', goal: null, t: rnd.range(1.5, 5) });
  else if (s.nosy && Math.hypot(player.x - c.x, player.z - c.z) < 16 && player.alive) { const a = Math.atan2(c.x - player.x, c.z - player.z); Object.assign(c, { state: 'go', t: 5, goal: { x: player.x + Math.sin(a) * 6, z: player.z + Math.cos(a) * 6 } }); } // a barracuda comes to look
  else { const g = spot(life, c, c.x, c.z, 2, s.roam ?? 8) ?? spot(life, c, c.x, c.z, 4, 30); Object.assign(c, { goal: g, state: 'go', t: g ? 14 : 1 }); }
  if (c.state === 'graze') life.play(c, 'eat');
  return true;
}

function step(life, c, dt) {
  const { s } = c;
  const { head } = life.herd.kinds[s.id] ?? {};
  const tall = (head ? head.high - head.low : 0.1) * c.size;
  const fast = c.state === 'flee' || (c.state === 'hunt' && c.prey && Math.hypot(c.prey.x - c.x, c.prey.z - c.z) < 2.5);
  const still = c.state === 'sleep';
  life.walk(c, dt, (fast ? s.run : s.walk * (1 + (c.hurry ?? 0))) * c.size);
  const sea = life.sea(c.x, c.z);
  const low = c.h + tall * 0.55 + 0.02;
  const swing = 0.5 + 0.5 * Math.sin(c.seed * 3 + life.time * 0.11);
  let y = s.hang ? sea - lerp(...s.hang, swing) : c.h + lerp(...s.hover, swing);
  if (c.state === 'hunt' && c.prey) ({ y } = c.prey);
  else if (still) y = low;
  else if (c.state === 'graze') y = s.flat ? low : low + tall * 0.35;
  else if (c.state === 'flee' && s.sight < 4) y = c.h + 0.25;
  if (s.breathes) { c.breath = (c.breath ?? c.seed) + dt; const k = Math.sin(c.breath * 0.13); if (k > 0.86) { y = lerp(y, sea, smooth(0.86, 0.96, k)); if (!c.blew && k > 0.985) { c.blew = true; life.on('blow', c); } } else c.blew = false; } // up for air every 50 seconds
  const top = s.breathes ? sea - tall * 0.2 : sea - 0.2 - tall * 0.6;
  y = Math.max(low, Math.min(top, y));
  c.y = Math.max(low - 0.04, damp(c.y, y, fast ? 2.6 : 0.9, dt));
  const den = s.den && c.v < 0.05; // the eel shows its head, the rest of it stays in the reef
  if (den) c.y = damp(c.y, c.h - 0.04, 4, dt);
  let pitch = -clamp((y - c.y) * 0.8, -0.4, 0.4);
  if (den) pitch = -0.5; else if (c.state === 'graze' && !s.flat && !life.has(c, 'eat')) pitch = 0.45 + 0.2 * Math.sin(life.time * 5 + c.seed); else if (still || s.flat) pitch = 0;
  c.pitch = damp(c.pitch, pitch, 5, dt);
  if (c.buried) c.y = damp(c.y, c.h + 0.012 - (head.high - head.low) * 0.5 * c.size, 2.5, dt);
  if (s.flat && c.y < low + 0.15) life.lean(c, dt); else c.roll = damp(c.roll, 0, 4, dt);
  life.step(c, dt * (fast ? 1.5 : 1), fast);
}

/** Pulses, rises, sinks and goes where the water goes. */
function float(life, c, dt) {
  const t = life.time * 0.12 + c.seed;
  c.yaw = turnTo(c.yaw, t * 0.4, dt);
  c.x += Math.sin(t * 0.3) * 0.06 * dt;
  c.z += 0.05 * dt;
  c.h = life.land.height(c.x, c.z);
  const sea = life.sea(c.x, c.z);
  c.y = damp(c.y, Math.max(c.h + 0.4, lerp(sea - 0.4, c.h, 0.42 + 0.3 * Math.sin(t))), 0.4, dt);
  c.pitch = 0.18 * Math.sin(t * 1.7);
  c.roll = 0.18 * Math.cos(t * 1.3);
  life.play(c, 'move');
  life.advance(c, dt / life.length(c, 'move'));
}

export const REEF = { think, step };
export const DRIFT = { think: () => true, step: float };
