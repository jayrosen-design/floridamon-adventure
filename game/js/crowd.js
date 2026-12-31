// The many: schools of fish, flocks of birds, insects round the player, crabs on the mud. They follow a few simple rules each, so that hundreds cost less than the handful of animals in life.js that think for themselves.
// A place lists them as crowd: [{ id, way, n: how many in one group, of: how many groups, every: [from, to] seconds without a flock before the next one comes, … }]. One of the many becomes a real animal of life.js as soon as somebody hunts it.
import { FLOWERS, SPECIES } from './species.js';
import { around, clamp, damp, lerp, random, TAU, turnTo } from './util.js';

const awake = ([from, to], hour) => (from < to ? hour >= from && hour <= to : hour >= from || hour <= to);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const AGAIN = 50; // seconds until another takes the place of one that was eaten

/** Half of the groups that come and go are not there yet when the day begins. */
function later(band) {
  const { rule: { every }, rnd } = band;
  if (!every || rnd() < 0.5) return false;
  Object.assign(band, { on: false, wait: rnd.range(0.2, 1) * every[0] });
  return true;
}

/** The way of each kind of group: make(crowd, band) sets it out, step(crowd, band, dt) moves it. */
const WAYS = {};

/** Lays out the members of a group: a, b, c are its place in the group (-1 to 1), k its own pace. */
const member = (rnd, s, more = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 0, yaw: rnd() * TAU, pitch: 0, roll: 0, size: rnd.range(...s.size), tone: rnd.range(0.88, 1.1), beat: rnd(), clip: 'move', a: rnd.range(-1, 1), b: rnd.range(-1, 1), c: rnd.range(-1, 1), p: rnd() * TAU, k: rnd.range(0.75, 1.3), t: rnd() * 6, fear: 0, out: 0, show: 1, air: false, ...more });

/** A point in a ball, denser in the middle. */
function ball(m, rnd) { let d = 2; while (d > 1) { m.a = rnd.range(-1, 1); m.b = rnd.range(-1, 1); m.c = rnd.range(-1, 1); d = m.a * m.a + m.b * m.b + m.c * m.c; } }

// ---- under water ----
/** A school swims as one, opens round a hunter and closes behind it. A cloud (cloud: true) hangs over its corals and dives in among them. */
WAYS.school = {
  make(crowd, band) {
    const { rnd, n, rule, s, long } = band;
    const wide = (rule.apart ?? 2.4) * long * Math.cbrt(n) * 0.62; // so many body lengths between two of them
    band.wide = [wide * 0.95, wide * 0.5 * (rule.thin ?? 1), wide * 1.5]; // eslint-disable-line no-param-reassign
    band.list.forEach((m) => ball(m, rnd));
    band.need = -(s.zone[1] ?? -0.2) + 0.05; // eslint-disable-line no-param-reassign
    WAYS.school.settle(crowd, band, 0.15);
  },
  /** A new place round the player, in water of the right depth. */
  settle(crowd, band, from) {
    const { rnd, rule, s, list, wide } = band;
    const { life: { land }, player, view } = crowd;
    const { far } = band;
    const fits = (h, x, z) => h <= s.zone[1] && h >= s.zone[0] && h <= -(rule.deep ?? 0) && (!rule.mat || land.matAt(x, z) > rule.mat);
    // most come from where the eye is looking
    const a = view + rnd.range(-0.7, 0.7);
    const at = land.find(rnd, player.x + Math.sin(a) * far * 0.45, player.z + Math.cos(a) * far * 0.45, 0, far * 0.55, (h, x, z) => fits(h, x, z) && Math.hypot(x - player.x, z - player.z) > far * from, 24) ?? land.find(rnd, player.x, player.z, far * from, far, fits, 30);
    band.on = Boolean(at); // eslint-disable-line no-param-reassign
    if (!at) { band.wait = 1.5; return; } // eslint-disable-line no-param-reassign
    Object.assign(band, { x: at.x, z: at.z, h: at.h, yaw: rnd() * TAU, turn: 0, y: at.h, gone: 0 });
    band.y = WAYS.school.height(crowd, band); // eslint-disable-line no-param-reassign
    list.forEach((m) => { m.x = at.x + m.a * wide[0]; m.z = at.z + m.c * wide[2]; m.y = band.y + m.b * wide[1]; m.h = at.h; m.vx = 0; m.vy = 0; m.vz = 0; m.show = 0; }); // eslint-disable-line no-param-reassign
  },
  height(crowd, { rule: { hang, hover = [0.4, 1.4] }, h, x, z, k, wide }) {
    const sea = crowd.life.sea(x, z);
    const swing = 0.5 + 0.5 * Math.sin(k + crowd.time * 0.07);
    const gasp = crowd.life.climate?.gasps && [0.06, 0.2]; // climate.js: little oxygen at dawn, so they come up
    if (hang || gasp) return Math.max(h + 0.15, sea - lerp(...(gasp || hang), swing)); // from the surface down
    return Math.min(sea - 0.25 - wide[1] * 0.5, h + lerp(...hover, swing) + wide[1] * 0.4);
  },
  step(crowd, band, dt) {
    const { life, player, frame } = crowd;
    const { land } = life;
    const { rnd, rule, s, list, wide } = band;
    if (!band.on) { band.wait -= dt; if (band.wait <= 0) WAYS.school.settle(crowd, band, 0.5); return; }
    const away = flat(band, player);
    // a school that fell behind the player comes back out of the blue ahead of it
    band.gone = away > band.far * 0.55 && Math.abs(around(crowd.view, Math.atan2(band.x - player.x, band.z - player.z))) > 1 ? band.gone + dt : 0;
    if (away > band.far * 1.7 || band.gone > 2.5 || (life.tide && band.h > -band.need * 0.6)) { WAYS.school.settle(crowd, band, 0.55); return; } // the tide takes the water away from under it
    band.turn -= dt;
    if (band.turn <= 0) {
      band.turn = rnd.range(3, 9);
      const a = crowd.view + rnd.range(-0.9, 0.9);
      const d = band.far * rnd.range(0.2, 0.7);
      band.aim = away > band.far * 0.8 || rnd() < 0.35 ? Math.atan2(player.x + Math.sin(a) * d - band.x, player.z + Math.cos(a) * d - band.z) : band.yaw + rnd.range(-1.3, 1.3);
    }
    const pace = rule.cloud ? 0.06 : (rule.pace ?? s.walk);
    const fits = (a) => { const h = land.height(band.x + Math.sin(a) * (wide[2] + 1), band.z + Math.cos(a) * (wide[2] + 1)); return h <= -band.need - wide[1] * 0.4 && h >= s.zone[0]; };
    if (!fits(band.yaw)) band.aim = [0.8, -0.8, 1.7, -1.7, 3.1].map((o) => band.yaw + o).find(fits) ?? band.yaw + 3.1;
    band.yaw = turnTo(band.yaw, band.aim, 1.1 * dt);
    const [sn, cs] = [Math.sin(band.yaw), Math.cos(band.yaw)];
    const [ux, uz] = [sn * pace, cs * pace];
    band.x += ux * dt;
    band.z += uz * dt;
    band.h = land.height(band.x, band.z);
    band.y = damp(band.y, WAYS.school.height(crowd, band), 0.5, dt);
    const { near } = band;
    const quick = Math.min(1, dt * 3.4);
    const { time } = crowd;
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      if (m.out > 0) { m.out -= dt; if (m.out <= 0) m.show = 0; } else {
        m.show = Math.min(1, m.show + dt * 0.8);
        // its place in the school, which it changes all the time
        const w = time * 0.35 * m.k + m.p;
        const [a, b, c] = [(m.a + 0.28 * Math.sin(w)) * wide[0], (m.b + 0.24 * Math.sin(w * 1.3 + 2)) * wide[1], (m.c + 0.3 * Math.cos(w * 0.8)) * wide[2]];
        let [px, py, pz] = [band.x + cs * a + sn * c, band.y + b, band.z - sn * a + cs * c];
        if (rule.cloud && m.fear > 0) { px = m.x; pz = m.z; py = m.h + 0.12; } // in among the corals
        const pull = m.fear > 0 ? 0.5 : 1.1;
        let vx = ux + (px - m.x) * pull;
        let vy = (py - m.y) * pull;
        let vz = uz + (pz - m.z) * pull;
        let most = s.walk * 2.2 + 0.3;
        for (let q = 0; q < near.length; q += 1) {
          const f = near[q];
          const [dx, dy, dz] = [m.x - f.x, (m.y - f.y) * 1.3, m.z - f.z];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < f.r * f.r) {
            const d = Math.sqrt(d2) + 0.01;
            const push = ((1 - d / f.r) * s.run * 1.6) / d;
            vx += dx * push; vy += dy * push * 0.6; vz += dz * push;
            most = s.run;
            if (f.hunts) m.fear = rule.cloud ? 2.4 * m.k : 0.9;
          }
        }
        if (m.fear > 0) { m.fear -= dt; most = s.run; }
        const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (v > most) { const f = most / v; vx *= f; vy *= f; vz *= f; }
        m.vx += (vx - m.vx) * quick; m.vy += (vy - m.vy) * quick; m.vz += (vz - m.vz) * quick;
        m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
        if ((i + frame) % 7 === 0) m.h = land.height(m.x, m.z);
        const low = m.h + m.size * band.tall * 0.6;
        const top = -0.03 - m.size * band.tall * 0.55 + (band.swell ? life.sea(m.x, m.z) : 0);
        if (m.y < low) m.y = low;
        if (m.y > top) m.y = Math.max(low, top);
        const go = Math.sqrt(m.vx * m.vx + m.vz * m.vz);
        if (go > 0.03) m.yaw = turnTo(m.yaw, Math.atan2(m.vx, m.vz), 7 * dt);
        m.pitch = damp(m.pitch, clamp(-m.vy / (go + 0.25), -0.7, 0.7), 5, dt);
        m.quick = go > s.walk * 2.2 + 0.2;
      }
    }
  },
};

