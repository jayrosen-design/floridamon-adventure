// Wildlife photography in free roam: real lenses on a full-frame camera (a picture 36 by 24 mm), exposure and focus as they are outdoors, and what makes a picture good.
import { CHUNK, HALF } from './land.js';
import { clamp, damp, inText, smooth } from './util.js';

// from, to: focal length in mm. open: the widest opening at the short and the long end. near: the closest distance it can focus, in metres
export const LENSES = [
  { id: 'wide', name: '16–35 mm', from: 16, to: 35, open: [2.8, 2.8], near: 0.28, about: 'Wide. For the land, the sky, and animals that come very close.' },
  { id: 'normal', name: '50 mm', from: 50, to: 50, open: [1.8, 1.8], near: 0.45, about: 'About as our eyes see. Good in weak light.' },
  { id: 'macro', name: '100 mm macro', from: 100, to: 100, open: [2.8, 2.8], near: 0.3, about: 'For insects, frogs and flowers from up close.' },
  { id: 'tele', name: '70–200 mm', from: 70, to: 200, open: [2.8, 2.8], near: 1.2, about: 'For large animals and for groups.' },
  { id: 'long', name: '200–600 mm', from: 200, to: 600, open: [5.6, 6.3], near: 2.4, about: 'For shy animals and birds far away.' },
];
export const STOPS = [1.8, 2.8, 4, 5.6, 8, 11, 16];
const TIMES = [2, 4, 8, 15, 30, 60, 125, 250, 500, 1000, 2000, 4000]; // one part of a second
const SPEEDS = [100, 200, 400, 800, 1600, 3200, 6400, 12800];
const SPOT = 0.00003; // metres: a point in the picture larger than this looks soft
const WIDE = Math.tan((29 * Math.PI) / 180); // what the free eye sees
const closest = (list, v) => list.reduce((a, b) => (Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a));

/** How bright it is, as photographers count it (EV at ISO 100): 15 in full sun, 12 at sunset, 1 under the moon. high: the height of the sun, -1 to 1. */
export function brightness(high, cloud = 0, depth = 0) {
  const steps = [[-1, 0], [-0.2, 0], [-0.1, 4], [0, 9], [0.09, 12], [0.35, 14.7], [1, 15]];
  let i = 1;
  while (i < steps.length - 1 && high > steps[i][0]) i += 1;
  const [[a, va], [b, vb]] = [steps[i - 1], steps[i]];
  return va + (vb - va) * clamp((high - a) / (b - a)) - cloud * 2.4 - (depth > 0 ? 1.5 + depth * 0.35 : 0);
}

/** What the camera sets by itself for a lens (focal length in mm), an opening and the light: { time, iso, dark }, dark being how many times too little light there is. Long lenses need short times. */
export function expose(focal, stop, ev) {
  const wish = 1 / Math.max(125, focal * 1.6);
  const need = (iso, time) => ((stop * stop) / time) * (100 / iso) / 2 ** ev; // 1: just right, more: too dark
  let iso = clamp(100 * need(100, wish), 100, 12800);
  iso = closest(SPEEDS, iso);
  const time = 1 / closest(TIMES, clamp(1 / (wish * need(iso, wish)), 30, 4000));
  return { iso, time, dark: need(iso, time) };
}

/** From where to where the picture is sharp, in metres. */
export function depth(focal, stop, far) {
  const f = focal / 1000;
  const h = (f * f) / (stop * SPOT) + f;
  return [(h * far) / (h + far - f), far >= h ? Infinity : (h * far) / (h - far + f)];
}

/** How far a point at a distance is spread, as a share of the height of the picture. */
export const blur = (focal, stop, far, at) => { const f = focal / 1000; return ((f / stop) * f * Math.abs(at - far)) / (at * Math.max(far - f, 0.01)) / 0.024; };

