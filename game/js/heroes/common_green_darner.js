// The common green darner hunts on the wing: four wings that each beat on their own, eyes that see almost all round, and legs held like a basket.
import { U } from '../light.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, lerp, smooth, turnTo } from '../util.js';
import { bed, eat } from './goals.js';

const TAIL = 0.068; // how far behind his body hers begins when he holds her
const WET = ['pickerelweed', 'duck_potato', 'southern_cattail', 'swamp_milkweed', 'fire_flag']; // stand in the water and are soft enough for eggs
const LAY = 4.2; // seconds that one plant takes
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const drop = (life, c) => { const i = life.all.indexOf(c); if (i >= 0) life.all.splice(i, 1); };

// ---- the others: a rival, a mate, a leaping fish and a kite ----
const mind = { think: () => true }; // they do what the day needs and nothing else
/** Flies to a spot like a dragonfly: at once, and not a hand further. */
function dart(life, c, dt, to, speed) {
  const [dx, dy, dz] = [to.x - c.x, to.y - c.y, to.z - c.z];
  const flat = Math.hypot(dx, dz);
  const v = Math.min(speed, flat * 4);
  if (flat > 0.03) c.yaw = turnTo(c.yaw, Math.atan2(dx, dz), 7 * dt);
  c.vx = damp(c.vx ?? 0, (dx / Math.max(flat, 0.01)) * v, 6, dt);
  c.vz = damp(c.vz ?? 0, (dz / Math.max(flat, 0.01)) * v, 6, dt);
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  c.y += clamp(dy * 4, -1.6, 1.6) * dt;
  c.h = life.land.height(c.x, c.z);
  c.v = Math.hypot(c.vx, c.vz);
  c.pitch = damp(c.pitch, 0.03 * c.v, 5, dt);
  life.play(c, c.v > 0.8 ? 'move' : 'idle');
  life.advance(c, dt * 30);
}

const RIVAL = { ...SPECIES.common_green_darner,
  way: {
    ...mind,
    step(life, c, dt, p) {
      const t = life.time * 0.8 + c.seed;
      const over = (r) => ({ x: c.at.x + Math.sin(t) * r, y: 0.7 + 0.1 * Math.sin(t * 2.3), z: c.at.z + Math.sin(t * 2) * r * 0.5 });
      if (c.beaten) { dart(life, c, dt, { x: c.x + c.off[0], y: 3, z: c.z + c.off[1] }, 7); if (gap(c, p) > 22) drop(life, c); return; }
      // whoever comes near his stretch of water is met, and led out
      if (p.air && gap(c, p) < 3.2) dart(life, c, dt, { x: p.x + Math.sin(t * 3) * 0.4, y: p.y + 0.12, z: p.z + Math.cos(t * 3) * 0.4 }, 3.1); else dart(life, c, dt, over(2.4), 2.6);
      if (p.dash > 0 && gap(c, p) < 0.85) { c.beaten = true; c.off = [Math.sin(p.yaw) * 9, Math.cos(p.yaw) * 9]; p.on('beaten', c); }
    },
  } };
const HER = { ...SPECIES.common_green_darner,
  way: {
    ...mind,
    step(life, c, dt, p) {
      if (p.mate !== c) {
        const t = life.time * 0.7 + c.seed;
        if (c.away) { dart(life, c, dt, { x: c.x + 5, y: 4, z: c.z + 5 }, 3); if (gap(c, p) > 18) drop(life, c); } else dart(life, c, dt, { x: c.at.x + Math.sin(t) * 0.9, y: 0.55 + 0.08 * Math.sin(t * 1.9), z: c.at.z + Math.cos(t) * 0.9 }, 1.1);
        return;
      }
      life.play(c, p.perch ? 'lay' : 'move');
      life.advance(c, p.perch ? dt / 1.6 : dt * 30);
    },
  } };