// ---- birds ----
/** Birds on their way across the sky: a V, a line that rises and falls, or vultures that circle in rising air. */
WAYS.fleet = {
  make(crowd, band) { if (!later(band)) WAYS.fleet.settle(crowd, band, true); },
  settle(crowd, band, fresh = false) {
    const { rnd, rule, list } = band;
    const { player, view, life: { land } } = crowd;
    const side = rnd() < 0.5 ? -1 : 1;
    const d = rnd.range(...(rule.away ?? [15, 45])); // how far off they pass
    // across the view from one side to the other, over the trees but under the upper edge of the picture
    const off = rule.circles ? rnd.range(-0.4, 0.4) * d : side * (fresh ? rnd.range(-0.7, 1.3) * d : d * 0.95 + 6);
    const [sn, cs] = [Math.sin(view), Math.cos(view)];
    const [x, z] = [player.x + sn * d - cs * off, player.z + cs * d + sn * off];
    const yaw = rule.circles ? rnd() * TAU : view + side * (Math.PI / 2) + rnd.range(-0.12, 0.12);
    const y = Math.max(land.height(x, z), 0) + clamp(player.y + 1 + d * Math.tan(clamp(crowd.top, 0.12, 0.6) * rnd.range(0.5, 0.88)), 2.5, 32);
    Object.assign(band, { x, z, y, yaw, on: true, gone: 0, round: rnd() * TAU, wide: d * 0.32, v: rule.pace ?? 9.5 });
    list.forEach((m, i) => { m.wing = i % 2 ? 1 : -1; m.row = Math.ceil(i / 2); m.air = true; Object.assign(m, WAYS.fleet.place(band, m, i, crowd.time)); m.yaw = band.yaw; m.show = 1; }); // eslint-disable-line no-param-reassign
  },
  place(band, m, i, time) {
    const { rule, long } = band;
    if (rule.circles) { const a = band.round + m.p + time * (0.12 + 0.05 * m.k) * (i % 7 === 3 ? -1 : 1); const r = band.wide * (0.35 + 0.65 * Math.abs(m.a)); return { x: band.x + Math.sin(a) * r, z: band.z + Math.cos(a) * r, y: band.y + m.b * band.wide * 0.25 + Math.sin(time * 0.2 + m.p) * 2 }; }
    const [sn, cs] = [Math.sin(band.yaw), Math.cos(band.yaw)];
    const loose = 0.35 * Math.sin(time * 0.6 + m.p);
    const [gap, back] = rule.line ? [0.25 * m.a, i * 1.35] : [m.wing * m.row * 0.85 + (rule.loose ? m.a * 4 : 0), m.row * 1.05 + (rule.loose ? m.c * 6 : 0)];
    const w = Math.max(long, 0.7) * 1.35;
    const [a, c] = [gap * w + loose, -back * w];
    return { x: band.x + cs * a + sn * c, z: band.z - sn * a + cs * c, y: band.y + m.b * 0.5 * w + (rule.line ? Math.sin(time * 0.5 - i * 0.3) * 0.6 : 0) + (rule.loose ? m.b * 2.5 : 0) };
  },
  step(crowd, band, dt) {
    const { rule, list } = band;
    const { player, view, time } = crowd;
    if (!band.on) { band.wait -= dt; if (band.wait <= 0) WAYS.fleet.settle(crowd, band); return; }
    if (rule.circles) { band.x += Math.sin(band.yaw) * 1.1 * dt; band.z += Math.cos(band.yaw) * 1.1 * dt; } else {
      band.yaw += Math.sin(time * 0.11 + band.k) * 0.05 * dt;
      band.x += Math.sin(band.yaw) * band.v * dt;
      band.z += Math.cos(band.yaw) * band.v * dt;
    }
    // once out of the picture for a while, others come
    const off = Math.abs(around(view, Math.atan2(band.x - player.x, band.z - player.z)));
    const d = flat(band, player);
    band.gone = off > 0.85 || d > 150 ? band.gone + dt : 0;
    if (band.gone > 1.2) { band.on = false; band.wait = rule.every ? band.rnd.range(...rule.every) : 0; return; }
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      const at = WAYS.fleet.place(band, m, i, time);
      const [ox, oz] = [m.x, m.z];
      m.x = at.x; m.y = at.y; m.z = at.z;
      const yaw = rule.circles ? Math.atan2(m.x - ox, m.z - oz) : band.yaw;
      if (dt > 0) m.yaw = rule.circles ? turnTo(m.yaw, yaw, 3 * dt) : yaw;
      m.roll = rule.circles ? (i % 7 === 3 ? 0.35 : -0.35) : 0.05 * Math.sin(time + m.p); // eslint-disable-line no-nested-ternary
      // pelicans beat and glide one after the other, others keep beating
      const beat = !rule.circles && (!rule.glides || Math.sin(time * 0.9 - i * 0.5) > 0.1);
      m.clip = beat ? 'move' : 'idle';
    }
  },
};