const DOING = { hunt: 'hunting', dive: 'diving for prey', strike: 'striking', eat: 'eating', graze: 'feeding', sleep: 'asleep', flee: 'on the run', fly: 'in flight', up: 'in flight', drink: 'drinking', bask: 'in the sun' };
const MOMENT = { hunt: 1, dive: 1, strike: 1, eat: 0.95, fly: 0.85, up: 0.85, drink: 0.85, flee: 0.8, bask: 0.6, graze: 0.65, go: 0.5, sleep: 0.45 };
const PRAISE = { size: 'Close enough to see every detail.', moment: 'You caught a real moment.', face: 'We can see its face.', spot: 'It stands well in the picture.', light: 'Beautiful light.', sharp: 'Tack sharp.' };
const ADVICE = { size: 'Get closer, or take a longer lens.', moment: 'Wait until it does something.', face: 'Try again when it looks this way.', spot: 'Give it room on the side it looks to.', light: 'Come back early or late, when the light is low and warm.', sharp: 'The animal is not sharp. Check the focus, or wait for more light.', hidden: 'Something stands in front of it.', cut: 'Its head is not in the picture.' };
const SHARES = { size: 0.27, moment: 0.25, face: 0.13, spot: 0.1, light: 0.11, sharp: 0.14 };

export const starsOf = (points) => [280, 450, 600, 740].filter((p) => points >= p).length + 1;

/** How good the light is: low sun is best, noon is hard, clouds are soft. */
export const lightOf = (high, cloud) => (high < -0.12 ? 0.35 : Math.max(1 - smooth(0.12, 0.5, Math.abs(high - 0.08)) * 0.5, 0.45 + cloud * 0.35));

/** Judges a picture of an animal. All in shares from 0 to 1: size of the picture's height, x and y from the top left, face 1 towards us and -1 away. */
export function judge({ size, state, does, company, face, head = true, x, y, looks, sharp, light, seen }) {
  const third = Math.hypot(Math.min(Math.abs(x - 1 / 3), Math.abs(x - 2 / 3)), Math.min(Math.abs(y - 1 / 3), Math.abs(y - 2 / 3)) * 0.67);
  const room = looks * (x - 0.5) < -0.02 ? 1 : 0.6; // it looks into the picture, not out of it
  const cut = clamp((Math.min(x, 1 - x, y, 1 - y) + 0.08) / 0.16); // or half of it is outside
  const marks = {
    size: smooth(0.03, 0.42, size) * (size > 1.3 ? 0.75 : 1),
    moment: clamp((MOMENT[state] ?? 0.35) + (does ? 0.3 : 0) + (company ? 0.15 : 0)),
    face: !head ? 0 : face > -0.2 ? 0.75 + 0.25 * face : 0.3, // eslint-disable-line no-nested-ternary
    spot: cut * (head ? 1 : 0.3) * (size > 0.6 ? 0.9 : clamp(1.15 - third * 2.2) * room),
    light,
    sharp,
  };
  const sum = Object.entries(SHARES).reduce((n, [k, share]) => n + marks[k] * share, 0);
  const points = Math.round((1000 * sum * (0.3 + 0.7 * sharp) * (0.35 + 0.65 * seen) * (head ? 1 : 0.6)) / 10) * 10;
  const order = Object.keys(SHARES).sort((a, b) => marks[b] - marks[a]);
  const worst = seen < 0.5 ? 'hidden' : head ? order.at(-1) : 'cut'; // eslint-disable-line no-nested-ternary
  return { points, marks, praise: marks[order[0]] > 0.7 ? PRAISE[order[0]] : '', advice: seen < 0.5 || !head || marks[worst] < 0.6 ? ADVICE[worst] : '' };
}

/** Judges a picture of the land. line: where the horizon lies, from the top. */
export function judgeLand({ light, cloud, line, water, bow, near }) {
  const sky = bow ? 1 : 1 - Math.abs(cloud - 0.45) * 1.3;
  const cut = Math.max(0, 1 - Math.min(Math.abs(line - 0.36), Math.abs(line - 0.64)) * 3.4); // a horizon through the middle is dull
  const marks = { light, sky: clamp(sky), line: cut, water: water ? 1 : 0.45, near: near ? 1 : 0.5 };
  const points = Math.round((1000 * (marks.light * 0.38 + marks.sky * 0.18 + marks.line * 0.2 + marks.water * 0.12 + marks.near * 0.12)) / 10) * 10;
  const praise = bow ? 'A rainbow! That takes luck and rain.' : light > 0.85 ? 'Beautiful light.' : cut > 0.8 ? 'The horizon lies in a good place.' : ''; // eslint-disable-line no-nested-ternary
  const advice = light < 0.6 ? 'Come back early or late, when the light is low and warm.' : cut < 0.5 ? 'Put the horizon higher or lower, not in the middle.' : ''; // eslint-disable-line no-nested-ternary
  return { points, marks, praise, advice };
}

