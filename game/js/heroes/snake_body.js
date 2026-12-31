// The body of a snake that is not played from a clip: every part of it goes where the head went. The way of the head is kept as a line on the ground, and the spine lies on that line.
// The front of the body can leave the line: it rises, looks around, gathers itself in bends and shoots forward.
import { clamp, damp, lerp, smooth } from '../util.js';

const STEP = 0.012; // m between two points of the line
const FRONT = 0.62; // m behind the head that can leave the line, at size 1
const WAVE = 0.52; // m from one bend to the next
const { sin, cos, hypot, exp } = Math;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** What is left of u when the part along t is taken away: up for something that points along t. */
const square = (u, t) => { const k = dot(u, t); return unit([u[0] - t[0] * k, u[1] - t[1] * k, u[2] - t[2] * k]); };
/** v turned round the axis a. */
const turn = (v, a, w) => { const [s, c] = [sin(w), cos(w)]; const x = cross(a, v); const k = dot(a, v) * (1 - c); return [0, 1, 2].map((i) => v[i] * c + x[i] * s + a[i] * k); };
const mix = (a, b, k) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k);
const ZERO = [0, 0, 0];

export default class Body {
  /** head: of the model, with the names of its bones and where they rest. share: how much of its length can leave the line. */
  constructor({ bones, joints }, size, share = 0.45) {
    const bone = (n) => bones.indexOf(n);
    this.size = size;
    this.joints = joints;
    this.names = { head: bone('head'), jawL: bone('jawL'), jawR: bone('jawR'), tongue: bone('tongue'), tip: bone('tonguetip') };
    this.spine = bones.filter((n) => /^b\d+$/.test(n)).map((n, i, all) => bone(`b${i % all.length}`)).concat(bones.includes('rattle') ? [bone('rattle')] : []);
    const at = this.spine.map((n) => joints[n]);
    const skull = joints[this.names.head];
    // how far behind the head each bone lies, how high its middle is, and which way it looks at rest
    let far = 0;
    this.rest = at.map((p, i) => {
      const before = at[i - 1] ?? skull;
      far += hypot(...p.map((v, k) => v - before[k]));
      const t = unit(before.map((v, k) => v - (at[i + 1] ?? p)[k]));
      const u = square([0, 1, 0], t);
      return { far: far * size, high: Math.min(p[1], 0.024) * size, t, u, b: cross(t, u) };
    });
    this.long = far * size;
    this.front = Math.min(share > 0.45 ? 9 : FRONT * size, this.long * share);
    // gather: bends of the neck, 0 to 1. lift: how high the head is. aim: how far it looks aside. nod: down with the nose. jaw, tongue: how far open, how far out. flat: a wide neck. shake: the tail.
    // lumps: meals on their way down. gut: how far down a long meal reaches. sunk: how much of it is in the mouth of another. hold: where its head is held. writhe: how hard it fights
    Object.assign(this, { line: [], s: 0, gather: 0, lift: 0, aim: 0, nod: 0, jaw: 0, tongue: 0, flat: 0, shake: 0, wide: 0, beat: 0, over: 0, time: 0, side: 1, lumps: [], gut: 0, full: 0, sunk: 0, hold: null, writhe: 0 });
  }

  /** Lays the body down behind a head at x, z that looks along yaw, in soft bends. floor(x, z): how high the ground is. */
  settle(x, z, yaw, floor) {
    const n = Math.ceil((this.long + 0.5) / STEP);
    const points = [[x, z]];
    let [px, pz] = [x, z];
    for (let i = 1; i <= n; i += 1) { const w = yaw + Math.PI + 0.75 * sin((i * STEP * 6.283) / 0.85); px += sin(w) * STEP; pz += cos(w) * STEP; points.push([px, pz]); }
    this.lay(points.map(([u, v]) => [u, floor(u, v), v]));
  }

  /** Lays it along points, the head first. */
  lay(points) {
    this.line = [];
    this.s = 0;
    this.over = 0;
    const [end, before] = [points.at(-1), points.at(-3)];
    const t = unit(end.map((v, k) => v - before[k]));
    [end.map((v, k) => v + t[k] * 0.3), ...[...points].reverse()].forEach((p) => this.put(p, [0, 1, 0])); // a little more than its length, so that the tip of the tail has a way to lie on
    [this.x, this.y, this.z] = points[0];
  }