/** Birds that feed on the ground or in the shallows, burst up when something comes too near, circle and land elsewhere. */
WAYS.flock = {
  make(crowd, band) { band.list.forEach((m) => { m.clip = 'idle'; }); if (!later(band)) WAYS.flock.settle(crowd, band, true); }, // eslint-disable-line no-param-reassign
  spot(crowd, band, x, z, from, to) {
    const { rnd, s, rule } = band;
    const [lo, hi] = rule.ground ?? s.like ?? s.zone;
    const { land } = crowd.life;
    return land.find(rnd, x, z, from, to, (h, px, pz) => h >= lo && h <= hi && crowd.life.belongs(s.id, px, pz) && land.coverAt(px, pz, 0) < (rule.tall ?? 0.75), 40);
  },
  settle(crowd, band, fresh) {
    const { rnd, list, rule } = band;
    const { player } = crowd;
    const [near, far] = rule.away ?? [14, 48];
    const at = crowd.open(rnd, near, far, (x, z, wide) => WAYS.flock.spot(crowd, band, x, z, 0, wide)) ?? WAYS.flock.spot(crowd, band, player.x, player.z, near, far * 1.2);
    band.on = Boolean(at);
    if (!at) { band.wait = 3; return; }
    Object.assign(band, { x: at.x, z: at.z, gone: 0, state: 'feed', t: rnd.range(20, 60) });
    list.forEach((m) => { WAYS.flock.home(crowd, band, m); if (fresh || !m.air) { m.x = m.hx; m.z = m.hz; m.y = m.hh; m.h = m.hh; m.air = false; m.clip = 'idle'; } });
  },
  home(crowd, band, m) {
    const wide = (band.rule.apart ?? 1.5) * Math.sqrt(band.n);
    const at = WAYS.flock.spot(crowd, band, band.x, band.z, 0, wide) ?? { x: band.x + m.a * 2, z: band.z + m.c * 2 };
    m.hx = at.x; m.hz = at.z; m.hh = crowd.life.land.height(at.x, at.z);
  },
  step(crowd, band, dt) {
    const { rnd, rule, s, list, near } = band;
    const { life, player } = crowd;
    const { land } = life;
    if (!band.on) { band.wait -= dt; if (band.wait <= 0) WAYS.flock.settle(crowd, band, true); return; }
    const away = flat(band, player);
    if (away > (rule.away?.[1] ?? 48) * 2.2) { WAYS.flock.settle(crowd, band, true); return; }
    band.t -= dt;
    const scare = band.state === 'feed' && (near.length > 0 || band.t <= 0);
    if (scare) {
      // up they go, the nearest first
      const from = near[0];
      Object.assign(band, { state: 'up', t: rnd.range(6, 11), cy: rnd.range(7, 13), round: rnd() * TAU, spin: rnd() < 0.5 ? 1 : -1 });
      const a = from ? Math.atan2(band.x - from.x, band.z - from.z) : rnd() * TAU;
      band.fx = band.x + Math.sin(a) * 18; band.fz = band.z + Math.cos(a) * 18;
      list.forEach((m) => { m.wait = (from ? Math.hypot(m.x - from.x, m.z - from.z) * 0.05 : 0) + rnd() * (from ? 0.35 : 2.5); });
      if (from) life.on('burst', { x: band.x, y: 1, z: band.z, s, n: list.length, size: 1 }, from);
    } else if (band.state === 'up' && band.t <= 0 && rule.every && rnd() < 0.6) { // on to another marsh
      const a = Math.atan2(band.fx - player.x, band.fz - player.z);
      Object.assign(band, { state: 'off', fx: player.x + Math.sin(a) * 400, fz: player.z + Math.cos(a) * 400, cy: 16 });
    } else if (band.state === 'off' && list.every((m) => m.out > 0 || flat(m, player) > 90)) {
      Object.assign(band, { on: false, wait: rnd.range(...rule.every) });
      return;
    } else if (band.state === 'up' && band.t <= 0) {
      const [n, f] = rule.away ?? [14, 48];
      const at = crowd.open(rnd, n, f, (x, z, wide) => WAYS.flock.spot(crowd, band, x, z, 0, wide)) ?? WAYS.flock.spot(crowd, band, band.x, band.z, 10, f);
      if (at) { Object.assign(band, { x: at.x, z: at.z, state: 'feed', t: rnd.range(25, 70) }); list.forEach((m) => { WAYS.flock.home(crowd, band, m); m.wait = rnd() * 2.2; }); } else band.t = 3;
    }
    if (band.state === 'up') { band.round += band.spin * dt * 0.55; band.fx = damp(band.fx, band.x + Math.sin(band.round) * 14, 0.5, dt); band.fz = damp(band.fz, band.z + Math.cos(band.round) * 14, 0.5, dt); }
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      if (m.out > 0) m.out -= dt; else {
        m.show = Math.min(1, m.show + dt);
        m.wait = Math.max(0, (m.wait ?? 0) - dt);
        const up = band.state !== 'feed';
        if (up && !m.air && m.wait <= 0) { m.air = true; m.vy = 2.8; m.vx = Math.sin(m.yaw) * 1.5; m.vz = Math.cos(m.yaw) * 1.5; }
        if (m.air) {
          // round a common middle that moves, or down to its own place
          const down = !up && m.wait <= 0;
          const [tx, ty, tz] = down ? [m.hx, m.hh, m.hz] : [band.fx + m.a * 5, band.cy + m.b * 2.5 + Math.max(0, m.hh), band.fz + m.c * 5];
          const [dx, dy, dz] = [tx - m.x, ty - m.y, tz - m.z];
          const d = Math.hypot(dx, dz);
          const v = down ? clamp(d * 0.75, 1.4, 8.5) : 8.5;
          const k = Math.min(1, dt * (down && d < 8 ? 2.6 : 1.5));
          m.vx += ((dx / Math.max(d, 0.5)) * v - m.vx) * k;
          m.vz += ((dz / Math.max(d, 0.5)) * v - m.vz) * k;
          m.vy = damp(m.vy, down ? clamp((ty + d * 0.28 - m.y) * 1.1, -3.4, 2) : clamp(dy * 0.8, -2, 3), 2.4, dt);
          m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
          const before = m.yaw;
          m.yaw = turnTo(m.yaw, Math.atan2(m.vx, m.vz), 4 * dt);
          m.roll = damp(m.roll, clamp(-around(before, m.yaw) / Math.max(dt, 0.001) * 0.4, -0.7, 0.7), 4, dt);
          m.pitch = damp(m.pitch, clamp(-m.vy * 0.1, -0.4, 0.3) - (down && d < 5 ? 0.35 : 0), 4, dt);
          m.clip = 'move';
          if (down && d < 0.6 && m.y < m.hh + 0.7) { Object.assign(m, { air: false, x: m.x, y: m.hh, z: m.z, h: m.hh, vx: 0, vy: 0, vz: 0, pitch: 0, roll: 0, t: rnd.range(0.5, 3), clip: 'idle' }); }
          else if (m.y < m.hh + 0.05) m.y = Math.max(m.y, land.height(m.x, m.z), 0);
        } else {
          m.t -= dt;
          if (m.t <= 0) { // a few steps, a peck, a look round
            const r = rnd();
            const idle = life.climate?.mood(s).much ?? 0; // climate.js: they stand still in the heat
            m.t = rnd.range(1.5, 5) * (1 + 2 * idle);
            if (r < 0.5 * (1 - idle)) { m.clip = 'move'; const a = rnd() * TAU; const w = rule.apart ?? 1.5; m.gx = m.hx + Math.cos(a) * w; m.gz = m.hz + Math.sin(a) * w; } else m.clip = r < 0.85 ? 'eat' : 'idle';
          }
          if (m.clip === 'move') {
            const [dx, dz] = [m.gx - m.x, m.gz - m.z];
            const d = Math.hypot(dx, dz);
            m.yaw = turnTo(m.yaw, Math.atan2(dx, dz), 3 * dt);
            const [nx, nz] = [m.x + Math.sin(m.yaw) * s.walk * dt, m.z + Math.cos(m.yaw) * s.walk * dt];
            const h = land.height(nx, nz);
            if (d < 0.15 || h < s.zone[0] || h > s.zone[1]) { m.clip = 'idle'; m.t = rnd.range(0.5, 3); } else { m.x = nx; m.z = nz; m.h = h; }
          }
          m.y = damp(m.y, m.h, 12, dt);
          m.roll = 0; m.pitch = 0;
        }
        // their voices, now and then
        if (rnd() < dt * 0.004) life.on('call', { s, x: m.x, y: m.y, z: m.z, size: m.size });
      }
    }
  },
};

