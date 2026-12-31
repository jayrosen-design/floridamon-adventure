// The Caribbean reef octopus creeps over the reef at night, feels for prey under the corals, throws its web over it, and vanishes by holding still.
import { CHUNK, HALF } from '../land.js';
import { SPECIES } from '../species.js';
import { around, clamp, damp, inText, lerp, smooth, TAU, turnTo } from '../util.js';
import { bed, eat } from './goals.js';
import Arms from './octopus_arms.js';
import Den from './octopus_den.js';
import { coat, wear } from './octopus_skin.js';

/** How high the corals stand from their middle to their rim, for a size of 1, measured on the models: [how wide, heights]. */
const FORM = {
  elkhorn_coral: [0.49, [0.30, 0.32, 0.34, 0.34, 0.33, 0.33, 0.32, 0.28]],
  staghorn_coral: [0.20, [0.12, 0.15, 0.17, 0.17, 0.16, 0.15, 0.14, 0.13]],
  boulder_brain_coral: [0.28, [0.24, 0.24, 0.23, 0.22, 0.20, 0.17, 0.12, 0.05]],
  pillar_coral: [0.28, [0.67, 0.60, 0.55, 0.42, 0.30, 0.21, 0.11, 0.02]],
};
/** What hides under corals, and how often. */
const HIDDEN = [['florida_stone_crab', 0.55], ['caribbean_spiny_lobster', 0.8], ['foureye_butterflyfish', 1]];
const SHARE = 0.16; // of all corals have something under them
const WEB = 1.15; // how far it leaps with its web spread (m)

/** The same number between 0 and 1 for the same text, every time. */
const chance = (text) => { let h = 7; for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) % 1000003; return ((h * 7919) % 100003) / 100003; };

/** Goes through every coral it can climb within some metres. */
function corals({ land, life: { flora } }, x, z, far, each) {
  const cell = (v) => Math.floor((v + HALF) / CHUNK);
  for (let j = cell(z - far); j <= cell(z + far); j += 1) {
    for (let i = cell(x - far); i <= cell(x + far); i += 1) {
      const c = land.chunkAt(i, j);
      if (c) {
        land.chunks[c.index].forEach((t, n) => {
          const form = FORM[flora.kinds[t.kind].id];
          if (!form) return;
          const [cx, cz] = [t.x * c.fx + c.ox, t.z * c.fz + c.oz];
          const d = Math.hypot(cx - x, cz - z);
          if (d < far) each({ x: cx, z: cz, d, r: form[0] * t.s, y: t.y, s: t.s, high: form[1], id: flora.kinds[t.kind].id, dead: t.tone > 1.5, key: `${i},${j},${n}` });
        });
      }
    }
  }
}
/** How far the edge of the nearest coral is from a spot. */
const free = (p, x, z) => { let d = 3; corals(p, x, z, 4.5, (c) => { d = Math.min(d, c.d - c.r); }); return d; };

/** What is close: corals to climb, its own den, and whatever hides under a rim. */
function near(p) {
  if (p.heads && Math.hypot(p.x - p.heads.x, p.z - p.heads.z) < 0.5) return;
  const heads = Object.assign([], { x: p.x, z: p.z });
  const nooks = [];
  corals(p, p.x, p.z, 7, (c) => {
    if (c.d < 2.4 + c.r) heads.push(c);
    const luck = chance(`${c.key},${p.night}`);
    if (luck > SHARE || p.taken.has(c.key) || c.r > 1.1) return;
    const a = luck / SHARE * TAU;
    const pick = chance(`${c.key}!`);
    nooks.push({ key: c.key, id: HIDDEN.find(([, k]) => pick <= k)[0], x: c.x + Math.sin(a) * c.r * 0.9, z: c.z + Math.cos(a) * c.r * 0.9, a });
  });
  const { den } = p;
  if (den && p.state !== 'sleep') heads.push({ x: den.x, z: den.z, r: den.shape[0], y: den.y, s: 1, high: den.shape[1], id: 'den' });
  p.heads = heads;
  p.nooks = nooks;
}

/** The height of whatever lies at a spot: the ground, or the coral that stands on it. */
function top(p, x, z) {
  let h = p.land.height(x, z);
  for (let i = 0; i < p.heads.length; i += 1) {
    const c = p.heads[i];
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.12) {
      const u = clamp(d * 8 - 0.5, 0, 6.999);
      const k = Math.floor(u);
      h = Math.max(h, c.y + lerp(c.high[k], c.high[k + 1], u - k) * c.s * smooth(1.12, 0.96, d));
    }
  }
  return h;
}
/** Where the body sits: a little of everything under it, so that it flows over edges. */
const seat = (p, x, z) => (top(p, x, z) * 2 + top(p, x + 0.09, z) + top(p, x - 0.09, z) + top(p, x, z + 0.09) + top(p, x, z - 0.09)) / 6;

