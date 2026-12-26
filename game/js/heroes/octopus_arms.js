// The body of the octopus you play. Its eight arms are soft chains that hang in the water, grip the ground, feel their way and trail behind. No clip is played, so no movement ever comes twice.
import { around, clamp, damp, lerp, random, smooth } from '../util.js';

const ARMS = 8;
const TIP = 8; // points of an arm: 0 at the body, 6 where its suckers hold the ground, 8 the tip
const GRIP = 6;
const STEP = 1 / 60;
const { sin, cos, hypot, exp } = Math;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** What is left of u when the part along t is taken away: a side that stands square to t. */
const square = (u, t) => { const k = dot(u, t); return unit([u[0] - t[0] * k, u[1] - t[1] * k, u[2] - t[2] * k]); };

export default class Arms {
  /** joints: where the bones of the model rest. floor(x, z): the height of whatever lies there, corals too. ground(x, z): without the corals. */
  constructor(joints, size, floor, ground) {
    Object.assign(this, { size, floor, ground, time: 0, rnd: random(77), mode: 'crawl', rise: 0, squeeze: 0, flat: 0, fold: 0, scent: null, ring: null });
    this.joints = joints;
    this.arms = Array.from({ length: ARMS }, (_, n) => {
      const at = Array.from({ length: 8 }, (__, j) => joints[4 + n * 8 + j]);
      at.push(at[7].map((v, k) => v + (v - at[6][k]) * 0.85));
      const long = at.slice(1).map((p, j) => hypot(...p.map((v, k) => v - at[j][k])));
      // a frame at every joint, carried along the arm so that it never flips over
      let side = [0, 1, 0];
      const rest = long.map((_l, j) => { const t = unit(at[j + 1].map((v, k) => v - at[j][k])); side = square(side, t); return { t, u: side, b: cross(t, side) }; });
      return { n, at, long, rest, whole: 1, turn: Math.atan2(at[3][0], at[3][2]), p: new Float64Array(27), o: new Float64Array(27), foot: [0, 0, 0], from: [0, 0, 0], step: 0, over: 0.4, held: false, feel: 0, wait: this.rnd.range(0.5, 6), seed: this.rnd.range(0, 60), pace: this.rnd.range(0.8, 1.25), far: 0.22 };
    });
  }

  /** A point of the resting model, carried by the body as it stands now. */
  carry(v, out = [0, 0, 0]) {
    const { front: f, up: u, side: s, x, y, z, size, rise } = this;
    const [a, b, c] = [v[0] * size, (v[1] - 0.07) * size, v[2] * size];
    out[0] = x + s[0] * a + u[0] * b + f[0] * c;
    out[1] = y + (0.07 + rise) * size + s[1] * a + u[1] * b + f[1] * c;
    out[2] = z + s[2] * a + u[2] * b + f[2] * c;
    return out;
  }

  /** Puts all arms where they rest, at the start of a day. */
  settle(x, y, z, face) {
    Object.assign(this, { x, y, z, face, front: [sin(face), 0, cos(face)], up: [0, 1, 0], lean: [0, 1, 0], nose: 0, left: 0, breath: 0, sag: [0, 0], vx: 0, vy: 0, vz: 0 });
    this.side = cross(this.up, this.front);
    this.arms.forEach((a) => {
      a.at.forEach((v, j) => { const q = this.carry(v); a.p.set(q, j * 3); a.o.set(q, j * 3); });
      a.foot = [...a.p.slice(GRIP * 3, GRIP * 3 + 3)];
      Object.assign(a, { held: true, step: 0, feel: 0 });
    });
  }