/** Birds in the leaves: each sits on the tip of a plant (trees: true: on the crown of a tree) for a while and then flies to the next. */
WAYS.sitters = {
  make(crowd, band) { band.list.forEach((m) => { m.t = band.rnd() * 5; m.at = null; }); },
  step(crowd, band, dt) {
    const { rnd, rule, list, near } = band;
    const { player } = crowd;
    const tips = rule.trees ? crowd.crowns() : crowd.tips(rule.tall ?? 0.9);
    const [from, far] = rule.away ?? [4, 30];
    const still = crowd.life.climate?.mood(band.s).still ?? 1; // climate.js: longer in the heat
    const stay = (rule.stay ?? [3, 14]).map((t) => t * still);
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      if (m.out > 0) { m.out -= dt; if (m.out <= 0) m.at = null; } else {
        if (m.at && flat(m, player) > far * 1.5 && !m.air) m.at = null;
        if (!m.at) { // arrives from outside the picture
          const to = crowd.choose(tips, rnd, from, far, null, list);
          if (to) { const a = rnd() * TAU; Object.assign(m, { at: to, air: false, x: to.x, y: to.y, z: to.z, yaw: a, t: rnd.range(...stay), show: 1, clip: 'idle' }); } else m.show = 0;
        } else {
          m.t -= dt;
          const f = near.find((q) => Math.hypot(q.x - m.x, q.y - m.y, q.z - m.z) < q.r * 0.6);
          if (!m.air && (m.t <= 0 || f)) {
            const to = crowd.choose(tips, rnd, f ? 9 : from * 0.5, far, null, list);
            if (to && Math.hypot(to.x - m.x, to.z - m.z) > 1) { m.air = true; m.at = to; m.v = 1.5; m.vy = 1.6; } else m.t = 2;
          }
          if (m.air) {
            const [dx, dy, dz] = [m.at.x - m.x, m.at.y - m.y, m.at.z - m.z];
            const d = Math.hypot(dx, dz);
            m.yaw = turnTo(m.yaw, Math.atan2(dx, dz), 6 * dt);
            m.v = damp(m.v, clamp(d * 1.6, 0.8, 7.5), 3, dt);
            m.vy = damp(m.vy, clamp((dy + Math.min(d * 0.12, 1.2)) * 2.2, -4, 3.5), 5, dt);
            m.x += Math.sin(m.yaw) * m.v * dt; m.z += Math.cos(m.yaw) * m.v * dt; m.y += m.vy * dt;
            m.pitch = damp(m.pitch, clamp(-m.vy * 0.12, -0.4, 0.4), 5, dt);
            m.clip = 'move';
            if (d < 0.25 && Math.abs(dy) < 0.4) Object.assign(m, { air: false, x: m.at.x, y: m.at.y, z: m.at.z, clip: 'idle', t: rnd.range(...stay), pitch: 0 });
          }
          if (!m.air && rnd() < dt * 0.02) crowd.life.on('call', { s: band.s, x: m.x, y: m.y, z: m.z, size: m.size });
        }
      }
    }
  },
};