/** What the bottom is made of. */
const bottom = (land, x, z) => { if (land.coverAt(x, z, 0) > 0.4) return 'weed'; return land.coverAt(x, z, 2) > 0.36 ? 'sand' : 'rock'; };
/** What the skin has to look like here. */
function groundOf(p) {
  if (p.y - p.land.height(p.x, p.z) > 0.07) return Math.hypot(p.x - p.den.x, p.z - p.den.z) < 0.75 ? 'rock' : 'coral';
  return bottom(p.land, p.x, p.z);
}

/** 1 between dusk and dawn. */
const dark = (hour) => Math.max(smooth(19.6, 20.6, hour), smooth(6.6, 5.8, hour));

const door = ({ den }) => ({ x: den.mouth.x, y: den.y + 0.3, z: den.mouth.z });
const hunters = (p, far) => p.life.all.filter((c) => c.prey === p && Math.hypot(c.x - p.x, c.z - p.z) < far);

/** A cloud of ink: whoever was after it loses it for a while. */
function ink(p) {
  p.ink = 0;
  p.puffs = 1;
  hunters(p, 6).forEach((c) => Object.assign(c, { prey: null, hit: null, state: 'idle', goal: null, t: 4, food: Math.max(c.food, 0.68) }));
  p.on('ink');
}

/** Water squeezed out of the bag of its body shoots it away. */
function jet(p, way) {
  if (p.rest < 0.1 || p.jet > 0.25) return;
  Object.assign(p, { jet: 0.62, way: way ?? p.yaw, vy: 0.75, rest: p.rest - 0.13 });
  p.on('jet');
}

/** The second button: away from whoever is close, behind a cloud of ink if there is one ready. */
function flee(p) {
  const by = hunters(p, 3.2)[0];
  if (by && p.ink >= 1) { ink(p); p.rest = Math.max(p.rest, 0.3); }
  jet(p, p.v > 0.1 ? Math.atan2(p.vx, p.vz) : by ? Math.atan2(p.x - by.x, p.z - by.z) : p.yaw); // eslint-disable-line no-nested-ternary
}

function throwWeb(p) {
  const goal = p.target ?? p.nook;
  const [x, z] = goal ? [goal.x, goal.z] : [p.x + Math.sin(p.yaw) * 0.55, p.z + Math.cos(p.yaw) * 0.55];
  p.web = { t: 0, stage: 'leap', x, z, from: [p.x, p.y, p.z], prey: p.target, nook: p.target ? null : p.nook };
  p.state = 'web';
  p.on('web');
}

/** The hidden animal comes to light: as a meal, or on the run. */
function comeOut(p, nook, x, z) {
  p.taken.add(nook.key);
  p.nooks = p.nooks.filter((n) => n !== nook);
  const s = SPECIES[nook.id];
  return p.life.add(s, x, z, { size: s.size[0], yaw: nook.a, state: 'idle', t: 2 });
}

function caught(p, prey) {
  p.prey = prey;
  Object.assign(prey, { x: p.x, z: p.z }); // under the web, where nothing gets out
  p.strike();
  Object.assign(p.web, { stage: 'eat', t: 0 });
}

function slipped(p) {
  const { web } = p;
  const c = comeOut(p, web.nook, web.x + Math.sin(web.side) * 0.34, web.z + Math.cos(web.side) * 0.34);
  p.life.flee(c, p);
  p.on('slip', c);
  Object.assign(web, { stage: 'eat', t: 0.9 });
}