/** Held by the head she flies along behind him; on a stem she hangs below him, her tail in the water. */
function tow(p) {
  const down = Boolean(p.perch);
  const back = down ? 0 : TAIL * Math.cos(p.pitch);
  Object.assign(p.mate, { x: p.x - Math.sin(p.yaw) * back, z: p.z - Math.cos(p.yaw) * back, y: p.y + (down ? -0.068 : Math.sin(p.pitch) * TAIL), yaw: p.yaw, pitch: down ? 0 : p.pitch, roll: p.roll * 0.7, v: p.v, h: p.h });
}
/** A bass that has seen a shadow at the surface: rings on the water, then it jumps. */
const BASS = SPECIES.florida_bass && { ...SPECIES.florida_bass,
  way: {
    ...mind,
    step(life, c, dt, p) {
      c.wait -= dt;
      life.play(c, 'move');
      life.advance(c, dt * 1.6);
      if (c.wait > 0) {
        c.y = damp(c.y, -0.22, 2, dt);
        c.rings = (c.rings ?? 0) - dt;
        if (c.rings <= 0) { c.rings = 0.34; p.on('ripple', c); }
        if (Math.hypot(p.x - c.x, p.z - c.z) < 0.9) { c.x = damp(c.x, p.x, 2.4, dt); c.z = damp(c.z, p.z, 2.4, dt); }
        if (c.wait - dt <= 0) { c.vy = Math.min(4, Math.sqrt(19.6 * (p.y + 0.3))); c.y = -0.05; life.on('splash', c); }
        return;
      }
      c.vy -= 9.8 * dt;
      c.y += c.vy * dt;
      c.pitch = damp(c.pitch, clamp(-c.vy * 0.4, -1.35, 1.35), 14, dt);
      if (gap(c, p) < 0.3) p.hurt(c);
      if (c.y < -0.15 && c.vy < 0) { life.on('splash', c); drop(life, c); p.fish = null; } // eslint-disable-line no-param-reassign
    },
  } };
const KITE = { ...SPECIES.swallow_tailed_kite, kind: 'hawk', walk: 7, run: 7.2 }; // it takes insects out of the air, like a big flycatcher

// ---- the senses ----
/** Stems to hang on, and plants in the water for eggs. */
const stems = (p, far) => p.life.tops(p.x, p.z, far, (k) => !k.tall && !k.float && !/knees|log|burrow|cactus|pear|lichen/.test(k.id)).filter((f) => f.y - Math.max(f.h, 0) > 0.4 && f.h < p.life.land.height(f.fx, f.fz) + 0.3 && !p.life.land.clearOf({ x: f.x, z: f.z }, 0.25)); // not the garden on a trunk
const hosts = (p, far) => p.life.tops(p.x, p.z, far, (k) => WET.includes(k.id)).filter((f) => f.h < -0.03 && f.h > -0.9 && !p.used.has(f.key)).map((f) => ({ ...f, d: Math.hypot(f.fx - p.x, f.fz - p.z) })).sort((a, b) => a.d - b.d);

/** The fly it would go for: ahead, near, and the same one as before unless another is much better. */
function lookOut(p) {
  const { life, life: { swarms }, hero } = p;
  p.search = (p.search ?? 0) - 1;
  if (p.search <= 0) {
    p.search = 8; // steps until it looks again
    const [f] = stems(p, 1.4);
    const leaf = life.leafAt(p.x, p.z);
    p.stem = f ? { ...f, y: f.y - 0.05 } : leaf > 0.4 ? { x: p.x, y: Math.max(p.h, 0) + leaf, z: p.z, id: 'grass' } : null; // eslint-disable-line no-nested-ternary
    p.host = p.mate ? hosts(p, 1.1)[0] ?? null : null;
  }
  p.close = Boolean(p.her && !p.mate && gap(p, p.her) < 1.5);
  if (swarms) swarms.pace = 1;
  if (p.last) p.last.glow = 0;
  p.hot = false;
  if (p.perch || p.warm < 1 || p.close || p.rain > 0.6) { p.last = null; return; }
  let best = 1e9;
  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const weigh = (f, far, more = 0) => {
    const d = gap(p, f);
    if (d > far) return;
    const off = Math.acos(clamp(((f.x - p.x) * s + (f.z - p.z) * c) / Math.max(d, 0.01), -1, 1)); // up and down count too: what it cannot see it does not mark
    const k = d + off * 0.6 - (f === p.last ? 0.4 : 0) + more;
    if (off < 1.15 && k < best) { best = k; p.target = f; }
  };
  swarms?.all.forEach((w) => { if (w.age > 0.4 && Math.hypot(w.x - p.x, w.z - p.z) < 4.6) w.flies.forEach((f) => { if (f.alive) weigh(f, 3.4); }); });
  life.all.forEach((o) => { if (o.s.kind === 'flit' && p.can(o)) weigh(o, 1.7, 0.5); }); // a big one is a chance, not the daily bread
  const f = p.target;
  p.last = f;
  p.hot = Boolean(f) && gap(p, f) < hero.reach && !(p.chew > 0.3); // first swallow
  if (f) f.glow = p.hot ? 1 : 0.3;
  if (p.hot && swarms) swarms.pace = 0.42; // to eyes this fast, flies are slow
}