// ---- insects ----
/** Insects of the air, always some of them near: from flower to flower, over the water, or drifting. */
WAYS.bugs = {
  make(crowd, band) { band.list.forEach((m) => { m.at = null; m.show = 0; }); },
  /** Somewhere to go: a flower or leaf tip, a spot over the water, or simply the air over the grass. */
  goal(crowd, band, from, near, far) {
    const { rnd, rule } = band;
    const { life, player } = crowd;
    const list = rule.over === 'flowers' ? crowd.blooms() : rule.over === 'water' ? null : crowd.tips(0.2); // eslint-disable-line no-nested-ternary
    const tip = list?.length && rnd() < 0.75 ? crowd.choose(list, rnd, near, far, from) : null;
    if (tip) return { x: tip.x, y: tip.y, z: tip.z, sit: true };
    const a = (from ? rnd() * TAU : crowd.view + rnd.range(-0.75, 0.75));
    const d = rnd.range(near, far);
    const c = from ?? player;
    const [x, z] = [c.x + Math.sin(a) * d, c.z + Math.cos(a) * d];
    const h = life.land.height(x, z);
    if (rule.over === 'water' ? h > 0.05 && rnd() < 0.8 : !rule.darts && h < -0.5 && !life.leafAt(x, z)) return null; // over open water there are only dragonflies
    return { x, z, y: Math.max(h, 0) + life.leafAt(x, z) + rnd.range(...(rule.high ?? [0.15, 1.1])), sit: false };
  },
  /** Between the eye and the animal, where even a small insect is easy to see. */
  close(crowd, band) {
    const { rnd, rule } = band;
    const { life, player, view } = crowd;
    const { back, up, look } = player.hero;
    const d = rnd.range(Math.max(0.3, back * 0.25), Math.max(0.5, back * 1.1));
    const side = rnd.range(-0.65, 0.65) * d;
    const [x, z] = [player.x - Math.sin(view) * (back - d) + Math.cos(view) * side, player.z - Math.cos(view) * (back - d) - Math.sin(view) * side];
    const h = life.land.height(x, z);
    if (!rule.darts && h < -0.5 && !life.leafAt(x, z)) return null;
    return { x, z, y: Math.max(Math.max(h, 0) + 0.06, player.y + lerp(up, look, Math.min(1, d / back)) + rnd.range(-0.32, 0.28) * d), sit: false };
  },
  step(crowd, band, dt) {
    const { rnd, rule, s, list } = band;
    const { player, time, reach, view } = crowd;
    const { back } = player.hero ?? { back: 2 };
    const [fx, fz] = [Math.sin(view), Math.cos(view)];
    const day = !s.day || awake(s.day, crowd.life.hour);
    const { still = 1 } = crowd.life.climate?.mood(s) ?? {}; // climate.js: too cold to fly for most of them
    const many = (list.length * clamp(reach / 11, 0.45, 1)) / still; // round a small animal the same few fill the picture
    const high = player.y - Math.max(player.h ?? 0, 0) > 14; // up there are none
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      const on = day && !high && !(player.rain > 0.5) && i < many;
      m.show = clamp(m.show + (on && m.at && m.out <= 0 ? dt : -dt) * 1.6);
      m.out = Math.max(0, m.out - dt);
      const close = i % 3 === 0 && player.hero && !player.air;
      const gone = close ? (m.x - player.x) * fx + (m.z - player.z) * fz < 0.1 - back || flat(m, player) > back * 1.5 + 1 : flat(m, player) > reach * 1.35; // behind the eye, or left behind
      if (on && m.out <= 0 && (!m.at || gone)) {
        const g = m.show > 0.05 && !close ? null : (close && WAYS.bugs.close(crowd, band)) || WAYS.bugs.goal(crowd, band, null, m.at ? reach * 0.3 : 0.6, reach);
        if (g && close) m.show = 0;
        if (g) Object.assign(m, { at: g, x: g.x + rnd.range(-0.3, 0.3), y: g.y + 0.2, z: g.z + rnd.range(-0.3, 0.3), t: rnd.range(1, 5), sits: 0, v: 0 }); else if (m.at) m.show = Math.max(0, m.show - dt * 3); // leaves
      }
      if (m.at) {
        const dx0 = m.x - player.x; const dz0 = m.z - player.z;
        const by = Math.hypot(dx0, dz0, m.y - player.y);
        if (m.sits > 0) {
          m.sits -= dt;
          m.clip = 'idle';
          if (by < 0.35 + (player.reachable ?? 0.2) && player.v > 0.1) m.sits = 0; // up before it is trodden on
          if (m.sits <= 0) { m.t = 0; m.vy = 0.6; }
        } else {
          m.t -= dt;
          if (m.t <= 0) { const g = (close && WAYS.bugs.close(crowd, band)) || WAYS.bugs.goal(crowd, band, m, 0.3, rule.roam ?? 2.6); if (g) m.at = g; m.t = rnd.range(...(rule.stay ?? [1.5, 4.5])); }
          const [dx, dy, dz] = [m.at.x - m.x, m.at.y - m.y, m.at.z - m.z];
          const d = Math.hypot(dx, dz);
          const w = time * 3 * m.k + m.p;
          const flutter = rule.flutters ?? 0;
          m.yaw = turnTo(m.yaw, Math.atan2(dx, dz) + flutter * Math.sin(w * 1.3), (rule.darts ? 9 : 5) * dt);
          m.v = damp(m.v ?? 0, clamp(d * (rule.darts ? 4 : 1.6), rule.drifts ? 0.05 : 0.12, s.walk * m.k), rule.darts ? 6 : 3, dt);
          m.x += Math.sin(m.yaw) * m.v * dt;
          m.z += Math.cos(m.yaw) * m.v * dt;
          const floor = Math.max(m.h, 0) + 0.04;
          m.y = Math.max(floor, damp(m.y, m.at.y + (d > 0.3 || !m.at.sit ? 0.1 + flutter * 0.16 * Math.sin(w * 2.1) + (rule.drifts ? 0.08 * Math.sin(w * 0.7) : 0) : 0), 2.6, dt));
          if ((i + crowd.frame) % 9 === 0) m.h = crowd.life.land.height(m.x, m.z);
          m.pitch = rule.hangs ?? 0;
          m.roll = 0.3 * flutter * Math.sin(w * 1.7);
          m.clip = 'move';
          if (m.at.sit && d < 0.05 && Math.abs(m.y - m.at.y) < 0.07) { m.sits = rnd.range(...(rule.sits ?? [1.5, 6])) * still; m.y = m.at.y; m.roll = 0; m.pitch = 0; }
        }
        // love bugs fly in pairs, tail to tail
        if (rule.pairs && i % 2) { const o = list[i - 1]; const l = band.long * m.size * 0.92; Object.assign(m, { x: o.x - Math.sin(o.yaw) * l, y: o.y - 0.12 * l, z: o.z - Math.cos(o.yaw) * l, yaw: o.yaw + Math.PI, at: o.at, sits: o.sits, clip: o.clip, show: o.show }); }
      }
    }
  },
};