/** The web: up and spread wide, down over the spot like a parachute, then feeling what is under it. */
function drape(p, dt, way, push) {
  const { web, arms, life } = p;
  web.t += dt;
  if (web.stage === 'leap') {
    const k = clamp(web.t / 0.62);
    const goal = seat(p, web.x, web.z) + 0.02;
    if (web.prey?.alive && k < 0.6) { web.x = damp(web.x, web.prey.x, 8, dt); web.z = damp(web.z, web.prey.z, 8, dt); }
    const j = smooth(0, 0.8, k);
    p.x = lerp(web.from[0], web.x, j);
    p.z = lerp(web.from[2], web.z, j);
    p.y = lerp(web.from[1], goal, smooth(0.45, 1, k)) + 0.34 * Math.sin(Math.PI * Math.min(1, k * 1.05)) * (goal > web.from[1] ? 1.25 : 1);
    p.v = 1;
    arms.mode = k < 1 ? 'spread' : 'ring';
    arms.fold = smooth(0.35, 0.75, k);
    arms.ring = { x: web.x, z: web.z, r: 0.25 };
    if (k < 1) return;
    p.v = 0;
    const under = life.all.filter((c) => p.can(c) && Math.hypot(c.x - web.x, c.z - web.z) < 0.42 + c.size * 0.1 && c.y - p.y < 0.35);
    p.on('land', p.y);
    if (under.length) { caught(p, under.includes(web.prey) ? web.prey : under[0]); return; }
    if (web.nook) { Object.assign(web, { stage: 'feel', t: 0, side: web.nook.a, wrong: 0 }); p.on('feel'); return; }
    p.on('nothing');
    Object.assign(web, { stage: 'eat', t: 0.9 });
    return;
  }
  p.y = damp(p.y, seat(p, web.x, web.z) + 0.02, 10, dt);
  if (web.stage === 'feel') {
    web.side += (0.5 + 0.4 * Math.sin(web.t * 2.3)) * dt * (chance(web.nook.key) < 0.5 ? 1 : -1); // it runs along the edge
    const shove = 0.012 * Math.max(0, Math.sin(web.t * 17));
    p.x = web.x + Math.sin(web.side) * shove;
    p.z = web.z + Math.cos(web.side) * shove;
    if (push > 0.45) {
      const off = Math.abs(around(way, web.side));
      if (off < 0.95) { caught(p, comeOut(p, web.nook, p.x, p.z)); return; }
      web.wrong += dt;
      if (web.wrong > 0.5) { slipped(p); return; }
    }
    if (web.t > 2.8) { if (!p.fedOnce || life.rnd() < 0.5) caught(p, comeOut(p, web.nook, p.x, p.z)); else slipped(p); }
    return;
  }
  if (web.t > 1.5 || (web.t > 0.95 && push > 0.3)) { p.web = null; p.state = 'free'; arms.ring = null; arms.mode = 'crawl'; }
}

/** An octopus has no front that must lead: it flows to any side, up and over whatever stands there. */
function crawl(p, dt, way, push) {
  const { hero, land } = p;
  const floor = seat(p, p.x, p.z);
  const high = p.y - floor;
  p.jet = Math.max(0, p.jet - dt);
  const afloat = p.jet > 0 || high > 0.1;
  const slow = (p.sick > 0 ? 0.6 : 1) * (p.rest < 0.08 ? 0.6 : 1) * (p.den.stones.some((t) => t.is === 'held') ? 0.85 : 1);
  if (p.jet > 0) {
    const k = smooth(0, 0.2, p.jet) * 3.1;
    p.vx = damp(p.vx, Math.sin(p.way) * k, 11, dt);
    p.vz = damp(p.vz, Math.cos(p.way) * k, 11, dt);
    p.vy = damp(p.vy, 0.32, 3, dt);
  } else {
    let want = push * (afloat ? 0.8 : hero.land * slow);
    if (!afloat && want > 0) { // the way up a coral is longer than it looks from above
      const rise = (seat(p, p.x + Math.sin(way) * 0.1, p.z + Math.cos(way) * 0.1) - floor) / 0.1;
      want /= Math.hypot(1, Math.max(0, rise) * 1.15);
    }
    const rate = afloat ? 1.3 : 6;
    p.vx = damp(p.vx, want > 0 ? Math.sin(way) * want : 0, rate, dt);
    p.vz = damp(p.vz, want > 0 ? Math.cos(way) * want : 0, rate, dt);
    p.vy = afloat ? damp(p.vy, -0.42, 2, dt) : 0; // its web holds it up like a parachute
  }
  const [x, z] = [p.x + p.vx * dt, p.z + p.vz * dt];
  if (land.height(x, z) < hero.shallowest || land.height(x, z) < land.height(p.x, p.z)) { p.x = x; p.z = z; } else { p.vx = 0; p.vz = 0; }
  p.h = land.height(p.x, p.z);
  p.v = Math.hypot(p.vx, p.vz);
  const low = seat(p, p.x, p.z);
  if (afloat) {
    p.y = Math.min(p.y + p.vy * dt, p.life.sea(p.x, p.z) - 0.4);
    if (p.y < low) { const up = low - p.y; p.y += Math.min(up, 3 * dt); if (up > 0.12) { p.vx *= Math.exp(-5 * dt); p.vz *= Math.exp(-5 * dt); } if (p.jet <= 0 && up < 0.12) p.on('land', p.y); }
  } else p.y = damp(p.y, low, 12, dt);
  if (p.v > 0.04) p.yaw = turnTo(p.yaw, Math.atan2(p.vx, p.vz), hero.turn * dt * clamp(p.v * 2.5, 0.2, 1));
  p.arms.mode = p.jet > 0.05 ? 'jet' : afloat && p.y - low > 0.1 ? 'fall' : 'crawl'; // eslint-disable-line no-nested-ternary
}