  /** The next point of the line. */
  put(p, up) {
    const last = this.line.at(-1);
    if (!last) { this.line.push({ s: 0, p, up }); return; }
    const back = this.line.at(-2);
    const from = back && last.s - back.s < STEP ? back : last; // the newest point moves with the head until it is a step away
    if (from === back) this.line.pop();
    const d = hypot(...p.map((v, k) => v - from.p[k]));
    if (d < 1e-5 && from === last) return;
    this.line.push({ s: from.s + d, p, up });
    this.s = from.s + d;
    if (this.line[0].s < this.s - this.long - 0.6) this.line.shift();
  }

  /** The head goes on to x, z. ds: how far that is, waves: how wide the bends are. floor(x, z): the ground. up: away from it. fix(at): keeps the head out of trunks and walls. */
  go({ x, z, yaw, ds, waves = 0, floor, up = [0, 1, 0], fix = null }) {
    // the bends come from the way of the head and stay where they are, so the body slides through them and never sideways
    this.wide = lerp(waves, this.wide, exp(-ds / 0.22));
    this.beat += (ds * 6.283) / WAVE;
    const off = this.wide * sin(this.beat);
    const at = { x: x + cos(yaw) * off, z: z - sin(yaw) * off };
    fix?.(at);
    const base = floor(at.x, at.z);
    this.over = lerp(this.crossing(at.x + sin(yaw) * 0.04, base, at.z + cos(yaw) * 0.04), this.over, exp(-ds / 0.022));
    const y = base + this.over;
    if (ds > 0 || hypot(at.x - this.x, y - this.y, at.z - this.z) > 0.004) { this.put([at.x, y, at.z], up); [this.x, this.y, this.z] = [at.x, y, at.z]; }
  }

  /** How much higher it must go because its own body lies there. */
  crossing(x, y, z) {
    const end = this.s - this.long;
    let most = 0;
    for (let i = 0; i < this.line.length; i += 3) {
      const { s, p } = this.line[i];
      if (s < end) continue;
      if (s > this.s - 0.22) break;
      const d = hypot(p[0] - x, p[2] - z);
      if (d < 0.062 && Math.abs(p[1] - y) < 0.12) most = Math.max(most, (p[1] - y + 0.040 * this.size * smooth(this.s - this.long, this.s - this.long * 0.6, s)) * smooth(0.062, 0.03, d));
    }
    return Math.max(0, most);
  }

  /** The line at d metres behind the head: [where, up]. */
  at(d) {
    const { line } = this;
    const s = this.s - d;
    if (s <= line[0].s) return [line[0].p, line[0].up];
    let [a, b] = [0, line.length - 1];
    while (b - a > 1) { const m = (a + b) >> 1; if (line[m].s <= s) a = m; else b = m; } // eslint-disable-line no-bitwise
    const [p, q] = [line[a], line[b]];
    const k = clamp((s - p.s) / Math.max(q.s - p.s, 1e-6));
    return [mix(p.p, q.p, k), mix(p.up, q.up, k)];
  }

  /** Which way the line goes there, towards the head. */
  way(d) { const r = 0.02; return unit(this.at(Math.max(0, d - r))[0].map((v, k) => v - this.at(d + r)[0][k])); }

  /** How far a spot is from the nearest part of the body, and which part: [m, m behind the head]. */
  near(x, z) {
    let best = [1e9, 0];
    for (let d = 0; d < this.long; d += 0.08) { const [p] = this.at(d); const r = hypot(p[0] - x, p[2] - z); if (r < best[0]) best = [r, d]; }
    return best;
  }

  /** Where all parts are now: for each bone its middle, its way and its up. The front is a chain that begins on the line and may leave it. */
  shape() {
    const parts = this.sunk > 0 ? this.drawn() : this.free();
    const { hold, writhe, time, skull, rest } = this;
    if (!hold && writhe < 0.01) return parts;
    const by = hold ? hold.map((v, k) => v - skull.p[k]) : ZERO;
    skull.p = skull.p.map((v, k) => v + by[k]);
    parts.forEach((q, i) => {
      const d = rest[i].far - this.sunk;
      const w = 0.055 * writhe * smooth(0, 0.35, d) * sin(time * 9 - rest[i].far * 10);
      const b = cross(q.t, q.u);
      const near = smooth(0.3, 0.03, d); // only its head is lifted, the rest stays on the ground
      q.p = q.p.map((v, k) => v + by[k] * (k === 1 ? near : 1) + b[k] * w); // eslint-disable-line no-param-reassign
    });
    return parts;
  }