// ---- moving ----
/** How far the wind carries the top of a stem: the same sum as in the shader that bends the plants. */
function sway(f, time) {
  if (f.fx === undefined) return [0, 0];
  const { x, y, z } = U.uWind.value;
  const w = Math.sin(time * 2.1 + f.fx * 0.6 + f.fz * 0.5) * 0.5 + Math.sin(time * 4.7 + f.fx * 1.9 - f.fz * 1.4) * 0.22;
  const k = z * (0.55 + w * 0.6) * (f.y - f.h) * 0.19;
  return [x * k, y * k];
}

function letGo(p) { Object.assign(p, { perch: null, air: true, state: 'free', vy: 0.9 }); p.on('flap'); }

/** On a stem: shivers itself warm, rests, lays eggs with her, or sleeps. */
function hang(p, dt, push, input) {
  const { life, perch: f } = p;
  const [cold, laying] = [p.warm < 1, p.state === 'lay'];
  p.shiver = Math.max(0, (p.shiver ?? 0) - dt);
  p.grip = Math.max(0, (p.grip ?? 0) - dt);
  if (cold && input.held.main && p.state === 'free') p.shiver = 0.25;
  if (cold) p.warm = Math.min(1, p.warm + dt * (life.climate?.warmth(p) ?? 1) * (p.shiver > 0 ? 0.17 : 0.022)); // in the sun it would get there by itself, but late
  if (laying && p.t > LAY) { p.laid += 1; p.used.add(f.key); p.state = 'free'; p.host = null; p.on('laid', f); letGo(p); return; }
  const [wx, wz] = sway(f, life.time);
  p.x = damp(p.x, f.x + wx, 9, dt);
  p.y = damp(p.y, f.y, 9, dt);
  p.z = damp(p.z, f.z + wz, 9, dt);
  Object.assign(p, { v: 0, vx: 0, vz: 0, vy: 0, dash: 0, swerve: 0, pitch: damp(p.pitch, 0, 9, dt), roll: damp(p.roll, 0, 9, dt) });
  if (p.state === 'sleep' && p.clip !== 'perch') { p.clip = 'perch'; p.mix = 0; }
  life.play(p, p.shiver > 0 ? 'shiver' : 'perch');
  life.advance(p, dt / life.length(p, p.clip));
  if (p.grip > 0) return; // the stick is still down from the flight here
  if ((push < 0.35 && !(laying && input.took('second'))) || (p.state !== 'free' && !laying)) return;
  if (cold) { p.on('cold'); return; }
  if (laying && p.t < 0.6) return; // the stick is still down from the way here
  letGo(p);
}

/** Straight at the place where the prey will be, legs first. */
function lunge(p, dt) {
  const { prey: f, life } = p;
  const d = gap(p, f);
  const soon = Math.min(0.3, d / 7.5);
  const lead = [['x', 'vx'], ['y', 'vy'], ['z', 'vz']].map(([a, v]) => f[a] + clamp(f[v] ?? 0, -1.5, 1.5) * soon - p[a]);
  const long = Math.hypot(...lead) || 1;
  const v = 7.8 * smooth(-0.04, 0.1, p.t);
  const k = Math.min(1, (v * dt) / long);
  p.x += lead[0] * k; p.y += lead[1] * k; p.z += lead[2] * k;
  p.yaw = turnTo(p.yaw, Math.atan2(lead[0], lead[2]), 16 * dt);
  [p.vx, p.vz, p.vy] = [(lead[0] / long) * v * 0.4, (lead[2] / long) * v * 0.4, 0];
  p.pitch = damp(p.pitch, clamp((-lead[1] / long) * 0.8, -0.8, 0.8), 14, dt);
  p.v = 4;
  p.swerve = 2;
  if (!f.alive || p.t > 0.45) { p.state = 'free'; if (f.alive) p.on('miss', f); return; }
  if (gap(p, f) > (f.swarm ? 0.05 : 0.12)) return;
  p.state = 'free';
  if (f === p.her) { p.mate = f; f.keep = true; p.host = null; p.search = 0; p.on('joined', f); return; }
  if (life.rnd() > (f.swarm ? 0.95 : 0.65)) { p.on('miss', f); if (!f.swarm) life.flee(f, p); return; }
  p.food = Math.min(1, p.food + f.s.feed * (f.swarm ? 1 : 2.4));
  p.chew = f.swarm ? 0.75 : 2.6;
  if (f.swarm) { life.swarms.eat(f); life.play(p, 'catch', 0.2, true); } else {
    life.eaten(f, p);
    life.all.push(Object.assign(f, { keep: true })); // it is still seen, between the legs
    p.held = { p: f, t: 0, x: f.x, y: f.y, z: f.z };
    p.prize = f;
  }
  p.on('eat', f);
}