/** Water striders and whirligig beetles: they live on the skin of still water. */
WAYS.skaters = {
  make(crowd, band) { band.list.forEach((m) => { m.at = null; m.show = 0; }); },
  step(crowd, band, dt) {
    const { rnd, rule, s, list } = band;
    const { life: { land }, player, reach } = crowd;
    const far = Math.min(reach, 7);
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      m.out = Math.max(0, m.out - dt);
      if (!m.at || flat(m, player) > far * 1.5) {
        m.show = 0;
        m.wait = (m.wait ?? 0) - dt;
        if (m.wait <= 0 && m.out <= 0) {
          m.wait = 0.6 + rnd();
          const mate = rule.group && i % rule.group ? list[i - (i % rule.group)] : null; // whirligigs keep together
          const a = crowd.view + rnd.range(-0.9, 0.9);
          const d = rnd.range(0.5, far);
          const from = mate?.at ? { x: mate.x, z: mate.z } : { x: player.x + Math.sin(a) * d, z: player.z + Math.cos(a) * d };
          const at = land.find(rnd, from.x, from.z, 0, mate?.at ? 0.35 : 1, (h) => h < -0.06 && h > -2.5, 4);
          if (at) Object.assign(m, { at, x: at.x, z: at.z, y: 0.002, v: 0, t: rnd() * 2, show: 0.01 });
        }
      } else {
        m.show = Math.min(1, m.show + dt * 2);
        m.t -= dt;
        const by = Math.hypot(m.x - player.x, m.z - player.z);
        const scared = by < (player.reachable ?? 0.3) + 0.6 && player.v > 0.15;
        if (m.t <= 0 || (scared && m.v < 0.3)) { // one stroke
          m.t = rule.whirls ? rnd.range(0.1, 0.5) : rnd.range(0.5, 2.6);
          m.v = (scared ? 1.6 : 1) * s.run * rnd.range(0.5, 1);
          m.turn = rule.whirls ? rnd.range(-7, 7) : rnd.range(-0.9, 0.9);
          if (scared) m.yaw = Math.atan2(m.x - player.x, m.z - player.z);
          m.phase = 0;
        }
        m.v = damp(m.v, rule.whirls ? 0.12 : 0, rule.whirls ? 2 : 3.2, dt);
        m.yaw += (m.turn ?? 0) * dt;
        const [x, z] = [m.x + Math.sin(m.yaw) * m.v * dt, m.z + Math.cos(m.yaw) * m.v * dt];
        if (land.height(x, z) < -0.04) { m.x = x; m.z = z; } else m.yaw += 2;
        m.phase = Math.min(0.999, m.phase + dt / band.beat);
        if (rule.whirls) m.phase = (m.phase + dt) % 1;
      }
    }
  },
};

/** Grasshoppers in the grass, which shoot up in front of whoever walks through it. */
WAYS.hoppers = {
  make(crowd, band) { band.list.forEach((m) => { m.at = null; m.show = 0; m.wait = band.rnd(); }); },
  step(crowd, band, dt) {
    const { rnd, s, list } = band;
    const { life, player, reach } = crowd;
    const { land } = life;
    const day = awake(s.day, life.hour);
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      m.out = Math.max(0, m.out - dt);
      if (!m.at || flat(m, player) > reach * 1.4) {
        m.show = 0;
        m.wait -= dt;
        if (m.wait <= 0 && m.out <= 0 && day) {
          m.wait = 0.6 + rnd();
          const a = crowd.view + rnd.range(-0.9, 0.9);
          const d = rnd.range(0.8, reach);
          const at = land.find(rnd, player.x + Math.sin(a) * d, player.z + Math.cos(a) * d, 0, 2, (h) => h > 0.08, 4);
          if (at) Object.assign(m, { at, x: at.x, z: at.z, h: at.h, y: at.h + life.leafAt(at.x, at.z) * rnd.range(0.3, 0.9), t: rnd.range(2, 12), show: 1, air: false, clip: 'idle' });
        }
      } else if (m.air) {
        m.vy -= 6 * dt;
        m.x += Math.sin(m.yaw) * m.v * dt; m.z += Math.cos(m.yaw) * m.v * dt; m.y += m.vy * dt;
        m.h = land.height(m.x, m.z);
        m.pitch = clamp(-m.vy * 0.25, -0.7, 0.5);
        const floor = Math.max(m.h, 0) + life.leafAt(m.x, m.z) * m.rest;
        if (m.y <= floor && m.vy < 0) Object.assign(m, { air: false, y: floor, pitch: 0, clip: 'idle', t: rnd.range(3, 14) });
      } else {
        m.t -= dt;
        const by = Math.hypot(m.x - player.x, m.z - player.z);
        const scared = by < 0.5 + (player.reachable ?? 0.3) * 1.4 && player.v > 0.1 && !player.air;
        if (scared || m.t <= 0) Object.assign(m, { air: true, clip: 'move', rest: rnd.range(0.3, 0.9), v: rnd.range(1, scared ? 3.2 : 1.8), vy: rnd.range(1.5, scared ? 3 : 2), yaw: scared ? Math.atan2(m.x - player.x, m.z - player.z) + rnd.range(-0.6, 0.6) : rnd() * TAU });
      }
    }
  },
};

/** Fiddler crabs on the mud: hundreds, each by its own hole, and gone in a blink. */
WAYS.crabs = {
  make(crowd, band) { band.list.forEach((m) => { m.at = null; m.show = 0; m.wait = band.rnd() * 1.5; }); },
  step(crowd, band, dt) {
    const { rnd, rule, s, list, near } = band;
    const { life: { land, colony }, player } = crowd;
    if (colony) { colony.step(crowd, band, dt); return; } // for a fiddler crab they are neighbors, see heroes/crab_colony.js
    const { far } = band;
    const [lo, hi] = rule.ground ?? s.like;
    const fits = (h) => h >= lo && h <= hi;
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      m.out = Math.max(0, m.out - dt);
      if (!m.at || flat(m.at, player) > far * 1.4) {
        m.show = 0;
        m.wait -= dt;
        if (m.wait <= 0 && m.out <= 0) {
          m.wait = 0.8 + rnd();
          const a = crowd.view + rnd.range(-0.9, 0.9);
          const d = rnd.range(1.2, far);
          const at = land.find(rnd, player.x + Math.sin(a) * d, player.z + Math.cos(a) * d, 0, 2.5, fits, 5);
          if (at) Object.assign(m, { at, x: at.x, z: at.z, y: at.h, h: at.h, t: rnd() * 3, show: 0.01, hid: 0 });
        }
      } else {
        let scare = near.some((q) => Math.hypot(q.x - m.x, q.z - m.z) < q.r * 0.7);
        if (!scare && player.v > 0.05 && !player.air) scare = Math.hypot(player.x - m.x, player.z - m.z) < 0.7 + (player.reachable ?? 0.3) * 1.6;
        if (scare) m.hid = rnd.range(3, 9);
        const home = m.hid > 0;
        if (home) m.hid -= dt;
        m.t -= dt;
        if (m.t <= 0 && !home) { m.t = rnd.range(1, 5); const a = rnd() * TAU; const d = rnd() * 0.45; m.gx = m.at.x + Math.cos(a) * d; m.gz = m.at.z + Math.sin(a) * d; m.clip = rnd() < 0.45 ? 'move' : 'eat'; }
        const [gx, gz] = home ? [m.at.x, m.at.z] : [m.gx ?? m.x, m.gz ?? m.z];
        const [dx, dz] = [gx - m.x, gz - m.z];
        const d = Math.hypot(dx, dz);
        const v = home ? s.run : s.walk;
        if (d > 0.03 && (home || m.clip === 'move')) {
          m.x += (dx / d) * Math.min(d, v * dt); m.z += (dz / d) * Math.min(d, v * dt);
          m.yaw = turnTo(m.yaw, Math.atan2(dx, dz) + 1.57, 9 * dt); // sideways, as crabs do
          m.clip = 'move';
        } else if (m.clip === 'move') m.clip = 'eat';
        m.y = m.at.h - (home && d < 0.06 ? 0.05 : 0);
        m.show = clamp(m.show + (home && d < 0.06 ? -9 : 3) * dt, 0.0, 1);
        m.quick = home;
      }
    }
  },
};