  /** As it lies when another swallows it: what is left of it slides along its own line into the mouth. */
  drawn() {
    const { rest, sunk } = this;
    const at = (far, high) => { const d = Math.max(0, far - sunk); const [p, up] = this.at(d); const t = this.way(d); const u = square(up, t); return { p: p.map((v, k) => v + u[k] * high), t, u, gone: far < sunk }; };
    this.skull = at(0, 0.02 * this.size);
    return rest.map(({ far, high }) => at(far, high));
  }

  free() {
    const { rest, front, size, gather, lift, aim, nod, side } = this;
    const out = rest.map(({ far, high }) => {
      if (far <= front) return null;
      const [p, up] = this.at(far);
      const t = this.way(far);
      const u = square(up, t);
      return { p: p.map((v, k) => v + u[k] * high), t, u };
    });
    const n = out.findIndex(Boolean);
    // from the last bone on the line towards the head
    let [p, up] = this.at(rest[n].far);
    p = [...p];
    const ways = [];
    for (let i = n - 1; i >= -1; i -= 1) {
      const far = i < 0 ? 0 : rest[i].far;
      const step = rest[i + 1].far - far;
      const mid = far + step / 2;
      const u = mid / front;
      up = unit(this.at(mid)[1]);
      let t = this.way(mid);
      const bends = gather * 1.35 * sin(u * 12.57) * smooth(1, 0.55, u) * smooth(0, 0.12, u) * side;
      t = turn(t, up, bends + aim * smooth(0.62, 0.1, u));
      const rise = lift * 1.15 * smooth(0.10, 0.24, u) * smooth(0.95, 0.42, u) - nod * smooth(0.22, 0.02, u);
      if (rise) t = turn(t, unit(cross(up, t)), -rise);
      ways.push(t);
      p = p.map((v, k) => v + t[k] * step);
      const now = square(up, t);
      const high = (i < 0 ? 0.020 : rest[i].high / size) * size;
      if (i >= 0) out[i] = { p: p.map((v, k) => v + up[k] * high), t, u: now };
      else this.skull = { p: p.map((v, k) => v + up[k] * high), t, u: now };
    }
    return out;
  }