function steer(p, dt, way, push, input) {
  p.under = true;
  if (p.state === 'call') p.state = 'free'; // it has no voice
  if (p.web && p.web.stage !== 'leap') { input.took('main'); if (input.took('second')) { Object.assign(p, { web: null, state: 'free' }); p.arms.ring = null; flee(p); } }
  near(p);
  const { arms } = p;
  if (p.hearts < p.had && p.end.why === 'eaten') { // torn free, one arm shorter, behind a cloud of ink
    const a = arms.arms.filter((o) => o.whole > 0.9);
    if (a.length) a[Math.floor(p.life.rnd() * a.length)].whole = 0.25;
    p.web = null;
    p.state = 'free';
    p.calm = 8; // whoever does not hide now is found again
    if (p.alive) { ink(p); Object.assign(p, { jet: 0.8, way: Math.atan2(p.x - p.end.by.x, p.z - p.end.by.z), vy: 0.9 }); }
  }
  p.had = p.hearts;
  arms.arms.forEach((a) => { if (a.whole < 1 && p.food > 0.3) a.whole = Math.min(1, a.whole + dt / 90); });
  if (p.web) drape(p, dt, way, push);
  else if (p.state === 'free' && p.alive) crawl(p, dt, way, push);
  else {
    Object.assign(p, { v: 0, vx: 0, vz: 0 });
    if (p.state === 'sleep') { const { x, z, yaw } = p.den; p.x = damp(p.x, x + Math.sin(yaw) * 0.1, 3, dt); p.z = damp(p.z, z + Math.cos(yaw) * 0.1, 3, dt); p.yaw = turnTo(p.yaw, yaw, 3 * dt); }
    p.y = damp(p.y, seat(p, p.x, p.z), 6, dt);
    arms.mode = p.state === 'sleep' ? 'sleep' : 'crawl';
  }
  p.den.update(dt, p);
  const [hx, hz] = [(top(p, p.x + 0.1, p.z) - top(p, p.x - 0.1, p.z)) / 0.2, (top(p, p.x, p.z + 0.1) - top(p, p.x, p.z - 0.1)) / 0.2].map((v) => clamp(v, -1.1, 1.1));
  const grown = arms.mode === 'crawl' || arms.mode === 'ring' ? 0.8 : 0;
  const food = p.target ?? p.nook;
  arms.scent = food && !p.web && Math.hypot(food.x - p.x, food.z - p.z) < 1.1 ? food : null;
  arms.flat = damp(arms.flat, p.still > 0.4 && !p.web && p.camo > 0.4 ? 1 : 0, 4, dt);
  const hop = p.web ? 0.03 : 0.012 * smooth(0.05, 0.4, p.v) * (1 + Math.sin(arms.time * 3.1));
  arms.rise = damp(arms.rise, arms.mode === 'crawl' ? hop - 0.03 * arms.flat : hop, 8, dt);
  arms.squeeze = damp(arms.squeeze, p.jet > 0.3 ? 1 : 0, p.jet > 0.3 ? 20 : 4, dt);
  arms.update(dt, { x: p.x, y: p.y, z: p.z, face: p.jet > 0.05 ? p.way + Math.PI : p.yaw, vx: p.vx, vy: p.vy, vz: p.vz, up: [-hx * grown, 1, -hz * grown] });
}

/** What it feels or sees close by: animals in the open, or something under a coral. */
function sense(p) {
  let best = WEB;
  p.life.all.forEach((c) => { if (!p.can(c)) return; const d = Math.hypot(c.x - p.x, c.z - p.z) - c.size * 0.05; if (d < best && Math.abs(c.y - p.y) < 0.7) { best = d; p.target = c; } });
  if (p.target) p.target.glow = 1;
  best = WEB;
  p.nook = null;
  p.nooks.forEach((n) => { const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < best) { best = d; p.nook = n; } });
}