  /** Moves on: where the body is, which way its front looks, how fast it goes, and which way is up for it. */
  update(dt, { x, y, z, face, vx, vy, vz, up }) {
    Object.assign(this, { x, y, z, vx, vy, vz });
    const rate = this.mode === 'jet' ? 14 : 5;
    this.face += around(this.face, face) * (1 - exp(-rate * dt));
    this.lean = unit(this.lean.map((v, k) => damp(v, up[k], 7, dt)));
    this.nose = damp(this.nose, this.mode === 'jet' ? -0.35 : 0, 8, dt); // in a jet the bag of its body leads and the arms follow
    const ahead = square([sin(this.face), 0, cos(this.face)], this.lean);
    this.front = unit([ahead[0], ahead[1] + this.nose, ahead[2]]);
    this.up = square(this.lean, this.front);
    this.side = cross(this.up, this.front);
    this.left = Math.min(this.left + dt, 0.06);
    if (this.mode === 'crawl' || this.mode === 'ring') this.walk(dt);
    else this.arms.forEach((a) => { a.foot = [...a.p.slice(GRIP * 3, GRIP * 3 + 3)]; a.step = 0; a.held = false; }); // no hold while it swims
    while (this.left > 0) { this.left -= STEP; this.time += STEP; this.arms.forEach((a) => this.swim(a)); }
  }

  /** Which arms let go of the ground, where they reach next, and which of them feel around. */
  walk(dt) {
    const { x, y, z, vx, vz, floor, rnd, size, scent, ring } = this;
    const speed = hypot(vx, vz);
    let busy = this.arms.filter((a) => a.step > 0).length;
    this.arms.forEach((a) => {
      const wide = a.turn + this.face;
      const home = [x + sin(wide) * a.far * size + vx * 0.22, z + cos(wide) * a.far * size + vz * 0.22];
      if (ring) { home[0] = ring.x + sin(wide) * ring.r; home[1] = ring.z + cos(wide) * ring.r; }
      if (a.step > 0) { // on its way through the water to a new hold
        a.step += dt / a.over;
        if (a.step >= 1) { a.step = 0; a.held = true; }
        return;
      }
      // now and then an arm lifts off and looks around by touch; towards something that smells of food both nearest arms do
      const near = scent && Math.abs(around(wide, Math.atan2(scent.x - x, scent.z - z))) < 0.6;
      a.wait -= dt * (speed > 0.05 ? 0.7 : 1);
      if (a.feel > 0) { a.feel -= dt; if (a.feel > 0 || near) { if (near) a.feel = Math.max(a.feel, 0.2); return; } a.held = false; } else if (!ring && this.flat < 0.5 && (near || (a.wait < 0 && busy < 4))) { a.feel = rnd.range(1.4, 3.6); a.wait = rnd.range(2, 9); a.held = false; return; }
      const off = hypot(a.foot[0] - home[0], a.foot[2] - home[1]);
      const taut = hypot(a.foot[0] - x, a.foot[1] - y, a.foot[2] - z) > 0.29 * size;
      if (a.held && !(off > (speed > 0.03 || ring ? 0.075 + 0.05 * a.pace : 0.16) * size) && !taut) return;
      if (busy >= (speed > 0.4 || ring ? 6 : 4) && !taut) return;
      busy += 1;
      a.far = rnd.range(0.17, 0.25);
      a.from = [a.p[GRIP * 3], a.p[GRIP * 3 + 1], a.p[GRIP * 3 + 2]];
      const [tx, tz] = [home[0] + (ring ? 0 : vx * 0.12) + rnd.range(-0.035, 0.035) * size, home[1] + (ring ? 0 : vz * 0.12) + rnd.range(-0.035, 0.035) * size];
      a.foot = [tx, floor(tx, tz) + 0.011 * size, tz];
      // over an edge it hangs down as far as it reaches
      const down = Math.min(1, (0.27 * size) / hypot(tx - x, a.foot[1] - y, tz - z));
      if (down < 1) a.foot = [x + (tx - x) * down, y + (a.foot[1] - y) * down, z + (tz - z) * down];
      a.over = clamp(0.13 / Math.max(speed, 0.2), 0.2, 0.6) * a.pace;
      a.high = rnd.range(0.02, 0.07) * size;
      a.held = false;
      a.step = 0.001;
    });
  }