export default class Crowd {
  /** share: how many of the full number this machine draws. */
  constructor(life, place, seed, share = 1) {
    Object.assign(this, { life, place, time: 0, frame: 0, view: 0, top: 0.26, reach: 8, bands: [], known: {}, clock: 0 });
    this.rnd = random(seed * 13 + place.seed + 3); // its own, so that the other animals do the same with or without the many
    this.rules = (place.crowd ?? []).filter((r) => SPECIES[r.id]);
    this.share = share;
  }

  /** Sets everyone out round the player. */
  begin(player, view = player.yaw) {
    Object.assign(this, { player, view });
    this.bands = [];
    this.rules.forEach((rule) => {
      const s = SPECIES[rule.id];
      const id = rule.way === 'fleet' ? s.wings ?? s.id : s.id;
      const { head } = this.life.herd.kinds[id] ?? {};
      if (!head) return;
      for (let i = 0; i < (rule.of ?? 1); i += 1) {
        const rnd = random(this.rnd() * 1e6);
        const n = Math.max(1, Math.round(rule.n * this.share));
        const long = Math.max(...head.size);
        const clear = this.place.water.clear ?? 3;
        const band = {
          rule, s, rnd, n, long, id, wings: s.wings ?? s.id, k: rnd() * TAU, on: true, wait: 0, near: [],
          tall: head.high - head.low, far: rule.far ?? (rule.way === 'crabs' ? 12 : clamp(clear * 1.25, 5, 26)), swell: this.place.water.waves > 0,
          beat: (head.clips.move ?? head.clips.idle).seconds,
          list: Array.from({ length: n }, () => member(rnd, s)),
        };
        this.bands.push(band);
        WAYS[rule.way].make(this, band);
      }
    });
  }

  /** The tips of plants round the player, looked up again only when it has moved. */
  look(name, make, far) {
    const { player } = this;
    let k = this.known[name];
    if (!k || (this.time > k.t && Math.hypot(player.x - k.x, player.z - k.z) > far * 0.12)) { k = { list: make(player.x, player.z, far), x: player.x, z: player.z, t: this.time + 1 }; this.known[name] = k; }
    return k.list;
  }

  tips(tall) { return this.look(`tips${tall}`, (x, z, far) => this.life.tops(x, z, far, (k) => k.tip[1] > tall && !k.tall && !k.float).slice(0, 400), tall > 0.5 ? 30 : this.reach + 2); }

  blooms() { return this.look('blooms', (x, z, far) => this.life.tops(x, z, far, (k) => FLOWERS.includes(k.id)).slice(0, 300), this.reach + 2); }

  /** The crowns of trees that stand free in the picture. */
  crowns() { return this.look('crowns', (x, z, far) => this.life.tops(x, z, far, (k) => k.tall).filter((t) => t.d > 6 && !this.hides(t.x, t.z, t.y - 2)).slice(0, 160), 70); }

  /** Does something stand between the eye and a spot: trees that the survey found, or tall grass? high: how far up it lies. */
  hides(x, z, high = 0) { return this.cover(x, z, high) > 1.6; }

  cover(x, z, high) {
    const { player, life: { land } } = this;
    let k = 0;
    for (let i = 1; i < 8; i += 1) { const [px, pz] = [player.x + ((x - player.x) * i) / 8, player.z + ((z - player.z) * i) / 8]; if (land.vegAt(px, pz) > 2 + (high * i) / 8) k += 1; else if (high < 1) k += land.coverAt(px, pz, 0) * 0.4; }
    return k;
  }

  /** A spot in the picture that nothing hides, the best of a few. */
  open(rnd, near, far, find) {
    let best = null;
    let least = 1e9;
    for (let i = 0; i < 6; i += 1) {
      const a = this.view + rnd.range(-0.62, 0.62);
      const d = near + (far - near) * rnd() ** 1.4;
      const at = find(this.player.x + Math.sin(a) * d, this.player.z + Math.cos(a) * d, 6);
      const k = at ? this.cover(at.x, at.z, 0) + rnd() * 0.5 + d / far : 1e9;
      if (k < least) { least = k; best = at; }
    }
    return best;
  }

  /** One of these spots, rather one that the eye looks at. */
  choose(list, rnd, near, far, start = null, taken = null) {
    const from = start ?? this.player;
    let best = null;
    let most = 0;
    for (let i = 0; i < 7 && list.length; i += 1) {
      const p = list[Math.floor(rnd() * list.length)];
      if (taken?.some((m) => m.at === p)) continue; // eslint-disable-line no-continue
      const [dx, dz] = [p.x - from.x, p.z - from.z];
      const d = Math.hypot(dx, dz);
      if (d >= near && d <= far) { const k = (!start ? 1.2 + Math.cos(around(this.view, Math.atan2(dx, dz))) : 1) * (0.5 + rnd()); if (k > most) { most = k; best = p; } }
    }
    return best;
  }