function press(p, input) {
  if (input.took('main')) throwWeb(p);
  if (input.took('second')) flee(p);
  return true;
}

/** Time and again a hunter that is awake swims by and looks for food. It finds whoever moves or sits on ground that does not fit. */
function visit(p, dt) {
  const { life } = p;
  const { rnd } = life;
  if (!p.by) {
    p.calm -= dt;
    if (p.calm > 0 || p.grace > 0 || hunters(p, 40).length) return;
    p.calm = rnd.range(13, 22) / life.hunt.level.often;
    const list = life.all.filter((c) => c.s.eats.has(p.id) && ['idle', 'go', 'graze'].includes(c.state) && !c.lead && !c.s.breathes);
    if (!list.length) return;
    const c = rnd.pick(list);
    if (Math.hypot(c.x - p.x, c.z - p.z) > 20) { // one from farther off comes out of the dark
      const at = life.land.find(rnd, p.x, p.z, 15, 18, (h) => h >= c.s.zone[0] && h <= c.s.zone[1]);
      if (!at) return;
      Object.assign(c, { x: at.x, z: at.z, y: at.h + 0.5, h: at.h });
    }
    Object.assign(c, { side: rnd.pick([-0.7, 0.7]), told: false, past: false, late: 30 });
    p.by = c;
    return;
  }
  const c = p.by;
  const [dx, dz] = [p.x - c.x, p.z - c.z];
  const d = Math.hypot(dx, dz);
  c.late -= dt;
  if (d < 1.1) c.past = true;
  c.food = 0.9; // it does not stop for a fish on its way
  if (!c.alive || c.state === 'flee' || c.prey || c.late < 0 || (c.past && d > 3)) { c.hurry = 0; p.by = null; return; }
  if (!c.past) c.goal = { x: p.x + dx / d * 5 + dz / d * c.side, z: p.z + dz / d * 5 - dx / d * c.side }; // past us, and on
  Object.assign(c, { state: 'go', t: 0, hurry: 1.1 / c.s.walk - 1 });
  if (d < 7 && !c.told) { c.told = true; p.on('near', c); }
  if (c.told && d < c.s.sight * p.seen) Object.assign(c, { state: 'hunt', prey: p, t: 10, food: 0.4 }); // how well we hide decides from how far it sees us
}

/** The skin takes on the ground within a moment. Holding still is what makes it perfect. */
function needs(p, dt) {
  const ground = groundOf(p);
  if (ground !== p.ground) { p.ground = ground; p.blend = 0; }
  p.blend = Math.min(1, p.blend + dt / 0.45);
  const still = p.v < 0.06 && !p.web && p.jet <= 0;
  const sand = ground === 'sand';
  const fits = p.arms.mode !== 'crawl' || p.web ? 0.1 : still ? 1 : sand ? 0.15 : 0.66 - 0.32 * p.v; // eslint-disable-line no-nested-ternary
  p.camo = damp(p.camo, p.shown ? clamp(0.5 + Math.sin(p.t * 0.8)) : fits, sand && still ? 1.1 : 4, dt); // in the menu it shows what it can do
  p.seen = clamp(1.02 - 0.93 * p.camo + 0.35 * clamp(p.v / 2), 0.09, 1.3);
  if (hunters(p, 1).length) p.seen = Math.max(p.seen, 0.3); // so close it is not fooled any more: now only ink helps
  p.ink = Math.min(1, p.ink + dt / 24);
  visit(p, dt);
  p.shine = p.shown ? 0.9 : dark(p.life.hour) * Math.max(p.web ? 1 : 0, sand && !still ? 1 : 0, p.jet > 0 ? 0.5 : 0);
  if (p.jet <= 0 && p.arms.mode === 'crawl') p.rest = Math.min(1, p.rest + dt * (still ? 0.05 : 0.018));
}

const mine = (goal) => ['rock', 'coral', 'sand'].find((k) => !goal.on.includes(k));
/** The nearest spot of a kind of ground where it has not vanished yet. */
function patch(p, kind) {
  if (kind === 'coral') { let best = null; corals(p, p.x, p.z, 20, (c) => { if (!best || c.d < best.d) best = c; }); return best && { x: best.x, y: best.y + best.high[0] * best.s + 0.2, z: best.z }; }
  for (let d = 0; d < 60; d += 0.6) {
    for (let a = 0; a < TAU; a += 0.6 / Math.max(d, 0.6)) {
      const [x, z] = [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d];
      if (bottom(p.land, x, z) === kind && free(p, x, z) > 0.25) return { x, y: p.land.height(x, z) + 0.15, z };
    }
  }
  return null;
}