/** Hovers, turns on the spot, flies any way the stick points, and shoots off when it dashes. */
function hover(p, dt, way, push, input) {
  const { hero, life, land } = p;
  p.h = land.height(p.x, p.z);
  p.chew = Math.max(0, (p.chew ?? 0) - dt);
  p.dash = Math.max(0, (p.dash ?? 0) - dt);
  if (p.prize && !p.held) { drop(life, p.prize); p.prize = null; }
  if (p.perch) { hang(p, dt, push, input); return; }
  if (p.state === 'lunge') { lunge(p, dt); life.play(p, 'catch'); life.advance(p, dt / life.length(p, 'catch')); return; }
  const weak = (1 - 0.6 * p.rain) * (p.rest < 0.06 ? 0.55 : 1) * (p.food <= 0 ? 0.7 : 1) * (p.mate ? 0.72 : 1);
  const rel = way === null ? 0 : around(p.yaw, way);
  p.backs = way !== null && p.dash <= 0 && Math.abs(rel) > (p.backs ? 1.8 : 2.3); // pulled back it flies backwards, eyes still on the prey
  const race = p.dash <= 0 && p.raced && input.held.second && p.rest > 0.08;
  p.raced = p.dash > 0 || race;
  let speed = p.backs ? 1.6 : lerp(hero.land, 2.3, Math.abs(Math.sin(clamp(rel, -1.57, 1.57)))); // eslint-disable-line prefer-const
  speed *= smooth(0.2, 1, push) * weak; // a light push only turns it
  let to = way ?? p.yaw;
  let rate = way === null ? 7.5 : 6;
  if (p.dash > 0) { p.dashWay ??= way ?? p.yaw; speed = 9.6 * weak; to = p.dashWay; rate = 22; } else if (race) { speed = 7 * weak; to = p.yaw; rate = 10; p.rest = Math.max(0, p.rest - dt * 0.07); }
  p.vx = damp(p.vx, Math.sin(to) * speed, rate, dt);
  p.vz = damp(p.vz, Math.cos(to) * speed, rate, dt);
  const before = p.yaw;
  if (p.dash > 0) p.yaw = turnTo(p.yaw, p.dashWay, 17 * dt); else if (way !== null && !p.backs) p.yaw += rel * (1 - Math.exp(-dt * 5.5)) * clamp(4.4 / (Math.abs(rel) * 5.5 + 0.001)) * (race ? 0.7 : 1);
  const spin = around(before, p.yaw) / Math.max(dt, 0.001);
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  land.clearOf(p, hero.width);
  p.swerve = p.dash > 0 ? 3 : damp(p.swerve ?? 0, Math.abs(spin) * 0.2, 5, dt); // only a dash is too quick for a bird

  // it keeps its height by itself: over leaves and water, level with its prey, down at a plant in the water
  const base = (t) => Math.max(land.height(p.x + p.vx * t, p.z + p.vz * t), 0) + life.leafAt(p.x + p.vx * t, p.z + p.vz * t);
  const low = base(0);
  let wish = Math.max(low, base(0.22), base(0.4)) + (p.rain > 0.5 ? 0.25 : 0.85);
  const f = p.close ? p.her : p.target;
  if (f && Math.hypot(f.x - p.x, f.z - p.z) < 2.6) wish = clamp(f.y, low + 0.1, low + 3.2); else if (p.host) wish = low + 0.3;
  p.vy = damp(p.vy, clamp((wish - p.y) * 3.4, -2, 2.4), 7, dt);
  p.y = Math.max(low + 0.03, p.y + (p.vy + Math.sin(life.time * 2.3) * 0.025) * dt);

  const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
  const [ahead, aside] = [p.vx * s + p.vz * c, p.vx * c - p.vz * s];
  const push2 = (ahead - (p.ahead ?? 0)) / Math.max(dt, 0.001);
  p.ahead = ahead;
  p.v = Math.hypot(p.vx, p.vz);
  p.pitch = damp(p.pitch, clamp(push2 * 0.02 + ahead * 0.03 - p.vy * 0.08, -0.5, 0.45), 9, dt);
  p.roll = damp(p.roll, clamp(-aside * 0.13 - spin * 0.09, -0.7, 0.7), 8, dt);
  if (!(p.clip === 'catch' && p.phase < 0.95)) life.play(p, p.chew > 0 ? 'chew' : p.dash > 0 || race ? 'dash' : p.v > 1 ? 'move' : 'idle'); // eslint-disable-line no-nested-ternary
  life.advance(p, dt / life.length(p, p.clip));
}