// What a photographer may look for. ok gets what was in the picture.
export const TASKS = [
  { id: 'hunter', text: 'A hunter that is after its prey, or eats it', ok: (s) => s.main && ['hunt', 'dive', 'strike', 'eat'].includes(s.main.state) && s.main.hunter },
  { id: 'flight', text: 'A bird or an insect in the air', ok: (s) => s.main?.air && s.points > 300 },
  { id: 'group', text: 'Three or more of one kind', ok: (s) => s.main && s.same >= 3 },
  { id: 'tiny', text: 'Something smaller than your thumb, seen large', ok: (s) => s.main && s.main.long < 0.07 && s.main.size > 0.25 },
  { id: 'face', text: 'A portrait that fills the picture', ok: (s) => s.main && s.main.size > 0.7 && s.main.head && s.main.face > 0.2 && s.points > 450 },
  { id: 'gold', text: 'An animal in the first or last light of the day', ok: (s) => s.main && s.high > -0.08 && s.high < 0.2 },
  { id: 'land', text: 'The land when the sun is low', ok: (s) => !s.main && s.high > -0.08 && s.high < 0.2 && s.points > 450 },
  { id: 'rain', text: 'Rain, mist or a storm', ok: (s) => ['rain', 'mist', 'storm'].includes(s.weather) && s.points > 300 },
  { id: 'strange', text: 'An animal beside something that does not belong there', ok: (s) => s.main && s.strange },
];

export default class Camera {
  constructor(game, roam) {
    Object.assign(this, { game, roam, on: false, lens: LENSES[4], focal: 400, wish: 5.6, far: 10, aim: null, track: null, film: null, box: { w: 1, h: 1 }, upright: false, shape: 0 }); // shape: width by height of a phone's picture
  }

  get stop() { const { lens, focal } = this; const k = lens.to > lens.from ? (focal - lens.from) / (lens.to - lens.from) : 0; return Math.max(this.wish, lens.open[0] + (lens.open[1] - lens.open[0]) * k); }

  take(lens) { this.lens = lens; this.focal = clamp(this.focal, lens.from, lens.to); if (this.wish < lens.open[0] || lens.open[0] < 5) [this.wish] = lens.open; }

  /** Height of the picture on the film, in mm: a tall screen holds the camera upright. */
  get tall() { return this.upright ? 36 : 24; }

  /** The turning of the visitor's head, slower with a long lens. */
  slow(look) {
    if (look.zoom) this.focal = clamp(this.focal * Math.exp(-look.zoom), this.lens.from, this.lens.to);
    const k = Math.min(1, (this.tall / 2 / this.focal) / WIDE);
    return { ...look, zoom: 0, turn: look.turn * k, tilt: look.tilt * k };
  }