const goals = {
  eat: {
    // the sparks come first; whoever finds none is shown the next coral that hides something
    mark({ player: p, life, idle }) {
      if (idle < 15 && p.food > 0.2) return null;
      if (!p.far || life.time > p.far.until) {
        p.far = { until: life.time + 1, d: 40 };
        corals(p, p.x, p.z, 40, (c) => { if (c.d < p.far.d && c.r <= 1.1 && chance(`${c.key},${p.night}`) <= SHARE && !p.taken.has(c.key)) p.far = { ...p.far, d: c.d, at: { x: c.x, z: c.z } }; });
      }
      const { d, at } = p.far;
      return at && d > 0.8 ? { ...at, y: top(p, at.x, at.z) + 0.2 } : null;
    },
  },
  vanish: {
    step(story) {
      const { player: p, goal } = story;
      if (p.camo < 0.93 || p.still < 0.8 || goal.on.includes(p.ground)) return;
      goal.on.push(p.ground);
      p.on('vanish', p.ground);
      story.did('vanish');
    },
    mark({ player: p, goal }) {
      const kind = mine(goal);
      if (!kind || p.ground === kind) { p.patch = null; return null; }
      if (p.patch?.kind !== kind) p.patch = { kind, at: patch(p, kind) };
      return p.patch.at;
    },
  },
  stones: {
    step(story) {
      const p = story.player;
      const { stones, mouth } = p.den;
      stones.forEach((s) => { if (s.is === 'lost' && Math.hypot(s.x - p.x, s.z - p.z) < 0.34 && p.state === 'free') { s.is = 'held'; p.on('stone'); } }); // eslint-disable-line no-param-reassign
      if (Math.hypot(mouth.x - p.x, mouth.z - p.z) < 0.6) stones.forEach((s) => { if (s.is === 'held') { s.is = 'home'; p.on('door'); story.did('stones'); } }); // eslint-disable-line no-param-reassign
    },
    mark({ player: p }) {
      const away = (s) => Math.hypot(s.x - p.x, s.z - p.z);
      const s = p.den.stones.filter((t) => t.is === 'lost').sort((a, b) => away(a) - away(b))[0];
      return s ? { x: s.x, y: s.y + 0.15, z: s.z } : door(p);
    },
  },
  bed: { mark: ({ player: p }) => (Math.hypot(p.den.mouth.x - p.x, p.den.mouth.z - p.z) < 0.5 ? null : door(p)) },
};

function heard(what, data, p, game) {
  const { sound, effects, ui, tell, buzz, fed, follow, guide } = game;
  if (what === 'web') sound.burst({ type: 'lowpass', from: 300, to: 700, long: 0.35, loud: 0.3 });
  else if (what === 'land') { effects.silt(p.x, p.y, p.z, 0.22, 3); sound.burst({ type: 'lowpass', from: 260, to: 90, long: 0.16, loud: 0.25 }); } else if (what === 'jet') {
    sound.burst({ type: 'lowpass', from: 900, to: 160, long: 0.5, loud: 0.5 });
    if (p.ink < 0.1) return true; // hidden in the ink
    effects.silt(p.x, p.y, p.z, 0.3, 4);
    tell('jet', 'A jet of water shoots you away. It makes you tired, so use it well.');
  } else if (what === 'ink') { sound.burst({ type: 'lowpass', from: 500, to: 70, long: 0.8, loud: 0.5 }); ui.hint('A cloud of ink! Hold still on rock or coral now.', { long: 2600 }); } else if (what === 'feel') { buzz([20, 60, 20, 60, 20]); ui.hint('Something pushes against your web. Push that way!', { long: 2600 }); } else if (what === 'nothing') tell('nothing', 'Nothing under here. Look for tiny sparks of light: something is moving there.'); else if (what === 'slip') { sound.burst({ from: 900, to: 300, long: 0.12, loud: 0.3 }); ui.hint('It slipped out. After it!', { long: 2200 }); } else if (what === 'eat') {
    p.fedOnce = true;
    sound.eat();
    buzz(35);
    effects.silt(p.x, p.y, p.z, 0.2, 3);
    fed(data);
  } else if (what === 'hurt' && data.why === 'eaten' && p.alive) {
    sound.hurt();
    follow.shake = 1.2;
    buzz(120);
    ui.hint(`The ${inText(guide[data.by.s.id].name)} tore off an arm. It will grow back. Now hide!`, { bad: true, long: 5200 });
  } else if (what === 'near') {
    sound.burst({ type: 'lowpass', from: 90, to: 55, long: 0.7, loud: 0.6 });
    buzz([30, 90, 30]);
    ui.hint(`${guide[data.s.id].name} close by. Hold still until it has passed!`, { bad: true, long: 3600 });
  } else if (what === 'vanish') {
    sound.chime(1);
    buzz(20);
    ui.hint({ rock: 'You look like a rock now.', coral: 'You look like coral now.', sand: 'You look like sand now.', weed: 'You look like seagrass now.' }[data], { long: 2600 });
  } else if (what === 'stone' || what === 'door') {
    sound.burst({ from: what === 'stone' ? 700 : 320, to: 140, q: 2, long: 0.09, loud: 0.45 });
    buzz(15);
    if (what === 'door') effects.silt(p.x, p.y, p.z, 0.15, 2);
  } else return what === 'call';
  return true;
}