// ---- the buttons ----
function press(p, input) {
  const { life } = p;
  if (p.air && input.took('extra') && p.stem) { Object.assign(p, { perch: p.stem, air: false, state: 'free', grip: 1.5 }); p.on('settle'); }
  if (input.took('second')) {
    if (p.warm < 1) p.on('cold');
    else if (p.rest < 0.08 || p.rain > 0.6) p.on(p.rain > 0.6 ? 'wet' : 'spent');
    else if (p.perch) letGo(p);
    else { Object.assign(p, { dash: p.mate ? 0.26 : 0.4, dashWay: null, turned: 0.9, rest: p.rest - 0.045 }); p.on('dash'); }
  }
  if (input.took('main')) {
    if (p.perch) { if (p.warm < 1) { p.shiver = 0.6; p.on('shiver'); } else p.on('no'); return true; }
    if (p.mate) {
      if (!p.host) { p.on('no'); return true; }
      Object.assign(p, { state: 'lay', t: 0, air: false, perch: { id: p.host.id, key: p.host.key, x: p.host.fx, z: p.host.fz, y: 0.105 } });
      p.on('lay');
      return true;
    }
    const f = p.close ? p.her : p.hot && p.target;
    if (!f) { p.on('no'); return true; }
    Object.assign(p, { state: 'lunge', t: 0, prey: f, hot: false });
    life.play(p, 'catch', 0, true);
    p.on('attack');
  }
  return true;
}

// ---- what comes for it ----
/** Hunters that need a dragonfly in the open: a kite out of the sky, a bass from below. And strength comes back while it only hovers. */
function dangers(p, dt) {
  const { life, life: { rnd } } = p;
  if (p.mate) tow(p); // here, after his own step, or she would lag behind
  if (p.air && p.dash <= 0 && !p.raced) p.rest = Math.min(1, p.rest + dt * 0.012);
  if (life.byId.swallow_tailed_kite) {
    p.kiteIn = (p.kiteIn ?? rnd.range(60, 100)) - (p.air ? dt : 0);
    if (p.kite && gap(p.kite, p) > 46) { drop(life, p.kite); p.kite = null; }
    if (p.kiteIn <= 0 && !p.kite && p.grace <= 0 && life.hour > 7.5 && life.hour < 18.5) {
      p.kiteIn = rnd.range(80, 130) / life.hunt.level.often;
      const a = rnd() * 6.28;
      const c = life.add(KITE, p.x, p.z, { keep: true });
      Object.assign(c, { x: p.x + Math.sin(a) * 36, y: 14, z: p.z + Math.cos(a) * 36, yaw: a + Math.PI, v: 7, air: true, state: 'hunt', prey: p, t: 11, tries: 2, past: false, home: { x: p.x - Math.sin(a) * 90, y: 30, z: p.z - Math.cos(a) * 90 } });
      p.kite = c;
      p.warn(c);
    }
  }
  if (life.byId.florida_bass && !p.fish) {
    const over = p.y < 1 && p.v < 1.3 && life.hour > 6.5 && life.hour < 20;
    p.lure = clamp((p.lure ?? 0) + (over ? dt : -dt * 0.5), -30, 99);
    const at = p.lure > 7 && p.grace <= 0 && (p.h < -0.45 ? p : life.land.find(rnd, p.x, p.z, 0.1, 0.8, (h) => h < -0.45, 6));
    if (at) { p.lure = -26; p.fish = life.add(BASS, at.x, at.z, { keep: true, size: 0.62, wait: 1.5, state: 'hunt', prey: p }); p.fish.y = -0.4; p.warn(p.fish); }
  }
}