  /** Who frightens this group now: whoever eats them, and anything big that comes close. */
  threats(band) {
    const { life, player } = this;
    const { s } = band;
    const out = [];
    const fears = life.fears[s.id];
    const wide = band.rule.way === 'flock' ? 0 : (band.wide?.[2] ?? 6);
    const flock = band.rule.way === 'flock';
    const mid = band.rule.way === 'school' || flock ? band : player; // insects and crabs are all round the player
    const add = (c, hunts, r) => { if (Math.hypot(c.x - mid.x, c.z - mid.z) < wide + r + (flock ? 4 : 0)) out.push({ x: c.x, y: c.y, z: c.z, r, hunts }); };
    const big = (player.reachable ?? 0.3);
    if (player.alive !== false) { const hunts = Boolean(fears?.has(player.id)); add(player, hunts, flock ? (hunts ? 5 + 7 * player.seen : (2 + big * 3 + player.v) * (band.rule.shy ?? 1)) : big + (hunts ? 1.5 + 1.2 * player.seen : 0.5) + band.long * 2); } // eslint-disable-line no-nested-ternary
    for (let i = 0; i < life.all.length && out.length < 5; i += 1) {
      const c = life.all[i];
      if (c.s.eats.size && fears?.has(c.s.id) && c.state !== 'sleep') { const goes = c.state === 'hunt' || c.state === 'dive' || c.state === 'strike'; add(c, goes, flock ? (goes ? 9 : 2.5) : 0.6 + c.size * 0.5 + (goes ? 1.4 : 0.3)); } // eslint-disable-line no-nested-ternary
    }
    if (life.alarm && life.alarm.r > 20 && flock) out.push({ ...life.alarm, y: 0, hunts: true });
    return out;
  }

  update(dt, time, player) {
    if (!this.bands.length) return;
    Object.assign(this, { player, time });
    this.frame += 1;
    this.view = player.look ?? player.yaw;
    this.reach = clamp((player.hero?.back ?? 2) * 2.4 + 3.2, 4.2, 15);
    for (let i = 0; i < this.bands.length; i += 1) {
      const b = this.bands[i];
      if ((this.frame + i) % 3 === 0 && b.rule.way !== 'fleet') b.near = this.threats(b);
      WAYS[b.rule.way].step(this, b, dt);
    }
    this.clock -= dt;
    if (this.clock <= 0 && player.alive && player.s) { this.clock = 0.12; this.offer(player); }
  }

  /** The one of the many that is nearest to a mouth, if it is one that this mouth takes. fits(band, member): what else it has to be. */
  near(at, far, eats, fits = null) {
    let [best, group] = [null, null];
    let d = far;
    this.bands.forEach((b) => {
      if (!b.on || !eats.has(b.s.id) || (b.rule.way === 'fleet')) return;
      b.list.forEach((m) => { if (m.out > 0 || m.show < 0.6 || m.air || (this.life.tide && b.rule.way === 'school' && m.h > -0.06)) return; const e = Math.hypot(m.x - at.x, m.z - at.z, (m.y - at.y) * 0.8); if (e < d && (!fits || fits(b, m))) { d = e; best = m; group = b; } });
    });
    return best && { m: best, band: group };
  }

  /** One of the many becomes an animal of its own, which can be marked, chased and eaten. */
  free({ m, band }) {
    const { life } = this;
    const c = life.add(band.s, m.x, m.z, { size: m.size, yaw: m.yaw, tone: m.tone });
    c.y = m.y;
    c.many = m; // its place among the many
    c.food = 1;
    m.out = AGAIN * band.rnd.range(0.6, 1.4);
    return c;
  }

  /** Those that nobody hunted after all go back to the others. */
  keep(player) {
    const { all } = this.life;
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const c = all[i];
      if (c.many && !c.own && c.state !== 'flee' && !this.life.all.some((h) => h.prey === c) && Math.hypot(c.x - player.x, c.z - player.z) > (c.s.kind === 'fish' ? 14 : 30)) { all.splice(i, 1); c.many.out = 0.01; }
    }
  }

  /** What the player could reach next is real before it bites. */
  offer(player) {
    if (player.air || player.perch) return;
    const { hero, s } = player;
    const far = (hero.reach + (hero.lunge ?? 0)) * 1.9 + 0.3;
    const real = this.life.all.reduce((n, c) => n + (c.many && Math.hypot(c.x - player.x, c.z - player.z) < far * 1.6 ? 1 : 0), 0);
    if (real >= 3) return;
    const one = this.near(player, far, s.eats);
    if (one && player.can?.({ alive: true, s: one.band.s, size: one.m.size })) this.free(one);
  }

  /** Calls fn(member, id of its body, its length in metres) for everyone who is there. */
  each(fn) {
    this.bands.forEach((b) => {
      if (!b.on) return;
      for (let i = 0; i < b.list.length; i += 1) { const m = b.list[i]; if (m.out <= 0 && m.show > 0.05) { const id = m.air ? b.wings : b.id; fn(m, id, b.long * m.size); } }
    });
  }

  /** How high above the horizon the picture ends. */
  edge({ planes }) { const n = planes[3].normal; this.top = Math.atan2(Math.sin(this.view) * n.x + Math.cos(this.view) * n.z, -n.y); }

  /** All bodies a place needs for its many, with how many of each at most. */
  static bodies(place, share = 1) {
    const out = {};
    (place.crowd ?? []).forEach(({ id, way, n, of = 1 }) => {
      const s = SPECIES[id];
      if (!s) return;
      const many = Math.max(1, Math.round(n * share)) * of;
      (way === 'fleet' ? [s.wings ?? id] : [id, s.wings].filter(Boolean)).forEach((k) => { out[k] = (out[k] ?? 0) + many; });
    });
    return out;
  }

  draw(herd, eye, frustum, under, focus, shade) {
    const { planes } = frustum;
    this.edge(frustum);
    const clear = this.place.water.clear ?? 3;
    this.bands.forEach((b) => {
      if (!b.on || (under && ['bugs', 'crabs', 'flock', 'sitters'].includes(b.rule.way))) return;
      const wet = b.rule.way === 'school';
      const [body, wings] = [herd.kinds[b.id], herd.kinds[b.wings]];
      const most = wet ? clear * (under ? 1.35 : 0.8) : 1e9; // the water swallows what is further off
      if (!body) return;
      const long = b.long;
      const mid = wet ? (body.head.high + body.head.low) / 2 : 0;
      for (let i = 0; i < b.list.length; i += 1) {
        const m = b.list[i];
        if (m.out <= 0 && m.show > 0.05) {
          const [dx, dy, dz] = [m.x - eye.x, m.y - eye.y, m.z - eye.z];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const l = long * m.size;
          const look = (l / d) * herd.zoom;
          if (d < most && look > 0.0028) {
            let seen = true;
            for (let q = 0; q < 5 && seen; q += 1) { const { normal: n, constant } = planes[q]; if (n.x * m.x + n.y * m.y + n.z * m.z + constant < -l) seen = false; }
            const cast = !wet && l > (this.life.colony ? 0.02 : 0.05) && look > 0.02 && Math.hypot(m.x - focus.x, m.z - focus.z) < shade;
            if (seen || cast) herd.crowd(m.air && wings ? wings : body, m, look, mid * m.size, seen, cast);
          }
        }
      }
    });
  }
}