function show(dt, p, { g, effects, tell }) {
  if (!p.den.pictures) p.den.build(g.people.group, p.life.place.ground.bed.rock);
  p.den.draw();
  // what people have to do with this reef, one thing at a time and only where it can be seen
  const { post } = p.life.place;
  const on = p.ground === 'coral' && p.still > 0.5 && p.heads.find((c) => c.id !== 'den' && Math.hypot(c.x - p.x, c.z - p.z) < c.r);
  if (on?.dead) tell('dead', 'This coral is dead. In the summer of 2023 the sea grew too hot for corals. Its rock still hides crabs.', { long: 6000 });
  else if (on && g.day > 1) {
    if (g.day % 2) tell('kept', 'Nobody may take corals or butterflyfish home from this park. So hiding places and food stay here for you.', { long: 6000 });
    else tell('fins', 'A touch can hurt a living coral. Divers who keep their fins and hands off help this reef.', { long: 6000 });
  }
  if (Math.hypot(p.x - post[0], p.z - post[1]) < 9) tell('planted', 'People grew these elkhorn corals in a nursery and planted them here, piece by piece.', { long: 6000 });
  if (p.puffs > 0) { // the ink comes out with the jet: a cloud where the octopus was, and a trail behind it
    const n = p.puffs === 1 ? 12 : 60 * dt;
    for (let i = 0; i < n; i += 1) { const [a, r] = [Math.random() * TAU, Math.random() * (p.puffs === 1 ? 0.2 : 0.07)]; effects.add('silt', p.x + Math.sin(a) * r, p.y + 0.05 + Math.random() * 0.2, p.z + Math.cos(a) * r, { size: 0.09, vx: Math.sin(a) * 0.2, vy: 0.03 + Math.random() * 0.1, vz: Math.cos(a) * 0.2, fall: 0.03, grow: 0.15, life: 3.5 + Math.random() * 2, turn: a, tone: 1 }); }
    p.puffs -= dt * 2.6;
  }
  // tiny living lights flash wherever something stirs the dark water
  p.nooks.forEach((n) => {
    const d = Math.hypot(n.x - p.x, n.z - p.z);
    if (d < 5 && Math.random() < dt * lerp(5, 1.4, d / 5)) effects.add('glow', n.x + (Math.random() - 0.5) * 0.3, top(p, n.x, n.z) + 0.02 + Math.random() * 0.1, n.z + (Math.random() - 0.5) * 0.3, { size: 0.012 + Math.random() * 0.012, vy: 0.04, fall: 0, life: 0.9, tone: 1 });
  });
  if (p.web?.stage === 'feel' && Math.random() < dt * 40) { const a = p.web.side + (Math.random() - 0.5) * 0.7; effects.add('glow', p.web.x + Math.sin(a) * 0.32, p.y + Math.random() * 0.06, p.web.z + Math.cos(a) * 0.32, { size: 0.02, vx: Math.sin(a) * 0.1, vz: Math.cos(a) * 0.1, vy: 0.05, fall: 0, life: 0.5, tone: 1 }); }
}