  /** Writes the bones for the picture, as seen from the animal at x, y, z, yaw. */
  write(data, spot, { x, y, z, yaw }, dt = 0) {
    const { size, joints, names, rest, flat, shake, lumps } = this;
    this.time += dt;
    const [s, c] = [sin(yaw), cos(yaw)];
    const home = (v) => [v[0] * c - v[2] * s, v[1], v[0] * s + v[2] * c];
    const local = (p) => home([p[0] - x, p[1] - y, p[2] - z]).map((v) => v / size);
    const put = (n, m, t) => { const o = spot(n); for (let r = 0; r < 3; r += 1) { data[o + r * 4] = m[r]; data[o + r * 4 + 1] = m[r + 3]; data[o + r * 4 + 2] = m[r + 6]; data[o + r * 4 + 3] = t[r]; } }; // m holds columns
    const turned = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
    const place = (n, m, pivot, at) => { const q = turned(m, pivot); put(n, m, at.map((v, k) => v - q[k])); };
    /** From how a bone rests to how it lies now; tall and broad: how thick it is there. */
    const frame = (r, t, u, tall, broad) => { const b = cross(t, u); return [0, 1, 2].flatMap((col) => [0, 1, 2].map((k) => t[k] * r.t[col] + u[k] * tall * r.u[col] + b[k] * broad * r.b[col])); };
    const parts = this.shape();
    this.parts = parts;
    const last = parts.length - 1;
    parts.forEach(({ p, t, u, gone }, i) => {
      const { far } = rest[i];
      let [tall, broad] = [1, 1];
      const meal = this.full * smooth(0.02, 0.1, far) * smooth(this.gut + 0.05, this.gut - 0.08, far);
      tall += meal * 0.22;
      broad += meal * 0.26;
      lumps.forEach((l) => { const k = l.r * exp(-(((far - l.d) / l.w) ** 2)); tall += k; broad += k * 1.1; });
      const breath = 0.018 * sin(this.time * 1.5) * smooth(0.1, 0.3, far) * smooth(0.9, 0.6, far / this.long);
      const hood = flat * smooth(0, 0.06, far) * smooth(0.40 * size, 0.18 * size, far);
      tall *= 1 + breath - 0.42 * hood;
      broad *= 1 + breath + 0.75 * hood;
      const wag = shake * 0.014 * smooth(last - 6, last, i) * sin(this.time * 97 + i * 1.3);
      const [ht, hu] = [home(t), home(u)];
      const hb = cross(ht, hu);
      if (gone) [tall, broad] = [0.05, 0.05];
      const m = frame(rest[i], ht, hu, tall, broad);
      place(this.spine[i], m, joints[this.spine[i]], local(p).map((v, k) => v + hb[k] * wag - hu[k] * 0.005 * hood));
    });
    // the head with its jaws and its tongue
    const { skull } = this;
    const [t, u] = [home(skull.t), home(skull.u)];
    const ahead = { t: [0, 0, 1], u: [0, 1, 0], b: cross([0, 0, 1], [0, 1, 0]) };
    const b = cross(t, u);
    const thin = this.sunk > 0 ? 0.05 : 1;
    const m = frame(ahead, t, u, (1 - 0.1 * flat) * thin, (1 + 0.18 * flat) * thin);
    const middle = local(skull.p);
    const pivot = joints[names.head];
    const on = (n) => { const q = turned(m, joints[n].map((v, k) => v - pivot[k])); return middle.map((v, k) => v + q[k]); };
    place(names.head, m, pivot, middle);
    [[names.jawL, 1], [names.jawR, -1]].forEach(([n, k]) => {
      const open = this.jaw * 0.85;
      const jt = turn(turn(t, b, -open), u, 0.16 * k * this.jaw);
      place(n, frame(ahead, jt, square(u, jt), thin, thin), joints[n], on(n));
    });
    const out = Math.max(0.02, this.tongue);
    const wave = this.tongue > 0.1 ? 0.5 * sin(this.time * 31) : 0;
    const long = (dir, k) => { const f = frame(ahead, dir, square(u, dir), thin, thin); for (let i = 6; i < 9; i += 1) f[i] *= k; return f; };
    const tt = turn(t, b, wave - 0.1);
    const root = on(names.tongue);
    const tm = long(tt, out);
    place(names.tongue, tm, joints[names.tongue], root);
    const tip = turned(tm, joints[names.tip].map((v, k) => v - joints[names.tongue][k])).map((v, k) => v + root[k]);
    place(names.tip, long(turn(tt, b, wave * 1.3), out), joints[names.tip], tip);
    put(0, [1, 0, 0, 0, 1, 0, 0, 0, 1], ZERO);
  }

  /** Lays the line where the body is now, for whoever is caught in the middle of a movement. */
  freeze() {
    const parts = this.shape();
    const spots = [{ p: this.skull.p, high: 0.02 * this.size }, ...parts.map(({ p }, i) => ({ p, high: this.rest[i].high }))].map(({ p, high }) => [p[0], p[1] - high, p[2]]);
    const points = [];
    for (let i = 1; i < spots.length; i += 1) for (let k = 0; k < 4; k += 1) points.push(mix(spots[i - 1], spots[i], k / 4));
    points.push(spots.at(-1));
    this.lay(points);
    Object.assign(this, { gather: 0, lift: 0, aim: 0, nod: 0 });
  }

  /** Where the tip of its snout is. */
  mouth() { this.shape(); const { p, t } = this.skull; return p.map((v, k) => v + t[k] * 0.05 * this.size); }

  /** What was swallowed slides down the body and is gone at last. */
  digest(dt) { this.full = Math.max(0, this.full - dt / 50); this.lumps = this.lumps.filter((l) => { l.d += dt * 0.07; l.r = Math.min(l.r, l.full * smooth(this.long * 0.6, this.long * 0.35, l.d)); return l.d < this.long * 0.6; }); } // eslint-disable-line no-param-reassign

  /** Eases the parts that move by themselves to where they should be. */
  ease(dt, to, rate = 6) { Object.entries(to).forEach(([k, v]) => { this[k] = damp(this[k], v, rate, dt); }); }
}