// ---- the heart of the day ----
/** A stretch of shore with plants in the water, some way off. */
function shore(p) {
  const list = hosts(p, 44);
  return list.find((f) => f.d > 9 && list.filter((o) => Math.hypot(o.fx - f.fx, o.fz - f.fz) < 6).length > 3) ?? list.find((f) => f.d > 5) ?? list[0] ?? { fx: p.x + 6, fz: p.z };
}

/** First the rival has to go, then he finds her and holds her, then she lays, one plant after the other. */
function family(story, dt) {
  const { player: p, goal, life } = story;
  if (!goal.at) { const f = shore(p); goal.at = { x: f.fx, z: f.fz }; p.laid = 0; p.rival = life.add(RIVAL, f.fx, f.fz, { keep: true, at: goal.at }); }
  if (p.rival?.beaten && !p.her) { const { x, z } = goal.at; p.her = life.add(HER, x + 3, z + 3, { keep: true, at: goal.at, skin: 'common_green_darner_female', y: 1.6 }); }
  goal.phase = p.mate ? 2 : p.her ? 1 : 0; // eslint-disable-line no-nested-ternary
  if (p.laid > goal.have) {
    goal.have = p.laid;
    if (goal.have >= goal.need) { p.mate.away = true; life.stats.pairs = (life.stats.pairs ?? 0) + 1; Object.assign(p, { mate: null, her: null, close: false, host: null }); story.done(); }
  }
  goal.look = (goal.look ?? 0) - dt;
  if (goal.phase === 2 && goal.look <= 0) { goal.look = 0.5; [goal.next] = hosts(p, 40); }
}

function where({ player: p, goal }) {
  if (goal.phase === 2) return !p.perch && goal.next && goal.next.d > 0.7 ? { x: goal.next.fx, y: 0.45, z: goal.next.fz } : null;
  const c = goal.phase ? p.her : p.rival;
  return c ? { x: c.x, y: c.y + 0.12, z: c.z } : goal.at && { ...goal.at, y: 0.7 };
}

const PHASES = [
  ['Win this stretch of shore', 'A rival flies up and down here. Dash at him until he leaves.'],
  ['Hold on to your mate', 'She is over the water. Fly close, then clasp her.'],
  ['Lay eggs in three water plants', 'You fly as a pair. Stop at a plant in the water and let her lay. Watch the water!'],
];

/** A hunter's day in words and sounds. */
function heard(what, data, p, { sound, effects, ring, tell, ui, fed, buzz, guide }) {
  if (what === 'eat') {
    sound.burst({ from: 2600, to: 900, long: 0.05, loud: 0.3 });
    [0.12, 0.24, 0.35].forEach((wait) => sound.burst({ from: 1900, to: 1100, long: 0.035, loud: 0.14, wait }));
    effects.signs('spark', p.x, p.y + 0.04, p.z, 0.011, 4);
    buzz(18);
    fed(data);
  } else if (what === 'attack') sound.burst({ type: 'highpass', from: 900, to: 2400, long: 0.12, loud: 0.16 });
  else if (what === 'dash') { sound.burst({ type: 'bandpass', from: 380, to: 1300, q: 1.2, long: 0.24, loud: 0.34 }); effects.puff(p.x, p.y, p.z, 0.05, 4, 1); } else if (what === 'shiver') { sound.burst({ type: 'bandpass', from: 170, to: 210, q: 6, long: 0.6, loud: 0.5 }); } else if (what === 'miss') tell('miss', 'Missed by a hair. Turn towards the next one.');
  else if (what === 'no') { if (p.mate) tell('host', 'Fly to a plant that stands in the water.'); else if (p.perch) tell('off', 'Push to let go of the stem.'); else tell('aim', 'Nothing in reach. Fly up to a swarm until a ring closes round one fly.'); } else if (what === 'cold') tell('cold', 'Too cold to fly. Shiver until your flight muscles are warm.');
  else if (what === 'spent') tell('spent', 'Too tired to dash. Hover, or hang on a stem for a while.');
  else if (what === 'wet') tell('wet', 'Rain weighs down your wings. Hang on a stem until it stops.');
  else if (what === 'settle') { sound.flap(0.1); tell('hang', 'Darners hang, they do not stand. Push to let go.'); } else if (what === 'flap') sound.flap(0.15);
  else if (what === 'beaten') { sound.burst({ type: 'highpass', from: 1200, to: 3000, long: 0.2, loud: 0.3 }); buzz(30); ui.hint('He gives way. This shore is yours, and a female has seen it.', { long: 4200 }); } else if (what === 'joined') { sound.chime(2); effects.signs('heart', p.x, p.y + 0.06, p.z, 0.02, 2); } else if (what === 'lay') tell('lay', 'She lowers her tail into the water and slides her eggs into the stem. Hold still.');
  else if (what === 'laid') { sound.chime(1); ring(p.x, p.z, 0.05, -0.02); effects.signs('spark', p.x, p.y + 0.04, p.z, 0.011, 4); } else if (what === 'ripple') { ring(data.x, data.z, 0.16, -0.05); effects.splash(data.x, 0, data.z, 0.1, 4); sound.burst({ type: 'lowpass', from: 420, to: 180, long: 0.16, loud: 0.4 }); } else if (what === 'dodge') { sound.flap(0.5); ui.hint(`Too quick for the ${guide[data.s.id].name.toLowerCase()}!`, { long: 2200 }); } else return what === 'call';
  return true;
}