export default {
  name: 'Caribbean reef octopus', size: 1, main: ['web', 'Web'], back: 1.25, up: 0.55, look: 0.08, gap: 0.12,
  lives: 'Creeps over the reef at night, throws its web over corals, and vanishes by changing its skin.',
  land: 0.55, water: 0.55, turn: 3.4, reach: 0.5, lunge: 0.6, cone: 3.2, width: 0.12, shallowest: -0.75, deepest: -12,
  clip: 'eat', hit: 0.2, over: 0.5, meal: 0.8, hunger: 1 / 300, near: { all: 1, soar: 1 },
  front: 0.1, thick: 0.12, wide: 0.2, push: 0.2, wake: 0, mouth: () => [0, 0.03, 0.9], below: true, brings: ['florida_stone_crab'],
  fears: 'Moray eels, nurse sharks, groupers, barracudas and dolphins', flight: 'Hold still on rock, or squirt ink and jet away.',
  begin: 19.3, bed: [4.5, 12], keen: 6, alone: true, // its hunters come in their own way: see visit()
  plan: (n) => [
    eat(n, `Feel for ${n} meals under the corals`, 'Tiny sparks show where something moves. Creep there and throw your web over it.'),
    { kind: 'vanish', need: 3, on: [], text: 'Vanish on rock, coral and sand', hint: 'Hold still, and your skin turns into whatever you sit on.', nice: 'Invisible' },
    { kind: 'stones', need: 3, text: 'Bring 3 stones to your den', hint: 'Your den is a hole under the rock. Touch a stone to carry it there: it will be your door.', nice: 'A door for the day' },
    bed('Be home before the sun', 'Wait at your den. When the morning comes, slip in and pull the stones shut.'),
  ],
  goals,
  rests: ({ player: p }) => Math.hypot(p.den.mouth.x - p.x, p.den.mouth.z - p.z) < 0.6 && p.still > 0.3 && !hunters(p, 8).length,
  icons: {
    web: '<path d="M12 4c-1.500 0-2.500 1-2.500 2.300 0 1 .5 1.700 1 2.200C6 9.500 3 13 2.500 18.500c1.300-1.500 2.700-1.500 4 .5 1-2 2.500-2.500 3.700 0 .8-1.800 2.800-1.800 3.600 0 1.200-2.500 2.700-2 3.700 0 1.300-2 2.700-2 4-.5C21 13 18 9.500 13.500 8.500c.5-.5 1-1.200 1-2.200C14.500 5 13.500 4 12 4z"/>',
    jet: '<path d="M20.500 6.500c0 3-2.500 5-5.500 5-1.500 0-2.500-1-2.500-2.500 0-3 3-5.500 6-5.500 1.300 0 2 1.500 2 3zM12.500 10.500C9 11 5.500 13 3 17.500M13.500 12C10.500 13 8 15.500 6.500 20M11.500 8.500C8 8 5 9 2.500 11.500"/>',
    ink: '<path d="M8 17.500a4 4 0 0 1-1.500-7.700A4.500 4.500 0 0 1 15 7.500a4 4 0 0 1 4.500 5.700A3.200 3.200 0 0 1 17 17.500zM8 20.500v.1M12.500 21v.1M16.500 20.500v.1"/>',
  },
  born(p) {
    Object.assign(p, { night: p.life.rnd(), taken: new Set(), nooks: [], jet: 0, vx: 0, vz: 0, way: 0, ink: 1, calm: 26, by: null, camo: 0.6, blend: 1, ground: 'rock', shine: 0, drawn: 0, had: p.hearts, under: true });
    p.den = new Den(p.land, (x, z) => free(p, x, z), p.life.place.start[p.id], p.life.rnd);
    near(p);
    p.y = seat(p, p.x, p.z);
    p.arms = new Arms(p.life.herd.kinds[p.id].head.joints, p.size, (x, z) => top(p, x, z), (x, z) => p.land.height(x, z));
    p.arms.settle(p.x, p.y, p.z, p.yaw);
  },
  floor: top, // the eye stays above the corals too
  sense,
  press,
  steer,
  needs,
  heard,
  show,
  coat,
  pose(p, herd, first) {
    const dt = clamp(p.arms.time - p.drawn, 0, 0.1);
    p.drawn = p.arms.time;
    p.arms.write(herd.data, (n) => herd.spot(first + n), p, dt);
    wear(p, dt, (x, z) => top(p, x, z));
  },
  buttons: (p) => ({
    main: ['web', 'Web', { want: Boolean(p.target || p.nook), off: p.state !== 'free' }],
    second: hunters(p, 3.2).length && p.ink >= 1 ? ['ink', 'Ink', { want: true }] : ['jet', 'Jet', { off: p.rest < 0.1 }],
    extra: ['sleep', 'Sleep', { hidden: true }], // only at the den, in the morning
    ready: 0,
  }),
};
