// The smartphone of free roam. It runs the real web app Floridamon in a frame: the game tells it the place and lends it a camera, and the app says what it sees.
// The app's side of this talk is src/guest.ts in the project floridamon. Each side listens only to the address of the other.
import { $, make } from './dom.js';
import { CHUNK, HALF } from './land.js';
import Camera from './photo.js';
import { clamp, inText } from './util.js';

const home = window.location.hostname === 'localhost' && new URLSearchParams(window.location.search).get('app'); // a copy of the app on this computer, for tests
export const APP = new URL(home || 'https://floridamon.vercel.app/');
const WIDE = 375; // the phone's glass in the app's own pixels
const TALL = 760;
const FIRST = 12 / Math.tan((32 * Math.PI) / 180); // the lens of a phone sees 64 degrees along its long side, and the app counts on that
const ZOOMS = [1, 2, 5];
const LENS = { id: 'phone', from: FIRST, to: FIRST * 5, near: 0.1, open: [1.8, 1.8] };
const SAME = { old_cypress: 'bald_cypress', cypress_knees: 'bald_cypress', cypress_log: 'bald_cypress', longleaf_seedling: 'longleaf_pine', shore_mangrove: 'red_mangrove', mangrove_seedling: 'red_mangrove' }; // the app has one name for these

const one = (name) => `${/^(?!eu)[aeiou]/i.test(name) ? 'an' : 'a'} ${inText(name)}`;

export default class Phone {
  constructor(ui, game, act) {
    Object.assign(this, { ui, game, act, on: false, cam: null, frame: null, ready: true, sent: 0, said: '', right: 0, asked: 0 });
    ui.on('toolPhone', () => this.put(!this.on));
    ui.on('phoneOff', () => { this.put(false); $('toolPhone').focus(); });
    ui.on('phoneZoom', () => { const now = this.cam.focal / FIRST; this.zoom(ZOOMS.find((z) => z > now + 0.05) ?? 1); });
    window.addEventListener('message', (e) => { if (e.origin === APP.origin && e.source === this.frame?.contentWindow && e.data?.floridamon) this.hear(e.data.floridamon); });
    new ResizeObserver(() => this.fit()).observe($('phone'));
  }

  /** A visit to a place begins. */
  open(roam) {
    this.roam = roam;
    this.cam = new Camera(this.game, roam);
    Object.assign(this.cam, { lens: LENS, focal: FIRST, wish: 1.8 });
  }

  close() {
    this.put(false);
    this.frame?.remove(); // its finder needs memory
    Object.assign(this, { frame: null, cam: null });
  }

  /** Takes the phone out or puts it away. The app keeps running in the pocket. */
  put(on) {
    if (!this.cam || this.on === on) return;
    if (on) this.act.begin();
    this.on = on;
    document.body.classList.toggle('calls', on);
    $('phone').hidden = !on;
    $('toolPhone').setAttribute('aria-pressed', String(on));
    this.look(on && this.films);
    if (on && !this.frame) this.start();
  }

  start() {
    const app = new URL(APP);
    app.searchParams.set('phone', '');
    this.frame = make('iframe', { title: 'Floridamon on the phone', src: app.href });
    this.frame.addEventListener('load', () => { this.films = false; this.look(false); this.greet(); });
    $('glass').append(this.frame);
    $('phoneLine').hidden = true;
    this.fit();
  }

  /** Says where the visitor is until the app answers. */
  greet() {
    clearInterval(this.calls);
    let n = 0;
    this.calls = setInterval(() => {
      n += 1;
      const [lat, lon] = this.game.g.place.at;
      if (this.frame) this.tell({ lat, lon });
      if (n === 40) $('phoneLine').hidden = false; // after ten seconds
      if (!this.frame) clearInterval(this.calls);
    }, 250);
  }

  tell(world, give = []) { this.frame.contentWindow.postMessage({ world }, APP.origin, give); }

  hear({ ready, camera, next, found, live, key, down, turn }) {
    const { input } = this.act;
    if (ready) { clearInterval(this.calls); $('phoneLine').hidden = true; }
    if (camera !== undefined) { this.films = camera; this.ready = true; this.look(camera && this.on); }
    if (next) this.ready = true;
    if (found) this.check(found, live);
    if (key === 'Escape') { if (down) this.put(false); } else if (key !== undefined) input.key(key, down);
    if (turn) input.pull(...turn);
  }

  /** The game's picture becomes the picture of the phone's camera. */
  look(on) {
    this.cam?.put(on);
    this.said = '';
    ['sees', 'phoneZoom'].forEach((id) => { $(id).hidden = !on; });
    this.zoom(1);
  }

  zoom(z) { this.cam.focal = FIRST * z; }

