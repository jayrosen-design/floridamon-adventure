// The photographer's side of free roam on the page: finder, lenses, shutter, throwing, the print after each picture, and the album.
import Album from './album.js';
import { $, make } from './dom.js';
import Camera, { LENSES, STOPS, TASKS, starsOf } from './photo.js';
import { SPECIES } from './species.js';
import Throws from './throws.js';
import { inText } from './util.js';

const KEEP = 'floridamon-photographer';
const clock = (hour) => { const h = Math.floor(hour) % 24; return `${((h + 11) % 12) + 1}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const stars = (n) => make('span', { className: 'stars', role: 'img', ariaLabel: `${n} of 5 stars`, textContent: '★'.repeat(n) + '☆'.repeat(5 - n) });
const data = (s) => `${s.lens}, f/${s.stop}, 1/${Math.round(1 / s.time)} s, ISO ${s.iso}`;

export default class PhotoPanel {
  constructor(ui, game, act) {
    Object.assign(this, { ui, game, act, cam: null, throws: null, album: new Album(), last: null, urls: new Map() });
    try { this.record = JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { this.record = {}; }
    this.record.best ??= {};
    this.record.done ??= {};
    $('camLens').replaceChildren(...LENSES.map((l) => make('option', { value: l.id, textContent: l.name })));
    $('camLens').addEventListener('change', (e) => { const lens = LENSES.find((l) => l.id === e.target.value); this.cam.take(lens); this.dress(); ui.hint(lens.about, { long: 3600 }); });
    $('camZoom').addEventListener('input', (e) => { const { from, to } = this.cam.lens; this.cam.focal = from * (to / from) ** Number(e.target.value); });
    $('camStop').addEventListener('change', (e) => { this.cam.wish = Number(e.target.value); });
    $('camThrow').addEventListener('change', (e) => { this.item = this.items.find((k) => k.id === e.target.value); });
    $('cam').addEventListener('change', (e) => { if (!e.target.matches(':focus-visible')) e.target.blur(); }); // chosen with the mouse: the keys work the camera again
    ui.on('toolCamera', () => this.put(!this.on));
    ui.on('toolAlbum', () => act.album());
    ui.on('printOff', () => this.print(null));
    ui.on('printDrop', () => { const { last } = this; this.print(null); this.drop(last); });
    ui.on('albumClose', () => ui.close('album'));
    ui.on('albumBack', () => { const { id } = this.seen; this.look(null); $('shots').querySelector(`[data-id="${id}"]`)?.focus(); });
    ui.on('shotDrop', () => { const { seen } = this; if (seen === this.last) this.print(null); this.look(null); this.drop(seen); this.fill(); $('albumClose').focus(); });
    $('shots').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.look(this.album.photos.find((p) => p.id === Number(b.dataset.id))); });
    $('album').addEventListener('close', () => { this.look(null); $('shots').replaceChildren(); if (!this.last) this.forget(); });
  }

  get on() { return Boolean(this.cam?.on); }

  get film() { return this.cam?.film; }

  /** A visit to a place begins. */
  open(roam, garden) {
    this.roam = roam;
    this.cam = new Camera(this.game, roam);
    this.throws = new Throws(this.game, roam, garden);
    this.items = Throws.list(this.game.g.place);
    [this.item] = this.items;
    $('camThrow').replaceChildren(...this.items.map((k) => make('option', { value: k.id, textContent: k.name })));
    this.album.load();
    this.dress();
  }

  close() {
    if (!this.cam) return;
    this.put(false);
    this.throws.close();
    this.cam = null;
  }

  /** Takes the camera out or puts it away. */
  put(on) {
    if (this.film) return;
    const { cam, ui } = this;
    if (!cam || cam.on === on) return;
    if (on) { this.act.begin(); this.dress(); document.activeElement?.blur(); } // the keys work the camera now
    cam.put(on);
    document.body.classList.toggle('shoots', on);
    $('toolCamera').setAttribute('aria-pressed', String(on));
    ['cam', 'finder'].forEach((id) => { $(id).hidden = !on; });
    if (!on) this.print(null);
    ui.boxes = null;
    if (on && !this.told) { this.told = true; ui.hint(`Look through the lens. ${window.matchMedia('(pointer: coarse)').matches ? 'Two fingers zoom, a tap sets the focus.' : 'The wheel zooms, a click sets the focus.'}`, { long: 6000 }); }
  }

  /** The openings this lens has. */
  dress() {
    const { cam } = this;
    const [open] = cam.lens.open;
    $('camLens').value = cam.lens.id;
    $('camStop').replaceChildren(...STOPS.filter((s) => s >= open).map((s) => make('option', { value: s, textContent: `f/${s}` })));
    $('camStop').value = String(cam.wish);
    $('camZoom').disabled = cam.lens.from === cam.lens.to;
  }

  // ---- the hands ----
  press(input) {
    const { cam, ui } = this;
    if (input.took('main')) this.shoot();
    if (input.took('second')) this.toss();
    if (input.took('extra')) { if (cam.track) cam.track = null; else if (cam.aim?.c) { cam.track = cam.aim.c; ui.hint(`The focus stays on the ${inText(this.roam.name(cam.track))}.`, { long: 2200 }); } }
  }

  tap(x, y) {
    const one = this.roam.find(x, y, 0.06);
    this.cam.track = one?.c ?? null;
    this.cam.left = 0;
  }

  toss() {
    const { throws, item, ui } = this;
    const how = throws.toss(item);
    if (how !== true) ui.hint(how, { long: 2600 }); else if (this.thrown !== item) { this.thrown = item; ui.hint(throws.words(item), { long: 5200 }); }
  }

  buttons() {
    const { cam, ui, throws } = this;
    ui.button('main', 'shutter', 'Photo');
    ui.button('second', 'throw', 'Throw', { off: Boolean(throws.flying) });
    ui.button('extra', 'focus', cam.track ? 'Unlock focus' : 'Lock focus', { hidden: !cam.track && !cam.aim?.c });
  }

  update(dt) {
    this.throws.update(dt);
    if (!this.on) return;
    const { cam, ui } = this;
    this.left = (this.left ?? 0) - dt;
    if (this.left > 0) return;
    this.left = 0.15;
    const { set, sharp } = cam.words();
    ui.put('camSet', set);
    ui.put('camSharp', sharp);
    const { from, to } = cam.lens;
    if (to > from && document.activeElement !== $('camZoom')) $('camZoom').value = Math.log(cam.focal / from) / Math.log(to / from);
    $('camZoom').ariaValueText = `${Math.round(cam.focal)} millimetres`;
    const key = `${cam.box.w.toFixed(3)} ${cam.box.h.toFixed(3)}`;
    if (this.key !== key) { this.key = key; Object.assign($('finder').firstElementChild.style, { width: `${cam.box.w * 100}%`, height: `${cam.box.h * 100}%` }); }
    $('finder').classList.toggle('locked', Boolean(cam.track));
  }

  // ---- the picture ----
  shoot() {
    const { album, cam, ui, game: { sound } } = this;
    if (this.film) return;
    if (album.full) { ui.hint(`The card is full: ${album.most} photos. Delete some in the album.`, { bad: true, long: 4200 }); return; }
    this.print(null);
    cam.shoot();
    sound.burst({ from: 3200, to: 1500, long: 0.035, loud: 0.5, q: 1.4 });
    sound.burst({ from: 2300, to: 900, long: 0.05, loud: 0.45, q: 1.2, wait: 0.07 + cam.film.dt * cam.film.n });
    $('shutter').hidden = false;
  }

  /** Goes on with an exposure. True while the shutter is open. */
  expose(step) {
    const done = this.cam.expose(step);
    if (done) { $('shutter').hidden = true; this.develop(done); }
  }

  async develop({ canvas, what }) {
    const { record, album, game: { g } } = this;
    const id = what.main?.id;
    const first = id && !record.best[id];
    const better = id && what.points > (record.best[id] ?? 0);
    if (better) record.best[id] = what.points;
    const done = (record.done[g.place.id] ??= []);
    const news = this.wishes().filter((t) => !done.includes(t.id) && t.ok(what));
    done.push(...news.map((t) => t.id));
    try { localStorage.setItem(KEEP, JSON.stringify(record)); } catch { /* storage is off */ }
    const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/jpeg', 0.9); });
    const photo = await album.add(blob, what);
    if (!this.on) return;
    const line = news.length ? `Found: ${inText(news[0].text)}.` : first ? 'Your first photo of this kind.' : better ? 'Your best photo of this kind so far.' : ''; // eslint-disable-line no-nested-ternary
    this.print(photo, line);
    if (news.length || starsOf(what.points) >= 4) this.game.sound.chime(news.length ? 3 : 2);
  }

  url(photo) { if (!this.urls.has(photo)) this.urls.set(photo, URL.createObjectURL(photo.blob)); return this.urls.get(photo); }

  forget() { this.urls.forEach((u) => URL.revokeObjectURL(u)); this.urls.clear(); }

  drop(photo) { this.album.remove(photo); const u = this.urls.get(photo); if (u) { URL.revokeObjectURL(u); this.urls.delete(photo); } }

  /** Shows the picture that was just taken, or takes it off the page. */
  print(photo, line = '') {
    this.last = photo;
    $('print').hidden = !photo;
    if (!photo) return;
    Object.assign($('printShot'), { src: this.url(photo), alt: photo.title });
    $('printTitle').textContent = photo.title;
    $('printStars').replaceChildren(stars(starsOf(photo.points)), ` ${photo.points} points`);
    $('printNews').textContent = line;
    $('printSays').textContent = [photo.praise, photo.advice].filter(Boolean).join(' ');
    $('printData').textContent = data(photo);
  }

  // ---- the album ----
  /** What there is to find in a place: nothing that flies is asked for where nothing flies. */
  wishes() { return TASKS.filter((t) => t.id !== 'flight' || this.kinds().some((id) => SPECIES[id]?.wings)); }

  /** All kinds of animals that live in this place and are in the field guide. */
  kinds() { const { g: { life }, guide } = this.game; return [...new Set([...life.fauna, ...life.crowd.bands].map((k) => k.id))].filter((id) => guide[id]); }

  async fill() {
    await this.album.load();
    const { album: { photos, most, base, lost }, record, game: { g: { place } } } = this;
    const kinds = this.kinds();
    $('albumLine').textContent = `${photos.length} of ${most} photos. You have photographed ${kinds.filter((id) => record.best[id]).length} of the ${kinds.length} kinds that live here. ${base && !lost ? 'They stay on this device.' : 'This browser does not keep them: save the ones you like.'}`;
    const done = record.done[place.id] ?? [];
    $('wishTitle').textContent = `To find in ${place.name}`;
    $('wishes').replaceChildren(...this.wishes().map((t) => make('li', { className: done.includes(t.id) ? 'done' : '' }, make('span', { ariaHidden: 'true', textContent: done.includes(t.id) ? '✓' : '○' }), `${t.text}`, make('span', { className: 'hide', textContent: done.includes(t.id) ? ', found' : ', not yet' }))));
    $('shots').replaceChildren(...photos.map((p) => { const b = make('button', { type: 'button' }, make('img', { src: this.url(p), alt: '', loading: 'lazy' }), make('b', { textContent: p.title }), stars(starsOf(p.points))); b.dataset.id = p.id; return make('li', {}, b); }));
    $('noShots').hidden = photos.length > 0;
  }

  /** One photo large, or all of them. */
  look(photo) {
    this.seen = photo;
    $('albumAll').hidden = Boolean(photo);
    $('albumOne').hidden = !photo;
    $('albumBack').hidden = !photo;
    if (!photo) return;
    const url = this.url(photo);
    Object.assign($('shotBig'), { src: url, alt: photo.title });
    $('shotTitle').textContent = photo.title;
    $('shotStars').replaceChildren(stars(starsOf(photo.points)), ` ${photo.points} points`);
    $('shotSays').textContent = [photo.praise, photo.advice].filter(Boolean).join(' ');
    $('shotData').textContent = `${data(photo)}. ${this.act.place(photo.place)}, ${clock(photo.hour)}.${photo.lured ? ' Lured with food.' : ''}`;
    Object.assign($('shotSave'), { href: url, download: `floridamon ${photo.title.replace(/[^\w -]/g, '').toLowerCase()}.jpg` });
    $('albumBack').focus();
  }
}