/** Every frame: the view swings round after a dash and leans towards the marked fly, the goal says what comes next, and people make themselves felt from far off. */
function show(dt, p, { g, follow, ui, tell, sound }) {
  if (p.turned > 0) { p.turned -= dt; follow.view += around(follow.view, p.yaw) * (1 - Math.exp(-dt * 5.5)); } else if (p.last && follow.free > 0.6) follow.view += around(follow.view, Math.atan2(p.last.x - p.x, p.last.z - p.z)) * (1 - Math.exp(-dt * 2.2 * clamp(gap(p, p.last) / 0.7)));
  const goal = g.story?.goal;
  if (goal?.kind === 'eggs' && goal.phase !== goal.told) {
    goal.told = goal.phase;
    const [text, hint] = PHASES[goal.phase];
    Object.assign(goal, { text, hint });
    ui.goal(goal);
    if (goal.phase) setTimeout(() => { if (g.story?.goal === goal && goal.told === goal.phase) ui.hint(hint, { long: 6000 }); }, goal.phase === 1 ? 4300 : 500);
  }
  if (p.rain > 0.5) tell('rain', 'Rain! Small wings cannot carry you far now. Hang on a stem until it is over.');
  const { swarms } = p.life;
  const lamps = g.day % 2; // from the second day on: spray one evening, lamps the next
  if (g.day > 1 && g.hour > (lamps ? 18.9 : 17.2) && swarms.share === 1) {
    swarms.share = 0.55;
    if (!lamps) sound.burst({ type: 'lowpass', from: 150, to: 120, q: 1.4, long: 4, loud: 0.3, attack: 1.2 });
    ui.hint(lamps ? 'Lamps go on at the houses. They draw the flies away and keep insects circling in the light. A dark shore helps them.' : 'Far off a truck sprays against mosquitoes. The spray can kill dragonflies too, and it leaves less to eat.', { long: 6500 });
  }
}