  /** After the visitor moved: the angle of the lens, what lies in the middle, and the focus. */
  update(dt) {
    const { game: { view, g }, roam, lens } = this;
    const { camera } = view;
    this.upright = camera.aspect < 0.8 && !this.shape;
    const wide = this.shape || (this.upright ? 2 / 3 : 1.5);
    const h = this.film ? 1 : this.shape ? Math.min(1, camera.aspect / wide) : Math.min(this.upright ? 0.64 : 0.72, (0.94 * camera.aspect) / wide); // eslint-disable-line no-nested-ternary -- the picture is a part of what is seen
    this.box = { h, w: (h * wide) / camera.aspect };
    const half = this.tall / 2 / this.focal;
    camera.fov = (Math.atan(half / h) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view.zoom = Math.max(1, WIDE / (half / h));
    this.left = (this.left ?? 0) - dt;
    if (this.track && !(this.track.alive && g.life.all.includes(this.track))) this.track = null;
    if (this.left <= 0) {
      this.left = 0.15;
      const one = this.track ? { c: this.track } : roam.find(0.5, 0.5, 0.3 * h);
      this.aim = one;
      const at = one && (one.c ?? one.m);
      const spot = !at && roam.ray(0.5, 0.5, 120);
      this.want = at ? camera.position.distanceTo(at) : spot?.far ?? 200; // eslint-disable-line no-nested-ternary
    }
    this.far = Math.max(lens.near, Math.exp(damp(Math.log(this.far), Math.log(Math.max(this.want, lens.near)), 9, dt)));
    roam.sight = clamp(this.want, 2, 110);
  }

  /** What the exposure would be now. */
  get set() {
    const { game: { view, g }, focal, stop } = this;
    const ev = brightness(view.sky.sun.y, g.weather.cloud, view.under ? -view.camera.position.y : 0);
    return { ...expose(focal, stop, ev), ev };
  }

  /** How much of the way to a point is free: land and trunks hide it, and leaves and grass on the line of sight. */
  free({ x: ax, y: ay, z: az }, near) {
    const { game: { g, view: { camera: { position: eye }, land, flora } } } = this;
    const [dx, dy, dz] = [ax - eye.x, ay - eye.y, az - eye.z];
    const d = Math.hypot(dx, dy, dz);
    const step = Math.max(0.12, d / 160);
    let leaves = 0;
    for (let s = 0.3; s < d - near; s += step) {
      const [x, y, z] = [eye.x + (dx * s) / d, eye.y + (dy * s) / d, eye.z + (dz * s) / d];
      const h = land.height(x, z);
      if (y < h - 0.05) return 0;
      if (y < h + 3 && land.clearOf({ x, z }, 0.01)) return 0.1;
      if (y < h + g.life.leafAt(x, z)) leaves += step * 0.22;
    }
    // trees, bushes and reeds that the line passes
    const flat = dx * dx + dz * dz || 1;
    const [i0, i1] = [Math.min(eye.x, ax), Math.max(eye.x, ax)].map((v) => Math.floor((v + HALF) / CHUNK));
    const [j0, j1] = [Math.min(eye.z, az), Math.max(eye.z, az)].map((v) => Math.floor((v + HALF) / CHUNK));
    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const c = land.chunkAt(i, j);
        (c ? land.chunks[c.index] : []).forEach((p) => {
          const k = flora.kinds[p.kind];
          const [high, wide] = [k.top * p.s, k.wide * p.s * 0.8];
          if (high < 0.3) return;
          const [x, z] = [p.x * c.fx + c.ox - eye.x, p.z * c.fz + c.oz - eye.z];
          const t = (x * dx + z * dz) / flat;
          if (t < 0.02 || t > 1 - near / d) return;
          const off = Math.hypot(x - dx * t, z - dz * t);
          const up = (eye.y + dy * t - p.y) / high;
          if (off > wide || up < 0 || up > 1) return;
          if (k.tall && off < 0.16 * p.s) leaves += 0.7; else if (!k.tall || up > 0.25) leaves += 0.4 * (1 - off / wide);
        });
      }
    }
    return clamp(1.05 - leaves, 0.15, 1);
  }

  /** All animals in the picture, the most important one first. */
  within() {
    const { game: { g, view }, roam, focal, stop, far, box } = this;
    const { camera } = view;
    const { time } = this.set;
    const list = [];
    const { kinds } = g.life.herd;
    const add = (a, s, long, c) => {
      const { head } = kinds[s.id];
      const k = long / Math.max(...head.size);
      const yaw = a.yaw ?? 0;
      const p = camera.position.clone();
      const place = (ahead, high) => { p.set(a.x + Math.sin(yaw) * ahead * k, a.y + high * k, a.z + Math.cos(yaw) * ahead * k); const at = { x: p.x, y: p.y, z: p.z }; p.project(camera); return { at, x: p.x / box.w / 2 + 0.5, y: 0.5 - p.y / box.h / 2, z: p.z }; };
      const eyes = place(head.front * 0.85, head.low + (head.high - head.low) * (head.low < -0.004 ? 0.5 : 0.85)); // where its head is
      const { at, x, y, z } = place(0, (head.low + head.high) / 2);
      const d = camera.position.distanceTo(at);
      if (z > 1 || x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) return;
      const size = (long / d) * (focal / this.tall);
      if (size < 0.025) return;
      const to = Math.atan2(camera.position.x - a.x, camera.position.z - a.z);
      const way = Math.atan2(camera.matrixWorld.elements[0], camera.matrixWorld.elements[2]); // to the right in the picture
      const smear = ((c?.v ?? 0.3) * time * focal) / 1000 / d / 0.024;
      const soft = blur(focal, stop, far, d) + smear;
      list.push({ id: s.id, c, long, size, x, y, d, state: c?.state ?? (a.air ? 'fly' : 'go'), does: Boolean(c?.does), air: Boolean(a.air), hunter: s.eats?.size > 0, face: Math.cos(yaw - to), looks: Math.cos(yaw - way), sharp: 1 - smooth(0.0015, 0.02, soft), head: Math.min(eyes.x, 1 - eyes.x, eyes.y, 1 - eyes.y) > 0, seen: this.free(eyes.at, long * 0.2) });
    };
    g.life.all.forEach((c) => { if (c.alive && roam.known(c)) add(c, c.s, roam.long(c), c); });
    g.life.crowd.bands.forEach((band) => { if (band.on) band.list.forEach((m) => { if (m.out <= 0 && m.show > 0.5) add(m, band.s, band.long * m.size, null); }); });
    const worth = (s) => Math.min(s.size, 0.8) * (0.2 + s.seen) * (1 - Math.hypot(s.x - 0.5, s.y - 0.5) * 0.8);
    return list.sort((a, b) => worth(b) - worth(a));
  }

  /** What the picture is worth, and what is in it. */
  shot() {
    const { game: { g, view, guide }, roam, focal, stop } = this;
    const { sky } = view;
    const { iso, time } = this.set;
    const high = sky.sun.y;
    const list = this.within();
    const [main] = list;
    const base = { place: g.place.id, hour: g.hour, day: g.day, weather: g.weather.kind, high, lens: `${Math.round(focal)} mm`, stop: Math.round(stop * 10) / 10, time, iso, ids: [...new Set(list.map((s) => s.id))] };
    const land = this.land(high);
    if (!main || main.size < 0.035) return { ...base, ...land };
    const same = list.filter((s) => s.id === main.id).length;
    const near = (group, far) => (g.life.things?.all ?? []).some((t) => t.k.group === group && main.c && Math.hypot(t.x - main.c.x, t.z - main.c.z) < far);
    const made = judge({ ...main, company: same > 1, light: lightOf(high, g.weather.cloud) * (view.under ? 0.85 : 1) });
    if (main.size < 0.14 && land.points > made.points) return { ...base, ...land }; // small in a wide view: the land is what counts
    const name = main.c ? roam.name(main.c) : guide[main.id].name;
    const doing = main.air && !DOING[main.state] ? 'in flight' : DOING[main.state];
    return { ...base, main: { ...main, c: undefined }, same, strange: near('strange', 3 + main.long), lured: near('food', 4), ...made, marks: undefined, title: `${name}${doing ? `, ${doing}` : ''}` };
  }

  /** The same picture seen as one of the land. */
  land(high) {
    const { game: { g, view }, roam, focal } = this;
    const { camera, land } = view;
    const { cloud, wet, rain } = g.weather;
    const ahead = camera.getWorldDirection(camera.position.clone());
    const line = 0.5 + (Math.tan(Math.asin(clamp(ahead.y, -0.99, 0.99))) * focal) / this.tall;
    const spot = roam.ray(0.5, 0.5 + this.box.h * 0.3, 90);
    const when = high < -0.08 ? 'at night' : high < 0.2 ? (g.hour < 12 ? 'at sunrise' : 'at sunset') : ''; // eslint-disable-line no-nested-ternary
    const made = judgeLand({ light: lightOf(high, cloud), cloud, line, water: Boolean(spot && land.height(spot.x, spot.z) < 0), bow: wet > 0.3 && high > 0.03 && high < 0.66 && rain < 0.42 && cloud < 0.72, near: Boolean(spot && spot.far < 25) });
    return { main: null, same: 0, strange: false, lured: false, ...made, marks: undefined, title: `${g.place.name}${view.under ? ' under water' : ''}${when ? ` ${when}` : ''}` };
  }

  // ---- the exposure ----
  /** Opens the shutter. The picture is made of many, each through another spot of the lens and a little later. */
  shoot() {
    const { view } = this.game;
    const { time, iso, dark } = this.set;
    const what = this.shot();
    const big = { low: 1080, mid: 1350 }[view.quality.name] ?? 1620;
    const [w, h] = this.upright ? [Math.round(big / 1.5), big] : [big, Math.round(big / 1.5)];
    const radius = this.focal / this.stop / 2000;
    // how large the softest point gets, in pixels: more of it needs more pictures
    const soft = Math.max(blur(this.focal, this.stop, this.far, this.far * 4), blur(this.focal, this.stop, this.far, Math.max(0.2, this.far * 0.6))) * h;
    const most = { low: 24, mid: 36, high: 56 }[view.quality.name] ?? 80;
    const slow = time > 1 / 400;
    this.film = { dark, w, h, i: 0, n: Math.round(clamp(6 + soft * 0.8, slow ? 14 : 6, most)), radius, far: this.far, dt: 0, what, iso };
    this.film.dt = slow ? time / this.film.n : 1e-5;
    view.film = this.film;
    this.grain = view.post.finish.u.grain.value;
    view.post.finish.u.grain.value = 0.012 * Math.sqrt(iso / 100) ** 0.8;
  }

  /** Goes on with the exposure for some milliseconds. Gives the canvas with the picture once it is done. */
  expose(step, ms = 40) {
    const { film, game: { view } } = this;
    const end = performance.now() + ms;
    do step(film.dt); while (film.i < film.n && performance.now() < end);
    if (film.i < film.n) return null;
    const out = Object.assign(document.createElement('canvas'), { width: film.w, height: film.h });
    const pen = out.getContext('2d', { willReadFrequently: true });
    const copy = () => { view.renderer.flush?.(); pen.drawImage(view.canvas, 0, 0); };
    copy();
    // the camera measures how bright the picture is, and develops it once more
    const { data } = pen.getImageData(0, 0, film.w, film.h);
    let sum = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4 * 97) { sum += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11; n += 1; }
    view.post.gain = clamp((0.36 / Math.max(sum / n / 255, 0.02)) ** 1.5, 0.8, Math.max(1, 3.6 / Math.max(1, film.dark)));
    view.post.render(view.camera, 0);
    copy();
    this.film = null;
    view.film = null;
    view.post.gain = 1;
    view.post.finish.u.grain.value = this.grain;
    return { canvas: out, what: film.what };
  }

  put(on) {
    this.on = on;
    this.track = null;
    if (!on) { this.game.view.zoom = 1; this.roam.sight = 0; }
  }

  /** What the finder says below the picture. */
  words() {
    const { time, iso, ev } = this.set;
    const [a, b] = depth(this.focal, this.stop, this.far);
    const m = (v) => (v < 1 ? `${Math.round(v * 100)} cm` : v < 10 ? `${v.toFixed(1)} m` : `${Math.round(v)} m`); // eslint-disable-line no-nested-ternary
    const name = this.aim && (this.aim.c ? this.roam.name(this.aim.c) : this.game.guide[this.aim.band.s.id].name);
    return { set: `${Math.round(this.focal)} mm   f/${Math.round(this.stop * 10) / 10}   1/${Math.round(1 / time)} s   ISO ${iso}`, sharp: `${name ? `${name}, ` : ''}${this.far > 150 ? 'far away' : m(this.far)}. ${b - a < 0.95 ? `The sharp zone is ${b - a < 0.01 ? 'under 1 cm' : m(b - a)} deep` : `Sharp from ${m(a)} ${b > 900 ? 'to the horizon' : `to ${m(b)}`}`}`, dark: ev < 2, name: name && inText(name) };
  }
}