  /** One small step of one arm: it drifts on, is drawn to where it wants to be, and stays in one piece. */
  swim(a) {
    const { mode, time, size, floor, flat } = this;
    const { p, o, long, at, seed } = a;
    const t = time * a.pace + seed;
    const free = mode === 'jet' || mode === 'fall' || mode === 'spread';
    const drag = exp(-(free ? 3.5 : 6) * STEP);
    const calm = mode === 'sleep' ? 0.25 : 1 - 0.75 * flat;
    const wide = a.turn + this.face;
    const [rx, rz] = [sin(wide), cos(wide)];
    const drift = (free ? 1.6 : a.feel > 0 ? 1.3 : 0.7) * calm; // eslint-disable-line no-nested-ternary
    const q = this.carry(at[0]);
    p.set(q, 0);
    for (let j = 1; j <= TIP; j += 1) {
      const i = j * 3;
      const k = (j / TIP) * drift;
      // slow waves run down the arm, each arm at its own pace
      const push = [sin(t * 1.7 + j * 0.75) + 0.6 * sin(t * 2.9 - j * 0.5 + 1), 0.7 * sin(t * 1.3 + j * 0.6 + 2) - (free ? 0.1 : 0.9), cos(t * 1.5 + j * 0.8 + 4) + 0.6 * sin(t * 2.3 + j * 0.4)];
      for (let c = 0; c < 3; c += 1) { const v = (p[i + c] - o[i + c]) * drag; o[i + c] = p[i + c]; p[i + c] += v + push[c] * k * STEP * STEP * 1.4; }
    }
    // where the arm wants to be
    const pull = (j, x, y, z, rate) => { const k = 1 - exp(-rate * STEP); const i = j * 3; p[i] += (x - p[i]) * k; p[i + 1] += (y - p[i + 1]) * k; p[i + 2] += (z - p[i + 2]) * k; };
    if (free) {
      const v = Math.max(hypot(this.vx, this.vy, this.vz), 0.2);
      let s = 0;
      for (let j = 1; j <= TIP; j += 1) {
        s += long[j - 1] * size;
        const w = sin(time * (mode === 'jet' ? 11 : 3.2) - j * 0.9 + seed);
        if (mode === 'jet') { const r = (0.03 + 0.012 * w * j * 0.5) * size; pull(j, q[0] - (this.vx / v) * s * 0.94 + rx * r, q[1] - (this.vy / v) * s * 0.94 + 0.02 * w * size - 0.01, q[2] - (this.vz / v) * s * 0.94 + rz * r, 13); } else {
          const fold = mode === 'spread' ? this.fold : 0; // the web closes over the prey like an umbrella
          const open = mode === 'spread' ? 0.93 - 0.33 * fold : 0.8;
          const bow = mode === 'spread' ? 0.28 * s - (1.35 * s * s) / size - fold * (0.25 * s + (1.6 * s * s) / size) : (1.5 * s * s) / size - 0.35 * s;
          pull(j, q[0] + rx * s * open + 0.02 * w * rz * size, q[1] + bow + 0.008 * w * j * size * 0.5, q[2] + rz * s * open - 0.02 * w * rx * size, mode === 'spread' ? 16 + 14 * fold : 6);
        }
      }
    } else {
      [1, 2].forEach((j) => { const m = this.carry(at[j]); pull(j, m[0], m[1], m[2], 14 / j); });
      if (a.feel > 0) {
        // the tip searches: out, up, down again, and it lingers where it touches something
        const { scent } = this;
        const near = scent && Math.abs(around(wide, Math.atan2(scent.x - this.x, scent.z - this.z))) < 0.6;
        const [ax, az] = near ? unit([scent.x - this.x, scent.z - this.z, 0]) : [sin(wide + 0.7 * sin(t * 0.9)), cos(wide + 0.7 * sin(t * 0.9))];
        const r = (near ? 0.31 : 0.25 + 0.05 * sin(t * 1.3)) * size;
        const [gx, gz] = [this.x + ax * r, this.z + az * r];
        const quiver = near ? 0.012 * sin(t * 23) : 0;
        pull(TIP, gx + quiver * az, Math.max(floor(gx, gz) + 0.02, this.y + (0.05 + 0.055 * sin(t * 1.9)) * size), gz - quiver * ax, 5);
      } else {
        const k = a.step > 0 ? smooth(0, 1, a.step) : 1;
        const lift = a.step > 0 ? sin(k * Math.PI) * a.high : 0;
        pull(GRIP, a.step > 0 ? lerp(a.from[0], a.foot[0], k) : a.foot[0], (a.step > 0 ? lerp(a.from[1], a.foot[1], k) : a.foot[1]) + lift, a.step > 0 ? lerp(a.from[2], a.foot[2], k) : a.foot[2], a.step > 0 ? 26 : 40);
        // the last piece curls and uncurls on the ground
        const [dx, dz] = [p[18] - p[15], p[20] - p[17]];
        const curl = (0.9 * sin(t * 0.53) + 0.7 * sin(t * 0.31 + 2)) * (1 - 0.4 * flat);
        [[7, curl], [8, curl * 2.1]].forEach(([j, w]) => { const [s, c] = [sin(w), cos(w)]; const l = long[j - 1] * size / (hypot(dx, dz) || 1); const i = (j - 1) * 3; pull(j, p[i] + (dx * c + dz * s) * l, p[i + 1], p[i + 2] + (dz * c - dx * s) * l, 4); });
      }
    }
    for (let n = 0; n < 4; n += 1) {
      p.set(q, 0);
      for (let j = 1; j <= TIP; j += 1) {
        const [i, h] = [j * 3, j * 3 - 3];
        const [dx, dy, dz] = [p[i] - p[h], p[i + 1] - p[h + 1], p[i + 2] - p[h + 2]];
        const d = hypot(dx, dy, dz) || 1e-4;
        const l = long[j - 1] * size * (j > 3 ? a.whole : 1);
        const e = (d - clamp(d, l * 0.86, l * 1.16)) / d; // it can stretch a little
        const w = j === 1 ? 1 : 0.5;
        p[i] -= dx * e * w; p[i + 1] -= dy * e * w; p[i + 2] -= dz * e * w;
        if (j > 1) { p[h] += dx * e * 0.5; p[h + 1] += dy * e * 0.5; p[h + 2] += dz * e * 0.5; }
        if (j > 1) { const g = h - 3; const k = j > 6 ? 0.03 : 0.1; for (let c = 0; c < 3; c += 1) p[h + c] += ((p[g + c] + p[i + c]) / 2 - p[h + c]) * k; } // no kinks
      }
    }
    // nothing passes through the ground; what is far below the top of a coral reaches in between its branches
    for (let j = 1; j <= TIP; j += 1) { const i = j * 3; let low = floor(p[i], p[i + 2]) + (0.012 - 0.0009 * j) * size; if (p[i + 1] < low - 0.12) low = this.ground(p[i], p[i + 2]) + 0.005; if (p[i + 1] < low) { p[i + 1] += Math.min(low - p[i + 1], 0.02); o[i + 1] = p[i + 1]; o[i] = lerp(o[i], p[i], 0.4); o[i + 2] = lerp(o[i + 2], p[i + 2], 0.4); } }
  }