  /** As large as the room allows. On a small screen the phone is shorter, so that its words stay readable. */
  fit() {
    const { clientWidth: w, clientHeight: h } = $('glass').parentElement;
    if (!w || !h) return;
    const k = clamp(Math.min(w / (WIDE + 20), (h - 52) / (TALL + 20)), Math.min(0.76, w / (WIDE + 20)), 1.25);
    this.high = Math.min(TALL, Math.floor((h - 52) / k) - 20);
    this.cam.shape = WIDE / this.high;
    Object.entries({ '--k': k, '--high': `${this.high}px` }).forEach(([name, v]) => $('glass').style.setProperty(name, v));
  }

  update() {
    if (!this.on || !this.cam.on) return;
    const { box, focal } = this.cam;
    const text = `${Math.round((focal / FIRST) * 10) / 10}×`;
    if (this.shown !== text) { this.shown = text; $('phoneZoom').textContent = text; }
    Object.assign($('sees').style, { width: `${box.w * 100}%`, height: `${box.h * 100}%` });
  }

  /** Right after the game has drawn: a picture for the camera, once the app has taken the last one. */
  async send(now) {
    if (!this.on || !this.cam.on || !this.ready || now - this.sent < 70) return;
    this.ready = false;
    this.sent = now;
    const { view } = this.game;
    const { canvas, camera } = view;
    const { box } = this.cam;
    view.renderer.flush?.();
    const [w, h] = [Math.round(canvas.width * box.w), Math.round(canvas.height * box.h)];
    const k = Math.min(1, 1280 / h);
    const e = camera.matrixWorld.elements;
    const way = { alpha: ((Math.atan2(e[8], e[10]) * 180) / Math.PI + 360) % 360, beta: 90 - (Math.asin(clamp(e[9], -1, 1)) * 180) / Math.PI, gamma: 0 }; // as the sensors of a phone that is held upright
    const picture = await createImageBitmap(canvas, (canvas.width - w) >> 1, (canvas.height - h) >> 1, w, h, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'medium' }); // eslint-disable-line no-bitwise
    if (this.frame) this.tell({ picture, way }, [picture]);
  }

  /** What really is in the picture, animals first: the game knows. */
  truth() {
    const { cam, game: { g, view } } = this;
    const { camera, land, flora } = view;
    const list = cam.within().filter((s) => s.seen > 0.3 && Math.min(s.x, 1 - s.x, s.y, 1 - s.y) > 0).map(({ id, x, y, size, d }) => ({ id, x, y, size, d }));
    const { x: ex, z: ez } = camera.position;
    const spot = camera.position.clone();
    const plants = {};
    for (let i = -1; i <= 1; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        const c = land.chunkAt(Math.floor((ex + HALF) / CHUNK) + i, Math.floor((ez + HALF) / CHUNK) + j);
        (c ? land.chunks[c.index] : []).forEach((p) => {
          const high = flora.kinds[p.kind].top * p.s;
          spot.set(p.x * c.fx + c.ox, p.y + high * 0.6, p.z * c.fz + c.oz);
          const d = camera.position.distanceTo(spot);
          const size = (high / d) * (cam.focal / cam.tall);
          spot.project(camera);
          const [x, y] = [spot.x / cam.box.w / 2 + 0.5, 0.5 - spot.y / cam.box.h / 2];
          const { id } = g.place.plants[p.kind];
          if (spot.z < 1 && size > 0.08 && Math.min(x, 1 - x, y, 1 - y) > 0 && !(plants[id]?.size > size)) plants[id] = { id, x, y, size, d, plant: true };
        });
      }
    }
    return [...list, ...Object.values(plants).sort((a, b) => b.size - a.size)];
  }

  /** Compares what the app says with what is there. */
  check(found, live) {
    const { ui, game: { guide, meet, sound } } = this;
    const there = this.truth();
    const is = (id) => there.find((s) => s.id === id || SAME[s.id] === id);
    this.last = { found, live: Boolean(live), there };
    found.forEach(({ how, kinds }) => {
      if (how !== 'sure' && how !== 'maybe') return;
      const hit = kinds.map((k) => is(k.id)).find(Boolean);
      const [{ id, name }] = kinds;
      if (!live) { this.asked += 1; if (hit) this.right += 1; } else if (this.said === id) return;
      this.said = id;
      const score = live ? '' : ` ${this.right} of ${this.asked} photos right so far.`;
      if (hit) {
        if (guide[hit.id] && meet(hit.id)) sound.chime(1);
        ui.hint(`The phone is right: ${inText(guide[hit.id]?.name ?? name)}.${score}`, { long: 3600 });
        return;
      }
      const main = there.find((s) => guide[s.id] && s.size > 0.12 && Math.hypot(s.x - 0.5, s.y - 0.5) < 0.3);
      ui.hint(main ? `The phone says ${inText(name)}, but this is ${one(guide[main.id].name)}. Try another side, or go closer.${score}` : `The phone says ${inText(name)}, but there is none in the picture.${score}`, { long: 5000 });
    });
  }
}