export default {
  name: 'Common green darner', lives: 'Hunts flies in the air, holds a shore, hangs on a stem at night.',
  size: 1, main: ['catch', 'Catch'], back: 0.34, up: 0.1, look: 0.01, gap: 0.06, hold: 6, flits: true,
  land: 3.3, water: 3.3, turn: 6.5, reach: 1.15, lunge: 0, cone: 1.5, width: 0.05,
  clip: 'catch', also: 'common_green_darner_female', hit: 0, over: 0.4, meal: 1, hunger: 1 / 230, near: { all: 0.55, soar: 0.7 },
  front: 0.035, thick: 0.05, wide: 0.05, push: 0, wake: 0, mouth: () => [0.036, -0.012, 2.4], home: 'plants',
  fears: 'Kingbirds, kites, frogs, spiders and leaping fish', flight: 'Dash away!', fed: 'You ate',
  begin: 7.1, bed: [18.7, 6],
  icons: {
    catch: '<path d="M5 4c0 6 2 9.500 7 9.500S19 10 19 4M8.500 5c0 3 1 5 3.500 5s3.500-2 3.500-5M12 13.500V20M9 17l3 3 3-3"/>',
    shiver: '<path d="M12 5v14M9.500 8C7 6 4.500 6 2.500 7.500M9.500 12C7 10 4.500 10 2.500 11.500M14.500 8C17 6 19.500 6 21.500 7.500M14.500 12c2.500-2 5-2 7-.5M9 21h6"/>',
    dash: '<path d="M13 5l7 7-7 7M20 12H8M9 7H4M7 17H3"/>',
    hang: '<path d="M12 2v20M12 7c3 0 5 1.500 5 4s-2 4-5 4M17 9l3-1M17 13l3 1"/>',
    clasp: '<path d="M8 12a4 4 0 1 1 4 4M16 12a4 4 0 1 1-4-4"/>',
    eggs: '<path d="M12 3v11M12 8c3-3 6-3 8-2-1 3-4 4-8 3M3 16c2-1.500 4-1.500 6 0s4 1.500 6 0 4-1.500 6 0M9 20v.5M12 21v.5M15 20v.5"/>',
  },
  plan: (n) => [
    { kind: 'warm', need: 1, text: 'Shiver yourself warm', hint: 'A cold dragonfly cannot fly. Hold Shiver while the sun comes up.', nice: 'Warm and awake' },
    eat(n + 7, `Catch ${n + 7} flies in the air`, 'Midges dance over the water. Fly towards them until a ring closes round one, then catch it.'),
    { kind: 'eggs', need: 3, text: PHASES[0][0], hint: PHASES[0][1], nice: 'Hundreds of eggs are safe' },
    bed('Hang on a stem for the night', 'Your young will hunt under water for months before they fly. When the sun is low, find a tall stem and hold on.'),
  ],
  goals: {
    warm: { step(story) { const { goal, player: p } = story; goal.have = p.warm; if (p.warm >= 1) story.done(); } },
    eat: { mark({ player: p }) { const w = p.life.swarms?.near(p.x, p.z, 60); return w && Math.hypot(w.x - p.x, w.z - p.z) > 2.2 ? { x: w.x, y: w.y + 0.3, z: w.z } : null; } },
    eggs: { step: family, mark: where },
    bed: { mark({ player: p }) { if (p.perch) return null; const f = stems(p, 30).find((k) => k.y - Math.max(k.h, 0) > 0.7); return f ? { x: f.x, y: f.y + 0.1, z: f.z } : null; } },
  },
  rests: ({ player: p }) => Boolean(p.perch),
  /** The night was spent hanging on a stem, and the body is as cold as the air. */
  born(p) {
    Object.assign(p, { warm: 0, laid: 0, used: new Set(), vx: 0, vz: 0, dash: 0 });
    const f = stems(p, 14).find((k) => k.y - Math.max(k.h, 0) < 2.2);
    Object.assign(p, f ? { x: f.x, y: f.y - 0.05, z: f.z, perch: { ...f, y: f.y - 0.05 } } : { perch: { x: p.x, y: Math.max(p.h, 0) + Math.max(p.life.leafAt(p.x, p.z), 0.05), z: p.z } }, { clip: 'perch' });
  },
  sense: lookOut,
  press,
  steer: hover,
  needs: dangers,
  buttons: (p, story) => {
    const cold = p.warm < 1;
    const bedtime = story.goal?.kind === 'bed';
    let main = ['catch', 'Catch', { off: !p.hot }];
    if (cold) main = ['shiver', 'Shiver', { want: true }]; else if (p.mate) main = ['eggs', 'Lay eggs', { off: !p.host || p.state === 'lay', want: Boolean(p.host) && p.state !== 'lay' }]; else if (p.close) main = ['clasp', 'Clasp', { want: true }];
    return { main, second: p.perch ? ['fly', 'Fly', { off: cold }] : ['dash', 'Dash', { off: p.rest < 0.08, want: story.goal?.kind === 'eggs' && story.goal.phase === 0 && Boolean(p.rival) && gap(p.rival, p) < 1.6 }], extra: ['hang', 'Hold on', { hidden: !p.air || !p.stem || Boolean(p.mate), want: bedtime || p.rain > 0.5 }] };
  },
  heard,
  show,
  ends: { hunger: () => ['You ran out of food', 'A dragonfly burns its food fast. Where ponds are filled in or sprayed, there is nothing left to catch.'] },
};