  /** Writes the bones for the picture: every joint turned from where it rests to where it is now, as seen from the animal (at, yaw). */
  write(data, spot, { x, y, z, yaw }, dt) {
    const { size, joints } = this;
    const [s, c] = [sin(yaw), cos(yaw)];
    const home = (v) => [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
    const put = (n, m, t) => { const o = spot(n); for (let r = 0; r < 3; r += 1) { data[o + r * 4] = m[r]; data[o + r * 4 + 1] = m[r + 3]; data[o + r * 4 + 2] = m[r + 6]; data[o + r * 4 + 3] = t[r]; } }; // m holds columns
    const turned = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
    // the body: head, and the bag behind it that breathes, sags and squeezes the water out for a jet
    const [f, u] = [home(this.front), home(this.up)];
    const right = cross(u, f);
    const base = [...right, ...u, ...f];
    const middle = home([this.x - x, this.y - y, this.z - z]).map((v) => v / size);
    middle[1] += 0.07 + this.rise;
    const place = (m, pivot, at) => { const q = turned(m, pivot); return at.map((v, k) => v - q[k]); };
    const world = (v) => { const q = turned(base, [v[0], v[1] - 0.07, v[2]]); return middle.map((w, k) => w + q[k]); };
    put(0, base, place(base, [0, 0.07, 0], middle));
    put(1, base, place(base, [0, 0.07, 0], middle));
    this.breath += dt * (this.mode === 'jet' ? 9 : 1.9 - 0.8 * this.flat);
    const full = 1 + 0.05 * sin(this.breath) + 0.02 * sin(this.breath * 2.1 + 1) - 0.2 * this.squeeze;
    // the bag is soft: it hangs back when the body starts and swings on when it stops
    const slow = home([this.vx, this.vy, this.vz]);
    this.sag[0] = damp(this.sag[0], clamp(slow[0] * 0.5, -0.5, 0.5) + 0.09 * sin(this.time * 0.8), 3, dt);
    this.sag[1] = damp(this.sag[1], clamp(slow[1] * 0.4, -0.4, 0.4) - 0.35 * this.flat + 0.07 * sin(this.time * 0.63 + 1), 3, dt);
    const bag = unit(f.map((v, k) => v + right[k] * this.sag[0] - u[k] * this.sag[1]));
    const top = square(u, bag);
    const wide = cross(top, bag);
    const bagged = [...wide.map((v) => v * full), ...top.map((v) => v * full * (1 - 0.2 * this.flat)), ...bag.map((v) => v * (2 - full))];
    put(2, bagged, place(bagged, joints[2], world(joints[2])));
    const hang = turned(bagged, joints[3].map((v, k) => v - joints[2][k])).map((v, k) => v + world(joints[2])[k]);
    put(3, bagged, place(bagged, joints[3], hang));
    this.arms.forEach((a) => {
      const at = Array.from({ length: 9 }, (_, j) => home([a.p[j * 3] - x, a.p[j * 3 + 1] - y, a.p[j * 3 + 2] - z]).map((v) => v / size));
      let side = turned(base, a.rest[0].u);
      for (let j = 0; j < 8; j += 1) {
        const way = [at[j + 1][0] - at[j][0], at[j + 1][1] - at[j][1], at[j + 1][2] - at[j][2]];
        const now = unit(way);
        const long = hypot(...way) / a.long[j];
        const flat = square([0, 1, 0], now);
        const k = this.mode === 'jet' ? 0 : 0.25 * hypot(now[0], now[2]); // suckers down wherever there is a down
        side = square([side[0] + flat[0] * k, side[1] + flat[1] * k, side[2] + flat[2] * k], now);
        const beside = cross(now, side);
        const slim = clamp(1 / Math.sqrt(Math.max(long, 0.3)), 0.8, 1.15) * (j > 2 ? lerp(0.45, 1, a.whole) : 1);
        const { t, u: ru, b } = a.rest[j];
        const m = [0, 1, 2].flatMap((col) => [0, 1, 2].map((r) => now[r] * long * t[col] + side[r] * slim * ru[col] + beside[r] * slim * b[col]));
        put(4 + a.n * 8 + j, m, place(m, a.at[j], at[j]));
      }
    });
  }
}
